import {
  AdminBookDemandData,
  AdminBookDemandSort,
  AdminBookDemandView,
  AdminCommunityActivityData,
  AdminDataQualityData,
  AdminKdcDemandData,
  AdminOverviewData,
  AdminUserActivityData,
  AgeGroup,
  Author,
  AuthorIdentityStatus,
  AuthorVariantLink,
  Book,
  BookAuthorLink,
  Community,
  CommunityCategoryType,
  CommunityDetailResult,
  CommunityPost,
  CommunityRecommendationItem,
  CommunityRecommendationsResult,
  KdcCategory,
  KdcCode,
  LibraryCollection,
  LibraryDetailResult,
  LibraryWrappedSummary,
  LoanRecord,
  MemberProfile,
  MemberRecommendationsResult,
  MyCommunityCommentItem,
  PaginatedCommentsResult,
  PaginatedCommunitiesResult,
  PaginatedLibrariesResult,
  PaginatedLoansResult,
  PaginatedMyCommentsResult,
  PaginatedPostsResult,
  PaginatedReadingLogsResult,
  PostComment,
  PostDetailResult,
  PublicPopularRecommendationsResult,
  ReadingLog,
  ReadingSource,
  RecommendationColdStartMode,
  RecommendationItem,
  RecommendationSection,
  RecommendationSectionKey,
  RegisterAgeGroup,
} from '../types/library';

export type BookCoverSource = 'yes24' | 'google_books' | 'fallback';

export interface BookCoverInfo {
  isbn13: string;
  coverUrl: string | null;
  source: BookCoverSource;
  sourceUrl: string | null;
}

export interface BookCoverSourceChain {
  yes24Url?: string;
  googleBooksUrl?: string;
}

export function getBookCoverSourceLabel(source: BookCoverSource): string {
  if (source === 'yes24') return 'YES24 제공';
  if (source === 'google_books') return 'Google Books 제공';
  return '자체 기본 표지';
}

export function isSafeExternalHttpsUrl(rawUrl: string | null | undefined): rawUrl is string {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeCoverIsbn13(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw.replace(/[-\s]/g, '').trim();
}

const CLIENT_COVER_MAX_CONCURRENT = 4;
const CLIENT_CACHE_MAX_ENTRIES = 1500;
const CLIENT_TTL_FOUND_MS = 15 * 60 * 1000;
const CLIENT_TTL_FALLBACK_MS = 10 * 60 * 1000;
const CLIENT_TTL_RATE_LIMIT_MS = 60 * 1000;

interface ClientCoverCacheEntry {
  info: BookCoverInfo;
  expiresAt: number;
}

const clientCoverCache = new Map<string, ClientCoverCacheEntry>();
const clientInFlightCovers = new Map<string, Promise<BookCoverInfo>>();
const failedClientImageUrls = new Set<string>();

let activeClientCoverRequests = 0;
const clientCoverWaitQueue: Array<() => void> = [];

function acquireClientCoverSlot(): Promise<void> {
  if (activeClientCoverRequests < CLIENT_COVER_MAX_CONCURRENT) {
    activeClientCoverRequests += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    clientCoverWaitQueue.push(() => {
      activeClientCoverRequests += 1;
      resolve();
    });
  });
}

function releaseClientCoverSlot() {
  activeClientCoverRequests = Math.max(0, activeClientCoverRequests - 1);
  const next = clientCoverWaitQueue.shift();
  if (next) next();
}

function setClientCachedCover(key: string, info: BookCoverInfo, ttlMs: number) {
  if (clientCoverCache.size >= CLIENT_CACHE_MAX_ENTRIES) {
    const oldest = clientCoverCache.keys().next().value;
    if (oldest) clientCoverCache.delete(oldest);
  }
  clientCoverCache.set(key, {
    info,
    expiresAt: Date.now() + ttlMs,
  });
}

export function getCachedBookCoverSync(rawIsbn: string | undefined | null): BookCoverInfo | null {
  const isbn13 = normalizeCoverIsbn13(rawIsbn);
  if (!/^\d{13}$/.test(isbn13)) return null;
  const entry = clientCoverCache.get(`cover:${isbn13}`);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    clientCoverCache.delete(`cover:${isbn13}`);
    return null;
  }
  if (entry.info.coverUrl && failedClientImageUrls.has(entry.info.coverUrl)) {
    return null;
  }
  return entry.info;
}

export async function fetchBookCoverInfo(
  rawIsbn: string | undefined | null,
  options?: { excludeYes24?: boolean }
): Promise<BookCoverInfo> {
  const isbn13 = normalizeCoverIsbn13(rawIsbn);
  const fallbackInfo: BookCoverInfo = {
    isbn13,
    coverUrl: null,
    source: 'fallback',
    sourceUrl: null,
  };

  if (!/^\d{13}$/.test(isbn13)) {
    return fallbackInfo;
  }

  const excludeYes24 = Boolean(options?.excludeYes24);
  const cacheKey = excludeYes24 ? `cover:${isbn13}:no_yes24` : `cover:${isbn13}`;

  const cached = clientCoverCache.get(cacheKey);
  if (cached && Date.now() <= cached.expiresAt) {
    if (cached.info.coverUrl && failedClientImageUrls.has(cached.info.coverUrl)) {
      // Previously failed image URL in browser; do not return broken URL
    } else {
      return cached.info;
    }
  }

  const inFlight = clientInFlightCovers.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const task = (async (): Promise<BookCoverInfo> => {
    await acquireClientCoverSlot();
    try {
      const url = `/api/books/${encodeURIComponent(isbn13)}/cover${
        excludeYes24 ? '?exclude=yes24' : ''
      }`;
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });

      if (!res.ok) {
        const ttl = res.status === 429 || res.status >= 500 ? CLIENT_TTL_RATE_LIMIT_MS : CLIENT_TTL_FALLBACK_MS;
        setClientCachedCover(cacheKey, fallbackInfo, ttl);
        return fallbackInfo;
      }

      const payload = (await res.json()) as {
        isbn13?: string;
        coverUrl?: string | null;
        source?: BookCoverSource;
        sourceUrl?: string | null;
        status?: string;
      };

      const safeCoverUrl =
        isSafeExternalHttpsUrl(payload.coverUrl) &&
        !failedClientImageUrls.has(payload.coverUrl)
          ? payload.coverUrl
          : null;

      const resolvedSource: BookCoverSource =
        safeCoverUrl &&
        (payload.source === 'yes24' || payload.source === 'google_books')
          ? payload.source
          : 'fallback';

      const info: BookCoverInfo = {
        isbn13,
        coverUrl: safeCoverUrl,
        source: resolvedSource,
        sourceUrl:
          resolvedSource !== 'fallback' && isSafeExternalHttpsUrl(payload.sourceUrl)
            ? payload.sourceUrl
            : null,
      };

      const ttl = safeCoverUrl
        ? CLIENT_TTL_FOUND_MS
        : payload.status === 'rate_limited'
          ? CLIENT_TTL_RATE_LIMIT_MS
          : CLIENT_TTL_FALLBACK_MS;

      setClientCachedCover(cacheKey, info, ttl);
      if (excludeYes24) {
        setClientCachedCover(`cover:${isbn13}`, info, ttl);
      }
      return info;
    } catch {
      setClientCachedCover(cacheKey, fallbackInfo, CLIENT_TTL_RATE_LIMIT_MS);
      return fallbackInfo;
    } finally {
      releaseClientCoverSlot();
      clientInFlightCovers.delete(cacheKey);
    }
  })();

  clientInFlightCovers.set(cacheKey, task);
  return task;
}

export async function handleBookCoverLoadError(
  rawIsbn: string | undefined | null,
  failedUrl: string,
  failedSource: BookCoverSource
): Promise<BookCoverInfo> {
  const isbn13 = normalizeCoverIsbn13(rawIsbn);
  if (failedUrl) {
    failedClientImageUrls.add(failedUrl);
  }

  if (failedSource === 'yes24' && /^\d{13}$/.test(isbn13)) {
    return fetchBookCoverInfo(isbn13, { excludeYes24: true });
  }

  const fallbackInfo: BookCoverInfo = {
    isbn13,
    coverUrl: null,
    source: 'fallback',
    sourceUrl: null,
  };
  if (/^\d{13}$/.test(isbn13)) {
    setClientCachedCover(`cover:${isbn13}`, fallbackInfo, CLIENT_TTL_FALLBACK_MS);
  }
  return fallbackInfo;
}

export function resolveBookCoverChain(book: Book): BookCoverSourceChain {
  if (book.isRealData) {
    return {};
  }
  return {
    yes24Url: book.yes24CoverUrl,
    googleBooksUrl: book.googleBooksCoverUrl,
  };
}

const DETERMINISTIC_AUTHOR_COLORS = [
  '#D4DFA7',
  '#B4C9E1',
  '#C6B7DF',
  '#DEAFA3',
  '#BCD3BA',
  '#E5B5C5',
  '#B5D6DF',
  '#E4C6A1',
  '#E1CF9E',
  '#BEC9D8',
];

