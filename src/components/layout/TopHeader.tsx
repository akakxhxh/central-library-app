import React, { useState, useRef, useEffect } from 'react';
import {
  BookMarked,
  ChevronDown,
  Compass,
  Home,
  Library,
  LogOut,
  Menu,
  Moon,
  Search,
  Sparkles,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand';
import { LIBRARY_MEGA_MENU } from '../../data/navigationMenu';
import { AppRoute, MemberProfile } from '../../types/library';

interface TopHeaderProps {
  currentRoute: AppRoute;
  searchQuery: string;
  currentUser: MemberProfile | null;
  demoUsers: MemberProfile[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (route: AppRoute) => void;
  onSearchChange: (q: string) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onSwitchDemoUser: (memberId: number) => void;
  onLogout: () => void;
  onToggleMobileMenu: () => void;
}

/**
 * Original geometric vector logo for 중앙도서관 (CENTRAL LIBRARY):
 * Combines open book pages, an architectural civic arch, and a knowledge beacon.
 */
export const CentralLibraryMark: React.FC<{ className?: string }> = ({
  className = 'h-8 w-8',
}) => (
  <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
    <rect
      width="36"
      height="36"
      rx="9"
      className="fill-white stroke-[#DDE4EC] dark:fill-[#181818] dark:stroke-white/15"
      strokeWidth="1.2"
    />
    {/* Open book left & right pages */}
    <path
      d="M7.5 13C7.5 11.8954 8.39543 11 9.5 11H16.5V26.5H10C8.61929 26.5 7.5 25.3807 7.5 24V13Z"
      className="fill-[#006EB5] dark:fill-[#C9F56A]"
    />
    <path
      d="M19.5 11H26.5C27.6046 11 28.5 11.8954 28.5 13V24C28.5 25.3807 27.3807 26.5 26 26.5H19.5V11Z"
      className="fill-[#183B60] dark:fill-[#F5F5F5]"
    />
    {/* Spine connection & top knowledge beacon */}
    <path
      d="M18 11V26.5"
      className="stroke-white dark:stroke-[#080808]"
      strokeWidth="1.8"
    />
    <circle cx="18" cy="7.5" r="2.4" className="fill-[#3445B4] dark:fill-[#C9F56A]" />
    <path
      d="M12.5 8.5C14.1 6.7 16 6 18 6C20 6 21.9 6.7 23.5 8.5"
      className="stroke-[#006EB5] dark:stroke-[#C9F56A]"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeOpacity="0.7"
    />
  </svg>
);

export const TopHeader: React.FC<TopHeaderProps> = ({
  currentRoute,
  searchQuery,
  currentUser,
  demoUsers,
  theme,
  onToggleTheme,
  onNavigate,
  onSearchChange,
  onOpenAuth,
  onSwitchDemoUser,
  onLogout,
  onToggleMobileMenu,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeMegaId, setActiveMegaId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const megaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (megaRef.current && !megaRef.current.contains(e.target as Node)) {
        setActiveMegaId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveMegaId(null);
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigate({ name: 'search', query: searchQuery });
  };

  const activeMegaGroup = LIBRARY_MEGA_MENU.find((g) => g.id === activeMegaId);

  const isGroupActive = (groupId: string) => {
    if (groupId === 'about') return currentRoute.name === 'about';
    if (groupId === 'explore')
      return (
        currentRoute.name === 'explore' ||
        currentRoute.name === 'search' ||
        currentRoute.name === 'book' ||
        currentRoute.name === 'author'
      );
    if (groupId === 'curation')
      return (
        currentRoute.name === 'curation' ||
        currentRoute.name === 'libraries' ||
        currentRoute.name === 'library'
      );
    if (groupId === 'services') return currentRoute.name === 'services';
    if (groupId === 'programs') return currentRoute.name === 'programs';
    if (groupId === 'communities') return currentRoute.name === 'communities';
    if (groupId === 'notices')
      return currentRoute.name === 'notices' || currentRoute.name === 'sitemap';
    if (groupId === 'my-library')
      return (
        currentRoute.name === 'my-library' || currentRoute.name === 'reading-logs'
      );
    if (groupId === 'wrapped') return currentRoute.name === 'wrapped';
    return false;
  };

  return (
    <header
      ref={megaRef}
      onMouseLeave={() => setActiveMegaId(null)}
      className="relative z-40 shrink-0 border-b border-[#DDE4EC] bg-white dark:border-white/5 dark:bg-[#080808]"
    >
      {/* Row 1: Brand, Home + Blue-bordered Unified Search, Theme Toggle & Auth */}
      <div className="flex h-16 items-center justify-between gap-3 sm:gap-4 px-3 sm:px-5">
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DDE4EC] bg-[#F5F7FA] text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#181818] dark:text-[#F5F5F5] dark:hover:bg-[#252525] lg:hidden"
            aria-label="전체 메뉴 열기"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ name: 'home' })}
            className="flex items-center gap-2.5 rounded-lg px-1 py-1 text-left focus-visible:outline-2 focus-visible:outline-[#006EB5] dark:focus-visible:outline-[#C9F56A] whitespace-nowrap shrink-0"
          >
            <CentralLibraryMark className="h-9 w-9" />
            <div className="hidden sm:flex flex-col leading-none">
              <span className="text-[16px] font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
                {BRAND_CONFIG.name}
              </span>
              <span className="font-display text-[9px] font-bold tracking-[0.16em] text-[#006EB5] dark:text-[#A7A7A7] mt-0.5">
                {BRAND_CONFIG.englishName}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ name: 'home' })}
            title="도서관 홈"
            className={`ml-1 flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
              currentRoute.name === 'home'
                ? 'border-[#006EB5]/25 bg-[#D5E7F5] text-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]'
                : 'border-[#DDE4EC] bg-[#F5F7FA] text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#183B60] dark:border-white/5 dark:bg-[#181818] dark:text-[#A7A7A7] dark:hover:bg-[#252525] dark:hover:text-[#F5F5F5]'
            }`}
          >
            <Home className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Center Unified Search (Blue-bordered academic/public library search bar) */}
        <form
          onSubmit={handleSearchSubmit}
          className="flex h-10 flex-1 max-w-[490px] items-center overflow-hidden rounded-full border-2 border-[#006EB5] bg-white pl-3.5 transition-shadow focus-within:ring-2 focus-within:ring-[#006EB5]/25 dark:border-white/15 dark:bg-[#1F1F1F] dark:focus-within:ring-[#C9F56A]/40"
        >
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              onSearchChange(e.target.value);
              if (currentRoute.name === 'search') {
                onNavigate({ name: 'search', query: e.target.value });
              }
            }}
            onFocus={() => {
              if (currentRoute.name !== 'search' && searchQuery.trim()) {
                onNavigate({ name: 'search', query: searchQuery });
              }
            }}
            placeholder="도서명, 작가명, ISBN으로 소장자료를 검색하세요"
            className="w-full bg-transparent text-xs sm:text-sm text-[#212529] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                if (currentRoute.name === 'search') {
                  onNavigate({ name: 'search', query: '' });
                }
              }}
              className="mr-1.5 text-[#64748B] hover:text-[#212529] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
              aria-label="검색어 지우기"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate({ name: 'explore', tab: 'kdc' })}
            title="KDC 분야별 도서 탐색"
            className={`mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
              currentRoute.name === 'explore'
                ? 'bg-[#D5E7F5] text-[#006EB5] dark:bg-transparent dark:text-[#C9F56A]'
                : 'text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#006EB5] dark:text-[#A7A7A7] dark:hover:bg-transparent dark:hover:text-[#F5F5F5]'
            }`}
          >
            <Compass className="h-4 w-4" />
          </button>
          <button
            type="submit"
            aria-label="소장자료 통합검색"
            className="flex h-full items-center justify-center bg-[#006EB5] px-4 text-white transition-colors hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a] shrink-0"
          >
            <Search className="h-4 w-4" />
          </button>
        </form>

        {/* Right Zone: Theme Toggle + Sitemap + Auth / Profile */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환'}
            aria-label={theme === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환'}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#DDE4EC] bg-[#F5F7FA] px-3 text-xs font-semibold text-[#183B60] transition-colors hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#181818] dark:text-[#F5F5F5] dark:hover:bg-[#252525] whitespace-nowrap shrink-0"
          >
            {theme === 'light' ? (
              <>
                <Moon className="h-3.5 w-3.5 text-[#006EB5]" />
                <span className="hidden md:inline">다크</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-[#C9F56A]" />
                <span className="hidden md:inline">라이트</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ name: 'sitemap' })}
            className="hidden xl:inline-flex text-xs font-semibold text-[#64748B] hover:text-[#006EB5] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5] px-2 py-1 whitespace-nowrap"
          >
            사이트맵
          </button>

          {!currentUser ? (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="rounded-full border border-[#DDE4EC] bg-white px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-[#183B60] transition-colors hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-transparent dark:text-[#A7A7A7] dark:hover:bg-[#1E1E1E] dark:hover:text-[#F5F5F5] whitespace-nowrap shrink-0 hidden sm:inline-flex"
              >
                회원가입
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="rounded-full bg-[#006EB5] px-4 sm:px-5 py-2 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-[#183B60] dark:bg-[#F5F5F5] dark:text-[#080808] dark:hover:bg-white whitespace-nowrap shrink-0"
              >
                로그인
              </button>
            </div>
          ) : (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-full border border-[#DDE4EC] bg-[#EAF2F8] p-1 pr-3 text-xs sm:text-sm font-semibold text-[#183B60] transition-colors hover:bg-[#D5E7F5] dark:border-white/10 dark:bg-[#1F1F1F] dark:text-[#F5F5F5] dark:hover:bg-[#2A2A2A] whitespace-nowrap shrink-0"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#006EB5] text-xs font-extrabold text-white dark:bg-[#C9F56A] dark:text-[#080808]">
                  {currentUser.nickname.charAt(0)}
                </span>
                <span className="max-w-[96px] truncate hidden sm:inline">
                  {currentUser.nickname}
                </span>
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl border border-[#DDE4EC] bg-white p-1.5 shadow-2xl z-50 dark:border-white/10 dark:bg-[#252525]">
                  <div className="px-3 py-2 border-b border-[#DDE4EC] dark:border-white/10 mb-1">
                    <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5] truncate">
                      {currentUser.nickname}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] truncate">
                      {currentUser.ageGroup} · {currentUser.loginId}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onNavigate({ name: 'my-library', tab: 'overview' });
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-[#212529] hover:bg-[#EAF2F8] dark:text-[#F5F5F5] dark:hover:bg-white/10"
                  >
                    <User className="h-4 w-4 text-[#006EB5] dark:text-[#A7A7A7]" />
                    <span>나의 도서관</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate({ name: 'my-library', tab: 'libraries' });
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-[#212529] hover:bg-[#EAF2F8] dark:text-[#F5F5F5] dark:hover:bg-white/10"
                  >
                    <Library className="h-4 w-4 text-[#006EB5] dark:text-[#A7A7A7]" />
                    <span>내 라이브러리</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate({ name: 'my-library', tab: 'logs' });
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-[#212529] hover:bg-[#EAF2F8] dark:text-[#F5F5F5] dark:hover:bg-white/10"
                  >
                    <BookMarked className="h-4 w-4 text-[#006EB5] dark:text-[#A7A7A7]" />
                    <span>독서 기록</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate({ name: 'wrapped' });
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-semibold text-[#3445B4] hover:bg-[#EAF2F8] dark:text-[#C9F56A] dark:hover:bg-white/10"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>연말 독서 결산 (Library Wrapped)</span>
                  </button>

                  <div className="my-1 border-t border-[#DDE4EC] dark:border-white/10 pt-1">
                    <p className="px-3 py-1 text-[11px] font-medium text-[#64748B] dark:text-[#A7A7A7]">
                      시연용 계정 전환
                    </p>
                    {demoUsers.map((u) => (
                      <button
                        key={u.memberId}
                        type="button"
                        onClick={() => {
                          onSwitchDemoUser(u.memberId);
                          setMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-md px-3 py-1.5 text-xs hover:bg-[#EAF2F8] dark:hover:bg-white/10 ${
                          u.memberId === currentUser.memberId
                            ? 'text-[#006EB5] font-bold dark:text-[#C9F56A]'
                            : 'text-[#212529] dark:text-[#F5F5F5]'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <Users className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{u.nickname}</span>
                        </span>
                        {u.memberId === currentUser.memberId && <span>현재</span>}
                      </button>
                    ))}
                  </div>

                  <div className="mt-1 border-t border-[#DDE4EC] dark:border-white/10 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onLogout();
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#212529] dark:text-[#A7A7A7] dark:hover:bg-white/10 dark:hover:text-[#F5F5F5]"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>로그아웃</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Desktop Public Library Mega Menu Bar */}
      <nav
        aria-label="중앙도서관 주 메뉴"
        className="hidden lg:flex items-center justify-between px-5 h-11 bg-white border-t border-[#DDE4EC] dark:bg-[#0D0D0D] dark:border-white/5"
      >
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar h-full">
          {LIBRARY_MEGA_MENU.map((group) => {
            const isActive = isGroupActive(group.id);
            const isOpen = activeMegaId === group.id;
            return (
              <button
                key={group.id}
                type="button"
                onMouseEnter={() => setActiveMegaId(group.id)}
                onFocus={() => setActiveMegaId(group.id)}
                onClick={() => {
                  onNavigate(group.defaultRoute);
                  setActiveMegaId(null);
                }}
                aria-expanded={isOpen}
                className={`inline-flex h-full items-center gap-1 px-3 text-[13.5px] font-semibold transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  group.accent
                    ? isActive || isOpen
                      ? 'border-[#3445B4] bg-[#D5E7F5]/60 text-[#3445B4] dark:border-[#C9F56A] dark:bg-[#C9F56A] dark:text-[#080808]'
                      : 'border-transparent text-[#3445B4] hover:bg-[#EAF2F8] dark:text-[#C9F56A] dark:hover:bg-[#1E1E1E]'
                    : isActive || isOpen
                      ? 'border-[#006EB5] bg-[#EAF2F8] text-[#006EB5] font-bold dark:border-[#C9F56A] dark:bg-[#252525] dark:text-[#F5F5F5]'
                      : 'border-transparent text-[#212529] hover:bg-[#EAF2F8] hover:text-[#006EB5] dark:text-[#A7A7A7] dark:hover:bg-[#181818] dark:hover:text-[#F5F5F5]'
                }`}
              >
                {group.accent && <Sparkles className="h-3.5 w-3.5" />}
                <span>{group.label}</span>
                <ChevronDown
                  className={`h-3 w-3 opacity-65 transition-transform ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            );
          })}
        </div>

        <span className="text-[11px] font-medium text-[#64748B] dark:text-[#A7A7A7] whitespace-nowrap shrink-0 hidden xl:inline">
          오늘 개관 · 종합자료실 09:00~22:00 (월요일 정기 휴관 · 시연용)
        </span>
      </nav>

      {/* Mega Menu Dropdown Panel */}
      {activeMegaGroup && (
        <div className="hidden lg:block absolute left-0 right-0 top-full border-b border-[#DDE4EC] bg-white/98 backdrop-blur-xl shadow-2xl z-50 dark:border-white/10 dark:bg-[#141414]/98">
          <div className="mx-auto max-w-6xl px-6 py-6 grid grid-cols-12 gap-8">
            <div className="col-span-4 border-r border-[#DDE4EC] dark:border-white/10 pr-6 flex flex-col justify-between">
              <div>
                <p className="font-mono-num text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
                  {activeMegaGroup.code}
                </p>
                <h2 className="mt-1 text-xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                  {activeMegaGroup.label}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[#64748B] dark:text-[#A7A7A7]">
                  {activeMegaGroup.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onNavigate(activeMegaGroup.defaultRoute);
                  setActiveMegaId(null);
                }}
                className="mt-4 self-start rounded-full bg-[#006EB5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#183B60] transition-colors dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#C9F56A] dark:hover:text-[#080808]"
              >
                {activeMegaGroup.label} 메인 보기
              </button>
            </div>

            <div className="col-span-8 grid grid-cols-2 gap-8">
              {activeMegaGroup.columns.map((col) => (
                <div key={col.heading}>
                  <h3 className="mb-2.5 text-xs font-bold text-[#183B60] dark:text-[#A7A7A7] border-b border-[#DDE4EC] dark:border-white/10 pb-1.5">
                    {col.heading}
                  </h3>
                  <ul className="space-y-1">
                    {col.items.map((item) => (
                      <li key={item.label}>
                        <button
                          type="button"
                          onClick={() => {
                            onNavigate(item.route);
                            setActiveMegaId(null);
                          }}
                          className="w-full rounded-md px-2.5 py-1.5 text-left text-[13px] font-medium text-[#212529] transition-colors hover:bg-[#EAF2F8] hover:text-[#006EB5] dark:text-[#E5E5E5] dark:hover:bg-[#252525] dark:hover:text-[#C9F56A]"
                        >
                          {item.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
