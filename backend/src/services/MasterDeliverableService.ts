// xss library reserved for future HTML sanitization
import { AppDataSource } from '../config/database';
import { Deliverable, DeliverableType } from '../models/Deliverable';
import { Task } from '../models/Task';
import { logger } from '../config/logger';
import { Repository } from 'typeorm';
import { RobustContentParser } from './RobustContentParser'; // 🛡️ PRODUCTION: Robust parsing
import { LocalizationService } from '../utils/LocalizationService';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { PersonaEngine } from '../framework/persona/PersonaEngine';

/**
 * 🎯 MasterDeliverableService
 * 
 * Manages MASTER DELIVERABLES - comprehensive reports that combine all subtask results.
 * 
 * **KEY CONCEPT**:
 * - 1 Parent Task = 1 Master Deliverable
 * - All subtask deliverables are merged into the master
 * - User only sees the master deliverable (professional, comprehensive report)
 */
export class MasterDeliverableService {
  private deliverableRepo: Repository<Deliverable>;
  private taskRepo: Repository<Task>;

  constructor() {
    this.deliverableRepo = AppDataSource.getRepository(Deliverable);
    this.taskRepo = AppDataSource.getRepository(Task);
  }

  /**
   * 📦 Create or Update Master Deliverable for a parent task
   * 
   * This is called whenever a subtask completes and creates a deliverable.
   * It aggregates all subtask deliverables into a comprehensive report.
   */
  async createOrUpdateMasterDeliverable(parentTaskId: string): Promise<Deliverable> {
    try {
      const parentTask = await this.taskRepo.findOne({
        where: { id: parentTaskId },
        relations: ['project', 'deliverables'],
      });

      if (!parentTask) {
        throw new Error(`Parent task ${parentTaskId} not found`);
      }

      // Get all subtasks
      const subtasks = await this.taskRepo.find({
        where: { parentTaskId },
        relations: ['deliverables'],
        order: { order: 'ASC' }, // ✅ FIX: Order by `order` field for correct sequencing
      });

      // ✅ NEW: Skip master deliverable if no subtasks (single deliverable task)
      if (subtasks.length === 0) {
        // 🔥 FAST-TRACK: If this is a single task returning a Master Report (e.g. from a specialized agent),
        // we should still generate it if it claims to be a comprehensive_report.
        // But usually this logic is for "Parent Task aggregating Subtasks".
        
        logger.info('⏭️ Skipping master deliverable - no subtasks (single deliverable task)', {
          parentTaskId,
          taskTitle: parentTask.title,
        });
        
        const dummyDeliverable = new Deliverable();
        dummyDeliverable.id = 'skip-no-subtasks';
        dummyDeliverable.title = 'N/A - Single Deliverable Task';
        dummyDeliverable.type = 'comprehensive_report';
        return dummyDeliverable;
      }

      // 🚀 FETCH DEPLOYMENT TASKS (Siblings in the same project)
      // Master Report must know about deployment even if it was run as a separate/sibling task.
      const deploymentTasks = await this.taskRepo.find({
        where: {
          project: { id: parentTask.project.id },
          requiredTool: 'deploy_to_cloudflare'
        }
      });

      // Get all subtask deliverables
      const subtaskDeliverables = subtasks.flatMap(st => st.deliverables || []);

      logger.info('📦 Aggregating subtask deliverables into master', {
        parentTaskId,
        subtaskCount: subtasks.length,
        deliverableCount: subtaskDeliverables.length,
      });

      // Check if master already exists
      let masterDeliverable = await this.deliverableRepo.findOne({
        where: { taskId: parentTaskId, isMaster: true },
      });

      if (masterDeliverable) {
        // Update existing master
        masterDeliverable = await this.updateMasterDeliverable(masterDeliverable, subtasks, subtaskDeliverables, deploymentTasks);
      } else {
        // Create new master
        masterDeliverable = await this.createMasterDeliverable(parentTask, subtasks, subtaskDeliverables, deploymentTasks);
      }

      logger.info('✅ Master deliverable created/updated', {
        masterDeliverableId: masterDeliverable.id,
        parentTaskId,
      });

      return masterDeliverable;
    } catch (error) {
      logger.error('❌ Failed to create/update master deliverable', {
        error: error instanceof Error ? error.message : 'Unknown error',
        parentTaskId,
      });
      throw error;
    }
  }

  /**
   * 🆕 Create New Master Deliverable
   */
  private async createMasterDeliverable(
    parentTask: Task,
    subtasks: Task[],
    subtaskDeliverables: Deliverable[],
    deploymentTasks: Task[] = []
  ): Promise<Deliverable> {
    const masterReport = await this.generateComprehensiveReport(parentTask, subtasks, subtaskDeliverables);

    // 🛑 Check if task was cancelled/deleted before creating master deliverable
    try {
      const { AgentOrchestrator } = await import('./AgentOrchestrator');
      if (await AgentOrchestrator.isTaskCancelled(parentTask.id)) {
        logger.warn('🛑 Parent task was cancelled/deleted, skipping master deliverable creation', {
          taskId: parentTask.id,
        });
        throw new Error('Task was cancelled or deleted');
      }
    } catch (error) {
      // If import fails or task is cancelled, check database
      const taskExists = await this.taskRepo.count({ where: { id: parentTask.id } });
      if (!taskExists) {
        logger.warn('⚠️ Parent task was deleted, skipping master deliverable creation', {
          taskId: parentTask.id,
        });
        throw new Error('Task was deleted');
      }
    }

    const masterDeliverable = this.deliverableRepo.create({
      type: 'comprehensive_report' as DeliverableType,
      title: `Comprehensive Report: ${parentTask.title}`,
      description: `Complete research and analysis report for ${parentTask.title}. This report includes findings from ${subtasks.length} research activities.`,
      taskId: parentTask.id,
      generatedBy: subtasks[0]?.assignedTo?.id || null,
      isMaster: true,
      isFeatured: true,
      content: {
        data: masterReport.data,
        formats: {
          html: masterReport.html,
          markdown: masterReport.markdown,
          json: masterReport.data,
        },
        metadata: {
          toolUsed: 'master_report_generator',
          generatedBy: 'MasterDeliverableService',
          dataSource: 'hybrid',
          confidence: this.calculateAverageConfidence(subtaskDeliverables),
          processingTime: Date.now(),
          // 🚀 Include deployment info if available
          // 🚀 Include deployment info if available (check subtasks AND project deployment tasks)
          ...this.extractDeploymentInfo([...subtasks, ...deploymentTasks]),
        },
      },
      display: {
        previewable: true,
        downloadable: true,
        exportFormats: ['html', 'pdf', 'markdown', 'json'],
      },
      relatedDeliverables: subtaskDeliverables.map(d => d.id),
    });

    try {
    return await this.deliverableRepo.save(masterDeliverable);
    } catch (error: any) {
      // 🛡️ Handle foreign key violations gracefully (task was deleted during save)
      if (error?.code === '23503' || error?.message?.includes('foreign key constraint')) {
        logger.warn('⚠️ Foreign key violation when creating master deliverable (task was deleted)', {
          taskId: parentTask.id,
          errorCode: error?.code,
          errorMessage: error?.message,
        });
        throw new Error('Task was deleted during master deliverable creation');
      }
      throw error; // Re-throw if it's a different error
    }
  }

  /**
   * 🔄 Update Existing Master Deliverable
   */
  private async updateMasterDeliverable(
    masterDeliverable: Deliverable,
    subtasks: Task[],
    subtaskDeliverables: Deliverable[],
    deploymentTasks: Task[] = []
  ): Promise<Deliverable> {
    const parentTask = await this.taskRepo.findOne({
      where: { id: masterDeliverable.taskId },
    });

    if (!parentTask) {
      throw new Error(`Parent task not found for master deliverable ${masterDeliverable.id}`);
    }

    const masterReport = await this.generateComprehensiveReport(parentTask, subtasks, subtaskDeliverables);

    masterDeliverable.content = {
      data: masterReport.data,
      formats: {
        html: masterReport.html,
        markdown: masterReport.markdown,
        json: masterReport.data,
      },
      metadata: {
        ...masterDeliverable.content.metadata,
        confidence: this.calculateAverageConfidence(subtaskDeliverables),
        processingTime: Date.now(),
        // 🚀 Include deployment info if available
        // 🚀 Include deployment info if available (check subtasks AND project deployment tasks)
        ...this.extractDeploymentInfo([...subtasks, ...deploymentTasks]),
      },
    };

    masterDeliverable.relatedDeliverables = subtaskDeliverables.map(d => d.id);
    masterDeliverable.updatedAt = new Date();

    try {
    return await this.deliverableRepo.save(masterDeliverable);
    } catch (error: any) {
      // 🛡️ Handle foreign key violations gracefully (task was deleted during save)
      if (error?.code === '23503' || error?.message?.includes('foreign key constraint')) {
        logger.warn('⚠️ Foreign key violation when updating master deliverable (task was deleted)', {
          taskId: masterDeliverable.taskId,
          deliverableId: masterDeliverable.id,
          errorCode: error?.code,
          errorMessage: error?.message,
        });
        throw new Error('Task was deleted during master deliverable update');
      }
      throw error; // Re-throw if it's a different error
    }
  }

