-- Migration: Add columns to tasks table for task assignment feature
-- Description: Add created_by, assigned_to, project_id and other columns needed for task management
-- Run this in your Supabase SQL Editor

-- Add new columns to tasks table if they don't exist
DO $$ 
BEGIN
  -- Add created_by column
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tasks' AND column_name = 'created_by') THEN
    ALTER TABLE tasks ADD COLUMN created_by UUID REFERENCES profiles(id);
  END IF;
  
  -- Add assigned_to column
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tasks' AND column_name = 'assigned_to') THEN
    ALTER TABLE tasks ADD COLUMN assigned_to UUID REFERENCES profiles(id);
  END IF;
  
  -- Add project_id column
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tasks' AND column_name = 'project_id') THEN
    ALTER TABLE tasks ADD COLUMN project_id UUID REFERENCES projects(id);
  END IF;
  
  -- Add assigned_by column (backward compatibility)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tasks' AND column_name = 'assigned_by') THEN
    ALTER TABLE tasks ADD COLUMN assigned_by UUID REFERENCES profiles(id);
  END IF;
  
  -- Add is_favorite column
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tasks' AND column_name = 'is_favorite') THEN
    ALTER TABLE tasks ADD COLUMN is_favorite BOOLEAN DEFAULT false;
  END IF;
  
  -- Add estimated_hours column
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tasks' AND column_name = 'estimated_hours') THEN
    ALTER TABLE tasks ADD COLUMN estimated_hours DECIMAL(10,2);
  END IF;
  
  -- Add billable column
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tasks' AND column_name = 'billable') THEN
    ALTER TABLE tasks ADD COLUMN billable BOOLEAN DEFAULT false;
  END IF;
END $$;

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_tasks_created_by ON tasks(created_by);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON tasks(assigned_to);
CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);

-- Update RLS policies for tasks table

-- Drop existing problematic policies if they exist
DROP POLICY IF EXISTS "Users can view their own tasks" ON tasks;
DROP POLICY IF EXISTS "Users can view assigned tasks" ON tasks;
DROP POLICY IF EXISTS "Staff can view all tasks" ON tasks;
DROP POLICY IF EXISTS "Users can insert tasks" ON tasks;
DROP POLICY IF EXISTS "Users can update their tasks" ON tasks;
DROP POLICY IF EXISTS "Staff can update any task" ON tasks;

-- Enable RLS if not already enabled
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view tasks they created or are assigned to
CREATE POLICY "Users can view their tasks"
  ON tasks
  FOR SELECT
  USING (
    created_by = auth.uid() 
    OR assigned_to = auth.uid() 
    OR user_id = auth.uid()
  );

-- Policy: Staff can view all tasks
CREATE POLICY "Staff can view all tasks"
  ON tasks
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role IN ('admin', 'hr', 'manager')
    )
  );

-- Policy: Any authenticated user can create tasks
CREATE POLICY "Users can insert tasks"
  ON tasks
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Policy: Users can update tasks they created or are assigned to
CREATE POLICY "Users can update their tasks"
  ON tasks
  FOR UPDATE
  USING (
    created_by = auth.uid() 
    OR assigned_to = auth.uid() 
    OR user_id = auth.uid()
  );

-- Policy: Staff can update any task
CREATE POLICY "Staff can update any task"
  ON tasks
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role IN ('admin', 'hr', 'manager')
    )
  );

-- Policy: Users can delete tasks they created
CREATE POLICY "Users can delete their own tasks"
  ON tasks
  FOR DELETE
  USING (created_by = auth.uid() OR user_id = auth.uid());

-- Policy: Staff can delete any task
CREATE POLICY "Staff can delete any task"
  ON tasks
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role IN ('admin', 'hr', 'manager')
    )
  );

-- Backfill existing tasks: set created_by and assigned_to from user_id if null
UPDATE tasks 
SET created_by = user_id, assigned_to = user_id 
WHERE created_by IS NULL AND user_id IS NOT NULL;
