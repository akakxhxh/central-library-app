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


