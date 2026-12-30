import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { LoginForm } from '../auth/LoginForm';
import { RegisterForm } from '../auth/RegisterForm';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { isValidEmail, isValidMobile } from '../utils/format';
import type { UserRole } from '../types';

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const { canClaimAdmin, setupAdmin, authLoading, clearAuthError, sessionNotice, clearSessionNotice } =
    useAuth();
  const { lang, t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = (location.state as { from?: string } | null)?.from;
  const safeFrom =
    typeof rawFrom === 'string' && rawFrom.startsWith('/') && !rawFrom.startsWith('//')
      ? rawFrom
      : null;

  // First-run admin claim form state (rendered ONLY when backend reports zero admins & unset secrets)
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminMobile, setAdminMobile] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirm, setAdminConfirm] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);

  const handleAuthSuccess = (role: UserRole) => {
    clearSessionNotice();
    if (safeFrom) {
      if (safeFrom.startsWith('/admin') && role !== 'admin') {
        navigate('/dashboard');
        return;
      }
      navigate(safeFrom, { replace: true });
      return;
    }
    if (role === 'admin') navigate('/admin');
    else if (role === 'creator') navigate('/creator');
    else navigate('/dashboard');
  };

  const handleFirstAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    clearAuthError();

    if (adminName.trim().length < 2) {
      setAdminError('Please enter your full name.');
      return;
    }
    if (!isValidEmail(adminEmail)) {
      setAdminError('Please enter a valid admin email address.');
      return;
    }
    if (!isValidMobile(adminMobile)) {
      setAdminError('Please enter a valid mobile number (10–15 digits).');
      return;
    }
    if (adminPassword.length < 8) {
      setAdminError('Admin password must be at least 8 characters long.');
      return;
    }
    if (adminPassword !== adminConfirm) {
      setAdminError('Passwords do not match.');
      return;
    }

    const res = await setupAdmin({
      fullName: adminName,
      email: adminEmail,
      mobile: adminMobile,
      password: adminPassword,
      confirmPassword: adminConfirm,
    });
    if (res.ok && res.role === 'admin') {
      navigate('/admin');
    } else {
      setAdminError(res.error ?? 'Unable to initialize administrator account.');
    }
  };

  return (
    <div className="mx-auto max-w-lg space-y-6 py-4">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-white sm:text-3xl">
          {mode === 'login' ? t('auth.loginTitle') : t('auth.registerTitle')}
        </h1>
        <p className="mt-2 text-xs text-[#999999]">
          {lang === 'bn'
            ? 'POM POM GROUP স্বাধীন ও নিরাপদ অ্যাকাউন্ট সিস্টেম (Cloudflare D1)।'
            : 'Independent POM POM GROUP authentication powered by Cloudflare D1.'}
        </p>
      </div>

      {sessionNotice &&
        sessionNotice.trim().toLowerCase() !== 'authentication required.' &&
        sessionNotice.trim().toLowerCase() !== 'authentication required' && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-100">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>{sessionNotice}</span>
          </div>
        )}

      <div className="rounded-2xl border border-white/10 bg-[#15151D] p-4 sm:p-6 shadow-2xl">
        <div className="mb-5 flex border-b border-white/10">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              clearAuthError();
            }}
            className={`flex-1 border-b-2 pb-3 text-sm font-semibold transition-colors ${
              mode === 'login'
                ? 'border-[#ED073B] text-white'
                : 'border-transparent text-[#888888] hover:text-white'
            }`}
          >
            {lang === 'bn' ? 'লগইন' : 'Login'}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              clearAuthError();
            }}
            className={`flex-1 border-b-2 pb-3 text-sm font-semibold transition-colors ${
              mode === 'register'
                ? 'border-[#ED073B] text-white'
                : 'border-transparent text-[#888888] hover:text-white'
            }`}
          >
            {lang === 'bn' ? 'রেজিস্টার' : 'Register'}
          </button>
        </div>

        {mode === 'login' ? (
          <LoginForm onSuccess={handleAuthSuccess} />
        ) : (
          <RegisterForm onSuccess={() => navigate('/dashboard')} />
        )}
      </div>

      {/* One-time First-Run Admin Claim — strictly hidden once secrets are set or an admin exists */}
      {canClaimAdmin && (
        <div className="rounded-2xl border border-[#ED073B]/40 bg-[#15151D] p-4 sm:p-6 shadow-2xl">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ED073B]/15 text-[#FF426B]">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-white">
                {lang === 'bn' ? 'প্রথমবার অ্যাডমিন অ্যাকাউন্ট তৈরি করুন' : 'Initial Administrator Setup'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#BBBBBB]">
                {lang === 'bn'
                  ? 'শুধুমাত্র সার্ভার-অনুমোদিত অ্যাডমিন অ্যাকাউন্ট এই ফর্মটি একবার ব্যবহার করতে পারবেন। প্রথম অ্যাডমিন তৈরির পর এটি স্থায়ীভাবে বন্ধ হয়ে যাবে।'
                  : 'Only the server-authorized administrator account can complete this one-time setup. It locks permanently once created.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleFirstAdminSetup} className="mt-5 space-y-3">
            <input
              type="text"
              required
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              placeholder="Administrator Full Name"
              className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="email@example.com"
                className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
              />
              <input
                type="tel"
                required
                value={adminMobile}
                onChange={(e) => setAdminMobile(e.target.value)}
                placeholder="+88017XXXXXXXX"
                className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="password"
                required
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Password (min 8 chars)"
                className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
              />
              <input
                type="password"
                required
                value={adminConfirm}
                onChange={(e) => setAdminConfirm(e.target.value)}
                placeholder="Confirm password"
                className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
              />
            </div>

            {adminError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#ED073B]/40 bg-[#ED073B]/10 p-3 text-xs text-[#FFD1DC]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF426B]" />
                <span>{adminError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="min-h-[44px] w-full rounded-xl border border-[#ED073B]/60 bg-[#ED073B]/20 px-4 text-sm font-semibold text-white transition-colors hover:bg-[#ED073B] disabled:opacity-60"
            >
              {authLoading ? 'Initializing...' : 'Create Administrator Account'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
