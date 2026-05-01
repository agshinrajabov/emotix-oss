-- ==========================================
-- MIGRATION: Add Auth Security Fields to Users Table
-- Date: 2025-10-31
-- Description: Adds password reset, magic link, refresh token, and account lockout fields
-- ==========================================

-- Add password reset fields
ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_password_token VARCHAR(255) NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_password_expiry TIMESTAMP NULL;

-- Add magic link fields
ALTER TABLE users ADD COLUMN IF NOT EXISTS magic_link_token VARCHAR(255) NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS magic_link_expiry TIMESTAMP NULL;

-- Add refresh token for JWT
ALTER TABLE users ADD COLUMN IF NOT EXISTS refresh_token VARCHAR(500) NULL;

-- Add account security fields
ALTER TABLE users ADD COLUMN IF NOT EXISTS login_attempts INT DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMP NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_ip VARCHAR(45) NULL;

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_users_reset_password_token ON users(reset_password_token) WHERE reset_password_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_magic_link_token ON users(magic_link_token) WHERE magic_link_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_refresh_token ON users(refresh_token) WHERE refresh_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_locked_until ON users(locked_until) WHERE locked_until IS NOT NULL;

-- Log migration
DO $$
BEGIN
  RAISE NOTICE '✅ Auth security fields added to users table';
END $$;

