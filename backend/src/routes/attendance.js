const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');

/**
 * GET /api/attendance/today
 * Returns who has logged in today.
 */
router.get('/today', auth, async (req, res) => {
  try {
    const viewerId = req.auth?.user?.id;
    const viewerIsStaff = ['admin', 'hr', 'manager'].includes(req.auth?.profile?.role || '');

    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    const from = `${y}-${m}-${d}T00:00:00.000Z`;
    const to = `${y}-${m}-${d}T23:59:59.999Z`;

    const logsResult = await req.db.query(
      `SELECT id, user_id, clock_in, clock_out FROM time_logs
       WHERE clock_in >= $1 AND clock_in <= $2 AND project_id IS NULL`,
      [from, to]
    );
    const logs = logsResult.rows || [];

    const firstByUser = new Map();
    for (const r of logs) {
      const prev = firstByUser.get(r.user_id);
      if (!prev || new Date(r.clock_in) < new Date(prev.clock_in)) {
        firstByUser.set(r.user_id, r);
      }
    }

    const userIds = [...firstByUser.keys()];
    if (userIds.length === 0) {
      return res.json({ present: [], total_present: 0, viewer_is_staff: viewerIsStaff });
    }

    const profResult = await req.db.query(
      'SELECT id, full_name, department, avatar_url, role FROM profiles WHERE id = ANY($1)',
      [userIds]
    );
    const profs = profResult.rows || [];

    const present = userIds
      .map((uid) => {
        const log = firstByUser.get(uid);
        const prof = profs.find((p) => p.id === uid) || {};
        return {
          user_id: uid,
          full_name: prof.full_name || '—',
          department: prof.department || null,
          avatar_url: prof.avatar_url || null,
          role: prof.role || null,
          clock_in: log.clock_in,
          clock_out: log.clock_out,
        };
      })
      .sort((a, b) => new Date(a.clock_in) - new Date(b.clock_in));

    res.json({ present, total_present: present.length, viewer_is_staff: viewerIsStaff });
  } catch (e) {
    console.error('attendance/today error', e);
    res.status(500).json({ error: 'failed to load attendance' });
  }
});

router.get('/timesheet/:userId', auth, async (req, res) => {
  try {
    const requesterId = req.auth?.user?.id;
    const { userId } = req.params;
    const targetId = userId === 'me' ? requesterId : userId;

    const isStaff = ['admin', 'hr', 'manager'].includes(req.auth?.profile?.role || '');
    if (!isStaff && requesterId !== targetId) {
      return res.status(403).json({ error: 'forbidden' });
    }

    const month = (req.query.month || new Date().toISOString().slice(0, 7)).toString();
    const start = new Date(`${month}-01T00:00:00.000Z`);
    if (Number.isNaN(start.getTime())) return res.status(400).json({ error: 'invalid_month' });
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 1);

    const profileResult = await req.db.query(
      'SELECT id, full_name, email, department, avatar_url FROM profiles WHERE id = $1',
      [targetId]
    );
    const profile = profileResult.rows[0] || null;

    const logsResult = await req.db.query(
      `SELECT clock_in, clock_out FROM time_logs
       WHERE user_id = $1 AND clock_in >= $2 AND clock_in < $3 ORDER BY clock_in ASC`,
      [targetId, start.toISOString(), end.toISOString()]
    );
    const logs = logsResult.rows || [];

    const byDay = {};
    let totalSeconds = 0;
    for (const l of logs) {
      const date = (l.clock_in || '').slice(0, 10);
      const s = new Date(l.clock_in).getTime();
      const e = l.clock_out ? new Date(l.clock_out).getTime() : s;
      const secs = Math.max(0, Math.round((e - s) / 1000));
      totalSeconds += secs;
      byDay[date] ??= { date, seconds: 0, entries: 0 };
      byDay[date].seconds += secs;
      byDay[date].entries += 1;
    }

    return res.json({
      userId: targetId,
      profile,
      month,
      totalSeconds,
      days: Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date)),
    });
  } catch (e) {
    return res.status(500).json({ error: 'server_error' });
  }
});

module.exports = router;
