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
import {
  fetchVerifiedAuthorProfileImageBytes,
  resolveAuthorProfileImageById,
} from './server/authorProfileService.ts';
import {
  RecommendationInputError,
  getMemberRecommendations,
  getPublicPopularRecommendations,
} from './server/recommendationService.ts';

import {
  AuthServiceError,
  SESSION_COOKIE_NAME,
  assertNoMemberImpersonation,
  authenticateSessionFromRequest,
  checkRateLimit,
  clearSessionCookie,
  completeMemberOnboarding,
  getClientIpKey,
  loginMemberAccount,
  parseCookies,
  registerMemberAccount,
  requireAdminMember,
  requireAuthenticatedMember,
  revokeSessionFromRequest,
  saveMemberFavoriteAuthors,
  setSessionCookie,
  verifyCsrfProtection,
} from './server/authService.ts';
import {
  ReadingLogServiceError,
  createMemberReadingLog,
  deleteMemberReadingLog,
  listMemberLoansReadOnly,
  listMemberReadingLogs,
  updateMemberReadingLog,
} from './server/readingLogsService.ts';
import {
  LibraryCollectionServiceError,
  addBookToMemberLibrary,
  createMemberLibrary,
  deleteMemberLibrary,
  getLibraryDetail,
  listMyLibraries,
  listPublicLibraries,
  listSavedLibraries,
  removeBookFromMemberLibrary,
  reorderMemberLibraryBooks,
  savePublicLibrary,
  unsaveLibrary,
  updateMemberLibrary,
} from './server/libraryCollectionsService.ts';
import {
  CommunityServiceError,
  createCommunityPost,
  createPostComment,
  deleteCommunityPost,
  deletePostComment,
  deletePostLike,
  getCommunityDetail,
  getMemberCommunityRecommendations,
  getPostDetail,
  joinCommunity,
  leaveCommunity,
  listCommunities,
  listCommunityPosts,
  listMyComments,
  listMyJoinedCommunities,
  listMyLikedPosts,
  listMyPosts,
  listPostComments,
  listPosts,
  putPostLike,
  updateCommunityPost,
  updatePostComment,
} from './server/communityService.ts';
import {
  WrappedServiceError,
  getMemberWrappedSummary,
} from './server/wrappedService.ts';
import {
  AdminAnalyticsError,
  getAdminBookDemand,
  getAdminCommunityActivity,
  getAdminDataQuality,
  getAdminKdcDemand,
  getAdminOverview,
  getAdminUserActivity,
} from './server/adminAnalyticsService.ts';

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

function sendAuthError(res: Response, err: unknown) {
  if (err instanceof AuthServiceError) {
    res.status(err.httpStatus).json({
      error: {
        category: err.category,
        code: err.code,
        message: err.message,
      },
    });
    return;
  }
  sendSafeApiError(res, err);
}

function sendReadingLogError(res: Response, err: unknown) {
  if (err instanceof ReadingLogServiceError) {
    res.status(err.httpStatus).json({
      error: {
        category: err.category,
        code: err.code,
        message: err.message,
      },
    });
    return;
  }
  sendAuthError(res, err);
}

function sendLibraryCollectionError(res: Response, err: unknown) {
  if (err instanceof LibraryCollectionServiceError || err instanceof ReadingLogServiceError) {
    res.status(err.httpStatus).json({
      error: {
        category: err.category,
        code: err.code,
        message: err.message,
      },
    });
    return;
  }
  sendAuthError(res, err);
}

function sendCommunityError(res: Response, err: unknown) {
  if (err instanceof CommunityServiceError || err instanceof ReadingLogServiceError) {
    res.status(err.httpStatus).json({
      error: {
        category: err.category,
        code: err.code,
        message: err.message,
      },
    });
    return;
  }
  sendAuthError(res, err);
}

function sendWrappedError(res: Response, err: unknown) {
  if (err instanceof WrappedServiceError) {
    res.status(err.httpStatus).json({
      error: {
        category: err.category,
        code: err.code,
        message: err.message,
      },
    });
    return;
  }
  sendAuthError(res, err);
}

function sendAdminError(res: Response, err: unknown) {
  if (err instanceof AdminAnalyticsError) {
    res.status(err.httpStatus).json({
      error: {
        category: err.category,
        code: err.code,
        message: err.message,
      },
    });
    return;
  }
  sendAuthError(res, err);
}

