const router = require('express').Router();
const auth = require('../middleware/auth');
const { buildUpdateSet } = require('../lib/db-helpers');

const REACTION_EMOJIS = ['👍', '🎉', '❤️', '👏', '🔥'];
const isDev = process.env.NODE_ENV !== 'production';

function sendError(res, status, error, fallback = 'Server error') {
  const message = error?.message || error?.hint || error?.details || fallback;
  const payload = { error: message || fallback };
  if (isDev && error && typeof error === 'object') payload.debug = { code: error.code, hint: error.hint, details: error.details, message: error.message };
  res.status(status).json(payload);
}

function isStaffRole(role) {
  return ['admin', 'hr'].includes(role || '');
}

function emptyReactionSummary() {
  return { counts: REACTION_EMOJIS.reduce((acc, emoji) => { acc[emoji] = 0; return acc; }, {}), viewer: null };
}

async function fetchReactionSummaries(req, announcementIds, viewerId) {
  if (!announcementIds.length) return {};
  const placeholders = announcementIds.map((_, i) => `$${i + 1}`).join(',');
  const r = await req.db.query(`SELECT announcement_id, user_id, emoji FROM announcement_reactions WHERE announcement_id IN (${placeholders})`, announcementIds);
  const map = {};
  for (const reaction of r.rows || []) {
    if (!map[reaction.announcement_id]) map[reaction.announcement_id] = emptyReactionSummary();
    map[reaction.announcement_id].counts[reaction.emoji] = (map[reaction.announcement_id].counts[reaction.emoji] || 0) + 1;
    if (reaction.user_id === viewerId) map[reaction.announcement_id].viewer = reaction.emoji;
  }
  return map;
}

async function fetchComments(req, announcementIds) {
  if (!announcementIds.length) return {};
  const placeholders = announcementIds.map((_, i) => `$${i + 1}`).join(',');
  const r = await req.db.query(`SELECT id, announcement_id, user_id, content, created_at FROM announcement_comments WHERE announcement_id IN (${placeholders}) ORDER BY created_at ASC`, announcementIds);
  const data = r.rows || [];
  const userIds = [...new Set(data.map((item) => item.user_id))];
  let profiles = [];
  if (userIds.length) {
    const ph = userIds.map((_, i) => `$${i + 1}`).join(',');
    const pR = await req.db.query(`SELECT id, full_name, email, avatar_url FROM profiles WHERE id IN (${ph})`, userIds);
    profiles = pR.rows || [];
  }
  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const map = {};
  for (const comment of data) {
    if (!map[comment.announcement_id]) map[comment.announcement_id] = [];
    map[comment.announcement_id].push({ id: comment.id, content: comment.content, created_at: comment.created_at, user: profileMap.get(comment.user_id) || { id: comment.user_id } });
  }
  return map;
}

router.get('/', auth, async (req, res) => {
  try {
    const viewerId = req.auth?.profile?.id || null;
    const r = await req.db.query('SELECT id, title, content, attachment_url, attachment_name, created_by, created_at, updated_at, allow_comments, allow_reactions FROM announcements ORDER BY created_at DESC');
    const announcements = r.rows || [];
    const announcementIds = announcements.map((a) => a.id);
    const creatorIds = [...new Set(announcements.map((a) => a.created_by).filter(Boolean))];
    let creators = [];
    if (creatorIds.length) {
      const ph = creatorIds.map((_, i) => `$${i + 1}`).join(',');
      const cR = await req.db.query(`SELECT id, full_name, email, avatar_url FROM profiles WHERE id IN (${ph})`, creatorIds);
      creators = cR.rows || [];
    }
    const creatorMap = new Map(creators.map((c) => [c.id, c]));
    const [reactionMap, commentsMap] = await Promise.all([fetchReactionSummaries(req, announcementIds, viewerId), fetchComments(req, announcementIds)]);
    const data = await Promise.all(announcements.map(async (ann) => {
      let attachment_url = ann.attachment_url;
      let attachment_path = null;
      if (attachment_url && !attachment_url.includes('://')) {
        attachment_path = attachment_url;
        const { data: urlData } = await req.admin.storage.from('announcements').createSignedUrl(attachment_url, 86400);
        if (urlData?.signedUrl) attachment_url = urlData.signedUrl;
      }
      return {
      ...ann,
      attachment_url,
      attachment_path,
      description: ann.content,
      allow_comments: Boolean(ann.allow_comments),
      allow_reactions: Boolean(ann.allow_reactions),
      creator: creatorMap.get(ann.created_by) || null,
      reactions: reactionMap[ann.id] || emptyReactionSummary(),
      comments: commentsMap[ann.id] || [],
    };
    }));
    res.json(data);
  } catch (e) {
    console.error('GET /api/announcements error', e);
    sendError(res, 500, e);
  }
});

