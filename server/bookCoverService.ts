import type { RowDataPacket } from 'mysql2/promise';
import { getDbPool } from './db.ts';

export type BookCoverSource = 'yes24' | 'google_books' | 'fallback';

export type BookCoverLookupStatus =
  | 'found'
  | 'not_found'
  | 'mismatch_rejected'
  | 'rate_limited'
  | 'auth_error'
  | 'upstream_error'
  | 'missing_api_key'
  | 'timeout';

export interface BookCoverResolutionResult {
  isbn13: string;
  coverUrl: string | null;
  source: BookCoverSource;
  sourceUrl: string | null;
  status: BookCoverLookupStatus;
}

export type BookCoverServiceOutcome =
  | { ok: true; data: BookCoverResolutionResult }
  | {
      ok: false;
      httpStatus: 400 | 404 | 500 | 503;
      code: string;
      category: string;
      message: string;
    };

interface DbBookIdentityRow extends RowDataPacket {
  isbn13: string;
  title: string;
  publisher: string | null;
  author_names: string | null;
}

interface DbBookIdentity {
  isbn13: string;
  title: string;
  publisher: string | null;
  authors: string[];
}

interface ProviderOutcome {
  outcome: BookCoverLookupStatus;
  coverUrl?: string | null;
  sourceUrl?: string | null;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_CONCURRENT_EXTERNAL_REQUESTS = 3;
const EXTERNAL_TIMEOUT_MS = 6000;
const TOTAL_RESOLUTION_BUDGET_MS = 12000;
const CACHE_TTL_FOUND_MS = 15 * 60 * 1000;
const CACHE_TTL_NOT_FOUND_MS = 10 * 60 * 1000;
const CACHE_TTL_ERROR_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 2000;
const DEFAULT_RATE_LIMIT_COOLDOWN_MS = 30 * 1000;

const coverCache = new Map<string, CacheEntry<BookCoverResolutionResult>>();
const knownDbBookCache = new Map<string, { book: DbBookIdentity; expiresAt: number }>();
const inFlightRequests = new Map<string, Promise<BookCoverResolutionResult>>();

let activeExternalCount = 0;
const externalWaitQueue: Array<{ fn: () => void; priority: boolean }> = [];

const providerCooldownUntil: Record<'yes24' | 'google_books', number> = {
  yes24: 0,
  google_books: 0,
};

function acquireExternalSlot(priority = false): Promise<void> {
  if (activeExternalCount < MAX_CONCURRENT_EXTERNAL_REQUESTS) {
    activeExternalCount += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const entry = {
      fn: () => {
        activeExternalCount += 1;
        resolve();
      },
      priority,
    };
    if (priority) {
      const firstNonPriorityIdx = externalWaitQueue.findIndex((item) => !item.priority);
      if (firstNonPriorityIdx === -1) {
        externalWaitQueue.push(entry);
      } else {
        externalWaitQueue.splice(firstNonPriorityIdx, 0, entry);
      }
    } else {
      externalWaitQueue.push(entry);
    }
  });
}

function releaseExternalSlot() {
  activeExternalCount = Math.max(0, activeExternalCount - 1);
  const next = externalWaitQueue.shift();
  if (next) next.fn();
}

async function withExternalConcurrencyLimit<T>(
  priority: boolean,
  fn: () => Promise<T>
): Promise<T> {
  await acquireExternalSlot(priority);
  try {
    return await fn();
  } finally {
    releaseExternalSlot();
  }
}

export function normalizeIsbn13(raw: string): string {
  return raw.replace(/[-\s]/g, '').trim();
}

export function isValidIsbn13(isbn13: string): boolean {
  return /^\d{13}$/.test(isbn13);
}

function getCachedCover(key: string): BookCoverResolutionResult | null {
  const entry = coverCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    coverCache.delete(key);
    return null;
  }
  return entry.value;
}

