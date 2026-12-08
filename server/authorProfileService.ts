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
 * 1차 테스트 대상 대표 작가 5인 검증 매핑
 * (사전에 TiDB Cloud authors/book_authors 및 Wikidata wbsearchentities + wbgetentities로 동일 인물 검증 완료)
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

const WIKIMEDIA_USER_AGENT =
  'CentralLibraryDigitalPortal/1.0 (https://www.wikidata.org; wikidata-commons-author-profile)';
const EXTERNAL_TIMEOUT_MS = 5000;
const MAX_CONCURRENT_EXTERNAL_REQUESTS = 2;
const CACHE_TTL_FOUND_MS = 15 * 60 * 1000;
const CACHE_TTL_NO_IMAGE_MS = 15 * 60 * 1000;
const CACHE_TTL_ERROR_MS = 60 * 1000;
const DEFAULT_RATE_LIMIT_COOLDOWN_MS = 30 * 1000;

interface CacheEntry {
  value: AuthorProfileImageResult;
  expiresAt: number;
}

const profileCache = new Map<number, CacheEntry>();
const inFlightRequests = new Map<number, Promise<AuthorProfileImageResult>>();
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
  let ttl = CACHE_TTL_ERROR_MS;
  if (value.status === 'found') ttl = CACHE_TTL_FOUND_MS;
  else if (value.status === 'no_image') ttl = CACHE_TTL_NO_IMAGE_MS;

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

async function fetchWikimediaJson<T>(url: string): Promise<
  | { ok: true; data: T }
  | { ok: false; status: 'rate_limited' | 'timeout' | 'upstream_error' }
> {
  if (Date.now() < wikimediaCooldownUntil) {
    return { ok: false, status: 'rate_limited' };
  }

  return withExternalLimit(async () => {
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': WIKIMEDIA_USER_AGENT,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
      });

      if (res.status === 429) {
        wikimediaCooldownUntil = Date.now() + parseRetryAfterMs(res.headers.get('retry-after'));
        return { ok: false, status: 'rate_limited' };
      }

      if (!res.ok) {
        return { ok: false, status: 'upstream_error' };
      }

      const data = (await res.json()) as T;
      return { ok: true, data };
    } catch (err) {
      const name = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
      if (name === 'TimeoutError' || name === 'AbortError') {
        return { ok: false, status: 'timeout' };
      }
      return { ok: false, status: 'upstream_error' };
    }
  });
}

interface DbAuthorCheckRow extends RowDataPacket {
  author_name: string;
  sample_titles: string | null;
}

