import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  LayoutGrid,
  Library,
  Loader2,
  MessageSquare,
  Play,
  RefreshCw,
  Repeat,
  Share2,
} from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import {
  AuthorProfileImageInfo,
  fetchAuthorProfileImage,
  fetchMyWrappedApi,
  getAuthorFallbackStyle,
  getAuthorProfileImageProxyUrl,
} from '../services/libraryService';
import {
  AppRoute,
  LibraryWrappedSummary,
  MemberProfile,
} from '../types/library';
import { AuthorAvatar } from '../components/media/AuthorAvatar';
import { BookCover } from '../components/media/BookCover';

interface LibraryWrappedPageProps {
  currentUser: MemberProfile | null;
  authLoading?: boolean;
  refreshSignal?: number;
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

function getKstCurrentYear(): number {
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
  }).format(new Date());
  const parsed = Number(formatted);
  return Number.isInteger(parsed) && parsed >= 2000 ? parsed : 2026;
}

type WrappedTopAuthorItem = LibraryWrappedSummary['authors']['topAuthors'][number];

interface ResolvedWrappedAuthorCanvasAsset {
  author: WrappedTopAuthorItem;
  img: HTMLImageElement | null;
  info: AuthorProfileImageInfo | null;
}

function fitCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

function wrapCanvasTextLinesNoEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const words = normalized.split(' ');
  const lines: string[] = [];
  let current = '';

  const pushWrappedLongWord = (word: string) => {
    let segment = '';
    for (const ch of Array.from(word)) {
      const next = `${segment}${ch}`;
      if (segment && ctx.measureText(next).width > maxWidth) {
        lines.push(segment);
        segment = ch;
      } else {
        segment = next;
      }
    }
    current = segment;
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      current = '';
    }

    if (ctx.measureText(word).width <= maxWidth) {
      current = word;
    } else {
      pushWrappedLongWord(word);
    }
  }

  if (current) {
    lines.push(current);
  }

  return lines;
}

function layoutWrappedHeadline(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): { fontSize: number; lineHeight: number; lines: string[] } {
  const candidateSizes = [34, 32, 30, 28, 26, 24];

  for (const fontSize of candidateSizes) {
    ctx.font = `bold ${fontSize}px sans-serif`;
    const lines = wrapCanvasTextLinesNoEllipsis(ctx, text, maxWidth);
    if (lines.length <= maxLines) {
      return {
        fontSize,
        lineHeight: Math.round(fontSize * 1.26),
        lines,
      };
    }
  }

  const fallbackFontSize = 24;
  ctx.font = `bold ${fallbackFontSize}px sans-serif`;
  const allLines = wrapCanvasTextLinesNoEllipsis(ctx, text, maxWidth);
  return {
    fontSize: fallbackFontSize,
    lineHeight: Math.round(fallbackFontSize * 1.25),
    lines: allLines.slice(0, maxLines),
  };
}

function normalizeAttributionArtist(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;

  let prev = '';
  while (prev !== cleaned) {
    prev = cleaned;
    cleaned = cleaned.replace(/^(.+?)\s+\1$/i, '$1').trim();
  }

  const parts = cleaned
    .split(/\s*[,;/]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length > 1) {
    const seen = new Set<string>();
    const uniqueParts: string[] = [];
    for (const part of parts) {
      const key = part.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        uniqueParts.push(part);
      }
    }
    cleaned = uniqueParts.join(', ');
  }

  return cleaned || null;
}

function loadSameOriginImage(
  src: string,
  timeoutMs = 8000
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;

    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);

    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        finish(img);
      } else {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = src;
  });
}

async function resolveWrappedAuthorCanvasAsset(
  author: WrappedTopAuthorItem
): Promise<ResolvedWrappedAuthorCanvasAsset> {
  try {
    const info = await fetchAuthorProfileImage(author.canonicalAuthorId);
    if (info.hasVerifiedImage && info.imageUrl) {
      const img = await loadSameOriginImage(
        getAuthorProfileImageProxyUrl(author.canonicalAuthorId)
      );
      if (img) {
        return { author, img, info };
      }
    }
  } catch {
    // Fall back to deterministic initial avatar when metadata or image loading fails
  }
  return { author, img: null, info: null };
}

interface DrawCircularAuthorAvatarOptions {
  borderColor?: string;
  borderWidth?: number;
  initialFontPx?: number;
  cropTopRatio?: number;
}

