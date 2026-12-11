import React, { useState } from 'react';
import { AlertTriangle, ArrowLeft, BookOpen, Check, ChevronLeft, ChevronRight, Download, LayoutGrid, Play, Share2 } from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { computeWrappedSummary } from '../data/mockData';
import { hasIncompleteWrappedData } from '../services/libraryService';
import {
  AppRoute,
  Author,
  Book,
  LoanRecord,
  MemberProfile,
  ReadingLog,
} from '../types/library';
import { AuthorAvatar } from '../components/media/AuthorAvatar';
import { BookCover } from '../components/media/BookCover';

interface LibraryWrappedPageProps {
  currentUser: MemberProfile | null;
  books: Book[];
  authors: Author[];
  loans: LoanRecord[];
  loansTotal?: number;
  readingLogs: ReadingLog[];
  readingLogsTotal?: number;
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

export const LibraryWrappedPage: React.FC<LibraryWrappedPageProps> = ({
  currentUser,
  books,
  authors,
  loans,
  loansTotal,
  readingLogs,
  readingLogsTotal,
  onNavigate,
  onOpenAuth,
}) => {
  const [slideIndex, setSlideIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'story' | 'grid'>('story');
  const [shareCopied, setShareCopied] = useState(false);

  const effectiveLoansTotal = loansTotal ?? loans.length;
  const effectiveLogsTotal = readingLogsTotal ?? readingLogs.length;
  const isIncompleteData = currentUser
    ? hasIncompleteWrappedData({
        loadedLoansCount: loans.length,
        totalLoansCount: effectiveLoansTotal,
        loadedReadingLogsCount: readingLogs.length,
        totalReadingLogsCount: effectiveLogsTotal,
      })
    : false;

  const summary =
    currentUser && !isIncompleteData
      ? computeWrappedSummary(currentUser, loans, readingLogs, books, authors)
      : null;

  // Export clean Library Wrapped PNG summary card using native Canvas
  const handleDownloadCard = () => {
    if (!currentUser || isIncompleteData || !summary || !summary.hasEnoughData) return;
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = '#121212';
    ctx.fillRect(0, 0, 900, 1200);

    // Bold diagonal geometric accents
    ctx.fillStyle = '#C9F56A';
    ctx.fillRect(0, 0, 900, 18);
    ctx.fillStyle = '#1F1F1F';
    ctx.beginPath();
    ctx.arc(820, 180, 180, 0, Math.PI * 2);
    ctx.fill();

    // Header
    ctx.fillStyle = '#C9F56A';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('2026 LIBRARY WRAPPED', 64, 96);

    ctx.fillStyle = '#A7A7A7';
    ctx.font = '20px sans-serif';
    ctx.fillText(`${currentUser.nickname}님의 독서 결산 · ${summary.periodLabel}`, 64, 134);

    // Core KPI numbers
    ctx.fillStyle = '#F5F5F5';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(summary.tasteSummaryTitle, 64, 215);

    const drawStat = (x: number, y: number, label: string, val: string) => {
      ctx.fillStyle = '#1E1E1E';
      ctx.fillRect(x, y, 240, 140);
      ctx.fillStyle = '#A7A7A7';
      ctx.font = '20px sans-serif';
      ctx.fillText(label, x + 24, y + 48);
      ctx.fillStyle = '#C9F56A';
      ctx.font = 'bold 46px sans-serif';
      ctx.fillText(val, x + 24, y + 108);
    };

    drawStat(64, 270, '이용한 고유 도서', `${summary.uniqueBookCount}권`);
    drawStat(330, 270, '도서관 대출 기록', `${summary.loanCount}건`);
    drawStat(596, 270, '직접 독서 기록', `${summary.readingLogCount}건`);

    // Top KDC & Authors
    ctx.fillStyle = '#F5F5F5';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('올해 가장 많이 만난 분야', 64, 490);
    summary.topKdcCategories.slice(0, 4).forEach((cat, i) => {
      const y = 524 + i * 64;
      ctx.fillStyle = cat.color;
      ctx.fillRect(64, y, Math.max(180, 560 - i * 95), 48);
      ctx.fillStyle = '#080808';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(`${i + 1}. ${cat.code} ${cat.name} (${cat.count}권)`, 84, y + 32);
    });

    ctx.fillStyle = '#F5F5F5';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('가장 사랑한 작가', 64, 835);
    summary.topAuthors.slice(0, 3).forEach((a, i) => {
      ctx.fillStyle = '#D4D4D4';
      ctx.font = '24px sans-serif';
      ctx.fillText(`${i + 1}. ${a.name} (${a.count}권)`, 64, 882 + i * 40);
    });

    // Reading age badge box
    ctx.fillStyle = '#F5F2EB';
    ctx.fillRect(540, 810, 296, 220);
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('나의 독서 나이', 572, 856);
    ctx.fillStyle = '#84CC16';
    ctx.font = 'bold 88px sans-serif';
    ctx.fillText(`${summary.readingAge}세`, 572, 956);
    ctx.fillStyle = '#333333';
    ctx.font = '16px sans-serif';
    ctx.fillText(`평균 발행연도 ${summary.averagePublishYear}년 기준`, 572, 1002);

    // Footer
    ctx.fillStyle = '#A7A7A7';
    ctx.font = '18px sans-serif';
    ctx.fillText(`${BRAND_CONFIG.name} · ${summary.activityRankLabel}`, 64, 1138);

    const link = document.createElement('a');
    link.download = `library-wrapped-2026-${currentUser.nickname}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2000);
  };

  if (currentUser && isIncompleteData) {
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
            <AlertTriangle className="h-7 w-7" />
          </div>

          <p className="text-xs font-semibold tracking-wide text-[#006EB5] dark:text-[#C9F56A]">
            2026 LIBRARY WRAPPED · 전체 통계 집계 대기 안내
          </p>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
            전체 독서·대출 이력 집계가 아직 제공되지 않았습니다
          </h1>

          <p className="text-sm text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
            현재 화면에는 페이지네이션된 일부 이력만 불러와진 상태이므로, 부정확한 부분 통계를 연간 독서 결산으로 표시하지 않습니다. 전체 이력 기반 연간 집계 API 연동 후 정확한 결산 리포트를 제공합니다.
          </p>

          <div className="mx-auto max-w-md rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 text-xs font-mono-num text-[#183B60] dark:border-white/10 dark:bg-[#252525] dark:text-[#E5E5E5] space-y-1.5">
            <p>
              도서관 대출 이력: 불러온 {loans.length.toLocaleString()}건 / 전체 {effectiveLoansTotal.toLocaleString()}건
            </p>
            <p>
              직접 독서 기록: 불러온 {readingLogs.length.toLocaleString()}건 / 전체 {effectiveLogsTotal.toLocaleString()}건
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate({ name: 'reading-logs' })}
              className="rounded-sm bg-[#183B60] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
            >
              독서 기록 · 대출 내역 보기
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'my-library', tab: 'overview' })}
              className="rounded-sm border border-[#DDE4EC] bg-white px-6 py-2.5 text-sm font-semibold text-[#183B60] hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
            >
              나의 도서관으로
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Guest or Insufficient Data State (Never fabricate fake stats!)
  if (!currentUser || !summary || !summary.hasEnoughData) {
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
            2026 LIBRARY WRAPPED · 분석 기간: 2026년 1월 1일 — 2026년 11월 30일
          </p>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
            {!currentUser
              ? '로그인 후 나만의 연말 독서 결산을 확인하세요'
              : `${currentUser.nickname}님의 독서 기록이 아직 부족합니다`}
          </h1>

          <p className="text-sm text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
            {!currentUser
              ? 'Library Wrapped는 2026년 1월 1일부터 11월 30일까지의 실제 도서관 대출 기록과 직접 등록한 독서 기록을 바탕으로 생성됩니다.'
              : '분석 기간 내 대출 기록 또는 직접 등록한 독서 기록이 1건 이상 있어야 연말 독서 결산 리포트를 생성할 수 있습니다. 가상의 데이터를 임의로 생성하지 않습니다.'}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {!currentUser ? (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="rounded-sm bg-[#183B60] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
              >
                로그인하고 결산 보기
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate({ name: 'reading-logs' })}
                className="rounded-sm bg-[#183B60] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
              >
                독서 기록 등록하러 가기
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const maxMonthly = Math.max(
    1,
    ...summary.monthlyActivity.map((m) => m.loans + m.readingLogs)
  );

  // Story slides inspired by attached Spotify Wrapped visual reference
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

        <div className="relative z-10 flex items-center justify-between">
          <span className="font-mono-num text-xs font-bold tracking-wider text-[#C9F56A]">
            2026 LIBRARY WRAPPED
          </span>
          <span className="font-mono-num text-xs text-[#A7A7A7]">
            {summary.periodLabel}
          </span>
        </div>

        <div className="relative z-10 space-y-5 my-auto py-6">
          <p className="text-sm font-semibold text-[#A7A7A7]">
            {currentUser.nickname}님의 2026년 독서 여정
          </p>
          <h2 className="text-3xl sm:text-5xl font-extrabold leading-tight tracking-tight">
            올해 총{' '}
            <span className="text-[#C9F56A] font-mono-num">
              {summary.uniqueBookCount}권
            </span>
            의 책과 함께했습니다.
          </h2>
          <div className="grid grid-cols-2 gap-3 pt-2 max-w-md">
            <div className="rounded-lg bg-white/10 p-4">
              <p className="text-xs text-[#A7A7A7]">도서관 대출 기록</p>
              <p className="mt-1 font-mono-num text-3xl font-extrabold text-[#F5F5F5]">
                {summary.loanCount}건
              </p>
            </div>
            <div className="rounded-lg bg-[#C9F56A] p-4 text-[#080808]">
              <p className="text-xs font-semibold text-[#080808]/75">
                직접 등록한 독서 기록
              </p>
              <p className="mt-1 font-mono-num text-3xl font-extrabold">
                {summary.readingLogCount}건
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 border-t border-white/15 pt-4 flex items-center justify-between text-xs text-[#A7A7A7]">
          <span>{summary.activityRankLabel}</span>
          <span>시연용 분석 데이터</span>
        </div>
      </div>
    ),

    // Slide 1: Top Authors (Reference Card 1: Dark striped backdrop + white label bars)
    (
      <div className="relative h-full w-full overflow-hidden rounded-xl bg-[#1C1C1C] p-6 sm:p-8 flex flex-col justify-between text-[#F5F5F5]">
        {/* Bold striped corner blocks like reference screenshot */}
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
          {summary.topAuthors.map((item, idx) => {
            const fullAuthor = authors.find((a) => a.authorId === item.authorId);
            return (
              <button
                key={item.authorId}
                type="button"
                onClick={() =>
                  onNavigate({ name: 'author', authorId: item.authorId })
                }
                className="flex w-full items-center gap-3 text-left group"
              >
                <span className="w-6 font-mono-num text-xl font-extrabold text-[#F5F5F5]">
                  {idx + 1}
                </span>
                <div className="h-14 w-14 shrink-0 overflow-hidden bg-[#252525] p-1">
                  {fullAuthor && <AuthorAvatar author={fullAuthor} textClass="text-lg" />}
                </div>
                <div className="flex-1 bg-[#F5F5F5] px-3.5 py-2.5 text-[#080808] transition-transform group-hover:translate-x-1">
                  <p className="text-sm sm:text-base font-extrabold leading-tight">
                    {item.name}
                  </p>
                  <p className="text-[11px] font-semibold text-[#080808]/65 font-mono-num">
                    이용 도서 {item.count}권
                  </p>
                </div>
              </button>
            );
          })}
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

    // Slide 2: Top Genres (Reference Card 3: Warm white + stacked black bars + colored circles)
    (
      <div className="relative h-full w-full overflow-hidden rounded-xl bg-[#F5F2EB] p-6 sm:p-8 flex flex-col justify-between text-[#111111]">
        {/* Decorative geometric circles behind genre stack */}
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
          {summary.topKdcCategories.slice(0, 5).map((cat, idx) => (
            <div key={cat.code} className="flex items-center gap-3">
              <span className="w-5 font-mono-num text-sm font-extrabold">
                {idx + 1}
              </span>
              <div
                className="bg-[#111111] px-4 py-2.5 text-[#F5F5F5] flex items-center justify-between gap-4"
                style={{ width: `${Math.max(58, 100 - idx * 10)}%` }}
              >
                <span className="text-lg sm:text-xl font-extrabold tracking-tight truncate">
                  {cat.code} {cat.name}
                </span>
                <span
                  className="font-mono-num text-xs font-bold px-2 py-0.5 text-[#111111] shrink-0"
                  style={{ backgroundColor: cat.color }}
                >
                  {cat.count}권
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="relative z-10 text-center">
          <p className="text-xs font-semibold text-[#111111]/70">
            1위 분야: {summary.topKdcCategories[0]?.code}{' '}
            {summary.topKdcCategories[0]?.name}
          </p>
        </div>
      </div>
    ),

    // Slide 3: Reading Age (Reference Card 2: Giant outlined lime numeral + fine black swirl line)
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
            당신의 독서 나이
          </p>
          <p className="mt-1 text-[11px] font-medium text-[#111111]/65">
            이용 도서의 평균 발행연도({summary.averagePublishYear}년) 비교 기반
          </p>
        </div>

        <div className="relative z-10 my-auto text-center">
          <p
            className="font-display text-[108px] sm:text-[132px] font-black leading-none tracking-tighter text-[#9FE832]"
            style={{
              WebkitTextStroke: '3px #111111',
            }}
          >
            {summary.readingAge}
          </p>
          <p className="mx-auto mt-4 max-w-sm text-sm font-bold leading-relaxed text-[#111111]">
            {summary.readingAgeComment}
          </p>
        </div>

        <div className="relative z-10 text-center pb-2">
          <span className="inline-block rounded-full bg-[#111111] px-4 py-1.5 text-xs font-semibold text-[#F5F5F5]">
            재미로 보는 발행연도 세대 지수
          </span>
        </div>
      </div>
    ),

    // Slide 4: Monthly Activity + Final Summary Card (Share & PNG Download)
    (
      <div className="relative h-full w-full overflow-hidden rounded-xl bg-[#181818] p-6 sm:p-8 flex flex-col justify-between text-[#F5F5F5] border border-white/10">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#C9F56A]">
              2026 LIBRARY WRAPPED · 종합 카드
            </span>
            <span className="font-mono-num text-[11px] text-[#A7A7A7]">
              {summary.periodLabel}
            </span>
          </div>
          <h3 className="mt-2 text-2xl sm:text-3xl font-extrabold leading-snug">
            {summary.tasteSummaryTitle}
          </h3>
          <p className="mt-1.5 text-xs sm:text-sm text-[#A7A7A7] leading-relaxed">
            {summary.tasteSummaryDescription}
          </p>
        </div>

        {/* Monthly Activity Sparkbars */}
        <div className="my-4 rounded-lg bg-[#222222] p-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-[#F5F5F5]">월별 독서 활동</span>
            <span className="font-semibold text-[#C9F56A]">
              {summary.activityRankLabel}
            </span>
          </div>
          <div className="grid grid-cols-11 gap-1.5 items-end h-20">
            {summary.monthlyActivity.map((m) => {
              const total = m.loans + m.readingLogs;
              const pct = Math.round((total / maxMonthly) * 100);
              return (
                <div key={m.month} className="flex flex-col items-center gap-1 h-full justify-end">
                  <div
                    className="w-full rounded-t bg-[#C9F56A]"
                    style={{ height: `${Math.max(8, pct * 0.55)}px` }}
                    title={`${m.month}: 대출 ${m.loans} / 기록 ${m.readingLogs}`}
                  />
                  <span className="font-mono-num text-[10px] text-[#A7A7A7]">
                    {m.month.replace('월', '')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Books Row */}
        <div>
          <p className="mb-2 text-xs font-semibold text-[#A7A7A7]">
            올해를 대표하는 나의 책
          </p>
          <div className="grid grid-cols-5 gap-2">
            {summary.topBookIds.map((bid) => {
              const b = books.find((item) => item.bookId === bid);
              if (!b) return null;
              return (
                <button
                  key={bid}
                  type="button"
                  onClick={() => onNavigate({ name: 'book', bookId: bid })}
                  className="text-left hover:opacity-90"
                >
                  <BookCover book={b} compact />
                </button>
              );
            })}
          </div>
        </div>

        {/* Export & Share Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={handleDownloadCard}
            className="inline-flex items-center gap-2 rounded-full bg-[#C9F56A] px-5 py-2.5 text-xs font-bold text-[#080808] hover:bg-[#d8fa8a]"
          >
            <Download className="h-4 w-4" />
            <span>결산 이미지 카드 저장</span>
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

  return (
    <div className="space-y-6 pb-12">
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
              분석 기간: {summary.periodLabel} · 시연용 데이터
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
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

      {viewMode === 'story' ? (
        <div className="mx-auto max-w-[460px] space-y-4">
          {/* Progress Segmented Bars */}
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

          {/* Active Story Card */}
          <div className="h-[580px] sm:h-[620px]">{slides[slideIndex]}</div>

          {/* Story Controls */}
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
    </div>
  );
};
