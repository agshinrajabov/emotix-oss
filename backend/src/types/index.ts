/**
 * Type Definitions - Central Export
 * 
 * Strict TypeScript types for the entire application
 * Eliminates 'any' usage and improves type safety
 */

// Tool types
export type {
  ToolArgs,
  ToolExecutionContext,
  ToolExecutionResult,
  ToolExecutionOptions,
  ToolDefinition,
  DirectAPIToolCall,
  ToolRegistryItem,
  ToolSelectionResult,
  WireframeOutput,
  FlowchartOutput,
  UserFlowOutput,
  IAOutput,
  MindMapOutput,
  JourneyMapOutput,
  ChartOutput,
  InterviewOutput,
  SurveyOutput,
  MeetingNotesOutput,
  TypedToolExecutionResult,
  NormalizedQuestion,
  NormalizedSection,
} from './tools';

export {
  ToolExecutionError,
  ToolNotFoundError,
  ToolTimeoutError,
  isToolExecutionResult,
  isToolDefinition,
} from './tools';

// Service types
export type {
  AgentExecutionResult,
  TaskExecutionContext,
  DeliverableCreationParams,
  DeliverableType,
  CostTrackingParams,
  OpenAIAPIResponse,
  ModelSelectionResult,
  QualityAssessment,
  ComplexityAnalysis,
  SubtaskCreationParams,
  MemoryCreationParams,
  MemorySearchParams,
  MemorySearchResult,
  EmailParams,
  WebhookEventType,
  WebSocketMessage,
  BackgroundJobParams,
  PaginationParams,
  PaginatedResponse,
} from './services';

export {
  isAgentExecutionResult,
  isOpenAIAPIResponse,
} from './services';

