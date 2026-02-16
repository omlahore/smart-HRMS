import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { API_URL } from '../lib/api';
import { useAuth } from '../context/AuthProvider';

interface PasswordChangePromptProps {
  onDismiss: () => void;
}

export default function PasswordChangePrompt({ onDismiss }: PasswordChangePromptProps) {
  const navigate = useNavigate();
  const { session, refreshProfile } = useAuth();
  const [dismissing, setDismissing] = useState(false);

  async function handleChangePassword() {
    // Mark prompt as seen
    await markPromptAsSeen();
    // Navigate to password change page
    navigate('/set-password?first=1');
  }

  async function handleLater() {
    setDismissing(true);
    await markPromptAsSeen();
    onDismiss();
  }

  async function markPromptAsSeen() {
    if (!session?.token) return;
    try {
      await fetch(`${API_URL}/me/mark-password-prompt-seen`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.token}`,
          'Content-Type': 'application/json',
        },
      });
      // Refresh profile to update the flag
      await refreshProfile();
    } catch (error) {
      console.error('Error marking password prompt as seen:', error);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-amber-100 p-2">
              <Lock className="h-5 w-5 text-amber-600" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900">Change your password</h3>
          </div>
        </div>
        
        <p className="mb-6 text-sm text-slate-600">
          You're using the default password. Please change it to keep your account secure.
        </p>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={handleLater}
            disabled={dismissing}
            className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
          >
            Later
          </button>
          <button
            type="button"
            onClick={handleChangePassword}
            disabled={dismissing}
            className="flex-1 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 transition-colors"
          >
            Change password
          </button>
        </div>
      </div>
    </div>
  );
}

