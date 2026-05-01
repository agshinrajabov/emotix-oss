/**
 * Utility Functions - Central Export
 * 
 * High-quality, type-safe utilities for common operations
 * Eliminates code duplication and improves type safety
 */

// Error handling utilities
export {
  ErrorFormatter,
  ValidationError,
  NetworkError,
  TimeoutError,
  type ErrorDetails,
} from './errorHandling';

// Data normalization utilities
export {
  DataNormalizer,
  ObjectUtils,
} from './normalization';

// Type guard utilities
export {
  isObject,
  isString,
  isNumber,
  isBoolean,
  isArray,
  isStringArray,
  isNumberArray,
  hasProperty,
  hasProperties,
  isJSONString,
  isFunction,
  isPromise,
  isError,
  isNullish,
  isDefined,
  isToolArgs,
  isToolResult,
  isTaskLike,
  isAgentLike,
  isOpenAIUsage,
  isOpenAIResponse,
  assertType,
  narrow,
  narrowArray,
  type ToolArgs,
  type ToolResult,
  type TaskLike,
  type AgentLike,
  type OpenAIUsage,
  type OpenAIResponse,
} from './typeGuards';

