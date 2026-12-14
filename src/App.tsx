import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MOCK_AUTHORS,
  MOCK_BOOKS,
  MOCK_HOPE_REQUESTS,
  MOCK_RESERVATIONS,
} from './data/mockData';
import {
  addBookToMyLibraryApi,
  completeMyOnboardingApi,
  createMyLibraryApi,
  createMyReadingLogApi,
  fetchCurrentAuthMemberApi,
  fetchMyLibrariesApi,
  fetchMyLoansReadOnlyApi,
  fetchMyReadingLogsApi,
  fetchSavedLibrariesApi,
  getFriendlyApiErrorMessage,
  isbnToNumericId,
  loginAuthMemberApi,
  logoutAuthMemberApi,
  mergePaginatedItemsByKey,
  registerAuthMemberApi,
  removeBookFromMyLibraryApi,
  saveMyFavoriteAuthorsApi,
} from './services/libraryService';
import {
  AgeGroup,
  AppRoute,
  Author,
  Book,
  BookReservation,
  ExploreTab,
  HopeBookRequest,
  KdcCode,
  LibraryCollection,
  LoanRecord,
  MemberProfile,
  MyLibraryTab,
  ReadingLog,
  ReadingSource,
  RegisterAgeGroup,
} from './types/library';
import { AuthModal } from './components/auth/AuthModal';
import { FavoriteAuthorsOnboardingModal } from './components/auth/FavoriteAuthorsOnboardingModal';
import { Breadcrumbs } from './components/layout/Breadcrumbs';
import { LeftSidebar } from './components/layout/LeftSidebar';
import { LibraryFooter } from './components/layout/LibraryFooter';
import { TopHeader } from './components/layout/TopHeader';
import {
  AddToLibraryModal,
  CreateLibraryModal,
} from './components/modals/LibraryModals';
import { AboutPage } from './pages/AboutPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AuthorDetailPage } from './pages/AuthorDetailPage';
import { BookDetailPage } from './pages/BookDetailPage';
import { CommunitiesPage } from './pages/CommunitiesPage';
import { CurationPage } from './pages/CurationPage';
import { ExploreAndSearchPage } from './pages/ExploreAndSearchPage';
import { HomePage } from './pages/HomePage';
import {
  LibrariesOverviewPage,
  LibraryDetailPage,
} from './pages/LibrariesPage';
import { LibraryWrappedPage } from './pages/LibraryWrappedPage';
import { MyLibraryPage } from './pages/MyLibraryPage';
import { NoticesPage } from './pages/NoticesPage';
import { ProgramsPage } from './pages/ProgramsPage';
import { ReadingLogsPage } from './pages/ReadingLogsPage';
import { ServicesPage } from './pages/ServicesPage';
import { LegalDocPage, SitemapPage } from './pages/SitemapAndLegalPage';

const SIDEBAR_LIBRARY_PAGE_SIZE = 24;
const SUMMARY_ACTIVITY_PAGE_SIZE = 20;

const VALID_MY_LIBRARY_TABS = new Set<MyLibraryTab>([
  'overview',
  'recommendations',
  'loans',
  'reservations',
  'hope',
  'wishlist',
  'authors',
  'libraries',
  'saved',
  'logs',
  'communities',
  'posts',
  'comments',
  'likes',
  'activity',
  'programs',
  'settings',
]);

type CommunityRouteTab = 'feed' | 'popular' | 'latest' | 'joined' | 'directory' | 'recommended';

const VALID_COMMUNITY_TABS = new Set<CommunityRouteTab>([
  'feed',
  'popular',
  'latest',
  'joined',
  'directory',
  'recommended',
]);

type LegalDocType = 'privacy' | 'terms' | 'email-policy' | 'regulations' | 'accessibility';
type SearchScopeType = 'all' | 'title' | 'author' | 'isbn';
type BookSortType = 'loans' | 'pub_year' | 'title' | 'copies';
type AuthorSortType = 'loans' | 'books' | 'name';

const VALID_LEGAL_DOCS = new Set<LegalDocType>([
  'privacy',
  'terms',
  'email-policy',
  'regulations',
  'accessibility',
]);

const VALID_SEARCH_SCOPES = new Set<SearchScopeType>(['all', 'title', 'author', 'isbn']);

const VALID_EXPLORE_TABS = new Set<ExploreTab>([
  'all',
  'new',
  'popular',
  'kdc',
  'authors',
  'isbn',
  'ebooks',
  'academic',
]);

const VALID_KDC_CODES = new Set<KdcCode>([
  '000',
  '100',
  '200',
  '300',
  '400',
  '500',
  '600',
  '700',
  '800',
  '900',
]);

const VALID_BOOK_SORTS = new Set<BookSortType>(['loans', 'pub_year', 'title', 'copies']);
const VALID_AUTHOR_SORTS = new Set<AuthorSortType>(['loans', 'books', 'name']);

function appendExploreSearchQueryParams(
  params: URLSearchParams,
  route: Extract<AppRoute, { name: 'explore' | 'search' }>
) {
  const defaultTab: ExploreTab =
    route.name === 'search' && route.scope === 'isbn' ? 'isbn' : 'all';
  if (route.tab && route.tab !== defaultTab) {
    params.set('etab', route.tab);
  }
  if (route.kdc) {
    params.set('kdc', route.kdc);
  }
  if (route.openDetailed) {
    params.set('detailed', '1');
  }
  if (route.title?.trim()) {
    params.set('title', route.title.trim());
  }
  if (route.author?.trim()) {
    params.set('author', route.author.trim());
  }
  if (route.publisher?.trim()) {
    params.set('publisher', route.publisher.trim());
  }
  if (route.isbn?.trim()) {
    params.set('isbn', route.isbn.trim());
  }
  const defaultSort: BookSortType = route.tab === 'new' ? 'pub_year' : 'loans';
  if (route.sort && route.sort !== defaultSort) {
    params.set('sort', route.sort);
  }
  if (route.authorSort && route.authorSort !== 'loans') {
    params.set('asort', route.authorSort);
  }
  if (route.page && route.page > 1) {
    params.set('p', String(route.page));
  }
  if (route.authorPage && route.authorPage > 1) {
    params.set('ap', String(route.authorPage));
  }
}

