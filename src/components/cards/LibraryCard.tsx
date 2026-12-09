import React from 'react';
import { ArrowUpRight, Lock } from 'lucide-react';
import { Book, LibraryCollection } from '../../types/library';
import { LibraryCover } from '../media/LibraryCover';

interface LibraryCardProps {
  library: LibraryCollection;
  books: Book[];
  onSelect: (libraryId: string) => void;
}

export const LibraryCard: React.FC<LibraryCardProps> = ({
  library,
  books,
  onSelect,
}) => {
  const bookCount = library.bookCount ?? library.bookIds.length;

  return (
    <div
      onClick={() => onSelect(library.libraryId)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(library.libraryId);
        }
      }}
      className="group relative flex flex-col rounded-xl border border-[#DDE4EC] bg-white p-3.5 transition-all duration-200 hover:border-[#006EB5]/40 hover:bg-[#F5F7FA] hover:shadow-md cursor-pointer focus-visible:outline-2 focus-visible:outline-[#006EB5] dark:border-white/5 dark:bg-[#181818] dark:hover:border-white/15 dark:hover:bg-[#252525] dark:focus-visible:outline-[#C9F56A]"
    >
      <div className="relative mb-3 w-full">
        <LibraryCover library={library} books={books} />
        <span className="absolute bottom-2.5 right-2.5 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full bg-[#006EB5] text-white opacity-0 shadow-md transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 dark:bg-[#C9F56A] dark:text-[#080808]">
          <ArrowUpRight className="h-5 w-5" />
        </span>
      </div>

      <h3 className="text-[15px] font-bold text-[#212529] dark:text-[#F5F5F5] line-clamp-1">
        {library.title}
      </h3>
      <p className="mt-1 min-h-[2.25em] text-[13px] text-[#64748B] dark:text-[#A7A7A7] line-clamp-2 leading-snug">
        {library.description || '설명이 등록되지 않은 서재입니다.'}
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[#64748B] dark:text-[#A7A7A7]/80">
        <span className="truncate max-w-[100px]">{library.ownerNickname}</span>
        {library.isDemoVirtualUser && (
          <span className="text-[11px] text-[#64748B]/80 dark:text-[#A7A7A7]/70">
            (시연)
          </span>
        )}
        <span aria-hidden="true">·</span>
        <span className="font-mono-num">{bookCount}권</span>
        {!library.isPublic && (
          <>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-0.5 text-[11px] text-[#183B60] dark:text-[#C9F56A]">
              <Lock className="h-3 w-3" />
              비공개
            </span>
          </>
        )}
        {library.saveCount > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">저장 {library.saveCount.toLocaleString()}</span>
          </>
        )}
      </div>
    </div>
  );
};
