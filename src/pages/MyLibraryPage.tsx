import React, { useEffect, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  BookPlus,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  Info,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Settings,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { MOCK_PROGRAMS } from '../data/mockData';
import {
  fetchAuthorsApi,
  fetchMyCommentsApi,
  fetchMyJoinedCommunitiesApi,
  fetchMyLikedPostsApi,
  fetchMyLoansReadOnlyApi,
  fetchMyPostsApi,
  fetchMyReadingLogsApi,
  getFriendlyApiErrorMessage,
  getReadingSourceLabel,
} from '../services/libraryService';
import {
  AgeGroup,
  AppRoute,
  Author,
  Book,
  BookReservation,
  Community,
  CommunityPost,
  HopeBookRequest,
  LibraryCollection,
  LoanRecord,
  MemberProfile,
  MyCommunityCommentItem,
  MyLibraryTab,
  REGISTER_AGE_GROUPS,
  ReadingLog,
} from '../types/library';
import { AuthorCard } from '../components/cards/AuthorCard';
import { BookCard } from '../components/cards/BookCard';
import { CommunityCard } from '../components/cards/CommunityCard';
import { LibraryCard } from '../components/cards/LibraryCard';
import { AuthorAvatar } from '../components/media/AuthorAvatar';
import { BookCover } from '../components/media/BookCover';
import { PersonalizedRecommendationsPanel } from '../components/recommendations/PersonalizedRecommendationsPanel';

interface MyLibraryPageProps {
  initialTab?: MyLibraryTab;
  currentUser: MemberProfile | null;
  authLoading?: boolean;
  authors: Author[];
  books: Book[];
  libraries: LibraryCollection[];
  myLibrariesTotal?: number;
  hasMoreMyLibraries?: boolean;
  loadingMoreMyLibraries?: boolean;
  onLoadMoreMyLibraries?: () => void;
  savedLibraries?: LibraryCollection[];
  savedLibrariesTotal?: number;
  hasMoreSavedLibraries?: boolean;
  loadingMoreSavedLibraries?: boolean;
  onLoadMoreSavedLibraries?: () => void;
  loans: LoanRecord[];
  loansTotal?: number;
  loansActiveCount?: number;
  reservations: BookReservation[];
  hopeRequests: HopeBookRequest[];
  readingLogs: ReadingLog[];
  readingLogsTotal?: number;
  onNavigate: (route: AppRoute) => void;
  onQuickAddLibrary: (book: Book) => void;
  onCancelReservation: (reservationId: number) => void;
  onToggleWishlist: (bookId: number) => void;
  onToggleApplyProgram: (programId: number) => void;
  onUpdateProfile: (nickname: string, ageGroup: AgeGroup) => void;
  onUpdateFavoriteAuthors: (authorIds: number[]) => Promise<void>;
  onOpenCreateLibrary: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

const MY_LIBRARY_RECORDS_PAGE_SIZE = 15;

type PrimaryNavGroupId = 'profile' | 'usage' | 'reading' | 'libraries' | 'community';

interface SecondaryNavItem {
  id: Exclude<MyLibraryTab, 'activity'> | 'wrapped-link';
  label: string;
}

interface PrimaryNavGroup {
  id: PrimaryNavGroupId;
  label: string;
  items: SecondaryNavItem[];
}

const PRIMARY_NAV_GROUPS: PrimaryNavGroup[] = [
  {
    id: 'profile',
    label: '회원정보',
    items: [
      { id: 'overview', label: '회원 기본정보' },
      { id: 'settings', label: '개인정보 설정' },
    ],
  },
  {
    id: 'usage',
    label: '도서관 이용',
    items: [
      { id: 'loans', label: '대출·반납 기록' },
      { id: 'reservations', label: '예약·연장 현황' },
      { id: 'hope', label: '희망도서 신청 현황' },
      { id: 'wishlist', label: '관심 도서' },
      { id: 'programs', label: '신청 프로그램' },
    ],
  },
  {
    id: 'reading',
    label: '나의 독서',
    items: [
      { id: 'recommendations', label: '맞춤형 추천' },
      { id: 'authors', label: '선호 작가' },
      { id: 'logs', label: '독서 기록' },
      { id: 'wrapped-link', label: '연말 독서 결산' },
    ],
  },
  {
    id: 'libraries',
    label: '라이브러리',
    items: [
      { id: 'libraries', label: '내 라이브러리' },
      { id: 'saved', label: '저장한 라이브러리' },
    ],
  },
  {
    id: 'community',
    label: '커뮤니티 활동',
    items: [
      { id: 'communities', label: '가입 커뮤니티' },
      { id: 'posts', label: '작성한 글' },
      { id: 'comments', label: '작성한 댓글' },
      { id: 'likes', label: '좋아요' },
    ],
  },
];

function normalizeMyLibraryTab(rawTab: MyLibraryTab): Exclude<MyLibraryTab, 'activity'> {
  return rawTab === 'activity' ? 'posts' : rawTab;
}

function getPrimaryGroupForTab(
  activeTab: Exclude<MyLibraryTab, 'activity'>
): PrimaryNavGroup {
  return (
    PRIMARY_NAV_GROUPS.find((group) =>
      group.items.some((item) => item.id === activeTab)
    ) ?? PRIMARY_NAV_GROUPS[0]
  );
}

export const MyLibraryPage: React.FC<MyLibraryPageProps> = ({
  initialTab = 'overview',
  currentUser,
  authLoading = false,
  authors,
  books,
  libraries,
  myLibrariesTotal,
  hasMoreMyLibraries = false,
  loadingMoreMyLibraries = false,
  onLoadMoreMyLibraries,
  savedLibraries: savedLibrariesProp,
  savedLibrariesTotal,
  hasMoreSavedLibraries = false,
  loadingMoreSavedLibraries = false,
  onLoadMoreSavedLibraries,
  loans,
  loansTotal,
  loansActiveCount,
  reservations,
  hopeRequests,
  readingLogs,
  readingLogsTotal,
  onNavigate,
  onQuickAddLibrary,
  onCancelReservation,
  onToggleWishlist,
  onToggleApplyProgram,
  onUpdateProfile,
  onUpdateFavoriteAuthors,
  onOpenCreateLibrary,
  onOpenAuth,
}) => {
  const [tab, setTab] = useState<Exclude<MyLibraryTab, 'activity'>>(() =>
    normalizeMyLibraryTab(initialTab)
  );
  const [editNick, setEditNick] = useState(currentUser?.nickname ?? '');
  const [editAge, setEditAge] = useState<AgeGroup>(currentUser?.ageGroup ?? '20대');
  const [savedToast, setSavedToast] = useState(false);

  // Favorite authors inline DB editor state
  const [editingAuthors, setEditingAuthors] = useState(false);
  const [authorQuery, setAuthorQuery] = useState('');
  const [debouncedAuthorQuery, setDebouncedAuthorQuery] = useState('');
  const [authorCandidates, setAuthorCandidates] = useState<Author[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [candidatesError, setCandidatesError] = useState<string | null>(null);
  const [draftFavAuthors, setDraftFavAuthors] = useState<Author[]>([]);
  const [savingFavAuthors, setSavingFavAuthors] = useState(false);
  const [favAuthorsError, setFavAuthorsError] = useState<string | null>(null);

  // Server-paginated Loans & Reading Logs tabs
  const [loansPage, setLoansPage] = useState(1);
  const [pagedLoans, setPagedLoans] = useState<LoanRecord[]>([]);
  const [pagedLoansTotal, setPagedLoansTotal] = useState<number | null>(null);
  const [pagedLoansTotalPages, setPagedLoansTotalPages] = useState(1);
  const [pagedLoansActiveCount, setPagedLoansActiveCount] = useState<number | null>(null);
  const [loadingLoansTab, setLoadingLoansTab] = useState(false);
  const [loansTabError, setLoansTabError] = useState<string | null>(null);
  const [loansReloadNonce, setLoansReloadNonce] = useState(0);

  const [logsPage, setLogsPage] = useState(1);
  const [pagedLogs, setPagedLogs] = useState<ReadingLog[]>([]);
  const [pagedLogsTotal, setPagedLogsTotal] = useState<number | null>(null);
  const [pagedLogsTotalPages, setPagedLogsTotalPages] = useState(1);
  const [loadingLogsTab, setLoadingLogsTab] = useState(false);
  const [logsTabError, setLogsTabError] = useState<string | null>(null);
  const [logsReloadNonce, setLogsReloadNonce] = useState(0);

  // Real DB Community & Activity tabs state
  const [myCommunitiesPage, setMyCommunitiesPage] = useState(1);
  const [myCommunitiesResult, setMyCommunitiesResult] = useState<{
    items: Community[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });
  const [loadingMyCommunities, setLoadingMyCommunities] = useState(false);
  const [myCommunitiesError, setMyCommunitiesError] = useState<string | null>(null);
  const [myCommunitiesReloadNonce, setMyCommunitiesReloadNonce] = useState(0);

  const [myPostsPage, setMyPostsPage] = useState(1);
  const [myPostsResult, setMyPostsResult] = useState<{
    items: CommunityPost[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });
  const [loadingMyPosts, setLoadingMyPosts] = useState(false);
  const [myPostsError, setMyPostsError] = useState<string | null>(null);
  const [myPostsReloadNonce, setMyPostsReloadNonce] = useState(0);

  const [myCommentsPage, setMyCommentsPage] = useState(1);
  const [myCommentsResult, setMyCommentsResult] = useState<{
    items: MyCommunityCommentItem[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });
  const [loadingMyComments, setLoadingMyComments] = useState(false);
  const [myCommentsError, setMyCommentsError] = useState<string | null>(null);
  const [myCommentsReloadNonce, setMyCommentsReloadNonce] = useState(0);

  const [myLikedPage, setMyLikedPage] = useState(1);
  const [myLikedResult, setMyLikedResult] = useState<{
    items: CommunityPost[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });
  const [loadingMyLiked, setLoadingMyLiked] = useState(false);
  const [myLikedError, setMyLikedError] = useState<string | null>(null);
  const [myLikedReloadNonce, setMyLikedReloadNonce] = useState(0);

  useEffect(() => {
    setTab(normalizeMyLibraryTab(initialTab));
  }, [initialTab]);

  const handleSelectTab = (nextTab: Exclude<MyLibraryTab, 'activity'>) => {
    setTab(nextTab);
    onNavigate({ name: 'my-library', tab: nextTab });
  };

  useEffect(() => {
    setLoansPage(1);
    setPagedLoans([]);
    setPagedLoansTotal(null);
    setPagedLoansTotalPages(1);
    setPagedLoansActiveCount(null);
    setLoansTabError(null);
    setLogsPage(1);
    setPagedLogs([]);
    setPagedLogsTotal(null);
    setPagedLogsTotalPages(1);
    setLogsTabError(null);
    setEditingAuthors(false);

    setMyCommunitiesPage(1);
    setMyCommunitiesResult({ items: [], total: 0, totalPages: 1 });
    setMyCommunitiesError(null);
    setMyPostsPage(1);
    setMyPostsResult({ items: [], total: 0, totalPages: 1 });
    setMyPostsError(null);
    setMyCommentsPage(1);
    setMyCommentsResult({ items: [], total: 0, totalPages: 1 });
    setMyCommentsError(null);
    setMyLikedPage(1);
    setMyLikedResult({ items: [], total: 0, totalPages: 1 });
    setMyLikedError(null);
  }, [currentUser?.memberId]);

  useEffect(() => {
    if (currentUser) {
      setEditNick(currentUser.nickname);
      setEditAge(currentUser.ageGroup);
    }
  }, [currentUser]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedAuthorQuery(authorQuery.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [authorQuery]);

  useEffect(() => {
    if (!currentUser || tab !== 'loans') return;
    const controller = new AbortController();
    setLoadingLoansTab(true);
    setLoansTabError(null);

    fetchMyLoansReadOnlyApi(
      { page: loansPage, limit: MY_LIBRARY_RECORDS_PAGE_SIZE },
      controller.signal
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        setPagedLoans(res.items);
        setPagedLoansTotal(res.total);
        setPagedLoansTotalPages(res.totalPages);
        setPagedLoansActiveCount(res.activeCount);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setLoansTabError(getFriendlyApiErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingLoansTab(false);
      });

    return () => controller.abort();
  }, [currentUser?.memberId, tab, loansPage, loansReloadNonce]);

  useEffect(() => {
    if (!currentUser || tab !== 'logs') return;
    const controller = new AbortController();
    setLoadingLogsTab(true);
    setLogsTabError(null);

    fetchMyReadingLogsApi(
      { page: logsPage, limit: MY_LIBRARY_RECORDS_PAGE_SIZE },
      controller.signal
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        setPagedLogs(res.items);
        setPagedLogsTotal(res.total);
        setPagedLogsTotalPages(res.totalPages);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setLogsTabError(getFriendlyApiErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingLogsTab(false);
      });

    return () => controller.abort();
  }, [currentUser?.memberId, tab, logsPage, logsReloadNonce]);

  useEffect(() => {
    if (!editingAuthors || tab !== 'authors') return;
    const controller = new AbortController();
    setLoadingCandidates(true);
    setCandidatesError(null);

    fetchAuthorsApi(
      {
        q: debouncedAuthorQuery || undefined,
        sort: 'loans',
        page: 1,
        limit: 12,
      },
      controller.signal
    )
      .then((res) => setAuthorCandidates(res.items))
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setCandidatesError(getFriendlyApiErrorMessage(err));
        setAuthorCandidates([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingCandidates(false);
      });

    return () => controller.abort();
  }, [editingAuthors, tab, debouncedAuthorQuery]);

  useEffect(() => {
    if (!currentUser || tab !== 'communities') return;
    const controller = new AbortController();
    setLoadingMyCommunities(true);
    setMyCommunitiesError(null);
    fetchMyJoinedCommunitiesApi({ page: myCommunitiesPage, limit: 12 }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setMyCommunitiesResult({
            items: res.items,
            total: res.total,
            totalPages: res.totalPages,
          });
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setMyCommunitiesError(getFriendlyApiErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingMyCommunities(false);
      });
    return () => controller.abort();
  }, [currentUser?.memberId, tab, myCommunitiesPage, myCommunitiesReloadNonce]);

  useEffect(() => {
    if (!currentUser || tab !== 'posts') return;
    const controller = new AbortController();
    setLoadingMyPosts(true);
    setMyPostsError(null);
    fetchMyPostsApi({ page: myPostsPage, limit: 10 }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setMyPostsResult({
            items: res.items,
            total: res.total,
            totalPages: res.totalPages,
          });
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setMyPostsError(getFriendlyApiErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingMyPosts(false);
      });
    return () => controller.abort();
  }, [currentUser?.memberId, tab, myPostsPage, myPostsReloadNonce]);

  useEffect(() => {
    if (!currentUser || tab !== 'comments') return;
    const controller = new AbortController();
    setLoadingMyComments(true);
    setMyCommentsError(null);
    fetchMyCommentsApi({ page: myCommentsPage, limit: 10 }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setMyCommentsResult({
            items: res.items,
            total: res.total,
            totalPages: res.totalPages,
          });
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setMyCommentsError(getFriendlyApiErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingMyComments(false);
      });
    return () => controller.abort();
  }, [currentUser?.memberId, tab, myCommentsPage, myCommentsReloadNonce]);

  useEffect(() => {
    if (!currentUser || tab !== 'likes') return;
    const controller = new AbortController();
    setLoadingMyLiked(true);
    setMyLikedError(null);
    fetchMyLikedPostsApi({ page: myLikedPage, limit: 10 }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setMyLikedResult({
            items: res.items,
            total: res.total,
            totalPages: res.totalPages,
          });
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setMyLikedError(getFriendlyApiErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingMyLiked(false);
      });
    return () => controller.abort();
  }, [currentUser?.memberId, tab, myLikedPage, myLikedReloadNonce]);

  if (authLoading && !currentUser) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center space-y-3">
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#006EB5] dark:text-[#C9F56A]" />
        <p className="text-sm text-[#64748B] dark:text-[#A7A7A7]">
          회원 로그인 상태를 확인하고 있습니다...
        </p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] text-[#183B60] dark:border-white/10 dark:bg-[#252525] dark:text-[#C9F56A]">
          <User className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
          나의 도서관은 로그인 후 이용할 수 있습니다
        </h1>
        <p className="text-sm text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
          선호 작가 관리, 도서 대출·예약, 개인 라이브러리와 독서 기록을 이용하려면 중앙도서관 계정으로 로그인하거나 회원가입을 진행해 주세요.
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="rounded-sm bg-[#183B60] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808]"
          >
            로그인하기
          </button>
          <button
            type="button"
            onClick={() => onOpenAuth('signup')}
            className="rounded-sm border border-[#DDE4EC] bg-white px-6 py-2.5 text-sm font-semibold text-[#183B60] hover:bg-[#F5F7FA] dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
          >
            회원가입
          </button>
        </div>
      </div>
    );
  }

  const activePrimaryGroup = getPrimaryGroupForTab(tab);

  const myLoans = loans.filter((l) => l.memberId === currentUser.memberId);
  const activeLoans = myLoans.filter((l) => l.status === '대출 중');
  const effectiveLoansActiveCount = pagedLoansActiveCount ?? loansActiveCount ?? activeLoans.length;
  const effectiveLoansTotal = pagedLoansTotal ?? loansTotal ?? myLoans.length;
  const displayedLoans = pagedLoansTotal !== null ? pagedLoans : myLoans;

  const myReservations = reservations.filter(
    (r) => r.memberId === currentUser.memberId
  );
  const myHopeRequests = hopeRequests.filter(
    (h) => h.memberId === currentUser.memberId
  );
  const myWishlistBooks = currentUser.wishlistBookIds
    .map((id) => books.find((b) => b.bookId === id))
    .filter((b): b is Book => Boolean(b));
  const myFavAuthors =
    currentUser.favoriteAuthors && currentUser.favoriteAuthors.length > 0
      ? currentUser.favoriteAuthors
      : authors.filter((a) =>
          currentUser.favoriteAuthorIds.includes(a.canonicalAuthorId ?? a.authorId)
        );
  const myLibraries = libraries.filter(
    (l) => l.ownerMemberId === currentUser.memberId
  );
  const effectiveMyLibrariesTotal = myLibrariesTotal ?? myLibraries.length;
  const savedLibraries =
    savedLibrariesProp ??
    libraries.filter((l) =>
      currentUser.savedLibraryIds.includes(l.libraryId)
    );
  const effectiveSavedLibrariesTotal = savedLibrariesTotal ?? savedLibraries.length;
  const myLogs = readingLogs.filter((r) => r.memberId === currentUser.memberId);
  const effectiveLogsTotal = pagedLogsTotal ?? readingLogsTotal ?? myLogs.length;
  const displayedLogs = pagedLogsTotal !== null ? pagedLogs : myLogs;
  const myPrograms = MOCK_PROGRAMS.filter((p) =>
    currentUser.appliedProgramIds.includes(p.programId)
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Open Institutional Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#DDE4EC] pb-5 dark:border-white/10">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#183B60] text-xl font-extrabold text-white dark:bg-[#C9F56A] dark:text-[#080808]">
            {currentUser.nickname.charAt(0)}
          </div>
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#006EB5] dark:text-[#7CC4FA]">
              MY LIBRARY · 중앙도서관 회원
            </p>
            <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
              {currentUser.nickname}님의 나의 도서관
            </h1>
            <p className="mt-1 text-xs text-[#64748B] dark:text-[#A7A7A7] font-mono-num">
              {currentUser.email} · {currentUser.ageGroup} · 가입일 {currentUser.joinedAt}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate({ name: 'wrapped' })}
          className="inline-flex items-center gap-2 self-start sm:self-auto rounded-sm bg-[#183B60] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808]"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>2026 Library Wrapped</span>
        </button>
      </header>

      {/* Two-Tier Hierarchical Navigation (No overflow scroll, no pill capsules) */}
      <nav aria-label="나의 도서관 메뉴" className="border border-[#DDE4EC] bg-white dark:border-white/10 dark:bg-[#181818]">
        {/* Primary 5-Group Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#DDE4EC] dark:divide-white/10">
          {PRIMARY_NAV_GROUPS.map((group) => {
            const isPrimaryActive = activePrimaryGroup.id === group.id;
            const firstTarget = group.items[0];
            return (
              <button
                key={group.id}
                type="button"
                aria-current={isPrimaryActive ? 'true' : undefined}
                onClick={() => {
                  if (firstTarget && firstTarget.id !== 'wrapped-link') {
                    handleSelectTab(firstTarget.id);
                  }
                }}
                className={`px-3 py-3 text-center text-xs sm:text-sm font-bold transition-colors ${
                  isPrimaryActive
                    ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                    : 'bg-white text-[#334155] hover:bg-[#F5F7FA] hover:text-[#183B60] dark:bg-[#181818] dark:text-[#D4D4D4] dark:hover:bg-[#222222]'
                }`}
              >
                {group.label}
              </button>
            );
          })}
        </div>

        {/* Secondary Underline Sub-Navigation */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-[#DDE4EC] bg-[#F5F7FA] px-4 py-1 dark:border-white/10 dark:bg-[#141414]">
          {activePrimaryGroup.items.map((item) => {
            const isSubActive = item.id !== 'wrapped-link' && tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isSubActive ? 'page' : undefined}
                onClick={() => {
                  if (item.id === 'wrapped-link') {
                    onNavigate({ name: 'wrapped' });
                  } else {
                    handleSelectTab(item.id);
                  }
                }}
                className={`relative py-2.5 text-xs font-semibold transition-colors border-b-2 -mb-[1px] ${
                  isSubActive
                    ? 'border-[#006EB5] text-[#006EB5] font-bold dark:border-[#C9F56A] dark:text-[#C9F56A]'
                    : 'border-transparent text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Tab Content */}
      {tab === 'overview' && (
        <section className="space-y-6">
          {/* Unified 6-Column KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border border-[#DDE4EC] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#DDE4EC] dark:border-white/10 dark:bg-[#1A1A1A] dark:divide-white/10">
            {[
              { label: '대출 중 도서', val: `${effectiveLoansActiveCount.toLocaleString()} / 7권`, go: 'loans' as Exclude<MyLibraryTab, 'activity'> },
              { label: '예약 도서', val: `${myReservations.length}건`, go: 'reservations' as Exclude<MyLibraryTab, 'activity'> },
              { label: '희망도서 신청', val: `${myHopeRequests.length}건`, go: 'hope' as Exclude<MyLibraryTab, 'activity'> },
              { label: '관심 도서', val: `${myWishlistBooks.length}권`, go: 'wishlist' as Exclude<MyLibraryTab, 'activity'> },
              { label: '독서 기록', val: `${effectiveLogsTotal.toLocaleString()}건`, go: 'logs' as Exclude<MyLibraryTab, 'activity'> },
              { label: '신청 프로그램', val: `${myPrograms.length}건`, go: 'programs' as Exclude<MyLibraryTab, 'activity'> },
            ].map((kpi) => (
              <button
                key={kpi.label}
                type="button"
                onClick={() => handleSelectTab(kpi.go)}
                className="p-4 text-left transition-colors hover:bg-[#F5F7FA] dark:hover:bg-[#222222]"
              >
                <p className="text-[11px] font-medium text-[#64748B] dark:text-[#A7A7A7]">
                  {kpi.label}
                </p>
                <p className="mt-1 font-mono-num text-xl font-extrabold text-[#183B60] dark:text-[#C9F56A]">
                  {kpi.val}
                </p>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Active Loans List */}
            <div className="border border-[#DDE4EC] bg-white dark:border-white/10 dark:bg-[#1A1A1A]">
              <div className="flex items-center justify-between border-b border-[#DDE4EC] bg-[#F5F7FA] px-4 py-3 dark:border-white/10 dark:bg-[#1E1E1E]">
                <h2 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  현재 대출 중인 도서 ({effectiveLoansActiveCount.toLocaleString()})
                </h2>
                <button
                  type="button"
                  onClick={() => handleSelectTab('loans')}
                  className="text-xs font-semibold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
                >
                  전체 대출 이력 ({effectiveLoansTotal.toLocaleString()}건) →
                </button>
              </div>
              {activeLoans.length === 0 ? (
                <p className="p-5 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                  {effectiveLoansActiveCount > 0
                    ? `현재 대출 중인 도서 ${effectiveLoansActiveCount}권이 있습니다. 전체 대출 이력 탭에서 확인해 주세요.`
                    : '현재 대출 중인 도서가 없습니다.'}
                </p>
              ) : (
                <div className="divide-y divide-[#DDE4EC] dark:divide-white/5">
                  {activeLoans.slice(0, 5).map((loan) => {
                    const book = loan.book ?? books.find((b) => b.bookId === loan.bookId);
                    if (!book) return null;
                    return (
                      <div
                        key={loan.loanId}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate({ name: 'book', bookId: book.bookId, isbn: book.isbn })
                            }
                            className="truncate text-left text-sm font-bold text-[#183B60] hover:text-[#006EB5] hover:underline dark:text-[#F5F5F5]"
                          >
                            {book.title}
                          </button>
                          <p className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                            대출일: {loan.loanDate} · 읽기 전용 이력
                          </p>
                        </div>
                        <span className="rounded-sm bg-[#EAF2F8] px-2.5 py-1 text-[11px] font-bold text-[#006EB5] dark:bg-[#C9F56A]/20 dark:text-[#C9F56A] shrink-0">
                          {loan.status}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Member Profile Summary Table */}
            <div className="border border-[#DDE4EC] bg-white dark:border-white/10 dark:bg-[#1A1A1A]">
              <div className="flex items-center justify-between border-b border-[#DDE4EC] bg-[#F5F7FA] px-4 py-3 dark:border-white/10 dark:bg-[#1E1E1E]">
                <h2 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  회원 기본정보
                </h2>
                <button
                  type="button"
                  onClick={() => handleSelectTab('settings')}
                  className="text-xs font-semibold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
                >
                  개인정보 설정 →
                </button>
              </div>
              <dl className="divide-y divide-[#DDE4EC] text-xs dark:divide-white/5">
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-[#64748B] dark:text-[#A7A7A7]">닉네임</dt>
                  <dd className="font-bold text-[#183B60] dark:text-[#F5F5F5]">
                    {currentUser.nickname}
                  </dd>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-[#64748B] dark:text-[#A7A7A7]">연령대</dt>
                  <dd className="font-bold text-[#183B60] dark:text-[#F5F5F5]">
                    {currentUser.ageGroup}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <dt className="shrink-0 text-[#64748B] dark:text-[#A7A7A7]">이메일</dt>
                  <dd className="truncate font-mono-num text-[#183B60] dark:text-[#F5F5F5]">
                    {currentUser.email}
                  </dd>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-[#64748B] dark:text-[#A7A7A7]">선호 작가</dt>
                  <dd className="font-mono-num font-bold text-[#006EB5] dark:text-[#C9F56A]">
                    {currentUser.favoriteAuthorIds.length} / 3명
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 dark:border-white/10 dark:bg-[#1C1C1C]">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
                <Sparkles className="h-4 w-4" />
                <span>개인 맞춤형 도서 추천</span>
              </div>
              <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                {currentUser.nickname}님의 선호 작가와 독서 이력을 반영한 추천 도서를 확인해 보세요.
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                선호 작가의 신작·대표작, 선호 분야 도서, 유사 취향 독서 및 미열독 인기 도서를 한눈에 확인할 수 있습니다.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleSelectTab('recommendations')}
              className="self-start sm:self-auto rounded-sm bg-[#183B60] px-5 py-2 text-xs font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808] whitespace-nowrap shrink-0"
            >
              맞춤형 추천 보기 →
            </button>
          </div>
        </section>
      )}

      {tab === 'recommendations' && (
        <PersonalizedRecommendationsPanel
          currentUser={currentUser}
          mode="all"
          onNavigate={onNavigate}
          onQuickAddLibrary={onQuickAddLibrary}
          onOpenAuth={onOpenAuth}
        />
      )}

      {tab === 'loans' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] pb-3 dark:border-white/10">
            <div>
              <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                대출 및 반납 기록 ({effectiveLoansTotal.toLocaleString()}건)
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                도서관 원본 대출 이력(읽기 전용)입니다. 직접 읽은 기록 작성·수정은 [독서 기록]에서 이용할 수 있습니다.
              </p>
            </div>
            <span className="font-mono-num text-xs font-semibold text-[#006EB5] dark:text-[#C9F56A]">
              현재 대출 {effectiveLoansActiveCount.toLocaleString()}권
            </span>
          </div>

          {loadingLoansTab ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#64748B] dark:text-[#A7A7A7]">
              <Loader2 className="h-4 w-4 animate-spin text-[#006EB5] dark:text-[#C9F56A]" />
              <span>도서관 대출 이력을 불러오는 중...</span>
            </div>
          ) : loansTabError ? (
            <div className="rounded-sm border border-[#C62828]/30 bg-[#F5F7FA] p-5 text-center space-y-2.5 dark:bg-[#222222]">
              <p className="text-xs font-medium text-[#C62828] dark:text-red-300">
                {loansTabError}
              </p>
              <button
                type="button"
                onClick={() => setLoansReloadNonce((n) => n + 1)}
                className="rounded-sm bg-[#006EB5] px-4 py-1.5 text-xs font-bold text-white"
              >
                다시 불러오기
              </button>
            </div>
          ) : displayedLoans.length === 0 ? (
            <p className="border border-[#DDE4EC] bg-white py-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              아직 도서 대출 이력이 없습니다.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto border border-[#DDE4EC] bg-white dark:border-white/10 dark:bg-[#1A1A1A]">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[#DDE4EC] bg-[#F5F7FA] text-[#64748B] dark:border-white/10 dark:bg-[#1E1E1E] dark:text-[#A7A7A7]">
                      <th className="py-2.5 px-4">도서명</th>
                      <th className="py-2.5 px-3">대출일</th>
                      <th className="py-2.5 px-3">반납일</th>
                      <th className="py-2.5 px-3">상태</th>
                      <th className="py-2.5 px-4 text-right">독서 기록</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DDE4EC] dark:divide-white/5">
                    {displayedLoans.map((loan) => {
                      const book = loan.book ?? books.find((b) => b.bookId === loan.bookId);
                      return (
                        <tr
                          key={loan.loanId}
                          className="hover:bg-[#F5F7FA] dark:hover:bg-[#222222]"
                        >
                          <td className="py-3 px-4 font-bold text-[#183B60] dark:text-[#F5F5F5]">
                            {book ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigate({
                                    name: 'book',
                                    bookId: book.bookId,
                                    isbn: book.isbn,
                                  })
                                }
                                className="hover:text-[#006EB5] dark:hover:text-[#C9F56A] text-left"
                              >
                                {book.title}
                              </button>
                            ) : (
                              `도서 #${loan.bookId}`
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                            {loan.loanDate}
                          </td>
                          <td className="py-3 px-3 font-mono-num text-[#334155] dark:text-[#D4D4D4]">
                            {loan.returnDate ?? '-'}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`rounded-sm px-2 py-0.5 text-[11px] font-semibold ${
                                loan.status === '대출 중'
                                  ? 'bg-[#EAF2F8] text-[#006EB5] dark:bg-[#C9F56A]/20 dark:text-[#C9F56A]'
                                  : 'bg-[#F5F7FA] text-[#64748B] dark:bg-[#252525] dark:text-[#A7A7A7]'
                              }`}
                            >
                              {loan.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onNavigate({ name: 'reading-logs' })}
                              className="rounded-sm border border-[#DDE4EC] bg-white px-3 py-1 text-[11px] font-semibold text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                            >
                              독서 기록 관리 →
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {pagedLoansTotalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={loansPage <= 1}
                    onClick={() => setLoansPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#F5F7FA] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>이전</span>
                  </button>
                  <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                    {loansPage} / {pagedLoansTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={loansPage >= pagedLoansTotalPages}
                    onClick={() => setLoansPage((p) => Math.min(pagedLoansTotalPages, p + 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#F5F7FA] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <span>다음</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {tab === 'reservations' && (
        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-[#DDE4EC] pb-3 dark:border-white/10">
            <Clock className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
            <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
              예약 및 연장 현황 ({myReservations.length}건)
            </h2>
          </div>

          {myReservations.length === 0 ? (
            <p className="border border-[#DDE4EC] bg-white py-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              현재 예약 대기 중인 도서가 없습니다.
            </p>
          ) : (
            <div className="border border-[#DDE4EC] bg-white divide-y divide-[#DDE4EC] dark:border-white/10 dark:bg-[#1A1A1A] dark:divide-white/5">
              {myReservations.map((res) => {
                const book = books.find((b) => b.bookId === res.bookId);
                return (
                  <div
                    key={res.reservationId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {book && (
                        <div className="w-11 shrink-0">
                          <BookCover book={book} compact />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                          {book?.title ?? `도서 #${res.bookId}`}
                        </p>
                        <p className="mt-0.5 font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                          예약일: {res.reservedAt} · 대기 순번 {res.queueOrder}번
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`rounded-sm px-2.5 py-1 text-xs font-bold ${
                          res.status === '대출 가능'
                            ? 'bg-[#287A50] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                            : 'bg-[#EAF2F8] text-[#006EB5] dark:bg-[#2C2C2C] dark:text-[#D4D4D4]'
                        }`}
                      >
                        {res.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => onCancelReservation(res.reservationId)}
                        className="rounded-sm border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs text-[#64748B] hover:text-[#C62828] dark:border-white/10 dark:bg-[#2C2C2C] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
                      >
                        예약 취소
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'hope' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] pb-3 dark:border-white/10">
            <div className="flex items-center gap-2">
              <BookPlus className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
              <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                희망도서 신청 현황 ({myHopeRequests.length}건)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'services', section: 'hope' })}
              className="rounded-sm bg-[#183B60] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808]"
            >
              + 새 희망도서 신청
            </button>
          </div>

          {myHopeRequests.length === 0 ? (
            <p className="border border-[#DDE4EC] bg-white py-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              신청한 희망도서 내역이 없습니다.
            </p>
          ) : (
            <div className="border border-[#DDE4EC] bg-white divide-y divide-[#DDE4EC] dark:border-white/10 dark:bg-[#1A1A1A] dark:divide-white/5">
              {myHopeRequests.map((req) => (
                <div
                  key={req.requestId}
                  className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      {req.title}{' '}
                      <span className="font-normal text-[#64748B] dark:text-[#A7A7A7]">
                        — {req.author} ({req.publisher})
                      </span>
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] font-mono-num">
                      신청일: {req.requestedAt} · ISBN: {req.isbn}
                    </p>
                    <p className="text-xs text-[#334155] dark:text-[#D4D4D4]">
                      {req.reason}
                    </p>
                  </div>
                  <span className="self-start sm:self-center rounded-sm bg-[#EAF2F8] px-3 py-1 text-xs font-bold text-[#006EB5] dark:bg-[#C9F56A]/15 dark:text-[#C9F56A] shrink-0">
                    {req.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'wishlist' && (
        <section className="space-y-4">
          <h2 className="border-b border-[#DDE4EC] pb-3 text-lg font-bold text-[#183B60] dark:border-white/10 dark:text-[#F5F5F5]">
            관심 도서 ({myWishlistBooks.length}권)
          </h2>
          {myWishlistBooks.length === 0 ? (
            <div className="border border-[#DDE4EC] bg-white p-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              도서 상세 페이지에서 ‘관심 도서’ 버튼을 눌러 담아보세요.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
              {myWishlistBooks.map((book) => (
                <div key={book.bookId} className="space-y-1.5">
                  <BookCard
                    book={book}
                    onSelect={(id, isbn) =>
                      onNavigate({
                        name: 'book',
                        bookId: id,
                        isbn: book.isRealData ? isbn : undefined,
                      })
                    }
                    onQuickAddLibrary={onQuickAddLibrary}
                  />
                  <button
                    type="button"
                    onClick={() => onToggleWishlist(book.bookId)}
                    className="w-full rounded-sm border border-[#DDE4EC] bg-white py-1 text-[11px] text-[#64748B] hover:text-[#C62828] dark:border-white/10 dark:bg-[#222222] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
                  >
                    관심 도서 해제
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'authors' && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE4EC] pb-3 dark:border-white/10">
            <div>
              <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                선호 작가 ({myFavAuthors.length} / 3명)
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                대표 전거 기준으로 최대 3명의 선호 작가를 등록하고 수정할 수 있습니다.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!editingAuthors) {
                  setDraftFavAuthors(myFavAuthors);
                  setFavAuthorsError(null);
                  setEditingAuthors(true);
                } else {
                  setEditingAuthors(false);
                }
              }}
              className="rounded-sm bg-[#183B60] px-4 py-2 text-xs font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808]"
            >
              {editingAuthors ? '편집 닫기' : '선호 작가 변경'}
            </button>
          </div>

          {editingAuthors && (
            <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-5 space-y-4 dark:border-white/10 dark:bg-[#1A1A1A]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  선호 작가 선택 ({draftFavAuthors.length}/3)
                </p>
                {draftFavAuthors.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {draftFavAuthors.map((author) => {
                      const cid = author.canonicalAuthorId ?? author.authorId;
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() =>
                            setDraftFavAuthors((prev) =>
                              prev.filter(
                                (item) => (item.canonicalAuthorId ?? item.authorId) !== cid
                              )
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-sm border border-[#006EB5]/35 bg-white px-2.5 py-1 text-xs font-bold text-[#183B60] dark:border-[#C9F56A]/40 dark:bg-[#252525] dark:text-[#F5F5F5]"
                        >
                          <span>{author.name}</span>
                          <X className="h-3 w-3" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2 focus-within:border-[#006EB5] dark:border-white/10 dark:bg-[#252525]">
                <Search className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
                <input
                  type="text"
                  value={authorQuery}
                  onChange={(e) => setAuthorQuery(e.target.value)}
                  placeholder="작가 이름으로 검색 (예: 한강, 김영하, 무라카미 하루키)"
                  className="w-full bg-transparent text-sm text-[#212529] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                />
                {authorQuery && (
                  <button
                    type="button"
                    onClick={() => setAuthorQuery('')}
                    className="text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7]"
                    aria-label="검색어 지우기"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {loadingCandidates ? (
                <div className="flex items-center justify-center py-8 text-xs text-[#64748B] dark:text-[#A7A7A7] gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[#006EB5] dark:text-[#C9F56A]" />
                  <span>작가 목록을 불러오는 중...</span>
                </div>
              ) : candidatesError ? (
                <p className="text-xs text-[#C62828] dark:text-[#F87171]">
                  {candidatesError}
                </p>
              ) : authorCandidates.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#64748B] dark:text-[#A7A7A7]">
                  검색 결과가 없습니다.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {authorCandidates.map((author) => {
                    const cid = author.canonicalAuthorId ?? author.authorId;
                    const isSelected = draftFavAuthors.some(
                      (item) => (item.canonicalAuthorId ?? item.authorId) === cid
                    );
                    const limitReached = !isSelected && draftFavAuthors.length >= 3;
                    return (
                      <button
                        key={cid}
                        type="button"
                        disabled={limitReached}
                        onClick={() => {
                          setFavAuthorsError(null);
                          setDraftFavAuthors((prev) => {
                            if (
                              prev.some(
                                (item) =>
                                  (item.canonicalAuthorId ?? item.authorId) === cid
                              )
                            ) {
                              return prev.filter(
                                (item) =>
                                  (item.canonicalAuthorId ?? item.authorId) !== cid
                              );
                            }
                            if (prev.length >= 3) return prev;
                            return [
                              ...prev,
                              { ...author, authorId: cid, canonicalAuthorId: cid },
                            ];
                          });
                        }}
                        className={`relative flex flex-col items-center rounded-sm border p-3 text-center transition-colors ${
                          isSelected
                            ? 'border-[#006EB5] bg-[#EAF2F8] dark:border-[#C9F56A] dark:bg-[#2A2A2A]'
                            : limitReached
                              ? 'border-[#DDE4EC] bg-white/60 opacity-50 cursor-not-allowed dark:border-white/5 dark:bg-[#1E1E1E]'
                              : 'border-[#DDE4EC] bg-white hover:bg-[#EAF2F8]/50 dark:border-white/5 dark:bg-[#222222] dark:hover:bg-[#282828]'
                        }`}
                      >
                        <div className="w-12 h-12 mb-2">
                          <AuthorAvatar author={author} textClass="text-base" />
                        </div>
                        <span className="text-xs font-bold text-[#183B60] dark:text-[#F5F5F5] line-clamp-1">
                          {author.name}
                        </span>
                        <span className="text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                          도서 {(author.bookCount ?? 0).toLocaleString()}종
                        </span>
                        {isSelected && (
                          <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-sm bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {favAuthorsError && (
                <p className="text-xs font-medium text-[#C62828] dark:text-[#F87171]">
                  {favAuthorsError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#DDE4EC] dark:border-white/10">
                <button
                  type="button"
                  disabled={savingFavAuthors}
                  onClick={() => setEditingAuthors(false)}
                  className="rounded-sm border border-[#DDE4EC] bg-white px-4 py-2 text-xs font-semibold text-[#64748B] hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#252525] dark:text-[#A7A7A7]"
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={savingFavAuthors}
                  onClick={async () => {
                    setFavAuthorsError(null);
                    setSavingFavAuthors(true);
                    try {
                      await onUpdateFavoriteAuthors(
                        draftFavAuthors.map((a) => a.canonicalAuthorId ?? a.authorId)
                      );
                      setEditingAuthors(false);
                    } catch (err) {
                      setFavAuthorsError(getFriendlyApiErrorMessage(err));
                    } finally {
                      setSavingFavAuthors(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-sm bg-[#006EB5] px-5 py-2 text-xs font-bold text-white hover:bg-[#183B60] disabled:opacity-50 dark:bg-[#C9F56A] dark:text-[#080808]"
                >
                  {savingFavAuthors && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>선호 작가 저장</span>
                </button>
              </div>
            </div>
          )}

          {myFavAuthors.length === 0 ? (
            <div className="border border-[#DDE4EC] bg-white p-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              등록된 선호 작가가 없습니다. 상단의 ‘선호 작가 변경’ 버튼 또는 작가 상세 페이지에서 최대 3명의 작가를 등록해 보세요.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
              {myFavAuthors.map((author) => {
                const cid = author.canonicalAuthorId ?? author.authorId;
                return (
                  <div key={cid} className="space-y-1.5">
                    <AuthorCard
                      author={author}
                      onSelect={(id) =>
                        onNavigate({ name: 'author', authorId: id })
                      }
                    />
                    <button
                      type="button"
                      disabled={savingFavAuthors}
                      onClick={() => {
                        void onUpdateFavoriteAuthors(
                          currentUser.favoriteAuthorIds.filter((id) => id !== cid)
                        );
                      }}
                      className="w-full rounded-sm border border-[#DDE4EC] bg-white py-1 text-[11px] text-[#64748B] hover:text-[#C62828] disabled:opacity-50 dark:border-white/10 dark:bg-[#222222] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
                    >
                      선호 작가 해제
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'libraries' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#DDE4EC] pb-3 dark:border-white/10">
            <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
              내가 만든 라이브러리 ({effectiveMyLibrariesTotal.toLocaleString()})
            </h2>
            <button
              type="button"
              onClick={onOpenCreateLibrary}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#183B60] px-4 py-2 text-xs font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>새 라이브러리</span>
            </button>
          </div>
          {myLibraries.length === 0 ? (
            <div className="border border-[#DDE4EC] bg-white p-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              아직 만든 개인 라이브러리가 없습니다.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                {myLibraries.map((lib) => (
                  <LibraryCard
                    key={lib.libraryId}
                    library={lib}
                    books={books}
                    onSelect={(id) =>
                      onNavigate({ name: 'library', libraryId: id })
                    }
                  />
                ))}
              </div>
              {hasMoreMyLibraries && onLoadMoreMyLibraries && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={loadingMoreMyLibraries}
                    onClick={onLoadMoreMyLibraries}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-[#DDE4EC] bg-white px-5 py-2 text-xs font-bold text-[#006EB5] hover:bg-[#F5F7FA] disabled:opacity-50 dark:border-white/10 dark:bg-[#252525] dark:text-[#C9F56A]"
                  >
                    {loadingMoreMyLibraries && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>
                      더 보기 ({myLibraries.length}/{effectiveMyLibrariesTotal.toLocaleString()})
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {tab === 'saved' && (
        <section className="space-y-4">
          <h2 className="border-b border-[#DDE4EC] pb-3 text-lg font-bold text-[#183B60] dark:border-white/10 dark:text-[#F5F5F5]">
            저장한 공개 라이브러리 ({effectiveSavedLibrariesTotal.toLocaleString()})
          </h2>
          {savedLibraries.length === 0 ? (
            <div className="border border-[#DDE4EC] bg-white p-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              다른 독자의 공개 라이브러리를 저장하면 이곳에 표시됩니다.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                {savedLibraries.map((lib) => (
                  <LibraryCard
                    key={lib.libraryId}
                    library={lib}
                    books={books}
                    onSelect={(id) =>
                      onNavigate({ name: 'library', libraryId: id })
                    }
                  />
                ))}
              </div>
              {hasMoreSavedLibraries && onLoadMoreSavedLibraries && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={loadingMoreSavedLibraries}
                    onClick={onLoadMoreSavedLibraries}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-[#DDE4EC] bg-white px-5 py-2 text-xs font-bold text-[#006EB5] hover:bg-[#F5F7FA] disabled:opacity-50 dark:border-white/10 dark:bg-[#252525] dark:text-[#C9F56A]"
                  >
                    {loadingMoreSavedLibraries && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>
                      더 보기 ({savedLibraries.length}/{effectiveSavedLibrariesTotal.toLocaleString()})
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {tab === 'logs' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] pb-3 dark:border-white/10">
            <div className="flex items-center gap-2">
              <BookMarked className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
              <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                직접 등록한 독서 기록 ({effectiveLogsTotal.toLocaleString()}건)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'reading-logs' })}
              className="rounded-sm bg-[#183B60] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808]"
            >
              독서 기록 작성·관리 페이지로 →
            </button>
          </div>
          {loadingLogsTab ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#64748B] dark:text-[#A7A7A7]">
              <Loader2 className="h-4 w-4 animate-spin text-[#006EB5] dark:text-[#C9F56A]" />
              <span>독서 기록을 불러오는 중...</span>
            </div>
          ) : logsTabError ? (
            <div className="rounded-sm border border-[#C62828]/30 bg-white p-6 text-center space-y-2.5 dark:bg-[#1A1A1A]">
              <p className="text-xs font-medium text-[#C62828] dark:text-red-300">
                {logsTabError}
              </p>
              <button
                type="button"
                onClick={() => setLogsReloadNonce((n) => n + 1)}
                className="rounded-sm bg-[#006EB5] px-4 py-1.5 text-xs font-bold text-white"
              >
                다시 불러오기
              </button>
            </div>
          ) : displayedLogs.length === 0 ? (
            <div className="border border-[#DDE4EC] bg-white p-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              직접 작성한 독서 기록이 아직 없습니다.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="border border-[#DDE4EC] bg-white divide-y divide-[#DDE4EC] dark:border-white/10 dark:bg-[#1A1A1A] dark:divide-white/5">
                {displayedLogs.map((log) => {
                  const book = log.book ?? books.find((b) => b.bookId === log.bookId);
                  return (
                    <div
                      key={log.readingId ?? log.logId}
                      className="px-4 py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        {book ? (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate({
                                name: 'book',
                                bookId: book.bookId,
                                isbn: book.isbn,
                              })
                            }
                            className="text-left text-sm font-bold text-[#183B60] hover:text-[#006EB5] hover:underline dark:text-[#F5F5F5] truncate"
                          >
                            {book.title}
                          </button>
                        ) : (
                          <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5] truncate">
                            도서 #{log.bookId}
                          </p>
                        )}
                        <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A7A7A7] line-clamp-1">
                          {book?.authorNames.join(', ') || '저자 정보 없음'}
                        </p>
                      </div>
                      <div className="shrink-0 text-right text-xs font-mono-num">
                        <p className="text-[#006EB5] dark:text-[#C9F56A] font-bold">
                          {getReadingSourceLabel(log.readingSource)}
                        </p>
                        <p className="text-[#64748B] dark:text-[#A7A7A7]">{log.readDate}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {pagedLogsTotalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={logsPage <= 1}
                    onClick={() => setLogsPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#F5F7FA] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>이전</span>
                  </button>
                  <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                    {logsPage} / {pagedLogsTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={logsPage >= pagedLogsTotalPages}
                    onClick={() => setLogsPage((p) => Math.min(pagedLogsTotalPages, p + 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#F5F7FA] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <span>다음</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {tab === 'communities' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] pb-3 dark:border-white/10">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
              <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                가입한 커뮤니티 ({myCommunitiesResult.total.toLocaleString()})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'communities', tab: 'directory' })}
              className="rounded-sm bg-[#183B60] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808]"
            >
              커뮤니티 둘러보기 →
            </button>
          </div>

          {loadingMyCommunities ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-[#64748B]">
              <Loader2 className="h-4 w-4 animate-spin text-[#006EB5]" />
              <span>가입한 커뮤니티를 불러오는 중...</span>
            </div>
          ) : myCommunitiesError ? (
            <div className="rounded-sm border border-[#C62828]/30 bg-white p-6 text-center space-y-2.5 dark:bg-[#1A1A1A]">
              <p className="text-xs font-medium text-[#C62828] dark:text-red-300">
                {myCommunitiesError}
              </p>
              <button
                type="button"
                onClick={() => setMyCommunitiesReloadNonce((n) => n + 1)}
                className="rounded-sm bg-[#006EB5] px-4 py-1.5 text-xs font-bold text-white"
              >
                다시 불러오기
              </button>
            </div>
          ) : myCommunitiesResult.items.length === 0 ? (
            <div className="border border-[#DDE4EC] bg-white p-8 text-center space-y-3 text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              <p>가입한 독서 커뮤니티가 아직 없습니다.</p>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'communities', tab: 'recommended' })}
                className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-1.5 text-xs font-bold text-[#006EB5] hover:bg-[#EAF2F8]"
              >
                맞춤형 추천 커뮤니티 보기
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                {myCommunitiesResult.items.map((com) => (
                  <CommunityCard
                    key={com.communityId}
                    community={com}
                    authors={authors}
                    isJoined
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
              {myCommunitiesResult.totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={myCommunitiesPage <= 1}
                    onClick={() => setMyCommunitiesPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>이전</span>
                  </button>
                  <span className="font-mono-num text-xs text-[#64748B]">
                    {myCommunitiesPage} / {myCommunitiesResult.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={myCommunitiesPage >= myCommunitiesResult.totalPages}
                    onClick={() =>
                      setMyCommunitiesPage((p) =>
                        Math.min(myCommunitiesResult.totalPages, p + 1)
                      )
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <span>다음</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {tab === 'posts' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] pb-3 dark:border-white/10">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
              <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                작성한 글 ({myPostsResult.total.toLocaleString()})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'communities', tab: 'feed' })}
              className="text-xs font-semibold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
            >
              커뮤니티 바로가기 →
            </button>
          </div>

          {loadingMyPosts ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#64748B]">
              <Loader2 className="h-4 w-4 animate-spin text-[#006EB5]" />
              <span>작성한 글을 불러오는 중...</span>
            </div>
          ) : myPostsError ? (
            <div className="rounded-sm border border-[#C62828]/30 bg-white p-6 text-center space-y-2.5 dark:bg-[#1A1A1A]">
              <p className="text-xs font-medium text-[#C62828] dark:text-red-300">
                {myPostsError}
              </p>
              <button
                type="button"
                onClick={() => setMyPostsReloadNonce((n) => n + 1)}
                className="rounded-sm bg-[#006EB5] px-4 py-1.5 text-xs font-bold text-white"
              >
                다시 시도
              </button>
            </div>
          ) : myPostsResult.items.length === 0 ? (
            <div className="border border-[#DDE4EC] bg-white p-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              작성한 커뮤니티 게시글이 없습니다.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="border border-[#DDE4EC] bg-white divide-y divide-[#DDE4EC] dark:border-white/10 dark:bg-[#1A1A1A] dark:divide-white/5">
                {myPostsResult.items.map((p) => (
                  <button
                    key={p.postId}
                    type="button"
                    onClick={() =>
                      onNavigate({
                        name: 'communities',
                        tab: 'feed',
                        selectedCommunityId: p.communityId,
                        postId: p.postId,
                      })
                    }
                    className="flex w-full flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3.5 text-left transition-colors hover:bg-[#F5F7FA] dark:hover:bg-[#222222]"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <span className="inline-block text-[11px] font-semibold text-[#006EB5] dark:text-[#C9F56A]">
                        {p.communityName}
                      </span>
                      <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5] line-clamp-1">
                        {p.title}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                      <span>공감 {p.likeCount}</span>
                      <span>댓글 {p.commentCount}</span>
                      <span>{p.createdAt.slice(0, 10)}</span>
                    </div>
                  </button>
                ))}
              </div>
              {myPostsResult.totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={myPostsPage <= 1}
                    onClick={() => setMyPostsPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>이전</span>
                  </button>
                  <span className="font-mono-num text-xs text-[#64748B]">
                    {myPostsPage} / {myPostsResult.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={myPostsPage >= myPostsResult.totalPages}
                    onClick={() =>
                      setMyPostsPage((p) => Math.min(myPostsResult.totalPages, p + 1))
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <span>다음</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {tab === 'comments' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] pb-3 dark:border-white/10">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
              <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                작성한 댓글 ({myCommentsResult.total.toLocaleString()})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'communities', tab: 'feed' })}
              className="text-xs font-semibold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
            >
              커뮤니티 바로가기 →
            </button>
          </div>

          {loadingMyComments ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#64748B]">
              <Loader2 className="h-4 w-4 animate-spin text-[#006EB5]" />
              <span>작성한 댓글을 불러오는 중...</span>
            </div>
          ) : myCommentsError ? (
            <div className="rounded-sm border border-[#C62828]/30 bg-white p-6 text-center space-y-2.5 dark:bg-[#1A1A1A]">
              <p className="text-xs font-medium text-[#C62828] dark:text-red-300">
                {myCommentsError}
              </p>
              <button
                type="button"
                onClick={() => setMyCommentsReloadNonce((n) => n + 1)}
                className="rounded-sm bg-[#006EB5] px-4 py-1.5 text-xs font-bold text-white"
              >
                다시 시도
              </button>
            </div>
          ) : myCommentsResult.items.length === 0 ? (
            <div className="border border-[#DDE4EC] bg-white p-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              작성한 댓글이 없습니다.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="border border-[#DDE4EC] bg-white divide-y divide-[#DDE4EC] dark:border-white/10 dark:bg-[#1A1A1A] dark:divide-white/5">
                {myCommentsResult.items.map((c) => (
                  <button
                    key={c.commentId}
                    type="button"
                    onClick={() =>
                      onNavigate({
                        name: 'communities',
                        tab: 'feed',
                        selectedCommunityId: c.communityId,
                        postId: c.postId,
                      })
                    }
                    className="block w-full px-4 py-3.5 text-left transition-colors hover:bg-[#F5F7FA] dark:hover:bg-[#222222]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold text-[#006EB5] dark:text-[#C9F56A] truncate">
                        {c.communityName} · {c.postTitle}
                      </p>
                      <span className="font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                        {c.createdAt.slice(0, 10)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[#334155] dark:text-[#E5E5E5] line-clamp-2">
                      {c.content}
                    </p>
                  </button>
                ))}
              </div>
              {myCommentsResult.totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={myCommentsPage <= 1}
                    onClick={() => setMyCommentsPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>이전</span>
                  </button>
                  <span className="font-mono-num text-xs text-[#64748B]">
                    {myCommentsPage} / {myCommentsResult.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={myCommentsPage >= myCommentsResult.totalPages}
                    onClick={() =>
                      setMyCommentsPage((p) =>
                        Math.min(myCommentsResult.totalPages, p + 1)
                      )
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <span>다음</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {tab === 'likes' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4EC] pb-3 dark:border-white/10">
            <div className="flex items-center gap-2">
              <Heart className="h-4 w-4 text-[#C62828] dark:text-[#C9F56A]" />
              <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                좋아요한 글 ({myLikedResult.total.toLocaleString()})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'communities', tab: 'feed' })}
              className="text-xs font-semibold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
            >
              커뮤니티 바로가기 →
            </button>
          </div>

          {loadingMyLiked ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#64748B]">
              <Loader2 className="h-4 w-4 animate-spin text-[#006EB5]" />
              <span>좋아요한 글을 불러오는 중...</span>
            </div>
          ) : myLikedError ? (
            <div className="rounded-sm border border-[#C62828]/30 bg-white p-6 text-center space-y-2.5 dark:bg-[#1A1A1A]">
              <p className="text-xs font-medium text-[#C62828] dark:text-red-300">
                {myLikedError}
              </p>
              <button
                type="button"
                onClick={() => setMyLikedReloadNonce((n) => n + 1)}
                className="rounded-sm bg-[#006EB5] px-4 py-1.5 text-xs font-bold text-white"
              >
                다시 시도
              </button>
            </div>
          ) : myLikedResult.items.length === 0 ? (
            <div className="border border-[#DDE4EC] bg-white p-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              커뮤니티 게시글에 좋아요(공감)를 눌러보세요.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="border border-[#DDE4EC] bg-white divide-y divide-[#DDE4EC] dark:border-white/10 dark:bg-[#1A1A1A] dark:divide-white/5">
                {myLikedResult.items.map((p) => (
                  <button
                    key={p.postId}
                    type="button"
                    onClick={() =>
                      onNavigate({
                        name: 'communities',
                        tab: 'feed',
                        selectedCommunityId: p.communityId,
                        postId: p.postId,
                      })
                    }
                    className="flex w-full flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3.5 text-left transition-colors hover:bg-[#F5F7FA] dark:hover:bg-[#222222]"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <span className="inline-block text-[11px] font-semibold text-[#006EB5] dark:text-[#C9F56A]">
                        {p.communityName}
                      </span>
                      <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5] line-clamp-1">
                        {p.title}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                      <span>{p.memberNickname}</span>
                      <span>공감 {p.likeCount}</span>
                    </div>
                  </button>
                ))}
              </div>
              {myLikedResult.totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={myLikedPage <= 1}
                    onClick={() => setMyLikedPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>이전</span>
                  </button>
                  <span className="font-mono-num text-xs text-[#64748B]">
                    {myLikedPage} / {myLikedResult.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={myLikedPage >= myLikedResult.totalPages}
                    onClick={() =>
                      setMyLikedPage((p) => Math.min(myLikedResult.totalPages, p + 1))
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <span>다음</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {tab === 'programs' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#DDE4EC] pb-3 dark:border-white/10">
            <div className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
              <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                신청 프로그램 ({myPrograms.length}건)
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate({ name: 'programs', category: 'all', view: 'list' })
              }
              className="text-xs font-semibold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
            >
              프로그램 더 찾아보기 →
            </button>
          </div>
          {myPrograms.length === 0 ? (
            <p className="border border-[#DDE4EC] bg-white py-8 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              신청한 독서문화 프로그램이 없습니다.
            </p>
          ) : (
            <div className="border border-[#DDE4EC] bg-white divide-y divide-[#DDE4EC] dark:border-white/10 dark:bg-[#1A1A1A] dark:divide-white/5">
              {myPrograms.map((prog) => (
                <div
                  key={prog.programId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#006EB5] dark:text-[#C9F56A]">
                      {prog.category}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate({
                          name: 'programs',
                          programId: prog.programId,
                        })
                      }
                      className="text-sm font-bold text-[#183B60] hover:underline text-left dark:text-[#F5F5F5]"
                    >
                      {prog.title}
                    </button>
                    <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] font-mono-num">
                      {prog.operationPeriod} · {prog.location}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleApplyProgram(prog.programId)}
                    className="self-start sm:self-center rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-1.5 text-xs text-[#64748B] hover:text-[#C62828] dark:border-white/10 dark:bg-[#2C2C2C] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
                  >
                    신청 취소(시연)
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'settings' && (
        <section className="max-w-xl space-y-5">
          <div className="flex items-center gap-2 border-b border-[#DDE4EC] pb-3 dark:border-white/10">
            <Settings className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
            <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
              개인정보 수정 및 설정 (시연)
            </h2>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editNick.trim()) return;
              onUpdateProfile(editNick.trim(), editAge);
              setSavedToast(true);
              setTimeout(() => setSavedToast(false), 2000);
            }}
            className="space-y-4 rounded-sm border border-[#DDE4EC] bg-white p-5 dark:border-white/10 dark:bg-[#1A1A1A]"
          >
            <div>
              <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                닉네임
              </label>
              <input
                type="text"
                value={editNick}
                onChange={(e) => setEditNick(e.target.value)}
                className="w-full rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#334155] focus:border-[#006EB5] focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                연령대
              </label>
              <select
                value={editAge}
                onChange={(e) => setEditAge(e.target.value as AgeGroup)}
                className="w-full rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#334155] focus:border-[#006EB5] focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                {REGISTER_AGE_GROUPS.map((ag) => (
                  <option key={ag} value={ag}>
                    {ag}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between pt-2">
              {savedToast ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#287A50] dark:text-[#C9F56A]">
                  <Check className="h-4 w-4" />
                  저장되었습니다.
                </span>
              ) : (
                <span className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                  선호 작가 설정은 [선호 작가] 탭에서 TiDB Cloud에 즉시 저장됩니다.
                </span>
              )}
              <button
                type="submit"
                className="rounded-sm bg-[#183B60] px-5 py-2 text-xs font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808]"
              >
                변경 저장
              </button>
            </div>
          </form>

          <div className="flex items-start gap-2 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-3.5 text-xs text-[#64748B] dark:border-white/10 dark:bg-[#222222] dark:text-[#A7A7A7]">
            <Info className="h-4 w-4 shrink-0 text-[#006EB5] dark:text-[#C9F56A] mt-0.5" />
            <span>
              로그인 인증, 세션 유지 및 선호 작가 데이터는 TiDB Cloud와 연동되며, 닉네임·연령대 수정은 현재 화면 미리보기 범위에서 동작합니다.
            </span>
          </div>
        </section>
      )}
    </div>
  );
};
