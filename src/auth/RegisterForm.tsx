import { useState } from 'react';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { isValidEmail, isValidMobile } from '../utils/format';

interface RegisterFormProps {
  onSuccess?: () => void;
}

export function RegisterForm({ onSuccess }: RegisterFormProps) {
  const { register, authLoading, authError, clearAuthError } = useAuth();
  const { t } = useLanguage();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (fullName.trim().length < 2) {
      setLocalError('Please enter your full name.');
      return;
    }
    if (!isValidEmail(email)) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (!isValidMobile(mobile)) {
      setLocalError('Please enter a valid mobile number.');
      return;
    }
    if (password.length < 8) {
      setLocalError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    const res = await register({ fullName, email, mobile, password, confirmPassword });
    if (res.ok && onSuccess) onSuccess();
  };

  const displayError = localError || authError;

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <div>
        <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">
          {t('auth.fullName')}
        </label>
        <input
          type="text"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Your full name"
          className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">
            {t('auth.email')}
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">
            {t('auth.mobile')}
          </label>
          <input
            type="tel"
            required
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            placeholder="+88017XXXXXXXX"
            className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
          />
        </div>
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
            placeholder="Minimum 8 characters"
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

      <div>
        <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">
          {t('auth.confirmPassword')}
        </label>
        <input
          type={showPassword ? 'text' : 'password'}
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Re-enter password"
          className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
        />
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
        {authLoading ? 'Creating account...' : t('auth.submitRegister')}
      </button>
    </form>
  );
}
