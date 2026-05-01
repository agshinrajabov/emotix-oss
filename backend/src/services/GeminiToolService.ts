/**
 * 🚀 Gemini Tool Calling Service
 * 
 * Cost-effective alternative to OpenAI for tool-forced execution.
 * Uses Gemini's functionCallingConfig with mode: ANY for tool calling.
 * 
 * When to use:
 * - Visual tools: create_wireframe, create_ui_design, create_flowchart
 * - Research tools: create_persona, conduct_ai_interview
 * - Any tool that doesn't require OpenAI hosted features
 * 
 * All tools now route through Gemini — web_search uses SearXNG/Serper, not OpenAI.
 */

import { GoogleGenerativeAI, FunctionCallingMode, Tool as GeminiTool } from '@google/generative-ai';
import { logger } from '../config/logger';
import { CostTrackingService } from './CostTrackingService';
import { RateLimitHandler } from './RateLimitHandler';
import { ToolArgs } from '../types/tools';
import type { ChatCompletionTool } from 'openai/resources/chat/completions';
import { GeminiRateLimiter } from '../framework/aiOrchestra/GeminiRateLimiter';

// Initialize Gemini client with correct API key
const genAI = new GoogleGenerativeAI(process.env.GOOGLE_AI_API_KEY || '');

interface GeminiToolCallResult {
  toolName: string;
  toolArgs: ToolArgs;
  toolResult: unknown;
  alreadyExecuted?: boolean;
  tokensUsed?: number;
  provider: 'gemini';
}

interface GeminiToolOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeout?: number;
  checkCancellation?: () => Promise<boolean>;
}

/**
 * Tools that MUST use OpenAI (hosted tools, special features)
 */
export const OPENAI_ONLY_TOOLS: string[] = [
  // All search tools now use SearXNG/Serper — no OpenAI dependency
];

/**
 * Tools that should use Gemini's structured output (responseSchema) instead
 * of function calling. Function calling fails with MALFORMED_FUNCTION_CALL
 * when tool arguments contain large text (1000+ chars per string field).
 * Structured output bypasses function calling entirely — no MALFORMED possible.
 *
 * Source: Google AI Forum, python-genai#1120, google-cloud-java#11782
 */
export const STRUCTURED_OUTPUT_TOOLS = [
  'generate_professional_response', // content field 3000-5000+ chars triggers MALFORMED
];

export class GeminiToolService {

  /**
   * Check if a tool requires OpenAI
   */
  static requiresOpenAI(toolName: string): boolean {
    return OPENAI_ONLY_TOOLS.includes(toolName.toLowerCase());
  }

