import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Response } from 'express';
import { classifyDbError } from './server/db.ts';
import { runDbConnectionDiagnostic } from './server/dbDiagnostics.ts';
import {
  fetchAuthorDetail,
  fetchBookDetailByIsbn,
  fetchKdcCategories,
  fetchPopularBooks,
  fetchRecentPublishedBooks,
  searchAuthors,
  searchBooks,
} from './server/libraryQueries.ts';
import { resolveBookCoverByIsbn13 } from './server/bookCoverService.ts';
import { resolveAuthorProfileImageById } from './server/authorProfileService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProduction = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT) || 3000;

function readStringParam(val: unknown): string | undefined {
  if (typeof val === 'string') return val;
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0];
  return undefined;
}

function readNumberParam(val: unknown): number | undefined {
  const s = readStringParam(val);
  if (!s) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

function sendSafeApiError(res: Response, err: unknown) {
  const classified = classifyDbError(err, 'query');
  const status =
    classified.category === '환경변수 누락' ||
    classified.category === '네트워크 연결 오류' ||
    classified.category === 'TLS 인증서 오류' ||
    classified.category === 'IP 접근 제한'
      ? 503
      : 500;
  res.status(status).json({ error: classified });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  // Development-only TiDB Cloud database connection diagnostic endpoint
  if (!isProduction) {
    app.get('/api/dev/db-health', async (_req, res) => {
      try {
        const report = await runDbConnectionDiagnostic();
        res.status(report.ok ? 200 : 503).json(report);
      } catch {
        res.status(500).json({
          ok: false,
          error: {
            category: '알 수 없는 오류',
            code: 'DIAGNOSTIC_ERROR',
            message: '진단 실행 중 오류가 발생했습니다.',
          },
        });
      }
    });
  }

  // KDC 10 main classifications with real collection and loan aggregates
  app.get('/api/kdc', async (_req, res) => {
    try {
      const categories = await fetchKdcCategories();
      res.json({ items: categories });
    } catch (err) {
      sendSafeApiError(res, err);
    }
  });

  // Popular books ranked by book_popularity.total_loans
  app.get('/api/books/popular', async (req, res) => {
    try {
      const kdc = readStringParam(req.query.kdc);
      const limit = readNumberParam(req.query.limit) ?? 12;
      const items = await fetchPopularBooks(kdc, limit);
      res.json({ items });
    } catch (err) {
      sendSafeApiError(res, err);
    }
  });

  // Recently published books ranked by books.pub_year DESC
  app.get('/api/books/recent', async (req, res) => {
    try {
      const kdc = readStringParam(req.query.kdc);
      const limit = readNumberParam(req.query.limit) ?? 12;
      const items = await fetchRecentPublishedBooks(kdc, limit);
      res.json({ items });
    } catch (err) {
      sendSafeApiError(res, err);
    }
  });

  // Paginated book list & unified search / combined filters
  const handleBookSearch = async (req: express.Request, res: express.Response) => {
    try {
      const data = await searchBooks({
        q: readStringParam(req.query.q),
        title: readStringParam(req.query.title),
        author: readStringParam(req.query.author),
        isbn: readStringParam(req.query.isbn),
        publisher: readStringParam(req.query.publisher),
        kdc: readStringParam(req.query.kdc),
        sort: readStringParam(req.query.sort),
        page: readNumberParam(req.query.page),
        limit: readNumberParam(req.query.limit),
      });
      res.json(data);
    } catch (err) {
      sendSafeApiError(res, err);
    }
  };

  app.get('/api/books', handleBookSearch);
  app.get('/api/books/search', handleBookSearch);

  // Real book cover lookup by ISBN13 (1st: YES24, 2nd: Google Books, 3rd: fallback)
  app.get('/api/books/:isbn13/cover', async (req, res) => {
    try {
      const isbn13 = req.params.isbn13 ?? '';
      const excludeYes24 = readStringParam(req.query.exclude) === 'yes24';
      const outcome = await resolveBookCoverByIsbn13(isbn13, { excludeYes24 });

      if (!outcome.ok) {
        res.status(outcome.httpStatus).json({
          error: {
            category: outcome.category,
            code: outcome.code,
            message: outcome.message,
          },
        });
        return;
      }

      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(outcome.data);
    } catch (err) {
      sendSafeApiError(res, err);
    }
  });

  // Single book detail by ISBN13
  app.get('/api/books/:isbn', async (req, res) => {
    try {
      const isbn = req.params.isbn ?? '';
      const detail = await fetchBookDetailByIsbn(isbn);
      if (!detail) {
        res.status(404).json({
          error: {
            category: '조회 결과 없음',
            code: 'BOOK_NOT_FOUND',
            message: '요청하신 ISBN13에 해당하는 도서를 찾을 수 없습니다.',
          },
        });
        return;
      }
      res.json(detail);
    } catch (err) {
      sendSafeApiError(res, err);
    }
  });

  // Paginated authors list & search
  app.get('/api/authors', async (req, res) => {
    try {
      const data = await searchAuthors({
        q: readStringParam(req.query.q),
        sort: readStringParam(req.query.sort),
        page: readNumberParam(req.query.page),
        limit: readNumberParam(req.query.limit),
      });
      res.json(data);
    } catch (err) {
      sendSafeApiError(res, err);
    }
  });

  // Verified author profile image lookup via Wikidata + Wikimedia Commons (1st phase: 5 target authors)
  app.get('/api/authors/:id/profile-image', async (req, res) => {
    try {
      const authorId = Number(req.params.id);
      const outcome = await resolveAuthorProfileImageById(authorId);
      if (!outcome.ok) {
        res.status(outcome.httpStatus).json({
          error: {
            category: outcome.category,
            code: outcome.code,
            message: outcome.message,
          },
        });
        return;
      }

      if (
        outcome.data.status === 'rate_limited' ||
        outcome.data.status === 'timeout' ||
        outcome.data.status === 'upstream_error'
      ) {
        res.setHeader('Cache-Control', 'no-store');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=300');
      }
      res.json(outcome.data);
    } catch (err) {
      sendSafeApiError(res, err);
    }
  });

  // Single author detail & connected books
  app.get('/api/authors/:id', async (req, res) => {
    try {
      const authorId = Number(req.params.id);
      if (!Number.isInteger(authorId) || authorId <= 0) {
        res.status(400).json({
          error: {
            category: '잘못된 요청',
            code: 'INVALID_AUTHOR_ID',
            message: '유효하지 않은 작가 번호입니다.',
          },
        });
        return;
      }
      const page = readNumberParam(req.query.page) ?? 1;
      const limit = readNumberParam(req.query.limit) ?? 24;
      const detail = await fetchAuthorDetail(authorId, page, limit);
      if (!detail) {
        res.status(404).json({
          error: {
            category: '조회 결과 없음',
            code: 'AUTHOR_NOT_FOUND',
            message: '요청하신 작가를 찾을 수 없습니다.',
          },
        });
        return;
      }
      res.json(detail);
    } catch (err) {
      sendSafeApiError(res, err);
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(
      `[central-library] Server listening on http://0.0.0.0:${port} (mode=${
        isProduction ? 'production' : 'development'
      })`
    );
  });
}

startServer().catch((err) => {
  const code =
    err && typeof err === 'object' && 'code' in err ? String(err.code) : 'STARTUP_ERROR';
  console.error(`[central-library] Failed to start server (${code})`);
  process.exit(1);
});
