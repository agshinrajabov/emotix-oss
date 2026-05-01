import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { Workspace } from '../models/Workspace';
import { Agent, PersonalityTraits } from '../models/Agent';
import { Task } from '../models/Task';
import { Project } from '../models/Project';
import { Deliverable } from '../models/Deliverable';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { CostTrackingService } from './CostTrackingService';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { agentOrchestrator } from './AgentOrchestrator';
import { AutonomousAuditService } from './AutonomousAuditService';

/**
 * 🎯 AI DIRECTOR - Human-Like Project Manager
 * 
 * A sophisticated AI that manages UX projects like a real human PM:
 * 
 * 🧠 MEMORY: Remembers context from previous cycles
 * 🎭 PERSONALITY: Unique communication style and preferences
 * 📊 LEARNING: Tracks outcomes and improves decisions
 * 💬 COMMUNICATION: Natural, professional language
 * 🔄 FOLLOW-UP: Checks on previous decisions proactively
 * 🎯 PRIORITIZATION: Strategic, not just reactive
 */

// ============================================================================
// MEMORY & PERSONALITY TYPES
// ============================================================================

/** Director's persistent memory between cycles */
export interface DirectorMemory {
  // Recent decisions and their outcomes
  recentDecisions: {
    id: string;
    type: string;
    timestamp: Date;
    summary: string;
    outcome?: 'success' | 'partial' | 'failed' | 'pending';
    followUpNeeded?: boolean;
  }[];
  
  // Agent performance observations
  agentInsights: {
    agentId: string;
    agentName: string;
    strengths: string[];
    notes: string[];
    preferredTaskTypes: string[];
    avgQuality: number;
    lastUpdated: Date;
  }[];
  
  // Project priorities and context
  projectContext: {
    projectId: string;
    projectName: string;
    currentFocus: string;
    blockers: string[];
    recentProgress: string;
    lastUpdated: Date;
  }[];
  
  // Director's current mood/approach
  currentApproach: 'thorough' | 'efficient' | 'supportive' | 'quality-focused';
  
  // Last cycle summary
  lastCycleSummary?: string;
  lastCycleAt?: Date;
  cycleCount: number;
}

/** Director's communication personality */
interface DirectorPersonality {
  name: string;
  style: 'professional' | 'friendly' | 'mentoring' | 'analytical';
  traits: string[];
  greetings: string[];
  encouragements: string[];
  concerns: string[];
}

// ============================================================================
// ACTIVITY TYPES
// ============================================================================

export type DirectorActivityType = 
  | 'thinking'      // Director is analyzing
  | 'decision'      // Director made a decision
  | 'action'        // Director took an action
  | 'result'        // Action completed
  | 'question'      // Director needs approval
  | 'insight'       // Director discovered something
  | 'followup'      // Director checking on previous work
  | 'greeting'      // Director starting interaction
  | 'concern'       // Director noticed an issue
  | 'celebration'   // Director celebrating success
  | 'error';        // Something went wrong

export interface DirectorActivity {
  id: string;
  timestamp: Date;
  type: DirectorActivityType;
  content: string;
  details?: Record<string, unknown>;
  relatedEntities?: {
    agents?: string[];
    tasks?: string[];
    projects?: string[];
    deliverables?: string[];
  };
}

export interface DirectorDecision {
  id: string;
  type: 'create_agent' | 'remove_agent' | 'edit_agent' | 'create_task' | 'edit_task' | 
        'cancel_task' | 'reassign_task' | 'prioritize' | 'request_revision' | 'approve_deliverable';
  reasoning: string;
  requiresApproval: boolean;
  estimatedCost?: number;
  payload: Record<string, unknown>;
}

export interface WorkspaceState {
  workspace: Workspace;
  projects: ProjectState[];
  agents: AgentState[];
  pendingTasks: Task[];
  runningTasks: Task[];
  completedTasks: Task[];
  recentDeliverables: Deliverable[];
  budgetUsed: number;
  budgetLimit: number;
}

interface ProjectState {
  project: Project;
  taskCount: number;
  completedCount: number;
  avgQuality: number;
  gaps: string[];
  lastActivity?: Date;
}

interface AgentState {
  agent: Agent;
  currentTask?: Task;
  completedToday: number;
  avgQuality: number;
  status: 'idle' | 'working' | 'blocked';
  idleTime?: number; // minutes
}

// Authority levels for different actions - reserved for future use
// const AUTHORITY_CONFIG = {
//   create_task: { requiresApproval: false, maxCostPerAction: 0 },
//   edit_task: { requiresApproval: false, maxCostPerAction: 0 },
//   assign_task: { requiresApproval: false, maxCostPerAction: 0 },
//   cancel_task: { requiresApproval: false, maxCostPerAction: 0 },
//   prioritize: { requiresApproval: false, maxCostPerAction: 0 },
//   create_agent: { requiresApproval: false, maxCostPerAction: 5 },
//   create_agent_senior: { requiresApproval: true, maxCostPerAction: 10 },
//   remove_agent: { requiresApproval: true, maxCostPerAction: 0 },
//   edit_agent: { requiresApproval: false, maxCostPerAction: 0 },
//   request_revision: { requiresApproval: false, maxCostPerAction: 0 },
//   approve_deliverable: { requiresApproval: false, maxCostPerAction: 0 },
// };

// ============================================================================
// AI DIRECTOR CLASS
// ============================================================================

export class AIDirector {
  private workspaceId: string;
  private activityLog: DirectorActivity[] = [];
  private pendingApprovals: Map<string, DirectorDecision> = new Map();
  
  // 🧠 MEMORY SYSTEM - Persists between cycles
  private memory: DirectorMemory;
  
  // 🎭 PERSONALITY - Makes communication more human
  private personality: DirectorPersonality;
  
  // Memory storage (in-memory cache, could be Redis/DB for persistence)
  private static memoryCache: Map<string, DirectorMemory> = new Map();

  constructor(workspaceId: string) {
    this.workspaceId = workspaceId;
    
    // Load or initialize memory
    this.memory = AIDirector.memoryCache.get(workspaceId) || this.initializeMemory();
    
    // Set personality based on workspace or randomize
    this.personality = this.initializePersonality();
  }
  
  // ==========================================================================
  // MEMORY INITIALIZATION
  // ==========================================================================
  
  private initializeMemory(): DirectorMemory {
    return {
      recentDecisions: [],
      agentInsights: [],
      projectContext: [],
      currentApproach: this.selectApproach(),
      cycleCount: 0,
    };
  }
  
  private selectApproach(): DirectorMemory['currentApproach'] {
    const approaches: DirectorMemory['currentApproach'][] = [
      'thorough', 'efficient', 'supportive', 'quality-focused'
    ];
    return approaches[Math.floor(Math.random() * approaches.length)];
  }
  
