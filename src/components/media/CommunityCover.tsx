import React from 'react';
import { KDC_COLOR_MAP } from '../../data/mockBooks';
import { Author, Community } from '../../types/library';
import { AuthorAvatar } from './AuthorAvatar';

interface CommunityCoverProps {
  community: Community;
  author?: Author;
  className?: string;
}

export const CommunityCover: React.FC<CommunityCoverProps> = ({
  community,
  author,
  className = '',
}) => {
  const authorIdForAvatar = community.canonicalAuthorId ?? community.authorId;
  const resolvedAuthor: Author | undefined =
    author ??
    (community.type === 'author' && authorIdForAvatar
      ? {
          authorId: authorIdForAvatar,
          canonicalAuthorId: authorIdForAvatar,
          name:
            community.canonicalAuthorName ??
            community.authorName ??
            community.name.replace(/\s*독서모임$/, '').trim(),
          primaryKdc: community.kdcCode ?? null,
          representativeColor: community.representativeColor || '#006EB5',
          hasVerifiedImage: false,
          identityStatus: community.identityStatus ?? undefined,
          bookCount: community.authorBookCount ?? undefined,
          totalLoans: community.authorTotalLoans ?? undefined,
          isRealData: true,
        }
      : undefined);

  if (community.type === 'author' && resolvedAuthor) {
    return (
      <div
        className={`relative aspect-square w-full overflow-hidden rounded-lg border border-[#DDE4EC] bg-[#EAF2F8] p-4 flex items-center justify-center dark:border-white/10 dark:bg-[#202020] ${className}`}
      >
        <div className="w-4/5">
          <AuthorAvatar author={resolvedAuthor} textClass="text-4xl" />
        </div>
      </div>
    );
  }

  const bgColor = community.kdcCode
    ? KDC_COLOR_MAP[community.kdcCode]
    : community.representativeColor || '#D5E7F5';
  const badgeText = community.kdcCode
    ? `KDC ${community.kdcCode}`
    : community.type === 'mixed'
      ? '작가 · 분야'
      : '독서 커뮤니티';
  const mainLabel =
    community.kdcCode ||
    (community.type === 'mixed' ? 'MIXED' : 'BOOK');

  return (
    <div
      className={`relative aspect-square w-full overflow-hidden rounded-lg border border-black/10 p-4 flex flex-col justify-between select-none ${className}`}
      style={{ backgroundColor: bgColor }}
    >
      <svg
        viewBox="0 0 160 160"
        className="absolute inset-0 h-full w-full opacity-20"
        aria-hidden="true"
      >
        <circle cx="132" cy="128" r="56" fill="#080808" />
        <circle cx="32" cy="36" r="24" fill="none" stroke="#080808" strokeWidth="2" />
      </svg>

      <div className="relative z-10 flex items-center justify-between text-[#111111]">
        <span className="font-mono-num text-xs font-semibold">
          {badgeText}
        </span>
        <span className="text-[11px] font-medium text-[#111111]/70">
          커뮤니티
        </span>
      </div>

      <div className="relative z-10 text-[#111111]">
        <p className="font-mono-num text-2xl font-extrabold tracking-tight">
          {mainLabel}
        </p>
        <p className="mt-1 text-sm font-bold leading-snug line-clamp-2 break-keep">
          {community.name}
        </p>
      </div>
    </div>
  );
};
