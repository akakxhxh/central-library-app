import {
  AgeGroup,
  Author,
  Book,
  BookReservation,
  HopeBookRequest,
  KdcCode,
  LibraryCollection,
  LibraryWrappedSummary,
  LoanRecord,
  MemberProfile,
  ReadingLog,
} from '../types/library';
import { KDC_COLOR_MAP } from './mockBooks';

export const DEMO_USERS: MemberProfile[] = [
  {
    memberId: 1,
    loginId: 'seoyeon2026',
    nickname: '김서연',
    email: 'seoyeon.reader@central-library.demo',
    ageGroup: '20대',
    favoriteAuthorIds: [1, 2, 6],
    wishlistBookIds: [106, 118, 120],
    joinedCommunityIds: ['1', '2', '3', '7'],
    savedLibraryIds: ['3', '4'],
    appliedProgramIds: [1, 19],
    joinedAt: '2025-09-12',
  },
  {
    memberId: 2,
    loginId: 'minjun_new',
    nickname: '박민준 (신규 회원)',
    email: 'minjun.new@central-library.demo',
    ageGroup: '30대',
    favoriteAuthorIds: [4],
    wishlistBookIds: [107],
    joinedCommunityIds: ['6'],
    savedLibraryIds: [],
    appliedProgramIds: [],
    joinedAt: '2026-11-29',
  },
];

export const MOCK_LIBRARIES: LibraryCollection[] = [
  {
    libraryId: '1',
    ownerMemberId: 1,
    ownerNickname: '김서연',
    title: '겨울밤 조용히 꺼내 읽는 한국 소설',
    description: '차분한 문장으로 마음의 결을 정돈해 주는 한국 현대소설 개인 서재.',
    isPublic: true,
    bookIds: [101, 102, 110, 111],
    saveCount: 28,
    createdAt: '2026-02-14',
    updatedAt: '2026-10-20',
  },
  {
    libraryId: '2',
    ownerMemberId: 1,
    ownerNickname: '김서연',
    title: '우주와 인간 사이, 다정한 SF & 과학',
    description: '사변적 상상력과 과학적 통찰이 만나는 지점의 책들을 모았습니다.',
    isPublic: false,
    bookIds: [104, 105, 112],
    saveCount: 0,
    createdAt: '2026-05-03',
    updatedAt: '2026-11-11',
  },
  {
    libraryId: '3',
    ownerMemberId: 12,
    ownerNickname: '아카이브지기',
    title: '시연용 인기 대출 차트 Top 10',
    description: '시연용 도서관 이용 데이터를 기준으로 집계한 이달의 인기 대출 서재.',
    isPublic: true,
    bookIds: [101, 104, 106, 112, 102, 103],
    saveCount: 46,
    createdAt: '2026-01-10',
    updatedAt: '2026-11-28',
    curatorTag: '주간 대출 차트',
    accentColor: '#5B2A86',
  },
  {
    libraryId: '4',
    ownerMemberId: 15,
    ownerNickname: '사유의정원',
    title: 'AI 시대, 인문학과 역사를 다시 읽다',
    description: '기술의 가속 속에서 인간과 사회의 본질을 질문하는 인문·사회 필독서.',
    isPublic: true,
    bookIds: [106, 107, 114, 117],
    saveCount: 34,
    createdAt: '2026-03-19',
    updatedAt: '2026-11-05',
    curatorTag: '독자 추천 서재',
    accentColor: '#B86A1E',
  },
  {
    libraryId: '5',
    ownerMemberId: 22,
    ownerNickname: '밤산책독자',
    title: '하루 만에 완독하는 몰입 스릴러 & 판타지',
    description: '페이지를 넘기는 손이 멈추지 않는 서스펜스와 상상력의 목록.',
    isPublic: true,
    bookIds: [108, 109, 115, 116],
    saveCount: 22,
    createdAt: '2026-06-08',
    updatedAt: '2026-10-30',
    curatorTag: '몰입 서재',
    accentColor: '#1E5B63',
  },
  {
    libraryId: '6',
    ownerMemberId: 31,
    ownerNickname: '문장수집가',
    title: '예술과 언어의 온도를 높이는 산책',
    description: '아름다운 문장과 공간 미학을 만나는 에세이 컬렉션.',
    isPublic: true,
    bookIds: [118, 120],
    saveCount: 19,
    createdAt: '2026-07-12',
    updatedAt: '2026-11-18',
    curatorTag: '감각의 기록',
    accentColor: '#9E2A45',
  },
];

