import { useEffect, useRef, useState } from 'react';
import {
  MOCK_AUTHORS,
  MOCK_BOOKS,
  MOCK_COMMENTS,
  MOCK_COMMUNITIES,
  MOCK_HOPE_REQUESTS,
  MOCK_LIBRARIES,
  MOCK_LOANS,
  MOCK_POSTS,
  MOCK_READING_LOGS,
  MOCK_RESERVATIONS,
} from './data/mockData';
import {
  completeMyOnboardingApi,
  fetchCurrentAuthMemberApi,
  getFriendlyApiErrorMessage,
  loginAuthMemberApi,
  logoutAuthMemberApi,
  registerAuthMemberApi,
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

export default function App() {
  const mainScrollRef = useRef<HTMLDivElement>(null);

  const [route, setRoute] = useState<AppRoute>({ name: 'home' });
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
  const [libraries, setLibraries] = useState<LibraryCollection[]>(MOCK_LIBRARIES);
  const [communities, setCommunities] = useState(MOCK_COMMUNITIES);
  const [posts, setPosts] = useState<CommunityPost[]>(MOCK_POSTS);
  const [comments, setComments] = useState<PostComment[]>(MOCK_COMMENTS);
  const [loans, setLoans] = useState<LoanRecord[]>(MOCK_LOANS);
  const [reservations, setReservations] =
    useState<BookReservation[]>(MOCK_RESERVATIONS);
  const [hopeRequests, setHopeRequests] =
    useState<HopeBookRequest[]>(MOCK_HOPE_REQUESTS);
  const [readingLogs, setReadingLogs] =
    useState<ReadingLog[]>(MOCK_READING_LOGS);

  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup' | null>(
    null
  );
  const [createLibraryOpen, setCreateLibraryOpen] = useState(false);
  const [bookToAddLibrary, setBookToAddLibrary] = useState<Book | null>(null);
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

  const notify = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const navigate = (nextRoute: AppRoute) => {
    setRoute(nextRoute);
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

  const handleCreateLibrary = (
    title: string,
    description: string,
    isPublic: boolean
  ) => {
    if (!currentUser) return;
    const newLib: LibraryCollection = {
      libraryId: Math.max(0, ...libraries.map((l) => l.libraryId)) + 1,
      ownerMemberId: currentUser.memberId,
      ownerNickname: currentUser.nickname,
      title,
      description,
      isPublic,
      bookIds: bookToAddLibrary ? [bookToAddLibrary.bookId] : [],
      saveCount: 0,
      createdAt: '2026-12-06',
      updatedAt: '2026-12-06',
    };
    setLibraries((prev) => [newLib, ...prev]);
    setBookToAddLibrary(null);
    navigate({ name: 'library', libraryId: newLib.libraryId });
    notify(`‘${title}’ 라이브러리를 생성했습니다.`);
  };

  const handleToggleBookInLibrary = (libraryId: number, bookId: number) => {
    setLibraries((prev) =>
      prev.map((lib) => {
        if (lib.libraryId !== libraryId) return lib;
        const exists = lib.bookIds.includes(bookId);
        return {
          ...lib,
          bookIds: exists
            ? lib.bookIds.filter((id) => id !== bookId)
            : [...lib.bookIds, bookId],
          updatedAt: '2026-12-06',
        };
      })
    );
  };

  const handleToggleSaveLibrary = (libraryId: number) => {
    if (!currentUser) {
      setAuthModalMode('login');
      return;
    }
    const alreadySaved = currentUser.savedLibraryIds.includes(libraryId);
    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            savedLibraryIds: alreadySaved
              ? prev.savedLibraryIds.filter((id) => id !== libraryId)
              : [...prev.savedLibraryIds, libraryId],
          }
        : prev
    );
    setLibraries((prev) =>
      prev.map((l) =>
        l.libraryId === libraryId
          ? { ...l, saveCount: Math.max(0, l.saveCount + (alreadySaved ? -1 : 1)) }
          : l
      )
    );
    notify(
      alreadySaved
        ? '라이브러리 저장을 해제했습니다.'
        : '내 라이브러리에 저장했습니다.'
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

  const handleExtendLoan = (loanId: number) => {
    setLoans((prev) =>
      prev.map((l) => {
        if (l.loanId !== loanId || (l.extendedCount ?? 0) >= 1) return l;
        return {
          ...l,
          dueDate: '2026-12-17',
          extendedCount: (l.extendedCount ?? 0) + 1,
        };
      })
    );
    notify('반납 예정일이 7일 연장되었습니다. (시연)');
  };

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

  const handleCreateReadingLog = (payload: {
    bookId: number;
    readDate: string;
    status: ReadingLog['status'];
    rating: number;
    note: string;
  }) => {
    if (!currentUser) return;
    const newLog: ReadingLog = {
      logId: Math.max(0, ...readingLogs.map((r) => r.logId)) + 1,
      memberId: currentUser.memberId,
      bookId: payload.bookId,
      readDate: payload.readDate,
      status: payload.status,
      rating: payload.rating,
      note: payload.note,
      createdAt: '2026-12-06',
    };
    setReadingLogs((prev) => [newLog, ...prev]);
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
            libraries={libraries}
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
            libraries={libraries}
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
            libraries={libraries}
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
            onCreateReadingLog={handleCreateReadingLog}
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
            libraries={libraries}
            books={books}
            currentUser={currentUser}
            onNavigate={navigate}
            onOpenCreateLibrary={() => {
              if (!currentUser) {
                setAuthModalMode('login');
              } else {
                setCreateLibraryOpen(true);
              }
            }}
          />
        );
      case 'library': {
        const library =
          libraries.find((l) => l.libraryId === route.libraryId) ?? libraries[0];
        return (
          <LibraryDetailPage
            library={library}
            books={books}
            currentUser={currentUser}
            onNavigate={navigate}
            onToggleSaveLibrary={handleToggleSaveLibrary}
            onToggleVisibility={(id) =>
              setLibraries((prev) =>
                prev.map((l) =>
                  l.libraryId === id ? { ...l, isPublic: !l.isPublic } : l
                )
              )
            }
            onUpdateLibraryMeta={(id, title, description) =>
              setLibraries((prev) =>
                prev.map((l) =>
                  l.libraryId === id ? { ...l, title, description } : l
                )
              )
            }
            onAddBookToLibrary={(id, bookId) =>
              handleToggleBookInLibrary(id, bookId)
            }
            onRemoveBookFromLibrary={(id, bookId) =>
              handleToggleBookInLibrary(id, bookId)
            }
          />
        );
      }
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
            libraries={libraries}
            communities={communities}
            posts={posts}
            comments={comments}
            loans={loans}
            reservations={reservations}
            hopeRequests={hopeRequests}
            readingLogs={readingLogs}
            onNavigate={navigate}
            onQuickAddLibrary={handleQuickAddLibrary}
            onExtendLoan={handleExtendLoan}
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
            onOpenCreateLibrary={() => setCreateLibraryOpen(true)}
            onOpenAuth={(mode) => setAuthModalMode(mode)}
          />
        );
      case 'reading-logs':
        return (
          <ReadingLogsPage
            currentUser={currentUser}
            books={books}
            loans={loans}
            readingLogs={readingLogs}
            onNavigate={navigate}
            onCreateReadingLog={handleCreateReadingLog}
            onUpdateReadingLog={(updated) => {
              setReadingLogs((prev) =>
                prev.map((l) => (l.logId === updated.logId ? updated : l))
              );
              notify('독서 기록을 수정했습니다.');
            }}
            onDeleteReadingLog={(logId) => {
              setReadingLogs((prev) => prev.filter((l) => l.logId !== logId));
              notify('독서 기록을 삭제했습니다.');
            }}
            onOpenAuth={(mode) => setAuthModalMode(mode)}
          />
        );
      case 'wrapped':
        return (
          <LibraryWrappedPage
            currentUser={currentUser}
            books={books}
            authors={authors}
            loans={loans}
            readingLogs={readingLogs}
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

  const myLibraries = currentUser
    ? libraries.filter((l) => l.ownerMemberId === currentUser.memberId)
    : [];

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
          libraries={libraries}
          books={books}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onNavigate={navigate}
          onOpenCreateLibrary={() => setCreateLibraryOpen(true)}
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
          onClose={() => setCreateLibraryOpen(false)}
          onCreate={handleCreateLibrary}
        />
      )}

      {bookToAddLibrary && (
        <AddToLibraryModal
          book={bookToAddLibrary}
          myLibraries={myLibraries}
          onClose={() => setBookToAddLibrary(null)}
          onToggleBookInLibrary={handleToggleBookInLibrary}
          onOpenCreateNew={() => setCreateLibraryOpen(true)}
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
