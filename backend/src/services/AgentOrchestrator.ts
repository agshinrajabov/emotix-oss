// 🗑️ Cleaned up: OpenAI Agents SDK removed
// import { CustomAgentRuntime } from './CustomAgentRuntime'; // 🔥 REMOVED: Using DirectOpenAI only
import { PersonaEngine } from '../framework/persona/PersonaEngine';
import { Agent as AgentModel } from '../models/Agent';
import { Task } from '../models/Task';
import { Deliverable } from '../models/Deliverable';
// import { AgentConnection } from '../models/AgentConnection'; // 🔥 REMOVED: Agent handoffs disabled
import { ResearchSource } from '../models/ResearchSource';
import { logger } from '../config/logger';
import { AgentFactory } from './AgentFactory';
import { DynamicToolRegistry } from './DynamicToolRegistry';
import { QualityValidator } from './QualityValidator';
import { MemoryService } from './MemoryService';
import { RateLimitHandler } from './RateLimitHandler';
import { AppDataSource } from '../config/database';
import { AgentActionService } from './AgentActionService';
import { UserQuota } from '../models/UserQuota';
import { emitToWorkspace, emitAnalyticsUpdate } from '../websocket/WebSocketService';
import { deliverableService } from './DeliverableService';
import { DirectOpenAIService } from './DirectOpenAIService';
import { ToolExecutionService } from './ToolExecutionService';
import { ErrorFormatter } from '../utils/errorHandling';
import { isObject } from '../utils/typeGuards';
import type { ToolDefinition } from '../types/tools';
import type { QualityAssessment } from '../types/services';
import { ToolModelRegistry } from './ToolModelRegistry';
import { AdaptiveTimeoutService } from './AdaptiveTimeoutService';
import { PlanConfigService } from './PlanConfigService';
import { deliveryPackageService } from './DeliveryPackageService'; // ✅ CRITICAL FIX: Static import
import { ToolDependencyManager } from './ToolDependencyManager';
import { workflowExecutionService } from './WorkflowExecutionService';
import { ContextBuilder } from './ContextBuilder';

/**
 * AgentOrchestrator - Manages the lifecycle and execution of dynamic AI agents.
 * 
 * HYBRID APPROACH:
 * - For deliverable-generating tasks: Uses Direct OpenAI API with tool_choice: "required"
 * - For other tasks: Uses Direct OpenAI API
 */
export class AgentOrchestrator {
  // private activeAgents: Map<string, any> = new Map(); // 🗑️ Removed SDK cache
  private dynamicToolRegistry: DynamicToolRegistry;
  public static currentTaskContext: Map<string, Task> = new Map(); // Store current task for each agent
  public static currentAgentContext: Map<string, string> = new Map(); // Store agent ID for task ID (for tool cost tracking)
  
  // 🔧 NEW: Track tool usage per agent for validation
  public static toolUsageHistory: Map<string, Map<string, number>> = new Map(); // agentId -> toolName -> count
  
  // 🛑 NEW: Track cancelled/deleted tasks to stop execution immediately
  public static cancelledTasks: Set<string> = new Set(); // taskId -> true if cancelled/deleted

  // Rate-limit DB queries for cancellation checks (max once per 10s per task)
  private static cancellationCheckCache: Map<string, { result: boolean; timestamp: number }> = new Map();

  // 🔥 FIX: Store pending web search extractions to process after final output
  public static pendingWebSearchExtractions: Map<string, {
    task: Task;
    agent: AgentModel;
    toolResult: any;
    toolArgs: any;
  }> = new Map();

  /**
   * 🧹 Clean up static maps for a completed/failed/cancelled task to prevent memory leaks
   */
  static cleanupTaskResources(taskId: string): void {
    AgentOrchestrator.cancelledTasks.delete(taskId);
    AgentOrchestrator.cancellationCheckCache.delete(taskId);
    AgentOrchestrator.pendingWebSearchExtractions.delete(taskId);
    AgentOrchestrator.currentTaskContext.delete(taskId);
    AgentOrchestrator.currentAgentContext.delete(taskId);
  }
  private static readonly KNOWN_TOOL_NAMES = new Set<string>([
    'web_search',
    'analyze_competitors',
    // 'research_competitors', // REMOVED: Serper tool disabled (User Request)
    'create_comparison_matrix', // ✅ NEW: Competitor comparison table
    'conduct_ai_interview',
    'create_ai_survey',
    'create_journey_map',
    'create_user_flow',
    'create_mind_map',
    'create_table',
    'visualize_data',
    'create_information_architecture',
    'create_flowchart',
    'create_wireframe', // Low-fidelity wireframes
    'create_ui_design', // ✅ NEW: High-fidelity UI designs (Gemini 3 Pro)
    'create_heuristic_evaluation', // ✅ NEW: Nielsen's 10 heuristics evaluation
    'create_persona', // ✅ NEW: UX persona creation
    'organize_team_meeting',
    'create_meta_ads_campaign', // 🆕 Marketing tools
    'create_ad_creative',
    'create_landing_page',
    'create_email_template',
  ]);

  constructor() {
    this.dynamicToolRegistry = new DynamicToolRegistry();
  }

  /**
   * 🤖 AI-POWERED TOOL DETECTION (Professional, Future-Proof)
   * 
   * Intelligently detects which tool a task requires using LLM reasoning.
   * This ensures tasks always use the correct tool, even if requiredTool
   * field is missing in the database.
   * 
   * @param taskId - Task ID (optional, for cancellation)
   * @returns Detected tool name or null
   */
  private async detectRequiredTool(title: string, description: string, taskId?: string, workspaceId?: string): Promise<string | null> {
    try {
      const { UnifiedAIService } = require('../framework/integration/UnifiedAIService');
      const { JSONRepair } = require('../utils/jsonRepair');
      const { ReportConfigService } = require('./ReportConfigService');
      
      // 🎯 Get available tools from ReportConfigService (SINGLE SOURCE OF TRUTH)
      const registeredTools = ReportConfigService.getAllToolNames();
      
      // Build tool descriptions dynamically from the registry
      const availableTools = registeredTools.map((toolName: string) => {
        const config = ReportConfigService.getToolConfig(toolName);
        return {
          name: toolName,
          description: config?.displayName || toolName,
          reportType: config?.reportType || 'research',
        };
      });

      const prompt = `You are an expert UX research tool selector. Analyze the task and determine which professional tool is MOST APPROPRIATE.

**Task Title:** ${title}
**Task Description:** ${description}

**Available Tools:**
${availableTools.map((t: { name: string; description: string; reportType: string }) => `- ${t.name}: ${t.description} (produces ${t.reportType} report)`).join('\n')}

**Selection Rules (PRIORITY ORDER - check top to bottom):**
1. If task mentions "persona", "user persona", "target user", "customer persona", "buyer persona", "user profile", "user archetype" → choose 'create_persona' (HIGHEST PRIORITY for persona tasks)
2. If task mentions "heuristic evaluation", "usability evaluation", "ux evaluation", "design audit", "expert review", "nielsen" → choose 'create_heuristic_evaluation' (HIGHEST PRIORITY for evaluation tasks)
3. If task mentions "information architecture", "IA", "site structure", "sitemap", "content hierarchy", "app structure" → choose 'create_information_architecture'
4. If task says "analyze competitors" or "research competitors" → choose 'research_competitors' (auto-discovery)
5. If task gives specific competitor names → choose 'analyze_competitors'
6. If task is about interviews/talking to users (NOT persona creation) → choose 'conduct_ai_interview'
7. If task is about surveys/questionnaires → choose 'create_ai_survey'
8. ⚠️ CRITICAL DESIGN TOOL SELECTION:
   - If task mentions "high-fidelity", "high fidelity", "polished design", "production-ready design", "visual design", "UI design" (when context implies visual polish) → choose 'create_ui_design' (HIGHEST PRIORITY for polished designs)
   - If task explicitly mentions "wireframe" or "low-fidelity" → choose 'create_wireframe'
   - If task just says "design" or "mockup" without context → analyze intent: polished/visual → 'create_ui_design', structure/layout → 'create_wireframe'
9. If task mentions journey/experience map → choose 'create_journey_map'
10. If task mentions flow/process diagram → choose 'create_flowchart'
11. If task is about data/metrics/charts → choose 'visualize_data'
12. If task is about brainstorming/ideation/mind mapping → choose 'create_mind_map'
13. Choose the MOST SPECIFIC tool for the task
14. If no specific tool is clearly needed, return null

**IMPORTANT**: "Create persona" tasks should use 'create_persona', NOT 'conduct_ai_interview'. Persona creation is about defining a fictional user archetype, not conducting actual interviews.

Respond in JSON format:
{
  "selectedTool": "tool_name" or null,
  "confidence": 0-100,
  "reasoning": "Brief explanation of why this tool was selected"
}`;

      // ✅ Use cost-effective model for tool selection
      const aiResponse = await UnifiedAIService.complete({
        taskTitle: 'Tool selection',
        taskDescription: title,
        taskId,
        workspaceId,
        systemPrompt: 'You are an expert UX tool selector. Always return valid JSON.',
        userPrompt: prompt,
        priority: 'cost',
        temperature: 0.2,
        jsonMode: true,
        // 🛑 NEW: Pass cancellation callback
        checkCancellation: taskId ? async () => AgentOrchestrator.isTaskCancelled(taskId) : undefined,
      });

      const repairResult = JSONRepair.repairAndParse(aiResponse.content || '{}');
      const result = repairResult.success ? repairResult.data : {};

      if (result.selectedTool && result.confidence >= 70) {
        logger.info('🤖 AI selected required tool', {
          tool: result.selectedTool,
          confidence: result.confidence,
          reasoning: result.reasoning,
          title,
        });
        return result.selectedTool;
      }

      logger.info('🤖 AI could not confidently select a tool', {
        confidence: result.confidence,
        reasoning: result.reasoning,
        title,
      });
      return null;

    } catch (error) {
      logger.error('❌ AI tool detection failed, falling back to pattern matching', {
        error: error instanceof Error ? error.message : 'Unknown error',
        title,
      });
      
      // ✅ FALLBACK: Simple pattern matching
      const titleLower = title.toLowerCase();
      const descLower = (description || '').toLowerCase();
      const combined = `${titleLower} ${descLower}`;
      
      // Pattern matching for common cases (in priority order)
      // 1. Persona creation (HIGHEST PRIORITY for persona tasks)
      if (combined.includes('persona') || combined.includes('user profile') || combined.includes('target user') || combined.includes('user archetype')) {
        return 'create_persona';
      }
      // 2. Heuristic evaluation (HIGHEST PRIORITY for evaluation tasks)
      if (combined.includes('heuristic') || combined.includes('usability evaluation') || combined.includes('ux evaluation') || combined.includes('design audit')) {
        return 'create_heuristic_evaluation';
      }
      // 3. Information architecture
      if (combined.includes('information architecture') || combined.includes(' ia ') || combined.includes('site structure') || combined.includes('sitemap')) {
        return 'create_information_architecture';
      }
      // 4. Competitor research
      if (combined.includes('research') && (combined.includes('competitor') || combined.includes('competitive'))) {
        return 'research_competitors';
      }
      if (combined.includes('analyze') && combined.includes('competitor')) {
        return 'research_competitors'; // Default to research (safer)
      }
      // 5. Interviews (NOT for persona creation - already handled above)
      if (combined.includes('interview') || combined.includes('talk to')) {
        return 'conduct_ai_interview';
      }
      if (combined.includes('survey') || combined.includes('questionnaire')) {
        return 'create_ai_survey';
      }
      if (combined.includes('wireframe') || combined.includes('mockup')) {
        return 'create_wireframe';
      }
      if (combined.includes('journey') && combined.includes('map')) {
        return 'create_journey_map';
      }
      if (combined.includes('flow') || combined.includes('flowchart')) {
        return 'create_flowchart';
      }
      
      return null; // Graceful fallback
    }
  }

  /**
   * Get tool usage history for an agent
   */
  public static getToolUsageHistory(agentId: string): Map<string, number> {
    return this.toolUsageHistory.get(agentId) || new Map();
  }

  /**
   * Clear tool usage history for an agent (called at task start)
   */
  public static clearToolUsageHistory(agentId: string): void {
    this.toolUsageHistory.delete(agentId);
  }

  /**
   * Record tool usage for an agent
   */
  public static recordToolUsage(agentId: string, toolName: string): void {
    if (!this.toolUsageHistory.has(agentId)) {
      this.toolUsageHistory.set(agentId, new Map());
    }
    const agentHistory = this.toolUsageHistory.get(agentId)!;
    const currentCount = agentHistory.get(toolName) || 0;
    agentHistory.set(toolName, currentCount + 1);
  }

  /**
   * 🔄 LEGACY: Synchronous keyword-based tool extraction (fallback)
   * 
   * NOTE: This is only used as a fallback when semantic detection fails.
   * It extracts tool names from task description patterns like "use X tool to..."
   */
  private extractRequiredToolNameSync(task?: Task): string | null {
    // Try to extract from description pattern first
    const description = task?.description;
    if (description) {
      const match = description.match(/use\s+(?:the\s+)?([a-z0-9_\-]+)(?:\s+tool)?\s+to/i);
      if (match) {
        const toolName = match[1].toLowerCase();
        if (AgentOrchestrator.KNOWN_TOOL_NAMES.has(toolName)) {
          logger.info('✅ Extracted requiredTool from description pattern', {
            taskId: task?.id,
            requiredTool: toolName,
          });
          return toolName;
        }
      }
    }

    // Fallback to cached value only if no pattern found
    if (task?.requiredTool) {
      const toolName = task.requiredTool.toLowerCase();
      if (AgentOrchestrator.KNOWN_TOOL_NAMES.has(toolName)) {
        logger.info('✅ Using cached requiredTool as last resort', {
          taskId: task.id,
          requiredTool: toolName,
        });
        return toolName;
      }
    }

      return null;
    }

