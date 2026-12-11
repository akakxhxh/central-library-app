import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  BookPlus,
  CalendarDays,
  ChevronRight,
  Clock,
  Compass,
  Heart,
  HelpCircle,
  Info,
  Laptop,
  Library,
  Megaphone,
  MessageSquareText,
  Pin,
  Search,
  Sparkles,
  Tablet,
  Users,
} from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import {
  KDC_CATEGORIES,
  LIBRARY_ABOUT_INFO,
  MOCK_CALENDAR_EVENTS,
  MOCK_CURATIONS,
  MOCK_NOTICES,
  MOCK_PROGRAMS,
} from '../data/mockData';
import {
  fetchAuthorsApi,
  fetchCommunitiesApi,
  fetchKdcCategoriesApi,
  fetchPopularBooksApi,
  fetchPostsApi,
  fetchPublicLibrariesApi,
  fetchRecentPublishedBooksApi,
  getFriendlyApiErrorMessage,
} from '../services/libraryService';
import {
  AppRoute,
  Author,
  Book,
  Community,
  CommunityPost,
  KdcCategory,
  KdcCode,
  LibraryCollection,
  MemberProfile,
} from '../types/library';
import { AuthorCard } from '../components/cards/AuthorCard';
import { BookCard } from '../components/cards/BookCard';
import { CommunityCard } from '../components/cards/CommunityCard';
import { LibraryCard } from '../components/cards/LibraryCard';
import {
  AuthorGridSkeleton,
  BookGridSkeleton,
  CatalogErrorState,
} from '../components/common/CatalogFeedback';

interface HomePageProps {
  currentUser: MemberProfile | null;
  books: Book[];
  authors: Author[];
  libraries: LibraryCollection[];
  onNavigate: (route: AppRoute) => void;
  onQuickAddLibrary: (book: Book) => void;
}

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onShowAll?: () => void;
}

