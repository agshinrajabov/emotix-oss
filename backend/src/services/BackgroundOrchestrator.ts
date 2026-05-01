import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { Workspace } from '../models/Workspace';
import { AutonomousTask } from '../models/AutonomousTask';
import { AutonomousCycle } from '../models/AutonomousCycle';
import { Task } from '../models/Task';
import { AutoPOAgent } from './AutoPOAgent';
import { agentOrchestrator } from './AgentOrchestrator';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { CostTrackingService } from './CostTrackingService';
import { getAIDirector } from './AIDirector';
import { AutonomousAuditService } from './AutonomousAuditService';
import { AutonomousRetryService } from './AutonomousRetryService';
import { QualityPredictorService } from './QualityPredictorService';
import { WorkflowTemplateGeneratorService } from './WorkflowTemplateGeneratorService';

/**
 * ✅ BACKGROUND ORCHESTRATOR
 * 24/7 Worker that runs autonomous cycles
 * - Checks workspaces with autonomous mode enabled
 * - Runs PO Agent cycles
 * - Executes approved tasks
 * - Reviews completed tasks
 */

export class BackgroundOrchestrator {
  private static instance: BackgroundOrchestrator;
  private intervalId: NodeJS.Timeout | null = null;
  private isRunning = false;
  private CHECK_INTERVAL = 60 * 1000; // Check every 1 minute

  private constructor() {}

  static getInstance(): BackgroundOrchestrator {
    if (!BackgroundOrchestrator.instance) {
      BackgroundOrchestrator.instance = new BackgroundOrchestrator();
    }
    return BackgroundOrchestrator.instance;
  }

  /**
   * Start the 24/7 background worker
   */
  start(): void {
    if (this.isRunning) {
      logger.warn('⚠️ BackgroundOrchestrator already running');
      return;
    }

    logger.info('🚀 Starting BackgroundOrchestrator (24/7 mode)');
    this.isRunning = true;

    // Run immediately
    this.tick();

    // Then run every minute
    this.intervalId = setInterval(() => {
      this.tick();
    }, this.CHECK_INTERVAL);
  }

