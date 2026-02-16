import { useEffect, useState, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { API_URL } from '../lib/api';
import { setAuth } from '../lib/authStorage';
import { useAuth } from '../context/AuthProvider';
import { LogIn, X, Trash2, ArrowLeft, User } from 'lucide-react';

const EMAIL_PROFILES_KEY = 'mojito_login_profiles';
const REMEMBER_ME_KEY = 'mojito_remember_me';

interface EmailProfile {
  email: string;
  lastUsed: number; // timestamp
}

type LoginStep = 'profile-selection' | 'password-entry' | 'manual-entry';

export default function Login() {
  const { session, refreshSession } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [profiles, setProfiles] = useState<EmailProfile[]>([]);
  const [step, setStep] = useState<LoginStep>('profile-selection');
  const [selectedProfileEmail, setSelectedProfileEmail] = useState<string>('');
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const nav = useNavigate();
  const loc = useLocation() as any;

  // Load Unbounded font
  useEffect(() => {
    const id = 'unbounded-font-link';
    if (!document.getElementById(id)) {
      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=Unbounded:wght@700;800&display=swap';
      document.head.appendChild(link);
    }
  }, []);

  // Load saved email profiles and remember me preference
  useEffect(() => {
    try {
      const savedProfiles = localStorage.getItem(EMAIL_PROFILES_KEY);
      if (savedProfiles) {
        const parsed = JSON.parse(savedProfiles) as EmailProfile[];
        // Sort by last used, most recent first
        const sorted = parsed.sort((a, b) => b.lastUsed - a.lastUsed);
        setProfiles(sorted);
        // If profiles exist, start with profile selection
        if (sorted.length > 0) {
          setStep('profile-selection');
        } else {
          // No profiles, go directly to manual entry
          setStep('manual-entry');
        }
      } else {
        // No saved profiles, go directly to manual entry
        setStep('manual-entry');
      }
      
      const savedRememberMe = localStorage.getItem(REMEMBER_ME_KEY);
      if (savedRememberMe === 'true') {
        setRememberMe(true);
        // Restore session-only flag based on preference
        sessionStorage.removeItem('mojito_session_only');
      } else {
        // If remember me was not checked, set session-only mode
        sessionStorage.setItem('mojito_session_only', 'true');
      }
    } catch (e) {
      console.error('Error loading saved profiles:', e);
      setStep('manual-entry');
    }
  }, []);

  // if already logged in, go to previous page or dashboard
  useEffect(() => {
    if (session) {
      nav(loc?.state?.from?.pathname || '/', { replace: true });
    }
  }, [session, nav, loc?.state?.from?.pathname]);

  // Clear session-only sessions on page unload if remember me was not checked
  useEffect(() => {
    const handleBeforeUnload = () => {
      const isSessionOnly = sessionStorage.getItem('mojito_session_only') === 'true';
      if (isSessionOnly) {
        try {
          sessionStorage.removeItem('mojito_jwt_token');
          sessionStorage.removeItem('mojito_user');
          sessionStorage.removeItem('mojito_session_only');
        } catch (e) {
          console.error('Error clearing session storage:', e);
        }
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  // Focus password field when entering password step
  useEffect(() => {
    if (step === 'password-entry' && passwordInputRef.current) {
      setTimeout(() => {
        passwordInputRef.current?.focus();
      }, 100);
    }
  }, [step]);

  function saveEmailProfile(email: string) {
    try {
      const existing = profiles.find(p => p.email.toLowerCase() === email.toLowerCase());
      const updated = existing
        ? profiles.map(p => 
            p.email.toLowerCase() === email.toLowerCase() 
              ? { ...p, lastUsed: Date.now() }
              : p
          )
        : [...profiles, { email, lastUsed: Date.now() }];
      
      // Keep only last 10 profiles
      const sorted = updated.sort((a, b) => b.lastUsed - a.lastUsed).slice(0, 10);
      setProfiles(sorted);
      localStorage.setItem(EMAIL_PROFILES_KEY, JSON.stringify(sorted));
    } catch (e) {
      console.error('Error saving email profile:', e);
    }
  }

  function removeEmailProfile(emailToRemove: string, e?: React.MouseEvent) {
    if (e) {
      e.stopPropagation();
    }
    try {
      const updated = profiles.filter(p => p.email.toLowerCase() !== emailToRemove.toLowerCase());
      setProfiles(updated);
      localStorage.setItem(EMAIL_PROFILES_KEY, JSON.stringify(updated));
      
      // If we removed the currently selected profile and we're on password step, go back
      if (selectedProfileEmail.toLowerCase() === emailToRemove.toLowerCase() && step === 'password-entry') {
        if (updated.length > 0) {
          setStep('profile-selection');
        } else {
          setStep('manual-entry');
        }
        setSelectedProfileEmail('');
        setEmail('');
        setPassword('');
      }
    } catch (error) {
      console.error('Error removing email profile:', error);
    }
  }

  function clearAllProfiles() {
    try {
      setProfiles([]);
      localStorage.removeItem(EMAIL_PROFILES_KEY);
      // If we're on password step, go to manual entry
      if (step === 'password-entry') {
        setStep('manual-entry');
        setSelectedProfileEmail('');
        setEmail('');
        setPassword('');
      }
    } catch (e) {
      console.error('Error clearing all profiles:', e);
    }
  }

  function selectProfile(profileEmail: string) {
    setSelectedProfileEmail(profileEmail);
    setEmail(profileEmail);
    setPassword(''); // Clear password when switching profiles
    setStep('password-entry');
  }

  function goToManualEntry() {
    setStep('manual-entry');
    setSelectedProfileEmail('');
    setEmail('');
    setPassword('');
  }

  function goBackToProfileSelection() {
    setStep('profile-selection');
    setPassword('');
  }

  async function handleSignIn() {
    if (!email || !password) {
      setErr('Email and password are required');
      return;
    }

    setErr(null);
    setLoading(true);

    // Save remember me preference
    localStorage.setItem(REMEMBER_ME_KEY, rememberMe ? 'true' : 'false');

    // Set session-only flag BEFORE login so authStorage uses the right storage
    if (!rememberMe) {
      sessionStorage.setItem('mojito_session_only', 'true');
    } else {
      sessionStorage.removeItem('mojito_session_only');
    }

    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const json = await res.json().catch(() => ({}));
    setLoading(false);

    if (!res.ok) {
      setErr(json.error || json.message || 'Login failed');
      if (!rememberMe) {
        sessionStorage.removeItem('mojito_session_only');
      }
      return;
    }

    const { token, user } = json;
    if (!token || !user) {
      setErr('Invalid login response');
      return;
    }

    setAuth(token, user, rememberMe);
    refreshSession();

    // Save email profile (only email, never password)
    saveEmailProfile(email);

    nav(loc?.state?.from?.pathname || '/', { replace: true });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    await handleSignIn();
  }

  // Render profile selection step
  const renderProfileSelection = () => (
    <div className="relative z-10 w-full max-w-md rounded-3xl p-8 md:p-10 backdrop-blur-xl bg-white/25 border border-white/40 shadow-2xl transform transition-all duration-500 opacity-0 animate-[fadeInUp_0.6s_ease-out_0.2s_forwards]">
      <div className="absolute -inset-0.5 bg-gradient-to-r from-white/10 via-transparent to-white/10 rounded-3xl blur-xl opacity-50 -z-10" />
      
      <div className="mb-8 text-center">
        <div className="relative inline-block transform transition-transform duration-300 hover:scale-105">
          <img
            src="/logo.png"
            alt="Marketing Mojito"
            className="mx-auto h-24 sm:h-32 w-auto rounded-xl ring-2 ring-white/50 bg-white p-3 object-contain shadow-lg"
            loading="eager"
            decoding="sync"
          />
        </div>
        <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-white" style={{ fontFamily: '"Unbounded", ui-sans-serif, system-ui' }}>Choose a profile</h1>
      </div>

      <div className="space-y-4">
        {/* Profile Cards/Chips */}
        <div className="grid gap-3">
          {profiles.map((profile) => (
            <div
              key={profile.email}
              onClick={() => selectProfile(profile.email)}
              className="group relative flex items-center justify-between p-4 rounded-xl bg-white/60 backdrop-blur-md border border-white/40 hover:bg-white/80 hover:border-white/60 cursor-pointer transition-all duration-200 shadow-md hover:shadow-lg transform hover:scale-[1.02]"
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="flex-shrink-0 h-10 w-10 rounded-full bg-brand-500/20 flex items-center justify-center">
                  <User className="h-5 w-5 text-brand-600" />
                </div>
                <span className="text-sm font-semibold text-slate-900 truncate">
                  {profile.email}
                </span>
              </div>
              <button
                type="button"
                onClick={(e) => removeEmailProfile(profile.email, e)}
                className="ml-2 p-1.5 rounded-lg hover:bg-red-100 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                aria-label={`Remove ${profile.email}`}
              >
                <X className="h-4 w-4 text-red-600" />
              </button>
            </div>
          ))}
        </div>

        {/* Actions */}
        <div className="space-y-3 pt-2">
          {profiles.length > 1 && (
            <button
              type="button"
              onClick={clearAllProfiles}
              className="flex items-center justify-center gap-2 w-full px-4 py-2.5 text-sm font-medium text-red-600 hover:text-red-700 hover:bg-red-50/50 rounded-xl transition-colors"
            >
              <Trash2 className="h-4 w-4" />
              Clear all profiles
            </button>
          )}
          
          <button
            type="button"
            onClick={goToManualEntry}
            className="w-full px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white/60 hover:bg-white/80 rounded-xl border border-white/40 transition-all duration-200 shadow-md hover:shadow-lg"
          >
            Use another account
          </button>
        </div>
      </div>
    </div>
  );

  // Render password entry step
  const renderPasswordEntry = () => (
    <form
      onSubmit={onSubmit}
      className="relative z-10 w-full max-w-sm rounded-3xl p-8 md:p-10 backdrop-blur-xl bg-white/25 border border-white/40 shadow-2xl transform transition-all duration-500 opacity-0 animate-[fadeInUp_0.6s_ease-out_0.2s_forwards]"
      style={{
        boxShadow: '0 8px 32px 0 rgba(31, 38, 135, 0.37), inset 0 1px 1px rgba(255, 255, 255, 0.2)',
      }}
    >
      <div className="absolute -inset-0.5 bg-gradient-to-r from-white/10 via-transparent to-white/10 rounded-3xl blur-xl opacity-50 -z-10" />
      
      <div className="mb-8 text-center">
        <div className="relative inline-block transform transition-transform duration-300 hover:scale-105">
          <img
            src="/logo.png"
            alt="Marketing Mojito"
            className="mx-auto h-24 sm:h-32 w-auto rounded-xl ring-2 ring-white/50 bg-white p-3 object-contain shadow-lg"
            loading="eager"
            decoding="sync"
          />
        </div>
        <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-white" style={{ fontFamily: '"Unbounded", ui-sans-serif, system-ui' }}>Sign in</h1>
      </div>

      {/* Back link */}
      <button
        type="button"
        onClick={goBackToProfileSelection}
        className="mb-4 flex items-center gap-2 text-sm font-medium text-white/80 hover:text-white transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to profiles
      </button>

      <div className="space-y-5">
        {/* Read-only Email */}
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)]">Email</label>
          <div className="relative">
            <input
              className="w-full rounded-xl border border-white/40 bg-white/30 backdrop-blur-md px-4 py-3 text-sm font-medium text-slate-900 cursor-not-allowed"
              value={selectedProfileEmail}
              type="email"
              readOnly
              disabled
            />
            <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-white/10 to-transparent opacity-50 pointer-events-none" />
          </div>
        </div>

        {/* Password */}
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)]">Password</label>
          <div className="relative">
            <input
              ref={passwordInputRef}
              className="w-full rounded-xl border border-white/40 bg-white/50 backdrop-blur-md px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-600/70 outline-none focus:border-white/70 focus:bg-white/70 focus:ring-2 focus:ring-white/50 focus:scale-[1.02] transition-all duration-200 shadow-md hover:shadow-lg"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              placeholder="Enter your password"
              required
              autoFocus
            />
            <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-white/20 to-transparent opacity-0 hover:opacity-100 transition-opacity pointer-events-none" />
          </div>
        </div>

        {/* Remember Me Checkbox */}
        <div className="flex items-center">
          <input
            type="checkbox"
            id="remember-me"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="h-4 w-4 rounded border-white/40 bg-white/50 text-brand-600 focus:ring-2 focus:ring-white/50 focus:ring-offset-0 cursor-pointer"
          />
          <label
            htmlFor="remember-me"
            className="ml-2 text-sm font-medium text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)] cursor-pointer"
          >
            Remember me
          </label>
        </div>
      </div>

      {err && (
        <div className="mt-5 rounded-xl bg-red-500/60 backdrop-blur-md border border-red-400/60 px-4 py-3 text-sm font-semibold text-white shadow-lg animate-[slideInFromTop_0.3s_ease-out]">
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
            <span>{err}</span>
          </div>
        </div>
      )}

      <button
        disabled={loading}
        className="mt-6 w-full rounded-xl bg-gradient-to-r from-brand-600 to-brand-700 backdrop-blur-sm px-4 py-3.5 text-sm font-bold text-white hover:from-brand-500 hover:to-brand-600 border border-white/30 shadow-xl hover:shadow-2xl disabled:opacity-60 disabled:cursor-not-allowed transition-all duration-200 transform hover:scale-[1.02] active:scale-[0.98] relative overflow-hidden group"
        type="submit"
      >
        <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
        <span className="relative flex items-center justify-center gap-2">
          {loading ? (
            <>
              <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Signing in…
            </>
          ) : (
            <>
              Continue
              <LogIn className="h-4 w-4" />
            </>
          )}
        </span>
      </button>
    </form>
  );

  // Render manual entry step
  const renderManualEntry = () => (
    <form
      onSubmit={onSubmit}
      className="relative z-10 w-full max-w-sm rounded-3xl p-8 md:p-10 backdrop-blur-xl bg-white/25 border border-white/40 shadow-2xl transform transition-all duration-500 opacity-0 animate-[fadeInUp_0.6s_ease-out_0.2s_forwards]"
      style={{
        boxShadow: '0 8px 32px 0 rgba(31, 38, 135, 0.37), inset 0 1px 1px rgba(255, 255, 255, 0.2)',
      }}
    >
      <div className="absolute -inset-0.5 bg-gradient-to-r from-white/10 via-transparent to-white/10 rounded-3xl blur-xl opacity-50 -z-10" />
      
      <div className="mb-8 text-center">
        <div className="relative inline-block transform transition-transform duration-300 hover:scale-105">
          <img
            src="/logo.png"
            alt="Marketing Mojito"
            className="mx-auto h-24 sm:h-32 w-auto rounded-xl ring-2 ring-white/50 bg-white p-3 object-contain shadow-lg"
            loading="eager"
            decoding="sync"
          />
        </div>
        <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-white" style={{ fontFamily: '"Unbounded", ui-sans-serif, system-ui' }}>Sign in</h1>
      </div>

      <div className="space-y-5">
        {/* Email */}
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)]">Email</label>
          <div className="relative">
            <input
              className="w-full rounded-xl border border-white/40 bg-white/50 backdrop-blur-md px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-600/70 outline-none focus:border-white/70 focus:bg-white/70 focus:ring-2 focus:ring-white/50 focus:scale-[1.02] transition-all duration-200 shadow-md hover:shadow-lg"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              placeholder="Enter your email"
              required
              autoFocus
            />
            <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-white/20 to-transparent opacity-0 hover:opacity-100 transition-opacity pointer-events-none" />
          </div>
        </div>

        {/* Password */}
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)]">Password</label>
          <div className="relative">
            <input
              ref={passwordInputRef}
              className="w-full rounded-xl border border-white/40 bg-white/50 backdrop-blur-md px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-600/70 outline-none focus:border-white/70 focus:bg-white/70 focus:ring-2 focus:ring-white/50 focus:scale-[1.02] transition-all duration-200 shadow-md hover:shadow-lg"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              placeholder="Enter your password"
              required
            />
            <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-white/20 to-transparent opacity-0 hover:opacity-100 transition-opacity pointer-events-none" />
          </div>
        </div>

        {/* Remember Me Checkbox */}
        <div className="flex items-center">
          <input
            type="checkbox"
            id="remember-me-manual"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="h-4 w-4 rounded border-white/40 bg-white/50 text-brand-600 focus:ring-2 focus:ring-white/50 focus:ring-offset-0 cursor-pointer"
          />
          <label
            htmlFor="remember-me-manual"
            className="ml-2 text-sm font-medium text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)] cursor-pointer"
          >
            Remember me
          </label>
        </div>
      </div>

      {err && (
        <div className="mt-5 rounded-xl bg-red-500/60 backdrop-blur-md border border-red-400/60 px-4 py-3 text-sm font-semibold text-white shadow-lg animate-[slideInFromTop_0.3s_ease-out]">
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
            <span>{err}</span>
          </div>
        </div>
      )}

      <button
        disabled={loading}
        className="mt-6 w-full rounded-xl bg-gradient-to-r from-brand-600 to-brand-700 backdrop-blur-sm px-4 py-3.5 text-sm font-bold text-white hover:from-brand-500 hover:to-brand-600 border border-white/30 shadow-xl hover:shadow-2xl disabled:opacity-60 disabled:cursor-not-allowed transition-all duration-200 transform hover:scale-[1.02] active:scale-[0.98] relative overflow-hidden group"
        type="submit"
      >
        <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
        <span className="relative flex items-center justify-center gap-2">
          {loading ? (
            <>
              <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Signing in…
            </>
          ) : (
            <>
              Sign in
              <LogIn className="h-4 w-4" />
            </>
          )}
        </span>
      </button>
    </form>
  );

  return (
    <div 
      className="relative min-h-screen flex items-center justify-center p-4 overflow-hidden"
      style={{
        backgroundImage: 'url(/login.png)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      }}
    >
      {/* Gradient overlay for depth */}
      <div className="absolute inset-0 bg-gradient-to-br from-black/20 via-black/25 to-black/35" />
      
      {/* Render appropriate step */}
      {step === 'profile-selection' && renderProfileSelection()}
      {step === 'password-entry' && renderPasswordEntry()}
      {step === 'manual-entry' && renderManualEntry()}
    </div>
  );
}
