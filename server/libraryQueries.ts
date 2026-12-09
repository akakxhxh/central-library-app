import type { RowDataPacket } from 'mysql2/promise';
import { getDbPool } from './db.ts';
import type {
  ApiAuthor,
  ApiAuthorDetailResponse,
  ApiAuthorVariant,
  ApiBook,
  ApiBookAuthor,
  ApiBookDetailResponse,
  ApiKdcCategory,
  ApiPaginatedAuthorsResponse,
  ApiPaginatedBooksResponse,
  AuthorIdentityStatus,
  UiKdcCode,
} from './libraryTypes.ts';

export const KDC_UI_META: Record<
  string,
  { uiCode: UiKdcCode; defaultName: string; color: string; description: string }
> = {
  '0': {
    uiCode: '000',
    defaultName: '총류',
    color: '#BEC9D8',
    description: '지식정보학, 도서관학, 백과사전, 저널리즘과 데이터 문화',
  },
  '1': {
    uiCode: '100',
    defaultName: '철학',
    color: '#C6B7DF',
    description: '존재론, 인식론, 동서양 사상사, 윤리학과 심리학',
  },
  '2': {
    uiCode: '200',
    defaultName: '종교',
    color: '#E1CF9E',
    description: '비교종교학, 신화, 명상과 인류의 정신적 전통',
  },
  '3': {
    uiCode: '300',
    defaultName: '사회과학',
    color: '#DEAFA3',
    description: '경제, 사회학, 정치외교, 교육, 법과 현대 사회 구조',
  },
  '4': {
    uiCode: '400',
    defaultName: '자연과학',
    color: '#BCD3BA',
    description: '물리, 천문, 생물, 수학과 지구 생태계 탐구',
  },
  '5': {
    uiCode: '500',
    defaultName: '기술과학',
    color: '#B4C9E1',
    description: '컴퓨터공학, AI, 건축, 의학 및 현대 산업 기술',
  },
  '6': {
    uiCode: '600',
    defaultName: '예술',
    color: '#E5B5C5',
    description: '미술, 건축 미학, 음악, 영화, 사진과 디자인 비평',
  },
  '7': {
    uiCode: '700',
    defaultName: '언어',
    color: '#B5D6DF',
    description: '언어학, 어원, 문체론, 번역과 세계 언어 탐구',
  },
  '8': {
    uiCode: '800',
    defaultName: '문학',
    color: '#D4DFA7',
    description: '한국 및 세계 소설, 시, 에세이, 희곡과 문학 비평',
  },
  '9': {
    uiCode: '900',
    defaultName: '역사',
    color: '#E4C6A1',
    description: '한국사, 세계사, 문명사, 지리학과 인물 평전',
  },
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

export type BookSortKey = 'loans' | 'pub_year' | 'title' | 'copies';
export type AuthorSortKey = 'loans' | 'books' | 'name';

const BOOK_SORT_SQL: Record<BookSortKey, string> = {
  loans: 'COALESCE(bp.total_loans, 0) DESC, b.isbn13 ASC',
  pub_year:
    '(b.pub_year IS NULL) ASC, b.pub_year DESC, COALESCE(bp.total_loans, 0) DESC, b.isbn13 ASC',
  title: 'b.title ASC, b.isbn13 ASC',
  copies:
    'COALESCE(bp.copy_count, 0) DESC, COALESCE(bp.total_loans, 0) DESC, b.isbn13 ASC',
};

const AUTHOR_CACHE_SORT_SQL: Record<AuthorSortKey, string> = {
  loans: 'c.total_loans DESC, c.canonical_author_id ASC',
  books: 'c.book_count DESC, c.canonical_author_id ASC',
  name: 'c.canonical_author_name ASC, c.canonical_author_id ASC',
};

// Short-lived in-memory cache for expensive read-only catalog aggregations
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}
const readCache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = readCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    readCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCached<T>(key: string, value: T, ttlMs: number): T {
  readCache.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

export function normalizeKdcToDbCode(input?: string | null): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.toLowerCase() === 'all') return null;
  if (/^[0-9]$/.test(trimmed)) return trimmed;
  if (/^[0-9]00$/.test(trimmed)) return trimmed.charAt(0);
  return null;
}

export function mapDbKdcToUiCode(dbCode?: string | null): UiKdcCode | null {
  if (!dbCode) return null;
  const digit = dbCode.trim().charAt(0);
  return KDC_UI_META[digit]?.uiCode ?? null;
}

export function parseBookSort(raw?: string | null): BookSortKey {
  if (raw === 'pub_year' || raw === 'title' || raw === 'copies' || raw === 'loans') {
    return raw;
  }
  return 'loans';
}

export function parseAuthorSort(raw?: string | null): AuthorSortKey {
  if (raw === 'books' || raw === 'name' || raw === 'loans') {
    return raw;
  }
  return 'loans';
}

