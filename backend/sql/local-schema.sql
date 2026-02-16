-- =============================================================================
-- Mojito People HRMS - Local PostgreSQL Schema
-- =============================================================================
-- Converted from Supabase schema. Removes all Supabase-specific functions
-- (auth.uid(), auth.jwt()) and RLS policies. Application-level permission
-- checks will replace RLS in Phase 2.
--
-- Run order: 1. local-schema.sql  2. seed-data.sql
-- Requires: PostgreSQL 14+
-- =============================================================================

-- Enable UUID extension (built-in in PostgreSQL 13+)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================================================
-- HELPER: updated_at trigger function
-- =============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- TABLE: profiles (users/employees - includes password for auth)
-- =============================================================================
-- Replaces Supabase auth.users + profiles. password_hash stores bcrypt hash.
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255),
  role VARCHAR(50) NOT NULL DEFAULT 'employee' CHECK (role IN ('admin', 'hr', 'manager', 'employee')),
  department VARCHAR(255),
  designation VARCHAR(255),
  position VARCHAR(255),
  hire_date DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  avatar_url TEXT,
  phone VARCHAR(50),
  location VARCHAR(255),
  linkedin_url TEXT,
  reporting_manager_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  team_name VARCHAR(255),
  leave_approver_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  leave_regularisation_approver_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  -- Onboarding: Personal
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  date_of_birth DATE,
  gender VARCHAR(50),
  marital_status VARCHAR(50),
  personal_email VARCHAR(255),
  mobile_number VARCHAR(50),
  -- Onboarding: Address
  permanent_address_line1 TEXT,
  permanent_address_line2 TEXT,
  permanent_city VARCHAR(100),
  permanent_state VARCHAR(100),
  permanent_pin VARCHAR(20),
  communication_address_line1 TEXT,
  communication_address_line2 TEXT,
  communication_city VARCHAR(100),
  communication_state VARCHAR(100),
  communication_pin VARCHAR(20),
  -- Onboarding: Job
  work_role VARCHAR(100),
  nature_of_work VARCHAR(100),
  work_location VARCHAR(255),
  date_of_joining DATE,
  source_of_hire VARCHAR(255),
  salary DECIMAL(12,2),
  -- Onboarding: Bank & Tax
  bank_holder_name VARCHAR(255),
  bank_account_number VARCHAR(50),
  bank_ifsc VARCHAR(20),
  bank_name VARCHAR(255),
  bank_branch VARCHAR(255),
  pan VARCHAR(20),
  aadhaar VARCHAR(50),
  -- Onboarding: Emergency & Nominee (JSONB)
  emergency_contacts JSONB,
  nominees JSONB,
  -- Onboarding: Consent
  policy_acknowledged BOOLEAN DEFAULT false,
  terms_accepted BOOLEAN DEFAULT false,
  data_consent BOOLEAN DEFAULT false,
  e_signature TEXT,
  consent_date VARCHAR(50),
  has_seen_change_password_prompt BOOLEAN DEFAULT false,
  has_reviewed_personal_info BOOLEAN DEFAULT false,
  has_seen_welcome_animation BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_profiles_email ON profiles(email);
CREATE INDEX idx_profiles_role ON profiles(role);
CREATE INDEX idx_profiles_is_active ON profiles(is_active);
CREATE INDEX idx_profiles_reporting_manager ON profiles(reporting_manager_id);
CREATE INDEX idx_profiles_leave_approver ON profiles(leave_approver_id);
CREATE INDEX idx_profiles_leave_regularisation_approver ON profiles(leave_regularisation_approver_id);
CREATE INDEX idx_profiles_department ON profiles(department);

CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- TABLE: clients
-- =============================================================================
CREATE TABLE IF NOT EXISTS clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name VARCHAR(255) NOT NULL,
  primary_poc_name VARCHAR(255),
  primary_poc_email VARCHAR(255),
  primary_poc_phone VARCHAR(50),
  company_domain VARCHAR(255),
  logo_url TEXT,
  status VARCHAR(50) DEFAULT 'prospect' CHECK (status IN ('active', 'lapsed', 'prospect')),
  contract_type VARCHAR(100),
  notes TEXT,
  is_archived BOOLEAN DEFAULT false,
  brand_kit JSONB,
  client_metadata JSONB,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_clients_status ON clients(status);
CREATE INDEX idx_clients_company_domain ON clients(company_domain);
CREATE INDEX idx_clients_primary_poc_email ON clients(primary_poc_email);
CREATE INDEX idx_clients_is_archived ON clients(is_archived);

CREATE TRIGGER clients_updated_at
  BEFORE UPDATE ON clients
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- TABLE: client_notes
-- =============================================================================
CREATE TABLE IF NOT EXISTS client_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_client_notes_client_id ON client_notes(client_id);

