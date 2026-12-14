import type { RowDataPacket } from 'mysql2/promise';
import { getDbPool } from './db.ts';
import {
  type BookJoinedRow,
  KDC_UI_META,
  hydrateBooksWithAuthors,
  mapDbKdcToUiCode,
} from './libraryQueries.ts';
import { getKstTodayString } from './readingLogsService.ts';
import type {
  ApiBook,
  ApiWrappedSummaryResponse,
  UiKdcCode,
  WrappedAnnualBookItem,
  WrappedAuthorStat,
  WrappedCohortAgeAverage,
  WrappedGenreCategoryStat,
  WrappedMonthlyActivityItem,
  WrappedReadingType,
  WrappedRepeatedBookItem,
} from './libraryTypes.ts';

export const WRAPPED_MIN_YEAR = 2000;
export const MIN_READING_AGE_SAMPLE_BOOKS = 3;
export const ELIGIBLE_WRAPPED_AUTHOR_ROLES = ['지은이', '원작'] as const;

const AUTHOR_FALLBACK_COLORS = [
  '#D4DFA7',
  '#B4C9E1',
  '#C6B7DF',
  '#DEAFA3',
  '#BCD3BA',
  '#E5B5C5',
  '#B5D6DF',
  '#E4C6A1',
  '#E1CF9E',
  '#BEC9D8',
];

export class WrappedServiceError extends Error {
  httpStatus: number;
  code: string;
  category: string;

  constructor(httpStatus: number, code: string, message: string, category = '입력값 오류') {
    super(message);
    this.name = 'WrappedServiceError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.category = category;
  }
}

export interface WrappedPeriodBounds {
  year: number;
  currentKstYear: number;
  kstToday: string;
  isCurrentYear: boolean;
  periodStart: string;
  periodEnd: string;
  periodLabel: string;
  utcStart: string;
  utcEndExclusive: string;
}

function formatUtcDateTime(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
}

export function validateWrappedYearParam(
  rawYear: unknown,
  currentKstYear: number = Number(getKstTodayString().slice(0, 4))
): number {
  if (rawYear === undefined || rawYear === null || rawYear === '') {
    return currentKstYear;
  }
  if (Array.isArray(rawYear)) {
    throw new WrappedServiceError(
      400,
      'INVALID_WRAPPED_YEAR',
      '조회 연도(year)는 단일 값으로만 전달해 주세요.',
      '입력값 오류'
    );
  }
  const str = typeof rawYear === 'number' ? String(rawYear) : typeof rawYear === 'string' ? rawYear.trim() : '';
  if (!/^\d{4}$/.test(str)) {
    throw new WrappedServiceError(
      400,
      'INVALID_WRAPPED_YEAR',
      '조회 연도(year)는 4자리 숫자(예: 2026)여야 합니다.',
      '입력값 오류'
    );
  }
  const parsed = Number(str);
  if (!Number.isInteger(parsed) || parsed < WRAPPED_MIN_YEAR || parsed > currentKstYear) {
    throw new WrappedServiceError(
      400,
      'INVALID_WRAPPED_YEAR',
      `조회 가능한 연도는 ${WRAPPED_MIN_YEAR}년부터 ${currentKstYear}년까지입니다.`,
      '입력값 오류'
    );
  }
  return parsed;
}

export function buildWrappedPeriodBounds(
  year: number,
  kstToday: string = getKstTodayString()
): WrappedPeriodBounds {
  const currentKstYear = Number(kstToday.slice(0, 4));
  if (!Number.isInteger(year) || year < WRAPPED_MIN_YEAR || year > currentKstYear) {
    throw new WrappedServiceError(
      400,
      'INVALID_WRAPPED_YEAR',
      `조회 가능한 연도는 ${WRAPPED_MIN_YEAR}년부터 ${currentKstYear}년까지입니다.`,
      '입력값 오류'
    );
  }

  const isCurrentYear = year === currentKstYear;
  const periodStart = `${year}-01-01`;
  const periodEnd = isCurrentYear ? kstToday : `${year}-12-31`;

  const endMonth = Number(periodEnd.slice(5, 7));
  const endDay = Number(periodEnd.slice(8, 10));
  const periodLabel = `${year}년 1월 1일 — ${year}년 ${endMonth}월 ${endDay}일`;

  // KST is UTC+09:00 with no DST; convert KST day boundaries into UTC DATETIME strings
  const kstOffsetMs = 9 * 60 * 60 * 1000;
  const startUtcMs = Date.UTC(year, 0, 1, 0, 0, 0) - kstOffsetMs;
  const endYear = Number(periodEnd.slice(0, 4));
  const endNextDayUtcMs = Date.UTC(endYear, endMonth - 1, endDay + 1, 0, 0, 0) - kstOffsetMs;

  return {
    year,
    currentKstYear,
    kstToday,
    isCurrentYear,
    periodStart,
    periodEnd,
    periodLabel,
    utcStart: formatUtcDateTime(startUtcMs),
    utcEndExclusive: formatUtcDateTime(endNextDayUtcMs),
  };
}

export interface RawActivityRecord {
  isbn13: string;
  activityDate: string; // YYYY-MM-DD (KST)
  sourceType: 'loan' | 'manual';
}

export interface ComputedActivityMetrics {
  loanRecords: number;
  manualReadingRecords: number;
  totalRecords: number;
  uniqueIsbns: string[];
  uniqueBooks: number;
  uniqueActivities: number;
  activeDays: number;
  firstActivityDate: string | null;
  lastActivityDate: string | null;
  monthlyActivity: WrappedMonthlyActivityItem[];
  maxMonthlyActivityCount: number;
  mostActiveMonth: number | null;
  mostActiveMonths: number[];
  mostActiveMonthLabel: string | null;
  perBookMap: Map<
    string,
    {
      isbn13: string;
      loanCount: number;
      manualCount: number;
      activityDates: string[];
      lastActivityDate: string;
    }
  >;
}