export const MOCK_LOANS: LoanRecord[] = [
  { loanId: 1001, memberId: 1, bookId: 101, loanDate: '2026-01-12', dueDate: '2026-01-26', returnDate: '2026-01-23', status: '반납 완료', extendedCount: 0 },
  { loanId: 1002, memberId: 1, bookId: 104, loanDate: '2026-02-04', dueDate: '2026-02-18', returnDate: '2026-02-15', status: '반납 완료', extendedCount: 0 },
  { loanId: 1003, memberId: 1, bookId: 112, loanDate: '2026-03-08', dueDate: '2026-03-22', returnDate: '2026-03-20', status: '반납 완료', extendedCount: 0 },
  { loanId: 1004, memberId: 1, bookId: 110, loanDate: '2026-04-14', dueDate: '2026-04-28', returnDate: '2026-04-26', status: '반납 완료', extendedCount: 0 },
  { loanId: 1005, memberId: 1, bookId: 106, loanDate: '2026-05-19', dueDate: '2026-06-02', returnDate: '2026-06-01', status: '반납 완료', extendedCount: 0 },
  { loanId: 1006, memberId: 1, bookId: 102, loanDate: '2026-06-22', dueDate: '2026-07-06', returnDate: '2026-07-04', status: '반납 완료', extendedCount: 0 },
  { loanId: 1007, memberId: 1, bookId: 105, loanDate: '2026-07-17', dueDate: '2026-07-31', returnDate: '2026-07-29', status: '반납 완료', extendedCount: 0 },
  { loanId: 1008, memberId: 1, bookId: 114, loanDate: '2026-08-05', dueDate: '2026-08-19', returnDate: '2026-08-18', status: '반납 완료', extendedCount: 0 },
  { loanId: 1009, memberId: 1, bookId: 116, loanDate: '2026-09-09', dueDate: '2026-09-23', returnDate: '2026-09-21', status: '반납 완료', extendedCount: 0 },
  { loanId: 1010, memberId: 1, bookId: 103, loanDate: '2026-10-03', dueDate: '2026-10-17', returnDate: '2026-10-14', status: '반납 완료', extendedCount: 0 },
  { loanId: 1011, memberId: 1, bookId: 111, loanDate: '2026-10-25', dueDate: '2026-11-08', returnDate: '2026-11-05', status: '반납 완료', extendedCount: 0 },
  { loanId: 1012, memberId: 1, bookId: 119, loanDate: '2026-11-26', dueDate: '2026-12-10', status: '대출 중', extendedCount: 0 },
];

export const MOCK_RESERVATIONS: BookReservation[] = [
  { reservationId: 201, memberId: 1, bookId: 121, reservedAt: '2026-12-02', queueOrder: 1, status: '대출 가능' },
  { reservationId: 202, memberId: 1, bookId: 109, reservedAt: '2026-12-04', queueOrder: 2, status: '대기 중' },
];

export const MOCK_HOPE_REQUESTS: HopeBookRequest[] = [
  {
    requestId: 301,
    memberId: 1,
    title: '다정한 물리학자의 연구실',
    author: '김상욱',
    publisher: '동아시아',
    isbn: '9788962629999',
    reason: '과학 커뮤니티 독서모임 참고 도서로 활용하고 싶습니다.',
    requestedAt: '2026-11-18',
    status: '검토 중(시연)',
  },
];

