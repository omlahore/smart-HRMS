-- =============================================================================
-- Attendance Fraud Detection Schema
-- =============================================================================
-- Run AFTER local-schema.sql and seed-data.sql
-- Requires: profiles table to exist
-- PostgreSQL 14+
-- =============================================================================

-- Ensure updated_at trigger function exists (from local-schema.sql)
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- TABLE: attendance_logs
-- =============================================================================
CREATE TABLE IF NOT EXISTS attendance_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,

  -- Basic info
  clock_in_time TIMESTAMPTZ NOT NULL,
  clock_out_time TIMESTAMPTZ,

  -- GPS data
  gps_lat DECIMAL(10, 8),
  gps_long DECIMAL(11, 8),
  gps_accuracy DECIMAL(8, 2),
  location_name TEXT,

  -- Device data
  device_id VARCHAR(255),
  ip_address INET,
  user_agent TEXT,
  browser_fingerprint JSONB,
  wifi_ssid VARCHAR(255),

  -- Fraud detection
  risk_score INTEGER CHECK (risk_score >= 0 AND risk_score <= 100),
  fraud_flags JSONB DEFAULT '[]',
  status VARCHAR(50) NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'flagged', 'rejected')),

  -- Review info
  reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_attendance_logs_user_id ON attendance_logs(user_id);
CREATE INDEX idx_attendance_logs_clock_in_time ON attendance_logs(clock_in_time);
CREATE INDEX idx_attendance_logs_status ON attendance_logs(status);
CREATE INDEX idx_attendance_logs_user_clock ON attendance_logs(user_id, clock_in_time);
CREATE INDEX idx_attendance_logs_risk_score ON attendance_logs(risk_score) WHERE risk_score IS NOT NULL;

CREATE TRIGGER attendance_logs_updated_at
  BEFORE UPDATE ON attendance_logs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- TABLE: employee_patterns
-- =============================================================================
CREATE TABLE IF NOT EXISTS employee_patterns (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,

  typical_arrival_time TIME,
  typical_departure_time TIME,
  typical_location JSONB,  -- { "lat": number, "long": number, "radius": number }
  usual_devices TEXT[],
  usual_ip_ranges TEXT[],
  work_days INTEGER[],  -- 1=Monday to 7=Sunday

  pattern_last_updated TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_employee_patterns_user_id ON employee_patterns(user_id);

-- =============================================================================
-- TABLE: fraud_alerts
-- =============================================================================
CREATE TABLE IF NOT EXISTS fraud_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_log_id UUID NOT NULL REFERENCES attendance_logs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,

  fraud_type VARCHAR(50) NOT NULL CHECK (fraud_type IN ('buddy_punching', 'gps_spoof', 'proxy', 'pattern_anomaly')),
  severity VARCHAR(20) NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
  details JSONB DEFAULT '{}',

  status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'false_positive', 'dismissed')),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_fraud_alerts_attendance_log_id ON fraud_alerts(attendance_log_id);
CREATE INDEX idx_fraud_alerts_user_id ON fraud_alerts(user_id);
CREATE INDEX idx_fraud_alerts_status ON fraud_alerts(status);
CREATE INDEX idx_fraud_alerts_fraud_type ON fraud_alerts(fraud_type);
CREATE INDEX idx_fraud_alerts_created_at ON fraud_alerts(created_at);

-- =============================================================================
-- TABLE: collusion_pairs
-- =============================================================================
CREATE TABLE IF NOT EXISTS collusion_pairs (
  user_id_1 UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  user_id_2 UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,

  co_occurrence_count INTEGER NOT NULL DEFAULT 0,
  time_difference_avg DECIMAL(10, 2),  -- average seconds between clock-ins
  suspicion_score INTEGER CHECK (suspicion_score >= 0 AND suspicion_score <= 100),

  last_detected TIMESTAMPTZ,

  PRIMARY KEY (user_id_1, user_id_2),
  CHECK (user_id_1 < user_id_2)  -- enforce canonical order to avoid duplicates
);

CREATE INDEX idx_collusion_pairs_user_1 ON collusion_pairs(user_id_1);
CREATE INDEX idx_collusion_pairs_user_2 ON collusion_pairs(user_id_2);
CREATE INDEX idx_collusion_pairs_suspicion ON collusion_pairs(suspicion_score DESC) WHERE suspicion_score IS NOT NULL;
