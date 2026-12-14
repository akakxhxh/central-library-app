import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { getDbPool } from './db.ts';
import {
  type BookJoinedRow,
  clampPositiveInt,
  hydrateBooksWithAuthors,
} from './libraryQueries.ts';
import type {
  ApiBook,
  ApiLibraryBookItem,
  ApiLibraryDetailResponse,
  ApiLibrarySummary,
  ApiPaginatedLibrariesResponse,
} from './libraryTypes.ts';
import {
  parsePositiveBigIntString,
  validateIsbn13Input,
} from './readingLogsService.ts';

const MAX_TITLE_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;

export class LibraryCollectionServiceError extends Error {
  httpStatus: number;
  code: string;
  category: string;

  constructor(httpStatus: number, code: string, message: string, category = '입력값 오류') {
    super(message);
    this.name = 'LibraryCollectionServiceError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.category = category;
  }
}

export function validateLibraryTitle(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new LibraryCollectionServiceError(
      400,
      'INVALID_LIBRARY_TITLE',
      '라이브러리 제목을 입력해 주세요.'
    );
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new LibraryCollectionServiceError(
      400,
      'EMPTY_LIBRARY_TITLE',
      '라이브러리 제목은 공백일 수 없습니다.'
    );
  }
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    throw new LibraryCollectionServiceError(
      400,
      'INVALID_LIBRARY_TITLE',
      '라이브러리 제목에 사용할 수 없는 제어 문자가 포함되어 있습니다.'
    );
  }
  if (trimmed.length > MAX_TITLE_LENGTH) {
    throw new LibraryCollectionServiceError(
      400,
      'LIBRARY_TITLE_TOO_LONG',
      `라이브러리 제목은 최대 ${MAX_TITLE_LENGTH}자까지 입력할 수 있습니다.`
    );
  }
  return trimmed;
}

export function validateLibraryDescription(raw: unknown): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  if (typeof raw !== 'string') {
    throw new LibraryCollectionServiceError(
      400,
      'INVALID_LIBRARY_DESCRIPTION',
      '라이브러리 설명 형식이 올바르지 않습니다.'
    );
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(trimmed)) {
    throw new LibraryCollectionServiceError(
      400,
      'INVALID_LIBRARY_DESCRIPTION',
      '라이브러리 설명에 사용할 수 없는 문자가 포함되어 있습니다.'
    );
  }
  if (trimmed.length > MAX_DESCRIPTION_LENGTH) {
    throw new LibraryCollectionServiceError(
      400,
      'LIBRARY_DESCRIPTION_TOO_LONG',
      `라이브러리 설명은 최대 ${MAX_DESCRIPTION_LENGTH}자까지 입력할 수 있습니다.`
    );
  }
  return trimmed;
}

export function parseLibraryVisibility(raw: unknown, defaultValue = false): boolean {
  if (raw === undefined) {
    return defaultValue;
  }
  if (typeof raw !== 'boolean') {
    throw new LibraryCollectionServiceError(
      400,
      'INVALID_VISIBILITY',
      '공개 여부 설정은 true 또는 false여야 합니다.'
    );
  }
  return raw;
}

function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

interface LibraryMetaRow extends RowDataPacket {
  library_id_str: string;
  member_id: number;
  owner_nickname: string;
  title: string;
  description: string | null;
  is_public: number | boolean;
  created_at_str: string;
  updated_at_str: string;
  has_account: number;
  book_cnt?: number;
  save_cnt?: number;
}

interface LibraryBookStatsRow extends RowDataPacket {
  library_id_str: string;
  book_cnt: number;
  latest_added_str: string | null;
}

interface LibrarySaveStatsRow extends RowDataPacket {
  library_id_str: string;
  save_cnt: number;
}

interface SavedFlagRow extends RowDataPacket {
  library_id_str: string;
}

interface LibraryBookIsbnRow extends RowDataPacket {
  library_id_str: string;
  isbn13: string;
  sort_order: number;
}

interface LibraryBookJoinedRow extends BookJoinedRow {
  sort_order: number;
  added_at_str: string;
}

interface CountRow extends RowDataPacket {
  total: number;
}

async function fetchBooksMapByIsbns(
  isbns: string[],
  conn?: PoolConnection
): Promise<Map<string, ApiBook>> {
  const map = new Map<string, ApiBook>();
  if (isbns.length === 0) return map;

  const uniqueIsbns = Array.from(new Set(isbns));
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
  for (const book of hydrated) {
    map.set(book.isbn, book);
  }
  return map;
}