  /**
   * 📊 Generate Comprehensive Report
   * 
   * This is the CORE function - it creates a professional, actionable report
   * from all subtask results.
   * 
   * ✅ PROFESSIONAL: AI-powered, human-like report generation
   */
  private async generateComprehensiveReport(
    parentTask: Task,
    subtasks: Task[],
    deliverables: Deliverable[]
  ): Promise<{ data: any; html: string; markdown: string }> {
    // Group deliverables by type
    const interviews = deliverables.filter(d => d.type === 'user_interview');
    const journeyMaps = deliverables.filter(d => d.type === 'journey_map');
    // ✅ FIX: Group all design deliverables (wireframes and high-fidelity UI)
    const designs = deliverables.filter(d => 
      d.type === 'wireframe' || 
      d.type === 'ui_design' || 
      d.type === 'mockup' || 
      d.type === 'prototype' ||
      d.type === 'landing_page'
    );
    const surveys = deliverables.filter(d => d.type === 'survey_results');

    // Extract key insights from all deliverables
    const allInsights = this.extractKeyInsights(deliverables);
    const allQuotes = this.extractQuotes(deliverables);
    const allRecommendations = this.extractRecommendations(deliverables);
    
    // ✅ NEW: Extract total participant count
    const totalParticipants = this.extractTotalParticipants(deliverables);

    // Get agent who created the deliverables (for persona-based writing)
    const agent = subtasks[0]?.assignedTo || null;

    // ✅ PROFESSIONAL: Generate human-like executive summary with AI
    const executiveSummary = await this.generateExecutiveSummary(parentTask, allInsights, agent, {
      recommendations: allRecommendations,
      deliverableCount: deliverables.length,
      deliverables,
    });

    const data = {
      projectTitle: parentTask.title,
      projectDescription: parentTask.description,
      locale: LocalizationService.detectLocale(`${parentTask.title} ${parentTask.description || ''}`),
      completedDate: new Date().toISOString(),
      researchActivities: subtasks.length,
      totalParticipants, // ✅ NEW
      totalDeliverables: deliverables.length,
      executiveSummary,
      keyFindings: allInsights,
      keyInsights: allInsights, // ✅ FIX: Add keyInsights for HTML render compatibility
      userQuotes: allQuotes,
      recommendations: allRecommendations,
      deliverablesSummary: {
        interviews: interviews.length,
        journeyMaps: journeyMaps.length,
        wireframes: designs.length, // Total design screens
        surveys: surveys.length,
      },
      // ✅ NEW: Pass full design objects for grouping in HTML
      wireframes: designs.map(d => ({
        id: d.id,
        title: d.title,
        content: d.content,
        type: d.type
      })),
      detailedFindings: this.extractDetailedFindings(deliverables),
    };

    const html = this.renderComprehensiveHTML(data);
    const markdown = this.renderComprehensiveMarkdown(data);

    return { data, html, markdown };
  }

