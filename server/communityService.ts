import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { getDbPool } from './db.ts';
import {
  type BookJoinedRow,
  KDC_UI_META,
  clampPositiveInt,
  fetchPopularBooks,
  hydrateAuthorsByCanonicalIds,
  hydrateBooksWithAuthors,
  mapDbKdcToUiCode,
  normalizeKdcToDbCode,
} from './libraryQueries.ts';
import type {
  ApiAuthor,
  ApiBook,
  ApiCommunity,
  ApiCommunityDetailResponse,
  ApiCommunityPost,
  ApiCommunityRecommendationItem,
  ApiCommunityRecommendationsResponse,
  ApiMyCommentItem,
  ApiPaginatedCommentsResponse,
  ApiPaginatedCommunitiesResponse,
  ApiPaginatedMyCommentsResponse,
  ApiPaginatedPostsResponse,
  ApiPostComment,
  ApiPostDetailResponse,
  AuthorIdentityStatus,
  CommunityType,
  UiKdcCode,
} from './libraryTypes.ts';
import {
  parsePositiveBigIntString,
  validateIsbn13Input,
} from './readingLogsService.ts';

const MAX_POST_TITLE_LENGTH = 150;
const MAX_POST_CONTENT_LENGTH = 5000;
const MAX_COMMENT_CONTENT_LENGTH = 2000;

const AUTHOR_COMMUNITY_COLORS = [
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

export const BASE_COMMUNITY_RECO_WEIGHTS = {
  favoriteAuthor: 0.4,
  preferredKdc: 0.35,
  readAuthor: 0.15,
  popularity: 0.1,
} as const;

export class CommunityServiceError extends Error {
  httpStatus: number;
  code: string;
  category: string;

  constructor(httpStatus: number, code: string, message: string, category = '입력값 오류') {
    super(message);
    this.name = 'CommunityServiceError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.category = category;
  }
}

export function classifyCommunityType(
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

export function validatePostTitle(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new CommunityServiceError(
      400,
      'INVALID_POST_TITLE',
      '게시글 제목을 입력해 주세요.'
    );
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new CommunityServiceError(
      400,
      'EMPTY_POST_TITLE',
      '게시글 제목은 공백일 수 없습니다.'
    );
  }
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    throw new CommunityServiceError(
      400,
      'INVALID_POST_TITLE',
      '게시글 제목에 사용할 수 없는 제어 문자가 포함되어 있습니다.'
    );
  }
  if (trimmed.length > MAX_POST_TITLE_LENGTH) {
    throw new CommunityServiceError(
      400,
      'POST_TITLE_TOO_LONG',
      `게시글 제목은 최대 ${MAX_POST_TITLE_LENGTH}자까지 입력할 수 있습니다.`
    );
  }
  return trimmed;
}

export function validatePostContent(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new CommunityServiceError(
      400,
      'INVALID_POST_CONTENT',
      '게시글 본문을 입력해 주세요.'
    );
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new CommunityServiceError(
      400,
      'EMPTY_POST_CONTENT',
      '게시글 본문은 공백일 수 없습니다.'
    );
  }
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(trimmed)) {
    throw new CommunityServiceError(
      400,
      'INVALID_POST_CONTENT',
      '게시글 본문에 사용할 수 없는 제어 문자가 포함되어 있습니다.'
    );
  }
  if (trimmed.length > MAX_POST_CONTENT_LENGTH) {
    throw new CommunityServiceError(
      400,
      'POST_CONTENT_TOO_LONG',
      `게시글 본문은 최대 ${MAX_POST_CONTENT_LENGTH}자까지 입력할 수 있습니다.`
    );
  }
  return trimmed;
}

export function validateCommentContent(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new CommunityServiceError(
      400,
      'INVALID_COMMENT_CONTENT',
      '댓글 내용을 입력해 주세요.'
    );
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new CommunityServiceError(
      400,
      'EMPTY_COMMENT_CONTENT',
      '댓글 내용은 공백일 수 없습니다.'
    );
  }
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(trimmed)) {
    throw new CommunityServiceError(
      400,
      'INVALID_COMMENT_CONTENT',
      '댓글 내용에 사용할 수 없는 제어 문자가 포함되어 있습니다.'
    );
  }
  if (trimmed.length > MAX_COMMENT_CONTENT_LENGTH) {
    throw new CommunityServiceError(
      400,
      'COMMENT_CONTENT_TOO_LONG',
      `댓글은 최대 ${MAX_COMMENT_CONTENT_LENGTH}자까지 입력할 수 있습니다.`
    );
  }
  return trimmed;
}

export function validateOptionalRecommendedIsbn(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') {
    throw new CommunityServiceError(
      400,
      'INVALID_ISBN13',
      '추천 도서 ISBN13 형식이 올바르지 않습니다.'
    );
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return validateIsbn13Input(trimmed);
}

function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

function roundScore(val: number): number {
  return Math.round(val * 10000) / 10000;
}

function normalizeLogValue(val: number, maxVal: number): number {
  if (maxVal <= 0 || val <= 0) return 0;
  return Math.min(1, Math.log1p(val) / Math.log1p(maxVal));
}

// ---------- Short-lived Public Community Directory Cache (no user-specific fields) ----------

interface CachedCommunityEntry {
  community: Omit<ApiCommunity, 'isJoinedByMe'>;
  searchTermsLower: string[];
  verifiedAuthorIds: number[];
}

let communityDirectoryCache: {
  entries: CachedCommunityEntry[];
  expiresAt: number;
} | null = null;
const COMMUNITY_DIRECTORY_TTL_MS = 60 * 1000;

export function invalidateCommunityDirectoryCache(): void {
  communityDirectoryCache = null;
}

// ---------- DB Row Interfaces ----------

interface CommunityBaseRow extends RowDataPacket {
  community_id_str: string;
  community_name: string;
  description: string | null;
  author_id: number | null;
  kdc_code: string | null;
  kdc_name: string | null;
  created_at_str: string;
  member_cnt: number;
  post_cnt: number;
  latest_activity_str: string;
  raw_author_name: string | null;
  canonical_author_id: number | null;
  canonical_author_name: string | null;
  authority_id: number | null;
  identity_status: string | null;
  authority_original_name: string | null;
  author_book_count: number | null;
  author_total_loans: number | null;
}

interface VerifiedVariantRow extends RowDataPacket {
  authority_id: number;
  author_id: number;
  author_name: string;
}

interface CountRow extends RowDataPacket {
  total: number;
}

interface PostRow extends RowDataPacket {
  post_id_str: string;
  community_id_str: string;
  community_name: string;
  community_author_id: number | null;
  community_kdc_code: string | null;
  member_id: number;
  author_nickname: string;
  has_account: number;
  title: string;
  content: string;
  recommended_isbn: string | null;
  like_cnt: number;
  comment_cnt: number;
  created_at_str: string;
}

interface CommentRow extends RowDataPacket {
  comment_id_str: string;
  post_id_str: string;
  member_id: number;
  author_nickname: string;
  has_account: number;
  content: string;
  created_at_str: string;
}

interface MyCommentRow extends CommentRow {
  post_title: string;
  community_id_str: string;
  community_name: string;
}

// ---------- Load Base Communities Snapshot (Cached without viewer state) ----------

