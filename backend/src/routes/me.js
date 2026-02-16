const router = require('express').Router();
const auth = require('../middleware/auth');
const { buildUpdateSet } = require('../lib/db-helpers');

/** GET /api/me - current user's profile */
router.get('/', auth, async (req, res) => {
  try {
    const uid = req.auth.user.id;

    const result = await req.db.query(
      `SELECT id, email, full_name, role, department, designation, position, hire_date, avatar_url,
              phone, location, linkedin_url, reporting_manager_id, is_active,
              has_seen_change_password_prompt, has_reviewed_personal_info,
              first_name, last_name, date_of_birth, gender, marital_status, personal_email, mobile_number,
              permanent_address_line1, permanent_address_line2, permanent_city, permanent_state, permanent_pin,
              communication_address_line1, communication_address_line2, communication_city, communication_state, communication_pin,
              work_role, nature_of_work, work_location, date_of_joining, source_of_hire,
              bank_holder_name, bank_account_number, bank_ifsc, bank_name, bank_branch, pan, aadhaar,
              emergency_contacts, nominees,
              policy_acknowledged, terms_accepted, data_consent, e_signature, consent_date,
              has_seen_welcome_animation
       FROM profiles WHERE id = $1`,
      [uid]
    );

    const data = result.rows[0];
    if (!data) {
      return res.status(404).json({ error: 'Profile not found' });
    }
    if (data.is_active === false) {
      return res.status(403).json({ error: 'Account has been deactivated. Please contact your administrator.' });
    }

    let avatarUrl = data.avatar_url || null;
    if (avatarUrl && !avatarUrl.includes('://')) {
      const { data: urlData } = await req.admin.storage.from('avatars').createSignedUrl(avatarUrl, 86400);
      if (urlData?.signedUrl) avatarUrl = urlData.signedUrl;
    }

    const response = {
      id: data.id,
      email: data.email,
      full_name: data.full_name,
      role: data.role,
      department: data.department || null,
      position: data.position || null,
      hire_date: data.hire_date || null,
      avatar_url: avatarUrl,
      phone: data.phone || null,
      location: data.location || null,
      linkedin_url: data.linkedin_url || null,
      reporting_manager_id: data.reporting_manager_id || null,
      has_seen_change_password_prompt: data.has_seen_change_password_prompt ?? false,
      has_reviewed_personal_info: data.has_reviewed_personal_info ?? false,
      first_name: data.first_name || null,
      last_name: data.last_name || null,
      date_of_birth: data.date_of_birth || null,
      gender: data.gender || null,
      marital_status: data.marital_status || null,
      personal_email: data.personal_email || null,
      mobile_number: data.mobile_number || null,
      permanent_address_line1: data.permanent_address_line1 || null,
      permanent_address_line2: data.permanent_address_line2 || null,
      permanent_city: data.permanent_city || null,
      permanent_state: data.permanent_state || null,
      permanent_pin: data.permanent_pin || null,
      communication_address_line1: data.communication_address_line1 || null,
      communication_address_line2: data.communication_address_line2 || null,
      communication_city: data.communication_city || null,
      communication_state: data.communication_state || null,
      communication_pin: data.communication_pin || null,
      designation: data.designation || null,
      work_role: data.work_role || null,
      nature_of_work: data.nature_of_work || null,
      work_location: data.work_location || null,
      date_of_joining: data.date_of_joining || null,
      source_of_hire: data.source_of_hire || null,
      bank_holder_name: data.bank_holder_name || null,
      bank_account_number: data.bank_account_number || null,
      bank_ifsc: data.bank_ifsc || null,
      bank_name: data.bank_name || null,
      bank_branch: data.bank_branch || null,
      pan: data.pan || null,
      aadhaar: data.aadhaar || null,
      emergency_contacts: data.emergency_contacts || null,
      nominees: data.nominees || null,
      policy_acknowledged: data.policy_acknowledged || false,
      terms_accepted: data.terms_accepted || false,
      data_consent: data.data_consent || false,
      e_signature: data.e_signature || null,
      consent_date: data.consent_date || null,
      has_seen_welcome_animation: data.has_seen_welcome_animation ?? false,
    };

    res.json(response);
  } catch (e) {
    console.error('GET /api/me exception:', e);
    res.status(500).json({ error: 'Server error loading profile' });
  }
});

