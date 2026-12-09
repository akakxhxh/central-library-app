import React from 'react';
import { BookOpen } from 'lucide-react';
import { Book, LibraryCollection } from '../../types/library';
import { BookCover } from './BookCover';

interface LibraryCoverProps {
  library: LibraryCollection;
  books: Book[];
  className?: string;
}

export const LibraryCover: React.FC<LibraryCoverProps> = ({
  library,
  books,
  className = '',
}) => {
  const libraryBooks =
    library.previewBooks !== undefined
      ? library.previewBooks
      : library.bookIds
          .map((id) => books.find((b) => b.bookId === id))
          .filter((b): b is Book => Boolean(b));

  const totalBookCount = library.bookCount ?? libraryBooks.length;

  // Editorial chart-style cover (like Spotify Top 50 / Global Charts reference)
  if (library.curatorTag && library.accentColor) {
    return (
      <div
        className={`relative aspect-square w-full overflow-hidden rounded-lg p-4 flex flex-col justify-between select-none ${className}`}
        style={{
          backgroundColor: library.accentColor,
          backgroundImage:
            'linear-gradient(155deg, rgba(255,255,255,0.14) 0%, rgba(0,0,0,0.32) 100%)',
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-wide text-white/85">
            중앙도서관 큐레이션
          </span>
          <span className="font-mono-num text-[11px] text-white/75">
            {totalBookCount}권
          </span>
        </div>

        <div className="my-auto">
          <p className="text-xl font-extrabold leading-tight tracking-tight text-white break-keep">
            {library.curatorTag}
          </p>
          <p className="mt-1 text-xs text-white/75 line-clamp-1">
            {library.title}
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-white/20 pt-2">
          <span className="text-[11px] font-medium text-white/90">
            {library.ownerNickname}
          </span>
          <span className="text-[11px] font-semibold text-[#E0F2FE]">
            차트 보기
          </span>
        </div>
      </div>
    );
  }

  // 0 books -> Default library artwork
  if (libraryBooks.length === 0) {
    return (
      <div
        className={`relative aspect-square w-full overflow-hidden rounded-lg border border-[#DDE4EC] bg-[#EAF2F8] flex flex-col items-center justify-center gap-2 dark:border-white/10 dark:bg-[#252525] ${className}`}
      >
        <BookOpen className="h-9 w-9 text-[#006EB5] dark:text-[#A7A7A7]" />
        <span className="text-xs font-medium text-[#64748B] dark:text-[#A7A7A7]">빈 서재</span>
      </div>
    );
  }

  // 1 book -> Single cover centered
  if (libraryBooks.length === 1) {
    return (
      <div
        className={`relative aspect-square w-full overflow-hidden rounded-lg border border-[#DDE4EC] bg-[#EAF2F8] flex items-center justify-center p-4 dark:border-white/10 dark:bg-[#1C1C1C] ${className}`}
      >
        <div className="w-3/5 shadow-lg">
          <BookCover book={libraryBooks[0]} compact />
        </div>
      </div>
    );
  }

  // 2 books -> 2-split vertical layout
  if (libraryBooks.length === 2) {
    return (
      <div
        className={`relative aspect-square w-full overflow-hidden rounded-lg border border-[#DDE4EC] bg-[#EAF2F8] grid grid-cols-2 gap-1 p-1.5 dark:border-white/10 dark:bg-[#1A1A1A] ${className}`}
      >
        {libraryBooks.slice(0, 2).map((b) => (
          <div
            key={b.isbn || b.bookId}
            className="h-full overflow-hidden rounded-[4px] flex items-center justify-center bg-white/90 dark:bg-[#111111] p-1.5"
          >
            <BookCover book={b} compact />
          </div>
        ))}
      </div>
    );
  }

  // 3 books -> 1 large left + 2 stacked right
  if (libraryBooks.length === 3) {
    return (
      <div
        className={`relative aspect-square w-full overflow-hidden rounded-lg border border-[#DDE4EC] bg-[#EAF2F8] grid grid-cols-2 gap-1 p-1.5 dark:border-white/10 dark:bg-[#1A1A1A] ${className}`}
      >
        <div className="h-full overflow-hidden rounded-[4px] bg-white/90 dark:bg-[#111111] flex items-center justify-center p-1.5">
          <BookCover book={libraryBooks[0]} compact />
        </div>
        <div className="grid grid-rows-2 gap-1 h-full">
          {libraryBooks.slice(1, 3).map((b) => (
            <div
              key={b.isbn || b.bookId}
              className="overflow-hidden rounded-[4px] bg-white/90 dark:bg-[#111111] flex items-center justify-center p-1"
            >
              <div className="w-3/5">
                <BookCover book={b} compact />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 4 or more books -> 2x2 collage of top 4 books
  return (
    <div
      className={`relative aspect-square w-full overflow-hidden rounded-lg border border-[#DDE4EC] bg-[#EAF2F8] grid grid-cols-2 grid-rows-2 gap-1 p-1.5 dark:border-white/10 dark:bg-[#1A1A1A] ${className}`}
    >
      {libraryBooks.slice(0, 4).map((b) => (
        <div
          key={b.isbn || b.bookId}
          className="overflow-hidden rounded-[4px] bg-white/90 dark:bg-[#111111] flex items-center justify-center p-1"
        >
          <div className="w-[62%]">
            <BookCover book={b} compact />
          </div>
        </div>
      ))}
    </div>
  );
};
