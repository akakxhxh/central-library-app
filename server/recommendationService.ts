import type { RowDataPacket } from 'mysql2/promise';
import { getDbPool } from './db.ts';
import {
  type BookJoinedRow,
  KDC_UI_META,
  clampPositiveInt,
  hydrateBooksWithAuthors,
  mapDbKdcToUiCode,
  normalizeKdcToDbCode,
} from './libraryQueries.ts';
import type {
  ApiBook,
  ApiMemberRecommendationsResponse,
  ApiPublicPopularRecommendationsResponse,
  ApiRecommendationItem,
  ApiRecommendationSectionPayload,
  RecommendationColdStartMode,
  RecommendationSectionKey,
  UiKdcCode,
} from './libraryTypes.ts';

/**
 * Hybrid Recommendation Initial Design Weights (not empirically validated accuracy metrics).
 * When one or more signals are unavailable (cold start / sparse reading history),
 * active weights are proportionally renormalized so their sum always equals 1.0.
 */
export const BASE_RECOMMENDATION_WEIGHTS = {
  favoriteAuthor: 0.4,
  genre: 0.3,
  readingSimilarity: 0.2,
  popularity: 0.1,
} as const;

export const WEIGHTS_DESIGN_NOTE =
  '기본 가중치(선호 작가 40% · 선호 장르 30% · 독서 활동 유사도 20% · 전체 인기도 10%)는 초기 설계 기준 가중치이며, 실사용자 반응 기반 검증 전 모델입니다. 일부 이력이 없는 경우 활성 지표 비율을 유지한 채 합계 1.0으로 재정규화합니다.';

export const VIRTUAL_COHORT_NOTE =
  '독서 활동 유사도는 도서관 내 기존 가상 이용자 독서 이력(loans · reading_logs) 분포를 익명 집계해 계산한 참고 지표입니다.';

export const ALLOWED_RECOMMENDATION_SECTIONS = [
  'all',
  'personalized',
  'favorite-authors',
  'preferred-genre',
  'similar-readers',
  'popular',
] as const;

export type RequestedRecommendationSection =
  (typeof ALLOWED_RECOMMENDATION_SECTIONS)[number];

export class RecommendationInputError extends Error {
  httpStatus: number;
  code: string;
  category: string;

  constructor(httpStatus: number, code: string, message: string, category = '잘못된 요청') {
    super(message);
    this.name = 'RecommendationInputError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.category = category;
  }
}

export interface WeightResolutionInput {
  hasFavoriteAuthors: boolean;
  hasGenreSignal: boolean;
  hasSimilaritySignal: boolean;
}

export interface WeightResolutionResult {
  coldStartMode: RecommendationColdStartMode;
  activeWeights: {
    favoriteAuthor: number;
    genre: number;
    readingSimilarity: number;
    popularity: number;
  };
}

function roundScore(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function resolveActiveWeights(input: WeightResolutionInput): WeightResolutionResult {
  const useFav = input.hasFavoriteAuthors;
  const useGenre = input.hasGenreSignal;
  const useSim = input.hasGenreSignal && input.hasSimilaritySignal;

  let coldStartMode: RecommendationColdStartMode = 'cold_start_popular';
  if (useFav && useGenre && useSim) {
    coldStartMode = 'full_hybrid';
  } else if (useFav && useGenre && !useSim) {
    coldStartMode = 'fav_and_genre_no_sim';
  } else if (useFav && !useGenre) {
    coldStartMode = 'fav_only';
  } else if (!useFav && useGenre && useSim) {
    coldStartMode = 'history_with_sim';
  } else if (!useFav && useGenre && !useSim) {
    coldStartMode = 'history_no_sim';
  }

  const rawFav = useFav ? BASE_RECOMMENDATION_WEIGHTS.favoriteAuthor : 0;
  const rawGenre = useGenre ? BASE_RECOMMENDATION_WEIGHTS.genre : 0;
  const rawSim = useSim ? BASE_RECOMMENDATION_WEIGHTS.readingSimilarity : 0;
  const rawPop = BASE_RECOMMENDATION_WEIGHTS.popularity;

  const total = rawFav + rawGenre + rawSim + rawPop;

  return {
    coldStartMode,
    activeWeights: {
      favoriteAuthor: roundScore(rawFav / total),
      genre: roundScore(rawGenre / total),
      readingSimilarity: roundScore(rawSim / total),
      popularity: roundScore(rawPop / total),
    },
  };
}

export function cosineSimilarity(
  vecA: Record<string, number>,
  vecB: Record<string, number>
): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const val of Object.values(vecA)) {
    normA += val * val;
  }
  for (const val of Object.values(vecB)) {
    normB += val * val;
  }
  if (normA <= 0 || normB <= 0) return 0;

  for (const [key, valA] of Object.entries(vecA)) {
    const valB = vecB[key];
    if (valB && valB > 0) {
      dot += valA * valB;
    }
  }
  if (dot <= 0) return 0;

  return Math.min(1, dot / (Math.sqrt(normA) * Math.sqrt(normB)));
}

export function normalizeLogPopularity(totalLoans: number, maxTotalLoans: number): number {
  if (maxTotalLoans <= 0 || totalLoans <= 0) return 0;
  return Math.min(1, Math.log1p(totalLoans) / Math.log1p(maxTotalLoans));
}

export function interleaveBucketsRoundRobin<T>(
  buckets: T[][],
  getKey: (item: T) => string,
  maxItems: number
): T[] {
  const result: T[] = [];
  const seen = new Set<string>();
  const cursors = buckets.map(() => 0);

  let progressed = true;
  while (result.length < maxItems && progressed) {
    progressed = false;
    for (let bIdx = 0; bIdx < buckets.length; bIdx += 1) {
      const bucket = buckets[bIdx];
      while (cursors[bIdx] < bucket.length) {
        const candidate = bucket[cursors[bIdx]];
        cursors[bIdx] += 1;
        const key = getKey(candidate);
        if (!seen.has(key)) {
          seen.add(key);
          result.push(candidate);
          progressed = true;
          break;
        }
      }
      if (result.length >= maxItems) break;
    }
  }

  return result;
}

