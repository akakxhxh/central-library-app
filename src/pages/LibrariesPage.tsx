import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Globe,
  Loader2,
  Lock,
  Plus,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  addBookToMyLibraryApi,
  deleteMyLibraryApi,
  fetchBooksApi,
  fetchLibraryDetailApi,
  fetchPublicLibrariesApi,
  getFriendlyApiErrorMessage,
  removeBookFromMyLibraryApi,
  reorderMyLibraryBooksApi,
  savePublicLibraryApi,
  unsavePublicLibraryApi,
  updateMyLibraryApi,
} from '../services/libraryService';
import {
  AppRoute,
  Book,
  LibraryBookEntry,
  LibraryCollection,
  MemberProfile,
} from '../types/library';
import { LibraryCard } from '../components/cards/LibraryCard';
import {
  BookGridSkeleton,
  CatalogErrorState,
  DetailPageSkeleton,
} from '../components/common/CatalogFeedback';
import { BookCover } from '../components/media/BookCover';
import { LibraryCover } from '../components/media/LibraryCover';

interface LibrariesOverviewPageProps {
  myLibraries: LibraryCollection[];
  myLibrariesTotal?: number;
  hasMoreMyLibraries?: boolean;
  loadingMoreMyLibraries?: boolean;
  onLoadMoreMyLibraries?: () => void;
  savedLibraries: LibraryCollection[];
  savedLibrariesTotal?: number;
  hasMoreSavedLibraries?: boolean;
  loadingMoreSavedLibraries?: boolean;
  onLoadMoreSavedLibraries?: () => void;
  loadingPersonal?: boolean;
  books: Book[];
  currentUser: MemberProfile | null;
  onNavigate: (route: AppRoute) => void;
  onOpenCreateLibrary: () => void;
}

const PUBLIC_PAGE_SIZE = 12;

