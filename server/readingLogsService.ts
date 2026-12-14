import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { getDbPool } from './db.ts';
import {
  type BookJoinedRow,
  clampPositiveInt,
  hydrateBooksWithAuthors,
  normalizeIsbnInput,
} from './libraryQueries.ts';
import type {
  ApiBook,
  ApiLoanRecordItem,
  ApiPaginatedLoansResponse,
  ApiPaginatedReadingLogsResponse,
  ApiReadingLogItem,
  ReadingSource,
} from './libraryTypes.ts';
import { invalidateMemberRecommendationCache } from './recommendationService.ts';

export const ALLOWED_READING_SOURCES = ['onsite', 'borrowed', 'personal'] as const;

export class ReadingLogServiceError extends Error {
  httpStatus: number;
  code: string;
  category: string;

  constructor(httpStatus: number, code: string, message: string, category = '입력값 오류') {
    super(message);
    this.name = 'ReadingLogServiceError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.category = category;
  }
}

export function getKstTodayString(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function parsePositiveBigIntString(
  raw: unknown,
  code = 'INVALID_READING_ID',
  message = '유효하지 않은 독서 기록 번호입니다.'
): string {
  const str = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim() : '';
  if (!/^[1-9]\d{0,18}$/.test(str)) {
    throw new ReadingLogServiceError(400, code, message, '입력값 오류');
  }
  try {
    const val = BigInt(str);
    if (val <= 0n || val > 9223372036854775807n) {
      throw new ReadingLogServiceError(400, code, message, '입력값 오류');
    }
    return val.toString();
  } catch (err) {
    if (err instanceof ReadingLogServiceError) throw err;
    throw new ReadingLogServiceError(400, code, message, '입력값 오류');
  }
}

export function validateIsbn13Input(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new ReadingLogServiceError(
      400,
      'INVALID_ISBN13',
      '유효한 13자리 ISBN을 입력해 주세요.',
      '입력값 오류'
    );
  }
  const normalized = normalizeIsbnInput(raw);
  if (!/^\d{13}$/.test(normalized)) {
    throw new ReadingLogServiceError(
      400,
      'INVALID_ISBN13',
      'ISBN13은 숫자 13자리여야 합니다.',
      '입력값 오류'
    );
  }
  return normalized;
}

export function validateAndNormalizeReadingDate(
  raw: unknown,
  kstToday: string = getKstTodayString()
): string {
  if (raw === undefined || raw === null || raw === '') {
    return kstToday;
  }
  if (typeof raw !== 'string') {
    throw new ReadingLogServiceError(
      400,
      'INVALID_READING_DATE',
      '독서 날짜 형식이 올바르지 않습니다. (YYYY-MM-DD)',
      '입력값 오류'
    );
  }
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new ReadingLogServiceError(
      400,
      'INVALID_READING_DATE',
      '독서 날짜는 YYYY-MM-DD 형식으로 입력해 주세요.',
      '입력값 오류'
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    throw new ReadingLogServiceError(
      400,
      'INVALID_READING_DATE',
      '존재하지 않는 달력 날짜입니다.',
      '입력값 오류'
    );
  }

  if (trimmed < '1900-01-01') {
    throw new ReadingLogServiceError(
      400,
      'READING_DATE_TOO_OLD',
      '1900년 이후의 날짜만 등록할 수 있습니다.',
      '입력값 오류'
    );
  }

  if (trimmed > kstToday) {
    throw new ReadingLogServiceError(
      400,
      'FUTURE_READING_DATE',
      `미래 날짜(${trimmed})는 독서 기록으로 등록할 수 없습니다. (오늘: ${kstToday})`,
      '입력값 오류'
    );
  }

  return trimmed;
}

export function validateReadingSource(
  raw: unknown,
  defaultSource: ReadingSource = 'personal'
): ReadingSource {
  if (raw === undefined || raw === null || raw === '') {
    return defaultSource;
  }
  if (typeof raw !== 'string') {
    throw new ReadingLogServiceError(
      400,
      'INVALID_READING_SOURCE',
      '독서 출처(reading_source) 값이 올바르지 않습니다.',
      '입력값 오류'
    );
  }
  const trimmed = raw.trim() as ReadingSource;
  if (!(ALLOWED_READING_SOURCES as readonly string[]).includes(trimmed)) {
    throw new ReadingLogServiceError(
      400,
      'INVALID_READING_SOURCE',
      '허용되지 않는 독서 출처입니다. (onsite, borrowed, personal 중 선택)',
      '입력값 오류'
    );
  }
  return trimmed;
}

