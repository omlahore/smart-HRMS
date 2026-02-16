const router = require('express').Router();
const auth = require('../middleware/auth');

/** List my time logs - always filtered to current user only (attendance logs only, no timeflow entries) */
router.get('/', auth, async (req, res) => {
  try {
    const uid = req.auth.profile.id;
    const result = await req.db.query(
      `SELECT id, user_id, clock_in, clock_out, total_hours, notes, plan_today, asana_updated, blockers, billable, extra, project_id, task_id, created_at
       FROM time_logs WHERE user_id = $1 AND project_id IS NULL ORDER BY clock_in DESC LIMIT 200`,
      [uid]
    );
    res.json(result.rows || []);
  } catch (e) {
    console.error('GET /api/time-logs error:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/** Log in (with daily questions) */
router.post('/', auth, async (req, res) => {
  try {
    const uid = req.auth.profile.id;
    const { clock_in, plan_today, asana_updated, blockers, gps_lat, gps_long, gps_accuracy, device_id } = req.body || {};
    if (!clock_in) return res.status(400).json({ error: 'clock_in is required' });

    console.log('GPS Data:', { gps_lat, gps_long, gps_accuracy, device_id });

    const openResult = await req.db.query(
      'SELECT id FROM time_logs WHERE user_id = $1 AND clock_out IS NULL LIMIT 1',
      [uid]
    );
    if (openResult.rows.length > 0) return res.status(409).json({ error: 'Open shift already exists' });

    const clockInDate = new Date(clock_in);
    const todayStart = new Date(clockInDate);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(clockInDate);
    todayEnd.setHours(23, 59, 59, 999);

    const todayResult = await req.db.query(
      `SELECT id FROM time_logs WHERE user_id = $1 AND project_id IS NULL AND task_id IS NULL
       AND clock_in >= $2 AND clock_in <= $3 LIMIT 1`,
      [uid, todayStart.toISOString(), todayEnd.toISOString()]
    );
    if (todayResult.rows.length > 0) {
      return res.status(409).json({ error: 'You have already logged in today. Only one login per day is allowed.' });
    }

    const insertResult = await req.db.query(
      `INSERT INTO time_logs (user_id, clock_in, notes, plan_today, asana_updated, blockers, project_id, task_id, billable, extra, gps_lat, gps_long, gps_accuracy, device_id)
       VALUES ($1, $2, null, $3, $4, $5, null, null, false, false, $6, $7, $8, $9)
       RETURNING id, user_id, clock_in, clock_out, total_hours, notes, plan_today, asana_updated, blockers, billable, extra, project_id, task_id, gps_lat, gps_long, gps_accuracy, device_id, created_at`,
      [uid, clock_in, plan_today || null, typeof asana_updated === 'boolean' ? asana_updated : null, blockers || null, gps_lat ?? null, gps_long ?? null, gps_accuracy ?? null, device_id || null]
    );
    const data = insertResult.rows[0];
    if (!data) return res.status(500).json({ error: 'Log-in succeeded but no data returned' });

    let latePunchInfo = null;
    try {
      const ci = new Date(clock_in);
      const hour = ci.getHours();
      const isAdmin = req.auth.profile?.role === 'admin';

      if (hour >= 12 && !isAdmin) {
        const deductionAmount = 0.5;
        latePunchInfo = { pl_deduction: deductionAmount, message: `Check-in after 12:00 PM – ${deductionAmount} Paid Leave will be deducted.` };

        const year = ci.getFullYear();
        const todayISO = ci.toISOString().slice(0, 10);

        const existingDeduction = await req.db.query(
          `SELECT id FROM leave_requests WHERE user_id = $1 AND start_date = $2 AND leave_type = 'vacation' AND status = 'approved' AND reason LIKE '%Late login%'`,
          [uid, todayISO]
        );

        if (existingDeduction.rows.length === 0) {
          await req.db.query(
            `INSERT INTO leave_requests (user_id, leave_type, start_date, end_date, total_days, leave_duration_type, reason, status, approved_by, approved_at)
             VALUES ($1, 'vacation', $2, $2, $3, 'half_day', 'Late login deduction (logged in after 12:00 PM)', 'approved', $1, $4)`,
            [uid, todayISO, deductionAmount, new Date().toISOString()]
          );

          const balanceResult = await req.db.query(
            'SELECT * FROM leave_balances WHERE user_id = $1 AND year = $2',
            [uid, year]
          );
          const base = balanceResult.rows[0] || { pl_used: 0 };
          const newPlUsed = (parseFloat(base.pl_used) || 0) + deductionAmount;

          if (balanceResult.rows.length > 0) {
            await req.db.query('UPDATE leave_balances SET pl_used = $1 WHERE user_id = $2 AND year = $3', [newPlUsed, uid, year]);
          } else {
            await req.db.query(
              'INSERT INTO leave_balances (user_id, year, pl_entitled, pl_carried_forward, pl_used) VALUES ($1, $2, 24, 0, $3)',
              [uid, year, newPlUsed]
            );
          }
        }
      }
    } catch (e) { /* ignore */ }

    res.status(201).json({ ...data, late_punch: latePunchInfo });
  } catch (e) {
    console.error('POST /api/time-logs error:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/** Log out */
router.patch('/:id/clockout', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const uid = req.auth.profile.id;
    const { clock_out, billable, extra } = req.body || {};
    if (!clock_out) return res.status(400).json({ error: 'clock_out is required' });

    const isStaff = ['admin', 'hr', 'manager'].includes(req.auth.profile.role || '');
    const checkResult = await req.db.query(
      'SELECT id, user_id FROM time_logs WHERE id = $1' + (isStaff ? '' : ' AND user_id = $2'),
      isStaff ? [id] : [id, uid]
    );
    if (checkResult.rows.length === 0) return res.status(404).json({ error: 'Time log not found' });

    const updates = ['clock_out = $1'];
    const params = [clock_out];
    let idx = 2;
    if (typeof billable === 'boolean') { updates.push(`billable = $${idx++}`); params.push(billable); }
    if (typeof extra === 'boolean') { updates.push(`extra = $${idx++}`); params.push(extra); }
    params.push(id);
    const updateResult = await req.db.query(
      `UPDATE time_logs SET ${updates.join(', ')} WHERE id = $${params.length}
       RETURNING id, user_id, clock_in, clock_out, total_hours, notes, plan_today, asana_updated, blockers, billable, extra, project_id, task_id, created_at`,
      params
    );
    const data = updateResult.rows[0];
    if (!data) return res.status(500).json({ error: 'Log-out succeeded but no data returned' });
    res.json(data);
  } catch (e) {
    console.error('PATCH /api/time-logs/:id/clockout error:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/** Get timeflow entries for a specific user (admin only) */
router.get('/timeflow/user/:userId', auth, async (req, res) => {
  if (!['admin', 'hr', 'manager'].includes(req.auth.profile.role || '')) {
    return res.status(403).json({ error: 'Access denied. Admin, HR, or Manager role required.' });
  }
  const targetUserId = req.params.userId;
  let targetDate = new Date(req.query.date || Date.now());
  targetDate.setHours(0, 0, 0, 0);
  const nextDay = new Date(targetDate);
  nextDay.setDate(nextDay.getDate() + 1);

  try {
    const result = await req.db.query(
      `SELECT tl.id, tl.user_id, tl.clock_in, tl.clock_out, tl.total_hours, tl.notes, tl.plan_today,
        tl.asana_updated, tl.blockers, tl.billable, tl.extra, tl.extra_billing_reason, tl.reason,
        tl.project_id, tl.task_id, tl.created_at,
        p.id AS p_id, p.name AS p_name, p.color AS p_color, p.client_id AS p_client_id,
        c.id AS c_id, c.company_name AS c_company_name
       FROM time_logs tl
       LEFT JOIN projects p ON tl.project_id = p.id
       LEFT JOIN clients c ON p.client_id = c.id
       WHERE tl.user_id = $1 AND tl.clock_in >= $2 AND tl.clock_in < $3
       ORDER BY tl.clock_in DESC`,
      [targetUserId, targetDate.toISOString(), nextDay.toISOString()]
    );

    const filteredData = result.rows.filter((r) => {
      if (r.task_id) return false;
      if (r.asana_updated !== null && r.asana_updated !== undefined) return false;
      if (r.blockers !== null && r.blockers !== undefined && (r.blockers || '').trim() !== '') return false;
      return true;
    }).map((r) => {
      const entry = {
        id: r.id, user_id: r.user_id, clock_in: r.clock_in, clock_out: r.clock_out, total_hours: r.total_hours,
        notes: r.notes, plan_today: r.plan_today, asana_updated: r.asana_updated, blockers: r.blockers,
        billable: r.billable, extra: r.extra, extra_billing_reason: r.extra_billing_reason, reason: r.reason,
        project_id: r.project_id, task_id: r.task_id, created_at: r.created_at,
      };
      if (r.p_id) {
        entry.projects = { id: r.p_id, name: r.p_name, color: r.p_color, client_id: r.p_client_id };
        if (r.c_id) entry.projects.clients = { id: r.c_id, company_name: r.c_company_name };
      }
      return entry;
    });

    res.json(filteredData);
  } catch (e) {
    console.error('GET /api/time-logs/timeflow/user/:userId error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/** Get today's timeflow entries (separate from main attendance log) */
router.get('/timeflow/today', auth, async (req, res) => {
  const uid = req.auth.profile.id;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  try {
    const result = await req.db.query(
      `SELECT tl.id, tl.user_id, tl.clock_in, tl.clock_out, tl.total_hours, tl.notes, tl.plan_today,
        tl.asana_updated, tl.blockers, tl.billable, tl.extra, tl.extra_billing_reason, tl.reason,
        tl.project_id, tl.task_id, tl.created_at,
        p.id AS p_id, p.name AS p_name, p.color AS p_color, p.client_id AS p_client_id,
        c.id AS c_id, c.company_name AS c_company_name
       FROM time_logs tl
       LEFT JOIN projects p ON tl.project_id = p.id
       LEFT JOIN clients c ON p.client_id = c.id
       WHERE tl.user_id = $1 AND tl.clock_in >= $2 AND tl.clock_in < $3 AND tl.task_id IS NULL
       ORDER BY tl.clock_in DESC`,
      [uid, today.toISOString(), tomorrow.toISOString()]
    );

    const filteredData = result.rows.filter((r) => {
      const hasLoginFields = (r.asana_updated !== null && r.asana_updated !== undefined) ||
        (r.blockers !== null && r.blockers !== undefined);
      return !hasLoginFields;
    }).map((r) => {
      const entry = {
        id: r.id, user_id: r.user_id, clock_in: r.clock_in, clock_out: r.clock_out, total_hours: r.total_hours,
        notes: r.notes, plan_today: r.plan_today, asana_updated: r.asana_updated, blockers: r.blockers,
        billable: r.billable, extra: r.extra, extra_billing_reason: r.extra_billing_reason, reason: r.reason,
        project_id: r.project_id, task_id: r.task_id, created_at: r.created_at,
      };
      if (r.p_id) {
        entry.projects = { id: r.p_id, name: r.p_name, color: r.p_color, client_id: r.p_client_id };
        if (r.c_id) entry.projects.clients = { id: r.c_id, company_name: r.c_company_name };
      }
      return entry;
    });

    const seen = new Set();
    const uniqueData = filteredData.filter((e) => { if (seen.has(e.id)) return false; seen.add(e.id); return true; });
    res.json(uniqueData);
  } catch (e) {
    console.error('GET /api/time-logs/timeflow/today error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/** Create a timeflow entry */
router.post('/timeflow', auth, async (req, res) => {
  const uid = req.auth.profile.id;
  const { clock_in, clock_out, notes, project_id, task_id, billable, extra, description, extra_billing_reason, reason } = req.body || {};

  if (!clock_in) return res.status(400).json({ error: 'clock_in is required' });
  if (billable === true && (!extra_billing_reason || !extra_billing_reason.trim())) {
    return res.status(400).json({ error: 'Reason for Extra Billing is required when Billables is enabled' });
  }

  try {
    let total_hours = null;
    if (clock_out && clock_in) {
      const start = new Date(clock_in);
      const end = new Date(clock_out);
      total_hours = Math.max(0, (end.getTime() - start.getTime()) / (1000 * 60 * 60));
    }

    const insertResult = await req.db.query(
      `INSERT INTO time_logs (user_id, clock_in, clock_out, notes, plan_today, project_id, task_id, billable, extra, extra_billing_reason, reason, total_hours)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING id, user_id, clock_in, clock_out, total_hours, notes, plan_today, billable, extra, extra_billing_reason, reason, project_id, task_id, created_at`,
      [uid, clock_in, clock_out || null, notes || null, description || null, project_id || null, task_id || null,
        typeof billable === 'boolean' ? billable : false, typeof extra === 'boolean' ? extra : false,
        billable ? (extra_billing_reason?.trim() || null) : null, reason?.trim() || null, total_hours]
    );
    const row = insertResult.rows[0];

    if (project_id) {
      const projResult = await req.db.query(
        `SELECT p.id, p.name, p.color, p.client_id, c.id AS c_id, c.company_name
         FROM projects p LEFT JOIN clients c ON p.client_id = c.id WHERE p.id = $1`,
        [project_id]
      );
      if (projResult.rows[0]) {
        const p = projResult.rows[0];
        row.projects = { id: p.id, name: p.name, color: p.color, client_id: p.client_id };
        if (p.c_id) row.projects.clients = { id: p.c_id, company_name: p.company_name };
      }
    }
    res.status(201).json(row);
  } catch (e) {
    console.error('POST /api/time-logs/timeflow error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/** Update a timeflow entry */
router.patch('/timeflow/:id', auth, async (req, res) => {
  const { id } = req.params;
  const uid = req.auth.profile.id;
  const { clock_in, clock_out, notes, project_id, task_id, billable, extra, description, total_hours, extra_billing_reason } = req.body || {};

  try {
    const existingResult = await req.db.query(
      'SELECT id, user_id, clock_in, clock_out, total_hours, billable, extra_billing_reason FROM time_logs WHERE id = $1 AND user_id = $2',
      [id, uid]
    );
    if (existingResult.rows.length === 0) return res.status(404).json({ error: 'Timeflow entry not found' });
    const existing = existingResult.rows[0];

    const finalBillable = typeof billable === 'boolean' ? billable : existing.billable;
    if (finalBillable === true) {
      if (extra_billing_reason !== undefined && (!extra_billing_reason || !extra_billing_reason.trim())) {
        return res.status(400).json({ error: 'Reason for Extra Billing is required when Billables is enabled' });
      }
      if (billable === true && extra_billing_reason === undefined && (!existing.extra_billing_reason || !existing.extra_billing_reason.trim())) {
        return res.status(400).json({ error: 'Reason for Extra Billing is required when Billables is enabled' });
      }
    }

    const { buildUpdateSet } = require('../lib/db-helpers');
    const updateData = {};
    if (clock_in !== undefined) updateData.clock_in = clock_in;
    if (clock_out !== undefined) updateData.clock_out = clock_out;
    if (notes !== undefined) updateData.notes = notes || null;
    if (project_id !== undefined) updateData.project_id = project_id || null;
    if (task_id !== undefined) updateData.task_id = task_id || null;
    if (typeof billable === 'boolean') updateData.billable = billable;
    if (typeof extra === 'boolean') updateData.extra = extra;
    if (description !== undefined) updateData.plan_today = description || null;
    if (extra_billing_reason !== undefined) {
      updateData.extra_billing_reason = finalBillable ? (extra_billing_reason?.trim() || null) : null;
    } else if (typeof billable === 'boolean' && !billable) updateData.extra_billing_reason = null;

    const finalClockIn = clock_in !== undefined ? clock_in : existing.clock_in;
    const finalClockOut = clock_out !== undefined ? clock_out : (existing.clock_out || null);
    if (total_hours !== undefined) {
      updateData.total_hours = total_hours;
    } else if (finalClockOut && finalClockIn) {
      const start = new Date(finalClockIn);
      const end = new Date(finalClockOut);
      updateData.total_hours = Math.max(0, (end.getTime() - start.getTime()) / (1000 * 60 * 60));
    } else if (clock_out !== undefined && finalClockOut === null && existing.total_hours != null) {
      updateData.total_hours = existing.total_hours;
    }

    const { setClause, values } = buildUpdateSet(updateData);
    if (!setClause) return res.status(400).json({ error: 'No updates provided' });
    const updateResult = await req.db.query(
      `UPDATE time_logs SET ${setClause} WHERE id = $${values.length + 1} AND user_id = $${values.length + 2} RETURNING *`,
      [...values, id, uid]
    );
    const row = updateResult.rows[0];
    if (!row) return res.status(404).json({ error: 'Timeflow entry not found' });

    if (row.project_id) {
      const projResult = await req.db.query(
        `SELECT p.id, p.name, p.color, p.client_id, c.id AS c_id, c.company_name FROM projects p LEFT JOIN clients c ON p.client_id = c.id WHERE p.id = $1`,
        [row.project_id]
      );
      if (projResult.rows[0]) {
        const p = projResult.rows[0];
        row.projects = { id: p.id, name: p.name, color: p.color, client_id: p.client_id };
        if (p.c_id) row.projects.clients = { id: p.c_id, company_name: p.company_name };
      }
    }
    res.json(row);
  } catch (e) {
    console.error('PATCH /api/time-logs/timeflow/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/** Get today's task entries */
router.get('/tasks/today', auth, async (req, res) => {
  const uid = req.auth.profile.id;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  try {
    const result = await req.db.query(
      `SELECT tl.id, tl.user_id, tl.clock_in, tl.clock_out, tl.total_hours, tl.notes, tl.plan_today,
        tl.billable, tl.extra, tl.project_id, tl.task_id, tl.created_at,
        t.id AS t_id, t.title AS t_title, t.status AS t_status, t.priority AS t_priority,
        p.id AS p_id, p.name AS p_name, p.color AS p_color, p.client_id AS p_client_id,
        c.id AS c_id, c.company_name AS c_company_name
       FROM time_logs tl
       LEFT JOIN tasks t ON tl.task_id = t.id
       LEFT JOIN projects p ON tl.project_id = p.id
       LEFT JOIN clients c ON p.client_id = c.id
       WHERE tl.user_id = $1 AND tl.clock_in >= $2 AND tl.clock_in < $3 AND tl.task_id IS NOT NULL
       ORDER BY tl.clock_in DESC`,
      [uid, today.toISOString(), tomorrow.toISOString()]
    );
    const data = result.rows.map((r) => {
      const entry = {
        id: r.id, user_id: r.user_id, clock_in: r.clock_in, clock_out: r.clock_out, total_hours: r.total_hours,
        notes: r.notes, plan_today: r.plan_today, billable: r.billable, extra: r.extra,
        project_id: r.project_id, task_id: r.task_id, created_at: r.created_at,
      };
      if (r.t_id) entry.tasks = { id: r.t_id, title: r.t_title, status: r.t_status, priority: r.t_priority };
      if (r.p_id) {
        entry.projects = { id: r.p_id, name: r.p_name, color: r.p_color, client_id: r.p_client_id };
        if (r.c_id) entry.projects.clients = { id: r.c_id, company_name: r.c_company_name };
      }
      return entry;
    });
    res.json(data);
  } catch (e) {
    console.error('GET /api/time-logs/tasks/today error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/** Delete a timeflow entry or task entry */
router.delete('/timeflow/:id', auth, async (req, res) => {
  const { id } = req.params;
  const uid = req.auth.profile.id;

  try {
    const existingResult = await req.db.query(
      'SELECT id, user_id, task_id, project_id FROM time_logs WHERE id = $1 AND user_id = $2',
      [id, uid]
    );
    if (existingResult.rows.length === 0) return res.status(404).json({ error: 'Entry not found' });
    const existing = existingResult.rows[0];
    if (!existing.project_id && !existing.task_id) {
      return res.status(403).json({ error: 'Cannot delete attendance log entries. Use the log-out feature instead.' });
    }
    await req.db.query('DELETE FROM time_logs WHERE id = $1 AND user_id = $2', [id, uid]);
    res.sendStatus(204);
  } catch (e) {
    console.error('DELETE /api/time-logs/timeflow/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/** Combined clock-out with timeflow and attendance */
router.post('/clockout-complete', auth, async (req, res) => {
  const uid = req.auth.profile.id;
  const {
    time_log_id, // The main attendance log ID
    clock_out,
    plan_today,
    asana_updated,
    blockers,
    notes,
    timeflow_entries, // Array of timeflow entries to update/create
  } = req.body || {};

  if (!time_log_id || !clock_out) {
    return res.status(400).json({ error: 'time_log_id and clock_out are required' });
  }

  try {
    const checkResult = await req.db.query('SELECT id, user_id FROM time_logs WHERE id = $1 AND user_id = $2', [time_log_id, uid]);
    if (checkResult.rows.length === 0) return res.status(404).json({ error: 'Time log not found' });

    const updateResult = await req.db.query(
      `UPDATE time_logs SET clock_out = $1, plan_today = $2, asana_updated = $3, blockers = $4, notes = $5
       WHERE id = $6 RETURNING id, user_id, clock_in, clock_out, total_hours, notes, plan_today, asana_updated, blockers, billable, extra, project_id, task_id, created_at`,
      [clock_out, plan_today || null, typeof asana_updated === 'boolean' ? asana_updated : null, blockers || null, notes || null, time_log_id]
    );
    const updatedLog = updateResult.rows[0];
    if (!updatedLog) return res.status(500).json({ error: 'Failed to update attendance' });

    // Process timeflow entries if provided
    const processedEntries = [];
    if (Array.isArray(timeflow_entries) && timeflow_entries.length > 0) {
      for (const entry of timeflow_entries) {
        const {
          id, // If exists, update; otherwise create
          clock_in,
          clock_out: entry_clock_out,
          notes: entry_notes,
          project_id,
          task_id,
          billable,
          extra,
          description,
          extra_billing_reason: entry_extra_billing_reason,
        } = entry;

        // Never treat the attendance log as a timeflow entry
        if (id === time_log_id) continue;

        if (id) {
          // Update existing entry
          const entryUpdate = {};
          if (entry_clock_out !== undefined) {
            entryUpdate.clock_out = entry_clock_out;
            // Only calculate total_hours when both clock_in and entry_clock_out are non-null
            if (clock_in && entry_clock_out) {
              const start = new Date(clock_in);
              const end = new Date(entry_clock_out);
              const diffMs = end.getTime() - start.getTime();
              entryUpdate.total_hours = Math.max(0, diffMs / (1000 * 60 * 60));
            }
          }
          if (entry_notes !== undefined) entryUpdate.notes = entry_notes || null;
          if (project_id !== undefined) entryUpdate.project_id = project_id || null;
          if (task_id !== undefined) entryUpdate.task_id = task_id || null;
          if (typeof billable === 'boolean') {
            entryUpdate.billable = billable;
            // If setting billable to true, require extra_billing_reason
            if (billable) {
              const reasonToUse = entry_extra_billing_reason !== undefined ? entry_extra_billing_reason : null;
              if (!reasonToUse || !reasonToUse.trim()) {
                return res.status(400).json({ error: 'Reason for Extra Billing is required when Billables is enabled' });
              }
              entryUpdate.extra_billing_reason = reasonToUse.trim();
            } else {
              entryUpdate.extra_billing_reason = null;
            }
          }
          if (entry_extra_billing_reason !== undefined) {
            entryUpdate.extra_billing_reason = billable !== false ? (entry_extra_billing_reason?.trim() || null) : null;
          }
          if (typeof extra === 'boolean') entryUpdate.extra = extra;
          if (description !== undefined) entryUpdate.plan_today = description || null;

          const { buildUpdateSet } = require('../lib/db-helpers');
          const { setClause, values } = buildUpdateSet(entryUpdate);
          if (setClause) {
            const updateEntryResult = await req.db.query(
              `UPDATE time_logs SET ${setClause} WHERE id = $${values.length + 1} AND user_id = $${values.length + 2}
               RETURNING id, user_id, clock_in, clock_out, total_hours, notes, plan_today, billable, extra, extra_billing_reason, project_id, task_id, created_at`,
              [...values, id, uid]
            );
            if (updateEntryResult.rows[0]) processedEntries.push(updateEntryResult.rows[0]);
          }
        } else if (clock_in) {
          const entryBillable = typeof billable === 'boolean' ? billable : false;
          const entryExtra = typeof extra === 'boolean' ? extra : false;
          const entryExtraReason = entryBillable ? (entry_extra_billing_reason?.trim() || null) : null;
          if (entryBillable && (!entryExtraReason || !entryExtraReason.trim())) {
            return res.status(400).json({ error: 'Reason for Extra Billing is required when Billables is enabled' });
          }
          let total = null;
          if (entry_clock_out && clock_in) {
            const start = new Date(clock_in);
            const end = new Date(entry_clock_out);
            total = Math.max(0, (end.getTime() - start.getTime()) / (1000 * 60 * 60));
          }
          const createResult = await req.db.query(
            `INSERT INTO time_logs (user_id, clock_in, clock_out, notes, project_id, task_id, billable, extra, plan_today, extra_billing_reason, total_hours)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
             RETURNING id, user_id, clock_in, clock_out, total_hours, notes, plan_today, billable, extra, extra_billing_reason, project_id, task_id, created_at`,
            [uid, clock_in, entry_clock_out || null, entry_notes || null, project_id || null, task_id || null, entryBillable, entryExtra, description || null, entryExtraReason, total]
          );
          if (createResult.rows[0]) processedEntries.push(createResult.rows[0]);
        }
      }
    }

    res.json({
      attendance: updatedLog,
      timeflow_entries: processedEntries,
    });
  } catch (e) {
    console.error('POST /api/time-logs/clockout-complete error', e);
    console.error('Error details:', {
      message: e?.message,
      stack: e?.stack,
      name: e?.name,
    });
    res.status(500).json({ error: e?.message || 'Server error' });
  }
});

module.exports = router;