export function getAuthorFallbackStyle(
  author: Pick<Author, 'authorId' | 'name' | 'representativeColor'>
) {
  const color =
    author.representativeColor ||
    DETERMINISTIC_AUTHOR_COLORS[Math.abs(author.authorId) % DETERMINISTIC_AUTHOR_COLORS.length];
  const initial = author.name.trim().charAt(0) || '?';
  return { color, initial };
}

export function searchLibraryCatalog(
  query: string,
  books: Book[],
  authors: Author[],
  kdcFilter?: KdcCode
) {
  const q = query.trim().toLowerCase();
  const filteredBooks = books.filter((b) => {
    if (kdcFilter && b.kdcCode !== kdcFilter) return false;
    if (!q) return true;
    return (
      b.title.toLowerCase().includes(q) ||
      (b.subtitle?.toLowerCase().includes(q) ?? false) ||
      b.authorNames.some((name) => name.toLowerCase().includes(q)) ||
      b.isbn.replace(/-/g, '').includes(q.replace(/-/g, '')) ||
      (b.publisher?.toLowerCase().includes(q) ?? false)
    );
  });

  const filteredAuthors = authors.filter((a) => {
    if (!q) return true;
    return (
      a.name.toLowerCase().includes(q) ||
      (a.englishName?.toLowerCase().includes(q) ?? false)
    );
  });

  return { books: filteredBooks, authors: filteredAuthors };
}

export interface ApiBookDto {
  isbn: string;
  title: string;
  publisher: string | null;
  publishYear: number | null;
  kdcCode: KdcCode | null;
  kdcRawCode: string | null;
  kdcName: string | null;
  kdcDetail: string | null;
  copyCount: number | null;
  loanCount: number;
  authors: BookAuthorLink[];
}

export interface ApiAuthorDto {
  authorId: number;
  name: string;
  bookCount: number;
  totalLoans: number;
  representativeColor: string;
  primaryKdc: KdcCode | null;
  authorityId?: number | null;
  identityStatus?: AuthorIdentityStatus;
  originalName?: string | null;
  entityType?: string | null;
  birthYear?: number | null;
  deathYear?: number | null;
  wikidataId?: string | null;
  lcAuthorityId?: string | null;
  nlAuthorityId?: string | null;
  sourceUrl?: string | null;
  verifiedVariants?: AuthorVariantLink[];
}

export interface ApiKdcCategoryDto {
  dbCode: string;
  code: KdcCode;
  name: string;
  color: string;
  description: string;
  collectionCount: number;
  loanCount: number;
}

