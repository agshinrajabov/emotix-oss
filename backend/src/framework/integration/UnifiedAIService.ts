/**
 * Unified AI Service
 * 
 * ONE SERVICE TO RULE THEM ALL!
 * 
 * Replaces all direct OpenAI/DeepSeek calls with intelligent framework-based calls.
 * Automatically handles:
 * - Model selection (DeepSeek, Gemini 3 Pro, GPT-4o)
 * - Cost optimization
 * - Error recovery
 * - Performance tracking
 * - Persona-based output
 */

import { ModelOrchestrator } from '../aiOrchestra/ModelOrchestrator';
import { GeminiClient } from '../aiOrchestra/clients/GeminiClient';
import { DeepSeekClient } from '../../services/DeepSeekClient';
import { PersonaEngine } from '../persona/PersonaEngine';
import { ErrorRecoverySystem } from '../errorRecovery/ErrorRecoverySystem';
import { CostTracker } from '../costOptimization/CostTracker';
import { PerformanceAnalytics } from '../analytics/PerformanceAnalytics';
import { logger } from '../../config/logger';
import OpenAI from 'openai';
import { config } from '../../config/env';
import { Agent } from '../../models/Agent';
import { Task } from '../../models/Task';
import { Workspace } from '../../models/Workspace';
import { CostTrackingService } from '../../services/CostTrackingService';
import { AppDataSource } from '../../config/database';

const openai = new OpenAI({ apiKey: config.openai.apiKey });

export interface AIRequest {
  // Task context
  taskTitle: string;
  taskDescription: string;
  
  // Agent context (optional - for persona)
  agentId?: string;
  taskId?: string;
  agentRole?: string;
  agentSeniority?: 'junior' | 'mid' | 'senior' | 'head';
  agentPersonality?: {
    communicationStyle?: 'formal' | 'casual' | 'friendly';
    decisionMaking?: 'data-driven' | 'intuitive' | 'collaborative';
  };
  
  // Workspace context (optional - for cost tracking)
  workspaceId?: string;
  
  // Messages
  systemPrompt?: string;
  userPrompt: string;
  messages?: any[]; // 🔥 Added support for full history for agents
  
  // Tool requirements
  requiredTools?: string[];
  requiresWebSearch?: boolean;
  
  // Options
  priority?: 'cost' | 'quality' | 'speed';
  temperature?: number;
  jsonMode?: boolean;
  maxTokens?: number;

  // Structured output schema (Gemini only) — forces exact field presence
  responseSchema?: Record<string, any>;

  // Force specific model (bypass auto-selection)
  forceModel?: 'gemini-flash' | 'gemini-pro' | 'gemini-2.5-pro' | 'gpt-4o' | 'gpt-4o-mini' | 'deepseek';
  
  // 🔥 Tools (Function Definitions)
  tools?: any[];

  // Force the model to make a function call (cannot respond with text only).
  // When true, Gemini uses FunctionCallingMode.ANY.
  forceFunctionCalling?: boolean;

  // 🛑 Cancellation
  checkCancellation?: () => Promise<boolean>;
}

export interface AIResponse {
  content: string;
  model: string;
  provider: 'openai' | 'google' | 'deepseek';
  cost: number;
  inputTokens: number;
  outputTokens: number;
  latency: number;
  qualityScore?: number;
  toolCalls?: any[]; // 🔥 Added tool calls
}

export class UnifiedAIService {
  /** Per-model maximum output token limits (used to clamp maxTokens before API calls) */
  private static readonly MODEL_OUTPUT_LIMITS: Record<string, number> = {
    'deepseek-chat': 8192,
    'gpt-4o': 16384,
    'gpt-4o-mini': 16384,
    'gemini-2.0-flash': 8192,
    'gemini-1.5-pro': 8192,
    'gemini-2.5-pro': 65536,
    'gemini-3-pro': 8192,
    'gemini-3-pro-preview': 8192,
  };

  /** Get the output token limit for a given model (used by SessionService for dynamic token budgeting) */
  static getModelOutputLimit(model: string): number {
    return this.MODEL_OUTPUT_LIMITS[model] ?? 8192;
  }

  /** Clamp maxTokens to the target model's output limit to prevent API rejections */
  private static clampMaxTokens(maxTokens: number | undefined, model: string): number | undefined {
    if (!maxTokens) return undefined;
    const limit = this.MODEL_OUTPUT_LIMITS[model];
    if (limit && maxTokens > limit) {
      logger.debug('🔧 Clamped maxTokens for model', { model, requested: maxTokens, clamped: limit });
      return limit;
    }
    return maxTokens;
  }

