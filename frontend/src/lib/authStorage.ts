/**
 * JWT auth storage (replaces Supabase session)
 * Uses localStorage or sessionStorage based on "remember me"
 */
const TOKEN_KEY = 'mojito_jwt_token';
const USER_KEY = 'mojito_user';
const REMEMBER_ME_KEY = 'mojito_remember_me';

function getStorage(): Storage {
  const remember = localStorage.getItem(REMEMBER_ME_KEY) === 'true';
  return remember ? localStorage : sessionStorage;
}

export function getToken(): string | null {
  return getStorage().getItem(TOKEN_KEY);
}

export function getUser(): Record<string, unknown> | null {
  try {
    const raw = getStorage().getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAuth(token: string, user: Record<string, unknown>, rememberMe: boolean): void {
  localStorage.setItem(REMEMBER_ME_KEY, rememberMe ? 'true' : 'false');
  const storage = rememberMe ? localStorage : sessionStorage;
  storage.setItem(TOKEN_KEY, token);
  storage.setItem(USER_KEY, JSON.stringify(user));
  if (!rememberMe) {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } else {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  }
}

export function clearAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
}
