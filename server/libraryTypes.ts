export type UiKdcCode =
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

export type AuthorIdentityStatus = 'verified' | 'uncertain' | 'original';

export interface ApiAuthorVariant {
  authorId: number;
  name: string;
  variantType: string;
}

export interface ApiKdcCategory {
  dbCode: string;
  code: UiKdcCode;
  name: string;
  color: string;
  description: string;
  collectionCount: number;
  loanCount: number;
}

export interface ApiBookAuthor {
  authorId: number;
  name: string;
  role: string;
  canonicalAuthorId?: number;
  canonicalName?: string;
  authorityId?: number | null;
  identityStatus?: AuthorIdentityStatus;
}

export interface ApiBook {
  isbn: string;
  title: string;
  publisher: string | null;
  publishYear: number | null;
  kdcCode: UiKdcCode | null;
  kdcRawCode: string | null;
  kdcName: string | null;
  kdcDetail: string | null;
  copyCount: number | null;
  loanCount: number;
  authors: ApiBookAuthor[];
}

export interface ApiAuthor {
  authorId: number;
  name: string;
  bookCount: number;
  totalLoans: number;
  representativeColor: string;
  primaryKdc: UiKdcCode | null;
  authorityId?: number | null;
  identityStatus?: AuthorIdentityStatus;
  originalName?: string | null;
  entityType?: string | null;
  birthYear?: number | null;
  deathYear?: number | null;
  wikidataId?: string | null;
  lcAuthorityId?: string | null;
  nlAuthorityId?: string | null;
  sourceUrl?: string | null;
  verifiedVariants?: ApiAuthorVariant[];
}

