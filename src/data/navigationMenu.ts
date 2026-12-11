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
    id: 'explore',
    code: '01',
    label: '자료검색',
    description: '도서명, 작가명, ISBN과 KDC 주제분류를 통해 중앙도서관 소장자료를 검색하세요.',
    defaultRoute: { name: 'explore', tab: 'all' },
    columns: [
      {
        heading: '소장자료 검색',
        items: [
          { label: '통합검색', route: { name: 'explore', tab: 'all' } },
          { label: '상세검색', route: { name: 'explore', tab: 'all', openDetailed: true } },
          { label: '신착도서', route: { name: 'explore', tab: 'new' } },
          { label: '인기도서', route: { name: 'explore', tab: 'popular' } },
        ],
      },
      {
        heading: '주제 · 작가 · 디지털 자료',
        items: [
          { label: '주제별 탐색 (KDC)', route: { name: 'explore', tab: 'kdc' } },
          { label: '작가별 도서 탐색', route: { name: 'explore', tab: 'authors' } },
          { label: 'ISBN 검색', route: { name: 'explore', tab: 'isbn' } },
          { label: '전자책·오디오북 안내', route: { name: 'explore', tab: 'ebooks' } },
          { label: '학술·디지털 자료 안내', route: { name: 'explore', tab: 'academic' } },
        ],
      },
    ],
  },
  {
    id: 'services',
    code: '02',
    label: '도서관서비스',
    description: '대출·반납, 도서 예약·연장, 희망도서 신청 및 전자도서관 이용 방법을 안내합니다.',
    defaultRoute: { name: 'services', section: 'loans' },
    columns: [
      {
        heading: '대출 · 신청 안내',
        items: [
          { label: '대출·반납 안내', route: { name: 'services', section: 'loans' } },
          { label: '예약·연장 안내', route: { name: 'services', section: 'reservation' } },
          { label: '희망도서 신청', route: { name: 'services', section: 'hope' } },
          { label: '회원가입 안내', route: { name: 'services', section: 'membership' } },
          { label: '상호대차 서비스', route: { name: 'services', section: 'interlibrary' } },
        ],
      },
      {
        heading: '디지털 · 편의 서비스',
        items: [
          { label: '전자도서관', route: { name: 'services', section: 'elibrary' } },
          { label: '스마트도서관', route: { name: 'services', section: 'smart' } },
          { label: '자료 기증 안내', route: { name: 'services', section: 'donation' } },
          { label: '노트북·태블릿 대여', route: { name: 'services', section: 'devices' } },
          { label: '복사·인쇄·스캔 및 분실물', route: { name: 'services', section: 'print' } },
        ],
      },
    ],
  },
  {
    id: 'culture',
    code: '03',
    label: '독서문화',
    description: '사서 추천도서와 맞춤형 추천, 다양한 독서문화 프로그램을 만나보세요.',
    defaultRoute: { name: 'curation', tab: 'librarian' },
    columns: [
      {
        heading: '추천도서 · 큐레이션',
        items: [
          { label: '추천도서', route: { name: 'curation', tab: 'librarian' } },
          { label: '맞춤형 추천', route: { name: 'curation', tab: 'personalized' } },
          { label: '이달의 추천도서', route: { name: 'curation', tab: 'monthly' } },
          { label: '연령별·분야별 추천도서', route: { name: 'curation', tab: 'kdc' } },
          { label: '테마별 북큐레이션', route: { name: 'curation', tab: 'themes' } },
          { label: '인기 작가 · 선호 작가 작품', route: { name: 'curation', tab: 'favorite-authors' } },
        ],
      },
      {
        heading: '프로그램 · 문화행사',
        items: [
          { label: '독서문화 프로그램', route: { name: 'programs', category: 'all', view: 'list' } },
          { label: '작가와의 만남 · 북토크', route: { name: 'programs', category: '작가와의 만남', view: 'list' } },
          { label: '도서관 행사 일정 (달력)', route: { name: 'programs', view: 'calendar' } },
        ],
      },
    ],
  },
  {
    id: 'communities',
    code: '04',
    label: '커뮤니티',
    description: '같은 작가와 분야를 읽는 시민들과 독서 모임, 서평, 공개 서재를 나누세요.',
    defaultRoute: { name: 'communities', tab: 'feed' },
    columns: [
      {
        heading: '독서 커뮤니티',
        items: [
          { label: '전체 커뮤니티', route: { name: 'communities', tab: 'feed' } },
          { label: '작가별 모임', route: { name: 'communities', tab: 'directory', dirFilter: 'author' } },
          { label: '분야별 모임', route: { name: 'communities', tab: 'directory', dirFilter: 'kdc' } },
          { label: '인기 · 최신 게시글', route: { name: 'communities', tab: 'popular' } },
          { label: '맞춤형 추천 모임', route: { name: 'communities', tab: 'recommended' } },
        ],
      },
      {
        heading: '서재 공유',
        items: [
          { label: '공개 라이브러리', route: { name: 'libraries' } },
          { label: '내가 가입한 커뮤니티', route: { name: 'communities', tab: 'joined' } },
        ],
      },
    ],
  },
  {
    id: 'my-library',
    code: '05',
    label: '나의 도서관',
    description: '회원정보, 대출·반납, 독서 기록, 개인 서재 및 연말 독서 결산을 한곳에서 확인하세요.',
    defaultRoute: { name: 'my-library', tab: 'overview' },
    columns: [
      {
        heading: '이용 현황 · 독서 기록',
        items: [
          { label: '회원정보', route: { name: 'my-library', tab: 'overview' } },
          { label: '대출·반납 기록', route: { name: 'my-library', tab: 'loans' } },
          { label: '독서 기록', route: { name: 'reading-logs' } },
          { label: '맞춤형 추천 · 선호 작가', route: { name: 'my-library', tab: 'recommendations' } },
          { label: '예약·희망도서·관심도서', route: { name: 'my-library', tab: 'reservations' } },
        ],
      },
      {
        heading: '서재 · 활동 · 독서 결산',
        items: [
          { label: '내 라이브러리 · 저장한 라이브러리', route: { name: 'my-library', tab: 'libraries' } },
          { label: '가입 커뮤니티', route: { name: 'my-library', tab: 'communities' } },
          { label: '작성한 글 · 댓글 · 좋아요', route: { name: 'my-library', tab: 'posts' } },
          { label: '개인정보 설정', route: { name: 'my-library', tab: 'settings' } },
          { label: '연말 독서 결산', route: { name: 'wrapped' } },
        ],
      },
    ],
  },
  {
    id: 'about',
    code: '06',
    label: '도서관안내',
    description: '중앙도서관의 소개, 이용시간, 층별 시설, 공지사항 및 자주 묻는 질문을 확인하세요.',
    defaultRoute: { name: 'about', section: 'intro' },
    columns: [
      {
        heading: '도서관 소개 · 이용 안내',
        items: [
          { label: '도서관 소개', route: { name: 'about', section: 'intro' } },
          { label: '이용시간', route: { name: 'about', section: 'hours' } },
          { label: '시설 안내', route: { name: 'about', section: 'facilities' } },
          { label: '관장 인사말 · 연혁 · 조직', route: { name: 'about', section: 'greeting' } },
          { label: '오시는 길', route: { name: 'about', section: 'directions' } },
        ],
      },
      {
        heading: '공지 · 문의',
        items: [
          { label: '공지사항', route: { name: 'notices', tab: 'notices' } },
          { label: '자주 묻는 질문', route: { name: 'notices', tab: 'faq' } },
          { label: '휴관일 · 도서관 소식', route: { name: 'notices', tab: 'closed' } },
          { label: '1:1 문의 · 도서관에 바란다', route: { name: 'notices', tab: 'inquiry' } },
          { label: '사이트맵', route: { name: 'sitemap' } },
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
        facilities: '시설 안내',
        hours: '이용시간 및 휴관일',
        directions: '오시는 길',
      };
      return [
        home,
        { label: '도서관안내', route: { name: 'about', section: 'intro' } },
        { label: map[route.section ?? 'intro'] },
      ];
    }
    case 'explore':
      return [
        home,
        { label: '자료검색', route: { name: 'explore', tab: 'all' } },
        { label: route.kdc ? `KDC ${route.kdc} 주제 탐색` : route.openDetailed ? '상세검색' : '소장자료 탐색' },
      ];
    case 'search':
      return [home, { label: '자료검색', route: { name: 'explore' } }, { label: `통합검색: ${route.query || '전체'}` }];
    case 'curation':
      return [home, { label: '독서문화', route: { name: 'curation', tab: 'librarian' } }, { label: '추천도서' }];
    case 'services':
      return [home, { label: '도서관서비스' }];
    case 'programs':
      return [
        home,
        { label: '독서문화', route: { name: 'curation', tab: 'librarian' } },
        { label: route.view === 'calendar' ? '도서관 일정 달력' : '독서문화 프로그램' },
      ];
    case 'communities':
      return [home, { label: '커뮤니티' }];
    case 'notices':
      return [home, { label: '도서관안내', route: { name: 'about', section: 'intro' } }, { label: route.tab === 'faq' ? '자주 묻는 질문' : '공지사항' }];
    case 'my-library':
      return [home, { label: '나의 도서관' }];
    case 'reading-logs':
      return [home, { label: '나의 도서관', route: { name: 'my-library' } }, { label: '독서 기록' }];
    case 'book':
      return [home, { label: '자료검색', route: { name: 'explore' } }, { label: '도서 상세정보' }];
    case 'author':
      return [home, { label: '작가 탐색', route: { name: 'explore', tab: 'authors' } }, { label: '작가 상세정보' }];
    case 'libraries':
      return [home, { label: '커뮤니티', route: { name: 'communities', tab: 'feed' } }, { label: '공개 라이브러리' }];
    case 'library':
      return [home, { label: '공개 라이브러리', route: { name: 'libraries' } }, { label: '서재 상세' }];
    case 'wrapped':
      return [home, { label: '나의 도서관', route: { name: 'my-library', tab: 'overview' } }, { label: '연말 독서 결산' }];
    case 'sitemap':
      return [home, { label: '도서관안내', route: { name: 'about', section: 'intro' } }, { label: '사이트맵' }];
    case 'legal':
      return [home, { label: '홈페이지 이용안내' }];
    case 'admin':
      return [home, { label: '사서 · 관리자 전용 대시보드' }];
  }
}