export function buildRecommendationReasons(params: {
  matchedFavoriteAuthors: string[];
  matchedGenreName: string | null;
  factorScores: {
    favoriteAuthor: number;
    genre: number;
    readingSimilarity: number;
    popularity: number;
  };
  activeWeights: {
    favoriteAuthor: number;
    genre: number;
    readingSimilarity: number;
    popularity: number;
  };
  isSupplementPopular: boolean;
}): string[] {
  if (params.isSupplementPopular) {
    return ['도서관 이용자들에게 인기 있는 도서예요.'];
  }

  const reasons: string[] = [];

  if (
    params.activeWeights.favoriteAuthor > 0 &&
    params.factorScores.favoriteAuthor > 0 &&
    params.matchedFavoriteAuthors.length > 0
  ) {
    const names = params.matchedFavoriteAuthors.slice(0, 2).join(', ');
    reasons.push(`좋아하는 작가 ${names}의 작품이에요.`);
  }

  if (
    params.activeWeights.genre > 0 &&
    params.factorScores.genre > 0 &&
    params.matchedGenreName
  ) {
    reasons.push(`평소 즐겨 읽는 ${params.matchedGenreName} 분야의 도서예요.`);
  }

  if (
    params.activeWeights.readingSimilarity > 0 &&
    params.factorScores.readingSimilarity > 0
  ) {
    reasons.push('비슷한 독서 취향의 이용자들이 읽은 도서예요.');
  }

  if (reasons.length === 0) {
    reasons.push('도서관 이용자들에게 인기 있는 도서예요.');
  } else if (reasons.length === 1 && params.factorScores.popularity >= 0.75) {
    reasons.push('도서관 이용자들에게 인기 있는 도서예요.');
  }

  return reasons;
}

export function compareRecommendationItems(
  a: ApiRecommendationItem,
  b: ApiRecommendationItem
): number {
  const scoreDiff = b.recommendationScore - a.recommendationScore;
  if (Math.abs(scoreDiff) > 1e-9) {
    return scoreDiff;
  }
  const loanDiff = b.book.loanCount - a.book.loanCount;
  if (loanDiff !== 0) {
    return loanDiff;
  }
  return a.book.isbn.localeCompare(b.book.isbn);
}

// ---------- In-memory TTL Caches (Public catalog pools + Strictly per-member recommendations) ----------

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const sharedCache = new Map<string, CacheEntry<unknown>>();
const memberCache = new Map<number, CacheEntry<ComputedMemberRecommendations>>();
const memberCacheEpochs = new Map<number, number>();
const MAX_MEMBER_CACHE_SIZE = 200;
const SHARED_POOL_TTL_MS = 5 * 60 * 1000;
const COHORT_MATRIX_TTL_MS = 3 * 60 * 1000;
const MEMBER_RECO_TTL_MS = 2 * 60 * 1000;

