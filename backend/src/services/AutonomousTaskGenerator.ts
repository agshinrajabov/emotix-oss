/**
 * AutonomousTaskGenerator
 * 
 * AI-powered task generation for 24/7 autonomous mode.
 * Analyzes completed deliverables and project goals to determine
 * what work should be done next.
 * 
 * Uses cost-effective models (Gemini/DeepSeek) for planning.
 */

import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';

export interface TaskSuggestion {
  title: string;
  description: string;
  assignToRole: string;
  tool: string;
  priority: 'high' | 'medium' | 'low';
  estimatedMinutes: number;
  dependsOn?: string[]; // Titles of tasks this depends on
}

export interface AutoGenerationContext {
  projectDescription: string;
  projectCategory: string;
  completedDeliverables: {
    type: string;
    title: string;
    summary?: string;
    keyInsights?: string[];
  }[];
  projectGoals: string[];
  currentPhase?: number;
  workspaceId?: string;
}

const AUTONOMOUS_PLANNER_PROMPT = `You are an AI Product Development Director planning the next phase of work.

Your role is to analyze what has been accomplished and determine what work should be done next to move the project forward.

RULES:
1. Generate 2-4 tasks that logically follow from what's been completed
2. Ensure tasks are diverse - don't repeat similar work
3. Progress through the product development lifecycle:
   - Discovery: User research, competitor analysis, market research
   - Definition: User personas, journey maps, problem statements
   - Design: Wireframes, UI designs, prototypes
   - Documentation: Technical specs, requirements, pitch decks
   - Validation: Usability testing, feedback synthesis
4. Each task MUST specify a tool that creates a deliverable
5. Assign appropriate roles (Research Lead, UX Designer, Product Manager, etc.)

AVAILABLE TOOLS:
- create_interview: User/stakeholder interview reports
- create_survey: Survey design and analysis
- create_competitor_analysis: Competitive landscape reports
- create_user_persona: User persona documents
- create_journey_map: Customer journey maps
- create_wireframe: Low-fidelity screen wireframes
- create_ui_design: High-fidelity UI mockups
- create_chart: Data visualizations
- create_document: General documents (specs, plans)
- create_pitch_deck: Investor/stakeholder presentations
- create_swot_analysis: SWOT analysis documents
- create_business_model_canvas: Business model canvases

RESPOND IN JSON FORMAT:
{
  "reasoning": "Brief explanation of why these tasks are next",
  "tasks": [
    {
      "title": "Task title",
      "description": "Detailed description of what to do",
      "assignToRole": "Role name",
      "tool": "tool_name",
      "priority": "high|medium|low",
      "estimatedMinutes": 30
    }
  ],
  "isProjectComplete": false,
  "completionReason": null
}

Set isProjectComplete=true if the project has enough deliverables for an MVP and no critical gaps remain.`;

export class AutonomousTaskGenerator {
  /**
   * Generate next tasks based on what's been completed
   */
  static async generateNextTasks(context: AutoGenerationContext): Promise<{
    tasks: TaskSuggestion[];
    reasoning: string;
    isProjectComplete: boolean;
    completionReason?: string;
  }> {
    const startTime = Date.now();

    logger.info('🤖 Autonomous task generation starting', {
      completedDeliverables: context.completedDeliverables.length,
      projectCategory: context.projectCategory,
      phase: context.currentPhase,
    });

    try {
      const userPrompt = this.buildContextPrompt(context);

      const response = await UnifiedAIService.complete({
        taskTitle: 'Autonomous Task Planning',
        taskDescription: 'Determine next phase of work for autonomous project',
        workspaceId: context.workspaceId,
        systemPrompt: AUTONOMOUS_PLANNER_PROMPT,
        userPrompt,
        priority: 'speed', // Use cost-effective model
        temperature: 0.7,
        jsonMode: true,
      });

      const result = this.parseResponse(response.content);

      logger.info('✅ Autonomous tasks generated', {
        taskCount: result.tasks.length,
        reasoning: result.reasoning.substring(0, 100),
        isComplete: result.isProjectComplete,
        duration: Date.now() - startTime,
      });

      return result;
    } catch (error) {
      logger.error('❌ Autonomous task generation failed', {
        error: error instanceof Error ? error.message : 'Unknown',
      });

      // Return empty tasks on error - workflow will complete
      return {
        tasks: [],
        reasoning: 'Task generation failed',
        isProjectComplete: true,
        completionReason: 'Error in task generation',
      };
    }
  }

