-- Add onboardingState column to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS "onboardingState" jsonb;

-- Verify the column was added
\d users

