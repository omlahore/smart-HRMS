import { useState, useEffect, useMemo } from 'react';
import { X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthProvider';

type LeaveType = 'sick' | 'vacation' | 'personal' | 'maternity' | 'paternity' | 'emergency' | 'work_from_home' | 'birthday';
type LeaveDurationType = 'full_day' | 'half_day' | 'work_from_home';

type DaySelection = {
  date: string; // YYYY-MM-DD
  leaveType: LeaveType;
  durationType: LeaveDurationType;
  reason?: string;
  isUnpaid?: boolean; // Mark days that exceed monthly limit as unpaid
};

type LeaveSummary = {
  total_leaves_taken: number;
  paid_leaves_remaining: number;
  unpaid_leaves: number;
  paid_leaves_limit: number;
  year: number;
};

type Holiday = {
  date: string;
  name: string;
  isCompulsory?: boolean;
  isBirthday?: boolean;
};

interface AdvancedLeaveRequestProps {
  token: string;
  API_URL: string;
  summary: LeaveSummary | null;
  onSuccess: () => void;
  onClose: () => void;
}

const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  sick: 'Sick',
  vacation: 'Vacation',
  personal: 'Personal',
  maternity: 'Maternity',
  paternity: 'Paternity',
  emergency: 'Emergency',
  work_from_home: 'Work From Home',
  birthday: 'Birthday',
};

const LEAVE_TYPE_COLORS: Record<LeaveType, string> = {
  sick: 'bg-red-100 text-red-700 border-red-200',
  vacation: 'bg-blue-100 text-blue-700 border-blue-200',
  personal: 'bg-purple-100 text-purple-700 border-purple-200',
  maternity: 'bg-pink-100 text-pink-700 border-pink-200',
  paternity: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  emergency: 'bg-orange-100 text-orange-700 border-orange-200',
  work_from_home: 'bg-green-100 text-green-700 border-green-200',
  birthday: 'bg-cyan-100 text-cyan-700 border-cyan-200',
};

