/**
 * 🔧 OpenAI API Wrapper - Production-Grade Error Handling
 * 
 * COMPREHENSIVE SOLUTION FOR:
 * - 400 Schema validation errors (missing required fields)
 * - 429 Rate limiting with exponential backoff
 * - Network errors with automatic retry
 * - Circuit breaker for cascading failure prevention
 * - Tool schema validation BEFORE sending to OpenAI
 * 
 * USE THIS INSTEAD OF DIRECT OpenAI CLIENT CALLS!
 */

import OpenAI from 'openai';
import { ChatCompletionTool } from 'openai/resources/chat/completions';
import { logger } from '../config/logger';
import * as Sentry from '@sentry/node';
import { OpenAIQuotaManager } from './OpenAIQuotaManager';

// ============================================================================
// TYPES
// ============================================================================

export interface OpenAICallOptions {
  /** Timeout in milliseconds (default: 120000 = 2 minutes) */
  timeout?: number;
  /** Maximum retries (default: 5) */
  maxRetries?: number;
  /** Context for logging */
  context?: {
    agentId?: string;
    agentName?: string;
    taskId?: string;
    taskTitle?: string;
    operation?: string;
  };
  /** Skip schema validation (use with caution) */
  skipSchemaValidation?: boolean;
}

export interface SchemaValidationResult {
  valid: boolean;
  errors: SchemaError[];
}

export interface SchemaError {
  toolName: string;
  field: string;
  message: string;
  severity: 'error' | 'warning';
}

// ============================================================================
// CIRCUIT BREAKER STATE
// ============================================================================

interface CircuitState {
  failures: number;
  lastFailure: number;
  state: 'closed' | 'open' | 'half-open';
}

const circuitBreakers = new Map<string, CircuitState>();
const CIRCUIT_THRESHOLD = 5;
const CIRCUIT_TIMEOUT = 60000; // 1 minute

// ============================================================================
// MAIN WRAPPER CLASS
// ============================================================================

export class OpenAIAPIWrapper {
  private static openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  // ==========================================================================
  // SCHEMA VALIDATION - CRITICAL FOR PREVENTING 400 ERRORS
  // ==========================================================================

  /**
   * Validate tool schemas BEFORE sending to OpenAI
   * OpenAI requires ALL properties to be in the `required` array when `additionalProperties: false`
   */
  static validateToolSchemas(tools: ChatCompletionTool[]): SchemaValidationResult {
    const errors: SchemaError[] = [];

    for (const tool of tools) {
      if (tool.type !== 'function') continue;

      const fn = tool.function;
      const params = fn.parameters as Record<string, any>;

      if (!params) continue;

      // Check if additionalProperties is false (strict mode)
      const isStrict = params.additionalProperties === false;
      const properties = params.properties || {};
      const required = params.required || [];
      const propertyNames = Object.keys(properties);

      // CRITICAL: When additionalProperties is false, ALL properties must be in required
      if (isStrict) {
        const missingFromRequired = propertyNames.filter(p => !required.includes(p));
        
        for (const missing of missingFromRequired) {
          errors.push({
            toolName: fn.name,
            field: missing,
            message: `Property '${missing}' must be in 'required' array when additionalProperties is false`,
            severity: 'error',
          });
        }

        const extraInRequired = required.filter((r: string) => !propertyNames.includes(r));
        for (const extra of extraInRequired) {
          errors.push({
            toolName: fn.name,
            field: extra,
            message: `'${extra}' is in 'required' but not in 'properties'`,
            severity: 'error',
          });
        }
      }

      // Check for common schema issues
      for (const [propName, propDef] of Object.entries(properties)) {
        const prop = propDef as Record<string, any>;
        
        // Check for missing type
        if (!prop.type) {
          errors.push({
            toolName: fn.name,
            field: propName,
            message: `Property '${propName}' is missing 'type' field`,
            severity: 'error',
          });
        }

        // Check for array items type
        if (prop.type === 'array' && !prop.items) {
          errors.push({
            toolName: fn.name,
            field: propName,
            message: `Array property '${propName}' is missing 'items' definition`,
            severity: 'warning',
          });
        }
      }
    }

    return {
      valid: errors.filter(e => e.severity === 'error').length === 0,
      errors,
    };
  }