  /**
   * 📝 Render Professional HTML Report
   */
  private renderComprehensiveHTML(data: any): string {
    const t = LocalizationService.getTranslations(data.locale);
    
    return `
<!DOCTYPE html>
<html lang="${data.locale || 'en'}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${data.projectTitle} - ${t.reportTitle}</title>
  <style>
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      line-height: 1.6;
      color: #0f1013;
      margin: 0 auto;
      padding: 40px 20px;
      background: #f8f9fa;
      overflow-x: hidden;
    }
    .report-container {
      background: #ffffff;
      border-radius: 12px;
      padding: 48px;
      box-shadow: 0px 4px 16px rgba(0, 0, 0, 0.05);
      border: 1px solid #e7e7e9;
      overflow-x: hidden;
    }
    .header {
      border-bottom: 3px solid #6172f3;
      padding-bottom: 24px;
      margin-bottom: 32px;
    }
    .header h1 {
      font-size: 24px;
      font-weight: 700;
      margin: 0 0 12px 0;
      color: #0f1013;
    }
    .header .subtitle {
      font-size: 14px;
      color: #636466;
      margin: 0;
    }
    .meta-info {
      display: flex;
      gap: 24px;
      margin-top: 16px;
      font-size: 14px;
      color: #636466;
    }
    .meta-info span {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .section {
      margin-bottom: 48px;
    }
    .section h2 {
      font-size: 18px;
      font-weight: 700;
      margin: 0 0 20px 0;
      color: #0f1013;
    }
    .section h3 {
      font-size: 16px;
      font-weight: 600;
      margin: 32px 0 16px 0;
      color: #0f1013;
    }
    .executive-summary {
      background: #f8f9ff;
      border-left: 4px solid #6172f3;
      padding: 24px;
      border-radius: 8px;
      margin: 24px 0;
    }
    .key-findings {
      background: #ffffff;
      border: 1px solid #e7e7e9;
      border-radius: 8px;
      padding: 0;
      overflow: hidden;
    }
    .finding-item {
      padding: 20px 24px;
      border-bottom: 1px solid #e7e7e9;
    }
    .finding-item:last-child {
      border-bottom: none;
    }
    .finding-item strong {
      font-size: 16px;
      color: #0f1013;
      display: block;
      margin-bottom: 8px;
    }
    .finding-item p {
      margin: 0;
      color: #636466;
      line-height: 1.6;
    }
    .quote {
      background: #fff9e6;
      border-left: 4px solid #ffc107;
      padding: 16px 20px;
      margin: 16px 0;
      border-radius: 6px;
      font-style: italic;
      color: #636466;
    }
    .recommendations {
      background: #f0fdf4;
      border: 1px solid #d1fae5;
      border-radius: 8px;
      padding: 24px;
    }
    .recommendations li {
      margin-bottom: 12px;
      line-height: 1.6;
      color: #0f1013;
    }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 20px;
      margin: 24px 0;
    }
    .stat-card {
      background: #f8f9fa;
      border: 1px solid #e7e7e9;
      border-radius: 8px;
      padding: 20px;
      text-align: center;
    }
    .stat-card .number {
      font-size: 32px;
      font-weight: 700;
      color: #6172f3;
      margin-bottom: 8px;
    }
    .stat-card .label {
      font-size: 14px;
      color: #636466;
    }
    /* ✅ Interview Styles (moved from individual interviews to avoid duplication) */
    .deliverable-interview {
      font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      line-height: 1.6;
      color: #0f1013;
      max-width: 900px;
      margin: 0 auto;
      padding: 20px;
    }
    .deliverable-interview h1 {
      font-size: 20px;
      font-weight: 700;
      margin-bottom: 8px;
      color: #0f1013;
      letter-spacing: -0.5px;
    }
    .deliverable-interview h2 {
      font-size: 16px;
      font-weight: 600;
      margin-top: 32px;
      margin-bottom: 16px;
      color: #0f1013;
      border-bottom: 2px solid #e7e7e9;
      padding-bottom: 8px;
    }
    .deliverable-interview h2:first-of-type {
      margin-top: 24px;
    }
    .deliverable-interview h3 {
      font-size: 14px;
      font-weight: 600;
      margin-top: 20px;
      margin-bottom: 10px;
      color: #0f1013;
    }
    .deliverable-interview h4 {
      font-size: 13px;
      font-weight: 600;
      margin-top: 16px;
      margin-bottom: 8px;
      color: #0f1013;
    }
    .deliverable-interview h5 {
      font-size: 12px;
      font-weight: 600;
      margin-top: 12px;
      margin-bottom: 6px;
      color: #636466;
    }
    .deliverable-interview p {
      margin-bottom: 12px;
      color: #636466;
      font-size: 14px;
    }
    .deliverable-interview ul, .deliverable-interview ol {
      margin-bottom: 16px;
      padding-left: 24px;
    }
    .deliverable-interview li {
      margin-bottom: 8px;
      color: #636466;
      font-size: 14px;
      line-height: 1.7;
    }
    .deliverable-interview strong {
      color: #0f1013;
      font-weight: 600;
    }
    .deliverable-interview code {
      font-family: 'SF Mono', Monaco, Consolas, monospace;
      font-size: 13px;
      background: #f8f9fa;
      padding: 2px 6px;
      border-radius: 3px;
    }
    .deliverable-interview blockquote {
      margin: 16px 0;
      padding: 12px 20px;
      border-left: 4px solid #6172f3;
      background: #f8f9ff;
      font-style: italic;
      color: #636466;
      border-radius: 6px;
    }
    .deliverable-interview hr {
      border: none;
      border-top: 1px solid #e7e7e9;
      margin: 24px 0;
    }
    /* ✅ Interview Template Components - Design System Updated */
    .interview-container {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      color: #0f1013;
      padding: 0;
      background: #ffffff;
      border-radius: 8px;
      overflow: hidden;
    }
    .interview-header {
      background: linear-gradient(135deg, #3538cd 0%, #6172f3 100%);
      padding: 32px 24px;
      text-align: center;
      color: #ffffff;
      margin-bottom: 0;
    }
    .interview-title {
      font-size: 20px;
      font-weight: 700;
      color: #ffffff;
      margin-bottom: 6px;
      letter-spacing: -0.02em;
    }
    .interview-subtitle {
      font-size: 14px;
      color: #ffffff;
      opacity: 0.9;
      font-weight: 400;
    }
    /* ✅ Participant Profile Styles */
    .participant-profile {
      background: #f8f8f8;
      border: 2px solid #e7e7e9;
      border-radius: 12px;
      padding: 24px;
      margin: 24px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
    }
    .section-title {
      font-size: 16px;
      font-weight: 600;
      color: #0f1013;
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 2px solid #e7e7e9;
    }
    .section-icon {
      font-size: 18px;
      line-height: 1;
    }
    .content {
      padding: 32px 24px;
    }
    .section {
      margin-bottom: 40px;
    }
    .section:last-child {
      margin-bottom: 0;
    }
    .insights-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 12px;
    }
    .insight-card {
      background: #f8f8f8;
      border: 1px solid #e7e7e9;
      border-radius: 8px;
      padding: 16px;
      transition: all 0.2s ease;
      position: relative;
      overflow: hidden;
    }
    .insight-card::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      width: 3px;
      height: 100%;
      background: #6172f3;
      opacity: 0;
      transition: opacity 0.2s ease;
    }
    .insight-card:hover {
      border-color: #6172f3;
      box-shadow: 0 2px 8px rgba(97, 114, 243, 0.1);
      transform: translateY(-2px);
    }
    .insight-card:hover::before {
      opacity: 1;
    }
    .insight-text {
      font-size: 13px;
      line-height: 1.6;
      color: #636466;
      font-weight: 400;
    }
    .quote-card {
      background: linear-gradient(135deg, #e0eaff 0%, #ffffff 100%);
      border-left: 4px solid #6172f3;
      padding: 20px 24px;
      margin: 12px 0;
      border-radius: 8px;
      position: relative;
    }
    .quote-card::before {
      content: '"';
      position: absolute;
      top: 12px;
      left: 8px;
      font-size: 48px;
      font-family: Georgia, serif;
      color: #6172f3;
      opacity: 0.2;
      line-height: 1;
    }
    .quote-text {
      font-style: italic;
      color: #0f1013;
      font-size: 14px;
      line-height: 1.7;
      padding-left: 20px;
    }
    /* ✅ Sentiment Grid */
    .sentiment-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 16px;
    }
    .sentiment-card {
      background: #f8f8f8;
      border: 1px solid #e7e7e9;
      border-radius: 8px;
      padding: 20px;
    }
    .sentiment-card h4 {
      font-size: 14px;
      font-weight: 600;
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .sentiment-list {
      list-style: none;
      padding: 0;
    }
    .sentiment-list li {
      font-size: 13px;
      line-height: 1.6;
      color: #636466;
      padding-left: 16px;
      position: relative;
      margin-bottom: 8px;
    }
    .sentiment-list li::before {
      content: '•';
      position: absolute;
      left: 0;
      color: #6172f3;
      font-weight: 700;
    }
    /* ✅ Recommendations */
    .recommendation-list {
      list-style: none;
      counter-reset: recommendation;
      padding: 0;
    }
    .recommendation-item {
      counter-increment: recommendation;
      font-size: 13px;
      line-height: 1.7;
      color: #636466;
      padding: 12px 16px 12px 44px;
      background: #f8f8f8;
      border-radius: 8px;
      margin-bottom: 10px;
      position: relative;
      border-left: 3px solid #6172f3;
    }
    .recommendation-item::before {
      content: counter(recommendation);
      position: absolute;
      left: 12px;
      top: 50%;
      transform: translateY(-50%);
      width: 24px;
      height: 24px;
      background: #6172f3;
      color: #ffffff;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 700;
    }
    /* ✅ Transcript Toggle */
    .transcript-toggle {
      width: 100%;
      background: #f8f8f8;
      border: 1px solid #e7e7e9;
      border-radius: 8px;
      padding: 16px 20px;
      font-size: 14px;
      font-weight: 600;
      color: #0f1013;
      display: flex;
      justify-content: space-between;
      align-items: center;
      cursor: pointer;
      transition: all 0.2s ease;
      font-family: inherit;
    }
    .transcript-toggle:hover {
      background: #e0eaff;
      border-color: #6172f3;
    }
    .transcript-content {
      max-height: 0;
      overflow: hidden;
      transition: max-height 0.4s cubic-bezier(0.4, 0, 0.2, 1);
    }
    .transcript-content.open {
      max-height: 8000px;
    }
    .transcript-exchange {
      margin-top: 16px;
      padding: 16px;
      background: #f8f8f8;
      border-radius: 8px;
      border-left: 3px solid transparent;
    }
    .transcript-exchange:nth-child(odd) {
      border-left-color: #6172f3;
    }
    .transcript-exchange:nth-child(even) {
      border-left-color: #c3c3c4;
    }
    .transcript-speaker {
      font-weight: 600;
      color: #6172f3;
      font-size: 13px;
      margin-bottom: 8px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .transcript-text {
      color: #636466;
      font-size: 13px;
      line-height: 1.7;
    }
    /* ✅ Responsive SVG Styles - ONLY for Customer Journey Map, Mind Map, and Flowchart */
    * {
      box-sizing: border-box;
    }
    /* ✅ Default SVG style: preserve aspect ratio, no width forcing */
    svg {
      max-width: 100%;
      height: auto;
      display: block;
      margin: 0 auto;
    }
    /* ✅ ONLY Customer Journey Map, Mind Map, Flowchart, and User Flow: Force width to 100% */
    .deliverable-journey-map svg,
    .deliverable-mind-map svg,
    .deliverable-flowchart svg {
      max-width: 100% !important;
      width: 100% !important;
      height: auto !important;
      display: block !important;
      margin: 0 auto;
    }
    /* ✅ Wireframe container: Keep original size, center it */
    .wireframe-container {
      display: flex;
      justify-content: center;
      align-items: center;
      width: 100%;
      overflow-x: auto;
    }
    .wireframe-container svg {
      max-width: 100%;
      width: auto !important; /* Preserve original width */
      height: auto;
      display: block;
    }
    /* ✅ Section SVG border for CJM, Mind Map, Flowchart, and User Flow only */
    .deliverable-journey-map svg,
    .deliverable-mind-map svg,
    .deliverable-flowchart svg {
      border: 1px solid #e7e7e9;
      border-radius: 8px;
      background: #ffffff;
      overflow: hidden;
    }
    .section {
      overflow-x: hidden;
      max-width: 100%;
      width: 100%;
    }
    .section > div {
      overflow-x: hidden;
      max-width: 100%;
    }
    /* ✅ TASK 5 & 6: Chart/Data Visualization Styles */
    .deliverable-chart {
      font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      max-width: 100%;
      overflow-x: hidden;
    }
    .deliverable-chart h2 {
      font-size: 16px !important;
      font-weight: 600 !important;
      margin: 0 0 16px 0 !important;
      color: #0f1013;
    }
    .deliverable-chart h3 {
      font-size: 14px !important;
      font-weight: 600 !important;
      margin: 24px 0 12px 0 !important;
      color: #0f1013;
    }
    .chart-svg-container {
      width: 100%;
      max-width: 100%;
      overflow-x: auto;
      overflow-y: hidden;
      margin: 16px 0;
      padding: 16px;
      background: #ffffff;
      border: 1px solid #e7e7e9;
      border-radius: 8px;
    }
    .chart-svg-container svg {
      width: 100% !important;
      height: auto !important;
      max-width: 100% !important;
      display: block;
      margin: 0 auto;
    }
    .chart-data-table {
      margin-top: 24px;
      overflow-x: auto;
    }
    .chart-data-table table {
      width: 100%;
      border-collapse: collapse;
      font-size: 14px;
    }
    .chart-data-table th {
      background: #f8f9fa;
      padding: 10px;
      text-align: left;
      font-weight: 600;
      border: 1px solid #e7e7e9;
    }
    .chart-data-table td {
      padding: 10px;
      border: 1px solid #e7e7e9;
    }
    /* ✅ TASK 7: Mind Map responsive fix */
    .mind-map-container {
      width: 100%;
      max-width: 100%;
      overflow-x: auto;
      overflow-y: hidden;
      margin: 16px 0;
    }
    .mind-map-container svg {
      min-width: 800px;
      width: 100%;
      height: auto;
    }
    /* ✅ View Toggle Button Styles */
    .view-toggle-container {
      display: flex;
      gap: 8px;
      background: #f8f9fa;
      padding: 4px;
      border-radius: 8px;
      border: 1px solid #e7e7e9;
    }
    .view-toggle-btn {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 16px;
      border: none;
      background: transparent;
      color: #636466;
      font-size: 13px;
      font-weight: 500;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      border-radius: 6px;
      cursor: pointer;
      transition: all 0.2s ease;
    }
    .view-toggle-btn:hover {
      background: #ffffff;
      color: #0f1013;
    }
    .view-toggle-btn.active {
      background: #6172f3;
      color: #ffffff;
      box-shadow: 0 2px 4px rgba(97, 114, 243, 0.2);
    }
    .view-toggle-btn svg {
      width: 16px;
      height: 16px;
    }
    /* ✅ Professional Report Styles - DEFAULT VIEW */
    .professional-report {
      display: block; /* 🔥 DEFAULT: Show professional report by default */
    }
    .professional-report.hidden {
      display: none !important;
    }
    .gallery-view {
      display: none; /* 🔥 HIDDEN: Gallery view is secondary option */
    }
    .gallery-view.active {
      display: block !important;
    }
    /* 🔥 ALWAYS HIDE: Ensure hidden class works */
    .hidden {
      display: none !important;
    }
    .report-toc {
      background: #f8f9ff;
      border: 1px solid #e7e7e9;
      border-radius: 8px;
      padding: 24px;
      margin-bottom: 32px;
    }
    .report-toc h3 {
      margin: 0 0 16px 0;
      font-size: 16px;
      font-weight: 600;
      color: #0f1013;
    }
    .report-toc ul {
      list-style: none;
      padding: 0;
      margin: 0;
    }
    .report-toc li {
      margin-bottom: 8px;
    }
    .report-toc a {
      color: #6172f3;
      text-decoration: none;
      font-size: 14px;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 0;
      transition: color 0.2s;
    }
    .report-toc a:hover {
      color: #3538cd;
      text-decoration: underline;
    }
    .report-section-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 48px 0 24px 0;
      padding-bottom: 12px;
      border-bottom: 2px solid #6172f3;
    }
    .report-section-header h2 {
      margin: 0;
      font-size: 20px;
      font-weight: 700;
      color: #0f1013;
    }
    .report-section-icon {
      width: 32px;
      height: 32px;
      background: #6172f3;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      color: #ffffff;
    }
    /* ✅ Wireframe Comparison Grid */
    .wireframe-comparison-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
      gap: 24px;
      margin: 24px 0;
    }
    .wireframe-comparison-item {
      background: #ffffff;
      border: 2px solid #e7e7e9;
      border-radius: 8px;
      padding: 20px;
      transition: all 0.2s ease;
    }
    .wireframe-comparison-item:hover {
      border-color: #6172f3;
      box-shadow: 0 4px 12px rgba(97, 114, 243, 0.1);
      transform: translateY(-2px);
    }
    .wireframe-comparison-item.recommended {
      border-color: #10b981;
      border-width: 3px;
      position: relative;
    }
    .wireframe-comparison-item.recommended::before {
      content: '✅ RECOMMENDED';
      position: absolute;
      top: -12px;
      left: 20px;
      background: #10b981;
      color: #ffffff;
      padding: 4px 12px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.5px;
    }
    .wireframe-label {
      font-size: 14px;
      font-weight: 600;
      color: #0f1013;
      margin-bottom: 12px;
      display: block;
    }
    .wireframe-pros-cons {
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid #e7e7e9;
    }
    .wireframe-pros, .wireframe-cons {
      margin-bottom: 12px;
    }
    .wireframe-pros h5, .wireframe-cons h5 {
      font-size: 12px;
      font-weight: 600;
      margin: 0 0 6px 0;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .wireframe-pros h5 {
      color: #10b981;
    }
    .wireframe-cons h5 {
      color: #dc2626;
    }
    .wireframe-pros ul, .wireframe-cons ul {
      margin: 0;
      padding-left: 20px;
      font-size: 13px;
      line-height: 1.6;
    }
    .wireframe-pros li {
      color: #636466;
    }
    .wireframe-cons li {
      color: #636466;
    }
    /* ✅ Recommendation Box */
    .recommendation-box {
      background: linear-gradient(135deg, #f0fdf4 0%, #ffffff 100%);
      border: 2px solid #10b981;
      border-radius: 12px;
      padding: 24px;
      margin: 24px 0;
    }
    .recommendation-box h3 {
      margin: 0 0 16px 0;
      font-size: 18px;
      font-weight: 700;
      color: #10b981;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .recommendation-box p {
      margin: 0 0 12px 0;
      line-height: 1.7;
      color: #0f1013;
    }
    .recommendation-reasoning {
      background: #ffffff;
      border: 1px solid #d1fae5;
      border-radius: 8px;
      padding: 16px;
      margin-top: 16px;
    }
    .recommendation-reasoning h4 {
      margin: 0 0 12px 0;
      font-size: 14px;
      font-weight: 600;
      color: #0f1013;
    }
    .recommendation-reasoning ul {
      margin: 0;
      padding-left: 20px;
      font-size: 13px;
      line-height: 1.7;
      color: #636466;
    }
    /* ✅ Wireframe Gallery / Slider */
    .wireframe-gallery {
      position: relative;
      background: #f8fafb;
      border: 1px solid #e7e7e9;
      border-radius: 12px;
      padding: 0;
      overflow: hidden;
      margin: 24px 0;
    }
    .wireframe-slider-controls {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      padding: 16px;
      background: #ffffff;
      border-bottom: 1px solid #e7e7e9;
    }
    .slider-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #e7e7e9;
      cursor: pointer;
      transition: all 0.2s;
      border: none;
    }
    .slider-dot.active {
      background: #6172f3;
      transform: scale(1.3);
    }
    .wireframe-slide {
      display: none;
      padding: 24px;
      animation: fadeIn 0.3s ease-in-out;
    }
    .wireframe-slide.active {
      display: block;
    }
    .wireframe-slide-header {
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .wireframe-slide-title {
      font-size: 16px;
      font-weight: 600;
      color: #0f1013;
    }
    .wireframe-slide-meta {
      font-size: 12px;
      color: #636466;
      background: #ffffff;
      padding: 4px 10px;
      border-radius: 20px;
      border: 1px solid #e7e7e9;
    }
    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(10px); }
      to { opacity: 1; transform: translateY(0); }
    }
  </style>
  <script>
    // ✅ Handle scroll-to-section messages from parent
    window.addEventListener('message', function(event) {
      if (event.data && event.data.action === 'scrollToSection') {
        const sectionId = event.data.sectionId;
        const element = document.getElementById(sectionId);
        if (element) {
          // ✅ FIX: Use direct scroll with offset calculation
          const elementTop = element.getBoundingClientRect().top + window.pageYOffset;
          const offsetPosition = elementTop - 80; // 80px offset for better visibility
          
          window.scrollTo({
            top: offsetPosition,
            behavior: 'smooth'
          });
        }
      }
    });
    
    // ✅ Unified toggle function for all interview transcripts
    // Uses event delegation to avoid function conflicts
    document.addEventListener('DOMContentLoaded', function() {
      document.addEventListener('click', function(e) {
        // Check if clicked element is a transcript toggle button
        if (e.target.closest('.transcript-toggle')) {
          const button = e.target.closest('.transcript-toggle');
          const content = button.nextElementSibling;
          const arrow = button.querySelector('[id^="transcript-arrow"]');
          
          if (content && content.classList.contains('transcript-content')) {
            content.classList.toggle('open');
            if (arrow) {
              arrow.textContent = content.classList.contains('open') ? '▲' : '▼';
            }
          }
        }
      });
    });
    
    // ✅ View Toggle Function (Professional Report ↔ Gallery)
    // 🔥 DEFAULT: Professional Report is shown, Gallery is hidden
    function switchView(view) {
      const galleryView = document.querySelector('.gallery-view');
      const professionalReport = document.querySelector('.professional-report');
      const galleryBtn = document.querySelector('.view-toggle-btn[data-view="gallery"]');
      const reportBtn = document.querySelector('.view-toggle-btn[data-view="report"]');
      
      if (view === 'gallery') {
        // Show gallery, hide report
        galleryView.classList.add('active');
        galleryView.classList.remove('hidden'); // Fallback
        professionalReport.classList.add('hidden');
        professionalReport.classList.remove('active'); // Fallback
        galleryBtn.classList.add('active');
        reportBtn.classList.remove('active');
        
        // Scroll to top
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (view === 'report') {
        // Show report, hide gallery
        galleryView.classList.remove('active');
        galleryView.classList.add('hidden'); // Fallback
        professionalReport.classList.remove('hidden');
        professionalReport.classList.add('active'); // Fallback
        galleryBtn.classList.remove('active');
        reportBtn.classList.add('active');
        
        // Scroll to top
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
    
    // ✅ Wireframe Gallery Switcher
    function switchWireframe(galleryId, index) {
      const gallery = document.getElementById(galleryId);
      if (!gallery) return;
      
      // Update slides
      const slides = gallery.querySelectorAll('.wireframe-slide');
      slides.forEach(s => s.classList.remove('active'));
      if (slides[index]) slides[index].classList.add('active');
      
      // Update dots
      const dots = gallery.querySelectorAll('.slider-dot');
      dots.forEach(d => d.classList.remove('active'));
      if (dots[index]) dots[index].classList.add('active');
    }
  </script>
</head>
<body>
  <div class="report-container">
    <!-- Header with View Toggle -->
    <div class="header">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16px;">
        <div style="flex: 1;">
          <h1>${data.projectTitle}</h1>
            <p class="subtitle">${t.reportTitle}</p>
        </div>
        <!-- ✅ View Toggle Button (Professional Report is DEFAULT) -->
        <div class="view-toggle-container">
          <button class="view-toggle-btn active" data-view="report" onclick="switchView('report')">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="16" y1="13" x2="8" y2="13"></line>
              <line x1="16" y1="17" x2="8" y2="17"></line>
              <polyline points="10 9 9 9 8 9"></polyline>
            </svg>
            ${t.reportTitle.split(' ')[0]}
          </button>
          <button class="view-toggle-btn" data-view="gallery" onclick="switchView('gallery')">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="3" width="7" height="7" rx="1"></rect>
              <rect x="14" y="3" width="7" height="7" rx="1"></rect>
              <rect x="14" y="14" width="7" height="7" rx="1"></rect>
              <rect x="3" y="14" width="7" height="7" rx="1"></rect>
            </svg>
            Gallery
          </button>
        </div>
      </div>
      <div class="meta-info">
        <span>📅 ${t.generatedOn} ${new Date(data.completedDate).toLocaleDateString()}</span>
        <span>📊 ${data.researchActivities} ${t.researchActivities}</span>
        <span>📦 ${data.totalDeliverables} ${t.totalDeliverables}</span>
        ${data.totalParticipants > 0 ? `<span>👥 ${data.totalParticipants} ${t.totalParticipants}</span>` : ''}
      </div>
    </div>

    <!-- ✅ GALLERY VIEW (Default) -->
    <div class="gallery-view">
    <!-- Executive Summary -->
    <div class="section" id="section-executive-summary">
      <h2>${t.executiveSummary}</h2>
      <div class="executive-summary">
        ${data.executiveSummary}
      </div>
    </div>

    <!-- Statistics -->
    ${(data.deliverablesSummary.interviews > 0 || data.deliverablesSummary.journeyMaps > 0 || data.deliverablesSummary.wireframes > 0 || data.deliverablesSummary.surveys > 0 || data.totalParticipants > 0) ? `
    <div class="section" id="section-research-overview">
      <h2>${t.researchOverview}</h2>
      <div class="stats-grid">
        ${data.deliverablesSummary.interviews > 0 ? `
        <div class="stat-card">
          <div class="number">${data.deliverablesSummary.interviews}</div>
          <div class="label">${t.userInterviews}</div>
        </div>
        ` : ''}
        ${data.deliverablesSummary.journeyMaps > 0 ? `
        <div class="stat-card">
          <div class="number">${data.deliverablesSummary.journeyMaps}</div>
          <div class="label">${t.journeyMaps}</div>
        </div>
        ` : ''}
        ${data.deliverablesSummary.wireframes > 0 ? `
        <div class="stat-card">
          <div class="number">${data.deliverablesSummary.wireframes}</div>
          <div class="label">${t.designs}</div>
        </div>
        ` : ''}
        ${data.deliverablesSummary.surveys > 0 ? `
        <div class="stat-card">
          <div class="number">${data.deliverablesSummary.surveys}</div>
          <div class="label">${t.surveys}</div>
        </div>
        ` : ''}
        ${data.totalParticipants > 0 ? `
        <div class="stat-card">
          <div class="number">${data.totalParticipants}</div>
          <div class="label">${t.totalParticipants}</div>
        </div>
        ` : ''}
      </div>
    </div>
    ` : ''}

    <!-- Key Findings -->
    ${data.keyFindings.length > 0 ? `
    <div class="section" id="section-key-findings">
      <h2>${t.keyFindings}</h2>
      <div class="key-findings">
        ${data.keyFindings.map((finding: string, idx: number) => {
          // 🔥 FIX: Convert markdown ** to HTML <strong>
          const htmlFinding = finding
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>') // Bold
            .replace(/\*(.+?)\*/g, '<em>$1</em>'); // Italic
          return `
          <div class="finding-item">
            <p>${idx + 1}. ${htmlFinding}</p>
          </div>`;
        }).join('')}
      </div>
    </div>
    ` : ''}

    <!-- User Quotes -->
    ${data.userQuotes.length > 0 ? `
    <div class="section" id="section-user-quotes">
      <h2>${t.userQuotes}</h2>
      ${data.userQuotes.slice(0, 5).map((quote: string) => `
        <div class="quote">"${quote}"</div>
      `).join('')}
    </div>
    ` : ''}

    <!-- Recommendations -->
    ${data.recommendations.length > 0 ? `
    <div class="section" id="section-recommendations">
      <h2>${t.recommendations}</h2>
      <div class="recommendations">
        <ul>
          ${data.recommendations.map((rec: string) => `<li>${this.formatRecommendation(rec)}</li>`).join('')}
        </ul>
      </div>
    </div>
    ` : ''}

    <!-- Detailed Findings -->
    <div class="section" id="section-detailed-findings">
      <h2>${t.detailedFindings}</h2>
      ${data.detailedFindings}
    </div>
    </div> <!-- End of gallery-view -->

    <!-- ✅ PROFESSIONAL REPORT VIEW -->
    <div class="professional-report">
      <!-- Executive Summary -->
      <div class="report-section">
        <div class="report-section-header">
          <span class="report-section-icon">📋</span>
          <h2>${t.executiveSummary}</h2>
        </div>
        <div class="executive-summary">
          ${data.executiveSummary}
        </div>
      </div>

      <!-- Key Findings -->
      ${data.keyInsights.length > 0 ? `
      <div class="report-section">
        <div class="report-section-header">
          <span class="report-section-icon">💡</span>
          <h2>${t.keyFindings}</h2>
        </div>
        <ul style="list-style: none; padding: 0;">
          ${data.keyInsights.map((insight: string, index: number) => `
            <li style="margin-bottom: 16px; padding: 16px; background: #f8f9fa; border-radius: 8px; border-left: 3px solid #6172f3;">
              <span style="font-weight: 600; color: #6172f3; margin-right: 8px;">${index + 1}.</span>
              ${insight}
            </li>
          `).join('')}
        </ul>
      </div>
      ` : ''}

      <!-- Research Deliverables -->
      <div class="report-section">
        <div class="report-section-header">
          <span class="report-section-icon">📊</span>
          <h2>${t.researchOverview}</h2>
        </div>
        <p style="margin-bottom: 24px; color: #636466; font-size: 14px; line-height: 1.6;">
          ${t.nextStepsDescription}
        </p>

        <!-- ✅ WIREFRAME GALLERY (Grouped) -->
        ${(() => {
          const wireframes = data.wireframes || [];
          if (wireframes.length === 0) return '';
          
          return `
          <div class="section-subtitle" style="margin: 32px 0 16px 0; font-size: 16px; font-weight: 600; color: #0f1013; display: flex; align-items: center; gap: 8px;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>
            ${t.designs} (${wireframes.length} ${t.screens})
          </div>
          <div class="wireframe-gallery" id="global-wireframe-gallery">
            <div class="wireframe-slider-controls">
              ${wireframes.map((_: any, i: number) => `
                <button class="slider-dot ${i === 0 ? 'active' : ''}" onclick="switchWireframe('global-wireframe-gallery', ${i})" title="${t.screens} ${i + 1}"></button>
              `).join('')}
            </div>
            ${wireframes.map((wf: any, i: number) => `
              <div class="wireframe-slide ${i === 0 ? 'active' : ''}" id="wf-slide-${i}">
                <div class="wireframe-slide-header">
                  <div class="wireframe-slide-title">${wf.title}</div>
                  <div class="wireframe-slide-meta">${t.screens} ${i + 1} ${data.locale === 'tr' ? 'içinden' : 'of'} ${wireframes.length}</div>
                </div>
                <div class="wireframe-container" style="background: white; border-radius: 8px; border: 1px solid #e7e7e9; overflow: hidden;">
                  ${wf.content?.formats?.svg || '<p style="padding: 40px; text-align: center; color: #636466;">Screen content missing</p>'}
                </div>
              </div>
            `).join('')}
          </div>
          `;
        })()}

        <!-- Non-wireframe deliverables -->
        ${data.detailedFindings}
      </div>

      <!-- Recommendations -->
      ${data.recommendations.length > 0 ? `
      <div class="report-section">
        <div class="report-section-header">
          <span class="report-section-icon">✅</span>
          <h2>${t.recommendations}</h2>
        </div>
        <ol style="list-style: none; counter-reset: recommendation; padding: 0;">
          ${data.recommendations.map((rec: string) => `
            <li class="recommendation-box" style="counter-increment: recommendation; margin-bottom: 16px; padding: 20px 20px 20px 56px; background: #f8f9fa; border-radius: 8px; border-left: 4px solid #10b981; position: relative;">
              <span style="position: absolute; left: 16px; top: 50%; transform: translateY(-50%); width: 32px; height: 32px; background: #10b981; color: #ffffff; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px;">
                <span style="content: counter(recommendation);">${data.recommendations.indexOf(rec) + 1}</span>
              </span>
              <p style="margin: 0; color: #0f1013; font-size: 14px; line-height: 1.7;">${this.formatRecommendation(rec)}</p>
            </li>
          `).join('')}
        </ol>
      </div>
      ` : ''}

      <!-- Conclusion -->
      <div class="report-section" style="background: linear-gradient(135deg, #f8f9ff 0%, #ffffff 100%); border: 2px solid #6172f3; border-radius: 12px; padding: 32px; margin-top: 32px;">
        <div class="report-section-header">
          <span class="report-section-icon">🎯</span>
          <h2>${t.nextSteps}</h2>
        </div>
        <p style="color: #636466; font-size: 14px; line-height: 1.7; margin: 0;">
          ${t.nextStepsDescription}
        </p>
      </div>
    </div> <!-- End of professional-report -->

  </div> <!-- End of report-container -->
</body>
</html>
    `.trim();
  }

