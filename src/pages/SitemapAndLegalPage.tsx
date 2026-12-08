import React from 'react';
import { ArrowLeft, Info } from 'lucide-react';
import { LEGAL_DEMO_DOCS } from '../data/mockData';
import { LIBRARY_MEGA_MENU } from '../data/navigationMenu';
import { AppRoute } from '../types/library';

interface SitemapPageProps {
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

export const SitemapPage: React.FC<SitemapPageProps> = ({
  onNavigate,
  onOpenAuth,
}) => {
  return (
    <div className="space-y-8 pb-12">
      <div>
        <p className="text-xs font-semibold text-[#006EB5] dark:text-[#C9F56A]">
          SITE MAP
        </p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
          중앙도서관 전체 사이트맵
        </h1>
        <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
          공공도서관 정보구조와 디지털 탐색 서비스를 한눈에 확인하고 원하는 메뉴로 바로 이동하세요.
        </p>
      </div>

      {/* Structured 9-category multi-column grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {LIBRARY_MEGA_MENU.map((group) => (
          <section
            key={group.id}
            className="rounded-lg bg-white border border-[#DDE4EC] p-5 space-y-4 shadow-xs dark:bg-[#1A1A1A] dark:border-white/10"
          >
            <div className="flex items-center justify-between border-b border-[#DDE4EC] pb-3 dark:border-white/10">
              <button
                type="button"
                onClick={() => onNavigate(group.defaultRoute)}
                className="text-left group"
              >
                <span className="font-mono-num text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
                  {group.code}
                </span>
                <h2 className="text-lg font-extrabold text-[#183B60] group-hover:text-[#006EB5] dark:text-[#F5F5F5] dark:group-hover:text-[#C9F56A] transition-colors">
                  {group.label}
                </h2>
              </button>
            </div>

            <div className="space-y-4">
              {group.columns.map((col) => (
                <div key={col.heading} className="space-y-1.5">
                  <h3 className="text-xs font-bold text-[#64748B] dark:text-[#A7A7A7]">
                    {col.heading}
                  </h3>
                  <ul className="space-y-1">
                    {col.items.map((item) => (
                      <li key={item.label}>
                        <button
                          type="button"
                          onClick={() => onNavigate(item.route)}
                          className="text-xs sm:text-sm text-[#212529] hover:text-[#006EB5] hover:underline text-left dark:text-[#E5E5E5] dark:hover:text-[#C9F56A]"
                        >
                          · {item.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ))}

        {/* Website Policy & Member Account Utility Card */}
        <section className="rounded-lg bg-white border border-[#DDE4EC] p-5 space-y-4 shadow-xs dark:bg-[#1A1A1A] dark:border-white/10">
          <div className="border-b border-[#DDE4EC] pb-3 dark:border-white/10">
            <span className="font-mono-num text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
              10
            </span>
            <h2 className="text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              홈페이지 이용안내 · 회원정보
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs sm:text-sm">
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold text-[#64748B] dark:text-[#A7A7A7]">
                홈페이지 정책 (시연)
              </h3>
              <ul className="space-y-1">
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ name: 'legal', doc: 'privacy' })
                    }
                    className="text-[#212529] hover:text-[#006EB5] dark:text-[#E5E5E5] dark:hover:text-[#C9F56A]"
                  >
                    · 개인정보처리방침
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate({ name: 'legal', doc: 'terms' })}
                    className="text-[#212529] hover:text-[#006EB5] dark:text-[#E5E5E5] dark:hover:text-[#C9F56A]"
                  >
                    · 이용약관
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ name: 'legal', doc: 'email-policy' })
                    }
                    className="text-[#212529] hover:text-[#006EB5] dark:text-[#E5E5E5] dark:hover:text-[#C9F56A]"
                  >
                    · 이메일 무단수집 거부
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ name: 'legal', doc: 'regulations' })
                    }
                    className="text-[#212529] hover:text-[#006EB5] dark:text-[#E5E5E5] dark:hover:text-[#C9F56A]"
                  >
                    · 도서관 운영규정
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ name: 'legal', doc: 'accessibility' })
                    }
                    className="text-[#212529] hover:text-[#006EB5] dark:text-[#E5E5E5] dark:hover:text-[#C9F56A]"
                  >
                    · 웹 접근성 안내
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xs font-bold text-[#64748B] dark:text-[#A7A7A7]">
                회원 · 관리
              </h3>
              <ul className="space-y-1">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="text-[#212529] hover:text-[#006EB5] dark:text-[#E5E5E5] dark:hover:text-[#C9F56A]"
                  >
                    · 로그인
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="text-[#212529] hover:text-[#006EB5] dark:text-[#E5E5E5] dark:hover:text-[#C9F56A]"
                  >
                    · 회원가입
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate({ name: 'admin' })}
                    className="text-[#64748B] hover:text-[#006EB5] dark:text-[#A7A7A7] dark:hover:text-[#C9F56A]"
                  >
                    · 사서·관리자 전용(시연)
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

interface LegalDocPageProps {
  docKey: 'privacy' | 'terms' | 'email-policy' | 'regulations' | 'accessibility';
  onNavigate: (route: AppRoute) => void;
}

export const LegalDocPage: React.FC<LegalDocPageProps> = ({
  docKey,
  onNavigate,
}) => {
  const doc = LEGAL_DEMO_DOCS[docKey];

  return (
    <div className="space-y-6 pb-12 max-w-4xl">
      <button
        type="button"
        onClick={() => onNavigate({ name: 'home' })}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>홈으로 돌아가기</span>
      </button>

      <div className="rounded-lg bg-white border border-[#DDE4EC] p-6 sm:p-8 space-y-6 shadow-xs dark:bg-[#1A1A1A] dark:border-white/10">
        <div className="border-b border-[#DDE4EC] pb-4 dark:border-white/10">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
            <Info className="h-4 w-4" />
            <span>시연용 안내 문서 · 최종 업데이트 {doc.updatedAt}</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
            {doc.title}
          </h1>
        </div>

        <div className="space-y-5">
          {doc.sections.map((sec) => (
            <div key={sec.heading} className="space-y-1.5">
              <h2 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                {sec.heading}
              </h2>
              <p className="text-sm leading-relaxed text-[#212529] dark:text-[#D4D4D4]">
                {sec.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