function buildUrlForRoute(targetRoute: AppRoute): string {
  if (targetRoute.name === 'library') {
    return `/?libraryId=${encodeURIComponent(targetRoute.libraryId)}`;
  }
  if (
    targetRoute.name === 'communities' &&
    (targetRoute.postId || targetRoute.selectedCommunityId)
  ) {
    const params = new URLSearchParams();
    if (targetRoute.postId) params.set('postId', targetRoute.postId);
    if (targetRoute.selectedCommunityId) {
      params.set('communityId', targetRoute.selectedCommunityId);
    }
    if (targetRoute.tab && targetRoute.tab !== 'feed') {
      params.set('ctab', targetRoute.tab);
    }
    return `/?${params.toString()}`;
  }
  if (targetRoute.name === 'communities') {
    const params = new URLSearchParams();
    params.set('page', 'communities');
    if (targetRoute.tab && targetRoute.tab !== 'feed') {
      params.set('ctab', targetRoute.tab);
    }
    if (targetRoute.dirFilter && targetRoute.dirFilter !== 'all') {
      params.set('dirFilter', targetRoute.dirFilter);
    }
    return `/?${params.toString()}`;
  }
  if (targetRoute.name === 'my-library') {
    const params = new URLSearchParams();
    params.set('page', 'my-library');
    if (targetRoute.tab && targetRoute.tab !== 'overview') {
      params.set('mltab', targetRoute.tab);
    }
    return `/?${params.toString()}`;
  }
  if (targetRoute.name === 'reading-logs') return '/?page=reading-logs';
  if (targetRoute.name === 'wrapped') return '/?page=wrapped';
  if (targetRoute.name === 'libraries') return '/?page=libraries';
  if (targetRoute.name === 'services') {
    const params = new URLSearchParams({ page: 'services' });
    if (targetRoute.section) params.set('section', targetRoute.section);
    return `/?${params.toString()}`;
  }
  if (targetRoute.name === 'about') {
    const params = new URLSearchParams({ page: 'about' });
    if (targetRoute.section) params.set('section', targetRoute.section);
    return `/?${params.toString()}`;
  }
  if (targetRoute.name === 'notices') {
    const params = new URLSearchParams({ page: 'notices' });
    if (targetRoute.tab) params.set('ntab', targetRoute.tab);
    return `/?${params.toString()}`;
  }
  if (targetRoute.name === 'curation') {
    const params = new URLSearchParams({ page: 'curation' });
    if (targetRoute.tab) params.set('curtab', targetRoute.tab);
    return `/?${params.toString()}`;
  }
  if (targetRoute.name === 'programs') {
    const params = new URLSearchParams({ page: 'programs' });
    if (targetRoute.view) params.set('view', targetRoute.view);
    return `/?${params.toString()}`;
  }
  if (targetRoute.name === 'explore') {
    const params = new URLSearchParams({ page: 'explore' });
    if (targetRoute.query) params.set('q', targetRoute.query);
    appendExploreSearchQueryParams(params, targetRoute);
    return `/?${params.toString()}`;
  }
  if (targetRoute.name === 'search') {
    const params = new URLSearchParams({ page: 'search' });
    if (targetRoute.query) params.set('q', targetRoute.query);
    if (targetRoute.scope && targetRoute.scope !== 'all') {
      params.set('scope', targetRoute.scope);
    }
    appendExploreSearchQueryParams(params, targetRoute);
    return `/?${params.toString()}`;
  }
  if (targetRoute.name === 'book') {
    const params = new URLSearchParams({ page: 'book' });
    if (targetRoute.isbn?.trim()) {
      params.set('isbn', targetRoute.isbn.trim());
    } else if (Number.isInteger(targetRoute.bookId) && targetRoute.bookId > 0) {
      params.set('bookId', String(targetRoute.bookId));
    }
    return `/?${params.toString()}`;
  }
  if (targetRoute.name === 'author') {
    const params = new URLSearchParams({
      page: 'author',
      authorId: String(targetRoute.authorId),
    });
    return `/?${params.toString()}`;
  }
  if (targetRoute.name === 'legal') {
    const params = new URLSearchParams({
      page: 'legal',
      section: targetRoute.doc,
    });
    return `/?${params.toString()}`;
  }
  if (targetRoute.name === 'admin') return '/?page=admin';
  if (targetRoute.name === 'sitemap') return '/?page=sitemap';
  return '/';
}

function parsePositiveIntParam(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!/^[1-9]\d{0,5}$/.test(trimmed)) return undefined;
  const num = Number(trimmed);
  return Number.isInteger(num) && num > 0 ? num : undefined;
}

function parseExploreSearchCommonParams(params: URLSearchParams) {
  const rawTab = params.get('etab')?.trim() as ExploreTab | undefined;
  const tab = rawTab && VALID_EXPLORE_TABS.has(rawTab) ? rawTab : undefined;
  const rawKdc = params.get('kdc')?.trim() as KdcCode | undefined;
  const kdc = rawKdc && VALID_KDC_CODES.has(rawKdc) ? rawKdc : undefined;
  const rawSort = params.get('sort')?.trim() as BookSortType | undefined;
  const sort = rawSort && VALID_BOOK_SORTS.has(rawSort) ? rawSort : undefined;
  const rawAuthorSort = params.get('asort')?.trim() as AuthorSortType | undefined;
  const authorSort =
    rawAuthorSort && VALID_AUTHOR_SORTS.has(rawAuthorSort) ? rawAuthorSort : undefined;
  const page = parsePositiveIntParam(params.get('p'));
  const authorPage = parsePositiveIntParam(params.get('ap'));
  const title = params.get('title') ?? undefined;
  const author = params.get('author') ?? undefined;
  const publisher = params.get('publisher') ?? undefined;
  const isbn = params.get('isbn') ?? undefined;
  const openDetailed = params.get('detailed') === '1' ? true : undefined;

  return {
    tab,
    kdc,
    sort,
    authorSort,
    page,
    authorPage,
    title,
    author,
    publisher,
    isbn,
    openDetailed,
  };
}

