import { AppDataSource } from '../config/database';
import { WorkflowTemplate, WorkflowNodeDefinition, WorkflowEdgeDefinition } from '../models/WorkflowTemplate';
import { AutonomousCycle } from '../models/AutonomousCycle';
import { AutonomousTask } from '../models/AutonomousTask';
import { logger } from '../config/logger';

/**
 * WorkflowTemplateGeneratorService
 * Auto-generates workflow templates from successful autonomous task sequences
 *
 * Features:
 * - Analyzes completed cycles to identify successful patterns
 * - Creates reusable workflow templates
 * - Tracks template usage and effectiveness
 * - Supports template versioning
 */
export class WorkflowTemplateGeneratorService {
  /**
   * Analyze a completed cycle and potentially generate a template
   */
  static async analyzeAndGenerateTemplate(cycle: AutonomousCycle): Promise<WorkflowTemplate | null> {
    // Only consider cycles with high success rate
    const successRate = cycle.tasksCompleted / Math.max(1, cycle.tasksExecuted);
    if (successRate < 0.8) {
      logger.debug('⏭️ Cycle not suitable for template (success rate too low)', {
        cycleId: cycle.id,
        successRate,
      });
      return null;
    }

    // Get completed tasks from this cycle
    const taskRepo = AppDataSource.getRepository(AutonomousTask);
    const completedTasks = await taskRepo.find({
      where: {
        workspaceId: cycle.workspaceId,
        status: 'completed',
      },
      order: { createdAt: 'ASC' },
      take: 10, // Max 10 tasks in a template
    });

    if (completedTasks.length < 2) {
      logger.debug('⏭️ Not enough tasks for template', {
        cycleId: cycle.id,
        taskCount: completedTasks.length,
      });
      return null;
    }

    // Check if a similar template already exists
    const existingTemplate = await this.findSimilarTemplate(
      cycle.workspaceId,
      completedTasks.map(t => t.requiredTool || 'unknown')
    );

    if (existingTemplate) {
      // Update existing template metrics instead of creating new
      await this.updateTemplateMetrics(existingTemplate, completedTasks);
      return existingTemplate;
    }

    // Generate new template
    return this.createTemplateFromTasks(cycle, completedTasks);
  }

  /**
   * Create a workflow template from a sequence of tasks
   */
  private static async createTemplateFromTasks(
    cycle: AutonomousCycle,
    tasks: AutonomousTask[]
  ): Promise<WorkflowTemplate> {
    const templateRepo = AppDataSource.getRepository(WorkflowTemplate);

    // Determine category based on task types
    const category = this.determineCategory(tasks);

    // Generate nodes from tasks
    const nodes: WorkflowNodeDefinition[] = [
      // Start node
      {
        id: 'start',
        type: 'start',
        position: { x: 100, y: 200 },
        label: 'Start',
      },
    ];

    // Add task nodes
    tasks.forEach((task, index) => {
      nodes.push({
        id: `agent_${index}`,
        type: 'agent',
        agentRole: this.inferAgentRole(task),
        position: { x: 250 + (index * 200), y: 200 },
        taskTemplate: {
          title: this.generalizeTitle(task.title),
          description: this.generalizeDescription(task.description),
          toolHint: task.requiredTool,
        },
        label: task.title.slice(0, 30),
      });
    });

    // End node
    nodes.push({
      id: 'end',
      type: 'end',
      position: { x: 250 + (tasks.length * 200), y: 200 },
      label: 'End',
    });

    // Generate edges (sequential flow)
    const edges: WorkflowEdgeDefinition[] = [];

    // Start -> first task
    edges.push({
      id: 'edge_start_0',
      source: 'start',
      target: 'agent_0',
    });

    // Task to task connections
    for (let i = 0; i < tasks.length - 1; i++) {
      edges.push({
        id: `edge_${i}_${i + 1}`,
        source: `agent_${i}`,
        target: `agent_${i + 1}`,
        contextFields: this.inferContextFields(tasks[i], tasks[i + 1]),
      });
    }

    // Last task -> end
    edges.push({
      id: `edge_${tasks.length - 1}_end`,
      source: `agent_${tasks.length - 1}`,
      target: 'end',
    });

    // Calculate metrics
    const avgQuality = tasks.reduce((sum, t) => sum + (t.actualQuality?.score || 0), 0) / tasks.length;
    const totalCost = tasks.reduce((sum, t) => sum + (t.executionMetadata?.actualCost || 0), 0);
    const totalTime = tasks.reduce((sum, t) => sum + (t.executionMetadata?.duration || 0), 0);

    // Determine required roles
    const requiredRoles = [...new Set(tasks.map(t => this.inferAgentRole(t)))];

    // Create template
    const template = templateRepo.create({
      name: this.generateTemplateName(category, tasks),
      description: `Auto-generated template from successful ${category} workflow. ` +
        `Contains ${tasks.length} steps with ${(avgQuality).toFixed(0)}% average quality.`,
      workspaceId: cycle.workspaceId,
      nodes,
      edges,
      category,
      isDefault: false,
      isActive: true,
      usageCount: 1,
      source: 'auto_generated',
      sourceCycleId: cycle.id,
      sourceProjectId: tasks[0]?.projectId || null,
      tags: this.generateTags(tasks),
      metrics: {
        avgSuccessRate: 100, // Started at 100% since it was successful
        avgQualityScore: avgQuality,
        avgCompletionTimeMs: totalTime * 1000,
        avgTotalCost: totalCost,
        lastUsedAt: new Date(),
      },
      popularity: 1,
      isPublic: false,
      requirements: {
        minAgents: requiredRoles.length,
        requiredRoles,
        estimatedTotalCredits: totalCost * 1.2, // Add 20% buffer
        estimatedTotalTimeMs: totalTime * 1000 * 1.2,
      },
      version: 1,
    });

    await templateRepo.save(template);

    logger.info('🎯 Auto-generated workflow template', {
      templateId: template.id,
      templateName: template.name,
      category,
      taskCount: tasks.length,
      avgQuality,
      totalCost,
    });

    return template;
  }

