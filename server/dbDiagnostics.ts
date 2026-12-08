import type { RowDataPacket } from 'mysql2/promise';
import {
  classifyDbError,
  getDbPool,
  readDbEnvConfig,
  type ClassifiedDbError,
} from './db.ts';

export interface DbHealthSqlResults {
  connectionTest: number | null;
  databaseName: string | null;
  totalBooks: number | null;
  totalAuthors: number | null;
  totalMembers: number | null;
  tableCount: number | null;
}

export interface DbHealthReport {
  ok: boolean;
  environment: string;
  checkedAt: string;
  latencyMs: number;
  envConfigured: boolean;
  missingEnvKeys: string[];
  poolConfig: {
    connectionLimit: number;
    charset: string;
    tlsVerified: boolean;
    connectTimeoutMs: number;
  };
  results: DbHealthSqlResults | null;
  error?: ClassifiedDbError;
}

interface ConnectionTestRow extends RowDataPacket {
  connection_test: number;
}

interface DatabaseNameRow extends RowDataPacket {
  database_name: string | null;
}

interface TotalBooksRow extends RowDataPacket {
  total_books: number;
}

interface TotalAuthorsRow extends RowDataPacket {
  total_authors: number;
}

interface TotalMembersRow extends RowDataPacket {
  total_members: number;
}

interface TableCountRow extends RowDataPacket {
  table_count: number;
}

export async function runDbConnectionDiagnostic(): Promise<DbHealthReport> {
  const startedAt = Date.now();
  const envCheck = readDbEnvConfig();

  const basePoolConfig = {
    connectionLimit: 5,
    charset: 'utf8mb4',
    tlsVerified: true,
    connectTimeoutMs: 10000,
  };

  if (!envCheck.ok) {
    const missingErr = classifyDbError(
      Object.assign(
        new Error(
          envCheck.missingKeys.length > 0
            ? `누락된 환경변수: ${envCheck.missingKeys.join(', ')}`
            : envCheck.invalidReason ?? '환경변수 설정 오류'
        ),
        { code: 'MISSING_ENV_VARS' }
      ),
      'config'
    );

    return {
      ok: false,
      environment: process.env.NODE_ENV || 'development',
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - startedAt,
      envConfigured: false,
      missingEnvKeys: envCheck.missingKeys,
      poolConfig: basePoolConfig,
      results: null,
      error: missingErr,
    };
  }

  let connection;
  try {
    const pool = getDbPool();
    connection = await pool.getConnection();
  } catch (err) {
    return {
      ok: false,
      environment: process.env.NODE_ENV || 'development',
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - startedAt,
      envConfigured: true,
      missingEnvKeys: [],
      poolConfig: basePoolConfig,
      results: null,
      error: classifyDbError(err, 'connect'),
    };
  }

  try {
    const [connRows] = await connection.query<ConnectionTestRow[]>(
      'SELECT 1 AS connection_test'
    );
    const [dbRows] = await connection.query<DatabaseNameRow[]>(
      'SELECT DATABASE() AS database_name'
    );
    const [bookRows] = await connection.query<TotalBooksRow[]>(
      'SELECT COUNT(*) AS total_books FROM books'
    );
    const [authorRows] = await connection.query<TotalAuthorsRow[]>(
      'SELECT COUNT(*) AS total_authors FROM authors'
    );
    const [memberRows] = await connection.query<TotalMembersRow[]>(
      'SELECT COUNT(*) AS total_members FROM members'
    );
    const [tableRows] = await connection.query<TableCountRow[]>(
      `SELECT COUNT(*) AS table_count
       FROM information_schema.tables
       WHERE table_schema = ?
         AND table_type = 'BASE TABLE'`,
      ['reading_wrapped']
    );

    return {
      ok: true,
      environment: process.env.NODE_ENV || 'development',
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - startedAt,
      envConfigured: true,
      missingEnvKeys: [],
      poolConfig: basePoolConfig,
      results: {
        connectionTest: Number(connRows[0]?.connection_test ?? 0),
        databaseName: dbRows[0]?.database_name ?? null,
        totalBooks: Number(bookRows[0]?.total_books ?? 0),
        totalAuthors: Number(authorRows[0]?.total_authors ?? 0),
        totalMembers: Number(memberRows[0]?.total_members ?? 0),
        tableCount: Number(tableRows[0]?.table_count ?? 0),
      },
    };
  } catch (err) {
    return {
      ok: false,
      environment: process.env.NODE_ENV || 'development',
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - startedAt,
      envConfigured: true,
      missingEnvKeys: [],
      poolConfig: basePoolConfig,
      results: null,
      error: classifyDbError(err, 'query'),
    };
  } finally {
    connection.release();
  }
}

