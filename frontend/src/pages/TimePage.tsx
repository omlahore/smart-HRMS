import { useEffect, useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';
import { TableSkeleton } from '../components/Skeleton';
import ClockOutModal from '../components/ClockOutModal';
import { showToast } from '../lib/toast';
import { API_URL } from '../lib/api';
import { extractErrorMessage } from '../lib/errorHandler';
import { Lock, Calendar } from 'lucide-react';
import Confetti, { type ConfettiRef } from '../components/Confetti';
import AdvancedLeaveRequest from '../components/AdvancedLeaveRequest';

type TimeLog = {
  id: string;
  user_id: string;
  clock_in: string;
  clock_out?: string | null;
  total_hours?: number | null;
  notes?: string | null;
  plan_today?: string | null;
  asana_updated?: boolean | null;
  blockers?: string | null;
  project_id?: string | null;
  task_id?: string | null;
  created_at: string;
};

export default function TimePage() {
  const { session, profile } = useAuth();
  const navigate = useNavigate();
  const token = session?.token || '';
  const currentUserId = profile?.id || '';
  const userRole = profile?.role || 'employee';
  const isStaff = ['admin', 'hr', 'manager'].includes(userRole);

  const [logs, setLogs] = useState<TimeLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [dailyHours, setDailyHours] = useState<number>(0);
  const [onTimeStreak, setOnTimeStreak] = useState<number>(0);
  const [calendarData, setCalendarData] = useState<Map<string, 'on-time' | 'late'>>(new Map());
  const confettiRef = useRef<ConfettiRef>(null);
  const confettiShownRef = useRef(false);
  const previousHoursRef = useRef<number>(0);
  const [selectedMonth, setSelectedMonth] = useState(new Date());

  // Log-in modal state (3 questions)
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState('');
  const [asana, setAsana] = useState<'yes' | 'no' | 'na'>('yes');
  const [blockers, setBlockers] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);

  // Leave request modal state
  const [showLeaveRequest, setShowLeaveRequest] = useState(false);
  const [leaveSummary, setLeaveSummary] = useState<any>(null);

  // Update current time every second
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Check if confetti was already shown today
  useEffect(() => {
    const today = new Date().toDateString();
    const confettiShownDate = localStorage.getItem('timeflow_confetti_date');
    confettiShownRef.current = confettiShownDate === today;
  }, []);

  // Fetch daily hours from timeflow
  useEffect(() => {
    if (!token) {
      setDailyHours(0);
      previousHoursRef.current = 0;
      return;
    }

    const fetchDailyHours = async () => {
      try {
        const res = await fetch(`${API_URL}/time-logs/timeflow/today`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.ok) {
          const entries = await res.json();
          if (Array.isArray(entries)) {
            const now = new Date();
            const total = entries.reduce((sum: number, entry: any) => {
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
            const roundedHours = Math.round(total * 10) / 10;

            // Check if we crossed the 9-hour threshold
            if (roundedHours >= 9 && previousHoursRef.current < 9 && !confettiShownRef.current) {
              // Trigger confetti animation
              confettiRef.current?.fire({});
              confettiShownRef.current = true;
              const today = new Date().toDateString();
              localStorage.setItem('timeflow_confetti_date', today);
            }

            previousHoursRef.current = roundedHours;
            setDailyHours(roundedHours);
          }
        }
      } catch (error) {
        console.error('Error fetching daily hours:', error);
        setDailyHours(0);
      }
    };

    fetchDailyHours();
    // Refresh every minute to update active entries
    const interval = setInterval(fetchDailyHours, 60000);
    return () => clearInterval(interval);
  }, [token, currentTime]);

  // Calculate on-time streak
  useEffect(() => {
    if (!token || !profile?.id) {
      setOnTimeStreak(0);
      return;
    }

    const calculateStreak = async () => {
      try {
        const res = await fetch(`${API_URL}/time-logs`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.ok) {
          const logs = await res.json();
          if (!Array.isArray(logs)) {
            setOnTimeStreak(0);
            return;
          }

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

          setOnTimeStreak(streak);
        }
      } catch (error) {
        console.error('Error calculating on-time streak:', error);
        setOnTimeStreak(0);
      }
    };

    calculateStreak();
  }, [token, profile?.id]);

  // Fetch calendar data (attendance logs for current month)
  useEffect(() => {
    if (!token || !profile?.id) {
      setCalendarData(new Map());
      return;
    }

    const fetchCalendarData = async () => {
      try {
        const res = await fetch(`${API_URL}/time-logs`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.ok) {
          const logs = await res.json();
          if (!Array.isArray(logs)) {
            setCalendarData(new Map());
            return;
          }

          // Filter to only attendance logs (no project_id or task_id)
          const attendanceLogs = logs.filter((log: any) =>
            log.user_id === profile?.id &&
            !log.project_id &&
            !log.task_id &&
            log.clock_in
          );

          // Map dates to login status (on-time or late)
          const dateMap = new Map<string, 'on-time' | 'late'>();
          const now = new Date();
          const currentMonth = now.getMonth();
          const currentYear = now.getFullYear();

          attendanceLogs.forEach((log: any) => {
            const logDate = new Date(log.clock_in);
            // Only include logs from current month
            if (logDate.getMonth() === currentMonth && logDate.getFullYear() === currentYear) {
              const dateKey = `${logDate.getFullYear()}-${String(logDate.getMonth() + 1).padStart(2, '0')}-${String(logDate.getDate()).padStart(2, '0')}`;

              // Check if clocked in before 12 PM (noon)
              const clockInHour = logDate.getHours();
              const clockInMinutes = logDate.getMinutes();
              const clockInTime = clockInHour * 60 + clockInMinutes;
              const noonTime = 12 * 60; // 12:00 PM

              // Only set if not already set (keep first login of the day)
              if (!dateMap.has(dateKey)) {
                dateMap.set(dateKey, clockInTime < noonTime ? 'on-time' : 'late');
              }
            }
          });

          setCalendarData(dateMap);
        }
      } catch (error) {
        console.error('Error fetching calendar data:', error);
        setCalendarData(new Map());
      }
    };

    fetchCalendarData();
  }, [token, profile?.id]);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/time-logs`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        console.error('Failed to load time logs:', res.status);
        setLogs([]);
        return;
      }

      const json = await res.json();
      // Ensure it's an array
      if (Array.isArray(json)) {
        // Filter to only show current user's attendance logs (no timeflow entries)
        // Attendance logs have no project_id - they're just login/logout times
        const filteredLogs = json.filter((log: TimeLog) =>
          log.user_id === currentUserId &&
          !log.project_id && // Exclude timeflow entries
          !log.task_id // Exclude task entries
        );
        setLogs(filteredLogs as TimeLog[]);
      } else {
        console.error('Expected array but got:', typeof json);
        setLogs([]);
      }
    } catch (error) {
      console.error('Error loading time logs:', error);
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (token && currentUserId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, currentUserId]);

  // Helper: check if a log is for today
  const isToday = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  };

  // Helper: check if a time log should have red tint
  // Conditions: logged in after 12:30 PM, before 9 PM, and less than 9 hours
  const shouldHaveRedTint = (log: TimeLog) => {
    if (!log.clock_in) return false;

    const clockInDate = new Date(log.clock_in);
    const hours = clockInDate.getHours();
    const minutes = clockInDate.getMinutes();
    const timeInMinutes = hours * 60 + minutes;

    // 12:30 PM = 12 * 60 + 30 = 750 minutes
    // 9 PM = 21 * 60 = 1260 minutes
    const isAfter1230PM = timeInMinutes >= 750; // 12:30 PM
    const isBefore9PM = timeInMinutes < 1260; // 9 PM

    // Check if less than 9 hours logged
    const hasLessThan9Hours = log.total_hours !== null && log.total_hours !== undefined && log.total_hours < 9;

    return isAfter1230PM && isBefore9PM && hasLessThan9Hours;
  };

  // Check if user has logged in today (any log entry for today, regardless of clock_out status)
  const todaysLogs = logs.filter(
    (l) => l.user_id === currentUserId && isToday(l.clock_in)
  );

  const hasLoggedInToday = todaysLogs.length > 0;

  // Only treat *today's* open attendance log as active shift
  const todaysOpenLogs = todaysLogs.filter(
    (l) => !l.clock_out
  );

  const hasOpen = todaysOpenLogs.length > 0;

  // Get the latest open shift for today (for logout button)
  const latestOpenShift =
    todaysOpenLogs.slice().sort(
      (a, b) => new Date(b.clock_in).getTime() - new Date(a.clock_in).getTime()
    )[0];

  function getDeviceId(): string {
    const str = `${window.screen.width}-${window.screen.height}-${navigator.userAgent}`;
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = ((h << 5) - h) + str.charCodeAt(i);
      h |= 0;
    }
    return `dev-${Math.abs(h).toString(36).slice(0, 12)}`;
  }

  async function submitLogIn() {
    setGpsLoading(true);
    const device_id = getDeviceId();
    let gps_lat: number | undefined;
    let gps_long: number | undefined;
    let gps_accuracy: number | undefined;

    if (navigator.geolocation) {
      try {
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            timeout: 10000,
            maximumAge: 60000,
            enableHighAccuracy: true,
          });
        });
        gps_lat = position.coords.latitude;
        gps_long = position.coords.longitude;
        gps_accuracy = position.coords.accuracy ?? undefined;
      } catch (err) {
        console.warn('GPS unavailable, clocking in without location:', err);
      }
    } else {
      console.warn('Geolocation not supported');
    }

    setGpsLoading(false);

    const body = {
      clock_in: new Date().toISOString(),
      plan_today: plan || undefined,
      asana_updated: asana === 'yes' ? true : asana === 'no' ? false : null,
      blockers: blockers || undefined,
      gps_lat,
      gps_long,
      gps_accuracy,
      device_id,
    };
    try {
      const res = await fetch(`${API_URL}/time-logs`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        let errorMessage = 'Log-in failed';
        try {
          const json = await res.json();
          errorMessage = json.error || errorMessage;
        } catch {
          errorMessage = `Log-in failed (${res.status})`;
        }
        showToast.error(errorMessage);
        return;
      }

      // Verify response is valid JSON
      const data = await res.json();
      if (!data || typeof data !== 'object') {
        showToast.error('Invalid response from server');
        return;
      }

      // Check for late login warning
      if (data.late_punch && data.late_punch.pl_deduction) {
        showToast.error(
          `You are logging in late. ${data.late_punch.pl_deduction} Paid Leave will be deducted.`
        );
      }

      setOpen(false);
      setPlan('');
      setAsana('yes');
      setBlockers('');
      load();
      showToast.success('Logged in successfully');
    } catch (error) {
      console.error('Log-in error:', error);
      const message = extractErrorMessage(error, 'Failed to log in. Please try again.');
      showToast.error(message);
    }
  }

  const [clockOutModalOpen, setClockOutModalOpen] = useState(false);
  const [clockOutLogId, setClockOutLogId] = useState<string>('');

  async function logOut(id?: string) {
    // Use provided ID or latest open shift
    const logId = id || latestOpenShift?.id;
    if (!logId) {
      showToast.error('No active shift found. Please refresh the page.');
      return;
    }

    // Find the log entry to check if it's from today or an old date
    const logEntry = logs.find(l => l.id === logId);
    const isOldShift = logEntry && !isToday(logEntry.clock_in);

    if (isOldShift) {
      // For old shifts, close directly without the timesheet modal
      try {
        const res = await fetch(`${API_URL}/time-logs/${logId}/clockout`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            clock_out: new Date(logEntry.clock_in).toISOString().split('T')[0] + 'T18:00:00.000Z', // Set to 6pm on the same date
          }),
        });

        if (!res.ok) {
          let errorMessage = 'Failed to close shift';
          try {
            const json = await res.json();
            errorMessage = json.error || errorMessage;
          } catch {
            errorMessage = `Failed to close shift (${res.status})`;
          }
          showToast.error(errorMessage);
          return;
        }

        showToast.success('Old shift closed successfully');
        load(); // Refresh the list
      } catch (error) {
        console.error('Error closing old shift:', error);
        showToast.error('Failed to close shift. Please try again.');
      }
    } else {
      // For today's shift, use the full clock-out modal with timesheet
      console.log('Opening clock-out modal for log ID:', logId);
      setClockOutLogId(logId);
      setClockOutModalOpen(true);
    }
  }

  const handleClockOutSuccess = () => {
    load();
    // Check for timesheet completion and award points
    checkTimesheetCompletion();
  };

  const checkTimesheetCompletion = async () => {
    // Timeflow feature removed - skip completion check
    return;
  };

  // Format time helper
  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Format date helper
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weekday = weekdays[date.getDay()];
    const day = date.getDate();
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const month = monthNames[date.getMonth()];
    const year = date.getFullYear();
    return `${weekday}, ${day} ${month} ${year}`;
  };

  // Group logs by date and merge multiple shifts per day into one
  // A shift should only show the first login and last logout of the day
  const groupedLogs = logs
    .filter((l) => l.user_id === currentUserId && !l.project_id && !l.task_id)
    .reduce((acc, log) => {
      const date = new Date(log.clock_in).toDateString();
      if (!acc[date]) {
        acc[date] = [];
      }
      acc[date].push(log);
      return acc;
    }, {} as Record<string, TimeLog[]>);

  // Merge multiple shifts per day into one shift (first login, last logout)
  const mergedLogs: Record<string, TimeLog[]> = {};
  for (const [date, dayLogs] of Object.entries(groupedLogs)) {
    // Sort by clock_in time
    const sorted = dayLogs.sort((a, b) =>
      new Date(a.clock_in).getTime() - new Date(b.clock_in).getTime()
    );

    // Get first login and last logout
    const firstLogin = sorted[0];
    const lastLogout = sorted.find(log => log.clock_out) || sorted[sorted.length - 1];

    // Create a merged log entry
    const mergedLog: TimeLog = {
      ...firstLogin,
      clock_out: lastLogout.clock_out || firstLogin.clock_out,
      // Calculate total hours from first login to last logout
      total_hours: firstLogin.clock_in && (lastLogout.clock_out || firstLogin.clock_out)
        ? (new Date(lastLogout.clock_out || firstLogin.clock_out || Date.now()).getTime() -
          new Date(firstLogin.clock_in).getTime()) / (1000 * 60 * 60)
        : firstLogin.total_hours,
    };

    mergedLogs[date] = [mergedLog];
  }

  const filteredDates = Object.keys(mergedLogs).filter(date => {
    const d = new Date(date);
    return d.getMonth() === selectedMonth.getMonth() && d.getFullYear() === selectedMonth.getFullYear();
  });

  const sortedDates = filteredDates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime());

  // Get timezone offset
  const getTimezoneOffset = () => {
    const offset = -currentTime.getTimezoneOffset() / 60;
    const sign = offset >= 0 ? '+' : '-';
    const absOffset = Math.abs(offset);
    return `GMT${sign}${absOffset}`;
  };

  // Format current time
  const formatCurrentTime = () => {
    return currentTime.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  };

  // Get last clock-out time
  const getLastClockOut = () => {
    const clockedOutLogs = logs
      .filter((l) => l.user_id === currentUserId && l.clock_out && !l.project_id && !l.task_id)
      .sort((a, b) => new Date(b.clock_out!).getTime() - new Date(a.clock_out!).getTime());

    if (clockedOutLogs.length === 0) return null;

    const lastClockOut = new Date(clockedOutLogs[0].clock_out!);
    const now = new Date();
    const diffMs = now.getTime() - lastClockOut.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    let dayLabel = '';
    if (diffDays === 0) {
      dayLabel = 'Today';
    } else if (diffDays === 1) {
      dayLabel = 'Yesterday';
    } else if (diffDays < 7) {
      dayLabel = `${diffDays} days ago`;
    } else {
      dayLabel = lastClockOut.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }

    const timeStr = lastClockOut.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    return `${dayLabel}, ${timeStr}`;
  };

  const lastClockOut = getLastClockOut();
  const isClockedIn = hasOpen;

  // Calculate progress percentage (hours / 9 * 100, capped at 100%)
  const progressPercentage = Math.min((dailyHours / 9) * 100, 100);
  const circumference = 2 * Math.PI * 88; // radius = 88
  const isComplete = dailyHours >= 9;
  const ringColor = isComplete ? '#FDC934' : '#82C341'; // Gold when complete, brand green otherwise

  // Fetch leave summary when opening leave request modal
  useEffect(() => {
    if (showLeaveRequest && !leaveSummary) {
      const fetchLeaveSummary = async () => {
        try {
          const res = await fetch(`${API_URL}/leave/summary`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const summary = await res.json();
            setLeaveSummary(summary);
          }
        } catch (error) {
          console.error('Error fetching leave summary:', error);
        }
      };
      fetchLeaveSummary();
    }
  }, [showLeaveRequest, leaveSummary, token]);

  const handleLeaveRequestSuccess = () => {
    setShowLeaveRequest(false);
    setLeaveSummary(null);
    showToast.success('Leave request submitted successfully');
  };

  const handleRegulariseLeave = () => {
    if (isStaff) {
      navigate('/leave-regularization');
    } else {
      showToast.info('Only staff members can regularize leave deductions');
    }
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-2xl font-bold text-slate-900">Time Log</h2>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleRegulariseLeave}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Calendar className="h-4 w-4" />
            Regularise Leave
          </button>
          <button
            type="button"
            onClick={() => setShowLeaveRequest(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 transition-colors"
          >
            <Calendar className="h-4 w-4" />
            Request Leave
          </button>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Current Session Section */}
        <div className="lg:col-span-1 relative">
          <Confetti
            ref={confettiRef}
            className="absolute top-0 left-0 z-10 w-full h-full rounded-2xl"
          />
          <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100 relative z-0">
            {/* Header */}
            <div className="mb-4 flex items-start justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  CURRENT SESSION
                </div>
                <div className="mt-2 text-3xl font-bold text-slate-900">
                  {formatCurrentTime()}
                </div>
              </div>
              <div className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                {getTimezoneOffset()}
              </div>
            </div>

            {/* Circular Status Indicator */}
            <div className="mb-6 flex items-center justify-center">
              <div className="relative flex h-48 w-48 items-center justify-center">
                {/* Outer ring */}
                <svg className="absolute inset-0 h-full w-full -rotate-90 transform">
                  {/* Background ring - neutral grey */}
                  <circle
                    cx="96"
                    cy="96"
                    r="88"
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="6"
                  />
                  {/* Progress arc - brand green when clocked in, gold when complete */}
                  {isClockedIn && (
                    <circle
                      cx="96"
                      cy="96"
                      r="88"
                      fill="none"
                      stroke={ringColor}
                      strokeWidth="6"
                      strokeDasharray={circumference}
                      strokeDashoffset={circumference * (1 - progressPercentage / 100)}
                      className="transition-all duration-1000"
                      strokeLinecap="round"
                    />
                  )}
                </svg>
                {/* Inner content - Status text */}
                <div className="relative z-10 text-center">
                  <div className={`text-2xl font-bold ${isClockedIn ? 'text-green-600' : 'text-slate-700'}`}>
                    {isClockedIn ? 'Clocked In' : 'Clocked Out'}
                  </div>
                </div>
              </div>
            </div>

            {/* Action Button */}
            {isClockedIn ? (
              <button
                onClick={() => logOut()}
                className="w-full rounded-xl px-4 py-3 text-sm font-semibold text-white transition-colors flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700"
              >
                <Lock className="h-4 w-4" />
                Clock Out Now
              </button>
            ) : hasLoggedInToday ? (
              <button
                disabled
                className="w-full rounded-xl px-4 py-3 text-sm font-semibold text-slate-500 transition-colors flex items-center justify-center gap-2 bg-slate-300 cursor-not-allowed"
              >
                <Lock className="h-4 w-4" />
                Logged in for the day
              </button>
            ) : (
              <button
                onClick={() => setOpen(true)}
                className="w-full rounded-xl px-4 py-3 text-sm font-semibold text-white transition-colors flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700"
              >
                <Lock className="h-4 w-4" />
                Clock In Now
              </button>
            )}

            {/* Last Clock Out */}
            {lastClockOut && (
              <div className="mt-4 text-center text-xs text-slate-500">
                Last clock out: {lastClockOut}
              </div>
            )}

            {/* Daily Hours and On-Time Streak Cards */}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <Link
                to="/timeflow"
                className="block h-full rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 hover:shadow-md transition-all duration-300 flex flex-col"
              >
                <div className="text-xs font-medium text-slate-500">Daily Hours</div>
                <div className="mt-1 text-xl font-bold text-slate-900 flex-1 flex items-end">
                  {Math.round(dailyHours * 10) / 10}h / 9
                </div>
              </Link>
              <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 flex flex-col">
                <div className="text-xs font-medium text-slate-500">On-Time Streak</div>
                <div className="mt-1 text-xl font-bold text-slate-900 flex-1 flex items-end">
                  {onTimeStreak} {onTimeStreak === 1 ? 'day' : 'days'}
                </div>
              </div>
            </div>

            {/* Mini Calendar */}
            <div className="mt-6 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
              <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </div>
              {/* Weekday headers */}
              <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-slate-400">
                {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => (
                  <div key={day}>{day}</div>
                ))}
              </div>
              {/* Calendar grid */}
              <div className="grid grid-cols-7 gap-1">
                {(() => {
                  const now = new Date();
                  const year = now.getFullYear();
                  const month = now.getMonth();
                  const firstDay = new Date(year, month, 1);
                  const _lastDay = new Date(year, month + 1, 0);
                  const startDate = new Date(firstDay);
                  startDate.setDate(startDate.getDate() - startDate.getDay()); // Start from Sunday
                  const days: Date[] = [];

                  // Generate 42 days (6 weeks)
                  for (let i = 0; i < 42; i++) {
                    const date = new Date(startDate);
                    date.setDate(date.getDate() + i);
                    days.push(date);
                  }

                  return days.map((date, idx) => {
                    const isCurrentMonth = date.getMonth() === month;
                    const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
                    const loginStatus = calendarData.get(dateKey);
                    const isToday = date.toDateString() === now.toDateString();

                    return (
                      <div
                        key={idx}
                        className={`relative flex h-8 items-center justify-center rounded text-[11px] ${isCurrentMonth ? 'text-slate-700' : 'text-slate-300'
                          } ${isToday ? 'bg-brand-50 font-semibold' : ''}`}
                      >
                        {date.getDate()}
                        {loginStatus && (
                          <div
                            className={`absolute bottom-0.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full ${loginStatus === 'on-time' ? 'bg-green-500' : 'bg-red-500'
                              }`}
                          />
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          </div>
        </div>

        {/* Time Log History */}
        <div className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-900">History</h3>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const newDate = new Date(selectedMonth);
                  newDate.setMonth(newDate.getMonth() - 1);
                  setSelectedMonth(newDate);
                }}
                className="rounded-lg p-1 hover:bg-slate-100 text-slate-500"
              >
                ←
              </button>
              <span className="text-sm font-medium text-slate-700 min-w-[100px] text-center">
                {selectedMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </span>
              <button
                onClick={() => {
                  const newDate = new Date(selectedMonth);
                  newDate.setMonth(newDate.getMonth() + 1);
                  setSelectedMonth(newDate);
                }}
                className="rounded-lg p-1 hover:bg-slate-100 text-slate-500"
                disabled={selectedMonth.getMonth() === new Date().getMonth() && selectedMonth.getFullYear() === new Date().getFullYear()}
              >
                →
              </button>
            </div>
          </div>

          {loading ? (
            <TableSkeleton rows={6} cols={3} />
          ) : (
            <div className="space-y-6">
              {sortedDates.length === 0 ? (
                <div className="rounded-2xl bg-white p-6 text-center text-slate-500 shadow-sm ring-1 ring-slate-100">
                  No time logs yet.
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
                  <table className="w-full border-collapse text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-4 py-2 text-left font-medium">Date</th>
                        <th className="px-4 py-2 text-left font-medium">Log In</th>
                        <th className="px-4 py-2 text-left font-medium">Log Out</th>
                        <th className="px-4 py-2 text-left font-medium">Hours</th>
                        <th className="px-4 py-2 text-left font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedDates.map((date) => {
                        const l = mergedLogs[date][0];
                        const hasRedTint = shouldHaveRedTint(l);
                        const isOpenShift = !l.clock_out;
                        return (
                          <tr
                            key={l.id}
                            className={`border-t border-slate-100 hover:bg-slate-50 ${hasRedTint ? 'bg-red-50 hover:bg-red-100' : ''
                              }`}
                          >
                            <td className={`px-4 py-3 font-medium ${hasRedTint ? 'text-red-900' : 'text-slate-900'}`}>
                              {formatDate(l.clock_in)}
                            </td>
                            <td className={`px-4 py-3 font-medium ${hasRedTint ? 'text-red-900' : 'text-slate-900'}`}>
                              {formatTime(l.clock_in)}
                            </td>
                            <td className={`px-4 py-3 ${hasRedTint ? 'text-red-700' : 'text-slate-600'}`}>
                              {l.clock_out ? formatTime(l.clock_out) : <span className="text-amber-600">Active</span>}
                            </td>
                            <td className={`px-4 py-3 ${hasRedTint ? 'text-red-700 font-semibold' : 'text-slate-600'}`}>
                              {typeof l.total_hours === 'number'
                                ? `${Math.floor(l.total_hours)}h ${Math.round((l.total_hours % 1) * 60)}m`
                                : l.clock_out ? '—' : <span className="text-amber-600">Running</span>}
                            </td>
                            <td className="px-4 py-3">
                              {isOpenShift && (
                                <button
                                  onClick={() => logOut(l.id)}
                                  className="rounded-lg bg-amber-100 px-3 py-1 text-xs font-medium text-amber-700 hover:bg-amber-200 transition-colors"
                                >
                                  Close Shift
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Log-in modal with 3 questions */}
      {open && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/30 p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100">
            <h3 className="text-base font-semibold text-slate-900">Before you start</h3>
            <div className="mt-3 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">
                  What will you do today?
                </label>
                <textarea
                  value={plan}
                  onChange={(e) => setPlan(e.target.value)}
                  rows={3}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Is your Asana updated?
                </label>
                <select
                  value={asana}
                  onChange={(e) => setAsana(e.target.value as any)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                >
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                  <option value="na">N/A</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Anything blocking your progress?
                </label>
                <textarea
                  value={blockers}
                  onChange={(e) => setBlockers(e.target.value)}
                  rows={2}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                />
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              📍 Location data collected for attendance verification
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setOpen(false)}
                disabled={gpsLoading}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={submitLogIn}
                disabled={gpsLoading}
                className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-70 flex items-center gap-2"
              >
                {gpsLoading ? (
                  <>
                    <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Getting location…
                  </>
                ) : (
                  'Start day'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <ClockOutModal
        isOpen={clockOutModalOpen}
        onClose={() => {
          setClockOutModalOpen(false);
          setClockOutLogId('');
        }}
        timeLogId={clockOutLogId}
        token={token}
        apiUrl={API_URL}
        onSuccess={handleClockOutSuccess}
      />

      {/* Leave Request Modal */}
      {showLeaveRequest && (
        <AdvancedLeaveRequest
          token={token}
          API_URL={API_URL}
          summary={leaveSummary}
          onSuccess={handleLeaveRequestSuccess}
          onClose={() => {
            setShowLeaveRequest(false);
            setLeaveSummary(null);
          }}
        />
      )}
    </div>
  );
}