export function clampPositiveInt(
  raw: unknown,
  defaultValue: number,
  min: number,
  max: number
): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return defaultValue;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

export function normalizeIsbnInput(raw?: string | null): string {
  if (!raw) return '';
  return raw.replace(/[^0-9Xx]/g, '').toUpperCase();
}

function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

export interface BookJoinedRow extends RowDataPacket {
  isbn13: string;
  title: string;
  publisher: string | null;
  pub_year: number | null;
  kdc_code: string | null;
  kdc_name: string | null;
  kdc_detail: string | null;
  copy_count: number | null;
  total_loans: number | null;
}

interface BookAuthorJoinedRow extends RowDataPacket {
  isbn13: string;
  author_id: number;
  author_name: string;
  role: string | null;
  canonical_author_id: number | null;
  canonical_author_name: string | null;
  authority_id: number | null;
  verification_status: string | null;
}

interface CountRow extends RowDataPacket {
  total: number;
}

interface KdcRow extends RowDataPacket {
  kdc_code: string;
  kdc_name: string;
  collection_count: number;
  loan_count: number;
}

interface AuthorCacheRow extends RowDataPacket {
  canonical_author_id: number;
  canonical_author_name: string;
  book_count: number;
  total_loans: number;
}

interface AuthorIdentityRow extends RowDataPacket {
  original_author_id: number;
  original_author_name: string;
  canonical_author_id: number;
  canonical_author_name: string;
  authority_id: number | null;
  identity_status: string;
}

interface AuthorAuthorityRow extends RowDataPacket {
  authority_id: number;
  preferred_author_id: number;
  preferred_name: string;
  original_name: string | null;
  entity_type: string | null;
  birth_year: number | null;
  death_year: number | null;
  wikidata_qid: string | null;
  lc_authority_id: string | null;
  nl_authority_id: string | null;
  source_url: string | null;
}

interface AuthorVariantMapRow extends RowDataPacket {
  author_id: number;
  authority_id: number;
  author_name: string;
  name_variant_type: string;
}

interface AuthorPrimaryKdcRow extends RowDataPacket {
  author_id: number;
  primary_kdc: string | null;
}

export async function hydrateBooksWithAuthors(rows: BookJoinedRow[]): Promise<ApiBook[]> {
  if (rows.length === 0) return [];

  const pool = getDbPool();
  const isbns = rows.map((r) => r.isbn13);
  const placeholders = isbns.map(() => '?').join(', ');

  const [authorRows] = await pool.query<BookAuthorJoinedRow[]>(
    `SELECT ba.isbn13,
            a.author_id,
            a.author_name,
            ba.role,
            CASE WHEN m.verification_status = 'verified' THEN aa.preferred_author_id ELSE NULL END AS canonical_author_id,
            CASE WHEN m.verification_status = 'verified' THEN aa.preferred_name ELSE NULL END AS canonical_author_name,
            CASE WHEN m.verification_status = 'verified' THEN aa.authority_id ELSE NULL END AS authority_id,
            m.verification_status
     FROM book_authors ba
     INNER JOIN authors a ON a.author_id = ba.author_id
     LEFT JOIN author_authority_map m ON m.author_id = a.author_id
     LEFT JOIN author_authorities aa ON aa.authority_id = m.authority_id
     WHERE ba.isbn13 IN (${placeholders})
     ORDER BY ba.isbn13 ASC,
              CASE WHEN ba.role = '지은이' THEN 0 ELSE 1 END ASC,
              a.author_id ASC`,
    isbns
  );

  const authorsByIsbn = new Map<string, ApiBookAuthor[]>();
  for (const row of authorRows) {
    const list = authorsByIsbn.get(row.isbn13) ?? [];
    const origId = Number(row.author_id);
    const isVerified =
      row.verification_status === 'verified' && row.canonical_author_id !== null;
    const identityStatus: AuthorIdentityStatus = isVerified
      ? 'verified'
      : row.verification_status === 'uncertain'
        ? 'uncertain'
        : 'original';

    list.push({
      authorId: origId,
      name: row.author_name,
      role: row.role?.trim() || '지은이',
      canonicalAuthorId: isVerified ? Number(row.canonical_author_id) : origId,
      canonicalName:
        isVerified && row.canonical_author_name
          ? row.canonical_author_name
          : row.author_name,
      authorityId:
        isVerified && row.authority_id !== null ? Number(row.authority_id) : null,
      identityStatus,
    });
    authorsByIsbn.set(row.isbn13, list);
  }

  return rows.map((row) => {
    const rawKdc = row.kdc_code ? row.kdc_code.trim() : null;
    const uiKdc = mapDbKdcToUiCode(rawKdc);
    const kdcName =
      row.kdc_name?.trim() ||
      (rawKdc ? KDC_UI_META[rawKdc]?.defaultName ?? null : null);

    return {
      isbn: row.isbn13,
      title: row.title,
      publisher: row.publisher?.trim() || null,
      publishYear: row.pub_year !== null && row.pub_year !== undefined ? Number(row.pub_year) : null,
      kdcCode: uiKdc,
      kdcRawCode: rawKdc,
      kdcName,
      kdcDetail: row.kdc_detail?.trim() || null,
      copyCount:
        row.copy_count !== null && row.copy_count !== undefined
          ? Number(row.copy_count)
          : null,
      loanCount:
        row.total_loans !== null && row.total_loans !== undefined
          ? Number(row.total_loans)
          : 0,
      authors: authorsByIsbn.get(row.isbn13) ?? [],
    };
  });
}

