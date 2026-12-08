import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand';
import { AppRoute } from '../../types/library';
import { CentralLibraryMark } from './TopHeader';

interface LibraryFooterProps {
  onNavigate: (route: AppRoute) => void;
}

export const LibraryFooter: React.FC<LibraryFooterProps> = ({ onNavigate }) => {
  return (
    <footer className="mt-12 border-t border-[#DDE4EC] dark:border-white/10 pt-8 pb-10 text-xs text-[#64748B] dark:text-[#A7A7A7]">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-8">
        {/* Brand & Demo Disclaimer */}
        <div className="space-y-3 max-w-md">
          <div className="flex items-center gap-2.5">
            <CentralLibraryMark className="h-8 w-8" />
            <div>
              <p className="text-sm font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                {BRAND_CONFIG.name}
              </p>
              <p className="font-display text-[10px] font-semibold tracking-[0.14em] text-[#006EB5] dark:text-[#A7A7A7]">
                {BRAND_CONFIG.englishName}
              </p>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-[#64748B] dark:text-[#A7A7A7]">
            {BRAND_CONFIG.tagline}. 현재 웹사이트에 표시된 운영시간, 공지사항, 프로그램, 이용자 활동 및 도서 통계는 디자인·기능 시연을 위한 가상 콘텐츠이며, 공식 연락처 및 주소 정보는 추후 기관 연동 시 제공됩니다.
          </p>
        </div>

        {/* Policy & Service Links */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-8 gap-y-2.5">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'about', section: 'intro' })}
            className="text-left hover:text-[#006EB5] dark:hover:text-[#F5F5F5]"
          >
            도서관 소개
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'services', section: 'loans' })}
            className="text-left hover:text-[#006EB5] dark:hover:text-[#F5F5F5]"
          >
            이용안내
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'notices', tab: 'faq' })}
            className="text-left hover:text-[#006EB5] dark:hover:text-[#F5F5F5]"
          >
            자주 묻는 질문
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'legal', doc: 'privacy' })}
            className="text-left font-bold text-[#183B60] hover:text-[#006EB5] dark:text-[#D4D4D4] dark:hover:text-[#C9F56A]"
          >
            개인정보처리방침
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'legal', doc: 'terms' })}
            className="text-left hover:text-[#006EB5] dark:hover:text-[#F5F5F5]"
          >
            이용약관
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'legal', doc: 'email-policy' })}
            className="text-left hover:text-[#006EB5] dark:hover:text-[#F5F5F5]"
          >
            이메일 무단수집 거부
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'legal', doc: 'regulations' })}
            className="text-left hover:text-[#006EB5] dark:hover:text-[#F5F5F5]"
          >
            도서관 운영규정
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'legal', doc: 'accessibility' })}
            className="text-left hover:text-[#006EB5] dark:hover:text-[#F5F5F5]"
          >
            웹 접근성 안내
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'sitemap' })}
            className="text-left font-bold text-[#006EB5] hover:text-[#183B60] dark:text-[#F5F5F5] dark:hover:text-[#C9F56A]"
          >
            사이트맵
          </button>
        </div>
      </div>

      {/* Bottom copyright & separated Librarian/Admin entry */}
      <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#DDE4EC] dark:border-white/5 pt-4 text-[11px] text-[#64748B] dark:text-[#A7A7A7]/80">
        <p>{BRAND_CONFIG.copyright}</p>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'admin' })}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-full border border-[#DDE4EC] bg-[#EAF2F8] px-3 py-1 text-[11px] font-semibold text-[#183B60] hover:bg-[#D5E7F5] dark:border-white/10 dark:bg-[#1D1D1D] dark:text-[#A7A7A7] dark:hover:bg-[#252525] dark:hover:text-[#F5F5F5]"
        >
          <ShieldAlert className="h-3.5 w-3.5 text-[#006EB5] dark:text-current" />
          <span>사서·관리자 전용 분석 페이지 (시연)</span>
        </button>
      </div>
    </footer>
  );
};
