import React, { useCallback, useEffect, useRef, useState } from 'react';
import { KDC_COLOR_MAP } from '../../data/mockData';
import {
  BookCoverInfo,
  fetchBookCoverInfo,
  getCachedBookCoverSync,
  handleBookCoverLoadError,
  isbnToNumericId,
  normalizeCoverIsbn13,
} from '../../services/libraryService';
import { Book } from '../../types/library';

interface BookCoverProps {
  book: Book;
  className?: string;
  compact?: boolean;
  priority?: boolean;
  onCoverResolved?: (info: BookCoverInfo) => void;
}

export const BookCover: React.FC<BookCoverProps> = ({
  book,
  className = '',
  compact = false,
  priority = false,
  onCoverResolved,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const onCoverResolvedRef = useRef(onCoverResolved);
  onCoverResolvedRef.current = onCoverResolved;

  const isbn13 = normalizeCoverIsbn13(book.isbn);
  const prevIsbnRef = useRef<string>(isbn13);

  const [inView, setInView] = useState<boolean>(
    () => Boolean(priority) || typeof IntersectionObserver === 'undefined'
  );
  const [coverInfo, setCoverInfo] = useState<BookCoverInfo | null>(() =>
    getCachedBookCoverSync(book.isbn)
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [imgLoaded, setImgLoaded] = useState<boolean>(false);

  // Reset state only when the actual ISBN changes (avoid wiping imgLoaded on initial mount)
  useEffect(() => {
    if (prevIsbnRef.current === isbn13) {
      if (priority || typeof IntersectionObserver === 'undefined') {
        setInView(true);
      }
      return;
    }
    prevIsbnRef.current = isbn13;
    const syncCached = getCachedBookCoverSync(isbn13);
    setCoverInfo(syncCached);
    setImgLoaded(false);
    setLoading(false);
    if (priority || typeof IntersectionObserver === 'undefined') {
      setInView(true);
    }
  }, [isbn13, priority]);

  // Lazy-load trigger via IntersectionObserver so only visible/near-viewport covers query the API
  useEffect(() => {
    if (inView || priority || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px 0px', threshold: 0.01 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [inView, priority, isbn13]);

  // Fetch cover metadata once visible (shared cache + deduplication + rate limiting in libraryService)
  useEffect(() => {
    if (!inView) return;

    const existing = getCachedBookCoverSync(isbn13);
    if (existing) {
      setCoverInfo(existing);
      return;
    }

    let cancelled = false;
    setLoading(true);

    fetchBookCoverInfo(isbn13)
      .then((info) => {
        if (cancelled) return;
        setCoverInfo(info);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [inView, isbn13]);

  const activeUrl = coverInfo?.coverUrl ?? null;

  const handleImageError = useCallback(async () => {
    if (!activeUrl || !coverInfo) return;
    setImgLoaded(false);
    const nextInfo = await handleBookCoverLoadError(
      isbn13,
      activeUrl,
      coverInfo.source
    );
    setCoverInfo(nextInfo);
  }, [activeUrl, coverInfo, isbn13]);

  // Sync cached browser images whose load already completed synchronously on mount
  useEffect(() => {
    if (!activeUrl) {
      setImgLoaded(false);
      return;
    }
    const imgEl = imgRef.current;
    if (imgEl && imgEl.complete) {
      if (imgEl.naturalWidth > 0) {
        setImgLoaded(true);
      } else {
        void handleImageError();
      }
    }
  }, [activeUrl, handleImageError]);

  // Emit resolved source attribution only when it matches what is actually displayed
  useEffect(() => {
    if (!coverInfo) return;
    if (coverInfo.coverUrl && coverInfo.source !== 'fallback') {
      if (imgLoaded) {
        onCoverResolvedRef.current?.(coverInfo);
      }
      return;
    }
    onCoverResolvedRef.current?.({
      isbn13: coverInfo.isbn13,
      coverUrl: null,
      source: 'fallback',
      sourceUrl: null,
    });
  }, [coverInfo, imgLoaded]);

  const baseColor = (book.kdcCode && KDC_COLOR_MAP[book.kdcCode]) || '#D5E7F5';
  const patternSeed = book.isbn ? isbnToNumericId(book.isbn) : book.bookId;
  const patternVariant = Math.abs(patternSeed) % 5;

  return (
    <div
      ref={containerRef}
      className={`relative aspect-[2/3] w-full overflow-hidden rounded-[2px] border border-black/10 dark:border-white/10 select-none ${
        activeUrl && imgLoaded ? 'bg-[#F4F6F9] dark:bg-[#1E1E1E]' : ''
      } ${className}`}
      style={activeUrl && imgLoaded ? undefined : { backgroundColor: baseColor }}
    >
      {/* KDC typographic graphic fallback cover (also shown cleanly while cover image loads) */}
      {(!activeUrl || !imgLoaded) && (
        <>
          <svg
            viewBox="0 0 200 300"
            className="absolute inset-0 h-full w-full"
            aria-hidden="true"
            preserveAspectRatio="none"
          >
            <rect x="0" y="0" width="12" height="300" fill="rgba(8,8,8,0.12)" />
            <line
              x1="12"
              y1="0"
              x2="12"
              y2="300"
              stroke="rgba(255,255,255,0.25)"
              strokeWidth="1"
            />

            {patternVariant === 0 && (
              <>
                <circle cx="145" cy="215" r="78" fill="rgba(8,8,8,0.09)" />
                <circle
                  cx="145"
                  cy="215"
                  r="46"
                  fill="none"
                  stroke="rgba(8,8,8,0.18)"
                  strokeWidth="1.5"
                />
              </>
            )}
            {patternVariant === 1 && (
              <>
                <rect
                  x="28"
                  y="160"
                  width="144"
                  height="112"
                  fill="rgba(8,8,8,0.08)"
                />
                <path
                  d="M28 272 L172 160"
                  stroke="rgba(8,8,8,0.16)"
                  strokeWidth="1.5"
                />
              </>
            )}
            {patternVariant === 2 && (
              <>
                <path
                  d="M12 195 Q106 140 200 195 L200 300 L12 300 Z"
                  fill="rgba(8,8,8,0.09)"
                />
                <circle cx="155" cy="64" r="20" fill="rgba(8,8,8,0.1)" />
              </>
            )}
            {patternVariant === 3 && (
              <>
                <rect
                  x="26"
                  y="170"
                  width="24"
                  height="100"
                  fill="rgba(8,8,8,0.11)"
                />
                <rect
                  x="58"
                  y="190"
                  width="24"
                  height="80"
                  fill="rgba(8,8,8,0.07)"
                />
                <rect
                  x="90"
                  y="150"
                  width="24"
                  height="120"
                  fill="rgba(8,8,8,0.13)"
                />
                <rect
                  x="122"
                  y="210"
                  width="52"
                  height="60"
                  fill="rgba(8,8,8,0.06)"
                />
              </>
            )}
            {patternVariant === 4 && (
              <>
                <circle
                  cx="106"
                  cy="208"
                  r="64"
                  fill="none"
                  stroke="rgba(8,8,8,0.14)"
                  strokeWidth="18"
                />
                <rect
                  x="26"
                  y="26"
                  width="148"
                  height="2"
                  fill="rgba(8,8,8,0.18)"
                />
              </>
            )}
          </svg>

          <div
            className={`relative z-10 flex h-full flex-col justify-between text-[#111111] ${
              compact ? 'p-2.5 pl-3.5' : 'p-4 pl-5'
            }`}
          >
            <div className="space-y-1">
              <p
                className={`font-mono-num uppercase tracking-wider text-[#111111]/65 ${
                  compact ? 'text-[9px]' : 'text-[10px]'
                }`}
              >
                {book.kdcCode ? `KDC ${book.kdcCode}` : '중앙도서관'}
              </p>
              <h4
                className={`font-bold leading-snug tracking-tight text-[#111111] break-keep line-clamp-3 ${
                  compact ? 'text-[11px]' : 'text-[15px]'
                }`}
              >
                {book.title}
              </h4>
            </div>

            <div className="border-t border-[#111111]/15 pt-1.5">
              <p
                className={`truncate font-medium text-[#111111]/80 ${
                  compact ? 'text-[9px]' : 'text-[11px]'
                }`}
              >
                {book.authorNames.length > 0
                  ? book.authorNames.join(', ')
                  : '저자 정보 없음'}
              </p>
              {!compact && book.publisher && (
                <p className="truncate text-[10px] text-[#111111]/55">
                  {book.publisher}
                </p>
              )}
            </div>
          </div>

          {/* Subtle shimmer overlay while real cover API or image is actively loading */}
          {(loading || (activeUrl && !imgLoaded)) && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-15 animate-pulse bg-white/25 dark:bg-black/15"
            />
          )}
        </>
      )}

      {/* Real book cover image preserving original aspect ratio without clipping/distortion */}
      {activeUrl && (
        <img
          key={activeUrl}
          ref={imgRef}
          src={activeUrl}
          alt={`${book.title} 표지`}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setImgLoaded(true)}
          onError={handleImageError}
          className={`absolute inset-0 z-20 h-full w-full object-contain transition-opacity duration-200 ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
};
