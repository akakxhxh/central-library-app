import React, { useState } from 'react';
import {
  Award,
  BookMarked,
  BookOpenCheck,
  Compass,
  Library,
  Search,
  Users,
} from 'lucide-react';
import { MOCK_NOTICES } from '../data/mockData';
import { AppRoute, Author, Book, LibraryCollection, MemberProfile } from '../types/library';

const HERO_IMAGE_URL = '/src/assets/images/public_library_hero_1796979938499.jpg';

interface HomePageProps {
  currentUser: MemberProfile | null;
  books: Book[];
  authors: Author[];
  libraries: LibraryCollection[];
  onNavigate: (route: AppRoute) => void;
  onQuickAddLibrary: (book: Book) => void;
}

type HomeSearchScope = 'all' | 'title' | 'author' | 'isbn';

export const HomePage: React.FC<HomePageProps> = ({
  onNavigate,
}) => {
  const [searchScope, setSearchScope] = useState<HomeSearchScope>('all');
  const [heroQuery, setHeroQuery] = useState('');
  const [heroImgError, setHeroImgError] = useState(false);

  const pinnedNotices = MOCK_NOTICES.filter((n) => n.isPinned).slice(0, 3);
  const latestNotices = MOCK_NOTICES.filter((n) => !n.isPinned).slice(0, 2);
  const homeNotices = [...pinnedNotices, ...latestNotices].slice(0, 5);

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = heroQuery.trim();
    if (!trimmed) {
      onNavigate({ name: 'explore', tab: searchScope === 'isbn' ? 'isbn' : 'all' });
      return;
    }
    onNavigate({
      name: 'search',
      query: trimmed,
      scope: searchScope,
    });
  };

  const quickMenuItems: {
    label: string;
    icon: React.ReactNode;
    route: AppRoute;
  }[] = [
    {
      label: '대출·반납 조회',
      icon: <BookOpenCheck className="h-7 w-7 stroke-[1.6]" aria-hidden="true" />,
      route: { name: 'my-library', tab: 'loans' },
    },
    {
      label: '독서 기록',
      icon: <BookMarked className="h-7 w-7 stroke-[1.6]" aria-hidden="true" />,
      route: { name: 'reading-logs' },
    },
    {
      label: '나의 서재',
      icon: <Library className="h-7 w-7 stroke-[1.6]" aria-hidden="true" />,
      route: { name: 'my-library', tab: 'libraries' },
    },
    {
      label: '추천도서',
      icon: <Compass className="h-7 w-7 stroke-[1.6]" aria-hidden="true" />,
      route: { name: 'curation', tab: 'librarian' },
    },
    {
      label: '독서 커뮤니티',
      icon: <Users className="h-7 w-7 stroke-[1.6]" aria-hidden="true" />,
      route: { name: 'communities', tab: 'feed' },
    },
    {
      label: '연말 독서 결산',
      icon: <Award className="h-7 w-7 stroke-[1.6]" aria-hidden="true" />,
      route: { name: 'wrapped' },
    },
  ];

  const getSearchPlaceholder = () => {
    if (searchScope === 'title') return '찾으시는 도서명을 입력하세요';
    if (searchScope === 'author') return '작가 또는 저자 이름을 입력하세요';
    if (searchScope === 'isbn') return '13자리 ISBN 번호를 입력하세요 (하이픈 제외 가능)';
    return '도서명, 작가명, ISBN으로 소장도서를 검색하세요';
  };

  return (
    <div className="bg-white dark:bg-[#141414]">
      {/* Section 2: Full-Width Integrated Search Hero Visual */}
      <section
        aria-label="도서 통합검색 메인 비주얼"
        className="relative flex min-h-[410px] lg:h-[430px] w-full items-center justify-center overflow-hidden bg-[#183B60]"
      >
        {!heroImgError ? (
          <img
            src={HERO_IMAGE_URL}
            alt="자연광이 들어오는 현대적인 중앙도서관 내부 독서 공간"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgError(true)}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#183B60] via-[#1C4773] to-[#0F2944]"
          />
        )}

        {/* Measured dark overlay for accessible contrast */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#0E2238]/68 via-[#0E2238]/58 to-[#0E2238]/76 dark:from-black/75 dark:via-black/68 dark:to-black/82"
        />

        <div className="relative z-10 mx-auto w-full max-w-[960px] px-4 sm:px-6 py-10 text-center">
          <h1 className="mx-auto max-w-3xl text-[30px] sm:text-[38px] lg:text-[42px] font-extrabold tracking-tight text-white leading-tight [text-wrap:balance]">
            일상 속에서 만나는 새로운 이야기
          </h1>
          <p className="mt-3 text-base sm:text-lg font-normal text-white/90">
            모두의 지식과 문화가 함께하는 중앙도서관
          </p>

          <form
            onSubmit={handleHeroSearchSubmit}
            className="mx-auto mt-8 flex h-14 sm:h-16 w-full max-w-[880px] items-stretch overflow-hidden rounded-md border border-[#DDE4EC] bg-white shadow-lg dark:border-white/20 dark:bg-[#1C1C1C]"
          >
            <label htmlFor="home-search-scope" className="sr-only">
              검색 범위 선택
            </label>
            <select
              id="home-search-scope"
              value={searchScope}
              onChange={(e) => setSearchScope(e.target.value as HomeSearchScope)}
              className="shrink-0 border-r border-[#DDE4EC] bg-[#F5F7FA] px-3 sm:px-4 text-xs sm:text-sm font-semibold text-[#183B60] focus:outline-none dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
            >
              <option value="all">통합검색</option>
              <option value="title">도서명</option>
              <option value="author">작가명</option>
              <option value="isbn">ISBN</option>
            </select>

            <label htmlFor="home-search-input" className="sr-only">
              검색어 입력
            </label>
            <input
              id="home-search-input"
              type="text"
              value={heroQuery}
              onChange={(e) => setHeroQuery(e.target.value)}
              placeholder={getSearchPlaceholder()}
              className="min-w-0 flex-1 bg-transparent px-4 text-sm sm:text-base text-[#334155] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
            />

            <button
              type="submit"
              className="inline-flex shrink-0 items-center justify-center gap-2 bg-[#006EB5] px-5 sm:px-8 text-sm sm:text-base font-bold text-white transition-colors hover:bg-[#183B60] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white whitespace-nowrap"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
              <span>검색</span>
            </button>
          </form>

          <div className="mx-auto mt-3.5 flex max-w-[880px] items-center justify-end">
            <button
              type="button"
              onClick={() =>
                onNavigate({ name: 'explore', tab: 'all', openDetailed: true })
              }
              className="text-xs sm:text-sm font-semibold text-white/95 underline underline-offset-4 transition-colors hover:text-white"
            >
              상세검색 바로가기
            </button>
          </div>
        </div>
      </section>

      {/* Section 3: Navy Horizontal Quick Menu Strip (6 Services) */}
      <section
        aria-label="주요 서비스 바로가기"
        className="w-full bg-[#183B60] text-white dark:bg-[#0F1B2B]"
      >
        <div className="mx-auto max-w-[1360px]">
          <div className="grid grid-cols-3 lg:grid-cols-6 divide-y lg:divide-y-0 sm:divide-x divide-white/15">
            {quickMenuItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onNavigate(item.route)}
                className="flex min-h-[110px] sm:min-h-[120px] flex-col items-center justify-center gap-3 px-3 py-4 text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white"
              >
                {item.icon}
                <span className="text-[13px] sm:text-sm font-medium tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Section 4: Clean Library Notices List */}
      <section
        aria-label="도서관 공지사항"
        className="mx-auto max-w-[1360px] px-4 sm:px-6 py-12 sm:py-16"
      >
        <div className="flex items-end justify-between gap-4 border-b-2 border-[#183B60] pb-4 dark:border-[#7CC4FA]">
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
              공지사항
            </h2>
            <span className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
              시연용 도서관 안내 데이터
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate({ name: 'notices', tab: 'notices' })}
            className="text-sm font-semibold text-[#006EB5] transition-colors hover:text-[#183B60] hover:underline dark:text-[#7CC4FA] dark:hover:text-[#F5F5F5] whitespace-nowrap shrink-0"
          >
            전체보기 →
          </button>
        </div>

        <ul className="divide-y divide-[#DDE4EC] border-b border-[#DDE4EC] dark:divide-white/10 dark:border-white/10">
          {homeNotices.map((notice) => (
            <li key={notice.noticeId}>
              <button
                type="button"
                onClick={() =>
                  onNavigate({
                    name: 'notices',
                    tab: 'notices',
                    noticeId: notice.noticeId,
                  })
                }
                className="flex min-h-[52px] w-full flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-6 px-2 py-3 text-left transition-colors hover:bg-[#F5F7FA] dark:hover:bg-[#1C1C1C]"
              >
                <div className="flex min-w-0 items-center gap-4 sm:gap-6">
                  <span className="w-28 shrink-0 text-xs sm:text-[13px] font-semibold text-[#006EB5] dark:text-[#7CC4FA]">
                    {notice.category}
                  </span>
                  <span className="truncate text-[14px] sm:text-[15px] font-medium text-[#334155] dark:text-[#E5E5E5]">
                    {notice.title}
                  </span>
                </div>
                <span className="font-mono-num shrink-0 text-xs sm:text-[13px] text-[#64748B] dark:text-[#A7A7A7]">
                  {notice.publishedAt}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
