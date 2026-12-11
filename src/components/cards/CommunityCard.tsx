import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Author, Community } from '../../types/library';
import { CommunityCover } from '../media/CommunityCover';

interface CommunityCardProps {
  community: Community;
  authors?: Author[];
  postCount?: number;
  isJoined?: boolean;
  onSelect: (communityId: string) => void;
}

export const CommunityCard: React.FC<CommunityCardProps> = ({
  community,
  authors = [],
  postCount,
  isJoined,
  onSelect,
}) => {
  const targetAuthorId = community.canonicalAuthorId ?? community.authorId;
  const linkedAuthor = targetAuthorId
    ? authors.find(
        (a) => a.authorId === targetAuthorId || a.canonicalAuthorId === targetAuthorId
      )
    : undefined;
  const effectivePostCount = postCount ?? community.postCount ?? 0;
  const effectiveJoined = isJoined ?? community.isJoinedByMe ?? false;
  const typeLabel =
    community.type === 'author'
      ? '작가 커뮤니티'
      : community.type === 'kdc'
        ? community.kdcCode
          ? `KDC ${community.kdcCode}`
          : '분야 커뮤니티'
        : community.type === 'mixed'
          ? '작가·분야'
          : '독서 모임';

  return (
    <div
      onClick={() => onSelect(community.communityId)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(community.communityId);
        }
      }}
      className="group relative flex flex-col rounded-xl border border-[#DDE4EC] bg-white p-3.5 transition-all duration-200 hover:border-[#006EB5]/40 hover:bg-[#F5F7FA] hover:shadow-md cursor-pointer focus-visible:outline-2 focus-visible:outline-[#006EB5] dark:border-white/5 dark:bg-[#181818] dark:hover:border-white/15 dark:hover:bg-[#252525] dark:focus-visible:outline-[#C9F56A]"
    >
      <div className="relative mb-3 w-full">
        <CommunityCover community={community} author={linkedAuthor} />
        <span className="absolute bottom-2.5 right-2.5 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full bg-[#006EB5] text-white opacity-0 shadow-md transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 dark:bg-[#C9F56A] dark:text-[#080808]">
          <ArrowUpRight className="h-5 w-5" />
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#006EB5] dark:text-[#C9F56A]">
        <span className="truncate">{typeLabel}</span>
        {effectiveJoined && (
          <span className="text-[#287A50] dark:text-[#C9F56A] shrink-0">가입됨</span>
        )}
      </div>

      <h3 className="mt-0.5 text-[15px] font-bold text-[#212529] dark:text-[#F5F5F5] line-clamp-1">
        {community.name}
      </h3>
      <p className="mt-1 text-[13px] text-[#64748B] dark:text-[#A7A7A7] line-clamp-2 leading-snug">
        {community.recommendationReasons?.[0] || community.description}
      </p>
      <div className="mt-auto pt-2 flex items-center gap-1.5 text-[12px] text-[#64748B] dark:text-[#A7A7A7]/80">
        <span className="font-mono-num">
          참여 {community.memberCount.toLocaleString()}명
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono-num">
          게시글 {effectivePostCount.toLocaleString()}
        </span>
      </div>
    </div>
  );
};