  private initializePersonality(): DirectorPersonality {
    // Different personality types for variety
    const personalities: DirectorPersonality[] = [
      {
        name: 'Alex',
        style: 'professional',
        traits: ['detail-oriented', 'structured', 'reliable'],
        greetings: [
          "Good to check in with the team.",
          "Let's see how things are progressing.",
          "Time for our regular review.",
        ],
        encouragements: [
          "Excellent progress on this!",
          "The team is doing great work.",
          "Quality is looking solid.",
        ],
        concerns: [
          "I've noticed something that needs attention.",
          "We should address this before it becomes a blocker.",
          "This could use some improvement.",
        ],
      },
      {
        name: 'Jordan',
        style: 'friendly',
        traits: ['supportive', 'enthusiastic', 'collaborative'],
        greetings: [
          "Hey team! Let's see what's happening.",
          "Checking in on everyone's progress!",
          "Alright, let's catch up on the projects.",
        ],
        encouragements: [
          "Love the work being done here!",
          "This is exactly what we needed!",
          "Fantastic job, team!",
        ],
        concerns: [
          "Hmm, this might need some extra attention.",
          "Let's figure out how to help with this.",
          "I think we can do better here.",
        ],
      },
      {
        name: 'Morgan',
        style: 'analytical',
        traits: ['data-driven', 'strategic', 'methodical'],
        greetings: [
          "Initiating workspace analysis.",
          "Running quality and progress assessment.",
          "Beginning systematic review cycle.",
        ],
        encouragements: [
          "Metrics indicate strong performance.",
          "Quality scores are trending positively.",
          "Efficiency metrics look good.",
        ],
        concerns: [
          "Data suggests an area requiring optimization.",
          "Analysis indicates a potential issue.",
          "Performance metrics suggest attention needed.",
        ],
      },
    ];
    
    // Select random personality for this workspace
    return personalities[Math.floor(Math.random() * personalities.length)];
  }
  
  // ==========================================================================
  // MEMORY PERSISTENCE
  // ==========================================================================
  
  private saveMemory(): void {
    AIDirector.memoryCache.set(this.workspaceId, this.memory);
  }
  
  private recordDecision(decision: DirectorDecision, summary: string): void {
    this.memory.recentDecisions.unshift({
      id: decision.id,
      type: decision.type,
      timestamp: new Date(),
      summary,
      outcome: 'pending',
      followUpNeeded: decision.type === 'create_task' || decision.type === 'request_revision',
    });
    
    // Keep only last 20 decisions
    if (this.memory.recentDecisions.length > 20) {
      this.memory.recentDecisions = this.memory.recentDecisions.slice(0, 20);
    }
    
    this.saveMemory();
  }
  
  public updateAgentInsight(agentId: string, agentName: string, observation: string, quality?: number): void {
    let insight = this.memory.agentInsights.find(a => a.agentId === agentId);
    
    if (!insight) {
      insight = {
        agentId,
        agentName,
        strengths: [],
        notes: [],
        preferredTaskTypes: [],
        avgQuality: quality || 70,
        lastUpdated: new Date(),
      };
      this.memory.agentInsights.push(insight);
    }
    
    insight.notes.unshift(observation);
    if (insight.notes.length > 5) insight.notes = insight.notes.slice(0, 5);
    if (quality) insight.avgQuality = (insight.avgQuality + quality) / 2;
    insight.lastUpdated = new Date();
    
    this.saveMemory();
  }
  
  // ==========================================================================
  // HUMAN-LIKE COMMUNICATION
  // ==========================================================================
  
  private getRandomGreeting(): string {
    return this.personality.greetings[Math.floor(Math.random() * this.personality.greetings.length)];
  }
  
  private getEncouragement(): string {
    return this.personality.encouragements[Math.floor(Math.random() * this.personality.encouragements.length)];
  }
  
  private getConcern(): string {
    return this.personality.concerns[Math.floor(Math.random() * this.personality.concerns.length)];
  }
  
  public formatHumanMessage(type: 'success' | 'concern' | 'neutral', details: string): string {
    const prefixes = {
      success: this.getEncouragement(),
      concern: this.getConcern(),
      neutral: '',
    };
    return `${prefixes[type]} ${details}`.trim();
  }

  // ==========================================================================
  // MAIN CYCLE - Human-Like Behavior
  // ==========================================================================

  /**
   * Run a complete director cycle with human-like behavior
   * - Greets the team naturally
   * - Follows up on previous decisions
   * - Provides context-aware analysis
   * - Celebrates successes, addresses concerns thoughtfully
   */
  async runCycle(): Promise<void> {
    try {
      // Increment cycle count
      this.memory.cycleCount++;
      
      // 🎭 STEP 1: GREETING - Start with a natural introduction
      const greeting = this.getRandomGreeting();
      this.emitActivity('greeting', `${greeting} [${this.personality.name} - Cycle #${this.memory.cycleCount}]`);
      
      await AutonomousAuditService.log({
        workspaceId: this.workspaceId,
        event: 'director_cycle_started',
        message: `AI Director ${this.personality.name} started cycle #${this.memory.cycleCount}`,
        data: { personality: this.personality.name, cycle: this.memory.cycleCount }
      });

      // Small delay for natural feel
      await this.humanDelay(500, 1000);

      // 🔄 STEP 2: FOLLOW-UP - Check on previous decisions first
      await this.followUpOnPreviousDecisions();
      
      // 🔍 STEP 3: PERCEIVE - Understand current state
      const state = await this.perceive();
      
      // Provide contextual analysis message
      const analysisMessage = this.generateAnalysisMessage(state);
      this.emitActivity('thinking', analysisMessage);
      
      await this.humanDelay(300, 600);

      // 🎉 STEP 4: CELEBRATE - Acknowledge recent successes
      await this.celebrateSuccesses(state);

      // 🧠 STEP 5: REASON - Analyze with memory context
      const decisions = await this.reasonWithMemory(state);
      
      if (decisions.length === 0) {
        const idleMessages = [
          "Everything is running smoothly right now. The team is doing great work!",
          "No immediate actions needed. I'll keep monitoring progress.",
          "Looking good! I'll check back in a bit to see how things develop.",
          `Quality is ${state.recentDeliverables.length > 0 ? 'improving' : 'on track'}. Nice work, team!`,
        ];
        this.emitActivity('insight', idleMessages[Math.floor(Math.random() * idleMessages.length)]);
        this.memory.lastCycleSummary = 'No actions needed - everything on track';
        this.memory.lastCycleAt = new Date();
        this.saveMemory();
        return;
      }

      // 📊 STEP 6: ANNOUNCE DECISIONS - Natural language, not robotic
      const decisionSummary = this.summarizeDecisions(decisions);
      this.emitActivity('decision', decisionSummary);

      // ⚡ STEP 7: EXECUTE - Take actions with feedback
      let executedCount = 0;
      for (const decision of decisions) {
        if (decision.requiresApproval) {
          this.pendingApprovals.set(decision.id, decision);
          this.emitActivity('question', `I'd like your input on this: ${decision.reasoning}`, {
            decisionId: decision.id,
            type: decision.type,
            payload: decision.payload,
          });
        } else {
          await this.executeDecision(decision);
          this.recordDecision(decision, decision.reasoning);
          executedCount++;
          
          await AutonomousAuditService.success({
            workspaceId: this.workspaceId,
            event: 'director_decision_executed',
            message: `Executed: ${decision.type}`,
            data: { decisionType: decision.type, reasoning: decision.reasoning }
          });

          // Small delay between actions for readability
          if (executedCount < decisions.length) {
            await this.humanDelay(200, 400);
          }
        }
      }

      // 📝 STEP 8: WRAP UP - Provide cycle summary
      const wrapUpMessage = this.generateWrapUpMessage(executedCount, decisions.length);
      this.emitActivity('result', wrapUpMessage);
      
      // Update memory
      this.memory.lastCycleSummary = `Executed ${executedCount} actions. ${decisions.filter(d => d.requiresApproval).length} pending approval.`;
      this.memory.lastCycleAt = new Date();
      
      // Occasionally change approach for variety
      if (this.memory.cycleCount % 5 === 0) {
        this.memory.currentApproach = this.selectApproach();
      }
      
      this.saveMemory();

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.emitActivity('error', `I ran into an issue: ${errorMessage}. I'll try again next cycle.`);
      logger.error('❌ AI Director cycle failed', { 
        workspaceId: this.workspaceId, 
        error: errorMessage 
      });
    }
  }
  
