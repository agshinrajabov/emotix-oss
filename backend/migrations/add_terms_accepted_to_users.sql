-- Add terms acceptance fields to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted BOOLEAN DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMP;

-- Update existing users to have terms accepted (they already registered)
UPDATE users SET terms_accepted = true, terms_accepted_at = created_at WHERE terms_accepted = false;