  /**
   * 📝 Render Markdown Report
   */
  private renderComprehensiveMarkdown(data: any): string {
    const t = LocalizationService.getTranslations(data.locale);
    
    return `
# ${data.projectTitle}

**${t.reportTitle}**

---

## ${t.executiveSummary}

${data.executiveSummary}

---

## ${t.researchOverview}

- **${t.researchActivities}**: ${data.researchActivities}
- **${t.totalDeliverables}**: ${data.totalDeliverables}
- **${t.userInterviews}**: ${data.deliverablesSummary.interviews}
- **${t.journeyMaps}**: ${data.deliverablesSummary.journeyMaps}
- **${t.designs}**: ${data.deliverablesSummary.wireframes}
- **${t.surveys}**: ${data.deliverablesSummary.surveys}
${data.totalParticipants > 0 ? `- **${t.totalParticipants}**: ${data.totalParticipants}` : ''}

---

## ${t.keyFindings}

${data.keyFindings.map((finding: any, idx: number) => `
${idx + 1}. **${finding.title || finding}**
   ${finding.detail || finding}
`).join('\n')}

---

## ${t.userQuotes}

${data.userQuotes.slice(0, 5).map((quote: string) => `> "${quote}"`).join('\n\n')}

---

## ${t.recommendations}

${data.recommendations.map((rec: string, idx: number) => `${idx + 1}. ${rec}`).join('\n')}

---

## ${t.detailedFindings}

${data.detailedFindings}

---

*${t.generatedOn} ${new Date(data.completedDate).toLocaleDateString()}*
    `.trim();
  }