  /**
   * Build the context prompt for the AI
   */
  private static buildContextPrompt(context: AutoGenerationContext): string {
    const deliverablesList = context.completedDeliverables
      .map((d, i) => `${i + 1}. [${d.type}] ${d.title}${d.summary ? ` - ${d.summary}` : ''}`)
      .join('\n');

    const goals = context.projectGoals.join('\n- ');

    return `
PROJECT: ${context.projectDescription}
CATEGORY: ${context.projectCategory}
CURRENT PHASE: ${context.currentPhase || 1}

COMPLETED DELIVERABLES (${context.completedDeliverables.length}):
${deliverablesList || 'None yet'}

PROJECT GOALS:
- ${goals || 'Build an MVP'}

Based on what's been completed, what should we work on next?
Consider the logical progression of product development and fill any gaps.
`;
  }

  /**
   * Parse and validate the AI response
   */
  private static parseResponse(content: string): {
    tasks: TaskSuggestion[];
    reasoning: string;
    isProjectComplete: boolean;
    completionReason?: string;
  } {
    try {
      // Clean potential markdown code blocks
      let cleanContent = content;
      if (content.includes('```')) {
        cleanContent = content
          .replace(/```json\s*/g, '')
          .replace(/```\s*/g, '')
          .trim();
      }

      const parsed = JSON.parse(cleanContent);

      // Validate and normalize tasks
      const tasks: TaskSuggestion[] = (parsed.tasks || [])
        .filter((t: any) => t.title && t.assignToRole && t.tool)
        .map((t: any) => ({
          title: t.title,
          description: t.description || t.title,
          assignToRole: t.assignToRole,
          tool: t.tool,
          priority: t.priority || 'medium',
          estimatedMinutes: t.estimatedMinutes || 30,
        }));

      return {
        tasks,
        reasoning: parsed.reasoning || 'Continuing project development',
        isProjectComplete: parsed.isProjectComplete === true,
        completionReason: parsed.completionReason,
      };
    } catch (error) {
      logger.warn('⚠️ Failed to parse autonomous task response', {
        error: error instanceof Error ? error.message : 'Unknown',
        contentPreview: content.substring(0, 200),
      });

      return {
        tasks: [],
        reasoning: 'Parse error',
        isProjectComplete: true,
        completionReason: 'Failed to parse task suggestions',
      };
    }
  }

  /**
   * Check if a specific deliverable type exists in the project
   */
  static hasDeliverableType(
    deliverables: { type: string }[],
    type: string
  ): boolean {
    return deliverables.some(d => d.type.toLowerCase().includes(type.toLowerCase()));
  }

  /**
   * Get recommended next steps based on project category
   */
  static getRecommendedFlow(category: string): string[] {
    const flows: Record<string, string[]> = {
      software_development: [
        'competitor_analysis',
        'user_persona',
        'journey_map',
        'wireframe',
        'ui_design',
        'technical_spec',
      ],
      design_product: [
        'user_research',
        'user_persona',
        'journey_map',
        'wireframe',
        'ui_design',
        'design_system',
      ],
      business_strategy: [
        'market_research',
        'competitor_analysis',
        'swot_analysis',
        'business_model_canvas',
        'pitch_deck',
      ],
      marketing_campaign: [
        'market_research',
        'user_persona',
        'competitor_analysis',
        'content_strategy',
        'landing_page',
      ],
      general: [
        'research',
        'analysis',
        'wireframe',
        'document',
      ],
    };

    return flows[category] || flows.general;
  }
}