function assertPlainJsonBody(req: express.Request): Record<string, unknown> {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    throw new AuthServiceError(
      400,
      'INVALID_JSON_BODY',
      '요청 본문 형식이 올바르지 않습니다.',
      '입력값 오류'
    );
  }
  return req.body as Record<string, unknown>;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '32kb' }));
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: Response,
      next: express.NextFunction
    ) => {
      if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.parse.failed') {
        res.status(400).json({
          error: {
            category: '입력값 오류',
            code: 'INVALID_JSON',
            message: '올바른 JSON 요청 형식이 아닙니다.',
          },
        });
        return;
      }
      next(err);
    }
  );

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

  // Real Member Authentication & Session Routes (TiDB Cloud reading_wrapped)
  app.post('/api/auth/register', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const ipKey = getClientIpKey(req);
      const limitCheck = checkRateLimit(`register:ip:${ipKey}`, 12, 15 * 60 * 1000);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        res.status(429).json({
          error: {
            category: '요청 제한',
            code: 'RATE_LIMITED',
            message: '잠시 후 다시 회원가입을 시도해 주세요.',
          },
        });
        return;
      }

      const body = assertPlainJsonBody(req);
      const result = await registerMemberAccount({
        email: body.email,
        password: body.password,
        passwordConfirm: body.passwordConfirm,
        nickname: body.nickname,
        ageGroup: body.ageGroup,
      });

      setSessionCookie(req, res, result.rawSessionToken, true);
      res.status(201).json({ member: result.member });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const body = assertPlainJsonBody(req);
      const ipKey = getClientIpKey(req);
      const ipLimit = checkRateLimit(`login:ip:${ipKey}`, 20, 15 * 60 * 1000);
      if (!ipLimit.allowed) {
        res.setHeader('Retry-After', String(ipLimit.retryAfterSec));
        res.status(429).json({
          error: {
            category: '요청 제한',
            code: 'RATE_LIMITED',
            message: '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.',
          },
        });
        return;
      }

      const emailHint =
        typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : '';
      if (emailHint) {
        const pairLimit = checkRateLimit(
          `login:pair:${ipKey}:${emailHint}`,
          10,
          15 * 60 * 1000
        );
        if (!pairLimit.allowed) {
          res.setHeader('Retry-After', String(pairLimit.retryAfterSec));
          res.status(429).json({
            error: {
              category: '요청 제한',
              code: 'RATE_LIMITED',
              message: '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.',
            },
          });
          return;
        }
      }

      const result = await loginMemberAccount({
        email: body.email,
        password: body.password,
        rememberMe: body.rememberMe,
      });

      setSessionCookie(req, res, result.rawSessionToken, result.rememberMe);
      res.status(200).json({ member: result.member });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      await revokeSessionFromRequest(req);
      clearSessionCookie(req, res);
      res.status(200).json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.get('/api/auth/me', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const member = await authenticateSessionFromRequest(req);
      if (!member) {
        if (parseCookies(req)[SESSION_COOKIE_NAME]) {
          clearSessionCookie(req, res);
        }
        res.status(401).json({
          error: {
            category: '인증 필요',
            code: 'UNAUTHORIZED',
            message: '로그인이 필요하거나 세션이 만료되었습니다.',
          },
        });
        return;
      }
      res.status(200).json({ member });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.get('/api/me/favorite-authors', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      res.status(200).json({
        favoriteAuthorIds: member.favoriteAuthorIds,
        favoriteAuthors: member.favoriteAuthors,
        onboardingCompleted: member.onboardingCompleted,
      });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.put('/api/me/favorite-authors', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const body = assertPlainJsonBody(req);
      const saved = await saveMemberFavoriteAuthors(member.memberId, body.authorIds, {
        completeOnboarding: body.completeOnboarding === true,
      });
      res.status(200).json(saved);
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/me/onboarding/complete', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const body = assertPlainJsonBody(req);
      const saved = await completeMemberOnboarding(member.memberId, {
        skip: body.skip === true,
        authorIds: body.authorIds,
      });
      res.status(200).json(saved);
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  // Public Popular Recommendations (non-authenticated fallback / KDC popular browse)
  app.get('/api/recommendations/popular', async (req, res) => {
    try {
      const data = await getPublicPopularRecommendations({
        kdc: readStringParam(req.query.kdc),
        page: readNumberParam(req.query.page),
        limit: readNumberParam(req.query.limit),
      });
      res.setHeader('Cache-Control', 'public, max-age=120');
      res.status(200).json(data);
    } catch (err) {
      if (err instanceof RecommendationInputError) {
        res.status(err.httpStatus).json({
          error: {
            category: err.category,
            code: err.code,
            message: err.message,
          },
        });
        return;
      }
      sendSafeApiError(res, err);
    }
  });

  // Authenticated Personalized Hybrid Recommendations (strictly server-verified session)
  app.get('/api/me/recommendations', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);

      const data = await getMemberRecommendations({
        memberId: member.memberId,
        memberNickname: member.nickname,
        section: readStringParam(req.query.section),
        page: readNumberParam(req.query.page),
        limit: readNumberParam(req.query.limit),
      });
      res.status(200).json(data);
    } catch (err) {
      if (err instanceof RecommendationInputError) {
        res.status(err.httpStatus).json({
          error: {
            category: err.category,
            code: err.code,
            message: err.message,
          },
        });
        return;
      }
      sendAuthError(res, err);
    }
  });

  // Member Manual Reading Logs (TiDB Cloud reading_logs CRUD) & Read-Only Loans
  app.get('/api/me/reading-logs', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const data = await listMemberReadingLogs(member.memberId, {
        q: readStringParam(req.query.q),
        source: readStringParam(req.query.source),
        page: readNumberParam(req.query.page),
        limit: readNumberParam(req.query.limit),
      });
      res.status(200).json(data);
    } catch (err) {
      sendReadingLogError(res, err);
    }
  });

  app.post('/api/me/reading-logs', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const body = assertPlainJsonBody(req);
      const item = await createMemberReadingLog(member.memberId, {
        isbn13: body.isbn13,
        readingDate: body.readingDate,
        readingSource: body.readingSource,
      });
      res.status(201).json({ item });
    } catch (err) {
      sendReadingLogError(res, err);
    }
  });

  app.patch('/api/me/reading-logs/:readingId', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const body = assertPlainJsonBody(req);
      const item = await updateMemberReadingLog(member.memberId, req.params.readingId, {
        readingDate: body.readingDate,
        readingSource: body.readingSource,
      });
      res.status(200).json({ item });
    } catch (err) {
      sendReadingLogError(res, err);
    }
  });

  app.delete('/api/me/reading-logs/:readingId', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const result = await deleteMemberReadingLog(member.memberId, req.params.readingId);
      res.status(200).json(result);
    } catch (err) {
      sendReadingLogError(res, err);
    }
  });

  app.get('/api/me/loans', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const data = await listMemberLoansReadOnly(member.memberId, {
        q: readStringParam(req.query.q),
        page: readNumberParam(req.query.page),
        limit: readNumberParam(req.query.limit),
      });
      res.status(200).json(data);
    } catch (err) {
      sendReadingLogError(res, err);
    }
  });

  app.get('/api/me/wrapped', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const data = await getMemberWrappedSummary(member.memberId, req.query.year);
      res.status(200).json(data);
    } catch (err) {
      sendWrappedError(res, err);
    }
  });

  // Personal & Public Library Collections (libraries, library_books, library_saves)
  app.get('/api/me/libraries', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const data = await listMyLibraries(member.memberId, {
        page: readNumberParam(req.query.page),
        limit: readNumberParam(req.query.limit),
      });
      res.status(200).json(data);
    } catch (err) {
      sendLibraryCollectionError(res, err);
    }
  });

  app.post('/api/me/libraries', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const body = assertPlainJsonBody(req);
      const library = await createMemberLibrary(member.memberId, {
        title: body.title,
        description: body.description,
        isPublic: body.isPublic,
        initialIsbn13: body.initialIsbn13,
      });
      res.status(201).json({ library });
    } catch (err) {
      sendLibraryCollectionError(res, err);
    }
  });

  app.patch('/api/me/libraries/:libraryId', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const body = assertPlainJsonBody(req);
      const library = await updateMemberLibrary(member.memberId, req.params.libraryId, {
        title: body.title,
        description: body.description,
        isPublic: body.isPublic,
      });
      res.status(200).json({ library });
    } catch (err) {
      sendLibraryCollectionError(res, err);
    }
  });

  app.delete('/api/me/libraries/:libraryId', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const result = await deleteMemberLibrary(member.memberId, req.params.libraryId);
      res.status(200).json(result);
    } catch (err) {
      sendLibraryCollectionError(res, err);
    }
  });

  app.post('/api/me/libraries/:libraryId/books', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const body = assertPlainJsonBody(req);
      const library = await addBookToMemberLibrary(
        member.memberId,
        req.params.libraryId,
        body.isbn13
      );
      res.status(201).json({ library });
    } catch (err) {
      sendLibraryCollectionError(res, err);
    }
  });

  app.delete('/api/me/libraries/:libraryId/books/:isbn13', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const library = await removeBookFromMemberLibrary(
        member.memberId,
        req.params.libraryId,
        req.params.isbn13
      );
      res.status(200).json({ library });
    } catch (err) {
      sendLibraryCollectionError(res, err);
    }
  });

  app.put('/api/me/libraries/:libraryId/books/order', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const body = assertPlainJsonBody(req);
      const library = await reorderMemberLibraryBooks(
        member.memberId,
        req.params.libraryId,
        body.orderedIsbns
      );
      res.status(200).json({ library });
    } catch (err) {
      sendLibraryCollectionError(res, err);
    }
  });

  app.get('/api/me/saved-libraries', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const data = await listSavedLibraries(member.memberId, {
        page: readNumberParam(req.query.page),
        limit: readNumberParam(req.query.limit),
      });
      res.status(200).json(data);
    } catch (err) {
      sendLibraryCollectionError(res, err);
    }
  });

  app.post('/api/me/saved-libraries/:libraryId', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const result = await savePublicLibrary(member.memberId, req.params.libraryId);
      res.status(201).json(result);
    } catch (err) {
      sendLibraryCollectionError(res, err);
    }
  });

  app.delete('/api/me/saved-libraries/:libraryId', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const result = await unsaveLibrary(member.memberId, req.params.libraryId);
      res.status(200).json(result);
    } catch (err) {
      sendLibraryCollectionError(res, err);
    }
  });

  app.get('/api/libraries/public', async (req, res) => {
    try {
      const viewer = await authenticateSessionFromRequest(req);
      res.setHeader('Cache-Control', viewer ? 'private, no-store' : 'no-store');
      const data = await listPublicLibraries(
        {
          q: readStringParam(req.query.q),
          sort: readStringParam(req.query.sort),
          page: readNumberParam(req.query.page),
          limit: readNumberParam(req.query.limit),
        },
        viewer?.memberId ?? null
      );
      res.status(200).json(data);
    } catch (err) {
      sendLibraryCollectionError(res, err);
    }
  });

  app.get('/api/libraries/:libraryId', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const viewer = await authenticateSessionFromRequest(req);
      res.setHeader('Cache-Control', viewer ? 'private, no-store' : 'no-store');
      const detail = await getLibraryDetail(req.params.libraryId, viewer?.memberId ?? null, {
        page: readNumberParam(req.query.page),
        limit: readNumberParam(req.query.limit),
      });
      res.status(200).json(detail);
    } catch (err) {
      sendLibraryCollectionError(res, err);
    }
  });

  // Reading Communities, Recommendations, Posts, Comments, Likes & Member Activity
  app.get('/api/communities', async (req, res) => {
    try {
      const viewer = await authenticateSessionFromRequest(req);
      res.setHeader('Cache-Control', viewer ? 'private, no-store' : 'no-store');
      const data = await listCommunities(
        {
          filter: readStringParam(req.query.filter),
          q: readStringParam(req.query.q),
          kdc: readStringParam(req.query.kdc),
          authorId: readNumberParam(req.query.authorId),
          sort: readStringParam(req.query.sort),
          page: readNumberParam(req.query.page),
          limit: readNumberParam(req.query.limit),
        },
        viewer?.memberId ?? null
      );
      res.status(200).json(data);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.get('/api/communities/:communityId', async (req, res) => {
    try {
      const viewer = await authenticateSessionFromRequest(req);
      res.setHeader('Cache-Control', viewer ? 'private, no-store' : 'no-store');
      const data = await getCommunityDetail(req.params.communityId, viewer?.memberId ?? null);
      res.status(200).json(data);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.get('/api/me/communities', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const data = await listMyJoinedCommunities(member.memberId, {
        page: readNumberParam(req.query.page),
        limit: readNumberParam(req.query.limit),
      });
      res.status(200).json(data);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.get('/api/me/community-recommendations', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const data = await getMemberCommunityRecommendations(member.memberId, {
        limit: readNumberParam(req.query.limit),
        includeJoined: readStringParam(req.query.includeJoined) === 'true',
      });
      res.status(200).json(data);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.post('/api/me/communities/:communityId/join', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const limitCheck = checkRateLimit(`comm_join:${member.memberId}`, 40, 5 * 60 * 1000);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        res.status(429).json({
          error: {
            category: '요청 제한',
            code: 'RATE_LIMITED',
            message: '커뮤니티 가입 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
          },
        });
        return;
      }
      const result = await joinCommunity(member.memberId, req.params.communityId);
      res.status(result.alreadyJoined ? 200 : 201).json(result);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.delete('/api/me/communities/:communityId/join', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const limitCheck = checkRateLimit(`comm_leave:${member.memberId}`, 40, 5 * 60 * 1000);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        res.status(429).json({
          error: {
            category: '요청 제한',
            code: 'RATE_LIMITED',
            message: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
          },
        });
        return;
      }
      const result = await leaveCommunity(member.memberId, req.params.communityId);
      res.status(200).json(result);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.get('/api/posts', async (req, res) => {
    try {
      const viewer = await authenticateSessionFromRequest(req);
      res.setHeader('Cache-Control', viewer ? 'private, no-store' : 'no-store');
      const data = await listPosts(
        {
          communityId: readStringParam(req.query.communityId),
          joinedOnly: readStringParam(req.query.joinedOnly) === 'true',
          q: readStringParam(req.query.q),
          sort: readStringParam(req.query.sort),
          page: readNumberParam(req.query.page),
          limit: readNumberParam(req.query.limit),
        },
        viewer?.memberId ?? null
      );
      res.status(200).json(data);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.get('/api/posts/:postId', async (req, res) => {
    try {
      const viewer = await authenticateSessionFromRequest(req);
      res.setHeader('Cache-Control', viewer ? 'private, no-store' : 'no-store');
      const data = await getPostDetail(req.params.postId, viewer?.memberId ?? null);
      res.status(200).json(data);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.get('/api/communities/:communityId/posts', async (req, res) => {
    try {
      const viewer = await authenticateSessionFromRequest(req);
      res.setHeader('Cache-Control', viewer ? 'private, no-store' : 'no-store');
      const data = await listCommunityPosts(
        req.params.communityId,
        {
          q: readStringParam(req.query.q),
          sort: readStringParam(req.query.sort),
          page: readNumberParam(req.query.page),
          limit: readNumberParam(req.query.limit),
        },
        viewer?.memberId ?? null
      );
      res.status(200).json(data);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.post('/api/communities/:communityId/posts', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const limitCheck = checkRateLimit(`post_write:${member.memberId}`, 25, 10 * 60 * 1000);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        res.status(429).json({
          error: {
            category: '요청 제한',
            code: 'RATE_LIMITED',
            message: '게시글 작성 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
          },
        });
        return;
      }
      const body = assertPlainJsonBody(req);
      const post = await createCommunityPost(member.memberId, req.params.communityId, {
        title: body.title,
        content: body.content,
        recommendedIsbn: body.recommendedIsbn,
      });
      res.status(201).json({ post });
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.patch('/api/posts/:postId', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const limitCheck = checkRateLimit(`post_write:${member.memberId}`, 30, 10 * 60 * 1000);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        res.status(429).json({
          error: {
            category: '요청 제한',
            code: 'RATE_LIMITED',
            message: '게시글 수정 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
          },
        });
        return;
      }
      const body = assertPlainJsonBody(req);
      const post = await updateCommunityPost(member.memberId, req.params.postId, {
        title: body.title,
        content: body.content,
        recommendedIsbn: body.recommendedIsbn,
      });
      res.status(200).json({ post });
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.delete('/api/posts/:postId', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const limitCheck = checkRateLimit(`post_write:${member.memberId}`, 30, 10 * 60 * 1000);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        res.status(429).json({
          error: {
            category: '요청 제한',
            code: 'RATE_LIMITED',
            message: '게시글 삭제 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
          },
        });
        return;
      }
      const result = await deleteCommunityPost(member.memberId, req.params.postId);
      res.status(200).json(result);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.get('/api/posts/:postId/comments', async (req, res) => {
    try {
      const viewer = await authenticateSessionFromRequest(req);
      res.setHeader('Cache-Control', viewer ? 'private, no-store' : 'no-store');
      const data = await listPostComments(
        req.params.postId,
        {
          page: readNumberParam(req.query.page),
          limit: readNumberParam(req.query.limit),
        },
        viewer?.memberId ?? null
      );
      res.status(200).json(data);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.post('/api/posts/:postId/comments', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const limitCheck = checkRateLimit(`comment_write:${member.memberId}`, 40, 10 * 60 * 1000);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        res.status(429).json({
          error: {
            category: '요청 제한',
            code: 'RATE_LIMITED',
            message: '댓글 작성 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
          },
        });
        return;
      }
      const body = assertPlainJsonBody(req);
      const comment = await createPostComment(member.memberId, req.params.postId, {
        content: body.content,
      });
      res.status(201).json({ comment });
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.patch('/api/comments/:commentId', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const limitCheck = checkRateLimit(`comment_write:${member.memberId}`, 40, 10 * 60 * 1000);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        res.status(429).json({
          error: {
            category: '요청 제한',
            code: 'RATE_LIMITED',
            message: '댓글 수정 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
          },
        });
        return;
      }
      const body = assertPlainJsonBody(req);
      const comment = await updatePostComment(member.memberId, req.params.commentId, {
        content: body.content,
      });
      res.status(200).json({ comment });
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.delete('/api/comments/:commentId', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const limitCheck = checkRateLimit(`comment_write:${member.memberId}`, 40, 10 * 60 * 1000);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        res.status(429).json({
          error: {
            category: '요청 제한',
            code: 'RATE_LIMITED',
            message: '댓글 삭제 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
          },
        });
        return;
      }
      const result = await deletePostComment(member.memberId, req.params.commentId);
      res.status(200).json(result);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.put('/api/posts/:postId/like', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const limitCheck = checkRateLimit(`post_like:${member.memberId}`, 120, 5 * 60 * 1000);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        res.status(429).json({
          error: {
            category: '요청 제한',
            code: 'RATE_LIMITED',
            message: '공감 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
          },
        });
        return;
      }
      const result = await putPostLike(member.memberId, req.params.postId);
      res.status(200).json(result);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.delete('/api/posts/:postId/like', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      verifyCsrfProtection(req);
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const limitCheck = checkRateLimit(`post_like:${member.memberId}`, 120, 5 * 60 * 1000);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        res.status(429).json({
          error: {
            category: '요청 제한',
            code: 'RATE_LIMITED',
            message: '공감 취소 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
          },
        });
        return;
      }
      const result = await deletePostLike(member.memberId, req.params.postId);
      res.status(200).json(result);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.get('/api/me/posts', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const data = await listMyPosts(member.memberId, {
        page: readNumberParam(req.query.page),
        limit: readNumberParam(req.query.limit),
      });
      res.status(200).json(data);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.get('/api/me/comments', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const data = await listMyComments(member.memberId, {
        page: readNumberParam(req.query.page),
        limit: readNumberParam(req.query.limit),
      });
      res.status(200).json(data);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  app.get('/api/me/liked-posts', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const member = await requireAuthenticatedMember(req);
      assertNoMemberImpersonation(req, member.memberId);
      const data = await listMyLikedPosts(member.memberId, {
        page: readNumberParam(req.query.page),
        limit: readNumberParam(req.query.limit),
      });
      res.status(200).json(data);
    } catch (err) {
      sendCommunityError(res, err);
    }
  });

  // Librarian / Admin Read-Only Analytics APIs (strictly server-verified admin_members role)
  app.get('/api/admin/overview', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const admin = await requireAdminMember(req);
      assertNoMemberImpersonation(req, admin.memberId);
      const data = await getAdminOverview({
        refresh: readStringParam(req.query.refresh) === 'true',
      });
      res.status(200).json(data);
    } catch (err) {
      sendAdminError(res, err);
    }
  });

  app.get('/api/admin/kdc-demand', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const admin = await requireAdminMember(req);
      assertNoMemberImpersonation(req, admin.memberId);
      const data = await getAdminKdcDemand({
        refresh: readStringParam(req.query.refresh) === 'true',
      });
      res.status(200).json(data);
    } catch (err) {
      sendAdminError(res, err);
    }
  });

  app.get('/api/admin/book-demand', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const admin = await requireAdminMember(req);
      assertNoMemberImpersonation(req, admin.memberId);
      const data = await getAdminBookDemand({
        view: readStringParam(req.query.view),
        sort: readStringParam(req.query.sort),
        kdc: readStringParam(req.query.kdc),
        q: readStringParam(req.query.q),
        page: readNumberParam(req.query.page),
        limit: readNumberParam(req.query.limit),
        maxCopies: readNumberParam(req.query.maxCopies),
        minLoans: readNumberParam(req.query.minLoans),
        minLoansPerCopy: readNumberParam(req.query.minLoansPerCopy),
        refresh: readStringParam(req.query.refresh) === 'true',
      });
      res.status(200).json(data);
    } catch (err) {
      sendAdminError(res, err);
    }
  });

  app.get('/api/admin/user-activity', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const admin = await requireAdminMember(req);
      assertNoMemberImpersonation(req, admin.memberId);
      const data = await getAdminUserActivity({
        year: req.query.year,
        refresh: readStringParam(req.query.refresh) === 'true',
      });
      res.status(200).json(data);
    } catch (err) {
      sendAdminError(res, err);
    }
  });

  app.get('/api/admin/community-activity', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const admin = await requireAdminMember(req);
      assertNoMemberImpersonation(req, admin.memberId);
      const data = await getAdminCommunityActivity({
        refresh: readStringParam(req.query.refresh) === 'true',
      });
      res.status(200).json(data);
    } catch (err) {
      sendAdminError(res, err);
    }
  });

  app.get('/api/admin/data-quality', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const admin = await requireAdminMember(req);
      assertNoMemberImpersonation(req, admin.memberId);
      const data = await getAdminDataQuality({
        refresh: readStringParam(req.query.refresh) === 'true',
      });
      res.status(200).json(data);
    } catch (err) {
      sendAdminError(res, err);
    }
  });

  app.use('/api/admin', (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.method !== 'GET') {
      res.status(405).json({
        error: {
          category: '허용되지 않은 요청',
          code: 'METHOD_NOT_ALLOWED',
          message: '사서·관리자 API는 읽기 전용(GET)만 지원합니다.',
        },
      });
      return;
    }
    res.status(404).json({
      error: {
        category: '조회 결과 없음',
        code: 'ADMIN_ENDPOINT_NOT_FOUND',
        message: '요청하신 관리자 API 경로를 찾을 수 없습니다.',
      },
    });
  });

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

  // Same-origin verified author profile image binary proxy (only serves Wikidata/Commons-verified images)
  app.get('/api/authors/:id/profile-image/file', async (req, res) => {
    try {
      const authorId = Number(req.params.id);
      const outcome = await fetchVerifiedAuthorProfileImageBytes(authorId);
      if (!outcome.ok) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(outcome.httpStatus).json({
          error: {
            category: outcome.category,
            code: outcome.code,
            message: outcome.message,
          },
        });
        return;
      }

      res.setHeader('Content-Type', outcome.data.contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.status(200).send(outcome.data.buffer);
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

  // Explicit 404 JSON for unmatched /api and /api/* routes (never fall through to SPA HTML)
  app.use('/api', (_req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(404).json({
      error: {
        category: '조회 결과 없음',
        code: 'API_ENDPOINT_NOT_FOUND',
        message: '요청하신 API 경로를 찾을 수 없습니다.',
      },
    });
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
    const staticAssetExtensionPattern =
      /\.(?:js|mjs|cjs|css|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|otf|json|xml|txt|webmanifest|pdf)$/i;
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (
        req.path === '/api' ||
        req.path.startsWith('/api/') ||
        req.path.startsWith('/assets/') ||
        req.path.startsWith('/src/') ||
        staticAssetExtensionPattern.test(req.path)
      ) {
        res.status(404).type('text/plain').send('Not Found');
        return;
      }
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
