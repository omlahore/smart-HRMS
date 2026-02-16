import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';
import { API_URL } from '../lib/api';

type Day = { date: string; seconds: number; entries: Array<{ id: string; clock_in: string; clock_out?: string | null; notes?: string | null }> };
type Payload = { month: string; user: { id: string; full_name: string; department?: string | null; avatar_url?: string | null; email?: string }; totalSeconds: number; days: Day[] };

function fmt(secs: number) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export default function PersonTimesheetPage() {
  const { id } = useParams();
  const { session } = useAuth();
  const token = session?.token || '';

  const [search, setSearch] = useSearchParams();
  const month = (search.get('month') || new Date().toISOString().slice(0, 7)).slice(0, 7);

  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id || !token) return;
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(`${API_URL}/timesheet/user/${id}?month=${month}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load');
      setData(json);
    } catch (e: any) {
      setErr(e?.message || 'Failed to load');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [API_URL, id, month, token]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src={data?.user?.avatar_url || '/user.png'}
            alt=""
            className="h-10 w-10 rounded-full object-cover ring-1 ring-slate-200"
          />
          <div>
            <div className="text-lg font-semibold text-slate-900">{data?.user?.full_name || '—'}</div>
            <div className="text-xs text-slate-500">{data?.user?.department || '—'}</div>
          </div>
        </div>

        <div className="flex items-end gap-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Month</label>
            <input
              type="month"
              value={month}
              onChange={(e) => {
                const next = new URLSearchParams(search);
                next.set('month', e.target.value);
                setSearch(next, { replace: true });
              }}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <div className="rounded-xl bg-white px-3 py-2 text-sm font-semibold ring-1 ring-slate-200">
            Total: {fmt(data?.totalSeconds || 0)}
          </div>
        </div>
      </div>

      {err && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="grid grid-cols-12 border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <div className="col-span-2">Date</div>
          <div className="col-span-2 text-right">Hours</div>
          <div className="col-span-8">Entries</div>
        </div>

        {loading ? (
          <div className="divide-y divide-slate-100">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="grid grid-cols-12 px-4 py-3">
                <div className="col-span-2"><div className="h-4 w-20 animate-pulse rounded bg-slate-100" /></div>
                <div className="col-span-2"><div className="ml-auto h-4 w-14 animate-pulse rounded bg-slate-100" /></div>
                <div className="col-span-8"><div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" /></div>
              </div>
            ))}
          </div>
        ) : !data ? (
          <div className="px-4 py-6 text-sm text-slate-500">No data.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.days.map((d) => (
              <div key={d.date} className="grid grid-cols-12 items-center px-4 py-3">
                <div className="col-span-2 text-sm">{d.date}</div>
                <div className="col-span-2 text-right text-sm font-semibold">{fmt(d.seconds)}</div>
                <div className="col-span-8 text-xs text-slate-600">
                  {d.entries.length ? (
                    <ul className="flex flex-wrap gap-2">
                      {d.entries.map((e) => (
                        <li key={e.id} className="rounded-md bg-slate-50 px-2 py-1 ring-1 ring-slate-100">
                          {e.clock_in.slice(11, 16)} → {e.clock_out ? e.clock_out.slice(11, 16) : '—'}
                          {e.notes ? ` · ${e.notes}` : ''}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
