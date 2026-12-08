import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  BookOpenCheck,
  Check,
  ExternalLink,
  Heart,
  Share2,
} from 'lucide-react';
import { KDC_COLOR_MAP } from '../data/mockData';
import {
  BookCoverInfo,
  fetchBookDetailApi,
  getBookCoverSourceLabel,
  getCachedBookCoverSync,
  getFriendlyApiErrorMessage,
  normalizeCoverIsbn13,
} from '../services/libraryService';
import { AppRoute, Author, Book, MemberProfile, ReadingLog } from '../types/library';
import { BookCard } from '../components/cards/BookCard';
import {
  CatalogErrorState,
  DetailPageSkeleton,
} from '../components/common/CatalogFeedback';
import { AuthorAvatar } from '../components/media/AuthorAvatar';
import { BookCover } from '../components/media/BookCover';

interface BookDetailPageProps {
  isbn?: string;
  book?: Book;
  books: Book[];
  authors: Author[];
  currentUser: MemberProfile | null;
  onNavigate: (route: AppRoute) => void;
  onQuickAddLibrary: (book: Book) => void;
  onToggleWishlist: (bookId: number) => void;
  onCreateReadingLog: (payload: {
    bookId: number;
    readDate: string;
    status: ReadingLog['status'];
    rating: number;
    note: string;
  }) => void;
  onRequireLogin: () => void;
  onBookLoaded?: (book: Book) => void;
}