  /**
   * Auto-fix common schema issues
   * Returns fixed tools and list of fixes applied
   */
  static autoFixToolSchemas(tools: ChatCompletionTool[]): {
    tools: ChatCompletionTool[];
    fixes: string[];
  } {
    const fixes: string[] = [];
    const fixedTools = tools.map(tool => {
      if (tool.type !== 'function') return tool;

      const fn = { ...tool.function };
      const params = { ...(fn.parameters as Record<string, any>) };
      
      if (!params || !params.properties) return tool;

      const properties = params.properties || {};
      const required = params.required || [];
      const propertyNames = Object.keys(properties);
      const isStrict = params.additionalProperties === false;

      // Auto-fix: Add missing properties to required array (for strict mode)
      if (isStrict) {
        const missingFromRequired = propertyNames.filter(p => !required.includes(p));
        if (missingFromRequired.length > 0) {
          params.required = [...required, ...missingFromRequired];
          fixes.push(`[${fn.name}] Added to required: ${missingFromRequired.join(', ')}`);
        }
      }

      return {
        ...tool,
        function: {
          ...fn,
          parameters: params,
        },
      };
    });

    return { tools: fixedTools as ChatCompletionTool[], fixes };
  }

  // ==========================================================================
  // CIRCUIT BREAKER
  // ==========================================================================

  private static isCircuitOpen(operation: string): boolean {
    const state = circuitBreakers.get(operation);
    if (!state) return false;

    if (state.state === 'open') {
      if (Date.now() - state.lastFailure >= CIRCUIT_TIMEOUT) {
        state.state = 'half-open';
        return false;
      }
      return true;
    }

    return false;
  }

  private static recordSuccess(operation: string): void {
    const state = circuitBreakers.get(operation);
    if (state) {
      state.failures = 0;
      state.state = 'closed';
    }
  }

  private static recordFailure(operation: string): void {
    let state = circuitBreakers.get(operation);
    if (!state) {
      state = { failures: 0, lastFailure: 0, state: 'closed' };
      circuitBreakers.set(operation, state);
    }

    state.failures++;
    state.lastFailure = Date.now();

    if (state.failures >= CIRCUIT_THRESHOLD) {
      state.state = 'open';
      logger.error('⚡ Circuit breaker OPENED for OpenAI API', {
        operation,
        failures: state.failures,
      });
    }
  }

  // ==========================================================================
  // ERROR CLASSIFICATION
  // ==========================================================================

  private static classifyError(error: any): {
    type: 'rate_limit' | 'schema' | 'network' | 'timeout' | 'auth' | 'server' | 'unknown';
    retryable: boolean;
    userMessage: string;
  } {
    const message = error?.message?.toLowerCase() || '';
    const status = error?.status || error?.statusCode;

    // Rate limit (429)
    if (status === 429 || message.includes('rate limit') || message.includes('too many requests')) {
      return {
        type: 'rate_limit',
        retryable: true,
        userMessage: 'API rate limit reached. Retrying with backoff...',
      };
    }

    // Schema validation (400)
    if (status === 400) {
      const isSchemaError = message.includes('schema') || message.includes('required') || message.includes('properties');
      return {
        type: 'schema',
        retryable: false, // Schema errors won't fix themselves with retry
        userMessage: isSchemaError 
          ? 'Invalid tool schema configuration. This is a bug - please report it.'
          : 'Invalid request to AI service.',
      };
    }

    // Authentication (401)
    if (status === 401) {
      return {
        type: 'auth',
        retryable: false,
        userMessage: 'API authentication failed. Please check configuration.',
      };
    }

    // Server errors (500, 502, 503)
    if (status >= 500) {
      return {
        type: 'server',
        retryable: true,
        userMessage: 'AI service temporarily unavailable. Retrying...',
      };
    }

    // Network errors
    if (
      message.includes('network') ||
      message.includes('econnreset') ||
      message.includes('econnrefused') ||
      message.includes('timeout') ||
      message.includes('socket')
    ) {
      return {
        type: 'network',
        retryable: true,
        userMessage: 'Network connection issue. Retrying...',
      };
    }

    // Timeout
    if (message.includes('timeout') || message.includes('timed out')) {
      return {
        type: 'timeout',
        retryable: true,
        userMessage: 'Request timed out. Retrying with smaller context...',
      };
    }

    return {
      type: 'unknown',
      retryable: false,
      userMessage: 'An unexpected error occurred.',
    };
  }

