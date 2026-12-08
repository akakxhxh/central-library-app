import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export const BookGridSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <div
    className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4"
    aria-label="도서 목록 불러오는 중"
  >
    {Array.from({ length: count }, (_, idx) => (
      <div
        key={idx}
        className="flex flex-col rounded-xl border border-[#DDE4EC] bg-white p-3.5 dark:border-white/5 dark:bg-[#181818] animate-pulse"
      >
        <div className="mb-3 aspect-[2/3] w-full rounded-[6px] bg-[#EAF2F8] dark:bg-[#252525]" />
        <div className="h-4 w-4/5 rounded bg-[#EAF2F8] dark:bg-[#252525]" />
        <div className="mt-2 h-3.5 w-3/5 rounded bg-[#F5F7FA] dark:bg-[#222222]" />
        <div className="mt-2 h-3 w-1/2 rounded bg-[#F5F7FA] dark:bg-[#222222]" />
      </div>
    ))}
  </div>
);

export const AuthorGridSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <div
    className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4"
    aria-label="작가 목록 불러오는 중"
  >
    {Array.from({ length: count }, (_, idx) => (
      <div
        key={idx}
        className="flex flex-col rounded-xl border border-[#DDE4EC] bg-white p-3.5 dark:border-white/5 dark:bg-[#181818] animate-pulse"
      >
        <div className="mb-3 aspect-square w-full rounded-full bg-[#EAF2F8] dark:bg-[#252525]" />
        <div className="h-4 w-2/3 rounded bg-[#EAF2F8] dark:bg-[#252525]" />
        <div className="mt-2 h-3.5 w-4/5 rounded bg-[#F5F7FA] dark:bg-[#222222]" />
      </div>
    ))}
  </div>
);

export const DetailPageSkeleton: React.FC = () => (
  <div className="space-y-8 pb-12 animate-pulse" aria-label="상세 정보 불러오는 중">
    <div className="h-4 w-28 rounded bg-[#EAF2F8] dark:bg-[#252525]" />
    <div className="flex flex-col md:flex-row gap-8 items-start rounded-xl border border-[#DDE4EC] bg-white p-6 sm:p-8 dark:border-white/5 dark:bg-[#1C1C1C]">
      <div className="aspect-[2/3] w-44 sm:w-52 shrink-0 rounded-[6px] bg-[#EAF2F8] dark:bg-[#252525]" />
      <div className="flex-1 w-full space-y-4">
        <div className="h-4 w-48 rounded bg-[#EAF2F8] dark:bg-[#252525]" />
        <div className="h-9 w-3/4 rounded bg-[#EAF2F8] dark:bg-[#252525]" />
        <div className="flex gap-2">
          <div className="h-8 w-24 rounded-full bg-[#F5F7FA] dark:bg-[#222222]" />
          <div className="h-8 w-24 rounded-full bg-[#F5F7FA] dark:bg-[#222222]" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-[#DDE4EC] dark:border-white/10">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="space-y-1.5">
              <div className="h-3 w-12 rounded bg-[#F5F7FA] dark:bg-[#222222]" />
              <div className="h-4 w-20 rounded bg-[#EAF2F8] dark:bg-[#252525]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);

interface CatalogErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export const CatalogErrorState: React.FC<CatalogErrorStateProps> = ({
  message,
  onRetry,
}) => (
  <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-6 sm:p-8 text-center space-y-3 dark:border-white/10 dark:bg-[#1A1A1A]">
    <AlertCircle className="mx-auto h-7 w-7 text-[#006EB5] dark:text-[#C9F56A]" />
    <p className="text-sm font-semibold text-[#183B60] dark:text-[#F5F5F5]">
      {message}
    </p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 rounded-full bg-[#006EB5] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        <span>다시 시도</span>
      </button>
    )}
  </div>
);
