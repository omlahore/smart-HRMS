import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export default function AuthCallback() {
  const nav = useNavigate();

  useEffect(() => {
    // No Supabase magic links - redirect to login
    nav('/login', { replace: true });
  }, [nav]);

  return (
    <div className="grid min-h-screen place-items-center bg-slate-50">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-100">
        <div className="text-sm text-slate-700">Redirecting to login…</div>
      </div>
    </div>
  );
}
