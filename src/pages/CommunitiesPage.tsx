import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Heart,
  Info,
  Loader2,
  MessageCircle,
  Plus,
  Search,
  Send,
  Share2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { KDC_CATEGORIES } from '../data/mockData';
import {
  buildCommunityPostShareUrl,
  createCommunityPostApi,
  createPostCommentApi,
  deleteCommentApi,
  deletePostApi,
  fetchBooksApi,
  fetchCommunitiesApi,
  fetchCommunityDetailApi,
  fetchCommunityPostsApi,
  fetchPostCommentsApi,
  fetchPostDetailApi,
  fetchPostsApi,
  fetchMyCommunityRecommendationsApi,
  getFriendlyApiErrorMessage,
  joinCommunityApi,
  leaveCommunityApi,
  likePostApi,
  unlikePostApi,
  updateCommentApi,
  updatePostApi,
} from '../services/libraryService';
import {
  AppRoute,
  Author,
  Book,
  Community,
  CommunityCategoryType,
  CommunityDetailResult,
  CommunityPost,
  CommunityRecommendationsResult,
  KdcCode,
  MemberProfile,
  PostComment,
} from '../types/library';
import { CommunityCard } from '../components/cards/CommunityCard';
import { CatalogErrorState } from '../components/common/CatalogFeedback';
import { BookCover } from '../components/media/BookCover';
import { CommunityCover } from '../components/media/CommunityCover';

type CommunityViewTab =
  | 'feed'
  | 'popular'
  | 'latest'
  | 'joined'
  | 'recommended'
  | 'directory';

interface CommunitiesPageProps {
  initialTab?: CommunityViewTab;
  initialDirFilter?: 'all' | 'author' | 'kdc';
  initialCommunityId?: string;
  initialPostId?: string;
  currentUser: MemberProfile | null;
  authors: Author[];
  onNavigate: (route: AppRoute) => void;
  onRequireLogin: () => void;
  onNotify?: (message: string) => void;
}

const POST_PAGE_SIZE = 10;
const DIRECTORY_PAGE_SIZE = 12;
const COMMENT_PAGE_SIZE = 20;

function formatDateTimeLabel(value?: string): string {
  if (!value) return '-';
  return value.length >= 16 ? value.slice(0, 16).replace('T', ' ') : value;
}

function getCommunityTypeLabel(type: CommunityCategoryType, kdcCode?: KdcCode): string {
  if (type === 'author') return '작가 커뮤니티';
  if (type === 'kdc') return kdcCode ? `KDC ${kdcCode} 분야 커뮤니티` : '분야 커뮤니티';
  if (type === 'mixed') return '작가 · 분야 커뮤니티';
  return '독서 커뮤니티';
}