-- =============================================================================
-- TABLE: projects
-- =============================================================================
CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  color VARCHAR(50),
  is_archived BOOLEAN DEFAULT false,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_projects_client_id ON projects(client_id);
CREATE INDEX idx_projects_is_archived ON projects(is_archived);

CREATE TRIGGER projects_updated_at
  BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- TABLE: tasks
-- =============================================================================
CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  title VARCHAR(500) NOT NULL,
  description TEXT,
  status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  priority VARCHAR(50) DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  due_date DATE,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  assigned_to UUID REFERENCES profiles(id) ON DELETE SET NULL,
  assigned_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  is_favorite BOOLEAN DEFAULT false,
  estimated_hours DECIMAL(10,2),
  billable BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tasks_user_id ON tasks(user_id);
CREATE INDEX idx_tasks_created_by ON tasks(created_by);
CREATE INDEX idx_tasks_assigned_to ON tasks(assigned_to);
CREATE INDEX idx_tasks_project_id ON tasks(project_id);
CREATE INDEX idx_tasks_status ON tasks(status);
CREATE INDEX idx_tasks_due_date ON tasks(due_date);

CREATE TRIGGER tasks_updated_at
  BEFORE UPDATE ON tasks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- TABLE: task_collaborators
-- =============================================================================
CREATE TABLE IF NOT EXISTS task_collaborators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  added_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(task_id, user_id)
);

CREATE INDEX idx_task_collaborators_task_id ON task_collaborators(task_id);
CREATE INDEX idx_task_collaborators_user_id ON task_collaborators(user_id);

-- =============================================================================
-- TABLE: task_comments
-- =============================================================================
CREATE TABLE IF NOT EXISTS task_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_task_comments_task_id ON task_comments(task_id);
CREATE INDEX idx_task_comments_user_id ON task_comments(user_id);

CREATE TRIGGER task_comments_updated_at
  BEFORE UPDATE ON task_comments
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- TABLE: time_logs
-- =============================================================================
CREATE TABLE IF NOT EXISTS time_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  clock_in TIMESTAMPTZ NOT NULL,
  clock_out TIMESTAMPTZ,
  total_hours DECIMAL(10,2),
  notes TEXT,
  plan_today TEXT,
  asana_updated BOOLEAN,
  blockers TEXT,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
  billable BOOLEAN DEFAULT false,
  extra BOOLEAN DEFAULT false,
  extra_billing_reason TEXT,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_time_logs_user_id ON time_logs(user_id);
CREATE INDEX idx_time_logs_clock_in ON time_logs(clock_in);
CREATE INDEX idx_time_logs_project_id ON time_logs(project_id);

-- =============================================================================
-- TABLE: leave_requests
-- =============================================================================
CREATE TABLE IF NOT EXISTS leave_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  leave_type VARCHAR(50) NOT NULL CHECK (leave_type IN ('sick', 'vacation', 'personal', 'maternity', 'paternity', 'emergency')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_days DECIMAL(5,2) NOT NULL,
  leave_duration_type VARCHAR(50) DEFAULT 'full_day' CHECK (leave_duration_type IN ('full_day', 'half_day', 'work_from_home')),
  reason TEXT,
  status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  approved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_leave_requests_user_id ON leave_requests(user_id);
CREATE INDEX idx_leave_requests_status ON leave_requests(status);
CREATE INDEX idx_leave_requests_start_date ON leave_requests(start_date);
CREATE INDEX idx_leave_requests_approved_by ON leave_requests(approved_by);

CREATE TRIGGER leave_requests_updated_at
  BEFORE UPDATE ON leave_requests
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- TABLE: leave_balances
-- =============================================================================
CREATE TABLE IF NOT EXISTS leave_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  pl_entitled INTEGER DEFAULT 24,
  pl_carried_forward INTEGER DEFAULT 0,
  pl_used DECIMAL(10,2) DEFAULT 0,
  wfh_used DECIMAL(10,2) DEFAULT 0,
  personal_used DECIMAL(10,2) DEFAULT 0,
  birthday_used DECIMAL(10,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, year)
);

CREATE INDEX idx_leave_balances_user_year ON leave_balances(user_id, year);

CREATE TRIGGER leave_balances_updated_at
  BEFORE UPDATE ON leave_balances
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- TABLE: notifications
-- =============================================================================
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type VARCHAR(100),
  title VARCHAR(500),
  message TEXT,
  link VARCHAR(500),
  metadata JSONB DEFAULT '{}',
  read BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_read ON notifications(read);

