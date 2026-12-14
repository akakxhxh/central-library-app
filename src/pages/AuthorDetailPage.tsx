import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
} from 'lucide-react';
import {
  AuthorProfileImageInfo,
  fetchAuthorDetailApi,
  fetchCommunitiesApi,
  getFriendlyApiErrorMessage,
  isSafeExternalHttpsUrl,
} from '../services/libraryService';
import {
  AppRoute,
  Author,
  Book,
  Community,
  MemberProfile,
} from '../types/library';
import { BookCard } from '../components/cards/BookCard';
import { CommunityCard } from '../components/cards/CommunityCard';
import {
  CatalogErrorState,
  DetailPageSkeleton,
} from '../components/common/CatalogFeedback';
import { AuthorAvatar } from '../components/media/AuthorAvatar';
import { BookCover } from '../components/media/BookCover';

interface AuthorDetailPageProps {
  authorId: number;
  fallbackAuthor?: Author;
  books: Book[];
  authors: Author[];
  currentUser: MemberProfile | null;
  onNavigate: (route: AppRoute) => void;
  onToggleFavoriteAuthor: (authorId: number) => void;
  onQuickAddLibrary: (book: Book) => void;
  onAuthorLoaded?: (author: Author) => void;
}

const AUTHOR_BOOKS_PAGE_SIZE = 24;

