import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';
import { AutonomousTask, AutonomousTaskStatus } from '../models/AutonomousTask';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { competitorMonitoringService, CompetitorChange } from './CompetitorMonitoringService';
import { seoMonitoringService, SEOIssue } from './SEOMonitoringService';
import { deploymentService } from './DeploymentService';

/**
 * 🤖 AUTONOMOUS CARE SERVICE
 * 
 * The brain of the autonomous website management system.
 * Implements the CARE (Continuous Autonomous Response Engine) pattern:
 * 
 * 1. DETECT - Monitor competitors and SEO
 * 2. ANALYZE - Assess impact and urgency
 * 3. DECIDE - Auto-approve high-confidence tasks
 * 4. EXECUTE - Run tasks autonomously
 * 5. VERIFY - Check results and learn
 * 
 * Features:
 * - Confidence-based auto-execution
 * - Progressive autonomy (learns from outcomes)
 * - Safety thresholds to prevent runaway execution
 * - Human-in-the-loop for critical decisions
 */

export interface CAREConfig {
  // Confidence thresholds (0-100)
  autoApproveThreshold: number;      // Tasks above this execute automatically
  humanReviewThreshold: number;      // Tasks below this need human review
  
  // Rate limiting
  maxAutoTasksPerDay: number;        // Prevent runaway execution
  maxConcurrentTasks: number;        // Limit parallel execution
  
  // Safety controls
  requireHumanForCritical: boolean;  // Always ask human for critical changes
  enableABTesting: boolean;          // Enable A/B test variations
  
  // Learning
  learningEnabled: boolean;          // Adjust thresholds based on outcomes
}

export interface CAREDecision {
  taskId: string;
  action: 'auto_execute' | 'suggest' | 'skip' | 'ab_test';
  confidence: number;
  reasoning: string;
  estimatedImpact: 'low' | 'medium' | 'high' | 'critical';
}

export interface CARECycleResult {
  projectId: string;
  decisionsCount: number;
  autoExecuted: number;
  suggested: number;
  skipped: number;
  errors: string[];
  duration: number;
}

class AutonomousCAREService {
  private projectRepo = AppDataSource.getRepository(Project);
  private taskRepo = AppDataSource.getRepository(AutonomousTask);
  
  // Daily execution counter (reset at midnight)
  private dailyAutoExecutions = 0;
  private lastResetDate = new Date().toDateString();

  // Default configuration
  private config: CAREConfig = {
    autoApproveThreshold: 75,        // 75%+ confidence = auto execute
    humanReviewThreshold: 50,        // <50% confidence = skip or manual
    maxAutoTasksPerDay: 10,          // Max 10 auto tasks per day
    maxConcurrentTasks: 2,           // Max 2 concurrent
    requireHumanForCritical: true,   // Always ask for critical
    enableABTesting: false,          // Disabled by default
    learningEnabled: true,           // Learn from outcomes
  };

  /**
   * 🔄 Run full CARE cycle for a project
   */
  async runCARECycle(projectId: string): Promise<CARECycleResult> {
    const startTime = Date.now();
    const errors: string[] = [];
    let autoExecuted = 0;
    let suggested = 0;
    let skipped = 0;

    logger.info('🤖 [CARE] Starting autonomous cycle', { projectId });

    try {
      // Reset daily counter if new day
      this.checkDailyReset();

      // 1. DETECT - Run monitoring
      const [competitorReport, seoReport] = await Promise.all([
        competitorMonitoringService.monitorCompetitors(projectId).catch(e => {
          errors.push(`Competitor monitoring: ${e.message}`);
          return null;
        }),
        seoMonitoringService.analyzeProjectSEO(projectId).catch(e => {
          errors.push(`SEO monitoring: ${e.message}`);
          return null;
        }),
      ]);

      // 2. Get pending tasks (includes those created by monitoring)
      const pendingTasks = await this.taskRepo.find({
        where: { 
          projectId, 
          status: 'suggested' as AutonomousTaskStatus,
        },
        order: { priority: 'DESC' },
      });

      logger.info('🤖 [CARE] Found pending tasks', { 
        projectId, 
        taskCount: pendingTasks.length,
      });

      // 3. ANALYZE & DECIDE for each task
      for (const task of pendingTasks) {
        try {
          const decision = await this.analyzeAndDecide(task, {
            competitorChanges: competitorReport?.changes || [],
            seoIssues: seoReport?.issues || [],
          });

          // 4. EXECUTE based on decision
          switch (decision.action) {
            case 'auto_execute':
              if (this.canAutoExecute()) {
                await this.executeTask(task);
                autoExecuted++;
                this.dailyAutoExecutions++;
              } else {
                // Rate limited - suggest instead
                await this.suggestTask(task, decision);
                suggested++;
              }
              break;

            case 'suggest':
              await this.suggestTask(task, decision);
              suggested++;
              break;

            case 'ab_test':
              if (this.config.enableABTesting) {
                await this.createABTest(task);
                autoExecuted++;
              } else {
                await this.suggestTask(task, decision);
                suggested++;
              }
              break;

            case 'skip':
              await this.skipTask(task, decision);
              skipped++;
              break;
          }

        } catch (error: any) {
          errors.push(`Task ${task.id}: ${error.message}`);
          logger.error('CARE decision failed', { taskId: task.id, error: error.message });
        }
      }

      const duration = Date.now() - startTime;
      
      logger.info('✅ [CARE] Cycle complete', {
        projectId,
        autoExecuted,
        suggested,
        skipped,
        errors: errors.length,
        duration,
      });

      return {
        projectId,
        decisionsCount: pendingTasks.length,
        autoExecuted,
        suggested,
        skipped,
        errors,
        duration,
      };

    } catch (error: any) {
      logger.error('❌ [CARE] Cycle failed', { projectId, error: error.message });
      return {
        projectId,
        decisionsCount: 0,
        autoExecuted: 0,
        suggested: 0,
        skipped: 0,
        errors: [error.message],
        duration: Date.now() - startTime,
      };
    }
  }