-- =============================================================================
-- TABLE: profile_change_requests
-- =============================================================================
CREATE TABLE IF NOT EXISTS profile_change_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  changes JSONB DEFAULT '{}',
  message TEXT,
  requested_fields TEXT[],
  status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_profile_change_requests_user_id ON profile_change_requests(user_id);
CREATE INDEX idx_profile_change_requests_status ON profile_change_requests(status);

-- =============================================================================
-- TABLE: expenses
-- =============================================================================
CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expense_date DATE NOT NULL,
  category VARCHAR(100),
  amount DECIMAL(12,2) NOT NULL,
  description TEXT,
  proof_url TEXT,
  billable BOOLEAN DEFAULT false,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  status VARCHAR(50) DEFAULT 'pending',
  level1_status VARCHAR(50),
  level1_reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  level1_reviewed_at TIMESTAMPTZ,
  level1_rejection_reason TEXT,
  level2_status VARCHAR(50),
  level2_reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  level2_reviewed_at TIMESTAMPTZ,
  payout_notes TEXT,
  reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_expenses_user_id ON expenses(user_id);
CREATE INDEX idx_expenses_expense_date ON expenses(expense_date);
CREATE INDEX idx_expenses_client_id ON expenses(client_id);

CREATE TRIGGER expenses_updated_at
  BEFORE UPDATE ON expenses
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- TABLE: reimbursements
-- =============================================================================
CREATE TABLE IF NOT EXISTS reimbursements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title VARCHAR(500) NOT NULL,
  category VARCHAR(100),
  amount DECIMAL(12,2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'INR',
  spend_date DATE NOT NULL,
  notes TEXT,
  status VARCHAR(50) DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'rejected', 'paid')),
  approved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejection_reason TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_reimbursements_user_id ON reimbursements(user_id);
CREATE INDEX idx_reimbursements_status ON reimbursements(status);
CREATE INDEX idx_reimbursements_spend_date ON reimbursements(spend_date);

CREATE TRIGGER reimbursements_updated_at
  BEFORE UPDATE ON reimbursements
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- TABLE: reimbursement_files
-- =============================================================================
CREATE TABLE IF NOT EXISTS reimbursement_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reimbursement_id UUID NOT NULL REFERENCES reimbursements(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  mime_type VARCHAR(100),
  size_bytes BIGINT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_reimbursement_files_reimbursement_id ON reimbursement_files(reimbursement_id);

-- =============================================================================
-- TABLE: announcements
-- =============================================================================
CREATE TABLE IF NOT EXISTS announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(500) NOT NULL,
  content TEXT,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  attachment_url TEXT,
  allow_reactions BOOLEAN DEFAULT true,
  allow_comments BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_announcements_created_at ON announcements(created_at);

CREATE TRIGGER announcements_updated_at
  BEFORE UPDATE ON announcements
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- TABLE: announcement_reactions
-- =============================================================================
CREATE TABLE IF NOT EXISTS announcement_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id UUID NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  emoji VARCHAR(50) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(announcement_id, user_id)
);

CREATE INDEX idx_announcement_reactions_announcement_id ON announcement_reactions(announcement_id);

-- =============================================================================
-- TABLE: announcement_comments
-- =============================================================================
CREATE TABLE IF NOT EXISTS announcement_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id UUID NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_announcement_comments_announcement_id ON announcement_comments(announcement_id);

-- =============================================================================
-- TABLE: ad_spend_logs
-- =============================================================================
CREATE TABLE IF NOT EXISTS ad_spend_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES clients(id) ON DELETE CASCADE,
  platform VARCHAR(50) NOT NULL,
  base_amount DECIMAL(12,2) NOT NULL,
  gst_amount DECIMAL(12,2) DEFAULT 0,
  total_amount DECIMAL(12,2) NOT NULL,
  spend_date DATE NOT NULL,
  proof_url TEXT,
  notes TEXT,
  is_billable BOOLEAN DEFAULT true,
  billing_status VARCHAR(50) DEFAULT 'pending',
  logged_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_ad_spend_logs_client_id ON ad_spend_logs(client_id);
CREATE INDEX idx_ad_spend_logs_spend_date ON ad_spend_logs(spend_date);
CREATE INDEX idx_ad_spend_logs_billing_status ON ad_spend_logs(billing_status);

CREATE TRIGGER ad_spend_logs_updated_at
  BEFORE UPDATE ON ad_spend_logs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- TABLE: departments (reference/lookup for seed)
-- =============================================================================
CREATE TABLE IF NOT EXISTS departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================================================
-- TABLE: designations (reference/lookup for seed)
-- =============================================================================
CREATE TABLE IF NOT EXISTS designations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(name, department_id)
);

CREATE INDEX idx_designations_department_id ON designations(department_id);
