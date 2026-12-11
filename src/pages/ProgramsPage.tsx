import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Info,
  List,
  MapPin,
  Search,
  Users,
} from 'lucide-react';
import { MOCK_CALENDAR_EVENTS, MOCK_PROGRAMS } from '../data/mockData';
import {
  AppRoute,
  MemberProfile,
  ProgramCategory,
  ProgramStatus,
} from '../types/library';

interface ProgramsPageProps {
  initialCategory?: ProgramCategory | 'all';
  initialProgramId?: number;
  initialView?: 'list' | 'calendar';
  currentUser: MemberProfile | null;
  onNavigate: (route: AppRoute) => void;
  onToggleApplyProgram: (programId: number) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

const CATEGORIES: ('all' | ProgramCategory)[] = [
  'all',
  '독서문화',
  '작가와의 만남',
  '북토크·강연',
  '어린이',
  '청소년',
  '성인',
  '독서동아리',
  '전시·문화행사',
];

const STATUS_BADGE: Record<ProgramStatus, string> = {
  '접수 중': 'bg-[#287A50]/15 text-[#287A50] dark:bg-[#C9F56A]/20 dark:text-[#C9F56A]',
  '모집 예정': 'bg-[#D5E7F5] text-[#006EB5] dark:bg-[#B4C9E1]/20 dark:text-[#B4C9E1]',
  '접수 마감': 'bg-[#C62828]/10 text-[#C62828] dark:bg-[#E5B5C5]/20 dark:text-[#E5B5C5]',
  '운영 종료': 'bg-[#EAF2F8] text-[#64748B] dark:bg-white/10 dark:text-[#A7A7A7]',
};

const EVENT_TYPE_COLOR: Record<string, string> = {
  '정기 휴관': '#E57373',
  프로그램: '#C9F56A',
  '작가 행사': '#E5B5C5',
  전시: '#B4C9E1',
  '접수 기간': '#E1CF9E',
  '특별 운영': '#A5E3BE',
};

export const ProgramsPage: React.FC<ProgramsPageProps> = ({
  initialCategory = 'all',
  initialProgramId,
  initialView = 'list',
  currentUser,
  onToggleApplyProgram,
  onOpenAuth,
}) => {
  const [view, setView] = useState<'list' | 'calendar'>(initialView);
  const [category, setCategory] = useState<'all' | ProgramCategory>(initialCategory);
  const [statusFilter, setStatusFilter] = useState<'전체' | ProgramStatus>('전체');
  const [query, setQuery] = useState('');
  const [selectedProgramId, setSelectedProgramId] = useState<number | undefined>(
    initialProgramId
  );
  const [page, setPage] = useState(1);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>('2026-12-19');

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    setCategory(initialCategory);
    setPage(1);
  }, [initialCategory]);

  useEffect(() => {
    setSelectedProgramId(initialProgramId);
  }, [initialProgramId]);

  const filteredPrograms = MOCK_PROGRAMS.filter((p) => {
    if (category !== 'all' && p.category !== category) return false;
    if (statusFilter !== '전체' && p.status !== statusFilter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.targetAudience.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filteredPrograms.length / pageSize));
  const pagedPrograms = filteredPrograms.slice(
    (page - 1) * pageSize,
    page * pageSize
  );

  const selectedProgram = selectedProgramId
    ? MOCK_PROGRAMS.find((p) => p.programId === selectedProgramId)
    : undefined;

  // December 2026 Calendar grid (Dec 1, 2026 is Tuesday -> index 2)
  const daysInDec = 31;
  const startDayOffset = 2;
  const calendarCells: (number | null)[] = [
    ...Array.from({ length: startDayOffset }, () => null),
    ...Array.from({ length: daysInDec }, (_, i) => i + 1),
  ];
  const selectedDayEvents = MOCK_CALENDAR_EVENTS.filter(
    (ev) => ev.date === selectedCalendarDate
  );

  return (
    <div className="space-y-7 pb-12">
      {/* Header & View Toggle */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DDE4EC] pb-4 dark:border-white/10">
        <div>
          <p className="text-[11px] font-bold tracking-[0.14em] text-[#006EB5] dark:text-[#7CC4FA]">
            READING &amp; CULTURAL PROGRAMS
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
            독서문화 프로그램 및 도서관 일정
          </h1>
          <p className="mt-1.5 text-sm text-[#64748B] dark:text-[#A7A7A7]">
            중앙도서관의 세대별 독서교실, 작가와의 만남, 북토크, 전시 및 월간 운영 일정을 확인하세요.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setView('list');
              setSelectedProgramId(undefined);
            }}
            className={`inline-flex items-center gap-1.5 rounded-sm px-4 py-2 text-xs font-bold transition-colors ${
              view === 'list'
                ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                : 'border border-[#DDE4EC] bg-white text-[#334155] hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            <span>프로그램 목록 ({MOCK_PROGRAMS.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setView('calendar');
              setSelectedProgramId(undefined);
            }}
            className={`inline-flex items-center gap-1.5 rounded-sm px-4 py-2 text-xs font-bold transition-colors ${
              view === 'calendar'
                ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                : 'border border-[#DDE4EC] bg-white text-[#334155] hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            <span>도서관 일정 (12월 달력)</span>
          </button>
        </div>
      </div>

      {view === 'calendar' ? (
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Calendar Grid */}
          <div className="xl:col-span-8 rounded-sm bg-white border border-[#DDE4EC] p-5 space-y-4 dark:bg-[#1A1A1A] dark:border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5] font-mono-num">
                2026년 12월 도서관 일정
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                {Object.entries(EVENT_TYPE_COLOR).map(([type, color]) => (
                  <span key={type} className="inline-flex items-center gap-1">
                    <span
                      className="h-2.5 w-2.5 rounded-[2px] border border-black/15"
                      style={{ backgroundColor: color }}
                    />
                    {type}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-[#64748B] dark:text-[#A7A7A7]">
              {['일', '월 (휴관)', '화', '수', '목', '금', '토'].map((d) => (
                <div key={d} className="py-1.5">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((day, idx) => {
                if (!day) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="h-20 rounded-sm bg-[#F5F7FA] dark:bg-[#141414]"
                    />
                  );
                }
                const dateStr = `2026-12-${String(day).padStart(2, '0')}`;
                const dayEvents = MOCK_CALENDAR_EVENTS.filter(
                  (e) => e.date === dateStr
                );
                const isSelected = selectedCalendarDate === dateStr;
                const isClosed = dayEvents.some((e) => e.type === '정기 휴관');

                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => setSelectedCalendarDate(dateStr)}
                    className={`flex h-20 flex-col items-start justify-between rounded-sm p-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#EAF2F8] ring-2 ring-[#006EB5] dark:bg-[#282828] dark:ring-[#C9F56A]'
                        : isClosed
                          ? 'border border-[#C62828]/25 bg-[#C62828]/5 hover:bg-[#C62828]/10 dark:border-transparent dark:bg-[#221919] dark:hover:bg-[#2B2020]'
                          : 'border border-[#DDE4EC] bg-[#F5F7FA] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#202020] dark:hover:bg-[#282828]'
                    }`}
                  >
                    <span
                      className={`font-mono-num text-xs font-bold ${
                        isClosed
                          ? 'text-[#C62828] dark:text-[#E57373]'
                          : 'text-[#183B60] dark:text-[#F5F5F5]'
                      }`}
                    >
                      {day}
                    </span>
                    <div className="w-full space-y-0.5 overflow-hidden">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <div
                          key={ev.eventId}
                          className="truncate rounded-[2px] px-1 py-0.5 text-[10px] font-semibold text-[#080808] border border-black/10"
                          style={{
                            backgroundColor:
                              EVENT_TYPE_COLOR[ev.type] ?? '#C9F56A',
                          }}
                        >
                          {ev.title}
                        </div>
                      ))}
                      {dayEvents.length > 2 && (
                        <p className="text-[10px] text-[#64748B] dark:text-[#A7A7A7]">
                          +{dayEvents.length - 2}건
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Event Details */}
          <div className="xl:col-span-4 rounded-sm bg-white border border-[#DDE4EC] p-5 space-y-4 dark:bg-[#1A1A1A] dark:border-white/10">
            <div>
              <p className="font-mono-num text-xs font-bold text-[#006EB5] dark:text-[#7CC4FA]">
                {selectedCalendarDate}
              </p>
              <h3 className="mt-1 text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                선택한 날짜의 주요 일정
              </h3>
            </div>

            {selectedDayEvents.length === 0 ? (
              <p className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 text-xs text-[#64748B] dark:border-white/10 dark:bg-[#222222] dark:text-[#A7A7A7]">
                해당 날짜에 등록된 특별 행사나 휴관 일정이 없습니다. 정상 개관(09:00~22:00) 합니다.
              </p>
            ) : (
              <div className="space-y-3">
                {selectedDayEvents.map((ev) => (
                  <div
                    key={ev.eventId}
                    className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-2 dark:border-white/10 dark:bg-[#222222]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="rounded-[2px] border border-black/10 px-2 py-0.5 text-[11px] font-bold text-[#080808]"
                        style={{
                          backgroundColor:
                            EVENT_TYPE_COLOR[ev.type] ?? '#C9F56A',
                        }}
                      >
                        {ev.type}
                      </span>
                      <span className="font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                        {ev.time}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      {ev.title}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                      {ev.location}
                    </p>
                    <p className="text-xs text-[#334155] dark:text-[#D4D4D4] leading-relaxed">
                      {ev.description}
                    </p>
                    {ev.linkedProgramId && (
                      <button
                        type="button"
                        onClick={() => {
                          setView('list');
                          setSelectedProgramId(ev.linkedProgramId);
                        }}
                        className="text-xs font-semibold text-[#006EB5] hover:underline dark:text-[#7CC4FA]"
                      >
                        연계 프로그램 상세 보기 →
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-sm bg-[#EAF2F8] border border-[#DDE4EC] p-3 text-[11px] text-[#64748B] dark:border-white/10 dark:bg-[#202020] dark:text-[#A7A7A7]">
              * 위 일정은 중앙도서관 웹사이트 시연을 위한 가상 12월 운영 일정입니다.
            </div>
          </div>
        </section>
      ) : selectedProgram ? (
        /* Program Detail View */
        <section className="space-y-6">
          <button
            type="button"
            onClick={() => setSelectedProgramId(undefined)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>전체 프로그램 목록으로</span>
          </button>

          {(() => {
            const isApplied = currentUser?.appliedProgramIds.includes(
              selectedProgram.programId
            );
            const canApply = selectedProgram.status === '접수 중';

            return (
              <div className="rounded-sm bg-white border border-[#DDE4EC] p-6 sm:p-8 space-y-6 dark:bg-[#1A1A1A] dark:border-white/10">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-[#DDE4EC] pb-6 dark:border-white/10">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-[#006EB5] dark:text-[#7CC4FA]">
                        {selectedProgram.category}
                      </span>
                      <span
                        className={`rounded-sm px-2.5 py-0.5 font-semibold ${
                          STATUS_BADGE[selectedProgram.status]
                        }`}
                      >
                        {selectedProgram.status}
                      </span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                      {selectedProgram.title}
                    </h2>
                    <p className="text-sm text-[#334155] dark:text-[#D4D4D4] leading-relaxed max-w-3xl">
                      {selectedProgram.summary}
                    </p>
                  </div>

                  <div className="shrink-0 flex flex-col items-start md:items-end gap-2">
                    <button
                      type="button"
                      disabled={!canApply && !isApplied}
                      onClick={() => {
                        if (!currentUser) {
                          onOpenAuth('login');
                          return;
                        }
                        onToggleApplyProgram(selectedProgram.programId);
                      }}
                      className={`inline-flex items-center gap-2 rounded-sm px-5 py-2.5 text-sm font-bold transition-colors ${
                        isApplied
                          ? 'border border-[#287A50] bg-[#287A50]/10 text-[#287A50] dark:border-[#C9F56A] dark:bg-[#C9F56A]/15 dark:text-[#C9F56A]'
                          : canApply
                            ? 'bg-[#006EB5] text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]'
                            : 'bg-[#EAF2F8] text-[#64748B] cursor-not-allowed dark:bg-[#252525] dark:text-[#A7A7A7]'
                      }`}
                    >
                      {isApplied && <CheckCircle2 className="h-4 w-4" />}
                      <span>
                        {isApplied
                          ? '신청 완료 (취소 가능)'
                          : canApply
                            ? '프로그램 신청 (시연)'
                            : selectedProgram.status}
                      </span>
                    </button>
                    <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                      신청 현황: {selectedProgram.enrolledCount} /{' '}
                      {selectedProgram.capacity}명
                    </span>
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1 dark:border-white/10 dark:bg-[#222222]">
                    <p className="text-[#64748B] dark:text-[#A7A7A7]">참여 대상</p>
                    <p className="font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      {selectedProgram.targetAudience}
                    </p>
                  </div>
                  <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1 dark:border-white/10 dark:bg-[#222222]">
                    <p className="text-[#64748B] dark:text-[#A7A7A7]">운영 기간 · 시간</p>
                    <p className="font-mono-num font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      {selectedProgram.operationPeriod}
                    </p>
                  </div>
                  <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1 dark:border-white/10 dark:bg-[#222222]">
                    <p className="text-[#64748B] dark:text-[#A7A7A7]">접수 기간</p>
                    <p className="font-mono-num font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      {selectedProgram.registrationPeriod}
                    </p>
                  </div>
                  <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1 dark:border-white/10 dark:bg-[#222222]">
                    <p className="text-[#64748B] dark:text-[#A7A7A7]">장소 · 참가비</p>
                    <p className="font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      {selectedProgram.location} · {selectedProgram.fee}
                    </p>
                  </div>
                </div>

                {/* Purpose & Activities */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      기획 목적
                    </h3>
                    <p className="text-sm text-[#334155] dark:text-[#D4D4D4] leading-relaxed">
                      {selectedProgram.purpose}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      주요 활동 내용
                    </h3>
                    <ul className="space-y-1.5 text-sm text-[#334155] dark:text-[#D4D4D4]">
                      {selectedProgram.activities.map((act) => (
                        <li key={act} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 rounded-[1px] bg-[#006EB5] dark:bg-[#C9F56A] shrink-0" />
                          <span>{act}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Session Schedule */}
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                    회차별 세부 일정
                  </h3>
                  <div className="divide-y divide-[#DDE4EC] rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] dark:divide-white/10 dark:border-white/10 dark:bg-[#222222]">
                    {selectedProgram.sessions.map((s) => (
                      <div
                        key={s.session}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 text-xs sm:text-sm"
                      >
                        <div className="flex items-center gap-3">
                          <span className="rounded-sm bg-[#EAF2F8] px-2.5 py-0.5 font-mono-num text-xs font-bold text-[#006EB5] dark:bg-[#2E2E2E] dark:text-[#C9F56A]">
                            {s.session}
                          </span>
                          <span className="font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                            {s.topic}
                          </span>
                        </div>
                        <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                          {s.date}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Materials & Precautions */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#334155] rounded-sm border border-[#DDE4EC] bg-[#EAF2F8] p-4 dark:border-white/10 dark:bg-[#202020] dark:text-[#A7A7A7]">
                  <div>
                    <p className="font-bold text-[#183B60] dark:text-[#F5F5F5] mb-1">
                      준비물 및 신청 방법
                    </p>
                    <p>준비물: {selectedProgram.materials}</p>
                    <p className="mt-1">신청 절차: {selectedProgram.applyProcess}</p>
                  </div>
                  <div>
                    <p className="font-bold text-[#183B60] dark:text-[#F5F5F5] mb-1">
                      유의사항 (시연)
                    </p>
                    {selectedProgram.precautions.map((pre) => (
                      <p key={pre}>• {pre}</p>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}
        </section>
      ) : (
        /* Programs List View */
        <section className="space-y-5">
          {/* Category Underlined Tabs */}
          <nav
            aria-label="프로그램 분야"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-[#DDE4EC] dark:border-white/10"
          >
            {CATEGORIES.map((cat) => {
              const isActive = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategory(cat);
                    setPage(1);
                  }}
                  className={`border-b-2 px-3.5 py-2 text-[13px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'border-[#006EB5] text-[#183B60] dark:border-[#C9F56A] dark:text-[#C9F56A]'
                      : 'border-transparent text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
                  }`}
                >
                  {cat === 'all' ? '전체 강좌' : cat}
                </button>
              );
            })}
          </nav>

          {/* Search & Status Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-1 max-w-md items-center gap-2 rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2 focus-within:border-[#006EB5] dark:border-white/15 dark:bg-[#202020]">
              <Search className="h-4 w-4 text-[#64748B] dark:text-[#A7A7A7]" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="프로그램명, 대상, 내용 검색"
                className="w-full bg-transparent text-xs sm:text-sm text-[#212529] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['전체', '접수 중', '모집 예정', '접수 마감', '운영 종료'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setStatusFilter(st);
                      setPage(1);
                    }}
                    className={`rounded-sm px-3 py-1.5 text-xs font-semibold transition-colors ${
                      statusFilter === st
                        ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                        : 'border border-[#DDE4EC] bg-white text-[#64748B] hover:text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#222222] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
                    }`}
                  >
                    {st}
                  </button>
                )
              )}
            </div>
          </div>

          {/* Program Cards Grid */}
          {pagedPrograms.length === 0 ? (
            <div className="rounded-sm border border-[#DDE4EC] bg-white p-10 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7]">
              조건에 해당하는 독서문화 프로그램이 없습니다.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pagedPrograms.map((prog) => {
                const isApplied = currentUser?.appliedProgramIds.includes(
                  prog.programId
                );
                return (
                  <article
                    key={prog.programId}
                    onClick={() => setSelectedProgramId(prog.programId)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedProgramId(prog.programId);
                      }
                    }}
                    className="group cursor-pointer rounded-sm bg-white border border-[#DDE4EC] p-5 transition-colors hover:border-[#006EB5] hover:bg-[#F5F7FA] dark:bg-[#1A1A1A] dark:border-white/10 dark:hover:bg-[#232323] flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#006EB5] dark:text-[#7CC4FA]">
                          {prog.category}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {isApplied && (
                            <span className="rounded-sm bg-[#287A50] px-2 py-0.5 text-[11px] font-bold text-white dark:bg-[#C9F56A] dark:text-[#080808]">
                              신청됨
                            </span>
                          )}
                          <span
                            className={`rounded-sm px-2 py-0.5 text-[11px] font-semibold ${
                              STATUS_BADGE[prog.status]
                            }`}
                          >
                            {prog.status}
                          </span>
                        </div>
                      </div>
                      <h3 className="text-lg font-bold text-[#183B60] group-hover:text-[#006EB5] dark:text-[#F5F5F5] dark:group-hover:text-[#C9F56A] transition-colors">
                        {prog.title}
                      </h3>
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] line-clamp-2 leading-relaxed">
                        {prog.summary}
                      </p>
                    </div>

                    <div className="space-y-1.5 border-t border-[#DDE4EC] pt-3 text-xs text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                      <p className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-[#006EB5] dark:text-[#7CC4FA]" />
                        <span>
                          대상: {prog.targetAudience} · 정원{' '}
                          <span className="font-mono-num font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                            {prog.enrolledCount}/{prog.capacity}명
                          </span>
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5 font-mono-num">
                        <CalendarDays className="h-3.5 w-3.5 text-[#64748B] dark:text-[#A7A7A7]" />
                        <span>운영: {prog.operationPeriod}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#64748B] dark:text-[#A7A7A7]" />
                        <span>장소: {prog.location}</span>
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-1.5 pt-2">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p)}
                  className={`h-8 w-8 rounded-sm font-mono-num text-xs font-bold ${
                    p === page
                      ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                      : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#222222] dark:text-[#F5F5F5] dark:hover:bg-[#303030]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-[#EAF2F8] px-4 py-2.5 text-[11px] text-[#64748B] dark:border-white/10 dark:bg-[#181818] dark:text-[#A7A7A7]">
            <Info className="h-3.5 w-3.5 shrink-0 text-[#006EB5] dark:text-[#7CC4FA]" />
            <span>
              프로그램 목록 및 신청 기능은 중앙도서관 웹사이트 시연을 위한 가상 강좌·일정입니다.
            </span>
          </div>
        </section>
      )}
    </div>
  );
};