export interface PaginatedBooksResult {
  items: Book[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedAuthorsResult {
  items: Author[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function isbnToNumericId(isbn: string): number {
  const digits = isbn.replace(/[^0-9]/g, '');
  if (digits.length > 0 && digits.length <= 15) {
    const num = Number(digits);
    if (Number.isSafeInteger(num) && num > 0) return num;
  }
  let hash = 0;
  for (let i = 0; i < isbn.length; i += 1) {
    hash = (hash * 31 + isbn.charCodeAt(i)) >>> 0;
  }
  return hash || 1;
}

export function mapApiBookToBook(dto: ApiBookDto): Book {
  return {
    bookId: isbnToNumericId(dto.isbn),
    isbn: dto.isbn,
    title: dto.title,
    authorIds: dto.authors.map((a) => a.authorId),
    authorNames: dto.authors.map((a) => a.name),
    authorDetails: dto.authors,
    publisher: dto.publisher,
    publishYear: dto.publishYear,
    kdcCode: dto.kdcCode,
    kdcName: dto.kdcName ?? '미분류',
    kdcDetail: dto.kdcDetail,
    copyCount: dto.copyCount,
    loanCount: dto.loanCount ?? 0,
    readingLogCount: 0,
    isRealData: true,
  };
}

export function mapApiAuthorToAuthor(dto: ApiAuthorDto): Author {
  return {
    authorId: dto.authorId,
    canonicalAuthorId: dto.authorId,
    name: dto.name,
    englishName: dto.originalName ?? undefined,
    wikidataId: dto.wikidataId ?? undefined,
    authorityId: dto.authorityId ?? null,
    identityStatus: dto.identityStatus,
    originalName: dto.originalName ?? null,
    entityType: dto.entityType ?? null,
    birthYear: dto.birthYear ?? null,
    deathYear: dto.deathYear ?? null,
    lcAuthorityId: dto.lcAuthorityId ?? null,
    nlAuthorityId: dto.nlAuthorityId ?? null,
    sourceUrl: dto.sourceUrl ?? null,
    verifiedVariants: dto.verifiedVariants,
    hasVerifiedImage: false,
    bookCount: dto.bookCount,
    totalLoans: dto.totalLoans,
    representativeColor:
      dto.representativeColor ||
      DETERMINISTIC_AUTHOR_COLORS[Math.abs(dto.authorId) % DETERMINISTIC_AUTHOR_COLORS.length],
    primaryKdc: dto.primaryKdc,
    isRealData: true,
  };
}

export class LibraryApiError extends Error {
  status: number;
  category?: string;

  constructor(message: string, status = 500, category?: string) {
    super(message);
    this.name = 'LibraryApiError';
    this.status = status;
    this.category = category;
  }
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!res.ok) {
    let message = '데이터베이스에서 도서 정보를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.';
    let category: string | undefined;
    try {
      const payload = (await res.json()) as {
        error?: { message?: string; category?: string };
      };
      if (payload?.error?.message) {
        message = payload.error.message;
      }
      if (payload?.error?.category) {
        category = payload.error.category;
      }
    } catch {
      // keep safe generic message
    }
    throw new LibraryApiError(message, res.status, category);
  }

  return (await res.json()) as T;
}

export async function fetchKdcCategoriesApi(signal?: AbortSignal): Promise<KdcCategory[]> {
  const data = await fetchJson<{ items: ApiKdcCategoryDto[] }>('/api/kdc', signal);
  return data.items.map((item) => ({
    code: item.code,
    name: item.name,
    color: item.color,
    description: item.description,
    collectionCount: item.collectionCount,
    loanCount: item.loanCount,
  }));
}

export async function fetchPopularBooksApi(
  kdc?: KdcCode | 'all',
  limit = 6,
  signal?: AbortSignal
): Promise<Book[]> {
  const params = new URLSearchParams();
  if (kdc && kdc !== 'all') params.set('kdc', kdc);
  params.set('limit', String(limit));
  const data = await fetchJson<{ items: ApiBookDto[] }>(
    `/api/books/popular?${params.toString()}`,
    signal
  );
  return data.items.map(mapApiBookToBook);
}

export async function fetchRecentPublishedBooksApi(
  kdc?: KdcCode | 'all',
  limit = 6,
  signal?: AbortSignal
): Promise<Book[]> {
  const params = new URLSearchParams();
  if (kdc && kdc !== 'all') params.set('kdc', kdc);
  params.set('limit', String(limit));
  const data = await fetchJson<{ items: ApiBookDto[] }>(
    `/api/books/recent?${params.toString()}`,
    signal
  );
  return data.items.map(mapApiBookToBook);
}

export type BookSortOption = 'loans' | 'pub_year' | 'title' | 'copies';
export type AuthorSortOption = 'loans' | 'books' | 'name';

export async function fetchBooksApi(
  options: {
    q?: string;
    title?: string;
    author?: string;
    isbn?: string;
    publisher?: string;
    kdc?: KdcCode | string;
    sort?: BookSortOption;
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<PaginatedBooksResult> {
  const params = new URLSearchParams();
  if (options.q?.trim()) params.set('q', options.q.trim());
  if (options.title?.trim()) params.set('title', options.title.trim());
  if (options.author?.trim()) params.set('author', options.author.trim());
  if (options.isbn?.trim()) params.set('isbn', options.isbn.trim());
  if (options.publisher?.trim()) params.set('publisher', options.publisher.trim());
  if (options.kdc && options.kdc !== 'all') params.set('kdc', options.kdc);
  if (options.sort) params.set('sort', options.sort);
  if (options.page) params.set('page', String(options.page));
  if (options.limit) params.set('limit', String(options.limit));

  const data = await fetchJson<{
    items: ApiBookDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }>(`/api/books?${params.toString()}`, signal);

  return {
    items: data.items.map(mapApiBookToBook),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
  };
}

export async function fetchBookDetailApi(
  isbn: string,
  signal?: AbortSignal
): Promise<{ book: Book; relatedBooks: Book[] }> {
  const safeIsbn = encodeURIComponent(isbn.trim());
  const data = await fetchJson<{ book: ApiBookDto; relatedBooks: ApiBookDto[] }>(
    `/api/books/${safeIsbn}`,
    signal
  );
  return {
    book: mapApiBookToBook(data.book),
    relatedBooks: data.relatedBooks.map(mapApiBookToBook),
  };
}

export async function fetchAuthorsApi(
  options: {
    q?: string;
    sort?: AuthorSortOption;
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<PaginatedAuthorsResult> {
  const params = new URLSearchParams();
  if (options.q?.trim()) params.set('q', options.q.trim());
  if (options.sort) params.set('sort', options.sort);
  if (options.page) params.set('page', String(options.page));
  if (options.limit) params.set('limit', String(options.limit));

  const data = await fetchJson<{
    items: ApiAuthorDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }>(`/api/authors?${params.toString()}`, signal);

  return {
    items: data.items.map(mapApiAuthorToAuthor),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
  };
}

export async function fetchAuthorDetailApi(
  authorId: number,
  page = 1,
  limit = 24,
  signal?: AbortSignal
): Promise<{
  author: Author;
  books: Book[];
  totalBooks: number;
  page: number;
  limit: number;
  totalPages: number;
  resolvedFromAuthorId?: number;
  redirectedToCanonical?: boolean;
}> {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  const data = await fetchJson<{
    author: ApiAuthorDto;
    books: ApiBookDto[];
    totalBooks: number;
    page: number;
    limit: number;
    totalPages: number;
    resolvedFromAuthorId?: number;
    redirectedToCanonical?: boolean;
  }>(`/api/authors/${encodeURIComponent(String(authorId))}?${params.toString()}`, signal);

  return {
    author: mapApiAuthorToAuthor(data.author),
    books: data.books.map(mapApiBookToBook),
    totalBooks: data.totalBooks,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
    resolvedFromAuthorId: data.resolvedFromAuthorId,
    redirectedToCanonical: data.redirectedToCanonical,
  };
}

export function getFriendlyApiErrorMessage(err: unknown): string {
  if (err instanceof LibraryApiError) {
    return err.message;
  }
  return '도서관 데이터베이스 연결 중 일시적인 문제가 발생했습니다. 잠시 후 다시 시도해주세요.';
}

export type AuthorProfileImageStatus =
  | 'found'
  | 'no_image'
  | 'unverified'
  | 'license_rejected'
  | 'not_eligible'
  | 'rate_limited'
  | 'timeout'
  | 'upstream_error';

export interface AuthorProfileImageInfo {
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

const CLIENT_AUTHOR_MAX_CONCURRENT = 2;
const CLIENT_AUTHOR_CACHE_MAX_ENTRIES = 1500;
const CLIENT_AUTHOR_TTL_FOUND_MS = 15 * 60 * 1000;
const CLIENT_AUTHOR_TTL_ERROR_MS = 60 * 1000;
const CLIENT_AUTHOR_FETCH_TIMEOUT_MS = 14 * 1000;

interface ClientAuthorImageCacheEntry {
  info: AuthorProfileImageInfo;
  expiresAt: number;
}

const clientAuthorImageCache = new Map<number, ClientAuthorImageCacheEntry>();
const clientAuthorImageInFlight = new Map<number, Promise<AuthorProfileImageInfo>>();
const failedClientAuthorImageUrls = new Set<string>();

let activeAuthorImageRequests = 0;
const authorImageWaitQueue: Array<{ run: () => void; cancel: () => void }> = [];

function createAbortError(): Error {
  const err = new Error('Author image request aborted');
  err.name = 'AbortError';
  return err;
}

function acquireAuthorImageSlot(signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }
  if (activeAuthorImageRequests < CLIENT_AUTHOR_MAX_CONCURRENT) {
    activeAuthorImageRequests += 1;
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      const idx = authorImageWaitQueue.indexOf(entry);
      if (idx !== -1) authorImageWaitQueue.splice(idx, 1);
      reject(createAbortError());
    };
    const entry = {
      run: () => {
        signal?.removeEventListener('abort', onAbort);
        activeAuthorImageRequests += 1;
        resolve();
      },
      cancel: onAbort,
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    authorImageWaitQueue.push(entry);
  });
}

function releaseAuthorImageSlot() {
  activeAuthorImageRequests = Math.max(0, activeAuthorImageRequests - 1);
  const next = authorImageWaitQueue.shift();
  if (next) next.run();
}

function setClientAuthorImageCache(
  authorId: number,
  info: AuthorProfileImageInfo,
  ttlMs: number
) {
  if (clientAuthorImageCache.size >= CLIENT_AUTHOR_CACHE_MAX_ENTRIES) {
    const oldest = clientAuthorImageCache.keys().next().value;
    if (oldest !== undefined) clientAuthorImageCache.delete(oldest);
  }
  clientAuthorImageCache.set(authorId, {
    info,
    expiresAt: Date.now() + ttlMs,
  });
}

export function isAuthorProfileImageEligible(authorId: number): boolean {
  return Number.isInteger(authorId) && authorId > 0;
}

export function getAuthorProfileImageProxyUrl(authorId: number): string {
  return `/api/authors/${encodeURIComponent(String(authorId))}/profile-image/file`;
}

function buildEmptyAuthorImageInfo(
  authorId: number,
  status: AuthorProfileImageStatus = 'no_image'
): AuthorProfileImageInfo {
  return {
    authorId,
    name: null,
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
  };
}

export function getCachedAuthorProfileImageSync(
  authorId: number
): AuthorProfileImageInfo | null {
  if (!isAuthorProfileImageEligible(authorId)) {
    return buildEmptyAuthorImageInfo(authorId, 'not_eligible');
  }
  const entry = clientAuthorImageCache.get(authorId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    clientAuthorImageCache.delete(authorId);
    return null;
  }
  if (entry.info.imageUrl && failedClientAuthorImageUrls.has(entry.info.imageUrl)) {
    return buildEmptyAuthorImageInfo(authorId, 'upstream_error');
  }
  return entry.info;
}

export function markAuthorProfileImageFailed(
  authorId: number,
  failedUrl: string
): AuthorProfileImageInfo {
  if (failedUrl) {
    failedClientAuthorImageUrls.add(failedUrl);
  }
  const fallback = buildEmptyAuthorImageInfo(authorId, 'upstream_error');
  setClientAuthorImageCache(authorId, fallback, CLIENT_AUTHOR_TTL_ERROR_MS);
  return fallback;
}

export async function fetchAuthorProfileImage(
  authorId: number,
  signal?: AbortSignal
): Promise<AuthorProfileImageInfo> {
  if (!isAuthorProfileImageEligible(authorId)) {
    return buildEmptyAuthorImageInfo(authorId, 'not_eligible');
  }

  const cached = getCachedAuthorProfileImageSync(authorId);
  if (cached) {
    return cached;
  }

  if (signal?.aborted) {
    throw createAbortError();
  }

  const existingInFlight = clientAuthorImageInFlight.get(authorId);
  if (existingInFlight) {
    return existingInFlight;
  }

  // Wait for concurrency slot respecting caller cancellation before initiating shared fetch
  await acquireAuthorImageSlot(signal);

  const inFlightAfterWait = clientAuthorImageInFlight.get(authorId);
  if (inFlightAfterWait) {
    releaseAuthorImageSlot();
    return inFlightAfterWait;
  }

  const task = (async (): Promise<AuthorProfileImageInfo> => {
    try {
      const res = await fetch(
        `/api/authors/${encodeURIComponent(String(authorId))}/profile-image`,
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(CLIENT_AUTHOR_FETCH_TIMEOUT_MS),
        }
      );

      if (!res.ok) {
        const errInfo = buildEmptyAuthorImageInfo(
          authorId,
          res.status === 429 ? 'rate_limited' : 'upstream_error'
        );
        setClientAuthorImageCache(authorId, errInfo, CLIENT_AUTHOR_TTL_ERROR_MS);
        return errInfo;
      }

      const payload = (await res.json()) as Partial<AuthorProfileImageInfo>;
      const safeImageUrl =
        isSafeExternalHttpsUrl(payload.imageUrl) &&
        !failedClientAuthorImageUrls.has(payload.imageUrl)
          ? payload.imageUrl
          : null;

      const hasVerifiedImage = Boolean(payload.hasVerifiedImage && safeImageUrl);
      const info: AuthorProfileImageInfo = {
        authorId,
        name: payload.name ?? null,
        wikidataId: payload.wikidataId ?? null,
        verified: Boolean(payload.verified),
        verificationBasis: payload.verificationBasis ?? null,
        hasVerifiedImage,
        imageUrl: hasVerifiedImage ? safeImageUrl : null,
        commonsPageUrl: isSafeExternalHttpsUrl(payload.commonsPageUrl)
          ? payload.commonsPageUrl
          : null,
        fileName: payload.fileName ?? null,
        licenseShortName: payload.licenseShortName ?? null,
        licenseUrl: isSafeExternalHttpsUrl(payload.licenseUrl)
          ? payload.licenseUrl
          : null,
        usageTerms: payload.usageTerms ?? null,
        artist: payload.artist ?? null,
        credit: payload.credit ?? null,
        attributionRequired: Boolean(payload.attributionRequired),
        attributionText: payload.attributionText ?? null,
        status: payload.status ?? (hasVerifiedImage ? 'found' : 'no_image'),
      };

      const isStableResult =
        info.status === 'found' ||
        info.status === 'no_image' ||
        info.status === 'unverified' ||
        info.status === 'license_rejected';
      const ttl = isStableResult ? CLIENT_AUTHOR_TTL_FOUND_MS : CLIENT_AUTHOR_TTL_ERROR_MS;

      setClientAuthorImageCache(authorId, info, ttl);
      return info;
    } catch (err) {
      const errName = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
      const errInfo = buildEmptyAuthorImageInfo(
        authorId,
        errName === 'TimeoutError' ? 'timeout' : 'upstream_error'
      );
      setClientAuthorImageCache(authorId, errInfo, CLIENT_AUTHOR_TTL_ERROR_MS);
      return errInfo;
    } finally {
      releaseAuthorImageSlot();
      clientAuthorImageInFlight.delete(authorId);
    }
  })();

  clientAuthorImageInFlight.set(authorId, task);
  return task;
}

export interface ApiAuthMemberDto {
  memberId: number;
  email: string;
  nickname: string;
  ageGroup: AgeGroup;
  accountStatus: 'active' | 'disabled';
  onboardingCompleted: boolean;
  isAdmin?: boolean;
  adminRole?: 'admin' | null;
  createdAt: string;
  lastLoginAt: string | null;
  favoriteAuthorIds: number[];
  favoriteAuthors: ApiAuthorDto[];
}

export function mapAuthMemberToProfile(dto: ApiAuthMemberDto): MemberProfile {
  const isAdmin = Boolean(dto.isAdmin) && dto.adminRole === 'admin';
  return {
    memberId: dto.memberId,
    loginId: dto.email,
    nickname: dto.nickname,
    email: dto.email,
    ageGroup: dto.ageGroup,
    accountStatus: dto.accountStatus,
    onboardingCompleted: dto.onboardingCompleted,
    isAdmin,
    adminRole: isAdmin ? 'admin' : null,
    lastLoginAt: dto.lastLoginAt,
    favoriteAuthorIds: dto.favoriteAuthorIds,
    favoriteAuthors: dto.favoriteAuthors.map(mapApiAuthorToAuthor),
    wishlistBookIds: [],
    joinedCommunityIds: [],
    savedLibraryIds: [],
    appliedProgramIds: [],
    joinedAt: dto.createdAt.slice(0, 10),
  };
}

async function parseErrorResponse(res: Response, fallbackMsg: string): Promise<LibraryApiError> {
  let message = fallbackMsg;
  let category: string | undefined;
  try {
    const payload = (await res.json()) as {
      error?: { message?: string; category?: string };
    };
    if (payload?.error?.message) {
      message = payload.error.message;
    }
    if (payload?.error?.category) {
      category = payload.error.category;
    }
  } catch {
    // ignore parse failure
  }
  return new LibraryApiError(message, res.status, category);
}

export async function fetchCurrentAuthMemberApi(
  signal?: AbortSignal
): Promise<MemberProfile | null> {
  const res = await fetch('/api/auth/me', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (res.status === 401) {
    return null;
  }
  if (!res.ok) {
    throw await parseErrorResponse(res, '로그인 세션 확인에 실패했습니다.');
  }
  const data = (await res.json()) as { member: ApiAuthMemberDto };
  return mapAuthMemberToProfile(data.member);
}

export async function registerAuthMemberApi(payload: {
  email: string;
  password: string;
  passwordConfirm: string;
  nickname: string;
  ageGroup: RegisterAgeGroup;
}): Promise<MemberProfile> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '회원가입 처리 중 오류가 발생했습니다.');
  }
  const data = (await res.json()) as { member: ApiAuthMemberDto };
  return mapAuthMemberToProfile(data.member);
}

export async function loginAuthMemberApi(payload: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<MemberProfile> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '이메일 또는 비밀번호가 올바르지 않습니다.');
  }
  const data = (await res.json()) as { member: ApiAuthMemberDto };
  return mapAuthMemberToProfile(data.member);
}

export async function logoutAuthMemberApi(): Promise<void> {
  const res = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '로그아웃 처리 중 오류가 발생했습니다.');
  }
}

