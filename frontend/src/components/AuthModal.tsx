import React, { useState, useEffect } from 'react';
import { AutoReachLogo } from './AutoReachLogo';
import { apiLogin, apiRegister } from '../api';
import type { AuthUser } from '../types';
import { Loader2, AlertCircle } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
  initialMode?: 'login' | 'register';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialMode = 'login',
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError(null);
      setShowPassword(false);
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError(null);
    setShowPassword(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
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
        aria-label={mode === 'login' ? 'Sign in' : 'Create account'}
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

        <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#18181B] mb-1.5">
          {mode === 'login' ? 'Welcome back' : 'Create your account'}
        </h1>
        <p className="text-[14.5px] text-[#52525B] mb-5 leading-[1.45]">
          {mode === 'login'
            ? 'Sign in to see your openings and the emails you have sent.'
            : 'Free for students. Takes under a minute. You add your batch and resume later.'}
        </p>

        <form onSubmit={handleSubmit}>
          {error && (
            <div className="mb-4 px-3 py-2.5 rounded-[4px] bg-red-50 border border-red-200 text-red-700 text-[13px] flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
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

          <div>
            <label
              htmlFor="auth-password"
              className="block font-semibold text-[13.5px] text-[#18181B] mb-1.5"
            >
              Password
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

          <button
            type="submit"
            disabled={loading}
            className="w-full h-[44px] rounded-[4px] border border-[#F5B400] bg-[#F5B400] hover:bg-[#E5A700] hover:border-[#E5A700] text-[#18181B] text-[14.5px] font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#18181B] focus-visible:outline-offset-2"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{mode === 'login' ? 'Signing in...' : 'Creating account...'}</span>
              </>
            ) : (
              <span>{mode === 'login' ? 'Sign in' : 'Create account'}</span>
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
            ) : (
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
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
