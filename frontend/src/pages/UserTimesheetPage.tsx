import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';
import { API_URL } from '../lib/api';

type DayRow = { date: string; seconds: number; entries: number };
type TargetProfile = { full_name?: string | null; email?: string | null; department?: string | null; avatar_url?: string | null };

function fmtHhMm(totalSeconds: number) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export default function UserTimesheetPage() {
  const { id } = useParams<{ id: string }>();
  const [search, setSearch] = useSearchParams();
  const { session } = useAuth();

  const token = session?.token || '';
  const month = search.get('month') || new Date().toISOString().slice(0, 7);

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [days, setDays] = useState<DayRow[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [profile, setProfile] = useState<TargetProfile | null>(null);

  function setMonth(v: string) {
    const next = new URLSearchParams(search);
    if (v) next.set('month', v);
    else next.delete('month');
    setSearch(next, { replace: true });
  }

  useEffect(() => {
    let alive = true;
    async function load() {
      if (!token || !id) return;
      setLoading(true);
      setErr(null);
      try {
        const res = await fetch(`${API_URL}/attendance/timesheet/${id}?month=${encodeURIComponent(month)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.status === 401) {
          setErr('Your session is not valid. Please sign in again.');
          setDays([]); setTotal(0); setProfile(null);
          return;
        }
        if (res.status === 403) {
          setErr("You don't have permission to view this timesheet.");
          setDays([]); setTotal(0); setProfile(null);
          return;
        }

        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || 'Failed to load');

        if (!alive) return;
        setProfile(json?.profile || null);
        setDays(Array.isArray(json?.days) ? json.days : []);
        setTotal(Number(json?.totalSeconds || 0));
      } catch (e: any) {
        if (!alive) return;
        setErr(e?.message || 'Failed to load');
        setDays([]); setTotal(0); setProfile(null);
      } finally {
        if (alive) setLoading(false);
      }
    }
    load();
    return () => { alive = false; };
  }, [token, id, month, API_URL]);

  const totalHhMm = useMemo(() => fmtHhMm(total), [total]);

  return (
    <div className="space-y-5">
      {/* Breadcrumb */}
      <div className="text-xs text-slate-500">
        <Link to="/people" className="text-brand-700 hover:underline">People</Link>
        <span className="mx-2">/</span>
        <span>Timesheet</span>
      </div>

      {/* Header card */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <img
              src={profile?.avatar_url || '/user.png'}
              alt=""
              className="h-12 w-12 rounded-full object-cover ring-1 ring-slate-200"
            />
            <div className="leading-tight">
              <div className="text-base font-semibold text-slate-900">{profile?.full_name || '—'}</div>
              <div className="text-xs text-slate-500">
                {profile?.email || '—'}
                {profile?.department ? <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px]">{profile.department}</span> : null}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-slate-600">Month</label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
            />
            <div className="rounded-xl bg-slate-800 px-3 py-2 text-sm font-semibold text-white">
              Total: {totalHhMm}
            </div>
          </div>
        </div>
      </div>

      {/* Error bar (auth/perm/server only) */}
      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {err}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="grid grid-cols-12 border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <div className="col-span-4">Date</div>
          <div className="col-span-2">Hours</div>
          <div className="col-span-6">Entries</div>
        </div>

        {loading ? (
          <div className="divide-y divide-slate-100">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="grid grid-cols-12 px-4 py-3">
                <div className="col-span-4"><div className="h-4 w-24 animate-pulse rounded bg-slate-100" /></div>
                <div className="col-span-2"><div className="h-4 w-12 animate-pulse rounded bg-slate-100" /></div>
                <div className="col-span-6"><div className="h-4 w-32 animate-pulse rounded bg-slate-100" /></div>
              </div>
            ))}
          </div>
        ) : days.length === 0 ? (
          <div className="px-4 py-6 text-sm text-slate-500">No data for this month.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {days.map((d) => (
              <div key={d.date} className="grid grid-cols-12 items-center px-4 py-3">
                <div className="col-span-4 text-sm">{d.date}</div>
                <div className="col-span-2 text-sm">{fmtHhMm(d.seconds)}</div>
                <div className="col-span-6 text-xs text-slate-500">{d.entries} entr{d.entries === 1 ? 'y' : 'ies'}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