  /**
   * 🔍 Extract Key Insights
   * 🛡️ PRODUCTION: Now uses RobustContentParser for multiple fallback strategies
   */
  private extractKeyInsights(deliverables: Deliverable[]): string[] {
    const insights: string[] = [];

    // Filter out non-research deliverable types to prevent technical findings leaking into Research
    const NON_RESEARCH_TYPES = new Set([
      'mind_map', 'chart', 'erd', 'flowchart', 'user_flow',
      'database_schema', 'technical_architecture', 'wireframe',
      'ui_design', 'landing_page', 'site_map', 'information_architecture',
    ]);

    for (const d of deliverables) {
      if (NON_RESEARCH_TYPES.has(d.type)) continue;
      // 🛡️ PRODUCTION: Use robust parser with fallbacks
      const parsed = RobustContentParser.parseContent(d.content?.data);
      
      if (parsed.confidence < 50) {
        logger.warn('⚠️ Low confidence parsing deliverable for insights', {
          deliverableId: d.id,
          confidence: parsed.confidence,
          fallbackUsed: parsed.fallbackUsed,
        });
        // Continue anyway - we might still extract something useful
      }
      
      const parsedData = parsed.data;
      
      // 🆕 FIX: Handle Mind Maps (extract from branches)
      if (d.type === 'mind_map' && parsedData?.branches) {
        const centralIdea = parsedData.centralIdea || parsedData.title || 'Concept Map';
        insights.push(`Central Focus: ${centralIdea}`);
        
        // Extract branch names and their children as insights
        parsedData.branches.forEach((branch: any) => {
          if (branch.name) {
            insights.push(`${branch.name} identified as key theme`);
          }
          if (Array.isArray(branch.children)) {
            branch.children.forEach((child: any) => {
              if (child.text || child.name) {
                const text = child.text || child.name;
                const description = child.description || '';
                insights.push(`${text}${description ? ': ' + description : ''}`);
              }
            });
          }
        });
      }
      
      // 🆕 FIX: Handle Charts (extract summary insights from data)
      if (d.type === 'chart' && parsedData?.data) {
        const title = parsedData.title || 'Data Analysis';
        insights.push(`Analysis: ${title}`);
        
        // Extract top data points
        if (Array.isArray(parsedData.data)) {
          const sortedData = [...parsedData.data].sort((a: any, b: any) => (b.value || 0) - (a.value || 0));
          sortedData.slice(0, 3).forEach((item: any) => {
            if (item.label && item.value !== undefined) {
              insights.push(`${item.label}: ${item.value} (key data point)`);
            }
          });
        }
      }
      
      // ✅ STEP 2: Extract insights from various structures (handle both strings and objects)
      // Try keyInsights first (array or single)
      if (Array.isArray(parsedData?.keyInsights)) {
        parsedData.keyInsights.forEach((insight: any) => {
          if (typeof insight === 'string') {
            insights.push(insight);
          } else if (typeof insight === 'object' && insight) {
            // ✅ FIX: Format object as readable text (no JSON.stringify!)
            const text = this.formatInsightObject(insight);
            if (text) insights.push(text);
          }
        });
      } else if (parsedData?.keyInsights) {
        if (typeof parsedData.keyInsights === 'string') {
          insights.push(parsedData.keyInsights);
        }
      }
      // Try findings
      else if (Array.isArray(parsedData?.findings)) {
        parsedData.findings.forEach((finding: any) => {
          if (typeof finding === 'string') {
            insights.push(finding);
          } else if (typeof finding === 'object' && finding) {
            // ✅ FIX: Format object as readable text (no JSON.stringify!)
            const text = this.formatInsightObject(finding);
            if (text) insights.push(text);
          }
        });
      } else if (parsedData?.findings) {
        if (typeof parsedData.findings === 'string') {
          insights.push(parsedData.findings);
        }
      }
      // Try insights
      else if (Array.isArray(parsedData?.insights)) {
        parsedData.insights.forEach((insight: any) => {
          if (typeof insight === 'string') {
            insights.push(insight);
          } else if (typeof insight === 'object' && insight) {
            // ✅ FIX: Format object as readable text (no JSON.stringify!)
            const text = this.formatInsightObject(insight);
            if (text) insights.push(text);
          }
        });
      } else if (parsedData?.insights) {
        if (typeof parsedData.insights === 'string') {
          insights.push(parsedData.insights);
        }
      }
      
      logger.info('🔍 Extracted insights from deliverable', {
        deliverableId: d.id,
        type: d.type,
        insightsCount: insights.length,
      });
    }

    const uniqueInsights = insights.filter(Boolean); // Remove null/undefined
    logger.info('✅ Total unique insights extracted', { count: uniqueInsights.length });
    return uniqueInsights;
  }

