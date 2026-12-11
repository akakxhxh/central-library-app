import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getDbPool } from './db.ts';
import { hydrateAuthorsByCanonicalIds } from './libraryQueries.ts';
import type { ApiAuthor } from './libraryTypes.ts';
import { invalidateMemberRecommendationCache } from './recommendationService.ts';

export const ALLOWED_AGE_GROUPS = [
  '10대',
  '20대',
  '30대',
  '40대',
  '50대',
  '60대 이상',
] as const;

export type AllowedAgeGroup = (typeof ALLOWED_AGE_GROUPS)[number];

export interface AuthMemberDto {
  memberId: number;
  email: string;
  nickname: string;
  ageGroup: AllowedAgeGroup | string;
  accountStatus: 'active' | 'disabled';
  onboardingCompleted: boolean;
  isAdmin: boolean;
  adminRole: 'admin' | null;
  createdAt: string;
  lastLoginAt: string | null;
  favoriteAuthorIds: number[];
  favoriteAuthors: ApiAuthor[];
}

export class AuthServiceError extends Error {
  httpStatus: number;
  code: string;
  category: string;

  constructor(httpStatus: number, code: string, message: string, category = '인증 오류') {
    super(message);
    this.name = 'AuthServiceError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.category = category;
  }
}

export const SESSION_COOKIE_NAME = 'cl_session';
const SESSION_TTL_REMEMBER_SECONDS = 14 * 24 * 60 * 60; // 14 days
const SESSION_TTL_EPHEMERAL_SECONDS = 12 * 60 * 60; // 12 hours

const MIN_PASSWORD_LENGTH = 15;
const MAX_PASSWORD_LENGTH = 256;
const MAX_EMAIL_LENGTH = 254;
const MIN_NICKNAME_LENGTH = 2;
const MAX_NICKNAME_LENGTH = 30;
const MAX_FAVORITE_AUTHORS = 3;

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;