router.get('/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const viewerId = req.auth?.profile?.id || null;
    const r = await req.db.query('SELECT id, title, content, attachment_url, attachment_name, created_by, created_at, updated_at, allow_comments, allow_reactions FROM announcements WHERE id = $1', [id]);
    const announcement = r.rows[0];
    if (!announcement) return res.status(404).json({ error: 'Announcement not found' });
    let creator = null;
    if (announcement.created_by) {
      const cR = await req.db.query('SELECT id, full_name, email, avatar_url FROM profiles WHERE id = $1', [announcement.created_by]);
      creator = cR.rows[0] || null;
    }
    const [reactionMap, commentsMap] = await Promise.all([fetchReactionSummaries(req, [id], viewerId), fetchComments(req, [id])]);
    let attachment_url = announcement.attachment_url;
    let attachment_path = null;
    if (attachment_url && !attachment_url.includes('://')) {
      attachment_path = attachment_url;
      const { data: urlData } = await req.admin.storage.from('announcements').createSignedUrl(attachment_url, 86400);
      if (urlData?.signedUrl) attachment_url = urlData.signedUrl;
    }
    res.json({
      ...announcement,
      attachment_url,
      attachment_path,
      description: announcement.content,
      allow_comments: Boolean(announcement.allow_comments),
      allow_reactions: Boolean(announcement.allow_reactions),
      creator,
      reactions: reactionMap[id] || emptyReactionSummary(),
      comments: commentsMap[id] || [],
    });
  } catch (e) {
    console.error('GET /api/announcements/:id error', e);
    sendError(res, 500, e);
  }
});

router.post('/', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!isStaffRole(actor?.role)) return res.status(403).json({ error: 'Only HR and Admin can create announcements' });
    const { title, description, attachment_url, attachment_name, allow_comments = false, allow_reactions = false } = req.body || {};
    if (!title || !title.trim()) return res.status(400).json({ error: 'Title is required' });
    const r = await req.db.query(
      `INSERT INTO announcements (title, content, attachment_url, attachment_name, created_by, allow_comments, allow_reactions) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, title, content, attachment_url, attachment_name, created_by, created_at, updated_at`,
      [title.trim(), description?.trim() || null, attachment_url || null, attachment_name || null, actor.id, Boolean(allow_comments), Boolean(allow_reactions)]
    );
    const row = r.rows[0];
    res.status(201).json({ ...row, description: row.content });
  } catch (e) {
    console.error('POST /api/announcements error', e);
    sendError(res, 500, e);
  }
});

router.patch('/:id', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!isStaffRole(actor?.role)) return res.status(403).json({ error: 'Only HR and Admin can update announcements' });
    const { id } = req.params;
    const existR = await req.db.query('SELECT created_by FROM announcements WHERE id = $1', [id]);
    const existing = existR.rows[0];
    if (!existing) return res.status(404).json({ error: 'Announcement not found' });
    if (existing.created_by !== actor.id) return res.status(403).json({ error: 'You can only edit announcements you created' });
    const { title, description, attachment_url, attachment_name, allow_comments, allow_reactions } = req.body || {};
    const updates = {};
    if (title !== undefined) updates.title = title.trim();
    if (description !== undefined) updates.content = description?.trim() || null;
    if (attachment_url !== undefined) updates.attachment_url = attachment_url || null;
    if (attachment_name !== undefined) updates.attachment_name = attachment_name || null;
    if (allow_comments !== undefined) updates.allow_comments = Boolean(allow_comments);
    if (allow_reactions !== undefined) updates.allow_reactions = Boolean(allow_reactions);
    if (!Object.keys(updates).length) return res.status(400).json({ error: 'No fields to update' });
    if (updates.title && !updates.title.trim()) return res.status(400).json({ error: 'Title cannot be empty' });
    const { setClause, values } = buildUpdateSet(updates, 1);
    const updR = await req.db.query(`UPDATE announcements SET ${setClause} WHERE id = $${values.length + 1} RETURNING id, title, content, attachment_url, attachment_name, created_by, created_at, updated_at`, [...values, id]);
    const row = updR.rows[0];
    res.json({ ...row, description: row.content });
  } catch (e) {
    console.error('PATCH /api/announcements/:id error', e);
    sendError(res, 500, e);
  }
});

