/**
 * Direct OpenAI API Service
 * 
 * Bypasses the OpenAI Agents SDK to use the direct OpenAI API
 * with tool_choice: { type: 'function', function: { name: toolName } }
 * to force tool usage for deliverable tasks.
 * 
 * This is a production-ready solution for ensuring agents always
 * generate structured deliverables using tools by explicitly
 * requiring the first available tool to be called.
 */

import OpenAI from 'openai';
import { logger } from '../config/logger';
import { CostTrackingService } from './CostTrackingService';
import { ErrorFormatter } from '../utils/errorHandling';
import { ToolArgs } from '../types/tools';
import type { ChatCompletionMessageParam, ChatCompletionTool } from 'openai/resources/chat/completions';
import { GlobalSettings } from '../models/GlobalSettings';
import { AppDataSource } from '../config/database';
import { OpenAIAPIWrapper } from './OpenAIAPIWrapper';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// 🔄 DeepSeek client (OpenAI-compatible API) — used as cost-effective fallback for tool calls
// ⚠️ POLICY: OpenAI is reserved for web_search only. DeepSeek is the secondary provider after Gemini.
const deepseekClient = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY || '',
  baseURL: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com',
});

interface DirectAPIOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeout?: number;
  checkCancellation?: () => Promise<boolean>; // ✅ NEW: Cancellation callback
}

interface ToolCallResult {
  toolName: string;
  toolArgs: ToolArgs;
  toolResult: unknown;
  alreadyExecuted?: boolean; // Flag to prevent re-execution by AgentOrchestrator
  tokensUsed?: number; // Total tokens used for this tool call (for tracking)
}

/**
 * 🔧 TASK_TOOL_HINTS: Maps task title/description patterns to recommended tools
 * Used to guide AI tool selection and prevent wrong tool usage
 * Priority: 'critical' = force tool, 'high' = strong recommendation, 'medium' = suggestion
 */
export const TASK_TOOL_HINTS: Array<{ 
  pattern: RegExp; 
  recommendedTools: string[]; 
  avoidTools: string[]; 
  priority: 'critical' | 'high' | 'medium';
  description?: string;
}> = [
  // 🚀 LANDING PAGE / WEBSITE (CRITICAL - must generate deployable HTML)
  { 
    pattern: /landing page|build.*website|create.*website|make.*website|web page|build.*page|create.*page|homepage|build.*site|create.*site|showroom|storefront|portfolio site/i, 
    recommendedTools: ['create_landing_page'],
    avoidTools: ['create_ui_design', 'create_wireframe', 'create_flowchart'],
    priority: 'critical',
    description: 'Website/landing page tasks MUST use create_landing_page for deployable HTML, not UI mockups'
  },
  
  // 🚀 DEPLOYMENT / PUBLISHING (CRITICAL - must actually deploy)
  {
    pattern: /deploy|publish|go live|launch.*site|launch.*website|put online|make live|production deploy/i,
    recommendedTools: ['deploy_to_cloudflare'],
    avoidTools: ['create_landing_page', 'create_ui_design', 'create_flowchart'],
    priority: 'critical',
    description: 'Deployment tasks MUST use deploy_to_cloudflare to actually publish'
  },
  
  // 🆕 META ADS / FACEBOOK ADS / AD CAMPAIGNS (CRITICAL - was causing issues)
  { 
    pattern: /meta ads|facebook ads|instagram ads|ad campaign|advertising campaign|paid media|paid social|social ads|meta campaign/i, 
    recommendedTools: ['create_meta_ads_campaign', 'create_ad_creative', 'competitor_analysis'], 
    avoidTools: ['create_comparison_matrix', 'create_journey_map', 'create_flowchart'],
    priority: 'critical',
    description: 'Ad campaign tasks must use specialized ad tools'
  },
  
  // 🆕 TESTING / QA STRATEGIES  
  {
    pattern: /testing strategy|test plan|qa strategy|quality assurance|test automation|regression test/i,
    recommendedTools: ['create_flowchart', 'generate_professional_response'],
    avoidTools: ['create_journey_map', 'create_wireframe', 'create_persona'],
    priority: 'high',
    description: 'Testing strategies need process flows or professional documents'
  },
  
  // 🆕 A/B TESTING / EXPERIMENTATION
  {
    pattern: /a\/b test|split test|experiment|variant test|multivariate/i,
    recommendedTools: ['create_meta_ads_campaign', 'create_chart', 'generate_professional_response'],
    avoidTools: ['create_journey_map'],
    priority: 'high',
    description: 'A/B testing is typically part of ad campaigns or analytics'
  },
  
  // Analytics/Metrics tasks
  { 
    pattern: /metric|analytics|chart|dashboard|kpi|data visualization|statistics/i, 
    recommendedTools: ['create_chart', 'create_data_visualization'], 
    avoidTools: ['create_journey_map'],
    priority: 'high'
  },
  
  // Architecture tasks
  { 
    pattern: /architecture|technical|system design|erd|database|schema design/i, 
    recommendedTools: ['create_information_architecture', 'create_erd', 'create_flowchart'], 
    avoidTools: ['create_journey_map', 'create_persona'],
    priority: 'high'
  },
  
  // Wireframe/UI tasks
  { 
    pattern: /wireframe|mockup|layout|screen design|ui design|interface design/i, 
    recommendedTools: ['create_wireframe', 'create_ui_design'], 
    avoidTools: ['create_journey_map'],
    priority: 'high'
  },
  
  // Journey/Flow tasks (only when explicitly requested)
  { 
    pattern: /user journey|customer journey|experience map|emotion|touchpoint/i, 
    recommendedTools: ['create_journey_map', 'create_user_flow'], 
    avoidTools: [],
    priority: 'medium'
  },
  
  // Research tasks
  { 
    pattern: /research|interview|survey|usability|user study/i, 
    recommendedTools: ['web_research', 'create_survey', 'create_user_interview'], 
    avoidTools: [],
    priority: 'medium'
  },
  
  // Competitor/Market tasks
  { 
    pattern: /competitor|competitive analysis|market analysis|benchmark/i, 
    recommendedTools: ['competitor_analysis', 'analyze_competitors', 'web_research'], 
    avoidTools: ['create_journey_map'],
    priority: 'high'
  },
  
  // Persona tasks
  { 
    pattern: /persona|user profile|target audience|buyer persona/i, 
    recommendedTools: ['create_persona'], 
    avoidTools: [],
    priority: 'high'
  },
  
  // 🆕 PROCESS FLOW / WORKFLOW
  {
    pattern: /process flow|workflow|business process|decision flow|approval flow/i,
    recommendedTools: ['create_flowchart'],
    avoidTools: ['create_journey_map', 'create_wireframe'],
    priority: 'high'
  },
];

/**
 * 🎯 Get tool hints for a task based on title AND description patterns
 * Returns priority level for enforcement decisions
 */
export function getToolHintsForTask(
  taskTitle: string, 
  taskDescription?: string
): { 
  recommendedTools: string[]; 
  avoidTools: string[]; 
  priority: 'critical' | 'high' | 'medium' | 'none';
  matchedPattern?: string;
} {
  const combinedText = taskDescription 
    ? `${taskTitle} ${taskDescription}` 
    : taskTitle;
  
  // Check all patterns and return the highest priority match
  let bestMatch: typeof TASK_TOOL_HINTS[0] | null = null;
  const priorityOrder = { critical: 3, high: 2, medium: 1 };
  
  for (const hint of TASK_TOOL_HINTS) {
    if (hint.pattern.test(combinedText)) {
      if (!bestMatch || priorityOrder[hint.priority] > priorityOrder[bestMatch.priority]) {
        bestMatch = hint;
      }
    }
  }
  
  if (bestMatch) {
    return { 
      recommendedTools: bestMatch.recommendedTools, 
      avoidTools: bestMatch.avoidTools,
      priority: bestMatch.priority,
      matchedPattern: bestMatch.description || bestMatch.pattern.source
    };
  }
  
  return { recommendedTools: [], avoidTools: [], priority: 'none' };
}

/**
 * Execute a task with forced tool usage using direct OpenAI API
 */
export class DirectOpenAIService {
  /**
   * Simple chat completion without tools
   * Used by background agents for basic text generation
   * ✅ NOW WITH COST TRACKING
   */
  static async generateChatCompletion(params: {
    messages: Array<{ role: string; content: string }>;
    model?: string;
    temperature?: number;
    max_tokens?: number;
    // ✅ NEW: Tracking params
    userId?: string;
    workspaceId?: string;
    agentId?: string;
    taskId?: string;
  }): Promise<{ 
    content: string; 
    usage: { 
      prompt_tokens: number;
      completion_tokens: number;
      total_tokens: number;
    } 
  }> {
    // ✅ HYBRID SUPPORT: If no model specified, check GlobalSettings
    let selectedModel = params.model;
    
    if (!selectedModel) {
      try {
        const settingsRepo = AppDataSource.getRepository(GlobalSettings);
        const settings = await settingsRepo.findOne({ where: {} });
        
        if (settings) {
          switch (settings.aiModelStrategy) {
            case 'hybrid':
              selectedModel = 'gpt-4o-mini'; // Balanced default
              break;
            case 'deepseek_preferred':
              selectedModel = 'deepseek-chat'; // Cost-effective default
              break;
            default:
              selectedModel = 'gpt-4o-mini'; // Safe default
          }
        } else {
          selectedModel = 'gpt-4o-mini'; // Fallback
        }
      } catch (error) {
        logger.warn('Failed to load GlobalSettings, using default model', { error });
        selectedModel = 'gpt-4o-mini';
      }
    }
    
    // Smart default: 800 tokens (optimized from 1000)
    const { messages, temperature = 0.7, max_tokens = 800, userId, workspaceId, agentId, taskId } = params;

    const startTime = Date.now();

    try {
      // ✅ HYBRID SUPPORT: Route to DeepSeek or OpenAI
      let response;
      let actualModel = selectedModel;
      
      if (selectedModel === 'deepseek-chat') {
        // Use DeepSeek for cost savings
        const { DeepSeekClient } = await import('./DeepSeekClient');
        const deepseekResponse = await DeepSeekClient.createChatCompletion({
          messages: messages as any,
          temperature,
          max_tokens,
        });
        
        // Convert DeepSeek response to OpenAI format
        response = {
          choices: [{
            message: {
              content: deepseekResponse.content,
            },
          }],
          usage: deepseekResponse.usage,
        };
        actualModel = deepseekResponse.model;
        
        logger.info('💰 Used DeepSeek for chat completion', {
          model: actualModel,
          inputTokens: deepseekResponse.usage.prompt_tokens,
          outputTokens: deepseekResponse.usage.completion_tokens,
        });
      } else {
        // Use OpenAI
        response = await openai.chat.completions.create({
          model: selectedModel,
          messages: messages as ChatCompletionMessageParam[],
          temperature,
          max_tokens,
        });
      }

      // ✅ CRITICAL FIX: Track cost with actual model used
      if (workspaceId) {
        await CostTrackingService.logApiCall({
          userId,
          workspaceId,
          agentId,
          taskId,
          apiType: 'chat_completion',
          model: actualModel, // ✅ Use actual model (could be DeepSeek or OpenAI)
          endpoint: '/chat/completions',
          inputTokens: response.usage?.prompt_tokens || 0,
          outputTokens: response.usage?.completion_tokens || 0,
          executionTimeMs: Date.now() - startTime,
        });
      }

      return {
        content: response.choices[0]?.message?.content || '',
        usage: {
          prompt_tokens: response.usage?.prompt_tokens || 0,
          completion_tokens: response.usage?.completion_tokens || 0,
          total_tokens: response.usage?.total_tokens || 0,
        },
      };
    } catch (error: unknown) {
      logger.error('OpenAI API error in generateChatCompletion', ErrorFormatter.toLogFormat(error));
      throw error;
    }
  }