// Precomputed dummy scrypt hash to keep login latency consistent when email is absent
const DUMMY_SALT = crypto.randomBytes(16);
const DUMMY_HASH_PROMISE: Promise<string> = hashPassword('dummy_timing_protection_placeholder_12345');

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      SCRYPT_KEYLEN,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: SCRYPT_MAXMEM },
      (err, key) => {
        if (err) reject(err);
        else resolve(key);
      }
    );
  });
  return `$scrypt$n=${SCRYPT_N},r=${SCRYPT_R},p=${SCRYPT_P}$${salt.toString('base64')}$${derived.toString('base64')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  // Expected: ['', 'scrypt', 'n=16384,r=8,p=1', '<salt_b64>', '<hash_b64>']
  if (parts.length !== 5 || parts[1] !== 'scrypt') {
    return false;
  }

  const paramMap = new Map<string, number>();
  for (const segment of parts[2].split(',')) {
    const [k, v] = segment.split('=');
    const num = Number(v);
    if (!k || !Number.isInteger(num) || num <= 0) return false;
    paramMap.set(k, num);
  }

  const n = paramMap.get('n');
  const r = paramMap.get('r');
  const p = paramMap.get('p');
  if (!n || !r || !p || n > 65536 || r > 32 || p > 8) {
    return false;
  }

  const salt = Buffer.from(parts[3], 'base64');
  const expected = Buffer.from(parts[4], 'base64');
  if (salt.length < 8 || expected.length < 16) {
    return false;
  }

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      expected.length,
      { N: n, r, p, maxmem: SCRYPT_MAXMEM },
      (err, key) => {
        if (err) reject(err);
        else resolve(key);
      }
    );
  });

  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

// Sliding window rate limiter for register & login endpoints
interface RateWindowEntry {
  timestamps: number[];
}
const rateBuckets = new Map<string, RateWindowEntry>();
const RATE_CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
let lastRateCleanup = Date.now();

export function getClientIpKey(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const now = Date.now();

  if (now - lastRateCleanup > RATE_CLEANUP_INTERVAL_MS) {
    lastRateCleanup = now;
    for (const [k, entry] of rateBuckets.entries()) {
      const fresh = entry.timestamps.filter((t) => now - t < 30 * 60 * 1000);
      if (fresh.length === 0) rateBuckets.delete(k);
      else entry.timestamps = fresh;
    }
  }

  const existing = rateBuckets.get(bucketKey) ?? { timestamps: [] };
  existing.timestamps = existing.timestamps.filter((t) => now - t < windowMs);

  if (existing.timestamps.length >= maxRequests) {
    const oldest = existing.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    rateBuckets.set(bucketKey, existing);
    return { allowed: false, retryAfterSec };
  }

  existing.timestamps.push(now);
  rateBuckets.set(bucketKey, existing);
  return { allowed: true };
}

export function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'string') return out;

  for (const part of raw.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!name) continue;
    try {
      out[name] = decodeURIComponent(val);
    } catch {
      out[name] = val;
    }
  }
  return out;
}

export function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const xfProto = req.headers['x-forwarded-proto'];
  if (typeof xfProto === 'string') {
    const first = xfProto.split(',')[0].trim().toLowerCase();
    if (first === 'https') return true;
  }
  return false;
}

export function setSessionCookie(
  req: Request,
  res: Response,
  rawToken: string,
  rememberMe: boolean
) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
  ];
  if (rememberMe) {
    parts.push(`Max-Age=${SESSION_TTL_REMEMBER_SECONDS}`);
  }
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function resolveRequestHost(req: Request): string {
  const xfHost = req.headers['x-forwarded-host'];
  if (typeof xfHost === 'string' && xfHost.trim()) {
    return xfHost.split(',')[0].trim().toLowerCase();
  }
  return (req.headers.host || '').trim().toLowerCase();
}

export function verifyCsrfProtection(req: Request): void {
  const expectedHost = resolveRequestHost(req);
  const origin = req.headers.origin;

  if (typeof origin === 'string' && origin.trim()) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (!expectedHost || originHost !== expectedHost) {
        throw new AuthServiceError(
          403,
          'CSRF_ORIGIN_MISMATCH',
          '허용되지 않은 요청 출처입니다.',
          '보안 검증 오류'
        );
      }
      return;
    } catch (err) {
      if (err instanceof AuthServiceError) throw err;
      throw new AuthServiceError(
        403,
        'CSRF_INVALID_ORIGIN',
        '유효하지 않은 요청 출처입니다.',
        '보안 검증 오류'
      );
    }
  }

  const referer = req.headers.referer;
  if (typeof referer === 'string' && referer.trim()) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      if (!expectedHost || refererHost !== expectedHost) {
        throw new AuthServiceError(
          403,
          'CSRF_REFERER_MISMATCH',
          '허용되지 않은 참조 출처입니다.',
          '보안 검증 오류'
        );
      }
      return;
    } catch (err) {
      if (err instanceof AuthServiceError) throw err;
      throw new AuthServiceError(
        403,
        'CSRF_INVALID_REFERER',
        '유효하지 않은 참조 출처입니다.',
        '보안 검증 오류'
      );
    }
  }

  // If browser cookies are attached without Origin/Referer, require explicit XHR marker
  const hasCookieHeader = Boolean(req.headers.cookie && req.headers.cookie.includes(SESSION_COOKIE_NAME));
  const xrw = req.headers['x-requested-with'];
  if (hasCookieHeader && xrw !== 'XMLHttpRequest') {
    throw new AuthServiceError(
      403,
      'CSRF_HEADER_REQUIRED',
      '보안 헤더 검증에 실패했습니다.',
      '보안 검증 오류'
    );
  }
}

export function normalizeAndValidateEmail(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new AuthServiceError(400, 'INVALID_EMAIL', '이메일을 입력해 주세요.', '입력값 오류');
  }
  const normalized = raw.trim().toLowerCase();
  if (!normalized) {
    throw new AuthServiceError(400, 'INVALID_EMAIL', '이메일을 입력해 주세요.', '입력값 오류');
  }
  if (normalized.length > MAX_EMAIL_LENGTH) {
    throw new AuthServiceError(
      400,
      'EMAIL_TOO_LONG',
      `이메일은 최대 ${MAX_EMAIL_LENGTH}자까지 입력할 수 있습니다.`,
      '입력값 오류'
    );
  }
  const atIndex = normalized.indexOf('@');
  if (atIndex <= 0 || atIndex !== normalized.lastIndexOf('@')) {
    throw new AuthServiceError(
      400,
      'INVALID_EMAIL',
      '올바른 이메일 주소 형식이 아닙니다.',
      '입력값 오류'
    );
  }
  const local = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);
  if (
    local.length > 64 ||
    domain.length < 3 ||
    domain.length > 253 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)
  ) {
    throw new AuthServiceError(
      400,
      'INVALID_EMAIL',
      '올바른 이메일 주소 형식이 아닙니다.',
      '입력값 오류'
    );
  }
  return normalized;
}

export function validateNickname(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new AuthServiceError(400, 'INVALID_NICKNAME', '닉네임을 입력해 주세요.', '입력값 오류');
  }
  const trimmed = raw.trim();
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    throw new AuthServiceError(
      400,
      'INVALID_NICKNAME',
      '닉네임에 사용할 수 없는 문자가 포함되어 있습니다.',
      '입력값 오류'
    );
  }
  if (trimmed.length < MIN_NICKNAME_LENGTH || trimmed.length > MAX_NICKNAME_LENGTH) {
    throw new AuthServiceError(
      400,
      'INVALID_NICKNAME_LENGTH',
      `닉네임은 ${MIN_NICKNAME_LENGTH}자 이상 ${MAX_NICKNAME_LENGTH}자 이하로 입력해 주세요.`,
      '입력값 오류'
    );
  }
  return trimmed;
}

export function validateAgeGroup(raw: unknown): AllowedAgeGroup {
  if (typeof raw !== 'string') {
    throw new AuthServiceError(400, 'INVALID_AGE_GROUP', '연령대를 선택해 주세요.', '입력값 오류');
  }
  const trimmed = raw.trim();
  if (!(ALLOWED_AGE_GROUPS as readonly string[]).includes(trimmed)) {
    throw new AuthServiceError(
      400,
      'INVALID_AGE_GROUP',
      '허용되지 않는 연령대 값입니다.',
      '입력값 오류'
    );
  }
  return trimmed as AllowedAgeGroup;
}

export function validateRegistrationPassword(
  rawPassword: unknown,
  rawPasswordConfirm: unknown
): string {
  if (typeof rawPassword !== 'string' || typeof rawPasswordConfirm !== 'string') {
    throw new AuthServiceError(
      400,
      'INVALID_PASSWORD',
      '비밀번호와 비밀번호 확인을 모두 입력해 주세요.',
      '입력값 오류'
    );
  }
  if (rawPassword.length < MIN_PASSWORD_LENGTH) {
    throw new AuthServiceError(
      400,
      'PASSWORD_TOO_SHORT',
      `비밀번호는 최소 ${MIN_PASSWORD_LENGTH}자 이상이어야 합니다.`,
      '입력값 오류'
    );
  }
  if (rawPassword.length > MAX_PASSWORD_LENGTH) {
    throw new AuthServiceError(
      400,
      'PASSWORD_TOO_LONG',
      `비밀번호는 최대 ${MAX_PASSWORD_LENGTH}자까지 사용할 수 있습니다.`,
      '입력값 오류'
    );
  }
  if (rawPassword !== rawPasswordConfirm) {
    throw new AuthServiceError(
      400,
      'PASSWORD_MISMATCH',
      '비밀번호와 비밀번호 확인이 일치하지 않습니다.',
      '입력값 오류'
    );
  }
  return rawPassword;
}

interface MemberAccountJoinedRow extends RowDataPacket {
  member_id: number;
  email: string;
  password_hash?: string;
  account_status: 'active' | 'disabled';
  onboarding_completed: number | boolean;
  admin_role?: string | null;
  nickname: string;
  age_group: string;
  created_at: Date | string;
  last_login_at: Date | string | null;
}

interface SessionLookupRow extends MemberAccountJoinedRow {
  session_token_hash: string;
  is_not_expired: number;
  should_touch_last_seen: number;
}

interface AdminMemberRow extends RowDataPacket {
  member_id: number;
  admin_role: string;
  granted_at: Date | string | null;
  account_status: 'active' | 'disabled';
}

interface FavoriteAuthorRow extends RowDataPacket {
  author_id: number;
  slot_no: number;
}

interface AuthorIdentityLookupRow extends RowDataPacket {
  original_author_id: number;
  canonical_author_id: number;
}

function formatDateIsoOrString(val: Date | string | null): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

async function fetchMemberFavoriteAuthorsInternal(
  memberId: number,
  conn?: PoolConnection
): Promise<{ ids: number[]; authors: ApiAuthor[] }> {
  const executor = conn ?? getDbPool();
  const [rows] = await executor.query<FavoriteAuthorRow[]>(
    `SELECT author_id, slot_no
     FROM favorite_authors
     WHERE member_id = ?
     ORDER BY slot_no ASC`,
    [memberId]
  );

  const ids = rows.map((r) => Number(r.author_id));
  if (ids.length === 0) {
    return { ids: [], authors: [] };
  }
  const authors = await hydrateAuthorsByCanonicalIds(ids);
  return { ids, authors };
}

function buildAuthMemberDto(
  row: MemberAccountJoinedRow,
  favs: { ids: number[]; authors: ApiAuthor[] }
): AuthMemberDto {
  const isAdmin = row.admin_role === 'admin' && row.account_status === 'active';
  return {
    memberId: Number(row.member_id),
    email: row.email,
    nickname: row.nickname,
    ageGroup: row.age_group,
    accountStatus: row.account_status,
    onboardingCompleted: Boolean(row.onboarding_completed),
    isAdmin,
    adminRole: isAdmin ? 'admin' : null,
    createdAt: formatDateIsoOrString(row.created_at) ?? new Date().toISOString(),
    lastLoginAt: formatDateIsoOrString(row.last_login_at),
    favoriteAuthorIds: favs.ids,
    favoriteAuthors: favs.authors,
  };
}

export async function registerMemberAccount(input: {
  email: unknown;
  password: unknown;
  passwordConfirm: unknown;
  nickname: unknown;
  ageGroup: unknown;
}): Promise<{ member: AuthMemberDto; rawSessionToken: string }> {
  const email = normalizeAndValidateEmail(input.email);
  const password = validateRegistrationPassword(input.password, input.passwordConfirm);
  const nickname = validateNickname(input.nickname);
  const ageGroup = validateAgeGroup(input.ageGroup);

  const passwordHash = await hashPassword(password);
  const rawSessionToken = generateSessionToken();
  const sessionTokenHash = hashSessionToken(rawSessionToken);

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    // 1. Insert into members via AUTO_INCREMENT (never MAX(member_id)+1)
    const [memberResult] = await conn.query<ResultSetHeader>(
      `INSERT INTO members (nickname, age_group) VALUES (?, ?)`,
      [nickname, ageGroup]
    );
    const memberId = Number(memberResult.insertId);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      throw new AuthServiceError(
        500,
        'MEMBER_INSERT_FAILED',
        '회원 기본정보 생성에 실패했습니다.',
        '서버 오류'
      );
    }

    // 2. Insert into member_accounts linked to actual generated member_id
    await conn.query(
      `INSERT INTO member_accounts (
         member_id,
         email,
         password_hash,
         account_status,
         onboarding_completed,
         last_login_at
       ) VALUES (?, ?, ?, 'active', FALSE, UTC_TIMESTAMP())`,
      [memberId, email, passwordHash]
    );

    // 3. Issue initial session
    await conn.query(
      `INSERT INTO member_sessions (
         session_token_hash,
         member_id,
         created_at,
         last_seen_at,
         expires_at
       ) VALUES (?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP(), DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND))`,
      [sessionTokenHash, memberId, SESSION_TTL_REMEMBER_SECONDS]
    );

    const [createdRows] = await conn.query<MemberAccountJoinedRow[]>(
      `SELECT ma.member_id,
              ma.email,
              ma.account_status,
              ma.onboarding_completed,
              ma.created_at,
              ma.last_login_at,
              m.nickname,
              m.age_group
       FROM member_accounts ma
       INNER JOIN members m ON m.member_id = ma.member_id
       WHERE ma.member_id = ?
       LIMIT 1`,
      [memberId]
    );

    await conn.commit();

    const row = createdRows[0];
    return {
      member: buildAuthMemberDto(row, { ids: [], authors: [] }),
      rawSessionToken,
    };
  } catch (err) {
    await conn.rollback().catch(() => {});

    const dbErr = err as { code?: string; message?: string };
    if (dbErr?.code === 'ER_DUP_ENTRY') {
      const msg = (dbErr.message || '').toLowerCase();
      if (msg.includes('email')) {
        throw new AuthServiceError(
          409,
          'EMAIL_ALREADY_EXISTS',
          '이미 가입된 이메일 주소입니다.',
          '중복 가입 오류'
        );
      }
      if (msg.includes('nickname')) {
        throw new AuthServiceError(
          409,
          'NICKNAME_ALREADY_EXISTS',
          '이미 사용 중인 닉네임입니다.',
          '중복 가입 오류'
        );
      }
      throw new AuthServiceError(
        409,
        'DUPLICATE_ACCOUNT',
        '이미 존재하는 회원 정보입니다.',
        '중복 가입 오류'
      );
    }

    throw err;
  } finally {
    conn.release();
  }
}

export async function loginMemberAccount(input: {
  email: unknown;
  password: unknown;
  rememberMe?: unknown;
}): Promise<{ member: AuthMemberDto; rawSessionToken: string; rememberMe: boolean }> {
  const email = normalizeAndValidateEmail(input.email);
  if (
    typeof input.password !== 'string' ||
    input.password.length === 0 ||
    input.password.length > MAX_PASSWORD_LENGTH
  ) {
    throw new AuthServiceError(
      401,
      'INVALID_CREDENTIALS',
      '이메일 또는 비밀번호가 올바르지 않습니다.',
      '로그인 실패'
    );
  }
  const password = input.password;
  const rememberMe = input.rememberMe !== false;

  const pool = getDbPool();
  const [rows] = await pool.query<MemberAccountJoinedRow[]>(
    `SELECT ma.member_id,
            ma.email,
            ma.password_hash,
            ma.account_status,
            ma.onboarding_completed,
            ma.created_at,
            ma.last_login_at,
            m.nickname,
            m.age_group
     FROM member_accounts ma
     INNER JOIN members m ON m.member_id = ma.member_id
     WHERE ma.email = ?
     LIMIT 1`,
    [email]
  );

  const account = rows[0];
  if (!account || !account.password_hash) {
    const dummyHash = await DUMMY_HASH_PROMISE;
    await verifyPassword(password, dummyHash).catch(() => false);
    throw new AuthServiceError(
      401,
      'INVALID_CREDENTIALS',
      '이메일 또는 비밀번호가 올바르지 않습니다.',
      '로그인 실패'
    );
  }

  const passwordValid = await verifyPassword(password, account.password_hash);
  if (!passwordValid) {
    throw new AuthServiceError(
      401,
      'INVALID_CREDENTIALS',
      '이메일 또는 비밀번호가 올바르지 않습니다.',
      '로그인 실패'
    );
  }

  if (account.account_status !== 'active') {
    throw new AuthServiceError(
      403,
      'ACCOUNT_DISABLED',
      '사용이 중지된 계정입니다. 도서관 관리자에게 문의해주세요.',
      '계정 상태 오류'
    );
  }

  const memberId = Number(account.member_id);
  const rawSessionToken = generateSessionToken();
  const sessionTokenHash = hashSessionToken(rawSessionToken);
  const ttlSeconds = rememberMe
    ? SESSION_TTL_REMEMBER_SECONDS
    : SESSION_TTL_EPHEMERAL_SECONDS;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      `UPDATE member_accounts
       SET last_login_at = UTC_TIMESTAMP()
       WHERE member_id = ?`,
      [memberId]
    );

    await conn.query(
      `INSERT INTO member_sessions (
         session_token_hash,
         member_id,
         created_at,
         last_seen_at,
         expires_at
       ) VALUES (?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP(), DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND))`,
      [sessionTokenHash, memberId, ttlSeconds]
    );

    const [updatedRows] = await conn.query<MemberAccountJoinedRow[]>(
      `SELECT ma.member_id,
              ma.email,
              ma.account_status,
              ma.onboarding_completed,
              am.admin_role,
              ma.created_at,
              ma.last_login_at,
              m.nickname,
              m.age_group
       FROM member_accounts ma
       INNER JOIN members m ON m.member_id = ma.member_id
       LEFT JOIN admin_members am ON am.member_id = ma.member_id
       WHERE ma.member_id = ?
       LIMIT 1`,
      [memberId]
    );

    const favs = await fetchMemberFavoriteAuthorsInternal(memberId, conn);
    await conn.commit();

    return {
      member: buildAuthMemberDto(updatedRows[0], favs),
      rawSessionToken,
      rememberMe,
    };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function authenticateSessionFromRequest(
  req: Request
): Promise<AuthMemberDto | null> {
  const cookies = parseCookies(req);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken || rawToken.length < 16 || rawToken.length > 256) {
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);
  const pool = getDbPool();

  const [rows] = await pool.query<SessionLookupRow[]>(
    `SELECT s.session_token_hash,
            s.member_id,
            (s.expires_at > UTC_TIMESTAMP()) AS is_not_expired,
            (s.last_seen_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 MINUTE)) AS should_touch_last_seen,
            ma.email,
            ma.account_status,
            ma.onboarding_completed,
            am.admin_role,
            ma.created_at,
            ma.last_login_at,
            m.nickname,
            m.age_group
     FROM member_sessions s
     INNER JOIN member_accounts ma ON ma.member_id = s.member_id
     INNER JOIN members m ON m.member_id = ma.member_id
     LEFT JOIN admin_members am ON am.member_id = ma.member_id
     WHERE s.session_token_hash = ?
       AND s.revoked_at IS NULL
     LIMIT 1`,
    [tokenHash]
  );

  const row = rows[0];
  if (!row) return null;
  if (!Number(row.is_not_expired)) return null;
  if (row.account_status !== 'active') return null;

  if (Number(row.should_touch_last_seen)) {
    pool
      .query(
        `UPDATE member_sessions
         SET last_seen_at = UTC_TIMESTAMP()
         WHERE session_token_hash = ?`,
        [tokenHash]
      )
      .catch(() => {});
  }

  const favs = await fetchMemberFavoriteAuthorsInternal(Number(row.member_id));
  return buildAuthMemberDto(row, favs);
}

export async function requireAuthenticatedMember(req: Request): Promise<AuthMemberDto> {
  const member = await authenticateSessionFromRequest(req);
  if (!member) {
    throw new AuthServiceError(
      401,
      'UNAUTHORIZED',
      '로그인이 필요하거나 세션이 만료되었습니다. 다시 로그인해 주세요.',
      '인증 필요'
    );
  }
  return member;
}

export interface AdminMemberContext {
  member: AuthMemberDto;
  memberId: number;
  adminRole: 'admin';
  grantedAt: string | null;
}

export async function requireAdminMember(req: Request): Promise<AdminMemberContext> {
  const member = await requireAuthenticatedMember(req);
  const pool = getDbPool();
  const [rows] = await pool.query<AdminMemberRow[]>(
    `SELECT am.member_id, am.admin_role, am.granted_at, ma.account_status
     FROM admin_members am
     INNER JOIN member_accounts ma ON ma.member_id = am.member_id
     WHERE am.member_id = ?
     LIMIT 1`,
    [member.memberId]
  );

  const adminRow = rows[0];
  if (
    !adminRow ||
    adminRow.admin_role !== 'admin' ||
    adminRow.account_status !== 'active'
  ) {
    throw new AuthServiceError(
      403,
      'FORBIDDEN_ADMIN_ACCESS',
      '사서·관리자 권한이 있는 계정만 접근할 수 있습니다.',
      '관리자 권한 오류'
    );
  }

  return {
    member: {
      ...member,
      isAdmin: true,
      adminRole: 'admin',
    },
    memberId: member.memberId,
    adminRole: 'admin',
    grantedAt: formatDateIsoOrString(adminRow.granted_at),
  };
}

export async function revokeSessionFromRequest(req: Request): Promise<void> {
  const cookies = parseCookies(req);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken || rawToken.length > 256) return;

  const tokenHash = hashSessionToken(rawToken);
  const pool = getDbPool();
  await pool.query(
    `UPDATE member_sessions
     SET revoked_at = UTC_TIMESTAMP()
     WHERE session_token_hash = ?
       AND revoked_at IS NULL`,
    [tokenHash]
  );
}

export function assertNoMemberImpersonation(req: Request, sessionMemberId: number): void {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
    string,
    unknown
  >;
  const candidates = [
    body.memberId,
    body.member_id,
    req.query?.memberId,
    req.query?.member_id,
  ];
  for (const val of candidates) {
    if (val === undefined || val === null || val === '') continue;
    const parsed = Number(val);
    if (!Number.isInteger(parsed) || parsed !== sessionMemberId) {
      throw new AuthServiceError(
        403,
        'FORBIDDEN_MEMBER_ACCESS',
        '다른 이용자의 정보에는 접근하거나 변경할 수 없습니다.',
        '권한 오류'
      );
    }
  }
}

export async function getMemberFavoriteAuthors(
  memberId: number
): Promise<{ favoriteAuthorIds: number[]; favoriteAuthors: ApiAuthor[] }> {
  const favs = await fetchMemberFavoriteAuthorsInternal(memberId);
  return {
    favoriteAuthorIds: favs.ids,
    favoriteAuthors: favs.authors,
  };
}

async function resolveAndValidateCanonicalFavoriteAuthorIds(
  rawInput: unknown,
  conn: PoolConnection
): Promise<number[]> {
  if (!Array.isArray(rawInput)) {
    throw new AuthServiceError(
      400,
      'INVALID_AUTHOR_IDS',
      '선호 작가 목록 형식이 올바르지 않습니다.',
      '입력값 오류'
    );
  }

  if (rawInput.length > 12) {
    throw new AuthServiceError(
      400,
      'FAVORITE_AUTHORS_LIMIT_EXCEEDED',
      `선호 작가는 대표 작가 기준 최대 ${MAX_FAVORITE_AUTHORS}명까지 선택할 수 있습니다.`,
      '입력값 오류'
    );
  }

  const rawIds: number[] = [];
  for (const item of rawInput) {
    if (typeof item !== 'number' && typeof item !== 'string') {
      throw new AuthServiceError(
        400,
        'INVALID_AUTHOR_ID',
        '유효하지 않은 작가 번호가 포함되어 있습니다.',
        '입력값 오류'
      );
    }
    const parsed = Number(item);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new AuthServiceError(
        400,
        'INVALID_AUTHOR_ID',
        '유효하지 않은 작가 번호가 포함되어 있습니다.',
        '입력값 오류'
      );
    }
    rawIds.push(parsed);
  }

  if (rawIds.length === 0) {
    return [];
  }

  const uniqueRawIds = Array.from(new Set(rawIds));
  const placeholders = uniqueRawIds.map(() => '?').join(', ');

  // Resolve every selected author ID via v_author_identity
  // (only 'verified' variants map to preferred canonical_author_id; 'uncertain' & 'original' stay separate)
  const [identityRows] = await conn.query<AuthorIdentityLookupRow[]>(
    `SELECT original_author_id, canonical_author_id
     FROM v_author_identity
     WHERE original_author_id IN (${placeholders})`,
    uniqueRawIds
  );

  const canonicalByOriginal = new Map<number, number>();
  for (const row of identityRows) {
    canonicalByOriginal.set(
      Number(row.original_author_id),
      Number(row.canonical_author_id)
    );
  }

  for (const rawId of uniqueRawIds) {
    if (!canonicalByOriginal.has(rawId)) {
      throw new AuthServiceError(
        400,
        'AUTHOR_NOT_FOUND',
        `존재하지 않는 작가 ID(${rawId})가 포함되어 있습니다.`,
        '입력값 오류'
      );
    }
  }

  const deduplicatedCanonical: number[] = [];
  const seenCanonical = new Set<number>();
  for (const rawId of rawIds) {
    const canonicalId = canonicalByOriginal.get(rawId)!;
    if (!seenCanonical.has(canonicalId)) {
      seenCanonical.add(canonicalId);
      deduplicatedCanonical.push(canonicalId);
    }
  }

  if (deduplicatedCanonical.length > MAX_FAVORITE_AUTHORS) {
    throw new AuthServiceError(
      400,
      'FAVORITE_AUTHORS_LIMIT_EXCEEDED',
      `선호 작가는 대표 작가 기준 최대 ${MAX_FAVORITE_AUTHORS}명까지 선택할 수 있습니다.`,
      '입력값 오류'
    );
  }

  return deduplicatedCanonical;
}

export async function saveMemberFavoriteAuthors(
  memberId: number,
  rawAuthorIds: unknown,
  options?: { completeOnboarding?: boolean }
): Promise<{
  favoriteAuthorIds: number[];
  favoriteAuthors: ApiAuthor[];
  onboardingCompleted: boolean;
}> {
  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    // Serialize concurrent updates for the same account using row lock
    const [accountRows] = await conn.query<
      (RowDataPacket & { account_status: string; onboarding_completed: number | boolean })[]
    >(
      `SELECT account_status, onboarding_completed
       FROM member_accounts
       WHERE member_id = ?
       FOR UPDATE`,
      [memberId]
    );

    if (accountRows.length === 0 || accountRows[0].account_status !== 'active') {
      throw new AuthServiceError(
        403,
        'ACCOUNT_NOT_ACTIVE',
        '활성 상태의 회원 계정에서만 선호 작가를 저장할 수 있습니다.',
        '권한 오류'
      );
    }

    const canonicalIds = await resolveAndValidateCanonicalFavoriteAuthorIds(
      rawAuthorIds,
      conn
    );

    await conn.query(`DELETE FROM favorite_authors WHERE member_id = ?`, [memberId]);

    for (let i = 0; i < canonicalIds.length; i += 1) {
      await conn.query(
        `INSERT INTO favorite_authors (member_id, author_id, slot_no)
         VALUES (?, ?, ?)`,
        [memberId, canonicalIds[i], i + 1]
      );
    }

    let onboardingCompleted = Boolean(accountRows[0].onboarding_completed);
    if (options?.completeOnboarding) {
      await conn.query(
        `UPDATE member_accounts
         SET onboarding_completed = TRUE
         WHERE member_id = ?`,
        [memberId]
      );
      onboardingCompleted = true;
    }

    const favs = await fetchMemberFavoriteAuthorsInternal(memberId, conn);
    await conn.commit();
    invalidateMemberRecommendationCache(memberId);

    return {
      favoriteAuthorIds: favs.ids,
      favoriteAuthors: favs.authors,
      onboardingCompleted,
    };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function completeMemberOnboarding(
  memberId: number,
  options?: { skip?: boolean; authorIds?: unknown }
): Promise<{
  favoriteAuthorIds: number[];
  favoriteAuthors: ApiAuthor[];
  onboardingCompleted: boolean;
}> {
  if (options && options.authorIds !== undefined) {
    return saveMemberFavoriteAuthors(memberId, options.authorIds, {
      completeOnboarding: true,
    });
  }

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [accountRows] = await conn.query<
      (RowDataPacket & { account_status: string })[]
    >(
      `SELECT account_status
       FROM member_accounts
       WHERE member_id = ?
       FOR UPDATE`,
      [memberId]
    );

    if (accountRows.length === 0 || accountRows[0].account_status !== 'active') {
      throw new AuthServiceError(
        403,
        'ACCOUNT_NOT_ACTIVE',
        '활성 상태의 회원 계정에서만 온보딩을 완료할 수 있습니다.',
        '권한 오류'
      );
    }

    if (options?.skip) {
      await conn.query(`DELETE FROM favorite_authors WHERE member_id = ?`, [memberId]);
    }

    await conn.query(
      `UPDATE member_accounts
       SET onboarding_completed = TRUE
       WHERE member_id = ?`,
      [memberId]
    );

    const favs = await fetchMemberFavoriteAuthorsInternal(memberId, conn);
    await conn.commit();
    invalidateMemberRecommendationCache(memberId);

    return {
      favoriteAuthorIds: favs.ids,
      favoriteAuthors: favs.authors,
      onboardingCompleted: true,
    };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}
