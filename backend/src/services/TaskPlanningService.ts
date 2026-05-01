import { Task } from '../models/Task';
import { Agent } from '../models/Agent';
import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { GlobalSettings } from '../models/GlobalSettings';
import { JSONRepair } from '../utils/jsonRepair';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';

interface SubTaskPlan {
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  estimatedDuration?: string;
  order: number;
}

interface TaskPlanResponse {
  subtasks: SubTaskPlan[];
  reasoning: string;
  estimatedTotalDuration?: string;
}

/**
 * 🔧 Task Analysis Result
 * AI-powered analysis of what a task needs
 */
interface TaskAnalysisResult {
  needsSubtasks: boolean;
  requiredTools: string[];
  executionMode: 'single_tool' | 'multi_tool_sequential' | 'multi_tool_parallel' | 'subtasks';
  reasoning: string;
  complexity: 'simple' | 'moderate' | 'complex';
}

/**
 * Task Planning Service
 * Automatically generates sub-task plans for tasks using AI
 * 
 * 🔥 NEW: AI-POWERED DYNAMIC DETECTION (no hardcoded keywords!)
 */
export class TaskPlanningService {
  /**
   * 🧠 AI-Powered Task Analysis
   * 
   * Dynamically determines:
   * 1. Does this task need subtasks OR can it use multi-tool execution?
   * 2. Which tools are required?
   * 3. Sequential or parallel execution?
   * 
   * NO HARDCODED KEYWORDS - AI decides based on task semantics.
   */
  static async analyzeTaskRequirements(task: Task): Promise<TaskAnalysisResult> {
    logger.info('🧠 AI-powered task analysis starting', {
      taskId: task.id,
      taskTitle: task.title,
    });

    const prompt = `You are an expert UX workflow planner. Analyze this task and determine the best execution strategy.

**Task Title:** ${task.title}
**Task Description:** ${task.description || 'No description provided'}

**Available Tools:**
- conduct_ai_interview: User interviews
- create_ai_survey: Surveys and questionnaires
- analyze_competitors: Competitor analysis
- create_journey_map: User journey mapping
- create_user_flow: User flow diagrams
- create_ui_design: HIGH-FIDELITY UI designs (polished, production-ready, with colors/styling) ⚠️ DEFAULT for design tasks. USE FOR: "design [screen]", "UI design", "interface design", "app design", "mobile design", "visual design", "polished design", "production-ready design"
- create_wireframe: LOW-FIDELITY wireframes (grayscale layout sketches, NO colors/styling) ⚠️ ONLY USE IF: task EXPLICITLY says "wireframe", "wireframes", "low-fidelity", "lo-fi", "layout sketch", "structural design"
- create_mind_map: Mind maps and brainstorming
- visualize_data: Charts and data visualization
- create_information_architecture: IA diagrams
- create_heuristic_evaluation: UX heuristic evaluation
- create_persona: User personas
- create_flowchart: Process flowcharts

**Execution Modes:**
1. **single_tool**: Task needs exactly ONE tool (e.g., "Create a persona")
2. **multi_tool_sequential**: Task needs 2-3 tools that must run in order (e.g., "Interview users then create journey map")
3. **multi_tool_parallel**: Task needs 2-3 tools that can run simultaneously (e.g., "Create wireframe and IA diagram")
4. **subtasks**: Task is very complex and needs to be broken into separate subtasks (e.g., "Complete UX research project")

**Decision Rules:**
- If task mentions ONE specific deliverable → single_tool
- If task mentions 2-3 related deliverables → multi_tool (sequential if data flows between them, parallel if independent)
- If task is a "project", "comprehensive", or mentions 4+ deliverables → subtasks
- Prefer multi_tool over subtasks when possible (faster, unified report)

Respond in JSON:
{
  "needsSubtasks": true/false,
  "requiredTools": ["tool_name_1", "tool_name_2"],
  "executionMode": "single_tool" | "multi_tool_sequential" | "multi_tool_parallel" | "subtasks",
  "reasoning": "Brief explanation",
  "complexity": "simple" | "moderate" | "complex"
}`;

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'Task Analysis',
        taskDescription: task.title,
        workspaceId: task.project?.workspace?.id,
        taskId: task.id,
        systemPrompt: 'You are an expert workflow planner. Always return valid JSON.',
        userPrompt: prompt,
        priority: 'cost', // Use cheap model for analysis
        temperature: 0.2,
        jsonMode: true,
      });

      const parsed = JSONRepair.repairAndParse(response.content);
      const result = parsed.data as TaskAnalysisResult;
      
      logger.info('✅ AI task analysis complete', {
        taskId: task.id,
        executionMode: result.executionMode,
        toolCount: result.requiredTools?.length || 0,
        needsSubtasks: result.needsSubtasks,
        complexity: result.complexity,
      });

      return result;
    } catch (error) {
      logger.error('❌ AI task analysis failed, using fallback', {
        taskId: task.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      // Fallback to legacy detection
      return {
        needsSubtasks: this.shouldCreateSubtasksLegacy(task),
        requiredTools: [],
        executionMode: 'single_tool',
        reasoning: 'Fallback to legacy detection due to AI error',
        complexity: 'simple',
      };
    }
  }

  /**
   * 🔄 LEGACY: Keyword-based detection (fallback only)
   * 
   * @deprecated Use analyzeTaskRequirements() instead
   */
  static shouldCreateSubtasksLegacy(task: Task): boolean {
    const text = `${task.title} ${task.description || ''}`.toLowerCase();
    
    // Simple heuristics as fallback
    const comprehensiveKeywords = ['comprehensive', 'full research', 'end-to-end', 'complete project', 'ux project'];
    for (const keyword of comprehensiveKeywords) {
      if (text.includes(keyword)) return true;
    }
    
    return false;
  }

  /**
   * 🎯 MAIN: Should this task create subtasks?
   * 
   * Now uses AI-powered detection with legacy fallback.
   * For synchronous calls, use shouldCreateSubtasksSync() instead.
   */
  static async shouldCreateSubtasksAsync(task: Task): Promise<boolean> {
    const analysis = await this.analyzeTaskRequirements(task);
    return analysis.needsSubtasks;
  }

  /**
   * 🔄 Synchronous version (uses legacy detection)
   * 
   * For backward compatibility with existing code that expects sync behavior.
   * Prefer shouldCreateSubtasksAsync() for new code.
   */
  static shouldCreateSubtasks(task: Task): boolean {
    const text = `${task.title} ${task.description || ''}`.toLowerCase();
    
    // ✅ PRIORITY 1: Comprehensive indicators - CREATE SUBTASKS (highest priority)
    const comprehensiveKeywords = [
      'comprehensive',
      'full research',
      'end-to-end',
      'complete ux process',
      'research and design',
      'full ux',
      'entire process',
      'full project',
      'complete project',
      'research project',
      'ux project',
      'design project',
      'full analysis',
      'complete analysis',
      'full audit',
      'complete audit',
    ];
    
    for (const keyword of comprehensiveKeywords) {
      if (text.includes(keyword)) {
        logger.info('✅ Comprehensive task detected (keyword match) - will create subtasks', {
          taskId: task.id,
          keyword,
          taskTitle: task.title,
        });
        return true;
      }
    }
    
    // ✅ PRIORITY 2: Multiple deliverable indicators - CREATE SUBTASKS
    const multipleDeliverableIndicators = [
      / and /i,              // "wireframes and user flows"
      / \+ /,                // "interview + survey"
      / plus /i,             // "wireframe plus journey map"
      / including /i,        // "research including interviews"
      / with /i,             // "design with wireframes"
      / along with /i,       // "create along with"
      /\b(multiple|several|various)\b/i, // "multiple deliverables"
      /,.*\b(and|or)\b/i,    // "interview, survey, and wireframe"
    ];
    
    let multipleIndicatorCount = 0;
    for (const indicator of multipleDeliverableIndicators) {
      if (indicator.test(text)) {
        multipleIndicatorCount++;
      }
    }
    
    if (multipleIndicatorCount >= 2) {
      logger.info('✅ Multiple deliverables detected - will create subtasks', {
        taskId: task.id,
        indicatorCount: multipleIndicatorCount,
        taskTitle: task.title,
      });
      return true;
    }
    
    // ✅ PRIORITY 3: Single deliverable qualifiers - NO SUBTASKS (strong indicators)
    const singleDeliverableQualifiers = [
      /\b(just|only|single|one)\b.*\b(create|design|build|generate|make)\b/i,
      /\b(create|design|build|generate|make)\b.*\b(just|only|single|one)\b/i,
      /\bonly\s+a\s+(wireframe|flowchart|user flow|ia|interview|survey|mind map|journey map)/i,
      /\bjust\s+a\s+(wireframe|flowchart|user flow|ia|interview|survey|mind map|journey map)/i,
      /\bsingle\s+(wireframe|flowchart|user flow|ia|interview|survey|mind map|journey map)/i,
    ];
    
    for (const qualifier of singleDeliverableQualifiers) {
      if (qualifier.test(text)) {
        logger.info('🎯 Single deliverable qualifier detected - will skip subtasks', {
          taskId: task.id,
          qualifier: qualifier.toString().substring(0, 50),
          taskTitle: task.title,
        });
        return false;
      }
    }
    
    // ✅ PRIORITY 4: Explicit single deliverable patterns - NO SUBTASKS
    const singleDeliverablePatterns = [
      // Wireframes
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*wireframes?\b/i,
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*mockups?\b/i,
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*prototypes?\b/i,
      
      // Flowcharts
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*flowcharts?\b/i,
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*flow\s+charts?\b/i,
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*process\s+diagrams?\b/i,
      /\bmap\s+(the\s+)?.*\s+flow\b/i, // "map checkout flow", "map user flow"
      
      // User Flows
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*user\s+flows?\b/i,
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*navigation\s+flows?\b/i,
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*screen\s+flows?\b/i,
      
      // Information Architecture
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*information\s+architecture\b/i,
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*ia\s+diagrams?\b/i,
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*site\s*maps?\b/i,
      /\bdesign\s+(the\s+)?information\s+architecture\b/i,
      
      // Journey Maps
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*journey\s+maps?\b/i,
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*customer\s+journeys?\b/i,
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*experience\s+maps?\b/i,
      
      // Mind Maps
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*mind\s+maps?\b/i,
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*concept\s+maps?\b/i,
      /\b(create|design|build|generate|make|draw)\s+(a|an|the)?\s*idea\s+maps?\b/i,
      
      // Surveys
      /\b(create|design|conduct|run|build)\s+(a|an|the)?\s*surveys?\b/i,
      /\b(create|design|conduct|run|build)\s+(a|an|the)?\s*questionnaires?\b/i,
      
      // Interviews
      /\b(conduct|do|perform|run|carry\s+out)\s+(a|an|the)?\s*interviews?\b/i,
      /\b(conduct|do|perform|run|carry\s+out)\s+(a|an|the)?\s*user\s+interviews?\b/i,
      
      // Competitor Analysis
      /\b(analyze|research|study|review)\s+(the\s+)?competitors?\b/i,
      /\b(analyze|research|study|review)\s+(the\s+)?competition\b/i,
      /\bcompetitor\s+analysis\b/i,
    ];
    
    for (const pattern of singleDeliverablePatterns) {
      if (pattern.test(text)) {
        logger.info('🎯 Single deliverable pattern detected - will skip subtasks', {
          taskId: task.id,
          pattern: pattern.toString().substring(0, 80),
          taskTitle: task.title,
        });
        return false;
      }
    }
    
    // ✅ PRIORITY 5: Negative check - if contains "research" but no specific deliverable, likely comprehensive
    if (/\bresearch\b/i.test(text) && !/\b(create|design|build)\b/i.test(text)) {
      logger.info('✅ Research task without specific deliverable - will create subtasks', {
        taskId: task.id,
        taskTitle: task.title,
      });
      return true;
    }
    
    // ✅ Default: If task is complex or vague, create subtasks (safe default)
    logger.info('⚠️ Ambiguous task - defaulting to subtasks for safety', {
      taskId: task.id,
      taskTitle: task.title,
    });
    return true;
  }

  /**
   * Generate a task plan with sub-tasks
   * Uses GPT-4o to analyze task and create actionable sub-tasks
   */
  static async generatePlan(
    task: Task,
    agent: Agent
  ): Promise<TaskPlanResponse> {
    logger.info('🎯 Generating task plan', {
      taskId: task.id,
      taskTitle: task.title,
      agentId: agent.id,
      agentRole: agent.role,
    });

    try {
      const prompt = this.buildPlanningPrompt(task, agent);

      // ✅ HYBRID SUPPORT: Get model based on GlobalSettings
      const settingsRepo = AppDataSource.getRepository(GlobalSettings);
      const settings = await settingsRepo.findOne({ where: {} });
      
      // Task planning — use Gemini (primary) or DeepSeek (secondary)
      // ⚠️ POLICY: OpenAI reserved for web_search only. Task planning never needs OpenAI.
      let selectedModel = 'gemini-2.0-flash'; // Default: cost-effective, great at structured tasks

      if (settings) {
        switch (settings.aiModelStrategy) {
          case 'hybrid':
            selectedModel = 'gemini-2.0-flash'; // Gemini: excellent at structured planning
            logger.info('💰 Using Gemini for task planning (cost-effective)');
            break;
          case 'deepseek_preferred':
            selectedModel = 'deepseek-chat'; // DeepSeek: cost-effective planning
            logger.info('💰 Using DeepSeek for task planning (cost optimization)');
            break;
          default:
            selectedModel = 'gemini-2.0-flash'; // Gemini as default
        }
      }
      
      logger.info('🎯 Task planning model selected', {
        taskId: task.id,
        strategy: settings?.aiModelStrategy || 'openai_only',
        selectedModel,
      });
      
      // Build system prompt
      const systemPrompt = `You are an expert project manager and task planner for UX teams.
Your job is to break down high-level tasks into actionable, specific sub-tasks.

GUIDELINES:
- Create 2-6 sub-tasks (optimal planning granularity)
- Each sub-task should be clear, specific, and actionable
- Order sub-tasks logically (dependencies first)
- Consider the agent's role and seniority
- Estimate realistic durations
- Assign appropriate priorities

⚠️ CRITICAL: EVERY SUBTASK MUST USE A SPECIFIC TOOL
Each subtask MUST result in a concrete deliverable using one of the available tools.
DO NOT create abstract planning or criteria-setting subtasks.

✅ GOOD SUBTASKS (Use specific tools):
- "Analyze 5 competitors using competitor analysis tool"
- "Conduct AI interview with 3 user personas"
- "Create mind map for feature brainstorming"
- "Design customer journey map for checkout flow"
- "Build wireframes for mobile app onboarding"
- "Create user survey with 10 questions"
- "Use web search to find industry trends"

❌ BAD SUBTASKS (Avoid these - they don't use tools):
- "Identify criteria for analysis" ← Too abstract, no tool
- "Define research objectives" ← Planning step, no deliverable
- "Gather requirements" ← Vague, no specific action
- "Research competitors" ← Use "Analyze competitors" instead
- "Organize findings" ← Use "Create mind map" or "Create report"
- "Plan approach" ← Skip planning subtasks entirely

🎯 FOR COMPETITOR ANALYSIS TASKS:
- ✅ "Use web search to find 5 competitors in [industry]"
- ✅ "Analyze 5 competitors focusing on features and pricing"
- ✅ "Create comparison mind map of competitor strengths"
- ❌ "Identify criteria for competitor analysis" (Skip this!)
- ❌ "Define competitive landscape" (Too vague!)

🔧 MANDATORY: TOOL NAME IN DESCRIPTION
Every subtask description MUST start with explicit tool directive:
✅ "Use the [tool_name] tool to..." (e.g., "Use the web_search tool to find 10 competitors")
✅ "Use [tool_name] to..." (e.g., "Use analyze_competitors to compare 5 companies")
❌ "Research competitors" (Missing tool name!)
❌ "Find 10 companies" (Missing tool directive!)

TOOL-TO-KEYWORD MAPPING (USE EXACT TOOL NAMES):
- web_search: "Use web_search to find/search/discover", "Use the web_search tool"
- analyze_competitors: "Use analyze_competitors to analyze/compare", "Use the analyze_competitors tool"
- conduct_ai_interview: "Use conduct_ai_interview to interview", "Use the conduct_ai_interview tool"
- create_ai_survey: "Use create_ai_survey to create survey", "Use the create_ai_survey tool"
- create_journey_map: "Use create_journey_map to map journey", "Use the create_journey_map tool"
- create_mind_map: "Use create_mind_map to organize/brainstorm", "Use the create_mind_map tool"
- create_wireframe: "Use create_wireframe to design/create mockup", "Use the create_wireframe tool"
- create_flowchart: "Use create_flowchart to map process/flow", "Use the create_flowchart tool"
- create_table: "Use create_table to compile list/table/spreadsheet", "Use the create_table tool"

⚠️ TOOL SELECTION RULES (STRICT):
1. Finding/Searching competitors → web_search (NOT analyze_competitors)
2. Analyzing existing competitors → analyze_competitors (requires competitor names/URLs)
3. Creating lists/tables → create_table (NOT sendMessageToAgent)
4. User research → conduct_ai_interview or create_ai_survey (NOT sendMessageToAgent)
5. Visual organization → create_mind_map or create_journey_map
6. Process mapping → create_flowchart
7. UI design / "design [screen]" → create_ui_design (HIGH-FIDELITY, polished designs)
8. Wireframe / Low-fidelity → create_wireframe (ONLY if explicitly requested)

OUTPUT FORMAT (JSON):
{
  "subtasks": [
    {
      "title": "Clear, action-oriented title with TOOL NAME (e.g., 'Analyze 5 competitors in fintech industry')",
      "description": "Specific instructions on WHAT to create and HOW. Include: target/scope (e.g., '5 competitors'), focus areas (e.g., 'features, pricing, UX'), and expected output format. Make it detailed enough that the agent knows exactly what tool to use and what to deliver.",
      "priority": "low" | "medium" | "high" | "urgent",
      "estimatedDuration": "e.g., 30 minutes, 1 hour, 2 hours",
      "order": 1
    }
  ],
  "reasoning": "Brief explanation of why this sequence of tool-using subtasks makes sense",
  "estimatedTotalDuration": "Total estimated time for all sub-tasks"
}

EXAMPLE FOR COMPETITOR ANALYSIS:
{
  "subtasks": [
    {
      "title": "Find 10 competitors using web search",
      "description": "Use the web_search tool to find 10 major competitors in the AI design tools industry. Search for companies offering similar UX/UI design platforms. For each competitor, gather: company name, website URL, and a brief description of their main offerings. Compile findings in a structured list.",
      "priority": "high",
      "estimatedDuration": "45 minutes",
      "order": 1
    },
    {
      "title": "Analyze 5 competitors in depth",
      "description": "Use the analyze_competitors tool to analyze the top 5 competitors from the previous search: Figma, Sketch, Adobe XD, Framer, and Penpot. Focus on: key features, pricing models, target audience, and UX strengths/weaknesses. Generate a comprehensive comparison report.",
      "priority": "high",
      "estimatedDuration": "1 hour",
      "order": 2
    },
    {
      "title": "Create mind map of competitive insights",
      "description": "Use the create_mind_map tool to visually organize the competitor analysis findings into themes: pricing strategies, unique features, target markets, UX patterns, and differentiation opportunities. This will help identify strategic positioning.",
      "priority": "medium",
      "estimatedDuration": "30 minutes",
      "order": 3
    }
  ],
  "reasoning": "First use web_search to discover competitors, then analyze_competitors for deep analysis, finally create_mind_map to organize insights strategically. Each subtask uses a specific tool.",
  "estimatedTotalDuration": "2.25 hours"
}`;

      // ✅ UnifiedAIService - Intelligent model routing based on priority
      const aiResponse = await UnifiedAIService.complete({
        taskTitle: task.title,
        taskDescription: task.description || 'Generate task plan',
        workspaceId: agent.workspace?.id,
        agentRole: agent.role,
        agentSeniority: agent.seniorityLevel as 'junior' | 'mid' | 'senior' | 'head',
        systemPrompt: systemPrompt,
        userPrompt: prompt,
        priority: 'cost', // Task planning can use cost-effective models
        temperature: 0.7,
        jsonMode: true,
      });

      const content = aiResponse.content;
      if (!content) {
        throw new Error('No response from AI');
      }

      // 🔥 FIX: Use JSONRepair for robust parsing (DeepSeek often returns malformed JSON)
      const repairResult = JSONRepair.repairAndParse(content);
      
      // Extract the actual data from RepairResult wrapper
      const planResponse: TaskPlanResponse = repairResult.data;

      // Validate required fields
      if (!planResponse || !Array.isArray(planResponse.subtasks)) {
        logger.error('Invalid task plan structure', {
          taskId: task.id,
          hasSubtasks: !!planResponse?.subtasks,
          isArray: Array.isArray(planResponse?.subtasks),
          repairResult,
        });
        throw new Error('Task plan missing required "subtasks" array');
      }
      
      if (repairResult.repaired) {
        logger.info('🔧 Task plan JSON was repaired', {
          taskId: task.id,
          strategies: repairResult.strategies,
          originalLength: repairResult.originalLength,
          repairedLength: repairResult.repairedLength,
        });
      }

      logger.info('✅ Task plan generated successfully', {
        taskId: task.id,
        subtaskCount: planResponse.subtasks.length,
        reasoning: planResponse.reasoning,
      });

      return planResponse;
    } catch (error) {
      logger.error('❌ Failed to generate task plan', {
        taskId: task.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Create sub-tasks from generated plan
   * @param entityManager Optional EntityManager from transaction. If provided, uses transaction repository.
   */
  static async createSubTasks(
    parentTask: Task,
    agent: Agent,
    plan: TaskPlanResponse,
    entityManager?: import('typeorm').EntityManager
  ): Promise<Task[]> {
    // ✅ FIX: Use transaction repository if provided, otherwise use normal repository
    const taskRepo = entityManager 
      ? entityManager.getRepository(Task)
      : AppDataSource.getRepository(Task);
    const createdSubTasks: Task[] = [];

    try {
      for (const subtaskPlan of plan.subtasks) {
        // ✅ PRODUCTION FIX: Extract required tool from description
        // Matches: "Use the web_search tool to..." or "Use analyze_competitors to..."
        const toolDirectiveMatch = subtaskPlan.description?.match(/use\s+(?:the\s+)?([a-z_]+)(?:\s+tool)?\s+to/i);
        const requiredTool = toolDirectiveMatch ? toolDirectiveMatch[1] : null;

        const subtask = taskRepo.create({
          title: subtaskPlan.title,
          description: subtaskPlan.description,
          priority: subtaskPlan.priority,
          status: 'pending',
          project: parentTask.project,
          assignedTo: agent,
          parentTask: parentTask,
          autoPlanning: false, // Sub-tasks don't need further planning by default
          progress: 0,
          order: subtaskPlan.order, // ✅ FIX: Save subtask order for proper sequencing
          requiredTool, // ✅ PRODUCTION FIX: Save explicit tool requirement
        });

        const savedSubtask = await taskRepo.save(subtask);
        createdSubTasks.push(savedSubtask);

        logger.info('📋 Sub-task created', {
          parentTaskId: parentTask.id,
          subtaskId: savedSubtask.id,
          subtaskTitle: savedSubtask.title,
          order: subtaskPlan.order,
          requiredTool: requiredTool || 'none', // ✅ Log required tool
        });
      }

      // Update parent task
      parentTask.isPlanGenerated = true;
      await taskRepo.save(parentTask);

      logger.info('✅ All sub-tasks created', {
        parentTaskId: parentTask.id,
        subtaskCount: createdSubTasks.length,
      });

      return createdSubTasks;
    } catch (error) {
      logger.error('❌ Failed to create sub-tasks', {
        parentTaskId: parentTask.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Build prompt for task planning
   */
  private static buildPlanningPrompt(task: Task, agent: Agent): string {
    let prompt = `I need help breaking down this task into actionable sub-tasks:\n\n`;
    prompt += `TASK TITLE: ${task.title}\n`;
    prompt += `DESCRIPTION: ${task.description || 'No additional details provided'}\n`;
    prompt += `PRIORITY: ${task.priority}\n\n`;
    
    prompt += `AGENT CONTEXT:\n`;
    prompt += `- Role: ${agent.role}\n`;
    prompt += `- Seniority: ${agent.seniorityLevel}\n`;
    
    if (agent.skills && agent.skills.length > 0) {
      prompt += `- Skills: ${agent.skills.join(', ')}\n`;
    }

    if (agent.personalityTraits) {
      const traits = agent.personalityTraits as any;
      if (traits.workStyle) {
        prompt += `- Work Style: ${traits.workStyle}\n`;
      }
    }

    prompt += `\nPlease create a detailed, actionable plan with sub-tasks that:\n`;
    prompt += `1. Are specific to the agent's role and expertise\n`;
    prompt += `2. Follow a logical sequence (prerequisites first)\n`;
    prompt += `3. Are achievable and well-defined with CLEAR, CONCRETE outputs\n`;
    prompt += `4. Include realistic time estimates\n`;
    prompt += `5. Consider UX best practices\n`;
    prompt += `6. ⚠️ IMPORTANT: Use EXPLICIT action verbs for deliverables (e.g., "Create mind map", "Conduct interview")\n`;
    prompt += `7. 🎯 CRITICAL: Each subtask description MUST include:\n`;
    prompt += `   - WHAT to create (specific deliverable type: e.g., "5-question survey", "3-section wireframe")\n`;
    prompt += `   - HOW to structure it (e.g., "in JSON format", "as bulleted list", "with sections: X, Y, Z")\n`;
    prompt += `   - WHEN to stop (clear completion criteria)\n`;
    prompt += `   Example: "Create a 5-question survey about checkout issues. Include questions on: shipping costs, speed, mobile UX, payment options, account creation. Output as JSON with 'question' and 'type' fields."\n`;

    // ✅ DESIGN TASK GUIDANCE (Head of UX / Senior roles)
    const taskText = `${task.title} ${task.description || ''}`.toLowerCase();
    const isDesignTask = taskText.match(/design|figure out|create.*experience|ux for|ui for|onboarding|first.*experience/i);
    const isHeadOfUX = agent.role === 'head_of_ux' || agent.seniorityLevel === 'lead' || agent.seniorityLevel === 'senior';
    
    if (isDesignTask && isHeadOfUX) {
      prompt += `\n\n🎯 DESIGN TASK DETECTED - PROFESSIONAL STANDARDS:\n`;
      prompt += `For design tasks like "Design X" or "Figure out Y experience", create comprehensive subtasks:\n\n`;
      prompt += `1. RESEARCH SUBTASK (if user needs unknown):\n`;
      prompt += `   - "Conduct user interviews with 3-5 personas about [topic]"\n`;
      prompt += `   - OR "Create survey to understand [specific aspect]"\n`;
      prompt += `   - Specify exact questions/topics to cover\n\n`;
      prompt += `2. DESIGN SUBTASKS (PRIMARY - REQUIRED):\n`;
      prompt += `   - "Create wireframe(s) for [specific screen/flow]"\n`;
      prompt += `   - For complex designs, plan multiple variations exploring different approaches\n`;
      prompt += `   - Example variations: "Option A: [approach]", "Option B: [approach]", etc.\n`;
      prompt += `   - For simple designs, a single wireframe may suffice\n`;
      prompt += `   - ⚠️ NEVER skip wireframes for design tasks!\n\n`;
      prompt += `3. JOURNEY/FLOW SUBTASK:\n`;
      prompt += `   - "Create journey map showing [full experience from X to Y]"\n`;
      prompt += `   - OR "Create flowchart for [process logic]"\n\n`;
      prompt += `4. RECOMMENDATION SUBTASK:\n`;
      prompt += `   - "Analyze all options and recommend best approach"\n`;
      prompt += `   - Must reference research findings\n`;
      prompt += `   - Must define success metrics\n\n`;
      prompt += `❌ BAD: Only creating journey map\n`;
      prompt += `✅ GOOD: Research → Wireframes (3 options) → Journey map → Recommendation\n\n`;
      prompt += `IMPORTANT: Ensure ALL questions in task description are answered by subtasks!\n`;
      prompt += `Example: If task asks "Should it start with a question or visual?" → One subtask MUST answer this!\n`;
    }

    return prompt;
  }

  /**
   * Calculate overall task progress based on sub-tasks
   */
  static async updateTaskProgress(task: Task): Promise<void> {
    const taskRepo = AppDataSource.getRepository(Task);

    // Load task with subtasks
    const taskWithSubtasks = await taskRepo.findOne({
      where: { id: task.id },
      relations: ['subtasks'],
    });

    if (!taskWithSubtasks || !taskWithSubtasks.subtasks || taskWithSubtasks.subtasks.length === 0) {
      return; // No sub-tasks, no progress to calculate
    }

    const subtasks = taskWithSubtasks.subtasks;
    const totalSubtasks = subtasks.length;
    const completedSubtasks = subtasks.filter((st: Task) => st.status === 'completed').length;
    const inProgressSubtasks = subtasks.filter((st: Task) => st.status === 'in_progress').length;

    // Calculate progress: completed = 100%, in_progress = 50%
    const progress = Math.round(
      ((completedSubtasks * 100) + (inProgressSubtasks * 50)) / totalSubtasks
    );

    taskWithSubtasks.progress = progress;

    // Auto-complete parent task if all sub-tasks are done
    if (completedSubtasks === totalSubtasks) {
      taskWithSubtasks.status = 'completed';
      taskWithSubtasks.progress = 100;
      taskWithSubtasks.completedAt = new Date();
    } else if (inProgressSubtasks > 0 || completedSubtasks > 0) {
      // If any sub-task is in progress, parent should be in progress
      if (taskWithSubtasks.status === 'pending') {
        taskWithSubtasks.status = 'in_progress';
      }
    }

    await taskRepo.save(taskWithSubtasks);

    logger.info('📊 Task progress updated', {
      taskId: task.id,
      progress: taskWithSubtasks.progress,
      status: taskWithSubtasks.status,
      completedSubtasks,
      totalSubtasks,
    });
  }
}