async function loadCommunityDirectoryEntries(
  conn?: PoolConnection
): Promise<CachedCommunityEntry[]> {
  if (!conn && communityDirectoryCache && Date.now() <= communityDirectoryCache.expiresAt) {
    return communityDirectoryCache.entries;
  }

  const executor = conn ?? getDbPool();
  const [rows] = await executor.query<CommunityBaseRow[]>(
    `SELECT CAST(c.community_id AS CHAR) AS community_id_str,
            c.community_name,
            c.description,
            c.author_id,
            c.kdc_code,
            km.kdc_name,
            DATE_FORMAT(c.created_at, '%Y-%m-%d %H:%i:%s') AS created_at_str,
            COALESCE(cm_agg.member_cnt, 0) AS member_cnt,
            COALESCE(p_agg.post_cnt, 0) AS post_cnt,
            DATE_FORMAT(
              GREATEST(COALESCE(p_agg.last_post_at, c.created_at), c.created_at),
              '%Y-%m-%d %H:%i:%s'
            ) AS latest_activity_str,
            a.author_name AS raw_author_name,
            vi.canonical_author_id,
            vi.canonical_author_name,
            vi.authority_id,
            vi.identity_status,
            CASE WHEN vi.identity_status = 'verified' THEN aa.original_name ELSE NULL END AS authority_original_name,
            asc_stat.book_count AS author_book_count,
            asc_stat.total_loans AS author_total_loans
     FROM communities c
     LEFT JOIN (
       SELECT community_id, COUNT(*) AS member_cnt
       FROM community_members
       GROUP BY community_id
     ) cm_agg ON cm_agg.community_id = c.community_id
     LEFT JOIN (
       SELECT community_id, COUNT(*) AS post_cnt, MAX(created_at) AS last_post_at
       FROM posts
       GROUP BY community_id
     ) p_agg ON p_agg.community_id = c.community_id
     LEFT JOIN kdc_main km ON km.kdc_code = c.kdc_code
     LEFT JOIN authors a ON a.author_id = c.author_id
     LEFT JOIN v_author_identity vi ON vi.original_author_id = c.author_id
     LEFT JOIN author_authorities aa ON aa.authority_id = vi.authority_id AND vi.identity_status = 'verified'
     LEFT JOIN author_statistics_cache asc_stat ON asc_stat.canonical_author_id = COALESCE(vi.canonical_author_id, c.author_id)
     ORDER BY COALESCE(cm_agg.member_cnt, 0) DESC, COALESCE(p_agg.post_cnt, 0) DESC, c.community_id ASC`
  );

  // Batch-load verified variants for any verified author communities
  const verifiedAuthIds = Array.from(
    new Set(
      rows
        .filter((r) => r.identity_status === 'verified' && r.authority_id !== null)
        .map((r) => Number(r.authority_id))
    )
  );

  const variantsByAuthId = new Map<number, { authorId: number; authorName: string }[]>();
  if (verifiedAuthIds.length > 0) {
    const placeholders = verifiedAuthIds.map(() => '?').join(', ');
    const [variantRows] = await executor.query<VerifiedVariantRow[]>(
      `SELECT m.authority_id, m.author_id, a.author_name
       FROM author_authority_map m
       INNER JOIN authors a ON a.author_id = m.author_id
       WHERE m.authority_id IN (${placeholders})
         AND m.verification_status = 'verified'`,
      verifiedAuthIds
    );
    for (const v of variantRows) {
      const authId = Number(v.authority_id);
      const list = variantsByAuthId.get(authId) ?? [];
      list.push({ authorId: Number(v.author_id), authorName: v.author_name });
      variantsByAuthId.set(authId, list);
    }
  }

  const entries: CachedCommunityEntry[] = rows.map((row) => {
    const rawAuthorId = row.author_id !== null ? Number(row.author_id) : null;
    const rawKdc = row.kdc_code ? row.kdc_code.trim() : null;
    const uiKdc = mapDbKdcToUiCode(rawKdc);
    const communityType = classifyCommunityType(rawAuthorId, rawKdc);

    const isVerified =
      rawAuthorId !== null &&
      row.identity_status === 'verified' &&
      row.authority_id !== null &&
      row.canonical_author_id !== null;

    const identityStatus: AuthorIdentityStatus | null =
      rawAuthorId === null
        ? null
        : isVerified
          ? 'verified'
          : row.identity_status === 'uncertain'
            ? 'uncertain'
            : 'original';

    const canonicalAuthorId =
      rawAuthorId === null
        ? null
        : isVerified
          ? Number(row.canonical_author_id)
          : rawAuthorId;

    const canonicalAuthorName =
      rawAuthorId === null
        ? null
        : isVerified && row.canonical_author_name
          ? row.canonical_author_name
          : row.raw_author_name ?? null;

    const authorityId = isVerified ? Number(row.authority_id) : null;
    const verifiedVariantRows =
      authorityId !== null ? variantsByAuthId.get(authorityId) ?? [] : [];

    const verifiedAuthorIds =
      rawAuthorId === null
        ? []
        : isVerified && canonicalAuthorId !== null
          ? Array.from(
              new Set([
                rawAuthorId,
                canonicalAuthorId,
                ...verifiedVariantRows.map((v) => v.authorId),
              ])
            )
          : [rawAuthorId];

    const kdcName =
      rawKdc !== null
        ? row.kdc_name?.trim() || KDC_UI_META[rawKdc]?.defaultName || null
        : null;

    const representativeColor =
      rawKdc !== null && KDC_UI_META[rawKdc]
        ? KDC_UI_META[rawKdc].color
        : rawAuthorId !== null
          ? AUTHOR_COMMUNITY_COLORS[
              Math.abs(canonicalAuthorId ?? rawAuthorId) % AUTHOR_COMMUNITY_COLORS.length
            ]
          : '#D5E7F5';

    const searchTermsLower = [
      row.community_name,
      row.description ?? '',
      row.raw_author_name ?? '',
      canonicalAuthorName ?? '',
      row.authority_original_name ?? '',
      kdcName ?? '',
      uiKdc ?? '',
      ...verifiedVariantRows.map((v) => v.authorName),
    ]
      .filter(Boolean)
      .map((s) => s.toLowerCase());

    return {
      community: {
        communityId: String(row.community_id_str),
        communityName: row.community_name,
        description: row.description ?? null,
        communityType,
        authorId: rawAuthorId,
        canonicalAuthorId,
        canonicalAuthorName,
        authorName: row.raw_author_name ?? null,
        authorityId,
        identityStatus,
        authorBookCount:
          row.author_book_count !== null && row.author_book_count !== undefined
            ? Number(row.author_book_count)
            : null,
        authorTotalLoans:
          row.author_total_loans !== null && row.author_total_loans !== undefined
            ? Number(row.author_total_loans)
            : null,
        kdcCode: uiKdc,
        kdcRawCode: rawKdc,
        kdcName,
        representativeColor,
        memberCount: Number(row.member_cnt ?? 0),
        postCount: Number(row.post_cnt ?? 0),
        latestActivityAt: row.latest_activity_str,
        createdAt: row.created_at_str,
      },
      searchTermsLower,
      verifiedAuthorIds,
    };
  });

  if (!conn) {
    communityDirectoryCache = {
      entries,
      expiresAt: Date.now() + COMMUNITY_DIRECTORY_TTL_MS,
    };
  }
  return entries;
}

async function getJoinedCommunityIdSet(
  memberId: number | null,
  conn?: PoolConnection
): Promise<Set<string>> {
  if (!memberId || memberId <= 0) return new Set();
  const executor = conn ?? getDbPool();
  const [rows] = await executor.query<(RowDataPacket & { cid: string })[]>(
    `SELECT CAST(community_id AS CHAR) AS cid
     FROM community_members
     WHERE member_id = ?`,
    [memberId]
  );
  return new Set(rows.map((r) => String(r.cid)));
}

// ---------- Community Recommendation Scoring (Pure & Unit-Testable) ----------

export interface CommunityRecommendationSignals {
  favoriteAuthorIds: number[];
  favoriteAuthorNamesById: Map<number, string>;
  readKdcCounts: Record<string, number>;
  readAuthorIds: number[];
  readAuthorNamesById: Map<number, string>;
  joinedCommunityIds: Set<string>;
}

export function resolveCommunityRecommendationWeights(params: {
  hasFavoriteAuthors: boolean;
  hasReadKdc: boolean;
  hasReadAuthors: boolean;
}): {
  favoriteAuthor: number;
  preferredKdc: number;
  readAuthor: number;
  popularity: number;
} {
  const rawFav = params.hasFavoriteAuthors ? BASE_COMMUNITY_RECO_WEIGHTS.favoriteAuthor : 0;
  const rawKdc = params.hasReadKdc ? BASE_COMMUNITY_RECO_WEIGHTS.preferredKdc : 0;
  const rawReadAuthor = params.hasReadAuthors ? BASE_COMMUNITY_RECO_WEIGHTS.readAuthor : 0;
  const rawPop = BASE_COMMUNITY_RECO_WEIGHTS.popularity;
  const total = rawFav + rawKdc + rawReadAuthor + rawPop;

  return {
    favoriteAuthor: roundScore(rawFav / total),
    preferredKdc: roundScore(rawKdc / total),
    readAuthor: roundScore(rawReadAuthor / total),
    popularity: roundScore(rawPop / total),
  };
}

