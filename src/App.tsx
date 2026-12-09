import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MOCK_AUTHORS,
  MOCK_BOOKS,
  MOCK_COMMENTS,
  MOCK_COMMUNITIES,
  MOCK_HOPE_REQUESTS,
  MOCK_POSTS,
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
  CommunityPost,
  HopeBookRequest,
  LibraryCollection,
  LoanRecord,
  MemberProfile,
  PostComment,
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

function parseInitialRouteFromLocation(): AppRoute {
  try {
    const params = new URLSearchParams(window.location.search);
    const libId = params.get('libraryId')?.trim();
    if (libId && /^[1-9]\d{0,18}$/.test(libId)) {
      return { name: 'library', libraryId: libId };
    }
  } catch {
    // ignore URL parse error
  }
  return { name: 'home' };
}

export default function App() {
  const mainScrollRef = useRef<HTMLDivElement>(null);

  const [route, setRoute] = useState<AppRoute>(() => parseInitialRouteFromLocation());
  const [searchQuery, setSearchQuery] = useState('');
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
  const [communities, setCommunities] = useState(MOCK_COMMUNITIES);
  const [posts, setPosts] = useState<CommunityPost[]>(MOCK_POSTS);
  const [comments, setComments] = useState<PostComment[]>(MOCK_COMMENTS);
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

  const navigate = (nextRoute: AppRoute) => {
    setRoute(nextRoute);
    try {
      if (nextRoute.name === 'library') {
        window.history.replaceState(
          null,
          '',
          `/?libraryId=${encodeURIComponent(nextRoute.libraryId)}`
        );
      } else if (window.location.search.includes('libraryId=')) {
        window.history.replaceState(null, '', '/');
      }
    } catch {
      // ignore history errors
    }
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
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
      const next = [...prev];
      next[idx] = { ...prev[idx], ...loadedAuthor };
      return next;
    });
  };

  const handleLogin = async (payload: {
    email: string;
    password: string;
    rememberMe: boolean;
  }) => {
    const member = await loginAuthMemberApi(payload);
    setPosts((prev) => prev.map((p) => (p.isLikedByMe ? { ...p, isLikedByMe: false } : p)));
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
    setPosts((prev) => prev.map((p) => (p.isLikedByMe ? { ...p, isLikedByMe: false } : p)));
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
    setPosts((prev) => prev.map((p) => (p.isLikedByMe ? { ...p, isLikedByMe: false } : p)));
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

  const handleToggleJoinCommunity = (communityId: number) => {
    if (!currentUser) {
      setAuthModalMode('login');
      return;
    }
    const joined = currentUser.joinedCommunityIds.includes(communityId);
    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            joinedCommunityIds: joined
              ? prev.joinedCommunityIds.filter((id) => id !== communityId)
              : [...prev.joinedCommunityIds, communityId],
          }
        : prev
    );
    setCommunities((prev) =>
      prev.map((c) =>
        c.communityId === communityId
          ? { ...c, memberCount: Math.max(0, c.memberCount + (joined ? -1 : 1)) }
          : c
      )
    );
  };

  const handleCreatePost = (payload: {
    communityId: number;
    boardTag: CommunityPost['boardTag'];
    title: string;
    content: string;
    recommendedBookId?: number;
  }) => {
    if (!currentUser) return;
    const newPost: CommunityPost = {
      postId: Math.max(0, ...posts.map((p) => p.postId)) + 1,
      communityId: payload.communityId,
      memberId: currentUser.memberId,
      memberNickname: currentUser.nickname,
      boardTag: payload.boardTag,
      title: payload.title,
      content: payload.content,
      recommendedBookId: payload.recommendedBookId,
      likeCount: 0,
      createdAt: '2026-12-06',
    };
    setPosts((prev) => [newPost, ...prev]);
    notify('새 게시글이 등록되었습니다.');
  };

  const handleToggleLikePost = (postId: number) => {
    if (!currentUser) {
      setAuthModalMode('login');
      return;
    }
    setPosts((prev) =>
      prev.map((p) => {
        if (p.postId !== postId) return p;
        const nextLiked = !p.isLikedByMe;
        return {
          ...p,
          isLikedByMe: nextLiked,
          likeCount: Math.max(0, p.likeCount + (nextLiked ? 1 : -1)),
        };
      })
    );
  };

  const handleAddComment = (postId: number, content: string) => {
    if (!currentUser) return;
    const newComment: PostComment = {
      commentId: Math.max(0, ...comments.map((c) => c.commentId)) + 1,
      postId,
      memberId: currentUser.memberId,
      memberNickname: currentUser.nickname,
      content,
      createdAt: '2026-12-06',
    };
    setComments((prev) => [...prev, newComment]);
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
            communities={communities}
            posts={posts}
            comments={comments}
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
            query={searchQuery}
            currentUser={currentUser}
            books={books}
            authors={authors}
            libraries={myLibraries}
            communities={communities}
            posts={posts}
            onNavigate={navigate}
            onQuickAddLibrary={handleQuickAddLibrary}
          />
        );
      case 'search':
        return (
          <ExploreAndSearchPage
            mode="search"
            query={route.query}
            currentUser={currentUser}
            books={books}
            authors={authors}
            libraries={myLibraries}
            communities={communities}
            posts={posts}
            onNavigate={navigate}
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
            communities={communities}
            posts={posts}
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
            initialCommunityId={route.selectedCommunityId}
            initialBoardFilter={route.boardFilter}
            initialPostId={route.postId}
            currentUser={currentUser}
            communities={communities}
            posts={posts}
            comments={comments}
            authors={authors}
            books={books}
            onNavigate={navigate}
            onToggleJoinCommunity={handleToggleJoinCommunity}
            onCreatePost={handleCreatePost}
            onToggleLikePost={handleToggleLikePost}
            onAddComment={handleAddComment}
            onRequireLogin={() => setAuthModalMode('login')}
          />
        );
      case 'my-library':
        return (
          <MyLibraryPage
            initialTab={route.tab}
            currentUser={currentUser}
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
            communities={communities}
            posts={posts}
            comments={comments}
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
            books={books}
            authors={authors}
            loans={loans}
            loansTotal={loansTotal}
            readingLogs={readingLogs}
            readingLogsTotal={readingLogsTotal}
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
        return <AdminDashboardPage onNavigate={navigate} />;
    }
  };

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#F5F7FA] text-[#212529] dark:bg-[#080808] dark:text-[#F5F5F5]">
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

      {/* Desktop Spotify-inspired split workspace in bright library palette */}
      <div className="flex flex-1 min-h-0 gap-2 px-2 pb-2 pt-2">
        <LeftSidebar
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
          className="flex-1 min-w-0 overflow-y-auto library-scroll rounded-xl border border-[#DDE4EC] bg-white px-4 sm:px-6 pt-4 shadow-xs dark:border-white/5 dark:bg-[#141414]"
        >
          <Breadcrumbs route={route} onNavigate={navigate} />
          {renderMainContent()}
          <LibraryFooter onNavigate={navigate} />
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
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#183B60] px-5 py-2.5 text-xs font-bold text-white shadow-xl dark:bg-[#C9F56A] dark:text-[#080808]">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
