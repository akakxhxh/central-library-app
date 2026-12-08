import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Author } from '../../types/library';
import { AuthorAvatar } from '../media/AuthorAvatar';

interface AuthorCardProps {
  author: Author;
  onSelect: (authorId: number) => void;
}

export const AuthorCard: React.FC<AuthorCardProps> = ({ author, onSelect }) => {
  const subtitle =
    author.bookCount !== undefined
      ? `등록 도서 ${author.bookCount.toLocaleString()}종${
          author.totalLoans !== undefined
            ? ` · 대출 ${author.totalLoans.toLocaleString()}회`
            : ''
        }`
      : author.monthlyReaders !== undefined
        ? `작가 · 월간 독자 ${author.monthlyReaders.toLocaleString()}명`
        : '중앙도서관 등록 작가';

  return (
    <div
      onClick={() => onSelect(author.authorId)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(author.authorId);
        }
      }}
      className="group relative flex flex-col rounded-xl border border-[#DDE4EC] bg-white p-3.5 transition-all duration-200 hover:border-[#006EB5]/40 hover:bg-[#F5F7FA] hover:shadow-md cursor-pointer focus-visible:outline-2 focus-visible:outline-[#006EB5] dark:border-white/5 dark:bg-[#181818] dark:hover:border-white/15 dark:hover:bg-[#252525] dark:focus-visible:outline-[#C9F56A]"
    >
      <div className="relative mb-3 w-full">
        <AuthorAvatar author={author} />
        <span className="absolute bottom-2 right-2 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full bg-[#006EB5] text-white opacity-0 shadow-md transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 dark:bg-[#C9F56A] dark:text-[#080808]">
          <ArrowUpRight className="h-5 w-5" />
        </span>
      </div>

      <h3 className="text-[15px] font-bold text-[#212529] dark:text-[#F5F5F5] line-clamp-1">
        {author.name}
      </h3>
      <p className="mt-1 text-[13px] text-[#64748B] dark:text-[#A7A7A7] line-clamp-1 font-mono-num">
        {subtitle}
      </p>
    </div>
  );
};