export const LibrariesOverviewPage: React.FC<LibrariesOverviewPageProps> = ({
  myLibraries,
  myLibrariesTotal,
  hasMoreMyLibraries = false,
  loadingMoreMyLibraries = false,
  onLoadMoreMyLibraries,
  savedLibraries,
  savedLibrariesTotal,
  hasMoreSavedLibraries = false,
  loadingMoreSavedLibraries = false,
  onLoadMoreSavedLibraries,
  loadingPersonal = false,
  books,
  currentUser,
  onNavigate,
  onOpenCreateLibrary,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sort, setSort] = useState<'popular' | 'latest'>('popular');
  const [page, setPage] = useState(1);

  const [publicResult, setPublicResult] = useState<{
    items: LibraryCollection[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });
  const [loadingPublic, setLoadingPublic] = useState(true);
  const [publicError, setPublicError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingPublic(true);
    setPublicError(null);

    fetchPublicLibrariesApi(
      {
        q: debouncedQuery || undefined,
        sort,
        page,
        limit: PUBLIC_PAGE_SIZE,
      },
      controller.signal
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        setPublicResult({
          items: res.items,
          total: res.total,
          totalPages: res.totalPages,
        });
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setPublicError(getFriendlyApiErrorMessage(err));
        setPublicResult({ items: [], total: 0, totalPages: 1 });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingPublic(false);
      });

    return () => controller.abort();
  }, [debouncedQuery, sort, page, reloadNonce]);

  const hasDemoLibraries = publicResult.items.some((lib) => lib.isDemoVirtualUser);

  return (
    <div className="space-y-9 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DDE4EC] pb-4 dark:border-white/10">
        <div>
          <p className="text-[11px] font-bold tracking-[0.14em] text-[#006EB5] dark:text-[#7CC4FA]">
            PERSONAL &amp; PUBLIC LIBRARIES
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
            라이브러리
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
            나만의 서재를 생성하고 도서를 큐레이션하거나 다른 독자의 공개 라이브러리를 저장·공유해 보세요.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCreateLibrary}
          className="inline-flex items-center gap-2 rounded-sm bg-[#006EB5] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
        >
          <Plus className="h-4 w-4" />
          <span>새 라이브러리 생성</span>
        </button>
      </div>

      {currentUser && (
        <section>
          <h2 className="mb-4 text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
            내가 만든 라이브러리 ({(myLibrariesTotal ?? myLibraries.length).toLocaleString()})
          </h2>
          {loadingPersonal ? (
            <BookGridSkeleton count={4} />
          ) : myLibraries.length === 0 ? (
            <div className="rounded-sm border border-[#DDE4EC] bg-[#EAF2F8] p-6 text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
              아직 만든 서재가 없습니다. ‘새 라이브러리 생성’을 눌러 첫 번째 서재를 만들어보세요.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                {myLibraries.map((lib) => (
                  <LibraryCard
                    key={lib.libraryId}
                    library={lib}
                    books={books}
                    onSelect={(id) => onNavigate({ name: 'library', libraryId: id })}
                  />
                ))}
              </div>
              {hasMoreMyLibraries && onLoadMoreMyLibraries && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={loadingMoreMyLibraries}
                    onClick={onLoadMoreMyLibraries}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-[#DDE4EC] bg-white px-5 py-2 text-xs font-bold text-[#006EB5] hover:bg-[#EAF2F8] disabled:opacity-50 dark:border-white/15 dark:bg-[#252525] dark:text-[#C9F56A]"
                  >
                    {loadingMoreMyLibraries && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>
                      더 보기 ({myLibraries.length}/{(myLibrariesTotal ?? myLibraries.length).toLocaleString()})
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {currentUser && (savedLibraries.length > 0 || (savedLibrariesTotal ?? 0) > 0) && (
        <section>
          <h2 className="mb-4 text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
            저장한 공개 라이브러리 ({(savedLibrariesTotal ?? savedLibraries.length).toLocaleString()})
          </h2>
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
              {savedLibraries.map((lib) => (
                <LibraryCard
                  key={lib.libraryId}
                  library={lib}
                  books={books}
                  onSelect={(id) => onNavigate({ name: 'library', libraryId: id })}
                />
              ))}
            </div>
            {hasMoreSavedLibraries && onLoadMoreSavedLibraries && (
              <div className="flex justify-center">
                <button
                  type="button"
                  disabled={loadingMoreSavedLibraries}
                  onClick={onLoadMoreSavedLibraries}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-[#DDE4EC] bg-white px-5 py-2 text-xs font-bold text-[#006EB5] hover:bg-[#EAF2F8] disabled:opacity-50 dark:border-white/10 dark:bg-[#252525] dark:text-[#C9F56A]"
                >
                  {loadingMoreSavedLibraries && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    더 보기 ({savedLibraries.length}/{(savedLibrariesTotal ?? savedLibraries.length).toLocaleString()})
                  </span>
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
              공개 라이브러리 ({publicResult.total.toLocaleString()})
            </h2>
            {hasDemoLibraries && (
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                가상 이용자 시연 서재와 일반 회원의 공개 라이브러리가 함께 표시됩니다.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-1.5 w-56 sm:w-64 focus-within:border-[#006EB5] dark:border-white/10 dark:bg-[#252525]">
              <Search className="h-3.5 w-3.5 text-[#64748B] dark:text-[#A7A7A7]" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="서재 제목, 설명, 작성자 검색"
                className="w-full bg-transparent text-xs text-[#212529] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="검색어 지우기"
                  className="text-[#64748B] hover:text-[#183B60]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as 'popular' | 'latest');
                setPage(1);
              }}
              aria-label="공개 라이브러리 정렬"
              className="rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#183B60] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
            >
              <option value="popular">저장순</option>
              <option value="latest">최신 생성순</option>
            </select>
          </div>
        </div>

        {loadingPublic ? (
          <BookGridSkeleton count={6} />
        ) : publicError ? (
          <CatalogErrorState
            message={publicError}
            onRetry={() => setReloadNonce((n) => n + 1)}
          />
        ) : publicResult.items.length === 0 ? (
          <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-8 text-center text-sm text-[#64748B] dark:border-white/5 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
            {debouncedQuery
              ? '검색 조건에 일치하는 공개 라이브러리가 없습니다.'
              : '공개된 라이브러리가 아직 없습니다.'}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
              {publicResult.items.map((lib) => (
                <LibraryCard
                  key={lib.libraryId}
                  library={lib}
                  books={books}
                  onSelect={(id) => onNavigate({ name: 'library', libraryId: id })}
                />
              ))}
            </div>

            {publicResult.totalPages > 1 && (
              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>이전</span>
                </button>
                <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                  {page} / {publicResult.totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= publicResult.totalPages}
                  onClick={() => setPage((p) => Math.min(publicResult.totalPages, p + 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                >
                  <span>다음</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};

interface LibraryDetailPageProps {
  libraryId: string;
  books: Book[];
  currentUser: MemberProfile | null;
  onNavigate: (route: AppRoute) => void;
  onRequireLogin: () => void;
  onLibraryUpdated?: (library: LibraryCollection) => void;
  onLibraryDeleted?: (libraryId: string) => void;
  onLibrarySavedChanged?: (libraryId: string, saved: boolean, saveCount: number) => void;
  onNotify?: (msg: string) => void;
}

const DETAIL_BOOKS_PAGE_SIZE = 50;

export const LibraryDetailPage: React.FC<LibraryDetailPageProps> = ({
  libraryId,
  books,
  currentUser,
  onNavigate,
  onRequireLogin,
  onLibraryUpdated,
  onLibraryDeleted,
  onLibrarySavedChanged,
  onNotify,
}) => {
  const [library, setLibrary] = useState<LibraryCollection | null>(null);
  const [entries, setEntries] = useState<LibraryBookEntry[]>([]);
  const [totalBooks, setTotalBooks] = useState(0);
  const [bookPage, setBookPage] = useState(1);
  const [totalBookPages, setTotalBookPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [sortBy, setSortBy] = useState<'default' | 'title' | 'year' | 'popular'>('default');
  const [copied, setCopied] = useState(false);

  const [editingMeta, setEditingMeta] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaError, setMetaError] = useState<string | null>(null);

  const [togglingVisibility, setTogglingVisibility] = useState(false);
  const [togglingSave, setTogglingSave] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingLibrary, setDeletingLibrary] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Add book search picker state
  const [showAddBookPicker, setShowAddBookPicker] = useState(false);
  const [addBookQuery, setAddBookQuery] = useState('');
  const [debouncedAddBookQuery, setDebouncedAddBookQuery] = useState('');
  const [addBookCandidates, setAddBookCandidates] = useState<Book[]>([]);
  const [searchingAddBooks, setSearchingAddBooks] = useState(false);
  const [addingIsbn, setAddingIsbn] = useState<string | null>(null);
  const [removingIsbn, setRemovingIsbn] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);

  useEffect(() => {
    setLibrary(null);
    setEntries([]);
    setTotalBooks(0);
    setTotalBookPages(1);
    setBookPage(1);
    setEditingMeta(false);
    setDraftTitle('');
    setDraftDesc('');
    setMetaError(null);
    setConfirmDeleteOpen(false);
    setShowAddBookPicker(false);
    setAddBookQuery('');
    setAddBookCandidates([]);
    setActionError(null);
  }, [libraryId, currentUser?.memberId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedAddBookQuery(addBookQuery.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [addBookQuery]);

  const loadDetail = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      setErrorStatus(null);
      try {
        const res = await fetchLibraryDetailApi(
          libraryId,
          { page: bookPage, limit: DETAIL_BOOKS_PAGE_SIZE },
          signal
        );
        if (signal?.aborted) return;
        setLibrary(res.library);
        setEntries(res.books);
        setTotalBooks(res.totalBooks);
        setTotalBookPages(res.totalPages);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        const status =
          err && typeof err === 'object' && 'status' in err
            ? Number((err as { status?: number }).status)
            : null;
        setErrorStatus(status);
        setError(getFriendlyApiErrorMessage(err));
        setLibrary(null);
        setEntries([]);
        setTotalBooks(0);
        setTotalBookPages(1);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [libraryId, bookPage]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadDetail(controller.signal);
    return () => controller.abort();
  }, [loadDetail, reloadNonce, currentUser?.memberId]);

  useEffect(() => {
    if (!showAddBookPicker || !library?.isOwner) return;
    const controller = new AbortController();
    setSearchingAddBooks(true);
    fetchBooksApi(
      {
        q: debouncedAddBookQuery || undefined,
        sort: 'loans',
        page: 1,
        limit: 9,
      },
      controller.signal
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setAddBookCandidates(res.items);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAddBookCandidates([]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setSearchingAddBooks(false);
      });

    return () => controller.abort();
  }, [showAddBookPicker, library?.isOwner, debouncedAddBookQuery]);

  if (loading) {
    return <DetailPageSkeleton />;
  }

  if (error || !library) {
    return (
      <div className="space-y-6 pb-12">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'libraries' })}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>전체 라이브러리</span>
        </button>

        {errorStatus === 403 ? (
          <div className="rounded-sm border border-[#DDE4EC] bg-white p-10 text-center space-y-3 dark:border-white/10 dark:bg-[#1A1A1A]">
            <Lock className="mx-auto h-10 w-10 text-[#64748B] dark:text-[#A7A7A7]" />
            <h1 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
              비공개 라이브러리입니다
            </h1>
            <p className="text-sm text-[#64748B] dark:text-[#A7A7A7]">
              소유자만 열람할 수 있도록 비공개로 설정된 서재입니다.
            </p>
          </div>
        ) : (
          <CatalogErrorState
            message={error || '요청하신 라이브러리를 찾을 수 없습니다.'}
            onRetry={errorStatus !== 404 ? () => setReloadNonce((n) => n + 1) : undefined}
          />
        )}
      </div>
    );
  }

  const isOwner = Boolean(library.isOwner || (currentUser && currentUser.memberId === library.ownerMemberId));
  const isSaved = Boolean(library.isSavedByMe);

  const sortedEntries = [...entries].sort((a, b) => {
    if (sortBy === 'title') return a.book.title.localeCompare(b.book.title, 'ko');
    if (sortBy === 'year') return (b.book.publishYear ?? 0) - (a.book.publishYear ?? 0);
    if (sortBy === 'popular') return b.book.loanCount - a.book.loanCount;
    return 0;
  });

  const canReorder = isOwner && sortBy === 'default' && totalBookPages === 1 && entries.length > 1;
  const existingIsbns = new Set(library.bookIsbns ?? entries.map((e) => e.book.isbn));

  const handleShare = () => {
    if (!library.isPublic) return;
    const shareUrl = `${window.location.origin}/?libraryId=${encodeURIComponent(library.libraryId)}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    onNotify?.('공유 링크를 클립보드에 복사했습니다.');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = draftTitle.trim();
    if (!trimmedTitle) {
      setMetaError('라이브러리 제목을 입력해 주세요.');
      return;
    }
    if (trimmedTitle.length > 100) {
      setMetaError('라이브러리 제목은 최대 100자까지 입력할 수 있습니다.');
      return;
    }
    if (draftDesc.trim().length > 500) {
      setMetaError('라이브러리 설명은 최대 500자까지 입력할 수 있습니다.');
      return;
    }

    setSavingMeta(true);
    setMetaError(null);
    try {
      const updated = await updateMyLibraryApi(library.libraryId, {
        title: trimmedTitle,
        description: draftDesc.trim() || null,
      });
      setLibrary(updated);
      setEditingMeta(false);
      onLibraryUpdated?.(updated);
      onNotify?.('라이브러리 정보가 수정되었습니다.');
    } catch (err) {
      setMetaError(getFriendlyApiErrorMessage(err));
    } finally {
      setSavingMeta(false);
    }
  };

  const handleToggleVisibility = async () => {
    if (togglingVisibility) return;
    setTogglingVisibility(true);
    setActionError(null);
    try {
      const updated = await updateMyLibraryApi(library.libraryId, {
        isPublic: !library.isPublic,
      });
      setLibrary(updated);
      onLibraryUpdated?.(updated);
      onNotify?.(
        updated.isPublic ? '공개 라이브러리로 전환되었습니다.' : '비공개 서재로 전환되었습니다.'
      );
    } catch (err) {
      setActionError(getFriendlyApiErrorMessage(err));
    } finally {
      setTogglingVisibility(false);
    }
  };

  const handleDeleteLibrary = async () => {
    if (deletingLibrary) return;
    setDeletingLibrary(true);
    setActionError(null);
    try {
      const deletedId = library.libraryId;
      await deleteMyLibraryApi(deletedId);
      setLibrary(null);
      setEntries([]);
      setTotalBooks(0);
      setTotalBookPages(1);
      setConfirmDeleteOpen(false);
      onLibraryDeleted?.(deletedId);
      onNotify?.('라이브러리가 삭제되었습니다.');
      onNavigate({ name: 'libraries' });
    } catch (err) {
      setActionError(getFriendlyApiErrorMessage(err));
      setDeletingLibrary(false);
    }
  };

  const handleToggleSave = async () => {
    if (!currentUser) {
      onRequireLogin();
      return;
    }
    if (togglingSave) return;
    setTogglingSave(true);
    setActionError(null);
    try {
      const res = isSaved
        ? await unsavePublicLibraryApi(library.libraryId)
        : await savePublicLibraryApi(library.libraryId);
      setLibrary((prev) =>
        prev
          ? { ...prev, isSavedByMe: res.saved, saveCount: res.saveCount }
          : prev
      );
      onLibrarySavedChanged?.(library.libraryId, res.saved, res.saveCount);
      onNotify?.(
        res.saved ? '내 서재 목록에 저장했습니다.' : '라이브러리 저장을 해제했습니다.'
      );
    } catch (err) {
      setActionError(getFriendlyApiErrorMessage(err));
    } finally {
      setTogglingSave(false);
    }
  };

  const handleAddBook = async (book: Book) => {
    if (addingIsbn || existingIsbns.has(book.isbn)) return;
    setAddingIsbn(book.isbn);
    setActionError(null);
    try {
      const updated = await addBookToMyLibraryApi(library.libraryId, book.isbn);
      setLibrary(updated);
      onLibraryUpdated?.(updated);
      onNotify?.(`『${book.title}』 도서를 추가했습니다.`);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setActionError(getFriendlyApiErrorMessage(err));
    } finally {
      setAddingIsbn(null);
    }
  };

  const handleRemoveBook = async (book: Book) => {
    if (removingIsbn) return;
    setRemovingIsbn(book.isbn);
    setActionError(null);
    try {
      const updated = await removeBookFromMyLibraryApi(library.libraryId, book.isbn);
      setLibrary(updated);
      setEntries((prev) => prev.filter((e) => e.book.isbn !== book.isbn));
      setTotalBooks((prev) => Math.max(0, prev - 1));
      onLibraryUpdated?.(updated);
      onNotify?.(`『${book.title}』 도서를 제거했습니다.`);
    } catch (err) {
      setActionError(getFriendlyApiErrorMessage(err));
    } finally {
      setRemovingIsbn(null);
    }
  };

  const handleMoveBook = async (index: number, direction: -1 | 1) => {
    if (!canReorder || reordering) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= entries.length) return;

    const nextEntries = [...entries];
    const [moved] = nextEntries.splice(index, 1);
    nextEntries.splice(targetIndex, 0, moved);

    const orderedIsbns = nextEntries.map((e) => e.book.isbn);
    setReordering(true);
    setActionError(null);
    try {
      const updated = await reorderMyLibraryBooksApi(library.libraryId, orderedIsbns);
      setLibrary(updated);
      setEntries(
        nextEntries.map((item, idx) => ({
          ...item,
          sortOrder: idx + 1,
        }))
      );
      onLibraryUpdated?.(updated);
    } catch (err) {
      setActionError(getFriendlyApiErrorMessage(err));
    } finally {
      setReordering(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Library Collection Hero Header */}
      <div
        className="relative overflow-hidden rounded-sm border border-[#DDE4EC] px-6 pt-6 pb-8 text-white dark:border-white/10"
        style={{
          background: library.accentColor
            ? `linear-gradient(135deg, ${library.accentColor} 0%, #183B60 100%)`
            : 'linear-gradient(135deg, #006EB5 0%, #183B60 100%)',
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#183B60]/50 via-[#183B60]/70 to-[#183B60]/95 dark:to-[#141414]/95"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'libraries' })}
            className="mb-6 inline-flex items-center gap-1.5 rounded-sm bg-black/35 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black/55"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>전체 라이브러리</span>
          </button>

          <div className="flex flex-col md:flex-row md:items-end gap-6">
            <div className="w-44 h-44 sm:w-52 sm:h-52 shrink-0">
              <LibraryCover library={library} books={books} />
            </div>

            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white/95">
                {library.isPublic ? (
                  <Globe className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                <span>{library.isPublic ? '공개 라이브러리' : '비공개 서재'}</span>
                {library.isDemoVirtualUser && (
                  <span className="rounded-sm bg-white/20 px-2 py-0.5 text-[10px]">
                    가상 이용자 시연 서재
                  </span>
                )}
              </div>

              {editingMeta ? (
                <form onSubmit={(e) => void handleSaveMeta(e)} className="space-y-2 max-w-xl">
                  <input
                    type="text"
                    required
                    maxLength={100}
                    disabled={savingMeta}
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="w-full rounded-sm bg-black/50 border border-white/25 px-3 py-2 text-xl font-bold text-white focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    maxLength={500}
                    disabled={savingMeta}
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    placeholder="서재 설명을 입력하세요 (최대 500자)"
                    className="w-full rounded-sm bg-black/50 border border-white/25 px-3 py-1.5 text-sm text-white/90 focus:outline-none"
                  />
                  {metaError && (
                    <p className="text-xs font-semibold text-red-200">{metaError}</p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={savingMeta}
                      className="inline-flex items-center gap-1.5 rounded-sm bg-white px-4 py-1.5 text-xs font-bold text-[#183B60] disabled:opacity-50 dark:bg-[#C9F56A] dark:text-[#080808]"
                    >
                      {savingMeta && <Loader2 className="h-3 w-3 animate-spin" />}
                      <span>저장</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingMeta}
                      onClick={() => setEditingMeta(false)}
                      className="rounded-sm bg-black/40 px-4 py-1.5 text-xs text-white"
                    >
                      취소
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
                    {library.title}
                  </h1>
                  {library.description && (
                    <p className="text-sm text-white/90 max-w-2xl">
                      {library.description}
                    </p>
                  )}
                </>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs text-white/90 pt-1">
                <span className="font-bold">{library.ownerNickname}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  저장 {library.saveCount.toLocaleString()}회
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{totalBooks}권</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">생성 {library.createdAt}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Action Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {!isOwner && (
            <button
              type="button"
              disabled={togglingSave}
              onClick={() => void handleToggleSave()}
              className={`inline-flex items-center gap-2 rounded-sm px-5 py-2.5 text-sm font-bold transition-colors disabled:opacity-50 ${
                isSaved
                  ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                  : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#EAF2F8] dark:border-white/25 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
              }`}
            >
              {togglingSave ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-white dark:fill-[#080808]' : ''}`} />
              )}
              <span>{isSaved ? '내 서재에 저장됨' : '라이브러리 저장'}</span>
            </button>
          )}

          {isOwner && (
            <>
              <button
                type="button"
                onClick={() => setShowAddBookPicker((prev) => !prev)}
                className="inline-flex items-center gap-2 rounded-sm bg-[#006EB5] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
              >
                <Plus className="h-4 w-4" />
                <span>도서 추가</span>
              </button>

              <button
                type="button"
                disabled={togglingVisibility}
                onClick={() => void handleToggleVisibility()}
                className="inline-flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-white px-4 py-2 text-xs font-semibold text-[#212529] hover:bg-[#EAF2F8] disabled:opacity-50 dark:border-white/20 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
              >
                {togglingVisibility ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : library.isPublic ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Globe className="h-3.5 w-3.5" />
                )}
                <span>{library.isPublic ? '비공개로 전환' : '공개로 전환'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDraftTitle(library.title);
                  setDraftDesc(library.description);
                  setMetaError(null);
                  setEditingMeta(true);
                }}
                className="rounded-sm border border-[#DDE4EC] bg-white px-4 py-2 text-xs font-semibold text-[#212529] hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
              >
                제목/설명 편집
              </button>

              <button
                type="button"
                onClick={() => setConfirmDeleteOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-sm border border-[#DDE4EC] bg-white px-4 py-2 text-xs font-semibold text-[#C62828] hover:bg-[#C62828]/10 dark:border-white/15 dark:bg-[#252525] dark:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>서재 삭제</span>
              </button>
            </>
          )}

          {library.isPublic && (
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-sm border border-[#DDE4EC] bg-white px-4 py-2 text-xs font-semibold text-[#64748B] hover:text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#252525] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
            >
              {copied ? (
                <Check className="h-4 w-4 text-[#287A50] dark:text-[#C9F56A]" />
              ) : (
                <Share2 className="h-4 w-4" />
              )}
              <span>{copied ? '링크 복사됨' : '라이브러리 공유'}</span>
            </button>
          )}
        </div>

        {/* Sort selector */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-[#64748B] dark:text-[#A7A7A7]">정렬</span>
          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'default' | 'title' | 'year' | 'popular')
            }
            className="rounded-sm border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
          >
            <option value="default">담은 순서</option>
            <option value="title">도서명순</option>
            <option value="year">최신 발행순</option>
            <option value="popular">인기 대출순</option>
          </select>
        </div>
      </div>

      {confirmDeleteOpen && isOwner && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#C62828]/35 bg-[#C62828]/10 px-4 py-3 text-xs dark:border-red-500/30 dark:bg-red-500/15">
          <p className="font-semibold text-[#C62828] dark:text-red-200">
            정말 이 라이브러리를 삭제하시겠습니까? 담은 도서 목록과 다른 회원의 저장 내역이 함께 삭제됩니다.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={deletingLibrary}
              onClick={() => void handleDeleteLibrary()}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#C62828] px-4 py-1.5 font-bold text-white hover:opacity-90 disabled:opacity-50"
            >
              {deletingLibrary && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>삭제 확인</span>
            </button>
            <button
              type="button"
              disabled={deletingLibrary}
              onClick={() => setConfirmDeleteOpen(false)}
              className="rounded-sm border border-[#DDE4EC] bg-white px-4 py-1.5 font-semibold text-[#183B60] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
            >
              취소
            </button>
          </div>
        </div>
      )}

      {actionError && (
        <div className="flex items-start gap-2 rounded-sm border border-[#C62828]/30 bg-[#C62828]/10 px-4 py-2.5 text-xs font-medium text-[#C62828] dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Owner Quick Add Book Panel (Real TiDB Search) */}
      {isOwner && showAddBookPicker && (
        <div className="rounded-sm border border-[#DDE4EC] bg-white p-4 space-y-3 dark:border-white/10 dark:bg-[#1D1D1D]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
              중앙도서관 장서에서 도서 검색·추가
            </h3>
            <button
              type="button"
              onClick={() => setShowAddBookPicker(false)}
              className="text-xs text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
            >
              닫기
            </button>
          </div>

          <div className="flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 focus-within:border-[#006EB5] dark:border-white/15 dark:bg-[#252525]">
            <Search className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
            <input
              type="text"
              value={addBookQuery}
              onChange={(e) => setAddBookQuery(e.target.value)}
              placeholder="도서명, 작가명, ISBN13으로 검색..."
              className="w-full bg-transparent text-xs sm:text-sm text-[#212529] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
            />
            {addBookQuery && (
              <button
                type="button"
                onClick={() => setAddBookQuery('')}
                className="text-[#64748B] hover:text-[#183B60]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {searchingAddBooks ? (
            <div className="flex items-center gap-2 py-4 text-xs text-[#64748B] dark:text-[#A7A7A7]">
              <Loader2 className="h-4 w-4 animate-spin text-[#006EB5]" />
              <span>도서를 검색하는 중...</span>
            </div>
          ) : addBookCandidates.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#A7A7A7]">
              검색 조건에 맞는 도서가 없습니다.
            </p>
          ) : (
            <div className="grid max-h-60 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 overflow-y-auto library-scroll">
              {addBookCandidates.map((b) => {
                const alreadyIn = existingIsbns.has(b.isbn);
                const isAdding = addingIsbn === b.isbn;
                return (
                  <button
                    key={b.isbn}
                    type="button"
                    disabled={alreadyIn || Boolean(addingIsbn)}
                    onClick={() => void handleAddBook(b)}
                    className={`flex items-center justify-between rounded-sm border px-3 py-2 text-left transition-colors ${
                      alreadyIn
                        ? 'border-[#006EB5]/30 bg-[#EAF2F8] opacity-75 dark:border-[#C9F56A]/30 dark:bg-[#252525]'
                        : 'border-[#DDE4EC] bg-[#F5F7FA] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:hover:bg-[#323232]'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate text-xs font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                        {b.title}
                      </p>
                      <p className="truncate text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                        {b.authorNames.join(', ') || '저자 정보 없음'}
                      </p>
                    </div>
                    {isAdding ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#006EB5]" />
                    ) : alreadyIn ? (
                      <Check className="h-4 w-4 shrink-0 text-[#287A50] dark:text-[#C9F56A]" />
                    ) : (
                      <Plus className="h-4 w-4 shrink-0 text-[#006EB5] dark:text-[#C9F56A]" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Book List Table */}
      {sortedEntries.length === 0 ? (
        <div className="rounded-sm border border-[#DDE4EC] bg-white p-10 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
          아직 이 라이브러리에 담긴 도서가 없습니다.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-sm border border-[#DDE4EC] bg-white dark:border-white/10 dark:bg-[#1A1A1A]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#DDE4EC] text-xs font-semibold text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                  <th className="py-2.5 pl-3 pr-2 w-10">#</th>
                  <th className="py-2.5 px-2">도서명</th>
                  <th className="py-2.5 px-2 hidden sm:table-cell">출판사 · 분야</th>
                  <th className="py-2.5 px-2 hidden md:table-cell text-right">대출 수</th>
                  <th className="py-2.5 pl-2 pr-3 text-right">발행연도</th>
                  {isOwner && (
                    <th className="py-2.5 pr-3 text-right w-28">
                      {canReorder ? '순서 · 제거' : '제거'}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDE4EC] dark:divide-white/5">
                {sortedEntries.map((entry, idx) => {
                  const book = entry.book;
                  const isRemoving = removingIsbn === book.isbn;
                  return (
                    <tr
                      key={book.isbn}
                      onClick={() =>
                        onNavigate({ name: 'book', bookId: book.bookId, isbn: book.isbn })
                      }
                      className="group transition-colors hover:bg-[#EAF2F8]/60 dark:hover:bg-[#252525] cursor-pointer"
                    >
                      <td className="py-2.5 pl-3 pr-2 font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        {(bookPage - 1) * DETAIL_BOOKS_PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 shrink-0">
                            <BookCover book={book} compact />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                              {book.title}
                            </p>
                            <p className="truncate text-xs text-[#64748B] dark:text-[#A7A7A7]">
                              {book.authorNames.join(', ') || '저자 정보 없음'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 hidden sm:table-cell text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        {book.publisher || '출판사 미상'} · {book.kdcName}
                      </td>
                      <td className="py-2.5 px-2 hidden md:table-cell text-right font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        {book.loanCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 pl-2 pr-3 text-right font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        {book.publishYear ?? '-'}
                      </td>
                      {isOwner && (
                        <td
                          className="py-2.5 pr-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1">
                            {canReorder && (
                              <>
                                <button
                                  type="button"
                                  title="위로 이동"
                                  disabled={idx === 0 || reordering}
                                  onClick={() => void handleMoveBook(idx, -1)}
                                  className="rounded-sm p-1 text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#183B60] disabled:opacity-30 dark:text-[#A7A7A7] dark:hover:bg-white/10"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="아래로 이동"
                                  disabled={idx === sortedEntries.length - 1 || reordering}
                                  onClick={() => void handleMoveBook(idx, 1)}
                                  className="rounded-sm p-1 text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#183B60] disabled:opacity-30 dark:text-[#A7A7A7] dark:hover:bg-white/10"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              title="서재에서 제거"
                              disabled={isRemoving}
                              onClick={() => void handleRemoveBook(book)}
                              className="rounded-sm p-1.5 text-[#64748B] hover:bg-[#C62828]/10 hover:text-[#C62828] disabled:opacity-40 dark:text-[#A7A7A7] dark:hover:bg-white/10 dark:hover:text-[#F5F5F5]"
                            >
                              {isRemoving ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalBookPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                disabled={bookPage <= 1}
                onClick={() => setBookPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>이전</span>
              </button>
              <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                {bookPage} / {totalBookPages}
              </span>
              <button
                type="button"
                disabled={bookPage >= totalBookPages}
                onClick={() => setBookPage((p) => Math.min(totalBookPages, p + 1))}
                className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                <span>다음</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
