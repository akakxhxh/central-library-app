// Types aligned 1:1 with the 17 TiDB Cloud `reading_wrapped` tables + public library portal extensions

export type KdcCode =
  | '000'
  | '100'
  | '200'
  | '300'
  | '400'
  | '500'
  | '600'
  | '700'
  | '800'
  | '900';

export interface KdcCategory {
  code: KdcCode;
  name: string;
  color: string;
  description: string;
  collectionCount: number;
  loanCount: number;
}

export type AuthorIdentityStatus = 'verified' | 'uncertain' | 'original';

export interface AuthorVariantLink {
  authorId: number;
  name: string;
  variantType: string;
}

export interface Author {
  authorId: number;
  canonicalAuthorId?: number;
  name: string;
  englishName?: string;
  wikidataId?: string;
  authorityId?: number | null;
  identityStatus?: AuthorIdentityStatus;
  originalName?: string | null;
  entityType?: string | null;
  birthYear?: number | null;
  deathYear?: number | null;
  lcAuthorityId?: string | null;
  nlAuthorityId?: string | null;
  sourceUrl?: string | null;
  verifiedVariants?: AuthorVariantLink[];
  profileImageUrl?: string;
  hasVerifiedImage: boolean;
  bio?: string;
  nationality?: string;
  monthlyReaders?: number;
  followerCount?: number;
  bookCount?: number;
  totalLoans?: number;
  representativeColor: string;
  primaryKdc: KdcCode | null;
  isRealData?: boolean;
}

export interface BookAuthorLink {
  authorId: number;
  name: string;
  role: string;
  canonicalAuthorId?: number;
  canonicalName?: string;
  authorityId?: number | null;
  identityStatus?: AuthorIdentityStatus;
}

export interface Book {
  bookId: number;
  isbn: string;
  title: string;
  subtitle?: string;
  authorIds: number[];
  authorNames: string[];
  authorDetails?: BookAuthorLink[];
  publisher: string | null;
  publishYear: number | null;
  kdcCode: KdcCode | null;
  kdcName: string;
  kdcDetail?: string | null;
  copyCount?: number | null;
  pages?: number;
  description?: string;
  yes24CoverUrl?: string;
  googleBooksCoverUrl?: string;
  loanCount: number;
  readingLogCount: number;
  isRecentRelease?: boolean;
  trendingRank?: number;
  librarianPick?: boolean;
  targetAge?: '어린이' | '청소년' | '성인' | '전연령';
  isRealData?: boolean;
}

export interface LibrarianCuration {
  curationId: number;
  title: string;
  themeTag: string;
  targetAudience: '전연령' | '어린이' | '청소년' | '성인' | '직장인';
  monthLabel: string;
  summary: string;
  librarianReason: string;
  accentColor: string;
  bookIds: number[];
}

export interface LibraryCollection {
  libraryId: string;
  ownerMemberId: number;
  ownerNickname: string;
  isOwner?: boolean;
  title: string;
  description: string;
  isPublic: boolean;
  bookIds: number[];
  bookIsbns?: string[];
  bookCount?: number;
  previewBooks?: Book[];
  saveCount: number;
  isSavedByMe?: boolean;
  createdAt: string;
  updatedAt: string;
  isDemoVirtualUser?: boolean;
  curatorTag?: string;
  accentColor?: string;
}

export type CommunityCategoryType = 'author' | 'kdc' | 'mixed' | 'general';

export interface Community {
  communityId: string;
  type: CommunityCategoryType;
  name: string;
  description: string;
  authorId?: number;
  canonicalAuthorId?: number | null;
  canonicalAuthorName?: string | null;
  authorName?: string | null;
  authorityId?: number | null;
  identityStatus?: AuthorIdentityStatus | null;
  authorBookCount?: number | null;
  authorTotalLoans?: number | null;
  kdcCode?: KdcCode;
  kdcRawCode?: string | null;
  kdcName?: string | null;
  representativeColor?: string;
  memberCount: number;
  postCount: number;
  latestActivityAt?: string;
  createdAt?: string;
  isJoinedByMe?: boolean;
  recommendationScore?: number;
  recommendationReasons?: string[];
}

