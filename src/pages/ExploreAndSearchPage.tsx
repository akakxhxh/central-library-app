import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Info,
  Search,
  SlidersHorizontal,
  Tablet,
  X,
} from 'lucide-react';
import { KDC_CATEGORIES } from '../data/mockData';
import {
  AuthorSortOption,
  BookSortOption,
  fetchAuthorsApi,
  fetchBooksApi,
  fetchCommunitiesApi,
  fetchKdcCategoriesApi,
  fetchPublicLibrariesApi,
  getFriendlyApiErrorMessage,
} from '../services/libraryService';
import {
  AppRoute,
  Author,
  Book,
  Community,
  ExploreTab,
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

interface ExploreAndSearchPageProps {
  mode: 'explore' | 'search';
  initialKdc?: KdcCode;
  initialTab?: ExploreTab;
  query: string;
  currentUser: MemberProfile | null;
  books: Book[];
  authors: Author[];
  libraries: LibraryCollection[];
  onNavigate: (route: AppRoute) => void;
  onQuickAddLibrary: (book: Book) => void;
}

const PAGE_SIZE = 24;

function buildPageRange(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export const ExploreAndSearchPage: React.FC<ExploreAndSearchPageProps> = ({
  mode,
  initialKdc,
  initialTab = 'all',
  query,
  currentUser,
  books: demoBooks,
  authors: demoAuthors,
  libraries,
  onNavigate,
  onQuickAddLibrary,
}) => {
  const [kdcCategories, setKdcCategories] = useState<KdcCategory[]>(KDC_CATEGORIES);
  const [selectedKdc, setSelectedKdc] = useState<KdcCode | undefined>(initialKdc);
  const [activeTab, setActiveTab] = useState<ExploreTab>(initialTab);
  const [sortBy, setSortBy] = useState<BookSortOption>(() =>
    initialTab === 'new' ? 'pub_year' : 'loans'
  );
  const [authorSortBy, setAuthorSortBy] = useState<AuthorSortOption>('loans');

  // Combined search filter inputs
  const [showCombinedFilters, setShowCombinedFilters] = useState(false);
  const [titleFilter, setTitleFilter] = useState('');
  const [authorFilter, setAuthorFilter] = useState('');
  const [publisherFilter, setPublisherFilter] = useState('');
  const [isbnInput, setIsbnInput] = useState('');

  const [debouncedQuery, setDebouncedQuery] = useState(query);
  const [debouncedTitle, setDebouncedTitle] = useState('');
  const [debouncedAuthor, setDebouncedAuthor] = useState('');
  const [debouncedPublisher, setDebouncedPublisher] = useState('');
  const [debouncedIsbn, setDebouncedIsbn] = useState('');

  const [page, setPage] = useState(1);
  const [authorPage, setAuthorPage] = useState(1);

  const [booksResult, setBooksResult] = useState<{
    items: Book[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });
  const [authorsResult, setAuthorsResult] = useState<{
    items: Author[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });

  const [publicLibsResult, setPublicLibsResult] = useState<{
    items: LibraryCollection[];
    total: number;
  }>({ items: [], total: 0 });
  const [communitiesResult, setCommunitiesResult] = useState<{
    items: Community[];
    total: number;
  }>({ items: [], total: 0 });
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [loadingAuthors, setLoadingAuthors] = useState(false);
  const [booksError, setBooksError] = useState<string | null>(null);
  const [authorsError, setAuthorsError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    setSelectedKdc(initialKdc);
    setPage(1);
  }, [initialKdc]);

  useEffect(() => {
    setActiveTab(initialTab);
    setPage(1);
    setAuthorPage(1);
    if (initialTab === 'new') {
      setSortBy('pub_year');
    } else if (initialTab === 'popular') {
      setSortBy('loans');
    }
  }, [initialTab]);

  // Debounce text inputs so typing in header or filter inputs doesn't fire unnecessary SQL queries
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
      setDebouncedTitle(titleFilter);
      setDebouncedAuthor(authorFilter);
      setDebouncedPublisher(publisherFilter);
      setDebouncedIsbn(isbnInput);
      setPage(1);
      setAuthorPage(1);
    }, 280);
    return () => clearTimeout(timer);
  }, [query, titleFilter, authorFilter, publisherFilter, isbnInput]);

  useEffect(() => {
    const controller = new AbortController();
    fetchKdcCategoriesApi(controller.signal)
      .then((cats) => {
        if (cats.length > 0) setKdcCategories(cats);
      })
      .catch(() => {
        // Keep base KDC categories if aggregate fails
      });
    return () => controller.abort();
  }, []);

  const isBookTab =
    activeTab === 'all' ||
    activeTab === 'new' ||
    activeTab === 'popular' ||
    activeTab === 'kdc' ||
    activeTab === 'isbn';

  const isAuthorTab = activeTab === 'authors' || (activeTab === 'all' && Boolean(debouncedQuery.trim()));

  // Fetch paginated books from TiDB Cloud
  useEffect(() => {
    if (!isBookTab) return;
    const controller = new AbortController();
    setLoadingBooks(true);
    setBooksError(null);

    const effectiveSort: BookSortOption =
      activeTab === 'new'
        ? sortBy === 'loans'
          ? 'pub_year'
          : sortBy
        : sortBy;

    fetchBooksApi(
      {
        q: activeTab === 'isbn' ? undefined : debouncedQuery,
        title: debouncedTitle,
        author: debouncedAuthor,
        publisher: debouncedPublisher,
        isbn: activeTab === 'isbn' ? debouncedIsbn || debouncedQuery : debouncedIsbn,
        kdc: selectedKdc,
        sort: effectiveSort,
        page,
        limit: PAGE_SIZE,
      },
      controller.signal
    )
      .then((res) => {
        setBooksResult({
          items: res.items,
          total: res.total,
          totalPages: res.totalPages,
        });
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setBooksError(getFriendlyApiErrorMessage(err));
        setBooksResult({ items: [], total: 0, totalPages: 1 });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingBooks(false);
      });

    return () => controller.abort();
  }, [
    isBookTab,
    activeTab,
    debouncedQuery,
    debouncedTitle,
    debouncedAuthor,
    debouncedPublisher,
    debouncedIsbn,
    selectedKdc,
    sortBy,
    page,
    reloadNonce,
  ]);

  // Fetch authors from TiDB Cloud when on authors tab or unified search with query
  useEffect(() => {
    if (!isAuthorTab) return;
    const controller = new AbortController();
    setLoadingAuthors(true);
    setAuthorsError(null);

    const authorQuery = debouncedAuthor || debouncedQuery;
    fetchAuthorsApi(
      {
        q: authorQuery,
        sort: authorSortBy,
        page: activeTab === 'authors' ? authorPage : 1,
        limit: activeTab === 'authors' ? PAGE_SIZE : 6,
      },
      controller.signal
    )
      .then((res) => {
        setAuthorsResult({
          items: res.items,
          total: res.total,
          totalPages: res.totalPages,
        });
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setAuthorsError(getFriendlyApiErrorMessage(err));
        setAuthorsResult({ items: [], total: 0, totalPages: 1 });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingAuthors(false);
      });

    return () => controller.abort();
  }, [isAuthorTab, activeTab, debouncedQuery, debouncedAuthor, authorSortBy, authorPage, reloadNonce]);

  useEffect(() => {
    if (activeTab !== 'all') return;
    const controller = new AbortController();
    fetchPublicLibrariesApi(
      {
        q: debouncedQuery.trim() || undefined,
        sort: 'popular',
        page: 1,
        limit: 6,
      },
      controller.signal
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setPublicLibsResult({ items: res.items, total: res.total });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPublicLibsResult({ items: [], total: 0 });
        }
      });
    return () => controller.abort();
  }, [activeTab, debouncedQuery, reloadNonce]);

  useEffect(() => {
    if (activeTab !== 'all') return;
    const controller = new AbortController();
    fetchCommunitiesApi(
      {
        q: debouncedQuery.trim() || undefined,
        kdc: selectedKdc,
        sort: 'popular',
        page: 1,
        limit: 12,
      },
      controller.signal
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setCommunitiesResult({ items: res.items, total: res.total });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCommunitiesResult({ items: [], total: 0 });
        }
      });
    return () => controller.abort();
  }, [activeTab, debouncedQuery, selectedKdc, currentUser?.memberId, reloadNonce]);

  const q = debouncedQuery.trim().toLowerCase();

  const matchedLibraries = publicLibsResult.items.length > 0 ? publicLibsResult.items : libraries.filter((lib) => {
    if (!lib.isPublic && lib.ownerMemberId !== currentUser?.memberId) return false;
    if (!q) return false;
    return (
      lib.title.toLowerCase().includes(q) ||
      lib.description.toLowerCase().includes(q) ||
      lib.ownerNickname.toLowerCase().includes(q)
    );
  });

  const matchedCommunities = communitiesResult.items;

  const hasCombinedFilters = Boolean(
    titleFilter.trim() ||
      authorFilter.trim() ||
      publisherFilter.trim() ||
      isbnInput.trim() ||
      selectedKdc
  );

  const resetAllFilters = () => {
    setTitleFilter('');
    setAuthorFilter('');
    setPublisherFilter('');
    setIsbnInput('');
    setSelectedKdc(undefined);
    setPage(1);
    setAuthorPage(1);
  };

  const tabs: { id: ExploreTab; label: string }[] = [
    { id: 'all', label: '소장자료 통합검색' },
    { id: 'new', label: '최근 출판 도서' },
    { id: 'popular', label: '인기 대출 도서' },
    { id: 'kdc', label: '주제별 탐색 (KDC)' },
    {
      id: 'authors',
      label:
        authorsResult.total > 0
          ? `작가별 (${authorsResult.total.toLocaleString()})`
          : '작가별',
    },
    { id: 'isbn', label: 'ISBN13 검색' },
    { id: 'ebooks', label: '전자책·오디오북 안내' },
    { id: 'academic', label: '학술·디지털 자료' },
  ];

  const bookPageButtons = buildPageRange(page, booksResult.totalPages);
  const authorPageButtons = buildPageRange(authorPage, authorsResult.totalPages);

  return (
    <div className="space-y-8 pb-10">
      {/* Header & Tabs */}
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
            {mode === 'search' && query.trim()
              ? `‘${query}’ 소장자료 통합검색 결과`
              : selectedKdc
                ? `${selectedKdc} ${kdcCategories.find((c) => c.code === selectedKdc)?.name ?? ''} 소장자료`
                : '자료검색 및 소장자료 탐색'}
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
            도서명, 작가명, 출판사, ISBN13, KDC 한국십진분류를 조합해 전체 소장 데이터베이스에서 검색할 수 있습니다.
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setPage(1);
                setAuthorPage(1);
                if (tab.id === 'new') setSortBy('pub_year');
                if (tab.id === 'popular') setSortBy('loans');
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

      {/* ISBN Search Input Panel */}
      {activeTab === 'isbn' && (
        <section className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-5 space-y-3 dark:border-white/10 dark:bg-[#1A1A1A]">
          <h2 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
            ISBN13 번호로 정확한 도서 찾기
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
            13자리 ISBN 또는 일부 숫자를 입력하세요. 예: 9788936434120 (『소년이 온다』), 9788986049510 (『전략삼국지』)
          </p>
          <div className="flex items-center gap-2 max-w-md rounded-full border-2 border-[#006EB5] bg-white px-4 py-2 dark:border-white/15 dark:bg-[#252525]">
            <Search className="h-4 w-4 text-[#006EB5] dark:text-[#A7A7A7]" />
            <input
              type="text"
              value={isbnInput}
              onChange={(e) => setIsbnInput(e.target.value)}
              placeholder="ISBN13 숫자 입력 (하이픈 제외 가능)"
              className="w-full bg-transparent text-sm font-mono-num text-[#212529] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
            />
            {isbnInput && (
              <button
                type="button"
                onClick={() => setIsbnInput('')}
                className="text-[#64748B] hover:text-[#212529] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
                aria-label="ISBN 입력 지우기"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>
      )}

      {/* E-Books & Audiobooks Info Panel */}
      {activeTab === 'ebooks' && (
        <section className="rounded-xl border border-[#DDE4EC] bg-white p-6 space-y-5 dark:border-white/10 dark:bg-[#1A1A1A]">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D5E7F5] text-[#006EB5] dark:bg-[#C9F56A]/15 dark:text-[#C9F56A]">
              <Tablet className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
                전자책 및 오디오북 이용 안내
              </h2>
              <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
                PC·태블릿·스마트폰을 통해 장소에 구애받지 않고 전자자료와 오디오북을 이용할 수 있는 중앙도서관 디지털 서비스 안내입니다.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1.5 dark:border-white/5 dark:bg-[#222222]">
              <p className="text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
                전자책 (e-Book)
              </p>
              <p className="text-sm font-bold text-[#212529] dark:text-[#F5F5F5]">
                국내외 주요 단행본 · 신간
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                시연 정책 기준 1인 최대 5종, 7일간 대출 가능하며 기한 만료 시 자동 반납됩니다.
              </p>
            </div>
            <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1.5 dark:border-white/5 dark:bg-[#222222]">
              <p className="text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
                오디오북
              </p>
              <p className="text-sm font-bold text-[#212529] dark:text-[#F5F5F5]">
                성우 낭독 문학 · 인문 콘텐츠
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                큰 글자 독서가 어렵거나 이동 중 독서를 원하는 이용자를 위한 음성 낭독 서비스입니다.
              </p>
            </div>
            <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1.5 dark:border-white/5 dark:bg-[#222222]">
              <p className="text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
                이용 방법
              </p>
              <p className="text-sm font-bold text-[#212529] dark:text-[#F5F5F5]">
                회원 로그인 후 전용 뷰어 연동
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                전자도서관 메뉴에서 상세 이용 절차를 확인할 수 있습니다.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-[#DDE4EC] bg-[#EAF2F8] p-3.5 text-xs text-[#183B60] dark:border-white/5 dark:bg-[#252525] dark:text-[#A7A7A7]">
            <Info className="h-4 w-4 shrink-0 text-[#006EB5] dark:text-[#C9F56A] mt-0.5" />
            <span>
              현재 웹사이트는 시연 단계로 실제 외부 전자책/오디오북 공급사 API가 연결되어 있지 않습니다. 실제 전자책 뷰어 실행은 추후 기관 연동 시 제공됩니다.
            </span>
          </div>
        </section>
      )}

      {/* Academic & Digital Resources Panel */}
      {activeTab === 'academic' && (
        <section className="rounded-xl border border-[#DDE4EC] bg-white p-6 space-y-5 dark:border-white/10 dark:bg-[#1A1A1A]">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D5E7F5] text-[#3445B4] dark:bg-[#B4C9E1]/15 dark:text-[#B4C9E1]">
              <BookOpen className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
                학술자료 및 디지털 자료 안내
              </h2>
              <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
                3층 디지털자료실 관내 전용 PC 및 인증 이용자를 위한 학술논문 DB·전자잡지·멀티미디어 자료 안내입니다.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1.5 dark:border-white/5 dark:bg-[#222222]">
              <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                국내 학술 데이터베이스 (예정)
              </p>
              <p className="text-[#64748B] dark:text-[#A7A7A7]">
                인문·사회·과학 분야 학술지 원문 검색 및 PDF 출력 지원 (3층 디지털자료실 09:00~17:50 이용 가능)
              </p>
            </div>
            <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1.5 dark:border-white/5 dark:bg-[#222222]">
              <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                디지털 신문·전자잡지 아카이브 (예정)
              </p>
              <p className="text-[#64748B] dark:text-[#A7A7A7]">
                시사, 경제, 디자인, 과학 등 주요 정기간행물 디지털 열람 서비스 구조 안내
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-[#DDE4EC] bg-[#EAF2F8] p-3.5 text-xs text-[#183B60] dark:border-white/5 dark:bg-[#252525] dark:text-[#A7A7A7]">
            <Info className="h-4 w-4 shrink-0 text-[#006EB5] dark:text-[#C9F56A] mt-0.5" />
            <span>
              실제 학술 DB 라이선스 연동 전 시연용 안내 화면입니다. 3층 디지털자료실 노트북·태블릿 대여 및 출력 안내는 [도서관 서비스]에서 확인하실 수 있습니다.
            </span>
          </div>
        </section>
      )}

      {/* KDC 10-class Browse Grid */}
      {(activeTab === 'all' || activeTab === 'kdc') && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              KDC 한국십진분류표 주제 탐색
            </h2>
            {selectedKdc && (
              <button
                type="button"
                onClick={() => {
                  setSelectedKdc(undefined);
                  setPage(1);
                }}
                className="text-xs font-bold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
              >
                전체 분야 보기
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {kdcCategories.map((cat) => {
              const isSelected = selectedKdc === cat.code;
              return (
                <button
                  key={cat.code}
                  type="button"
                  onClick={() => {
                    setSelectedKdc(isSelected ? undefined : cat.code);
                    setPage(1);
                  }}
                  className={`group relative overflow-hidden rounded-xl border border-black/10 p-4 text-left transition-transform duration-150 hover:scale-[1.02] ${
                    isSelected ? 'ring-2 ring-[#006EB5] dark:ring-[#F5F5F5]' : ''
                  }`}
                  style={{ backgroundColor: cat.color }}
                >
                  <p className="font-mono-num text-xs font-bold text-[#111111]/70">
                    KDC {cat.code}
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-[#111111]">
                    {cat.name}
                  </p>
                  <p className="mt-3 text-[11px] font-medium text-[#111111]/75 font-mono-num">
                    장서 {cat.collectionCount.toLocaleString()}종
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Combined Search Filter & Sort Controls */}
      {isBookTab && (
        <section className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-3 dark:border-white/10 dark:bg-[#1A1A1A]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCombinedFilters((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  showCombinedFilters || hasCombinedFilters
                    ? 'border-[#006EB5] bg-[#D5E7F5] text-[#183B60] dark:border-[#C9F56A] dark:bg-[#252525] dark:text-[#C9F56A]'
                    : 'border-[#DDE4EC] bg-white text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>상세 조건 조합 검색</span>
              </button>

              {hasCombinedFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 rounded-full border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs font-medium text-[#64748B] hover:text-[#183B60] dark:border-white/10 dark:bg-[#252525] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
                >
                  <X className="h-3 w-3" />
                  <span>조건 초기화</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="book-sort-select"
                className="text-xs font-medium text-[#64748B] dark:text-[#A7A7A7]"
              >
                정렬
              </label>
              <select
                id="book-sort-select"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as BookSortOption);
                  setPage(1);
                }}
                className="rounded-full border border-[#DDE4EC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#183B60] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                <option value="loans">대출 횟수순</option>
                <option value="pub_year">출판연도 최신순</option>
                <option value="title">도서명순</option>
                <option value="copies">소장 권수순</option>
              </select>
            </div>
          </div>

          {showCombinedFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-[#DDE4EC] dark:border-white/10">
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                  도서명
                </label>
                <input
                  type="text"
                  value={titleFilter}
                  onChange={(e) => setTitleFilter(e.target.value)}
                  placeholder="도서명 포함 단어"
                  className="w-full rounded-lg border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                  작가명
                </label>
                <input
                  type="text"
                  value={authorFilter}
                  onChange={(e) => setAuthorFilter(e.target.value)}
                  placeholder="작가 또는 옮긴이"
                  className="w-full rounded-lg border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                  출판사
                </label>
                <input
                  type="text"
                  value={publisherFilter}
                  onChange={(e) => setPublisherFilter(e.target.value)}
                  placeholder="출판사명"
                  className="w-full rounded-lg border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                  ISBN13
                </label>
                <input
                  type="text"
                  value={isbnInput}
                  onChange={(e) => setIsbnInput(e.target.value)}
                  placeholder="13자리 ISBN"
                  className="w-full rounded-lg border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs font-mono-num text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                  KDC 분야
                </label>
                <select
                  value={selectedKdc ?? 'all'}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedKdc(val === 'all' ? undefined : (val as KdcCode));
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                >
                  <option value="all">전체 분야</option>
                  {kdcCategories.map((cat) => (
                    <option key={cat.code} value={cat.code}>
                      {cat.code} {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Results: Books */}
      {isBookTab && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              소장 도서 ({booksResult.total.toLocaleString()}종)
            </h2>
            {booksResult.totalPages > 1 && (
              <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                {page.toLocaleString()} / {booksResult.totalPages.toLocaleString()} 페이지
              </span>
            )}
          </div>

          {loadingBooks ? (
            <BookGridSkeleton count={12} />
          ) : booksError ? (
            <CatalogErrorState
              message={booksError}
              onRetry={() => setReloadNonce((n) => n + 1)}
            />
          ) : booksResult.items.length === 0 ? (
            <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-8 text-center text-sm text-[#64748B] dark:border-white/5 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
              검색 조건에 맞는 도서가 없습니다. 다른 도서명, 작가명, 출판사 또는 ISBN13을 입력해보세요.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                {booksResult.items.map((book) => (
                  <BookCard
                    key={book.isbn}
                    book={book}
                    onSelect={(id, isbn) => onNavigate({ name: 'book', bookId: id, isbn })}
                    onQuickAddLibrary={onQuickAddLibrary}
                  />
                ))}
              </div>

              {booksResult.totalPages > 1 && (
                <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>이전</span>
                  </button>

                  {bookPageButtons.map((item, idx) =>
                    item === 'ellipsis' ? (
                      <span
                        key={`e-${idx}`}
                        className="px-1.5 text-xs text-[#64748B] dark:text-[#A7A7A7]"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setPage(item)}
                        className={`h-8 min-w-8 rounded-full px-2 font-mono-num text-xs font-bold ${
                          item === page
                            ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                            : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
                        }`}
                      >
                        {item.toLocaleString()}
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    disabled={page >= booksResult.totalPages}
                    onClick={() =>
                      setPage((p) => Math.min(booksResult.totalPages, p + 1))
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
                  >
                    <span>다음</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Results: Authors */}
      {isAuthorTab && (
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              작가 ({authorsResult.total.toLocaleString()}명)
            </h2>

            {activeTab === 'authors' && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="author-sort-select"
                  className="text-xs font-medium text-[#64748B] dark:text-[#A7A7A7]"
                >
                  정렬
                </label>
                <select
                  id="author-sort-select"
                  value={authorSortBy}
                  onChange={(e) => {
                    setAuthorSortBy(e.target.value as AuthorSortOption);
                    setAuthorPage(1);
                  }}
                  className="rounded-full border border-[#DDE4EC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#183B60] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                >
                  <option value="loans">누적 대출순</option>
                  <option value="books">등록 도서 수순</option>
                  <option value="name">작가명순</option>
                </select>
              </div>
            )}
          </div>

          {loadingAuthors ? (
            <AuthorGridSkeleton count={activeTab === 'authors' ? 12 : 6} />
          ) : authorsError ? (
            <CatalogErrorState
              message={authorsError}
              onRetry={() => setReloadNonce((n) => n + 1)}
            />
          ) : authorsResult.items.length === 0 ? (
            <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-8 text-center text-sm text-[#64748B] dark:border-white/5 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
              검색 조건에 맞는 작가가 없습니다.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                {authorsResult.items.map((author) => (
                  <AuthorCard
                    key={author.authorId}
                    author={author}
                    onSelect={(id) => onNavigate({ name: 'author', authorId: id })}
                  />
                ))}
              </div>

              {activeTab === 'authors' && authorsResult.totalPages > 1 && (
                <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    disabled={authorPage <= 1}
                    onClick={() => setAuthorPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>이전</span>
                  </button>

                  {authorPageButtons.map((item, idx) =>
                    item === 'ellipsis' ? (
                      <span
                        key={`ae-${idx}`}
                        className="px-1.5 text-xs text-[#64748B] dark:text-[#A7A7A7]"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setAuthorPage(item)}
                        className={`h-8 min-w-8 rounded-full px-2 font-mono-num text-xs font-bold ${
                          item === authorPage
                            ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                            : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
                        }`}
                      >
                        {item.toLocaleString()}
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    disabled={authorPage >= authorsResult.totalPages}
                    onClick={() =>
                      setAuthorPage((p) => Math.min(authorsResult.totalPages, p + 1))
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
                  >
                    <span>다음</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Results: Public Libraries (Real TiDB Cloud) */}
      {activeTab === 'all' && matchedLibraries.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              공개 라이브러리 ({publicLibsResult.total.toLocaleString()})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'libraries' })}
              className="text-xs font-bold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
            >
              전체보기 →
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {matchedLibraries.map((lib) => (
              <LibraryCard
                key={lib.libraryId}
                library={lib}
                books={demoBooks}
                onSelect={(id) => onNavigate({ name: 'library', libraryId: id })}
              />
            ))}
          </div>
        </section>
      )}

      {/* Results: Communities (Real TiDB Cloud) */}
      {activeTab === 'all' && matchedCommunities.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              독서 커뮤니티 ({communitiesResult.total.toLocaleString()})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'communities', tab: 'directory' })}
              className="text-xs font-bold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
            >
              전체보기 →
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {matchedCommunities.map((com) => (
              <CommunityCard
                key={com.communityId}
                community={com}
                authors={demoAuthors}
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