export const CommunitiesPage: React.FC<CommunitiesPageProps> = ({
  initialTab = 'feed',
  initialDirFilter = 'all',
  initialCommunityId,
  initialPostId,
  currentUser,
  authors,
  onNavigate,
  onRequireLogin,
  onNotify,
}) => {
  const [viewTab, setViewTab] = useState<CommunityViewTab>(initialTab);
  const [selectedCommunityId, setSelectedCommunityId] = useState<string | 'all'>(
    initialCommunityId ?? 'all'
  );
  const [activePostId, setActivePostId] = useState<string | null>(initialPostId ?? null);

  // Sidebar community list (all 40 communities fit cleanly in one page)
  const [sidebarCommunities, setSidebarCommunities] = useState<Community[]>([]);
  const [sidebarTotal, setSidebarTotal] = useState(0);
  const [loadingSidebar, setLoadingSidebar] = useState(true);
  const [sidebarError, setSidebarError] = useState<string | null>(null);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [sidebarReloadNonce, setSidebarReloadNonce] = useState(0);

  // Active community detail (when selectedCommunityId !== 'all')
  const [communityDetail, setCommunityDetail] = useState<CommunityDetailResult | null>(null);
  const [loadingCommunityDetail, setLoadingCommunityDetail] = useState(false);
  const [communityDetailError, setCommunityDetailError] = useState<string | null>(null);
  const [communityDetailReloadNonce, setCommunityDetailReloadNonce] = useState(0);
  const [joinBusyId, setJoinBusyId] = useState<string | null>(null);
  const [confirmLeaveId, setConfirmLeaveId] = useState<string | null>(null);

  // Directory tab state
  const [dirFilter, setDirFilter] = useState<'all' | 'author' | 'kdc'>(initialDirFilter);
  const [dirKdc, setDirKdc] = useState<string>('all');
  const [dirQueryInput, setDirQueryInput] = useState('');
  const [dirQueryDebounced, setDirQueryDebounced] = useState('');
  const [dirSort, setDirSort] = useState<'popular' | 'active' | 'latest'>('popular');
  const [dirPage, setDirPage] = useState(1);
  const [dirResult, setDirResult] = useState<{
    items: Community[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });
  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [directoryReloadNonce, setDirectoryReloadNonce] = useState(0);

  // Recommended communities tab state
  const [recsResult, setRecsResult] = useState<CommunityRecommendationsResult | null>(null);
  const [guestPopularRecs, setGuestPopularRecs] = useState<Community[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [recsError, setRecsError] = useState<string | null>(null);
  const [recsReloadNonce, setRecsReloadNonce] = useState(0);

  // Posts feed state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortBy, setSortBy] = useState<'latest' | 'popular'>(
    initialTab === 'popular' ? 'popular' : 'latest'
  );
  const [feedPage, setFeedPage] = useState(1);
  const [postsResult, setPostsResult] = useState<{
    items: CommunityPost[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [postsError, setPostsError] = useState<string | null>(null);
  const [postsReloadNonce, setPostsReloadNonce] = useState(0);

  // Post detail & comments state
  const [postDetail, setPostDetail] = useState<{
    post: CommunityPost;
    community: Community;
  } | null>(null);
  const [loadingPostDetail, setLoadingPostDetail] = useState(false);
  const [postDetailError, setPostDetailError] = useState<string | null>(null);
  const [postDetailNotFound, setPostDetailNotFound] = useState(false);
  const [postDetailReloadNonce, setPostDetailReloadNonce] = useState(0);

  const [commentPage, setCommentPage] = useState(1);
  const [commentsResult, setCommentsResult] = useState<{
    items: PostComment[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [commentsReloadNonce, setCommentsReloadNonce] = useState(0);

  // Create post state
  const [showPostForm, setShowPostForm] = useState(false);
  const [writeCommunityId, setWriteCommunityId] = useState<string>(initialCommunityId ?? '');
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [bookSearchQuery, setBookSearchQuery] = useState('');
  const [bookSearchResults, setBookSearchResults] = useState<Book[]>([]);
  const [loadingBookSearch, setLoadingBookSearch] = useState(false);
  const [bookSearchError, setBookSearchError] = useState<string | null>(null);
  const [submittingPost, setSubmittingPost] = useState(false);
  const [postFormError, setPostFormError] = useState<string | null>(null);

  // Edit / delete post state
  const [editingPost, setEditingPost] = useState(false);
  const [editPostTitle, setEditPostTitle] = useState('');
  const [editPostContent, setEditPostContent] = useState('');
  const [editSelectedBook, setEditSelectedBook] = useState<Book | null>(null);
  const [editBookQuery, setEditBookQuery] = useState('');
  const [editBookResults, setEditBookResults] = useState<Book[]>([]);
  const [loadingEditBookSearch, setLoadingEditBookSearch] = useState(false);
  const [editBookSearchError, setEditBookSearchError] = useState<string | null>(null);
  const [savingEditPost, setSavingEditPost] = useState(false);
  const [editPostError, setEditPostError] = useState<string | null>(null);
  const [confirmDeletePost, setConfirmDeletePost] = useState(false);
  const [deletingPost, setDeletingPost] = useState(false);

  // Comment create / edit / delete state
  const [commentDraft, setCommentDraft] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentFormError, setCommentFormError] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editCommentContent, setEditCommentContent] = useState('');
  const [savingCommentId, setSavingCommentId] = useState<string | null>(null);
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<string | null>(null);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);

  // Like busy state
  const [likeBusyPostId, setLikeBusyPostId] = useState<string | null>(null);

  const showToast = useCallback(
    (msg: string) => {
      onNotify?.(msg);
    },
    [onNotify]
  );

  // Sync route props
  useEffect(() => {
    setViewTab(initialTab);
    if (initialTab === 'popular') setSortBy('popular');
    else if (initialTab === 'latest') setSortBy('latest');
  }, [initialTab]);

  useEffect(() => {
    setDirFilter(initialDirFilter);
    if (initialDirFilter !== 'kdc') setDirKdc('all');
    setDirPage(1);
  }, [initialDirFilter]);

  useEffect(() => {
    setSelectedCommunityId(initialCommunityId ?? 'all');
    if (initialCommunityId) setWriteCommunityId(initialCommunityId);
    setFeedPage(1);
    setConfirmLeaveId(null);
  }, [initialCommunityId]);

  useEffect(() => {
    setActivePostId(initialPostId ?? null);
    setCommentPage(1);
    setEditingPost(false);
    setConfirmDeletePost(false);
    setEditingCommentId(null);
    setConfirmDeleteCommentId(null);
  }, [initialPostId]);

  // Reset user-specific interactive state on auth change
  useEffect(() => {
    setShowPostForm(false);
    setEditingPost(false);
    setConfirmDeletePost(false);
    setEditingCommentId(null);
    setConfirmDeleteCommentId(null);
    setConfirmLeaveId(null);
    setRecsResult(null);
    setRecsError(null);
    setSidebarReloadNonce((n) => n + 1);
    setCommunityDetailReloadNonce((n) => n + 1);
    setDirectoryReloadNonce((n) => n + 1);
    setPostsReloadNonce((n) => n + 1);
    setPostDetailReloadNonce((n) => n + 1);
    setCommentsReloadNonce((n) => n + 1);
    setRecsReloadNonce((n) => n + 1);
  }, [currentUser?.memberId]);

  // Debounce searches
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setFeedPage(1);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDirQueryDebounced(dirQueryInput.trim());
      setDirPage(1);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [dirQueryInput]);

  // Debounced DB book search for post composer
  useEffect(() => {
    if (!showPostForm) return;
    const q = bookSearchQuery.trim();
    if (!q) {
      setBookSearchResults([]);
      setBookSearchError(null);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoadingBookSearch(true);
      setBookSearchError(null);
      fetchBooksApi({ q, limit: 8 }, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) setBookSearchResults(res.items);
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === 'AbortError') return;
          if (!controller.signal.aborted) {
            setBookSearchResults([]);
            setBookSearchError(getFriendlyApiErrorMessage(err));
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingBookSearch(false);
        });
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [showPostForm, bookSearchQuery]);

  // Debounced DB book search for post edit
  useEffect(() => {
    if (!editingPost) return;
    const q = editBookQuery.trim();
    if (!q) {
      setEditBookResults([]);
      setEditBookSearchError(null);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoadingEditBookSearch(true);
      setEditBookSearchError(null);
      fetchBooksApi({ q, limit: 8 }, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) setEditBookResults(res.items);
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === 'AbortError') return;
          if (!controller.signal.aborted) {
            setEditBookResults([]);
            setEditBookSearchError(getFriendlyApiErrorMessage(err));
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingEditBookSearch(false);
        });
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [editingPost, editBookQuery]);

  // Load sidebar communities (real DB)
  useEffect(() => {
    const controller = new AbortController();
    setLoadingSidebar(true);
    setSidebarError(null);
    fetchCommunitiesApi({ sort: 'popular', page: 1, limit: 50 }, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setSidebarCommunities(res.items);
        setSidebarTotal(res.total);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setSidebarError(getFriendlyApiErrorMessage(err));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingSidebar(false);
      });
    return () => controller.abort();
  }, [sidebarReloadNonce]);

  // Keep writeCommunityId synchronized with loaded communities when viewing all
  useEffect(() => {
    if (selectedCommunityId !== 'all') {
      setWriteCommunityId(selectedCommunityId);
      return;
    }
    if (!writeCommunityId && sidebarCommunities.length > 0) {
      const firstJoined = sidebarCommunities.find((c) => c.isJoinedByMe);
      setWriteCommunityId((firstJoined ?? sidebarCommunities[0]).communityId);
    }
  }, [selectedCommunityId, writeCommunityId, sidebarCommunities]);

  // Load selected community detail
  useEffect(() => {
    if (selectedCommunityId === 'all') {
      setCommunityDetail(null);
      setCommunityDetailError(null);
      return;
    }
    const controller = new AbortController();
    setLoadingCommunityDetail(true);
    setCommunityDetailError(null);
    fetchCommunityDetailApi(selectedCommunityId, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setCommunityDetail(res);
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setCommunityDetailError(getFriendlyApiErrorMessage(err));
        setCommunityDetail(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingCommunityDetail(false);
      });
    return () => controller.abort();
  }, [selectedCommunityId, communityDetailReloadNonce]);

  // Load directory tab
  useEffect(() => {
    if (viewTab !== 'directory') return;
    const controller = new AbortController();
    setLoadingDirectory(true);
    setDirectoryError(null);
    fetchCommunitiesApi(
      {
        filter: dirFilter,
        kdc: dirFilter === 'kdc' && dirKdc !== 'all' ? dirKdc : undefined,
        q: dirQueryDebounced || undefined,
        sort: dirSort,
        page: dirPage,
        limit: DIRECTORY_PAGE_SIZE,
      },
      controller.signal
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        setDirResult({
          items: res.items,
          total: res.total,
          totalPages: res.totalPages,
        });
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setDirectoryError(getFriendlyApiErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDirectory(false);
      });
    return () => controller.abort();
  }, [viewTab, dirFilter, dirKdc, dirQueryDebounced, dirSort, dirPage, directoryReloadNonce]);

  // Load recommended tab
  useEffect(() => {
    if (viewTab !== 'recommended') return;
    const controller = new AbortController();
    setLoadingRecs(true);
    setRecsError(null);

    if (currentUser) {
      fetchMyCommunityRecommendationsApi({ limit: 12 }, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) {
            setRecsResult(res);
          }
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === 'AbortError') return;
          setRecsError(getFriendlyApiErrorMessage(err));
          setRecsResult(null);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingRecs(false);
        });
    } else {
      fetchCommunitiesApi({ sort: 'popular', page: 1, limit: 6 }, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) {
            setGuestPopularRecs(res.items);
            setRecsResult(null);
          }
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === 'AbortError') return;
          setRecsError(getFriendlyApiErrorMessage(err));
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingRecs(false);
        });
    }

    return () => controller.abort();
  }, [viewTab, currentUser?.memberId, recsReloadNonce]);

  // Load posts feed
  useEffect(() => {
    if (viewTab === 'directory' || viewTab === 'recommended' || activePostId) return;
    if (viewTab === 'joined' && !currentUser) {
      setPostsResult({ items: [], total: 0, totalPages: 1 });
      setPostsError(null);
      setLoadingPosts(false);
      return;
    }

    const controller = new AbortController();
    setLoadingPosts(true);
    setPostsError(null);

    const reqPromise =
      selectedCommunityId !== 'all' && viewTab !== 'joined'
        ? fetchCommunityPostsApi(
            selectedCommunityId,
            {
              q: debouncedSearch || undefined,
              sort: sortBy,
              page: feedPage,
              limit: POST_PAGE_SIZE,
            },
            controller.signal
          )
        : fetchPostsApi(
            {
              communityId: selectedCommunityId,
              joinedOnly: viewTab === 'joined',
              q: debouncedSearch || undefined,
              sort: sortBy,
              page: feedPage,
              limit: POST_PAGE_SIZE,
            },
            controller.signal
          );

    reqPromise
      .then((res) => {
        if (controller.signal.aborted) return;
        setPostsResult({
          items: res.items,
          total: res.total,
          totalPages: res.totalPages,
        });
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setPostsError(getFriendlyApiErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingPosts(false);
      });

    return () => controller.abort();
  }, [
    viewTab,
    selectedCommunityId,
    activePostId,
    debouncedSearch,
    sortBy,
    feedPage,
    currentUser?.memberId,
    postsReloadNonce,
  ]);

  // Load post detail
  useEffect(() => {
    if (!activePostId) {
      setPostDetail(null);
      setPostDetailError(null);
      setPostDetailNotFound(false);
      return;
    }
    const controller = new AbortController();
    setLoadingPostDetail(true);
    setPostDetailError(null);
    setPostDetailNotFound(false);

    fetchPostDetailApi(activePostId, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setPostDetail(res);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        const msg = getFriendlyApiErrorMessage(err);
        if ((err as { status?: number })?.status === 404) {
          setPostDetailNotFound(true);
        }
        setPostDetailError(msg);
        setPostDetail(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingPostDetail(false);
      });

    return () => controller.abort();
  }, [activePostId, postDetailReloadNonce]);

  // Load post comments
  useEffect(() => {
    if (!activePostId) {
      setCommentsResult({ items: [], total: 0, totalPages: 1 });
      setCommentsError(null);
      return;
    }
    const controller = new AbortController();
    setLoadingComments(true);
    setCommentsError(null);

    fetchPostCommentsApi(
      activePostId,
      { page: commentPage, limit: COMMENT_PAGE_SIZE },
      controller.signal
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setCommentsResult({
            items: res.items,
            total: res.total,
            totalPages: res.totalPages,
          });
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setCommentsError(getFriendlyApiErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingComments(false);
      });

    return () => controller.abort();
  }, [activePostId, commentPage, commentsReloadNonce]);

  const joinedCommunities = sidebarCommunities.filter((c) => c.isJoinedByMe);

  const activeCommunitySummary =
    selectedCommunityId !== 'all'
      ? communityDetail?.community ??
        sidebarCommunities.find((c) => c.communityId === selectedCommunityId)
      : undefined;

  const filteredSidebarCommunities = sidebarSearch.trim()
    ? sidebarCommunities.filter((c) => {
        const q = sidebarSearch.trim().toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          (c.canonicalAuthorName ?? '').toLowerCase().includes(q)
        );
      })
    : sidebarCommunities;

  const handleSelectCommunity = (communityId: string | 'all') => {
    setConfirmLeaveId(null);
    setActivePostId(null);
    setSelectedCommunityId(communityId);
    if (communityId !== 'all') {
      setWriteCommunityId(communityId);
    }
    setFeedPage(1);
    onNavigate({
      name: 'communities',
      tab: viewTab === 'directory' || viewTab === 'recommended' ? 'feed' : viewTab,
      selectedCommunityId: communityId === 'all' ? undefined : communityId,
    });
  };

  const handleOpenPost = (postId: string, communityId?: string) => {
    setActivePostId(postId);
    setCommentPage(1);
    setEditingPost(false);
    setConfirmDeletePost(false);
    onNavigate({
      name: 'communities',
      tab: viewTab,
      selectedCommunityId:
        communityId ?? (selectedCommunityId === 'all' ? undefined : selectedCommunityId),
      postId,
    });
  };

  const handleClosePost = () => {
    setActivePostId(null);
    setEditingPost(false);
    setConfirmDeletePost(false);
    onNavigate({
      name: 'communities',
      tab: viewTab === 'directory' || viewTab === 'recommended' ? 'feed' : viewTab,
      selectedCommunityId: selectedCommunityId === 'all' ? undefined : selectedCommunityId,
    });
  };

  const handleJoinCommunity = async (communityId: string) => {
    if (!currentUser) {
      onRequireLogin();
      return;
    }
    setJoinBusyId(communityId);
    try {
      const res = await joinCommunityApi(communityId);
      setSidebarCommunities((prev) =>
        prev.map((c) =>
          c.communityId === communityId
            ? { ...c, isJoinedByMe: true, memberCount: res.memberCount }
            : c
        )
      );
      setDirResult((prev) => ({
        ...prev,
        items: prev.items.map((c) =>
          c.communityId === communityId
            ? { ...c, isJoinedByMe: true, memberCount: res.memberCount }
            : c
        ),
      }));
      setCommunityDetail((prev) =>
        prev && prev.community.communityId === communityId
          ? {
              ...prev,
              community: {
                ...prev.community,
                isJoinedByMe: true,
                memberCount: res.memberCount,
              },
            }
          : prev
      );
      setPostDetail((prev) =>
        prev && prev.community.communityId === communityId
          ? {
              ...prev,
              community: {
                ...prev.community,
                isJoinedByMe: true,
                memberCount: res.memberCount,
              },
            }
          : prev
      );
      setSidebarReloadNonce((n) => n + 1);
      setRecsReloadNonce((n) => n + 1);
      if (viewTab === 'joined') setPostsReloadNonce((n) => n + 1);
      showToast(res.alreadyJoined ? '이미 가입된 커뮤니티입니다.' : '커뮤니티에 가입했습니다.');
    } catch (err) {
      showToast(getFriendlyApiErrorMessage(err));
    } finally {
      setJoinBusyId(null);
    }
  };

  const handleConfirmLeaveCommunity = async (communityId: string) => {
    if (!currentUser) {
      onRequireLogin();
      return;
    }
    setJoinBusyId(communityId);
    try {
      const res = await leaveCommunityApi(communityId);
      setConfirmLeaveId(null);
      setSidebarCommunities((prev) =>
        prev.map((c) =>
          c.communityId === communityId
            ? { ...c, isJoinedByMe: false, memberCount: res.memberCount }
            : c
        )
      );
      setDirResult((prev) => ({
        ...prev,
        items: prev.items.map((c) =>
          c.communityId === communityId
            ? { ...c, isJoinedByMe: false, memberCount: res.memberCount }
            : c
        ),
      }));
      setCommunityDetail((prev) =>
        prev && prev.community.communityId === communityId
          ? {
              ...prev,
              community: {
                ...prev.community,
                isJoinedByMe: false,
                memberCount: res.memberCount,
              },
            }
          : prev
      );
      setPostDetail((prev) =>
        prev && prev.community.communityId === communityId
          ? {
              ...prev,
              community: {
                ...prev.community,
                isJoinedByMe: false,
                memberCount: res.memberCount,
              },
            }
          : prev
      );
      setSidebarReloadNonce((n) => n + 1);
      setRecsReloadNonce((n) => n + 1);
      if (viewTab === 'joined') setPostsReloadNonce((n) => n + 1);
      showToast('커뮤니티에서 탈퇴했습니다.');
    } catch (err) {
      showToast(getFriendlyApiErrorMessage(err));
    } finally {
      setJoinBusyId(null);
    }
  };

  const handleToggleLike = async (post: CommunityPost) => {
    if (!currentUser) {
      onRequireLogin();
      return;
    }
    if (likeBusyPostId === post.postId) return;
    setLikeBusyPostId(post.postId);
    try {
      const res = post.isLikedByMe
        ? await unlikePostApi(post.postId)
        : await likePostApi(post.postId);
      setPostsResult((prev) => ({
        ...prev,
        items: prev.items.map((p) =>
          p.postId === post.postId
            ? { ...p, isLikedByMe: res.liked, likeCount: res.likeCount }
            : p
        ),
      }));
      setPostDetail((prev) =>
        prev && prev.post.postId === post.postId
          ? {
              ...prev,
              post: { ...prev.post, isLikedByMe: res.liked, likeCount: res.likeCount },
            }
          : prev
      );
    } catch (err) {
      showToast(getFriendlyApiErrorMessage(err));
    } finally {
      setLikeBusyPostId(null);
    }
  };

  const handleSharePost = async (post: CommunityPost) => {
    const shareUrl = buildCommunityPostShareUrl(post.postId, post.communityId);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareUrl);
        showToast('게시글 공유 링크가 복사되었습니다.');
        return;
      }
    } catch {
      // Fallback below
    }
    try {
      const temp = document.createElement('textarea');
      temp.value = shareUrl;
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      showToast('게시글 공유 링크가 복사되었습니다.');
    } catch {
      showToast(`공유 링크: ${shareUrl}`);
    }
  };

  const handleOpenPostComposer = () => {
    if (!currentUser) {
      onRequireLogin();
      return;
    }
    setPostFormError(null);
    if (selectedCommunityId !== 'all') {
      setWriteCommunityId(selectedCommunityId);
    } else if (!writeCommunityId && joinedCommunities[0]) {
      setWriteCommunityId(joinedCommunities[0].communityId);
    } else if (!writeCommunityId && sidebarCommunities[0]) {
      setWriteCommunityId(sidebarCommunities[0].communityId);
    }
    setShowPostForm((prev) => !prev);
  };

  const handleSubmitCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireLogin();
      return;
    }
    if (!writeCommunityId) {
      setPostFormError('게시글을 작성할 커뮤니티를 선택해 주세요.');
      return;
    }
    setSubmittingPost(true);
    setPostFormError(null);
    try {
      const created = await createCommunityPostApi(writeCommunityId, {
        title: postTitle.trim(),
        content: postContent.trim(),
        recommendedIsbn: selectedBook ? selectedBook.isbn : null,
      });
      setPostTitle('');
      setPostContent('');
      setSelectedBook(null);
      setBookSearchQuery('');
      setBookSearchResults([]);
      setShowPostForm(false);
      setSidebarReloadNonce((n) => n + 1);
      setPostsReloadNonce((n) => n + 1);
      setCommunityDetailReloadNonce((n) => n + 1);
      showToast('게시글이 등록되었습니다.');
      handleOpenPost(created.postId, created.communityId);
    } catch (err) {
      setPostFormError(getFriendlyApiErrorMessage(err));
    } finally {
      setSubmittingPost(false);
    }
  };

  const handleStartEditPost = (post: CommunityPost) => {
    setEditPostTitle(post.title);
    setEditPostContent(post.content);
    setEditSelectedBook(post.recommendedBook ?? null);
    setEditBookQuery('');
    setEditBookResults([]);
    setEditPostError(null);
    setEditingPost(true);
  };

  const handleSubmitEditPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postDetail) return;
    setSavingEditPost(true);
    setEditPostError(null);
    try {
      const updated = await updatePostApi(postDetail.post.postId, {
        title: editPostTitle.trim(),
        content: editPostContent.trim(),
        recommendedIsbn: editSelectedBook ? editSelectedBook.isbn : null,
      });
      setPostDetail((prev) => (prev ? { ...prev, post: updated } : prev));
      setPostsResult((prev) => ({
        ...prev,
        items: prev.items.map((p) => (p.postId === updated.postId ? updated : p)),
      }));
      setEditingPost(false);
      showToast('게시글이 수정되었습니다.');
    } catch (err) {
      setEditPostError(getFriendlyApiErrorMessage(err));
    } finally {
      setSavingEditPost(false);
    }
  };

  const handleConfirmDeletePost = async () => {
    if (!postDetail) return;
    setDeletingPost(true);
    try {
      const deletedId = await deletePostApi(postDetail.post.postId);
      setConfirmDeletePost(false);
      setPostDetail(null);
      setActivePostId(null);
      setPostsResult((prev) => ({
        ...prev,
        items: prev.items.filter((p) => p.postId !== deletedId),
        total: Math.max(0, prev.total - 1),
      }));
      setSidebarReloadNonce((n) => n + 1);
      setCommunityDetailReloadNonce((n) => n + 1);
      setPostsReloadNonce((n) => n + 1);
      showToast('게시글이 삭제되었습니다.');
      onNavigate({
        name: 'communities',
        tab: viewTab === 'directory' || viewTab === 'recommended' ? 'feed' : viewTab,
        selectedCommunityId: selectedCommunityId === 'all' ? undefined : selectedCommunityId,
      });
    } catch (err) {
      showToast(getFriendlyApiErrorMessage(err));
    } finally {
      setDeletingPost(false);
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireLogin();
      return;
    }
    if (!postDetail || !commentDraft.trim()) return;
    setSubmittingComment(true);
    setCommentFormError(null);
    try {
      await createPostCommentApi(postDetail.post.postId, commentDraft.trim());
      setCommentDraft('');
      setPostDetail((prev) =>
        prev
          ? {
              ...prev,
              post: { ...prev.post, commentCount: prev.post.commentCount + 1 },
            }
          : prev
      );
      setPostsResult((prev) => ({
        ...prev,
        items: prev.items.map((p) =>
          p.postId === postDetail.post.postId
            ? { ...p, commentCount: p.commentCount + 1 }
            : p
        ),
      }));
      setCommentsReloadNonce((n) => n + 1);
      showToast('댓글이 등록되었습니다.');
    } catch (err) {
      setCommentFormError(getFriendlyApiErrorMessage(err));
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleSaveCommentEdit = async (commentId: string) => {
    if (!editCommentContent.trim()) return;
    setSavingCommentId(commentId);
    try {
      const updated = await updateCommentApi(commentId, editCommentContent.trim());
      setCommentsResult((prev) => ({
        ...prev,
        items: prev.items.map((c) => (c.commentId === commentId ? updated : c)),
      }));
      setEditingCommentId(null);
      showToast('댓글이 수정되었습니다.');
    } catch (err) {
      showToast(getFriendlyApiErrorMessage(err));
    } finally {
      setSavingCommentId(null);
    }
  };

  const handleConfirmDeleteComment = async (commentId: string) => {
    setDeletingCommentId(commentId);
    try {
      const res = await deleteCommentApi(commentId);
      setConfirmDeleteCommentId(null);
      setCommentsResult((prev) => ({
        ...prev,
        items: prev.items.filter((c) => c.commentId !== res.deletedCommentId),
        total: Math.max(0, prev.total - 1),
      }));
      setPostDetail((prev) =>
        prev && prev.post.postId === res.postId
          ? {
              ...prev,
              post: {
                ...prev.post,
                commentCount: Math.max(0, prev.post.commentCount - 1),
              },
            }
          : prev
      );
      setPostsResult((prev) => ({
        ...prev,
        items: prev.items.map((p) =>
          p.postId === res.postId
            ? { ...p, commentCount: Math.max(0, p.commentCount - 1) }
            : p
        ),
      }));
      showToast('댓글이 삭제되었습니다.');
    } catch (err) {
      showToast(getFriendlyApiErrorMessage(err));
    } finally {
      setDeletingCommentId(null);
    }
  };

  const writeCommunityObj = sidebarCommunities.find(
    (c) => c.communityId === writeCommunityId
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Top Underline Navigation Tabs */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#006EB5] dark:text-[#7CC4FA]">
              CENTRAL LIBRARY COMMUNITY
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
              독서 커뮤니티
            </h1>
            <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
              전체 {sidebarTotal > 0 ? sidebarTotal.toLocaleString() : '-'}개 독서 커뮤니티
              {currentUser ? ` · 내 가입 모임 ${joinedCommunities.length}개` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-[#DDE4EC] dark:border-white/10">
          {(
            [
              { id: 'feed', label: '전체 피드' },
              { id: 'popular', label: '인기 게시글' },
              { id: 'latest', label: '최신 게시글' },
              { id: 'joined', label: '가입한 모임' },
              { id: 'recommended', label: '추천 모임' },
              { id: 'directory', label: '커뮤니티 목록' },
            ] as const
          ).map((tab) => {
            const active = viewTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  setViewTab(tab.id);
                  setActivePostId(null);
                  setFeedPage(1);
                  if (tab.id === 'popular') setSortBy('popular');
                  if (tab.id === 'latest' || tab.id === 'feed') setSortBy('latest');
                  onNavigate({
                    name: 'communities',
                    tab: tab.id,
                    selectedCommunityId:
                      selectedCommunityId === 'all' ? undefined : selectedCommunityId,
                  });
                }}
                className={`border-b-2 -mb-[1px] py-2.5 text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#006EB5] font-bold text-[#006EB5] dark:border-[#C9F56A] dark:text-[#C9F56A]'
                    : 'border-transparent font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Directory Grid View */}
      {viewTab === 'directory' ? (
        <section className="space-y-5">
          <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-3 dark:border-white/10 dark:bg-[#1A1A1A]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: '전체 모임' },
                    { id: 'author', label: '작가별' },
                    { id: 'kdc', label: 'KDC 분야별' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setDirFilter(item.id);
                      if (item.id !== 'kdc') setDirKdc('all');
                      setDirPage(1);
                    }}
                    className={`rounded-sm px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      dirFilter === item.id
                        ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                        : 'border border-[#DDE4EC] bg-white text-[#334155] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}

                {dirFilter === 'kdc' && (
                  <select
                    value={dirKdc}
                    onChange={(e) => {
                      setDirKdc(e.target.value);
                      setDirPage(1);
                    }}
                    className="rounded-sm border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#183B60] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <option value="all">전체 KDC 분류</option>
                    {KDC_CATEGORIES.map((cat) => (
                      <option key={cat.code} value={cat.code}>
                        {cat.code} {cat.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={dirSort}
                  onChange={(e) => {
                    setDirSort(e.target.value as 'popular' | 'active' | 'latest');
                    setDirPage(1);
                  }}
                  className="rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#183B60] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                >
                  <option value="popular">참여·인기순</option>
                  <option value="active">최근 활동순</option>
                  <option value="latest">최신 개설순</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2 focus-within:border-[#006EB5] dark:border-white/10 dark:bg-[#222222]">
              <Search className="h-3.5 w-3.5 text-[#64748B] dark:text-[#A7A7A7]" />
              <input
                type="text"
                value={dirQueryInput}
                onChange={(e) => setDirQueryInput(e.target.value)}
                placeholder="커뮤니티 이름, 설명 또는 작가명으로 검색"
                className="w-full bg-transparent text-xs text-[#334155] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
              />
              {dirQueryInput && (
                <button
                  type="button"
                  onClick={() => setDirQueryInput('')}
                  className="text-[#64748B] hover:text-[#183B60]"
                  aria-label="검색어 지우기"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {loadingDirectory ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#64748B] dark:text-[#A7A7A7]">
              <Loader2 className="h-4 w-4 animate-spin text-[#006EB5] dark:text-[#C9F56A]" />
              <span>커뮤니티 목록을 불러오는 중...</span>
            </div>
          ) : directoryError ? (
            <CatalogErrorState
              message={directoryError}
              onRetry={() => setDirectoryReloadNonce((n) => n + 1)}
            />
          ) : dirResult.items.length === 0 ? (
            <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-10 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              조건에 맞는 커뮤니티가 없습니다.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {dirResult.items.map((com) => (
                  <CommunityCard
                    key={com.communityId}
                    community={com}
                    authors={authors}
                    onSelect={(id) => handleSelectCommunity(id)}
                  />
                ))}
              </div>

              {dirResult.totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={dirPage <= 1}
                    onClick={() => setDirPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#F5F7FA] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>이전</span>
                  </button>
                  <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                    {dirPage} / {dirResult.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={dirPage >= dirResult.totalPages}
                    onClick={() => setDirPage((p) => Math.min(dirResult.totalPages, p + 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#F5F7FA] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <span>다음</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      ) : viewTab === 'recommended' ? (
        /* Recommended Communities Tab */
        <section className="space-y-5">
          {loadingRecs ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#64748B] dark:text-[#A7A7A7]">
              <Loader2 className="h-4 w-4 animate-spin text-[#006EB5] dark:text-[#C9F56A]" />
              <span>독서 취향에 맞는 커뮤니티를 분석하는 중...</span>
            </div>
          ) : recsError ? (
            <CatalogErrorState
              message={recsError}
              onRetry={() => setRecsReloadNonce((n) => n + 1)}
            />
          ) : !currentUser ? (
            <div className="space-y-6">
              <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 dark:border-white/10 dark:bg-[#1C1C1C]">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
                    <Sparkles className="h-4 w-4" />
                    <span>맞춤형 독서 커뮤니티 추천</span>
                  </div>
                  <h2 className="text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                    로그인하면 선호 작가와 독서 이력을 바탕으로 커뮤니티를 추천해 드립니다
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                    아래는 현재 많은 독자들이 참여하고 있는 인기 커뮤니티입니다.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRequireLogin}
                  className="self-start sm:self-auto rounded-sm bg-[#183B60] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808] whitespace-nowrap shrink-0"
                >
                  로그인하고 맞춤 추천 받기
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {guestPopularRecs.map((com) => (
                  <CommunityCard
                    key={com.communityId}
                    community={com}
                    authors={authors}
                    onSelect={(id) => handleSelectCommunity(id)}
                  />
                ))}
              </div>
            </div>
          ) : recsResult ? (
            <div className="space-y-5">
              <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-5 space-y-2.5 dark:border-white/10 dark:bg-[#1C1C1C]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
                    <Sparkles className="h-4 w-4" />
                    <span>{currentUser.nickname}님을 위한 맞춤형 커뮤니티 추천</span>
                  </div>
                  <span className="font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                    선호 작가 {recsResult.profileSummary.favoriteAuthorCount}명 · 읽은 도서{' '}
                    {recsResult.profileSummary.readBookCount}권 반영
                  </span>
                </div>
                <p className="text-xs text-[#183B60] dark:text-[#E5E5E5] leading-relaxed">
                  {recsResult.algorithmNote}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                  <span>선호작가 가중치 {(recsResult.activeWeights.favoriteAuthor * 100).toFixed(0)}%</span>
                  <span>·</span>
                  <span>선호분야 {(recsResult.activeWeights.preferredKdc * 100).toFixed(0)}%</span>
                  <span>·</span>
                  <span>읽은작가 {(recsResult.activeWeights.readAuthor * 100).toFixed(0)}%</span>
                  <span>·</span>
                  <span>인기도 {(recsResult.activeWeights.popularity * 100).toFixed(0)}%</span>
                </div>
              </div>

              {recsResult.items.length === 0 ? (
                <div className="rounded-sm border border-[#DDE4EC] bg-white p-10 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
                  현재 추천 가능한 미가입 커뮤니티가 없습니다.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {recsResult.items.map((item) => {
                    const com = item.community;
                    const busy = joinBusyId === com.communityId;
                    return (
                      <div
                        key={com.communityId}
                        className="flex flex-col justify-between rounded-sm border border-[#DDE4EC] bg-white p-4 space-y-3 dark:border-white/10 dark:bg-[#1A1A1A]"
                      >
                        <div className="flex items-start gap-3">
                          <div className="h-16 w-16 shrink-0">
                            <CommunityCover community={com} />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-bold text-[#006EB5] dark:text-[#C9F56A]">
                                {getCommunityTypeLabel(com.type, com.kdcCode)}
                              </span>
                              <span className="font-mono-num font-bold text-[#183B60] dark:text-[#F5F5F5]">
                                적합도 {Math.round(item.recommendationScore * 100)}점
                              </span>
                            </div>
                            <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5] line-clamp-1">
                              {com.name}
                            </h3>
                            <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] line-clamp-2">
                              {item.primaryReason}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-[#DDE4EC] pt-3 dark:border-white/10">
                          <span className="font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                            참여 {com.memberCount.toLocaleString()}명 · 글 {com.postCount.toLocaleString()}건
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSelectCommunity(com.communityId)}
                              className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-1.5 text-[11px] font-semibold text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                            >
                              둘러보기
                            </button>
                            {!com.isJoinedByMe && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleJoinCommunity(com.communityId)}
                                className="inline-flex items-center gap-1 rounded-sm bg-[#006EB5] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#183B60] disabled:opacity-50 dark:bg-[#C9F56A] dark:text-[#080808]"
                              >
                                {busy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Check className="h-3 w-3" />
                                )}
                                <span>가입</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </section>
      ) : activePostId ? (
        /* Full Post Detail View */
        <section className="space-y-5">
          <button
            type="button"
            onClick={handleClosePost}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>게시글 목록으로 돌아가기</span>
          </button>

          {loadingPostDetail ? (
            <div className="flex items-center justify-center gap-2 py-14 text-xs text-[#64748B] dark:text-[#A7A7A7]">
              <Loader2 className="h-4 w-4 animate-spin text-[#006EB5] dark:text-[#C9F56A]" />
              <span>게시글을 불러오는 중...</span>
            </div>
          ) : postDetailNotFound ? (
            <div className="rounded-sm border border-[#DDE4EC] bg-white p-10 text-center space-y-3 dark:border-white/10 dark:bg-[#1A1A1A]">
              <p className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                게시글을 찾을 수 없거나 삭제되었습니다.
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                잘못된 링크이거나 작성자에 의해 삭제된 게시글입니다.
              </p>
              <button
                type="button"
                onClick={handleClosePost}
                className="rounded-sm bg-[#183B60] px-5 py-2 text-xs font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808]"
              >
                커뮤니티 피드로 이동
              </button>
            </div>
          ) : postDetailError || !postDetail ? (
            <CatalogErrorState
              message={postDetailError || '게시글을 불러오지 못했습니다.'}
              onRetry={() => setPostDetailReloadNonce((n) => n + 1)}
            />
          ) : (
            (() => {
              const { post, community } = postDetail;
              const recBook = post.recommendedBook ?? undefined;
              const isJoinedCommunity = Boolean(community.isJoinedByMe);

              return (
                <article className="border border-[#DDE4EC] bg-white p-6 sm:p-8 space-y-6 dark:border-white/10 dark:bg-[#1A1A1A]">
                  <div className="space-y-3 border-b border-[#DDE4EC] pb-5 dark:border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        <span className="rounded-sm bg-[#EAF2F8] px-2.5 py-0.5 font-semibold text-[#006EB5] dark:bg-[#C9F56A]/15 dark:text-[#C9F56A]">
                          {getCommunityTypeLabel(community.type, community.kdcCode)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSelectCommunity(community.communityId)}
                          className="font-semibold text-[#183B60] hover:text-[#006EB5] dark:text-[#F5F5F5] dark:hover:text-[#C9F56A]"
                        >
                          {community.name}
                        </button>
                        <span>·</span>
                        <span>작성자: {post.memberNickname}</span>
                        {post.isDemoVirtualUser && (
                          <span className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-1.5 py-0.5 text-[10px] text-[#64748B] dark:border-white/10 dark:bg-[#252525] dark:text-[#A7A7A7]">
                            시연 가상 이용자
                          </span>
                        )}
                        <span>·</span>
                        <span className="font-mono-num">
                          {formatDateTimeLabel(post.createdAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSharePost(post)}
                          className="inline-flex items-center gap-1 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-1 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          <span>공유</span>
                        </button>
                        {post.isOwner && !editingPost && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartEditPost(post)}
                              className="inline-flex items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 py-1 text-xs font-semibold text-[#183B60] hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>수정</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePost(true)}
                              className="inline-flex items-center gap-1 rounded-sm border border-[#C62828]/30 bg-white px-3 py-1 text-xs font-semibold text-[#C62828] hover:bg-[#C62828]/10 dark:border-red-400/30 dark:bg-[#252525] dark:text-red-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>삭제</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {confirmDeletePost && (
                      <div className="rounded-sm border border-[#C62828]/35 bg-[#C62828]/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-xs font-semibold text-[#C62828] dark:text-red-300">
                          게시글을 삭제하면 연결된 댓글과 공감이 모두 삭제됩니다. 삭제하시겠습니까?
                        </p>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={deletingPost}
                            onClick={() => setConfirmDeletePost(false)}
                            className="rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#64748B]"
                          >
                            취소
                          </button>
                          <button
                            type="button"
                            disabled={deletingPost}
                            onClick={() => void handleConfirmDeletePost()}
                            className="inline-flex items-center gap-1 rounded-sm bg-[#C62828] px-4 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                          >
                            {deletingPost && <Loader2 className="h-3 w-3 animate-spin" />}
                            <span>삭제 확인</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {!editingPost && (
                      <h2 className="text-xl sm:text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5] leading-snug">
                        {post.title}
                      </h2>
                    )}
                  </div>

                  {editingPost ? (
                    <form onSubmit={handleSubmitEditPost} className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#64748B] mb-1">
                          제목 (최대 150자)
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={150}
                          value={editPostTitle}
                          onChange={(e) => setEditPostTitle(e.target.value)}
                          className="w-full rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#334155] focus:border-[#006EB5] focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#64748B] mb-1">
                          내용
                        </label>
                        <textarea
                          rows={5}
                          required
                          maxLength={5000}
                          value={editPostContent}
                          onChange={(e) => setEditPostContent(e.target.value)}
                          className="w-full rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#334155] focus:border-[#006EB5] focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                        />
                      </div>

                      {/* Real DB book picker for editing */}
                      <div className="space-y-2 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-3.5 dark:border-white/10 dark:bg-[#222222]">
                        <p className="text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                          추천 도서 첨부 변경 (선택 · 소장 DB 검색)
                        </p>
                        {editSelectedBook ? (
                          <div className="flex items-center justify-between gap-3 rounded-sm border border-[#006EB5]/30 bg-white p-2.5 dark:bg-[#1B1B1B]">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-9 shrink-0">
                                <BookCover book={editSelectedBook} compact />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                                  {editSelectedBook.title}
                                </p>
                                <p className="truncate text-[11px] text-[#64748B] font-mono-num">
                                  {editSelectedBook.authorNames.join(', ')} · {editSelectedBook.isbn}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setEditSelectedBook(null)}
                              className="rounded-sm p-1 text-[#64748B] hover:text-[#C62828]"
                              aria-label="첨부 도서 해제"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <input
                              type="text"
                              value={editBookQuery}
                              onChange={(e) => setEditBookQuery(e.target.value)}
                              placeholder="도서명, 작가명 또는 ISBN13으로 소장 도서 검색"
                              className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3 py-2 text-xs text-[#334155] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#2A2A2A] dark:text-[#F5F5F5]"
                            />
                            {loadingEditBookSearch && (
                              <p className="text-[11px] text-[#64748B]">도서를 검색하는 중...</p>
                            )}
                            {editBookSearchError && (
                              <p className="text-[11px] font-medium text-[#C62828] dark:text-red-300">
                                {editBookSearchError}
                              </p>
                            )}
                            {editBookResults.length > 0 && (
                              <div className="max-h-44 overflow-y-auto divide-y divide-[#DDE4EC] rounded-sm border border-[#DDE4EC] bg-white dark:divide-white/10 dark:border-white/10 dark:bg-[#1A1A1A]">
                                {editBookResults.map((b) => (
                                  <button
                                    key={b.isbn}
                                    type="button"
                                    onClick={() => {
                                      setEditSelectedBook(b);
                                      setEditBookQuery('');
                                      setEditBookResults([]);
                                    }}
                                    className="flex w-full items-center gap-2.5 p-2 text-left hover:bg-[#EAF2F8] dark:hover:bg-[#252525]"
                                  >
                                    <div className="w-7 shrink-0">
                                      <BookCover book={b} compact />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                                        {b.title}
                                      </p>
                                      <p className="truncate text-[11px] text-[#64748B]">
                                        {b.authorNames.join(', ')} · {b.publisher}
                                      </p>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {editPostError && (
                        <p className="text-xs font-medium text-[#C62828] dark:text-red-300">
                          {editPostError}
                        </p>
                      )}

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={savingEditPost}
                          onClick={() => setEditingPost(false)}
                          className="rounded-sm border border-[#DDE4EC] bg-white px-4 py-2 text-xs font-semibold text-[#64748B]"
                        >
                          취소
                        </button>
                        <button
                          type="submit"
                          disabled={savingEditPost}
                          className="inline-flex items-center gap-1.5 rounded-sm bg-[#183B60] px-5 py-2 text-xs font-bold text-white hover:bg-[#006EB5] disabled:opacity-50 dark:bg-[#C9F56A] dark:text-[#080808]"
                        >
                          {savingEditPost && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          <span>수정 저장</span>
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <p className="text-sm sm:text-base leading-relaxed text-[#334155] dark:text-[#E5E5E5] whitespace-pre-line">
                        {post.content}
                      </p>

                      {recBook && (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({
                              name: 'book',
                              bookId: recBook.bookId,
                              isbn: recBook.isbn,
                            })
                          }
                          className="flex w-full max-w-md items-center gap-3.5 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-3.5 text-left transition-colors hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:hover:bg-[#303030]"
                        >
                          <div className="w-12 shrink-0">
                            <BookCover book={recBook} compact />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-[#006EB5] dark:text-[#C9F56A]">
                              함께 추천한 도서
                            </p>
                            <p className="truncate text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                              {recBook.title}
                            </p>
                            <p className="truncate text-xs text-[#64748B] dark:text-[#A7A7A7]">
                              {recBook.authorNames.join(', ')} · {recBook.publisher}
                            </p>
                          </div>
                        </button>
                      )}
                    </>
                  )}

                  <div className="flex flex-wrap items-center gap-4 border-t border-[#DDE4EC] pt-4 dark:border-white/10">
                    <button
                      type="button"
                      disabled={likeBusyPostId === post.postId}
                      onClick={() => void handleToggleLike(post)}
                      className={`inline-flex items-center gap-1.5 rounded-sm px-4 py-1.5 text-xs font-bold transition-colors disabled:opacity-60 ${
                        post.isLikedByMe
                          ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                          : 'border border-[#DDE4EC] bg-[#F5F7FA] text-[#334155] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
                      }`}
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          post.isLikedByMe ? 'fill-white dark:fill-[#080808]' : ''
                        }`}
                      />
                      <span className="font-mono-num">
                        공감 {post.likeCount.toLocaleString()}
                      </span>
                    </button>
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#64748B] dark:text-[#A7A7A7] font-mono-num">
                      <MessageCircle className="h-4 w-4" />
                      <span>댓글 {post.commentCount.toLocaleString()}</span>
                    </span>
                  </div>

                  {/* Comment Thread */}
                  <div className="space-y-3 border-t border-[#DDE4EC] pt-5 dark:border-white/10">
                    <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      독자 댓글 ({commentsResult.total.toLocaleString()})
                    </h3>

                    {loadingComments ? (
                      <div className="flex items-center gap-2 py-4 text-xs text-[#64748B]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#006EB5]" />
                        <span>댓글을 불러오는 중...</span>
                      </div>
                    ) : commentsError ? (
                      <CatalogErrorState
                        message={commentsError}
                        onRetry={() => setCommentsReloadNonce((n) => n + 1)}
                      />
                    ) : commentsResult.items.length === 0 ? (
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] py-2">
                        첫 번째 댓글을 남겨 이야기를 이어가 보세요.
                      </p>
                    ) : (
                      <div className="border border-[#DDE4EC] bg-[#F5F7FA]/50 divide-y divide-[#DDE4EC] dark:border-white/10 dark:bg-[#222222] dark:divide-white/5">
                        {commentsResult.items.map((c) => {
                          const isEditingThis = editingCommentId === c.commentId;
                          const isConfirmingDelete = confirmDeleteCommentId === c.commentId;

                          return (
                            <div
                              key={c.commentId}
                              className="px-4 py-3 text-xs space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[#64748B] dark:text-[#A7A7A7]">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-[#183B60] dark:text-[#F5F5F5]">
                                    {c.memberNickname}
                                  </span>
                                  {c.isDemoVirtualUser && (
                                    <span className="rounded-sm border border-[#DDE4EC] bg-white px-1.5 py-0.5 text-[10px] text-[#64748B] dark:border-white/10 dark:bg-[#2A2A2A]">
                                      시연 가상 이용자
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono-num">
                                    {formatDateTimeLabel(c.createdAt)}
                                  </span>
                                  {c.isOwner && !isEditingThis && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingCommentId(c.commentId);
                                          setEditCommentContent(c.content);
                                        }}
                                        className="font-semibold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
                                      >
                                        수정
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteCommentId(c.commentId)}
                                        className="font-semibold text-[#C62828] hover:underline dark:text-red-300"
                                      >
                                        삭제
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>

                              {isEditingThis ? (
                                <div className="space-y-2">
                                  <textarea
                                    rows={2}
                                    maxLength={2000}
                                    value={editCommentContent}
                                    onChange={(e) => setEditCommentContent(e.target.value)}
                                    className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3 py-2 text-xs text-[#334155] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#2A2A2A] dark:text-[#F5F5F5]"
                                  />
                                  <div className="flex justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setEditingCommentId(null)}
                                      className="rounded-sm border border-[#DDE4EC] bg-white px-3 py-1 text-[11px] font-semibold text-[#64748B]"
                                    >
                                      취소
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingCommentId === c.commentId}
                                      onClick={() => void handleSaveCommentEdit(c.commentId)}
                                      className="rounded-sm bg-[#006EB5] px-3.5 py-1 text-[11px] font-bold text-white disabled:opacity-50"
                                    >
                                      저장
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <p className="text-[#334155] dark:text-[#D4D4D4] leading-relaxed whitespace-pre-line">
                                  {c.content}
                                </p>
                              )}

                              {isConfirmingDelete && (
                                <div className="flex items-center justify-between gap-2 rounded-sm border border-[#C62828]/30 bg-white px-3 py-2 dark:bg-[#1B1B1B]">
                                  <span className="text-[11px] font-semibold text-[#C62828] dark:text-red-300">
                                    이 댓글을 삭제하시겠습니까?
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteCommentId(null)}
                                      className="rounded-sm border border-[#DDE4EC] px-2.5 py-1 text-[11px] text-[#64748B]"
                                    >
                                      취소
                                    </button>
                                    <button
                                      type="button"
                                      disabled={deletingCommentId === c.commentId}
                                      onClick={() => void handleConfirmDeleteComment(c.commentId)}
                                      className="rounded-sm bg-[#C62828] px-3 py-1 text-[11px] font-bold text-white disabled:opacity-50"
                                    >
                                      삭제
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {commentsResult.totalPages > 1 && (
                      <div className="flex items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={commentPage <= 1}
                          onClick={() => setCommentPage((p) => Math.max(1, p - 1))}
                          className="inline-flex h-7 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-2.5 text-[11px] font-semibold text-[#183B60] disabled:opacity-40"
                        >
                          이전
                        </button>
                        <span className="font-mono-num text-[11px] text-[#64748B]">
                          {commentPage} / {commentsResult.totalPages}
                        </span>
                        <button
                          type="button"
                          disabled={commentPage >= commentsResult.totalPages}
                          onClick={() =>
                            setCommentPage((p) => Math.min(commentsResult.totalPages, p + 1))
                          }
                          className="inline-flex h-7 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-2.5 text-[11px] font-semibold text-[#183B60] disabled:opacity-40"
                        >
                          다음
                        </button>
                      </div>
                    )}

                    {/* Comment Composer */}
                    {currentUser && !isJoinedCommunity ? (
                      <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-3.5 flex flex-wrap items-center justify-between gap-3 dark:border-white/10 dark:bg-[#222222]">
                        <p className="text-xs text-[#183B60] dark:text-[#E5E5E5]">
                          이 커뮤니티에 가입한 회원만 댓글을 작성할 수 있습니다.
                        </p>
                        <button
                          type="button"
                          disabled={joinBusyId === community.communityId}
                          onClick={() => void handleJoinCommunity(community.communityId)}
                          className="inline-flex items-center gap-1 rounded-sm bg-[#183B60] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#006EB5] disabled:opacity-50"
                        >
                          {joinBusyId === community.communityId && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          <span>커뮤니티 가입하고 댓글 쓰기</span>
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleSubmitComment} className="space-y-2 pt-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={2000}
                            value={commentDraft}
                            onChange={(e) => setCommentDraft(e.target.value)}
                            placeholder={
                              currentUser
                                ? '댓글을 입력하세요...'
                                : '로그인 후 댓글을 작성할 수 있습니다.'
                            }
                            className="flex-1 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-xs text-[#334155] placeholder-[#64748B] focus:border-[#006EB5] focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                          />
                          <button
                            type="submit"
                            disabled={submittingComment}
                            className="inline-flex items-center gap-1 rounded-sm bg-[#183B60] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#006EB5] disabled:opacity-50 dark:bg-[#C9F56A] dark:text-[#080808]"
                          >
                            {submittingComment ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            <span>등록</span>
                          </button>
                        </div>
                        {commentFormError && (
                          <p className="text-xs font-medium text-[#C62828] dark:text-red-300">
                            {commentFormError}
                          </p>
                        )}
                      </form>
                    )}
                  </div>
                </article>
              );
            })()
          )}
        </section>
      ) : (
        /* Split Directory Sidebar + Integrated Feed */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Community Selector (Clean hairline list, zero nested rounded cards) */}
          <aside className="lg:col-span-4 border border-[#DDE4EC] bg-white dark:border-white/10 dark:bg-[#1A1A1A]">
            <button
              type="button"
              onClick={() => handleSelectCommunity('all')}
              className={`flex w-full items-center justify-between border-b border-[#DDE4EC] px-3.5 py-3 text-left text-xs font-bold transition-colors dark:border-white/10 ${
                selectedCommunityId === 'all'
                  ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                  : 'bg-white text-[#183B60] hover:bg-[#F5F7FA] dark:bg-[#1A1A1A] dark:text-[#F5F5F5] dark:hover:bg-[#222222]'
              }`}
            >
              <span>전체 커뮤니티 모아보기</span>
              <span className="font-mono-num">{sidebarTotal || sidebarCommunities.length}개</span>
            </button>

            <div className="border-b border-[#DDE4EC] bg-[#F5F7FA] p-2.5 dark:border-white/10 dark:bg-[#161616]">
              <div className="flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-white px-2.5 py-1.5 focus-within:border-[#006EB5] dark:border-white/10 dark:bg-[#222222]">
                <Search className="h-3.5 w-3.5 text-[#64748B]" />
                <input
                  type="text"
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                  placeholder="모임 빠른 찾기"
                  className="w-full bg-transparent text-xs text-[#334155] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5]"
                />
              </div>
            </div>

            {loadingSidebar && sidebarCommunities.length === 0 ? (
              <div className="flex items-center justify-center py-8 text-xs text-[#64748B]">
                <Loader2 className="h-4 w-4 animate-spin text-[#006EB5]" />
              </div>
            ) : sidebarError && sidebarCommunities.length === 0 ? (
              <div className="p-3">
                <CatalogErrorState
                  message={sidebarError}
                  onRetry={() => setSidebarReloadNonce((n) => n + 1)}
                />
              </div>
            ) : (
              <div className="max-h-[540px] overflow-y-auto library-scroll divide-y divide-[#DDE4EC] dark:divide-white/5">
                {filteredSidebarCommunities.map((com) => {
                  const active = selectedCommunityId === com.communityId;
                  return (
                    <button
                      key={com.communityId}
                      type="button"
                      onClick={() => handleSelectCommunity(com.communityId)}
                      className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors ${
                        active
                          ? 'bg-[#EAF2F8] dark:bg-[#252525]'
                          : 'bg-white hover:bg-[#F5F7FA] dark:bg-[#1A1A1A] dark:hover:bg-[#222222]'
                      }`}
                    >
                      <div className="h-10 w-10 shrink-0">
                        <CommunityCover community={com} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <p
                            className={`truncate text-xs font-bold ${
                              active
                                ? 'text-[#006EB5] dark:text-[#C9F56A]'
                                : 'text-[#183B60] dark:text-[#F5F5F5]'
                            }`}
                          >
                            {com.name}
                          </p>
                          {com.isJoinedByMe && (
                            <span className="text-[10px] font-bold text-[#287A50] dark:text-[#C9F56A] shrink-0">
                              가입
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7] font-mono-num">
                          참여 {com.memberCount.toLocaleString()}명 · 글 {com.postCount.toLocaleString()}건
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Right Feed Column */}
          <div className="lg:col-span-8 space-y-5">
            {/* Active Community Header or Integrated Feed Header */}
            <div className="border-b border-[#DDE4EC] pb-4 space-y-4 dark:border-white/10">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
                    {activeCommunitySummary
                      ? getCommunityTypeLabel(
                          activeCommunitySummary.type,
                          activeCommunitySummary.kdcCode
                        )
                      : viewTab === 'joined'
                        ? '가입한 커뮤니티 피드'
                        : '통합 독서 커뮤니티 피드'}
                  </p>
                  <h2 className="text-xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                    {activeCommunitySummary
                      ? activeCommunitySummary.name
                      : '모든 독서 커뮤니티 이야기를 한눈에'}
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                    {activeCommunitySummary
                      ? activeCommunitySummary.description
                      : '작가별·KDC 분야별 독서 커뮤니티의 서평, 감상, 추천 도서 이야기를 탐색하세요.'}
                  </p>
                  {activeCommunitySummary && (
                    <p className="pt-1 font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                      참여자 {activeCommunitySummary.memberCount.toLocaleString()}명 · 게시글{' '}
                      {activeCommunitySummary.postCount.toLocaleString()}건
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeCommunitySummary && (
                    activeCommunitySummary.isJoinedByMe ? (
                      <button
                        type="button"
                        disabled={joinBusyId === activeCommunitySummary.communityId}
                        onClick={() => setConfirmLeaveId(activeCommunitySummary.communityId)}
                        className="rounded-sm border border-[#287A50]/40 bg-[#287A50]/10 px-4 py-2 text-xs font-bold text-[#287A50] hover:bg-[#287A50]/20 disabled:opacity-50 dark:border-white/25 dark:bg-[#252525] dark:text-[#F5F5F5] whitespace-nowrap"
                      >
                        가입 중 (탈퇴)
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={joinBusyId === activeCommunitySummary.communityId}
                        onClick={() => void handleJoinCommunity(activeCommunitySummary.communityId)}
                        className="inline-flex items-center gap-1 rounded-sm bg-[#006EB5] px-4 py-2 text-xs font-bold text-white hover:bg-[#183B60] disabled:opacity-50 dark:bg-[#C9F56A] dark:text-[#080808] whitespace-nowrap"
                      >
                        {joinBusyId === activeCommunitySummary.communityId && (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        )}
                        <span>커뮤니티 가입</span>
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    onClick={handleOpenPostComposer}
                    className="inline-flex items-center gap-1.5 rounded-sm bg-[#183B60] px-4 py-2 text-xs font-bold text-white hover:bg-[#006EB5] dark:bg-[#F5F5F5] dark:text-[#080808] dark:hover:bg-white whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>글쓰기</span>
                  </button>
                </div>
              </div>

              {/* Leave Community Confirmation */}
              {activeCommunitySummary &&
                confirmLeaveId === activeCommunitySummary.communityId && (
                  <div className="rounded-sm border border-[#C62828]/30 bg-[#C62828]/5 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs font-semibold text-[#C62828] dark:text-red-300">
                      ‘{activeCommunitySummary.name}’에서 탈퇴하시겠습니까? 기존 작성한 글과 댓글은 그대로 유지됩니다.
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmLeaveId(null)}
                        className="rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#64748B]"
                      >
                        취소
                      </button>
                      <button
                        type="button"
                        disabled={joinBusyId === activeCommunitySummary.communityId}
                        onClick={() =>
                          void handleConfirmLeaveCommunity(activeCommunitySummary.communityId)
                        }
                        className="rounded-sm bg-[#C62828] px-4 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                      >
                        탈퇴 확인
                      </button>
                    </div>
                  </div>
                )}

              {/* Author Authority link or KDC Popular Books inside Community Detail */}
              {loadingCommunityDetail && selectedCommunityId !== 'all' && (
                <div className="flex items-center gap-2 text-xs text-[#64748B]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#006EB5]" />
                  <span>연계 작가·도서 정보를 불러오는 중...</span>
                </div>
              )}

              {communityDetailError && selectedCommunityId !== 'all' && (
                <CatalogErrorState
                  message={communityDetailError}
                  onRetry={() => setCommunityDetailReloadNonce((n) => n + 1)}
                />
              )}

              {communityDetail?.author && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-3.5 dark:border-white/10 dark:bg-[#222222]">
                  <div className="flex items-center gap-3 min-w-0">
                    <Users className="h-4 w-4 text-[#006EB5] shrink-0 dark:text-[#C9F56A]" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                        연계 작가: {communityDetail.author.name}
                        {communityDetail.author.identityStatus === 'verified'
                          ? ' · 동일 인물 검증 대표 전거'
                          : ''}
                      </p>
                      <p className="text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                        등록 도서 {(communityDetail.author.bookCount ?? 0).toLocaleString()}종 · 누적 대출{' '}
                        {(communityDetail.author.totalLoans ?? 0).toLocaleString()}회
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        name: 'author',
                        authorId: communityDetail.author!.authorId,
                      })
                    }
                    className="rounded-sm bg-white border border-[#DDE4EC] px-3.5 py-1.5 text-xs font-bold text-[#006EB5] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#2A2A2A] dark:text-[#C9F56A]"
                  >
                    작가 상세 보기 →
                  </button>
                </div>
              )}

              {communityDetail && communityDetail.popularKdcBooks.length > 0 && (
                <div className="space-y-2 border-t border-[#DDE4EC] pt-3 dark:border-white/10">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      <BookOpen className="h-3.5 w-3.5 text-[#006EB5] dark:text-[#C9F56A]" />
                      <span>이 분야 인기 소장 도서</span>
                    </span>
                    {communityDetail.community.kdcCode && (
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({
                            name: 'explore',
                            tab: 'kdc',
                            kdc: communityDetail.community.kdcCode,
                          })
                        }
                        className="text-[11px] font-semibold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
                      >
                        KDC {communityDetail.community.kdcCode} 도서 더보기 →
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                    {communityDetail.popularKdcBooks.slice(0, 6).map((b) => (
                      <button
                        key={b.isbn}
                        type="button"
                        onClick={() =>
                          onNavigate({ name: 'book', bookId: b.bookId, isbn: b.isbn })
                        }
                        className="flex items-center gap-2.5 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-2 text-left hover:bg-[#EAF2F8] dark:border-white/5 dark:bg-[#222222]"
                      >
                        <div className="w-8 shrink-0">
                          <BookCover book={b} compact />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                            {b.title}
                          </p>
                          <p className="truncate text-[10px] text-[#64748B] font-mono-num">
                            {b.authorNames.join(', ')} · 대출 {b.loanCount.toLocaleString()}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Post Write Form */}
            {showPostForm && (
              <form
                onSubmit={handleSubmitCreatePost}
                className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-5 space-y-3.5 dark:border-white/10 dark:bg-[#1D1D1D]"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                    새 게시글 작성
                  </h3>
                  <span className="text-[11px] text-[#64748B]">
                    가입된 커뮤니티에만 글을 작성할 수 있습니다
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-[#64748B]">
                    작성 대상 커뮤니티
                  </label>
                  <select
                    value={writeCommunityId}
                    onChange={(e) => setWriteCommunityId(e.target.value)}
                    className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3 py-2 text-xs text-[#334155] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    {sidebarCommunities.map((c) => (
                      <option key={c.communityId} value={c.communityId}>
                        {c.name} {c.isJoinedByMe ? '(가입됨)' : '(미가입)'}
                      </option>
                    ))}
                  </select>
                </div>

                {writeCommunityObj && !writeCommunityObj.isJoinedByMe && (
                  <div className="rounded-sm border border-[#006EB5]/30 bg-white p-3 flex flex-wrap items-center justify-between gap-2 dark:bg-[#222222]">
                    <span className="text-xs font-medium text-[#183B60] dark:text-[#F5F5F5]">
                      ‘{writeCommunityObj.name}’에 먼저 가입해야 글을 등록할 수 있습니다.
                    </span>
                    <button
                      type="button"
                      disabled={joinBusyId === writeCommunityObj.communityId}
                      onClick={() => void handleJoinCommunity(writeCommunityObj.communityId)}
                      className="rounded-sm bg-[#006EB5] px-3.5 py-1 text-xs font-bold text-white hover:bg-[#183B60] disabled:opacity-50"
                    >
                      이 커뮤니티 바로 가입하기
                    </button>
                  </div>
                )}

                <div>
                  <input
                    type="text"
                    required
                    maxLength={150}
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    placeholder="제목을 입력하세요 (최대 150자)"
                    className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2.5 text-sm text-[#334155] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  />
                </div>

                <div>
                  <textarea
                    rows={4}
                    required
                    maxLength={5000}
                    value={postContent}
                    onChange={(e) => setPostContent(e.target.value)}
                    placeholder="서평, 감상, 독서모임 후기 또는 추천 책 이야기를 자유롭게 남겨주세요."
                    className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2.5 text-sm text-[#334155] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                  />
                </div>

                {/* Real DB Book Picker */}
                <div className="space-y-2 rounded-sm border border-[#DDE4EC] bg-white p-3.5 dark:border-white/10 dark:bg-[#222222]">
                  <p className="text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                    함께 추천할 도서 첨부 (선택 · 최대 1권)
                  </p>
                  {selectedBook ? (
                    <div className="flex items-center justify-between gap-3 rounded-sm border border-[#006EB5]/30 bg-[#F5F7FA] p-2.5 dark:bg-[#1A1A1A]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 shrink-0">
                          <BookCover book={selectedBook} compact />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                            {selectedBook.title}
                          </p>
                          <p className="truncate text-[11px] text-[#64748B] font-mono-num">
                            {selectedBook.authorNames.join(', ')} · {selectedBook.isbn}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedBook(null)}
                        className="rounded-sm p-1 text-[#64748B] hover:text-[#C62828]"
                        aria-label="선택 도서 제거"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <input
                        type="text"
                        value={bookSearchQuery}
                        onChange={(e) => setBookSearchQuery(e.target.value)}
                        placeholder="도서명, 작가명 또는 ISBN13으로 소장 도서 검색"
                        className="w-full rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-xs text-[#334155] focus:border-[#006EB5] focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#2A2A2A] dark:text-[#F5F5F5]"
                      />
                      {loadingBookSearch && (
                        <p className="text-[11px] text-[#64748B]">소장 도서 검색 중...</p>
                      )}
                      {bookSearchError && (
                        <p className="text-[11px] font-medium text-[#C62828] dark:text-red-300">
                          {bookSearchError}
                        </p>
                      )}
                      {bookSearchResults.length > 0 && (
                        <div className="max-h-44 overflow-y-auto divide-y divide-[#DDE4EC] rounded-sm border border-[#DDE4EC] bg-white dark:divide-white/10 dark:border-white/10 dark:bg-[#1A1A1A]">
                          {bookSearchResults.map((b) => (
                            <button
                              key={b.isbn}
                              type="button"
                              onClick={() => {
                                setSelectedBook(b);
                                setBookSearchQuery('');
                                setBookSearchResults([]);
                              }}
                              className="flex w-full items-center gap-2.5 p-2 text-left hover:bg-[#EAF2F8] dark:hover:bg-[#252525]"
                            >
                              <div className="w-7 shrink-0">
                                <BookCover book={b} compact />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                                  {b.title}
                                </p>
                                <p className="truncate text-[11px] text-[#64748B]">
                                  {b.authorNames.join(', ')} · {b.publisher}
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {postFormError && (
                  <p className="text-xs font-medium text-[#C62828] dark:text-red-300">
                    {postFormError}
                  </p>
                )}

                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    disabled={submittingPost}
                    onClick={() => setShowPostForm(false)}
                    className="rounded-sm border border-[#DDE4EC] bg-white px-4 py-2 text-xs font-semibold text-[#64748B] hover:text-[#183B60]"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={submittingPost}
                    className="inline-flex items-center gap-1.5 rounded-sm bg-[#183B60] px-5 py-2 text-xs font-bold text-white hover:bg-[#006EB5] disabled:opacity-50 dark:bg-[#C9F56A] dark:text-[#080808]"
                  >
                    {submittingPost && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>게시하기</span>
                  </button>
                </div>
              </form>
            )}

            {/* Search & Sort Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2 focus-within:border-[#006EB5] dark:border-white/10 dark:bg-[#202020]">
                <Search className="h-3.5 w-3.5 text-[#64748B] dark:text-[#A7A7A7]" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="게시글 제목, 내용, 작성자 검색"
                  className="w-full bg-transparent text-xs text-[#334155] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput('')}
                    className="text-[#64748B] hover:text-[#183B60]"
                    aria-label="검색어 지우기"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="flex items-center border border-[#DDE4EC] bg-white divide-x divide-[#DDE4EC] shrink-0 dark:border-white/10 dark:bg-[#222222] dark:divide-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setSortBy('latest');
                    setFeedPage(1);
                  }}
                  className={`px-3.5 py-2 text-xs font-semibold transition-colors ${
                    sortBy === 'latest'
                      ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                      : 'text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#183B60] dark:text-[#A7A7A7]'
                  }`}
                >
                  최신순
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSortBy('popular');
                    setFeedPage(1);
                  }}
                  className={`px-3.5 py-2 text-xs font-semibold transition-colors ${
                    sortBy === 'popular'
                      ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                      : 'text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#183B60] dark:text-[#A7A7A7]'
                  }`}
                >
                  공감순
                </button>
              </div>
            </div>

            {/* Posts List (Hairline-divided rows) */}
            {viewTab === 'joined' && !currentUser ? (
              <div className="border border-[#DDE4EC] bg-white p-10 text-center space-y-3 dark:border-white/10 dark:bg-[#1A1A1A]">
                <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  로그인 후 가입한 커뮤니티의 게시글을 확인할 수 있습니다.
                </p>
                <button
                  type="button"
                  onClick={onRequireLogin}
                  className="rounded-sm bg-[#183B60] px-5 py-2 text-xs font-bold text-white hover:bg-[#006EB5]"
                >
                  로그인하기
                </button>
              </div>
            ) : loadingPosts ? (
              <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                <Loader2 className="h-4 w-4 animate-spin text-[#006EB5] dark:text-[#C9F56A]" />
                <span>게시글을 불러오는 중...</span>
              </div>
            ) : postsError ? (
              <CatalogErrorState
                message={postsError}
                onRetry={() => setPostsReloadNonce((n) => n + 1)}
              />
            ) : postsResult.items.length === 0 ? (
              <div className="border border-[#DDE4EC] bg-white p-10 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
                {viewTab === 'joined'
                  ? '가입한 커뮤니티가 없거나 아직 등록된 게시글이 없습니다.'
                  : '조건에 해당하는 게시글이 없습니다.'}
              </div>
            ) : (
              <div className="border border-[#DDE4EC] bg-white divide-y divide-[#DDE4EC] dark:border-white/10 dark:bg-[#1A1A1A] dark:divide-white/5">
                {postsResult.items.map((post) => {
                  const recBook = post.recommendedBook ?? undefined;

                  return (
                    <article
                      key={post.postId}
                      className="p-5 transition-colors hover:bg-[#F5F7FA]/70 dark:hover:bg-[#222222]"
                    >
                      <div
                        onClick={() => handleOpenPost(post.postId, post.communityId)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenPost(post.postId, post.communityId);
                          }
                        }}
                        className="cursor-pointer space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-sm bg-[#EAF2F8] px-2 py-0.5 font-semibold text-[#006EB5] dark:bg-[#C9F56A]/15 dark:text-[#C9F56A]">
                              {post.communityName}
                            </span>
                            <span className="font-medium text-[#334155] dark:text-[#D4D4D4]">
                              {post.memberNickname}
                            </span>
                            {post.isDemoVirtualUser && (
                              <span className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-1.5 py-0.5 text-[10px] dark:border-white/10 dark:bg-[#252525]">
                                시연 가상 이용자
                              </span>
                            )}
                          </div>
                          <span className="font-mono-num">
                            {formatDateTimeLabel(post.createdAt)}
                          </span>
                        </div>

                        <h3 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                          {post.title}
                        </h3>
                        <p className="text-xs sm:text-sm leading-relaxed text-[#334155]/90 dark:text-[#CFCFCF] line-clamp-3">
                          {post.content}
                        </p>
                      </div>

                      {recBook && (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({
                              name: 'book',
                              bookId: recBook.bookId,
                              isbn: recBook.isbn,
                            })
                          }
                          className="mt-3 flex w-full items-center gap-3 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-2.5 text-left hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:hover:bg-[#2E2E2E]"
                        >
                          <div className="w-9 shrink-0">
                            <BookCover book={recBook} compact />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                              {recBook.title}
                            </p>
                            <p className="truncate text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                              {recBook.authorNames.join(', ')}
                            </p>
                          </div>
                        </button>
                      )}

                      <div className="mt-3 flex items-center justify-between pt-2.5 text-xs">
                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            disabled={likeBusyPostId === post.postId}
                            onClick={() => void handleToggleLike(post)}
                            className={`inline-flex items-center gap-1 font-semibold ${
                              post.isLikedByMe
                                ? 'text-[#C62828] dark:text-[#C9F56A]'
                                : 'text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
                            }`}
                          >
                            <Heart
                              className={`h-3.5 w-3.5 ${
                                post.isLikedByMe ? 'fill-[#C62828] dark:fill-[#C9F56A]' : ''
                              }`}
                            />
                            <span className="font-mono-num">
                              {post.likeCount.toLocaleString()}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenPost(post.postId, post.communityId)}
                            className="inline-flex items-center gap-1 text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span className="font-mono-num">
                              댓글 {post.commentCount.toLocaleString()}
                            </span>
                          </button>
                        </div>

                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => void handleSharePost(post)}
                            className="text-[11px] font-medium text-[#64748B] hover:text-[#006EB5]"
                          >
                            링크 복사
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenPost(post.postId, post.communityId)}
                            className="text-[11px] font-semibold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
                          >
                            전체 글·댓글 보기 →
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Pagination */}
            {postsResult.totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={feedPage <= 1}
                  onClick={() => setFeedPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#F5F7FA] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>이전</span>
                </button>
                <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                  {feedPage} / {postsResult.totalPages} (총 {postsResult.total.toLocaleString()}건)
                </span>
                <button
                  type="button"
                  disabled={feedPage >= postsResult.totalPages}
                  onClick={() =>
                    setFeedPage((p) => Math.min(postsResult.totalPages, p + 1))
                  }
                  className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#F5F7FA] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                >
                  <span>다음</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Virtual User & Moderation Policy Notice */}
            <div className="space-y-1.5 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-3 text-[11px] text-[#334155] dark:border-white/10 dark:bg-[#181818] dark:text-[#A7A7A7]">
              <div className="flex items-start gap-2">
                <Info className="h-3.5 w-3.5 shrink-0 text-[#006EB5] dark:text-[#C9F56A] mt-0.5" />
                <span>
                  독서 커뮤니티의 모임·게시글·댓글·공감·가입 내역은 실제 중앙도서관 데이터베이스와 실시간 연동되며, 기존 가상 이용자가 작성한 게시글·댓글은 시연용 예시 데이터입니다.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#006EB5] dark:text-[#C9F56A] mt-0.5" />
                <span>
                  건전한 도서관 커뮤니티 운영을 위해 게시글·댓글 신고, 이용자 차단 및 관리자 검수 기능은 향후 운영 정책에 따라 순차적으로 제공될 예정입니다.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
