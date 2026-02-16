const router = require('express').Router();
const auth = require('../middleware/auth');
const { createNotification } = require('./notifications');

function isStaffRole(role) {
  return ['admin', 'hr'].includes(role || '');
}

const FALLBACK_AURA_REASONS = {
  'high-five': { name: 'High Five', points: 10, roles: ['admin', 'hr', 'manager', 'employee'] },
  'helping-hand': { name: 'Helping Hand', points: 10, roles: ['admin', 'hr', 'manager', 'employee'] },
  'quick-turnaround': { name: 'Quick Turnaround', points: 20, roles: ['admin', 'hr', 'manager'] },
  'meeting-deadline': { name: 'Meeting Deadline', points: 30, roles: ['admin', 'hr', 'manager'] },
  'proactivity': { name: 'Proactivity', points: 50, roles: ['admin', 'hr', 'manager'] },
  'star-performer': { name: 'Star Performer', points: 100, roles: ['admin', 'hr'] },
};

const FALLBACK_MONTHLY_LIMITS = { employee: 200, manager: 800, hr: 2000, admin: 2000 };

async function getAuraReasons(req) {
  try {
    const r = await req.db.query('SELECT * FROM aura_reasons WHERE is_active = true ORDER BY points ASC');
    const data = r.rows;
    if (!data || data.length === 0) return FALLBACK_AURA_REASONS;
    const reasons = {};
    for (const row of data) {
      reasons[row.id] = { name: row.name, points: row.points, roles: row.roles || [] };
    }
    return reasons;
  } catch (e) {
    console.warn('Error fetching aura reasons from DB, using fallback:', e);
    return FALLBACK_AURA_REASONS;
  }
}

async function getMonthlyLimits(req) {
  try {
    const r = await req.db.query('SELECT * FROM aura_monthly_limits');
    const data = r.rows;
    if (!data || data.length === 0) return FALLBACK_MONTHLY_LIMITS;
    const limits = {};
    for (const row of data) limits[row.role] = row.limit_amount;
    return limits;
  } catch (e) {
    console.warn('Error fetching monthly limits from DB, using fallback:', e);
    return FALLBACK_MONTHLY_LIMITS;
  }
}

function calculateLevel(lifetimeXp) {
  return Math.max(1, Math.floor(lifetimeXp / 1000) + 1);
}

