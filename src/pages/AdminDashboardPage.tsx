import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Database,
  Info,
  Layers,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  fetchAdminBookDemandApi,
  fetchAdminCommunityActivityApi,
  fetchAdminDataQualityApi,
  fetchAdminKdcDemandApi,
  fetchAdminOverviewApi,
  fetchAdminUserActivityApi,
} from '../services/libraryService';
import type {
  AdminBookDemandData,
  AdminBookDemandSort,
  AdminBookDemandView,
  AdminCommunityActivityData,
  AdminDataQualityData,
  AdminKdcDemandData,
  AdminOverviewData,
  AdminResponseMeta,
  AdminUserActivityData,
  AppRoute,
  MemberProfile,
} from '../types/library';
import {
  KdcShareComparisonChart,
  MonthlyActivityDualChart,
  RelativeDemandIndexChart,
  UnusedRatioBarChart,
} from '../components/admin/AdminCharts';

type AdminMenuKey =
  | 'overview'
  | 'kdc-demand'
  | 'book-demand'
  | 'user-activity'
  | 'community-activity'
  | 'data-quality';

interface AdminDashboardPageProps {
  currentUser: MemberProfile | null;
  authLoading: boolean;
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onNotify?: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

const ADMIN_MENUS: {
  id: AdminMenuKey;
  label: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'overview', label: '종합 현황', subtitle: '장서·회원·활동 핵심 지표', icon: BarChart3 },
  { id: 'kdc-demand', label: '장서 수요 분석', subtitle: 'KDC 10대 분류 권수 vs 대출', icon: Layers },
  { id: 'book-demand', label: '도서별 수요 분석', subtitle: '고회전·확충 후보·미이용', icon: BookOpen },
  { id: 'user-activity', label: '이용자 분석', subtitle: '월별·연령대·선호작가·서재', icon: Users },
  { id: 'community-activity', label: '커뮤니티 분석', subtitle: '가입·게시글·댓글·좋아요', icon: MessageSquare },
  { id: 'data-quality', label: '데이터 품질 관리', subtitle: '무결성·전거제어 읽기 진단', icon: Database },
];

const KDC_FILTER_OPTIONS = [
  { value: 'all', label: '전체 KDC' },
  { value: '000', label: '000 총류' },
  { value: '100', label: '100 철학' },
  { value: '200', label: '200 종교' },
  { value: '300', label: '300 사회과학' },
  { value: '400', label: '400 자연과학' },
  { value: '500', label: '500 기술과학' },
  { value: '600', label: '600 예술' },
  { value: '700', label: '700 언어' },
  { value: '800', label: '800 문학' },
  { value: '900', label: '900 역사' },
  { value: 'uncategorized', label: '미분류' },
];

function formatDateTimeKo(iso: string): string {
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return iso;
  }
}