async function hydrateLibrariesSummary(
  rows: LibraryMetaRow[],
  viewerMemberId: number | null,
  conn?: PoolConnection
): Promise<ApiLibrarySummary[]> {
  if (rows.length === 0) return [];
  const executor = conn ?? getDbPool();
  const libIds = rows.map((r) => String(r.library_id_str));
  const placeholders = libIds.map(() => '?').join(', ');

  const [bookStatsRows] = await executor.query<LibraryBookStatsRow[]>(
    `SELECT CAST(library_id AS CHAR) AS library_id_str,
            COUNT(*) AS book_cnt,
            DATE_FORMAT(MAX(added_at), '%Y-%m-%d') AS latest_added_str
     FROM library_books
     WHERE library_id IN (${placeholders})
     GROUP BY library_id`,
    libIds
  );

  const [saveStatsRows] = await executor.query<LibrarySaveStatsRow[]>(
    `SELECT CAST(library_id AS CHAR) AS library_id_str,
            COUNT(*) AS save_cnt
     FROM library_saves
     WHERE library_id IN (${placeholders})
     GROUP BY library_id`,
    libIds
  );

  let savedSet = new Set<string>();
  if (viewerMemberId !== null && viewerMemberId > 0) {
    const [savedRows] = await executor.query<SavedFlagRow[]>(
      `SELECT CAST(library_id AS CHAR) AS library_id_str
       FROM library_saves
       WHERE member_id = ? AND library_id IN (${placeholders})`,
      [viewerMemberId, ...libIds]
    );
    savedSet = new Set(savedRows.map((r) => String(r.library_id_str)));
  }

  const [bookOrderRows] = await executor.query<LibraryBookIsbnRow[]>(
    `SELECT CAST(library_id AS CHAR) AS library_id_str,
            isbn13,
            sort_order
     FROM library_books
     WHERE library_id IN (${placeholders})
     ORDER BY library_id ASC, sort_order ASC, added_at ASC, isbn13 ASC`,
    libIds
  );

  const isbnsByLib = new Map<string, string[]>();
  const previewIsbnsNeeded = new Set<string>();

  for (const row of bookOrderRows) {
    const lid = String(row.library_id_str);
    let list = isbnsByLib.get(lid);
    if (!list) {
      list = [];
      isbnsByLib.set(lid, list);
    }
    list.push(row.isbn13);
    if (list.length <= 4) {
      previewIsbnsNeeded.add(row.isbn13);
    }
  }

  const previewBookMap = await fetchBooksMapByIsbns(
    Array.from(previewIsbnsNeeded),
    conn
  );

  const bookCountMap = new Map<string, { count: number; latest: string | null }>();
  for (const r of bookStatsRows) {
    bookCountMap.set(String(r.library_id_str), {
      count: Number(r.book_cnt),
      latest: r.latest_added_str,
    });
  }

  const saveCountMap = new Map<string, number>();
  for (const r of saveStatsRows) {
    saveCountMap.set(String(r.library_id_str), Number(r.save_cnt));
  }

  return rows.map((row) => {
    const lid = String(row.library_id_str);
    const ownerId = Number(row.member_id);
    const orderedIsbns = isbnsByLib.get(lid) ?? [];
    const previewBooks = orderedIsbns
      .slice(0, 4)
      .map((isbn) => previewBookMap.get(isbn))
      .filter((b): b is ApiBook => Boolean(b));
    const stats = bookCountMap.get(lid);

    return {
      libraryId: lid,
      ownerMemberId: ownerId,
      ownerNickname: row.owner_nickname,
      isOwner: viewerMemberId !== null && viewerMemberId === ownerId,
      title: row.title,
      description: row.description,
      isPublic: Number(row.is_public) === 1,
      bookCount: stats ? stats.count : orderedIsbns.length,
      saveCount: saveCountMap.get(lid) ?? Number(row.save_cnt ?? 0),
      isSavedByMe: savedSet.has(lid),
      previewBooks,
      bookIsbns: orderedIsbns,
      createdAt: row.created_at_str,
      updatedAt: stats?.latest ?? row.updated_at_str,
      isDemoVirtualUser: Number(row.has_account) === 0,
    };
  });
}