router.delete('/:id', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!isStaffRole(actor?.role)) return res.status(403).json({ error: 'Only HR and Admin can delete announcements' });
    const { id } = req.params;
    const existR = await req.db.query('SELECT created_by, attachment_url FROM announcements WHERE id = $1', [id]);
    const existing = existR.rows[0];
    if (!existing) return res.status(404).json({ error: 'Announcement not found' });
    if (existing.created_by !== actor.id) return res.status(403).json({ error: 'You can only delete announcements you created' });
    if (existing?.attachment_url) {
      try {
        const path = existing.attachment_url.includes('://')
          ? existing.attachment_url.split('/announcements/')[1] || existing.attachment_url.split('/').pop()
          : existing.attachment_url;
        if (path) await req.admin.storage.from('announcements').remove([path]);
      } catch (storageErr) {
        console.warn('Failed to delete storage file:', storageErr.message);
      }
    }
    await req.db.query('DELETE FROM announcements WHERE id = $1', [id]);
    res.sendStatus(204);
  } catch (e) {
    console.error('DELETE /api/announcements/:id error', e);
    sendError(res, 500, e);
  }
});

router.post('/:id/reactions', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const actor = req.auth?.profile;
    const emoji = req.body?.emoji;
    if (!emoji || !REACTION_EMOJIS.includes(emoji)) return res.status(400).json({ error: 'Invalid emoji' });
    const annR = await req.db.query('SELECT allow_reactions FROM announcements WHERE id = $1', [id]);
    const announcement = annR.rows[0];
    if (!announcement) return res.status(404).json({ error: 'Announcement not found' });
    if (!announcement.allow_reactions) return res.status(403).json({ error: 'Reactions are disabled for this announcement' });
    const existR = await req.db.query('SELECT id, emoji FROM announcement_reactions WHERE announcement_id = $1 AND user_id = $2', [id, actor.id]);
    const existing = existR.rows[0];
    if (existing && existing.emoji === emoji) {
      await req.db.query('DELETE FROM announcement_reactions WHERE id = $1', [existing.id]);
    } else if (existing) {
      await req.db.query('UPDATE announcement_reactions SET emoji = $1 WHERE id = $2', [emoji, existing.id]);
    } else {
      await req.db.query('INSERT INTO announcement_reactions (announcement_id, user_id, emoji) VALUES ($1, $2, $3)', [id, actor.id, emoji]);
    }
    const reactions = await fetchReactionSummaries(req, [id], actor.id);
    res.json(reactions[id] || emptyReactionSummary());
  } catch (e) {
    console.error('POST /api/announcements/:id/reactions error', e);
    sendError(res, 500, e);
  }
});

router.post('/:id/comments', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const actor = req.auth?.profile;
    const content = (req.body?.content || '').trim();
    if (!content) return res.status(400).json({ error: 'Comment cannot be empty' });
    const annR = await req.db.query('SELECT allow_comments FROM announcements WHERE id = $1', [id]);
    const announcement = annR.rows[0];
    if (!announcement) return res.status(404).json({ error: 'Announcement not found' });
    if (!announcement.allow_comments) return res.status(403).json({ error: 'Comments are disabled for this announcement' });
    await req.db.query('INSERT INTO announcement_comments (announcement_id, user_id, content) VALUES ($1, $2, $3)', [id, actor.id, content]);
    const comments = await fetchComments(req, [id]);
    res.status(201).json(comments[id] || []);
  } catch (e) {
    console.error('POST /api/announcements/:id/comments error', e);
    sendError(res, 500, e);
  }
});

router.get('/:id/comments', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const comments = await fetchComments(req, [id]);
    res.json(comments[id] || []);
  } catch (e) {
    console.error('GET /api/announcements/:id/comments error', e);
    sendError(res, 500, e);
  }
});

router.delete('/:id/comments/:commentId', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    const { commentId } = req.params;
    const r = await req.db.query('SELECT id, announcement_id, user_id FROM announcement_comments WHERE id = $1', [commentId]);
    const comment = r.rows[0];
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    if (comment.user_id !== actor.id && !isStaffRole(actor.role)) return res.status(403).json({ error: 'Not allowed to delete this comment' });
    await req.db.query('DELETE FROM announcement_comments WHERE id = $1', [commentId]);
    const comments = await fetchComments(req, [comment.announcement_id]);
    res.json(comments[comment.announcement_id] || []);
  } catch (e) {
    console.error('DELETE /api/announcements/:id/comments/:commentId error', e);
    sendError(res, 500, e);
  }
});

module.exports = router;
