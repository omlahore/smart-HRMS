import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthProvider';
import { Link } from 'react-router-dom';
import { API_URL } from '../lib/api';
import DatePicker from '../components/DatePicker';

type Row = {
  user_id: string;
  seconds: number;
  entries: number;
  profile: { id: string; full_name: string; department?: string | null; avatar_url?: string | null; email?: string } | null;
};

function fmt(secs: number) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export default function DailyTimesheetPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';
  const isStaff = ['admin', 'hr', 'manager'].includes(profile?.role || '');

  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!token || !date) return;
    setLoading(true);
    setErr(null);

    try {
      const res = await fetch(`${API_URL}/attendance/daily?date=${date}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 404) {
        setRows([]);
        setErr(null);
        return;
      }

      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load');

      setRows(Array.isArray(json) ? json : []);
    } catch (e: any) {
      setErr(e?.message || 'Failed to load');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [API_URL, date, token]);

  useEffect(() => {
    if (isStaff) {
      load();
    }
  }, [isStaff, load]);

  if (!isStaff) {
    return <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-100">Only staff can view this.</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end gap-3">
        <div>
          <DatePicker
            value={date}
            onChange={setDate}
            label="Date"
          />
        </div>
        <button onClick={load} className="h-[38px] rounded-xl bg-brand-600 px-3 text-sm font-semibold text-white hover:bg-brand-700">
          Refresh
        </button>
      </div>

      {err && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="grid grid-cols-12 border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <div className="col-span-5">Employee</div>
          <div className="col-span-3">Department</div>
          <div className="col-span-2">Entries</div>
          <div className="col-span-2 text-right">Hours</div>
        </div>

        {loading ? (
          <div className="divide-y divide-slate-100">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="grid grid-cols-12 px-4 py-3">
                <div className="col-span-5"><div className="h-4 w-52 animate-pulse rounded bg-slate-100" /></div>
                <div className="col-span-3"><div className="h-4 w-24 animate-pulse rounded bg-slate-100" /></div>
                <div className="col-span-2"><div className="h-4 w-10 animate-pulse rounded bg-slate-100" /></div>
                <div className="col-span-2"><div className="ml-auto h-4 w-16 animate-pulse rounded bg-slate-100" /></div>
              </div>
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="px-4 py-6 text-sm text-slate-500">No entries.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {rows.map((r) => (
              <div key={r.user_id} className="grid grid-cols-12 items-center px-4 py-3">
                <div className="col-span-5 flex items-center gap-3">
                  <img
                    src={r.profile?.avatar_url || '/user.png'}
                    alt=""
                    className="h-8 w-8 rounded-full object-cover ring-1 ring-slate-200"
                  />
                  <div>
                    <div className="text-sm font-medium text-slate-900">{r.profile?.full_name || '—'}</div>
                    <div className="text-xs text-slate-500">{r.profile?.email || ''}</div>
                  </div>
                  <Link
                    to={`/people/${r.user_id}/timesheet?month=${date.slice(0, 7)}`}
                    className="ml-3 rounded-lg border border-slate-200 px-2 py-1 text-xs hover:bg-slate-50"
                  >
                    View month
                  </Link>
                </div>
                <div className="col-span-3 text-sm">{r.profile?.department || '—'}</div>
                <div className="col-span-2 text-sm">{r.entries}</div>
                <div className="col-span-2 text-right text-sm font-semibold">{fmt(r.seconds)}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
