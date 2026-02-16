import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';
import { FileText } from 'lucide-react';
import { API_URL } from '../lib/api';
import LoadingSpinner from './LoadingSpinner';

type Announcement = {
  id: string;
  title: string;
  description: string | null;
  attachment_url: string | null;
  attachment_name: string | null;
  created_at: string;
  creator?: {
    id: string;
    full_name: string;
    email: string;
    avatar_url: string | null;
  };
};

export default function AnnouncementsList() {
  const { session } = useAuth();
  const token = session?.token || '';

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`${API_URL}/announcements`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error || 'Failed to load announcements');
        }

        const json = await res.json();
        // Show only the latest 5 announcements
        setAnnouncements(json.slice(0, 5));
      } catch (e: any) {
        console.error('Error loading announcements:', e);
        setError(e?.message || 'Failed to load announcements');
      } finally {
        setLoading(false);
      }
    }

    if (token) load();
  }, [token, API_URL]);

  if (loading) {
    return (
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700">Lime Board</h3>
          <LoadingSpinner size="sm" />
        </div>
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
        <h3 className="mb-2 text-sm font-semibold text-slate-700">Lime Board</h3>
        <div className="text-xs text-red-600">{error}</div>
      </div>
    );
  }

  if (announcements.length === 0) {
    return (
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
        <h3 className="mb-2 text-sm font-semibold text-slate-700">Lime Board</h3>
        <div className="text-sm text-slate-500">No announcements</div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 hover:shadow-md transition-all duration-300">
      <div className="mb-3 flex items-center justify-between">
        <Link 
          to="/announcements" 
          className="text-sm font-semibold text-slate-700 hover:text-brand-700 transition-colors cursor-pointer"
        >
          Lime Board
        </Link>
      </div>
      <div className="space-y-3">
        {announcements.map((ann) => (
          <Link 
            key={ann.id} 
            to="/announcements"
            className="block rounded-lg border border-slate-200 p-3 hover:border-brand-200 hover:bg-brand-50 transition-all duration-200"
          >
            <div className="mb-1 flex items-center gap-2">
              <h4 className="text-sm font-semibold text-slate-900">{ann.title}</h4>
              <span className="text-xs text-slate-500">
                {(() => {
                  const date = new Date(ann.created_at);
                  const day = date.getDate();
                  const monthNames = [
                    'January', 'February', 'March', 'April', 'May', 'June',
                    'July', 'August', 'September', 'October', 'November', 'December'
                  ];
                  const month = monthNames[date.getMonth()];
                  const year = date.getFullYear();
                  return `${day} ${month} ${year}`;
                })()}
              </span>
            </div>
            {ann.description && (
              <p className="mb-2 line-clamp-2 text-xs text-slate-600">{ann.description}</p>
            )}
            {ann.attachment_url && (
              <a
                href={ann.attachment_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline"
              >
                <FileText className="h-3 w-3" />
                {ann.attachment_name || 'View Attachment'}
              </a>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}

