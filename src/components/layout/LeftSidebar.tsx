import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  ChevronDown,
  Compass,
  Home,
  Layers,
  Library,
  Loader2,
  Lock,
  MessageSquareText,
  Plus,
  UserCheck,
  X,
} from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand';
import { LIBRARY_MEGA_MENU } from '../../data/navigationMenu';
import { AppRoute, Book, LibraryCollection, MemberProfile } from '../../types/library';
import { LibraryCover } from '../media/LibraryCover';

interface LeftSidebarProps {
  currentRoute: AppRoute;
  currentUser: MemberProfile | null;
  libraries: LibraryCollection[];
  myLibrariesTotal?: number;
  hasMoreMyLibraries?: boolean;
  loadingMoreMyLibraries?: boolean;
  onLoadMoreMyLibraries?: () => void;
  savedLibraries?: LibraryCollection[];
  savedLibrariesTotal?: number;
  hasMoreSavedLibraries?: boolean;
  loadingMoreSavedLibraries?: boolean;
  onLoadMoreSavedLibraries?: () => void;
  books: Book[];
  mobileOpen: boolean;
  showDesktop?: boolean;
  onCloseMobile: () => void;
  onNavigate: (route: AppRoute) => void;
  onOpenCreateLibrary: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  currentRoute,
  currentUser,
  libraries,
  myLibrariesTotal,
  hasMoreMyLibraries = false,
  loadingMoreMyLibraries = false,
  onLoadMoreMyLibraries,
  savedLibraries: savedLibrariesProp,
  savedLibrariesTotal,
  hasMoreSavedLibraries = false,
  loadingMoreSavedLibraries = false,
  onLoadMoreSavedLibraries,
  books,
  mobileOpen,
  showDesktop = true,
  onCloseMobile,
  onNavigate,
  onOpenCreateLibrary,
  onOpenAuth,
}) => {
  const [libraryTab, setLibraryTab] = useState<'all' | 'mine' | 'saved'>('all');
  const [expandedMobileGroup, setExpandedMobileGroup] = useState<string | null>('about');

  const myLibraries = currentUser
    ? libraries.filter((l) => l.ownerMemberId === currentUser.memberId)
    : [];

  const savedLibraries = currentUser
    ? savedLibrariesProp ??
      libraries.filter(
        (l) =>
          l.ownerMemberId !== currentUser.memberId &&
          currentUser.savedLibraryIds.includes(l.libraryId)
      )
    : [];

  const handleNav = (route: AppRoute) => {
    onNavigate(route);
    onCloseMobile();
  };

  const navItems: {
    id: string;
    label: string;
    icon: React.ReactNode;
    route: AppRoute;
    active: boolean;
    accent?: boolean;
  }[] = [
    {
      id: 'home',
      label: '홈',
      icon: <Home className="h-4.5 w-4.5" />,
      route: { name: 'home' },
      active: currentRoute.name === 'home',
    },
    {
      id: 'explore',
      label: '자료검색',
      icon: <Compass className="h-4.5 w-4.5" />,
      route: { name: 'explore', tab: 'all' },
      active: currentRoute.name === 'explore' || currentRoute.name === 'search',
    },
    {
      id: 'curation',
      label: '추천도서',
      icon: <Layers className="h-4.5 w-4.5" />,
      route: { name: 'curation', tab: 'librarian' },
      active: currentRoute.name === 'curation',
    },
    {
      id: 'communities',
      label: '커뮤니티',
      icon: <MessageSquareText className="h-4.5 w-4.5" />,
      route: { name: 'communities', tab: 'feed' },
      active: currentRoute.name === 'communities',
    },
    {
      id: 'my-library',
      label: '나의 도서관',
      icon: <UserCheck className="h-4.5 w-4.5" />,
      route: { name: 'my-library', tab: 'overview' },
      active: currentRoute.name === 'my-library',
    },
    {
      id: 'reading-logs',
      label: '독서 기록',
      icon: <BookOpen className="h-4.5 w-4.5" />,
      route: { name: 'reading-logs' },
      active: currentRoute.name === 'reading-logs',
    },
    {
      id: 'wrapped',
      label: '연말 독서 결산',
      icon: <Award className="h-4.5 w-4.5" />,
      route: { name: 'wrapped' },
      active: currentRoute.name === 'wrapped',
      accent: true,
    },
  ];

  const renderSidebarContent = (isMobileDrawer: boolean) => (
    <div
      className={`flex flex-col gap-3 short:gap-2 ${
        isMobileDrawer
          ? 'min-h-full'
          : 'h-full compact-h:h-auto compact-h:min-h-full'
      }`}
    >
      {/* Top Primary Navigation */}
      <nav
        aria-label="빠른 탐색 메뉴"
        className="shrink-0 rounded-sm border border-[#DDE4EC] bg-white p-2 short:p-1.5 flex flex-col gap-0.5 short:gap-0 dark:border-white/10 dark:bg-[#141414]"
      >
        {isMobileDrawer && (
          <div className="flex items-center justify-between px-2 py-1.5 mb-1 border-b border-[#DDE4EC] dark:border-white/10">
            <span className="text-sm font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              {BRAND_CONFIG.name}
            </span>
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-sm p-1 text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:bg-white/10 dark:hover:text-[#F5F5F5]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        )}

        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNav(item.route)}
            className={`flex w-full items-center gap-3 rounded-sm px-3 py-2.5 short:py-1.5 text-[13.5px] font-medium transition-colors whitespace-nowrap ${
              item.active
                ? 'bg-[#EAF2F8] text-[#183B60] font-bold dark:bg-[#1E2A3A] dark:text-[#7CC4FA]'
                : 'text-[#334155] hover:bg-[#F5F7FA] hover:text-[#006EB5] dark:text-[#D4D4D4] dark:hover:bg-[#1E1E1E] dark:hover:text-[#F5F5F5]'
            }`}
          >
            <span className={`shrink-0 ${item.active ? 'text-[#006EB5] dark:text-[#7CC4FA]' : 'text-[#64748B] dark:text-[#A7A7A7]'}`}>
              {item.icon}
            </span>
            <span className="truncate">{item.label}</span>
          </button>
        ))}

        {/* Full Public Library Menu Accordion inside Mobile Drawer */}
        {isMobileDrawer && (
          <div className="mt-2 border-t border-[#DDE4EC] dark:border-white/10 pt-2 space-y-1">
            <p className="px-3 py-1 text-[11px] font-semibold text-[#64748B] dark:text-[#A7A7A7]">
              도서관 전체 메뉴
            </p>
            {LIBRARY_MEGA_MENU.map((group) => {
              const expanded = expandedMobileGroup === group.id;
              return (
                <div
                  key={group.id}
                  className="rounded-sm border border-[#DDE4EC] bg-white dark:border-white/10 dark:bg-[#1A1A1A]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedMobileGroup(expanded ? null : group.id)
                    }
                    className="flex w-full items-center justify-between px-3 py-2 text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]"
                  >
                    <span>
                      {group.code}. {group.label}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        expanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {expanded && (
                    <div className="border-t border-[#DDE4EC] px-2 py-1.5 space-y-0.5 dark:border-white/10">
                      {group.columns.flatMap((col) =>
                        col.items.map((sub) => (
                          <button
                            key={sub.label}
                            type="button"
                            onClick={() => handleNav(sub.route)}
                            className="block w-full rounded-sm px-2 py-1.5 text-left text-xs text-[#334155] hover:bg-[#F5F7FA] hover:text-[#006EB5] dark:text-[#D4D4D4] dark:hover:bg-[#252525] dark:hover:text-[#7CC4FA]"
                          >
                            {sub.label}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </nav>

      {/* Bottom Personal Library Section */}
      <div
        className={`flex flex-1 flex-col rounded-sm border border-[#DDE4EC] bg-white dark:border-white/10 dark:bg-[#141414] ${
          isMobileDrawer ? '' : 'min-h-0 compact-h:min-h-fit'
        }`}
      >
        <div className="shrink-0 flex items-center justify-between border-b border-[#DDE4EC] px-4 py-3 short:px-3.5 short:py-2 dark:border-white/10">
          <button
            type="button"
            onClick={() => handleNav({ name: 'libraries' })}
            className="flex items-center gap-2 text-[14px] font-bold text-[#183B60] transition-colors hover:text-[#006EB5] dark:text-[#F5F5F5] dark:hover:text-[#7CC4FA] whitespace-nowrap"
          >
            <Library className="h-4.5 w-4.5 text-[#006EB5] dark:text-[#7CC4FA]" />
            <span>내 라이브러리</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!currentUser) {
                onOpenAuth('login');
              } else {
                onOpenCreateLibrary();
              }
            }}
            className="flex items-center gap-1 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-2.5 py-1 text-xs font-semibold text-[#183B60] transition-colors hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#202020] dark:text-[#F5F5F5] dark:hover:bg-[#2B2B2B] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5 text-[#006EB5] dark:text-[#7CC4FA]" />
            <span>만들기</span>
          </button>
        </div>

        {currentUser && (
          <div className="shrink-0 flex items-center border-b border-[#DDE4EC] px-3 dark:border-white/10">
            {(
              [
                { key: 'all', label: '전체' },
                { key: 'mine', label: '내 서재' },
                { key: 'saved', label: '저장한 서재' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setLibraryTab(tab.key)}
                className={`border-b-2 px-2.5 py-2 short:py-1.5 text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  libraryTab === tab.key
                    ? 'border-[#006EB5] text-[#183B60] dark:border-[#7CC4FA] dark:text-[#7CC4FA]'
                    : 'border-transparent text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        <div
          className={`flex-1 px-2.5 py-3 short:py-2 space-y-3 short:space-y-2 ${
            isMobileDrawer
              ? ''
              : 'min-h-0 overflow-y-auto library-scroll compact-h:min-h-fit compact-h:overflow-visible'
          }`}
        >
          {!currentUser ? (
            <div className="space-y-3 pt-1">
              <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-3.5 dark:border-white/10 dark:bg-[#1B1B1B]">
                <p className="text-[13px] font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  첫 번째 라이브러리를 만드세요.
                </p>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
                  관심 도서를 테마별로 모아 나만의 서재를 구성할 수 있습니다.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="mt-3 rounded-sm bg-[#006EB5] px-4 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#183B60]"
                >
                  새 라이브러리 생성
                </button>
              </div>

              <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-3.5 dark:border-white/10 dark:bg-[#1B1B1B]">
                <p className="text-[13px] font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  독서문화 프로그램에 참여하세요.
                </p>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
                  작가와의 만남, 독서교실, 전시 일정을 달력에서 바로 확인하세요.
                </p>
                <button
                  type="button"
                  onClick={() => handleNav({ name: 'programs', view: 'list' })}
                  className="mt-3 rounded-sm border border-[#006EB5] bg-white px-4 py-1.5 text-xs font-bold text-[#006EB5] transition-colors hover:bg-[#006EB5] hover:text-white dark:border-white/20 dark:bg-[#252525] dark:text-[#7CC4FA]"
                >
                  프로그램 보기
                </button>
              </div>
            </div>
          ) : (
            <>
              {(libraryTab === 'all' || libraryTab === 'mine') && (
                <div>
                  <p className="px-2 pb-1.5 text-[11px] font-semibold text-[#64748B] dark:text-[#A7A7A7]">
                    내가 만든 라이브러리 ({(myLibrariesTotal ?? myLibraries.length).toLocaleString()})
                  </p>
                  {myLibraries.length === 0 ? (
                    <p className="px-2 py-2 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                      아직 만든 라이브러리가 없습니다.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#DDE4EC]/70 dark:divide-white/5">
                      {myLibraries.map((lib) => {
                        const isActive =
                          currentRoute.name === 'library' &&
                          currentRoute.libraryId === lib.libraryId;
                        return (
                          <button
                            key={lib.libraryId}
                            type="button"
                            onClick={() => handleNav({ name: 'library', libraryId: lib.libraryId })}
                            className={`flex w-full items-center gap-3 rounded-sm p-2 short:p-1.5 text-left transition-colors ${
                              isActive
                                ? 'bg-[#EAF2F8] dark:bg-[#1E2A3A]'
                                : 'hover:bg-[#F5F7FA] dark:hover:bg-[#1E1E1E]'
                            }`}
                          >
                            <div className="h-10 w-10 short:h-9 short:w-9 shrink-0">
                              <LibraryCover library={lib} books={books} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p
                                className={`truncate text-[13px] font-semibold ${
                                  isActive
                                    ? 'text-[#006EB5] font-bold dark:text-[#7CC4FA]'
                                    : 'text-[#334155] dark:text-[#F5F5F5]'
                                }`}
                              >
                                {lib.title}
                              </p>
                              <div className="flex items-center gap-1 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                                {!lib.isPublic && <Lock className="h-3 w-3 shrink-0" />}
                                <span>{lib.isPublic ? '공개 서재' : '비공개'}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-num">
                                  {lib.bookCount ?? lib.bookIds.length}권
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                      {hasMoreMyLibraries && onLoadMoreMyLibraries && (
                        <button
                          type="button"
                          disabled={loadingMoreMyLibraries}
                          onClick={onLoadMoreMyLibraries}
                          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-2.5 py-1.5 text-[11px] font-semibold text-[#006EB5] hover:bg-[#EAF2F8] disabled:opacity-50 dark:border-white/10 dark:bg-[#202020] dark:text-[#7CC4FA] dark:hover:bg-[#2B2B2B]"
                        >
                          {loadingMoreMyLibraries && <Loader2 className="h-3 w-3 animate-spin" />}
                          <span>
                            더 보기 ({myLibraries.length}/{(myLibrariesTotal ?? myLibraries.length).toLocaleString()})
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {(libraryTab === 'all' || libraryTab === 'saved') && (
                <div className="pt-2 border-t border-[#DDE4EC] dark:border-white/10">
                  <p className="px-2 pb-1.5 text-[11px] font-semibold text-[#64748B] dark:text-[#A7A7A7]">
                    저장한 라이브러리 ({(savedLibrariesTotal ?? savedLibraries.length).toLocaleString()})
                  </p>
                  {savedLibraries.length === 0 ? (
                    <p className="px-2 py-2 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                      공개 서재를 저장해 이곳에 모아보세요.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#DDE4EC]/70 dark:divide-white/5">
                      {savedLibraries.map((lib) => {
                        const isActive =
                          currentRoute.name === 'library' &&
                          currentRoute.libraryId === lib.libraryId;
                        return (
                          <button
                            key={lib.libraryId}
                            type="button"
                            onClick={() => handleNav({ name: 'library', libraryId: lib.libraryId })}
                            className={`flex w-full items-center gap-3 rounded-sm p-2 short:p-1.5 text-left transition-colors ${
                              isActive
                                ? 'bg-[#EAF2F8] dark:bg-[#1E2A3A]'
                                : 'hover:bg-[#F5F7FA] dark:hover:bg-[#1E1E1E]'
                            }`}
                          >
                            <div className="h-10 w-10 short:h-9 short:w-9 shrink-0">
                              <LibraryCover library={lib} books={books} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p
                                className={`truncate text-[13px] font-semibold ${
                                  isActive
                                    ? 'text-[#006EB5] font-bold dark:text-[#7CC4FA]'
                                    : 'text-[#334155] dark:text-[#F5F5F5]'
                                }`}
                              >
                                {lib.title}
                              </p>
                              <p className="truncate text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                                {lib.ownerNickname} · {lib.bookCount ?? lib.bookIds.length}권
                              </p>
                            </div>
                          </button>
                        );
                      })}
                      {hasMoreSavedLibraries && onLoadMoreSavedLibraries && (
                        <button
                          type="button"
                          disabled={loadingMoreSavedLibraries}
                          onClick={onLoadMoreSavedLibraries}
                          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-2.5 py-1.5 text-[11px] font-semibold text-[#006EB5] hover:bg-[#EAF2F8] disabled:opacity-50 dark:border-white/10 dark:bg-[#202020] dark:text-[#7CC4FA] dark:hover:bg-[#2B2B2B]"
                        >
                          {loadingMoreSavedLibraries && <Loader2 className="h-3 w-3 animate-spin" />}
                          <span>
                            더 보기 ({savedLibraries.length}/{(savedLibrariesTotal ?? savedLibraries.length).toLocaleString()})
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Quiet Sidebar Footer Links */}
        <div className="shrink-0 border-t border-[#DDE4EC] dark:border-white/5 px-4 py-3 short:px-3.5 short:py-2 text-[11px] text-[#64748B] dark:text-[#A7A7A7] space-y-2 short:space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <button
              type="button"
              onClick={() => handleNav({ name: 'services', section: 'loans' })}
              className="hover:text-[#006EB5] dark:hover:text-[#F5F5F5]"
            >
              이용안내
            </button>
            <button
              type="button"
              onClick={() => handleNav({ name: 'notices', tab: 'faq' })}
              className="hover:text-[#006EB5] dark:hover:text-[#F5F5F5]"
            >
              FAQ
            </button>
            <button
              type="button"
              onClick={() => handleNav({ name: 'sitemap' })}
              className="hover:text-[#006EB5] dark:hover:text-[#F5F5F5]"
            >
              사이트맵
            </button>
          </div>
          <p className="text-[10px] text-[#64748B]/80 dark:text-[#A7A7A7]/70 leading-snug">
            시연용 가상 콘텐츠 · 중앙도서관
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {showDesktop && (
        <aside className="hidden lg:block w-[264px] shrink-0 h-full overflow-y-auto library-scroll">
          {renderSidebarContent(false)}
        </aside>
      )}

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#183B60]/45 backdrop-blur-xs dark:bg-black/75"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[290px] max-w-[85vw] h-full bg-[#F5F7FA] dark:bg-[#080808] p-2 overflow-y-auto library-scroll">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
