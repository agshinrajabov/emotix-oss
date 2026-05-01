/**
 * Service-related Type Definitions
 * Provides strict typing for service layer operations
 */

import type { Task } from '../models/Task';
import type { Agent } from '../models/Agent';
import type { Workspace } from '../models/Workspace';

/**
 * Agent execution result
 */
export interface AgentExecutionResult {
  success: boolean;
  output: string;
  toolsUsed: string[];
  tokensUsed: number;
  modelUsed: string;
  executionTimeMs: number;
  error?: string;
}

/**
 * Task execution context
 */
export interface TaskExecutionContext {
  task: Task;
  agent: Agent;
  workspace: Workspace;
  continuationContext?: string;
}

/**
 * Deliverable creation params
 */
export interface DeliverableCreationParams {
  type: DeliverableType;
  title: string;
  content: string;
  taskId: string;
  agentId: string;
  workspaceId: string;
  metadata?: Record<string, unknown>;
}

/**
 * Deliverable type enum
 */
export type DeliverableType =
  | 'wireframe'
  | 'user_flow'
  | 'information_architecture'
  | 'journey_map'
  | 'mind_map'
  | 'flowchart'
  | 'erd'                    // 🗄️ Entity-Relationship Diagrams
  | 'chart'
  | 'interview_report'
  | 'survey_results'
  | 'meeting_notes'
  | 'competitor_analysis'
  | 'comprehensive_report';

/**
 * Cost tracking params
 */
export interface CostTrackingParams {
  userId?: string;
  workspaceId?: string;
  agentId?: string;
  taskId?: string;
  apiType: 'chat' | 'embedding' | 'agent_chat' | 'tool_call';
  model: string;
  endpoint: string;
  inputTokens: number;
  outputTokens: number;
  executionTimeMs: number;
}

/**
 * OpenAI API response
 */
export interface OpenAIAPIResponse {
  content: string;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
  model: string;
  finishReason?: string;
}

/**
 * Model selection result
 */
export interface ModelSelectionResult {
  model: 'gpt-3.5-turbo' | 'gpt-4o-mini' | 'gpt-4o' | 'gpt-4-turbo';
  temperature: number;
  maxTokens: number;
  reasoning: string;
}

/**
 * Quality assessment result
 */
export interface QualityAssessment {
  score: number; // 0-100
  level: 'excellent' | 'good' | 'acceptable' | 'poor';
  metrics: {
    completeness: number;
    relevance: number;
    actionability: number;
    professionalism: number;
  };
  needsUpgrade: boolean;
  reasoning: string;
}

/**
 * Task complexity analysis
 */
export interface ComplexityAnalysis {
  score: number; // 0-10
  level: 'simple' | 'moderate' | 'complex' | 'expert';
  factors: {
    priority: number;
    descriptionLength: number;
    taskType: number;
    agentSeniority: number;
    requiresDecision: number;
  };
  reasoning: string;
}

/**
 * Subtask creation params
 */
export interface SubtaskCreationParams {
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  estimatedDuration?: string;
  assignedToId?: string;
}

/**
 * Memory creation params
 */
export interface MemoryCreationParams {
  title: string;
  content: string;
  agent: Agent;
  workspace: Workspace;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

/**
 * Memory search params
 */
export interface MemorySearchParams {
  query: string;
  agentId: string;
  workspaceId: string;
  limit?: number;
  minScore?: number;
}

/**
 * Memory search result
 */
export interface MemorySearchResult {
  id: string;
  title: string;
  content: string;
  similarity: number;
  createdAt: Date;
}

/**
 * Email sending params
 */
export interface EmailParams {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from?: string;
}

/**
 * Webhook event types
 */
export type WebhookEventType =
  | 'agent_message'
  | 'agent_status_change'
  | 'task_completed'
  | 'task_failed'
  | 'approval_requested'
  | 'approval_response'
  | 'deliverable_created';

/**
 * WebSocket message
 */
export interface WebSocketMessage<T = unknown> {
  event: WebhookEventType;
  workspaceId: string;
  data: T;
  timestamp: string;
}

/**
 * Background job params
 */
export interface BackgroundJobParams {
  type: 'background_agent' | 'task_processing' | 'report_generation';
  agentId?: string;
  taskId?: string;
  workspaceId: string;
  priority?: number;
  retryAttempts?: number;
}

/**
 * Pagination params
 */
export interface PaginationParams {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

/**
 * Paginated response
 */
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Discriminated union for task result shapes stored in Task.result JSONB */
export type TaskResult =
  | { status: 'success'; output: string; toolOutputs?: any[]; metadata?: Record<string, any> }
  | { status: 'error'; error: string; errorType?: 'network' | 'rate_limit' | 'max_turns' | 'unknown' }
  | { status: 'partial'; output: string; completedSubtasks: number; totalSubtasks: number; failedSubtasks?: string[] }
  | string   // Legacy: raw string results
  | null;

export function isStructuredTaskResult(value: unknown): value is Exclude<TaskResult, string | null> {
  return typeof value === 'object' && value !== null && 'status' in value;
}

/**
 * Type guards
 */
export function isAgentExecutionResult(value: unknown): value is AgentExecutionResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    'success' in value &&
    typeof (value as AgentExecutionResult).success === 'boolean' &&
    'output' in value &&
    typeof (value as AgentExecutionResult).output === 'string'
  );
}

export function isOpenAIAPIResponse(value: unknown): value is OpenAIAPIResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'content' in value &&
    typeof (value as OpenAIAPIResponse).content === 'string' &&
    'usage' in value &&
    typeof (value as OpenAIAPIResponse).usage === 'object'
  );
}