  /**
   * Find a similar existing template
   */
  private static async findSimilarTemplate(
    workspaceId: string,
    toolSequence: string[]
  ): Promise<WorkflowTemplate | null> {
    const templateRepo = AppDataSource.getRepository(WorkflowTemplate);

    const templates = await templateRepo.find({
      where: { workspaceId, isActive: true },
    });

    for (const template of templates) {
      const templateTools = template.nodes
        .filter(n => n.type === 'agent')
        .map(n => n.taskTemplate?.toolHint || 'unknown');

      // Check if tool sequences are 70% similar
      const similarity = this.calculateSequenceSimilarity(toolSequence, templateTools);
      if (similarity >= 0.7) {
        return template;
      }
    }

    return null;
  }

  /**
   * Calculate similarity between two tool sequences
   */
  private static calculateSequenceSimilarity(seq1: string[], seq2: string[]): number {
    if (seq1.length === 0 || seq2.length === 0) return 0;

    const set1 = new Set(seq1);
    const set2 = new Set(seq2);

    const intersection = [...set1].filter(x => set2.has(x)).length;
    const union = new Set([...seq1, ...seq2]).size;

    return intersection / union;
  }

  /**
   * Update metrics for an existing template
   */
  private static async updateTemplateMetrics(
    template: WorkflowTemplate,
    tasks: AutonomousTask[]
  ): Promise<void> {
    const templateRepo = AppDataSource.getRepository(WorkflowTemplate);

    const avgQuality = tasks.reduce((sum, t) => sum + (t.actualQuality?.score || 0), 0) / tasks.length;
    const totalCost = tasks.reduce((sum, t) => sum + (t.executionMetadata?.actualCost || 0), 0);
    const totalTime = tasks.reduce((sum, t) => sum + (t.executionMetadata?.duration || 0), 0);

    // Update running averages
    const usageCount = template.usageCount + 1;
    const metrics = template.metrics || {};

    metrics.avgSuccessRate = ((metrics.avgSuccessRate || 100) * template.usageCount + 100) / usageCount;
    metrics.avgQualityScore = ((metrics.avgQualityScore || avgQuality) * template.usageCount + avgQuality) / usageCount;
    metrics.avgCompletionTimeMs = ((metrics.avgCompletionTimeMs || 0) * template.usageCount + totalTime * 1000) / usageCount;
    metrics.avgTotalCost = ((metrics.avgTotalCost || 0) * template.usageCount + totalCost) / usageCount;
    metrics.lastUsedAt = new Date();

    template.usageCount = usageCount;
    template.metrics = metrics;
    template.popularity = Math.round(template.popularity + 1 + (avgQuality / 100));

    await templateRepo.save(template);

    logger.debug('📊 Updated template metrics', {
      templateId: template.id,
      usageCount,
      avgQuality: metrics.avgQualityScore,
    });
  }

  /**
   * Determine category from task types
   */
  private static determineCategory(tasks: AutonomousTask[]): string {
    const tools = tasks.map(t => t.requiredTool || '');

    const hasResearch = tools.some(t =>
      t.includes('interview') || t.includes('survey') || t.includes('competitor')
    );
    const hasDesign = tools.some(t =>
      t.includes('wireframe') || t.includes('design') || t.includes('ui')
    );
    const hasAnalysis = tools.some(t =>
      t.includes('analysis') || t.includes('map') || t.includes('flowchart')
    );

    if (hasResearch && hasDesign) return 'full_cycle';
    if (hasResearch) return 'research';
    if (hasDesign) return 'design';
    if (hasAnalysis) return 'analysis';
    return 'custom';
  }

