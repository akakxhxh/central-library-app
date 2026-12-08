import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AuthorProfileImageInfo,
  fetchAuthorProfileImage,
  getAuthorFallbackStyle,
  getCachedAuthorProfileImageSync,
  isAuthorProfileImageEligible,
  markAuthorProfileImageFailed,
} from '../../services/libraryService';
import { Author } from '../../types/library';

interface AuthorAvatarProps {
  author: Pick<
    Author,
    | 'authorId'
    | 'canonicalAuthorId'
    | 'name'
    | 'profileImageUrl'
    | 'hasVerifiedImage'
    | 'representativeColor'
  >;
  sizeClass?: string;
  textClass?: string;
  priority?: boolean;
  onImageResolved?: (info: AuthorProfileImageInfo | null) => void;
}

export const AuthorAvatar: React.FC<AuthorAvatarProps> = ({
  author,
  sizeClass = 'w-full aspect-square',
  textClass = 'text-3xl',
  priority = false,
  onImageResolved,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const onImageResolvedRef = useRef(onImageResolved);
  onImageResolvedRef.current = onImageResolved;

  const targetAuthorId = author.canonicalAuthorId ?? author.authorId;
  const eligible = isAuthorProfileImageEligible(targetAuthorId);
  const prevAuthorIdRef = useRef<number>(targetAuthorId);

  const [inView, setInView] = useState<boolean>(
    () => Boolean(priority) || typeof IntersectionObserver === 'undefined'
  );
  const [imageInfo, setImageInfo] = useState<AuthorProfileImageInfo | null>(() =>
    eligible ? getCachedAuthorProfileImageSync(targetAuthorId) : null
  );
  const [imgLoaded, setImgLoaded] = useState<boolean>(false);
  const [imgFailed, setImgFailed] = useState<boolean>(false);

  // Reset state only when targetAuthorId actually changes
  useEffect(() => {
    if (prevAuthorIdRef.current === targetAuthorId) {
      if (priority || typeof IntersectionObserver === 'undefined') {
        setInView(true);
      }
      return;
    }
    prevAuthorIdRef.current = targetAuthorId;
    setImageInfo(eligible ? getCachedAuthorProfileImageSync(targetAuthorId) : null);
    setImgLoaded(false);
    setImgFailed(false);
    if (priority || typeof IntersectionObserver === 'undefined') {
      setInView(true);
    }
  }, [targetAuthorId, eligible, priority]);

  // Lazy-load observer so offscreen avatars wait until near viewport
  useEffect(() => {
    if (!eligible || inView || priority || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px 0px', threshold: 0.01 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [eligible, inView, priority, targetAuthorId]);

  // Fetch verified author profile image for visible authors
  useEffect(() => {
    if (!eligible || !inView) return;

    const existing = getCachedAuthorProfileImageSync(targetAuthorId);
    if (existing) {
      setImageInfo(existing);
      return;
    }

    const controller = new AbortController();
    fetchAuthorProfileImage(targetAuthorId, controller.signal)
      .then((info) => {
        if (controller.signal.aborted) return;
        setImageInfo(info);
      })
      .catch(() => {
        // Ignore AbortError when unmounting or navigating away
      });

    return () => {
      controller.abort();
    };
  }, [eligible, inView, targetAuthorId]);

  const directPropUrl =
    author.profileImageUrl && author.hasVerifiedImage ? author.profileImageUrl : null;
  const activeUrl =
    !imgFailed && imageInfo?.hasVerifiedImage && imageInfo.imageUrl
      ? imageInfo.imageUrl
      : !imgFailed
        ? directPropUrl
        : null;

  const handleImageError = useCallback(() => {
    if (!activeUrl) return;
    setImgLoaded(false);
    setImgFailed(true);
    const fallback = markAuthorProfileImageFailed(targetAuthorId, activeUrl);
    setImageInfo(fallback);
  }, [activeUrl, targetAuthorId]);

  // Sync browser-cached images that completed synchronously on mount
  useEffect(() => {
    if (!activeUrl) {
      setImgLoaded(false);
      return;
    }
    const imgEl = imgRef.current;
    if (imgEl && imgEl.complete) {
      if (imgEl.naturalWidth > 0) {
        setImgLoaded(true);
      } else {
        handleImageError();
      }
    }
  }, [activeUrl, handleImageError]);

  // Emit attribution only after the image actually renders successfully
  useEffect(() => {
    if (activeUrl && imgLoaded && imageInfo?.hasVerifiedImage) {
      onImageResolvedRef.current?.(imageInfo);
      return;
    }
    onImageResolvedRef.current?.(null);
  }, [activeUrl, imgLoaded, imageInfo]);

  const { color, initial } = getAuthorFallbackStyle({
    ...author,
    authorId: targetAuthorId,
  });

  return (
    <div
      ref={containerRef}
      title={
        activeUrl && imgLoaded && imageInfo?.attributionText
          ? `${author.name} (${imageInfo.attributionText})`
          : undefined
      }
      className={`relative flex items-center justify-center overflow-hidden rounded-full ring-1 ${
        activeUrl && imgLoaded
          ? 'bg-[#EAF2F8] ring-[#DDE4EC] dark:bg-[#252525] dark:ring-white/10'
          : 'ring-black/10 dark:ring-white/10 select-none'
      } ${sizeClass}`}
      style={activeUrl && imgLoaded ? undefined : { backgroundColor: color }}
      aria-label={
        activeUrl && imgLoaded
          ? `${author.name} 작가 프로필`
          : `${author.name} 작가 이니셜 프로필`
      }
    >
      {/* Initial fallback profile (stays visible until verified portrait actually loads) */}
      {(!activeUrl || !imgLoaded) && (
        <>
          <div
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'radial-gradient(circle at 28% 24%, rgba(255,255,255,0.6), transparent 60%)',
            }}
          />
          <span className={`relative z-10 font-bold text-[#111111] ${textClass}`}>
            {initial}
          </span>
        </>
      )}

      {/* Verified Wikimedia Commons portrait */}
      {activeUrl && (
        <img
          key={activeUrl}
          ref={imgRef}
          src={activeUrl}
          alt={`${author.name} 작가 프로필`}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setImgLoaded(true)}
          onError={handleImageError}
          className={`absolute inset-0 z-10 h-full w-full object-cover object-top transition-opacity duration-200 ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
};
