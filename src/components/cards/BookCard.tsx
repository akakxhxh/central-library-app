import React, { useEffect, useState } from 'react';
import { ArrowUpRight, BookmarkPlus } from 'lucide-react';
import {
  BookCoverSource,
  getBookCoverSourceLabel,
  getCachedBookCoverSync,
} from '../../services/libraryService';
import { Book } from '../../types/library';
import { BookCover } from '../media/BookCover';

interface BookCardProps {
  book: Book;
  onSelect: (bookId: number, isbn?: string) => void;
  onQuickAddLibrary?: (book: Book) => void;
  recommendationReason?: string;
}

export const BookCard: React.FC<BookCardProps> = ({
  book,
  onSelect,
  onQuickAddLibrary,
  recommendationReason,
}) => {
  const [coverSource, setCoverSource] = useState<BookCoverSource | null>(() => {
    const cached = getCachedBookCoverSync(book.isbn);
    return cached?.source === 'fallback' ? 'fallback' : null;
  });

  useEffect(() => {
    const cached = getCachedBookCoverSync(book.isbn);
    setCoverSource(cached?.source === 'fallback' ? 'fallback' : null);
  }, [book.isbn]);

  return (
    <div
      onClick={() => onSelect(book.bookId, book.isbn)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(book.bookId, book.isbn);
        }
      }}
      className="group relative flex flex-col rounded-sm border border-[#DDE4EC] bg-white p-3 transition-colors duration-150 hover:border-[#006EB5] hover:bg-[#F5F7FA] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#006EB5] dark:border-white/10 dark:bg-[#181818] dark:hover:border-[#7CC4FA]/50 dark:hover:bg-[#222222] dark:focus-visible:outline-[#7CC4FA]"
    >
      <div className="relative mb-3 w-full">
        <BookCover
          book={book}
          onCoverResolved={(info) => setCoverSource(info.source)}
        />
        {onQuickAddLibrary ? (
          <button
            type="button"
            title="내 라이브러리에 추가"
            onClick={(e) => {
              e.stopPropagation();
              onQuickAddLibrary(book);
            }}
            className="absolute bottom-2 right-2 z-30 flex h-9 w-9 items-center justify-center rounded-sm bg-[#006EB5] text-white opacity-0 transition-opacity duration-150 hover:bg-[#183B60] group-hover:opacity-100 focus-visible:opacity-100"
          >
            <BookmarkPlus className="h-4.5 w-4.5" />
          </button>
        ) : (
          <span className="absolute bottom-2 right-2 z-30 flex h-9 w-9 items-center justify-center rounded-sm bg-[#006EB5] text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100">
            <ArrowUpRight className="h-4.5 w-4.5" />
          </span>
        )}
      </div>

      <h3 className="text-[15px] font-bold text-[#183B60] dark:text-[#F5F5F5] line-clamp-1">
        {book.title}
      </h3>
      <p className="mt-1 text-[13px] text-[#334155] dark:text-[#A7A7A7] line-clamp-1">
        {book.authorNames.length > 0 ? book.authorNames.join(', ') : '저자 정보 없음'}
      </p>
      <div className="mt-1.5 flex items-center justify-between gap-1.5 text-[12px] text-[#64748B] dark:text-[#A7A7A7]/80">
        <div className="flex min-w-0 items-center gap-1.5 truncate">
          <span>{book.kdcName || '미분류'}</span>
          {book.publishYear !== null && book.publishYear !== undefined && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{book.publishYear}</span>
            </>
          )}
        </div>
        {coverSource && (
          <span className="shrink-0 text-[10px] text-[#64748B]/75 dark:text-[#A7A7A7]/65">
            {getBookCoverSourceLabel(coverSource)}
          </span>
        )}
      </div>
      {recommendationReason && (
        <p className="mt-2 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-2 py-1 text-[11px] font-medium text-[#183B60] line-clamp-2 dark:border-white/10 dark:bg-[#232323] dark:text-[#7CC4FA]">
          {recommendationReason}
        </p>
      )}
    </div>
  );
};
