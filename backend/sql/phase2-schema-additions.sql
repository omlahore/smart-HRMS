-- Phase 2 schema additions for Supabase→pg migration
-- Run after local-schema.sql. Adds tables/columns used by aura, bug_reports, billables.

-- Profiles: Aura columns
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS spendable_aura INTEGER DEFAULT 0;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS lifetime_xp INTEGER DEFAULT 0;

-- time_logs: billing columns for billables review
ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS billing_status VARCHAR(50) DEFAULT 'pending';
ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS waive_note TEXT;

-- time_logs: GPS/device data for fraud detection (migrate to attendance_logs later)
ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS gps_lat DECIMAL(10, 8);
ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS gps_long DECIMAL(11, 8);
ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS gps_accuracy DECIMAL(8, 2);
ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS device_id VARCHAR(255);

-- bug_reports
CREATE TABLE IF NOT EXISTS bug_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  title VARCHAR(500) NOT NULL,
  description TEXT NOT NULL,
  steps_to_replicate TEXT,
  how_encountered TEXT,
  severity VARCHAR(50) DEFAULT 'medium',
  status VARCHAR(50) DEFAULT 'open',
  image_url TEXT,
  image_path TEXT,
  browser_info TEXT,
  device_info TEXT,
  page_url TEXT,
  resolved_at TIMESTAMPTZ,
  resolved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  admin_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bug_reports_user_id ON bug_reports(user_id);
CREATE INDEX IF NOT EXISTS idx_bug_reports_status ON bug_reports(status);

-- Aura tables
CREATE TABLE IF NOT EXISTS aura_reasons (
  id VARCHAR(100) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  points INTEGER NOT NULL,
  roles TEXT[] DEFAULT '{}',
  is_active BOOLEAN DEFAULT true,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS aura_shop_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  cost INTEGER NOT NULL,
  effort_description TEXT,
  icon_name VARCHAR(100),
  image_url TEXT,
  stock_quantity INTEGER,
  is_active BOOLEAN DEFAULT true,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS aura_monthly_limits (
  role VARCHAR(50) PRIMARY KEY,
  limit_amount INTEGER NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  updated_by UUID REFERENCES profiles(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS aura_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  giver_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  receiver_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  points INTEGER NOT NULL,
  reason VARCHAR(255),
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_aura_transactions_giver ON aura_transactions(giver_id);
CREATE INDEX IF NOT EXISTS idx_aura_transactions_receiver ON aura_transactions(receiver_id);
CREATE INDEX IF NOT EXISTS idx_aura_transactions_created ON aura_transactions(created_at);

CREATE TABLE IF NOT EXISTS aura_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  shop_item_id UUID NOT NULL REFERENCES aura_shop_items(id) ON DELETE CASCADE,
  cost INTEGER NOT NULL,
  status VARCHAR(50) DEFAULT 'pending',
  fulfilled_at TIMESTAMPTZ,
  fulfilled_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_aura_redemptions_user ON aura_redemptions(user_id);
CREATE INDEX IF NOT EXISTS idx_aura_redemptions_shop_item ON aura_redemptions(shop_item_id);
CREATE INDEX IF NOT EXISTS idx_aura_redemptions_status ON aura_redemptions(status);

-- announcements: add attachment_name (description maps to content)
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS attachment_name TEXT;
