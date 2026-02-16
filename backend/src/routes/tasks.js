const router = require('express').Router();
const auth = require('../middleware/auth');
const { createNotification } = require('./notifications');

const STATUS = ['pending', 'in_progress', 'completed', 'cancelled'];
const PRIORITY = ['low', 'medium', 'high', 'urgent'];

/**
 * GET /api/tasks
 */
router.get('/', auth, async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit || '100', 10) || 100, 500);
    const uid = req.auth.user.id;

    const collabResult = await req.db.query(
      'SELECT task_id FROM task_collaborators WHERE user_id = $1',
      [uid]
    );
    const collabIds = (collabResult.rows || []).map((c) => c.task_id);

    const conditions = ['(created_by = $1 OR assigned_to = $1 OR user_id = $1)'];
    const params = [uid];
    let idx = 2;
    if (collabIds.length > 0) {
      conditions[0] += ' OR id = ANY($' + idx + '::uuid[])';
      params.push(collabIds);
      idx++;
    }
    if (req.query.status) {
      const st = String(req.query.status);
      if (!STATUS.includes(st)) return res.status(400).json({ error: 'Invalid status filter' });
      conditions.push(`status = $${idx}`);
      params.push(st);
      idx++;
    }
    if (req.query.project_id) {
      conditions.push(`project_id = $${idx}`);
      params.push(req.query.project_id);
      idx++;
    }
    params.push(limit);
    const whereClause = conditions.join(' AND ');
    const result = await req.db.query(
      `SELECT id, user_id, title, description, status, priority, due_date, assigned_by, created_by, assigned_to, project_id, is_favorite, estimated_hours, billable, created_at, updated_at
       FROM tasks WHERE ${whereClause} ORDER BY due_date DESC NULLS LAST LIMIT $${idx}`,
      params
    );
    res.json(result.rows || []);
  } catch (e) {
    console.error('GET /api/tasks error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * POST /api/tasks
 */
router.post('/', auth, async (req, res) => {
  try {
    const uid = req.auth.user.id;
    const { title, description, priority, due_date, project_id, estimated_hours, billable, assigned_to } = req.body || {};

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(422).json({ error: 'Title is required' });
    }
    if (!project_id || typeof project_id !== 'string' || !project_id.trim()) {
      return res.status(422).json({ error: 'Project is required' });
    }
    if (priority && !PRIORITY.includes(priority)) {
      return res.status(422).json({ error: 'Invalid priority' });
    }

    const finalAssignedTo = assigned_to && typeof assigned_to === 'string' && assigned_to.trim() ? assigned_to.trim() : uid;
    const isAssignedToSomeoneElse = finalAssignedTo !== uid;

    const result = await req.db.query(
      `INSERT INTO tasks (user_id, title, description, priority, due_date, assigned_by, created_by, assigned_to, status, project_id, billable, estimated_hours)
       VALUES ($1, $2, $3, $4, $5, $6, $6, $7, 'pending', $8, $9, $10)
       RETURNING id, user_id, title, description, status, priority, due_date, assigned_by, created_by, assigned_to, project_id, is_favorite, estimated_hours, billable, created_at, updated_at`,
      [finalAssignedTo, title.trim(), description ? String(description) : null, priority || 'medium', due_date || null, uid, finalAssignedTo, project_id.trim(), !!billable, estimated_hours || null]
    );
    const data = result.rows[0];
    if (!data) return res.status(500).json({ error: 'Failed to create task' });

    if (isAssignedToSomeoneElse) {
      const assignerName = req.auth?.profile?.full_name || 'A team member';
      await createNotification(req.db.query, finalAssignedTo, 'task_assigned', 'New Task Assigned', `${assignerName} assigned you a task: "${data.title}"`, '/tasks', { task_id: data.id, assigned_by: uid });
    }
    res.status(201).json(data);
  } catch (e) {
    console.error('POST /api/tasks error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * PATCH /api/tasks/:id
 */
router.patch('/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const uid = req.auth.user.id;
    const { title, description, status, priority, due_date, project_id, is_favorite, estimated_hours, billable, assigned_to } = req.body || {};

    const existingResult = await req.db.query(
      'SELECT id, title, created_by, assigned_to, user_id FROM tasks WHERE id = $1',
      [id]
    );
    const existingTask = existingResult.rows[0];
    if (!existingTask) return res.status(404).json({ error: 'Task not found' });

    const isCreator = existingTask.created_by === uid;
    const isAssignedTo = existingTask.assigned_to === uid || existingTask.user_id === uid;
    if (!isCreator && !isAssignedTo) return res.status(403).json({ error: 'You do not have permission to update this task' });

    const { buildUpdateSet } = require('../lib/db-helpers');
    const patch = {};
    if (typeof title === 'string') patch.title = title.trim();
    if (typeof description === 'string' || description === null) patch.description = description;
    if (status && STATUS.includes(status)) patch.status = status;
    if (priority && PRIORITY.includes(priority)) patch.priority = priority;
    if (due_date !== undefined) patch.due_date = due_date || null;
    if (project_id !== undefined) patch.project_id = project_id || null;
    if (typeof is_favorite === 'boolean') patch.is_favorite = is_favorite;
    if (estimated_hours !== undefined) patch.estimated_hours = estimated_hours || null;
    if (typeof billable === 'boolean') patch.billable = billable;
    if (assigned_to !== undefined) {
      const newAssignedTo = typeof assigned_to === 'string' && assigned_to.trim() ? assigned_to.trim() : uid;
      patch.assigned_to = newAssignedTo;
      patch.user_id = newAssignedTo;
      if (newAssignedTo !== existingTask.assigned_to) {
        const assignerName = req.auth?.profile?.full_name || 'A team member';
        await createNotification(req.db.query, newAssignedTo, 'task_assigned', 'Task Reassigned', `${assignerName} assigned you a task: "${existingTask.title}"`, '/tasks', { task_id: id, assigned_by: uid });
      }
    }

    if (Object.keys(patch).length === 0) return res.status(400).json({ error: 'No fields to update' });

    const { setClause, values } = buildUpdateSet(patch);
    const updateResult = await req.db.query(
      `UPDATE tasks SET ${setClause} WHERE id = $${values.length + 1} RETURNING id, user_id, title, description, status, priority, due_date, assigned_by, created_by, assigned_to, project_id, is_favorite, estimated_hours, billable, created_at, updated_at`,
      [...values, id]
    );
    res.json(updateResult.rows[0]);
  } catch (e) {
    console.error('PATCH /api/tasks/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * DELETE /api/tasks/:id
 */
router.delete('/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const uid = req.auth.user.id;

    const taskResult = await req.db.query('SELECT created_by, user_id FROM tasks WHERE id = $1', [id]);
    const task = taskResult.rows[0];
    if (!task) return res.status(404).json({ error: 'Task not found' });
    if (task.created_by !== uid && task.user_id !== uid) {
      return res.status(403).json({ error: 'You do not have permission to delete this task' });
    }
    await req.db.query('DELETE FROM tasks WHERE id = $1', [id]);
    res.sendStatus(204);
  } catch (e) {
    console.error('DELETE /api/tasks/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * GET /api/tasks/:id/comments
 */
router.get('/:id/comments', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const uid = req.auth.user.id;

    const taskResult = await req.db.query('SELECT id, created_by, assigned_to, user_id FROM tasks WHERE id = $1', [id]);
    const task = taskResult.rows[0];
    const collabResult = await req.db.query('SELECT user_id FROM task_collaborators WHERE task_id = $1', [id]);
    const collaboratorIds = (collabResult.rows || []).map((c) => c.user_id);
    const hasAccess = task && (task.created_by === uid || task.assigned_to === uid || task.user_id === uid || collaboratorIds.includes(uid));
    if (!hasAccess) return res.status(403).json({ error: 'Forbidden' });

    const result = await req.db.query(
      `SELECT tc.id, tc.task_id, tc.user_id, tc.content, tc.created_at,
        p.full_name AS profile_full_name, p.avatar_url AS profile_avatar_url
       FROM task_comments tc
       LEFT JOIN profiles p ON tc.user_id = p.id
       WHERE tc.task_id = $1 ORDER BY tc.created_at ASC`,
      [id]
    );
    const data = (result.rows || []).map((r) => ({
      id: r.id,
      task_id: r.task_id,
      user_id: r.user_id,
      content: r.content,
      created_at: r.created_at,
      profiles: r.profile_full_name ? { full_name: r.profile_full_name, avatar_url: r.profile_avatar_url } : null,
    }));
    res.json(data);
  } catch (e) {
    console.error('GET /api/tasks/:id/comments error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * POST /api/tasks/:id/comments
 */
router.post('/:id/comments', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body;
    const uid = req.auth.user.id;

    if (!content || typeof content !== 'string' || !content.trim()) {
      return res.status(422).json({ error: 'Comment content is required' });
    }

    const taskResult = await req.db.query('SELECT id, title, created_by, assigned_to, user_id FROM tasks WHERE id = $1', [id]);
    const task = taskResult.rows[0];
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const collabResult = await req.db.query('SELECT user_id FROM task_collaborators WHERE task_id = $1', [id]);
    const collaboratorIds = (collabResult.rows || []).map((c) => c.user_id);
    const hasAccess = task.created_by === uid || task.assigned_to === uid || task.user_id === uid || collaboratorIds.includes(uid);
    if (!hasAccess) return res.status(403).json({ error: 'Forbidden' });

    const insertResult = await req.db.query(
      `INSERT INTO task_comments (task_id, user_id, content) VALUES ($1, $2, $3)
       RETURNING id, task_id, user_id, content, created_at`,
      [id, uid, content.trim()]
    );
    const row = insertResult.rows[0];
    const profileResult = await req.db.query('SELECT full_name, avatar_url FROM profiles WHERE id = $1', [uid]);
    const p = profileResult.rows[0];
    const data = { ...row, profiles: p ? { full_name: p.full_name, avatar_url: p.avatar_url } : null };

    const commenterName = req.auth?.profile?.full_name || 'Someone';
    const recipients = new Set([task.created_by, task.assigned_to, ...collaboratorIds]);
    recipients.delete(uid);
    for (const recipientId of recipients) {
      if (recipientId) {
        await createNotification(req.db.query, recipientId, 'task_comment', 'New Task Comment', `${commenterName} commented on "${task.title}"`, '/tasks', { task_id: id, commenter_id: uid });
      }
    }
    res.status(201).json(data);
  } catch (e) {
    console.error('POST /api/tasks/:id/comments error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * GET /api/tasks/:id/collaborators
 */
router.get('/:id/collaborators', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const uid = req.auth.user.id;

    const taskResult = await req.db.query('SELECT id, created_by, assigned_to, user_id FROM tasks WHERE id = $1', [id]);
    const task = taskResult.rows[0];
    const collabResult = await req.db.query('SELECT user_id FROM task_collaborators WHERE task_id = $1', [id]);
    const collaboratorIds = (collabResult.rows || []).map((c) => c.user_id);
    const hasAccess = task && (task.created_by === uid || task.assigned_to === uid || task.user_id === uid || collaboratorIds.includes(uid));
    if (!hasAccess) return res.status(403).json({ error: 'Forbidden' });

    const result = await req.db.query(
      `SELECT tc.id, tc.user_id, tc.created_at, p.id AS p_id, p.full_name, p.avatar_url, p.email
       FROM task_collaborators tc
       LEFT JOIN profiles p ON tc.user_id = p.id
       WHERE tc.task_id = $1 ORDER BY tc.created_at ASC`,
      [id]
    );
    const data = (result.rows || []).map((r) => ({
      id: r.id,
      user_id: r.user_id,
      created_at: r.created_at,
      profiles: r.p_id ? { id: r.p_id, full_name: r.full_name, avatar_url: r.avatar_url, email: r.email } : null,
    }));
    res.json(data);
  } catch (e) {
    console.error('GET /api/tasks/:id/collaborators error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * POST /api/tasks/:id/collaborators
 */
router.post('/:id/collaborators', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const { user_id } = req.body;
    const uid = req.auth.user.id;

    if (!user_id || typeof user_id !== 'string') {
      return res.status(422).json({ error: 'User ID is required' });
    }

    const taskResult = await req.db.query('SELECT id, title, created_by, assigned_to, user_id FROM tasks WHERE id = $1', [id]);
    const task = taskResult.rows[0];
    if (!task) return res.status(404).json({ error: 'Task not found' });
    if (task.created_by !== uid && task.assigned_to !== uid) return res.status(403).json({ error: 'Forbidden' });

    try {
      const insertResult = await req.db.query(
        `INSERT INTO task_collaborators (task_id, user_id, added_by) VALUES ($1, $2, $3)
         RETURNING id, user_id, created_at`,
        [id, user_id, uid]
      );
      const row = insertResult.rows[0];
      const profileResult = await req.db.query('SELECT id, full_name, avatar_url, email FROM profiles WHERE id = $1', [user_id]);
      const p = profileResult.rows[0];
      const data = { ...row, profiles: p ? { id: p.id, full_name: p.full_name, avatar_url: p.avatar_url, email: p.email } : null };

      if (user_id !== uid) {
        const adderName = req.auth?.profile?.full_name || 'Someone';
        await createNotification(req.db.query, user_id, 'task_collaborator_added', 'Added as Collaborator', `${adderName} added you as a collaborator on "${task.title}"`, '/tasks', { task_id: id, added_by: uid });
      }
      res.status(201).json(data);
    } catch (insertErr) {
      if (insertErr.code === '23505') return res.status(409).json({ error: 'User is already a collaborator' });
      throw insertErr;
    }
  } catch (e) {
    console.error('POST /api/tasks/:id/collaborators error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * DELETE /api/tasks/:id/collaborators/:userId
 */
router.delete('/:id/collaborators/:userId', auth, async (req, res) => {
  try {
    const { id, userId } = req.params;
    const uid = req.auth.user.id;

    const taskResult = await req.db.query('SELECT created_by, assigned_to FROM tasks WHERE id = $1', [id]);
    const task = taskResult.rows[0];
    if (!task) return res.status(404).json({ error: 'Task not found' });
    const canRemove = task.created_by === uid || task.assigned_to === uid || userId === uid;
    if (!canRemove) return res.status(403).json({ error: 'Forbidden' });

    await req.db.query('DELETE FROM task_collaborators WHERE task_id = $1 AND user_id = $2', [id, userId]);
    res.sendStatus(204);
  } catch (e) {
    console.error('DELETE /api/tasks/:id/collaborators/:userId error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
