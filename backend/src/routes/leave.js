const router = require('express').Router();
const auth = require('../middleware/auth');
const { createNotification } = require('./notifications');

// ---- Leave policy configuration & helpers ----

// Core leave types used in the new policy
const LEAVE_TYPES = {
  PAID: 'paid_leave',        // Paid Leave (PL)
  WFH: 'wfh',                // Work From Home
  PERSONAL: 'personal',      // Personal Leave
  BIRTHDAY: 'birthday',      // Birthday Leave
};

// Duration types
const DURATION_TYPES = {
  FULL_DAY: 'full_day',
  HALF_DAY: 'half_day',
  WFH: 'work_from_home',
};

// Policy constants
const POLICY = {
  PUBLIC_HOLIDAYS_PER_YEAR: 10,
  COMPULSORY_HOLIDAYS: [
    { month: 1, day: 26, name: 'Republic Day' },
    { month: 5, day: 1, name: 'Labor Day' },
    { month: 8, day: 15, name: 'Independence Day' },
    { month: 10, day: 2, name: 'Gandhi Jayanti' },
  ],
  PAID_LEAVES_PER_YEAR: 24,
  PAID_LEAVES_MAX_CARRY_FORWARD: 5,
  MAX_PAID_LEAVE_PER_MONTH: 2,
  WFH_PER_MONTH: 2,
  PERSONAL_PER_YEAR: 2,
  BIRTHDAY_PER_YEAR: 1,
};

/** Get ISO date string (YYYY-MM-DD) for a given Date */
function toISODate(d) {
  return d.toISOString().split('T')[0];
}

/** Get all compulsory holiday dates for a given year as ISO strings */
function getCompulsoryHolidaysForYear(year) {
  return POLICY.COMPULSORY_HOLIDAYS.map(h => {
    const d = new Date(Date.UTC(year, h.month - 1, h.day, 0, 0, 0, 0));
    return { date: toISODate(d), name: h.name };
  });
}

/** Check if a given ISO date (YYYY-MM-DD) is Sunday */
function isSunday(isoDate) {
  const d = new Date(isoDate + 'T00:00:00.000Z');
  return d.getUTCDay() === 0;
}