function parseInitialRouteFromLocation(): AppRoute {
  try {
    const params = new URLSearchParams(window.location.search);
    const libId = params.get('libraryId')?.trim();
    if (libId && /^[1-9]\d{0,18}$/.test(libId)) {
      return { name: 'library', libraryId: libId };
    }
    const postId = params.get('postId')?.trim();
    const communityId = params.get('communityId')?.trim();
    const validCommunityId =
      communityId && /^[1-9]\d{0,18}$/.test(communityId) ? communityId : undefined;
    const rawCommunityTab = params.get('ctab')?.trim() as CommunityRouteTab | undefined;
    const validCommunityTab =
      rawCommunityTab && VALID_COMMUNITY_TABS.has(rawCommunityTab)
        ? rawCommunityTab
        : 'feed';

    if (postId && /^[1-9]\d{0,18}$/.test(postId)) {
      return {
        name: 'communities',
        tab: validCommunityTab,
        selectedCommunityId: validCommunityId,
        postId,
      };
    }
    if (validCommunityId) {
      return {
        name: 'communities',
        tab: validCommunityTab,
        selectedCommunityId: validCommunityId,
      };
    }
    const page = params.get('page')?.trim();
    if (page === 'communities') {
      const dirFilter = params.get('dirFilter')?.trim();
      return {
        name: 'communities',
        tab: validCommunityTab,
        dirFilter:
          dirFilter === 'author' || dirFilter === 'kdc' ? dirFilter : undefined,
      };
    }
    if (page === 'my-library') {
      const rawMlTab = params.get('mltab')?.trim() as MyLibraryTab | undefined;
      const validMlTab =
        rawMlTab && VALID_MY_LIBRARY_TABS.has(rawMlTab) ? rawMlTab : 'overview';
      return { name: 'my-library', tab: validMlTab };
    }
    if (page === 'reading-logs') return { name: 'reading-logs' };
    if (page === 'wrapped') return { name: 'wrapped' };
    if (page === 'libraries') return { name: 'libraries' };
    if (page === 'services') {
      const section = params.get('section')?.trim() as AppRoute extends { name: 'services' } ? AppRoute['section'] : never;
      return { name: 'services', section: (section || undefined) as Extract<AppRoute, { name: 'services' }>['section'] };
    }
    if (page === 'about') {
      const section = params.get('section')?.trim();
      return { name: 'about', section: (section || undefined) as Extract<AppRoute, { name: 'about' }>['section'] };
    }
    if (page === 'notices') {
      const ntab = params.get('ntab')?.trim();
      return { name: 'notices', tab: (ntab || undefined) as Extract<AppRoute, { name: 'notices' }>['tab'] };
    }
    if (page === 'curation') {
      const curtab = params.get('curtab')?.trim();
      return { name: 'curation', tab: (curtab || undefined) as Extract<AppRoute, { name: 'curation' }>['tab'] };
    }
    if (page === 'programs') {
      const view = params.get('view')?.trim();
      return { name: 'programs', view: view === 'calendar' ? 'calendar' : view === 'list' ? 'list' : undefined };
    }
    if (page === 'explore') {
      const common = parseExploreSearchCommonParams(params);
      const query = params.get('q') ?? undefined;
      return {
        name: 'explore',
        ...common,
        query,
      };
    }
    if (page === 'search') {
      const common = parseExploreSearchCommonParams(params);
      const rawScope = params.get('scope')?.trim() as SearchScopeType | undefined;
      const scope = rawScope && VALID_SEARCH_SCOPES.has(rawScope) ? rawScope : 'all';
      const query = params.get('q') ?? '';
      return {
        name: 'search',
        query,
        scope,
        ...common,
      };
    }
    if (page === 'book') {
      const isbn = params.get('isbn')?.trim();
      if (isbn) {
        return {
          name: 'book',
          bookId: isbnToNumericId(isbn),
          isbn,
        };
      }
      const bookIdStr = params.get('bookId')?.trim();
      if (bookIdStr && /^[1-9]\d{0,15}$/.test(bookIdStr)) {
        return {
          name: 'book',
          bookId: Number(bookIdStr),
        };
      }
      return { name: 'book', bookId: 0 };
    }
    if (page === 'author') {
      const authorIdStr = params.get('authorId')?.trim();
      if (authorIdStr && /^[1-9]\d{0,15}$/.test(authorIdStr)) {
        return {
          name: 'author',
          authorId: Number(authorIdStr),
        };
      }
      return { name: 'author', authorId: 0 };
    }
    if (page === 'legal') {
      const rawDoc = (params.get('section')?.trim() || params.get('doc')?.trim()) as
        | LegalDocType
        | undefined;
      const doc = rawDoc && VALID_LEGAL_DOCS.has(rawDoc) ? rawDoc : 'privacy';
      return { name: 'legal', doc };
    }
    if (page === 'admin') return { name: 'admin' };
    if (page === 'sitemap') return { name: 'sitemap' };
  } catch {
    // ignore URL parse error
  }
  return { name: 'home' };
}

