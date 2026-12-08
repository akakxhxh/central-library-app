import { AppRoute } from '../types/library';

export interface NavSubItem {
  label: string;
  description?: string;
  route: AppRoute;
}

export interface NavCategoryGroup {
  id: string;
  code: string;
  label: string;
  description: string;
  defaultRoute: AppRoute;
  accent?: boolean;
  columns: {
    heading: string;
    items: NavSubItem[];
  }[];
}

export const LIBRARY_MEGA_MENU: NavCategoryGroup[] = [
  {
    id: 'about',
    code: '01',
    label: '도서관 소개',
    description: '시민과 함께 지식과 문화를 나누는 중앙도서관의 비전과 공간 안내입니다.',
    defaultRoute: { name: 'about', section: 'intro' },
    columns: [
      {
        heading: '도서관 안내',
        items: [
          { label: '중앙도서관 소개', route: { name: 'about', section: 'intro' } },
          { label: '관장 인사말', route: { name: 'about', section: 'greeting' } },
          { label: '도서관 비전 및 운영 목표', route: { name: 'about', section: 'vision' } },
          { label: '도서관 연혁', route: { name: 'about', section: 'history' } },
        ],
      },
      {
        heading: '조직 · 공간 · 이용시간',
        items: [
          { label: '조직 및 업무 안내', route: { name: 'about', section: 'organization' } },
          { label: '시설 및 층별 안내 (B1~4F)', route: { name: 'about', section: 'facilities' } },
          { label: '운영시간 및 휴관일', route: { name: 'about', section: 'hours' } },
          { label: '오시는 길', route: { name: 'about', section: 'directions' } },
        ],
      },
    ],
  },
  {
    id: 'explore',
    code: '02',
    label: '자료검색',
    description: '도서명, 작가명, ISBN과 KDC 주제분류를 통해 소장자료를 탐색하세요.',
    defaultRoute: { name: 'explore', tab: 'all' },
    columns: [
      {
        heading: '소장자료 탐색',
        items: [
          { label: '소장자료 통합검색', route: { name: 'explore', tab: 'all' } },
          { label: '신착도서', route: { name: 'explore', tab: 'new' } },
          { label: '인기대출도서', route: { name: 'explore', tab: 'popular' } },
          { label: '주제별 도서 탐색 (KDC)', route: { name: 'explore', tab: 'kdc' } },
        ],
      },
      {
        heading: '작가 · 디지털 자료',
        items: [
          { label: '작가별 도서 탐색', route: { name: 'explore', tab: 'authors' } },
          { label: 'ISBN 검색', route: { name: 'explore', tab: 'isbn' } },
          { label: '전자책 및 오디오북 안내', route: { name: 'explore', tab: 'ebooks' } },
          { label: '학술자료 및 디지털 자료', route: { name: 'explore', tab: 'academic' } },
        ],
      },
    ],
  },
  {
    id: 'curation',
    code: '03',
    label: '추천도서',
    description: '사서 추천도서부터 테마별 북큐레이션, 개인 맞춤형 추천까지 만나보세요.',
    defaultRoute: { name: 'curation', tab: 'librarian' },
    columns: [
      {
        heading: '사서 · 테마 큐레이션',
        items: [
          { label: '사서 추천도서', route: { name: 'curation', tab: 'librarian' } },
          { label: '이달의 추천도서', route: { name: 'curation', tab: 'monthly' } },
          { label: '연령별 추천도서', route: { name: 'curation', tab: 'age' } },
          { label: '분야별 추천도서', route: { name: 'curation', tab: 'kdc' } },
          { label: '테마별 북큐레이션 (12선)', route: { name: 'curation', tab: 'themes' } },
        ],
      },
      {
        heading: '작가 · 맞춤형 추천',
        items: [
          { label: '인기 작가', route: { name: 'curation', tab: 'authors' } },
          { label: '개인 맞춤형 도서 추천', route: { name: 'curation', tab: 'personalized' } },
          { label: '선호 작가의 작품', route: { name: 'curation', tab: 'favorite-authors' } },
          { label: '공개 라이브러리 둘러보기', route: { name: 'libraries' } },
        ],
      },
    ],
  },
  {
    id: 'services',
    code: '04',
    label: '도서관 서비스',
    description: '회원가입, 대출·반납, 희망도서 신청, 전자도서관 등 주요 이용 절차를 안내합니다.',
    defaultRoute: { name: 'services', section: 'loans' },
    columns: [
      {
        heading: '회원 · 대출 · 자료 신청',
        items: [
          { label: '회원가입 안내', route: { name: 'services', section: 'membership' } },
          { label: '대출 및 반납 안내', route: { name: 'services', section: 'loans' } },
          { label: '도서 예약 및 대출 연장 안내', route: { name: 'services', section: 'reservation' } },
          { label: '희망도서 신청', route: { name: 'services', section: 'hope' } },
          { label: '상호대차 서비스', route: { name: 'services', section: 'interlibrary' } },
        ],
      },
      {
        heading: '디지털 · 편의 · 시설 서비스',
        items: [
          { label: '전자도서관', route: { name: 'services', section: 'elibrary' } },
          { label: '스마트도서관', route: { name: 'services', section: 'smart' } },
          { label: '자료 기증 안내', route: { name: 'services', section: 'donation' } },
          { label: '노트북 및 태블릿 대여 안내', route: { name: 'services', section: 'devices' } },
          { label: '복사, 인쇄 및 스캔 안내', route: { name: 'services', section: 'print' } },
          { label: '분실물 안내', route: { name: 'services', section: 'lost' } },
        ],
      },
    ],
  },
  {
    id: 'programs',
    code: '05',
    label: '독서문화 프로그램',
    description: '작가와의 만남, 세대별 독서교실, 북토크, 전시 및 도서관 일정을 확인하세요.',
    defaultRoute: { name: 'programs', category: 'all', view: 'list' },
    columns: [
      {
        heading: '프로그램 찾기',
        items: [
          { label: '전체 프로그램 (20강좌)', route: { name: 'programs', category: 'all', view: 'list' } },
          { label: '독서문화 프로그램', route: { name: 'programs', category: '독서문화', view: 'list' } },
          { label: '작가와의 만남', route: { name: 'programs', category: '작가와의 만남', view: 'list' } },
          { label: '북토크 및 강연', route: { name: 'programs', category: '북토크·강연', view: 'list' } },
          { label: '전시 및 문화행사', route: { name: 'programs', category: '전시·문화행사', view: 'list' } },
        ],
      },
      {
        heading: '대상별 · 신청 · 일정',
        items: [
          { label: '어린이 독서 프로그램', route: { name: 'programs', category: '어린이', view: 'list' } },
          { label: '청소년 독서 프로그램', route: { name: 'programs', category: '청소년', view: 'list' } },
          { label: '성인 독서 프로그램', route: { name: 'programs', category: '성인', view: 'list' } },
          { label: '독서동아리', route: { name: 'programs', category: '독서동아리', view: 'list' } },
          { label: '프로그램 신청', route: { name: 'programs', category: 'all', view: 'list' } },
          { label: '도서관 행사 일정 (달력)', route: { name: 'programs', view: 'calendar' } },
        ],
      },
    ],
  },
  {
    id: 'communities',
    code: '06',
    label: '커뮤니티',
    description: '작가별·분야별 독서 커뮤니티에서 서평과 추천 책 이야기를 나누세요.',
    defaultRoute: { name: 'communities', tab: 'feed' },
    columns: [
      {
        heading: '커뮤니티 피드 · 모임',
        items: [
          { label: '전체 커뮤니티 피드', route: { name: 'communities', tab: 'feed' } },
          { label: '작가별 커뮤니티', route: { name: 'communities', tab: 'directory' } },
          { label: 'KDC 분야별 커뮤니티', route: { name: 'communities', tab: 'directory' } },
          { label: '인기 게시글', route: { name: 'communities', tab: 'popular' } },
          { label: '내가 가입한 커뮤니티', route: { name: 'communities', tab: 'joined' } },
        ],
      },
      {
        heading: '주제별 이야기',
        items: [
          { label: '자유게시판', route: { name: 'communities', tab: 'feed', boardFilter: '자유이야기' } },
          { label: '독후감 및 서평', route: { name: 'communities', tab: 'feed', boardFilter: '독후감·서평' } },
          { label: '책 추천 나눔', route: { name: 'communities', tab: 'feed', boardFilter: '책추천나눔' } },
          { label: '독서토론', route: { name: 'communities', tab: 'feed', boardFilter: '독서토론' } },
          { label: '독서모임 · 프로그램 후기', route: { name: 'communities', tab: 'feed', boardFilter: '프로그램후기' } },
          { label: '질문과 답변', route: { name: 'communities', tab: 'feed', boardFilter: '질문답변' } },
        ],
      },
    ],
  },
  {
    id: 'notices',
    code: '07',
    label: '안내 및 소식',
    description: '도서관 공지사항, 휴관 일정, 자주 묻는 질문과 1:1 문의를 제공합니다.',
    defaultRoute: { name: 'notices', tab: 'notices' },
    columns: [
      {
        heading: '공지 · 운영 일정',
        items: [
          { label: '공지사항 (25건)', route: { name: 'notices', tab: 'notices' } },
          { label: '도서관 소식', route: { name: 'notices', tab: 'news' } },
          { label: '행사 및 프로그램 안내', route: { name: 'notices', tab: 'events' } },
          { label: '휴관일 안내', route: { name: 'notices', tab: 'closed' } },
          { label: '도서관 운영 일정', route: { name: 'programs', view: 'calendar' } },
        ],
      },
      {
        heading: '소통 · 문의 · 사이트맵',
        items: [
          { label: '자주 묻는 질문 (FAQ 22선)', route: { name: 'notices', tab: 'faq' } },
          { label: '1:1 문의', route: { name: 'notices', tab: 'inquiry' } },
          { label: '도서관에 바란다', route: { name: 'notices', tab: 'wish' } },
          { label: '전체 사이트맵', route: { name: 'sitemap' } },
        ],
      },
    ],
  },
  {
    id: 'my-library',
    code: '08',
    label: '나의 도서관',
    description: '대출·예약·희망도서 현황부터 개인 라이브러리와 독서 기록을 관리하세요.',
    defaultRoute: { name: 'my-library', tab: 'overview' },
    columns: [
      {
        heading: '도서 이용 현황',
        items: [
          { label: '회원 기본정보', route: { name: 'my-library', tab: 'overview' } },
          { label: '대출 및 반납 기록', route: { name: 'my-library', tab: 'loans' } },
          { label: '예약 및 연장 현황', route: { name: 'my-library', tab: 'reservations' } },
          { label: '희망도서 신청 현황', route: { name: 'my-library', tab: 'hope' } },
          { label: '관심 도서 · 선호 작가', route: { name: 'my-library', tab: 'wishlist' } },
        ],
      },
      {
        heading: '서재 · 기록 · 활동',
        items: [
          { label: '내 라이브러리 · 저장한 라이브러리', route: { name: 'my-library', tab: 'libraries' } },
          { label: '직접 등록 독서 기록', route: { name: 'my-library', tab: 'logs' } },
          { label: '가입 커뮤니티 · 글 · 댓글 · 좋아요', route: { name: 'my-library', tab: 'activity' } },
          { label: '프로그램 참여 현황', route: { name: 'my-library', tab: 'programs' } },
          { label: '개인정보 및 설정', route: { name: 'my-library', tab: 'settings' } },
        ],
      },
    ],
  },
  {
    id: 'wrapped',
    code: '09',
    label: '연말 독서 결산',
    description: '2026년 1월~11월 독서 여정을 인터랙티브 스토리 카드로 돌아보는 Library Wrapped입니다.',
    defaultRoute: { name: 'wrapped' },
    accent: true,
    columns: [
      {
        heading: 'Library Wrapped 2026',
        items: [
          { label: '올해의 독서 활동 & 결산 카드', route: { name: 'wrapped' } },
          { label: '나의 독서 취향 · 독서 나이', route: { name: 'wrapped' } },
          { label: '올해의 작가 · 도서 분야', route: { name: 'wrapped' } },
          { label: '월별 독서 활동 · 활동 비교', route: { name: 'wrapped' } },
        ],
      },
    ],
  },
];