router.get('/points', auth, async (req, res) => {
  try {
    const uid = req.auth.profile.id;
    try {
      const r = await req.db.query('SELECT id, spendable_aura, lifetime_xp FROM profiles WHERE id = $1', [uid]);
      const profile = r.rows[0];
      const spendableAura = profile?.spendable_aura != null ? profile.spendable_aura : 0;
      const lifetimeXp = profile?.lifetime_xp != null ? profile.lifetime_xp : 0;
      return res.json({
        spendable_aura: spendableAura,
        lifetime_xp: lifetimeXp,
        level: calculateLevel(lifetimeXp),
        userId: uid,
      });
    } catch (err) {
      if (err.message?.includes('column') && (err.message?.includes('spendable_aura') || err.message?.includes('lifetime_xp'))) {
        return res.json({ spendable_aura: 0, lifetime_xp: 0, level: 1, userId: uid });
      }
      throw err;
    }
  } catch (e) {
    console.error('GET /api/aura/points error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/award', auth, async (req, res) => {
  try {
    const uid = req.auth.profile.id;
    const { points, reason } = req.body || {};
    if (!points || typeof points !== 'number' || points <= 0) return res.status(400).json({ error: 'Valid points amount is required' });
    const r = await req.db.query('SELECT spendable_aura, lifetime_xp FROM profiles WHERE id = $1', [uid]);
    const profile = r.rows[0];
    const currentSpendable = profile?.spendable_aura ?? 0;
    const currentLifetime = profile?.lifetime_xp ?? 0;
    const newSpendable = currentSpendable + points;
    const newLifetime = currentLifetime + points;
    await req.db.query('UPDATE profiles SET spendable_aura = $1, lifetime_xp = $2 WHERE id = $3', [newSpendable, newLifetime, uid]);
    res.json({ points: newSpendable, awarded: points, reason: reason || 'Timesheet completion' });
  } catch (e) {
    console.error('POST /api/aura/award error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/history', auth, async (req, res) => {
  try {
    const uid = req.auth.profile.id;
    try {
      const r = await req.db.query(
        `SELECT t.id, t.points, t.reason, t.note, t.created_at, t.giver_id, t.receiver_id,
         g.full_name as giver_name, g.email as giver_email, g.avatar_url as giver_avatar,
         rec.full_name as receiver_name, rec.email as receiver_email, rec.avatar_url as receiver_avatar
         FROM aura_transactions t
         LEFT JOIN profiles g ON g.id = t.giver_id
         LEFT JOIN profiles rec ON rec.id = t.receiver_id
         WHERE t.receiver_id = $1 OR t.giver_id = $1
         ORDER BY t.created_at DESC LIMIT 100`,
        [uid]
      );
      const transactions = r.rows || [];
      const history = transactions.map((t) => {
        const isReceived = t.receiver_id === uid;
        const otherPerson = isReceived ? { full_name: t.giver_name, email: t.giver_email, avatar_url: t.giver_avatar } : { full_name: t.receiver_name, email: t.receiver_email, avatar_url: t.receiver_avatar };
        return {
          id: t.id,
          points: t.points,
          reason: t.reason,
          note: t.note,
          created_at: t.created_at,
          type: isReceived ? 'received' : 'given',
          other_name: otherPerson?.full_name || 'Unknown',
          other_email: otherPerson?.email || '',
          other_avatar: otherPerson?.avatar_url || null,
        };
      });
      res.json(history);
    } catch (err) {
      if (err.message?.includes('does not exist')) return res.json([]);
      throw err;
    }
  } catch (e) {
    console.error('GET /api/aura/history error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/reasons', auth, async (req, res) => {
  try {
    const role = req.auth.profile.role || 'employee';
    const AURA_REASONS = await getAuraReasons(req);
    const availableReasons = Object.entries(AURA_REASONS)
      .filter(([_, reason]) => reason.roles.includes(role))
      .map(([key, reason]) => ({ id: key, name: reason.name, points: reason.points }));
    res.json(availableReasons);
  } catch (e) {
    console.error('GET /api/aura/reasons error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/colleagues', auth, async (req, res) => {
  try {
    const uid = req.auth.profile.id;
    const term = (req.query.q || '').toString().trim();
    let q = 'SELECT id, email, full_name, avatar_url, role, department FROM profiles WHERE id != $1 ORDER BY full_name ASC NULLS LAST LIMIT 100';
    const params = [uid];
    if (term) {
      q = 'SELECT id, email, full_name, avatar_url, role, department FROM profiles WHERE id != $1 AND (email ILIKE $2 OR full_name ILIKE $2) ORDER BY full_name ASC NULLS LAST LIMIT 100';
      params.push(`%${term}%`);
    }
    const r = await req.db.query(q, params);
    res.json(r.rows || []);
  } catch (e) {
    console.error('GET /api/aura/colleagues error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/monthly-limit', auth, async (req, res) => {
  try {
    const uid = req.auth.profile.id;
    const role = req.auth.profile.role || 'employee';
    const MONTHLY_LIMITS = await getMonthlyLimits(req);
    const monthlyLimit = MONTHLY_LIMITS[role] || MONTHLY_LIMITS.employee;
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    try {
      const r = await req.db.query('SELECT points FROM aura_transactions WHERE giver_id = $1 AND created_at >= $2', [uid, startOfMonth]);
      const used = (r.rows || []).reduce((sum, t) => sum + (t.points || 0), 0);
      const remaining = Math.max(0, monthlyLimit - used);
      res.json({ limit: monthlyLimit, used, remaining });
    } catch (err) {
      if (err.message?.includes('does not exist')) return res.json({ limit: monthlyLimit, used: 0, remaining: monthlyLimit });
      throw err;
    }
  } catch (e) {
    console.error('GET /api/aura/monthly-limit error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/give', auth, async (req, res) => {
  try {
    const giverId = req.auth.profile.id;
    const giverRole = req.auth.profile.role || 'employee';
    const { receiver_id, reason, note } = req.body || {};
    const AURA_REASONS = await getAuraReasons(req);
    const MONTHLY_LIMITS = await getMonthlyLimits(req);
    if (!receiver_id) return res.status(400).json({ error: 'receiver_id is required' });
    if (!reason || !AURA_REASONS[reason]) return res.status(400).json({ error: 'Valid reason is required' });
    if (receiver_id === giverId) return res.status(400).json({ error: 'Cannot give Aura to yourself' });
    const reasonDef = AURA_REASONS[reason];
    if (!reasonDef.roles.includes(giverRole)) return res.status(403).json({ error: 'You do not have permission to use this reason' });
    const monthlyLimit = MONTHLY_LIMITS[giverRole] || MONTHLY_LIMITS.employee;
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    let used = 0;
    try {
      const r = await req.db.query('SELECT points FROM aura_transactions WHERE giver_id = $1 AND created_at >= $2', [giverId, startOfMonth]);
      used = (r.rows || []).reduce((sum, t) => sum + (t.points || 0), 0);
    } catch (_) {}
    if (used + reasonDef.points > monthlyLimit) {
      return res.status(400).json({ error: `Monthly limit exceeded. You have ${monthlyLimit - used} Aura remaining this month.` });
    }
    const rec = await req.db.query('SELECT id, is_active, spendable_aura, lifetime_xp FROM profiles WHERE id = $1', [receiver_id]);
    const receiver = rec.rows[0];
    if (!receiver) return res.status(404).json({ error: 'Receiver not found' });
    const currentSpendable = receiver.spendable_aura ?? 0;
    const currentLifetime = receiver.lifetime_xp ?? 0;
    const newSpendable = currentSpendable + reasonDef.points;
    const newLifetime = currentLifetime + reasonDef.points;
    await req.db.query('UPDATE profiles SET spendable_aura = $1, lifetime_xp = $2 WHERE id = $3', [newSpendable, newLifetime, receiver_id]);
    try {
      await req.db.query(
        'INSERT INTO aura_transactions (giver_id, receiver_id, points, reason, note) VALUES ($1, $2, $3, $4, $5)',
        [giverId, receiver_id, reasonDef.points, reasonDef.name, note || null]
      );
    } catch (_) {}
    res.json({ success: true, points: reasonDef.points, receiver_spendable: newSpendable, receiver_lifetime: newLifetime });
  } catch (e) {
    console.error('POST /api/aura/give error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/shop-items', auth, async (req, res) => {
  try {
    try {
      const r = await req.db.query('SELECT * FROM aura_shop_items WHERE is_active = true ORDER BY cost ASC');
      res.json(r.rows || []);
    } catch (err) {
      if (err.message?.includes('does not exist') || err.message?.includes('relation')) return res.json([]);
      throw err;
    }
  } catch (e) {
    console.error('GET /api/aura/shop-items error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/redeem', auth, async (req, res) => {
  try {
    const userId = req.auth.profile.id;
    const { shop_item_id } = req.body || {};
    if (!shop_item_id) return res.status(400).json({ error: 'shop_item_id is required' });
    const itemR = await req.db.query('SELECT * FROM aura_shop_items WHERE id = $1 AND is_active = true', [shop_item_id]);
    const shopItem = itemR.rows[0];
    if (!shopItem) return res.status(404).json({ error: 'Shop item not found or inactive' });
    if (shopItem.stock_quantity !== null && shopItem.stock_quantity <= 0) return res.status(400).json({ error: 'Item is out of stock' });
    const profR = await req.db.query('SELECT spendable_aura FROM profiles WHERE id = $1', [userId]);
    const profile = profR.rows[0];
    if (!profile) return res.status(404).json({ error: 'User not found' });
    const currentBalance = profile.spendable_aura || 0;
    if (currentBalance < shopItem.cost) return res.status(400).json({ error: 'Insufficient Aura balance' });
    const newBalance = currentBalance - shopItem.cost;
    await req.db.query('UPDATE profiles SET spendable_aura = $1 WHERE id = $2', [newBalance, userId]);
    if (shopItem.stock_quantity !== null) {
      await req.db.query('UPDATE aura_shop_items SET stock_quantity = stock_quantity - 1 WHERE id = $1', [shop_item_id]).catch(() => {});
    }
    let redemption = null;
    try {
      const redR = await req.db.query(
        'INSERT INTO aura_redemptions (user_id, shop_item_id, cost, status) VALUES ($1, $2, $3, $4) RETURNING *',
        [userId, shop_item_id, shopItem.cost, 'pending']
      );
      redemption = redR.rows[0];
    } catch (_) {}
    if (redemption) {
      const hrR = await req.db.query("SELECT id FROM profiles WHERE role IN ('hr', 'admin') AND is_active = true");
      const hrUsers = hrR.rows || [];
      const userR = await req.db.query('SELECT full_name, email FROM profiles WHERE id = $1', [userId]);
      const userProfile = userR.rows[0];
      const userName = userProfile?.full_name || userProfile?.email || 'An employee';
      for (const hrUser of hrUsers) {
        createNotification(req.db.query, hrUser.id, 'aura_redemption_request', 'New Aura Redemption Request',
          `${userName} redeemed "${shopItem.name}" for ${shopItem.cost} Aura. Fulfillment pending.`, '/aura-admin?tab=fulfillment',
          { redemption_id: redemption.id, shop_item_id, user_id: userId, cost: shopItem.cost }
        ).catch((err) => console.error('Error creating redemption notification:', err));
      }
    }
    res.json({ success: true, new_balance: newBalance, redemption });
  } catch (e) {
    console.error('POST /api/aura/redeem error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/my-redemptions', auth, async (req, res) => {
  try {
    const userId = req.auth.profile.id;
    try {
      const r = await req.db.query(
        `SELECT red.*, si.id as shop_item_id, si.name as shop_item_name, si.cost as shop_item_cost, si.icon_name as shop_item_icon_name,
         fp.id as fulfilled_by_id, fp.full_name as fulfilled_by_name, fp.email as fulfilled_by_email
         FROM aura_redemptions red
         LEFT JOIN aura_shop_items si ON si.id = red.shop_item_id
         LEFT JOIN profiles fp ON fp.id = red.fulfilled_by
         WHERE red.user_id = $1 ORDER BY red.created_at DESC LIMIT 50`,
        [userId]
      );
      const rows = (r.rows || []).map((row) => ({
        ...row,
        shop_item: row.shop_item_id ? { id: row.shop_item_id, name: row.shop_item_name, cost: row.shop_item_cost, icon_name: row.shop_item_icon_name } : null,
        fulfilled_by_user: row.fulfilled_by_id ? { id: row.fulfilled_by_id, full_name: row.fulfilled_by_name, email: row.fulfilled_by_email } : null,
      }));
      res.json(rows);
    } catch (err) {
      if (err.message?.includes('does not exist')) return res.json([]);
      throw err;
    }
  } catch (e) {
    console.error('GET /api/aura/my-redemptions error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/top-earners', auth, async (req, res) => {
  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    try {
      const r = await req.db.query(
        `SELECT t.points, t.receiver_id, p.full_name, p.avatar_url
         FROM aura_transactions t
         LEFT JOIN profiles p ON p.id = t.receiver_id
         WHERE t.created_at >= $1`,
        [startOfMonth]
      );
      const earnerMap = {};
      for (const t of r.rows || []) {
        const rid = t.receiver_id;
        if (!rid) continue;
        if (!earnerMap[rid]) earnerMap[rid] = { id: rid, full_name: t.full_name || 'Unknown', avatar_url: t.avatar_url || null, points: 0 };
        earnerMap[rid].points += (t.points || 0);
      }
      const topEarners = Object.values(earnerMap).sort((a, b) => b.points - a.points).slice(0, 5);
      res.json(topEarners);
    } catch (err) {
      if (err.message?.includes('does not exist')) return res.json([]);
      throw err;
    }
  } catch (e) {
    console.error('GET /api/aura/top-earners error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
