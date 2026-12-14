import React, { useEffect, useRef, useState } from 'react';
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
  fetchKdcCategoriesApi,
  getFriendlyApiErrorMessage,
} from '../services/libraryService';
import {
  AppRoute,
  Author,
  Book,
  ExploreTab,
  KdcCategory,
  KdcCode,
  LibraryCollection,
  MemberProfile,
} from '../types/library';
import { AuthorCard } from '../components/cards/AuthorCard';
import { BookCard } from '../components/cards/BookCard';
import {
  AuthorGridSkeleton,
  BookGridSkeleton,
  CatalogErrorState,
} from '../components/common/CatalogFeedback';

interface ExploreAndSearchPageProps {
  mode: 'explore' | 'search';
  initialKdc?: KdcCode;
  initialTab?: ExploreTab;
  initialScope?: 'all' | 'title' | 'author' | 'isbn';
  initialOpenDetailed?: boolean;
  initialTitleFilter?: string;
  initialAuthorFilter?: string;
  initialPublisherFilter?: string;
  initialIsbnFilter?: string;
  initialSort?: BookSortOption;
  initialAuthorSort?: AuthorSortOption;
  initialPage?: number;
  initialAuthorPage?: number;
  query: string;
  currentUser: MemberProfile | null;
  books: Book[];
  authors: Author[];
  libraries: LibraryCollection[];
  onNavigate: (route: AppRoute) => void;
  onSyncSearchUrl?: (route: AppRoute) => void;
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

function resolveInitialTab(
  mode: 'explore' | 'search',
  initialScope: 'all' | 'title' | 'author' | 'isbn',
  initialTab?: ExploreTab
): ExploreTab {
  if (initialTab) return initialTab;
  if (mode === 'search' && initialScope === 'isbn') return 'isbn';
  return 'all';
}

export const ExploreAndSearchPage: React.FC<ExploreAndSearchPageProps> = ({
  mode,
  initialKdc,
  initialTab,
  initialScope = 'all',
  initialOpenDetailed = false,
  initialTitleFilter,
  initialAuthorFilter,
  initialPublisherFilter,
  initialIsbnFilter,
  initialSort,
  initialAuthorSort,
  initialPage,
  initialAuthorPage,
  query,
  onNavigate,
  onSyncSearchUrl,
  onQuickAddLibrary,
}) => {
  const resolvedStartTab = resolveInitialTab(mode, initialScope, initialTab);
  const startTitleFilter =
    initialTitleFilter !== undefined
      ? initialTitleFilter
      : mode === 'search' && initialScope === 'title'
        ? query
        : '';
  const startAuthorFilter =
    initialAuthorFilter !== undefined
      ? initialAuthorFilter
      : mode === 'search' && initialScope === 'author'
        ? query
        : '';
  const startPublisherFilter = initialPublisherFilter ?? '';
  const startIsbnInput =
    initialIsbnFilter !== undefined
      ? initialIsbnFilter
      : mode === 'search' && initialScope === 'isbn'
        ? query
        : '';
  const startGeneralQuery = mode === 'search' && initialScope !== 'all' ? '' : query;

  const [kdcCategories, setKdcCategories] = useState<KdcCategory[]>(KDC_CATEGORIES);
  const [selectedKdc, setSelectedKdc] = useState<KdcCode | undefined>(initialKdc);
  const [activeTab, setActiveTab] = useState<ExploreTab>(resolvedStartTab);
  const [sortBy, setSortBy] = useState<BookSortOption>(
    () => initialSort ?? (resolvedStartTab === 'new' ? 'pub_year' : 'loans')
  );
  const [authorSortBy, setAuthorSortBy] = useState<AuthorSortOption>(
    () => initialAuthorSort ?? 'loans'
  );

  // Combined search filter inputs
  const [showCombinedFilters, setShowCombinedFilters] = useState(
    Boolean(
      initialOpenDetailed ||
        startTitleFilter.trim() ||
        startAuthorFilter.trim() ||
        startPublisherFilter.trim() ||
        startIsbnInput.trim() ||
        (mode === 'search' && (initialScope === 'title' || initialScope === 'author'))
    )
  );
  const [titleFilter, setTitleFilter] = useState(startTitleFilter);
  const [authorFilter, setAuthorFilter] = useState(startAuthorFilter);
  const [publisherFilter, setPublisherFilter] = useState(startPublisherFilter);
  const [isbnInput, setIsbnInput] = useState(startIsbnInput);

  const [debouncedQuery, setDebouncedQuery] = useState(startGeneralQuery);
  const [debouncedTitle, setDebouncedTitle] = useState(startTitleFilter);
  const [debouncedAuthor, setDebouncedAuthor] = useState(startAuthorFilter);
  const [debouncedPublisher, setDebouncedPublisher] = useState(startPublisherFilter);
  const [debouncedIsbn, setDebouncedIsbn] = useState(startIsbnInput);

  const [page, setPage] = useState(() =>
    initialPage && initialPage > 0 ? initialPage : 1
  );
  const [authorPage, setAuthorPage] = useState(() =>
    initialAuthorPage && initialAuthorPage > 0 ? initialAuthorPage : 1
  );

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

  const [loadingBooks, setLoadingBooks] = useState(false);
  const [loadingAuthors, setLoadingAuthors] = useState(false);
  const [booksError, setBooksError] = useState<string | null>(null);
  const [authorsError, setAuthorsError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const onSyncSearchUrlRef = useRef(onSyncSearchUrl);
  onSyncSearchUrlRef.current = onSyncSearchUrl;

  const prevPropSnapshotRef = useRef({
    mode,
    initialKdc,
    initialTab,
    initialScope,
    initialOpenDetailed,
    initialTitleFilter,
    initialAuthorFilter,
    initialPublisherFilter,
    initialIsbnFilter,
    initialSort,
    initialAuthorSort,
    initialPage,
    initialAuthorPage,
    query,
  });

  const prevDebouncedSourceRef = useRef({
    generalQuery: startGeneralQuery,
    titleFilter: startTitleFilter,
    authorFilter: startAuthorFilter,
    publisherFilter: startPublisherFilter,
    isbnInput: startIsbnInput,
  });

  useEffect(() => {
    const prev = prevPropSnapshotRef.current;
    const nextSnapshot = {
      mode,
      initialKdc,
      initialTab,
      initialScope,
      initialOpenDetailed,
      initialTitleFilter,
      initialAuthorFilter,
      initialPublisherFilter,
      initialIsbnFilter,
      initialSort,
      initialAuthorSort,
      initialPage,
      initialAuthorPage,
      query,
    };

    if (
      prev.mode === nextSnapshot.mode &&
      prev.initialKdc === nextSnapshot.initialKdc &&
      prev.initialTab === nextSnapshot.initialTab &&
      prev.initialScope === nextSnapshot.initialScope &&
      prev.initialOpenDetailed === nextSnapshot.initialOpenDetailed &&
      prev.initialTitleFilter === nextSnapshot.initialTitleFilter &&
      prev.initialAuthorFilter === nextSnapshot.initialAuthorFilter &&
      prev.initialPublisherFilter === nextSnapshot.initialPublisherFilter &&
      prev.initialIsbnFilter === nextSnapshot.initialIsbnFilter &&
      prev.initialSort === nextSnapshot.initialSort &&
      prev.initialAuthorSort === nextSnapshot.initialAuthorSort &&
      prev.initialPage === nextSnapshot.initialPage &&
      prev.initialAuthorPage === nextSnapshot.initialAuthorPage &&
      prev.query === nextSnapshot.query
    ) {
      return;
    }
    prevPropSnapshotRef.current = nextSnapshot;

    const kdcChanged = prev.initialKdc !== initialKdc;
    const tabOrModeChanged =
      prev.initialTab !== initialTab ||
      prev.mode !== mode ||
      prev.initialScope !== initialScope;

    if (kdcChanged) {
      setSelectedKdc(initialKdc);
      setPage(initialPage && initialPage > 0 ? initialPage : 1);
    }

    if (tabOrModeChanged) {
      const nextTab = resolveInitialTab(mode, initialScope, initialTab);
      setActiveTab(nextTab);
      setPage(initialPage && initialPage > 0 ? initialPage : 1);
      setAuthorPage(initialAuthorPage && initialAuthorPage > 0 ? initialAuthorPage : 1);
      if (initialSort) {
        setSortBy(initialSort);
      } else if (nextTab === 'new') {
        setSortBy('pub_year');
      } else if (nextTab === 'popular') {
        setSortBy('loans');
      }
      if (initialAuthorSort) {
        setAuthorSortBy(initialAuthorSort);
      }
    } else {
      if (prev.initialSort !== initialSort && initialSort) {
        setSortBy(initialSort);
      }
      if (prev.initialAuthorSort !== initialAuthorSort && initialAuthorSort) {
        setAuthorSortBy(initialAuthorSort);
      }
      if (prev.initialPage !== initialPage && initialPage && initialPage > 0) {
        setPage(initialPage);
      }
      if (
        prev.initialAuthorPage !== initialAuthorPage &&
        initialAuthorPage &&
        initialAuthorPage > 0
      ) {
        setAuthorPage(initialAuthorPage);
      }
    }

    if (prev.initialOpenDetailed !== initialOpenDetailed && initialOpenDetailed) {
      setShowCombinedFilters(true);
    }

    if (
      prev.initialTitleFilter !== initialTitleFilter ||
      (mode === 'search' &&
        initialScope === 'title' &&
        (prev.query !== query || prev.initialScope !== initialScope || prev.mode !== mode)) ||
      (prev.initialScope === 'title' && initialScope !== 'title' && initialTitleFilter === undefined)
    ) {
      const nextTitle =
        initialTitleFilter !== undefined
          ? initialTitleFilter
          : mode === 'search' && initialScope === 'title'
            ? query
            : '';
      setTitleFilter(nextTitle);
      setDebouncedTitle(nextTitle);
      if (mode === 'search' && initialScope === 'title') {
        setShowCombinedFilters(true);
        setAuthorFilter('');
        setIsbnInput('');
        setDebouncedAuthor('');
        setDebouncedIsbn('');
        setDebouncedQuery('');
      }
      prevDebouncedSourceRef.current.titleFilter = nextTitle;
    }

    if (
      prev.initialAuthorFilter !== initialAuthorFilter ||
      (mode === 'search' &&
        initialScope === 'author' &&
        (prev.query !== query || prev.initialScope !== initialScope || prev.mode !== mode)) ||
      (prev.initialScope === 'author' &&
        initialScope !== 'author' &&
        initialAuthorFilter === undefined)
    ) {
      const nextAuthor =
        initialAuthorFilter !== undefined
          ? initialAuthorFilter
          : mode === 'search' && initialScope === 'author'
            ? query
            : '';
      setAuthorFilter(nextAuthor);
      setDebouncedAuthor(nextAuthor);
      if (mode === 'search' && initialScope === 'author') {
        setShowCombinedFilters(true);
        setTitleFilter('');
        setIsbnInput('');
        setDebouncedTitle('');
        setDebouncedIsbn('');
        setDebouncedQuery('');
      }
      prevDebouncedSourceRef.current.authorFilter = nextAuthor;
    }

    if (prev.initialPublisherFilter !== initialPublisherFilter) {
      const nextPublisher = initialPublisherFilter ?? '';
      setPublisherFilter(nextPublisher);
      setDebouncedPublisher(nextPublisher);
      prevDebouncedSourceRef.current.publisherFilter = nextPublisher;
    }

    if (
      prev.initialIsbnFilter !== initialIsbnFilter ||
      (mode === 'search' &&
        initialScope === 'isbn' &&
        (prev.query !== query || prev.initialScope !== initialScope || prev.mode !== mode)) ||
      (prev.initialScope === 'isbn' && initialScope !== 'isbn' && initialIsbnFilter === undefined)
    ) {
      const nextIsbn =
        initialIsbnFilter !== undefined
          ? initialIsbnFilter
          : mode === 'search' && initialScope === 'isbn'
            ? query
            : '';
      setIsbnInput(nextIsbn);
      setDebouncedIsbn(nextIsbn);
      if (mode === 'search' && initialScope === 'isbn') {
        setActiveTab('isbn');
        setTitleFilter('');
        setAuthorFilter('');
        setDebouncedTitle('');
        setDebouncedAuthor('');
        setDebouncedQuery('');
      }
      prevDebouncedSourceRef.current.isbnInput = nextIsbn;
    }

    if (
      (mode === 'explore' || (mode === 'search' && initialScope === 'all')) &&
      (prev.query !== query || prev.initialScope !== initialScope || prev.mode !== mode)
    ) {
      setDebouncedQuery(query);
      prevDebouncedSourceRef.current.generalQuery = query;
      if (!kdcChanged && !tabOrModeChanged) {
        setPage(initialPage && initialPage > 0 ? initialPage : 1);
        setAuthorPage(initialAuthorPage && initialAuthorPage > 0 ? initialAuthorPage : 1);
      }
    }
  }, [
    mode,
    initialKdc,
    initialTab,
    initialScope,
    initialOpenDetailed,
    initialTitleFilter,
    initialAuthorFilter,
    initialPublisherFilter,
    initialIsbnFilter,
    initialSort,
    initialAuthorSort,
    initialPage,
    initialAuthorPage,
    query,
  ]);

  // Debounce user text inputs without resetting initial URL page on first mount
  useEffect(() => {
    const generalQuery = mode === 'search' && initialScope !== 'all' ? '' : query;
    const prev = prevDebouncedSourceRef.current;
    const changed =
      prev.generalQuery !== generalQuery ||
      prev.titleFilter !== titleFilter ||
      prev.authorFilter !== authorFilter ||
      prev.publisherFilter !== publisherFilter ||
      prev.isbnInput !== isbnInput;

    if (!changed) return;

    const timer = setTimeout(() => {
      prevDebouncedSourceRef.current = {
        generalQuery,
        titleFilter,
        authorFilter,
        publisherFilter,
        isbnInput,
      };
      setDebouncedQuery(generalQuery);
      setDebouncedTitle(titleFilter);
      setDebouncedAuthor(authorFilter);
      setDebouncedPublisher(publisherFilter);
      setDebouncedIsbn(isbnInput);
      setPage(1);
      setAuthorPage(1);
    }, 280);
    return () => clearTimeout(timer);
  }, [mode, initialScope, query, titleFilter, authorFilter, publisherFilter, isbnInput]);

  // Keep browser URL synchronized with settled search/filter/sort/page state via replaceState
  const didInitUrlSyncRef = useRef(false);
  const isPropTransition =
    prevPropSnapshotRef.current.mode !== mode ||
    prevPropSnapshotRef.current.initialKdc !== initialKdc ||
    prevPropSnapshotRef.current.initialTab !== initialTab ||
    prevPropSnapshotRef.current.initialScope !== initialScope ||
    prevPropSnapshotRef.current.initialPage !== initialPage ||
    prevPropSnapshotRef.current.initialAuthorPage !== initialAuthorPage ||
    prevPropSnapshotRef.current.query !== query;

  useEffect(() => {
    if (!didInitUrlSyncRef.current) {
      didInitUrlSyncRef.current = true;
      return;
    }
    if (isPropTransition) {
      return;
    }
    const syncFn = onSyncSearchUrlRef.current;
    if (!syncFn) return;

    if (mode === 'search') {
      const nextQuery =
        initialScope === 'title'
          ? debouncedTitle
          : initialScope === 'author'
            ? debouncedAuthor
            : initialScope === 'isbn'
              ? debouncedIsbn
              : debouncedQuery;
      syncFn({
        name: 'search',
        query: nextQuery,
        scope: initialScope,
        tab: activeTab,
        kdc: selectedKdc,
        openDetailed: showCombinedFilters || undefined,
        title: initialScope === 'title' ? undefined : debouncedTitle || undefined,
        author: initialScope === 'author' ? undefined : debouncedAuthor || undefined,
        publisher: debouncedPublisher || undefined,
        isbn: initialScope === 'isbn' ? undefined : debouncedIsbn || undefined,
        sort: sortBy,
        authorSort: authorSortBy,
        page,
        authorPage,
      });
    } else {
      syncFn({
        name: 'explore',
        query: debouncedQuery.trim() ? debouncedQuery : undefined,
        tab: activeTab,
        kdc: selectedKdc,
        openDetailed: showCombinedFilters || undefined,
        title: debouncedTitle || undefined,
        author: debouncedAuthor || undefined,
        publisher: debouncedPublisher || undefined,
        isbn: debouncedIsbn || undefined,
        sort: sortBy,
        authorSort: authorSortBy,
        page,
        authorPage,
      });
    }
  }, [
    isPropTransition,
    mode,
    initialScope,
    activeTab,
    selectedKdc,
    showCombinedFilters,
    debouncedQuery,
    debouncedTitle,
    debouncedAuthor,
    debouncedPublisher,
    debouncedIsbn,
    sortBy,
    authorSortBy,
    page,
    authorPage,
  ]);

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

  const isAuthorTab =
    activeTab === 'authors' || (activeTab === 'all' && Boolean(debouncedQuery.trim()));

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
    { id: 'new', label: '신착·최신 출판 도서' },
    { id: 'popular', label: '인기 대출 도서' },
    { id: 'kdc', label: 'KDC 분야별 탐색' },
    {
      id: 'authors',
      label:
        authorsResult.total > 0
          ? `작가별 (${authorsResult.total.toLocaleString()})`
          : '작가별 탐색',
    },
    { id: 'isbn', label: 'ISBN13 검색' },
    { id: 'ebooks', label: '전자책·오디오북 안내' },
    { id: 'academic', label: '학술·디지털 자료' },
  ];

  const bookPageButtons = buildPageRange(page, booksResult.totalPages);
  const authorPageButtons = buildPageRange(authorPage, authorsResult.totalPages);
  const displaySearchHeadingQuery =
    mode === 'search'
      ? initialScope === 'title'
        ? titleFilter
        : initialScope === 'author'
          ? authorFilter
          : initialScope === 'isbn'
            ? isbnInput
            : query
      : query;

  return (
    <div className="space-y-8 pb-10">
      {/* Header & Underlined Tabs */}
      <div className="space-y-4">
        <div className="border-b border-[#DDE4EC] pb-4 dark:border-white/10">
          <p className="text-[11px] font-bold tracking-[0.14em] text-[#006EB5] dark:text-[#7CC4FA]">
            COLLECTIONS &amp; CATALOG SEARCH
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
            {mode === 'search' && displaySearchHeadingQuery.trim()
              ? `‘${displaySearchHeadingQuery}’ 소장자료 통합검색 결과`
              : selectedKdc
                ? `${selectedKdc} ${kdcCategories.find((c) => c.code === selectedKdc)?.name ?? ''} 소장자료`
                : '자료검색 및 소장자료 탐색'}
          </h1>
          <p className="mt-1.5 text-sm text-[#64748B] dark:text-[#A7A7A7]">
            도서명, 작가명, 출판사, ISBN13, KDC 한국십진분류를 조합해 중앙도서관 소장 자료와 등록 작가 정보를 검색할 수 있습니다.
          </p>
        </div>

        <nav
          aria-label="자료검색 구분"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-[#DDE4EC] dark:border-white/10"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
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
                className={`border-b-2 px-3.5 py-2.5 text-[13px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-[#006EB5] text-[#183B60] dark:border-[#C9F56A] dark:text-[#C9F56A]'
                    : 'border-transparent text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* ISBN Search Input Panel */}
      {activeTab === 'isbn' && (
        <section className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-5 space-y-3 dark:border-white/10 dark:bg-[#1A1A1A]">
          <h2 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
            ISBN13 번호로 정확한 도서 찾기
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
            13자리 ISBN 또는 일부 숫자를 입력하세요. 예: 9788936434120 (『소년이 온다』), 9788986049510 (『전략삼국지』)
          </p>
          <div className="flex items-center gap-2 max-w-md rounded-sm border-2 border-[#006EB5] bg-white px-3.5 py-2 dark:border-white/20 dark:bg-[#252525]">
            <Search className="h-4 w-4 text-[#006EB5] dark:text-[#7CC4FA]" />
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
        <section className="rounded-sm border border-[#DDE4EC] bg-white p-6 space-y-5 dark:border-white/10 dark:bg-[#1A1A1A]">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-[#EAF2F8] text-[#183B60] dark:bg-[#C9F56A]/15 dark:text-[#C9F56A]">
              <Tablet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                전자책 및 오디오북 이용 안내
              </h2>
              <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
                PC·태블릿·스마트폰을 통해 장소에 구애받지 않고 전자자료와 오디오북을 이용할 수 있는 중앙도서관 디지털 서비스 안내입니다.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1.5 dark:border-white/10 dark:bg-[#222222]">
              <p className="text-xs font-bold text-[#006EB5] dark:text-[#7CC4FA]">
                전자책 (e-Book)
              </p>
              <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                국내외 주요 단행본 · 신간
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                시연 정책 기준 1인 최대 5종, 7일간 대출 가능하며 기한 만료 시 자동 반납됩니다.
              </p>
            </div>
            <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1.5 dark:border-white/10 dark:bg-[#222222]">
              <p className="text-xs font-bold text-[#006EB5] dark:text-[#7CC4FA]">
                오디오북
              </p>
              <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                성우 낭독 문학 · 인문 콘텐츠
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                큰 글자 독서가 어렵거나 이동 중 독서를 원하는 이용자를 위한 음성 낭독 서비스입니다.
              </p>
            </div>
            <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1.5 dark:border-white/10 dark:bg-[#222222]">
              <p className="text-xs font-bold text-[#006EB5] dark:text-[#7CC4FA]">
                이용 방법
              </p>
              <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                회원 로그인 후 전용 뷰어 연동
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                전자도서관 메뉴에서 상세 이용 절차를 확인할 수 있습니다.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-sm border border-[#DDE4EC] bg-[#EAF2F8] p-3.5 text-xs text-[#183B60] dark:border-white/10 dark:bg-[#252525] dark:text-[#A7A7A7]">
            <Info className="h-4 w-4 shrink-0 text-[#006EB5] dark:text-[#7CC4FA] mt-0.5" />
            <span>
              현재 웹사이트는 시연 단계로 실제 외부 전자책/오디오북 공급사 API가 연결되어 있지 않습니다. 실제 전자책 뷰어 실행은 추후 기관 연동 시 제공됩니다.
            </span>
          </div>
        </section>
      )}

      {/* Academic & Digital Resources Panel */}
      {activeTab === 'academic' && (
        <section className="rounded-sm border border-[#DDE4EC] bg-white p-6 space-y-5 dark:border-white/10 dark:bg-[#1A1A1A]">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-[#EAF2F8] text-[#183B60] dark:bg-[#B4C9E1]/15 dark:text-[#B4C9E1]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                학술자료 및 디지털 자료 안내
              </h2>
              <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
                3층 디지털자료실 관내 전용 PC 및 인증 이용자를 위한 학술논문 DB·전자잡지·멀티미디어 자료 안내입니다.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1.5 dark:border-white/10 dark:bg-[#222222]">
              <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                국내 학술 데이터베이스 (예정)
              </p>
              <p className="text-[#64748B] dark:text-[#A7A7A7]">
                인문·사회·과학 분야 학술지 원문 검색 및 PDF 출력 지원 (3층 디지털자료실 09:00~17:50 이용 가능)
              </p>
            </div>
            <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1.5 dark:border-white/10 dark:bg-[#222222]">
              <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                디지털 신문·전자잡지 아카이브 (예정)
              </p>
              <p className="text-[#64748B] dark:text-[#A7A7A7]">
                시사, 경제, 디자인, 과학 등 주요 정기간행물 디지털 열람 서비스 구조 안내
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-sm border border-[#DDE4EC] bg-[#EAF2F8] p-3.5 text-xs text-[#183B60] dark:border-white/10 dark:bg-[#252525] dark:text-[#A7A7A7]">
            <Info className="h-4 w-4 shrink-0 text-[#006EB5] dark:text-[#7CC4FA] mt-0.5" />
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
                className="text-xs font-bold text-[#006EB5] hover:underline dark:text-[#7CC4FA]"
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
                  className={`group relative overflow-hidden rounded-sm border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-[#183B60] ring-2 ring-[#006EB5] dark:border-white dark:ring-[#C9F56A]'
                      : 'border-black/10 hover:border-[#183B60]/60'
                  }`}
                  style={{ backgroundColor: cat.color }}
                >
                  <p className="font-mono-num text-xs font-bold text-[#111111]/75">
                    KDC {cat.code}
                  </p>
                  <p className="mt-1 text-base font-extrabold text-[#111111]">
                    {cat.name}
                  </p>
                  <p className="mt-3 text-[11px] font-medium text-[#111111]/80 font-mono-num">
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
        <section className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-3 dark:border-white/10 dark:bg-[#1A1A1A]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCombinedFilters((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-sm border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  showCombinedFilters || hasCombinedFilters
                    ? 'border-[#006EB5] bg-[#EAF2F8] text-[#183B60] dark:border-[#C9F56A] dark:bg-[#252525] dark:text-[#C9F56A]'
                    : 'border-[#DDE4EC] bg-white text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>상세 조건 조합 검색</span>
              </button>

              {hasCombinedFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs font-medium text-[#64748B] hover:text-[#183B60] dark:border-white/15 dark:bg-[#252525] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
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
                className="rounded-sm border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#183B60] focus:border-[#006EB5] focus:outline-none dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                <option value="loans">대출 횟수순</option>
                <option value="pub_year">출판연도 최신순</option>
                <option value="title">도서명순</option>
                <option value="copies">소장 권수순</option>
              </select>
            </div>
          </div>

          {showCombinedFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t border-[#DDE4EC] dark:border-white/10">
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                  도서명
                </label>
                <input
                  type="text"
                  value={titleFilter}
                  onChange={(e) => setTitleFilter(e.target.value)}
                  placeholder="도서명 포함 단어"
                  className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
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
                  className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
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
                  className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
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
                  className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs font-mono-num text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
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
                  className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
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
            <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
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
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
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
                        className={`h-8 min-w-8 rounded-sm px-2.5 font-mono-num text-xs font-bold ${
                          item === page
                            ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                            : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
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
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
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
                  className="rounded-sm border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#183B60] focus:border-[#006EB5] focus:outline-none dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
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
            <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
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
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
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
                        className={`h-8 min-w-8 rounded-sm px-2.5 font-mono-num text-xs font-bold ${
                          item === authorPage
                            ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                            : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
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
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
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
    </div>
  );
};
