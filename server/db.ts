import fs from 'node:fs';
import tls from 'node:tls';
import mysql from 'mysql2/promise';

export type DbErrorCategory =
  | '환경변수 누락'
  | '데이터베이스 인증 오류'
  | '네트워크 연결 오류'
  | 'IP 접근 제한'
  | 'TLS 인증서 오류'
  | 'SQL 실행 오류'
  | '알 수 없는 오류';

export interface ClassifiedDbError {
  category: DbErrorCategory;
  code: string;
  message: string;
}

export interface DbEnvConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

const REQUIRED_DB_ENV_KEYS = [
  'DB_HOST',
  'DB_PORT',
  'DB_USER',
  'DB_PASSWORD',
  'DB_NAME',
] as const;

let cachedPool: mysql.Pool | null = null;
let cachedEnvSignature = '';

export function getMissingDbEnvKeys(): string[] {
  return REQUIRED_DB_ENV_KEYS.filter((key) => {
    const val = process.env[key];
    return typeof val !== 'string' || val.trim().length === 0;
  });
}

export function readDbEnvConfig(): {
  ok: true;
  config: DbEnvConfig;
} | {
  ok: false;
  missingKeys: string[];
  invalidReason?: string;
} {
  const missingKeys = getMissingDbEnvKeys();
  if (missingKeys.length > 0) {
    return { ok: false, missingKeys };
  }

  const host = process.env.DB_HOST!.trim();
  const rawPort = process.env.DB_PORT!.trim();
  const port = Number(rawPort);
  const user = process.env.DB_USER!.trim();
  const password = process.env.DB_PASSWORD!;
  const database = process.env.DB_NAME!.trim();

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return {
      ok: false,
      missingKeys: [],
      invalidReason: 'DB_PORT 값이 유효한 포트 번호(1~65535)가 아닙니다.',
    };
  }

  return {
    ok: true,
    config: { host, port, user, password, database },
  };
}

function loadTrustedCaCertificates(): string[] | undefined {
  const systemCaPaths = [
    '/etc/ssl/certs/ca-certificates.crt',
    '/etc/pki/tls/certs/ca-bundle.crt',
    '/etc/ssl/cert.pem',
  ];

  const extraCAs: string[] = [];
  for (const caPath of systemCaPaths) {
    try {
      if (fs.existsSync(caPath)) {
        extraCAs.push(fs.readFileSync(caPath, 'utf8'));
        break;
      }
    } catch {
      // Ignore unreadable optional system bundle path; fallback to Node rootCertificates
    }
  }

  if (extraCAs.length === 0) {
    return undefined;
  }

  return [...tls.rootCertificates, ...extraCAs];
}

export function getDbPool(): mysql.Pool {
  const envResult = readDbEnvConfig();
  if (!envResult.ok) {
    const detail =
      envResult.missingKeys.length > 0
        ? `누락된 환경변수: ${envResult.missingKeys.join(', ')}`
        : envResult.invalidReason ?? '데이터베이스 환경변수 설정이 올바르지 않습니다.';
    const err = new Error(detail) as Error & { code?: string };
    err.code = 'MISSING_ENV_VARS';
    throw err;
  }

  const { config } = envResult;
  const signature = `${config.host}:${config.port}:${config.database}:${config.user}`;

  if (cachedPool && cachedEnvSignature === signature) {
    return cachedPool;
  }

  if (cachedPool) {
    cachedPool.end().catch(() => {});
    cachedPool = null;
  }

  const trustedCAs = loadTrustedCaCertificates();

  cachedPool = mysql.createPool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    waitForConnections: true,
    connectionLimit: 5,
    maxIdle: 5,
    idleTimeout: 60000,
    queueLimit: 0,
    connectTimeout: 10000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    charset: 'utf8mb4',
    ssl: {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true,
      verifyIdentity: true,
      ...(trustedCAs ? { ca: trustedCAs } : {}),
    },
  });

  cachedEnvSignature = signature;
  return cachedPool;
}

export async function closeDbPool(): Promise<void> {
  if (cachedPool) {
    const poolToClose = cachedPool;
    cachedPool = null;
    cachedEnvSignature = '';
    await poolToClose.end();
  }
}

