import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { session, authReady } = useAuth();
  const loc = useLocation();

  // Wait until we know whether a persisted session exists
  if (!authReady) {
    return (
      <div className="grid min-h-[40vh] place-items-center">
        <div className="animate-pulse text-slate-500">Loading…</div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  }
  return <>{children}</>;
}

export function RequireRole({
  roles,
  children,
}: {
  roles: Array<'admin' | 'hr' | 'manager' | 'employee'>;
  children: React.ReactNode;
}) {
  const { profile, authReady, session } = useAuth();

  if (!authReady) {
    return (
      <div className="grid min-h-[40vh] place-items-center">
        <div className="animate-pulse text-slate-500">Loading…</div>
      </div>
    );
  }
  if (!session) return <Navigate to="/login" replace />;

  const ok = profile && roles.includes(profile.role);
  if (!ok) return <Navigate to="/" replace />;
  return <>{children}</>;
}

// optional visual for email verification if you use it later
export function VerifyEmailScreen() {
  return (
    <div className="grid min-h-[40vh] place-items-center">
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <div className="text-lg font-semibold text-slate-900">Check your inbox</div>
        <div className="mt-2 text-sm text-slate-600">
          We’ve sent you a verification link. Please confirm your email to continue.
        </div>
      </div>
    </div>
  );
}
