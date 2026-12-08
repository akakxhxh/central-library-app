import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Heart,
  Info,
  MessageCircle,
  Plus,
  Search,
  Send,
} from 'lucide-react';
import {
  AppRoute,
  Author,
  Book,
  Community,
  CommunityPost,
  MemberProfile,
  PostComment,
} from '../types/library';
import { CommunityCard } from '../components/cards/CommunityCard';
import { BookCover } from '../components/media/BookCover';
import { CommunityCover } from '../components/media/CommunityCover';

interface CommunitiesPageProps {
  initialTab?: 'feed' | 'popular' | 'latest' | 'joined' | 'directory';
  initialCommunityId?: number;
  initialBoardFilter?: string;
  initialPostId?: number;
  currentUser: MemberProfile | null;
  communities: Community[];
  posts: CommunityPost[];
  comments: PostComment[];
  authors: Author[];
  books: Book[];
  onNavigate: (route: AppRoute) => void;
  onToggleJoinCommunity: (communityId: number) => void;
  onCreatePost: (payload: {
    communityId: number;
    boardTag: CommunityPost['boardTag'];
    title: string;
    content: string;
    recommendedBookId?: number;
  }) => void;
  onToggleLikePost: (postId: number) => void;
  onAddComment: (postId: number, content: string) => void;
  onRequireLogin: () => void;
}

const BOARD_TAGS: ('전체' | CommunityPost['boardTag'])[] = [
  '전체',
  '자유이야기',
  '독후감·서평',
  '책추천나눔',
  '독서토론',
  '모임후기',
  '프로그램후기',
  '질문답변',
];