export async function fetchMyFavoriteAuthorsApi(signal?: AbortSignal): Promise<{
  favoriteAuthorIds: number[];
  favoriteAuthors: Author[];
  onboardingCompleted: boolean;
}> {
  const res = await fetch('/api/me/favorite-authors', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '선호 작가 정보를 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    favoriteAuthorIds: number[];
    favoriteAuthors: ApiAuthorDto[];
    onboardingCompleted: boolean;
  };
  return {
    favoriteAuthorIds: data.favoriteAuthorIds,
    favoriteAuthors: data.favoriteAuthors.map(mapApiAuthorToAuthor),
    onboardingCompleted: Boolean(data.onboardingCompleted),
  };
}

export async function saveMyFavoriteAuthorsApi(
  authorIds: number[],
  options?: { completeOnboarding?: boolean }
): Promise<{
  favoriteAuthorIds: number[];
  favoriteAuthors: Author[];
  onboardingCompleted: boolean;
}> {
  const res = await fetch('/api/me/favorite-authors', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      authorIds,
      completeOnboarding: Boolean(options?.completeOnboarding),
    }),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '선호 작가 저장에 실패했습니다.');
  }
  const data = (await res.json()) as {
    favoriteAuthorIds: number[];
    favoriteAuthors: ApiAuthorDto[];
    onboardingCompleted: boolean;
  };
  return {
    favoriteAuthorIds: data.favoriteAuthorIds,
    favoriteAuthors: data.favoriteAuthors.map(mapApiAuthorToAuthor),
    onboardingCompleted: Boolean(data.onboardingCompleted),
  };
}

export async function completeMyOnboardingApi(options: {
  skip?: boolean;
  authorIds?: number[];
}): Promise<{
  favoriteAuthorIds: number[];
  favoriteAuthors: Author[];
  onboardingCompleted: boolean;
}> {
  const res = await fetch('/api/me/onboarding/complete', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify(options),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '선호 작가 온보딩 처리에 실패했습니다.');
  }
  const data = (await res.json()) as {
    favoriteAuthorIds: number[];
    favoriteAuthors: ApiAuthorDto[];
    onboardingCompleted: boolean;
  };
  return {
    favoriteAuthorIds: data.favoriteAuthorIds,
    favoriteAuthors: data.favoriteAuthors.map(mapApiAuthorToAuthor),
    onboardingCompleted: Boolean(data.onboardingCompleted),
  };
}

interface ApiRecommendationItemDto {
  book: ApiBookDto;
  recommendationScore: number;
  factorScores: {
    favoriteAuthor: number;
    genre: number;
    readingSimilarity: number;
    popularity: number;
  };
  matchedFavoriteAuthors: string[];
  matchedGenreName: string | null;
  reasons: string[];
  primaryReason: string;
  sourceBucket: RecommendationItem['sourceBucket'];
  isSupplementPopular: boolean;
}

