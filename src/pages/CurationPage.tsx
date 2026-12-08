import React, { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, Sparkles } from 'lucide-react';
import { KDC_CATEGORIES, MOCK_CURATIONS } from '../data/mockData';
import {
  fetchAuthorsApi,
  fetchPopularBooksApi,
  getFriendlyApiErrorMessage,
} from '../services/libraryService';
import {
  AppRoute,
  Author,
  Book,
  CurationTab,
  KdcCode,
  MemberProfile,
} from '../types/library';
import { AuthorCard } from '../components/cards/AuthorCard';
import { BookCard } from '../components/cards/BookCard';
import {
  AuthorGridSkeleton,
  BookGridSkeleton,
  CatalogErrorState,
} from '../components/common/CatalogFeedback';

interface CurationPageProps {
  initialTab?: CurationTab;
  initialCurationId?: number;
  currentUser: MemberProfile | null;
  books: Book[];
  authors: Author[];
  onNavigate: (route: AppRoute) => void;
  onQuickAddLibrary: (book: Book) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

export const CurationPage: React.FC<CurationPageProps> = ({
  initialTab = 'librarian',
  initialCurationId,
  currentUser,
  books,
  onNavigate,
  onQuickAddLibrary,
  onOpenAuth,
}) => {
  const [activeTab, setActiveTab] = useState<CurationTab>(initialTab);
  const [selectedCurationId, setSelectedCurationId] = useState<number | undefined>(
    initialCurationId
  );
  const [selectedAge, setSelectedAge] = useState<'전체' | '어린이' | '청소년' | '성인' | '전연령'>('전체');
  const [selectedKdc, setSelectedKdc] = useState<KdcCode>('800');

  const [realKdcBooks, setRealKdcBooks] = useState<Book[]>([]);
  const [loadingKdc, setLoadingKdc] = useState(false);
  const [kdcError, setKdcError] = useState<string | null>(null);

  const [realAuthors, setRealAuthors] = useState<Author[]>([]);
  const [loadingAuthors, setLoadingAuthors] = useState(false);
  const [authorsError, setAuthorsError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setSelectedCurationId(initialCurationId);
  }, [initialCurationId]);

  useEffect(() => {
    if (activeTab !== 'kdc') return;
    const controller = new AbortController();
    setLoadingKdc(true);
    setKdcError(null);
    fetchPopularBooksApi(selectedKdc, 24, controller.signal)
      .then((items) => setRealKdcBooks(items))
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setKdcError(getFriendlyApiErrorMessage(err));
        setRealKdcBooks([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingKdc(false);
      });
    return () => controller.abort();
  }, [activeTab, selectedKdc, reloadNonce]);

  useEffect(() => {
    if (activeTab !== 'authors') return;
    const controller = new AbortController();
    setLoadingAuthors(true);
    setAuthorsError(null);
    fetchAuthorsApi({ sort: 'loans', page: 1, limit: 24 }, controller.signal)
      .then((res) => setRealAuthors(res.items))
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setAuthorsError(getFriendlyApiErrorMessage(err));
        setRealAuthors([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingAuthors(false);
      });
    return () => controller.abort();
  }, [activeTab, reloadNonce]);

  const tabs: { id: CurationTab; label: string }[] = [
    { id: 'librarian', label: '사서 추천도서' },
    { id: 'monthly', label: '이달의 추천도서' },
    { id: 'age', label: '연령별 추천도서' },
    { id: 'kdc', label: '분야별 추천도서' },
    { id: 'themes', label: '테마별 북큐레이션 (12선)' },
    { id: 'authors', label: '인기 작가' },
    { id: 'personalized', label: '개인 맞춤형 추천' },
    { id: 'favorite-authors', label: '선호 작가의 작품' },
  ];

  const activeCuration = selectedCurationId
    ? MOCK_CURATIONS.find((c) => c.curationId === selectedCurationId)
    : undefined;