function setCachedCover(key: string, value: BookCoverResolutionResult) {
  if (coverCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = coverCache.keys().next().value;
    if (oldestKey) coverCache.delete(oldestKey);
  }

  let ttl = CACHE_TTL_NOT_FOUND_MS;
  if (value.status === 'found') {
    ttl = CACHE_TTL_FOUND_MS;
  } else if (
    value.status === 'rate_limited' ||
    value.status === 'upstream_error' ||
    value.status === 'auth_error' ||
    value.status === 'missing_api_key' ||
    value.status === 'timeout'
  ) {
    ttl = CACHE_TTL_ERROR_MS;
  }

  coverCache.set(key, {
    value,
    expiresAt: Date.now() + ttl,
  });
}

function isPlaceholderCoverUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('noimg') ||
    lower.includes('no_img') ||
    lower.includes('noimage') ||
    lower.includes('no-image') ||
    lower.includes('blank.gif') ||
    lower.includes('1x1') ||
    lower.includes('default_cover')
  );
}

function sanitizeExternalHttpsUrl(
  rawUrl: unknown,
  allowedHostMatcher: string[] | ((host: string) => boolean),
  rejectPlaceholders = false
): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.')
  ) {
    return null;
  }

  const matchesAllowedHost = Array.isArray(allowedHostMatcher)
    ? allowedHostMatcher.some(
        (suffix) => host === suffix || host.endsWith(`.${suffix}`)
      )
    : allowedHostMatcher(host);

  if (!matchesAllowedHost) {
    return null;
  }

  if (parsed.protocol === 'http:') {
    parsed.protocol = 'https:';
  }

  const finalUrl = parsed.toString();
  if (rejectPlaceholders && isPlaceholderCoverUrl(finalUrl)) {
    return null;
  }
  return finalUrl;
}

function parseRetryAfterMs(retryAfterHeader: string | null): number {
  if (!retryAfterHeader) return DEFAULT_RATE_LIMIT_COOLDOWN_MS;
  const trimmed = retryAfterHeader.trim();
  const numericSeconds = Number(trimmed);
  if (Number.isFinite(numericSeconds) && numericSeconds >= 0) {
    return Math.min(120_000, Math.max(5_000, numericSeconds * 1000));
  }
  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    const diff = parsedDate - Date.now();
    return Math.min(120_000, Math.max(5_000, diff));
  }
  return DEFAULT_RATE_LIMIT_COOLDOWN_MS;
}

/**
 * Normalize text for bibliographic cross-verification so we never attach
 * an unrelated book cover when an external API catalog has an ISBN collision
 * (e.g. ISBN 9788986049510 mapping to '얼굴소묘' externally vs '전략삼국지' in TiDB).
 */
function normalizeBibliographicText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[:;,.!?·\-_'"`~\/\\|]+/g, ' ')
    .replace(/\s+/g, '')
    .trim();
}

function buildBigrams(compact: string): Set<string> {
  const grams = new Set<string>();
  if (compact.length <= 1) {
    if (compact.length === 1) grams.add(compact);
    return grams;
  }
  for (let i = 0; i < compact.length - 1; i += 1) {
    grams.add(compact.slice(i, i + 2));
  }
  return grams;
}

function hasTextMatch(dbText: string, apiText: string): boolean {
  const a = normalizeBibliographicText(dbText);
  const b = normalizeBibliographicText(apiText);
  if (!a || !b) return false;
  if (a.includes(b) || b.includes(a)) return true;

  // Check bigram overlap for subtitles/editions (e.g. '소년이 온다:한강 장편소설' vs '소년이 온다')
  const aCore = normalizeBibliographicText(dbText.split(':')[0] ?? dbText);
  const bCore = normalizeBibliographicText(apiText.split(':')[0] ?? apiText);
  if (aCore && bCore && (aCore.includes(bCore) || bCore.includes(aCore))) {
    return true;
  }

  const gramsA = buildBigrams(aCore || a);
  const gramsB = buildBigrams(bCore || b);
  let overlap = 0;
  for (const g of gramsA) {
    if (gramsB.has(g)) overlap += 1;
  }
  const minSize = Math.min(gramsA.size, gramsB.size);
  if (minSize <= 0) return false;
  return overlap / minSize >= 0.4;
}