export const MOCK_READING_LOGS: ReadingLog[] = [
  { logId: 501, memberId: 1, bookId: 101, readDate: '2026-01-24', status: '완독', rating: 5, note: '겨울밤에 읽은 가장 뜨겁고 아픈 문장들. 오래도록 기억할 이름들.', createdAt: '2026-01-24' },
  { logId: 502, memberId: 1, bookId: 104, readDate: '2026-02-16', status: '완독', rating: 5, note: '과학이 이토록 다정한 서사가 될 수 있음을 일깨워 준 단편집.', createdAt: '2026-02-16' },
  { logId: 503, memberId: 1, bookId: 112, readDate: '2026-03-21', status: '완독', rating: 5, note: '우주와 원자를 통해 인간의 자리를 되돌아보게 되는 명징한 과학 교양서.', createdAt: '2026-03-21' },
  { logId: 504, memberId: 1, bookId: 110, readDate: '2026-04-27', status: '완독', rating: 5, note: '네 세대의 여성들이 건너온 밤이 마침내 밝은 빛으로 이어지는 순간.', createdAt: '2026-04-27' },
  { logId: 505, memberId: 1, bookId: 102, readDate: '2026-07-05', status: '완독', rating: 5, note: '하얀 눈과 기억의 실타래가 끝없이 겹쳐지는 문체.', createdAt: '2026-07-05' },
  { logId: 506, memberId: 1, bookId: 105, readDate: '2026-07-30', status: '완독', rating: 4, note: '모스바나와 폐허의 온실이 그려낸 생태적 상상력.', createdAt: '2026-07-30' },
  { logId: 507, memberId: 1, bookId: 114, readDate: '2026-08-19', status: '발췌 독서', rating: 4, note: '불안의 원인을 사회적 비교에서 찾는 시선이 흥미로웠다.', createdAt: '2026-08-19' },
  { logId: 508, memberId: 1, bookId: 116, readDate: '2026-09-22', status: '완독', rating: 5, note: '기억하고 계승하는 방식에 대한 명쾌하고 다정한 질문.', createdAt: '2026-09-22' },
  { logId: 509, memberId: 1, bookId: 103, readDate: '2026-10-15', status: '완독', rating: 5, note: '거부와 변모의 강렬한 이미지가 내내 잔상으로 남는다.', createdAt: '2026-10-15' },
  { logId: 510, memberId: 1, bookId: 111, readDate: '2026-11-06', status: '완독', rating: 5, note: '삶의 가장 어두운 자리에서도 희미하게 빛나는 관계의 온기.', createdAt: '2026-11-06' },
];

