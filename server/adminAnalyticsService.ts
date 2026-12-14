import type { RowDataPacket } from 'mysql2/promise';
import { getDbPool } from './db.ts';
import {
  type BookJoinedRow,
  KDC_UI_META,
  clampPositiveInt,
  hydrateBooksWithAuthors,
  mapDbKdcToUiCode,
  normalizeIsbnInput,
  normalizeKdcToDbCode,
} from './libraryQueries.ts';
import type {
  AdminAgeGroupActivityRow,
  AdminBookDemandItem,
  AdminBookDemandResponse,
  AdminBookDemandSort,
  AdminBookDemandView,
  AdminCommunityActivityResponse,
  AdminCommunityRow,
  AdminDataQualityResponse,
  AdminFavoriteAuthorRankRow,
  AdminKdcDemandResponse,
  AdminKdcDemandRow,
  AdminOverviewResponse,
  AdminResponseMeta,
  AdminUserActivityResponse,
  AuthorIdentityStatus,
  CommunityType,
  UiKdcCode,
} from './libraryTypes.ts';
import { getKstTodayString } from './readingLogsService.ts';
import {
  WRAPPED_MIN_YEAR,
  WrappedServiceError,
  buildWrappedPeriodBounds,
  validateWrappedYearParam,
} from './wrappedService.ts';

export class AdminAnalyticsError extends Error {
  httpStatus: number;
  code: string;
  category: string;

  constructor(httpStatus: number, code: string, message: string, category = '입력값 오류') {
    super(message);
    this.name = 'AdminAnalyticsError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.category = category;
  }
}

const OVERVIEW_CACHE_TTL_MS = 5 * 60 * 1000;
const KDC_DEMAND_CACHE_TTL_MS = 5 * 60 * 1000;
const DATA_QUALITY_CACHE_TTL_MS = 5 * 60 * 1000;
const USER_ACTIVITY_CACHE_TTL_MS = 2 * 60 * 1000;
const COMMUNITY_ACTIVITY_CACHE_TTL_MS = 2 * 60 * 1000;
const BOOK_DEMAND_CACHE_TTL_MS = 60 * 1000;

interface AdminCacheEntry<T> {
  payload: T;
  generatedAt: string;
  expiresAtMs: number;
  ttlSeconds: number;
}

const adminCache = new Map<string, AdminCacheEntry<unknown>>();

function withCache<T extends { meta: AdminResponseMeta }>(
  key: string,
  ttlMs: number,
  refresh: boolean,
  builder: () => Promise<T>
): Promise<T> {
  if (!refresh) {
    const hit = adminCache.get(key);
    if (hit && Date.now() < hit.expiresAtMs) {
      const cachedPayload = hit.payload as T;
      return Promise.resolve({
        ...cachedPayload,
        meta: {
          ...cachedPayload.meta,
          cached: true,
        },
      });
    }
  }

  return builder().then((fresh) => {
    const nowMs = Date.now();
    const ttlSeconds = Math.max(1, Math.round(ttlMs / 1000));
    const generatedAt = new Date(nowMs).toISOString();
    const cacheExpiresAt = new Date(nowMs + ttlMs).toISOString();
    const withMeta: T = {
      ...fresh,
      meta: {
        ...fresh.meta,
        generatedAt,
        cached: false,
        cacheTtlSeconds: ttlSeconds,
        cacheExpiresAt,
      },
    };
    adminCache.set(key, {
      payload: withMeta,
      generatedAt,
      expiresAtMs: nowMs + ttlMs,
      ttlSeconds,
    });
    return withMeta;
  });
}

