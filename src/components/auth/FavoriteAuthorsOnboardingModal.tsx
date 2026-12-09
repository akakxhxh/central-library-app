import React, { useEffect, useState } from 'react';
import { Check, Loader2, LogOut, Search, Sparkles, X } from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand';
import {
  fetchAuthorsApi,
  getFriendlyApiErrorMessage,
} from '../../services/libraryService';
import { Author, MemberProfile } from '../../types/library';
import { CentralLibraryMark } from '../layout/TopHeader';
import { AuthorAvatar } from '../media/AuthorAvatar';

interface FavoriteAuthorsOnboardingModalProps {
  currentUser: MemberProfile;
  onComplete: (authorIds: number[]) => Promise<void>;
  onSkip: () => Promise<void>;
  onLogout: () => Promise<void>;
}

const MAX_FAVORITE_AUTHORS = 3;

export const FavoriteAuthorsOnboardingModal: React.FC<
  FavoriteAuthorsOnboardingModalProps
> = ({ currentUser, onComplete, onSkip, onLogout }) => {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [authors, setAuthors] = useState<Author[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [selectedAuthors, setSelectedAuthors] = useState<Author[]>(
    currentUser.favoriteAuthors ?? []
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFetchError(null);

    fetchAuthorsApi(
      {
        q: debouncedQuery || undefined,
        sort: 'loans',
        page: 1,
        limit: 18,
      },
      controller.signal
    )
      .then((res) => {
        setAuthors(res.items);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setFetchError(getFriendlyApiErrorMessage(err));
        setAuthors([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [debouncedQuery, reloadNonce]);

  const getCanonicalId = (author: Author) =>
    author.canonicalAuthorId ?? author.authorId;

  const isAuthorSelected = (author: Author) => {
    const targetId = getCanonicalId(author);
    return selectedAuthors.some((item) => getCanonicalId(item) === targetId);
  };

  const toggleAuthor = (author: Author) => {
    setSubmitError(null);
    const targetId = getCanonicalId(author);
    setSelectedAuthors((prev) => {
      if (prev.some((item) => getCanonicalId(item) === targetId)) {
        return prev.filter((item) => getCanonicalId(item) !== targetId);
      }
      if (prev.length >= MAX_FAVORITE_AUTHORS) {
        return prev;
      }
      return [...prev, { ...author, authorId: targetId, canonicalAuthorId: targetId }];
    });
  };

  const handleConfirm = async () => {
    setSubmitError(null);
    setSubmitting(true);
    try {
      const ids = selectedAuthors.map((a) => getCanonicalId(a));
      await onComplete(ids);
    } catch (err) {
      setSubmitError(getFriendlyApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkip = async () => {
    setSubmitError(null);
    setSubmitting(true);
    try {
      await onSkip();
    } catch (err) {
      setSubmitError(getFriendlyApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#183B60]/55 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto dark:bg-black/85">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="favorite-authors-onboarding-title"
        className="relative w-full max-w-3xl rounded-xl border border-[#DDE4EC] bg-white p-5 sm:p-7 shadow-2xl my-auto dark:border-white/10 dark:bg-[#141414]"
      >
        {/* Top Brand & Logout Escape */}
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-[#DDE4EC] pb-3.5 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <CentralLibraryMark className="h-8 w-8" />
            <div>
              <p className="text-sm font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                {BRAND_CONFIG.name} · 선호 작가 온보딩
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                {currentUser.nickname}님 ({currentUser.email})
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void onLogout()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-1.5 text-xs font-semibold text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#183B60] disabled:opacity-50 dark:border-white/10 dark:bg-[#222222] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>로그아웃</span>
          </button>
        </div>

        {/* Heading & Counter */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>맞춤형 독서 환경 설정</span>
            </div>
            <h2
              id="favorite-authors-onboarding-title"
              className="mt-1 text-xl sm:text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]"
            >
              어떤 작가를 좋아하시나요?
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#64748B] dark:text-[#A7A7A7]">
              좋아하는 작가를 최대 3명 선택해 주세요.
            </p>
          </div>

          <div className="self-start sm:self-auto rounded-lg border border-[#006EB5]/25 bg-[#EAF2F8] px-3.5 py-2 text-xs font-bold text-[#006EB5] font-mono-num dark:border-[#C9F56A]/30 dark:bg-[#222222] dark:text-[#C9F56A]">
            선택한 작가 {selectedAuthors.length}/{MAX_FAVORITE_AUTHORS}
          </div>
        </div>

        {/* Selected Authors Summary */}
        {selectedAuthors.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] p-2.5 dark:border-white/10 dark:bg-[#1B1B1B]">
            <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#A7A7A7] px-1">
              선택됨:
            </span>
            {selectedAuthors.map((author) => {
              const cid = getCanonicalId(author);
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => toggleAuthor(author)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#006EB5]/35 bg-white px-2.5 py-1 text-xs font-bold text-[#183B60] hover:bg-[#EAF2F8] dark:border-[#C9F56A]/40 dark:bg-[#252525] dark:text-[#F5F5F5]"
                >
                  <span>{author.name}</span>
                  <X className="h-3 w-3 text-[#64748B] dark:text-[#A7A7A7]" />
                </button>
              );
            })}
          </div>
        )}

        {/* Search Input */}
        <div className="mb-4 flex items-center gap-2 rounded-full border-2 border-[#006EB5]/35 bg-[#F5F7FA] px-4 py-2.5 focus-within:border-[#006EB5] dark:border-white/15 dark:bg-[#222222] dark:focus-within:border-[#C9F56A]">
          <Search className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="좋아하는 작가 이름으로 검색하세요 (예: 한강, 김영하, 무라카미 하루키)"
            className="w-full bg-transparent text-sm text-[#212529] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
              aria-label="검색어 지우기"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Author Selection Grid */}
        <div className="min-h-[260px] max-h-[340px] overflow-y-auto library-scroll pr-1">
          {loading ? (
            <div className="flex h-[260px] flex-col items-center justify-center gap-2 text-xs text-[#64748B] dark:text-[#A7A7A7]">
              <Loader2 className="h-6 w-6 animate-spin text-[#006EB5] dark:text-[#C9F56A]" />
              <span>작가 목록을 불러오는 중입니다...</span>
            </div>
          ) : fetchError ? (
            <div className="flex h-[260px] flex-col items-center justify-center gap-3 rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] p-6 text-center dark:border-white/10 dark:bg-[#1E1E1E]">
              <p className="text-xs text-[#C62828] dark:text-[#F87171]">{fetchError}</p>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="rounded-full bg-[#006EB5] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808]"
              >
                다시 불러오기
              </button>
            </div>
          ) : authors.length === 0 ? (
            <div className="flex h-[260px] flex-col items-center justify-center gap-2 rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] p-6 text-center text-xs text-[#64748B] dark:border-white/10 dark:bg-[#1E1E1E] dark:text-[#A7A7A7]">
              <p>‘{debouncedQuery}’에 해당하는 작가를 찾지 못했습니다.</p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-xs font-semibold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
              >
                인기 작가 목록 보기
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {authors.map((author) => {
                const selected = isAuthorSelected(author);
                const limitReached =
                  !selected && selectedAuthors.length >= MAX_FAVORITE_AUTHORS;
                return (
                  <button
                    key={getCanonicalId(author)}
                    type="button"
                    disabled={limitReached}
                    onClick={() => toggleAuthor(author)}
                    className={`relative flex flex-col items-center rounded-lg border p-3 text-center transition-colors ${
                      selected
                        ? 'border-[#006EB5] bg-[#D5E7F5] ring-2 ring-[#006EB5] dark:border-transparent dark:bg-[#2A2A2A] dark:ring-[#C9F56A]'
                        : limitReached
                          ? 'border-[#DDE4EC] bg-[#F5F7FA]/60 opacity-50 cursor-not-allowed dark:border-white/5 dark:bg-[#1A1A1A]'
                          : 'border-[#DDE4EC] bg-[#F5F7FA] hover:bg-[#EAF2F8] dark:border-white/5 dark:bg-[#202020] dark:hover:bg-[#282828]'
                    }`}
                  >
                    <div className="w-14 h-14 mb-2">
                      <AuthorAvatar author={author} textClass="text-lg" />
                    </div>
                    <span className="text-xs font-bold text-[#183B60] dark:text-[#F5F5F5] line-clamp-1">
                      {author.name}
                    </span>
                    <span className="mt-0.5 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                      도서 {(author.bookCount ?? 0).toLocaleString()}종
                    </span>
                    {selected && (
                      <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {submitError && (
          <p className="mt-3 rounded-lg border border-[#C62828]/30 bg-[#C62828]/5 px-3 py-2 text-xs font-medium text-[#C62828] dark:border-[#F87171]/30 dark:bg-[#F87171]/10 dark:text-[#F87171]">
            {submitError}
          </p>
        )}

        {/* Footer Actions */}
        <div className="mt-5 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 border-t border-[#DDE4EC] pt-4 dark:border-white/10">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSkip()}
            className="rounded-full border border-[#DDE4EC] bg-white px-5 py-2.5 text-xs font-semibold text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#183B60] disabled:opacity-50 dark:border-white/10 dark:bg-[#202020] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
          >
            건너뛰기
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConfirm()}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#006EB5] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#183B60] disabled:opacity-50 dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              선택 완료 ({selectedAuthors.length}/{MAX_FAVORITE_AUTHORS})
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