  /**
   * 💬 Extract Quotes
   */
  private extractQuotes(deliverables: Deliverable[]): string[] {
    const quotes: string[] = [];

    for (const d of deliverables) {
      let parsedData = d.content?.data;
      
      // ✅ Parse if stringified JSON
      if (typeof parsedData === 'string') {
        try {
          parsedData = JSON.parse(parsedData);
        } catch (e) {
          continue;
        }
      }
      
      // ✅ FIX: Handle both string and object quotes
      // Extract quotes from various structures
      if (Array.isArray(parsedData?.quotes)) {
        parsedData.quotes.forEach((quote: any) => {
          if (typeof quote === 'string') {
            quotes.push(quote);
          } else if (typeof quote === 'object' && quote) {
            // Extract text from object (quote.text, quote.quote, quote.content, etc.)
            const text = quote.text || quote.quote || quote.content || JSON.stringify(quote);
            quotes.push(text);
          }
        });
      } else if (parsedData?.quotes) {
        if (typeof parsedData.quotes === 'string') {
          quotes.push(parsedData.quotes);
        }
      }
      
      if (Array.isArray(parsedData?.notableQuotes)) {
        parsedData.notableQuotes.forEach((quote: any) => {
          if (typeof quote === 'string') {
            quotes.push(quote);
          } else if (typeof quote === 'object' && quote) {
            const text = quote.text || quote.quote || quote.content || JSON.stringify(quote);
            quotes.push(text);
          }
        });
      } else if (parsedData?.notableQuotes) {
        if (typeof parsedData.notableQuotes === 'string') {
          quotes.push(parsedData.notableQuotes);
        }
      }
    }

    // Remove duplicates and clean
    return [...new Set(quotes)].filter(Boolean).slice(0, 10); // Top 10 quotes
  }

  /**
   * 👥 Extract Total Participants
   */
  private extractTotalParticipants(deliverables: Deliverable[]): number {
    let count = 0;
    const projectInterviews = deliverables.filter(d => d.type === 'user_interview');
    const projectSurveys = deliverables.filter(d => d.type === 'survey_results');

    // From Interviews
    for (const d of projectInterviews) {
      const parsed = RobustContentParser.parseContent(d.content?.data);
      const data = parsed.data;
      if (data?.participants && typeof data.participants === 'number') {
        count += data.participants;
      } else if (data?.interviews && Array.isArray(data.interviews)) {
        count += data.interviews.length;
      } else {
        count += 1; // Fallback: each interview deliverable is at least 1 person
      }
    }

    // From Surveys
    for (const d of projectSurveys) {
      const parsed = RobustContentParser.parseContent(d.content?.data);
      const data = parsed.data;
      if (data?.totalParticipants && typeof data.totalParticipants === 'number') {
        count += data.totalParticipants;
      } else if (data?.respondents && typeof data.respondents === 'number') {
        count += data.respondents;
      } else if (data?.data && Array.isArray(data.data) && data.data.length > 5) {
        // If it's a list of responses, count them
        count += data.data.length;
      }
    }

    return count;
  }

