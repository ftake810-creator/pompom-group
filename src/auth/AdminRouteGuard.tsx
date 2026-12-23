import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AdminRouteGuardProps {
  children: React.ReactNode;
}

/**
 * Protects all /admin/* routes.
 * - While restoring the server session, renders a neutral checking screen.
 * - Unauthenticated visitors are redirected to /auth.
 * - Normal users and creators see an Unauthorized Access screen and never
 *   receive admin navigation, data, or controls.
 * - Note: Frontend route guards only control UI access. Every admin API call
 *   MUST also verify the authenticated session and database role on the Worker.
 */
export function AdminRouteGuard({ children }: AdminRouteGuardProps) {
  const { isAuthenticated, isAdmin, sessionChecking, user } = useAuth();
  const location = useLocation();

  if (sessionChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#08080C] p-6 text-white">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-[#ED073B]" />
          <p className="mt-4 text-sm text-[#CCCCCC]">Verifying session permissions...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/auth" state={{ from: location.pathname }} replace />;
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#08080C] p-4 text-white">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#15151D] p-8 text-center shadow-2xl">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ED073B]/15 text-[#FF426B]">
            <ShieldAlert className="h-7 w-7" />
          </span>
          <h1 className="mt-5 text-2xl font-bold text-white">Unauthorized Access</h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#CCCCCC]">
            This area is restricted to the backend-verified administrator account. Your current
            account ({user.role}) does not have administrator permissions.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              to="/dashboard"
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-5 py-2 text-sm font-semibold text-white"
            >
              Go to User Dashboard
            </Link>
            <Link
              to="/"
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-white/15 px-5 py-2 text-sm font-medium text-[#CCCCCC] hover:bg-white/5 hover:text-white"
            >
              Return Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
