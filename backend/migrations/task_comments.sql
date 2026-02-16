-- Migration: Create task_comments table
-- Description: Table for storing comments on tasks

CREATE TABLE IF NOT EXISTS task_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_task_comments_task_id ON task_comments(task_id);
CREATE INDEX IF NOT EXISTS idx_task_comments_user_id ON task_comments(user_id);

-- Enable RLS
ALTER TABLE task_comments ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view comments for tasks they can see
CREATE POLICY "Users can view task comments"
  ON task_comments
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM tasks
      WHERE tasks.id = task_comments.task_id
      AND (
        tasks.created_by = auth.uid() 
        OR tasks.assigned_to = auth.uid() 
        OR tasks.user_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM task_collaborators
          WHERE task_collaborators.task_id = tasks.id
          AND task_collaborators.user_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1 FROM profiles
          WHERE profiles.id = auth.uid()
          AND profiles.role IN ('admin', 'hr', 'manager')
        )
      )
    )
  );

-- Policy: Users can insert their own comments
CREATE POLICY "Users can insert task comments"
  ON task_comments
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Policy: Users can update their own comments
CREATE POLICY "Users can update their own task comments"
  ON task_comments
  FOR UPDATE
  USING (auth.uid() = user_id);

-- Policy: Users can delete their own comments
CREATE POLICY "Users can delete their own task comments"
  ON task_comments
  FOR DELETE
  USING (auth.uid() = user_id);

-- Policy: Staff can delete any comment
CREATE POLICY "Staff can delete any task comment"
  ON task_comments
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role IN ('admin', 'hr', 'manager')
    )
  );