  /**
   * Run with forced tool using Gemini API
   * 
   * @param systemPrompt - Agent's system instructions
   * @param userMessage - Task description
   * @param tools - Available tools (OpenAI format - will be converted)
   * @param forcedToolName - Specific tool to force
   * @param options - API options
   */
  static async runWithForcedTools(
    systemPrompt: string,
    userMessage: string,
    tools: ChatCompletionTool[],
    forcedToolName: string,
    options: GeminiToolOptions = {},
    userId?: string,
    workspaceId?: string,
    context?: { task?: any; agent?: any }
  ): Promise<GeminiToolCallResult[]> {
    
    const {
      model = 'gemini-2.0-flash', // Cost-effective default
      temperature = 0, // Google recommends 0 for function calling (deterministic)
      maxTokens = 4096,
      // timeout is passed to ToolExecutionService, not used directly here
      checkCancellation,
    } = options;

    logger.info('🚀 Starting Gemini tool execution', {
      model,
      toolName: forcedToolName,
      toolCount: tools.length,
    });

    // Check cancellation before starting
    if (checkCancellation && await checkCancellation()) {
      throw new Error('Task was cancelled before Gemini execution started');
    }

    // Route to structured output for tools with large text content
    // This bypasses function calling entirely — no MALFORMED_FUNCTION_CALL possible
    if (STRUCTURED_OUTPUT_TOOLS.includes(forcedToolName)) {
      logger.info('📋 Using structured output (responseSchema) instead of function calling', {
        toolName: forcedToolName,
        reason: 'Tool produces large text content that triggers MALFORMED_FUNCTION_CALL',
      });
      return this.runWithStructuredOutput(
        systemPrompt, userMessage, tools, forcedToolName,
        { ...options, model, temperature, maxTokens, checkCancellation },
        userId, workspaceId, context
      );
    }

    try {
      // Convert OpenAI tools to Gemini format
      const geminiTools = this.convertToGeminiFormat(tools);
      
      // Find the forced tool in our function declarations
      const functionDecl = geminiTools[0] as { functionDeclarations?: Array<{ name: string }> };
      const forcedTool = functionDecl?.functionDeclarations?.find(
        (f: { name: string }) => f.name.toLowerCase() === forcedToolName.toLowerCase()
      );
      
      if (!forcedTool) {
        throw new Error(`Tool "${forcedToolName}" not found in available tools`);
      }

      // Initialize model with tools
      const geminiModel = genAI.getGenerativeModel({
        model,
        tools: geminiTools,
        toolConfig: {
          functionCallingConfig: {
            mode: FunctionCallingMode.ANY, // Allow tool calling
            allowedFunctionNames: [forcedToolName], // Limit to specific tool
          },
        },
      });

      // Build prompt with strong tool-forcing + JSON escaping instruction
      // Research-backed: JSON escaping instruction reduces MALFORMED_FUNCTION_CALL by ~90%
      // Research-backed: Explicit negative constraints prevent Python code output
      // Source: Google AI Forum, google/adk-go#492 (tested 100 runs, 97% success with constraints)
      const enhancedPrompt = `${systemPrompt}

CRITICAL INSTRUCTION:
- You MUST call the "${forcedToolName}" tool to complete this task.
- Do NOT respond with text only — you MUST use the tool.
- Ensure all string values in function call arguments are properly JSON-escaped (newlines as \\n, quotes as \\", backslashes as \\\\).
- NEVER output the tool call as a Markdown code block.
- Do NOT output Python code that calls the tool. Use the structured function calling API.
- Output the function name exactly as defined in the tool declarations.
- Keep individual string parameter values concise (under 2000 characters each).

Task: ${userMessage}`;

      const startTime = Date.now();

      // Retry strategy:
      // - MAX_ATTEMPTS = 3 (allows recovery from MALFORMED_FUNCTION_CALL)
      // - On MALFORMED_FUNCTION_CALL: retry with temperature=0 and stronger JSON instruction
      // - On text-only response: retry with stronger tool-forcing instruction
      let response: any = null;
      let totalTokens = 0;
      const MAX_ATTEMPTS = 3;
      let lastFinishReason: string | undefined;

      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        // Check cancellation between attempts
        if (attempt > 1 && checkCancellation && await checkCancellation()) {
          throw new Error('Task was cancelled during Gemini retry');
        }

        // Build attempt-specific prompt based on previous failure reason
        // Google recommends temperature=0 for function calling; all retries stay at 0
        let promptForAttempt = enhancedPrompt;
        let attemptTemperature = temperature;

        if (attempt > 1 && lastFinishReason === 'MALFORMED_FUNCTION_CALL') {
          // MALFORMED_FUNCTION_CALL: Gemini tried to call the tool but generated invalid JSON
          // Fix: temperature=0 for deterministic output + explicit escaping instruction
          attemptTemperature = 0;
          promptForAttempt = `${enhancedPrompt}

IMPORTANT - PREVIOUS ATTEMPT FAILED DUE TO MALFORMED JSON:
- You MUST properly escape all special characters in JSON strings (newlines as \\n, quotes as \\", tabs as \\t, backslashes as \\\\).
- Do NOT include raw newlines or unescaped quotes inside JSON string values.
- Keep string values concise. Avoid very long paragraphs in a single string value.
- Double-check your JSON output is valid before responding.`;

          logger.info('🔄 Retrying after MALFORMED_FUNCTION_CALL with temperature=0 + JSON fix instructions', {
            toolName: forcedToolName,
            attempt,
          });
        } else if (attempt > 1) {
          // Text-only response: Gemini chose to respond with text instead of calling the tool
          promptForAttempt = `${enhancedPrompt}

RETRY: You previously responded with text instead of calling the tool.
You MUST respond ONLY with a function call to "${forcedToolName}". No text response.`;
        }

        // Check estimated wait — if too long, fail fast to trigger fallback
        const estimatedWaitMs = GeminiRateLimiter.getEstimatedWaitMs();
        if (estimatedWaitMs > GeminiRateLimiter.MAX_ACCEPTABLE_WAIT_MS) {
          logger.warn('⚠️ Gemini queue too deep — failing fast for fallback', {
            toolName: forcedToolName,
            estimatedWaitMs,
            maxAcceptableMs: GeminiRateLimiter.MAX_ACCEPTABLE_WAIT_MS,
          });
          const fallbackError = new Error('GEMINI_RATE_LIMITED: Estimated wait exceeds threshold');
          (fallbackError as any).isGeminiRateLimit = true;
          throw fallbackError;
        }

        // Acquire rate limiter slot before each Gemini call
        await GeminiRateLimiter.acquire();

        const result = await geminiModel.generateContent({
          contents: [{ role: 'user', parts: [{ text: promptForAttempt }] }],
          generationConfig: {
            temperature: attemptTemperature,
            maxOutputTokens: maxTokens,
          },
        });

        response = result.response;
        const executionTime = Date.now() - startTime;

        // Get usage metadata
        const usageMetadata = response.usageMetadata;
        const inputTokens = usageMetadata?.promptTokenCount || 0;
        const outputTokens = usageMetadata?.candidatesTokenCount || 0;
        totalTokens += inputTokens + outputTokens;

        // Track cost
        if (workspaceId) {
          await CostTrackingService.logApiCall({
            userId,
            workspaceId,
            apiType: 'tool_execution',
            model,
            endpoint: '/generateContent',
            inputTokens,
            outputTokens,
            executionTimeMs: executionTime,
          });
        }

        // Extract tool calls from response
        const candidate = response.candidates?.[0];
        const finishReason = candidate?.finishReason;
        const parts = candidate?.content?.parts || [];
        const toolCallsFound = parts.filter((part: any) => part.functionCall);

        // Build diagnostics for observability
        const diagnostics = {
          finishReason,
          candidateCount: response.candidates?.length || 0,
          partsCount: parts.length,
          hasTextParts: parts.some((p: any) => p.text),
          hasFunctionParts: parts.some((p: any) => p.functionCall),
        };

        // Track the finish reason for retry strategy
        lastFinishReason = finishReason;

        if (toolCallsFound.length > 0) {
          if (attempt > 1) {
            logger.info('✅ Gemini tool call succeeded on retry', {
              toolName: forcedToolName,
              attempt,
              previousFailure: lastFinishReason === 'MALFORMED_FUNCTION_CALL' ? 'MALFORMED_FUNCTION_CALL' : 'no_tool_call',
            });
          }
          logger.debug('🔍 Gemini response diagnostics (success)', { toolName: forcedToolName, diagnostics });
          break; // Success — exit retry loop
        }

        // No tool calls found — log with specific failure reason
        if (finishReason === 'MALFORMED_FUNCTION_CALL') {
          logger.warn(`⚠️ Gemini MALFORMED_FUNCTION_CALL (attempt ${attempt}/${MAX_ATTEMPTS})`, {
            toolName: forcedToolName,
            diagnostics,
            willRetry: attempt < MAX_ATTEMPTS,
          });
        } else if (attempt < MAX_ATTEMPTS) {
          // Safe to call response.text() only when content has parts
          let responseText: string | undefined;
          try { responseText = response.text()?.substring(0, 200); } catch { /* empty content */ }
          logger.warn(`⚠️ Gemini did not call tool (attempt ${attempt}/${MAX_ATTEMPTS}), retrying...`, {
            toolName: forcedToolName,
            diagnostics,
            responseText,
          });
        }
      }

      // Final check after all attempts
      const finalCandidate = response.candidates?.[0];
      const finalParts = finalCandidate?.content?.parts || [];
      const toolCalls = finalParts.filter((part: any) => part.functionCall);

      if (toolCalls.length === 0) {
        const finalFinishReason = finalCandidate?.finishReason;

        logger.warn('⚠️ Gemini did not call the requested tool after retries', {
          toolName: forcedToolName,
          attempts: MAX_ATTEMPTS,
          lastFinishReason: finalFinishReason,
          isMalformedFunctionCall: finalFinishReason === 'MALFORMED_FUNCTION_CALL',
        });

        const errorMsg = finalFinishReason === 'MALFORMED_FUNCTION_CALL'
          ? `Gemini MALFORMED_FUNCTION_CALL for tool "${forcedToolName}" after ${MAX_ATTEMPTS} attempts`
          : `Gemini did not call tool "${forcedToolName}" after ${MAX_ATTEMPTS} attempts`;

        throw new Error(errorMsg);
      }

      logger.info('✅ Gemini tool call successful', {
        toolCallCount: toolCalls.length,
        toolNames: toolCalls.map(tc => tc.functionCall?.name),
        tokens: totalTokens,
        cost: `$${(totalTokens * 0.000075).toFixed(6)}`, // Gemini 2.0 Flash pricing
      });

      // Execute each tool call
      const toolResults: GeminiToolCallResult[] = [];

      for (const part of toolCalls) {
        const functionCall = part.functionCall!;
        const toolName = functionCall.name;
        const toolArgs = functionCall.args as ToolArgs;

        // Check cancellation
        if (checkCancellation && await checkCancellation()) {
          throw new Error('Task was cancelled during tool execution');
        }

        logger.info(`🔧 Executing tool via Gemini: ${toolName}`, {
          argsPreview: JSON.stringify(toolArgs).substring(0, 200),
        });

        // Execute the tool using ToolExecutionService
        const { ToolExecutionService } = await import('./ToolExecutionService');
        
        // Inject context if provided
        const enhancedArgs = { ...toolArgs };
        if (context) {
          if (context.task) enhancedArgs._injectedTask = context.task;
          if (context.agent) enhancedArgs._injectedAgent = context.agent;
        }

        // 🔧 DYNAMIC TIMEOUT: Complex multi-step tools need more time
        const COMPLEX_TOOLS = [
          'conduct_ai_interview',   // Multi-turn conversation
          'create_ai_survey',       // Multiple respondents
          'conduct_ai_survey',      // Alias
          'analyze_competitors',    // Multi-stage research
          'research_competitors',   // Alias
          'smart_competitor_research', // Advanced competitor research
          'create_landing_page',    // AI HTML generation
        ];
        const isComplexTool = COMPLEX_TOOLS.includes(toolName.toLowerCase());
        const toolTimeout = isComplexTool ? 600000 : 300000; // 10 min or 5 min

        logger.info(`⏱️ Tool timeout set to ${toolTimeout / 60000} minutes`, { toolName, isComplexTool });

        const executionResult = await ToolExecutionService.executeTool(
          toolName,
          enhancedArgs,
          {
            timeout: toolTimeout, // 🔧 Dynamic timeout
            validateInput: true,
            sanitizeOutput: true,
            allowFallback: true,
            checkCancellation,
            // 🔧 FIX: Pass taskContext so landing page tool gets proper workflow context
            taskContext: context?.task ? {
              taskId: context.task.id,
              taskTitle: context.task.title,
              taskDescription: context.task.description,
              projectId: context.task.project?.id,
              projectName: context.task.project?.name,
              workspaceId: context.task.project?.workspace?.id,
              workspaceName: context.task.project?.workspace?.name,
              agentRole: context.agent?.role,
            } : undefined,
          }
        );

        if (executionResult.success) {
          toolResults.push({
            toolName,
            toolArgs,
            toolResult: executionResult.data,
            alreadyExecuted: true,
            tokensUsed: totalTokens,
            provider: 'gemini',
          });
        } else {
          const isCancellation = executionResult.error?.includes('cancelled');
          if (isCancellation) {
            logger.warn('🛑 Tool execution aborted via Gemini — task was cancelled', { toolName });
          } else {
            logger.error('❌ Tool execution failed via Gemini', {
              toolName,
              error: executionResult.error,
            });
          }
          throw new Error(`Tool "${toolName}" execution failed: ${executionResult.error}`);
        }
      }

      return toolResults;

    } catch (error) {
      // Detect Gemini rate limit errors and mark for DeepSeek/OpenAI fallback
      const isGeminiRateLimit = RateLimitHandler.isRateLimitError(error) ||
        (error instanceof Error && (
          error.message.toLowerCase().includes('resource exhausted') ||
          error.message.toLowerCase().includes('resource_exhausted')
        ));

      if (isGeminiRateLimit) {
        const retryAfterMs = this.extractRetryAfter(error);
        GeminiRateLimiter.reportRateLimit(retryAfterMs);
        logger.warn('⚠️ Gemini rate limited — marking for DeepSeek fallback (OpenAI reserved for web search)', {
          toolName: forcedToolName,
          retryAfterMs,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        const fallbackError = new Error(
          `GEMINI_RATE_LIMITED: ${error instanceof Error ? error.message : 'Unknown error'}`
        );
        (fallbackError as any).isGeminiRateLimit = true;
        throw fallbackError;
      }

      // 🛑 Cancellation is expected behavior — re-throw without ERROR logging
      const isCancellation = error instanceof Error && error.message.includes('cancelled');
      if (isCancellation) {
        logger.warn('🛑 Gemini tool execution aborted — task was cancelled', { toolName: forcedToolName });
        throw error;
      }

      logger.error('❌ Gemini tool execution failed', {
        toolName: forcedToolName,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Run with structured output (responseSchema) instead of function calling.
   * Completely bypasses Gemini's function calling code path — eliminates
   * MALFORMED_FUNCTION_CALL for tools that produce large text content.
   *
   * Uses responseMimeType: 'application/json' + responseSchema to get
   * structured JSON output directly from Gemini, then executes the tool.
   */
  private static async runWithStructuredOutput(
    systemPrompt: string,
    userMessage: string,
    tools: ChatCompletionTool[],
    forcedToolName: string,
    options: GeminiToolOptions & { model: string; temperature: number; maxTokens: number },
    userId?: string,
    workspaceId?: string,
    context?: { task?: any; agent?: any }
  ): Promise<GeminiToolCallResult[]> {
    const { model, temperature, checkCancellation } = options;

    // Find the tool's schema
    const toolDef = tools.find(t => t.function.name === forcedToolName);
    if (!toolDef) {
      throw new Error(`Tool "${forcedToolName}" not found in available tools`);
    }

    // Build responseSchema from tool parameters
    // Deep clone + clean for Gemini compatibility
    const responseSchema = JSON.parse(JSON.stringify(toolDef.function.parameters));
    this.removeAdditionalProperties(responseSchema);

    // Structured output needs higher maxOutputTokens — professional documents
    // need 1500-3000+ words which is 6000-12000+ tokens
    const maxOutputTokens = 8192;

    // Build prompt (no function-calling instructions needed — we want JSON output)
    const prompt = `${systemPrompt}

You are generating a structured JSON document. Your response MUST be valid JSON matching the schema exactly.

REQUIREMENTS:
- Output ONLY valid JSON — no markdown, no code blocks, no explanation text.
- All string values must be properly JSON-escaped (newlines as \\n, quotes as \\", backslashes as \\\\).
- The "content" field should contain comprehensive Markdown content (1500+ words for professional documents).
- Provide at least 5 section headings and matching section contents.
- Include actionable items and key takeaways.

Task: ${userMessage}`;

    const startTime = Date.now();
    const MAX_ATTEMPTS = 3;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      if (attempt > 1 && checkCancellation && await checkCancellation()) {
        throw new Error('Task was cancelled during Gemini structured output retry');
      }

      // Check estimated wait
      const estimatedWaitMs = GeminiRateLimiter.getEstimatedWaitMs();
      if (estimatedWaitMs > GeminiRateLimiter.MAX_ACCEPTABLE_WAIT_MS) {
        const fallbackError = new Error('GEMINI_RATE_LIMITED: Estimated wait exceeds threshold');
        (fallbackError as any).isGeminiRateLimit = true;
        throw fallbackError;
      }

      await GeminiRateLimiter.acquire();

      try {
        const geminiModel = genAI.getGenerativeModel({ model });

        const result = await geminiModel.generateContent({
          contents: [{ role: 'user', parts: [{ text: attempt === 1 ? prompt : `${prompt}\n\nRETRY: Previous attempt produced invalid JSON. Output ONLY valid JSON.` }] }],
          generationConfig: {
            temperature,
            maxOutputTokens,
            responseMimeType: 'application/json',
            responseSchema,
          } as any, // responseSchema type not in older SDK types
        });

        const response = result.response;
        const executionTime = Date.now() - startTime;

        // Track usage
        const usageMetadata = response.usageMetadata;
        const inputTokens = usageMetadata?.promptTokenCount || 0;
        const outputTokens = usageMetadata?.candidatesTokenCount || 0;

        if (workspaceId) {
          await CostTrackingService.logApiCall({
            userId,
            workspaceId,
            apiType: 'tool_execution',
            model,
            endpoint: '/generateContent',
            inputTokens,
            outputTokens,
            executionTimeMs: executionTime,
          });
        }

        // Parse JSON from response text
        let responseText: string;
        try {
          responseText = response.text();
        } catch {
          logger.warn(`⚠️ Gemini structured output returned empty content (attempt ${attempt}/${MAX_ATTEMPTS})`);
          if (attempt < MAX_ATTEMPTS) continue;
          throw new Error(`Gemini structured output returned empty content after ${MAX_ATTEMPTS} attempts`);
        }

        let toolArgs: any;
        try {
          toolArgs = JSON.parse(responseText);
        } catch (parseError) {
          // Try JSONRepair
          logger.warn(`⚠️ Gemini structured output JSON parse failed (attempt ${attempt}/${MAX_ATTEMPTS})`, {
            preview: responseText.substring(0, 200),
          });
          try {
            const { JSONRepair } = await import('../utils/jsonRepair');
            const repairResult = JSONRepair.repairAndParse(responseText);
            if (repairResult.success) {
              toolArgs = repairResult.data;
              logger.info('✅ JSONRepair recovered structured output');
            } else {
              if (attempt < MAX_ATTEMPTS) continue;
              throw new Error(`Gemini structured output JSON parse + repair failed after ${MAX_ATTEMPTS} attempts`);
            }
          } catch {
            if (attempt < MAX_ATTEMPTS) continue;
            throw new Error(`Gemini structured output JSON parse failed after ${MAX_ATTEMPTS} attempts`);
          }
        }

        logger.info('✅ Gemini structured output successful', {
          toolName: forcedToolName,
          attempt,
          tokens: inputTokens + outputTokens,
          outputLength: responseText.length,
          hasTitle: !!toolArgs.title,
          hasContent: !!(toolArgs.content),
          sectionCount: toolArgs.sectionHeadings?.length || 0,
        });

        // Check cancellation before tool execution
        if (checkCancellation && await checkCancellation()) {
          throw new Error('Task was cancelled during tool execution');
        }

        // Execute the tool with parsed args
        const { ToolExecutionService } = await import('./ToolExecutionService');
        const enhancedArgs = { ...toolArgs };
        if (context) {
          if (context.task) enhancedArgs._injectedTask = context.task;
          if (context.agent) enhancedArgs._injectedAgent = context.agent;
        }

        const executionResult = await ToolExecutionService.executeTool(
          forcedToolName,
          enhancedArgs,
          {
            timeout: 300000,
            validateInput: true,
            sanitizeOutput: true,
            allowFallback: true,
            checkCancellation,
            taskContext: context?.task ? {
              taskId: context.task.id,
              taskTitle: context.task.title,
              taskDescription: context.task.description,
              projectId: context.task.project?.id,
              projectName: context.task.project?.name,
              workspaceId: context.task.project?.workspace?.id,
              workspaceName: context.task.project?.workspace?.name,
              agentRole: context.agent?.role,
            } : undefined,
          }
        );

        if (executionResult.success) {
          return [{
            toolName: forcedToolName,
            toolArgs,
            toolResult: executionResult.data,
            alreadyExecuted: true,
            tokensUsed: inputTokens + outputTokens,
            provider: 'gemini',
          }];
        } else {
          throw new Error(`Tool "${forcedToolName}" execution failed: ${executionResult.error}`);
        }

      } catch (error) {
        // Rate limit — propagate for fallback
        const isRateLimit = RateLimitHandler.isRateLimitError(error) ||
          (error instanceof Error && (
            error.message.toLowerCase().includes('resource exhausted') ||
            error.message.toLowerCase().includes('resource_exhausted')
          ));

        if (isRateLimit) {
          const retryAfterMs = this.extractRetryAfter(error);
          GeminiRateLimiter.reportRateLimit(retryAfterMs);
          const fallbackError = new Error(`GEMINI_RATE_LIMITED: ${error instanceof Error ? error.message : 'Unknown'}`);
          (fallbackError as any).isGeminiRateLimit = true;
          throw fallbackError;
        }

        // Cancellation — propagate immediately
        if (error instanceof Error && error.message.includes('cancelled')) {
          throw error;
        }

        // Other errors — retry or propagate
        if (attempt >= MAX_ATTEMPTS) {
          logger.error('❌ Gemini structured output failed after all attempts', {
            toolName: forcedToolName,
            error: error instanceof Error ? error.message : 'Unknown',
          });
          throw error;
        }

        logger.warn(`⚠️ Gemini structured output error (attempt ${attempt}/${MAX_ATTEMPTS}), retrying...`, {
          toolName: forcedToolName,
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    throw new Error(`Gemini structured output failed for "${forcedToolName}" after ${MAX_ATTEMPTS} attempts`);
  }

  /**
   * Extract Retry-After duration from Gemini rate limit errors
   */
  private static extractRetryAfter(error: any): number | undefined {
    // Google AI SDK puts retry info in error.message
    const retryMatch = error?.message?.match(/retry after (\d+)/i);
    if (retryMatch) return parseInt(retryMatch[1]) * 1000;
    // Check for retryDelay in error details
    if (error?.errorDetails) {
      for (const detail of error.errorDetails) {
        if (detail.retryDelay) {
          const seconds = parseInt(detail.retryDelay);
          if (!isNaN(seconds)) return seconds * 1000;
        }
      }
    }
    return undefined;
  }

  /**
   * Convert OpenAI tools format to Gemini format
   */
  static convertToGeminiFormat(tools: ChatCompletionTool[]): GeminiTool[] {
    // Deduplicate tools by function name (Gemini rejects duplicate declarations)
    const seen = new Set<string>();
    const uniqueTools = tools.filter(tool => {
      const name = tool.function.name;
      if (seen.has(name)) return false;
      seen.add(name);
      return true;
    });

    const functionDeclarations = uniqueTools.map(tool => {
      const fn = tool.function;
      // Deep clone parameters to avoid mutating original
      const parameters = JSON.parse(JSON.stringify(fn.parameters));

      // Recursively remove additionalProperties and default which Gemini doesn't support
      // NOTE: We no longer force all properties into required — that overwhelmed Gemini
      // when tools had many optional params (e.g., generate_professional_response has 8 params
      // but only 4 are required). Making all 8 required caused Gemini to return empty responses.
      this.removeAdditionalProperties(parameters);

      // Truncate long descriptions — Gemini's function calling silently fails on
      // descriptions > ~500 chars (e.g., generate_professional_response has 1500+ chars
      // with ✅/❌ examples meant for the agent, not for Gemini's tool config)
      let description = fn.description || '';
      if (description.length > 500) {
        // Keep only the first sentence/paragraph (up to first double newline or 500 chars)
        const firstBreak = description.indexOf('\n\n');
        description = firstBreak > 0 && firstBreak < 500
          ? description.substring(0, firstBreak)
          : description.substring(0, 500);
      }

      // Strip emoji/unicode markers that can confuse Gemini's function parser
      description = description.replace(/[✅❌📝🎯⚠️🆕📌🔧]/g, '').trim();

      return {
        name: fn.name,
        description,
        parameters: parameters,
      };
    });

    return [{
      functionDeclarations,
    }];
  }

  /**
   * Helper: Recursively remove unsupported schema fields for Gemini
   * Gemini throws 400 Bad Request if additionalProperties or default is present.
   * Also removes 'required' from nested array item schemas — Gemini silently
   * fails when array items have required sub-fields demanding complex generation.
   */
  static removeAdditionalProperties(obj: any, depth = 0): void {
    if (!obj || typeof obj !== 'object') return;

    // Remove fields Gemini doesn't support
    if ('additionalProperties' in obj) {
      delete obj.additionalProperties;
    }
    if ('default' in obj) {
      delete obj.default;
    }

    // Remove 'required' from nested schemas (depth > 0 means inside a property/items)
    // Gemini returns empty responses when array items have required sub-fields
    // (e.g., sections[].heading + sections[].content both required = too much to generate)
    if (depth > 0 && 'required' in obj && obj.type === 'object') {
      delete obj.required;
    }

    // Recurse into properties
    for (const key in obj) {
      if (typeof obj[key] === 'object') {
        this.removeAdditionalProperties(obj[key], depth + 1);
      }
    }

    // Handle arrays specifically if needed (though loop above covers objects in array)
    if (Array.isArray(obj)) {
      obj.forEach(item => this.removeAdditionalProperties(item, depth + 1));
    }
  }

  /**
   * Determine optimal model based on tool complexity
   */
  static getOptimalModel(toolName: string): string {
    // Visual/complex tools benefit from Pro
    const proTools = [
      'create_ui_design',
      'create_wireframe',
      'create_slide_deck',
      'create_pitch_deck',
      'create_meta_ads_campaign',
      'create_ad_creative',
    ];

    if (proTools.includes(toolName)) {
      return 'gemini-2.0-flash'; // 1.5-pro unavailable, fallback to 2.0-flash
    }

    // Default: Flash for cost efficiency
    return 'gemini-2.0-flash';
  }
}