function isCatalogRecordConsistent(
  dbBook: DbBookIdentity,
  apiTitle: string | null | undefined,
  apiAuthors: string[]
): boolean {
  const cleanApiTitle = apiTitle?.trim() ?? '';
  const cleanApiAuthors = apiAuthors.map((a) => a.trim()).filter(Boolean);

  // If the external API did not provide title or author metadata at all, accept on exact ISBN13 match
  if (!cleanApiTitle && cleanApiAuthors.length === 0) {
    return true;
  }

  // Title match is strongest signal
  if (cleanApiTitle && hasTextMatch(dbBook.title, cleanApiTitle)) {
    return true;
  }

  // Author match handles translated title differences (e.g. Korean DB title vs English Google title)
  if (dbBook.authors.length > 0 && cleanApiAuthors.length > 0) {
    for (const dbAuthor of dbBook.authors) {
      for (const apiAuthor of cleanApiAuthors) {
        if (hasTextMatch(dbAuthor, apiAuthor)) {
          return true;
        }
      }
    }
  }

  return false;
}

async function fetchDbBookIdentity(isbn13: string): Promise<DbBookIdentity | null> {
  const cached = knownDbBookCache.get(isbn13);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.book;
  }

  const pool = getDbPool();
  const [rows] = await pool.execute<DbBookIdentityRow[]>(
    `SELECT b.isbn13,
            b.title,
            b.publisher,
            GROUP_CONCAT(a.author_name SEPARATOR ' || ') AS author_names
     FROM books b
     LEFT JOIN book_authors ba ON ba.isbn13 = b.isbn13
     LEFT JOIN authors a ON a.author_id = ba.author_id
     WHERE b.isbn13 = ?
     GROUP BY b.isbn13, b.title, b.publisher
     LIMIT 1`,
    [isbn13]
  );

  if (rows.length === 0) return null;
  const row = rows[0];
  const book: DbBookIdentity = {
    isbn13: row.isbn13,
    title: row.title,
    publisher: row.publisher,
    authors: row.author_names
      ? row.author_names
          .split(' || ')
          .map((s) => s.trim())
          .filter(Boolean)
      : [],
  };

  if (knownDbBookCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = knownDbBookCache.keys().next().value;
    if (oldestKey) knownDbBookCache.delete(oldestKey);
  }
  knownDbBookCache.set(isbn13, {
    book,
    expiresAt: Date.now() + 15 * 60 * 1000,
  });
  return book;
}

function extractYes24CandidateItems(payload: unknown): Record<string, unknown>[] {
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as Record<string, unknown>;

  const dataLayer =
    root.data && typeof root.data === 'object'
      ? (root.data as Record<string, unknown>)
      : root;

  const rawItems = dataLayer.items ?? root.items;
  if (Array.isArray(rawItems)) {
    return rawItems.filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === 'object'
    );
  }
  if (rawItems && typeof rawItems === 'object') {
    return [rawItems as Record<string, unknown>];
  }
  return [];
}