function getSharedCached<T>(key: string): T | null {
  const entry = sharedCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    sharedCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setSharedCached<T>(key: string, value: T, ttlMs: number): T {
  sharedCache.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

export function getMemberRecommendationCacheEpoch(memberId: number): number {
  return memberCacheEpochs.get(memberId) ?? 0;
}

export function invalidateMemberRecommendationCache(memberId: number): void {
  if (Number.isInteger(memberId) && memberId > 0) {
    memberCacheEpochs.set(memberId, getMemberRecommendationCacheEpoch(memberId) + 1);
    memberCache.delete(memberId);
  }
}

function getMemberCached(memberId: number): ComputedMemberRecommendations | null {
  const entry = memberCache.get(memberId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memberCache.delete(memberId);
    return null;
  }
  return entry.value;
}

function setMemberCached(
  memberId: number,
  value: ComputedMemberRecommendations,
  expectedEpoch: number
): boolean {
  if (getMemberRecommendationCacheEpoch(memberId) !== expectedEpoch) {
    return false;
  }
  if (memberCache.size >= MAX_MEMBER_CACHE_SIZE && !memberCache.has(memberId)) {
    const oldestKey = memberCache.keys().next().value;
    if (oldestKey !== undefined) {
      memberCache.delete(oldestKey);
    }
  }
  memberCache.set(memberId, {
    value,
    expiresAt: Date.now() + MEMBER_RECO_TTL_MS,
  });
  return true;
}

// ---------- DB Query Helpers ----------

interface FavoriteAuthorRow extends RowDataPacket {
  author_id: number;
  slot_no: number;
}

interface AuthorIdentityRow extends RowDataPacket {
  original_author_id: number;
  canonical_author_id: number;
  canonical_author_name: string;
  authority_id: number | null;
  identity_status: string;
}

interface VerifiedVariantRow extends RowDataPacket {
  authority_id: number;
  author_id: number;
}

interface MemberBookActivityRow extends RowDataPacket {
  isbn13: string;
  kdc_code: string | null;
  kdc_name: string | null;
}

interface CohortActivityRow extends RowDataPacket {
  member_id: number;
  isbn13: string;
  kdc_code: string | null;
}

interface CountRow extends RowDataPacket {
  cnt: number;
}

interface CanonicalFavoriteAuthorInfo {
  canonicalAuthorId: number;
  canonicalAuthorName: string;
  variantAuthorIds: number[];
  slotNo: number;
}

interface CohortMatrixData {
  memberVectors: Map<number, Record<string, number>>;
  memberIsbns: Map<number, string[]>;
}

async function fetchGlobalPopularPool(limit = 80): Promise<ApiBook[]> {
  const safeLimit = clampPositiveInt(limit, 80, 12, 120);
  const cacheKey = `reco:global_popular:l${safeLimit}`;
  const cached = getSharedCached<ApiBook[]>(cacheKey);
  if (cached) return cached;

  const pool = getDbPool();
  const [rows] = await pool.query<BookJoinedRow[]>(
    `SELECT b.isbn13,
            b.title,
            b.publisher,
            b.pub_year,
            b.kdc_code,
            km.kdc_name,
            bp.kdc_detail,
            bp.copy_count,
            COALESCE(bp.total_loans, 0) AS total_loans
     FROM book_popularity bp
     INNER JOIN books b ON b.isbn13 = bp.isbn13
     LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
     ORDER BY bp.total_loans DESC, bp.isbn13 DESC
     LIMIT ?`,
    [safeLimit]
  );

  const hydrated = await hydrateBooksWithAuthors(rows);
  return setSharedCached(cacheKey, hydrated, SHARED_POOL_TTL_MS);
}

async function fetchKdcPopularPool(dbKdc: string, limit = 45): Promise<ApiBook[]> {
  const safeLimit = clampPositiveInt(limit, 45, 10, 80);
  const cacheKey = `reco:kdc_popular:${dbKdc}:l${safeLimit}`;
  const cached = getSharedCached<ApiBook[]>(cacheKey);
  if (cached) return cached;

  const pool = getDbPool();
  const [rows] = await pool.query<BookJoinedRow[]>(
    `SELECT b.isbn13,
            b.title,
            b.publisher,
            b.pub_year,
            b.kdc_code,
            km.kdc_name,
            bp.kdc_detail,
            bp.copy_count,
            COALESCE(bp.total_loans, 0) AS total_loans
     FROM book_popularity bp
     INNER JOIN books b ON b.isbn13 = bp.isbn13
     LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
     WHERE b.kdc_code = ?
     ORDER BY bp.total_loans DESC, bp.isbn13 DESC
     LIMIT ?`,
    [dbKdc, safeLimit]
  );

  const hydrated = await hydrateBooksWithAuthors(rows);
  return setSharedCached(cacheKey, hydrated, SHARED_POOL_TTL_MS);
}

async function fetchCohortReadingMatrix(): Promise<CohortMatrixData> {
  const cacheKey = 'reco:cohort_kdc_matrix_v1';
  const cached = getSharedCached<CohortMatrixData>(cacheKey);
  if (cached) return cached;

  const pool = getDbPool();
  const [rows] = await pool.query<CohortActivityRow[]>(
    `SELECT act.member_id,
            act.isbn13,
            b.kdc_code
     FROM (
       SELECT member_id, isbn13 FROM loans
       UNION
       SELECT member_id, isbn13 FROM reading_logs
     ) act
     INNER JOIN books b ON b.isbn13 = act.isbn13`
  );

  const memberVectors = new Map<number, Record<string, number>>();
  const memberIsbns = new Map<number, string[]>();

  for (const row of rows) {
    const memberId = Number(row.member_id);
    if (!Number.isInteger(memberId) || memberId <= 0) continue;

    let isbnList = memberIsbns.get(memberId);
    if (!isbnList) {
      isbnList = [];
      memberIsbns.set(memberId, isbnList);
    }
    isbnList.push(row.isbn13);

    const dbKdc = row.kdc_code ? row.kdc_code.trim() : '';
    if (dbKdc && KDC_UI_META[dbKdc]) {
      let vec = memberVectors.get(memberId);
      if (!vec) {
        vec = {};
        memberVectors.set(memberId, vec);
      }
      vec[dbKdc] = (vec[dbKdc] ?? 0) + 1;
    }
  }

  return setSharedCached(cacheKey, { memberVectors, memberIsbns }, COHORT_MATRIX_TTL_MS);
}

async function fetchBooksByIsbnList(isbns: string[]): Promise<ApiBook[]> {
  if (isbns.length === 0) return [];
  const uniqueIsbns = Array.from(new Set(isbns)).slice(0, 80);
  const placeholders = uniqueIsbns.map(() => '?').join(', ');

  const pool = getDbPool();
  const [rows] = await pool.query<BookJoinedRow[]>(
    `SELECT b.isbn13,
            b.title,
            b.publisher,
            b.pub_year,
            b.kdc_code,
            km.kdc_name,
            bp.kdc_detail,
            bp.copy_count,
            COALESCE(bp.total_loans, 0) AS total_loans
     FROM books b
     LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
     LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
     WHERE b.isbn13 IN (${placeholders})`,
    uniqueIsbns
  );

  return hydrateBooksWithAuthors(rows);
}

async function resolveCanonicalFavoriteAuthors(
  memberId: number
): Promise<CanonicalFavoriteAuthorInfo[]> {
  const pool = getDbPool();
  const [favRows] = await pool.query<FavoriteAuthorRow[]>(
    `SELECT author_id, slot_no
     FROM favorite_authors
     WHERE member_id = ?
     ORDER BY slot_no ASC`,
    [memberId]
  );

  if (favRows.length === 0) return [];

  const rawAuthorIds = favRows.map((r) => Number(r.author_id));
  const placeholders = rawAuthorIds.map(() => '?').join(', ');

  const [identityRows] = await pool.query<AuthorIdentityRow[]>(
    `SELECT original_author_id,
            canonical_author_id,
            canonical_author_name,
            authority_id,
            identity_status
     FROM v_author_identity
     WHERE original_author_id IN (${placeholders})`,
    rawAuthorIds
  );

  const identityByOrig = new Map<number, AuthorIdentityRow>();
  for (const row of identityRows) {
    identityByOrig.set(Number(row.original_author_id), row);
  }

  const verifiedAuthorityIds: number[] = [];
  const canonicalOrder: {
    canonicalId: number;
    canonicalName: string;
    authorityId: number | null;
    slotNo: number;
  }[] = [];
  const seenCanonical = new Set<number>();

  for (const fav of favRows) {
    const rawId = Number(fav.author_id);
    const identity = identityByOrig.get(rawId);
    const canonicalId = identity ? Number(identity.canonical_author_id) : rawId;
    if (seenCanonical.has(canonicalId)) continue;
    seenCanonical.add(canonicalId);

    const isVerified =
      identity?.identity_status === 'verified' && identity.authority_id !== null;
    const authorityId = isVerified ? Number(identity.authority_id) : null;
    if (authorityId !== null) {
      verifiedAuthorityIds.push(authorityId);
    }

    canonicalOrder.push({
      canonicalId,
      canonicalName: identity?.canonical_author_name ?? `작가 #${canonicalId}`,
      authorityId,
      slotNo: Number(fav.slot_no),
    });
  }

  const variantsByAuthority = new Map<number, number[]>();
  if (verifiedAuthorityIds.length > 0) {
    const authPlaceholders = verifiedAuthorityIds.map(() => '?').join(', ');
    const [variantRows] = await pool.query<VerifiedVariantRow[]>(
      `SELECT authority_id, author_id
       FROM author_authority_map
       WHERE authority_id IN (${authPlaceholders})
         AND verification_status = 'verified'`,
      verifiedAuthorityIds
    );
    for (const row of variantRows) {
      const authId = Number(row.authority_id);
      const list = variantsByAuthority.get(authId) ?? [];
      list.push(Number(row.author_id));
      variantsByAuthority.set(authId, list);
    }
  }

  return canonicalOrder.map((item) => {
    const variants =
      item.authorityId !== null
        ? variantsByAuthority.get(item.authorityId) ?? [item.canonicalId]
        : [item.canonicalId];
    const uniqueVariants = Array.from(new Set([item.canonicalId, ...variants]));
    return {
      canonicalAuthorId: item.canonicalId,
      canonicalAuthorName: item.canonicalName,
      variantAuthorIds: uniqueVariants,
      slotNo: item.slotNo,
    };
  });
}

async function fetchBooksForFavoriteAuthor(
  authorInfo: CanonicalFavoriteAuthorInfo,
  readIsbnSet: Set<string>,
  perAuthorLimit = 35
): Promise<ApiBook[]> {
  const pool = getDbPool();
  const placeholders = authorInfo.variantAuthorIds.map(() => '?').join(', ');
  // Fetch slightly extra to allow clean filtering of already-read books without dropping below target
  const fetchLimit = perAuthorLimit + Math.min(40, readIsbnSet.size);

  const [rows] = await pool.query<BookJoinedRow[]>(
    `SELECT b.isbn13,
            b.title,
            b.publisher,
            b.pub_year,
            b.kdc_code,
            km.kdc_name,
            bp.kdc_detail,
            bp.copy_count,
            COALESCE(bp.total_loans, 0) AS total_loans
     FROM (
       SELECT DISTINCT ba.isbn13
       FROM book_authors ba
       WHERE ba.author_id IN (${placeholders})
     ) vb
     INNER JOIN books b ON b.isbn13 = vb.isbn13
     LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
     LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
     ORDER BY COALESCE(bp.total_loans, 0) DESC, b.isbn13 ASC
     LIMIT ?`,
    [...authorInfo.variantAuthorIds, fetchLimit]
  );

  const unreadRows = rows
    .filter((r) => !readIsbnSet.has(r.isbn13))
    .slice(0, perAuthorLimit);

  return hydrateBooksWithAuthors(unreadRows);
}

// ---------- Public Popular Recommendations ----------

export async function getPublicPopularRecommendations(params: {
  kdc?: string;
  page?: number;
  limit?: number;
}): Promise<ApiPublicPopularRecommendationsResponse> {
  const rawKdc = params.kdc?.trim() ?? '';
  let dbKdc: string | null = null;
  let uiKdc: UiKdcCode | 'all' = 'all';

  if (rawKdc && rawKdc.toLowerCase() !== 'all') {
    dbKdc = normalizeKdcToDbCode(rawKdc);
    if (!dbKdc || !KDC_UI_META[dbKdc]) {
      throw new RecommendationInputError(
        400,
        'INVALID_KDC_CODE',
        '유효하지 않은 KDC 분류 코드입니다.'
      );
    }
    uiKdc = KDC_UI_META[dbKdc].uiCode;
  }

  const page = clampPositiveInt(params.page, 1, 1, 100);
  const limit = clampPositiveInt(params.limit, 12, 1, 24);

  const poolBooks = dbKdc
    ? await fetchKdcPopularPool(dbKdc, 72)
    : await fetchGlobalPopularPool(96);

  const maxLoans = poolBooks.reduce((max, b) => Math.max(max, b.loanCount), 0);
  const total = poolBooks.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;
  const slice = poolBooks.slice(offset, offset + limit);

  const items: ApiRecommendationItem[] = slice.map((book) => {
    const popScore = roundScore(normalizeLogPopularity(book.loanCount, maxLoans));
    const reason = dbKdc
      ? `${book.kdcName || KDC_UI_META[dbKdc].defaultName} 분야에서 이용자들에게 인기 있는 도서예요.`
      : '도서관 이용자들에게 인기 있는 도서예요.';
    return {
      book,
      recommendationScore: popScore,
      factorScores: {
        favoriteAuthor: 0,
        genre: 0,
        readingSimilarity: 0,
        popularity: popScore,
      },
      matchedFavoriteAuthors: [],
      matchedGenreName: book.kdcName ?? null,
      reasons: [reason],
      primaryReason: reason,
      sourceBucket: 'popular',
      isSupplementPopular: false,
    };
  });

  return {
    items,
    kdc: uiKdc,
    page: clampedPage,
    limit,
    total,
    totalPages,
    algorithmNote:
      '비로그인 상태에서는 원본 장서 누적 대출 통계(book_popularity.total_loans) 기준의 인기 도서를 제공합니다.',
  };
}

// ---------- Authenticated Personalized Hybrid Recommendations ----------

interface ComputedMemberRecommendations {
  memberNickname: string;
  coldStartMode: RecommendationColdStartMode;
  activeWeights: {
    favoriteAuthor: number;
    genre: number;
    readingSimilarity: number;
    popularity: number;
  };
  profileSummary: ApiMemberRecommendationsResponse['profileSummary'];
  personalizedList: ApiRecommendationItem[];
  favoriteAuthorsList: ApiRecommendationItem[];
  preferredGenreList: ApiRecommendationItem[];
  similarReadersList: ApiRecommendationItem[];
  popularList: ApiRecommendationItem[];
  favoriteEmptyNotice: string | null;
  genreEmptyNotice: string | null;
  similarEmptyNotice: string | null;
}

function paginateItems(
  allItems: ApiRecommendationItem[],
  page: number,
  limit: number
): {
  items: ApiRecommendationItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
} {
  const total = allItems.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;
  return {
    items: allItems.slice(offset, offset + limit),
    total,
    page: clampedPage,
    limit,
    totalPages,
  };
}

async function computeMemberRecommendations(
  memberId: number,
  memberNickname: string
): Promise<ComputedMemberRecommendations> {
  const startEpoch = getMemberRecommendationCacheEpoch(memberId);
  const cached = getMemberCached(memberId);
  if (cached) {
    return {
      ...cached,
      memberNickname,
    };
  }

  const pool = getDbPool();

  // 1. Fetch authenticated member's raw loan/log counts & deduplicated activity + favorite authors
  const [
    favoriteAuthors,
    [loanCountRows],
    [logCountRows],
    [activityRows],
    globalPopularPool,
  ] = await Promise.all([
    resolveCanonicalFavoriteAuthors(memberId),
    pool.query<CountRow[]>(`SELECT COUNT(*) AS cnt FROM loans WHERE member_id = ?`, [memberId]),
    pool.query<CountRow[]>(`SELECT COUNT(*) AS cnt FROM reading_logs WHERE member_id = ?`, [
      memberId,
    ]),
    pool.query<MemberBookActivityRow[]>(
      `SELECT act.isbn13, b.kdc_code, km.kdc_name
       FROM (
         SELECT isbn13 FROM loans WHERE member_id = ?
         UNION
         SELECT isbn13 FROM reading_logs WHERE member_id = ?
       ) act
       INNER JOIN books b ON b.isbn13 = act.isbn13
       LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code`,
      [memberId, memberId]
    ),
    fetchGlobalPopularPool(90),
  ]);

  const rawLoanCount = Number(loanCountRows[0]?.cnt ?? 0);
  const rawReadingLogCount = Number(logCountRows[0]?.cnt ?? 0);

  // Deduplication policy: unique ISBN13 across (loans ∪ reading_logs) for exclusion and genre taste vector
  const readIsbnSet = new Set<string>();
  const userKdcCounts: Record<string, number> = {};
  let categorizedReadCount = 0;
  let uncategorizedReadCount = 0;

  for (const row of activityRows) {
    readIsbnSet.add(row.isbn13);
    const dbKdc = row.kdc_code ? row.kdc_code.trim() : '';
    if (dbKdc && KDC_UI_META[dbKdc]) {
      userKdcCounts[dbKdc] = (userKdcCounts[dbKdc] ?? 0) + 1;
      categorizedReadCount += 1;
    } else {
      uncategorizedReadCount += 1;
    }
  }

  const genreShares: Record<string, number> = {};
  for (const [dbKdc, cnt] of Object.entries(userKdcCounts)) {
    genreShares[dbKdc] = categorizedReadCount > 0 ? cnt / categorizedReadCount : 0;
  }

  const sortedUserGenres = Object.entries(userKdcCounts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([dbKdc, count]) => ({
      dbKdc,
      kdcCode: KDC_UI_META[dbKdc].uiCode,
      kdcName: KDC_UI_META[dbKdc].defaultName,
      count,
      share: roundScore(count / Math.max(1, categorizedReadCount)),
    }));

  const topGenreCodes = sortedUserGenres.slice(0, 3).map((g) => g.dbKdc);
  const hasFavoriteAuthors = favoriteAuthors.length > 0;
  const hasGenreSignal = categorizedReadCount >= 1;
  // Require at least 2 unique categorized read works to compute meaningful cosine similarity
  const hasEnoughHistoryForSimilarity = categorizedReadCount >= 2;

  // 2. Fetch candidate pools in parallel:
  //    (a) Favorite authors' unread books (resolved via verified authority control)
  //    (b) Top 1-3 preferred KDC popular unread books
  //    (c) Similar readers' unread books (when sufficient reading history exists)
  const favBucketsPromise = Promise.all(
    favoriteAuthors.map((fav) => fetchBooksForFavoriteAuthor(fav, readIsbnSet, 35))
  );

  const genrePoolsPromise = Promise.all(
    topGenreCodes.map((code) => fetchKdcPopularPool(code, 40))
  );

  const cohortMatrixPromise = hasEnoughHistoryForSimilarity
    ? fetchCohortReadingMatrix()
    : Promise.resolve<CohortMatrixData | null>(null);

  const [favBuckets, genrePools, cohortMatrix] = await Promise.all([
    favBucketsPromise,
    genrePoolsPromise,
    cohortMatrixPromise,
  ]);

  // 3. Compute Reading Similarity against virtual/existing cohort (strictly anonymized; no member PII exposed)
  const simWeightByIsbn = new Map<string, number>();
  let similarReaderCount = 0;

  if (cohortMatrix && hasEnoughHistoryForSimilarity) {
    const scoredPeers: { memberId: number; similarity: number }[] = [];
    for (const [peerId, peerVec] of cohortMatrix.memberVectors.entries()) {
      if (peerId === memberId) continue;
      const sim = cosineSimilarity(userKdcCounts, peerVec);
      if (sim > 0.15) {
        scoredPeers.push({ memberId: peerId, similarity: sim });
      }
    }

    scoredPeers.sort((a, b) => b.similarity - a.similarity || a.memberId - b.memberId);
    const topPeers = scoredPeers.slice(0, 12);
    similarReaderCount = topPeers.length;

    for (const peer of topPeers) {
      const peerIsbns = cohortMatrix.memberIsbns.get(peer.memberId) ?? [];
      for (const isbn of peerIsbns) {
        if (readIsbnSet.has(isbn)) continue;
        simWeightByIsbn.set(isbn, (simWeightByIsbn.get(isbn) ?? 0) + peer.similarity);
      }
    }
  }

  const maxSimWeight = Array.from(simWeightByIsbn.values()).reduce(
    (max, v) => Math.max(max, v),
    0
  );

  const topSimilarIsbns = Array.from(simWeightByIsbn.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 50)
    .map(([isbn]) => isbn);

  const similarReaderBooks = await fetchBooksByIsbnList(topSimilarIsbns);

  const hasSimilaritySignal =
    hasEnoughHistoryForSimilarity &&
    similarReaderCount > 0 &&
    similarReaderBooks.length > 0;

  // 4. Resolve active weights & Cold Start mode
  const { coldStartMode, activeWeights } = resolveActiveWeights({
    hasFavoriteAuthors,
    hasGenreSignal,
    hasSimilaritySignal,
  });

  // 5. Build unified candidate map keyed by isbn13, tracking factor metadata
  const candidateBookByIsbn = new Map<string, ApiBook>();
  const favMatchedAuthorsByIsbn = new Map<string, string[]>();
  const favAuthorScoreByIsbn = new Map<string, number>();

  // Balance favorite author candidates round-robin while assigning slight within-author rank factor in (0.85, 1.0]
  const favAuthorRankScoreByIsbn = new Map<string, number>();
  favBuckets.forEach((bucket, authorIdx) => {
    const authorName = favoriteAuthors[authorIdx].canonicalAuthorName;
    const denom = Math.max(1, bucket.length);
    bucket.forEach((book, rankIdx) => {
      if (readIsbnSet.has(book.isbn)) return;
      candidateBookByIsbn.set(book.isbn, book);
      const matched = favMatchedAuthorsByIsbn.get(book.isbn) ?? [];
      if (!matched.includes(authorName)) {
        matched.push(authorName);
      }
      favMatchedAuthorsByIsbn.set(book.isbn, matched);
      const rankScore = 0.85 + 0.15 * (1 - rankIdx / denom);
      const prevScore = favAuthorRankScoreByIsbn.get(book.isbn) ?? 0;
      if (rankScore > prevScore) {
        favAuthorRankScoreByIsbn.set(book.isbn, rankScore);
      }
      favAuthorScoreByIsbn.set(book.isbn, 1);
    });
  });

  const preferredGenreIsbns = new Set<string>();
  for (const poolBooks of genrePools) {
    for (const book of poolBooks) {
      if (readIsbnSet.has(book.isbn)) continue;
      if (!candidateBookByIsbn.has(book.isbn)) {
        candidateBookByIsbn.set(book.isbn, book);
      }
      preferredGenreIsbns.add(book.isbn);
    }
  }

  const similarReaderIsbns = new Set<string>();
  for (const book of similarReaderBooks) {
    if (readIsbnSet.has(book.isbn)) continue;
    if (!candidateBookByIsbn.has(book.isbn)) {
      candidateBookByIsbn.set(book.isbn, book);
    }
    similarReaderIsbns.add(book.isbn);
  }

  const unreadPopularPool: ApiBook[] = [];
  for (const book of globalPopularPool) {
    if (readIsbnSet.has(book.isbn)) continue;
    unreadPopularPool.push(book);
    if (!candidateBookByIsbn.has(book.isbn)) {
      candidateBookByIsbn.set(book.isbn, book);
    }
  }

  // Max popularity across candidate pool + global popular pool for stable 0..1 log normalization
  let maxPoolLoans = 0;
  for (const book of candidateBookByIsbn.values()) {
    if (book.loanCount > maxPoolLoans) {
      maxPoolLoans = book.loanCount;
    }
  }

  // Normalize genre score relative to user's strongest KDC share so top favorite genre hits 1.0
  const maxGenreShare = sortedUserGenres[0]?.share ?? 0;

  const scoreBook = (
    book: ApiBook,
    sourceBucket: ApiRecommendationItem['sourceBucket'],
    options?: { isSupplementPopular?: boolean; useBalancedFavScore?: boolean }
  ): ApiRecommendationItem => {
    const isSupplementPopular = Boolean(options?.isSupplementPopular);
    const matchedFavoriteAuthors = favMatchedAuthorsByIsbn.get(book.isbn) ?? [];
    const rawFavScore = options?.useBalancedFavScore
      ? favAuthorRankScoreByIsbn.get(book.isbn) ?? 0
      : favAuthorScoreByIsbn.get(book.isbn) ?? 0;

    const dbKdc = book.kdcRawCode ? book.kdcRawCode.trim() : '';
    const userShare = dbKdc && genreShares[dbKdc] ? genreShares[dbKdc] : 0;
    const genreScore =
      hasGenreSignal && maxGenreShare > 0 && userShare > 0
        ? Math.min(1, userShare / maxGenreShare)
        : 0;

    const rawSim = simWeightByIsbn.get(book.isbn) ?? 0;
    const simScore =
      hasSimilaritySignal && maxSimWeight > 0 && rawSim > 0
        ? Math.min(1, rawSim / maxSimWeight)
        : 0;

    const popScore = normalizeLogPopularity(book.loanCount, maxPoolLoans);

    const composite =
      activeWeights.favoriteAuthor * rawFavScore +
      activeWeights.genre * genreScore +
      activeWeights.readingSimilarity * simScore +
      activeWeights.popularity * popScore;

    const matchedGenreName =
      genreScore > 0 && dbKdc && KDC_UI_META[dbKdc]
        ? KDC_UI_META[dbKdc].defaultName
        : null;

    const factorScores = {
      favoriteAuthor: roundScore(rawFavScore),
      genre: roundScore(genreScore),
      readingSimilarity: roundScore(simScore),
      popularity: roundScore(popScore),
    };

    const reasons = buildRecommendationReasons({
      matchedFavoriteAuthors,
      matchedGenreName,
      factorScores,
      activeWeights,
      isSupplementPopular,
    });

    return {
      book,
      recommendationScore: roundScore(composite),
      factorScores,
      matchedFavoriteAuthors,
      matchedGenreName,
      reasons,
      primaryReason: reasons[0],
      sourceBucket,
      isSupplementPopular,
    };
  };

  // 6. Build each section honestly without fabricating reasons

  // (a) Favorite Authors section: balanced round-robin across canonical favorite authors
  const favScoredBuckets: ApiRecommendationItem[][] = favBuckets.map((bucket) =>
    bucket
      .filter((b) => !readIsbnSet.has(b.isbn))
      .map((book) =>
        scoreBook(book, 'favorite_author', { useBalancedFavScore: true })
      )
      .sort(compareRecommendationItems)
  );
  const favoriteAuthorsList = interleaveBucketsRoundRobin(
    favScoredBuckets,
    (item) => item.book.isbn,
    48
  );

  // (b) Preferred Genre section: strictly books from user's top read KDC genres
  const preferredGenreList: ApiRecommendationItem[] = [];
  if (hasGenreSignal) {
    const seenGenreIsbns = new Set<string>();
    for (const book of candidateBookByIsbn.values()) {
      const dbKdc = book.kdcRawCode ? book.kdcRawCode.trim() : '';
      if (!dbKdc || !genreShares[dbKdc] || seenGenreIsbns.has(book.isbn)) continue;
      seenGenreIsbns.add(book.isbn);
      preferredGenreList.push(scoreBook(book, 'preferred_genre'));
    }
    preferredGenreList.sort(compareRecommendationItems);
  }

  // (c) Similar Readers section: strictly books read by similar cohort users (anonymized)
  const similarReadersList: ApiRecommendationItem[] = [];
  if (hasSimilaritySignal) {
    for (const book of similarReaderBooks) {
      if (readIsbnSet.has(book.isbn)) continue;
      similarReadersList.push(scoreBook(book, 'similar_readers'));
    }
    similarReadersList.sort(compareRecommendationItems);
  }

  // (d) Unread Popular section
  const popularList: ApiRecommendationItem[] = unreadPopularPool
    .slice(0, 48)
    .map((book) => {
      const popScore = roundScore(normalizeLogPopularity(book.loanCount, maxPoolLoans));
      const reason = '도서관 이용자들에게 인기 있는 도서예요.';
      return {
        book,
        recommendationScore: popScore,
        factorScores: {
          favoriteAuthor: 0,
          genre: 0,
          readingSimilarity: 0,
          popularity: popScore,
        },
        matchedFavoriteAuthors: [],
        matchedGenreName: book.kdcName ?? null,
        reasons: [reason],
        primaryReason: reason,
        sourceBucket: 'popular',
        isSupplementPopular: false,
      };
    });

  // (e) Comprehensive Personalized Hybrid List:
  //     Score all personalized candidates (fav authors + genre + similar readers).
  //     If cold_start_popular (no fav authors and no reading history) or short on personalized items,
  //     supplement with unread popular books marked isSupplementPopular=true (never claiming personal taste!).
  const personalizedMap = new Map<string, ApiRecommendationItem>();

  if (hasFavoriteAuthors || hasGenreSignal) {
    // Seed balanced favorite-author works first using balanced fav score if fav-only or multi-author
    for (const item of favoriteAuthorsList) {
      personalizedMap.set(item.book.isbn, {
        ...item,
        sourceBucket: 'personalized',
      });
    }
    for (const item of preferredGenreList) {
      if (!personalizedMap.has(item.book.isbn)) {
        personalizedMap.set(item.book.isbn, {
          ...item,
          sourceBucket: 'personalized',
        });
      }
    }
    for (const item of similarReadersList) {
      if (!personalizedMap.has(item.book.isbn)) {
        personalizedMap.set(item.book.isbn, {
          ...item,
          sourceBucket: 'personalized',
        });
      }
    }
  }

  const personalizedList = Array.from(personalizedMap.values()).sort(
    compareRecommendationItems
  );

  // Ensure sufficient recommendations (at least 24 items) by supplementing with unread popular books
  const TARGET_PERSONALIZED_MIN = 24;
  if (personalizedList.length < TARGET_PERSONALIZED_MIN) {
    const seen = new Set(personalizedList.map((item) => item.book.isbn));
    for (const book of unreadPopularPool) {
      if (seen.has(book.isbn)) continue;
      seen.add(book.isbn);
      const isColdStartOnly = !hasFavoriteAuthors && !hasGenreSignal;
      personalizedList.push(
        scoreBook(book, 'personalized', {
          isSupplementPopular: !isColdStartOnly,
        })
      );
      if (personalizedList.length >= TARGET_PERSONALIZED_MIN) break;
    }
  }

  const favoriteEmptyNotice = hasFavoriteAuthors
    ? favoriteAuthorsList.length === 0
      ? '선택하신 선호 작가의 미열독 소장 도서를 찾지 못했습니다.'
      : null
    : '아직 선호 작가를 선택하지 않으셨습니다. 선호 작가를 선택하면 해당 작가의 작품을 바로 추천해 드려요.';

  const genreEmptyNotice = hasGenreSignal
    ? null
    : uncategorizedReadCount > 0
      ? '기존 독서 이력의 도서가 KDC 미분류로 등록되어 있어 장르 선호를 산출하지 못했습니다.'
      : '아직 대출 및 독서 기록이 없어 선호 분야를 분석할 수 없습니다. 도서를 대출하거나 독서 기록을 남기면 분야별 맞춤 추천이 활성화됩니다.';

  const similarEmptyNotice = hasSimilaritySignal
    ? null
    : !hasEnoughHistoryForSimilarity
      ? '대출 또는 독서 기록이 2권 이상 쌓이면 비슷한 독서 취향의 이용자들이 읽은 도서를 추천해 드립니다.'
      : '현재 독서 이력과 일치하는 유사 독자 그룹의 미열독 도서가 충분하지 않습니다.';

  const emptyReasonNotice =
    !hasFavoriteAuthors && !hasGenreSignal
      ? '선호 작가 선택 및 대출·독서 기록이 아직 없어 전체 도서관 인기 도서(100%) 기준으로 추천을 제공합니다. 선호 작가를 선택하거나 독서 기록을 남겨 나만의 추천을 시작해 보세요.'
      : !hasGenreSignal
        ? '대출 및 독서 기록이 없어 선호 작가(80%)와 전체 인기도(20%) 기준으로 추천을 구성했습니다.'
        : !hasFavoriteAuthors
          ? '선호 작가가 등록되어 있지 않아 독서 이력(장르·유사도)과 전체 인기도 기준으로 가중치를 재정규화하여 추천했습니다.'
          : null;

  const computed: ComputedMemberRecommendations = {
    memberNickname,
    coldStartMode,
    activeWeights,
    profileSummary: {
      favoriteAuthorCount: favoriteAuthors.length,
      favoriteAuthorNames: favoriteAuthors.map((a) => a.canonicalAuthorName),
      loanCount: rawLoanCount,
      readingLogCount: rawReadingLogCount,
      uniqueReadCount: readIsbnSet.size,
      uncategorizedReadCount,
      topGenres: sortedUserGenres.slice(0, 3).map((g) => ({
        kdcCode: g.kdcCode,
        kdcName: g.kdcName,
        count: g.count,
        share: g.share,
      })),
      similarReaderCount,
      hasSufficientReadingHistory: hasEnoughHistoryForSimilarity,
      needsOnboardingHint: !hasFavoriteAuthors && !hasGenreSignal,
      emptyReasonNotice,
    },
    personalizedList: personalizedList.slice(0, 48),
    favoriteAuthorsList,
    preferredGenreList: preferredGenreList.slice(0, 48),
    similarReadersList: similarReadersList.slice(0, 48),
    popularList,
    favoriteEmptyNotice,
    genreEmptyNotice,
    similarEmptyNotice,
  };

  setMemberCached(memberId, computed, startEpoch);
  return computed;
}

export async function getMemberRecommendations(params: {
  memberId: number;
  memberNickname: string;
  section?: string;
  page?: number;
  limit?: number;
}): Promise<ApiMemberRecommendationsResponse> {
  const rawSection = params.section?.trim() || 'all';
  if (
    !(ALLOWED_RECOMMENDATION_SECTIONS as readonly string[]).includes(rawSection)
  ) {
    throw new RecommendationInputError(
      400,
      'INVALID_RECOMMENDATION_SECTION',
      '허용되지 않는 추천 섹션 파라미터입니다.'
    );
  }
  const requestedSection = rawSection as RequestedRecommendationSection;
  const page = clampPositiveInt(params.page, 1, 1, 100);
  const limit = clampPositiveInt(
    params.limit,
    requestedSection === 'all' ? 6 : 12,
    1,
    24
  );

  const computed = await computeMemberRecommendations(
    params.memberId,
    params.memberNickname
  );

  const favTitlePrefix =
    computed.profileSummary.favoriteAuthorNames.length > 0
      ? `${computed.profileSummary.favoriteAuthorNames.slice(0, 2).join(' · ')} 등 선호 작가의 작품`
      : '선호 작가의 작품';

  const topGenreSubtitle =
    computed.profileSummary.topGenres.length > 0
      ? `주요 관심 분야: ${computed.profileSummary.topGenres
          .map((g) => `${g.kdcName}(${Math.round(g.share * 100)}%)`)
          .join(' · ')}`
      : '대출 및 독서 기록 기반 선호 분야 추천';

  const makeSection = (
    key: RecommendationSectionKey,
    title: string,
    subtitle: string,
    list: ApiRecommendationItem[],
    emptyNotice: string | null,
    available: boolean
  ): ApiRecommendationSectionPayload => {
    const targetPage =
      requestedSection === 'all' || requestedSection === key ? page : 1;
    const paged = paginateItems(list, targetPage, limit);
    return {
      key,
      title,
      subtitle,
      available,
      emptyNotice,
      ...paged,
    };
  };

  const personalizedSection = makeSection(
    'personalized',
    `${computed.memberNickname}님을 위한 종합 맞춤 추천`,
    `활성 가중치: 선호 작가 ${Math.round(computed.activeWeights.favoriteAuthor * 100)}% · 선호 장르 ${Math.round(computed.activeWeights.genre * 100)}% · 독서 유사도 ${Math.round(computed.activeWeights.readingSimilarity * 100)}% · 인기도 ${Math.round(computed.activeWeights.popularity * 100)}%`,
    computed.personalizedList,
    null,
    computed.personalizedList.length > 0
  );

  const favoriteAuthorsSection = makeSection(
    'favorite-authors',
    favTitlePrefix,
    '작가 전거제어(verified) 기반으로 동일 작가의 이명·표기 변형 저작을 통합하고 이미 읽은 도서는 제외했습니다.',
    computed.favoriteAuthorsList,
    computed.favoriteEmptyNotice,
    computed.favoriteAuthorsList.length > 0
  );

  const preferredGenreSection = makeSection(
    'preferred-genre',
    '자주 읽은 분야의 추천 도서',
    topGenreSubtitle,
    computed.preferredGenreList,
    computed.genreEmptyNotice,
    computed.preferredGenreList.length > 0
  );

  const similarReadersSection = makeSection(
    'similar-readers',
    '비슷한 독서 취향의 이용자들이 읽은 도서',
    `${VIRTUAL_COHORT_NOTE}`,
    computed.similarReadersList,
    computed.similarEmptyNotice,
    computed.similarReadersList.length > 0
  );

  const popularSection = makeSection(
    'popular',
    '아직 읽지 않은 도서관 인기 도서',
    '원본 장서 누적 대출 통계(book_popularity.total_loans) 상위 도서 중 미열독 도서만 선별했습니다.',
    computed.popularList,
    computed.popularList.length === 0 ? '추천할 인기 도서가 없습니다.' : null,
    computed.popularList.length > 0
  );

  let topMeta = {
    total: personalizedSection.total,
    page: personalizedSection.page,
    limit: personalizedSection.limit,
    totalPages: personalizedSection.totalPages,
  };
  if (requestedSection === 'favorite-authors') topMeta = favoriteAuthorsSection;
  else if (requestedSection === 'preferred-genre') topMeta = preferredGenreSection;
  else if (requestedSection === 'similar-readers') topMeta = similarReadersSection;
  else if (requestedSection === 'popular') topMeta = popularSection;

  return {
    memberNickname: computed.memberNickname,
    coldStartMode: computed.coldStartMode,
    activeWeights: computed.activeWeights,
    baseWeights: { ...BASE_RECOMMENDATION_WEIGHTS },
    weightsNote: WEIGHTS_DESIGN_NOTE,
    profileSummary: computed.profileSummary,
    sections: {
      personalized: personalizedSection,
      favoriteAuthors: favoriteAuthorsSection,
      preferredGenre: preferredGenreSection,
      similarReaders: similarReadersSection,
      popular: popularSection,
    },
    requestedSection,
    page: topMeta.page,
    limit: topMeta.limit,
    total: topMeta.total,
    totalPages: topMeta.totalPages,
  };
}
