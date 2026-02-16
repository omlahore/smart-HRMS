const router = require('express').Router();
const auth = require('../middleware/auth');
const { buildUpdateSet } = require('../lib/db-helpers');

router.post('/', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    const { title, description, steps_to_replicate, how_encountered, severity, image_url, image_path, browser_info, device_info, page_url } = req.body || {};
    if (!title || !title.trim()) return res.status(400).json({ error: 'Title is required' });
    if (!description || !description.trim()) return res.status(400).json({ error: 'Description is required' });
    const r = await req.db.query(
      `INSERT INTO bug_reports (user_id, title, description, steps_to_replicate, how_encountered, severity, image_url, image_path, browser_info, device_info, page_url, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'open')
       RETURNING id, title, description, steps_to_replicate, how_encountered, severity, status, image_url, browser_info, device_info, page_url, created_at`,
      [actor.id, title.trim(), description.trim(), steps_to_replicate?.trim() || null, how_encountered?.trim() || null, severity || 'medium', image_url || null, image_path || null, browser_info || null, device_info || null, page_url || null]
    );
    res.status(201).json(r.rows[0]);
  } catch (e) {
    console.error('POST /api/bug-reports error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor || actor.role !== 'admin') return res.status(403).json({ error: 'Only admins can view bug reports' });
    const r = await req.db.query(
      `SELECT id, title, description, steps_to_replicate, how_encountered, severity, status, image_url, browser_info, device_info, page_url, created_at, updated_at, resolved_at, resolved_by, admin_notes, user_id
       FROM bug_reports ORDER BY created_at DESC`
    );
    const reports = r.rows || [];
    const userIds = [...new Set(reports.map((x) => x.user_id).filter(Boolean))];
    const resolvedByIds = [...new Set(reports.map((x) => x.resolved_by).filter(Boolean))];
    let users = [];
    let resolvers = [];
    if (userIds.length > 0) {
      const placeholders = userIds.map((_, i) => `$${i + 1}`).join(',');
      const p = await req.db.query(`SELECT id, full_name, email, avatar_url FROM profiles WHERE id IN (${placeholders})`, userIds);
      users = p.rows || [];
    }
    if (resolvedByIds.length > 0) {
      const placeholders = resolvedByIds.map((_, i) => `$${i + 1}`).join(',');
      const p = await req.db.query(`SELECT id, full_name, email FROM profiles WHERE id IN (${placeholders})`, resolvedByIds);
      resolvers = p.rows || [];
    }
    const data = reports.map((report) => ({
      ...report,
      reporter: users.find((u) => u.id === report.user_id) || null,
      resolver: resolvers.find((r) => r.id === report.resolved_by) || null,
    }));
    res.json(data);
  } catch (e) {
    console.error('GET /api/bug-reports error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/:id', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor || actor.role !== 'admin') return res.status(403).json({ error: 'Only admins can view bug reports' });
    const { id } = req.params;
    const r = await req.db.query('SELECT * FROM bug_reports WHERE id = $1', [id]);
    const report = r.rows[0];
    if (!report) return res.status(404).json({ error: 'Bug report not found' });
    let reporter = null;
    let resolver = null;
    if (report.user_id) {
      const pr = await req.db.query('SELECT id, full_name, email, avatar_url FROM profiles WHERE id = $1', [report.user_id]);
      reporter = pr.rows[0] || null;
    }
    if (report.resolved_by) {
      const pr = await req.db.query('SELECT id, full_name, email FROM profiles WHERE id = $1', [report.resolved_by]);
      resolver = pr.rows[0] || null;
    }
    res.json({ ...report, reporter, resolver });
  } catch (e) {
    console.error('GET /api/bug-reports/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor || actor.role !== 'admin') return res.status(403).json({ error: 'Only admins can update bug reports' });
    const { id } = req.params;
    const { status, admin_notes } = req.body || {};
    const updateData = { updated_at: new Date().toISOString() };
    if (status) updateData.status = status;
    if (admin_notes !== undefined) updateData.admin_notes = admin_notes;
    if (status === 'resolved' || status === 'closed') {
      updateData.resolved_at = new Date().toISOString();
      updateData.resolved_by = actor.id;
    } else if (status === 'open' || status === 'in_progress') {
      updateData.resolved_at = null;
      updateData.resolved_by = null;
    }
    const { setClause, values } = buildUpdateSet(updateData, 1);
    if (!setClause) return res.status(400).json({ error: 'No fields to update' });
    const r = await req.db.query(`UPDATE bug_reports SET ${setClause} WHERE id = $${values.length + 1} RETURNING *`, [...values, id]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Bug report not found' });
    res.json(r.rows[0]);
  } catch (e) {
    console.error('PATCH /api/bug-reports/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
