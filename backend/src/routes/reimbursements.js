const router = require('express').Router();
const auth = require('../middleware/auth');
const { buildUpdateSet } = require('../lib/db-helpers');

function isStaff(role) {
  return ['admin', 'hr', 'manager'].includes(role || 'employee');
}

function parseNumber(v, def) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

router.get('/', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    const uid = req.auth.user.id;
    const onlyMine = String(req.query.mine || '').toLowerCase() === 'true';
    const limit = Math.min(parseInt(req.query.limit || '200', 10) || 200, 1000);
    const { status, category, from, to, q } = req.query;
    let sql = `SELECT r.id, r.user_id, r.title, r.category, r.amount, r.currency, r.spend_date, r.notes, r.status, r.approved_by, r.approved_at, r.rejection_reason, r.paid_at, r.created_at, r.updated_at,
               req.id as req_id, req.full_name as req_name, req.department, req.avatar_url, req.role as req_role,
               app.id as app_id, app.full_name as app_name
               FROM reimbursements r
               LEFT JOIN profiles req ON req.id = r.user_id
               LEFT JOIN profiles app ON app.id = r.approved_by
               WHERE 1=1`;
    const params = [];
    let idx = 1;
    if (!isStaff(role) || onlyMine) { sql += ` AND r.user_id = $${idx}`; params.push(uid); idx++; }
    if (status) { sql += ` AND r.status = $${idx}`; params.push(status); idx++; }
    if (category) { sql += ` AND r.category = $${idx}`; params.push(category); idx++; }
    if (from) { sql += ` AND r.spend_date >= $${idx}`; params.push(from); idx++; }
    if (to) { sql += ` AND r.spend_date <= $${idx}`; params.push(to); idx++; }
    if (q) { sql += ` AND (r.title ILIKE $${idx} OR r.notes ILIKE $${idx})`; params.push(`%${q}%`); idx++; }
    sql += ` ORDER BY r.created_at DESC LIMIT $${idx}`;
    params.push(limit);
    const r = await req.db.query(sql, params);
    const rows = (r.rows || []).map((row) => ({
      id: row.id,
      user_id: row.user_id,
      title: row.title,
      category: row.category,
      amount: row.amount,
      currency: row.currency,
      spend_date: row.spend_date,
      notes: row.notes,
      status: row.status,
      approved_by: row.approved_by,
      approved_at: row.approved_at,
      rejection_reason: row.rejection_reason,
      paid_at: row.paid_at,
      created_at: row.created_at,
      updated_at: row.updated_at,
      requester: row.user_id ? { id: row.req_id, full_name: row.req_name, department: row.department, avatar_url: row.avatar_url, role: row.req_role } : null,
      approver: row.approved_by ? { id: row.app_id, full_name: row.app_name } : null,
    }));
    res.json(rows);
  } catch (e) {
    console.error('GET /api/reimbursements error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    const uid = req.auth.user.id;
    let { user_id, title, category, amount, currency, spend_date, notes } = req.body || {};
    if (!isStaff(role)) user_id = uid;
    if (!user_id) user_id = uid;
    amount = parseNumber(amount, NaN);
    if (!title || !category || !spend_date || !Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'title, category, spend_date, amount are required and valid' });
    }
    const r = await req.db.query(
      `INSERT INTO reimbursements (user_id, title, category, amount, currency, spend_date, notes, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'draft')
       RETURNING id, user_id, title, category, amount, currency, spend_date, notes, status, created_at`,
      [user_id, title, category, amount, currency || 'INR', spend_date, notes || null]
    );
    res.status(201).json(r.rows[0]);
  } catch (e) {
    console.error('POST /api/reimbursements error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/:id', auth, async (req, res) => {
  try {
    const id = req.params.id;
    const r = await req.db.query(
      `SELECT r.*, req.id as req_id, req.full_name as req_name, req.department, req.avatar_url, req.role as req_role,
       app.id as app_id, app.full_name as app_name
       FROM reimbursements r
       LEFT JOIN profiles req ON req.id = r.user_id
       LEFT JOIN profiles app ON app.id = r.approved_by
       WHERE r.id = $1`,
      [id]
    );
    const row = r.rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });
    const filesR = await req.db.query('SELECT id, storage_path, mime_type, size_bytes, created_at FROM reimbursement_files WHERE reimbursement_id = $1 ORDER BY created_at ASC', [id]);
    res.json({
      ...row,
      requester: row.user_id ? { id: row.req_id, full_name: row.req_name, department: row.department, avatar_url: row.avatar_url, role: row.req_role } : null,
      approver: row.approved_by ? { id: row.app_id, full_name: row.app_name } : null,
      files: filesR.rows || [],
    });
  } catch (e) {
    console.error('GET /api/reimbursements/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id', auth, async (req, res) => {
  try {
    const id = req.params.id;
    const allowed = ['title', 'category', 'amount', 'currency', 'spend_date', 'notes', 'status'];
    const patch = {};
    for (const k of allowed) {
      if (k in req.body) patch[k] = req.body[k];
    }
    if (Object.keys(patch).length === 0) return res.status(400).json({ error: 'No updatable fields provided' });
    if ('amount' in patch) {
      const amt = parseNumber(patch.amount, NaN);
      if (!Number.isFinite(amt) || amt <= 0) return res.status(400).json({ error: 'Invalid amount' });
      patch.amount = amt;
    }
    const { setClause, values } = buildUpdateSet(patch, 1);
    if (!setClause) return res.status(400).json({ error: 'No updatable fields provided' });
    const r = await req.db.query(`UPDATE reimbursements SET ${setClause} WHERE id = $${values.length + 1} RETURNING *`, [...values, id]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json(r.rows[0]);
  } catch (e) {
    console.error('PATCH /api/reimbursements/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id/submit', auth, async (req, res) => {
  try {
    const id = req.params.id;
    const r = await req.db.query(`UPDATE reimbursements SET status = 'submitted', rejection_reason = null WHERE id = $1 RETURNING *`, [id]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json(r.rows[0]);
  } catch (e) {
    console.error('PATCH /api/reimbursements/:id/submit error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id/approve', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaff(role)) return res.status(403).json({ error: 'Forbidden' });
    const id = req.params.id;
    const approverId = req.auth.user.id;
    const r = await req.db.query(
      `UPDATE reimbursements SET status = 'approved', approved_by = $1, approved_at = $2, rejection_reason = null WHERE id = $3 RETURNING *`,
      [approverId, new Date().toISOString(), id]
    );
    if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json(r.rows[0]);
  } catch (e) {
    console.error('PATCH /api/reimbursements/:id/approve error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id/reject', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaff(role)) return res.status(403).json({ error: 'Forbidden' });
    const id = req.params.id;
    const { reason } = req.body || {};
    const r = await req.db.query(
      `UPDATE reimbursements SET status = 'rejected', approved_by = $1, approved_at = $2, rejection_reason = $3 WHERE id = $4 RETURNING *`,
      [req.auth.user.id, new Date().toISOString(), reason || null, id]
    );
    if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json(r.rows[0]);
  } catch (e) {
    console.error('PATCH /api/reimbursements/:id/reject error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id/pay', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaff(role)) return res.status(403).json({ error: 'Forbidden' });
    const id = req.params.id;
    const r = await req.db.query(`UPDATE reimbursements SET status = 'paid', paid_at = $1 WHERE id = $2 RETURNING *`, [new Date().toISOString(), id]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json(r.rows[0]);
  } catch (e) {
    console.error('PATCH /api/reimbursements/:id/pay error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.delete('/:id', auth, async (req, res) => {
  try {
    const id = req.params.id;
    try {
      const filesR = await req.db.query('SELECT id, storage_path FROM reimbursement_files WHERE reimbursement_id = $1', [id]);
      const files = filesR.rows || [];
      if (files.length) {
        const paths = files.map((f) => f.storage_path);
        await req.admin.storage.from('reimbursements').remove(paths);
      }
    } catch (inner) {
      console.warn('List/delete storage files failed:', inner.message || inner);
    }
    await req.db.query('DELETE FROM reimbursements WHERE id = $1', [id]);
    res.sendStatus(204);
  } catch (e) {
    console.error('DELETE /api/reimbursements/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/:id/files', auth, async (req, res) => {
  try {
    const reimbursement_id = req.params.id;
    const { storage_path, mime_type, size_bytes } = req.body || {};
    if (!storage_path) return res.status(400).json({ error: 'storage_path is required' });
    const r = await req.db.query(
      `INSERT INTO reimbursement_files (reimbursement_id, storage_path, mime_type, size_bytes) VALUES ($1, $2, $3, $4) RETURNING *`,
      [reimbursement_id, storage_path, mime_type || null, size_bytes || null]
    );
    res.status(201).json(r.rows[0]);
  } catch (e) {
    console.error('POST /api/reimbursements/:id/files error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/:id/files', auth, async (req, res) => {
  try {
    const reimbursement_id = req.params.id;
    const r = await req.db.query('SELECT id, storage_path, mime_type, size_bytes, created_at FROM reimbursement_files WHERE reimbursement_id = $1 ORDER BY created_at ASC', [reimbursement_id]);
    res.json(r.rows || []);
  } catch (e) {
    console.error('GET /api/reimbursements/:id/files error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.delete('/:id/files/:fileId', auth, async (req, res) => {
  try {
    const fileId = req.params.fileId;
    const r = await req.db.query('SELECT storage_path FROM reimbursement_files WHERE id = $1', [fileId]);
    const file = r.rows[0];
    if (!file) return res.status(404).json({ error: 'Not found' });
    if (file.storage_path) {
      await req.admin.storage.from('reimbursements').remove([file.storage_path]);
    }
    await req.db.query('DELETE FROM reimbursement_files WHERE id = $1', [fileId]);
    res.sendStatus(204);
  } catch (e) {
    console.error('DELETE /api/reimbursements/:id/files/:fileId error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/:id/files/:fileId/url', auth, async (req, res) => {
  try {
    const fileId = req.params.fileId;
    const r = await req.db.query('SELECT storage_path FROM reimbursement_files WHERE id = $1', [fileId]);
    const file = r.rows[0];
    if (!file?.storage_path) return res.status(404).json({ error: 'Not found' });
    const { data: urlData, error: sErr } = await req.admin.storage.from('reimbursements').createSignedUrl(file.storage_path, 60);
    if (sErr) return res.status(400).json({ error: sErr.message });
    res.json({ url: urlData.signedUrl });
  } catch (e) {
    console.error('GET signed url error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
