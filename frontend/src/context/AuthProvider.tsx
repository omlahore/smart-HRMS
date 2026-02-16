import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { API_URL } from '../lib/api';
import { getToken, getUser, clearAuth } from '../lib/authStorage';

type Role = 'admin' | 'hr' | 'manager' | 'employee';

type Profile = {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  department?: string | null;
  position?: string | null;
  hire_date?: string | null;
  avatar_url?: string | null;
  phone?: string | null;
  location?: string | null;
  linkedin_url?: string | null;
  reporting_manager_id?: string | null;
  has_seen_change_password_prompt?: boolean;
  has_reviewed_personal_info?: boolean;
};

type AuthSession = {
  token: string;
  user: Record<string, unknown>;
} | null;

type AuthCtx = {
  session: AuthSession;
  profile: Profile | null;
  authReady: boolean;
  refreshProfile: () => Promise<void>;
  refreshSession: () => void;
};

const Ctx = createContext<AuthCtx>({
  session: null,
  profile: null,
  authReady: false,
  refreshProfile: async () => {},
  refreshSession: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const refreshSession = useCallback(() => {
    const token = getToken();
    const user = getUser();
    if (token && user) {
      setSession({ token, user });
    } else {
      setSession(null);
    }
    setAuthReady(true);
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const refreshProfile = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setProfile(null);
      return;
    }
    try {
      const res = await fetch(`${API_URL}/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errorText = await res.text().catch(() => 'Unknown error');
        if (res.status === 403 && errorText.includes('deactivated')) {
          clearAuth();
          setSession(null);
          setProfile(null);
          return;
        }
        throw new Error(`Failed to load profile: ${res.status}`);
      }
      const json = (await res.json()) as Profile;
      setProfile(json);
    } catch (e) {
      console.error('Error refreshing profile:', e);
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    if (!session?.token) {
      setProfile(null);
      return;
    }
    refreshProfile();
  }, [refreshProfile, session?.token]);

  const value = useMemo(
    () => ({ session, profile, authReady, refreshProfile, refreshSession }),
    [session, profile, authReady, refreshProfile, refreshSession]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  return useContext(Ctx);
}
