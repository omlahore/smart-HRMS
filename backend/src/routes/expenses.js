const router = require('express').Router();
const auth = require('../middleware/auth');
const { buildUpdateSet } = require('../lib/db-helpers');

async function fetchProfiles(query, ids) {
  if (!ids.length) return [];
  const placeholders = ids.map((_, i) => `$${i + 1}`).join(',');
  const r = await query(`SELECT id, full_name, email, reporting_manager_id FROM profiles WHERE id IN (${placeholders})`, ids);
  return r.rows || [];
}

async function fetchClients(query, ids) {
  if (!ids.length) return [];
  const placeholders = ids.map((_, i) => `$${i + 1}`).join(',');
  const r = await query(`SELECT id, company_name FROM clients WHERE id IN (${placeholders})`, ids);
  return r.rows || [];
}

async function fetchReviewers(query, ids) {
  if (!ids.length) return [];
  const placeholders = ids.map((_, i) => `$${i + 1}`).join(',');
  const r = await query(`SELECT id, full_name, email FROM profiles WHERE id IN (${placeholders})`, ids);
  return r.rows || [];
}

router.get('/', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    const { status, user_id } = req.query;
    const isStaff = ['admin', 'hr', 'manager'].includes(actor.role || 'employee');
    let sql = 'SELECT id, user_id, expense_date, category, amount, description, proof_url, billable, client_id, status, level1_status, level1_reviewed_by, level1_reviewed_at, level1_rejection_reason, level2_status, level2_reviewed_by, level2_reviewed_at, payout_notes, reviewed_by, reviewed_at, rejection_reason, created_at, updated_at FROM expenses WHERE 1=1';
    const params = [];
    let idx = 1;
    if (!isStaff) { sql += ` AND user_id = $${idx}`; params.push(actor.id); idx++; }
    else if (user_id) { sql += ` AND user_id = $${idx}`; params.push(user_id); idx++; }
    if (status) { sql += ` AND status = $${idx}`; params.push(status); idx++; }
    sql += ' ORDER BY created_at DESC';
    const r = await req.db.query(sql, params);
    const expenses = r.rows || [];
    if (!expenses.length) return res.json([]);
    const userIds = [...new Set(expenses.map((e) => e.user_id).filter(Boolean))];
    const clientIds = [...new Set(expenses.map((e) => e.client_id).filter(Boolean))];
    const reviewerIds = [...new Set([...expenses.map((e) => e.level1_reviewed_by), ...expenses.map((e) => e.level2_reviewed_by), ...expenses.map((e) => e.reviewed_by)].filter(Boolean))];
    const [profiles, clients, reviewers] = await Promise.all([
      fetchProfiles(req.db.query, userIds),
      fetchClients(req.db.query, clientIds),
      fetchReviewers(req.db.query, reviewerIds),
    ]);
    const profileMap = Object.fromEntries(profiles.map((p) => [p.id, p]));
    const clientMap = Object.fromEntries(clients.map((c) => [c.id, c]));
    const reviewerMap = Object.fromEntries(reviewers.map((r) => [r.id, r]));
    const enriched = expenses.map((e) => ({
      ...e,
      profiles: e.user_id ? profileMap[e.user_id] || null : null,
      clients: e.client_id ? clientMap[e.client_id] || null : null,
      level1_reviewers: e.level1_reviewed_by ? reviewerMap[e.level1_reviewed_by] || null : null,
      level2_reviewers: e.level2_reviewed_by ? reviewerMap[e.level2_reviewed_by] || null : null,
      reviewers: e.reviewed_by ? reviewerMap[e.reviewed_by] || null : null,
    }));
    res.json(enriched);
  } catch (e) {
    console.error('GET /api/expenses error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/pending-approval', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    const isAdmin = actor.role === 'admin';
    const isManager = actor.role === 'manager';
    if (!isAdmin && !isManager) return res.status(403).json({ error: 'Access denied' });
    let sql = "SELECT id, user_id, expense_date, category, amount, description, proof_url, billable, client_id, level1_status, created_at FROM expenses WHERE level1_status = 'pending'";
    const params = [];
    if (isManager && !isAdmin) {
      const reportsR = await req.db.query('SELECT id FROM profiles WHERE reporting_manager_id = $1 AND is_active = true', [actor.id]);
      const reportIds = (reportsR.rows || []).map((r) => r.id);
      if (!reportIds.length) return res.json([]);
      const placeholders = reportIds.map((_, i) => `$${i + 1}`).join(',');
      sql += ` AND user_id IN (${placeholders})`;
      params.push(...reportIds);
    }
    sql += ' ORDER BY created_at DESC';
    const r = await req.db.query(sql, params);
    const expenses = r.rows || [];
    if (!expenses.length) return res.json([]);
    const userIds = [...new Set(expenses.map((e) => e.user_id).filter(Boolean))];
    const clientIds = [...new Set(expenses.map((e) => e.client_id).filter(Boolean))];
    const [profiles, clients] = await Promise.all([fetchProfiles(req.db.query, userIds), fetchClients(req.db.query, clientIds)]);
    const profileMap = Object.fromEntries(profiles.map((p) => [p.id, p]));
    const clientMap = Object.fromEntries(clients.map((c) => [c.id, c]));
    const enriched = expenses.map((e) => ({
      ...e,
      profiles: e.user_id ? profileMap[e.user_id] || null : null,
      clients: e.client_id ? clientMap[e.client_id] || null : null,
    }));
    res.json(enriched);
  } catch (e) {
    console.error('GET /api/expenses/pending-approval error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/payout-queue', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    if (actor.role !== 'admin' && actor.role !== 'hr') return res.status(403).json({ error: 'Access denied. Only finance/admin can access payout queue.' });
    const r = await req.db.query(
      "SELECT id, user_id, expense_date, category, amount, description, proof_url, billable, client_id, level1_status, level1_reviewed_at, level1_reviewed_by, level2_status, level2_reviewed_at, payout_notes, created_at FROM expenses WHERE level1_status = 'approved' ORDER BY level1_reviewed_at DESC"
    );
    const expenses = r.rows || [];
    if (!expenses.length) return res.json([]);
    const userIds = [...new Set(expenses.map((e) => e.user_id).filter(Boolean))];
    const clientIds = [...new Set(expenses.map((e) => e.client_id).filter(Boolean))];
    const reviewerIds = [...new Set(expenses.map((e) => e.level1_reviewed_by).filter(Boolean))];
    const [profiles, clients, reviewers] = await Promise.all([
      fetchProfiles(req.db.query, userIds),
      fetchClients(req.db.query, clientIds),
      fetchReviewers(req.db.query, reviewerIds),
    ]);
    const profileMap = Object.fromEntries(profiles.map((p) => [p.id, p]));
    const clientMap = Object.fromEntries(clients.map((c) => [c.id, c]));
    const reviewerMap = Object.fromEntries(reviewers.map((r) => [r.id, r]));
    const enriched = expenses.map((e) => ({
      ...e,
      profiles: e.user_id ? profileMap[e.user_id] || null : null,
      clients: e.client_id ? clientMap[e.client_id] || null : null,
      level1_reviewers: e.level1_reviewed_by ? reviewerMap[e.level1_reviewed_by] || null : null,
    }));
    res.json(enriched);
  } catch (e) {
    console.error('GET /api/expenses/payout-queue error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/:id', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    const { id } = req.params;
    const isStaff = ['admin', 'hr', 'manager'].includes(actor.role || 'employee');
    const r = await req.db.query('SELECT id, user_id, expense_date, category, amount, description, proof_url, billable, client_id, status, reviewed_by, reviewed_at, rejection_reason, created_at, updated_at FROM expenses WHERE id = $1', [id]);
    const expense = r.rows[0];
    if (!expense) return res.status(404).json({ error: 'Expense not found' });
    if (!isStaff && expense.user_id !== actor.id) return res.status(403).json({ error: 'Access denied' });
    const [profile, client, reviewer] = await Promise.all([
      expense.user_id ? req.db.query('SELECT id, full_name, email FROM profiles WHERE id = $1', [expense.user_id]).then((x) => x.rows[0]) : null,
      expense.client_id ? req.db.query('SELECT id, company_name FROM clients WHERE id = $1', [expense.client_id]).then((x) => x.rows[0]) : null,
      expense.reviewed_by ? req.db.query('SELECT id, full_name, email FROM profiles WHERE id = $1', [expense.reviewed_by]).then((x) => x.rows[0]) : null,
    ]);
    res.json({ ...expense, profiles: profile || null, clients: client || null, reviewers: reviewer || null });
  } catch (e) {
    console.error('GET /api/expenses/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    const { expense_date, category, amount, description, proof_url, billable, client_id } = req.body || {};
    if (!expense_date) return res.status(400).json({ error: 'Expense date is required' });
    if (!category || !['Travel', 'Food', 'Software', 'Stationary', 'Other'].includes(category)) return res.status(400).json({ error: 'Valid category is required' });
    if (!amount || amount <= 0) return res.status(400).json({ error: 'Amount must be greater than 0' });
    if (!description || !description.trim()) return res.status(400).json({ error: 'Description is required' });
    if (!proof_url || !proof_url.trim()) return res.status(400).json({ error: 'Proof file is required' });
    if (billable === true && !client_id) return res.status(400).json({ error: 'Client is required when expense is billable' });
    const empR = await req.db.query('SELECT reporting_manager_id FROM profiles WHERE id = $1', [actor.id]);
    let level1_approver_id = empR.rows[0]?.reporting_manager_id;
    if (!level1_approver_id) {
      const adminR = await req.db.query("SELECT id FROM profiles WHERE role = 'admin' AND is_active = true LIMIT 1");
      level1_approver_id = adminR.rows[0]?.id;
    }
    const r = await req.db.query(
      `INSERT INTO expenses (user_id, expense_date, category, amount, description, proof_url, billable, client_id, status, level1_status, level2_status) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending_approval', 'pending', 'pending') RETURNING id, user_id, expense_date, category, amount, description, proof_url, billable, client_id, status, level1_status, level2_status, created_at`,
      [actor.id, expense_date, category, parseFloat(amount), description.trim(), proof_url.trim(), billable === true, billable === true ? client_id : null]
    );
    res.status(201).json(r.rows[0]);
  } catch (e) {
    console.error('POST /api/expenses error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    const { id } = req.params;
    const { expense_date, category, amount, description, proof_url, billable, client_id } = req.body || {};
    const fetchR = await req.db.query('SELECT id, user_id, level1_status FROM expenses WHERE id = $1', [id]);
    const expense = fetchR.rows[0];
    if (!expense) return res.status(404).json({ error: 'Expense not found' });
    if (expense.user_id !== actor.id) return res.status(403).json({ error: 'You can only edit your own expenses' });
    if (expense.level1_status !== 'pending') return res.status(400).json({ error: 'Cannot edit expense that has already been reviewed' });
    const patch = { updated_at: new Date().toISOString() };
    if (expense_date !== undefined) { if (!expense_date) return res.status(400).json({ error: 'Expense date is required' }); patch.expense_date = expense_date; }
    if (category !== undefined) { if (!['Travel', 'Food', 'Software', 'Stationary', 'Other'].includes(category)) return res.status(400).json({ error: 'Valid category is required' }); patch.category = category; }
    if (amount !== undefined) { if (!amount || amount <= 0) return res.status(400).json({ error: 'Amount must be greater than 0' }); patch.amount = parseFloat(amount); }
    if (description !== undefined) { if (!description || !description.trim()) return res.status(400).json({ error: 'Description is required' }); patch.description = description.trim(); }
    if (proof_url !== undefined) { if (!proof_url || !proof_url.trim()) return res.status(400).json({ error: 'Proof file is required' }); patch.proof_url = proof_url.trim(); }
    if (billable !== undefined) { patch.billable = billable === true; patch.client_id = billable === true ? client_id : null; } else if (client_id !== undefined) patch.client_id = client_id;
    const { setClause, values } = buildUpdateSet(patch, 1);
    if (!setClause) return res.status(400).json({ error: 'No fields to update' });
    const updR = await req.db.query(`UPDATE expenses SET ${setClause} WHERE id = $${values.length + 1} RETURNING id, user_id, expense_date, category, amount, description, proof_url, billable, client_id, status, level1_status, level2_status, created_at, updated_at`, [...values, id]);
    res.json(updR.rows[0]);
  } catch (e) {
    console.error('PATCH /api/expenses/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id/level1-approval', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    const isAdmin = actor.role === 'admin';
    const isManager = actor.role === 'manager';
    if (!isAdmin && !isManager) return res.status(403).json({ error: 'Access denied' });
    const { id } = req.params;
    const { action, rejection_reason } = req.body || {};
    if (!action || !['approve', 'reject'].includes(action)) return res.status(400).json({ error: 'Valid action (approve or reject) is required' });
    if (action === 'reject' && (!rejection_reason || !rejection_reason.trim())) return res.status(400).json({ error: 'Rejection reason is required when rejecting an expense' });
    const fetchR = await req.db.query('SELECT id, user_id, level1_status FROM expenses WHERE id = $1', [id]);
    const expense = fetchR.rows[0];
    if (!expense) return res.status(404).json({ error: 'Expense not found' });
    if (expense.level1_status !== 'pending') return res.status(400).json({ error: 'Expense has already been reviewed' });
    if (isManager && !isAdmin) {
      const empR = await req.db.query('SELECT id, reporting_manager_id FROM profiles WHERE id = $1', [expense.user_id]);
      if (empR.rows[0]?.reporting_manager_id !== actor.id) return res.status(403).json({ error: 'You can only approve expenses from your direct reports' });
    }
    const patch = {
      level1_status: action === 'approve' ? 'approved' : 'rejected',
      level1_reviewed_by: actor.id,
      level1_reviewed_at: new Date().toISOString(),
      level1_rejection_reason: action === 'reject' ? rejection_reason.trim() : null,
      status: action === 'approve' ? 'approved' : 'rejected',
    };
    const updR = await req.db.query(
      `UPDATE expenses SET level1_status = $1, level1_reviewed_by = $2, level1_reviewed_at = $3, level1_rejection_reason = $4, status = $5 WHERE id = $6 RETURNING id, level1_status, level1_reviewed_by, level1_reviewed_at, level1_rejection_reason`,
      [patch.level1_status, patch.level1_reviewed_by, patch.level1_reviewed_at, patch.level1_rejection_reason, patch.status, id]
    );
    const updated = updR.rows[0];
    let reviewer = null;
    if (updated?.level1_reviewed_by) {
      const revR = await req.db.query('SELECT id, full_name, email FROM profiles WHERE id = $1', [updated.level1_reviewed_by]);
      reviewer = revR.rows[0] || null;
    }
    res.json({ ...updated, level1_reviewers: reviewer });
  } catch (e) {
    console.error('PATCH /api/expenses/:id/level1-approval error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id/payout-status', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    if (actor.role !== 'admin' && actor.role !== 'hr') return res.status(403).json({ error: 'Access denied. Only finance/admin can update payout status.' });
    const { id } = req.params;
    const { status, payout_notes } = req.body || {};
    if (!status || !['queued', 'paid'].includes(status)) return res.status(400).json({ error: 'Valid status (queued or paid) is required' });
    const fetchR = await req.db.query('SELECT id, level1_status, level2_status FROM expenses WHERE id = $1', [id]);
    const expense = fetchR.rows[0];
    if (!expense) return res.status(404).json({ error: 'Expense not found' });
    if (expense.level1_status !== 'approved') return res.status(400).json({ error: 'Expense must be approved at Level 1 before payout processing' });
    if (expense.level2_status === status) return res.status(400).json({ error: `Expense is already marked as ${status}` });
    const updR = await req.db.query(
      `UPDATE expenses SET level2_status = $1, level2_reviewed_by = $2, level2_reviewed_at = $3, payout_notes = $4 WHERE id = $5 RETURNING id, level2_status, level2_reviewed_by, level2_reviewed_at, payout_notes`,
      [status, actor.id, new Date().toISOString(), payout_notes?.trim() || null, id]
    );
    const updated = updR.rows[0];
    let reviewer = null;
    if (updated?.level2_reviewed_by) {
      const revR = await req.db.query('SELECT id, full_name, email FROM profiles WHERE id = $1', [updated.level2_reviewed_by]);
      reviewer = revR.rows[0] || null;
    }
    res.json({ ...updated, level2_reviewers: reviewer });
  } catch (e) {
    console.error('PATCH /api/expenses/:id/payout-status error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
