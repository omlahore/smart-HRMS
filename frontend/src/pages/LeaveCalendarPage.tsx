import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthProvider';
import { API_URL } from '../lib/api';

type LeaveItem = {
  id: string;
  leave_type: string;
  start_date: string; // YYYY-MM-DD
  end_date: string;   // YYYY-MM-DD (inclusive)
  total_days?: number | null;
  leave_duration_type?: string | null;
  reason?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  requester?: { id: string; full_name: string; department?: string | null; avatar_url?: string | null; role?: string | null } | null;
  approver?: { full_name: string | null } | null;
  approved_at?: string | null;
  rejection_reason?: string | null;
};

function formatYMD(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function formatDateRange(start: string, end: string) {
  const startDate = new Date(start);
  const endDate = new Date(end);
  
  const formatDate = (date: Date) => {
    const day = date.getDate();
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const month = monthNames[date.getMonth()];
    const year = date.getFullYear();
    return `${day} ${month} ${year}`;
  };
  
  const startStr = formatDate(startDate);
  const endStr = formatDate(endDate);
  
  if (start === end) {
    return startStr;
  }
  return `${startStr} - ${endStr}`;
}

function formatLeaveType(type: string) {
  return type
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

// Tooltip component for leave details
function LeaveTooltip({ leave, children }: { leave: LeaveItem; children: React.ReactElement }) {
  const [showTooltip, setShowTooltip] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });

  const handleMouseEnter = (e: React.MouseEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setPosition({
      x: rect.left + rect.width / 2,
      y: rect.top - 10,
    });
    setShowTooltip(true);
  };

  const handleMouseLeave = () => {
    setShowTooltip(false);
  };

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="relative"
    >
      {children}
      {showTooltip && (
        <div
          className="fixed z-50 w-64 rounded-lg border border-slate-200 bg-white p-3 shadow-lg"
          style={{
            left: `${position.x}px`,
            top: `${position.y}px`,
            transform: 'translate(-50%, -100%)',
            marginTop: '-8px',
          }}
        >
          <div className="space-y-2 text-xs">
            <div className="border-b border-slate-100 pb-2">
              <div className="font-semibold text-slate-900">
                {leave.requester?.full_name || 'Unknown'}
              </div>
              {leave.requester?.department && (
                <div className="text-slate-500">{leave.requester.department}</div>
              )}
            </div>
            
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Type:</span>
                <span className="font-medium text-slate-900">{formatLeaveType(leave.leave_type)}</span>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Date:</span>
                <span className="font-medium text-slate-900">{formatDateRange(leave.start_date, leave.end_date)}</span>
              </div>
              
              {leave.total_days && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Duration:</span>
                  <span className="font-medium text-slate-900">
                    {leave.total_days} {leave.total_days === 1 ? 'day' : 'days'}
                    {leave.leave_duration_type && ` (${formatLeaveType(leave.leave_duration_type)})`}
                  </span>
                </div>
              )}
              
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Status:</span>
                <span className={`font-medium ${
                  leave.status === 'approved' ? 'text-green-600' :
                  leave.status === 'rejected' ? 'text-red-600' :
                  'text-amber-600'
                }`}>
                  {leave.status.charAt(0).toUpperCase() + leave.status.slice(1)}
                </span>
              </div>
              
              {leave.approver?.full_name && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Approved by:</span>
                  <span className="font-medium text-slate-900">{leave.approver.full_name}</span>
                </div>
              )}
              
              {leave.reason && (
                <div className="pt-1 border-t border-slate-100">
                  <div className="text-slate-500 mb-1">Reason:</div>
                  <div className="text-slate-700 text-[11px] line-clamp-3">{leave.reason}</div>
                </div>
              )}
              
              {leave.rejection_reason && (
                <div className="pt-1 border-t border-slate-100">
                  <div className="text-red-500 mb-1">Rejection reason:</div>
                  <div className="text-red-700 text-[11px] line-clamp-2">{leave.rejection_reason}</div>
                </div>
              )}
            </div>
          </div>
          
          {/* Tooltip arrow */}
          <div
            className="absolute left-1/2 top-full h-0 w-0 -translate-x-1/2 border-4 border-transparent border-t-slate-200"
            style={{ marginTop: '-1px' }}
          />
          <div
            className="absolute left-1/2 top-full h-0 w-0 -translate-x-1/2 border-4 border-transparent border-t-white"
            style={{ marginTop: '3px' }}
          />
        </div>
      )}
    </div>
  );
}