export function computeActivityStatsFromRows(
  loanRows: { isbn13: string; activityDate: string }[],
  manualRows: { isbn13: string; activityDate: string }[],
  periodStart: string,
  periodEnd: string
): ComputedActivityMetrics {
  const validLoans = loanRows.filter(
    (r) =>
      typeof r.isbn13 === 'string' &&
      r.isbn13.length > 0 &&
      r.activityDate >= periodStart &&
      r.activityDate <= periodEnd
  );
  const validManuals = manualRows.filter(
    (r) =>
      typeof r.isbn13 === 'string' &&
      r.isbn13.length > 0 &&
      r.activityDate >= periodStart &&
      r.activityDate <= periodEnd
  );

  const uniqueIsbnSet = new Set<string>();
  const uniqueActivitySet = new Set<string>();
  const activeDaySet = new Set<string>();

  const monthlyLoanCounts = new Array<number>(12).fill(0);
  const monthlyManualCounts = new Array<number>(12).fill(0);
  const monthlyUniqueActivities = Array.from({ length: 12 }, () => new Set<string>());
  const monthlyUniqueBooks = Array.from({ length: 12 }, () => new Set<string>());

  const perBookState = new Map<
    string,
    {
      isbn13: string;
      loanCount: number;
      manualCount: number;
      activityDateSet: Set<string>;
      lastActivityDate: string;
    }
  >();

  let firstActivityDate: string | null = null;
  let lastActivityDate: string | null = null;

  const consumeRecord = (rec: RawActivityRecord) => {
    const monthNum = Number(rec.activityDate.slice(5, 7));
    if (!Number.isInteger(monthNum) || monthNum < 1 || monthNum > 12) return;
    const mIdx = monthNum - 1;

    uniqueIsbnSet.add(rec.isbn13);
    const activityKey = `${rec.isbn13}::${rec.activityDate}`;
    uniqueActivitySet.add(activityKey);
    activeDaySet.add(rec.activityDate);

    if (rec.sourceType === 'loan') {
      monthlyLoanCounts[mIdx] += 1;
    } else {
      monthlyManualCounts[mIdx] += 1;
    }
    monthlyUniqueActivities[mIdx].add(activityKey);
    monthlyUniqueBooks[mIdx].add(rec.isbn13);

    if (firstActivityDate === null || rec.activityDate < firstActivityDate) {
      firstActivityDate = rec.activityDate;
    }
    if (lastActivityDate === null || rec.activityDate > lastActivityDate) {
      lastActivityDate = rec.activityDate;
    }

    const existing = perBookState.get(rec.isbn13) ?? {
      isbn13: rec.isbn13,
      loanCount: 0,
      manualCount: 0,
      activityDateSet: new Set<string>(),
      lastActivityDate: rec.activityDate,
    };
    if (rec.sourceType === 'loan') {
      existing.loanCount += 1;
    } else {
      existing.manualCount += 1;
    }
    existing.activityDateSet.add(rec.activityDate);
    if (rec.activityDate > existing.lastActivityDate) {
      existing.lastActivityDate = rec.activityDate;
    }
    perBookState.set(rec.isbn13, existing);
  };

  for (const row of validLoans) {
    consumeRecord({ isbn13: row.isbn13, activityDate: row.activityDate, sourceType: 'loan' });
  }
  for (const row of validManuals) {
    consumeRecord({ isbn13: row.isbn13, activityDate: row.activityDate, sourceType: 'manual' });
  }

  const monthlyActivity: WrappedMonthlyActivityItem[] = Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    const loanCount = monthlyLoanCounts[idx];
    const manualCount = monthlyManualCounts[idx];
    return {
      month,
      label: `${month}월`,
      activityCount: monthlyUniqueActivities[idx].size,
      rawRecordCount: loanCount + manualCount,
      loanCount,
      manualCount,
      uniqueBooks: monthlyUniqueBooks[idx].size,
    };
  });

  const maxMonthlyActivityCount = monthlyActivity.reduce(
    (acc, item) => Math.max(acc, item.activityCount),
    0
  );

  let mostActiveMonths: number[] = [];
  let mostActiveMonth: number | null = null;
  let mostActiveMonthLabel: string | null = null;

  if (maxMonthlyActivityCount > 0) {
    const topMonths = monthlyActivity.filter(
      (item) => item.activityCount === maxMonthlyActivityCount
    );
    mostActiveMonths = topMonths.map((item) => item.month);
    const primary = [...topMonths].sort(
      (a, b) => b.rawRecordCount - a.rawRecordCount || a.month - b.month
    )[0];
    mostActiveMonth = primary.month;
    mostActiveMonthLabel =
      mostActiveMonths.length === 1
        ? `${mostActiveMonths[0]}월`
        : `${mostActiveMonths.map((m) => `${m}월`).join(' · ')} (공동 1위)`;
  }

  const perBookMap = new Map<
    string,
    {
      isbn13: string;
      loanCount: number;
      manualCount: number;
      activityDates: string[];
      lastActivityDate: string;
    }
  >();

  for (const [isbn13, state] of perBookState.entries()) {
    perBookMap.set(isbn13, {
      isbn13,
      loanCount: state.loanCount,
      manualCount: state.manualCount,
      activityDates: Array.from(state.activityDateSet).sort((a, b) => a.localeCompare(b)),
      lastActivityDate: state.lastActivityDate,
    });
  }

  return {
    loanRecords: validLoans.length,
    manualReadingRecords: validManuals.length,
    totalRecords: validLoans.length + validManuals.length,
    uniqueIsbns: Array.from(uniqueIsbnSet),
    uniqueBooks: uniqueIsbnSet.size,
    uniqueActivities: uniqueActivitySet.size,
    activeDays: activeDaySet.size,
    firstActivityDate,
    lastActivityDate,
    monthlyActivity,
    maxMonthlyActivityCount,
    mostActiveMonth,
    mostActiveMonths,
    mostActiveMonthLabel,
    perBookMap,
  };
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function computeGenreStats(books: ApiBook[]): ApiWrappedSummaryResponse['genres'] {
  const denominatorBooks = books.length;
  const counts = new Map<string, { code: UiKdcCode; name: string; color: string; count: number }>();
  let uncategorizedCount = 0;

  for (const book of books) {
    const rawDigit = book.kdcRawCode?.trim().charAt(0) ?? '';
    const meta = rawDigit ? KDC_UI_META[rawDigit] : undefined;
    if (!meta) {
      uncategorizedCount += 1;
      continue;
    }
    const existing = counts.get(rawDigit);
    counts.set(rawDigit, {
      code: meta.uiCode,
      name: book.kdcName?.trim() || meta.defaultName,
      color: meta.color,
      count: (existing?.count ?? 0) + 1,
    });
  }

  const categories: WrappedGenreCategoryStat[] = Array.from(counts.entries())
    .map(([dbCode, val]) => ({
      dbCode,
      code: val.code,
      name: val.name,
      color: val.color,
      uniqueBookCount: val.count,
      percentage: denominatorBooks > 0 ? round1((val.count / denominatorBooks) * 100) : 0,
    }))
    .sort((a, b) => b.uniqueBookCount - a.uniqueBookCount || a.code.localeCompare(b.code));

  const categorizedCount = denominatorBooks - uncategorizedCount;
  const uncategorizedPercentage =
    denominatorBooks > 0 ? round1((uncategorizedCount / denominatorBooks) * 100) : 0;

  return {
    categories,
    topGenre: categories[0] ?? null,
    uncategorizedCount,
    uncategorizedPercentage,
    categorizedCount,
    denominatorBooks,
    ratioDenominatorNote:
      uncategorizedCount > 0
        ? `전체 이용 고유 도서(${denominatorBooks}권) 기준 비중 (미분류 ${uncategorizedCount}권 포함)`
        : `전체 이용 고유 도서(${denominatorBooks}권) 기준 비중`,
  };
}

