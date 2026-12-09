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

export interface ReadingLogsColumnSchema {
  columnName: string;
  columnType: string;
  isNullable: string;
  columnDefault: string | null;
}

export interface ReadingLogsIndexSchema {
  indexName: string;
  nonUnique: number;
  seqInIndex: number;
  columnName: string;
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
  readingLogsSchema?: {
    accessible: boolean;
    columns: ReadingLogsColumnSchema[];
    indexes: ReadingLogsIndexSchema[];
    errorCode?: string;
  };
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

interface ReadingLogColumnInfoRow extends RowDataPacket {
  column_name: string;
  column_type: string;
  is_nullable: string;
  column_default: string | null;
}

interface ReadingLogIndexInfoRow extends RowDataPacket {
  index_name: string;
  non_unique: number;
  seq_in_index: number;
  column_name: string;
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

    const activeDb = dbRows[0]?.database_name || 'reading_wrapped';
    let readingLogsSchema: DbHealthReport['readingLogsSchema'];
    try {
      const [colRows] = await connection.query<ReadingLogColumnInfoRow[]>(
        `SELECT COLUMN_NAME AS column_name,
                COLUMN_TYPE AS column_type,
                IS_NULLABLE AS is_nullable,
                COLUMN_DEFAULT AS column_default
         FROM information_schema.columns
         WHERE table_schema = ?
           AND table_name = 'reading_logs'
         ORDER BY ORDINAL_POSITION ASC`,
        [activeDb]
      );
      const [idxRows] = await connection.query<ReadingLogIndexInfoRow[]>(
        `SELECT INDEX_NAME AS index_name,
                NON_UNIQUE AS non_unique,
                SEQ_IN_INDEX AS seq_in_index,
                COLUMN_NAME AS column_name
         FROM information_schema.statistics
         WHERE table_schema = ?
           AND table_name = 'reading_logs'
         ORDER BY INDEX_NAME ASC, SEQ_IN_INDEX ASC`,
        [activeDb]
      );
      readingLogsSchema = {
        accessible: colRows.length > 0,
        columns: colRows.map((r) => ({
          columnName: String(r.column_name),
          columnType: String(r.column_type),
          isNullable: String(r.is_nullable),
          columnDefault: r.column_default === null ? null : String(r.column_default),
        })),
        indexes: idxRows.map((r) => ({
          indexName: String(r.index_name),
          nonUnique: Number(r.non_unique),
          seqInIndex: Number(r.seq_in_index),
          columnName: String(r.column_name),
        })),
      };
    } catch (schemaErr) {
      const code =
        schemaErr && typeof schemaErr === 'object' && 'code' in schemaErr
          ? String((schemaErr as { code?: unknown }).code)
          : 'SCHEMA_QUERY_ERROR';
      readingLogsSchema = {
        accessible: false,
        columns: [],
        indexes: [],
        errorCode: code,
      };
    }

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
      readingLogsSchema,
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