async function fetchSingleLibrarySummary(
  libraryId: string,
  viewerMemberId: number | null,
  conn?: PoolConnection
): Promise<ApiLibrarySummary | null> {
  const executor = conn ?? getDbPool();
  const [rows] = await executor.query<LibraryMetaRow[]>(
    `SELECT CAST(l.library_id AS CHAR) AS library_id_str,
            l.member_id,
            m.nickname AS owner_nickname,
            l.title,
            l.description,
            l.is_public,
            DATE_FORMAT(l.created_at, '%Y-%m-%d') AS created_at_str,
            DATE_FORMAT(l.created_at, '%Y-%m-%d') AS updated_at_str,
            CASE WHEN ma.member_id IS NULL THEN 0 ELSE 1 END AS has_account
     FROM libraries l
     INNER JOIN members m ON m.member_id = l.member_id
     LEFT JOIN member_accounts ma ON ma.member_id = l.member_id
     WHERE l.library_id = ?
     LIMIT 1`,
    [libraryId]
  );

  if (rows.length === 0) return null;
  const hydrated = await hydrateLibrariesSummary(rows, viewerMemberId, conn);
  return hydrated[0] ?? null;
}

export async function listPublicLibraries(
  options: {
    q?: string;
    sort?: string;
    page?: number;
    limit?: number;
  },
  viewerMemberId: number | null
): Promise<ApiPaginatedLibrariesResponse> {
  const pool = getDbPool();
  const page = clampPositiveInt(options.page, 1, 1, 1000);
  const limit = clampPositiveInt(options.limit, 12, 1, 24);
  const sort = options.sort === 'popular' ? 'popular' : 'latest';

  const conditions: string[] = ['l.is_public = 1'];
  const params: unknown[] = [];

  const q = options.q?.trim();
  if (q) {
    const escaped = `%${escapeLikePattern(q)}%`;
    conditions.push(
      `(l.title LIKE ? ESCAPE '\\\\' OR COALESCE(l.description, '') LIKE ? ESCAPE '\\\\' OR m.nickname LIKE ? ESCAPE '\\\\')`
    );
    params.push(escaped, escaped, escaped);
  }

  const whereSql = conditions.join(' AND ');

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS total
     FROM libraries l
     INNER JOIN members m ON m.member_id = l.member_id
     WHERE ${whereSql}`,
    params
  );

  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  const orderBySql =
    sort === 'popular'
      ? 'save_cnt DESC, l.created_at DESC, l.library_id DESC'
      : 'l.created_at DESC, l.library_id DESC';

  const [rows] = await pool.query<LibraryMetaRow[]>(
    `SELECT CAST(l.library_id AS CHAR) AS library_id_str,
            l.member_id,
            m.nickname AS owner_nickname,
            l.title,
            l.description,
            l.is_public,
            DATE_FORMAT(l.created_at, '%Y-%m-%d') AS created_at_str,
            DATE_FORMAT(l.created_at, '%Y-%m-%d') AS updated_at_str,
            CASE WHEN ma.member_id IS NULL THEN 0 ELSE 1 END AS has_account,
            (SELECT COUNT(*) FROM library_saves ls WHERE ls.library_id = l.library_id) AS save_cnt
     FROM libraries l
     INNER JOIN members m ON m.member_id = l.member_id
     LEFT JOIN member_accounts ma ON ma.member_id = l.member_id
     WHERE ${whereSql}
     ORDER BY ${orderBySql}
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const items = await hydrateLibrariesSummary(rows, viewerMemberId);

  return {
    items,
    total,
    page: clampedPage,
    limit,
    totalPages,
  };
}