export function scoreCommunityRecommendations(params: {
  communities: {
    community: ApiCommunity;
    verifiedAuthorIds: number[];
  }[];
  signals: CommunityRecommendationSignals;
  includeJoined?: boolean;
}): {
  items: ApiCommunityRecommendationItem[];
  activeWeights: {
    favoriteAuthor: number;
    preferredKdc: number;
    readAuthor: number;
    popularity: number;
  };
  topGenres: { kdcCode: UiKdcCode; kdcName: string; count: number; share: number }[];
  hasPersonalizedSignals: boolean;
} {
  const totalKdcReads = Object.values(params.signals.readKdcCounts).reduce(
    (sum, cnt) => sum + cnt,
    0
  );
  const favSet = new Set(params.signals.favoriteAuthorIds);
  const readAuthorSet = new Set(params.signals.readAuthorIds);

  const hasFavoriteAuthors = favSet.size > 0;
  const hasReadKdc = totalKdcReads > 0;
  const hasReadAuthors = readAuthorSet.size > 0;
  const hasPersonalizedSignals = hasFavoriteAuthors || hasReadKdc || hasReadAuthors;

  const activeWeights = resolveCommunityRecommendationWeights({
    hasFavoriteAuthors,
    hasReadKdc,
    hasReadAuthors,
  });

  const maxMemberCount = params.communities.reduce(
    (max, item) => Math.max(max, item.community.memberCount),
    0
  );
  const maxPostCount = params.communities.reduce(
    (max, item) => Math.max(max, item.community.postCount),
    0
  );

  const scored: ApiCommunityRecommendationItem[] = [];

  for (const entry of params.communities) {
    const com = entry.community;
    if (!params.includeJoined && params.signals.joinedCommunityIds.has(com.communityId)) {
      continue;
    }

    let favAuthorScore = 0;
    let matchedFavName: string | null = null;
    if (com.communityType === 'author' && hasFavoriteAuthors) {
      for (const vid of entry.verifiedAuthorIds) {
        if (favSet.has(vid)) {
          favAuthorScore = 1;
          matchedFavName =
            params.signals.favoriteAuthorNamesById.get(vid) ??
            com.canonicalAuthorName ??
            com.authorName ??
            com.communityName;
          break;
        }
      }
    }

    let kdcScore = 0;
    if (com.kdcRawCode && totalKdcReads > 0) {
      const kdcCnt = params.signals.readKdcCounts[com.kdcRawCode] ?? 0;
      if (kdcCnt > 0) {
        kdcScore = Math.min(1, kdcCnt / totalKdcReads);
      }
    }

    let readAuthorScore = 0;
    let matchedReadAuthorName: string | null = null;
    if (com.communityType === 'author' && hasReadAuthors) {
      for (const vid of entry.verifiedAuthorIds) {
        if (readAuthorSet.has(vid)) {
          readAuthorScore = 1;
          matchedReadAuthorName =
            params.signals.readAuthorNamesById.get(vid) ??
            com.canonicalAuthorName ??
            com.authorName ??
            com.communityName;
          break;
        }
      }
    }

    const memberNorm = normalizeLogValue(com.memberCount, maxMemberCount);
    const postNorm = normalizeLogValue(com.postCount, maxPostCount);
    const popularityScore = roundScore(0.6 * memberNorm + 0.4 * postNorm);

    const totalScore = roundScore(
      activeWeights.favoriteAuthor * favAuthorScore +
        activeWeights.preferredKdc * kdcScore +
        activeWeights.readAuthor * readAuthorScore +
        activeWeights.popularity * popularityScore
    );

    const reasons: string[] = [];
    if (favAuthorScore > 0 && matchedFavName) {
      reasons.push(`좋아하는 작가 ${matchedFavName}의 커뮤니티예요.`);
    }
    if (kdcScore > 0 && com.kdcName) {
      reasons.push(`평소 즐겨 읽는 ${com.kdcName} 분야의 커뮤니티예요.`);
    }
    if (readAuthorScore > 0 && matchedReadAuthorName && favAuthorScore === 0) {
      reasons.push(`자주 읽은 작가 ${matchedReadAuthorName}의 커뮤니티예요.`);
    }
    if (reasons.length === 0) {
      reasons.push('많은 독자들이 활발하게 참여하고 있어요.');
    } else if (popularityScore >= 0.75 && reasons.length === 1) {
      reasons.push('많은 독자들이 활발하게 참여하고 있어요.');
    }

    scored.push({
      community: {
        ...com,
        recommendationScore: totalScore,
        recommendationReasons: reasons,
      },
      recommendationScore: totalScore,
      factorScores: {
        favoriteAuthor: roundScore(favAuthorScore),
        preferredKdc: roundScore(kdcScore),
        readAuthor: roundScore(readAuthorScore),
        popularity: popularityScore,
      },
      reasons,
      primaryReason: reasons[0],
    });
  }

  scored.sort((a, b) => {
    const scoreDiff = b.recommendationScore - a.recommendationScore;
    if (Math.abs(scoreDiff) > 1e-9) return scoreDiff;
    const memberDiff = b.community.memberCount - a.community.memberCount;
    if (memberDiff !== 0) return memberDiff;
    const postDiff = b.community.postCount - a.community.postCount;
    if (postDiff !== 0) return postDiff;
    return Number(BigInt(a.community.communityId) - BigInt(b.community.communityId));
  });

  const topGenres = Object.entries(params.signals.readKdcCounts)
    .map(([dbKdc, count]) => {
      const meta = KDC_UI_META[dbKdc];
      if (!meta || count <= 0) return null;
      return {
        kdcCode: meta.uiCode,
        kdcName: meta.defaultName,
        count,
        share: totalKdcReads > 0 ? roundScore(count / totalKdcReads) : 0,
      };
    })
    .filter(
      (g): g is { kdcCode: UiKdcCode; kdcName: string; count: number; share: number } =>
        Boolean(g)
    )
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  return {
    items: scored,
    activeWeights,
    topGenres,
    hasPersonalizedSignals,
  };
}

async function fetchMemberCommunitySignals(
  memberId: number
): Promise<CommunityRecommendationSignals> {
  const pool = getDbPool();

  const [[favRows], [kdcRows], [readAuthorRows], joinedSet] = await Promise.all([
    pool.query<
      (RowDataPacket & {
        raw_author_id: number;
        canonical_author_id: number | null;
        canonical_author_name: string | null;
        identity_status: string | null;
        authority_id: number | null;
      })[]
    >(
      `SELECT fa.author_id AS raw_author_id,
              vi.canonical_author_id,
              vi.canonical_author_name,
              vi.identity_status,
              vi.authority_id
       FROM favorite_authors fa
       LEFT JOIN v_author_identity vi ON vi.original_author_id = fa.author_id
       WHERE fa.member_id = ?
       ORDER BY fa.slot_no ASC`,
      [memberId]
    ),
    pool.query<(RowDataPacket & { kdc_code: string | null; cnt: number })[]>(
      `SELECT b.kdc_code, COUNT(*) AS cnt
       FROM (
         SELECT isbn13 FROM loans WHERE member_id = ?
         UNION
         SELECT isbn13 FROM reading_logs WHERE member_id = ?
       ) act
       INNER JOIN books b ON b.isbn13 = act.isbn13
       WHERE b.kdc_code IS NOT NULL
       GROUP BY b.kdc_code`,
      [memberId, memberId]
    ),
    pool.query<
      (RowDataPacket & {
        canonical_author_id: number;
        canonical_author_name: string;
        cnt: number;
      })[]
    >(
      `SELECT COALESCE(vi.canonical_author_id, ba.author_id) AS canonical_author_id,
              COALESCE(vi.canonical_author_name, a.author_name) AS canonical_author_name,
              COUNT(DISTINCT act.isbn13) AS cnt
       FROM (
         SELECT isbn13 FROM loans WHERE member_id = ?
         UNION
         SELECT isbn13 FROM reading_logs WHERE member_id = ?
       ) act
       INNER JOIN book_authors ba ON ba.isbn13 = act.isbn13
       INNER JOIN authors a ON a.author_id = ba.author_id
       LEFT JOIN v_author_identity vi ON vi.original_author_id = ba.author_id
       GROUP BY COALESCE(vi.canonical_author_id, ba.author_id),
                COALESCE(vi.canonical_author_name, a.author_name)
       ORDER BY cnt DESC
       LIMIT 30`,
      [memberId, memberId]
    ),
    getJoinedCommunityIdSet(memberId),
  ]);

  // Expand verified variants for favorite authors so variant/canonical match identically
  const favAuthIds = Array.from(
    new Set(
      favRows
        .filter((r) => r.identity_status === 'verified' && r.authority_id !== null)
        .map((r) => Number(r.authority_id))
    )
  );
  const favVariantMap = new Map<number, number[]>();
  if (favAuthIds.length > 0) {
    const placeholders = favAuthIds.map(() => '?').join(', ');
    const [vRows] = await pool.query<(RowDataPacket & { authority_id: number; author_id: number })[]>(
      `SELECT authority_id, author_id
       FROM author_authority_map
       WHERE authority_id IN (${placeholders}) AND verification_status = 'verified'`,
      favAuthIds
    );
    for (const v of vRows) {
      const aid = Number(v.authority_id);
      const list = favVariantMap.get(aid) ?? [];
      list.push(Number(v.author_id));
      favVariantMap.set(aid, list);
    }
  }

  const favoriteAuthorIds: number[] = [];
  const favoriteAuthorNamesById = new Map<number, string>();
  for (const r of favRows) {
    const isVerified = r.identity_status === 'verified' && r.authority_id !== null;
    const cid =
      isVerified && r.canonical_author_id !== null
        ? Number(r.canonical_author_id)
        : Number(r.raw_author_id);
    const name = r.canonical_author_name ?? '';
    const expanded =
      isVerified && r.authority_id !== null
        ? Array.from(new Set([Number(r.raw_author_id), cid, ...(favVariantMap.get(Number(r.authority_id)) ?? [])]))
        : [Number(r.raw_author_id)];

    for (const id of expanded) {
      if (!favoriteAuthorIds.includes(id)) favoriteAuthorIds.push(id);
      if (name) favoriteAuthorNamesById.set(id, name);
    }
  }

  const readKdcCounts: Record<string, number> = {};
  for (const row of kdcRows) {
    const dbKdc = row.kdc_code ? row.kdc_code.trim() : '';
    if (dbKdc && KDC_UI_META[dbKdc]) {
      readKdcCounts[dbKdc] = Number(row.cnt ?? 0);
    }
  }

  const readAuthorIds: number[] = [];
  const readAuthorNamesById = new Map<number, string>();
  for (const row of readAuthorRows) {
    const cid = Number(row.canonical_author_id);
    if (!readAuthorIds.includes(cid)) {
      readAuthorIds.push(cid);
    }
    if (row.canonical_author_name) {
      readAuthorNamesById.set(cid, row.canonical_author_name);
    }
  }

  return {
    favoriteAuthorIds,
    favoriteAuthorNamesById,
    readKdcCounts,
    readAuthorIds,
    readAuthorNamesById,
    joinedCommunityIds: joinedSet,
  };
}

// ---------- Public & Authenticated Community Endpoints ----------

async function resolveAuthorIdsForCommunityFilter(rawAuthorId: number): Promise<number[]> {
  const pool = getDbPool();
  const [rows] = await pool.query<
    (RowDataPacket & {
      original_author_id: number;
      canonical_author_id: number;
      authority_id: number | null;
      identity_status: string;
    })[]
  >(
    `SELECT original_author_id, canonical_author_id, authority_id, identity_status
     FROM v_author_identity
     WHERE original_author_id = ?
     LIMIT 1`,
    [rawAuthorId]
  );
  if (rows.length === 0) return [rawAuthorId];
  const row = rows[0];
  if (row.identity_status !== 'verified' || row.authority_id === null) {
    return [rawAuthorId];
  }
  const [vRows] = await pool.query<(RowDataPacket & { author_id: number })[]>(
    `SELECT author_id
     FROM author_authority_map
     WHERE authority_id = ? AND verification_status = 'verified'`,
    [Number(row.authority_id)]
  );
  return Array.from(
    new Set([
      rawAuthorId,
      Number(row.canonical_author_id),
      ...vRows.map((v) => Number(v.author_id)),
    ])
  );
}

