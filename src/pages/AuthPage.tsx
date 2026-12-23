import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clapperboard, Info, User } from 'lucide-react';
import { LoginForm } from '../auth/LoginForm';
import { RegisterForm } from '../auth/RegisterForm';
import { useAuth, type PreviewableRole } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import type { UserRole } from '../types';

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const { enterPreviewRole, isWorkerConfigured } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const handleAuthSuccess = (role: UserRole) => {
    // Live backend-verified role determines destination after authentication.
    if (role === 'admin') navigate('/admin');
    else if (role === 'creator') navigate('/creator');
    else navigate('/dashboard');
  };

  const handlePreview = (role: PreviewableRole) => {
    enterPreviewRole(role);
    navigate(role === 'creator' ? '/creator' : '/dashboard');
  };

  return (
    <div className="mx-auto max-w-lg space-y-6 py-4">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-white sm:text-3xl">
          {mode === 'login' ? t('auth.loginTitle') : t('auth.registerTitle')}
        </h1>
        <p className="mt-2 text-xs text-[#999999]">
          Connects to the existing DIGITAL HUB BD Cloudflare Worker authentication system.
        </p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#15151D] p-6 shadow-2xl">
        <div className="mb-5 flex border-b border-white/10">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`flex-1 pb-3 text-sm font-semibold transition-colors border-b-2 ${
              mode === 'login'
                ? 'border-[#ED073B] text-white'
                : 'border-transparent text-[#888888] hover:text-white'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`flex-1 pb-3 text-sm font-semibold transition-colors border-b-2 ${
              mode === 'register'
                ? 'border-[#ED073B] text-white'
                : 'border-transparent text-[#888888] hover:text-white'
            }`}
          >
            Register
          </button>
        </div>

        {mode === 'login' ? (
          <LoginForm onSuccess={handleAuthSuccess} />
        ) : (
          <RegisterForm onSuccess={() => navigate('/dashboard')} />
        )}
      </div>

      {/* Non-privileged UI preview switcher (Admin UI preview bypass removed for security) */}
      {!isWorkerConfigured && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#15151D]/80 p-5">
          <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#BBBBBB]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FF426B]" />
            <p>
              <strong className="text-white">Backend Auth Required for Admin:</strong> No Firebase or
              Google OAuth is used. Administrator access is granted strictly after the existing
              DIGITAL HUB BD Cloudflare Worker verifies the authorized account and database role on
              the server. In preview mode, only non-privileged views can be explored:
            </p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handlePreview('user')}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-xs font-medium text-white transition-colors hover:border-[#ED073B]/60"
            >
              <User className="h-3.5 w-3.5 text-[#FF426B]" />
              User Preview
            </button>
            <button
              type="button"
              onClick={() => handlePreview('creator')}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-xs font-medium text-white transition-colors hover:border-[#ED073B]/60"
            >
              <Clapperboard className="h-3.5 w-3.5 text-[#FF426B]" />
              Creator Preview
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
