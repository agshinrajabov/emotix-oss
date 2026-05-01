/**
 * 🛡️ PRODUCTION: Centralized Tool Execution Service
 * 
 * Provides robust, type-safe tool execution with:
 * - Comprehensive error handling
 * - Execution timeouts
 * - Input validation
 * - Output sanitization
 * - Performance monitoring
 * - Graceful fallbacks
 * 
 * WHY THIS EXISTS:
 * - DirectOpenAIService needs to execute tools locally
 * - AgentOrchestrator needs to execute tools via SDK
 * - All tools must have consistent error handling
 * - Production systems need reliability guarantees
 */

import { logger } from '../config/logger';
import { ResearchToolRegistry } from './ResearchToolRegistry';
import { IntelligentRetryService } from './IntelligentRetryService';

export interface ToolExecutionResult {
  success: boolean;
  data?: any;
  error?: string;
  executionTime: number;
  toolName: string;
  metadata?: {
    inputValidation?: string;
    outputType?: string;
    fallbackUsed?: boolean;
    retriedErrors?: Array<{
      attempt: number;
      error: string;
      category: string;
      delayMs: number;
    }>;
    attempts?: number;
  };
}

export interface ToolExecutionOptions {
  timeout?: number; // milliseconds
  validateInput?: boolean;
  sanitizeOutput?: boolean;
  allowFallback?: boolean;
  enableRetry?: boolean; // ✅ Enable intelligent retry
  userId?: string; // For plan-based retry limits
  workspaceId?: string;
  checkCancellation?: () => Promise<boolean>; // 🛑 Check if task was cancelled
  
  // 🎯 NEW: Workflow Context Injection
  taskContext?: {
    taskId?: string;
    taskTitle?: string;
    taskDescription?: string;
    projectId?: string;
    projectName?: string;
    workspaceId?: string;
    workspaceName?: string;
    agentRole?: string;
    projectKnowledge?: any; // 🎯 NEW: Rich project knowledge
    project?: any; // 🎯 NEW: Full project entity with designRequirements
  };
}

export class ToolExecutionService {
  private static readonly DEFAULT_TIMEOUT = 300000; // 🔥 PRODUCTION: 5 minutes default for complex multi-step tools
  private static readonly MAX_OUTPUT_SIZE = 1024 * 1024; // 1MB

