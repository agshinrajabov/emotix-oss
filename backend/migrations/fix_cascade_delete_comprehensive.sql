-- ==========================================
-- FIX ORPHAN RECORDS - COMPREHENSIVE CASCADE DELETE
-- ==========================================

-- 1. Tasks -> Deliverables (delete deliverables when task deleted)
ALTER TABLE deliverables 
DROP CONSTRAINT IF EXISTS deliverables_task_id_fkey,
ADD CONSTRAINT deliverables_task_id_fkey 
  FOREIGN KEY (task_id) 
  REFERENCES tasks(id) 
  ON DELETE CASCADE;

-- 2. Tasks -> AgentActions (delete actions when task deleted)
ALTER TABLE agent_actions
DROP CONSTRAINT IF EXISTS agent_actions_task_id_fkey,
ADD CONSTRAINT agent_actions_task_id_fkey 
  FOREIGN KEY (task_id) 
  REFERENCES tasks(id) 
  ON DELETE CASCADE;

-- 3. Tasks -> ResearchSources (delete sources when task deleted)
ALTER TABLE research_sources
DROP CONSTRAINT IF EXISTS research_sources_task_id_fkey,
ADD CONSTRAINT research_sources_task_id_fkey 
  FOREIGN KEY (task_id) 
  REFERENCES tasks(id) 
  ON DELETE CASCADE;

-- 4. Tasks -> Subtasks (delete subtasks when parent task deleted)
ALTER TABLE tasks
DROP CONSTRAINT IF EXISTS tasks_parent_task_id_fkey,
ADD CONSTRAINT tasks_parent_task_id_fkey 
  FOREIGN KEY (parent_task_id) 
  REFERENCES tasks(id) 
  ON DELETE CASCADE;

-- 5. Projects -> Tasks (delete tasks when project deleted)
ALTER TABLE tasks
DROP CONSTRAINT IF EXISTS tasks_project_id_fkey,
ADD CONSTRAINT tasks_project_id_fkey 
  FOREIGN KEY (project_id) 
  REFERENCES projects(id) 
  ON DELETE CASCADE;

-- 6. Workspaces -> Projects (delete projects when workspace deleted)
ALTER TABLE projects
DROP CONSTRAINT IF EXISTS projects_workspace_id_fkey,
ADD CONSTRAINT projects_workspace_id_fkey 
  FOREIGN KEY (workspace_id) 
  REFERENCES workspaces(id) 
  ON DELETE CASCADE;

-- 7. Workspaces -> Agents (delete agents when workspace deleted)
ALTER TABLE agents
DROP CONSTRAINT IF EXISTS agents_workspace_id_fkey,
ADD CONSTRAINT agents_workspace_id_fkey 
  FOREIGN KEY (workspace_id) 
  REFERENCES workspaces(id) 
  ON DELETE CASCADE;

-- 8. Workspaces -> AgentMessages (delete messages when workspace deleted)
ALTER TABLE agent_messages
DROP CONSTRAINT IF EXISTS agent_messages_workspace_id_fkey,
ADD CONSTRAINT agent_messages_workspace_id_fkey 
  FOREIGN KEY (workspace_id) 
  REFERENCES workspaces(id) 
  ON DELETE CASCADE;

-- 9. Workspaces -> AgentConnections (delete connections when workspace deleted)
ALTER TABLE agent_connections
DROP CONSTRAINT IF EXISTS agent_connections_workspace_id_fkey,
ADD CONSTRAINT agent_connections_workspace_id_fkey 
  FOREIGN KEY (workspace_id) 
  REFERENCES workspaces(id) 
  ON DELETE CASCADE;

-- 10. Workspaces -> Integrations (delete integrations when workspace deleted)
ALTER TABLE integrations
DROP CONSTRAINT IF EXISTS integrations_workspace_id_fkey,
ADD CONSTRAINT integrations_workspace_id_fkey 
  FOREIGN KEY (workspace_id) 
  REFERENCES workspaces(id) 
  ON DELETE CASCADE;

-- 11. Workspaces -> UserQuotas (delete quotas when workspace deleted)
ALTER TABLE user_quotas
DROP CONSTRAINT IF EXISTS user_quotas_workspace_id_fkey,
ADD CONSTRAINT user_quotas_workspace_id_fkey 
  FOREIGN KEY (workspace_id) 
  REFERENCES workspaces(id) 
  ON DELETE CASCADE;

