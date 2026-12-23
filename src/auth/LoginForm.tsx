import { useState } from 'react';
import { AlertCircle, Eye, EyeOff, Mail, Phone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { isValidEmail, isValidMobile } from '../utils/format';
import type { UserRole } from '../types';

interface LoginFormProps {
  onSuccess?: (role: UserRole) => void;
}

export function LoginForm({ onSuccess }: LoginFormProps) {
  const { login, authLoading, authError, clearAuthError } = useAuth();
  const { t } = useLanguage();
  const [method, setMethod] = useState<'email' | 'mobile'>('email');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (method === 'email' && !isValidEmail(identifier)) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (method === 'mobile' && !isValidMobile(identifier)) {
      setLocalError('Please enter a valid mobile number (10–15 digits).');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    const result = await login({ method, identifier, password });
    if (result.ok && result.role && onSuccess) {
      onSuccess(result.role);
    }
  };

  const displayError = localError || authError;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Method Tabs */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#0D0D14] p-1">
        <button
          type="button"
          onClick={() => {
            setMethod('email');
            setIdentifier('');
            setLocalError(null);
            clearAuthError();
          }}
          className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors ${
            method === 'email' ? 'bg-[#ED073B] text-white' : 'text-[#999999] hover:text-white'
          }`}
        >
          <Mail className="h-3.5 w-3.5" />
          {t('auth.emailTab')}
        </button>
        <button
          type="button"
          onClick={() => {
            setMethod('mobile');
            setIdentifier('');
            setLocalError(null);
            clearAuthError();
          }}
          className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors ${
            method === 'mobile' ? 'bg-[#ED073B] text-white' : 'text-[#999999] hover:text-white'
          }`}
        >
          <Phone className="h-3.5 w-3.5" />
          {t('auth.mobileTab')}
        </button>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">
          {method === 'email' ? t('auth.email') : t('auth.mobile')}
        </label>
        <input
          type={method === 'email' ? 'email' : 'tel'}
          required
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder={method === 'email' ? 'you@example.com' : '+88017XXXXXXXX'}
          className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
        />
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">
          {t('auth.password')}
        </label>
        <div className="relative">
          <input
            type={showPassword ? 'text' : 'password'}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] pl-4 pr-11 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#888888] hover:text-white"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {displayError && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#ED073B]/40 bg-[#ED073B]/10 p-3 text-xs leading-relaxed text-[#FFD1DC]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF426B]" />
          <span>{displayError}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={authLoading}
        className="min-h-[46px] w-full rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 crimson-glow-sm"
      >
        {authLoading ? 'Signing in...' : t('auth.submitLogin')}
      </button>
    </form>
  );
}
