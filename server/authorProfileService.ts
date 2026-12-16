import type { RowDataPacket } from 'mysql2/promise';
import { getDbPool } from './db.ts';

export type AuthorProfileImageStatus =
  | 'found'
  | 'no_image'
  | 'unverified'
  | 'license_rejected'
  | 'not_eligible'
  | 'rate_limited'
  | 'timeout'
  | 'upstream_error';

export interface AuthorProfileImageResult {
  authorId: number;
  name: string | null;
  wikidataId: string | null;
  verified: boolean;
  verificationBasis: string | null;
  hasVerifiedImage: boolean;
  imageUrl: string | null;
  commonsPageUrl: string | null;
  fileName: string | null;
  licenseShortName: string | null;
  licenseUrl: string | null;
  usageTerms: string | null;
  artist: string | null;
  credit: string | null;
  attributionRequired: boolean;
  attributionText: string | null;
  status: AuthorProfileImageStatus;
}

export type AuthorProfileImageServiceOutcome =
  | { ok: true; data: AuthorProfileImageResult }
  | {
      ok: false;
      httpStatus: 400;
      code: string;
      category: string;
      message: string;
    };

export type AuthorProfileImageBinaryOutcome =
  | {
      ok: true;
      data: {
        buffer: Buffer;
        contentType: 'image/jpeg' | 'image/png' | 'image/webp';
      };
    }
  | {
      ok: false;
      httpStatus: 400 | 404 | 429 | 502 | 504;
      code: string;
      category: string;
      message: string;
    };

interface VerifiedAuthorTarget {
  authorId: number;
  dbName: string;
  qid: string;
  expectedLabels: string[];
  expectedOccupations: string[];
  expectedNotableWorks: string[];
  expectedBookKeywords: string[];
}

/**
 * 1차 테스트에서 사전 검증된 대표 작가 5인 매핑 유지
 */
const VERIFIED_AUTHOR_TARGETS = new Map<number, VerifiedAuthorTarget>([
  [
    157771,
    {
      authorId: 157771,
      dbName: '한강',
      qid: 'Q5646626',
      expectedLabels: ['한강', 'Han Kang', '韓江'],
      expectedOccupations: ['Q36180', 'Q6625963', 'Q15949613', 'Q49757'],
      expectedNotableWorks: ['Q24082770', 'Q19657306', 'Q56318699', 'Q111913999', 'Q131247017'],
      expectedBookKeywords: ['채식주의자', '소년이 온다', '작별하지 않는다'],
    },
  ],
  [
    87636,
    {
      authorId: 87636,
      dbName: '신경숙',
      qid: 'Q384293',
      expectedLabels: ['신경숙', 'Shin Kyung-sook', '申京淑'],
      expectedOccupations: ['Q36180', 'Q6625963'],
      expectedNotableWorks: ['Q7204229', 'Q136750303'],
      expectedBookKeywords: ['엄마를 부탁해', '외딴방'],
    },
  ],
  [
    37231,
    {
      authorId: 37231,
      dbName: '김영하',
      qid: 'Q140135',
      expectedLabels: ['김영하', 'Kim Young-ha', '金英夏'],
      expectedOccupations: ['Q36180'],
      expectedNotableWorks: ['Q27044719', 'Q16652381', 'Q96415891'],
      expectedBookKeywords: ['살인자의 기억법', '빛의 제국'],
    },
  ],
  [
    63195,
    {
      authorId: 63195,
      dbName: '무라카미 하루키',
      qid: 'Q134798',
      expectedLabels: ['무라카미 하루키', 'Haruki Murakami', '村上春樹'],
      expectedOccupations: ['Q36180', 'Q6625963', 'Q15949613'],
      expectedNotableWorks: ['Q208971', 'Q751348', 'Q579744', 'Q976992', 'Q2279794'],
      expectedBookKeywords: ['1Q84', '상실의 시대', '해변의 카프카'],
    },
  ],
  [
    105580,
    {
      authorId: 105580,
      dbName: '요코야마 미쓰테루',
      qid: 'Q471133',
      expectedLabels: ['요코야마 미쓰테루', 'Mitsuteru Yokoyama', '横山光輝'],
      expectedOccupations: ['Q191633', 'Q28389', 'Q15296811'],
      expectedNotableWorks: ['Q15262454', 'Q95159', 'Q632755', 'Q797626'],
      expectedBookKeywords: ['전략삼국지'],
    },
  ],
]);

/**
 * Wikidata 직업(P106) 중 도서 저술·번역·만화·학술 저작 관련 허용 QID
 */
const AUTHOR_OCCUPATION_QIDS = new Set<string>([
  'Q36180', // writer
  'Q482980', // author
  'Q6625963', // novelist
  'Q49757', // poet
  'Q15949613', // essayist
  'Q214917', // playwright
  'Q191633', // manga artist
  'Q715301', // comics artist
  'Q28389', // screenwriter
  'Q15296811', // illustrator
  'Q4853732', // children's writer
  'Q18844224', // science fiction writer
  'Q10297252', // crime fiction writer
  'Q15980158', // non-fiction writer
  'Q333634', // translator
  'Q1930187', // journalist
  'Q4263842', // literary critic
  'Q6430706', // critic
  'Q1086863', // columnist
  'Q18814623', // biographer
  'Q18939491', // diarist
  'Q822146', // lyricist
  'Q8246794', // blogger
  'Q201788', // historian
  'Q4964182', // philosopher
  'Q188094', // economist
  'Q1622272', // university teacher
  'Q121594', // professor
  'Q1650915', // researcher
  'Q901', // scientist
  'Q170790', // mathematician
  'Q169470', // physicist
  'Q212980', // psychologist
  'Q2306091', // sociologist
  'Q1238570', // political scientist
  'Q974144', // educator
  'Q39631', // physician
  'Q42973', // architect
  'Q1234713', // theologian
  'Q186360', // nurse (when paired with writer/novelist such as 정유정)
  'Q205375', // inventor
  'Q81096', // engineer
]);

const PRIMARY_LITERARY_OCCUPATIONS = new Set<string>([
  'Q36180',
  'Q482980',
  'Q6625963',
  'Q49757',
  'Q15949613',
  'Q214917',
  'Q191633',
  'Q715301',
  'Q4853732',
  'Q18844224',
  'Q10297252',
  'Q15980158',
  'Q333634',
  'Q4263842',
  'Q18814623',
]);

const WIKIMEDIA_USER_AGENT =
  'CentralLibraryDigitalPortal/1.0 (https://www.wikidata.org; wikidata-commons-author-profile)';