export const AuthorDetailPage: React.FC<AuthorDetailPageProps> = ({
  authorId,
  fallbackAuthor,
  authors,
  currentUser,
  onNavigate,
  onToggleFavoriteAuthor,
  onQuickAddLibrary,
  onAuthorLoaded,
}) => {
  const [author, setAuthor] = useState<Author | null>(null);
  const [authorBooks, setAuthorBooks] = useState<Book[]>([]);
  const [totalBooks, setTotalBooks] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [resolvedProfileImage, setResolvedProfileImage] =
    useState<AuthorProfileImageInfo | null>(null);
  const [redirectMeta, setRedirectMeta] = useState<{
    fromAuthorId: number;
    canonicalAuthorId: number;
  } | null>(null);
  const [relatedCommunities, setRelatedCommunities] = useState<Community[]>([]);

  const hasValidAuthorId = Number.isInteger(authorId) && authorId > 0;

  useEffect(() => {
    setPage(1);
    setResolvedProfileImage(null);
    setRedirectMeta(null);
    setRelatedCommunities([]);
  }, [authorId]);

  useEffect(() => {
    if (!hasValidAuthorId) {
      setLoading(false);
      setError('요청하신 작가 ID가 올바르지 않습니다.');
      setAuthor(null);
      setAuthorBooks([]);
      setRedirectMeta(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchAuthorDetailApi(authorId, page, AUTHOR_BOOKS_PAGE_SIZE, controller.signal)
      .then((res) => {
        setAuthor(res.author);
        setAuthorBooks(res.books);
        setTotalBooks(res.totalBooks);
        setTotalPages(res.totalPages);
        setRedirectMeta(
          res.redirectedToCanonical && res.resolvedFromAuthorId
            ? {
                fromAuthorId: res.resolvedFromAuthorId,
                canonicalAuthorId: res.author.authorId,
              }
            : null
        );
        onAuthorLoaded?.(res.author);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setError(getFriendlyApiErrorMessage(err));
        setAuthor(null);
        setAuthorBooks([]);
        setRedirectMeta(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [authorId, hasValidAuthorId, page, reloadNonce]);

  useEffect(() => {
    if (!hasValidAuthorId) return;
    const canonicalId = author?.canonicalAuthorId ?? author?.authorId ?? authorId;
    const primaryKdc = author?.primaryKdc ?? fallbackAuthor?.primaryKdc ?? null;
    if (!canonicalId) return;

    const controller = new AbortController();
    Promise.allSettled([
      fetchCommunitiesApi({ authorId: canonicalId, limit: 6 }, controller.signal),
      primaryKdc
        ? fetchCommunitiesApi(
            { filter: 'kdc', kdc: primaryKdc, limit: 4 },
            controller.signal
          )
        : Promise.resolve({ items: [], total: 0, page: 1, limit: 4, totalPages: 1 }),
    ]).then(([authorRes, kdcRes]) => {
      if (controller.signal.aborted) return;
      const merged: Community[] = [];
      const seen = new Set<string>();
      if (authorRes.status === 'fulfilled') {
        for (const item of authorRes.value.items) {
          if (!seen.has(item.communityId)) {
            seen.add(item.communityId);
            merged.push(item);
          }
        }
      }
      if (kdcRes.status === 'fulfilled') {
        for (const item of kdcRes.value.items) {
          if (!seen.has(item.communityId)) {
            seen.add(item.communityId);
            merged.push(item);
          }
        }
      }
      setRelatedCommunities(merged);
    });

    return () => controller.abort();
  }, [author?.authorId, author?.canonicalAuthorId, author?.primaryKdc, authorId, hasValidAuthorId, currentUser?.memberId]);

  if (loading) {
    return <DetailPageSkeleton />;
  }

  const activeAuthor = author ?? fallbackAuthor ?? null;

  if (error || !activeAuthor) {
    return (
      <div className="space-y-6 pb-12">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'explore', tab: 'authors' })}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>작가 목록으로 돌아가기</span>
        </button>
        <CatalogErrorState
          message={error || '요청하신 작가 정보를 찾을 수 없습니다.'}
          onRetry={hasValidAuthorId ? () => setReloadNonce((n) => n + 1) : undefined}
        />
      </div>
    );
  }

  const canonicalActiveAuthorId =
    activeAuthor.canonicalAuthorId ?? activeAuthor.authorId;
  const isFavorite =
    currentUser?.favoriteAuthorIds.includes(canonicalActiveAuthorId) ?? false;

  const hasBirthYear =
    activeAuthor.birthYear !== null && activeAuthor.birthYear !== undefined;
  const hasDeathYear =
    activeAuthor.deathYear !== null && activeAuthor.deathYear !== undefined;
  const lifeSpanLabel = hasBirthYear
    ? hasDeathYear
      ? `${activeAuthor.birthYear}–${activeAuthor.deathYear}`
      : `${activeAuthor.birthYear}년 출생`
    : hasDeathYear
      ? `~${activeAuthor.deathYear}년`
      : null;

  const safeSourceUrl = isSafeExternalHttpsUrl(activeAuthor.sourceUrl)
    ? activeAuthor.sourceUrl
    : null;
  const wikidataLink =
    activeAuthor.wikidataId && /^Q\d+$/.test(activeAuthor.wikidataId)
      ? `https://www.wikidata.org/wiki/${activeAuthor.wikidataId}`
      : null;
  const lcLink = activeAuthor.lcAuthorityId
    ? `https://id.loc.gov/authorities/names/${encodeURIComponent(activeAuthor.lcAuthorityId)}`
    : null;
  const hasAuthorityMeta =
    activeAuthor.identityStatus === 'verified' &&
    Boolean(
      activeAuthor.originalName ||
        lifeSpanLabel ||
        wikidataLink ||
        activeAuthor.lcAuthorityId ||
        activeAuthor.nlAuthorityId ||
        safeSourceUrl ||
        (activeAuthor.verifiedVariants && activeAuthor.verifiedVariants.length > 0)
    );

  return (
    <div className="space-y-8 pb-12">
      {/* Author Hero Banner */}
      <div className="relative overflow-hidden rounded-sm border border-[#DDE4EC] dark:border-white/10">
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(135deg, ${activeAuthor.representativeColor} 0%, #183B60 100%)`,
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#183B60]/50 via-[#183B60]/75 to-[#183B60]/95 dark:to-[#141414]/95" />

        <div className="relative z-10 px-6 pt-6 pb-8 text-white">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'explore', tab: 'authors' })}
            className="mb-8 inline-flex items-center gap-1.5 rounded-sm bg-black/35 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black/60"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>작가 목록</span>
          </button>

          <div className="flex flex-col sm:flex-row sm:items-end gap-6">
            <div className="h-28 w-28 sm:h-36 sm:w-36 shrink-0 rounded-full ring-2 ring-white/30">
              <AuthorAvatar
                author={activeAuthor}
                textClass="text-5xl"
                priority
                onImageResolved={setResolvedProfileImage}
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-white/90">
                중앙도서관 소장 자료 등록 작가
                {activeAuthor.primaryKdc ? ` · 주요 분야 KDC ${activeAuthor.primaryKdc}` : ''}
                {redirectMeta
                  ? ` · 이명 ID ${redirectMeta.fromAuthorId} → 대표 전거 ID ${redirectMeta.canonicalAuthorId} 통합`
                  : ''}
              </p>
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white">
                {activeAuthor.name}
              </h1>
              {(activeAuthor.originalName || lifeSpanLabel) && (
                <p className="text-sm font-medium text-white/85">
                  {activeAuthor.originalName || ''}
                  {activeAuthor.originalName && lifeSpanLabel ? ' · ' : ''}
                  {lifeSpanLabel ? (
                    <span className="font-mono-num">{lifeSpanLabel}</span>
                  ) : null}
                </p>
              )}
              <p className="text-sm text-white/90 font-mono-num">
                등록 도서 {totalBooks.toLocaleString()}종 · 원본 장서 누적 대출{' '}
                {(activeAuthor.totalLoans ?? 0).toLocaleString()}회
              </p>
              {resolvedProfileImage && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-[11px] text-white/80">
                  <span>
                    프로필 이미지:{' '}
                    {resolvedProfileImage.artist
                      ? `${resolvedProfileImage.artist} · `
                      : ''}
                    {resolvedProfileImage.licenseShortName ?? 'Wikimedia Commons'}
                  </span>
                  {resolvedProfileImage.commonsPageUrl && (
                    <a
                      href={resolvedProfileImage.commonsPageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-white"
                    >
                      <span>Wikimedia Commons</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {resolvedProfileImage.licenseUrl && (
                    <a
                      href={resolvedProfileImage.licenseUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-white"
                    >
                      <span>라이선스 원문</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center gap-3">
        {authorBooks[0] && (
          <button
            type="button"
            onClick={() =>
              onNavigate({
                name: 'book',
                bookId: authorBooks[0].bookId,
                isbn: authorBooks[0].isbn,
              })
            }
            className="rounded-sm bg-[#006EB5] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
          >
            대표 소장 도서 보기
          </button>
        )}

        <button
          type="button"
          onClick={() => onToggleFavoriteAuthor(activeAuthor.authorId)}
          className={`inline-flex items-center gap-2 rounded-sm px-5 py-2.5 text-sm font-semibold transition-colors ${
            isFavorite
              ? 'border border-[#C62828]/40 bg-[#C62828]/10 text-[#C62828] dark:border-[#C9F56A] dark:bg-[#C9F56A]/15 dark:text-[#C9F56A]'
              : 'border border-[#DDE4EC] bg-white text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/25 dark:bg-transparent dark:text-[#F5F5F5] dark:hover:border-white/50'
          }`}
        >
          <Heart
            className={`h-4 w-4 ${
              isFavorite ? 'fill-[#C62828] dark:fill-[#C9F56A]' : ''
            }`}
          />
          <span>{isFavorite ? '선호 작가 등록됨' : '선호 작가 등록'}</span>
        </button>

        {activeAuthor.bio && (
          <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] max-w-xl ml-1">
            {activeAuthor.bio}
          </p>
        )}
      </div>

      {/* Verified Author Authority Metadata (rendered strictly from non-null DB authority records) */}
      {hasAuthorityMeta && (
        <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 dark:border-white/10 dark:bg-[#181818]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DDE4EC] dark:border-white/10">
            <div>
              <h2 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                작가 전거 정보
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                동일 인물 검증이 완료된 장서 표기를 대표 전거명으로 통합하여 집계했습니다.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {wikidataLink && activeAuthor.wikidataId && (
                <a
                  href={wikidataLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-2.5 py-1 font-mono-num font-medium text-[#006EB5] hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#252525] dark:text-[#7CC4FA]"
                >
                  <span>Wikidata {activeAuthor.wikidataId}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {activeAuthor.lcAuthorityId && lcLink && (
                <a
                  href={lcLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-2.5 py-1 font-mono-num font-medium text-[#006EB5] hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#252525] dark:text-[#7CC4FA]"
                >
                  <span>LC {activeAuthor.lcAuthorityId}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {activeAuthor.nlAuthorityId && (
                <span className="inline-flex items-center rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-2.5 py-1 font-mono-num font-medium text-[#183B60] dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]">
                  NL {activeAuthor.nlAuthorityId}
                </span>
              )}
              {safeSourceUrl && (
                <a
                  href={safeSourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-2.5 py-1 font-medium text-[#006EB5] hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#252525] dark:text-[#7CC4FA]"
                >
                  <span>전거 출처</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>

          {activeAuthor.verifiedVariants && activeAuthor.verifiedVariants.length > 0 && (
            <div className="pt-3">
              <p className="mb-2 text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7]">
                통합된 장서 내 표기 변형 ({activeAuthor.verifiedVariants.length}건)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {activeAuthor.verifiedVariants.map((variant) => (
                  <span
                    key={variant.authorId}
                    className={`inline-flex items-center gap-1 rounded-sm border px-2.5 py-1 text-xs ${
                      variant.variantType === 'preferred'
                        ? 'border-[#006EB5]/40 bg-[#EAF2F8] font-semibold text-[#183B60] dark:border-[#C9F56A]/40 dark:bg-[#252525] dark:text-[#F5F5F5]'
                        : 'border-[#DDE4EC] bg-[#F5F7FA] text-[#334155] dark:border-white/10 dark:bg-[#202020] dark:text-[#D4D4D4]'
                    }`}
                  >
                    <span>{variant.name}</span>
                    {variant.variantType === 'preferred' && (
                      <span className="text-[10px] text-[#006EB5] dark:text-[#C9F56A]">
                        대표
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Numbered Popular Works List */}
      <section>
        <h2 className="mb-3 text-xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
          작가의 주요 소장 도서 (대출 횟수순)
        </h2>
        {authorBooks.length === 0 ? (
          <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
            연결된 소장 도서가 없습니다.
          </div>
        ) : (
          <div className="divide-y divide-[#DDE4EC] rounded-sm border border-[#DDE4EC] bg-white dark:divide-white/10 dark:border-white/10 dark:bg-[#181818]">
            {authorBooks.slice(0, 10).map((book, idx) => (
              <div
                key={book.isbn}
                onClick={() =>
                  onNavigate({ name: 'book', bookId: book.bookId, isbn: book.isbn })
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onNavigate({
                      name: 'book',
                      bookId: book.bookId,
                      isbn: book.isbn,
                    });
                  }
                }}
                className="group flex items-center justify-between gap-4 px-4 py-2.5 transition-colors hover:bg-[#EAF2F8]/60 dark:hover:bg-[#252525] cursor-pointer"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="w-6 text-right font-mono-num text-sm text-[#64748B] dark:text-[#A7A7A7]">
                    {(page - 1) * AUTHOR_BOOKS_PAGE_SIZE + idx + 1}
                  </span>
                  <div className="w-9 shrink-0">
                    <BookCover book={book} compact />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                      {book.title}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                      {book.publisher || '출판사 정보 없음'} · {book.kdcName || '미분류'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-6 shrink-0">
                  <span className="hidden sm:inline font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                    대출 {book.loanCount.toLocaleString()}회
                  </span>
                  <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                    {book.publishYear ?? '연도 미상'}
                  </span>
                  <button
                    type="button"
                    title="라이브러리에 추가"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickAddLibrary(book);
                    }}
                    className="rounded-sm p-2 text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#006EB5] dark:text-[#A7A7A7] dark:hover:bg-white/10 dark:hover:text-[#C9F56A]"
                  >
                    <BookmarkPlus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Author's Full Collection Grid */}
      {authorBooks.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
              작가의 전체 연결 도서 ({totalBooks.toLocaleString()}종)
            </h2>
            {totalPages > 1 && (
              <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                {page} / {totalPages} 페이지
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {authorBooks.map((book) => (
              <BookCard
                key={book.isbn}
                book={book}
                onSelect={(id, isbn) =>
                  onNavigate({ name: 'book', bookId: id, isbn })
                }
                onQuickAddLibrary={onQuickAddLibrary}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>이전</span>
              </button>
              <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7] px-2">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                <span>다음</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* Related Communities (Real TiDB Cloud) */}
      {relatedCommunities.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
            관련 독서 커뮤니티
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {relatedCommunities.map((com) => (
              <CommunityCard
                key={com.communityId}
                community={com}
                authors={authors}
                onSelect={(id) =>
                  onNavigate({
                    name: 'communities',
                    tab: 'feed',
                    selectedCommunityId: id,
                  })
                }
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
