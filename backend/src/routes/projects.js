const router = require('express').Router();
const auth = require('../middleware/auth');

/**
 * GET /api/projects
 * Get all projects (all authenticated users can view)
 * Query params: client_id (optional) - filter by client
 */
router.get('/', auth, async (req, res) => {
  try {
    const { client_id } = req.query;
    let sql = 'SELECT id, name, color, is_archived, client_id, created_by, created_at, updated_at FROM projects WHERE is_archived = false';
    const params = [];
    if (client_id) {
      params.push(client_id);
      sql += ` AND client_id = $${params.length}`;
    }
    sql += ' ORDER BY name ASC';

    const result = await req.db.query(sql, params);
    res.json(result.rows || []);
  } catch (e) {
    console.error('GET /api/projects error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * POST /api/projects
 * Create a new project
 * - Anyone can create projects
 * - client_id is optional (can be linked later)
 */
router.post('/', auth, async (req, res) => {
  try {
    const uid = req.auth.user.id;
    const { name, color, client_id } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(422).json({ error: 'Project name is required' });
    }

    if (client_id) {
      const clientCheck = await req.db.query('SELECT id FROM clients WHERE id = $1', [client_id]);
      if (clientCheck.rows.length === 0) return res.status(400).json({ error: 'Invalid client_id' });
    }

    const result = await req.db.query(
      `INSERT INTO projects (name, color, client_id, created_by)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, color, is_archived, client_id, created_by, created_at, updated_at`,
      [name.trim(), color || null, client_id || null, uid]
    );
    res.status(201).json(result.rows[0]);
  } catch (e) {
    console.error('POST /api/projects error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * PATCH /api/projects/:id
 * Update a project (only creator can update)
 */
router.patch('/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const uid = req.auth.user.id;
    const { name, color, is_archived } = req.body || {};

    const existingResult = await req.db.query('SELECT created_by FROM projects WHERE id = $1', [id]);
    if (existingResult.rows.length === 0) return res.status(404).json({ error: 'Project not found' });
    if (existingResult.rows[0].created_by !== uid) {
      return res.status(403).json({ error: 'You can only update projects you created' });
    }

    const patch = {};
    if (typeof name === 'string') patch.name = name.trim();
    if (color !== undefined) patch.color = color || null;
    if (typeof is_archived === 'boolean') patch.is_archived = is_archived;
    if (req.body.client_id !== undefined) {
      if (req.body.client_id === null) patch.client_id = null;
      else {
        const clientCheck = await req.db.query('SELECT id FROM clients WHERE id = $1', [req.body.client_id]);
        if (clientCheck.rows.length > 0) patch.client_id = req.body.client_id;
      }
    }

    if (!Object.keys(patch).length) return res.status(400).json({ error: 'No fields to update' });

    const { setClause, values } = require('../lib/db-helpers').buildUpdateSet(patch, 1);
    const result = await req.db.query(
      `UPDATE projects SET ${setClause} WHERE id = $${values.length + 1}
       RETURNING id, name, color, is_archived, client_id, created_by, created_at, updated_at`,
      [...values, id]
    );
    res.json(result.rows[0]);
  } catch (e) {
    console.error('PATCH /api/projects/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * DELETE /api/projects/:id
 * Delete a project (only creator can delete)
 */
router.delete('/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const uid = req.auth.user.id;

    const existingResult = await req.db.query('SELECT created_by FROM projects WHERE id = $1', [id]);
    if (existingResult.rows.length === 0) return res.status(404).json({ error: 'Project not found' });
    if (existingResult.rows[0].created_by !== uid) {
      return res.status(403).json({ error: 'You can only delete projects you created' });
    }
    await req.db.query('DELETE FROM projects WHERE id = $1', [id]);
    res.sendStatus(204);
  } catch (e) {
    console.error('DELETE /api/projects/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;