async function fetchCoverFromYes24(
  dbBook: DbBookIdentity,
  priority: boolean,
  timeoutMs: number
): Promise<ProviderOutcome> {
  const apiKey = process.env.YES24_API_KEY?.trim();
  if (!apiKey) {
    return { outcome: 'missing_api_key' };
  }

  if (Date.now() < providerCooldownUntil.yes24) {
    return { outcome: 'rate_limited' };
  }

  return withExternalConcurrencyLimit(priority, async () => {
    const endpoint = new URL('https://apis.yes24.com/v1/goods/itemDetail');
    endpoint.searchParams.set('searchType', 'ISBN13');
    endpoint.searchParams.set('query', dbBook.isbn13);
    endpoint.searchParams.set('detail', 'N');

    let response: Response;
    try {
      response = await fetch(endpoint.toString(), {
        method: 'GET',
        headers: {
          'X-Api-Key': apiKey,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(Math.min(EXTERNAL_TIMEOUT_MS, timeoutMs)),
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'TimeoutError') {
        return { outcome: 'timeout' };
      }
      return { outcome: 'upstream_error' };
    }

    if (response.status === 401 || response.status === 403) {
      return { outcome: 'auth_error' };
    }
    if (response.status === 429) {
      providerCooldownUntil.yes24 =
        Date.now() + parseRetryAfterMs(response.headers.get('Retry-After'));
      return { outcome: 'rate_limited' };
    }
    if (response.status === 404) {
      return { outcome: 'not_found' };
    }
    if (!response.ok) {
      return { outcome: 'upstream_error' };
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return { outcome: 'upstream_error' };
    }

    const items = extractYes24CandidateItems(payload);
    let sawIsbnMatchWithCatalogMismatch = false;

    for (const item of items) {
      const candidateIsbn = normalizeIsbn13(String(item.isbn13 ?? ''));
      if (candidateIsbn !== dbBook.isbn13) {
        continue;
      }

      const apiTitle =
        typeof item.title === 'string'
          ? item.title
          : typeof item.goodsName === 'string'
            ? item.goodsName
            : typeof item.itemName === 'string'
              ? item.itemName
              : typeof item.name === 'string'
                ? item.name
                : '';

      const rawAuthor = item.author ?? item.authorName ?? item.authors;
      const apiAuthors = Array.isArray(rawAuthor)
        ? rawAuthor.map((a) => String(a ?? '').trim()).filter(Boolean)
        : typeof rawAuthor === 'string'
          ? rawAuthor
              .split(/[,/|]/)
              .map((s) => s.trim())
              .filter(Boolean)
          : [];

      if (!isCatalogRecordConsistent(dbBook, apiTitle, apiAuthors)) {
        sawIsbnMatchWithCatalogMismatch = true;
        continue;
      }

      const coverUrl = sanitizeExternalHttpsUrl(item.cover, ['yes24.com'], true);
      if (!coverUrl) {
        continue;
      }

      const sourceUrl = sanitizeExternalHttpsUrl(item.link, ['yes24.com']);
      return {
        outcome: 'found',
        coverUrl,
        sourceUrl,
      };
    }

    return {
      outcome: sawIsbnMatchWithCatalogMismatch ? 'mismatch_rejected' : 'not_found',
    };
  });
}

async function fetchCoverFromGoogleBooks(
  dbBook: DbBookIdentity,
  priority: boolean,
  timeoutMs: number
): Promise<ProviderOutcome> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  if (!apiKey) {
    return { outcome: 'missing_api_key' };
  }

  if (Date.now() < providerCooldownUntil.google_books) {
    return { outcome: 'rate_limited' };
  }

  return withExternalConcurrencyLimit(priority, async () => {
    const endpoint = new URL('https://www.googleapis.com/books/v1/volumes');
    endpoint.searchParams.set('q', `isbn:${dbBook.isbn13}`);
    endpoint.searchParams.set('key', apiKey);

    let response: Response;
    try {
      response = await fetch(endpoint.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(Math.min(EXTERNAL_TIMEOUT_MS, timeoutMs)),
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'TimeoutError') {
        return { outcome: 'timeout' };
      }
      return { outcome: 'upstream_error' };
    }

    if (response.status === 401) {
      return { outcome: 'auth_error' };
    }
    if (response.status === 403) {
      try {
        const errBody = await response.text();
        if (
          /rateLimitExceeded|userRateLimitExceeded|dailyLimitExceeded|quotaExceeded/i.test(
            errBody
          )
        ) {
          providerCooldownUntil.google_books =
            Date.now() + parseRetryAfterMs(response.headers.get('Retry-After'));
          return { outcome: 'rate_limited' };
        }
      } catch {
        // ignore parse failure
      }
      return { outcome: 'auth_error' };
    }
    if (response.status === 429) {
      providerCooldownUntil.google_books =
        Date.now() + parseRetryAfterMs(response.headers.get('Retry-After'));
      return { outcome: 'rate_limited' };
    }
    if (!response.ok) {
      return { outcome: 'upstream_error' };
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return { outcome: 'upstream_error' };
    }

    const root =
      payload && typeof payload === 'object'
        ? (payload as Record<string, unknown>)
        : null;
    const rawItems = root && Array.isArray(root.items) ? root.items : [];
    let sawIsbnMatchWithCatalogMismatch = false;

    for (const rawItem of rawItems) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const volumeInfo = (rawItem as Record<string, unknown>).volumeInfo;
      if (!volumeInfo || typeof volumeInfo !== 'object') continue;
      const vInfo = volumeInfo as Record<string, unknown>;

      const identifiers = Array.isArray(vInfo.industryIdentifiers)
        ? vInfo.industryIdentifiers
        : [];

      const hasExactIsbn13Match = identifiers.some((ident) => {
        if (!ident || typeof ident !== 'object') return false;
        const rec = ident as Record<string, unknown>;
        return (
          rec.type === 'ISBN_13' &&
          normalizeIsbn13(String(rec.identifier ?? '')) === dbBook.isbn13
        );
      });

      if (!hasExactIsbn13Match) {
        continue;
      }

      const apiTitle = typeof vInfo.title === 'string' ? vInfo.title : '';
      const apiAuthors = Array.isArray(vInfo.authors)
        ? vInfo.authors.map((a) => String(a ?? '').trim()).filter(Boolean)
        : [];

      if (!isCatalogRecordConsistent(dbBook, apiTitle, apiAuthors)) {
        sawIsbnMatchWithCatalogMismatch = true;
        continue;
      }

      const imageLinks =
        vInfo.imageLinks && typeof vInfo.imageLinks === 'object'
          ? (vInfo.imageLinks as Record<string, unknown>)
          : null;

      if (!imageLinks) {
        continue;
      }

      const rawImageCandidate =
        imageLinks.thumbnail ??
        imageLinks.small ??
        imageLinks.medium ??
        imageLinks.smallThumbnail;

      const coverUrl = sanitizeExternalHttpsUrl(
        rawImageCandidate,
        ['google.com', 'googleusercontent.com', 'ggpht.com'],
        true
      );

      if (!coverUrl) {
        continue;
      }

      const sourceUrl =
        sanitizeExternalHttpsUrl(
          vInfo.infoLink ?? vInfo.canonicalVolumeLink ?? vInfo.previewLink,
          (host) =>
            host === 'play.google.com' ||
            /^books\.google(\.[a-z]{2,3}){1,2}$/.test(host)
        ) ??
        (typeof (rawItem as Record<string, unknown>).id === 'string'
          ? `https://books.google.com/books?id=${encodeURIComponent(
              String((rawItem as Record<string, unknown>).id)
            )}`
          : null);

      return {
        outcome: 'found',
        coverUrl,
        sourceUrl,
      };
    }

    return {
      outcome: sawIsbnMatchWithCatalogMismatch ? 'mismatch_rejected' : 'not_found',
    };
  });
}