  /**
   * Stop the background worker
   */
  stop(): void {
    if (!this.isRunning) {
      logger.warn('⚠️ BackgroundOrchestrator not running');
      return;
    }

    logger.info('🛑 Stopping BackgroundOrchestrator');
    this.isRunning = false;

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /**
   * Main tick function - runs every minute
   */
  private async tick(): Promise<void> {
    try {
      // 1. Run AI Director cycles for workspaces with new director mode
      await this.runAIDirectorCycles();

      // 2. Check for workspaces needing legacy autonomous cycles
      await this.checkAndRunCycles();

      // 3. Execute approved autonomous tasks
      await this.executeApprovedTasks();

      // 4. Check for tasks ready for retry (exponential backoff)
      await this.processRetryableTasks();

      // 5. Review completed tasks (with prediction feedback)
      await this.reviewCompletedTasks();

      // 6. 🔄 AUTO-IMPROVE REJECTED TASKS
      await this.improveRejectedTasks();

      // 7. Generate workflow templates from successful cycles
      await this.generateWorkflowTemplates();
    } catch (error) {
      logger.error('❌ BackgroundOrchestrator tick failed', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  /**
   * 🎯 Run AI Director cycles for enabled workspaces
   * 
   * Human-like behavior:
   * - Works 24/7 (not just 8 hours like humans)
   * - Has natural work rhythms with variable intervals
   * - More active during "peak hours", but always watching
   * - Takes "micro-breaks" between intensive work
   */
  private async runAIDirectorCycles(): Promise<void> {
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    // Find workspaces with autonomous mode enabled
    const workspaces = await workspaceRepo.find({
      where: { autonomousModeActive: true },
    });

    for (const workspace of workspaces) {
      try {
        // Check if it's time for a director cycle
        const config = workspace.autonomousConfig;
        if (!config) continue;

        const baseCycleInterval = config.cycleInterval || 2; // hours (default 2 hours for more human-like)
        const nextCycleAt = config.nextCycleAt ? new Date(config.nextCycleAt) : new Date(0);

        if (new Date() >= nextCycleAt) {
          // Run AI Director cycle
          const director = getAIDirector(workspace.id);
          await director.runCycle();

          // Calculate next cycle with human-like variance
          const nextInterval = this.calculateHumanLikeInterval(baseCycleInterval);
          
          // Update next cycle time
          if (workspace.autonomousConfig) {
            workspace.autonomousConfig.lastCycleAt = new Date();
            workspace.autonomousConfig.nextCycleAt = new Date(
              Date.now() + nextInterval
            );
            await workspaceRepo.save(workspace);

            const nextCycleTime = workspace.autonomousConfig.nextCycleAt;
            logger.info('🎯 AI Director cycle completed', {
              workspaceId: workspace.id,
              nextCycle: nextCycleTime,
              intervalMinutes: Math.round(nextInterval / 60000),
            });
          }
        }
      } catch (error) {
        logger.error('❌ AI Director cycle failed', {
          workspaceId: workspace.id,
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }
  }

  /**
   * 🕐 Calculate human-like interval between cycles
   * 
   * Humans don't work at exact intervals - they have natural rhythms:
   * - Sometimes work intensively for a while
   * - Sometimes take longer breaks
   * - More active during certain hours
   * 
   * This creates a more natural, less robotic feel.
   */
  private calculateHumanLikeInterval(baseHours: number): number {
    const now = new Date();
    const hour = now.getHours();
    
    // Base interval in milliseconds
    let intervalMs = baseHours * 60 * 60 * 1000;
    
    // Add randomness (±30% variance) - humans aren't exact
    const variance = 0.3;
    const randomFactor = 1 + (Math.random() * variance * 2 - variance);
    intervalMs *= randomFactor;
    
    // Adjust based on "time of day" patterns
    // More frequent checks during "peak hours" (9am-6pm), less frequent at night
    if (hour >= 9 && hour <= 18) {
      // Peak hours - 20% more active
      intervalMs *= 0.8;
    } else if (hour >= 0 && hour <= 6) {
      // Night hours - 30% less active (but still working!)
      intervalMs *= 1.3;
    }
    
    // Minimum 30 minutes, maximum 4 hours
    const minInterval = 30 * 60 * 1000;  // 30 minutes
    const maxInterval = 4 * 60 * 60 * 1000; // 4 hours
    
    return Math.max(minInterval, Math.min(maxInterval, intervalMs));
  }

  /**
   * Check workspaces and run cycles if needed
   */
  private async checkAndRunCycles(): Promise<void> {
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    // Find all workspaces with autonomous mode enabled
    // withDeleted: true skips TypeORM's soft-delete filter on the User relation,
    // preventing "column deleted_at does not exist" errors when the migration hasn't run
    const workspaces = await workspaceRepo.find({
      where: { autonomousModeActive: true },
      relations: ['owner'],
      withDeleted: true,
    });

    for (const workspace of workspaces) {
      try {
        if (!workspace.autonomousConfig) continue;

        const config = workspace.autonomousConfig;
        const cycleInterval = config.cycleInterval || 2; // hours (more human-like frequency)
        const nextCycleAt = config.nextCycleAt ? new Date(config.nextCycleAt) : new Date(0);

        // Check if it's time for next cycle
        if (new Date() >= nextCycleAt) {
          logger.info('⏰ Time for autonomous cycle', {
            workspaceId: workspace.id,
            workspaceName: workspace.name,
          });

          // Run cycle
          await this.runCycleForWorkspace(workspace);

          await AutonomousAuditService.log({
            workspaceId: workspace.id,
            event: 'workspace_check_completed',
            message: `Next cycle scheduled for ${workspace.autonomousConfig?.nextCycleAt?.toISOString() || 'unknown'}`
          });

          // Update next cycle time
          workspace.autonomousConfig.lastCycleAt = new Date();
          workspace.autonomousConfig.nextCycleAt = new Date(
            Date.now() + cycleInterval * 60 * 60 * 1000
          );
          await workspaceRepo.save(workspace);
        }
      } catch (error) {
        logger.error('❌ Failed to check/run cycle for workspace', {
          workspaceId: workspace.id,
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }
  }

  /**
   * 🧠 Run autonomous cycle for a workspace
   * ✅ PHASE-AWARE & AI SELF-MANAGEMENT
   * ✅ SUPPORTS BACKGROUND MODE (no visible agent)
   */
  private async runCycleForWorkspace(workspace: Workspace): Promise<void> {
    // ✅ CHECK: Is autonomous mode still active?
    if (!workspace.autonomousModeActive) {
      logger.info('⏸️ Autonomous mode disabled, skipping cycle', {
        workspaceId: workspace.id,
      });
      return;
    }

    if (!workspace.autonomousConfig) {
      logger.warn('⚠️ No autonomous config for workspace', {
        workspaceId: workspace.id,
      });
      return;
    }

    // ✅ Background mode: AI Director runs without visible PO Agent
    const isBackgroundMode = workspace.autonomousConfig.backgroundMode || !workspace.autonomousConfig.poAgentId;

    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const currentPhase = workspace.autonomousPhase || 'idle';

    logger.info(`🤖 Autonomous cycle - Phase: ${currentPhase}`, {
      workspaceId: workspace.id,
      phase: currentPhase,
      backgroundMode: isBackgroundMode,
    });

    // ✅ CHECK: Budget Limit
    const maxCostPerDay = workspace.autonomousConfig.safetyLimits?.maxCostPerDay || 10;
    const budgetCheck = await CostTrackingService.checkBudget(workspace.id, maxCostPerDay);

    if (!budgetCheck.withinBudget) {
      logger.warn('🚫 Budget limit reached - Pausing autonomous mode', {
        workspaceId: workspace.id,
        currentCost: budgetCheck.currentCost.toFixed(2),
        maxCost: maxCostPerDay,
      });

      workspace.autonomousModeActive = false;
      workspace.autonomousConfig.enabled = false;
      workspace.autonomousPhase = 'paused';
      await workspaceRepo.save(workspace);

      emitToWorkspace(workspace.id, 'autonomous_mode_budget_exceeded', {
        currentCost: budgetCheck.currentCost,
        maxCost: maxCostPerDay,
        message: 'Autonomous mode paused due to budget limit',
      });

      await AutonomousAuditService.error({
        workspaceId: workspace.id,
        event: 'budget_limit_hit',
        message: `Daily budget exceeded ($${budgetCheck.currentCost.toFixed(2)}/$${maxCostPerDay})`,
        data: { currentCost: budgetCheck.currentCost, limit: maxCostPerDay }
      });

      return;
    }

    // ✅ Create PO Agent instance (uses system agent ID for background mode)
    const poAgentId = workspace.autonomousConfig.poAgentId || 'system-background-agent';
    const poAgent = new AutoPOAgent(workspace.id, poAgentId);

    // 🔄 PHASE-BASED LOGIC
    switch (currentPhase) {
      case 'idle':
      case 'analyzing':
        await this.handleAnalysisPhase(workspace, poAgent, workspaceRepo);
        break;

      case 'active':
        await this.handleActivePhase(workspace, poAgent, workspaceRepo);
        break;

      case 'goal_reached':
      case 'paused':
        // Check if it's time for re-analysis
        const nextAnalysisAt = workspace.autonomousGoals?.nextAnalysisAt;
        if (nextAnalysisAt && new Date() >= new Date(nextAnalysisAt)) {
          logger.info('⏰ Time for re-analysis', { workspaceId: workspace.id });
          workspace.autonomousPhase = 'analyzing';
          await workspaceRepo.save(workspace);
          await this.handleAnalysisPhase(workspace, poAgent, workspaceRepo);
        } else {
          logger.info('😴 Still paused, waiting for re-analysis time', {
            workspaceId: workspace.id,
            nextAnalysisAt,
          });
        }
        break;

      default:
        logger.warn('⚠️ Unknown autonomous phase', {
          workspaceId: workspace.id,
          phase: currentPhase,
        });
    }
  }

  /**
   * 🧠 ANALYSIS PHASE
   * AI decides: Should we work? What are the goals?
   */
  private async handleAnalysisPhase(
    workspace: Workspace,
    poAgent: AutoPOAgent,
    workspaceRepo: any
  ): Promise<void> {
    logger.info('🧠 Starting deep analysis phase', { workspaceId: workspace.id });

    workspace.autonomousPhase = 'analyzing';
    await workspaceRepo.save(workspace);

    emitToWorkspace(workspace.id, 'autonomous_phase_changed', {
      phase: 'analyzing',
      message: 'AI is analyzing your project...',
    });

    try {
      const analysis = await poAgent.initialDeepAnalysis();

      if (!analysis.needsWork) {
        // 😴 AI decided: No work needed, pause for 7 days
        logger.info('✅ AI Decision: No work needed', {
          workspaceId: workspace.id,
          reasoning: analysis.reasoning,
        });

        workspace.autonomousPhase = 'paused';
        workspace.autonomousGoals = {
          targetQualityScore: 0,
          currentQualityScore: 0,
          identifiedGaps: [],
          targetGapsClosed: [],
          estimatedCycles: 0,
          cyclesCompleted: 0,
          minQualityReached: true,
          allGapsClosed: true,
          qualityPlateau: false,
          lastAnalysisAt: new Date(),
          nextAnalysisAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
        };
        await workspaceRepo.save(workspace);

        emitToWorkspace(workspace.id, 'autonomous_no_work_needed', {
          reasoning: analysis.reasoning,
          nextAnalysisAt: workspace.autonomousGoals.nextAnalysisAt,
        });
      } else {
        // ⚡ AI decided: Work needed! Set goals and activate
        logger.info('✅ AI Decision: Work needed', {
          workspaceId: workspace.id,
          targetQuality: analysis.goals?.targetQualityScore,
          estimatedCycles: analysis.goals?.estimatedCycles,
        });

        workspace.autonomousPhase = 'active';
        workspace.autonomousGoals = {
          targetQualityScore: analysis.goals?.targetQualityScore || 85,
          currentQualityScore: 0,
          identifiedGaps: analysis.goals?.identifiedGaps || [],
          targetGapsClosed: analysis.goals?.identifiedGaps || [],
          estimatedCycles: analysis.goals?.estimatedCycles || 5,
          cyclesCompleted: 0,
          minQualityReached: false,
          allGapsClosed: false,
          qualityPlateau: false,
          startedAt: new Date(),
          lastAnalysisAt: new Date(),
        };
        await workspaceRepo.save(workspace);

        emitToWorkspace(workspace.id, 'autonomous_goals_set', {
          goals: workspace.autonomousGoals,
          reasoning: analysis.reasoning,
        });

        // Start first work cycle
        await this.handleActivePhase(workspace, poAgent, workspaceRepo);
      }
    } catch (error) {
      logger.error('❌ Analysis phase failed', {
        workspaceId: workspace.id,
        error: error instanceof Error ? error.message : 'Unknown',
      });

      workspace.autonomousPhase = 'paused';
      await workspaceRepo.save(workspace);
    }
  }

  /**
   * ⚡ ACTIVE PHASE
   * Generate & execute tasks, check goal completion
   */
  private async handleActivePhase(
    workspace: Workspace,
    poAgent: AutoPOAgent,
    workspaceRepo: any
  ): Promise<void> {
    logger.info('⚡ Active work phase', { workspaceId: workspace.id });

    try {
      // 💰 Deduct autopilot cycle credits before running
      try {
        const { CreditService } = await import('./CreditService');
        const canRun = await CreditService.canAutopilotRun(workspace.ownerId);
        if (!canRun.canRun) {
          logger.warn('💰 Autopilot paused — insufficient credits', {
            workspaceId: workspace.id,
            reason: canRun.reason,
          });
          emitToWorkspace(workspace.id, 'autonomous_paused', {
            reason: 'insufficient_credits',
            message: canRun.reason,
          });
          return;
        }
        await CreditService.deductAutopilotCycle(workspace.ownerId);
      } catch (creditErr) {
        logger.warn('💰 Credit deduction failed for autopilot cycle', {
          workspaceId: workspace.id,
          error: creditErr instanceof Error ? creditErr.message : 'Unknown',
        });
      }

      // Run normal cycle (generate tasks, etc.)
      const cycle = await poAgent.runAutonomousCycle();

      // Update cycles completed
      if (workspace.autonomousGoals) {
        workspace.autonomousGoals.cyclesCompleted =
          (workspace.autonomousGoals.cyclesCompleted || 0) + 1;
        await workspaceRepo.save(workspace);
      }

      emitToWorkspace(workspace.id, 'autonomous_cycle_completed', {
        cycleId: cycle.id,
        cycleNumber: cycle.cycleNumber,
        tasksGenerated: cycle.tasksGenerated,
        tasksApproved: cycle.tasksAutoApproved,
        tasksRejected: cycle.tasksAutoRejected,
        healthScore: cycle.healthAnalysis.overallScore,
        cyclesCompleted: workspace.autonomousGoals?.cyclesCompleted,
        estimatedCycles: workspace.autonomousGoals?.estimatedCycles,
      });

      // ✅ CHECK: Are goals reached?
      if (workspace.autonomousGoals && workspace.autonomousGoals.cyclesCompleted >= 2) {
        logger.info('🎯 Checking goal completion', { workspaceId: workspace.id });

        const goalCheck = await poAgent.checkGoalCompletion(workspace.autonomousGoals);

        if (goalCheck.goalsReached) {
          // 🎉 SUCCESS! Pause for 7 days
          logger.info('🎉 Goals reached! Pausing autonomous mode', {
            workspaceId: workspace.id,
            reasoning: goalCheck.reasoning,
          });

          workspace.autonomousPhase = 'goal_reached';
          workspace.autonomousGoals.minQualityReached = true;
          workspace.autonomousGoals.completedAt = new Date();
          workspace.autonomousGoals.nextAnalysisAt = new Date(
            Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days
          );
          await workspaceRepo.save(workspace);

          emitToWorkspace(workspace.id, 'autonomous_goals_reached', {
            reasoning: goalCheck.reasoning,
            recommendations: goalCheck.recommendations,
            nextAnalysisAt: workspace.autonomousGoals.nextAnalysisAt,
          });
        }
      }

      logger.info('✅ Active cycle completed', {
        workspaceId: workspace.id,
        cycleNumber: cycle.cycleNumber,
      });
    } catch (error) {
      logger.error('❌ Active phase failed', {
        workspaceId: workspace.id,
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  /**
   * Execute approved autonomous tasks
   */
  private async executeApprovedTasks(): Promise<void> {
    const autonomousTaskRepo = AppDataSource.getRepository(AutonomousTask);
    const taskRepo = AppDataSource.getRepository(Task);

    // Find approved tasks not yet executed
    const approvedTasks = await autonomousTaskRepo.find({
      where: { status: 'approved' },
      relations: ['assignedTo', 'workspace'],
      take: 10, // Process max 10 at a time
    });

    for (const autonomousTask of approvedTasks) {
      try {
        // Check budget
        const workspace = autonomousTask.workspace;
        if (!workspace.autonomousConfig) continue;

        const todayCost = await this.getTodayCost(workspace.id);
        const maxCostPerDay = workspace.autonomousConfig.safetyLimits.maxCostPerDay || 10;

        if (todayCost >= maxCostPerDay) {
          logger.warn('⚠️ Daily budget exceeded, skipping task', {
            workspaceId: workspace.id,
            todayCost,
            maxCost: maxCostPerDay,
          });
          continue;
        }

        // Check concurrent task limit
        const runningCount = await taskRepo
          .createQueryBuilder('task')
          .innerJoin('task.project', 'project')
          .innerJoin('project.workspace', 'workspace')
          .where('workspace.id = :workspaceId', { workspaceId: workspace.id })
          .andWhere('task.status = :status', { status: 'in_progress' })
          .getCount();

        const maxConcurrent = workspace.autonomousConfig.safetyLimits.maxConcurrentTasks || 3;

        if (runningCount >= maxConcurrent) {
          logger.info('⏸️ Max concurrent tasks reached, waiting', {
            workspaceId: workspace.id,
            running: runningCount,
            max: maxConcurrent,
          });
          continue;
        }

        // Create and execute real task
        logger.info('🚀 Executing autonomous task', {
          autonomousTaskId: autonomousTask.id,
          title: autonomousTask.title,
        });

        // ✅ Get the correct project from autonomousTask
        const { Project } = require('../models/Project');
        const projectRepo = AppDataSource.getRepository(Project);
        
        let project = null;
        
        if (autonomousTask.projectId) {
          // Use the project specified in autonomousTask
          project = await projectRepo.findOne({
            where: { id: autonomousTask.projectId },
          });
          
          if (!project) {
            logger.warn('⚠️ Autonomous task projectId invalid, using fallback', {
              autonomousTaskId: autonomousTask.id,
              invalidProjectId: autonomousTask.projectId,
            });
          }
        }
        
        // Fallback: Get any project from workspace
        if (!project) {
          project = await projectRepo.findOne({
            where: { workspace: { id: workspace.id } },
            order: { createdAt: 'DESC' },
          });
        }

        if (!project) {
          // Create default project for autonomous tasks
          project = projectRepo.create({
            name: 'Autonomous Tasks',
            description: 'Auto-generated tasks by PO Agent',
            workspace,
          });
          await projectRepo.save(project);
        }

        const realTask = taskRepo.create({
          title: autonomousTask.title,
          description: autonomousTask.description,
          project,
          assignedTo: autonomousTask.assignedTo!,
          status: 'pending',
          priority: autonomousTask.priority > 70 ? 'high' : 'medium',
          requiredTool: autonomousTask.requiredTool || null, // ✅ Transfer required tool to enforce deliverable creation
        });

        await taskRepo.save(realTask);

        // ✅ Reload task with all necessary relations for AgentOrchestrator
        const reloadedTask = await taskRepo.findOne({
          where: { id: realTask.id },
          relations: [
            'project',
            'project.workspace',
            'project.workspace.owner',
            'assignedTo',
            'assignedTo.workspace',
          ],
        });

        if (!reloadedTask) {
          throw new Error(`Failed to reload task ${realTask.id}`);
        }

        // Link autonomous task to real task
        autonomousTask.executedTaskId = realTask.id;
        autonomousTask.status = 'running';
        autonomousTask.executionMetadata = {
          startedAt: new Date(),
        };
        await autonomousTaskRepo.save(autonomousTask);

        // Execute task via AgentOrchestrator
        // ✅ FIX: Pass Task OBJECT (not string ID) to use correct overload signature
        // runTask(agentId, taskObject, continuationContext?)
        agentOrchestrator.runTask(autonomousTask.assignedToId!, reloadedTask);

        logger.info('✅ Autonomous task execution started', {
          autonomousTaskId: autonomousTask.id,
          realTaskId: realTask.id,
        });

        await AutonomousAuditService.success({
          workspaceId: workspace.id,
          event: 'task_execution_started',
          message: `Executing task: ${autonomousTask.title}`,
          data: { taskId: realTask.id, autonomousTaskId: autonomousTask.id }
        });
      } catch (error) {
        logger.error('❌ Failed to execute autonomous task', {
          autonomousTaskId: autonomousTask.id,
          error: error instanceof Error ? error.message : 'Unknown',
        });

        autonomousTask.status = 'failed';
        autonomousTask.executionMetadata = {
          ...autonomousTask.executionMetadata,
          errorMessage: error instanceof Error ? error.message : 'Unknown error',
        };
        await autonomousTaskRepo.save(autonomousTask);
      }
    }
  }

  /**
   * Review completed autonomous tasks
   * ✅ ENHANCED: Now includes prediction feedback loop
   */
  private async reviewCompletedTasks(): Promise<void> {
    const autonomousTaskRepo = AppDataSource.getRepository(AutonomousTask);
    const taskRepo = AppDataSource.getRepository(Task);

    // Find running autonomous tasks where real task is completed
    const runningTasks = await autonomousTaskRepo.find({
      where: { status: 'running' },
      relations: ['executedTask', 'workspace', 'assignedTo'],
    });

    for (const autonomousTask of runningTasks) {
      if (!autonomousTask.executedTask) continue;

      const realTask = await taskRepo.findOne({
        where: { id: autonomousTask.executedTaskId! },
      });

      if (!realTask) continue;

      if (realTask.status === 'completed') {
        // Task completed - update autonomous task
        autonomousTask.status = 'completed';

        // Safely calculate duration
        const completedDate = realTask.completedAt ? new Date(realTask.completedAt) : new Date();
        const startedDate = autonomousTask.executionMetadata?.startedAt
          ? new Date(autonomousTask.executionMetadata.startedAt)
          : new Date();
        const durationMs = completedDate.getTime() - startedDate.getTime();

        autonomousTask.executionMetadata = {
          ...autonomousTask.executionMetadata,
          completedAt: completedDate,
          duration: Math.max(0, Math.floor(durationMs / 1000)), // Ensure non-negative
        };

        await autonomousTaskRepo.save(autonomousTask);

        // 📊 PREDICTION FEEDBACK LOOP
        // Record actual results to improve future predictions
        const predictedQuality = autonomousTask.predictedQuality?.score || 70;
        const actualQuality = autonomousTask.actualQuality?.score || 70;
        const cost = autonomousTask.executionMetadata?.actualCost || 0;

        await QualityPredictorService.recordPredictionFeedback({
          workspaceId: autonomousTask.workspaceId,
          taskType: autonomousTask.type,
          toolName: autonomousTask.requiredTool || undefined,
          agentId: autonomousTask.assignedToId || 'unknown',
          agentName: autonomousTask.assignedTo?.name || 'Unknown Agent',
          predictedQuality,
          actualQuality,
          wasSuccessful: true,
          executionTimeMs: durationMs,
          cost,
          retryCount: autonomousTask.executionMetadata?.retryCount || 0,
        });

        logger.info('✅ Autonomous task completed', {
          autonomousTaskId: autonomousTask.id,
          realTaskId: realTask.id,
          predictedQuality,
          actualQuality,
        });

        // Quality will be reviewed automatically by existing QualityReviewerAgent
      } else if (realTask.status === 'blocked' || realTask.status === 'cancelled') {
        const errorMessage = `Task ${realTask.status}`;

        // 🔄 RETRY LOGIC: Schedule retry if eligible
        const retryResult = await AutonomousRetryService.scheduleRetry(
          autonomousTask,
          'task_status_failure',
          errorMessage
        );

        if (!retryResult.scheduled) {
          // Permanently failed - record prediction feedback
          autonomousTask.status = 'failed';
          autonomousTask.executionMetadata = {
            ...autonomousTask.executionMetadata,
            completedAt: new Date(),
            errorMessage,
          };

          await autonomousTaskRepo.save(autonomousTask);

          // Record failed prediction feedback
          const predictedQuality = autonomousTask.predictedQuality?.score || 70;
          await QualityPredictorService.recordPredictionFeedback({
            workspaceId: autonomousTask.workspaceId,
            taskType: autonomousTask.type,
            toolName: autonomousTask.requiredTool || undefined,
            agentId: autonomousTask.assignedToId || 'unknown',
            agentName: autonomousTask.assignedTo?.name || 'Unknown Agent',
            predictedQuality,
            actualQuality: 0,
            wasSuccessful: false,
            executionTimeMs: 0,
            cost: autonomousTask.executionMetadata?.actualCost || 0,
            retryCount: autonomousTask.executionMetadata?.retryCount || 0,
          });

          logger.warn('⚠️ Autonomous task permanently failed', {
            autonomousTaskId: autonomousTask.id,
            realTaskStatus: realTask.status,
            reason: retryResult.reason,
          });
        } else {
          logger.info('🔄 Autonomous task scheduled for retry', {
            autonomousTaskId: autonomousTask.id,
            nextRetryAt: retryResult.nextRetryAt,
          });
        }
      }
    }
  }

  /**
   * 🔄 AUTO-IMPROVE REJECTED TASKS
   * Automatically tries to improve rejected tasks
   */
  private async improveRejectedTasks(): Promise<void> {
    const autonomousTaskRepo = AppDataSource.getRepository(AutonomousTask);

    // Find rejected tasks that haven't been improved yet or can be improved again
    const rejectedTasks = await autonomousTaskRepo
      .createQueryBuilder('task')
      .innerJoinAndSelect('task.workspace', 'workspace')
      .innerJoinAndSelect('task.assignedTo', 'agent')
      .where('task.status = :status', { status: 'rejected' })
      .andWhere('task.improvementAttempts < :maxAttempts', { maxAttempts: 2 })
      .orderBy('task.createdAt', 'ASC')
      .take(5) // Process max 5 rejected tasks per tick
      .getMany();

    if (rejectedTasks.length === 0) {
      return;
    }

    logger.info('🔄 Starting auto-improvement for rejected tasks', {
      count: rejectedTasks.length,
    });

    for (const task of rejectedTasks) {
      try {
        // Get workspace config
        const workspace = task.workspace;
        if (!workspace.autonomousConfig) {
          logger.warn('⚠️ No autonomous config for workspace', {
            workspaceId: workspace.id,
          });
          continue;
        }

        // Initialize PO Agent for this workspace (supports background mode)
        const poAgentId = workspace.autonomousConfig.poAgentId || 'system-background-agent';
        const poAgent = new AutoPOAgent(workspace.id, poAgentId);

        // Attempt improvement
        const result = await poAgent.improveRejectedTask(task.id);

        // Emit WebSocket event for frontend
        if (result.improved) {
          emitToWorkspace(workspace.id, 'task_auto_improved', {
            taskId: task.id,
            title: task.title,
            previousQuality: task.originalVersion?.predictedQuality || 0,
            newQuality: result.newQuality,
            improvementAttempt: task.improvementAttempts,
            changesApplied: result.changesApplied,
            nowApproved: true,
          });

          logger.info('✅ Task auto-improved and approved', {
            taskId: task.id,
            title: task.title,
            newQuality: result.newQuality,
          });
        } else if (result.newQuality) {
          // Improvement attempted but still not good enough
          emitToWorkspace(workspace.id, 'task_improvement_attempted', {
            taskId: task.id,
            title: task.title,
            previousQuality: task.originalVersion?.predictedQuality || 0,
            newQuality: result.newQuality,
            improvementAttempt: task.improvementAttempts,
            stillRejected: true,
          });

          logger.warn('⚠️ Task improved but still rejected', {
            taskId: task.id,
            title: task.title,
            newQuality: result.newQuality,
          });
        }
      } catch (error) {
        logger.error('❌ Failed to improve rejected task', {
          taskId: task.id,
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }
  }

  /**
   * 🔄 Process tasks that are ready for retry
   * Tasks scheduled with exponential backoff that have passed their retry time
   */
  private async processRetryableTasks(): Promise<void> {
    const workspaceRepo = AppDataSource.getRepository(Workspace);

    // Find all workspaces with autonomous mode enabled
    const workspaces = await workspaceRepo.find({
      where: { autonomousModeActive: true },
    });

    for (const workspace of workspaces) {
      try {
        // Get tasks ready for retry in this workspace
        const tasksReadyForRetry = await AutonomousRetryService.getTasksReadyForRetry(workspace.id);

        if (tasksReadyForRetry.length === 0) continue;

        logger.info('🔄 Found tasks ready for retry', {
          workspaceId: workspace.id,
          count: tasksReadyForRetry.length,
        });

        // These tasks have status 'approved' and nextRetryAt in the past
        // They will be picked up by executeApprovedTasks in the next iteration
        // Just log them for visibility
        for (const task of tasksReadyForRetry) {
          await AutonomousAuditService.log({
            workspaceId: workspace.id,
            event: 'task_retry_ready',
            level: 'info',
            message: `Task "${task.title}" is ready for retry attempt #${(task.executionMetadata?.retryCount || 0) + 1}`,
            data: {
              taskId: task.id,
              retryCount: task.executionMetadata?.retryCount || 0,
              originalError: task.executionMetadata?.errorMessage,
            },
          });
        }
      } catch (error) {
        logger.error('❌ Failed to process retryable tasks', {
          workspaceId: workspace.id,
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }
  }

  /**
   * 📋 Generate workflow templates from successful cycles
   * Auto-creates reusable templates when cycles complete with high success rate
   */
  private async generateWorkflowTemplates(): Promise<void> {
    const cycleRepo = AppDataSource.getRepository(AutonomousCycle);

    // Find recently completed cycles that haven't been processed for templates
    // Look for cycles completed in the last hour with high success rate
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

    const completedCycles = await cycleRepo
      .createQueryBuilder('cycle')
      .where('cycle.status = :status', { status: 'completed' })
      .andWhere('cycle."completedAt" >= :oneHourAgo', { oneHourAgo })
      .andWhere('cycle."tasksCompleted" >= :minTasks', { minTasks: 2 })
      .andWhere('(cycle."tasksCompleted"::float / NULLIF(cycle."tasksExecuted", 0)) >= :minSuccessRate', { minSuccessRate: 0.8 })
      .andWhere('cycle."templateGenerated" IS NOT TRUE')
      .take(5)
      .getMany();

    for (const cycle of completedCycles) {
      try {
        logger.info('📋 Attempting to generate workflow template from cycle', {
          cycleId: cycle.id,
          workspaceId: cycle.workspaceId,
          tasksCompleted: cycle.tasksCompleted,
          tasksExecuted: cycle.tasksExecuted,
        });

        const template = await WorkflowTemplateGeneratorService.analyzeAndGenerateTemplate(cycle);

        // Mark cycle as processed for template generation
        cycle.templateGenerated = true;
        if (template) {
          cycle.generatedTemplateId = template.id;
        }
        await cycleRepo.save(cycle);

        if (template) {
          logger.info('✅ Workflow template generated', {
            cycleId: cycle.id,
            templateId: template.id,
            templateName: template.name,
          });

          await AutonomousAuditService.success({
            workspaceId: cycle.workspaceId,
            cycleId: cycle.id,
            event: 'workflow_template_generated',
            message: `Auto-generated template: ${template.name}`,
            data: {
              templateId: template.id,
              category: template.category,
              nodeCount: template.nodes.length,
            },
          });

          // Emit WebSocket event
          emitToWorkspace(cycle.workspaceId, 'workflow_template_generated', {
            templateId: template.id,
            templateName: template.name,
            category: template.category,
            cycleId: cycle.id,
          });
        }
      } catch (error) {
        logger.error('❌ Failed to generate workflow template', {
          cycleId: cycle.id,
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }
  }

  /**
   * Get total cost for today
   */
  private async getTodayCost(workspaceId: string): Promise<number> {
    const summary = await CostTrackingService.getDailyCost(workspaceId);
    return summary?.totalCost || 0;
  }
}