  /**
   * 💡 Extract Recommendations
   */
  private extractRecommendations(deliverables: Deliverable[]): string[] {
    const recommendations: string[] = [];

    for (const d of deliverables) {
      let parsedData = d.content?.data;
      
      // ✅ Parse if stringified JSON
      if (typeof parsedData === 'string') {
        try {
          parsedData = JSON.parse(parsedData);
        } catch (e) {
          continue;
        }
      }
      
      // ✅ FIX: Handle both string and object recommendations
      // Extract recommendations from various structures
      if (Array.isArray(parsedData?.recommendations)) {
        parsedData.recommendations.forEach((rec: any) => {
          if (typeof rec === 'string') {
            // 🧹 CLEAN: Remove leading numbers/dots and markdown bold
            const cleanRec = rec.replace(/^[\.\-\s\d\*\#]+\s*/, '').replace(/\*\*/g, '').trim();
            if (cleanRec) recommendations.push(cleanRec);
          } else if (typeof rec === 'object' && rec) {
            // Extract text from object
            const text = rec.description || rec.body || rec.text || rec.recommendation || rec.content || rec.title || '';
            if (text && typeof text === 'string') {
               const cleanText = text.replace(/^[\.\-\s\d\*\#]+\s*/, '').replace(/\*\*/g, '').trim();
               if (cleanText) recommendations.push(cleanText);
            }
          }
        });
      } else if (parsedData?.recommendations) {
        if (typeof parsedData.recommendations === 'string') {
          const cleanRec = parsedData.recommendations.replace(/^[\.\-\s\d\*\#]+\s*/, '').replace(/\*\*/g, '').trim();
          if (cleanRec) recommendations.push(cleanRec);
        }
      }
    }

    // Remove duplicates and clean
    return [...new Set(recommendations)].filter(Boolean).slice(0, 15); // Top 15 recommendations
  }

  /**
   * ✨ Format Insight Object to Human-Readable Text
   * 
   * Converts JSON objects like {"finding": "...", "details": "..."}
   * into readable text format
   */
  private formatInsightObject(obj: any): string | null {
    // Try common patterns
    if (obj.finding && obj.details) {
      // Pattern: {"finding": "...", "details": "..."}
      return `${obj.finding} (${obj.details})`;
    }
    
    if (obj.finding) {
      return obj.finding;
    }
    
    if (obj.insight && obj.detail) {
      return `${obj.insight} (${obj.detail})`;
    }
    
    if (obj.text || obj.insight || obj.content || obj.title) {
      return obj.text || obj.insight || obj.content || obj.title;
    }
    
    if (obj.detail || obj.details) {
      return obj.detail || obj.details;
    }
    
    // ❌ If we can't extract meaningful text, log warning and skip
    logger.warn('⚠️ Could not format insight object to text', { 
      keys: Object.keys(obj),
      sample: JSON.stringify(obj).substring(0, 100) 
    });
    return null;
  }

  /**
   * 📊 Calculate Average Confidence
   */
  private calculateAverageConfidence(deliverables: Deliverable[]): number {
    if (deliverables.length === 0) return 85;

    const confidences = deliverables
      .map(d => d.content?.metadata?.confidence || 85)
      .filter(c => c > 0);

    return confidences.length > 0
      ? Math.round(confidences.reduce((a, b) => a + b, 0) / confidences.length)
      : 85;
  }

  /**
   * 📋 Generate Executive Summary (AI-Powered, Human-Based)
   * ✅ PROFESSIONAL: Uses agent persona to generate natural, human-like summaries
   */
  private async generateExecutiveSummary(
    parentTask: Task,
    insights: any[],
    agent: any,
    context?: { recommendations?: string[]; deliverableCount?: number; deliverables?: Deliverable[] }
  ): Promise<string> {
    try {
      // Build report-specific prompt (formal consultant tone, no conversational preambles)
      const persona = agent ? PersonaEngine.buildPersona(agent) : null;
      const personaPrompt = agent
        ? `You are ${agent.name}, a ${persona!.seniority} ${persona!.role} preparing a formal consulting report.

# WRITING STYLE
- Write as a professional consultant delivering a polished report to a client
- Use third-person tone ("The analysis reveals..." not "I found...")
- Start directly with substantive content — NO conversational preambles
- NEVER begin with "Okay", "Sure", "Here is", "Here's", "Let me", "Great", or similar
- Do not narrate your reasoning process ("I think", "I believe", "Let me explain")
- Be specific and data-driven: reference actual findings, scores, names, and percentages
- Maintain authoritative, confident tone appropriate for ${persona!.seniority}-level expertise`
        : '';

      // Extract context data for richer summary
      const recommendations = context?.recommendations || [];
      const deliverableCount = context?.deliverableCount || 0;
      const deliverables = context?.deliverables || [];
      const competitorNames = deliverables
        .filter(d => d.type === 'competitor_analysis')
        .flatMap(d => {
          const data = (d.content as any)?.data;
          const comps = data?.competitors || data?.competitorProfiles || [];
          return Array.isArray(comps) ? comps.map((c: any) => c.name).filter(Boolean) : [];
        }).slice(0, 5);
      const personaNames = deliverables
        .filter(d => d.type === 'persona')
        .map(d => {
          const data = (d.content as any)?.data;
          return data?.persona?.name || data?.name || d.title;
        }).filter(Boolean).slice(0, 5);

      const prompt = `Write an executive summary for this UX research project.

**Project**: ${parentTask.title}
**Description**: ${parentTask.description || 'See title'}
**Key Insights Found**: ${insights.length} insights
**Recommendations**: ${recommendations.length} actionable recommendations
**Total Deliverables**: ${deliverableCount}
${competitorNames.length > 0 ? `**Competitors Analyzed**: ${competitorNames.join(', ')}` : ''}
${personaNames.length > 0 ? `**User Personas**: ${personaNames.join(', ')}` : ''}

Write a thorough, professional executive summary with 4-5 structured paragraphs:

1. **Project Context**: What was researched and why — set the scene with the project goals and scope.
2. **Key Findings Overview**: Summarize the ${insights.length} most important insights discovered. Be specific — reference actual data points.
3. **Competitive Landscape**: ${competitorNames.length > 0 ? `Summarize the competitive positioning vs ${competitorNames.join(', ')}. Highlight key differentiators and gaps.` : 'Summarize competitive positioning if relevant.'}
4. **User Insights**: ${personaNames.length > 0 ? `Reference personas (${personaNames.join(', ')}) and their key needs/pain points.` : 'Summarize user needs and pain points discovered.'}
5. **Recommendations Preview**: Tease the top 2-3 recommendations from the ${recommendations.length} identified.

Quality requirements:
- Each paragraph should be 3-5 sentences with specific details, not generic filler
- Reference actual deliverable names, competitor names, and data points where possible
- Write in a warm but professional tone — as a senior consultant presenting to a client
- Minimum 300 words total across all paragraphs

Write the executive summary as natural HTML paragraphs (use <p> tags). Start directly with substantive content — no preambles.`;

      const response = await UnifiedAIService.complete({
        taskTitle: 'Generate Executive Summary',
        taskDescription: 'Professional executive summary for research report',
        systemPrompt: personaPrompt,
        userPrompt: prompt,
        agentRole: agent?.role || 'ux_researcher',
        agentSeniority: agent?.seniorityLevel || 'mid',
        priority: 'quality',
        temperature: 0.6,
        workspaceId: parentTask.project?.workspace?.id,
      });

      return response.content || this.getFallbackExecutiveSummary(parentTask, insights.length);
    } catch (error) {
      logger.error('Failed to generate AI executive summary, using fallback', {
        error: error instanceof Error ? error.message : 'Unknown',
        taskId: parentTask.id,
      });
      return this.getFallbackExecutiveSummary(parentTask, insights.length);
    }
  }

  /**
   * Fallback executive summary (if AI fails)
   */
  private getFallbackExecutiveSummary(parentTask: Task, insightCount: number): string {
    return `
      <p>This comprehensive report presents the findings from user research conducted for the <strong>${parentTask.title}</strong> project.</p>
      <p>Our research team conducted multiple activities including user interviews, journey mapping, and competitive analysis to understand user needs, pain points, and opportunities.</p>
      <p><strong>Key highlights:</strong></p>
      <ul>
        <li>${insightCount} key insights identified across all research activities</li>
        <li>Multiple user personas and journey maps created to guide design decisions</li>
        <li>Actionable recommendations provided for immediate implementation</li>
      </ul>
      <p>This report synthesizes all findings into a cohesive narrative to guide the product development process.</p>
    `;
  }

  /**
   * 📊 Extract Detailed Findings
   */
  private extractDetailedFindings(deliverables: Deliverable[]): string {
    let html = '';
    
    // ✅ FIX: Remove duplicates by ID first
    const uniqueById = Array.from(
      new Map(deliverables.map(d => [d.id, d])).values()
    );
    
    // ✅ FIX: Remove duplicates by taskId + title + type
    // CRITICAL: Only filter duplicates WITHIN the same task, not across different subtasks!
    const seenKeys = new Map<string, Deliverable>();
    const uniqueDeliverables: Deliverable[] = [];

    // First pass: Identify duplicates and select the "best" one
    for (const d of uniqueById) {
      const normalizedTitle = (d.title || '').trim().toLowerCase();
      
      // 🔒 SINGLETON TYPES: Only allow ONE of these per report
      // If multiple exist (e.g. from retries or multiple subtasks), keep the one with larger content
      const isSingleton = [
        'competitor_analysis',
        'swot_analysis', 
        'lean_canvas',
        'project_proposal',
        'business_model_canvas'
      ].includes(d.type);

      // Key generation
      let key = '';
      if (isSingleton) {
        // For singletons, key is just the type. We only want ONE competitor analysis.
        key = `singleton-${d.type}`;
      } else {
        // For others (interviews, wireframes), key includes title. 
        // We ignore taskId to deduplicate same-named deliverables from different subtasks.
        key = `${d.type}-${normalizedTitle}`;
      }

      if (seenKeys.has(key)) {
        const existing = seenKeys.get(key)!;
        
        // Strategy: Keep the one with clearer content (longer JSON data or HTML)
        const existingSize = JSON.stringify(existing.content).length;
        const newSize = JSON.stringify(d.content).length;

        if (newSize > existingSize) {
          // Replace existing with new (larger/better) version
          seenKeys.set(key, d);
          logger.info('🔄 Replacing duplicate deliverable with better version', { 
            type: d.type, 
            title: d.title,
            oldId: existing.id,
            newId: d.id 
          });
        } else {
          logger.info('⏭️ Skipping duplicate/inferior deliverable', { 
            type: d.type, 
            title: d.title,
            id: d.id 
          });
        }
      } else {
        seenKeys.set(key, d);
      }
    }

    // Convert map values back to array
    const deduplicatedList = Array.from(seenKeys.values());

    // ✅ TASK 2: Filter out empty/failed deliverables
    const validDeliverables = deduplicatedList.filter(d => {
      // Skip if no content at all
      if (!d.content) return false;

      // 🔍 Specific check for empty Competitor Analysis
      if (d.type === 'competitor_analysis') {
        const data = d.content.data || {};
        const competitors = data.competitors || data.competitorProfiles || [];
        const opportunities = data.opportunities || [];
        // If it has 0 competitors and 0 opportunities, it's effectively empty
        if (competitors.length === 0 && opportunities.length === 0) {
           logger.info('⏭️ Skipping empty competitor_analysis', { id: d.id });
           return false;
        }
      }

      // 🔍 Specific check for empty Survey Results
      if (d.type === 'survey_results') {
        const data = d.content.data || {};
        const responses = data.responses || data.results || [];
        if (responses.length === 0) {
           logger.info('⏭️ Skipping empty survey_results', { id: d.id });
           return false;
        }
      }
      
      // Skip mind maps with no branches (empty/failed)
      if (d.type === 'mind_map') {
        try {
          let mapData = d.content?.data;
          if (typeof mapData === 'string') {
            mapData = JSON.parse(mapData);
          }
          if (!mapData?.branches || mapData.branches.length === 0) {
            return false;
          }
        } catch (e) {
          return false;
        }
      }
      
      // Skip interviews with no actual interview data
      if (d.type === 'user_interview') {
        try {
          let interviewData = d.content?.data;
          if (typeof interviewData === 'string') {
            interviewData = JSON.parse(interviewData);
          }
          // Skip if no transcript and no insights
          if (!interviewData?.transcript && !interviewData?.keyInsights && !interviewData?.insights) {
            return false;
          }
        } catch (e) {
          return false;
        }
      }
      
      // Skip if no valid format (html, svg, or markdown)
      const hasValidFormat = 
        (d.content.formats?.html && d.content.formats.html.trim().length > 0) ||
        (d.content.formats?.svg && d.content.formats.svg.trim().length > 0) ||
        (d.content.formats?.markdown && d.content.formats.markdown.trim().length > 0);

      // JSON-only deliverables (like analysis) are valid if they have data
      if (!hasValidFormat) {
         if (d.type.includes('analysis') || d.type === 'survey_results') {
            return !!d.content.data;
         }
         return false;
      }
      
      return true;
    });
    // ✅ TASK 3: Sort deliverables in logical order
    // Order: user_interview → competitor_analysis → survey_results/research_report → mind_map → chart/wireframe/journey_map
    const typeOrder: Record<string, number> = {
      'user_interview': 1,
      'competitor_analysis': 2,
      'survey_results': 3,
      'research_report': 4,
      'mind_map': 5,
      'chart': 6,
      'wireframe': 7,
      'journey_map': 8,
      'other': 9,
    };
    
    const sortedDeliverables = validDeliverables.sort((a, b) => {
      const orderA = typeOrder[a.type] || typeOrder['other'];
      const orderB = typeOrder[b.type] || typeOrder['other'];
      
      // If same type, sort by creation date (oldest first)
      if (orderA === orderB) {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      
      return orderA - orderB;
    });
    
    logger.info('📦 Processing detailed findings', {
      totalDeliverables: deliverables.length,
      uniqueById: uniqueById.length,
      resultAfterDeduplication: deduplicatedList.length,
      validDeliverables: validDeliverables.length,
      sortedDeliverables: sortedDeliverables.length,
      duplicatesByIdRemoved: deliverables.length - uniqueById.length,
      duplicatesByTitleTypeRemoved: uniqueById.length - deduplicatedList.length,
      invalidRemoved: deduplicatedList.length - validDeliverables.length,
    });

    for (const d of sortedDeliverables) {
      // ✅ FIX: Skip wireframes in the main list, as they are now grouped in the Gallery
      // Use "as string" to avoid DeliverableType literal mismatch error
      if ((d.type as string) === 'wireframe') {
        logger.info('⏭️ Skipping wireframe in detailed findings list (handled by gallery)', { deliverableId: d.id });
        continue;
      }
      // ✅ FIXED: Use the pre-generated HTML/SVG formats from DeliverableService
      let content = '';
      
      // 🔍 DEBUG: Log what we're receiving
      logger.info('🔍 Processing deliverable for detailed findings', {
        deliverableId: d.id,
        type: d.type,
        title: d.title,
        hasFormatsHtml: !!d.content?.formats?.html,
        hasFormatsSvg: !!d.content?.formats?.svg,
        hasFormatsMarkdown: !!d.content?.formats?.markdown,
        dataType: typeof d.content?.data,
      });
      
      // 1. PRIORITY: Try formats.html (already generated by DeliverableService)
      if (d.content?.formats?.html && typeof d.content.formats.html === 'string' && d.content.formats.html.trim().length > 0) {
        content = d.content.formats.html;
        
        // ✅ FIX NESTED HTML: Remove DOCTYPE, html, head, body tags when embedding
        // These cause invalid HTML structure in master report
        content = content.replace(/<!DOCTYPE[^>]*>/gi, '');
        content = content.replace(/<\/?html[^>]*>/gi, '');
        content = content.replace(/<head[^>]*>[\s\S]*?<\/head>/gi, '');
        content = content.replace(/<\/?body[^>]*>/gi, '');
        
        // ✅ FIX CSS DUPLICATION: Remove style tags from interview HTML (styles are in master report)
        if (d.type === 'user_interview') {
          // Remove <style>...</style> blocks to avoid CSS duplication
          content = content.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
          
          // ✅ FIX SCRIPT CONFLICTS: Remove script tags (we'll add unified version in master)
          content = content.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
        }
        
        logger.info('✅ Using formats.html (cleaned)', { deliverableId: d.id, contentLength: content.length });
      }
      // 2. Try formats.svg (for journey maps, wireframes)
      else if (d.content?.formats?.svg && typeof d.content.formats.svg === 'string' && d.content.formats.svg.trim().length > 0) {
        // ✅ FIX: Wrap wireframe SVG in wireframe-container div
        if (d.type === 'wireframe') {
          content = `<div class="wireframe-container">${d.content.formats.svg}</div>`;
        } else {
          content = d.content.formats.svg;
        }
        logger.info('✅ Using formats.svg', { deliverableId: d.id, contentLength: content.length, type: d.type });
      }
      // 3. Try formats.markdown and convert to HTML
      else if (d.content?.formats?.markdown && typeof d.content.formats.markdown === 'string' && d.content.formats.markdown.trim().length > 0) {
        content = this.markdownToHTML(d.content.formats.markdown);
        logger.info('✅ Using formats.markdown (converted to HTML)', { deliverableId: d.id, contentLength: content.length });
      }
      // 4. Fallback: Skip if no valid content
      else {
        logger.warn('⚠️ No valid format found for deliverable - SKIPPING', {
          deliverableId: d.id,
          type: d.type,
          title: d.title,
          availableFormats: d.content?.formats ? Object.keys(d.content.formats) : [],
        });
        // ✅ FIX: Skip empty deliverables instead of showing "No detailed findings"
        continue;
      }
      
      // ✅ SKIP if content is empty or just whitespace
      if (!content || content.trim().length === 0) {
        logger.info('⏭️ Skipping deliverable with empty content', { deliverableId: d.id, title: d.title });
        continue;
      }
      
      // ✅ FIX: Skip error messages (tool execution failures)
      const errorPatterns = [
        /An error occurred while running the tool/i,
        /Error:.*Invalid JSON input/i,
        /Failed to.*tool/i,
        /Tool execution failed/i,
      ];
      
      if (errorPatterns.some(pattern => pattern.test(content))) {
        logger.warn('⏭️ Skipping deliverable with error message', {
          deliverableId: d.id,
          title: d.title,
          type: d.type,
        });
        continue;
      }
      
      // ✅ FIX: Skip empty/minimal SVGs (e.g. only title, no actual diagram)
      if (content.includes('<svg') && content.includes('</svg>')) {
        // Count meaningful SVG elements (rect, circle, path, line, ellipse)
        const rectCount = (content.match(/<rect/g) || []).length;
        const circleCount = (content.match(/<circle/g) || []).length;
        const pathCount = (content.match(/<path/g) || []).length;
        const lineCount = (content.match(/<line/g) || []).length;
        const ellipseCount = (content.match(/<ellipse/g) || []).length;
        const totalShapes = rectCount + circleCount + pathCount + lineCount + ellipseCount;
        
        // ✅ FIX: Skip SVG if it has < 3 shapes (likely just title/background)
        if (totalShapes < 3) {
          logger.warn('⏭️ Skipping empty/minimal SVG (< 3 shapes)', {
            deliverableId: d.id,
            title: d.title,
            type: d.type,
            totalShapes,
            rectCount,
            circleCount,
            pathCount,
          });
          continue;
        }
        
        // ✅ FIX: Skip minimal/broken IA diagrams
        if (d.type === 'information_architecture') {
          // Extract section-label text positions (most reliable indicator)
          const sectionLabelMatches = [...content.matchAll(/<text[^>]+class="section-label"[^>]+x="(\d+)"\s+y="(\d+)"/g)];
          
          // ✅ FIX: Skip IA with < 3 sections (too minimal, not professional)
          if (sectionLabelMatches.length < 3) {
            logger.warn('⏭️ Skipping minimal IA diagram (< 3 sections)', {
              deliverableId: d.id,
              title: d.title,
              sectionCount: sectionLabelMatches.length,
            });
            continue;
          }
          
          // ✅ FIX: Skip IA with overlapping sections
          if (sectionLabelMatches.length >= 3) {
            // Group labels by position
            const positionCounts = new Map<string, number>();
            
            for (const match of sectionLabelMatches) {
              const x = parseInt(match[1]);
              const y = parseInt(match[2]);
              const key = `${x},${y}`;
              positionCounts.set(key, (positionCounts.get(key) || 0) + 1);
            }
            
            // ✅ Check if majority of labels are at same position (overlap)
            const maxOverlap = Math.max(...positionCounts.values());
            const overlapThreshold = Math.ceil(sectionLabelMatches.length * 0.6); // 60% of labels
            
            if (maxOverlap >= overlapThreshold) {
              logger.warn('⏭️ Skipping broken IA diagram (section labels overlap)', {
                deliverableId: d.id,
                title: d.title,
                totalSections: sectionLabelMatches.length,
                maxOverlapAtSinglePosition: maxOverlap,
                overlapThreshold,
                uniquePositions: positionCounts.size,
              });
              continue;
            }
          }
        }
      }
      
      // ✅ FIX: Skip meeting notes for single-deliverable tasks (IA, wireframe, etc.)
      // Meeting notes are only relevant for comprehensive research projects
      if (d.type === 'meeting_notes') {
        // Check if this is a single-deliverable task by looking at sibling deliverables
        const siblingDeliverables = sortedDeliverables.filter(sd => sd.taskId === d.taskId);
        const hasSingleDeliverableType = siblingDeliverables.some(sd => 
          ['information_architecture', 'wireframe', 'flowchart', 'user_flow', 'mind_map'].includes(sd.type)
        );
        
        // Skip meeting notes if this task is focused on a single deliverable type
        if (hasSingleDeliverableType && siblingDeliverables.length <= 3) {
          logger.info('⏭️ Skipping meeting notes for single-deliverable task', {
            deliverableId: d.id,
            title: d.title,
            taskId: d.taskId,
            siblingCount: siblingDeliverables.length,
          });
          continue;
        }
        
        // Check if HTML only contains title and no actual content (agenda, notes, actionItems)
        const hasActualContent = content.includes('<h3>Agenda</h3>') || 
                                  content.includes('<h3>Notes</h3>') || 
                                  content.includes('<h3>Action Items</h3>') ||
                                  content.includes('meeting-section');
        
        // Also check for error messages in meeting notes
        const hasError = /No valid participants|cannot be organized|❌/i.test(content);
        
        if (!hasActualContent || hasError) {
          logger.info('⏭️ Skipping empty/invalid meeting notes', {
            deliverableId: d.id,
            title: d.title,
            hasActualContent,
            hasError,
          });
          continue;
        }
      }

      // ✅ Enhanced title for interviews - extract participant name
      let enhancedTitle = d.title;
      if (d.type === 'user_interview' && d.content?.data) {
        try {
          let parsedData = d.content.data;
          if (typeof parsedData === 'string') {
            parsedData = JSON.parse(parsedData);
          }
          const participantName = parsedData?.participant?.name;
          if (participantName) {
            enhancedTitle = `Interview with ${participantName} (${new Date(d.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })})`;
          }
        } catch (e) {
          // Keep original title if parsing fails
        }
      }

      // ✅ FIX: Only render description <p> if description exists
      const descriptionHTML = d.description && d.description.trim().length > 0 
        ? `<p style="color: #636466; font-size: 14px;">${d.description}</p>` 
        : '';

      // ✅ Add CSS class based on deliverable type for proper SVG styling
      const deliverableClass = this.getDeliverableCSSClass(d.type);
      
      html += `
        <div class="${deliverableClass}" style="margin-bottom: 32px; padding: 24px; background: #f8f9fa; border-radius: 8px; border: 1px solid #e7e7e9;">
          <h3 style="margin-top: 0; font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 16px; font-weight: 600; color: #0f1013;">${enhancedTitle}</h3>
          ${descriptionHTML}
          ${content}
        </div>
      `;
    }

    return html;
  }

  /**
   * 🎨 Get CSS class for deliverable based on type (for SVG styling)
   */
  private getDeliverableCSSClass(type: DeliverableType): string {
    // Only add special classes for types that need width:100% SVG styling
    if (type === 'journey_map') return 'deliverable-journey-map';
    if (type === 'mind_map') return 'deliverable-mind-map';
    if (type === 'flowchart') return 'deliverable-flowchart';
    // ✅ User Flow now uses flowchart style, so it needs the same CSS class
    if (type === 'user_flow') return 'deliverable-flowchart';
    // ✅ ERD uses flowchart style for SVG rendering
    if (type === 'erd') return 'deliverable-flowchart';
    // ✅ CRITICAL FIX: Interview needs special class for CSS to apply
    if (type === 'user_interview') return 'deliverable-interview';
    // Wireframes and other SVGs keep default styling (preserve aspect ratio)
    return '';
  }

  /**
   * 📝 Simple Markdown to HTML converter
   */
  private markdownToHTML(markdown: string): string {
    if (!markdown) return '';

    let html = markdown;

    // 🔥 FIX: Convert JSON arrays to HTML lists
    // Pattern: ["item1", "item2", "item3"]
    html = html.replace(/\[(\s*"[^"]*"(?:\s*,\s*"[^"]*")*)\s*\]/g, (_match, arrayContent) => {
      try {
        // Parse the array
        const items = JSON.parse(`[${arrayContent}]`);
        if (Array.isArray(items) && items.length > 0) {
          // Convert to HTML list
          return '<ul>' + items.map((item: string) => `<li>${item}</li>`).join('') + '</ul>';
        }
      } catch (e) {
        // If parsing fails, return original
      }
      return _match;
    });

    html = html
      // Headers
      .replace(/^### (.*$)/gim, '<h4>$1</h4>')
      .replace(/^## (.*$)/gim, '<h3>$1</h3>')
      .replace(/^# (.*$)/gim, '<h2>$1</h2>')
      // Bold
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      // Lists
      .replace(/^\d+\.\s+(.*$)/gim, '<li>$1</li>')
      .replace(/^-\s+(.*$)/gim, '<li>$1</li>')
      // Line breaks
      .replace(/\n/g, '<br>');

    return html;
  }

  /**
   * 🎨 Format Recommendation Text
   * Extracts priorities, cleans formatting, and applies markdown
   */
  private formatRecommendation(text: string): string {
    if (!text) return '';

    // 1. Remove leading artifacts like ". " or "- " or "1. "
    let cleaned = text.trim().replace(/^[\.\-\s\d]+\s*/, '');

    // 2. Extract priority and create badge
    const priorityMatch = cleaned.match(/\((Critical|High|Medium|Low)\)|\[(Critical|High|Medium|Low)\]/i);
    let badge = '';
    if (priorityMatch) {
      const priority = (priorityMatch[1] || priorityMatch[2]).toLowerCase();
      const label = priority.charAt(0).toUpperCase() + priority.slice(1);
      
      const badgeColors: Record<string, { bg: string, text: string }> = {
        critical: { bg: '#fee2e2', text: '#dc2626' },
        high: { bg: '#fef3c7', text: '#b45309' },
        medium: { bg: '#dbeafe', text: '#1e40af' },
        low: { bg: '#f0fdf4', text: '#166534' }
      };
      
      const color = badgeColors[priority] || badgeColors.medium;
      badge = `<span style="background: ${color.bg}; color: ${color.text}; padding: 2px 8px; border-radius: 12px; font-size: 11px; font-weight: 700; margin-left: 8px; text-transform: uppercase; vertical-align: middle; white-space: nowrap;">${label}</span>`;
      
      // Remove the priority from the text
      cleaned = cleaned.replace(priorityMatch[0], '').trim();
    }

    // 3. Parse markdown
    return this.markdownToHTML(cleaned) + badge;
  }

  /**
   * 🚀 Extract Deployment Info from Subtask Results
   * 
   * Checks if any subtask used deploy_to_cloudflare tool and extracts the live URL.
   * This info is added to master deliverable metadata for display in UI.
   */
  private extractDeploymentInfo(subtasks: Task[]): {
    deploymentUrl?: string;
    deploymentStatus?: 'live' | 'building' | 'failed';
    deploymentSubdomain?: string;
  } | null {
    // Look for deploy task results
    for (const subtask of subtasks) {
      if (subtask.requiredTool === 'deploy_to_cloudflare' && subtask.result) {
        try {
          const result = typeof subtask.result === 'string' 
            ? JSON.parse(subtask.result) 
            : subtask.result;
          
          if (result.success && result.url) {
            logger.info('🚀 Found deployment URL in subtask', {
              taskId: subtask.id,
              url: result.url,
              subdomain: result.subdomain,
            });
            
            return {
              deploymentUrl: result.url,
              deploymentStatus: 'live',
              deploymentSubdomain: result.subdomain,
            };
          } else if (!result.success) {
            return {
              deploymentStatus: 'failed',
            };
          }
        } catch (error) {
          logger.warn('Failed to parse deployment result', {
            taskId: subtask.id,
            error: error instanceof Error ? error.message : 'Unknown',
          });
        }
      }
    }
    
    return null;
  }
}


