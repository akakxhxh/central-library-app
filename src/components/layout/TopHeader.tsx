import React, { useState, useRef, useEffect } from 'react';
import {
  Award,
  BookMarked,
  ChevronDown,
  Library,
  LogOut,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand';
import { LIBRARY_MEGA_MENU } from '../../data/navigationMenu';
import { AppRoute, MemberProfile } from '../../types/library';

interface TopHeaderProps {
  currentRoute: AppRoute;
  searchQuery: string;
  currentUser: MemberProfile | null;
  authLoading?: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (route: AppRoute) => void;
  onSearchChange: (q: string) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onLogout: () => void;
  onToggleMobileMenu: () => void;
}

/**
 * Minimal geometric open-book symbol for 중앙도서관 (CENTRAL LIBRARY):
 * Straight architectural lines in navy and blue with no rounded container box.
 */
export const CentralLibraryMark: React.FC<{ className?: string }> = ({
  className = 'h-8 w-8',
}) => (
  <svg viewBox="0 0 32 28" fill="none" className={className} aria-hidden="true">
    <path
      d="M2.5 5.5L15 8.5V24.5L2.5 21.5V5.5Z"
      className="fill-[#006EB5] dark:fill-[#60A5FA]"
    />
    <path
      d="M29.5 5.5L17 8.5V24.5L29.5 21.5V5.5Z"
      className="fill-[#183B60] dark:fill-[#E2E8F0]"
    />
    <path
      d="M6.5 3.2L15 6.2V7.4L6.5 4.4V3.2Z"
      className="fill-[#183B60]/55 dark:fill-[#93C5FD]"
    />
    <path
      d="M25.5 3.2L17 6.2V7.4L25.5 4.4V3.2Z"
      className="fill-[#006EB5]/65 dark:fill-[#60A5FA]/80"
    />
    <rect
      x="15.2"
      y="8.2"
      width="1.6"
      height="16.5"
      className="fill-[#DDE4EC] dark:fill-[#141414]"
    />
  </svg>
);

export const TopHeader: React.FC<TopHeaderProps> = ({
  currentRoute,
  searchQuery,
  currentUser,
  authLoading = false,
  theme,
  onToggleTheme,
  onNavigate,
  onSearchChange,
  onOpenAuth,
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
    onNavigate({ name: 'search', query: searchQuery, scope: 'all' });
  };

  const activeMegaGroup = LIBRARY_MEGA_MENU.find((g) => g.id === activeMegaId);

  const isGroupActive = (groupId: string) => {
    if (groupId === 'explore') {
      return (
        currentRoute.name === 'explore' ||
        currentRoute.name === 'search' ||
        currentRoute.name === 'book' ||
        currentRoute.name === 'author'
      );
    }
    if (groupId === 'services') return currentRoute.name === 'services';
    if (groupId === 'culture') {
      return (
        currentRoute.name === 'curation' || currentRoute.name === 'programs'
      );
    }
    if (groupId === 'communities') {
      return (
        currentRoute.name === 'communities' ||
        currentRoute.name === 'libraries' ||
        currentRoute.name === 'library'
      );
    }
    if (groupId === 'my-library') {
      return (
        currentRoute.name === 'my-library' ||
        currentRoute.name === 'reading-logs' ||
        currentRoute.name === 'wrapped'
      );
    }
    if (groupId === 'about') {
      return (
        currentRoute.name === 'about' ||
        currentRoute.name === 'notices' ||
        currentRoute.name === 'sitemap'
      );
    }
    return false;
  };

  const showSubpageHeaderSearch = currentRoute.name !== 'home';

  return (
    <header
      ref={megaRef}
      onMouseLeave={() => setActiveMegaId(null)}
      className="relative z-40 shrink-0 border-b border-[#DDE4EC] bg-white dark:border-white/10 dark:bg-[#0D0D0D]"
    >
      {/* Row 1: Civic Public Library Utility Header (~88px on desktop) */}
      <div className="mx-auto flex h-[72px] lg:h-[88px] max-w-[1360px] items-center justify-between gap-4 px-4 sm:px-6">
        {/* Left: Mobile drawer trigger + Existing Central Library Logo */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="flex h-10 w-10 items-center justify-center rounded-md border border-[#DDE4EC] bg-[#F5F7FA] text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#1A1A1A] dark:text-[#F5F5F5] dark:hover:bg-[#252525] lg:hidden"
            aria-label="전체 메뉴 열기"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ name: 'home' })}
            className="flex items-center gap-3 rounded-sm py-1 text-left focus-visible:outline-2 focus-visible:outline-[#006EB5] dark:focus-visible:outline-[#C9F56A] whitespace-nowrap shrink-0"
          >
            <CentralLibraryMark className="h-8 w-9 sm:h-9 sm:w-10" />
            <div className="flex flex-col leading-none">
              <span className="text-[17px] sm:text-[19px] font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
                {BRAND_CONFIG.name}
              </span>
              <span className="font-display text-[10px] font-bold tracking-[0.18em] text-[#006EB5] dark:text-[#7CC4FA] mt-1">
                {BRAND_CONFIG.englishName}
              </span>
            </div>
          </button>
        </div>

        {/* Subpage Compact Header Search (Hidden on Home so Main Hero Search stands alone) */}
        {showSubpageHeaderSearch && (
          <form
            onSubmit={handleSearchSubmit}
            className="hidden md:flex h-10 flex-1 max-w-[420px] items-center overflow-hidden rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] pl-3.5 focus-within:border-[#006EB5] focus-within:bg-white dark:border-white/15 dark:bg-[#1A1A1A] dark:focus-within:border-[#7CC4FA]"
          >
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (currentRoute.name === 'search') {
                  onNavigate({ name: 'search', query: e.target.value, scope: 'all' });
                }
              }}
              placeholder="도서명, 작가명, ISBN 검색"
              aria-label="소장자료 빠른 검색"
              className="w-full bg-transparent text-sm text-[#334155] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  if (currentRoute.name === 'search') {
                    onNavigate({ name: 'search', query: '', scope: 'all' });
                  }
                }}
                className="mr-1.5 text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
                aria-label="검색어 지우기"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <button
              type="submit"
              aria-label="검색 실행"
              className="flex h-full items-center justify-center bg-[#006EB5] px-3.5 text-white transition-colors hover:bg-[#183B60] shrink-0"
            >
              <Search className="h-4 w-4" />
            </button>
          </form>
        )}

        {/* Right: Clean utility links (이용안내, 사이트맵, 다크모드) & Auth */}
        <div className="flex items-center gap-3 sm:gap-5 shrink-0">
          <nav
            aria-label="상단 유틸리티 메뉴"
            className="hidden sm:flex items-center gap-4 text-[13px] font-medium text-[#64748B] dark:text-[#A7A7A7]"
          >
            <button
              type="button"
              onClick={() => onNavigate({ name: 'services', section: 'loans' })}
              className="hover:text-[#006EB5] dark:hover:text-[#F5F5F5] transition-colors whitespace-nowrap shrink-0"
            >
              이용안내
            </button>
            <span className="h-3 w-px bg-[#DDE4EC] dark:bg-white/15" aria-hidden="true" />
            <button
              type="button"
              onClick={() => onNavigate({ name: 'sitemap' })}
              className="hover:text-[#006EB5] dark:hover:text-[#F5F5F5] transition-colors whitespace-nowrap shrink-0"
            >
              사이트맵
            </button>
          </nav>

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환'}
            aria-label={theme === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환'}
            className="inline-flex h-9 w-9 sm:w-auto items-center justify-center gap-1.5 rounded-sm border border-[#DDE4EC] bg-white sm:px-3 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F5F7FA] dark:border-white/15 dark:bg-[#1A1A1A] dark:text-[#F5F5F5] dark:hover:bg-[#252525] whitespace-nowrap shrink-0"
          >
            {theme === 'light' ? (
              <>
                <Moon className="h-4 w-4 text-[#183B60]" />
                <span className="hidden md:inline">다크</span>
              </>
            ) : (
              <>
                <Sun className="h-4 w-4 text-[#C9F56A]" />
                <span className="hidden md:inline">라이트</span>
              </>
            )}
          </button>

          {authLoading ? (
            <div className="h-9 w-24 animate-pulse rounded-sm bg-[#F5F7FA] dark:bg-[#1F1F1F]" />
          ) : !currentUser ? (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="rounded-sm bg-[#006EB5] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#183B60] whitespace-nowrap shrink-0"
              >
                로그인
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="hidden sm:inline-flex rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#334155] transition-colors hover:bg-[#F5F7FA] dark:border-white/15 dark:bg-[#1A1A1A] dark:text-[#F5F5F5] dark:hover:bg-[#252525] whitespace-nowrap shrink-0"
              >
                회원가입
              </button>
            </div>
          ) : (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-2.5 py-1.5 text-xs sm:text-sm font-semibold text-[#183B60] transition-colors hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#1A1A1A] dark:text-[#F5F5F5] dark:hover:bg-[#252525] whitespace-nowrap shrink-0"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#183B60] text-xs font-bold text-white dark:bg-[#C9F56A] dark:text-[#080808]">
                  {currentUser.nickname.charAt(0)}
                </span>
                <span className="max-w-[100px] truncate hidden sm:inline">
                  {currentUser.nickname}
                </span>
                <ChevronDown className="h-3.5 w-3.5 opacity-65" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-sm border border-[#DDE4EC] bg-white p-1.5 shadow-sm z-50 dark:border-white/15 dark:bg-[#1E1E1E]"
                >
                  <div className="px-3 py-2.5 border-b border-[#DDE4EC] dark:border-white/10 mb-1">
                    <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5] truncate">
                      {currentUser.nickname}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] truncate">
                      {currentUser.ageGroup} · {currentUser.email}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onNavigate({ name: 'my-library', tab: 'overview' });
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-sm px-3 py-2 text-sm text-[#334155] hover:bg-[#F5F7FA] dark:text-[#F5F5F5] dark:hover:bg-white/10"
                  >
                    <User className="h-4 w-4 text-[#006EB5] dark:text-[#7CC4FA]" />
                    <span>나의 도서관</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onNavigate({ name: 'my-library', tab: 'libraries' });
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-sm px-3 py-2 text-sm text-[#334155] hover:bg-[#F5F7FA] dark:text-[#F5F5F5] dark:hover:bg-white/10"
                  >
                    <Library className="h-4 w-4 text-[#006EB5] dark:text-[#7CC4FA]" />
                    <span>나의 라이브러리</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onNavigate({ name: 'reading-logs' });
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-sm px-3 py-2 text-sm text-[#334155] hover:bg-[#F5F7FA] dark:text-[#F5F5F5] dark:hover:bg-white/10"
                  >
                    <BookMarked className="h-4 w-4 text-[#006EB5] dark:text-[#7CC4FA]" />
                    <span>독서 기록</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onNavigate({ name: 'wrapped' });
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-sm px-3 py-2 text-sm font-semibold text-[#183B60] hover:bg-[#F5F7FA] dark:text-[#7CC4FA] dark:hover:bg-white/10"
                  >
                    <Award className="h-4 w-4" />
                    <span>연말 독서 결산</span>
                  </button>

                  {currentUser.isAdmin && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onNavigate({ name: 'admin' });
                        setMenuOpen(false);
                      }}
                      className="mt-1 flex w-full items-center gap-2.5 rounded-sm border border-[#183B60]/15 bg-[#EAF2F8]/60 px-3 py-2 text-sm font-bold text-[#183B60] hover:bg-[#EAF2F8] dark:border-[#C9F56A]/25 dark:bg-[#192814] dark:text-[#C9F56A] dark:hover:bg-[#22381B]"
                    >
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>사서·관리자 대시보드</span>
                    </button>
                  )}

                  <div className="mt-1 border-t border-[#DDE4EC] dark:border-white/10 pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onLogout();
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-sm px-3 py-2 text-sm text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:bg-white/10 dark:hover:text-[#F5F5F5]"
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

      {/* Row 2: Desktop 6-Item GNB Bar (h-16 = 64px) */}
      <nav
        aria-label="중앙도서관 주 메뉴"
        className="hidden lg:block border-t border-[#DDE4EC] bg-white dark:border-white/10 dark:bg-[#111111]"
      >
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between px-6">
          <ul className="flex h-full w-full items-center justify-between max-w-[960px]">
            {LIBRARY_MEGA_MENU.map((group) => {
              const isActive = isGroupActive(group.id);
              const isOpen = activeMegaId === group.id;
              return (
                <li key={group.id} className="h-full flex items-center">
                  <button
                    type="button"
                    onMouseEnter={() => setActiveMegaId(group.id)}
                    onFocus={() => setActiveMegaId(group.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setActiveMegaId(group.id);
                      } else if (e.key === 'Escape') {
                        setActiveMegaId(null);
                      }
                    }}
                    onClick={() => {
                      if (activeMegaId === group.id) {
                        onNavigate(group.defaultRoute);
                        setActiveMegaId(null);
                      } else {
                        setActiveMegaId(group.id);
                      }
                    }}
                    aria-expanded={isOpen}
                    aria-haspopup="true"
                    className={`inline-flex h-full items-center gap-1.5 px-3 text-[16px] xl:text-[17px] font-semibold transition-colors whitespace-nowrap shrink-0 border-b-[3px] focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[#006EB5] ${
                      isActive || isOpen
                        ? 'border-[#006EB5] text-[#006EB5] dark:border-[#7CC4FA] dark:text-[#7CC4FA]'
                        : 'border-transparent text-[#183B60] hover:text-[#006EB5] dark:text-[#E5E5E5] dark:hover:text-[#7CC4FA]'
                    }`}
                  >
                    <span>{group.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <button
            type="button"
            onClick={() => onNavigate({ name: 'about', section: 'hours' })}
            className="hidden xl:inline-flex text-xs font-medium text-[#64748B] hover:text-[#006EB5] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5] whitespace-nowrap shrink-0"
          >
            이용시간 안내 (시연용)
          </button>
        </div>
      </nav>

      {/* Mega Menu Dropdown Panel */}
      {activeMegaGroup && (
        <div
          role="region"
          aria-label={`${activeMegaGroup.label} 하위 메뉴`}
          className="hidden lg:block absolute left-0 right-0 top-full border-b border-[#DDE4EC] bg-white shadow-lg z-50 dark:border-white/10 dark:bg-[#141414]"
        >
          <div className="mx-auto max-w-[1360px] px-6 py-7 grid grid-cols-12 gap-8">
            <div className="col-span-4 border-r border-[#DDE4EC] dark:border-white/10 pr-6 flex flex-col justify-between">
              <div>
                <h2 className="text-xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  {activeMegaGroup.label}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#64748B] dark:text-[#A7A7A7]">
                  {activeMegaGroup.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onNavigate(activeMegaGroup.defaultRoute);
                  setActiveMegaId(null);
                }}
                className="mt-5 self-start rounded-sm bg-[#183B60] px-4 py-2 text-xs font-semibold text-white hover:bg-[#006EB5] transition-colors dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#006EB5]"
              >
                {activeMegaGroup.label} 바로가기 →
              </button>
            </div>

            <div className="col-span-8 grid grid-cols-2 gap-8">
              {activeMegaGroup.columns.map((col) => (
                <div key={col.heading}>
                  <h3 className="mb-3 text-xs font-bold text-[#183B60] dark:text-[#7CC4FA] border-b border-[#DDE4EC] dark:border-white/10 pb-2">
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
                          className="w-full rounded-sm px-2.5 py-2 text-left text-sm font-medium text-[#334155] transition-colors hover:bg-[#F5F7FA] hover:text-[#006EB5] dark:text-[#E5E5E5] dark:hover:bg-[#222222] dark:hover:text-[#7CC4FA]"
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