  /**
   * Infer agent role from task
   */
  private static inferAgentRole(task: AutonomousTask): string {
    const tool = task.requiredTool || '';

    if (tool.includes('interview') || tool.includes('survey') || tool.includes('persona')) {
      return 'ux_researcher';
    }
    if (tool.includes('wireframe') || tool.includes('design') || tool.includes('ui')) {
      return 'ux_designer';
    }
    if (tool.includes('competitor') || tool.includes('market') || tool.includes('analysis')) {
      return 'market_analyst';
    }
    if (tool.includes('flowchart') || tool.includes('architecture')) {
      return 'product_designer';
    }

    return 'generalist';
  }

  /**
   * Generalize a task title for reuse
   */
  private static generalizeTitle(title: string): string {
    // Remove specific names, dates, and numbers
    return title
      .replace(/\d{4}-\d{2}-\d{2}/g, '[date]')
      .replace(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+\b/g, '[subject]')
      .replace(/\d+/g, '[n]');
  }

  /**
   * Generalize a task description for reuse
   */
  private static generalizeDescription(description: string): string {
    // Keep it shorter and more generic
    const firstSentence = description.split('.')[0] + '.';
    return this.generalizeTitle(firstSentence);
  }

  /**
   * Infer context fields to pass between tasks
   */
  private static inferContextFields(fromTask: AutonomousTask, toTask: AutonomousTask): string[] {
    const fields: string[] = [];

    const fromTool = fromTask.requiredTool || '';
    const toTool = toTask.requiredTool || '';

    // Research outputs are useful for design
    if (fromTool.includes('interview') || fromTool.includes('survey')) {
      fields.push('insights', 'findings', 'quotes');
    }

    // Personas are useful for many tasks
    if (fromTool.includes('persona')) {
      fields.push('personaDetails', 'userNeeds');
    }

    // Competitor analysis outputs
    if (fromTool.includes('competitor')) {
      fields.push('competitorFeatures', 'marketGaps');
    }

    // Design outputs
    if (fromTool.includes('wireframe') || fromTool.includes('design')) {
      fields.push('designDecisions', 'layoutStructure');
    }

    return fields.length > 0 ? fields : ['*']; // Pass all if not specific
  }

  /**
   * Generate a descriptive template name
   */
  private static generateTemplateName(category: string, tasks: AutonomousTask[]): string {
    const categoryNames: Record<string, string> = {
      research: 'User Research',
      design: 'Design Sprint',
      analysis: 'Market Analysis',
      full_cycle: 'Full Discovery',
      custom: 'Custom Workflow',
    };

    const taskCount = tasks.length;
    return `${categoryNames[category] || 'Custom'} (${taskCount} steps)`;
  }

  /**
   * Generate tags from tasks
   */
  private static generateTags(tasks: AutonomousTask[]): string[] {
    const tags = new Set<string>();

    for (const task of tasks) {
      const tool = task.requiredTool || '';

      if (tool.includes('interview')) tags.add('user-research');
      if (tool.includes('survey')) tags.add('data-collection');
      if (tool.includes('persona')) tags.add('personas');
      if (tool.includes('competitor')) tags.add('competitive-analysis');
      if (tool.includes('wireframe')) tags.add('wireframing');
      if (tool.includes('design') || tool.includes('ui')) tags.add('ui-design');
      if (tool.includes('flowchart')) tags.add('process-mapping');
      if (tool.includes('journey')) tags.add('journey-mapping');

      // Add task type as tag
      tags.add(task.type);
    }

    return [...tags].slice(0, 10); // Max 10 tags
  }

  /**
   * Get recommended templates for a workspace
   */
  static async getRecommendedTemplates(workspaceId: string, limit: number = 5): Promise<WorkflowTemplate[]> {
    const templateRepo = AppDataSource.getRepository(WorkflowTemplate);

    return templateRepo.find({
      where: [
        { workspaceId, isActive: true },
        { isPublic: true, isActive: true },
      ],
      order: { popularity: 'DESC', usageCount: 'DESC' },
      take: limit,
    });
  }

  /**
   * Record template usage (when instantiated for a project)
   */
  static async recordUsage(templateId: string): Promise<void> {
    const templateRepo = AppDataSource.getRepository(WorkflowTemplate);

    const template = await templateRepo.findOne({ where: { id: templateId } });
    if (!template) return;

    template.usageCount++;
    template.popularity += 1;
    if (template.metrics) {
      template.metrics.lastUsedAt = new Date();
    }

    await templateRepo.save(template);
  }
}