  /**
   * 🧠 NEW: AI-powered semantic tool detection
   * 
   * Uses AI to understand task INTENT and select the best tool.
   * No hardcoded keywords - pure semantic understanding.
   * 
   * ✅ PRIORITY: If task.requiredTool is already set in database, USE IT!
   * This prevents semantic detection from overriding the correct tool.
   * 
   * @param task - The task to analyze
   * @param availableTools - Optional list of available tools
   * @param agentRole - Optional agent role for role-aware tool selection
   */
  private async extractRequiredToolNameAsync(task?: Task, availableTools?: any[], agentRole?: string): Promise<string | null> {
    // No task = no semantic analysis possible
    if (!task?.title) {
      // Fallback to cached value if no title to analyze
      if (task?.requiredTool) {
        const toolName = task.requiredTool.toLowerCase();
        // 🔐 PRIORITY 1: ABSOLUTE - Use explicit tool even without KNOWN_TOOL_NAMES check
        logger.info('🔐 P1: Using explicit requiredTool (ABSOLUTE priority, no title)', {
          taskId: task.id,
          requiredTool: toolName,
        });
        return toolName;
      }
      return null;
    }

    // 🔐 PRIORITY 1: ABSOLUTE - Explicit requiredTool from workflow/database
    // NEVER override this with semantic detection. This is set by:
    // - Workflow node's toolHint
    // - Database task.requiredTool
    // - WorkflowBlueprint system
    if (task.requiredTool) {
      const toolName = task.requiredTool.toLowerCase();
      // 🔐 NO KNOWN_TOOL_NAMES check - trust the explicit tool unconditionally
      logger.info('🔐 P1: Using explicit requiredTool (ABSOLUTE priority, non-overridable)', {
        taskId: task.id,
        taskTitle: task.title,
        requiredTool: toolName,
        source: 'workflow/database',
        priority: 'P1_EXPLICIT',
      });
      return toolName;
    }

    try {
      // Import semantic selector
      const { SemanticToolSelector } = await import('./SemanticToolSelector');
      
      // Convert available tools to OpenAI format if provided
      let toolsForSelection = availableTools;
      if (!toolsForSelection || toolsForSelection.length === 0) {
        // Create minimal tool list from known tools
        toolsForSelection = Array.from(AgentOrchestrator.KNOWN_TOOL_NAMES).map(name => ({
          type: 'function' as const,
          function: { name, description: '', parameters: { type: 'object', properties: {} } }
        }));
      }

      const result = await SemanticToolSelector.selectTool(
        task.title,
        task.description || undefined,
        toolsForSelection,
        agentRole, // ✅ FIX: Pass agent role for role-aware selection
        (task as any).project?.projectCategory // 🆕 Pass project category for category-aware boosting
      );

      if (result.selectedTool && AgentOrchestrator.KNOWN_TOOL_NAMES.has(result.selectedTool)) {
        // 🔒 ENFORCEMENT CHECK: Validate and potentially override tool selection
        const enforcement = SemanticToolSelector.enforceToolSelection(
          result.selectedTool,
          task.title,
          task.description || '',
          toolsForSelection, // ✅ FIX: Pass available tools
          agentRole
        );
        
        if (!enforcement.allowed && enforcement.correctedTool) {
          logger.warn('🔒 [ENFORCEMENT] Tool selection overridden', {
            taskId: task.id,
            taskTitle: task.title,
            originalTool: result.selectedTool,
            correctedTool: enforcement.correctedTool,
            reason: enforcement.reason,
          });
          return enforcement.correctedTool;
        }
        
        if (enforcement.enforcement === 'warning') {
          logger.info('⚠️ Tool selection warning (not blocked)', {
            taskId: task.id,
            selectedTool: result.selectedTool,
            suggestedTool: enforcement.correctedTool,
            reason: enforcement.reason,
          });
        }
        
        logger.info('🧠 AI semantic tool detection successful', {
          taskId: task.id,
          taskTitle: task.title,
          selectedTool: result.selectedTool,
          confidence: result.confidence,
          reasoning: result.reasoning.substring(0, 100),
          enforcement: enforcement.enforcement,
        });
        return result.selectedTool;
      }
    } catch (error) {
      logger.warn('⚠️ Semantic tool detection failed, using sync fallback', {
        taskId: task?.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
    
    // Fallback to sync extraction
    return this.extractRequiredToolNameSync(task);
  }

  /**
   * Prepares the context (System Prompt & Tools) for the CustomAgentRuntime.
   * Replaces the SDK 'createAgent' method.
   */
  async getAgentContext(agentModel: AgentModel, task?: Task): Promise<{ tools: any[], systemPrompt: string, executors: Map<string, (args: any) => Promise<any>> }> {
    // Validate that workspace is loaded
    if (!agentModel.workspace || !agentModel.workspace.id) {
      throw new Error(`Agent ${agentModel.id} workspace not loaded. Please ensure workspace relation is included.`);
    }

    // 1. Load Tools (WORK TOOLS ONLY - No Agent Handoffs)
    const agentTools = await this.dynamicToolRegistry.getToolsForWorkspace(
      agentModel.workspace.id
    );

    // 🔥 SIMPLIFIED: No agent handoffs - Direct LLM tool calling only
    // This removes the infinite delegation loop issue
    const executors = new Map<string, (args: any) => Promise<any>>();
    const allTools = [...agentTools]; // Only work tools, no transfer_to_* tools

    // 3. Intercept Web Search for Reporting
    // We wrap the standard execution to capture sources for the report
    if (allTools.some(t => t.function.name === 'web_search')) {
      executors.set('web_search', async (args: any) => {
        logger.info('🔍 Intercepting web_search execution for source tracking', { 
          agentId: agentModel.id, 
          taskId: task?.id 
        });
        
        // 1. Execute standard tool
        const result = await ToolExecutionService.executeTool('web_search', args, {
          workspaceId: agentModel.workspace.id,
          userId: task?.assignedTo?.id,
          allowFallback: true,
        });

        // 2. Capture Result for Report Generation (Citation Extraction)
        if (task && result.success) {
           // We store the LAST search result to be processed after the task completes
           // This mimics the previous behavior where the final output + search sources are combined
           AgentOrchestrator.pendingWebSearchExtractions.set(task.id, {
             task,
             agent: agentModel,
             toolResult: result.data,
             toolArgs: args,
           });
           
           logger.info('✅ Captured web_search sources for post-processing', { taskId: task.id });
        }

        return result.data;
      });
    }

    // 4. Generate System Prompt using PersonaEngine
    const systemPrompt = PersonaEngine.generateSystemPrompt(agentModel, task);

    return {
      tools: allTools,
      systemPrompt,
      executors,
    };
  }

  // 🔥 REMOVED: setupAgentHandoffs method - Agent handoffs have been disabled
  // Direct LLM tool calling is now used instead of agent-to-agent delegation

  /**
   * Force stop a running task
   * This will:
   * 1. Remove task from currentTaskContext (stop tracking)
   * 2. Remove agent from activeAgents (cleanup agent instance)
   * 3. Update task status to 'cancelled' in database
   */
  /**
   * 🛑 Check if task is cancelled or deleted
   * Used during long-running operations to abort early
   */
  static async isTaskCancelled(taskId: string): Promise<boolean> {
    // Check in-memory Set first (fast, always accurate for explicit cancellations)
    if (AgentOrchestrator.cancelledTasks.has(taskId)) {
      return true;
    }

    // Rate-limit DB queries to once per 10 seconds per task
    const cached = AgentOrchestrator.cancellationCheckCache.get(taskId);
    if (cached && Date.now() - cached.timestamp < 10000) {
      return cached.result;
    }

    // Check database (slower but more reliable)
    const taskRepo = AppDataSource.getRepository(Task);
    const task = await taskRepo.findOne({
      where: { id: taskId },
      select: ['id', 'status'],
    });

    const isCancelled = !task || task.status === 'cancelled';
    if (isCancelled) {
      AgentOrchestrator.cancelledTasks.add(taskId);
    }

    AgentOrchestrator.cancellationCheckCache.set(taskId, { result: isCancelled, timestamp: Date.now() });
    return isCancelled;
  }

  async forceStopTask(taskId: string): Promise<void> {
    try {
      logger.info('🛑 Force stopping task', { taskId });

      // ✅ Add to cancelled set immediately (before database check)
      AgentOrchestrator.cancelledTasks.add(taskId);

      // Find and remove task from currentTaskContext
      for (const [contextTaskId, task] of AgentOrchestrator.currentTaskContext.entries()) {
        if (task.id === taskId) {
          AgentOrchestrator.currentTaskContext.delete(contextTaskId);
          logger.info('✅ Removed task from currentTaskContext', { taskId });
          break;
        }
      }

      // Remove agent from currentAgentContext
      AgentOrchestrator.currentAgentContext.delete(taskId);

      // Find and remove agent from activeAgents if it's for this task
      // Removed legacy activeAgents check
      // CustomAgentRuntime is stateless and checks cancellation via callback

      // Update task status to cancelled in database
      const taskRepo = AppDataSource.getRepository(Task);
      const task = await taskRepo.findOne({ where: { id: taskId } });
      
      if (task) {
        task.status = 'cancelled';
        task.result = 'Task was force stopped by user';
        await taskRepo.save(task);
        logger.info('✅ Task status updated to cancelled', { taskId });
      }

      logger.info('🛑 Task force stopped successfully', { taskId });

    // 🛑 RECURSIVE CANCELLATION: Stop all subtasks
    const subtasks = await taskRepo.find({ where: { parentTaskId: taskId } });
    if (subtasks.length > 0) {
      logger.info('🛑 Recursively stopping subtasks', { parentTaskId: taskId, count: subtasks.length });
      await Promise.all(subtasks.map(t => this.forceStopTask(t.id)));
    }
  } catch (error) {
      logger.error('❌ Failed to force stop task', {
        taskId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      throw error;
    }
  }

  /**
   * 📦 Create delivery package from completed task
   * Called automatically when task completes
   * ✅ FIXED: Using static import for better performance (no dynamic import timeout)
   * ✅ NEW: Runs lightweight quality gate after package creation
   */
  public async createDeliveryPackage(taskOrId: string | Task): Promise<void> {
    const taskId = typeof taskOrId === 'string' ? taskOrId : taskOrId.id;
    logger.info('📦 Auto-creating delivery package for completed task', { taskId });
    
    try {
      const pkg = await deliveryPackageService.createPackageFromTask(taskId);
      
      // 🔧 DYNAMIC: Handle placeholder packages (when subtasks aren't complete yet)
      if (pkg.id === 'pending-subtasks') {
        logger.info('⏳ Package creation deferred - subtasks still in progress', {
          taskId,
          packageId: pkg.id,
          title: pkg.title,
        });
        return; // Don't log as "created" - it's just a placeholder
      }
      
      logger.info('✅ Delivery package created successfully', {
        taskId,
        packageId: pkg.id,
        artifactCount: pkg.artifacts?.length || 0, // ✅ Safe access
        title: pkg.title,
      });

      // 🚦 NEW: Run lightweight quality gate (async - non-blocking)
      // This validates the package and flags for human review if needed
      this.runQualityGate(pkg.id).catch((err) => {
        logger.warn('⚠️ Quality gate failed (non-critical)', {
          packageId: pkg.id,
          error: err instanceof Error ? err.message : 'Unknown',
        });
      });
    } catch (error) {
      // Non-critical error - log but don't fail task
      logger.error('❌ Delivery package creation failed', {
        taskId,
        error: ErrorFormatter.getMessage(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
    }
  }

  /**
   * 🚦 Run lightweight quality gate on a delivery package
   * Non-blocking - runs in background after package creation
   */
  private async runQualityGate(packageId: string): Promise<void> {
    try {
      // Dynamic import to avoid circular dependencies
      const { LightweightQualityGate } = await import('./LightweightQualityGate');
      
      const result = await LightweightQualityGate.validatePackage(packageId);
      
      logger.info('🚦 Quality gate completed', {
        packageId,
        score: result.score,
        level: result.level,
        needsHumanReview: result.needsHumanReview,
        autoApproved: result.autoApproved,
      });
    } catch (error) {
      logger.error('❌ Quality gate error', {
        packageId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  /**
   * Runs a task for a specific agent using Direct OpenAI API integration.
   * This method handles the agent's execution loop, including tool calls and communication.
   * @param agentId - The ID of the agent (or task ID if task parameter is omitted)
   * @param task - The task to run (or continuation context if this is a string)
   * @param continuationContext - Optional context to append (e.g., approval feedback)
   */
  async runTask(agentId: string, task: Task | string, continuationContext?: string): Promise<any> {
    // Handle overloaded parameters: if task is a string, treat agentId as taskId
    let actualTask: Task;
    let actualAgentId: string;
    let actualContinuationContext: string | undefined;

    if (typeof task === 'string') {
      // Called as: runTask(taskId, continuationContext)
      const taskId = agentId;
      actualContinuationContext = task;
      
      const taskRepo = AppDataSource.getRepository(Task);
      const fetchedTask = await taskRepo.findOne({
        where: { id: taskId },
        relations: [
          'assignedTo', 
          'assignedTo.workspace', 
          'assignedTo.reportsTo', 
          'project', 
          'project.workspace',          // ✅ Added for weight tracking
          'project.workspace.owner',    // ✅ Added for weight tracking
          'parentTask'
        ],
      });
      
      if (!fetchedTask || !fetchedTask.assignedTo) {
        throw new Error(`Task ${taskId} not found or has no assigned agent.`);
      }
      
      actualTask = fetchedTask;
      actualAgentId = fetchedTask.assignedTo.id;
    } else {
      // Called as: runTask(agentId, task, continuationContext?)
      actualTask = task;
      actualAgentId = agentId;
      actualContinuationContext = continuationContext;
      
      // 🔥 FIX: Ensure task has project.workspace.owner relation loaded for AgentAction saving and quota updates
      if (!actualTask.project || !actualTask.project.workspace || !actualTask.project.workspace.owner) {
        const taskRepo = AppDataSource.getRepository(Task);
        const reloadedTask = await taskRepo.findOne({
          where: { id: actualTask.id },
          relations: ['project', 'project.workspace', 'project.workspace.owner', 'assignedTo'],
        });
        if (reloadedTask) {
          actualTask = reloadedTask;
        }
      }
    }

    // 🛑 EARLY CANCELLATION CHECK
    if (await AgentOrchestrator.isTaskCancelled(actualTask.id)) {
      logger.warn('🛑 Task execution aborted: Task is cancelled', { taskId: actualTask.id });
      return { output: 'Task cancelled' };
    }

    // 💰 CREDIT GATE CHECK - Ensure user has enough credits before running
    const userId = actualTask.project?.workspace?.owner?.id;
    if (userId) {
      const { CreditService } = await import('./CreditService');
      const config = await CreditService.getConfig();

      // Get task type from requiredTool or default to general task cost
      const taskType = actualTask.requiredTool || 'chatMessage';
      const estimatedCredits = config.taskCreditCosts?.[taskType as keyof typeof config.taskCreditCosts] || 2;

      const balance = await CreditService.getBalance(userId);
      if (balance.total < estimatedCredits) {
        logger.warn('💰 Task execution blocked: Insufficient credits', {
          taskId: actualTask.id,
          taskTitle: actualTask.title,
          requiredCredits: estimatedCredits,
          currentBalance: balance.total,
          userId,
        });
        
        // Update task status to indicate credit issue
        const taskRepo = AppDataSource.getRepository(Task);
        actualTask.status = 'blocked';
        actualTask.result = `Insufficient credits. Required: ${estimatedCredits}, Available: ${balance.total.toFixed(2)}. Please purchase more credits to continue.`;
        await taskRepo.save(actualTask);
        
        throw new Error(`Insufficient credits to run task. Required: ${estimatedCredits}, Available: ${balance.total.toFixed(2)}`);
      }
      
      logger.info('💰 Credit check passed', {
        taskId: actualTask.id,
        estimatedCredits,
        currentBalance: balance.total,
      });
    }

    // 🛡️ EARLY RACE CONDITION FIX: Verify task still exists before doing ANY work
    // This prevents wasted API calls and errors when task was deleted during recovery
    const earlyTaskRepo = AppDataSource.getRepository(Task);
    const taskExistsEarly = await earlyTaskRepo.count({ where: { id: actualTask.id } });
    if (!taskExistsEarly) {
      logger.warn('⚠️ Task was deleted before execution started, aborting runTask', {
        taskId: actualTask.id,
        taskTitle: actualTask.title,
        note: 'Task may have been deleted by user or cleanup process',
      });
      return { output: 'Task was deleted', toolOutputs: [] };
    }

    // ========================================
    // ✅ PROFESSIONAL: AI-POWERED TOOL DETECTION
    // ========================================
    // 🔐 P1 PRIORITY: If task.requiredTool is ALREADY SET (from workflow toolHint),
    // DO NOT run semantic detection - the explicit tool has absolute priority!
    if (actualTask.requiredTool) {
      logger.info('🔐 P1: Skipping semantic detection - explicit requiredTool set', {
        taskId: actualTask.id,
        taskTitle: actualTask.title,
        requiredTool: actualTask.requiredTool,
        source: 'workflow/database',
        priority: 'P1_EXPLICIT',
      });
    } else {
      // Only run semantic detection if NO explicit tool is set
      const detectedTool = await this.detectRequiredTool(actualTask.title, actualTask.description || '', actualTask.id, actualTask.project?.workspace?.id);
      
      if (detectedTool) {
        logger.info('🤖 AI auto-detected required tool (no explicit value)', {
          taskId: actualTask.id,
          taskTitle: actualTask.title,
          detectedTool,
        });
          
        // Save to database for future runs
        const taskRepo = AppDataSource.getRepository(Task);
        actualTask.requiredTool = detectedTool;
        await taskRepo.save(actualTask);
      }
    }

    const agentRepo = AppDataSource.getRepository(AgentModel);
    const agentModel = await agentRepo.findOne({
      where: { id: actualAgentId },
      relations: ['workspace', 'reportsTo'],
    });

    if (!agentModel) {
      throw new Error(`Agent model ${actualAgentId} not found.`);
    }

    // Validate workspace is loaded
    if (!agentModel.workspace) {
      logger.error('Agent workspace not loaded', {
        agentId: actualAgentId,
        agentName: agentModel.name,
        taskId: actualTask?.id,
      });
      throw new Error(`Agent ${actualAgentId} workspace not loaded. Agent may have been deleted or workspace relation is broken.`);
    }

    // ========================================
    // ✅ TOOL-MODEL VALIDATION (Production-Ready)
    // ========================================
    // Validate tool-model compatibility BEFORE agent creation
    // Use already-detected tool from detectRequiredTool or workflow; only fall back to semantic selector if missing
    const requiredToolName = actualTask.requiredTool || await this.extractRequiredToolNameAsync(actualTask, [], agentModel.role);
    if (requiredToolName) {
      const currentModel = agentModel.llmModel || 'gemini-2.0-flash';
      const validation = ToolModelRegistry.validateAndSuggestUpgrade(
        requiredToolName,
        currentModel
      );

      
      if (!validation.isCompatible) {
        logger.warn('⚠️ Tool-Model Incompatibility Detected - Auto-Upgrading', {
          taskId: actualTask.id,
          taskTitle: actualTask.title,
          requiredTool: requiredToolName,
          currentModel,
          suggestedModel: validation.suggestedModel,
          reason: validation.reason,
        });
        
        // Auto-fix: Override agent model to compatible one
        agentModel.llmModel = validation.suggestedModel!;
        
        logger.info('🔧 Model auto-upgraded for tool compatibility', {
          taskId: actualTask.id,
          from: currentModel,
          to: validation.suggestedModel,
          tool: requiredToolName,
          agentModelAfterUpgrade: agentModel.llmModel, // ✅ DIAGNOSTIC LOG
        });
      } else {
        logger.info('✅ Tool-model compatibility validated', {
          taskId: actualTask.id,
          tool: requiredToolName,
          model: currentModel,
        });
      }
    }

    // Create task-specific agent with intelligent model selection
    // This allows cost optimization based on task complexity
    // Prepare agent context (Tools, Prompt, Executors)
    const agentContext = await this.getAgentContext(agentModel, actualTask);
    const agent = { model: agentModel.llmModel }; // Shim for logging if needed

    // 🔥 FIX: Ensure task has project.workspace loaded before storing in currentTaskContext
    // This is critical for tools to access tracking context
    if (!actualTask.project?.workspace?.id) {
      const taskRepo = AppDataSource.getRepository(Task);
      const reloadedTask = await taskRepo.findOne({
        where: { id: actualTask.id },
        relations: ['project', 'project.workspace', 'project.workspace.owner', 'assignedTo', 'parentTask'],
      });
      if (reloadedTask) {
        actualTask = reloadedTask;
        logger.info('🔄 Reloaded task with relations for currentTaskContext', {
          taskId: actualTask.id,
          hasProject: !!actualTask.project,
          hasWorkspace: !!actualTask.project?.workspace,
          workspaceId: actualTask.project?.workspace?.id,
        });
      }
    }

    // Store task context so tools can access it
    AgentOrchestrator.currentTaskContext.set(actualAgentId, actualTask);
    // Store agent ID for task ID (for tool cost tracking)
    AgentOrchestrator.currentAgentContext.set(actualTask.id, actualAgentId);
    
    // 🔧 NEW: Clear tool usage history at task start
    AgentOrchestrator.clearToolUsageHistory(actualAgentId);

    logger.info(`Agent ${agentModel.name} starting task: ${actualTask.title}`, {
      agentId: actualAgentId,
      agentModelId: agentModel.id,
      taskId: actualTask.id,
      hasContinuationContext: !!actualContinuationContext,
      contextMapSize: AgentOrchestrator.currentTaskContext.size,
      contextSetFor: actualAgentId,
      agentIdMatch: actualAgentId === agentModel.id,
    });

    emitToWorkspace(agentModel.workspace.id, 'agent_status_change', {
      agentId: agentModel.id,
      agentName: agentModel.name,
      status: 'working',
      currentTask: actualTask.title,
    });
    
    // ✅ PRODUCTION: Emit initial progress event
    emitToWorkspace(agentModel.workspace.id, 'task_progress', {
      taskId: actualTask.id,
      parentTaskId: actualTask.parentTaskId,
      agentId: agentModel.id,
      agentName: agentModel.name,
      progress: {
        stage: 'initialization',
        message: `Starting task: ${actualTask.title}`,
        percentage: 0,
      },
    });

    const startTime = Date.now();
    let finalOutput: unknown = null;
    let toolOutputs: Array<{ toolName: string; output: unknown; metadata?: Record<string, unknown> }> = []; // 📦 Capture tool outputs for deliverables
    const toolUsageCount = new Map<string, number>();
    const webSearchQueryCounts = new Map<string, number>();
    
    // ✅ DYNAMIC LIMIT: Get web search duplicate threshold from plan
    let WEB_SEARCH_DUP_LIMIT = 3; // Fallback
    try {
      if (actualTask.project?.workspace?.owner?.id) {
        const limits = await PlanConfigService.getLimitsForUser(
          actualTask.project.workspace.owner.id,
          actualTask.project.workspace.id
        );
        WEB_SEARCH_DUP_LIMIT = limits.maxWebSearchDuplicateThreshold;
        logger.debug('✅ Using plan-based web search duplicate limit', {
          limit: WEB_SEARCH_DUP_LIMIT,
        });
      }
    } catch (error) {
      logger.warn('Could not get plan-based web search limit, using default', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
    
    let webSearchDuplicateDetected = false;
    let deliverablesCreatedCount = 0; // ✅ PRODUCTION: Track deliverables for progress reporting

    // 🔧 PRODUCTION: Use ToolDependencyManager for intelligent tool ordering
    const toolDependencyManager = new ToolDependencyManager(requiredToolName);

    const registerToolUsage = (name: string, args?: unknown) => {
      const toolName = name?.toLowerCase?.() ?? name;
      if (!toolName) {
        return;
      }

      const usageCount = (toolUsageCount.get(toolName) || 0) + 1;
      toolUsageCount.set(toolName, usageCount);
      
      // 🔧 NEW: Record tool usage for validation
      AgentOrchestrator.recordToolUsage(agentModel.id, toolName);

      // 🔧 PRODUCTION: Check tool execution order using ToolDependencyManager
      const canExecute = toolDependencyManager.canExecuteTool(toolName);
      
      if (!canExecute.allowed) {
        logger.warn('⚠️ Tool execution blocked by dependency manager', {
          toolName,
          requiredTool: requiredToolName,
          reason: canExecute.reason,
          suggestion: canExecute.suggestion,
          taskId: actualTask.id,
          agentId: agentModel.id,
        });
        
        // 🔥 PRODUCTION FIX: Instead of throwing, log warning and allow
        // The AI should handle this gracefully rather than failing the entire task
        // Old behavior: throw new Error(canExecute.reason);
        // New behavior: Allow but track for analytics
        logger.info('🔄 Allowing tool execution despite order violation (graceful mode)', {
          toolName,
          requiredTool: requiredToolName,
          taskId: actualTask.id,
        });
      }
      
      // Register the tool usage
      toolDependencyManager.registerToolUsage(toolName);

      if (toolName === 'web_search') {
        let queryValue: string | undefined;

        if (typeof args === 'string') {
          try {
            const parsed = JSON.parse(args);
            queryValue = parsed?.query || parsed?.q || parsed?.input;
          } catch {
            queryValue = undefined;
          }
        } else if (args && typeof args === 'object') {
          const candidate = (args as any).query || (args as any).q || (args as any).input;
          if (typeof candidate === 'string') {
            queryValue = candidate;
          }
        }

        if (queryValue) {
          const normalized = queryValue.trim().toLowerCase();
          if (normalized) {
            const duplicationCount = (webSearchQueryCounts.get(normalized) || 0) + 1;
            webSearchQueryCounts.set(normalized, duplicationCount);

            if (duplicationCount > WEB_SEARCH_DUP_LIMIT) {
              webSearchDuplicateDetected = true;
              logger.warn('⚠️ Excessive duplicate web_search query detected', {
                taskId: actualTask.id,
                agentId: agentModel.id,
                query: normalized,
                duplicationCount,
              });
            }
          }
        }
      }
    };

    try {
      // 🧠 STEP 1: Recall relevant memories from past experiences
      logger.info('🧠 Recalling relevant memories for task context', {
        agentId: agentModel.id,
        taskId: actualTask.id,
        taskTitle: actualTask.title,
      });

      const relevantMemories = await MemoryService.recallMemories({
        agent: agentModel,
        query: `${actualTask.title}\n\n${actualTask.description || ''}`,
        limit: 5, // Top 5 most relevant memories
        minSimilarity: 0.65, // Only recall memories with >65% similarity
      });

      const memoryContext = relevantMemories.length > 0
        ? `\n\n━━━━━━ 🧠 RELEVANT PAST LEARNINGS ━━━━━━\n${relevantMemories
            .map(
              (mem, idx) =>
                `\n[Memory ${idx + 1}] (Similarity: ${(mem.similarity * 100).toFixed(0)}%, Relevance: ${(
                  mem.relevance * 100
                ).toFixed(0)}%)\n${mem.title}\n${mem.content}\n`
            )
            .join('\n')}\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n`
        : '';

      logger.info('🧠 Memory recall completed', {
        agentId: agentModel.id,
        taskId: actualTask.id,
        memoriesRecalled: relevantMemories.length,
        avgSimilarity:
          relevantMemories.length > 0
            ? (relevantMemories.reduce((sum, m) => sum + m.similarity, 0) / relevantMemories.length).toFixed(2)
            : 0,
      });

      if (relevantMemories.length > 0) {
        emitToWorkspace(agentModel.workspace.id, 'agent_progress', {
          agentId: agentModel.id,
          agentName: agentModel.name,
          taskId: actualTask.id,
          type: 'memory_recall',
          memoriesCount: relevantMemories.length,
          memories: relevantMemories.map((m) => ({
            title: m.title,
            similarity: m.similarity,
            relevance: m.relevance,
          })),
        });
      }

      // Build comprehensive input with project context
      let projectContext = '';
      if (actualTask.project) {
        const proj = actualTask.project;
        projectContext = `\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n📁 PROJECT CONTEXT\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
        projectContext += `Project: ${proj.name}\n`;
        projectContext += `Description: ${proj.description || 'N/A'}\n`;
        projectContext += `Status: ${proj.status || 'active'}\n`;
        
        // Always include these if available
        if (proj.projectType) projectContext += `Type: ${proj.projectType}\n`;
        if (proj.industry) projectContext += `Industry: ${proj.industry}\n`;
        if (proj.websiteUrl) projectContext += `Website: ${proj.websiteUrl}\n`;
        if (proj.appName) projectContext += `App Name: ${proj.appName}\n`;
        if (proj.stage) projectContext += `Stage: ${proj.stage}\n`;

        // Optional: Target Audience
        if (proj.targetAudience) {
          projectContext += `\n🎯 TARGET AUDIENCE:\n`;
          if (proj.targetAudience.demographics) {
            projectContext += `Demographics: ${proj.targetAudience.demographics}\n`;
          }
          if (proj.targetAudience.userPersonas && proj.targetAudience.userPersonas.length > 0) {
            projectContext += `User Personas: ${proj.targetAudience.userPersonas.join(', ')}\n`;
          }
          if (proj.targetAudience.marketSize) {
            projectContext += `Market: ${proj.targetAudience.marketSize}\n`;
          }
        }

        // Optional: Goals
        if (proj.goals) {
          if (proj.goals.primary || (proj.goals.secondary && proj.goals.secondary.length > 0)) {
            projectContext += `\n🎯 PROJECT GOALS:\n`;
            if (proj.goals.primary) {
              projectContext += `Primary Goal: ${proj.goals.primary}\n`;
            }
            if (proj.goals.secondary && proj.goals.secondary.length > 0) {
              projectContext += `Secondary Goals: ${proj.goals.secondary.join(', ')}\n`;
            }
            if (proj.goals.successMetrics && proj.goals.successMetrics.length > 0) {
              projectContext += `Success Metrics: ${proj.goals.successMetrics.join(', ')}\n`;
            }
          }
        }

        // Optional: Technical Context
        if (proj.technicalContext) {
          if (proj.technicalContext.platform || proj.technicalContext.techStack || proj.technicalContext.integrations) {
            projectContext += `\n🔧 TECHNICAL CONTEXT:\n`;
            if (proj.technicalContext.platform && proj.technicalContext.platform.length > 0) {
              projectContext += `Platforms: ${proj.technicalContext.platform.join(', ')}\n`;
            }
            if (proj.technicalContext.techStack && proj.technicalContext.techStack.length > 0) {
              projectContext += `Tech Stack: ${proj.technicalContext.techStack.join(', ')}\n`;
            }
            if (proj.technicalContext.integrations && proj.technicalContext.integrations.length > 0) {
              projectContext += `Integrations: ${proj.technicalContext.integrations.join(', ')}\n`;
            }
          }
        }

        // Optional: Competitors & References
        if (proj.competitorsAndReferences) {
          if (proj.competitorsAndReferences.competitors || proj.competitorsAndReferences.inspirations || proj.competitorsAndReferences.differentiators) {
            projectContext += `\n🏆 COMPETITORS & REFERENCES:\n`;
            if (proj.competitorsAndReferences.competitors && proj.competitorsAndReferences.competitors.length > 0) {
              projectContext += `Competitors: ${proj.competitorsAndReferences.competitors.join(', ')}\n`;
            }
            if (proj.competitorsAndReferences.inspirations && proj.competitorsAndReferences.inspirations.length > 0) {
              projectContext += `Inspirations: ${proj.competitorsAndReferences.inspirations.join(', ')}\n`;
            }
            if (proj.competitorsAndReferences.differentiators) {
              projectContext += `What Makes Us Different: ${proj.competitorsAndReferences.differentiators}\n`;
            }
          }
        }

        // Optional: Constraints
        if (proj.constraints) {
          if (proj.constraints.budget || proj.constraints.timeline || proj.constraints.teamSize || (proj.constraints.mustHaveFeatures && proj.constraints.mustHaveFeatures.length > 0)) {
            projectContext += `\n⚠️ CONSTRAINTS & REQUIREMENTS:\n`;
            if (proj.constraints.budget) {
              projectContext += `Budget: ${proj.constraints.budget}\n`;
            }
            if (proj.constraints.timeline) {
              projectContext += `Timeline: ${proj.constraints.timeline}\n`;
            }
            if (proj.constraints.teamSize) {
              projectContext += `Team Size: ${proj.constraints.teamSize}\n`;
            }
            if (proj.constraints.mustHaveFeatures && proj.constraints.mustHaveFeatures.length > 0) {
              projectContext += `Must-Have Features: ${proj.constraints.mustHaveFeatures.join(', ')}\n`;
            }
          }
        }

        // Optional: AI Context (user's custom notes)
        if (proj.aiContext) {
          projectContext += `\n💡 ADDITIONAL CONTEXT:\n${proj.aiContext}\n`;
        }

        projectContext += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
      }
      
      // Add continuation context if this is a resumed task
      const continuationPrefix = actualContinuationContext
        ? `\n\n━━━━━━━━━━━━━━━━━━━━━━\n${actualContinuationContext}\n━━━━━━━━━━━━━━━━━━━━━━\n\n`
        : '';

      // Add explicit tool usage reminder based on task keywords
      let toolReminder = '';
      const taskText = `${actualTask.title} ${actualTask.description || ''}`.toLowerCase();

      if (taskText.includes('interview')) {
        toolReminder = '\n\n🔧 REQUIRED: Use conduct_ai_interview tool to create actual interview transcripts.';
      } else if (taskText.includes('survey')) {
        toolReminder = '\n\n🔧 REQUIRED: Use create_ai_survey tool to generate survey responses.';
      } else if (taskText.includes('journey') && (taskText.includes('map') || taskText.includes('emotional'))) {
        toolReminder = '\n\n🔧 REQUIRED: Use create_journey_map tool to create SVG visualization with emotional curves and touchpoints.';
      } else if ((taskText.includes('checkout') || taskText.includes('registration') || taskText.includes('login') || taskText.includes('process')) && (taskText.includes('flow') || taskText.includes('path'))) {
        // ✨ NEW: Flowchart detection - Process flows with decisions, branches, errors
        toolReminder = '\n\n⚠️⚠️⚠️ FLOWCHART REQUIRED ⚠️⚠️⚠️\n\n📊 USE create_flowchart TOOL:\n- For: Checkout flows, registration processes, decision trees\n- Output: Professional flowchart with proper shapes:\n  * Ovals: Start/End\n  * Rectangles: Process steps\n  * Diamonds: Decision points (Yes/No branches)\n  * Arrows: Flow direction with labels\n\n🔧 FEATURES:\n- Guest vs logged-in paths\n- Error handling branches\n- Alternative flows\n- Payment/validation steps\n\n❌ NOT create_user_flow (simple paths) ❌\n❌ NOT create_wireframe (UI mockups) ❌\n❌ NOT create_information_architecture (site hierarchy) ❌\n\n⚠️ YOU MUST USE create_flowchart TOOL ⚠️';
      } else if (taskText.includes('flow') || taskText.includes('navigation') || taskText.includes('screen flow')) {
        // Simple user flow (not checkout/process specific)
        toolReminder = '\n\n🔧 REQUIRED: Use create_user_flow tool to create SVG navigation path diagram.';
      } else if (taskText.includes('wireframe') || taskText.includes('mockup') || taskText.includes('layout')) {
        toolReminder = '\n\n🔧 REQUIRED: Use create_wireframe tool to create SVG UI wireframe mockup.';
      } else if (taskText.includes('data') || taskText.includes('metric') || taskText.includes('analyz')) {
        toolReminder = '\n\n⚠️⚠️⚠️ CHART/VISUALIZATION REQUIRED ⚠️⚠️⚠️\n\n📊 USE visualize_data TOOL:\n- This task requires creating ACTUAL CHARTS (pie chart, bar chart, etc.)\n- DO NOT just write text descriptions of data\n- GENERATE proper visualizations with the visualize_data tool\n\n🎯 PARAMETERS:\n- chartType: "pie" | "bar" | "line" | "donut"\n- title: Chart title\n- data: Array of { label, value, color? }\n\nExample for decision types:\nvisualize_data({\n  chartType: "pie",\n  title: "Decision Types Distribution",\n  data: [\n    { label: "Career", value: 40, color: "#3B82F6" },\n    { label: "Relationships", value: 25, color: "#EC4899" },\n    { label: "Finance", value: 15, color: "#10B981" },\n    { label: "Health", value: 10, color: "#F59E0B" },\n    { label: "Lifestyle", value: 10, color: "#8B5CF6" }\n  ]\n})\n\n⚠️ YOU MUST USE visualize_data TOOL ⚠️';
      } else if (taskText.includes('competitor')) {
        toolReminder = '\n\n🔧 REQUIRED: Use analyze_competitors tool for structured analysis.';
      } else if (taskText.includes('information architecture') || taskText.includes(' ia ') || taskText.includes('site structure') || taskText.includes('content hierarchy') || taskText.includes('sitemap')) {
        // IA: Site/app structure hierarchy
        toolReminder = '\n\n⚠️⚠️⚠️ INFORMATION ARCHITECTURE REQUIRED ⚠️⚠️⚠️\n\n🏗️ USE create_information_architecture TOOL:\n- For: Site/app structure, navigation hierarchy, sitemap, page organization\n- Output: Professional SVG diagram showing hierarchical relationships (parent-child structure)\n\n⚠️ PROFESSIONAL REQUIREMENTS:\n- MINIMUM 3 main sections (e.g., Home, Products, Cart, Checkout, Profile, Support, FAQs, Blog)\n- Think COMPREHENSIVE - include ALL major pages/features of the app/site\n- Add subsections for detailed hierarchy\n- Example: E-commerce → Home, Product Catalog, Cart, Checkout, User Account, Customer Support, FAQs, Blog, About Us\n\n❌ NOT create_flowchart (sequential process flows) ❌\n❌ NOT create_wireframe (UI mockups) ❌\n\n⚠️ YOU MUST USE create_information_architecture TOOL ⚠️';
      } else {
        // Generic reminder for any task
        toolReminder = '\n\n🔧 REMINDER: You MUST use at least ONE professional tool (interview, survey, map, chart, flowchart, etc.). Text-only responses will be rejected.';
      }

      const fullInput = `${continuationPrefix}${actualTask.title}\n\n${actualTask.description || ''}${projectContext}${memoryContext}${toolReminder}`;

      logger.info('Agent input prepared', {
        agentId: agentModel.id,
        taskId: actualTask.id,
        hasProjectContext: !!actualTask.project,
        hasContinuationContext: !!actualContinuationContext,
        hasMemoryContext: relevantMemories.length > 0,
        hasToolReminder: !!toolReminder,
        inputPreview: fullInput.substring(0, 300),
      });

      // 🔥 HYBRID APPROACH: Check if task requires forced tool usage
      let requiresForcedTools = DirectOpenAIService.shouldUseForcedTools(
        actualTask.title,
        actualTask.description || '',
        actualTask // ✅ Pass task object to check requiredTool
      );

      // 🔥 REMOVED: SDK bypass exception - DirectOpenAI now handles ALL tools
      // web_search is now a hosted tool in DirectOpenAIService
      // if (requiresForcedTools) {
      //   const requiredToolName = actualTask.requiredTool || (await this.extractRequiredToolNameAsync(actualTask, []));
      //   if (requiredToolName === 'web_search' || requiredToolName === 'research' || requiredToolName === 'analyze_competitors') {
      //      requiresForcedTools = false;
      //   }
      // }

      if (requiresForcedTools) {
        logger.info('🚀 Using Direct OpenAI API with tool_choice: required', {
          agentId: agentModel.id,
          taskId: actualTask.id,
          taskTitle: actualTask.title,
        });

        // 🔥 SIMPLIFIED: Agent handoffs disabled - no connections needed
        const connections: any[] = []; // Empty - handoffs removed

        // ✅ FIX: Rebuild tools fresh for tool execution
        // Cannot use (agent as any).tools because OpenAI SDK doesn't expose tool list
        // Rebuild the same tools AgentFactory used
        const communicationTools = AgentFactory['buildCommunicationTools'](agentModel, connections, actualTask);
        const researchTools = AgentFactory['buildResearchTools'](agentModel, agentModel.llmModel || 'gemini-2.0-flash');
        const wireframeTools = AgentFactory['buildWireframeTools'](agentModel, actualTask);
        const roleBasedTools = await AgentFactory['buildRoleBasedTools'](agentModel, actualTask);
        const dynamicTools = await this.dynamicToolRegistry.getToolsForWorkspace(agentModel.workspace.id);
        
        const registryTools = [...communicationTools, ...researchTools, ...wireframeTools, ...roleBasedTools, ...dynamicTools];
        
        // 🔧 FIX: Force-include required tool regardless of agent role
        // This prevents fallback to generic professional_document when specific tool is needed
        if (requiredToolName) {
          const hasRequiredTool = registryTools.some(
            (t: any) => t.name === requiredToolName || t.definition?.name === requiredToolName
          );
          
          if (!hasRequiredTool) {
            const { ResearchToolRegistry } = await import('./ResearchToolRegistry');
            const forcedTool = ResearchToolRegistry.getToolByName(requiredToolName);
            if (forcedTool) {
              registryTools.push(forcedTool);
              logger.info('🔧 Force-added required tool (bypassing role check)', {
                toolName: requiredToolName,
                agentRole: agentModel.role,
                taskId: actualTask.id,
              });
            }
          }
        }
        
        logger.info('📦 Retrieved tools from agent', {
          toolCount: registryTools.length,
          communicationCount: communicationTools.length,
          researchCount: researchTools.length,
          wireframeCount: wireframeTools.length,
          roleBasedCount: roleBasedTools.length,
          dynamicCount: dynamicTools.length,
          toolNames: registryTools.map((t: unknown) => (t as ToolDefinition).definition?.name || (t as ToolDefinition).name || 'unknown'),
          toolFormats: registryTools.map((t: unknown) => {
            const tool = t as ToolDefinition;
            return {
              name: tool.definition?.name || tool.name || 'unknown',
              hasDefinition: !!tool.definition,
              hasExecute: !!tool.execute,
              keys: isObject(tool) ? Object.keys(tool).slice(0, 5) : [], // First 5 keys only
            };
          }),
        });
        
        // Skip Direct API if no tools available
        if (!registryTools || registryTools.length === 0) {
          logger.warn('⚠️ No tools available for forced tool usage, falling back to SDK', {
            workspaceId: agentModel.workspace.id,
            taskId: actualTask.id,
          });
          
          // Don't execute Direct API, skip to SDK execution below
        } else {
          // Tools are available, proceed with Direct API
          let openaiTools = DirectOpenAIService.convertToolsToOpenAIFormat(registryTools);

          // 🔒 LAYER 1: CONSTRAINED TOOL PROVISION
          // For CRITICAL tasks, agent receives ONLY the required tool.
          // This prevents agents from choosing wrong tools (e.g., flowchart instead of deploy)
          const CONSTRAINED_TOOL_TASKS = new Set([
            'deploy_to_cloudflare',   // Deployment - MUST actually deploy
            'create_landing_page',    // Landing page - MUST generate HTML
          ]);

          if (requiredToolName && CONSTRAINED_TOOL_TASKS.has(requiredToolName)) {
            const constrainedTools = openaiTools.filter(
              t => t.function?.name === requiredToolName
            );
            
            if (constrainedTools.length > 0) {
              logger.info('🔒 CONSTRAINED TOOL PROVISION: Agent limited to required tool only', {
                taskId: actualTask.id,
                requiredTool: requiredToolName,
                originalToolCount: openaiTools.length,
                constrainedToolCount: constrainedTools.length,
                reason: 'Critical task - preventing wrong tool selection',
              });
              openaiTools = constrainedTools;
            } else {
              logger.error('❌ CONSTRAINED TOOL ERROR: Required tool not in agent toolkit', {
                taskId: actualTask.id,
                requiredTool: requiredToolName,
                availableTools: openaiTools.map(t => t.function?.name).slice(0, 10),
              });
              throw new Error(`Critical tool "${requiredToolName}" not available for this agent`);
            }
          }

          // Build system prompt using PersonaEngine (includes seniority-based style and word count requirements)
          let systemPrompt = PersonaEngine.generateSystemPrompt(agentModel, actualTask);
          
          // 🔒 LAYER 2: SYSTEM PROMPT REINFORCEMENT
          // Even with constrained tools, reinforce in prompt that the tool MUST be called
          if (requiredToolName && CONSTRAINED_TOOL_TASKS.has(requiredToolName)) {
            systemPrompt += `\n\n🚨 CRITICAL REQUIREMENT:
You MUST call the "${requiredToolName}" tool to complete this task.
- Do NOT describe what you would do - actually CALL the tool
- Do NOT use any other tool or skip tool execution
- IMMEDIATELY execute ${requiredToolName} with the required parameters
- Failure to call this specific tool = automatic task failure
- This is a deployment/production task that requires ACTUAL execution`;
          }
          
          // ✅ DIAGNOSTIC: Log model before Direct API call
          logger.info('📊 Direct API model check', {
            agentModelLlmModel: agentModel.llmModel,
            requiredToolName,
            taskId: actualTask.id,
            isConstrainedTask: CONSTRAINED_TOOL_TASKS.has(requiredToolName || ''),
          });

          try {
            // ✅ NEW: Check for multi-tool configuration
            // Use greedy match (.+) to capture the entire JSON object including nested brackets
            const multiToolMatch = actualTask.description?.match(/\[MULTI_TOOL_CONFIG:(\{.+\})\]/);
            let toolResults: any[] = [];
            
            if (multiToolMatch) {
              // 🛑 Check if task was cancelled/deleted before starting multi-tool execution
              if (await AgentOrchestrator.isTaskCancelled(actualTask.id)) {
                logger.warn('🛑 Task was cancelled/deleted, aborting multi-tool execution', {
                  taskId: actualTask.id,
                  taskTitle: actualTask.title,
                });
                throw new Error('Task was cancelled or deleted');
              }

              // 🔧 MULTI-TOOL EXECUTION with data passing!
              let multiToolConfig: { tools: string[]; mode: string };
              try {
                multiToolConfig = JSON.parse(multiToolMatch[1]);
              } catch (parseError) {
                logger.error('❌ Failed to parse MULTI_TOOL_CONFIG JSON', {
                  taskId: actualTask.id,
                  rawMatch: multiToolMatch[1],
                  error: parseError instanceof Error ? parseError.message : 'Unknown error',
                });
                throw parseError;
              }
              logger.info('🔧 Multi-tool execution detected', {
                taskId: actualTask.id,
                tools: multiToolConfig.tools,
                mode: multiToolConfig.mode,
              });

              // Import pipeline service
              const { ToolPipelineService } = await import('./ToolPipelineService');
              
              // Execute pipeline with data passing
              const pipelineResult = await ToolPipelineService.executePipeline(
                actualTask,
                agentModel,
                {
                  requiredTools: multiToolConfig.tools,
                  executionOrder: multiToolConfig.mode === 'multi_tool_parallel' ? 'parallel' : 'sequential',
                  reasoning: 'Multi-tool task from analysis',
                  toolDependencies: [],
                  estimatedComplexity: 'moderate',
                },
                fullInput
              );

              // 🛑 Check if pipeline was cancelled
              if ((pipelineResult as any).cancelled) {
                logger.info('🛑 Pipeline was cancelled, stopping task execution gracefully', {
                  taskId: actualTask.id,
                  completedTools: pipelineResult.results.length,
                });
                actualTask.status = 'cancelled';
                const taskRepo = AppDataSource.getRepository(Task);
                await taskRepo.save(actualTask);
                return { output: 'Task was cancelled by user', toolOutputs: [] };
              }

              // Convert pipeline results to standard format
              toolResults = pipelineResult.results.map(r => ({
                toolName: r.toolName,
                toolArgs: {},
                toolResult: r.output,
                alreadyExecuted: true,
              }));

              logger.info('✅ Multi-tool pipeline completed', {
                taskId: actualTask.id,
                totalTools: pipelineResult.results.length,
                successful: pipelineResult.results.filter(r => r.success).length,
              });
            } else if (requiredToolName === 'create_wireframe') {
              // 🎨 NEW: Multi-screen wireframe detection and pipeline
              const { MultiScreenWireframePipeline } = await import('./MultiScreenWireframePipeline');

              // 🎯 Pass project context + parent task for better product-level detection
              if (MultiScreenWireframePipeline.isMultiScreenTask(actualTask.title, actualTask.description || '', actualTask.project, actualTask.parentTask ? { title: actualTask.parentTask.title, description: actualTask.parentTask.description } : undefined)) {
                logger.info('🎨 Multi-screen wireframe flow detected, using pipeline', {
                  taskId: actualTask.id,
                  taskTitle: actualTask.title,
                });

                // Plan screens with AI
                const screens = await MultiScreenWireframePipeline.planScreens(
                  actualTask.title,
                  actualTask.description || '',
                  actualTask.project,
                  actualTask.project?.workspace?.id,
                );

                // Get device type from project settings
                const deviceType = MultiScreenWireframePipeline.getDeviceTypeFromProject(actualTask.project);

                // Execute multi-screen generation
                const wireframeResults = await MultiScreenWireframePipeline.executeMultiScreen(
                  screens, actualTask, agentModel, deviceType
                );

                // results will be processed by the main loop below
                toolResults = wireframeResults.map(r => ({
                  toolName: 'create_wireframe',
                  toolArgs: { pageName: r.screenName },
                  toolResult: r.result,
                  alreadyExecuted: true,
                }));

                logger.info('✅ Multi-screen wireframe pipeline completed', {
                  taskId: actualTask.id,
                  screensGenerated: wireframeResults.length,
                });
              } else {
                // Single wireframe - use standard execution
                toolResults = await DirectOpenAIService.runWithForcedTools(
                  systemPrompt,
                  fullInput,
                  openaiTools,
                  {
                    model: agentModel.llmModel || 'gpt-4-turbo-preview',
                    temperature: agentModel.temperature || 0.7,
                    checkCancellation: async () => AgentOrchestrator.isTaskCancelled(actualTask.id),
                  },
                  actualTask.project?.workspace?.owner?.id,
                  actualTask.project?.workspace?.id,
                  requiredToolName,
                  { task: actualTask, agent: agentModel }
                );
              }
            } else {
              // Standard single-tool execution
              toolResults = await DirectOpenAIService.runWithForcedTools(
              systemPrompt,
              fullInput,
              openaiTools,
              {
                model: agentModel.llmModel || 'gpt-4-turbo-preview',
                temperature: agentModel.temperature || 0.7,

                // 🛑 NEW: Pass cancellation callback
                checkCancellation: async () => AgentOrchestrator.isTaskCancelled(actualTask.id),
              },
              actualTask.project?.workspace?.owner?.id,
              actualTask.project?.workspace?.id,
              requiredToolName, // ✅ PRODUCTION FIX: Pass explicit tool requirement
              { task: actualTask, agent: agentModel } // ✅ NEW: Inject context for wireframe tool
            );
            }

          // Process tool results and create deliverables
          // ⚠️ IMPORTANT: Direct API returns toolArgs + toolResult from OpenAI-executed tools
          const totalTools = toolResults.length;
          let processedTools = 0;
          
          for (const { toolName, toolArgs, toolResult, alreadyExecuted, tokensUsed } of toolResults as Array<{toolName: string; toolArgs: any; toolResult: any; alreadyExecuted?: boolean; tokensUsed?: number}>) {
            // 🛑 Check if task was cancelled/deleted before processing each tool result
            if (await AgentOrchestrator.isTaskCancelled(actualTask.id)) {
              logger.warn('🛑 Task was cancelled/deleted during tool result processing, aborting', {
                taskId: actualTask.id,
                toolName,
                processedTools,
                totalTools,
              });
              throw new Error('Task was cancelled or deleted');
            }
            
            processedTools++;
            
            // ✅ PRODUCTION: Emit progress event for tool execution
            emitToWorkspace(agentModel.workspace.id, 'task_progress', {
              taskId: actualTask.id,
              parentTaskId: actualTask.parentTaskId,
              agentId: agentModel.id,
              agentName: agentModel.name,
              progress: {
                stage: 'tool_execution',
                message: `Using ${toolName} tool`,
                toolName,
                current: processedTools,
                total: totalTools,
                percentage: Math.round((processedTools / totalTools) * 100),
              },
            });
            
            // ✅ CRITICAL FIX: Skip re-execution if tool was already executed by DirectOpenAIService
            if (alreadyExecuted) {
              logger.info('✅ Tool already executed by DirectOpenAIService, skipping re-execution', {
                toolName,
                taskId: actualTask.id,
                hasResult: !!toolResult,
              });
              
              // Create deliverable from the already-executed result
              const deliverable = await deliverableService.createFromToolOutput({
                taskId: actualTask.id,
                agentId: agentModel.id,
                toolOutput: {
                  toolName,
                  output: toolResult,
                },
              });
              
              if (deliverable) {
                deliverablesCreatedCount++;
                
                emitToWorkspace(agentModel.workspace.id, 'deliverable_created', {
                  taskId: actualTask.id,
                  agentId: agentModel.id,
                  deliverable,
                });
                
                logger.info('✅ Deliverable created from pre-executed tool', {
                  deliverableId: deliverable.id,
                  toolName,
                  taskId: actualTask.id,
                });
              }
              
              continue; // Skip to next tool
            }
            
            // ✅ CRITICAL: Check if this is an OpenAI hosted tool (web_search)
            // Hosted tools are executed by OpenAI, we receive the result directly
            const isHostedTool = toolName === 'web_search';
            
            if (isHostedTool) {
              // ✅ OpenAI executed the tool, we have the result
              if (!toolResult) {
                logger.warn('⚠️ Hosted tool result is empty', {
                  toolName,
                  toolArgs,
                });
                continue;
              }
              
              logger.info('✅ Processing hosted tool result from OpenAI', {
                toolName,
                resultPreview: typeof toolResult === 'string' 
                  ? toolResult.substring(0, 200) 
                  : JSON.stringify(toolResult).substring(0, 200),
                resultType: typeof toolResult,
                isWebSearch: toolName === 'web_search',
              });
              
              registerToolUsage(toolName, toolArgs);
              
              toolOutputs.push({
                toolName,
                output: toolResult,
                metadata: { 
                  forced: true,
                  hostedByOpenAI: true,
                  webSearchArgs: toolName === 'web_search' ? toolArgs : undefined,
                  tokensUsed, // 💰 Pass real API token count
                },
              });
              
              // 🔥 FIX: Save web search sources to database
              // Always try to extract sources when web_search is used
              // Pass both the tool result AND the final agent response
              if (toolName === 'web_search') {
                // Store the tool result for later processing when we have the final output
                if (!AgentOrchestrator.pendingWebSearchExtractions) {
                  AgentOrchestrator.pendingWebSearchExtractions = new Map();
                }
                AgentOrchestrator.pendingWebSearchExtractions.set(actualTask.id, {
                  task: actualTask,
                  agent: agentModel,
                  toolResult,
                  toolArgs,
                });
                
                logger.info('📌 Queued web_search for source extraction after final response', {
                  taskId: actualTask.id,
                  query: toolArgs?.query || 'unknown',
                });
              }
              
              // Create deliverable from hosted tool result
              const deliverable = await deliverableService.createFromToolOutput({
                taskId: actualTask.id,
                agentId: agentModel.id,
                toolOutput: {
                  toolName,
                  output: toolResult,
                },
              });
              
              if (deliverable) {
                deliverablesCreatedCount++;
                
                emitToWorkspace(agentModel.workspace.id, 'deliverable_created', {
                  taskId: actualTask.id,
                  agentId: agentModel.id,
                  deliverable,
                });
                
                // ✅ PRODUCTION: Emit progress for deliverable creation
                emitToWorkspace(agentModel.workspace.id, 'task_progress', {
                  taskId: actualTask.id,
                  parentTaskId: actualTask.parentTaskId,
                  agentId: agentModel.id,
                  agentName: agentModel.name,
                  progress: {
                    stage: 'deliverable_creation',
                    message: `Created ${deliverable.type} deliverable`,
                    deliverableType: deliverable.type,
                    deliverablesCreated: deliverablesCreatedCount,
                  },
                });
                
                logger.info('✅ Deliverable created from hosted tool', {
                  deliverableId: deliverable.id,
                  toolName,
                  taskId: actualTask.id,
                });
              }
              
              continue; // Skip to next tool
            }
            
            // ✅ Non-hosted tools: Find and execute locally
            const toolToExecute = registryTools.find((t: unknown) => {
              const tool = t as ToolDefinition;
              const name = tool.definition?.name || tool.name || (isObject(tool) && 'function' in tool ? (tool.function as { name?: string })?.name : null);
              return name === toolName;
            });
            
            // ✅ FIX: OpenAI SDK tools use `invoke` instead of `execute`
            const executeFunction = toolToExecute?.invoke || toolToExecute?.execute;
            
            if (!toolToExecute || !executeFunction) {
              logger.warn('⚠️ Tool not found or not executable', { 
                toolName,
                availableTools: registryTools.map((t: unknown) => (t as ToolDefinition).definition?.name || (t as ToolDefinition).name || 'unknown'),
                toolStructure: toolToExecute ? Object.keys(toolToExecute) : 'not found',
                hasInvoke: toolToExecute ? !!toolToExecute.invoke : false,
                hasExecute: toolToExecute ? !!toolToExecute.execute : false,
              });
              continue;
            }

            // ✅ PROFESSIONAL: Use unified ToolExecutionService
            // 🛡️ PRODUCTION: Smart dynamic timeout calculation
            const toolTimeout = AgentOrchestrator.calculateToolTimeout(toolName, toolArgs);
            
            logger.info('🕐 Calculated tool timeout', {
              toolName,
              timeout: toolTimeout,
              timeoutMinutes: (toolTimeout / 60000).toFixed(1),
            });
            
            const executionResult = await ToolExecutionService.executeTool(
              toolName,
              toolArgs,
              {
                timeout: toolTimeout,
                validateInput: true,
                sanitizeOutput: true,
                allowFallback: true,
                enableRetry: true, // ✅ PHASE 3: Enable intelligent retry with circuit breaker
                userId: actualTask.project?.workspace?.owner?.id,
                workspaceId: actualTask.project?.workspace?.id,
                checkCancellation: async () => AgentOrchestrator.isTaskCancelled(actualTask.id), // 🛑 CRITICAL: Abort in-flight tools
                // 🎯 NEW: Inject workflow context for dynamic tool content
                taskContext: {
                  taskId: actualTask.id,
                  taskTitle: actualTask.title,
                  taskDescription: actualTask.description ?? undefined,
                  projectId: actualTask.project?.id,
                  projectName: actualTask.project?.name,
                  workspaceId: actualTask.project?.workspace?.id,
                  workspaceName: actualTask.project?.workspace?.name,
                  agentRole: agentModel.role,
                },
              }
            );

            if (!executionResult.success) {
              logger.error('❌ Tool execution failed', {
                toolName,
                error: executionResult.error,
                executionTime: executionResult.executionTime,
              });
              
              // ✅ ADAPTIVE: Record failed execution for learning
              try {
                if (actualTask.project?.workspace?.owner?.id) {
                  await AdaptiveTimeoutService.recordExecution(
                    actualTask.project.workspace.owner.id,
                    toolName,
                    executionResult.executionTime || 0,
                    false // failure
                  );
                }
              } catch (error) {
                logger.warn('Failed to record failed execution history', {
                  toolName,
                  error: error instanceof Error ? error.message : 'Unknown',
                });
              }
              
              // Skip this tool and continue with others
              continue;
            }

            logger.info('✅ Tool executed successfully', {
              toolName,
              executionTime: executionResult.executionTime,
              resultPreview: typeof executionResult.data === 'string' 
                ? executionResult.data.substring(0, 200) 
                : 'non-string result',
            });

            // ✅ ADAPTIVE: Record execution for self-learning timeouts
            try {
              if (actualTask.project?.workspace?.owner?.id) {
                await AdaptiveTimeoutService.recordExecution(
                  actualTask.project.workspace.owner.id,
                  toolName,
                  executionResult.executionTime,
                  true // success
                );
              }
            } catch (error) {
              logger.warn('Failed to record execution history', {
                toolName,
                error: error instanceof Error ? error.message : 'Unknown',
              });
            }

            registerToolUsage(toolName, toolArgs);

            toolOutputs.push({
              toolName,
              output: executionResult.data, // Use actual tool output
              metadata: { 
                forced: true,
                executionTime: executionResult.executionTime,
                tokensUsed, // 💰 Pass real API token count
              },
            });

            // Create deliverable
            const deliverable = await deliverableService.createFromToolOutput({
              taskId: actualTask.id,
              agentId: agentModel.id,
              toolOutput: {
                toolName,
                output: executionResult.data, // Use actual tool output!
              },
            });

            if (deliverable) {
              deliverablesCreatedCount++;
              
              emitToWorkspace(agentModel.workspace.id, 'deliverable_created', {
                taskId: actualTask.id,
                agentId: agentModel.id,
                deliverable,
              });
              
              // ✅ PRODUCTION: Emit progress for deliverable creation
              emitToWorkspace(agentModel.workspace.id, 'task_progress', {
                taskId: actualTask.id,
                parentTaskId: actualTask.parentTaskId,
                agentId: agentModel.id,
                agentName: agentModel.name,
                progress: {
                  stage: 'deliverable_creation',
                  message: `Created ${deliverable.type} deliverable`,
                  deliverableType: deliverable.type,
                  deliverablesCreated: deliverablesCreatedCount,
                },
              });

              logger.info('✅ Deliverable created via Direct API', {
                deliverableId: deliverable.id,
                toolName,
                taskId: actualTask.id,
              });
            }

            // 🔗 Cross-tool insight accumulation: Extract key insights from completed tool
            // and store them so subsequent tools can access prior findings
            try {
              const insight = ContextBuilder.extractInsightsFromToolOutput(toolName, executionResult.data);
              if (insight) {
                // Store insights on the task metadata for workflow-level propagation
                if (!actualTask.metadata) actualTask.metadata = {};
                if (!actualTask.metadata.completedInsights) actualTask.metadata.completedInsights = [];
                actualTask.metadata.completedInsights.push(insight);

                logger.info('🔗 Cross-tool insight extracted from tool output', {
                  taskId: actualTask.id,
                  toolName,
                  summary: insight.summary.substring(0, 80),
                  findingsCount: insight.keyFindings.length,
                });
              }
            } catch (insightError) {
              // Non-critical — don't block task execution
              logger.warn('⚠️ Failed to extract cross-tool insight (non-critical)', {
                toolName,
                error: insightError instanceof Error ? insightError.message : 'Unknown',
              });
            }
          }

          // ✅ CRITICAL FIX: Direct API succeeded - skip SDK execution entirely
          // Direct API already created deliverables, so SDK path should NOT run at all
          logger.info('✅ Direct API succeeded - will skip SDK execution', {
            reason: 'Direct API already created deliverables',
            taskId: actualTask.id,
            toolCount: toolResults.length,
          });

          finalOutput = `✅ Task completed successfully using ${toolResults.length} professional tool(s): ${toolResults.map(t => t.toolName).join(', ')}`;

          // ✅ FIX: Create delivery package BEFORE marking task as completed
          // This ensures task doesn't show as "completed" until the report is ready
          logger.info('📦 Creating delivery package before marking task complete', {
            taskId: actualTask.id,
          });

          // 📡 Emit "creating_report" progress event for UI
          emitToWorkspace(agentModel.workspace.id, 'task_progress', {
            taskId: actualTask.id,
            parentTaskId: actualTask.parentTaskId,
            agentId: agentModel.id,
            progress: {
              stage: 'creating_report',
              message: 'Creating your product brief...',
              percentage: 95,
              toolName: 'create_report',
            },
          });

          // 🔧 POPULATE STATS: Update task with execution details before package creation
          // This ensures the report includes tools used, model, etc.
          actualTask.actualToolsUsed = [...new Set(toolResults.map((t: any) => t.toolName))];
          actualTask.actualModelUsed = agentModel.llmModel || 'gemini-2.0-flash';
          
          try {
            // ✅ FIX: Pass the actual task object so package service has latest results (staged in memory)
            await this.createDeliveryPackage(actualTask);
            logger.info('✅ Delivery package created successfully', {
              taskId: actualTask.id,
              toolsUsed: actualTask.actualToolsUsed,
            });

            // 📡 Emit report created success event
            emitToWorkspace(agentModel.workspace.id, 'task_progress', {
              taskId: actualTask.id,
              parentTaskId: actualTask.parentTaskId,
              agentId: agentModel.id,
              progress: {
                stage: 'report_created',
                message: 'Product brief created successfully!',
                percentage: 98,
                toolName: 'create_report',
              },
            });
          } catch (err: unknown) {
            logger.error('❌ Failed to create delivery package', {
              taskId: actualTask.id,
              error: ErrorFormatter.getMessage(err),
            });
            // Continue anyway - don't block task completion
          }

          // 🔧 DYNAMIC: Check if this is a subtask - if so, check if parent should be updated
          const taskRepository = AppDataSource.getRepository(Task);
          
          // 🛡️ RACE CONDITION FIX: Verify task still exists before saving
          const taskStillExists = await taskRepository.count({ where: { id: actualTask.id } });
          if (!taskStillExists) {
            logger.warn('⚠️ Task was deleted during execution, skipping completion', {
              taskId: actualTask.id,
              taskTitle: actualTask.title,
            });
            return { output: finalOutput, toolOutputs: [] };
          }
          
          const isSubtask = actualTask.parentTaskId !== null;
          
          // 🛡️ RACE CONDITION FIX: Validate parentTaskId before any operations
          if (isSubtask) {
            const parentExists = await taskRepository.count({ where: { id: actualTask.parentTaskId! } });
            if (!parentExists) {
              logger.warn('⚠️ Parent task was deleted, clearing parentTaskId to prevent FK violation', {
                taskId: actualTask.id,
                parentTaskId: actualTask.parentTaskId,
              });
              actualTask.parentTaskId = null;
              actualTask.parentTask = null;
            }
          }
          
          if (actualTask.parentTaskId) {
            // This is a subtask completing (with valid parent) - check if all sibling subtasks are done
            const allSubtasks = await taskRepository.find({
              where: { parentTaskId: actualTask.parentTaskId },
            });
            const completedSubtasksCount = allSubtasks.filter(st => 
              st.status === 'completed' || st.id === actualTask.id // Include this one as it's about to be completed
            ).length;
            const allSubtasksCompleted = completedSubtasksCount === allSubtasks.length;
            
            logger.info('📊 Subtask completion check', {
              subtaskId: actualTask.id,
              parentTaskId: actualTask.parentTaskId,
              completedCount: completedSubtasksCount,
              totalCount: allSubtasks.length,
              allDone: allSubtasksCompleted,
            });
            
            // Mark this subtask as completed
          actualTask.status = 'completed';
          actualTask.result = finalOutput;
          actualTask.completedAt = new Date();
          await taskRepository.save(actualTask);
            
            // If all subtasks are done, update parent task status
            if (allSubtasksCompleted) {
              const parentTask = await taskRepository.findOne({
                where: { id: actualTask.parentTaskId! },
              });
              if (parentTask) {
                logger.info('✅ All subtasks done, creating delivery package before marking parent complete', {
                  parentTaskId: parentTask.id,
                  subtaskCount: allSubtasks.length,
                });
                
                // 🛑 FIX: Create delivery package BEFORE marking task as completed
                // This ensures the Product Brief page always has the package ready
                try {
                  await this.createDeliveryPackage(parentTask.id);
                  logger.info('✅ Comprehensive delivery package created for parent task', {
                    parentTaskId: parentTask.id,
                  });
                  
                  // NOW mark the parent task as completed (package exists)
                  parentTask.status = 'completed';
                  parentTask.completedAt = new Date();
                  parentTask.result = `All ${allSubtasks.length} subtasks completed successfully`;
                  await taskRepository.save(parentTask);
                  
                  logger.info('✅ Parent task marked as completed (package ready)', {
                    parentTaskId: parentTask.id,
                  });

                  // 🚀 WORKFLOW INTEGRATION: Trigger next node if this task is part of a workflow
                  if (parentTask.metadata?.workflowExecutionId && parentTask?.metadata?.workflowNodeId) {
                      try {
                          // Fetch deliverables for this task/package to pass to the workflow
                          const deliverables = await AppDataSource.getRepository(Deliverable).find({
                              where: { taskId: parentTask.id }
                          });

                          await workflowExecutionService.onNodeComplete(
                              parentTask.metadata.workflowExecutionId,
                              parentTask.metadata.workflowNodeId,
                              deliverables,
                              parentTask.result // output
                          );
                          logger.info('✅ Workflow node completion triggered (parent task)', {
                              taskId: parentTask.id,
                              workflowExecutionId: parentTask.metadata.workflowExecutionId,
                              workflowNodeId: parentTask.metadata.workflowNodeId,
                              deliverablesCount: deliverables.length
                          });
                      } catch (wfError) {
                          logger.error('Failed to trigger workflow node completion (parent output)', { error: wfError });
                      }
                  }
                } catch (err) {
                  logger.error('❌ Failed to create parent delivery package - task NOT marked as completed', {
                    parentTaskId: parentTask.id,
                    error: ErrorFormatter.getMessage(err),
                  });
                  // Don't mark as completed if package creation failed
                  parentTask.status = 'cancelled';
                  parentTask.result = `Delivery package creation failed: ${ErrorFormatter.getMessage(err)}`;
                  await taskRepository.save(parentTask);
                }
              }
            }
          } else {
            // 🔧 FIX: Check if this task HAS subtasks (is a parent task)
            // If it has subtasks, DON'T mark it as completed - subtask completion will handle it
            const childSubtasks = await taskRepository.find({
              where: { parentTaskId: actualTask.id },
            });
            
            if (childSubtasks.length > 0) {
              // This is a PARENT task with subtasks - keep it in_progress
              logger.info('⏳ Parent task has subtasks - keeping in_progress until all subtasks complete', {
                taskId: actualTask.id,
                taskTitle: actualTask.title,
                subtaskCount: childSubtasks.length,
                subtaskIds: childSubtasks.map(st => st.id),
              });
              // Don't change status - let subtask completion logic handle it
            } else {
              // This is a regular task (no subtasks and not a subtask itself)
              // Mark as completed normally
              actualTask.status = 'completed';
              actualTask.result = finalOutput;
              actualTask.completedAt = new Date();
              await taskRepository.save(actualTask);
              
              logger.info('✅ Regular task marked as completed', {
                taskId: actualTask.id,
                taskTitle: actualTask.title,
              });

                  // 🚀 WORKFLOW INTEGRATION: Trigger next node if this task is part of a workflow
                  if (actualTask.metadata?.workflowExecutionId && actualTask?.metadata?.workflowNodeId) {
                      try {
                          // Fetch deliverables for this task to pass to the workflow
                          const deliverables = await AppDataSource.getRepository(Deliverable).find({
                              where: { taskId: actualTask.id }
                          });

                          await workflowExecutionService.onNodeComplete(
                              actualTask.metadata.workflowExecutionId,
                              actualTask.metadata.workflowNodeId,
                              deliverables,
                              finalOutput // output
                          );
                          logger.info('✅ Workflow node completion triggered (regular task)', {
                              taskId: actualTask.id,
                              workflowExecutionId: actualTask.metadata.workflowExecutionId,
                              workflowNodeId: actualTask.metadata.workflowNodeId,
                              deliverablesCount: deliverables.length
                          });
                      } catch (wfError) {
                          logger.error('Failed to trigger workflow node completion (regular output)', { error: wfError });
                      }
                  }
            }
          }
          
          // ✅ PRODUCTION: Emit final progress event
          emitToWorkspace(agentModel.workspace.id, 'task_progress', {
            taskId: actualTask.id,
            parentTaskId: actualTask.parentTaskId,
            agentId: agentModel.id,
            agentName: agentModel.name,
            progress: {
              stage: 'completed',
              message: `Task completed successfully`,
              percentage: 100,
              deliverablesCreated: deliverablesCreatedCount,
            },
          });

          emitToWorkspace(agentModel.workspace.id, 'task_completed', {
            taskId: actualTask.id,
            agentId: agentModel.id,
            result: finalOutput,
          });

          // 🧠 MEMORY CREATION: Learn from Direct API task (same as SDK path)
          logger.info('🧠 Learning from completed task (Direct API)', {
            agentId: agentModel.id,
            taskId: actualTask.id,
          });

          try {
            const insights = this.extractInsightsFromTaskResult(
              actualTask,
              finalOutput,
              null // Quality not available in Direct API path
            );

            if (insights.length > 0) {
              const createdMemories = await MemoryService.learnFromTask({
                agent: agentModel,
                workspace: agentModel.workspace,
                task: actualTask,
                insights,
                outcome: {
                  success: true,
                  metrics: {
                    duration: Date.now() - startTime,
                  },
                },
              });

              logger.info('🧠 Memories created from task learnings (Direct API)', {
                agentId: agentModel.id,
                taskId: actualTask.id,
                memoriesCreated: createdMemories.length,
              });

              emitToWorkspace(agentModel.workspace.id, 'agent_progress', {
                agentId: agentModel.id,
                agentName: agentModel.name,
                taskId: actualTask.id,
                type: 'memory_created',
                memoriesCount: createdMemories.length,
                insights: insights.slice(0, 2),
              });
            }
          } catch (memoryError) {
            logger.error('Failed to create memories from task (Direct API)', {
              agentId: agentModel.id,
              taskId: actualTask.id,
              error: memoryError instanceof Error ? memoryError.message : 'Unknown error',
            });
            // Don't fail the task if memory creation fails
          }

          // Clear task context
          AgentOrchestrator.currentTaskContext.delete(actualAgentId);

          // 🔥 FIX: Return actual toolOutputs (not empty array) so deliverable counting works
          return { output: finalOutput, toolOutputs };
          } catch (directApiError: unknown) {
            // 🛑 CRITICAL: Check if this is a task cancellation - DO NOT fall back to SDK
            if (directApiError instanceof Error) {
              const msg = directApiError.message || '';
              
              // Task was cancelled/deleted - stop immediately, no fallback
              if (msg.includes('Task was cancelled') || msg.includes('Task was deleted')) {
                logger.info('🛑 Task was cancelled/deleted, stopping execution (no fallback)', {
                  taskId: actualTask.id,
                  agentId: agentModel.id,
                });
                // Mark task as cancelled and return cleanly
                actualTask.status = 'cancelled';
                const taskRepo = AppDataSource.getRepository(Task);
                await taskRepo.save(actualTask);
                return { output: 'Task was cancelled by user', toolOutputs: [] };
              }
              
              // These errors should propagate, not fall back
              if (msg.includes('Required tool') || msg.includes('must run before using communication tools') || msg.includes('duplicate web_search')) {
                throw directApiError;
              }
            }

            // Only log as failure and fall back for actual execution errors
            logger.error('❌ Direct API execution failed, falling back to SDK', ErrorFormatter.toLogFormat(directApiError));

            // Fall back to SDK execution (continue below)
          }
        }
      }

      // 🔥 REMOVED: CustomAgentRuntime SDK fallback - DirectOpenAI is now the ONLY execution path
      // If DirectOpenAI didn't execute or failed, the task fails
      if (!requiresForcedTools || toolOutputs.length === 0) {
        throw new Error('Task execution failed: DirectOpenAI did not produce any tool outputs. Tasks require tool usage.');
      } // End of execution block

      logger.info(`Agent ${agentModel.name} completed task: ${actualTask.title}`, {
        agentId: actualAgentId,
        taskId: actualTask.id,
        duration: Date.now() - startTime,
      });

      // Extract and save web search sources from agent execution
      // For OpenAI hosted tools, citations are embedded in the final output text
      // 🔥 FIX: Check if we have a pending web search extraction for this task
      const pendingExtraction = AgentOrchestrator.pendingWebSearchExtractions.get(actualTask.id);
      if (pendingExtraction) {
        logger.info('🔍 Processing pending web_search source extraction', {
          taskId: actualTask.id,
          hasFinalOutput: !!finalOutput,
          finalOutputLength: typeof finalOutput === 'string' ? finalOutput.length : 'N/A',
        });

        // Process the extraction with both the tool result and final output
        await this.extractAndSaveWebSearchSources(
          pendingExtraction.task,
          pendingExtraction.agent,
          finalOutput, // Final agent response with citations
          pendingExtraction.toolResult, // Original tool result
          pendingExtraction.toolArgs // Original tool args
        );

        // Clear the pending extraction
        AgentOrchestrator.pendingWebSearchExtractions.delete(actualTask.id);
      } else {
        // Fallback: Try to extract from final output anyway
        await this.extractAndSaveWebSearchSources(actualTask, agentModel, finalOutput);
      }

      // ⚡ QUALITY VALIDATION & PROGRESSIVE ENHANCEMENT
      // Validate output quality and retry with better model if needed
      let modelUsed = String(agent.model || 'unknown');
      let qualityAttempts = 0;
      const maxQualityAttempts = 1; // Only retry once with GPT-4o
      let finalQuality: QualityAssessment | null = null;

      while (qualityAttempts < maxQualityAttempts && finalOutput && typeof finalOutput === 'string') {
        const quality = QualityValidator.validate(finalOutput, actualTask, modelUsed);
        finalQuality = quality; // Store for metrics

        logger.info('🔍 Quality validation result', {
          agentId: agentModel.id,
          taskId: actualTask.id,
          modelUsed,
          qualityScore: quality.score,
          qualityLevel: quality.level,
          needsUpgrade: quality.needsUpgrade,
          reasoning: quality.reasoning,
          attempt: qualityAttempts + 1,
        });

        // If quality is acceptable or we already tried upgrade, break
        if (!quality.needsUpgrade || modelUsed === 'gemini-2.5-pro') {
          if (quality.level === 'excellent') {
            logger.info('✅ Excellent quality achieved', {
              agentId: agentModel.id,
              taskId: actualTask.id,
              score: quality.score,
            });
          }
          break;
        }

        // Quality is poor and we haven't used GPT-4o yet - retry with GPT-4o
        qualityAttempts++;

        logger.warn('⚠️ Quality below threshold - upgrading to GPT-4o and retrying', {
          agentId: agentModel.id,
          taskId: actualTask.id,
          previousModel: modelUsed,
          previousScore: quality.score,
          attempt: qualityAttempts + 1,
        });

        emitToWorkspace(agentModel.workspace.id, 'agent_progress', {
          agentId: agentModel.id,
          agentName: agentModel.name,
          taskId: actualTask.id,
          type: 'quality_upgrade',
          message: `Upgrading to premium model (GPT-4o) for better quality...`,
          previousScore: quality.score,
        });

        // Create new agent context for upgrade (conceptually)
        // We reuse existing context but force GPT-4o

        // 🔥 CHANGED: Retry with DirectOpenAI (forced model) instead of CustomAgentRuntime
        logger.info('🔄 Retrying with DirectOpenAI using GPT-4o', {
          taskId: actualTask.id,
          previousModel: modelUsed,
        });
        
        // Re-run with DirectOpenAI using upgraded model
        const retryToolResults = await DirectOpenAIService.runWithForcedTools(
          agentContext.systemPrompt,
          `${actualTask.title}\n\n${actualTask.description || ''}`,
          agentContext.tools.map((t: any) => ({
            type: 'function' as const,
            function: {
              name: t.function?.name || t.name,
              description: t.function?.description || t.description || '',
              parameters: t.function?.parameters || t.parameters || { type: 'object', properties: {} },
            },
          })),
          {
            model: 'gemini-2.5-pro', // 🔥 FORCE SUPERIOR MODEL (OpenAI reserved for web search)
            temperature: 0.7,
            checkCancellation: async () => AgentOrchestrator.isTaskCancelled(actualTask.id),
          },
          actualTask.project?.workspace?.owner?.id,
          actualTask.project?.workspace?.id,
          requiredToolName,
          { task: actualTask, agent: agentModel }
        );
        
        // Add retry results to toolOutputs
        for (const result of retryToolResults) {
          toolOutputs.push({
            toolName: result.toolName,
            output: result.toolResult,
            metadata: { forced: true, retried: true },
          });
        }

        finalOutput = `✅ Task completed with quality upgrade using ${retryToolResults.length} tool(s)`;
        modelUsed = 'gemini-2.5-pro';
        logger.info('🔄 Task retried with upgraded model', {
          agentId: agentModel.id,
          taskId: actualTask.id,
          newModel: modelUsed,
          toolsUsed: retryToolResults.map(r => r.toolName),
        });
      }

      // 📊 Calculate cost and token metrics
      // 💰 PRIORITY: Use real tokens from API if available, else estimate
      const realTokensFromApi = toolOutputs.reduce((sum, t) => {
        const tokens = (t as any).tokensUsed || (t.metadata as any)?.tokensUsed || 0;
        return sum + tokens;
      }, 0);
      const outputLength = typeof finalOutput === 'string' ? finalOutput.length : 0;
      const estimatedTokens = realTokensFromApi > 0 
        ? realTokensFromApi 
        : Math.ceil(outputLength / 4); // Fallback: Rough estimate 1 token ≈ 4 characters
      const estimatedCost = this.calculateCost(modelUsed, estimatedTokens);

      logger.info('💰 Cost metrics calculated', {
        agentId: agentModel.id,
        taskId: actualTask.id,
        model: modelUsed,
        estimatedTokens,
        estimatedCost,
      });

      emitToWorkspace(agentModel.workspace.id, 'agent_status_change', {
        agentId: agentModel.id,
        agentName: agentModel.name,
        status: 'idle',
        currentTask: null,
      });

      emitToWorkspace(agentModel.workspace.id, 'task_completed', {
        taskId: actualTask.id,
        agentId: agentModel.id,
        agentName: agentModel.name,
        result: finalOutput,
      });

      // Log successful action with metrics
      // 🛡️ PRODUCTION: Use centralized AgentActionService with retry and fallback
      const workspaceForAction = actualTask.project?.workspace || agentModel.workspace;
      if (workspaceForAction?.id && agentModel?.id && actualTask?.id) {
        // Use AgentActionService - handles retry, fallback, and error recovery automatically
        await AgentActionService.saveAction({
          agentId: agentModel.id,
          workspaceId: workspaceForAction.id,
          taskId: actualTask.id,
          projectId: actualTask.project?.id || null,
        actionType: 'task_processing',
        actionName: actualTask.title,
        inputData: { taskDescription: actualTask.description },
        outputData: {
          result: finalOutput,
          model: modelUsed,
          quality: finalQuality,
          qualityAttempts,
        },
        durationMs: Date.now() - startTime,
        tokensUsed: estimatedTokens,
        cost: estimatedCost,
        status: 'completed',
      });
      } else {
        logger.warn('⚠️ Cannot save AgentAction - missing required IDs', {
          taskId: actualTask.id,
          agentId: agentModel?.id,
          workspaceId: workspaceForAction?.id,
          hasProjectWorkspace: !!actualTask.project?.workspace,
          hasAgentWorkspace: !!agentModel.workspace,
        });
      }

      // 💰 Calculate and track actual task weight
      const { TaskWeightCalculator } = await import('./TaskWeightCalculator');
      const toolsUsedList = toolOutputs.map(t => t.toolName);
      const actualWeight = TaskWeightCalculator.calculateActualWeight(
        actualTask,
        modelUsed,
        estimatedTokens,
        toolsUsedList
      );
      
      logger.info('💰 Task weight calculated', {
        taskId: actualTask.id,
        estimatedWeight: actualTask.estimatedWeight,
        actualWeight,
        difference: actualWeight - (actualTask.estimatedWeight || 0),
        tokensUsed: estimatedTokens,
        modelUsed,
        toolsUsed: toolsUsedList,
      });
      
      // Update user quota with actual weight
      // 🔥 FIX: Ensure workspace.owner is loaded before accessing
      if (actualTask.project?.workspace?.owner?.id) {
      await this.updateUserWeightQuota(
        actualTask.project.workspace.owner.id,
        actualTask.project.workspace.id,
        actualWeight
      );
      } else {
        logger.warn('⚠️ Cannot update user quota - workspace owner not loaded', {
          taskId: actualTask.id,
          hasProject: !!actualTask.project,
          hasWorkspace: !!actualTask.project?.workspace,
          hasOwner: !!actualTask.project?.workspace?.owner,
        });
      }

      // Update task status and result
      const taskRepository = AppDataSource.getRepository(Task);
      
      // ✅ Check if this task has subtasks - if so, DON'T mark as completed yet
      const subtaskCount = await taskRepository.count({
        where: { parentTaskId: actualTask.id }
      });
      
      // ✅ CRITICAL FIX: Don't mark task as completed yet - wait until we check deliverables
      // We'll update status after creating deliverables (lines 1295-1325)
      if (subtaskCount > 0) {
        // Task has subtasks - keep it in_progress until all subtasks complete
        logger.info('✅ Main task execution done, but keeping in_progress until subtasks complete', {
          taskId: actualTask.id,
          subtaskCount,
        });
        actualTask.status = 'in_progress';  // ✅ Stay in_progress for parent tasks
      }
      // NOTE: For non-parent tasks, we'll set status AFTER checking deliverables below
      
      actualTask.result = finalOutput;
      // 💰 Save actual weight tracking data
      actualTask.actualWeight = actualWeight;
      actualTask.actualTokensUsed = estimatedTokens;
      actualTask.actualModelUsed = modelUsed;
      actualTask.actualToolsUsed = toolsUsedList;
      // NOTE: Don't save yet - we'll save after setting final status based on deliverables

      // ℹ️ INFO: Track tool usage (no longer enforced as critical)
      if (toolOutputs.length === 0) {
        logger.info('ℹ️ Task completed without tool usage', {
          agentId: agentModel.id,
          agentName: agentModel.name,
          taskId: actualTask.id,
          taskTitle: actualTask.title,
          outputLength: typeof finalOutput === 'string' ? finalOutput.length : 0,
          note: 'Task completed - deliverable validation will determine if work is sufficient',
        });

        // Note: Task will be marked as 'blocked' later if no deliverables created
        logger.info('ℹ️ Deliverable creation depends on agent output quality', {
          agentId: agentModel.id,
          taskTitle: actualTask.title,
          agentRole: agentModel.role,
          note: 'Professional tools include: conduct_ai_interview, create_journey_map, visualize_data, etc. Task will be marked as blocked if no deliverables are created.',
        });
      }

      // 🔧 PRODUCTION: Check if required tool was used via ToolDependencyManager
      const toolDependencyStatus = toolDependencyManager.getStatus();
      
      // 🚨 CRITICAL TOOLS: These MUST be used when required - no graceful degradation
      // These tools perform essential actions that cannot be substituted (e.g., deployment)
      const CRITICAL_TOOLS = [
        'deploy_to_cloudflare',   // Website deployment - MUST actually deploy
        'create_landing_page',    // Landing page generation - MUST create page
      ];
      
      if (requiredToolName && !toolDependencyStatus.requiredToolUsed) {
        const isCriticalTool = CRITICAL_TOOLS.includes(requiredToolName);
        
        if (isCriticalTool) {
          // 🔥 STRICT ENFORCEMENT: Critical tools MUST be used
          logger.error('❌ CRITICAL: Required tool was NOT used!', {
            taskId: actualTask.id,
            taskTitle: actualTask.title,
            agentId: agentModel.id,
            requiredToolName,
            toolsUsed: toolDependencyStatus.usedTools,
            isCritical: true,
          });
          throw new Error(
            `Critical tool "${requiredToolName}" was NOT called. ` +
            `The agent used ${toolDependencyStatus.usedTools.join(', ') || 'no tools'} instead. ` +
            `This task requires the ${requiredToolName} tool to complete properly.`
          );
        }
        
        // Non-critical tools: Graceful degradation with warning
        logger.warn('⚠️ Required tool was not used during task execution', {
          taskId: actualTask.id,
          taskTitle: actualTask.title,
          agentId: agentModel.id,
          requiredToolName,
          toolsUsed: toolDependencyStatus.usedTools,
        });
        logger.info('🔄 Continuing despite missing required tool (graceful mode)', {
          taskId: actualTask.id,
          requiredTool: requiredToolName,
          suggestion: 'Consider reviewing task configuration if this happens frequently',
        });
      }

      if (webSearchDuplicateDetected) {
        logger.error('❌ Excessive duplicate web_search queries detected', {
          taskId: actualTask.id,
          agentId: agentModel.id,
          webSearchQueryCounts: Object.fromEntries(webSearchQueryCounts.entries()),
        });
        throw new Error('Too many duplicate web_search queries detected. Consolidate searches and retry to avoid unnecessary API usage.');
      }

      // 📦 Create deliverables from tool outputs
      logger.info('📦 Processing tool outputs into deliverables', {
        agentId: agentModel.id,
        taskId: actualTask.id,
        toolOutputsCount: toolOutputs.length,
      });

      // deliverablesCreatedCount already declared at function start (line 460)
      for (const toolOutput of toolOutputs) {
        try {
          const deliverable = await deliverableService.createFromToolOutput({
            taskId: actualTask.id,
            agentId: agentModel.id,
            toolOutput,
          });

          if (deliverable) {
            deliverablesCreatedCount++;
            logger.info('✅ Deliverable created', {
              deliverableId: deliverable.id,
              type: deliverable.type,
              toolName: toolOutput.toolName,
            });

            // Emit deliverable creation event
            emitToWorkspace(agentModel.workspace.id, 'deliverable_created', {
              deliverableId: deliverable.id,
              taskId: actualTask.id,
              type: deliverable.type,
              title: deliverable.title,
            });
          } else {
            // 🔥 PRODUCTION FIX: Log why deliverable wasn't created (for debugging)
            logger.debug('⏭️ No deliverable created for tool', {
              toolName: toolOutput.toolName,
              taskId: actualTask.id,
              reason: 'Tool does not map to deliverable type (e.g., communication/internal tools)',
            });
          }
        } catch (error) {
          logger.error('❌ Failed to create deliverable', {
            error: error instanceof Error ? error.message : 'Unknown error',
            toolName: toolOutput.toolName,
            taskId: actualTask.id,
            stack: error instanceof Error ? error.stack : undefined,
          });
        }
      }
      
      // 🔥 PRODUCTION FIX: Log summary of deliverable creation attempts
      logger.info('📦 Deliverable creation summary', {
        taskId: actualTask.id,
        toolOutputsCount: toolOutputs.length,
        deliverablesCreated: deliverablesCreatedCount,
        toolsUsed: toolOutputs.map(t => t.toolName),
      });

      // ✅ CRITICAL FIX: Only mark task as completed if deliverables were created
      // If no deliverables, mark as blocked so user knows something went wrong
      // 🔥 PRODUCTION FIX: If task is pending_approval, don't mark as blocked yet
      // The approval workflow's resumeTaskExecution will create deliverables
      const isSubtask = actualTask.parentTaskId !== null;
      const isPendingApproval = actualTask.status === 'pending_approval';
      
      if (subtaskCount === 0) { // This is not a parent task (no subtasks)
        if (deliverablesCreatedCount > 0) {
          // ✅ FIX: Create delivery package FIRST, then mark task as completed
          // This ensures task doesn't show as "completed" until report is ready
          logger.info('📦 Creating delivery package before marking task complete', {
            taskId: actualTask.id,
            deliverablesCreated: deliverablesCreatedCount,
          });
          
          // 🔧 POPULATE STATS: Update task with execution details
          actualTask.actualToolsUsed = [...new Set(toolOutputs.map(t => t.toolName))];
          // Use agentModel.llmModel as source of truth
          actualTask.actualModelUsed = agentModel.llmModel || 'gemini-2.0-flash';

          try {
            // ✅ FIX: Pass actual task object
            await this.createDeliveryPackage(actualTask);
            logger.info('✅ Delivery package created successfully', {
              taskId: actualTask.id,
            });
          } catch (err: unknown) {
            logger.error('❌ Failed to create delivery package', {
              taskId: actualTask.id,
              error: ErrorFormatter.getMessage(err),
            });
            // Continue anyway - mark task as completed even if package fails
          }
          
          // NOW mark task as completed after delivery package is ready
          actualTask.status = 'completed';
          actualTask.completedAt = new Date();
          logger.info('✅ Task marked as completed (deliverables + package created)', {
            taskId: actualTask.id,
            taskTitle: actualTask.title,
            agentId: agentModel.id,
            deliverablesCreated: deliverablesCreatedCount,
          });
        } else if (isPendingApproval) {
          // 🔥 PRODUCTION FIX: Keep task in pending_approval if no deliverables yet
          // The approval workflow's resumeTaskExecution will create deliverables
          logger.info('⏳ Task remains in pending_approval (awaiting approval workflow completion)', {
            taskId: actualTask.id,
            taskTitle: actualTask.title,
            agentId: agentModel.id,
            toolOutputsCount: toolOutputs.length,
            note: 'Approval workflow will create deliverables after approval',
          });
          // Don't change status - keep it as pending_approval
        } else {
          actualTask.status = 'blocked';
          logger.error('❌ Task marked as BLOCKED (no deliverables created)', {
            taskId: actualTask.id,
            taskTitle: actualTask.title,
            agentId: agentModel.id,
            agentName: agentModel.name,
            agentRole: agentModel.role,
            isSubtask,
            toolOutputsCount: toolOutputs.length,
            error: 'Agent completed task without creating any deliverables. This is unprofessional UX work.',
            instruction: 'Agent should retry using professional tools (conduct_ai_interview, analyze_competitors, etc.)',
          });
        }
      }
      
      // 🛡️ RACE CONDITION FIX: Verify task still exists before saving
      const taskStillExistsSDK = await taskRepository.count({ where: { id: actualTask.id } });
      if (!taskStillExistsSDK) {
        logger.warn('⚠️ Task was deleted during execution (SDK path), skipping save', {
          taskId: actualTask.id,
          taskTitle: actualTask.title,
        });
        return { output: finalOutput, toolOutputs };
      }
      
      // 🛡️ PRODUCTION FIX: Validate parentTaskId before saving to prevent foreign key constraint violations
      if (actualTask.parentTaskId) {
        const parentTaskExists = await taskRepository.count({
          where: { id: actualTask.parentTaskId },
        });
        
        if (!parentTaskExists) {
          logger.warn('⚠️ Parent task not found, clearing parentTaskId to prevent FK violation', {
            taskId: actualTask.id,
            parentTaskId: actualTask.parentTaskId,
            note: 'Parent task may have been deleted',
          });
          actualTask.parentTaskId = null;
          actualTask.parentTask = null;
        }
      }
      
      await taskRepository.save(actualTask);

      logger.info('Task status updated and saved', {
        taskId: actualTask.id,
        taskTitle: actualTask.title,
        agentId: agentModel.id,
        status: actualTask.status,
        deliverablesCreated: deliverablesCreatedCount,
      });

      // 📡 Emit real-time analytics update to workspace
      emitAnalyticsUpdate(agentModel.workspace.id, 'task_completed', {
        taskId: actualTask.id,
        agentId: agentModel.id,
        agentName: agentModel.name,
        duration: Date.now() - startTime,
        cost: estimatedCost,
        tokens: estimatedTokens,
        model: modelUsed,
        quality: finalQuality,
      });

      // 🧠 STEP 2: Learn from this task (automatic memory creation)
      logger.info('🧠 Learning from completed task', {
        agentId: agentModel.id,
        taskId: actualTask.id,
        hasQuality: !!finalQuality,
      });

      try {
        // Extract key insights from the task result
        const insights = this.extractInsightsFromTaskResult(
          actualTask,
          finalOutput,
          finalQuality
        );

        if (insights.length > 0) {
          const createdMemories = await MemoryService.learnFromTask({
            agent: agentModel,
            workspace: agentModel.workspace,
            task: actualTask,
            insights,
            outcome: {
              success: true,
              metrics: finalQuality
                ? {
                    qualityScore: finalQuality.score,
                    duration: Date.now() - startTime,
                    cost: estimatedCost,
                  }
                : undefined,
            },
          });

          logger.info('🧠 Memories created from task learnings', {
            agentId: agentModel.id,
            taskId: actualTask.id,
            memoriesCreated: createdMemories.length,
          });

          emitToWorkspace(agentModel.workspace.id, 'agent_progress', {
            agentId: agentModel.id,
            agentName: agentModel.name,
            taskId: actualTask.id,
            type: 'memory_created',
            memoriesCount: createdMemories.length,
            insights: insights.slice(0, 2), // Preview first 2 insights
          });
        }
      } catch (memoryError) {
        logger.error('Failed to create memories from task', {
          agentId: agentModel.id,
          taskId: actualTask.id,
          error: memoryError instanceof Error ? memoryError.message : 'Unknown error',
        });
        // Don't fail the whole task if memory creation fails
      }

      // Clear task context and prevent memory leaks
      AgentOrchestrator.currentTaskContext.delete(actualAgentId);
      AgentOrchestrator.cleanupTaskResources(actualTask.id);

      return {
        success: true,
        output: finalOutput,
        metadata: {
          duration: Date.now() - startTime,
        },
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      const errorStack = error instanceof Error ? error.stack : undefined;

      // Check error type using RateLimitHandler's improved detection
      const isNetworkError = RateLimitHandler.isNetworkError(error);

      const isRateLimitError = RateLimitHandler.isRateLimitError(error);

      // Safe logging - agentModel might be undefined if error happened early
      const agentName = agentModel?.name || 'Unknown Agent';
      const taskTitle = actualTask?.title || 'Unknown Task';

      logger.error(`Agent ${agentName} failed task: ${taskTitle}`, {
        agentId: actualAgentId,
        taskId: actualTask?.id,
        error: errorMessage,
        isNetworkError,
        isRateLimitError,
        duration: Date.now() - startTime,
        stack: errorStack,
      });

      // ✅ PRODUCTION: Provide user-friendly error messages + determine task status
      let userFriendlyError: string;
      let blockedReason: string;
      let taskStatus: 'blocked' | 'failed' | 'cancelled' = 'failed';

      // 🛑 CANCELLATION CHECK
      if (errorMessage.includes('cancelled') || errorMessage.includes('aborted') || AgentOrchestrator.cancelledTasks.has(actualTask.id)) {
        logger.info('🛑 Task was cancelled (caught in runTask), updating status', {
          taskId: actualTask.id,
          error: errorMessage,
        });

        // Update task status to cancelled
        if (actualTask) { // Ensure task object exists
          actualTask.status = 'cancelled';
          actualTask.result = 'Task was cancelled by user';
          const taskRepo = AppDataSource.getRepository(Task);
          await taskRepo.save(actualTask);

          // Emit update to UI
          if (agentModel?.workspace?.id) {
             emitToWorkspace(agentModel.workspace.id, 'task_updated', {
               taskId: actualTask.id,
               status: 'cancelled',
             });

             // Stop the spinner in Agent Activity
             emitToWorkspace(agentModel.workspace.id, 'agent_status_change', {
               agentId: agentModel.id,
               agentName: agentModel.name,
               status: 'idle',
               currentTask: null,
             });
          }
        }
        return { output: 'Task cancelled', toolOutputs: [] };
      }

      // Determine if this is a temporary block (can retry) or permanent failure
      if (isRateLimitError) {
        taskStatus = 'blocked';
        userFriendlyError = errorMessage; // RateLimitHandler already provides friendly message
        blockedReason = `Rate limit exceeded. ${errorMessage}`;
      } else if (errorMessage.includes('Insufficient credits') || errorMessage.includes('insufficient_quota')) {
        taskStatus = 'blocked';
        userFriendlyError = errorMessage;
        blockedReason = errorMessage;
      } else if (isNetworkError) {
        taskStatus = 'failed';
        const duration = Math.round((Date.now() - startTime) / 1000);
        userFriendlyError = `Network timeout while processing task. The task took too long (${duration}s). Please try breaking it into smaller subtasks or retry.`;
        blockedReason = `Network timeout after ${duration}s. Task execution exceeded time limit.`;
      } else if (errorMessage.includes('Max turns') || errorMessage.includes('max turns')) {
        taskStatus = 'failed';
        // 🔥 PRODUCTION FIX: Handle max turns exceeded - agent stuck in loop
        userFriendlyError = 'Agent exceeded maximum conversation turns (30). The task may be too complex or the agent is stuck in a loop. Try breaking the task into smaller subtasks or simplifying the requirements.';
        blockedReason = `Max turns (30) exceeded. Agent may be stuck in a loop or task is too complex. Consider breaking into smaller subtasks.`;
      } else {
        taskStatus = 'failed';
        userFriendlyError = errorMessage;
        blockedReason = errorMessage;
      }

      // ✅ PROFESSIONAL: Emit system alert for rate limits/quota issues so frontend can show toast
      if (isRateLimitError || errorMessage.includes('429') || errorMessage.includes('quota') || errorMessage.includes('insufficient_quota')) {
        logger.warn('⚠️ Emitting system_alert for rate limit/quota error', {
          workspaceId: agentModel?.workspace?.id,
          error: errorMessage
        });

        if (agentModel?.workspace?.id) {
          emitToWorkspace(agentModel.workspace.id, 'system_alert', {
            type: 'quota_exhausted',
            message: 'System is experiencing high traffic. Please try again in a few minutes.',
            details: errorMessage,
            timestamp: new Date().toISOString()
          });
        }
      }

      // ✅ PRODUCTION: Save task status to database
      if (actualTask?.id) {
        try {
          const taskRepo = AppDataSource.getRepository(Task);
          await taskRepo.update(actualTask.id, {
            status: taskStatus,
            blockedReason,
          });

          logger.info(`✅ Task marked as ${taskStatus} with reason`, {
            taskId: actualTask.id,
            status: taskStatus,
            blockedReason,
          });

          // ✅ CRITICAL: Clean up partial deliverables on failure
          if (taskStatus === 'failed') {
            try {
              const { Deliverable } = await import('../models/Deliverable');
              const { TaskDeliveryPackage } = await import('../models/TaskDeliveryPackage');
              const deliverableRepo = AppDataSource.getRepository(Deliverable);
              const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);

              // Delete all deliverables created during this failed task
              const deletedDeliverables = await deliverableRepo.delete({ taskId: actualTask.id });

              // Delete delivery package if it exists
              const deletedPackages = await packageRepo.delete({ taskId: actualTask.id });

              logger.info('🧹 Cleaned up partial deliverables from failed task', {
                taskId: actualTask.id,
                deliverablesDeleted: deletedDeliverables.affected || 0,
                packagesDeleted: deletedPackages.affected || 0,
              });
            } catch (cleanupError) {
              logger.error('Failed to clean up partial deliverables', {
                taskId: actualTask.id,
                error: cleanupError instanceof Error ? cleanupError.message : 'Unknown',
              });
            }
          }

          // ✅ CRITICAL: Update WorkflowExecution status if task is part of a workflow
          const workflowExecutionId = actualTask.metadata?.workflowExecutionId;
          if (workflowExecutionId && taskStatus === 'failed') {
            try {
              const { WorkflowExecution } = await import('../models/WorkflowExecution');
              const workflowRepo = AppDataSource.getRepository(WorkflowExecution);
              const workflow = await workflowRepo.findOne({
                where: { id: workflowExecutionId },
              });

              if (workflow && workflow.status !== 'failed' && workflow.status !== 'stopped') {
                workflow.status = 'failed';
                await workflowRepo.save(workflow);

                logger.info('✅ WorkflowExecution marked as failed due to task failure', {
                  workflowExecutionId: workflow.id,
                  taskId: actualTask.id,
                  taskStatus,
                });

                // Emit workflow failure event
                if (agentModel?.workspace?.id) {
                  emitToWorkspace(agentModel.workspace.id, 'workflow:failed', {
                    workflowExecutionId: workflow.id,
                    projectId: workflow.projectId,
                    errorMessage: userFriendlyError,
                    failedTaskId: actualTask.id,
                    timestamp: new Date().toISOString(),
                  });
                }
              }
            } catch (workflowUpdateError) {
              logger.error('Failed to update WorkflowExecution status', {
                workflowExecutionId,
                taskId: actualTask.id,
                error: workflowUpdateError instanceof Error ? workflowUpdateError.message : 'Unknown',
              });
            }
          }
        } catch (updateError) {
          logger.error('Failed to update task status', {
            taskId: actualTask.id,
            error: updateError instanceof Error ? updateError.message : 'Unknown',
          });
        }
      }

      // Only emit and save if we have the necessary data
      if (agentModel && agentModel.workspace) {
        // ✅ CRITICAL: Emit task_failed event for frontend error handling
        emitToWorkspace(agentModel.workspace.id, 'task_failed', {
          taskId: actualTask?.id,
          taskTitle,
          errorMessage: userFriendlyError,
          status: taskStatus,
          isRetryable: taskStatus === 'blocked',
          timestamp: new Date().toISOString(),
        });

        // Also emit agent_status_change for agent activity monitoring
        emitToWorkspace(agentModel.workspace.id, 'agent_status_change', {
          agentId: agentModel.id,
          agentName: agentModel.name,
          status: 'error',
          currentTask: taskTitle,
          errorMessage: userFriendlyError,
          isNetworkError,
        });

        // Log failed action
        // 🛡️ PRODUCTION: Use centralized AgentActionService with retry and fallback
        const workspaceForAction = actualTask?.project?.workspace || agentModel?.workspace;
        if (workspaceForAction?.id && agentModel?.id && actualTask?.id) {
          // Use AgentActionService - handles retry, fallback, and error recovery automatically
          await AgentActionService.saveAction({
            agentId: agentModel.id,
            workspaceId: workspaceForAction.id,
            taskId: actualTask.id,
            projectId: actualTask.project?.id || null,
          actionType: 'task_processing',
          actionName: taskTitle,
          inputData: { taskDescription: actualTask?.description },
          durationMs: Date.now() - startTime,
          status: 'failed',
          errorMessage: userFriendlyError,
        });
        } else {
          logger.warn('⚠️ Cannot save failed AgentAction - missing required IDs', {
            taskId: actualTask?.id,
            agentId: agentModel?.id,
            workspaceId: workspaceForAction?.id,
            projectId: actualTask?.project?.id || null,
          });
        }
      }

      // Clear task context and prevent memory leaks
      AgentOrchestrator.currentTaskContext.delete(actualAgentId);
      if (actualTask?.id) {
        AgentOrchestrator.cleanupTaskResources(actualTask.id);
      }

      // ✅ CRITICAL: Return error response instead of re-throwing
      // This prevents partial deliverables and allows proper error handling
      return {
        success: false,
        error: userFriendlyError,
        status: taskStatus,
        metadata: {
          duration: Date.now() - startTime,
          isRetryable: taskStatus === 'blocked',
        },
      };
    }
  }

  /**
   * Extract and save web search sources from agent execution result
   * Parses citations from the final output text (OpenAI hosted tools embed citations in markdown)
   * 
   * @param task - The task being executed
   * @param agentModel - The agent executing the task
   * @param finalOutput - The final agent response (may contain markdown citations)
   * @param toolResult - The raw tool result from OpenAI (optional)
   * @param toolArgs - The tool arguments (optional)
   */
  private async extractAndSaveWebSearchSources(
    task: Task,
    agentModel: AgentModel,
    finalOutput?: string | any,
    toolResult?: any,
    toolArgs?: any
  ): Promise<void> {
    try {
      logger.info('🔍 Extracting web search sources from agent result', {
        taskId: task.id,
        agentId: agentModel.id,
        hasFinalOutput: !!finalOutput,
        finalOutputType: typeof finalOutput,
        finalOutputLength: typeof finalOutput === 'string' ? finalOutput.length : 'N/A',
        hasToolResult: !!toolResult,
        toolResultType: typeof toolResult,
        hasToolArgs: !!toolArgs,
        toolArgsQuery: toolArgs?.query || 'N/A',
      });

      const sourceRepo = AppDataSource.getRepository(ResearchSource);
      const sources: ResearchSource[] = [];

      // 🔥 STRATEGY 1: Check if toolResult has structured web_search data
      if (toolResult && typeof toolResult === 'object' && toolResult.web_search) {
        logger.info('📊 Found web_search structured data in toolResult', {
          taskId: task.id,
          hasResults: !!toolResult.web_search.results,
          resultCount: toolResult.web_search.results?.length || 0,
        });

        const results = toolResult.web_search.results || [];
        for (const result of results) {
          if (result.url) {
            try {
              const urlObj = new URL(result.url);
              const source = sourceRepo.create({
                task,
                agent: agentModel,
                project: task.project || null,
                workspace: agentModel.workspace!,
                url: result.url,
                title: result.title || result.name || urlObj.hostname,
                snippet: result.snippet || result.description || null,
                fullContent: result.content || null,
                sourceType: 'web_search',
                relevanceScore: result.score || null,
                metadata: {
                  domain: urlObj.hostname,
                  searchQuery: toolArgs?.query || task.title,
                  timestamp: new Date().toISOString(),
                  webSearchData: result,
                },
              });
              sources.push(source);
            } catch (error) {
              logger.warn('Failed to parse web_search toolResult URL', {
                url: result.url,
                error: error instanceof Error ? error.message : 'Unknown',
              });
            }
          }
        }
      }
      
      // 🔥 STRATEGY 2: Check if finalOutput has structured web_search data
      if (sources.length === 0 && finalOutput && typeof finalOutput === 'object' && finalOutput.web_search) {
        logger.info('📊 Found web_search structured data', {
          taskId: task.id,
          hasResults: !!finalOutput.web_search.results,
          resultCount: finalOutput.web_search.results?.length || 0,
        });

        const results = finalOutput.web_search.results || [];
        for (const result of results) {
          if (result.url) {
            try {
              const urlObj = new URL(result.url);
              const source = sourceRepo.create({
                task,
                agent: agentModel,
                project: task.project || null,
                workspace: agentModel.workspace!,
                url: result.url,
                title: result.title || result.name || urlObj.hostname,
                snippet: result.snippet || result.description || null,
                fullContent: result.content || null,
                sourceType: 'web_search',
                relevanceScore: result.score || null,
                metadata: {
                  domain: urlObj.hostname,
                  searchQuery: task.title,
                  timestamp: new Date().toISOString(),
                  webSearchData: result,
                },
              });
              sources.push(source);
            } catch (error) {
              logger.warn('Failed to parse web_search result URL', {
                url: result.url,
                error: error instanceof Error ? error.message : 'Unknown',
              });
            }
          }
        }
      }

      // Fallback: Extract markdown citations from text if structured data not available
      if (sources.length === 0 && finalOutput && typeof finalOutput === 'string') {
        const citations = this.extractCitationsFromText(finalOutput);
        
        logger.info('Extracted citations from text (fallback)', {
          taskId: task.id,
          agentId: agentModel.id,
          citationCount: citations.length,
        });

        for (const citation of citations) {
          const source = sourceRepo.create({
            task,
            agent: agentModel,
            project: task.project || null,
            workspace: agentModel.workspace!,
            url: citation.url,
            title: citation.title || citation.domain || null,
            snippet: citation.context || null,
            fullContent: null,
            sourceType: 'web_search',
            relevanceScore: null,
            metadata: {
              domain: citation.domain,
              searchQuery: task.title,
              timestamp: new Date().toISOString(),
              citationText: citation.text,
            },
          });
          sources.push(source);
        }
      }

      if (sources.length > 0) {
        await sourceRepo.save(sources);
        logger.info(`💾 Saved ${sources.length} web search sources from agent execution`, {
          taskId: task.id,
          projectId: task.project?.id,
          workspaceId: agentModel.workspace?.id,
          agentId: agentModel.id,
          sourceUrls: sources.map(s => s.url).slice(0, 5), // Log first 5 URLs
        });
      } else {
        logger.warn('⚠️ No web search sources found in agent output', {
          taskId: task.id,
          agentId: agentModel.id,
          outputType: typeof finalOutput,
          outputPreview: typeof finalOutput === 'string' ? finalOutput.substring(0, 200) : 'Not a string',
        });
      }
    } catch (error) {
      logger.error('Failed to extract and save web search sources', {
        taskId: task.id,
        agentId: agentModel.id,
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });
      // Don't throw - this is a non-critical failure
    }
  }

  /**
   * Extract citations from markdown text
   * Format: ([domain.com](https://domain.com/path?utm_source=openai))
   */
  private extractCitationsFromText(text: string): Array<{
    url: string;
    domain: string;
    title: string;
    text: string;
    context: string;
  }> {
    const citations: Array<any> = [];
    
    // Regex to match markdown links: [text](url)
    const citationPattern = /\[([^\]]+)\]\((https?:\/\/[^\)]+)\)/g;
    let match;

    while ((match = citationPattern.exec(text)) !== null) {
      const [fullMatch, linkText, url] = match;
      
      try {
        const urlObj = new URL(url);
        const domain = urlObj.hostname;
        
        // Extract context (text around the citation)
        const startIdx = Math.max(0, match.index - 100);
        const endIdx = Math.min(text.length, match.index + fullMatch.length + 100);
        const context = text.substring(startIdx, endIdx).trim();
        
        citations.push({
          url: url.replace(/\?utm_source=openai$/, ''), // Remove utm_source
          domain,
          title: linkText,
          text: fullMatch,
          context,
        });
      } catch (error) {
        // Invalid URL, skip
        logger.warn('Failed to parse citation URL', {
          url,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return citations;
  }

  /**
   * Extract key insights from task result for memory creation
   * Analyzes the output to identify learnings worth remembering
   */
  private extractInsightsFromTaskResult(
    task: Task,
    output: unknown,
    quality?: QualityAssessment | null
  ): string[] {
    const insights: string[] = [];

    if (!output || typeof output !== 'string') {
      return insights;
    }

    // Extract insights based on task characteristics
    const outputText = output.toLowerCase();

    // 1. Identify successful patterns
    if (quality && quality.score >= 4.0) {
      insights.push(
        `Successful approach for "${task.title}": The solution achieved high quality (score: ${quality.score}/5) by ${this.extractKeyApproaches(output)}`
      );
    }

    // 2. Extract UX research findings
    if (outputText.includes('research') || outputText.includes('user') || outputText.includes('survey')) {
      const researchFindings = this.extractResearchPatterns(output);
      if (researchFindings) {
        insights.push(`UX Research insight from "${task.title}": ${researchFindings}`);
      }
    }

    // 3. Extract design decisions
    if (outputText.includes('design') || outputText.includes('wireframe') || outputText.includes('prototype')) {
      const designDecisions = this.extractDesignPatterns(output);
      if (designDecisions) {
        insights.push(`Design decision for "${task.title}": ${designDecisions}`);
      }
    }

    // 4. Extract usability lessons
    if (outputText.includes('usability') || outputText.includes('accessibility') || outputText.includes('user experience')) {
      const usabilityLessons = this.extractUsabilityPatterns(output);
      if (usabilityLessons) {
        insights.push(`Usability learning from "${task.title}": ${usabilityLessons}`);
      }
    }

    // 5. Extract best practices mentioned
    const bestPractices = this.extractBestPractices(output);
    if (bestPractices.length > 0) {
      bestPractices.forEach((practice) => {
        insights.push(`Best practice from "${task.title}": ${practice}`);
      });
    }

    // Limit to top 3 insights to avoid memory overload
    return insights.slice(0, 3);
  }

  /**
   * Helper: Extract key approaches from successful output
   */
  private extractKeyApproaches(output: string): string {
    // Look for recommendation/solution patterns
    const patterns = [
      /recommend(?:ing|ed)?\s+([^.!?]{20,150})/i,
      /suggest(?:ing|ed)?\s+([^.!?]{20,150})/i,
      /proposed?\s+([^.!?]{20,150})/i,
      /solution(?:s)?\s+(?:is|are|includes?)\s+([^.!?]{20,150})/i,
    ];

    for (const pattern of patterns) {
      const match = output.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }

    // Fallback: return first sentence
    const firstSentence = output.split(/[.!?]/)[0];
    return firstSentence.length > 200 ? firstSentence.substring(0, 200) + '...' : firstSentence;
  }

  /**
   * Helper: Extract research patterns
   */
  private extractResearchPatterns(output: string): string | null {
    const researchKeywords = [
      /user(?:s)?\s+(?:prefer|need|want|expect)\s+([^.!?]{20,150})/i,
      /research\s+(?:shows?|indicates?|reveals?)\s+([^.!?]{20,150})/i,
      /survey\s+results?\s+([^.!?]{20,150})/i,
      /(?:key|main)\s+finding(?:s)?\s+([^.!?]{20,150})/i,
    ];

    for (const pattern of researchKeywords) {
      const match = output.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }

    return null;
  }

  /**
   * Helper: Extract design patterns
   */
  private extractDesignPatterns(output: string): string | null {
    const designKeywords = [
      /design(?:ed)?\s+(?:with|using|featuring)\s+([^.!?]{20,150})/i,
      /wireframe\s+includes?\s+([^.!?]{20,150})/i,
      /layout\s+(?:features?|uses?)\s+([^.!?]{20,150})/i,
      /visual\s+hierarchy\s+([^.!?]{20,150})/i,
    ];

    for (const pattern of designKeywords) {
      const match = output.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }

    return null;
  }

  /**
   * Helper: Extract usability patterns
   */
  private extractUsabilityPatterns(output: string): string | null {
    const usabilityKeywords = [
      /(?:improves?|enhances?)\s+usability\s+by\s+([^.!?]{20,150})/i,
      /accessibility\s+(?:features?|considerations?)\s+([^.!?]{20,150})/i,
      /user\s+experience\s+(?:is|was)\s+([^.!?]{20,150})/i,
      /ease\s+of\s+use\s+([^.!?]{20,150})/i,
    ];

    for (const pattern of usabilityKeywords) {
      const match = output.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }

    return null;
  }

  /**
   * Helper: Extract best practices mentioned
   */
  private extractBestPractices(output: string): string[] {
    const practices: string[] = [];
    const practiceKeywords = [
      /best\s+practice(?:s)?\s+(?:is|are|include(?:s)?)\s+([^.!?]{20,150})/gi,
      /(?:should|must)\s+(?:always|never)\s+([^.!?]{20,100})/gi,
      /(?:critical|important)\s+to\s+([^.!?]{20,100})/gi,
    ];

    for (const pattern of practiceKeywords) {
      let match;
      while ((match = pattern.exec(output)) !== null) {
        if (match[1]) {
          practices.push(match[1].trim());
        }
      }
    }

    return practices.slice(0, 2); // Max 2 best practices
  }

  /**
   * Calculate estimated cost based on model and tokens
   * Pricing (approximate per 1M tokens):
   * - gpt-4o: $2.50 input, $10.00 output (avg $6.25)
   * - gpt-4o-mini: $0.15 input, $0.60 output (avg $0.375)
   * - gpt-3.5-turbo: $0.50 input, $1.50 output (avg $1.00)
   */
  private calculateCost(model: string, tokens: number): number {
    const costPer1MTokens: Record<string, number> = {
      'gpt-4o': 6.25,
      'gpt-4o-mini': 0.375,
      'gpt-3.5-turbo': 1.0,
      'unknown': 1.0, // Default fallback
    };

    const rate = costPer1MTokens[model] || costPer1MTokens['unknown'];
    const cost = (tokens / 1_000_000) * rate;

    return Math.round(cost * 10000) / 10000; // Round to 4 decimals
  }
  
  /**
   * 🕐 Calculate smart timeout based on tool type and workload
   * Same logic as DirectOpenAIService for consistency
   */
  private static calculateToolTimeout(toolName: string, toolArgs: any): number {
    // 🔥 PRODUCTION: Dynamic timeout calculation - NO hardcoded values
    // Base timeout is minimal - actual timeout is calculated based on workload
    const BASE_TIMEOUT = 30000; // 30 seconds base (just for safety margin)
    const MAX_TIMEOUT = 900000; // 15 minutes max (enough for 30 survey responses at 22s each + overhead)
    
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
        const questionCount = toolArgs.questionCount || 5;
        const participantCount = toolArgs.participantCount || 3;

        // 🔥 FIX: Increased timeouts based on production data (148s+ observed)
        const profileTime = 10000; // Profile generation (increased from 5000)
        const questionGenTime = 8000; // Question generation (increased from 3000)
        
        // Per-participant: 35s per Q&A (increased from 20s for safety)
        const perParticipantTime = (questionCount * 35000) + 20000; // interview + analysis
        const totalInterviewTime = participantCount * perParticipantTime;
        const aggregationTime = 20000; // Aggregate insights across interviews

        const totalTimeout = profileTime + questionGenTime + totalInterviewTime + aggregationTime + BASE_TIMEOUT;
        
        // 🔥 CRITICAL FIX: Increased max to 15 minutes for multi-participant interviews
        // Production data shows 20 participants need ~10+ minutes
        const finalTimeout = Math.min(totalTimeout, 900000); // 15 minutes max
        
        logger.info('🎤 Interview timeout calculated', {
          participantCount,
          questionCount,
          calculatedTimeout: `${(finalTimeout / 1000).toFixed(0)}s`,
          maxTimeout: '15 minutes',
        });

        return finalTimeout;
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
      case 'create_user_flow': {
        // Complex visualization generation - needs time for AI to create detailed structures
        const estimatedTime = 120000; // 2 minutes base for complex visualizations
        const calculatedTimeout = Math.min(estimatedTime + BASE_TIMEOUT, MAX_TIMEOUT);
        
        logger.info('🗺️ Visualization timeout calculation', {
          toolName,
          estimatedTime: `${(estimatedTime / 1000).toFixed(0)}s`,
          timeout: `${(calculatedTimeout / 1000).toFixed(0)}s`,
        });
        
        return calculatedTimeout;
      }
      
      case 'create_flowchart':
      case 'create_table':
      case 'create_wireframe':
      case 'create_erd': {
        // Simple structured outputs - moderate time needed
        const estimatedTime = 90000; // 1.5 minutes base
        const calculatedTimeout = Math.min(estimatedTime + BASE_TIMEOUT, MAX_TIMEOUT);
        
        logger.info('📊 Structured output timeout calculation', {
          toolName,
          estimatedTime: `${(estimatedTime / 1000).toFixed(0)}s`,
          timeout: `${(calculatedTimeout / 1000).toFixed(0)}s`,
        });
        
        return calculatedTimeout;
      }
      
      default: {
        // Default timeout for unknown tools - conservative 2 minutes
        const estimatedTime = 90000; // 1.5 minutes base
        const calculatedTimeout = Math.min(estimatedTime + BASE_TIMEOUT, MAX_TIMEOUT);
        
        logger.info('⏱️ Default timeout calculation', {
          toolName,
          estimatedTime: `${(estimatedTime / 1000).toFixed(0)}s`,
          timeout: `${(calculatedTimeout / 1000).toFixed(0)}s`,
        });
        
        return calculatedTimeout;
      }
    }
  }

  /**
   * 💰 Update user's task weight quota (NEW!)
   * Tracks actual weight consumed for usage limits
   */
  private async updateUserWeightQuota(
    userId: string,
    workspaceId: string,
    weightUsed: number
  ): Promise<void> {
    try {
      const quotaRepo = AppDataSource.getRepository(UserQuota);
      
      // Update or create quota record
      await quotaRepo
        .createQueryBuilder()
        .update(UserQuota)
        .set({
          // ✅ FIX: Use camelCase for TypeORM (it handles DB column mapping)
          taskWeightUsed: () => `"taskWeightUsed" + ${weightUsed}`,
        })
        .where('user_id = :userId', { userId })
        .andWhere('workspace_id = :workspaceId', { workspaceId })
        .execute();
      
      logger.info('💰 User weight quota updated', {
        userId,
        workspaceId,
        weightUsed,
      });
    } catch (error) {
      logger.error('Failed to update user weight quota', {
        error: error instanceof Error ? error.message : 'Unknown',
        userId,
        workspaceId,
        weightUsed,
      });
      // Don't throw - quota tracking failure shouldn't block task completion
    }
  }
}

export const agentOrchestrator = new AgentOrchestrator();
