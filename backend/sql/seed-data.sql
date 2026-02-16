-- =============================================================================
-- Mojito People HRMS - Seed Data
-- =============================================================================
-- Run AFTER local-schema.sql
-- Creates: admin user, sample departments, sample designations
--
-- Admin credentials:
--   Email: admin@mojito.local
--   Password: admin123
--
-- Employee credentials:
--   Email: employee@mojito.local
--   Password: employee123
-- =============================================================================

-- =============================================================================
-- ADMIN USER
-- =============================================================================
-- bcrypt hash for "admin123" (10 rounds)
-- Generated with: bcrypt.hashSync('admin123', 10)
INSERT INTO profiles (
  id,
  email,
  password_hash,
  full_name,
  role,
  department,
  designation,
  is_active,
  has_seen_change_password_prompt,
  has_reviewed_personal_info
) VALUES (
  'a0000000-0000-0000-0000-000000000001'::uuid,
  'admin@mojito.local',
  '$2b$10$I0ylm7wdwwlkjQstFY8UjOFOC6TwdsCiEN6qOTPKaOmt2Nkr/CeTi',
  'System Administrator',
  'admin',
  'Human Resources',
  'HR head',
  true,
  true,
  true
) ON CONFLICT (email) DO NOTHING;

-- =============================================================================
-- EMPLOYEE USER (for testing)
-- =============================================================================
-- bcrypt hash for "employee123" (10 rounds)
INSERT INTO profiles (
  id,
  email,
  password_hash,
  full_name,
  role,
  department,
  designation,
  is_active,
  has_seen_change_password_prompt,
  has_reviewed_personal_info
) VALUES (
  'b0000000-0000-0000-0000-000000000002'::uuid,
  'employee@mojito.local',
  '$2b$10$daUaqOMIy5GeehA41MnhOuT4krK/2S5LMLWRFfzIoDpv7.pw4lcyC',
  'Test Employee',
  'employee',
  'Development',
  'Junior FSD',
  true,
  true,
  true
) ON CONFLICT (email) DO NOTHING;

-- =============================================================================
-- SAMPLE DEPARTMENTS
-- =============================================================================
INSERT INTO departments (name) VALUES
  ('Account Management'),
  ('Creative - Content'),
  ('Creative - Design'),
  ('Creative - Video'),
  ('Video Production'),
  ('Performance Management'),
  ('Development'),
  ('Human Resources'),
  ('Finance'),
  ('Sales')
ON CONFLICT (name) DO NOTHING;

-- =============================================================================
-- SAMPLE DESIGNATIONS (linked to departments by name)
-- =============================================================================
INSERT INTO designations (name, department_id)
SELECT v.name, d.id FROM (VALUES
  ('Brand Solutions - Sr. Manager', 'Account Management'),
  ('Brand Solutions - Manager', 'Account Management'),
  ('Senior AM', 'Account Management'),
  ('AM', 'Account Management'),
  ('Account Executive', 'Account Management'),
  ('Senior Content Strategist', 'Creative - Content'),
  ('Content Strategist', 'Creative - Content'),
  ('Content Executive', 'Creative - Content'),
  ('Art Director', 'Creative - Design'),
  ('Content Lead (All rounder)', 'Creative - Design'),
  ('Senior Graphic Designer', 'Creative - Design'),
  ('Junior Graphic Designer', 'Creative - Design'),
  ('Product Designer', 'Creative - Design'),
  ('UI UX Designer', 'Creative - Design'),
  ('Graphic Executive', 'Creative - Design'),
  ('Senior Video Editor (all rounder)', 'Creative - Video'),
  ('Video Editor', 'Creative - Video'),
  ('Video Editor Executive', 'Creative - Video'),
  ('Executive Producer', 'Video Production'),
  ('Producer', 'Video Production'),
  ('Production Manager', 'Video Production'),
  ('DOP', 'Video Production'),
  ('Photographer', 'Video Production'),
  ('Cinematographer', 'Video Production'),
  ('VFX Artist', 'Video Production'),
  ('Motion Graphics Artist', 'Video Production'),
  ('Senior Growth Manager', 'Performance Management'),
  ('Growth Manager', 'Performance Management'),
  ('Performance Management Executive', 'Performance Management'),
  ('Project Manager', 'Development'),
  ('Senior FSD', 'Development'),
  ('Junior FSD', 'Development'),
  ('SD Intern', 'Development'),
  ('HR head', 'Human Resources'),
  ('HR Executive', 'Human Resources'),
  ('HR intern', 'Human Resources'),
  ('Talent Acquisition Specialists/Managers', 'Human Resources'),
  ('CFO', 'Finance'),
  ('Accounts Executive', 'Finance'),
  ('Sales Head', 'Sales'),
  ('Sales Executive', 'Sales')
) AS v(name, dept_name)
JOIN departments d ON d.name = v.dept_name
ON CONFLICT (name, department_id) DO NOTHING;
