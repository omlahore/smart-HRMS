const router = require('express').Router();
const auth = require('../middleware/auth');
const { query } = require('../lib/database');
const { verifyPassword, generateToken, hashPassword } = require('../lib/auth');

/**
 * POST /api/auth/login
 * Body: { email: string, password: string }
 * Returns: { token, user: { id, email, full_name, role, ... } }
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const normEmail = String(email).trim().toLowerCase();
    const result = await query(
      `SELECT id, email, full_name, role, department, designation, is_active, password_hash,
              avatar_url, reporting_manager_id, has_seen_change_password_prompt, has_reviewed_personal_info
       FROM profiles WHERE email = $1`,
      [normEmail]
    );

    const profile = result.rows[0];
    if (!profile) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (!profile.is_active) {
      return res.status(403).json({ error: 'Account has been deactivated. Please contact your administrator.' });
    }

    const valid = await verifyPassword(password, profile.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = generateToken({
      id: profile.id,
      email: profile.email,
      role: profile.role,
    });

    const { password_hash: _, ...userWithoutPassword } = profile;
    res.json({
      token,
      user: {
        id: userWithoutPassword.id,
        email: userWithoutPassword.email,
        full_name: userWithoutPassword.full_name,
        role: userWithoutPassword.role,
        department: userWithoutPassword.department,
        designation: userWithoutPassword.designation,
        avatar_url: userWithoutPassword.avatar_url,
        reporting_manager_id: userWithoutPassword.reporting_manager_id,
        has_seen_change_password_prompt: userWithoutPassword.has_seen_change_password_prompt ?? false,
        has_reviewed_personal_info: userWithoutPassword.has_reviewed_personal_info ?? false,
      },
    });
  } catch (e) {
    console.error('POST /api/auth/login error:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * POST /api/auth/logout
 * Client should discard the token. No server-side session to invalidate with JWT.
 */
router.post('/logout', (_req, res) => {
  res.json({ message: 'Logged out successfully' });
});

/**
 * POST /api/auth/change-password
 * Body: { current_password: string, new_password: string }
 * Requires: Authorization: Bearer <token>
 */
router.post('/change-password', auth, async (req, res) => {
  try {
    const userId = req.auth?.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { current_password, new_password } = req.body || {};
    if (!current_password || !new_password) {
      return res.status(400).json({ error: 'Current password and new password are required' });
    }

    if (new_password.length < 4) {
      return res.status(400).json({ error: 'New password must be at least 4 characters' });
    }

    const result = await query(
      'SELECT password_hash FROM profiles WHERE id = $1',
      [userId]
    );
    const profile = result.rows[0];
    if (!profile) {
      return res.status(404).json({ error: 'User not found' });
    }

    const valid = await verifyPassword(current_password, profile.password_hash);
    if (!valid) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    const newHash = await hashPassword(new_password);
    await query(
      'UPDATE profiles SET password_hash = $1, has_seen_change_password_prompt = true, updated_at = NOW() WHERE id = $2',
      [newHash, userId]
    );

    res.json({ message: 'Password changed successfully' });
  } catch (e) {
    console.error('POST /api/auth/change-password error:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
