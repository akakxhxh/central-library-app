import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildMonthlyActivitySeries,
  createMyReadingLogApi,
  deleteMyReadingLogApi,
  fetchBooksApi,
  fetchMyLoansReadOnlyApi,
  fetchMyReadingLogsApi,
  getFriendlyApiErrorMessage,
  getKstTodayDateString,
  getReadingSourceLabel,
  updateMyReadingLogApi,
} from '../services/libraryService';
import {
  AppRoute,
  Book,
  LoanRecord,
  MemberProfile,
  ReadingLog,
  ReadingSource,
} from '../types/library';
import { BookCover } from '../components/media/BookCover';

interface ReadingLogsPageProps {
  currentUser: MemberProfile | null;
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onLogsChanged?: () => void;
  onNotify?: (msg: string) => void;
}

const LOGS_PAGE_SIZE = 12;
const LOANS_PAGE_SIZE = 15;

export const ReadingLogsPage: React.FC<ReadingLogsPageProps> = ({
  currentUser,
  onNavigate,
  onOpenAuth,
  onLogsChanged,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'logs' | 'loans'>('logs');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | ReadingSource>('all');

  const [logsPage, setLogsPage] = useState(1);
  const [loansPage, setLoansPage] = useState(1);

  const [logs, setLogs] = useState<ReadingLog[]>([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsTotalPages, setLogsTotalPages] = useState(1);
  const [logsMonthlyCounts, setLogsMonthlyCounts] = useState<{ month: string; count: number }[]>([]);
  const [kstToday, setKstToday] = useState<string>(() => getKstTodayDateString());
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);

  const [loans, setLoans] = useState<LoanRecord[]>([]);
  const [loansTotal, setLoansTotal] = useState(0);
  const [loansTotalPages, setLoansTotalPages] = useState(1);
  const [loansMonthlyCounts, setLoansMonthlyCounts] = useState<{ month: string; count: number }[]>([]);
  const [loadingLoans, setLoadingLoans] = useState(false);
  const [loansError, setLoansError] = useState<string | null>(null);

  const [reloadNonce, setReloadNonce] = useState(0);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingLog, setEditingLog] = useState<ReadingLog | null>(null);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [bookPickerQuery, setBookPickerQuery] = useState('');
  const [debouncedBookPickerQuery, setDebouncedBookPickerQuery] = useState('');
  const [bookCandidates, setBookCandidates] = useState<Book[]>([]);
  const [searchingBooks, setSearchingBooks] = useState(false);
  const [bookSearchError, setBookSearchError] = useState<string | null>(null);

  const [readDate, setReadDate] = useState<string>(() => getKstTodayDateString());
  const [readingSource, setReadingSource] = useState<ReadingSource>('personal');
  const [submittingForm, setSubmittingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setLogsPage(1);
      setLoansPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedBookPickerQuery(bookPickerQuery.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [bookPickerQuery]);

  const loadLogs = useCallback(
    async (signal?: AbortSignal) => {
      if (!currentUser) return;
      setLoadingLogs(true);
      setLogsError(null);
      try {
        const res = await fetchMyReadingLogsApi(
          {
            q: debouncedSearch || undefined,
            source: sourceFilter,
            page: logsPage,
            limit: LOGS_PAGE_SIZE,
          },
          signal
        );
        if (signal?.aborted) return;
        setLogs(res.items);
        setLogsTotal(res.total);
        setLogsTotalPages(res.totalPages);
        setLogsMonthlyCounts(res.monthlyCounts);
        if (res.kstToday) setKstToday(res.kstToday);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setLogsError(getFriendlyApiErrorMessage(err));
      } finally {
        if (!signal?.aborted) setLoadingLogs(false);
      }
    },
    [currentUser, debouncedSearch, sourceFilter, logsPage]
  );

  const loadLoans = useCallback(
    async (signal?: AbortSignal) => {
      if (!currentUser) return;
      setLoadingLoans(true);
      setLoansError(null);
      try {
        const res = await fetchMyLoansReadOnlyApi(
          {
            q: debouncedSearch || undefined,
            page: loansPage,
            limit: LOANS_PAGE_SIZE,
          },
          signal
        );
        if (signal?.aborted) return;
        setLoans(res.items);
        setLoansTotal(res.total);
        setLoansTotalPages(res.totalPages);
        setLoansMonthlyCounts(res.monthlyCounts);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setLoansError(getFriendlyApiErrorMessage(err));
      } finally {
        if (!signal?.aborted) setLoadingLoans(false);
      }
    },
    [currentUser, debouncedSearch, loansPage]
  );

  useEffect(() => {
    setLogsPage(1);
    setLoansPage(1);
    setConfirmDeleteId(null);
    setDeletingId(null);
    setDeleteError(null);
    setFormError(null);
    setShowForm(false);
    setEditingLog(null);
    setSelectedBook(null);
    setLogsError(null);
    setLoansError(null);
  }, [currentUser?.memberId]);

  useEffect(() => {
    if (!currentUser) {
      setLogs([]);
      setLogsTotal(0);
      setLogsTotalPages(1);
      setLogsMonthlyCounts([]);
      setLoans([]);
      setLoansTotal(0);
      setLoansTotalPages(1);
      setLoansMonthlyCounts([]);
      setShowForm(false);
      setEditingLog(null);
      return;
    }
    const controller = new AbortController();
    void loadLogs(controller.signal);
    void loadLoans(controller.signal);
    return () => controller.abort();
  }, [currentUser, loadLogs, loadLoans, reloadNonce]);

  useEffect(() => {
    if (!showForm || editingLog) return;
    const controller = new AbortController();
    setSearchingBooks(true);
    setBookSearchError(null);

    fetchBooksApi(
      {
        q: debouncedBookPickerQuery || undefined,
        sort: 'loans',
        page: 1,
        limit: 8,
      },
      controller.signal
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setBookCandidates(res.items);
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setBookSearchError(getFriendlyApiErrorMessage(err));
        setBookCandidates([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setSearchingBooks(false);
      });

    return () => controller.abort();
  }, [showForm, editingLog, debouncedBookPickerQuery]);

  if (!currentUser) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center rounded-sm border border-[#DDE4EC] bg-white p-8 text-center dark:border-white/10 dark:bg-[#1B1B1B]">
        <BookOpenCheck className="h-12 w-12 text-[#006EB5] dark:text-[#7CC4FA] mb-4" />
        <h1 className="text-2xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
          나의 독서 기록과 도서관 대출 내역
        </h1>
        <p className="mt-2 max-w-md text-sm text-[#64748B] dark:text-[#A7A7A7]">
          로그인하시면 도서관 대출 이력을 조회하고, 직접 읽은 도서의 독서 기록을 등록·수정·삭제할 수 있습니다.
        </p>
        <button
          type="button"
          onClick={() => onOpenAuth('login')}
          className="mt-6 rounded-sm bg-[#006EB5] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
        >
          로그인하고 기록 확인하기
        </button>
      </div>
    );
  }

  const currentYearLabel = kstToday.slice(0, 4);
  const months = buildMonthlyActivitySeries(logsMonthlyCounts, loansMonthlyCounts);
  const maxChartCount = Math.max(
    1,
    ...months.map((m) => Math.max(m.logCount, m.loanCount))
  );

  const openCreateForm = (preselectedBook?: Book, defaultSource: ReadingSource = 'personal') => {
    setEditingLog(null);
    setSelectedBook(preselectedBook ?? null);
    setBookPickerQuery('');
    setReadDate(kstToday);
    setReadingSource(defaultSource);
    setFormError(null);
    setShowForm(true);
  };

  const openEditForm = (log: ReadingLog) => {
    setEditingLog(log);
    setSelectedBook(log.book ?? null);
    setReadDate(log.readDate);
    setReadingSource(log.readingSource ?? 'personal');
    setFormError(null);
    setShowForm(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!readDate) {
      setFormError('독서 일자를 선택해 주세요.');
      return;
    }

    if (!editingLog && !selectedBook) {
      setFormError('기록할 도서를 검색하여 선택해 주세요.');
      return;
    }

    setSubmittingForm(true);
    try {
      if (editingLog) {
        const targetId = editingLog.readingId ?? String(editingLog.logId);
        await updateMyReadingLogApi(targetId, {
          readingDate: readDate,
          readingSource,
        });
        onNotify?.('독서 기록을 수정했습니다.');
      } else if (selectedBook) {
        await createMyReadingLogApi({
          isbn13: selectedBook.isbn,
          readingDate: readDate,
          readingSource,
        });
        onNotify?.('독서 기록이 등록되었습니다.');
      }
      setShowForm(false);
      setEditingLog(null);
      setReloadNonce((n) => n + 1);
      onLogsChanged?.();
    } catch (err) {
      setFormError(getFriendlyApiErrorMessage(err));
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleConfirmDelete = async (readingId: string) => {
    setDeletingId(readingId);
    setDeleteError(null);
    try {
      await deleteMyReadingLogApi(readingId);
      setConfirmDeleteId(null);
      onNotify?.('독서 기록을 삭제했습니다.');
      setReloadNonce((n) => n + 1);
      onLogsChanged?.();
    } catch (err) {
      setDeleteError(getFriendlyApiErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DDE4EC] pb-4 dark:border-white/10">
        <div>
          <p className="text-[11px] font-bold tracking-[0.14em] text-[#006EB5] dark:text-[#7CC4FA]">
            READING LOGS &amp; LOAN HISTORY
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
            독서 기록 및 대출 내역
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
            도서관 원본 대출 이력(읽기 전용)과 직접 등록한 수기 독서 기록은 별도로 관리됩니다.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreateForm()}
          className="inline-flex items-center gap-2 rounded-sm bg-[#006EB5] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
        >
          <Plus className="h-4 w-4" />
          <span>직접 읽은 책 등록</span>
        </button>
      </div>

      {/* Monthly Reading Activity Chart Strip */}
      <section className="rounded-sm border border-[#DDE4EC] bg-white p-5 dark:border-white/10 dark:bg-[#1B1B1B]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
            {currentYearLabel}년 월별 독서 활동 (1월 ~ 12월)
          </h2>
          <div className="flex items-center gap-4 text-xs text-[#64748B] dark:text-[#A7A7A7]">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#006EB5] dark:bg-[#C9F56A]" />
              직접 독서 기록
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#94A3B8] dark:bg-[#5E5E5E]" />
              도서관 대출 기록
            </span>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-1.5 sm:gap-2 items-end h-28 pt-2">
          {months.map((m) => {
            const logHeight =
              m.logCount > 0
                ? Math.max(8, Math.round((m.logCount / maxChartCount) * 60))
                : 4;
            const loanHeight =
              m.loanCount > 0
                ? Math.max(8, Math.round((m.loanCount / maxChartCount) * 60))
                : 4;

            return (
              <div key={m.label} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <div className="flex items-end gap-1 h-16">
                  <div
                    className={`w-2 sm:w-2.5 rounded-t transition-all ${
                      m.logCount > 0
                        ? 'bg-[#006EB5] dark:bg-[#C9F56A]'
                        : 'bg-[#CBD5E1]/70 dark:bg-[#333333]'
                    }`}
                    style={{ height: `${logHeight}px` }}
                    title={`${m.label} 독서기록 ${m.logCount}건`}
                    aria-label={`${m.label} 직접 독서 기록 ${m.logCount}건`}
                  />
                  <div
                    className={`w-2 sm:w-2.5 rounded-t transition-all ${
                      m.loanCount > 0
                        ? 'bg-[#64748B] dark:bg-[#8E8E8E]'
                        : 'bg-[#CBD5E1]/50 dark:bg-[#2A2A2A]'
                    }`}
                    style={{ height: `${loanHeight}px` }}
                    title={`${m.label} 대출 ${m.loanCount}건`}
                    aria-label={`${m.label} 도서관 대출 기록 ${m.loanCount}건`}
                  />
                </div>
                <span className="font-mono-num text-[10px] sm:text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                  {m.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Tabs + Source Filter + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE4EC] pb-3 dark:border-white/10">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`rounded-sm px-4 py-2 text-xs font-bold transition-colors ${
              activeTab === 'logs'
                ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                : 'border border-[#DDE4EC] bg-white text-[#334155] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
            }`}
          >
            직접 등록한 독서 기록 ({logsTotal})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('loans')}
            className={`rounded-sm px-4 py-2 text-xs font-bold transition-colors ${
              activeTab === 'loans'
                ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                : 'border border-[#DDE4EC] bg-white text-[#334155] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
            }`}
          >
            도서관 대출 기록 ({loansTotal})
          </button>

          {activeTab === 'logs' && (
            <select
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value as 'all' | ReadingSource);
                setLogsPage(1);
              }}
              aria-label="열독 경로 필터"
              className="rounded-sm border border-[#DDE4EC] bg-white px-3 py-2 text-xs font-semibold text-[#183B60] focus:border-[#006EB5] focus:outline-none dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
            >
              <option value="all">열독 경로 전체</option>
              <option value="personal">개인 소장·직접 읽음</option>
              <option value="borrowed">도서관 대출</option>
              <option value="onsite">관내 열람</option>
            </select>
          )}
        </div>

        <div className="flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2 w-full sm:w-72 focus-within:border-[#006EB5] dark:border-white/15 dark:bg-[#252525]">
          <Search className="h-4 w-4 text-[#64748B] dark:text-[#A7A7A7]" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="도서명, 저자, ISBN13 검색"
            className="w-full bg-transparent text-xs text-[#212529] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              aria-label="검색어 지우기"
              className="text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSaveForm(e)}
          className="rounded-sm border border-[#DDE4EC] bg-white p-5 space-y-4 dark:border-white/10 dark:bg-[#1D1D1D]"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                {editingLog ? '독서 기록 수정' : '새 독서 기록 등록'}
              </h3>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                같은 도서에 대해 동일 날짜로 중복 등록할 수 없으며, 오늘({kstToday}) 이후 날짜는 입력할 수 없습니다.
              </p>
            </div>
            <button
              type="button"
              disabled={submittingForm}
              onClick={() => {
                setShowForm(false);
                setEditingLog(null);
              }}
              className="text-xs text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7]"
            >
              닫기
            </button>
          </div>

          {!editingLog && (
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7]">
                도서 선택 <span className="text-[#C62828]">*</span>
              </label>

              {selectedBook ? (
                <div className="flex items-center justify-between gap-3 rounded-sm border border-[#006EB5]/40 bg-[#EAF2F8] p-3 dark:border-[#C9F56A]/40 dark:bg-[#252525]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 shrink-0">
                      <BookCover book={selectedBook} compact />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                        {selectedBook.title}
                      </p>
                      <p className="truncate text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        {selectedBook.authorNames.join(', ') || '저자 정보 없음'} ·{' '}
                        <span className="font-mono-num">{selectedBook.isbn}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={submittingForm}
                    onClick={() => setSelectedBook(null)}
                    className="shrink-0 rounded-sm border border-[#DDE4EC] bg-white px-3 py-1 text-xs font-semibold text-[#183B60] hover:bg-[#D5E7F5] dark:border-white/15 dark:bg-[#1B1B1B] dark:text-[#F5F5F5]"
                  >
                    다른 도서 선택
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 focus-within:border-[#006EB5] dark:border-white/15 dark:bg-[#252525]">
                    <Search className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
                    <input
                      type="text"
                      value={bookPickerQuery}
                      onChange={(e) => setBookPickerQuery(e.target.value)}
                      placeholder="도서명, 작가명 또는 ISBN13으로 장서 검색 (예: 한강, 소년이 온다, 978...)"
                      className="w-full bg-transparent text-xs sm:text-sm text-[#212529] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                    />
                    {bookPickerQuery && (
                      <button
                        type="button"
                        onClick={() => setBookPickerQuery('')}
                        className="text-[#64748B] hover:text-[#183B60]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {searchingBooks ? (
                    <div className="flex items-center gap-2 py-4 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                      <Loader2 className="h-4 w-4 animate-spin text-[#006EB5]" />
                      <span>소장 도서를 검색하는 중...</span>
                    </div>
                  ) : bookSearchError ? (
                    <p className="text-xs text-[#C62828] dark:text-red-300">{bookSearchError}</p>
                  ) : bookCandidates.length === 0 ? (
                    <p className="py-3 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                      일치하는 소장 도서가 없습니다. 다른 검색어를 입력해 보세요.
                    </p>
                  ) : (
                    <div className="grid max-h-56 grid-cols-1 sm:grid-cols-2 gap-2 overflow-y-auto library-scroll">
                      {bookCandidates.map((b) => (
                        <button
                          key={b.isbn}
                          type="button"
                          onClick={() => {
                            setSelectedBook(b);
                            setFormError(null);
                          }}
                          className="flex items-center gap-3 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-2.5 text-left hover:border-[#006EB5] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:hover:bg-[#303030]"
                        >
                          <div className="w-8 shrink-0">
                            <BookCover book={b} compact />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                              {b.title}
                            </p>
                            <p className="truncate text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                              {b.authorNames.join(', ') || '저자 정보 없음'} ·{' '}
                              <span className="font-mono-num">{b.isbn}</span>
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {editingLog && selectedBook && (
            <div className="flex items-center gap-3 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-3 dark:border-white/10 dark:bg-[#252525]">
              <div className="w-9 shrink-0">
                <BookCover book={selectedBook} compact />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  {selectedBook.title}
                </p>
                <p className="truncate text-xs text-[#64748B] dark:text-[#A7A7A7]">
                  {selectedBook.authorNames.join(', ') || '저자 정보 없음'} ·{' '}
                  <span className="font-mono-num">{selectedBook.isbn}</span>
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                독서 일자
              </label>
              <input
                type="date"
                required
                min="1900-01-01"
                max={kstToday}
                disabled={submittingForm}
                value={readDate}
                onChange={(e) => {
                  setReadDate(e.target.value);
                  if (formError) setFormError(null);
                }}
                className="w-full rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-sm font-mono-num text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                열독 경로
              </label>
              <select
                disabled={submittingForm}
                value={readingSource}
                onChange={(e) => {
                  setReadingSource(e.target.value as ReadingSource);
                  if (formError) setFormError(null);
                }}
                className="w-full rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-sm text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                <option value="personal">개인 소장·직접 읽음</option>
                <option value="borrowed">도서관 대출</option>
                <option value="onsite">관내 열람</option>
              </select>
            </div>
          </div>

          {formError && (
            <div className="flex items-start gap-2 rounded-sm border border-[#C62828]/30 bg-[#C62828]/10 px-3 py-2 text-xs font-medium text-[#C62828] dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={submittingForm}
              onClick={() => {
                setShowForm(false);
                setEditingLog(null);
              }}
              className="rounded-sm border border-[#DDE4EC] px-4 py-2 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:border-white/15 dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submittingForm}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#006EB5] px-5 py-2 text-xs font-bold text-white hover:bg-[#183B60] disabled:opacity-50 dark:bg-[#C9F56A] dark:text-[#080808]"
            >
              {submittingForm && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{editingLog ? '수정 저장' : '기록 등록'}</span>
            </button>
          </div>
        </form>
      )}

      {deleteError && (
        <div className="flex items-start gap-2 rounded-sm border border-[#C62828]/30 bg-[#C62828]/10 px-4 py-2.5 text-xs font-medium text-[#C62828] dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{deleteError}</span>
        </div>
      )}

      {/* List Content */}
      {activeTab === 'logs' ? (
        loadingLogs ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#64748B] dark:text-[#A7A7A7]">
            <Loader2 className="h-4 w-4 animate-spin text-[#006EB5] dark:text-[#C9F56A]" />
            <span>독서 기록을 불러오는 중...</span>
          </div>
        ) : logsError ? (
          <div className="rounded-sm border border-[#C62828]/30 bg-white p-6 text-center space-y-3 dark:bg-[#1B1B1B]">
            <p className="text-sm font-medium text-[#C62828] dark:text-red-300">{logsError}</p>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="rounded-sm bg-[#006EB5] px-4 py-1.5 text-xs font-bold text-white"
            >
              다시 불러오기
            </button>
          </div>
        ) : logs.length === 0 ? (
          <div className="rounded-sm border border-[#DDE4EC] bg-white p-10 text-center space-y-3 dark:border-white/10 dark:bg-[#1B1B1B]">
            <p className="text-sm text-[#64748B] dark:text-[#A7A7A7]">
              {debouncedSearch || sourceFilter !== 'all'
                ? '검색 또는 필터 조건에 일치하는 독서 기록이 없습니다.'
                : '등록된 독서 기록이 없습니다. 직접 읽은 책을 등록해 나만의 독서 아카이브를 채워보세요.'}
            </p>
            {!debouncedSearch && sourceFilter === 'all' && (
              <button
                type="button"
                onClick={() => openCreateForm()}
                className="rounded-sm bg-[#006EB5] px-5 py-2 text-xs font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808]"
              >
                첫 번째 독서 기록 등록하기
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-3">
              {logs.map((log) => {
                const book = log.book;
                if (!book) return null;
                const rowId = log.readingId ?? String(log.logId);
                const isConfirmingDelete = confirmDeleteId === rowId;
                const isDeleting = deletingId === rowId;

                return (
                  <div
                    key={rowId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-sm border border-[#DDE4EC] bg-white p-4 transition-colors hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#1B1B1B] dark:hover:bg-[#222222]"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({ name: 'book', bookId: book.bookId, isbn: book.isbn })
                        }
                        className="w-12 shrink-0"
                      >
                        <BookCover book={book} compact />
                      </button>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({ name: 'book', bookId: book.bookId, isbn: book.isbn })
                          }
                          className="text-left text-base font-bold text-[#183B60] hover:text-[#006EB5] hover:underline dark:text-[#F5F5F5]"
                        >
                          {book.title}
                        </button>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                          <span>{book.authorNames.join(', ') || '저자 정보 없음'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{log.readDate}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#006EB5] dark:text-[#C9F56A]">
                            {getReadingSourceLabel(log.readingSource)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{book.isbn}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {isConfirmingDelete ? (
                        <>
                          <span className="text-xs font-semibold text-[#C62828] dark:text-red-300">
                            삭제할까요?
                          </span>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => void handleConfirmDelete(rowId)}
                            className="inline-flex items-center gap-1 rounded-sm bg-[#C62828] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                          >
                            {isDeleting && <Loader2 className="h-3 w-3 animate-spin" />}
                            <span>확인</span>
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-sm border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs text-[#64748B] hover:text-[#183B60] dark:border-white/15 dark:bg-[#252525] dark:text-[#A7A7A7]"
                          >
                            취소
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditForm(log)}
                            className="inline-flex items-center gap-1 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-1.5 text-xs text-[#212529] hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>수정</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setConfirmDeleteId(rowId);
                            }}
                            className="inline-flex items-center gap-1 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-1.5 text-xs text-[#64748B] hover:bg-[#C62828]/10 hover:text-[#C62828] dark:border-white/15 dark:bg-[#252525] dark:text-[#A7A7A7] dark:hover:bg-red-500/20 dark:hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>삭제</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {logsTotalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={logsPage <= 1}
                  onClick={() => setLogsPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>이전</span>
                </button>
                <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                  {logsPage} / {logsTotalPages}
                </span>
                <button
                  type="button"
                  disabled={logsPage >= logsTotalPages}
                  onClick={() => setLogsPage((p) => Math.min(logsTotalPages, p + 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
                >
                  <span>다음</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )
      ) : loadingLoans ? (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#64748B] dark:text-[#A7A7A7]">
          <Loader2 className="h-4 w-4 animate-spin text-[#006EB5] dark:text-[#C9F56A]" />
          <span>도서관 대출 이력을 불러오는 중...</span>
        </div>
      ) : loansError ? (
        <div className="rounded-sm border border-[#C62828]/30 bg-white p-6 text-center space-y-3 dark:bg-[#1B1B1B]">
          <p className="text-sm font-medium text-[#C62828] dark:text-red-300">{loansError}</p>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="rounded-sm bg-[#006EB5] px-4 py-1.5 text-xs font-bold text-white"
          >
            다시 불러오기
          </button>
        </div>
      ) : loans.length === 0 ? (
        <div className="rounded-sm border border-[#DDE4EC] bg-white p-10 text-center text-sm text-[#64748B] dark:border-white/10 dark:bg-[#1B1B1B] dark:text-[#A7A7A7]">
          {debouncedSearch
            ? '검색 조건에 일치하는 도서관 대출 이력이 없습니다.'
            : '도서관 대출 이력이 없습니다.'}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-sm border border-[#DDE4EC] bg-white dark:border-white/10 dark:bg-[#1B1B1B]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#DDE4EC] text-xs font-semibold text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                  <th className="py-3 pl-4 pr-2">도서명</th>
                  <th className="py-3 px-2 font-mono-num">대출일</th>
                  <th className="py-3 px-2 font-mono-num">반납일</th>
                  <th className="py-3 px-2">상태</th>
                  <th className="py-3 pl-2 pr-4 text-right">독서 기록</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDE4EC] text-sm dark:divide-white/5">
                {loans.map((loan) => {
                  const book = loan.book;
                  if (!book) return null;
                  return (
                    <tr
                      key={loan.loanId}
                      className="hover:bg-[#EAF2F8]/60 dark:hover:bg-[#232323]"
                    >
                      <td className="py-3 pl-4 pr-2">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({ name: 'book', bookId: book.bookId, isbn: book.isbn })
                          }
                          className="font-semibold text-[#183B60] hover:text-[#006EB5] hover:underline text-left dark:text-[#F5F5F5]"
                        >
                          {book.title}
                        </button>
                        <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                          {book.authorNames.join(', ') || '저자 정보 없음'}
                        </p>
                      </td>
                      <td className="py-3 px-2 font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        {loan.loanDate}
                      </td>
                      <td className="py-3 px-2 font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        {loan.returnDate ?? '-'}
                      </td>
                      <td className="py-3 px-2 text-xs">
                        <span
                          className={
                            loan.status === '대출 중'
                              ? 'font-semibold text-[#006EB5] dark:text-[#C9F56A]'
                              : 'text-[#64748B] dark:text-[#A7A7A7]'
                          }
                        >
                          {loan.status}
                        </span>
                      </td>
                      <td className="py-3 pl-2 pr-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('logs');
                            openCreateForm(book, 'borrowed');
                          }}
                          className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-1.5 text-xs font-semibold text-[#212529] hover:bg-[#EAF2F8] dark:border-white/15 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
                        >
                          이 도서로 독서 기록 등록
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {loansTotalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                disabled={loansPage <= 1}
                onClick={() => setLoansPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>이전</span>
              </button>
              <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                {loansPage} / {loansTotalPages}
              </span>
              <button
                type="button"
                disabled={loansPage >= loansTotalPages}
                onClick={() => setLoansPage((p) => Math.min(loansTotalPages, p + 1))}
                className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#DDE4EC] bg-white px-3 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] disabled:opacity-40 dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                <span>다음</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
