import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { Task } from '../models/Task';
import { Agent } from '../models/Agent';
import { Project } from '../models/Project';
import { TaskSuggestion } from './ProductAnalysisService';

/**
 * TaskPlanGenerator
 * 
 * Creates initial task plans from AI suggestions.
 * Tasks are assigned to agents based on role matching.
 */

export class TaskPlanGenerator {
  
  /**
   * Create tasks from suggestions
   */
  static async createTaskPlan(
    projectId: string,
    agents: Agent[],
    suggestions: TaskSuggestion[]
  ): Promise<Task[]> {
    logger.info('📋 Creating task plan', { 
      projectId, 
      taskCount: suggestions.length,
      agentCount: agents.length,
    });

    const taskRepo = AppDataSource.getRepository(Task);
    const projectRepo = AppDataSource.getRepository(Project);
    
    const project = await projectRepo.findOne({ where: { id: projectId } });
    if (!project) {
      throw new Error(`Project ${projectId} not found`);
    }

    const createdTasks: Task[] = [];
    
    // Sort by priority
    const sortedSuggestions = [...suggestions].sort((a, b) => {
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });

    for (let i = 0; i < sortedSuggestions.length; i++) {
      const suggestion = sortedSuggestions[i];
      
      // Find matching agent
      const assignedAgent = this.findMatchingAgent(agents, suggestion.assignToRole);
      
      if (!assignedAgent) {
        logger.warn('⚠️ No matching agent for task', { 
          taskTitle: suggestion.title, 
          requiredRole: suggestion.assignToRole,
        });
        continue;
      }

      const task = taskRepo.create({
        project: { id: projectId },
        assignedTo: { id: assignedAgent.id },
        title: suggestion.title,
        description: suggestion.description,
        status: 'pending',
        priority: suggestion.priority, // 'high', 'medium', 'low' - string type
        requiredTool: suggestion.tool,
        order: i,
      });

      await taskRepo.save(task);
      createdTasks.push(task);
    }

    logger.info('✅ Task plan created', {
      projectId,
      taskCount: createdTasks.length,
      tasks: createdTasks.map(t => t.title),
    });

    return createdTasks;
  }

  /**
   * Find agent matching the required role
   */
  private static findMatchingAgent(agents: Agent[], requiredRole: string): Agent | null {
    const lowerRole = requiredRole.toLowerCase();
    
    // Exact match
    let match = agents.find(a => a.role.toLowerCase() === lowerRole);
    if (match) return match;
    
    // Partial match
    match = agents.find(a => 
      a.role.toLowerCase().includes(lowerRole) ||
      lowerRole.includes(a.role.toLowerCase())
    );
    if (match) return match;
    
    // Keyword matching
    const roleKeywords: Record<string, string[]> = {
      research: ['researcher', 'analyst'],
      design: ['designer', 'ux', 'ui'],
      development: ['developer', 'engineer', 'technical'],
      content: ['writer', 'content', 'copywriter'],
      business: ['analyst', 'business', 'strategy'],
    };
    
    for (const [_category, keywords] of Object.entries(roleKeywords)) {
      if (keywords.some(kw => lowerRole.includes(kw))) {
        match = agents.find(a => 
          keywords.some(kw => a.role.toLowerCase().includes(kw))
        );
        if (match) return match;
      }
    }
    
    // Fallback: return first available agent
    return agents[0] || null;
  }

  /**
   * Get default task plan (fallback)
   */
  static getDefaultTaskPlan(): TaskSuggestion[] {
    return [
      { 
        title: 'Competitor Analysis', 
        description: 'Research and analyze main competitors in the market',
        assignToRole: 'Business Analyst', 
        tool: 'research_competitors', 
        priority: 'high', 
        estimatedMinutes: 15 
      },
      { 
        title: 'User Interviews', 
        description: 'Conduct AI-powered interviews to understand user needs',
        assignToRole: 'UX Researcher', 
        tool: 'conduct_ai_interview', 
        priority: 'high', 
        estimatedMinutes: 20 
      },
      { 
        title: 'Initial Wireframes', 
        description: 'Create low-fidelity wireframes for core screens',
        assignToRole: 'Product Designer', 
        tool: 'create_wireframe', 
        priority: 'medium', 
        estimatedMinutes: 15 
      },
    ];
  }
}