async function resolveCoverInternal(
  dbBook: DbBookIdentity,
  excludeYes24: boolean,
  priority: boolean
): Promise<BookCoverResolutionResult> {
  const deadline = Date.now() + TOTAL_RESOLUTION_BUDGET_MS;
  let yes24Outcome: ProviderOutcome | null = null;

  if (!excludeYes24) {
    const remaining = deadline - Date.now();
    if (remaining > 500) {
      yes24Outcome = await fetchCoverFromYes24(dbBook, priority, remaining);
      if (yes24Outcome.outcome === 'found' && yes24Outcome.coverUrl) {
        return {
          isbn13: dbBook.isbn13,
          coverUrl: yes24Outcome.coverUrl,
          source: 'yes24',
          sourceUrl: yes24Outcome.sourceUrl ?? null,
          status: 'found',
        };
      }
    }
  }

  const remainingForGoogle = deadline - Date.now();
  if (remainingForGoogle <= 500) {
    return {
      isbn13: dbBook.isbn13,
      coverUrl: null,
      source: 'fallback',
      sourceUrl: null,
      status: 'timeout',
    };
  }

  const googleOutcome = await fetchCoverFromGoogleBooks(
    dbBook,
    priority,
    remainingForGoogle
  );
  if (googleOutcome.outcome === 'found' && googleOutcome.coverUrl) {
    return {
      isbn13: dbBook.isbn13,
      coverUrl: googleOutcome.coverUrl,
      source: 'google_books',
      sourceUrl: googleOutcome.sourceUrl ?? null,
      status: 'found',
    };
  }

  const combinedStatus: BookCoverLookupStatus =
    yes24Outcome?.outcome === 'mismatch_rejected' ||
    googleOutcome.outcome === 'mismatch_rejected'
      ? 'mismatch_rejected'
      : yes24Outcome?.outcome === 'rate_limited' ||
          googleOutcome.outcome === 'rate_limited'
        ? 'rate_limited'
        : yes24Outcome?.outcome === 'timeout' ||
            googleOutcome.outcome === 'timeout'
          ? 'timeout'
          : yes24Outcome?.outcome === 'auth_error' &&
              googleOutcome.outcome === 'auth_error'
            ? 'auth_error'
            : yes24Outcome?.outcome === 'missing_api_key' &&
                googleOutcome.outcome === 'missing_api_key'
              ? 'missing_api_key'
              : yes24Outcome?.outcome === 'upstream_error' ||
                  googleOutcome.outcome === 'upstream_error'
                ? 'upstream_error'
                : 'not_found';

  return {
    isbn13: dbBook.isbn13,
    coverUrl: null,
    source: 'fallback',
    sourceUrl: null,
    status: combinedStatus,
  };
}