export function computeAuthorStats(books: ApiBook[]): ApiWrappedSummaryResponse['authors'] {
  const authorBuckets = new Map<
    number,
    {
      canonicalAuthorId: number;
      authorName: string;
      identityStatus: 'verified' | 'uncertain' | 'original';
      isbnSet: Set<string>;
    }
  >();

  let booksWithEligibleAuthorCount = 0;
  let booksWithoutEligibleAuthorCount = 0;

  for (const book of books) {
    const eligibleAuthors = book.authors.filter((a) =>
      (ELIGIBLE_WRAPPED_AUTHOR_ROLES as readonly string[]).includes(a.role.trim())
    );

    if (eligibleAuthors.length === 0) {
      booksWithoutEligibleAuthorCount += 1;
      continue;
    }
    booksWithEligibleAuthorCount += 1;

    const seenCanonicalIdsForBook = new Set<number>();
    for (const author of eligibleAuthors) {
      const isVerified =
        author.identityStatus === 'verified' && typeof author.canonicalAuthorId === 'number';
      const canonicalAuthorId = isVerified ? author.canonicalAuthorId! : author.authorId;
      if (seenCanonicalIdsForBook.has(canonicalAuthorId)) {
        continue;
      }
      seenCanonicalIdsForBook.add(canonicalAuthorId);

      const authorName =
        isVerified && author.canonicalName ? author.canonicalName : author.name;
      const status =
        author.identityStatus === 'verified'
          ? 'verified'
          : author.identityStatus === 'uncertain'
            ? 'uncertain'
            : 'original';

      const existing = authorBuckets.get(canonicalAuthorId);
      if (existing) {
        existing.isbnSet.add(book.isbn);
      } else {
        authorBuckets.set(canonicalAuthorId, {
          canonicalAuthorId,
          authorName,
          identityStatus: status,
          isbnSet: new Set([book.isbn]),
        });
      }
    }
  }

  const allStats: WrappedAuthorStat[] = Array.from(authorBuckets.values())
    .map((bucket) => ({
      canonicalAuthorId: bucket.canonicalAuthorId,
      authorName: bucket.authorName,
      identityStatus: bucket.identityStatus,
      uniqueBookCount: bucket.isbnSet.size,
      representativeColor:
        AUTHOR_FALLBACK_COLORS[
          Math.abs(bucket.canonicalAuthorId) % AUTHOR_FALLBACK_COLORS.length
        ],
    }))
    .sort(
      (a, b) =>
        b.uniqueBookCount - a.uniqueBookCount ||
        a.canonicalAuthorId - b.canonicalAuthorId
    );

  const topAuthors = allStats.slice(0, 5);

  let authorNotice: string | null = null;
  if (books.length > 0 && allStats.length === 0) {
    authorNotice =
      '이용 도서에 지은이·원작자 역할의 저자 정보가 없어 작가 순위를 산출하지 않았습니다. (옮긴이·그림·감수 제외)';
  } else if (booksWithoutEligibleAuthorCount > 0) {
    authorNotice = `이용 도서 ${books.length}권 중 ${booksWithoutEligibleAuthorCount}권은 지은이·원작자 정보가 없거나 번역·그림 참여자만 등록되어 작가 통계에서 제외되었습니다.`;
  }

  return {
    topAuthors,
    topAuthor: topAuthors[0] ?? null,
    eligibleAuthorCount: allStats.length,
    booksWithEligibleAuthorCount,
    booksWithoutEligibleAuthorCount,
    eligibleRoles: ['지은이', '원작'],
    authorityControlApplied: true,
    authorNotice,
  };
}

