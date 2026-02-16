const router = require('express').Router();
const auth = require('../middleware/auth');

/**
 * Helper to create a notification
 * @param {Function} queryFn - req.db.query
 * @param {string} userId
 * @param {string} type
 * @param {string} title
 * @param {string} message
 * @param {string|null} link
 * @param {object|null} metadata
 */
async function createNotification(queryFn, userId, type, title, message, link = null, metadata = null) {
  try {
    const result = await queryFn(
      `INSERT INTO notifications (user_id, type, title, message, link, metadata, read)
       VALUES ($1, $2, $3, $4, $5, $6, false)
       RETURNING *`,
      [userId, type, title, message, link, JSON.stringify(metadata || {})]
    );
    return result.rows[0];
  } catch (e) {
    console.error('Error creating notification:', e);
    return null;
  }
}

router.get('/', auth, async (req, res) => {
  try {
    const uid = req.auth.user.id;
    const limit = Math.min(parseInt(req.query.limit || '50', 10) || 50, 200);
    const unreadOnly = req.query.unread_only === 'true';
    const readFilter = req.query.read;

    let sql = 'SELECT id, type, title, message, link, read, created_at, metadata FROM notifications WHERE user_id = $1';
    const params = [uid];

    if (unreadOnly) {
      sql += ' AND read = false';
    } else if (readFilter !== undefined) {
      sql += ' AND read = $2';
      params.push(readFilter === 'true');
    }

    sql += ' ORDER BY created_at DESC LIMIT $' + (params.length + 1);
    params.push(limit);

    const result = await req.db.query(sql, params);
    res.json(result.rows || []);
  } catch (e) {
    console.error('GET /api/notifications error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/unread-count', auth, async (req, res) => {
  try {
    const result = await req.db.query(
      'SELECT COUNT(*)::int as count FROM notifications WHERE user_id = $1 AND read = false',
      [req.auth.user.id]
    );
    res.json({ count: result.rows[0]?.count || 0 });
  } catch (e) {
    console.error('GET /api/notifications/unread-count error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id/read', auth, async (req, res) => {
  try {
    const uid = req.auth.user.id;
    const id = req.params.id;

    const check = await req.db.query(
      'SELECT id FROM notifications WHERE id = $1 AND user_id = $2',
      [id, uid]
    );
    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    const result = await req.db.query(
      'UPDATE notifications SET read = true WHERE id = $1 AND user_id = $2 RETURNING id, read',
      [id, uid]
    );
    res.json(result.rows[0]);
  } catch (e) {
    console.error('PATCH /api/notifications/:id/read error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/read-all', auth, async (req, res) => {
  try {
    const result = await req.db.query(
      'UPDATE notifications SET read = true WHERE user_id = $1 AND read = false RETURNING id',
      [req.auth.user.id]
    );
    res.json({ count: result.rows.length, message: 'All notifications marked as read' });
  } catch (e) {
    console.error('PATCH /api/notifications/read-all error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.delete('/clear-read', auth, async (req, res) => {
  try {
    const result = await req.db.query(
      'DELETE FROM notifications WHERE user_id = $1 AND read = true RETURNING id',
      [req.auth.user.id]
    );
    res.json({ count: result.rows.length, message: 'Read notifications cleared' });
  } catch (e) {
    console.error('DELETE /api/notifications/clear-read error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
module.exports.createNotification = createNotification;