export async function resolveBookCoverByIsbn13(
  rawIsbn13: string,
  options?: { excludeYes24?: boolean; priority?: boolean }
): Promise<BookCoverServiceOutcome> {
  const isbn13 = normalizeIsbn13(rawIsbn13);
  if (!isValidIsbn13(isbn13)) {
    return {
      ok: false,
      httpStatus: 400,
      code: 'INVALID_ISBN13',
      category: '잘못된 요청',
      message: '유효한 13자리 ISBN13 형식이 아닙니다.',
    };
  }

  const excludeYes24 = Boolean(options?.excludeYes24);
  const priority = Boolean(options?.priority);
  const cacheKey = excludeYes24 ? `cover:${isbn13}:no_yes24` : `cover:${isbn13}`;

  const cached = getCachedCover(cacheKey);
  if (cached) {
    return { ok: true, data: cached };
  }

  const dbBook = await fetchDbBookIdentity(isbn13);
  if (!dbBook) {
    return {
      ok: false,
      httpStatus: 404,
      code: 'BOOK_NOT_FOUND',
      category: '조회 결과 없음',
      message: '요청하신 ISBN13에 해당하는 도서를 데이터베이스에서 찾을 수 없습니다.',
    };
  }

  const existingInFlight = inFlightRequests.get(cacheKey);
  if (existingInFlight) {
    const sharedResult = await existingInFlight;
    return { ok: true, data: sharedResult };
  }

  const promise = resolveCoverInternal(dbBook, excludeYes24, priority)
    .then((result) => {
      setCachedCover(cacheKey, result);
      return result;
    })
    .finally(() => {
      inFlightRequests.delete(cacheKey);
    });

  inFlightRequests.set(cacheKey, promise);
  const resolved = await promise;
  return { ok: true, data: resolved };
}
