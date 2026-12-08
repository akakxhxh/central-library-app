import React, { useState } from 'react';
import { BookOpenCheck, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import {
  AppRoute,
  Book,
  LoanRecord,
  MemberProfile,
  ReadingLog,
} from '../types/library';
import { BookCover } from '../components/media/BookCover';

interface ReadingLogsPageProps {
  currentUser: MemberProfile | null;
  books: Book[];
  loans: LoanRecord[];
  readingLogs: ReadingLog[];
  onNavigate: (route: AppRoute) => void;
  onCreateReadingLog: (payload: {
    bookId: number;
    readDate: string;
    status: ReadingLog['status'];
    rating: number;
    note: string;
  }) => void;
  onUpdateReadingLog: (log: ReadingLog) => void;
  onDeleteReadingLog: (logId: number) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

export const ReadingLogsPage: React.FC<ReadingLogsPageProps> = ({
  currentUser,
  books,
  loans,
  readingLogs,
  onNavigate,
  onCreateReadingLog,
  onUpdateReadingLog,
  onDeleteReadingLog,
  onOpenAuth,
}) => {
  const [activeTab, setActiveTab] = useState<'logs' | 'loans'>('logs');
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingLog, setEditingLog] = useState<ReadingLog | null>(null);

  const [selectedBookId, setSelectedBookId] = useState<number>(books[0]?.bookId ?? 101);
  const [readDate, setReadDate] = useState('2026-11-30');
  const [status, setStatus] = useState<ReadingLog['status']>('완독');
  const [rating, setRating] = useState(5);
  const [note, setNote] = useState('');

  if (!currentUser) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center rounded-lg border border-[#DDE4EC] bg-white p-8 text-center shadow-xs dark:border-transparent dark:bg-[#1B1B1B]">
        <BookOpenCheck className="h-12 w-12 text-[#006EB5] dark:text-[#C9F56A] mb-4" />
        <h1 className="text-2xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
          나의 독서 기록과 도서관 대출 내역
        </h1>
        <p className="mt-2 max-w-md text-sm text-[#64748B] dark:text-[#A7A7A7]">
          로그인하시면 도서관 대출 기록을 조회하고, 직접 읽은 책의 감상과 완독 기록을 등록·관리할 수 있습니다.
        </p>
        <button
          type="button"
          onClick={() => onOpenAuth('login')}
          className="mt-6 rounded-full bg-[#006EB5] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
        >
          로그인하고 기록 확인하기
        </button>
      </div>
    );
  }

  const myLogs = readingLogs
    .filter((l) => l.memberId === currentUser.memberId)
    .filter((l) => {
      if (!searchTerm.trim()) return true;
      const b = books.find((item) => item.bookId === l.bookId);
      const q = searchTerm.trim().toLowerCase();
      return (
        (b?.title.toLowerCase().includes(q) ?? false) ||
        (b?.authorNames.some((n) => n.toLowerCase().includes(q)) ?? false) ||
        l.note.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => b.readDate.localeCompare(a.readDate));

  const myLoans = loans
    .filter((l) => l.memberId === currentUser.memberId)
    .filter((l) => {
      if (!searchTerm.trim()) return true;
      const b = books.find((item) => item.bookId === l.bookId);
      const q = searchTerm.trim().toLowerCase();
      return (
        (b?.title.toLowerCase().includes(q) ?? false) ||
        (b?.authorNames.some((n) => n.toLowerCase().includes(q)) ?? false)
      );
    })
    .sort((a, b) => b.loanDate.localeCompare(a.loanDate));

  // Monthly activity strip (Jan - Nov 2026)
  const months = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월'];
  const monthlyStats = months.map((label, idx) => {
    const mm = String(idx + 1).padStart(2, '0');
    const loanCount = loans.filter(
      (l) => l.memberId === currentUser.memberId && l.loanDate.startsWith(`2026-${mm}`)
    ).length;
    const logCount = readingLogs.filter(
      (r) => r.memberId === currentUser.memberId && r.readDate.startsWith(`2026-${mm}`)
    ).length;
    return { label, loanCount, logCount };
  });

  const openCreateForm = (preselectedBookId?: number) => {
    setEditingLog(null);
    setSelectedBookId(preselectedBookId ?? books[0]?.bookId ?? 101);
    setReadDate('2026-11-30');
    setStatus('완독');
    setRating(5);
    setNote('');
    setShowForm(true);
  };

  const openEditForm = (log: ReadingLog) => {
    setEditingLog(log);
    setSelectedBookId(log.bookId);
    setReadDate(log.readDate);
    setStatus(log.status);
    setRating(log.rating);
    setNote(log.note);
    setShowForm(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingLog) {
      onUpdateReadingLog({
        ...editingLog,
        bookId: selectedBookId,
        readDate,
        status,
        rating,
        note: note.trim(),
      });
    } else {
      onCreateReadingLog({
        bookId: selectedBookId,
        readDate,
        status,
        rating,
        note: note.trim() || '독서 기록',
      });
    }
    setShowForm(false);
    setEditingLog(null);
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
            독서 기록 및 대출 내역
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
            도서관 대출 기록과 직접 작성한 독서 기록은 별도로 관리됩니다. 대출만으로 완독 여부를 추정하지 않습니다.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreateForm()}
          className="inline-flex items-center gap-2 rounded-full bg-[#006EB5] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
        >
          <Plus className="h-4 w-4" />
          <span>직접 읽은 책 등록</span>
        </button>
      </div>

      {/* Monthly Reading Activity Chart Strip */}
      <section className="rounded-lg border border-[#DDE4EC] bg-white p-5 shadow-xs dark:border-transparent dark:bg-[#1B1B1B]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
            2026년 월별 독서 활동 (1월 ~ 11월)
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

        <div className="grid grid-cols-11 gap-2 items-end h-28 pt-2">
          {monthlyStats.map((m) => (
            <div key={m.label} className="flex flex-col items-center gap-1.5 h-full justify-end">
              <div className="flex items-end gap-1 h-16">
                <div
                  className="w-2.5 rounded-t bg-[#006EB5] dark:bg-[#C9F56A] transition-all"
                  style={{ height: `${Math.max(4, m.logCount * 24)}px` }}
                  title={`${m.label} 독서기록 ${m.logCount}건`}
                />
                <div
                  className="w-2.5 rounded-t bg-[#94A3B8] dark:bg-[#5E5E5E] transition-all"
                  style={{ height: `${Math.max(4, m.loanCount * 24)}px` }}
                  title={`${m.label} 대출 ${m.loanCount}건`}
                />
              </div>
              <span className="font-mono-num text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                {m.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              activeTab === 'logs'
                ? 'bg-[#183B60] text-white dark:bg-[#F5F5F5] dark:text-[#080808]'
                : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
            }`}
          >
            직접 등록한 독서 기록 ({myLogs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('loans')}
            className={`rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              activeTab === 'loans'
                ? 'bg-[#183B60] text-white dark:bg-[#F5F5F5] dark:text-[#080808]'
                : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
            }`}
          >
            도서관 대출 기록 ({myLoans.length})
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-full border border-[#DDE4EC] bg-white px-3.5 py-2 w-full sm:w-72 focus-within:border-[#006EB5] dark:border-transparent dark:bg-[#252525]">
          <Search className="h-4 w-4 text-[#64748B] dark:text-[#A7A7A7]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="도서명, 저자, 감상 검색"
            className="w-full bg-transparent text-xs text-[#212529] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
          />
        </div>
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSaveForm}
          className="rounded-lg border border-[#DDE4EC] bg-white p-5 space-y-4 shadow-xs dark:border-white/10 dark:bg-[#1D1D1D]"
        >
          <h3 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
            {editingLog ? '독서 기록 수정' : '새 독서 기록 등록'}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                도서 선택
              </label>
              <select
                value={selectedBookId}
                onChange={(e) => setSelectedBookId(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-sm text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5]"
              >
                {books.map((b) => (
                  <option key={b.bookId} value={b.bookId}>
                    {b.title} — {b.authorNames.join(', ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                독서 일자
              </label>
              <input
                type="date"
                value={readDate}
                onChange={(e) => setReadDate(e.target.value)}
                className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-sm text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                독서 상태 · 별점
              </label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ReadingLog['status'])}
                  className="rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-2.5 py-2 text-xs text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5]"
                >
                  <option value="완독">완독</option>
                  <option value="읽는 중">읽는 중</option>
                  <option value="발췌 독서">발췌 독서</option>
                </select>
                <select
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-2.5 py-2 text-xs text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5]"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n}점
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="기억하고 싶은 문장이나 감상을 남겨보세요."
            className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingLog(null);
              }}
              className="rounded-full px-4 py-2 text-xs text-[#64748B] hover:text-[#212529] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#006EB5] px-6 py-2 text-xs font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808]"
            >
              {editingLog ? '수정 저장' : '기록 등록'}
            </button>
          </div>
        </form>
      )}

      {/* List Content */}
      {activeTab === 'logs' ? (
        myLogs.length === 0 ? (
          <div className="rounded-lg border border-[#DDE4EC] bg-white p-10 text-center space-y-3 dark:border-transparent dark:bg-[#1B1B1B]">
            <p className="text-sm text-[#64748B] dark:text-[#A7A7A7]">
              등록된 독서 기록이 없습니다. 직접 읽은 책을 등록해 나만의 독서 아카이브를 채워보세요.
            </p>
            <button
              type="button"
              onClick={() => openCreateForm()}
              className="rounded-full bg-[#006EB5] px-5 py-2 text-xs font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808]"
            >
              첫 번째 독서 기록 등록하기
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {myLogs.map((log) => {
              const book = books.find((b) => b.bookId === log.bookId);
              if (!book) return null;
              return (
                <div
                  key={log.logId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg border border-[#DDE4EC] bg-white p-4 transition-colors hover:bg-[#F5F7FA] dark:border-transparent dark:bg-[#1B1B1B] dark:hover:bg-[#222222]"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <button
                      type="button"
                      onClick={() => onNavigate({ name: 'book', bookId: book.bookId })}
                      className="w-12 shrink-0"
                    >
                      <BookCover book={book} compact />
                    </button>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onNavigate({ name: 'book', bookId: book.bookId })}
                        className="text-left text-base font-bold text-[#183B60] hover:text-[#006EB5] hover:underline dark:text-[#F5F5F5]"
                      >
                        {book.title}
                      </button>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        <span>{book.authorNames.join(', ')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{log.readDate}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            log.status === '완독'
                              ? 'text-[#287A50] dark:text-[#C9F56A]'
                              : 'text-[#006EB5] dark:text-[#C9F56A]'
                          }`}
                        >
                          {log.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">평점 {log.rating}/5</span>
                      </div>
                      <p className="mt-2 text-sm text-[#212529] dark:text-[#D4D4D4]">
                        {log.note}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => openEditForm(log)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-1.5 text-xs text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>수정</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteReadingLog(log.logId)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-1.5 text-xs text-[#64748B] hover:bg-[#C62828]/10 hover:text-[#C62828] dark:border-transparent dark:bg-[#252525] dark:text-[#A7A7A7] dark:hover:bg-red-500/20 dark:hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>삭제</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : myLoans.length === 0 ? (
        <div className="rounded-lg border border-[#DDE4EC] bg-white p-10 text-center text-sm text-[#64748B] dark:border-transparent dark:bg-[#1B1B1B] dark:text-[#A7A7A7]">
          도서관 대출 이력이 없습니다.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#DDE4EC] bg-white dark:border-transparent dark:bg-[#1B1B1B]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DDE4EC] text-xs font-semibold text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                <th className="py-3 pl-4 pr-2">도서명</th>
                <th className="py-3 px-2 font-mono-num">대출일</th>
                <th className="py-3 px-2 font-mono-num">반납 예정/완료일</th>
                <th className="py-3 px-2">상태</th>
                <th className="py-3 pl-2 pr-4 text-right">독서 기록</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDE4EC] text-sm dark:divide-white/5">
              {myLoans.map((loan) => {
                const book = books.find((b) => b.bookId === loan.bookId);
                if (!book) return null;
                return (
                  <tr
                    key={loan.loanId}
                    className="hover:bg-[#EAF2F8]/60 dark:hover:bg-[#232323]"
                  >
                    <td className="py-3 pl-4 pr-2">
                      <button
                        type="button"
                        onClick={() => onNavigate({ name: 'book', bookId: book.bookId })}
                        className="font-semibold text-[#183B60] hover:text-[#006EB5] hover:underline text-left dark:text-[#F5F5F5]"
                      >
                        {book.title}
                      </button>
                      <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                        {book.authorNames.join(', ')}
                      </p>
                    </td>
                    <td className="py-3 px-2 font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                      {loan.loanDate}
                    </td>
                    <td className="py-3 px-2 font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                      {loan.returnDate ?? `${loan.dueDate} (예정)`}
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
                          openCreateForm(book.bookId);
                        }}
                        className="rounded-full border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-1.5 text-xs font-semibold text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
                      >
                        독서 기록 남기기
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