export const ADMIN_ANALYTICS_DEMO = {
  dataScaleNote:
    '시연용 가상 데이터 (도서 316,348종 · 작가 167,707건 · 가상 이용자 100명 · 대출 2,766건 · 독서기록 718건 · 라이브러리 199개 · 선호작가 237건 · 커뮤니티 게시글 300건 기준 시뮬레이션)',
  totals: {
    books: 316348,
    authors: 167707,
    members: 100,
    loans: 2766,
    readingLogs: 718,
    libraries: 199,
    posts: 300,
  },
  favoriteAuthorsRank: [
    { authorId: 1, name: '한강', primaryKdc: '800 문학', favoriteCount: 44, loanCount: 382 },
    { authorId: 2, name: '김초엽', primaryKdc: '800 문학', favoriteCount: 39, loanCount: 329 },
    { authorId: 4, name: '유발 하라리', primaryKdc: '900 역사', favoriteCount: 31, loanCount: 274 },
    { authorId: 6, name: '김상욱', primaryKdc: '400 자연과학', favoriteCount: 28, loanCount: 241 },
    { authorId: 5, name: '최은영', primaryKdc: '800 문학', favoriteCount: 25, loanCount: 218 },
    { authorId: 3, name: '정유정', primaryKdc: '800 문학', favoriteCount: 22, loanCount: 195 },
  ],
  ageGroupFavorites: [
    { ageGroup: '10대' as AgeGroup, topAuthors: ['김초엽', '정세랑', '김상욱'], topKdc: '800 문학 (54%)' },
    { ageGroup: '20대' as AgeGroup, topAuthors: ['한강', '김초엽', '최은영'], topKdc: '800 문학 (49%)' },
    { ageGroup: '30대' as AgeGroup, topAuthors: ['유발 하라리', '한강', '알랭 드 보통'], topKdc: '300 사회과학 (26%)' },
    { ageGroup: '40대' as AgeGroup, topAuthors: ['유시민', '유발 하라리', '김상욱'], topKdc: '900 역사 (24%)' },
    { ageGroup: '50대 이상' as AgeGroup, topAuthors: ['유시민', '이기주', '한강'], topKdc: '100 철학 (21%)' },
  ],
  monthlyTrend: [
    { month: '1월', loans: 218, readingLogs: 54 },
    { month: '2월', loans: 204, readingLogs: 58 },
    { month: '3월', loans: 262, readingLogs: 69 },
    { month: '4월', loans: 245, readingLogs: 63 },
    { month: '5월', loans: 231, readingLogs: 61 },
    { month: '6월', loans: 248, readingLogs: 66 },
    { month: '7월', loans: 274, readingLogs: 74 },
    { month: '8월', loans: 268, readingLogs: 71 },
    { month: '9월', loans: 251, readingLogs: 64 },
    { month: '10월', loans: 289, readingLogs: 72 },
    { month: '11월', loans: 276, readingLogs: 66 },
  ],
  collectionDemandMetrics: [
    { kdc: '800 문학', holdingsShare: 24.9, usageShare: 33.8, interestRatio: 1.36, recommendation: '현대 한국소설 및 SF 신간 복본 확충 권장' },
    { kdc: '500 기술과학', holdingsShare: 11.3, usageShare: 15.6, interestRatio: 1.38, recommendation: 'AI · 데이터공학 최신 도서 우선 확보 필요' },
    { kdc: '400 자연과학', holdingsShare: 9.1, usageShare: 12.1, interestRatio: 1.33, recommendation: '교양 과학 시리즈 장서 확대 검토' },
    { kdc: '300 사회과학', holdingsShare: 14.6, usageShare: 15.1, interestRatio: 1.03, recommendation: '현행 수서 비중 유지' },
    { kdc: '100 철학', holdingsShare: 7.6, usageShare: 10.2, interestRatio: 1.34, recommendation: '현대 철학 · 심리학 입문서 보강 권장' },
    { kdc: '900 역사', holdingsShare: 10.4, usageShare: 8.1, interestRatio: 0.78, recommendation: '최신 문명사/세계사 신간 중심 선별 수서' },
    { kdc: '600 예술', holdingsShare: 7.1, usageShare: 8.9, interestRatio: 1.25, recommendation: '건축 · 디자인 비평 도서 확충 검토' },
  ],
};