export default function LeaveCalendarPage() {
  const { session } = useAuth();
  const token = session?.token || '';

  const [cursor, setCursor] = useState(() => {
    const t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), 1);
  });
  const [items, setItems] = useState<LeaveItem[]>([]);
  const [status, setStatus] = useState<string>(''); // filter

  // grid range (Sun..Sat covering the whole month)
  const range = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
    const start = new Date(first);
    start.setDate(start.getDate() - start.getDay()); // back to Sunday
    const end = new Date(last);
    end.setDate(end.getDate() + (6 - end.getDay())); // forward to Saturday
    const days: Date[] = [];
    for (let d = new Date(start); d <= end; d = addDays(d, 1)) days.push(new Date(d));
    return { start, end, days, first, last };
  }, [cursor]);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    params.set('start', formatYMD(range.start));
    params.set('end', formatYMD(range.end));
    if (status) params.set('status', status);
    const res = await fetch(`${API_URL}/leave?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    setItems(res.ok ? json : []);
  }, [API_URL, range.end, range.start, status, token]);

  useEffect(() => {
    if (token) {
      load();
    }
  }, [load, token]);

  // Map each day to events
  const eventsByDay = useMemo(() => {
    const map = new Map<string, LeaveItem[]>();
    for (const it of items) {
      const s = new Date(it.start_date);
      const e = new Date(it.end_date);
      for (let d = new Date(s); d <= e; d = addDays(d, 1)) {
        const key = formatYMD(d);
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(it);
      }
    }
    return map;
  }, [items]);

  function monthLabel(d: Date) {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const month = monthNames[d.getMonth()];
    const year = d.getFullYear();
    return `${month} ${year}`;
  }

  const statusClass = (st: LeaveItem['status']) =>
    st === 'approved'
      ? 'bg-mint-600 text-white'
      : st === 'rejected'
      ? 'bg-red-600 text-white'
      : 'bg-accent-500 text-slate-900';

  return (
    <div>
      {/* Header row: Title and Status filter */}
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-900">Leave Calendar</h2>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
        >
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {/* Month navigation row: Month name with previous/next buttons */}
      <div className="mb-2 flex items-center gap-2">
        <button
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
          className="rounded-xl bg-brand-600 px-2 py-2 text-sm text-white hover:bg-brand-700 transition-colors"
          aria-label="Previous month"
        >
          ‹
        </button>
        <div className="text-sm font-medium text-slate-700">{monthLabel(cursor)}</div>
        <button
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
          className="rounded-xl bg-brand-600 px-2 py-2 text-sm text-white hover:bg-brand-700 transition-colors"
          aria-label="Next month"
        >
          ›
        </button>
      </div>

      {/* Weekday header */}
      <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-500">
        {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((d) => (
          <div key={d} className="py-2">{d}</div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="mt-1 grid grid-cols-7 gap-2">
        {range.days.map((d) => {
          const key = formatYMD(d);
          const isOtherMonth = d.getMonth() !== cursor.getMonth();
          const evs = eventsByDay.get(key) || [];
          return (
            <div
              key={key}
              className={`min-h-[110px] rounded-2xl border p-2 ${isOtherMonth ? 'bg-slate-50/60 border-slate-200' : 'bg-white border-slate-200'} shadow-sm`}
            >
              <div className="mb-2 text-right text-[11px] font-semibold text-slate-500">
                {d.getDate()}
              </div>
              <div className="space-y-1">
                {evs.slice(0, 4).map((ev) => (
                  <LeaveTooltip key={`${ev.id}-${ev.requester?.id}`} leave={ev}>
                    <div
                      className={`truncate rounded-md px-2 py-1 text-[11px] cursor-pointer ${statusClass(ev.status)}`}
                    >
                      {(ev.requester?.full_name || '—').split(' ')[0]} — {ev.leave_type}
                    </div>
                  </LeaveTooltip>
                ))}
                {evs.length > 4 && (
                  <div className="text-center text-[10px] text-slate-500">+{evs.length - 4} more</div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap gap-3 text-xs">
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded bg-accent-500"></span> Pending
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded bg-mint-600"></span> Approved
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded bg-red-600"></span> Rejected
        </span>
      </div>
    </div>
  );
}
