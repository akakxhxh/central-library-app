import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  Pin,
  Search,
} from 'lucide-react';
import { MOCK_FAQ, MOCK_NOTICES } from '../data/mockData';
import {
  AppRoute,
  FaqItem,
  NoticeCategory,
  NoticeTab,
} from '../types/library';

interface NoticesPageProps {
  initialTab?: NoticeTab;
  initialNoticeId?: number;
  onNavigate: (route: AppRoute) => void;
}

export const NoticesPage: React.FC<NoticesPageProps> = ({
  initialTab = 'notices',
  initialNoticeId,
  onNavigate,
}) => {
  const [tab, setTab] = useState<NoticeTab>(initialTab);
  const [selectedNoticeId, setSelectedNoticeId] = useState<number | undefined>(
    initialNoticeId
  );
  const [categoryFilter, setCategoryFilter] = useState<'전체' | NoticeCategory>('전체');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'latest' | 'views'>('latest');
  const [page, setPage] = useState(1);

  const [faqCategory, setFaqCategory] = useState<'전체' | FaqItem['category']>('전체');
  const [faqQuery, setFaqQuery] = useState('');
  const [openFaqId, setOpenFaqId] = useState<number | null>(1);

  const [inquiryTitle, setInquiryTitle] = useState('');
  const [inquiryBody, setInquiryBody] = useState('');
  const [inquirySent, setInquirySent] = useState(false);

  useEffect(() => {
    setTab(initialTab);
    if (initialTab === 'closed') setCategoryFilter('운영·휴관');
    else if (initialTab === 'events') setCategoryFilter('프로그램·행사');
    else if (initialTab === 'news') setCategoryFilter('장서·시설');
    else setCategoryFilter('전체');
    setPage(1);
    setInquirySent(false);
  }, [initialTab]);

  useEffect(() => {
    setSelectedNoticeId(initialNoticeId);
  }, [initialNoticeId]);

  const sortedNotices = [...MOCK_NOTICES]
    .filter((n) => {
      if (categoryFilter !== '전체' && n.category !== categoryFilter) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return (
          n.title.toLowerCase().includes(q) ||
          n.summary.toLowerCase().includes(q) ||
          n.department.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (sortBy === 'views') return b.views - a.views;
      return b.publishedAt.localeCompare(a.publishedAt) || a.noticeId - b.noticeId;
    });

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(sortedNotices.length / pageSize));
  const pagedNotices = sortedNotices.slice(
    (page - 1) * pageSize,
    page * pageSize
  );

  const selectedNoticeIdx = selectedNoticeId
    ? sortedNotices.findIndex((n) => n.noticeId === selectedNoticeId)
    : -1;
  const selectedNotice =
    selectedNoticeId !== undefined
      ? MOCK_NOTICES.find((n) => n.noticeId === selectedNoticeId)
      : undefined;

  const prevNotice =
    selectedNoticeIdx > 0 ? sortedNotices[selectedNoticeIdx - 1] : undefined;
  const nextNotice =
    selectedNoticeIdx >= 0 && selectedNoticeIdx < sortedNotices.length - 1
      ? sortedNotices[selectedNoticeIdx + 1]
      : undefined;

  const filteredFaqs = MOCK_FAQ.filter((item) => {
    if (faqCategory !== '전체' && item.category !== faqCategory) return false;
    if (faqQuery.trim()) {
      const q = faqQuery.trim().toLowerCase();
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleInquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inquiryTitle.trim() || !inquiryBody.trim()) return;
    setInquiryTitle('');
    setInquiryBody('');
    setInquirySent(true);
  };

  return (
    <div className="space-y-7 pb-12">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#006EB5] dark:text-[#C9F56A]">
              NOTICES &amp; SUPPORT
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
              안내 및 소식
            </h1>
            <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
              중앙도서관 공지사항, 휴관일·행사 소식, 자주 묻는 질문(FAQ) 및 이용자 문의를 제공합니다.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate({ name: 'programs', view: 'calendar' })}
            className="self-start sm:self-auto rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#F5F5F5] dark:hover:bg-[#252525] whitespace-nowrap shrink-0"
          >
            도서관 운영 일정(달력) →
          </button>
        </div>

        <nav className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-[#DDE4EC] dark:border-white/10">
          {(
            [
              { id: 'notices', label: '공지사항 (25)' },
              { id: 'closed', label: '휴관일 안내' },
              { id: 'events', label: '행사·프로그램 안내' },
              { id: 'news', label: '도서관 소식' },
              { id: 'faq', label: '자주 묻는 질문 (FAQ 22)' },
              { id: 'inquiry', label: '1:1 문의' },
              { id: 'wish', label: '도서관에 바란다' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setSelectedNoticeId(undefined);
                if (item.id === 'closed') setCategoryFilter('운영·휴관');
                else if (item.id === 'events') setCategoryFilter('프로그램·행사');
                else if (item.id === 'news') setCategoryFilter('장서·시설');
                else setCategoryFilter('전체');
                setPage(1);
              }}
              className={`border-b-2 -mb-[1px] py-2.5 text-xs sm:text-sm transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'border-[#006EB5] font-bold text-[#183B60] dark:border-[#C9F56A] dark:text-[#C9F56A]'
                  : 'border-transparent font-medium text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>

      {tab === 'faq' ? (
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  '전체',
                  '회원가입·계정',
                  '대출·반납·예약',
                  '희망도서·전자자료',
                  '시설·프로그램',
                  '서재·결산 서비스',
                ] as const
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFaqCategory(cat)}
                  className={`rounded-sm px-3 py-1.5 text-xs font-semibold transition-colors ${
                    faqCategory === cat
                      ? 'bg-[#183B60] text-white dark:bg-[#F5F5F5] dark:text-[#080808]'
                      : 'border border-[#DDE4EC] bg-white text-[#64748B] hover:text-[#212529] hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2 sm:w-64 focus-within:border-[#006EB5] dark:border-white/10 dark:bg-[#1A1A1A]">
              <Search className="h-3.5 w-3.5 text-[#64748B] dark:text-[#A7A7A7]" />
              <input
                type="text"
                value={faqQuery}
                onChange={(e) => setFaqQuery(e.target.value)}
                placeholder="질문 키워드 검색"
                className="w-full bg-transparent text-xs text-[#212529] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
              />
            </div>
          </div>

          <div className="border border-[#DDE4EC] bg-white divide-y divide-[#DDE4EC] dark:bg-[#1A1A1A] dark:border-white/10 dark:divide-white/5">
            {filteredFaqs.map((faq) => {
              const isOpen = openFaqId === faq.faqId;
              return (
                <div key={faq.faqId}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? null : faq.faqId)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-[#222222]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="rounded-sm bg-[#EAF2F8] border border-[#DDE4EC] px-2 py-0.5 text-[11px] font-semibold text-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#C9F56A] shrink-0">
                        {faq.category}
                      </span>
                      <span className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                        Q. {faq.question}
                      </span>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 text-[#64748B] dark:text-[#A7A7A7] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180 text-[#006EB5] dark:text-[#C9F56A]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-[#DDE4EC] bg-[#F5F7FA] px-5 py-4 text-xs sm:text-sm leading-relaxed text-[#212529] dark:border-white/5 dark:bg-[#151515] dark:text-[#D4D4D4]">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ) : tab === 'inquiry' || tab === 'wish' ? (
        <section className="max-w-3xl border border-[#DDE4EC] bg-white p-6 sm:p-8 space-y-5 dark:bg-[#1A1A1A] dark:border-white/10">
          <div className="border-b border-[#DDE4EC] pb-4 dark:border-white/10">
            <h2 className="text-xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              {tab === 'inquiry'
                ? '1:1 도서관 이용 문의 (시연)'
                : '도서관에 바란다 — 의견 및 제안 (시연)'}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#64748B] dark:text-[#A7A7A7]">
              {tab === 'inquiry'
                ? '도서 대출, 프로그램, 시설 이용 등에 관한 궁금한 점을 남겨주세요.'
                : '더 나은 중앙도서관을 위한 장서, 공간, 서비스 개선 의견을 자유롭게 제안해주세요.'}
            </p>
          </div>

          {inquirySent && (
            <div className="flex items-center gap-2 rounded-sm bg-[#287A50]/10 border border-[#287A50]/40 p-4 text-xs font-semibold text-[#287A50] dark:bg-[#C9F56A]/15 dark:border-[#C9F56A]/40 dark:text-[#C9F56A]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                의견이 시연 화면에서 정상 접수 처리되었습니다. 실제 기관 답변 연동은 추후 서버 연결 시 제공됩니다.
              </span>
            </div>
          )}

          <form onSubmit={handleInquirySubmit} className="space-y-4">
            <div>
              <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                제목 *
              </label>
              <input
                type="text"
                required
                value={inquiryTitle}
                onChange={(e) => setInquiryTitle(e.target.value)}
                placeholder="문의 또는 제안 제목을 입력하세요"
                className="w-full rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#222222] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                내용 *
              </label>
              <textarea
                rows={5}
                required
                value={inquiryBody}
                onChange={(e) => setInquiryBody(e.target.value)}
                placeholder="구체적인 내용을 작성해주세요."
                className="w-full rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#222222] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                * 시연용 폼으로 실제 민원 서버에 전송되지 않습니다.
              </span>
              <button
                type="submit"
                className="rounded-sm bg-[#183B60] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
              >
                제출하기 (시연)
              </button>
            </div>
          </form>
        </section>
      ) : selectedNotice ? (
        /* Notice Detail View */
        <section className="space-y-5">
          <button
            type="button"
            onClick={() => setSelectedNoticeId(undefined)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>공지사항 목록으로</span>
          </button>

          <article className="border border-[#DDE4EC] bg-white p-6 sm:p-8 space-y-6 dark:bg-[#1A1A1A] dark:border-white/10">
            <div className="space-y-2 border-b border-[#DDE4EC] pb-5 dark:border-white/10">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {selectedNotice.isPinned && (
                  <span className="inline-flex items-center gap-1 rounded-sm bg-[#183B60] px-2 py-0.5 font-bold text-white dark:bg-[#C9F56A] dark:text-[#080808]">
                    <Pin className="h-3 w-3" />
                    중요 공지
                  </span>
                )}
                <span className="rounded-sm bg-[#EAF2F8] border border-[#DDE4EC] px-2 py-0.5 font-semibold text-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#C9F56A]">
                  {selectedNotice.category}
                </span>
                <span className="text-[#64748B] dark:text-[#A7A7A7]">
                  담당: {selectedNotice.department}
                </span>
                <span className="text-[#64748B] dark:text-[#A7A7A7]">·</span>
                <span className="font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                  게시일: {selectedNotice.publishedAt}
                </span>
                <span className="text-[#64748B] dark:text-[#A7A7A7]">·</span>
                <span className="font-mono-num text-[#64748B] dark:text-[#A7A7A7]">
                  조회 {selectedNotice.views.toLocaleString()}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                {selectedNotice.title}
              </h2>
            </div>

            <div className="space-y-3 text-sm sm:text-base leading-relaxed text-[#212529] dark:text-[#D4D4D4]">
              {selectedNotice.content.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-5 text-xs dark:border-white/10 dark:bg-[#222222]">
              <div>
                <p className="text-[#64748B] dark:text-[#A7A7A7]">운영/적용 기간</p>
                <p className="mt-0.5 font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  {selectedNotice.operationPeriod}
                </p>
              </div>
              <div>
                <p className="text-[#64748B] dark:text-[#A7A7A7]">대상</p>
                <p className="mt-0.5 font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  {selectedNotice.targetAudience}
                </p>
              </div>
              <div>
                <p className="text-[#64748B] dark:text-[#A7A7A7]">이용 방법</p>
                <p className="mt-0.5 text-[#212529] dark:text-[#E5E5E5]">
                  {selectedNotice.howToUse}
                </p>
              </div>
              <div>
                <p className="text-[#64748B] dark:text-[#A7A7A7]">신청 방법</p>
                <p className="mt-0.5 text-[#212529] dark:text-[#E5E5E5]">
                  {selectedNotice.howToApply}
                </p>
              </div>
            </div>

            <div className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] p-4 space-y-1 text-xs text-[#212529]/85 dark:border-white/10 dark:bg-[#202020] dark:text-[#A7A7A7]">
              <p className="font-bold text-[#183B60] dark:text-[#F5F5F5]">
                유의사항 (시연 안내)
              </p>
              {selectedNotice.precautions.map((p) => (
                <p key={p}>• {p}</p>
              ))}
            </div>

            {/* Previous / Next Navigation */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-[#DDE4EC] pt-4 text-xs dark:border-white/10">
              <button
                type="button"
                disabled={!prevNotice}
                onClick={() =>
                  prevNotice && setSelectedNoticeId(prevNotice.noticeId)
                }
                className="inline-flex items-center gap-1.5 text-left text-[#212529] hover:text-[#006EB5] disabled:opacity-30 dark:text-[#D4D4D4] dark:hover:text-[#C9F56A]"
              >
                <ChevronLeft className="h-4 w-4 shrink-0" />
                <span className="truncate max-w-xs">
                  {prevNotice ? `이전글: ${prevNotice.title}` : '이전 공지 없음'}
                </span>
              </button>
              <button
                type="button"
                disabled={!nextNotice}
                onClick={() =>
                  nextNotice && setSelectedNoticeId(nextNotice.noticeId)
                }
                className="inline-flex items-center gap-1.5 text-right text-[#212529] hover:text-[#006EB5] disabled:opacity-30 dark:text-[#D4D4D4] dark:hover:text-[#C9F56A]"
              >
                <span className="truncate max-w-xs">
                  {nextNotice ? `다음글: ${nextNotice.title}` : '다음 공지 없음'}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </article>
        </section>
      ) : (
        /* Notices List View */
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  '전체',
                  '공지',
                  '운영·휴관',
                  '프로그램·행사',
                  '시스템·서비스',
                  '장서·시설',
                ] as const
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(cat);
                    setPage(1);
                  }}
                  className={`rounded-sm px-3 py-1.5 text-xs font-semibold transition-colors ${
                    categoryFilter === cat
                      ? 'bg-[#183B60] text-white dark:bg-[#F5F5F5] dark:text-[#080808]'
                      : 'border border-[#DDE4EC] bg-white text-[#64748B] hover:text-[#212529] hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-white px-3 py-1.5 focus-within:border-[#006EB5] dark:border-white/10 dark:bg-[#1A1A1A]">
                <Search className="h-3.5 w-3.5 text-[#64748B] dark:text-[#A7A7A7]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="제목, 부서 검색"
                  className="w-40 bg-transparent text-xs text-[#212529] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  setSortBy((prev) => (prev === 'latest' ? 'views' : 'latest'))
                }
                className="rounded-sm border border-[#DDE4EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#212529] hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#D4D4D4] dark:hover:bg-[#2F2F2F] whitespace-nowrap"
              >
                {sortBy === 'latest' ? '최신순' : '조회순'}
              </button>
            </div>
          </div>

          <div className="border border-[#DDE4EC] bg-white divide-y divide-[#DDE4EC] dark:bg-[#1A1A1A] dark:border-white/10 dark:divide-white/5">
            {pagedNotices.map((notice) => (
              <button
                key={notice.noticeId}
                type="button"
                onClick={() => setSelectedNoticeId(notice.noticeId)}
                className="flex w-full flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5 text-left transition-colors hover:bg-[#F5F7FA] dark:hover:bg-[#232323]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {notice.isPinned ? (
                    <span className="inline-flex items-center gap-1 rounded-sm bg-[#183B60] px-2 py-0.5 text-[11px] font-bold text-white dark:bg-[#C9F56A] dark:text-[#080808] shrink-0">
                      <Pin className="h-3 w-3" />
                      공지
                    </span>
                  ) : (
                    <span className="font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7] w-6 shrink-0">
                      {notice.noticeId}
                    </span>
                  )}
                  <span className="rounded-sm bg-[#EAF2F8] border border-[#DDE4EC] px-2 py-0.5 text-[11px] font-semibold text-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#C9F56A] shrink-0">
                    {notice.category}
                  </span>
                  <span className="truncate text-sm font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                    {notice.title}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-[11px] text-[#64748B] dark:text-[#A7A7A7] shrink-0 pl-8 sm:pl-0">
                  <span>{notice.department}</span>
                  <span className="font-mono-num">{notice.publishedAt}</span>
                  <span className="font-mono-num hidden md:inline">
                    조회 {notice.views}
                  </span>
                </div>
              </button>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-1.5 pt-2">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p)}
                  className={`h-8 w-8 rounded-sm font-mono-num text-xs font-bold ${
                    p === page
                      ? 'bg-[#183B60] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                      : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#F5F5F5] dark:hover:bg-[#303030]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-2.5 text-[11px] text-[#64748B] dark:border-white/10 dark:bg-[#181818] dark:text-[#A7A7A7]">
            <Info className="h-3.5 w-3.5 shrink-0 text-[#006EB5] dark:text-[#C9F56A]" />
            <span>
              게시된 공지사항 및 조회 수는 중앙도서관 웹사이트 시연을 위한 가상 콘텐츠입니다.
            </span>
          </div>
        </section>
      )}
    </div>
  );
};
