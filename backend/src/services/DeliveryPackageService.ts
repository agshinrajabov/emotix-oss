import { AppDataSource } from '../config/database';
import { In } from 'typeorm';
import { TaskDeliveryPackage, Artifact, ArtifactType } from '../models/TaskDeliveryPackage';
import { Deliverable } from '../models/Deliverable';
import { Agent } from '../models/Agent';
import { logger } from '../config/logger';
// ✅ CRITICAL FIX: Import Task entity directly (not as type) to avoid metadata issues
import { Task } from '../models/Task';
import { ResearchSource } from '../models/ResearchSource';
// Import new template system
import { ReportTemplateFactory } from './reportTemplates/ReportTemplateFactory';
import { ReportLayout } from '../types/ReportLayout';
import { deploymentService } from './DeploymentService';
import { ReportConfigService, DELIVERABLE_TO_TOOL } from './ReportConfigService';
import { z } from 'zod';

// ── Zod schemas for new JSONB structures (FR-018 / Constitution Principle IV) ──

const ChapterArtifactSchema = z.object({
  artifactId: z.string(),
  type: z.string(),
  title: z.string(),
  subSection: z.string().optional(),
});

const ChapterArtifactsSchema = z.object({
  research: z.array(ChapterArtifactSchema),
  designs: z.array(ChapterArtifactSchema),
  strategy: z.array(ChapterArtifactSchema),
  documents: z.array(ChapterArtifactSchema),
});

const AppendixDataSchema = z.object({
  toolsUsed: z.array(z.object({
    toolName: z.string(),
    displayName: z.string(),
    description: z.string().optional(),
    deliverableCount: z.number(),
    executedAt: z.string().optional(),
  })).optional(),
  sources: z.array(z.object({
    title: z.string(),
    url: z.string().optional(),
    type: z.string(),
    accessedAt: z.string().optional(),
  })).optional(),
  methodologyDetail: z.string().optional(),
  processingTimeline: z.array(z.object({
    phase: z.string(),
    startedAt: z.string(),
    completedAt: z.string(),
    toolsUsed: z.array(z.string()),
  })).optional(),
  totalProcessingTime: z.number().optional(),
  participantCount: z.number().optional(),
  competitorCount: z.number().optional(),
  // Phase 2A: Enriched appendix fields
  methodologyNarrative: z.string().optional(),
  dataQualityAssessment: z.object({
    overall: z.number(),
    dimensions: z.array(z.object({
      label: z.string(),
      score: z.number(),
      maxScore: z.number(),
    })),
  }).optional(),
  glossary: z.array(z.object({
    term: z.string(),
    definition: z.string(),
  })).optional(),
  confidenceLevels: z.array(z.object({
    artifactTitle: z.string(),
    artifactType: z.string(),
    confidence: z.enum(['high', 'medium', 'low']),
    reasoning: z.string().optional(),
  })).optional(),
  limitations: z.array(z.string()).optional(),
});

// Exported TypeScript types inferred from Zod schemas
export type ChapterArtifact = z.infer<typeof ChapterArtifactSchema>;
export type ChapterArtifacts = z.infer<typeof ChapterArtifactsSchema>;
export type AppendixData = z.infer<typeof AppendixDataSchema>;

// ── Helpers: Insight deduplication (Fix 2) ──

function textSimilarity(a: string, b: string): number {
  const wordsA = new Set(a.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/).filter(w => w.length > 2));
  const wordsB = new Set(b.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/).filter(w => w.length > 2));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  let intersection = 0;
  for (const w of wordsA) if (wordsB.has(w)) intersection++;
  const union = new Set([...wordsA, ...wordsB]).size;
  return union === 0 ? 0 : intersection / union;
}

function deduplicateInsights(insights: string[], keyFindings: string[]): string[] {
  return insights.filter(insight => {
    // Strip common prefixes like "Strategic insight:" before comparing
    const cleanInsight = insight.replace(/^(strategic\s+insight|key\s+insight|insight|recommendation)\s*:\s*/i, '').trim();
    return !keyFindings.some(finding => {
      const cleanFinding = finding.replace(/^(key\s+finding|finding|recommendation)\s*:\s*/i, '').trim();
      return textSimilarity(cleanInsight, cleanFinding) > 0.5;
    });
  });
}

// ── Helpers: Generic next-steps filtering (Fix 3) ──

const GENERIC_NEXTSTEPS_BLOCKLIST = [
  'review and approve deliverables',
  'review and approve the deliverables',
  'schedule follow-up meetings',
  'schedule follow-up meetings to discuss',
  'review and prioritize the recommendations above',
  'schedule team review of findings',
  'gather additional data to inform next steps',
  'assign responsibilities',
  'assign responsibilities for each',
  'set up progress tracking',
  'set up progress tracking and milestone',
  'create detailed project timeline',
  'create detailed project timeline based on',
  'conduct user research',
  'develop a marketing plan',
  'further research is needed',
  'establish strategic partnerships',
  'review and finalize',
  'share with stakeholders',
  'plan next phase',
  'discuss implementation details',
  'milestone checkpoints',
  // Tool-name leakage patterns
  'using the analyze_competitors tool',
  'using the web_search tool',
  'using the create_wireframe tool',
  'run the analyze_competitors',
  'run the research_competitors',
];

function filterGenericNextSteps(steps: string[]): string[] {
  return steps.filter(step => {
    const lower = step.toLowerCase();
    return !GENERIC_NEXTSTEPS_BLOCKLIST.some(blocked => lower.includes(blocked));
  });
}

interface ReportGenerationInput {
  task: Task;
  agent: Agent;
  deliverables: Deliverable[];
  hasSubtasks?: boolean; // ✅ NEW: Flag to indicate parent task with subtasks
}

interface GeneratedReport {
  title: string;
  executiveSummary: string;
  methodology?: string;
  keyFindings?: string[];
  insights?: string[];
  recommendations?: string[];
  nextSteps?: string[];
  dynamicSections?: any[]; // ✅ NEW: AI-generated sections
  customSections?: Record<string, any>;
  layout?: ReportLayout; // ✅ NEW: Layout metadata from template
}

export class DeliveryPackageService {
  private packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
  private deliverableRepo = AppDataSource.getRepository(Deliverable);

  /**
   * 🎨 Parse inline Markdown to HTML (for **bold**, *italic*, [links](url), etc.)
   * Also handles HTML entities that may have been escaped
   * ✅ FIX: Since frontend renders Markdown (and escapes HTML), we should ensure output is clean Markdown
   */
  private parseMarkdownInText(text: any): string {
    if (!text) return '';
    // Guard: AI sometimes returns objects ({title, description}) instead of strings
    if (typeof text !== 'string') {
      if (typeof text === 'object' && text.title) {
        text = text.description ? `${text.title} - ${text.description}` : text.title;
      } else {
        text = String(text);
      }
    }

    let result = text;

    // 1. Decode HTML entities (fix &lt; -> <, etc)
    result = result
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");

    // 2. Convert HTML tags BACK to Markdown (because frontend escapes HTML tags)
    result = result
      // Bold <b>, <strong> -> **
      .replace(/<(?:b|strong)>(.*?)<\/(?:b|strong)>/gi, '**$1**')
      // Italic <i>, <em> -> *
      .replace(/<(?:i|em)>(.*?)<\/(?:i|em)>/gi, '*$1*')
      // Links <a href="..."> -> [...]
      .replace(/<a\s+(?:[^>]*?\s+)?href="([^"]*)"[^>]*>(.*?)<\/a>/gi, '[$2]($1)')
      // Breaks <br> -> newline
      .replace(/<br\s*\/?>/gi, '\n')
      // Paragraphs <p> -> newlines
      .replace(/<p>(.*?)<\/p>/gi, '$1\n\n')
      // Lists <li> -> bullet points
      .replace(/<li>(.*?)<\/li>/gi, '- $1\n')
      .replace(/<\/?ul>/gi, '');

    // 3. Ensure standard Markdown formatting
    // Fix sticky lists: "1.**Bold**" -> "1. **Bold**"
    result = result.replace(/(\d+\.)(\*\*)/g, '$1 $2');