async function verifyAuthorInDb(target: VerifiedAuthorTarget): Promise<{
  matched: boolean;
  dbName: string;
  matchedTitle: string | null;
}> {
  try {
    const pool = getDbPool();
    const [rows] = await pool.query<DbAuthorCheckRow[]>(
      `SELECT a.author_name,
              GROUP_CONCAT(b.title SEPARATOR ' || ') AS sample_titles
       FROM authors a
       LEFT JOIN book_authors ba ON ba.author_id = a.author_id
       LEFT JOIN books b ON b.isbn13 = ba.isbn13
       WHERE a.author_id = ?
       GROUP BY a.author_id, a.author_name
       LIMIT 1`,
      [target.authorId]
    );

    if (rows.length === 0) {
      return { matched: false, dbName: target.dbName, matchedTitle: null };
    }

    const dbName = rows[0].author_name?.trim() || '';
    const titlesText = rows[0].sample_titles ?? '';
    const nameMatches = dbName === target.dbName;
    const matchedKeyword =
      target.expectedBookKeywords.find((kw) => titlesText.includes(kw)) ?? null;

    return {
      matched: nameMatches && Boolean(matchedKeyword),
      dbName,
      matchedTitle: matchedKeyword,
    };
  } catch {
    return { matched: false, dbName: target.dbName, matchedTitle: null };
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
}

interface WbGetEntitiesResponse {
  entities?: Record<string, WbEntity>;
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

async function resolveTargetAuthorProfileImage(
  target: VerifiedAuthorTarget
): Promise<AuthorProfileImageResult> {
  // 1. Cross-check TiDB Cloud author_id & authored book titles
  const dbCheck = await verifyAuthorInDb(target);
  if (!dbCheck.matched) {
    return buildEmptyResult(target.authorId, target.dbName, 'unverified');
  }

  // 2. Query Wikidata wbsearchentities (inspect multiple candidates, never blindly pick index 0)
  const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
    target.dbName
  )}&language=ko&uselang=ko&type=item&limit=6&format=json`;
  const searchRes = await fetchWikimediaJson<WbSearchResponse>(searchUrl);
  if (!searchRes.ok) {
    return buildEmptyResult(target.authorId, dbCheck.dbName, searchRes.status);
  }

  const candidateIds = Array.from(
    new Set([
      ...(searchRes.data.search ?? [])
        .map((item) => item.id?.trim())
        .filter((id): id is string => Boolean(id && /^Q\d+$/.test(id))),
      target.qid,
    ])
  );

  // 3. Fetch full entities via wbgetentities and verify identity (P31=Q5, labels, P106, P800)
  const entitiesUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
    candidateIds.join('|')
  )}&props=labels|descriptions|aliases|claims&languages=ko|en|ja&format=json`;
  const entitiesRes = await fetchWikimediaJson<WbGetEntitiesResponse>(entitiesUrl);
  if (!entitiesRes.ok) {
    return buildEmptyResult(target.authorId, dbCheck.dbName, entitiesRes.status);
  }

  const entities = entitiesRes.data.entities ?? {};
  const matchedEntity = entities[target.qid];
  if (!matchedEntity) {
    return buildEmptyResult(target.authorId, dbCheck.dbName, 'unverified');
  }

  const extractIds = (claims?: WbEntityClaim[]) =>
    (claims ?? [])
      .map((c) => {
        const val = c.mainsnak?.datavalue?.value;
        return typeof val === 'object' && val !== null ? val.id : undefined;
      })
      .filter((id): id is string => Boolean(id));

  const p31Ids = extractIds(matchedEntity.claims?.P31);
  const p106Ids = extractIds(matchedEntity.claims?.P106);
  const p800Ids = extractIds(matchedEntity.claims?.P800);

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
    return buildEmptyResult(target.authorId, dbCheck.dbName, 'unverified', {
      wikidataId: target.qid,
    });
  }

  const verificationBasis = `Wikidata ${target.qid} (${[
    matchedEntity.labels?.ko?.value,
    matchedEntity.labels?.en?.value,
    matchedEntity.labels?.ja?.value,
  ]
    .filter(Boolean)
    .join(' / ')}) · DB 도서 '${dbCheck.matchedTitle}' 및 P106·P800 일치`;

  // 4. Check P18 image claim on Wikidata
  const p18Val = matchedEntity.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
  const fileName = typeof p18Val === 'string' ? p18Val.trim() : '';
  if (!fileName) {
    return buildEmptyResult(target.authorId, dbCheck.dbName, 'no_image', {
      wikidataId: target.qid,
      verified: true,
      verificationBasis,
    });
  }

  // 5. Query Wikimedia Commons imageinfo & extmetadata
  const commonsUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(
    `File:${fileName}`
  )}&prop=imageinfo&iiprop=url|extmetadata|mime|size&iiurlwidth=400&format=json`;
  const commonsRes = await fetchWikimediaJson<CommonsImageInfoResponse>(commonsUrl);
  if (!commonsRes.ok) {
    return buildEmptyResult(target.authorId, dbCheck.dbName, commonsRes.status, {
      wikidataId: target.qid,
      verified: true,
      verificationBasis,
      fileName,
    });
  }

  const pages = Object.values(commonsRes.data.query?.pages ?? {});
  const imageInfo = pages[0]?.imageinfo?.[0];
  if (!imageInfo) {
    return buildEmptyResult(target.authorId, dbCheck.dbName, 'no_image', {
      wikidataId: target.qid,
      verified: true,
      verificationBasis,
      fileName,
    });
  }

  const mime = (imageInfo.mime ?? '').toLowerCase();
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
    return buildEmptyResult(target.authorId, dbCheck.dbName, 'license_rejected', {
      wikidataId: target.qid,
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
    return buildEmptyResult(target.authorId, dbCheck.dbName, 'license_rejected', {
      wikidataId: target.qid,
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
    return buildEmptyResult(target.authorId, dbCheck.dbName, 'upstream_error', {
      wikidataId: target.qid,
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
    authorId: target.authorId,
    name: dbCheck.dbName,
    wikidataId: target.qid,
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

  const target = VERIFIED_AUTHOR_TARGETS.get(rawAuthorId);
  if (!target) {
    return {
      ok: true,
      data: buildEmptyResult(rawAuthorId, null, 'not_eligible'),
    };
  }

  const cached = getCachedProfile(rawAuthorId);
  if (cached) {
    return { ok: true, data: cached };
  }

  const existingTask = inFlightRequests.get(rawAuthorId);
  if (existingTask) {
    const data = await existingTask;
    return { ok: true, data };
  }

  const task = resolveTargetAuthorProfileImage(target)
    .then((result) => {
      setCachedProfile(rawAuthorId, result);
      return result;
    })
    .finally(() => {
      inFlightRequests.delete(rawAuthorId);
    });

  inFlightRequests.set(rawAuthorId, task);
  const data = await task;
  return { ok: true, data };
}