  // ==========================================================================
  // HUMAN-LIKE HELPER METHODS
  // ==========================================================================
  
  private async humanDelay(minMs: number, maxMs: number): Promise<void> {
    const delay = minMs + Math.random() * (maxMs - minMs);
    await new Promise(resolve => setTimeout(resolve, delay));
  }
  
  private async followUpOnPreviousDecisions(): Promise<void> {
    const pendingFollowUps = this.memory.recentDecisions.filter(
      d => d.followUpNeeded && d.outcome === 'pending'
    ).slice(0, 3); // Only check top 3
    
    if (pendingFollowUps.length === 0) return;
    
    const taskRepo = AppDataSource.getRepository(Task);
    
    for (const decision of pendingFollowUps) {
      // Check if task was created and completed
      if (decision.type === 'create_task') {
        const taskId = decision.id; // We stored task ID in decision
        try {
          const task = await taskRepo.findOne({ where: { id: taskId } });
          
          if (task?.status === 'completed') {
            decision.outcome = 'success';
            decision.followUpNeeded = false;
            this.emitActivity('followup', `Great news! "${decision.summary.substring(0, 50)}..." has been completed.`);
          } else if (task?.status === 'blocked') {
            decision.outcome = 'partial';
            this.emitActivity('concern', `I noticed "${decision.summary.substring(0, 50)}..." is blocked. Let me see how I can help.`);
          }
        } catch {
          // Task might not exist yet, skip
        }
      }
    }
    
    this.saveMemory();
  }
  
  private async celebrateSuccesses(state: WorkspaceState): Promise<void> {
    // Find recent high-quality deliverables
    const recentHighQuality = state.recentDeliverables.filter(
      d => d.qualityScore && d.qualityScore >= 80
    );
    
    if (recentHighQuality.length > 0) {
      const d = recentHighQuality[0];
      const celebrationMessages = [
        `${this.getEncouragement()} The recent ${d.type.replace('_', ' ')} looks excellent!`,
        `I see some great quality work coming in. Keep it up!`,
        `Quality scores are looking strong on recent deliverables.`,
      ];
      this.emitActivity('celebration', celebrationMessages[Math.floor(Math.random() * celebrationMessages.length)]);
    }
    
    // Check for completed tasks
    const completedToday = state.completedTasks.filter(t => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return new Date(t.completedAt || t.updatedAt) >= today;
    });
    
