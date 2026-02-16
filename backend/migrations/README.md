# Database Migrations

## Migration: Add Leave Approver Columns

**File:** `add_leave_approver_columns.sql`

**Description:** Adds `leave_approver_id` and `leave_regularisation_approver_id` columns to the `profiles` table to support custom approval routing for leave requests.

### How to Run

1. **Via Supabase Dashboard:**
   - Go to your Supabase project dashboard
   - Navigate to SQL Editor
   - Copy and paste the contents of `add_leave_approver_columns.sql`
   - Click "Run" to execute the migration

2. **Via Supabase CLI:**
   ```bash
   supabase db push
   ```
   (If you have migrations set up with Supabase CLI)

3. **Via psql or direct database connection:**
   ```bash
   psql -h <your-db-host> -U <your-user> -d <your-database> -f add_leave_approver_columns.sql
   ```

### What This Migration Does

- Adds `leave_approver_id` column (UUID, nullable, references profiles.id)
- Adds `leave_regularisation_approver_id` column (UUID, nullable, references profiles.id)
- Creates indexes on both columns for better query performance
- Adds column comments for documentation

### Rollback (if needed)

If you need to rollback this migration:

```sql
-- Remove indexes
DROP INDEX IF EXISTS idx_profiles_leave_approver_id;
DROP INDEX IF EXISTS idx_profiles_leave_regularisation_approver_id;

-- Remove columns
ALTER TABLE profiles DROP COLUMN IF EXISTS leave_approver_id;
ALTER TABLE profiles DROP COLUMN IF EXISTS leave_regularisation_approver_id;
```


