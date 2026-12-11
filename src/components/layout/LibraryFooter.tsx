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
    <footer className="border-t border-[#DDE4EC] bg-[#F5F7FA] text-xs text-[#64748B] dark:border-white/10 dark:bg-[#0D0D0D] dark:text-[#A7A7A7]">
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <CentralLibraryMark className="h-8 w-8" />
            <div>
              <p className="text-sm font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                {BRAND_CONFIG.name}
              </p>
              <p className="font-display text-[10px] font-semibold tracking-[0.14em] text-[#006EB5] dark:text-[#7CC4FA]">
                {BRAND_CONFIG.englishName}
              </p>
            </div>
          </div>

          <nav
            aria-label="하단 정책 및 안내 링크"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px]"
          >
            <button
              type="button"
              onClick={() => onNavigate({ name: 'legal', doc: 'privacy' })}
              className="font-bold text-[#183B60] hover:text-[#006EB5] dark:text-[#F5F5F5] dark:hover:text-[#7CC4FA]"
            >
              개인정보처리방침
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'legal', doc: 'terms' })}
              className="hover:text-[#006EB5] dark:hover:text-[#F5F5F5]"
            >
              이용약관
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'legal', doc: 'regulations' })}
              className="hover:text-[#006EB5] dark:hover:text-[#F5F5F5]"
            >
              도서관 운영규정
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'legal', doc: 'accessibility' })}
              className="hover:text-[#006EB5] dark:hover:text-[#F5F5F5]"
            >
              웹 접근성 안내
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'sitemap' })}
              className="font-semibold text-[#006EB5] hover:text-[#183B60] dark:text-[#7CC4FA] dark:hover:text-[#F5F5F5]"
            >
              사이트맵
            </button>
          </nav>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#DDE4EC] pt-5 dark:border-white/10">
          <div className="space-y-1">
            <p className="font-medium text-[#334155] dark:text-[#D4D4D4]">
              {BRAND_CONFIG.copyright}
            </p>
            <p className="text-[11px] leading-relaxed text-[#64748B] dark:text-[#A7A7A7]">
              본 웹사이트는 공공도서관 서비스 시연용 웹사이트입니다. 실제 기관의 주소·전화번호·운영시간이 아니며, 도서·작가·회원·독서기록·서재·커뮤니티 데이터는 데이터베이스와 연동되어 있습니다.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate({ name: 'admin' })}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-md border border-[#DDE4EC] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#334155] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-[#A7A7A7] dark:hover:bg-[#252525] dark:hover:text-[#F5F5F5] whitespace-nowrap shrink-0"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-[#006EB5] dark:text-[#7CC4FA]" />
            <span>사서·관리자 전용 (시연)</span>
          </button>
        </div>
      </div>
    </footer>
  );
};