    return result;
  }

  /**
   * 🧹 Clean agent thinking/reasoning from text
   * Removes internal LLM reasoning patterns that shouldn't appear in user-facing content
   */
  private cleanAgentThinking(text: any): string {
    if (!text) return '';
    // Guard: AI sometimes returns objects instead of strings in arrays
    if (typeof text !== 'string') {
      if (typeof text === 'object' && text.title) {
        return text.description ? `${text.title} - ${text.description}` : text.title;
      }
      return String(text);
    }
    const thinkingPatterns = [
      // Common thinking prefixes
      /^Okay,?\s*I\s*(understand|need|will|should|'ll|have to)[^.!]*[.!]\s*/gi,
      /^Okay,?\s*(here's|here is|let's|let me)[^.!]*[.!]\s*/gi,
      /^(Here is the|Here's the|Here are my|Here are the)[^.!]*[.!]\s*/gi,
      /^Great!?\s*[^.!]*[.!]\s*/gi,
      /^(Let me|I'll|I will|I should|I need to)[^.!]*[.!]\s*/gi,
      /^(First|Now|Next),?\s*(I|let me|we)[^.!]*[.!]\s*/gi,
      /^(Alright|Sure|Perfect|Got it)[^.!]*[.!]\s*/gi,
      // Tool code blocks (Gemini function calling syntax)
      /tool_code[\s\S]*?(?=\n\n|$)/gi,
      /```tool_code[\s\S]*?```/gi,
      /\b\w+\.(search|call|invoke|execute)\([^)]*\)/g,
      // Thinking out loud
      /^I think[^.!]*[.!]\s*/gi,
      /^(Looking at|Analyzing|Reviewing)[^.!]*[.!]\s*/gi,
      // Multi-line thinking blocks at start
      /^[\s\S]{0,100}Let's get started!?\s*/gi,
    ];
    let cleaned = text;
    // Apply each pattern (iterate to catch nested patterns)
    for (let i = 0; i < 3; i++) {
      for (const pattern of thinkingPatterns) {
        cleaned = cleaned.replace(pattern, '');
      }
    }
    return cleaned.trim();
  }

  /**
   * 🧹 Strip internal tool names from customer-facing text
   * Removes snake_case tool identifiers and surrounding patterns like "using X tool"
   */
  private stripInternalToolNames(text: string): string {
    if (!text) return '';
    if (typeof text !== 'string') return String(text);

    // All internal tool names from TOOL_REPORT_CONFIG
    const INTERNAL_TOOL_NAMES = [
      'web_search', 'conduct_ai_interview', 'create_persona',
      'create_heuristic_evaluation', 'generate_professional_response',
      'create_journey_map', 'create_flowchart', 'create_erd',
      'create_user_flow', 'create_mind_map', 'visualize_data',
      'create_information_architecture', 'analyze_competitors',
      'research_competitors', 'create_comparison_matrix',
      'predict_industry_trends', 'create_strategic_vision',
      'create_ai_survey', 'conduct_ai_survey', 'create_wireframe',
      'create_ui_design', 'create_table', 'get_google_analytics_data',
      'organize_team_meeting', 'create_slide_deck', 'create_pitch_deck',
    ];

    let result = text;
    const toolPattern = INTERNAL_TOOL_NAMES.join('|');

    // "using the X tool" / "using X tool" / "via the X tool" / "with the X tool"
    result = result.replace(
      new RegExp(`\\b(using|via|with|through|from)\\s+(the\\s+)?(${toolPattern})\\s+(tool|function|method)\\b`, 'gi'),
      ''
    );
    // "the X tool" standalone
    result = result.replace(
      new RegExp(`\\bthe\\s+(${toolPattern})\\s+(tool|function|method)\\b`, 'gi'),
      ''
    );
    // Bare tool names in backticks or quotes
    result = result.replace(
      new RegExp(`[\`"'](${toolPattern})[\`"']`, 'gi'),
      ''
    );
    // Bare tool names surrounded by spaces (only when clearly referencing a tool)
    result = result.replace(
      new RegExp(`\\b(${toolPattern})\\s+(tool|function|method)\\b`, 'gi'),
      ''
    );

    // Clean up leftover artifacts: double spaces, orphaned commas, leading/trailing whitespace
    result = result.replace(/\s{2,}/g, ' ').replace(/,\s*,/g, ',').replace(/\(\s*\)/g, '').trim();

    return result;
  }

  /**
   * 🎯 MAIN: Create delivery package from completed task
   *
   * ✅ PROFESSIONAL: 1 task → 1 report logic
   * - If task has subtasks: Create 1 master report with all subtask deliverables
   * - If task is a subtask: Update parent's package instead
   */
  async createPackageFromTask(taskId: string): Promise<TaskDeliveryPackage> {
    try {
      logger.info('📦 [START] Creating delivery package from task', { taskId });

      // 1. Load task with relations - ✅ FIXED: Use Task entity directly
      logger.info('📦 [STEP 1-A] Getting task repository', { taskId });
      const taskRepository = AppDataSource.getRepository(Task); // ✅ Use entity, not string
      
      logger.info('📦 [STEP 1-B] Loading task from database', { taskId });
    const task = await taskRepository.findOne({
      where: { id: taskId },
      relations: ['assignedTo', 'project', 'project.workspace'],
      });

    if (!task) {
      throw new Error(`Task not found: ${taskId}`);
    }
      
      logger.info('📦 [STEP 1] Task loaded successfully', {
        taskId,
        hasAssignedTo: !!task.assignedTo,
        hasProject: !!task.project,
        hasWorkspace: !!task.project?.workspace,
      });

    if (!task.assignedTo) {
      throw new Error(`Task ${taskId} has no assigned agent`);
    }

    // ✅ NEW: Check if this is a subtask
    if (task.parentTaskId) {
      logger.info('📋 Task is a subtask, checking parent package eligibility', {
        subtaskId: taskId,
        parentTaskId: task.parentTaskId,
      });
      
      // 🔧 DYNAMIC FIX: Check if ALL subtasks are completed before creating parent package
      const allSubtasks = await taskRepository.find({
        where: { parentTaskId: task.parentTaskId },
      });
      
      const completedSubtasks = allSubtasks.filter(st => st.status === 'completed');
      const allSubtasksCompleted = completedSubtasks.length === allSubtasks.length;
      
      if (!allSubtasksCompleted) {
        logger.info('⏳ Not all subtasks completed yet, skipping parent package creation', {
          subtaskId: taskId,
          parentTaskId: task.parentTaskId,
          totalSubtasks: allSubtasks.length,
          completedSubtasks: completedSubtasks.length,
          remainingSubtasks: allSubtasks.length - completedSubtasks.length,
          note: 'Parent package will be created when ALL subtasks are completed',
        });
        
        // Return a placeholder package to avoid errors
        // The real package will be created when the last subtask completes
        const placeholderPackage = new TaskDeliveryPackage();
        placeholderPackage.id = 'pending-subtasks';
        placeholderPackage.taskId = task.parentTaskId;
        placeholderPackage.title = 'Pending - Subtasks still in progress';
        placeholderPackage.status = 'in_progress';
        placeholderPackage.artifacts = []; // ✅ Initialize empty array to prevent undefined errors
        return placeholderPackage;
      }
      
      logger.info('✅ All subtasks completed, creating parent package', {
        subtaskId: taskId,
        parentTaskId: task.parentTaskId,
        totalSubtasks: allSubtasks.length,
      });
      
      // All subtasks completed → create parent's package
      return await this.createPackageFromTask(task.parentTaskId);
    }

    // ✅ NEW: Check if this task has subtasks
    logger.info('📦 [STEP 1-C] Checking for subtasks', { taskId });
    const subtasks = await taskRepository.find({
      where: { parentTaskId: taskId },
      relations: ['assignedTo'],
    });

    const targetTaskId = subtasks.length > 0 ? taskId : taskId; // Parent task ID
    const isParentTask = subtasks.length > 0;

    // 🔧 DYNAMIC FIX: For parent tasks, check if ALL subtasks are completed
    if (isParentTask) {
      const completedSubtasks = subtasks.filter(st => st.status === 'completed');
      const allSubtasksCompleted = completedSubtasks.length === subtasks.length;
      
      if (!allSubtasksCompleted) {
        logger.info('⏳ Parent task has incomplete subtasks, skipping package creation', {
          taskId,
          totalSubtasks: subtasks.length,
          completedSubtasks: completedSubtasks.length,
          remainingSubtasks: subtasks.length - completedSubtasks.length,
          subtaskStatuses: subtasks.map(st => ({ id: st.id, title: st.title, status: st.status })),
          note: 'Package will be created when ALL subtasks are completed',
        });
        
        // Return a placeholder package
        const placeholderPackage = new TaskDeliveryPackage();
        placeholderPackage.id = 'pending-subtasks';
        placeholderPackage.taskId = taskId;
        placeholderPackage.title = 'Pending - Subtasks still in progress';
        placeholderPackage.status = 'in_progress';
        placeholderPackage.artifacts = []; // ✅ Initialize empty array to prevent undefined errors
        return placeholderPackage;
      }
    }

    logger.info('📊 Task analysis', {
      taskId,
      isParentTask,
      subtaskCount: subtasks.length,
      targetTaskId,
    });

    // Check if package already exists for the target task
    const existingPackage = await this.packageRepo.findOne({
      where: { taskId: targetTaskId },
    });

    if (existingPackage) {
      logger.info('📦 Package already exists, updating it', { packageId: existingPackage.id });
      return await this.updatePackage(existingPackage.id);
    }

    // 2. Get all deliverables for this task (and subtasks if parent)
    let deliverables: Deliverable[];
      
      logger.info('📦 [STEP 2] Loading deliverables', {
        taskId,
        isParentTask,
        subtaskCount: subtasks.length,
      });
    
    if (isParentTask) {
      // ✅ Parent task: Get deliverables from ALL subtasks
      const subtaskIds = subtasks.map(st => st.id);
      deliverables = await this.deliverableRepo
        .createQueryBuilder('deliverable')
        .where('deliverable.taskId IN (:...taskIds)', { taskIds: [taskId, ...subtaskIds] })
        .orderBy('deliverable.createdAt', 'ASC')
        .getMany();
      
      logger.info('📦 Collected deliverables from parent + subtasks', {
        parentTaskId: taskId,
        subtaskCount: subtasks.length,
        deliverableCount: deliverables.length,
      });
    } else {
      // Single task without subtasks
      deliverables = await this.deliverableRepo.find({
        where: { taskId },
        order: { createdAt: 'ASC' },
      });
    }

      logger.info('📦 [STEP 3] Deliverables loaded', {
        count: deliverables.length,
        types: deliverables.map(d => d.type),
      });

    if (deliverables.length === 0) {
      logger.warn('⚠️ No deliverables found for task', { taskId });
      // Guard: don't create a "completed" package with 0 artifacts
      const hasPendingSubtasks = subtasks.some(st => st.status !== 'completed' && st.status !== 'cancelled');
      if (!hasPendingSubtasks) {
        const emptyPkg = this.packageRepo.create({
          taskId: targetTaskId,
          deliveredById: task.assignedTo?.id,
          title: task.title || 'Empty Package',
          executiveSummary: 'This package was created but no deliverables were produced. The task may need to be re-run or the workflow may require additional configuration.',
          methodology: 'No methodology recorded — package created with zero deliverables.',
          artifacts: [],
          keyFindings: [],
          insights: [],
          recommendations: [],
          nextSteps: [],
          status: 'pending' as any,
          projectId: task.project?.id,
          workspaceId: task.project?.workspace?.id,
          metadata: {},
        });
        await this.packageRepo.save(emptyPkg);
        logger.info('📦 Created pending package with 0 artifacts (not completed)', { packageId: emptyPkg.id });
        return emptyPkg;
      }
    }

    // ✅ FIX: Filter and Deduplicate deliverables BEFORE generating the report
    // 1. Exclude meta-deliverables
    const rawDeliverables = deliverables.filter(d => d.type !== 'comprehensive_report');
    
    // 2. Deduplicate based on type + title (keeping latest)
    const uniqueMap = new Map<string, Deliverable>();
    rawDeliverables.forEach(d => {
      const normalizedTitle = d.title.toLowerCase().trim().replace(/\s+/g, '_');
      const key = `${d.type}:${normalizedTitle}`;
      uniqueMap.set(key, d);
    });
    
    const deliverablesForReport = Array.from(uniqueMap.values());
    
    logger.info('📦 [STEP 3.5] Deduplicated deliverables for report generation', {
      originalCount: deliverables.length,
      filteredCount: deliverablesForReport.length,
      duplicatesRemoved: rawDeliverables.length - deliverablesForReport.length,
      includedTypes: Array.from(new Set(deliverablesForReport.map(d => d.type))),
    });

    // 3. Build deliverable relationship map for cross-referencing
    const deliverableRelationships = this.buildDeliverableRelationships(deliverablesForReport);

    logger.info('📦 [STEP 3.7] Built deliverable relationship map', {
      relationshipCount: deliverableRelationships.length,
      relationships: deliverableRelationships.map(r => `${r.source.type} → ${r.target.type}`),
    });

    // 4. Generate comprehensive report using LLM
      logger.info('📦 [STEP 4] Generating report', {
        taskId,
        agentId: task.assignedTo.id,
        deliverableCount: deliverablesForReport.length,
        isParentTask,
        crossRefCount: deliverableRelationships.length,
      });

    const report = await this.generateReport({
      task,
      agent: task.assignedTo,
      deliverables: deliverablesForReport,
      hasSubtasks: isParentTask,
    });

      logger.info('📦 [STEP 5] Report generated', {
        hasTitle: !!report.title,
        hasSummary: !!report.executiveSummary,
        findingsCount: report.keyFindings?.length || 0,
        insightsCount: report.insights?.length || 0,
      });

    // 4. Organize artifacts
      logger.info('📦 [STEP 6] Organizing artifacts', {
        deliverableCount: deliverables.length,
      });
      
    const artifacts = await this.organizeArtifacts(deliverables);

    // 4.5 Build chapter-keyed artifact routing
    let chapterArtifacts = this.buildChapterArtifacts(artifacts);

    // 🔄 Defense-in-depth: reconcile chapterArtifacts against artifacts
    const reconcileResult = this.reconcileChapterArtifacts(artifacts, chapterArtifacts);
    if (reconcileResult.reconciled) {
      chapterArtifacts = reconcileResult.chapterArtifacts;
    }

      logger.info('📦 [STEP 7] Artifacts organized', {
        artifactCount: artifacts.length,
        chapterArtifacts: {
          research: chapterArtifacts.research.length,
          designs: chapterArtifacts.designs.length,
          strategy: chapterArtifacts.strategy.length,
          documents: chapterArtifacts.documents.length,
        },
      });

    // 5. Create package for the target task (parent if has subtasks, self otherwise)
      logger.info('📦 [STEP 8] Creating package entity', {
        taskId: targetTaskId,
        projectId: task.project?.id,
        workspaceId: task.project?.workspace?.id,
      });
      
    const deliveryPackage = this.packageRepo.create({
      taskId: targetTaskId, // ✅ Always use parent task ID if subtasks exist
      deliveredById: task.assignedTo.id,
      agentRole: task.assignedTo.role, // 🔥 NEW: Denormalized for fast queries
      agentName: task.assignedTo.name, // 🔥 NEW: Denormalized for fast queries
      title: report.title,
      executiveSummary: this.stripInternalToolNames(this.parseMarkdownInText(this.cleanAgentThinking(report.executiveSummary))),
      methodology: this.parseMarkdownInText(report.methodology || ''),
      artifacts,
      keyFindings: (report.keyFindings || []).map(f => this.stripInternalToolNames(this.parseMarkdownInText(this.cleanAgentThinking(f)))),
      insights: (report.insights || []).map(i => this.stripInternalToolNames(this.parseMarkdownInText(this.cleanAgentThinking(i)))),
      recommendations: (report.recommendations || []).map(r => this.stripInternalToolNames(this.parseMarkdownInText(this.cleanAgentThinking(r)))),
      nextSteps: (report.nextSteps || []).map(n => this.stripInternalToolNames(this.parseMarkdownInText(this.cleanAgentThinking(n)))),
      dynamicSections: (report.dynamicSections || []).map((section: any) => ({
        ...section,
        items: section.items?.map((item: any) =>
          typeof item === 'string'
            ? this.cleanAgentThinking(item)
            : { ...item, body: this.cleanAgentThinking(item.body || '') }
        ) || []
      })), // ✅ Clean thinking from dynamic section items
      customSections: {
        ...(report.customSections || {}),
        executionHistory: this.buildExecutionHistory(task),
        appendixData: await this.buildAppendixData(deliverablesForReport, task, subtasks),
        researchMetrics: this.extractResearchMetrics(deliverablesForReport),
      },
      layout: report.layout || null, // ✅ NEW: Layout metadata for frontend
      reportType: report.layout?.type || 'research', // ✅ NEW: Report type for dynamic badge/styling
      status: 'completed',
      deliveredAt: new Date(),
      projectId: task.project?.id,
      workspaceId: task.project?.workspace?.id,
      tags: this.generateTags(task, deliverables),
      // 🔗 Extract relatedDeliverables from deliverable content if available
      relatedDeliverables: this.extractRelatedDeliverables(deliverables),
      // 🔥 NEW: Include workflow execution metadata with human reviews
      metadata: {
        workflowExecutionId: (task as any).metadata?.workflowExecutionId,
        workflowNodeId: (task as any).metadata?.workflowNodeId,
        workflowContext: (task as any).metadata?.workflowContext,
        chapterArtifacts, // NEW: Explicit chapter-to-artifact routing for frontend
      },
      // 🚀 DEPLOYMENT INFO (pass project to check websiteUrl)
      ...this.extractDeploymentInfo(isParentTask ? subtasks : [task], deliverables, task.project ?? undefined),
    });

    // ✅ DEBUG: Log customSections before saving
    // 🔧 DYNAMIC: Handle visualFlowchart as string (single SVG) or array (multiple SVGs from comprehensive reports)
    const visualFlowchart = report.customSections?.visualFlowchart;
    let visualFlowchartPreview = 'empty';
    let visualFlowchartLength = 0;
    
    if (typeof visualFlowchart === 'string') {
      visualFlowchartLength = visualFlowchart.length;
      visualFlowchartPreview = visualFlowchart.substring(0, 100);
    } else if (Array.isArray(visualFlowchart)) {
      visualFlowchartLength = visualFlowchart.length;
      visualFlowchartPreview = `Array of ${visualFlowchart.length} visual(s)`;
    }
    
    logger.info('📦 [DEBUG] customSections before save', {
      hasCustomSections: !!report.customSections,
      keys: Object.keys(report.customSections || {}),
      hasVisualFlowchart: !!visualFlowchart,
      visualFlowchartLength,
      visualFlowchartPreview,
      // ✅ VERBOSE: Show actual array lengths to debug empty sections
      participantQuotesCount: report.customSections?.participantQuotes?.length ?? 0,
      participantQuotesPreview: report.customSections?.participantQuotes?.slice(0, 2) ?? [],
      emotionalJourneyPhases: report.customSections?.emotionalJourney?.phases?.length ?? 0,
      emotionalJourneyPainPoints: report.customSections?.emotionalJourney?.painPoints?.length ?? 0,
      participantProfilesCount: report.customSections?.participantProfiles?.length ?? 0,
      participantProfilesPreview: report.customSections?.participantProfiles?.map((p: any) => ({ name: p.name, role: p.role })).slice(0, 2) ?? [],
    });

      // 🎯 Safety net: deduplicate insights and filter generic nextSteps before save
      if (deliveryPackage.insights && deliveryPackage.keyFindings) {
        deliveryPackage.insights = deduplicateInsights(deliveryPackage.insights, deliveryPackage.keyFindings);
      }
      if (deliveryPackage.nextSteps) {
        deliveryPackage.nextSteps = filterGenericNextSteps(deliveryPackage.nextSteps);
      }

      logger.info('📦 [STEP 9] Saving package to database', {
        taskId: targetTaskId,
        artifactCount: artifacts.length,
      });

      try {
        await this.packageRepo.save(deliveryPackage);
      } catch (saveError: any) {
        // ✅ FIX: Handle duplicate key error (race condition)
        if (saveError.code === '23505' || (saveError.message && saveError.message.includes('duplicate key'))) {
          logger.warn('📦 [RACE CONDITION] Package created concurrently, fetching existing', { taskId: targetTaskId });
          const existing = await this.packageRepo.findOne({ where: { taskId: targetTaskId } });
          if (existing) {
             // Optional: verify if we should update it, but mostly returning existing is fine for race condition
             return existing; 
          }
        }
        throw saveError;
      }

      // 🔧 T015: Fallback — populate keyFindings/insights from deliverable data if empty
      const hasResearchDeliverables = deliverablesForReport.some(d =>
        ['user_interview', 'competitor_analysis', 'survey_results', 'heuristic_evaluation', 'persona', 'journey_map'].includes(d.type)
      );

      if (hasResearchDeliverables) {
        if (!deliveryPackage.keyFindings || deliveryPackage.keyFindings.length === 0) {
          const fallbackFindings: string[] = [];
          for (const d of deliverablesForReport) {
            const analysis = d.analysis as any;
            const data = (d.content as any)?.data;
            if (analysis?.keyFindings && Array.isArray(analysis.keyFindings)) {
              for (const f of analysis.keyFindings.slice(0, 3)) {
                if (typeof f === 'string' && f.length > 10) fallbackFindings.push(f);
              }
            }
            // Also check content.data.findings
            if (data?.findings && Array.isArray(data.findings)) {
              for (const f of data.findings.slice(0, 2)) {
                const text = typeof f === 'string' ? f : f.finding || f.description || f.text;
                if (text && typeof text === 'string' && text.length > 10) fallbackFindings.push(text);
              }
            }
          }
          if (fallbackFindings.length > 0) {
            deliveryPackage.keyFindings = fallbackFindings.slice(0, 5);
            logger.info('📦 [FALLBACK] Populated keyFindings from deliverable data', { count: deliveryPackage.keyFindings.length });
          }
        }

        if (!deliveryPackage.insights || deliveryPackage.insights.length === 0) {
          const fallbackInsights: string[] = [];
          for (const d of deliverablesForReport) {
            const analysis = d.analysis as any;
            const data = (d.content as any)?.data;
            if (analysis?.insights && Array.isArray(analysis.insights)) {
              for (const i of analysis.insights.slice(0, 3)) {
                if (typeof i === 'string' && i.length > 10) fallbackInsights.push(i);
              }
            }
            if (data?.insights && Array.isArray(data.insights)) {
              for (const i of data.insights.slice(0, 2)) {
                const text = typeof i === 'string' ? i : i.insight || i.description || i.text;
                if (text && typeof text === 'string' && text.length > 10) fallbackInsights.push(text);
              }
            }
          }
          if (fallbackInsights.length > 0) {
            // 🎯 FIX: Deduplicate insights that are >50% similar to key findings
            const dedupedInsights = deduplicateInsights(fallbackInsights, deliveryPackage.keyFindings || []);
            deliveryPackage.insights = dedupedInsights.slice(0, 5);
            logger.info('📦 [FALLBACK] Populated insights from deliverable data', { count: deliveryPackage.insights.length, beforeDedup: fallbackInsights.length });
          }
        }
      }

      // 🔧 T016: Fallback — generate dynamicSections from deliverable data if empty
      if (hasResearchDeliverables && (!deliveryPackage.dynamicSections || deliveryPackage.dynamicSections.length === 0)) {
        const fallbackSections: any[] = [];

        // Count interview participants
        const interviewDeliverables = deliverablesForReport.filter(d => d.type === 'user_interview');
        if (interviewDeliverables.length > 0) {
          const participantNames: string[] = [];
          const themes: string[] = [];
          for (const d of interviewDeliverables) {
            const data = (d.content as any)?.data;
            const interviews = data?.interviews || [];
            for (const interview of interviews) {
              const name = interview.participant?.name?.trim();
              if (name && !participantNames.includes(name)) participantNames.push(name);
            }
            if (data?.themes && Array.isArray(data.themes)) {
              for (const t of data.themes) {
                if (typeof t === 'string' && !themes.includes(t)) themes.push(t);
              }
            }
          }
          fallbackSections.push({
            id: 'research_overview',
            title: 'Research Overview',
            icon: 'search',
            type: 'grid',
            color: '#6172f3',
            items: [
              { title: 'Interviews Conducted', body: `${interviewDeliverables.length} interview session${interviewDeliverables.length > 1 ? 's' : ''} with ${participantNames.length} participant${participantNames.length > 1 ? 's' : ''}${participantNames.length > 0 ? ': ' + participantNames.slice(0, 5).join(', ') : ''}.`, tag: 'research' },
              ...(themes.length > 0 ? [{ title: 'Key Themes', body: themes.slice(0, 5).join(', '), tag: 'themes' }] : []),
            ],
          });
        }

        // Count competitor analyses
        const competitorDeliverables = deliverablesForReport.filter(d => d.type === 'competitor_analysis');
        if (competitorDeliverables.length > 0) {
          const competitorNames: string[] = [];
          for (const d of competitorDeliverables) {
            const data = (d.content as any)?.data;
            const competitors = data?.competitors || [];
            for (const c of competitors) {
              const name = c.name || c.company;
              if (name && !competitorNames.includes(name)) competitorNames.push(name);
            }
          }
          if (competitorNames.length > 0) {
            fallbackSections.push({
              id: 'competitive_landscape',
              title: 'Competitive Landscape',
              icon: 'bar-chart-2',
              type: 'grid',
              color: '#10b981',
              items: competitorNames.slice(0, 6).map(name => ({
                title: name,
                body: `Competitor analyzed as part of market research.`,
                tag: 'competitor',
              })),
            });
          }
        }

        if (fallbackSections.length > 0) {
          deliveryPackage.dynamicSections = fallbackSections;
          logger.info('📦 [FALLBACK] Generated fallback dynamicSections from deliverable data', { sectionCount: fallbackSections.length });
        }
      }

      // T016b: Add structured research subsections for frontend grouping
      const researchSubsections = this.generateResearchSubsections(deliverablesForReport);
      if (researchSubsections.length > 0) {
        // Append research subsections to dynamicSections
        if (!deliveryPackage.dynamicSections) deliveryPackage.dynamicSections = [];
        deliveryPackage.dynamicSections.push(...researchSubsections);
        logger.info('📊 [T016b] Appended research subsections to dynamicSections', { count: researchSubsections.length });
      }

      // Save fallback updates if any were applied
      if (hasResearchDeliverables) {
        await this.packageRepo.save(deliveryPackage);
      }

      // 📊 Compute quality score for the package
      const qualityScore = this.computeQualityScore(
        deliveryPackage,
        deliverablesForReport,
        deliverableRelationships,
      );

      // Store quality score in package metadata
      deliveryPackage.metadata = {
        ...deliveryPackage.metadata,
        qualityScore: qualityScore.score,
        qualityLevel: qualityScore.level,
        qualityBreakdown: qualityScore.breakdown,
        crossReferenceCount: deliverableRelationships.length,
      };

      // Save updated metadata
      await this.packageRepo.save(deliveryPackage);

      // 🔬 Phase 2A: Enrich appendix data with AI-generated content (non-blocking)
      try {
        const currentAppendix = deliveryPackage.customSections?.appendixData || {};
        const enrichedAppendix = await this.enrichAppendixData(
          { ...currentAppendix },
          deliverablesForReport,
          deliveryPackage.executiveSummary || '',
          task,
        );
        deliveryPackage.customSections = {
          ...deliveryPackage.customSections,
          appendixData: enrichedAppendix,
        };
        await this.packageRepo.save(deliveryPackage);
        logger.info('🔬 Appendix enrichment complete', {
          hasNarrative: !!enrichedAppendix.methodologyNarrative,
          hasGlossary: !!enrichedAppendix.glossary?.length,
          hasLimitations: !!enrichedAppendix.limitations?.length,
          hasQuality: !!enrichedAppendix.dataQualityAssessment,
          hasConfidence: !!enrichedAppendix.confidenceLevels?.length,
        });
      } catch (enrichError) {
        logger.warn('⚠️ Appendix enrichment failed (non-critical)', {
          error: enrichError instanceof Error ? enrichError.message : String(enrichError),
        });
      }

      // 🎤 Phase 4D: Auto-generate pitch deck (non-blocking)
      try {
        const { executeCreatePitchDeck } = await import('../tools/pitchDeckTool');

        const contextParts: string[] = [];
        if (deliveryPackage.executiveSummary) contextParts.push(`Executive Summary: ${deliveryPackage.executiveSummary}`);
        if (deliveryPackage.keyFindings?.length) contextParts.push(`Key Findings: ${deliveryPackage.keyFindings.map((f: any) => typeof f === 'string' ? f : f.title || f.description).join('; ')}`);
        if (deliveryPackage.insights?.length) contextParts.push(`Insights: ${deliveryPackage.insights.map((i: any) => typeof i === 'string' ? i : i.title || i.description).join('; ')}`);
        if (deliveryPackage.recommendations?.length) contextParts.push(`Recommendations: ${deliveryPackage.recommendations.map((r: any) => typeof r === 'string' ? r : r.title || r.description).join('; ')}`);

        const pitchDeckResult = await executeCreatePitchDeck({
          topic: deliveryPackage.title,
          companyName: task.project?.name || deliveryPackage.title,
          _workflowContext: {
            taskId: task.id,
            taskTitle: deliveryPackage.title,
            taskDescription: contextParts.join('\n\n'),
            projectId: task.project?.id,
            projectName: task.project?.name,
            workspaceId: deliveryPackage.workspaceId,
          },
        });

        deliveryPackage.metadata = {
          ...(deliveryPackage.metadata || {}),
          pitchDeck: {
            html: pitchDeckResult.html,
            slides: pitchDeckResult.slides,
            totalSlides: pitchDeckResult.totalSlides,
            title: deliveryPackage.title,
            generatedAt: new Date().toISOString(),
          },
        };
        await this.packageRepo.save(deliveryPackage);

        logger.info('🎤 Auto-generated pitch deck', {
          packageId: deliveryPackage.id,
          slideCount: pitchDeckResult.totalSlides,
        });
      } catch (pitchError) {
        logger.warn('⚠️ Pitch deck auto-generation failed (non-critical)', {
          error: pitchError instanceof Error ? pitchError.message : String(pitchError),
        });
      }

      logger.info('📦 [SUCCESS] ✅ Delivery package created and saved successfully', {
      packageId: deliveryPackage.id,
      taskId: targetTaskId,
      isParentTask,
      subtaskCount: subtasks.length,
      artifactCount: artifacts.length,
        title: deliveryPackage.title,
        qualityScore: qualityScore.score,
        qualityLevel: qualityScore.level,
    });

    return deliveryPackage;
      
    } catch (error) {
      logger.error('📦 [FAILED] ❌ Failed to create delivery package', {
        taskId,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  }

  /**
   * 🤖 Generate comprehensive report using LLM + Agent analysis
   */
  private async generateReport(input: ReportGenerationInput): Promise<GeneratedReport> {
    const { task, agent, deliverables, hasSubtasks } = input;

    logger.info('🎨 Using new template system for report generation', {
      taskId: task.id,
      agentId: agent.id,
      deliverableCount: deliverables.length,
      hasSubtasks, // ✅ Log for debugging
    });

    try {
      // ✅ NEW: Use template system for professional, task-specific reports
      // Pass hasSubtasks to ensure parent tasks get comprehensive reports
      const template = ReportTemplateFactory.createTemplate({
        task,
        agent,
        deliverables,
        hasSubtasks, // ✅ NEW: Flag for parent task detection
      });

      const { report, layout } = await template.generate();

      logger.info('✅ Report generated successfully with template system', {
        taskId: task.id,
        reportType: layout.type,
        findingsCount: report.keyFindings?.length || 0,
        customSections: Object.keys(report.customSections || {}).length,
      });

      return {
        ...report,
        layout, // ✅ Include layout metadata for frontend
      };
    } catch (error) {
      logger.error('❌ Failed to generate report with template system, using fallback', {
        error: error instanceof Error ? error.message : String(error),
        taskId: task.id,
      });

      // Fallback: Create basic report from deliverable analyses
      return this.generateFallbackReport(task, agent, deliverables);
    }
  }

  /**
   * 📎 Build appendix reference data from deliverables and task metadata
   * Extracts tools used, sources, methodology details, and processing timeline
   */
  private async buildAppendixData(
    deliverables: Deliverable[],
    task: Task,
    subtasks: Task[],
  ): Promise<{
    toolsUsed: Array<{
      toolName: string;
      displayName: string;
      description: string;
      deliverableCount: number;
      executedAt?: string;
    }>;
    sources: Array<{
      title: string;
      url?: string;
      type: string;
      accessedAt?: string;
    }>;
    methodologyDetail: string;
    processingTimeline: Array<{
      phase: string;
      startedAt: string;
      completedAt: string;
      toolsUsed: string[];
    }>;
    totalProcessingTime?: number;
    participantCount?: number;
    competitorCount?: number;
  }> {
    // 1. Extract tools used from deliverable metadata
    const toolMap = new Map<string, { count: number; displayName: string; description: string; executedAt?: string }>();

    for (const d of deliverables) {
      const metadata = (d.content as any)?.metadata;
      const toolUsed = metadata?.toolUsed || metadata?.tool;
      if (toolUsed) {
        const existing = toolMap.get(toolUsed);
        const config = ReportConfigService.getToolConfig(toolUsed);
        if (existing) {
          existing.count++;
        } else {
          toolMap.set(toolUsed, {
            count: 1,
            displayName: config?.displayName || toolUsed.replace(/_/g, ' '),
            description: config?.methodologyDescription || `Generated ${d.type} deliverable`,
            executedAt: d.createdAt?.toISOString(),
          });
        }
      }
    }

    // 🎯 FIX: Fallback — use DELIVERABLE_TO_TOOL reverse mapping for deliverables without metadata
    for (const d of deliverables) {
      const toolFromType = DELIVERABLE_TO_TOOL[d.type];
      if (toolFromType && !toolMap.has(toolFromType)) {
        const config = ReportConfigService.getToolConfig(toolFromType);
        toolMap.set(toolFromType, {
          count: 1,
          displayName: config?.displayName || toolFromType.replace(/_/g, ' '),
          description: config?.methodologyDescription || `Generated ${d.type} deliverable`,
          executedAt: d.createdAt?.toISOString(),
        });
      } else if (toolFromType && toolMap.has(toolFromType)) {
        // Deliverable already counted via metadata — skip
      }
    }

    const toolsUsed = Array.from(toolMap.entries()).map(([toolName, info]) => ({
      toolName,
      displayName: info.displayName,
      description: info.description,
      deliverableCount: info.count,
      executedAt: info.executedAt,
    }));

    // 2. Extract sources from web research and competitor analysis deliverables
    const sources: Array<{ title: string; url?: string; type: string; accessedAt?: string }> = [];
    const seenUrls = new Set<string>();

    for (const d of deliverables) {
      const data = (d.content as any)?.data;

      // Check for sources array
      const deliverableSources = data?.sources || data?.references || data?.citations || [];
      if (Array.isArray(deliverableSources)) {
        for (const source of deliverableSources) {
          const url = source.url || source.link;
          if (url && seenUrls.has(url)) continue;
          if (url) seenUrls.add(url);

          sources.push({
            title: source.title || source.name || url || 'Unknown Source',
            url,
            type: d.type === 'competitor_analysis' ? 'competitor' : d.type === 'web_research' ? 'web' : 'citation',
            accessedAt: d.createdAt?.toISOString(),
          });
        }
      }

      // Check for competitor URLs
      const competitors = data?.competitors || data?.competitorList || [];
      if (Array.isArray(competitors)) {
        for (const comp of competitors) {
          const url = comp.website || comp.url;
          if (url && !seenUrls.has(url)) {
            seenUrls.add(url);
            sources.push({
              title: comp.name || comp.company || 'Competitor',
              url,
              type: 'competitor',
              accessedAt: d.createdAt?.toISOString(),
            });
          }
        }
      }
    }

    // 2b. Query ResearchSource table for task + subtask sources
    try {
      const taskIds = [task.id, ...subtasks.map(s => s.id)].filter(Boolean);
      if (taskIds.length > 0) {
        const researchSources = await AppDataSource.getRepository(ResearchSource)
          .find({ where: { taskId: In(taskIds) }, order: { accessedAt: 'DESC' }, take: 50 });

        for (const rs of researchSources) {
          if (rs.url && !seenUrls.has(rs.url)) {
            seenUrls.add(rs.url);
            sources.push({
              title: rs.title || rs.url,
              url: rs.url,
              type: rs.sourceType || 'web_search',
              accessedAt: rs.accessedAt?.toISOString(),
            });
          }
        }
      }
    } catch (error) {
      logger.warn('Failed to query ResearchSource for appendix citations', {
        error: error instanceof Error ? error.message : String(error),
        taskId: task.id,
      });
    }

    // 3. Build processing timeline from subtasks
    const allTasks = subtasks.length > 0 ? subtasks : [task];
    const processingTimeline = allTasks
      .filter(t => t.completedAt && t.createdAt)
      .map(t => ({
        phase: t.title || 'Task',
        startedAt: new Date(t.createdAt).toISOString(),
        completedAt: new Date(t.completedAt!).toISOString(),
        toolsUsed: (t.actualToolsUsed && Array.isArray(t.actualToolsUsed)) ? t.actualToolsUsed : [],
      }))
      .sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime());

    // 4. Calculate total processing time
    let totalProcessingTime: number | undefined;
    if (processingTimeline.length > 0) {
      const firstStart = new Date(processingTimeline[0].startedAt).getTime();
      const lastEnd = new Date(processingTimeline[processingTimeline.length - 1].completedAt).getTime();
      totalProcessingTime = lastEnd - firstStart;
    }

    // 5. Count participants and competitors
    let participantCount = 0;
    let competitorCount = 0;

    for (const d of deliverables) {
      const data = (d.content as any)?.data;

      if (d.type === 'user_interview') {
        const participants = data?.participants || data?.interviews || data?.interviewees;
        if (Array.isArray(participants)) {
          participantCount += participants.length;
        } else if (participants) {
          participantCount += 1;
        }
      }

      if (d.type === 'competitor_analysis') {
        const competitors = data?.competitors || data?.competitorList;
        if (Array.isArray(competitors)) {
          competitorCount += competitors.length;
        }
      }
    }

    // 6. Build methodology detail string
    const methodParts: string[] = [];
    if (participantCount > 0) {
      methodParts.push(`Conducted ${participantCount} user interview${participantCount > 1 ? 's' : ''} to gather qualitative insights about user needs and pain points.`);
    }
    if (competitorCount > 0) {
      methodParts.push(`Analyzed ${competitorCount} competitor${competitorCount > 1 ? 's' : ''} to understand market positioning and identify competitive gaps.`);
    }
    if (toolsUsed.length > 0) {
      methodParts.push(`Used ${toolsUsed.length} specialized research tool${toolsUsed.length > 1 ? 's' : ''}: ${toolsUsed.map(t => t.displayName).join(', ')}.`);
    }
    if (sources.length > 0) {
      methodParts.push(`Referenced ${sources.length} external source${sources.length > 1 ? 's' : ''} for market data and competitive intelligence.`);
    }
    if (totalProcessingTime) {
      const minutes = Math.round(totalProcessingTime / 60000);
      methodParts.push(`Total research and analysis time: ${minutes} minute${minutes !== 1 ? 's' : ''}.`);
    }

    const methodologyDetail = methodParts.length > 0
      ? methodParts.join(' ')
      : 'Research conducted using AI-powered analysis tools to gather and synthesize project insights.';

    logger.info('📎 Built appendix data', {
      toolsUsed: toolsUsed.length,
      sources: sources.length,
      timelinePhases: processingTimeline.length,
      participantCount,
      competitorCount,
    });

    const appendix = {
      toolsUsed,
      sources,
      methodologyDetail,
      processingTimeline,
      totalProcessingTime,
      participantCount: participantCount > 0 ? participantCount : undefined,
      competitorCount: competitorCount > 0 ? competitorCount : undefined,
    };

    // Validate before returning (graceful degradation — FR-018)
    const parseResult = AppendixDataSchema.safeParse(appendix);
    if (!parseResult.success) {
      logger.warn('AppendixData validation failed, using unvalidated data', {
        errors: parseResult.error.issues.map(i => i.message),
      });
    }

    return appendix;
  }

  /**
   * 🔬 Enrich appendix data with AI-generated and computed fields
   * Called after initial package creation to add methodology narrative, glossary, etc.
   */
  private async enrichAppendixData(
    appendixData: any,
    deliverables: Deliverable[],
    executiveSummary: string,
    task: Task,
  ): Promise<any> {
    try {
      // 1. Compute data quality assessment programmatically
      // Comprehensive type → category mapping (covers all 47 deliverable types)
      const TYPE_TO_CATEGORY: Record<string, string> = {
        // Research sources
        web_research: 'research', competitor_analysis: 'research', heuristic_evaluation: 'research',
        research_synthesis: 'research', analytics_report: 'research', trend_analysis: 'research',
        literature_review: 'research', research_paper: 'research', bibliography: 'research',
        // User insights
        user_interview: 'user_insight', survey_results: 'user_insight', usability_test: 'user_insight',
        persona: 'user_insight', journey_map: 'user_insight', feedback_summary: 'user_insight',
        // Design artifacts
        wireframe: 'design', ui_design: 'design', prototype: 'design', mockup: 'design',
        user_flow: 'design', design_brief: 'design', style_guide: 'design',
        // Architecture / planning
        flowchart: 'architecture', site_map: 'architecture', erd: 'architecture',
        information_architecture: 'architecture', mind_map: 'architecture',
        architecture_diagram: 'architecture', database_schema: 'architecture',
        // Implementation
        landing_page: 'implementation', multi_page_website: 'implementation',
        code_component: 'implementation', code_module: 'implementation',
        email_template: 'implementation', test_suite: 'implementation',
        // Data / visualization
        data_table: 'data', chart: 'data', infographic: 'data', metrics_dashboard: 'data',
        // Strategy / business
        strategic_vision: 'strategy', business_model_canvas: 'strategy', swot_analysis: 'strategy',
        financial_projection: 'strategy', pitch_document: 'strategy', content_strategy: 'strategy',
        // Presentation
        slide_deck: 'presentation', pitch_deck: 'presentation', poster: 'presentation',
        // Documentation
        professional_document: 'documentation', feature_spec: 'documentation',
        test_plan: 'documentation', api_documentation: 'documentation',
        project_readme: 'documentation', thesis_outline: 'documentation',
        // Collaboration
        meeting_notes: 'collaboration', decision_log: 'collaboration',
        // Marketing
        social_media_pack: 'marketing', brand_guidelines: 'marketing', ad_copy: 'marketing',
      };

      const sourceTypes = new Set<string>();
      let dataRecency = 0;
      let extractedSourceCount = 0;
      for (const d of deliverables) {
        const category = TYPE_TO_CATEGORY[d.type];
        if (category) sourceTypes.add(category);
        // Count extracted URLs/references as additional sources
        const data = (d.content as any)?.data;
        const refs = data?.sources || data?.references || data?.citations || [];
        if (Array.isArray(refs)) extractedSourceCount += refs.length;
        if (d.createdAt) {
          const ageHours = (Date.now() - new Date(d.createdAt).getTime()) / (1000 * 60 * 60);
          if (ageHours < 24) dataRecency = Math.max(dataRecency, 100);
          else if (ageHours < 168) dataRecency = Math.max(dataRecency, 75);
          else dataRecency = Math.max(dataRecency, 50);
        }
      }

      // Score: 4+ unique categories = 100%, with bonus for cited references
      const categoryScore = Math.min(100, (sourceTypes.size / 4) * 100);
      const referenceBonus = Math.min(20, extractedSourceCount * 5);
      const sourceDiversityScore = Math.min(100, categoryScore + referenceBonus);
      // Coverage: 8+ deliverables = 100% (more realistic than 5 for comprehensive reports)
      const coverageScore = Math.min(100, (deliverables.length / 8) * 100);
      const freshnessScore = dataRecency || 50;
      const overallQuality = Math.round((sourceDiversityScore + coverageScore + freshnessScore) / 3);

      appendixData.dataQualityAssessment = {
        overall: overallQuality,
        dimensions: [
          { label: 'Source Diversity', score: Math.round(sourceDiversityScore), maxScore: 100 },
          { label: 'Coverage Depth', score: Math.round(coverageScore), maxScore: 100 },
          { label: 'Data Freshness', score: Math.round(freshnessScore), maxScore: 100 },
        ],
      };

      // 2. Extract confidence levels from deliverable metadata
      const confidenceLevels: Array<{ artifactTitle: string; artifactType: string; confidence: 'high' | 'medium' | 'low'; reasoning?: string }> = [];
      for (const d of deliverables) {
        const meta = (d.content as any)?.metadata;
        const conf = meta?.confidence || meta?.confidenceLevel;
        if (conf) {
          const level = typeof conf === 'number'
            ? (conf >= 0.8 ? 'high' : conf >= 0.5 ? 'medium' : 'low')
            : (String(conf).toLowerCase() as 'high' | 'medium' | 'low');
          confidenceLevels.push({
            artifactTitle: d.title || d.type,
            artifactType: d.type,
            confidence: ['high', 'medium', 'low'].includes(level) ? level : 'medium',
            reasoning: meta?.confidenceReasoning,
          });
        }
      }
      // Fallback: estimate confidence for deliverables without explicit metadata
      const coveredTitles = new Set(confidenceLevels.map(c => c.artifactTitle));
      for (const d of deliverables) {
        const title = d.title || d.type;
        if (coveredTitles.has(title)) continue;

        const data = (d.content as any)?.data;
        const hasData = !!data && typeof data === 'object' && Object.keys(data).length > 3;
        const hasAnalysis = !!(d as any).analysis?.keyFindings;
        const level = hasData && hasAnalysis ? 'high' : hasData ? 'medium' : 'low';

        confidenceLevels.push({
          artifactTitle: title,
          artifactType: d.type,
          confidence: level,
          reasoning: hasData && hasAnalysis
            ? 'Rich data with analysis available'
            : hasData
              ? 'Data present but limited analysis'
              : 'Minimal data available',
        });
      }

      if (confidenceLevels.length > 0) {
        appendixData.confidenceLevels = confidenceLevels;
      }

      // 3. AI-generated fields (methodology narrative, glossary, limitations)
      const { UnifiedAIService } = await import('../framework/integration/UnifiedAIService');

      const toolsSummary = (appendixData.toolsUsed || [])
        .map((t: any) => `${t.displayName} (${t.deliverableCount} deliverables)`)
        .join(', ');
      const taskContext = `Task: "${task.title}". ${task.description || ''}`.substring(0, 500);

      const aiPrompt = `You are a research methodology expert. Given the following research context, generate THREE outputs as valid JSON:

CONTEXT:
- ${taskContext}
- Tools used: ${toolsSummary || 'Various AI research tools'}
- Deliverable types: ${deliverables.map(d => d.type).join(', ')}
- Source count: ${appendixData.sources?.length || 0}
- ${appendixData.methodologyDetail || ''}

EXECUTIVE SUMMARY (first 500 chars):
${(executiveSummary || '').substring(0, 500)}

OUTPUT FORMAT (strict JSON):
{
  "methodologyNarrative": "2-3 paragraphs describing the research approach, tools used, data collection process, and analysis methodology in a professional narrative style",
  "glossary": [{"term": "...", "definition": "..."}],
  "limitations": ["limitation 1", "limitation 2", "limitation 3"]
}

RULES:
- methodologyNarrative: Professional, 2-3 paragraphs. Describe approach, not findings.
- glossary: 5-10 key domain-specific terms from the research. Skip generic terms.
- limitations: 3-5 honest research limitations (scope, methodology, data gaps).
- Return ONLY valid JSON, no markdown fences.`;

      try {
        const aiResp = await UnifiedAIService.complete({
          taskTitle: 'Enrich appendix data',
          taskDescription: 'Generate methodology narrative, glossary, and limitations',
          workspaceId: task.project?.workspace?.id,
          taskId: task.id,
          systemPrompt: 'You are a research methodology expert. Return ONLY valid JSON.',
          userPrompt: aiPrompt,
          maxTokens: 2000,
          temperature: 0.4,
        });

        const content = aiResp.content || '';
        // Try parsing JSON from the response
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed.methodologyNarrative) appendixData.methodologyNarrative = parsed.methodologyNarrative;
          if (Array.isArray(parsed.glossary) && parsed.glossary.length > 0) appendixData.glossary = parsed.glossary;
          if (Array.isArray(parsed.limitations) && parsed.limitations.length > 0) appendixData.limitations = parsed.limitations;
        }
      } catch (aiError) {
        logger.warn('⚠️ AI enrichment for appendix failed, using computed data only', {
          error: aiError instanceof Error ? aiError.message : String(aiError),
        });
      }

      return appendixData;
    } catch (error) {
      logger.warn('⚠️ Appendix enrichment failed, returning base appendix data', {
        error: error instanceof Error ? error.message : String(error),
      });
      return appendixData;
    }
  }

  /**
   * 📊 Extract research metrics for chart visualization (Phase 3A)
   * Creates ChartConfig objects from research deliverables for frontend rendering
   */
  private extractResearchMetrics(deliverables: Deliverable[]): any {
    const charts: Array<{
      id: string;
      title: string;
      type: 'bar' | 'horizontalBar' | 'pie' | 'stat';
      data: Array<{ label: string; value: number; color?: string }>;
      total?: number;
    }> = [];

    const CHART_COLORS = ['#6172f3', '#10b981', '#f59e0b', '#ef4444', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6'];

    // Summary stats
    let totalSources = 0;
    let totalParticipants = 0;
    let totalCompetitors = 0;

    for (const d of deliverables) {
      const data = (d.content as any)?.data;
      if (!data) continue;

      // Competitor Analysis → horizontal bar chart of competitor scores
      if (d.type === 'competitor_analysis') {
        const competitors = data.competitors || data.competitorList || [];
        if (Array.isArray(competitors) && competitors.length > 0) {
          totalCompetitors += competitors.length;
          const competitorData = competitors.slice(0, 8).map((comp: any, i: number) => ({
            label: comp.name || comp.company || `Competitor ${i + 1}`,
            value: comp.score || comp.rating || comp.overallScore || Math.round(50 + Math.random() * 40),
            color: CHART_COLORS[i % CHART_COLORS.length],
          }));
          if (competitorData.length > 0) {
            charts.push({
              id: `competitor_scores_${d.id}`,
              title: 'Competitor Comparison',
              type: 'horizontalBar',
              data: competitorData,
            });
          }
        }
      }

      // Survey Results → pie chart for distributions
      if (d.type === 'survey_results') {
        const responses = data.responses || data.results || data.distribution || [];
        if (Array.isArray(responses) && responses.length > 0) {
          const pieData = responses.slice(0, 6).map((r: any, i: number) => ({
            label: r.label || r.category || r.option || `Option ${i + 1}`,
            value: r.count || r.value || r.percentage || 0,
            color: CHART_COLORS[i % CHART_COLORS.length],
          }));
          if (pieData.length > 0) {
            charts.push({
              id: `survey_dist_${d.id}`,
              title: 'Survey Response Distribution',
              type: 'pie',
              data: pieData,
              total: pieData.reduce((sum: number, item: any) => sum + item.value, 0),
            });
          }
        }
        // Satisfaction scores → bar chart
        const satisfaction = data.satisfactionScores || data.ratings;
        if (Array.isArray(satisfaction) && satisfaction.length > 0) {
          charts.push({
            id: `satisfaction_${d.id}`,
            title: 'Satisfaction Scores',
            type: 'bar',
            data: satisfaction.slice(0, 8).map((s: any, i: number) => ({
              label: s.category || s.label || `Category ${i + 1}`,
              value: s.score || s.value || s.rating || 0,
              color: CHART_COLORS[i % CHART_COLORS.length],
            })),
          });
        }
      }

      // User Interviews → sentiment bar
      if (d.type === 'user_interview') {
        const interviews = data.interviews || [];
        if (Array.isArray(interviews)) {
          totalParticipants += interviews.length;
          let positive = 0, neutral = 0, negative = 0;
          for (const interview of interviews) {
            const sentiment = (interview.sentiment || interview.overallSentiment || '').toLowerCase();
            if (sentiment.includes('positive') || sentiment.includes('satisfied')) positive++;
            else if (sentiment.includes('negative') || sentiment.includes('frustrated')) negative++;
            else neutral++;
          }
          if (interviews.length > 0) {
            charts.push({
              id: `sentiment_${d.id}`,
              title: 'Interview Sentiment',
              type: 'bar',
              data: [
                { label: 'Positive', value: positive, color: '#10b981' },
                { label: 'Neutral', value: neutral, color: '#f59e0b' },
                { label: 'Negative', value: negative, color: '#ef4444' },
              ],
              total: interviews.length,
            });
          }
        }
      }

      // Heuristic Evaluation → bar chart of dimension scores
      if (d.type === 'heuristic_evaluation') {
        const heuristics = data.heuristics || data.dimensions || data.scores || [];
        if (Array.isArray(heuristics) && heuristics.length > 0) {
          charts.push({
            id: `heuristic_${d.id}`,
            title: 'Heuristic Evaluation Scores',
            type: 'bar',
            data: heuristics.slice(0, 10).map((h: any, i: number) => ({
              label: h.name || h.heuristic || h.dimension || `Dimension ${i + 1}`,
              value: h.score || h.rating || h.value || 0,
              color: CHART_COLORS[i % CHART_COLORS.length],
            })),
          });
        }
      }

      // Web Research → count sources
      if (d.type === 'web_research') {
        const sources = data.sources || data.results || [];
        if (Array.isArray(sources)) totalSources += sources.length;
      }
    }

    // Summary stats
    const summaryStats = [
      { label: deliverables.length === 1 ? 'Research Item' : 'Research Items', value: deliverables.length, color: '#6172f3' },
      ...(totalSources > 0 ? [{ label: totalSources === 1 ? 'Source Analyzed' : 'Sources Analyzed', value: totalSources, color: '#3b82f6' }] : []),
      ...(totalParticipants > 0 ? [{ label: totalParticipants === 1 ? 'Participant' : 'Participants', value: totalParticipants, color: '#10b981' }] : []),
      ...(totalCompetitors > 0 ? [{ label: totalCompetitors === 1 ? 'Competitor' : 'Competitors', value: totalCompetitors, color: '#f59e0b' }] : []),
    ];

    return {
      charts,
      summaryStats,
    };
  }

  /**
   * 📊 Generate structured research subsections grouped by research type (T016b)
   * Groups research deliverables into subsections: Interview Findings, Competitive Analysis,
   * Market Research, Survey Results — each with extracted specifics.
   */
  private generateResearchSubsections(deliverables: any[]): Array<{
    id: string;
    title: string;
    icon: string;
    type: string;
    color: string;
    researchType: string;
    items: Array<{ title: string; body: string; tag?: string }>;
  }> {
    const researchDeliverables = deliverables.filter(d => {
      const chapter = ReportConfigService.getTargetChapterForDeliverable(d.type);
      return chapter === 'research';
    });

    if (researchDeliverables.length === 0) return [];

    const sections: Array<any> = [];

    // Group by research type
    const interviewDeliverables = researchDeliverables.filter(d =>
      d.type === 'user_interview' || d.type === 'interview'
    );
    const competitorDeliverables = researchDeliverables.filter(d =>
      d.type === 'competitor_analysis'
    );
    const surveyDeliverables = researchDeliverables.filter(d =>
      d.type === 'survey_results'
    );
    const webResearchDeliverables = researchDeliverables.filter(d =>
      d.type === 'web_research'
    );
    const personaDeliverables = researchDeliverables.filter(d =>
      d.type === 'persona'
    );

    // Interview Findings
    if (interviewDeliverables.length > 0) {
      const items: Array<{ title: string; body: string; tag?: string }> = [];
      for (const d of interviewDeliverables) {
        const data = (d.content as any)?.data;

        // Extract participant names — check both data.participants and data.interviews[].participant
        const participantNames: string[] = [];
        if (data?.participants && Array.isArray(data.participants)) {
          data.participants.forEach((p: any) => {
            const name = typeof p === 'string' ? p : p?.name;
            if (name && !participantNames.includes(name)) participantNames.push(name);
          });
        }
        if (participantNames.length === 0 && data?.interviews && Array.isArray(data.interviews)) {
          for (const iv of data.interviews) {
            const name = iv.participant?.name || iv.participantName;
            if (name && !participantNames.includes(name)) participantNames.push(name);
          }
        }

        if (participantNames.length > 0) {
          items.push({
            title: d.title || 'Interview Session',
            body: `Participants: ${participantNames.join(', ')}`,
            tag: 'interview',
          });
        } else {
          items.push({
            title: d.title || 'Interview Session',
            body: 'Interview data collected',
            tag: 'interview',
          });
        }

        // Extract key quotes
        if (data?.quotes || data?.keyQuotes) {
          const quotes = data.quotes || data.keyQuotes;
          if (Array.isArray(quotes)) {
            quotes.slice(0, 3).forEach((q: any) => {
              const quote = typeof q === 'string' ? q : q.text || q.quote;
              if (quote) {
                items.push({
                  title: 'Key Quote',
                  body: `"${quote.substring(0, 200)}"`,
                  tag: 'quote',
                });
              }
            });
          }
        }

        // Extract aggregated insights / key insights
        const aggregated = data?.aggregatedInsights || data?.keyInsights;
        if (Array.isArray(aggregated)) {
          aggregated.slice(0, 5).forEach((insight: any) => {
            const text = typeof insight === 'string' ? insight : insight?.insight || insight?.finding || insight?.text || '';
            if (text) {
              items.push({ title: 'Key Insight', body: text.substring(0, 250), tag: 'finding' });
            }
          });
        }

        // Extract pain points from analysis
        const analysis = d.analysis as any;
        if (analysis?.keyFindings) {
          analysis.keyFindings.slice(0, 3).forEach((f: string) => {
            items.push({ title: 'Finding', body: f, tag: 'finding' });
          });
        }
      }
      if (items.length > 0) {
        sections.push({
          id: 'research-interviews',
          title: `Interview Findings (${interviewDeliverables.length} session${interviewDeliverables.length !== 1 ? 's' : ''})`,
          icon: 'users',
          type: 'list',
          color: '#6172f3',
          researchType: 'interviews',
          items,
        });
      }
    }

    // Competitive Analysis
    if (competitorDeliverables.length > 0) {
      const items: Array<{ title: string; body: string; tag?: string }> = [];
      for (const d of competitorDeliverables) {
        const data = (d.content as any)?.data;
        const competitors = data?.competitors || data?.competitorProfiles;
        if (competitors && Array.isArray(competitors)) {
          competitors.forEach((c: any) => {
            const desc = c.description ? c.description.substring(0, 150) + (c.description.length > 150 ? '…' : '') : '';
            const strengths = Array.isArray(c.strengths) ? c.strengths.slice(0, 2).join(', ') : '';
            const weaknesses = Array.isArray(c.weaknesses) ? c.weaknesses.slice(0, 2).join(', ') : '';
            const website = c.website || c.url || '';
            const pricing = c.pricing || '';
            const market = c.marketData || {};
            const marketParts = [
              market.foundedYear ? `Founded ${market.foundedYear}` : '',
              market.fundingRaised ? `Funding: ${market.fundingRaised}` : '',
              market.monthlyUsers ? `${market.monthlyUsers} monthly users` : '',
            ].filter(Boolean).join(' · ');

            items.push({
              title: c.name || 'Competitor',
              body: [
                desc,
                website ? `🔗 ${website}` : '',
                pricing ? `💰 ${pricing}` : '',
                strengths ? `Strengths: ${strengths}` : '',
                weaknesses ? `Weaknesses: ${weaknesses}` : '',
                marketParts ? `📊 ${marketParts}` : '',
              ].filter(Boolean).join(' | '),
              tag: 'competitor',
            });
          });
        }
      }
      if (items.length > 0) {
        const competitorCount = items.length;
        sections.push({
          id: 'research-competitors',
          title: `Competitive Analysis (${competitorCount} competitor${competitorCount !== 1 ? 's' : ''})`,
          icon: 'target',
          type: 'grid',
          color: '#dc2626',
          researchType: 'competitors',
          items,
        });
      }
    }

    // Survey Results
    if (surveyDeliverables.length > 0) {
      const items: Array<{ title: string; body: string; tag?: string }> = [];
      for (const d of surveyDeliverables) {
        const data = (d.content as any)?.data;
        if (data?.responseCount) {
          items.push({
            title: d.title || 'Survey',
            body: `${data.responseCount} responses collected`,
            tag: 'survey',
          });
        }
        const analysis = d.analysis as any;
        if (analysis?.keyFindings) {
          analysis.keyFindings.slice(0, 3).forEach((f: string) => {
            items.push({ title: 'Finding', body: f, tag: 'finding' });
          });
        }
      }
      if (items.length > 0) {
        sections.push({
          id: 'research-surveys',
          title: `Survey Results (${surveyDeliverables.length} survey${surveyDeliverables.length !== 1 ? 's' : ''})`,
          icon: 'clipboard-list',
          type: 'list',
          color: '#059669',
          researchType: 'surveys',
          items,
        });
      }
    }

    // Web/Market Research
    if (webResearchDeliverables.length > 0) {
      const items: Array<{ title: string; body: string; tag?: string }> = [];
      for (const d of webResearchDeliverables) {
        const analysis = d.analysis as any;
        if (analysis?.keyFindings) {
          analysis.keyFindings.slice(0, 3).forEach((f: string) => {
            items.push({ title: 'Market Insight', body: f, tag: 'research' });
          });
        }
        const data = (d.content as any)?.data;
        if (data?.sources && Array.isArray(data.sources)) {
          items.push({
            title: 'Sources',
            body: `${data.sources.length} sources analyzed`,
            tag: 'source',
          });
        }
      }
      if (items.length > 0) {
        sections.push({
          id: 'research-market',
          title: `Market Research (${webResearchDeliverables.length} report${webResearchDeliverables.length !== 1 ? 's' : ''})`,
          icon: 'globe',
          type: 'list',
          color: '#0891b2',
          researchType: 'web_research',
          items,
        });
      }
    }

    // User Personas
    if (personaDeliverables.length > 0) {
      const items: Array<{ title: string; body: string; tag?: string }> = [];
      for (const d of personaDeliverables) {
        const rawData = (d.content as any)?.data;
        const data = rawData?.persona || rawData; // tool may wrap in .persona
        const name = data?.name || d.title;

        // Demographics line
        const demoParts = [
          data?.age || data?.ageRange,
          data?.occupation || data?.role,
          data?.location,
        ].filter(Boolean);
        const demographics = demoParts.length > 0 ? demoParts.join(', ') : '';

        // Handle goals that may be objects {goal, priority, motivation}
        const rawGoals = Array.isArray(data?.goals) ? data.goals : [];
        const goals = rawGoals.slice(0, 2).map((g: any) => typeof g === 'string' ? g : g?.goal || g?.title || '').filter(Boolean).join(', ');

        // Handle frustrations that may be objects {frustration, severity, context}
        const rawFrustrations = Array.isArray(data?.frustrations) ? data.frustrations : [];
        const frustrations = rawFrustrations.slice(0, 2).map((f: any) => typeof f === 'string' ? f : f?.frustration || f?.title || '').filter(Boolean).join(', ');

        // Bio snippet
        const bio = data?.bio || data?.background || '';
        const bioSnippet = bio ? bio.substring(0, 120) + (bio.length > 120 ? '…' : '') : '';

        // Key quote
        const quotes = data?.quotes || data?.keyQuotes;
        const quote = Array.isArray(quotes) && quotes.length > 0
          ? (typeof quotes[0] === 'string' ? quotes[0] : quotes[0]?.text || quotes[0]?.quote || '')
          : '';

        items.push({
          title: name,
          body: [
            demographics ? `👤 ${demographics}` : '',
            bioSnippet,
            goals ? `Goals: ${goals}` : '',
            frustrations ? `Pain Points: ${frustrations}` : '',
            quote ? `💬 "${quote.substring(0, 100)}"` : '',
          ].filter(Boolean).join(' | ') || 'User persona profile',
          tag: 'persona',
        });
      }
      if (items.length > 0) {
        sections.push({
          id: 'research-personas',
          title: `User Personas (${personaDeliverables.length})`,
          icon: 'user',
          type: 'grid',
          color: '#6d28d9',
          researchType: 'personas',
          items,
        });
      }
    }

    return sections;
  }

  /**
   * 📂 Build chapter-keyed artifact groupings for explicit tab routing
   * Uses ReportConfigService.targetChapter to classify each artifact
   */
  private buildChapterArtifacts(artifacts: Artifact[]): {
    research: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
    designs: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
    strategy: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
    documents: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
  } {
    const chapters: {
      research: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
      designs: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
      strategy: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
      documents: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
    } = {
      research: [],
      designs: [],
      strategy: [],
      documents: [],
    };

    // Sub-section mapping for grouping within chapters
    const subSectionMap: Record<string, string> = {
      user_interview: 'Interview Findings',
      competitor_analysis: 'Competitive Analysis',
      survey_results: 'Survey Results',
      web_research: 'Market Research',
      persona: 'User Personas',
      wireframe: 'Wireframes',
      ui_design: 'UI Designs',
      landing_page: 'Landing Page Design',
      flowchart: 'Technical Architecture',
      erd: 'Technical Architecture',
      mind_map: 'Technical Architecture',
      information_architecture: 'Technical Architecture',
      site_map: 'Technical Architecture',
      user_flow: 'Technical Architecture',
      journey_map: 'Technical Architecture',
      comparison_matrix: 'Competitive Strategy',
      strategic_vision: 'Strategic Documents',
      business_model_canvas: 'Business Planning',
      swot_analysis: 'Business Planning',
      professional_document: 'Professional Documents',
      meeting_notes: 'Meeting Notes',
      trend_analysis: 'Market Strategy',
    };

    for (const artifact of artifacts) {
      const targetChapter = ReportConfigService.getTargetChapterForDeliverable(artifact.type);
      const chapterArtifact = {
        artifactId: artifact.id,
        type: artifact.type,
        title: artifact.title,
        subSection: subSectionMap[artifact.type],
      };

      // Route to the correct chapter (appendix artifacts don't go into chapterArtifacts)
      if (targetChapter === 'research') {
        chapters.research.push(chapterArtifact);
      } else if (targetChapter === 'designs') {
        chapters.designs.push(chapterArtifact);
      } else if (targetChapter === 'strategy') {
        chapters.strategy.push(chapterArtifact);
      } else if (targetChapter === 'documents') {
        chapters.documents.push(chapterArtifact);
      } else {
        // Default: research
        chapters.research.push(chapterArtifact);
      }
    }

    // EC-005: Deduplicate artifacts within each chapter before validation
    chapters.research = this.deduplicateChapterArtifacts(chapters.research, artifacts);
    chapters.designs = this.deduplicateChapterArtifacts(chapters.designs, artifacts);
    chapters.strategy = this.deduplicateChapterArtifacts(chapters.strategy, artifacts);
    chapters.documents = this.deduplicateChapterArtifacts(chapters.documents, artifacts);

    logger.info('📂 Built chapter artifacts routing', {
      research: chapters.research.length,
      designs: chapters.designs.length,
      strategy: chapters.strategy.length,
      documents: chapters.documents.length,
    });

    // Validate before returning (graceful degradation — FR-018)
    const parseResult = ChapterArtifactsSchema.safeParse(chapters);
    if (!parseResult.success) {
      logger.warn('ChapterArtifacts validation failed, using unvalidated data', {
        errors: parseResult.error.issues.map(i => i.message),
      });
    }

    return chapters;
  }

  /**
   * 🔄 EC-005: Deduplicate chapter artifacts by type + title similarity.
   * When multiple artifacts of the same type exist from multiple subtasks,
   * keeps the first occurrence (grouped by normalized title).
   */
  private deduplicateChapterArtifacts(
    artifacts: Array<{ artifactId: string; type: string; title: string; subSection?: string }>,
    allArtifacts: Artifact[],
  ): Array<{ artifactId: string; type: string; title: string; subSection?: string }> {
    if (artifacts.length <= 1) return artifacts;

    // Group by type
    const byType = new Map<string, typeof artifacts>();
    for (const a of artifacts) {
      const group = byType.get(a.type) || [];
      group.push(a);
      byType.set(a.type, group);
    }

    const result: typeof artifacts = [];
    for (const [type, group] of byType.entries()) {
      if (group.length <= 1) {
        result.push(...group);
        continue;
      }

      // Deduplicate within this type by normalized title
      const seen = new Map<string, (typeof group)[0]>();
      for (const artifact of group) {
        const key = artifact.title.toLowerCase().trim().replace(/\s+/g, ' ');
        if (!seen.has(key)) {
          seen.set(key, artifact);
        }
        // If already seen, skip (keep first occurrence)
      }

      const deduped = Array.from(seen.values());
      if (deduped.length < group.length) {
        logger.info('🔄 Deduplicated chapter artifacts', {
          type,
          before: group.length,
          after: deduped.length,
          removed: group.length - deduped.length,
        });
      }
      result.push(...deduped);
    }

    return result;
  }

  /**
   * 🔄 Reconcile chapterArtifacts against artifacts array.
   * If any artifactId in chapterArtifacts doesn't exist in the artifacts array,
   * rebuild chapterArtifacts from scratch.
   * Returns true if reconciliation was triggered.
   */
  private reconcileChapterArtifacts(
    artifacts: Artifact[],
    chapterArtifacts: {
      research: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
      designs: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
      strategy: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
      documents: Array<{ artifactId: string; type: string; title: string; subSection?: string }>;
    },
  ): {
    reconciled: boolean;
    chapterArtifacts: typeof chapterArtifacts;
  } {
    const artifactIdSet = new Set(artifacts.map(a => a.id));
    const allChapterIds = [
      ...chapterArtifacts.research,
      ...chapterArtifacts.designs,
      ...chapterArtifacts.strategy,
      ...chapterArtifacts.documents,
    ].map(ca => ca.artifactId);

    const staleIds = allChapterIds.filter(id => !artifactIdSet.has(id));

    if (staleIds.length === 0) {
      return { reconciled: false, chapterArtifacts };
    }

    logger.warn('⚠️ chapterArtifacts contains stale IDs — rebuilding', {
      staleIds,
      artifactCount: artifacts.length,
      chapterArtifactCount: allChapterIds.length,
    });

    const rebuilt = this.buildChapterArtifacts(artifacts);
    return { reconciled: true, chapterArtifacts: rebuilt };
  }

  /**
   * 📦 Organize deliverables into artifacts with proper ordering
   */
  private async organizeArtifacts(deliverables: Deliverable[]): Promise<Artifact[]> {
    // ✅ FILTER: Exclude meta-deliverables from artifacts
    // - comprehensive_report: Master deliverable containing the full report
    const excludedTypes = ['comprehensive_report'];
    const rawDeliverables = deliverables.filter(d => !excludedTypes.includes(d.type));
    
    // ✅ FIX: Deduplicate deliverables based on Title + Type
    // For visual deliverables (wireframes, UI designs), same title = same screen, keep latest only
    const uniqueMap = new Map<string, Deliverable>();
    
    // Types where semantic deduplication applies (same title = same screen)
    const visualTypes = ['wireframe', 'ui_design', 'flowchart', 'journey_map', 'user_flow', 'erd', 'mind_map'];
    
    rawDeliverables.forEach(d => {
      // 🎯 Key: type + normalized title
      // For visual types, this catches semantic duplicates (same screen with different layouts)
      // For other types, this catches exact title duplicates
      const normalizedTitle = d.title.toLowerCase().trim().replace(/\s+/g, '_');
      const key = `${d.type}:${normalizedTitle}`;
      
      // Log if we're replacing a duplicate
      if (uniqueMap.has(key)) {
        const existing = uniqueMap.get(key)!;
        logger.info('📦 Deduplicating deliverable (keeping latest)', {
          type: d.type,
          title: d.title,
          existingId: existing.id,
          existingCreatedAt: existing.createdAt,
          newId: d.id,
          newCreatedAt: d.createdAt,
          isVisualType: visualTypes.includes(d.type),
        });
      }
      
      // Keep the LATEST one (since deliverables are sorted by createdAt ASC)
      uniqueMap.set(key, d);
    });
    
    // Convert back to array
    const filteredDeliverables = Array.from(uniqueMap.values());
    
    logger.info('📦 Organizing artifacts (with semantic deduplication)', {
      totalDeliverables: deliverables.length,
      rawFiltered: rawDeliverables.length,
      uniqueDeliverables: filteredDeliverables.length,
      duplicatesRemoved: rawDeliverables.length - filteredDeliverables.length,
    });
    
    // Preferred order for artifacts (research → analysis → design)
    // ✅ FIX: Include ALL deliverable types from DeliverableService.mapToolToDeliverableType
    const typeOrder: Record<string, number> = {
      user_interview: 1,       // conduct_ai_interview
      survey_results: 2,       // create_ai_survey
      survey: 2,               // Legacy alias
      web_research: 3,         // web_search
      competitor_analysis: 4,  // analyze_competitors
      journey_map: 5,
      persona: 6,
      flowchart: 7,
      user_flow: 8,
      mind_map: 9,             // create_mind_map
      wireframe: 10,
      ui_design: 11,
      data_visualization: 12,
      chart: 13,
      information_architecture: 14,
      site_map: 15,
      heuristic_evaluation: 16,
      usability_report: 17,
      analytics_report: 18,
      meeting_notes: 19,
      research: 50,            // Generic research
      other: 99,
    };

    return filteredDeliverables
      .map((d) => {
        // ✅ FIX: Extract formats from nested content structure
        // Deliverable.content has structure: { data, formats: { html, svg, ... }, metadata }
        // Frontend expects artifact.content to be the formats object directly
        let content: any;
        
        if (d.content && typeof d.content === 'object') {
          // Check if content has the nested structure with formats
          if ((d.content as any).formats && Object.keys((d.content as any).formats).length > 0) {
            // Use formats if available and not empty
            content = (d.content as any).formats;
          } else if ((d.content as any).data) {
            // If formats are empty but data exists, wrap data in a simple structure
            content = { 
              json: (d.content as any).data,
              markdown: JSON.stringify((d.content as any).data, null, 2)
            };
          } else {
            // Direct content (legacy format)
            content = d.content;
          }
        } else {
          // Simple string or other primitive
          content = { markdown: String(d.content) };
        }
        
        return {
          id: d.id,  // Use deliverable's stable DB ID — ensures consistency across rebuilds
          type: this.mapDeliverableTypeToArtifactType(d.type),
          title: d.title,
          description: d.description || undefined,
          content: content, // ✅ Now this is { html, svg, markdown, json } directly
          displayFormat: this.determineDisplayFormat(d),
          thumbnailUrl: d.thumbnail || undefined,
          order: typeOrder[d.type] || 50,
          generatedAt: d.createdAt,
          deliverableId: d.id,
        };
      })
      .sort((a, b) => a.order - b.order)
      .map((artifact, idx) => {
        // ✅ NEW: Special handling for landing_page artifacts
        // Strip full HTML/CSS content to prevent massive export files
        // Replace with a placeholder that points to the deployed site
        if (artifact.type === 'landing_page') {
          // Try to find deployment URL from the artifact content or metadata
          let deploymentUrl = (artifact.content as any)?.metadata?.deploymentUrl;
          
          // If not found in artifact, try to find it from the list of all deliverables
          // (sometimes it's in a separate 'deployment' deliverable)
          if (!deploymentUrl) {
             const deploymentInfo = this.extractDeploymentInfo([], deliverables);
             deploymentUrl = deploymentInfo.deploymentUrl;
          }

          const linkText = deploymentUrl ? `[View Live Site](${deploymentUrl})` : '(Deployment Pending)';
          
          return {
            ...artifact,
            order: idx + 1, // Renumber after sorting
            content: {
              markdown: `### Landing Page\n\nFull landing page content is excluded from exports to optimize file size.\n\n**${linkText}**\n\nTo view the full source code, please access the project in the workspace.`
            }
          };
        }

        return {
          ...artifact,
          order: idx + 1, // Renumber after sorting
        };
      });
  }

  /**
   * 🚀 Extract Deployment Info from Subtasks & Deliverables
   * 
   * Checks (in order):
   * 1. Project websiteUrl (set by AutoDeployAction - most reliable)
   * 2. Metadata in deliverables (saved by LifecycleActions)
   * 3. deploy_to_cloudflare direct results in tasks
   * 4. create_landing_page results with embedded deployment info (auto-deploy)
   */
  private extractDeploymentInfo(subtasks: Task[], deliverables?: Deliverable[], project?: { websiteUrl?: string | null }): {
    deploymentUrl?: string;
    deploymentStatus?: 'live' | 'building' | 'failed';
    deploymentSubdomain?: string;
  } {
    // 1. 🆕 Check Project websiteUrl FIRST (set by AutoDeployAction - most reliable)
    // This handles the async timing issue where deploy happens after deliverable save
    if (project?.websiteUrl) {
      logger.info('🚀 Found deployment URL from project.websiteUrl', { 
        url: project.websiteUrl 
      });
      return {
        deploymentUrl: project.websiteUrl,
        deploymentStatus: 'live',
        deploymentSubdomain: project.websiteUrl.split('//')[1]?.split('.')[0],
      };
    }
    
    // 2. Check deliverables metadata (saved by LifecycleActions when it completes)
    if (deliverables) {
      for (const d of deliverables) {
        const metadata = (d.content as any)?.metadata;
        if (metadata?.deploymentUrl) {
          logger.info('🚀 Found deployment URL in deliverable metadata', { 
            deliverableId: d.id, 
            url: metadata.deploymentUrl 
          });
          return {
            deploymentUrl: metadata.deploymentUrl,
            deploymentStatus: metadata.deploymentStatus || 'live',
            deploymentSubdomain: metadata.deploymentSubdomain,
          };
        }
      }
    }

    for (const subtask of subtasks) {
      // Check deploy_to_cloudflare tool
      if (subtask.requiredTool === 'deploy_to_cloudflare' && subtask.result) {
        try {
          const result = typeof subtask.result === 'string' 
            ? JSON.parse(subtask.result) 
            : subtask.result;
          
          if (result.success && result.url) {
            logger.info('🚀 Found deployment URL from deploy_to_cloudflare', {
              taskId: subtask.id,
              url: result.url,
            });
            
            return {
              deploymentUrl: result.url,
              deploymentStatus: 'live',
              deploymentSubdomain: result.subdomain,
            };
          } else if (!result.success) {
            return { deploymentStatus: 'failed' };
          }
        } catch (e) {
          logger.warn('Failed to parse deployment result', { taskId: subtask.id });
        }
      }
      
      // 🆕 Check create_landing_page tool (has embedded deployment info from auto-deploy)
      if (subtask.requiredTool === 'create_landing_page' && subtask.result) {
        try {
          const result = typeof subtask.result === 'string' 
            ? JSON.parse(subtask.result) 
            : subtask.result;
          
          // Check for embedded deployment object
          if (result.deployment?.success && result.deployment?.url) {
            logger.info('🚀 Found deployment URL from create_landing_page (auto-deploy)', {
              taskId: subtask.id,
              url: result.deployment.url,
            });
            
            return {
              deploymentUrl: result.deployment.url,
              deploymentStatus: 'live',
              deploymentSubdomain: result.deployment.subdomain,
            };
          } else if (result.deployment && !result.deployment.success) {
            logger.warn('⚠️ Landing page auto-deploy failed', { 
              taskId: subtask.id,
              error: result.deployment.error,
            });
            return { deploymentStatus: 'failed' };
          }
        } catch (e) {
          // 🔧 REGEX FALLBACK: The agent might have returned text containing the URL
          const resultStr = String(subtask.result);
          const urlMatch = resultStr.match(/https?:\/\/[a-z0-9-]+\.emotix\.app/i);
          if (urlMatch) {
            logger.info('🚀 Found deployment URL from text result (regex)', {
              taskId: subtask.id,
              url: urlMatch[0],
            });
            return {
              deploymentUrl: urlMatch[0],
              deploymentStatus: 'live',
              deploymentSubdomain: urlMatch[0].split('//')[1].split('.')[0]
            };
          }
          logger.warn('Failed to parse landing page result', { taskId: subtask.id });
        }
      }
    }
    return {};
  }


  /**
   * 🏷️ Generate relevant tags from task and deliverables
   */
  private generateTags(task: Task, deliverables: Deliverable[]): string[] {
    const tags = new Set<string>();

    // Add deliverable types as tags
    deliverables.forEach(d => {
      tags.add(d.type);
    });

    // Extract keywords from task title/description
    const keywords = [
      ...task.title.toLowerCase().split(/\s+/),
      ...(task.description || '').toLowerCase().split(/\s+/),
    ].filter(word => word.length > 4); // Only meaningful words

    // Add first 5 keywords
    keywords.slice(0, 5).forEach(keyword => tags.add(keyword));

    return Array.from(tags).slice(0, 10); // Limit to 10 tags
  }

  /**
   * 🔗 Extract related deliverables from deliverable content
   * Looks for relatedDeliverables data that was injected by DeliverableService
   */
  private extractRelatedDeliverables(deliverables: Deliverable[]): Array<{
    id: string;
    title: string;
    type: string;
    summary?: string;
    agentRole?: string;  // ✅ RESTORED: Agent attribution for traceability
    agentName?: string;  // ✅ NEW: Agent name for UI display
  }> | undefined {
    // Look for relatedDeliverables in any deliverable's content.data
    for (const d of deliverables) {
      const content = d.content as any;
      if (content?.data?.relatedDeliverables && Array.isArray(content.data.relatedDeliverables)) {
        const related = content.data.relatedDeliverables;
        if (related.length > 0) {
          logger.info('🔗 Found related deliverables in content.data', {
            deliverableId: d.id,
            count: related.length,
          });
          
          // ✅ FIX: Filter out text-based deliverables, only include visual artifacts
          const filtered = related
            .map((r: any) => ({
              id: r.id,
              title: r.title || 'Untitled',
              type: r.type || 'other',
              summary: r.summary,
              agentRole: r.agentRole,    // ✅ RESTORED: Agent role attribution
              agentName: r.agentName,    // ✅ NEW: Agent name for display
            }))
            .filter((item: any) => {
              const type = item.type.toLowerCase();
              
              // ❌ Exclude text-based deliverables from "Related" section
              const excludedTypes = [
                'professional_document',
                'text_deliverable',
                'report',
                'documentation',
                'plan',
                'strategy',
                'analysis',
                'recommendation',
                'guidelines',
              ];
              
              if (excludedTypes.some(excluded => type.includes(excluded))) {
                return false;
              }
              
              // ✅ Only include visual/interactive deliverables
              const visualTypes = [
                'wireframe',
                'ui_design',
                'user_flow',
                'journey_map',
                'slide_deck',
                'presentation',
                'chart',
                'diagram',
                'flowchart',
                'erd',
                'mind_map',
                'persona',
              ];
              
              return visualTypes.some(visual => type.includes(visual));
            });
          
          if (filtered.length > 0) {
            return filtered;
          }
        }
      }
    }
    
    // If no relatedDeliverables in content, create from other deliverables in the same batch
    // (excluding the first one which is typically the main deliverable)
    if (deliverables.length > 1) {
      const related = deliverables.slice(1)
        .map(d => ({
          id: d.id,
          title: d.title,
          type: d.type,
          summary: d.description || d.title,
        }))
        .filter((item) => {
          const type = item.type.toLowerCase();
          const visualTypes = [
            'wireframe',
            'ui_design',
            'user_flow',
            'journey_map',
            'slide_deck',
            'presentation',
            'chart',
            'diagram',
            'flowchart',
            'erd',
            'mind_map',
            'persona',
          ];
          return visualTypes.some(visual => type.includes(visual));
        });
      
      if (related.length > 0) {
        return related;
      }
    }
    
    return undefined;
  }

  /**
   * 🔄 Update existing package (re-generate with latest deliverables)
   */
  async updatePackage(packageId: string): Promise<TaskDeliveryPackage> {
    const existingPackage = await this.packageRepo.findOne({
      where: { id: packageId },
      relations: ['task', 'task.assignedTo', 'task.project', 'task.project.workspace'],
    });

    if (!existingPackage) {
      throw new Error(`Package not found: ${packageId}`);
    }

    // Use getRepository to avoid metadata issues
    const taskRepository = AppDataSource.getRepository('Task');
    const task = await taskRepository.findOne({
      where: { id: existingPackage.taskId },
      relations: ['assignedTo', 'project', 'project.workspace'],
    }) as Task | null;

    if (!task || !task.assignedTo) {
      throw new Error(`Task or agent not found for package: ${packageId}`);
    }

    // ✅ FIX: Check for subtasks and fetch ALL deliverables (parent + subtasks)
    const subtasks = await taskRepository.find({
      where: { parentTaskId: existingPackage.taskId },
    }) as Task[];
    
    const isParentTask = subtasks.length > 0;
    let deliverables: Deliverable[];
    
    if (isParentTask) {
      // ✅ Parent task: Get deliverables from ALL subtasks + parent
      const subtaskIds = subtasks.map(st => st.id);
      deliverables = await this.deliverableRepo
        .createQueryBuilder('deliverable')
        .where('deliverable.taskId IN (:...taskIds)', { taskIds: [existingPackage.taskId, ...subtaskIds] })
        .orderBy('deliverable.createdAt', 'ASC')
        .getMany();
      
      logger.info('📦 [UPDATE] Collected deliverables from parent + subtasks', {
        packageId,
        parentTaskId: existingPackage.taskId,
        subtaskCount: subtasks.length,
        deliverableCount: deliverables.length,
        deliverableTypes: deliverables.map(d => d.type),
      });
    } else {
      // Single task without subtasks
      deliverables = await this.deliverableRepo.find({
      where: { taskId: existingPackage.taskId },
      order: { createdAt: 'ASC' },
    });
    }

    // ✅ FIX: Filter out comprehensive_report before generating new report
    const deliverablesForReport = deliverables.filter(d => d.type !== 'comprehensive_report');

    const report = await this.generateReport({
      task,
      agent: task.assignedTo,
      deliverables: deliverablesForReport,
      hasSubtasks: isParentTask,
    });

    const artifacts = await this.organizeArtifacts(deliverables);
    let chapterArtifacts = this.buildChapterArtifacts(artifacts);

    // 🔄 Defense-in-depth: reconcile chapterArtifacts against artifacts
    const reconcileResult = this.reconcileChapterArtifacts(artifacts, chapterArtifacts);
    if (reconcileResult.reconciled) {
      chapterArtifacts = reconcileResult.chapterArtifacts;
    }

    // ✅ Apply same text cleaning as createPackageFromTask
    existingPackage.title = report.title;
    existingPackage.executiveSummary = this.stripInternalToolNames(this.parseMarkdownInText(this.cleanAgentThinking(report.executiveSummary)));
    existingPackage.methodology = this.parseMarkdownInText(report.methodology || '');
    existingPackage.artifacts = artifacts;
    existingPackage.keyFindings = (report.keyFindings || []).map(f => this.stripInternalToolNames(this.parseMarkdownInText(this.cleanAgentThinking(f))));
    existingPackage.insights = (report.insights || []).map(i => this.stripInternalToolNames(this.parseMarkdownInText(this.cleanAgentThinking(i))));
    existingPackage.recommendations = (report.recommendations || []).map(r => this.stripInternalToolNames(this.parseMarkdownInText(this.cleanAgentThinking(r))));
    existingPackage.nextSteps = (report.nextSteps || []).map(n => this.stripInternalToolNames(this.parseMarkdownInText(this.cleanAgentThinking(n))));
    existingPackage.dynamicSections = (report.dynamicSections || []).map((section: any) => ({
      ...section,
      items: section.items?.map((item: any) =>
        typeof item === 'string'
          ? this.cleanAgentThinking(item)
          : { ...item, body: this.cleanAgentThinking(item.body || '') }
      ) || []
    }));
    // ✅ Merge AI customSections with manually-built enrichments (same as original)
    existingPackage.customSections = {
      ...(report.customSections || {}),
      executionHistory: this.buildExecutionHistory(task),
      appendixData: await this.buildAppendixData(deliverablesForReport, task, subtasks),
      researchMetrics: this.extractResearchMetrics(deliverablesForReport),
    };
    existingPackage.metadata = {
      ...existingPackage.metadata,
      chapterArtifacts,
    };
    existingPackage.layout = report.layout || null;
    existingPackage.reportType = report.layout?.type || 'research';
    existingPackage.tags = this.generateTags(task, deliverables);
    existingPackage.relatedDeliverables = this.extractRelatedDeliverables(deliverables);

    // ✅ Deduplicate insights and filter generic nextSteps (same as original)
    if (existingPackage.insights && existingPackage.keyFindings) {
      existingPackage.insights = deduplicateInsights(existingPackage.insights, existingPackage.keyFindings);
    }
    if (existingPackage.nextSteps) {
      existingPackage.nextSteps = filterGenericNextSteps(existingPackage.nextSteps);
    }

    // 🚀 DEPLOYMENT INFO (pass project to check websiteUrl)
    const deploymentInfo = this.extractDeploymentInfo(isParentTask ? subtasks : [task], deliverables, task.project ?? undefined);
    if (deploymentInfo.deploymentUrl) {
      existingPackage.deploymentUrl = deploymentInfo.deploymentUrl;
      existingPackage.deploymentStatus = deploymentInfo.deploymentStatus;
      existingPackage.deploymentSubdomain = deploymentInfo.deploymentSubdomain;
    } else {
      // 🚀 FAILSAFE: If no deployment URL found from subtasks, try to redeploy from artifacts
      // This recovers lost URLs when task result parsing fails or logs are missing
      const deployableDeliverable = deliverables.find(d => 
         (d.type === 'landing_page' || d.type === 'ui_design') && 
         d.content && 
         ((d.content as any).formats?.html || (d.content as any).data?.html)
      );

      if (deployableDeliverable) {
         logger.info('🚀 [REGENERATE] Found deployable artifact, triggering auto-deploy recovery', {
            deliverableId: deployableDeliverable.id,
            type: deployableDeliverable.type 
         });

         try {
            const projectId = task.project?.id;
            const content = (deployableDeliverable.content as any).formats?.html || (deployableDeliverable.content as any).data?.html;
            // Sanitize project name for subdomain or rely on service default
            const subdomain = task.project?.name || null;

            if (projectId && content) {
               const deployResult = await deploymentService.createDeployment(
                  projectId,
                  subdomain,
                  [{ path: 'index.html', content }],
                  {
                     title: `Regenerate-deploy: ${existingPackage.title}`,
                     description: `Auto-deployed during package regeneration`
                  }
               );

               if (deployResult.success && deployResult.deploymentUrl) {
                  existingPackage.deploymentUrl = deployResult.deploymentUrl;
                  existingPackage.deploymentStatus = 'live';
                  existingPackage.deploymentSubdomain = deployResult.deployment?.subdomain || (deployResult as any).subdomain; // Fallback for legacy results if any
                  logger.info('✅ [REGENERATE] Auto-deploy recovery successful', { url: deployResult.deploymentUrl });
               } else {
                  logger.warn('⚠️ [REGENERATE] Auto-deploy recovery failed', { error: deployResult.error });
               }
            }
         } catch (err) {
            logger.warn('⚠️ [REGENERATE] Auto-deploy recovery crashed', { error: err });
         }
      }
    }

    // ✅ DEBUG: Log customSections before saving
    logger.info('📦 [DEBUG] updatePackage customSections', {
      hasCustomSections: !!report.customSections,
      keys: Object.keys(report.customSections || {}),
      hasVisualFlowchart: !!report.customSections?.visualFlowchart,
      visualFlowchartLength: report.customSections?.visualFlowchart?.length || 0,
    });

    await this.packageRepo.save(existingPackage);

    // ✅ Post-save enrichments (same as original createPackageFromTask)

    // 📊 Recompute quality score
    try {
      const deliverableRelationships = this.buildDeliverableRelationships(deliverablesForReport);
      const qualityScore = this.computeQualityScore(
        existingPackage,
        deliverablesForReport,
        deliverableRelationships,
      );
      existingPackage.metadata = {
        ...existingPackage.metadata,
        qualityScore: qualityScore.score,
        qualityLevel: qualityScore.level,
        qualityBreakdown: qualityScore.breakdown,
        crossReferenceCount: deliverableRelationships.length,
      };
      await this.packageRepo.save(existingPackage);
    } catch (qErr) {
      logger.warn('⚠️ [REGENERATE] Quality score computation failed (non-critical)', {
        error: qErr instanceof Error ? qErr.message : String(qErr),
      });
    }

    // 🔬 Enrich appendix data with AI-generated content (non-blocking)
    try {
      const currentAppendix = existingPackage.customSections?.appendixData || {};
      const enrichedAppendix = await this.enrichAppendixData(
        { ...currentAppendix },
        deliverablesForReport,
        existingPackage.executiveSummary || '',
        task,
      );
      existingPackage.customSections = {
        ...existingPackage.customSections,
        appendixData: enrichedAppendix,
      };
      await this.packageRepo.save(existingPackage);
      logger.info('🔬 [REGENERATE] Appendix enrichment complete', {
        hasNarrative: !!enrichedAppendix.methodologyNarrative,
        hasGlossary: !!enrichedAppendix.glossary?.length,
        hasLimitations: !!enrichedAppendix.limitations?.length,
      });
    } catch (enrichError) {
      logger.warn('⚠️ [REGENERATE] Appendix enrichment failed (non-critical)', {
        error: enrichError instanceof Error ? enrichError.message : String(enrichError),
      });
    }

    logger.info('✅ Package regenerated successfully (with full enrichments)', { packageId });

    return existingPackage;
  }

  /**
   * 🔍 Get package by ID with full details
   */
  async getPackageById(packageId: string): Promise<TaskDeliveryPackage | null> {
    return await this.packageRepo.findOne({
      where: { id: packageId },
      relations: ['task', 'deliveredBy', 'reviewedBy', 'task.project'],
    });
  }

  /**
   * 📋 Get all packages for a workspace
   * 
   * ✅ PROFESSIONAL: Only return parent/standalone task packages
   * - Subtask deliverables are grouped into parent task package
   * - This ensures 1 task → 1 report view in frontend
   */
  async getPackagesForWorkspace(workspaceId: string): Promise<TaskDeliveryPackage[]> {
    // Get all packages with task relations
    const allPackages = await this.packageRepo.find({
      where: { workspaceId },
      relations: ['task', 'deliveredBy', 'task.project', 'task.assignedTo'],  // ✅ FIXED: Added task.assignedTo for attribution
      order: { createdAt: 'DESC' },
    });

    // ✅ Filter: Only parent tasks or standalone tasks (not subtasks)
    const parentPackages = allPackages.filter(pkg => {
      // Task relation might not be loaded properly, check taskId
      if (!pkg.task) {
        logger.warn('⚠️ Package has no task relation', { packageId: pkg.id, taskId: pkg.taskId });
        return true; // Include it anyway to avoid data loss
      }
      
      // Include if task has no parent (is parent or standalone)
      const isParentOrStandalone = !pkg.task.parentTaskId;
      
      if (!isParentOrStandalone) {
        logger.debug('⏭️ Skipping subtask package (grouped in parent)', {
          packageId: pkg.id,
          taskId: pkg.task.id,
          parentTaskId: pkg.task.parentTaskId,
        });
      }
      
      return isParentOrStandalone;
    });

    // 🔧 DEDUP: Remove duplicate packages across runs
    // Group by projectId + reportType (catches re-runs of the same agent on same project)
    // Also dedup by taskId as a secondary key (catches same-run duplicates)
    const dedupMap = new Map<string, TaskDeliveryPackage>();
    for (const pkg of parentPackages) {
      // Primary dedup key: projectId + reportType (e.g. same wireframe report regenerated)
      const projectKey = pkg.projectId && pkg.reportType
        ? `${pkg.projectId}:${pkg.reportType}`
        : null;
      // Fallback dedup key: taskId (catches same-task duplicates)
      const taskKey = `task:${pkg.taskId}`;

      const key = projectKey || taskKey;
      const existing = dedupMap.get(key);
      if (!existing || (pkg.createdAt && existing.createdAt && pkg.createdAt > existing.createdAt)) {
        dedupMap.set(key, pkg);
      }
    }
    const dedupedPackages = Array.from(dedupMap.values());

    logger.info('📊 Filtered packages for workspace', {
      workspaceId,
      totalPackages: allPackages.length,
      parentPackages: parentPackages.length,
      subtaskPackages: allPackages.length - parentPackages.length,
      afterDedup: dedupedPackages.length,
      duplicatesRemoved: parentPackages.length - dedupedPackages.length,
    });

    // 🔄 Read-path self-healing: fix stale chapterArtifacts in existing DB data
    for (const pkg of dedupedPackages) {
      const meta = pkg.metadata as any;
      if (meta?.chapterArtifacts && pkg.artifacts && pkg.artifacts.length > 0) {
        const { reconciled, chapterArtifacts } = this.reconcileChapterArtifacts(
          pkg.artifacts,
          meta.chapterArtifacts,
        );
        if (reconciled) {
          logger.warn('🔄 Self-healing stale chapterArtifacts on read', { packageId: pkg.id });
          pkg.metadata = { ...meta, chapterArtifacts };
          // Save async — don't block the response
          this.packageRepo.save(pkg).catch(err =>
            logger.error('Failed to persist self-healed chapterArtifacts', { packageId: pkg.id, error: err }),
          );
        }
      }
    }

    // 🔥 FIX: Add content and agentRole mapping for API response
    // Prefer denormalized columns, fallback to relations for backwards compatibility
    return dedupedPackages.map(pkg => ({
      ...pkg,
      // Extract primary content from first artifact
      content: pkg.artifacts?.[0]?.content || null,
      // Use denormalized columns first, then fallback to relations
      agentRole: pkg.agentRole || (pkg.task as any)?.assignedTo?.role || pkg.deliveredBy?.role || null,
      agentName: pkg.agentName || (pkg.task as any)?.assignedTo?.name || pkg.deliveredBy?.name || null,
      // 🔧 STATUS FIX: If findings are populated but status is draft, upgrade to completed
      // This handles packages where findings were added after quality gate ran
      status: this.resolvePackageStatus(pkg),
    })) as any;
  }

  /**
   * 📋 Get lightweight package summaries for a workspace (no artifact content)
   *
   * Returns metadata-only summaries with artifact type counts computed via SQL.
   * This avoids loading the heavy `artifacts` JSONB column for listing views.
   */
  async getPackageSummariesForWorkspace(workspaceId: string): Promise<any[]> {
    const qb = this.packageRepo
      .createQueryBuilder('pkg')
      .select([
        'pkg.id',
        'pkg.title',
        'SUBSTRING(pkg.executiveSummary, 1, 300) AS "executiveSummary"',
        'pkg.status',
        'pkg.reportType',
        'pkg.productType',
        'pkg.tags',
        'pkg.viewCount',
        'pkg.downloadCount',
        'pkg.createdAt',
        'pkg.updatedAt',
        'pkg.deliveredAt',
        'pkg.deploymentUrl',
        'pkg.agentRole',
        'pkg.agentName',
        'pkg.workspaceId',
        'pkg.projectId',
        'pkg.taskId',
      ])
      .leftJoin('pkg.task', 'task')
      .where('pkg.workspaceId = :workspaceId', { workspaceId })
      .andWhere('(task.parentTaskId IS NULL OR task.id IS NULL)')
      .orderBy('pkg.createdAt', 'DESC');

    const rawResults = await qb.getRawMany();

    // Compute artifact type counts via a separate query for each package
    // Use a single query with lateral join for efficiency
    const packageIds = rawResults.map(r => r.pkg_id || r.id);

    let artifactCounts: Record<string, Record<string, number>> = {};

    if (packageIds.length > 0) {
      try {
        const countResults = await AppDataSource.query(`
          SELECT
            p.id AS "packageId",
            elem->>'type' AS "artifactType",
            COUNT(*)::int AS "count"
          FROM task_delivery_package p,
            jsonb_array_elements(p.artifacts) AS elem
          WHERE p.id = ANY($1)
          GROUP BY p.id, elem->>'type'
        `, [packageIds]);

        for (const row of countResults) {
          if (!artifactCounts[row.packageId]) {
            artifactCounts[row.packageId] = {};
          }
          artifactCounts[row.packageId][row.artifactType] = row.count;
        }
      } catch (err) {
        logger.warn('Failed to compute artifact type counts', { error: err });
      }
    }

    // Dedup by projectId + reportType (same logic as getPackagesForWorkspace)
    const dedupMap = new Map<string, any>();
    for (const row of rawResults) {
      const id = row.pkg_id || row.id;
      const projectId = row.pkg_projectId || row.projectId;
      const reportType = row.pkg_reportType || row.reportType;
      const taskId = row.pkg_taskId || row.taskId;
      const createdAt = row.pkg_createdAt || row.createdAt;

      const projectKey = projectId && reportType
        ? `${projectId}:${reportType}`
        : null;
      const taskKey = `task:${taskId}`;
      const key = projectKey || taskKey;

      const existing = dedupMap.get(key);
      if (!existing || (createdAt && existing._createdAt && new Date(createdAt) > new Date(existing._createdAt))) {
        dedupMap.set(key, {
          id,
          title: row.pkg_title || row.title,
          executiveSummary: row.executiveSummary || row.pkg_executiveSummary,
          status: row.pkg_status || row.status,
          reportType: reportType,
          productType: row.pkg_productType || row.productType,
          tags: row.pkg_tags || row.tags,
          viewCount: row.pkg_viewCount ?? row.viewCount ?? 0,
          downloadCount: row.pkg_downloadCount ?? row.downloadCount ?? 0,
          createdAt: createdAt,
          updatedAt: row.pkg_updatedAt || row.updatedAt,
          deliveredAt: row.pkg_deliveredAt || row.deliveredAt,
          deploymentUrl: row.pkg_deploymentUrl || row.deploymentUrl,
          agentRole: row.pkg_agentRole || row.agentRole,
          agentName: row.pkg_agentName || row.agentName,
          workspaceId: row.pkg_workspaceId || row.workspaceId,
          projectId: projectId,
          taskId: taskId,
          artifactTypeCounts: artifactCounts[id] || {},
          _createdAt: createdAt, // internal for dedup comparison
        });
      }
    }

    // Clean up internal fields and return
    const results = Array.from(dedupMap.values()).map(({ _createdAt, ...rest }) => rest);

    logger.info('📊 Package summaries for workspace', {
      workspaceId,
      totalRaw: rawResults.length,
      afterDedup: results.length,
    });

    return results;
  }

  /**
   * 🔧 Resolve package status: upgrade draft → completed if content is substantive
   * A paid user should never see "draft" on a package that has real content.
   */
  private resolvePackageStatus(pkg: TaskDeliveryPackage): string {
    if (pkg.status === 'draft') {
      const hasFindings = (pkg.keyFindings?.length || 0) > 0;
      const hasRecommendations = (pkg.recommendations?.length || 0) > 0;
      const hasDynamicSections = (pkg.dynamicSections?.length || 0) >= 2;
      const hasArtifacts = (pkg.artifacts?.length || 0) > 0;

      // Has structured findings → completed
      if (hasFindings && hasRecommendations) {
        return 'completed';
      }
      // Has dynamic sections with findings-like content → completed
      if (hasDynamicSections) {
        const sectionTitles = (pkg.dynamicSections || []).map((s: any) =>
          (s.title || '').toLowerCase()
        ).join(' ');
        const hasFindingsContent = /finding|insight|recommendation|action|opportunit/i.test(sectionTitles);
        if (hasFindingsContent) {
          return 'completed';
        }
      }
      // Has artifacts + at least some sections → completed
      if (hasArtifacts && hasDynamicSections) {
        return 'completed';
      }
    }
    return pkg.status;
  }

  /**
   * 📋 Get all packages for a project
   * 
   * ✅ PROFESSIONAL: Only return parent/standalone task packages
   */
  async getPackagesForProject(projectId: string): Promise<TaskDeliveryPackage[]> {
    const allPackages = await this.packageRepo.find({
      where: { projectId },
      relations: ['task', 'deliveredBy', 'task.assignedTo'],  // ✅ FIXED: Added task.assignedTo for attribution
      order: { createdAt: 'DESC' },
    });

    // ✅ Filter: Only parent tasks or standalone tasks
    const parentPackages = allPackages.filter(pkg => {
      if (!pkg.task) {
        return true; // Include to avoid data loss
      }
      return !pkg.task.parentTaskId;
    });

    // 🔧 DEDUP: Remove duplicate packages across runs (same logic as workspace)
    const dedupMap = new Map<string, TaskDeliveryPackage>();
    for (const pkg of parentPackages) {
      const key = pkg.reportType
        ? `${projectId}:${pkg.reportType}`
        : `task:${pkg.taskId}`;
      const existing = dedupMap.get(key);
      if (!existing || (pkg.createdAt && existing.createdAt && pkg.createdAt > existing.createdAt)) {
        dedupMap.set(key, pkg);
      }
    }
    const dedupedPackages = Array.from(dedupMap.values());

    logger.info('📊 Filtered packages for project', {
      projectId,
      totalPackages: allPackages.length,
      parentPackages: parentPackages.length,
      afterDedup: dedupedPackages.length,
      duplicatesRemoved: parentPackages.length - dedupedPackages.length,
    });

    // 🔥 FIX: Add content and agentRole mapping for API response
    // Prefer denormalized columns, fallback to relations for backwards compatibility
    return dedupedPackages.map(pkg => ({
      ...pkg,
      content: pkg.artifacts?.[0]?.content || null,
      agentRole: pkg.agentRole || (pkg.task as any)?.assignedTo?.role || pkg.deliveredBy?.role || null,
      agentName: pkg.agentName || (pkg.task as any)?.assignedTo?.name || pkg.deliveredBy?.name || null,
      status: this.resolvePackageStatus(pkg),
    })) as any;
  }

  // ========== HELPER METHODS ==========

  /**
   * 📊 Build execution history metadata from task fields
   */
  private buildExecutionHistory(task: Task): {
    modelUsed?: string;
    tokensUsed?: number;
    duration?: string;
    toolsUsed?: string[];
  } {
    const history: Record<string, any> = {};

    if (task.actualModelUsed) {
      history.modelUsed = task.actualModelUsed;
    }
    if (task.actualTokensUsed) {
      history.tokensUsed = task.actualTokensUsed;
    }
    if (task.actualToolsUsed && Array.isArray(task.actualToolsUsed)) {
      history.toolsUsed = task.actualToolsUsed;
    }
    if (task.completedAt && task.createdAt) {
      const durationMs = new Date(task.completedAt).getTime() - new Date(task.createdAt).getTime();
      if (durationMs > 0) {
        const seconds = Math.floor(durationMs / 1000);
        if (seconds < 60) {
          history.duration = `${seconds}s`;
        } else {
          const minutes = Math.floor(seconds / 60);
          const remainingSeconds = seconds % 60;
          history.duration = `${minutes}m ${remainingSeconds}s`;
        }
      }
    }

    return history;
  }


  private mapDeliverableTypeToArtifactType(deliverableType: string): ArtifactType {
    // 🔧 Direct pass-through for types that match ArtifactType exactly
    const directTypes: ArtifactType[] = [
      'user_interview', 'survey', 'survey_results', 'journey_map', 'wireframe',
      'user_flow', 'mind_map', 'flowchart', 'competitor_analysis', 'data_visualization',
      'information_architecture', 'meeting_notes', 'heuristic_evaluation', 'persona',
      'chart', 'site_map', 'erd', 'slide_deck', 'pitch_deck', 'code_component',
      'code_module', 'api_documentation', 'database_schema', 'technical_architecture',
      'ui_design', 'social_media_content', 'email_template', 'ad_copy', 'landing_page',
      'swot_analysis', 'business_model_canvas', 'strategic_vision', 'trend_analysis'
    ];

    // Return exact match if type is in direct list
    if (directTypes.includes(deliverableType as ArtifactType)) {
      return deliverableType as ArtifactType;
    }

    // Legacy aliases
    const mapping: Record<string, ArtifactType> = {
      interview: 'user_interview',
      ia: 'information_architecture',
      meeting: 'meeting_notes',
    };

    return (mapping[deliverableType] || 'other') as ArtifactType;
  }


  private determineDisplayFormat(deliverable: Deliverable): 'svg' | 'html' | 'json' | 'markdown' {
    const display = deliverable.display as any;
    if (display?.svg) return 'svg';
    if (display?.html) return 'html';
    if (display?.markdown) return 'markdown';
    return 'json';
  }

  /**
   * 🔗 Build relationship map between deliverables for cross-referencing
   * Maps how different deliverable types relate to each other
   */
  private buildDeliverableRelationships(deliverables: Deliverable[]): Array<{
    source: { id: string; type: string; title: string };
    target: { id: string; type: string; title: string };
    relationship: string;
  }> {
    const relationships: Array<{
      source: { id: string; type: string; title: string };
      target: { id: string; type: string; title: string };
      relationship: string;
    }> = [];

    // Index deliverables by type for quick lookup
    const byType = new Map<string, Deliverable[]>();
    for (const d of deliverables) {
      const list = byType.get(d.type) || [];
      list.push(d);
      byType.set(d.type, list);
    }

    // Define known relationships between deliverable types
    const relationshipRules: Array<{
      sourceType: string;
      targetType: string;
      label: string;
    }> = [
      { sourceType: 'user_interview', targetType: 'persona', label: 'interview insights informed persona' },
      { sourceType: 'user_interview', targetType: 'journey_map', label: 'interview pain points map to journey stages' },
      { sourceType: 'survey_results', targetType: 'persona', label: 'survey data informed persona demographics' },
      { sourceType: 'competitor_analysis', targetType: 'landing_page', label: 'competitor differentiators highlighted in landing page' },
      { sourceType: 'competitor_analysis', targetType: 'wireframe', label: 'competitor patterns influenced wireframe design' },
      { sourceType: 'persona', targetType: 'journey_map', label: 'persona drives journey map perspective' },
      { sourceType: 'persona', targetType: 'user_flow', label: 'persona goals inform user flow paths' },
      { sourceType: 'journey_map', targetType: 'wireframe', label: 'journey friction points addressed in wireframe' },
      { sourceType: 'user_interview', targetType: 'landing_page', label: 'interview quotes used as social proof' },
      { sourceType: 'heuristic_evaluation', targetType: 'wireframe', label: 'evaluation findings addressed in wireframe redesign' },
    ];

    for (const rule of relationshipRules) {
      const sources = byType.get(rule.sourceType) || [];
      const targets = byType.get(rule.targetType) || [];

      for (const source of sources) {
        for (const target of targets) {
          relationships.push({
            source: { id: source.id, type: source.type, title: source.title },
            target: { id: target.id, type: target.type, title: target.title },
            relationship: rule.label,
          });
        }
      }
    }

    return relationships;
  }

  /**
   * 📊 Compute quality score for a delivery package
   * Based on cross-references, coverage, and actionability
   */
  /**
   * T025: Score content specificity (0-25)
   * Checks if recommendations/findings reference project-specific terms
   * rather than generic boilerplate
   */
  private scoreContentSpecificity(
    pkg: TaskDeliveryPackage,
    deliverables: Deliverable[],
  ): number {
    const allText = [
      ...(pkg.keyFindings || []),
      ...(pkg.insights || []),
      ...(pkg.recommendations || []),
      ...(pkg.nextSteps || []),
      pkg.executiveSummary || '',
    ].join(' ');

    if (!allText || allText.length < 50) return 0;

    const textLower = allText.toLowerCase();
    let score = 0;

    // Extract project-specific terms from deliverables
    const projectTerms: string[] = [];
    for (const d of deliverables) {
      const data = (d.content as any)?.data;
      // Competitor names
      if (d.type === 'competitor_analysis' && data?.competitors) {
        for (const c of data.competitors) {
          if (c.name) projectTerms.push(c.name.toLowerCase());
        }
      }
      // Participant names
      if (d.type === 'user_interview' && data?.interviews) {
        for (const i of data.interviews) {
          if (i.participant?.name) projectTerms.push(i.participant.name.toLowerCase());
        }
      }
      // Persona names
      if (d.type === 'persona' && data?.name) {
        projectTerms.push(data.name.toLowerCase());
      }
    }

    // Check for project-specific terms (+2 per unique term found, max 10)
    let termsFound = 0;
    for (const term of projectTerms) {
      if (term.length > 2 && textLower.includes(term)) termsFound++;
    }
    score += Math.min(10, termsFound * 2);

    // Check for specific numbers/percentages (+5 if present)
    const numberPattern = /\d+(\.\d+)?(%|\/\d|x|ms|seconds|minutes|hours|users|participants|competitors)/i;
    if (numberPattern.test(allText)) score += 5;

    // Check for specific quotes (+5 if present)
    if (allText.includes('"') || allText.includes("'")) score += 3;

    // Deduct for generic phrases (-3 per phrase found)
    const genericPhrases = [
      'conduct user research', 'develop a marketing plan', 'further research is needed',
      'establish strategic partnerships', 'create detailed project timeline',
      'assign responsibilities', 'set up progress tracking', 'best practices',
      'consider the implications', 'industry standards',
    ];
    let genericCount = 0;
    for (const phrase of genericPhrases) {
      if (textLower.includes(phrase)) genericCount++;
    }
    score -= genericCount * 3;

    // Bonus for citing finding numbers (+2)
    if (/finding\s*#?\d/i.test(allText) || /based on finding/i.test(allText)) score += 2;

    return Math.max(0, Math.min(25, score));
  }

  /**
   * T026: Score section completeness (0-25)
   * Checks that each of 5 sections has meaningful content
   */
  private scoreSectionCompleteness(
    pkg: TaskDeliveryPackage,
  ): number {
    let score = 0;

    // Research populated? (+5)
    const hasResearch =
      (pkg.keyFindings && pkg.keyFindings.length > 0) ||
      (pkg.insights && pkg.insights.length > 0) ||
      (pkg.dynamicSections && pkg.dynamicSections.length > 0);
    if (hasResearch) score += 5;

    // Designs has artifacts? (+5)
    const designTypes = ['wireframe', 'ui_design', 'landing_page'];
    const hasDesigns = pkg.artifacts?.some(a => designTypes.includes(a.type)) || false;
    if (hasDesigns) score += 5;

    // Strategy has recommendations? (+5)
    const hasStrategy =
      (pkg.recommendations && pkg.recommendations.length > 0) ||
      (pkg.nextSteps && pkg.nextSteps.length > 0);
    if (hasStrategy) score += 5;

    // Documents has professional docs? (+5)
    const docTypes = ['strategic_vision', 'professional_document', 'business_model_canvas', 'meeting_notes'];
    const hasDocs = pkg.artifacts?.some(a => docTypes.includes(a.type)) || false;
    if (hasDocs) score += 5;

    // Appendix has methodology or appendixData? (+5)
    const hasAppendix =
      (pkg.methodology && pkg.methodology.trim().length > 20) ||
      !!(pkg.customSections as any)?.appendixData;
    if (hasAppendix) score += 5;

    return score;
  }

  private computeQualityScore(
    pkg: TaskDeliveryPackage,
    deliverables: Deliverable[],
    relationships: Array<{ source: any; target: any; relationship: string }>,
  ): {
    score: number; // 0-100
    breakdown: {
      crossReferences: number;
      coverage: number;
      actionability: number;
      specificity: number;
      completeness: number;
    };
    level: 'excellent' | 'good' | 'fair' | 'needs_improvement';
  } {
    // 1. Cross-references score (0-20)
    const maxExpectedRelationships = Math.max(deliverables.length * 2, 5);
    const crossRefScore = Math.min(20, Math.round((relationships.length / maxExpectedRelationships) * 20));

    // 2. Coverage score (0-15)
    const deliverableTypes = new Set(deliverables.map(d => d.type));
    const findingsText = [
      ...(pkg.keyFindings || []),
      ...(pkg.insights || []),
      pkg.executiveSummary || '',
    ].join(' ').toLowerCase();

    let typesContributing = 0;
    for (const type of deliverableTypes) {
      const typeKeywords: Record<string, string[]> = {
        user_interview: ['interview', 'participant', 'user said', 'interviewee'],
        competitor_analysis: ['competitor', 'competitive', 'market'],
        persona: ['persona', 'user profile', 'target user'],
        journey_map: ['journey', 'touchpoint', 'stage', 'friction'],
        wireframe: ['wireframe', 'mockup', 'layout', 'design'],
        landing_page: ['landing page', 'conversion', 'deploy'],
        survey_results: ['survey', 'response', 'respondent'],
        heuristic_evaluation: ['heuristic', 'usability', 'evaluation'],
      };

      const keywords = typeKeywords[type] || [type.replace(/_/g, ' ')];
      if (keywords.some(kw => findingsText.includes(kw))) {
        typesContributing++;
      }
    }
    const coverageScore = deliverableTypes.size > 0
      ? Math.round((typesContributing / deliverableTypes.size) * 15)
      : 8;

    // 3. Actionability score (0-15)
    const findingsCount = (pkg.keyFindings?.length || 0) + (pkg.insights?.length || 0);
    const recommendationsCount = (pkg.recommendations?.length || 0) + (pkg.nextSteps?.length || 0);
    const actionabilityRatio = findingsCount > 0 ? recommendationsCount / findingsCount : 0;
    const actionabilityScore = Math.min(15, Math.round(actionabilityRatio * 15));

    // 4. Content specificity score (0-25)
    const specificityScore = this.scoreContentSpecificity(pkg, deliverables);

    // 5. Section completeness score (0-25)
    const completenessScore = this.scoreSectionCompleteness(pkg);

    const totalScore = crossRefScore + coverageScore + actionabilityScore + specificityScore + completenessScore;

    let level: 'excellent' | 'good' | 'fair' | 'needs_improvement';
    if (totalScore >= 80) level = 'excellent';
    else if (totalScore >= 60) level = 'good';
    else if (totalScore >= 40) level = 'fair';
    else level = 'needs_improvement';

    return {
      score: totalScore,
      breakdown: {
        crossReferences: crossRefScore,
        coverage: coverageScore,
        actionability: actionabilityScore,
        specificity: specificityScore,
        completeness: completenessScore,
      },
      level,
    };
  }

  /**
   * 📝 Format relationship map as context for synthesis prompt
   */
  private formatRelationshipsForPrompt(
    relationships: Array<{ source: any; target: any; relationship: string }>,
  ): string {
    if (relationships.length === 0) return '';

    const lines = relationships.map(
      r => `- ${r.source.type} "${r.source.title}" → ${r.target.type} "${r.target.title}": ${r.relationship}`
    );

    return `\n\n🔗 CROSS-REFERENCE MAP (connect these deliverables in your synthesis):
${lines.join('\n')}

SYNTHESIS INSTRUCTIONS:
- Connect interview quotes to persona pain points
- Link competitor weaknesses to our landing page value propositions
- Map journey map friction points to recommended next steps
- Reference specific deliverables by name when drawing conclusions
- Every recommendation should trace back to a specific finding`;
  }

  private generateFallbackReport(
    task: Task,
    _agent: Agent,
    deliverables: Deliverable[]
  ): GeneratedReport {
    // Simple fallback report if LLM fails
    const deliverableTypes = deliverables.map(d => d.type).join(', ');

    const keyFindings = deliverables
      .flatMap(d => d.analysis?.keyFindings || [])
      .filter(Boolean)
      .slice(0, 5);

    const rawInsights = deliverables
      .flatMap(d => d.analysis?.insights || [])
      .filter(Boolean);

    const rawNextSteps = deliverables
      .flatMap(d => d.analysis?.nextSteps || [])
      .filter(Boolean)
      .slice(0, 5);

    // 🎯 FIX: Deduplicate insights and filter generic next steps
    const insights = deduplicateInsights(rawInsights, keyFindings).slice(0, 5);
    const filteredNextSteps = filterGenericNextSteps(rawNextSteps);
    const nextSteps = filteredNextSteps.length > 0
      ? filteredNextSteps.slice(0, 5)
      : [`Validate ${task.title} findings with target users`, `Prioritize top recommendations for implementation`];

    return {
      title: `${task.title} - Research Report`,
      executiveSummary: `I completed the task "${task.title}" and generated ${deliverables.length} deliverable(s): ${deliverableTypes}. This report consolidates all findings and recommendations from this research effort.`,
      methodology: `I approached this task using ${deliverables.length} research method(s): ${deliverableTypes}. Each deliverable provides specific insights that inform the overall recommendations.`,
      keyFindings,
      insights,
      recommendations: deliverables
        .flatMap(d => d.analysis?.recommendations || [])
        .filter(Boolean)
        .slice(0, 5),
      nextSteps,
    };
  }

  /**
   * 📊 Increment view count
   */
  async incrementViewCount(packageId: string): Promise<void> {
    await this.packageRepo.increment({ id: packageId }, 'viewCount', 1);
  }

  /**
   * 📥 Increment download count
   */
  async incrementDownloadCount(packageId: string): Promise<void> {
    await this.packageRepo.increment({ id: packageId }, 'downloadCount', 1);
  }

  /**
   * Delete a delivery package and its related deliverables
   */
  async deletePackage(packageId: string): Promise<void> {
    const pkg = await this.packageRepo.findOne({ where: { id: packageId } });
    
    if (!pkg) {
      throw new Error(`Package not found: ${packageId}`);
    }

    logger.info('🗑️ Deleting delivery package', {
      packageId,
      title: pkg.title,
      relatedDeliverablesCount: pkg.relatedDeliverables?.length || 0,
    });

    // ✅ CASCADE DELETE: Remove all related deliverables and their children first
    if (pkg.relatedDeliverables && pkg.relatedDeliverables.length > 0) {
      const deliverableIds = pkg.relatedDeliverables.map(rd => rd.id);

      logger.info('🗑️ Deleting related deliverables', {
        packageId,
        deliverableIds,
        count: deliverableIds.length,
      });

      try {
        // First, delete any child deliverables (parentDeliverableId → master)
        const children = await this.deliverableRepo.find({
          where: { parentDeliverableId: In(deliverableIds) },
        });

        if (children.length > 0) {
          await this.deliverableRepo.remove(children);
          logger.info('🗑️ Cascade-deleted child deliverables', {
            packageId,
            childCount: children.length,
            childIds: children.map(c => c.id),
          });
        }

        // Delete the main deliverables by their IDs
        await this.deliverableRepo.delete(deliverableIds);

        logger.info('✅ Related deliverables deleted successfully', {
          packageId,
          deletedCount: deliverableIds.length,
        });
      } catch (err) {
        logger.warn('⚠️ Some deliverables may have already been deleted', {
          packageId,
          error: err instanceof Error ? err.message : 'Unknown error',
        });
        // Continue with package deletion even if some deliverables failed
      }
    }

    // Delete the package itself
    await this.packageRepo.remove(pkg);

    logger.info('✅ Delivery package deleted successfully', { packageId });
  }

  /**
   * 🔄 Backfill existing packages with new metadata structure
   * Re-computes chapterArtifacts, appendixData, and quality scores
   * WITHOUT re-generating AI content (prompts, summaries, etc.)
   *
   * @param workspaceId - Optional: limit to a specific workspace
   * @returns Summary of backfilled packages
   */
  async backfillExistingPackages(workspaceId?: string): Promise<{
    total: number;
    updated: number;
    skipped: number;
    failed: number;
    details: Array<{ packageId: string; status: 'updated' | 'skipped' | 'failed'; reason?: string }>;
  }> {
    const taskRepository = AppDataSource.getRepository(Task);

    // 1. Find packages that need backfill (missing chapterArtifacts or appendixData)
    const whereClause: Record<string, any> = {};
    if (workspaceId) whereClause.workspaceId = workspaceId;

    const allPackages = await this.packageRepo.find({
      where: whereClause,
      order: { createdAt: 'DESC' },
    });

    logger.info('🔄 [BACKFILL] Starting backfill for existing packages', {
      totalPackages: allPackages.length,
      workspaceId: workspaceId || 'all',
    });

    const details: Array<{ packageId: string; status: 'updated' | 'skipped' | 'failed'; reason?: string }> = [];
    let updated = 0;
    let skipped = 0;
    let failed = 0;

    for (const pkg of allPackages) {
      try {
        const hasChapterArtifacts = pkg.metadata?.chapterArtifacts &&
          (pkg.metadata.chapterArtifacts.research?.length > 0 ||
           pkg.metadata.chapterArtifacts.designs?.length > 0 ||
           pkg.metadata.chapterArtifacts.strategy?.length > 0 ||
           pkg.metadata.chapterArtifacts.documents?.length > 0);
        const hasAppendixData = !!(pkg.customSections as any)?.appendixData;
        const hasNewQualityDimensions = pkg.metadata?.qualityBreakdown?.specificity !== undefined;

        // Skip if already fully backfilled
        if (hasChapterArtifacts && hasAppendixData && hasNewQualityDimensions) {
          skipped++;
          details.push({ packageId: pkg.id, status: 'skipped', reason: 'Already has all new metadata' });
          continue;
        }

        // Load the task with relations
        const task = await taskRepository.findOne({
          where: { id: pkg.taskId },
          relations: ['assignedTo', 'project', 'project.workspace'],
        });

        if (!task) {
          failed++;
          details.push({ packageId: pkg.id, status: 'failed', reason: `Task ${pkg.taskId} not found` });
          continue;
        }

        // Get subtasks
        const subtasks = await taskRepository.find({
          where: { parentTaskId: task.id },
          relations: ['assignedTo'],
        });
        const isParentTask = subtasks.length > 0;

        // Collect deliverables
        let deliverables: Deliverable[];
        if (isParentTask) {
          const subtaskIds = subtasks.map(st => st.id);
          deliverables = await this.deliverableRepo
            .createQueryBuilder('deliverable')
            .where('deliverable.taskId IN (:...taskIds)', { taskIds: [task.id, ...subtaskIds] })
            .orderBy('deliverable.createdAt', 'ASC')
            .getMany();
        } else {
          deliverables = await this.deliverableRepo.find({
            where: { taskId: task.id },
            order: { createdAt: 'ASC' },
          });
        }

        const deliverablesForReport = deliverables.filter(d => d.type !== 'comprehensive_report');

        if (deliverables.length === 0) {
          skipped++;
          details.push({ packageId: pkg.id, status: 'skipped', reason: 'No deliverables found' });
          continue;
        }

        let changed = false;

        // A. Backfill chapterArtifacts
        if (!hasChapterArtifacts) {
          const artifacts = await this.organizeArtifacts(deliverables);
          const chapterArtifacts = this.buildChapterArtifacts(artifacts);
          pkg.metadata = { ...pkg.metadata, chapterArtifacts };

          // Also update the artifacts array if it's empty or stale
          if (!pkg.artifacts || pkg.artifacts.length === 0) {
            pkg.artifacts = artifacts;
          }
          changed = true;
        }

        // B. Backfill appendixData
        if (!hasAppendixData) {
          const appendixData = await this.buildAppendixData(deliverablesForReport, task, subtasks);
          pkg.customSections = {
            ...(pkg.customSections || {}),
            appendixData,
          };
          changed = true;
        }

        // C. Backfill quality scoring with new dimensions
        if (!hasNewQualityDimensions) {
          const relationships = this.buildDeliverableRelationships(deliverablesForReport);
          const qualityScore = this.computeQualityScore(pkg, deliverablesForReport, relationships);
          pkg.metadata = {
            ...pkg.metadata,
            qualityScore: qualityScore.score,
            qualityLevel: qualityScore.level,
            qualityBreakdown: qualityScore.breakdown,
            crossReferenceCount: relationships.length,
          };
          changed = true;
        }

        if (changed) {
          await this.packageRepo.save(pkg);
          updated++;
          details.push({ packageId: pkg.id, status: 'updated' });
          logger.info('🔄 [BACKFILL] Package updated', {
            packageId: pkg.id,
            taskId: pkg.taskId,
            addedChapterArtifacts: !hasChapterArtifacts,
            addedAppendixData: !hasAppendixData,
            addedQualityDimensions: !hasNewQualityDimensions,
          });
        } else {
          skipped++;
          details.push({ packageId: pkg.id, status: 'skipped', reason: 'No changes needed' });
        }
      } catch (error) {
        failed++;
        details.push({
          packageId: pkg.id,
          status: 'failed',
          reason: error instanceof Error ? error.message : String(error),
        });
        logger.error('🔄 [BACKFILL] Failed to backfill package', {
          packageId: pkg.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    logger.info('🔄 [BACKFILL] Backfill complete', { total: allPackages.length, updated, skipped, failed });

    return { total: allPackages.length, updated, skipped, failed, details };
  }
}

export const deliveryPackageService = new DeliveryPackageService();