export function computeWrappedSummary(
  member: MemberProfile,
  loans: LoanRecord[],
  readingLogs: ReadingLog[],
  books: Book[],
  authors: Author[]
): LibraryWrappedSummary {
  const memberLoans = loans.filter((l) => l.memberId === member.memberId);
  const memberLogs = readingLogs.filter((r) => r.memberId === member.memberId);

  const uniqueBookIds = Array.from(
    new Set([...memberLoans.map((l) => l.bookId), ...memberLogs.map((r) => r.bookId)])
  );

  if (uniqueBookIds.length === 0) {
    return {
      hasEnoughData: false,
      periodLabel: '2026년 1월 1일 — 2026년 11월 30일',
      uniqueBookCount: 0,
      loanCount: 0,
      readingLogCount: 0,
      topKdcCategories: [],
      topAuthors: [],
      monthlyActivity: [],
      activityPercentile: 0,
      activityRankLabel: '아직 순위가 집계되지 않았습니다',
      averagePublishYear: 0,
      readingAge: 0,
      readingAgeComment: '',
      tasteSummaryTitle: '',
      tasteSummaryDescription: '',
      topBookIds: [],
    };
  }

  const attachedBooksMap = new Map<number, Book>();
  memberLoans.forEach((l) => {
    if (l.book) attachedBooksMap.set(l.bookId, l.book);
  });
  memberLogs.forEach((r) => {
    if (r.book) attachedBooksMap.set(r.bookId, r.book);
  });

  const usedBooks = uniqueBookIds
    .map((id) => attachedBooksMap.get(id) ?? books.find((b) => b.bookId === id))
    .filter((b): b is Book => Boolean(b));

  const kdcCounts = new Map<KdcCode, { name: string; count: number; color: string }>();
  const authorCounts = new Map<number, number>();
  let yearSum = 0;
  let yearCount = 0;

  usedBooks.forEach((book) => {
    if (book.kdcCode) {
      const prevKdc = kdcCounts.get(book.kdcCode);
      kdcCounts.set(book.kdcCode, {
        name: book.kdcName,
        count: (prevKdc?.count ?? 0) + 1,
        color: KDC_COLOR_MAP[book.kdcCode],
      });
    }
    book.authorIds.forEach((aid) => {
      authorCounts.set(aid, (authorCounts.get(aid) ?? 0) + 1);
    });
    if (typeof book.publishYear === 'number') {
      yearSum += book.publishYear;
      yearCount += 1;
    }
  });

  const topKdcCategories = Array.from(kdcCounts.entries())
    .map(([code, val]) => ({ code, ...val }))
    .sort((a, b) => b.count - a.count);

  const topAuthors = Array.from(authorCounts.entries())
    .map(([authorId, count]) => {
      const a = authors.find((item) => item.authorId === authorId);
      return {
        authorId,
        name: a?.name ?? '미상',
        count,
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const months = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월'];
  const monthlyActivity = months.map((m, idx) => {
    const mm = String(idx + 1).padStart(2, '0');
    const lCount = memberLoans.filter((l) => l.loanDate.startsWith(`2026-${mm}`)).length;
    const rCount = memberLogs.filter((r) => r.readDate.startsWith(`2026-${mm}`)).length;
    return { month: m, loans: lCount, readingLogs: rCount };
  });

  const avgYear = yearCount > 0 ? Math.round(yearSum / yearCount) : 2022;
  const readingAge = Math.max(19, Math.min(48, Math.round(24 + (2022 - avgYear) * 1.1)));

  return {
    hasEnoughData: true,
    periodLabel: '2026년 1월 1일 — 2026년 11월 30일',
    uniqueBookCount: uniqueBookIds.length,
    loanCount: memberLoans.length,
    readingLogCount: memberLogs.length,
    topKdcCategories,
    topAuthors,
    monthlyActivity,
    activityPercentile: 6,
    activityRankLabel: '시연 이용자 100명 중 상위 6% (6위)',
    averagePublishYear: avgYear,
    readingAge,
    readingAgeComment: `이용하신 도서의 평균 발행연도(${avgYear}년)를 다른 연령대 이용자 취향과 비교해 본 재미 지수입니다. 동시대 문학과 과학의 흐름에 민감하게 반응하는 독서 감각입니다.`,
    tasteSummaryTitle: '동시대 문학과 과학의 경계를 걷는 탐험가',
    tasteSummaryDescription:
      '한국 현대소설의 섬세한 감정선과 다정한 과학 교양서를 균형 있게 넘나들며, 매달 꾸준한 기록으로 자신만의 서재를 채웠습니다.',
    topBookIds: uniqueBookIds.slice(0, 5),
  };
}
