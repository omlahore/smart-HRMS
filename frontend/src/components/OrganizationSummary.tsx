import { useEffect, useState } from 'react';
import { Users, Clock, UserX, Cake, Calendar as CalendarIcon } from 'lucide-react';
import { API_URL } from '../lib/api';

type OrganizationSummaryData = {
  present: number;
  late_login: number;
  absent: number;
  total_active: number;
  upcoming_birthdays: Array<{
    id: string;
    full_name: string;
    birthday_date: string;
    birthday_month_day: string;
    days_until: number;
  }>;
  upcoming_festivals: Array<{
    name: string;
    date: string;
    days_until: number;
  }>;
};

function StatCard({
  icon: Icon,
  label,
  value,
  color = 'slate',
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number | string;
  color?: 'slate' | 'green' | 'amber' | 'red';
}) {
  const colorClasses = {
    slate: 'bg-slate-50 text-slate-600 ring-slate-200',
    green: 'bg-green-50 text-green-600 ring-green-200',
    amber: 'bg-amber-50 text-amber-600 ring-amber-200',
    red: 'bg-red-50 text-red-600 ring-red-200',
  };

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
      <div className="flex items-center gap-3">
        <div className={`rounded-xl p-2 ring-1 ${colorClasses[color]}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <div className="text-xs font-medium text-slate-500">{label}</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{value}</div>
        </div>
      </div>
    </div>
  );
}

export default function OrganizationSummary({ token }: { token: string }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<OrganizationSummaryData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`${API_URL}/organization/summary`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error || 'Failed to load organization summary');
        }

        const json = await res.json();
        setData(json);
      } catch (e: any) {
        console.error('Error loading organization summary:', e);
        setError(e?.message || 'Failed to load data');
      } finally {
        setLoading(false);
      }
    }

    if (token) load();
  }, [token, API_URL]);

  if (loading) {
    return (
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h2 className="mb-4 text-lg font-bold text-slate-900">Organization Summary</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h2 className="mb-4 text-lg font-bold text-slate-900">Organization Summary</h2>
        <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const day = date.getDate();
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const month = monthNames[date.getMonth()];
    const year = date.getFullYear();
    return `${day} ${month} ${year}`;
  };

  const formatDaysUntil = (days: number) => {
    if (days === 0) return 'Today';
    if (days === 1) return 'Tomorrow';
    return `In ${days} days`;
  };

  return (
    <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <div className="space-y-6">
        <h2 className="text-lg font-bold text-slate-900">Organization Summary</h2>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <StatCard icon={Users} label="Present" value={data.present} color="green" />
        <StatCard icon={Clock} label="Late Login" value={data.late_login} color="amber" />
        <StatCard icon={UserX} label="Absent" value={data.absent} color="red" />
      </div>

      {/* Upcoming Birthdays & Festivals */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Upcoming Birthdays */}
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="mb-3 flex items-center gap-2">
            <div className="rounded-lg bg-pink-50 p-2 ring-1 ring-pink-200">
              <Cake className="h-4 w-4 text-pink-600" />
            </div>
            <h3 className="text-sm font-semibold text-slate-700">Upcoming Birthdays</h3>
          </div>
          {data.upcoming_birthdays.length > 0 ? (
            <ul className="space-y-2">
              {data.upcoming_birthdays.map((emp) => (
                <li key={emp.id} className="flex items-center justify-between text-sm">
                  <div>
                    <div className="font-medium text-slate-900">{emp.full_name}</div>
                    <div className="text-xs text-slate-500">{formatDate(emp.birthday_date)}</div>
                  </div>
                  <span className="rounded-full bg-pink-50 px-2 py-1 text-xs font-medium text-pink-700 ring-1 ring-pink-200">
                    {formatDaysUntil(emp.days_until)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-sm text-slate-500">No upcoming birthdays</div>
          )}
        </div>

        {/* Upcoming Festivals */}
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="mb-3 flex items-center gap-2">
            <div className="rounded-lg bg-purple-50 p-2 ring-1 ring-purple-200">
              <CalendarIcon className="h-4 w-4 text-purple-600" />
            </div>
            <h3 className="text-sm font-semibold text-slate-700">Upcoming Festivals</h3>
          </div>
          {data.upcoming_festivals.length > 0 ? (
            <ul className="space-y-2">
              {data.upcoming_festivals.map((fest, idx) => (
                <li key={`${fest.date}-${idx}`} className="flex items-center justify-between text-sm">
                  <div>
                    <div className="font-medium text-slate-900">{fest.name}</div>
                    <div className="text-xs text-slate-500">{formatDate(fest.date)}</div>
                  </div>
                  <span className="rounded-full bg-purple-50 px-2 py-1 text-xs font-medium text-purple-700 ring-1 ring-purple-200">
                    {formatDaysUntil(fest.days_until)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-sm text-slate-500">No upcoming festivals</div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}

