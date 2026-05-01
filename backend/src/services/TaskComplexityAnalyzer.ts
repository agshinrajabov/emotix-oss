import { Task } from '../models/Task';
import { Agent as AgentModel } from '../models/Agent';
import { logger } from '../config/logger';

/**
 * Complexity Score Ranges (OPTIMIZED for cost efficiency):
 * 0-4: Simple (GPT-3.5 Turbo safe - %33 increase)
 * 5-7: Medium (GPT-4o-mini)
 * 8-10: Complex (GPT-4o required)
 */
export interface ComplexityAnalysis {
  score: number;
  level: 'simple' | 'medium' | 'complex';
  factors: {
    priority: number;
    descriptionLength: number;
    taskType: number;
    agentSeniority: number;
    requiresDecision: number;
  };
  reasoning: string;
}

export class TaskComplexityAnalyzer {
  /**
   * Analyze task complexity to determine optimal model
   */
  static analyze(task: Task, agent?: AgentModel): ComplexityAnalysis {
    const factors = {
      priority: this.analyzePriority(task),
      descriptionLength: this.analyzeDescriptionLength(task),
      taskType: this.analyzeTaskType(task),
      agentSeniority: this.analyzeAgentSeniority(agent),
      requiresDecision: this.analyzeDecisionRequirement(task),
    };

    const score = Object.values(factors).reduce((sum, val) => sum + val, 0);
    const level = this.determineLevel(score);
    const reasoning = this.buildReasoning(factors, score, level);

    logger.info('Task complexity analyzed', {
      taskId: task.id,
      taskTitle: task.title,
      score,
      level,
      factors,
    });

    return { score, level, factors, reasoning };
  }

  /**
   * Priority scoring:
   * - urgent/high: 3 points (quality critical)
   * - medium: 1 point
   * - low: 0 points
   */
  private static analyzePriority(task: Task): number {
    switch (task.priority) {
      case 'urgent':
      case 'high':
        return 3;
      case 'medium':
        return 1;
      default:
        return 0;
    }
  }

  /**
   * Description length scoring:
   * - Very long (>800 chars): 2 points (complex requirement)
   * - Long (>400 chars): 1 point
   * - Short: 0 points
   */
  private static analyzeDescriptionLength(task: Task): number {
    const length = task.description?.length || 0;
    if (length > 800) return 2;
    if (length > 400) return 1;
    return 0;
  }

  /**
   * Task type scoring based on keywords:
   * - Strategic/Decision keywords: 3-4 points (GPT-4o required)
   * - Analysis/Design keywords: 2 points
   * - Research/Collection keywords: 0-1 points (GPT-3.5 safe)
   */
  private static analyzeTaskType(task: Task): number {
    const text = `${task.title} ${task.description || ''}`.toLowerCase();

    // Strategic/Critical keywords (4 points)
    const strategicKeywords = [
      'strategy',
      'decide',
      'decision',
      'approve',
      'evaluate',
      'critical',
      'architecture',
      'design system',
    ];
    if (strategicKeywords.some((k) => text.includes(k))) {
      return 4;
    }

    // Analysis/Design keywords (2 points)
    const analysisKeywords = [
      'analyze',
      'design',
      'prototype',
      'wireframe',
      'usability',
      'interaction',
      'navigation',
    ];
    if (analysisKeywords.some((k) => text.includes(k))) {
      return 2;
    }

    // Research/Simple keywords (0 points - GPT-3.5 safe)
    const researchKeywords = [
      'research',
      'search',
      'collect',
      'list',
      'find',
      'gather',
      'survey',
      'interview questions',
    ];
    if (researchKeywords.some((k) => text.includes(k))) {
      return 0;
    }

    // Default: medium complexity
    return 1;
  }

  /**
   * Agent seniority scoring:
   * - Senior: 2 points (complex tasks expected)
   * - Mid: 1 point
   * - Junior: 0 points (simple tasks, GPT-3.5 safe)
   */
  private static analyzeAgentSeniority(agent?: AgentModel): number {
    if (!agent) return 1;

    switch (agent.seniorityLevel) {
      case 'senior':
      case 'lead':
        return 2;
      case 'mid':
        return 1;
      default:
        return 0;
    }
  }

  /**
   * Decision requirement scoring:
   * - Approval/Evaluation tasks: 3 points (GPT-4o required)
   * - Recommendation tasks: 1 point
   * - Execution tasks: 0 points
   */
  private static analyzeDecisionRequirement(task: Task): number {
    const text = `${task.title} ${task.description || ''}`.toLowerCase();

    // High-stakes decision keywords
    if (
      text.includes('approve') ||
      text.includes('reject') ||
      text.includes('evaluate') ||
      text.includes('decide')
    ) {
      return 3;
    }

    // Recommendation keywords
    if (text.includes('recommend') || text.includes('suggest') || text.includes('propose')) {
      return 1;
    }

    return 0;
  }

  /**
   * Determine complexity level from score
   * OPTIMIZED: Increased simple threshold from 3 to 4
   */
  private static determineLevel(score: number): 'simple' | 'medium' | 'complex' {
    if (score <= 4) return 'simple'; // Increased from 3 to 4
    if (score <= 7) return 'medium';
    return 'complex';
  }

  /**
   * Build human-readable reasoning
   */
  private static buildReasoning(
    factors: ComplexityAnalysis['factors'],
    score: number,
    level: string
  ): string {
    const reasons: string[] = [];

    if (factors.priority >= 3) {
      reasons.push('High priority task requiring quality assurance');
    }
    if (factors.taskType >= 3) {
      reasons.push('Strategic decision-making required');
    }
    if (factors.requiresDecision >= 3) {
      reasons.push('Approval or evaluation task');
    }
    if (factors.agentSeniority >= 2) {
      reasons.push('Senior agent handling complex responsibility');
    }
    if (factors.descriptionLength >= 2) {
      reasons.push('Complex requirements with detailed specifications');
    }

    if (reasons.length === 0) {
      reasons.push('Routine task suitable for efficient processing');
    }

    return `Complexity: ${level} (score: ${score}/10). ${reasons.join('. ')}.`;
  }

  /**
   * Quick check if task requires GPT-4o for quality
   */
  static requiresGPT4o(task: Task, agent?: AgentModel): boolean {
    const analysis = this.analyze(task, agent);
    return analysis.level === 'complex' || analysis.score >= 8;
  }

  /**
   * Quick check if task is safe for GPT-3.5
   * OPTIMIZED: Increased threshold from 3 to 4
   */
  static safeForGPT35(task: Task, agent?: AgentModel): boolean {
    const analysis = this.analyze(task, agent);
    return analysis.level === 'simple' && analysis.score <= 4; // Increased from 3 to 4
  }
}