-- 12. Workspaces -> Subscriptions (delete subscriptions when workspace deleted)
ALTER TABLE subscriptions
DROP CONSTRAINT IF EXISTS subscriptions_workspace_id_fkey,
ADD CONSTRAINT subscriptions_workspace_id_fkey 
  FOREIGN KEY (workspace_id) 
  REFERENCES workspaces(id) 
  ON DELETE CASCADE;

-- 13. Users -> Workspaces (KEEP workspaces when user deleted - set owner to NULL)
ALTER TABLE workspaces
DROP CONSTRAINT IF EXISTS workspaces_owner_id_fkey,
ADD CONSTRAINT workspaces_owner_id_fkey 
  FOREIGN KEY (owner_id) 
  REFERENCES users(id) 
  ON DELETE SET NULL;

-- 14. Users -> SupportTickets (delete tickets when user deleted)
ALTER TABLE support_tickets
DROP CONSTRAINT IF EXISTS support_tickets_user_id_fkey,
ADD CONSTRAINT support_tickets_user_id_fkey 
  FOREIGN KEY ("userId") 
  REFERENCES users(id) 
  ON DELETE CASCADE;

-- 15. SupportTickets -> SupportTicketMessages (delete messages when ticket deleted)
ALTER TABLE support_ticket_messages
DROP CONSTRAINT IF EXISTS support_ticket_messages_ticket_id_fkey,
ADD CONSTRAINT support_ticket_messages_ticket_id_fkey 
  FOREIGN KEY ("ticketId") 
  REFERENCES support_tickets(id) 
  ON DELETE CASCADE;

-- ==========================================
-- CLEAN UP EXISTING ORPHAN RECORDS
-- ==========================================

-- Delete orphan deliverables (task doesn't exist)
DELETE FROM deliverables 
WHERE task_id NOT IN (SELECT id FROM tasks);

-- Delete orphan agent_actions (task doesn't exist)
DELETE FROM agent_actions 
WHERE task_id IS NOT NULL 
AND task_id NOT IN (SELECT id FROM tasks);

-- Delete orphan research_sources (task doesn't exist)
DELETE FROM research_sources 
WHERE task_id NOT IN (SELECT id FROM tasks);

-- Delete orphan subtasks (parent task doesn't exist)
DELETE FROM tasks 
WHERE parent_task_id IS NOT NULL 
AND parent_task_id NOT IN (SELECT id FROM tasks);

-- Delete orphan tasks (project doesn't exist)
DELETE FROM tasks 
WHERE project_id NOT IN (SELECT id FROM projects);

-- Delete orphan projects (workspace doesn't exist)
DELETE FROM projects 
WHERE workspace_id NOT IN (SELECT id FROM workspaces);

-- Delete orphan agents (workspace doesn't exist)
DELETE FROM agents 
WHERE workspace_id NOT IN (SELECT id FROM workspaces);

-- Delete orphan agent_messages (workspace doesn't exist)
DELETE FROM agent_messages 
WHERE workspace_id NOT IN (SELECT id FROM workspaces);

-- Delete orphan agent_connections (workspace doesn't exist)
DELETE FROM agent_connections 
WHERE workspace_id NOT IN (SELECT id FROM workspaces);

-- Delete orphan integrations (workspace doesn't exist)
DELETE FROM integrations 
WHERE workspace_id NOT IN (SELECT id FROM workspaces);

-- Delete orphan user_quotas (workspace doesn't exist)
DELETE FROM user_quotas 
WHERE workspace_id NOT IN (SELECT id FROM workspaces);

-- Delete orphan subscriptions (workspace doesn't exist)
DELETE FROM subscriptions 
WHERE workspace_id NOT IN (SELECT id FROM workspaces);

-- Delete orphan support_ticket_messages (ticket doesn't exist)
DELETE FROM support_ticket_messages 
WHERE "ticketId" NOT IN (SELECT id FROM support_tickets);

-- ==========================================
-- VERIFICATION QUERY (Run this to check for orphans)
-- ==========================================
-- SELECT 'orphan_deliverables' as type, COUNT(*) FROM deliverables WHERE task_id NOT IN (SELECT id FROM tasks)
-- UNION ALL
-- SELECT 'orphan_tasks', COUNT(*) FROM tasks WHERE project_id NOT IN (SELECT id FROM projects)
-- UNION ALL
-- SELECT 'orphan_projects', COUNT(*) FROM projects WHERE workspace_id NOT IN (SELECT id FROM workspaces);