/** PATCH /api/me - update my profile fields */
router.patch('/', auth, async (req, res) => {
  try {
    const uid = req.auth.user.id;
    const { full_name, department, position, hire_date, avatar_url, phone, location, linkedin_url } = req.body || {};

    const patch = {};
    if (typeof full_name === 'string') patch.full_name = full_name;
    if (typeof department === 'string' || department === null) patch.department = department;
    if (typeof position === 'string' || position === null) patch.position = position;
    if (typeof hire_date === 'string' || hire_date === null) patch.hire_date = hire_date;
    if (typeof avatar_url === 'string' || avatar_url === null) patch.avatar_url = avatar_url;
    if (typeof phone === 'string' || phone === null) patch.phone = phone;
    if (typeof location === 'string' || location === null) patch.location = location;
    if (typeof linkedin_url === 'string' || linkedin_url === null) patch.linkedin_url = linkedin_url;

    if (!Object.keys(patch).length) return res.status(400).json({ error: 'No fields to update' });

    const { setClause, values } = buildUpdateSet(patch, 1);
    const result = await req.db.query(
      `UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1}
       RETURNING id, email, full_name, role, department, position, hire_date, avatar_url, phone, location, linkedin_url`,
      [...values, uid]
    );
    const data = result.rows[0];
    if (!data) return res.status(404).json({ error: 'Profile not found' });
    res.json(data);
  } catch (e) {
    console.error('PATCH /api/me error:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/mark-password-prompt-seen', auth, async (req, res) => {
  try {
    await req.db.query(
      'UPDATE profiles SET has_seen_change_password_prompt = true WHERE id = $1',
      [req.auth.user.id]
    );
    res.json({ success: true });
  } catch (e) {
    console.error('POST /api/me/mark-password-prompt-seen exception:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/mark-personal-info-reviewed', auth, async (req, res) => {
  try {
    await req.db.query(
      'UPDATE profiles SET has_reviewed_personal_info = true WHERE id = $1',
      [req.auth.user.id]
    );
    res.json({ success: true });
  } catch (e) {
    console.error('POST /api/me/mark-personal-info-reviewed exception:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/bank-tax-details', auth, async (req, res) => {
  try {
    const uid = req.auth.user.id;
    const { bank_holder_name, bank_account_number, bank_ifsc, bank_name, bank_branch, pan, aadhaar } = req.body || {};

    if (!pan || typeof pan !== 'string' || !pan.trim()) {
      return res.status(422).json({ error: 'PAN is required' });
    }

    const cleanString = (str) => (str && typeof str === 'string' && str.trim()) ? str.trim() : null;
    const patch = {};
    if (bank_holder_name !== undefined) patch.bank_holder_name = cleanString(bank_holder_name);
    if (bank_account_number !== undefined) patch.bank_account_number = cleanString(bank_account_number);
    if (bank_ifsc !== undefined) patch.bank_ifsc = cleanString(bank_ifsc);
    if (bank_name !== undefined) patch.bank_name = cleanString(bank_name);
    if (bank_branch !== undefined) patch.bank_branch = cleanString(bank_branch);
    if (pan !== undefined) patch.pan = cleanString(pan);
    if (aadhaar !== undefined) patch.aadhaar = cleanString(aadhaar);

    if (!Object.keys(patch).length) return res.status(400).json({ error: 'No fields to update' });

    const { setClause, values } = buildUpdateSet(patch, 1);
    const result = await req.db.query(
      `UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1}
       RETURNING id, email, full_name, pan, bank_holder_name`,
      [...values, uid]
    );
    const data = result.rows[0];
    res.json(data || { success: true });
  } catch (e) {
    console.error('PATCH /api/me/bank-tax-details exception:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/emergency-nominee-details', auth, async (req, res) => {
  try {
    const uid = req.auth.user.id;
    const { emergency_contacts, nominees } = req.body || {};

    const patch = {};
    if (emergency_contacts !== undefined) {
      if (emergency_contacts !== null && Array.isArray(emergency_contacts)) {
        const validContacts = emergency_contacts.filter(
          (c) => c.name && c.relationship && c.phone && c.email
        );
        if (validContacts.length === 0 && emergency_contacts.length > 0) {
          return res.status(422).json({ error: 'At least one complete emergency contact is required' });
        }
        patch.emergency_contacts = validContacts.length > 0 ? validContacts : null;
      } else {
        patch.emergency_contacts = null;
      }
    }
    if (nominees !== undefined) {
      if (nominees !== null && Array.isArray(nominees)) {
        const validNominees = nominees.filter(
          (n) => n.name || n.relationship || n.date_of_birth || n.share_percentage
        );
        patch.nominees = validNominees.length > 0 ? validNominees : null;
      } else {
        patch.nominees = null;
      }
    }

    if (!Object.keys(patch).length) return res.status(400).json({ error: 'No fields to update' });

    const { setClause, values } = buildUpdateSet(patch, 1);
    await req.db.query(
      `UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1}`,
      [...values, uid]
    );
    res.json({ success: true });
  } catch (e) {
    console.error('PATCH /api/me/emergency-nominee-details exception:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/consent-acknowledgement', auth, async (req, res) => {
  try {
    const uid = req.auth.user.id;
    const { policy_acknowledged, terms_accepted, data_consent, e_signature, consent_date } = req.body || {};

    const patch = {};
    if (policy_acknowledged !== undefined) patch.policy_acknowledged = !!policy_acknowledged;
    if (terms_accepted !== undefined) patch.terms_accepted = !!terms_accepted;
    if (data_consent !== undefined) patch.data_consent = !!data_consent;
    if (e_signature !== undefined) patch.e_signature = (e_signature && String(e_signature).trim()) || null;
    if (consent_date !== undefined) patch.consent_date = (consent_date && String(consent_date).trim()) || null;

    if (!Object.keys(patch).length) return res.status(400).json({ error: 'No fields to update' });

    const { setClause, values } = buildUpdateSet(patch, 1);
    await req.db.query(
      `UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1}`,
      [...values, uid]
    );
    res.json({ success: true });
  } catch (e) {
    console.error('PATCH /api/me/consent-acknowledgement exception:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/mark-welcome-seen', auth, async (req, res) => {
  try {
    await req.db.query(
      'UPDATE profiles SET has_seen_welcome_animation = true WHERE id = $1',
      [req.auth.user.id]
    );
    res.json({ success: true });
  } catch (e) {
    console.error('POST /api/me/mark-welcome-seen exception:', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
