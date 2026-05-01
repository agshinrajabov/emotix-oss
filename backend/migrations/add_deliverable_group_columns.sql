-- ==========================================
-- MIGRATION: Add Deliverable Group Columns to user_agent_chats
-- Date: 2026-02-23
-- Description: Adds deliverableGroupId and deliverableSequence for multi-deliverable output (012-agent-rich-output)
-- ==========================================

-- Add deliverable group ID (UUID) - groups multiple cards from same agent analysis
ALTER TABLE user_agent_chats ADD COLUMN IF NOT EXISTS "deliverableGroupId" uuid NULL;

-- Add deliverable sequence (INT) - ordering within a group
ALTER TABLE user_agent_chats ADD COLUMN IF NOT EXISTS "deliverableSequence" int NULL;

-- Index for efficient group lookups
CREATE INDEX IF NOT EXISTS idx_user_agent_chats_deliverable_group
  ON user_agent_chats("deliverableGroupId")
  WHERE "deliverableGroupId" IS NOT NULL;

-- Log migration
DO $$
BEGIN
  RAISE NOTICE '✅ Deliverable group columns added to user_agent_chats table';
END $$;