    if (completedToday.length >= 3) {
      this.emitActivity('celebration', `Impressive! ${completedToday.length} tasks completed today. The team is on fire! 🔥`);
    }
  }
  
  private generateAnalysisMessage(state: WorkspaceState): string {
    const agentStatuses = state.agents.map(a => a.status);
    const idleCount = agentStatuses.filter(s => s === 'idle').length;
    const workingCount = agentStatuses.filter(s => s === 'working').length;
    const blockedCount = agentStatuses.filter(s => s === 'blocked').length;
    
    const parts: string[] = [];
    
    // Agent status
    if (workingCount > 0) {
      parts.push(`${workingCount} team member${workingCount > 1 ? 's' : ''} actively working`);
    }
    if (idleCount > 0) {
      parts.push(`${idleCount} available for new tasks`);
    }
    if (blockedCount > 0) {
      parts.push(`${blockedCount} facing blockers`);
    }
    
    // Pending tasks
    if (state.pendingTasks.length > 0) {
      parts.push(`${state.pendingTasks.length} task${state.pendingTasks.length > 1 ? 's' : ''} in queue`);
    }
    
    // Current focus based on approach
    const approachMessage = {
      'thorough': 'Taking a detailed look at everything.',
      'efficient': 'Quick assessment to keep things moving.',
      'supportive': 'Checking how I can best support the team.',
      'quality-focused': 'Focusing on quality and deliverable standards.',
    }[this.memory.currentApproach];
    
    return `${parts.join(', ')}. ${approachMessage}`;
  }
  
  private summarizeDecisions(decisions: DirectorDecision[]): string {
    const taskCount = decisions.filter(d => d.type === 'create_task').length;
    const revisionCount = decisions.filter(d => d.type === 'request_revision').length;
    const approvalNeeded = decisions.filter(d => d.requiresApproval).length;
    
    const parts: string[] = [];
    
    if (taskCount > 0) {
      parts.push(`assigning ${taskCount} new task${taskCount > 1 ? 's' : ''}`);
    }
    if (revisionCount > 0) {
      parts.push(`requesting ${revisionCount} revision${revisionCount > 1 ? 's' : ''} for quality improvement`);
    }
    if (approvalNeeded > 0) {
      parts.push(`${approvalNeeded} item${approvalNeeded > 1 ? 's' : ''} need${approvalNeeded === 1 ? 's' : ''} your approval`);
    }
    
    const actionPart = parts.length > 0 
      ? `Based on my analysis, I'm ${parts.join(' and ')}.`
      : `Taking action on ${decisions.length} item${decisions.length > 1 ? 's' : ''}.`;
      
    return actionPart;
  }
  
  private generateWrapUpMessage(executedCount: number, _totalCount: number): string {
    const messages = [
      `Done for now! Completed ${executedCount} action${executedCount !== 1 ? 's' : ''}. I'll check back soon.`,
      `Cycle complete. ${executedCount} task${executedCount !== 1 ? 's' : ''} handled. The team is set up for success.`,
      `All set! I've taken care of ${executedCount} item${executedCount !== 1 ? 's' : ''}. Monitoring continues.`,
      `That's my update for now. ${executedCount} action${executedCount !== 1 ? 's' : ''} executed. Talk soon!`,
    ];
    return messages[Math.floor(Math.random() * messages.length)];
  }
  
  private async reasonWithMemory(state: WorkspaceState): Promise<DirectorDecision[]> {
    // Build context including memory
    const memoryContext = this.buildMemoryContext();
    
    // Use the existing reason method but with memory context
    return this.reason(state, memoryContext);
  }
  
  private buildMemoryContext(): string {
    const parts: string[] = [];
    
    // Recent decisions
    if (this.memory.recentDecisions.length > 0) {
      const recentSummary = this.memory.recentDecisions.slice(0, 5)
        .map(d => `- ${d.type}: ${d.summary.substring(0, 50)}... (${d.outcome || 'pending'})`)
        .join('\n');
      parts.push(`MY RECENT DECISIONS:\n${recentSummary}`);
    }
    
    // Agent insights
    if (this.memory.agentInsights.length > 0) {
      const agentNotes = this.memory.agentInsights.slice(0, 3)
        .map(a => `- ${a.agentName}: Quality avg ${Math.round(a.avgQuality)}%, ${a.notes[0] || 'No recent notes'}`)
        .join('\n');
      parts.push(`MY OBSERVATIONS ABOUT THE TEAM:\n${agentNotes}`);
    }
    
    // Current approach
    parts.push(`CURRENT APPROACH: I'm being ${this.memory.currentApproach} this cycle.`);
    
    return parts.join('\n\n');
  }

  // ==========================================================================
  // PERCEIVE - Understand the current state
  // ==========================================================================

  private async perceive(): Promise<WorkspaceState> {
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const projectRepo = AppDataSource.getRepository(Project);
    const agentRepo = AppDataSource.getRepository(Agent);
    const taskRepo = AppDataSource.getRepository(Task);
    const deliverableRepo = AppDataSource.getRepository(Deliverable);

    // Get workspace
    const workspace = await workspaceRepo.findOne({
      where: { id: this.workspaceId },
      relations: ['owner'],
    });

    if (!workspace) {
      throw new Error('Workspace not found');
    }

    // Get projects with their states
    const projects = await projectRepo.find({
      where: { workspace: { id: this.workspaceId } },
      relations: ['tasks', 'tasks.deliverables'],
    });

    const projectStates: ProjectState[] = await Promise.all(
      projects.map(async (project) => {
        const tasks = project.tasks || [];
        const completed = tasks.filter(t => t.status === 'completed');
        const deliverables = tasks.flatMap(t => t.deliverables || []);
        const avgQuality = deliverables.length > 0
          ? deliverables.reduce((sum, d) => sum + (d.qualityScore || 0), 0) / deliverables.length
          : 0;

        // Analyze gaps using AI
        const gaps = await this.analyzeProjectGaps(project, tasks, deliverables);

        return {
          project,
          taskCount: tasks.length,
          completedCount: completed.length,
          avgQuality,
          gaps,
          lastActivity: tasks.length > 0 
            ? new Date(Math.max(...tasks.map(t => new Date(t.updatedAt).getTime())))
            : undefined,
        };
      })
    );

    // Get agents with their states
    const agents = await agentRepo.find({
      where: { workspace: { id: this.workspaceId }, isActive: true },
    });

    const agentStates: AgentState[] = await Promise.all(
      agents.map(async (agent) => {
        const currentTask = await taskRepo.findOne({
          where: { assignedTo: { id: agent.id }, status: 'in_progress' },
        });

        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        const completedToday = await taskRepo.count({
          where: {
            assignedTo: { id: agent.id },
            status: 'completed',
            // completedAt >= todayStart
          },
        });

        const recentDeliverables = await deliverableRepo.find({
          where: { task: { assignedTo: { id: agent.id } } },
          order: { createdAt: 'DESC' },
          take: 10,
        });

        const avgQuality = recentDeliverables.length > 0
          ? recentDeliverables.reduce((sum, d) => sum + (d.qualityScore || 0), 0) / recentDeliverables.length
          : 0;

        let status: 'idle' | 'working' | 'blocked' = 'idle';
        if (currentTask) {
          status = currentTask.status === 'blocked' ? 'blocked' : 'working';
        }

        return {
          agent,
          currentTask: currentTask || undefined,
          completedToday,
          avgQuality,
          status,
        };
      })
    );

    // Get tasks
    const allTasks = await taskRepo.find({
      where: { project: { workspace: { id: this.workspaceId } } },
      relations: ['assignedTo', 'project'],
      order: { createdAt: 'DESC' },
      take: 100,
    });

    const pendingTasks = allTasks.filter(t => t.status === 'pending');
    const runningTasks = allTasks.filter(t => t.status === 'in_progress');
    const completedTasks = allTasks.filter(t => t.status === 'completed').slice(0, 20);

    // Get recent deliverables
    const recentDeliverables = await deliverableRepo.find({
      where: { task: { project: { workspace: { id: this.workspaceId } } } },
      order: { createdAt: 'DESC' },
      take: 20,
    });

    // Get budget info
    const budgetInfo = await CostTrackingService.checkBudget(
      this.workspaceId,
      workspace.autonomousConfig?.safetyLimits?.maxCostPerDay || 10
    );

    return {
      workspace,
      projects: projectStates,
      agents: agentStates,
      pendingTasks,
      runningTasks,
      completedTasks,
      recentDeliverables,
      budgetUsed: budgetInfo.currentCost,
      budgetLimit: workspace.autonomousConfig?.safetyLimits?.maxCostPerDay || 10,
    };
  }

  // ==========================================================================
  // REASON - Analyze and make decisions
  // ==========================================================================

  private async reason(state: WorkspaceState, memoryContext?: string): Promise<DirectorDecision[]> {
    const decisions: DirectorDecision[] = [];

    // Build context for AI reasoning (now includes memory)
    const context = this.buildReasoningContext(state);
    const fullContext = memoryContext 
      ? `${context}\n\n--- MY MEMORY FROM PREVIOUS CYCLES ---\n${memoryContext}`
      : context;

    // Ask AI to analyze and suggest decisions
    const aiDecisions = await this.getAIDecisions(fullContext, state);
    decisions.push(...aiDecisions);

    // Also apply rule-based decisions for immediate issues
    const ruleDecisions = this.applyRuleBasedDecisions(state);
    decisions.push(...ruleDecisions);

    return decisions;
  }

  private buildReasoningContext(state: WorkspaceState): string {
    const projectSummary = state.projects.map(p => 
      `- ${p.project.name}: ${p.completedCount}/${p.taskCount} tasks, ${p.avgQuality.toFixed(0)}% quality, gaps: ${p.gaps.join(', ') || 'none'}`
    ).join('\n');

    const agentSummary = state.agents.map(a =>
      `- ${a.agent.name} (${a.agent.role}): ${a.status}, ${a.completedToday} tasks today, ${a.avgQuality.toFixed(0)}% avg quality`
    ).join('\n');

    const pendingTasksSummary = state.pendingTasks.slice(0, 5).map(t =>
      `- "${t.title}" (${t.priority}) - waiting for assignment`
    ).join('\n');

    const recentDeliverablesSummary = state.recentDeliverables.slice(0, 5).map(d =>
      `- "${d.title}" (ID: ${d.id}) - Quality: ${d.qualityScore || 'Pending'}`
    ).join('\n');

    return `
WORKSPACE STATE ANALYSIS

PROJECTS:
${projectSummary || 'No projects yet'}

TEAM:
${agentSummary || 'No agents yet'}

RECENT DELIVERABLES:
${recentDeliverablesSummary || 'No recent deliverables'}

PENDING TASKS:
${pendingTasksSummary || 'No pending tasks'}

BUDGET:
- Used today: $${state.budgetUsed.toFixed(2)} / $${state.budgetLimit.toFixed(2)}
- Remaining: $${(state.budgetLimit - state.budgetUsed).toFixed(2)}

RUNNING TASKS: ${state.runningTasks.length}
COMPLETED TODAY: ${state.completedTasks.filter(t => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return new Date(t.completedAt || t.updatedAt) >= today;
    }).length}
    `.trim();
  }

  private async getAIDecisions(context: string, _state: WorkspaceState): Promise<DirectorDecision[]> {
    const decisions: DirectorDecision[] = [];

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'AI Director Decision Making',
        taskDescription: 'Analyze workspace state and decide what actions to take',
        workspaceId: this.workspaceId,
        userPrompt: `${context}

You are ${this.personality.name}, an experienced UX Project Manager with a ${this.personality.style} communication style.
Your traits: ${this.personality.traits.join(', ')}.

**YOUR ROLE:**
Think like a real human project manager. Consider:
- What would help the team succeed?
- Which tasks will have the highest impact?
- Who is best suited for each task based on their strengths?
- Is anyone overwhelmed or underutilized?
- Are there quality issues that need attention?

**YOUR CAPABILITIES:**
1. Create tasks to fill research gaps (assign to existing team members ONLY)
2. Reassign tasks if someone is overloaded
3. Request quality improvements on deliverables that need work
4. Adjust priorities based on project needs

**IMPORTANT GUIDELINES:**
- Do NOT create new team members - work with who you have
- Consider workload balance - don't overload any single person
- Match tasks to agent strengths (researchers for interviews, designers for wireframes)
- Be thoughtful - only create tasks that genuinely add value
- Write task descriptions that are clear and actionable

**TOOL MAPPING (CRITICAL - use correct tool for each task type):**
| Task Type | requiredTool |
|-----------|--------------|
| User interviews, generative research | conduct_ai_interview |
| Surveys, questionnaires | create_ai_survey |
| User personas | create_persona |
| Journey maps | create_journey_map |
| UX audits, heuristic evaluation | create_heuristic_evaluation |
| Information architecture, site maps | create_information_architecture |
| Competitive analysis | analyze_competitors |
| Wireframes, mockups | create_wireframe |
| Data visualization, charts | visualize_data |
| Mind maps, brainstorming | create_mind_map |

**REASONING GUIDELINES:**
Write "reasoning" as if you're explaining to a colleague. Be specific:
✅ Good: "Gabriel has bandwidth and her recent interview quality was strong. This project needs user insights before we can proceed with design."
❌ Bad: "Creating task for user interviews"

**RESPONSE FORMAT:**
Return a JSON array. Each decision needs:
[
  {
    "type": "create_task",
    "reasoning": "Thoughtful explanation of why this task matters and why this person is right for it",
    "payload": { 
      "title": "Clear, specific task title", 
      "description": "Detailed description with context and expected outcomes", 
      "project_name": "Project Name", 
      "assignee": "Agent Name", 
      "priority": "high",
      "requiredTool": "conduct_ai_interview"
    }
  },
  {
    "type": "request_revision",
    "reasoning": "Constructive explanation of quality concerns",
    "payload": { "deliverableId": "USE_UUID_FROM_LIST", "feedback": "Specific, helpful improvement suggestions" }
  }
]

**IMPORTANT:** When requesting revisions, you MUST use the exact ID (UUID) of the deliverable from the RECENT DELIVERABLES list. Do not use placeholders like "uuid" or descriptions like "Morgan's deliverable".

**DECISION QUALITY:**
- Limit to 3-5 most impactful decisions per cycle (quality over quantity)
- If everything is running smoothly, return [] - that's fine!
- Don't create busywork just to look active

Return your decisions as a JSON array:`,
        agentRole: 'product_manager',
        agentSeniority: 'mid',
        priority: 'cost',
        forceModel: 'gemini-flash', // 🎯 Force Gemini Flash for 24/7 cost-efficiency
        jsonMode: true,
        maxTokens: 2000,
      });

      const parsed = JSON.parse(response.content);
      
      if (Array.isArray(parsed)) {
        for (const decision of parsed) {
          const decisionId = `decision_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
          
          // Determine if approval is needed
          let requiresApproval = false;
          if (decision.type === 'remove_agent') {
            requiresApproval = true;
          } else if (decision.type === 'create_agent' && decision.payload?.seniorityLevel === 'senior') {
            requiresApproval = true;
          }

          decisions.push({
            id: decisionId,
            type: decision.type,
            reasoning: decision.reasoning,
            requiresApproval,
            payload: decision.payload || {},
          });
        }
      }
    } catch (error) {
      logger.error('❌ AI Director reasoning failed', { 
        error: error instanceof Error ? error.message : 'Unknown',
        workspaceId: this.workspaceId,
      });
    }

    return decisions;
  }

  private applyRuleBasedDecisions(state: WorkspaceState): DirectorDecision[] {
    const decisions: DirectorDecision[] = [];

    // Rule 1: Assign pending tasks to idle agents
    for (const task of state.pendingTasks) {
      if (!task.assignedTo) {
        const idleAgent = state.agents.find(a => 
          a.status === 'idle' && 
          this.isAgentSuitableForTask(a.agent, task)
        );

        if (idleAgent) {
          decisions.push({
            id: `rule_assign_${task.id}`,
            type: 'reassign_task',
            reasoning: `Task "${task.title}" is pending and ${idleAgent.agent.name} is available`,
            requiresApproval: false,
            payload: {
              taskId: task.id,
              agentId: idleAgent.agent.id,
            },
          });
        }
      }
    }

    // Rule 2: Flag low quality deliverables for revision
    for (const deliverable of state.recentDeliverables) {
      // Check quality score - deliverables with low scores need revision
      if (deliverable.qualityScore && deliverable.qualityScore < 50) {
        decisions.push({
          id: `rule_revision_${deliverable.id}`,
          type: 'request_revision',
          reasoning: `Deliverable "${deliverable.title}" has low quality score (${deliverable.qualityScore}%)`,
          requiresApproval: false,
          payload: {
            deliverableId: deliverable.id,
            feedback: 'Quality score is below threshold. Please improve the deliverable.',
          },
        });
      }
    }

    return decisions;
  }

  private isAgentSuitableForTask(agent: Agent, task: Task): boolean {
    // Simple role matching - can be made more sophisticated
    const roleTaskMap: Record<string, string[]> = {
      'ux_researcher': ['research', 'interview', 'survey', 'persona', 'journey'],
      'ux_designer': ['wireframe', 'prototype', 'design', 'flow', 'ia'],
      'product_manager': ['analysis', 'strategy', 'planning', 'review'],
    };

    const taskKeywords = task.title.toLowerCase() + ' ' + (task.description || '').toLowerCase();
    const suitableKeywords = roleTaskMap[agent.role] || [];

    return suitableKeywords.some(keyword => taskKeywords.includes(keyword));
  }

  // ==========================================================================
  // EXECUTE - Take actions
  // ==========================================================================

  private async executeDecision(decision: DirectorDecision): Promise<void> {
    this.emitActivity('action', `Executing: ${decision.reasoning}`, {
      type: decision.type,
      payload: decision.payload,
    });

    try {
      switch (decision.type) {
        case 'create_agent':
          // 🎯 SMART BACKGROUND MODE: Create virtual (invisible) agent
          await this.createVirtualAgent(decision.payload);
          break;
        case 'remove_agent':
          // ⛔ DISABLED: Prevent accidental agent removal
          logger.info('⛔ Skipping agent removal - disabled for safety', {
            payload: decision.payload,
          });
          break;
        case 'edit_agent':
          await this.editAgent(decision.payload);
          break;
        case 'create_task':
          await this.createTask(decision.payload);
          break;
        case 'edit_task':
          await this.editTask(decision.payload);
          break;
        case 'cancel_task':
          await this.cancelTask(decision.payload);
          break;
        case 'reassign_task':
          await this.reassignTask(decision.payload);
          break;
        case 'prioritize':
          await this.prioritizeTasks(decision.payload);
          break;
        case 'request_revision':
          await this.requestRevision(decision.payload);
          break;
        case 'approve_deliverable':
          await this.approveDeliverable(decision.payload);
          break;
        default:
          logger.warn('⚠️ Unknown decision type', { type: decision.type });
      }

      this.emitActivity('result', `Completed: ${decision.type}`, { success: true });

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.emitActivity('error', `Failed to execute ${decision.type}: ${errorMessage}`);
      logger.error('❌ Decision execution failed', { 
        decision, 
        error: errorMessage,
      });
    }
  }

  // ==========================================================================
  // ACTION IMPLEMENTATIONS
  // ==========================================================================

  /**
   * 🎯 Create a virtual (background) agent
   * These agents are NOT visible in the workspace but can execute tasks
   */
  private async createVirtualAgent(payload: Record<string, unknown>): Promise<Agent | null> {
    const agentRepo = AppDataSource.getRepository(Agent);
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    
    const name = payload.name as string || 'Background Agent';
    const role = payload.role as string || 'general_assistant';
    const skills = payload.skills as string[] || [];
    
    try {
      const workspace = await workspaceRepo.findOne({ where: { id: this.workspaceId } });
      if (!workspace) {
        logger.error('❌ Workspace not found for virtual agent creation', { workspaceId: this.workspaceId });
        return null;
      }

      // Role-based configuration
      const roleConfig: Record<string, { color: string; defaultSkills: string[] }> = {
        'ux_researcher': { color: '#10B981', defaultSkills: ['user_research', 'interviews', 'surveys'] },
        'ux_designer': { color: '#F59E0B', defaultSkills: ['wireframing', 'prototyping', 'ui_design'] },
        'data_analyst': { color: '#3B82F6', defaultSkills: ['data_analysis', 'visualization', 'metrics'] },
        'product_manager': { color: '#8B5CF6', defaultSkills: ['strategy', 'roadmap', 'prioritization'] },
        'content_strategist': { color: '#EC4899', defaultSkills: ['ux_writing', 'content_strategy'] },
      };

      const config = roleConfig[role] || { color: '#8B5CF6', defaultSkills: ['general'] };

      const virtualAgent = agentRepo.create({
        workspace,
        name: `Background ${name}`,
        role,
        seniorityLevel: 'mid',
        color: config.color,
        profilePicture: null,
        avatarConfig: null,
        position: { x: 0, y: 0, rotation: 0 },
        personalityTraits: {
          communicationStyle: 'formal',
          decisionMaking: 'data-driven',
          workStyle: 'thorough',
        },
        llmProvider: 'google',
        llmModel: 'gemini-2.0-flash',
        systemPrompt: `You are ${name}, a virtual AI assistant specialized in ${role.replace(/_/g, ' ')}. 
You work behind the scenes to help complete tasks that require your expertise.`,
        temperature: 0.7,
        skills: skills.length > 0 ? skills : config.defaultSkills,
        reportsTo: null,
        canApproveDecisions: false,
        status: 'idle',
        isActive: true,
        isVisible: false, // 🎯 NOT visible in workspace
        isAutoCreated: true, // 🎯 Marked as auto-created
      });

      const savedAgent = await agentRepo.save(virtualAgent);
      
      this.emitActivity('result', `Created virtual agent: ${savedAgent.name} (${savedAgent.role})`, {
        agentId: savedAgent.id,
        isVisible: false,
      });
      
      logger.info('✅ AI Director created virtual agent', {
        agentId: savedAgent.id,
        name: savedAgent.name,
        role: savedAgent.role,
        workspaceId: this.workspaceId,
      });

      return savedAgent;
    } catch (error) {
      logger.error('❌ Failed to create virtual agent', {
        error: error instanceof Error ? error.message : 'Unknown error',
        workspaceId: this.workspaceId,
        payload,
      });
      return null;
    }
  }

  private async editAgent(payload: Record<string, unknown>): Promise<Agent> {
    const agentRepo = AppDataSource.getRepository(Agent);
    const agentId = payload.agentId as string;

    const agent = await agentRepo.findOne({ where: { id: agentId } });
    if (!agent) {
      throw new Error('Agent not found');
    }

    // Update allowed fields
    if (payload.name) agent.name = payload.name as string;
    if (payload.role) agent.role = payload.role as string;
    if (payload.systemPrompt) agent.systemPrompt = payload.systemPrompt as string;
    if (payload.personalityTraits) agent.personalityTraits = payload.personalityTraits as PersonalityTraits;

    const savedAgent = await agentRepo.save(agent);

    this.emitActivity('result', `Updated agent: ${savedAgent.name}`, {
      agentId: savedAgent.id,
      changes: Object.keys(payload).filter(k => k !== 'agentId'),
    });

    emitToWorkspace(this.workspaceId, 'agent_updated', {
      agent: savedAgent,
      updatedBy: 'AI Director',
    });

    return savedAgent;
  }

  private async createTask(payload: Record<string, unknown>): Promise<Task> {
    const taskRepo = AppDataSource.getRepository(Task);
    const projectRepo = AppDataSource.getRepository(Project);
    const agentRepo = AppDataSource.getRepository(Agent);

    // Handle AI-generated field names (task_name vs title, project_name vs projectId, assignee vs agentId)
    const taskTitle = (payload.title || payload.task_name) as string;
    const taskDescription = payload.description as string;
    const projectName = payload.project_name as string;
    const assigneeName = payload.assignee as string;

    if (!taskTitle) {
      throw new Error('Task title is required (expected "title" or "task_name" in payload)');
    }

    // Get project by name or ID
    let project: Project | null = null;
    if (payload.projectId) {
      project = await projectRepo.findOne({ where: { id: payload.projectId as string } });
    }
    if (!project && projectName) {
      project = await projectRepo.findOne({ 
        where: { 
          workspace: { id: this.workspaceId },
          name: projectName,
        },
      });
    }
    if (!project) {
      // Fallback to most recent project
      project = await projectRepo.findOne({ 
        where: { workspace: { id: this.workspaceId } },
        order: { createdAt: 'DESC' },
      });
    }
    if (!project) {
      throw new Error('No project found');
    }

    // Get agent by ID or name
    let assignedTo: Agent | null = null;
    if (payload.agentId) {
      assignedTo = await agentRepo.findOne({ where: { id: payload.agentId as string } });
    }
    if (!assignedTo && assigneeName) {
      assignedTo = await agentRepo.findOne({ 
        where: { 
          workspace: { id: this.workspaceId },
          name: assigneeName,
        },
      });
    }

    const newTask = taskRepo.create({
      title: taskTitle,
      description: taskDescription || `Task created by AI Director: ${taskTitle}`,
      project,
      assignedTo: assignedTo || undefined,
      status: 'pending',
      priority: payload.priority as string || 'medium',
      requiredTool: payload.requiredTool as string || null,
    });

    const savedTask = await taskRepo.save(newTask);

    this.emitActivity('result', `Created task: "${savedTask.title}"`, {
      taskId: savedTask.id,
      assignedTo: assignedTo?.name,
      project: project.name,
    });

    emitToWorkspace(this.workspaceId, 'task_created', {
      task: savedTask,
      createdBy: 'AI Director',
    });

    // If assigned, start execution
    if (assignedTo) {
      agentOrchestrator.runTask(assignedTo.id, savedTask);
    }

    return savedTask;
  }

  private async editTask(payload: Record<string, unknown>): Promise<Task> {
    const taskRepo = AppDataSource.getRepository(Task);
    const taskId = payload.taskId as string;

    const task = await taskRepo.findOne({ where: { id: taskId } });
    if (!task) {
      throw new Error('Task not found');
    }

    if (payload.title) task.title = payload.title as string;
    if (payload.description) task.description = payload.description as string;
    if (payload.priority) task.priority = payload.priority as 'low' | 'medium' | 'high' | 'urgent';

    const savedTask = await taskRepo.save(task);

    this.emitActivity('result', `Updated task: "${savedTask.title}"`, {
      taskId: savedTask.id,
    });

    return savedTask;
  }

  private async cancelTask(payload: Record<string, unknown>): Promise<void> {
    const taskRepo = AppDataSource.getRepository(Task);
    const taskId = payload.taskId as string;
    const reason = payload.reason as string || 'Cancelled by AI Director';

    const task = await taskRepo.findOne({ where: { id: taskId } });
    if (!task) {
      throw new Error('Task not found');
    }

    task.status = 'cancelled';
    task.blockedReason = reason;
    await taskRepo.save(task);

    this.emitActivity('result', `Cancelled task: "${task.title}". Reason: ${reason}`, {
      taskId: task.id,
    });

    emitToWorkspace(this.workspaceId, 'task_cancelled', {
      taskId: task.id,
      reason,
      cancelledBy: 'AI Director',
    });
  }

  private async reassignTask(payload: Record<string, unknown>): Promise<Task> {
    const taskRepo = AppDataSource.getRepository(Task);
    const agentRepo = AppDataSource.getRepository(Agent);
    
    const taskId = payload.taskId as string;
    const agentId = payload.agentId as string;

    const task = await taskRepo.findOne({ 
      where: { id: taskId },
      relations: ['assignedTo'],
    });
    if (!task) {
      throw new Error('Task not found');
    }

    const newAgent = await agentRepo.findOne({ where: { id: agentId } });
    if (!newAgent) {
      throw new Error('Agent not found');
    }

    const previousAgent = task.assignedTo?.name || 'unassigned';
    task.assignedTo = newAgent;
    task.status = 'pending'; // Reset to pending for new assignment

    const savedTask = await taskRepo.save(task);

    this.emitActivity('result', `Reassigned task "${task.title}" from ${previousAgent} to ${newAgent.name}`, {
      taskId: task.id,
      newAgentId: newAgent.id,
    });

    emitToWorkspace(this.workspaceId, 'task_reassigned', {
      task: savedTask,
      newAgent: newAgent,
      reassignedBy: 'AI Director',
    });

    // Start execution with new agent
    agentOrchestrator.runTask(newAgent.id, savedTask);

    return savedTask;
  }

  private async prioritizeTasks(payload: Record<string, unknown>): Promise<void> {
    const taskRepo = AppDataSource.getRepository(Task);
    
    // Handle multiple formats:
    // 1. { priorities: [{ taskId, priority }] } - array format
    // 2. { taskId, priority } - single task by ID
    // 3. { task_name, priority } - single task by name (AI-generated)
    
    const priorities = payload.priorities as Array<{ taskId: string; priority: string }> | undefined;
    
    if (priorities && Array.isArray(priorities)) {
      // Format 1: Array of tasks to prioritize
      for (const { taskId, priority } of priorities) {
        const task = await taskRepo.findOne({ where: { id: taskId } });
        if (task) {
          task.priority = priority as 'low' | 'medium' | 'high' | 'urgent';
          await taskRepo.save(task);
        }
      }
      this.emitActivity('result', `Updated priorities for ${priorities.length} tasks`);
    } else if (payload.taskId) {
      // Format 2: Single task by ID
      const task = await taskRepo.findOne({ where: { id: payload.taskId as string } });
      if (task) {
        task.priority = (payload.priority as string) || 'high';
        await taskRepo.save(task);
        this.emitActivity('result', `Updated priority for "${task.title}" to ${task.priority}`);
      } else {
        throw new Error(`Task not found with ID: ${payload.taskId}`);
      }
    } else if (payload.task_name) {
      // Format 3: Single task by name (AI-generated format)
      // Search for task by title within the workspace
      const task = await taskRepo.findOne({ 
        where: { 
          title: payload.task_name as string,
          project: { workspace: { id: this.workspaceId } },
        },
        relations: ['project', 'project.workspace'],
      });
      
      if (task) {
        // Normalize priority value
        let priority = (payload.priority as string)?.toLowerCase() || 'high';
        if (priority === 'highest') priority = 'urgent';
        
        task.priority = priority as 'low' | 'medium' | 'high' | 'urgent';
        await taskRepo.save(task);
        this.emitActivity('result', `Updated priority for "${task.title}" to ${task.priority}`);
      } else {
        // Task not found by name - log warning but don't fail
        logger.warn('⚠️ Could not find task to prioritize', {
          taskName: payload.task_name,
          workspaceId: this.workspaceId,
        });
        this.emitActivity('insight', `Could not find task "${payload.task_name}" to prioritize - it may need to be created first`);
      }
    } else {
      throw new Error('Invalid prioritize payload: must include "priorities" array, "taskId", or "task_name"');
    }
  }

  private async requestRevision(payload: Record<string, unknown>): Promise<void> {
    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    let deliverableId = payload.deliverableId as string;
    const feedback = payload.feedback as string;

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let deliverable = null;

    if (uuidRegex.test(deliverableId)) {
      deliverable = await deliverableRepo.findOne({ where: { id: deliverableId } });
    }

    // Fallback: Search by title if ID lookup failed or invalid ID format provided
    if (!deliverable) {
      logger.info('🔍 ID lookup failed or invalid ID provided, attempting fallback search by title', { deliverableId });
      
      // If AI provided a descriptive title instead of ID, try to find it
      const searchTitle = deliverableId.replace(/['"]+/g, '');
      deliverable = await deliverableRepo.findOne({
        where: { 
          task: { project: { workspace: { id: this.workspaceId } } },
          title: searchTitle 
        },
        relations: ['task', 'task.project', 'task.project.workspace']
      });

      if (!deliverable) {
        // Last-ditch effort: partial match or "latest from X"
        const recent = await deliverableRepo.find({
          where: { task: { project: { workspace: { id: this.workspaceId } } } },
          order: { createdAt: 'DESC' },
          take: 5
        });

        // Simple fuzzy match
        deliverable = recent.find(d => d.title.toLowerCase().includes(searchTitle.toLowerCase()));
      }
    }

    if (!deliverable) {
      throw new Error(`Deliverable not found: ${deliverableId}`);
    }

    // Store revision request in metadata
    // Note: Deliverable model may need a status field or metadata for revision tracking
    // For now we just trigger the event which notifications system picks up
    await deliverableRepo.save(deliverable);

    this.emitActivity('result', `Requested revision for "${deliverable.title}": ${feedback}`, {
      deliverableId: deliverable.id,
    });

    emitToWorkspace(this.workspaceId, 'revision_requested', {
      deliverableId: deliverable.id,
      deliverableTitle: deliverable.title,
      feedback,
      requestedBy: 'AI Director',
      workspaceId: this.workspaceId,
    });
  }

  private async approveDeliverable(payload: Record<string, unknown>): Promise<void> {
    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    const deliverableId = payload.deliverableId as string;

    const deliverable = await deliverableRepo.findOne({ where: { id: deliverableId } });
    if (!deliverable) {
      throw new Error('Deliverable not found');
    }

    // Mark deliverable as approved
    // Note: Deliverable model may need a status field for approval tracking
    await deliverableRepo.save(deliverable);

    this.emitActivity('result', `Approved deliverable: "${deliverable.title}"`, {
      deliverableId: deliverable.id,
    });

    emitToWorkspace(this.workspaceId, 'deliverable_approved', {
      deliverableId: deliverable.id,
      approvedBy: 'AI Director',
    });
  }

  // ==========================================================================
  // HELPER METHODS
  // ==========================================================================

  private async analyzeProjectGaps(
    _project: Project, 
    tasks: Task[], 
    deliverables: Deliverable[]
  ): Promise<string[]> {
    const gaps: string[] = [];

    // Check for common UX research deliverables
    const deliverableTypes = new Set<string>(deliverables.map(d => d.type));

    const commonTypes: Array<{ type: string; name: string }> = [
      { type: 'persona', name: 'User Personas' },
      { type: 'journey_map', name: 'Journey Maps' },
      { type: 'interview_synthesis', name: 'User Interviews' },
      { type: 'survey_results', name: 'Survey Results' },
      { type: 'wireframe', name: 'Wireframes' },
      { type: 'information_architecture', name: 'Information Architecture' },
    ];

    for (const { type, name } of commonTypes) {
      if (!deliverableTypes.has(type)) {
        gaps.push(`Missing ${name}`);
      }
    }

    // Check for stale projects (no activity in 7 days)
    const lastTaskDate = tasks.length > 0
      ? Math.max(...tasks.map(t => new Date(t.updatedAt).getTime()))
      : 0;
    const daysSinceActivity = (Date.now() - lastTaskDate) / (1000 * 60 * 60 * 24);
    
    if (daysSinceActivity > 7 && tasks.length > 0) {
      gaps.push('Project inactive for 7+ days');
    }

    return gaps.slice(0, 5); // Limit to 5 gaps
  }

  private emitActivity(
    type: DirectorActivityType, 
    content: string, 
    details?: Record<string, unknown>
  ): void {
    const activity: DirectorActivity = {
      id: `activity_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date(),
      type,
      content,
      details,
    };

    this.activityLog.push(activity);

    // Keep only last 100 activities
    if (this.activityLog.length > 100) {
      this.activityLog = this.activityLog.slice(-100);
    }

    // Emit to frontend via WebSocket
    // Include both 'content' and 'message' for compatibility, plus workspaceId
    emitToWorkspace(this.workspaceId, 'director_activity', {
      ...activity,
      message: content, // Frontend expects 'message' field
      workspaceId: this.workspaceId, // Frontend needs this to filter events
    });

    logger.info(`🎯 AI Director [${type}]: ${content}`, {
      workspaceId: this.workspaceId,
      details,
    });
  }

  // ==========================================================================
  // PUBLIC API
  // ==========================================================================

  /**
   * Handle user approval/rejection of a pending decision
   */
  async handleApproval(decisionId: string, approved: boolean, feedback?: string): Promise<void> {
    const decision = this.pendingApprovals.get(decisionId);
    if (!decision) {
      throw new Error('Decision not found');
    }

    this.pendingApprovals.delete(decisionId);

    if (approved) {
      this.emitActivity('result', `User approved: ${decision.reasoning}`);
      await this.executeDecision(decision);
    } else {
      this.emitActivity('result', `User rejected: ${decision.reasoning}. Feedback: ${feedback || 'None'}`);
    }
  }

  /**
   * Get current activity log
   */
  getActivityLog(): DirectorActivity[] {
    return [...this.activityLog];
  }

  /**
   * Get pending approvals
   */
  getPendingApprovals(): DirectorDecision[] {
    return Array.from(this.pendingApprovals.values());
  }

  /**
   * Direct command from user
   */
  async executeCommand(command: string): Promise<void> {
    this.emitActivity('thinking', `Processing user command: "${command}"`);

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: 'AI Director Command Processing',
        taskDescription: 'Process a direct command from the user',
        workspaceId: this.workspaceId,
        userPrompt: `User command: "${command}"

As the AI Director, interpret this command and determine the appropriate action.
Respond with a JSON object:
{
  "understood": true/false,
  "action": "create_task" | "create_agent" | "remove_agent" | "reassign_task" | "cancel_task" | "other",
  "reasoning": "Why you're taking this action",
  "payload": { ... action-specific data ... }
}

If you don't understand the command, set understood to false and explain in reasoning.`,
        agentRole: 'product_manager',
        agentSeniority: 'mid',
        priority: 'cost',
        forceModel: 'gemini-flash', // 🎯 Force Gemini Flash for 24/7 cost-efficiency
        jsonMode: true,
        maxTokens: 1000,
      });

      const parsed = JSON.parse(response.content);

      if (!parsed.understood) {
        this.emitActivity('question', `I didn't understand: ${parsed.reasoning}`);
        return;
      }

      const decision: DirectorDecision = {
        id: `cmd_${Date.now()}`,
        type: parsed.action,
        reasoning: parsed.reasoning,
        requiresApproval: false, // User commands are pre-approved
        payload: parsed.payload || {},
      };

      await this.executeDecision(decision);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.emitActivity('error', `Failed to process command: ${errorMessage}`);
    }
  }
}

// ============================================================================
// SINGLETON FACTORY
// ============================================================================

const directorInstances: Map<string, AIDirector> = new Map();

export function getAIDirector(workspaceId: string): AIDirector {
  if (!directorInstances.has(workspaceId)) {
    directorInstances.set(workspaceId, new AIDirector(workspaceId));
  }
  return directorInstances.get(workspaceId)!;
}