const EXTERNAL_TIMEOUT_MS = 5000;
const TOTAL_RESOLUTION_BUDGET_MS = 12000;
const MAX_CONCURRENT_EXTERNAL_REQUESTS = 2;
const MAX_CACHE_ENTRIES = 2000;
const CACHE_TTL_FOUND_MS = 15 * 60 * 1000;
const CACHE_TTL_NO_IMAGE_MS = 15 * 60 * 1000;
const CACHE_TTL_UNVERIFIED_MS = 15 * 60 * 1000;
const CACHE_TTL_ERROR_MS = 60 * 1000;
const DEFAULT_RATE_LIMIT_COOLDOWN_MS = 30 * 1000;

interface CacheEntry {
  value: AuthorProfileImageResult;
  expiresAt: number;
}

const profileCache = new Map<number, CacheEntry>();
const inFlightRequests = new Map<number, Promise<AuthorProfileImageResult>>();
const MAX_IMAGE_BINARY_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_BINARY_CACHE_ENTRIES = 120;
const imageBinaryCache = new Map<
  string,
  {
    buffer: Buffer;
    contentType: 'image/jpeg' | 'image/png' | 'image/webp';
    expiresAt: number;
  }
>();
const inFlightBinaryRequests = new Map<
  string,
  Promise<AuthorProfileImageBinaryOutcome>
>();
let wikimediaCooldownUntil = 0;

let activeExternalCount = 0;
const waitQueue: Array<() => void> = [];

function acquireExternalSlot(): Promise<void> {
  if (activeExternalCount < MAX_CONCURRENT_EXTERNAL_REQUESTS) {
    activeExternalCount += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    waitQueue.push(() => {
      activeExternalCount += 1;
      resolve();
    });
  });
}

function releaseExternalSlot() {
  activeExternalCount = Math.max(0, activeExternalCount - 1);
  const next = waitQueue.shift();
  if (next) next();
}

async function withExternalLimit<T>(fn: () => Promise<T>): Promise<T> {
  await acquireExternalSlot();
  try {
    return await fn();
  } finally {
    releaseExternalSlot();
  }
}

function getCachedProfile(authorId: number): AuthorProfileImageResult | null {
  const entry = profileCache.get(authorId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    profileCache.delete(authorId);
    return null;
  }
  return entry.value;
}

function setCachedProfile(authorId: number, value: AuthorProfileImageResult) {
  if (profileCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = profileCache.keys().next().value;
    if (oldest !== undefined) profileCache.delete(oldest);
  }

  let ttl = CACHE_TTL_ERROR_MS;
  if (value.status === 'found') ttl = CACHE_TTL_FOUND_MS;
  else if (value.status === 'no_image') ttl = CACHE_TTL_NO_IMAGE_MS;
  else if (value.status === 'unverified' || value.status === 'license_rejected') {
    ttl = CACHE_TTL_UNVERIFIED_MS;
  }

  profileCache.set(authorId, {
    value,
    expiresAt: Date.now() + ttl,
  });
}

function parseRetryAfterMs(headerVal: string | null): number {
  if (!headerVal) return DEFAULT_RATE_LIMIT_COOLDOWN_MS;
  const seconds = Number(headerVal.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(120_000, Math.max(5_000, seconds * 1000));
  }
  const dateMs = Date.parse(headerVal.trim());
  if (Number.isFinite(dateMs)) {
    return Math.min(120_000, Math.max(5_000, dateMs - Date.now()));
  }
  return DEFAULT_RATE_LIMIT_COOLDOWN_MS;
}

function stripHtmlToPlainText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || null;
}

function isSafeHttpsUrl(raw: unknown, allowedHosts: string[]): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!allowedHosts.some((h) => host === h || host.endsWith(`.${h}`))) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function isReusableCommonsLicense(meta: {
  licenseShortName: string | null;
  usageTerms: string | null;
  nonFree: string | null;
  restrictions: string | null;
}): boolean {
  if (meta.nonFree && meta.nonFree.toLowerCase() === 'true') {
    return false;
  }
  const combined = `${meta.licenseShortName ?? ''} ${meta.usageTerms ?? ''} ${meta.restrictions ?? ''}`.toLowerCase();
  if (
    combined.includes('fair use') ||
    combined.includes('non-free') ||
    combined.includes('all rights reserved') ||
    combined.includes('no permission')
  ) {
    return false;
  }

  const short = (meta.licenseShortName ?? '').toLowerCase();
  const terms = (meta.usageTerms ?? '').toLowerCase();
  const licenseText = `${short} ${terms}`;

  return (
    licenseText.includes('cc by') ||
    licenseText.includes('cc-by') ||
    licenseText.includes('cc0') ||
    licenseText.includes('public domain') ||
    licenseText.includes('copyrighted free use') ||
    licenseText.includes('gfdl') ||
    licenseText.includes('fal') ||
    /^pd\b/.test(short.trim())
  );
}

async function fetchWikimediaJson<T>(
  url: string,
  deadlineMs: number
): Promise<
  | { ok: true; data: T }
  | { ok: false; status: 'rate_limited' | 'timeout' | 'upstream_error' }
> {
  if (Date.now() < wikimediaCooldownUntil) {
    return { ok: false, status: 'rate_limited' };
  }

  const remainingMs = deadlineMs - Date.now();
  if (remainingMs <= 300) {
    return { ok: false, status: 'timeout' };
  }

  return withExternalLimit(async () => {
    const budgetRemaining = deadlineMs - Date.now();
    if (budgetRemaining <= 300) {
      return { ok: false, status: 'timeout' as const };
    }
    const timeoutMs = Math.min(EXTERNAL_TIMEOUT_MS, budgetRemaining);

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': WIKIMEDIA_USER_AGENT,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (res.status === 429) {
        wikimediaCooldownUntil = Date.now() + parseRetryAfterMs(res.headers.get('retry-after'));
        return { ok: false, status: 'rate_limited' as const };
      }

      if (!res.ok) {
        return { ok: false, status: 'upstream_error' as const };
      }

      const data = (await res.json()) as T;
      return { ok: true, data };
    } catch (err) {
      const name = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
      if (name === 'TimeoutError' || name === 'AbortError') {
        return { ok: false, status: 'timeout' as const };
      }
      return { ok: false, status: 'upstream_error' as const };
    }
  });
}

function cleanAuthorNameForSearch(rawName: string): string {
  return rawName
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeNameToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[\s·•.\-_,]/g, '')
    .trim();
}