export interface CommunityPost {
  postId: string;
  communityId: string;
  communityName?: string;
  communityType?: CommunityCategoryType;
  communityKdcCode?: KdcCode | null;
  communityAuthorId?: number | null;
  memberId: number;
  memberNickname: string;
  isOwner?: boolean;
  isDemoVirtualUser?: boolean;
  title: string;
  content: string;
  recommendedIsbn?: string | null;
  recommendedBook?: Book | null;
  likeCount: number;
  commentCount: number;
  createdAt: string;
  isLikedByMe?: boolean;
}

export interface PostComment {
  commentId: string;
  postId: string;
  memberId: number;
  memberNickname: string;
  isOwner?: boolean;
  isDemoVirtualUser?: boolean;
  content: string;
  createdAt: string;
}

export interface MyCommunityCommentItem extends PostComment {
  postTitle: string;
  communityId: string;
  communityName: string;
}

export interface PaginatedCommunitiesResult {
  items: Community[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  totalJoinedCount?: number;
}

export interface CommunityDetailResult {
  community: Community;
  author: Author | null;
  popularKdcBooks: Book[];
}

export interface CommunityRecommendationItem {
  community: Community;
  recommendationScore: number;
  factorScores: {
    favoriteAuthor: number;
    preferredKdc: number;
    readAuthor: number;
    popularity: number;
  };
  reasons: string[];
  primaryReason: string;
}

export interface CommunityRecommendationsResult {
  items: CommunityRecommendationItem[];
  activeWeights: {
    favoriteAuthor: number;
    preferredKdc: number;
    readAuthor: number;
    popularity: number;
  };
  baseWeights: {
    favoriteAuthor: number;
    preferredKdc: number;
    readAuthor: number;
    popularity: number;
  };
  profileSummary: {
    favoriteAuthorCount: number;
    readBookCount: number;
    topGenres: { kdcCode: KdcCode; kdcName: string; count: number; share: number }[];
    hasPersonalizedSignals: boolean;
  };
  algorithmNote: string;
}

export interface PaginatedPostsResult {
  items: CommunityPost[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PostDetailResult {
  post: CommunityPost;
  community: Community;
}

export interface PaginatedCommentsResult {
  items: PostComment[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedMyCommentsResult {
  items: MyCommunityCommentItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface LoanRecord {
  loanId: number;
  memberId: number;
  bookId: number;
  isbn13?: string;
  book?: Book;
  loanDate: string;
  dueDate?: string;
  returnDate?: string | null;
  status: '대출 중' | '반납 완료';
  extendedCount?: number;
}

export interface BookReservation {
  reservationId: number;
  memberId: number;
  bookId: number;
  reservedAt: string;
  queueOrder: number;
  status: '대기 중' | '대출 가능';
}

export interface HopeBookRequest {
  requestId: number;
  memberId: number;
  title: string;
  author: string;
  publisher: string;
  isbn: string;
  reason: string;
  requestedAt: string;
  status: '접수(시연)' | '검토 중(시연)' | '소장 결정(시연)';
}

export type ReadingSource = 'onsite' | 'borrowed' | 'personal';

export interface ReadingLog {
  logId: number;
  readingId?: string;
  memberId: number;
  bookId: number;
  isbn13?: string;
  readDate: string;
  readingSource?: ReadingSource;
  book?: Book;
  status?: '완독' | '읽는 중' | '발췌 독서';
  rating?: number;
  note?: string;
  createdAt: string;
}

export interface PaginatedReadingLogsResult {
  items: ReadingLog[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  kstToday: string;
  monthlyCounts: { month: string; count: number }[];
}

export interface PaginatedLoansResult {
  items: LoanRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  activeCount: number;
  monthlyCounts: { month: string; count: number }[];
}

export interface LibraryBookEntry {
  sortOrder: number;
  addedAt: string;
  book: Book;
}

export interface LibraryDetailResult {
  library: LibraryCollection;
  books: LibraryBookEntry[];
  totalBooks: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedLibrariesResult {
  items: LibraryCollection[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const REGISTER_AGE_GROUPS = [
  '10대',
  '20대',
  '30대',
  '40대',
  '50대',
  '60대 이상',
] as const;

export type RegisterAgeGroup = (typeof REGISTER_AGE_GROUPS)[number];

export type AgeGroup = RegisterAgeGroup | '50대 이상';

export interface MemberProfile {
  memberId: number;
  loginId?: string;
  nickname: string;
  email: string;
  ageGroup: AgeGroup;
  accountStatus?: 'active' | 'disabled';
  onboardingCompleted?: boolean;
  isAdmin?: boolean;
  adminRole?: 'admin' | null;
  lastLoginAt?: string | null;
  favoriteAuthorIds: number[];
  favoriteAuthors?: Author[];
  wishlistBookIds: number[];
  joinedCommunityIds: string[];
  savedLibraryIds: string[];
  appliedProgramIds: number[];
  joinedAt: string;
}

export interface WrappedMonthlyActivityItem {
  month: number;
  label: string;
  activityCount: number;
  rawRecordCount: number;
  loanCount: number;
  manualCount: number;
  uniqueBooks: number;
}

export interface WrappedGenreCategoryStat {
  dbCode: string;
  code: KdcCode;
  name: string;
  color: string;
  uniqueBookCount: number;
  percentage: number;
}

export interface WrappedAuthorStat {
  canonicalAuthorId: number;
  authorName: string;
  identityStatus: AuthorIdentityStatus;
  uniqueBookCount: number;
  representativeColor: string;
}

export interface WrappedCohortAgeAverage {
  ageGroup: string;
  cohortAveragePublicationYear: number;
  memberCount: number;
  bookSampleCount: number;
}

export interface WrappedRepeatedBookItem {
  isbn13: string;
  title: string;
  authorNames: string[];
  kdcCode: KdcCode | null;
  kdcName: string | null;
  activityCount: number;
  loanCount: number;
  manualCount: number;
  activityDates: string[];
  isLoanOnlyRepeat: boolean;
  note: string;
}

export interface WrappedAnnualBookItem {
  book: Book;
  activityCount: number;
  loanCount: number;
  manualCount: number;
  lastActivityDate: string;
}

export interface WrappedReadingTypeBasis {
  dominantGenreCode: KdcCode | null;
  dominantGenreName: string | null;
  dominantGenreShare: number;
  distinctGenreCount: number;
  topAuthorName: string | null;
  topAuthorBookCount: number;
  topAuthorShare: number;
  activeMonthsCount: number;
  isStarter: boolean;
}

export interface WrappedReadingType {
  code: string;
  title: string;
  description: string;
  criteriaSummary: string;
  basis: WrappedReadingTypeBasis;
}

export interface LibraryWrappedSummary {
  year: number;
  availableYears: number[];
  periodStart: string;
  periodEnd: string;
  asOfDate: string;
  isCurrentYear: boolean;
  periodLabel: string;
  memberNickname: string;
  hasActivity: boolean;
  activityDefinitionNote: string;
  basicMetrics: {
    totalRecords: number;
    loanRecords: number;
    manualReadingRecords: number;
    uniqueBooks: number;
    uniqueActivities: number;
    activeDays: number;
    firstActivityDate: string | null;
    lastActivityDate: string | null;
  };
  monthlyActivity: WrappedMonthlyActivityItem[];
  maxMonthlyActivityCount: number;
  mostActiveMonth: number | null;
  mostActiveMonths: number[];
  mostActiveMonthLabel: string | null;
  genres: {
    categories: WrappedGenreCategoryStat[];
    topGenre: WrappedGenreCategoryStat | null;
    uncategorizedCount: number;
    uncategorizedPercentage: number;
    categorizedCount: number;
    denominatorBooks: number;
    ratioDenominatorNote: string;
  };
  authors: {
    topAuthors: WrappedAuthorStat[];
    topAuthor: WrappedAuthorStat | null;
    eligibleAuthorCount: number;
    booksWithEligibleAuthorCount: number;
    booksWithoutEligibleAuthorCount: number;
    eligibleRoles: ('지은이' | '원작')[];
    authorityControlApplied: boolean;
    authorNotice: string | null;
  };
  ranking: {
    readingRank: number | null;
    participantCount: number;
    topPercentage: number | null;
    averageBooks: number | null;
    isRanked: boolean;
    rankLabel: string;
    comparisonPopulationType: 'active_all_members_in_period';
    isDemoComparison: boolean;
    tieRuleNote: string;
  };
  readingAge: {
    actualAgeGroup: string | null;
    readingAgeGroup: string | null;
    averagePublicationYear: number | null;
    validPublicationYearCount: number;
    missingPublicationYearCount: number;
    cohortAveragePublicationYear: number | null;
    cohortMemberCount: number;
    publicationYearDifference: number | null;
    ageGroupCohortAverages: WrappedCohortAgeAverage[];
    minSampleThreshold: number;
    insufficientReason: string | null;
    readingAgeComment: string;
    disclaimer: string;
  };
  repeatedBooks: {
    repeatedBookCount: number;
    items: WrappedRepeatedBookItem[];
  };
  annualBooks: WrappedAnnualBookItem[];
  readingType: WrappedReadingType | null;
  socialActivity: {
    year: number;
    timezoneNote: string;
    librariesCreatedInYear: number;
    totalOwnedLibraries: number;
    libraryBooksAddedInYear: number;
    librarySavesInYear: number;
    communitiesJoinedInYear: number;
    postsCreatedInYear: number;
    commentsCreatedInYear: number;
    postLikesInYear: number;
    remainingRecordsNote: string;
  };
}

export type NoticeCategory = '공지' | '운영·휴관' | '프로그램·행사' | '시스템·서비스' | '장서·시설';

export interface LibraryNotice {
  noticeId: number;
  category: NoticeCategory;
  title: string;
  department: string;
  publishedAt: string;
  isPinned: boolean;
  views: number;
  summary: string;
  content: string[];
  operationPeriod: string;
  targetAudience: string;
  howToUse: string;
  howToApply: string;
  precautions: string[];
}

export type ProgramStatus = '모집 예정' | '접수 중' | '접수 마감' | '운영 종료';
export type ProgramCategory =
  | '독서문화'
  | '작가와의 만남'
  | '북토크·강연'
  | '어린이'
  | '청소년'
  | '성인'
  | '독서동아리'
  | '전시·문화행사';

export interface LibraryProgram {
  programId: number;
  category: ProgramCategory;
  title: string;
  targetAudience: string;
  operationPeriod: string;
  registrationPeriod: string;
  location: string;
  capacity: number;
  enrolledCount: number;
  status: ProgramStatus;
  accentColor: string;
  summary: string;
  purpose: string;
  activities: string[];
  sessions: { session: string; date: string; topic: string }[];
  materials: string;
  fee: string;
  applyProcess: string;
  precautions: string[];
}

export interface LibraryCalendarEvent {
  eventId: number;
  date: string; // YYYY-MM-DD
  type: '정기 휴관' | '프로그램' | '작가 행사' | '전시' | '접수 기간' | '특별 운영';
  title: string;
  location: string;
  time: string;
  description: string;
  linkedProgramId?: number;
}

export interface FaqItem {
  faqId: number;
  category: '회원가입·계정' | '대출·반납·예약' | '희망도서·전자자료' | '시설·프로그램' | '서재·결산 서비스';
  question: string;
  answer: string;
}

export type AboutSection =
  | 'intro'
  | 'greeting'
  | 'vision'
  | 'history'
  | 'organization'
  | 'facilities'
  | 'hours'
  | 'directions';

export type ExploreTab =
  | 'all'
  | 'new'
  | 'popular'
  | 'kdc'
  | 'authors'
  | 'isbn'
  | 'ebooks'
  | 'academic';

export type CurationTab =
  | 'librarian'
  | 'monthly'
  | 'age'
  | 'kdc'
  | 'themes'
  | 'authors'
  | 'personalized'
  | 'favorite-authors';

export type ServiceSection =
  | 'membership'
  | 'loans'
  | 'reservation'
  | 'hope'
  | 'interlibrary'
  | 'elibrary'
  | 'smart'
  | 'donation'
  | 'devices'
  | 'print'
  | 'lost';

export type NoticeTab =
  | 'notices'
  | 'news'
  | 'events'
  | 'closed'
  | 'schedule'
  | 'faq'
  | 'inquiry'
  | 'wish';

export type MyLibraryTab =
  | 'overview'
  | 'recommendations'
  | 'loans'
  | 'reservations'
  | 'hope'
  | 'wishlist'
  | 'authors'
  | 'libraries'
  | 'saved'
  | 'logs'
  | 'communities'
  | 'posts'
  | 'comments'
  | 'likes'
  | 'activity'
  | 'programs'
  | 'settings';

export type AppRoute =
  | { name: 'home' }
  | { name: 'about'; section?: AboutSection }
  | {
      name: 'explore';
      kdc?: KdcCode;
      tab?: ExploreTab;
      openDetailed?: boolean;
      query?: string;
      title?: string;
      author?: string;
      publisher?: string;
      isbn?: string;
      sort?: 'loans' | 'pub_year' | 'title' | 'copies';
      authorSort?: 'loans' | 'books' | 'name';
      page?: number;
      authorPage?: number;
    }
  | {
      name: 'search';
      query: string;
      scope?: 'all' | 'title' | 'author' | 'isbn';
      kdc?: KdcCode;
      tab?: ExploreTab;
      openDetailed?: boolean;
      title?: string;
      author?: string;
      publisher?: string;
      isbn?: string;
      sort?: 'loans' | 'pub_year' | 'title' | 'copies';
      authorSort?: 'loans' | 'books' | 'name';
      page?: number;
      authorPage?: number;
    }
  | { name: 'curation'; tab?: CurationTab; curationId?: number }
  | { name: 'services'; section?: ServiceSection }
  | { name: 'programs'; category?: ProgramCategory | 'all'; programId?: number; view?: 'list' | 'calendar' }
  | {
      name: 'communities';
      tab?: 'feed' | 'popular' | 'latest' | 'joined' | 'directory' | 'recommended';
      dirFilter?: 'all' | 'author' | 'kdc';
      selectedCommunityId?: string;
      postId?: string;
    }
  | { name: 'notices'; tab?: NoticeTab; noticeId?: number }
  | { name: 'my-library'; tab?: MyLibraryTab }
  | { name: 'reading-logs' }
  | { name: 'book'; bookId: number; isbn?: string }
  | { name: 'author'; authorId: number }
  | { name: 'libraries' }
  | { name: 'library'; libraryId: string }
  | { name: 'wrapped' }
  | { name: 'sitemap' }
  | { name: 'legal'; doc: 'privacy' | 'terms' | 'email-policy' | 'regulations' | 'accessibility' }
  | { name: 'admin' };

export type RecommendationSectionKey =
  | 'personalized'
  | 'favorite-authors'
  | 'preferred-genre'
  | 'similar-readers'
  | 'popular';

export type RecommendationColdStartMode =
  | 'full_hybrid'
  | 'fav_and_genre_no_sim'
  | 'fav_only'
  | 'history_with_sim'
  | 'history_no_sim'
  | 'cold_start_popular';

export interface RecommendationItem {
  book: Book;
  recommendationScore: number;
  factorScores: {
    favoriteAuthor: number;
    genre: number;
    readingSimilarity: number;
    popularity: number;
  };
  matchedFavoriteAuthors: string[];
  matchedGenreName: string | null;
  reasons: string[];
  primaryReason: string;
  sourceBucket:
    | 'personalized'
    | 'favorite_author'
    | 'preferred_genre'
    | 'similar_readers'
    | 'popular';
  isSupplementPopular: boolean;
}

export interface RecommendationSection {
  key: RecommendationSectionKey;
  title: string;
  subtitle: string;
  available: boolean;
  emptyNotice: string | null;
  items: RecommendationItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PublicPopularRecommendationsResult {
  items: RecommendationItem[];
  kdc: KdcCode | 'all';
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  algorithmNote: string;
}

export interface MemberRecommendationsResult {
  memberNickname: string;
  coldStartMode: RecommendationColdStartMode;
  activeWeights: {
    favoriteAuthor: number;
    genre: number;
    readingSimilarity: number;
    popularity: number;
  };
  baseWeights: {
    favoriteAuthor: number;
    genre: number;
    readingSimilarity: number;
    popularity: number;
  };
  weightsNote: string;
  profileSummary: {
    favoriteAuthorCount: number;
    favoriteAuthorNames: string[];
    loanCount: number;
    readingLogCount: number;
    uniqueReadCount: number;
    uncategorizedReadCount: number;
    topGenres: {
      kdcCode: KdcCode;
      kdcName: string;
      count: number;
      share: number;
    }[];
    similarReaderCount: number;
    hasSufficientReadingHistory: boolean;
    needsOnboardingHint: boolean;
    emptyReasonNotice: string | null;
  };
  sections: {
    personalized: RecommendationSection;
    favoriteAuthors: RecommendationSection;
    preferredGenre: RecommendationSection;
    similarReaders: RecommendationSection;
    popular: RecommendationSection;
  };
  requestedSection: 'all' | RecommendationSectionKey;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AdminResponseMeta {
  generatedAt: string;
  cached: boolean;
  cacheTtlSeconds: number;
  cacheExpiresAt: string;
  sourceNotes: string[];
}

export interface AdminKdcDemandRow {
  kdcCode: KdcCode | '미분류';
  dbCode: string | null;
  kdcName: string;
  color: string;
  titleCount: number;
  copyCount: number;
  totalLoans: number;
  unusedTitleCount: number;
  unusedTitleRatePct: number;
  titleSharePct: number;
  copySharePct: number;
  loanSharePct: number;
  loansPerCopy: number | null;
  loansPerTitle: number | null;
  demandGapPctP: number;
  relativeDemandIndex: number | null;
  demandBand: 'high' | 'balanced' | 'low' | 'unknown';
  demandNote: string;
}

export interface AdminOverviewData {
  meta: AdminResponseMeta;
  period: {
    year: number;
    kstToday: string;
    periodStart: string;
    periodEnd: string;
  };
  catalog: {
    totalBooks: number;
    booksWithPopularityCount: number;
    totalCopies: number;
    totalCatalogLoans: number;
    overallLoansPerCopy: number | null;
    rawAuthorRecordsCount: number;
    canonicalAuthorCacheCount: number;
  };
  members: {
    totalMembers: number;
    virtualMembersCount: number;
    authenticatedAccountsCount: number;
    activeAuthAccountsCount: number;
    disabledAuthAccountsCount: number;
    nonAdminAuthAccountsCount: number;
    adminMembersCount: number;
    activeAdminMembersCount: number;
    overlapExplanation: string;
  };
  activity: {
    totalLoans: number;
    activeLoansCount: number;
    totalReadingLogs: number;
    totalFavoriteAuthors: number;
    totalLibraries: number;
    publicLibrariesCount: number;
    totalLibraryBooks: number;
    totalLibrarySaves: number;
    totalCommunities: number;
    totalCommunityMemberships: number;
    totalPosts: number;
    totalComments: number;
    totalPostLikes: number;
  };
  monthlyActivityTrend: {
    month: number;
    label: string;
    loanCount: number;
    manualLogCount: number;
    distinctBooks: number;
  }[];
  kdcSummary: AdminKdcDemandRow[];
  topDemandHighlights: {
    highestDemandIndex: AdminKdcDemandRow[];
    lowestDemandIndex: AdminKdcDemandRow[];
  };
  topCommunities: {
    communityId: string;
    communityName: string;
    communityType: CommunityCategoryType;
    memberCount: number;
    postCount: number;
    commentCount: number;
    likeCount: number;
    totalEngagement: number;
  }[];
}

export interface AdminKdcDemandData {
  meta: AdminResponseMeta;
  totals: {
    totalTitles: number;
    categorizedTitles: number;
    uncategorizedTitles: number;
    totalCopies: number;
    totalLoans: number;
    overallLoansPerCopy: number | null;
    overallLoansPerTitle: number | null;
    totalUnusedTitles: number;
    overallUnusedRatePct: number;
  };
  categories: AdminKdcDemandRow[];
  uncategorizedRow: AdminKdcDemandRow;
  disclaimer: string;
}

export type AdminBookDemandView =
  | 'top_loans'
  | 'high_loans_per_copy'
  | 'acquisition_candidates'
  | 'zero_loans';

export type AdminBookDemandSort =
  | 'loans_desc'
  | 'loans_per_copy_desc'
  | 'copies_asc'
  | 'copies_desc'
  | 'pub_year_desc'
  | 'title_asc';

export interface AdminBookDemandItem {
  book: Book;
  copyCount: number;
  totalLoans: number;
  loansPerCopy: number | null;
}

export interface AdminBookDemandData {
  meta: AdminResponseMeta;
  view: AdminBookDemandView;
  sort: AdminBookDemandSort;
  kdc: string;
  q: string;
  thresholds: {
    maxCopies: number;
    minLoans: number;
    minLoansPerCopy: number;
  };
  viewDescription: string;
  disclaimer: string;
  items: AdminBookDemandItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminAgeGroupActivityRow {
  ageGroup: string;
  memberCount: number;
  activeReaderCount: number;
  activeReaderRatePct: number;
  loanCount: number;
  manualLogCount: number;
  distinctBooksCount: number;
  distinctActivitiesCount: number;
  avgDistinctBooksPerMember: number;
  avgDistinctBooksPerActiveReader: number;
  lowSampleWarning: boolean;
  topKdc: {
    kdcCode: KdcCode;
    kdcName: string;
    color: string;
    activityCount: number;
    sharePct: number;
  }[];
}

export interface AdminFavoriteAuthorRankRow {
  canonicalAuthorId: number;
  authorName: string;
  identityStatus: AuthorIdentityStatus;
  representativeColor: string;
  primaryKdc: KdcCode | null;
  favoriteMemberCount: number;
  catalogBookCount: number;
  catalogTotalLoans: number;
}

export interface AdminUserActivityData {
  meta: AdminResponseMeta;
  year: number;
  availableYears: number[];
  kstToday: string;
  periodStart: string;
  periodEnd: string;
  cohortDefinition: {
    excludesAdmins: boolean;
    excludedAdminCount: number;
    cohortTotalMembers: number;
    virtualMembersInCohort: number;
    generalAuthMembersInCohort: number;
    activeReadersInYear: number;
    activeReaderRatePct: number;
    note: string;
  };
  yearTotals: {
    loanCount: number;
    manualLogCount: number;
    totalRawRecords: number;
    distinctBooks: number;
    distinctActivities: number;
  };
  monthlyActivity: {
    month: number;
    label: string;
    loanCount: number;
    manualLogCount: number;
    distinctBooks: number;
    distinctActivities: number;
  }[];
  ageGroupStats: AdminAgeGroupActivityRow[];
  favoriteAuthorsRank: AdminFavoriteAuthorRankRow[];
  libraryActivity: {
    totalLibraries: number;
    publicLibraries: number;
    privateLibraries: number;
    createdInYear: number;
    totalLibraryBooks: number;
    totalLibrarySaves: number;
    savesInYear: number;
    avgBooksPerLibrary: number;
  };
}

export interface AdminCommunityRow {
  communityId: string;
  communityName: string;
  communityType: CommunityCategoryType;
  kdcCode: KdcCode | null;
  kdcName: string | null;
  canonicalAuthorId: number | null;
  authorName: string | null;
  representativeColor: string;
  memberCount: number;
  postCount: number;
  commentCount: number;
  likeCount: number;
  totalEngagement: number;
  latestActivityAt: string | null;
  createdAt: string;
}

export interface AdminCommunityActivityData {
  meta: AdminResponseMeta;
  summary: {
    totalCommunities: number;
    totalMemberships: number;
    totalPosts: number;
    totalComments: number;
    totalLikes: number;
    totalEngagement: number;
    byType: {
      type: CommunityCategoryType;
      label: string;
      communityCount: number;
      memberCount: number;
      postCount: number;
      commentCount: number;
      likeCount: number;
    }[];
  };
  communities: AdminCommunityRow[];
  publicLibrariesSummary: {
    publicLibrariesCount: number;
    publicLibrariesTotalBooks: number;
    publicLibrariesTotalSaves: number;
    topPublicLibraries: {
      libraryId: string;
      title: string;
      bookCount: number;
      saveCount: number;
      createdAt: string;
    }[];
  };
}

export interface AdminDataQualityData {
  meta: AdminResponseMeta;
  schema: {
    tablesCount: number;
    viewsCount: number;
  };
  authorityAndCatalog: {
    totalBooks: number;
    rawAuthorRecordsCount: number;
    canonicalAuthorCacheCount: number;
    authorAuthoritiesCount: number;
    authorityMapVerifiedCount: number;
    authorityMapUncertainCount: number;
    authorityMapNeedsReviewCount: number;
    authorityScopeNote: string;
  };
  integrityChecks: {
    booksUncategorizedKdc: number;
    booksInvalidKdcCode: number;
    booksMissingPopularity: number;
    orphanBookPopularity: number;
    popularityNullOrNonPositiveCopies: number;
    popularityNullOrNegativeLoans: number;
    booksZeroLoans: number;
    booksMissingPubYear: number;
    booksWithoutAuthors: number;
  };
  bookAuthorRoles: {
    totalLinks: number;
    roles: {
      role: string;
      count: number;
      sharePct: number;
    }[];
  };
  readOnlyNotice: string;
}


