import React, { useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Globe,
  Lock,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import { AppRoute, Book, LibraryCollection, MemberProfile } from '../types/library';
import { LibraryCard } from '../components/cards/LibraryCard';
import { BookCover } from '../components/media/BookCover';
import { LibraryCover } from '../components/media/LibraryCover';

interface LibrariesOverviewPageProps {
  libraries: LibraryCollection[];
  books: Book[];
  currentUser: MemberProfile | null;
  onNavigate: (route: AppRoute) => void;
  onOpenCreateLibrary: () => void;
}

export const LibrariesOverviewPage: React.FC<LibrariesOverviewPageProps> = ({
  libraries,
  books,
  currentUser,
  onNavigate,
  onOpenCreateLibrary,
}) => {
  const myLibraries = currentUser
    ? libraries.filter((l) => l.ownerMemberId === currentUser.memberId)
    : [];
  const savedLibraries = currentUser
    ? libraries.filter(
        (l) =>
          l.ownerMemberId !== currentUser.memberId &&
          currentUser.savedLibraryIds.includes(l.libraryId)
      )
    : [];
  const publicLibraries = libraries.filter((l) => l.isPublic);

  return (
    <div className="space-y-9 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
            라이브러리
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
            나만의 서재를 구성하고 다른 독자들의 큐레이션을 저장해 보세요.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCreateLibrary}
          className="inline-flex items-center gap-2 rounded-full bg-[#006EB5] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
        >
          <Plus className="h-4 w-4" />
          <span>새 라이브러리 생성</span>
        </button>
      </div>

      {currentUser && (
        <section>
          <h2 className="mb-4 text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
            내가 만든 라이브러리 ({myLibraries.length})
          </h2>
          {myLibraries.length === 0 ? (
            <div className="rounded-lg border border-[#DDE4EC] bg-[#EAF2F8] p-6 text-sm text-[#64748B] dark:border-transparent dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
              아직 만든 서재가 없습니다. ‘새 라이브러리 생성’을 눌러 첫 번째 서재를 만들어보세요.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
              {myLibraries.map((lib) => (
                <LibraryCard
                  key={lib.libraryId}
                  library={lib}
                  books={books}
                  onSelect={(id) => onNavigate({ name: 'library', libraryId: id })}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {currentUser && savedLibraries.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
            저장한 라이브러리 ({savedLibraries.length})
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {savedLibraries.map((lib) => (
              <LibraryCard
                key={lib.libraryId}
                library={lib}
                books={books}
                onSelect={(id) => onNavigate({ name: 'library', libraryId: id })}
              />
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-4 text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
          다른 독자들의 공개 라이브러리 ({publicLibraries.length})
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
          {publicLibraries.map((lib) => (
            <LibraryCard
              key={lib.libraryId}
              library={lib}
              books={books}
              onSelect={(id) => onNavigate({ name: 'library', libraryId: id })}
            />
          ))}
        </div>
      </section>
    </div>
  );
};

interface LibraryDetailPageProps {
  library: LibraryCollection;
  books: Book[];
  currentUser: MemberProfile | null;
  onNavigate: (route: AppRoute) => void;
  onToggleSaveLibrary: (libraryId: number) => void;
  onToggleVisibility: (libraryId: number) => void;
  onUpdateLibraryMeta: (libraryId: number, title: string, description: string) => void;
  onAddBookToLibrary: (libraryId: number, bookId: number) => void;
  onRemoveBookFromLibrary: (libraryId: number, bookId: number) => void;
}

export const LibraryDetailPage: React.FC<LibraryDetailPageProps> = ({
  library,
  books,
  currentUser,
  onNavigate,
  onToggleSaveLibrary,
  onToggleVisibility,
  onUpdateLibraryMeta,
  onAddBookToLibrary,
  onRemoveBookFromLibrary,
}) => {
  const [sortBy, setSortBy] = useState<'default' | 'title' | 'year' | 'popular'>('default');
  const [copied, setCopied] = useState(false);
  const [editingMeta, setEditingMeta] = useState(false);
  const [draftTitle, setDraftTitle] = useState(library.title);
  const [draftDesc, setDraftDesc] = useState(library.description);
  const [showAddBookPicker, setShowAddBookPicker] = useState(false);

  const isOwner = currentUser?.memberId === library.ownerMemberId;
  const isSaved = currentUser?.savedLibraryIds.includes(library.libraryId) ?? false;

  const rawBooks = library.bookIds
    .map((id) => books.find((b) => b.bookId === id))
    .filter((b): b is Book => Boolean(b));

  const sortedBooks = [...rawBooks].sort((a, b) => {
    if (sortBy === 'title') return a.title.localeCompare(b.title, 'ko');
    if (sortBy === 'year') return (b.publishYear ?? 0) - (a.publishYear ?? 0);
    if (sortBy === 'popular') return b.loanCount - a.loanCount;
    return 0;
  });

  const candidateBooksToAdd = books.filter((b) => !library.bookIds.includes(b.bookId));

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveMeta = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim()) return;
    onUpdateLibraryMeta(library.libraryId, draftTitle.trim(), draftDesc.trim());
    setEditingMeta(false);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Library Collection Hero Header */}
      <div
        className="relative overflow-hidden rounded-xl px-6 pt-6 pb-8 text-white shadow-sm"
        style={{
          background: library.accentColor
            ? `linear-gradient(135deg, ${library.accentColor} 0%, #183B60 100%)`
            : 'linear-gradient(135deg, #006EB5 0%, #183B60 100%)',
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#183B60]/45 via-[#183B60]/65 to-[#183B60]/90 dark:to-[#141414]/95"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'libraries' })}
            className="mb-6 inline-flex items-center gap-1.5 rounded-full bg-black/35 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black/55"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>전체 라이브러리</span>
          </button>

          <div className="flex flex-col md:flex-row md:items-end gap-6">
            <div className="w-44 h-44 sm:w-52 sm:h-52 shrink-0 shadow-2xl">
              <LibraryCover library={library} books={books} />
            </div>

            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white/95">
                {library.isPublic ? (
                  <Globe className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                <span>{library.isPublic ? '공개 라이브러리' : '비공개 라이브러리'}</span>
              </div>

              {editingMeta ? (
                <form onSubmit={handleSaveMeta} className="space-y-2 max-w-xl">
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="w-full rounded-lg bg-black/50 border border-white/25 px-3 py-2 text-xl font-bold text-white focus:outline-none"
                  />
                  <input
                    type="text"
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    className="w-full rounded-lg bg-black/50 border border-white/25 px-3 py-1.5 text-sm text-white/90 focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808]"
                    >
                      저장
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingMeta(false)}
                      className="rounded-full bg-black/40 px-4 py-1.5 text-xs text-white"
                    >
                      취소
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
                    {library.title}
                  </h1>
                  <p className="text-sm text-white/90 max-w-2xl">
                    {library.description}
                  </p>
                </>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs text-white/90 pt-1">
                <span className="font-bold">{library.ownerNickname}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  저장 {library.saveCount.toLocaleString()}회
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{sortedBooks.length}권</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">업데이트 {library.updatedAt}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Action Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {!isOwner && (
            <button
              type="button"
              onClick={() => onToggleSaveLibrary(library.libraryId)}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold transition-colors ${
                isSaved
                  ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                  : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#EAF2F8] dark:border-white/25 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
              }`}
            >
              <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-white dark:fill-[#080808]' : ''}`} />
              <span>{isSaved ? '내 서재에 저장됨' : '라이브러리 저장'}</span>
            </button>
          )}

          {isOwner && (
            <>
              <button
                type="button"
                onClick={() => setShowAddBookPicker((prev) => !prev)}
                className="inline-flex items-center gap-2 rounded-full bg-[#006EB5] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
              >
                <Plus className="h-4 w-4" />
                <span>도서 추가</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleVisibility(library.libraryId)}
                className="inline-flex items-center gap-2 rounded-full border border-[#DDE4EC] bg-white px-4 py-2 text-xs font-semibold text-[#212529] hover:bg-[#EAF2F8] dark:border-white/20 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
              >
                {library.isPublic ? <Lock className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}
                <span>{library.isPublic ? '비공개로 전환' : '공개로 전환'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDraftTitle(library.title);
                  setDraftDesc(library.description);
                  setEditingMeta(true);
                }}
                className="rounded-full border border-[#DDE4EC] bg-white px-4 py-2 text-xs font-semibold text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
              >
                제목/설명 편집
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DDE4EC] bg-white px-4 py-2 text-xs font-semibold text-[#64748B] hover:text-[#183B60] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
          >
            {copied ? (
              <Check className="h-4 w-4 text-[#287A50] dark:text-[#C9F56A]" />
            ) : (
              <Share2 className="h-4 w-4" />
            )}
            <span>{copied ? '링크 복사됨' : '라이브러리 공유'}</span>
          </button>
        </div>

        {/* Sort selector */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-[#64748B] dark:text-[#A7A7A7]">정렬</span>
          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'default' | 'title' | 'year' | 'popular')
            }
            className="rounded-full border border-[#DDE4EC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#212529] focus:border-[#006EB5] focus:outline-none dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5]"
          >
            <option value="default">담은 순서</option>
            <option value="title">도서명순</option>
            <option value="year">최신 발행순</option>
            <option value="popular">인기 대출순</option>
          </select>
        </div>
      </div>

      {/* Owner Quick Add Book Panel */}
      {isOwner && showAddBookPicker && (
        <div className="rounded-lg border border-[#DDE4EC] bg-white p-4 space-y-3 shadow-xs dark:border-white/10 dark:bg-[#1D1D1D]">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
              도서관 소장 도서에서 바로 추가
            </h3>
            <button
              type="button"
              onClick={() => setShowAddBookPicker(false)}
              className="text-xs text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
            >
              닫기
            </button>
          </div>
          <div className="grid max-h-56 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 overflow-y-auto library-scroll">
            {candidateBooksToAdd.map((b) => (
              <button
                key={b.bookId}
                type="button"
                onClick={() => onAddBookToLibrary(library.libraryId, b.bookId)}
                className="flex items-center justify-between rounded-md border border-[#DDE4EC] bg-[#F5F7FA] px-3 py-2 text-left hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:hover:bg-[#323232]"
              >
                <div className="min-w-0 pr-2">
                  <p className="truncate text-xs font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                    {b.title}
                  </p>
                  <p className="truncate text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                    {b.authorNames.join(', ')}
                  </p>
                </div>
                <Plus className="h-4 w-4 shrink-0 text-[#006EB5] dark:text-[#C9F56A]" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Book List Table */}
      {sortedBooks.length === 0 ? (
        <div className="rounded-lg border border-[#DDE4EC] bg-white p-10 text-center text-sm text-[#64748B] dark:border-transparent dark:bg-[#1D1D1D] dark:text-[#A7A7A7]">
          아직 이 라이브러리에 담긴 도서가 없습니다.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#DDE4EC] bg-white dark:border-white/10 dark:bg-[#1A1A1A]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DDE4EC] text-xs font-semibold text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                <th className="py-2.5 pl-3 pr-2 w-10">#</th>
                <th className="py-2.5 px-2">도서명</th>
                <th className="py-2.5 px-2 hidden sm:table-cell">출판사 · 분야</th>
                <th className="py-2.5 px-2 hidden md:table-cell text-right">대출 수</th>
                <th className="py-2.5 pl-2 pr-3 text-right">발행연도</th>
                {isOwner && <th className="py-2.5 pr-3 w-12 text-right">제거</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDE4EC] dark:divide-white/5">
              {sortedBooks.map((book, idx) => (
                <tr
                  key={book.bookId}
                  onClick={() => onNavigate({ name: 'book', bookId: book.bookId })}
                  className="group transition-colors hover:bg-[#EAF2F8]/60 dark:hover:bg-[#252525] cursor-pointer"
                >
                  <td className="py-2.5 pl-3 pr-2 font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 shrink-0">
                        <BookCover book={book} compact />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#183B60] dark:text-[#F5F5F5]">
                          {book.title}
                        </p>
                        <p className="truncate text-xs text-[#64748B] dark:text-[#A7A7A7]">
                          {book.authorNames.join(', ')}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-2 hidden sm:table-cell text-xs text-[#64748B] dark:text-[#A7A7A7]">
                    {book.publisher} · {book.kdcName}
                  </td>
                  <td className="py-2.5 px-2 hidden md:table-cell text-right font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                    {book.loanCount.toLocaleString()}
                  </td>
                  <td className="py-2.5 pl-2 pr-3 text-right font-mono-num text-xs text-[#64748B] dark:text-[#A7A7A7]">
                    {book.publishYear}
                  </td>
                  {isOwner && (
                    <td className="py-2.5 pr-3 text-right">
                      <button
                        type="button"
                        title="서재에서 제거"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveBookFromLibrary(library.libraryId, book.bookId);
                        }}
                        className="rounded-full p-1.5 text-[#64748B] hover:bg-[#C62828]/10 hover:text-[#C62828] dark:text-[#A7A7A7] dark:hover:bg-white/10 dark:hover:text-[#F5F5F5]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