function drawCircularAuthorAvatarOnCanvas(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number,
  author: WrappedTopAuthorItem,
  img: HTMLImageElement | null,
  options?: DrawCircularAuthorAvatarOptions
) {
  const diameter = radius * 2;
  const x = centerX - radius;
  const y = centerY - radius;
  const borderWidth = options?.borderWidth ?? 1.5;

  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    ctx.fillStyle = '#252525';
    ctx.fillRect(x, y, diameter, diameter);

    // Match object-cover object-top crop so portraits remain centered without cutting heads
    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    const cropTopRatio = options?.cropTopRatio ?? 0.15;
    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;

    if (srcW > srcH) {
      sw = srcH;
      sx = (srcW - srcH) / 2;
    } else if (srcH > srcW) {
      sh = srcW;
      sy = Math.min((srcH - srcW) * cropTopRatio, srcH - srcW);
    }

    ctx.drawImage(img, sx, sy, sw, sh, x, y, diameter, diameter);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.strokeStyle = options?.borderColor ?? 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = borderWidth;
    ctx.stroke();
    ctx.restore();
    return;
  }

  const { color, initial } = getAuthorFallbackStyle({
    authorId: author.canonicalAuthorId,
    name: author.authorName,
    representativeColor: author.representativeColor,
  });

  ctx.fillStyle = color;
  ctx.fillRect(x, y, diameter, diameter);

  const highlight = ctx.createRadialGradient(
    x + diameter * 0.28,
    y + diameter * 0.24,
    Math.max(2, radius * 0.08),
    x + diameter * 0.28,
    y + diameter * 0.24,
    diameter * 0.6
  );
  highlight.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  highlight.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = highlight;
  ctx.fillRect(x, y, diameter, diameter);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.strokeStyle = options?.borderColor ?? 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = borderWidth;
  ctx.stroke();

  const initialFontPx = options?.initialFontPx ?? Math.max(14, Math.round(radius * 0.86));
  ctx.fillStyle = '#111111';
  ctx.font = `bold ${initialFontPx}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initial, centerX, centerY + Math.max(1, Math.round(radius * 0.04)));
  ctx.restore();
}

export const LibraryWrappedPage: React.FC<LibraryWrappedPageProps> = ({
  currentUser,
  authLoading = false,
  refreshSignal = 0,
  onNavigate,
  onOpenAuth,
}) => {
  const defaultYear = getKstCurrentYear();
  const [selectedYear, setSelectedYear] = useState<number>(defaultYear);
  const [summary, setSummary] = useState<LibraryWrappedSummary | null>(null);
  const [wrappedLoading, setWrappedLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [slideIndex, setSlideIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'story' | 'grid'>('story');
  const [shareCopied, setShareCopied] = useState(false);
  const [showAllBooks, setShowAllBooks] = useState(false);
  const [isDownloadingCard, setIsDownloadingCard] = useState(false);

  // Reset year & slide when active user logs out or switches
  useEffect(() => {
    setSummary(null);
    setErrorMsg(null);
    setSlideIndex(0);
    setShowAllBooks(false);
    setSelectedYear(getKstCurrentYear());
  }, [currentUser?.memberId]);

  useEffect(() => {
    if (authLoading) {
      return;
    }
    if (!currentUser) {
      setSummary(null);
      setErrorMsg(null);
      setWrappedLoading(false);
      return;
    }

    const controller = new AbortController();
    setWrappedLoading(true);
    setErrorMsg(null);

    fetchMyWrappedApi(selectedYear, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setSummary(data);
        setSlideIndex(0);
        setShowAllBooks(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setSummary(null);
        setErrorMsg(
          err instanceof Error
            ? err.message
            : '연말 독서 결산 데이터를 불러오는 중 오류가 발생했습니다.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setWrappedLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [authLoading, currentUser?.memberId, selectedYear, reloadTick, refreshSignal]);

  // Export clean Library Wrapped PNG summary card using native Canvas (strictly zero PII)
  const handleDownloadCard = async () => {
    if (!currentUser || !summary || !summary.hasActivity || isDownloadingCard) return;

    setIsDownloadingCard(true);
    try {
      const topAuthorsForCard = summary.authors.topAuthors.slice(0, 3);
      const resolvedAuthorAssets = await Promise.all(
        topAuthorsForCard.map((authorItem) => resolveWrappedAuthorCanvasAsset(authorItem))
      );

      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 1200;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#121212';
      ctx.fillRect(0, 0, 900, 1200);

      ctx.fillStyle = '#C9F56A';
      ctx.fillRect(0, 0, 900, 18);

      const heroAuthorAsset = resolvedAuthorAssets[0] ?? null;
      const heroCenterX = 730;
      const heroCenterY = 144;
      const heroRadius = 106;
      const heroHaloRadius = 116;

      if (heroAuthorAsset) {
        // Keep top-right visual contained above the y=270 stat row and aligned with the right card edge (x=836)
        ctx.fillStyle = '#1F1F1F';
        ctx.beginPath();
        ctx.arc(heroCenterX, heroCenterY, heroHaloRadius, 0, Math.PI * 2);
        ctx.fill();

        drawCircularAuthorAvatarOnCanvas(
          ctx,
          heroCenterX,
          heroCenterY,
          heroRadius,
          heroAuthorAsset.author,
          heroAuthorAsset.img,
          {
            borderColor: 'rgba(201, 245, 106, 0.55)',
            borderWidth: 2.5,
            initialFontPx: 90,
            cropTopRatio: 0.15,
          }
        );
      } else {
        ctx.fillStyle = '#1F1F1F';
        ctx.beginPath();
        ctx.arc(820, 180, 180, 0, Math.PI * 2);
        ctx.fill();
      }

      const maxHeaderTextWidth = heroAuthorAsset ? heroCenterX - heroHaloRadius - 64 - 24 : 772;

      ctx.fillStyle = '#C9F56A';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(
        fitCanvasText(ctx, `${summary.year} LIBRARY WRAPPED`, maxHeaderTextWidth),
        64,
        78
      );

      ctx.fillStyle = '#A7A7A7';
      ctx.font = '20px sans-serif';
      ctx.fillText(
        fitCanvasText(
          ctx,
          `${summary.memberNickname}님의 독서 결산 · ${summary.periodLabel}`,
          maxHeaderTextWidth
        ),
        64,
        114
      );

      const readingTypeTitle = summary.readingType?.title ?? '나만의 연간 독서 기록';
      const headlineLayout = layoutWrappedHeadline(ctx, readingTypeTitle, maxHeaderTextWidth, 3);
      ctx.fillStyle = '#F5F5F5';
      ctx.font = `bold ${headlineLayout.fontSize}px sans-serif`;
      const headlineStartY =
        headlineLayout.lines.length <= 1
          ? 200
          : headlineLayout.lines.length === 2
            ? 176
            : 158;
      headlineLayout.lines.forEach((line, idx) => {
        ctx.fillText(line, 64, headlineStartY + idx * headlineLayout.lineHeight);
      });

      const drawStat = (x: number, y: number, label: string, val: string) => {
        ctx.fillStyle = '#1E1E1E';
        ctx.fillRect(x, y, 240, 140);
        ctx.fillStyle = '#A7A7A7';
        ctx.font = '20px sans-serif';
        ctx.fillText(label, x + 24, y + 48);
        ctx.fillStyle = '#C9F56A';
        ctx.font = 'bold 44px sans-serif';
        ctx.fillText(val, x + 24, y + 108);
      };

      drawStat(64, 270, '이용한 고유 도서', `${summary.basicMetrics.uniqueBooks}권`);
      drawStat(330, 270, '도서관 대출 기록', `${summary.basicMetrics.loanRecords}건`);
      drawStat(596, 270, '직접 독서 기록', `${summary.basicMetrics.manualReadingRecords}건`);

      ctx.fillStyle = '#F5F5F5';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('올해 가장 많이 만난 분야', 64, 490);
      if (summary.genres.categories.length === 0) {
        ctx.fillStyle = '#A7A7A7';
        ctx.font = '22px sans-serif';
        ctx.fillText(
          summary.genres.uncategorizedCount > 0
            ? `분류 미지정 도서 ${summary.genres.uncategorizedCount}권`
            : '분야 통계 없음',
          64,
          545
        );
      } else {
        summary.genres.categories.slice(0, 4).forEach((cat, i) => {
          const y = 524 + i * 64;
          ctx.fillStyle = cat.color;
          ctx.fillRect(64, y, Math.max(220, 560 - i * 85), 48);
          ctx.fillStyle = '#080808';
          ctx.font = 'bold 22px sans-serif';
          ctx.fillText(
            `${i + 1}. ${cat.code} ${cat.name} (${cat.uniqueBookCount}권 · ${cat.percentage}%)`,
            84,
            y + 32
          );
        });
      }

      ctx.fillStyle = '#F5F5F5';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('가장 사랑한 작가', 64, 835);
      if (resolvedAuthorAssets.length === 0) {
        ctx.fillStyle = '#A7A7A7';
        ctx.font = '22px sans-serif';
        ctx.fillText('지은이·원작자 정보 없음', 64, 885);
      } else {
        const avatarRadius = 23;
        const avatarCenterX = 64 + avatarRadius;
        const textX = 64 + avatarRadius * 2 + 14;
        const maxTextWidth = 520 - textX;

        resolvedAuthorAssets.forEach((asset, i) => {
          const rowTop = 860 + i * 58;
          const centerY = rowTop + avatarRadius;

          drawCircularAuthorAvatarOnCanvas(
            ctx,
            avatarCenterX,
            centerY,
            avatarRadius,
            asset.author,
            asset.img
          );

          ctx.fillStyle = '#F5F5F5';
          ctx.font = 'bold 21px sans-serif';
          ctx.fillText(
            fitCanvasText(ctx, `${i + 1}. ${asset.author.authorName}`, maxTextWidth),
            textX,
            rowTop + 20
          );

          ctx.fillStyle = '#A7A7A7';
          ctx.font = '15px sans-serif';
          ctx.fillText(
            `이용 도서 ${asset.author.uniqueBookCount}권`,
            textX,
            rowTop + 42
          );
        });
      }

      // Reading age badge box (honest fallback if insufficient samples)
      ctx.fillStyle = '#F5F2EB';
      ctx.fillRect(540, 810, 296, 220);
      ctx.fillStyle = '#111111';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('참고 독서 연령대', 568, 856);
      if (summary.readingAge.readingAgeGroup) {
        ctx.fillStyle = '#65A30D';
        ctx.font = 'bold 58px sans-serif';
        ctx.fillText(summary.readingAge.readingAgeGroup, 568, 945);
        ctx.fillStyle = '#333333';
        ctx.font = '16px sans-serif';
        ctx.fillText(
          `평균 발행연도 ${summary.readingAge.averagePublicationYear ?? '-'}년`,
          568,
          992
        );
      } else {
        ctx.fillStyle = '#475569';
        ctx.font = 'bold 34px sans-serif';
        ctx.fillText('표본 부족', 568, 935);
        ctx.fillStyle = '#333333';
        ctx.font = '15px sans-serif';
        ctx.fillText(
          `유효 발행연도 ${summary.readingAge.validPublicationYearCount}/${summary.readingAge.minSampleThreshold}권`,
          568,
          992
        );
      }

      const attributionEntries = resolvedAuthorAssets
        .filter((entry) => entry.img !== null && entry.info !== null)
        .map((entry) => {
          const info = entry.info!;
          const cleanArtist = normalizeAttributionArtist(info.artist);
          const licenseText = info.licenseShortName
            ? info.licenseUrl
              ? `${info.licenseShortName} (${info.licenseUrl})`
              : info.licenseShortName
            : info.licenseUrl || null;
          const sourceText = info.commonsPageUrl
            ? `Wikimedia Commons (${info.commonsPageUrl})`
            : 'Wikimedia Commons';

          const detailParts = [
            cleanArtist ? `저작자: ${cleanArtist}` : null,
            licenseText ? `라이선스: ${licenseText}` : null,
            `원본 출처: ${sourceText}`,
          ].filter(Boolean);

          return `${entry.author.authorName} [${detailParts.join(' · ')}]`;
        });

      if (attributionEntries.length > 0) {
        ctx.font = '10.5px sans-serif';
        let attrLines = wrapCanvasTextLinesNoEllipsis(
          ctx,
          `작가 프로필 출처 · ${attributionEntries.join(' / ')}`,
          772
        );
        let attrFont = '10.5px sans-serif';
        if (attrLines.length > 5) {
          attrFont = '10px sans-serif';
          ctx.font = attrFont;
          attrLines = wrapCanvasTextLinesNoEllipsis(
            ctx,
            `작가 프로필 출처 · ${attributionEntries.join(' / ')}`,
            772
          );
        }
        const visibleAttrLines = attrLines.slice(0, 6);
        const lineStep = 13;
        const attrStartY =
          visibleAttrLines.length <= 4
            ? 1148
            : 1188 - (visibleAttrLines.length - 1) * lineStep;
        const noticeY = attrStartY - 15;
        const brandY = Math.min(1112, noticeY - 21);

        ctx.fillStyle = '#A7A7A7';
        ctx.font = '18px sans-serif';
        ctx.fillText(`${BRAND_CONFIG.name} · ${summary.ranking.rankLabel}`, 64, brandY);

        ctx.fillStyle = '#9A9A9A';
        ctx.font = attrFont;
        ctx.fillText(
          '이미지 가공 안내: 작가 프로필 사진에 원형 마스킹 및 인물 중심 크롭이 적용되었습니다.',
          64,
          noticeY
        );

        ctx.fillStyle = '#8A8A8A';
        ctx.font = attrFont;
        visibleAttrLines.forEach((line, lineIdx) => {
          ctx.fillText(line, 64, attrStartY + lineIdx * lineStep);
        });
      } else {
        ctx.fillStyle = '#A7A7A7';
        ctx.font = '18px sans-serif';
        ctx.fillText(`${BRAND_CONFIG.name} · ${summary.ranking.rankLabel}`, 64, 1138);
      }

      const link = document.createElement('a');
      link.download = `library-wrapped-${summary.year}-${summary.memberNickname}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setIsDownloadingCard(false);
    }
  };

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2000);
  };

  const selectableYears =
    summary?.availableYears && summary.availableYears.length > 0
      ? summary.availableYears
      : Array.from(new Set([defaultYear, defaultYear - 1, selectedYear])).sort((a, b) => b - a);

  const renderYearSelector = () => (
    <div className="flex items-center gap-1.5">
      <label htmlFor="wrapped-year-select" className="text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7]">
        결산 연도
      </label>
      <select
        id="wrapped-year-select"
        value={selectedYear}
        disabled={wrappedLoading}
        onChange={(e) => setSelectedYear(Number(e.target.value))}
        className="rounded-sm border border-[#DDE4EC] bg-white px-2.5 py-1.5 text-xs font-bold text-[#183B60] focus:outline-none focus:ring-1 focus:ring-[#006EB5] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#F5F5F5]"
      >
        {selectableYears.map((yr) => (
          <option key={yr} value={yr}>
            {yr}년
          </option>
        ))}
      </select>
    </div>
  );

  // State 1: Auth checking
  if (authLoading) {
    return (
      <div className="space-y-6 pb-12">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'home' })}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>도서관 홈으로</span>
        </button>

        <div className="mx-auto max-w-2xl rounded-sm border border-[#DDE4EC] bg-white p-10 text-center space-y-4 dark:border-white/10 dark:bg-[#1B1B1B]">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#006EB5] dark:text-[#C9F56A]" />
          <h1 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
            회원 로그인 상태를 확인하고 있습니다...
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
            인증 확인이 끝나면 회원님의 연간 독서 결산 데이터를 불러옵니다.
          </p>
        </div>
      </div>
    );
  }

  // State 2: Unauthenticated Guest
  if (!currentUser) {
    return (
      <div className="space-y-6 pb-12">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'home' })}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>도서관 홈으로</span>
        </button>

        <div className="mx-auto max-w-2xl rounded-sm border border-[#DDE4EC] bg-white p-8 sm:p-12 text-center space-y-5 dark:border-white/10 dark:bg-[#1B1B1B]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] text-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#C9F56A]">
            <BookOpen className="h-7 w-7" />
          </div>

          <p className="text-xs font-semibold tracking-wide text-[#006EB5] dark:text-[#C9F56A]">
            {defaultYear} LIBRARY WRAPPED · 개인 맞춤형 연간 독서 결산
          </p>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
            로그인 후 나만의 연말 독서 결산을 확인하세요
          </h1>

          <p className="text-sm text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
            Library Wrapped는 회원님의 실제 도서관 대출 이력, 수기 독서 기록, 개인 라이브러리 및 커뮤니티 활동을 데이터베이스에서 실시간 집계하여 생성됩니다.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="rounded-sm bg-[#183B60] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
            >
              로그인하고 결산 보기
            </button>
          </div>
        </div>
      </div>
    );
  }

  // State 3: Loading from TiDB Cloud
  if (wrappedLoading) {
    return (
      <div className="space-y-6 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DDE4EC] pb-4 dark:border-white/10">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'home' })}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>도서관 홈으로</span>
          </button>
          {renderYearSelector()}
        </div>

        <div className="mx-auto max-w-2xl rounded-sm border border-[#DDE4EC] bg-white p-10 sm:p-12 text-center space-y-4 dark:border-white/10 dark:bg-[#1B1B1B]">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#006EB5] dark:text-[#C9F56A]" />
          <p className="text-xs font-semibold tracking-wide text-[#006EB5] dark:text-[#C9F56A]">
            {selectedYear} LIBRARY WRAPPED · SERVER AGGREGATION
          </p>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
            {currentUser.nickname}님의 {selectedYear}년 독서 결산을 집계하고 있습니다...
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
            전체 대출 기록·수기 독서 기록·작가 전거제어·코호트 통계를 조회하고 있습니다.
          </p>
        </div>
      </div>
    );
  }

  // State 4: API Error + Retry
  if (errorMsg || !summary) {
    return (
      <div className="space-y-6 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DDE4EC] pb-4 dark:border-white/10">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'home' })}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>도서관 홈으로</span>
          </button>
          {renderYearSelector()}
        </div>

        <div className="mx-auto max-w-2xl rounded-sm border border-red-200 bg-white p-8 sm:p-12 text-center space-y-5 dark:border-red-500/30 dark:bg-[#1B1B1B]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-sm bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
            연말 독서 결산 조회에 실패했습니다
          </h1>
          <p className="text-sm text-[#64748B] dark:text-[#A7A7A7]">
            {errorMsg ?? '데이터베이스 응답을 받지 못했습니다. 잠시 후 다시 시도해 주세요.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="inline-flex items-center gap-2 rounded-sm bg-[#183B60] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>다시 시도</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'my-library', tab: 'overview' })}
              className="rounded-sm border border-[#DDE4EC] bg-white px-5 py-2.5 text-sm font-semibold text-[#183B60] hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
            >
              나의 도서관으로
            </button>
          </div>
        </div>
      </div>
    );
  }

  // State 5: Zero reading activity in selected year (Never fabricate fake rank/genres/age!)
  if (!summary.hasActivity) {
    return (
      <div className="space-y-6 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DDE4EC] pb-4 dark:border-white/10">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'home' })}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>도서관 홈으로</span>
          </button>
          {renderYearSelector()}
        </div>

        <div className="mx-auto max-w-2xl rounded-sm border border-[#DDE4EC] bg-white p-8 sm:p-12 text-center space-y-5 dark:border-white/10 dark:bg-[#1B1B1B]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] text-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#C9F56A]">
            <BookOpen className="h-7 w-7" />
          </div>

          <p className="text-xs font-semibold tracking-wide text-[#006EB5] dark:text-[#C9F56A] font-mono-num">
            {summary.year} LIBRARY WRAPPED · 집계 기간: {summary.periodLabel}
          </p>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
            {summary.memberNickname}님의 {summary.year}년 독서 기록이 아직 없습니다
          </h1>

          <p className="text-sm text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
            집계 기간({summary.periodLabel}) 내 대출 기록과 직접 등록한 독서 기록이 모두 0건이므로 독서 순위, 분야 분포, 작가 통계 및 독서 연령대를 임의로 생성하지 않습니다.
          </p>

          <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 text-left text-xs space-y-2 dark:border-white/10 dark:bg-[#252525]">
            <p className="font-bold text-[#183B60] dark:text-[#F5F5F5]">
              {summary.year}년 도서관 서재 · 커뮤니티 활동 현황 (KST 기준)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num text-[#334155] dark:text-[#D4D4D4]">
              <div>생성 라이브러리: {summary.socialActivity.librariesCreatedInYear}개</div>
              <div>저장한 서재: {summary.socialActivity.librarySavesInYear}개</div>
              <div>가입 커뮤니티: {summary.socialActivity.communitiesJoinedInYear}개</div>
              <div>작성 글/댓글: {summary.socialActivity.postsCreatedInYear}/{summary.socialActivity.commentsCreatedInYear}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate({ name: 'reading-logs' })}
              className="rounded-sm bg-[#183B60] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
            >
              독서 기록 등록하러 가기
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'explore', tab: 'all' })}
              className="rounded-sm border border-[#DDE4EC] bg-white px-6 py-2.5 text-sm font-semibold text-[#183B60] hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
            >
              도서 자료 탐색하기
            </button>
          </div>
        </div>
      </div>
    );
  }

  const maxMonthly = Math.max(1, summary.maxMonthlyActivityCount);
  const topGenre = summary.genres.topGenre;

  const slides = [
    // Slide 0: Intro + Core Numbers
    (
      <div className="relative h-full w-full overflow-hidden rounded-xl bg-[#151515] p-6 sm:p-9 flex flex-col justify-between text-[#F5F5F5]">
        <svg
          viewBox="0 0 400 400"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
          aria-hidden="true"
        >
          <path
            d="M-20 80 C120 10, 220 160, 420 60"
            stroke="#F5F5F5"
            strokeWidth="2"
            fill="none"
          />
          <path
            d="M-20 320 C140 240, 260 390, 420 290"
            stroke="#C9F56A"
            strokeWidth="2.5"
            fill="none"
          />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="font-mono-num text-xs font-bold tracking-wider text-[#C9F56A]">
            {summary.year} LIBRARY WRAPPED
          </span>
          <span className="font-mono-num text-[11px] text-[#A7A7A7] text-right">
            {summary.periodLabel}
          </span>
        </div>

        <div className="relative z-10 space-y-4 my-auto py-4">
          <p className="text-sm font-semibold text-[#A7A7A7]">
            {summary.memberNickname}님의 {summary.year}년 독서 여정
          </p>
          <h2 className="text-3xl sm:text-5xl font-extrabold leading-tight tracking-tight">
            올해 총{' '}
            <span className="text-[#C9F56A] font-mono-num">
              {summary.basicMetrics.uniqueBooks}권
            </span>
            의 책과 함께했습니다.
          </h2>
          <div className="grid grid-cols-2 gap-3 pt-1 max-w-md">
            <div className="rounded-lg bg-white/10 p-3.5">
              <p className="text-xs text-[#A7A7A7]">도서관 대출 기록</p>
              <p className="mt-1 font-mono-num text-2xl sm:text-3xl font-extrabold text-[#F5F5F5]">
                {summary.basicMetrics.loanRecords}건
              </p>
            </div>
            <div className="rounded-lg bg-[#C9F56A] p-3.5 text-[#080808]">
              <p className="text-xs font-semibold text-[#080808]/75">
                직접 등록한 독서 기록
              </p>
              <p className="mt-1 font-mono-num text-2xl sm:text-3xl font-extrabold">
                {summary.basicMetrics.manualReadingRecords}건
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono-num text-[#D4D4D4]">
            <span>고유 활동 {summary.basicMetrics.uniqueActivities}건</span>
            <span>활동 일수 {summary.basicMetrics.activeDays}일</span>
            {summary.mostActiveMonthLabel && (
              <span className="text-[#C9F56A]">최다 활동월: {summary.mostActiveMonthLabel}</span>
            )}
          </div>
        </div>

        <div className="relative z-10 border-t border-white/15 pt-4 flex items-center justify-between gap-2 text-xs text-[#A7A7A7]">
          <span className="truncate">{summary.ranking.rankLabel}</span>
          <span className="shrink-0 font-mono-num">
            {summary.isCurrentYear ? `기준일 ${summary.asOfDate}` : `${summary.year}년 연간`}
          </span>
        </div>
      </div>
    ),

    // Slide 1: Top Authors (Verified canonical authority-controlled authors, 지은이/원작 only)
    (
      <div className="relative h-full w-full overflow-hidden rounded-xl bg-[#1C1C1C] p-6 sm:p-8 flex flex-col justify-between text-[#F5F5F5]">
        <svg
          viewBox="0 0 400 500"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
          preserveAspectRatio="none"
        >
          <g opacity="0.9">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <rect
                key={`t-${i}`}
                x={-30 + i * 26}
                y={-20}
                width="13"
                height="130"
                transform="rotate(-24 40 40)"
                fill="#F5F5F5"
              />
            ))}
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <rect
                key={`b-${i}`}
                x={270 + i * 24}
                y={340}
                width="12"
                height="180"
                transform="rotate(20 340 430)"
                fill="#F5F5F5"
              />
            ))}
          </g>
        </svg>

        <div className="relative z-10 mx-auto bg-[#F5F5F5] px-4 py-1.5 text-center text-[#080808]">
          <span className="text-sm font-extrabold tracking-tight">
            올해 가장 많이 만난 작가
          </span>
        </div>

        <div className="relative z-10 my-auto space-y-2.5 py-4 max-w-md mx-auto w-full">
          {summary.authors.topAuthors.length === 0 ? (
            <div className="rounded-lg bg-[#262626]/95 p-5 text-center space-y-2 border border-white/10">
              <p className="text-sm font-bold text-[#F5F5F5]">
                지은이·원작자 정보가 등록된 도서가 없습니다
              </p>
              <p className="text-xs text-[#A7A7A7] leading-relaxed">
                {summary.authors.authorNotice ??
                  '옮긴이·그림 참여자 외 지은이·원작자 역할 데이터가 없어 작가 순위를 산출하지 않았습니다.'}
              </p>
            </div>
          ) : (
            summary.authors.topAuthors.map((item, idx) => (
              <button
                key={item.canonicalAuthorId}
                type="button"
                onClick={() =>
                  onNavigate({ name: 'author', authorId: item.canonicalAuthorId })
                }
                className="flex w-full items-center gap-3 text-left group"
              >
                <span className="w-6 font-mono-num text-xl font-extrabold text-[#F5F5F5]">
                  {idx + 1}
                </span>
                <div className="h-14 w-14 shrink-0 overflow-hidden bg-[#252525] p-1">
                  <AuthorAvatar
                    author={{
                      authorId: item.canonicalAuthorId,
                      canonicalAuthorId: item.canonicalAuthorId,
                      name: item.authorName,
                      hasVerifiedImage: false,
                      representativeColor: item.representativeColor,
                    }}
                    textClass="text-lg"
                  />
                </div>
                <div className="flex-1 bg-[#F5F5F5] px-3.5 py-2.5 text-[#080808] transition-transform group-hover:translate-x-1">
                  <p className="text-sm sm:text-base font-extrabold leading-tight truncate">
                    {item.authorName}
                  </p>
                  <p className="text-[11px] font-semibold text-[#080808]/65 font-mono-num">
                    이용 도서 {item.uniqueBookCount}권
                  </p>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="relative z-10 text-center">
          <button
            type="button"
            onClick={handleShare}
            className="rounded-full bg-[#F5F5F5] px-5 py-2 text-xs font-bold text-[#080808]"
          >
            {shareCopied ? '링크가 복사되었습니다' : '이 카드 공유하기'}
          </button>
        </div>
      </div>
    ),

    // Slide 2: Top Genres (KDC + explicit uncategorized)
    (
      <div className="relative h-full w-full overflow-hidden rounded-xl bg-[#F5F2EB] p-6 sm:p-8 flex flex-col justify-between text-[#111111]">
        <svg
          viewBox="0 0 400 500"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <circle cx="330" cy="240" r="24" fill="#E84C3D" />
          <circle cx="300" cy="315" r="28" fill="#E84C3D" />
          <circle cx="240" cy="390" r="32" fill="#E84C3D" />
          <circle cx="80" cy="410" r="18" fill="#C9F56A" />
        </svg>

        <div className="relative z-10 text-center pt-2">
          <p className="text-xs font-bold text-[#111111]/60">KDC 분야 분석</p>
          <h3 className="mt-1 text-xl font-extrabold tracking-tight">
            가장 많이 이용한 도서 분야
          </h3>
        </div>

        <div className="relative z-10 my-auto space-y-2.5 max-w-md mx-auto w-full">
          {summary.genres.categories.length === 0 ? (
            <div className="rounded-lg bg-white/85 p-5 text-center text-sm font-semibold text-[#334155]">
              KDC 분류 정보가 등록된 도서가 없어 분야 순위를 표시하지 않았습니다.
            </div>
          ) : (
            summary.genres.categories.slice(0, 5).map((cat, idx) => (
              <div key={cat.code} className="flex items-center gap-3">
                <span className="w-5 font-mono-num text-sm font-extrabold">
                  {idx + 1}
                </span>
                <div
                  className="bg-[#111111] px-4 py-2.5 text-[#F5F5F5] flex items-center justify-between gap-3"
                  style={{ width: `${Math.max(64, 100 - idx * 9)}%` }}
                >
                  <span className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                    {cat.code} {cat.name}
                  </span>
                  <span
                    className="font-mono-num text-xs font-bold px-2 py-0.5 text-[#111111] shrink-0"
                    style={{ backgroundColor: cat.color }}
                  >
                    {cat.uniqueBookCount}권 ({cat.percentage}%)
                  </span>
                </div>
              </div>
            ))
          )}
          {summary.genres.uncategorizedCount > 0 && (
            <div className="flex items-center justify-between rounded-sm bg-white/80 px-3 py-1.5 text-xs font-semibold text-[#475569]">
              <span>미분류 도서 (KDC 미기재)</span>
              <span className="font-mono-num">
                {summary.genres.uncategorizedCount}권 ({summary.genres.uncategorizedPercentage}%)
              </span>
            </div>
          )}
        </div>

        <div className="relative z-10 text-center space-y-0.5">
          <p className="text-xs font-semibold text-[#111111]/80">
            {topGenre
              ? `1위 분야: ${topGenre.code} ${topGenre.name} (${topGenre.percentage}%)`
              : 'KDC 미분류 도서만 기록됨'}
          </p>
          <p className="text-[11px] text-[#111111]/60">
            {summary.genres.ratioDenominatorNote}
          </p>
        </div>
      </div>
    ),

    // Slide 3: Reading Age (Cohort-based or transparent insufficient-data fallback)
    (
      <div className="relative h-full w-full overflow-hidden rounded-xl bg-[#F5F2EB] p-6 sm:p-8 flex flex-col justify-between text-[#111111]">
        <svg
          viewBox="0 0 400 500"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
          preserveAspectRatio="none"
        >
          <path
            d="M-10 60 C90 20, 140 110, 240 40 C310 0, 360 70, 420 25"
            stroke="#111111"
            strokeWidth="1.5"
            fill="none"
          />
          <g opacity="0.9">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <rect
                key={i}
                x={-40 + i * 38}
                y={415}
                width="18"
                height="130"
                transform="rotate(24 120 460)"
                fill="#111111"
              />
            ))}
          </g>
        </svg>

        <div className="relative z-10 text-center pt-4">
          <p className="text-base font-extrabold text-[#111111]">
            당신의 독서 연령대 지표
          </p>
          <p className="mt-1 text-[11px] font-medium text-[#111111]/70">
            {summary.readingAge.averagePublicationYear !== null
              ? `이용 도서 평균 발행연도 ${summary.readingAge.averagePublicationYear}년 (유효 ${summary.readingAge.validPublicationYearCount}권)`
              : `유효 발행연도 도서 ${summary.readingAge.validPublicationYearCount}권`}
          </p>
        </div>

        <div className="relative z-10 my-auto text-center">
          {summary.readingAge.readingAgeGroup ? (
            <>
              <p
                className="font-display text-[84px] sm:text-[104px] font-black leading-none tracking-tighter text-[#9FE832]"
                style={{
                  WebkitTextStroke: '2.5px #111111',
                }}
              >
                {summary.readingAge.readingAgeGroup}
              </p>
              <p className="mx-auto mt-4 max-w-sm text-xs sm:text-sm font-bold leading-relaxed text-[#111111]">
                {summary.readingAge.readingAgeComment}
              </p>
            </>
          ) : (
            <div className="mx-auto max-w-sm rounded-lg border border-[#111111]/20 bg-white/90 p-5 space-y-2">
              <p className="text-xl font-extrabold text-[#183B60]">
                발행연도 표본 부족
              </p>
              <p className="text-xs text-[#334155] leading-relaxed">
                {summary.readingAge.insufficientReason ??
                  summary.readingAge.readingAgeComment}
              </p>
            </div>
          )}
        </div>

        <div className="relative z-10 text-center pb-2">
          <span className="inline-block rounded-full bg-[#111111] px-4 py-1.5 text-[11px] font-semibold text-[#F5F5F5]">
            가상 회원 연령 코호트 평균 발행연도 비교 · 참고 지표
          </span>
        </div>
      </div>
    ),

    // Slide 4: 12-Month Activity + Top Books + Final Summary Card
    (
      <div className="relative h-full w-full overflow-hidden rounded-xl bg-[#181818] p-6 sm:p-8 flex flex-col justify-between text-[#F5F5F5] border border-white/10">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#C9F56A]">
              {summary.year} LIBRARY WRAPPED · 종합 카드
            </span>
            <span className="font-mono-num text-[11px] text-[#A7A7A7]">
              {summary.periodLabel}
            </span>
          </div>
          <h3 className="mt-2 text-xl sm:text-2xl font-extrabold leading-snug">
            {summary.readingType?.title ?? '나만의 연간 독서 결산'}
          </h3>
          <p className="mt-1 text-xs text-[#A7A7A7] leading-relaxed line-clamp-2">
            {summary.readingType?.description}
          </p>
        </div>

        {/* 12-Month Activity Sparkbars (1월 ~ 12월) */}
        <div className="my-3 rounded-lg bg-[#222222] p-3.5">
          <div className="mb-2 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#F5F5F5]">월별 독서 활동 (1~12월)</span>
            <span className="font-semibold text-[#C9F56A] truncate">
              {summary.ranking.rankLabel}
            </span>
          </div>
          <div className="grid grid-cols-12 gap-1 items-end h-20">
            {summary.monthlyActivity.map((m) => {
              const pct = Math.round((m.activityCount / maxMonthly) * 100);
              const barHeight = m.activityCount === 0 ? 4 : Math.max(10, Math.round(pct * 0.52));
              return (
                <div
                  key={m.month}
                  className="flex flex-col items-center gap-1 h-full justify-end"
                  title={`${m.label}: 고유 활동 ${m.activityCount}건 (대출 ${m.loanCount} / 직접 기록 ${m.manualCount})`}
                >
                  <div
                    className={`w-full rounded-t ${
                      m.activityCount > 0 ? 'bg-[#C9F56A]' : 'bg-white/15'
                    }`}
                    style={{ height: `${barHeight}px` }}
                  />
                  <span className="font-mono-num text-[10px] text-[#A7A7A7]">
                    {m.month}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Annual Books Row */}
        <div>
          <p className="mb-2 text-xs font-semibold text-[#A7A7A7]">
            올해를 대표하는 나의 책 ({summary.annualBooks.length}권 중 상위 {Math.min(5, summary.annualBooks.length)}권)
          </p>
          <div className="grid grid-cols-5 gap-2">
            {summary.annualBooks.slice(0, 5).map((entry) => (
              <button
                key={entry.book.isbn}
                type="button"
                onClick={() =>
                  onNavigate({
                    name: 'book',
                    bookId: entry.book.bookId,
                    isbn: entry.book.isbn,
                  })
                }
                className="text-left hover:opacity-90"
                title={entry.book.title}
              >
                <BookCover book={entry.book} compact />
              </button>
            ))}
          </div>
        </div>

        {/* Export & Share Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={handleDownloadCard}
            disabled={isDownloadingCard}
            className="inline-flex items-center gap-2 rounded-full bg-[#C9F56A] px-5 py-2.5 text-xs font-bold text-[#080808] hover:bg-[#d8fa8a] disabled:opacity-70"
          >
            {isDownloadingCard ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>{isDownloadingCard ? '이미지 준비 중...' : '결산 이미지 카드 저장'}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-2 rounded-full bg-[#252525] px-5 py-2.5 text-xs font-semibold text-[#F5F5F5] hover:bg-[#323232]"
          >
            {shareCopied ? (
              <Check className="h-4 w-4 text-[#C9F56A]" />
            ) : (
              <Share2 className="h-4 w-4" />
            )}
            <span>{shareCopied ? '공유 링크 복사됨' : 'SNS 공유하기'}</span>
          </button>
        </div>
      </div>
    ),
  ];

  const displayedAnnualBooks = showAllBooks
    ? summary.annualBooks
    : summary.annualBooks.slice(0, 10);

  return (
    <div className="space-y-8 pb-12">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DDE4EC] pb-4 dark:border-white/10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'home' })}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#212529] hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#F5F5F5] dark:hover:bg-[#252525]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>도서관 홈</span>
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              {BRAND_CONFIG.wrappedTitle}
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] font-mono-num">
              집계 기간: {summary.periodLabel} · 실제 독서 데이터 기반
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {renderYearSelector()}
          <button
            type="button"
            onClick={() => setViewMode('story')}
            className={`inline-flex items-center gap-1.5 rounded-sm px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === 'story'
                ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#F5F5F5]'
            }`}
          >
            <Play className="h-3.5 w-3.5" />
            <span>스토리 모드</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`inline-flex items-center gap-1.5 rounded-sm px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === 'grid'
                ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#F5F5F5]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>전체 카드 보기</span>
          </button>
        </div>
      </div>

      {/* Story / Grid Visual Wrapped Cards */}
      {viewMode === 'story' ? (
        <div className="mx-auto max-w-[460px] space-y-4">
          <div className="grid grid-cols-5 gap-1.5">
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSlideIndex(idx)}
                className="h-1.5 rounded-none overflow-hidden bg-[#DDE4EC] dark:bg-white/15"
                aria-label={`${idx + 1}번째 결산 카드`}
              >
                <div
                  className={`h-full transition-all ${
                    idx <= slideIndex ? 'bg-[#006EB5] dark:bg-[#C9F56A] w-full' : 'w-0'
                  }`}
                />
              </button>
            ))}
          </div>

          <div className="h-[580px] sm:h-[620px]">{slides[slideIndex]}</div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              disabled={slideIndex === 0}
              onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-4 py-2 text-xs font-semibold text-[#212529] disabled:opacity-30 hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#F5F5F5] dark:hover:bg-[#252525]"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>이전 카드</span>
            </button>

            <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
              {slideIndex + 1} / {slides.length}
            </span>

            <button
              type="button"
              disabled={slideIndex === slides.length - 1}
              onClick={() =>
                setSlideIndex((i) => Math.min(slides.length - 1, i + 1))
              }
              className="inline-flex items-center gap-1 rounded-sm bg-[#183B60] px-4 py-2 text-xs font-bold text-white disabled:opacity-30 hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
            >
              <span>다음 카드</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {slides.map((slide, idx) => (
            <div key={idx} className="h-[540px]">
              {slide}
            </div>
          ))}
        </div>
      )}

      {/* Detailed Transparent Annual Statistics Panels */}
      <div className="space-y-6 border-t border-[#DDE4EC] pt-8 dark:border-white/10">
        {/* 1. Core Summary & Reading Type Basis */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-4 dark:border-white/10 dark:bg-[#161616]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-[#183B60] dark:text-[#F5F5F5] flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
                <span>{summary.year}년 독서 활동 세부 요약</span>
              </h2>
              <span className="font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                {summary.basicMetrics.firstActivityDate} ~ {summary.basicMetrics.lastActivityDate}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-num">
              <div className="rounded-sm bg-[#F5F7FA] p-3 dark:bg-[#222222]">
                <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">고유 도서</p>
                <p className="mt-1 text-xl font-extrabold text-[#183B60] dark:text-[#C9F56A]">
                  {summary.basicMetrics.uniqueBooks}권
                </p>
              </div>
              <div className="rounded-sm bg-[#F5F7FA] p-3 dark:bg-[#222222]">
                <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">고유 활동</p>
                <p className="mt-1 text-xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                  {summary.basicMetrics.uniqueActivities}건
                </p>
              </div>
              <div className="rounded-sm bg-[#F5F7FA] p-3 dark:bg-[#222222]">
                <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">대출 / 수기</p>
                <p className="mt-1 text-xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                  {summary.basicMetrics.loanRecords} / {summary.basicMetrics.manualReadingRecords}
                </p>
              </div>
              <div className="rounded-sm bg-[#F5F7FA] p-3 dark:bg-[#222222]">
                <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">활동 일수</p>
                <p className="mt-1 text-xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                  {summary.basicMetrics.activeDays}일
                </p>
              </div>
            </div>

            <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] leading-relaxed flex items-start gap-1.5">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#006EB5]" />
              <span>{summary.activityDefinitionNote}</span>
            </p>
          </div>

          <div className="lg:col-span-5 rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#161616]">
            <p className="text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
              규칙 기반 독서 유형 분석
            </p>
            <h3 className="text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              {summary.readingType?.title}
            </h3>
            <p className="text-xs text-[#334155] dark:text-[#D4D4D4] leading-relaxed">
              {summary.readingType?.description}
            </p>
            <div className="rounded-sm bg-[#F5F7FA] p-3 text-[11px] text-[#475569] dark:bg-[#222222] dark:text-[#A7A7A7] space-y-1">
              <p className="font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                {summary.readingType?.criteriaSummary}
              </p>
              <p className="font-mono-num">
                순위 비교: {summary.ranking.rankLabel} (코호트 평균 {summary.ranking.averageBooks ?? 0}권)
              </p>
              <p>{summary.ranking.tieRuleNote}</p>
            </div>
          </div>
        </section>

        {/* 2. Cohort Reading Age Comparison & Author Notice */}
        <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-4 dark:border-white/10 dark:bg-[#161616]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                독서 연령대 코호트 비교 상세
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] mt-0.5">
                {summary.readingAge.disclaimer}
              </p>
            </div>
            {summary.readingAge.readingAgeGroup && (
              <span className="rounded-sm bg-[#EAF2F8] px-3 py-1 text-xs font-bold text-[#183B60] dark:bg-[#252525] dark:text-[#C9F56A]">
                내 평균 발행연도 {summary.readingAge.averagePublicationYear}년 → {summary.readingAge.readingAgeGroup}
              </span>
            )}
          </div>

          {summary.readingAge.ageGroupCohortAverages.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {summary.readingAge.ageGroupCohortAverages.map((cohort) => {
                const isMatched = summary.readingAge.readingAgeGroup === cohort.ageGroup;
                return (
                  <div
                    key={cohort.ageGroup}
                    className={`rounded-sm border p-3 text-xs space-y-1 ${
                      isMatched
                        ? 'border-[#006EB5] bg-[#EAF2F8]/70 dark:border-[#C9F56A] dark:bg-[#C9F56A]/10'
                        : 'border-[#DDE4EC] bg-[#F5F7FA] dark:border-white/10 dark:bg-[#222222]'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      <span>{cohort.ageGroup}</span>
                      {isMatched && (
                        <span className="text-[10px] text-[#006EB5] dark:text-[#C9F56A]">
                          가장 가까움
                        </span>
                      )}
                    </div>
                    <p className="font-mono-num text-sm font-extrabold text-[#111111] dark:text-[#F5F5F5]">
                      {cohort.cohortAveragePublicationYear}년
                    </p>
                    <p className="font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                      가상회원 {cohort.memberCount}명 · 도서 {cohort.bookSampleCount}건
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {summary.authors.authorNotice && (
            <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] flex items-start gap-1.5">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#006EB5]" />
              <span>{summary.authors.authorNotice}</span>
            </p>
          )}
        </section>

        {/* 3. Repeated Books & Social Activity */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#161616]">
            <h2 className="text-base font-extrabold text-[#183B60] dark:text-[#F5F5F5] flex items-center gap-2">
              <Repeat className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
              <span>반복 이용 도서 ({summary.repeatedBooks.repeatedBookCount}권)</span>
            </h2>
            {summary.repeatedBooks.items.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] py-4">
                {summary.year}년 기간 중 서로 다른 날짜에 2회 이상 대출하거나 독서 기록한 도서가 아직 없습니다.
              </p>
            ) : (
              <div className="space-y-2.5">
                {summary.repeatedBooks.items.map((item) => (
                  <div
                    key={item.isbn13}
                    className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-3 text-xs space-y-1 dark:border-white/10 dark:bg-[#222222]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#183B60] dark:text-[#F5F5F5] truncate">
                        {item.title}
                      </span>
                      <span className="shrink-0 font-mono-num font-bold text-[#006EB5] dark:text-[#C9F56A]">
                        {item.activityCount}회 이용
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                      {item.note} · 기록일: {item.activityDates.join(', ')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#161616]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-[#183B60] dark:text-[#F5F5F5] flex items-center gap-2">
                <Library className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
                <span>{summary.year}년 서재 · 독서 커뮤니티 활동</span>
              </h2>
              <span className="text-[11px] text-[#64748B] dark:text-[#A7A7A7] flex items-center gap-1">
                <MessageSquare className="h-3.5 w-3.5" />
                KST 기준
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono-num text-xs">
              <div className="rounded-sm bg-[#F5F7FA] p-3 dark:bg-[#222222]">
                <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">생성 라이브러리</p>
                <p className="mt-1 text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                  {summary.socialActivity.librariesCreatedInYear}개
                  <span className="ml-1 text-[11px] font-normal text-[#64748B]">
                    (전체 {summary.socialActivity.totalOwnedLibraries})
                  </span>
                </p>
              </div>
              <div className="rounded-sm bg-[#F5F7FA] p-3 dark:bg-[#222222]">
                <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">서재 등록 도서</p>
                <p className="mt-1 text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                  {summary.socialActivity.libraryBooksAddedInYear}건
                </p>
              </div>
              <div className="rounded-sm bg-[#F5F7FA] p-3 dark:bg-[#222222]">
                <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">서재 저장</p>
                <p className="mt-1 text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                  {summary.socialActivity.librarySavesInYear}건
                </p>
              </div>
              <div className="rounded-sm bg-[#F5F7FA] p-3 dark:bg-[#222222]">
                <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">가입 커뮤니티</p>
                <p className="mt-1 text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                  {summary.socialActivity.communitiesJoinedInYear}개
                </p>
              </div>
              <div className="rounded-sm bg-[#F5F7FA] p-3 dark:bg-[#222222]">
                <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">게시글 / 댓글</p>
                <p className="mt-1 text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                  {summary.socialActivity.postsCreatedInYear} / {summary.socialActivity.commentsCreatedInYear}
                </p>
              </div>
              <div className="rounded-sm bg-[#F5F7FA] p-3 dark:bg-[#222222]">
                <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">등록한 좋아요</p>
                <p className="mt-1 text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                  {summary.socialActivity.postLikesInYear}건
                </p>
              </div>
            </div>

            <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
              {summary.socialActivity.remainingRecordsNote}
            </p>
          </div>
        </section>

        {/* 4. Annual Unique Books List */}
        {summary.annualBooks.length > 0 && (
          <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-4 dark:border-white/10 dark:bg-[#161616]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                {summary.year}년 함께한 전체 도서 ({summary.annualBooks.length}권)
              </h2>
              {summary.annualBooks.length > 10 && (
                <button
                  type="button"
                  onClick={() => setShowAllBooks((v) => !v)}
                  className="text-xs font-bold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
                >
                  {showAllBooks ? '접기' : `전체 ${summary.annualBooks.length}권 모두 보기`}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
              {displayedAnnualBooks.map((item) => (
                <button
                  key={item.book.isbn}
                  type="button"
                  onClick={() =>
                    onNavigate({
                      name: 'book',
                      bookId: item.book.bookId,
                      isbn: item.book.isbn,
                    })
                  }
                  className="group text-left space-y-1.5"
                >
                  <BookCover book={item.book} />
                  <p className="text-xs font-bold text-[#183B60] group-hover:text-[#006EB5] line-clamp-1 dark:text-[#F5F5F5] dark:group-hover:text-[#C9F56A]">
                    {item.book.title}
                  </p>
                  <p className="text-[11px] text-[#64748B] truncate dark:text-[#A7A7A7]">
                    {item.book.authorNames.join(', ') || '저자 정보 없음'}
                  </p>
                  <p className="font-mono-num text-[10px] text-[#64748B] dark:text-[#A7A7A7]">
                    최근 {item.lastActivityDate} · {item.activityCount}회
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