export async function listCommunities(
  options: {
    filter?: string;
    q?: string;
    kdc?: string;
    authorId?: number;
    sort?: string;
    page?: number;
    limit?: number;
  },
  viewerMemberId: number | null
): Promise<ApiPaginatedCommunitiesResponse> {
  const filter = (options.filter?.trim() || 'all') as
    | 'all'
    | 'author'
    | 'kdc'
    | 'joined'
    | 'recommended';
  if (!['all', 'author', 'kdc', 'joined', 'recommended'].includes(filter)) {
    throw new CommunityServiceError(
      400,
      'INVALID_COMMUNITY_FILTER',
      '허용되지 않는 커뮤니티 필터입니다.'
    );
  }

  if (filter === 'joined' && (!viewerMemberId || viewerMemberId <= 0)) {
    throw new CommunityServiceError(
      401,
      'UNAUTHORIZED',
      '내가 가입한 커뮤니티를 조회하려면 로그인이 필요합니다.',
      '인증 필요'
    );
  }

  const sort = (options.sort?.trim() || 'popular') as 'popular' | 'active' | 'latest';
  if (!['popular', 'active', 'latest'].includes(sort)) {
    throw new CommunityServiceError(
      400,
      'INVALID_COMMUNITY_SORT',
      '허용되지 않는 커뮤니티 정렬 기준입니다.'
    );
  }

  const page = clampPositiveInt(options.page, 1, 1, 1000);
  const limit = clampPositiveInt(options.limit, 24, 1, 50);
  const qLower = options.q?.trim().toLowerCase() ?? '';
  const dbKdcFilter = options.kdc ? normalizeKdcToDbCode(options.kdc) : null;
  if (options.kdc && options.kdc.trim() && options.kdc.trim().toLowerCase() !== 'all' && !dbKdcFilter) {
    throw new CommunityServiceError(
      400,
      'INVALID_KDC_CODE',
      '유효하지 않은 KDC 분류 코드입니다.'
    );
  }

  let authorIdFilterSet: Set<number> | null = null;
  if (options.authorId !== undefined) {
    const parsedAuthorId = Number(options.authorId);
    if (!Number.isInteger(parsedAuthorId) || parsedAuthorId <= 0) {
      throw new CommunityServiceError(
        400,
        'INVALID_AUTHOR_ID',
        '유효하지 않은 작가 번호입니다.'
      );
    }
    const expanded = await resolveAuthorIdsForCommunityFilter(parsedAuthorId);
    authorIdFilterSet = new Set(expanded);
  }

  const [entries, joinedSet] = await Promise.all([
    loadCommunityDirectoryEntries(),
    getJoinedCommunityIdSet(viewerMemberId),
  ]);

  let hydratedEntries = entries.map((e) => ({
    ...e,
    community: {
      ...e.community,
      isJoinedByMe: joinedSet.has(e.community.communityId),
    },
  }));

  if (filter === 'recommended' && viewerMemberId && viewerMemberId > 0) {
    const signals = await fetchMemberCommunitySignals(viewerMemberId);
    const scored = scoreCommunityRecommendations({
      communities: hydratedEntries.map((e) => ({
        community: e.community,
        verifiedAuthorIds: e.verifiedAuthorIds,
      })),
      signals,
      includeJoined: true,
    });
    const recoByCid = new Map(
      scored.items.map((item) => [item.community.communityId, item])
    );
    hydratedEntries = hydratedEntries.map((e) => {
      const rec = recoByCid.get(e.community.communityId);
      return rec
        ? {
            ...e,
            community: rec.community,
          }
        : e;
    });
  }

  const filtered = hydratedEntries.filter((entry) => {
    const c = entry.community;
    if (filter === 'author' && c.communityType !== 'author') return false;
    if (filter === 'kdc' && c.communityType !== 'kdc') return false;
    if (filter === 'joined' && !c.isJoinedByMe) return false;
    if (dbKdcFilter && c.kdcRawCode !== dbKdcFilter) return false;
    if (authorIdFilterSet) {
      const matchesAuthor = entry.verifiedAuthorIds.some((id) =>
        authorIdFilterSet!.has(id)
      );
      if (!matchesAuthor) return false;
    }
    if (qLower) {
      const matchedText = entry.searchTermsLower.some((t) => t.includes(qLower));
      if (!matchedText) return false;
    }
    return true;
  });

  if (filter === 'recommended') {
    filtered.sort((a, b) => {
      const scoreA = a.community.recommendationScore ?? 0;
      const scoreB = b.community.recommendationScore ?? 0;
      if (Math.abs(scoreB - scoreA) > 1e-9) return scoreB - scoreA;
      return (
        b.community.memberCount - a.community.memberCount ||
        b.community.postCount - a.community.postCount
      );
    });
  } else if (sort === 'active') {
    filtered.sort(
      (a, b) =>
        b.community.postCount - a.community.postCount ||
        b.community.latestActivityAt.localeCompare(a.community.latestActivityAt) ||
        b.community.memberCount - a.community.memberCount
    );
  } else if (sort === 'latest') {
    filtered.sort(
      (a, b) =>
        b.community.latestActivityAt.localeCompare(a.community.latestActivityAt) ||
        Number(BigInt(b.community.communityId) - BigInt(a.community.communityId))
    );
  } else {
    filtered.sort(
      (a, b) =>
        b.community.memberCount - a.community.memberCount ||
        b.community.postCount - a.community.postCount ||
        Number(BigInt(a.community.communityId) - BigInt(b.community.communityId))
    );
  }

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;
  const items = filtered.slice(offset, offset + limit).map((e) => e.community);

  return {
    items,
    total,
    page: clampedPage,
    limit,
    totalPages,
    totalJoinedCount: joinedSet.size,
  };
}

export async function getCommunityDetail(
  rawCommunityId: unknown,
  viewerMemberId: number | null
): Promise<ApiCommunityDetailResponse> {
  const communityId = parsePositiveBigIntString(
    rawCommunityId,
    'INVALID_COMMUNITY_ID',
    '유효하지 않은 커뮤니티 번호입니다.'
  );

  const [entries, joinedSet] = await Promise.all([
    loadCommunityDirectoryEntries(),
    getJoinedCommunityIdSet(viewerMemberId),
  ]);

  const found = entries.find((e) => e.community.communityId === communityId);
  if (!found) {
    throw new CommunityServiceError(
      404,
      'COMMUNITY_NOT_FOUND',
      '요청하신 커뮤니티를 찾을 수 없습니다.',
      '조회 결과 없음'
    );
  }

  const community: ApiCommunity = {
    ...found.community,
    isJoinedByMe: joinedSet.has(communityId),
  };

  let author: ApiAuthor | null = null;
  if (community.canonicalAuthorId !== null) {
    const hydrated = await hydrateAuthorsByCanonicalIds([community.canonicalAuthorId]);
    author = hydrated[0] ?? null;
  }

  let popularKdcBooks: ApiBook[] = [];
  if (community.kdcRawCode) {
    popularKdcBooks = await fetchPopularBooks(community.kdcRawCode, 6);
  }

  return {
    community,
    author,
    popularKdcBooks,
  };
}