function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

interface ReadingLogJoinedRow extends BookJoinedRow {
  reading_id_str: string;
  member_id: number;
  reading_date_str: string;
  reading_source: ReadingSource;
  created_at_str: string;
}

interface CountRow extends RowDataPacket {
  total: number;
}

interface MonthlyCountRow extends RowDataPacket {
  m: number;
  cnt: number;
}

interface LoanJoinedRow extends BookJoinedRow {
  loan_id: number;
  member_id: number;
  loan_date_str: string;
  return_date_str: string | null;
}

async function hydrateReadingLogRows(rows: ReadingLogJoinedRow[]): Promise<ApiReadingLogItem[]> {
  if (rows.length === 0) return [];
  const books = await hydrateBooksWithAuthors(rows);
  const bookMap = new Map<string, ApiBook>();
  for (const b of books) {
    bookMap.set(b.isbn, b);
  }

  return rows.map((row) => ({
    readingId: String(row.reading_id_str),
    memberId: Number(row.member_id),
    isbn13: row.isbn13,
    readingDate: row.reading_date_str,
    readingSource: row.reading_source,
    createdAt: row.created_at_str,
    book: bookMap.get(row.isbn13) ?? {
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
}

async function fetchSingleReadingLogById(
  readingId: string,
  conn?: PoolConnection
): Promise<ApiReadingLogItem | null> {
  const executor = conn ?? getDbPool();
  const [rows] = await executor.query<ReadingLogJoinedRow[]>(
    `SELECT CAST(rl.reading_id AS CHAR) AS reading_id_str,
            rl.member_id,
            rl.isbn13,
            DATE_FORMAT(rl.reading_date, '%Y-%m-%d') AS reading_date_str,
            rl.reading_source,
            DATE_FORMAT(rl.created_at, '%Y-%m-%d %H:%i:%s') AS created_at_str,
            b.title,
            b.publisher,
            b.pub_year,
            b.kdc_code,
            km.kdc_name,
            bp.kdc_detail,
            bp.copy_count,
            COALESCE(bp.total_loans, 0) AS total_loans
     FROM reading_logs rl
     INNER JOIN books b ON b.isbn13 = rl.isbn13
     LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
     LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
     WHERE rl.reading_id = ?
     LIMIT 1`,
    [readingId]
  );

  if (rows.length === 0) return null;
  const hydrated = await hydrateReadingLogRows(rows);
  return hydrated[0] ?? null;
}

export async function listMemberReadingLogs(
  memberId: number,
  options?: {
    q?: string;
    source?: string;
    page?: number;
    limit?: number;
  }
): Promise<ApiPaginatedReadingLogsResponse> {
  const pool = getDbPool();
  const page = clampPositiveInt(options?.page, 1, 1, 1000);
  const limit = clampPositiveInt(options?.limit, 20, 1, 50);
  const kstToday = getKstTodayString();
  const currentYear = Number(kstToday.slice(0, 4));

  const conditions: string[] = ['rl.member_id = ?'];
  const params: unknown[] = [memberId];

  const rawSource = options?.source?.trim();
  if (rawSource && rawSource !== 'all') {
    const validSource = validateReadingSource(rawSource);
    conditions.push('rl.reading_source = ?');
    params.push(validSource);
  }

  const q = options?.q?.trim();
  if (q) {
    const escaped = `%${escapeLikePattern(q)}%`;
    const cleanIsbn = normalizeIsbnInput(q);
    if (cleanIsbn.length >= 6 && /^\d+$/.test(cleanIsbn)) {
      conditions.push(
        `(b.title LIKE ? ESCAPE '\\\\' OR b.isbn13 LIKE ? OR EXISTS (
          SELECT 1 FROM book_authors ba
          INNER JOIN authors a ON a.author_id = ba.author_id
          WHERE ba.isbn13 = b.isbn13 AND a.author_name LIKE ? ESCAPE '\\\\'
        ))`
      );
      params.push(escaped, `${cleanIsbn}%`, escaped);
    } else {
      conditions.push(
        `(b.title LIKE ? ESCAPE '\\\\' OR EXISTS (
          SELECT 1 FROM book_authors ba
          INNER JOIN authors a ON a.author_id = ba.author_id
          WHERE ba.isbn13 = b.isbn13 AND a.author_name LIKE ? ESCAPE '\\\\'
        ))`
      );
      params.push(escaped, escaped);
    }
  }

  const whereSql = conditions.join(' AND ');

  const [countRows] = await pool.query<CountRow[]>(
    `SELECT COUNT(*) AS total
     FROM reading_logs rl
     INNER JOIN books b ON b.isbn13 = rl.isbn13
     WHERE ${whereSql}`,
    params
  );

  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  const [rows] = await pool.query<ReadingLogJoinedRow[]>(
    `SELECT CAST(rl.reading_id AS CHAR) AS reading_id_str,
            rl.member_id,
            rl.isbn13,
            DATE_FORMAT(rl.reading_date, '%Y-%m-%d') AS reading_date_str,
            rl.reading_source,
            DATE_FORMAT(rl.created_at, '%Y-%m-%d %H:%i:%s') AS created_at_str,
            b.title,
            b.publisher,
            b.pub_year,
            b.kdc_code,
            km.kdc_name,
            bp.kdc_detail,
            bp.copy_count,
            COALESCE(bp.total_loans, 0) AS total_loans
     FROM reading_logs rl
     INNER JOIN books b ON b.isbn13 = rl.isbn13
     LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
     LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
     WHERE ${whereSql}
     ORDER BY rl.reading_date DESC, rl.reading_id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const [monthlyRows] = await pool.query<MonthlyCountRow[]>(
    `SELECT MONTH(reading_date) AS m, COUNT(*) AS cnt
     FROM reading_logs
     WHERE member_id = ? AND YEAR(reading_date) = ?
     GROUP BY MONTH(reading_date)`,
    [memberId, currentYear]
  );

  const monthMap = new Map<number, number>();
  for (const r of monthlyRows) {
    monthMap.set(Number(r.m), Number(r.cnt));
  }
  const monthlyCounts = Array.from({ length: 12 }, (_, idx) => ({
    month: `${idx + 1}월`,
    count: monthMap.get(idx + 1) ?? 0,
  }));

  const items = await hydrateReadingLogRows(rows);

  return {
    items,
    total,
    page: clampedPage,
    limit,
    totalPages,
    kstToday,
    monthlyCounts,
  };
}

export async function listMemberLoansReadOnly(
  memberId: number,
  options?: {
    q?: string;
    page?: number;
    limit?: number;
  }
): Promise<ApiPaginatedLoansResponse> {
  const pool = getDbPool();
  const page = clampPositiveInt(options?.page, 1, 1, 1000);
  const limit = clampPositiveInt(options?.limit, 20, 1, 50);
  const currentYear = Number(getKstTodayString().slice(0, 4));

  const conditions: string[] = ['l.member_id = ?'];
  const params: unknown[] = [memberId];

  const q = options?.q?.trim();
  if (q) {
    const escaped = `%${escapeLikePattern(q)}%`;
    conditions.push(
      `(b.title LIKE ? ESCAPE '\\\\' OR EXISTS (
        SELECT 1 FROM book_authors ba
        INNER JOIN authors a ON a.author_id = ba.author_id
        WHERE ba.isbn13 = b.isbn13 AND a.author_name LIKE ? ESCAPE '\\\\'
      ))`
    );
    params.push(escaped, escaped);
  }

  const whereSql = conditions.join(' AND ');

  const [[countRows], [activeRows], [monthlyRows]] = await Promise.all([
    pool.query<CountRow[]>(
      `SELECT COUNT(*) AS total
       FROM loans l
       INNER JOIN books b ON b.isbn13 = l.isbn13
       WHERE ${whereSql}`,
      params
    ),
    pool.query<CountRow[]>(
      `SELECT COUNT(*) AS total
       FROM loans
       WHERE member_id = ? AND return_date IS NULL`,
      [memberId]
    ),
    pool.query<MonthlyCountRow[]>(
      `SELECT MONTH(loan_date) AS m, COUNT(*) AS cnt
       FROM loans
       WHERE member_id = ? AND YEAR(loan_date) = ?
       GROUP BY MONTH(loan_date)`,
      [memberId, currentYear]
    ),
  ]);

  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  const [rows] = await pool.query<LoanJoinedRow[]>(
    `SELECT l.loan_id,
            l.member_id,
            l.isbn13,
            DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date_str,
            DATE_FORMAT(l.return_date, '%Y-%m-%d') AS return_date_str,
            b.title,
            b.publisher,
            b.pub_year,
            b.kdc_code,
            km.kdc_name,
            bp.kdc_detail,
            bp.copy_count,
            COALESCE(bp.total_loans, 0) AS total_loans
     FROM loans l
     INNER JOIN books b ON b.isbn13 = l.isbn13
     LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
     LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
     WHERE ${whereSql}
     ORDER BY l.loan_date DESC, l.loan_id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const books = await hydrateBooksWithAuthors(rows);
  const bookMap = new Map<string, ApiBook>();
  for (const b of books) {
    bookMap.set(b.isbn, b);
  }

  const items: ApiLoanRecordItem[] = rows.map((row) => ({
    loanId: Number(row.loan_id),
    memberId: Number(row.member_id),
    isbn13: row.isbn13,
    loanDate: row.loan_date_str,
    returnDate: row.return_date_str,
    status: row.return_date_str ? '반납 완료' : '대출 중',
    book: bookMap.get(row.isbn13) ?? {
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

  const monthMap = new Map<number, number>();
  for (const r of monthlyRows) {
    monthMap.set(Number(r.m), Number(r.cnt));
  }
  const monthlyCounts = Array.from({ length: 12 }, (_, idx) => ({
    month: `${idx + 1}월`,
    count: monthMap.get(idx + 1) ?? 0,
  }));

  return {
    items,
    total,
    page: clampedPage,
    limit,
    totalPages,
    activeCount: Number(activeRows[0]?.total ?? 0),
    monthlyCounts,
  };
}

export async function createMemberReadingLog(
  memberId: number,
  payload: {
    isbn13: unknown;
    readingDate?: unknown;
    readingSource?: unknown;
  }
): Promise<ApiReadingLogItem> {
  const isbn13 = validateIsbn13Input(payload.isbn13);
  const readingDate = validateAndNormalizeReadingDate(payload.readingDate);
  const readingSource = validateReadingSource(payload.readingSource, 'personal');

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [bookRows] = await conn.query<RowDataPacket[]>(
      `SELECT isbn13 FROM books WHERE isbn13 = ? LIMIT 1`,
      [isbn13]
    );
    if (bookRows.length === 0) {
      throw new ReadingLogServiceError(
        404,
        'BOOK_NOT_FOUND',
        '도서관 소장 도서 데이터베이스에서 해당 ISBN13 도서를 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    await conn.query(
      `INSERT INTO reading_logs (member_id, isbn13, reading_date, reading_source)
       VALUES (?, ?, ?, ?)`,
      [memberId, isbn13, readingDate, readingSource]
    );

    const [idRows] = await conn.query<(RowDataPacket & { id_str: string })[]>(
      `SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id_str`
    );
    const createdId = parsePositiveBigIntString(
      idRows[0]?.id_str,
      'READING_LOG_CREATE_FAILED',
      '독서 기록 저장 후 식별자를 확인하지 못했습니다.'
    );

    const created = await fetchSingleReadingLogById(createdId, conn);
    await conn.commit();
    invalidateMemberRecommendationCache(memberId);

    if (!created) {
      throw new ReadingLogServiceError(
        500,
        'READING_LOG_CREATE_FAILED',
        '독서 기록을 저장했으나 조회에 실패했습니다.',
        '서버 오류'
      );
    }
    return created;
  } catch (err) {
    await conn.rollback().catch(() => {});
    const dbErr = err as { code?: string };
    if (dbErr?.code === 'ER_DUP_ENTRY') {
      throw new ReadingLogServiceError(
        409,
        'DUPLICATE_READING_LOG',
        `같은 날짜(${readingDate})에 이미 동일한 도서의 독서 기록이 등록되어 있습니다.`,
        '중복 기록'
      );
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function updateMemberReadingLog(
  memberId: number,
  rawReadingId: unknown,
  payload: {
    readingDate?: unknown;
    readingSource?: unknown;
  }
): Promise<ApiReadingLogItem> {
  const readingId = parsePositiveBigIntString(rawReadingId);
  const hasDate = payload.readingDate !== undefined;
  const hasSource = payload.readingSource !== undefined;
  if (!hasDate && !hasSource) {
    throw new ReadingLogServiceError(
      400,
      'NO_UPDATE_FIELDS',
      '수정할 독서 날짜 또는 독서 출처를 지정해 주세요.',
      '입력값 오류'
    );
  }

  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query<
      (RowDataPacket & {
        reading_id_str: string;
        member_id: number;
        reading_date_str: string;
        reading_source: ReadingSource;
      })[]
    >(
      `SELECT CAST(reading_id AS CHAR) AS reading_id_str,
              member_id,
              DATE_FORMAT(reading_date, '%Y-%m-%d') AS reading_date_str,
              reading_source
       FROM reading_logs
       WHERE reading_id = ?
       FOR UPDATE`,
      [readingId]
    );

    if (existingRows.length === 0) {
      throw new ReadingLogServiceError(
        404,
        'READING_LOG_NOT_FOUND',
        '수정할 독서 기록을 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    const existing = existingRows[0];
    if (Number(existing.member_id) !== memberId) {
      throw new ReadingLogServiceError(
        403,
        'FORBIDDEN_READING_LOG_ACCESS',
        '본인의 독서 기록만 수정할 수 있습니다.',
        '권한 오류'
      );
    }

    const nextDate = hasDate
      ? validateAndNormalizeReadingDate(payload.readingDate)
      : existing.reading_date_str;
    const nextSource = hasSource
      ? validateReadingSource(payload.readingSource, existing.reading_source)
      : existing.reading_source;

    await conn.query(
      `UPDATE reading_logs
       SET reading_date = ?, reading_source = ?
       WHERE reading_id = ? AND member_id = ?`,
      [nextDate, nextSource, readingId, memberId]
    );

    const updated = await fetchSingleReadingLogById(readingId, conn);
    await conn.commit();
    invalidateMemberRecommendationCache(memberId);

    if (!updated) {
      throw new ReadingLogServiceError(
        500,
        'READING_LOG_UPDATE_FAILED',
        '독서 기록 수정 후 조회에 실패했습니다.',
        '서버 오류'
      );
    }
    return updated;
  } catch (err) {
    await conn.rollback().catch(() => {});
    const dbErr = err as { code?: string };
    if (dbErr?.code === 'ER_DUP_ENTRY') {
      throw new ReadingLogServiceError(
        409,
        'DUPLICATE_READING_LOG',
        '해당 날짜에 이미 동일한 도서의 독서 기록이 존재합니다.',
        '중복 기록'
      );
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function deleteMemberReadingLog(
  memberId: number,
  rawReadingId: unknown
): Promise<{ deletedReadingId: string }> {
  const readingId = parsePositiveBigIntString(rawReadingId);
  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query<(RowDataPacket & { member_id: number })[]>(
      `SELECT member_id
       FROM reading_logs
       WHERE reading_id = ?
       FOR UPDATE`,
      [readingId]
    );

    if (existingRows.length === 0) {
      throw new ReadingLogServiceError(
        404,
        'READING_LOG_NOT_FOUND',
        '삭제할 독서 기록을 찾을 수 없습니다.',
        '조회 결과 없음'
      );
    }

    if (Number(existingRows[0].member_id) !== memberId) {
      throw new ReadingLogServiceError(
        403,
        'FORBIDDEN_READING_LOG_ACCESS',
        '본인의 독서 기록만 삭제할 수 있습니다.',
        '권한 오류'
      );
    }

    await conn.query(
      `DELETE FROM reading_logs WHERE reading_id = ? AND member_id = ?`,
      [readingId, memberId]
    );

    await conn.commit();
    invalidateMemberRecommendationCache(memberId);

    return { deletedReadingId: readingId };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}