export function computeMemberRankFromCounts(
  targetMemberId: number,
  memberBookCounts: { memberId: number; uniqueBooks: number }[],
  options?: {
    isAdminMember?: boolean;
    excludedAdminMemberIds?: ReadonlySet<number>;
  }
): ApiWrappedSummaryResponse['ranking'] {
  const excludedAdminIds = options?.excludedAdminMemberIds;
  const activeParticipants = memberBookCounts.filter(
    (item) => item.uniqueBooks > 0 && !(excludedAdminIds?.has(item.memberId))
  );
  const participantCount = activeParticipants.length;

  const targetEntry = activeParticipants.find((item) => item.memberId === targetMemberId);
  const averageBooks =
    participantCount > 0
      ? round1(
          activeParticipants.reduce((sum, item) => sum + item.uniqueBooks, 0) / participantCount
        )
      : null;

  const isTargetExcludedAdmin =
    Boolean(options?.isAdminMember) || Boolean(excludedAdminIds?.has(targetMemberId));

  if (isTargetExcludedAdmin) {
    return {
      readingRank: null,
      participantCount,
      topPercentage: null,
      averageBooks,
      isRanked: false,
      rankLabel:
        participantCount > 0
          ? `사서·관리자 계정은 일반 이용자 독서 순위 산정 대상에서 제외됩니다 (일반 활동 회원 ${participantCount.toLocaleString()}명)`
          : '사서·관리자 계정은 일반 이용자 독서 순위 산정 대상에서 제외됩니다',
      comparisonPopulationType: 'active_all_members_in_period',
      isDemoComparison: true,
      tieRuleNote: '동점자 동일 순위(RANK) 기준 · 관리자(admin_members) 제외 활동 회원 대상 비교',
    };
  }

  if (!targetEntry || participantCount === 0) {
    return {
      readingRank: null,
      participantCount,
      topPercentage: null,
      averageBooks,
      isRanked: false,
      rankLabel:
        participantCount > 0
          ? `해당 기간 독서 기록이 없어 순위가 산정되지 않았습니다 (활동 회원 ${participantCount}명)`
          : '해당 기간 활동 회원 데이터가 없습니다',
      comparisonPopulationType: 'active_all_members_in_period',
      isDemoComparison: true,
      tieRuleNote: '동점자 동일 순위(RANK) 기준 · 관리자(admin_members) 제외 활동 회원 대상 비교',
    };
  }

  const higherCount = activeParticipants.filter(
    (item) => item.uniqueBooks > targetEntry.uniqueBooks
  ).length;
  const readingRank = 1 + higherCount;
  const topPercentage = Math.min(
    100,
    Math.max(0.01, round2((readingRank / participantCount) * 100))
  );

  return {
    readingRank,
    participantCount,
    topPercentage,
    averageBooks,
    isRanked: true,
    rankLabel: `활동 회원 ${participantCount.toLocaleString()}명 중 ${readingRank}위 (상위 ${topPercentage}%)`,
    comparisonPopulationType: 'active_all_members_in_period',
    isDemoComparison: true,
    tieRuleNote: '동점자 동일 순위(RANK) 기준 · 시연용 가상 회원 코호트 포함, 관리자 제외 비교',
  };
}

export function computeReadingAgeStats(params: {
  books: ApiBook[];
  actualAgeGroup: string | null;
  cohortAverages: WrappedCohortAgeAverage[];
  currentKstYear: number;
  minSampleThreshold?: number;
}): ApiWrappedSummaryResponse['readingAge'] {
  const {
    books,
    actualAgeGroup,
    cohortAverages,
    currentKstYear,
    minSampleThreshold = MIN_READING_AGE_SAMPLE_BOOKS,
  } = params;

  const validPubYears = books
    .map((b) => b.publishYear)
    .filter(
      (y): y is number =>
        typeof y === 'number' && Number.isInteger(y) && y >= 1800 && y <= currentKstYear
    );

  const validPublicationYearCount = validPubYears.length;
  const missingPublicationYearCount = Math.max(0, books.length - validPublicationYearCount);
  const averagePublicationYear =
    validPublicationYearCount > 0
      ? round1(validPubYears.reduce((sum, y) => sum + y, 0) / validPublicationYearCount)
      : null;

  const disclaimer =
    '이용 도서의 평균 발행연도를 시연용 가상 회원 연령대 코호트의 평균 발행연도와 비교한 참고 지표입니다. 실제 생물학적 연령이나 독해 수준을 평가하지 않습니다.';

  if (books.length === 0) {
    return {
      actualAgeGroup,
      readingAgeGroup: null,
      averagePublicationYear: null,
      validPublicationYearCount: 0,
      missingPublicationYearCount: 0,
      cohortAveragePublicationYear: null,
      cohortMemberCount: 0,
      publicationYearDifference: null,
      ageGroupCohortAverages: cohortAverages,
      minSampleThreshold,
      insufficientReason: '해당 연도의 독서 기록이 없어 독서 연령대를 산출할 수 없습니다.',
      readingAgeComment: '독서 기록이 등록되면 발행연도 분포 기반 독서 연령대를 확인할 수 있습니다.',
      disclaimer,
    };
  }

  if (validPublicationYearCount < minSampleThreshold || averagePublicationYear === null) {
    return {
      actualAgeGroup,
      readingAgeGroup: null,
      averagePublicationYear,
      validPublicationYearCount,
      missingPublicationYearCount,
      cohortAveragePublicationYear: null,
      cohortMemberCount: 0,
      publicationYearDifference: null,
      ageGroupCohortAverages: cohortAverages,
      minSampleThreshold,
      insufficientReason: `발행연도 정보가 있는 이용 도서가 ${validPublicationYearCount}권으로 최소 기준(${minSampleThreshold}권)보다 적어 독서 연령대 비교를 생략했습니다.`,
      readingAgeComment:
        averagePublicationYear !== null
          ? `현재 유효 발행연도 표본(${validPublicationYearCount}권)의 평균은 ${averagePublicationYear}년입니다. 최소 ${minSampleThreshold}권 이상 기록 시 연령대 비교 결과를 제공합니다.`
          : `이용 도서에 유효한 발행연도 정보가 부족하여 평균 발행연도를 산출할 수 없습니다.`,
      disclaimer,
    };
  }

  if (cohortAverages.length === 0) {
    return {
      actualAgeGroup,
      readingAgeGroup: null,
      averagePublicationYear,
      validPublicationYearCount,
      missingPublicationYearCount,
      cohortAveragePublicationYear: null,
      cohortMemberCount: 0,
      publicationYearDifference: null,
      ageGroupCohortAverages: [],
      minSampleThreshold,
      insufficientReason:
        '해당 연도의 비교 대상 코호트(가상 회원 연령대별 평균 발행연도) 데이터가 없어 독서 연령대를 산출하지 않았습니다.',
      readingAgeComment: `이용하신 도서의 평균 발행연도는 ${averagePublicationYear}년입니다.`,
      disclaimer,
    };
  }

  const rankedCohorts = [...cohortAverages].sort((a, b) => {
    const diffA = Math.abs(a.cohortAveragePublicationYear - averagePublicationYear);
    const diffB = Math.abs(b.cohortAveragePublicationYear - averagePublicationYear);
    if (Math.abs(diffA - diffB) > 0.0001) return diffA - diffB;
    if (b.memberCount !== a.memberCount) return b.memberCount - a.memberCount;
    if (actualAgeGroup) {
      if (a.ageGroup === actualAgeGroup && b.ageGroup !== actualAgeGroup) return -1;
      if (b.ageGroup === actualAgeGroup && a.ageGroup !== actualAgeGroup) return 1;
    }
    return a.ageGroup.localeCompare(b.ageGroup, 'ko');
  });

  const bestMatch = rankedCohorts[0];
  const diff = round2(Math.abs(averagePublicationYear - bestMatch.cohortAveragePublicationYear));
  const eraPhrase =
    averagePublicationYear >= 2015
      ? '최신 출간작과 동시대 화제작 중심의 트렌디한 독서 감각입니다.'
      : averagePublicationYear >= 2008
        ? '동시대 스테디셀러와 현대 교양서를 균형 있게 읽는 폭넓은 독서 스펙트럼입니다.'
        : '시간이 지나도 가치가 남는 고전과 깊이 있는 구간 도서를 선호하는 차분한 독서 취향입니다.';

  return {
    actualAgeGroup,
    readingAgeGroup: bestMatch.ageGroup,
    averagePublicationYear,
    validPublicationYearCount,
    missingPublicationYearCount,
    cohortAveragePublicationYear: bestMatch.cohortAveragePublicationYear,
    cohortMemberCount: bestMatch.memberCount,
    publicationYearDifference: diff,
    ageGroupCohortAverages: cohortAverages,
    minSampleThreshold,
    insufficientReason: null,
    readingAgeComment: `이용하신 도서(${validPublicationYearCount}권 기준)의 평균 발행연도는 ${averagePublicationYear}년으로, 코호트 중 '${bestMatch.ageGroup}' 평균(${bestMatch.cohortAveragePublicationYear}년)과 가장 가깝습니다. ${eraPhrase}`,
    disclaimer,
  };
}

