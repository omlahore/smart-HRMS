const router = require('express').Router();
const auth = require('../middleware/auth');
const { createNotification } = require('./notifications');
const { hashPassword } = require('../lib/auth');
const { buildUpdateSet } = require('../lib/db-helpers');

// Utility
function isStaffRole(role) {
  return ['admin', 'hr', 'manager'].includes(role || '');
}

// -------- GET /api/people/list --------
// Public for authenticated users: simple list for task assignment
// Returns id, full_name, email for all active users
router.get('/list', auth, async (req, res) => {
  try {
    const result = await req.db.query(
      'SELECT id, email, full_name FROM profiles WHERE is_active = true ORDER BY full_name ASC NULLS LAST'
    );
    res.json(result.rows || []);
  } catch (e) {
    console.error('GET /api/people/list error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// -------- GET /api/people --------
// Staff-only: list users with optional search/filters
// Query:
//   q=term                 (matches email OR full_name; case-insensitive)
//   role=employee|manager|hr|admin
//   active=true|false
//   limit=number           (default 500, max 1000)
router.get('/', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!isStaffRole(actor?.role)) return res.status(403).json({ error: 'Forbidden' });

    const term = (req.query.q || '').toString().trim();
    const roleFilter = (req.query.role || '').toString().trim();
    const activeParam = (req.query.active || '').toString().trim().toLowerCase();
    const hasActive = activeParam === 'true' || activeParam === 'false';
    const isActive = activeParam === 'true';
    const limit = Math.min(parseInt(req.query.limit || '500', 10) || 500, 1000);

    let whereClause = '1=1';
    const params = [];
    let idx = 1;
    if (term) {
      whereClause += ` AND (email ILIKE $${idx} OR full_name ILIKE $${idx})`;
      params.push(`%${term}%`);
      idx++;
    }
    if (roleFilter) {
      whereClause += ` AND role = $${idx}`;
      params.push(roleFilter);
      idx++;
    }
    if (hasActive) {
      whereClause += ` AND is_active = $${idx}`;
      params.push(isActive);
      idx++;
    }
    params.push(limit);

    const result = await req.db.query(
      `SELECT id, email, full_name, role, department, is_active, created_at, reporting_manager_id, avatar_url, leave_approver_id, leave_regularisation_approver_id
       FROM profiles WHERE ${whereClause} ORDER BY created_at DESC LIMIT $${idx}`,
      params
    );
    const data = result.rows || [];
    // Local auth: all profiles with password_hash are considered "accepted"
    const profilesWithStatus = data.map((p) => ({ ...p, invite_accepted: true, email_confirmed_at: p.created_at }));
    res.json(profilesWithStatus);
  } catch (e) {
    console.error('GET /api/people error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// -------- PATCH /api/people/:id --------
// Staff-only: update basic fields for a user
// Body (any subset):
//   full_name: string
//   department: string|null
//   is_active: boolean
//   role: 'admin'|'hr'|'manager'|'employee'   (only admin can assign 'admin')
router.patch('/:id', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    const actorRole = actor?.role || 'employee';
    if (!isStaffRole(actorRole)) return res.status(403).json({ error: 'Forbidden' });

    const { id } = req.params;
    const { role, department, is_active, full_name } = req.body || {};

    const allowedRoles = ['admin', 'hr', 'manager', 'employee'];
    const patch = {};

    if (full_name !== undefined) {
      if (typeof full_name !== 'string' || !full_name.trim()) {
        return res.status(422).json({ error: 'full_name must be a non-empty string' });
      }
      patch.full_name = full_name.trim();
    }

    if (department !== undefined) {
      patch.department = (department === null || department === '') ? null : String(department);
    }

    if (is_active !== undefined) {
      if (typeof is_active !== 'boolean') return res.status(422).json({ error: 'is_active must be boolean' });
      patch.is_active = is_active;
    }

    if (role !== undefined) {
      if (!allowedRoles.includes(role)) return res.status(422).json({ error: 'Invalid role' });
      if (role === 'admin' && actorRole !== 'admin') {
        return res.status(403).json({ error: 'Only admin can assign admin role' });
      }
      patch.role = role;
    }

    if (!Object.keys(patch).length) return res.status(400).json({ error: 'No fields to update' });

    const { buildUpdateSet } = require('../lib/db-helpers');
    const { setClause, values } = buildUpdateSet(patch);
    const updateResult = await req.db.query(
      `UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1} RETURNING id, email, full_name, role, department, is_active, created_at`,
      [...values, id]
    );
    const data = updateResult.rows[0];
    if (!data) return res.status(404).json({ error: 'Profile not found' });
    res.json(data);
  } catch (e) {
    console.error('PATCH /api/people/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// -------- POST /api/people/invite --------
// Staff-only: invite a user by email; upsert their profile
// Body:
//   email: string (required)
//   full_name?: string
//   role?: 'admin'|'hr'|'manager'|'employee' (default 'employee')
router.post('/invite', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    const actorRole = actor?.role || 'employee';
    if (!isStaffRole(actorRole)) return res.status(403).json({ error: 'Forbidden' });

    const { email, full_name, role } = req.body || {};
    if (!email || typeof email !== 'string') return res.status(422).json({ error: 'Valid email is required' });

    const normEmail = email.trim().toLowerCase();
    const allowedRoles = ['admin', 'hr', 'manager', 'employee'];
    let newRole = 'employee';

    if (role) {
      if (!allowedRoles.includes(role)) return res.status(422).json({ error: 'Invalid role' });
      if (role === 'admin' && actorRole !== 'admin') {
        return res.status(403).json({ error: 'Only admin can assign admin role' });
      }
      newRole = role;
    }

    const existingResult = await req.db.query('SELECT id, email FROM profiles WHERE email = $1', [normEmail]);
    let prof;
    if (existingResult.rows.length > 0) {
      const existing = existingResult.rows[0];
      const updateResult = await req.db.query(
        `UPDATE profiles SET full_name = $1, role = $2, is_active = true WHERE id = $3
         RETURNING id, email, full_name, role, department, is_active, created_at`,
        [full_name || normEmail, newRole, existing.id]
      );
      prof = updateResult.rows[0];
    } else {
      const passwordHash = await hashPassword('1234');
      const insertResult = await req.db.query(
        `INSERT INTO profiles (email, password_hash, full_name, role, is_active)
         VALUES ($1, $2, $3, $4, true)
         RETURNING id, email, full_name, role, department, is_active, created_at`,
        [normEmail, passwordHash, full_name || normEmail, newRole]
      );
      prof = insertResult.rows[0];
    }
    if (!prof) return res.status(500).json({ error: 'Failed to create or update profile' });
    res.status(201).json({ invited: false, user: prof });
  } catch (e) {
    console.error('POST /api/people/invite error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// -------- POST /api/people/import --------
// HR/Admin-only: Bulk import people from CSV
// Body: { rows: Array<{ email: string, full_name?: string, department?: string, role?: string }> }
router.post('/import', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    const actorRole = actor?.role || 'employee';
    // Only HR and Admin can import
    if (!['admin', 'hr'].includes(actorRole)) {
      return res.status(403).json({ error: 'Only HR and Admin can import people' });
    }

    const { rows } = req.body || {};
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(422).json({ error: 'Invalid CSV data: rows array is required' });
    }

    const results = {
      success: 0,
      errors: []
    };

    const allowedRoles = ['admin', 'hr', 'manager', 'employee'];

    // Process each row
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      // Handle various header name formats (case-insensitive, with/without underscores/spaces)
      const email = row.email || row['email'] || row.Email || row.EMAIL || '';
      const fullName = row.full_name || row['full_name'] || row['full name'] || row['fullname'] ||
        row.Full_Name || row['Full Name'] || row.FullName || '';
      const department = row.department || row['department'] || row.Department || row.DEPARTMENT || null;
      const role = row.role || row['role'] || row.Role || row.ROLE || 'employee';

      // Validate email
      if (!email || typeof email !== 'string' || !email.trim()) {
        results.errors.push({
          row: i + 2, // +2 because 1-indexed and header row
          email: email || 'N/A',
          error: 'Email is required'
        });
        continue;
      }

      const normEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail)) {
        results.errors.push({
          row: i + 2,
          email: email,
          error: 'Invalid email format'
        });
        continue;
      }

      // Validate role
      let newRole = 'employee';
      if (role && allowedRoles.includes(role.toLowerCase())) {
        newRole = role.toLowerCase();
        // Only admin can assign admin role
        if (newRole === 'admin' && actorRole !== 'admin') {
          results.errors.push({
            row: i + 2,
            email: email,
            error: 'Only admin can assign admin role'
          });
          continue;
        }
      } else if (role && role.trim()) {
        results.errors.push({
          row: i + 2,
          email: email,
          error: `Invalid role: ${role}. Must be one of: ${allowedRoles.join(', ')}`
        });
        continue;
      }

      try {
        const existingResult = await req.db.query('SELECT id FROM profiles WHERE email = $1', [normEmail]);
        if (existingResult.rows.length > 0) {
          await req.db.query(
            'UPDATE profiles SET full_name = $1, role = $2, is_active = true, department = COALESCE($3, department) WHERE id = $4',
            [fullName || normEmail, newRole, department && department.trim() ? department.trim() : null, existingResult.rows[0].id]
          );
        } else {
          const passwordHash = await hashPassword('1234');
          await req.db.query(
            `INSERT INTO profiles (email, password_hash, full_name, role, is_active, department)
             VALUES ($1, $2, $3, $4, true, $5)`,
            [normEmail, passwordHash, fullName || normEmail, newRole, department && department.trim() ? department.trim() : null]
          );
        }
        results.success++;
      } catch (error) {
        results.errors.push({
          row: i + 2,
          email: email,
          error: error?.message || 'Unknown error'
        });
      }
    }

    res.status(200).json(results);
  } catch (e) {
    console.error('POST /api/people/import error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// -------- POST /api/people/onboard --------
// HR-only: comprehensive employee onboarding with all details
// Body: See onboarding form fields
router.post('/onboard', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    const actorRole = actor?.role || 'employee';
    // Only HR and Admin can onboard
    if (!['admin', 'hr'].includes(actorRole)) {
      return res.status(403).json({ error: 'Only HR and Admin can onboard employees' });
    }

    // Log actor info for debugging permission issues
    console.log('Onboarding request:', {
      actorId: actor?.id,
      actorRole: actorRole,
      actorEmail: actor?.email,
      timestamp: new Date().toISOString()
    });

    const {
      // Personal Details
      first_name,
      last_name,
      date_of_birth,
      gender,
      marital_status,
      // Contact & Address
      personal_email,
      mobile_number,
      permanent_address_line1,
      permanent_address_line2,
      permanent_city,
      permanent_state,
      permanent_pin,
      communication_address_line1,
      communication_address_line2,
      communication_city,
      communication_state,
      communication_pin,
      // Job Details
      department,
      designation,
      work_role, // Manager / Team Member
      nature_of_work, // Remote / Hybrid / In-office
      work_location,
      date_of_joining,
      reporting_manager_id,
      source_of_hire,
      salary,
      // Role assignment
      role = 'employee',
    } = req.body || {};

    // Validation - Required fields: email, first name, last name, department, designation, date_of_joining
    if (!personal_email || typeof personal_email !== 'string' || !personal_email.trim()) {
      return res.status(422).json({ error: 'Personal email is required' });
    }
    if (!first_name || typeof first_name !== 'string' || !first_name.trim()) {
      return res.status(422).json({ error: 'First name is required' });
    }
    if (!last_name || typeof last_name !== 'string' || !last_name.trim()) {
      return res.status(422).json({ error: 'Last name is required' });
    }
    // Validate email format if provided
    if (personal_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personal_email.trim())) {
      return res.status(422).json({ error: 'Invalid email format' });
    }
    if (!department || typeof department !== 'string' || !department.trim()) {
      return res.status(422).json({ error: 'Department is required' });
    }
    if (!designation || typeof designation !== 'string' || !designation.trim()) {
      return res.status(422).json({ error: 'Designation is required' });
    }
    if (!date_of_joining || typeof date_of_joining !== 'string' || !date_of_joining.trim()) {
      return res.status(422).json({ error: 'Date of joining is required' });
    }

    const normEmail = personal_email.trim().toLowerCase();
    const full_name = `${first_name.trim()} ${last_name.trim()}`;

    // During onboarding, allow assigning 'manager', 'employee', or 'hr' roles
    // Admin role cannot be assigned during onboarding
    const allowedRoles = ['manager', 'employee', 'hr'];
    let newRole = 'employee'; // Default to employee
    if (role && allowedRoles.includes(role)) {
      newRole = role;
    } else if (role && !allowedRoles.includes(role)) {
      return res.status(422).json({ error: 'Invalid role for onboarding. Only manager, employee, and HR roles can be assigned during onboarding.' });
    }

    if (reporting_manager_id) {
      const mgrResult = await req.db.query('SELECT id, role FROM profiles WHERE id = $1', [reporting_manager_id]);
      const manager = mgrResult.rows[0];
      if (!manager) return res.status(422).json({ error: 'Invalid reporting manager' });
      if (!['admin', 'hr', 'manager'].includes(manager.role)) {
        return res.status(422).json({ error: 'Reporting manager must be a manager, HR, or admin' });
      }
    }

    const existingProfileResult = await req.db.query('SELECT id, email FROM profiles WHERE email = $1', [normEmail]);
    let profileId;
    if (existingProfileResult.rows.length > 0) {
      profileId = existingProfileResult.rows[0].id;
    } else {
      const passwordHash = await hashPassword('1234');
      const insertResult = await req.db.query(
        `INSERT INTO profiles (email, password_hash, full_name, role, is_active) VALUES ($1, $2, $3, $4, true) RETURNING id`,
        [normEmail, passwordHash, full_name, newRole]
      );
      profileId = insertResult.rows[0].id;
    }

    // Prepare profile data - ensure empty strings become null
    const cleanString = (str) => (str && typeof str === 'string' && str.trim()) ? str.trim() : null;

    const profileData = {
      id: profileId,
      email: normEmail,
      full_name,
      role: newRole,
      is_active: true,
      department: department.trim(),
      position: designation.trim(),
      hire_date: date_of_joining,
      // Personal Details
      first_name: first_name.trim(),
      last_name: last_name.trim(),
      date_of_birth: cleanString(date_of_birth),
      gender: cleanString(gender),
      marital_status: cleanString(marital_status),
      // Contact & Address
      personal_email: normEmail,
      mobile_number: cleanString(mobile_number),
      permanent_address_line1: cleanString(permanent_address_line1),
      permanent_address_line2: cleanString(permanent_address_line2),
      permanent_city: cleanString(permanent_city),
      permanent_state: cleanString(permanent_state),
      permanent_pin: cleanString(permanent_pin),
      communication_address_line1: cleanString(communication_address_line1),
      communication_address_line2: cleanString(communication_address_line2),
      communication_city: cleanString(communication_city),
      communication_state: cleanString(communication_state),
      communication_pin: cleanString(communication_pin),
      // Job Details
      designation: designation.trim(),
      work_role: cleanString(work_role),
      nature_of_work: cleanString(nature_of_work),
      work_location: cleanString(work_location),
      date_of_joining: date_of_joining,
      reporting_manager_id: reporting_manager_id || null,
      source_of_hire: cleanString(source_of_hire),
      // Note: salary is handled separately to avoid errors if column doesn't exist
    };

    const salaryValue = salary && !isNaN(parseFloat(salary)) ? parseFloat(salary) : null;
    const { buildUpdateSet } = require('../lib/db-helpers');
    const updatePayload = {
      full_name: profileData.full_name,
      role: profileData.role,
      department: profileData.department,
      designation: profileData.designation,
      position: profileData.position,
      hire_date: profileData.hire_date,
      first_name: profileData.first_name,
      last_name: profileData.last_name,
      date_of_birth: profileData.date_of_birth,
      gender: profileData.gender,
      marital_status: profileData.marital_status,
      personal_email: profileData.personal_email,
      mobile_number: profileData.mobile_number,
      permanent_address_line1: profileData.permanent_address_line1,
      permanent_address_line2: profileData.permanent_address_line2,
      permanent_city: profileData.permanent_city,
      permanent_state: profileData.permanent_state,
      permanent_pin: profileData.permanent_pin,
      communication_address_line1: profileData.communication_address_line1,
      communication_address_line2: profileData.communication_address_line2,
      communication_city: profileData.communication_city,
      communication_state: profileData.communication_state,
      communication_pin: profileData.communication_pin,
      work_role: profileData.work_role,
      nature_of_work: profileData.nature_of_work,
      work_location: profileData.work_location,
      date_of_joining: profileData.date_of_joining,
      reporting_manager_id: profileData.reporting_manager_id,
      source_of_hire: profileData.source_of_hire,
    };
    if (salaryValue != null) updatePayload.salary = salaryValue;

    const { setClause, values } = buildUpdateSet(updatePayload);
    await req.db.query(`UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1}`, [...values, profileId]);

    const finalResult = await req.db.query(
      'SELECT id, email, full_name, role, department, is_active FROM profiles WHERE id = $1',
      [profileId]
    );
    const finalProfile = finalResult.rows[0];
    if (!finalProfile) return res.status(500).json({ error: 'Failed to save profile data' });

    res.status(201).json({
      invited: false,
      user: {
        id: finalProfile.id,
        email: finalProfile.email || normEmail,
        full_name: finalProfile.full_name || full_name,
        role: finalProfile.role,
        department: finalProfile.department,
        is_active: finalProfile.is_active,
      },
      message: 'Employee onboarded successfully with default password',
    });
  } catch (e) {
    console.error('POST /api/people/onboard error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * DELETE /api/people/team/:manager_id
 * Staff-only: Delete a team by removing all manager relationships from employees
 * This effectively disbands the team
 * NOTE: This route must come BEFORE /:id route to avoid route conflicts
 */
router.delete('/team/:manager_id', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!isStaffRole(actor?.role)) return res.status(403).json({ error: 'Forbidden' });

    const { manager_id } = req.params;

    const managerResult = await req.db.query('SELECT id, role, is_active FROM profiles WHERE id = $1', [manager_id]);
    const manager = managerResult.rows[0];
    if (!manager) return res.status(404).json({ error: 'Manager not found' });

    const empResult = await req.db.query(
      'SELECT id FROM profiles WHERE reporting_manager_id = $1 AND is_active = true',
      [manager_id]
    );
    const employeeIds = (empResult.rows || []).map((e) => e.id);
    if (employeeIds.length === 0) return res.status(400).json({ error: 'Team has no employees to remove' });

    await req.db.query(
      'UPDATE profiles SET reporting_manager_id = null WHERE id = ANY($1::uuid[])',
      [employeeIds]
    );

    res.json({
      success: true,
      message: `Team disbanded successfully. ${employeeIds.length} employee(s) removed from team.`,
      removed_count: employeeIds.length
    });
  } catch (e) {
    console.error('DELETE /api/people/team/:manager_id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// -------- DELETE /api/people/:id --------
// Admin/HR-only: delete a user (soft delete by setting is_active=false, or hard delete if needed)
router.delete('/:id', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    const actorRole = actor?.role || 'employee';
    // Only Admin and HR can delete users
    if (!['admin', 'hr'].includes(actorRole)) {
      return res.status(403).json({ error: 'Only Admin and HR can delete users' });
    }

    const { id } = req.params;

    // Prevent self-deletion
    if (id === actor.id) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }

    const existingResult = await req.db.query('SELECT id, role, email FROM profiles WHERE id = $1', [id]);
    const existing = existingResult.rows[0];
    if (!existing) return res.status(404).json({ error: 'User not found' });
    if (existing.role === 'admin' && actorRole !== 'admin') {
      return res.status(403).json({ error: 'Only admins can delete other admins' });
    }

    const updateResult = await req.db.query(
      'UPDATE profiles SET is_active = false WHERE id = $1 RETURNING id, email, full_name, role, department, is_active, created_at',
      [id]
    );
    res.json({ message: 'User deactivated successfully', user: updateResult.rows[0] });
  } catch (e) {
    console.error('DELETE /api/people/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * GET /api/people/hierarchy
 * Get the organizational hierarchy as a tree structure grouped by managers (teams)
 * Returns: Array of managers with their teams, excluding admins from having managers
 * 
 * Access control:
 * - Admin/HR: Can see all teams
 * - Manager: Can see teams where they are the manager OR where they appear as an employee
 * - Employee: Can see only teams where they appear (their team)
 */
router.get('/hierarchy', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    const actorRole = actor?.role || 'employee';
    const actorId = actor?.id;

    const peopleResult = await req.db.query(
      `SELECT id, email, full_name, role, department, is_active, reporting_manager_id, avatar_url, team_name, leave_approver_id, leave_regularisation_approver_id
       FROM profiles WHERE is_active = true ORDER BY full_name ASC`
    );
    const allPeople = peopleResult.rows || [];

    // Build a map of people by ID
    const peopleMap = {};
    (allPeople || []).forEach(person => {
      peopleMap[person.id] = {
        ...person,
        reports: []
      };
    });

    // Helper function to find all teams a person is part of (recursively)
    function findTeamsForPerson(personId, visited = new Set()) {
      if (visited.has(personId)) return new Set(); // Prevent infinite loops
      visited.add(personId);

      const teams = new Set();
      const person = peopleMap[personId];
      if (!person) return teams;

      // If this person is a manager, add their team
      if (['manager', 'hr', 'admin'].includes(person.role)) {
        teams.add(personId);
      }

      // Find all people reporting to this person
      Object.values(peopleMap).forEach(p => {
        if (p.reporting_manager_id === personId && p.role !== 'admin') {
          teams.add(personId);
        }
      });

      // If this person has a manager, recursively find teams up the chain
      if (person.reporting_manager_id && peopleMap[person.reporting_manager_id]) {
        const parentTeams = findTeamsForPerson(person.reporting_manager_id, visited);
        parentTeams.forEach(teamId => teams.add(teamId));
      }

      return teams;
    }

    // Determine which teams the actor can see
    let allowedTeamIds = null; // null means all teams (for admin/hr)
    if (actorRole === 'employee') {
      // Employees can only see teams where they appear
      allowedTeamIds = findTeamsForPerson(actorId);
    } else if (actorRole === 'manager') {
      // Managers can see teams where they are the manager OR where they appear as an employee
      allowedTeamIds = findTeamsForPerson(actorId);
    }
    // Admin and HR can see all (allowedTeamIds remains null)

    // Group by managers - each manager becomes a "team" root
    // Managers are people with role 'manager', 'hr', or 'admin' who have reports
    const teams = [];
    const processedIds = new Set();

    // First, find all managers (people who are managers, hr, or admin)
    const managers = (allPeople || []).filter(p =>
      ['manager', 'hr', 'admin'].includes(p.role) && p.is_active
    );

    managers.forEach(manager => {
      // Skip if this team is not allowed for the actor
      if (allowedTeamIds !== null && !allowedTeamIds.has(manager.id)) {
        return;
      }

      // Get team_name if it exists (gracefully handle if column doesn't exist)
      const teamName = manager.team_name || null;

      const team = {
        id: manager.id, // Team ID is the manager's ID
        team_name: teamName, // Optional team name
        manager: {
          id: manager.id,
          email: manager.email,
          full_name: manager.full_name,
          role: manager.role,
          department: manager.department,
          avatar_url: manager.avatar_url,
          team_name: teamName, // Include in manager object too
        },
        employees: []
      };

      // Find all people reporting to this manager
      (allPeople || []).forEach(person => {
        if (person.reporting_manager_id === manager.id && person.role !== 'admin') {
          team.employees.push({
            id: person.id,
            email: person.email,
            full_name: person.full_name,
            role: person.role,
            department: person.department,
            avatar_url: person.avatar_url,
            reporting_manager_id: person.reporting_manager_id,
          });
          processedIds.add(person.id);
        }
      });

      // Check if this team should be visible to the actor
      // Include if: admin/hr (allowedTeamIds is null), or manager is in allowed teams, or actor is in employees
      const shouldInclude = allowedTeamIds === null ||
        allowedTeamIds.has(manager.id) ||
        (actorId && team.employees.some(emp => emp.id === actorId));

      // Only include teams that have employees and are allowed for the actor
      if (team.employees.length > 0 && shouldInclude) {
        teams.push(team);
      }
    });

    // Add unassigned people (people without managers, excluding admins)
    // Only show unassigned if actor is admin/hr, or if actor is unassigned themselves
    const unassigned = (allPeople || []).filter(p =>
      !p.reporting_manager_id &&
      p.role !== 'admin' &&
      !['manager', 'hr', 'admin'].includes(p.role) &&
      !processedIds.has(p.id) &&
      (allowedTeamIds === null || p.id === actorId) // Show if admin/hr or if it's the actor
    );

    if (unassigned.length > 0) {
      teams.push({
        id: 'unassigned',
        team_name: null,
        manager: null,
        employees: unassigned.map(p => ({
          id: p.id,
          email: p.email,
          full_name: p.full_name,
          role: p.role,
          department: p.department,
          avatar_url: p.avatar_url,
          reporting_manager_id: null,
        }))
      });
    }

    res.json(teams);
  } catch (e) {
    console.error('GET /api/people/hierarchy error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * PATCH /api/people/team/:manager_id/name
 * Staff-only: Set or update the team name for a manager's team
 * Body: { team_name: string | null }
 * NOTE: This route must come BEFORE /:id/manager to avoid route conflicts
 */
router.patch('/team/:manager_id/name', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!isStaffRole(actor?.role)) return res.status(403).json({ error: 'Forbidden' });

    const { manager_id } = req.params;
    const { team_name } = req.body || {};

    const managerResult = await req.db.query('SELECT id, role, is_active FROM profiles WHERE id = $1', [manager_id]);
    const manager = managerResult.rows[0];
    if (!manager) return res.status(404).json({ error: 'Manager not found' });
    if (!['admin', 'hr', 'manager'].includes(manager.role)) {
      return res.status(422).json({ error: 'Person must be a manager, HR, or admin to have a team name' });
    }

    if (team_name === undefined) return res.status(400).json({ error: 'team_name is required' });
    const cleanName = team_name && typeof team_name === 'string' ? team_name.trim() || null : null;

    try {
      const updateResult = await req.db.query(
        'UPDATE profiles SET team_name = $1 WHERE id = $2 RETURNING id, email, full_name, role, team_name',
        [cleanName, manager_id]
      );
      res.json(updateResult.rows[0]);
    } catch (e) {
      if (e.code === '42703' || e.message?.includes('column')) {
        return res.status(501).json({
          error: 'Team naming feature requires database migration. Please add team_name column to profiles table.',
          note: 'This is a new feature that requires a database schema update.'
        });
      }
      throw e;
    }
  } catch (e) {
    console.error('PATCH /api/people/team/:manager_id/name error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * PATCH /api/people/:id/manager
 * Staff-only: Assign or update a person's reporting manager
 * Body: { reporting_manager_id: string | null }
 */
router.patch('/:id/manager', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!isStaffRole(actor?.role)) return res.status(403).json({ error: 'Forbidden' });

    const { id } = req.params;
    const { reporting_manager_id } = req.body || {};

    const personResult = await req.db.query('SELECT id, role FROM profiles WHERE id = $1', [id]);
    const person = personResult.rows[0];
    if (!person) return res.status(404).json({ error: 'Person not found' });
    if (person.role === 'admin') return res.status(403).json({ error: 'Cannot assign a manager to an admin. Admins cannot have reporting managers.' });

    if (reporting_manager_id) {
      const mgrResult = await req.db.query('SELECT id, role, is_active, reporting_manager_id FROM profiles WHERE id = $1', [reporting_manager_id]);
      const manager = mgrResult.rows[0];
      if (!manager) return res.status(422).json({ error: 'Invalid reporting manager' });
      if (!manager.is_active) return res.status(422).json({ error: 'Reporting manager must be active' });
      if (manager.reporting_manager_id === id) return res.status(422).json({ error: 'Cannot create circular reporting relationship' });
      if (!['admin', 'hr', 'manager'].includes(manager.role)) return res.status(422).json({ error: 'Reporting manager must be a manager, HR, or admin' });
      if (id === reporting_manager_id) return res.status(422).json({ error: 'Cannot assign yourself as manager' });
    }

    const needsRoleUpgrade = person.role !== 'manager' && person.role !== 'hr' && person.role !== 'admin' && reporting_manager_id;
    const updateResult = await req.db.query(
      'UPDATE profiles SET reporting_manager_id = $1 WHERE id = $2 RETURNING id, email, full_name, role, department, is_active, reporting_manager_id',
      [reporting_manager_id || null, id]
    );
    const updated = updateResult.rows[0];
    res.json({ ...updated, needsRoleUpgrade: needsRoleUpgrade && person.role === 'employee' });
  } catch (e) {
    console.error('PATCH /api/people/:id/manager error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * PATCH /api/people/:id/manager-with-role-upgrade
 * Staff-only: Assign manager and upgrade role to manager in one operation
 * Body: { reporting_manager_id: string | null, upgrade_to_manager: boolean }
 */
router.patch('/:id/manager-with-role-upgrade', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!isStaffRole(actor?.role)) return res.status(403).json({ error: 'Forbidden' });

    const { id } = req.params;
    const { reporting_manager_id, upgrade_to_manager } = req.body || {};

    const personResult = await req.db.query('SELECT id, role FROM profiles WHERE id = $1', [id]);
    const person = personResult.rows[0];
    if (!person) return res.status(404).json({ error: 'Person not found' });
    if (person.role === 'admin') return res.status(403).json({ error: 'Cannot assign a manager to an admin. Admins cannot have reporting managers.' });

    const updateData = {};
    if (upgrade_to_manager && person.role === 'employee') updateData.role = 'manager';
    if (reporting_manager_id !== undefined) {
      if (reporting_manager_id) {
        const mgrResult = await req.db.query('SELECT id, role, is_active, reporting_manager_id FROM profiles WHERE id = $1', [reporting_manager_id]);
        const manager = mgrResult.rows[0];
        if (!manager) return res.status(422).json({ error: 'Invalid reporting manager' });
        if (!manager.is_active) return res.status(422).json({ error: 'Reporting manager must be active' });
        if (manager.reporting_manager_id === id) return res.status(422).json({ error: 'Cannot create circular reporting relationship' });
        if (!['admin', 'hr', 'manager'].includes(manager.role)) return res.status(422).json({ error: 'Reporting manager must be a manager, HR, or admin' });
        if (id === reporting_manager_id) return res.status(422).json({ error: 'Cannot assign yourself as manager' });
      }
      updateData.reporting_manager_id = reporting_manager_id || null;
    }

    if (Object.keys(updateData).length === 0) return res.status(400).json({ error: 'No fields to update' });
    const { buildUpdateSet } = require('../lib/db-helpers');
    const { setClause, values } = buildUpdateSet(updateData);
    const updateResult = await req.db.query(
      `UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1} RETURNING id, email, full_name, role, department, is_active, reporting_manager_id`,
      [...values, id]
    );
    res.json(updateResult.rows[0]);
  } catch (e) {
    console.error('PATCH /api/people/:id/manager-with-role-upgrade error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * PATCH /api/people/:id/approvers
 * Staff-only: Update leave approver assignments for a person
 * Body: { leave_approver_id: string | null, leave_regularisation_approver_id: string | null }
 */
router.patch('/:id/approvers', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    if (!isStaffRole(actor?.role)) return res.status(403).json({ error: 'Forbidden' });

    const { id } = req.params;
    const { leave_approver_id, leave_regularisation_approver_id } = req.body || {};

    const personResult = await req.db.query('SELECT id FROM profiles WHERE id = $1', [id]);
    if (!personResult.rows[0]) return res.status(404).json({ error: 'Person not found' });

    const updateData = {};
    if (leave_approver_id !== undefined) {
      if (leave_approver_id === null || leave_approver_id === '') {
        updateData.leave_approver_id = null;
      } else {
        const approverResult = await req.db.query('SELECT id, is_active FROM profiles WHERE id = $1', [leave_approver_id]);
        const approver = approverResult.rows[0];
        if (!approver) return res.status(422).json({ error: 'Invalid leave approver' });
        if (!approver.is_active) return res.status(422).json({ error: 'Leave approver must be active' });
        updateData.leave_approver_id = leave_approver_id;
      }
    }
    if (leave_regularisation_approver_id !== undefined) {
      if (leave_regularisation_approver_id === null || leave_regularisation_approver_id === '') {
        updateData.leave_regularisation_approver_id = null;
      } else {
        const approverResult = await req.db.query('SELECT id, is_active FROM profiles WHERE id = $1', [leave_regularisation_approver_id]);
        const approver = approverResult.rows[0];
        if (!approver) return res.status(422).json({ error: 'Invalid leave regularisation approver' });
        if (!approver.is_active) return res.status(422).json({ error: 'Leave regularisation approver must be active' });
        updateData.leave_regularisation_approver_id = leave_regularisation_approver_id;
      }
    }
    if (Object.keys(updateData).length === 0) return res.status(400).json({ error: 'No approver fields to update' });

    const { buildUpdateSet } = require('../lib/db-helpers');
    const { setClause, values } = buildUpdateSet(updateData);
    const updateResult = await req.db.query(
      `UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1} RETURNING id, leave_approver_id, leave_regularisation_approver_id`,
      [...values, id]
    );
    res.json(updateResult.rows[0]);
  } catch (e) {
    console.error('PATCH /api/people/:id/approvers error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * POST /api/people/bulk-assign-manager
 * Admin/HR-only: Assign multiple employees to a manager at once (create team)
 * Body: { manager_id: string, employee_ids: string[], upgrade_to_manager?: boolean }
 */
router.post('/bulk-assign-manager', auth, async (req, res) => {
  try {
    const actor = req.auth?.profile;
    // Only admin and HR can create teams
    if (!actor || !['admin', 'hr'].includes(actor.role)) {
      return res.status(403).json({ error: 'Forbidden. Only admin and HR can create teams.' });
    }

    const { manager_id, employee_ids, upgrade_to_manager } = req.body || {};

    if (!manager_id || !Array.isArray(employee_ids) || employee_ids.length === 0) {
      return res.status(422).json({ error: 'manager_id and employee_ids array are required' });
    }

    const managerResult = await req.db.query('SELECT id, role, is_active FROM profiles WHERE id = $1', [manager_id]);
    const manager = managerResult.rows[0];
    if (!manager) return res.status(422).json({ error: 'Invalid manager' });
    if (!manager.is_active) return res.status(422).json({ error: 'Manager must be active' });
    if (!['admin', 'hr', 'manager'].includes(manager.role)) return res.status(422).json({ error: 'Manager must have manager, HR, or admin role' });

    const empResult = await req.db.query(
      'SELECT id, role FROM profiles WHERE id = ANY($1::uuid[])',
      [employee_ids]
    );
    const employees = empResult.rows || [];
    if (employees.length !== employee_ids.length) return res.status(422).json({ error: 'Some employees not found' });
    if (employees.some((e) => e.role === 'admin')) return res.status(403).json({ error: 'Cannot assign manager to admin users' });

    const updated = [];
    for (const employee of employees) {
      const updateData = { reporting_manager_id: manager_id };
      if (upgrade_to_manager && employee.role === 'employee') updateData.role = 'manager';
      const { buildUpdateSet } = require('../lib/db-helpers');
      const { setClause, values } = buildUpdateSet(updateData);
      const r = await req.db.query(
        `UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1} RETURNING id, email, full_name, role, reporting_manager_id`,
        [...values, employee.id]
      );
      updated.push(r.rows[0]);
    }
    res.json({ success: true, updated, count: updated.length });
  } catch (e) {
    console.error('POST /api/people/bulk-assign-manager error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * POST /api/people/profile-change-request
 * Employee: request changes to their profile/onboarding data
 * Body: { message?: string, requested_fields?: string[], changes?: Record<string, any> }
 * - Saves request to profile_change_requests table
 * - Sends notifications to all HR and Admin users
 */
router.post('/profile-change-request', auth, async (req, res) => {
  try {
    const actorProfile = req.auth?.profile;
    const uid = actorProfile?.id || req.auth?.user?.id;

    if (!uid) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { message, requested_fields, changes } = req.body || {};

    if (!changes || Object.keys(changes).length === 0) {
      return res.status(400).json({ error: 'No changes provided' });
    }

    // If the actor is an admin or HR, apply changes directly without creating a request
    if (actorProfile?.role === 'admin' || actorProfile?.role === 'hr') {
      const updateData = {};
      const fieldMapping = {
        date_of_birth: 'date_of_birth',
        gender: 'gender',
        marital_status: 'marital_status',
        personal_email: 'personal_email',
        mobile_number: 'mobile_number',
        permanent_address_line1: 'permanent_address_line1',
        permanent_address_line2: 'permanent_address_line2',
        permanent_city: 'permanent_city',
        permanent_state: 'permanent_state',
        permanent_pin: 'permanent_pin',
        communication_address_line1: 'communication_address_line1',
        communication_address_line2: 'communication_address_line2',
        communication_city: 'communication_city',
        communication_state: 'communication_state',
        communication_pin: 'communication_pin',
        department: 'department',
        designation: 'designation',
        work_role: 'work_role',
        nature_of_work: 'nature_of_work',
        work_location: 'work_location',
        date_of_joining: 'date_of_joining',
        source_of_hire: 'source_of_hire',
      };

      // Separate department/designation from other fields to handle trigger restrictions
      const { department: deptValue, designation: desigValue, ...otherChanges } = changes;
      const otherUpdateData = {};

      Object.keys(otherChanges).forEach((key) => {
        const dbField = fieldMapping[key] || key;
        otherUpdateData[dbField] = otherChanges[key] || null;
      });

      if (Object.keys(otherUpdateData).length > 0) {
        const { buildUpdateSet } = require('../lib/db-helpers');
        const { setClause, values } = buildUpdateSet(otherUpdateData);
        await req.db.query(`UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1}`, [...values, uid]);
      }
      if (deptValue !== undefined || desigValue !== undefined) {
        const deptDesigUpdate = {};
        if (deptValue !== undefined) deptDesigUpdate.department = deptValue || null;
        if (desigValue !== undefined) deptDesigUpdate.designation = desigValue || null;
        const { buildUpdateSet } = require('../lib/db-helpers');
        const { setClause, values } = buildUpdateSet(deptDesigUpdate);
        await req.db.query(`UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1}`, [...values, uid]);
      }

      // Combine all updates for response
      const allUpdateData = { ...otherUpdateData };
      if (deptValue !== undefined) allUpdateData.department = deptValue || null;
      if (desigValue !== undefined) allUpdateData.designation = desigValue || null;

      return res.status(200).json({
        success: true,
        message: `Profile updated directly (${actorProfile?.role} privileges).`,
        applied_changes: allUpdateData,
      });
    }

    const changeResult = await req.db.query(
      `INSERT INTO profile_change_requests (user_id, changes, message, requested_fields, status)
       VALUES ($1, $2::jsonb, $3, $4::text[], 'pending')
       RETURNING id, user_id, changes, message, requested_fields, status, created_at`,
      [uid, JSON.stringify(changes || {}), message || null, requested_fields || []]
    );
    const changeRequest = changeResult.rows[0];
    if (!changeRequest) return res.status(500).json({ error: 'Failed to save change request' });

    const approverRoles = actorProfile?.role === 'hr' ? ['admin'] : ['admin', 'hr'];
    const approverResult = await req.db.query(
      'SELECT id, role FROM profiles WHERE role = ANY($1::text[])',
      [approverRoles]
    );
    const approvers = approverResult.rows || [];
    if (approvers.length > 0) {
      const requesterName = actorProfile?.full_name || actorProfile?.email || 'An employee';
      const fieldsText =
        Array.isArray(requested_fields) && requested_fields.length > 0
          ? requested_fields.join(', ')
          : 'profile information';

      // Fire-and-forget notifications to all approvers
      approvers.forEach((approver) => {
        createNotification(
          req.db.query,
          approver.id,
          'profile_change_request',
          'Profile Change Requested',
          `${requesterName} requested changes to their ${fieldsText}.`,
          `/people/${uid}`,
          {
            requester_id: uid,
            change_request_id: changeRequest.id,
            requested_fields: requested_fields || null,
            message: message || null,
            changes: changes || null,
          }
        ).catch((err) => console.error('Error creating profile change notification:', err));
      });
    }

    res.status(201).json({
      success: true,
      message: 'Your request has been sent to HR and Admin.',
      change_request: changeRequest,
    });
  } catch (e) {
    console.error('POST /api/people/profile-change-request error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * GET /api/people/pending-change-requests/counts
 * Staff-only: Get count of pending change requests per user (for red indicators)
 * NOTE: Must come before /:id route to avoid route conflicts
 */
router.get('/pending-change-requests/counts', auth, async (req, res) => {
  try {
    const actorRole = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(actorRole)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const requestsResult = await req.db.query('SELECT user_id FROM profile_change_requests WHERE status = $1', ['pending']);
    const requests = requestsResult.rows || [];

    // Count requests per user
    const counts = {};
    requests.forEach((r) => {
      counts[r.user_id] = (counts[r.user_id] || 0) + 1;
    });

    res.json(counts);
  } catch (e) {
    console.error('GET /api/people/pending-change-requests/counts error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * GET /api/people/:id/profile-change-requests
 * Staff-only: Get pending profile change requests for a specific user
 */
router.get('/:id/profile-change-requests', auth, async (req, res) => {
  try {
    const actorRole = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(actorRole)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { id } = req.params;

    const requestsResult = await req.db.query(
      `SELECT id, user_id, changes, message, requested_fields, status, reviewed_by, reviewed_at, rejection_reason, created_at
       FROM profile_change_requests WHERE user_id = $1 AND status = 'pending' ORDER BY created_at DESC`,
      [id]
    );
    res.json(requestsResult.rows || []);
  } catch (e) {
    console.error('GET /api/people/:id/profile-change-requests error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * GET /api/people/:id
 * Staff-only: Get full employee profile with all onboarding data
 */
router.get('/:id', auth, async (req, res) => {
  try {
    const actorRole = req.auth?.profile?.role || 'employee';
    if (!isStaffRole(actorRole)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { id } = req.params;

    const profileResult = await req.db.query('SELECT * FROM profiles WHERE id = $1', [id]);
    const profile = profileResult.rows[0];
    if (!profile) return res.status(404).json({ error: 'Profile not found' });
    res.json(profile);
  } catch (e) {
    console.error('GET /api/people/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * PATCH /api/people/:id/details
 * HR/Admin-only: Update employee profile details directly
 */
router.patch('/:id/details', auth, async (req, res) => {
  try {
    const actorRole = req.auth?.profile?.role || 'employee';
    if (!['admin', 'hr'].includes(actorRole)) {
      return res.status(403).json({ error: 'Only HR and Admin can update employee details' });
    }

    const { id } = req.params;
    const updateData = req.body || {};

    // Clean string helper
    const cleanString = (str) => (str && typeof str === 'string' && str.trim()) ? str.trim() : null;

    // Prepare update payload
    const patch = {};

    // Basic fields
    if (updateData.full_name !== undefined) patch.full_name = cleanString(updateData.full_name) || updateData.full_name;
    if (updateData.first_name !== undefined) patch.first_name = cleanString(updateData.first_name);
    if (updateData.last_name !== undefined) patch.last_name = cleanString(updateData.last_name);
    if (updateData.date_of_birth !== undefined) patch.date_of_birth = cleanString(updateData.date_of_birth);
    if (updateData.gender !== undefined) patch.gender = cleanString(updateData.gender);
    if (updateData.marital_status !== undefined) patch.marital_status = cleanString(updateData.marital_status);
    if (updateData.personal_email !== undefined) patch.personal_email = cleanString(updateData.personal_email);
    if (updateData.mobile_number !== undefined) patch.mobile_number = cleanString(updateData.mobile_number);

    // Address fields
    if (updateData.permanent_address_line1 !== undefined) patch.permanent_address_line1 = cleanString(updateData.permanent_address_line1);
    if (updateData.permanent_address_line2 !== undefined) patch.permanent_address_line2 = cleanString(updateData.permanent_address_line2);
    if (updateData.permanent_city !== undefined) patch.permanent_city = cleanString(updateData.permanent_city);
    if (updateData.permanent_state !== undefined) patch.permanent_state = cleanString(updateData.permanent_state);
    if (updateData.permanent_pin !== undefined) patch.permanent_pin = cleanString(updateData.permanent_pin);
    if (updateData.communication_address_line1 !== undefined) patch.communication_address_line1 = cleanString(updateData.communication_address_line1);
    if (updateData.communication_address_line2 !== undefined) patch.communication_address_line2 = cleanString(updateData.communication_address_line2);
    if (updateData.communication_city !== undefined) patch.communication_city = cleanString(updateData.communication_city);
    if (updateData.communication_state !== undefined) patch.communication_state = cleanString(updateData.communication_state);
    if (updateData.communication_pin !== undefined) patch.communication_pin = cleanString(updateData.communication_pin);

    // Job details
    if (updateData.work_role !== undefined) patch.work_role = cleanString(updateData.work_role);
    if (updateData.nature_of_work !== undefined) patch.nature_of_work = cleanString(updateData.nature_of_work);
    if (updateData.work_location !== undefined) patch.work_location = cleanString(updateData.work_location);
    if (updateData.date_of_joining !== undefined) patch.date_of_joining = cleanString(updateData.date_of_joining);
    if (updateData.hire_date !== undefined) patch.hire_date = cleanString(updateData.hire_date);
    if (updateData.source_of_hire !== undefined) patch.source_of_hire = cleanString(updateData.source_of_hire);
    if (updateData.salary !== undefined) {
      patch.salary = updateData.salary && !isNaN(parseFloat(updateData.salary)) ? parseFloat(updateData.salary) : null;
    }

    // Role, department, and designation need special handling
    if (updateData.role !== undefined) {
      const allowedRoles = ['admin', 'hr', 'manager', 'employee'];
      if (!allowedRoles.includes(updateData.role)) {
        return res.status(422).json({ error: 'Invalid role' });
      }
      if (updateData.role === 'admin' && actorRole !== 'admin') {
        return res.status(403).json({ error: 'Only admin can assign admin role' });
      }
      patch.role = updateData.role;
    }

    // Handle department and designation separately (workaround for trigger)
    const deptValue = updateData.department !== undefined ? (cleanString(updateData.department) || null) : undefined;
    const desigValue = updateData.designation !== undefined ? (cleanString(updateData.designation) || null) : undefined;

    // Remove department and designation from main patch
    delete patch.department;
    delete patch.designation;

    if (!Object.keys(patch).length && deptValue === undefined && desigValue === undefined) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    // Step 1: Update all fields except department and designation
    if (Object.keys(patch).length > 0) {
      const { setClause, values } = buildUpdateSet(patch, 1);
      if (setClause) {
        const q = `UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1}`;
        await req.db.query(q, [...values, id]);
      }
    }

    // Step 2: Handle department and designation separately
    if (deptValue !== undefined || desigValue !== undefined) {
      const profRes = await req.db.query('SELECT id, role FROM profiles WHERE id = $1', [id]);
      const currentProfile = profRes.rows[0];
      const currentRole = currentProfile?.role || 'employee';
      const needsTempRole = !['admin', 'hr', 'manager'].includes(currentRole);
      let roleWasChanged = false;

      if (needsTempRole && !patch.role) {
        await req.db.query('UPDATE profiles SET role = $1 WHERE id = $2', ['hr', id]);
        roleWasChanged = true;
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      const deptDesigUpdate = {};
      if (deptValue !== undefined) deptDesigUpdate.department = deptValue;
      if (desigValue !== undefined) deptDesigUpdate.designation = desigValue;
      const { setClause, values } = buildUpdateSet(deptDesigUpdate, 1);
      if (setClause) {
        const q = `UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1}`;
        await req.db.query(q, [...values, id]);
      }

      if (roleWasChanged && currentRole !== 'hr') {
        await req.db.query('UPDATE profiles SET role = $1 WHERE id = $2', [currentRole, id]);
      }
    }

    const profRes = await req.db.query('SELECT * FROM profiles WHERE id = $1', [id]);
    const updatedProfile = profRes.rows[0];
    if (!updatedProfile) return res.status(404).json({ error: 'Profile not found' });
    res.json(updatedProfile);
  } catch (e) {
    console.error('PATCH /api/people/:id/details error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * PATCH /api/people/profile-change-request/:id/approve
 * HR/Admin-only: Approve a profile change request and apply changes
 */
router.patch('/profile-change-request/:id/approve', auth, async (req, res) => {
  try {
    const actorRole = req.auth?.profile?.role || 'employee';
    const actorId = req.auth?.user?.id;

    if (!['admin', 'hr'].includes(actorRole)) {
      return res.status(403).json({ error: 'Only HR and Admin can approve change requests' });
    }

    const { id } = req.params;

    const changeResult = await req.db.query(
      'SELECT id, user_id, changes, status FROM profile_change_requests WHERE id = $1',
      [id]
    );
    const changeRequest = changeResult.rows[0];
    if (!changeRequest) return res.status(404).json({ error: 'Change request not found' });

    if (changeRequest.status !== 'pending') {
      return res.status(400).json({ error: 'Change request is not pending' });
    }

    // Prevent users from approving their own requests (no self-approve)
    if (changeRequest.user_id === actorId) {
      return res.status(403).json({ error: 'You cannot approve your own profile change request' });
    }

    const changes = (typeof changeRequest.changes === 'object' ? changeRequest.changes : {}) || {};
    const updateData = {};

    if (!changes || Object.keys(changes).length === 0) {
      return res.status(400).json({ error: 'No changes found in request' });
    }

    // Map onboarding field names to profile table columns
    const fieldMapping = {
      date_of_birth: 'date_of_birth',
      gender: 'gender',
      marital_status: 'marital_status',
      personal_email: 'personal_email',
      mobile_number: 'mobile_number',
      permanent_address_line1: 'permanent_address_line1',
      permanent_address_line2: 'permanent_address_line2',
      permanent_city: 'permanent_city',
      permanent_state: 'permanent_state',
      permanent_pin: 'permanent_pin',
      communication_address_line1: 'communication_address_line1',
      communication_address_line2: 'communication_address_line2',
      communication_city: 'communication_city',
      communication_state: 'communication_state',
      communication_pin: 'communication_pin',
      department: 'department',
      designation: 'designation',
      work_role: 'work_role',
      nature_of_work: 'nature_of_work',
      work_location: 'work_location',
      date_of_joining: 'date_of_joining',
      source_of_hire: 'source_of_hire',
    };

    // Separate department/designation from other fields to handle trigger restrictions
    const { department: deptValue, designation: desigValue, ...otherChanges } = changes;

    // Build update data for non-restricted fields
    const otherUpdateData = {};
    Object.keys(otherChanges).forEach((key) => {
      const dbField = fieldMapping[key] || key;
      const value = otherChanges[key];
      // Convert empty strings to null, but preserve all other values (including 0, false, etc.)
      if (value === '' || value === undefined) {
        otherUpdateData[dbField] = null;
      } else {
        otherUpdateData[dbField] = value;
      }
    });

    console.log('Approving change request:', {
      requestId: id,
      userId: changeRequest.user_id,
      changes: changes,
      deptValue: deptValue,
      desigValue: desigValue,
      otherUpdateData: otherUpdateData,
    });

    if (Object.keys(otherUpdateData).length > 0) {
      const { setClause, values } = buildUpdateSet(otherUpdateData, 1);
      const q = `UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1}`;
      await req.db.query(q, [...values, changeRequest.user_id]);
    }

    if (deptValue !== undefined || desigValue !== undefined) {
      const profRes = await req.db.query('SELECT id, role FROM profiles WHERE id = $1', [changeRequest.user_id]);
      const currentProfile = profRes.rows[0];
      const currentRole = currentProfile?.role || 'employee';
      const needsTempRole = !['admin', 'hr', 'manager'].includes(currentRole);
      let roleWasChanged = false;

      if (needsTempRole && !otherChanges.role) {
        console.log('Temporarily setting role to hr to allow department/designation update');
        await req.db.query('UPDATE profiles SET role = $1 WHERE id = $2', ['hr', changeRequest.user_id]);
        roleWasChanged = true;
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      const deptDesigUpdate = {};
      if (deptValue !== undefined) deptDesigUpdate.department = deptValue || null;
      if (desigValue !== undefined) deptDesigUpdate.designation = desigValue || null;
      const { setClause, values } = buildUpdateSet(deptDesigUpdate, 1);
      if (setClause) {
        const q = `UPDATE profiles SET ${setClause} WHERE id = $${values.length + 1}`;
        await req.db.query(q, [...values, changeRequest.user_id]);
      }

      if (roleWasChanged && !otherChanges.role && currentRole !== 'hr') {
        await req.db.query('UPDATE profiles SET role = $1 WHERE id = $2', [currentRole, changeRequest.user_id]);
      }
    }

    const profRes = await req.db.query('SELECT * FROM profiles WHERE id = $1', [changeRequest.user_id]);
    const updatedProfile = profRes.rows[0];
    if (!updatedProfile) return res.status(404).json({ error: 'Profile not found after update' });

    const updateRes = await req.db.query(
      `UPDATE profile_change_requests SET status = $1, reviewed_by = $2, reviewed_at = $3 WHERE id = $4
       RETURNING id, status, reviewed_by, reviewed_at`,
      ['approved', actorId, new Date().toISOString(), id]
    );
    const updated = updateRes.rows[0];
    if (!updated) return res.status(400).json({ error: 'Failed to update change request' });

    await createNotification(
      req.db.query,
      changeRequest.user_id,
      'profile_change_approved',
      'Profile Change Approved',
      'Your profile change request has been approved and updated.',
      '/profile',
      { change_request_id: id }
    ).catch((err) => console.error('Error creating approval notification:', err));

    res.json(updated);
  } catch (e) {
    console.error('PATCH /api/people/profile-change-request/:id/approve error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * PATCH /api/people/profile-change-request/:id/reject
 * HR/Admin-only: Reject a profile change request
 * Body: { reason?: string }
 */
router.patch('/profile-change-request/:id/reject', auth, async (req, res) => {
  try {
    const actorRole = req.auth?.profile?.role || 'employee';
    const actorId = req.auth?.user?.id;

    if (!['admin', 'hr'].includes(actorRole)) {
      return res.status(403).json({ error: 'Only HR and Admin can reject change requests' });
    }

    const { id } = req.params;
    const { reason } = req.body || {};

    const fetchRes = await req.db.query(
      'SELECT id, user_id, status FROM profile_change_requests WHERE id = $1',
      [id]
    );
    const changeRequest = fetchRes.rows[0];
    if (!changeRequest) return res.status(404).json({ error: 'Change request not found' });
    if (changeRequest.status !== 'pending') {
      return res.status(400).json({ error: 'Change request is not pending' });
    }

    const updateRes = await req.db.query(
      `UPDATE profile_change_requests SET status = $1, reviewed_by = $2, reviewed_at = $3, rejection_reason = $4 WHERE id = $5
       RETURNING id, status, reviewed_by, reviewed_at, rejection_reason`,
      ['rejected', actorId, new Date().toISOString(), reason || null, id]
    );
    const updated = updateRes.rows[0];
    if (!updated) return res.status(400).json({ error: 'Failed to update change request' });

    // Notify the requester
    const rejectionMsg = reason
      ? `Your profile change request has been rejected. Reason: ${reason}`
      : 'Your profile change request has been rejected.';

    await createNotification(
      req.db.query,
      changeRequest.user_id,
      'profile_change_rejected',
      'Profile Change Rejected',
      rejectionMsg,
      '/profile',
      { change_request_id: id, rejection_reason: reason }
    ).catch((err) => console.error('Error creating rejection notification:', err));

    res.json(updated);
  } catch (e) {
    console.error('PATCH /api/people/profile-change-request/:id/reject error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