const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  actionLabel = '모두 표시',
  onShowAll,
}) => (
  <div className="mb-4 flex items-end justify-between gap-4">
    <div>
      <h2 className="text-xl sm:text-[22px] font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A7A7A7]">
          {subtitle}
        </p>
      )}
    </div>
    {onShowAll && (
      <button
        type="button"
        onClick={onShowAll}
        className="text-xs font-bold text-[#006EB5] transition-colors hover:text-[#183B60] hover:underline dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5] whitespace-nowrap shrink-0"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const HomePage: React.FC<HomePageProps> = ({
  currentUser,
  books,
  authors,
  libraries,
  onNavigate,
  onQuickAddLibrary,
}) => {
  const [selectedKdcFilter, setSelectedKdcFilter] = useState<KdcCode | 'all'>('all');
  const [curationKdc, setCurationKdc] = useState<KdcCode>('800');
  const [kdcCategories, setKdcCategories] = useState<KdcCategory[]>(KDC_CATEGORIES);

  const [popularBooks, setPopularBooks] = useState<Book[]>([]);
  const [recentBooks, setRecentBooks] = useState<Book[]>([]);
  const [kdcRecommendedBooks, setKdcRecommendedBooks] = useState<Book[]>([]);
  const [popularAuthors, setPopularAuthors] = useState<Author[]>([]);
  const [publicLibraries, setPublicLibraries] = useState<LibraryCollection[]>([]);
  const [popularCommunities, setPopularCommunities] = useState<Community[]>([]);
  const [popularPosts, setPopularPosts] = useState<CommunityPost[]>([]);

  const [loadingBooks, setLoadingBooks] = useState(true);
  const [loadingCuration, setLoadingCuration] = useState(true);
  const [loadingAuthors, setLoadingAuthors] = useState(true);
  const [loadingPublicLibraries, setLoadingPublicLibraries] = useState(true);
  const [loadingCommunityPreview, setLoadingCommunityPreview] = useState(true);

  const [booksError, setBooksError] = useState<string | null>(null);
  const [curationError, setCurationError] = useState<string | null>(null);
  const [authorsError, setAuthorsError] = useState<string | null>(null);
  const [publicLibrariesError, setPublicLibrariesError] = useState<string | null>(null);
  const [communityPreviewError, setCommunityPreviewError] = useState<string | null>(null);

  const [booksReloadKey, setBooksReloadKey] = useState(0);
  const [curationReloadKey, setCurationReloadKey] = useState(0);
  const [authorsReloadKey, setAuthorsReloadKey] = useState(0);
  const [publicLibrariesReloadKey, setPublicLibrariesReloadKey] = useState(0);
  const [communityReloadKey, setCommunityReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchKdcCategoriesApi(controller.signal)
      .then((cats) => {
        if (cats.length > 0) setKdcCategories(cats);
      })
      .catch(() => {
        // Keep base KDC labels for filter bar if aggregate fails
      });
    return () => controller.abort();
  }, []);

  const loadPopularAndRecent = useCallback(
    async (signal: AbortSignal) => {
      setLoadingBooks(true);
      setBooksError(null);
      try {
        const [pop, rec] = await Promise.all([
          fetchPopularBooksApi(selectedKdcFilter, 6, signal),
          fetchRecentPublishedBooksApi(selectedKdcFilter, 6, signal),
        ]);
        setPopularBooks(pop);
        setRecentBooks(rec);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setBooksError(getFriendlyApiErrorMessage(err));
        setPopularBooks([]);
        setRecentBooks([]);
      } finally {
        if (!signal.aborted) setLoadingBooks(false);
      }
    },
    [selectedKdcFilter]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadPopularAndRecent(controller.signal);
    return () => controller.abort();
  }, [loadPopularAndRecent, booksReloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingCuration(true);
    setCurationError(null);
    fetchPopularBooksApi(curationKdc, 6, controller.signal)
      .then((items) => setKdcRecommendedBooks(items))
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setCurationError(getFriendlyApiErrorMessage(err));
        setKdcRecommendedBooks([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingCuration(false);
      });
    return () => controller.abort();
  }, [curationKdc, curationReloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingAuthors(true);
    setAuthorsError(null);
    fetchAuthorsApi({ sort: 'loans', page: 1, limit: 6 }, controller.signal)
      .then((res) => setPopularAuthors(res.items))
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setAuthorsError(getFriendlyApiErrorMessage(err));
        setPopularAuthors([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingAuthors(false);
      });
    return () => controller.abort();
  }, [authorsReloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingPublicLibraries(true);
    setPublicLibrariesError(null);
    fetchPublicLibrariesApi({ sort: 'popular', page: 1, limit: 6 }, controller.signal)
      .then((res) => setPublicLibraries(res.items))
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setPublicLibrariesError(getFriendlyApiErrorMessage(err));
        setPublicLibraries([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingPublicLibraries(false);
      });
    return () => controller.abort();
  }, [publicLibrariesReloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingCommunityPreview(true);
    setCommunityPreviewError(null);
    Promise.all([
      fetchCommunitiesApi({ sort: 'popular', page: 1, limit: 6 }, controller.signal),
      fetchPostsApi({ sort: 'popular', page: 1, limit: 4 }, controller.signal),
    ])
      .then(([comRes, postRes]) => {
        if (controller.signal.aborted) return;
        setPopularCommunities(comRes.items);
        setPopularPosts(postRes.items);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setCommunityPreviewError(getFriendlyApiErrorMessage(err));
        setPopularCommunities([]);
        setPopularPosts([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingCommunityPreview(false);
      });
    return () => controller.abort();
  }, [currentUser?.memberId, communityReloadKey]);

  const pinnedNotices = MOCK_NOTICES.filter((n) => n.isPinned).slice(0, 3);
  const latestNotices = MOCK_NOTICES.filter((n) => !n.isPinned).slice(0, 2);
  const homeNotices = [...pinnedNotices, ...latestNotices].slice(0, 5);

  const featuredPrograms = MOCK_PROGRAMS.filter((p) => p.status === '접수 중').slice(0, 4);
  const featuredCurations = MOCK_CURATIONS.slice(0, 4);

  const myLibraries = currentUser
    ? libraries.filter((l) => l.ownerMemberId === currentUser.memberId)
    : [];

  const quickServices: {
    label: string;
    icon: React.ReactNode;
    route: AppRoute;
  }[] = [
    {
      label: '자료검색',
      icon: <Search className="h-5 w-5" />,
      route: { name: 'explore', tab: 'all' },
    },
    {
      label: '희망도서 신청',
      icon: <BookPlus className="h-5 w-5" />,
      route: { name: 'services', section: 'hope' },
    },
    {
      label: '프로그램 신청',
      icon: <CalendarDays className="h-5 w-5" />,
      route: { name: 'programs', category: 'all', view: 'list' },
    },
    {
      label: '대출·반납 안내',
      icon: <BookOpenCheck className="h-5 w-5" />,
      route: { name: 'services', section: 'loans' },
    },
    {
      label: '전자도서관',
      icon: <Tablet className="h-5 w-5" />,
      route: { name: 'services', section: 'elibrary' },
    },
    {
      label: '독서 커뮤니티',
      icon: <Users className="h-5 w-5" />,
      route: { name: 'communities', tab: 'feed' },
    },
    {
      label: '운영시간·휴관일',
      icon: <Clock className="h-5 w-5" />,
      route: { name: 'about', section: 'hours' },
    },
    {
      label: '자주 묻는 질문',
      icon: <HelpCircle className="h-5 w-5" />,
      route: { name: 'notices', tab: 'faq' },
    },
  ];

  const selectedKdcName =
    selectedKdcFilter === 'all'
      ? null
      : kdcCategories.find((c) => c.code === selectedKdcFilter)?.name ?? '';

  const curationKdcName =
    kdcCategories.find((c) => c.code === curationKdc)?.name ?? '';

  return (
    <div className="space-y-9 pb-10">
      {/* Top Quick Category Filter Strip */}
      <div className="sticky top-0 z-20 -mx-4 sm:-mx-6 bg-white/95 backdrop-blur-md px-4 sm:px-6 py-3 border-b border-[#DDE4EC] dark:bg-[#141414]/95 dark:border-white/5">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedKdcFilter('all')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              selectedKdcFilter === 'all'
                ? 'bg-[#006EB5] text-white dark:bg-[#F5F5F5] dark:text-[#080808]'
                : 'border border-[#DDE4EC] bg-[#EAF2F8] text-[#183B60] hover:bg-[#D5E7F5] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
            }`}
          >
            전체 도서
          </button>
          {kdcCategories.map((cat) => (
            <button
              key={cat.code}
              type="button"
              onClick={() => setSelectedKdcFilter(cat.code)}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedKdcFilter === cat.code
                  ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                  : 'border border-[#DDE4EC] bg-[#F5F7FA] text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full border border-black/15 shrink-0"
                style={{
                  backgroundColor:
                    selectedKdcFilter === cat.code ? '#FFFFFF' : cat.color,
                }}
              />
              <span>
                {cat.code} {cat.name}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Royal-Blue Institutional Announcement Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#3445B4] px-4 sm:px-5 py-2.5 text-white shadow-xs dark:bg-[#1E2A78]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold shrink-0">
            <Megaphone className="h-3.5 w-3.5" />
            <span>안내</span>
          </span>
          <p className="truncate text-xs sm:text-[13px] font-medium text-white">
            2026년 12월 겨울 문화시즌 독서교실·작가와의 만남 접수 및 연말 독서 결산(Library Wrapped) 오픈 (시연용)
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'notices', tab: 'notices' })}
          className="text-xs font-bold text-white/90 hover:text-white hover:underline whitespace-nowrap shrink-0"
        >
          공지 자세히 보기 →
        </button>
      </div>

      {/* Compact Public Library Portal Overview + Quick Services */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-7 rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-5 sm:p-6 flex flex-col justify-between gap-5 dark:border-white/5 dark:bg-[#1A1A1A]">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-md bg-[#D5E7F5] px-2.5 py-1 text-[11px] font-bold text-[#183B60] dark:bg-[#252525] dark:text-[#C9F56A]">
                <Compass className="h-3.5 w-3.5 text-[#006EB5] dark:text-current" />
                <span>2026 겨울 문화시즌 · 디지털 도서관 포털</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5] leading-snug">
                책과 사람, 배움이 이어지는 열린 공간 — {BRAND_CONFIG.name}
              </h1>
              <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#A7A7A7] leading-relaxed max-w-2xl">
                KDC 분야별 소장자료 검색과 사서 큐레이션, 독서문화 프로그램, 개인 서재 및 연말 독서 결산을 한곳에서 이용하세요.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 pt-3 border-t border-[#DDE4EC] dark:border-white/5">
            {quickServices.map((svc) => (
              <button
                key={svc.label}
                type="button"
                onClick={() => onNavigate(svc.route)}
                className="group flex flex-col items-center gap-2 rounded-xl border border-[#DDE4EC] bg-white px-2 py-3 text-center transition-all hover:border-[#006EB5]/40 hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#202020] dark:hover:bg-[#2A2A2A]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EAF2F8] text-[#006EB5] transition-colors group-hover:bg-[#006EB5] group-hover:text-white dark:bg-[#2A2A2A] dark:text-[#C9F56A] dark:group-hover:bg-[#C9F56A] dark:group-hover:text-[#080808]">
                  {svc.icon}
                </span>
                <span className="text-[11px] font-semibold text-[#212529] dark:text-[#E5E5E5] leading-tight">
                  {svc.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="xl:col-span-5 rounded-xl border border-[#DDE4EC] bg-white p-5 flex flex-col justify-between gap-4 dark:border-white/5 dark:bg-[#1A1A1A]">
          <div className="flex items-center justify-between border-b border-[#DDE4EC] dark:border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
              <div>
                <p className="text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  오늘의 도서관 운영 안내 (시연용)
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7] font-mono-num">
                  종합자료실 09:00~22:00 · 일반열람실 08:00~22:00 · 매주 월요일 휴관
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'about', section: 'hours' })}
              className="text-[11px] font-bold text-[#006EB5] hover:underline dark:text-[#C9F56A] whitespace-nowrap shrink-0"
            >
              시간 상세
            </button>
          </div>

          <div className="space-y-1.5 flex-1">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                주요 공지사항
              </span>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'notices', tab: 'notices' })}
                className="text-[11px] font-semibold text-[#006EB5] hover:underline dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
              >
                전체보기
              </button>
            </div>
            {homeNotices.map((notice) => (
              <button
                key={notice.noticeId}
                type="button"
                onClick={() =>
                  onNavigate({
                    name: 'notices',
                    tab: 'notices',
                    noticeId: notice.noticeId,
                  })
                }
                className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-[#EAF2F8] dark:hover:bg-[#252525]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {notice.isPinned ? (
                    <Pin className="h-3 w-3 shrink-0 text-[#006EB5] dark:text-[#C9F56A]" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#64748B] dark:bg-[#A7A7A7] shrink-0" />
                  )}
                  <span className="truncate text-xs text-[#212529] dark:text-[#E5E5E5] font-medium">
                    [{notice.category}] {notice.title}
                  </span>
                </div>
                <span className="font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7] shrink-0">
                  {notice.publishedAt.slice(5)}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Trending Books from TiDB Cloud (book_popularity.total_loans DESC) */}
      <section>
        <SectionHeader
          title={
            selectedKdcFilter === 'all'
              ? '지금 인기 있는 도서'
              : `${selectedKdcName} 분야 인기 도서`
          }
          subtitle="원본 장서 대출 통계(total_loans) 기준 인기 도서"
          onShowAll={() =>
            onNavigate({
              name: 'explore',
              tab: 'popular',
              kdc: selectedKdcFilter === 'all' ? undefined : selectedKdcFilter,
            })
          }
        />
        {loadingBooks ? (
          <BookGridSkeleton count={6} />
        ) : booksError ? (
          <CatalogErrorState
            message={booksError}
            onRetry={() => setBooksReloadKey((k) => k + 1)}
          />
        ) : popularBooks.length === 0 ? (
          <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-8 text-center text-sm text-[#64748B] dark:border-white/5 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
            선택한 분야에 해당하는 도서가 없습니다.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {popularBooks.map((book) => (
              <BookCard
                key={book.isbn}
                book={book}
                onSelect={(id, isbn) => onNavigate({ name: 'book', bookId: id, isbn })}
                onQuickAddLibrary={onQuickAddLibrary}
              />
            ))}
          </div>
        )}
      </section>

      {/* Popular Authors from TiDB Cloud */}
      <section>
        <SectionHeader
          title="인기 작가"
          subtitle="소장 도서 수 및 누적 대출 통계 기준 주요 작가"
          onShowAll={() => onNavigate({ name: 'explore', tab: 'authors' })}
        />
        {loadingAuthors ? (
          <AuthorGridSkeleton count={6} />
        ) : authorsError ? (
          <CatalogErrorState
            message={authorsError}
            onRetry={() => setAuthorsReloadKey((k) => k + 1)}
          />
        ) : popularAuthors.length === 0 ? (
          <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-8 text-center text-sm text-[#64748B] dark:border-white/5 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
            표시할 작가 정보가 없습니다.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {popularAuthors.map((author) => (
              <AuthorCard
                key={author.authorId}
                author={author}
                onSelect={(id) => onNavigate({ name: 'author', authorId: id })}
              />
            ))}
          </div>
        )}
      </section>

      {/* Recently Published Books (books.pub_year DESC — distinct from library acquisition date) */}
      <section>
        <SectionHeader
          title={
            selectedKdcFilter === 'all'
              ? '최근 출판 도서'
              : `${selectedKdcName} 분야 최근 출판 도서`
          }
          subtitle="출판연도(pub_year) 최신순 기준 소장 도서 (신규 입고일과 별도 기준)"
          onShowAll={() =>
            onNavigate({
              name: 'explore',
              tab: 'new',
              kdc: selectedKdcFilter === 'all' ? undefined : selectedKdcFilter,
            })
          }
        />
        {loadingBooks ? (
          <BookGridSkeleton count={6} />
        ) : booksError ? (
          <CatalogErrorState
            message={booksError}
            onRetry={() => setBooksReloadKey((k) => k + 1)}
          />
        ) : recentBooks.length === 0 ? (
          <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-8 text-center text-sm text-[#64748B] dark:border-white/5 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
            선택한 분야에 해당하는 최근 출판 도서가 없습니다.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {recentBooks.map((book) => (
              <BookCard
                key={book.isbn}
                book={book}
                onSelect={(id, isbn) => onNavigate({ name: 'book', bookId: id, isbn })}
                onQuickAddLibrary={onQuickAddLibrary}
              />
            ))}
          </div>
        )}
      </section>

      {/* KDC Subject Recommendations & Themed Curations */}
      <section className="space-y-6">
        <div>
          <SectionHeader
            title="분야별 추천 도서 및 테마별 북큐레이션"
            subtitle={`한국십진분류(KDC) ${curationKdc} ${curationKdcName} 인기 도서 및 사서 기획 큐레이션`}
            actionLabel="분야별 더보기"
            onShowAll={() =>
              onNavigate({ name: 'explore', tab: 'kdc', kdc: curationKdc })
            }
          />

          <div className="mb-4 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {kdcCategories.map((cat) => (
              <button
                key={cat.code}
                type="button"
                onClick={() => setCurationKdc(cat.code)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  curationKdc === cat.code
                    ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                    : 'border border-[#DDE4EC] bg-[#F5F7FA] text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
                }`}
              >
                {cat.code} {cat.name}
              </button>
            ))}
          </div>

          {loadingCuration ? (
            <BookGridSkeleton count={6} />
          ) : curationError ? (
            <CatalogErrorState
              message={curationError}
              onRetry={() => setCurationReloadKey((k) => k + 1)}
            />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4 mb-6">
              {kdcRecommendedBooks.map((book) => (
                <BookCard
                  key={book.isbn}
                  book={book}
                  onSelect={(id, isbn) => onNavigate({ name: 'book', bookId: id, isbn })}
                  onQuickAddLibrary={onQuickAddLibrary}
                />
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {featuredCurations.map((cur) => (
              <button
                key={cur.curationId}
                type="button"
                onClick={() =>
                  onNavigate({
                    name: 'curation',
                    tab: 'themes',
                    curationId: cur.curationId,
                  })
                }
                className="group flex flex-col justify-between rounded-xl border border-[#DDE4EC] bg-white p-5 text-left transition-all hover:border-[#006EB5]/40 hover:bg-[#F5F7FA] hover:shadow-md dark:border-white/5 dark:bg-[#1A1A1A] dark:hover:bg-[#252525]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span
                      className="inline-block h-2.5 w-8 rounded-full"
                      style={{ backgroundColor: cur.accentColor }}
                    />
                    <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#A7A7A7]">
                      {cur.themeTag}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#183B60] group-hover:text-[#006EB5] transition-colors dark:text-[#F5F5F5] dark:group-hover:text-[#C9F56A]">
                    {cur.title}
                  </h3>
                  <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#A7A7A7] line-clamp-2 leading-relaxed">
                    {cur.summary}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between text-[11px] text-[#64748B] dark:text-[#A7A7A7] pt-3 border-t border-[#DDE4EC] dark:border-white/5">
                  <span>대상: {cur.targetAudience} (시연)</span>
                  <span className="font-mono-num font-bold text-[#006EB5] dark:text-[#F5F5F5]">
                    수록 {cur.bookIds.length}권 →
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Cultural Programs Preview */}
      <section>
        <SectionHeader
          title="진행 중인 독서문화 프로그램"
          subtitle="작가와의 만남, 독서교실, 북토크에 참여해보세요 (시연용 일정)"
          actionLabel="20개 강좌 전체보기"
          onShowAll={() =>
            onNavigate({ name: 'programs', category: 'all', view: 'list' })
          }
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {featuredPrograms.map((prog) => (
            <button
              key={prog.programId}
              type="button"
              onClick={() =>
                onNavigate({
                  name: 'programs',
                  category: 'all',
                  programId: prog.programId,
                })
              }
              className="group rounded-xl border border-[#DDE4EC] bg-white p-4 text-left transition-all hover:border-[#006EB5]/40 hover:bg-[#F5F7FA] hover:shadow-md dark:border-white/5 dark:bg-[#1A1A1A] dark:hover:bg-[#252525] flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] mb-2">
                  <span className="font-bold text-[#006EB5] dark:text-[#C9F56A]">
                    {prog.category}
                  </span>
                  <span className="rounded bg-[#287A50]/12 px-2 py-0.5 font-bold text-[#287A50] dark:bg-[#C9F56A]/15 dark:text-[#C9F56A]">
                    {prog.status}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-[#212529] line-clamp-1 group-hover:text-[#006EB5] dark:text-[#F5F5F5] dark:group-hover:text-[#C9F56A]">
                  {prog.title}
                </h3>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#A7A7A7] line-clamp-2">
                  {prog.summary}
                </p>
              </div>
              <div className="mt-3 pt-2.5 border-t border-[#DDE4EC] dark:border-white/5 space-y-1 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                <p className="truncate">대상: {prog.targetAudience}</p>
                <p className="truncate font-mono-num">
                  운영: {prog.operationPeriod}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Other Readers' Public Libraries & My Libraries */}
      <section>
        <SectionHeader
          title="다른 독자들의 공개 라이브러리"
          subtitle="이용자가 직접 구성한 공개 서재를 둘러보고 내 서재에 저장하세요"
          onShowAll={() => onNavigate({ name: 'libraries' })}
        />
        {loadingPublicLibraries ? (
          <BookGridSkeleton count={6} />
        ) : publicLibrariesError ? (
          <CatalogErrorState
            message={publicLibrariesError}
            onRetry={() => setPublicLibrariesReloadKey((k) => k + 1)}
          />
        ) : publicLibraries.length === 0 ? (
          <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-8 text-center text-sm text-[#64748B] dark:border-white/5 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
            공개된 라이브러리가 아직 없습니다.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {publicLibraries.map((lib) => (
              <LibraryCard
                key={lib.libraryId}
                library={lib}
                books={books}
                onSelect={(id) => onNavigate({ name: 'library', libraryId: id })}
              />
            ))}
          </div>
        )}
      </section>

      {currentUser && myLibraries.length > 0 && (
        <section>
          <SectionHeader
            title="나의 라이브러리"
            onShowAll={() =>
              onNavigate({ name: 'my-library', tab: 'libraries' })
            }
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {myLibraries.slice(0, 6).map((lib) => (
              <LibraryCard
                key={lib.libraryId}
                library={lib}
                books={books}
                onSelect={(id) => onNavigate({ name: 'library', libraryId: id })}
              />
            ))}
          </div>
        </section>
      )}

      {/* Popular Communities & Popular Community Posts */}
      <section className="space-y-6">
        <div>
          <SectionHeader
            title="독서 커뮤니티"
            subtitle="같은 작가와 관심 분야를 읽는 독자들과 소통하세요"
            onShowAll={() => onNavigate({ name: 'communities', tab: 'feed' })}
          />
          {loadingCommunityPreview ? (
            <BookGridSkeleton count={6} />
          ) : communityPreviewError ? (
            <CatalogErrorState
              message={communityPreviewError}
              onRetry={() => setCommunityReloadKey((k) => k + 1)}
            />
          ) : popularCommunities.length === 0 ? (
            <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-8 text-center text-sm text-[#64748B] dark:border-white/5 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
              개설된 독서 커뮤니티가 아직 없습니다.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
              {popularCommunities.map((community) => (
                <CommunityCard
                  key={community.communityId}
                  community={community}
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
          )}
        </div>

        <div className="rounded-xl border border-[#DDE4EC] bg-[#EAF2F8]/65 p-5 dark:border-white/5 dark:bg-[#1A1A1A]">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
              <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                최근 활발한 독서 커뮤니티 이야기
              </h3>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate({ name: 'communities', tab: 'popular' })
              }
              className="text-xs font-bold text-[#006EB5] hover:underline dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
            >
              커뮤니티 피드 보기
            </button>
          </div>
          {popularPosts.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#A7A7A7]">
              {loadingCommunityPreview
                ? '인기 커뮤니티 게시글을 불러오는 중...'
                : '등록된 게시글이 아직 없습니다.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {popularPosts.map((post) => (
                <button
                  key={post.postId}
                  type="button"
                  onClick={() =>
                    onNavigate({
                      name: 'communities',
                      tab: 'feed',
                      selectedCommunityId: post.communityId,
                      postId: post.postId,
                    })
                  }
                  className="flex items-start justify-between gap-3 rounded-xl border border-[#DDE4EC] bg-white p-3.5 text-left transition-all hover:border-[#006EB5]/40 hover:bg-[#F5F7FA] dark:border-white/5 dark:bg-[#222222] dark:hover:bg-[#2A2A2A]"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                      <span className="truncate font-bold text-[#006EB5] dark:text-[#C9F56A]">
                        {post.communityName}
                      </span>
                      <span>·</span>
                      <span className="truncate">{post.memberNickname}</span>
                    </div>
                    <p className="truncate text-sm font-bold text-[#212529] dark:text-[#F5F5F5]">
                      {post.title}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] line-clamp-1">
                      {post.content}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7] space-y-1">
                    <p className="flex items-center justify-end gap-1 font-semibold text-[#C62828] dark:text-[#C9F56A]">
                      <Heart className="h-3 w-3" />
                      {post.likeCount.toLocaleString()}
                    </p>
                    <p>댓글 {post.commentCount.toLocaleString()}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Public Library Infrastructure Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'services', section: 'elibrary' })}
          className="rounded-xl border border-[#DDE4EC] bg-white p-4 text-left hover:border-[#006EB5]/40 hover:bg-[#EAF2F8] transition-colors space-y-2 dark:border-white/5 dark:bg-[#1A1A1A] dark:hover:bg-[#252525]"
        >
          <div className="flex items-center justify-between text-[#006EB5] dark:text-[#C9F56A]">
            <Laptop className="h-5 w-5" />
            <ChevronRight className="h-4 w-4 text-[#64748B] dark:text-[#A7A7A7]" />
          </div>
          <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
            전자도서관 이용안내
          </h3>
          <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
            전자책, 오디오북, 학술 DB 이용 절차 안내 (현재 시연 안내 페이지)
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ name: 'services', section: 'hope' })}
          className="rounded-xl border border-[#DDE4EC] bg-white p-4 text-left hover:border-[#006EB5]/40 hover:bg-[#EAF2F8] transition-colors space-y-2 dark:border-white/5 dark:bg-[#1A1A1A] dark:hover:bg-[#252525]"
        >
          <div className="flex items-center justify-between text-[#006EB5] dark:text-[#C9F56A]">
            <BookPlus className="h-5 w-5" />
            <ChevronRight className="h-4 w-4 text-[#64748B] dark:text-[#A7A7A7]" />
          </div>
          <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
            희망도서 신청
          </h3>
          <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
            미소장 도서 구입 요청 및 나의 도서관에서 접수 상태 확인(시연)
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ name: 'programs', view: 'calendar' })}
          className="rounded-xl border border-[#DDE4EC] bg-white p-4 text-left hover:border-[#006EB5]/40 hover:bg-[#EAF2F8] transition-colors space-y-2 dark:border-white/5 dark:bg-[#1A1A1A] dark:hover:bg-[#252525]"
        >
          <div className="flex items-center justify-between text-[#006EB5] dark:text-[#C9F56A]">
            <CalendarDays className="h-5 w-5" />
            <ChevronRight className="h-4 w-4 text-[#64748B] dark:text-[#A7A7A7]" />
          </div>
          <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
            12월 도서관 일정 ({MOCK_CALENDAR_EVENTS.length}건)
          </h3>
          <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
            정기 휴관일, 작가와의 만남, 전시 및 프로그램 일정 달력 확인
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ name: 'about', section: 'facilities' })}
          className="rounded-xl border border-[#DDE4EC] bg-white p-4 text-left hover:border-[#006EB5]/40 hover:bg-[#EAF2F8] transition-colors space-y-2 dark:border-white/5 dark:bg-[#1A1A1A] dark:hover:bg-[#252525]"
        >
          <div className="flex items-center justify-between text-[#006EB5] dark:text-[#C9F56A]">
            <Library className="h-5 w-5" />
            <ChevronRight className="h-4 w-4 text-[#64748B] dark:text-[#A7A7A7]" />
          </div>
          <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
            층별 시설 안내 ({LIBRARY_ABOUT_INFO.facilities.length}개 층)
          </h3>
          <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
            지하 1층 강당부터 4층 프로그램실까지 층별 공간 구성과 이용 안내
          </p>
        </button>
      </section>

      {/* Library Wrapped Secondary Banner */}
      <section className="rounded-xl bg-gradient-to-r from-[#183B60] via-[#006EB5] to-[#3445B4] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-white shadow-sm dark:from-[#1E1E1E] dark:via-[#222222] dark:to-[#252525] dark:border dark:border-white/10">
        <div className="flex items-start sm:items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white dark:bg-[#C9F56A] dark:text-[#080808]">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-[#D5E7F5] dark:text-[#C9F56A]">
              {BRAND_CONFIG.wrappedPeriod}
            </p>
            <h3 className="text-base sm:text-lg font-extrabold text-white dark:text-[#F5F5F5]">
              올해의 독서 여정을 정리한 {BRAND_CONFIG.wrappedTitle}가 준비되었습니다
            </h3>
            <p className="mt-0.5 text-xs text-white/80 dark:text-[#A7A7A7]">
              가장 많이 읽은 분야, 선호 작가, 독서 나이를 인터랙티브 카드로 확인해보세요.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'wrapped' })}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-[#183B60] transition-transform hover:scale-[1.03] dark:bg-[#C9F56A] dark:text-[#080808] whitespace-nowrap shrink-0"
        >
          <span>연말 독서 결산 보기</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>

      {/* Quiet Data & Demo Notice */}
      <div className="flex items-center gap-2 rounded-xl border border-[#DDE4EC] bg-[#EAF2F8] px-4 py-2.5 text-[11px] text-[#183B60] dark:border-white/5 dark:bg-[#181818] dark:text-[#A7A7A7]">
        <Info className="h-3.5 w-3.5 shrink-0 text-[#006EB5] dark:text-[#C9F56A]" />
        <span>
          도서·작가·KDC·회원·독서기록·개인서재·독서커뮤니티는 실제 {BRAND_CONFIG.name} 데이터베이스와 연동되어 있으며, 운영시간·프로그램·공지·커뮤니티 내 가상 이용자 글은 시연용 콘텐츠를 포함합니다.
        </span>
      </div>
    </div>
  );
};
