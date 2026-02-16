import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthProvider';
import { API_URL } from '../lib/api';

type Person = {
  user_id: string;
  full_name: string;
  department?: string | null;
  avatar_url?: string | null;
  role?: string | null;
  clock_in?: string | null;
  clock_out?: string | null;
};

export default function TodayAttendance() {
  const { session } = useAuth();
  const token = session?.token || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]);

  useEffect(() => {
    let aborted = false;
    if (!token) return;

    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`${API_URL}/attendance/today`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Failed to load');

        // Accept both shapes: an array OR { present: [...] }
        const rows: Person[] = Array.isArray(data)
          ? data
          : (data.present || data.records || []);

        if (!aborted) setPeople(Array.isArray(rows) ? rows : []);
      } catch (e: any) {
        if (!aborted) setError(e?.message || 'Failed to load');
      } finally {
        if (!aborted) setLoading(false);
      }
    })();

    return () => { aborted = true; };
  }, [API_URL, token]);

  const countIn = people.length;

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-700">Who’s in today</h3>
        {!loading && <div className="text-xs text-slate-500">{countIn} present</div>}
      </div>

      {loading ? (
        <div className="space-y-2">
          <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
        </div>
      ) : error ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      ) : countIn === 0 ? (
        <div className="text-sm text-slate-500">No one has clocked in yet today.</div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {people.map((p) => (
            <li key={p.user_id} className="flex items-center justify-between py-2">
              <div className="flex items-center gap-3">
                <img
                  src={p.avatar_url || '/user.png'}
                  alt=""
                  className="h-8 w-8 rounded-full object-cover ring-1 ring-slate-200"
                />
                <div>
                  <div className="text-sm font-medium text-slate-900">{p.full_name || '—'}</div>
                  <div className="text-xs text-slate-500">{p.department || '—'}</div>
                </div>
              </div>
              <div className="text-xs text-slate-500">
                {p.clock_in
                  ? new Date(p.clock_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  : '—'}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
