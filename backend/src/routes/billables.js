const router = require('express').Router();
const auth = require('../middleware/auth');
const { buildUpdateSet } = require('../lib/db-helpers');

function canAccessBillables(actor) {
  const role = actor?.role || 'employee';
  const isFounder = actor?.email?.toLowerCase().includes('founder') || role === 'admin';
  const isAccounts = actor?.department?.toLowerCase().includes('account') || false;
  const isManager = ['admin', 'hr', 'manager'].includes(role);
  return isFounder || isAccounts || isManager;
}

router.get('/', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    if (!canAccessBillables(actor)) return res.status(403).json({ error: 'Access denied. Only founders, accounts team, and managers can view billables.' });
    const { client_id, project_id, start_date, end_date, month, user_id, extra_only } = req.query;
    let q = `SELECT t.id, t.user_id, t.clock_in, t.clock_out, t.total_hours, t.billable, t.extra, t.extra_billing_reason, t.billing_status, t.waive_note, t.project_id, t.task_id, t.notes, t.plan_today, t.created_at,
             p.id as proj_id, p.name as proj_name, p.color, p.client_id as proj_client_id,
             c.id as client_id_ref, c.company_name,
             tk.id as task_id_ref, tk.title as task_title, tk.billable as task_billable,
             prof.id as profile_id, prof.full_name, prof.email
             FROM time_logs t
             LEFT JOIN projects p ON p.id = t.project_id
             LEFT JOIN clients c ON c.id = p.client_id
             LEFT JOIN tasks tk ON tk.id = t.task_id
             LEFT JOIN profiles prof ON prof.id = t.user_id
             WHERE t.billable = true AND t.clock_out IS NOT NULL`;
    const params = [];
    let idx = 1;
    if (project_id) { q += ` AND t.project_id = $${idx}`; params.push(project_id); idx++; }
    if (user_id) { q += ` AND t.user_id = $${idx}`; params.push(user_id); idx++; }
    if (start_date) { q += ` AND t.clock_in >= $${idx}`; params.push(start_date); idx++; }
    if (end_date) { q += ` AND t.clock_out <= $${idx}`; params.push(end_date); idx++; }
    if (month) { q += ` AND t.clock_in >= $${idx} AND t.clock_in <= $${idx + 1}`; params.push(`${month}-01`, `${month}-31`); idx += 2; }
    if (extra_only === 'true') { q += ` AND t.extra = true`; }
    q += ' ORDER BY t.clock_in DESC';
    const r = await req.db.query(q, params);
    let billableEntries = (r.rows || []).map((row) => ({
      id: row.id,
      user_id: row.user_id,
      clock_in: row.clock_in,
      clock_out: row.clock_out,
      total_hours: row.total_hours,
      billable: row.billable,
      extra: row.extra,
      extra_billing_reason: row.extra_billing_reason,
      billing_status: row.billing_status,
      waive_note: row.waive_note,
      project_id: row.project_id,
      task_id: row.task_id,
      notes: row.notes,
      plan_today: row.plan_today,
      created_at: row.created_at,
      projects: row.proj_id ? { id: row.proj_id, name: row.proj_name, color: row.color, client_id: row.proj_client_id, clients: row.client_id_ref ? { id: row.client_id_ref, company_name: row.company_name } : null } : null,
      tasks: row.task_id_ref ? { id: row.task_id_ref, title: row.task_title, billable: row.task_billable } : null,
      profiles: row.profile_id ? { id: row.profile_id, full_name: row.full_name, email: row.email } : null,
    }));
    if (client_id) billableEntries = billableEntries.filter((e) => e.projects?.clients?.id === client_id);

    let billableExpenses = [];
    try {
      let expQ = `SELECT e.id, e.user_id, e.expense_date, e.category, e.amount, e.description, e.proof_url, e.billable, e.client_id, e.level1_status, e.created_at,
                  prof.id as pid, prof.full_name, prof.email, c.id as cid, c.company_name
                  FROM expenses e
                  LEFT JOIN profiles prof ON prof.id = e.user_id
                  LEFT JOIN clients c ON c.id = e.client_id
                  WHERE e.billable = true AND e.level1_status = 'approved'`;
      const expParams = [];
      let expIdx = 1;
      if (user_id) { expQ += ` AND e.user_id = $${expIdx}`; expParams.push(user_id); expIdx++; }
      if (start_date) { expQ += ` AND e.expense_date >= $${expIdx}`; expParams.push(start_date); expIdx++; }
      if (end_date) { expQ += ` AND e.expense_date <= $${expIdx}`; expParams.push(end_date); expIdx++; }
      if (month) { expQ += ` AND e.expense_date >= $${expIdx} AND e.expense_date <= $${expIdx + 1}`; expParams.push(`${month}-01`, `${month}-31`); expIdx += 2; }
      if (client_id) { expQ += ` AND e.client_id = $${expIdx}`; expParams.push(client_id); expIdx++; }
      expQ += ' ORDER BY e.expense_date DESC';
      const expR = await req.db.query(expQ, expParams);
      billableExpenses = (expR.rows || []).map((exp) => ({
        ...exp,
        type: 'expense',
        clock_in: exp.expense_date,
        clock_out: exp.expense_date,
        total_hours: 0,
        extra: false,
        extra_billing_reason: null,
        billing_status: 'pending',
        waive_note: null,
        project_id: null,
        task_id: null,
        notes: exp.description,
        plan_today: exp.description,
        projects: exp.client_id ? { id: exp.client_id, name: null, color: null, client_id: exp.client_id, clients: { id: exp.cid, company_name: exp.company_name } } : null,
        tasks: null,
        profiles: exp.user_id ? { id: exp.pid, full_name: exp.full_name, email: exp.email } : null,
      }));
    } catch (_) {}

    const allBillables = [...billableEntries, ...billableExpenses].sort((a, b) => new Date(b.clock_in || b.expense_date).getTime() - new Date(a.clock_in || a.expense_date).getTime());
    res.json(allBillables);
  } catch (e) {
    console.error('GET /api/billables error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    if (!canAccessBillables(actor)) return res.status(403).json({ error: 'Access denied' });
    const { id } = req.params;
    const { billable, extra } = req.body || {};
    const fetchR = await req.db.query('SELECT user_id, billable, extra FROM time_logs WHERE id = $1', [id]);
    const timeLog = fetchR.rows[0];
    if (!timeLog) return res.status(404).json({ error: 'Time log not found' });
    const patch = {};
    if (typeof billable === 'boolean') patch.billable = billable;
    if (typeof extra === 'boolean') patch.extra = extra;
    if (!Object.keys(patch).length) return res.status(400).json({ error: 'No fields to update' });
    const { setClause, values } = buildUpdateSet(patch, 1);
    const r = await req.db.query(`UPDATE time_logs SET ${setClause} WHERE id = $${values.length + 1} RETURNING id, billable, extra`, [...values, id]);
    res.json(r.rows[0]);
  } catch (e) {
    console.error('PATCH /api/billables/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id/status', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    if (!canAccessBillables(actor)) return res.status(403).json({ error: 'Access denied' });
    const { id } = req.params;
    const { action, waive_note } = req.body || {};
    const fetchR = await req.db.query('SELECT id, user_id, billable, billing_status FROM time_logs WHERE id = $1', [id]);
    const timeLog = fetchR.rows[0];
    if (!timeLog) return res.status(404).json({ error: 'Time log not found' });
    if (!timeLog.billable) return res.status(400).json({ error: 'Entry is not billable' });
    const patch = {};
    if (action === 'confirm') {
      patch.billing_status = 'approved_billed';
      patch.waive_note = null;
    } else if (action === 'waive') {
      if (!waive_note || !waive_note.trim()) return res.status(400).json({ error: 'Waive note is required when waiving billing' });
      patch.billing_status = 'waived';
      patch.waive_note = waive_note.trim();
    } else if (action === 'reject') {
      patch.billing_status = 'rejected';
      patch.billable = false;
      patch.extra_billing_reason = null;
      patch.waive_note = null;
    } else {
      return res.status(400).json({ error: 'Invalid action. Must be: confirm, waive, or reject' });
    }
    const { setClause, values } = buildUpdateSet(patch, 1);
    const r = await req.db.query(`UPDATE time_logs SET ${setClause} WHERE id = $${values.length + 1} RETURNING id, billable, extra, billing_status, waive_note, extra_billing_reason`, [...values, id]);
    res.json(r.rows[0]);
  } catch (e) {
    console.error('PATCH /api/billables/:id/status error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/report', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    if (!canAccessBillables(actor)) return res.status(403).json({ error: 'Access denied' });
    const { start_date, end_date, client_id, project_id } = req.query;
    let q = `SELECT t.project_id, t.billable, t.extra, t.clock_in, t.clock_out, t.task_id, tk.billable as task_billable,
             p.id as proj_id, p.name as proj_name, p.client_id as proj_client_id,
             c.id as client_id_ref, c.company_name
             FROM time_logs t
             LEFT JOIN projects p ON p.id = t.project_id
             LEFT JOIN clients c ON c.id = p.client_id
             LEFT JOIN tasks tk ON tk.id = t.task_id
             WHERE t.clock_out IS NOT NULL`;
    const params = [];
    let idx = 1;
    if (start_date) { q += ` AND t.clock_in >= $${idx}`; params.push(start_date); idx++; }
    if (end_date) { q += ` AND t.clock_out <= $${idx}`; params.push(end_date); idx++; }
    if (project_id) { q += ` AND t.project_id = $${idx}`; params.push(project_id); idx++; }
    const r = await req.db.query(q, params);
    const logs = r.rows || [];
    const billableLogs = logs.filter((log) => log.billable === true || (log.task_id && log.task_billable === true));
    let filteredLogs = billableLogs;
    if (client_id) filteredLogs = billableLogs.filter((l) => l.client_id_ref === client_id);
    const aggregated = {};
    for (const log of filteredLogs) {
      const clientId = log.client_id_ref || 'unassigned';
      const clientName = log.company_name || 'Unassigned';
      const projectId = log.project_id || 'unassigned';
      const projectName = log.proj_name || 'Unassigned';
      const key = `${clientId}-${projectId}-${log.extra ? 'extra' : 'billable'}`;
      if (!aggregated[key]) {
        aggregated[key] = { client_id: clientId, client_name: clientName, project_id: projectId, project_name: projectName, is_extra: log.extra, total_hours: 0, entry_count: 0 };
      }
      const hours = log.clock_out && log.clock_in ? (new Date(log.clock_out).getTime() - new Date(log.clock_in).getTime()) / (1000 * 60 * 60) : 0;
      aggregated[key].total_hours += hours;
      aggregated[key].entry_count += 1;
    }
    res.json(Object.values(aggregated));
  } catch (e) {
    console.error('GET /api/billables/report error', e);
    res.status(500).json({ error: e.message || 'Server error' });
  }
});

router.get('/export', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    if (!canAccessBillables(actor)) return res.status(403).json({ error: 'Access denied' });
    const reportReq = await fetch(`${req.protocol}://${req.get('host')}/api/billables/report?${new URLSearchParams(req.query).toString()}`, {
      headers: { Authorization: req.headers.authorization },
    });
    if (!reportReq.ok) return res.status(reportReq.status).json({ error: 'Failed to generate report' });
    const data = await reportReq.json();
    const headers = ['Client', 'Project', 'Type', 'Total Hours', 'Entry Count'];
    const rows = data.map((item) => [
      item.client_name || 'Unassigned',
      item.project_name || 'Unassigned',
      item.is_extra ? 'Extra' : 'Billable',
      item.total_hours?.toFixed(2) || '0.00',
      item.entry_count || 0,
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.map((cell) => `"${cell}"`).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="billables-${new Date().toISOString().split('T')[0]}.csv"`);
    res.send(csv);
  } catch (e) {
    console.error('GET /api/billables/export error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