export const CommunitiesPage: React.FC<CommunitiesPageProps> = ({
  initialTab = 'feed',
  initialCommunityId,
  initialBoardFilter,
  initialPostId,
  currentUser,
  communities,
  posts,
  comments,
  authors,
  books,
  onNavigate,
  onToggleJoinCommunity,
  onCreatePost,
  onToggleLikePost,
  onAddComment,
  onRequireLogin,
}) => {
  const [viewTab, setViewTab] = useState<'feed' | 'popular' | 'latest' | 'joined' | 'directory'>(
    initialTab
  );
  const [selectedCommunityId, setSelectedCommunityId] = useState<number | 'all'>(
    initialCommunityId ?? 'all'
  );
  const [boardFilter, setBoardFilter] = useState<string>(initialBoardFilter ?? '전체');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'latest' | 'popular'>(
    initialTab === 'popular' ? 'popular' : 'latest'
  );
  const [page, setPage] = useState(1);
  const [activePostId, setActivePostId] = useState<number | null>(initialPostId ?? null);

  const [showPostForm, setShowPostForm] = useState(false);
  const [writeCommunityId, setWriteCommunityId] = useState<number>(
    initialCommunityId ?? communities[0]?.communityId ?? 1
  );
  const [writeBoardTag, setWriteBoardTag] =
    useState<CommunityPost['boardTag']>('독후감·서평');
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [recommendedBookId, setRecommendedBookId] = useState<string>('');
  const [commentDraft, setCommentDraft] = useState('');

  useEffect(() => {
    setViewTab(initialTab);
    if (initialTab === 'popular') setSortBy('popular');
    else if (initialTab === 'latest') setSortBy('latest');
  }, [initialTab]);

  useEffect(() => {
    setSelectedCommunityId(initialCommunityId ?? 'all');
    if (initialCommunityId) setWriteCommunityId(initialCommunityId);
    setPage(1);
  }, [initialCommunityId]);

  useEffect(() => {
    setBoardFilter(initialBoardFilter ?? '전체');
    setPage(1);
  }, [initialBoardFilter]);

  useEffect(() => {
    setActivePostId(initialPostId ?? null);
  }, [initialPostId]);

  const activeCommunity =
    selectedCommunityId !== 'all'
      ? communities.find((c) => c.communityId === selectedCommunityId)
      : undefined;

  const isJoinedActive = activeCommunity
    ? currentUser?.joinedCommunityIds.includes(activeCommunity.communityId)
    : false;

  const filteredPosts = posts
    .filter((p) => {
      if (selectedCommunityId !== 'all' && p.communityId !== selectedCommunityId) {
        return false;
      }
      if (viewTab === 'joined') {
        if (!currentUser || !currentUser.joinedCommunityIds.includes(p.communityId)) {
          return false;
        }
      }
      if (boardFilter !== '전체' && p.boardTag !== boardFilter) {
        return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.content.toLowerCase().includes(q) ||
          p.memberNickname.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'popular') return b.likeCount - a.likeCount;
      return b.createdAt.localeCompare(a.createdAt) || b.postId - a.postId;
    });

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / pageSize));
  const pagedPosts = filteredPosts.slice((page - 1) * pageSize, page * pageSize);

  const selectedPost = activePostId
    ? posts.find((p) => p.postId === activePostId)
    : undefined;

  const handleSubmitPost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireLogin();
      return;
    }
    if (!postTitle.trim() || !postContent.trim()) return;
    onCreatePost({
      communityId: writeCommunityId,
      boardTag: writeBoardTag,
      title: postTitle.trim(),
      content: postContent.trim(),
      recommendedBookId: recommendedBookId ? Number(recommendedBookId) : undefined,
    });
    setPostTitle('');
    setPostContent('');
    setRecommendedBookId('');
    setShowPostForm(false);
  };

  return (
    <div className="space-y-7 pb-12">
      {/* Header & Top Navigation Tabs */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#006EB5] dark:text-[#C9F56A]">
            CENTRAL LIBRARY COMMUNITY
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
            독서 커뮤니티
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
            전체 {communities.length}개 모임 · 게시글 {posts.length}건 · 댓글 {comments.length}건 (실시간 집계)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'feed', label: '전체 커뮤니티 피드' },
              { id: 'popular', label: '인기 게시글' },
              { id: 'latest', label: '최신 게시글' },
              { id: 'joined', label: '내가 가입한 커뮤니티' },
              { id: 'directory', label: '커뮤니티 목록' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setViewTab(tab.id);
                setActivePostId(null);
                setPage(1);
                if (tab.id === 'popular') setSortBy('popular');
                if (tab.id === 'latest') setSortBy('latest');
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                viewTab === tab.id
                  ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                  : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Directory Grid View */}
      {viewTab === 'directory' ? (
        <section className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {communities.map((com) => (
              <CommunityCard
                key={com.communityId}
                community={com}
                authors={authors}
                postCount={
                  posts.filter((p) => p.communityId === com.communityId).length
                }
                isJoined={currentUser?.joinedCommunityIds.includes(
                  com.communityId
                )}
                onSelect={(id) => {
                  setSelectedCommunityId(id);
                  setViewTab('feed');
                  setPage(1);
                }}
              />
            ))}
          </div>
        </section>
      ) : selectedPost ? (
        /* Full Post Detail View */
        <section className="space-y-5">
          <button
            type="button"
            onClick={() => setActivePostId(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>게시글 목록으로 돌아가기</span>
          </button>

          {(() => {
            const com = communities.find(
              (c) => c.communityId === selectedPost.communityId
            );
            const recBook = selectedPost.recommendedBookId
              ? books.find((b) => b.bookId === selectedPost.recommendedBookId)
              : undefined;
            const postComments = comments.filter(
              (c) => c.postId === selectedPost.postId
            );

            return (
              <article className="rounded-lg bg-white border border-[#DDE4EC] p-6 sm:p-8 space-y-6 shadow-xs dark:bg-[#1A1A1A] dark:border-white/10">
                <div className="space-y-2 border-b border-[#DDE4EC] pb-5 dark:border-white/10">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                    <span className="rounded bg-[#D5E7F5] px-2.5 py-0.5 font-semibold text-[#006EB5] dark:bg-[#C9F56A]/15 dark:text-[#C9F56A]">
                      {selectedPost.boardTag}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCommunityId(selectedPost.communityId);
                        setActivePostId(null);
                      }}
                      className="font-semibold text-[#183B60] hover:text-[#006EB5] dark:text-[#F5F5F5] dark:hover:text-[#C9F56A]"
                    >
                      {com?.name}
                    </button>
                    <span>·</span>
                    <span>작성자: {selectedPost.memberNickname}</span>
                    <span>·</span>
                    <span className="font-mono-num">{selectedPost.createdAt}</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5] leading-snug">
                    {selectedPost.title}
                  </h2>
                </div>

                <p className="text-sm sm:text-base leading-relaxed text-[#212529] dark:text-[#E5E5E5] whitespace-pre-line">
                  {selectedPost.content}
                </p>

                {recBook && (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ name: 'book', bookId: recBook.bookId })
                    }
                    className="flex w-full max-w-md items-center gap-3.5 rounded-lg border border-[#DDE4EC] bg-[#EAF2F8] p-3.5 text-left transition-colors hover:bg-[#D5E7F5] dark:border-transparent dark:bg-[#252525] dark:hover:bg-[#303030]"
                  >
                    <div className="w-12 shrink-0">
                      <BookCover book={recBook} compact />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#006EB5] dark:text-[#C9F56A]">
                        함께 추천한 도서
                      </p>
                      <p className="truncate text-sm font-bold text-[#212529] dark:text-[#F5F5F5]">
                        {recBook.title}
                      </p>
                      <p className="truncate text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        {recBook.authorNames.join(', ')} · {recBook.publisher}
                      </p>
                    </div>
                  </button>
                )}

                <div className="flex items-center gap-4 border-t border-[#DDE4EC] pt-4 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => onToggleLikePost(selectedPost.postId)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                      selectedPost.isLikedByMe
                        ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                        : 'border border-[#DDE4EC] bg-[#F5F7FA] text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
                    }`}
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        selectedPost.isLikedByMe ? 'fill-white dark:fill-[#080808]' : ''
                      }`}
                    />
                    <span className="font-mono-num">
                      공감 {selectedPost.likeCount}
                    </span>
                  </button>
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#64748B] dark:text-[#A7A7A7] font-mono-num">
                    <MessageCircle className="h-4 w-4" />
                    <span>댓글 {postComments.length}</span>
                  </span>
                </div>

                {/* Comment Thread */}
                <div className="space-y-3 border-t border-[#DDE4EC] pt-5 dark:border-white/10">
                  <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                    독자 댓글 ({postComments.length})
                  </h3>
                  {postComments.length === 0 ? (
                    <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] py-2">
                      첫 번째 댓글을 남겨 이야기를 이어가 보세요.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {postComments.map((c) => (
                        <div
                          key={c.commentId}
                          className="rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-3 text-xs space-y-1 dark:border-transparent dark:bg-[#222222]"
                        >
                          <div className="flex items-center justify-between text-[#64748B] dark:text-[#A7A7A7]">
                            <span className="font-bold text-[#183B60] dark:text-[#F5F5F5]">
                              {c.memberNickname}
                            </span>
                            <span className="font-mono-num">{c.createdAt}</span>
                          </div>
                          <p className="text-[#212529] dark:text-[#D4D4D4] leading-relaxed">
                            {c.content}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!currentUser) {
                        onRequireLogin();
                        return;
                      }
                      if (!commentDraft.trim()) return;
                      onAddComment(selectedPost.postId, commentDraft.trim());
                      setCommentDraft('');
                    }}
                    className="flex items-center gap-2 pt-2"
                  >
                    <input
                      type="text"
                      value={commentDraft}
                      onChange={(e) => setCommentDraft(e.target.value)}
                      placeholder="댓글을 입력하세요..."
                      className="flex-1 rounded-full border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-2.5 text-xs text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7] dark:focus:ring-1 dark:focus:ring-[#C9F56A]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-full bg-[#006EB5] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>등록</span>
                    </button>
                  </form>
                </div>
              </article>
            );
          })()}
        </section>
      ) : (
        /* Split Directory Sidebar + Integrated Feed */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Community Selector */}
          <aside className="lg:col-span-4 space-y-2 rounded-lg bg-[#EAF2F8] p-3 border border-[#DDE4EC] dark:bg-[#1A1A1A] dark:border-white/5">
            <button
              type="button"
              onClick={() => {
                setSelectedCommunityId('all');
                setPage(1);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                selectedCommunityId === 'all'
                  ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                  : 'bg-white text-[#212529] hover:bg-[#D5E7F5] dark:bg-[#222222] dark:text-[#F5F5F5] dark:hover:bg-[#2A2A2A]'
              }`}
            >
              <span>전체 커뮤니티 모아보기</span>
              <span className="font-mono-num">{posts.length}</span>
            </button>

            <div className="pt-1 space-y-1">
              {communities.map((com) => {
                const linkedAuthor = com.authorId
                  ? authors.find((a) => a.authorId === com.authorId)
                  : undefined;
                const active = selectedCommunityId === com.communityId;
                const livePostCount = posts.filter(
                  (p) => p.communityId === com.communityId
                ).length;

                return (
                  <button
                    key={com.communityId}
                    type="button"
                    onClick={() => {
                      setSelectedCommunityId(com.communityId);
                      setWriteCommunityId(com.communityId);
                      setPage(1);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg p-2.5 text-left transition-colors ${
                      active
                        ? 'bg-[#D5E7F5] border-l-2 border-[#006EB5] ring-1 ring-[#006EB5]/40 dark:bg-[#282828] dark:border-[#C9F56A] dark:ring-[#C9F56A]/60'
                        : 'hover:bg-white/80 dark:hover:bg-[#222222]'
                    }`}
                  >
                    <div className="h-11 w-11 shrink-0">
                      <CommunityCover community={com} author={linkedAuthor} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                        {com.name}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7] font-mono-num">
                        참여 {com.memberCount}명 · 글 {livePostCount}건
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Feed Column */}
          <div className="lg:col-span-8 space-y-4">
            {/* Active Community Banner or Integrated Feed Header */}
            <div className="rounded-lg bg-white border border-[#DDE4EC] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs dark:bg-[#1C1C1C] dark:border-white/5">
              <div>
                <p className="text-xs font-semibold text-[#006EB5] dark:text-[#C9F56A]">
                  {activeCommunity
                    ? activeCommunity.type === 'author'
                      ? '작가 커뮤니티'
                      : activeCommunity.kdcCode
                        ? `KDC ${activeCommunity.kdcCode} 분야 커뮤니티`
                        : '열린 독서 광장'
                    : viewTab === 'joined'
                      ? '가입한 커뮤니티 피드'
                      : '통합 커뮤니티 피드'}
                </p>
                <h2 className="mt-1 text-xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                  {activeCommunity
                    ? activeCommunity.name
                    : '모든 독서 모임의 이야기를 한눈에'}
                </h2>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                  {activeCommunity
                    ? activeCommunity.description
                    : '작가별·KDC 분야별 커뮤니티와 자유·서평·토론·프로그램 후기 게시글이 통합 제공됩니다.'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeCommunity && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleJoinCommunity(activeCommunity.communityId)
                    }
                    className={`rounded-full px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                      isJoinedActive
                        ? 'border border-[#287A50]/40 bg-[#287A50]/10 text-[#287A50] dark:border-white/25 dark:bg-[#252525] dark:text-[#F5F5F5]'
                        : 'bg-[#006EB5] text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808]'
                    }`}
                  >
                    {isJoinedActive ? '가입 중 (탈퇴)' : '커뮤니티 가입'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!currentUser) {
                      onRequireLogin();
                      return;
                    }
                    setShowPostForm((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#183B60] px-4 py-2 text-xs font-bold text-white hover:bg-[#006EB5] dark:bg-[#F5F5F5] dark:text-[#080808] dark:hover:bg-white whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>글쓰기</span>
                </button>
              </div>
            </div>

            {/* Post Write Form */}
            {showPostForm && (
              <form
                onSubmit={handleSubmitPost}
                className="rounded-lg border border-[#DDE4EC] bg-white p-5 space-y-3 shadow-xs dark:border-white/10 dark:bg-[#1D1D1D]"
              >
                <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  새 게시글 작성
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={writeCommunityId}
                    onChange={(e) => setWriteCommunityId(Number(e.target.value))}
                    className="rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-xs text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    {communities.map((c) => (
                      <option key={c.communityId} value={c.communityId}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={writeBoardTag}
                    onChange={(e) =>
                      setWriteBoardTag(e.target.value as CommunityPost['boardTag'])
                    }
                    className="rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-xs text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    {BOARD_TAGS.filter((t) => t !== '전체').map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="제목을 입력하세요"
                  className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                />
                <textarea
                  rows={4}
                  required
                  value={postContent}
                  onChange={(e) => setPostContent(e.target.value)}
                  placeholder="서평, 추천 이유, 독서모임 후기 또는 질문을 자유롭게 남겨주세요."
                  className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                />
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <select
                    value={recommendedBookId}
                    onChange={(e) => setRecommendedBookId(e.target.value)}
                    className="rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-xs text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    <option value="">추천 도서 첨부 (선택)</option>
                    {books.map((b) => (
                      <option key={b.bookId} value={b.bookId}>
                        {b.title} — {b.authorNames.join(', ')}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => setShowPostForm(false)}
                      className="rounded-full px-4 py-2 text-xs text-[#64748B] hover:text-[#212529] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
                    >
                      취소
                    </button>
                    <button
                      type="submit"
                      className="rounded-full bg-[#006EB5] px-5 py-2 text-xs font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808]"
                    >
                      게시하기
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* BoardTag Chips + Search & Sort Bar */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {BOARD_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setBoardFilter(tag);
                      setPage(1);
                    }}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      boardFilter === tag
                        ? 'bg-[#183B60] text-white dark:bg-[#F5F5F5] dark:text-[#080808]'
                        : 'border border-[#DDE4EC] bg-white text-[#64748B] hover:text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#222222] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-1 items-center gap-2 rounded-full border border-[#DDE4EC] bg-white px-3.5 py-2 focus-within:border-[#006EB5] dark:border-transparent dark:bg-[#202020]">
                  <Search className="h-3.5 w-3.5 text-[#64748B] dark:text-[#A7A7A7]" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setPage(1);
                    }}
                    placeholder="게시글 제목, 내용, 작성자 검색"
                    className="w-full bg-transparent text-xs text-[#212529] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                  />
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSortBy('latest')}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                      sortBy === 'latest'
                        ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                        : 'border border-[#DDE4EC] bg-white text-[#64748B] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#222222] dark:text-[#A7A7A7]'
                    }`}
                  >
                    최신순
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortBy('popular')}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                      sortBy === 'popular'
                        ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                        : 'border border-[#DDE4EC] bg-white text-[#64748B] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#222222] dark:text-[#A7A7A7]'
                    }`}
                  >
                    공감순
                  </button>
                </div>
              </div>
            </div>

            {/* Posts List */}
            {pagedPosts.length === 0 ? (
              <div className="rounded-lg border border-[#DDE4EC] bg-white p-10 text-center text-sm text-[#64748B] dark:border-transparent dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
                {viewTab === 'joined' && !currentUser
                  ? '로그인 후 가입한 커뮤니티의 게시글을 확인할 수 있습니다.'
                  : '조건에 해당하는 게시글이 없습니다.'}
              </div>
            ) : (
              <div className="space-y-3">
                {pagedPosts.map((post) => {
                  const com = communities.find(
                    (c) => c.communityId === post.communityId
                  );
                  const recBook = post.recommendedBookId
                    ? books.find((b) => b.bookId === post.recommendedBookId)
                    : undefined;
                  const cCount = comments.filter(
                    (c) => c.postId === post.postId
                  ).length;

                  return (
                    <article
                      key={post.postId}
                      className="rounded-lg bg-white border border-[#DDE4EC] p-5 transition-colors hover:border-[#006EB5]/40 hover:bg-[#F5F7FA] dark:bg-[#1A1A1A] dark:border-white/5 dark:hover:bg-[#222222]"
                    >
                      <div
                        onClick={() => setActivePostId(post.postId)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActivePostId(post.postId);
                          }
                        }}
                        className="cursor-pointer space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-[#D5E7F5] px-2 py-0.5 font-semibold text-[#006EB5] dark:bg-[#C9F56A]/15 dark:text-[#C9F56A]">
                              {post.boardTag}
                            </span>
                            <span className="font-semibold text-[#183B60] dark:text-[#D4D4D4]">
                              {com?.name}
                            </span>
                            <span>·</span>
                            <span>{post.memberNickname}</span>
                          </div>
                          <span className="font-mono-num">{post.createdAt}</span>
                        </div>

                        <h3 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                          {post.title}
                        </h3>
                        <p className="text-xs sm:text-sm leading-relaxed text-[#212529]/85 dark:text-[#CFCFCF] line-clamp-3">
                          {post.content}
                        </p>
                      </div>

                      {recBook && (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({ name: 'book', bookId: recBook.bookId })
                          }
                          className="mt-3 flex w-full items-center gap-3 rounded-md border border-[#DDE4EC] bg-[#EAF2F8] p-2.5 text-left hover:bg-[#D5E7F5] dark:border-transparent dark:bg-[#252525] dark:hover:bg-[#2E2E2E]"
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

                      <div className="mt-3 flex items-center justify-between border-t border-[#DDE4EC] pt-3 text-xs dark:border-white/5">
                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            onClick={() => onToggleLikePost(post.postId)}
                            className={`inline-flex items-center gap-1 font-semibold ${
                              post.isLikedByMe
                                ? 'text-[#C62828] dark:text-[#C9F56A]'
                                : 'text-[#64748B] hover:text-[#212529] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
                            }`}
                          >
                            <Heart
                              className={`h-3.5 w-3.5 ${
                                post.isLikedByMe ? 'fill-[#C62828] dark:fill-[#C9F56A]' : ''
                              }`}
                            />
                            <span className="font-mono-num">{post.likeCount}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setActivePostId(post.postId)}
                            className="inline-flex items-center gap-1 text-[#64748B] hover:text-[#212529] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span className="font-mono-num">댓글 {cCount}</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setActivePostId(post.postId)}
                          className="text-[11px] font-semibold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
                        >
                          전체 글·댓글 보기 →
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPage(p)}
                    className={`h-8 w-8 rounded-full font-mono-num text-xs font-bold ${
                      p === page
                        ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                        : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#222222] dark:text-[#F5F5F5] dark:hover:bg-[#303030]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2 rounded-lg border border-[#DDE4EC] bg-[#EAF2F8] px-4 py-2.5 text-[11px] text-[#64748B] dark:border-transparent dark:bg-[#181818] dark:text-[#A7A7A7]">
              <Info className="h-3.5 w-3.5 shrink-0 text-[#006EB5] dark:text-[#C9F56A]" />
              <span>
                현재 커뮤니티 게시글과 댓글은 시연용으로 작성된 예시 데이터이며, 참여자·게시글·댓글 수는 실제 데이터 건수로 정확히 집계됩니다.
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