export function classifyDbError(
  error: unknown,
  phase: 'config' | 'connect' | 'query' = 'connect'
): ClassifiedDbError {
  const errObj = (error && typeof error === 'object' ? error : {}) as {
    code?: unknown;
    errno?: unknown;
    sqlState?: unknown;
    message?: unknown;
  };

  const code = typeof errObj.code === 'string' ? errObj.code : 'UNKNOWN';
  const rawMessage = typeof errObj.message === 'string' ? errObj.message : '';
  const lowerMsg = rawMessage.toLowerCase();

  // 1. Missing or invalid environment variables
  if (code === 'MISSING_ENV_VARS') {
    return {
      category: '환경변수 누락',
      code,
      message: rawMessage || '필수 데이터베이스 환경변수(DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME)가 설정되지 않았습니다.',
    };
  }

  // 2. IP access restriction
  const ipRestrictionCodes = new Set([
    'ER_HOST_NOT_PRIVILEGED',
    'ER_HOST_IS_BLOCKED',
  ]);
  if (
    ipRestrictionCodes.has(code) ||
    lowerMsg.includes('not allowed to connect to this') ||
    lowerMsg.includes('ip allowlist') ||
    lowerMsg.includes('whitelist') ||
    lowerMsg.includes('blocked because of many connection errors')
  ) {
    return {
      category: 'IP 접근 제한',
      code,
      message:
        '현재 서버 IP가 TiDB Cloud 접근 허용 목록(IP Access List)에 등록되어 있지 않거나 접속이 제한되었습니다.',
    };
  }

  // 3. TLS certificate verification errors
  const tlsErrorCodes = new Set([
    'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
    'CERT_HAS_EXPIRED',
    'CERT_NOT_YET_VALID',
    'DEPTH_ZERO_SELF_SIGNED_CERT',
    'SELF_SIGNED_CERT_IN_CHAIN',
    'ERR_TLS_CERT_ALTNAME_INVALID',
    'ERR_SSL_WRONG_VERSION_NUMBER',
    'ERR_TLS_HANDSHAKE_TIMEOUT',
    'HANDSHAKE_SSL_ERROR',
    'EPROTO',
  ]);
  if (
    tlsErrorCodes.has(code) ||
    lowerMsg.includes('certificate') ||
    lowerMsg.includes('tls') ||
    lowerMsg.includes('ssl') ||
    lowerMsg.includes('self signed') ||
    lowerMsg.includes('does not support secure connection') ||
    lowerMsg.includes('altnames')
  ) {
    return {
      category: 'TLS 인증서 오류',
      code,
      message:
        'TLS 보안 연결 또는 서버 인증서·호스트 이름 검증 중 오류가 발생했습니다.',
    };
  }

  // 4. Database authentication / permission errors
  const authErrorCodes = new Set([
    'ER_ACCESS_DENIED_ERROR',
    'ER_DBACCESS_DENIED_ERROR',
    'ER_NOT_SUPPORTED_AUTH_MODE',
    'ER_PASSWORD_NO_MATCH',
    'ER_SPECIFIC_ACCESS_DENIED_ERROR',
  ]);
  if (
    authErrorCodes.has(code) ||
    lowerMsg.includes('access denied for user') ||
    lowerMsg.includes('authentication')
  ) {
    return {
      category: '데이터베이스 인증 오류',
      code,
      message:
        '데이터베이스 사용자 인증에 실패했거나 해당 데이터베이스에 대한 접근 권한이 없습니다.',
    };
  }

  // 5. Network connectivity / timeout errors
  const networkErrorCodes = new Set([
    'ENOTFOUND',
    'EAI_AGAIN',
    'ECONNREFUSED',
    'ETIMEDOUT',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'ECONNRESET',
    'EPIPE',
    'PROTOCOL_CONNECTION_LOST',
    'CONNECT_TIMEOUT',
    'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
  ]);
  if (
    networkErrorCodes.has(code) ||
    lowerMsg.includes('connect etimedout') ||
    lowerMsg.includes('getaddrinfo') ||
    lowerMsg.includes('connection lost') ||
    lowerMsg.includes('timeout')
  ) {
    return {
      category: '네트워크 연결 오류',
      code,
      message:
        'TiDB Cloud 서버에 네트워크로 연결할 수 없거나 연결 대기 시간이 초과되었습니다.',
    };
  }

  // 6. SQL execution errors
  if (
    phase === 'query' ||
    code.startsWith('ER_') ||
    lowerMsg.includes('sql syntax') ||
    lowerMsg.includes("doesn't exist") ||
    lowerMsg.includes('command denied')
  ) {
    return {
      category: 'SQL 실행 오류',
      code,
      message:
        '데이터베이스 연결 후 검증 SQL 실행 중 오류가 발생했습니다. 테이블 존재 여부 및 조회 권한을 확인해주세요.',
    };
  }

  return {
    category: '알 수 없는 오류',
    code,
    message: '데이터베이스 연결 또는 진단 실행 중 예기치 않은 오류가 발생했습니다.',
  };
}