function isNonLookupAuthorName(name: string): boolean {
  const cleaned = cleanAuthorNameForSearch(name);
  if (cleaned.length < 2) return true;
  const lower = cleaned.toLowerCase();
  return (
    lower.includes('편집부') ||
    lower.includes('편찬위') ||
    lower.includes('저자 미상') ||
    lower.includes('작자 미상') ||
    lower.includes('지은이 없음') ||
    lower === '미상' ||
    lower === '무명' ||
    lower === 'various' ||
    lower === 'anonymous' ||
    lower === 'unknown' ||
    cleaned.includes('외 ') ||
    cleaned.includes('등 ')
  );
}

function normalizeBookTitleForMatch(rawTitle: string): string {
  return rawTitle
    .replace(/^\([^)]{1,20}\)\s*/, '') // leading series tags like (Who?) or (코믹 메이플스토리)
    .split(/[:=]/)[0]
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\([^)]*\)/g, '')
    .toLowerCase()
    .replace(/[\s·•.\-_,!?'"“”‘’《》「」『』]/g, '')
    .trim();
}

function extractBookMatchTokens(titles: string[]): Array<{ raw: string; normalized: string }> {
  const seen = new Set<string>();
  const tokens: Array<{ raw: string; normalized: string }> = [];

  for (const title of titles) {
    const cleanMain = title
      .replace(/^\([^)]{1,20}\)\s*/, '')
      .split(/[:=]/)[0]
      .replace(/\[[^\]]*\]/g, '')
      .replace(/\([^)]*\)/g, '')
      .trim();
    const norm = normalizeBookTitleForMatch(title);
    if (norm.length >= 2 && !seen.has(norm)) {
      seen.add(norm);
      tokens.push({ raw: cleanMain, normalized: norm });
    }
  }
  return tokens;
}

interface DbAuthorCheckRow extends RowDataPacket {
  author_name: string;
}

interface DbAuthorBookRow extends RowDataPacket {
  title: string;
}

interface DbResolvedAuthorIdentityRow extends RowDataPacket {
  original_author_id: number;
  original_author_name: string;
  canonical_author_id: number;
  canonical_author_name: string;
  authority_id: number | null;
  identity_status: string;
}

interface DbVerifiedAuthorityMetaRow extends RowDataPacket {
  wikidata_qid: string | null;
  original_name: string | null;
}

interface DbVerifiedVariantIdRow extends RowDataPacket {
  author_id: number;
}

interface ResolvedAuthorIdentityContext {
  found: boolean;
  canonicalId: number;
  canonicalName: string;
  identityStatus: 'verified' | 'uncertain' | 'original';
  wikidataQid: string | null;
  originalName: string | null;
  allAuthorIds: number[];
}

async function resolveCanonicalAuthorContext(
  rawAuthorId: number
): Promise<ResolvedAuthorIdentityContext> {
  try {
    const pool = getDbPool();
    const [identityRows] = await pool.query<DbResolvedAuthorIdentityRow[]>(
      `SELECT original_author_id,
              original_author_name,
              canonical_author_id,
              canonical_author_name,
              authority_id,
              identity_status
       FROM v_author_identity
       WHERE original_author_id = ?
       LIMIT 1`,
      [rawAuthorId]
    );

    if (identityRows.length === 0) {
      return {
        found: false,
        canonicalId: rawAuthorId,
        canonicalName: '',
        identityStatus: 'original',
        wikidataQid: null,
        originalName: null,
        allAuthorIds: [rawAuthorId],
      };
    }

    const row = identityRows[0];
    const canonicalId = Number(row.canonical_author_id);
    const canonicalName = row.canonical_author_name?.trim() || '';
    const isVerified =
      row.identity_status === 'verified' && row.authority_id !== null;

    let wikidataQid: string | null = null;
    let originalName: string | null = null;
    const allAuthorIds: number[] = [canonicalId];

    if (isVerified && row.authority_id !== null) {
      const authorityId = Number(row.authority_id);
      const [authRows] = await pool.query<DbVerifiedAuthorityMetaRow[]>(
        `SELECT wikidata_qid, original_name
         FROM author_authorities
         WHERE authority_id = ?
         LIMIT 1`,
        [authorityId]
      );
      if (authRows.length > 0) {
        const rawQid = authRows[0].wikidata_qid?.trim() || null;
        wikidataQid = rawQid && /^Q\d+$/.test(rawQid) ? rawQid : null;
        originalName = authRows[0].original_name?.trim() || null;
      }

      const [variantRows] = await pool.query<DbVerifiedVariantIdRow[]>(
        `SELECT author_id
         FROM author_authority_map
         WHERE authority_id = ?
           AND verification_status = 'verified'`,
        [authorityId]
      );
      for (const v of variantRows) {
        const vid = Number(v.author_id);
        if (!allAuthorIds.includes(vid)) {
          allAuthorIds.push(vid);
        }
      }
    }

    return {
      found: true,
      canonicalId,
      canonicalName,
      identityStatus: isVerified
        ? 'verified'
        : row.identity_status === 'uncertain'
          ? 'uncertain'
          : 'original',
      wikidataQid,
      originalName,
      allAuthorIds,
    };
  } catch {
    return {
      found: false,
      canonicalId: rawAuthorId,
      canonicalName: '',
      identityStatus: 'original',
      wikidataQid: null,
      originalName: null,
      allAuthorIds: [rawAuthorId],
    };
  }
}

async function fetchDbAuthorWithBooks(
  authorIds: number[],
  fallbackName?: string
): Promise<{
  found: boolean;
  dbName: string;
  bookTitles: string[];
}> {
  const safeIds = Array.from(
    new Set(authorIds.filter((id) => Number.isInteger(id) && id > 0))
  );
  if (safeIds.length === 0) {
    return { found: false, dbName: '', bookTitles: [] };
  }

  try {
    const pool = getDbPool();
    let dbName = fallbackName?.trim() || '';
    if (!dbName) {
      const [authorRows] = await pool.query<DbAuthorCheckRow[]>(
        `SELECT author_name FROM authors WHERE author_id = ? LIMIT 1`,
        [safeIds[0]]
      );
      if (authorRows.length === 0) {
        return { found: false, dbName: '', bookTitles: [] };
      }
      dbName = authorRows[0].author_name?.trim() || '';
    }

    const placeholders = safeIds.map(() => '?').join(', ');
    const [bookRows] = await pool.query<DbAuthorBookRow[]>(
      `SELECT b.title
       FROM (
         SELECT DISTINCT ba.isbn13
         FROM book_authors ba
         WHERE ba.author_id IN (${placeholders})
       ) vb
       INNER JOIN books b ON b.isbn13 = vb.isbn13
       LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
       ORDER BY COALESCE(bp.total_loans, 0) DESC, b.isbn13 ASC
       LIMIT 30`,
      safeIds
    );

    const bookTitles = bookRows
      .map((r) => r.title?.trim())
      .filter((t): t is string => Boolean(t));

    return { found: true, dbName, bookTitles };
  } catch {
    return { found: false, dbName: '', bookTitles: [] };
  }
}