export async function fetchKdcCategories(): Promise<ApiKdcCategory[]> {
  const cacheKey = 'kdc_categories_v1';
  const cached = getCached<ApiKdcCategory[]>(cacheKey);
  if (cached) return cached;

  const pool = getDbPool();
  const [rows] = await pool.query<KdcRow[]>(
    `SELECT km.kdc_code,
            km.kdc_name,
            COUNT(b.isbn13) AS collection_count,
            COALESCE(SUM(bp.total_loans), 0) AS loan_count
     FROM kdc_main km
     LEFT JOIN books b ON b.kdc_code = km.kdc_code
     LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
     GROUP BY km.kdc_code, km.kdc_name
     ORDER BY km.kdc_code ASC`
  );

  const mapped: ApiKdcCategory[] = rows
    .filter((r) => Boolean(KDC_UI_META[r.kdc_code.trim()]))
    .map((r) => {
      const dbCode = r.kdc_code.trim();
      const meta = KDC_UI_META[dbCode];
      return {
        dbCode,
        code: meta.uiCode,
        name: r.kdc_name.trim() || meta.defaultName,
        color: meta.color,
        description: meta.description,
        collectionCount: Number(r.collection_count ?? 0),
        loanCount: Number(r.loan_count ?? 0),
      };
    });

  return setCached(cacheKey, mapped, 10 * 60 * 1000);
}

export interface SearchBooksParams {
  q?: string;
  title?: string;
  author?: string;
  isbn?: string;
  publisher?: string;
  kdc?: string;
  sort?: string;
  page?: number;
  limit?: number;
}

export async function searchBooks(
  params: SearchBooksParams
): Promise<ApiPaginatedBooksResponse> {
  const q = params.q?.trim() ?? '';
  const titleFilter = params.title?.trim() ?? '';
  const authorFilter = params.author?.trim() ?? '';
  const isbnFilter = normalizeIsbnInput(params.isbn);
  const publisherFilter = params.publisher?.trim() ?? '';
  const dbKdc = normalizeKdcToDbCode(params.kdc);
  const sortKey = parseBookSort(params.sort);
  const page = clampPositiveInt(params.page, 1, 1, 50000);
  const limit = clampPositiveInt(params.limit, 24, 1, 48);
  const offset = (page - 1) * limit;

  const isUnfiltered =
    !q &&
    !titleFilter &&
    !authorFilter &&
    !isbnFilter &&
    !publisherFilter &&
    !dbKdc;

  const cacheKey = `books:${sortKey}:p${page}:l${limit}`;
  if (isUnfiltered && page <= 3) {
    const cached = getCached<ApiPaginatedBooksResponse>(cacheKey);
    if (cached) return cached;
  }

  const conditions: string[] = [];
  const queryParams: unknown[] = [];

  if (dbKdc) {
    conditions.push('b.kdc_code = ?');
    queryParams.push(dbKdc);
  }

  if (titleFilter) {
    conditions.push('b.title LIKE ?');
    queryParams.push(`%${escapeLikePattern(titleFilter)}%`);
  }

  if (publisherFilter) {
    conditions.push('b.publisher LIKE ?');
    queryParams.push(`%${escapeLikePattern(publisherFilter)}%`);
  }

  if (isbnFilter) {
    if (isbnFilter.length === 13) {
      conditions.push('b.isbn13 = ?');
      queryParams.push(isbnFilter);
    } else {
      conditions.push('b.isbn13 LIKE ?');
      queryParams.push(`%${escapeLikePattern(isbnFilter)}%`);
    }
  }

  if (authorFilter) {
    conditions.push(
      `EXISTS (
        SELECT 1
        FROM book_authors ba
        INNER JOIN authors a ON a.author_id = ba.author_id
        WHERE ba.isbn13 = b.isbn13
          AND a.author_name LIKE ?
      )`
    );
    queryParams.push(`%${escapeLikePattern(authorFilter)}%`);
  }

  if (q) {
    const qLike = `%${escapeLikePattern(q)}%`;
    const qIsbn = normalizeIsbnInput(q);
    if (qIsbn.length >= 4) {
      conditions.push(
        `(
          b.title LIKE ?
          OR b.publisher LIKE ?
          OR b.isbn13 LIKE ?
          OR EXISTS (
            SELECT 1
            FROM book_authors ba
            INNER JOIN authors a ON a.author_id = ba.author_id
            WHERE ba.isbn13 = b.isbn13
              AND a.author_name LIKE ?
          )
        )`
      );
      queryParams.push(qLike, qLike, `%${escapeLikePattern(qIsbn)}%`, qLike);
    } else {
      conditions.push(
        `(
          b.title LIKE ?
          OR b.publisher LIKE ?
          OR EXISTS (
            SELECT 1
            FROM book_authors ba
            INNER JOIN authors a ON a.author_id = ba.author_id
            WHERE ba.isbn13 = b.isbn13
              AND a.author_name LIKE ?
          )
        )`
      );
      queryParams.push(qLike, qLike, qLike);
    }
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderBySql = BOOK_SORT_SQL[sortKey];
  const pool = getDbPool();

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS total
     FROM books b
     ${whereClause}`,
    queryParams
  );
  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));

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
     ${whereClause}
     ORDER BY ${orderBySql}
     LIMIT ? OFFSET ?`,
    [...queryParams, limit, offset]
  );

  const items = await hydrateBooksWithAuthors(rows);
  const result: ApiPaginatedBooksResponse = {
    items,
    total,
    page,
    limit,
    totalPages,
  };

  if (isUnfiltered && page <= 3) {
    return setCached(cacheKey, result, 3 * 60 * 1000);
  }
  return result;
}

