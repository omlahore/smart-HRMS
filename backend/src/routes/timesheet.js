const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');

function startOfDayUTC(ymd) {
  return new Date(`${ymd}T00:00:00.000Z`);
}
function addDays(date, n) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
}
function iso(d) {
  return new Date(d).toISOString();
}
function secondsBetween(a, b) {
  return Math.floor(Math.max(0, new Date(b).getTime() - new Date(a).getTime()) / 1000);
}

router.get('/daily', auth, async (req, res) => {
  try {
    const ymd = (req.query.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const from = startOfDayUTC(ymd);
    const to = addDays(from, 1);
    const r = await req.db.query(
      'SELECT id, user_id, clock_in, clock_out FROM time_logs WHERE clock_in >= $1 AND clock_in < $2',
      [iso(from), iso(to)]
    );
    const logs = r.rows || [];
    const byUser = new Map();
    for (const row of logs) {
      const cout = row.clock_out || iso(to);
      const secs = secondsBetween(row.clock_in, cout);
      const acc = byUser.get(row.user_id) || { user_id: row.user_id, seconds: 0, entries: 0 };
      acc.seconds += secs;
      acc.entries += 1;
      byUser.set(row.user_id, acc);
    }
    const userIds = [...byUser.keys()];
    let profiles = [];
    if (userIds.length) {
      const placeholders = userIds.map((_, i) => `$${i + 1}`).join(',');
      const p = await req.db.query(`SELECT id, full_name, department, avatar_url, email FROM profiles WHERE id IN (${placeholders})`, userIds);
      profiles = p.rows || [];
    }
    const profById = new Map(profiles.map((p) => [p.id, p]));
    const rows = [...byUser.values()].map((r) => ({ ...r, profile: profById.get(r.user_id) || null })).sort((a, b) => b.seconds - a.seconds);
    res.json({ date: ymd, count: rows.length, rows });
  } catch (e) {
    res.status(500).json({ error: e.message || 'failed' });
  }
});

router.get('/user/:id', auth, async (req, res) => {
  try {
    const userId = req.params.id;
    const ym = (req.query.month || new Date().toISOString().slice(0, 7)).slice(0, 7);
    const [y, m] = ym.split('-').map((x) => parseInt(x, 10));
    const monthStart = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
    const monthEnd = new Date(Date.UTC(y, m, 1, 0, 0, 0));
    const userR = await req.db.query('SELECT id, full_name, department, avatar_url, email FROM profiles WHERE id = $1', [userId]);
    const userP = userR.rows[0];
    if (!userP) return res.status(404).json({ error: 'User not found' });
    const logsR = await req.db.query(
      'SELECT id, clock_in, clock_out, notes FROM time_logs WHERE user_id = $1 AND clock_in >= $2 AND clock_in < $3',
      [userId, iso(monthStart), iso(monthEnd)]
    );
    const logs = logsR.rows || [];
    const days = {};
    for (const row of logs) {
      const dayKey = row.clock_in.slice(0, 10);
      const secs = row.clock_out ? secondsBetween(row.clock_in, row.clock_out) : 0;
      if (!days[dayKey]) days[dayKey] = { date: dayKey, seconds: 0, entries: [] };
      days[dayKey].seconds += secs;
      days[dayKey].entries.push(row);
    }
    const out = [];
    for (let d = new Date(monthStart); d < monthEnd; d = addDays(d, 1)) {
      const key = d.toISOString().slice(0, 10);
      out.push(days[key] || { date: key, seconds: 0, entries: [] });
    }
    const totalSeconds = out.reduce((s, day) => s + (day.seconds || 0), 0);
    res.json({ month: ym, user: userP, totalSeconds, days: out });
  } catch (e) {
    res.status(500).json({ error: e.message || 'failed' });
  }
});

module.exports = router;
