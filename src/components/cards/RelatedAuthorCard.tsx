import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { AuthorProfileImageInfo } from '../../services/libraryService';
import { Author } from '../../types/library';
import { AuthorAvatar } from '../media/AuthorAvatar';

interface RelatedAuthorCardProps {
  author: Author;
  roleLabel?: string;
  canonicalName?: string;
  onSelect: (authorId: number) => void;
}

export const RelatedAuthorCard: React.FC<RelatedAuthorCardProps> = ({
  author,
  roleLabel,
  canonicalName,
  onSelect,
}) => {
  const [resolvedImage, setResolvedImage] = useState<AuthorProfileImageInfo | null>(null);
  const targetAuthorId = author.canonicalAuthorId ?? author.authorId;

  useEffect(() => {
    setResolvedImage(null);
  }, [targetAuthorId]);

  const canonicalHint =
    author.identityStatus === 'verified' &&
    canonicalName &&
    canonicalName !== author.name
      ? `대표 전거: ${canonicalName}`
      : null;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(targetAuthorId)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(targetAuthorId);
        }
      }}
      className="flex items-center gap-4 rounded-lg border border-[#DDE4EC] bg-white p-4 text-left transition-colors hover:border-[#006EB5]/40 hover:bg-[#EAF2F8] shadow-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-[#006EB5] dark:border-transparent dark:bg-[#1B1B1B] dark:hover:bg-[#252525] dark:focus-visible:outline-[#C9F56A]"
    >
      <div className="h-16 w-16 shrink-0">
        <AuthorAvatar
          author={author}
          textClass="text-2xl"
          onImageResolved={setResolvedImage}
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
          {author.name}
        </p>
        <p className="mt-1 text-xs text-[#64748B] dark:text-[#A7A7A7] line-clamp-2">
          {author.bio ||
            [
              roleLabel,
              canonicalHint,
              '작가 상세 페이지에서 연결 도서 보기',
            ]
              .filter(Boolean)
              .join(' · ')}
        </p>
        {resolvedImage && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[#64748B]/85 dark:text-[#A7A7A7]/75">
            <span className="truncate">
              {resolvedImage.artist ? `${resolvedImage.artist} · ` : ''}
              {resolvedImage.licenseShortName ?? 'Wikimedia Commons'}
            </span>
            {resolvedImage.commonsPageUrl && (
              <a
                href={resolvedImage.commonsPageUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
                className="inline-flex shrink-0 items-center gap-0.5 font-medium text-[#006EB5] hover:underline dark:text-[#C9F56A]"
              >
                <span>Wikimedia Commons</span>
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
