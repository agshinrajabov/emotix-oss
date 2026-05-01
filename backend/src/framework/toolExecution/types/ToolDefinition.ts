/**
 * Professional Tool Definition Types
 * 
 * Dynamic, scalable tool system with no hardcoding.
 * Supports automatic discovery, capability matching, and version management.
 */

import { Agent } from '../../../models/Agent';
import { Task } from '../../../models/Task';
import { Workspace } from '../../../models/Workspace';

/**
 * Execution context - guaranteed to be available for all tool executions
 */
export interface ToolExecutionContext {
  task: Task;
  agent: Agent;
  workspace: Workspace;
  parentTaskId?: string;
  isSubtask: boolean;
  userId: string;
  
  // Execution metadata
  executionId: string;
  startTime: Date;
  timeoutMs: number;
  retryCount: number;
  
  // Cost tracking
  estimatedCost?: number;
  budgetRemaining?: number;
}

/**
 * Tool capability - what the tool can do
 */
export interface ToolCapability {
  name: string;
  description: string;
  complexity: 'simple' | 'medium' | 'complex';
  requiresReasoning: boolean;
  estimatedDuration: number; // seconds
  estimatedTokens: number;
  supportsAsync: boolean;
}

/**
 * Tool requirements - what the tool needs to execute
 */
export interface ToolRequirements {
  minAgentSeniority?: 'junior' | 'mid' | 'senior' | 'head';
  requiredRoles: string[]; // ['ux_researcher', 'ux_designer', etc.]
  requiredIntegrations?: string[]; // ['google_analytics', 'figma', etc.]
  minWorkspaceTier?: 'free' | 'pro' | 'enterprise';
  maxConcurrentExecutions?: number;
}

/**
 * Tool metadata - for discovery and management
 */
export interface ToolMetadata {
  id: string;
  name: string;
  displayName: string;
  description: string;
  category: 'research' | 'design' | 'collaboration' | 'analysis' | 'planning';
  version: string;
  author: string;
  deprecated: boolean;
  replacedBy?: string;
  
  // Documentation
  examples?: string[];
  bestPractices?: string[];
  commonPitfalls?: string[];
  
  // Analytics
  successRate?: number;
  averageExecutionTime?: number;
  averageCost?: number;
  totalExecutions?: number;
  lastUsed?: Date;
}

/**
 * Tool parameter definition (JSON Schema)
 */
export interface ToolParameter {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  description: string;
  required?: boolean;
  default?: any;
  enum?: any[];
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  items?: ToolParameter;
  properties?: Record<string, ToolParameter>;
}

/**
 * Tool execution result
 */
export interface ToolExecutionResult {
  success: boolean;
  output: any;
  error?: string;
  errorType?: 'timeout' | 'validation' | 'execution' | 'network' | 'permission';
  
  // Execution metrics
  executionTime: number;
  tokenUsage?: {
    input: number;
    output: number;
    total: number;
  };
  cost?: number;
  modelUsed?: string;
  
  // Deliverables created
  deliverableIds?: string[];
  
  // Metadata
  metadata?: Record<string, any>;
  warnings?: string[];
  suggestions?: string[];
}

/**
 * Complete tool definition
 */
export interface ToolDefinition {
  // Identity
  metadata: ToolMetadata;
  
  // Capabilities
  capabilities: ToolCapability;
  requirements: ToolRequirements;
  
  // Parameters
  parameters: Record<string, ToolParameter>;
  
  // Execution
  execute: (args: any, context: ToolExecutionContext) => Promise<ToolExecutionResult>;
  
  // Optional hooks
  validate?: (args: any, context: ToolExecutionContext) => Promise<{ valid: boolean; error?: string }>;
  onSuccess?: (result: ToolExecutionResult, context: ToolExecutionContext) => Promise<void>;
  onError?: (error: Error, context: ToolExecutionContext) => Promise<void>;
  
  // Retry strategy
  retryStrategy?: {
    maxRetries: number;
    backoffMs: number;
    shouldRetry: (error: Error, attemptNumber: number) => boolean;
  };
}

/**
 * Tool registry entry - for internal tracking
 */
export interface ToolRegistryEntry {
  definition: ToolDefinition;
  registered: Date;
  lastUpdated: Date;
  enabled: boolean;
  
  // Runtime stats
  stats: {
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    averageExecutionTime: number;
    totalCost: number;
  };
}