  // ==========================================================================
  // RETRY LOGIC
  // ==========================================================================

  private static calculateBackoff(attempt: number, isRateLimit: boolean): number {
    const baseDelay = isRateLimit ? 2000 : 1000;
    const maxDelay = isRateLimit ? 60000 : 30000;
    const delay = Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
    const jitter = Math.random() * 1000;
    return Math.floor(delay + jitter);
  }

  private static async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // ==========================================================================
  // MAIN API METHODS
  // ==========================================================================

  /**
   * Safe chat completion with automatic retry and schema validation
   * Note: This only supports non-streaming completions
   */
  static async createChatCompletion(
    params: OpenAI.Chat.ChatCompletionCreateParamsNonStreaming,
    options: OpenAICallOptions = {}
  ): Promise<OpenAI.Chat.ChatCompletion> {
    const {
      timeout = 120000,
      maxRetries = 5,
      context = {},
      skipSchemaValidation = false,
    } = options;

    const operation = context.operation || 'chat_completion';

    // 🔒 QUOTA CHECK: Prevent calls when quota is exhausted
    const quotaCheck = await OpenAIQuotaManager.checkQuota();
    if (!quotaCheck.canProceed) {
      logger.warn('🚫 API call blocked - quota exhausted', {
        operation,
        taskId: context.taskId,
        retryAfter: quotaCheck.status.retryAfter,
      });
      throw new Error(
        'AI service temporarily unavailable due to quota limits. ' +
        'Task will automatically retry when service is restored.'
      );
    }

    // Check circuit breaker
    if (this.isCircuitOpen(operation)) {
      throw new Error(`Circuit breaker open for ${operation}. Please wait before retrying.`);
    }

    // Validate tool schemas if present
    if (params.tools && !skipSchemaValidation) {
      const validation = this.validateToolSchemas(params.tools);
      
      if (!validation.valid) {
        // Try auto-fix
        const { tools: fixedTools, fixes } = this.autoFixToolSchemas(params.tools);
        
        if (fixes.length > 0) {
          logger.warn('🔧 Auto-fixed tool schema issues', {
            fixes,
            operation,
            taskId: context.taskId,
          });
          params = { ...params, tools: fixedTools };

          // Re-validate
          const revalidation = this.validateToolSchemas(fixedTools);
          if (!revalidation.valid) {
            const errorMsg = revalidation.errors.map(e => `${e.toolName}.${e.field}: ${e.message}`).join('; ');
            logger.error('❌ Tool schema validation failed after auto-fix', {
              errors: revalidation.errors,
              operation,
              taskId: context.taskId,
            });
            
            // Report to Sentry for tracking
            Sentry.captureMessage('Tool schema validation failed', {
              level: 'error',
              extra: { errors: revalidation.errors, operation },
            });
            
            throw new Error(`Invalid tool schema: ${errorMsg}`);
          }
        }
      }
    }

    let lastError: any;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const response = await Promise.race([
          this.openai.chat.completions.create(params as OpenAI.Chat.ChatCompletionCreateParamsNonStreaming),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Request timeout')), timeout)
          ),
        ]);

        this.recordSuccess(operation);
        OpenAIQuotaManager.recordSuccess(); // Track successful call for quota monitoring

        logger.info('✅ OpenAI API call succeeded', {
          operation,
          attempt: attempt + 1,
          model: params.model,
          taskId: context.taskId,
        });

