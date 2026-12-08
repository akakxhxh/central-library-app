import React, { useState } from 'react';
import { ArrowLeft, Info } from 'lucide-react';
import { ADMIN_ANALYTICS_DEMO, KDC_CATEGORIES } from '../data/mockData';
import { AppRoute } from '../types/library';

interface AdminDashboardPageProps {
  onNavigate: (route: AppRoute) => void;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  onNavigate,
}) => {
  const [demandFilter, setDemandFilter] = useState<'all' | 'expand' | 'steady'>('all');

  const { totals, favoriteAuthorsRank, ageGroupFavorites, monthlyTrend, collectionDemandMetrics } =
    ADMIN_ANALYTICS_DEMO;

  const totalCollection = KDC_CATEGORIES.reduce(
    (acc, c) => acc + c.collectionCount,
    0
  );
  const totalLoans = KDC_CATEGORIES.reduce((acc, c) => acc + c.loanCount, 0);

  const filteredDemand = collectionDemandMetrics.filter((row) => {
    if (demandFilter === 'expand') return row.interestRatio >= 1.2;
    if (demandFilter === 'steady') return row.interestRatio < 1.2;
    return true;
  });

  // Donut chart segments for KDC collection holdings
  let cumulativePct = 0;
  const donutSegments = KDC_CATEGORIES.map((cat) => {
    const pct = (cat.collectionCount / totalCollection) * 100;
    const start = cumulativePct;
    cumulativePct += pct;
    return { ...cat, pct, start };
  });

  // Line chart coordinates for monthly loans & reading logs
  const chartW = 640;
  const chartH = 180;
  const maxTrendVal = 310;
  const getPoint = (idx: number, val: number) => {
    const x = 32 + (idx / (monthlyTrend.length - 1)) * (chartW - 64);
    const y = chartH - 24 - (val / maxTrendVal) * (chartH - 44);
    return { x, y };
  };
  const loanPath = monthlyTrend
    .map((m, i) => {
      const p = getPoint(i, m.loans);
      return `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`;
    })
    .join(' ');
  const logPath = monthlyTrend
    .map((m, i) => {
      const p = getPoint(i, m.readingLogs);
      return `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`;
    })
    .join(' ');

  return (
    <div className="space-y-8 pb-12">
      {/* Admin Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DDE4EC] pb-5 dark:border-white/10">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#006EB5] dark:text-[#C9F56A]">
            <span>중앙도서관 사서 · 도서관 운영 분석</span>
            <span aria-hidden="true">·</span>
            <span>장서 확보 의사결정 지원 (별도 시연 페이지)</span>
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
            중앙도서관 사서·관리자 대시보드
          </h1>
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#64748B] dark:text-[#A7A7A7]">
            <Info className="h-3.5 w-3.5 shrink-0 text-[#006EB5] dark:text-[#C9F56A]" />
            <span>{ADMIN_ANALYTICS_DEMO.dataScaleNote}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate({ name: 'home' })}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#DDE4EC] bg-white px-4 py-2 text-xs font-semibold text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>이용자 홈페이지로 돌아가기</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-[#DDE4EC] bg-white p-4 shadow-xs dark:border-white/10 dark:bg-[#1B1B1B]">
          <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">보유 장서 (실제 기준 규모)</p>
          <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
            {totals.books.toLocaleString()}종
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#A7A7A7] font-mono-num">
            작가 {totals.authors.toLocaleString()}건
          </p>
        </div>
        <div className="rounded-lg border border-[#DDE4EC] bg-white p-4 shadow-xs dark:border-white/10 dark:bg-[#1B1B1B]">
          <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">시연용 가상 이용자</p>
          <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
            {totals.members}명
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#A7A7A7] font-mono-num">
            생성 라이브러리 {totals.libraries}개
          </p>
        </div>
        <div className="rounded-lg border border-[#DDE4EC] bg-white p-4 shadow-xs dark:border-white/10 dark:bg-[#1B1B1B]">
          <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">시연 기간 대출 기록 (1~11월)</p>
          <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#006EB5] dark:text-[#C9F56A]">
            {totals.loans.toLocaleString()}건
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">가상 시뮬레이션 집계</p>
        </div>
        <div className="rounded-lg border border-[#DDE4EC] bg-white p-4 shadow-xs dark:border-white/10 dark:bg-[#1B1B1B]">
          <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">이용자 직접 독서 기록</p>
          <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
            {totals.readingLogs.toLocaleString()}건
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#A7A7A7] font-mono-num">
            커뮤니티 글 {totals.posts}건
          </p>
        </div>
      </div>

      {/* Row 1: Monthly Activity Line Chart + KDC Holdings Donut Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-lg border border-[#DDE4EC] bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#1B1B1B]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                월별 대출 및 독서 활동 추이
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                2026년 1월 — 11월 가상 이용자 100명 기준 월간 추이
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#64748B] dark:text-[#A7A7A7]">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#006EB5] dark:bg-[#C9F56A]" />
                대출 건수
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#3445B4] dark:bg-[#B4C9E1]" />
                독서 기록
              </span>
            </div>
          </div>

          <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-48 overflow-visible">
            {[0, 100, 200, 300].map((tick) => {
              const y = chartH - 24 - (tick / maxTrendVal) * (chartH - 44);
              return (
                <g key={tick}>
                  <line
                    x1="28"
                    x2={chartW - 20}
                    y1={y}
                    y2={y}
                    className="stroke-[#DDE4EC] dark:stroke-white/10"
                    strokeDasharray="3 3"
                  />
                  <text
                    x="0"
                    y={y + 4}
                    className="fill-[#64748B] dark:fill-[#A7A7A7]"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            <path
              d={loanPath}
              fill="none"
              className="stroke-[#006EB5] dark:stroke-[#C9F56A]"
              strokeWidth="2.5"
            />
            <path
              d={logPath}
              fill="none"
              className="stroke-[#3445B4] dark:stroke-[#B4C9E1]"
              strokeWidth="2.5"
            />

            {monthlyTrend.map((m, idx) => {
              const p1 = getPoint(idx, m.loans);
              const p2 = getPoint(idx, m.readingLogs);
              return (
                <g key={m.month}>
                  <circle
                    cx={p1.x}
                    cy={p1.y}
                    r="3.5"
                    className="fill-[#006EB5] dark:fill-[#C9F56A]"
                  />
                  <circle
                    cx={p2.x}
                    cy={p2.y}
                    r="3.5"
                    className="fill-[#3445B4] dark:fill-[#B4C9E1]"
                  />
                  <text
                    x={p1.x}
                    y={chartH - 4}
                    textAnchor="middle"
                    className="fill-[#64748B] dark:fill-[#A7A7A7]"
                    fontSize="10"
                  >
                    {m.month}
                  </text>
                </g>
              );
            })}
          </svg>
        </section>

        {/* KDC Holdings Donut Chart */}
        <section className="lg:col-span-5 rounded-lg border border-[#DDE4EC] bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#1B1B1B]">
          <h2 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
            분야별 장서 보유 현황 (KDC 10대 분류)
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
            총 {totalCollection.toLocaleString()}종 구성비
          </p>

          <div className="mt-4 flex flex-col sm:flex-row items-center gap-6">
            <svg viewBox="0 0 120 120" className="h-36 w-36 shrink-0 -rotate-90">
              {donutSegments.map((seg) => {
                const radius = 44;
                const circumference = 2 * Math.PI * radius;
                const dash = (seg.pct / 100) * circumference;
                const offset = -((seg.start / 100) * circumference);
                return (
                  <circle
                    key={seg.code}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="transparent"
                    stroke={seg.color}
                    strokeWidth="16"
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={offset}
                  />
                );
              })}
            </svg>

            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs flex-1 w-full">
              {donutSegments.map((seg) => (
                <div key={seg.code} className="flex items-center justify-between gap-1">
                  <span className="flex items-center gap-1.5 truncate text-[#212529] dark:text-[#D4D4D4]">
                    <span
                      className="h-2.5 w-2.5 rounded-sm border border-black/15 shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="truncate">
                      {seg.code} {seg.name}
                    </span>
                  </span>
                  <span className="font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                    {seg.pct.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: KDC Usage Bar Chart + Favorite Authors Rank + Age Group Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* KDC Usage Bar Chart */}
        <section className="lg:col-span-5 rounded-lg border border-[#DDE4EC] bg-white p-5 space-y-3 shadow-xs dark:border-white/10 dark:bg-[#1B1B1B]">
          <div>
            <h2 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
              분야별 도서 이용 현황 (시연 대출 분포)
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
              누적 {totalLoans.toLocaleString()}건 기준 KDC 분야별 이용 비중
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            {KDC_CATEGORIES.map((cat) => {
              const usagePct = (cat.loanCount / totalLoans) * 100;
              return (
                <div key={cat.code} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#212529] dark:text-[#F5F5F5]">
                      {cat.code} {cat.name}
                    </span>
                    <span className="font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                      {cat.loanCount}건 ({usagePct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#EAF2F8] overflow-hidden dark:bg-[#252525]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, usagePct * 4.5)}%`,
                        backgroundColor: cat.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Favorite Authors & Age Group Preferences */}
        <section className="lg:col-span-7 space-y-6">
          <div className="rounded-lg border border-[#DDE4EC] bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#1B1B1B]">
            <h2 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
              이용자 선호 작가 순위 (시연 데이터)
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#DDE4EC] text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                    <th className="py-2 pr-2">순위</th>
                    <th className="py-2 px-2">작가명</th>
                    <th className="py-2 px-2">주 분야</th>
                    <th className="py-2 px-2 text-right">선호 등록 수</th>
                    <th className="py-2 pl-2 text-right">작품 대출 수</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDE4EC] dark:divide-white/5">
                  {favoriteAuthorsRank.map((row, idx) => (
                    <tr
                      key={row.authorId}
                      className="hover:bg-[#EAF2F8]/60 dark:hover:bg-[#252525]"
                    >
                      <td className="py-2.5 pr-2 font-mono-num font-bold text-[#006EB5] dark:text-[#C9F56A]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-2 font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({ name: 'author', authorId: row.authorId })
                          }
                          className="hover:text-[#006EB5] hover:underline"
                        >
                          {row.name}
                        </button>
                      </td>
                      <td className="py-2.5 px-2 text-[#64748B] dark:text-[#A7A7A7]">
                        {row.primaryKdc}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-[#212529] dark:text-[#F5F5F5]">
                        {row.favoriteCount}명
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                        {row.loanCount}건
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-lg border border-[#DDE4EC] bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#1B1B1B]">
            <h2 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
              연령대별 선호 작가 및 주요 관심 분야
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#DDE4EC] text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                    <th className="py-2 pr-3">연령대</th>
                    <th className="py-2 px-2">상위 선호 작가</th>
                    <th className="py-2 pl-2 text-right">최다 이용 분야</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDE4EC] dark:divide-white/5">
                  {ageGroupFavorites.map((row) => (
                    <tr
                      key={row.ageGroup}
                      className="hover:bg-[#EAF2F8]/60 dark:hover:bg-[#252525]"
                    >
                      <td className="py-2.5 pr-3 font-bold text-[#183B60] dark:text-[#F5F5F5]">
                        {row.ageGroup}
                      </td>
                      <td className="py-2.5 px-2 text-[#212529] dark:text-[#D4D4D4]">
                        {row.topAuthors.join(' · ')}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono-num font-semibold text-[#006EB5] dark:text-[#C9F56A]">
                        {row.topKdc}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: Collection Demand & Acquisition Review Table */}
      <section className="rounded-lg border border-[#DDE4EC] bg-white p-5 space-y-4 shadow-xs dark:border-white/10 dark:bg-[#1B1B1B]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
              장서 대비 이용자 관심도 및 추가 장서 확보 검토
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
              장서 관심도(이용 비중 ÷ 장서 비중) 1.2 이상인 분야는 추가 장서 확충 우선 검토 대상입니다.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: '전체' },
                { id: 'expand', label: '확충 권장 (≥ 1.20)' },
                { id: 'steady', label: '안정 유지' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDemandFilter(tab.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  demandFilter === tab.id
                    ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                    : 'border border-[#DDE4EC] bg-[#F5F7FA] text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DDE4EC] text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                <th className="py-2.5 pr-3">KDC 분야</th>
                <th className="py-2.5 px-3 text-right">장서 보유 비중</th>
                <th className="py-2.5 px-3 text-right">이용 비중</th>
                <th className="py-2.5 px-3 text-right">관심도 지수</th>
                <th className="py-2.5 pl-3">장서 확보 검토 의견</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDE4EC] dark:divide-white/5">
              {filteredDemand.map((row) => {
                const highDemand = row.interestRatio >= 1.2;
                return (
                  <tr
                    key={row.kdc}
                    className="hover:bg-[#EAF2F8]/60 dark:hover:bg-[#252525]"
                  >
                    <td className="py-3 pr-3 font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      {row.kdc}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                      {row.holdingsShare.toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-[#212529] dark:text-[#F5F5F5]">
                      {row.usageShare.toFixed(1)}%
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono-num font-bold ${
                        highDemand
                          ? 'text-[#006EB5] dark:text-[#C9F56A]'
                          : 'text-[#64748B] dark:text-[#A7A7A7]'
                      }`}
                    >
                      {row.interestRatio.toFixed(2)}x
                    </td>
                    <td className="py-3 pl-3 text-[#212529] dark:text-[#D4D4D4]">
                      {row.recommendation}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
