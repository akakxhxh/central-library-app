import React, { useState } from 'react';
import { Check, Info, Search, X } from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand';
import { AgeGroup, Author, MemberProfile } from '../../types/library';
import { CentralLibraryMark } from '../layout/TopHeader';
import { AuthorAvatar } from '../media/AuthorAvatar';

interface AuthModalProps {
  initialMode: 'login' | 'signup';
  authors: Author[];
  demoUsers: MemberProfile[];
  onClose: () => void;
  onSelectDemoLogin: (memberId: number) => void;
  onCompleteSignup: (payload: {
    loginId: string;
    nickname: string;
    ageGroup: AgeGroup;
    favoriteAuthorIds: number[];
  }) => void;
}

const AGE_GROUPS: AgeGroup[] = ['10대', '20대', '30대', '40대', '50대 이상'];

export const AuthModal: React.FC<AuthModalProps> = ({
  initialMode,
  authors,
  demoUsers,
  onClose,
  onSelectDemoLogin,
  onCompleteSignup,
}) => {
  const [mode, setMode] = useState<'login' | 'signup' | 'find-id' | 'find-pw'>(
    initialMode
  );
  const [step, setStep] = useState<1 | 2>(1);

  // Standard ID/Password demo fields
  const [loginIdInput, setLoginIdInput] = useState('seoyeon2026');
  const [passwordInput, setPasswordInput] = useState('demo1234');
  const [keepLoggedIn, setKeepLoggedIn] = useState(true);
  const [loginFeedback, setLoginFeedback] = useState<string | null>(null);

  // Signup fields
  const [signupLoginId, setSignupLoginId] = useState('');
  const [nickname, setNickname] = useState('');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('20대');
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [agreePrivacy, setAgreePrivacy] = useState(true);
  const [authorQuery, setAuthorQuery] = useState('');
  const [selectedAuthors, setSelectedAuthors] = useState<number[]>([]);

  // Find ID / PW demo state
  const [findResult, setFindResult] = useState<string | null>(null);

  const filteredAuthors = authors.filter(
    (a) =>
      a.name.toLowerCase().includes(authorQuery.trim().toLowerCase()) ||
      (a.englishName
        ?.toLowerCase()
        .includes(authorQuery.trim().toLowerCase()) ??
        false)
  );

  const toggleAuthor = (authorId: number) => {
    setSelectedAuthors((prev) => {
      if (prev.includes(authorId)) return prev.filter((id) => id !== authorId);
      if (prev.length >= 3) return prev;
      return [...prev, authorId];
    });
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = demoUsers.find(
      (u) => u.loginId.toLowerCase() === loginIdInput.trim().toLowerCase()
    );
    if (matched) {
      onSelectDemoLogin(matched.memberId);
      return;
    }
    setLoginFeedback(
      '일치하는 시연 계정이 없습니다. 아래 시연 계정을 선택하거나 새 계정으로 가입해 주세요.'
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#183B60]/45 backdrop-blur-xs p-4 overflow-y-auto dark:bg-black/80">
      <div className="relative w-full max-w-lg rounded-xl border border-[#DDE4EC] bg-white p-6 shadow-2xl my-auto dark:border-white/10 dark:bg-[#141414]">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:bg-white/10 dark:hover:text-[#F5F5F5]"
          aria-label="닫기"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Brand Identity Header */}
        <div className="mb-4 flex items-center gap-2.5">
          <CentralLibraryMark className="h-8 w-8" />
          <div>
            <p className="text-sm font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              {BRAND_CONFIG.name}
            </p>
            <p className="font-display text-[9px] font-semibold tracking-[0.16em] text-[#006EB5] dark:text-[#A7A7A7]">
              {BRAND_CONFIG.englishName}
            </p>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-[#DDE4EC] dark:border-white/10 pb-3">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setLoginFeedback(null);
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'login'
                ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                : 'text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:bg-transparent dark:hover:text-[#F5F5F5]'
            }`}
          >
            로그인
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setStep(1);
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'signup'
                ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                : 'text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:bg-transparent dark:hover:text-[#F5F5F5]'
            }`}
          >
            회원가입 · 온보딩
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('find-id');
              setFindResult(null);
            }}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'find-id'
                ? 'bg-[#D5E7F5] text-[#006EB5] font-bold dark:bg-[#252525] dark:text-[#C9F56A]'
                : 'text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
            }`}
          >
            아이디 찾기
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('find-pw');
              setFindResult(null);
            }}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'find-pw'
                ? 'bg-[#D5E7F5] text-[#006EB5] font-bold dark:bg-[#252525] dark:text-[#C9F56A]'
                : 'text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
            }`}
          >
            비밀번호 찾기
          </button>
        </div>

        {mode === 'login' ? (
          <div className="space-y-4">
            <form onSubmit={handleLoginSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                  아이디
                </label>
                <input
                  type="text"
                  value={loginIdInput}
                  onChange={(e) => setLoginIdInput(e.target.value)}
                  placeholder="시연 아이디 (예: seoyeon2026)"
                  className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7] dark:focus:ring-[#C9F56A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                  비밀번호
                </label>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="비밀번호 입력 (시연용)"
                  className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7] dark:focus:ring-[#C9F56A]"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#A7A7A7]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepLoggedIn}
                    onChange={(e) => setKeepLoggedIn(e.target.checked)}
                    className="accent-[#006EB5] dark:accent-[#C9F56A]"
                  />
                  <span>로그인 상태 유지 (시연)</span>
                </label>
                <button
                  type="button"
                  onClick={onClose}
                  className="hover:text-[#006EB5] dark:hover:text-[#F5F5F5] underline"
                >
                  비회원으로 계속 둘러보기
                </button>
              </div>

              {loginFeedback && (
                <p className="text-xs font-medium text-[#C62828] dark:text-[#F87171]">
                  {loginFeedback}
                </p>
              )}

              <button
                type="submit"
                className="w-full rounded-full bg-[#006EB5] py-2.5 text-sm font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
              >
                {BRAND_CONFIG.name} 로그인
              </button>
            </form>

            {/* Quick Demo Account Picker */}
            <div className="border-t border-[#DDE4EC] dark:border-white/10 pt-3 space-y-2">
              <p className="text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7]">
                시연용 계정 빠른 선택
              </p>
              {demoUsers.map((user) => (
                <button
                  key={user.memberId}
                  type="button"
                  onClick={() => onSelectDemoLogin(user.memberId)}
                  className="flex w-full items-center justify-between rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] p-3 text-left transition-colors hover:bg-[#EAF2F8] dark:border-white/5 dark:bg-[#202020] dark:hover:bg-[#2A2A2A]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#006EB5] text-xs font-extrabold text-white dark:bg-[#C9F56A] dark:text-[#080808]">
                      {user.nickname.charAt(0)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#183B60] dark:text-[#F5F5F5] truncate">
                        {user.nickname}{' '}
                        <span className="font-mono-num font-normal text-[#64748B] dark:text-[#A7A7A7]">
                          ({user.loginId})
                        </span>
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-[#A7A7A7] truncate">
                        {user.memberId === 1
                          ? '대출 12건 · 독서기록 10건 (결산 체험)'
                          : '신규 회원 · 기록 부족 안내 확인용'}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-[#006EB5] px-3 py-1 text-[11px] font-bold text-white shrink-0 dark:bg-[#F5F5F5] dark:text-[#080808]">
                    선택
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : mode === 'find-id' || mode === 'find-pw' ? (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
              {mode === 'find-id'
                ? '아이디 찾기 (시연 안내)'
                : '비밀번호 재설정 안내 (시연)'}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
              {mode === 'find-id'
                ? '가입 시 입력한 이름 또는 닉네임을 입력하면 시연용 계정 아이디 안내 화면을 확인할 수 있습니다.'
                : '실제 서버 인증 연동 전 단계이므로, 아래 확인 버튼을 누르면 시연용 임시 안내 메시지를 표시합니다.'}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setFindResult(
                  mode === 'find-id'
                    ? '시연용 등록 아이디 예시: seoyeon2026 (김서연) / minjun_new (박민준)'
                    : '시연 환경에서는 별도 비밀번호 초기화 없이 시연 계정으로 바로 로그인하실 수 있습니다.'
                );
              }}
              className="space-y-3"
            >
              <input
                type="text"
                required
                placeholder={
                  mode === 'find-id'
                    ? '닉네임 또는 이메일 입력'
                    : '아이디 입력 (예: seoyeon2026)'
                }
                className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
              />
              <button
                type="submit"
                className="rounded-full bg-[#006EB5] px-5 py-2 text-xs font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808]"
              >
                확인 (시연)
              </button>
            </form>
            {findResult && (
              <div className="rounded-lg border border-[#DDE4EC] bg-[#EAF2F8] p-3.5 text-xs font-medium text-[#183B60] dark:border-white/10 dark:bg-[#222222] dark:text-[#C9F56A]">
                {findResult}
              </div>
            )}
          </div>
        ) : step === 1 ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!nickname.trim() || !agreeTerms || !agreePrivacy) return;
              setStep(2);
            }}
            className="space-y-4"
          >
            <div>
              <p className="text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
                1 / 2 단계 · 약관 동의 및 기본 정보
              </p>
              <h2 className="mt-1 text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                {BRAND_CONFIG.name} 온라인 회원가입
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                  아이디 (영문/숫자)
                </label>
                <input
                  type="text"
                  required
                  value={signupLoginId}
                  onChange={(e) => setSignupLoginId(e.target.value)}
                  placeholder="예: reader2026"
                  className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                  닉네임
                </label>
                <input
                  type="text"
                  required
                  maxLength={20}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="예: 새벽독서가"
                  className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                연령대 선택
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {AGE_GROUPS.map((group) => (
                  <button
                    key={group}
                    type="button"
                    onClick={() => setAgeGroup(group)}
                    className={`rounded-full py-2 text-xs font-semibold transition-colors ${
                      ageGroup === group
                        ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                        : 'border border-[#DDE4EC] bg-[#F5F7FA] text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
                    }`}
                  >
                    {group}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-[#DDE4EC] bg-[#EAF2F8] p-3 text-xs text-[#212529] dark:border-white/10 dark:bg-[#1F1F1F] dark:text-[#D4D4D4]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="accent-[#006EB5] dark:accent-[#C9F56A]"
                />
                <span>[필수] 중앙도서관 이용약관 (시연용) 동의</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreePrivacy}
                  onChange={(e) => setAgreePrivacy(e.target.checked)}
                  className="accent-[#006EB5] dark:accent-[#C9F56A]"
                />
                <span>[필수] 개인정보 수집·이용 안내 (시연용) 동의</span>
              </label>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                <Info className="h-3.5 w-3.5 text-[#006EB5] dark:text-[#C9F56A]" />
                시연용 브라우저 세션 가입
              </span>
              <button
                type="submit"
                disabled={!nickname.trim() || !agreeTerms || !agreePrivacy}
                className="rounded-full bg-[#006EB5] px-6 py-2.5 text-sm font-bold text-white disabled:opacity-40 hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
              >
                다음: 선호 작가 선택
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
                2 / 2 단계 · 취향 온보딩
              </p>
              <h2 className="mt-1 text-lg font-bold text-[#183B60] dark:text-[#F5F5F5]">
                좋아하는 작가를 최대 3명 선택하세요
              </h2>
              <p className="mt-1 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                선택한 작가를 바탕으로 맞춤형 도서와 커뮤니티를 추천해 드립니다. ({selectedAuthors.length}/3)
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-full border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2 dark:border-white/10 dark:bg-[#252525]">
              <Search className="h-4 w-4 text-[#64748B] dark:text-[#A7A7A7]" />
              <input
                type="text"
                value={authorQuery}
                onChange={(e) => setAuthorQuery(e.target.value)}
                placeholder="작가 이름 검색"
                className="w-full bg-transparent text-sm text-[#212529] placeholder-[#64748B] focus:outline-none dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7]"
              />
            </div>

            <div className="grid max-h-[220px] grid-cols-2 sm:grid-cols-3 gap-2.5 overflow-y-auto library-scroll pr-1">
              {filteredAuthors.map((author) => {
                const isSelected = selectedAuthors.includes(author.authorId);
                return (
                  <button
                    key={author.authorId}
                    type="button"
                    onClick={() => toggleAuthor(author.authorId)}
                    className={`relative flex flex-col items-center rounded-lg border p-3 transition-colors ${
                      isSelected
                        ? 'border-[#006EB5] bg-[#D5E7F5] ring-2 ring-[#006EB5] dark:border-transparent dark:bg-[#2A2A2A] dark:ring-[#C9F56A]'
                        : 'border-[#DDE4EC] bg-[#F5F7FA] hover:bg-[#EAF2F8] dark:border-white/5 dark:bg-[#202020] dark:hover:bg-[#282828]'
                    }`}
                  >
                    <div className="w-14 h-14 mb-2">
                      <AuthorAvatar author={author} textClass="text-lg" />
                    </div>
                    <span className="text-xs font-semibold text-[#212529] dark:text-[#F5F5F5] line-clamp-1">
                      {author.name}
                    </span>
                    <span className="text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                      {author.nationality}
                    </span>
                    {isSelected && (
                      <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() =>
                  onCompleteSignup({
                    loginId: signupLoginId.trim() || `reader_${Date.now()}`,
                    nickname: nickname.trim(),
                    ageGroup,
                    favoriteAuthorIds: [],
                  })
                }
                className="text-xs font-medium text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
              >
                선호 작가 선택 건너뛰기
              </button>

              <button
                type="button"
                onClick={() =>
                  onCompleteSignup({
                    loginId: signupLoginId.trim() || `reader_${Date.now()}`,
                    nickname: nickname.trim(),
                    ageGroup,
                    favoriteAuthorIds: selectedAuthors,
                  })
                }
                className="rounded-full bg-[#006EB5] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
              >
                가입 완료 및 시작하기
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