export function getBreadcrumbsForRoute(route: AppRoute): { label: string; route?: AppRoute }[] {
  const home = { label: '홈', route: { name: 'home' } as AppRoute };

  switch (route.name) {
    case 'home':
      return [{ label: '홈' }];
    case 'about': {
      const map: Record<string, string> = {
        intro: '중앙도서관 소개',
        greeting: '관장 인사말',
        vision: '비전 및 운영 목표',
        history: '도서관 연혁',
        organization: '조직 및 업무 안내',
        facilities: '시설 및 층별 안내',
        hours: '운영시간 및 휴관일',
        directions: '오시는 길',
      };
      return [
        home,
        { label: '도서관 소개', route: { name: 'about', section: 'intro' } },
        { label: map[route.section ?? 'intro'] },
      ];
    }
    case 'explore':
      return [
        home,
        { label: '자료검색', route: { name: 'explore', tab: 'all' } },
        { label: route.kdc ? `KDC ${route.kdc} 주제 탐색` : '소장자료 탐색' },
      ];
    case 'search':
      return [home, { label: '자료검색', route: { name: 'explore' } }, { label: `통합검색: ${route.query || '전체'}` }];
    case 'curation':
      return [home, { label: '추천도서 및 큐레이션' }];
    case 'services':
      return [home, { label: '도서관 서비스' }];
    case 'programs':
      return [
        home,
        { label: '독서문화 프로그램', route: { name: 'programs', view: 'list' } },
        { label: route.view === 'calendar' ? '도서관 일정 달력' : '프로그램 안내' },
      ];
    case 'communities':
      return [home, { label: '커뮤니티' }];
    case 'notices':
      return [home, { label: '안내 및 소식' }];
    case 'my-library':
      return [home, { label: '나의 도서관' }];
    case 'reading-logs':
      return [home, { label: '나의 도서관', route: { name: 'my-library' } }, { label: '독서 기록' }];
    case 'book':
      return [home, { label: '자료검색', route: { name: 'explore' } }, { label: '도서 상세정보' }];
    case 'author':
      return [home, { label: '작가 탐색', route: { name: 'explore', tab: 'authors' } }, { label: '작가 상세정보' }];
    case 'libraries':
      return [home, { label: '라이브러리' }];
    case 'library':
      return [home, { label: '라이브러리', route: { name: 'libraries' } }, { label: '서재 상세' }];
    case 'wrapped':
      return [home, { label: '연말 독서 결산 (Library Wrapped)' }];
    case 'sitemap':
      return [home, { label: '안내 및 소식', route: { name: 'notices' } }, { label: '사이트맵' }];
    case 'legal':
      return [home, { label: '홈페이지 이용안내' }];
    case 'admin':
      return [home, { label: '사서 · 관리자 전용 대시보드' }];
  }
}
