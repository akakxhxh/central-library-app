import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Compass,
  Heart,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  fetchMyRecommendationsApi,
  fetchPublicPopularRecommendationsApi,
  getFriendlyApiErrorMessage,
} from '../../services/libraryService';
import {
  AppRoute,
  Book,
  MemberProfile,
  MemberRecommendationsResult,
  PublicPopularRecommendationsResult,
  RecommendationItem,
  RecommendationSection,
  RecommendationSectionKey,
} from '../../types/library';
import { BookCard } from '../cards/BookCard';
import {
  BookGridSkeleton,
  CatalogErrorState,
} from '../common/CatalogFeedback';

interface PersonalizedRecommendationsPanelProps {
  currentUser: MemberProfile | null;
  mode?: 'all' | 'favorite-authors';
  onNavigate: (route: AppRoute) => void;
  onQuickAddLibrary: (book: Book) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

const COLD_START_BADGE_LABELS: Record<
  MemberRecommendationsResult['coldStartMode'],
  string
> = {
  full_hybrid: '하이브리드 4요소 활성',
  fav_and_genre_no_sim: '선호 작가·장르·인기도 활성',
  fav_only: '선호 작가·인기도 중심 (독서이력 없음)',
  history_with_sim: '독서이력·유사도·인기도 활성',
  history_no_sim: '독서이력·인기도 중심',
  cold_start_popular: '인기도 100% (초기 탐색)',
};

export const PersonalizedRecommendationsPanel: React.FC<
  PersonalizedRecommendationsPanelProps
> = ({
  currentUser,
  mode = 'all',
  onNavigate,
  onQuickAddLibrary,
  onOpenAuth,
}) => {
  const [memberData, setMemberData] =
    useState<MemberRecommendationsResult | null>(null);
  const [publicPopular, setPublicPopular] =
    useState<PublicPopularRecommendationsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [expandedSections, setExpandedSections] = useState<
    Partial<Record<RecommendationSectionKey, RecommendationItem[]>>
  >({});
  const [expandingKey, setExpandingKey] =
    useState<RecommendationSectionKey | null>(null);

  const favAuthorSignature = currentUser
    ? currentUser.favoriteAuthorIds.join(',')
    : '';
  const memberId = currentUser?.memberId ?? null;

  useEffect(() => {
    setExpandedSections({});
    const controller = new AbortController();

    if (!memberId) {
      setMemberData(null);
      if (mode === 'favorite-authors') {
        setPublicPopular(null);
        setLoading(false);
        setError(null);
        return () => controller.abort();
      }
      setLoading(true);
      setError(null);
      fetchPublicPopularRecommendationsApi({ limit: 12 }, controller.signal)
        .then((res) => setPublicPopular(res))
        .catch((err) => {
          if ((err as { name?: string })?.name === 'AbortError') return;
          setError(getFriendlyApiErrorMessage(err));
          setPublicPopular(null);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
      return () => controller.abort();
    }

    setPublicPopular(null);
    setLoading(true);
    setError(null);
    fetchMyRecommendationsApi(
      mode === 'favorite-authors'
        ? { section: 'favorite-authors', limit: 24 }
        : { section: 'all', limit: 6 },
      controller.signal
    )
      .then((res) => setMemberData(res))
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setError(getFriendlyApiErrorMessage(err));
        setMemberData(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [memberId, favAuthorSignature, mode, reloadNonce]);

  const handleToggleExpandSection = async (key: RecommendationSectionKey) => {
    if (expandedSections[key]) {
      setExpandedSections((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    setExpandingKey(key);
    try {
      const res = await fetchMyRecommendationsApi({
        section: key,
        page: 1,
        limit: 18,
      });
      const sectionMap: Record<RecommendationSectionKey, RecommendationSection> = {
        personalized: res.sections.personalized,
        'favorite-authors': res.sections.favoriteAuthors,
        'preferred-genre': res.sections.preferredGenre,
        'similar-readers': res.sections.similarReaders,
        popular: res.sections.popular,
      };
      setExpandedSections((prev) => ({
        ...prev,
        [key]: sectionMap[key].items,
      }));
    } catch {
      // keep existing items if expansion fails
    } finally {
      setExpandingKey(null);
    }
  };

  if (!currentUser) {
    return (
      <div className="space-y-8">
        <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-8 sm:p-10 text-center space-y-4 dark:border-white/10 dark:bg-[#1A1A1A]">
          <Sparkles className="h-9 w-9 text-[#006EB5] dark:text-[#C9F56A] mx-auto" />
          <h2 className="text-xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
            {mode === 'favorite-authors'
              ? '로그인 후 선호 작가의 신작과 대표작을 받아보세요'
              : '로그인 후 나만의 맞춤형 추천을 받아보세요'}
          </h2>
          <p className="text-sm text-[#64748B] dark:text-[#A7A7A7] max-w-lg mx-auto">
            선호 작가(전거제어 통합)와 대출·독서 기록을 바탕으로 중앙도서관이 개인 맞춤형 도서를 추천해 드립니다.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="rounded-full bg-[#006EB5] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808]"
            >
              로그인하기
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="rounded-full border border-[#DDE4EC] bg-white px-6 py-2.5 text-sm font-semibold text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5]"
            >
              회원가입
            </button>
          </div>
        </div>

        {mode === 'all' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="text-lg font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                  도서관 인기 추천 도서
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                  {publicPopular?.algorithmNote ??
                    '비로그인 상태에서는 원본 장서 누적 대출 통계 기준 인기 도서를 제공합니다.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'explore', tab: 'popular' })}
                className="text-xs font-bold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
              >
                인기 도서 더보기 →
              </button>
            </div>

            {loading ? (
              <BookGridSkeleton count={6} />
            ) : error ? (
              <CatalogErrorState
                message={error}
                onRetry={() => setReloadNonce((n) => n + 1)}
              />
            ) : publicPopular && publicPopular.items.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                {publicPopular.items.map((item) => (
                  <BookCard
                    key={item.book.isbn}
                    book={item.book}
                    onSelect={(id, isbn) => onNavigate({ name: 'book', bookId: id, isbn })}
                    onQuickAddLibrary={onQuickAddLibrary}
                    recommendationReason={item.primaryReason}
                  />
                ))}
              </div>
            ) : null}
          </section>
        )}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-28 animate-pulse rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] dark:border-white/5 dark:bg-[#1C1C1C]" />
        <BookGridSkeleton count={6} />
      </div>
    );
  }

  if (error) {
    return (
      <CatalogErrorState
        message={error}
        onRetry={() => setReloadNonce((n) => n + 1)}
      />
    );
  }

  if (!memberData) return null;

  if (mode === 'favorite-authors') {
    const favSection = memberData.sections.favoriteAuthors;
    return (
      <section className="space-y-5">
        <div className="rounded-xl border border-[#DDE4EC] bg-[#EAF2F8] p-4 flex flex-wrap items-center justify-between gap-3 dark:border-white/10 dark:bg-[#1A1A1A]">
          <div>
            <h2 className="text-base font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              {favSection.title}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A7A7A7]">
              {favSection.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'my-library', tab: 'authors' })}
            className="rounded-full bg-white border border-[#DDE4EC] px-4 py-1.5 text-xs font-bold text-[#006EB5] hover:bg-[#D5E7F5] dark:border-white/10 dark:bg-[#252525] dark:text-[#C9F56A]"
          >
            선호 작가 관리
          </button>
        </div>

        {!favSection.available ? (
          <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-10 text-center space-y-3 dark:border-white/5 dark:bg-[#1A1A1A]">
            <BookOpen className="h-8 w-8 text-[#006EB5] dark:text-[#C9F56A] mx-auto" />
            <p className="text-sm text-[#64748B] dark:text-[#A7A7A7]">
              {favSection.emptyNotice}
            </p>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'my-library', tab: 'authors' })}
              className="rounded-full bg-[#006EB5] px-5 py-2 text-xs font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808]"
            >
              선호 작가 선택하기
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {favSection.items.map((item) => (
              <BookCard
                key={item.book.isbn}
                book={item.book}
                onSelect={(id, isbn) => onNavigate({ name: 'book', bookId: id, isbn })}
                onQuickAddLibrary={onQuickAddLibrary}
                recommendationReason={item.primaryReason}
              />
            ))}
          </div>
        )}
      </section>
    );
  }

  const { profileSummary, activeWeights, coldStartMode, sections } = memberData;

  const renderSection = (
    section: RecommendationSection,
    icon: React.ReactNode,
    emptyAction?: { label: string; route: AppRoute }
  ) => {
    const displayedItems = expandedSections[section.key] ?? section.items;
    const isExpanded = Boolean(expandedSections[section.key]);
    const canExpand = section.total > section.items.length;

    return (
      <section key={section.key} className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-[#006EB5] dark:text-[#C9F56A]">{icon}</span>
              <h3 className="text-lg sm:text-xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                {section.title}
              </h3>
            </div>
            <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
              {section.subtitle}
            </p>
          </div>

          {section.available && canExpand && (
            <button
              type="button"
              disabled={expandingKey === section.key}
              onClick={() => void handleToggleExpandSection(section.key)}
              className="text-xs font-bold text-[#006EB5] hover:underline disabled:opacity-50 dark:text-[#C9F56A] whitespace-nowrap shrink-0"
            >
              {expandingKey === section.key
                ? '불러오는 중...'
                : isExpanded
                  ? '간략히 보기'
                  : `더보기 (${section.total}종)`}
            </button>
          )}
        </div>

        {!section.available ? (
          <div className="rounded-xl border border-[#DDE4EC] bg-[#F5F7FA] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 dark:border-white/5 dark:bg-[#1A1A1A]">
            <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#A7A7A7]">
              {section.emptyNotice}
            </p>
            {emptyAction && (
              <button
                type="button"
                onClick={() => onNavigate(emptyAction.route)}
                className="self-start sm:self-auto rounded-full bg-[#006EB5] px-4 py-2 text-xs font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] whitespace-nowrap shrink-0"
              >
                {emptyAction.label}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {displayedItems.map((item) => (
              <BookCard
                key={`${section.key}-${item.book.isbn}`}
                book={item.book}
                onSelect={(id, isbn) => onNavigate({ name: 'book', bookId: id, isbn })}
                onQuickAddLibrary={onQuickAddLibrary}
                recommendationReason={item.primaryReason}
              />
            ))}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-9">
      {/* 1. Personalized Member Headline + Active Hybrid Weight Summary */}
      <div className="rounded-xl border border-[#DDE4EC] bg-gradient-to-br from-[#F5F7FA] via-white to-[#EAF2F8] p-5 sm:p-6 space-y-4 shadow-xs dark:border-white/10 dark:from-[#1C1C1C] dark:via-[#181818] dark:to-[#1F2418]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-[#D5E7F5] px-2.5 py-0.5 text-[11px] font-bold text-[#183B60] dark:bg-[#252525] dark:text-[#C9F56A]">
                <Sparkles className="h-3 w-3" />
                <span>PERSONALIZED HYBRID RECOMMENDATION</span>
              </span>
              <span className="rounded-md border border-[#DDE4EC] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#006EB5] dark:border-white/10 dark:bg-[#222222] dark:text-[#C9F56A]">
                {COLD_START_BADGE_LABELS[coldStartMode]}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              {memberData.memberNickname}님을 위한 개인 맞춤형 도서 추천
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
              선호 작가 {profileSummary.favoriteAuthorCount}명 · 대출 {profileSummary.loanCount}건 · 독서 기록{' '}
              {profileSummary.readingLogCount}건 (고유 열독 {profileSummary.uniqueReadCount}종 제외 적용)
              {profileSummary.uncategorizedReadCount > 0 &&
                ` · KDC 미분류 ${profileSummary.uncategorizedReadCount}종 별도 집계`}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
            {[
              { label: '선호 작가', val: `${Math.round(activeWeights.favoriteAuthor * 100)}%` },
              { label: '선호 장르', val: `${Math.round(activeWeights.genre * 100)}%` },
              { label: '독서 유사도', val: `${Math.round(activeWeights.readingSimilarity * 100)}%` },
              { label: '전체 인기도', val: `${Math.round(activeWeights.popularity * 100)}%` },
            ].map((w) => (
              <div
                key={w.label}
                className="rounded-lg border border-[#DDE4EC] bg-white px-3 py-2 text-center dark:border-white/10 dark:bg-[#222222]"
              >
                <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">{w.label}</p>
                <p className="font-mono-num text-sm font-extrabold text-[#006EB5] dark:text-[#C9F56A]">
                  {w.val}
                </p>
              </div>
            ))}
          </div>
        </div>

        {profileSummary.emptyReasonNotice && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[#006EB5]/25 bg-[#EAF2F8] px-4 py-3 text-xs text-[#183B60] dark:border-[#C9F56A]/25 dark:bg-[#222222] dark:text-[#E5E5E5]">
            <p className="leading-relaxed">{profileSummary.emptyReasonNotice}</p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate({ name: 'my-library', tab: 'authors' })}
                className="rounded-full bg-[#006EB5] px-3.5 py-1.5 font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808]"
              >
                선호 작가 설정
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'explore', tab: 'all' })}
                className="rounded-full border border-[#DDE4EC] bg-white px-3.5 py-1.5 font-semibold text-[#183B60] hover:bg-[#F5F7FA] dark:border-white/10 dark:bg-[#2A2A2A] dark:text-[#F5F5F5]"
              >
                도서 둘러보기
              </button>
            </div>
          </div>
        )}

        <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
          {memberData.weightsNote}
        </p>
      </div>

      {/* 2. Comprehensive Personalized Recommendations */}
      {renderSection(sections.personalized, <Sparkles className="h-5 w-5" />)}

      {/* 3. Favorite Author Works */}
      {renderSection(
        sections.favoriteAuthors,
        <Heart className="h-5 w-5" />,
        {
          label: '선호 작가 선택하기',
          route: { name: 'my-library', tab: 'authors' },
        }
      )}

      {/* 4. Preferred Genre Books */}
      {renderSection(
        sections.preferredGenre,
        <Compass className="h-5 w-5" />,
        {
          label: '분야별 인기 도서 보기',
          route: { name: 'explore', tab: 'kdc' },
        }
      )}

      {/* 5. Similar Readers' Books */}
      {renderSection(
        sections.similarReaders,
        <Users className="h-5 w-5" />,
        {
          label: '독서 기록 관리하기',
          route: { name: 'reading-logs' },
        }
      )}

      {/* 6. Unread Popular Books */}
      {renderSection(sections.popular, <TrendingUp className="h-5 w-5" />)}
    </div>
  );
};
