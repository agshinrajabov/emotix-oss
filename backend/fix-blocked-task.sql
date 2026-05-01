-- ===================================================================
-- FIX BLOCKED TASKS IN PRODUCTION
-- ===================================================================
-- This script helps diagnose and fix blocked tasks

-- 1. CHECK: View all blocked tasks with their reasons
SELECT 
  id,
  title,
  status,
  blocked_reason,
  created_at,
  updated_at,
  required_tool
FROM tasks
WHERE status = 'blocked'
ORDER BY updated_at DESC;

-- 2. SPECIFIC: Check the survey task that's blocked
SELECT 
  id,
  title,
  description,
  status,
  blocked_reason,
  required_tool,
  created_at,
  updated_at
FROM tasks
WHERE title LIKE '%survey%' OR title LIKE '%interview guide%'
ORDER BY created_at DESC
LIMIT 5;

-- ===================================================================
-- OPTION A: Reset blocked task to pending (will retry automatically)
-- ===================================================================
-- Replace 'TASK_ID_HERE' with the actual task ID from the query above

-- UPDATE tasks 
-- SET 
--   status = 'pending',
--   blocked_reason = NULL,
--   updated_at = NOW()
-- WHERE id = 'TASK_ID_HERE';

-- ===================================================================
-- OPTION B: Mark task as completed (if you want to skip it)
-- ===================================================================
-- Replace 'TASK_ID_HERE' with the actual task ID

-- UPDATE tasks 
-- SET 
--   status = 'completed',
--   result = 'Manually completed - skipped due to blocking issue',
--   completed_at = NOW(),
--   updated_at = NOW()
-- WHERE id = 'TASK_ID_HERE';

-- ===================================================================
-- OPTION C: Delete the blocked task (if it's not needed)
-- ===================================================================
-- Replace 'TASK_ID_HERE' with the actual task ID

-- DELETE FROM tasks WHERE id = 'TASK_ID_HERE';

-- ===================================================================
-- VERIFICATION: Check task status after update
-- ===================================================================
-- SELECT id, title, status, blocked_reason 
-- FROM tasks 
-- WHERE id = 'TASK_ID_HERE';

