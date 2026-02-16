import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthProvider';
import { TableSkeleton } from '../components/Skeleton';
import { API_URL } from '../lib/api';
import DatePicker from '../components/DatePicker';
import { X } from 'lucide-react';

type Item = {
  id: string;
  clock_in: string;
  clock_out?: string | null;
  plan_today?: string | null;
  asana_updated?: boolean | null;
  blockers?: string | null;
  gps_lat?: number | null;
  gps_long?: number | null;
  gps_accuracy?: number | null;
  device_id?: string | null;
  user: {
    id: string;
    full_name: string;
    email: string;
    department?: string | null;
    role?: string | null;
    avatar_url?: string | null;
  };
};

type TimeflowEntry = {
  id: string;
  user_id: string;
  clock_in: string;
  clock_out?: string | null;
  total_hours?: number | null;
  notes?: string | null;
  plan_today?: string | null;
  billable: boolean;
  extra: boolean;
  extra_billing_reason?: string | null;
  reason?: string | null;
  project_id?: string | null;
  task_id?: string | null;
  created_at: string;
  entry_color?: string | null;
  projects?: {
    id: string;
    name: string;
    color?: string | null;
    clients?: {
      id: string;
      company_name: string;
    } | null;
  } | null;
};

export default function CheckinsPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';
  const isAdmin = ['admin', 'hr', 'manager'].includes(profile?.role || '');

  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedUserName, setSelectedUserName] = useState<string>('');
  const [timeflowEntries, setTimeflowEntries] = useState<TimeflowEntry[]>([]);
  const [timeflowLoading, setTimeflowLoading] = useState(false);

  async function load() {
    setLoading(true);
    const res = await fetch(`${API_URL}/checkins?date=${date}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    setItems(res.ok ? json : []);
    setLoading(false);
  }
  useEffect(() => {
    if (token) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, date]);

  // Reload timeflow entries when date changes if modal is open
  useEffect(() => {
    if (selectedUserId && isAdmin && token) {
      loadUserTimeflow(selectedUserId, selectedUserName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return items;
    return items.filter(
      (i) =>
        (i.user.full_name || '').toLowerCase().includes(t) ||
        (i.user.email || '').toLowerCase().includes(t)
    );
  }, [items, q]);

  // Helper functions for timeflow display
  const formatHours = (hours: number) => {
    if (!hours || hours === 0) return '0h';
    
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    
    const finalHours = m === 60 ? h + 1 : h;
    const finalMinutes = m === 60 ? 0 : m;
    
    if (finalHours === 0) {
      return `${finalMinutes}m`;
    } else if (finalMinutes === 0) {
      return `${finalHours}h`;
    } else {
      return `${finalHours}h ${finalMinutes}m`;
    }
  };

  const formatTime12Hour = (timeString: string) => {
    const [hours, minutes] = timeString.split(':').map(Number);
    const period = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12;
    return `${displayHours}:${String(minutes).padStart(2, '0')} ${period}`;
  };

  const dateToTimeString = (date: Date) => {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  };

  const formatTimeRange = (clockIn: string, clockOut: string | null | undefined) => {
    const start = new Date(clockIn);
    const end = clockOut ? new Date(clockOut) : new Date();
    const startTime = dateToTimeString(start);
    const endTime = clockOut ? dateToTimeString(end) : '...';
    return `${formatTime12Hour(startTime)} - ${endTime === '...' ? '...' : formatTime12Hour(endTime)}`;
  };

  const formatDateHeader = (date: Date) => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}`;
  };

  const loadUserTimeflow = async (userId: string, userName: string) => {
    if (!isAdmin || !token) return;
    
    setTimeflowLoading(true);
    setSelectedUserId(userId);
    setSelectedUserName(userName);
    
    try {
      const res = await fetch(`${API_URL}/time-logs/timeflow/user/${userId}?date=${date}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      if (res.ok) {
        const data = await res.json();
        const entriesList = Array.isArray(data) ? data : [];
        
        // Parse entry_color from notes if stored as JSON
        const parsedEntries = entriesList.map((entry: any) => {
          let entry_color: string | null = null;
          if (entry.notes) {
            try {
              const parsed = JSON.parse(entry.notes);
              if (parsed.entry_color) {
                entry_color = parsed.entry_color;
              }
            } catch {
              // If notes is not JSON, treat as regular notes
            }
          }
          return { ...entry, entry_color };
        });
        
        setTimeflowEntries(parsedEntries);
      } else {
        console.error('Failed to load user timeflow:', res.status);
        setTimeflowEntries([]);
      }
    } catch (error) {
      console.error('Error loading user timeflow:', error);
      setTimeflowEntries([]);
    } finally {
      setTimeflowLoading(false);
    }
  };

  const closeTimeflowModal = () => {
    setSelectedUserId(null);
    setSelectedUserName('');
    setTimeflowEntries([]);
  };

  // Group entries by date
  const groupedEntries = useMemo(() => {
    const groups: { [key: string]: TimeflowEntry[] } = {};
    timeflowEntries.forEach(entry => {
      const date = new Date(entry.clock_in);
      const dateKey = date.toISOString().split('T')[0];
      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }
      groups[dateKey].push(entry);
    });
    
    // Sort each date group by clock_in (newest first)
    Object.keys(groups).forEach(dateKey => {
      groups[dateKey].sort((a, b) => new Date(b.clock_in).getTime() - new Date(a.clock_in).getTime());
    });
    
    return groups;
  }, [timeflowEntries]);

  const getDailyTotal = (dateKey: string) => {
    return (groupedEntries[dateKey] || [])
      .filter(e => e.total_hours)
      .reduce((sum, e) => sum + (e.total_hours || 0), 0);
  };

  const sortedDateKeys = Object.keys(groupedEntries).sort((a, b) => b.localeCompare(a));

  // Helper function to convert hex to rgba with opacity
  const hexToRgba = (hex: string, opacity: number) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  };

  const LocationCell = ({ item }: { item: Item }) => {
    const lat = item.gps_lat != null ? Number(item.gps_lat) : null;
    const long = item.gps_long != null ? Number(item.gps_long) : null;
    const acc = item.gps_accuracy != null ? Number(item.gps_accuracy) : null;
    if (lat == null || long == null || Number.isNaN(lat) || Number.isNaN(long)) return <span className="text-slate-400">—</span>;
    const mapUrl = `https://www.google.com/maps?q=${lat},${long}`;
    return (
      <a
        href={mapUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="text-brand-600 hover:text-brand-700 hover:underline text-xs"
      >
        📍 {lat.toFixed(4)}, {long.toFixed(4)}
        {acc != null && !Number.isNaN(acc) ? ` (±${Math.round(acc)}m)` : ''}
      </a>
    );
  };

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-900">Daily Check-ins</h2>
        <p className="mt-1 text-sm text-slate-600">View daily attendance, plans, and timeflow entries for team members</p>
      </div>

      <div className="mb-4 grid grid-cols-1 gap-2 md:grid-cols-[240px_1fr]">
        <DatePicker
          value={date}
          onChange={setDate}
        />
        <input
          placeholder="Search by name or email…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
        />
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Person</th>
                <th className="px-3 py-2 text-left font-medium">Department</th>
                <th className="px-3 py-2 text-left font-medium">Log In</th>
                <th className="px-3 py-2 text-left font-medium">Location</th>
                <th className="px-3 py-2 text-left font-medium">Plan</th>
                <th className="px-3 py-2 text-left font-medium">Asana</th>
                <th className="px-3 py-2 text-left font-medium">Blockers</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((it) => (
                <tr 
                  key={it.id} 
                  className={`border-t border-slate-100 align-top ${isAdmin ? 'cursor-pointer hover:bg-slate-50' : ''}`}
                  onClick={() => isAdmin && loadUserTimeflow(it.user.id, it.user.full_name || it.user.email)}
                >
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <img
                        src={it.user.avatar_url || '/logo.png'}
                        alt=""
                        className="h-7 w-7 rounded-full ring-1 ring-slate-200 object-cover"
                      />
                      <div>
                        <div className={`font-medium text-slate-800 ${isAdmin ? 'hover:text-brand-600' : ''}`}>
                          {it.user.full_name || '—'}
                        </div>
                        <div className="text-xs text-slate-500">{it.user.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2">{it.user.department || '—'}</td>
                  <td className="px-3 py-2">{new Date(it.clock_in).toLocaleString()}</td>
                  <td className="px-3 py-2">
                    <LocationCell item={it} />
                  </td>
                  <td className="px-3 py-2 max-w-[360px]">{it.plan_today || '—'}</td>
                  <td className="px-3 py-2">
                    {it.asana_updated == null ? '—' : it.asana_updated ? 'Yes' : 'No'}
                  </td>
                  <td className="px-3 py-2 max-w-[360px]">{it.blockers || '—'}</td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                    No check-ins for this day.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Timeflow Modal for Admin */}
      {selectedUserId && isAdmin && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-50 p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="relative w-full max-w-4xl max-h-[90vh] rounded-lg bg-white shadow-xl overflow-hidden flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">Timeflow Entries</h3>
                <p className="text-sm text-slate-500 mt-1">{selectedUserName}</p>
              </div>
              <button
                onClick={closeTimeflowModal}
                className="rounded-lg p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                title="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6">
              {timeflowLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-slate-500">Loading timeflow entries...</div>
                </div>
              ) : timeflowEntries.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  No timeflow entries found for today.
                </div>
              ) : (
                <div className="space-y-4">
                  {sortedDateKeys.map((dateKey) => {
                    const dateEntries = groupedEntries[dateKey];
                    const date = new Date(dateKey);
                    const dailyTotal = getDailyTotal(dateKey);
                    
                    return (
                      <div key={dateKey} className="rounded-lg bg-white shadow-sm ring-1 ring-slate-100">
                        {/* Date Header */}
                        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
                          <div className="text-sm text-slate-600">{formatDateHeader(date)}</div>
                          <div className="text-sm font-bold text-slate-900">
                            Total: {formatHours(dailyTotal)}
                          </div>
                        </div>
                        
                        {/* Entries for this date */}
                        <div className="divide-y divide-slate-100">
                          {dateEntries.map((entry) => {
                            const entryColor = entry.entry_color || entry.projects?.color || '#A8D5BA';
                            const backgroundColor = hexToRgba(entryColor, 0.1);
                            const borderColor = hexToRgba(entryColor, 0.3);
                            
                            return (
                              <div
                                key={entry.id}
                                className="flex items-center gap-3 px-4 py-3"
                                style={{ 
                                  backgroundColor,
                                  borderLeft: `4px solid ${borderColor}`,
                                }}
                              >
                                {/* Description */}
                                <div className="flex-1">
                                  <div className="text-sm font-medium text-slate-900">
                                    {entry.plan_today || '—'}
                                  </div>
                                  {entry.reason && (
                                    <div className="mt-1 text-xs text-slate-500">
                                      Reason: {entry.reason}
                                    </div>
                                  )}
                                </div>
                                
                                {/* Project */}
                                <div className="rounded-full bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-600">
                                  {entry.projects ? entry.projects.name : 'No Project'}
                                </div>
                                
                                {/* Billable Indicator */}
                                {entry.billable && (
                                  <div className="rounded-full bg-green-100 px-2 py-1 text-xs font-medium text-green-700">
                                    Billable
                                  </div>
                                )}
                                
                                {/* Time Range */}
                                <div className="text-sm text-slate-600">
                                  {formatTimeRange(entry.clock_in, entry.clock_out)}
                                </div>
                                
                                {/* Duration */}
                                <div className="text-sm font-bold text-slate-900">
                                  {entry.total_hours ? formatHours(entry.total_hours) : '0h'}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