export async function listMyJoinedCommunities(
  memberId: number,
  options?: { page?: number; limit?: number }
): Promise<ApiPaginatedCommunitiesResponse> {
  const pool = getDbPool();
  const page = clampPositiveInt(options?.page, 1, 1, 1000);
  const limit = clampPositiveInt(options?.limit, 24, 1, 50);

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS total FROM community_members WHERE member_id = ?`,
    [memberId]
  );
  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  const [joinedRows] = await pool.query<(RowDataPacket & { cid: string })[]>(
    `SELECT CAST(community_id AS CHAR) AS cid
     FROM community_members
     WHERE member_id = ?
     ORDER BY joined_at DESC, community_id ASC
     LIMIT ? OFFSET ?`,
    [memberId, limit, offset]
  );

  const entries = await loadCommunityDirectoryEntries();
  const byId = new Map(entries.map((e) => [e.community.communityId, e.community]));
  const items: ApiCommunity[] = joinedRows
    .map((r) => byId.get(String(r.cid)))
    .filter((c): c is Omit<ApiCommunity, 'isJoinedByMe'> => Boolean(c))
    .map((c) => ({ ...c, isJoinedByMe: true }));

  return {
    items,
    total,
    page: clampedPage,
    limit,
    totalPages,
    totalJoinedCount: total,
  };
}

export async function getMemberCommunityRecommendations(
  memberId: number,
  options?: { limit?: number; includeJoined?: boolean }
): Promise<ApiCommunityRecommendationsResponse> {
  const limit = clampPositiveInt(options?.limit, 8, 1, 40);
  const includeJoined = options?.includeJoined === true;

  const [entries, signals] = await Promise.all([
    loadCommunityDirectoryEntries(),
    fetchMemberCommunitySignals(memberId),
  ]);

  const scored = scoreCommunityRecommendations({
    communities: entries.map((e) => ({
      community: {
        ...e.community,
        isJoinedByMe: signals.joinedCommunityIds.has(e.community.communityId),
      },
      verifiedAuthorIds: e.verifiedAuthorIds,
    })),
    signals,
    includeJoined,
  });

  return {
    items: scored.items.slice(0, limit),
    activeWeights: scored.activeWeights,
    baseWeights: { ...BASE_COMMUNITY_RECO_WEIGHTS },
    profileSummary: {
      favoriteAuthorCount: signals.favoriteAuthorIds.length,
      readBookCount: Object.values(signals.readKdcCounts).reduce((s, v) => s + v, 0),
      topGenres: scored.topGenres,
      hasPersonalizedSignals: scored.hasPersonalizedSignals,
    },
    algorithmNote: scored.hasPersonalizedSignals
      ? '선호 작가(40%)·대출 및 독서 기록 분야(35%)·읽은 작가(15%)·커뮤니티 활동성(10%)을 기준으로 추천합니다.'
      : '선호 작가나 독서 기록이 아직 적어 참여도와 활동량이 높은 인기 커뮤니티를 우선 추천합니다.',
  };
}

export async function joinCommunity(
  memberId: number,
  rawCommunityId: unknown
): Promise<{
  communityId: string;
  joined: boolean;
  alreadyJoined: boolean;
  memberCount: number;
}> {
  const communityId = parsePositiveBigIntString(
    rawCommunityId,
    'INVALID_COMMUNITY_ID',
    '유효하지 않은 커뮤니티 번호입니다.'
  );

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [comRows] = await conn.query<RowDataPacket[]>(
      `SELECT community_id FROM communities WHERE community_id = ? LIMIT 1`,
      [communityId]
    );
    if (comRows.length === 0) {
      throw new CommunityServiceError(
        404,
        'COMMUNITY_NOT_FOUND',
        '가입할 커뮤니티를 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    let alreadyJoined = false;
    try {
      await conn.query(
        `INSERT INTO community_members (community_id, member_id)
         VALUES (?, ?)`,
        [communityId, memberId]
      );
    } catch (insertErr) {
      const dbErr = insertErr as { code?: string };
      if (dbErr?.code === 'ER_DUP_ENTRY') {
        alreadyJoined = true;
      } else {
        throw insertErr;
      }
    }

    const [cntRows] = await conn.query<(RowDataPacket & { cnt: number })[]>(
      `SELECT COUNT(*) AS cnt FROM community_members WHERE community_id = ?`,
      [communityId]
    );

    await conn.commit();
    invalidateCommunityDirectoryCache();

    return {
      communityId,
      joined: true,
      alreadyJoined,
      memberCount: Number(cntRows[0]?.cnt ?? 0),
    };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function leaveCommunity(
  memberId: number,
  rawCommunityId: unknown
): Promise<{
  communityId: string;
  joined: boolean;
  memberCount: number;
}> {
  const communityId = parsePositiveBigIntString(
    rawCommunityId,
    'INVALID_COMMUNITY_ID',
    '유효하지 않은 커뮤니티 번호입니다.'
  );

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [comRows] = await conn.query<RowDataPacket[]>(
      `SELECT community_id FROM communities WHERE community_id = ? LIMIT 1`,
      [communityId]
    );
    if (comRows.length === 0) {
      throw new CommunityServiceError(
        404,
        'COMMUNITY_NOT_FOUND',
        '탈퇴할 커뮤니티를 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    await conn.query(
      `DELETE FROM community_members WHERE community_id = ? AND member_id = ?`,
      [communityId, memberId]
    );

    const [cntRows] = await conn.query<(RowDataPacket & { cnt: number })[]>(
      `SELECT COUNT(*) AS cnt FROM community_members WHERE community_id = ?`,
      [communityId]
    );

    await conn.commit();
    invalidateCommunityDirectoryCache();

    return {
      communityId,
      joined: false,
      memberCount: Number(cntRows[0]?.cnt ?? 0),
    };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

// ---------- Posts Hydration, Feed, Detail, CRUD & Likes ----------

async function fetchBooksMapByIsbns(
  isbns: string[],
  conn?: PoolConnection
): Promise<Map<string, ApiBook>> {
  const map = new Map<string, ApiBook>();
  const uniqueIsbns = Array.from(new Set(isbns.filter(Boolean)));
  if (uniqueIsbns.length === 0) return map;

  const executor = conn ?? getDbPool();
  const placeholders = uniqueIsbns.map(() => '?').join(', ');

  const [rows] = await executor.query<BookJoinedRow[]>(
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

  const hydrated = await hydrateBooksWithAuthors(rows);
  for (const b of hydrated) {
    map.set(b.isbn, b);
  }
  return map;
}

async function hydratePostRows(
  rows: PostRow[],
  viewerMemberId: number | null,
  conn?: PoolConnection
): Promise<ApiCommunityPost[]> {
  if (rows.length === 0) return [];

  const executor = conn ?? getDbPool();
  const postIds = rows.map((r) => String(r.post_id_str));
  const isbns = rows
    .map((r) => r.recommended_isbn)
    .filter((isbn): isbn is string => Boolean(isbn && isbn.trim()));

  const [bookMap, likedSet] = await Promise.all([
    fetchBooksMapByIsbns(isbns, conn),
    (async () => {
      if (!viewerMemberId || viewerMemberId <= 0) return new Set<string>();
      const placeholders = postIds.map(() => '?').join(', ');
      const [likedRows] = await executor.query<(RowDataPacket & { pid: string })[]>(
        `SELECT CAST(post_id AS CHAR) AS pid
         FROM post_likes
         WHERE member_id = ? AND post_id IN (${placeholders})`,
        [viewerMemberId, ...postIds]
      );
      return new Set(likedRows.map((r) => String(r.pid)));
    })(),
  ]);

  return rows.map((row) => {
    const postId = String(row.post_id_str);
    const communityId = String(row.community_id_str);
    const ownerId = Number(row.member_id);
    const rawKdc = row.community_kdc_code ? row.community_kdc_code.trim() : null;
    const rawAuthorId =
      row.community_author_id !== null && row.community_author_id !== undefined
        ? Number(row.community_author_id)
        : null;
    const recIsbn = row.recommended_isbn ? row.recommended_isbn.trim() : null;

    return {
      postId,
      communityId,
      communityName: row.community_name,
      communityType: classifyCommunityType(rawAuthorId, rawKdc),
      communityKdcCode: mapDbKdcToUiCode(rawKdc),
      communityAuthorId: rawAuthorId,
      memberId: ownerId,
      authorNickname: row.author_nickname,
      isOwner: viewerMemberId !== null && viewerMemberId === ownerId,
      isDemoVirtualUser: Number(row.has_account) === 0,
      title: row.title,
      content: row.content,
      recommendedIsbn: recIsbn,
      recommendedBook: recIsbn ? bookMap.get(recIsbn) ?? null : null,
      likeCount: Number(row.like_cnt ?? 0),
      commentCount: Number(row.comment_cnt ?? 0),
      isLikedByMe: likedSet.has(postId),
      createdAt: row.created_at_str,
    };
  });
}

async function fetchSinglePostById(
  postId: string,
  viewerMemberId: number | null,
  conn?: PoolConnection
): Promise<ApiCommunityPost | null> {
  const executor = conn ?? getDbPool();
  const [rows] = await executor.query<PostRow[]>(
    `SELECT CAST(p.post_id AS CHAR) AS post_id_str,
            CAST(p.community_id AS CHAR) AS community_id_str,
            c.community_name,
            c.author_id AS community_author_id,
            c.kdc_code AS community_kdc_code,
            p.member_id,
            m.nickname AS author_nickname,
            CASE WHEN ma.member_id IS NULL THEN 0 ELSE 1 END AS has_account,
            p.title,
            p.content,
            p.recommended_isbn,
            (SELECT COUNT(*) FROM post_likes pl WHERE pl.post_id = p.post_id) AS like_cnt,
            (SELECT COUNT(*) FROM comments cm WHERE cm.post_id = p.post_id) AS comment_cnt,
            DATE_FORMAT(p.created_at, '%Y-%m-%d %H:%i:%s') AS created_at_str
     FROM posts p
     INNER JOIN communities c ON c.community_id = p.community_id
     INNER JOIN members m ON m.member_id = p.member_id
     LEFT JOIN member_accounts ma ON ma.member_id = p.member_id
     WHERE p.post_id = ?
     LIMIT 1`,
    [postId]
  );

  if (rows.length === 0) return null;
  const hydrated = await hydratePostRows(rows, viewerMemberId, conn);
  return hydrated[0] ?? null;
}

export async function listPosts(
  options: {
    communityId?: string;
    joinedOnly?: boolean;
    q?: string;
    sort?: string;
    page?: number;
    limit?: number;
  },
  viewerMemberId: number | null
): Promise<ApiPaginatedPostsResponse> {
  const pool = getDbPool();
  const page = clampPositiveInt(options.page, 1, 1, 1000);
  const limit = clampPositiveInt(options.limit, 12, 1, 30);
  const sort = options.sort === 'popular' ? 'popular' : 'latest';

  if (options.joinedOnly && (!viewerMemberId || viewerMemberId <= 0)) {
    throw new CommunityServiceError(
      401,
      'UNAUTHORIZED',
      '가입한 커뮤니티 게시글 피드를 조회하려면 로그인이 필요합니다.',
      '인증 필요'
    );
  }

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (options.communityId && options.communityId.trim() && options.communityId.trim() !== 'all') {
    const communityId = parsePositiveBigIntString(
      options.communityId,
      'INVALID_COMMUNITY_ID',
      '유효하지 않은 커뮤니티 번호입니다.'
    );
    conditions.push('p.community_id = ?');
    params.push(communityId);
  }

  if (options.joinedOnly && viewerMemberId) {
    conditions.push(
      `EXISTS (
        SELECT 1 FROM community_members cm_filter
        WHERE cm_filter.community_id = p.community_id
          AND cm_filter.member_id = ?
      )`
    );
    params.push(viewerMemberId);
  }

  const q = options.q?.trim();
  if (q) {
    const escaped = `%${escapeLikePattern(q)}%`;
    conditions.push(
      `(
        p.title LIKE ? ESCAPE '\\\\'
        OR p.content LIKE ? ESCAPE '\\\\'
        OR m.nickname LIKE ? ESCAPE '\\\\'
        OR c.community_name LIKE ? ESCAPE '\\\\'
        OR COALESCE(b.title, '') LIKE ? ESCAPE '\\\\'
      )`
    );
    params.push(escaped, escaped, escaped, escaped, escaped);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const joinBookForCount = q ? 'LEFT JOIN books b ON b.isbn13 = p.recommended_isbn' : '';

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS total
     FROM posts p
     INNER JOIN communities c ON c.community_id = p.community_id
     INNER JOIN members m ON m.member_id = p.member_id
     ${joinBookForCount}
     ${whereSql}`,
    params
  );

  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  const orderBySql =
    sort === 'popular'
      ? 'like_cnt DESC, p.created_at DESC, p.post_id DESC'
      : 'p.created_at DESC, p.post_id DESC';

  const [rows] = await pool.query<PostRow[]>(
    `SELECT CAST(p.post_id AS CHAR) AS post_id_str,
            CAST(p.community_id AS CHAR) AS community_id_str,
            c.community_name,
            c.author_id AS community_author_id,
            c.kdc_code AS community_kdc_code,
            p.member_id,
            m.nickname AS author_nickname,
            CASE WHEN ma.member_id IS NULL THEN 0 ELSE 1 END AS has_account,
            p.title,
            p.content,
            p.recommended_isbn,
            COALESCE(pl_agg.like_cnt, 0) AS like_cnt,
            COALESCE(cm_agg.comment_cnt, 0) AS comment_cnt,
            DATE_FORMAT(p.created_at, '%Y-%m-%d %H:%i:%s') AS created_at_str
     FROM posts p
     INNER JOIN communities c ON c.community_id = p.community_id
     INNER JOIN members m ON m.member_id = p.member_id
     LEFT JOIN member_accounts ma ON ma.member_id = p.member_id
     LEFT JOIN books b ON b.isbn13 = p.recommended_isbn
     LEFT JOIN (
       SELECT post_id, COUNT(*) AS like_cnt
       FROM post_likes
       GROUP BY post_id
     ) pl_agg ON pl_agg.post_id = p.post_id
     LEFT JOIN (
       SELECT post_id, COUNT(*) AS comment_cnt
       FROM comments
       GROUP BY post_id
     ) cm_agg ON cm_agg.post_id = p.post_id
     ${whereSql}
     ORDER BY ${orderBySql}
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const items = await hydratePostRows(rows, viewerMemberId);

  return {
    items,
    total,
    page: clampedPage,
    limit,
    totalPages,
  };
}

export async function listCommunityPosts(
  rawCommunityId: unknown,
  options: {
    q?: string;
    sort?: string;
    page?: number;
    limit?: number;
  },
  viewerMemberId: number | null
): Promise<ApiPaginatedPostsResponse> {
  const communityId = parsePositiveBigIntString(
    rawCommunityId,
    'INVALID_COMMUNITY_ID',
    '유효하지 않은 커뮤니티 번호입니다.'
  );

  const pool = getDbPool();
  const [comRows] = await pool.query<RowDataPacket[]>(
    `SELECT community_id FROM communities WHERE community_id = ? LIMIT 1`,
    [communityId]
  );
  if (comRows.length === 0) {
    throw new CommunityServiceError(
      404,
      'COMMUNITY_NOT_FOUND',
      '요청하신 커뮤니티를 찾을 수 없습니다.',
      '조회 결과 없음'
    );
  }

  return listPosts({ ...options, communityId }, viewerMemberId);
}

export async function getPostDetail(
  rawPostId: unknown,
  viewerMemberId: number | null
): Promise<ApiPostDetailResponse> {
  const postId = parsePositiveBigIntString(
    rawPostId,
    'INVALID_POST_ID',
    '유효하지 않은 게시글 번호입니다.'
  );

  const post = await fetchSinglePostById(postId, viewerMemberId);
  if (!post) {
    throw new CommunityServiceError(
      404,
      'POST_NOT_FOUND',
      '요청하신 게시글을 찾을 수 없거나 삭제되었습니다.',
      '조회 결과 없음'
    );
  }

  const [entries, joinedSet] = await Promise.all([
    loadCommunityDirectoryEntries(),
    getJoinedCommunityIdSet(viewerMemberId),
  ]);
  const foundCommunity = entries.find((e) => e.community.communityId === post.communityId);

  const community: ApiCommunity = foundCommunity
    ? {
        ...foundCommunity.community,
        isJoinedByMe: joinedSet.has(post.communityId),
      }
    : {
        communityId: post.communityId,
        communityName: post.communityName,
        description: null,
        communityType: post.communityType,
        authorId: post.communityAuthorId,
        canonicalAuthorId: post.communityAuthorId,
        canonicalAuthorName: null,
        authorName: null,
        authorityId: null,
        identityStatus: null,
        authorBookCount: null,
        authorTotalLoans: null,
        kdcCode: post.communityKdcCode,
        kdcRawCode: null,
        kdcName: null,
        representativeColor: '#D5E7F5',
        memberCount: 0,
        postCount: 0,
        latestActivityAt: post.createdAt,
        createdAt: post.createdAt,
        isJoinedByMe: joinedSet.has(post.communityId),
      };

  return { post, community };
}

export async function createCommunityPost(
  memberId: number,
  rawCommunityId: unknown,
  payload: {
    title: unknown;
    content: unknown;
    recommendedIsbn?: unknown;
  }
): Promise<ApiCommunityPost> {
  const communityId = parsePositiveBigIntString(
    rawCommunityId,
    'INVALID_COMMUNITY_ID',
    '유효하지 않은 커뮤니티 번호입니다.'
  );
  const title = validatePostTitle(payload.title);
  const content = validatePostContent(payload.content);
  const recommendedIsbn = validateOptionalRecommendedIsbn(payload.recommendedIsbn);

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [comRows] = await conn.query<RowDataPacket[]>(
      `SELECT community_id FROM communities WHERE community_id = ? LIMIT 1`,
      [communityId]
    );
    if (comRows.length === 0) {
      throw new CommunityServiceError(
        404,
        'COMMUNITY_NOT_FOUND',
        '게시글을 작성할 커뮤니티를 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    const [memberRows] = await conn.query<RowDataPacket[]>(
      `SELECT 1
       FROM community_members
       WHERE community_id = ? AND member_id = ?
       FOR UPDATE`,
      [communityId, memberId]
    );
    if (memberRows.length === 0) {
      throw new CommunityServiceError(
        403,
        'COMMUNITY_MEMBERSHIP_REQUIRED',
        '가입한 커뮤니티에만 게시글을 작성할 수 있습니다. 먼저 커뮤니티에 가입해 주세요.',
        '권한 오류'
      );
    }

    if (recommendedIsbn) {
      const [bookRows] = await conn.query<RowDataPacket[]>(
        `SELECT isbn13 FROM books WHERE isbn13 = ? LIMIT 1`,
        [recommendedIsbn]
      );
      if (bookRows.length === 0) {
        throw new CommunityServiceError(
          404,
          'BOOK_NOT_FOUND',
          '첨부한 추천 도서(ISBN13)를 도서관 장서에서 찾을 수 없습니다.',
          '조회 결과 없음'
        );
      }
    }

    await conn.query(
      `INSERT INTO posts (community_id, member_id, title, content, recommended_isbn)
       VALUES (?, ?, ?, ?, ?)`,
      [communityId, memberId, title, content, recommendedIsbn]
    );

    const [idRows] = await conn.query<(RowDataPacket & { id_str: string })[]>(
      `SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id_str`
    );
    const createdId = parsePositiveBigIntString(
      idRows[0]?.id_str,
      'POST_CREATE_FAILED',
      '게시글 등록 후 식별자를 확인하지 못했습니다.'
    );

    const created = await fetchSinglePostById(createdId, memberId, conn);
    await conn.commit();
    invalidateCommunityDirectoryCache();

    if (!created) {
      throw new CommunityServiceError(
        500,
        'POST_CREATE_FAILED',
        '게시글을 저장했으나 조회에 실패했습니다.',
        '서버 오류'
      );
    }
    return created;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function updateCommunityPost(
  memberId: number,
  rawPostId: unknown,
  payload: {
    title?: unknown;
    content?: unknown;
    recommendedIsbn?: unknown;
  }
): Promise<ApiCommunityPost> {
  const postId = parsePositiveBigIntString(
    rawPostId,
    'INVALID_POST_ID',
    '유효하지 않은 게시글 번호입니다.'
  );

  const hasTitle = payload.title !== undefined;
  const hasContent = payload.content !== undefined;
  const hasIsbn = payload.recommendedIsbn !== undefined;

  if (!hasTitle && !hasContent && !hasIsbn) {
    throw new CommunityServiceError(
      400,
      'NO_UPDATE_FIELDS',
      '수정할 제목, 본문 또는 추천 도서를 지정해 주세요.'
    );
  }

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query<
      (RowDataPacket & {
        member_id: number;
        title: string;
        content: string;
        recommended_isbn: string | null;
      })[]
    >(
      `SELECT member_id, title, content, recommended_isbn
       FROM posts
       WHERE post_id = ?
       FOR UPDATE`,
      [postId]
    );

    if (existingRows.length === 0) {
      throw new CommunityServiceError(
        404,
        'POST_NOT_FOUND',
        '수정할 게시글을 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    const existing = existingRows[0];
    if (Number(existing.member_id) !== memberId) {
      throw new CommunityServiceError(
        403,
        'FORBIDDEN_POST_ACCESS',
        '본인이 작성한 게시글만 수정할 수 있습니다.',
        '권한 오류'
      );
    }

    const nextTitle = hasTitle ? validatePostTitle(payload.title) : existing.title;
    const nextContent = hasContent ? validatePostContent(payload.content) : existing.content;
    const nextIsbn = hasIsbn
      ? validateOptionalRecommendedIsbn(payload.recommendedIsbn)
      : existing.recommended_isbn;

    if (hasIsbn && nextIsbn) {
      const [bookRows] = await conn.query<RowDataPacket[]>(
        `SELECT isbn13 FROM books WHERE isbn13 = ? LIMIT 1`,
        [nextIsbn]
      );
      if (bookRows.length === 0) {
        throw new CommunityServiceError(
          404,
          'BOOK_NOT_FOUND',
          '첨부한 추천 도서(ISBN13)를 도서관 장서에서 찾을 수 없습니다.',
          '조회 결과 없음'
        );
      }
    }

    // Ownership allows editing even after leaving the community; community_id is never modified.
    await conn.query(
      `UPDATE posts
       SET title = ?, content = ?, recommended_isbn = ?
       WHERE post_id = ? AND member_id = ?`,
      [nextTitle, nextContent, nextIsbn, postId, memberId]
    );

    const updated = await fetchSinglePostById(postId, memberId, conn);
    await conn.commit();

    if (!updated) {
      throw new CommunityServiceError(
        500,
        'POST_UPDATE_FAILED',
        '게시글 수정 후 조회에 실패했습니다.',
        '서버 오류'
      );
    }
    return updated;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function deleteCommunityPost(
  memberId: number,
  rawPostId: unknown
): Promise<{ deletedPostId: string }> {
  const postId = parsePositiveBigIntString(
    rawPostId,
    'INVALID_POST_ID',
    '유효하지 않은 게시글 번호입니다.'
  );

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query<(RowDataPacket & { member_id: number })[]>(
      `SELECT member_id FROM posts WHERE post_id = ? FOR UPDATE`,
      [postId]
    );

    if (existingRows.length === 0) {
      throw new CommunityServiceError(
        404,
        'POST_NOT_FOUND',
        '삭제할 게시글을 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    if (Number(existingRows[0].member_id) !== memberId) {
      throw new CommunityServiceError(
        403,
        'FORBIDDEN_POST_ACCESS',
        '본인이 작성한 게시글만 삭제할 수 있습니다.',
        '권한 오류'
      );
    }

    await conn.query(`DELETE FROM post_likes WHERE post_id = ?`, [postId]);
    await conn.query(`DELETE FROM comments WHERE post_id = ?`, [postId]);
    await conn.query(`DELETE FROM posts WHERE post_id = ? AND member_id = ?`, [
      postId,
      memberId,
    ]);

    await conn.commit();
    invalidateCommunityDirectoryCache();

    return { deletedPostId: postId };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

// ---------- Comments CRUD ----------

function mapCommentRow(row: CommentRow, viewerMemberId: number | null): ApiPostComment {
  const ownerId = Number(row.member_id);
  return {
    commentId: String(row.comment_id_str),
    postId: String(row.post_id_str),
    memberId: ownerId,
    authorNickname: row.author_nickname,
    isOwner: viewerMemberId !== null && viewerMemberId === ownerId,
    isDemoVirtualUser: Number(row.has_account) === 0,
    content: row.content,
    createdAt: row.created_at_str,
  };
}

export async function listPostComments(
  rawPostId: unknown,
  options: { page?: number; limit?: number },
  viewerMemberId: number | null
): Promise<ApiPaginatedCommentsResponse> {
  const postId = parsePositiveBigIntString(
    rawPostId,
    'INVALID_POST_ID',
    '유효하지 않은 게시글 번호입니다.'
  );
  const page = clampPositiveInt(options.page, 1, 1, 1000);
  const limit = clampPositiveInt(options.limit, 20, 1, 50);

  const pool = getDbPool();
  const [postRows] = await pool.query<RowDataPacket[]>(
    `SELECT post_id FROM posts WHERE post_id = ? LIMIT 1`,
    [postId]
  );
  if (postRows.length === 0) {
    throw new CommunityServiceError(
      404,
      'POST_NOT_FOUND',
      '요청하신 게시글을 찾을 수 없습니다.',
      '조회 결과 없음'
    );
  }

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS total FROM comments WHERE post_id = ?`,
    [postId]
  );
  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  const [rows] = await pool.query<CommentRow[]>(
    `SELECT CAST(cm.comment_id AS CHAR) AS comment_id_str,
            CAST(cm.post_id AS CHAR) AS post_id_str,
            cm.member_id,
            m.nickname AS author_nickname,
            CASE WHEN ma.member_id IS NULL THEN 0 ELSE 1 END AS has_account,
            cm.content,
            DATE_FORMAT(cm.created_at, '%Y-%m-%d %H:%i:%s') AS created_at_str
     FROM comments cm
     INNER JOIN members m ON m.member_id = cm.member_id
     LEFT JOIN member_accounts ma ON ma.member_id = cm.member_id
     WHERE cm.post_id = ?
     ORDER BY cm.created_at ASC, cm.comment_id ASC
     LIMIT ? OFFSET ?`,
    [postId, limit, offset]
  );

  return {
    items: rows.map((r) => mapCommentRow(r, viewerMemberId)),
    total,
    page: clampedPage,
    limit,
    totalPages,
  };
}

