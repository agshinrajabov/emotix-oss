import { Task } from '../models/Task';
import { Agent as AgentModel } from '../models/Agent';
import { TaskComplexityAnalyzer, ComplexityAnalysis } from './TaskComplexityAnalyzer';
import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { GlobalSettings } from '../models/GlobalSettings';
import { ToolModelRegistry } from './ToolModelRegistry';

/**
 * Model pricing (approximate, per 1M tokens):
 * - deepseek-chat: $0.014 input, $0.028 output (95% cheaper!)
 * - gpt-3.5-turbo: $0.50 input, $1.50 output
 * - gpt-4o-mini: $0.15 input, $0.60 output (Best balance)
 * - gpt-4o: $2.50 input, $10.00 output (Premium)
 * 
 * HYBRID STRATEGY (SuperAdmin controlled):
 * - deepseek-chat: Simple tasks (surveys, tables, basic analysis)
 * - gpt-4o-mini: Medium complexity + web search
 * - gpt-4o: High complexity + approvals
 */
export interface ModelSelection {
  model: string;
  reasoning: string;
  complexityAnalysis: ComplexityAnalysis;
  estimatedCost: 'low' | 'medium' | 'high';
  qualityGuarantee: 'standard' | 'high' | 'premium';
  temperature: number; // NEW: Optimal temperature for task type
}

export class ModelSelector {
  /**
   * Select optimal temperature based on task type
   * Lower = more deterministic, Higher = more creative
   */
  private static selectTemperature(task: Task): number {
    const taskText = `${task.title} ${task.description || ''}`.toLowerCase();
    
    // Deterministic tasks (low creativity needed)
    if (taskText.match(/wireframe|diagram|flowchart|data|analysis|chart|metric|structure/i)) {
      return 0.3; // Structured, consistent output
    }
    
    // Creative tasks (high creativity needed)
    if (taskText.match(/brainstorm|ideation|creative|storytelling|persona|concept|generate ideas/i)) {
      return 0.8; // More varied, creative output
    }
    
    // Research/Interview tasks (moderate creativity)
    if (taskText.match(/interview|survey|research|feedback|questions/i)) {
      return 0.6; // Natural but consistent
    }
    
    // Default: balanced
    return 0.5;
  }

  /**
   * Select optimal model based on task complexity and requirements
   * QUALITY FIRST: When in doubt, use better model
   * HYBRID SUPPORT: Checks GlobalSettings for AI strategy (OpenAI Only vs Hybrid vs DeepSeek Preferred)
   */
  static async selectModel(task: Task, agent?: AgentModel): Promise<ModelSelection> {
    // Analyze task complexity
    const complexityAnalysis = TaskComplexityAnalyzer.analyze(task, agent);

    // Select model based on complexity, task type, AND global settings
    const model = await this.determineModel(complexityAnalysis, task, agent);
    const reasoning = this.buildReasoning(complexityAnalysis, task, model);
    const estimatedCost = this.estimateCost(model);
    const qualityGuarantee = this.getQualityGuarantee(model);
    const temperature = this.selectTemperature(task); // NEW: Optimal temperature

    logger.info('Model selected for task', {
      taskId: task.id,
      taskTitle: task.title,
      model,
      complexity: complexityAnalysis.level,
      score: complexityAnalysis.score,
      estimatedCost,
      qualityGuarantee,
      temperature, // NEW: Log temperature
    });

    return {
      model,
      reasoning,
      complexityAnalysis,
      estimatedCost,
      qualityGuarantee,
      temperature, // NEW: Include in return
    };
  }

