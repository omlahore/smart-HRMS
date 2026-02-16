-- Ad Spend Tracking Feature - Database Migration
-- Run this in Supabase SQL Editor

-- Create ad_spend_logs table
CREATE TABLE IF NOT EXISTS ad_spend_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  client_id UUID REFERENCES clients(id) ON DELETE CASCADE,
  platform VARCHAR(50) NOT NULL, -- 'facebook', 'google', 'linkedin', 'instagram', 'twitter', 'other'
  base_amount DECIMAL(12,2) NOT NULL,
  gst_amount DECIMAL(12,2) DEFAULT 0, -- Auto-calculated: base_amount * 0.18
  total_amount DECIMAL(12,2) NOT NULL, -- base_amount + gst_amount
  spend_date DATE NOT NULL,
  proof_url TEXT,
  notes TEXT,
  is_billable BOOLEAN DEFAULT true,
  billing_status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'approved', 'invoiced'
  logged_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add indexes for common queries
CREATE INDEX IF NOT EXISTS idx_ad_spend_logs_client_id ON ad_spend_logs(client_id);
CREATE INDEX IF NOT EXISTS idx_ad_spend_logs_spend_date ON ad_spend_logs(spend_date);
CREATE INDEX IF NOT EXISTS idx_ad_spend_logs_billing_status ON ad_spend_logs(billing_status);

-- Enable RLS
ALTER TABLE ad_spend_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Allow authenticated users to read ad spend logs
CREATE POLICY "Authenticated users can read ad_spend_logs"
ON ad_spend_logs FOR SELECT
TO authenticated
USING (true);

-- RLS Policy: Allow authenticated users to insert ad spend logs
CREATE POLICY "Authenticated users can insert ad_spend_logs"
ON ad_spend_logs FOR INSERT
TO authenticated
WITH CHECK (true);

-- RLS Policy: Allow authenticated users to update ad spend logs
CREATE POLICY "Authenticated users can update ad_spend_logs"
ON ad_spend_logs FOR UPDATE
TO authenticated
USING (true);

-- RLS Policy: Allow authenticated users to delete ad spend logs
CREATE POLICY "Authenticated users can delete ad_spend_logs"
ON ad_spend_logs FOR DELETE
TO authenticated
USING (true);

-- Grant permissions to service role
GRANT ALL ON ad_spend_logs TO service_role;

-- Note: The ad_payment_mode field is stored in the existing client_metadata JSON column
-- on the clients table, so no schema changes needed for clients table.
