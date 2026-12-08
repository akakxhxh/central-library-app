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
  getFriendlyApiErrorMessage,
} from '../services/libraryService';
import {
  AppRoute,
  Author,
  Book,
  Community,
  CommunityPost,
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
  communities: Community[];
  posts: CommunityPost[];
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
  communities,
  posts,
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

  useEffect(() => {
    setPage(1);
    setResolvedProfileImage(null);
  }, [authorId]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchAuthorDetailApi(authorId, page, AUTHOR_BOOKS_PAGE_SIZE, controller.signal)
      .then((res) => {
        setAuthor(res.author);
        setAuthorBooks(res.books);
        setTotalBooks(res.totalBooks);
        setTotalPages(res.totalPages);
        onAuthorLoaded?.(res.author);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setError(getFriendlyApiErrorMessage(err));
        setAuthor(null);
        setAuthorBooks([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [authorId, page, reloadNonce]);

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
          onRetry={() => setReloadNonce((n) => n + 1)}
        />
      </div>
    );
  }

  const relatedCommunities = communities.filter(
    (c) =>
      c.authorId === activeAuthor.authorId ||
      (activeAuthor.primaryKdc && c.kdcCode === activeAuthor.primaryKdc)
  );

  const isFavorite =
    currentUser?.favoriteAuthorIds.includes(activeAuthor.authorId) ?? false;

  return (
    <div className="space-y-8 pb-12">
      {/* Author Hero Banner */}
      <div className="relative overflow-hidden rounded-xl shadow-sm">
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(135deg, ${activeAuthor.representativeColor} 0%, #183B60 100%)`,
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#183B60]/45 via-[#183B60]/70 to-[#183B60]/95 dark:to-[#141414]/95" />

        <div className="relative z-10 px-6 pt-6 pb-8 text-white">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'explore', tab: 'authors' })}
            className="mb-8 inline-flex items-center gap-1.5 rounded-full bg-black/35 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black/60"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>작가 목록</span>
          </button>

          <div className="flex flex-col sm:flex-row sm:items-end gap-6">
            <div className="h-28 w-28 sm:h-36 sm:w-36 shrink-0 shadow-2xl rounded-full ring-2 ring-white/25">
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
              </p>
              <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white">
                {activeAuthor.name}
              </h1>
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
            className="rounded-full bg-[#006EB5] px-6 py-2.5 text-sm font-bold text-white transition-transform hover:scale-[1.03] hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
          >
            대표 소장 도서 보기
          </button>
        )}

        <button
          type="button"
          onClick={() => onToggleFavoriteAuthor(activeAuthor.authorId)}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors ${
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

      {/* Numbered Popular Works List */}
      <section>
        <h2 className="mb-3 text-xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
          작가의 주요 소장 도서 (대출 횟수순)
        </h2>
        {authorBooks.length === 0 ? (
          <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-8 text-center text-sm text-[#64748B] dark:border-white/5 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
            연결된 소장 도서가 없습니다.
          </div>
        ) : (
          <div className="divide-y divide-[#DDE4EC] rounded-lg border border-[#DDE4EC] bg-white shadow-xs dark:divide-white/5 dark:border-transparent dark:bg-[#181818]">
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
                    className="rounded-full p-2 text-[#64748B] hover:bg-[#D5E7F5] hover:text-[#006EB5] dark:text-[#A7A7A7] dark:hover:bg-white/10 dark:hover:text-[#C9F56A]"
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
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5]"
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
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                <span>다음</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* Related Communities (Demo) */}
      {relatedCommunities.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
            관련 독서 커뮤니티 (시연)
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {relatedCommunities.map((com) => (
              <CommunityCard
                key={com.communityId}
                community={com}
                authors={authors}
                postCount={
                  posts.filter((p) => p.communityId === com.communityId).length
                }
                isJoined={currentUser?.joinedCommunityIds.includes(com.communityId)}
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