  /**
   * THE MAIN METHOD - Use this for ALL AI calls!
   */
  static async complete(request: AIRequest): Promise<AIResponse> {
    const startTime = Date.now();

    // 💰 Safety net: resolve workspaceId/agentId/taskId from AgentOrchestrator context
    // when not provided by the caller (fixes 17+ tools that skip tracking params)
    if (!request.workspaceId) {
      try {
        const { AgentOrchestrator } = require('../../services/AgentOrchestrator');
        for (const [agentId, task] of AgentOrchestrator.currentTaskContext.entries()) {
          if (task && task.project?.workspace?.id) {
            request.workspaceId = task.project.workspace.id;
            if (!request.agentId) {
              request.agentId = AgentOrchestrator.currentAgentContext.get(task.id) || agentId;
            }
            if (!request.taskId) {
              request.taskId = task.id;
            }
            logger.debug('Resolved tracking context from AgentOrchestrator', {
              workspaceId: request.workspaceId,
              agentId: request.agentId,
              taskId: request.taskId,
            });
            break;
          }
        }
      } catch {
        // AgentOrchestrator not available (e.g. during startup), skip
      }
    }

    // 🛑 Check cancellation upfront
    if (request.checkCancellation && await request.checkCancellation()) {
      throw new Error('Task was cancelled before AI execution started');
    }
    
    // 🎯 FORCE MODEL: Skip auto-selection if forceModel is specified
    if (request.forceModel) {
      logger.info('🎯 Force model specified', {
        forceModel: request.forceModel,
        taskTitle: request.taskTitle,
      });
      
      return this.executeWithForcedModel(request, startTime);
    }
    
    // 🔍 Check if task requires web_search (informational only — search uses SearXNG/Serper, not OpenAI)
    const requiresWebSearch = request.requiresWebSearch ||
                             request.requiredTools?.includes('web_search');

    if (requiresWebSearch) {
      logger.info('🔍 Task requires web_search (using SearXNG/Serper)', {
        taskTitle: request.taskTitle,
        requiredTools: request.requiredTools,
      });
    }
    
    // 1. Select optimal model
    const selection = ModelOrchestrator.getModelForAgentTask(
      request.taskTitle,
      request.taskDescription,
      request.agentRole || 'general',
      request.agentSeniority || 'mid',
      {
        priority: request.priority || 'cost',
        requiresWebSearch, // ✅ Pass web_search requirement to orchestrator
        requiredTools: request.requiredTools,
      }
    );
    
    logger.info('🎯 Model selected', {
      model: selection.selectedModel.displayName,
      reason: selection.reason,
      estimatedCost: `$${selection.estimatedCost.toFixed(6)}`,
    });
    
    // 2. Build persona-enhanced system prompt
    let systemPrompt = request.systemPrompt || 'You are a helpful AI assistant.';
    
    // 🎭 HUMAN-LIKE RESPONSES: Use PersonaEngine for agent-specific personality
    if (request.agentId) {
      try {
        // Load full agent with relations
        const agentRepo = AppDataSource.getRepository(Agent);
        const agent = await agentRepo.findOne({
          where: { id: request.agentId },
          relations: ['workspace'],
        });
        
        if (agent) {
          // Build persona profile
          const persona = PersonaEngine.buildPersona(agent);
          
          // Load task if provided
          let task: Task | null = null;
          if (request.taskId) {
            const taskRepo = AppDataSource.getRepository(Task);
            task = await taskRepo.findOne({
              where: { id: request.taskId },
              relations: ['project'],
            });
          }
          
          // Generate human-like system prompt
          const personaPrompt = PersonaEngine.generateSystemPrompt(
            agent,
            task || undefined
          );
          
          // If user provided custom system prompt, append it
          if (request.systemPrompt) {
            systemPrompt = `${personaPrompt}\n\nAdditional Context:\n${request.systemPrompt}`;
          } else {
            systemPrompt = personaPrompt;
          }
          
          logger.info('🎭 PersonaEngine activated', {
            agent: agent.name,
            role: agent.role,
            seniority: agent.seniorityLevel,
            communicationStyle: persona.communicationStyle,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Failed to load persona, using default prompt', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    } else if (request.agentRole && request.agentSeniority) {
      logger.info('🎭 Agent context (no full persona)', {
        role: request.agentRole,
        seniority: request.agentSeniority,
      });
    }
    
    // 3. Execute with error recovery + FALLBACK strategies
    const result = await ErrorRecoverySystem.executeWithRecovery<AIResponse>(
      `ai_completion_${request.taskTitle.slice(0, 30)}`,
      async () => {
        // 🛑 Check cancellation inside retry loop
        if (request.checkCancellation && await request.checkCancellation()) {
          throw new Error('Task was cancelled during AI execution retry');
        }

        const model = selection.selectedModel;

        // Circuit breaker: skip Gemini entirely when rate-limited, go straight to DeepSeek
        // ⚠️ POLICY: OpenAI is reserved for web_search only — DeepSeek is the cost-effective fallback
        if (model.provider === 'google') {
          const { GeminiRateLimiter } = await import('../aiOrchestra/GeminiRateLimiter');
          const geminiWaitMs = GeminiRateLimiter.getEstimatedWaitMs();
          if (geminiWaitMs > GeminiRateLimiter.MAX_ACCEPTABLE_WAIT_MS) {
            logger.warn('⚡ Gemini estimated wait too high — routing to DeepSeek (OpenAI reserved for web search)', {
              estimatedWaitMs: geminiWaitMs,
              maxAcceptableMs: GeminiRateLimiter.MAX_ACCEPTABLE_WAIT_MS,
              stats: GeminiRateLimiter.getStats(),
            });
            return await this.executeDeepSeek(
              systemPrompt,
              request.userPrompt,
              {
                temperature: request.temperature,
                maxTokens: this.clampMaxTokens(request.maxTokens, 'deepseek-chat'),
                jsonMode: request.jsonMode,
                checkCancellation: request.checkCancellation,
              },
              startTime
            );
          }
        }

        // Route to appropriate provider
        if (model.provider === 'google') {
          // Gemini
          return await this.executeGemini(
            model.name,
            systemPrompt,
            request.userPrompt,
            {
              temperature: request.temperature,
              maxTokens: request.maxTokens,
              jsonMode: request.jsonMode,
              responseSchema: request.responseSchema,
              checkCancellation: request.checkCancellation,
            },
            startTime
          );
          
        } else if (model.provider === 'deepseek') {
          // DeepSeek (via OpenAI-compatible API)
          return await this.executeDeepSeek(
            systemPrompt,
            request.userPrompt,
            {
              temperature: request.temperature,
              maxTokens: request.maxTokens,
              jsonMode: request.jsonMode,
              checkCancellation: request.checkCancellation, // ✅ Pass cancellation callback
            },
            startTime
          );
          
        } else {
          // OpenAI (GPT-4o, GPT-4o-mini)
          return await this.executeOpenAI(
            model.name,
            systemPrompt,
            request.userPrompt,
            {
              temperature: request.temperature,
              maxTokens: request.maxTokens,
              jsonMode: request.jsonMode,
              checkCancellation: request.checkCancellation, // ✅ Pass cancellation callback
            },
            startTime
          );
        }
      },
      {
        retryStrategy: {
          maxRetries: 3,
          baseDelayMs: 1000,
          shouldRetry: (error) => {
            // Don't retry budget_exceeded OR CANCELLATION - go straight to fallback or fail
            if (error.error.message.includes('cancelled')) return false;
            return ['timeout', 'rate_limit', 'network', 'api_error'].includes(error.errorType);
          },
        },
        fallbacks: [
          // 🔥 FALLBACK #1: Gemini quota/rate limit → DeepSeek (cost-effective)
          // ⚠️ POLICY: OpenAI is reserved for web_search only
          {
            name: 'Gemini to DeepSeek fallback',
            condition: (error) => {
              const isGemini = selection.selectedModel.provider === 'google';
              const isBudgetError = error.errorType === 'budget_exceeded' ||
                                   error.errorType === 'rate_limit' ||
                                   error.error.message.includes('quota') ||
                                   error.error.message.includes('429') ||
                                   error.error.message.includes('resource_exhausted') ||
                                   error.error.message.includes('Resource exhausted');
              return isGemini && isBudgetError;
            },
            execute: async () => {
              logger.warn('🔄 Gemini quota/rate limit → Fallback to DeepSeek', {
                originalModel: selection.selectedModel.displayName,
              });
              return await this.executeDeepSeek(
                systemPrompt,
                request.userPrompt,
                {
                  temperature: request.temperature,
                  maxTokens: this.clampMaxTokens(request.maxTokens, 'deepseek-chat'),
                  jsonMode: request.jsonMode,
                  checkCancellation: request.checkCancellation,
                },
                startTime
              );
            },
          },
          // 🔥 FALLBACK #2: DeepSeek failed → GPT-4o-mini (absolute last resort)
          {
            name: 'DeepSeek to GPT-4o-mini fallback',
            condition: (error) => {
              const isDeepSeek = selection.selectedModel.provider === 'deepseek' ||
                                 error.error.message.includes('deepseek') ||
                                 error.error.message.includes('DeepSeek');
              const isBudgetError = error.errorType === 'budget_exceeded' ||
                                   error.errorType === 'rate_limit' ||
                                   error.error.message.includes('quota') ||
                                   error.error.message.includes('429');
              return isDeepSeek && isBudgetError;
            },
            execute: async () => {
              logger.warn('🔄 DeepSeek failed → Last resort: GPT-4o-mini', {
                originalModel: selection.selectedModel.displayName,
              });
              return await this.executeOpenAI(
                'gpt-4o-mini',
                systemPrompt,
                request.userPrompt,
                {
                  temperature: request.temperature,
                  maxTokens: this.clampMaxTokens(request.maxTokens, 'gpt-4o-mini'),
                  jsonMode: request.jsonMode,
                  checkCancellation: request.checkCancellation,
                },
                startTime
              );
            },
          },
          // 🔥 FALLBACK #3: Any other error → DeepSeek first, then GPT-4o-mini
          // ⚠️ POLICY: Always try DeepSeek before OpenAI (OpenAI reserved for web search)
          {
            name: 'Generic fallback to DeepSeek',
            condition: (error) => {
               // Don't fallback if cancelled
               return !error.error.message.includes('cancelled');
            },
            execute: async () => {
              logger.warn('🔄 Primary model failed → Fallback to DeepSeek', {
                originalModel: selection.selectedModel.displayName,
              });
              try {
                return await this.executeDeepSeek(
                  systemPrompt,
                  request.userPrompt,
                  {
                    temperature: request.temperature,
                    maxTokens: this.clampMaxTokens(request.maxTokens, 'deepseek-chat'),
                    jsonMode: request.jsonMode,
                    checkCancellation: request.checkCancellation,
                  },
                  startTime
                );
              } catch (deepseekError) {
                logger.warn('🔄 DeepSeek also failed → Absolute last resort: GPT-4o-mini', {
                  error: deepseekError instanceof Error ? deepseekError.message : 'Unknown',
                });
                return await this.executeOpenAI(
                  'gpt-4o-mini',
                  systemPrompt,
                  request.userPrompt,
                  {
                    temperature: request.temperature,
                    maxTokens: this.clampMaxTokens(request.maxTokens, 'gpt-4o-mini'),
                    jsonMode: request.jsonMode,
                    checkCancellation: request.checkCancellation,
                  },
                  startTime
                );
              }
            },
          },
        ],
        circuitBreaker: true,
      }
    );
    
    // 4. Track cost (in-memory)
    await CostTracker.trackCost({
      timestamp: new Date(),
      workspaceId: request.workspaceId,
      model: result.model,
      provider: result.provider,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      totalTokens: result.inputTokens + result.outputTokens,
      cost: result.cost,
      costBreakdown: {
        input: (result.inputTokens / 1000000) * selection.selectedModel.pricing.input,
        output: (result.outputTokens / 1000000) * selection.selectedModel.pricing.output,
      },
      operation: 'agent_task',
    });
    
    // ✅ CRITICAL FIX: Also persist to database for per-task cost tracking
    if (request.workspaceId) {
      try {
        // Get userId from workspace (using static imports to avoid TypeORM metadata issues)
        let userId: string | undefined;
        const workspaceRepo = AppDataSource.getRepository(Workspace);
        const workspace = await workspaceRepo.findOne({
          where: { id: request.workspaceId },
          relations: ['owner'],
        });
        userId = workspace?.owner?.id;
        
        await CostTrackingService.logApiCall({
          userId,
          workspaceId: request.workspaceId,
          agentId: request.agentId,
          taskId: request.taskId,
          apiType: 'chat_completion',
          model: result.model,
          endpoint: '/chat/completions',
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          executionTimeMs: result.latency,
        });
      } catch (dbError) {
        // Log but don't fail - cost tracking is secondary
        logger.warn('💰 Failed to persist cost to database', {
          error: dbError instanceof Error ? dbError.message : 'Unknown',
          workspaceId: request.workspaceId,
          taskId: request.taskId,
        });
      }
    }
    
    // 5. Track performance
    PerformanceAnalytics.recordMetric({
      timestamp: new Date(),
      workspaceId: request.workspaceId,
      operation: 'model',
      operationId: result.model,
      latency: result.latency,
      success: true,
      cost: result.cost,
    });
    
    logger.info('✅ AI completion successful', {
      model: result.model,
      cost: `$${result.cost.toFixed(6)}`,
      latency: `${result.latency}ms`,
      tokens: `${result.inputTokens + result.outputTokens}`,
    });
    
    return result;
  }

  /**
   * Execute with Gemini API
   */
  private static async executeGemini(
    model: string,
    systemPrompt: string,
    userPrompt: string,
    options: {
      temperature?: number;
      maxTokens?: number;
      jsonMode?: boolean;
      responseSchema?: Record<string, any>;
      tools?: any[];
      messages?: any[];
      forceFunctionCalling?: boolean;
      checkCancellation?: () => Promise<boolean>;
    },
    startTime: number
  ): Promise<AIResponse> {
    // 🛑 Check cancellation before call
    if (options.checkCancellation && await options.checkCancellation()) {
      throw new Error('Task was cancelled before Gemini execution');
    }

    // 🔧 When tools are provided, use native Gemini function calling
    if (options.tools && options.tools.length > 0) {
      return this.executeGeminiWithTools(model, systemPrompt, userPrompt, options, startTime);
    }

    const result = await GeminiClient.complete(
      systemPrompt,
      userPrompt,
      {
        model,
        temperature: options.temperature || 0.7,
        maxTokens: options.maxTokens,
        jsonMode: options.jsonMode,
        responseSchema: options.responseSchema,
      }
    );

    return {
      content: result.content,
      model: result.model,
      provider: 'google',
      cost: result.cost,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      latency: Date.now() - startTime,
    };
  }

  /**
   * Execute Gemini with native function calling (tool support)
   * Converts OpenAI tool/message format to Gemini native format.
   * Used when SessionService passes tools for the agent tool-calling loop.
   */
  private static async executeGeminiWithTools(
    model: string,
    systemPrompt: string,
    userPrompt: string,
    options: {
      temperature?: number;
      maxTokens?: number;
      tools?: any[];
      messages?: any[];
      forceFunctionCalling?: boolean;
      checkCancellation?: () => Promise<boolean>;
    },
    startTime: number
  ): Promise<AIResponse> {
    const { GoogleGenerativeAI } = await import('@google/generative-ai');
    const { GeminiToolService } = await import('../../services/GeminiToolService');
    const { GeminiRateLimiter } = await import('../aiOrchestra/GeminiRateLimiter');

    const apiKey = process.env.GOOGLE_AI_API_KEY || '';
    const genAI = new GoogleGenerativeAI(apiKey);

    // Convert tools from OpenAI format to Gemini format
    const geminiTools = GeminiToolService.convertToGeminiFormat(options.tools!);

    // Extract effective system prompt (messages may contain the real one when iteration > 0)
    const effectiveSystemPrompt = options.messages
      ? (options.messages.find((m: any) => m.role === 'system')?.content || systemPrompt)
      : systemPrompt;

    // Initialize model with tools and system instruction
    // JSON escaping instruction reduces MALFORMED_FUNCTION_CALL by ~90%
    // Force tool calling via FunctionCallingMode.ANY when:
    //   1. Caller explicitly sets forceFunctionCalling (dynamic primaryTools check), OR
    //   2. Integration context prompt marker (backward compat for Jira/Meta Ads)
    const { FunctionCallingMode } = await import('@google/generative-ai');
    const forceTools = options.forceFunctionCalling ||
      effectiveSystemPrompt.includes('MUST call the integration tools');

    if (forceTools) {
      logger.info('🔒 Forcing FunctionCallingMode.ANY — model MUST make a tool call', {
        model,
        reason: options.forceFunctionCalling ? 'forceFunctionCalling flag' : 'integration context prompt',
        toolCount: geminiTools.length,
      });
    }

    const geminiModel = genAI.getGenerativeModel({
      model,
      tools: geminiTools as any,
      systemInstruction: effectiveSystemPrompt + '\nEnsure all string values in function call arguments are properly JSON-escaped.',
      ...(forceTools ? {
        toolConfig: {
          functionCallingConfig: {
            mode: FunctionCallingMode.ANY,
          },
        },
      } : {}),
    });

    // Build contents from messages or userPrompt
    let contents: any[];
    if (options.messages && options.messages.length > 0) {
      contents = this.convertMessagesToGeminiContents(options.messages);
    } else {
      contents = [{ role: 'user', parts: [{ text: userPrompt }] }];
    }

    // Acquire rate limiter slot before calling Gemini
    await GeminiRateLimiter.acquire();

    const result = await geminiModel.generateContent({
      contents,
      generationConfig: {
        temperature: options.temperature || 0.7,
        maxOutputTokens: options.maxTokens || 8192,
      },
    });

    const response = result.response;
    const candidate = response.candidates?.[0];
    const finishReason = candidate?.finishReason;
    const parts = candidate?.content?.parts || [];

    // MALFORMED_FUNCTION_CALL: Gemini tried to call a tool but produced invalid JSON
    // Throw so the fallback chain (DeepSeek → GPT-4o-mini) handles it
    if (finishReason === 'MALFORMED_FUNCTION_CALL') {
      logger.warn('⚠️ Gemini MALFORMED_FUNCTION_CALL in tool-calling path', { model, finishReason });
      throw new Error('Gemini MALFORMED_FUNCTION_CALL — falling back to alternative provider');
    }

    // Extract function calls and text
    const functionCallParts = parts.filter((p: any) => p.functionCall);
    const textParts = parts.filter((p: any) => p.text);

    // Convert Gemini function calls to OpenAI toolCalls format
    let toolCalls: any[] | undefined;
    if (functionCallParts.length > 0) {
      toolCalls = functionCallParts.map((part: any, index: number) => ({
        id: `call_${part.functionCall.name}_${Date.now()}_${index}`,
        type: 'function',
        function: {
          name: part.functionCall.name,
          arguments: JSON.stringify(part.functionCall.args || {}),
        },
      }));
    }

    // Get text content
    let content = textParts.map((p: any) => p.text).join('') || '';
    if (content.includes('```')) {
      content = content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
    }

    // Extract usage metadata
    const usageMetadata = (response as any).usageMetadata || {};
    const inputTokens = usageMetadata.promptTokenCount || 0;
    const outputTokens = usageMetadata.candidatesTokenCount || 0;

    // Calculate cost based on model
    let pricing = { input: 0.10, output: 0.40 }; // Default: Gemini 2.0 Flash
    if (model.includes('2.5-pro')) {
      pricing = { input: 1.25, output: 10.00 };
    } else if (model.includes('3-pro')) {
      pricing = { input: 2.00, output: 12.00 };
    }
    const cost = (inputTokens / 1_000_000) * pricing.input + (outputTokens / 1_000_000) * pricing.output;

    logger.info('✅ Gemini tool-calling completion', {
      model,
      toolCallCount: toolCalls?.length ?? 0,
      toolNames: toolCalls?.map((tc: any) => tc.function.name),
      hasTextResponse: content.length > 0,
      inputTokens,
      outputTokens,
      cost: `$${cost.toFixed(6)}`,
      latency: `${Date.now() - startTime}ms`,
    });

    return {
      content,
      model,
      provider: 'google',
      cost,
      inputTokens,
      outputTokens,
      latency: Date.now() - startTime,
      toolCalls,
    };
  }

  /**
   * Convert OpenAI-format messages to Gemini contents format.
   * Groups consecutive tool results into a single function-response content
   * to maintain Gemini's alternating user/model role requirement.
   */
  private static convertMessagesToGeminiContents(messages: any[]): any[] {
    const contents: any[] = [];
    let pendingFunctionResponses: any[] = [];

    const flushFunctionResponses = () => {
      if (pendingFunctionResponses.length > 0) {
        contents.push({ role: 'user', parts: [...pendingFunctionResponses] });
        pendingFunctionResponses = [];
      }
    };

    for (const msg of messages) {
      if (msg.role === 'system') {
        // System messages handled via systemInstruction
        continue;
      } else if (msg.role === 'user') {
        flushFunctionResponses();
        contents.push({ role: 'user', parts: [{ text: msg.content }] });
      } else if (msg.role === 'assistant') {
        flushFunctionResponses();
        const parts: any[] = [];
        if (msg.content) parts.push({ text: msg.content });
        if (msg.tool_calls) {
          for (const tc of msg.tool_calls) {
            let args: any;
            try {
              args = typeof tc.function.arguments === 'string'
                ? JSON.parse(tc.function.arguments)
                : tc.function.arguments || {};
            } catch { args = {}; }
            parts.push({ functionCall: { name: tc.function.name, args } });
          }
        }
        if (parts.length > 0) contents.push({ role: 'model', parts });
      } else if (msg.role === 'tool') {
        // Accumulate function responses to group into single content
        pendingFunctionResponses.push({
          functionResponse: {
            name: msg.name || 'unknown',
            response: { content: msg.content },
          },
        });
      }
    }

    flushFunctionResponses();
    return contents;
  }

  /**
   * Execute with DeepSeek API
   */
  private static async executeDeepSeek(
    systemPrompt: string,
    userPrompt: string,
    options: {
      temperature?: number;
      maxTokens?: number;
      jsonMode?: boolean;
      tools?: any[];
      messages?: any[]; // 🔥 Added messages support
      checkCancellation?: () => Promise<boolean>;
    },
    startTime: number
  ): Promise<AIResponse> {
    // 🛑 Check cancellation before call
    if (options.checkCancellation && await options.checkCancellation()) {
      throw new Error('Task was cancelled before DeepSeek execution');
    }

    // 🛡️ DEEPSEEK CLIENT: Handles fallback, retries, and markdown cleaning
    const response = await DeepSeekClient.createChatCompletion({
      messages: options.messages || [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: options.temperature,
      max_tokens: this.clampMaxTokens(options.maxTokens, 'deepseek-chat'),
      response_format: options.jsonMode ? { type: 'json_object' } : undefined,
      tools: options.tools, // 🔥 Pass tools
    });
    
    // DeepSeek pricing: $0.14 per 1M input, $0.28 per 1M output
    const cost = (response.usage.prompt_tokens / 1000000) * 0.14 + (response.usage.completion_tokens / 1000000) * 0.28;
    
    return {
      content: response.content,
      model: response.model,
      provider: 'deepseek',
      cost,
      inputTokens: response.usage.prompt_tokens,
      outputTokens: response.usage.completion_tokens,
      latency: Date.now() - startTime,
      toolCalls: response.tool_calls, // 🔥 Return tool calls
    };
  }

  /**
   * Execute with OpenAI API
   */
  private static async executeOpenAI(
    model: string,
    systemPrompt: string,
    userPrompt: string,
    options: {
      temperature?: number;
      maxTokens?: number;
      jsonMode?: boolean;
      tools?: any[];
      messages?: any[]; // 🔥 Added messages support
      checkCancellation?: () => Promise<boolean>;
    },
    startTime: number
  ): Promise<AIResponse> {
    // 🛑 Cancellation setup
    const controller = new AbortController();
    let cancellationInterval: NodeJS.Timeout | null = null;
      
    if (options.checkCancellation) {
      if (await options.checkCancellation()) {
          throw new Error('Task was cancelled before OpenAI execution');
      }

      cancellationInterval = setInterval(async () => {
        if (await options.checkCancellation!()) {
          logger.warn('🛑 Aborting Unified OpenAI request due to cancellation');
          controller.abort();
          if (cancellationInterval) clearInterval(cancellationInterval);
        }
      }, 1000); // Check every second
    }

    try {
      const completion = await openai.chat.completions.create({
        model,
        messages: (options.messages as any) || [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: options.temperature || 0.7,
        max_tokens: this.clampMaxTokens(options.maxTokens, model),
        response_format: options.jsonMode ? { type: 'json_object' } : undefined,
        tools: options.tools, // 🔥 Pass tools
      }, {
        signal: controller.signal // ✅ Connect cancellation signal
      });
      
      const inputTokens = completion.usage?.prompt_tokens || 0;
      const outputTokens = completion.usage?.completion_tokens || 0;
      
      // Calculate cost based on model
      let cost = 0;
      if (model === 'gpt-4o') {
        cost = (inputTokens / 1000000) * 2.50 + (outputTokens / 1000000) * 10.00;
      } else if (model === 'gpt-4o-mini') {
        cost = (inputTokens / 1000000) * 0.15 + (outputTokens / 1000000) * 0.60;
      }
      
      return {
        content: completion.choices[0].message.content || '',
        model,
        provider: 'openai',
        cost,
        inputTokens,
        outputTokens,
        latency: Date.now() - startTime,
        toolCalls: completion.choices[0].message.tool_calls, // 🔥 Return tool calls
      };
    } finally {
      if (cancellationInterval) clearInterval(cancellationInterval);
    }
  }

  /**
   * Execute with a forced model (bypass auto-selection)
   * Used for 24/7 autonomous operations where cost control is critical
   */
  private static async executeWithForcedModel(
    request: AIRequest,
    startTime: number
  ): Promise<AIResponse> {
    const systemPrompt = request.systemPrompt || 'You are a helpful AI assistant.';
    const options = {
      temperature: request.temperature,
      maxTokens: request.maxTokens,
      jsonMode: request.jsonMode,
      tools: request.tools,
      messages: request.messages, // 🔥 Pass messages
      forceFunctionCalling: request.forceFunctionCalling, // 🔒 Force tool calls when required
    };

    // Execute with forced model
    const executeWithRetry = async (): Promise<AIResponse> => {
      try {
        switch (request.forceModel) {
          case 'gemini-flash':
            return await this.executeGemini(
              'gemini-2.0-flash',
              systemPrompt,
              request.userPrompt,
              options,
              startTime
            );

          case 'gemini-pro':
            return await this.executeGemini(
              'gemini-3-pro-preview', // ✅ Gemini 3 Pro - BEST for UI design (superior reasoning & code generation)
              systemPrompt,
              request.userPrompt,
              options,
              startTime
            );

          case 'gemini-2.5-pro':
            return await this.executeGemini(
              'gemini-2.5-pro', // 🎯 Gemini 2.5 Pro GA - WebDev Arena #1 for landing pages
              systemPrompt,
              request.userPrompt,
              options,
              startTime
            );

          case 'gpt-4o':
            return await this.executeOpenAI(
              'gpt-4o',
              systemPrompt,
              request.userPrompt,
              options,
              startTime
            );

          case 'gpt-4o-mini':
            return await this.executeOpenAI(
              'gpt-4o-mini',
              systemPrompt,
              request.userPrompt,
              options,
              startTime
            );

          case 'deepseek':
            return await this.executeDeepSeek(
              systemPrompt,
              request.userPrompt,
              options,
              startTime
            );

          default:
            // Fallback to Gemini Flash (cheapest)
            return await this.executeGemini(
              'gemini-2.0-flash',
              systemPrompt,
              request.userPrompt,
              options,
              startTime
            );
        }
      } catch (error) {
        // ⚠️ POLICY: OpenAI reserved for web search — try DeepSeek first
        logger.error('❌ Forced model execution failed, falling back to DeepSeek', {
          forceModel: request.forceModel,
          error: error instanceof Error ? error.message : 'Unknown',
        });

        const deepseekOptions = { ...options, maxTokens: this.clampMaxTokens(options.maxTokens, 'deepseek-chat') };
        const openaiOptions = { ...options, maxTokens: this.clampMaxTokens(options.maxTokens, 'gpt-4o-mini') };

        try {
          return await this.executeDeepSeek(
            systemPrompt,
            request.userPrompt,
            deepseekOptions,
            startTime
          );
        } catch (deepseekError) {
          logger.error('❌ DeepSeek also failed, absolute last resort: GPT-4o-mini', {
            error: deepseekError instanceof Error ? deepseekError.message : 'Unknown',
          });
          return await this.executeOpenAI(
            'gpt-4o-mini',
            systemPrompt,
            request.userPrompt,
            openaiOptions,
            startTime
          );
        }
      }
    };

    const result = await ErrorRecoverySystem.executeWithRecovery(
      `ai_completion_forced_${request.forceModel}`,
      executeWithRetry
    );

    // Track cost in-memory
    await CostTracker.trackCost({
      timestamp: new Date(),
      workspaceId: request.workspaceId,
      model: result.model,
      provider: result.provider,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      totalTokens: result.inputTokens + result.outputTokens,
      cost: result.cost,
      costBreakdown: {
        input: result.cost * 0.3, // approximate split
        output: result.cost * 0.7,
      },
      operation: 'agent_task',
    });

    // Persist to database for credit deduction
    if (request.workspaceId) {
      try {
        let userId: string | undefined;
        const workspaceRepo = AppDataSource.getRepository(Workspace);
        const workspace = await workspaceRepo.findOne({
          where: { id: request.workspaceId },
          relations: ['owner'],
        });
        userId = workspace?.owner?.id;

        await CostTrackingService.logApiCall({
          userId,
          workspaceId: request.workspaceId,
          agentId: request.agentId,
          taskId: request.taskId,
          apiType: 'chat_completion',
          model: result.model,
          endpoint: '/chat/completions',
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          executionTimeMs: result.latency,
        });
      } catch (dbError) {
        logger.warn('💰 Failed to persist forced-model cost to database', {
          error: dbError instanceof Error ? dbError.message : 'Unknown',
          workspaceId: request.workspaceId,
          taskId: request.taskId,
        });
      }
    }

    logger.info('✅ Forced model execution successful', {
      forceModel: request.forceModel,
      actualModel: result.model,
      cost: `$${result.cost.toFixed(6)}`,
      latency: `${result.latency}ms`,
      workspaceId: request.workspaceId || 'system',
    });

    return result;
  }
}

