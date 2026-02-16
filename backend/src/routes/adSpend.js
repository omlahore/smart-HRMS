const router = require('express').Router();
const auth = require('../middleware/auth');
const { buildUpdateSet } = require('../lib/db-helpers');

const GST_RATE = 0.18;
const VALID_PLATFORMS = ['facebook', 'google', 'linkedin', 'instagram', 'twitter', 'other'];
const VALID_STATUSES = ['pending', 'approved', 'invoiced'];

router.get('/', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    if (!['admin', 'hr', 'manager'].includes(actor.role || 'employee')) return res.status(403).json({ error: 'Access denied' });
    const { client_id, platform, month, status } = req.query;
    let q = `SELECT a.id, a.client_id, a.platform, a.base_amount, a.gst_amount, a.total_amount, a.spend_date, a.proof_url, a.notes, a.is_billable, a.billing_status, a.logged_by, a.created_at, a.updated_at,
             c.id as client_id_ref, c.company_name, c.client_metadata,
             p.id as profile_id, p.full_name, p.email
             FROM ad_spend_logs a
             LEFT JOIN clients c ON c.id = a.client_id
             LEFT JOIN profiles p ON p.id = a.logged_by
             WHERE 1=1`;
    const params = [];
    let idx = 1;
    if (client_id) { q += ` AND a.client_id = $${idx}`; params.push(client_id); idx++; }
    if (platform && VALID_PLATFORMS.includes(platform)) { q += ` AND a.platform = $${idx}`; params.push(platform); idx++; }
    if (month) { q += ` AND a.spend_date >= $${idx} AND a.spend_date <= $${idx + 1}`; params.push(`${month}-01`, `${month}-31`); idx += 2; }
    if (status && VALID_STATUSES.includes(status)) { q += ` AND a.billing_status = $${idx}`; params.push(status); idx++; }
    q += ' ORDER BY a.spend_date DESC';
    const r = await req.db.query(q, params);
    const rows = (r.rows || []).map((row) => ({
      id: row.id,
      client_id: row.client_id,
      platform: row.platform,
      base_amount: row.base_amount,
      gst_amount: row.gst_amount,
      total_amount: row.total_amount,
      spend_date: row.spend_date,
      proof_url: row.proof_url,
      notes: row.notes,
      is_billable: row.is_billable,
      billing_status: row.billing_status,
      logged_by: row.logged_by,
      created_at: row.created_at,
      updated_at: row.updated_at,
      clients: row.client_id_ref ? { id: row.client_id_ref, company_name: row.company_name, client_metadata: row.client_metadata } : null,
      profiles: row.profile_id ? { id: row.profile_id, full_name: row.full_name, email: row.email } : null,
    }));
    res.json(rows);
  } catch (e) {
    console.error('GET /api/ad-spend error:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/summary', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    if (!['admin', 'hr', 'manager'].includes(actor.role || 'employee')) return res.status(403).json({ error: 'Access denied' });
    const { month } = req.query;
    if (!month) return res.status(400).json({ error: 'Month parameter is required (YYYY-MM)' });
    const monthStart = `${month}-01`;
    const monthEnd = `${month}-31`;
    const r = await req.db.query(
      `SELECT a.id, a.client_id, a.platform, a.base_amount, a.gst_amount, a.total_amount, a.spend_date, a.is_billable, a.billing_status, c.id as cid, c.company_name
       FROM ad_spend_logs a LEFT JOIN clients c ON c.id = a.client_id
       WHERE a.spend_date >= $1 AND a.spend_date <= $2 AND a.is_billable = true ORDER BY a.client_id`,
      [monthStart, monthEnd]
    );
    const data = r.rows || [];
    const clientSummary = {};
    data.forEach((entry) => {
      const clientId = entry.client_id;
      if (!clientSummary[clientId]) {
        clientSummary[clientId] = { client_id: clientId, client_name: entry.company_name || 'Unknown', platforms: {}, total_base: 0, total_gst: 0, total_amount: 0, entries_count: 0 };
      }
      const s = clientSummary[clientId];
      s.total_base += parseFloat(entry.base_amount) || 0;
      s.total_gst += parseFloat(entry.gst_amount) || 0;
      s.total_amount += parseFloat(entry.total_amount) || 0;
      s.entries_count += 1;
      if (!s.platforms[entry.platform]) s.platforms[entry.platform] = { base: 0, gst: 0, total: 0, count: 0 };
      s.platforms[entry.platform].base += parseFloat(entry.base_amount) || 0;
      s.platforms[entry.platform].gst += parseFloat(entry.gst_amount) || 0;
      s.platforms[entry.platform].total += parseFloat(entry.total_amount) || 0;
      s.platforms[entry.platform].count += 1;
    });
    const summaryList = Object.values(clientSummary);
    const grandTotal = summaryList.reduce((acc, c) => ({ base: acc.base + c.total_base, gst: acc.gst + c.total_gst, total: acc.total + c.total_amount, entries: acc.entries + c.entries_count }), { base: 0, gst: 0, total: 0, entries: 0 });
    res.json({ month, clients: summaryList, grand_total: grandTotal });
  } catch (e) {
    console.error('GET /api/ad-spend/summary error:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    if (!['admin', 'hr', 'manager'].includes(actor.role || 'employee')) return res.status(403).json({ error: 'Access denied' });
    const { client_id, platform, base_amount, spend_date, proof_url, notes } = req.body;
    if (!client_id) return res.status(422).json({ error: 'Client is required' });
    if (!platform || !VALID_PLATFORMS.includes(platform.toLowerCase())) return res.status(422).json({ error: 'Valid platform is required' });
    if (!base_amount || isNaN(parseFloat(base_amount)) || parseFloat(base_amount) <= 0) return res.status(422).json({ error: 'Valid base amount is required' });
    if (!spend_date) return res.status(422).json({ error: 'Spend date is required' });
    const clientR = await req.db.query('SELECT id, company_name, client_metadata FROM clients WHERE id = $1', [client_id]);
    const client = clientR.rows[0];
    if (!client) return res.status(404).json({ error: 'Client not found' });
    const metadata = client.client_metadata || {};
    const adPaymentMode = metadata.ad_payment_mode || 'DIRECT';
    const isBillable = adPaymentMode === 'AGENCY';
    if (isBillable && !proof_url) return res.status(422).json({ error: 'Screenshot proof is required for Agency Pay clients' });
    const baseAmountNum = parseFloat(base_amount);
    const gstAmount = isBillable ? baseAmountNum * GST_RATE : 0;
    const totalAmount = baseAmountNum + gstAmount;
    const r = await req.db.query(
      `INSERT INTO ad_spend_logs (client_id, platform, base_amount, gst_amount, total_amount, spend_date, proof_url, notes, is_billable, billing_status, logged_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending', $10)
       RETURNING id, client_id, platform, base_amount, gst_amount, total_amount, spend_date, proof_url, notes, is_billable, billing_status, logged_by, created_at`,
      [client_id, platform.toLowerCase(), baseAmountNum, gstAmount, totalAmount, spend_date, proof_url || null, notes?.trim() || null, isBillable, actor.id]
    );
    const row = r.rows[0];
    res.status(201).json({
      ...row,
      clients: { id: client.id, company_name: client.company_name },
      message: isBillable ? `Ad spend logged. GST (${GST_RATE * 100}%) auto-calculated. Total to bill: ₹${totalAmount.toFixed(2)}` : 'Ad spend logged as record-only (non-billable). Client pays directly.',
    });
  } catch (e) {
    console.error('POST /api/ad-spend error:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    if (!['admin', 'hr', 'manager'].includes(actor.role || 'employee')) return res.status(403).json({ error: 'Access denied' });
    const { id } = req.params;
    const { platform, base_amount, spend_date, proof_url, notes } = req.body;
    const existR = await req.db.query('SELECT a.*, c.client_metadata FROM ad_spend_logs a LEFT JOIN clients c ON c.id = a.client_id WHERE a.id = $1', [id]);
    const existing = existR.rows[0];
    if (!existing) return res.status(404).json({ error: 'Ad spend entry not found' });
    const patch = { updated_at: new Date().toISOString() };
    if (platform && VALID_PLATFORMS.includes(platform.toLowerCase())) patch.platform = platform.toLowerCase();
    if (base_amount !== undefined && !isNaN(parseFloat(base_amount))) {
      const newBase = parseFloat(base_amount);
      const metadata = existing.client_metadata || {};
      const isBillable = (metadata.ad_payment_mode || 'DIRECT') === 'AGENCY';
      patch.base_amount = newBase;
      patch.gst_amount = isBillable ? newBase * GST_RATE : 0;
      patch.total_amount = newBase + (isBillable ? newBase * GST_RATE : 0);
    }
    if (spend_date !== undefined) patch.spend_date = spend_date;
    if (proof_url !== undefined) patch.proof_url = proof_url;
    if (notes !== undefined) patch.notes = notes?.trim() || null;
    const { setClause, values } = buildUpdateSet(patch, 1);
    if (!setClause) return res.status(400).json({ error: 'No fields to update' });
    const r = await req.db.query(`UPDATE ad_spend_logs SET ${setClause} WHERE id = $${values.length + 1} RETURNING *`, [...values, id]);
    res.json(r.rows[0]);
  } catch (e) {
    console.error('PATCH /api/ad-spend/:id error:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id/status', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    if (!['admin', 'hr', 'manager'].includes(actor.role || 'employee')) return res.status(403).json({ error: 'Access denied' });
    const { id } = req.params;
    const { status } = req.body;
    if (!status || !VALID_STATUSES.includes(status)) return res.status(422).json({ error: 'Valid status required (pending, approved, invoiced)' });
    const r = await req.db.query(`UPDATE ad_spend_logs SET billing_status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`, [status, id]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json(r.rows[0]);
  } catch (e) {
    console.error('PATCH /api/ad-spend/:id/status error:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.delete('/:id', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!actor) return res.status(401).json({ error: 'Unauthorized' });
    if (!['admin', 'hr', 'manager'].includes(actor.role || 'employee')) return res.status(403).json({ error: 'Access denied' });
    const { id } = req.params;
    await req.db.query('DELETE FROM ad_spend_logs WHERE id = $1', [id]);
    res.json({ success: true });
  } catch (e) {
    console.error('DELETE /api/ad-spend/:id error:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