export async function listMyLibraries(
  memberId: number,
  options?: { page?: number; limit?: number }
): Promise<ApiPaginatedLibrariesResponse> {
  const pool = getDbPool();
  const page = clampPositiveInt(options?.page, 1, 1, 1000);
  const limit = clampPositiveInt(options?.limit, 24, 1, 50);

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS total FROM libraries WHERE member_id = ?`,
    [memberId]
  );
  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  const [rows] = await pool.query<LibraryMetaRow[]>(
    `SELECT CAST(l.library_id AS CHAR) AS library_id_str,
            l.member_id,
            m.nickname AS owner_nickname,
            l.title,
            l.description,
            l.is_public,
            DATE_FORMAT(l.created_at, '%Y-%m-%d') AS created_at_str,
            DATE_FORMAT(l.created_at, '%Y-%m-%d') AS updated_at_str,
            CASE WHEN ma.member_id IS NULL THEN 0 ELSE 1 END AS has_account
     FROM libraries l
     INNER JOIN members m ON m.member_id = l.member_id
     LEFT JOIN member_accounts ma ON ma.member_id = l.member_id
     WHERE l.member_id = ?
     ORDER BY l.created_at DESC, l.library_id DESC
     LIMIT ? OFFSET ?`,
    [memberId, limit, offset]
  );

  const items = await hydrateLibrariesSummary(rows, memberId);
  return { items, total, page: clampedPage, limit, totalPages };
}

export async function listSavedLibraries(
  memberId: number,
  options?: { page?: number; limit?: number }
): Promise<ApiPaginatedLibrariesResponse> {
  const pool = getDbPool();
  const page = clampPositiveInt(options?.page, 1, 1, 1000);
  const limit = clampPositiveInt(options?.limit, 24, 1, 50);

  // Strictly only return saved libraries that are currently public (or owned by viewer)
  // Private libraries keep their library_saves relationship in DB without leaking metadata
  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS total
     FROM library_saves ls
     INNER JOIN libraries l ON l.library_id = ls.library_id
     WHERE ls.member_id = ?
       AND (l.is_public = 1 OR l.member_id = ?)`,
    [memberId, memberId]
  );

  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  const [rows] = await pool.query<LibraryMetaRow[]>(
    `SELECT CAST(l.library_id AS CHAR) AS library_id_str,
            l.member_id,
            m.nickname AS owner_nickname,
            l.title,
            l.description,
            l.is_public,
            DATE_FORMAT(l.created_at, '%Y-%m-%d') AS created_at_str,
            DATE_FORMAT(l.created_at, '%Y-%m-%d') AS updated_at_str,
            CASE WHEN ma.member_id IS NULL THEN 0 ELSE 1 END AS has_account
     FROM library_saves ls
     INNER JOIN libraries l ON l.library_id = ls.library_id
     INNER JOIN members m ON m.member_id = l.member_id
     LEFT JOIN member_accounts ma ON ma.member_id = l.member_id
     WHERE ls.member_id = ?
       AND (l.is_public = 1 OR l.member_id = ?)
     ORDER BY ls.saved_at DESC, l.library_id DESC
     LIMIT ? OFFSET ?`,
    [memberId, memberId, limit, offset]
  );

  const items = await hydrateLibrariesSummary(rows, memberId);
  return { items, total, page: clampedPage, limit, totalPages };
}

