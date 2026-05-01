/**
 * Dynamic Tool Registry
 * 
 * NO HARDCODING - Tools are registered dynamically with full metadata.
 * Supports automatic discovery, capability matching, and version management.
 * 
 * Philosophy:
 * - Tools register themselves with capabilities
 * - Agents match to tools based on role + requirements
 * - System learns which tools work best for which tasks
 */

import { logger } from '../../config/logger';
import { Agent } from '../../models/Agent';
import { Task } from '../../models/Task';
import { 
  ToolDefinition, 
  ToolRegistryEntry,
} from './types/ToolDefinition';

export class ToolRegistry {
  private static instance: ToolRegistry;
  private tools: Map<string, ToolRegistryEntry> = new Map();
  private initialized = false;

  private constructor() {}

  static getInstance(): ToolRegistry {
    if (!ToolRegistry.instance) {
      ToolRegistry.instance = new ToolRegistry();
    }
    return ToolRegistry.instance;
  }

  /**
   * Initialize registry and discover tools
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;

    logger.info('🔧 Initializing Professional Tool Registry...');

    // Auto-discover tools (will be implemented)
    // For now, we'll register tools manually but with full metadata
    
    this.initialized = true;
    logger.info(`✅ Tool Registry initialized with ${this.tools.size} tools`);
  }

  /**
   * Register a tool dynamically
   */
  registerTool(definition: ToolDefinition): void {
    const toolId = definition.metadata.id;

    if (this.tools.has(toolId)) {
      logger.warn(`⚠️ Tool ${toolId} already registered, updating...`);
    }

    const entry: ToolRegistryEntry = {
      definition,
      registered: new Date(),
      lastUpdated: new Date(),
      enabled: true,
      stats: {
        totalExecutions: 0,
        successfulExecutions: 0,
        failedExecutions: 0,
        averageExecutionTime: 0,
        totalCost: 0,
      },
    };

    this.tools.set(toolId, entry);

    logger.info(`📦 Registered tool: ${definition.metadata.displayName}`, {
      toolId,
      category: definition.metadata.category,
      complexity: definition.capabilities.complexity,
      version: definition.metadata.version,
    });
  }

  /**
   * Get tools for an agent based on role and requirements
   * INTELLIGENT MATCHING - no hardcoding!
   */
  getToolsForAgent(agent: Agent): ToolDefinition[] {
    const matchingTools: ToolDefinition[] = [];

    for (const [toolId, entry] of this.tools.entries()) {
      if (!entry.enabled) continue;

      const { definition } = entry;
      const { requirements } = definition;

      // Check role match
      const roleMatch = 
        requirements.requiredRoles.includes('*') || 
        requirements.requiredRoles.includes(agent.role);

      if (!roleMatch) continue;

      // Check seniority (if specified)
      if (requirements.minAgentSeniority) {
        const seniorityLevels = ['junior', 'mid', 'senior', 'head'];
        const agentLevel = seniorityLevels.indexOf(agent.seniorityLevel || 'mid');
        const requiredLevel = seniorityLevels.indexOf(requirements.minAgentSeniority);

        if (agentLevel < requiredLevel) {
          logger.debug(`❌ Tool ${toolId} requires ${requirements.minAgentSeniority}, agent is ${agent.seniorityLevel}`);
          continue;
        }
      }

      // Check workspace tier (future)
      // Check integrations (future)

      matchingTools.push(definition);
    }

    logger.info(`📦 Found ${matchingTools.length} tools for agent ${agent.name}`, {
      agentId: agent.id,
      role: agent.role,
      seniority: agent.seniorityLevel,
      toolNames: matchingTools.map(t => t.metadata.name),
    });

    return matchingTools;
  }

  /**
   * Find best tool for a task
   * ML-based tool selection (future enhancement)
   */
  findBestToolForTask(task: Task, availableTools: ToolDefinition[]): ToolDefinition | null {
    // Simple heuristic for now - can be ML-based later
    const taskLower = `${task.title} ${task.description || ''}`.toLowerCase();

    // Score tools based on task description
    const scoredTools = availableTools.map(tool => {
      let score = 0;

      // Keyword matching (basic)
      const keywords = tool.metadata.description.toLowerCase().split(' ');
      keywords.forEach(keyword => {
        if (taskLower.includes(keyword)) score += 1;
      });

      // Category matching
      // (Task.type is optional, skip if not available)
      const taskType = (task as any).type;
      if (taskType && tool.metadata.category === taskType) {
        score += 10;
      }

      // Complexity matching
      const taskComplexity = this.estimateTaskComplexity(task);
      if (tool.capabilities.complexity === taskComplexity) {
        score += 5;
      }

      return { tool, score };
    });

    // Sort by score
    scoredTools.sort((a, b) => b.score - a.score);

    const bestTool = scoredTools[0]?.tool || null;

    if (bestTool) {
      logger.info(`🎯 Selected tool for task`, {
        taskId: task.id,
        taskTitle: task.title,
        selectedTool: bestTool.metadata.name,
        score: scoredTools[0].score,
      });
    }

    return bestTool;
  }

  /**
   * Get tool by ID
   */
  getTool(toolId: string): ToolDefinition | null {
    const entry = this.tools.get(toolId);
    return entry ? entry.definition : null;
  }

  /**
   * Update tool statistics after execution
   */
  updateToolStats(
    toolId: string, 
    success: boolean, 
    executionTime: number, 
    cost: number
  ): void {
    const entry = this.tools.get(toolId);
    if (!entry) return;

    entry.stats.totalExecutions++;
    if (success) {
      entry.stats.successfulExecutions++;
    } else {
      entry.stats.failedExecutions++;
    }

    // Update average execution time (rolling average)
    const totalTime = entry.stats.averageExecutionTime * (entry.stats.totalExecutions - 1);
    entry.stats.averageExecutionTime = (totalTime + executionTime) / entry.stats.totalExecutions;

    entry.stats.totalCost += cost;
    entry.lastUpdated = new Date();

    logger.debug(`📊 Updated stats for tool ${toolId}`, {
      successRate: (entry.stats.successfulExecutions / entry.stats.totalExecutions * 100).toFixed(1) + '%',
      avgTime: `${entry.stats.averageExecutionTime.toFixed(0)}ms`,
      totalCost: `$${entry.stats.totalCost.toFixed(4)}`,
    });
  }

  /**
   * Get all tools (for admin dashboard)
   */
  getAllTools(): ToolRegistryEntry[] {
    return Array.from(this.tools.values());
  }

  /**
   * Estimate task complexity (simple heuristic)
   * Can be ML-based in the future
   */
  private estimateTaskComplexity(task: Task): 'simple' | 'medium' | 'complex' {
    const description = `${task.title} ${task.description || ''}`.toLowerCase();
    
    // Complex keywords
    const complexKeywords = ['analyze', 'strategic', 'comprehensive', 'multi-step', 'reasoning'];
    const hasComplexKeyword = complexKeywords.some(kw => description.includes(kw));
    
    if (hasComplexKeyword || (task.description?.length || 0) > 500) {
      return 'complex';
    }

    // Simple keywords
    const simpleKeywords = ['create', 'list', 'find', 'show'];
    const hasSimpleKeyword = simpleKeywords.some(kw => description.includes(kw));
    
    if (hasSimpleKeyword && (task.description?.length || 0) < 200) {
      return 'simple';
    }

    return 'medium';
  }
}

// Export singleton instance
export const toolRegistry = ToolRegistry.getInstance();

