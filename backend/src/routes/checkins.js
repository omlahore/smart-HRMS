const router = require('express').Router();
const auth = require('../middleware/auth');

/**
 * GET /api/checkins?date=YYYY-MM-DD
 * Staff-only (admin/hr/manager). Returns day’s log-ins + answers.
 */
router.get('/', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    const isStaff = ['admin', 'hr', 'manager'].includes(role);
    if (!isStaff) return res.status(403).json({ error: 'Forbidden' });

    const date = req.query.date || new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    const start = new Date(`${date}T00:00:00.000Z`).toISOString();
    const end = new Date(`${date}T23:59:59.999Z`).toISOString();

    const logsResult = await req.db.query(
      `SELECT id, user_id, clock_in, clock_out, total_hours, plan_today, asana_updated, blockers, notes, created_at,
              gps_lat, gps_long, gps_accuracy, device_id
       FROM time_logs
       WHERE clock_in >= $1 AND clock_in <= $2 AND project_id IS NULL
       ORDER BY clock_in DESC`,
      [start, end]
    );
    const logs = logsResult.rows;

    const userIds = [...new Set(logs.map((l) => l.user_id))];
    let profileMap = {};
    if (userIds.length > 0) {
      const profResult = await req.db.query(
        `SELECT id, full_name, email, department, role, avatar_url FROM profiles WHERE id = ANY($1)`,
        [userIds]
      );
      profResult.rows.forEach((p) => { profileMap[p.id] = p; });
    }

    const data = logs.map((log) => ({
      ...log,
      user: profileMap[log.user_id] || null,
    }));
    res.json(data);
  } catch (e) {
    console.error('GET /checkins error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
