import React from 'react';
import type { AdminKdcDemandRow } from '../../types/library';

interface MonthlyTrendPoint {
  month: number;
  label: string;
  loanCount: number;
  manualLogCount: number;
  distinctBooks?: number;
}

export const MonthlyActivityDualChart: React.FC<{
  data: MonthlyTrendPoint[];
  subtitle: string;
}> = ({ data, subtitle }) => {
  const chartW = 680;
  const chartH = 210;
  const padLeft = 36;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 28;

  const rawMax = Math.max(
    10,
    ...data.map((d) => Math.max(d.loanCount, d.manualLogCount))
  );
  const step = rawMax <= 40 ? 10 : rawMax <= 200 ? 50 : 100;
  const maxY = Math.ceil(rawMax / step) * step;
  const ticks = [0, Math.round(maxY * 0.33), Math.round(maxY * 0.66), maxY];

  const getPoint = (idx: number, val: number) => {
    const denom = Math.max(1, data.length - 1);
    const x = padLeft + (idx / denom) * (chartW - padLeft - padRight);
    const y =
      chartH - padBottom - (val / Math.max(1, maxY)) * (chartH - padTop - padBottom);
    return { x, y };
  };

  const loanPath = data
    .map((m, i) => {
      const p = getPoint(i, m.loanCount);
      return `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    })
    .join(' ');

  const logPath = data
    .map((m, i) => {
      const p = getPoint(i, m.manualLogCount);
      return `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 dark:border-white/10 dark:bg-[#161616]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
            월별 대출 및 직접 독서 기록 추이
          </h3>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A7A7A7]">{subtitle}</p>
        </div>
        <div className="flex items-center gap-4 text-xs text-[#475569] dark:text-[#D4D4D4]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#006EB5] dark:bg-[#7CC4FA]" />
            대출 건수 (loans)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#183B60] dark:bg-[#C9F56A]" />
            직접 독서 기록 (reading_logs)
          </span>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          className="h-52 w-full min-w-[460px] overflow-visible"
          role="img"
          aria-label="월별 대출 및 독서 기록 추이 차트"
        >
          {ticks.map((tick) => {
            const y =
              chartH -
              padBottom -
              (tick / Math.max(1, maxY)) * (chartH - padTop - padBottom);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  x2={chartW - padRight}
                  y1={y}
                  y2={y}
                  className="stroke-[#E2E8F0] dark:stroke-white/10"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[#64748B] dark:fill-[#A7A7A7]"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {data.length > 0 && (
            <>
              <path
                d={loanPath}
                fill="none"
                className="stroke-[#006EB5] dark:stroke-[#7CC4FA]"
                strokeWidth="2.4"
              />
              <path
                d={logPath}
                fill="none"
                className="stroke-[#183B60] dark:stroke-[#C9F56A]"
                strokeWidth="2.4"
              />
            </>
          )}

          {data.map((m, idx) => {
            const p1 = getPoint(idx, m.loanCount);
            const p2 = getPoint(idx, m.manualLogCount);
            return (
              <g key={m.month}>
                <circle
                  cx={p1.x}
                  cy={p1.y}
                  r="3.5"
                  className="fill-[#006EB5] dark:fill-[#7CC4FA]"
                >
                  <title>{`${m.label} 대출 ${m.loanCount.toLocaleString()}건`}</title>
                </circle>
                <circle
                  cx={p2.x}
                  cy={p2.y}
                  r="3.5"
                  className="fill-[#183B60] dark:fill-[#C9F56A]"
                >
                  <title>{`${m.label} 독서기록 ${m.manualLogCount.toLocaleString()}건`}</title>
                </circle>
                <text
                  x={p1.x}
                  y={chartH - 6}
                  textAnchor="middle"
                  className="fill-[#64748B] dark:fill-[#A7A7A7]"
                  fontSize="10"
                >
                  {m.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
};

export const KdcShareComparisonChart: React.FC<{
  rows: AdminKdcDemandRow[];
}> = ({ rows }) => {
  const maxPct = Math.max(
    10,
    ...rows.map((r) => Math.max(r.copySharePct, r.loanSharePct))
  );

  return (
    <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 dark:border-white/10 dark:bg-[#161616]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
            KDC 분야별 보유 권수 비중 vs 누적 대출 비중
          </h3>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A7A7A7]">
            보유 권수(copy_count) 대비 대출(total_loans) 비중 차이 비교
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-[#475569] dark:text-[#D4D4D4]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#94A3B8] dark:bg-white/35" />
            보유 권수 비중(%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#006EB5] dark:bg-[#7CC4FA]" />
            누적 대출 비중(%)
          </span>
        </div>
      </div>

      <div className="space-y-3">
        {rows.map((row) => {
          const copyWidth = (row.copySharePct / maxPct) * 100;
          const loanWidth = (row.loanSharePct / maxPct) * 100;
          return (
            <div key={row.kdcCode} className="space-y-1">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="font-semibold text-[#183B60] dark:text-[#F5F5F5] truncate">
                  {row.kdcCode} {row.kdcName}
                </span>
                <span className="font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7] shrink-0">
                  권수 {row.copySharePct.toFixed(1)}% · 대출 {row.loanSharePct.toFixed(1)}% (
                  <span
                    className={
                      row.demandGapPctP > 0
                        ? 'font-bold text-[#006EB5] dark:text-[#C9F56A]'
                        : row.demandGapPctP < 0
                          ? 'text-[#64748B] dark:text-[#A7A7A7]'
                          : ''
                    }
                  >
                    {row.demandGapPctP >= 0 ? '+' : ''}
                    {row.demandGapPctP.toFixed(2)}%p
                  </span>
                  )
                </span>
              </div>
              <div className="space-y-1">
                <div className="h-2 w-full bg-[#F1F5F9] dark:bg-[#232323]">
                  <div
                    className="h-full bg-[#94A3B8] dark:bg-white/40"
                    style={{ width: `${Math.min(100, copyWidth)}%` }}
                  />
                </div>
                <div className="h-2 w-full bg-[#EAF2F8] dark:bg-[#232323]">
                  <div
                    className="h-full bg-[#006EB5] dark:bg-[#7CC4FA]"
                    style={{ width: `${Math.min(100, loanWidth)}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export const RelativeDemandIndexChart: React.FC<{
  rows: AdminKdcDemandRow[];
}> = ({ rows }) => {
  const maxIdx = Math.max(
    1.5,
    ...rows.map((r) => r.relativeDemandIndex ?? 0)
  );
  const baselinePct = (1.0 / maxIdx) * 100;

  return (
    <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 dark:border-white/10 dark:bg-[#161616]">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
          KDC 분야별 상대 수요지수 (기준선 1.00)
        </h3>
        <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A7A7A7]">
          (분야 누적대출÷보유권수) ÷ (전체 누적대출÷전체 보유권수). 1.00 초과 시 전체 평균 대비 회전율 높음
        </p>
      </div>

      <div className="relative space-y-2.5">
        {rows.map((row) => {
          const val = row.relativeDemandIndex;
          const widthPct = val !== null ? (val / maxIdx) * 100 : 0;
          const isHigh = val !== null && val >= 1.2;
          const isLow = val !== null && val <= 0.8;
          return (
            <div key={row.kdcCode} className="grid grid-cols-12 items-center gap-2 text-xs">
              <div className="col-span-4 sm:col-span-3 truncate font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                {row.kdcCode} {row.kdcName}
              </div>
              <div className="col-span-6 sm:col-span-7 relative h-5 bg-[#F5F7FA] border border-[#E2E8F0] dark:bg-[#222222] dark:border-white/10">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${Math.min(100, widthPct)}%`,
                    backgroundColor: isHigh
                      ? '#006EB5'
                      : isLow
                        ? '#94A3B8'
                        : '#183B60',
                  }}
                />
                <div
                  aria-hidden="true"
                  title="전체 평균 기준선 (1.00)"
                  className="absolute inset-y-0 border-l-2 border-dashed border-[#DC2626] dark:border-[#F87171]"
                  style={{ left: `${Math.min(99, baselinePct)}%` }}
                />
              </div>
              <div
                className={`col-span-2 text-right font-mono-num font-bold ${
                  isHigh
                    ? 'text-[#006EB5] dark:text-[#C9F56A]'
                    : isLow
                      ? 'text-[#64748B] dark:text-[#A7A7A7]'
                      : 'text-[#183B60] dark:text-[#F5F5F5]'
                }`}
              >
                {val !== null ? `${val.toFixed(2)}x` : '-'}
              </div>
            </div>
          );
        })}
        <p className="pt-1 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
          * 붉은 점선은 전체 평균 기준선(1.00x)입니다. 참고 지표이며 단독으로 복본 부족을 증명하지 않습니다.
        </p>
      </div>
    </section>
  );
};

export const UnusedRatioBarChart: React.FC<{
  rows: AdminKdcDemandRow[];
}> = ({ rows }) => {
  return (
    <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 dark:border-white/10 dark:bg-[#161616]">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
          KDC 분야별 원본 데이터상 미이용 도서(누적 대출 0건) 비율
        </h3>
        <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A7A7A7]">
          원본 데이터(book_popularity) 기준 누적 대출 0건 종수 비율 현황입니다. (도서 폐기 기준 지표 아님)
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
        {rows.map((row) => (
          <div key={row.kdcCode} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#212529] dark:text-[#F5F5F5]">
                {row.kdcCode} {row.kdcName}
              </span>
              <span className="font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                {row.unusedTitleCount.toLocaleString()}종 / {row.unusedTitleRatePct.toFixed(1)}%
              </span>
            </div>
            <div className="h-2 w-full bg-[#F1F5F9] dark:bg-[#232323]">
              <div
                className="h-full bg-[#64748B] dark:bg-[#A7A7A7]"
                style={{ width: `${Math.min(100, row.unusedTitleRatePct)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
