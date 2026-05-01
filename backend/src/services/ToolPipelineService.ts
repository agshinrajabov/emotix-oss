/**
 * 🔧 Tool Pipeline Service
 * 
 * Enables multi-tool execution within a single task with:
 * - Sequential execution (Tool A → Tool B → Tool C)
 * - Parallel execution (Tool A + Tool B simultaneously)
 * - Data passing between tools (output of Tool A feeds into Tool B)
 * - Dynamic tool selection (AI decides which tools are needed)
 * - Context accumulation (each tool sees all previous results)
 * 
 * This is the CORE of professional multi-tool workflows.
 * 
 * ✅ PROFESSIONAL FEATURES:
 * - AI-powered tool selection (no hardcoded keywords)
 * - Automatic data flow detection between tools
 * - Context accumulation for informed tool execution
 * - Graceful error handling with partial success
 */

import { logger } from '../config/logger';
import { Task } from '../models/Task';
import { Agent } from '../models/Agent';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { ResearchToolRegistry } from './ResearchToolRegistry';
import { ToolExecutionService } from './ToolExecutionService';
import { JSONRepair } from '../utils/jsonRepair';

/**
 * 🔄 Data flow definitions between tools
 * Defines which tools can provide data to which other tools
 */
const TOOL_DATA_FLOWS: Record<string, { provides: string[]; consumes: string[] }> = {
  'conduct_ai_interview': {
    provides: ['user_insights', 'quotes', 'pain_points', 'needs', 'behaviors'],
    consumes: [],
  },
  'create_ai_survey': {
    provides: ['quantitative_data', 'statistics', 'ratings', 'feedback'],
    consumes: [],
  },
  'create_persona': {
    provides: ['user_profile', 'demographics', 'goals', 'pain_points'],
    consumes: ['user_insights', 'quotes', 'behaviors', 'quantitative_data'],
  },
  'create_journey_map': {
    provides: ['touchpoints', 'emotions', 'pain_points', 'opportunities'],
    consumes: ['user_insights', 'pain_points', 'needs', 'user_profile'],
  },
  'create_wireframe': {
    provides: ['wireframe', 'layout', 'structure'],
    consumes: ['user_flow', 'information_architecture', 'pain_points'],
  },
  'create_ui_design': {
    provides: ['ui_design', 'visual_design', 'mockup', 'high_fidelity_design'],
    consumes: ['wireframe', 'user_flow', 'brand_guidelines', 'design_system'],
  },
  'create_flowchart': {
    provides: ['process_flow', 'decision_points', 'user_flow'],
    consumes: ['user_insights', 'pain_points'],
  },
  'create_user_flow': {
    provides: ['navigation_flow', 'user_flow'],
    consumes: ['information_architecture', 'user_insights'],
  },
  'create_information_architecture': {
    provides: ['information_architecture', 'site_structure', 'hierarchy'],
    consumes: ['user_insights', 'pain_points'],
  },
  'create_mind_map': {
    provides: ['ideas', 'concepts', 'brainstorm'],
    consumes: ['user_insights', 'pain_points', 'opportunities'],
  },
  'visualize_data': {
    provides: ['charts', 'visualizations'],
    consumes: ['quantitative_data', 'statistics', 'ratings'],
  },
  'analyze_competitors': {
    provides: ['competitor_insights', 'market_data', 'features'],
    consumes: [],
  },
  'research_competitors': {
    provides: ['competitor_list', 'market_landscape'],
    consumes: [],
  },
  'create_heuristic_evaluation': {
    provides: ['usability_issues', 'recommendations'],
    consumes: ['ui_design', 'user_flow'],
  },
};

/**
 * Tool execution result with metadata
 */
export interface ToolExecutionResult {
  toolName: string;
  success: boolean;
  output: any;
  executionTimeMs: number;
  error?: string;
}

/**
 * Tool pipeline step definition
 */
export interface PipelineStep {
  toolName: string;
  order: number;
  dependsOn?: string[]; // Tool names this step depends on
  inputMapping?: Record<string, string>; // Map previous outputs to this tool's inputs
  condition?: string; // Optional condition for execution
}

/**
 * Complete pipeline definition
 */