export function deriveRuleBasedReadingType(params: {
  uniqueBooks: number;
  genres: ApiWrappedSummaryResponse['genres'];
  authors: ApiWrappedSummaryResponse['authors'];
  monthlyActivity: WrappedMonthlyActivityItem[];
}): WrappedReadingType | null {
  const { uniqueBooks, genres, authors, monthlyActivity } = params;
  if (uniqueBooks === 0) return null;

  const topGenre = genres.topGenre;
  const distinctGenreCount = genres.categories.length;
  const dominantGenreShare = topGenre ? round2(topGenre.uniqueBookCount / uniqueBooks) : 0;

  const topAuthor = authors.topAuthor;
  const topAuthorBookCount = topAuthor?.uniqueBookCount ?? 0;
  const topAuthorShare = topAuthor ? round2(topAuthorBookCount / uniqueBooks) : 0;

  const activeMonthsCount = monthlyActivity.filter((m) => m.activityCount > 0).length;
  const isStarter = uniqueBooks < 3;

  const basis = {
    dominantGenreCode: topGenre?.code ?? null,
    dominantGenreName: topGenre?.name ?? null,
    dominantGenreShare,
    distinctGenreCount,
    topAuthorName: topAuthor?.authorName ?? null,
    topAuthorBookCount,
    topAuthorShare,
    activeMonthsCount,
    isStarter,
  };

  if (isStarter) {
    return {
      code: 'starter',
      title: '독서 여정을 여는 새싹 독서가',
      description:
        '올해 첫 책들을 만나며 나만의 독서 기록을 차곡차곡 시작했습니다. 한 권 한 권의 기록이 모여 고유한 취향 지도가 됩니다.',
      criteriaSummary: `분류 기준: 연간 고유 도서 ${uniqueBooks}권 (초기 탐색 단계, 3권 미만)`,
      basis,
    };
  }

  if (topAuthor && topAuthorBookCount >= 2 && topAuthorShare >= 0.25) {
    return {
      code: 'author_devotee',
      title: '한 작가의 세계를 깊이 파고드는 애독가',
      description: `${topAuthor.authorName} 작가의 작품 ${topAuthorBookCount}권을 비롯해 좋아하는 작가의 문장과 사유를 깊이 있게 따라갔습니다.`,
      criteriaSummary: `분류 기준: 최다 작가(${topAuthor.authorName}) 비중 ${(topAuthorShare * 100).toFixed(0)}% (2권 이상 · 25% 이상)`,
      basis,
    };
  }

  if (topGenre && dominantGenreShare >= 0.6) {
    const genreTitles: Partial<Record<UiKdcCode, { title: string; desc: string }>> = {
      '800': {
        title: '문학의 서사 속에 머무는 이야기 수집가',
        desc: '소설·시·에세이 등 문학 작품에 높은 비중을 두며 인물의 감정과 이야기의 결을 깊이 음미했습니다.',
      },
      '400': {
        title: '자연과 세상의 원리를 탐구하는 탐험가',
        desc: '자연과학 분야 도서를 중심으로 세상의 작동 원리와 과학적 통찰을 꾸준히 탐구했습니다.',
      },
      '500': {
        title: '미래 기술과 실용 지식을 여는 설계자',
        desc: '기술과학과 실용 분야 도서를 집중적으로 탐색하며 새로운 도구와 방법론을 익혔습니다.',
      },
      '300': {
        title: '사회와 시대의 맥락을 읽는 통찰형 독서가',
        desc: '사회·경제·정치의 흐름을 짚는 사회과학 도서를 통해 공동체와 시대를 입체적으로 바라봤습니다.',
      },
      '900': {
        title: '시간의 흐름에서 지혜를 찾는 역사 탐구가',
        desc: '역사와 인물의 궤적을 따라가며 과거와 현재를 잇는 깊이 있는 독서를 이어갔습니다.',
      },
      '100': {
        title: '내면과 본질을 성찰하는 사유형 독서가',
        desc: '철학·심리 분야 책을 가까이하며 삶과 생각의 근본적인 질문을 붙들었습니다.',
      },
    };
    const preset = genreTitles[topGenre.code];
    return {
      code: `genre_specialist_${topGenre.code}`,
      title: preset?.title ?? `${topGenre.name} 분야에 깊이 몰입한 집중형 독서가`,
      description:
        preset?.desc ??
        `${topGenre.code} ${topGenre.name} 분야 도서가 전체 이용 도서의 ${topGenre.percentage}%를 차지하며 뚜렷한 관심사를 보여주었습니다.`,
      criteriaSummary: `분류 기준: 주력 분야(${topGenre.code} ${topGenre.name}) 비중 ${topGenre.percentage}% (60% 이상)`,
      basis,
    };
  }

  if (distinctGenreCount >= 4 && dominantGenreShare < 0.45) {
    return {
      code: 'omnivore',
      title: '장르의 경계를 넘나드는 올라운더 탐험가',
      description: `${distinctGenreCount}개 KDC 분야를 고루 넘나들며 편식 없이 새로운 지식과 이야기를 폭넓게 흡수했습니다.`,
      criteriaSummary: `분류 기준: ${distinctGenreCount}개 분야 탐색 · 단일 분야 쏠림 ${(dominantGenreShare * 100).toFixed(0)}% (45% 미만)`,
      basis,
    };
  }

  if (activeMonthsCount >= 6) {
    return {
      code: 'steady_reader',
      title: '사계절 내내 책장을 넘기는 꾸준한 독서가',
      description: `올해 ${activeMonthsCount}개월 동안 멈추지 않고 도서관과 책장을 오가며 일상의 독서 루틴을 단단히 지켰습니다.`,
      criteriaSummary: `분류 기준: 연간 활동 월수 ${activeMonthsCount}개월 (6개월 이상 꾸준한 기록)`,
      basis,
    };
  }

  return {
    code: 'balanced_reader',
    title: '취향의 균형을 맞춰가는 성장형 독서가',
    description:
      topGenre
        ? `${topGenre.code} ${topGenre.name} 분야를 중심으로 ${distinctGenreCount}개 분야를 오가며 균형 잡힌 독서 생활을 이어갔습니다.`
        : '관심 분야를 넓혀가며 자신만의 속도로 독서 경험을 쌓아갔습니다.',
    criteriaSummary: `분류 기준: ${distinctGenreCount}개 분야 탐색 · 활동 ${activeMonthsCount}개월`,
    basis,
  };
}