export async function fetchPopularBooks(
  kdc?: string,
  limit = 12
): Promise<ApiBook[]> {
  const dbKdc = normalizeKdcToDbCode(kdc);
  const safeLimit = clampPositiveInt(limit, 12, 1, 24);
  const cacheKey = `popular:${dbKdc ?? 'all'}:l${safeLimit}`;
  const cached = getCached<ApiBook[]>(cacheKey);
  if (cached) return cached;

  const pool = getDbPool();
  const params: unknown[] = [];
  const whereClause = dbKdc ? 'WHERE b.kdc_code = ?' : '';
  if (dbKdc) params.push(dbKdc);
  params.push(safeLimit);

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
     ${whereClause}
     ORDER BY bp.total_loans DESC, bp.isbn13 DESC
     LIMIT ?`,
    params
  );

  const items = await hydrateBooksWithAuthors(rows);
  return setCached(cacheKey, items, 5 * 60 * 1000);
}

export async function fetchRecentPublishedBooks(
  kdc?: string,
  limit = 12
): Promise<ApiBook[]> {
  const dbKdc = normalizeKdcToDbCode(kdc);
  const safeLimit = clampPositiveInt(limit, 12, 1, 24);
  const cacheKey = `recent:${dbKdc ?? 'all'}:l${safeLimit}`;
  const cached = getCached<ApiBook[]>(cacheKey);
  if (cached) return cached;

  const pool = getDbPool();
  const params: unknown[] = [];
  const whereConditions = ['b.pub_year IS NOT NULL'];
  if (dbKdc) {
    whereConditions.push('b.kdc_code = ?');
    params.push(dbKdc);
  }
  params.push(safeLimit);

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
     WHERE ${whereConditions.join(' AND ')}
     ORDER BY b.pub_year DESC, COALESCE(bp.total_loans, 0) DESC, b.isbn13 ASC
     LIMIT ?`,
    params
  );

  const items = await hydrateBooksWithAuthors(rows);
  return setCached(cacheKey, items, 5 * 60 * 1000);
}

export async function fetchBookBasicDetailByIsbn(
  rawIsbn: string
): Promise<ApiBook | null> {
  const isbn = normalizeIsbnInput(rawIsbn);
  if (isbn.length < 10 || isbn.length > 13) return null;

  const cacheKey = `book:basic:${isbn}`;
  const cached = getCached<ApiBook>(cacheKey);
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
     FROM books b
     LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
     LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
     WHERE b.isbn13 = ?
     LIMIT 1`,
    [isbn]
  );

  if (rows.length === 0) return null;
  const [book] = await hydrateBooksWithAuthors(rows);
  return setCached(cacheKey, book, 2 * 60 * 1000);
}

export async function fetchRelatedBooksByIsbn(
  rawIsbn: string,
  knownKdcRawCode?: string | null
): Promise<ApiBook[]> {
  const isbn = normalizeIsbnInput(rawIsbn);
  if (isbn.length < 10 || isbn.length > 13) return [];

  let dbKdc: string | null = null;
  if (knownKdcRawCode !== undefined) {
    dbKdc = normalizeKdcToDbCode(knownKdcRawCode ?? undefined);
  } else {
    const basic = await fetchBookBasicDetailByIsbn(isbn);
    dbKdc = basic?.kdcRawCode ?? null;
  }

  if (!dbKdc) return [];

  const poolCacheKey = `kdc:top7:${dbKdc}`;
  let topCandidates = getCached<ApiBook[]>(poolCacheKey);

  if (!topCandidates) {
    const pool = getDbPool();
    const [kdcRows] = await pool.query<BookJoinedRow[]>(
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
       LIMIT 7`,
      [dbKdc]
    );
    topCandidates = await hydrateBooksWithAuthors(kdcRows);
    setCached(poolCacheKey, topCandidates, 5 * 60 * 1000);
  }

  return topCandidates.filter((item) => item.isbn !== isbn).slice(0, 6);
}

