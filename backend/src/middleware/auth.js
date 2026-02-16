const { query } = require('../lib/database');
const { verifyToken } = require('../lib/auth');

module.exports = async function auth(req, res, next) {
  try {
    const hdr = req.headers.authorization || '';
    const token = hdr.startsWith('Bearer ') ? hdr.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Missing Bearer token' });

    const decoded = verifyToken(token);
    if (!decoded) return res.status(401).json({ error: 'Invalid token' });

    const result = await query(
      `SELECT id, email, full_name, role, department, reporting_manager_id, is_active
       FROM profiles WHERE id = $1`,
      [decoded.id]
    );
    const profile = result.rows[0];

    if (!profile) return res.status(403).json({ error: 'Profile not found' });
    if (profile.is_active === false) {
      return res.status(403).json({ error: 'Account has been deactivated. Please contact your administrator.' });
    }

    req.auth = {
      user: { id: profile.id, email: profile.email, role: profile.role },
      profile,
      token,
    };
    next();
  } catch (e) {
    console.error('auth middleware error:', e);
    res.status(500).json({ error: 'Auth middleware crashed' });
  }
};
