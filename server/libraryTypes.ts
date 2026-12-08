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
}
