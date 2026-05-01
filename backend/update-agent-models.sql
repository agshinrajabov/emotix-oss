-- ===================================================================
-- UPDATE AGENT MODELS FROM GPT-4-TURBO TO GPT-4O-MINI
-- ===================================================================
-- This migration fixes the web_search compatibility issue by updating
-- all agents using gpt-4-turbo to use gpt-4o-mini instead.
--
-- Why?
-- - gpt-4-turbo does NOT support OpenAI's hosted web_search tool
-- - gpt-4o-mini DOES support web_search
-- - gpt-4o-mini is CHEAPER and FASTER
-- - gpt-4o-mini has better quality than gpt-4-turbo for most tasks
--
-- ===================================================================

-- 1. Check current agent models
SELECT 
  id,
  name,
  role,
  "llmModel",
  "llmProvider",
  "createdAt"
FROM agents
WHERE "llmModel" = 'gpt-4-turbo'
   OR "llmModel" = 'gpt-4-turbo-preview'
ORDER BY "createdAt" DESC;

-- 2. Update all agents using gpt-4-turbo to gpt-4o-mini
UPDATE agents
SET "llmModel" = 'gpt-4o-mini',
    "updatedAt" = NOW()
WHERE "llmModel" IN ('gpt-4-turbo', 'gpt-4-turbo-preview');

-- 3. Verify the update
SELECT 
  id,
  name,
  role,
  "llmModel",
  "llmProvider",
  "updatedAt"
FROM agents
WHERE "llmModel" = 'gpt-4o-mini'
ORDER BY "updatedAt" DESC;

-- 4. Check if any agents still have incompatible models
SELECT 
  "llmModel",
  COUNT(*) as agent_count
FROM agents
GROUP BY "llmModel"
ORDER BY agent_count DESC;

