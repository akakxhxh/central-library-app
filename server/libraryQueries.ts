import type { RowDataPacket } from 'mysql2/promise';
import { getDbPool } from './db.ts';
import type {
  ApiAuthor,
  ApiAuthorDetailResponse,
  ApiBook,
  ApiBookAuthor,
  ApiBookDetailResponse,
  ApiKdcCategory,
  ApiPaginatedAuthorsResponse,
  ApiPaginatedBooksResponse,
  UiKdcCode,
} from './libraryTypes.ts';

const KDC_UI_META: Record<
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

const AUTHOR_SORT_SQL: Record<AuthorSortKey, string> = {
  loans: 'total_loans DESC, book_count DESC, a.author_id ASC',
  books: 'book_count DESC, total_loans DESC, a.author_id ASC',
  name: 'a.author_name ASC, a.author_id ASC',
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

interface BookJoinedRow extends RowDataPacket {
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

interface AuthorJoinedRow extends RowDataPacket {
  author_id: number;
  author_name: string;
  book_count: number;
  total_loans: number;
  primary_kdc: string | null;
}

async function hydrateBooksWithAuthors(rows: BookJoinedRow[]): Promise<ApiBook[]> {
  if (rows.length === 0) return [];

  const pool = getDbPool();
  const isbns = rows.map((r) => r.isbn13);
  const placeholders = isbns.map(() => '?').join(', ');

  const [authorRows] = await pool.query<BookAuthorJoinedRow[]>(
    `SELECT ba.isbn13, a.author_id, a.author_name, ba.role
     FROM book_authors ba
     INNER JOIN authors a ON a.author_id = ba.author_id
     WHERE ba.isbn13 IN (${placeholders})
     ORDER BY ba.isbn13 ASC,
              CASE WHEN ba.role = '지은이' THEN 0 ELSE 1 END ASC,
              a.author_id ASC`,
    isbns
  );

  const authorsByIsbn = new Map<string, ApiBookAuthor[]>();
  for (const row of authorRows) {
    const list = authorsByIsbn.get(row.isbn13) ?? [];
    list.push({
      authorId: Number(row.author_id),
      name: row.author_name,
      role: row.role?.trim() || '지은이',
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
     FROM books b
     INNER JOIN book_popularity bp ON bp.isbn13 = b.isbn13
     LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
     ${whereClause}
     ORDER BY bp.total_loans DESC, b.isbn13 ASC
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
       FROM books b
       INNER JOIN book_popularity bp ON bp.isbn13 = b.isbn13
       LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
       WHERE b.kdc_code = ?
       ORDER BY bp.total_loans DESC, b.isbn13 ASC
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

function mapAuthorRow(row: AuthorJoinedRow): ApiAuthor {
  const id = Number(row.author_id);
  return {
    authorId: id,
    name: row.author_name,
    bookCount: Number(row.book_count ?? 0),
    totalLoans: Number(row.total_loans ?? 0),
    representativeColor: AUTHOR_COLORS[Math.abs(id) % AUTHOR_COLORS.length],
    primaryKdc: mapDbKdcToUiCode(row.primary_kdc),
  };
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

  const cacheKey = `authors:${sortKey}:p${page}:l${limit}`;
  if (!q && page <= 2) {
    const cached = getCached<ApiPaginatedAuthorsResponse>(cacheKey);
    if (cached) return cached;
  }

  const pool = getDbPool();
  const whereClause = q ? 'WHERE a.author_name LIKE ?' : '';
  const whereParams = q ? [`%${escapeLikePattern(q)}%`] : [];

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS total FROM authors a ${whereClause}`,
    whereParams
  );
  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  let rows: AuthorJoinedRow[] = [];

  if (sortKey === 'name') {
    // Fast path: sort/page directly on authors.author_name index, then join metrics for just those rows
    const [pagedIds] = await pool.query<(RowDataPacket & { author_id: number })[]>(
      `SELECT a.author_id
       FROM authors a
       ${whereClause}
       ORDER BY a.author_name ASC, a.author_id ASC
       LIMIT ? OFFSET ?`,
      [...whereParams, limit, offset]
    );

    if (pagedIds.length > 0) {
      const ids = pagedIds.map((r) => Number(r.author_id));
      const placeholders = ids.map(() => '?').join(', ');
      const [aggRows] = await pool.query<AuthorJoinedRow[]>(
        `SELECT a.author_id,
                a.author_name,
                COUNT(DISTINCT ba.isbn13) AS book_count,
                COALESCE(SUM(bp.total_loans), 0) AS total_loans,
                MIN(b.kdc_code) AS primary_kdc
         FROM authors a
         LEFT JOIN book_authors ba ON ba.author_id = a.author_id
         LEFT JOIN books b ON b.isbn13 = ba.isbn13
         LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
         WHERE a.author_id IN (${placeholders})
         GROUP BY a.author_id, a.author_name
         ORDER BY a.author_name ASC, a.author_id ASC`,
        ids
      );
      rows = aggRows;
    }
  } else {
    const orderSql = AUTHOR_SORT_SQL[sortKey];
    const [aggRows] = await pool.query<AuthorJoinedRow[]>(
      `SELECT a.author_id,
              a.author_name,
              COUNT(DISTINCT ba.isbn13) AS book_count,
              COALESCE(SUM(bp.total_loans), 0) AS total_loans,
              MIN(b.kdc_code) AS primary_kdc
       FROM authors a
       LEFT JOIN book_authors ba ON ba.author_id = a.author_id
       LEFT JOIN books b ON b.isbn13 = ba.isbn13
       LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
       ${whereClause}
       GROUP BY a.author_id, a.author_name
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [...whereParams, limit, offset]
    );
    rows = aggRows;
  }

  const result: ApiPaginatedAuthorsResponse = {
    items: rows.map(mapAuthorRow),
    total,
    page,
    limit,
    totalPages,
  };

  if (!q && page <= 2) {
    return setCached(cacheKey, result, 5 * 60 * 1000);
  }
  return result;
}

export async function fetchAuthorDetail(
  authorId: number,
  pageInput = 1,
  limitInput = 24
): Promise<ApiAuthorDetailResponse | null> {
  if (!Number.isInteger(authorId) || authorId <= 0) return null;

  const page = clampPositiveInt(pageInput, 1, 1, 1000);
  const limit = clampPositiveInt(limitInput, 24, 1, 48);
  const offset = (page - 1) * limit;

  const pool = getDbPool();
  const [authorRows] = await pool.query<AuthorJoinedRow[]>(
    `SELECT a.author_id,
            a.author_name,
            COUNT(DISTINCT ba.isbn13) AS book_count,
            COALESCE(SUM(bp.total_loans), 0) AS total_loans,
            MIN(b.kdc_code) AS primary_kdc
     FROM authors a
     LEFT JOIN book_authors ba ON ba.author_id = a.author_id
     LEFT JOIN books b ON b.isbn13 = ba.isbn13
     LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
     WHERE a.author_id = ?
     GROUP BY a.author_id, a.author_name
     LIMIT 1`,
    [authorId]
  );

  if (authorRows.length === 0) return null;

  const author = mapAuthorRow(authorRows[0]);
  const totalBooks = author.bookCount;
  const totalPages = Math.max(1, Math.ceil(totalBooks / limit));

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
     FROM book_authors ba
     INNER JOIN books b ON b.isbn13 = ba.isbn13
     LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
     LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
     WHERE ba.author_id = ?
     ORDER BY COALESCE(bp.total_loans, 0) DESC, (b.pub_year IS NULL) ASC, b.pub_year DESC, b.isbn13 ASC
     LIMIT ? OFFSET ?`,
    [authorId, limit, offset]
  );

  const books = await hydrateBooksWithAuthors(bookRows);

  return {
    author,
    books,
    totalBooks,
    page,
    limit,
    totalPages,
  };
}