  /**
   * Determine optimal max_tokens based on task type
   * Reduces unnecessary output tokens while maintaining quality
   */
  private static getOptimalMaxTokens(userMessage: string): number {
    const taskLower = userMessage.toLowerCase();
    
    // ✅ FIX: Increased limits to prevent JSON truncation
    
    // Visual/diagram tasks = shorter text response needed
    if (taskLower.match(/wireframe|mockup|diagram|flowchart|user flow|mind map|journey map/i)) {
      return 1500; // ~%60 reduction
    }
    
    // Research tasks = longer output needed
    if (taskLower.match(/interview|survey|research|analysis|report|comprehensive/i)) {
      return 4000; // ⬆️ Increased from 3000
    }
    
    // Data/chart tasks = short output
    if (taskLower.match(/chart|graph|visualize|data|metric/i)) {
      return 1200; // ~%70 reduction
    }
    
    // Default: balanced reduction
    return 3000; // ⬆️ Increased from 2000
  }

  /**
   * Run agent with forced tool usage
   * 
   * @param systemPrompt - Agent's system instructions
   * @param userMessage - Task description
   * @param tools - Available tools (OpenAI format)
   * @param options - API options
   * @returns Tool call results
   */
  static async runWithForcedTools(
    systemPrompt: string,
    userMessage: string,
    tools: ChatCompletionTool[],
    options: DirectAPIOptions = {},
    userId?: string,
    workspaceId?: string,
    requiredTool?: string | null, // ✅ PRODUCTION FIX: Explicit tool requirement
    context?: { task?: any; agent?: any } // ✅ NEW: Inject context for tools like create_wireframe
  ): Promise<ToolCallResult[]> {
    // DEBUG LOGGING
    if (requiredTool === 'create_wireframe') {
      logger.info('🐛 DEBUG: runWithForcedTools context check', { 
        hasContext: !!context,
        hasTask: !!context?.task,
        hasAgent: !!context?.agent,
        taskId: context?.task?.id,
        agentId: context?.agent?.id
      });
    }
    // Use smart max_tokens if not explicitly provided
    const smartMaxTokens = options.maxTokens || this.getOptimalMaxTokens(userMessage);
    
    let {
      model = 'gpt-4o-mini', // 🔥 FIX: Default to gpt-4o-mini (supports web_search, cheaper than gpt-4-turbo)
      temperature: tempOption = 0.7,
      maxTokens = smartMaxTokens,
      timeout = 120000, // 2 minutes
      checkCancellation, // ✅ NEW
    } = options;

    // 🔥 NOTE: DirectOpenAIService is ONLY used for TOOL FORCING
    // Tool forcing with function_call requires OpenAI's Chat Completions API
    // Gemini and DeepSeek don't support tool_choice with forced function names
    // 
    // For NON-TOOL tasks, use UnifiedAIService which routes to Gemini/DeepSeek for cost savings
    // This service is specifically for tasks that MUST use a specific tool (deliverables)
    const originalModel = model;
    if (model.includes('gemini') || model.includes('deepseek')) {
      // Map to OpenAI equivalent based on model tier
      if (model.includes('pro') || model.includes('reasoner')) {
        model = 'gpt-4o'; // Pro/reasoning models → GPT-4o
      } else {
        model = 'gpt-4o-mini'; // Flash/chat models → GPT-4o-mini (cost-effective)
      }
      logger.info('🔄 Tool forcing requires OpenAI - routing non-OpenAI model', {
        requestedModel: originalModel,
        usingModel: model,
        reason: 'OpenAI tool_choice is required for forced tool execution (deliverables)',
        note: 'Non-deliverable tasks use Gemini/DeepSeek via UnifiedAIService',
      });
    }

    // Ensure temperature is a number (database might store as string)
    const temperature = typeof tempOption === 'string' ? parseFloat(tempOption) : tempOption;

    // 🔥 SANITIZATION: Filter out malformed tools to prevent OpenAI 400 errors
    // Error observed: "400 Missing required parameter: 'tools[1].function.name'"
    const validTools = tools.filter(t => t.function?.name && t.function.name.trim() !== '');
    
    if (validTools.length !== tools.length) {
      logger.warn('⚠️ Filtered out malformed tools', {
        originalCount: tools.length,
        validCount: validTools.length,
        invalidTools: tools.filter(t => !t.function?.name).map(t => JSON.stringify(t))
      });
      // Replace tools with sanitized version
      tools = validTools;
    }

    logger.info('🚀 Starting forced tool execution via OpenAI API', {
      model,
      originalModel: originalModel !== model ? originalModel : undefined,
      toolCount: tools.length,
      toolNames: tools.map(t => t.function.name),
    });

    // 🛑 Check cancellation before starting
    if (checkCancellation && await checkCancellation()) {
      logger.warn('⚠️ Task cancelled before execution started', { 
        model, 
        toolCount: tools.length 
      });
      throw new Error('Task was cancelled before execution started');
    }

    try {
      // Validate tools array
      if (!tools || tools.length === 0) {
        throw new Error('No tools provided for forced tool usage');
      }

      // 🔧 PRODUCTION FIX: Validate and auto-fix tool schemas BEFORE sending to OpenAI
      // This prevents 400 errors like "Missing 'primaryColor' in required"
      const schemaValidation = OpenAIAPIWrapper.validateToolSchemas(tools);
      if (!schemaValidation.valid) {
        logger.debug('Tool schema validation failed, attempting auto-fix', {
          errors: schemaValidation.errors,
          toolNames: tools.map(t => t.function.name),
        });

        const { tools: fixedTools, fixes } = OpenAIAPIWrapper.autoFixToolSchemas(tools);
        if (fixes.length > 0) {
          logger.info(`Auto-fixed ${fixes.length} tool schema fields for ${tools.map(t => t.function.name).length} tools`);
          tools = fixedTools;
        }
        
        // Re-validate after fix
        const revalidation = OpenAIAPIWrapper.validateToolSchemas(tools);
        if (!revalidation.valid) {
          const criticalErrors = revalidation.errors.filter(e => e.severity === 'error');
          logger.error('❌ Tool schema validation still failed after auto-fix', {
            errors: criticalErrors,
          });
          throw new Error(
            `Invalid tool schema(s): ${criticalErrors.map(e => `${e.toolName}.${e.field}: ${e.message}`).join('; ')}`
          );
        }
      }

      // ✅ PROFESSIONAL FIX: If explicit requiredTool provided, search ALL tools first
      let forcedTool: ChatCompletionTool | undefined;
      if (requiredTool) {
        // Search in ALL tools, not just deliverable tools
        forcedTool = tools.find(t => t.function?.name && t.function.name.toLowerCase() === requiredTool.toLowerCase());
        
        if (forcedTool) {
          logger.info('✅ Using explicit requiredTool from ALL tools', {
            toolName: forcedTool.function.name,
            reason: 'Explicit task.requiredTool field (AI-detected)',
            isDeliverableTool: this.isDeliverableTool(forcedTool.function.name),
          });
        } else {
          // ⚠️ GRACEFUL FALLBACK: Required tool was set but not available
          // This happens when ProductAnalysisService suggests generic tool names like "project_management"
          // Instead of failing, log warning and proceed to semantic selection
          logger.warn('⚠️ RequiredTool not in available tools - falling back to semantic selection', {
            requiredTool,
            availableTools: tools.map(t => t.function.name).slice(0, 10),
            suggestion: 'ProductAnalysisService may need to use valid tool names',
            willUseSemantic: true,
          });
          // Don't throw - let semantic selection handle it below
          // The forcedTool remains undefined, triggering semantic selection
        }
      }
      
      // Fallback: If no requiredTool or not found, select from deliverable tools
      if (!forcedTool) {
      // Filter to only deliverable-creating tools
      const deliverableTools = tools.filter(tool => 
        tool.function?.name && this.isDeliverableTool(tool.function.name)
      );

      if (deliverableTools.length === 0) {
        logger.warn('⚠️ No deliverable-creating tools available, falling back to SDK', {
          availableTools: tools.map(t => t.function.name),
        });
        throw new Error('No deliverable tools available for forced usage');
      }

        // 🧠 NEW: Use AI-powered semantic tool selection instead of keywords
        logger.info('🧠 Starting semantic tool selection (no requiredTool provided)', {
          userMessagePreview: userMessage.substring(0, 100),
          deliverableToolCount: deliverableTools.length,
          deliverableToolNames: deliverableTools.map(t => t.function.name),
        });
        
        try {
          const { SemanticToolSelector } = await import('./SemanticToolSelector');
          const selectionResult = await SemanticToolSelector.selectTool(
            userMessage.substring(0, 500), // Task title/description
            undefined,
            deliverableTools
          );
          
          logger.info('🧠 Semantic selection result received', {
            selectedTool: selectionResult.selectedTool,
            confidence: selectionResult.confidence,
            reasoning: selectionResult.reasoning.substring(0, 150),
          });
          
          forcedTool = deliverableTools.find(t => t.function.name === selectionResult.selectedTool);
          
          if (forcedTool) {
            logger.info('🧠 Selected deliverable tool by AI semantic analysis', {
              toolName: forcedTool.function.name,
              confidence: selectionResult.confidence,
              reasoning: selectionResult.reasoning.substring(0, 100),
            });
          } else {
            // Fallback to keyword matching if AI selection fails
            logger.warn('⚠️ Semantic selection returned tool not in deliverableTools', {
              selectedTool: selectionResult.selectedTool,
              availableTools: deliverableTools.map(t => t.function.name),
            });
        forcedTool = this.selectBestDeliverableTool(deliverableTools, userMessage);
            logger.info('📌 Fallback: Selected deliverable tool by keywords', {
            toolName: forcedTool.function.name,
              reason: 'AI selection returned invalid tool',
            });
          }
        } catch (semanticError) {
          // Fallback to keyword matching if semantic selection fails
          logger.warn('⚠️ Semantic tool selection failed, using keyword fallback', {
            error: semanticError instanceof Error ? semanticError.message : 'Unknown error',
          });
          forcedTool = this.selectBestDeliverableTool(deliverableTools, userMessage);
          logger.info('📌 Fallback: Selected deliverable tool by keywords', {
            toolName: forcedTool.function.name,
            reason: 'Keyword match (semantic failed)',
        });
        }
      }

      // 🚀 COST OPTIMIZATION: Route non-OpenAI tools to Gemini → DeepSeek → OpenAI (last resort)
      // ⚠️ POLICY: OpenAI is reserved for web_search only. Fallback chain: Gemini → DeepSeek → OpenAI
      const { GeminiToolService, OPENAI_ONLY_TOOLS } = await import('./GeminiToolService');
      const { GeminiRateLimiter } = await import('../framework/aiOrchestra/GeminiRateLimiter');
      const isOpenAIOnlyTool = OPENAI_ONLY_TOOLS.includes(forcedTool.function.name);

      if (!isOpenAIOnlyTool) {
        // 🏆 PRIMARY: Try Gemini (cost-effective, ~70% savings)
        const geminiWaitMs = GeminiRateLimiter.getEstimatedWaitMs();
        if (geminiWaitMs <= GeminiRateLimiter.MAX_ACCEPTABLE_WAIT_MS) {
          logger.info('💰 Routing to Gemini for cost savings', {
            toolName: forcedTool.function.name,
            reason: 'Tool not in OPENAI_ONLY_TOOLS list',
            estimatedSavings: '70%',
            estimatedWaitMs: geminiWaitMs,
          });

          try {
            const geminiModel = GeminiToolService.getOptimalModel(forcedTool.function.name);

            const geminiResults = await GeminiToolService.runWithForcedTools(
              systemPrompt,
              userMessage,
              tools,
              forcedTool.function.name,
              {
                model: geminiModel,
                temperature: temperature,
                maxTokens: maxTokens,
                timeout,
                checkCancellation,
              },
              userId,
              workspaceId,
              context
            );

            logger.info('✅ Gemini tool execution successful', {
              toolName: forcedTool.function.name,
              resultCount: geminiResults.length,
              provider: 'gemini',
            });

            return geminiResults;

          } catch (geminiError) {
            if (geminiError instanceof Error && geminiError.message.includes('cancelled')) {
              throw geminiError;
            }
            logger.warn('⚠️ Gemini tool execution failed, trying DeepSeek next', {
              toolName: forcedTool.function.name,
              error: geminiError instanceof Error ? geminiError.message : 'Unknown error',
            });
          }
        } else {
          logger.warn('⚡ Gemini estimated wait too high — skipping to DeepSeek', {
            toolName: forcedTool.function.name,
            estimatedWaitMs: geminiWaitMs,
            maxAcceptableMs: GeminiRateLimiter.MAX_ACCEPTABLE_WAIT_MS,
            stats: GeminiRateLimiter.getStats(),
          });
        }

        // 🔄 SECONDARY: Try DeepSeek (cost-effective, OpenAI-compatible API with tool_choice)
        if (process.env.DEEPSEEK_API_KEY) {
          try {
            logger.info('🔄 Trying DeepSeek for tool execution (cost-effective fallback)', {
              toolName: forcedTool.function.name,
              model: 'deepseek-chat',
            });

            const dsStartTime = Date.now();

            const dsCompletion = await deepseekClient.chat.completions.create(
              {
                model: 'deepseek-chat',
                messages: [
                  { role: 'system', content: systemPrompt },
                  { role: 'user', content: `${userMessage}\n\n📌 You MUST call the "${forcedTool.function.name}" tool to complete this task. Do NOT respond with text only.` },
                ],
                tools,
                tool_choice: {
                  type: 'function',
                  function: { name: forcedTool.function.name },
                },
                temperature,
                max_tokens: maxTokens,
              },
              { timeout }
            );

            const dsToolCalls = dsCompletion.choices[0]?.message?.tool_calls || [];

            if (dsToolCalls.length === 0) {
              throw new Error(`DeepSeek did not call tool "${forcedTool.function.name}"`);
            }

            const dsTotalTokens = dsCompletion.usage?.total_tokens || 0;

            // Track cost
            if (userId && workspaceId) {
              await CostTrackingService.logApiCall({
                userId,
                workspaceId,
                endpoint: '/chat/completions',
                apiType: 'tool_execution',
                model: 'deepseek-chat',
                inputTokens: dsCompletion.usage?.prompt_tokens || 0,
                outputTokens: dsCompletion.usage?.completion_tokens || 0,
                executionTimeMs: Date.now() - dsStartTime,
              });
            }

            // Execute each tool call via ToolExecutionService
            const dsToolResults: ToolCallResult[] = [];

            for (const toolCall of dsToolCalls) {
              if (checkCancellation && await checkCancellation()) {
                throw new Error('Task was cancelled during DeepSeek tool execution');
              }

              const toolName = toolCall.function.name;
              let toolArgs: any;

              try {
                toolArgs = JSON.parse(toolCall.function.arguments);
              } catch (parseError) {
                const { JSONRepair } = await import('../utils/jsonRepair');
                const repairResult = JSONRepair.repairAndParse(toolCall.function.arguments);
                if (!repairResult.success) {
                  throw new Error(`Failed to parse DeepSeek tool args for ${toolName}`);
                }
                toolArgs = repairResult.data;
              }

              logger.info(`🔧 Executing tool via DeepSeek: ${toolName}`, {
                argsPreview: JSON.stringify(toolArgs).substring(0, 200),
              });

              const { ToolExecutionService } = await import('./ToolExecutionService');
              const toolTimeout = this.calculateToolTimeout(toolName, toolArgs);

              const executionResult = await ToolExecutionService.executeTool(
                toolName,
                toolArgs,
                {
                  timeout: toolTimeout,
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
                    workspaceId: context.task.project?.workspace?.id || workspaceId,
                    workspaceName: context.task.project?.workspace?.name,
                    agentRole: context.agent?.role,
                    projectKnowledge: context.task.project?.projectKnowledge,
                    project: context.task.project,
                  } : undefined,
                }
              );

              if (executionResult.success) {
                dsToolResults.push({
                  toolName,
                  toolArgs,
                  toolResult: executionResult.data,
                  alreadyExecuted: true,
                  tokensUsed: dsTotalTokens,
                });
              } else {
                throw new Error(`Tool "${toolName}" execution failed via DeepSeek: ${executionResult.error}`);
              }
            }

            logger.info('✅ DeepSeek tool execution successful', {
              toolName: forcedTool.function.name,
              resultCount: dsToolResults.length,
              provider: 'deepseek',
            });

            return dsToolResults;

          } catch (deepseekError) {
            if (deepseekError instanceof Error && deepseekError.message.includes('cancelled')) {
              throw deepseekError;
            }
            logger.warn('⚠️ DeepSeek tool execution failed, falling back to OpenAI as last resort', {
              toolName: forcedTool.function.name,
              error: deepseekError instanceof Error ? deepseekError.message : 'Unknown error',
            });
          }
        }

        // 🔒 LAST RESORT: OpenAI (Gemini + DeepSeek both failed or unavailable)
        logger.warn('⚠️ Gemini + DeepSeek unavailable — using OpenAI as last resort for tool execution', {
          toolName: forcedTool.function.name,
        });
      } else {
        // OPENAI_ONLY tools (web_search, research_competitors, analyze_competitor)
        logger.info('🔒 Using OpenAI for hosted/web-search tool', {
          toolName: forcedTool.function.name,
          reason: 'Tool requires OpenAI-hosted features (web search)',
        });
      }

      // 🔥 FIX: For web_search tool, add explicit instruction to include URLs in markdown format
      const isWebSearch = forcedTool.function.name === 'web_search';
      const enhancedSystemPrompt = isWebSearch
        ? `${systemPrompt}\n\n📌 CRITICAL WEB SEARCH CITATION RULES:
1. ALWAYS include ALL source URLs you found in your final response
2. Format EVERY source as a markdown link: [Source Title](https://example.com)
3. List sources at the end under a "## Sources" heading
4. MINIMUM 5 sources required - include every URL you accessed
5. Users CANNOT see search results - only YOUR response with citations
6. Example format:
   Based on my research, [Replika](https://replika.ai) is a leading AI companion app...
   
   ## Sources
   - [Replika - AI Companion](https://replika.ai)
   - [Character.AI Platform](https://character.ai)
   - [Article: Top AI Apps 2024](https://example.com/ai-apps)

FAILURE TO INCLUDE SOURCES = INCOMPLETE RESEARCH`
        : systemPrompt;

      const messages: ChatCompletionMessageParam[] = [
        {
          role: 'system',
          content: enhancedSystemPrompt,
        },
        {
          role: 'user',
          content: userMessage,
        },
      ];
      
      logger.info('🔧 Tool selected for execution', {
        toolName: forcedTool.function.name,
        totalTools: tools.length,
        wasExplicitlyRequired: !!requiredTool,
      });

      // 🛑 Check cancellation before API call
      if (checkCancellation && await checkCancellation()) {
        throw new Error('Task was cancelled before OpenAI API call');
      }
      
      const startTime = Date.now();
      
      // ✅ AbortController for cancellation
      const controller = new AbortController();
      let cancellationInterval: NodeJS.Timeout | null = null;
      
      if (checkCancellation) {
        cancellationInterval = setInterval(async () => {
          if (await checkCancellation!()) {
            logger.warn('🛑 Aborting OpenAI request due to cancellation');
            controller.abort();
            if (cancellationInterval) clearInterval(cancellationInterval);
          }
        }, 1000); // Check every second
      }

      let completion;
      try {
        completion = await openai.chat.completions.create(
          {
            model,
            messages,
            tools,
            tool_choice: {
              type: 'function',
              function: { name: forcedTool.function.name }
            }, // 🔥 Force specific tool to be called
            temperature,
            max_tokens: maxTokens,
          },
          {
            timeout,
            signal: controller.signal
          }
        );
      } finally {
        if (cancellationInterval) clearInterval(cancellationInterval);
      }
      const executionTime = Date.now() - startTime;

      // 💰 TOKEN TRACKING: Accumulate tokens from all API calls
      let totalTokensUsed = (completion.usage?.total_tokens || 0);

      if (!completion.choices || completion.choices.length === 0) {
        throw new Error('OpenAI returned empty choices — possible content filter or overload');
      }
      const responseMessage = completion.choices[0].message;
      const toolCalls = responseMessage.tool_calls || [];
      const toolNames = toolCalls.map(tc => tc.function.name);
      const hasWebSearch = toolNames.includes('web_search');

      // Track cost with tool call info for accurate web_search pricing
      if (userId && workspaceId) {
        await CostTrackingService.logApiCall({
          userId,
          workspaceId,
          endpoint: '/chat/completions',
          apiType: 'chat_completion',
          model,
          inputTokens: completion.usage?.prompt_tokens || 0,
          outputTokens: completion.usage?.completion_tokens || 0,
          executionTimeMs: executionTime,
          // Tool call tracking for accurate pricing
          toolCallCount: hasWebSearch ? toolCalls.filter(tc => tc.function.name === 'web_search').length : 0,
          toolNames,
          isWebSearch: hasWebSearch,
        });
      }

      // Check if tools were called
      if (!responseMessage.tool_calls || responseMessage.tool_calls.length === 0) {
        // 🛡️ GRACEFUL FALLBACK: All providers failed to call the tool.
        // Instead of blocking the workflow, execute the tool directly with args from the user prompt.
        logger.warn('⚠️ All providers failed to call tool — attempting direct execution fallback', {
          toolName: forcedTool.function.name,
          hasContent: !!responseMessage.content,
        });

        try {
          const { ToolExecutionService } = await import('./ToolExecutionService');
          const fallbackArgs = this.extractFallbackArgs(forcedTool, userMessage, responseMessage.content || '');
          const fallbackResult = await ToolExecutionService.executeTool(
            forcedTool.function.name,
            fallbackArgs,
            {
              timeout: this.calculateToolTimeout(forcedTool.function.name, fallbackArgs),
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
                workspaceId: context.task.project?.workspace?.id || workspaceId,
                workspaceName: context.task.project?.workspace?.name,
                agentRole: context.agent?.role,
                projectKnowledge: context.task.project?.projectKnowledge,
                project: context.task.project,
              } : undefined,
            }
          );

          if (!fallbackResult.success) {
            throw new Error(`Direct tool execution returned failure: ${fallbackResult.error || 'Unknown'}`);
          }

          logger.info('✅ Direct tool execution fallback succeeded', {
            toolName: forcedTool.function.name,
          });

          return [{
            toolName: forcedTool.function.name,
            toolArgs: fallbackArgs,
            toolResult: fallbackResult.data,
            alreadyExecuted: true,
            tokensUsed: completion.usage?.total_tokens || 0,
          }];
        } catch (directError) {
          logger.error('❌ Direct tool execution fallback also failed', {
            toolName: forcedTool.function.name,
            error: directError instanceof Error ? directError.message : String(directError),
          });
          throw new Error(`All providers and direct execution failed for tool "${forcedTool.function.name}"`);
        }
      }

