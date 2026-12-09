import React, { useState } from 'react';
import { Eye, EyeOff, Info, Loader2, X } from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand';
import { getFriendlyApiErrorMessage } from '../../services/libraryService';
import { REGISTER_AGE_GROUPS, RegisterAgeGroup } from '../../types/library';
import { CentralLibraryMark } from '../layout/TopHeader';

interface AuthModalProps {
  initialMode: 'login' | 'signup';
  onClose: () => void;
  onLogin: (payload: {
    email: string;
    password: string;
    rememberMe: boolean;
  }) => Promise<void>;
  onRegister: (payload: {
    email: string;
    password: string;
    passwordConfirm: string;
    nickname: string;
    ageGroup: RegisterAgeGroup;
  }) => Promise<void>;
}

const MIN_PASSWORD_LENGTH = 15;

export const AuthModal: React.FC<AuthModalProps> = ({
  initialMode,
  onClose,
  onLogin,
  onRegister,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);

  // Login fields (no hardcoded credentials or demo bypass)
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  // Signup fields
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupPasswordConfirm, setSignupPasswordConfirm] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [nickname, setNickname] = useState('');
  const [ageGroup, setAgeGroup] = useState<RegisterAgeGroup>('20대');
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [agreePrivacy, setAgreePrivacy] = useState(true);
  const [signupError, setSignupError] = useState<string | null>(null);
  const [signupSubmitting, setSignupSubmitting] = useState(false);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    const normalizedEmail = loginEmail.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
      setLoginError('올바른 이메일 주소를 입력해 주세요.');
      return;
    }
    if (!loginPassword) {
      setLoginError('비밀번호를 입력해 주세요.');
      return;
    }

    setLoginSubmitting(true);
    try {
      await onLogin({
        email: normalizedEmail,
        password: loginPassword,
        rememberMe,
      });
    } catch (err) {
      setLoginError(getFriendlyApiErrorMessage(err));
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignupError(null);

    const normalizedEmail = signupEmail.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
      setSignupError('올바른 이메일 주소를 입력해 주세요.');
      return;
    }
    if (signupPassword.length < MIN_PASSWORD_LENGTH) {
      setSignupError(`비밀번호는 최소 ${MIN_PASSWORD_LENGTH}자 이상이어야 합니다.`);
      return;
    }
    if (signupPassword !== signupPasswordConfirm) {
      setSignupError('비밀번호와 비밀번호 확인이 일치하지 않습니다.');
      return;
    }
    const trimmedNickname = nickname.trim();
    if (trimmedNickname.length < 2 || trimmedNickname.length > 30) {
      setSignupError('닉네임은 2자 이상 30자 이하로 입력해 주세요.');
      return;
    }
    if (!agreeTerms || !agreePrivacy) {
      setSignupError('필수 약관 및 개인정보 안내에 동의해 주세요.');
      return;
    }

    setSignupSubmitting(true);
    try {
      await onRegister({
        email: normalizedEmail,
        password: signupPassword,
        passwordConfirm: signupPasswordConfirm,
        nickname: trimmedNickname,
        ageGroup,
      });
    } catch (err) {
      setSignupError(getFriendlyApiErrorMessage(err));
    } finally {
      setSignupSubmitting(false);
    }
  };

  const isBusy = loginSubmitting || signupSubmitting;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#183B60]/45 backdrop-blur-xs p-4 overflow-y-auto dark:bg-black/80">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'login' ? '중앙도서관 로그인' : '중앙도서관 회원가입'}
        className="relative w-full max-w-lg rounded-xl border border-[#DDE4EC] bg-white p-6 shadow-2xl my-auto dark:border-white/10 dark:bg-[#141414]"
      >
        <button
          type="button"
          disabled={isBusy}
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#183B60] disabled:opacity-40 dark:text-[#A7A7A7] dark:hover:bg-white/10 dark:hover:text-[#F5F5F5]"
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
            disabled={isBusy}
            onClick={() => {
              setMode('login');
              setLoginError(null);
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
            disabled={isBusy}
            onClick={() => {
              setMode('signup');
              setSignupError(null);
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'signup'
                ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                : 'text-[#64748B] hover:bg-[#EAF2F8] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:bg-transparent dark:hover:text-[#F5F5F5]'
            }`}
          >
            회원가입
          </button>
        </div>

        {mode === 'login' ? (
          <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                이메일
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#212529] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7] dark:focus:ring-[#C9F56A]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                비밀번호
              </label>
              <div className="relative">
                <input
                  type={showLoginPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="비밀번호를 입력해 주세요"
                  className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2.5 pr-10 text-sm text-[#212529] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7] dark:focus:ring-[#C9F56A]"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]"
                  aria-label={showLoginPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                >
                  {showLoginPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#A7A7A7]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="accent-[#006EB5] dark:accent-[#C9F56A]"
                />
                <span>로그인 상태 유지</span>
              </label>
              <button
                type="button"
                onClick={onClose}
                className="hover:text-[#006EB5] dark:hover:text-[#F5F5F5] underline"
              >
                비회원으로 계속 둘러보기
              </button>
            </div>

            {loginError && (
              <p className="rounded-lg border border-[#C62828]/30 bg-[#C62828]/5 px-3 py-2 text-xs font-medium text-[#C62828] dark:border-[#F87171]/30 dark:bg-[#F87171]/10 dark:text-[#F87171]">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loginSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#006EB5] py-2.5 text-sm font-bold text-white hover:bg-[#183B60] disabled:opacity-50 dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a]"
            >
              {loginSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{BRAND_CONFIG.name} 로그인</span>
            </button>

            <div className="border-t border-[#DDE4EC] pt-3 text-center text-xs text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
              아직 계정이 없으신가요?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setSignupError(null);
                }}
                className="font-bold text-[#006EB5] hover:underline dark:text-[#C9F56A]"
              >
                회원가입하기
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={(e) => void handleSignupSubmit(e)} className="space-y-3.5">
            <div>
              <h2 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                {BRAND_CONFIG.name} 온라인 회원가입
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A7A7A7]">
                가입 완료 후 선호 작가 선택 단계가 이어집니다.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                이메일
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={signupEmail}
                onChange={(e) => setSignupEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2 text-sm text-[#212529] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7] dark:focus:ring-[#C9F56A]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                  비밀번호 (15자 이상)
                </label>
                <div className="relative">
                  <input
                    type={showSignupPassword ? 'text' : 'password'}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    maxLength={256}
                    autoComplete="new-password"
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    placeholder="15자 이상 입력"
                    className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2 pr-9 text-sm text-[#212529] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7] dark:focus:ring-[#C9F56A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignupPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7]"
                    aria-label={showSignupPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                  >
                    {showSignupPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                  비밀번호 확인
                </label>
                <input
                  type={showSignupPassword ? 'text' : 'password'}
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  maxLength={256}
                  autoComplete="new-password"
                  value={signupPasswordConfirm}
                  onChange={(e) => setSignupPasswordConfirm(e.target.value)}
                  placeholder="비밀번호 재입력"
                  className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2 text-sm text-[#212529] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7] dark:focus:ring-[#C9F56A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1">
                닉네임 (2~30자)
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={30}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="도서관에서 사용할 닉네임"
                className="w-full rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-3.5 py-2 text-sm text-[#212529] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:placeholder-[#A7A7A7] dark:focus:ring-[#C9F56A]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7] mb-1.5">
                연령대 선택
              </label>
              <div className="grid grid-cols-3 gap-2">
                {REGISTER_AGE_GROUPS.map((group) => (
                  <button
                    key={group}
                    type="button"
                    onClick={() => setAgeGroup(group)}
                    className={`rounded-full py-1.5 text-xs font-semibold transition-colors ${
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

            <div className="space-y-1.5 rounded-lg border border-[#DDE4EC] bg-[#EAF2F8] p-3 text-xs text-[#212529] dark:border-white/10 dark:bg-[#1F1F1F] dark:text-[#D4D4D4]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="accent-[#006EB5] dark:accent-[#C9F56A]"
                />
                <span>[필수] 중앙도서관 이용약관 동의</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreePrivacy}
                  onChange={(e) => setAgreePrivacy(e.target.checked)}
                  className="accent-[#006EB5] dark:accent-[#C9F56A]"
                />
                <span>[필수] 개인정보 수집·이용 안내 동의</span>
              </label>
            </div>

            {signupError && (
              <p className="rounded-lg border border-[#C62828]/30 bg-[#C62828]/5 px-3 py-2 text-xs font-medium text-[#C62828] dark:border-[#F87171]/30 dark:bg-[#F87171]/10 dark:text-[#F87171]">
                {signupError}
              </p>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                <Info className="h-3.5 w-3.5 text-[#006EB5] dark:text-[#C9F56A] shrink-0" />
                <span>안전한 암호화 인증 및 세션 저장</span>
              </span>
              <button
                type="submit"
                disabled={signupSubmitting}
                className="inline-flex items-center gap-2 rounded-full bg-[#006EB5] px-6 py-2.5 text-sm font-bold text-white disabled:opacity-50 hover:bg-[#183B60] dark:bg-[#C9F56A] dark:text-[#080808] dark:hover:bg-[#d8fa8a] shrink-0"
              >
                {signupSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>회원가입 완료</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