export interface ToolPipeline {
  steps: PipelineStep[];
  executionMode: 'sequential' | 'parallel' | 'smart'; // smart = AI decides
  context: Record<string, any>; // Accumulated context from all tools
}

/**
 * Tool analysis result from AI
 */
interface ToolAnalysis {
  requiredTools: string[];
  executionOrder: 'sequential' | 'parallel' | 'mixed';
  reasoning: string;
  toolDependencies: Array<{
    tool: string;
    dependsOn: string[];
    inputsNeeded: string[];
  }>;
  estimatedComplexity: 'simple' | 'moderate' | 'complex';
}

export class ToolPipelineService {
  /**
   * 🧠 AI-Powered Tool Analysis
   * 
   * Dynamically analyzes a task to determine:
   * 1. Which tools are needed (no hardcoded keywords!)
   * 2. Execution order (sequential vs parallel)
   * 3. Data dependencies between tools
   */
  static async analyzeTaskForTools(
    task: Task,
    agent: Agent
  ): Promise<ToolAnalysis> {
    logger.info('🧠 Analyzing task for required tools', {
      taskId: task.id,
      taskTitle: task.title,
    });

    // Get all available tools for this agent
    const availableTools = await ResearchToolRegistry.getToolsForAgent(agent);
    
    const toolDescriptions = availableTools.map(t => ({
      name: t.name,
      description: t.description.substring(0, 200), // Truncate for token efficiency
      category: t.category,
    }));

    const prompt = `You are an expert UX research workflow planner. Analyze this task and determine which professional tools are needed.

**Task Title:** ${task.title}
**Task Description:** ${task.description || 'No description provided'}

**Available Tools:**
${toolDescriptions.map(t => `- ${t.name} (${t.category}): ${t.description}`).join('\n')}

**Your Job:**
1. Determine which tools are ACTUALLY needed for this task (can be 1 or more)
2. Determine if tools should run sequentially (one after another) or in parallel
3. Identify data dependencies (e.g., "create_journey_map needs interview data")

**Rules:**
- Be SPECIFIC: Don't add tools that aren't clearly needed
- Be PRACTICAL: Most tasks need 1-3 tools, rarely more
- Consider DATA FLOW: Some tools produce data that others need
- Single deliverable tasks (e.g., "Create a wireframe") = 1 tool
- Research + Design tasks (e.g., "Research users and create journey map") = 2+ tools

**Examples:**
- "Create a persona for our app" → 1 tool: create_persona
- "Interview users about checkout and create journey map" → 2 tools: conduct_ai_interview → create_journey_map (sequential, journey needs interview data)
- "Analyze competitors and visualize market share" → 2 tools: analyze_competitors → visualize_data (sequential)
- "Create wireframe and information architecture" → 2 tools: create_wireframe + create_information_architecture (parallel, no dependency)

Respond in JSON:
{
  "requiredTools": ["tool_name_1", "tool_name_2"],
  "executionOrder": "sequential" | "parallel" | "mixed",
  "reasoning": "Brief explanation of why these tools and this order",
  "toolDependencies": [
    {
      "tool": "tool_name",
      "dependsOn": ["other_tool_name"],
      "inputsNeeded": ["what data this tool needs from previous tools"]
    }
  ],
  "estimatedComplexity": "simple" | "moderate" | "complex"
}`;

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'Tool Analysis',
        taskDescription: task.title,
        workspaceId: task.project?.workspace?.id,
        taskId: task.id,
        systemPrompt: 'You are an expert workflow planner. Always return valid JSON.',
        userPrompt: prompt,
        priority: 'cost', // Use cheap model for analysis
        temperature: 0.2,
        jsonMode: true,
      });

      const repairResult = JSONRepair.repairAndParse(response.content);
      const parsed = repairResult.data as {
        requiredTools: string[];
        executionOrder: 'sequential' | 'parallel' | 'mixed';
        reasoning: string;
        toolDependencies: Array<{ tool: string; dependsOn: string[]; inputsNeeded: string[] }>;
        estimatedComplexity: 'simple' | 'moderate' | 'complex';
      };
      
      // Validate tools exist
      const validTools = parsed.requiredTools.filter((toolName: string) =>
        availableTools.some(t => t.name === toolName)
      );

      if (validTools.length === 0) {
        logger.warn('⚠️ No valid tools detected, falling back to single tool detection', {
          taskId: task.id,
          detectedTools: parsed.requiredTools,
        });
        
        // Fallback: Use legacy single-tool detection
        const singleTool = await this.detectSingleTool(task, agent);
        return {
          requiredTools: singleTool ? [singleTool] : [],
          executionOrder: 'sequential' as const,
          reasoning: 'Fallback to single tool detection',
          toolDependencies: [],
          estimatedComplexity: 'simple' as const,
        };
      }

      // 🔄 AUTO-INFER data dependencies if not provided by AI
      let toolDependencies = parsed.toolDependencies || [];
      if (toolDependencies.length === 0 && validTools.length > 1) {
        toolDependencies = this.inferDataDependencies(validTools);
        logger.info('🔄 Auto-inferred data dependencies', {
          taskId: task.id,
          dependencies: toolDependencies,
        });
      }

      // 🔄 AUTO-DETERMINE execution order based on dependencies
      let executionOrder: 'sequential' | 'parallel' | 'mixed' = parsed.executionOrder;
      if (toolDependencies.length > 0) {
        executionOrder = 'sequential'; // If there are dependencies, must be sequential
      }

      logger.info('✅ Tool analysis complete', {
        taskId: task.id,
        requiredTools: validTools,
        executionOrder,
        complexity: parsed.estimatedComplexity,
        hasDependencies: toolDependencies.length > 0,
      });

      return {
        requiredTools: validTools,
        executionOrder,
        reasoning: parsed.reasoning,
        toolDependencies,
        estimatedComplexity: parsed.estimatedComplexity,
      };
    } catch (error) {
      logger.error('❌ Tool analysis failed', {
        taskId: task.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      // Fallback to single tool
      const singleTool = await this.detectSingleTool(task, agent);
      return {
        requiredTools: singleTool ? [singleTool] : [],
        executionOrder: 'sequential',
        reasoning: 'Fallback due to analysis error',
        toolDependencies: [],
        estimatedComplexity: 'simple',
      };
    }
  }

  /**
   * 🔄 Automatically infer data dependencies between tools
   * 
   * Uses TOOL_DATA_FLOWS to determine which tools need data from others.
   * This ensures proper execution order and data passing.
   */
  private static inferDataDependencies(tools: string[]): Array<{
    tool: string;
    dependsOn: string[];
    inputsNeeded: string[];
  }> {
    const dependencies: Array<{
      tool: string;
      dependsOn: string[];
      inputsNeeded: string[];
    }> = [];

    for (const tool of tools) {
      const toolFlow = TOOL_DATA_FLOWS[tool];
      if (!toolFlow) continue;

      const consumes = toolFlow.consumes;
      if (consumes.length === 0) continue;

      // Find which other tools in the list provide what this tool consumes
      const dependsOn: string[] = [];
      const inputsNeeded: string[] = [];

      for (const otherTool of tools) {
        if (otherTool === tool) continue;
        
        const otherFlow = TOOL_DATA_FLOWS[otherTool];
        if (!otherFlow) continue;

        // Check if otherTool provides anything this tool consumes
        const providedData = otherFlow.provides.filter(p => consumes.includes(p));
        if (providedData.length > 0) {
          dependsOn.push(otherTool);
          inputsNeeded.push(...providedData);
        }
      }

      if (dependsOn.length > 0) {
        dependencies.push({
          tool,
          dependsOn,
          inputsNeeded: [...new Set(inputsNeeded)], // Deduplicate
        });
      }
    }

    return dependencies;
  }

  /**
   * Legacy single-tool detection (fallback)
   */
  private static async detectSingleTool(task: Task, agent: Agent): Promise<string | null> {
    const availableTools = await ResearchToolRegistry.getToolsForAgent(agent);
    
    const prompt = `Select the SINGLE most appropriate tool for this task.

Task: ${task.title}
Description: ${task.description || 'N/A'}

Available tools:
${availableTools.map(t => `- ${t.name}: ${t.description.substring(0, 100)}`).join('\n')}

Respond with ONLY the tool name (e.g., "create_persona") or "none" if no tool fits.`;

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'Single Tool Detection',
        taskDescription: task.title,
        workspaceId: task.project?.workspace?.id,
        taskId: task.id,
        systemPrompt: 'Respond with only the tool name or "none".',
        userPrompt: prompt,
        priority: 'cost',
        temperature: 0.1,
      });

      const toolName = response.content.trim().toLowerCase().replace(/['"]/g, '');
      
      if (toolName === 'none') return null;
      
      const validTool = availableTools.find(t => t.name === toolName);
      return validTool ? validTool.name : null;
    } catch {
      return null;
    }
  }

  /**
   * 🚀 Execute Tool Pipeline
   * 
   * Runs multiple tools with proper data passing and context accumulation.
   */
  static async executePipeline(
    task: Task,
    agent: Agent,
    analysis: ToolAnalysis,
    taskInput: string
  ): Promise<{
    results: ToolExecutionResult[];
    combinedContext: Record<string, any>;
    success: boolean;
    cancelled?: boolean;
  }> {
    logger.info('🚀 Starting tool pipeline execution', {
      taskId: task.id,
      toolCount: analysis.requiredTools.length,
      executionOrder: analysis.executionOrder,
    });

    const results: ToolExecutionResult[] = [];
    const combinedContext: Record<string, any> = {
      taskTitle: task.title,
      taskDescription: task.description,
      originalInput: taskInput,
      toolOutputs: {},
    };

    // Build execution plan based on dependencies
    const executionPlan = this.buildExecutionPlan(analysis);

    for (const batch of executionPlan) {
      // 🛑 Check if task was cancelled/deleted before executing each batch
      const { AgentOrchestrator } = await import('./AgentOrchestrator');
      if (await AgentOrchestrator.isTaskCancelled(task.id)) {
        logger.info('🛑 Task was cancelled/deleted during pipeline execution, stopping gracefully', {
          taskId: task.id,
          batchTools: batch,
          completedTools: results.length,
        });
        // Return partial results instead of throwing
        return {
          results,
          combinedContext,
          success: false,
          cancelled: true,
        };
      }

      if (batch.length === 1) {
        // Sequential execution
        const result = await this.executeSingleTool(
          batch[0],
          task,
          agent,
          combinedContext
        );
        results.push(result);
        
        if (result.success) {
          combinedContext.toolOutputs[batch[0]] = result.output;
        }
      } else {
        // Parallel execution
        const parallelResults = await Promise.all(
          batch.map(async (toolName) => {
            // 🛑 Check cancellation before each parallel tool execution
            if (await AgentOrchestrator.isTaskCancelled(task.id)) {
              logger.info('🛑 Task was cancelled/deleted, skipping tool execution', {
                taskId: task.id,
                toolName,
              });
              // Return a cancelled result instead of throwing
              return {
                toolName,
                success: false,
                output: null,
                executionTimeMs: 0,
                error: 'Task was cancelled',
                cancelled: true,
              };
            }
            return this.executeSingleTool(toolName, task, agent, combinedContext);
          })
        );
        
        for (const result of parallelResults) {
          results.push(result);
          if (result.success) {
            combinedContext.toolOutputs[result.toolName] = result.output;
          }
        }
      }
    }

    const allSucceeded = results.every(r => r.success);
    
    logger.info('✅ Pipeline execution complete', {
      taskId: task.id,
      totalTools: results.length,
      successfulTools: results.filter(r => r.success).length,
      failedTools: results.filter(r => !r.success).length,
    });

    return {
      results,
      combinedContext,
      success: allSucceeded || results.some(r => r.success), // Success if at least one tool worked
    };
  }

  /**
   * Build execution plan from dependencies
   */
  private static buildExecutionPlan(analysis: ToolAnalysis): string[][] {
    const { requiredTools, toolDependencies, executionOrder } = analysis;

    if (executionOrder === 'parallel') {
      // All tools run at once
      return [requiredTools];
    }

    if (executionOrder === 'sequential' || toolDependencies.length === 0) {
      // Each tool runs one at a time
      return requiredTools.map(t => [t]);
    }

    // Mixed: Build dependency graph
    const dependencyMap = new Map<string, string[]>();
    for (const dep of toolDependencies) {
      dependencyMap.set(dep.tool, dep.dependsOn);
    }

    // Topological sort for proper ordering
    const batches: string[][] = [];
    const executed = new Set<string>();

    while (executed.size < requiredTools.length) {
      const batch: string[] = [];
      
      for (const tool of requiredTools) {
        if (executed.has(tool)) continue;
        
        const deps = dependencyMap.get(tool) || [];
        const allDepsExecuted = deps.every(d => executed.has(d));
        
        if (allDepsExecuted) {
          batch.push(tool);
        }
      }

      if (batch.length === 0) {
        // Circular dependency or error - execute remaining sequentially
        const remaining = requiredTools.filter(t => !executed.has(t));
        for (const t of remaining) {
          batches.push([t]);
          executed.add(t);
        }
        break;
      }

      batches.push(batch);
      batch.forEach(t => executed.add(t));
    }

    return batches;
  }

  /**
   * Execute a single tool with context
   */
  private static async executeSingleTool(
    toolName: string,
    task: Task,
    agent: Agent,
    context: Record<string, any>
  ): Promise<ToolExecutionResult> {
    const startTime = Date.now();

    logger.info(`🔧 Executing tool: ${toolName}`, {
      taskId: task.id,
      hasContext: Object.keys(context.toolOutputs || {}).length > 0,
    });

    try {
      // Get tool definition
      const tools = await ResearchToolRegistry.getToolsForAgent(agent);
      const toolDef = tools.find(t => t.name === toolName);

      if (!toolDef) {
        throw new Error(`Tool not found: ${toolName}`);
      }

      // Generate tool arguments using AI with context
      const toolArgs = await this.generateToolArguments(
        toolName,
        toolDef,
        task,
        context
      );

      // Execute tool
      const result = await ToolExecutionService.executeTool(
        toolName,
        toolArgs,
        {
          timeout: 300000, // 5 minutes
          validateInput: true,
          sanitizeOutput: true,
        }
      );

      return {
        toolName,
        success: true,
        output: result,
        executionTimeMs: Date.now() - startTime,
      };
    } catch (error) {
      logger.error(`❌ Tool execution failed: ${toolName}`, {
        taskId: task.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      return {
        toolName,
        success: false,
        output: null,
        executionTimeMs: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * 🧠 Generate tool arguments using AI with context from previous tools
   * 
   * This is the KEY to data passing - AI generates arguments based on:
   * 1. Task description
   * 2. Tool requirements
   * 3. Output from previous tools
   */
  private static async generateToolArguments(
    toolName: string,
    toolDef: any,
    task: Task,
    context: Record<string, any>
  ): Promise<any> {
    // Build context summary from previous tool outputs
    const previousOutputs = context.toolOutputs || {};
    const hasContext = Object.keys(previousOutputs).length > 0;

    let contextSummary = '';
    if (hasContext) {
      contextSummary = '\n\n**Data from previous tools:**\n';
      for (const [prevTool, output] of Object.entries(previousOutputs)) {
        // Summarize large outputs
        const outputStr = typeof output === 'string' 
          ? output.substring(0, 2000) 
          : JSON.stringify(output, null, 2).substring(0, 2000);
        contextSummary += `\n[${prevTool}]:\n${outputStr}\n`;
      }
    }

    // 🛡️ Special handling for competitor analysis - add explicit warnings
    let competitorWarning = '';
    if (toolName === 'analyze_competitors') {
      competitorWarning = `
⚠️ CRITICAL FOR COMPETITOR ANALYSIS:
- You MUST provide REAL company/product names (e.g., "Notion AI", "ChatGPT", "Figma")
- NEVER use generic placeholders like "CompanyA", "CompanyB", "Competitor 1", etc.
- If you don't have real competitor names, STOP and throw an error
- Check previous tool outputs (web_search, research_competitors) for actual names
- If no real names are available, this tool CANNOT be used

❌ INVALID (will be rejected): ["CompanyA", "CompanyB", "CompanyC"]
✅ VALID: ["Notion AI", "Figma", "Miro", "FigJam", "Sketch"]`;
    }

    const prompt = `Generate the arguments for the "${toolName}" tool based on this task.

**Task Title:** ${task.title}
**Task Description:** ${task.description || 'No description'}
${contextSummary}

**Tool Schema:**
${JSON.stringify(toolDef.parameters, null, 2)}

**Instructions:**
1. Generate valid arguments that match the schema EXACTLY
2. Use data from previous tools if relevant (e.g., interview insights for journey map)
3. Be comprehensive but realistic
4. Follow all required fields
${competitorWarning}

Respond with ONLY the JSON arguments object (no explanation):`;

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: `Generate ${toolName} arguments`,
        taskDescription: task.title,
        workspaceId: task.project?.workspace?.id,
        taskId: task.id,
        systemPrompt: `You are an expert at generating tool arguments. Return ONLY valid JSON that matches the schema. ${toolName === 'analyze_competitors' ? 'NEVER generate generic placeholder names like CompanyA, CompanyB. Only use REAL company names.' : ''}`,
        userPrompt: prompt,
        priority: 'quality', // Use quality model for argument generation
        temperature: 0.3,
        jsonMode: true,
      });

      // ✅ FIX: Extract .data from repair result (repairAndParse returns { success, data, ... })
      const repairResult = JSONRepair.repairAndParse(response.content);
      
      if (!repairResult.success) {
        logger.error(`❌ Failed to parse JSON for ${toolName} arguments`, {
          taskId: task.id,
          strategies: repairResult.strategies,
        });
        throw new Error(`Failed to parse tool arguments: ${repairResult.strategies.join(', ')}`);
      }
      
      const args = repairResult.data;
      
      // 🛡️ POST-GENERATION VALIDATION: Reject generic competitor names
      if (toolName === 'analyze_competitors' && args.competitors) {
        const genericPatterns = [
          /^company\s*[a-z0-9]$/i,
          /^competitor\s*[a-z0-9]$/i,
          /^example\s*[a-z0-9]?$/i,
          /^placeholder/i,
          /^competitor\s*\d+$/i,
          /^company\s*\d+$/i,
        ];

        const hasGenericNames = args.competitors.some((comp: string) =>
          genericPatterns.some(pattern => pattern.test(comp.trim()))
        );

        if (hasGenericNames) {
          const invalidNames = args.competitors.filter((comp: string) =>
            genericPatterns.some(pattern => pattern.test(comp.trim()))
          );
          
          logger.error('❌ Generated arguments contain generic competitor names', {
            taskId: task.id,
            invalidNames,
            allCompetitors: args.competitors,
            note: 'analyze_competitors requires real company names',
          });

          throw new Error(
            `Cannot generate valid competitor names for analysis. Task requires real company names, but AI generated generic placeholders: ${invalidNames.join(', ')}. ` +
            `Use web_search or research_competitors tool first to find actual competitors, then retry.`
          );
        }
      }
      
      logger.info(`✅ Generated arguments for ${toolName}`, {
        taskId: task.id,
        argKeys: Object.keys(args),
        usedPreviousContext: hasContext,
      });

      return args;
    } catch (error) {
      logger.error(`❌ Failed to generate arguments for ${toolName}`, {
        taskId: task.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * 📊 Combine results from multiple tools into a unified output
   */
  static combineResults(
    results: ToolExecutionResult[],
    _context: Record<string, any>
  ): {
    summary: string;
    deliverables: any[];
    combinedInsights: string[];
  } {
    const successfulResults = results.filter(r => r.success);
    
    const deliverables = successfulResults.map(r => ({
      type: r.toolName.replace('create_', '').replace('conduct_', ''),
      content: r.output,
      executionTime: r.executionTimeMs,
    }));

    // Extract insights from all outputs
    const combinedInsights: string[] = [];
    for (const result of successfulResults) {
      if (result.output?.insights) {
        combinedInsights.push(...result.output.insights);
      }
      if (result.output?.keyFindings) {
        combinedInsights.push(...result.output.keyFindings);
      }
      if (result.output?.recommendations) {
        combinedInsights.push(...result.output.recommendations);
      }
    }

    const summary = `Completed ${successfulResults.length}/${results.length} tools successfully. ` +
      `Tools executed: ${results.map(r => r.toolName).join(', ')}. ` +
      `Total execution time: ${results.reduce((sum, r) => sum + r.executionTimeMs, 0)}ms.`;

    return {
      summary,
      deliverables,
      combinedInsights: [...new Set(combinedInsights)], // Deduplicate
    };
  }
}

