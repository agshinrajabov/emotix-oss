/**
 * Type Guard Utilities
 * Provides runtime type checking for type-safe operations
 */

/**
 * Check if value is a non-null object
 */
export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Check if value is a string
 */
export function isString(value: unknown): value is string {
  return typeof value === 'string';
}

/**
 * Check if value is a number
 */
export function isNumber(value: unknown): value is number {
  return typeof value === 'number' && !isNaN(value);
}

/**
 * Check if value is a boolean
 */
export function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

/**
 * Check if value is an array
 */
export function isArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

/**
 * Check if value is a string array
 */
export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/**
 * Check if value is a number array
 */
export function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'number');
}

/**
 * Check if object has specific property
 */
export function hasProperty<K extends string>(
  obj: unknown,
  prop: K
): obj is Record<K, unknown> {
  return isObject(obj) && prop in obj;
}

/**
 * Check if object has all specified properties
 */
export function hasProperties<K extends string>(
  obj: unknown,
  props: K[]
): obj is Record<K, unknown> {
  return isObject(obj) && props.every((prop) => prop in obj);
}

/**
 * Check if value is a valid JSON string
 */
export function isJSONString(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }

  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Check if value is a function
 */
export function isFunction(value: unknown): value is (...args: unknown[]) => unknown {
  return typeof value === 'function';
}

/**
 * Check if value is a Promise
 */
export function isPromise<T = unknown>(value: unknown): value is Promise<T> {
  return (
    value instanceof Promise ||
    (isObject(value) && isFunction((value as { then?: unknown }).then))
  );
}

/**
 * Check if value is Error instance
 */
export function isError(value: unknown): value is Error {
  return value instanceof Error;
}

/**
 * Check if value is null or undefined
 */
export function isNullish(value: unknown): value is null | undefined {
  return value === null || value === undefined;
}

/**
 * Check if value is defined (not null or undefined)
 */
export function isDefined<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

/**
 * Tool-specific type guards
 */

export interface ToolArgs {
  [key: string]: unknown;
}

export function isToolArgs(value: unknown): value is ToolArgs {
  return isObject(value);
}

export interface ToolResult {
  success: boolean;
  output: unknown;
  error?: string;
}

export function isToolResult(value: unknown): value is ToolResult {
  return (
    isObject(value) &&
    hasProperty(value, 'success') &&
    isBoolean(value.success) &&
    hasProperty(value, 'output')
  );
}

/**
 * Task-specific type guards
 */

export interface TaskLike {
  id: string;
  title: string;
  description?: string;
  priority?: string;
  status?: string;
}

export function isTaskLike(value: unknown): value is TaskLike {
  return (
    isObject(value) &&
    hasProperty(value, 'id') &&
    isString(value.id) &&
    hasProperty(value, 'title') &&
    isString(value.title)
  );
}

/**
 * Agent-specific type guards
 */

export interface AgentLike {
  id: string;
  name: string;
  role: string;
  seniorityLevel?: string;
}

export function isAgentLike(value: unknown): value is AgentLike {
  return (
    isObject(value) &&
    hasProperty(value, 'id') &&
    isString(value.id) &&
    hasProperty(value, 'name') &&
    isString(value.name) &&
    hasProperty(value, 'role') &&
    isString(value.role)
  );
}

/**
 * OpenAI response type guards
 */

export interface OpenAIUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens: number;
}

export function isOpenAIUsage(value: unknown): value is OpenAIUsage {
  return (
    isObject(value) &&
    hasProperty(value, 'total_tokens') &&
    isNumber(value.total_tokens)
  );
}

export interface OpenAIResponse {
  content: string;
  usage: OpenAIUsage;
}

export function isOpenAIResponse(value: unknown): value is OpenAIResponse {
  return (
    isObject(value) &&
    hasProperty(value, 'content') &&
    isString(value.content) &&
    hasProperty(value, 'usage') &&
    isOpenAIUsage(value.usage)
  );
}

/**
 * Validation utilities
 */

/**
 * Assert that value matches type guard, throw if not
 */
export function assertType<T>(
  value: unknown,
  guard: (value: unknown) => value is T,
  errorMessage?: string
): asserts value is T {
  if (!guard(value)) {
    throw new TypeError(errorMessage || 'Type assertion failed');
  }
}

/**
 * Narrow unknown to specific type safely
 */
export function narrow<T>(
  value: unknown,
  guard: (value: unknown) => value is T
): T | null {
  return guard(value) ? value : null;
}

/**
 * Array type narrowing
 */
export function narrowArray<T>(
  arr: unknown[],
  guard: (value: unknown) => value is T
): T[] {
  return arr.filter(guard);
}