        return response;
      } catch (error: any) {
        lastError = error;
        const classification = this.classifyError(error);

        logger.warn(`⚠️ OpenAI API error (attempt ${attempt + 1}/${maxRetries})`, {
          operation,
          errorType: classification.type,
          retryable: classification.retryable,
          message: error.message,
          status: error.status || error.statusCode,
          taskId: context.taskId,
          agentId: context.agentId,
        });

        // 🔒 QUOTA TRACKING: Record quota errors for global tracking
        if (OpenAIQuotaManager.isQuotaError(error)) {
          OpenAIQuotaManager.recordQuotaError(error);
          this.recordFailure(operation);
          
          throw new Error(
            'AI service temporarily unavailable due to quota limits. ' +
            'Your task will automatically retry when the service is restored.'
          );
        }

        // Non-retryable errors - fail immediately
        if (!classification.retryable) {
          this.recordFailure(operation);
          
          // Report schema errors to Sentry for immediate attention
          if (classification.type === 'schema') {
            Sentry.captureException(error, {
              level: 'error',
              tags: { errorType: 'schema_validation' },
              extra: {
                operation,
                taskId: context.taskId,
                model: params.model,
                toolNames: params.tools?.map(t => t.function.name),
              },
            });
          }
          
          throw error;
        }

        // Last attempt - fail
        if (attempt === maxRetries - 1) {
          this.recordFailure(operation);
          throw new Error(
            `OpenAI API failed after ${maxRetries} attempts: ${classification.userMessage}`
          );
        }

        // Calculate backoff and wait
        const delay = this.calculateBackoff(attempt, classification.type === 'rate_limit');
        
        logger.info(`⏳ Waiting ${Math.round(delay / 1000)}s before retry...`, {
          operation,
          nextAttempt: attempt + 2,
          errorType: classification.type,
        });

        await this.sleep(delay);
      }
    }

    throw lastError;
  }

  /**
   * Safe streaming completion
   */
  static async createStreamingCompletion(
    params: OpenAI.Chat.ChatCompletionCreateParams,
    options: OpenAICallOptions = {}
  ): Promise<AsyncIterable<OpenAI.Chat.ChatCompletionChunk>> {
    const {
      timeout = 180000, // Longer timeout for streaming
      maxRetries = 3,
      context = {},
      skipSchemaValidation = false,
    } = options;

    // Validate schemas (same as non-streaming)
    if (params.tools && !skipSchemaValidation) {
      const validation = this.validateToolSchemas(params.tools);
      if (!validation.valid) {
        const { tools: fixedTools, fixes } = this.autoFixToolSchemas(params.tools);
        if (fixes.length > 0) {
          logger.warn('🔧 Auto-fixed tool schemas for streaming', { fixes });
          params = { ...params, tools: fixedTools };
        }
      }
    }

    let lastError: any;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const stream = await this.openai.chat.completions.create({
          ...params,
          stream: true,
        }, {
          timeout,
        });

        this.recordSuccess(context.operation || 'streaming_completion');
        return stream;
      } catch (error: any) {
        lastError = error;
        const classification = this.classifyError(error);

        if (!classification.retryable || attempt === maxRetries - 1) {
          throw error;
        }

        const delay = this.calculateBackoff(attempt, classification.type === 'rate_limit');
        await this.sleep(delay);
      }
    }

    throw lastError;
  }

  // ==========================================================================
  // UTILITY METHODS
  // ==========================================================================

  /**
   * Get current circuit breaker states
   */
  static getCircuitBreakerStatus(): Map<string, CircuitState> {
    return new Map(circuitBreakers);
  }

  /**
   * Reset a specific circuit breaker
   */
  static resetCircuitBreaker(operation: string): void {
    circuitBreakers.delete(operation);
    logger.info('⚡ Circuit breaker reset', { operation });
  }

  /**
   * Reset all circuit breakers
   */
  static resetAllCircuitBreakers(): void {
    circuitBreakers.clear();
    logger.info('⚡ All circuit breakers reset');
  }
}

export default OpenAIAPIWrapper;

