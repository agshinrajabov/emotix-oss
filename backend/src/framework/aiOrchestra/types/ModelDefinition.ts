/**
 * AI Model Orchestra Types
 * 
 * Multi-model strategy for optimal cost + quality.
 * Intelligent routing: DeepSeek → Gemini 3 Pro → GPT-4o
 */

export type ModelTier = 'cost-effective' | 'reasoning' | 'general' | 'mini';
export type ModelProvider = 'deepseek' | 'google' | 'openai';

export interface ModelPricing {
  input: number;  // Cost per 1M tokens
  output: number; // Cost per 1M tokens
  thinking?: number; // For reasoning models (Gemini 3 Pro)
  cached?: number;  // For cached tokens (Gemini context caching)
}

export interface ModelCapabilities {
  // Task types
  classification: boolean;
  toolSelection: boolean;
  simpleAnalysis: boolean;
  complexReasoning: boolean;
  multiStepPlanning: boolean;
  strategicThinking: boolean;
  multimodal: boolean;
  vision: boolean;
  audio: boolean;
  
  // Tool compatibility
  supportsWebSearch: boolean; // Only GPT-4o and GPT-4o-mini
  supportsHostedTools: boolean;
  
  // Context
  maxContextTokens: number;
  supportsCaching: boolean;
  supportsBatch: boolean;
  
  // Performance
  averageLatency: 'very_low' | 'low' | 'medium' | 'high';
  reliability: 'excellent' | 'good' | 'fair';
}

export interface ModelDefinition {
  id: string;
  provider: ModelProvider;
  name: string;
  displayName: string;
  tier: ModelTier;
  
  pricing: ModelPricing;
  capabilities: ModelCapabilities;
  
  // Recommended use cases
  bestFor: string[];
  notRecommendedFor: string[];
  
  // API configuration
  endpoint?: string;
  apiKeyEnv: string;
  
  // Limits
  maxTokensPerRequest: number;
  maxRequestsPerMinute: number;
  
  // Quality metrics (learned over time)
  averageQualityScore?: number;
  totalExecutions?: number;
}

export interface ModelSelectionContext {
  // Task information
  taskTitle: string;
  taskDescription: string;
  taskType?: string;
  estimatedComplexity: 'simple' | 'medium' | 'complex';
  requiresReasoning: boolean;
  estimatedTokens: number;
  
  // Agent information
  agentRole: string;
  agentSeniority: 'junior' | 'mid' | 'senior' | 'head';
  
  // Tool requirements
  requiredTools?: string[];
  requiresWebSearch?: boolean;
  
  // Preferences
  priority: 'speed' | 'quality' | 'cost';
  allowBatch: boolean;
  
  // Budget constraints
  workspaceId: string;
  budgetRemaining?: number;
  maxCostPerTask?: number;
}

export interface ModelSelectionResult {
  selectedModel: ModelDefinition;
  reason: string;
  estimatedCost: number;
  alternativeModels: Array<{
    model: ModelDefinition;
    score: number;
    reason: string;
  }>;
}

export interface ModelExecutionOptions {
  model: string;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  stream?: boolean;
  
  // JSON mode (force JSON output)
  jsonMode?: boolean;

  // Structured output schema (Gemini only) — forces exact field presence
  responseSchema?: Record<string, any>;

  // Gemini-specific
  thinkingBudget?: number; // For Gemini 3 Pro reasoning
  useCache?: boolean;
  
  // Batch processing
  batchMode?: boolean;
  batchDeadline?: Date;
}

export interface ModelExecutionResult {
  content: string;
  model: string;
  provider: ModelProvider;
  
  // Token usage
  inputTokens: number;
  outputTokens: number;
  thinkingTokens?: number; // Gemini 3 Pro
  cachedTokens?: number; // Gemini caching
  totalTokens: number;
  
  // Cost
  cost: number;
  costBreakdown: {
    input: number;
    output: number;
    thinking?: number;
    cached?: number;
  };
  
  // Performance
  latency: number;
  
  // Metadata
  finishReason: 'stop' | 'length' | 'content_filter' | 'function_call';
  metadata?: Record<string, any>;
}