/** Generate all dates between start and end (inclusive) as ISO strings */
function enumerateDates(startISO, endISO) {
  const dates = [];
  let d = new Date(startISO + 'T00:00:00.000Z');
  const end = new Date(endISO + 'T00:00:00.000Z');
  while (d <= end) {
    dates.push(toISODate(d));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return dates;
}

/**
 * Check if a leave period is "clubbed" with a Sunday or compulsory public holiday.
 * Returns an object with { isClubbed, clubbingReasons[] }.
 */
function evaluateClubbing(start_date, end_date) {
  const reasons = [];
  if (!start_date || !end_date) return { isClubbed: false, clubbingReasons: reasons };

  const start = new Date(start_date + 'T00:00:00.000Z');
  const end = new Date(end_date + 'T00:00:00.000Z');
  const year = start.getUTCFullYear();
  const holidays = getCompulsoryHolidaysForYear(year);
  const holidayDates = new Set(holidays.map(h => h.date));

  const leaveDates = enumerateDates(start_date, end_date);

  let touchesSundayOrHoliday = false;

  // Any leave day itself is Sunday/holiday
  for (const d of leaveDates) {
    if (isSunday(d)) {
      touchesSundayOrHoliday = true;
      reasons.push(`Leave includes Sunday (${d}).`);
      break;
    }
    if (holidayDates.has(d)) {
      const h = holidays.find(h => h.date === d);
      touchesSundayOrHoliday = true;
      reasons.push(`Leave includes public holiday (${h?.name || 'Public Holiday'} on ${d}).`);
      break;
    }
  }

  // Or immediately before/after
  if (!touchesSundayOrHoliday) {
    const before = new Date(start);
    before.setUTCDate(before.getUTCDate() - 1);
    const after = new Date(end);
    after.setUTCDate(after.getUTCDate() + 1);
    const beforeISO = toISODate(before);
    const afterISO = toISODate(after);

    if (isSunday(beforeISO) || holidayDates.has(beforeISO)) {
      touchesSundayOrHoliday = true;
      reasons.push('Leave is clubbed with a Sunday or public holiday on the previous day.');
    } else if (isSunday(afterISO) || holidayDates.has(afterISO)) {
      touchesSundayOrHoliday = true;
      reasons.push('Leave is clubbed with a Sunday or public holiday on the next day.');
    }
  }

  return { isClubbed: touchesSundayOrHoliday, clubbingReasons: reasons };
}

/**
 * GET /api/leave/compulsory-holidays
 * - Returns compulsory holidays for a given year (default: current year)
 * Query: ?year=YYYY (optional)
 */
router.get('/compulsory-holidays', auth, async (req, res) => {
  try {
    const year = parseInt(req.query.year) || new Date().getFullYear();
    const holidays = getCompulsoryHolidaysForYear(year);
    res.json(holidays);
  } catch (e) {
    console.error('GET /api/leave/compulsory-holidays error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * GET /api/leave/birthday-leaves
 * - Returns birthday leave dates for current user for a given year
 * Query: ?year=YYYY (optional)
 * - Also auto-creates birthday paid leave if it doesn't exist for the current year
 */
router.get('/birthday-leaves', auth, async (req, res) => {
  try {
    const uid = req.auth.profile.id;
    const year = parseInt(req.query.year) || new Date().getFullYear();

    const profileResult = await req.db.query('SELECT date_of_birth FROM profiles WHERE id = $1', [uid]);
    const profile = profileResult.rows[0];
    if (!profile || !profile.date_of_birth) return res.json([]);

    const dob = new Date(profile.date_of_birth);
    const birthdayMonth = dob.getMonth() + 1; // 1-12
    const birthdayDay = dob.getDate();

    // Get birthday date for the requested year
    const birthdayDate = new Date(Date.UTC(year, birthdayMonth - 1, birthdayDay, 0, 0, 0, 0));
    const birthdayISO = toISODate(birthdayDate);

    const existingBirthdayResult = await req.db.query(
      `SELECT id FROM leave_requests WHERE user_id = $1 AND start_date = $2 AND leave_type = 'vacation' AND reason LIKE '%Birthday%' AND status IN ('pending', 'approved')`,
      [uid, birthdayISO]
    );
    const existingBirthdayLeave = existingBirthdayResult.rows[0];

    if (!existingBirthdayLeave && year === new Date().getFullYear()) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const birthdayThisYear = new Date(year, birthdayMonth - 1, birthdayDay);
      birthdayThisYear.setHours(0, 0, 0, 0);

      // Only auto-create if birthday hasn't passed yet this year, or if it's today
      if (birthdayThisYear >= today) {
        try {
          await req.db.query(
            `INSERT INTO leave_requests (user_id, leave_type, start_date, end_date, total_days, leave_duration_type, reason, status)
             VALUES ($1, 'vacation', $2, $2, 1, $3, 'Birthday Leave', 'approved')`,
            [uid, birthdayISO, DURATION_TYPES.FULL_DAY]
          );
          const balanceResult = await req.db.query('SELECT id, pl_used FROM leave_balances WHERE user_id = $1 AND year = $2', [uid, year]);
          const existingBalance = balanceResult.rows[0];
          if (existingBalance) {
            await req.db.query('UPDATE leave_balances SET pl_used = COALESCE(pl_used, 0) + 1 WHERE id = $1', [existingBalance.id]);
          } else {
            await req.db.query(
              `INSERT INTO leave_balances (user_id, year, pl_entitled, pl_carried_forward, pl_used, wfh_used, personal_used, birthday_used)
               VALUES ($1, $2, $3, 0, 1, 0, 0, 0)`,
              [uid, year, POLICY.PAID_LEAVES_PER_YEAR]
            );
          }
        } catch (insertErr) {
          // Ignore errors (might already exist or other constraint)
          console.error('Error auto-creating birthday leave:', insertErr);
        }
      }
    }

    res.json([{ date: birthdayISO, name: 'Birthday' }]);
  } catch (e) {
    console.error('GET /api/leave/birthday-leaves error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * GET /api/leave/summary
 * - Returns leave summary for current user: total taken, paid remaining, unpaid
 */
router.get('/summary', auth, async (req, res) => {
  try {
    const uid = req.auth.user.id;
    const currentYear = new Date().getFullYear();
    const prevYear = currentYear - 1;
    const nextYear = currentYear + 1;

    const leaveResult = await req.db.query(
      `SELECT total_days, leave_duration_type, leave_type, start_date, reason
       FROM leave_requests WHERE user_id = $1 AND status = 'approved'
       AND start_date >= $2 AND start_date <= $3`,
      [uid, `${prevYear}-01-01`, `${nextYear}-12-31`]
    );
    const approvedLeaves = leaveResult.rows || [];

    console.log(`[Leave Summary] Found ${approvedLeaves.length} approved leaves for user ${uid} (years: ${prevYear}-${nextYear})`);
    // Check for late login deductions (stored as 'vacation' type with "late login" in reason)
    const lateLoginLeaves = approvedLeaves.filter(l =>
      l.leave_type === 'vacation' &&
      l.reason &&
      (l.reason.toLowerCase().includes('late login') || l.reason.toLowerCase().includes('late login deduction'))
    );
    if (lateLoginLeaves.length > 0) {
      console.log(`[Leave Summary] Found ${lateLoginLeaves.length} late login deduction(s):`,
        lateLoginLeaves.map(l => ({
          start_date: l.start_date,
          total_days: l.total_days,
          reason: l.reason?.substring(0, 50),
          year: new Date(l.start_date + 'T00:00:00.000Z').getFullYear()
        }))
      );
    }
    console.log(`[Leave Summary] All leave types found:`,
      [...new Set(approvedLeaves.map(l => l.leave_type))]
    );
    const vacationLeaves = approvedLeaves.filter(l => l.leave_type === 'vacation');
    console.log(`[Leave Summary] Vacation leaves found: ${vacationLeaves.length}`,
      vacationLeaves.map(l => ({
        start_date: l.start_date,
        total_days: l.total_days,
        leave_duration_type: l.leave_duration_type,
        reason: l.reason?.substring(0, 50),
        year: new Date(l.start_date + 'T00:00:00.000Z').getFullYear()
      }))
    );

    // Calculate Paid Leave usage (current & previous year)
    // Note: Paid leaves are stored as 'vacation' in database, but we need to exclude WFH and birthday
    // Also include 'paid_leave' type (late login deductions)
    let plThisYear = 0;
    let plPrevYear = 0;
    let lateLoginCount = 0;
    let lateLoginDays = 0;
    let unpaidMonthlyLimit = 0; // Track unpaid leaves due to monthly limit exceedance
    approvedLeaves.forEach((leave) => {
      const days = parseFloat(leave.total_days) || 0;
      if (!days) return;

      // Check if this is a late login deduction
      // Late login deductions are stored as 'vacation' type with reason containing 'late login'
      // (Database constraint doesn't allow 'paid_leave', so we use 'vacation' and identify by reason)
      const isLateLogin = leave.leave_type === 'vacation' &&
        leave.reason &&
        (leave.reason.toLowerCase().includes('late login') ||
          leave.reason.toLowerCase().includes('late login deduction'));

      if (isLateLogin) {
        const year = new Date(leave.start_date + 'T00:00:00.000Z').getFullYear();
        // Count late logins for current year, but also handle date calculation issues
        // If the date is in current year or next year, count it (to handle system clock issues)
        if (year === currentYear || year === (currentYear + 1)) {
          lateLoginCount++;
          lateLoginDays += days;
          plThisYear += days; // Include in total
          if (year === currentYear) {
            console.log(`[Leave Summary] Late login found (current year): ${leave.start_date}, ${days} days, reason: ${leave.reason?.substring(0, 50)}`);
          } else {
            console.log(`[Leave Summary] Late login found (year ${year}, counting as current year): ${leave.start_date}, ${days} days, reason: ${leave.reason?.substring(0, 50)}`);
          }
        } else {
          console.log(`[Leave Summary] Late login found (year ${year}, outside range): ${leave.start_date}, ${days} days, reason: ${leave.reason?.substring(0, 50)}`);
        }
        return;
      }

      // Check if this is marked as unpaid due to monthly limit exceedance
      const isUnpaidMonthlyLimit = leave.reason &&
        leave.reason.includes('[Unpaid - Monthly limit exceeded]');

      // Count 'vacation' type as paid leave, but exclude WFH and birthday (they have different duration_type)
      // Handle null/undefined leave_duration_type (defaults to full_day which is paid leave)
      const isPaidLeave = leave.leave_type === 'vacation' &&
        leave.leave_duration_type !== DURATION_TYPES.WFH &&
        leave.leave_duration_type !== 'work_from_home' &&
        leave.leave_duration_type !== 'birthday';

      if (!isPaidLeave) {
        console.log(`[Leave Summary] Skipping non-paid leave: ${leave.start_date}, type: ${leave.leave_type}, duration: ${leave.leave_duration_type}`);
        return;
      }

      const year = new Date(leave.start_date + 'T00:00:00.000Z').getFullYear();

      // If marked as unpaid due to monthly limit, count as unpaid instead of paid
      // Count unpaid monthly limit for current year and next year (to handle future leaves)
      if (isUnpaidMonthlyLimit && (year === currentYear || year === nextYear)) {
        unpaidMonthlyLimit += days;
        // Don't add to plThisYear since it's unpaid
        console.log(`[Leave Summary] Unpaid monthly limit leave: ${leave.start_date}, ${days} days, year: ${year}`);
      } else {
        // Count paid leaves for current year and next year (to handle future approved leaves)
        if (year === currentYear) {
          plThisYear += days;
          console.log(`[Leave Summary] Paid leave (current year): ${leave.start_date}, ${days} days, type: ${leave.leave_type}, duration: ${leave.leave_duration_type}`);
        } else if (year === nextYear) {
          // Count next year leaves as current year (for future approved leaves)
          plThisYear += days;
          console.log(`[Leave Summary] Paid leave (next year, counting as current): ${leave.start_date}, ${days} days, type: ${leave.leave_type}, duration: ${leave.leave_duration_type}`);
        } else if (year === prevYear) {
          plPrevYear += days;
          console.log(`[Leave Summary] Paid leave (previous year): ${leave.start_date}, ${days} days`);
        } else {
          console.log(`[Leave Summary] Paid leave (year ${year}, outside range): ${leave.start_date}, ${days} days`);
        }
      }
    });

    // Compute carry-forward based on unused PL from previous year
    const carryForward = Math.max(
      0,
      Math.min(POLICY.PAID_LEAVES_MAX_CARRY_FORWARD, POLICY.PAID_LEAVES_PER_YEAR - plPrevYear)
    );

    const paidLimitThisYear = POLICY.PAID_LEAVES_PER_YEAR + carryForward;
    const paidLeavesRemaining = Math.max(0, paidLimitThisYear - plThisYear);
    // Unpaid leaves = yearly limit exceedance + monthly limit exceedance
    const unpaidLeaves = Math.max(0, plThisYear - paidLimitThisYear) + unpaidMonthlyLimit;

    res.json({
      // Backwards-compatible fields, now specifically for Paid Leave
      total_leaves_taken: plThisYear + unpaidMonthlyLimit, // Include unpaid monthly limit in total
      paid_leaves_remaining: paidLeavesRemaining,
      unpaid_leaves: unpaidLeaves,
      paid_leaves_limit: POLICY.PAID_LEAVES_PER_YEAR, // Show base limit (24), not including carry forward
      year: currentYear,
      // Extra metadata
      paid_leaves_taken: plThisYear,
      paid_leaves_carry_forward: carryForward,
      paid_leaves_limit_with_carry_forward: paidLimitThisYear, // Internal use only
      late_login_count: lateLoginCount,
      late_login_days: lateLoginDays,
      // Debug info (remove in production if needed)
      _debug: {
        total_approved_leaves: approvedLeaves.length,
        late_login_leaves: approvedLeaves.filter(l =>
          l.leave_type === 'vacation' &&
          l.reason &&
          (l.reason.toLowerCase().includes('late login') || l.reason.toLowerCase().includes('late login deduction'))
        ).length,
      },
      policy: {
        paid_per_year: POLICY.PAID_LEAVES_PER_YEAR,
        max_carry_forward: POLICY.PAID_LEAVES_MAX_CARRY_FORWARD,
        max_per_month: POLICY.MAX_PAID_LEAVE_PER_MONTH,
      },
    });
  } catch (e) {
    console.error('GET /api/leave/summary error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * GET /api/leave
 * - Employees: only their own requests
 * - Admin: all leaves (employee, manager, HR)
 * - HR: employee and manager leaves (NOT HR leaves)
 * - Manager: employee leaves
 * Query params (optional):
 *   status=pending|approved|rejected
 *   type=sick|vacation|personal|maternity|paternity|emergency
 *   start=YYYY-MM-DD   (filters start_date >=)
 *   end=YYYY-MM-DD     (filters end_date   <=)
 *   limit=number       (default 200, max 1000)
 */
router.get('/', auth, async (req, res) => {
  try {
    const { status, type, start, end } = req.query;
    const limit = Math.min(parseInt(req.query.limit || '200', 10) || 200, 1000);

    // Prefer role from auth profile if middleware attached it; fallback to employee
    const role = req.auth?.profile?.role || 'employee';
    const isStaff = ['admin', 'hr', 'manager'].includes(role);
    const uid = req.auth.user.id;

    let whereClause = '1=1';
    const params = [];
    let idx = 1;
    if (!isStaff) {
      whereClause += ` AND user_id = $${idx}`;
      params.push(uid);
      idx++;
    }
    if (status) { whereClause += ` AND status = $${idx}`; params.push(status); idx++; }
    if (type) { whereClause += ` AND leave_type = $${idx}`; params.push(type); idx++; }
    if (start) { whereClause += ` AND start_date >= $${idx}`; params.push(start); idx++; }
    if (end) { whereClause += ` AND end_date <= $${idx}`; params.push(end); idx++; }
    params.push(limit);

    const leavesResult = await req.db.query(
      `SELECT id, user_id, leave_type, start_date, end_date, total_days, leave_duration_type, reason, status, approved_by, approved_at, rejection_reason, created_at
       FROM leave_requests WHERE ${whereClause} ORDER BY start_date DESC LIMIT $${idx}`,
      params
    );
    const leaves = leavesResult.rows || [];
    if (leaves.length === 0) return res.json([]);

    const userIds = new Set();
    const approverIds = new Set();
    leaves.forEach((leave) => {
      if (leave.user_id) userIds.add(leave.user_id);
      if (leave.approved_by) approverIds.add(leave.approved_by);
    });
    const allProfileIds = [...new Set([...userIds, ...approverIds])];
    let profiles = [];
    if (allProfileIds.length > 0) {
      const profileResult = await req.db.query(
        `SELECT id, full_name, department, avatar_url, role FROM profiles WHERE id = ANY($1::uuid[])`,
        [allProfileIds]
      );
      profiles = profileResult.rows || [];
    }

    // Create a map for quick lookup
    const profileMap = {};
    (profiles || []).forEach(profile => {
      profileMap[profile.id] = profile;
    });

    // Enrich leave requests with profile data
    let enrichedLeaves = leaves.map(leave => ({
      ...leave,
      approver: leave.approved_by ? {
        full_name: profileMap[leave.approved_by]?.full_name || null
      } : null,
      requester: leave.user_id ? {
        id: leave.user_id,
        full_name: profileMap[leave.user_id]?.full_name || null,
        department: profileMap[leave.user_id]?.department || null,
        avatar_url: profileMap[leave.user_id]?.avatar_url || null,
        role: profileMap[leave.user_id]?.role || null,
      } : null,
    }));

    // For staff, filter to show only requests they can see based on new rules:
    // - Admin: sees all leaves (employee, manager, HR)
    // - HR: sees employee and manager leaves (NOT HR leaves)
    // - Manager: sees employee leaves
    // Also show their own requests if they have any
    if (isStaff) {
      enrichedLeaves = enrichedLeaves.filter(leave => {
        const requesterRole = leave.requester?.role || 'employee';
        const isOwnRequest = leave.user_id === uid;

        // Show own requests
        if (isOwnRequest) return true;

        // Admin can see all leaves
        if (role === 'admin') return true;

        // HR can see employee and manager leaves (but NOT HR leaves)
        if (role === 'hr' && (requesterRole === 'employee' || requesterRole === 'manager')) return true;

        // Manager can see employee leaves
        if (role === 'manager' && requesterRole === 'employee') return true;

        return false;
      });
    }

    res.json(enrichedLeaves);
  } catch (e) {
    console.error('GET /api/leave error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * POST /api/leave
 * Body: { leave_type, start_date (YYYY-MM-DD), number_of_days (number), leave_duration_type (full_day|half_day|work_from_home), reason? }
 * - Creates a request for the current user
 * - number_of_days can be decimal (e.g., 0.5 for half day)
 * - Admin cannot request leaves (only approve)
 */
router.post('/', auth, async (req, res) => {
  try {
    const uid = req.auth.user.id;
    const role = req.auth?.profile?.role || 'employee';

    // Admin cannot request leaves
    if (role === 'admin') {
      return res.status(403).json({ error: 'Admin cannot request leaves. Admin can only approve leave requests.' });
    }

    const { leave_type: inputLeaveType, start_date, number_of_days, leave_duration_type, reason } = req.body || {};

    // Support both old format (end_date) and new format (number_of_days)
    let total_days;
    let end_date;

    if (number_of_days !== undefined) {
      // New format: start_date + number_of_days
      // Ensure it's a number (handle both string and number inputs)
      total_days = typeof number_of_days === 'string' ? parseFloat(number_of_days) : Number(number_of_days);
      if (isNaN(total_days) || total_days <= 0) {
        return res.status(400).json({ error: 'number_of_days must be a positive number' });
      }
      // Ensure total_days is a proper number (not a string representation)
      total_days = Number(total_days);

      const sd = new Date(start_date);
      if (isNaN(sd.getTime())) {
        return res.status(400).json({ error: 'Invalid start_date' });
      }

      // Calculate end_date from start_date + number_of_days
      // For full days, end_date = start_date + (number_of_days - 1)
      // For half days or work from home, if number_of_days < 1, end_date = start_date
      const daysToAdd = total_days >= 1 ? Math.ceil(total_days) - 1 : 0;
      end_date = new Date(sd);
      end_date.setDate(end_date.getDate() + daysToAdd);
      end_date = end_date.toISOString().split('T')[0];
    } else if (req.body.end_date) {
      // Old format: start_date + end_date (backwards compatibility)
      const sd = new Date(start_date);
      const ed = new Date(req.body.end_date);
      if (isNaN(sd.getTime()) || isNaN(ed.getTime()) || ed < sd) {
        return res.status(400).json({ error: 'Invalid date range' });
      }
      end_date = req.body.end_date;
      total_days = Math.floor((ed - sd) / (1000 * 60 * 60 * 24)) + 1;
    } else {
      return res.status(400).json({ error: 'Either number_of_days or end_date is required' });
    }

    if (!inputLeaveType || !start_date) {
      return res.status(400).json({ error: 'leave_type and start_date are required' });
    }

    // Store original leave_type for policy checks, then map to database-compatible value for insertion
    // Database constraint allows: 'sick', 'vacation', 'personal', 'maternity', 'paternity', 'emergency'
    const originalLeaveType = inputLeaveType;
    let leave_type = inputLeaveType;

    // Map new policy types to database-compatible values
    if (leave_type === 'paid_leave') {
      leave_type = 'vacation'; // Map paid_leave to vacation for database
    } else if (leave_type === 'wfh') {
      leave_type = 'vacation'; // Map wfh to vacation for database (duration_type will be 'work_from_home')
    } else if (leave_type === 'birthday') {
      leave_type = 'vacation'; // Map birthday to vacation for database constraint
    }
    // All other types (sick, vacation, personal, maternity, paternity, emergency) are already database-compatible

    const allowedDurationTypes = [DURATION_TYPES.FULL_DAY, DURATION_TYPES.HALF_DAY, DURATION_TYPES.WFH];
    const durationType = leave_duration_type && allowedDurationTypes.includes(leave_duration_type)
      ? leave_duration_type
      : DURATION_TYPES.FULL_DAY;

    // ---- Policy checks & warnings ----
    const warnings = [];

    // 1) Clubbing with Sunday / public holiday
    const { isClubbed, clubbingReasons } = evaluateClubbing(start_date, end_date);
    if (isClubbed && clubbingReasons.length > 0) {
      warnings.push(...clubbingReasons);
    }

    // Prepare period boundaries
    const startDateObj = new Date(start_date + 'T00:00:00.000Z');
    const year = startDateObj.getUTCFullYear();
    const month = startDateObj.getUTCMonth(); // 0-based

    const monthStart = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
    const monthEnd = new Date(Date.UTC(year, month + 1, 0, 0, 0, 0, 0)); // last day of month
    const yearStart = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
    const yearEnd = new Date(Date.UTC(year, 11, 31, 0, 0, 0, 0, 0));

    const existingLeavesResult = await req.db.query(
      `SELECT leave_type, total_days, leave_duration_type, start_date, status
       FROM leave_requests WHERE user_id = $1 AND status IN ('approved', 'pending')
       AND start_date >= $2 AND start_date <= $3`,
      [uid, toISODate(yearStart), toISODate(yearEnd)]
    );
    const existingLeaves = existingLeavesResult.rows || [];

    const monthLeaves = (existingLeaves || []).filter(l => {
      const d = new Date(l.start_date + 'T00:00:00.000Z');
      return d >= monthStart && d <= monthEnd;
    });

    // Normalize helpers
    const sumDays = (items) =>
      items.reduce((acc, l) => acc + (parseFloat(l.total_days) || 0), 0);

    // 2) Paid Leave (PL) rules
    // Check if this is a paid leave (either new type or vacation that's not wfh/birthday)
    const isPaidLeave = originalLeaveType === LEAVE_TYPES.PAID ||
      (leave_type === 'vacation' && originalLeaveType !== 'wfh' && originalLeaveType !== 'birthday' && originalLeaveType !== LEAVE_TYPES.WFH);
    if (isPaidLeave) {
      const plThisMonth = sumDays(
        monthLeaves.filter(l => {
          // Count both new type and old 'vacation' type as paid leave
          return l.leave_type === LEAVE_TYPES.PAID ||
            (l.leave_type === 'vacation' && l.leave_duration_type !== DURATION_TYPES.WFH);
        })
      );
      const projectedThisMonth = plThisMonth + total_days;

      if (projectedThisMonth > POLICY.MAX_PAID_LEAVE_PER_MONTH) {
        const extra = projectedThisMonth - POLICY.MAX_PAID_LEAVE_PER_MONTH;
        warnings.push(
          `Paid Leave exceeds monthly limit of ${POLICY.MAX_PAID_LEAVE_PER_MONTH} days. Approximately ${extra.toFixed(
            2
          )} day(s) beyond the limit will be treated as unpaid.`
        );
      }

      // Yearly PL cap including carry forward (approximate, same as summary)
      const plThisYear = sumDays(
        (existingLeaves || []).filter(l => {
          // Count both new type and old 'vacation' type as paid leave
          return l.leave_type === LEAVE_TYPES.PAID ||
            (l.leave_type === 'vacation' && l.leave_duration_type !== DURATION_TYPES.WFH);
        })
      );
      const prevYear = year - 1;
      const prevYearResult = await req.db.query(
        `SELECT leave_type, total_days, start_date, status FROM leave_requests
         WHERE user_id = $1 AND status = 'approved' AND start_date >= $2 AND start_date <= $3`,
        [uid, `${prevYear}-01-01`, `${prevYear}-12-31`]
      );
      const prevYearLeaves = prevYearResult.rows || [];

      let plPrevYear = 0;
      (prevYearLeaves || []).forEach(l => {
        // Count both new type and old 'vacation' type as paid leave
        if (l.leave_type === LEAVE_TYPES.PAID ||
          (l.leave_type === 'vacation' && l.leave_duration_type !== DURATION_TYPES.WFH)) {
          plPrevYear += parseFloat(l.total_days) || 0;
        }
      });

      const carryForward = Math.max(
        0,
        Math.min(POLICY.PAID_LEAVES_MAX_CARRY_FORWARD, POLICY.PAID_LEAVES_PER_YEAR - plPrevYear)
      );
      const paidLimitThisYear = POLICY.PAID_LEAVES_PER_YEAR + carryForward;
      const projectedYearTotal = plThisYear + total_days;
      if (projectedYearTotal > paidLimitThisYear) {
        const over = projectedYearTotal - paidLimitThisYear;
        warnings.push(
          `This Paid Leave may exceed your yearly PL limit (${paidLimitThisYear} days including carry-forward). Approximately ${over.toFixed(
            2
          )} day(s) could be unpaid.`
        );
      }
    }

    // 3) WFH rules: 2 days/month, not carried forward
    if (originalLeaveType === LEAVE_TYPES.WFH || durationType === DURATION_TYPES.WFH) {
      const wfhThisMonth = sumDays(
        monthLeaves.filter(
          l =>
            l.leave_type === LEAVE_TYPES.WFH ||
            l.leave_duration_type === DURATION_TYPES.WFH
        )
      );
      const projectedWFH = wfhThisMonth + total_days;
      if (projectedWFH > POLICY.WFH_PER_MONTH) {
        return res.status(400).json({
          error: `WFH limit exceeded. Maximum ${POLICY.WFH_PER_MONTH} day(s) of WFH allowed per month.`,
        });
      }
    }

    // 4) Personal Leave: 2 days/year, cannot be carried forward
    if (originalLeaveType === LEAVE_TYPES.PERSONAL || leave_type === 'personal') {
      const personalThisYear = sumDays(
        (existingLeaves || []).filter(l => l.leave_type === LEAVE_TYPES.PERSONAL)
      );
      const projectedPersonal = personalThisYear + total_days;
      if (projectedPersonal > POLICY.PERSONAL_PER_YEAR) {
        return res.status(400).json({
          error: `Personal Leave limit exceeded. Maximum ${POLICY.PERSONAL_PER_YEAR} day(s) allowed per year.`,
        });
      } else if (projectedPersonal > 0) {
        warnings.push(
          'Personal Leave may or may not be paid. Final decision is at the manager’s discretion.'
        );
      }
    }

    // 5) Birthday Leave: 1 day/year, cannot be carried forward.
    if (originalLeaveType === LEAVE_TYPES.BIRTHDAY) {
      const birthdayThisYear = sumDays(
        (existingLeaves || []).filter(l => l.leave_type === LEAVE_TYPES.BIRTHDAY)
      );
      const projectedBirthday = birthdayThisYear + total_days;
      if (projectedBirthday > POLICY.BIRTHDAY_PER_YEAR) {
        return res.status(400).json({
          error: `Birthday Leave limit exceeded. Only ${POLICY.BIRTHDAY_PER_YEAR} day allowed per year.`,
        });
      }

      if (total_days > 1) {
        warnings.push('Birthday Leave policy is 1 day. Please ensure you are only requesting 1 day.');
      }
    }

    const insertResult = await req.db.query(
      `INSERT INTO leave_requests (user_id, leave_type, start_date, end_date, total_days, leave_duration_type, reason, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
       RETURNING id, user_id, leave_type, start_date, end_date, total_days, leave_duration_type, reason, status, created_at`,
      [uid, leave_type, start_date, end_date, total_days, durationType, reason || null]
    );
    const data = insertResult.rows[0];
    if (!data) return res.status(500).json({ error: 'Failed to create leave request' });

    // Notify the appropriate approvers based on new rules:
    // - employee requests → notify managers, HR, and admin
    // - manager requests → notify HR and admin
    // - hr requests → notify admin only
    // Get requester's role to determine who should approve
    const requesterRole = req.auth?.profile?.role || 'employee';
    let approverRoles = [];

    if (requesterRole === 'employee') {
      approverRoles = ['manager', 'hr', 'admin'];
    } else if (requesterRole === 'manager') {
      approverRoles = ['hr', 'admin'];
    } else if (requesterRole === 'hr') {
      approverRoles = ['admin'];
    }

    if (approverRoles.length > 0) {
      const approverResult = await req.db.query(
        `SELECT id FROM profiles WHERE role = ANY($1::text[])`,
        [approverRoles]
      );
      const approvers = approverResult.rows || [];
      if (approvers.length > 0 && data) {
        const requesterName = req.auth?.profile?.full_name || 'An employee';
        const dateRange = `${start_date}${end_date !== start_date ? ` to ${end_date}` : ''}`;
        approvers.forEach((approver) => {
          createNotification(req.db.query, approver.id, 'leave_requested', 'New Leave Request', `${requesterName} requested ${total_days} day(s) of ${leave_type} leave from ${dateRange}`, '/leave', { leave_id: data.id, user_id: uid }).catch((err) => console.error('Error creating notification:', err));
        });
      }
    }

    // Attach policy warnings (non-breaking for existing clients)
    const response = {
      ...data,
      warnings,
      policy_info: {
        is_clubbed_with_holiday_or_sunday: isClubbed,
      },
    };

    res.status(201).json(response);
  } catch (e) {
    console.error('POST /api/leave error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * PATCH /api/leave/:id/approve
 * - Admin: can approve all requests (employee, manager, HR)
 * - HR: can approve employee and manager requests (NOT HR requests)
 * - Manager: can approve employee requests
 * - Prevents self-approval
 */
router.patch('/:id/approve', auth, async (req, res) => {
  try {
    const approverRole = req.auth?.profile?.role || 'employee';
    const approverId = req.auth.user.id;

    // Only admin, hr, and manager can approve
    if (!['admin', 'hr', 'manager'].includes(approverRole)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const id = req.params.id;
    const now = new Date().toISOString();

    const leaveResult = await req.db.query(
      `SELECT id, user_id, leave_type, start_date, end_date, total_days, leave_duration_type, status
       FROM leave_requests WHERE id = $1`,
      [id]
    );
    const leaveRequest = leaveResult.rows[0];
    if (!leaveRequest) return res.status(404).json({ error: 'Leave request not found' });

    // Prevent approving already processed requests
    if (leaveRequest.status !== 'pending') {
      return res.status(400).json({ error: 'Leave request is not pending' });
    }

    // Prevent self-approval
    if (leaveRequest.user_id === approverId) {
      return res.status(403).json({ error: 'Cannot approve your own leave request' });
    }

    const profileResult = await req.db.query('SELECT id, role FROM profiles WHERE id = $1', [leaveRequest.user_id]);
    const requesterProfile = profileResult.rows[0];
    if (!requesterProfile) return res.status(400).json({ error: 'Could not find requester profile' });
    const requesterRole = requesterProfile.role || 'employee';

    // Validate approval permissions:
    // - Admin can approve all requests (employee, manager, HR)
    // - HR can approve employee and manager requests (NOT HR requests)
    // - Manager can approve employee requests
    const canApprove =
      approverRole === 'admin' ||
      (approverRole === 'hr' && (requesterRole === 'employee' || requesterRole === 'manager')) ||
      (approverRole === 'manager' && requesterRole === 'employee');

    if (!canApprove) {
      let errorMsg = 'You cannot approve this request.';
      if (approverRole === 'manager') {
        errorMsg = 'Managers can only approve employee requests.';
      } else if (approverRole === 'hr') {
        errorMsg = 'HR can only approve employee and manager requests.';
      } else if (approverRole === 'admin') {
        errorMsg = 'Admin can approve all requests.';
      }
      return res.status(403).json({ error: errorMsg });
    }

    const updateResult = await req.db.query(
      `UPDATE leave_requests SET status = 'approved', approved_by = $1, approved_at = $2, rejection_reason = null
       WHERE id = $3 RETURNING id, status, approved_by, approved_at, rejection_reason`,
      [approverId, now, id]
    );
    const data = updateResult.rows[0];
    if (!data) return res.status(400).json({ error: 'Failed to update leave request' });

    try {
      const year = new Date(leaveRequest.start_date + 'T00:00:00.000Z').getFullYear();
      const days = parseFloat(leaveRequest.total_days) || 0;

      if (days > 0) {
        const balanceResult = await req.db.query(
          `SELECT id, pl_entitled, pl_carried_forward, pl_used, wfh_used, personal_used, birthday_used
           FROM leave_balances WHERE user_id = $1 AND year = $2`,
          [leaveRequest.user_id, year]
        );
        const existingBalance = balanceResult.rows[0];
        const base = existingBalance || {
          user_id: leaveRequest.user_id,
          year,
          pl_entitled: POLICY.PAID_LEAVES_PER_YEAR,
          pl_carried_forward: 0,
          pl_used: 0,
          wfh_used: 0,
          personal_used: 0,
          birthday_used: 0,
        };
        const updated = { ...base };

          // Map database leave_type to policy types
          // 'vacation' can be paid_leave, wfh, or birthday depending on leave_duration_type
          const isPaidLeave = leaveRequest.leave_type === 'vacation' &&
            leaveRequest.leave_duration_type !== DURATION_TYPES.WFH &&
            leaveRequest.leave_duration_type !== 'birthday';
          const isWFH = leaveRequest.leave_type === 'vacation' &&
            leaveRequest.leave_duration_type === DURATION_TYPES.WFH;
          const isBirthday = leaveRequest.leave_type === 'vacation' &&
            leaveRequest.leave_duration_type === 'birthday';
          const isPersonal = leaveRequest.leave_type === LEAVE_TYPES.PERSONAL;

          if (isPaidLeave) {
            updated.pl_used = (base.pl_used || 0) + days;
          } else if (isWFH) {
            updated.wfh_used = (base.wfh_used || 0) + days;
          } else if (isPersonal) {
            updated.personal_used = (base.personal_used || 0) + days;
          } else if (isBirthday) {
            updated.birthday_used = (base.birthday_used || 0) + days;
          }

        if (existingBalance) {
          await req.db.query(
            `UPDATE leave_balances SET pl_used = $1, wfh_used = $2, personal_used = $3, birthday_used = $4 WHERE id = $5`,
            [updated.pl_used, updated.wfh_used, updated.personal_used, updated.birthday_used, existingBalance.id]
          );
        } else {
          await req.db.query(
            `INSERT INTO leave_balances (user_id, year, pl_entitled, pl_carried_forward, pl_used, wfh_used, personal_used, birthday_used)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [leaveRequest.user_id, year, updated.pl_entitled, updated.pl_carried_forward, updated.pl_used, updated.wfh_used, updated.personal_used, updated.birthday_used]
          );
        }
      }
    } catch (balanceUpdateErr) {
      console.error('Error updating leave_balances:', balanceUpdateErr);
      // Do not fail the approval because of balance issues
    }

    // Notify the requester about approval
    const dateRange = `${leaveRequest.start_date}${leaveRequest.end_date !== leaveRequest.start_date ? ` to ${leaveRequest.end_date}` : ''}`;
    await createNotification(
              req.db.query,
      leaveRequest.user_id,
      'leave_approved',
      'Leave Request Approved',
      `Your ${leaveRequest.total_days} day(s) ${leaveRequest.leave_type} leave from ${dateRange} has been approved.`,
      `/leave`,
      { leave_id: id }
    );

    res.json(data);
  } catch (e) {
    console.error('PATCH /api/leave/:id/approve error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * PATCH /api/leave/:id/reject
 * Body: { reason?: string }
 * - Admin: can reject all requests (employee, manager, HR)
 * - HR: can reject employee and manager requests (NOT HR requests)
 * - Manager: can reject employee requests
 * - Prevents self-rejection
 */
router.patch('/:id/reject', auth, async (req, res) => {
  try {
    const approverRole = req.auth?.profile?.role || 'employee';
    const approverId = req.auth.user.id;

    // Only admin, hr, and manager can reject
    if (!['admin', 'hr', 'manager'].includes(approverRole)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const id = req.params.id;
    const { reason } = req.body || {};
    const now = new Date().toISOString();

    const leaveResult = await req.db.query(
      `SELECT id, user_id, leave_type, start_date, end_date, total_days, status FROM leave_requests WHERE id = $1`,
      [id]
    );
    const leaveRequest = leaveResult.rows[0];
    if (!leaveRequest) return res.status(404).json({ error: 'Leave request not found' });
    if (leaveRequest.status !== 'pending') return res.status(400).json({ error: 'Leave request is not pending' });
    if (leaveRequest.user_id === approverId) return res.status(403).json({ error: 'Cannot reject your own leave request' });

    const profileResult = await req.db.query('SELECT id, role FROM profiles WHERE id = $1', [leaveRequest.user_id]);
    const requesterProfile = profileResult.rows[0];
    if (!requesterProfile) return res.status(400).json({ error: 'Could not find requester profile' });
    const requesterRole = requesterProfile.role || 'employee';

    // Validate rejection permissions (same as approval):
    // - Admin can reject all requests (employee, manager, HR)
    // - HR can reject employee and manager requests (NOT HR requests)
    // - Manager can reject employee requests
    const canReject =
      approverRole === 'admin' ||
      (approverRole === 'hr' && (requesterRole === 'employee' || requesterRole === 'manager')) ||
      (approverRole === 'manager' && requesterRole === 'employee');

    if (!canReject) {
      let errorMsg = 'You cannot reject this request.';
      if (approverRole === 'manager') {
        errorMsg = 'Managers can only reject employee requests.';
      } else if (approverRole === 'hr') {
        errorMsg = 'HR can only reject employee and manager requests.';
      } else if (approverRole === 'admin') {
        errorMsg = 'Admin can reject all requests.';
      }
      return res.status(403).json({ error: errorMsg });
    }

    const updateResult = await req.db.query(
      `UPDATE leave_requests SET status = 'rejected', approved_by = $1, approved_at = $2, rejection_reason = $3
       WHERE id = $4 RETURNING id, status, approved_by, approved_at, rejection_reason`,
      [approverId, now, reason || null, id]
    );
    const data = updateResult.rows[0];
    if (!data) return res.status(400).json({ error: 'Failed to update leave request' });

    // Notify the requester about rejection
    const dateRange = `${leaveRequest.start_date}${leaveRequest.end_date !== leaveRequest.start_date ? ` to ${leaveRequest.end_date}` : ''}`;
    const rejectionMsg = reason
      ? `Your ${leaveRequest.total_days} day(s) ${leaveRequest.leave_type} leave from ${dateRange} has been rejected. Reason: ${reason}`
      : `Your ${leaveRequest.total_days} day(s) ${leaveRequest.leave_type} leave from ${dateRange} has been rejected.`;

    await createNotification(
              req.db.query,
      leaveRequest.user_id,
      'leave_rejected',
      'Leave Request Rejected',
      rejectionMsg,
      `/leave`,
      { leave_id: id, rejection_reason: reason }
    );

    res.json(data);
  } catch (e) {
    console.error('PATCH /api/leave/:id/reject error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * GET /api/leave/late-login-deductions
 * Staff-only: Get all late login deductions (0.5 PL deductions)
 * - Admin/HR: Can see all deductions
 * - Manager: Can see only their team members' deductions
 * NOTE: This route must come BEFORE /:id routes to avoid route conflicts
 */
router.get('/late-login-deductions', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    const actorRole = actor?.role || 'employee';
    const actorId = actor?.id;

    // Only staff can access this
    if (!['admin', 'hr', 'manager'].includes(actorRole)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Get all late login deductions
    let userIdsFilter = null;

    if (actorRole === 'manager') {
      const peopleResult = await req.db.query('SELECT id, reporting_manager_id FROM profiles WHERE is_active = true');
      const allPeople = peopleResult.rows || [];
      const teamMemberIds = new Set();
      function findTeamMembers(managerId, visited = new Set()) {
        if (visited.has(managerId)) return;
        visited.add(managerId);
        allPeople.forEach((person) => {
          if (person.reporting_manager_id === managerId) {
            teamMemberIds.add(person.id);
            findTeamMembers(person.id, visited);
          }
        });
      }
      findTeamMembers(actorId);
      if (teamMemberIds.size === 0) return res.json([]);
      userIdsFilter = Array.from(teamMemberIds);
    }

    let whereClause = "leave_type = 'vacation' AND status = 'approved' AND total_days = 0.5 AND reason LIKE '%Late login%'";
    const params = [];
    if (userIdsFilter) {
      whereClause += ' AND user_id = ANY($1::uuid[])';
      params.push(userIdsFilter);
    }
    const deductionsResult = await req.db.query(
      `SELECT id, user_id, start_date, total_days, reason, status, created_at
       FROM leave_requests WHERE ${whereClause} ORDER BY start_date DESC`,
      params
    );
    const deductions = deductionsResult.rows || [];

    const userIds = [...new Set(deductions.map((d) => d.user_id))];
    let profiles = [];
    if (userIds.length > 0) {
      const profileResult = await req.db.query(
        `SELECT id, full_name, email, department, avatar_url FROM profiles WHERE id = ANY($1::uuid[])`,
        [userIds]
      );
      profiles = profileResult.rows || [];
    }

    const profilesMap = {};
    (profiles || []).forEach(p => {
      profilesMap[p.id] = p;
    });

    const formatted = deductions.map((d) => ({
      id: d.id,
      user_id: d.user_id,
      employee_name: profilesMap[d.user_id]?.full_name || 'Unknown',
      employee_email: profilesMap[d.user_id]?.email || '',
      employee_department: profilesMap[d.user_id]?.department || null,
      employee_avatar: profilesMap[d.user_id]?.avatar_url || null,
      date: d.start_date,
      deduction_amount: d.total_days,
      reason: d.reason,
      created_at: d.created_at,
    }));

    res.json(formatted);
  } catch (e) {
    console.error('GET /api/leave/late-login-deductions error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * POST /api/leave/regularize/:id
 * Staff-only: Regularize (revert) a late login deduction
 * This will:
 * 1. Delete the leave request
 * 2. Update the leave balance to reduce pl_used by 0.5
 */
router.post('/regularize/:id', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    const actorRole = actor?.role || 'employee';
    const { id } = req.params;

    // Only staff can regularize
    if (!['admin', 'hr', 'manager'].includes(actorRole)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const actorId = actor?.id;

    const deductionResult = await req.db.query(
      `SELECT id, user_id, start_date, total_days, reason, status FROM leave_requests
       WHERE id = $1 AND leave_type = 'vacation' AND status = 'approved' AND total_days = 0.5 AND reason LIKE '%Late login%'`,
      [id]
    );
    const deduction = deductionResult.rows[0];
    if (!deduction) return res.status(404).json({ error: 'Late login deduction not found' });

    if (actorRole === 'manager') {
      const peopleResult = await req.db.query('SELECT id, reporting_manager_id FROM profiles WHERE is_active = true');
      const allPeople = peopleResult.rows || [];

      const teamMemberIds = new Set();
      function findTeamMembers(managerId, visited = new Set()) {
        if (visited.has(managerId)) return;
        visited.add(managerId);
        allPeople.forEach((person) => {
          if (person.reporting_manager_id === managerId) {
            teamMemberIds.add(person.id);
            findTeamMembers(person.id, visited);
          }
        });
      }
      findTeamMembers(actorId);

      if (!teamMemberIds.has(deduction.user_id)) {
        return res.status(403).json({ error: 'You can only regularize deductions for your team members' });
      }
    }

    const userId = deduction.user_id;
    const deductionAmount = parseFloat(deduction.total_days) || 0.5;
    const year = new Date(deduction.start_date + 'T00:00:00.000Z').getFullYear();

    await req.db.query('DELETE FROM leave_requests WHERE id = $1', [id]);

    const balanceResult = await req.db.query(
      'SELECT id, pl_used FROM leave_balances WHERE user_id = $1 AND year = $2',
      [userId, year]
    );
    const existingBalance = balanceResult.rows[0];
    if (existingBalance) {
      const newPlUsed = Math.max(0, (parseFloat(existingBalance.pl_used) || 0) - deductionAmount);
      await req.db.query('UPDATE leave_balances SET pl_used = $1 WHERE id = $2', [newPlUsed, existingBalance.id]);
    }

    // Create notification for the employee
    try {
      await createNotification(
              req.db.query,
        userId,
        'leave_regularized',
        'Leave Regularized',
        `Your late login deduction of ${deductionAmount} Paid Leave for ${deduction.start_date} has been regularized.`,
        `/leave`,
        { leave_id: id, regularized_by: actorId }
      );
    } catch (notifErr) {
      console.error('Error creating notification:', notifErr);
      // Don't fail the request if notification fails
    }

    res.json({
      success: true,
      message: 'Leave deduction regularized successfully',
      deduction_id: id,
      user_id: userId,
      date: deduction.start_date,
    });
  } catch (e) {
    console.error('POST /api/leave/regularize/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * DELETE /api/leave/:id
 * - Allows user to withdraw their own PENDING leave request
 */
router.delete('/:id', auth, async (req, res) => {
  try {
    const uid = req.auth.user.id;
    const { id } = req.params;

    const leaveResult = await req.db.query('SELECT id, user_id, status FROM leave_requests WHERE id = $1', [id]);
    const leave = leaveResult.rows[0];
    if (!leave) return res.status(404).json({ error: 'Leave request not found' });
    if (leave.user_id !== uid) return res.status(403).json({ error: 'You can only withdraw your own leave requests' });
    if (leave.status !== 'pending') return res.status(400).json({ error: 'Only pending leave requests can be withdrawn' });

    await req.db.query('DELETE FROM leave_requests WHERE id = $1', [id]);

    res.json({ success: true, message: 'Leave request withdrawn' });
  } catch (e) {
    console.error('DELETE /api/leave/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