export async function fetchBookDetailByIsbn(
  rawIsbn: string,
  options?: { includeRelated?: boolean }
): Promise<ApiBookDetailResponse | null> {
  const book = await fetchBookBasicDetailByIsbn(rawIsbn);
  if (!book) return null;

  const includeRelated = options?.includeRelated ?? true;
  if (!includeRelated) {
    return { book, relatedBooks: [] };
  }

  const relatedBooks = await fetchRelatedBooksByIsbn(book.isbn, book.kdcRawCode);
  return { book, relatedBooks };
}

function buildAuthorColor(authorId: number): string {
  return AUTHOR_COLORS[Math.abs(authorId) % AUTHOR_COLORS.length];
}

/**
 * Hydrate KDC and verified authority metadata for ONLY the final paged canonical authors (6~48 rows),
 * keeping author_statistics_cache list/search queries fast without scanning full book_authors tables.
 */
async function hydratePagedCanonicalAuthors(
  cacheRows: AuthorCacheRow[]
): Promise<ApiAuthor[]> {
  if (cacheRows.length === 0) return [];

  const pool = getDbPool();
  const canonicalIds = cacheRows.map((r) => Number(r.canonical_author_id));
  const idPlaceholders = canonicalIds.map(() => '?').join(', ');

  // 1. Fetch verified author_authorities metadata for canonical IDs on this page
  const [authRows] = await pool.query<AuthorAuthorityRow[]>(
    `SELECT authority_id,
            preferred_author_id,
            preferred_name,
            original_name,
            entity_type,
            birth_year,
            death_year,
            wikidata_qid,
            lc_authority_id,
            nl_authority_id,
            source_url
     FROM author_authorities
     WHERE preferred_author_id IN (${idPlaceholders})`,
    canonicalIds
  );

  // Also check if any canonical ID has an uncertain map entry (to report identityStatus accurately without merging)
  const [mapStatusRows] = await pool.query<
    (RowDataPacket & { author_id: number; verification_status: string })[]
  >(
    `SELECT author_id, verification_status
     FROM author_authority_map
     WHERE author_id IN (${idPlaceholders})`,
    canonicalIds
  );

  const statusByAuthorId = new Map<number, string>();
  for (const row of mapStatusRows) {
    statusByAuthorId.set(Number(row.author_id), row.verification_status);
  }

  const authByPreferredId = new Map<number, AuthorAuthorityRow>();
  const verifiedAuthIds: number[] = [];
  for (const row of authRows) {
    const prefId = Number(row.preferred_author_id);
    if (statusByAuthorId.get(prefId) === 'verified') {
      authByPreferredId.set(prefId, row);
      verifiedAuthIds.push(Number(row.authority_id));
    }
  }

  // 2. Fetch all verified variant author_ids for verified authorities on this page (to resolve primaryKdc cleanly)
  const variantIdsByCanonical = new Map<number, number[]>();
  for (const id of canonicalIds) {
    variantIdsByCanonical.set(id, [id]);
  }

  if (verifiedAuthIds.length > 0) {
    const authPlaceholders = verifiedAuthIds.map(() => '?').join(', ');
    const [variantRows] = await pool.query<AuthorVariantMapRow[]>(
      `SELECT m.author_id,
              m.authority_id,
              a.author_name,
              m.name_variant_type
       FROM author_authority_map m
       INNER JOIN authors a ON a.author_id = m.author_id
       WHERE m.authority_id IN (${authPlaceholders})
         AND m.verification_status = 'verified'`,
      verifiedAuthIds
    );

    const prefByAuthId = new Map<number, number>();
    for (const [prefId, row] of authByPreferredId.entries()) {
      prefByAuthId.set(Number(row.authority_id), prefId);
    }

    for (const v of variantRows) {
      const prefId = prefByAuthId.get(Number(v.authority_id));
      if (prefId !== undefined) {
        const list = variantIdsByCanonical.get(prefId) ?? [prefId];
        const vid = Number(v.author_id);
        if (!list.includes(vid)) list.push(vid);
        variantIdsByCanonical.set(prefId, list);
      }
    }
  }

  // 3. Batch-fetch primary_kdc across all involved author_ids using indexed book_authors.author_id
  const allAuthorIds = Array.from(
    new Set(Array.from(variantIdsByCanonical.values()).flat())
  );
  const kdcByAuthorId = new Map<number, string>();
  if (allAuthorIds.length > 0) {
    const kdcPlaceholders = allAuthorIds.map(() => '?').join(', ');
    const [kdcRows] = await pool.query<AuthorPrimaryKdcRow[]>(
      `SELECT ba.author_id, MIN(b.kdc_code) AS primary_kdc
       FROM book_authors ba
       INNER JOIN books b ON b.isbn13 = ba.isbn13
       WHERE ba.author_id IN (${kdcPlaceholders})
         AND b.kdc_code IS NOT NULL
       GROUP BY ba.author_id`,
      allAuthorIds
    );
    for (const r of kdcRows) {
      if (r.primary_kdc) {
        kdcByAuthorId.set(Number(r.author_id), r.primary_kdc.trim());
      }
    }
  }

  return cacheRows.map((row) => {
    const canonicalId = Number(row.canonical_author_id);
    const auth = authByPreferredId.get(canonicalId);
    const mapStatus = statusByAuthorId.get(canonicalId);
    const identityStatus: AuthorIdentityStatus = auth
      ? 'verified'
      : mapStatus === 'uncertain'
        ? 'uncertain'
        : 'original';

    const relatedIds = variantIdsByCanonical.get(canonicalId) ?? [canonicalId];
    const kdcCandidates = relatedIds
      .map((id) => kdcByAuthorId.get(id))
      .filter((k): k is string => Boolean(k))
      .sort();

    return {
      authorId: canonicalId,
      name: row.canonical_author_name,
      bookCount: Number(row.book_count ?? 0),
      totalLoans: Number(row.total_loans ?? 0),
      representativeColor: buildAuthorColor(canonicalId),
      primaryKdc: mapDbKdcToUiCode(kdcCandidates[0] ?? null),
      authorityId: auth ? Number(auth.authority_id) : null,
      identityStatus,
      originalName: auth?.original_name ?? null,
      entityType: auth?.entity_type ?? null,
      birthYear:
        auth?.birth_year !== null && auth?.birth_year !== undefined
          ? Number(auth.birth_year)
          : null,
      deathYear:
        auth?.death_year !== null && auth?.death_year !== undefined
          ? Number(auth.death_year)
          : null,
      wikidataId: auth?.wikidata_qid ?? null,
      lcAuthorityId: auth?.lc_authority_id ?? null,
      nlAuthorityId: auth?.nl_authority_id ?? null,
      sourceUrl: auth?.source_url ?? null,
    };
  });
}

