const router = require('express').Router();
const auth = require('../middleware/auth');
const { createNotification } = require('./notifications');
const { buildUpdateSet } = require('../lib/db-helpers');

function isStaffRole(role) {
  return ['admin', 'hr'].includes(role || '');
}

router.get('/admin/reasons', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(role)) return res.status(403).json({ error: 'Forbidden' });
    const r = await req.db.query('SELECT * FROM aura_reasons ORDER BY points ASC');
    res.json(r.rows || []);
  } catch (e) {
    console.error('GET /api/aura/admin/reasons error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/admin/reasons', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(role)) return res.status(403).json({ error: 'Forbidden' });
    const { id, name, points, roles, is_active } = req.body || {};
    if (!id || !name || !points || !Array.isArray(roles)) {
      return res.status(400).json({ error: 'id, name, points, and roles are required' });
    }
    if (points <= 0) return res.status(400).json({ error: 'points must be greater than 0' });
    try {
      const r = await req.db.query(
        `INSERT INTO aura_reasons (id, name, points, roles, is_active, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW()) RETURNING *`,
        [id, name, points, roles, is_active !== false]
      );
      res.json(r.rows[0]);
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Reason with this ID already exists' });
      throw err;
    }
  } catch (e) {
    console.error('POST /api/aura/admin/reasons error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.put('/admin/reasons/:id', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(role)) return res.status(403).json({ error: 'Forbidden' });
    const { id } = req.params;
    const { name, points, roles, is_active } = req.body || {};
    const updateData = { updated_at: new Date().toISOString() };
    if (name !== undefined) updateData.name = name;
    if (points !== undefined) {
      if (points <= 0) return res.status(400).json({ error: 'points must be greater than 0' });
      updateData.points = points;
    }
    if (roles !== undefined) {
      if (!Array.isArray(roles)) return res.status(400).json({ error: 'roles must be an array' });
      updateData.roles = roles;
    }
    if (is_active !== undefined) updateData.is_active = is_active;
    const { setClause, values } = buildUpdateSet(updateData, 1);
    if (!setClause) return res.status(400).json({ error: 'No fields to update' });
    const r = await req.db.query(`UPDATE aura_reasons SET ${setClause} WHERE id = $${values.length + 1} RETURNING *`, [...values, id]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Reason not found' });
    res.json(r.rows[0]);
  } catch (e) {
    console.error('PUT /api/aura/admin/reasons/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.delete('/admin/reasons/:id', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(role)) return res.status(403).json({ error: 'Forbidden' });
    const { id } = req.params;
    const r = await req.db.query('DELETE FROM aura_reasons WHERE id = $1 RETURNING id', [id]);
    if (!r.rowCount) return res.status(404).json({ error: 'Reason not found' });
    res.json({ success: true });
  } catch (e) {
    console.error('DELETE /api/aura/admin/reasons/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/admin/shop-items', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(role)) return res.status(403).json({ error: 'Forbidden' });
    const r = await req.db.query('SELECT * FROM aura_shop_items ORDER BY cost ASC');
    res.json(r.rows || []);
  } catch (e) {
    console.error('GET /api/aura/admin/shop-items error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/admin/shop-items', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(role)) return res.status(403).json({ error: 'Forbidden' });
    const { name, description, cost, effort_description, icon_name, image_url, stock_quantity, is_active } = req.body || {};
    if (!name || !cost) return res.status(400).json({ error: 'name and cost are required' });
    if (cost <= 0) return res.status(400).json({ error: 'cost must be greater than 0' });
    const r = await req.db.query(
      `INSERT INTO aura_shop_items (name, description, cost, effort_description, icon_name, image_url, stock_quantity, is_active, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW()) RETURNING *`,
      [name, description || null, cost, effort_description || null, icon_name || null, image_url || null, stock_quantity ?? null, is_active !== false]
    );
    res.json(r.rows[0]);
  } catch (e) {
    console.error('POST /api/aura/admin/shop-items error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.put('/admin/shop-items/:id', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(role)) return res.status(403).json({ error: 'Forbidden' });
    const { id } = req.params;
    const { name, description, cost, effort_description, icon_name, image_url, stock_quantity, is_active } = req.body || {};
    const updateData = { updated_at: new Date().toISOString() };
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (cost !== undefined) { if (cost <= 0) return res.status(400).json({ error: 'cost must be greater than 0' }); updateData.cost = cost; }
    if (effort_description !== undefined) updateData.effort_description = effort_description;
    if (icon_name !== undefined) updateData.icon_name = icon_name;
    if (image_url !== undefined) updateData.image_url = image_url;
    if (stock_quantity !== undefined) updateData.stock_quantity = stock_quantity;
    if (is_active !== undefined) updateData.is_active = is_active;
    const { setClause, values } = buildUpdateSet(updateData, 1);
    if (!setClause) return res.status(400).json({ error: 'No fields to update' });
    const r = await req.db.query(`UPDATE aura_shop_items SET ${setClause} WHERE id = $${values.length + 1} RETURNING *`, [...values, id]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Shop item not found' });
    res.json(r.rows[0]);
  } catch (e) {
    console.error('PUT /api/aura/admin/shop-items/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.delete('/admin/shop-items/:id', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(role)) return res.status(403).json({ error: 'Forbidden' });
    const { id } = req.params;
    const check = await req.db.query('SELECT id FROM aura_shop_items WHERE id = $1', [id]);
    if (!check.rows[0]) return res.status(404).json({ error: 'Shop item not found' });
    const red = await req.db.query('SELECT id FROM aura_redemptions WHERE shop_item_id = $1', [id]);
    const redemptions = red.rows || [];
    if (redemptions.length > 0) {
      await req.db.query('DELETE FROM aura_redemptions WHERE shop_item_id = $1', [id]);
    }
    await req.db.query('DELETE FROM aura_shop_items WHERE id = $1', [id]);
    res.json({ success: true, deleted_redemptions: redemptions.length });
  } catch (e) {
    console.error('DELETE /api/aura/admin/shop-items/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/admin/monthly-limits', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(role)) return res.status(403).json({ error: 'Forbidden' });
    const r = await req.db.query('SELECT * FROM aura_monthly_limits ORDER BY role ASC');
    res.json(r.rows || []);
  } catch (e) {
    console.error('GET /api/aura/admin/monthly-limits error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.put('/admin/monthly-limits/:role', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(role)) return res.status(403).json({ error: 'Forbidden' });
    const { role: targetRole } = req.params;
    const { limit_amount } = req.body || {};
    if (!limit_amount || limit_amount <= 0) return res.status(400).json({ error: 'limit_amount must be greater than 0' });
    if (!['employee', 'manager', 'hr', 'admin'].includes(targetRole)) return res.status(400).json({ error: 'Invalid role' });
    const r = await req.db.query(
      `INSERT INTO aura_monthly_limits (role, limit_amount, updated_at, updated_by)
       VALUES ($1, $2, NOW(), $3)
       ON CONFLICT (role) DO UPDATE SET limit_amount = $2, updated_at = NOW(), updated_by = $3
       RETURNING *`,
      [targetRole, limit_amount, req.auth.profile.id]
    );
    res.json(r.rows[0]);
  } catch (e) {
    console.error('PUT /api/aura/admin/monthly-limits/:role error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/admin/redemptions', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(role)) return res.status(403).json({ error: 'Forbidden' });
    const status = req.query.status;
    const q = status
      ? `SELECT r.*, p.full_name as user_full_name, p.email as user_email, p.avatar_url as user_avatar_url,
         si.name as shop_item_name, si.cost as shop_item_cost, si.icon_name as shop_item_icon_name,
         fp.full_name as fulfilled_by_name, fp.email as fulfilled_by_email
         FROM aura_redemptions r
         LEFT JOIN profiles p ON p.id = r.user_id
         LEFT JOIN aura_shop_items si ON si.id = r.shop_item_id
         LEFT JOIN profiles fp ON fp.id = r.fulfilled_by
         WHERE r.status = $1 ORDER BY r.created_at DESC LIMIT 100`
      : `SELECT r.*, p.full_name as user_full_name, p.email as user_email, p.avatar_url as user_avatar_url,
         si.name as shop_item_name, si.cost as shop_item_cost, si.icon_name as shop_item_icon_name,
         fp.full_name as fulfilled_by_name, fp.email as fulfilled_by_email
         FROM aura_redemptions r
         LEFT JOIN profiles p ON p.id = r.user_id
         LEFT JOIN aura_shop_items si ON si.id = r.shop_item_id
         LEFT JOIN profiles fp ON fp.id = r.fulfilled_by
         ORDER BY r.created_at DESC LIMIT 100`;
    const params = status ? [status] : [];
    const r = await req.db.query(q, params);
    const rows = (r.rows || []).map((row) => ({
      ...row,
      user: row.user_id ? { id: row.user_id, full_name: row.user_full_name, email: row.user_email, avatar_url: row.user_avatar_url } : null,
      shop_item: row.shop_item_id ? { id: row.shop_item_id, name: row.shop_item_name, cost: row.shop_item_cost, icon_name: row.shop_item_icon_name } : null,
      fulfilled_by_user: row.fulfilled_by ? { id: row.fulfilled_by, full_name: row.fulfilled_by_name, email: row.fulfilled_by_email } : null,
    }));
    res.json(rows);
  } catch (e) {
    console.error('GET /api/aura/admin/redemptions error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.put('/admin/redemptions/:id/fulfill', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(role)) return res.status(403).json({ error: 'Forbidden' });
    const { id } = req.params;
    const { notes } = req.body || {};
    const fetch = await req.db.query(
      'SELECT r.user_id, r.shop_item_id, si.name as shop_item_name FROM aura_redemptions r LEFT JOIN aura_shop_items si ON si.id = r.shop_item_id WHERE r.id = $1',
      [id]
    );
    const redemptionBefore = fetch.rows[0];
    if (!redemptionBefore) return res.status(404).json({ error: 'Redemption not found' });
    const upd = await req.db.query(
      `UPDATE aura_redemptions SET status = 'fulfilled', fulfilled_at = NOW(), fulfilled_by = $1, notes = $2, updated_at = NOW() WHERE id = $3 RETURNING *`,
      [req.auth.profile.id, notes || null, id]
    );
    const data = upd.rows[0];
    if (!data) return res.status(404).json({ error: 'Redemption not found' });
    if (redemptionBefore.user_id) {
      const shopItemName = redemptionBefore.shop_item_name || 'your reward';
      await createNotification(req.db.query, redemptionBefore.user_id, 'aura_redemption_fulfilled', 'Aura Redemption Fulfilled',
        `Your redemption for "${shopItemName}" has been fulfilled! ${notes ? `Notes: ${notes}` : ''}`, '/aura',
        { redemption_id: id, shop_item_id: redemptionBefore.shop_item_id, fulfilled_by: req.auth.profile.id, notes: notes || null }
      ).catch((err) => console.error('Error creating fulfillment notification:', err));
    }
    res.json(data);
  } catch (e) {
    console.error('PUT /api/aura/admin/redemptions/:id/fulfill error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.put('/admin/redemptions/:id/cancel', auth, async (req, res) => {
  try {
    const role = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(role)) return res.status(403).json({ error: 'Forbidden' });
    const { id } = req.params;
    const { notes } = req.body || {};
    const r = await req.db.query(
      `UPDATE aura_redemptions SET status = 'cancelled', notes = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [notes || null, id]
    );
    if (!r.rows[0]) return res.status(404).json({ error: 'Redemption not found' });
    res.json(r.rows[0]);
  } catch (e) {
    console.error('PUT /api/aura/admin/redemptions/:id/cancel error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