  /**
   * 🧠 Analyze task and make execution decision
   */
  private async analyzeAndDecide(
    task: AutonomousTask,
    context: {
      competitorChanges: CompetitorChange[];
      seoIssues: SEOIssue[];
    }
  ): Promise<CAREDecision> {
    // Calculate confidence score
    const confidence = await this.calculateConfidence(task, context);
    
    // Determine estimated impact
    const impact = this.assessImpact(task);

    // Decision logic
    let action: CAREDecision['action'] = 'suggest';
    let reasoning = '';

    if (impact === 'critical' && this.config.requireHumanForCritical) {
      action = 'suggest';
      reasoning = 'Critical impact requires human review.';
    } else if (confidence >= this.config.autoApproveThreshold) {
      // Check if suitable for A/B testing
      if (this.config.enableABTesting && this.isABTestCandidate(task)) {
        action = 'ab_test';
        reasoning = `High confidence (${confidence}%), suitable for A/B testing.`;
      } else {
        action = 'auto_execute';
        reasoning = `High confidence (${confidence}%), auto-executing.`;
      }
    } else if (confidence >= this.config.humanReviewThreshold) {
      action = 'suggest';
      reasoning = `Medium confidence (${confidence}%), suggesting for human review.`;
    } else {
      action = 'skip';
      reasoning = `Low confidence (${confidence}%), skipping.`;
    }

    logger.info('🤖 [CARE] Decision made', {
      taskId: task.id,
      action,
      confidence,
      impact,
      reasoning,
    });

    return {
      taskId: task.id,
      action,
      confidence,
      reasoning,
      estimatedImpact: impact,
    };
  }

  /**
   * 📊 Calculate confidence score for a task
   */
  private async calculateConfidence(
    task: AutonomousTask,
    context: {
      competitorChanges: CompetitorChange[];
      seoIssues: SEOIssue[];
    }
  ): Promise<number> {
    let score = 50; // Base score

    // Boost for priority
    if (task.priority >= 80) score += 15;
    else if (task.priority >= 60) score += 10;

    // Boost for tool-specific tasks (more predictable outcomes)
    if (task.requiredTool) {
      score += 10;
      
      // Extra boost for safe tools
      const safeTools = ['update_website', 'create_landing_page', 'create_seo_content'];
      if (safeTools.includes(task.requiredTool)) {
        score += 10;
      }
    }

    // Boost if related to detected issues
    const metadata = task.executionMetadata as any;
    if (metadata?.source === 'competitor_monitoring') {
      const relatedChange = context.competitorChanges.find(
        c => c.competitorName === metadata?.competitorName
      );
      if (relatedChange?.significance === 'high' || relatedChange?.significance === 'critical') {
        score += 15;
      }
    }

    if (metadata?.source === 'seo_monitoring') {
      score += 10; // SEO improvements are generally safe
    }

    // Penalize for vague descriptions
    if (task.description.length < 50) score -= 10;

    // Cap at 0-100
    return Math.max(0, Math.min(100, score));
  }

  /**
   * 📈 Assess potential impact of a task
   */
  private assessImpact(task: AutonomousTask): 'low' | 'medium' | 'high' | 'critical' {
    // Check for critical keywords
    const criticalKeywords = ['delete', 'remove all', 'major redesign', 'rebrand'];
    const highKeywords = ['pricing', 'homepage', 'navigation', 'critical'];
    
    const titleLower = task.title.toLowerCase();
    const descLower = task.description.toLowerCase();

    for (const kw of criticalKeywords) {
      if (titleLower.includes(kw) || descLower.includes(kw)) {
        return 'critical';
      }
    }

    for (const kw of highKeywords) {
      if (titleLower.includes(kw) || descLower.includes(kw)) {
        return 'high';
      }
    }

    if (task.priority >= 80) return 'high';
    if (task.priority >= 50) return 'medium';
    return 'low';
  }