  /**
   * Determine model with TOOL-FIRST ARCHITECTURE + HYBRID SUPPORT
   * 
   * PRIORITY ORDER:
   * 1. Required tool compatibility (HIGHEST PRIORITY)
   * 2. Extracted tools from description
   * 3. GlobalSettings hybrid strategy
   * 4. Complexity-based fallback
   */
  private static async determineModel(
    analysis: ComplexityAnalysis,
    task: Task,
    agent?: AgentModel
  ): Promise<string> {
    // ========================================
    // RULE 0: TOOL-FIRST SELECTION (NEW!)
    // ========================================
    
    // ✅ PRIORITY 1: Explicit tool requirement in database
    if (task.requiredTool) {
      const toolModel = ToolModelRegistry.getModelForTool(
        task.requiredTool,
        analysis.score < 7, // Prefer cheap if low complexity
        analysis.score
      );
      
      logger.info('🔧 Model selected based on explicit tool requirement', {
        taskId: task.id,
        requiredTool: task.requiredTool,
        selectedModel: toolModel,
        complexity: analysis.score,
        contract: ToolModelRegistry.getToolContract(task.requiredTool),
      });
      
      return toolModel;
    }
    
    // ✅ PRIORITY 2: Extract tools mentioned in description
    const mentionedTools = this.extractToolsFromDescription(task.description);
    if (mentionedTools.length > 0) {
      const compatibleModel = ToolModelRegistry.findModelForTools(
        mentionedTools,
        analysis.score >= 7 // Prefer quality if high complexity
      );
      
      if (compatibleModel) {
        logger.info('🔧 Model selected to support multiple mentioned tools', {
          taskId: task.id,
          tools: mentionedTools,
          selectedModel: compatibleModel,
          complexity: analysis.score,
        });
        return compatibleModel;
      } else {
        logger.warn('⚠️ No single model supports all mentioned tools, falling back to hybrid strategy', {
          taskId: task.id,
          tools: mentionedTools,
        });
      }
    }
    
    // ========================================
    // HYBRID STRATEGY (GlobalSettings)
    // ========================================
    
    // Get global settings for AI strategy
    const settingsRepo = AppDataSource.getRepository(GlobalSettings);
    let settings = await settingsRepo.findOne({ where: {} });

    // Default to OpenAI Only if no settings
    const strategy = settings?.aiModelStrategy || 'openai_only';
    const hybridConfig = settings?.hybridConfig || {
      deepseekForSimpleTasks: true,
      openaiForWebSearch: true,
      openaiForApprovals: true,
      qualityRetryEnabled: true,
    };

    // Senior agents on complex tasks — use Gemini Pro (strongest reasoning)
    // ⚠️ POLICY: OpenAI reserved for web_search only
    if ((agent?.seniorityLevel === 'senior' || agent?.seniorityLevel === 'lead') && analysis.score >= 6) {
      return 'gemini-2.5-pro'; // Senior expertise requires best reasoning model
    }

    // ========================================
    // HYBRID STRATEGY ROUTING
    // ========================================
    
    const taskText = `${task.title} ${task.description || ''}`.toLowerCase();
    
    if (strategy === 'hybrid') {
      // ========================================
      // 🛡️ PRODUCTION: INTELLIGENT HYBRID SELECTION
      // DeepSeek: Simple structured tasks (surveys, tables, formatting)
      // OpenAI: Complex reasoning, web search, creative work
      // ========================================
      
      // ⚠️ POLICY: OpenAI ONLY for web search tasks. Everything else → Gemini/DeepSeek.
      const requiresOpenAI =
        taskText.match(/web search|web_search|research.*competitor|find.*online|search.*internet|analyze.*market/i); // Web research ONLY

      if (requiresOpenAI) {
        const model = 'gpt-4o-mini'; // Cheapest OpenAI for web search
        logger.info('🔒 Using OpenAI for web search task', {
          model,
          reason: 'Web search requires OpenAI hosted tools',
          score: analysis.score,
        });
        return model;
      }

      // Complex/creative/critical tasks → Gemini Pro (best reasoning, NOT OpenAI)
      const requiresAdvancedReasoning =
        taskText.match(/approval|decision|critical|urgent|important|evaluate.*quality/i) ||
        taskText.match(/creative|brainstorm|design.*concept|innovative|storytelling/i) ||
        analysis.score >= 8;

      if (requiresAdvancedReasoning) {
        logger.info('🧠 Using Gemini Pro for complex/creative task', {
          model: 'gemini-2.5-pro',
          reason: 'Advanced reasoning (OpenAI reserved for web search)',
          score: analysis.score,
        });
        return 'gemini-2.5-pro';
      }
      
      // ✅ DeepSeek is EXCELLENT for structured/simple tasks (score <= 6)
      if (analysis.score <= 6 && hybridConfig.deepseekForSimpleTasks) {
        const deepseekExcellentAt = /survey|interview.*guide|questionnaire|table|list|format|extract|organize|compile|summarize.*data|create.*structure|basic.*analysis|simple.*report/i;
        
        if (taskText.match(deepseekExcellentAt)) {
          logger.info('💰 Using DeepSeek for structured task (95% cost savings)', {
            score: analysis.score,
            taskType: 'structured/simple',
          });
          return 'deepseek-chat'; // 95% cheaper, excellent quality for these tasks!
        }
      }

      // 🤔 Medium complexity (5-7) without clear OpenAI requirement
      // Try DeepSeek first (cost optimization), fallback available
      if (analysis.score >= 5 && analysis.score <= 7) {
        // If it's a data processing/analysis task, DeepSeek is fine
        if (taskText.match(/analyze|process|format|structure|organize|compile|extract/i)) {
          logger.info('💰 Using DeepSeek for medium complexity data task', {
            score: analysis.score,
            reason: 'Data processing - DeepSeek capable',
          });
          return 'deepseek-chat';
        }
        
        // Otherwise, use Gemini Flash for medium complexity (cost-effective + capable)
        // ⚠️ POLICY: OpenAI reserved for web_search only
        logger.info('💰 Using Gemini Flash for medium complexity', {
          score: analysis.score,
        });
        return 'gemini-2.0-flash';
      }

      // Simple tasks (score < 5) - DeepSeek default
      if (analysis.score < 5) {
        logger.info('💰 Using DeepSeek for simple task', {
          score: analysis.score,
        });
        return 'deepseek-chat';
      }

      // Fallback: Gemini Flash (cost-effective)
      return 'gemini-2.0-flash';
    }

    // ========================================
    // DEEPSEEK PREFERRED STRATEGY
    // ========================================
    
    else if (strategy === 'deepseek_preferred') {
      // ⚠️ POLICY: OpenAI reserved for web_search only
      // Use DeepSeek for everything, Gemini Pro for critical tasks
      if (analysis.score <= 7) {
        logger.info('💰 Using DeepSeek (preferred strategy)');
        return 'deepseek-chat';
      }

      // Critical tasks use Gemini Pro (strongest reasoning, NOT OpenAI)
      logger.info('🧠 Using Gemini Pro for critical task (deepseek_preferred strategy)');
      return 'gemini-2.5-pro';
    }

    // ========================================
    // OPENAI ONLY STRATEGY (Default/Fallback)
    // ========================================
    
    // Complex tasks
    if (analysis.score >= 8) {
      return 'gpt-4o';
    }

    // Medium complexity
    if (analysis.score >= 4) {
      return 'gpt-4o-mini';
    }

    // Simple tasks
    return 'gpt-4o-mini'; // Safe default (no gpt-3.5-turbo)
  }