interface MemberProfileRow extends RowDataPacket {
  member_id: number;
  nickname: string;
  age_group: string | null;
  is_admin_member: number;
}

interface YearLoanRow extends RowDataPacket {
  isbn13: string;
  activity_date: string;
}

interface YearReadingLogRow extends RowDataPacket {
  isbn13: string;
  activity_date: string;
}

interface MemberBookCountRow extends RowDataPacket {
  member_id: number;
  unique_books: number;
}

interface CohortAgeRow extends RowDataPacket {
  age_group: string;
  avg_pub_year: number | string;
  member_count: number;
  book_sample_count: number;
}

interface CountRow extends RowDataPacket {
  total: number;
}

interface AvailableYearRow extends RowDataPacket {
  y: number;
}

async function fetchBooksByIsbnsBatch(isbns: string[]): Promise<ApiBook[]> {
  if (isbns.length === 0) return [];
  const pool = getDbPool();
  const booksOut: ApiBook[] = [];
  const chunkSize = 400;

  for (let i = 0; i < isbns.length; i += chunkSize) {
    const chunk = isbns.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => '?').join(', ');
    const [rows] = await pool.query<BookJoinedRow[]>(
      `SELECT b.isbn13,
              b.title,
              b.publisher,
              b.pub_year,
              b.kdc_code,
              km.kdc_name,
              NULL AS kdc_detail,
              bp.copy_count,
              COALESCE(bp.total_loans, 0) AS total_loans
       FROM books b
       LEFT JOIN kdc_main km ON km.kdc_code = b.kdc_code
       LEFT JOIN book_popularity bp ON bp.isbn13 = b.isbn13
       WHERE b.isbn13 IN (${placeholders})`,
      chunk
    );
    const hydrated = await hydrateBooksWithAuthors(rows);
    booksOut.push(...hydrated);
  }

  return booksOut;
}

