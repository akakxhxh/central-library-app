import React, { useState } from 'react';
import { Check, Lock, Globe, Plus, X } from 'lucide-react';
import { Book, LibraryCollection } from '../../types/library';
import { BookCover } from '../media/BookCover';

interface CreateLibraryModalProps {
  onClose: () => void;
  onCreate: (title: string, description: string, isPublic: boolean) => void;
}

export const CreateLibraryModal: React.FC<CreateLibraryModalProps> = ({
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreate(title.trim(), description.trim() || '나만의 도서 컬렉션', isPublic);
    onClose();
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

        <h2 className="text-xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
          새로운 라이브러리 생성
        </h2>
        <p className="mt-1 text-xs text-[#64748B] dark:text-[#A7A7A7]">
          주제별·분위기별로 책을 모아 나만의 서재를 만들어보세요.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
              서재 제목
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 비 오는 주말에 읽는 단편선"
              className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7] dark:focus:ring-[#C9F56A]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
              설명
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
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
              <button
                type="button"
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
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-sm font-medium text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={!title.trim()}
              className="rounded-full bg-[#006EB5] px-6 py-2 text-sm font-bold text-white disabled:opacity-40 hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
            >
              생성하기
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
  onClose: () => void;
  onToggleBookInLibrary: (libraryId: number, bookId: number) => void;
  onOpenCreateNew: () => void;
}

export const AddToLibraryModal: React.FC<AddToLibraryModalProps> = ({
  book,
  myLibraries,
  onClose,
  onToggleBookInLibrary,
  onOpenCreateNew,
}) => {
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
              {book.authorNames.join(', ')} · {book.kdcName}
            </p>
          </div>
        </div>

        <div className="mt-4 max-h-60 space-y-1.5 overflow-y-auto library-scroll">
          {myLibraries.map((lib) => {
            const exists = lib.bookIds.includes(book.bookId);
            return (
              <button
                key={lib.libraryId}
                type="button"
                onClick={() => onToggleBookInLibrary(lib.libraryId, book.bookId)}
                className="flex w-full items-center justify-between rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-3 text-left transition-colors hover:bg-[#EAF2F8] dark:border-white/5 dark:bg-[#252525] dark:hover:bg-[#303030]"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#212529] dark:text-[#F5F5F5]">
                    {lib.title}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] font-mono-num">
                    {lib.bookIds.length}권 · {lib.isPublic ? '공개' : '비공개'}
                  </p>
                </div>
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full ${
                    exists
                      ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                      : 'border border-[#DDE4EC] bg-white text-transparent dark:border-white/25 dark:bg-transparent'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[#DDE4EC] dark:border-white/10 pt-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCreateNew();
            }}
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