export interface ApiPaginatedBooksResponse {
  items: ApiBook[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiPaginatedAuthorsResponse {
  items: ApiAuthor[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiBookDetailResponse {
  book: ApiBook;
  relatedBooks: ApiBook[];
}

export interface ApiAuthorDetailResponse {
  author: ApiAuthor;
  books: ApiBook[];
  totalBooks: number;
  page: number;
  limit: number;
  totalPages: number;
  resolvedFromAuthorId?: number;
  redirectedToCanonical?: boolean;
}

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

export interface ApiRecommendationItem {
  book: ApiBook;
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

export interface ApiRecommendationSectionPayload {
  key: RecommendationSectionKey;
  title: string;
  subtitle: string;
  available: boolean;
  emptyNotice: string | null;
  items: ApiRecommendationItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiPublicPopularRecommendationsResponse {
  items: ApiRecommendationItem[];
  kdc: UiKdcCode | 'all';
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  algorithmNote: string;
}

export interface ApiMemberRecommendationsResponse {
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
      kdcCode: UiKdcCode;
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
    personalized: ApiRecommendationSectionPayload;
    favoriteAuthors: ApiRecommendationSectionPayload;
    preferredGenre: ApiRecommendationSectionPayload;
    similarReaders: ApiRecommendationSectionPayload;
    popular: ApiRecommendationSectionPayload;
  };
  requestedSection: 'all' | RecommendationSectionKey;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type ReadingSource = 'onsite' | 'borrowed' | 'personal';

export interface ApiReadingLogItem {
  readingId: string;
  memberId: number;
  isbn13: string;
  readingDate: string;
  readingSource: ReadingSource;
  createdAt: string;
  book: ApiBook;
}

export interface ApiPaginatedReadingLogsResponse {
  items: ApiReadingLogItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  kstToday: string;
  monthlyCounts: { month: string; count: number }[];
}

export interface ApiLoanRecordItem {
  loanId: number;
  memberId: number;
  isbn13: string;
  loanDate: string;
  returnDate: string | null;
  status: '대출 중' | '반납 완료';
  book: ApiBook;
}

export interface ApiPaginatedLoansResponse {
  items: ApiLoanRecordItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  activeCount: number;
  monthlyCounts: { month: string; count: number }[];
}

export interface ApiLibrarySummary {
  libraryId: string;
  ownerMemberId: number;
  ownerNickname: string;
  isOwner: boolean;
  title: string;
  description: string | null;
  isPublic: boolean;
  bookCount: number;
  saveCount: number;
  isSavedByMe: boolean;
  previewBooks: ApiBook[];
  bookIsbns: string[];
  createdAt: string;
  updatedAt: string;
  isDemoVirtualUser: boolean;
}

export interface ApiLibraryBookItem {
  sortOrder: number;
  addedAt: string;
  book: ApiBook;
}

export interface ApiLibraryDetailResponse {
  library: ApiLibrarySummary;
  books: ApiLibraryBookItem[];
  totalBooks: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiPaginatedLibrariesResponse {
  items: ApiLibrarySummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export type CommunityType = 'author' | 'kdc' | 'mixed' | 'general';

export interface ApiCommunity {
  communityId: string;
  communityName: string;
  description: string | null;
  communityType: CommunityType;
  authorId: number | null;
  canonicalAuthorId: number | null;
  canonicalAuthorName: string | null;
  authorName: string | null;
  authorityId: number | null;
  identityStatus: AuthorIdentityStatus | null;
  authorBookCount: number | null;
  authorTotalLoans: number | null;
  kdcCode: UiKdcCode | null;
  kdcRawCode: string | null;
  kdcName: string | null;
  representativeColor: string;
  memberCount: number;
  postCount: number;
  latestActivityAt: string;
  createdAt: string;
  isJoinedByMe: boolean;
  recommendationScore?: number;
  recommendationReasons?: string[];
}

export interface ApiPaginatedCommunitiesResponse {
  items: ApiCommunity[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  totalJoinedCount?: number;
}

export interface ApiCommunityDetailResponse {
  community: ApiCommunity;
  author: ApiAuthor | null;
  popularKdcBooks: ApiBook[];
}

export interface ApiCommunityRecommendationItem {
  community: ApiCommunity;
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

export interface ApiCommunityRecommendationsResponse {
  items: ApiCommunityRecommendationItem[];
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
    topGenres: { kdcCode: UiKdcCode; kdcName: string; count: number; share: number }[];
    hasPersonalizedSignals: boolean;
  };
  algorithmNote: string;
}

export interface ApiCommunityPost {
  postId: string;
  communityId: string;
  communityName: string;
  communityType: CommunityType;
  communityKdcCode: UiKdcCode | null;
  communityAuthorId: number | null;
  memberId: number;
  authorNickname: string;
  isOwner: boolean;
  isDemoVirtualUser: boolean;
  title: string;
  content: string;
  recommendedIsbn: string | null;
  recommendedBook: ApiBook | null;
  likeCount: number;
  commentCount: number;
  isLikedByMe: boolean;
  createdAt: string;
}

export interface ApiPaginatedPostsResponse {
  items: ApiCommunityPost[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiPostDetailResponse {
  post: ApiCommunityPost;
  community: ApiCommunity;
}

export interface ApiPostComment {
  commentId: string;
  postId: string;
  memberId: number;
  authorNickname: string;
  isOwner: boolean;
  isDemoVirtualUser: boolean;
  content: string;
  createdAt: string;
}

export interface ApiPaginatedCommentsResponse {
  items: ApiPostComment[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiMyCommentItem extends ApiPostComment {
  postTitle: string;
  communityId: string;
  communityName: string;
}

export interface ApiPaginatedMyCommentsResponse {
  items: ApiMyCommentItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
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
  code: UiKdcCode;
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
  kdcCode: UiKdcCode | null;
  kdcName: string | null;
  activityCount: number;
  loanCount: number;
  manualCount: number;
  activityDates: string[];
  isLoanOnlyRepeat: boolean;
  note: string;
}

export interface WrappedAnnualBookItem {
  book: ApiBook;
  activityCount: number;
  loanCount: number;
  manualCount: number;
  lastActivityDate: string;
}

export interface WrappedReadingTypeBasis {
  dominantGenreCode: UiKdcCode | null;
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

export interface ApiWrappedSummaryResponse {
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