export async function getMemberWrappedSummary(
  memberId: number,
  yearInput?: unknown
): Promise<ApiWrappedSummaryResponse> {
  const pool = getDbPool();
  const kstToday = getKstTodayString();
  const currentKstYear = Number(kstToday.slice(0, 4));
  const year = validateWrappedYearParam(yearInput, currentKstYear);
  const bounds = buildWrappedPeriodBounds(year, kstToday);

  const [memberRows] = await pool.query<MemberProfileRow[]>(
    `SELECT m.member_id,
            m.nickname,
            m.age_group,
            CASE WHEN am.member_id IS NOT NULL THEN 1 ELSE 0 END AS is_admin_member
     FROM members m
     LEFT JOIN admin_members am ON am.member_id = m.member_id
     WHERE m.member_id = ?
     LIMIT 1`,
    [memberId]
  );

  const memberRow = memberRows[0];
  if (!memberRow) {
    throw new WrappedServiceError(
      404,
      'MEMBER_NOT_FOUND',
      '회원 정보를 찾을 수 없습니다.',
      '조회 결과 없음'
    );
  }

  const [
    [availableYearRows],
    [loanRows],
    [readingLogRows],
    [cohortBookCountRows],
    [cohortAgeRows],
    [librariesYearRows],
    [librariesTotalRows],
    [libraryBooksYearRows],
    [librarySavesYearRows],
    [communitiesYearRows],
    [postsYearRows],
    [commentsYearRows],
    [postLikesYearRows],
  ] = await Promise.all([
    pool.query<AvailableYearRow[]>(
      `SELECT DISTINCT y
       FROM (
         SELECT YEAR(loan_date) AS y FROM loans WHERE member_id = ? AND loan_date <= ?
         UNION
         SELECT YEAR(reading_date) AS y FROM reading_logs WHERE member_id = ? AND reading_date <= ?
       ) yrs
       WHERE y >= ? AND y <= ?
       ORDER BY y DESC`,
      [memberId, kstToday, memberId, kstToday, WRAPPED_MIN_YEAR, currentKstYear]
    ),
    pool.query<YearLoanRow[]>(
      `SELECT isbn13,
              DATE_FORMAT(loan_date, '%Y-%m-%d') AS activity_date
       FROM loans
       WHERE member_id = ?
         AND loan_date >= ?
         AND loan_date <= ?
       ORDER BY loan_date ASC, loan_id ASC`,
      [memberId, bounds.periodStart, bounds.periodEnd]
    ),
    pool.query<YearReadingLogRow[]>(
      `SELECT isbn13,
              DATE_FORMAT(reading_date, '%Y-%m-%d') AS activity_date
       FROM reading_logs
       WHERE member_id = ?
         AND reading_date >= ?
         AND reading_date <= ?
       ORDER BY reading_date ASC, reading_id ASC`,
      [memberId, bounds.periodStart, bounds.periodEnd]
    ),
    pool.query<MemberBookCountRow[]>(
      `SELECT t.member_id, COUNT(DISTINCT t.isbn13) AS unique_books
       FROM (
         SELECT member_id, isbn13
         FROM loans
         WHERE loan_date >= ? AND loan_date <= ?
         UNION ALL
         SELECT member_id, isbn13
         FROM reading_logs
         WHERE reading_date >= ? AND reading_date <= ?
       ) t
       WHERE NOT EXISTS (
         SELECT 1 FROM admin_members am WHERE am.member_id = t.member_id
       )
       GROUP BY t.member_id`,
      [bounds.periodStart, bounds.periodEnd, bounds.periodStart, bounds.periodEnd]
    ),
    pool.query<CohortAgeRow[]>(
      `SELECT m.age_group,
              ROUND(AVG(distinct_books.pub_year), 2) AS avg_pub_year,
              COUNT(DISTINCT distinct_books.member_id) AS member_count,
              COUNT(*) AS book_sample_count
       FROM (
         SELECT DISTINCT u.member_id, u.isbn13, b.pub_year
         FROM (
           SELECT member_id, isbn13
           FROM loans
           WHERE loan_date >= ? AND loan_date <= ?
           UNION ALL
           SELECT member_id, isbn13
           FROM reading_logs
           WHERE reading_date >= ? AND reading_date <= ?
         ) u
         INNER JOIN members m2 ON m2.member_id = u.member_id
         LEFT JOIN member_accounts ma ON ma.member_id = m2.member_id
         INNER JOIN books b ON b.isbn13 = u.isbn13
         WHERE ma.member_id IS NULL
           AND m2.member_id <> ?
           AND b.pub_year IS NOT NULL
           AND b.pub_year BETWEEN 1800 AND ?
       ) distinct_books
       INNER JOIN members m ON m.member_id = distinct_books.member_id
       WHERE m.age_group IS NOT NULL AND m.age_group <> ''
       GROUP BY m.age_group
       ORDER BY FIELD(m.age_group, '10대', '20대', '30대', '40대', '50대', '50대 이상', '60대 이상'), m.age_group ASC`,
      [
        bounds.periodStart,
        bounds.periodEnd,
        bounds.periodStart,
        bounds.periodEnd,
        memberId,
        currentKstYear,
      ]
    ),
    pool.query<CountRow[]>(
      `SELECT COUNT(*) AS total
       FROM libraries
       WHERE member_id = ? AND created_at >= ? AND created_at < ?`,
      [memberId, bounds.utcStart, bounds.utcEndExclusive]
    ),
    pool.query<CountRow[]>(
      `SELECT COUNT(*) AS total FROM libraries WHERE member_id = ?`,
      [memberId]
    ),
    pool.query<CountRow[]>(
      `SELECT COUNT(*) AS total
       FROM library_books lb
       INNER JOIN libraries l ON l.library_id = lb.library_id
       WHERE l.member_id = ? AND lb.added_at >= ? AND lb.added_at < ?`,
      [memberId, bounds.utcStart, bounds.utcEndExclusive]
    ),
    pool.query<CountRow[]>(
      `SELECT COUNT(*) AS total
       FROM library_saves
       WHERE member_id = ? AND saved_at >= ? AND saved_at < ?`,
      [memberId, bounds.utcStart, bounds.utcEndExclusive]
    ),
    pool.query<CountRow[]>(
      `SELECT COUNT(*) AS total
       FROM community_members
       WHERE member_id = ? AND joined_at >= ? AND joined_at < ?`,
      [memberId, bounds.utcStart, bounds.utcEndExclusive]
    ),
    pool.query<CountRow[]>(
      `SELECT COUNT(*) AS total
       FROM posts
       WHERE member_id = ? AND created_at >= ? AND created_at < ?`,
      [memberId, bounds.utcStart, bounds.utcEndExclusive]
    ),
    pool.query<CountRow[]>(
      `SELECT COUNT(*) AS total
       FROM comments
       WHERE member_id = ? AND created_at >= ? AND created_at < ?`,
      [memberId, bounds.utcStart, bounds.utcEndExclusive]
    ),
    pool.query<CountRow[]>(
      `SELECT COUNT(*) AS total
       FROM post_likes
       WHERE member_id = ? AND liked_at >= ? AND liked_at < ?`,
      [memberId, bounds.utcStart, bounds.utcEndExclusive]
    ),
  ]);

  const yearSet = new Set<number>([currentKstYear, year]);
  for (const row of availableYearRows) {
    const y = Number(row.y);
    if (Number.isInteger(y) && y >= WRAPPED_MIN_YEAR && y <= currentKstYear) {
      yearSet.add(y);
    }
  }
  const availableYears = Array.from(yearSet).sort((a, b) => b - a);

  const activity = computeActivityStatsFromRows(
    loanRows.map((r) => ({ isbn13: r.isbn13, activityDate: r.activity_date })),
    readingLogRows.map((r) => ({ isbn13: r.isbn13, activityDate: r.activity_date })),
    bounds.periodStart,
    bounds.periodEnd
  );

  const books = await fetchBooksByIsbnsBatch(activity.uniqueIsbns);
  const bookByIsbn = new Map<string, ApiBook>(books.map((b) => [b.isbn, b]));

  const genres = computeGenreStats(books);
  const authors = computeAuthorStats(books);

  const isAdminMember = Number(memberRow.is_admin_member ?? 0) === 1;
  const ranking = computeMemberRankFromCounts(
    memberId,
    cohortBookCountRows.map((r) => ({
      memberId: Number(r.member_id),
      uniqueBooks: Number(r.unique_books ?? 0),
    })),
    { isAdminMember }
  );

  const ageGroupCohortAverages: WrappedCohortAgeAverage[] = cohortAgeRows
    .map((r) => ({
      ageGroup: String(r.age_group).trim(),
      cohortAveragePublicationYear: Number(Number(r.avg_pub_year).toFixed(2)),
      memberCount: Number(r.member_count ?? 0),
      bookSampleCount: Number(r.book_sample_count ?? 0),
    }))
    .filter((item) => Number.isFinite(item.cohortAveragePublicationYear) && item.memberCount > 0);

  const readingAge = computeReadingAgeStats({
    books,
    actualAgeGroup: memberRow.age_group?.trim() || null,
    cohortAverages: ageGroupCohortAverages,
    currentKstYear,
  });

  const repeatedItems: WrappedRepeatedBookItem[] = [];
  const annualBooks: WrappedAnnualBookItem[] = [];

  for (const [isbn13, info] of activity.perBookMap.entries()) {
    const book = bookByIsbn.get(isbn13);
    const eligibleAuthorNames = book
      ? book.authors
          .filter((a) =>
            (ELIGIBLE_WRAPPED_AUTHOR_ROLES as readonly string[]).includes(a.role.trim())
          )
          .map((a) =>
            a.identityStatus === 'verified' && a.canonicalName ? a.canonicalName : a.name
          )
      : [];
    const fallbackAuthorNames = book ? book.authors.map((a) => a.name) : [];
    const displayAuthorNames =
      eligibleAuthorNames.length > 0 ? eligibleAuthorNames : fallbackAuthorNames;

    const activityCount = info.activityDates.length;
    if (activityCount >= 2) {
      const isLoanOnlyRepeat = info.manualCount === 0 && info.loanCount >= 2;
      repeatedItems.push({
        isbn13,
        title: book?.title ?? `도서 (${isbn13})`,
        authorNames: Array.from(new Set(displayAuthorNames)),
        kdcCode: book?.kdcCode ?? null,
        kdcName: book?.kdcName ?? null,
        activityCount,
        loanCount: info.loanCount,
        manualCount: info.manualCount,
        activityDates: info.activityDates,
        isLoanOnlyRepeat,
        note: isLoanOnlyRepeat
          ? '도서관 재대출 이력 기반 반복 이용 도서'
          : info.loanCount > 0 && info.manualCount > 0
            ? '대출 및 직접 독서 기록 기반 반복 이용 도서'
            : '직접 독서 기록 기반 재독 도서',
      });
    }

    if (book) {
      annualBooks.push({
        book,
        activityCount,
        loanCount: info.loanCount,
        manualCount: info.manualCount,
        lastActivityDate: info.lastActivityDate,
      });
    }
  }

  repeatedItems.sort(
    (a, b) =>
      b.activityCount - a.activityCount ||
      (b.activityDates[b.activityDates.length - 1] ?? '').localeCompare(
        a.activityDates[a.activityDates.length - 1] ?? ''
      ) ||
      a.isbn13.localeCompare(b.isbn13)
  );

  annualBooks.sort(
    (a, b) =>
      b.activityCount - a.activityCount ||
      b.lastActivityDate.localeCompare(a.lastActivityDate) ||
      a.book.isbn.localeCompare(b.book.isbn)
  );

  const readingType = deriveRuleBasedReadingType({
    uniqueBooks: activity.uniqueBooks,
    genres,
    authors,
    monthlyActivity: activity.monthlyActivity,
  });

  const hasActivity = activity.totalRecords > 0;

  return {
    year: bounds.year,
    availableYears,
    periodStart: bounds.periodStart,
    periodEnd: bounds.periodEnd,
    asOfDate: bounds.kstToday,
    isCurrentYear: bounds.isCurrentYear,
    periodLabel: bounds.periodLabel,
    memberNickname: memberRow.nickname,
    hasActivity,
    activityDefinitionNote:
      '고유 독서 활동(uniqueActivities)은 동일 도서(ISBN13)와 동일 날짜(KST)를 1건으로 중복 제거하여 계산하며, 대출·수기 전체 건수(totalRecords)도 함께 제공합니다.',
    basicMetrics: {
      totalRecords: activity.totalRecords,
      loanRecords: activity.loanRecords,
      manualReadingRecords: activity.manualReadingRecords,
      uniqueBooks: activity.uniqueBooks,
      uniqueActivities: activity.uniqueActivities,
      activeDays: activity.activeDays,
      firstActivityDate: activity.firstActivityDate,
      lastActivityDate: activity.lastActivityDate,
    },
    monthlyActivity: activity.monthlyActivity,
    maxMonthlyActivityCount: activity.maxMonthlyActivityCount,
    mostActiveMonth: activity.mostActiveMonth,
    mostActiveMonths: activity.mostActiveMonths,
    mostActiveMonthLabel: activity.mostActiveMonthLabel,
    genres,
    authors,
    ranking,
    readingAge,
    repeatedBooks: {
      repeatedBookCount: repeatedItems.length,
      items: repeatedItems,
    },
    annualBooks,
    readingType,
    socialActivity: {
      year: bounds.year,
      timezoneNote: 'UTC 저장 일시(DATETIME)를 한국 시간(KST, UTC+9) 연도 경계로 변환해 집계했습니다.',
      librariesCreatedInYear: Number(librariesYearRows[0]?.total ?? 0),
      totalOwnedLibraries: Number(librariesTotalRows[0]?.total ?? 0),
      libraryBooksAddedInYear: Number(libraryBooksYearRows[0]?.total ?? 0),
      librarySavesInYear: Number(librarySavesYearRows[0]?.total ?? 0),
      communitiesJoinedInYear: Number(communitiesYearRows[0]?.total ?? 0),
      postsCreatedInYear: Number(postsYearRows[0]?.total ?? 0),
      commentsCreatedInYear: Number(commentsYearRows[0]?.total ?? 0),
      postLikesInYear: Number(postLikesYearRows[0]?.total ?? 0),
      remainingRecordsNote:
        '읽고 싶은 책, 도서 예약, 희망 도서, 프로그램 신청 내역은 브라우저 로컬/시연 기능으로 연간 서버 결산 집계에는 포함되지 않습니다.',
    },
  };
}
