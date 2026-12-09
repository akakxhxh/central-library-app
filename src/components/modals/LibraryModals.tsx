import React, { useState } from 'react';
import { AlertCircle, Check, Globe, Loader2, Lock, Plus, X } from 'lucide-react';
import { getFriendlyApiErrorMessage } from '../../services/libraryService';
import { Book, LibraryCollection } from '../../types/library';
import { BookCover } from '../media/BookCover';

interface CreateLibraryModalProps {
  initialBookTitle?: string;
  onClose: () => void;
  onCreate: (title: string, description: string, isPublic: boolean) => Promise<void>;
}

export const CreateLibraryModal: React.FC<CreateLibraryModalProps> = ({
  initialBookTitle,
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  // Default visibility MUST be private (is_public = false)
  const [isPublic, setIsPublic] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const trimmedTitle = title.trim();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedTitle) {
      setErrorMsg('라이브러리 제목을 입력해 주세요.');
      return;
    }
    if (trimmedTitle.length > 100) {
      setErrorMsg('라이브러리 제목은 최대 100자까지 입력할 수 있습니다.');
      return;
    }
    if (description.trim().length > 500) {
      setErrorMsg('라이브러리 설명은 최대 500자까지 입력할 수 있습니다.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onCreate(trimmedTitle, description.trim(), isPublic);
      onClose();
    } catch (err) {
      setErrorMsg(getFriendlyApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#183B60]/45 backdrop-blur-xs p-4 dark:bg-black/80">
      <div className="relative w-full max-w-md rounded-xl border border-[#DDE4EC] bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-[#141414]">
        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#183B60] disabled:opacity-40 dark:text-[#A7A7A7] dark:hover:bg-white/10 dark:hover:text-[#F5F5F5]"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 className="text-xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
          새로운 라이브러리 생성
        </h2>
        <p className="mt-1 text-xs text-[#64748B] dark:text-[#A7A7A7]">
          주제별·분위기별로 책을 모아 나만의 서재를 만들어보세요. 기본 설정은 비공개입니다.
        </p>

        {initialBookTitle && (
          <p className="mt-2.5 rounded-lg border border-[#006EB5]/25 bg-[#EAF2F8] px-3 py-2 text-xs font-medium text-[#183B60] dark:border-[#C9F56A]/25 dark:bg-[#222222] dark:text-[#E5E5E5]">
            생성 시 『{initialBookTitle}』 도서가 함께 등록됩니다.
          </p>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7]">
                서재 제목 <span className="text-[#C62828]">*</span>
              </label>
              <span className="font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                {trimmedTitle.length}/100
              </span>
            </div>
            <input
              type="text"
              required
              maxLength={100}
              disabled={submitting}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="예: 비 오는 주말에 읽는 단편선"
              className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7] dark:focus:ring-[#C9F56A]"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7]">
                설명 (선택)
              </label>
              <span className="font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                {description.trim().length}/500
              </span>
            </div>
            <textarea
              rows={3}
              maxLength={500}
              disabled={submitting}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="이 라이브러리에 담긴 도서들의 공통점이나 감상을 적어주세요."
              className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7] dark:focus:ring-[#C9F56A]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
              공개 설정
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setIsPublic(false)}
                className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-semibold transition-colors ${
                  !isPublic
                    ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                    : 'border border-[#DDE4EC] bg-[#F5F7FA] text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#303030]'
                }`}
              >
                <Lock className="h-4 w-4" />
                <span>비공개 서재</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setIsPublic(true)}
                className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-semibold transition-colors ${
                  isPublic
                    ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                    : 'border border-[#DDE4EC] bg-[#F5F7FA] text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#303030]'
                }`}
              >
                <Globe className="h-4 w-4" />
                <span>공개 라이브러리</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-[#C62828]/30 bg-[#C62828]/10 px-3 py-2 text-xs font-medium text-[#C62828] dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-full px-4 py-2 text-sm font-medium text-[#64748B] hover:text-[#183B60] disabled:opacity-40 dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submitting || !trimmedTitle}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#006EB5] px-6 py-2 text-sm font-bold text-white disabled:opacity-40 hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>생성하기</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface AddToLibraryModalProps {
  book: Book;
  myLibraries: LibraryCollection[];
  totalLibraries?: number;
  hasMoreLibraries?: boolean;
  loadingMoreLibraries?: boolean;
  onLoadMoreLibraries?: () => void;
  loadingLibraries?: boolean;
  onClose: () => void;
  onToggleBookInLibrary: (
    libraryId: string,
    book: Book,
    currentlyExists: boolean
  ) => Promise<void>;
  onOpenCreateNew: () => void;
}

export const AddToLibraryModal: React.FC<AddToLibraryModalProps> = ({
  book,
  myLibraries,
  totalLibraries,
  hasMoreLibraries = false,
  loadingMoreLibraries = false,
  onLoadMoreLibraries,
  loadingLibraries = false,
  onClose,
  onToggleBookInLibrary,
  onOpenCreateNew,
}) => {
  const [pendingLibId, setPendingLibId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleToggle = async (lib: LibraryCollection, exists: boolean) => {
    if (pendingLibId) return;
    setPendingLibId(lib.libraryId);
    setErrorMsg(null);
    try {
      await onToggleBookInLibrary(lib.libraryId, book, exists);
    } catch (err) {
      setErrorMsg(getFriendlyApiErrorMessage(err));
    } finally {
      setPendingLibId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#183B60]/45 backdrop-blur-xs p-4 dark:bg-black/80">
      <div className="relative w-full max-w-md rounded-xl border border-[#DDE4EC] bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-[#141414]">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:bg-white/10 dark:hover:text-[#F5F5F5]"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
          라이브러리에 추가
        </h2>

        <div className="mt-3 flex items-center gap-3 rounded-lg border border-[#DDE4EC] bg-[#EAF2F8] p-3 dark:border-white/5 dark:bg-[#202020]">
          <div className="w-10 shrink-0">
            <BookCover book={book} compact />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[#212529] dark:text-[#F5F5F5]">
              {book.title}
            </p>
            <p className="truncate text-xs text-[#64748B] dark:text-[#A7A7A7]">
              {book.authorNames.join(', ') || '저자 정보 없음'} · {book.kdcName}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#C62828]/30 bg-[#C62828]/10 px-3 py-2 text-xs font-medium text-[#C62828] dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="mt-4 max-h-60 space-y-1.5 overflow-y-auto library-scroll">
          {loadingLibraries ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#64748B] dark:text-[#A7A7A7]">
              <Loader2 className="h-4 w-4 animate-spin text-[#006EB5] dark:text-[#C9F56A]" />
              <span>내 서재 목록을 불러오는 중...</span>
            </div>
          ) : myLibraries.length === 0 ? (
            <div className="rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] p-5 text-center text-xs text-[#64748B] dark:border-white/5 dark:bg-[#202020] dark:text-[#A7A7A7]">
              아직 만든 라이브러리가 없습니다. 아래 ‘새 라이브러리 만들기’를 눌러 첫 서재를 만들고 이 책을 담아보세요.
            </div>
          ) : (
            <>
              {myLibraries.map((lib) => {
                const exists = lib.bookIsbns
                  ? lib.bookIsbns.includes(book.isbn)
                  : lib.bookIds.includes(book.bookId);
                const count = lib.bookCount ?? lib.bookIds.length;
                const isPending = pendingLibId === lib.libraryId;

                return (
                  <button
                    key={lib.libraryId}
                    type="button"
                    disabled={Boolean(pendingLibId)}
                    onClick={() => void handleToggle(lib, exists)}
                    className="flex w-full items-center justify-between rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-3 text-left transition-colors hover:bg-[#EAF2F8] disabled:opacity-60 dark:border-white/5 dark:bg-[#252525] dark:hover:bg-[#303030]"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="truncate text-sm font-semibold text-[#212529] dark:text-[#F5F5F5]">
                        {lib.title}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] font-mono-num">
                        {count}권 · {lib.isPublic ? '공개' : '비공개'}
                      </p>
                    </div>
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                        exists
                          ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                          : 'border border-[#DDE4EC] bg-white text-transparent dark:border-white/25 dark:bg-transparent'
                      }`}
                    >
                      {isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-current" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                    </span>
                  </button>
                );
              })}

              {hasMoreLibraries && onLoadMoreLibraries && (
                <button
                  type="button"
                  disabled={loadingMoreLibraries}
                  onClick={onLoadMoreLibraries}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#DDE4EC] bg-white px-4 py-2 text-xs font-semibold text-[#006EB5] hover:bg-[#EAF2F8] disabled:opacity-50 dark:border-white/10 dark:bg-[#202020] dark:text-[#C9F56A] dark:hover:bg-[#2B2B2B]"
                >
                  {loadingMoreLibraries && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    더 보기 ({myLibraries.length}/{(totalLibraries ?? myLibraries.length).toLocaleString()})
                  </span>
                </button>
              )}
            </>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[#DDE4EC] dark:border-white/10 pt-3">
          <button
            type="button"
            onClick={onOpenCreateNew}
            className="flex items-center gap-1.5 text-xs font-bold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
          >
            <Plus className="h-4 w-4" />
            <span>새 라이브러리 만들기</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#006EB5] px-5 py-2 text-xs font-bold text-white hover:bg-[#183B60] dark:bg-[#F5F5F5] dark:text-[#080808]"
          >
            완료
          </button>
        </div>
      </div>
    </div>
  );
};