      logger.info('✅ Tools called successfully', {
        toolCallCount: responseMessage.tool_calls.length,
        toolNames: responseMessage.tool_calls.map(tc => tc.function.name),
      });

      // Execute each tool call
      const toolResults: ToolCallResult[] = [];

      // ✅ CRITICAL: For hosted tools (web_search), OpenAI executes them server-side
      // We need to wait for OpenAI to return results, then make a follow-up call
      
      // Add assistant message with tool calls to conversation
      messages.push(responseMessage);

      // ✅ Store execution results for non-hosted tools (so we don't re-execute them)
      const executedToolResults = new Map<string, any>();

      // ✅ Step 1: Submit tool calls to OpenAI for execution (hosted tools)
      for (const toolCall of responseMessage.tool_calls) {
        // 🛑 Check cancellation inside tool loop
        if (checkCancellation && await checkCancellation()) {
          throw new Error('Task was cancelled inside tool execution loop');
        }

        const toolName = toolCall.function.name;
        
        // 🛡️ CRITICAL FIX: Use JSONRepair to handle malformed tool arguments from LLM
        let toolArgs: any;
        try {
          toolArgs = JSON.parse(toolCall.function.arguments);
        } catch (parseError) {
          logger.warn('⚠️ Tool arguments JSON parse failed, attempting repair', {
            toolName,
            error: parseError instanceof Error ? parseError.message : 'Unknown',
            argsPreview: (toolCall.function.arguments || '').substring(0, 200),
          });

          const { JSONRepair } = await import('../utils/jsonRepair');
          const repairResult = JSONRepair.repairAndParse(toolCall.function.arguments || '{}');
          
          if (repairResult.success) {
            toolArgs = repairResult.data;
            logger.info('✅ Tool arguments repaired successfully', {
              toolName,
              strategies: repairResult.strategies,
            });
          } else {
            logger.error('❌ Tool arguments repair failed', {
              toolName,
              strategies: repairResult.strategies,
            });
            throw new Error(`Failed to parse tool arguments for ${toolName}: ${parseError instanceof Error ? parseError.message : 'Unknown'}`);
          }
        }

        logger.info(`🔧 Tool called: ${toolName}`, {
          args: toolArgs,
        });

        const isWebSearchTool = toolName === 'web_search';

        if (isWebSearchTool) {
          // ✅ Execute web search using gpt-4o-mini-search-preview with web_search_options
          const searchQuery = toolArgs.query || toolArgs.search_query || userMessage;
          logger.info('🔍 Executing web search via gpt-4o-mini-search-preview', { query: searchQuery });

          try {
            const searchCompletion = await openai.chat.completions.create({
              model: 'gpt-4o-mini-search-preview',
              web_search_options: {},
              messages: [
                { role: 'system', content: 'You are a web research assistant. Return comprehensive search results with source URLs formatted as markdown links. Include ALL relevant URLs found.' },
                { role: 'user', content: searchQuery },
              ],
            } as any); // web_search_options may not be in SDK types yet

            const searchResult = searchCompletion.choices[0]?.message?.content || 'No search results found.';

            // Track cost for search call
            if (userId && workspaceId) {
              await CostTrackingService.logApiCall({
                userId,
                workspaceId,
                endpoint: '/chat/completions',
                apiType: 'chat_completion',
                model: 'gpt-4o-mini-search-preview',
                inputTokens: searchCompletion.usage?.prompt_tokens || 0,
                outputTokens: searchCompletion.usage?.completion_tokens || 0,
                executionTimeMs: Date.now() - startTime,
                isWebSearch: true,
                toolCallCount: 1, // Each web search = 1 call at $0.025
              });
            }

            logger.info('✅ Web search completed', {
              query: searchQuery,
              resultLength: searchResult.length,
              tokensUsed: searchCompletion.usage?.total_tokens || 0,
            });

            // Store result and push to messages
            executedToolResults.set(toolCall.id, {
              toolName,
              toolArgs,
              toolResult: searchResult,
              alreadyExecuted: true,
            });

            messages.push({
              role: 'tool',
              tool_call_id: toolCall.id,
              content: searchResult,
            });
          } catch (searchError) {
            logger.error('❌ Web search failed', {
              query: searchQuery,
              error: searchError instanceof Error ? searchError.message : 'Unknown error',
            });
            messages.push({
              role: 'tool',
              tool_call_id: toolCall.id,
              content: JSON.stringify({ error: 'Web search failed. Please proceed with available knowledge.' }),
            });
          }
        } else {
          // 🛡️ PRODUCTION: Execute non-hosted tools using centralized service
          const { ToolExecutionService } = await import('./ToolExecutionService');
          
          // 🛡️ PRODUCTION: Smart dynamic timeout calculation based on workload
          const toolTimeout = this.calculateToolTimeout(toolName, toolArgs);
          
          logger.info('🕐 Calculated tool timeout', {
            toolName,
            timeout: toolTimeout,
            timeoutMinutes: (toolTimeout / 60000).toFixed(1),
          });
          
          // ✅ INJECT CONTEXT: Pass structured context to tool execution service
          const executionResult = await ToolExecutionService.executeTool(
            toolName,
            toolArgs,
            {
              timeout: toolTimeout,
              validateInput: true,
              sanitizeOutput: true,
              allowFallback: true,
              checkCancellation, // 🛑 CRITICAL: Pass cancellation callback to abort in-flight tools
              taskContext: context ? {
                taskId: context.task?.id,
                taskTitle: context.task?.title,
                taskDescription: context.task?.description,
                projectId: context.task?.project?.id,
                projectName: context.task?.project?.name,
                workspaceId: context.task?.project?.workspace?.id || workspaceId,
                workspaceName: context.task?.project?.workspace?.name,
                agentRole: context.agent?.role,
                projectKnowledge: context.task?.project?.projectKnowledge,
                project: context.task?.project,
              } : undefined
            }
          );
          
          let toolResult: any;
          
          if (executionResult.success) {
            toolResult = executionResult.data;
          } else {
            // Use fallback if available, otherwise error message
            toolResult = executionResult.data || `An error occurred while running the tool. Please try again. Error: ${executionResult.error}`;
            
            logger.warn('⚠️ Tool execution failed, using fallback', {
              toolName,
              error: executionResult.error,
              hasFallback: !!executionResult.data,
            });
          }
          
          // ✅ CRITICAL: Store the execution result so we return it (not re-execute)
          executedToolResults.set(toolCall.id, {
            toolName,
            toolArgs,
            toolResult,
            alreadyExecuted: true, // Flag to prevent re-execution
          });
          
          // ✅ CRITICAL FIX: Truncate large outputs (like SVGs) for context to avoid token overflow
          // The full result is stored in executedToolResults and returned to caller
          let contextContent = typeof toolResult === 'string' ? toolResult : JSON.stringify(toolResult);
          
          // Check if this is an SVG or large output that would overflow context
          const isSvgOutput = contextContent.includes('<svg') || contextContent.includes('<?xml');
          const isLargeOutput = contextContent.length > 10000; // 10KB threshold
          
          if (isSvgOutput || isLargeOutput) {
            // For SVG/large outputs: just tell OpenAI it succeeded, don't include full content
            const outputType = isSvgOutput ? 'SVG diagram' : 'data';
            const sizeKB = Math.round(contextContent.length / 1024);
            contextContent = JSON.stringify({
              success: true,
              message: `✅ ${toolName} completed successfully. Generated ${sizeKB}KB ${outputType}. The full output has been saved to deliverables.`,
              outputSize: contextContent.length,
              outputType: isSvgOutput ? 'svg' : 'json',
            });
            
            logger.info('📦 Truncated large tool output for context', {
              toolName,
              originalSize: sizeKB + 'KB',
              truncatedSize: contextContent.length,
              isSvg: isSvgOutput,
            });
          }
          
          // Send tool result back to OpenAI
          messages.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: contextContent,
          });
        }
      }
      
      // ✅ Step 2: Get the final response with tool results from OpenAI
      // 🛑 Check cancellation before final call
      if (checkCancellation && await checkCancellation()) {
        throw new Error('Task was cancelled before final OpenAI response');
      }

      const finalCompletion = await openai.chat.completions.create(
        {
          model,
          messages,
          temperature,
          max_tokens: maxTokens,
        },
        {
          timeout,
        }
      );
      
      // 💰 TOKEN TRACKING: Add tokens from second call
      totalTokensUsed += (finalCompletion.usage?.total_tokens || 0);

      // Track cost for second call
      if (userId && workspaceId) {
        await CostTrackingService.logApiCall({
          userId,
          workspaceId,
          endpoint: '/chat/completions',
          apiType: 'chat_completion',
          model,
          inputTokens: finalCompletion.usage?.prompt_tokens || 0,
          outputTokens: finalCompletion.usage?.completion_tokens || 0,
          executionTimeMs: Date.now() - startTime,
        });
      }
      
      const finalMessage = finalCompletion.choices[0].message;
      
      // ✅ Extract tool results from final response
      for (const toolCall of responseMessage.tool_calls) {
        const toolName = toolCall.function.name;
        
        // 🛡️ CRITICAL FIX: Use JSONRepair to handle malformed tool arguments from LLM
        let toolArgs: any;
        try {
          toolArgs = JSON.parse(toolCall.function.arguments);
        } catch (parseError) {
          logger.warn('⚠️ Tool arguments JSON parse failed (final extraction), attempting repair', {
            toolName,
            error: parseError instanceof Error ? parseError.message : 'Unknown',
            argsPreview: toolCall.function.arguments.substring(0, 200),
          });
          
          const { JSONRepair } = await import('../utils/jsonRepair');
          const repairResult = JSONRepair.repairAndParse(toolCall.function.arguments);
          
          if (repairResult.success) {
            toolArgs = repairResult.data;
            logger.info('✅ Tool arguments repaired successfully (final extraction)', {
              toolName,
              strategies: repairResult.strategies,
            });
          } else {
            logger.error('❌ Tool arguments repair failed (final extraction)', {
              toolName,
              strategies: repairResult.strategies,
            });
            // Continue with empty args rather than crashing
            toolArgs = {};
          }
        }
        
        // ✅ CRITICAL FIX: Check if we already executed this tool (non-hosted)
        const executedResult = executedToolResults.get(toolCall.id);
        
        if (executedResult) {
          // ✅ Use the ACTUAL execution result (not re-execute)
          toolResults.push({
            toolName: executedResult.toolName,
            toolArgs: executedResult.toolArgs,
            toolResult: executedResult.toolResult,
            alreadyExecuted: true, // Signal to AgentOrchestrator to NOT re-execute
          });
        } else {
        // Fallback: tool was not pre-executed, use args as result
        toolResults.push({
          toolName,
          toolArgs,
          toolResult: toolArgs,
        });
        }
      }

      // ✅ Use the final message content as summary
      const summary = finalMessage.content || 'Task completed successfully.';

      // 💰 TOKEN TRACKING: Add total tokens to first result (AgentOrchestrator will use this)
      if (toolResults.length > 0) {
        toolResults[0].tokensUsed = totalTokensUsed;
      }

      logger.info('✅ Direct API execution completed', {
        toolResultCount: toolResults.length,
        totalTokensUsed,
        summary: summary.substring(0, 100) + '...',
      });

      return toolResults;
    } catch (error: unknown) {
      // 🛑 Cancellation is expected behavior — don't log as ERROR
      const isCancellation = error instanceof Error && error.message.includes('cancelled');
      if (isCancellation) {
        logger.warn('🛑 Tool execution aborted — task was cancelled', {
          toolName: requiredTool || 'unknown',
        });
      } else {
        logger.error('❌ Direct OpenAI API call failed', ErrorFormatter.toLogFormat(error));
      }
      throw error;
    }
  }

  /**
   * 🚀 NEW: Run agent with MULTIPLE tools (AI decides which tools to call)
   * 
   * Unlike runWithForcedTools which forces ONE specific tool,
   * this method allows the AI to decide which tools to call and in what order.
   * 
   * @param systemPrompt - Agent's system instructions
   * @param userMessage - Task description
   * @param tools - Available tools (OpenAI format)
   * @param options - API options
   * @param requiredTools - Optional list of tools that MUST be called
   * @param context - Task/agent context for tools
   * @returns Array of tool call results
   */
  static async runWithMultipleTools(
    systemPrompt: string,
    userMessage: string,
    tools: ChatCompletionTool[],
    options: DirectAPIOptions = {},
    userId?: string,
    workspaceId?: string,
    requiredTools?: string[], // List of tools that should be called
    context?: { task?: any; agent?: any; previousOutputs?: Record<string, any> }
  ): Promise<ToolCallResult[]> {
    const smartMaxTokens = options.maxTokens || this.getOptimalMaxTokens(userMessage);
    
    const {
      model = 'gpt-4o-mini', // ⚠️ POLICY: OpenAI reserved for web search — use cheapest for multi-tool
      temperature: tempOption = 0.7,
      maxTokens = smartMaxTokens,
      timeout = 300000, // 5 minutes for multi-tool
      checkCancellation, // ✅ NEW
    } = options;

    const temperature = typeof tempOption === 'string' ? parseFloat(tempOption) : tempOption;

    logger.info('🚀 Starting multi-tool execution', {
      model,
      toolCount: tools.length,
      requiredTools: requiredTools || 'AI decides',
      hasPreviousOutputs: !!context?.previousOutputs,
    });

    try {
      // Build enhanced system prompt with context from previous tools
      let enhancedSystemPrompt = systemPrompt;
      
      if (context?.previousOutputs && Object.keys(context.previousOutputs).length > 0) {
        enhancedSystemPrompt += '\n\n📊 **Data from previous tools (USE THIS DATA):**\n';
        for (const [toolName, output] of Object.entries(context.previousOutputs)) {
          const outputStr = typeof output === 'string' 
            ? output.substring(0, 3000) 
            : JSON.stringify(output, null, 2).substring(0, 3000);
          enhancedSystemPrompt += `\n[${toolName} output]:\n${outputStr}\n`;
        }
        enhancedSystemPrompt += '\n⚠️ IMPORTANT: Use the data above when calling tools. Do not regenerate data that already exists.';
      }

      if (requiredTools && requiredTools.length > 0) {
        enhancedSystemPrompt += `\n\n🎯 **You MUST call these tools:** ${requiredTools.join(', ')}`;
      }

      const messages: ChatCompletionMessageParam[] = [
        { role: 'system', content: enhancedSystemPrompt },
        { role: 'user', content: userMessage },
      ];

      // 🛑 Check cancellation before API call
      if (checkCancellation && await checkCancellation()) {
        throw new Error('Task was cancelled before multi-tool API call');
      }

      const controller = new AbortController();
      let cancellationInterval: NodeJS.Timeout | null = null;
      
      if (checkCancellation) {
        cancellationInterval = setInterval(async () => {
          if (await checkCancellation!()) {
            logger.warn('🛑 Aborting OpenAI request due to cancellation (multi-tool)');
            controller.abort();
            if (cancellationInterval) clearInterval(cancellationInterval);
          }
        }, 1000); // Check every second
      }

      const startTime = Date.now();
      let completion;

      try {
        // Use tool_choice: 'auto' to let AI decide which tools to call
        completion = await openai.chat.completions.create(
          {
            model,
            messages,
            tools,
            tool_choice: 'auto', // 🔥 KEY: Let AI decide which tools
            temperature,
            max_tokens: maxTokens,
          },
          { 
            timeout,
            signal: controller.signal 
          }
        );
      } finally {
        if (cancellationInterval) clearInterval(cancellationInterval);
      }

      // Track cost
      if (userId && workspaceId) {
        await CostTrackingService.logApiCall({
          userId,
          workspaceId,
          endpoint: '/chat/completions',
          apiType: 'chat_completion',
          model,
          inputTokens: completion.usage?.prompt_tokens || 0,
          outputTokens: completion.usage?.completion_tokens || 0,
          executionTimeMs: Date.now() - startTime,
        });
      }

      if (!completion.choices || completion.choices.length === 0) {
        throw new Error('OpenAI returned empty choices in multi-tool path — possible content filter or overload');
      }
      const responseMessage = completion.choices[0].message;
      const toolResults: ToolCallResult[] = [];

      // Check if AI called any tools
      if (!responseMessage.tool_calls || responseMessage.tool_calls.length === 0) {
        logger.warn('⚠️ AI did not call any tools', {
          requiredTools,
          response: responseMessage.content?.substring(0, 200),
        });
        return toolResults;
      }

      logger.info('✅ AI selected tools', {
        toolCallCount: responseMessage.tool_calls.length,
        toolNames: responseMessage.tool_calls.map(tc => tc.function.name),
      });

      // Execute each tool call
      for (const toolCall of responseMessage.tool_calls) {
        // 🛑 Check cancellation inside tool loop
        if (checkCancellation && await checkCancellation()) {
          throw new Error('Task was cancelled inside multi-tool execution loop');
        }

        const toolName = toolCall.function.name;
        let toolArgs: any;
        try {
          toolArgs = JSON.parse(toolCall.function.arguments);
        } catch (parseError) {
          const { JSONRepair } = await import('../utils/jsonRepair');
          const repairResult = JSONRepair.repairAndParse(toolCall.function.arguments || '{}');
          if (!repairResult.success) {
            logger.error('❌ Multi-tool JSON parse + repair failed', { toolName });
            throw new Error(`Failed to parse tool args for ${toolName} in multi-tool path`);
          }
          toolArgs = repairResult.data;
          logger.info('✅ Multi-tool args repaired', { toolName, strategies: repairResult.strategies });
        }

        logger.info(`🔧 Executing tool: ${toolName}`, {
          argKeys: Object.keys(toolArgs),
        });

        try {
          // Execute tool
          const { ToolExecutionService } = await import('./ToolExecutionService');
          const toolTimeout = this.calculateToolTimeout(toolName, toolArgs);
          
          const executionResult = await ToolExecutionService.executeTool(
            toolName,
            toolArgs,
            {
              timeout: toolTimeout,
              validateInput: true,
              sanitizeOutput: true,
              taskContext: context ? {
                taskId: context.task?.id,
                taskTitle: context.task?.title,
                taskDescription: context.task?.description,
                projectId: context.task?.project?.id,
                projectName: context.task?.project?.name,
                workspaceId: context.task?.project?.workspace?.id || workspaceId,
                workspaceName: context.task?.project?.workspace?.name,
                agentRole: context.agent?.role,
                projectKnowledge: context.task?.project?.projectKnowledge,
                project: context.task?.project,
              } : undefined
            }
          );

          toolResults.push({
            toolName,
            toolArgs,
            toolResult: executionResult,
            alreadyExecuted: true,
          });

          logger.info(`✅ Tool executed successfully: ${toolName}`);
        } catch (toolError) {
          logger.error(`❌ Tool execution failed: ${toolName}`, {
            error: toolError instanceof Error ? toolError.message : 'Unknown error',
          });

          toolResults.push({
            toolName,
            toolArgs,
            toolResult: {
              error: toolError instanceof Error ? toolError.message : 'Unknown error',
              success: false,
            },
          });
        }
      }

      logger.info('✅ Multi-tool execution completed', {
        totalTools: toolResults.length,
        successfulTools: toolResults.filter(r => !(r.toolResult as any)?.error).length,
      });

      return toolResults;
    } catch (error: unknown) {
      logger.error('❌ Multi-tool execution failed', ErrorFormatter.toLogFormat(error));
      throw error;
    }
  }

  /**
   * 🕐 Calculate smart timeout based on tool type and workload
   * 
   * @param toolName - Name of the tool
   * @param toolArgs - Tool arguments
   * @returns Timeout in milliseconds
   */
  /**
   * Extract fallback args for direct tool execution when all providers fail to call the tool.
   * Builds minimal valid args from the tool schema required fields + user prompt context.
   */
  private static extractFallbackArgs(
    forcedTool: { function: { name: string; parameters?: any } },
    userMessage: string,
    aiResponseContent: string,
  ): Record<string, any> {
    const args: Record<string, any> = {};
    const schema = forcedTool.function.parameters;

    if (schema?.properties) {
      for (const [key, prop] of Object.entries(schema.properties as Record<string, any>)) {
        if (key === 'title') {
          args.title = userMessage.substring(0, 200);
        } else if (key === 'content' || key === 'body' || key === 'text') {
          // Use AI response content if available, otherwise user message
          args[key] = aiResponseContent || userMessage;
        } else if (key === 'category' || key === 'type') {
          args[key] = prop.default || prop.enum?.[0] || 'general';
        } else if (prop.default !== undefined) {
          args[key] = prop.default;
        }
      }
    }

    // Ensure at least title and content exist for professional response tools
    if (forcedTool.function.name === 'generate_professional_response') {
      if (!args.title) args.title = userMessage.substring(0, 200);
      if (!args.content) args.content = aiResponseContent || userMessage;
    }

    return args;
  }

  private static calculateToolTimeout(toolName: string, toolArgs: any): number {
    // 🔥 PRODUCTION: Dynamic timeout calculation - NO hardcoded values
    // Base timeout is minimal - actual timeout is calculated based on workload
    const BASE_TIMEOUT = 30000; // 30 seconds base (just for safety margin)
    const MAX_TIMEOUT = 900000; // 15 minutes max (enough for 30 survey responses at 22s each + overhead)
    
    // Tool-specific timeout calculations
    switch (toolName) {
      case 'create_ai_survey':
      case 'conduct_ai_survey': {
        // 🔥 DYNAMIC: Parse personas from various formats
        let personaCount = 1;
        if (Array.isArray(toolArgs.personas)) {
          personaCount = toolArgs.personas.length;
        } else if (typeof toolArgs.personas === 'string') {
          try {
            const parsed = JSON.parse(toolArgs.personas);
            personaCount = Array.isArray(parsed) ? parsed.length : 1;
          } catch {
            personaCount = (toolArgs.personas.match(/,/g) || []).length + 1;
          }
        }
        
        const responseCount = toolArgs.responseCount || 5;
        const questionCount = Array.isArray(toolArgs.questions) ? toolArgs.questions.length : 10;
        
        // 🔥 INTELLIGENT: Calculate based on actual API call patterns
        // - Profile generation: ~3 seconds per persona
        // - Survey response (all questions): ~20-25 seconds per response
        // - Analysis: ~5 seconds per batch
        const profileGenerationTime = personaCount * 3000;
        const totalResponses = personaCount * responseCount;
        const responseGenerationTime = totalResponses * 22000; // 22 sec average per response
        const analysisTime = Math.ceil(totalResponses / 10) * 5000; // 5 sec per 10 responses
        
        const estimatedTime = profileGenerationTime + responseGenerationTime + analysisTime;
        const calculatedTimeout = Math.min(estimatedTime + BASE_TIMEOUT, MAX_TIMEOUT);
        
        logger.info('📊 Survey timeout calculation', {
          toolName,
          personaCount,
          responseCount,
          questionCount,
          totalResponses,
          breakdown: {
            profiles: `${(profileGenerationTime / 1000).toFixed(0)}s`,
            responses: `${(responseGenerationTime / 1000).toFixed(0)}s`,
            analysis: `${(analysisTime / 1000).toFixed(0)}s`,
          },
          estimatedTime: `${(estimatedTime / 1000).toFixed(0)}s`,
          timeout: `${(calculatedTimeout / 1000).toFixed(0)}s`,
          timeoutMinutes: `${(calculatedTimeout / 60000).toFixed(1)}m`,
        });
        
        return calculatedTimeout;
      }
      
      case 'conduct_ai_interview': {
        // 🔥 PRODUCTION FIX: Use correct argument names from aiInterviewTool.ts
        // Tool uses: participantCount (default: 3), questionCount (default: 5)
        const participantCount = toolArgs.participantCount || 3;
        const questionCount = toolArgs.questionCount || 5;
        
        // 🔥 INTELLIGENT: Calculate based on ACTUAL production data (148s+ observed)
        // Production timing breakdown per participant:
        // - Participant generation: ~10 seconds (detailed persona)
        // - Question generation: ~8 seconds (one-time per interview)
        // - Per Q&A round: ~35 seconds (question + AI response generation)
        // - Analysis per participant: ~20 seconds
        const participantGenerationTime = participantCount * 10000;
        const questionGenerationTime = 8000; // One-time for all questions
        const perQATime = 35000; // 35 seconds per Q&A (production observed)
        const perParticipantInterviewTime = questionCount * perQATime;
        const totalInterviewTime = participantCount * perParticipantInterviewTime;
        const analysisTime = participantCount * 20000;
        const aggregationTime = 20000; // Final aggregation across all participants
        
        const estimatedTime = participantGenerationTime + questionGenerationTime + 
                             totalInterviewTime + analysisTime + aggregationTime;
        const calculatedTimeout = Math.min(estimatedTime + BASE_TIMEOUT, MAX_TIMEOUT);
        
        logger.info('🎤 Interview timeout calculation (production-calibrated)', {
          toolName,
          participantCount,
          questionCount,
          totalQAs: participantCount * questionCount,
          breakdown: {
            participantGen: `${(participantGenerationTime / 1000).toFixed(0)}s`,
            questionGen: `${(questionGenerationTime / 1000).toFixed(0)}s`,
            interviews: `${(totalInterviewTime / 1000).toFixed(0)}s`,
            analysis: `${(analysisTime / 1000).toFixed(0)}s`,
            aggregation: `${(aggregationTime / 1000).toFixed(0)}s`,
          },
          estimatedTime: `${(estimatedTime / 1000).toFixed(0)}s`,
          estimatedMinutes: `${(estimatedTime / 60000).toFixed(1)}m`,
          timeout: `${(calculatedTimeout / 1000).toFixed(0)}s`,
          timeoutMinutes: `${(calculatedTimeout / 60000).toFixed(1)}m`,
        });
        
        return calculatedTimeout;
      }
      
      case 'research_competitors': {
        // 3-step meta-tool: web search + extraction + per-competitor analysis
        // Rate limiting (1.5s between Serper requests) causes cascading delays
        const targetCount = toolArgs.targetCount || 5;
        const estimatedTime = 30000 + (targetCount * 15000) + 60000; // search + per-competitor + analysis overhead
        const calculatedTimeout = Math.min(Math.max(estimatedTime + BASE_TIMEOUT, 180000), MAX_TIMEOUT);

        logger.info('🔍 Smart competitor research timeout calculation', {
          toolName,
          targetCount,
          estimatedTime: `${(estimatedTime / 1000).toFixed(0)}s`,
          timeout: `${(calculatedTimeout / 1000).toFixed(0)}s`,
        });

        return calculatedTimeout;
      }

      case 'analyze_competitors': {
        // Calculate based on competitor count
        const competitors = Array.isArray(toolArgs.competitors) ? toolArgs.competitors.length : 5;

        // Estimate: ~10 seconds per competitor (web search + analysis)
        const estimatedTime = competitors * 10000;
        const calculatedTimeout = Math.min(estimatedTime + BASE_TIMEOUT, MAX_TIMEOUT);
        
        logger.info('🏆 Competitor analysis timeout calculation', {
          toolName,
          competitors,
          estimatedTime: `${(estimatedTime / 1000).toFixed(0)}s`,
          timeout: `${(calculatedTimeout / 1000).toFixed(0)}s`,
        });
        
        return calculatedTimeout;
      }
      
      case 'create_journey_map':
      case 'create_mind_map':
      case 'create_user_flow':
      case 'create_flowchart':
      case 'create_table': {
        // Medium complexity tools - 3 minutes
        return 180000;
      }
      
      case 'create_wireframe': {
        // Can be complex - 4 minutes
        return 240000;
      }
      
      case 'create_ui_design': {
        // High-fidelity designs with Gemini 3 Pro - 5 minutes
        return 300000;
      }
      
      default: {
        // Default timeout for simple tools
        return 120000; // 2 minutes
      }
    }
  }

  /**
   * 🧠 AI-Powered Tool Requirement Detection
   * 
   * Uses AI to determine if a task requires forced tool usage.
   * NO hardcoded keywords - pure semantic understanding.
   * 
   * @param taskTitle - Task title
   * @param taskDescription - Task description
   * @param task - Task object with optional requiredTool
   * @returns True if task should use forced tool mode
   */
  static async shouldUseForcedToolsAsync(
    taskTitle: string,
    taskDescription: string = '',
    task?: { requiredTool?: string | null },
    workspaceId?: string,
  ): Promise<boolean> {
    // ✅ PRODUCTION FIX: Prioritize explicit task.requiredTool
    if (task?.requiredTool) {
      logger.info('🚀 Task requires forced tools (explicit requiredTool)', {
        taskTitle,
        requiredTool: task.requiredTool,
      });
      return true;
    }
    
    const taskText = `${taskTitle} ${taskDescription}`.trim();
    
    if (!taskText) {
      return false;
    }
    
    try {
      const prompt = `Analyze this task and determine if it requires a STRUCTURED TOOL OUTPUT:

Task: "${taskText}"

Does this task require using a deliverable-generating tool?

REQUIRES TOOL (return: yes):
- User research: interviews, surveys, usability tests
- Visual design: wireframes, UI designs, mockups, prototypes
- Diagrams: flowcharts, journey maps, user flows, mind maps, site maps
- Data: charts, visualizations, competitor analysis
- Personas, heuristic evaluations, information architecture
- Professional documents: strategies, plans, audit reports, structured guidelines
- ANY task that produces a VISUAL or STRUCTURED deliverable

DOES NOT REQUIRE TOOL (return: no):
- Just explaining or teaching something
- Casual conversation or checking in
- Simple questions without deliverables
- Brief chat-style answers

Respond with ONLY: yes or no`;

      const response = await UnifiedAIService.complete({
        taskTitle: 'Tool Requirement Detection',
        taskDescription: 'Check if task needs forced tools',
        workspaceId,
        systemPrompt: 'You are a task analyzer. Respond with exactly one word: yes or no. No explanation.',
        userPrompt: prompt,
        priority: 'speed', // Fast classification
        temperature: 0.1, // Deterministic
        maxTokens: 5, // Only need yes/no
      });

      const result = (response.content || 'no').toLowerCase().trim();
      const requiresTool = result.includes('yes');
      
      logger.info('🧠 AI tool requirement detection', {
        taskTitle: taskTitle.substring(0, 50),
        requiresTool,
        aiResponse: result,
      });
      
      return requiresTool;
    } catch (error) {
      logger.warn('⚠️ AI tool detection failed, defaulting to false', {
        taskTitle: taskTitle.substring(0, 50),
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return false;
    }
  }

  /**
   * Synchronous fallback for shouldUseForcedTools (legacy support)
   * Only checks explicit requiredTool - doesn't use hardcoded keywords
   */
  static shouldUseForcedTools(
    taskTitle: string, 
    _taskDescription: string = '', 
    task?: { requiredTool?: string | null }
  ): boolean {
    // Only check explicit requiredTool - no keyword matching
    if (task?.requiredTool) {
      logger.info('🚀 Task requires forced tools (explicit requiredTool)', {
        taskTitle,
        requiredTool: task.requiredTool,
      });
      return true;
    }
    
    // Default to true for tasks - let AI tool selector decide which tool
    // This ensures all substantive tasks get a proper tool
    logger.info('🔍 Defaulting to forced tools mode (AI will select appropriate tool)', {
      taskTitle: taskTitle.substring(0, 50),
    });
    return true;
  }

  /**
   * Check if a tool creates deliverables
   */
  static isDeliverableTool(toolName: string): boolean {
    const deliverableTools = [
      'conduct_ai_interview',
      'create_ai_survey',
      'conduct_ai_survey', // ✅ P11: Alias for create_ai_survey
      'create_journey_map',
      'create_user_flow',
      'create_wireframe', // Low-fidelity wireframes
      'create_ui_design', // ✅ NEW: High-fidelity UI designs (Gemini 3 Pro)
      'create_flowchart',
      'create_erd', // 🗄️ Entity-Relationship Diagrams for database schema
      'visualize_data',
      'analyze_competitors',
      'research_competitors', // ✅ NEW: Auto-discover and analyze competitors
      'create_comparison_matrix', // ✅ NEW: Competitor comparison matrix
      'create_mind_map',
      'create_information_architecture',
      'create_table',
      'create_site_map', // ✅ P11: Site maps
      'web_search', // ✅ FIX: web_search creates deliverables (search results)
      'create_persona', // ✅ NEW: UX persona creation
      'create_heuristic_evaluation', // ✅ NEW: Nielsen's heuristic evaluation
      'generate_professional_response', // ✅ NEW: Text-based strategies, plans, documentation
      // ✅ P11: Presentation tools
      'create_slide_deck',
      'create_pitch_deck',
      // ✅ P11: Business tools
      'create_business_model_canvas',
      'create_swot_analysis',
      // ✅ P11: Marketing tools
      'create_landing_page',
      'create_email_template',
      'create_meta_ads_campaign',
      'create_ad_creative',
      // ✅ P11: Development tools
      'generate_code_component',
      // ✅ P11: Collaboration tools
      'organize_team_meeting',
      // ✅ P11: Analytics tools
      'get_google_analytics_data',
    ];
    return deliverableTools.includes(toolName);
  }

  /**
   * Select the most appropriate deliverable tool based on task keywords
   */
  static selectBestDeliverableTool(deliverableTools: ChatCompletionTool[], taskText: string): ChatCompletionTool {
    const text = taskText.toLowerCase();

    // Define keyword mappings for each tool (in priority order)
    // ✅ HIGHLY SENSITIVE: Very specific multi-word phrases to avoid false positives
    const toolKeywords: { [key: string]: string[] } = {
      'conduct_ai_interview': [
        // ✅ STRICT: Must explicitly mention conducting/doing interviews
        'conduct interview', 'conduct user interview', 'conduct customer interview',
        'do interview', 'do user interview', 'perform interview',
        'carry out interview', 'run interview', 'execute interview',
        'complete interview', 'interview user', 'interview customer',
        'talk to user', 'speak with user', 'have conversation with user',
      ],
      'create_ai_survey': [
        // ✅ STRICT: Must explicitly mention creating/conducting surveys
        'create survey', 'create user survey', 'design survey',
        'conduct survey', 'run survey', 'send survey', 'distribute survey',
        'survey user', 'survey customer', 'questionnaire', 
        'create questionnaire', 'design questionnaire',
        'feedback form', 'create feedback form',
        // ✅ NEW: Interview guides ARE surveys!
        'interview guide', 'create interview guide', 'design interview guide',
        'user interview guide', 'customer interview guide',
        'survey guide', 'create survey guide',
      ],
      'create_journey_map': [
        // ✅ STRICT: Must explicitly mention journey/experience mapping
        'journey map', 'create journey map', 'build journey map', 'design journey map',
        'customer journey map', 'user journey map', 'experience map',
        'map customer journey', 'map user journey', 'map user experience',
        'touchpoint map', 'emotion map', 'emotion curve',
        'journey visualization', 'experience visualization',
      ],
      'visualize_data': [
        // ✅ STRICT: Must explicitly mention data visualization
        'visualize data', 'visualize metric', 'visualize result',
        'create chart', 'create graph', 'build chart', 'design chart',
        'plot data', 'plot metric', 'chart data', 'graph data',
        'data visualization', 'data chart', 'data graph',
        'analytics dashboard', 'metrics dashboard',
        'bar chart', 'line chart', 'pie chart',
      ],
      'analyze_competitors': [
        // ✅ STRICT: Analyzing SPECIFIC/KNOWN competitors
        'analyze competitor', 'analyse competitor', 'competitor analysis',
        'competitive analysis', 'competition analysis',
        'benchmark competitor', 'benchmark against competitor',
        'compare with competitor', 'compare against competitor',
        'market analysis', 'competitive research',
        'competitor research', 'study competitor',
        // ✅ NEW: Analyzing competitor features/apps
        'analyze features', 'analyse features', 'feature analysis',
        'analyze apps', 'analyse apps', 'app analysis',
        'analyze competitor features', 'analyse competitor features',
        'analyze similar app', 'analyse similar app',
      ],
      'research_competitors': [
        // ✅ NEW: AUTO-DISCOVER competitors (when you DON'T know who they are)
        'find competitor', 'discover competitor', 'identify competitor',
        'research competitor', 'find competition', 'discover competition',
        'who are competitor', 'who are the competitor', 'what are competitor',
        'competitive landscape', 'market landscape', 'competitive space',
        'competitors in', 'competition in', 'players in',
        'research market', 'explore market', 'scan market',
        'find similar app', 'find similar product', 'discover similar',
      ],
      'create_comparison_matrix': [
        // ✅ NEW: Comparison matrix/table
        'comparison matrix', 'competitive matrix', 'comparison table',
        'feature comparison', 'compare feature', 'feature matrix',
        'side by side', 'side-by-side', 'versus',
        'compare product', 'product comparison', 'compare with',
      ],
      'create_mind_map': [
        // ✅ STRICT: Must explicitly mention mind mapping or brainstorming
        'mind map', 'create mind map', 'build mind map', 'design mind map',
        'mindmap', 'concept map', 'thought map', 'idea map',
        'brainstorm', 'brainstorming session', 'brainstorm idea',
        'ideation', 'ideation session', 'idea generation',
        'organize idea', 'structure idea', 'map idea',
        'organize thought', 'structure thought', 'map thought',
        'organize concept', 'structure concept', 'map concept',
        'visualize idea', 'visualize concept',
      ],
      'create_wireframe': [
        // ✅ STRICT: Must explicitly mention wireframe/prototype/mockup
        // ✅ HIGHEST PRIORITY: Multi-word specific phrases
        'checkout wireframe', 'wireframe for checkout', 'checkout screen wireframe',
        'registration wireframe', 'wireframe for registration', 'registration screen wireframe',
        'login wireframe', 'wireframe for login', 'login screen wireframe',
        'payment wireframe', 'wireframe for payment', 'payment screen wireframe',
        'wireframe screen', 'wireframe layout', 'screen layout wireframe',
        // ✅ HIGH PRIORITY: Explicit wireframe keywords
        'wireframe', 'create wireframe', 'design wireframe', 'build wireframe',
        'low fidelity wireframe', 'low-fidelity wireframe', 'lo-fi wireframe',
        'low fidelity', 'low-fidelity', 'lo-fi prototype',
        'create prototype', 'build prototype', 'design prototype', 'ui prototype',
        'mockup', 'create mockup', 'design mockup', 'build mockup', 'ui mockup',
        'ui wireframe', 'screen wireframe', 'interface wireframe',
        'screen mockup', 'page mockup', 'interface mockup',
        'design screen', 'design page layout', 'design ui layout',
      ],
      'create_user_flow': [
        // ✅ STRICT: Must explicitly mention simple user flow (NOT complex process flows)
        // Only simple navigation flows, NOT checkout/process flows
        'simple user flow', 'create simple user flow', 'design simple user flow',
        'navigation flow', 'user navigation flow', 'app navigation flow',
        'screen flow', 'page flow', 'screen sequence',
        'path diagram', 'navigation path', 'user path',
        // ✅ Only match if NOT checkout/process related
      ],
      'create_flowchart': [
        // ✨ NEW: Process flows with decision branches, errors, multiple paths
        // ✅ HIGHEST PRIORITY: Explicit flowchart mentions
        'flowchart', 'create flowchart', 'design flowchart', 'build flowchart', 'draw flowchart',
        'detailed flowchart', 'process flowchart', 'decision flowchart',
        // ✅ HIGH PRIORITY: Map + process keywords (checkout, registration, etc.)
        'map checkout', 'map registration', 'map login', 'map payment',
        'map process', 'map workflow', 'map flow',
        // ✅ HIGH PRIORITY: Process flows with multiple paths
        'checkout flow', 'checkout path', 'checkout process',
        'registration flow', 'registration path', 'registration process',
        'login flow', 'payment flow', 'booking flow', 'onboarding flow',
        // ✅ Process diagrams and decision trees
        'process diagram', 'process flow diagram', 'decision tree', 'decision flow',
        'workflow', 'workflow diagram', 'business process',
        // ✅ Error handling and branching
        'error flow', 'error handling', 'error path', 'error branch',
        'guest flow', 'logged-in flow', 'authenticated flow',
        'branching flow', 'conditional flow', 'decision point',
        // ✅ Multiple path indicators
        'guest vs logged-in', 'guest vs registered', 'guest checkout',
        'multiple paths', 'different paths', 'alternative paths',
      ],
      'create_information_architecture': [
        // ✅ STRICT: Must explicitly mention IA or site structure
        'information architecture', 'create information architecture',
        'design information architecture', 'build information architecture',
        'IA diagram', 'IA structure', 'IA map',
        'site structure', 'website structure', 'app structure',
        'content hierarchy', 'content structure', 'content organization',
        'sitemap structure', 'navigation structure', 'site map',
        'organize content', 'structure content',
      ],
      'create_persona': [
        // ✅ HIGH PRIORITY: Explicit persona keywords
        'persona', 'create persona', 'build persona', 'design persona', 'develop persona',
        'user persona', 'create user persona', 'build user persona',
        'customer persona', 'target persona', 'buyer persona',
        'user archetype', 'user profile', 'target user profile',
        'user segment', 'target user', 'ideal user',
        'user type', 'customer profile', 'target customer',
        'build profile', 'create profile', 'develop profile',
        // ✅ Persona-related activities
        'define user', 'define target user', 'define customer',
        'characterize user', 'describe user', 'model user',
        'user representation', 'user model', 'customer model',
      ],
      'create_heuristic_evaluation': [
        // ✅ HIGH PRIORITY: Explicit heuristic evaluation keywords
        'heuristic', 'heuristic evaluation', 'heuristic analysis', 'heuristic review',
        'usability heuristic', 'nielsen heuristic', '10 heuristic',
        'expert review', 'expert evaluation', 'expert analysis',
        'usability evaluation', 'usability audit', 'usability review',
        'ux evaluation', 'ux audit', 'ux review', 'ux assessment',
        'design audit', 'design review', 'design evaluation',
        'evaluate usability', 'assess usability', 'audit usability',
        'cognitive walkthrough', 'expert walkthrough',
      ],
      'create_erd': [
        'database schema', 'db schema', 'entity relationship', 'entity-relationship',
        'erd', 'data model', 'table structure', 'database design', 'database structure',
      ],
      'create_slide_deck': [
        'slide deck', 'presentation slides', 'presentation deck', 
        'create slides', 'design slides', 'build slides',
        'present findings', 'presentation', 'powerpoint', 'keynote',
      ],
      'create_pitch_deck': [
        'pitch deck', 'investor deck', 'pitch presentation',
        'startup pitch', 'fundraising deck', 'business pitch', 'product pitch',
      ],
      'create_business_model_canvas': [
        'business model canvas', 'bmc', 'value proposition canvas',
        'business model', 'revenue streams', 'cost structure',
      ],
      'create_swot_analysis': [
        'swot analysis', 'swot', 'strength weakness opportunity threat',
        'analyze strengths', 'analyze weaknesses', 'analyze threats', 'analyze opportunities',
      ],
      'generate_code_component': [
        'generate code', 'react component', 'ui component code',
        'tailwind code', 'build component', 'code prototype',
      ],
      'create_site_map': [
        'sitemap', 'site map', 'navigation structure', 'website hierarchy',
        'app architecture diagram', 'page structure',
      ],
      'predict_industry_trends': [
        'trend analysis', 'trend forecast', 'future trends', 'market signals',
        'industry outlook', 'emerging trends',
      ],
      'create_strategic_vision': [
        'strategic vision', 'product vision', 'mission values',
        'long term strategy', 'vision statement', 'strategic goals',
      ],
      'generate_professional_response': [
        'marketing plan', 'content strategy', 'marketing strategy', 'seo plan',
        'business strategy', 'operational guidelines', 'policy document',
        'action plan', 'roadmap', 'training guide', 'faq document',
        'best practices', 'recommendations report', 'strategic plan',
        'professional document', 'written report', 'research summary',
      ],
    };

    // ✅ HIGHLY SENSITIVE NEGATIVE KEYWORDS: If these appear, DON'T use this tool
    // Prevents false positives and ensures correct tool selection
    const negativeKeywords: { [key: string]: string[] } = {
      'conduct_ai_interview': [
        // Planning/preparation (not actual execution) - REMOVED "create interview guide" (that's for surveys!)
        'prepare interview guide', 'develop interview guide',
        'write interview guide', 'draft interview guide',
        'prepare interview questions', 'write interview questions', 'draft interview questions',
        'plan interview', 'schedule interview',
        // Recruitment (not actual interview)
        'recruit user', 'recruit participant', 'find user', 'find participant',
        'identify user', 'identify participant', 'screen user', 'screening',
        // Post-interview analysis (not the interview itself)
        'analyze interview', 'analyze interview data', 'synthesize interview',
        'compile interview result', 'report interview result',
        'present interview finding', 'document interview finding',
        'handover interview', 'share interview result',
        // ❌ NEGATIVE: Design/UI tasks (use wireframe)
        'wireframe', 'mockup', 'prototype', 'design screen', 'design page',
        'ui design', 'interface design', 'screen layout',
        // ❌ NEGATIVE: Persona creation (use create_persona)
        'create persona', 'build persona', 'design persona', 'develop persona',
        'user persona', 'customer persona', 'target persona', 'buyer persona',
        'user archetype', 'user profile', 'target user profile',
      ],
      'create_ai_survey': [
        // Planning/preparation (not actual execution)
        'prepare survey questions', 'draft survey questions', 'write survey questions',
        'plan survey', 'design survey questions', 'outline survey',
        'schedule survey', 'prepare questionnaire',
        // Post-survey analysis (not the survey itself)
        'analyze survey result', 'compile survey result', 'report survey result',
        'present survey finding', 'synthesize survey data',
        // ❌ NEGATIVE: Design/UI tasks (use wireframe)
        'wireframe', 'mockup', 'prototype', 'design screen', 'design page',
        'ui design', 'interface design', 'screen layout',
      ],
      'create_journey_map': [
        // Just describing or planning (not creating)
        'explain journey map', 'describe journey map', 'what is journey map',
        'learn about journey map', 'understand journey map',
      ],
      'create_wireframe': [
        // Research activities (not design)
        'interview', 'conduct interview', 'user interview',
        'research', 'user research', 'conduct research',
        'user testing', 'usability testing', 'test wireframe',
        'feedback on wireframe', 'validate wireframe',
        // ❌ NEGATIVE: Process flows (use flowchart)
        'map checkout', 'map payment', 'map registration', 'map process', 'map flow',
        'checkout flow', 'payment flow', 'registration flow', 'login flow',
        'process diagram', 'workflow diagram', 'decision tree',
        'flowchart', 'create flowchart', 'process flowchart',
        // ❌ NEGATIVE: Information Architecture (use IA tool)
        'information architecture', 'site structure', 'site map', 'sitemap',
        'content hierarchy', 'navigation structure', 'page hierarchy',
        // ❌ NEGATIVE: User flows (use user flow tool)
        'user flow diagram', 'navigation flow diagram', 'screen flow diagram',
        // ❌ NEGATIVE: Journey maps
        'journey map', 'customer journey', 'experience map',
      ],
      'visualize_data': [
        // Just collecting/analyzing data (not visualizing)
        'collect data', 'gather data', 'analyze without chart',
        'report data', 'present data in text',
      ],
      'analyze_competitors': [
        // Just listing or mentioning (not analyzing) - Use research_competitors instead
        'list competitor', 'name competitor',
        'mention competitor',
      ],
      'research_competitors': [
        // Already know specific competitors - Use analyze_competitors instead
        'analyze specific', 'compare with specific',
        'benchmark against specific', 'study these competitor',
        'given competitor', 'following competitor', 'these competitor',
      ],
      'create_mind_map': [
        // Just talking about ideas (not mapping them)
        'discuss idea', 'talk about idea', 'explain idea',
        'list idea', 'mention idea',
      ],
      'create_user_flow': [
        // Just describing flow (not creating diagram) OR complex process flows
        'explain flow', 'describe flow', 'talk about flow',
        'what is user flow', 'understand flow',
        // ✅ STRICT NEGATIVE: Complex process flows MUST use create_flowchart
        // Use phrases (not single words) to avoid false negatives
        'checkout flow', 'checkout path', 'checkout process',
        'payment flow', 'payment process', 'registration flow',
        'login flow', 'login process', 'error flow', 'error path',
        'guest flow', 'guest vs logged', 'guest checkout',
        'decision point', 'decision flow', 'branching flow',
        'map checkout', 'map payment', 'map registration',
      ],
      'create_flowchart': [
        // Just describing flowchart (not creating) OR UI design (not process)
        'explain flowchart', 'describe flowchart', 'what is flowchart',
        'understand flowchart', 'learn about flowchart',
        // Negative: UI/wireframe tasks
        'wireframe', 'mockup', 'prototype', 'ui design',
        'screen design', 'layout',
        // Negative: Site structure (IA)
        'site structure', 'site map', 'information architecture',
        'navigation menu', 'page hierarchy',
      ],
      'create_information_architecture': [
        // Just describing IA (not creating diagram)
        'explain IA', 'describe IA', 'what is information architecture',
        'understand IA', 'learn about IA',
        // ❌ NEGATIVE: UI design (use wireframe)
        'wireframe', 'mockup', 'prototype', 'ui design', 'screen design',
        'checkout wireframe', 'login wireframe', 'payment wireframe',
        // ❌ NEGATIVE: Process flows (use flowchart)
        'flowchart', 'process diagram', 'workflow', 'decision tree',
        'map checkout', 'map payment', 'checkout flow', 'payment flow',
        // ❌ NEGATIVE: User flows
        'user flow', 'navigation flow', 'screen flow',
      ],
      'create_persona': [
        // Just talking about personas (not creating them)
        'explain persona', 'describe persona', 'what is persona',
        'understand persona', 'learn about persona',
        // ❌ NEGATIVE: Interview activities (use interview tool)
        'conduct interview', 'interview user', 'talk to user',
        'speak with user', 'interview customer',
        // ❌ NEGATIVE: Survey activities (use survey tool)
        'conduct survey', 'survey user', 'questionnaire',
      ],
      'create_heuristic_evaluation': [
        // Just talking about heuristics (not evaluating)
        'explain heuristic', 'describe heuristic', 'what is heuristic',
        'understand heuristic', 'learn about heuristic',
        'list heuristic', 'nielsen heuristic list',
        // ❌ NEGATIVE: Usability testing (different from expert evaluation)
        'usability testing', 'user testing', 'test with user',
        'conduct usability test', 'run usability test',
      ],
    };

    // Helper: Smart keyword matching with word boundaries and stemming
    const matchesKeyword = (text: string, keyword: string): boolean => {
      // Escape special regex characters in keyword
      const escapedKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      
      // ✅ FIX: Handle multi-word keywords (e.g., "map checkout", "user flow")
      if (keyword.includes(' ')) {
        // Multi-word: match exact phrase with flexible spacing
        const words = escapedKeyword.split('\\ '); // Split by escaped space
        const flexiblePattern = words.join('\\s+'); // Allow any whitespace between words
        const pattern = new RegExp(
          `\\b${flexiblePattern}(s|es|ing|ed)?\\b`,
          'i' // case-insensitive
        );
        return pattern.test(text);
      } else {
        // Single word: use strict word boundaries
        const pattern = new RegExp(
          `\\b${escapedKeyword}(s|es|ing|ed)?\\b`,
          'i' // case-insensitive
        );
        return pattern.test(text);
      }
    };

    // Score each tool based on keyword matches
    const scores = deliverableTools.map(tool => {
      const toolName = tool.function.name;
      const keywords = toolKeywords[toolName] || [];
      const negatives = negativeKeywords[toolName] || [];
      
      // ✅ ENHANCED: Count positive matches with priority weighting
      // Multi-word keywords get higher weight (more specific = more reliable)
      let positiveScore = 0;
      for (const keyword of keywords) {
        if (matchesKeyword(text, keyword)) {
          // Multi-word keywords (more specific) get 2x weight
          const weight = keyword.includes(' ') ? 2 : 1;
          positiveScore += weight;
        }
      }
      
      // ✅ ENHANCED: Negative matches get heavy penalty (3x weight)
      // If any negative keyword matches, tool should NOT be used
      const negativeMatches = negatives.filter(keyword => matchesKeyword(text, keyword)).length;
      const negativePenalty = negativeMatches * 3;
      
      // ✅ ENHANCED: Final score calculation
      // If negative matches exist, heavily penalize (but don't completely eliminate)
      const finalScore = negativeMatches > 0 
        ? positiveScore - negativePenalty - 10 // Heavy penalty if negatives exist
        : positiveScore;
      
      return { 
        tool, 
        score: finalScore,
        positiveScore,
        negativeMatches,
      };
    });

    // Sort by score (highest first)
    scores.sort((a, b) => b.score - a.score);

    // If no keywords matched OR all scores are negative, fall back to safest tool
    if (scores[0].score <= 0) {
      // ✅ FIXED: More intelligent priority order
      // Choose tools that are safe for generic tasks, prioritize by design specificity
      const priorityOrder = [
        'create_wireframe',     // ✨ HIGHEST: UI/UX design deliverables (most specific)
        'create_flowchart',     // ✨ HIGH: Process flows with decision branches
        'create_user_flow',     // ✨ MEDIUM: Simple navigation flows
        'create_information_architecture', // ✅ Site structure/hierarchy
        'visualize_data',       // ✅ Good for analysis/metrics tasks
        'create_journey_map',   // ✅ Good for synthesis tasks
        'create_mind_map',      // ✅ Generic - good for organizing thoughts
        'create_ai_survey',     // Survey is less invasive than interview
        'conduct_ai_interview', // Only if nothing else fits
        'analyze_competitors',
      ];

      for (const toolName of priorityOrder) {
        const tool = deliverableTools.find(t => t.function.name === toolName);
        if (tool) {
          logger.warn('⚠️ No clear tool match - using fallback priority', {
            toolName,
            reason: 'No positive keyword matches, task may not need a deliverable tool',
            taskText: taskText.substring(0, 100),
          });
          return tool;
        }
      }
    }

    logger.info('📌 Selected deliverable tool by keywords', {
      toolName: scores[0].tool.function.name,
      score: scores[0].score,
      reason: 'Best keyword match',
    });

    return scores[0].tool;
  }

  /**
   * Map tool registry tools to OpenAI API format
   * 
   * @param registryTools - Tools from SDK (with definition property) or DynamicToolRegistry
   * @returns OpenAI ChatCompletionTool format
   */
  static convertToolsToOpenAIFormat(registryTools: unknown[]): ChatCompletionTool[] {
    return registryTools.map(tool => {
      // Type-safe access to tool properties
      const toolObj = tool as Record<string, unknown>;
      
      // ✅ Handle standard OpenAI format (already has type: 'function')
      if (toolObj.type === 'function' && toolObj.function) {
        return tool as ChatCompletionTool;
      }

      // Legacy/SDK format support
      const toolDef = (toolObj.definition || toolObj) as {
        name: string;
        description: string;
        parameters: Record<string, unknown>;
      };
      
      return {
        type: 'function' as const,
        function: {
          name: toolDef.name,
          description: toolDef.description,
          parameters: toolDef.parameters,
        },
      };
    });
  }
}

