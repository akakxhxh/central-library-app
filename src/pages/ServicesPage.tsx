import React, { useEffect, useState } from 'react';
import { BookPlus, CheckCircle2, Info } from 'lucide-react';
import { SERVICE_GUIDES } from '../data/mockData';
import {
  AppRoute,
  HopeBookRequest,
  MemberProfile,
  ServiceSection,
} from '../types/library';

interface ServicesPageProps {
  initialSection?: ServiceSection;
  currentUser: MemberProfile | null;
  hopeRequests: HopeBookRequest[];
  onNavigate: (route: AppRoute) => void;
  onSubmitHopeBook: (payload: {
    title: string;
    author: string;
    publisher: string;
    isbn: string;
    reason: string;
  }) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

const SECTION_ORDER: ServiceSection[] = [
  'membership',
  'loans',
  'reservation',
  'hope',
  'interlibrary',
  'elibrary',
  'smart',
  'donation',
  'devices',
  'print',
  'lost',
];

export const ServicesPage: React.FC<ServicesPageProps> = ({
  initialSection = 'loans',
  currentUser,
  hopeRequests,
  onNavigate,
  onSubmitHopeBook,
  onOpenAuth,
}) => {
  const [section, setSection] = useState<ServiceSection>(initialSection);

  const [hopeTitle, setHopeTitle] = useState('');
  const [hopeAuthor, setHopeAuthor] = useState('');
  const [hopePublisher, setHopePublisher] = useState('');
  const [hopeIsbn, setHopeIsbn] = useState('');
  const [hopeReason, setHopeReason] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState(false);

  useEffect(() => {
    setSection(initialSection);
    setSubmittedNotice(false);
  }, [initialSection]);

  const guide = SERVICE_GUIDES[section];

  const handleHopeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth('login');
      return;
    }
    if (!hopeTitle.trim() || !hopeAuthor.trim()) return;
    onSubmitHopeBook({
      title: hopeTitle.trim(),
      author: hopeAuthor.trim(),
      publisher: hopePublisher.trim() || '출판사 미입력',
      isbn: hopeIsbn.trim() || 'ISBN 미입력',
      reason: hopeReason.trim() || '도서관 소장 희망',
    });
    setHopeTitle('');
    setHopeAuthor('');
    setHopePublisher('');
    setHopeIsbn('');
    setHopeReason('');
    setSubmittedNotice(true);
  };

  const myHopeRequests = currentUser
    ? hopeRequests.filter((h) => h.memberId === currentUser.memberId)
    : [];

  return (
    <div className="space-y-8 pb-12">
      <div className="border-b border-[#DDE4EC] pb-4 dark:border-white/10">
        <p className="text-[11px] font-bold tracking-[0.14em] text-[#006EB5] dark:text-[#C9F56A]">
          LIBRARY SERVICES
        </p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
          도서관 서비스 및 이용안내
        </h1>
        <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
          회원가입부터 도서 대출·반납, 희망도서 신청, 전자·스마트도서관 및 편의시설 이용 절차를 안내합니다.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Service Navigation */}
        <aside className="lg:col-span-4 border border-[#DDE4EC] bg-white divide-y divide-[#DDE4EC] dark:bg-[#1A1A1A] dark:border-white/10 dark:divide-white/5">
          {SECTION_ORDER.map((key) => {
            const item = SERVICE_GUIDES[key];
            const active = section === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSection(key)}
                className={`flex w-full items-center justify-between px-4 py-3 text-left text-xs sm:text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#183B60] text-white font-bold dark:bg-[#C9F56A] dark:text-[#080808]'
                    : 'text-[#212529] hover:bg-[#F5F7FA] dark:text-[#D4D4D4] dark:hover:bg-[#252525] dark:hover:text-[#F5F5F5]'
                }`}
              >
                <span>{item.title}</span>
              </button>
            );
          })}
        </aside>

        {/* Right Detail Content */}
        <div className="lg:col-span-8 space-y-6">
          <div className="space-y-6">
            <div className="border-b border-[#DDE4EC] pb-4 dark:border-white/10">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                {guide.title}
              </h2>
              <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
                {guide.subtitle}
              </p>
            </div>

            <p className="text-sm leading-relaxed text-[#212529] bg-[#F5F7FA] rounded-sm p-4 border border-[#DDE4EC] dark:border-white/10 dark:text-[#E5E5E5] dark:bg-[#1A1A1A]">
              {guide.summary}
            </p>

            {/* Key Criteria Grid */}
            <div className="border border-[#DDE4EC] bg-white grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#DDE4EC] dark:border-white/10 dark:bg-[#1A1A1A] dark:divide-white/10">
              {guide.highlights.map((h) => (
                <div
                  key={h.label}
                  className="p-4 space-y-1"
                >
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-[#A7A7A7]">
                    {h.label}
                  </p>
                  <p className="text-xs sm:text-sm font-bold text-[#006EB5] dark:text-[#C9F56A]">
                    {h.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Step-by-step Procedure */}
            <div className="space-y-3 pt-1">
              <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                이용 절차
              </h3>
              <div className="border border-[#DDE4EC] bg-white divide-y divide-[#DDE4EC] dark:border-white/10 dark:bg-[#1A1A1A] dark:divide-white/5">
                {guide.steps.map((st) => (
                  <div
                    key={st.step}
                    className="flex items-start gap-3.5 p-4"
                  >
                    <span className="font-mono-num text-xs font-extrabold text-white bg-[#183B60] rounded-sm px-2 py-0.5 shrink-0 mt-0.5 dark:text-[#080808] dark:bg-[#C9F56A]">
                      {st.step}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                        {st.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
                        {st.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Notes & Demo Disclosures */}
            <div className="rounded-sm bg-[#F5F7FA] border border-[#DDE4EC] p-4 space-y-1.5 dark:bg-[#1A1A1A] dark:border-white/10">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#183B60] dark:text-[#F5F5F5]">
                <Info className="h-3.5 w-3.5 text-[#006EB5] dark:text-[#C9F56A]" />
                <span>안내 및 유의사항</span>
              </div>
              <ul className="space-y-1 text-xs text-[#212529]/85 dark:text-[#A7A7A7]">
                {guide.notes.map((n) => (
                  <li key={n}>• {n}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Interactive Demo Hope-Book Application Form when section === 'hope' */}
          {section === 'hope' && (
            <div className="border-t border-[#DDE4EC] pt-6 space-y-5 dark:border-white/10">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookPlus className="h-5 w-5 text-[#006EB5] dark:text-[#C9F56A]" />
                  <h3 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                    희망도서 신청하기 (시연용)
                  </h3>
                </div>
                {currentUser && (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ name: 'my-library', tab: 'hope' })
                    }
                    className="text-xs font-semibold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
                  >
                    내 신청 현황 ({myHopeRequests.length}건) →
                  </button>
                )}
              </div>

              {submittedNotice && (
                <div className="flex items-center gap-2 rounded-sm bg-[#287A50]/10 border border-[#287A50]/40 p-3.5 text-xs font-semibold text-[#287A50] dark:bg-[#C9F56A]/15 dark:border-[#C9F56A]/40 dark:text-[#C9F56A]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    희망도서 신청이 시연용 목록에 접수되었습니다. [나의 도서관 &gt; 희망도서 신청 현황]에서도 확인하실 수 있습니다.
                  </span>
                </div>
              )}

              <form onSubmit={handleHopeSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                      도서명 *
                    </label>
                    <input
                      type="text"
                      required
                      value={hopeTitle}
                      onChange={(e) => setHopeTitle(e.target.value)}
                      placeholder="예: 다정한 물리학자의 연구실"
                      className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                      저자 *
                    </label>
                    <input
                      type="text"
                      required
                      value={hopeAuthor}
                      onChange={(e) => setHopeAuthor(e.target.value)}
                      placeholder="예: 김상욱"
                      className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                      출판사
                    </label>
                    <input
                      type="text"
                      value={hopePublisher}
                      onChange={(e) => setHopePublisher(e.target.value)}
                      placeholder="예: 동아시아"
                      className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                      ISBN (13자리)
                    </label>
                    <input
                      type="text"
                      value={hopeIsbn}
                      onChange={(e) => setHopeIsbn(e.target.value)}
                      placeholder="예: 9788962620000"
                      className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2.5 text-sm font-mono-num text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                    신청 사유
                  </label>
                  <textarea
                    rows={2}
                    value={hopeReason}
                    onChange={(e) => setHopeReason(e.target.value)}
                    placeholder="도서관 소장을 희망하는 이유를 간단히 적어주세요."
                    className="w-full rounded-sm border border-[#DDE4EC] bg-white px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:border-[#006EB5] focus:outline-none dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                    * 현재 시연용 기능으로 실제 도서관 구입 발주로 이어지지 않습니다.
                  </span>
                  <button
                    type="submit"
                    className="rounded-sm bg-[#183B60] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a] whitespace-nowrap shrink-0"
                  >
                    {currentUser ? '희망도서 신청 (시연)' : '로그인 후 신청하기'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Contextual Shortcut Bar */}
          {(section === 'loans' || section === 'reservation') && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm bg-[#F5F7FA] p-4 border border-[#DDE4EC] dark:bg-[#1A1A1A] dark:border-white/10">
              <p className="text-xs text-[#212529] dark:text-[#D4D4D4]">
                나의 현재 대출·반납 예정일 및 예약 도서 대기 현황은 [나의 도서관]에서 바로 확인할 수 있습니다.
              </p>
              <button
                type="button"
                onClick={() =>
                  onNavigate({
                    name: 'my-library',
                    tab: section === 'loans' ? 'loans' : 'reservations',
                  })
                }
                className="rounded-sm bg-[#183B60] px-4 py-2 text-xs font-bold text-white hover:bg-[#006EB5] dark:bg-[#C9F56A] dark:text-[#080808] whitespace-nowrap"
              >
                나의 이용 현황 보기
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
