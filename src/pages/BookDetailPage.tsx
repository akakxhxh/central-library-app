import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookmarkPlus,
  BookOpenCheck,
  Check,
  ExternalLink,
  Heart,
  Loader2,
  Share2,
} from 'lucide-react';
import { KDC_COLOR_MAP } from '../data/mockData';
import {
  BookCoverInfo,
  fetchBookDetailApi,
  getBookCoverSourceLabel,
  getCachedBookCoverSync,
  getFriendlyApiErrorMessage,
  getKstTodayDateString,
  normalizeCoverIsbn13,
} from '../services/libraryService';
import { AppRoute, Author, Book, MemberProfile, ReadingSource } from '../types/library';
import { BookCard } from '../components/cards/BookCard';
import { RelatedAuthorCard } from '../components/cards/RelatedAuthorCard';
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
    isbn13: string;
    readingDate: string;
    readingSource: ReadingSource;
  }) => Promise<void>;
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

  const kstToday = getKstTodayDateString();
  const [showLogForm, setShowLogForm] = useState(false);
  const [readDate, setReadDate] = useState<string>(kstToday);
  const [readingSource, setReadingSource] = useState<ReadingSource>('personal');
  const [submittingLog, setSubmittingLog] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);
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

  type BookAuthorItem = Author & {
    displayRole?: string;
    canonicalName?: string;
  };

  const bookAuthors: BookAuthorItem[] = (() => {
    if (book.authorDetails && book.authorDetails.length > 0) {
      const result: BookAuthorItem[] = [];
      const seenVerifiedCanonical = new Set<number>();

      for (const ad of book.authorDetails) {
        const canonicalId = ad.canonicalAuthorId ?? ad.authorId;
        if (ad.identityStatus === 'verified') {
          if (seenVerifiedCanonical.has(canonicalId)) continue;
          seenVerifiedCanonical.add(canonicalId);
        }
        result.push({
          authorId: ad.authorId,
          canonicalAuthorId: canonicalId,
          name: ad.name,
          canonicalName: ad.canonicalName,
          authorityId: ad.authorityId,
          identityStatus: ad.identityStatus,
          displayRole: ad.role,
          hasVerifiedImage: false,
          representativeColor: '',
          primaryKdc: book.kdcCode,
          isRealData: true,
        });
      }
      return result;
    }

    return authors.filter((a) => book.authorIds.includes(a.authorId));
  })();

  const kdcColor = (book.kdcCode && KDC_COLOR_MAP[book.kdcCode]) || '#D5E7F5';

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireLogin();
      return;
    }
    if (!readDate) {
      setLogError('독서 일자를 선택해 주세요.');
      return;
    }
    setSubmittingLog(true);
    setLogError(null);
    try {
      await onCreateReadingLog({
        isbn13: book.isbn,
        readingDate: readDate,
        readingSource,
      });
      setShowLogForm(false);
      setLogSavedToast(true);
      setTimeout(() => setLogSavedToast(false), 3000);
    } catch (err) {
      setLogError(getFriendlyApiErrorMessage(err));
    } finally {
      setSubmittingLog(false);
    }
  };

  const isWishlisted = currentUser?.wishlistBookIds.includes(book.bookId) ?? false;

  return (
    <div className="space-y-10 pb-12">
      <button
        type="button"
        onClick={() => onNavigate({ name: 'explore', tab: 'all' })}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>도서 목록으로 돌아가기</span>
      </button>

      {/* Hero Detail Split */}
      <div className="flex flex-col md:flex-row gap-8 items-start rounded-sm border border-[#DDE4EC] bg-white p-6 sm:p-8 dark:border-white/10 dark:bg-[#1C1C1C]">
        <div className="w-44 sm:w-52 shrink-0 space-y-2.5">
          <div className="rounded-[2px] border border-[#DDE4EC]/70 dark:border-white/10">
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
                className="inline-flex w-fit items-center gap-1 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-2.5 py-1 text-[11px] font-semibold text-[#006EB5] transition-colors hover:bg-[#EAF2F8] hover:text-[#183B60] dark:border-white/15 dark:bg-[#252525] dark:text-[#7CC4FA] dark:hover:bg-[#323232]"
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
              className="inline-block h-2.5 w-2.5 rounded-[2px] border border-black/15"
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
          <div className="flex flex-wrap items-center gap-2">
            {bookAuthors.length === 0 ? (
              <span className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                등록된 작가 정보 없음
              </span>
            ) : (
              bookAuthors.map((author, idx) => {
                const roleLabel = author.displayRole;
                const targetAuthorId = author.canonicalAuthorId ?? author.authorId;
                return (
                  <button
                    key={`${author.authorId}-${idx}`}
                    type="button"
                    onClick={() =>
                      onNavigate({ name: 'author', authorId: targetAuthorId })
                    }
                    className="flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] py-1 pl-1.5 pr-3 text-xs font-semibold text-[#183B60] transition-colors hover:border-[#006EB5] hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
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
            <p className="max-w-2xl text-sm leading-relaxed text-[#334155] dark:text-[#D4D4D4]">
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
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onQuickAddLibrary(book)}
              className="inline-flex items-center gap-2 rounded-sm bg-[#006EB5] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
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
                setLogError(null);
                setShowLogForm((prev) => !prev);
              }}
              className="inline-flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-2.5 text-sm font-semibold text-[#183B60] transition-colors hover:bg-[#EAF2F8] dark:border-white/20 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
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
              className={`inline-flex items-center gap-2 rounded-sm px-4 py-2.5 text-sm font-semibold transition-colors ${
                isWishlisted
                  ? 'border border-[#C62828]/40 bg-[#C62828]/10 text-[#C62828] dark:border-[#C9F56A] dark:bg-[#C9F56A]/15 dark:text-[#C9F56A]'
                  : 'border border-[#DDE4EC] bg-[#F5F7FA] text-[#334155] hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#252525] dark:text-[#D4D4D4] dark:hover:text-[#F5F5F5]'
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
              className="inline-flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-2.5 text-sm font-medium text-[#64748B] hover:text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#252525] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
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
          onSubmit={(e) => void handleSubmitLog(e)}
          className="rounded-sm bg-white p-6 border border-[#DDE4EC] space-y-4 dark:bg-[#1E1E1E] dark:border-white/10"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                『{book.title}』 독서 기록 남기기
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                같은 도서는 하루에 한 건의 독서 기록만 등록할 수 있으며, 오늘({kstToday}) 이후 날짜는 선택할 수 없습니다.
              </p>
            </div>
            <button
              type="button"
              disabled={submittingLog}
              onClick={() => setShowLogForm(false)}
              className="text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
            >
              닫기
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                독서 일자
              </label>
              <input
                type="date"
                required
                min="1900-01-01"
                max={kstToday}
                disabled={submittingLog}
                value={readDate}
                onChange={(e) => {
                  setReadDate(e.target.value);
                  if (logError) setLogError(null);
                }}
                className="w-full rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-sm font-mono-num text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                열독 경로
              </label>
              <select
                disabled={submittingLog}
                value={readingSource}
                onChange={(e) => {
                  setReadingSource(e.target.value as ReadingSource);
                  if (logError) setLogError(null);
                }}
                className="w-full rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-sm text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                <option value="personal">개인 소장·직접 읽음</option>
                <option value="borrowed">도서관 대출</option>
                <option value="onsite">관내 열람</option>
              </select>
            </div>
          </div>

          {logError && (
            <div className="flex items-start gap-2 rounded-sm border border-[#C62828]/30 bg-[#C62828]/10 px-3 py-2 text-xs font-medium text-[#C62828] dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{logError}</span>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={submittingLog}
              onClick={() => setShowLogForm(false)}
              className="rounded-sm border border-[#DDE4EC] px-4 py-2 text-xs font-medium text-[#64748B] hover:text-[#183B60] dark:border-white/15 dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submittingLog}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#006EB5] px-5 py-2 text-xs font-bold text-white hover:bg-[#183B60] disabled:opacity-50 dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
            >
              {submittingLog && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>기록 저장</span>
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
            {bookAuthors.map((author, idx) => (
              <RelatedAuthorCard
                key={`${author.authorId}-${idx}`}
                author={author}
                roleLabel={author.displayRole}
                canonicalName={author.canonicalName}
                onSelect={(id) => onNavigate({ name: 'author', authorId: id })}
              />
            ))}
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