export default function App() {
  const mainScrollRef = useRef<HTMLDivElement>(null);

  const [route, setRoute] = useState<AppRoute>(() => parseInitialRouteFromLocation());
  const [searchQuery, setSearchQuery] = useState(() => {
    const initial = parseInitialRouteFromLocation();
    if (initial.name === 'search') {
      return !initial.scope || initial.scope === 'all' ? initial.query : '';
    }
    if (initial.name === 'explore') {
      return initial.query ?? '';
    }
    return '';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem('central-library-theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('central-library-theme', theme);
    } catch {
      // ignore storage failure
    }
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const [currentUser, setCurrentUser] = useState<MemberProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [authors, setAuthors] = useState<Author[]>(MOCK_AUTHORS);
  const [books, setBooks] = useState<Book[]>(MOCK_BOOKS);
  const [myLibraries, setMyLibraries] = useState<LibraryCollection[]>([]);
  const [myLibrariesTotal, setMyLibrariesTotal] = useState(0);
  const [myLibrariesPage, setMyLibrariesPage] = useState(1);
  const [myLibrariesTotalPages, setMyLibrariesTotalPages] = useState(1);
  const [loadingMoreMyLibraries, setLoadingMoreMyLibraries] = useState(false);

  const [savedLibraries, setSavedLibraries] = useState<LibraryCollection[]>([]);
  const [savedLibrariesTotal, setSavedLibrariesTotal] = useState(0);
  const [savedLibrariesPage, setSavedLibrariesPage] = useState(1);
  const [savedLibrariesTotalPages, setSavedLibrariesTotalPages] = useState(1);
  const [loadingMoreSavedLibraries, setLoadingMoreSavedLibraries] = useState(false);

  const [loadingMyLibraries, setLoadingMyLibraries] = useState(false);
  const [loans, setLoans] = useState<LoanRecord[]>([]);
  const [loansTotal, setLoansTotal] = useState(0);
  const [loansActiveCount, setLoansActiveCount] = useState(0);
  const [reservations, setReservations] =
    useState<BookReservation[]>(MOCK_RESERVATIONS);
  const [hopeRequests, setHopeRequests] =
    useState<HopeBookRequest[]>(MOCK_HOPE_REQUESTS);
  const [readingLogs, setReadingLogs] = useState<ReadingLog[]>([]);
  const [readingLogsTotal, setReadingLogsTotal] = useState(0);

  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup' | null>(
    null
  );
  const [createLibraryOpen, setCreateLibraryOpen] = useState(false);
  const [bookToAddLibrary, setBookToAddLibrary] = useState<Book | null>(null);
  const [pendingBookForCreate, setPendingBookForCreate] = useState<Book | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const mergeAuthorsIntoCatalog = (incoming: Author[] | undefined) => {
    if (!incoming || incoming.length === 0) return;
    setAuthors((prev) => {
      const next = [...prev];
      for (const item of incoming) {
        const idx = next.findIndex((a) => a.authorId === item.authorId);
        if (idx === -1) next.push(item);
        else next[idx] = { ...next[idx], ...item };
      }
      return next;
    });
  };

  const mergeBooksIntoCatalog = useCallback((incoming: (Book | undefined)[]) => {
    const valid = incoming.filter((b): b is Book => Boolean(b && b.isbn));
    if (valid.length === 0) return;
    setBooks((prev) => {
      const byIsbn = new Set(prev.map((b) => b.isbn));
      const additions = valid.filter((b) => !byIsbn.has(b.isbn));
      if (additions.length === 0) return prev;
      return [...prev, ...additions];
    });
  }, []);

  const clearMemberPersonalData = useCallback(() => {
    setMyLibraries([]);
    setMyLibrariesTotal(0);
    setMyLibrariesPage(1);
    setMyLibrariesTotalPages(1);
    setLoadingMoreMyLibraries(false);
    setSavedLibraries([]);
    setSavedLibrariesTotal(0);
    setSavedLibrariesPage(1);
    setSavedLibrariesTotalPages(1);
    setLoadingMoreSavedLibraries(false);
    setReadingLogs([]);
    setReadingLogsTotal(0);
    setLoans([]);
    setLoansTotal(0);
    setLoansActiveCount(0);
    setLoadingMyLibraries(false);
  }, []);

  const refreshMemberPersonalData = useCallback(
    async (memberId: number, signal?: AbortSignal) => {
      setLoadingMyLibraries(true);
      try {
        const [myLibsRes, savedLibsRes, logsRes, loansRes] = await Promise.allSettled([
          fetchMyLibrariesApi({ page: 1, limit: SIDEBAR_LIBRARY_PAGE_SIZE }, signal),
          fetchSavedLibrariesApi({ page: 1, limit: SIDEBAR_LIBRARY_PAGE_SIZE }, signal),
          fetchMyReadingLogsApi({ page: 1, limit: SUMMARY_ACTIVITY_PAGE_SIZE }, signal),
          fetchMyLoansReadOnlyApi({ page: 1, limit: SUMMARY_ACTIVITY_PAGE_SIZE }, signal),
        ]);
        if (signal?.aborted) return;

        if (myLibsRes.status === 'fulfilled') {
          setMyLibraries(myLibsRes.value.items);
          setMyLibrariesTotal(myLibsRes.value.total);
          setMyLibrariesPage(myLibsRes.value.page);
          setMyLibrariesTotalPages(myLibsRes.value.totalPages);
        }
        if (savedLibsRes.status === 'fulfilled') {
          const savedItems = savedLibsRes.value.items;
          setSavedLibraries(savedItems);
          setSavedLibrariesTotal(savedLibsRes.value.total);
          setSavedLibrariesPage(savedLibsRes.value.page);
          setSavedLibrariesTotalPages(savedLibsRes.value.totalPages);
          setCurrentUser((prev) =>
            prev && prev.memberId === memberId
              ? { ...prev, savedLibraryIds: savedItems.map((l) => l.libraryId) }
              : prev
          );
        }
        if (logsRes.status === 'fulfilled') {
          setReadingLogs(logsRes.value.items);
          setReadingLogsTotal(logsRes.value.total);
          mergeBooksIntoCatalog(logsRes.value.items.map((l) => l.book));
        }
        if (loansRes.status === 'fulfilled') {
          setLoans(loansRes.value.items);
          setLoansTotal(loansRes.value.total);
          setLoansActiveCount(loansRes.value.activeCount);
          mergeBooksIntoCatalog(loansRes.value.items.map((l) => l.book));
        }
      } finally {
        if (!signal?.aborted) setLoadingMyLibraries(false);
      }
    },
    [mergeBooksIntoCatalog]
  );

  const handleLoadMoreMyLibraries = useCallback(async () => {
    if (!currentUser || loadingMoreMyLibraries || myLibrariesPage >= myLibrariesTotalPages) {
      return;
    }
    const targetMemberId = currentUser.memberId;
    const nextPage = myLibrariesPage + 1;
    setLoadingMoreMyLibraries(true);
    try {
      const res = await fetchMyLibrariesApi({
        page: nextPage,
        limit: SIDEBAR_LIBRARY_PAGE_SIZE,
      });
      setMyLibraries((prev) =>
        mergePaginatedItemsByKey(prev, res.items, (item) => item.libraryId)
      );
      setMyLibrariesTotal(res.total);
      setMyLibrariesPage(res.page);
      setMyLibrariesTotalPages(res.totalPages);
    } catch (err) {
      if (currentUser.memberId === targetMemberId) {
        setToastMessage(getFriendlyApiErrorMessage(err));
      }
    } finally {
      setLoadingMoreMyLibraries(false);
    }
  }, [currentUser, loadingMoreMyLibraries, myLibrariesPage, myLibrariesTotalPages]);

  const handleLoadMoreSavedLibraries = useCallback(async () => {
    if (
      !currentUser ||
      loadingMoreSavedLibraries ||
      savedLibrariesPage >= savedLibrariesTotalPages
    ) {
      return;
    }
    const targetMemberId = currentUser.memberId;
    const nextPage = savedLibrariesPage + 1;
    setLoadingMoreSavedLibraries(true);
    try {
      const res = await fetchSavedLibrariesApi({
        page: nextPage,
        limit: SIDEBAR_LIBRARY_PAGE_SIZE,
      });
      setSavedLibraries((prev) =>
        mergePaginatedItemsByKey(prev, res.items, (item) => item.libraryId)
      );
      setSavedLibrariesTotal(res.total);
      setSavedLibrariesPage(res.page);
      setSavedLibrariesTotalPages(res.totalPages);
      setCurrentUser((prev) => {
        if (!prev || prev.memberId !== targetMemberId) return prev;
        const mergedIds = Array.from(
          new Set([...prev.savedLibraryIds, ...res.items.map((l) => l.libraryId)])
        );
        return { ...prev, savedLibraryIds: mergedIds };
      });
    } catch (err) {
      if (currentUser.memberId === targetMemberId) {
        setToastMessage(getFriendlyApiErrorMessage(err));
      }
    } finally {
      setLoadingMoreSavedLibraries(false);
    }
  }, [
    currentUser,
    loadingMoreSavedLibraries,
    savedLibrariesPage,
    savedLibrariesTotalPages,
  ]);

  const refreshMemberLogsOnly = useCallback(async () => {
    if (!currentUser) return;
    try {
      const logsRes = await fetchMyReadingLogsApi({
        page: 1,
        limit: SUMMARY_ACTIVITY_PAGE_SIZE,
      });
      setReadingLogs(logsRes.items);
      setReadingLogsTotal(logsRes.total);
      mergeBooksIntoCatalog(logsRes.items.map((l) => l.book));
    } catch {
      // ignore transient refresh failure
    }
  }, [currentUser, mergeBooksIntoCatalog]);

  useEffect(() => {
    const controller = new AbortController();
    setAuthLoading(true);
    fetchCurrentAuthMemberApi(controller.signal)
      .then((member) => {
        setCurrentUser(member);
        if (member?.favoriteAuthors) {
          mergeAuthorsIntoCatalog(member.favoriteAuthors);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCurrentUser(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setAuthLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    clearMemberPersonalData();
    if (!currentUser) {
      return;
    }
    const controller = new AbortController();
    void refreshMemberPersonalData(currentUser.memberId, controller.signal);
    return () => controller.abort();
  }, [currentUser?.memberId, clearMemberPersonalData, refreshMemberPersonalData]);

  const notify = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseInitialRouteFromLocation();
      setRoute(parsed);
      if (parsed.name === 'search') {
        setSearchQuery(!parsed.scope || parsed.scope === 'all' ? parsed.query : '');
      } else if (parsed.name === 'explore') {
        setSearchQuery(parsed.query ?? '');
      } else if (parsed.name === 'home') {
        setSearchQuery('');
      }
      mainScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const syncUrlWithoutPush = useCallback((targetRoute: AppRoute) => {
    try {
      const nextUrl = buildUrlForRoute(targetRoute);
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (currentUrl !== nextUrl) {
        window.history.replaceState(null, '', nextUrl);
      }
    } catch {
      // ignore history errors
    }
  }, []);

  const navigate = (nextRoute: AppRoute) => {
    let resolvedRoute = nextRoute;
    if (nextRoute.name === 'book' && !nextRoute.isbn) {
      const matched = books.find((b) => b.bookId === nextRoute.bookId);
      if (matched?.isRealData && matched.isbn) {
        resolvedRoute = { ...nextRoute, isbn: matched.isbn };
      }
    }
    const isSamePageTabSwitch =
      route.name === 'my-library' && resolvedRoute.name === 'my-library';
    setRoute(resolvedRoute);
    if (resolvedRoute.name === 'search') {
      setSearchQuery(
        !resolvedRoute.scope || resolvedRoute.scope === 'all'
          ? resolvedRoute.query
          : ''
      );
    } else if (resolvedRoute.name === 'explore' && resolvedRoute.query !== undefined) {
      setSearchQuery(resolvedRoute.query);
    } else if (resolvedRoute.name === 'home') {
      setSearchQuery('');
    }
    try {
      const nextUrl = buildUrlForRoute(resolvedRoute);
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (currentUrl !== nextUrl) {
        window.history.pushState(null, '', nextUrl);
      }
    } catch {
      // ignore history errors
    }
    if (!isSamePageTabSwitch) {
      mainScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleRegisterLoadedBook = (loadedBook: Book) => {
    setBooks((prev) => {
      const idx = prev.findIndex(
        (b) => b.isbn === loadedBook.isbn || b.bookId === loadedBook.bookId
      );
      if (idx === -1) return [...prev, loadedBook];
      const existing = prev[idx];
      const isSameBookData =
        existing.isbn === loadedBook.isbn &&
        existing.title === loadedBook.title &&
        existing.publisher === loadedBook.publisher &&
        existing.publishYear === loadedBook.publishYear &&
        existing.kdcCode === loadedBook.kdcCode &&
        existing.kdcName === loadedBook.kdcName &&
        existing.kdcDetail === loadedBook.kdcDetail &&
        existing.copyCount === loadedBook.copyCount &&
        existing.loanCount === loadedBook.loanCount &&
        existing.isRealData === loadedBook.isRealData &&
        existing.authorNames.length === loadedBook.authorNames.length &&
        existing.authorNames.every((name, i) => name === loadedBook.authorNames[i]);
      if (isSameBookData) {
        return prev;
      }
      const next = [...prev];
      next[idx] = { ...existing, ...loadedBook };
      return next;
    });
  };

  const handleRegisterLoadedAuthor = (loadedAuthor: Author) => {
    setAuthors((prev) => {
      const idx = prev.findIndex((a) => a.authorId === loadedAuthor.authorId);
      if (idx === -1) return [...prev, loadedAuthor];
      const existing = prev[idx];
      if (
        existing.name === loadedAuthor.name &&
        existing.canonicalAuthorId === loadedAuthor.canonicalAuthorId &&
        existing.bookCount === loadedAuthor.bookCount &&
        existing.totalLoans === loadedAuthor.totalLoans &&
        existing.isRealData === loadedAuthor.isRealData
      ) {
        return prev;
      }
      const next = [...prev];
      next[idx] = { ...existing, ...loadedAuthor };
      return next;
    });
  };

  const handleLogin = async (payload: {
    email: string;
    password: string;
    rememberMe: boolean;
  }) => {
    const member = await loginAuthMemberApi(payload);
    setCurrentUser(member);
    mergeAuthorsIntoCatalog(member.favoriteAuthors);
    setAuthModalMode(null);
    notify(`${member.nickname}님, 환영합니다.`);
  };

  const handleRegister = async (payload: {
    email: string;
    password: string;
    passwordConfirm: string;
    nickname: string;
    ageGroup: RegisterAgeGroup;
  }) => {
    const member = await registerAuthMemberApi(payload);
    setCurrentUser(member);
    setAuthModalMode(null);
    notify(`${member.nickname}님, 회원가입이 완료되었습니다!`);
  };

  const handleLogout = async () => {
    try {
      await logoutAuthMemberApi();
    } catch {
      // Clear client state even if session already expired
    }
    setCurrentUser(null);
    clearMemberPersonalData();
    setBookToAddLibrary(null);
    setPendingBookForCreate(null);
    setCreateLibraryOpen(false);
    notify('로그아웃되었습니다.');
  };

  const handleCompleteOnboarding = async (authorIds: number[]) => {
    const saved = await saveMyFavoriteAuthorsApi(authorIds, {
      completeOnboarding: true,
    });
    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            favoriteAuthorIds: saved.favoriteAuthorIds,
            favoriteAuthors: saved.favoriteAuthors,
            onboardingCompleted: saved.onboardingCompleted,
          }
        : prev
    );
    mergeAuthorsIntoCatalog(saved.favoriteAuthors);
    notify(
      saved.favoriteAuthorIds.length > 0
        ? `선호 작가 ${saved.favoriteAuthorIds.length}명이 저장되었습니다.`
        : '선호 작가 설정을 완료했습니다.'
    );
  };

  const handleSkipOnboarding = async () => {
    const saved = await completeMyOnboardingApi({ skip: true });
    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            favoriteAuthorIds: saved.favoriteAuthorIds,
            favoriteAuthors: saved.favoriteAuthors,
            onboardingCompleted: saved.onboardingCompleted,
          }
        : prev
    );
    notify('선호 작가 선택을 건너뛰었습니다.');
  };

  const handleUpdateFavoriteAuthors = async (authorIds: number[]) => {
    const saved = await saveMyFavoriteAuthorsApi(authorIds);
    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            favoriteAuthorIds: saved.favoriteAuthorIds,
            favoriteAuthors: saved.favoriteAuthors,
            onboardingCompleted: saved.onboardingCompleted,
          }
        : prev
    );
    mergeAuthorsIntoCatalog(saved.favoriteAuthors);
    notify('선호 작가가 저장되었습니다.');
  };

  const handleQuickAddLibrary = (book: Book) => {
    if (!currentUser) {
      setAuthModalMode('login');
      return;
    }
    setBookToAddLibrary(book);
  };

  const handleCreateLibrary = async (
    title: string,
    description: string,
    isPublic: boolean
  ) => {
    if (!currentUser) return;
    const created = await createMyLibraryApi({
      title,
      description,
      isPublic,
      initialIsbn13: pendingBookForCreate?.isbn,
    });
    setMyLibraries((prev) => [created, ...prev.filter((l) => l.libraryId !== created.libraryId)]);
    setMyLibrariesTotal((prev) => prev + 1);
    setPendingBookForCreate(null);
    setBookToAddLibrary(null);
    navigate({ name: 'library', libraryId: created.libraryId });
    notify(`‘${created.title}’ 라이브러리를 생성했습니다.`);
  };

  const handleToggleBookInLibrary = async (
    libraryId: string,
    book: Book,
    currentlyExists: boolean
  ) => {
    const updated = currentlyExists
      ? await removeBookFromMyLibraryApi(libraryId, book.isbn)
      : await addBookToMyLibraryApi(libraryId, book.isbn);
    setMyLibraries((prev) =>
      prev.map((lib) => (lib.libraryId === libraryId ? updated : lib))
    );
    notify(
      currentlyExists
        ? `‘${updated.title}’에서 도서를 제거했습니다.`
        : `‘${updated.title}’에 도서를 추가했습니다.`
    );
  };

  const handleToggleFavoriteAuthor = (authorId: number) => {
    if (!currentUser) {
      setAuthModalMode('login');
      return;
    }
    const matchedAuthor = authors.find((a) => a.authorId === authorId);
    const canonicalId = matchedAuthor?.canonicalAuthorId ?? authorId;
    const isFav = currentUser.favoriteAuthorIds.includes(canonicalId);

    if (!isFav && currentUser.favoriteAuthorIds.length >= 3) {
      notify('선호 작가는 최대 3명까지 등록할 수 있습니다.');
      return;
    }

    const nextIds = isFav
      ? currentUser.favoriteAuthorIds.filter((id) => id !== canonicalId)
      : [...currentUser.favoriteAuthorIds, canonicalId];

    void saveMyFavoriteAuthorsApi(nextIds)
      .then((saved) => {
        setCurrentUser((prev) =>
          prev
            ? {
                ...prev,
                favoriteAuthorIds: saved.favoriteAuthorIds,
                favoriteAuthors: saved.favoriteAuthors,
                onboardingCompleted: saved.onboardingCompleted,
              }
            : prev
        );
        mergeAuthorsIntoCatalog(saved.favoriteAuthors);
        notify(isFav ? '선호 작가에서 해제했습니다.' : '선호 작가로 등록했습니다.');
      })
      .catch((err) => {
        notify(getFriendlyApiErrorMessage(err));
      });
  };

  const handleToggleWishlist = (bookId: number) => {
    if (!currentUser) {
      setAuthModalMode('login');
      return;
    }
    const exists = currentUser.wishlistBookIds.includes(bookId);
    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            wishlistBookIds: exists
              ? prev.wishlistBookIds.filter((id) => id !== bookId)
              : [...prev.wishlistBookIds, bookId],
          }
        : prev
    );
    notify(exists ? '관심 도서에서 해제했습니다.' : '관심 도서에 담았습니다.');
  };

  // Loans are strictly read-only in TiDB Cloud (`loans` table)

  const handleCancelReservation = (reservationId: number) => {
    setReservations((prev) =>
      prev.filter((r) => r.reservationId !== reservationId)
    );
    notify('도서 예약이 취소되었습니다. (시연)');
  };

  const handleSubmitHopeBook = (payload: {
    title: string;
    author: string;
    publisher: string;
    isbn: string;
    reason: string;
  }) => {
    if (!currentUser) return;
    const newReq: HopeBookRequest = {
      requestId: Math.max(0, ...hopeRequests.map((h) => h.requestId)) + 1,
      memberId: currentUser.memberId,
      title: payload.title,
      author: payload.author,
      publisher: payload.publisher,
      isbn: payload.isbn,
      reason: payload.reason,
      requestedAt: '2026-12-06',
      status: '접수(시연)',
    };
    setHopeRequests((prev) => [newReq, ...prev]);
    notify('희망도서 신청이 접수되었습니다. (시연)');
  };

  const handleToggleApplyProgram = (programId: number) => {
    if (!currentUser) {
      setAuthModalMode('login');
      return;
    }
    const applied = currentUser.appliedProgramIds.includes(programId);
    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            appliedProgramIds: applied
              ? prev.appliedProgramIds.filter((id) => id !== programId)
              : [...prev.appliedProgramIds, programId],
          }
        : prev
    );
    notify(
      applied
        ? '프로그램 신청을 취소했습니다. (시연)'
        : '독서문화 프로그램 신청이 완료되었습니다. (시연)'
    );
  };

  const handleCreateReadingLogFromDetail = async (payload: {
    isbn13: string;
    readingDate: string;
    readingSource: ReadingSource;
  }) => {
    const created = await createMyReadingLogApi(payload);
    setReadingLogs((prev) => [created, ...prev]);
    setReadingLogsTotal((prev) => prev + 1);
    mergeBooksIntoCatalog([created.book]);
    notify('독서 기록이 등록되었습니다.');
  };

  const renderMainContent = () => {
    switch (route.name) {
      case 'home':
        return (
          <HomePage
            currentUser={currentUser}
            books={books}
            authors={authors}
            libraries={myLibraries}
            onNavigate={navigate}
            onQuickAddLibrary={handleQuickAddLibrary}
          />
        );
      case 'about':
        return <AboutPage initialSection={route.section} onNavigate={navigate} />;
      case 'explore':
        return (
          <ExploreAndSearchPage
            mode="explore"
            initialKdc={route.kdc}
            initialTab={route.tab}
            initialOpenDetailed={route.openDetailed}
            initialTitleFilter={route.title}
            initialAuthorFilter={route.author}
            initialPublisherFilter={route.publisher}
            initialIsbnFilter={route.isbn}
            initialSort={route.sort}
            initialAuthorSort={route.authorSort}
            initialPage={route.page}
            initialAuthorPage={route.authorPage}
            query={searchQuery}
            currentUser={currentUser}
            books={books}
            authors={authors}
            libraries={myLibraries}
            onNavigate={navigate}
            onSyncSearchUrl={syncUrlWithoutPush}
            onQuickAddLibrary={handleQuickAddLibrary}
          />
        );
      case 'search':
        return (
          <ExploreAndSearchPage
            mode="search"
            initialKdc={route.kdc}
            initialTab={route.tab}
            initialOpenDetailed={route.openDetailed}
            initialScope={route.scope}
            initialTitleFilter={route.title}
            initialAuthorFilter={route.author}
            initialPublisherFilter={route.publisher}
            initialIsbnFilter={route.isbn}
            initialSort={route.sort}
            initialAuthorSort={route.authorSort}
            initialPage={route.page}
            initialAuthorPage={route.authorPage}
            query={route.query}
            currentUser={currentUser}
            books={books}
            authors={authors}
            libraries={myLibraries}
            onNavigate={navigate}
            onSyncSearchUrl={syncUrlWithoutPush}
            onQuickAddLibrary={handleQuickAddLibrary}
          />
        );
      case 'curation':
        return (
          <CurationPage
            initialTab={route.tab}
            initialCurationId={route.curationId}
            currentUser={currentUser}
            books={books}
            authors={authors}
            onNavigate={navigate}
            onQuickAddLibrary={handleQuickAddLibrary}
            onOpenAuth={(mode) => setAuthModalMode(mode)}
          />
        );
      case 'services':
        return (
          <ServicesPage
            initialSection={route.section}
            currentUser={currentUser}
            hopeRequests={hopeRequests}
            onNavigate={navigate}
            onSubmitHopeBook={handleSubmitHopeBook}
            onOpenAuth={(mode) => setAuthModalMode(mode)}
          />
        );
      case 'programs':
        return (
          <ProgramsPage
            initialCategory={route.category}
            initialProgramId={route.programId}
            initialView={route.view}
            currentUser={currentUser}
            onNavigate={navigate}
            onToggleApplyProgram={handleToggleApplyProgram}
            onOpenAuth={(mode) => setAuthModalMode(mode)}
          />
        );
      case 'notices':
        return (
          <NoticesPage
            initialTab={route.tab}
            initialNoticeId={route.noticeId}
            onNavigate={navigate}
          />
        );
      case 'book': {
        const book = books.find((b) =>
          route.isbn ? b.isbn === route.isbn : b.bookId === route.bookId
        );
        return (
          <BookDetailPage
            isbn={route.isbn}
            book={book}
            books={books}
            authors={authors}
            currentUser={currentUser}
            onNavigate={navigate}
            onQuickAddLibrary={handleQuickAddLibrary}
            onToggleWishlist={handleToggleWishlist}
            onCreateReadingLog={handleCreateReadingLogFromDetail}
            onRequireLogin={() => setAuthModalMode('login')}
            onBookLoaded={handleRegisterLoadedBook}
          />
        );
      }
      case 'author': {
        const fallbackAuthor = authors.find(
          (a) => a.authorId === route.authorId
        );
        return (
          <AuthorDetailPage
            authorId={route.authorId}
            fallbackAuthor={fallbackAuthor}
            books={books}
            authors={authors}
            currentUser={currentUser}
            onNavigate={navigate}
            onToggleFavoriteAuthor={handleToggleFavoriteAuthor}
            onQuickAddLibrary={handleQuickAddLibrary}
            onAuthorLoaded={handleRegisterLoadedAuthor}
          />
        );
      }
      case 'libraries':
        return (
          <LibrariesOverviewPage
            myLibraries={myLibraries}
            myLibrariesTotal={myLibrariesTotal}
            hasMoreMyLibraries={myLibraries.length < myLibrariesTotal}
            loadingMoreMyLibraries={loadingMoreMyLibraries}
            onLoadMoreMyLibraries={() => void handleLoadMoreMyLibraries()}
            savedLibraries={savedLibraries}
            savedLibrariesTotal={savedLibrariesTotal}
            hasMoreSavedLibraries={savedLibraries.length < savedLibrariesTotal}
            loadingMoreSavedLibraries={loadingMoreSavedLibraries}
            onLoadMoreSavedLibraries={() => void handleLoadMoreSavedLibraries()}
            loadingPersonal={loadingMyLibraries}
            books={books}
            currentUser={currentUser}
            onNavigate={navigate}
            onOpenCreateLibrary={() => {
              if (!currentUser) {
                setAuthModalMode('login');
              } else {
                setPendingBookForCreate(null);
                setCreateLibraryOpen(true);
              }
            }}
          />
        );
      case 'library':
        return (
          <LibraryDetailPage
            libraryId={route.libraryId}
            books={books}
            currentUser={currentUser}
            onNavigate={navigate}
            onRequireLogin={() => setAuthModalMode('login')}
            onLibraryUpdated={(updated) => {
              setMyLibraries((prev) =>
                prev.map((l) => (l.libraryId === updated.libraryId ? updated : l))
              );
              setSavedLibraries((prev) => {
                if (!updated.isPublic) {
                  const hadSaved = prev.some((l) => l.libraryId === updated.libraryId);
                  if (hadSaved) {
                    setSavedLibrariesTotal((t) => Math.max(0, t - 1));
                  }
                  return prev.filter((l) => l.libraryId !== updated.libraryId);
                }
                return prev.map((l) =>
                  l.libraryId === updated.libraryId ? updated : l
                );
              });
              if (!updated.isPublic) {
                setCurrentUser((prev) =>
                  prev
                    ? {
                        ...prev,
                        savedLibraryIds: prev.savedLibraryIds.filter(
                          (id) => id !== updated.libraryId
                        ),
                      }
                    : prev
                );
              }
            }}
            onLibraryDeleted={(deletedId) => {
              setMyLibraries((prev) => {
                const existed = prev.some((l) => l.libraryId === deletedId);
                if (existed) {
                  setMyLibrariesTotal((t) => Math.max(0, t - 1));
                }
                return prev.filter((l) => l.libraryId !== deletedId);
              });
              setSavedLibraries((prev) => {
                const existed = prev.some((l) => l.libraryId === deletedId);
                if (existed) {
                  setSavedLibrariesTotal((t) => Math.max(0, t - 1));
                }
                return prev.filter((l) => l.libraryId !== deletedId);
              });
              setCurrentUser((prev) =>
                prev
                  ? {
                      ...prev,
                      savedLibraryIds: prev.savedLibraryIds.filter((id) => id !== deletedId),
                    }
                  : prev
              );
            }}
            onLibrarySavedChanged={() => {
              if (currentUser) {
                void fetchSavedLibrariesApi({ page: 1, limit: SIDEBAR_LIBRARY_PAGE_SIZE })
                  .then((res) => {
                    setSavedLibraries(res.items);
                    setSavedLibrariesTotal(res.total);
                    setSavedLibrariesPage(res.page);
                    setSavedLibrariesTotalPages(res.totalPages);
                    setCurrentUser((prev) =>
                      prev
                        ? { ...prev, savedLibraryIds: res.items.map((l) => l.libraryId) }
                        : prev
                    );
                  })
                  .catch(() => {});
              }
            }}
            onNotify={notify}
          />
        );
      case 'communities':
        return (
          <CommunitiesPage
            initialTab={route.tab}
            initialDirFilter={route.dirFilter}
            initialCommunityId={route.selectedCommunityId}
            initialPostId={route.postId}
            currentUser={currentUser}
            authors={authors}
            onNavigate={navigate}
            onRequireLogin={() => setAuthModalMode('login')}
            onNotify={notify}
          />
        );
      case 'my-library':
        return (
          <MyLibraryPage
            initialTab={route.tab}
            currentUser={currentUser}
            authLoading={authLoading}
            authors={authors}
            books={books}
            libraries={myLibraries}
            myLibrariesTotal={myLibrariesTotal}
            hasMoreMyLibraries={myLibraries.length < myLibrariesTotal}
            loadingMoreMyLibraries={loadingMoreMyLibraries}
            onLoadMoreMyLibraries={() => void handleLoadMoreMyLibraries()}
            savedLibraries={savedLibraries}
            savedLibrariesTotal={savedLibrariesTotal}
            hasMoreSavedLibraries={savedLibraries.length < savedLibrariesTotal}
            loadingMoreSavedLibraries={loadingMoreSavedLibraries}
            onLoadMoreSavedLibraries={() => void handleLoadMoreSavedLibraries()}
            loans={loans}
            loansTotal={loansTotal}
            loansActiveCount={loansActiveCount}
            reservations={reservations}
            hopeRequests={hopeRequests}
            readingLogs={readingLogs}
            readingLogsTotal={readingLogsTotal}
            onNavigate={navigate}
            onQuickAddLibrary={handleQuickAddLibrary}
            onCancelReservation={handleCancelReservation}
            onToggleWishlist={handleToggleWishlist}
            onToggleApplyProgram={handleToggleApplyProgram}
            onUpdateProfile={(nickname, ageGroup) => {
              if (!currentUser) return;
              setCurrentUser((prev) =>
                prev ? { ...prev, nickname, ageGroup } : prev
              );
              notify('회원 정보가 업데이트되었습니다.');
            }}
            onUpdateFavoriteAuthors={handleUpdateFavoriteAuthors}
            onOpenCreateLibrary={() => {
              setPendingBookForCreate(null);
              setCreateLibraryOpen(true);
            }}
            onOpenAuth={(mode) => setAuthModalMode(mode)}
          />
        );
      case 'reading-logs':
        return (
          <ReadingLogsPage
            currentUser={currentUser}
            onNavigate={navigate}
            onOpenAuth={(mode) => setAuthModalMode(mode)}
            onLogsChanged={() => void refreshMemberLogsOnly()}
            onNotify={notify}
          />
        );
      case 'wrapped':
        return (
          <LibraryWrappedPage
            currentUser={currentUser}
            authLoading={authLoading}
            refreshSignal={readingLogsTotal + loansTotal}
            onNavigate={navigate}
            onOpenAuth={(mode) => setAuthModalMode(mode)}
          />
        );
      case 'sitemap':
        return (
          <SitemapPage
            onNavigate={navigate}
            onOpenAuth={(mode) => setAuthModalMode(mode)}
          />
        );
      case 'legal':
        return <LegalDocPage docKey={route.doc} onNavigate={navigate} />;
      case 'admin':
        return (
          <AdminDashboardPage
            currentUser={currentUser}
            authLoading={authLoading}
            onNavigate={navigate}
            onOpenAuth={(mode) => setAuthModalMode(mode)}
            onNotify={notify}
          />
        );
    }
  };

  const showDesktopSidebar =
    route.name === 'my-library' ||
    route.name === 'reading-logs' ||
    route.name === 'libraries' ||
    route.name === 'library';

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#F5F7FA] text-[#334155] dark:bg-[#080808] dark:text-[#F5F5F5]">
      <TopHeader
        currentRoute={route}
        searchQuery={searchQuery}
        currentUser={currentUser}
        authLoading={authLoading}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onNavigate={navigate}
        onSearchChange={setSearchQuery}
        onOpenAuth={(mode) => setAuthModalMode(mode)}
        onLogout={() => void handleLogout()}
        onToggleMobileMenu={() => setMobileMenuOpen(true)}
      />

      {/* Conditional sidebar workspace (personal library/logs) vs full-width civic layout */}
      <div
        className={
          showDesktopSidebar
            ? 'mx-auto flex w-full max-w-[1440px] flex-1 min-h-0 gap-4 px-3 sm:px-6 py-3 short:py-2'
            : 'flex flex-1 min-h-0 w-full'
        }
      >
        <LeftSidebar
          showDesktop={showDesktopSidebar}
          currentRoute={route}
          currentUser={currentUser}
          libraries={myLibraries}
          myLibrariesTotal={myLibrariesTotal}
          hasMoreMyLibraries={myLibraries.length < myLibrariesTotal}
          loadingMoreMyLibraries={loadingMoreMyLibraries}
          onLoadMoreMyLibraries={() => void handleLoadMoreMyLibraries()}
          savedLibraries={savedLibraries}
          savedLibrariesTotal={savedLibrariesTotal}
          hasMoreSavedLibraries={savedLibraries.length < savedLibrariesTotal}
          loadingMoreSavedLibraries={loadingMoreSavedLibraries}
          onLoadMoreSavedLibraries={() => void handleLoadMoreSavedLibraries()}
          books={books}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onNavigate={navigate}
          onOpenCreateLibrary={() => {
            setPendingBookForCreate(null);
            setCreateLibraryOpen(true);
          }}
          onOpenAuth={(mode) => setAuthModalMode(mode)}
        />

        <main
          ref={mainScrollRef}
          className={
            showDesktopSidebar
              ? 'flex-1 min-w-0 overflow-y-auto library-scroll rounded-md border border-[#DDE4EC] bg-white px-4 sm:px-6 pt-5 pb-8 dark:border-white/10 dark:bg-[#141414]'
              : 'flex-1 min-w-0 overflow-y-auto library-scroll bg-white dark:bg-[#141414]'
          }
        >
          {showDesktopSidebar ? (
            <>
              <Breadcrumbs route={route} onNavigate={navigate} />
              {renderMainContent()}
              <LibraryFooter onNavigate={navigate} />
            </>
          ) : route.name === 'home' ? (
            <>
              {renderMainContent()}
              <LibraryFooter onNavigate={navigate} />
            </>
          ) : (
            <>
              <div className="mx-auto max-w-[1360px] px-4 sm:px-6 pt-6 pb-10">
                <Breadcrumbs route={route} onNavigate={navigate} />
                {renderMainContent()}
              </div>
              <LibraryFooter onNavigate={navigate} />
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      {authModalMode && (
        <AuthModal
          initialMode={authModalMode}
          onClose={() => setAuthModalMode(null)}
          onLogin={handleLogin}
          onRegister={handleRegister}
        />
      )}

      {currentUser && currentUser.onboardingCompleted === false && (
        <FavoriteAuthorsOnboardingModal
          currentUser={currentUser}
          onComplete={handleCompleteOnboarding}
          onSkip={handleSkipOnboarding}
          onLogout={handleLogout}
        />
      )}

      {createLibraryOpen && (
        <CreateLibraryModal
          initialBookTitle={pendingBookForCreate?.title}
          onClose={() => {
            setCreateLibraryOpen(false);
            setPendingBookForCreate(null);
          }}
          onCreate={handleCreateLibrary}
        />
      )}

      {bookToAddLibrary && (
        <AddToLibraryModal
          book={bookToAddLibrary}
          myLibraries={myLibraries}
          totalLibraries={myLibrariesTotal}
          hasMoreLibraries={myLibraries.length < myLibrariesTotal}
          loadingMoreLibraries={loadingMoreMyLibraries}
          onLoadMoreLibraries={() => void handleLoadMoreMyLibraries()}
          loadingLibraries={loadingMyLibraries}
          onClose={() => setBookToAddLibrary(null)}
          onToggleBookInLibrary={handleToggleBookInLibrary}
          onOpenCreateNew={() => {
            setPendingBookForCreate(bookToAddLibrary);
            setBookToAddLibrary(null);
            setCreateLibraryOpen(true);
          }}
        />
      )}

      {/* Quiet Toast Feedback */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-sm border border-[#183B60]/20 bg-[#183B60] px-5 py-2.5 text-xs font-bold text-white shadow-lg dark:border-white/10 dark:bg-[#C9F56A] dark:text-[#080808]">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
