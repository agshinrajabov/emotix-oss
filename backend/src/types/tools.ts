/**
 * Tool-related Type Definitions
 * Provides strict typing for tool execution and management
 */

import type { Task } from '../models/Task';
import type { Agent } from '../models/Agent';

/**
 * Tool argument types
 */
export interface ToolArgs {
  [key: string]: unknown;
}

/**
 * Tool execution context
 */
export interface ToolExecutionContext {
  task?: Task;
  agent?: Agent;
  workspaceId?: string;
  userId?: string;
}

/**
 * Tool execution result (generic)
 */
export interface ToolExecutionResult<T = unknown> {
  success: boolean;
  output: T | null;
  error?: string;
  executionTime: number;
  metadata?: Record<string, unknown>;
}

/**
 * Tool execution options
 */
export interface ToolExecutionOptions {
  toolName: string;
  toolArgs: ToolArgs | string;
  toolDefinition: ToolDefinition;
  context?: ToolExecutionContext;
  timeout?: number;
}

/**
 * Tool definition structure
 */
export interface ToolDefinition {
  name?: string;
  description?: string;
  definition?: {
    name: string;
    description: string;
    parameters?: Record<string, unknown>;
  };
  invoke?: (args: ToolArgs) => Promise<unknown>;
  execute?: (args: ToolArgs) => Promise<unknown>;
  [key: string]: unknown;
}

/**
 * Direct API tool result
 */
export interface DirectAPIToolCall {
  toolName: string;
  toolArgs: ToolArgs;
}

/**
 * Tool registry item
 */
export interface ToolRegistryItem {
  name: string;
  description: string;
  schema: Record<string, unknown>;
  execute: (args: ToolArgs) => Promise<string>;
  category?: 'research' | 'design' | 'analysis' | 'communication';
  keywords?: string[];
}

/**
 * Tool selection result
 */
export interface ToolSelectionResult {
  toolName: string;
  confidence: number;
  reasoning: string;
  matchedKeywords: string[];
}

/**
 * Tool output types for different deliverable types
 */
export type WireframeOutput = string; // SVG string
export type FlowchartOutput = string; // SVG string
export type UserFlowOutput = string; // SVG string
export type IAOutput = string; // SVG string
export type MindMapOutput = string; // SVG string
export type JourneyMapOutput = string; // SVG string
export type ChartOutput = string; // SVG string
export type InterviewOutput = string; // Markdown or structured JSON
export type SurveyOutput = string; // JSON string
export type MeetingNotesOutput = string; // Markdown string

/**
 * Typed tool execution results
 */
export interface TypedToolExecutionResult<T> extends ToolExecutionResult<T> {
  deliverableType?: string;
}

/**
 * Tool execution error types
 */
export class ToolExecutionError extends Error {
  constructor(
    message: string,
    public readonly toolName: string,
    public readonly originalError?: unknown
  ) {
    super(message);
    this.name = 'ToolExecutionError';
  }
}

export class ToolNotFoundError extends Error {
  constructor(
    public readonly toolName: string,
    public readonly availableTools: string[]
  ) {
    super(`Tool '${toolName}' not found. Available: ${availableTools.join(', ')}`);
    this.name = 'ToolNotFoundError';
  }
}

export class ToolTimeoutError extends Error {
  constructor(
    public readonly toolName: string,
    public readonly timeoutMs: number
  ) {
    super(`Tool '${toolName}' timed out after ${timeoutMs}ms`);
    this.name = 'ToolTimeoutError';
  }
}

/**
 * Tool normalization types
 */
export interface NormalizedQuestion {
  id: string;
  question: string;
  type: 'multiple_choice' | 'scale' | 'text' | 'yes_no';
  options?: string[];
  scaleRange?: { min: number; max: number };
}

export interface NormalizedSection {
  name: string;
  subsections?: NormalizedSection[];
}

/**
 * Type guards for tool-related types
 */
export function isToolExecutionResult(value: unknown): value is ToolExecutionResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    'success' in value &&
    typeof (value as ToolExecutionResult).success === 'boolean' &&
    'output' in value
  );
}

export function isToolDefinition(value: unknown): value is ToolDefinition {
  return (
    typeof value === 'object' &&
    value !== null &&
    (('invoke' in value && typeof (value as ToolDefinition).invoke === 'function') ||
      ('execute' in value && typeof (value as ToolDefinition).execute === 'function'))
  );
}

