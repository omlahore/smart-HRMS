-- Migration: Create task_collaborators table
-- Description: Table for storing collaborators on tasks (many-to-many relationship)

CREATE TABLE IF NOT EXISTS task_collaborators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  added_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(task_id, user_id)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_task_collaborators_task_id ON task_collaborators(task_id);
CREATE INDEX IF NOT EXISTS idx_task_collaborators_user_id ON task_collaborators(user_id);

-- Enable RLS
ALTER TABLE task_collaborators ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view collaborators for tasks they can see
CREATE POLICY "Users can view task collaborators"
  ON task_collaborators
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM tasks
      WHERE tasks.id = task_collaborators.task_id
      AND (
        tasks.created_by = auth.uid() 
        OR tasks.assigned_to = auth.uid() 
        OR tasks.user_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM profiles
          WHERE profiles.id = auth.uid()
          AND profiles.role IN ('admin', 'hr', 'manager')
        )
      )
    )
  );

-- Policy: Users can add collaborators to tasks they created or are assigned to
CREATE POLICY "Users can add task collaborators"
  ON task_collaborators
  FOR INSERT
  WITH CHECK (
    auth.uid() = added_by
    AND EXISTS (
      SELECT 1 FROM tasks
      WHERE tasks.id = task_collaborators.task_id
      AND (
        tasks.created_by = auth.uid() 
        OR tasks.assigned_to = auth.uid()
        OR EXISTS (
          SELECT 1 FROM profiles
          WHERE profiles.id = auth.uid()
          AND profiles.role IN ('admin', 'hr', 'manager')
        )
      )
    )
  );

-- Policy: Users can remove collaborators from tasks they created or are assigned to
CREATE POLICY "Users can remove task collaborators"
  ON task_collaborators
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM tasks
      WHERE tasks.id = task_collaborators.task_id
      AND (
        tasks.created_by = auth.uid() 
        OR tasks.assigned_to = auth.uid()
        OR task_collaborators.user_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM profiles
          WHERE profiles.id = auth.uid()
          AND profiles.role IN ('admin', 'hr', 'manager')
        )
      )
    )
  );