export async function createPostComment(
  memberId: number,
  rawPostId: unknown,
  payload: { content: unknown }
): Promise<ApiPostComment> {
  const postId = parsePositiveBigIntString(
    rawPostId,
    'INVALID_POST_ID',
    '유효하지 않은 게시글 번호입니다.'
  );
  const content = validateCommentContent(payload.content);

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [postRows] = await conn.query<(RowDataPacket & { community_id_str: string })[]>(
      `SELECT CAST(community_id AS CHAR) AS community_id_str
       FROM posts
       WHERE post_id = ?
       LIMIT 1`,
      [postId]
    );
    if (postRows.length === 0) {
      throw new CommunityServiceError(
        404,
        'POST_NOT_FOUND',
        '댓글을 작성할 게시글을 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    const communityId = String(postRows[0].community_id_str);
    const [memberRows] = await conn.query<RowDataPacket[]>(
      `SELECT 1
       FROM community_members
       WHERE community_id = ? AND member_id = ?
       FOR UPDATE`,
      [communityId, memberId]
    );
    if (memberRows.length === 0) {
      throw new CommunityServiceError(
        403,
        'COMMUNITY_MEMBERSHIP_REQUIRED',
        '가입한 커뮤니티의 게시글에만 댓글을 작성할 수 있습니다. 먼저 커뮤니티에 가입해 주세요.',
        '권한 오류'
      );
    }

    await conn.query(
      `INSERT INTO comments (post_id, member_id, content)
       VALUES (?, ?, ?)`,
      [postId, memberId, content]
    );

    const [idRows] = await conn.query<(RowDataPacket & { id_str: string })[]>(
      `SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id_str`
    );
    const createdId = parsePositiveBigIntString(
      idRows[0]?.id_str,
      'COMMENT_CREATE_FAILED',
      '댓글 등록 후 식별자를 확인하지 못했습니다.'
    );

    const [createdRows] = await conn.query<CommentRow[]>(
      `SELECT CAST(cm.comment_id AS CHAR) AS comment_id_str,
              CAST(cm.post_id AS CHAR) AS post_id_str,
              cm.member_id,
              m.nickname AS author_nickname,
              CASE WHEN ma.member_id IS NULL THEN 0 ELSE 1 END AS has_account,
              cm.content,
              DATE_FORMAT(cm.created_at, '%Y-%m-%d %H:%i:%s') AS created_at_str
       FROM comments cm
       INNER JOIN members m ON m.member_id = cm.member_id
       LEFT JOIN member_accounts ma ON ma.member_id = cm.member_id
       WHERE cm.comment_id = ?
       LIMIT 1`,
      [createdId]
    );

    await conn.commit();

    if (createdRows.length === 0) {
      throw new CommunityServiceError(
        500,
        'COMMENT_CREATE_FAILED',
        '댓글을 저장했으나 조회에 실패했습니다.',
        '서버 오류'
      );
    }
    return mapCommentRow(createdRows[0], memberId);
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function updatePostComment(
  memberId: number,
  rawCommentId: unknown,
  payload: { content: unknown }
): Promise<ApiPostComment> {
  const commentId = parsePositiveBigIntString(
    rawCommentId,
    'INVALID_COMMENT_ID',
    '유효하지 않은 댓글 번호입니다.'
  );
  const content = validateCommentContent(payload.content);

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query<(RowDataPacket & { member_id: number })[]>(
      `SELECT member_id FROM comments WHERE comment_id = ? FOR UPDATE`,
      [commentId]
    );

    if (existingRows.length === 0) {
      throw new CommunityServiceError(
        404,
        'COMMENT_NOT_FOUND',
        '수정할 댓글을 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    if (Number(existingRows[0].member_id) !== memberId) {
      throw new CommunityServiceError(
        403,
        'FORBIDDEN_COMMENT_ACCESS',
        '본인이 작성한 댓글만 수정할 수 있습니다.',
        '권한 오류'
      );
    }

    await conn.query(
      `UPDATE comments SET content = ? WHERE comment_id = ? AND member_id = ?`,
      [content, commentId, memberId]
    );

    const [updatedRows] = await conn.query<CommentRow[]>(
      `SELECT CAST(cm.comment_id AS CHAR) AS comment_id_str,
              CAST(cm.post_id AS CHAR) AS post_id_str,
              cm.member_id,
              m.nickname AS author_nickname,
              CASE WHEN ma.member_id IS NULL THEN 0 ELSE 1 END AS has_account,
              cm.content,
              DATE_FORMAT(cm.created_at, '%Y-%m-%d %H:%i:%s') AS created_at_str
       FROM comments cm
       INNER JOIN members m ON m.member_id = cm.member_id
       LEFT JOIN member_accounts ma ON ma.member_id = cm.member_id
       WHERE cm.comment_id = ?
       LIMIT 1`,
      [commentId]
    );

    await conn.commit();

    if (updatedRows.length === 0) {
      throw new CommunityServiceError(
        500,
        'COMMENT_UPDATE_FAILED',
        '댓글 수정 후 조회에 실패했습니다.',
        '서버 오류'
      );
    }
    return mapCommentRow(updatedRows[0], memberId);
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function deletePostComment(
  memberId: number,
  rawCommentId: unknown
): Promise<{ deletedCommentId: string; postId: string }> {
  const commentId = parsePositiveBigIntString(
    rawCommentId,
    'INVALID_COMMENT_ID',
    '유효하지 않은 댓글 번호입니다.'
  );

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query<
      (RowDataPacket & { member_id: number; post_id_str: string })[]
    >(
      `SELECT member_id, CAST(post_id AS CHAR) AS post_id_str
       FROM comments
       WHERE comment_id = ?
       FOR UPDATE`,
      [commentId]
    );

    if (existingRows.length === 0) {
      throw new CommunityServiceError(
        404,
        'COMMENT_NOT_FOUND',
        '삭제할 댓글을 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    if (Number(existingRows[0].member_id) !== memberId) {
      throw new CommunityServiceError(
        403,
        'FORBIDDEN_COMMENT_ACCESS',
        '본인이 작성한 댓글만 삭제할 수 있습니다.',
        '권한 오류'
      );
    }

    const postId = String(existingRows[0].post_id_str);
    await conn.query(`DELETE FROM comments WHERE comment_id = ? AND member_id = ?`, [
      commentId,
      memberId,
    ]);

    await conn.commit();
    return { deletedCommentId: commentId, postId };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

// ---------- Post Likes (Login Required; Community Membership NOT Required) ----------

export async function putPostLike(
  memberId: number,
  rawPostId: unknown
): Promise<{ postId: string; liked: boolean; likeCount: number }> {
  const postId = parsePositiveBigIntString(
    rawPostId,
    'INVALID_POST_ID',
    '유효하지 않은 게시글 번호입니다.'
  );

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [postRows] = await conn.query<RowDataPacket[]>(
      `SELECT post_id FROM posts WHERE post_id = ? LIMIT 1`,
      [postId]
    );
    if (postRows.length === 0) {
      throw new CommunityServiceError(
        404,
        'POST_NOT_FOUND',
        '공감할 게시글을 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    try {
      await conn.query(
        `INSERT INTO post_likes (post_id, member_id) VALUES (?, ?)`,
        [postId, memberId]
      );
    } catch (insertErr) {
      const dbErr = insertErr as { code?: string };
      if (dbErr?.code !== 'ER_DUP_ENTRY') {
        throw insertErr;
      }
    }

    const [cntRows] = await conn.query<(RowDataPacket & { cnt: number })[]>(
      `SELECT COUNT(*) AS cnt FROM post_likes WHERE post_id = ?`,
      [postId]
    );

    await conn.commit();
    return {
      postId,
      liked: true,
      likeCount: Number(cntRows[0]?.cnt ?? 0),
    };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function deletePostLike(
  memberId: number,
  rawPostId: unknown
): Promise<{ postId: string; liked: boolean; likeCount: number }> {
  const postId = parsePositiveBigIntString(
    rawPostId,
    'INVALID_POST_ID',
    '유효하지 않은 게시글 번호입니다.'
  );

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [postRows] = await conn.query<RowDataPacket[]>(
      `SELECT post_id FROM posts WHERE post_id = ? LIMIT 1`,
      [postId]
    );
    if (postRows.length === 0) {
      throw new CommunityServiceError(
        404,
        'POST_NOT_FOUND',
        '공감을 취소할 게시글을 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    await conn.query(
      `DELETE FROM post_likes WHERE post_id = ? AND member_id = ?`,
      [postId, memberId]
    );

    const [cntRows] = await conn.query<(RowDataPacket & { cnt: number })[]>(
      `SELECT COUNT(*) AS cnt FROM post_likes WHERE post_id = ?`,
      [postId]
    );

    await conn.commit();
    return {
      postId,
      liked: false,
      likeCount: Number(cntRows[0]?.cnt ?? 0),
    };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

// ---------- Member Activity Lists (My Posts, My Comments, My Liked Posts) ----------

export async function listMyPosts(
  memberId: number,
  options?: { page?: number; limit?: number }
): Promise<ApiPaginatedPostsResponse> {
  const pool = getDbPool();
  const page = clampPositiveInt(options?.page, 1, 1, 1000);
  const limit = clampPositiveInt(options?.limit, 15, 1, 50);

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS total FROM posts WHERE member_id = ?`,
    [memberId]
  );
  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  const [rows] = await pool.query<PostRow[]>(
    `SELECT CAST(p.post_id AS CHAR) AS post_id_str,
            CAST(p.community_id AS CHAR) AS community_id_str,
            c.community_name,
            c.author_id AS community_author_id,
            c.kdc_code AS community_kdc_code,
            p.member_id,
            m.nickname AS author_nickname,
            CASE WHEN ma.member_id IS NULL THEN 0 ELSE 1 END AS has_account,
            p.title,
            p.content,
            p.recommended_isbn,
            COALESCE(pl_agg.like_cnt, 0) AS like_cnt,
            COALESCE(cm_agg.comment_cnt, 0) AS comment_cnt,
            DATE_FORMAT(p.created_at, '%Y-%m-%d %H:%i:%s') AS created_at_str
     FROM posts p
     INNER JOIN communities c ON c.community_id = p.community_id
     INNER JOIN members m ON m.member_id = p.member_id
     LEFT JOIN member_accounts ma ON ma.member_id = p.member_id
     LEFT JOIN (
       SELECT post_id, COUNT(*) AS like_cnt
       FROM post_likes
       GROUP BY post_id
     ) pl_agg ON pl_agg.post_id = p.post_id
     LEFT JOIN (
       SELECT post_id, COUNT(*) AS comment_cnt
       FROM comments
       GROUP BY post_id
     ) cm_agg ON cm_agg.post_id = p.post_id
     WHERE p.member_id = ?
     ORDER BY p.created_at DESC, p.post_id DESC
     LIMIT ? OFFSET ?`,
    [memberId, limit, offset]
  );

  const items = await hydratePostRows(rows, memberId);
  return { items, total, page: clampedPage, limit, totalPages };
}

export async function listMyComments(
  memberId: number,
  options?: { page?: number; limit?: number }
): Promise<ApiPaginatedMyCommentsResponse> {
  const pool = getDbPool();
  const page = clampPositiveInt(options?.page, 1, 1, 1000);
  const limit = clampPositiveInt(options?.limit, 15, 1, 50);

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS total FROM comments WHERE member_id = ?`,
    [memberId]
  );
  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  const [rows] = await pool.query<MyCommentRow[]>(
    `SELECT CAST(cm.comment_id AS CHAR) AS comment_id_str,
            CAST(cm.post_id AS CHAR) AS post_id_str,
            cm.member_id,
            m.nickname AS author_nickname,
            CASE WHEN ma.member_id IS NULL THEN 0 ELSE 1 END AS has_account,
            cm.content,
            DATE_FORMAT(cm.created_at, '%Y-%m-%d %H:%i:%s') AS created_at_str,
            p.title AS post_title,
            CAST(c.community_id AS CHAR) AS community_id_str,
            c.community_name
     FROM comments cm
     INNER JOIN posts p ON p.post_id = cm.post_id
     INNER JOIN communities c ON c.community_id = p.community_id
     INNER JOIN members m ON m.member_id = cm.member_id
     LEFT JOIN member_accounts ma ON ma.member_id = cm.member_id
     WHERE cm.member_id = ?
     ORDER BY cm.created_at DESC, cm.comment_id DESC
     LIMIT ? OFFSET ?`,
    [memberId, limit, offset]
  );

  const items: ApiMyCommentItem[] = rows.map((row) => ({
    ...mapCommentRow(row, memberId),
    postTitle: row.post_title,
    communityId: String(row.community_id_str),
    communityName: row.community_name,
  }));

  return { items, total, page: clampedPage, limit, totalPages };
}

export async function listMyLikedPosts(
  memberId: number,
  options?: { page?: number; limit?: number }
): Promise<ApiPaginatedPostsResponse> {
  const pool = getDbPool();
  const page = clampPositiveInt(options?.page, 1, 1, 1000);
  const limit = clampPositiveInt(options?.limit, 15, 1, 50);

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS total FROM post_likes WHERE member_id = ?`,
    [memberId]
  );
  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  const [rows] = await pool.query<PostRow[]>(
    `SELECT CAST(p.post_id AS CHAR) AS post_id_str,
            CAST(p.community_id AS CHAR) AS community_id_str,
            c.community_name,
            c.author_id AS community_author_id,
            c.kdc_code AS community_kdc_code,
            p.member_id,
            m.nickname AS author_nickname,
            CASE WHEN ma.member_id IS NULL THEN 0 ELSE 1 END AS has_account,
            p.title,
            p.content,
            p.recommended_isbn,
            COALESCE(pl_agg.like_cnt, 0) AS like_cnt,
            COALESCE(cm_agg.comment_cnt, 0) AS comment_cnt,
            DATE_FORMAT(p.created_at, '%Y-%m-%d %H:%i:%s') AS created_at_str
     FROM post_likes my_pl
     INNER JOIN posts p ON p.post_id = my_pl.post_id
     INNER JOIN communities c ON c.community_id = p.community_id
     INNER JOIN members m ON m.member_id = p.member_id
     LEFT JOIN member_accounts ma ON ma.member_id = p.member_id
     LEFT JOIN (
       SELECT post_id, COUNT(*) AS like_cnt
       FROM post_likes
       GROUP BY post_id
     ) pl_agg ON pl_agg.post_id = p.post_id
     LEFT JOIN (
       SELECT post_id, COUNT(*) AS comment_cnt
       FROM comments
       GROUP BY post_id
     ) cm_agg ON cm_agg.post_id = p.post_id
     WHERE my_pl.member_id = ?
     ORDER BY my_pl.liked_at DESC, p.post_id DESC
     LIMIT ? OFFSET ?`,
    [memberId, limit, offset]
  );

  const items = await hydratePostRows(rows, memberId);
  return { items, total, page: clampedPage, limit, totalPages };
}