export const BookDetailPage: React.FC<BookDetailPageProps> = ({
  isbn,
  book: fallbackBook,
  books,
  authors,
  currentUser,
  onNavigate,
  onQuickAddLibrary,
  onToggleWishlist,
  onCreateReadingLog,
  onRequireLogin,
  onBookLoaded,
}) => {
  const [loadedBook, setLoadedBook] = useState<Book | null>(
    isbn ? null : fallbackBook ?? null
  );
  const [relatedBooks, setRelatedBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(isbn));
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [showLogForm, setShowLogForm] = useState(false);
  const [readDate, setReadDate] = useState('2026-11-30');
  const [status, setStatus] = useState<ReadingLog['status']>('완독');
  const [rating, setRating] = useState(5);
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  const [logSavedToast, setLogSavedToast] = useState(false);
  const onBookLoadedRef = useRef(onBookLoaded);
  onBookLoadedRef.current = onBookLoaded;

  const targetIsbn = normalizeCoverIsbn13(isbn ?? fallbackBook?.isbn);
  const [coverInfo, setCoverInfo] = useState<BookCoverInfo | null>(() => {
    const cached = getCachedBookCoverSync(targetIsbn);
    return cached?.source === 'fallback' ? cached : null;
  });

  useEffect(() => {
    const cached = getCachedBookCoverSync(targetIsbn);
    setCoverInfo(cached?.source === 'fallback' ? cached : null);
  }, [targetIsbn]);

  useEffect(() => {
    if (isbn) return;
    setLoadedBook(fallbackBook ?? null);
    setLoading(false);
    setError(null);
    if (fallbackBook) {
      const localRelated = books
        .filter(
          (b) =>
            b.bookId !== fallbackBook.bookId &&
            (b.kdcCode === fallbackBook.kdcCode ||
              b.authorIds.some((id) => fallbackBook.authorIds.includes(id)))
        )
        .slice(0, 6);
      setRelatedBooks(localRelated);
    } else {
      setRelatedBooks([]);
    }
  }, [isbn, fallbackBook, books]);

  useEffect(() => {
    if (!isbn) return;

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchBookDetailApi(isbn, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setLoadedBook(res.book);
        setRelatedBooks(res.relatedBooks);
        setLoading(false);
        onBookLoadedRef.current?.(res.book);
      })
      .catch((err) => {
        if (
          controller.signal.aborted ||
          (err as { name?: string })?.name === 'AbortError'
        ) {
          return;
        }
        setError(getFriendlyApiErrorMessage(err));
        setLoadedBook(null);
        setRelatedBooks([]);
        setLoading(false);
      });

    return () => controller.abort();
  }, [isbn, reloadNonce]);

  if (loading) {
    return <DetailPageSkeleton />;
  }

  if (error || !loadedBook) {
    return (
      <div className="space-y-6 pb-12">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'explore', tab: 'all' })}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>도서 목록으로 돌아가기</span>
        </button>
        <CatalogErrorState
          message={error || '요청하신 도서 정보를 찾을 수 없습니다.'}
          onRetry={isbn ? () => setReloadNonce((n) => n + 1) : undefined}
        />
      </div>
    );
  }

  const book = loadedBook;

  const bookAuthors: Author[] =
    book.authorDetails && book.authorDetails.length > 0
      ? book.authorDetails.map((ad) => ({
          authorId: ad.authorId,
          name: ad.name,
          hasVerifiedImage: false,
          representativeColor: '',
          primaryKdc: book.kdcCode,
          isRealData: true,
        }))
      : authors.filter((a) => book.authorIds.includes(a.authorId));

  const kdcColor = (book.kdcCode && KDC_COLOR_MAP[book.kdcCode]) || '#D5E7F5';

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmitLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireLogin();
      return;
    }
    onCreateReadingLog({
      bookId: book.bookId,
      readDate,
      status,
      rating,
      note: note.trim() || `${book.title} 독서 기록`,
    });
    setNote('');
    setShowLogForm(false);
    setLogSavedToast(true);
    setTimeout(() => setLogSavedToast(false), 2500);
  };

  const isWishlisted = currentUser?.wishlistBookIds.includes(book.bookId) ?? false;

  return (
    <div className="space-y-10 pb-12">
      <button
        type="button"
        onClick={() => onNavigate({ name: 'home' })}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>목록으로 돌아가기</span>
      </button>

      {/* Hero Detail Split */}
      <div className="flex flex-col md:flex-row gap-8 items-start rounded-xl border border-[#DDE4EC] bg-white p-6 sm:p-8 shadow-xs dark:border-white/5 dark:bg-[#1C1C1C]">
        <div className="w-44 sm:w-52 shrink-0 space-y-2.5">
          <div className="shadow-lg rounded-[6px]">
            <BookCover
              book={book}
              priority
              onCoverResolved={(info) => setCoverInfo(info)}
            />
          </div>
          <div className="flex flex-col gap-1.5 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
            <p className="font-medium">
              표지 출처:{' '}
              <span className="text-[#183B60] dark:text-[#F5F5F5]">
                {coverInfo
                  ? getBookCoverSourceLabel(coverInfo.source)
                  : '확인 중'}
              </span>
            </p>
            {coverInfo?.sourceUrl && coverInfo.source !== 'fallback' && (
              <a
                href={coverInfo.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-fit items-center gap-1 rounded-md border border-[#DDE4EC] bg-[#F5F7FA] px-2.5 py-1 text-[11px] font-semibold text-[#006EB5] transition-colors hover:bg-[#EAF2F8] hover:text-[#183B60] dark:border-white/15 dark:bg-[#252525] dark:text-[#C9F56A] dark:hover:bg-[#323232]"
              >
                <span>
                  {coverInfo.source === 'yes24'
                    ? 'YES24 도서 페이지'
                    : 'Google Books 도서 페이지'}
                </span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            )}
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-[#A7A7A7]">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
              style={{ backgroundColor: kdcColor }}
            />
            <span className="font-semibold text-[#183B60] dark:text-[#F5F5F5]">
              {book.kdcCode ? `KDC ${book.kdcCode} · ${book.kdcName}` : 'KDC 미분류'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{book.publisher || '출판사 정보 없음'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              {book.publishYear !== null && book.publishYear !== undefined
                ? `${book.publishYear}년 출판`
                : '출판연도 정보 없음'}
            </span>
          </div>

          <div>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5] leading-tight">
              {book.title}
            </h1>
            {book.subtitle && (
              <p className="mt-1.5 text-base text-[#64748B] dark:text-[#A7A7A7]">
                {book.subtitle}
              </p>
            )}
          </div>

          {/* All Authors linked to the book */}
          <div className="flex flex-wrap items-center gap-2.5">
            {bookAuthors.length === 0 ? (
              <span className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                등록된 작가 정보 없음
              </span>
            ) : (
              bookAuthors.map((author, idx) => {
                const roleLabel = book.authorDetails?.[idx]?.role;
                return (
                  <button
                    key={`${author.authorId}-${idx}`}
                    type="button"
                    onClick={() =>
                      onNavigate({ name: 'author', authorId: author.authorId })
                    }
                    className="flex items-center gap-2 rounded-full border border-[#DDE4EC] bg-[#EAF2F8] py-1 pl-1 pr-3 text-xs font-semibold text-[#183B60] transition-colors hover:bg-[#D5E7F5] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
                  >
                    <div className="h-6 w-6">
                      <AuthorAvatar author={author} textClass="text-[11px]" />
                    </div>
                    <span>{author.name}</span>
                    {roleLabel && roleLabel !== '지은이' && (
                      <span className="text-[10px] font-normal text-[#64748B] dark:text-[#A7A7A7]">
                        ({roleLabel})
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {book.description && (
            <p className="max-w-2xl text-sm leading-relaxed text-[#212529] dark:text-[#D4D4D4]">
              {book.description}
            </p>
          )}

          {/* Real Database Metadata strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-[#DDE4EC] pt-4 text-xs dark:border-white/10">
            <div>
              <p className="text-[#64748B] dark:text-[#A7A7A7]">ISBN13</p>
              <p className="mt-0.5 font-mono-num font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                {book.isbn}
              </p>
            </div>
            <div>
              <p className="text-[#64748B] dark:text-[#A7A7A7]">KDC 세부분류</p>
              <p className="mt-0.5 font-mono-num font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                {book.kdcDetail || '정보 없음'}
              </p>
            </div>
            <div>
              <p className="text-[#64748B] dark:text-[#A7A7A7]">소장 권수</p>
              <p className="mt-0.5 font-mono-num font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                {book.copyCount !== null && book.copyCount !== undefined
                  ? `${book.copyCount.toLocaleString()}권`
                  : book.pages
                    ? `${book.pages}쪽`
                    : '정보 없음'}
              </p>
            </div>
            <div>
              <p className="text-[#64748B] dark:text-[#A7A7A7]">
                대출 횟수 (원본 장서 기준)
              </p>
              <p className="mt-0.5 font-mono-num font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                {book.loanCount.toLocaleString()}회
              </p>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onQuickAddLibrary(book)}
              className="inline-flex items-center gap-2 rounded-full bg-[#006EB5] px-6 py-2.5 text-sm font-bold text-white transition-transform hover:scale-[1.02] hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
            >
              <BookmarkPlus className="h-4 w-4" />
              <span>라이브러리에 추가</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onRequireLogin();
                  return;
                }
                setShowLogForm((prev) => !prev);
              }}
              className="inline-flex items-center gap-2 rounded-full border border-[#DDE4EC] bg-[#F5F7FA] px-5 py-2.5 text-sm font-semibold text-[#183B60] transition-colors hover:bg-[#EAF2F8] dark:border-white/25 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
            >
              <BookOpenCheck className="h-4 w-4" />
              <span>독서 기록 등록</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onRequireLogin();
                  return;
                }
                onToggleWishlist(book.bookId);
              }}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition-colors ${
                isWishlisted
                  ? 'border border-[#C62828]/40 bg-[#C62828]/10 text-[#C62828] dark:border-[#C9F56A] dark:bg-[#C9F56A]/15 dark:text-[#C9F56A]'
                  : 'border border-[#DDE4EC] bg-[#F5F7FA] text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#D4D4D4] dark:hover:text-[#F5F5F5]'
              }`}
            >
              <Heart
                className={`h-4 w-4 ${
                  isWishlisted ? 'fill-[#C62828] dark:fill-[#C9F56A]' : ''
                }`}
              />
              <span>{isWishlisted ? '관심 도서' : '관심 도서 담기'}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-2 rounded-full border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-2.5 text-sm font-medium text-[#64748B] hover:text-[#183B60] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
            >
              {copied ? (
                <Check className="h-4 w-4 text-[#287A50] dark:text-[#C9F56A]" />
              ) : (
                <Share2 className="h-4 w-4" />
              )}
              <span>{copied ? '링크 복사됨' : '공유'}</span>
            </button>
          </div>

          {logSavedToast && (
            <p className="text-xs font-semibold text-[#287A50] dark:text-[#C9F56A]">
              독서 기록이 저장되었습니다. ‘독서 기록’ 메뉴에서 확인할 수 있습니다.
            </p>
          )}
        </div>
      </div>

      {/* Inline Reading Log Registration Form */}
      {showLogForm && (
        <form
          onSubmit={handleSubmitLog}
          className="rounded-lg bg-white p-6 border border-[#DDE4EC] space-y-4 shadow-xs dark:bg-[#1E1E1E] dark:border-white/10"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
              『{book.title}』 독서 기록 남기기
            </h2>
            <button
              type="button"
              onClick={() => setShowLogForm(false)}
              className="text-xs text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
            >
              닫기
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                독서 일자
              </label>
              <input
                type="date"
                value={readDate}
                onChange={(e) => setReadDate(e.target.value)}
                className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-sm text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                독서 상태
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ReadingLog['status'])}
                className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-sm text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                <option value="완독">완독</option>
                <option value="읽는 중">읽는 중</option>
                <option value="발췌 독서">발췌 독서</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                별점
              </label>
              <select
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-sm text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n}점
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
              감상 메모
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="인상 깊었던 문장이나 생각을 기록하세요."
              className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-full bg-[#006EB5] px-6 py-2 text-sm font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
            >
              기록 저장
            </button>
          </div>
        </form>
      )}

      {/* Related Authors */}
      {bookAuthors.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
            관련 작가
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {bookAuthors.map((author, idx) => {
              const roleLabel = book.authorDetails?.[idx]?.role;
              return (
                <button
                  key={`${author.authorId}-${idx}`}
                  type="button"
                  onClick={() =>
                    onNavigate({ name: 'author', authorId: author.authorId })
                  }
                  className="flex items-center gap-4 rounded-lg border border-[#DDE4EC] bg-white p-4 text-left transition-colors hover:border-[#006EB5]/40 hover:bg-[#EAF2F8] shadow-xs dark:border-transparent dark:bg-[#1B1B1B] dark:hover:bg-[#252525]"
                >
                  <div className="h-16 w-16 shrink-0">
                    <AuthorAvatar author={author} textClass="text-2xl" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      {author.name}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B] dark:text-[#A7A7A7] line-clamp-2">
                      {author.bio ||
                        (roleLabel
                          ? `${roleLabel} · 작가 상세 페이지에서 연결 도서 보기`
                          : '작가 상세 페이지에서 연결 도서 보기')}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Related Books in same KDC */}
      {relatedBooks.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
            같은 분야 인기 도서
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {relatedBooks.map((item) => (
              <BookCard
                key={item.isbn}
                book={item}
                onSelect={(id, relatedIsbn) =>
                  onNavigate({ name: 'book', bookId: id, isbn: relatedIsbn })
                }
                onQuickAddLibrary={onQuickAddLibrary}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
