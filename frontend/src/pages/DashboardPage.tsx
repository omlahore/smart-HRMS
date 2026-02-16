import { useEffect, useMemo, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';
import TodayAttendance from '../components/TodayAttendance';
import RoughNotepad from '../components/RoughNotepad';
import DashboardTasks from '../components/DashboardTasks';
import OrganizationSummary from '../components/OrganizationSummary';
import AnnouncementsList from '../components/AnnouncementsList';
import { API_URL } from '../lib/api';

type LeaveItem = {
  id: string;
  user_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  status: 'pending' | 'approved' | 'rejected';
  requester?: { id: string; full_name: string; role?: string } | null;
};


function Stat({
  label,
  value,
  to,
  index = 0,
}: {
  label: string;
  value: number | string;
  to?: string;
  index?: number;
}) {
  const content = (
    <div
      className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 h-full flex flex-col"
      style={{
        animation: `fadeInUp 0.5s ease-out ${index * 0.1}s both`,
      }}
    >
      <div className="text-sm font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-slate-900 flex-1 flex items-end">{value}</div>
    </div>
  );
  return to ? <Link to={to} className="block h-full">{content}</Link> : content;
}

function AttendanceStat({
  timeLog,
  index = 0,
}: {
  timeLog: { clock_in: string; clock_out: string | null } | null;
  index?: number;
}) {
  const formatTime = (iso: string) => {
    const date = new Date(iso);
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  const isLoggedIn = timeLog && !timeLog.clock_out;
  const status = isLoggedIn ? 'Logged In' : timeLog ? 'Logged Out' : 'Not Logged In';
  const statusColor = isLoggedIn ? 'text-green-600' : timeLog ? 'text-slate-600' : 'text-slate-400';

  return (
    <Link
      to="/time"
      className="block h-full rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 hover:shadow-md transition-all duration-300 flex flex-col"
      style={{
        animation: `fadeInUp 0.5s ease-out ${index * 0.1}s both`,
      }}
    >
      <div className="text-sm font-medium text-slate-500">Attendance</div>
      <div className={`mt-1 text-lg font-bold ${statusColor}`}>{status}</div>
      {timeLog && (
        <div className="mt-2 space-y-1 text-xs text-slate-500 flex-1 flex flex-col justify-end">
          <div>In: {formatTime(timeLog.clock_in)}</div>
          {timeLog.clock_out && <div>Out: {formatTime(timeLog.clock_out)}</div>}
        </div>
      )}
      {!timeLog && <div className="flex-1" />}
    </Link>
  );
}

function SkeletonTile() {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
      <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
      <div className="mt-3 h-8 w-16 animate-pulse rounded bg-slate-200" />
    </div>
  );
}

// Welcome Header Component with Live Date/Time and Attendance
function WelcomeHeader({
  employeeName,
  avatarUrl,
  timeLog,
  isStaff
}: {
  employeeName: string;
  avatarUrl?: string | null;
  timeLog: { clock_in: string; clock_out: string | null } | null;
  isStaff: boolean;
}) {
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    // Update time every minute
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000); // 60 seconds

    // Also update immediately on mount
    setCurrentTime(new Date());

    return () => clearInterval(interval);
  }, []);

  const formatTime = (iso: string) => {
    const date = new Date(iso);
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  const dayName = currentTime.toLocaleDateString('en-US', { weekday: 'long' });
  const day = currentTime.getDate();
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const month = monthNames[currentTime.getMonth()];
  const year = currentTime.getFullYear();
  const dateStr = `${day} ${month} ${year}`;
  const timeStr = currentTime.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const isLoggedIn = timeLog && !timeLog.clock_out;
  const attendanceStatus = isLoggedIn ? 'Logged In' : timeLog ? 'Logged Out' : 'Not Logged In';
  const attendanceColor = isLoggedIn ? 'text-green-600' : timeLog ? 'text-slate-600' : 'text-slate-400';

  return (
    <div
      className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100 hover:shadow-md transition-all duration-300 overflow-hidden relative"
      style={{
        animation: 'fadeInUp 0.6s ease-out 0.1s both',
      }}
    >
      {/* Subtle background gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-brand-50/0 to-transparent opacity-0 hover:opacity-100 transition-opacity duration-500" />

      <div className="flex items-center gap-4 relative">
        {/* Profile Picture with hover effect */}
        <div className="flex-shrink-0 relative group">
          <div className="absolute inset-0 rounded-full bg-gradient-to-br from-brand-400 to-brand-600 opacity-0 group-hover:opacity-20 blur-md transition-opacity duration-300" />
          <img
            src={avatarUrl || '/user.png'}
            alt={employeeName}
            className="relative h-16 w-16 rounded-full object-cover ring-2 ring-brand-200 group-hover:ring-brand-400 transition-all duration-300 group-hover:scale-105"
            onError={(e) => {
              // Fallback to placeholder if image fails to load
              (e.target as HTMLImageElement).src = '/user.png';
            }}
          />
        </div>

        {/* Welcome Text, Date/Time, and Attendance */}
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-slate-900 group-hover:text-brand-700 transition-colors duration-300" style={{ fontFamily: '"Unbounded", ui-sans-serif, system-ui' }}>
            Welcome, {employeeName}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <span className="font-medium">{dayName}</span>
            <span className="text-slate-400">•</span>
            <span>{dateStr}</span>
            <span className="text-slate-400">•</span>
            <span className="font-medium text-slate-900 bg-brand-50 px-2 py-0.5 rounded-md">
              {timeStr}
            </span>
            {!isStaff && (
              <>
                <span className="text-slate-400">•</span>
                <Link
                  to="/time"
                  className={`font-medium ${attendanceColor} hover:underline`}
                >
                  {attendanceStatus}
                  {timeLog && (
                    <span className="ml-1 text-xs">
                      ({formatTime(timeLog.clock_in)}{timeLog.clock_out ? ` - ${formatTime(timeLog.clock_out)}` : ''})
                    </span>
                  )}
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';
  const isStaff = ['admin', 'hr', 'manager'].includes(profile?.role || '');
  const userRole = profile?.role || 'employee';

  const [loading, setLoading] = useState(true);
  const [pendingLeaves, setPendingLeaves] = useState<LeaveItem[]>([]);
  const [checkinsToday, setCheckinsToday] = useState<number>(0);
  const [peopleCount, setPeopleCount] = useState<number>(0);
  const [todayTimeLog, setTodayTimeLog] = useState<{ clock_in: string; clock_out: string | null } | null>(null);
  const [dailyHours, setDailyHours] = useState<number>(0);
  const [onTimeStreak, setOnTimeStreak] = useState<number>(0);

  // Check if current user can approve a specific leave request
  function canApproveRequest(leave: LeaveItem): boolean {
    if (!isStaff) return false;
    if (leave.status !== 'pending') return false;

    // Prevent self-approval
    if (leave.user_id === profile?.id) return false;

    const requesterRole = leave.requester?.role || 'employee';

    // Admin can approve all requests
    if (userRole === 'admin') return true;

    // HR can approve employee and manager requests (NOT HR requests)
    if (userRole === 'hr' && (requesterRole === 'employee' || requesterRole === 'manager')) return true;

    // Manager can approve employee requests
    if (userRole === 'manager' && requesterRole === 'employee') return true;

    return false;
  }

  // Filter pending leaves to only show those the current user can approve
  const approvableLeaves = useMemo(() => {
    return pendingLeaves.filter(leave => canApproveRequest(leave));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingLeaves, userRole, profile?.id, isStaff]);

  async function load() {
    setLoading(true);

    try {
      const today = new Date();
      const y = today.getFullYear();
      const m = String(today.getMonth() + 1).padStart(2, '0');
      const d = String(today.getDate()).padStart(2, '0');
      const ymd = `${y}-${m}-${d}`;

      const headers = { Authorization: `Bearer ${token}` };

      // Fetch all data in parallel for maximum speed
      const promises: Promise<any>[] = [
        // Leave requests - always fetch
        fetch(`${API_URL}/leave?status=pending`, { headers }).then(res => res.ok ? res.json() : []).catch(() => []),
        // Today's time log - always fetch
        fetch(`${API_URL}/time-logs`, { headers })
          .then(res => res.ok ? res.json() : [])
          .then((logs: any[]) => {
            // Find today's log
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);

            const todayLog = logs.find((log: any) => {
              const logDate = new Date(log.clock_in);
              return logDate >= today && logDate < tomorrow;
            });
            return todayLog || null;
          })
          .catch(() => null),
      ];

      // Conditional fetches for staff
      if (isStaff) {
        promises.push(
          fetch(`${API_URL}/checkins?date=${ymd}`, { headers })
            .then(res => res.ok ? res.json() : [])
            .then(data => Array.isArray(data) ? data.length : 0)
            .catch(() => 0),
          fetch(`${API_URL}/people`, { headers })
            .then(res => res.ok ? res.json() : [])
            .then(data => Array.isArray(data) ? data.length : 0)
            .catch(() => 0)
        );
      }

      // Fetch daily hours from timeflow
      promises.push(
        fetch(`${API_URL}/time-logs/timeflow/today`, { headers })
          .then(res => res.ok ? res.json() : [])
          .then((entries: any[]) => {
            if (!Array.isArray(entries)) return 0;
            // Sum up total_hours from all timeflow entries for today
            const now = new Date();
            const total = entries.reduce((sum, entry) => {
              if (entry.total_hours !== null && entry.total_hours !== undefined) {
                return sum + entry.total_hours;
              } else if (entry.clock_in && !entry.clock_out) {
                // Active entry - calculate hours from clock_in to now
                const start = new Date(entry.clock_in);
                const diffMs = now.getTime() - start.getTime();
                const hours = diffMs / (1000 * 60 * 60);
                return sum + hours;
              }
              return sum;
            }, 0);
            return Math.round(total * 10) / 10; // Round to 1 decimal place
          })
          .catch(() => 0)
      );

      // Fetch attendance logs to calculate on-time streak
      promises.push(
        fetch(`${API_URL}/time-logs`, { headers })
          .then(res => res.ok ? res.json() : [])
          .catch(() => [])
          .then((logs: any[]) => {
            if (!Array.isArray(logs)) return 0;
            // Filter to only attendance logs (no project_id or task_id)
            const attendanceLogs = logs.filter((log: any) =>
              log.user_id === profile?.id &&
              !log.project_id &&
              !log.task_id &&
              log.clock_in
            );

            // Sort by clock_in date (newest first)
            attendanceLogs.sort((a: any, b: any) =>
              new Date(b.clock_in).getTime() - new Date(a.clock_in).getTime()
            );

            // Calculate on-time streak
            // On-time = clocked in before 12:00 PM (noon)
            let streak = 0;
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            for (let i = 0; i < attendanceLogs.length; i++) {
              const logDate = new Date(attendanceLogs[i].clock_in);
              const expectedDate = new Date(today);
              expectedDate.setDate(expectedDate.getDate() - i);

              // Check if this log is for the expected date
              const logDateStr = logDate.toDateString();
              const expectedDateStr = expectedDate.toDateString();

              if (logDateStr === expectedDateStr) {
                // Check if clocked in before 12 PM
                const clockInHour = logDate.getHours();
                const clockInMinutes = logDate.getMinutes();
                const clockInTime = clockInHour * 60 + clockInMinutes;
                const noonTime = 12 * 60; // 12:00 PM

                if (clockInTime < noonTime) {
                  streak++;
                } else {
                  // Late login breaks the streak
                  break;
                }
              } else {
                // Missing day breaks the streak
                break;
              }
            }

            return streak;
          })
      );

      // Wait for all requests in parallel
      const results = await Promise.all(promises);

      // Update state with results
      setPendingLeaves(Array.isArray(results[0]) ? results[0] : []);
      setTodayTimeLog(results[1] || null);

      if (isStaff) {
        setCheckinsToday(typeof results[2] === 'number' ? results[2] : 0);
        setPeopleCount(typeof results[3] === 'number' ? results[3] : 0);
        setDailyHours(typeof results[4] === 'number' ? results[4] : 0);
        setOnTimeStreak(typeof results[5] === 'number' ? results[5] : 0);
      } else {
        setCheckinsToday(0);
        setPeopleCount(0);
        setDailyHours(typeof results[2] === 'number' ? results[2] : 0);
        setOnTimeStreak(typeof results[3] === 'number' ? results[3] : 0);
      }
    } catch {
      // swallow; show zeros
      setPeopleCount(0);
      setCheckinsToday(0);
      setTodayTimeLog(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (token) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, isStaff]);


  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      {profile && (
        <WelcomeHeader
          employeeName={profile.full_name || profile.email || 'Employee'}
          avatarUrl={profile.avatar_url}
          timeLog={todayTimeLog}
          isStaff={isStaff}
        />
      )}

      {/* Stats row - only for staff */}
      {isStaff && (
        <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-4 items-stretch">
          {loading ? (
            <>
              <SkeletonTile />
              <SkeletonTile />
              <SkeletonTile />
              <SkeletonTile />
            </>
          ) : (
            <>
              <Stat
                label="Pending leave approvals"
                value={pendingLeaves.length}
                to="/leave"
                index={0}
              />
              <AttendanceStat timeLog={todayTimeLog} index={1} />
              <Stat label="Today's check-ins" value={checkinsToday} to="/checkins" index={2} />
              <Stat label="People" value={peopleCount} to="/people" index={3} />
            </>
          )}
        </div>
      )}

      {/* Daily Hours and On-Time Streak - for all users */}
      <div className="grid gap-4 md:grid-cols-2 items-stretch">
        {loading ? (
          <>
            <SkeletonTile />
            <SkeletonTile />
          </>
        ) : (
          <>
            <Stat
              label="Daily Hours"
              value={`${dailyHours}h`}
              to="/timeflow"
              index={4}
            />
            <Stat
              label="On-Time Streak"
              value={`${onTimeStreak} ${onTimeStreak === 1 ? 'day' : 'days'}`}
              index={5}
            />
          </>
        )}
      </div>

      {/* Content row - Quick Actions, Notepad, Lime Board - moved up for employees */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* Quick actions (employee) or Approvals (staff) */}
        {isStaff ? (
          <div
            className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 hover:shadow-md transition-all duration-300"
            style={{
              animation: 'fadeInUp 0.6s ease-out 0.3s both',
            }}
          >
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-700">Pending approvals</h3>
              <Link to="/leave" className="text-xs text-brand-700 hover:text-brand-600 font-medium hover:underline transition-colors">
                Manage →
              </Link>
            </div>
            {loading ? (
              <div className="space-y-3">
                <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" />
              </div>
            ) : approvableLeaves.length ? (
              <ul className="divide-y divide-slate-100">
                {approvableLeaves.slice(0, 6).map((l, idx) => (
                  <li
                    key={l.id}
                    className="py-3 group hover:bg-slate-50 rounded-lg px-2 -mx-2 transition-all duration-200"
                    style={{
                      animation: `fadeInUp 0.4s ease-out ${0.4 + idx * 0.05}s both`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-slate-900 group-hover:text-brand-700 transition-colors truncate">
                          {l.requester?.full_name || '—'} — {l.leave_type}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {l.start_date} → {l.end_date}
                        </div>
                      </div>
                      <Link
                        to="/leave"
                        className="rounded-lg bg-mint-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-mint-700 hover:scale-105 transition-all duration-200 shadow-sm hover:shadow-md shrink-0"
                      >
                        Review
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-sm text-slate-500">No pending approvals.</div>
            )}
          </div>
        ) : (
          <div
            className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 hover:shadow-md transition-all duration-300"
            style={{
              animation: 'fadeInUp 0.6s ease-out 0.3s both',
            }}
          >
            <h3 className="mb-3 text-sm font-semibold text-slate-700">Quick actions</h3>
            <div className="flex flex-wrap gap-2">
              {[
                { to: '/timeflow', label: 'Timeflow' },
                { to: '/leave', label: 'Request leave' },
                { to: '/profile', label: 'Update profile' },
              ].map((action, idx) => (
                <Link
                  key={action.to}
                  to={action.to}
                  className="group rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 transition-all duration-200 hover:scale-105 hover:shadow-sm"
                  style={{
                    animation: `fadeInUp 0.4s ease-out ${0.4 + idx * 0.05}s both`,
                  }}
                >
                  {action.label}
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Dashboard Tasks */}
        <DashboardTasks />

        {/* Rough Notepad */}
        <RoughNotepad />

        {/* <ActiveTasksPage/> */}

        {/* Lime Board (Announcements) - Employees only */}
        {!isStaff && <AnnouncementsList />}
      </div>

      {/* Organization Summary - moved to top below stats for staff */}
      {isStaff && <OrganizationSummary token={token} />}

      {/* Who's in today - only for admin/hr */}
      {isStaff && <TodayAttendance />}

      {/* HR: extra panel */}
      {isStaff && (
        <div
          className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 hover:shadow-md transition-all duration-300 overflow-hidden relative group"
          style={{
            animation: 'fadeInUp 0.6s ease-out 0.5s both',
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-br from-brand-50/0 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
          <div className="relative flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-700 group-hover:text-brand-700 transition-colors">People</h3>
              <div className="mt-2 text-sm text-slate-500">Manage roles, departments, and people.</div>
            </div>
            <Link
              to="/people"
              className="rounded-xl bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-700 ring-1 ring-brand-100 hover:bg-brand-100 hover:ring-brand-200 hover:scale-105 transition-all duration-200 shadow-sm hover:shadow-md"
            >
              View All →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
