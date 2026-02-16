const router = require('express').Router();
const auth = require('../middleware/auth');

// Default late login time (10:00 AM)
const LATE_LOGIN_HOUR = 10;

// Hardcoded festivals/holidays (can be moved to DB later)
const FESTIVALS = [
  { name: 'New Year', date: '2025-01-01' },
  { name: 'Republic Day', date: '2025-01-26' },
  { name: 'Holi', date: '2025-03-14' },
  { name: 'Good Friday', date: '2025-04-18' },
  { name: 'Eid ul-Fitr', date: '2025-03-31' },
  { name: 'Independence Day', date: '2025-08-15' },
  { name: 'Gandhi Jayanti', date: '2025-10-02' },
  { name: 'Diwali', date: '2025-10-20' },
  { name: 'Christmas', date: '2025-12-25' },
  { name: 'New Year', date: '2026-01-01' },
];

/**
 * GET /api/organization/summary
 * Returns organization-wide stats for HR:
 * - present: count of employees who logged in today
 * - late_login: count of employees who logged in after set time (default 10 AM)
 * - absent: count of active employees who haven't logged in today
 * - upcoming_birthdays: next 5 employees with birthdays
 * - upcoming_festivals: next 3 holidays
 */
router.get('/summary', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!['admin', 'hr', 'manager'].includes(actor?.role || '')) {
      return res.status(403).json({ error: 'Only HR, Admin, and Manager can view organization summary' });
    }

    const today = new Date();
    const y = today.getUTCFullYear();
    const m = String(today.getUTCMonth() + 1).padStart(2, '0');
    const d = String(today.getUTCDate()).padStart(2, '0');
    const from = `${y}-${m}-${d}T00:00:00.000Z`;
    const to = `${y}-${m}-${d}T23:59:59.999Z`;

    // Get late login threshold (10 AM today)
    const lateThreshold = new Date(`${y}-${m}-${d}T${String(LATE_LOGIN_HOUR).padStart(2, '0')}:00:00.000Z`);

    // 1. Get all active employees
    const empResult = await req.db.query(
      'SELECT id, full_name, date_of_birth FROM profiles WHERE is_active = true'
    );
    const allEmployees = empResult.rows;
    const totalActive = allEmployees?.length || 0;

    // 2. Get all log-ins today
    const logResult = await req.db.query(
      'SELECT user_id, clock_in FROM time_logs WHERE clock_in >= $1 AND clock_in <= $2',
      [from, to]
    );
    const logsToday = logResult.rows;

    // Get first log-in per user today
    const firstLogIn = new Map();
    const presentUserIds = new Set();

    for (const log of logsToday || []) {
      const userId = log.user_id;
      const clockInTime = new Date(log.clock_in);
      
      if (!firstLogIn.has(userId) || clockInTime < firstLogIn.get(userId)) {
        firstLogIn.set(userId, clockInTime);
      }
      presentUserIds.add(userId);
    }

    // Count present (logged in today)
    const presentCount = presentUserIds.size;

    // Count late logins (logged in after 10 AM)
    let lateLoginCount = 0;
    for (const [, logIn] of firstLogIn.entries()) {
      if (logIn > lateThreshold) {
        lateLoginCount++;
      }
    }

    // Count absent (active employees who haven't logged in today)
    const absentCount = totalActive - presentCount;

    // 3. Get upcoming birthdays (next 5 employees)
    const now = new Date();
    const currentYear = now.getFullYear();

    const birthdays = (allEmployees || [])
      .filter((emp) => emp.date_of_birth)
      .map((emp) => {
        const dob = new Date(emp.date_of_birth);
        const thisYearBirthday = new Date(currentYear, dob.getMonth(), dob.getDate());
        const nextYearBirthday = new Date(currentYear + 1, dob.getMonth(), dob.getDate());
        
        // If birthday already passed this year, use next year
        let nextBirthday = thisYearBirthday;
        if (nextBirthday < now) {
          nextBirthday = nextYearBirthday;
        }

        return {
          id: emp.id,
          full_name: emp.full_name,
          birthday_date: nextBirthday.toISOString().split('T')[0],
          birthday_month_day: `${String(dob.getMonth() + 1).padStart(2, '0')}-${String(dob.getDate()).padStart(2, '0')}`,
          days_until: Math.ceil((nextBirthday - now) / (1000 * 60 * 60 * 24)),
        };
      })
      .sort((a, b) => {
        // Sort by days_until, but also handle same day
        if (a.days_until !== b.days_until) return a.days_until - b.days_until;
        return a.full_name.localeCompare(b.full_name);
      })
      .slice(0, 5);

    // 4. Get upcoming festivals (next 3)
    const upcomingFestivals = FESTIVALS.map((fest) => {
      const festDate = new Date(fest.date);
      const daysUntil = Math.ceil((festDate - now) / (1000 * 60 * 60 * 24));
      return {
        ...fest,
        days_until: daysUntil,
      };
    })
      .filter((f) => f.days_until >= 0)
      .sort((a, b) => a.days_until - b.days_until)
      .slice(0, 3);

    res.json({
      present: presentCount,
      late_login: lateLoginCount,
      absent: absentCount,
      total_active: totalActive,
      upcoming_birthdays: birthdays,
      upcoming_festivals: upcomingFestivals,
    });
  } catch (e) {
    console.error('GET /api/organization/summary error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;