export async function getLibraryDetail(
  rawLibraryId: unknown,
  viewerMemberId: number | null,
  options?: { page?: number; limit?: number }
): Promise<ApiLibraryDetailResponse> {
  const libraryId = parsePositiveBigIntString(
    rawLibraryId,
    'INVALID_LIBRARY_ID',
    '유효하지 않은 라이브러리 번호입니다.'
  );
  const page = clampPositiveInt(options?.page, 1, 1, 1000);
  const limit = clampPositiveInt(options?.limit, 50, 1, 100);
  const pool = getDbPool();

  const [metaRows] = await pool.query<
    (RowDataPacket & { member_id: number; is_public: number | boolean })[]
  >(
    `SELECT member_id, is_public
     FROM libraries
     WHERE library_id = ?
     LIMIT 1`,
    [libraryId]
  );

  if (metaRows.length === 0) {
    throw new LibraryCollectionServiceError(
      404,
      'LIBRARY_NOT_FOUND',
      '요청하신 라이브러리를 찾을 수 없습니다.',
      '조회 결과 없음'
    );
  }

  const ownerId = Number(metaRows[0].member_id);
  const isPublic = Number(metaRows[0].is_public) === 1;
  const isOwner = viewerMemberId !== null && viewerMemberId === ownerId;

  if (!isPublic && !isOwner) {
    throw new LibraryCollectionServiceError(
      403,
      'PRIVATE_LIBRARY_FORBIDDEN',
      '비공개로 설정된 라이브러리입니다. 소유자만 열람할 수 있습니다.',
      '접근 권한 없음'
    );
  }

  const summary = await fetchSingleLibrarySummary(libraryId, viewerMemberId);
  if (!summary) {
    throw new LibraryCollectionServiceError(
      404,
      'LIBRARY_NOT_FOUND',
      '요청하신 라이브러리를 찾을 수 없습니다.',
      '조회 결과 없음'
    );
  }

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS total FROM library_books WHERE library_id = ?`,
    [libraryId]
  );
  const totalBooks = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalBooks / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  const [bookRows] = await pool.query<LibraryBookJoinedRow[]>(
    `SELECT lb.sort_order,
            DATE_FORMAT(lb.added_at, '%Y-%m-%d %H:%i:%s') AS added_at_str,
            b.isbn13,
            b.title,
            b.publisher,
            b.pub_year,
            b.kdc_code,
            km.kdc_name,
            bp.kdc_detail,
            bp.copy_count,
            COALESCE(bp.total_loans, 0) AS total_loans
     FROM library_books lb
     INNER JOIN books b ON b.isbn13 = lb.isbn13
     LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
     LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
     WHERE lb.library_id = ?
     ORDER BY lb.sort_order ASC, lb.added_at ASC, lb.isbn13 ASC
     LIMIT ? OFFSET ?`,
    [libraryId, limit, offset]
  );

  const hydratedBooks = await hydrateBooksWithAuthors(bookRows);
  const bookByIsbn = new Map<string, ApiBook>();
  for (const b of hydratedBooks) {
    bookByIsbn.set(b.isbn, b);
  }

  const books: ApiLibraryBookItem[] = bookRows.map((row) => ({
    sortOrder: Number(row.sort_order),
    addedAt: row.added_at_str,
    book: bookByIsbn.get(row.isbn13) ?? {
      isbn: row.isbn13,
      title: row.title,
      publisher: row.publisher,
      publishYear: row.pub_year,
      kdcCode: null,
      kdcRawCode: row.kdc_code,
      kdcName: row.kdc_name,
      kdcDetail: row.kdc_detail,
      copyCount: row.copy_count,
      loanCount: Number(row.total_loans ?? 0),
      authors: [],
    },
  }));

  return {
    library: summary,
    books,
    totalBooks,
    page: clampedPage,
    limit,
    totalPages,
  };
}

export async function createMemberLibrary(
  memberId: number,
  payload: {
    title: unknown;
    description?: unknown;
    isPublic?: unknown;
    initialIsbn13?: unknown;
  }
): Promise<ApiLibrarySummary> {
  const title = validateLibraryTitle(payload.title);
  const description = validateLibraryDescription(payload.description);
  const isPublic = parseLibraryVisibility(payload.isPublic, false); // Default: private (비공개)
  const initialIsbn13 =
    payload.initialIsbn13 !== undefined && payload.initialIsbn13 !== null && payload.initialIsbn13 !== ''
      ? validateIsbn13Input(payload.initialIsbn13)
      : null;

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    await conn.query(
      `INSERT INTO libraries (member_id, title, description, is_public)
       VALUES (?, ?, ?, ?)`,
      [memberId, title, description, isPublic ? 1 : 0]
    );

    const [idRows] = await conn.query<(RowDataPacket & { id_str: string })[]>(
      `SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id_str`
    );
    const createdId = parsePositiveBigIntString(
      idRows[0]?.id_str,
      'LIBRARY_CREATE_FAILED',
      '라이브러리 생성 후 식별자를 확인하지 못했습니다.'
    );

    if (initialIsbn13) {
      const [bookRows] = await conn.query<RowDataPacket[]>(
        `SELECT isbn13 FROM books WHERE isbn13 = ? LIMIT 1`,
        [initialIsbn13]
      );
      if (bookRows.length === 0) {
        throw new LibraryCollectionServiceError(
          404,
          'BOOK_NOT_FOUND',
          '선택한 도서를 데이터베이스에서 찾을 수 없습니다.',
          '조회 결과 없음'
        );
      }
      await conn.query(
        `INSERT INTO library_books (library_id, isbn13, sort_order)
         VALUES (?, ?, 1)`,
        [createdId, initialIsbn13]
      );
    }

    const summary = await fetchSingleLibrarySummary(createdId, memberId, conn);
    await conn.commit();

    if (!summary) {
      throw new LibraryCollectionServiceError(
        500,
        'LIBRARY_CREATE_FAILED',
        '라이브러리를 생성했으나 조회에 실패했습니다.',
        '서버 오류'
      );
    }
    return summary;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function updateMemberLibrary(
  memberId: number,
  rawLibraryId: unknown,
  payload: {
    title?: unknown;
    description?: unknown;
    isPublic?: unknown;
  }
): Promise<ApiLibrarySummary> {
  const libraryId = parsePositiveBigIntString(
    rawLibraryId,
    'INVALID_LIBRARY_ID',
    '유효하지 않은 라이브러리 번호입니다.'
  );

  const hasTitle = payload.title !== undefined;
  const hasDesc = payload.description !== undefined;
  const hasPublic = payload.isPublic !== undefined;

  if (!hasTitle && !hasDesc && !hasPublic) {
    throw new LibraryCollectionServiceError(
      400,
      'NO_UPDATE_FIELDS',
      '수정할 항목을 하나 이상 입력해 주세요.'
    );
  }

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [rows] = await conn.query<
      (RowDataPacket & {
        member_id: number;
        title: string;
        description: string | null;
        is_public: number | boolean;
      })[]
    >(
      `SELECT member_id, title, description, is_public
       FROM libraries
       WHERE library_id = ?
       FOR UPDATE`,
      [libraryId]
    );

    if (rows.length === 0) {
      throw new LibraryCollectionServiceError(
        404,
        'LIBRARY_NOT_FOUND',
        '수정할 라이브러리를 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    const existing = rows[0];
    if (Number(existing.member_id) !== memberId) {
      throw new LibraryCollectionServiceError(
        403,
        'FORBIDDEN_LIBRARY_ACCESS',
        '본인이 만든 라이브러리만 수정할 수 있습니다.',
        '권한 오류'
      );
    }

    const nextTitle = hasTitle ? validateLibraryTitle(payload.title) : existing.title;
    const nextDescription = hasDesc
      ? validateLibraryDescription(payload.description)
      : existing.description;
    const nextIsPublic = hasPublic
      ? parseLibraryVisibility(payload.isPublic)
      : Number(existing.is_public) === 1;

    await conn.query(
      `UPDATE libraries
       SET title = ?, description = ?, is_public = ?
       WHERE library_id = ? AND member_id = ?`,
      [nextTitle, nextDescription, nextIsPublic ? 1 : 0, libraryId, memberId]
    );

    const updated = await fetchSingleLibrarySummary(libraryId, memberId, conn);
    await conn.commit();

    if (!updated) {
      throw new LibraryCollectionServiceError(
        500,
        'LIBRARY_UPDATE_FAILED',
        '라이브러리 수정 후 조회에 실패했습니다.',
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

export async function deleteMemberLibrary(
  memberId: number,
  rawLibraryId: unknown
): Promise<{ deletedLibraryId: string }> {
  const libraryId = parsePositiveBigIntString(
    rawLibraryId,
    'INVALID_LIBRARY_ID',
    '유효하지 않은 라이브러리 번호입니다.'
  );

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [rows] = await conn.query<(RowDataPacket & { member_id: number })[]>(
      `SELECT member_id
       FROM libraries
       WHERE library_id = ?
       FOR UPDATE`,
      [libraryId]
    );

    if (rows.length === 0) {
      throw new LibraryCollectionServiceError(
        404,
        'LIBRARY_NOT_FOUND',
        '삭제할 라이브러리를 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    if (Number(rows[0].member_id) !== memberId) {
      throw new LibraryCollectionServiceError(
        403,
        'FORBIDDEN_LIBRARY_ACCESS',
        '본인이 만든 라이브러리만 삭제할 수 있습니다.',
        '권한 오류'
      );
    }

    // Explicitly clean dependent rows inside the same transaction
    await conn.query(`DELETE FROM library_saves WHERE library_id = ?`, [libraryId]);
    await conn.query(`DELETE FROM library_books WHERE library_id = ?`, [libraryId]);
    await conn.query(
      `DELETE FROM libraries WHERE library_id = ? AND member_id = ?`,
      [libraryId, memberId]
    );

    await conn.commit();
    return { deletedLibraryId: libraryId };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function addBookToMemberLibrary(
  memberId: number,
  rawLibraryId: unknown,
  rawIsbn13: unknown
): Promise<ApiLibrarySummary> {
  const libraryId = parsePositiveBigIntString(
    rawLibraryId,
    'INVALID_LIBRARY_ID',
    '유효하지 않은 라이브러리 번호입니다.'
  );
  const isbn13 = validateIsbn13Input(rawIsbn13);

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [libRows] = await conn.query<(RowDataPacket & { member_id: number })[]>(
      `SELECT member_id FROM libraries WHERE library_id = ? FOR UPDATE`,
      [libraryId]
    );

    if (libRows.length === 0) {
      throw new LibraryCollectionServiceError(
        404,
        'LIBRARY_NOT_FOUND',
        '대상 라이브러리를 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    if (Number(libRows[0].member_id) !== memberId) {
      throw new LibraryCollectionServiceError(
        403,
        'FORBIDDEN_LIBRARY_ACCESS',
        '본인이 만든 라이브러리에만 도서를 추가할 수 있습니다.',
        '권한 오류'
      );
    }

    const [bookRows] = await conn.query<RowDataPacket[]>(
      `SELECT isbn13 FROM books WHERE isbn13 = ? LIMIT 1`,
      [isbn13]
    );
    if (bookRows.length === 0) {
      throw new LibraryCollectionServiceError(
        404,
        'BOOK_NOT_FOUND',
        '도서관 장서 데이터베이스에서 해당 ISBN13 도서를 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    const [maxRows] = await conn.query<(RowDataPacket & { next_order: number })[]>(
      `SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order
       FROM library_books
       WHERE library_id = ?`,
      [libraryId]
    );
    const nextOrder = Math.max(1, Number(maxRows[0]?.next_order ?? 1));

    await conn.query(
      `INSERT INTO library_books (library_id, isbn13, sort_order)
       VALUES (?, ?, ?)`,
      [libraryId, isbn13, nextOrder]
    );

    const updated = await fetchSingleLibrarySummary(libraryId, memberId, conn);
    await conn.commit();

    if (!updated) {
      throw new LibraryCollectionServiceError(
        500,
        'LIBRARY_BOOK_ADD_FAILED',
        '도서 추가 후 라이브러리 조회에 실패했습니다.',
        '서버 오류'
      );
    }
    return updated;
  } catch (err) {
    await conn.rollback().catch(() => {});
    const dbErr = err as { code?: string };
    if (dbErr?.code === 'ER_DUP_ENTRY') {
      throw new LibraryCollectionServiceError(
        409,
        'BOOK_ALREADY_IN_LIBRARY',
        '이미 이 라이브러리에 등록된 도서입니다.',
        '중복 등록'
      );
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function removeBookFromMemberLibrary(
  memberId: number,
  rawLibraryId: unknown,
  rawIsbn13: unknown
): Promise<ApiLibrarySummary> {
  const libraryId = parsePositiveBigIntString(
    rawLibraryId,
    'INVALID_LIBRARY_ID',
    '유효하지 않은 라이브러리 번호입니다.'
  );
  const isbn13 = validateIsbn13Input(rawIsbn13);

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [libRows] = await conn.query<(RowDataPacket & { member_id: number })[]>(
      `SELECT member_id FROM libraries WHERE library_id = ? FOR UPDATE`,
      [libraryId]
    );

    if (libRows.length === 0) {
      throw new LibraryCollectionServiceError(
        404,
        'LIBRARY_NOT_FOUND',
        '대상 라이브러리를 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    if (Number(libRows[0].member_id) !== memberId) {
      throw new LibraryCollectionServiceError(
        403,
        'FORBIDDEN_LIBRARY_ACCESS',
        '본인이 만든 라이브러리에서만 도서를 제거할 수 있습니다.',
        '권한 오류'
      );
    }

    const [delRes] = await conn.query<{ affectedRows?: number } & RowDataPacket[]>(
      `DELETE FROM library_books WHERE library_id = ? AND isbn13 = ?`,
      [libraryId, isbn13]
    );
    const affected = Number((delRes as unknown as { affectedRows?: number }).affectedRows ?? 0);
    if (affected === 0) {
      throw new LibraryCollectionServiceError(
        404,
        'BOOK_NOT_IN_LIBRARY',
        '이 라이브러리에 해당 도서가 등록되어 있지 않습니다.',
        '조회 결과 없음'
      );
    }

    const updated = await fetchSingleLibrarySummary(libraryId, memberId, conn);
    await conn.commit();

    if (!updated) {
      throw new LibraryCollectionServiceError(
        500,
        'LIBRARY_BOOK_REMOVE_FAILED',
        '도서 제거 후 라이브러리 조회에 실패했습니다.',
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

export async function reorderMemberLibraryBooks(
  memberId: number,
  rawLibraryId: unknown,
  rawOrderedIsbns: unknown
): Promise<ApiLibrarySummary> {
  const libraryId = parsePositiveBigIntString(
    rawLibraryId,
    'INVALID_LIBRARY_ID',
    '유효하지 않은 라이브러리 번호입니다.'
  );

  if (!Array.isArray(rawOrderedIsbns)) {
    throw new LibraryCollectionServiceError(
      400,
      'INVALID_BOOK_ORDER',
      '도서 순서 목록(isbn13 배열) 형식이 올바르지 않습니다.'
    );
  }

  const orderedIsbns: string[] = [];
  const seen = new Set<string>();
  for (const item of rawOrderedIsbns) {
    const clean = validateIsbn13Input(item);
    if (seen.has(clean)) {
      throw new LibraryCollectionServiceError(
        400,
        'DUPLICATE_ISBN_IN_ORDER',
        '도서 순서 목록에 중복된 ISBN13이 포함되어 있습니다.'
      );
    }
    seen.add(clean);
    orderedIsbns.push(clean);
  }

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [libRows] = await conn.query<(RowDataPacket & { member_id: number })[]>(
      `SELECT member_id FROM libraries WHERE library_id = ? FOR UPDATE`,
      [libraryId]
    );

    if (libRows.length === 0) {
      throw new LibraryCollectionServiceError(
        404,
        'LIBRARY_NOT_FOUND',
        '대상 라이브러리를 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    if (Number(libRows[0].member_id) !== memberId) {
      throw new LibraryCollectionServiceError(
        403,
        'FORBIDDEN_LIBRARY_ACCESS',
        '본인이 만든 라이브러리의 도서 순서만 변경할 수 있습니다.',
        '권한 오류'
      );
    }

    const [existingRows] = await conn.query<(RowDataPacket & { isbn13: string })[]>(
      `SELECT isbn13 FROM library_books WHERE library_id = ? FOR UPDATE`,
      [libraryId]
    );

    const existingSet = new Set(existingRows.map((r) => r.isbn13));
    if (
      existingSet.size !== orderedIsbns.length ||
      orderedIsbns.some((isbn) => !existingSet.has(isbn))
    ) {
      throw new LibraryCollectionServiceError(
        400,
        'BOOK_ORDER_MISMATCH',
        '순서 변경 요청이 현재 라이브러리에 담긴 도서 목록과 일치하지 않습니다.'
      );
    }

    for (let i = 0; i < orderedIsbns.length; i += 1) {
      await conn.query(
        `UPDATE library_books
         SET sort_order = ?
         WHERE library_id = ? AND isbn13 = ?`,
        [i + 1, libraryId, orderedIsbns[i]]
      );
    }

    const updated = await fetchSingleLibrarySummary(libraryId, memberId, conn);
    await conn.commit();

    if (!updated) {
      throw new LibraryCollectionServiceError(
        500,
        'LIBRARY_REORDER_FAILED',
        '도서 순서 변경 후 조회에 실패했습니다.',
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

export async function savePublicLibrary(
  memberId: number,
  rawLibraryId: unknown
): Promise<{ libraryId: string; saved: boolean; saveCount: number }> {
  const libraryId = parsePositiveBigIntString(
    rawLibraryId,
    'INVALID_LIBRARY_ID',
    '유효하지 않은 라이브러리 번호입니다.'
  );

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [libRows] = await conn.query<
      (RowDataPacket & { member_id: number; is_public: number | boolean })[]
    >(
      `SELECT member_id, is_public
       FROM libraries
       WHERE library_id = ?
       FOR UPDATE`,
      [libraryId]
    );

    if (libRows.length === 0) {
      throw new LibraryCollectionServiceError(
        404,
        'LIBRARY_NOT_FOUND',
        '저장할 라이브러리를 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    const target = libRows[0];
    if (Number(target.is_public) !== 1) {
      throw new LibraryCollectionServiceError(
        403,
        'PRIVATE_LIBRARY_SAVE_FORBIDDEN',
        '비공개 라이브러리는 내 서재에 저장할 수 없습니다.',
        '권한 오류'
      );
    }

    if (Number(target.member_id) === memberId) {
      throw new LibraryCollectionServiceError(
        400,
        'CANNOT_SAVE_OWN_LIBRARY',
        '본인이 만든 라이브러리는 [내가 만든 라이브러리]에서 바로 확인할 수 있습니다.'
      );
    }

    await conn.query(
      `INSERT INTO library_saves (member_id, library_id)
       VALUES (?, ?)`,
      [memberId, libraryId]
    );

    const [cntRows] = await conn.query<(RowDataPacket & { cnt: number })[]>(
      `SELECT COUNT(*) AS cnt FROM library_saves WHERE library_id = ?`,
      [libraryId]
    );

    await conn.commit();
    return {
      libraryId,
      saved: true,
      saveCount: Number(cntRows[0]?.cnt ?? 0),
    };
  } catch (err) {
    await conn.rollback().catch(() => {});
    const dbErr = err as { code?: string };
    if (dbErr?.code === 'ER_DUP_ENTRY') {
      throw new LibraryCollectionServiceError(
        409,
        'ALREADY_SAVED_LIBRARY',
        '이미 저장한 라이브러리입니다.',
        '중복 저장'
      );
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function unsaveLibrary(
  memberId: number,
  rawLibraryId: unknown
): Promise<{ libraryId: string; saved: boolean; saveCount: number }> {
  const libraryId = parsePositiveBigIntString(
    rawLibraryId,
    'INVALID_LIBRARY_ID',
    '유효하지 않은 라이브러리 번호입니다.'
  );

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    await conn.query(
      `DELETE FROM library_saves WHERE member_id = ? AND library_id = ?`,
      [memberId, libraryId]
    );

    const [cntRows] = await conn.query<(RowDataPacket & { cnt: number })[]>(
      `SELECT COUNT(*) AS cnt FROM library_saves WHERE library_id = ?`,
      [libraryId]
    );

    await conn.commit();
    return {
      libraryId,
      saved: false,
      saveCount: Number(cntRows[0]?.cnt ?? 0),
    };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}