interface ApiRecommendationSectionDto {
  key: RecommendationSectionKey;
  title: string;
  subtitle: string;
  available: boolean;
  emptyNotice: string | null;
  items: ApiRecommendationItemDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

function mapApiRecommendationItem(dto: ApiRecommendationItemDto): RecommendationItem {
  return {
    ...dto,
    book: mapApiBookToBook(dto.book),
  };
}

function mapApiRecommendationSection(dto: ApiRecommendationSectionDto): RecommendationSection {
  return {
    ...dto,
    items: dto.items.map(mapApiRecommendationItem),
  };
}

export async function fetchPublicPopularRecommendationsApi(
  options?: {
    kdc?: KdcCode | 'all';
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<PublicPopularRecommendationsResult> {
  const params = new URLSearchParams();
  if (options?.kdc && options.kdc !== 'all') params.set('kdc', options.kdc);
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const data = await fetchJson<{
    items: ApiRecommendationItemDto[];
    kdc: KdcCode | 'all';
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    algorithmNote: string;
  }>(`/api/recommendations/popular?${params.toString()}`, signal);

  return {
    items: data.items.map(mapApiRecommendationItem),
    kdc: data.kdc,
    page: data.page,
    limit: data.limit,
    total: data.total,
    totalPages: data.totalPages,
    algorithmNote: data.algorithmNote,
  };
}

export async function fetchMyRecommendationsApi(
  options?: {
    section?: 'all' | RecommendationSectionKey;
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<MemberRecommendationsResult> {
  const params = new URLSearchParams();
  if (options?.section) params.set('section', options.section);
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(`/api/me/recommendations?${params.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '개인 맞춤형 추천 도서를 불러오지 못했습니다.');
  }

  const data = (await res.json()) as {
    memberNickname: string;
    coldStartMode: RecommendationColdStartMode;
    activeWeights: MemberRecommendationsResult['activeWeights'];
    baseWeights: MemberRecommendationsResult['baseWeights'];
    weightsNote: string;
    profileSummary: MemberRecommendationsResult['profileSummary'];
    sections: {
      personalized: ApiRecommendationSectionDto;
      favoriteAuthors: ApiRecommendationSectionDto;
      preferredGenre: ApiRecommendationSectionDto;
      similarReaders: ApiRecommendationSectionDto;
      popular: ApiRecommendationSectionDto;
    };
    requestedSection: 'all' | RecommendationSectionKey;
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };

  return {
    ...data,
    sections: {
      personalized: mapApiRecommendationSection(data.sections.personalized),
      favoriteAuthors: mapApiRecommendationSection(data.sections.favoriteAuthors),
      preferredGenre: mapApiRecommendationSection(data.sections.preferredGenre),
      similarReaders: mapApiRecommendationSection(data.sections.similarReaders),
      popular: mapApiRecommendationSection(data.sections.popular),
    },
  };
}

export function getKstTodayDateString(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function getReadingSourceLabel(source?: ReadingSource): string {
  if (source === 'borrowed') return '도서관 대출';
  if (source === 'onsite') return '관내 열람';
  return '개인 소장·직접 읽음';
}

interface ApiReadingLogDto {
  readingId: string;
  memberId: number;
  isbn13: string;
  readingDate: string;
  readingSource: ReadingSource;
  createdAt: string;
  book: ApiBookDto;
}

interface ApiLoanRecordDto {
  loanId: number;
  memberId: number;
  isbn13: string;
  loanDate: string;
  returnDate: string | null;
  status: '대출 중' | '반납 완료';
  book: ApiBookDto;
}

interface ApiLibrarySummaryDto {
  libraryId: string;
  ownerMemberId: number;
  ownerNickname: string;
  isOwner: boolean;
  title: string;
  description: string | null;
  isPublic: boolean;
  bookCount: number;
  saveCount: number;
  isSavedByMe: boolean;
  previewBooks: ApiBookDto[];
  bookIsbns: string[];
  createdAt: string;
  updatedAt: string;
  isDemoVirtualUser: boolean;
}

function mapApiReadingLogDto(dto: ApiReadingLogDto): ReadingLog {
  const mappedBook = mapApiBookToBook(dto.book);
  return {
    logId: Number(dto.readingId) || isbnToNumericId(dto.isbn13),
    readingId: String(dto.readingId),
    memberId: dto.memberId,
    bookId: mappedBook.bookId,
    isbn13: dto.isbn13,
    readDate: dto.readingDate,
    readingSource: dto.readingSource,
    book: mappedBook,
    createdAt: dto.createdAt,
  };
}

function mapApiLoanRecordDto(dto: ApiLoanRecordDto): LoanRecord {
  const mappedBook = mapApiBookToBook(dto.book);
  return {
    loanId: dto.loanId,
    memberId: dto.memberId,
    bookId: mappedBook.bookId,
    isbn13: dto.isbn13,
    book: mappedBook,
    loanDate: dto.loanDate,
    returnDate: dto.returnDate,
    status: dto.status,
  };
}

export function mapApiLibrarySummaryDto(dto: ApiLibrarySummaryDto): LibraryCollection {
  const previewBooks = dto.previewBooks.map(mapApiBookToBook);
  const bookIsbns = dto.bookIsbns ?? [];
  return {
    libraryId: String(dto.libraryId),
    ownerMemberId: dto.ownerMemberId,
    ownerNickname: dto.ownerNickname,
    isOwner: dto.isOwner,
    title: dto.title,
    description: dto.description ?? '',
    isPublic: Boolean(dto.isPublic),
    bookIds: bookIsbns.map(isbnToNumericId),
    bookIsbns,
    bookCount: dto.bookCount,
    previewBooks,
    saveCount: dto.saveCount,
    isSavedByMe: Boolean(dto.isSavedByMe),
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
    isDemoVirtualUser: Boolean(dto.isDemoVirtualUser),
  };
}

export async function fetchMyReadingLogsApi(
  options?: {
    q?: string;
    source?: 'all' | ReadingSource;
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<PaginatedReadingLogsResult> {
  const params = new URLSearchParams();
  if (options?.q?.trim()) params.set('q', options.q.trim());
  if (options?.source && options.source !== 'all') params.set('source', options.source);
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(`/api/me/reading-logs?${params.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '독서 기록을 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    items: ApiReadingLogDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    kstToday: string;
    monthlyCounts: { month: string; count: number }[];
  };

  return {
    items: data.items.map(mapApiReadingLogDto),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
    kstToday: data.kstToday,
    monthlyCounts: data.monthlyCounts,
  };
}

export async function createMyReadingLogApi(payload: {
  isbn13: string;
  readingDate: string;
  readingSource: ReadingSource;
}): Promise<ReadingLog> {
  const res = await fetch('/api/me/reading-logs', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '독서 기록 등록에 실패했습니다.');
  }
  const data = (await res.json()) as { item: ApiReadingLogDto };
  return mapApiReadingLogDto(data.item);
}

export async function updateMyReadingLogApi(
  readingId: string,
  payload: {
    readingDate?: string;
    readingSource?: ReadingSource;
  }
): Promise<ReadingLog> {
  const res = await fetch(`/api/me/reading-logs/${encodeURIComponent(readingId)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '독서 기록 수정에 실패했습니다.');
  }
  const data = (await res.json()) as { item: ApiReadingLogDto };
  return mapApiReadingLogDto(data.item);
}

export async function deleteMyReadingLogApi(readingId: string): Promise<string> {
  const res = await fetch(`/api/me/reading-logs/${encodeURIComponent(readingId)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '독서 기록 삭제에 실패했습니다.');
  }
  const data = (await res.json()) as { deletedReadingId: string };
  return String(data.deletedReadingId);
}

export async function fetchMyLoansReadOnlyApi(
  options?: {
    q?: string;
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<PaginatedLoansResult> {
  const params = new URLSearchParams();
  if (options?.q?.trim()) params.set('q', options.q.trim());
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(`/api/me/loans?${params.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '도서관 대출 이력을 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    items: ApiLoanRecordDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    activeCount: number;
    monthlyCounts: { month: string; count: number }[];
  };

  return {
    items: data.items.map(mapApiLoanRecordDto),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
    activeCount: data.activeCount,
    monthlyCounts: data.monthlyCounts,
  };
}

export async function fetchPublicLibrariesApi(
  options?: {
    q?: string;
    sort?: 'latest' | 'popular';
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<PaginatedLibrariesResult> {
  const params = new URLSearchParams();
  if (options?.q?.trim()) params.set('q', options.q.trim());
  if (options?.sort) params.set('sort', options.sort);
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(`/api/libraries/public?${params.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '공개 라이브러리 목록을 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    items: ApiLibrarySummaryDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  return {
    items: data.items.map(mapApiLibrarySummaryDto),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
  };
}

export async function fetchMyLibrariesApi(
  options?: { page?: number; limit?: number },
  signal?: AbortSignal
): Promise<PaginatedLibrariesResult> {
  const params = new URLSearchParams();
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(`/api/me/libraries?${params.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '내 라이브러리 목록을 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    items: ApiLibrarySummaryDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  return {
    items: data.items.map(mapApiLibrarySummaryDto),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
  };
}

export async function fetchSavedLibrariesApi(
  options?: { page?: number; limit?: number },
  signal?: AbortSignal
): Promise<PaginatedLibrariesResult> {
  const params = new URLSearchParams();
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(`/api/me/saved-libraries?${params.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '저장한 라이브러리 목록을 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    items: ApiLibrarySummaryDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  return {
    items: data.items.map(mapApiLibrarySummaryDto),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
  };
}

export async function fetchLibraryDetailApi(
  libraryId: string,
  options?: { page?: number; limit?: number },
  signal?: AbortSignal
): Promise<LibraryDetailResult> {
  const params = new URLSearchParams();
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(
    `/api/libraries/${encodeURIComponent(libraryId)}?${params.toString()}`,
    {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal,
    }
  );
  if (!res.ok) {
    throw await parseErrorResponse(res, '라이브러리 상세 정보를 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    library: ApiLibrarySummaryDto;
    books: { sortOrder: number; addedAt: string; book: ApiBookDto }[];
    totalBooks: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  return {
    library: mapApiLibrarySummaryDto(data.library),
    books: data.books.map((item) => ({
      sortOrder: item.sortOrder,
      addedAt: item.addedAt,
      book: mapApiBookToBook(item.book),
    })),
    totalBooks: data.totalBooks,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
  };
}

export async function createMyLibraryApi(payload: {
  title: string;
  description?: string;
  isPublic?: boolean;
  initialIsbn13?: string;
}): Promise<LibraryCollection> {
  const res = await fetch('/api/me/libraries', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '라이브러리 생성에 실패했습니다.');
  }
  const data = (await res.json()) as { library: ApiLibrarySummaryDto };
  return mapApiLibrarySummaryDto(data.library);
}

export async function updateMyLibraryApi(
  libraryId: string,
  payload: {
    title?: string;
    description?: string | null;
    isPublic?: boolean;
  }
): Promise<LibraryCollection> {
  const res = await fetch(`/api/me/libraries/${encodeURIComponent(libraryId)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '라이브러리 정보 수정에 실패했습니다.');
  }
  const data = (await res.json()) as { library: ApiLibrarySummaryDto };
  return mapApiLibrarySummaryDto(data.library);
}

export async function deleteMyLibraryApi(libraryId: string): Promise<string> {
  const res = await fetch(`/api/me/libraries/${encodeURIComponent(libraryId)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '라이브러리 삭제에 실패했습니다.');
  }
  const data = (await res.json()) as { deletedLibraryId: string };
  return String(data.deletedLibraryId);
}

export async function addBookToMyLibraryApi(
  libraryId: string,
  isbn13: string
): Promise<LibraryCollection> {
  const res = await fetch(
    `/api/me/libraries/${encodeURIComponent(libraryId)}/books`,
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        Accept: 'application/json',
      },
      body: JSON.stringify({ isbn13 }),
    }
  );
  if (!res.ok) {
    throw await parseErrorResponse(res, '라이브러리에 도서를 추가하지 못했습니다.');
  }
  const data = (await res.json()) as { library: ApiLibrarySummaryDto };
  return mapApiLibrarySummaryDto(data.library);
}

export async function removeBookFromMyLibraryApi(
  libraryId: string,
  isbn13: string
): Promise<LibraryCollection> {
  const res = await fetch(
    `/api/me/libraries/${encodeURIComponent(libraryId)}/books/${encodeURIComponent(isbn13)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        Accept: 'application/json',
      },
    }
  );
  if (!res.ok) {
    throw await parseErrorResponse(res, '라이브러리에서 도서를 제거하지 못했습니다.');
  }
  const data = (await res.json()) as { library: ApiLibrarySummaryDto };
  return mapApiLibrarySummaryDto(data.library);
}

export async function reorderMyLibraryBooksApi(
  libraryId: string,
  orderedIsbns: string[]
): Promise<LibraryCollection> {
  const res = await fetch(
    `/api/me/libraries/${encodeURIComponent(libraryId)}/books/order`,
    {
      method: 'PUT',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        Accept: 'application/json',
      },
      body: JSON.stringify({ orderedIsbns }),
    }
  );
  if (!res.ok) {
    throw await parseErrorResponse(res, '도서 순서 저장에 실패했습니다.');
  }
  const data = (await res.json()) as { library: ApiLibrarySummaryDto };
  return mapApiLibrarySummaryDto(data.library);
}

export async function savePublicLibraryApi(
  libraryId: string
): Promise<{ libraryId: string; saved: boolean; saveCount: number }> {
  const res = await fetch(
    `/api/me/saved-libraries/${encodeURIComponent(libraryId)}`,
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        Accept: 'application/json',
      },
      body: JSON.stringify({}),
    }
  );
  if (!res.ok) {
    throw await parseErrorResponse(res, '라이브러리 저장에 실패했습니다.');
  }
  return (await res.json()) as { libraryId: string; saved: boolean; saveCount: number };
}

export async function unsavePublicLibraryApi(
  libraryId: string
): Promise<{ libraryId: string; saved: boolean; saveCount: number }> {
  const res = await fetch(
    `/api/me/saved-libraries/${encodeURIComponent(libraryId)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        Accept: 'application/json',
      },
    }
  );
  if (!res.ok) {
    throw await parseErrorResponse(res, '라이브러리 저장 해제에 실패했습니다.');
  }
  return (await res.json()) as { libraryId: string; saved: boolean; saveCount: number };
}

export interface MonthlyActivityPoint {
  monthNumber: number;
  label: string;
  logCount: number;
  loanCount: number;
}

function parseMonthNumber(rawMonth: string | undefined | null): number | null {
  if (typeof rawMonth !== 'string') return null;
  const trimmed = rawMonth.trim();
  const match = /^0?(\d{1,2})\s*월?$/.exec(trimmed);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isInteger(num) && num >= 1 && num <= 12 ? num : null;
}

export function buildMonthlyActivitySeries(
  logsMonthlyCounts: { month: string; count: number }[],
  loansMonthlyCounts: { month: string; count: number }[]
): MonthlyActivityPoint[] {
  const logMap = new Map<number, number>();
  for (const item of logsMonthlyCounts) {
    const monthNum = parseMonthNumber(item?.month);
    if (monthNum !== null) {
      const safeCount = Number.isFinite(Number(item.count)) ? Math.max(0, Number(item.count)) : 0;
      logMap.set(monthNum, (logMap.get(monthNum) ?? 0) + safeCount);
    }
  }

  const loanMap = new Map<number, number>();
  for (const item of loansMonthlyCounts) {
    const monthNum = parseMonthNumber(item?.month);
    if (monthNum !== null) {
      const safeCount = Number.isFinite(Number(item.count)) ? Math.max(0, Number(item.count)) : 0;
      loanMap.set(monthNum, (loanMap.get(monthNum) ?? 0) + safeCount);
    }
  }

  return Array.from({ length: 12 }, (_, idx) => {
    const monthNumber = idx + 1;
    return {
      monthNumber,
      label: `${monthNumber}월`,
      logCount: logMap.get(monthNumber) ?? 0,
      loanCount: loanMap.get(monthNumber) ?? 0,
    };
  });
}

export function mergePaginatedItemsByKey<T>(
  existing: T[],
  incoming: T[],
  getKey: (item: T) => string | number
): T[] {
  const indexByKey = new Map<string | number, number>();
  const merged = [...existing];
  for (let i = 0; i < merged.length; i += 1) {
    indexByKey.set(getKey(merged[i]), i);
  }
  for (const item of incoming) {
    const key = getKey(item);
    const existingIdx = indexByKey.get(key);
    if (existingIdx !== undefined) {
      merged[existingIdx] = item;
    } else {
      indexByKey.set(key, merged.length);
      merged.push(item);
    }
  }
  return merged;
}

interface ApiWrappedAnnualBookDto {
  book: ApiBookDto;
  activityCount: number;
  loanCount: number;
  manualCount: number;
  lastActivityDate: string;
}

interface ApiWrappedSummaryDto
  extends Omit<LibraryWrappedSummary, 'annualBooks'> {
  annualBooks: ApiWrappedAnnualBookDto[];
}

export async function fetchMyWrappedApi(
  year?: number,
  signal?: AbortSignal
): Promise<LibraryWrappedSummary> {
  const params = new URLSearchParams();
  if (typeof year === 'number' && Number.isInteger(year)) {
    params.set('year', String(year));
  }
  const qs = params.toString();
  const url = qs ? `/api/me/wrapped?${qs}` : '/api/me/wrapped';

  const res = await fetch(url, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '연말 독서 결산 데이터를 불러오지 못했습니다.');
  }
  const data = (await res.json()) as ApiWrappedSummaryDto;
  return {
    ...data,
    annualBooks: data.annualBooks.map((item) => ({
      ...item,
      book: mapApiBookToBook(item.book),
    })),
  };
}

// ---------- Reading Community API Clients & Mappers ----------

interface ApiCommunityDto {
  communityId: string;
  communityName: string;
  description: string | null;
  communityType: CommunityCategoryType;
  authorId: number | null;
  canonicalAuthorId: number | null;
  canonicalAuthorName: string | null;
  authorName: string | null;
  authorityId: number | null;
  identityStatus: AuthorIdentityStatus | null;
  authorBookCount: number | null;
  authorTotalLoans: number | null;
  kdcCode: KdcCode | null;
  kdcRawCode: string | null;
  kdcName: string | null;
  representativeColor: string;
  memberCount: number;
  postCount: number;
  latestActivityAt: string;
  createdAt: string;
  isJoinedByMe: boolean;
  recommendationScore?: number;
  recommendationReasons?: string[];
}

interface ApiCommunityPostDto {
  postId: string;
  communityId: string;
  communityName: string;
  communityType: CommunityCategoryType;
  communityKdcCode: KdcCode | null;
  communityAuthorId: number | null;
  memberId: number;
  authorNickname: string;
  isOwner: boolean;
  isDemoVirtualUser: boolean;
  title: string;
  content: string;
  recommendedIsbn: string | null;
  recommendedBook: ApiBookDto | null;
  likeCount: number;
  commentCount: number;
  isLikedByMe: boolean;
  createdAt: string;
}

interface ApiPostCommentDto {
  commentId: string;
  postId: string;
  memberId: number;
  authorNickname: string;
  isOwner: boolean;
  isDemoVirtualUser: boolean;
  content: string;
  createdAt: string;
}

interface ApiMyCommentDto extends ApiPostCommentDto {
  postTitle: string;
  communityId: string;
  communityName: string;
}

function mapApiCommunityDto(dto: ApiCommunityDto): Community {
  return {
    communityId: String(dto.communityId),
    type: dto.communityType,
    name: dto.communityName,
    description: dto.description ?? '',
    authorId: dto.authorId ?? undefined,
    canonicalAuthorId: dto.canonicalAuthorId,
    canonicalAuthorName: dto.canonicalAuthorName,
    authorName: dto.authorName,
    authorityId: dto.authorityId,
    identityStatus: dto.identityStatus,
    authorBookCount: dto.authorBookCount,
    authorTotalLoans: dto.authorTotalLoans,
    kdcCode: dto.kdcCode ?? undefined,
    kdcRawCode: dto.kdcRawCode,
    kdcName: dto.kdcName,
    representativeColor: dto.representativeColor,
    memberCount: Number(dto.memberCount ?? 0),
    postCount: Number(dto.postCount ?? 0),
    latestActivityAt: dto.latestActivityAt,
    createdAt: dto.createdAt,
    isJoinedByMe: Boolean(dto.isJoinedByMe),
    recommendationScore: dto.recommendationScore,
    recommendationReasons: dto.recommendationReasons,
  };
}

function mapApiPostDto(dto: ApiCommunityPostDto): CommunityPost {
  return {
    postId: String(dto.postId),
    communityId: String(dto.communityId),
    communityName: dto.communityName,
    communityType: dto.communityType,
    communityKdcCode: dto.communityKdcCode,
    communityAuthorId: dto.communityAuthorId,
    memberId: Number(dto.memberId),
    memberNickname: dto.authorNickname,
    isOwner: Boolean(dto.isOwner),
    isDemoVirtualUser: Boolean(dto.isDemoVirtualUser),
    title: dto.title,
    content: dto.content,
    recommendedIsbn: dto.recommendedIsbn,
    recommendedBook: dto.recommendedBook ? mapApiBookToBook(dto.recommendedBook) : null,
    likeCount: Number(dto.likeCount ?? 0),
    commentCount: Number(dto.commentCount ?? 0),
    isLikedByMe: Boolean(dto.isLikedByMe),
    createdAt: dto.createdAt,
  };
}

function mapApiCommentDto(dto: ApiPostCommentDto): PostComment {
  return {
    commentId: String(dto.commentId),
    postId: String(dto.postId),
    memberId: Number(dto.memberId),
    memberNickname: dto.authorNickname,
    isOwner: Boolean(dto.isOwner),
    isDemoVirtualUser: Boolean(dto.isDemoVirtualUser),
    content: dto.content,
    createdAt: dto.createdAt,
  };
}

export function buildCommunityPostShareUrl(postId: string, communityId?: string): string {
  const params = new URLSearchParams();
  params.set('postId', postId);
  if (communityId) {
    params.set('communityId', communityId);
  }
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/?${params.toString()}`;
}

export async function fetchCommunitiesApi(
  options?: {
    filter?: 'all' | 'author' | 'kdc' | 'joined' | 'recommended';
    q?: string;
    kdc?: KdcCode | string;
    authorId?: number;
    sort?: 'popular' | 'active' | 'latest';
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<PaginatedCommunitiesResult> {
  const params = new URLSearchParams();
  if (options?.filter && options.filter !== 'all') params.set('filter', options.filter);
  if (options?.q?.trim()) params.set('q', options.q.trim());
  if (options?.kdc && options.kdc !== 'all') params.set('kdc', options.kdc);
  if (options?.authorId) params.set('authorId', String(options.authorId));
  if (options?.sort) params.set('sort', options.sort);
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(`/api/communities?${params.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '커뮤니티 목록을 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    items: ApiCommunityDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    totalJoinedCount?: number;
  };
  return {
    items: data.items.map(mapApiCommunityDto),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
    totalJoinedCount: data.totalJoinedCount,
  };
}

export async function fetchCommunityDetailApi(
  communityId: string,
  signal?: AbortSignal
): Promise<CommunityDetailResult> {
  const res = await fetch(`/api/communities/${encodeURIComponent(communityId)}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '커뮤니티 정보를 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    community: ApiCommunityDto;
    author: ApiAuthorDto | null;
    popularKdcBooks: ApiBookDto[];
  };
  return {
    community: mapApiCommunityDto(data.community),
    author: data.author ? mapApiAuthorToAuthor(data.author) : null,
    popularKdcBooks: (data.popularKdcBooks ?? []).map(mapApiBookToBook),
  };
}

export async function fetchMyJoinedCommunitiesApi(
  options?: { page?: number; limit?: number },
  signal?: AbortSignal
): Promise<PaginatedCommunitiesResult> {
  const params = new URLSearchParams();
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(`/api/me/communities?${params.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '가입한 커뮤니티 목록을 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    items: ApiCommunityDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    totalJoinedCount?: number;
  };
  return {
    items: data.items.map(mapApiCommunityDto),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
    totalJoinedCount: data.totalJoinedCount,
  };
}

export async function fetchMyCommunityRecommendationsApi(
  options?: { limit?: number; includeJoined?: boolean },
  signal?: AbortSignal
): Promise<CommunityRecommendationsResult> {
  const params = new URLSearchParams();
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.includeJoined) params.set('includeJoined', 'true');

  const res = await fetch(`/api/me/community-recommendations?${params.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '추천 커뮤니티를 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    items: {
      community: ApiCommunityDto;
      recommendationScore: number;
      factorScores: CommunityRecommendationItem['factorScores'];
      reasons: string[];
      primaryReason: string;
    }[];
    activeWeights: CommunityRecommendationsResult['activeWeights'];
    baseWeights: CommunityRecommendationsResult['baseWeights'];
    profileSummary: CommunityRecommendationsResult['profileSummary'];
    algorithmNote: string;
  };
  return {
    items: data.items.map((item) => ({
      ...item,
      community: mapApiCommunityDto(item.community),
    })),
    activeWeights: data.activeWeights,
    baseWeights: data.baseWeights,
    profileSummary: data.profileSummary,
    algorithmNote: data.algorithmNote,
  };
}

export async function joinCommunityApi(communityId: string): Promise<{
  communityId: string;
  joined: boolean;
  alreadyJoined: boolean;
  memberCount: number;
}> {
  const res = await fetch(`/api/me/communities/${encodeURIComponent(communityId)}/join`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '커뮤니티 가입에 실패했습니다.');
  }
  return (await res.json()) as {
    communityId: string;
    joined: boolean;
    alreadyJoined: boolean;
    memberCount: number;
  };
}

export async function leaveCommunityApi(communityId: string): Promise<{
  communityId: string;
  joined: boolean;
  memberCount: number;
}> {
  const res = await fetch(`/api/me/communities/${encodeURIComponent(communityId)}/join`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '커뮤니티 탈퇴에 실패했습니다.');
  }
  return (await res.json()) as {
    communityId: string;
    joined: boolean;
    memberCount: number;
  };
}

export async function fetchPostsApi(
  options?: {
    communityId?: string;
    joinedOnly?: boolean;
    q?: string;
    sort?: 'latest' | 'popular';
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<PaginatedPostsResult> {
  const params = new URLSearchParams();
  if (options?.communityId && options.communityId !== 'all') {
    params.set('communityId', options.communityId);
  }
  if (options?.joinedOnly) params.set('joinedOnly', 'true');
  if (options?.q?.trim()) params.set('q', options.q.trim());
  if (options?.sort) params.set('sort', options.sort);
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(`/api/posts?${params.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '커뮤니티 게시글을 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    items: ApiCommunityPostDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  return {
    items: data.items.map(mapApiPostDto),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
  };
}

// ============================================================
// Librarian / Admin Analytics Read-Only APIs
// ============================================================

export async function fetchAdminOverviewApi(
  options?: { refresh?: boolean },
  signal?: AbortSignal
): Promise<AdminOverviewData> {
  const params = new URLSearchParams();
  if (options?.refresh) params.set('refresh', 'true');
  const qs = params.toString();
  const res = await fetch(`/api/admin/overview${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '관리자 종합 현황 데이터를 불러오지 못했습니다.');
  }
  return (await res.json()) as AdminOverviewData;
}

export async function fetchAdminKdcDemandApi(
  options?: { refresh?: boolean },
  signal?: AbortSignal
): Promise<AdminKdcDemandData> {
  const params = new URLSearchParams();
  if (options?.refresh) params.set('refresh', 'true');
  const qs = params.toString();
  const res = await fetch(`/api/admin/kdc-demand${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, 'KDC 분야별 장서 수요 분석 데이터를 불러오지 못했습니다.');
  }
  return (await res.json()) as AdminKdcDemandData;
}

export async function fetchAdminBookDemandApi(
  options?: {
    view?: AdminBookDemandView;
    sort?: AdminBookDemandSort;
    kdc?: string;
    q?: string;
    page?: number;
    limit?: number;
    maxCopies?: number;
    minLoans?: number;
    minLoansPerCopy?: number;
    refresh?: boolean;
  },
  signal?: AbortSignal
): Promise<AdminBookDemandData> {
  const params = new URLSearchParams();
  if (options?.view) params.set('view', options.view);
  if (options?.sort) params.set('sort', options.sort);
  if (options?.kdc) params.set('kdc', options.kdc);
  if (options?.q) params.set('q', options.q);
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.maxCopies !== undefined) params.set('maxCopies', String(options.maxCopies));
  if (options?.minLoans !== undefined) params.set('minLoans', String(options.minLoans));
  if (options?.minLoansPerCopy !== undefined) {
    params.set('minLoansPerCopy', String(options.minLoansPerCopy));
  }
  if (options?.refresh) params.set('refresh', 'true');

  const res = await fetch(`/api/admin/book-demand?${params.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '도서별 수요 분석 데이터를 불러오지 못했습니다.');
  }
  const raw = (await res.json()) as Omit<AdminBookDemandData, 'items'> & {
    items: {
      book: ApiBookDto;
      copyCount: number;
      totalLoans: number;
      loansPerCopy: number | null;
    }[];
  };

  return {
    ...raw,
    items: raw.items.map((item) => ({
      book: mapApiBookToBook(item.book),
      copyCount: item.copyCount,
      totalLoans: item.totalLoans,
      loansPerCopy: item.loansPerCopy,
    })),
  };
}

export async function fetchAdminUserActivityApi(
  options?: { year?: number; refresh?: boolean },
  signal?: AbortSignal
): Promise<AdminUserActivityData> {
  const params = new URLSearchParams();
  if (options?.year) params.set('year', String(options.year));
  if (options?.refresh) params.set('refresh', 'true');
  const qs = params.toString();
  const res = await fetch(`/api/admin/user-activity${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '이용자 활동 분석 데이터를 불러오지 못했습니다.');
  }
  return (await res.json()) as AdminUserActivityData;
}

export async function fetchAdminCommunityActivityApi(
  options?: { refresh?: boolean },
  signal?: AbortSignal
): Promise<AdminCommunityActivityData> {
  const params = new URLSearchParams();
  if (options?.refresh) params.set('refresh', 'true');
  const qs = params.toString();
  const res = await fetch(`/api/admin/community-activity${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '커뮤니티 활동 분석 데이터를 불러오지 못했습니다.');
  }
  return (await res.json()) as AdminCommunityActivityData;
}

export async function fetchAdminDataQualityApi(
  options?: { refresh?: boolean },
  signal?: AbortSignal
): Promise<AdminDataQualityData> {
  const params = new URLSearchParams();
  if (options?.refresh) params.set('refresh', 'true');
  const qs = params.toString();
  const res = await fetch(`/api/admin/data-quality${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '데이터 품질 진단 정보를 불러오지 못했습니다.');
  }
  return (await res.json()) as AdminDataQualityData;
}


export async function fetchCommunityPostsApi(
  communityId: string,
  options?: {
    q?: string;
    sort?: 'latest' | 'popular';
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<PaginatedPostsResult> {
  const params = new URLSearchParams();
  if (options?.q?.trim()) params.set('q', options.q.trim());
  if (options?.sort) params.set('sort', options.sort);
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(
    `/api/communities/${encodeURIComponent(communityId)}/posts?${params.toString()}`,
    {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal,
    }
  );
  if (!res.ok) {
    throw await parseErrorResponse(res, '커뮤니티 게시글을 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    items: ApiCommunityPostDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  return {
    items: data.items.map(mapApiPostDto),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
  };
}

export async function fetchPostDetailApi(
  postId: string,
  signal?: AbortSignal
): Promise<PostDetailResult> {
  const res = await fetch(`/api/posts/${encodeURIComponent(postId)}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '게시글 상세 정보를 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    post: ApiCommunityPostDto;
    community: ApiCommunityDto;
  };
  return {
    post: mapApiPostDto(data.post),
    community: mapApiCommunityDto(data.community),
  };
}

export async function createCommunityPostApi(
  communityId: string,
  payload: {
    title: string;
    content: string;
    recommendedIsbn?: string | null;
  }
): Promise<CommunityPost> {
  const res = await fetch(`/api/communities/${encodeURIComponent(communityId)}/posts`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '게시글 등록에 실패했습니다.');
  }
  const data = (await res.json()) as { post: ApiCommunityPostDto };
  return mapApiPostDto(data.post);
}

export async function updatePostApi(
  postId: string,
  payload: {
    title?: string;
    content?: string;
    recommendedIsbn?: string | null;
  }
): Promise<CommunityPost> {
  const res = await fetch(`/api/posts/${encodeURIComponent(postId)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '게시글 수정에 실패했습니다.');
  }
  const data = (await res.json()) as { post: ApiCommunityPostDto };
  return mapApiPostDto(data.post);
}

export async function deletePostApi(postId: string): Promise<string> {
  const res = await fetch(`/api/posts/${encodeURIComponent(postId)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '게시글 삭제에 실패했습니다.');
  }
  const data = (await res.json()) as { deletedPostId: string };
  return String(data.deletedPostId);
}

export async function fetchPostCommentsApi(
  postId: string,
  options?: { page?: number; limit?: number },
  signal?: AbortSignal
): Promise<PaginatedCommentsResult> {
  const params = new URLSearchParams();
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(
    `/api/posts/${encodeURIComponent(postId)}/comments?${params.toString()}`,
    {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal,
    }
  );
  if (!res.ok) {
    throw await parseErrorResponse(res, '댓글 목록을 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    items: ApiPostCommentDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  return {
    items: data.items.map(mapApiCommentDto),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
  };
}

export async function createPostCommentApi(
  postId: string,
  content: string
): Promise<PostComment> {
  const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify({ content }),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '댓글 등록에 실패했습니다.');
  }
  const data = (await res.json()) as { comment: ApiPostCommentDto };
  return mapApiCommentDto(data.comment);
}

export async function updateCommentApi(
  commentId: string,
  content: string
): Promise<PostComment> {
  const res = await fetch(`/api/comments/${encodeURIComponent(commentId)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify({ content }),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '댓글 수정에 실패했습니다.');
  }
  const data = (await res.json()) as { comment: ApiPostCommentDto };
  return mapApiCommentDto(data.comment);
}

export async function deleteCommentApi(commentId: string): Promise<{
  deletedCommentId: string;
  postId: string;
}> {
  const res = await fetch(`/api/comments/${encodeURIComponent(commentId)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '댓글 삭제에 실패했습니다.');
  }
  return (await res.json()) as { deletedCommentId: string; postId: string };
}

export async function likePostApi(postId: string): Promise<{
  postId: string;
  liked: boolean;
  likeCount: number;
}> {
  const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/like`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '게시글 공감에 실패했습니다.');
  }
  return (await res.json()) as { postId: string; liked: boolean; likeCount: number };
}

export async function unlikePostApi(postId: string): Promise<{
  postId: string;
  liked: boolean;
  likeCount: number;
}> {
  const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/like`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '게시글 공감 취소에 실패했습니다.');
  }
  return (await res.json()) as { postId: string; liked: boolean; likeCount: number };
}

export async function fetchMyPostsApi(
  options?: { page?: number; limit?: number },
  signal?: AbortSignal
): Promise<PaginatedPostsResult> {
  const params = new URLSearchParams();
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(`/api/me/posts?${params.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '작성한 게시글 목록을 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    items: ApiCommunityPostDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  return {
    items: data.items.map(mapApiPostDto),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
  };
}

export async function fetchMyCommentsApi(
  options?: { page?: number; limit?: number },
  signal?: AbortSignal
): Promise<PaginatedMyCommentsResult> {
  const params = new URLSearchParams();
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(`/api/me/comments?${params.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '작성한 댓글 목록을 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    items: ApiMyCommentDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  return {
    items: data.items.map((item) => ({
      ...mapApiCommentDto(item),
      postTitle: item.postTitle,
      communityId: String(item.communityId),
      communityName: item.communityName,
    })),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
  };
}

export async function fetchMyLikedPostsApi(
  options?: { page?: number; limit?: number },
  signal?: AbortSignal
): Promise<PaginatedPostsResult> {
  const params = new URLSearchParams();
  if (options?.page) params.set('page', String(options.page));
  if (options?.limit) params.set('limit', String(options.limit));

  const res = await fetch(`/api/me/liked-posts?${params.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, '공감한 게시글 목록을 불러오지 못했습니다.');
  }
  const data = (await res.json()) as {
    items: ApiCommunityPostDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  return {
    items: data.items.map(mapApiPostDto),
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
  };
}