  /**
   * ✅ Check if A/B test candidate
   */
  private isABTestCandidate(task: AutonomousTask): boolean {
    // Only certain types of tasks are good for A/B testing
    const abTestableTools = ['update_website', 'create_landing_page'];
    const abTestableKeywords = ['headline', 'cta', 'color', 'button', 'hero'];

    if (task.requiredTool && abTestableTools.includes(task.requiredTool)) {
      const combined = `${task.title} ${task.description}`.toLowerCase();
      return abTestableKeywords.some(kw => combined.includes(kw));
    }

    return false;
  }

  /**
   * ⚡ Execute a task automatically
   */
  private async executeTask(task: AutonomousTask): Promise<void> {
    logger.info('⚡ [CARE] Auto-executing task', { taskId: task.id, title: task.title });

    task.status = 'approved';
    task.autoApproved = true;
    
    if (!task.executionMetadata) {
      task.executionMetadata = {};
    }
    task.executionMetadata.startedAt = new Date();

    await this.taskRepo.save(task);

    // Note: Actual execution is handled by the existing AutoPOAgent/AgentOrchestrator
    // This just marks the task as approved for auto-execution
    logger.info('✅ [CARE] Task approved for auto-execution', { taskId: task.id });
  }

  /**
   * 💡 Suggest task for human review
   */
  private async suggestTask(task: AutonomousTask, decision: CAREDecision): Promise<void> {
    // Task stays as 'suggested' but we add context
    if (!task.executionMetadata) {
      task.executionMetadata = {};
    }
    (task.executionMetadata as any).careConfidence = decision.confidence;
    (task.executionMetadata as any).careReasoning = decision.reasoning;

    await this.taskRepo.save(task);
  }

  /**
   * ⏭️ Skip task
   */
  private async skipTask(task: AutonomousTask, decision: CAREDecision): Promise<void> {
    task.status = 'rejected';
    task.autoRejectionReason = decision.reasoning;
    await this.taskRepo.save(task);
  }

  /**
   * 🔬 Create A/B test for a task
   */
  private async createABTest(task: AutonomousTask): Promise<void> {
    logger.info('🔬 [CARE] Creating A/B test', { taskId: task.id });

    // For now, just mark as approved with A/B flag
    task.status = 'approved';
    if (!task.executionMetadata) {
      task.executionMetadata = {};
    }
    (task.executionMetadata as any).isABTest = true;
    (task.executionMetadata as any).abTestCreatedAt = new Date().toISOString();

    await this.taskRepo.save(task);
  }

  /**
   * 🔒 Check if we can auto-execute more tasks today
   */
  private canAutoExecute(): boolean {
    return this.dailyAutoExecutions < this.config.maxAutoTasksPerDay;
  }

  /**
   * 📅 Check and reset daily counter
   */
  private checkDailyReset(): void {
    const today = new Date().toDateString();
    if (this.lastResetDate !== today) {
      this.dailyAutoExecutions = 0;
      this.lastResetDate = today;
      logger.info('🔄 [CARE] Daily execution counter reset');
    }
  }

  /**
   * ⚙️ Update CARE configuration
   */
  updateConfig(newConfig: Partial<CAREConfig>): void {
    this.config = { ...this.config, ...newConfig };
    logger.info('⚙️ [CARE] Configuration updated', { config: this.config });
  }

  /**
   * 📊 Get current CARE status
   */
  getStatus(): {
    config: CAREConfig;
    dailyAutoExecutions: number;
    canAutoExecute: boolean;
  } {
    return {
      config: this.config,
      dailyAutoExecutions: this.dailyAutoExecutions,
      canAutoExecute: this.canAutoExecute(),
    };
  }

  /**
   * 🔄 Run CARE cycle for all active projects
   */
  async runGlobalCARECycle(): Promise<{
    projectsProcessed: number;
    totalAutoExecuted: number;
    totalSuggested: number;
  }> {
    logger.info('🌍 [CARE] Starting global CARE cycle');

    const projects = await this.projectRepo.find({
      where: { status: 'active' },
      take: 20, // Limit to prevent overload
    });

    let totalAutoExecuted = 0;
    let totalSuggested = 0;

    for (const project of projects) {
      try {
        const result = await this.runCARECycle(project.id);
        totalAutoExecuted += result.autoExecuted;
        totalSuggested += result.suggested;

        // Rate limit between projects
        await new Promise(resolve => setTimeout(resolve, 2000));
      } catch (error) {
        logger.warn('CARE cycle failed for project', {
          projectId: project.id,
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    logger.info('✅ [CARE] Global cycle complete', {
      projectsProcessed: projects.length,
      totalAutoExecuted,
      totalSuggested,
    });

    return {
      projectsProcessed: projects.length,
      totalAutoExecuted,
      totalSuggested,
    };
  }
}

export const autonomousCAREService = new AutonomousCAREService();