interface WbSearchResponse {
  search?: Array<{ id?: string; label?: string; description?: string }>;
}

interface WbEntityClaim {
  mainsnak?: {
    datavalue?: {
      value?: string | { id?: string };
    };
  };
}

interface WbEntity {
  id?: string;
  labels?: Record<string, { value?: string }>;
  aliases?: Record<string, Array<{ value?: string }>>;
  descriptions?: Record<string, { value?: string }>;
  claims?: {
    P31?: WbEntityClaim[];
    P106?: WbEntityClaim[];
    P800?: WbEntityClaim[];
    P18?: WbEntityClaim[];
  };
  sitelinks?: Record<string, { site?: string; title?: string }>;
}

interface WbGetEntitiesResponse {
  entities?: Record<string, WbEntity>;
}

interface WikipediaExtractResponse {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        extract?: string;
      }
    >;
  };
}

interface CommonsImageInfoResponse {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        missing?: string;
        imageinfo?: Array<{
          url?: string;
          thumburl?: string;
          descriptionurl?: string;
          mime?: string;
          width?: number;
          height?: number;
          extmetadata?: Record<string, { value?: string }>;
        }>;
      }
    >;
  };
}

function extractClaimIds(claims?: WbEntityClaim[]): string[] {
  return (claims ?? [])
    .map((c) => {
      const val = c.mainsnak?.datavalue?.value;
      return typeof val === 'object' && val !== null ? val.id : undefined;
    })
    .filter((id): id is string => Boolean(id));
}

function buildEmptyResult(
  authorId: number,
  name: string | null,
  status: AuthorProfileImageStatus,
  extras?: Partial<AuthorProfileImageResult>
): AuthorProfileImageResult {
  return {
    authorId,
    name,
    wikidataId: null,
    verified: false,
    verificationBasis: null,
    hasVerifiedImage: false,
    imageUrl: null,
    commonsPageUrl: null,
    fileName: null,
    licenseShortName: null,
    licenseUrl: null,
    usageTerms: null,
    artist: null,
    credit: null,
    attributionRequired: false,
    attributionText: null,
    status,
    ...extras,
  };
}