const MetaStrip: React.FC<{ meta: AdminResponseMeta }> = ({ meta }) => (
  <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2 text-[11px] text-[#475569] dark:border-white/10 dark:bg-[#141414] dark:text-[#A7A7A7]">
    <div className="space-y-0.5">
      {meta.sourceNotes.map((note, idx) => (
        <p key={idx} className="leading-relaxed">
          · {note}
        </p>
      ))}
    </div>
    <div className="flex items-center gap-2 font-mono-num shrink-0">
      <span
        className={`rounded-sm border px-2 py-0.5 text-[10px] font-bold ${
          meta.cached
            ? 'border-[#DDE4EC] bg-white text-[#475569] dark:border-white/15 dark:bg-[#1E1E1E] dark:text-[#D4D4D4]'
            : 'border-[#006EB5]/30 bg-[#EAF2F8] text-[#006EB5] dark:border-[#7CC4FA]/30 dark:bg-[#0E2439] dark:text-[#7CC4FA]'
        }`}
      >
        {meta.cached ? `캐시 응답 (${meta.cacheTtlSeconds}초 TTL)` : '실시간 DB 집계'}
      </span>
      <span>기준 시각: {formatDateTimeKo(meta.generatedAt)}</span>
    </div>
  </div>
);

const ErrorPanel: React.FC<{
  message: string;
  onRetry: () => void;
}> = ({ message, onRetry }) => (
  <div className="rounded-sm border border-[#DC2626]/35 bg-[#FEF2F2] p-5 text-sm text-[#991B1B] dark:border-[#F87171]/30 dark:bg-[#2A1212] dark:text-[#FCA5A5]">
    <div className="flex items-start justify-between gap-4">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-bold">분석 데이터를 불러오지 못했습니다</p>
          <p className="mt-1 text-xs opacity-90">{message}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="shrink-0 rounded-sm border border-[#DC2626]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2] dark:border-white/15 dark:bg-[#1C1C1C] dark:text-[#F5F5F5]"
      >
        다시 시도
      </button>
    </div>
  </div>
);

const LoadingPanel: React.FC<{ label?: string }> = ({
  label = 'TiDB Cloud 통계를 집계하고 있습니다...',
}) => (
  <div className="rounded-sm border border-[#DDE4EC] bg-white p-12 text-center dark:border-white/10 dark:bg-[#161616]">
    <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-[#006EB5] border-t-transparent dark:border-[#7CC4FA] dark:border-t-transparent" />
    <p className="mt-3 text-xs font-medium text-[#64748B] dark:text-[#A7A7A7]">{label}</p>
  </div>
);

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  currentUser,
  authLoading,
  onNavigate,
  onOpenAuth,
  onNotify,
}) => {
  const [activeMenu, setActiveMenu] = useState<AdminMenuKey>('overview');

  // Data state per menu
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [kdcDemand, setKdcDemand] = useState<AdminKdcDemandData | null>(null);
  const [bookDemand, setBookDemand] = useState<AdminBookDemandData | null>(null);
  const [userActivity, setUserActivity] = useState<AdminUserActivityData | null>(null);
  const [communityActivity, setCommunityActivity] = useState<AdminCommunityActivityData | null>(null);
  const [dataQuality, setDataQuality] = useState<AdminDataQualityData | null>(null);

  const [loadingMap, setLoadingMap] = useState<Record<AdminMenuKey, boolean>>({
    overview: false,
    'kdc-demand': false,
    'book-demand': false,
    'user-activity': false,
    'community-activity': false,
    'data-quality': false,
  });
  const [errorMap, setErrorMap] = useState<Record<AdminMenuKey, string | null>>({
    overview: null,
    'kdc-demand': null,
    'book-demand': null,
    'user-activity': null,
    'community-activity': null,
    'data-quality': null,
  });

  // Menu 3: Book Demand Controls
  const [bdView, setBdView] = useState<AdminBookDemandView>('top_loans');
  const [bdSort, setBdSort] = useState<AdminBookDemandSort>('loans_desc');
  const [bdKdc, setBdKdc] = useState<string>('all');
  const [bdSearchInput, setBdSearchInput] = useState<string>('');
  const [bdAppliedQuery, setBdAppliedQuery] = useState<string>('');
  const [bdPage, setBdPage] = useState<number>(1);
  const [bdMaxCopies, setBdMaxCopies] = useState<number>(3);
  const [bdMinLoans, setBdMinLoans] = useState<number>(30);
  const [bdMinLoansPerCopy, setBdMinLoansPerCopy] = useState<number>(15);

  // Menu 4: User Activity Year
  const [selectedYear, setSelectedYear] = useState<number | undefined>(undefined);

  // Menu 5: Community Sort
  const [communitySort, setCommunitySort] = useState<'engagement' | 'members' | 'posts'>('engagement');

  const isAuthorizedAdmin = Boolean(
    currentUser && currentUser.isAdmin && currentUser.adminRole === 'admin'
  );

  // Strictly reset all cached admin data whenever session/user/role changes
  useEffect(() => {
    setOverview(null);
    setKdcDemand(null);
    setBookDemand(null);
    setUserActivity(null);
    setCommunityActivity(null);
    setDataQuality(null);
    setErrorMap({
      overview: null,
      'kdc-demand': null,
      'book-demand': null,
      'user-activity': null,
      'community-activity': null,
      'data-quality': null,
    });
    setLoadingMap({
      overview: false,
      'kdc-demand': false,
      'book-demand': false,
      'user-activity': false,
      'community-activity': false,
      'data-quality': false,
    });
  }, [currentUser?.memberId, currentUser?.isAdmin]);

  const setMenuLoading = (menu: AdminMenuKey, val: boolean) =>
    setLoadingMap((prev) => ({ ...prev, [menu]: val }));
  const setMenuError = (menu: AdminMenuKey, msg: string | null) =>
    setErrorMap((prev) => ({ ...prev, [menu]: msg }));

  const loadMenu = useCallback(
    async (menu: AdminMenuKey, options?: { refresh?: boolean; signal?: AbortSignal }) => {
      if (!isAuthorizedAdmin) return;
      const refresh = Boolean(options?.refresh);
      setMenuLoading(menu, true);
      setMenuError(menu, null);

      try {
        if (menu === 'overview') {
          const data = await fetchAdminOverviewApi({ refresh }, options?.signal);
          setOverview(data);
        } else if (menu === 'kdc-demand') {
          const data = await fetchAdminKdcDemandApi({ refresh }, options?.signal);
          setKdcDemand(data);
        } else if (menu === 'book-demand') {
          const data = await fetchAdminBookDemandApi(
            {
              view: bdView,
              sort: bdSort,
              kdc: bdKdc,
              q: bdAppliedQuery,
              page: bdPage,
              limit: 20,
              maxCopies: bdMaxCopies,
              minLoans: bdMinLoans,
              minLoansPerCopy: bdMinLoansPerCopy,
              refresh,
            },
            options?.signal
          );
          setBookDemand(data);
        } else if (menu === 'user-activity') {
          const data = await fetchAdminUserActivityApi(
            { year: selectedYear, refresh },
            options?.signal
          );
          setUserActivity(data);
        } else if (menu === 'community-activity') {
          const data = await fetchAdminCommunityActivityApi({ refresh }, options?.signal);
          setCommunityActivity(data);
        } else if (menu === 'data-quality') {
          const data = await fetchAdminDataQualityApi({ refresh }, options?.signal);
          setDataQuality(data);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const msg =
          err instanceof Error ? err.message : '관리자 분석 데이터 조회 중 오류가 발생했습니다.';
        setMenuError(menu, msg);
      } finally {
        setMenuLoading(menu, false);
      }
    },
    [
      isAuthorizedAdmin,
      bdView,
      bdSort,
      bdKdc,
      bdAppliedQuery,
      bdPage,
      bdMaxCopies,
      bdMinLoans,
      bdMinLoansPerCopy,
      selectedYear,
    ]
  );

  // Lazy fetch per active tab (only when verified admin)
  useEffect(() => {
    if (!isAuthorizedAdmin) return;
    const controller = new AbortController();

    if (activeMenu === 'overview' && !overview) {
      void loadMenu('overview', { signal: controller.signal });
    } else if (activeMenu === 'kdc-demand' && !kdcDemand) {
      void loadMenu('kdc-demand', { signal: controller.signal });
    } else if (activeMenu === 'book-demand') {
      void loadMenu('book-demand', { signal: controller.signal });
    } else if (activeMenu === 'user-activity') {
      void loadMenu('user-activity', { signal: controller.signal });
    } else if (activeMenu === 'community-activity' && !communityActivity) {
      void loadMenu('community-activity', { signal: controller.signal });
    } else if (activeMenu === 'data-quality' && !dataQuality) {
      void loadMenu('data-quality', { signal: controller.signal });
    }

    return () => controller.abort();
  }, [
    isAuthorizedAdmin,
    activeMenu,
    overview,
    kdcDemand,
    communityActivity,
    dataQuality,
    loadMenu,
  ]);

  const sortedCommunities = useMemo(() => {
    if (!communityActivity) return [];
    const list = communityActivity.communities.slice();
    if (communitySort === 'members') {
      return list.sort((a, b) => b.memberCount - a.memberCount || b.totalEngagement - a.totalEngagement);
    }
    if (communitySort === 'posts') {
      return list.sort((a, b) => b.postCount - a.postCount || b.totalEngagement - a.totalEngagement);
    }
    return list.sort((a, b) => b.totalEngagement - a.totalEngagement || b.memberCount - a.memberCount);
  }, [communityActivity, communitySort]);

  // ----------------------------------------------------------------
  // Auth / Role Gates (zero /api/admin/* calls unless active admin)
  // ----------------------------------------------------------------
  if (authLoading) {
    return (
      <div className="mx-auto max-w-4xl py-16">
        <LoadingPanel label="로그인 세션 및 사서·관리자 권한을 확인하고 있습니다..." />
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-2xl py-12">
        <div className="rounded-sm border border-[#DDE4EC] bg-white p-8 dark:border-white/10 dark:bg-[#161616]">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-[#EAF2F8] text-[#006EB5] dark:bg-[#0E2439] dark:text-[#7CC4FA]">
              <Lock className="h-5 w-5" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#006EB5] dark:text-[#7CC4FA]">
                CENTRAL LIBRARY · LIBRARIAN ANALYTICS
              </p>
              <h1 className="text-xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                사서·관리자 전용 대시보드 로그인 필요
              </h1>
              <p className="text-sm leading-relaxed text-[#475569] dark:text-[#A7A7A7]">
                중앙도서관 장서 수요 분석, 이용자 활동 통계 및 데이터 품질 진단은 사서·관리자 권한이 부여된 계정으로 로그인한 경우에만 열람할 수 있습니다.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="rounded-sm bg-[#006EB5] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#183B60]"
                >
                  관리자 계정으로 로그인
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate({ name: 'home' })}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-[#DDE4EC] bg-white px-4 py-2.5 text-xs font-semibold text-[#334155] hover:bg-[#F5F7FA] dark:border-white/15 dark:bg-[#1E1E1E] dark:text-[#F5F5F5] dark:hover:bg-[#252525]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>도서관 홈페이지로 돌아가기</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthorizedAdmin) {
    return (
      <div className="mx-auto max-w-2xl py-12">
        <div className="rounded-sm border border-[#DC2626]/30 bg-white p-8 dark:border-[#F87171]/30 dark:bg-[#161616]">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-[#FEF2F2] text-[#DC2626] dark:bg-[#2A1212] dark:text-[#F87171]">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#DC2626] dark:text-[#F87171]">
                403 ACCESS DENIED · 관리자 권한 없음
              </p>
              <h1 className="text-xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                사서·관리자 전용 메뉴에 접근할 수 없습니다
              </h1>
              <p className="text-sm leading-relaxed text-[#475569] dark:text-[#A7A7A7]">
                현재 로그인한 <span className="font-bold text-[#183B60] dark:text-[#F5F5F5]">{currentUser.nickname}</span> 계정은 일반 회원 계정이며, 데이터베이스의 관리자 권한(`admin_members`)이 부여되어 있지 않습니다.
              </p>
              <div className="pt-4">
                <button
                  type="button"
                  onClick={() => onNavigate({ name: 'home' })}
                  className="inline-flex items-center gap-1.5 rounded-sm bg-[#183B60] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#006EB5]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>도서관 홈페이지로 돌아가기</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ----------------------------------------------------------------
  // Active Admin Dashboard Workspace
  // ----------------------------------------------------------------
  return (
    <div className="space-y-6 pb-12">
      {/* Top Admin Bar */}
      <header className="rounded-sm border border-[#DDE4EC] bg-white p-5 dark:border-white/10 dark:bg-[#161616]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-sm border border-[#183B60]/20 bg-[#183B60] px-2 py-0.5 font-bold text-white dark:border-[#C9F56A]/30 dark:bg-[#C9F56A] dark:text-[#080808]">
                <ShieldCheck className="h-3.5 w-3.5" />
                사서·관리자 전용
              </span>
              <span className="font-semibold text-[#006EB5] dark:text-[#7CC4FA]">
                중앙도서관 운영·장서 수요 분석 대시보드
              </span>
              <span className="text-[#94A3B8]">·</span>
              <span className="text-[#64748B] dark:text-[#A7A7A7]">
                접속 계정: {currentUser.nickname} (admin)
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
              중앙도서관 장서 · 이용자 · 데이터 품질 분석
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loadingMap[activeMenu]}
              onClick={() => {
                void loadMenu(activeMenu, { refresh: true }).then(() => {
                  onNotify?.('선택한 분석 탭의 최신 DB 집계를 새로고침했습니다.', 'success');
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-50 dark:border-white/15 dark:bg-[#222222] dark:text-[#F5F5F5] dark:hover:bg-[#2D2D2D]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingMap[activeMenu] ? 'animate-spin' : ''}`} />
              <span>최신 데이터 조회</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'home' })}
              className="inline-flex items-center gap-1.5 rounded-sm border border-[#183B60] bg-[#183B60] px-4 py-2 text-xs font-semibold text-white hover:bg-[#006EB5] dark:border-white/15 dark:bg-white/10 dark:hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>도서관 홈페이지로 돌아가기</span>
            </button>
          </div>
        </div>

        {/* Clear Domain Separation Notice (Domain A vs Domain B) */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-[#DDE4EC] pt-4 text-xs dark:border-white/10">
          <div className="flex items-start gap-2 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-2.5 dark:border-white/10 dark:bg-[#1B1B1B]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#006EB5] dark:text-[#7CC4FA]" />
            <div>
              <span className="font-bold text-[#183B60] dark:text-[#F5F5F5]">
                영역 A · 원본 공공데이터 카탈로그 누적
              </span>
              <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                books · book_popularity · authors 기준 전체 보유 권수 및 누적 대출건수입니다. 특정 연도의 실적이 아닙니다.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-2.5 dark:border-white/10 dark:bg-[#1B1B1B]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#183B60] dark:text-[#C9F56A]" />
            <div>
              <span className="font-bold text-[#183B60] dark:text-[#F5F5F5]">
                영역 B · 이용자·커뮤니티·서재 활동
              </span>
              <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                시연용 가상 이용자 및 인증 회원의 기간별 대출(loans)·직접 독서기록(reading_logs)·서재·커뮤니티 실시간 DB 집계입니다.
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main 2-Column Dashboard Body */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Left Navigation */}
        <aside
          aria-label="사서·관리자 분석 메뉴"
          className="w-full lg:w-60 shrink-0 rounded-sm border border-[#DDE4EC] bg-white p-2 dark:border-white/10 dark:bg-[#161616] lg:sticky lg:top-4"
        >
          <p className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#A7A7A7]">
            분석 워크스페이스 (6)
          </p>
          <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1">
            {ADMIN_MENUS.map((item) => {
              const Icon = item.icon;
              const isActive = activeMenu === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveMenu(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-start gap-2.5 rounded-sm px-3 py-2.5 text-left transition-colors ${
                    isActive
                      ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                      : 'text-[#334155] hover:bg-[#F5F7FA] dark:text-[#D4D4D4] dark:hover:bg-[#222222]'
                  }`}
                >
                  <Icon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      isActive
                        ? 'text-white dark:text-[#080808]'
                        : 'text-[#006EB5] dark:text-[#7CC4FA]'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold leading-tight">{item.label}</p>
                    <p
                      className={`mt-0.5 text-[10px] truncate ${
                        isActive
                          ? 'text-white/80 dark:text-[#080808]/80'
                          : 'text-[#64748B] dark:text-[#A7A7A7]'
                      }`}
                    >
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Workspace Content */}
        <main className="min-w-0 flex-1 space-y-6 w-full">
          {/* ==========================================================
              MENU 1: 종합 현황
          ========================================================== */}
          {activeMenu === 'overview' && (
            <div className="space-y-6">
              {loadingMap.overview && !overview ? (
                <LoadingPanel />
              ) : errorMap.overview ? (
                <ErrorPanel
                  message={errorMap.overview}
                  onRetry={() => void loadMenu('overview', { refresh: true })}
                />
              ) : overview ? (
                <>
                  <MetaStrip meta={overview.meta} />

                  {/* Domain A: Catalog KPIs */}
                  <section className="space-y-2">
                    <h2 className="text-xs font-bold text-[#64748B] dark:text-[#A7A7A7]">
                      영역 A · 원본 카탈로그 및 누적 대출 지표 (book_popularity 누적)
                    </h2>
                    <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#DDE4EC] bg-white divide-y lg:divide-y-0 sm:divide-x divide-[#DDE4EC] dark:border-white/10 dark:bg-[#161616] dark:divide-white/10">
                      <div className="p-4">
                        <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">보유 도서 종수</p>
                        <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                          {overview.catalog.totalBooks.toLocaleString()}종
                        </p>
                        <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                          인기도 행 {overview.catalog.booksWithPopularityCount.toLocaleString()}건
                        </p>
                      </div>
                      <div className="p-4">
                        <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">총 보유 권수 (복본 포함)</p>
                        <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                          {overview.catalog.totalCopies.toLocaleString()}권
                        </p>
                        <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                          권당 평균 대출{' '}
                          {overview.catalog.overallLoansPerCopy !== null
                            ? `${overview.catalog.overallLoansPerCopy.toFixed(2)}회`
                            : '-'}
                        </p>
                      </div>
                      <div className="p-4">
                        <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">원본 카탈로그 누적 대출</p>
                        <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#006EB5] dark:text-[#7CC4FA]">
                          {overview.catalog.totalCatalogLoans.toLocaleString()}건
                        </p>
                        <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                          book_popularity 누적 합계
                        </p>
                      </div>
                      <div className="p-4">
                        <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">원본 작가 레코드 / 전거 캐시</p>
                        <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                          {overview.catalog.rawAuthorRecordsCount.toLocaleString()}건
                        </p>
                        <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                          통계 캐시 {overview.catalog.canonicalAuthorCacheCount.toLocaleString()}건
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* Domain B: Member & Activity KPIs */}
                  <section className="space-y-2">
                    <h2 className="text-xs font-bold text-[#64748B] dark:text-[#A7A7A7]">
                      영역 B · 도서관 회원 구조 및 이용자·커뮤니티 활동 ({overview.period.periodStart} ~ {overview.period.periodEnd})
                    </h2>
                    <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#DDE4EC] bg-white divide-y lg:divide-y-0 sm:divide-x divide-[#DDE4EC] dark:border-white/10 dark:bg-[#161616] dark:divide-white/10">
                      <div className="p-4">
                        <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">전체 등록 회원 (중복 제외)</p>
                        <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                          {overview.members.totalMembers.toLocaleString()}명
                        </p>
                        <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                          가상 {overview.members.virtualMembersCount} · 일반인증{' '}
                          {overview.members.nonAdminAuthAccountsCount} · 관리자{' '}
                          {overview.members.adminMembersCount}
                        </p>
                      </div>
                      <div className="p-4">
                        <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">이용자 대출 / 직접 독서기록</p>
                        <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#006EB5] dark:text-[#C9F56A]">
                          {overview.activity.totalLoans.toLocaleString()} /{' '}
                          {overview.activity.totalReadingLogs.toLocaleString()}
                        </p>
                        <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                          미반납 대출 {overview.activity.activeLoansCount.toLocaleString()}건
                        </p>
                      </div>
                      <div className="p-4">
                        <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">개인·공개 라이브러리</p>
                        <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                          {overview.activity.totalLibraries.toLocaleString()}개
                        </p>
                        <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                          공개 {overview.activity.publicLibrariesCount}개 · 저장{' '}
                          {overview.activity.totalLibrarySaves.toLocaleString()}건
                        </p>
                      </div>
                      <div className="p-4">
                        <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">커뮤니티 및 소통</p>
                        <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                          {overview.activity.totalCommunities}개 모임
                        </p>
                        <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                          글 {overview.activity.totalPosts} · 댓글 {overview.activity.totalComments} · 공감{' '}
                          {overview.activity.totalPostLikes}
                        </p>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                      * {overview.members.overlapExplanation}
                    </p>
                  </section>

                  {/* Monthly Trend + Highlights */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                    <div className="xl:col-span-7">
                      <MonthlyActivityDualChart
                        data={overview.monthlyActivityTrend}
                        subtitle={`${overview.period.year}년 1월 ~ ${overview.period.kstToday} KST 기준 월간 이용 추이`}
                      />
                    </div>

                    <section className="xl:col-span-5 rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-4 dark:border-white/10 dark:bg-[#161616]">
                      <div>
                        <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                          KDC 상대 수요지수 요약 (상·하위 분야)
                        </h3>
                        <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                          원본 카탈로그 보유 권수 대비 대출 집중도 참고 요약
                        </p>
                      </div>

                      <div className="space-y-2">
                        <p className="text-[11px] font-bold text-[#006EB5] dark:text-[#7CC4FA]">
                          상대 수요지수 상위 3개 분야 (회전 집중)
                        </p>
                        {overview.topDemandHighlights.highestDemandIndex.map((row) => (
                          <div
                            key={`hi-${row.kdcCode}`}
                            className="flex items-center justify-between rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-xs dark:border-white/10 dark:bg-[#1D1D1D]"
                          >
                            <span className="font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                              {row.kdcCode} {row.kdcName}
                            </span>
                            <span className="font-mono-num font-bold text-[#006EB5] dark:text-[#C9F56A]">
                              {row.relativeDemandIndex?.toFixed(2)}x ({row.demandGapPctP >= 0 ? '+' : ''}
                              {row.demandGapPctP.toFixed(1)}%p)
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2">
                        <p className="text-[11px] font-bold text-[#64748B] dark:text-[#A7A7A7]">
                          상대 수요지수 하위 3개 분야 (여유)
                        </p>
                        {overview.topDemandHighlights.lowestDemandIndex.map((row) => (
                          <div
                            key={`lo-${row.kdcCode}`}
                            className="flex items-center justify-between rounded-sm border border-[#DDE4EC] bg-white px-3 py-2 text-xs dark:border-white/10 dark:bg-[#1A1A1A]"
                          >
                            <span className="font-medium text-[#334155] dark:text-[#D4D4D4]">
                              {row.kdcCode} {row.kdcName}
                            </span>
                            <span className="font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                              {row.relativeDemandIndex?.toFixed(2)}x ({row.demandGapPctP.toFixed(1)}%p)
                            </span>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveMenu('kdc-demand')}
                        className="w-full rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] py-2 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#222222] dark:text-[#F5F5F5]"
                      >
                        장서 수요 분석 상세 보기 →
                      </button>
                    </section>
                  </div>

                  {/* Top Communities Snapshot */}
                  <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 dark:border-white/10 dark:bg-[#161616]">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                          커뮤니티 주요 활동 요약 (참여 활동량 상위 5)
                        </h3>
                        <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                          게시글·댓글·공감 합산 활동량 기준
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveMenu('community-activity')}
                        className="text-xs font-semibold text-[#006EB5] hover:underline dark:text-[#7CC4FA]"
                      >
                        전체 커뮤니티 분석 →
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#DDE4EC] text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                            <th className="py-2 pr-3">커뮤니티</th>
                            <th className="py-2 px-3 text-right">가입 회원</th>
                            <th className="py-2 px-3 text-right">게시글</th>
                            <th className="py-2 px-3 text-right">댓글</th>
                            <th className="py-2 px-3 text-right">공감</th>
                            <th className="py-2 pl-3 text-right">총 참여 활동</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DDE4EC] dark:divide-white/5">
                          {overview.topCommunities.map((c) => (
                            <tr key={c.communityId} className="hover:bg-[#F5F7FA] dark:hover:bg-[#1F1F1F]">
                              <td className="py-2.5 pr-3 font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                                {c.communityName}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-num">{c.memberCount}명</td>
                              <td className="py-2.5 px-3 text-right font-mono-num">{c.postCount}건</td>
                              <td className="py-2.5 px-3 text-right font-mono-num">{c.commentCount}건</td>
                              <td className="py-2.5 px-3 text-right font-mono-num">{c.likeCount}건</td>
                              <td className="py-2.5 pl-3 text-right font-mono-num font-bold text-[#006EB5] dark:text-[#7CC4FA]">
                                {c.totalEngagement}건
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              ) : null}
            </div>
          )}

          {/* ==========================================================
              MENU 2: 장서 수요 분석
          ========================================================== */}
          {activeMenu === 'kdc-demand' && (
            <div className="space-y-6">
              {loadingMap['kdc-demand'] && !kdcDemand ? (
                <LoadingPanel />
              ) : errorMap['kdc-demand'] ? (
                <ErrorPanel
                  message={errorMap['kdc-demand']}
                  onRetry={() => void loadMenu('kdc-demand', { refresh: true })}
                />
              ) : kdcDemand ? (
                <>
                  <MetaStrip meta={kdcDemand.meta} />

                  {/* Summary KPIs */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#DDE4EC] bg-white divide-y lg:divide-y-0 sm:divide-x divide-[#DDE4EC] dark:border-white/10 dark:bg-[#161616] dark:divide-white/10">
                    <div className="p-4">
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">전체 도서 종수</p>
                      <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                        {kdcDemand.totals.totalTitles.toLocaleString()}종
                      </p>
                      <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                        미분류 {kdcDemand.totals.uncategorizedTitles.toLocaleString()}종 별도 분리
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">총 보유 권수</p>
                      <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                        {kdcDemand.totals.totalCopies.toLocaleString()}권
                      </p>
                      <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                        종당 평균{' '}
                        {kdcDemand.totals.totalTitles > 0
                          ? (kdcDemand.totals.totalCopies / kdcDemand.totals.totalTitles).toFixed(2)
                          : '-'}
                        권
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">누적 대출건수 (원본)</p>
                      <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#006EB5] dark:text-[#7CC4FA]">
                        {kdcDemand.totals.totalLoans.toLocaleString()}건
                      </p>
                      <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                        전체 권당 대출{' '}
                        {kdcDemand.totals.overallLoansPerCopy !== null
                          ? `${kdcDemand.totals.overallLoansPerCopy.toFixed(2)}회`
                          : '-'}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">원본 데이터상 미이용 도서</p>
                      <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                        {kdcDemand.totals.totalUnusedTitles.toLocaleString()}종
                      </p>
                      <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                        전체 대비 {kdcDemand.totals.overallUnusedRatePct.toFixed(1)}%
                      </p>
                    </div>
                  </div>

                  {/* Disclaimer */}
                  <div className="flex items-start gap-2 rounded-sm border border-[#006EB5]/25 bg-[#EAF2F8]/70 px-4 py-3 text-xs text-[#183B60] dark:border-[#7CC4FA]/25 dark:bg-[#0E2439] dark:text-[#D4E6F8]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#006EB5] dark:text-[#7CC4FA]" />
                    <p className="leading-relaxed">{kdcDemand.disclaimer}</p>
                  </div>

                  {/* Charts */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    <KdcShareComparisonChart rows={kdcDemand.categories} />
                    <RelativeDemandIndexChart rows={kdcDemand.categories} />
                  </div>

                  <UnusedRatioBarChart rows={kdcDemand.categories} />

                  {/* Full KDC Table */}
                  <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#161616]">
                    <div>
                      <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                        KDC 10대 분류 + 미분류 상세 수요 지표표
                      </h3>
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        수요 갭(%p) = 대출 비중 - 보유 권수 비중 · 상대 수요지수 = (분야 권당 대출) ÷ (전체 권당 대출)
                      </p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs whitespace-nowrap">
                        <thead>
                          <tr className="border-b border-[#DDE4EC] text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                            <th className="py-2.5 pr-3">분류</th>
                            <th className="py-2.5 px-2.5 text-right">도서 종수</th>
                            <th className="py-2.5 px-2.5 text-right">보유 권수</th>
                            <th className="py-2.5 px-2.5 text-right">누적 대출</th>
                            <th className="py-2.5 px-2.5 text-right">종수 비중</th>
                            <th className="py-2.5 px-2.5 text-right">권수 비중</th>
                            <th className="py-2.5 px-2.5 text-right">대출 비중</th>
                            <th className="py-2.5 px-2.5 text-right">권당 대출</th>
                            <th className="py-2.5 px-2.5 text-right">종당 대출</th>
                            <th className="py-2.5 px-2.5 text-right">수요 갭</th>
                            <th className="py-2.5 px-2.5 text-right">상대 수요지수</th>
                            <th className="py-2.5 pl-2.5 text-right">미이용(0건) 비율</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DDE4EC] dark:divide-white/5">
                          {[...kdcDemand.categories, kdcDemand.uncategorizedRow].map((row) => (
                            <tr
                              key={row.kdcCode}
                              className={`hover:bg-[#F5F7FA] dark:hover:bg-[#1F1F1F] ${
                                row.kdcCode === '미분류' ? 'bg-[#F8FAFC] dark:bg-[#1B1B1B]' : ''
                              }`}
                            >
                              <td className="py-2.5 pr-3 font-bold text-[#183B60] dark:text-[#F5F5F5]">
                                <span className="inline-flex items-center gap-2">
                                  <span
                                    className="h-2.5 w-2.5 rounded-sm border border-black/10"
                                    style={{ backgroundColor: row.color }}
                                  />
                                  {row.kdcCode} {row.kdcName}
                                </span>
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num">
                                {row.titleCount.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num">
                                {row.copyCount.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num font-semibold">
                                {row.totalLoans.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                                {row.titleSharePct.toFixed(2)}%
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num">
                                {row.copySharePct.toFixed(2)}%
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num font-semibold">
                                {row.loanSharePct.toFixed(2)}%
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num">
                                {row.loansPerCopy !== null ? row.loansPerCopy.toFixed(2) : '-'}
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                                {row.loansPerTitle !== null ? row.loansPerTitle.toFixed(2) : '-'}
                              </td>
                              <td
                                className={`py-2.5 px-2.5 text-right font-mono-num font-bold ${
                                  row.demandGapPctP > 0
                                    ? 'text-[#006EB5] dark:text-[#C9F56A]'
                                    : row.demandGapPctP < 0
                                      ? 'text-[#64748B] dark:text-[#A7A7A7]'
                                      : ''
                                }`}
                              >
                                {row.demandGapPctP >= 0 ? '+' : ''}
                                {row.demandGapPctP.toFixed(2)}%p
                              </td>
                              <td
                                className={`py-2.5 px-2.5 text-right font-mono-num font-bold ${
                                  row.demandBand === 'high'
                                    ? 'text-[#006EB5] dark:text-[#C9F56A]'
                                    : row.demandBand === 'low'
                                      ? 'text-[#64748B] dark:text-[#A7A7A7]'
                                      : 'text-[#183B60] dark:text-[#F5F5F5]'
                                }`}
                              >
                                {row.relativeDemandIndex !== null
                                  ? `${row.relativeDemandIndex.toFixed(2)}x`
                                  : '-'}
                              </td>
                              <td className="py-2.5 pl-2.5 text-right font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                                {row.unusedTitleCount.toLocaleString()} ({row.unusedTitleRatePct.toFixed(1)}%)
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              ) : null}
            </div>
          )}

          {/* ==========================================================
              MENU 3: 도서별 수요 분석
          ========================================================== */}
          {activeMenu === 'book-demand' && (
            <div className="space-y-5">
              {/* View Selector & Filters */}
              <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-4 dark:border-white/10 dark:bg-[#161616]">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'top_loans', label: '누적 대출 상위' },
                      { id: 'high_loans_per_copy', label: '권당 대출(회전율) 상위' },
                      { id: 'acquisition_candidates', label: '확충 검토 후보 (저보유·고대출)' },
                      { id: 'zero_loans', label: '원본 데이터상 미이용(대출 0건)' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setBdView(tab.id);
                        setBdPage(1);
                        if (tab.id === 'top_loans') setBdSort('loans_desc');
                        else if (tab.id === 'high_loans_per_copy') setBdSort('loans_per_copy_desc');
                        else if (tab.id === 'acquisition_candidates') setBdSort('loans_per_copy_desc');
                        else if (tab.id === 'zero_loans') setBdSort('copies_desc');
                      }}
                      className={`rounded-sm px-3.5 py-2 text-xs font-bold transition-colors ${
                        bdView === tab.id
                          ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                          : 'border border-[#DDE4EC] bg-[#F5F7FA] text-[#334155] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#222222] dark:text-[#F5F5F5] dark:hover:bg-[#2C2C2C]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-5 relative flex">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="text"
                      value={bdSearchInput}
                      onChange={(e) => setBdSearchInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          setBdAppliedQuery(bdSearchInput.trim());
                          setBdPage(1);
                        }
                      }}
                      placeholder="도서명, 저자명 또는 ISBN13 검색"
                      className="w-full rounded-sm border border-[#DDE4EC] bg-white pl-9 pr-3 py-2 text-xs text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-white/15 dark:bg-[#1E1E1E] dark:text-[#F5F5F5]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setBdAppliedQuery(bdSearchInput.trim());
                        setBdPage(1);
                      }}
                      className="ml-2 shrink-0 rounded-sm bg-[#006EB5] px-4 py-2 text-xs font-bold text-white hover:bg-[#183B60]"
                    >
                      조회
                    </button>
                  </div>

                  <div className="md:col-span-3">
                    <select
                      aria-label="KDC 분류 필터"
                      value={bdKdc}
                      onChange={(e) => {
                        setBdKdc(e.target.value);
                        setBdPage(1);
                      }}
                      className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3 py-2 text-xs font-medium text-[#212529] dark:border-white/15 dark:bg-[#1E1E1E] dark:text-[#F5F5F5]"
                    >
                      {KDC_FILTER_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-4">
                    <select
                      aria-label="정렬 기준"
                      value={bdSort}
                      onChange={(e) => {
                        setBdSort(e.target.value as AdminBookDemandSort);
                        setBdPage(1);
                      }}
                      className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3 py-2 text-xs font-medium text-[#212529] dark:border-white/15 dark:bg-[#1E1E1E] dark:text-[#F5F5F5]"
                    >
                      <option value="loans_desc">누적 대출 많은 순</option>
                      <option value="loans_per_copy_desc">권당 대출 높은 순</option>
                      <option value="copies_desc">보유 권수 많은 순</option>
                      <option value="copies_asc">보유 권수 적은 순</option>
                      <option value="pub_year_desc">최신 발행연도 순</option>
                      <option value="title_asc">도서명 가나다 순</option>
                    </select>
                  </div>
                </div>

                {/* Transparent adjustable threshold parameters for acquisition_candidates */}
                {bdView === 'acquisition_candidates' && (
                  <div className="flex flex-wrap items-center gap-4 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-3 text-xs dark:border-white/10 dark:bg-[#1E1E1E]">
                    <span className="font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      후보 선별 기준값:
                    </span>
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-[#64748B] dark:text-[#A7A7A7]">최대 보유권수 ≤</span>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={bdMaxCopies}
                        onChange={(e) => {
                          const v = Math.min(50, Math.max(1, Number(e.target.value) || 1));
                          setBdMaxCopies(v);
                          setBdPage(1);
                        }}
                        className="w-16 rounded-sm border border-[#DDE4EC] bg-white px-2 py-1 font-mono-num text-xs dark:border-white/15 dark:bg-[#141414]"
                      />
                      <span>권</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-[#64748B] dark:text-[#A7A7A7]">최소 누적대출 ≥</span>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={bdMinLoans}
                        onChange={(e) => {
                          const v = Math.min(10000, Math.max(1, Number(e.target.value) || 1));
                          setBdMinLoans(v);
                          setBdPage(1);
                        }}
                        className="w-20 rounded-sm border border-[#DDE4EC] bg-white px-2 py-1 font-mono-num text-xs dark:border-white/15 dark:bg-[#141414]"
                      />
                      <span>건</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-[#64748B] dark:text-[#A7A7A7]">최소 권당대출 ≥</span>
                      <input
                        type="number"
                        min={1}
                        max={5000}
                        value={bdMinLoansPerCopy}
                        onChange={(e) => {
                          const v = Math.min(5000, Math.max(1, Number(e.target.value) || 1));
                          setBdMinLoansPerCopy(v);
                          setBdPage(1);
                        }}
                        className="w-16 rounded-sm border border-[#DDE4EC] bg-white px-2 py-1 font-mono-num text-xs dark:border-white/15 dark:bg-[#141414]"
                      />
                      <span>회</span>
                    </label>
                  </div>
                )}
              </section>

              {loadingMap['book-demand'] && !bookDemand ? (
                <LoadingPanel label="도서별 수요 분석 목록을 조회하고 있습니다..." />
              ) : errorMap['book-demand'] ? (
                <ErrorPanel
                  message={errorMap['book-demand']}
                  onRetry={() => void loadMenu('book-demand', { refresh: true })}
                />
              ) : bookDemand ? (
                <>
                  <MetaStrip meta={bookDemand.meta} />

                  <div
                    className={`flex items-start gap-2 rounded-sm border px-4 py-3 text-xs ${
                      bookDemand.view === 'zero_loans'
                        ? 'border-[#D97706]/35 bg-[#FFFBEB] text-[#92400E] dark:border-[#FBBF24]/30 dark:bg-[#2A2008] dark:text-[#FDE68A]'
                        : 'border-[#DDE4EC] bg-white text-[#475569] dark:border-white/10 dark:bg-[#161616] dark:text-[#A7A7A7]'
                    }`}
                  >
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-semibold">{bookDemand.viewDescription}</p>
                      <p className="mt-0.5 text-[11px] opacity-90">{bookDemand.disclaimer}</p>
                    </div>
                  </div>

                  <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-4 dark:border-white/10 dark:bg-[#161616]">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#183B60] dark:text-[#F5F5F5] font-mono-num">
                        검색 결과: 총 {bookDemand.total.toLocaleString()}종 (페이지 {bookDemand.page} /{' '}
                        {bookDemand.totalPages.toLocaleString()})
                      </span>
                      {loadingMap['book-demand'] && (
                        <span className="text-[#006EB5] dark:text-[#7CC4FA]">갱신 중...</span>
                      )}
                    </div>

                    {bookDemand.items.length === 0 ? (
                      <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        조건에 해당하는 도서가 없습니다. 검색어 또는 필터 기준을 조정해 주세요.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-[#DDE4EC] text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                              <th className="py-2.5 pr-3">ISBN13</th>
                              <th className="py-2.5 px-3">도서명</th>
                              <th className="py-2.5 px-3">저자</th>
                              <th className="py-2.5 px-3">KDC</th>
                              <th className="py-2.5 px-2.5 text-right">발행연도</th>
                              <th className="py-2.5 px-2.5 text-right">보유 권수</th>
                              <th className="py-2.5 px-2.5 text-right">누적 대출</th>
                              <th className="py-2.5 pl-2.5 text-right">권당 대출</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#DDE4EC] dark:divide-white/5">
                            {bookDemand.items.map((row) => (
                              <tr
                                key={row.book.isbn}
                                className="hover:bg-[#F5F7FA] dark:hover:bg-[#1F1F1F]"
                              >
                                <td className="py-2.5 pr-3 font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                                  {row.book.isbn}
                                </td>
                                <td className="py-2.5 px-3 max-w-[300px]">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onNavigate({
                                        name: 'book',
                                        bookId: row.book.bookId,
                                        isbn: row.book.isbn,
                                      })
                                    }
                                    className="text-left font-semibold text-[#183B60] hover:text-[#006EB5] hover:underline dark:text-[#F5F5F5] dark:hover:text-[#7CC4FA] line-clamp-2"
                                  >
                                    {row.book.title}
                                  </button>
                                </td>
                                <td className="py-2.5 px-3 max-w-[180px] truncate text-[#475569] dark:text-[#D4D4D4]">
                                  {row.book.authorNames.length > 0
                                    ? row.book.authorNames.join(', ')
                                    : '저자 미상'}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap text-[#64748B] dark:text-[#A7A7A7]">
                                  {row.book.kdcCode
                                    ? `${row.book.kdcCode} ${row.book.kdcName}`
                                    : '미분류'}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                                  {row.book.publishYear ?? '-'}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num">
                                  {row.copyCount.toLocaleString()}권
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num font-bold text-[#183B60] dark:text-[#F5F5F5]">
                                  {row.totalLoans.toLocaleString()}건
                                </td>
                                <td className="py-2.5 pl-2.5 text-right font-mono-num font-bold text-[#006EB5] dark:text-[#C9F56A]">
                                  {row.loansPerCopy !== null
                                    ? `${row.loansPerCopy.toFixed(2)}회`
                                    : '-'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Pagination */}
                    <div className="flex items-center justify-between border-t border-[#DDE4EC] pt-3 text-xs dark:border-white/10">
                      <button
                        type="button"
                        disabled={bookDemand.page <= 1 || loadingMap['book-demand']}
                        onClick={() => setBdPage((p) => Math.max(1, p - 1))}
                        className="rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-1.5 font-semibold text-[#334155] hover:bg-[#F5F7FA] disabled:opacity-40 dark:border-white/15 dark:bg-[#1E1E1E] dark:text-[#F5F5F5]"
                      >
                        ← 이전 페이지
                      </button>
                      <span className="font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                        {bookDemand.page} / {bookDemand.totalPages.toLocaleString()}
                      </span>
                      <button
                        type="button"
                        disabled={
                          bookDemand.page >= bookDemand.totalPages || loadingMap['book-demand']
                        }
                        onClick={() =>
                          setBdPage((p) => Math.min(bookDemand.totalPages, p + 1))
                        }
                        className="rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-1.5 font-semibold text-[#334155] hover:bg-[#F5F7FA] disabled:opacity-40 dark:border-white/15 dark:bg-[#1E1E1E] dark:text-[#F5F5F5]"
                      >
                        다음 페이지 →
                      </button>
                    </div>
                  </section>
                </>
              ) : null}
            </div>
          )}

          {/* ==========================================================
              MENU 4: 이용자 분석
          ========================================================== */}
          {activeMenu === 'user-activity' && (
            <div className="space-y-6">
              {loadingMap['user-activity'] && !userActivity ? (
                <LoadingPanel />
              ) : errorMap['user-activity'] ? (
                <ErrorPanel
                  message={errorMap['user-activity']}
                  onRetry={() => void loadMenu('user-activity', { refresh: true })}
                />
              ) : userActivity ? (
                <>
                  <MetaStrip meta={userActivity.meta} />

                  {/* Year Selector & Cohort Banner */}
                  <section className="rounded-sm border border-[#DDE4EC] bg-white p-4 flex flex-wrap items-center justify-between gap-4 dark:border-white/10 dark:bg-[#161616]">
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                        조회 기간: {userActivity.periodStart} ~ {userActivity.periodEnd} (KST 기준 · 미래 날짜 제외)
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                        {userActivity.cohortDefinition.note}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7]">
                        연도 선택:
                      </span>
                      {userActivity.availableYears.map((yr) => (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => setSelectedYear(yr)}
                          className={`rounded-sm px-3 py-1.5 font-mono-num text-xs font-bold ${
                            userActivity.year === yr
                              ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                              : 'border border-[#DDE4EC] bg-[#F5F7FA] text-[#334155] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#222222] dark:text-[#F5F5F5]'
                          }`}
                        >
                          {yr}년
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Year Totals KPIs */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#DDE4EC] bg-white divide-y lg:divide-y-0 sm:divide-x divide-[#DDE4EC] dark:border-white/10 dark:bg-[#161616] dark:divide-white/10">
                    <div className="p-4">
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">활동 이용자 (참여율)</p>
                      <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                        {userActivity.cohortDefinition.activeReadersInYear} /{' '}
                        {userActivity.cohortDefinition.cohortTotalMembers}명
                      </p>
                      <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                        참여율 {userActivity.cohortDefinition.activeReaderRatePct.toFixed(1)}%
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">대출 건수 (loans)</p>
                      <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#006EB5] dark:text-[#7CC4FA]">
                        {userActivity.yearTotals.loanCount.toLocaleString()}건
                      </p>
                      <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                        고유 도서 {userActivity.yearTotals.distinctBooks.toLocaleString()}종
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">직접 독서 기록 (reading_logs)</p>
                      <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                        {userActivity.yearTotals.manualLogCount.toLocaleString()}건
                      </p>
                      <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                        고유 활동(도서×날짜) {userActivity.yearTotals.distinctActivities.toLocaleString()}건
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">개인·공개 서재 현황</p>
                      <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                        {userActivity.libraryActivity.totalLibraries.toLocaleString()}개
                      </p>
                      <p className="mt-1 text-[11px] font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                        평균 수록 {userActivity.libraryActivity.avgBooksPerLibrary.toFixed(1)}권 · 저장{' '}
                        {userActivity.libraryActivity.totalLibrarySaves.toLocaleString()}건
                      </p>
                    </div>
                  </div>

                  {/* Monthly Chart */}
                  <MonthlyActivityDualChart
                    data={userActivity.monthlyActivity}
                    subtitle={`${userActivity.year}년 (${userActivity.periodStart} ~ ${userActivity.periodEnd}) 대출·직접 독서기록 월별 분리 집계`}
                  />

                  {/* Age Group Stats */}
                  <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#161616]">
                    <div>
                      <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                        연령대별 독서 활동 및 상위 관심 KDC 분야
                      </h3>
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        모수 5명 미만 또는 활동 인원 3명 미만 그룹은 소규모 표본으로 표시됩니다.
                      </p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#DDE4EC] text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                            <th className="py-2.5 pr-3">연령대</th>
                            <th className="py-2.5 px-2.5 text-right">모수 / 활동자</th>
                            <th className="py-2.5 px-2.5 text-right">대출</th>
                            <th className="py-2.5 px-2.5 text-right">독서기록</th>
                            <th className="py-2.5 px-2.5 text-right">활동자 1인당 평균</th>
                            <th className="py-2.5 pl-3">상위 관심 KDC (Top 3)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DDE4EC] dark:divide-white/5">
                          {userActivity.ageGroupStats.map((row) => (
                            <tr key={row.ageGroup} className="hover:bg-[#F5F7FA] dark:hover:bg-[#1F1F1F]">
                              <td className="py-2.5 pr-3 font-bold text-[#183B60] dark:text-[#F5F5F5]">
                                <div className="flex items-center gap-1.5">
                                  <span>{row.ageGroup}</span>
                                  {row.lowSampleWarning && (
                                    <span className="rounded-sm border border-[#D97706]/30 bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E] dark:border-[#FBBF24]/30 dark:bg-[#2A2008] dark:text-[#FDE68A]">
                                      소표본
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num">
                                {row.memberCount}명 / {row.activeReaderCount}명 (
                                {row.activeReaderRatePct.toFixed(0)}%)
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num">
                                {row.loanCount.toLocaleString()}건
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num">
                                {row.manualLogCount.toLocaleString()}건
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num font-semibold text-[#006EB5] dark:text-[#7CC4FA]">
                                {row.avgDistinctBooksPerActiveReader.toFixed(1)}권
                              </td>
                              <td className="py-2.5 pl-3">
                                {row.topKdc.length === 0 ? (
                                  <span className="text-[#94A3B8]">활동 기록 없음</span>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5">
                                    {row.topKdc.map((k) => (
                                      <span
                                        key={k.kdcCode}
                                        className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-2 py-0.5 text-[11px] dark:border-white/10 dark:bg-[#222222]"
                                      >
                                        {k.kdcCode} {k.kdcName}{' '}
                                        <span className="font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                                          ({k.sharePct.toFixed(1)}%)
                                        </span>
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Favorite Authors + Libraries */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                    <section className="xl:col-span-8 rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#161616]">
                      <div>
                        <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                          이용자 선호 작가 Top 10 (대표 작가 전거 통합 기준)
                        </h3>
                        <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                          favorite_authors · v_author_identity · author_statistics_cache 연계 집계
                        </p>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-[#DDE4EC] text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                              <th className="py-2 pr-2">순위</th>
                              <th className="py-2 px-2">대표 작가명</th>
                              <th className="py-2 px-2">주 분야</th>
                              <th className="py-2 px-2 text-right">선호 회원 수</th>
                              <th className="py-2 px-2 text-right">보유 도서</th>
                              <th className="py-2 pl-2 text-right">카탈로그 누적 대출</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#DDE4EC] dark:divide-white/5">
                            {userActivity.favoriteAuthorsRank.map((a, idx) => (
                              <tr key={a.canonicalAuthorId} className="hover:bg-[#F5F7FA] dark:hover:bg-[#1F1F1F]">
                                <td className="py-2.5 pr-2 font-mono-num font-bold text-[#006EB5] dark:text-[#C9F56A]">
                                  {idx + 1}
                                </td>
                                <td className="py-2.5 px-2 font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onNavigate({ name: 'author', authorId: a.canonicalAuthorId })
                                    }
                                    className="hover:text-[#006EB5] hover:underline"
                                  >
                                    {a.authorName}
                                  </button>
                                </td>
                                <td className="py-2.5 px-2 text-[#64748B] dark:text-[#A7A7A7]">
                                  {a.primaryKdc ?? '-'}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono-num font-bold">
                                  {a.favoriteMemberCount}명
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                                  {a.catalogBookCount.toLocaleString()}종
                                </td>
                                <td className="py-2.5 pl-2 text-right font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                                  {a.catalogTotalLoans.toLocaleString()}건
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>

                    <section className="xl:col-span-4 rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#161616]">
                      <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                        개인 서재 생성·저장 통계
                      </h3>
                      <dl className="space-y-2.5 text-xs">
                        <div className="flex items-center justify-between border-b border-[#DDE4EC] pb-2 dark:border-white/10">
                          <dt className="text-[#64748B] dark:text-[#A7A7A7]">전체 서재 수</dt>
                          <dd className="font-mono-num font-bold">{userActivity.libraryActivity.totalLibraries.toLocaleString()}개</dd>
                        </div>
                        <div className="flex items-center justify-between border-b border-[#DDE4EC] pb-2 dark:border-white/10">
                          <dt className="text-[#64748B] dark:text-[#A7A7A7]">공개 / 비공개 서재</dt>
                          <dd className="font-mono-num">
                            {userActivity.libraryActivity.publicLibraries} /{' '}
                            {userActivity.libraryActivity.privateLibraries}개
                          </dd>
                        </div>
                        <div className="flex items-center justify-between border-b border-[#DDE4EC] pb-2 dark:border-white/10">
                          <dt className="text-[#64748B] dark:text-[#A7A7A7]">{userActivity.year}년 신규 서재</dt>
                          <dd className="font-mono-num font-bold text-[#006EB5] dark:text-[#7CC4FA]">
                            {userActivity.libraryActivity.createdInYear.toLocaleString()}개
                          </dd>
                        </div>
                        <div className="flex items-center justify-between border-b border-[#DDE4EC] pb-2 dark:border-white/10">
                          <dt className="text-[#64748B] dark:text-[#A7A7A7]">총 수록 도서 권수</dt>
                          <dd className="font-mono-num">{userActivity.libraryActivity.totalLibraryBooks.toLocaleString()}권</dd>
                        </div>
                        <div className="flex items-center justify-between border-b border-[#DDE4EC] pb-2 dark:border-white/10">
                          <dt className="text-[#64748B] dark:text-[#A7A7A7]">누적 서재 저장(스크랩)</dt>
                          <dd className="font-mono-num">{userActivity.libraryActivity.totalLibrarySaves.toLocaleString()}건</dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-[#64748B] dark:text-[#A7A7A7]">{userActivity.year}년 서재 저장</dt>
                          <dd className="font-mono-num font-bold">{userActivity.libraryActivity.savesInYear.toLocaleString()}건</dd>
                        </div>
                      </dl>
                    </section>
                  </div>
                </>
              ) : null}
            </div>
          )}

          {/* ==========================================================
              MENU 5: 커뮤니티 분석
          ========================================================== */}
          {activeMenu === 'community-activity' && (
            <div className="space-y-6">
              {loadingMap['community-activity'] && !communityActivity ? (
                <LoadingPanel />
              ) : errorMap['community-activity'] ? (
                <ErrorPanel
                  message={errorMap['community-activity']}
                  onRetry={() => void loadMenu('community-activity', { refresh: true })}
                />
              ) : communityActivity ? (
                <>
                  <MetaStrip meta={communityActivity.meta} />

                  {/* Summary KPIs */}
                  <div className="grid grid-cols-2 lg:grid-cols-5 border border-[#DDE4EC] bg-white divide-y lg:divide-y-0 sm:divide-x divide-[#DDE4EC] dark:border-white/10 dark:bg-[#161616] dark:divide-white/10">
                    <div className="p-4">
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">전체 커뮤니티</p>
                      <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                        {communityActivity.summary.totalCommunities}개
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">누적 가입 관계</p>
                      <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                        {communityActivity.summary.totalMemberships.toLocaleString()}건
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">게시글 수</p>
                      <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#006EB5] dark:text-[#7CC4FA]">
                        {communityActivity.summary.totalPosts.toLocaleString()}건
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">댓글 수</p>
                      <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                        {communityActivity.summary.totalComments.toLocaleString()}건
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">공감(좋아요) 수</p>
                      <p className="mt-1 font-mono-num text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                        {communityActivity.summary.totalLikes.toLocaleString()}건
                      </p>
                    </div>
                  </div>

                  {/* Type Breakdown */}
                  <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#161616]">
                    <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      커뮤니티 유형별 분포
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {communityActivity.summary.byType.map((b) => (
                        <div
                          key={b.type}
                          className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-3.5 text-xs dark:border-white/10 dark:bg-[#1E1E1E]"
                        >
                          <p className="font-bold text-[#183B60] dark:text-[#F5F5F5]">
                            {b.label} ({b.communityCount}개)
                          </p>
                          <p className="mt-1.5 font-mono-num text-[#475569] dark:text-[#D4D4D4]">
                            가입 {b.memberCount} · 글 {b.postCount} · 댓글 {b.commentCount} · 공감 {b.likeCount}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Community Table with Explicit Sort Toggle */}
                  <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-4 dark:border-white/10 dark:bg-[#161616]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                          커뮤니티별 가입자 및 참여 활동 상세
                        </h3>
                        <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                          총 참여 활동량 = 게시글 + 댓글 + 공감(좋아요). 가입자 수 기준과 활동량 기준을 분리 비교할 수 있습니다.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { id: 'engagement', label: '참여 활동량 순' },
                            { id: 'members', label: '가입자 수 순' },
                            { id: 'posts', label: '게시글 수 순' },
                          ] as const
                        ).map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setCommunitySort(s.id)}
                            className={`rounded-sm px-3 py-1.5 text-xs font-semibold ${
                              communitySort === s.id
                                ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                                : 'border border-[#DDE4EC] bg-[#F5F7FA] text-[#334155] dark:border-white/10 dark:bg-[#222222] dark:text-[#F5F5F5]'
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#DDE4EC] text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                            <th className="py-2.5 pr-3">커뮤니티명</th>
                            <th className="py-2.5 px-2.5">유형</th>
                            <th className="py-2.5 px-2.5">연결 작가/분야</th>
                            <th className="py-2.5 px-2.5 text-right">가입자</th>
                            <th className="py-2.5 px-2.5 text-right">게시글</th>
                            <th className="py-2.5 px-2.5 text-right">댓글</th>
                            <th className="py-2.5 px-2.5 text-right">공감</th>
                            <th className="py-2.5 px-2.5 text-right">총 참여량</th>
                            <th className="py-2.5 pl-2.5 text-right">최근 활동</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DDE4EC] dark:divide-white/5">
                          {sortedCommunities.map((c) => (
                            <tr key={c.communityId} className="hover:bg-[#F5F7FA] dark:hover:bg-[#1F1F1F]">
                              <td className="py-2.5 pr-3 font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onNavigate({
                                      name: 'communities',
                                      selectedCommunityId: c.communityId,
                                    })
                                  }
                                  className="text-left hover:text-[#006EB5] hover:underline"
                                >
                                  {c.communityName}
                                </button>
                              </td>
                              <td className="py-2.5 px-2.5 text-[#64748B] dark:text-[#A7A7A7]">
                                {c.communityType === 'author'
                                  ? '작가'
                                  : c.communityType === 'kdc'
                                    ? '주제'
                                    : c.communityType === 'mixed'
                                      ? '복합'
                                      : '자유'}
                              </td>
                              <td className="py-2.5 px-2.5 text-[#475569] dark:text-[#D4D4D4]">
                                {[c.authorName, c.kdcCode ? `${c.kdcCode} ${c.kdcName}` : null]
                                  .filter(Boolean)
                                  .join(' · ') || '-'}
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num font-semibold">
                                {c.memberCount}
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num">{c.postCount}</td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num">{c.commentCount}</td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num">{c.likeCount}</td>
                              <td className="py-2.5 px-2.5 text-right font-mono-num font-bold text-[#006EB5] dark:text-[#C9F56A]">
                                {c.totalEngagement}
                              </td>
                              <td className="py-2.5 pl-2.5 text-right font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                                {c.latestActivityAt ? c.latestActivityAt.slice(0, 10) : '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Public Libraries Summary */}
                  <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#161616]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                        공개 서재(라이브러리) 요약 (비공개 서재 제외)
                      </h3>
                      <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        공개 {communityActivity.publicLibrariesSummary.publicLibrariesCount}개 · 수록{' '}
                        {communityActivity.publicLibrariesSummary.publicLibrariesTotalBooks.toLocaleString()}
                        권 · 저장{' '}
                        {communityActivity.publicLibrariesSummary.publicLibrariesTotalSaves.toLocaleString()}
                        건
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {communityActivity.publicLibrariesSummary.topPublicLibraries.map((lib) => (
                        <button
                          key={lib.libraryId}
                          type="button"
                          onClick={() =>
                            onNavigate({ name: 'library', libraryId: lib.libraryId })
                          }
                          className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-3 text-left hover:border-[#006EB5] dark:border-white/10 dark:bg-[#1E1E1E]"
                        >
                          <p className="text-xs font-bold text-[#183B60] dark:text-[#F5F5F5] truncate">
                            {lib.title}
                          </p>
                          <p className="mt-1 font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                            수록 {lib.bookCount}권 · 저장 {lib.saveCount}건
                          </p>
                        </button>
                      ))}
                    </div>
                  </section>
                </>
              ) : null}
            </div>
          )}

          {/* ==========================================================
              MENU 6: 데이터 품질 관리
          ========================================================== */}
          {activeMenu === 'data-quality' && (
            <div className="space-y-6">
              {loadingMap['data-quality'] && !dataQuality ? (
                <LoadingPanel />
              ) : errorMap['data-quality'] ? (
                <ErrorPanel
                  message={errorMap['data-quality']}
                  onRetry={() => void loadMenu('data-quality', { refresh: true })}
                />
              ) : dataQuality ? (
                <>
                  <MetaStrip meta={dataQuality.meta} />

                  <div className="flex items-start gap-2 rounded-sm border border-[#183B60]/25 bg-white px-4 py-3 text-xs text-[#183B60] dark:border-white/15 dark:bg-[#161616] dark:text-[#D4D4D4]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#006EB5] dark:text-[#C9F56A]" />
                    <p>{dataQuality.readOnlyNotice}</p>
                  </div>

                  {/* Schema & Authority Coverage */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#161616]">
                      <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                        스키마 및 작가 전거제어 범위
                      </h3>
                      <dl className="space-y-2 text-xs">
                        <div className="flex items-center justify-between border-b border-[#DDE4EC] pb-2 dark:border-white/10">
                          <dt className="text-[#64748B] dark:text-[#A7A7A7]">DB 테이블 / 뷰 수</dt>
                          <dd className="font-mono-num font-bold">
                            {dataQuality.schema.tablesCount}개 테이블 · {dataQuality.schema.viewsCount}개 뷰
                          </dd>
                        </div>
                        <div className="flex items-center justify-between border-b border-[#DDE4EC] pb-2 dark:border-white/10">
                          <dt className="text-[#64748B] dark:text-[#A7A7A7]">전체 도서 (books)</dt>
                          <dd className="font-mono-num font-bold">
                            {dataQuality.authorityAndCatalog.totalBooks.toLocaleString()}종
                          </dd>
                        </div>
                        <div className="flex items-center justify-between border-b border-[#DDE4EC] pb-2 dark:border-white/10">
                          <dt className="text-[#64748B] dark:text-[#A7A7A7]">
                            원본 작가 레코드 (authors)
                          </dt>
                          <dd className="font-mono-num font-bold">
                            {dataQuality.authorityAndCatalog.rawAuthorRecordsCount.toLocaleString()}건
                          </dd>
                        </div>
                        <div className="flex items-center justify-between border-b border-[#DDE4EC] pb-2 dark:border-white/10">
                          <dt className="text-[#64748B] dark:text-[#A7A7A7]">
                            통합 작가 통계 캐시 (author_statistics_cache)
                          </dt>
                          <dd className="font-mono-num font-bold">
                            {dataQuality.authorityAndCatalog.canonicalAuthorCacheCount.toLocaleString()}건
                          </dd>
                        </div>
                        <div className="flex items-center justify-between border-b border-[#DDE4EC] pb-2 dark:border-white/10">
                          <dt className="text-[#64748B] dark:text-[#A7A7A7]">대표 작가 전거 (author_authorities)</dt>
                          <dd className="font-mono-num font-bold text-[#006EB5] dark:text-[#7CC4FA]">
                            {dataQuality.authorityAndCatalog.authorAuthoritiesCount.toLocaleString()}건
                          </dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-[#64748B] dark:text-[#A7A7A7]">전거 매핑 상태 (verified / uncertain / review)</dt>
                          <dd className="font-mono-num">
                            {dataQuality.authorityAndCatalog.authorityMapVerifiedCount} /{' '}
                            {dataQuality.authorityAndCatalog.authorityMapUncertainCount} /{' '}
                            {dataQuality.authorityAndCatalog.authorityMapNeedsReviewCount}건
                          </dd>
                        </div>
                      </dl>
                      <p className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-2.5 text-[11px] leading-relaxed text-[#475569] dark:border-white/10 dark:bg-[#1E1E1E] dark:text-[#A7A7A7]">
                        {dataQuality.authorityAndCatalog.authorityScopeNote}
                      </p>
                    </section>

                    {/* Book Author Roles */}
                    <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#161616]">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                          도서-작가 연결 역할 분포 (book_authors.role)
                        </h3>
                        <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                          총 {dataQuality.bookAuthorRoles.totalLinks.toLocaleString()}건
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        {dataQuality.bookAuthorRoles.roles.map((r) => (
                          <div key={r.role} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                                {r.role}
                              </span>
                              <span className="font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                                {r.count.toLocaleString()}건 ({r.sharePct.toFixed(2)}%)
                              </span>
                            </div>
                            <div className="h-2 w-full bg-[#F1F5F9] dark:bg-[#232323]">
                              <div
                                className="h-full bg-[#006EB5] dark:bg-[#7CC4FA]"
                                style={{ width: `${Math.min(100, r.sharePct)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>

                  {/* Integrity Diagnostics Table */}
                  <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#161616]">
                    <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      카탈로그 및 인기도 무결성 점검 결과 (읽기 전용)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                      {[
                        {
                          label: 'KDC 미분류 도서 (NULL/공백)',
                          value: dataQuality.integrityChecks.booksUncategorizedKdc,
                          note: '원본 메타데이터상 KDC 누락',
                        },
                        {
                          label: '유효하지 않은 KDC 코드 (kdc_main 미매칭)',
                          value: dataQuality.integrityChecks.booksInvalidKdcCode,
                          note: '참조 정합성 점검',
                        },
                        {
                          label: 'book_popularity 누락 도서',
                          value: dataQuality.integrityChecks.booksMissingPopularity,
                          note: 'books 기준 미매칭 건수',
                        },
                        {
                          label: '고아 book_popularity 레코드',
                          value: dataQuality.integrityChecks.orphanBookPopularity,
                          note: 'books에 없는 ISBN13',
                        },
                        {
                          label: 'copy_count NULL 또는 ≤ 0',
                          value: dataQuality.integrityChecks.popularityNullOrNonPositiveCopies,
                          note: '권당 대출 분모 예외 검증',
                        },
                        {
                          label: 'total_loans NULL 또는 음수',
                          value: dataQuality.integrityChecks.popularityNullOrNegativeLoans,
                          note: '대출 건수 이상치 검증',
                        },
                        {
                          label: '원본 데이터상 누적 대출 0건 도서',
                          value: dataQuality.integrityChecks.booksZeroLoans,
                          note: '미이용 도서 참고 수치',
                        },
                        {
                          label: '발행연도(pub_year) 누락 도서',
                          value: dataQuality.integrityChecks.booksMissingPubYear,
                          note: '연도별 분석 제외 대상',
                        },
                        {
                          label: '연결 저자 없는 도서 (book_authors 없음)',
                          value: dataQuality.integrityChecks.booksWithoutAuthors,
                          note: '저자 메타데이터 미연결',
                        },
                      ].map((chk) => (
                        <div
                          key={chk.label}
                          className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-3.5 dark:border-white/10 dark:bg-[#1E1E1E]"
                        >
                          <p className="font-semibold text-[#334155] dark:text-[#D4D4D4]">
                            {chk.label}
                          </p>
                          <p className="mt-1 font-mono-num text-xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                            {chk.value.toLocaleString()}건
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                            {chk.note}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              ) : null}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