  const librarianBooks = books.filter((b) => b.librarianPick);
  const monthlyBooks = [...books]
    .sort(
      (a, b) =>
        (b.publishYear ?? 0) * 100 +
        b.readingLogCount -
        ((a.publishYear ?? 0) * 100 + a.readingLogCount)
    )
    .slice(0, 12);
  const ageBooks =
    selectedAge === '전체'
      ? books
      : books.filter((b) => b.targetAge === selectedAge || b.targetAge === '전연령');

  const personalizedBooks = currentUser
    ? [...books]
        .sort((a, b) => {
          const aScore =
            (a.authorIds.some((id) => currentUser.favoriteAuthorIds.includes(id)) ? 1000 : 0) +
            a.readingLogCount;
          const bScore =
            (b.authorIds.some((id) => currentUser.favoriteAuthorIds.includes(id)) ? 1000 : 0) +
            b.readingLogCount;
          return bScore - aScore;
        })
        .slice(0, 12)
    : [];

  const favoriteAuthorBooks = currentUser
    ? books.filter((b) =>
        b.authorIds.some((id) => currentUser.favoriteAuthorIds.includes(id))
      )
    : [];

  return (
    <div className="space-y-8 pb-12">
      <div className="space-y-4">
        <div>
          <p className="text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
            CURATION & RECOMMENDATIONS
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
            추천도서 및 사서 북큐레이션
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
            중앙도서관 KDC 분야별·작가별 인기 도서와 사서가 기획한 주제별 큐레이션을 만나보세요.
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setSelectedCurationId(undefined);
              }}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                  : 'border border-[#DDE4EC] bg-[#EAF2F8] text-[#183B60] hover:bg-[#D5E7F5] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Curation Detail View */}
      {activeCuration ? (
        <section className="space-y-6">
          <button
            type="button"
            onClick={() => setSelectedCurationId(undefined)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#006EB5] hover:underline dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>테마별 북큐레이션 12선 목록으로</span>
          </button>

          <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-6 sm:p-8 space-y-4 dark:border-white/10 dark:bg-[#1C1C1C]">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className="inline-block h-3 w-8 rounded-full"
                style={{ backgroundColor: activeCuration.accentColor }}
              />
              <span className="font-bold text-[#006EB5] dark:text-[#C9F56A]">
                {activeCuration.themeTag}
              </span>
              <span className="text-[#64748B] dark:text-[#A7A7A7]">·</span>
              <span className="text-[#64748B] dark:text-[#A7A7A7]">
                대상: {activeCuration.targetAudience}
              </span>
              <span className="text-[#64748B] dark:text-[#A7A7A7]">·</span>
              <span className="text-[#64748B] dark:text-[#A7A7A7]">
                {activeCuration.monthLabel}
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              {activeCuration.title}
            </h2>
            <p className="text-sm text-[#212529] dark:text-[#D4D4D4] leading-relaxed max-w-3xl">
              {activeCuration.summary}
            </p>
            <div className="rounded-lg border border-[#DDE4EC] bg-white p-4 text-xs text-[#212529] leading-relaxed dark:border-white/5 dark:bg-[#252525] dark:text-[#E5E5E5]">
              <p className="font-bold text-[#006EB5] dark:text-[#C9F56A] mb-1">
                사서 추천의 글
              </p>
              <p>{activeCuration.librarianReason}</p>
            </div>
          </div>

          <div>
            <h3 className="mb-4 text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              이 큐레이션에 담긴 도서 ({activeCuration.bookIds.length}권)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
              {activeCuration.bookIds
                .map((id) => books.find((b) => b.bookId === id))
                .filter((b): b is Book => Boolean(b))
                .map((book) => (
                  <BookCard
                    key={book.bookId}
                    book={book}
                    onSelect={(id) => onNavigate({ name: 'book', bookId: id })}
                    onQuickAddLibrary={onQuickAddLibrary}
                  />
                ))}
            </div>
          </div>
        </section>
      ) : (
        <>
          {activeTab === 'librarian' && (
            <section className="space-y-4">
              <div className="rounded-xl border border-[#DDE4EC] bg-[#EAF2F8] p-4 text-xs font-medium text-[#183B60] dark:border-white/5 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
                중앙도서관 사서가 계절, 사회적 화두, 문학적 완성도를 기준으로 엄선한 추천도서 목록입니다. (시연용 큐레이션)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                {librarianBooks.map((book) => (
                  <BookCard
                    key={book.bookId}
                    book={book}
                    onSelect={(id) => onNavigate({ name: 'book', bookId: id })}
                    onQuickAddLibrary={onQuickAddLibrary}
                  />
                ))}
              </div>
            </section>
          )}

          {activeTab === 'monthly' && (
            <section className="space-y-4">
              <div className="rounded-xl border border-[#DDE4EC] bg-[#EAF2F8] p-4 text-xs font-medium text-[#183B60] dark:border-white/5 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
                2026년 12월 한 해를 정리하며 독서 기록이 축적된 이달의 추천도서입니다. (시연용 큐레이션)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                {monthlyBooks.map((book) => (
                  <BookCard
                    key={book.bookId}
                    book={book}
                    onSelect={(id) => onNavigate({ name: 'book', bookId: id })}
                    onQuickAddLibrary={onQuickAddLibrary}
                  />
                ))}
              </div>
            </section>
          )}

          {activeTab === 'age' && (
            <section className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                {(['전체', '어린이', '청소년', '성인', '전연령'] as const).map(
                  (age) => (
                    <button
                      key={age}
                      type="button"
                      onClick={() => setSelectedAge(age)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                        selectedAge === age
                          ? 'bg-[#006EB5] text-white dark:bg-[#F5F5F5] dark:text-[#080808]'
                          : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
                      }`}
                    >
                      {age}
                    </button>
                  )
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                {ageBooks.map((book) => (
                  <BookCard
                    key={book.bookId}
                    book={book}
                    onSelect={(id) => onNavigate({ name: 'book', bookId: id })}
                    onQuickAddLibrary={onQuickAddLibrary}
                  />
                ))}
              </div>
            </section>
          )}

          {activeTab === 'kdc' && (
            <section className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                {KDC_CATEGORIES.map((cat) => (
                  <button
                    key={cat.code}
                    type="button"
                    onClick={() => setSelectedKdc(cat.code)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                      selectedKdc === cat.code
                        ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                        : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
                    }`}
                  >
                    {cat.code} {cat.name}
                  </button>
                ))}
              </div>
              {loadingKdc ? (
                <BookGridSkeleton count={12} />
              ) : kdcError ? (
                <CatalogErrorState
                  message={kdcError}
                  onRetry={() => setReloadNonce((n) => n + 1)}
                />
              ) : realKdcBooks.length === 0 ? (
                <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-8 text-center text-sm text-[#64748B] dark:border-white/5 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
                  선택한 KDC 분류에 해당하는 도서가 없습니다.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                  {realKdcBooks.map((book) => (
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
              )}
            </section>
          )}

          {activeTab === 'themes' && (
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {MOCK_CURATIONS.map((cur) => (
                <button
                  key={cur.curationId}
                  type="button"
                  onClick={() => setSelectedCurationId(cur.curationId)}
                  className="group flex flex-col justify-between rounded-xl border border-[#DDE4EC] bg-white p-5 text-left transition-all hover:border-[#006EB5]/40 hover:bg-[#F5F7FA] hover:shadow-md dark:border-white/5 dark:bg-[#1A1A1A] dark:hover:bg-[#252525]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className="inline-block h-2.5 w-10 rounded-full"
                        style={{ backgroundColor: cur.accentColor }}
                      />
                      <span className="text-[11px] font-bold text-[#006EB5] dark:text-[#C9F56A]">
                        {cur.themeTag}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-[#183B60] group-hover:text-[#006EB5] transition-colors dark:text-[#F5F5F5] dark:group-hover:text-[#C9F56A]">
                      {cur.title}
                    </h3>
                    <p className="mt-2 text-xs text-[#64748B] dark:text-[#A7A7A7] leading-relaxed line-clamp-2">
                      {cur.summary}
                    </p>
                    <p className="mt-2.5 text-[11px] text-[#212529] line-clamp-2 rounded-lg bg-[#EAF2F8] p-2.5 dark:bg-[#222222] dark:text-[#D4D4D4]">
                      “{cur.librarianReason}”
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between text-xs text-[#64748B] dark:text-[#A7A7A7] pt-3 border-t border-[#DDE4EC] dark:border-white/5">
                    <span>
                      {cur.targetAudience} · {cur.monthLabel}
                    </span>
                    <span className="font-mono-num font-bold text-[#006EB5] dark:text-[#F5F5F5]">
                      {cur.bookIds.length}권 보기 →
                    </span>
                  </div>
                </button>
              ))}
            </section>
          )}

          {activeTab === 'authors' && (
            <section>
              {loadingAuthors ? (
                <AuthorGridSkeleton count={12} />
              ) : authorsError ? (
                <CatalogErrorState
                  message={authorsError}
                  onRetry={() => setReloadNonce((n) => n + 1)}
                />
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
                  {realAuthors.map((author) => (
                    <AuthorCard
                      key={author.authorId}
                      author={author}
                      onSelect={(id) =>
                        onNavigate({ name: 'author', authorId: id })
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {(activeTab === 'personalized' || activeTab === 'favorite-authors') &&
            (!currentUser ? (
              <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-10 text-center space-y-4 dark:border-white/10 dark:bg-[#1A1A1A]">
                <Sparkles className="h-9 w-9 text-[#006EB5] dark:text-[#C9F56A] mx-auto" />
                <h2 className="text-xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  로그인 후 나만의 맞춤형 추천을 받아보세요
                </h2>
                <p className="text-sm text-[#64748B] dark:text-[#A7A7A7] max-w-md mx-auto">
                  선호 작가와 독서 이력을 바탕으로 중앙도서관이 개인 맞춤형 도서를 추천해 드립니다.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="rounded-full bg-[#006EB5] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808]"
                >
                  로그인하기
                </button>
              </div>
            ) : activeTab === 'personalized' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                {personalizedBooks.map((book) => (
                  <BookCard
                    key={book.bookId}
                    book={book}
                    onSelect={(id) => onNavigate({ name: 'book', bookId: id })}
                    onQuickAddLibrary={onQuickAddLibrary}
                  />
                ))}
              </div>
            ) : favoriteAuthorBooks.length === 0 ? (
              <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-10 text-center space-y-3 dark:border-white/5 dark:bg-[#1A1A1A]">
                <BookOpen className="h-8 w-8 text-[#64748B] dark:text-[#A7A7A7] mx-auto" />
                <p className="text-sm text-[#64748B] dark:text-[#A7A7A7]">
                  아직 선호 작가를 등록하지 않으셨습니다. 작가 상세 페이지에서 선호 작가를 등록해 보세요.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('authors')}
                  className="rounded-full bg-[#006EB5] px-5 py-2 text-xs font-semibold text-white dark:bg-[#252525] dark:text-[#F5F5F5]"
                >
                  인기 작가 둘러보기
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                {favoriteAuthorBooks.map((book) => (
                  <BookCard
                    key={book.bookId}
                    book={book}
                    onSelect={(id) => onNavigate({ name: 'book', bookId: id })}
                    onQuickAddLibrary={onQuickAddLibrary}
                  />
                ))}
              </div>
            ))}
        </>
      )}
    </div>
  );
};