async function resolveCommonsImageFromFile(
  authorId: number,
  dbName: string,
  wikidataId: string,
  verificationBasis: string,
  fileName: string,
  deadlineMs: number
): Promise<AuthorProfileImageResult> {
  const commonsUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(
    `File:${fileName}`
  )}&prop=imageinfo&iiprop=url|extmetadata|mime|size&iiurlwidth=400&format=json`;
  const commonsRes = await fetchWikimediaJson<CommonsImageInfoResponse>(commonsUrl, deadlineMs);
  if (!commonsRes.ok) {
    return buildEmptyResult(authorId, dbName, commonsRes.status, {
      wikidataId,
      verified: true,
      verificationBasis,
      fileName,
    });
  }

  const pages = Object.values(commonsRes.data.query?.pages ?? {});
  const imageInfo = pages[0]?.imageinfo?.[0];
  if (!imageInfo) {
    return buildEmptyResult(authorId, dbName, 'no_image', {
      wikidataId,
      verified: true,
      verificationBasis,
      fileName,
    });
  }

  const mime = (imageInfo.mime ?? '').toLowerCase();
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
    return buildEmptyResult(authorId, dbName, 'license_rejected', {
      wikidataId,
      verified: true,
      verificationBasis,
      fileName,
    });
  }

  const meta = imageInfo.extmetadata ?? {};
  const licenseShortName = stripHtmlToPlainText(meta.LicenseShortName?.value);
  const usageTerms = stripHtmlToPlainText(meta.UsageTerms?.value);
  const nonFree = stripHtmlToPlainText(meta.NonFree?.value);
  const restrictions = stripHtmlToPlainText(meta.Restrictions?.value);

  if (
    !isReusableCommonsLicense({
      licenseShortName,
      usageTerms,
      nonFree,
      restrictions,
    })
  ) {
    return buildEmptyResult(authorId, dbName, 'license_rejected', {
      wikidataId,
      verified: true,
      verificationBasis,
      fileName,
      licenseShortName,
      usageTerms,
    });
  }

  const safeImageUrl =
    isSafeHttpsUrl(imageInfo.thumburl, ['upload.wikimedia.org', 'thumb.wikimedia.org']) ??
    isSafeHttpsUrl(imageInfo.url, ['upload.wikimedia.org', 'thumb.wikimedia.org']);
  const safeCommonsPageUrl = isSafeHttpsUrl(imageInfo.descriptionurl, [
    'commons.wikimedia.org',
  ]);
  const safeLicenseUrl = isSafeHttpsUrl(meta.LicenseUrl?.value, [
    'creativecommons.org',
    'commons.wikimedia.org',
    'gnu.org',
  ]);

  if (!safeImageUrl) {
    return buildEmptyResult(authorId, dbName, 'upstream_error', {
      wikidataId,
      verified: true,
      verificationBasis,
      fileName,
    });
  }

  const artist = stripHtmlToPlainText(meta.Artist?.value);
  const credit = stripHtmlToPlainText(meta.Credit?.value);
  const attributionRequired =
    (meta.AttributionRequired?.value ?? '').toLowerCase() === 'true';

  const attributionParts = [
    artist ? `저작자: ${artist}` : null,
    licenseShortName ? `라이선스: ${licenseShortName}` : null,
    '출처: Wikimedia Commons',
  ].filter(Boolean);

  return {
    authorId,
    name: dbName,
    wikidataId,
    verified: true,
    verificationBasis,
    hasVerifiedImage: true,
    imageUrl: safeImageUrl,
    commonsPageUrl: safeCommonsPageUrl,
    fileName,
    licenseShortName,
    licenseUrl: safeLicenseUrl,
    usageTerms,
    artist,
    credit,
    attributionRequired,
    attributionText: attributionParts.join(' · '),
    status: 'found',
  };
}

async function resolvePinnedAuthorProfileImage(
  target: VerifiedAuthorTarget,
  context: ResolvedAuthorIdentityContext,
  deadlineMs: number
): Promise<AuthorProfileImageResult> {
  const dbInfo = await fetchDbAuthorWithBooks(context.allAuthorIds, context.canonicalName);
  const titlesJoined = dbInfo.bookTitles.join(' || ');
  const matchedKeyword =
    target.expectedBookKeywords.find((kw) => titlesJoined.includes(kw)) ?? null;

  if (!dbInfo.found || dbInfo.dbName !== target.dbName || !matchedKeyword) {
    return buildEmptyResult(target.authorId, target.dbName, 'unverified');
  }

  const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
    target.dbName
  )}&language=ko&uselang=ko&type=item&limit=6&format=json`;
  const searchRes = await fetchWikimediaJson<WbSearchResponse>(searchUrl, deadlineMs);
  if (!searchRes.ok) {
    return buildEmptyResult(target.authorId, dbInfo.dbName, searchRes.status);
  }

  const candidateIds = Array.from(
    new Set([
      ...(searchRes.data.search ?? [])
        .map((item) => item.id?.trim())
        .filter((id): id is string => Boolean(id && /^Q\d+$/.test(id))),
      target.qid,
    ])
  );

  const entitiesUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
    candidateIds.join('|')
  )}&props=labels|descriptions|aliases|claims&languages=ko|en|ja&format=json`;
  const entitiesRes = await fetchWikimediaJson<WbGetEntitiesResponse>(entitiesUrl, deadlineMs);
  if (!entitiesRes.ok) {
    return buildEmptyResult(target.authorId, dbInfo.dbName, entitiesRes.status);
  }

  const matchedEntity = entitiesRes.data.entities?.[target.qid];
  if (!matchedEntity) {
    return buildEmptyResult(target.authorId, dbInfo.dbName, 'unverified');
  }

  const p31Ids = extractClaimIds(matchedEntity.claims?.P31);
  const p106Ids = extractClaimIds(matchedEntity.claims?.P106);
  const p800Ids = extractClaimIds(matchedEntity.claims?.P800);

  const labelSet = new Set(
    [
      matchedEntity.labels?.ko?.value,
      matchedEntity.labels?.en?.value,
      matchedEntity.labels?.ja?.value,
      ...(matchedEntity.aliases?.ko ?? []).map((a) => a.value),
    ]
      .filter((v): v is string => Boolean(v))
      .map((v) => v.trim())
  );

  const isHuman = p31Ids.includes('Q5');
  const labelMatches = target.expectedLabels.some((lbl) => labelSet.has(lbl));
  const occupationMatches = target.expectedOccupations.some((occ) => p106Ids.includes(occ));
  const workMatches = target.expectedNotableWorks.some((wrk) => p800Ids.includes(wrk));

  if (!isHuman || !labelMatches || !occupationMatches || !workMatches) {
    return buildEmptyResult(target.authorId, dbInfo.dbName, 'unverified', {
      wikidataId: target.qid,
    });
  }

  const verificationBasis = `Wikidata ${target.qid} (${[
    matchedEntity.labels?.ko?.value,
    matchedEntity.labels?.en?.value,
    matchedEntity.labels?.ja?.value,
  ]
    .filter(Boolean)
    .join(' / ')}) · DB 도서 '${matchedKeyword}' 및 P106·P800 일치`;

  const p18Val = matchedEntity.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
  const fileName = typeof p18Val === 'string' ? p18Val.trim() : '';
  if (!fileName) {
    return buildEmptyResult(target.authorId, dbInfo.dbName, 'no_image', {
      wikidataId: target.qid,
      verified: true,
      verificationBasis,
    });
  }

  return resolveCommonsImageFromFile(
    target.authorId,
    dbInfo.dbName,
    target.qid,
    verificationBasis,
    fileName,
    deadlineMs
  );
}

function isCandidateNameMatch(
  entity: WbEntity,
  cleanedDbName: string,
  verifiedOriginalName?: string | null
): boolean {
  const normDb = normalizeNameToken(cleanedDbName);
  const normOriginal = verifiedOriginalName ? normalizeNameToken(verifiedOriginalName) : '';
  if (normDb.length < 2 && normOriginal.length < 2) return false;

  const hasHangul = /[가-힣]/.test(cleanedDbName);
  const koNames = [
    entity.labels?.ko?.value,
    ...(entity.aliases?.ko ?? []).map((a) => a.value),
  ].filter((v): v is string => Boolean(v));

  const intlNames = [
    entity.labels?.en?.value,
    entity.labels?.ja?.value,
    ...(entity.aliases?.en ?? []).map((a) => a.value),
    ...(entity.aliases?.ja ?? []).map((a) => a.value),
  ].filter((v): v is string => Boolean(v));

  if (normDb.length >= 2) {
    const primaryPool = hasHangul ? koNames : [...koNames, ...intlNames];
    if (primaryPool.some((cand) => normalizeNameToken(cand) === normDb)) {
      return true;
    }
  }

  if (normOriginal.length >= 2) {
    const allPool = [...koNames, ...intlNames];
    if (allPool.some((cand) => normalizeNameToken(cand) === normOriginal)) {
      return true;
    }
  }

  return false;
}

function getCandidateAuthorRoleInfo(entity: WbEntity): {
  isAuthorOccupation: boolean;
  isPrimaryLiterary: boolean;
} {
  const p106Ids = extractClaimIds(entity.claims?.P106);
  const isAuthorOccupation = p106Ids.some((occ) => AUTHOR_OCCUPATION_QIDS.has(occ));
  const isPrimaryLiterary = p106Ids.some((occ) => PRIMARY_LITERARY_OCCUPATIONS.has(occ));
  return { isAuthorOccupation, isPrimaryLiterary };
}

async function verifyWorksViaWikipedia(
  entity: WbEntity,
  bookTokens: Array<{ raw: string; normalized: string }>,
  deadlineMs: number
): Promise<string[]> {
  if (bookTokens.length === 0) return [];

  const koTitle = entity.sitelinks?.kowiki?.title;
  const enTitle = entity.sitelinks?.enwiki?.title;
  const wikiHost = koTitle ? 'ko.wikipedia.org' : enTitle ? 'en.wikipedia.org' : null;
  const wikiTitle = koTitle ?? enTitle ?? null;
  if (!wikiHost || !wikiTitle) return [];

  const url = `https://${wikiHost}/w/api.php?action=query&prop=extracts&explaintext=1&exchars=1600&titles=${encodeURIComponent(
    wikiTitle
  )}&format=json`;
  const res = await fetchWikimediaJson<WikipediaExtractResponse>(url, deadlineMs);
  if (!res.ok) return [];

  const extract = Object.values(res.data.query?.pages ?? {})[0]?.extract ?? '';
  if (!extract) return [];

  const normalizedExtract = extract
    .toLowerCase()
    .replace(/[\s·•.\-_,!?'"“”‘’《》「」『』]/g, '');

  const matchedTitles: string[] = [];
  for (const token of bookTokens) {
    // Avoid 2-char generic false positives inside long prose unless surrounded or >= 3 chars
    if (token.normalized.length < 3) continue;
    if (normalizedExtract.includes(token.normalized)) {
      matchedTitles.push(token.raw);
    }
  }
  return matchedTitles;
}

async function resolveDynamicAuthorProfileImage(
  context: ResolvedAuthorIdentityContext,
  deadlineMs: number
): Promise<AuthorProfileImageResult> {
  const authorId = context.canonicalId;
  const dbInfo = await fetchDbAuthorWithBooks(context.allAuthorIds, context.canonicalName);
  if (!dbInfo.found || !dbInfo.dbName) {
    return buildEmptyResult(authorId, null, 'unverified');
  }

  if (isNonLookupAuthorName(dbInfo.dbName) || dbInfo.bookTitles.length === 0) {
    return buildEmptyResult(authorId, dbInfo.dbName, 'unverified');
  }

  const searchName = cleanAuthorNameForSearch(dbInfo.dbName);
  const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
    searchName
  )}&language=ko&uselang=ko&type=item&limit=8&format=json`;
  const searchRes = await fetchWikimediaJson<WbSearchResponse>(searchUrl, deadlineMs);
  if (!searchRes.ok && !context.wikidataQid) {
    return buildEmptyResult(authorId, dbInfo.dbName, searchRes.status);
  }

  const searchedIds = searchRes.ok
    ? (searchRes.data.search ?? [])
        .map((item) => item.id?.trim())
        .filter((id): id is string => Boolean(id && /^Q\d+$/.test(id)))
    : [];

  // Prefer verified Wikidata QID from author_authorities first while preserving full verification checks
  const candidateIds = Array.from(
    new Set([
      ...(context.wikidataQid ? [context.wikidataQid] : []),
      ...searchedIds,
    ])
  );

  if (candidateIds.length === 0 && context.originalName) {
    const enSearchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
      cleanAuthorNameForSearch(context.originalName)
    )}&language=en&uselang=ko&type=item&limit=6&format=json`;
    const enSearchRes = await fetchWikimediaJson<WbSearchResponse>(enSearchUrl, deadlineMs);
    if (enSearchRes.ok) {
      for (const item of enSearchRes.data.search ?? []) {
        const id = item.id?.trim();
        if (id && /^Q\d+$/.test(id) && !candidateIds.includes(id)) {
          candidateIds.push(id);
        }
      }
    }
  }

  if (candidateIds.length === 0) {
    return buildEmptyResult(authorId, dbInfo.dbName, 'unverified');
  }

  const entitiesUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
    candidateIds.join('|')
  )}&props=labels|descriptions|aliases|claims|sitelinks&languages=ko|en|ja&format=json`;
  const entitiesRes = await fetchWikimediaJson<WbGetEntitiesResponse>(entitiesUrl, deadlineMs);
  if (!entitiesRes.ok) {
    return buildEmptyResult(authorId, dbInfo.dbName, entitiesRes.status);
  }

  const entities = entitiesRes.data.entities ?? {};
  const shortlisted: Array<{
    qid: string;
    entity: WbEntity;
    isPrimaryLiterary: boolean;
    p18File: string | null;
    p800Ids: string[];
  }> = [];

  for (const qid of candidateIds) {
    const entity = entities[qid];
    if (!entity) continue;

    const p31Ids = extractClaimIds(entity.claims?.P31);
    if (!p31Ids.includes('Q5')) continue;

    if (!isCandidateNameMatch(entity, searchName, context.originalName)) continue;

    const { isAuthorOccupation, isPrimaryLiterary } = getCandidateAuthorRoleInfo(entity);
    if (!isAuthorOccupation) continue;

    const p18Raw = entity.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
    const p18File = typeof p18Raw === 'string' && p18Raw.trim() ? p18Raw.trim() : null;
    const p800Ids = extractClaimIds(entity.claims?.P800);

    shortlisted.push({
      qid,
      entity,
      isPrimaryLiterary,
      p18File,
      p800Ids,
    });
  }

  if (shortlisted.length === 0) {
    return buildEmptyResult(authorId, dbInfo.dbName, 'unverified');
  }

  // Batch-fetch P800 notable work labels to cross-check against DB authored books
  const allWorkIds = Array.from(
    new Set(shortlisted.flatMap((c) => c.p800Ids))
  ).slice(0, 48);

  const workLabelMap = new Map<string, string[]>();
  if (allWorkIds.length > 0) {
    const worksUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
      allWorkIds.join('|')
    )}&props=labels&languages=ko|en|ja&format=json`;
    const worksRes = await fetchWikimediaJson<WbGetEntitiesResponse>(worksUrl, deadlineMs);
    if (!worksRes.ok) {
      return buildEmptyResult(authorId, dbInfo.dbName, worksRes.status);
    }
    for (const [wid, went] of Object.entries(worksRes.data.entities ?? {})) {
      const labels = [
        went.labels?.ko?.value,
        went.labels?.en?.value,
        went.labels?.ja?.value,
      ].filter((v): v is string => Boolean(v));
      if (labels.length > 0) {
        workLabelMap.set(wid, labels);
      }
    }
  }

  const bookTokens = extractBookMatchTokens(dbInfo.bookTitles);

  // Score shortlisted candidates strictly by P800 book title match, then Wikipedia extract book match
  let verifiedCandidate: {
    qid: string;
    entity: WbEntity;
    p18File: string | null;
    matchedWorks: string[];
    basisSource: 'P800' | 'Wikipedia';
  } | null = null;

  for (const cand of shortlisted) {
    const matchedWorks: string[] = [];
    for (const wid of cand.p800Ids) {
      const labels = workLabelMap.get(wid) ?? [];
      for (const lbl of labels) {
        const normWork = normalizeBookTitleForMatch(lbl);
        if (normWork.length < 2) continue;
        const foundBook = bookTokens.find(
          (bt) =>
            bt.normalized === normWork ||
            (normWork.length >= 3 && bt.normalized.includes(normWork)) ||
            (bt.normalized.length >= 3 && normWork.includes(bt.normalized))
        );
        if (foundBook) {
          matchedWorks.push(lbl);
          break;
        }
      }
    }

    if (matchedWorks.length > 0) {
      verifiedCandidate = {
        qid: cand.qid,
        entity: cand.entity,
        p18File: cand.p18File,
        matchedWorks: Array.from(new Set(matchedWorks)),
        basisSource: 'P800',
      };
      break;
    }
  }

  // Fallback cross-check via Wikipedia article extract when P800 has no overlap (e.g. 최은영 Q65115364)
  if (!verifiedCandidate) {
    const wikiCandidates = shortlisted
      .filter((c) => c.p18File && (c.entity.sitelinks?.kowiki || c.entity.sitelinks?.enwiki))
      .sort((a, b) => Number(b.isPrimaryLiterary) - Number(a.isPrimaryLiterary))
      .slice(0, 2);

    for (const cand of wikiCandidates) {
      const matchedTitles = await verifyWorksViaWikipedia(
        cand.entity,
        bookTokens,
        deadlineMs
      );
      // Require >= 1 distinct book title match for primary literary occupation, or >= 2 for general/academic roles
      const minRequiredMatches = cand.isPrimaryLiterary ? 1 : 2;
      if (matchedTitles.length >= minRequiredMatches) {
        verifiedCandidate = {
          qid: cand.qid,
          entity: cand.entity,
          p18File: cand.p18File,
          matchedWorks: Array.from(new Set(matchedTitles)),
          basisSource: 'Wikipedia',
        };
        break;
      }
    }
  }

  if (!verifiedCandidate) {
    // Check if there was a clear literary match without P18 (for accurate status reporting, still keeps initial avatar)
    const noImageMatch = shortlisted.find((c) => c.isPrimaryLiterary && !c.p18File);
    if (noImageMatch) {
      return buildEmptyResult(authorId, dbInfo.dbName, 'no_image', {
        wikidataId: noImageMatch.qid,
      });
    }
    return buildEmptyResult(authorId, dbInfo.dbName, 'unverified');
  }

  const labelSummary = [
    verifiedCandidate.entity.labels?.ko?.value,
    verifiedCandidate.entity.labels?.en?.value,
    verifiedCandidate.entity.labels?.ja?.value,
  ]
    .filter(Boolean)
    .join(' / ');

  const verificationBasis = `Wikidata ${verifiedCandidate.qid} (${labelSummary}) · ${
    verifiedCandidate.basisSource === 'P800' ? '대표작(P800)' : '위키백과 저서'
  } '${verifiedCandidate.matchedWorks.slice(0, 2).join(', ')}' 및 DB 도서 일치`;

  if (!verifiedCandidate.p18File) {
    return buildEmptyResult(authorId, dbInfo.dbName, 'no_image', {
      wikidataId: verifiedCandidate.qid,
      verified: true,
      verificationBasis,
    });
  }

  return resolveCommonsImageFromFile(
    authorId,
    dbInfo.dbName,
    verifiedCandidate.qid,
    verificationBasis,
    verifiedCandidate.p18File,
    deadlineMs
  );
}

export async function resolveAuthorProfileImageById(
  rawAuthorId: number
): Promise<AuthorProfileImageServiceOutcome> {
  if (!Number.isInteger(rawAuthorId) || rawAuthorId <= 0) {
    return {
      ok: false,
      httpStatus: 400,
      code: 'INVALID_AUTHOR_ID',
      category: '잘못된 요청',
      message: '유효하지 않은 작가 번호입니다.',
    };
  }

  const context = await resolveCanonicalAuthorContext(rawAuthorId);
  if (!context.found) {
    return {
      ok: true,
      data: buildEmptyResult(rawAuthorId, null, 'unverified'),
    };
  }

  const canonicalId = context.canonicalId;

  const cached = getCachedProfile(canonicalId);
  if (cached) {
    return { ok: true, data: cached };
  }

  const existingTask = inFlightRequests.get(canonicalId);
  if (existingTask) {
    const data = await existingTask;
    return { ok: true, data };
  }

  const deadlineMs = Date.now() + TOTAL_RESOLUTION_BUDGET_MS;
  const pinnedTarget = VERIFIED_AUTHOR_TARGETS.get(canonicalId);

  const resolverPromise = pinnedTarget
    ? resolvePinnedAuthorProfileImage(pinnedTarget, context, deadlineMs)
    : resolveDynamicAuthorProfileImage(context, deadlineMs);

  const timeoutGuard = new Promise<AuthorProfileImageResult>((resolve) => {
    setTimeout(() => {
      resolve(
        buildEmptyResult(
          canonicalId,
          pinnedTarget?.dbName ?? (context.canonicalName || null),
          'timeout'
        )
      );
    }, TOTAL_RESOLUTION_BUDGET_MS + 500);
  });

  const task = Promise.race([resolverPromise, timeoutGuard])
    .then((result) => {
      setCachedProfile(canonicalId, result);
      return result;
    })
    .catch(() => {
      const errResult = buildEmptyResult(
        canonicalId,
        pinnedTarget?.dbName ?? (context.canonicalName || null),
        'upstream_error'
      );
      setCachedProfile(canonicalId, errResult);
      return errResult;
    })
    .finally(() => {
      inFlightRequests.delete(canonicalId);
    });

  inFlightRequests.set(canonicalId, task);
  const data = await task;
  return { ok: true, data };
}

const ALLOWED_WIKIMEDIA_IMAGE_HOSTS = ['upload.wikimedia.org', 'thumb.wikimedia.org'];

function normalizeAllowedImageMime(
  rawContentType: string | null
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (!rawContentType) return null;
  const mime = rawContentType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'image/jpeg';
  if (mime === 'image/png') return 'image/png';
  if (mime === 'image/webp') return 'image/webp';
  return null;
}

async function downloadVerifiedWikimediaImage(
  initialUrl: string
): Promise<AuthorProfileImageBinaryOutcome> {
  if (Date.now() < wikimediaCooldownUntil) {
    return {
      ok: false,
      httpStatus: 429,
      code: 'UPSTREAM_RATE_LIMITED',
      category: '요청 제한',
      message: '외부 이미지 서버 요청이 많아 잠시 후 다시 시도해 주세요.',
    };
  }

  return withExternalLimit(async () => {
    let currentUrl = initialUrl;

    try {
      for (let hop = 0; hop < 3; hop += 1) {
        const safeHopUrl = isSafeHttpsUrl(currentUrl, ALLOWED_WIKIMEDIA_IMAGE_HOSTS);
        if (!safeHopUrl) {
          return {
            ok: false,
            httpStatus: 502,
            code: 'INVALID_IMAGE_HOST',
            category: '외부 이미지 오류',
            message: '허용되지 않은 이미지 호스트입니다.',
          };
        }

        const res = await fetch(safeHopUrl, {
          method: 'GET',
          headers: {
            'User-Agent': WIKIMEDIA_USER_AGENT,
            Accept: 'image/jpeg,image/png,image/webp,*/*;q=0.5',
          },
          redirect: 'manual',
          signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS + 2000),
        });

        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get('location');
          if (!location) {
            return {
              ok: false,
              httpStatus: 502,
              code: 'UPSTREAM_REDIRECT_ERROR',
              category: '외부 이미지 오류',
              message: '이미지 리다이렉트 경로를 확인할 수 없습니다.',
            };
          }
          const nextUrl = new URL(location, safeHopUrl).toString();
          if (!isSafeHttpsUrl(nextUrl, ALLOWED_WIKIMEDIA_IMAGE_HOSTS)) {
            return {
              ok: false,
              httpStatus: 502,
              code: 'INVALID_REDIRECT_HOST',
              category: '외부 이미지 오류',
              message: '허용되지 않은 이미지 리다이렉트 대상입니다.',
            };
          }
          currentUrl = nextUrl;
          continue;
        }

        if (res.status === 429) {
          wikimediaCooldownUntil =
            Date.now() + parseRetryAfterMs(res.headers.get('retry-after'));
          return {
            ok: false,
            httpStatus: 429,
            code: 'UPSTREAM_RATE_LIMITED',
            category: '요청 제한',
            message: '외부 이미지 서버 요청이 제한되었습니다.',
          };
        }

        if (res.status === 404) {
          return {
            ok: false,
            httpStatus: 404,
            code: 'AUTHOR_IMAGE_NOT_FOUND',
            category: '조회 결과 없음',
            message: '작가 프로필 이미지를 찾을 수 없습니다.',
          };
        }

        if (!res.ok) {
          return {
            ok: false,
            httpStatus: 502,
            code: 'UPSTREAM_IMAGE_ERROR',
            category: '외부 이미지 오류',
            message: '외부 이미지 서버에서 이미지를 불러오지 못했습니다.',
          };
        }

        const contentType = normalizeAllowedImageMime(res.headers.get('content-type'));
        if (!contentType) {
          return {
            ok: false,
            httpStatus: 502,
            code: 'UNSUPPORTED_IMAGE_TYPE',
            category: '외부 이미지 오류',
            message: '허용되지 않은 이미지 형식입니다.',
          };
        }

        const contentLength = Number(res.headers.get('content-length'));
        if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BINARY_BYTES) {
          return {
            ok: false,
            httpStatus: 502,
            code: 'IMAGE_TOO_LARGE',
            category: '외부 이미지 오류',
            message: '이미지 크기가 허용 한도를 초과했습니다.',
          };
        }

        const arrayBuf = await res.arrayBuffer();
        if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_IMAGE_BINARY_BYTES) {
          return {
            ok: false,
            httpStatus: 502,
            code: 'INVALID_IMAGE_PAYLOAD',
            category: '외부 이미지 오류',
            message: '유효하지 않은 이미지 데이터입니다.',
          };
        }

        return {
          ok: true,
          data: {
            buffer: Buffer.from(arrayBuf),
            contentType,
          },
        };
      }

      return {
        ok: false,
        httpStatus: 502,
        code: 'TOO_MANY_REDIRECTS',
        category: '외부 이미지 오류',
        message: '이미지 리다이렉트 횟수가 초과되었습니다.',
      };
    } catch (err) {
      const name = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
      if (name === 'TimeoutError' || name === 'AbortError') {
        return {
          ok: false,
          httpStatus: 504,
          code: 'UPSTREAM_TIMEOUT',
          category: '외부 이미지 오류',
          message: '외부 이미지 응답 시간이 초과되었습니다.',
        };
      }
      return {
        ok: false,
        httpStatus: 502,
        code: 'UPSTREAM_IMAGE_ERROR',
        category: '외부 이미지 오류',
        message: '외부 이미지를 가져오는 중 오류가 발생했습니다.',
      };
    }
  });
}

export async function fetchVerifiedAuthorProfileImageBytes(
  rawAuthorId: number
): Promise<AuthorProfileImageBinaryOutcome> {
  const metaOutcome = await resolveAuthorProfileImageById(rawAuthorId);
  if (!metaOutcome.ok) {
    return metaOutcome;
  }

  const safeImageUrl =
    metaOutcome.data.hasVerifiedImage && metaOutcome.data.imageUrl
      ? isSafeHttpsUrl(metaOutcome.data.imageUrl, ALLOWED_WIKIMEDIA_IMAGE_HOSTS)
      : null;

  if (!safeImageUrl) {
    return {
      ok: false,
      httpStatus: 404,
      code: 'AUTHOR_IMAGE_NOT_FOUND',
      category: '조회 결과 없음',
      message: '검증된 작가 프로필 이미지가 없습니다.',
    };
  }

  const cached = imageBinaryCache.get(safeImageUrl);
  if (cached && Date.now() < cached.expiresAt) {
    return {
      ok: true,
      data: {
        buffer: cached.buffer,
        contentType: cached.contentType,
      },
    };
  }
  if (cached) {
    imageBinaryCache.delete(safeImageUrl);
  }

  const existing = inFlightBinaryRequests.get(safeImageUrl);
  if (existing) {
    return existing;
  }

  const task = downloadVerifiedWikimediaImage(safeImageUrl)
    .then((outcome) => {
      if (outcome.ok) {
        if (imageBinaryCache.size >= MAX_IMAGE_BINARY_CACHE_ENTRIES) {
          const oldest = imageBinaryCache.keys().next().value;
          if (oldest) imageBinaryCache.delete(oldest);
        }
        imageBinaryCache.set(safeImageUrl, {
          buffer: outcome.data.buffer,
          contentType: outcome.data.contentType,
          expiresAt: Date.now() + CACHE_TTL_FOUND_MS,
        });
      }
      return outcome;
    })
    .finally(() => {
      inFlightBinaryRequests.delete(safeImageUrl);
    });

  inFlightBinaryRequests.set(safeImageUrl, task);
  return task;
}
