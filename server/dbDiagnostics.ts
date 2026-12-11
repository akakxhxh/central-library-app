import type { RowDataPacket } from 'mysql2/promise';
import {
  classifyDbError,
  getDbPool,
  readDbEnvConfig,
  type ClassifiedDbError,
} from './db.ts';
import {
  getAdminBookDemand,
  getAdminCommunityActivity,
  getAdminDataQuality,
  getAdminKdcDemand,
  getAdminOverview,
  getAdminUserActivity,
} from './adminAnalyticsService.ts';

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

export interface CommunityTableColumnInfo {
  tableName: string;
  columnName: string;
  columnType: string;
  charMaxLen: number | null;
  isNullable: string;
  columnDefault: string | null;
  extra: string;
}

export interface CommunityTableIndexInfo {
  tableName: string;
  indexName: string;
  nonUnique: number;
  seqInIndex: number;
  columnName: string;
}

export interface CommunityTableFkInfo {
  tableName: string;
  constraintName: string;
  columnName: string;
  referencedTableName: string;
  referencedColumnName: string;
  deleteRule: string;
  updateRule: string;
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
  results: (DbHealthSqlResults & { viewCount?: number | null }) | null;
  readingLogsSchema?: {
    accessible: boolean;
    columns: ReadingLogsColumnSchema[];
    indexes: ReadingLogsIndexSchema[];
    errorCode?: string;
  };
  communitySchema?: {
    accessible: boolean;
    columns: CommunityTableColumnInfo[];
    indexes: CommunityTableIndexInfo[];
    foreignKeys: CommunityTableFkInfo[];
    counts: {
      communities: number;
      communityMembers: number;
      posts: number;
      comments: number;
      postLikes: number;
    };
    communityTypeBreakdown: {
      hasAuthor: number;
      hasKdc: number;
      cnt: number;
    }[];
    communitiesSample: Record<string, unknown>[];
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
    const [viewRows] = await connection.query<TableCountRow[]>(
      `SELECT COUNT(*) AS table_count
       FROM information_schema.tables
       WHERE table_schema = ?
         AND table_type = 'VIEW'`,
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

    let communitySchema: DbHealthReport['communitySchema'];
    try {
      const communityTables = ['communities', 'community_members', 'posts', 'comments', 'post_likes'];
      const placeholders = communityTables.map(() => '?').join(', ');

      const [cColRows] = await connection.query<
        (RowDataPacket & {
          table_name: string;
          column_name: string;
          column_type: string;
          char_max_len: number | null;
          is_nullable: string;
          column_default: string | null;
          extra: string;
        })[]
      >(
        `SELECT TABLE_NAME AS table_name,
                COLUMN_NAME AS column_name,
                COLUMN_TYPE AS column_type,
                CHARACTER_MAXIMUM_LENGTH AS char_max_len,
                IS_NULLABLE AS is_nullable,
                COLUMN_DEFAULT AS column_default,
                EXTRA AS extra
         FROM information_schema.columns
         WHERE table_schema = ?
           AND table_name IN (${placeholders})
         ORDER BY TABLE_NAME ASC, ORDINAL_POSITION ASC`,
        [activeDb, ...communityTables]
      );

      const [cIdxRows] = await connection.query<
        (RowDataPacket & {
          table_name: string;
          index_name: string;
          non_unique: number;
          seq_in_index: number;
          column_name: string;
        })[]
      >(
        `SELECT TABLE_NAME AS table_name,
                INDEX_NAME AS index_name,
                NON_UNIQUE AS non_unique,
                SEQ_IN_INDEX AS seq_in_index,
                COLUMN_NAME AS column_name
         FROM information_schema.statistics
         WHERE table_schema = ?
           AND table_name IN (${placeholders})
         ORDER BY TABLE_NAME ASC, INDEX_NAME ASC, SEQ_IN_INDEX ASC`,
        [activeDb, ...communityTables]
      );

      const [cFkRows] = await connection.query<
        (RowDataPacket & {
          table_name: string;
          constraint_name: string;
          column_name: string;
          referenced_table_name: string;
          referenced_column_name: string;
          delete_rule: string;
          update_rule: string;
        })[]
      >(
        `SELECT kcu.TABLE_NAME AS table_name,
                kcu.CONSTRAINT_NAME AS constraint_name,
                kcu.COLUMN_NAME AS column_name,
                kcu.REFERENCED_TABLE_NAME AS referenced_table_name,
                kcu.REFERENCED_COLUMN_NAME AS referenced_column_name,
                rc.DELETE_RULE AS delete_rule,
                rc.UPDATE_RULE AS update_rule
         FROM information_schema.key_column_usage kcu
         INNER JOIN information_schema.referential_constraints rc
           ON rc.CONSTRAINT_SCHEMA = kcu.CONSTRAINT_SCHEMA
          AND rc.TABLE_NAME = kcu.TABLE_NAME
          AND rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
         WHERE kcu.TABLE_SCHEMA = ?
           AND kcu.TABLE_NAME IN (${placeholders})
           AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
         ORDER BY kcu.TABLE_NAME ASC, kcu.CONSTRAINT_NAME ASC`,
        [activeDb, ...communityTables]
      );

      const [[cntCom], [cntMem], [cntPost], [cntComment], [cntLike], [breakdownRows], [sampleRows]] =
        await Promise.all([
          connection.query<(RowDataPacket & { cnt: number })[]>('SELECT COUNT(*) AS cnt FROM communities'),
          connection.query<(RowDataPacket & { cnt: number })[]>('SELECT COUNT(*) AS cnt FROM community_members'),
          connection.query<(RowDataPacket & { cnt: number })[]>('SELECT COUNT(*) AS cnt FROM posts'),
          connection.query<(RowDataPacket & { cnt: number })[]>('SELECT COUNT(*) AS cnt FROM comments'),
          connection.query<(RowDataPacket & { cnt: number })[]>('SELECT COUNT(*) AS cnt FROM post_likes'),
          connection.query<(RowDataPacket & { has_author: number; has_kdc: number; cnt: number })[]>(
            `SELECT (author_id IS NOT NULL) AS has_author,
                    (kdc_code IS NOT NULL) AS has_kdc,
                    COUNT(*) AS cnt
             FROM communities
             GROUP BY (author_id IS NOT NULL), (kdc_code IS NOT NULL)`
          ),
          connection.query<RowDataPacket[]>('SELECT * FROM communities ORDER BY community_id ASC LIMIT 100'),
        ]);

      communitySchema = {
        accessible: true,
        columns: cColRows.map((r) => ({
          tableName: String(r.table_name),
          columnName: String(r.column_name),
          columnType: String(r.column_type),
          charMaxLen: r.char_max_len !== null ? Number(r.char_max_len) : null,
          isNullable: String(r.is_nullable),
          columnDefault: r.column_default === null ? null : String(r.column_default),
          extra: String(r.extra || ''),
        })),
        indexes: cIdxRows.map((r) => ({
          tableName: String(r.table_name),
          indexName: String(r.index_name),
          nonUnique: Number(r.non_unique),
          seqInIndex: Number(r.seq_in_index),
          columnName: String(r.column_name),
        })),
        foreignKeys: cFkRows.map((r) => ({
          tableName: String(r.table_name),
          constraintName: String(r.constraint_name),
          columnName: String(r.column_name),
          referencedTableName: String(r.referenced_table_name),
          referencedColumnName: String(r.referenced_column_name),
          deleteRule: String(r.delete_rule),
          updateRule: String(r.update_rule),
        })),
        counts: {
          communities: Number(cntCom[0]?.cnt ?? 0),
          communityMembers: Number(cntMem[0]?.cnt ?? 0),
          posts: Number(cntPost[0]?.cnt ?? 0),
          comments: Number(cntComment[0]?.cnt ?? 0),
          postLikes: Number(cntLike[0]?.cnt ?? 0),
        },
        communityTypeBreakdown: breakdownRows.map((r) => ({
          hasAuthor: Number(r.has_author),
          hasKdc: Number(r.has_kdc),
          cnt: Number(r.cnt),
        })),
        communitiesSample: sampleRows as Record<string, unknown>[],
      };
    } catch (cErr) {
      const code =
        cErr && typeof cErr === 'object' && 'code' in cErr
          ? String((cErr as { code?: unknown }).code)
          : 'COMMUNITY_SCHEMA_ERROR';
      communitySchema = {
        accessible: false,
        columns: [],
        indexes: [],
        foreignKeys: [],
        counts: {
          communities: 0,
          communityMembers: 0,
          posts: 0,
          comments: 0,
          postLikes: 0,
        },
        communityTypeBreakdown: [],
        communitiesSample: [],
        errorCode: code,
      };
    }

    const timed = async <T>(fn: () => Promise<T>) => {
      const t0 = Date.now();
      const data = await fn();
      return { ms: Date.now() - t0, data };
    };

    const ovCold = await timed(() => getAdminOverview({ refresh: true }));
    const ovWarm = await timed(() => getAdminOverview({ refresh: false }));
    const kdcCold = await timed(() => getAdminKdcDemand({ refresh: true }));
    const bdTop = await timed(() => getAdminBookDemand({ view: 'top_loans', limit: 5 }));
    const bdHpc = await timed(() => getAdminBookDemand({ view: 'high_loans_per_copy', limit: 5 }));
    const bdAcq = await timed(() => getAdminBookDemand({ view: 'acquisition_candidates', limit: 5 }));
    const bdZero = await timed(() => getAdminBookDemand({ view: 'zero_loans', limit: 5 }));
    const bdSearch = await timed(() => getAdminBookDemand({ view: 'top_loans', q: '한강', limit: 5 }));
    const uaCold = await timed(() => getAdminUserActivity({ refresh: true }));
    const caCold = await timed(() => getAdminCommunityActivity({ refresh: true }));
    const dqCold = await timed(() => getAdminDataQuality({ refresh: true }));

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
        viewCount: Number(viewRows[0]?.table_count ?? 0),
      },
      readingLogsSchema,
      communitySchema,
      adminVerify: {
        latenciesMs: {
          overviewCold: ovCold.ms,
          overviewWarm: ovWarm.ms,
          overviewWarmCachedFlag: ovWarm.data.meta.cached,
          kdcDemandCold: kdcCold.ms,
          bookDemandTop: bdTop.ms,
          bookDemandHighLpc: bdHpc.ms,
          bookDemandAcq: bdAcq.ms,
          bookDemandZero: bdZero.ms,
          bookDemandSearchHangang: bdSearch.ms,
          userActivityCold: uaCold.ms,
          communityActivityCold: caCold.ms,
          dataQualityCold: dqCold.ms,
        },
        overview: {
          catalog: ovCold.data.catalog,
          members: ovCold.data.members,
          activity: ovCold.data.activity,
          monthlyTrendSumLoans: ovCold.data.monthlyActivityTrend.reduce((s, m) => s + m.loanCount, 0),
          monthlyTrendSumManuals: ovCold.data.monthlyActivityTrend.reduce((s, m) => s + m.manualLogCount, 0),
        },
        kdcDemand: {
          totals: kdcCold.data.totals,
          uncategorizedRow: kdcCold.data.uncategorizedRow,
          categoriesSummary: kdcCold.data.categories.map((c) => ({
            kdc: `${c.kdcCode} ${c.kdcName}`,
            titles: c.titleCount,
            copies: c.copyCount,
            loans: c.totalLoans,
            copyShare: c.copySharePct,
            loanShare: c.loanSharePct,
            gap: c.demandGapPctP,
            rdi: c.relativeDemandIndex,
            unused: c.unusedTitleCount,
          })),
        },
        bookDemandTotals: {
          topLoansTotal: bdTop.data.total,
          topBook: bdTop.data.items[0]?.book.title,
          highLpcTotal: bdHpc.data.total,
          highLpcTop: bdHpc.data.items[0]?.book.title,
          acqCandidatesTotal: bdAcq.data.total,
          acqTop: bdAcq.data.items[0]?.book.title,
          zeroLoansTotal: bdZero.data.total,
          searchHangangTotal: bdSearch.data.total,
        },
        userActivity: {
          year: uaCold.data.year,
          availableYears: uaCold.data.availableYears,
          cohortDefinition: uaCold.data.cohortDefinition,
          yearTotals: uaCold.data.yearTotals,
          ageGroupStats: uaCold.data.ageGroupStats.map((a) => ({
            ageGroup: a.ageGroup,
            members: a.memberCount,
            active: a.activeReaderCount,
            loans: a.loanCount,
            manuals: a.manualLogCount,
            lowSample: a.lowSampleWarning,
          })),
          topFavAuthors: uaCold.data.favoriteAuthorsRank.slice(0, 5),
          libraryActivity: uaCold.data.libraryActivity,
        },
        communityActivity: {
          summary: caCold.data.summary,
          communityCount: caCold.data.communities.length,
          top3ByEngagement: caCold.data.communities.slice(0, 3),
          publicLibrariesSummary: {
            cnt: caCold.data.publicLibrariesSummary.publicLibrariesCount,
            books: caCold.data.publicLibrariesSummary.publicLibrariesTotalBooks,
            saves: caCold.data.publicLibrariesSummary.publicLibrariesTotalSaves,
          },
        },
        dataQuality: {
          schema: dqCold.data.schema,
          authorityAndCatalog: dqCold.data.authorityAndCatalog,
          integrityChecks: dqCold.data.integrityChecks,
          bookAuthorRoles: dqCold.data.bookAuthorRoles,
        },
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