export default function AdvancedLeaveRequest({
  token,
  API_URL,
  summary,
  onSuccess,
  onClose,
}: AdvancedLeaveRequestProps) {
  const [selectedDays, setSelectedDays] = useState<Map<string, DaySelection>>(new Map());
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [showHolidays, setShowHolidays] = useState(true);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [globalReason, setGlobalReason] = useState('');
  const [useSingleReason, setUseSingleReason] = useState(true);
  const [existingLeaves, setExistingLeaves] = useState<any[]>([]);
  const [showMonthlyLimitWarning, setShowMonthlyLimitWarning] = useState(false);
  const [showSundayClubbingWarning, setShowSundayClubbingWarning] = useState(false);
  const [warningData, setWarningData] = useState<{ month?: string; extraDays?: number; clubbingDate?: string | null; pendingDate?: string } | null>(null);
  const [showConfirmationPopup, setShowConfirmationPopup] = useState(false);
  const [confirmationMessage, setConfirmationMessage] = useState('');
  const { profile } = useAuth();

  // Get first and last day of current month view
  const { calendarStart, calendarEnd } = useMemo(() => {
    const monthStart = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1);
    const monthEnd = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0);
    const start = new Date(monthStart);
    start.setDate(start.getDate() - start.getDay()); // Start from Sunday
    const end = new Date(monthEnd);
    end.setDate(end.getDate() + (6 - end.getDay())); // End on Saturday
    return { calendarStart: start, calendarEnd: end };
  }, [currentMonth]);

  // Generate calendar days
  const calendarDays = useMemo(() => {
    const days: Date[] = [];
    const current = new Date(calendarStart);
    while (current <= calendarEnd) {
      days.push(new Date(current));
      current.setDate(current.getDate() + 1);
    }
    return days;
  }, [calendarStart, calendarEnd]);

  // Load compulsory holidays, birthday leaves, and existing leaves
  // Reload when currentMonth changes to load holidays for the viewed year
  useEffect(() => {
    const loadData = async () => {
      try {
        const viewedYear = currentMonth.getFullYear();
        const [compulsoryRes, birthdayRes, leavesRes] = await Promise.all([
          fetch(`${API_URL}/leave/compulsory-holidays?year=${viewedYear}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_URL}/leave/birthday-leaves?year=${viewedYear}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_URL}/leave`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        const compulsoryHolidays = compulsoryRes.ok ? await compulsoryRes.json() : [];
        const birthdayLeaves = birthdayRes.ok ? await birthdayRes.json() : [];
        const allLeaves = leavesRes.ok ? await leavesRes.json() : [];

        // Filter to only pending and approved leaves for blocking dates
        const leaves = allLeaves.filter((leave: any) =>
          leave.status === 'pending' || leave.status === 'approved'
        );
        console.log('Existing leaves for blocking:', leaves.map((l: any) => ({
          start_date: l.start_date,
          end_date: l.end_date,
          status: l.status,
          leave_type: l.leave_type
        })));

        // Combine compulsory holidays and birthday leaves
        // Mark compulsory holidays with a special flag
        const allHolidays = [
          ...compulsoryHolidays.map((h: any) => ({ ...h, isCompulsory: true })),
          ...birthdayLeaves.map((h: any) => ({ ...h, isBirthday: true })),
        ];

        setHolidays(allHolidays);
        setExistingLeaves(leaves);
      } catch (error) {
        console.error('Error loading data:', error);
      }
    };

    if (token) {
      loadData();
    }
  }, [token, API_URL, currentMonth]);

  // Calculate projected balance
  const projectedBalance = useMemo(() => {
    if (!summary) return null;

    let totalDays = 0;
    // Only count paid leave types (vacation), not birthday, work_from_home, etc.
    selectedDays.forEach((day) => {
      if (day.leaveType === 'vacation') {
        totalDays += day.durationType === 'half_day' ? 0.5 : 1;
      }
    });

    const projectedRemaining = summary.paid_leaves_remaining - totalDays;
    const projectedUnpaid = Math.max(0, -projectedRemaining);

    return {
      totalDays,
      projectedRemaining: Math.max(0, projectedRemaining),
      projectedUnpaid,
      exceedsBalance: projectedRemaining < 0,
    };
  }, [selectedDays, summary]);

  function formatDate(date: Date): string {
    // Use local timezone to avoid off-by-one day issues
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function isToday(date: Date): boolean {
    const today = new Date();
    return formatDate(date) === formatDate(today);
  }

  function isPast(date: Date): boolean {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return date < today;
  }

  function isHoliday(date: Date): boolean {
    const dateStr = formatDate(date);
    return holidays.some((h) => h.date === dateStr);
  }

  function getHolidayName(date: Date): string | null {
    const dateStr = formatDate(date);
    const holiday = holidays.find((h) => h.date === dateStr);
    return holiday ? holiday.name : null;
  }

  function isSelected(date: Date): boolean {
    return selectedDays.has(formatDate(date));
  }

  function isCompulsoryHoliday(date: Date): boolean {
    const dateStr = formatDate(date);
    const holiday = holidays.find((h) => h.date === dateStr);
    return holiday?.isCompulsory === true;
  }

  function isBirthday(date: Date): boolean {
    const dateStr = formatDate(date);
    const holiday = holidays.find((h) => h.date === dateStr);
    return holiday?.isBirthday === true;
  }

  function isSunday(date: Date): boolean {
    return date.getDay() === 0;
  }

  // Check if a date already has a pending or approved leave request
  function hasExistingLeaveRequest(date: Date): boolean {
    const dateStr = formatDate(date);
    return existingLeaves.some((leave: any) => {
      if (leave.status !== 'pending' && leave.status !== 'approved') return false;
      const startDate = leave.start_date;
      const endDate = leave.end_date || leave.start_date;
      // Check if dateStr falls between start_date and end_date (inclusive)
      return dateStr >= startDate && dateStr <= endDate;
    });
  }

  // Get the status of existing leave for a date
  function getExistingLeaveStatus(date: Date): 'pending' | 'approved' | null {
    const dateStr = formatDate(date);
    const leave = existingLeaves.find((leave: any) => {
      if (leave.status !== 'pending' && leave.status !== 'approved') return false;
      const startDate = leave.start_date;
      const endDate = leave.end_date || leave.start_date;
      return dateStr >= startDate && dateStr <= endDate;
    });
    return leave ? leave.status : null;
  }

  function checkSundayClubbing(date: Date): { isClubbed: boolean; clubbingDate: string | null } {
    const dateStr = formatDate(date);
    const dayBefore = new Date(date);
    dayBefore.setDate(dayBefore.getDate() - 1);
    const dayAfter = new Date(date);
    dayAfter.setDate(dayAfter.getDate() + 1);

    if (isSunday(dayBefore)) {
      return { isClubbed: true, clubbingDate: formatDate(dayBefore) };
    }
    if (isSunday(dayAfter)) {
      return { isClubbed: true, clubbingDate: formatDate(dayAfter) };
    }
    return { isClubbed: false, clubbingDate: null };
  }

  function getPaidLeavesForMonth(month: number, year: number): number {
    return existingLeaves
      .filter((leave: any) => {
        // Check for paid leave types (paid_leave or vacation which maps to paid_leave)
        if (leave.leave_type !== 'paid_leave' && leave.leave_type !== 'vacation') return false;
        if (leave.status !== 'approved' && leave.status !== 'pending') return false;
        const leaveDate = new Date(leave.start_date);
        return leaveDate.getMonth() === month && leaveDate.getFullYear() === year;
      })
      .reduce((sum: number, leave: any) => sum + (parseFloat(leave.total_days) || 0), 0);
  }

  function toggleDay(date: Date) {
    if (isPast(date) && !isToday(date)) return; // Can't select past dates
    if (isCompulsoryHoliday(date)) return; // Can't select compulsory holidays
    if (isSunday(date)) return; // Can't select Sundays
    if (hasExistingLeaveRequest(date)) return; // Can't select dates with existing leave requests

    const dateStr = formatDate(date);
    const newSelected = new Map(selectedDays);

    if (newSelected.has(dateStr)) {
      newSelected.delete(dateStr);
      setSelectedDays(newSelected);
      return;
    }

    // Check if this is a birthday - if so, set leave type to birthday (doesn't count against paid leave)
    const isBirthdayDate = isBirthday(date);
    const leaveTypeToSet: LeaveType = isBirthdayDate ? 'birthday' : 'vacation';

    // Check monthly limit for paid leaves (only for vacation type, not birthday)
    if (!isBirthdayDate) {
      const month = date.getMonth();
      const year = date.getFullYear();
      const existingPaidThisMonth = getPaidLeavesForMonth(month, year);
      const selectedPaidThisMonth = Array.from(newSelected.values())
        .filter((day) => {
          if (day.leaveType !== 'vacation') return false;
          const dayDate = new Date(day.date);
          return dayDate.getMonth() === month && dayDate.getFullYear() === year;
        })
        .reduce((sum, day) => sum + (day.durationType === 'half_day' ? 0.5 : 1), 0);

      const totalPaidThisMonth = existingPaidThisMonth + selectedPaidThisMonth + 1; // +1 for the day being added

      if (totalPaidThisMonth > 2) {
        const extraDays = totalPaidThisMonth - 2;
        const monthNames = [
          'January', 'February', 'March', 'April', 'May', 'June',
          'July', 'August', 'September', 'October', 'November', 'December'
        ];
        const monthName = monthNames[date.getMonth()];
        setWarningData({ month: monthName, extraDays, pendingDate: dateStr });
        setShowMonthlyLimitWarning(true);
        return; // Don't add the day yet, wait for user confirmation
      }

      // Check Sunday clubbing for paid leaves (not for birthday)
      const { isClubbed, clubbingDate } = checkSundayClubbing(date);
      if (isClubbed && clubbingDate) {
        setWarningData({ clubbingDate });
        setShowSundayClubbingWarning(true);
        // Still allow selection, just show warning
      }
    }

    newSelected.set(dateStr, {
      date: dateStr,
      leaveType: leaveTypeToSet,
      durationType: 'full_day',
    });

    setSelectedDays(newSelected);
  }

  function confirmMonthlyLimitOverride() {
    if (warningData?.pendingDate && warningData?.extraDays) {
      const newSelected = new Map(selectedDays);
      const date = warningData.pendingDate;
      const dateObj = new Date(date);
      const month = dateObj.getMonth();
      const year = dateObj.getFullYear();

      // Calculate existing paid leaves this month
      const existingPaidThisMonth = getPaidLeavesForMonth(month, year);

      // Calculate selected paid leaves this month (excluding unpaid ones)
      const selectedPaidThisMonth = Array.from(newSelected.values())
        .filter((day) => {
          if (day.leaveType !== 'vacation' || day.isUnpaid) return false;
          const dayDate = new Date(day.date);
          return dayDate.getMonth() === month && dayDate.getFullYear() === year;
        })
        .reduce((sum, day) => sum + (day.durationType === 'half_day' ? 0.5 : 1), 0);

      // Add the new day and mark it as unpaid since it exceeds the monthly limit
      newSelected.set(warningData.pendingDate, {
        date: warningData.pendingDate,
        leaveType: 'vacation',
        durationType: 'full_day',
        isUnpaid: true, // Mark as unpaid since it exceeds monthly limit
      });

      // Recalculate which days exceed the limit and mark them as unpaid
      // The monthly limit is 2 paid leaves, so anything beyond that should be unpaid
      const allDaysThisMonth = Array.from(newSelected.values())
        .filter((day) => {
          if (day.leaveType !== 'vacation') return false;
          const dayDate = new Date(day.date);
          return dayDate.getMonth() === month && dayDate.getFullYear() === year;
        });

      // Sort days by date to process them in order
      allDaysThisMonth.sort((a, b) => a.date.localeCompare(b.date));

      let paidCount = existingPaidThisMonth;
      allDaysThisMonth.forEach((day) => {
        const dayValue = day.durationType === 'half_day' ? 0.5 : 1;
        const wouldExceed = paidCount + dayValue > 2;

        if (wouldExceed) {
          // Mark this day as unpaid
          newSelected.set(day.date, { ...day, isUnpaid: true });
        } else {
          // This day can be paid
          paidCount += dayValue;
          // Ensure it's not marked as unpaid if it doesn't exceed
          if (day.isUnpaid) {
            newSelected.set(day.date, { ...day, isUnpaid: false });
          }
        }
      });

      setSelectedDays(newSelected);
    }
    setShowMonthlyLimitWarning(false);
    setWarningData(null);
  }

  function confirmSundayClubbing() {
    setShowSundayClubbingWarning(false);
    setWarningData(null);
  }

  function updateDaySelection(dateStr: string, updates: Partial<DaySelection>) {
    const newSelected = new Map(selectedDays);
    const existing = newSelected.get(dateStr);
    if (existing) {
      newSelected.set(dateStr, { ...existing, ...updates });
      setSelectedDays(newSelected);
    }
  }

  function validate(): string[] {
    const validationErrors: string[] = [];

    if (selectedDays.size === 0) {
      validationErrors.push('Please select at least one day');
      return validationErrors;
    }

    // Check reason requirement based on selected option
    if (useSingleReason) {
      // Check if global reason is provided (mandatory except for maternity/paternity)
      const hasNonMaternityPaternity = Array.from(selectedDays.values()).some(
        (day) => !['maternity', 'paternity'].includes(day.leaveType)
      );
      if (hasNonMaternityPaternity && !globalReason.trim()) {
        validationErrors.push('Please provide a reason for leave');
      }
    } else {
      // Check if each day has its own reason (mandatory except for maternity/paternity)
      selectedDays.forEach((day, dateStr) => {
        const needsReason = !['maternity', 'paternity'].includes(day.leaveType);
        if (needsReason && !day.reason?.trim()) {
          validationErrors.push(`Reason required for ${LEAVE_TYPE_LABELS[day.leaveType]} leave on ${dateStr}`);
        }
      });
    }

    // Check balance
    if (projectedBalance && projectedBalance.exceedsBalance) {
      validationErrors.push(
        `Request exceeds available balance by ${projectedBalance.projectedUnpaid.toFixed(1)} days. This will be marked as unpaid leave.`
      );
    }

    return validationErrors;
  }

  async function handleSubmit() {
    const validationErrors = validate();
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    setErrors([]);

    try {
      // Group days by leave type, duration type, and unpaid status
      // Unpaid days (exceeding monthly limit) should be grouped separately
      const groupedRequests = new Map<string, { leaveType: LeaveType; durationType: LeaveDurationType; dates: string[]; reason: string; isUnpaid: boolean }>();

      if (useSingleReason) {
        // Single reason mode: group by type/duration/unpaid status, all use global reason
        selectedDays.forEach((day) => {
          const isUnpaid = day.isUnpaid || false;
          const key = `${day.leaveType}_${day.durationType}_${isUnpaid}`;
          if (!groupedRequests.has(key)) {
            let reason = globalReason || '';
            // Add note for unpaid days due to monthly limit exceedance
            if (isUnpaid) {
              reason = reason ? `${reason} [Unpaid - Monthly limit exceeded]` : '[Unpaid - Monthly limit exceeded]';
            }
            groupedRequests.set(key, {
              leaveType: day.leaveType,
              durationType: day.durationType,
              dates: [],
              reason: reason,
              isUnpaid: isUnpaid,
            });
          }
          groupedRequests.get(key)!.dates.push(day.date);
        });
      } else {
        // Separate reasons mode: group by type/duration/reason/unpaid status
        selectedDays.forEach((day) => {
          let reason = day.reason || '';
          const isUnpaid = day.isUnpaid || false;
          // Add note for unpaid days due to monthly limit exceedance
          if (isUnpaid) {
            reason = reason ? `${reason} [Unpaid - Monthly limit exceeded]` : '[Unpaid - Monthly limit exceeded]';
          }
          const key = `${day.leaveType}_${day.durationType}_${reason}_${isUnpaid}`;

          if (!groupedRequests.has(key)) {
            groupedRequests.set(key, {
              leaveType: day.leaveType,
              durationType: day.durationType,
              dates: [],
              reason: reason,
              isUnpaid: isUnpaid,
            });
          }
          groupedRequests.get(key)!.dates.push(day.date);
        });
      }

      // Create requests for each group
      const requests = Array.from(groupedRequests.values()).map((group) => {
        const sortedDates = group.dates.sort();
        const startDate = sortedDates[0];
        const totalDays = group.durationType === 'half_day' ? sortedDates.length * 0.5 : sortedDates.length;

        // Map frontend leave types to database-compatible leave types
        // Database constraint allows: 'sick', 'vacation', 'personal', 'maternity', 'paternity', 'emergency'
        // Backend will map these to new types internally
        let backendLeaveType: string = group.leaveType;
        if (group.leaveType === 'work_from_home') {
          backendLeaveType = 'vacation'; // WFH uses vacation (backend handles duration_type)
        } else if (group.leaveType === 'birthday') {
          backendLeaveType = 'vacation'; // Birthday maps to vacation for database constraint
        } else if (group.leaveType === 'vacation') {
          backendLeaveType = 'vacation'; // Vacation (backend maps to paid_leave)
        } else if (group.leaveType === 'personal') {
          backendLeaveType = 'personal'; // Personal leave
        } else if (group.leaveType === 'sick') {
          backendLeaveType = 'sick'; // Sick leave
        } else if (group.leaveType === 'maternity') {
          backendLeaveType = 'maternity'; // Maternity leave
        } else if (group.leaveType === 'paternity') {
          backendLeaveType = 'paternity'; // Paternity leave
        } else if (group.leaveType === 'emergency') {
          backendLeaveType = 'emergency'; // Emergency leave
        } else {
          // Fallback to vacation for any other types
          backendLeaveType = 'vacation';
        }

        // If this group contains unpaid days (monthly limit exceeded), mark them appropriately in reason
        const reason = group.isUnpaid
          ? (group.reason || '[Unpaid - Monthly limit exceeded]')
          : (group.reason || null);

        return {
          leave_type: backendLeaveType,
          start_date: startDate,
          number_of_days: totalDays,
          leave_duration_type: group.leaveType === 'work_from_home' ? 'work_from_home' : group.durationType,
          reason: reason,
        };
      });

      // Submit all requests
      const results = await Promise.all(
        requests.map(async (req) => {
          const res = await fetch(`${API_URL}/leave`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(req),
          });

          let errorMessage = '';
          if (!res.ok) {
            try {
              const errorData = await res.json();
              errorMessage = errorData.error || `HTTP ${res.status}: ${res.statusText}`;
            } catch {
              errorMessage = `HTTP ${res.status}: ${res.statusText}`;
            }
          }

          return { ok: res.ok, error: errorMessage, request: req };
        })
      );

      const failed = results.filter((r) => !r.ok);
      if (failed.length > 0) {
        const errorMessages = failed.map((f) =>
          f.error || 'Unknown error'
        ).join('; ');
        throw new Error(`Failed to submit ${failed.length} request(s): ${errorMessages}`);
      }

      // Determine confirmation message based on user role and manager assignment
      let message = 'Request sent to HR'; // Default
      const userRole = profile?.role || 'employee';

      if (userRole === 'hr') {
        message = 'Request sent to Admin';
      } else if (userRole === 'manager') {
        message = 'Request sent to HR';
      } else if (userRole === 'employee') {
        // Check if employee has a manager assigned
        if (profile?.reporting_manager_id) {
          message = 'Request sent to Manager';
        } else {
          message = 'Request sent to HR';
        }
      }

      // Show confirmation popup
      setConfirmationMessage(message);
      setShowConfirmationPopup(true);

      // Close modal and refresh after a delay
      setTimeout(() => {
        setShowConfirmationPopup(false);
        onSuccess();
        onClose();
      }, 2000);
    } catch (e: any) {
      setErrors([e?.message || 'Failed to submit leave request']);
    } finally {
      setSubmitting(false);
    }
  }

  function navigateMonth(direction: number) {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + direction, 1));
  }

  const selectedDaysList = Array.from(selectedDays.values()).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/30 backdrop-blur-sm p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
      <div className="w-full max-w-6xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-xl ring-1 ring-slate-200">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white p-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Request Leave</h2>
            <p className="mt-1 text-sm text-slate-600">Select dates and assign leave types</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          {/* Leave Balance Display */}
          {summary && (
            <div className="mb-6 rounded-xl bg-gradient-to-br from-brand-50 to-brand-100 p-4 ring-1 ring-brand-200">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-brand-900">
                  Leave Balance ({summary.year})
                </h3>
                {projectedBalance && (
                  <div className="text-xs text-brand-700">
                    Selected: {projectedBalance.totalDays} day(s)
                  </div>
                )}
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg bg-white/80 p-3 ring-1 ring-brand-200">
                  <div className="text-xs font-medium text-brand-700">Paid Remaining</div>
                  <div className={`mt-1 text-xl font-bold ${projectedBalance?.exceedsBalance ? 'text-red-700' : 'text-brand-900'
                    }`}>
                    {projectedBalance ? projectedBalance.projectedRemaining.toFixed(1) : summary.paid_leaves_remaining.toFixed(1)}
                  </div>
                  <div className="mt-1 text-xs text-brand-600">Out of {summary.paid_leaves_limit}</div>
                </div>
                <div className="rounded-lg bg-white/80 p-3 ring-1 ring-brand-200">
                  <div className="text-xs font-medium text-brand-700">Total Taken</div>
                  <div className="mt-1 text-xl font-bold text-brand-900">
                    {summary.total_leaves_taken.toFixed(1)}
                  </div>
                </div>
                <div className="rounded-lg bg-white/80 p-3 ring-1 ring-brand-200">
                  <div className="text-xs font-medium text-brand-700">Unpaid</div>
                  <div className={`mt-1 text-xl font-bold ${(projectedBalance?.projectedUnpaid || summary.unpaid_leaves) > 0 ? 'text-red-700' : 'text-brand-700'
                    }`}>
                    {projectedBalance ? projectedBalance.projectedUnpaid.toFixed(1) : summary.unpaid_leaves.toFixed(1)}
                  </div>
                </div>
              </div>
              {projectedBalance?.exceedsBalance && (
                <div className="mt-3 flex items-start gap-2 rounded-lg bg-yellow-50 p-3 ring-1 ring-yellow-200">
                  <AlertCircle className="h-5 w-5 shrink-0 text-yellow-600" />
                  <div className="text-sm text-yellow-800">
                    <strong>Warning:</strong> This request exceeds your available paid leave balance.
                    {projectedBalance.projectedUnpaid.toFixed(1)} day(s) will be marked as unpaid leave.
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Calendar */}
          <div className="mb-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => navigateMonth(-1)}
                  className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                >
                  ←
                </button>
                <h3 className="text-lg font-semibold text-slate-900">
                  {(() => {
                    const monthNames = [
                      'January', 'February', 'March', 'April', 'May', 'June',
                      'July', 'August', 'September', 'October', 'November', 'December'
                    ];
                    const month = monthNames[currentMonth.getMonth()];
                    const year = currentMonth.getFullYear();
                    return `${month} ${year}`;
                  })()}
                </h3>
                <button
                  onClick={() => navigateMonth(1)}
                  className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                >
                  →
                </button>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={showHolidays}
                  onChange={(e) => setShowHolidays(e.target.checked)}
                  className="rounded border-slate-300 text-brand-600"
                />
                Show Holidays
              </label>
            </div>

            {/* Calendar Grid */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              {/* Day headers */}
              <div className="mb-2 grid grid-cols-7 gap-1">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                  <div key={day} className="p-2 text-center text-xs font-semibold text-slate-600">
                    {day}
                  </div>
                ))}
              </div>

              {/* Calendar days */}
              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((date, idx) => {
                  const dateStr = formatDate(date);
                  const isCurrentMonth = date.getMonth() === currentMonth.getMonth();
                  const isPastDate = isPast(date) && !isToday(date);
                  const isHolidayDate = isHoliday(date);
                  const isCompulsoryDate = isCompulsoryHoliday(date);
                  const isSundayDate = isSunday(date);
                  const isSelectedDate = isSelected(date);
                  const selection = selectedDays.get(dateStr);
                  const holidayName = getHolidayName(date);
                  const holiday = holidays.find((h) => h.date === dateStr);
                  const isBirthdayDate = holiday?.isBirthday === true;
                  const hasExistingRequest = hasExistingLeaveRequest(date);
                  const existingLeaveStatus = getExistingLeaveStatus(date);

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => toggleDay(date)}
                      disabled={isPastDate || isCompulsoryDate || isSundayDate || hasExistingRequest}
                      className={`
                        relative flex h-16 flex-col items-center justify-center rounded-lg border-2 p-1 text-xs transition-all
                        ${!isCurrentMonth ? 'opacity-30' : ''}
                        ${isPastDate || isCompulsoryDate || isSundayDate || hasExistingRequest ? 'cursor-not-allowed bg-slate-100' : 'cursor-pointer hover:bg-white'}
                        ${isSelectedDate && selection
                          ? `${LEAVE_TYPE_COLORS[selection.leaveType]} border-2`
                          : 'border-transparent bg-white'
                        }
                        ${isToday(date) ? 'ring-2 ring-brand-500' : ''}
                        ${isHolidayDate && showHolidays && !isCompulsoryDate && !isBirthdayDate ? 'bg-amber-50' : ''}
                        ${isCompulsoryDate ? 'bg-red-50 border-red-200' : ''}
                        ${isSundayDate ? 'bg-slate-100 border-slate-200' : ''}
                        ${isBirthdayDate && showHolidays ? 'bg-cyan-50 border-cyan-200' : ''}
                        ${hasExistingRequest ? 'bg-yellow-50 border-yellow-300' : ''}
                      `}
                      title={
                        isCompulsoryDate
                          ? `${holidayName} - Compulsory Holiday (Cannot select)`
                          : isSundayDate
                            ? 'Sunday (Cannot select)'
                            : hasExistingRequest
                              ? `Leave already ${existingLeaveStatus === 'pending' ? 'requested' : 'approved'} for this date`
                              : isBirthdayDate
                                ? `${holidayName || 'Birthday'} - Birthday Leave (Does not count against paid leave)`
                                : holidayName || ''
                      }
                    >
                      <span className={`font-medium ${isSelectedDate ? 'text-current' : isCompulsoryDate ? 'text-red-700' : 'text-slate-700'}`}>
                        {date.getDate()}
                      </span>
                      {isHolidayDate && showHolidays && (
                        <span className={`mt-0.5 text-[10px] ${isCompulsoryDate ? 'text-red-600 font-semibold' : isBirthdayDate ? 'text-cyan-600 font-semibold' : 'text-amber-600'}`}>
                          {holidayName || (isBirthdayDate ? 'Birthday' : '')}
                        </span>
                      )}
                      {isBirthdayDate && !isHolidayDate && showHolidays && (
                        <span className="mt-0.5 text-[10px] text-cyan-600 font-semibold">
                          Birthday
                        </span>
                      )}
                      {selection && (
                        <span className="mt-0.5 text-[10px] font-medium">
                          {LEAVE_TYPE_LABELS[selection.leaveType].substring(0, 3)}
                        </span>
                      )}
                      {hasExistingRequest && !selection && (
                        <span className="mt-0.5 text-[9px] font-semibold text-yellow-700">
                          {existingLeaveStatus === 'pending' ? 'Requested' : 'Approved'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Reason Option Toggle */}
          <div className="mb-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <label className="mb-3 block text-sm font-semibold text-slate-900">
              Reason Option
            </label>
            <div className="mb-4 flex gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="reasonOption"
                  checked={useSingleReason}
                  onChange={() => setUseSingleReason(true)}
                  className="text-brand-600"
                />
                <span className="text-sm text-slate-700">One reason for all leaves</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="reasonOption"
                  checked={!useSingleReason}
                  onChange={() => setUseSingleReason(false)}
                  className="text-brand-600"
                />
                <span className="text-sm text-slate-700">Separate reason for each leave</span>
              </label>
            </div>

            {/* Global Reason - shown when useSingleReason is true */}
            {useSingleReason && (
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Reason for Leave
                </label>
                <textarea
                  value={globalReason}
                  onChange={(e) => setGlobalReason(e.target.value)}
                  rows={3}
                  className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-700 placeholder:text-slate-400 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100 transition-colors"
                  placeholder="Enter reason for leave..."
                />
              </div>
            )}

            {/* Info message when separate reasons is selected */}
            {!useSingleReason && (
              <div className="rounded-lg bg-blue-50 p-3 ring-1 ring-blue-200">
                <p className="text-sm text-blue-800">
                  You can enter a separate reason for each selected day in the list below.
                </p>
              </div>
            )}
          </div>

          {/* Selected Days Configuration */}
          {selectedDaysList.length > 0 && (
            <div className="mb-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">
                Selected Days ({selectedDaysList.length})
              </h3>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {selectedDaysList.map((day) => (
                  <div
                    key={day.date}
                    className="flex items-center gap-3 rounded-lg bg-white p-3 ring-1 ring-slate-200"
                  >
                    <div className="w-24 shrink-0 text-sm font-medium text-slate-700">
                      {(() => {
                        const d = new Date(day.date);
                        const dayNum = d.getDate();
                        const monthNames = [
                          'January', 'February', 'March', 'April', 'May', 'June',
                          'July', 'August', 'September', 'October', 'November', 'December'
                        ];
                        const month = monthNames[d.getMonth()];
                        const year = d.getFullYear();
                        return `${dayNum} ${month} ${year}`;
                      })()}
                    </div>
                    <select
                      value={day.leaveType}
                      onChange={(e) =>
                        updateDaySelection(day.date, { leaveType: e.target.value as LeaveType })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-400"
                    >
                      {Object.entries(LEAVE_TYPE_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={day.durationType}
                      onChange={(e) =>
                        updateDaySelection(day.date, {
                          durationType: e.target.value as LeaveDurationType,
                        })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-400"
                    >
                      <option value="full_day">Full Day</option>
                      <option value="half_day">Half Day</option>
                      {day.leaveType === 'work_from_home' && (
                        <option value="work_from_home">WFH</option>
                      )}
                    </select>
                    {!useSingleReason && (
                      <input
                        type="text"
                        value={day.reason || ''}
                        onChange={(e) => updateDaySelection(day.date, { reason: e.target.value })}
                        placeholder="Reason"
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-400"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const newSelected = new Map(selectedDays);
                        newSelected.delete(day.date);
                        setSelectedDays(newSelected);
                      }}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Errors */}
          {errors.length > 0 && (
            <div className="mb-6 rounded-lg bg-red-50 p-4 ring-1 ring-red-200">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-5 w-5 shrink-0 text-red-600" />
                <div className="flex-1">
                  <div className="font-semibold text-red-900">Please fix the following errors:</div>
                  <ul className="mt-2 list-disc list-inside space-y-1 text-sm text-red-800">
                    {errors.map((error, idx) => (
                      <li key={idx}>{error}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || selectedDays.size === 0}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </div>
      </div>

      {/* Monthly Limit Warning Modal */}
      {showMonthlyLimitWarning && warningData && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
            <div className="mb-4 flex items-start gap-3">
              <div className="rounded-full bg-yellow-100 p-2">
                <AlertCircle className="h-6 w-6 text-yellow-600" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-slate-900">Monthly Limit Exceeded</h3>
                <p className="mt-2 text-sm text-slate-600">
                  You have already selected {2 - (warningData.extraDays || 0)} paid leave(s) in {warningData.month}.
                  Selecting this day will exceed the monthly limit of 2 paid leaves.
                </p>
                <p className="mt-2 text-sm font-medium text-red-700">
                  {warningData.extraDays?.toFixed(1)} day(s) will be treated as <strong>unpaid leave</strong>.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowMonthlyLimitWarning(false);
                  setWarningData(null);
                }}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmMonthlyLimitOverride}
                className="flex-1 rounded-lg bg-yellow-600 px-4 py-2 text-sm font-semibold text-white hover:bg-yellow-700"
              >
                Continue (Unpaid)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sunday Clubbing Warning Modal */}
      {showSundayClubbingWarning && warningData && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
            <div className="mb-4 flex items-start gap-3">
              <div className="rounded-full bg-orange-100 p-2">
                <AlertCircle className="h-6 w-6 text-orange-600" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-slate-900">Warning: Clubbing with Sunday</h3>
                <p className="mt-2 text-sm text-slate-600">
                  The selected paid leave date is adjacent to a Sunday ({warningData.clubbingDate}).
                </p>
                <p className="mt-2 text-sm font-medium text-orange-700">
                  Please note that this leave is clubbing with Sunday.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={confirmSundayClubbing}
                className="flex-1 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
              >
                I Understand
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Popup */}
      {showConfirmationPopup && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
            <div className="mb-4 flex items-center justify-center">
              <div className="rounded-full bg-green-100 p-3">
                <CheckCircle2 className="h-8 w-8 text-green-600" />
              </div>
            </div>
            <div className="text-center">
              <h3 className="text-xl font-semibold text-slate-900 mb-2">
                {confirmationMessage}
              </h3>
              <p className="text-sm text-slate-600">
                Your leave request has been submitted successfully.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