export function roundTo(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

function classifyCommunityType(
  authorId: number | null | undefined,
  kdcCode: string | null | undefined
): CommunityType {
  const hasAuthor = authorId !== null && authorId !== undefined && Number(authorId) > 0;
  const hasKdc = typeof kdcCode === 'string' && kdcCode.trim().length > 0;
  if (hasAuthor && !hasKdc) return 'author';
  if (!hasAuthor && hasKdc) return 'kdc';
  if (hasAuthor && hasKdc) return 'mixed';
  return 'general';
}

const COMMUNITY_TYPE_LABELS: Record<CommunityType, string> = {
  author: '작가 모임',
  kdc: '주제·분야 모임',
  mixed: '복합(작가+분야)',
  general: '자유 독서 모임',
};

const AUTHOR_COLORS = [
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

export interface RawKdcAggregateBucket {
  kdcCode: UiKdcCode | '미분류';
  dbCode: string | null;
  kdcName: string;
  color: string;
  titleCount: number;
  copyCount: number;
  totalLoans: number;
  unusedTitleCount: number;
}

export function computeKdcDemandMetrics(
  buckets: RawKdcAggregateBucket[]
): {
  categories: AdminKdcDemandRow[];
  uncategorizedRow: AdminKdcDemandRow;
  totals: AdminKdcDemandResponse['totals'];
} {
  let totalTitles = 0;
  let categorizedTitles = 0;
  let uncategorizedTitles = 0;
  let totalCopies = 0;
  let totalLoans = 0;
  let totalUnusedTitles = 0;

  for (const b of buckets) {
    const titles = Math.max(0, Number(b.titleCount) || 0);
    const copies = Math.max(0, Number(b.copyCount) || 0);
    const loans = Math.max(0, Number(b.totalLoans) || 0);
    const unused = Math.max(0, Number(b.unusedTitleCount) || 0);
    totalTitles += titles;
    totalCopies += copies;
    totalLoans += loans;
    totalUnusedTitles += unused;
    if (b.kdcCode === '미분류' || b.dbCode === null) {
      uncategorizedTitles += titles;
    } else {
      categorizedTitles += titles;
    }
  }

  const overallLoansPerCopy = totalCopies > 0 ? roundTo(totalLoans / totalCopies, 2) : null;
  const overallLoansPerTitle = totalTitles > 0 ? roundTo(totalLoans / totalTitles, 2) : null;
  const rawOverallLoansPerCopy = totalCopies > 0 ? totalLoans / totalCopies : 0;

  const mapRow = (b: RawKdcAggregateBucket): AdminKdcDemandRow => {
    const titleCount = Math.max(0, Number(b.titleCount) || 0);
    const copyCount = Math.max(0, Number(b.copyCount) || 0);
    const loans = Math.max(0, Number(b.totalLoans) || 0);
    const unusedTitleCount = Math.max(0, Number(b.unusedTitleCount) || 0);

    const unusedTitleRatePct =
      titleCount > 0 ? roundTo((unusedTitleCount / titleCount) * 100, 1) : 0;
    const titleSharePct =
      totalTitles > 0 ? roundTo((titleCount / totalTitles) * 100, 2) : 0;
    const copySharePct =
      totalCopies > 0 ? roundTo((copyCount / totalCopies) * 100, 2) : 0;
    const loanSharePct =
      totalLoans > 0 ? roundTo((loans / totalLoans) * 100, 2) : 0;
    const loansPerCopy = copyCount > 0 ? roundTo(loans / copyCount, 2) : null;
    const loansPerTitle = titleCount > 0 ? roundTo(loans / titleCount, 2) : null;
    const demandGapPctP = roundTo(loanSharePct - copySharePct, 2);

    let relativeDemandIndex: number | null = null;
    if (copyCount > 0 && rawOverallLoansPerCopy > 0) {
      relativeDemandIndex = roundTo((loans / copyCount) / rawOverallLoansPerCopy, 2);
    }

    let demandBand: AdminKdcDemandRow['demandBand'] = 'unknown';
    let demandNote = '권수 또는 전체 대출 기준 부족으로 지수를 산출할 수 없습니다.';
    if (relativeDemandIndex !== null) {
      if (relativeDemandIndex >= 1.2) {
        demandBand = 'high';
        demandNote = '상대 수요지수 1.20 이상 — 대출 집중 분야(확충 검토 후보, 참고 지표)';
      } else if (relativeDemandIndex <= 0.8) {
        demandBand = 'low';
        demandNote = '상대 수요지수 0.80 이하 — 보유 권수 대비 회전율 여유 분야';
      } else {
        demandBand = 'balanced';
        demandNote = '보유 권수 비중과 대출 비중이 대체로 균형';
      }
    }

    return {
      kdcCode: b.kdcCode,
      dbCode: b.dbCode,
      kdcName: b.kdcName,
      color: b.color,
      titleCount,
      copyCount,
      totalLoans: loans,
      unusedTitleCount,
      unusedTitleRatePct,
      titleSharePct,
      copySharePct,
      loanSharePct,
      loansPerCopy,
      loansPerTitle,
      demandGapPctP,
      relativeDemandIndex,
      demandBand,
      demandNote,
    };
  };

  const categories = buckets
    .filter((b) => b.kdcCode !== '미분류' && b.dbCode !== null)
    .sort((a, b) => (a.dbCode ?? '').localeCompare(b.dbCode ?? ''))
    .map(mapRow);

  const uncatBucket = buckets.find((b) => b.kdcCode === '미분류' || b.dbCode === null) ?? {
    kdcCode: '미분류' as const,
    dbCode: null,
    kdcName: '미분류',
    color: '#94A3B8',
    titleCount: 0,
    copyCount: 0,
    totalLoans: 0,
    unusedTitleCount: 0,
  };

  return {
    categories,
    uncategorizedRow: mapRow(uncatBucket),
    totals: {
      totalTitles,
      categorizedTitles,
      uncategorizedTitles,
      totalCopies,
      totalLoans,
      overallLoansPerCopy,
      overallLoansPerTitle,
      totalUnusedTitles,
      overallUnusedRatePct:
        totalTitles > 0 ? roundTo((totalUnusedTitles / totalTitles) * 100, 1) : 0,
    },
  };
}

interface RawKdcAggRow extends RowDataPacket {
  kdc_code: string | null;
  kdc_name: string | null;
  title_count: number;
  copy_count: number;
  total_loans: number;
  unused_title_count: number;
}

interface KdcMainRow extends RowDataPacket {
  kdc_code: string;
  kdc_name: string;
}

async function queryKdcDemandComputed(): Promise<{
  categories: AdminKdcDemandRow[];
  uncategorizedRow: AdminKdcDemandRow;
  totals: AdminKdcDemandResponse['totals'];
}> {
  const pool = getDbPool();
  const [kdcMainRows] = await pool.query<KdcMainRow[]>(
    `SELECT kdc_code, kdc_name FROM kdc_main ORDER BY kdc_code ASC`
  );
  const [aggRows] = await pool.query<RawKdcAggRow[]>(
    `SELECT km.kdc_code AS kdc_code,
            km.kdc_name AS kdc_name,
            COUNT(*) AS title_count,
            COALESCE(SUM(bp.copy_count), 0) AS copy_count,
            COALESCE(SUM(bp.total_loans), 0) AS total_loans,
            SUM(CASE WHEN COALESCE(bp.total_loans, 0) = 0 THEN 1 ELSE 0 END) AS unused_title_count
     FROM books b
     LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
     LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
     GROUP BY km.kdc_code, km.kdc_name`
  );

  const aggByCode = new Map<string, RawKdcAggRow>();
  let uncatTitles = 0;
  let uncatCopies = 0;
  let uncatLoans = 0;
  let uncatUnused = 0;

  for (const row of aggRows) {
    const code = row.kdc_code ? row.kdc_code.trim() : null;
    if (code && KDC_UI_META[code]) {
      aggByCode.set(code, row);
    } else {
      uncatTitles += Number(row.title_count ?? 0);
      uncatCopies += Number(row.copy_count ?? 0);
      uncatLoans += Number(row.total_loans ?? 0);
      uncatUnused += Number(row.unused_title_count ?? 0);
    }
  }

  const buckets: RawKdcAggregateBucket[] = [];
  const seenCodes = new Set<string>();
  for (const km of kdcMainRows) {
    const dbCode = km.kdc_code.trim();
    const meta = KDC_UI_META[dbCode];
    if (!meta) continue;
    seenCodes.add(dbCode);
    const hit = aggByCode.get(dbCode);
    buckets.push({
      kdcCode: meta.uiCode,
      dbCode,
      kdcName: km.kdc_name.trim() || meta.defaultName,
      color: meta.color,
      titleCount: Number(hit?.title_count ?? 0),
      copyCount: Number(hit?.copy_count ?? 0),
      totalLoans: Number(hit?.total_loans ?? 0),
      unusedTitleCount: Number(hit?.unused_title_count ?? 0),
    });
  }

  for (const [dbCode, meta] of Object.entries(KDC_UI_META)) {
    if (seenCodes.has(dbCode)) continue;
    const hit = aggByCode.get(dbCode);
    buckets.push({
      kdcCode: meta.uiCode,
      dbCode,
      kdcName: hit?.kdc_name?.trim() || meta.defaultName,
      color: meta.color,
      titleCount: Number(hit?.title_count ?? 0),
      copyCount: Number(hit?.copy_count ?? 0),
      totalLoans: Number(hit?.total_loans ?? 0),
      unusedTitleCount: Number(hit?.unused_title_count ?? 0),
    });
  }

  buckets.push({
    kdcCode: '미분류',
    dbCode: null,
    kdcName: '미분류',
    color: '#94A3B8',
    titleCount: uncatTitles,
    copyCount: uncatCopies,
    totalLoans: uncatLoans,
    unusedTitleCount: uncatUnused,
  });

  return computeKdcDemandMetrics(buckets);
}

// ============================================================
// 1. GET /api/admin/overview
// ============================================================

export async function getAdminOverview(options?: {
  refresh?: boolean;
}): Promise<AdminOverviewResponse> {
  return withCache(
    'admin:overview:v1',
    OVERVIEW_CACHE_TTL_MS,
    Boolean(options?.refresh),
    async () => {
      const pool = getDbPool();
      const kstToday = getKstTodayString();
      const currentYear = Number(kstToday.slice(0, 4));
      const bounds = buildWrappedPeriodBounds(currentYear, kstToday);

      const [
        [catalogRows],
        [memberCountRows],
        [activityCountRows],
        [monthlyLoanRows],
        [monthlyManualRows],
        [monthlyDistinctRows],
        kdcComputed,
        [topCommunityRows],
      ] = await Promise.all([
        pool.query<
          (RowDataPacket & {
            total_books: number;
            books_with_popularity: number;
            total_copies: number;
            total_catalog_loans: number;
            raw_authors: number;
            canonical_author_cache: number;
          })[]
        >(
          `SELECT
             (SELECT COUNT(*) FROM books) AS total_books,
             (SELECT COUNT(*) FROM book_popularity) AS books_with_popularity,
             (SELECT COALESCE(SUM(copy_count), 0) FROM book_popularity) AS total_copies,
             (SELECT COALESCE(SUM(total_loans), 0) FROM book_popularity) AS total_catalog_loans,
             (SELECT COUNT(*) FROM authors) AS raw_authors,
             (SELECT COUNT(*) FROM author_statistics_cache) AS canonical_author_cache`
        ),
        pool.query<
          (RowDataPacket & {
            total_members: number;
            virtual_members: number;
            auth_accounts: number;
            active_auth_accounts: number;
            disabled_auth_accounts: number;
            non_admin_auth_accounts: number;
            admin_members: number;
            active_admin_members: number;
          })[]
        >(
          `SELECT
             COUNT(*) AS total_members,
             SUM(CASE WHEN ma.member_id IS NULL THEN 1 ELSE 0 END) AS virtual_members,
             SUM(CASE WHEN ma.member_id IS NOT NULL THEN 1 ELSE 0 END) AS auth_accounts,
             SUM(CASE WHEN ma.account_status = 'active' THEN 1 ELSE 0 END) AS active_auth_accounts,
             SUM(CASE WHEN ma.member_id IS NOT NULL AND ma.account_status <> 'active' THEN 1 ELSE 0 END) AS disabled_auth_accounts,
             SUM(CASE WHEN ma.member_id IS NOT NULL AND am.member_id IS NULL THEN 1 ELSE 0 END) AS non_admin_auth_accounts,
             SUM(CASE WHEN am.member_id IS NOT NULL THEN 1 ELSE 0 END) AS admin_members,
             SUM(CASE WHEN am.admin_role = 'admin' AND ma.account_status = 'active' THEN 1 ELSE 0 END) AS active_admin_members
           FROM members m
           LEFT JOIN member_accounts ma ON ma.member_id = m.member_id
           LEFT JOIN admin_members am ON am.member_id = m.member_id`
        ),
        pool.query<
          (RowDataPacket & {
            total_loans: number;
            active_loans: number;
            total_reading_logs: number;
            total_favorite_authors: number;
            total_libraries: number;
            public_libraries: number;
            total_library_books: number;
            total_library_saves: number;
            total_communities: number;
            total_community_memberships: number;
            total_posts: number;
            total_comments: number;
            total_post_likes: number;
          })[]
        >(
          `SELECT
             (SELECT COUNT(*) FROM loans) AS total_loans,
             (SELECT COUNT(*) FROM loans WHERE return_date IS NULL) AS active_loans,
             (SELECT COUNT(*) FROM reading_logs) AS total_reading_logs,
             (SELECT COUNT(*) FROM favorite_authors) AS total_favorite_authors,
             (SELECT COUNT(*) FROM libraries) AS total_libraries,
             (SELECT COUNT(*) FROM libraries WHERE is_public = 1) AS public_libraries,
             (SELECT COUNT(*) FROM library_books) AS total_library_books,
             (SELECT COUNT(*) FROM library_saves) AS total_library_saves,
             (SELECT COUNT(*) FROM communities) AS total_communities,
             (SELECT COUNT(*) FROM community_members) AS total_community_memberships,
             (SELECT COUNT(*) FROM posts) AS total_posts,
             (SELECT COUNT(*) FROM comments) AS total_comments,
             (SELECT COUNT(*) FROM post_likes) AS total_post_likes`
        ),
        pool.query<(RowDataPacket & { m: number; cnt: number })[]>(
          `SELECT MONTH(loan_date) AS m, COUNT(*) AS cnt
           FROM loans
           WHERE loan_date >= ? AND loan_date <= ?
           GROUP BY MONTH(loan_date)`,
          [bounds.periodStart, bounds.periodEnd]
        ),
        pool.query<(RowDataPacket & { m: number; cnt: number })[]>(
          `SELECT MONTH(reading_date) AS m, COUNT(*) AS cnt
           FROM reading_logs
           WHERE reading_date >= ? AND reading_date <= ?
           GROUP BY MONTH(reading_date)`,
          [bounds.periodStart, bounds.periodEnd]
        ),
        pool.query<(RowDataPacket & { m: number; cnt: number })[]>(
          `SELECT m, COUNT(DISTINCT isbn13) AS cnt
           FROM (
             SELECT MONTH(loan_date) AS m, isbn13
             FROM loans
             WHERE loan_date >= ? AND loan_date <= ?
             UNION ALL
             SELECT MONTH(reading_date) AS m, isbn13
             FROM reading_logs
             WHERE reading_date >= ? AND reading_date <= ?
           ) u
           GROUP BY m`,
          [bounds.periodStart, bounds.periodEnd, bounds.periodStart, bounds.periodEnd]
        ),
        queryKdcDemandComputed(),
        pool.query<
          (RowDataPacket & {
            community_id_str: string;
            community_name: string;
            author_id: number | null;
            kdc_code: string | null;
            member_cnt: number;
            post_cnt: number;
            comment_cnt: number;
            like_cnt: number;
          })[]
        >(
          `SELECT CAST(c.community_id AS CHAR) AS community_id_str,
                  c.community_name,
                  c.author_id,
                  c.kdc_code,
                  COALESCE(cm_agg.member_cnt, 0) AS member_cnt,
                  COALESCE(p_agg.post_cnt, 0) AS post_cnt,
                  COALESCE(c_agg.comment_cnt, 0) AS comment_cnt,
                  COALESCE(l_agg.like_cnt, 0) AS like_cnt
           FROM communities c
           LEFT JOIN (
             SELECT community_id, COUNT(*) AS member_cnt
             FROM community_members
             GROUP BY community_id
           ) cm_agg ON cm_agg.community_id = c.community_id
           LEFT JOIN (
             SELECT community_id, COUNT(*) AS post_cnt
             FROM posts
             GROUP BY community_id
           ) p_agg ON p_agg.community_id = c.community_id
           LEFT JOIN (
             SELECT p.community_id, COUNT(*) AS comment_cnt
             FROM comments cm
             INNER JOIN posts p ON p.post_id = cm.post_id
             GROUP BY p.community_id
           ) c_agg ON c_agg.community_id = c.community_id
           LEFT JOIN (
             SELECT p.community_id, COUNT(*) AS like_cnt
             FROM post_likes pl
             INNER JOIN posts p ON p.post_id = pl.post_id
             GROUP BY p.community_id
           ) l_agg ON l_agg.community_id = c.community_id
           ORDER BY (COALESCE(p_agg.post_cnt, 0) + COALESCE(c_agg.comment_cnt, 0) + COALESCE(l_agg.like_cnt, 0)) DESC,
                    COALESCE(cm_agg.member_cnt, 0) DESC,
                    c.community_id ASC
           LIMIT 5`
        ),
      ]);

      const catRow = catalogRows[0];
      const memRow = memberCountRows[0];
      const actRow = activityCountRows[0];

      const totalCopies = Number(catRow?.total_copies ?? 0);
      const totalCatalogLoans = Number(catRow?.total_catalog_loans ?? 0);

      const loanMap = new Map<number, number>();
      for (const r of monthlyLoanRows) loanMap.set(Number(r.m), Number(r.cnt));
      const manualMap = new Map<number, number>();
      for (const r of monthlyManualRows) manualMap.set(Number(r.m), Number(r.cnt));
      const distinctMap = new Map<number, number>();
      for (const r of monthlyDistinctRows) distinctMap.set(Number(r.m), Number(r.cnt));

      const monthlyActivityTrend = Array.from({ length: 12 }, (_, idx) => {
        const month = idx + 1;
        return {
          month,
          label: `${month}월`,
          loanCount: loanMap.get(month) ?? 0,
          manualLogCount: manualMap.get(month) ?? 0,
          distinctBooks: distinctMap.get(month) ?? 0,
        };
      });

      const rankedByDemand = kdcComputed.categories
        .filter((c) => c.relativeDemandIndex !== null)
        .slice()
        .sort((a, b) => (b.relativeDemandIndex ?? 0) - (a.relativeDemandIndex ?? 0));

      const totalMembers = Number(memRow?.total_members ?? 0);
      const virtualMembersCount = Number(memRow?.virtual_members ?? 0);
      const authenticatedAccountsCount = Number(memRow?.auth_accounts ?? 0);
      const nonAdminAuthAccountsCount = Number(memRow?.non_admin_auth_accounts ?? 0);
      const adminMembersCount = Number(memRow?.admin_members ?? 0);

      return {
        meta: {
          generatedAt: '',
          cached: false,
          cacheTtlSeconds: 300,
          cacheExpiresAt: '',
          sourceNotes: [
            '영역 A(원본 카탈로그·누적 대출): books, book_popularity, authors, author_statistics_cache 기준 누적 수치이며 특정 연도 실적이 아닙니다.',
            '영역 B(이용자·커뮤니티 활동): members, loans, reading_logs, libraries, communities, posts, comments, post_likes 실시간 DB 집계입니다.',
          ],
        },
        period: {
          year: bounds.year,
          kstToday: bounds.kstToday,
          periodStart: bounds.periodStart,
          periodEnd: bounds.periodEnd,
        },
        catalog: {
          totalBooks: Number(catRow?.total_books ?? 0),
          booksWithPopularityCount: Number(catRow?.books_with_popularity ?? 0),
          totalCopies,
          totalCatalogLoans,
          overallLoansPerCopy:
            totalCopies > 0 ? roundTo(totalCatalogLoans / totalCopies, 2) : null,
          rawAuthorRecordsCount: Number(catRow?.raw_authors ?? 0),
          canonicalAuthorCacheCount: Number(catRow?.canonical_author_cache ?? 0),
        },
        members: {
          totalMembers,
          virtualMembersCount,
          authenticatedAccountsCount,
          activeAuthAccountsCount: Number(memRow?.active_auth_accounts ?? 0),
          disabledAuthAccountsCount: Number(memRow?.disabled_auth_accounts ?? 0),
          nonAdminAuthAccountsCount,
          adminMembersCount,
          activeAdminMembersCount: Number(memRow?.active_admin_members ?? 0),
          overlapExplanation: `전체 회원(${totalMembers}명) = 가상 이용자(${virtualMembersCount}명) + 일반 인증 회원(${nonAdminAuthAccountsCount}명) + 관리자 계정(${adminMembersCount}명). 관리자 계정은 member_accounts(${authenticatedAccountsCount}명)에 포함되며 중복 합산하지 않습니다.`,
        },
        activity: {
          totalLoans: Number(actRow?.total_loans ?? 0),
          activeLoansCount: Number(actRow?.active_loans ?? 0),
          totalReadingLogs: Number(actRow?.total_reading_logs ?? 0),
          totalFavoriteAuthors: Number(actRow?.total_favorite_authors ?? 0),
          totalLibraries: Number(actRow?.total_libraries ?? 0),
          publicLibrariesCount: Number(actRow?.public_libraries ?? 0),
          totalLibraryBooks: Number(actRow?.total_library_books ?? 0),
          totalLibrarySaves: Number(actRow?.total_library_saves ?? 0),
          totalCommunities: Number(actRow?.total_communities ?? 0),
          totalCommunityMemberships: Number(actRow?.total_community_memberships ?? 0),
          totalPosts: Number(actRow?.total_posts ?? 0),
          totalComments: Number(actRow?.total_comments ?? 0),
          totalPostLikes: Number(actRow?.total_post_likes ?? 0),
        },
        monthlyActivityTrend,
        kdcSummary: kdcComputed.categories,
        topDemandHighlights: {
          highestDemandIndex: rankedByDemand.slice(0, 3),
          lowestDemandIndex: rankedByDemand.slice(-3).reverse(),
        },
        topCommunities: topCommunityRows.map((c) => {
          const postCount = Number(c.post_cnt ?? 0);
          const commentCount = Number(c.comment_cnt ?? 0);
          const likeCount = Number(c.like_cnt ?? 0);
          return {
            communityId: String(c.community_id_str),
            communityName: c.community_name,
            communityType: classifyCommunityType(c.author_id, c.kdc_code),
            memberCount: Number(c.member_cnt ?? 0),
            postCount,
            commentCount,
            likeCount,
            totalEngagement: postCount + commentCount + likeCount,
          };
        }),
      };
    }
  );
}

// ============================================================
// 2. GET /api/admin/kdc-demand
// ============================================================

export async function getAdminKdcDemand(options?: {
  refresh?: boolean;
}): Promise<AdminKdcDemandResponse> {
  return withCache(
    'admin:kdc-demand:v1',
    KDC_DEMAND_CACHE_TTL_MS,
    Boolean(options?.refresh),
    async () => {
      const computed = await queryKdcDemandComputed();
      return {
        meta: {
          generatedAt: '',
          cached: false,
          cacheTtlSeconds: 300,
          cacheExpiresAt: '',
          sourceNotes: [
            '원본 카탈로그(books, book_popularity, kdc_main) 기준 누적 보유 권수(copy_count) 및 누적 대출건수(total_loans) 집계입니다.',
            '미분류 도서(kdc_code IS NULL 또는 kdc_main 미매칭)는 별도 항목으로 분리하여 합계 100% 정합성을 유지했습니다.',
          ],
        },
        totals: computed.totals,
        categories: computed.categories,
        uncategorizedRow: computed.uncategorizedRow,
        disclaimer:
          '상대 수요지수[(분야 누적대출÷분야 보유권수) ÷ (전체 누적대출÷전체 보유권수)] 및 수요 갭(대출비중-권수비중 %p)은 원본 공공데이터 누적치 기반 참고 지표이며, 현재 도서관의 복본 부족이나 폐기 대상을 직접 증명하지 않습니다.',
      };
    }
  );
}

// ============================================================
// 3. GET /api/admin/book-demand
// ============================================================

export interface ParsedBookDemandQuery {
  view: AdminBookDemandView;
  sort: AdminBookDemandSort;
  kdc: string; // 'all' | 'uncategorized' | '0'..'9'
  q: string;
  page: number;
  limit: number;
  maxCopies: number;
  minLoans: number;
  minLoansPerCopy: number;
}

const VALID_VIEWS: readonly AdminBookDemandView[] = [
  'top_loans',
  'high_loans_per_copy',
  'acquisition_candidates',
  'zero_loans',
];

const VALID_SORTS: readonly AdminBookDemandSort[] = [
  'loans_desc',
  'loans_per_copy_desc',
  'copies_asc',
  'copies_desc',
  'pub_year_desc',
  'title_asc',
];

const DEFAULT_SORT_BY_VIEW: Record<AdminBookDemandView, AdminBookDemandSort> = {
  top_loans: 'loans_desc',
  high_loans_per_copy: 'loans_per_copy_desc',
  acquisition_candidates: 'loans_per_copy_desc',
  zero_loans: 'copies_desc',
};

export function parseBookDemandQuery(raw: {
  view?: unknown;
  sort?: unknown;
  kdc?: unknown;
  q?: unknown;
  page?: unknown;
  limit?: unknown;
  maxCopies?: unknown;
  minLoans?: unknown;
  minLoansPerCopy?: unknown;
}): ParsedBookDemandQuery {
  let view: AdminBookDemandView = 'top_loans';
  if (raw.view !== undefined && raw.view !== null && String(raw.view).trim() !== '') {
    const v = String(raw.view).trim() as AdminBookDemandView;
    if (!VALID_VIEWS.includes(v)) {
      throw new AdminAnalyticsError(
        400,
        'INVALID_DEMAND_VIEW',
        '유효하지 않은 도서 수요 분석 보기(view) 유형입니다.'
      );
    }
    view = v;
  }

  let sort: AdminBookDemandSort = DEFAULT_SORT_BY_VIEW[view];
  if (raw.sort !== undefined && raw.sort !== null && String(raw.sort).trim() !== '') {
    const s = String(raw.sort).trim() as AdminBookDemandSort;
    if (!VALID_SORTS.includes(s)) {
      throw new AdminAnalyticsError(
        400,
        'INVALID_DEMAND_SORT',
        '유효하지 않은 정렬 기준(sort)입니다.'
      );
    }
    sort = s;
  }

  let kdc = 'all';
  if (raw.kdc !== undefined && raw.kdc !== null && String(raw.kdc).trim() !== '') {
    const rawKdc = String(raw.kdc).trim();
    if (rawKdc.toLowerCase() === 'all') {
      kdc = 'all';
    } else if (rawKdc.toLowerCase() === 'uncategorized') {
      kdc = 'uncategorized';
    } else {
      const dbKdc = normalizeKdcToDbCode(rawKdc);
      if (!dbKdc) {
        throw new AdminAnalyticsError(
          400,
          'INVALID_KDC_FILTER',
          '유효하지 않은 KDC 분류 필터입니다.'
        );
      }
      kdc = dbKdc;
    }
  }

  const qRaw = typeof raw.q === 'string' ? raw.q.trim() : '';
  if (qRaw.length > 80) {
    throw new AdminAnalyticsError(
      400,
      'SEARCH_QUERY_TOO_LONG',
      '검색어는 80자 이하로 입력해 주세요.'
    );
  }

  const page = clampPositiveInt(raw.page, 1, 1, 50000);
  const limit = clampPositiveInt(raw.limit, 20, 1, 40);
  const maxCopies = clampPositiveInt(raw.maxCopies, 3, 1, 50);
  const minLoans = clampPositiveInt(raw.minLoans, 30, 1, 10000);
  const minLoansPerCopy = clampPositiveInt(raw.minLoansPerCopy, 15, 1, 5000);

  return {
    view,
    sort,
    kdc,
    q: qRaw,
    page,
    limit,
    maxCopies,
    minLoans,
    minLoansPerCopy,
  };
}

const BOOK_DEMAND_SORT_SQL: Record<AdminBookDemandSort, string> = {
  loans_desc: 'COALESCE(bp.total_loans, 0) DESC, b.isbn13 ASC',
  loans_per_copy_desc:
    'CASE WHEN COALESCE(bp.copy_count, 0) > 0 THEN COALESCE(bp.total_loans, 0) / bp.copy_count ELSE -1 END DESC, COALESCE(bp.total_loans, 0) DESC, b.isbn13 ASC',
  copies_asc:
    '(bp.copy_count IS NULL) ASC, bp.copy_count ASC, COALESCE(bp.total_loans, 0) DESC, b.isbn13 ASC',
  copies_desc:
    'COALESCE(bp.copy_count, 0) DESC, COALESCE(bp.total_loans, 0) DESC, b.isbn13 ASC',
  pub_year_desc:
    '(b.pub_year IS NULL) ASC, b.pub_year DESC, COALESCE(bp.total_loans, 0) DESC, b.isbn13 ASC',
  title_asc: 'b.title ASC, b.isbn13 ASC',
};

export async function getAdminBookDemand(rawParams: {
  view?: unknown;
  sort?: unknown;
  kdc?: unknown;
  q?: unknown;
  page?: unknown;
  limit?: unknown;
  maxCopies?: unknown;
  minLoans?: unknown;
  minLoansPerCopy?: unknown;
  refresh?: boolean;
}): Promise<AdminBookDemandResponse> {
  const parsed = parseBookDemandQuery(rawParams);
  const cacheEligible = !parsed.q && parsed.page <= 2;
  const cacheKey = `admin:book-demand:v1:${parsed.view}:${parsed.sort}:${parsed.kdc}:p${parsed.page}:l${parsed.limit}:mc${parsed.maxCopies}:ml${parsed.minLoans}:mpc${parsed.minLoansPerCopy}`;

  const runQuery = async (): Promise<AdminBookDemandResponse> => {
    const pool = getDbPool();
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (parsed.view === 'high_loans_per_copy') {
      conditions.push('COALESCE(bp.copy_count, 0) >= 1 AND COALESCE(bp.total_loans, 0) >= 1');
    } else if (parsed.view === 'acquisition_candidates') {
      conditions.push(
        'COALESCE(bp.copy_count, 0) >= 1 AND bp.copy_count <= ? AND COALESCE(bp.total_loans, 0) >= ? AND (bp.total_loans / bp.copy_count) >= ?'
      );
      params.push(parsed.maxCopies, parsed.minLoans, parsed.minLoansPerCopy);
    } else if (parsed.view === 'zero_loans') {
      conditions.push('COALESCE(bp.total_loans, 0) = 0');
    }

    if (parsed.kdc === 'uncategorized') {
      conditions.push('(b.kdc_code IS NULL OR km.kdc_code IS NULL)');
    } else if (parsed.kdc !== 'all') {
      conditions.push('b.kdc_code = ?');
      params.push(parsed.kdc);
    }

    if (parsed.q) {
      const qLike = `%${escapeLikePattern(parsed.q)}%`;
      const qIsbn = normalizeIsbnInput(parsed.q);
      if (qIsbn.length === 13) {
        conditions.push('b.isbn13 = ?');
        params.push(qIsbn);
      } else if (qIsbn.length >= 4 && /^[\d-]+$/.test(parsed.q)) {
        conditions.push('b.isbn13 LIKE ?');
        params.push(`%${escapeLikePattern(qIsbn)}%`);
      } else {
        conditions.push(
          `(b.title LIKE ? OR EXISTS (
             SELECT 1
             FROM book_authors ba
             INNER JOIN authors a ON a.author_id = ba.author_id
             WHERE ba.isbn13 = b.isbn13
               AND a.author_name LIKE ?
           ))`
        );
        params.push(qLike, qLike);
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (parsed.page - 1) * parsed.limit;
    const orderBy = BOOK_DEMAND_SORT_SQL[parsed.sort];

    // Fast path for unfiltered top_loans sorted by loans_desc using book_popularity driving table
    const canDriveFromPopularity =
      parsed.view === 'top_loans' &&
      parsed.sort === 'loans_desc' &&
      parsed.kdc !== 'uncategorized' &&
      !parsed.q;

    let total = 0;
    let rows: BookJoinedRow[] = [];

    if (canDriveFromPopularity) {
      const [countRows] = await pool.query<(RowDataPacket & { total: number })[]>(
        parsed.kdc === 'all'
          ? `SELECT COUNT(*) AS total FROM books`
          : `SELECT COUNT(*) AS total FROM books WHERE kdc_code = ?`,
        parsed.kdc === 'all' ? [] : [parsed.kdc]
      );
      total = Number(countRows[0]?.total ?? 0);

      const fastWhere = parsed.kdc === 'all' ? '' : 'WHERE b.kdc_code = ?';
      const fastParams = parsed.kdc === 'all' ? [parsed.limit, offset] : [parsed.kdc, parsed.limit, offset];
      const [fastRows] = await pool.query<BookJoinedRow[]>(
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
         ${fastWhere}
         ORDER BY bp.total_loans DESC, bp.isbn13 ASC
         LIMIT ? OFFSET ?`,
        fastParams
      );
      rows = fastRows;
    } else {
      const needsKmInCount = parsed.kdc === 'uncategorized';
      const [countRows] = await pool.query<(RowDataPacket & { total: number })[]>(
        `SELECT COUNT(*) AS total
         FROM books b
         LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
         ${needsKmInCount ? 'LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code' : ''}
         ${whereClause}`,
        params
      );
      total = Number(countRows[0]?.total ?? 0);

      const [dataRows] = await pool.query<BookJoinedRow[]>(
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
         ${whereClause}
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`,
        [...params, parsed.limit, offset]
      );
      rows = dataRows;
    }

    const hydratedBooks = await hydrateBooksWithAuthors(rows);
    const items: AdminBookDemandItem[] = hydratedBooks.map((book) => {
      const copyCount = book.copyCount ?? 0;
      const totalLoans = book.loanCount ?? 0;
      return {
        book,
        copyCount,
        totalLoans,
        loansPerCopy: copyCount > 0 ? roundTo(totalLoans / copyCount, 2) : null,
      };
    });

    const viewDescriptions: Record<AdminBookDemandView, string> = {
      top_loans: '원본 공공데이터 기준 누적 대출건수가 가장 높은 도서 목록입니다.',
      high_loans_per_copy:
        '보유 권수(1권 이상) 대비 권당 누적 대출 회전율이 높은 도서 목록입니다.',
      acquisition_candidates: `보유 권수 ${parsed.maxCopies}권 이하 · 누적 대출 ${parsed.minLoans}건 이상 · 권당 대출 ${parsed.minLoansPerCopy}회 이상 기준의 확충 검토 후보 도서입니다.`,
      zero_loans:
        '원본 데이터상 누적 대출건수가 0건으로 집계된 도서 목록입니다.',
    };

    const disclaimers: Record<AdminBookDemandView, string> = {
      top_loans:
        '누적 대출건수는 원본 공공데이터(book_popularity) 기준이며 시연 기간 실적이 아닙니다.',
      high_loans_per_copy:
        '권당 대출은 발행연도 경과 기간에 따라 높아질 수 있으므로 신간/구간 구분과 함께 참고해 주세요.',
      acquisition_candidates:
        '상단 기준값(최대 보유권수·최소 누적대출·최소 권당대출)을 조정하여 사서 수서 검토 참고 목록으로 활용할 수 있습니다.',
      zero_loans:
        '주의: 원본 데이터상 미이용 도서 목록은 참고용 현황 파악 자료이며, 도서 폐기·제적 판단 기준으로 직접 사용할 수 없습니다.',
    };

    return {
      meta: {
        generatedAt: new Date().toISOString(),
        cached: false,
        cacheTtlSeconds: cacheEligible ? 60 : 0,
        cacheExpiresAt: new Date(Date.now() + (cacheEligible ? 60_000 : 0)).toISOString(),
        sourceNotes: [
          'books, book_popularity, kdc_main, book_authors, authors, author_authorities 기반 서버 페이지네이션 조회입니다.',
        ],
      },
      view: parsed.view,
      sort: parsed.sort,
      kdc: parsed.kdc === 'all' ? 'all' : parsed.kdc === 'uncategorized' ? 'uncategorized' : `${parsed.kdc}00`,
      q: parsed.q,
      thresholds: {
        maxCopies: parsed.maxCopies,
        minLoans: parsed.minLoans,
        minLoansPerCopy: parsed.minLoansPerCopy,
      },
      viewDescription: viewDescriptions[parsed.view],
      disclaimer: disclaimers[parsed.view],
      items,
      total,
      page: parsed.page,
      limit: parsed.limit,
      totalPages: Math.max(1, Math.ceil(total / parsed.limit)),
    };
  };

  if (cacheEligible) {
    return withCache(cacheKey, BOOK_DEMAND_CACHE_TTL_MS, Boolean(rawParams.refresh), runQuery);
  }
  return runQuery();
}

// ============================================================
// 4. GET /api/admin/user-activity
// ============================================================

const AGE_GROUP_ORDER = ['10대', '20대', '30대', '40대', '50대', '50대 이상', '60대 이상'];

export async function getAdminUserActivity(options?: {
  year?: unknown;
  refresh?: boolean;
}): Promise<AdminUserActivityResponse> {
  const kstToday = getKstTodayString();
  const currentKstYear = Number(kstToday.slice(0, 4));
  let year: number;
  try {
    year = validateWrappedYearParam(options?.year, currentKstYear);
  } catch (err) {
    if (err instanceof WrappedServiceError) {
      throw new AdminAnalyticsError(err.httpStatus, err.code, err.message, err.category);
    }
    throw err;
  }

  return withCache(
    `admin:user-activity:v1:${year}:${kstToday}`,
    USER_ACTIVITY_CACHE_TTL_MS,
    Boolean(options?.refresh),
    async () => {
      const pool = getDbPool();
      const bounds = buildWrappedPeriodBounds(year, kstToday);

      const [
        [availableYearRows],
        [cohortRows],
        [cohortAgeRows],
        [loanActivityRows],
        [manualActivityRows],
        [favAuthorRows],
        [libraryStatsRows],
      ] = await Promise.all([
        pool.query<(RowDataPacket & { yr: number })[]>(
          `SELECT DISTINCT yr FROM (
             SELECT YEAR(loan_date) AS yr FROM loans WHERE loan_date <= ?
             UNION
             SELECT YEAR(reading_date) AS yr FROM reading_logs WHERE reading_date <= ?
           ) y
           WHERE yr BETWEEN ? AND ?
           ORDER BY yr DESC`,
          [kstToday, kstToday, WRAPPED_MIN_YEAR, currentKstYear]
        ),
        pool.query<
          (RowDataPacket & {
            cohort_total: number;
            virtual_members: number;
            general_auth_members: number;
            excluded_admins: number;
          })[]
        >(
          `SELECT
             SUM(CASE WHEN am.member_id IS NULL THEN 1 ELSE 0 END) AS cohort_total,
             SUM(CASE WHEN ma.member_id IS NULL AND am.member_id IS NULL THEN 1 ELSE 0 END) AS virtual_members,
             SUM(CASE WHEN ma.member_id IS NOT NULL AND am.member_id IS NULL THEN 1 ELSE 0 END) AS general_auth_members,
             SUM(CASE WHEN am.member_id IS NOT NULL THEN 1 ELSE 0 END) AS excluded_admins
           FROM members m
           LEFT JOIN member_accounts ma ON ma.member_id = m.member_id
           LEFT JOIN admin_members am ON am.member_id = m.member_id`
        ),
        pool.query<(RowDataPacket & { age_group: string; member_cnt: number })[]>(
          `SELECT COALESCE(NULLIF(TRIM(m.age_group), ''), '미상') AS age_group,
                  COUNT(*) AS member_cnt
           FROM members m
           WHERE NOT EXISTS (
             SELECT 1 FROM admin_members am WHERE am.member_id = m.member_id
           )
           GROUP BY COALESCE(NULLIF(TRIM(m.age_group), ''), '미상')`
        ),
        pool.query<
          (RowDataPacket & {
            member_id: number;
            age_group: string;
            isbn13: string;
            activity_date: string;
            kdc_code: string | null;
            kdc_name: string | null;
          })[]
        >(
          `SELECT l.member_id,
                  COALESCE(NULLIF(TRIM(m.age_group), ''), '미상') AS age_group,
                  l.isbn13,
                  DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS activity_date,
                  b.kdc_code,
                  km.kdc_name
           FROM loans l
           INNER JOIN members m ON m.member_id = l.member_id
           LEFT JOIN books b ON b.isbn13 = l.isbn13
           LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
           WHERE l.loan_date >= ? AND l.loan_date <= ?
             AND NOT EXISTS (
               SELECT 1 FROM admin_members am WHERE am.member_id = l.member_id
             )`,
          [bounds.periodStart, bounds.periodEnd]
        ),
        pool.query<
          (RowDataPacket & {
            member_id: number;
            age_group: string;
            isbn13: string;
            activity_date: string;
            kdc_code: string | null;
            kdc_name: string | null;
          })[]
        >(
          `SELECT r.member_id,
                  COALESCE(NULLIF(TRIM(m.age_group), ''), '미상') AS age_group,
                  r.isbn13,
                  DATE_FORMAT(r.reading_date, '%Y-%m-%d') AS activity_date,
                  b.kdc_code,
                  km.kdc_name
           FROM reading_logs r
           INNER JOIN members m ON m.member_id = r.member_id
           LEFT JOIN books b ON b.isbn13 = r.isbn13
           LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
           WHERE r.reading_date >= ? AND r.reading_date <= ?
             AND NOT EXISTS (
               SELECT 1 FROM admin_members am WHERE am.member_id = r.member_id
             )`,
          [bounds.periodStart, bounds.periodEnd]
        ),
        pool.query<
          (RowDataPacket & {
            canonical_author_id: number;
            author_name: string;
            identity_status: string;
            favorite_member_count: number;
            book_count: number | null;
            total_loans: number | null;
          })[]
        >(
          `SELECT vi.canonical_author_id,
                  vi.canonical_author_name AS author_name,
                  MIN(vi.identity_status) AS identity_status,
                  COUNT(DISTINCT fa.member_id) AS favorite_member_count,
                  COALESCE(asc_tbl.book_count, 0) AS book_count,
                  COALESCE(asc_tbl.total_loans, 0) AS total_loans
           FROM favorite_authors fa
           INNER JOIN v_author_identity vi ON vi.original_author_id = fa.author_id
           LEFT JOIN author_statistics_cache asc_tbl
             ON asc_tbl.canonical_author_id = vi.canonical_author_id
           WHERE NOT EXISTS (
             SELECT 1 FROM admin_members am WHERE am.member_id = fa.member_id
           )
           GROUP BY vi.canonical_author_id, vi.canonical_author_name, asc_tbl.book_count, asc_tbl.total_loans
           ORDER BY favorite_member_count DESC, total_loans DESC, vi.canonical_author_id ASC
           LIMIT 10`
        ),
        pool.query<
          (RowDataPacket & {
            total_libraries: number;
            public_libraries: number;
            private_libraries: number;
            created_in_year: number;
            total_library_books: number;
            total_library_saves: number;
            saves_in_year: number;
          })[]
        >(
          `SELECT
             (SELECT COUNT(*) FROM libraries lib WHERE NOT EXISTS (SELECT 1 FROM admin_members am WHERE am.member_id = lib.member_id)) AS total_libraries,
             (SELECT COUNT(*) FROM libraries lib WHERE lib.is_public = 1 AND NOT EXISTS (SELECT 1 FROM admin_members am WHERE am.member_id = lib.member_id)) AS public_libraries,
             (SELECT COUNT(*) FROM libraries lib WHERE lib.is_public = 0 AND NOT EXISTS (SELECT 1 FROM admin_members am WHERE am.member_id = lib.member_id)) AS private_libraries,
             (SELECT COUNT(*) FROM libraries lib WHERE lib.created_at >= ? AND lib.created_at < ? AND NOT EXISTS (SELECT 1 FROM admin_members am WHERE am.member_id = lib.member_id)) AS created_in_year,
             (SELECT COUNT(*) FROM library_books lb INNER JOIN libraries lib ON lib.library_id = lb.library_id WHERE NOT EXISTS (SELECT 1 FROM admin_members am WHERE am.member_id = lib.member_id)) AS total_library_books,
             (SELECT COUNT(*) FROM library_saves ls WHERE NOT EXISTS (SELECT 1 FROM admin_members am WHERE am.member_id = ls.member_id)) AS total_library_saves,
             (SELECT COUNT(*) FROM library_saves ls WHERE ls.saved_at >= ? AND ls.saved_at < ? AND NOT EXISTS (SELECT 1 FROM admin_members am WHERE am.member_id = ls.member_id)) AS saves_in_year`,
          [bounds.utcStart, bounds.utcEndExclusive, bounds.utcStart, bounds.utcEndExclusive]
        ),
      ]);

      // Resolve primary KDC for top favorite authors
      const favIds = favAuthorRows.map((r) => Number(r.canonical_author_id));
      const favPrimaryKdcMap = new Map<number, UiKdcCode | null>();
      if (favIds.length > 0) {
        const placeholders = favIds.map(() => '?').join(', ');
        const [kdcAuthRows] = await pool.query<
          (RowDataPacket & { canonical_author_id: number; kdc_code: string; cnt: number })[]
        >(
          `SELECT vi.canonical_author_id, b.kdc_code, COUNT(DISTINCT b.isbn13) AS cnt
           FROM v_author_identity vi
           INNER JOIN book_authors ba ON ba.author_id = vi.original_author_id
           INNER JOIN books b ON b.isbn13 = ba.isbn13
           WHERE vi.canonical_author_id IN (${placeholders})
             AND b.kdc_code IS NOT NULL
           GROUP BY vi.canonical_author_id, b.kdc_code
           ORDER BY vi.canonical_author_id ASC, cnt DESC, b.kdc_code ASC`,
          favIds
        );
        for (const r of kdcAuthRows) {
          const cid = Number(r.canonical_author_id);
          if (!favPrimaryKdcMap.has(cid)) {
            favPrimaryKdcMap.set(cid, mapDbKdcToUiCode(r.kdc_code));
          }
        }
      }

      const availableYearSet = new Set<number>([currentKstYear]);
      for (const r of availableYearRows) {
        const y = Number(r.yr);
        if (y >= WRAPPED_MIN_YEAR && y <= currentKstYear) availableYearSet.add(y);
      }
      const availableYears = Array.from(availableYearSet).sort((a, b) => b - a);

      // Monthly & cohort computation
      const monthlyLoanCnt = new Array<number>(12).fill(0);
      const monthlyManualCnt = new Array<number>(12).fill(0);
      const monthlyDistinctIsbns = Array.from({ length: 12 }, () => new Set<string>());
      const monthlyDistinctActs = Array.from({ length: 12 }, () => new Set<string>());

      const yearDistinctIsbns = new Set<string>();
      const yearDistinctActs = new Set<string>();
      const activeReaderIds = new Set<number>();

      interface AgeGroupAccum {
        memberCount: number;
        activeReaders: Set<number>;
        loanCount: number;
        manualLogCount: number;
        distinctIsbns: Set<string>;
        distinctActs: Set<string>;
        perMemberIsbns: Map<number, Set<string>>;
        kdcCounts: Map<UiKdcCode, { name: string; color: string; count: number }>;
        totalKdcHits: number;
      }

      const ageMap = new Map<string, AgeGroupAccum>();
      const ensureAge = (age: string): AgeGroupAccum => {
        let acc = ageMap.get(age);
        if (!acc) {
          acc = {
            memberCount: 0,
            activeReaders: new Set<number>(),
            loanCount: 0,
            manualLogCount: 0,
            distinctIsbns: new Set<string>(),
            distinctActs: new Set<string>(),
            perMemberIsbns: new Map<number, Set<string>>(),
            kdcCounts: new Map(),
            totalKdcHits: 0,
          };
          ageMap.set(age, acc);
        }
        return acc;
      };

      for (const r of cohortAgeRows) {
        const acc = ensureAge(String(r.age_group));
        acc.memberCount = Number(r.member_cnt ?? 0);
      }

      const consume = (
        row: {
          member_id: number;
          age_group: string;
          isbn13: string;
          activity_date: string;
          kdc_code: string | null;
          kdc_name: string | null;
        },
        source: 'loan' | 'manual'
      ) => {
        const mId = Number(row.member_id);
        const mIdx = Number(row.activity_date.slice(5, 7)) - 1;
        if (mIdx < 0 || mIdx > 11) return;

        const actKey = `${mId}::${row.isbn13}::${row.activity_date}`;
        yearDistinctIsbns.add(row.isbn13);
        yearDistinctActs.add(actKey);
        activeReaderIds.add(mId);

        if (source === 'loan') monthlyLoanCnt[mIdx] += 1;
        else monthlyManualCnt[mIdx] += 1;
        monthlyDistinctIsbns[mIdx].add(row.isbn13);
        monthlyDistinctActs[mIdx].add(actKey);

        const acc = ensureAge(String(row.age_group));
        acc.activeReaders.add(mId);
        if (source === 'loan') acc.loanCount += 1;
        else acc.manualLogCount += 1;
        acc.distinctIsbns.add(row.isbn13);
        acc.distinctActs.add(actKey);
        let memBooks = acc.perMemberIsbns.get(mId);
        if (!memBooks) {
          memBooks = new Set<string>();
          acc.perMemberIsbns.set(mId, memBooks);
        }
        memBooks.add(row.isbn13);

        const dbKdc = row.kdc_code ? row.kdc_code.trim() : null;
        const meta = dbKdc ? KDC_UI_META[dbKdc] : undefined;
        if (meta) {
          acc.totalKdcHits += 1;
          const prev = acc.kdcCounts.get(meta.uiCode) ?? {
            name: row.kdc_name?.trim() || meta.defaultName,
            color: meta.color,
            count: 0,
          };
          prev.count += 1;
          acc.kdcCounts.set(meta.uiCode, prev);
        }
      };

      for (const r of loanActivityRows) consume(r, 'loan');
      for (const r of manualActivityRows) consume(r, 'manual');

      const sortedAgeGroups = Array.from(ageMap.keys()).sort((a, b) => {
        const ia = AGE_GROUP_ORDER.indexOf(a);
        const ib = AGE_GROUP_ORDER.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b, 'ko');
      });

      const ageGroupStats: AdminAgeGroupActivityRow[] = sortedAgeGroups.map((ageGroup) => {
        const acc = ageMap.get(ageGroup)!;
        const activeCount = acc.activeReaders.size;
        let sumPerMemberBooks = 0;
        for (const s of acc.perMemberIsbns.values()) {
          sumPerMemberBooks += s.size;
        }
        const topKdc = Array.from(acc.kdcCounts.entries())
          .sort((a, b) => b[1].count - a[1].count)
          .slice(0, 3)
          .map(([kdcCode, info]) => ({
            kdcCode,
            kdcName: info.name,
            color: info.color,
            activityCount: info.count,
            sharePct:
              acc.totalKdcHits > 0 ? roundTo((info.count / acc.totalKdcHits) * 100, 1) : 0,
          }));

        return {
          ageGroup,
          memberCount: acc.memberCount,
          activeReaderCount: activeCount,
          activeReaderRatePct:
            acc.memberCount > 0 ? roundTo((activeCount / acc.memberCount) * 100, 1) : 0,
          loanCount: acc.loanCount,
          manualLogCount: acc.manualLogCount,
          distinctBooksCount: acc.distinctIsbns.size,
          distinctActivitiesCount: acc.distinctActs.size,
          avgDistinctBooksPerMember:
            acc.memberCount > 0 ? roundTo(sumPerMemberBooks / acc.memberCount, 1) : 0,
          avgDistinctBooksPerActiveReader:
            activeCount > 0 ? roundTo(sumPerMemberBooks / activeCount, 1) : 0,
          lowSampleWarning: acc.memberCount < 5 || activeCount < 3,
          topKdc,
        };
      });

      const cohortRow = cohortRows[0];
      const cohortTotalMembers = Number(cohortRow?.cohort_total ?? 0);
      const virtualMembersInCohort = Number(cohortRow?.virtual_members ?? 0);
      const generalAuthMembersInCohort = Number(cohortRow?.general_auth_members ?? 0);
      const excludedAdminCount = Number(cohortRow?.excluded_admins ?? 0);

      const libRow = libraryStatsRows[0];
      const totalLibraries = Number(libRow?.total_libraries ?? 0);
      const totalLibraryBooks = Number(libRow?.total_library_books ?? 0);

      const favoriteAuthorsRank: AdminFavoriteAuthorRankRow[] = favAuthorRows.map((r) => {
        const cid = Number(r.canonical_author_id);
        const identityStatus: AuthorIdentityStatus =
          r.identity_status === 'verified'
            ? 'verified'
            : r.identity_status === 'uncertain'
              ? 'uncertain'
              : 'original';
        return {
          canonicalAuthorId: cid,
          authorName: r.author_name,
          identityStatus,
          representativeColor: AUTHOR_COLORS[Math.abs(cid) % AUTHOR_COLORS.length],
          primaryKdc: favPrimaryKdcMap.get(cid) ?? null,
          favoriteMemberCount: Number(r.favorite_member_count ?? 0),
          catalogBookCount: Number(r.book_count ?? 0),
          catalogTotalLoans: Number(r.total_loans ?? 0),
        };
      });

      return {
        meta: {
          generatedAt: '',
          cached: false,
          cacheTtlSeconds: 120,
          cacheExpiresAt: '',
          sourceNotes: [
            `영역 B(가상·일반 회원 독서 활동): ${bounds.periodStart} ~ ${bounds.periodEnd} (KST 기준, 미래 날짜 제외) 동안의 loans·reading_logs·libraries·favorite_authors 집계입니다.`,
            '카탈로그 누적 대출(book_popularity.total_loans)과 혼합 집계하지 않았습니다.',
          ],
        },
        year,
        availableYears,
        kstToday,
        periodStart: bounds.periodStart,
        periodEnd: bounds.periodEnd,
        cohortDefinition: {
          excludesAdmins: true,
          excludedAdminCount,
          cohortTotalMembers,
          virtualMembersInCohort,
          generalAuthMembersInCohort,
          activeReadersInYear: activeReaderIds.size,
          activeReaderRatePct:
            cohortTotalMembers > 0
              ? roundTo((activeReaderIds.size / cohortTotalMembers) * 100, 1)
              : 0,
          note: `일반 이용자 분석 모수는 admin_members(${excludedAdminCount}명)를 제외한 ${cohortTotalMembers}명(가상 이용자 ${virtualMembersInCohort}명 + 일반 인증 회원 ${generalAuthMembersInCohort}명) 기준입니다.`,
        },
        yearTotals: {
          loanCount: loanActivityRows.length,
          manualLogCount: manualActivityRows.length,
          totalRawRecords: loanActivityRows.length + manualActivityRows.length,
          distinctBooks: yearDistinctIsbns.size,
          distinctActivities: yearDistinctActs.size,
        },
        monthlyActivity: Array.from({ length: 12 }, (_, idx) => ({
          month: idx + 1,
          label: `${idx + 1}월`,
          loanCount: monthlyLoanCnt[idx],
          manualLogCount: monthlyManualCnt[idx],
          distinctBooks: monthlyDistinctIsbns[idx].size,
          distinctActivities: monthlyDistinctActs[idx].size,
        })),
        ageGroupStats,
        favoriteAuthorsRank,
        libraryActivity: {
          totalLibraries,
          publicLibraries: Number(libRow?.public_libraries ?? 0),
          privateLibraries: Number(libRow?.private_libraries ?? 0),
          createdInYear: Number(libRow?.created_in_year ?? 0),
          totalLibraryBooks,
          totalLibrarySaves: Number(libRow?.total_library_saves ?? 0),
          savesInYear: Number(libRow?.saves_in_year ?? 0),
          avgBooksPerLibrary:
            totalLibraries > 0 ? roundTo(totalLibraryBooks / totalLibraries, 1) : 0,
        },
      };
    }
  );
}

// ============================================================
// 5. GET /api/admin/community-activity
// ============================================================

export async function getAdminCommunityActivity(options?: {
  refresh?: boolean;
}): Promise<AdminCommunityActivityResponse> {
  return withCache(
    'admin:community-activity:v1',
    COMMUNITY_ACTIVITY_CACHE_TTL_MS,
    Boolean(options?.refresh),
    async () => {
      const pool = getDbPool();

      const [[totalsRows], [communityRows], [pubLibSummaryRows], [topPubLibRows]] =
        await Promise.all([
          pool.query<
            (RowDataPacket & {
              total_communities: number;
              total_memberships: number;
              total_posts: number;
              total_comments: number;
              total_likes: number;
            })[]
          >(
            `SELECT
               (SELECT COUNT(*) FROM communities) AS total_communities,
               (SELECT COUNT(*) FROM community_members) AS total_memberships,
               (SELECT COUNT(*) FROM posts) AS total_posts,
               (SELECT COUNT(*) FROM comments) AS total_comments,
               (SELECT COUNT(*) FROM post_likes) AS total_likes`
          ),
          // Pre-aggregate every child table before joining to communities to avoid row multiplication
          pool.query<
            (RowDataPacket & {
              community_id_str: string;
              community_name: string;
              author_id: number | null;
              kdc_code: string | null;
              kdc_name: string | null;
              canonical_author_id: number | null;
              canonical_author_name: string | null;
              raw_author_name: string | null;
              member_cnt: number;
              post_cnt: number;
              comment_cnt: number;
              like_cnt: number;
              latest_activity_str: string | null;
              created_at_str: string;
            })[]
          >(
            `SELECT CAST(c.community_id AS CHAR) AS community_id_str,
                    c.community_name,
                    c.author_id,
                    c.kdc_code,
                    km.kdc_name,
                    vi.canonical_author_id,
                    vi.canonical_author_name,
                    a.author_name AS raw_author_name,
                    COALESCE(cm_agg.member_cnt, 0) AS member_cnt,
                    COALESCE(p_agg.post_cnt, 0) AS post_cnt,
                    COALESCE(c_agg.comment_cnt, 0) AS comment_cnt,
                    COALESCE(l_agg.like_cnt, 0) AS like_cnt,
                    DATE_FORMAT(
                      GREATEST(
                        c.created_at,
                        COALESCE(cm_agg.last_joined_at, c.created_at),
                        COALESCE(p_agg.last_post_at, c.created_at),
                        COALESCE(c_agg.last_comment_at, c.created_at),
                        COALESCE(l_agg.last_like_at, c.created_at)
                      ),
                      '%Y-%m-%d %H:%i:%s'
                    ) AS latest_activity_str,
                    DATE_FORMAT(c.created_at, '%Y-%m-%d %H:%i:%s') AS created_at_str
             FROM communities c
             LEFT JOIN (
               SELECT community_id, COUNT(*) AS member_cnt, MAX(joined_at) AS last_joined_at
               FROM community_members
               GROUP BY community_id
             ) cm_agg ON cm_agg.community_id = c.community_id
             LEFT JOIN (
               SELECT community_id, COUNT(*) AS post_cnt, MAX(created_at) AS last_post_at
               FROM posts
               GROUP BY community_id
             ) p_agg ON p_agg.community_id = c.community_id
             LEFT JOIN (
               SELECT p.community_id, COUNT(*) AS comment_cnt, MAX(cm.created_at) AS last_comment_at
               FROM comments cm
               INNER JOIN posts p ON p.post_id = cm.post_id
               GROUP BY p.community_id
             ) c_agg ON c_agg.community_id = c.community_id
             LEFT JOIN (
               SELECT p.community_id, COUNT(*) AS like_cnt, MAX(pl.liked_at) AS last_like_at
               FROM post_likes pl
               INNER JOIN posts p ON p.post_id = pl.post_id
               GROUP BY p.community_id
             ) l_agg ON l_agg.community_id = c.community_id
             LEFT JOIN kdc_main km ON km.kdc_code = c.kdc_code
             LEFT JOIN authors a ON a.author_id = c.author_id
             LEFT JOIN v_author_identity vi ON vi.original_author_id = c.author_id
             ORDER BY (COALESCE(p_agg.post_cnt, 0) + COALESCE(c_agg.comment_cnt, 0) + COALESCE(l_agg.like_cnt, 0)) DESC,
                      COALESCE(cm_agg.member_cnt, 0) DESC,
                      c.community_id ASC`
          ),
          pool.query<
            (RowDataPacket & {
              pub_cnt: number;
              pub_books_cnt: number;
              pub_saves_cnt: number;
            })[]
          >(
            `SELECT
               COUNT(*) AS pub_cnt,
               COALESCE(SUM(COALESCE(lb_agg.book_cnt, 0)), 0) AS pub_books_cnt,
               COALESCE(SUM(COALESCE(ls_agg.save_cnt, 0)), 0) AS pub_saves_cnt
             FROM libraries l
             LEFT JOIN (
               SELECT library_id, COUNT(*) AS book_cnt
               FROM library_books
               GROUP BY library_id
             ) lb_agg ON lb_agg.library_id = l.library_id
             LEFT JOIN (
               SELECT library_id, COUNT(*) AS save_cnt
               FROM library_saves
               GROUP BY library_id
             ) ls_agg ON ls_agg.library_id = l.library_id
             WHERE l.is_public = 1`
          ),
          pool.query<
            (RowDataPacket & {
              library_id_str: string;
              title: string;
              book_cnt: number;
              save_cnt: number;
              created_at_str: string;
            })[]
          >(
            `SELECT CAST(l.library_id AS CHAR) AS library_id_str,
                    l.title,
                    COALESCE(lb_agg.book_cnt, 0) AS book_cnt,
                    COALESCE(ls_agg.save_cnt, 0) AS save_cnt,
                    DATE_FORMAT(l.created_at, '%Y-%m-%d') AS created_at_str
             FROM libraries l
             LEFT JOIN (
               SELECT library_id, COUNT(*) AS book_cnt
               FROM library_books
               GROUP BY library_id
             ) lb_agg ON lb_agg.library_id = l.library_id
             LEFT JOIN (
               SELECT library_id, COUNT(*) AS save_cnt
               FROM library_saves
               GROUP BY library_id
             ) ls_agg ON ls_agg.library_id = l.library_id
             WHERE l.is_public = 1
             ORDER BY COALESCE(ls_agg.save_cnt, 0) DESC, COALESCE(lb_agg.book_cnt, 0) DESC, l.library_id ASC
             LIMIT 8`
          ),
        ]);

      const typeMap = new Map<
        CommunityType,
        {
          type: CommunityType;
          label: string;
          communityCount: number;
          memberCount: number;
          postCount: number;
          commentCount: number;
          likeCount: number;
        }
      >();
      for (const t of ['author', 'kdc', 'mixed', 'general'] as CommunityType[]) {
        typeMap.set(t, {
          type: t,
          label: COMMUNITY_TYPE_LABELS[t],
          communityCount: 0,
          memberCount: 0,
          postCount: 0,
          commentCount: 0,
          likeCount: 0,
        });
      }

      const communities: AdminCommunityRow[] = communityRows.map((row) => {
        const communityType = classifyCommunityType(row.author_id, row.kdc_code);
        const uiKdc = mapDbKdcToUiCode(row.kdc_code);
        const rawDbKdc = row.kdc_code ? row.kdc_code.trim() : null;
        const kdcColor = rawDbKdc ? KDC_UI_META[rawDbKdc]?.color : undefined;
        const cidNum = Number(row.community_id_str) || 0;
        const representativeColor =
          kdcColor ?? AUTHOR_COLORS[Math.abs(cidNum) % AUTHOR_COLORS.length];

        const memberCount = Number(row.member_cnt ?? 0);
        const postCount = Number(row.post_cnt ?? 0);
        const commentCount = Number(row.comment_cnt ?? 0);
        const likeCount = Number(row.like_cnt ?? 0);

        const bucket = typeMap.get(communityType)!;
        bucket.communityCount += 1;
        bucket.memberCount += memberCount;
        bucket.postCount += postCount;
        bucket.commentCount += commentCount;
        bucket.likeCount += likeCount;

        return {
          communityId: String(row.community_id_str),
          communityName: row.community_name,
          communityType,
          kdcCode: uiKdc,
          kdcName:
            row.kdc_name?.trim() ?? (rawDbKdc ? KDC_UI_META[rawDbKdc]?.defaultName ?? null : null),
          canonicalAuthorId:
            row.canonical_author_id !== null && row.canonical_author_id !== undefined
              ? Number(row.canonical_author_id)
              : row.author_id !== null
                ? Number(row.author_id)
                : null,
          authorName: row.canonical_author_name ?? row.raw_author_name ?? null,
          representativeColor,
          memberCount,
          postCount,
          commentCount,
          likeCount,
          totalEngagement: postCount + commentCount + likeCount,
          latestActivityAt: row.latest_activity_str ?? null,
          createdAt: row.created_at_str,
        };
      });

      const totRow = totalsRows[0];
      const totalPosts = Number(totRow?.total_posts ?? 0);
      const totalComments = Number(totRow?.total_comments ?? 0);
      const totalLikes = Number(totRow?.total_likes ?? 0);
      const pubSum = pubLibSummaryRows[0];

      return {
        meta: {
          generatedAt: '',
          cached: false,
          cacheTtlSeconds: 120,
          cacheExpiresAt: '',
          sourceNotes: [
            'communities, community_members, posts, comments, post_likes는 각각 사전 집계(subquery) 후 조인하여 행 중복 집계를 방지했습니다.',
            '공개 라이브러리 요약은 is_public = 1인 공개 컬렉션만 포함하며, 비공개 개인 라이브러리 제목/목록은 조회하지 않습니다.',
          ],
        },
        summary: {
          totalCommunities: Number(totRow?.total_communities ?? 0),
          totalMemberships: Number(totRow?.total_memberships ?? 0),
          totalPosts,
          totalComments,
          totalLikes,
          totalEngagement: totalPosts + totalComments + totalLikes,
          byType: Array.from(typeMap.values()).filter((b) => b.communityCount > 0),
        },
        communities,
        publicLibrariesSummary: {
          publicLibrariesCount: Number(pubSum?.pub_cnt ?? 0),
          publicLibrariesTotalBooks: Number(pubSum?.pub_books_cnt ?? 0),
          publicLibrariesTotalSaves: Number(pubSum?.pub_saves_cnt ?? 0),
          topPublicLibraries: topPubLibRows.map((l) => ({
            libraryId: String(l.library_id_str),
            title: l.title,
            bookCount: Number(l.book_cnt ?? 0),
            saveCount: Number(l.save_cnt ?? 0),
            createdAt: l.created_at_str,
          })),
        },
      };
    }
  );
}

// ============================================================
// 6. GET /api/admin/data-quality
// ============================================================

export async function getAdminDataQuality(options?: {
  refresh?: boolean;
}): Promise<AdminDataQualityResponse> {
  return withCache(
    'admin:data-quality:v1',
    DATA_QUALITY_CACHE_TTL_MS,
    Boolean(options?.refresh),
    async () => {
      const pool = getDbPool();

      const [
        [schemaRows],
        [authorityRows],
        [authorityMapRows],
        [bookIntegrityRows],
        [extraIntegrityRows],
        [roleRows],
      ] = await Promise.all([
        pool.query<(RowDataPacket & { tables_cnt: number; views_cnt: number })[]>(
          `SELECT
             SUM(CASE WHEN TABLE_TYPE = 'BASE TABLE' THEN 1 ELSE 0 END) AS tables_cnt,
             SUM(CASE WHEN TABLE_TYPE = 'VIEW' THEN 1 ELSE 0 END) AS views_cnt
           FROM information_schema.TABLES
           WHERE TABLE_SCHEMA = DATABASE()`
        ),
        pool.query<
          (RowDataPacket & {
            raw_authors: number;
            canonical_cache: number;
            authorities_cnt: number;
          })[]
        >(
          `SELECT
             (SELECT COUNT(*) FROM authors) AS raw_authors,
             (SELECT COUNT(*) FROM author_statistics_cache) AS canonical_cache,
             (SELECT COUNT(*) FROM author_authorities) AS authorities_cnt`
        ),
        pool.query<(RowDataPacket & { verification_status: string; cnt: number })[]>(
          `SELECT verification_status, COUNT(*) AS cnt
           FROM author_authority_map
           GROUP BY verification_status`
        ),
        pool.query<
          (RowDataPacket & {
            total_books: number;
            uncategorized_kdc: number;
            invalid_kdc: number;
            missing_popularity: number;
            zero_loans: number;
            missing_pub_year: number;
          })[]
        >(
          `SELECT
             COUNT(*) AS total_books,
             SUM(CASE WHEN b.kdc_code IS NULL OR TRIM(b.kdc_code) = '' THEN 1 ELSE 0 END) AS uncategorized_kdc,
             SUM(CASE WHEN b.kdc_code IS NOT NULL AND TRIM(b.kdc_code) <> '' AND km.kdc_code IS NULL THEN 1 ELSE 0 END) AS invalid_kdc,
             SUM(CASE WHEN bp.isbn13 IS NULL THEN 1 ELSE 0 END) AS missing_popularity,
             SUM(CASE WHEN COALESCE(bp.total_loans, 0) = 0 THEN 1 ELSE 0 END) AS zero_loans,
             SUM(CASE WHEN b.pub_year IS NULL THEN 1 ELSE 0 END) AS missing_pub_year
           FROM books b
           LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
           LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13`
        ),
        pool.query<
          (RowDataPacket & {
            orphan_popularity: number;
            invalid_copies: number;
            invalid_loans: number;
            books_without_authors: number;
          })[]
        >(
          `SELECT
             (SELECT COUNT(*) FROM book_popularity bp LEFT JOIN books b ON b.isbn13 = bp.isbn13 WHERE b.isbn13 IS NULL) AS orphan_popularity,
             (SELECT COUNT(*) FROM book_popularity WHERE copy_count IS NULL OR copy_count <= 0) AS invalid_copies,
             (SELECT COUNT(*) FROM book_popularity WHERE total_loans IS NULL OR total_loans < 0) AS invalid_loans,
             (SELECT COUNT(*) FROM books b WHERE NOT EXISTS (SELECT 1 FROM book_authors ba WHERE ba.isbn13 = b.isbn13)) AS books_without_authors`
        ),
        pool.query<(RowDataPacket & { role_name: string; cnt: number })[]>(
          `SELECT COALESCE(NULLIF(TRIM(role), ''), '(미지정)') AS role_name,
                  COUNT(*) AS cnt
           FROM book_authors
           GROUP BY COALESCE(NULLIF(TRIM(role), ''), '(미지정)')
           ORDER BY cnt DESC`
        ),
      ]);

      const sch = schemaRows[0];
      const auth = authorityRows[0];
      const bInt = bookIntegrityRows[0];
      const eInt = extraIntegrityRows[0];

      let verifiedCnt = 0;
      let uncertainCnt = 0;
      let needsReviewCnt = 0;
      for (const r of authorityMapRows) {
        if (r.verification_status === 'verified') verifiedCnt = Number(r.cnt ?? 0);
        else if (r.verification_status === 'uncertain') uncertainCnt = Number(r.cnt ?? 0);
        else if (r.verification_status === 'needs_review') needsReviewCnt = Number(r.cnt ?? 0);
      }

      const totalLinks = roleRows.reduce((acc, r) => acc + Number(r.cnt ?? 0), 0);

      return {
        meta: {
          generatedAt: '',
          cached: false,
          cacheTtlSeconds: 300,
          cacheExpiresAt: '',
          sourceNotes: [
            '읽기 전용(Read-Only) 데이터 품질·스키마·전거제어 진단 API입니다. 데이터베이스 수정·병합·삭제 기능은 포함하지 않습니다.',
          ],
        },
        schema: {
          tablesCount: Number(sch?.tables_cnt ?? 0),
          viewsCount: Number(sch?.views_cnt ?? 0),
        },
        authorityAndCatalog: {
          totalBooks: Number(bInt?.total_books ?? 0),
          rawAuthorRecordsCount: Number(auth?.raw_authors ?? 0),
          canonicalAuthorCacheCount: Number(auth?.canonical_cache ?? 0),
          authorAuthoritiesCount: Number(auth?.authorities_cnt ?? 0),
          authorityMapVerifiedCount: verifiedCnt,
          authorityMapUncertainCount: uncertainCnt,
          authorityMapNeedsReviewCount: needsReviewCnt,
          authorityScopeNote:
            '원본 작가 레코드(authors)는 동명이인·표기 변형이 남아 있는 레코드 수이며 고유 실존 인물 수가 아닙니다. 전거제어(author_authorities / author_authority_map)는 전체 작가가 아닌 선정된 대표 작가군에 한해 적용되어 있습니다.',
        },
        integrityChecks: {
          booksUncategorizedKdc: Number(bInt?.uncategorized_kdc ?? 0),
          booksInvalidKdcCode: Number(bInt?.invalid_kdc ?? 0),
          booksMissingPopularity: Number(bInt?.missing_popularity ?? 0),
          orphanBookPopularity: Number(eInt?.orphan_popularity ?? 0),
          popularityNullOrNonPositiveCopies: Number(eInt?.invalid_copies ?? 0),
          popularityNullOrNegativeLoans: Number(eInt?.invalid_loans ?? 0),
          booksZeroLoans: Number(bInt?.zero_loans ?? 0),
          booksMissingPubYear: Number(bInt?.missing_pub_year ?? 0),
          booksWithoutAuthors: Number(eInt?.books_without_authors ?? 0),
        },
        bookAuthorRoles: {
          totalLinks,
          roles: roleRows.map((r) => {
            const cnt = Number(r.cnt ?? 0);
            return {
              role: String(r.role_name),
              count: cnt,
              sharePct: totalLinks > 0 ? roundTo((cnt / totalLinks) * 100, 2) : 0,
            };
          }),
        },
        readOnlyNotice:
          '본 화면은 데이터베이스 무결성 및 전거제어 적용 범위 현황을 점검하기 위한 읽기 전용 진단 도구입니다.',
      };
    }
  );
}