export async function hydrateAuthorsByCanonicalIds(
  canonicalIds: number[]
): Promise<ApiAuthor[]> {
  const uniqueIds = Array.from(
    new Set(canonicalIds.filter((id) => Number.isInteger(id) && id > 0))
  );
  if (uniqueIds.length === 0) return [];

  const pool = getDbPool();
  const placeholders = uniqueIds.map(() => '?').join(', ');
  const [rows] = await pool.query<AuthorCacheRow[]>(
    `SELECT a.author_id AS canonical_author_id,
            COALESCE(c.canonical_author_name, a.author_name) AS canonical_author_name,
            COALESCE(c.book_count, 0) AS book_count,
            COALESCE(c.total_loans, 0) AS total_loans
     FROM authors a
     LEFT JOIN author_statistics_cache c
       ON c.canonical_author_id = a.author_id
     WHERE a.author_id IN (${placeholders})`,
    uniqueIds
  );

  const hydrated = await hydratePagedCanonicalAuthors(rows);
  const byId = new Map(hydrated.map((item) => [item.authorId, item]));
  return uniqueIds
    .map((id) => byId.get(id))
    .filter((item): item is ApiAuthor => Boolean(item));
}

export async function searchAuthors(params: {
  q?: string;
  sort?: string;
  page?: number;
  limit?: number;
}): Promise<ApiPaginatedAuthorsResponse> {
  const q = params.q?.trim() ?? '';
  const sortKey = parseAuthorSort(params.sort);
  const page = clampPositiveInt(params.page, 1, 1, 50000);
  const limit = clampPositiveInt(params.limit, 24, 1, 48);
  const offset = (page - 1) * limit;

  const cacheKey = `authors:v2:${sortKey}:p${page}:l${limit}`;
  if (!q && page <= 3) {
    const cached = getCached<ApiPaginatedAuthorsResponse>(cacheKey);
    if (cached) return cached;
  }

  const pool = getDbPool();
  const orderSql = AUTHOR_CACHE_SORT_SQL[sortKey];
  let total = 0;
  let rows: AuthorCacheRow[] = [];

  if (!q) {
    // Fast path for popular authors & unfiltered browsing via author_statistics_cache
    const totalCacheKey = 'authors:cache_total_v1';
    const cachedTotal = getCached<number>(totalCacheKey);
    if (cachedTotal !== null) {
      total = cachedTotal;
    } else {
      const [countRows] = await pool.query<CountRow[]>(
        `SELECT COUNT(*) AS total FROM author_statistics_cache`
      );
      total = Number(countRows[0]?.total ?? 0);
      setCached(totalCacheKey, total, 5 * 60 * 1000);
    }

    const [cacheRows] = await pool.query<AuthorCacheRow[]>(
      `SELECT c.canonical_author_id,
              c.canonical_author_name,
              c.book_count,
              c.total_loans
       FROM author_statistics_cache c
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );
    rows = cacheRows;
  } else {
    // Search across original_name, canonical_name, and verified authority original_name,
    // deduplicated by canonical_author_id via v_author_identity BEFORE counting, sorting, and paging.
    const qLike = `%${escapeLikePattern(q)}%`;

    const [countRows] = await pool.query<CountRow[]>(
      `SELECT COUNT(*) AS total
       FROM (
         SELECT DISTINCT vi.canonical_author_id
         FROM v_author_identity vi
         LEFT JOIN author_authorities aa
           ON aa.authority_id = vi.authority_id
          AND vi.identity_status = 'verified'
         WHERE vi.original_author_name LIKE ?
            OR vi.canonical_author_name LIKE ?
            OR aa.original_name LIKE ?
       ) matched
       INNER JOIN author_statistics_cache c
         ON c.canonical_author_id = matched.canonical_author_id`,
      [qLike, qLike, qLike]
    );
    total = Number(countRows[0]?.total ?? 0);

    if (total > 0) {
      const [cacheRows] = await pool.query<AuthorCacheRow[]>(
        `SELECT c.canonical_author_id,
                c.canonical_author_name,
                c.book_count,
                c.total_loans
         FROM author_statistics_cache c
         INNER JOIN (
           SELECT DISTINCT vi.canonical_author_id
           FROM v_author_identity vi
           LEFT JOIN author_authorities aa
             ON aa.authority_id = vi.authority_id
            AND vi.identity_status = 'verified'
           WHERE vi.original_author_name LIKE ?
              OR vi.canonical_author_name LIKE ?
              OR aa.original_name LIKE ?
         ) matched ON matched.canonical_author_id = c.canonical_author_id
         ORDER BY ${orderSql}
         LIMIT ? OFFSET ?`,
        [qLike, qLike, qLike, limit, offset]
      );
      rows = cacheRows;
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const items = await hydratePagedCanonicalAuthors(rows);

  const result: ApiPaginatedAuthorsResponse = {
    items,
    total,
    page,
    limit,
    totalPages,
  };

  if (!q && page <= 3) {
    return setCached(cacheKey, result, 5 * 60 * 1000);
  }
  return result;
}

export async function fetchAuthorDetail(
  rawAuthorId: number,
  pageInput = 1,
  limitInput = 24
): Promise<ApiAuthorDetailResponse | null> {
  if (!Number.isInteger(rawAuthorId) || rawAuthorId <= 0) return null;

  const page = clampPositiveInt(pageInput, 1, 1, 1000);
  const limit = clampPositiveInt(limitInput, 24, 1, 48);
  const offset = (page - 1) * limit;

  const pool = getDbPool();

  // 1. Resolve canonical author identity via v_author_identity
  const [identityRows] = await pool.query<AuthorIdentityRow[]>(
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

  if (identityRows.length === 0) return null;

  const identity = identityRows[0];
  const canonicalId = Number(identity.canonical_author_id);
  const canonicalName = identity.canonical_author_name;
  const isVerified =
    identity.identity_status === 'verified' && identity.authority_id !== null;
  const authorityId = isVerified ? Number(identity.authority_id) : null;

  // Check if the accessed author has an uncertain mapping (strictly kept unmerged)
  const [rawMapRows] = await pool.query<
    (RowDataPacket & { verification_status: string })[]
  >(
    `SELECT verification_status FROM author_authority_map WHERE author_id = ? LIMIT 1`,
    [rawAuthorId]
  );
  const rawMapStatus = rawMapRows[0]?.verification_status;
  const identityStatus: AuthorIdentityStatus = isVerified
    ? 'verified'
    : rawMapStatus === 'uncertain'
      ? 'uncertain'
      : 'original';

  // 2. Fetch canonical statistics from author_statistics_cache
  const [cacheRows] = await pool.query<AuthorCacheRow[]>(
    `SELECT canonical_author_id,
            canonical_author_name,
            book_count,
            total_loans
     FROM author_statistics_cache
     WHERE canonical_author_id = ?
     LIMIT 1`,
    [canonicalId]
  );

  // 3. Fetch verified authority metadata and verified name variants (when verified)
  let authMeta: AuthorAuthorityRow | null = null;
  let verifiedVariants: ApiAuthorVariant[] = [];
  const connectedAuthorIds: number[] = [canonicalId];

  if (isVerified && authorityId !== null) {
    const [authRows] = await pool.query<AuthorAuthorityRow[]>(
      `SELECT authority_id,
              preferred_author_id,
              preferred_name,
              original_name,
              entity_type,
              birth_year,
              death_year,
              wikidata_qid,
              lc_authority_id,
              nl_authority_id,
              source_url
       FROM author_authorities
       WHERE authority_id = ?
       LIMIT 1`,
      [authorityId]
    );
    authMeta = authRows[0] ?? null;

    const [variantRows] = await pool.query<AuthorVariantMapRow[]>(
      `SELECT m.author_id,
              m.authority_id,
              a.author_name,
              m.name_variant_type
       FROM author_authority_map m
       INNER JOIN authors a ON a.author_id = m.author_id
       WHERE m.authority_id = ?
         AND m.verification_status = 'verified'
       ORDER BY CASE
                  WHEN m.name_variant_type = 'preferred' THEN 0
                  WHEN m.name_variant_type = 'name_variant' THEN 1
                  ELSE 2
                END ASC,
                a.author_id ASC`,
      [authorityId]
    );

    verifiedVariants = variantRows.map((v) => ({
      authorId: Number(v.author_id),
      name: v.author_name,
      variantType: v.name_variant_type,
    }));

    for (const v of variantRows) {
      const vid = Number(v.author_id);
      if (!connectedAuthorIds.includes(vid)) {
        connectedAuthorIds.push(vid);
      }
    }
  }

  const authorPlaceholders = connectedAuthorIds.map(() => '?').join(', ');

  // 4. Fetch primary KDC across verified connected IDs (efficient PK index scan)
  const [kdcRows] = await pool.query<(RowDataPacket & { primary_kdc: string | null })[]>(
    `SELECT MIN(b.kdc_code) AS primary_kdc
     FROM book_authors ba
     INNER JOIN books b ON b.isbn13 = ba.isbn13
     WHERE ba.author_id IN (${authorPlaceholders})
       AND b.kdc_code IS NOT NULL`,
    connectedAuthorIds
  );
  const primaryKdc = mapDbKdcToUiCode(kdcRows[0]?.primary_kdc?.trim() ?? null);

  // 5. Fetch deduplicated books (equivalent to v_author_books WHERE canonical_author_id = ?,
  //    executed via indexed book_authors.author_id IN (...) for sub-10ms latency)
  const [bookRows] = await pool.query<BookJoinedRow[]>(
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
       WHERE ba.author_id IN (${authorPlaceholders})
     ) vb
     INNER JOIN books b ON b.isbn13 = vb.isbn13
     LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
     LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
     ORDER BY COALESCE(bp.total_loans, 0) DESC,
              (b.pub_year IS NULL) ASC,
              b.pub_year DESC,
              b.isbn13 ASC
     LIMIT ? OFFSET ?`,
    [...connectedAuthorIds, limit, offset]
  );

  let totalBooks = Number(cacheRows[0]?.book_count ?? 0);
  let totalLoans = Number(cacheRows[0]?.total_loans ?? 0);

  if (cacheRows.length === 0) {
    const [fallbackStatRows] = await pool.query<
      (RowDataPacket & { book_count: number; total_loans: number })[]
    >(
      `SELECT COUNT(*) AS book_count,
              COALESCE(SUM(COALESCE(bp.total_loans, 0)), 0) AS total_loans
       FROM (
         SELECT DISTINCT ba.isbn13
         FROM book_authors ba
         WHERE ba.author_id IN (${authorPlaceholders})
       ) vb
       LEFT JOIN book_popularity bp ON bp.isbn13 = vb.isbn13`,
      connectedAuthorIds
    );
    totalBooks = Number(fallbackStatRows[0]?.book_count ?? 0);
    totalLoans = Number(fallbackStatRows[0]?.total_loans ?? 0);
  }

  const totalPages = Math.max(1, Math.ceil(totalBooks / limit));
  const books = await hydrateBooksWithAuthors(bookRows);

  const author: ApiAuthor = {
    authorId: canonicalId,
    name: cacheRows[0]?.canonical_author_name ?? canonicalName,
    bookCount: totalBooks,
    totalLoans,
    representativeColor: buildAuthorColor(canonicalId),
    primaryKdc,
    authorityId,
    identityStatus,
    originalName: authMeta?.original_name ?? null,
    entityType: authMeta?.entity_type ?? null,
    birthYear:
      authMeta?.birth_year !== null && authMeta?.birth_year !== undefined
        ? Number(authMeta.birth_year)
        : null,
    deathYear:
      authMeta?.death_year !== null && authMeta?.death_year !== undefined
        ? Number(authMeta.death_year)
        : null,
    wikidataId: authMeta?.wikidata_qid ?? null,
    lcAuthorityId: authMeta?.lc_authority_id ?? null,
    nlAuthorityId: authMeta?.nl_authority_id ?? null,
    sourceUrl: authMeta?.source_url ?? null,
    verifiedVariants: verifiedVariants.length > 0 ? verifiedVariants : undefined,
  };

  return {
    author,
    books,
    totalBooks,
    page,
    limit,
    totalPages,
    resolvedFromAuthorId: rawAuthorId,
    redirectedToCanonical: canonicalId !== rawAuthorId,
  };
}
