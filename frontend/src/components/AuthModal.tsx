import React, { useState, useEffect } from 'react';
import { AutoReachLogo } from './AutoReachLogo';
import {
  apiLogin,
  apiRegister,
  apiGetAuthProviders,
  apiForgotPassword,
  apiResetPassword,
} from '../api';
import type { AuthUser } from '../types';
import { Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
  initialMode?: 'login' | 'register';
}

type AuthModalMode = 'login' | 'register' | 'forgot';

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialMode = 'login',
}) => {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError(null);
      setNotice(null);
      setShowPassword(false);
      setResetStep('request');
      apiGetAuthProviders().then((p) => setGoogleEnabled(Boolean(p.googleEnabled)));
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const switchMode = (nextMode: AuthModalMode) => {
    setMode(nextMode);
    setError(null);
    setNotice(null);
    setShowPassword(false);
    setResetStep('request');
  };

  const handleGoogleContinue = () => {
    setError(null);
    setNotice(null);
    if (!googleEnabled) {
      setError('Google Sign-In is not configured on this server yet. Please use your email and password.');
      return;
    }
    window.location.href = '/api/auth/google/start';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      if (mode === 'forgot') {
        if (resetStep === 'request') {
          const res = await apiForgotPassword(email);
          if (res.success) {
            setNotice(res.message || 'Check your email for the 6-digit reset code.');
            setResetStep('verify');
          } else {
            setError(res.error || 'Could not send reset code.');
          }
        } else {
          const res = await apiResetPassword(email, resetCode, password);
          if (res.success && res.user) {
            onSuccess(res.user);
            onClose();
          } else {
            setError(res.error || 'Invalid or expired reset code.');
          }
        }
        return;
      }

      if (mode === 'register') {
        const result = await apiRegister(email, password, name);
        if (result.success && result.user) {
          onSuccess(result.user);
          onClose();
        } else {
          setError(result.error || 'Registration failed. Please check your information.');
        }
      } else {
        const result = await apiLogin(email, password);
        if (result.success && result.user) {
          onSuccess(result.user);
          onClose();
        } else {
          setError(result.error || 'Invalid email or password. Please try again.');
        }
      }
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'login' ? 'Sign in' : mode === 'register' ? 'Create account' : 'Reset password'}
        className="relative w-full max-w-[440px] bg-white border border-[#BDBDC4] rounded-[8px] shadow-[0_12px_32px_rgba(0,0,0,0.14)] px-8 pt-7 pb-[26px] text-[#18181B]"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3.5 right-4 px-2 py-1 text-[22px] leading-none text-[#52525B] hover:text-[#18181B] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#18181B] focus-visible:outline-offset-2 rounded"
        >
          ×
        </button>

        <div className="mb-5">
          <AutoReachLogo size="sm" theme="light" showBadge={false} />
        </div>

        {/* Minimal Underline Tabs */}
        {mode !== 'forgot' && (
          <div className="flex border-b border-[#D4D4D8] mb-[22px]">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-[9px] px-0.5 mr-[22px] -mb-px border-b-2 text-[14.5px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#18181B] focus-visible:outline-offset-2 ${
                mode === 'login'
                  ? 'border-[#18181B] text-[#18181B] font-semibold'
                  : 'border-transparent text-[#52525B] font-medium hover:text-[#18181B]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`py-[9px] px-0.5 -mb-px border-b-2 text-[14.5px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#18181B] focus-visible:outline-offset-2 ${
                mode === 'register'
                  ? 'border-[#18181B] text-[#18181B] font-semibold'
                  : 'border-transparent text-[#52525B] font-medium hover:text-[#18181B]'
              }`}
            >
              Create account
            </button>
          </div>
        )}

        <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#18181B] mb-1.5">
          {mode === 'login'
            ? 'Welcome back'
            : mode === 'register'
              ? 'Create your account'
              : 'Reset your password'}
        </h1>
        <p className="text-[14.5px] text-[#52525B] mb-5 leading-[1.45]">
          {mode === 'login'
            ? 'Sign in to see your openings and the emails you have sent.'
            : mode === 'register'
              ? 'Free for students. Takes under a minute. You add your batch and resume later.'
              : resetStep === 'request'
                ? 'Enter your account email and we will send you a 6-digit verification code.'
                : 'Enter the 6-digit code from your email and choose a new password.'}
        </p>

        {mode !== 'forgot' && (
          <>
            <button
              type="button"
              onClick={handleGoogleContinue}
              className="w-full h-[44px] rounded-[4px] border border-[#D4D4D8] bg-white hover:bg-[#F4F4F5] text-[14.5px] font-semibold text-[#18181B] transition-colors flex items-center justify-center gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#18181B] focus-visible:outline-offset-2"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.74-2.5 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.14H1.02v3.14C3.03 21.18 7.21 24 12 24Z" />
                <path fill="#FBBC05" d="M5.03 14.03a7.2 7.2 0 0 1 0-4.06V6.83H1.02a12 12 0 0 0 0 10.34l4.01-3.14Z" />
                <path fill="#EA4335" d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.03 2.82 1.02 6.83l4.01 3.14C6.01 6.94 8.76 4.75 12 4.75Z" />
              </svg>
              <span>Continue with Google</span>
            </button>

            <div className="flex items-center gap-3 text-[#71717A] text-[13px] my-[18px] before:content-[''] before:flex-1 before:h-px before:bg-[#D4D4D8] after:content-[''] after:flex-1 after:h-px after:bg-[#D4D4D8]">
              or use your email
            </div>
          </>
        )}

        <form onSubmit={handleSubmit}>
          {error && (
            <div className="mb-4 px-3 py-2.5 rounded-[4px] bg-red-50 border border-red-200 text-red-700 text-[13px] flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="mb-4 px-3 py-2.5 rounded-[4px] bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px] flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-full-name"
                className="block font-semibold text-[13.5px] text-[#18181B] mb-1.5"
              >
                Full name
              </label>
              <input
                id="auth-full-name"
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full h-[42px] border border-[#BDBDC4] rounded-[4px] px-3 text-[15px] text-[#18181B] bg-white mb-4 focus:outline-2 focus:outline-[#18181B] focus:outline-offset-1 focus:border-[#18181B]"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block font-semibold text-[13.5px] text-[#18181B] mb-1.5"
            >
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@college.edu"
              className="w-full h-[42px] border border-[#BDBDC4] rounded-[4px] px-3 text-[15px] text-[#18181B] bg-white mb-4 focus:outline-2 focus:outline-[#18181B] focus:outline-offset-1 focus:border-[#18181B]"
            />
          </div>

          {mode === 'forgot' && resetStep === 'verify' && (
            <div>
              <label
                htmlFor="auth-reset-code"
                className="block font-semibold text-[13.5px] text-[#18181B] mb-1.5"
              >
                6-digit verification code
              </label>
              <input
                id="auth-reset-code"
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full h-[42px] border border-[#BDBDC4] rounded-[4px] px-3 text-[15px] tracking-widest font-mono text-[#18181B] bg-white mb-4 focus:outline-2 focus:outline-[#18181B] focus:outline-offset-1 focus:border-[#18181B]"
              />
            </div>
          )}

          {(mode !== 'forgot' || resetStep === 'verify') && (
            <div>
              <label
                htmlFor="auth-password"
                className="flex justify-between font-semibold text-[13.5px] text-[#18181B] mb-1.5"
              >
                <span>{mode === 'forgot' ? 'New password' : 'Password'}</span>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="font-medium text-[#52525B] hover:text-[#18181B] underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </label>
              <div className="relative mb-5">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'login' ? 'Your password' : 'At least 6 characters'}
                  className="w-full h-[42px] border border-[#BDBDC4] rounded-[4px] pl-3 pr-16 text-[15px] text-[#18181B] bg-white focus:outline-2 focus:outline-[#18181B] focus:outline-offset-1 focus:border-[#18181B]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-[7px] px-1.5 py-1 text-[13px] font-medium text-[#52525B] hover:text-[#18181B] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#18181B] focus-visible:outline-offset-2 rounded"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-[44px] rounded-[4px] border border-[#F5B400] bg-[#F5B400] hover:bg-[#E5A700] hover:border-[#E5A700] text-[#18181B] text-[14.5px] font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#18181B] focus-visible:outline-offset-2"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {mode === 'login'
                    ? 'Signing in...'
                    : mode === 'register'
                      ? 'Creating account...'
                      : resetStep === 'request'
                        ? 'Sending code...'
                        : 'Updating password...'}
                </span>
              </>
            ) : (
              <span>
                {mode === 'login'
                  ? 'Sign in'
                  : mode === 'register'
                    ? 'Create account'
                    : resetStep === 'request'
                      ? 'Send reset code'
                      : 'Reset password & sign in'}
              </span>
            )}
          </button>

          <div className="text-center text-[13px] text-[#52525B] mt-3.5 leading-[1.5]">
            {mode === 'login' ? (
              <>
                New here?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="text-[#18181B] underline hover:opacity-80 cursor-pointer"
                >
                  Create an account
                </button>
              </>
            ) : mode === 'register' ? (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-[#18181B] underline hover:opacity-80 cursor-pointer"
                >
                  Sign in
                </button>
                <br />
                Your resume and emails stay private to you.
              </>
            ) : (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-[#18181B] underline hover:opacity-80 cursor-pointer"
              >
                Back to Sign in
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