  /**
   * Build reasoning for model selection
   */
  private static buildReasoning(
    analysis: ComplexityAnalysis,
    _task: Task,
    selectedModel: string
  ): string {
    const reasons: string[] = [];

    switch (selectedModel) {
      case 'gpt-4o':
        reasons.push('Premium quality required');
        if (analysis.factors.requiresDecision >= 3) {
          reasons.push('Critical decision-making task');
        }
        if (analysis.score >= 8) {
          reasons.push('High complexity detected');
        }
        break;

      case 'gpt-4o-mini':
        reasons.push('Balanced quality and cost');
        if (analysis.level === 'medium') {
          reasons.push('Medium complexity task');
        }
        break;

      case 'gpt-3.5-turbo':
        reasons.push('Cost-optimized for simple task');
        if (analysis.level === 'simple') {
          reasons.push('Routine operation suitable for efficient processing');
        }
        break;
    }

    reasons.push(analysis.reasoning);

    return reasons.join('. ');
  }

  /**
   * Extract tool names mentioned in task description
   * 
   * Looks for patterns like:
   * - "use web_search"
   * - "use the web_search tool"
   * - "using web_search to..."
   * 
   * @param description - Task description text
   * @returns Array of tool names found
   */
  private static extractToolsFromDescription(description?: string | null): string[] {
    if (!description) return [];
    
    const found: string[] = [];
    const descLower = description.toLowerCase();
    
    // Manual list of known tools (dynamically loaded from TOOL_MODEL_CONTRACTS)
    const toolNames = [
      'web_search',
      'analyze_competitors',
      'conduct_ai_interview',
      'create_ai_survey',
      'conduct_ai_survey',
      'create_journey_map',
      'create_user_flow',
      'create_mind_map',
      'create_table',
      'visualize_data',
      'create_information_architecture',
      'create_flowchart',
      'create_wireframe',
      'organize_team_meeting',
      'get_google_analytics_data',
    ];
    
    for (const tool of toolNames) {
      // Match patterns: "use web_search", "use the web_search tool", "using web_search"
      const patterns = [
        new RegExp(`\\buse\\s+(?:the\\s+)?${tool}(?:\\s+tool)?\\b`, 'i'),
        new RegExp(`\\busing\\s+${tool}\\b`, 'i'),
        new RegExp(`\\b${tool}\\s+tool\\b`, 'i'),
      ];
      
      if (patterns.some(p => p.test(descLower))) {
        found.push(tool);
      }
    }
    
    if (found.length > 0) {
      logger.debug('🔍 Extracted tools from task description', {
        description: description.substring(0, 100),
        toolsFound: found,
      });
    }
    
    return found;
  }
  
  /**
   * Estimate relative cost
   */
  private static estimateCost(model: string): 'low' | 'medium' | 'high' {
    switch (model) {
      case 'deepseek-chat':
        return 'low'; // 95% cheaper than GPT-4o!
      case 'gpt-3.5-turbo':
        return 'low';
      case 'gpt-4o-mini':
        return 'medium';
      case 'gpt-4o':
        return 'high';
      default:
        return 'medium';
    }
  }

  /**
   * Get quality guarantee level
   */
  private static getQualityGuarantee(model: string): 'standard' | 'high' | 'premium' {
    switch (model) {
      case 'deepseek-chat':
        return 'high'; // ~88-90% quality (good for simple tasks)
      case 'gpt-3.5-turbo':
        return 'standard'; // ~85% quality
      case 'gpt-4o-mini':
        return 'high'; // ~92% quality
      case 'gpt-4o':
        return 'premium'; // ~98% quality
      default:
        return 'high';
    }
  }

  /**
   * Check if model upgrade is recommended
   */
  static shouldUpgradeModel(currentModel: string, task: Task, agent?: AgentModel): boolean {
    const analysis = TaskComplexityAnalyzer.analyze(task, agent);

    // If already using best model, no upgrade needed
    if (currentModel === 'gpt-4o') return false;

    // Upgrade if complexity increased
    if (currentModel === 'gpt-3.5-turbo' && analysis.score >= 4) return true;
    if (currentModel === 'gpt-4o-mini' && analysis.score >= 8) return true;

    return false;
  }
}