  /**
   * 🎯 Execute a tool with comprehensive error handling
   * 
   * @param toolName - Name of the tool to execute
   * @param args - Tool arguments
   * @param options - Execution options
   * @returns Tool execution result
   */
  static async executeTool(
    toolName: string,
    args: any,
    options: ToolExecutionOptions = {}
  ): Promise<ToolExecutionResult> {
    const startTime = Date.now();
    const timeout = options.timeout || this.DEFAULT_TIMEOUT;

    // 🛑 CRITICAL: Check cancellation BEFORE executing tool
    if (options.checkCancellation && await options.checkCancellation()) {
      logger.warn('🛑 Tool execution aborted - task cancelled', { toolName });
      return {
        success: false,
        error: 'Task was cancelled before tool execution',
        executionTime: Date.now() - startTime,
        toolName,
        metadata: { inputValidation: 'cancelled' },
      };
    }

    try {
      // ✅ STEP 1: Validate tool exists
      const toolDefinition = ResearchToolRegistry.getToolByName(toolName);
      
      if (!toolDefinition) {
        return {
          success: false,
          error: `Tool "${toolName}" not found in registry`,
          executionTime: Date.now() - startTime,
          toolName,
          metadata: {
            inputValidation: 'tool_not_found',
          },
        };
      }

      if (!toolDefinition.execute) {
        return {
          success: false,
          error: `Tool "${toolName}" has no execute function`,
          executionTime: Date.now() - startTime,
          toolName,
          metadata: {
            inputValidation: 'missing_execute_function',
          },
        };
      }

      // ✅ STEP 2: Validate input (optional)
      if (options.validateInput) {
        const validationResult = this.validateToolInput(toolName, args, toolDefinition);
        if (!validationResult.valid) {
          return {
            success: false,
            error: `Invalid input: ${validationResult.error}`,
            executionTime: Date.now() - startTime,
            toolName,
            metadata: {
              inputValidation: validationResult.error,
            },
          };
        }
      }

      // ✅ STEP 3: Execute with timeout (and optional retry)
      let result: any;
      let executionTime: number;
      
      // Create the core execution function
      const executeCore = async () => {
        // 🎯 NEW: Inject workflow context into args if provided
        let enrichedArgs = args;
        if (options.taskContext) {
          enrichedArgs = {
            ...args,
            _workflowContext: {
              taskId: options.taskContext.taskId,
              taskTitle: options.taskContext.taskTitle,
              taskDescription: options.taskContext.taskDescription,
              projectId: options.taskContext.projectId,
              projectName: options.taskContext.projectName,
              workspaceId: options.taskContext.workspaceId,
              workspaceName: options.taskContext.workspaceName,
              agentRole: options.taskContext.agentRole,
              projectKnowledge: options.taskContext.projectKnowledge,
              project: options.taskContext.project,
            }
          };
          logger.debug('🎯 Injected workflow context into tool args', {
            toolName,
            hasTaskTitle: !!options.taskContext.taskTitle,
            hasProjectName: !!options.taskContext.projectName,
            hasProjectKnowledge: !!options.taskContext.projectKnowledge,
          });
        }
        
        const executionPromise = toolDefinition.execute(enrichedArgs);
        const timeoutPromise = new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error(`Tool execution timeout after ${timeout}ms`)), timeout);
        });
        
        // 🛑 CRITICAL: Cancellation race - if cancelled during execution, abort
        const cancellationPromise = options.checkCancellation
          ? (async () => {
              while (true) {
                await new Promise(resolve => setTimeout(resolve, 2000)); // Check every 2 seconds
                if (await options.checkCancellation!()) {
                  throw new Error('Task was cancelled during tool execution');
                }
              }
            })()
          : new Promise<never>(() => {}); // Never resolves
        
        return await Promise.race([executionPromise, timeoutPromise, cancellationPromise]);
      };
      
      // Use retry if enabled
      if (options.enableRetry) {
        logger.debug('🔄 Executing with intelligent retry', { toolName });
        
        const retryResult = await IntelligentRetryService.executeWithRetry(
          toolName,
          executeCore,
          {
            baseDelayMs: 2000, // 2 seconds initial delay
            maxDelayMs: 60000, // 1 minute max delay
            backoffMultiplier: 2,
            onRetry: (attempt, error, nextDelayMs) => {
              logger.info(`🔄 Retrying tool "${toolName}"`, {
                attempt,
                error: error.message,
                nextDelayIn: `${Math.round(nextDelayMs / 1000)}s`,
              });
            },
          },
          options.userId,
          options.workspaceId
        );
        
        executionTime = retryResult.totalDurationMs;
        
        if (!retryResult.success) {
          // Return retry failure result
          return {
            success: false,
            error: retryResult.error?.message || 'Tool execution failed after retries',
            executionTime,
            toolName,
            metadata: {
              retriedErrors: retryResult.retriedErrors,
              attempts: retryResult.attempts,
            },
          };
        }
        
        result = retryResult.data;
      } else {
        // Normal execution without retry
        result = await executeCore();
        executionTime = Date.now() - startTime;
      }

      // ✅ STEP 4: Validate output size
      const resultSize = this.estimateObjectSize(result);
      if (resultSize > this.MAX_OUTPUT_SIZE) {
        logger.warn('⚠️ Tool output exceeds max size', {
          toolName,
          size: resultSize,
          maxSize: this.MAX_OUTPUT_SIZE,
        });
      }

      // ✅ STEP 5: Sanitize output (optional)
      let sanitizedResult = result;
      if (options.sanitizeOutput) {
        sanitizedResult = this.sanitizeOutput(result);
      }

      // ✅ STEP 6: Detect error-type results that didn't throw (defense-in-depth)
      // Some tools return { type: 'error', content: '...' } without throwing an exception.
      // These should be marked as failures, not successes.
      const isErrorResult =
        sanitizedResult &&
        typeof sanitizedResult === 'object' &&
        (sanitizedResult as any).type === 'error';

      if (isErrorResult) {
        logger.warn('⚠️ Tool returned error-type result without throwing', {
          toolName,
          executionTime,
          errorContent: typeof (sanitizedResult as any).content === 'string'
            ? (sanitizedResult as any).content.slice(0, 200)
            : 'unknown',
        });

        return {
          success: false,
          data: sanitizedResult,
          error: (sanitizedResult as any).content || 'Tool returned error-type result',
          executionTime,
          toolName,
          metadata: {
            outputType: typeof sanitizedResult,
          },
        };
      }

      logger.info('✅ Tool executed successfully', {
        toolName,
        executionTime,
        outputType: typeof sanitizedResult,
        outputSize: resultSize,
      });

      return {
        success: true,
        data: sanitizedResult,
        executionTime,
        toolName,
        metadata: {
          outputType: typeof sanitizedResult,
        },
      };

    } catch (error: any) {
      const executionTime = Date.now() - startTime;

      // 🛑 Cancellation is expected behavior, not an error
      const isCancellation = error.message?.includes('cancelled');
      if (isCancellation) {
        logger.warn('🛑 Tool execution aborted — task was cancelled', {
          toolName,
          executionTime,
        });
      } else {
        logger.error('❌ Tool execution failed', {
          toolName,
          error: error.message,
          stack: error.stack,
          executionTime,
        });
      }

      // ✅ STEP 6: Provide graceful fallback
      if (options.allowFallback) {
        const fallbackResult = this.generateFallbackResult(toolName, args, error);
        return {
          success: false,
          data: fallbackResult,
          error: error.message,
          executionTime,
          toolName,
          metadata: {
            fallbackUsed: true,
          },
        };
      }

      return {
        success: false,
        error: error.message,
        executionTime,
        toolName,
      };
    }
  }

  /**
   * 🔍 Validate tool input against schema
   */
  private static validateToolInput(
    toolName: string,
    args: any,
    toolDefinition: any
  ): { valid: boolean; error?: string } {
    // Basic validation
    if (!args || typeof args !== 'object') {
      return { valid: false, error: 'Arguments must be an object' };
    }

    // 🛡️ SKIP STRICT VALIDATION: Some tools handle missing params gracefully
    // These tools provide their own fallbacks, so don't fail on missing required params
    const toolsWithGracefulFallbacks = [
      'generate_professional_response', // Has default title, content, summary
      'web_search', // Can work with minimal query
    ];
    if (toolsWithGracefulFallbacks.includes(toolName)) {
      return { valid: true };
    }

    // Check required parameters
    const schema = toolDefinition.parameters;
    if (schema && schema.required) {
      for (const requiredParam of schema.required) {
        if (!(requiredParam in args)) {
          return { valid: false, error: `Missing required parameter: ${requiredParam}` };
        }
      }
    }

    return { valid: true };
  }

  /**
   * 🧹 Sanitize tool output
   * - Remove sensitive data
   * - Truncate large strings (except SVG which needs to be complete)
   * - Normalize data types
   */
  private static sanitizeOutput(output: any): any {
    if (typeof output === 'string') {
      // ✅ NEVER truncate SVG outputs - they need to be complete for rendering
      const isSVG = output.includes('<svg') && output.includes('</svg>');
      if (isSVG) {
        logger.info('📊 Preserving complete SVG output', {
          svgLength: output.length,
        });
        return output;
      }
      
      // Truncate very long non-SVG strings (increased limit to 500KB)
      const MAX_STRING_LENGTH = 500000;
      if (output.length > MAX_STRING_LENGTH) {
        logger.warn('⚠️ Truncating long string output', {
          originalLength: output.length,
          truncatedLength: MAX_STRING_LENGTH,
        });
        return output.substring(0, MAX_STRING_LENGTH) + '\n\n[Output truncated due to length]';
      }
      return output;
    }

    if (typeof output === 'object' && output !== null) {
      // Remove potential sensitive keys
      const sensitiveKeys = ['password', 'apiKey', 'token', 'secret', 'credential'];
      const sanitized = { ...output };
      
      for (const key of Object.keys(sanitized)) {
        if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
          sanitized[key] = '[REDACTED]';
        }
      }
      
      return sanitized;
    }

    return output;
  }

  /**
   * 📏 Estimate object size in bytes
   */
  private static estimateObjectSize(obj: any): number {
    try {
      return JSON.stringify(obj).length;
    } catch {
      return 0;
    }
  }

  /**
   * 🔄 Generate fallback result for failed tools
   */
  private static generateFallbackResult(toolName: string, args: any, error: Error): any {
    return {
      _fallback: true,
      _error: error.message,
      _toolName: toolName,
      _timestamp: new Date().toISOString(),
      message: `Tool "${toolName}" failed to execute. This is a fallback response.`,
      details: {
        error: error.message,
        args: JSON.stringify(args).substring(0, 200),
      },
      recommendation: 'Please review the tool arguments and try again, or contact support if the issue persists.',
    };
  }

  /**
   * 🔧 Execute multiple tools in parallel
   */
  static async executeToolsParallel(
    tools: Array<{ toolName: string; args: any }>,
    options: ToolExecutionOptions = {}
  ): Promise<ToolExecutionResult[]> {
    const promises = tools.map(({ toolName, args }) =>
      this.executeTool(toolName, args, options)
    );

    return Promise.all(promises);
  }

  /**
   * 🔧 Execute multiple tools sequentially
   */
  static async executeToolsSequential(
    tools: Array<{ toolName: string; args: any }>,
    options: ToolExecutionOptions = {}
  ): Promise<ToolExecutionResult[]> {
    const results: ToolExecutionResult[] = [];

    for (const { toolName, args } of tools) {
      const result = await this.executeTool(toolName, args, options);
      results.push(result);
      
      // Stop on first failure if not allowing fallback
      if (!result.success && !options.allowFallback) {
        break;
      }
    }

    return results;
  }
}
