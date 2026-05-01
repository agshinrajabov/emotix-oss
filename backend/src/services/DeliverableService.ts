import xss from 'xss';
import { AppDataSource } from '../config/database';
import { Deliverable, DeliverableType, ExportFormat } from '../models/Deliverable';
import { Task } from '../models/Task';
import { Agent } from '../models/Agent';
import { Wireframe } from '../models/Wireframe'; // ✅ Added for wireframe lookup
import { UIDesign } from '../models/UIDesign'; // ✅ Added for UI design lookup
import { ToolkitRenderer } from '../toolkit/renderer/ToolkitRenderer';
import { logger } from '../config/logger'; // ✅ Added logger import
import { JSONRepair } from '../utils/jsonRepair'; // ✅ Robust JSON repair
import { renderInterviewReport, InterviewData } from '../toolkit/templates/InterviewReport'; // ✅ NEW
import { DeliverableContentValidator } from './DeliverableContentValidator'; // 🛡️ PRODUCTION: Content validation
import { renderingService } from './rendering'; // 🎨 NEW: Modular rendering system
import { workflowLifecycleService } from './WorkflowLifecycleService'; // 🚀 Professional Lifecycle System
import { LocalizationService, Locale, Translations } from '../utils/LocalizationService';
import { MemoryService } from './MemoryService';
import {
  CustomerJourneyMapData,
  UserFlowData,
  MindMapData,
  ChartData,
} from '../toolkit/types';

interface ToolOutput {
  toolName: string;
  output: any;
  metadata?: {
    confidence?: number;
    dataSource?: 'real' | 'ai_generated' | 'hybrid';
    processingTime?: number;
  };
  // ✅ NEW: AI Reasoning for this tool execution
  reasoning?: {
    approach: string;
    decisions: string[];
    alternatives: string[];
    confidence: number;
    toolsUsed: string[];
    contextUsed?: string;
  };
}

interface CreateDeliverableParams {
  taskId: string;
  agentId: string;
  toolOutput: ToolOutput;
}

export class DeliverableService {
  private deliverableRepo = AppDataSource.getRepository(Deliverable);
  private taskRepo = AppDataSource.getRepository(Task);
  private agentRepo = AppDataSource.getRepository(Agent);

  /**
   * 🆕 Check if a deliverable has empty/meaningless content
   * Returns true if the deliverable should be skipped (not saved)
   */
  private checkIfDeliverableIsEmpty(type: DeliverableType, data: any): boolean {
    if (!data) return true;

    // If data is a non-empty string, it has content — not empty
    if (typeof data === 'string') {
      return data.trim().length === 0;
    }

    // Check for empty competitor analysis
    if (type === 'competitor_analysis') {
      const competitors = data.competitors || data.competitorProfiles || [];
      const opportunities = data.opportunities || [];
      const threats = data.threats || [];
      if (competitors.length === 0 && opportunities.length === 0 && threats.length === 0) {
        return true;
      }
    }

    // Check for empty survey results
    if (type === 'survey_results') {
      const responses = data.responses || data.results || [];
      if (responses.length === 0) return true;
    }

    // Check for empty interview
    if (type === 'user_interview') {
      const insights = data.insights || data.keyInsights || data.aggregatedInsights || [];
      const transcript = data.transcript || data.conversation || data.interviews || [];
      if (insights.length === 0 && transcript.length === 0) return true;
    }

    return false;
  }

  /**
   * 🧹 Clean agent chain-of-thought and tool code from content
   * Strips patterns like "Okay, I understand...", "tool_code", "Let me..."
   * that shouldn't appear in user-facing deliverables
   */
  private cleanAgentThinking(text: string): string {
    if (!text || typeof text !== 'string') return text;

    // Patterns that indicate agent thinking/reasoning (not final output)
    const thinkingPatterns = [
      // Common thinking prefixes
      /^Okay,?\s*I\s*(understand|need|will|should|'ll|have to)[^.]*\.\s*/gi,
      /^Great!?\s*[^.]*\.\s*/gi,
      /^(Let me|I'll|I will|I should|I need to)[^.]*\.\s*/gi,
      /^(First|Now|Next),?\s*(I|let me|we)[^.]*\.\s*/gi,
      /^(Alright|Sure|Perfect|Got it)[^.]*\.\s*/gi,
      
      // Tool code blocks (Gemini function calling syntax)
      /tool_code[\s\S]*?(?=\n\n|\z)/gi,
      /```tool_code[\s\S]*?```/gi,
      /\b\w+\.(search|call|invoke|execute)\([^)]*\)/g,
      
      // Thinking out loud
      /^I think[^.]*\.\s*/gi,
      /^(Looking at|Analyzing|Reviewing)[^.]*\.\s*/gi,
      /^Based on (the|my|this)[^.]*,\s*/gi,
      
      // Multi-line thinking blocks
      /^[\s\S]{0,50}I'll focus on[^.]*\.\s*/gi,
      /^[\s\S]{0,50}Let's get started!?\s*/gi,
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
   * 📚 Extract source references from tool output for metadata.references
   * Handles multiple output formats: structured objects, embedded HTML comments, etc.
   */
  private extractSourceReferences(toolOutput: ToolOutput): Array<{ title: string; url: string; snippet: string }> {
    const output = toolOutput.output;
    if (!output) return [];

    // 1. Direct sourceReferences field on the output object (trend analysis, professional docs)
    if (output.sourceReferences && Array.isArray(output.sourceReferences)) {
      return output.sourceReferences.filter(
        (ref: any) => ref && ref.title && ref.url
      );
    }

    // 2. Embedded in string output via HTML comment (competitor analysis)
    if (typeof output === 'string') {
      const match = output.match(/<!-- EMOTIX_SOURCE_REFERENCES:(.*?) -->/);
      if (match && match[1]) {
        try {
          const parsed = JSON.parse(match[1]);
          if (Array.isArray(parsed)) {
            return parsed.filter((ref: any) => ref && ref.title && ref.url);
          }
        } catch {
          // Ignore parse errors
        }
      }
    }

    // 3. Nested metadata.sourceReferences
    if (output.metadata?.sourceReferences && Array.isArray(output.metadata.sourceReferences)) {
      return output.metadata.sourceReferences.filter(
        (ref: any) => ref && ref.title && ref.url
      );
    }

    return [];
  }

  /**
   * 📋 Extract structured sections from tool output for per-section editing/regeneration
   */
  private extractStructuredSections(toolOutput: ToolOutput): Array<{ id: string; heading: string; content: string; confidence?: string }> {
    const output = toolOutput.output;
    if (!output) return [];

    // 1. Direct sections array on the output (professional documents, trend analysis)
    if (output.sections && Array.isArray(output.sections) && output.sections.length > 0) {
      return output.sections.map((section: any, index: number) => ({
        id: this.slugify(section.heading || section.title || `section-${index}`),
        heading: section.heading || section.title || `Section ${index + 1}`,
        content: section.content || section.body || '',
        confidence: section.confidence || undefined,
      }));
    }

    // 2. Trends from trend analysis tool
    if (output.trends && Array.isArray(output.trends)) {
      const sections: Array<{ id: string; heading: string; content: string; confidence?: string }> = [];

      // Executive summary
      if (output.summary) {
        sections.push({
          id: 'executive-summary',
          heading: 'Executive Summary',
          content: output.summary,
          confidence: 'high',
        });
      }

      // Each trend as a section
      for (const trend of output.trends) {
        sections.push({
          id: this.slugify(trend.name || 'trend'),
          heading: trend.name || 'Trend',
          content: trend.description || '',
          confidence: trend.confidence || undefined,
        });
      }

      return sections;
    }

    return [];
  }

  /**
   * Convert a heading string to a URL-friendly slug
   */
  private slugify(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 60);
  }

  /**
   * 📸 Create a version snapshot of a deliverable
   */
  private async createVersionSnapshot(
    deliverable: Deliverable,
    changeType: 'created' | 'edited' | 'regenerated' | 'section_regenerated',
    description?: string,
    userId?: string
  ): Promise<void> {
    try {
      const { DeliverableVersion } = await import('../models/DeliverableVersion');
      const versionRepo = AppDataSource.getRepository(DeliverableVersion);

      // Get current version number
      const latestVersion = await versionRepo
        .createQueryBuilder('v')
        .where('v.deliverableId = :deliverableId', { deliverableId: deliverable.id })
        .orderBy('v.version', 'DESC')
        .getOne();

      const newVersion = (latestVersion?.version || 0) + 1;

      // Cap at 20 versions per deliverable
      if (newVersion > 20) {
        const oldest = await versionRepo.find({
          where: { deliverableId: deliverable.id },
          order: { version: 'ASC' },
          take: newVersion - 20,
        });
        if (oldest.length > 0) {
          await versionRepo.remove(oldest);
        }
      }

      const snapshot = versionRepo.create({
        deliverableId: deliverable.id,
        version: newVersion,
        content: deliverable.content,
        changeType,
        changeDescription: description || `Version ${newVersion} (${changeType})`,
        changedBy: userId || null,
      });

      await versionRepo.save(snapshot);
      logger.info('📸 Version snapshot created', {
        deliverableId: deliverable.id,
        version: newVersion,
        changeType,
      });
    } catch (error) {
      logger.error('❌ Failed to create version snapshot', {
        deliverableId: deliverable.id,
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  /**
   * 📊 Persist project insights from deliverable tool output into DB
   * for cross-deliverable context enrichment.
   */
  private async persistProjectInsights(deliverable: Deliverable, task: any): Promise<void> {
    if (!task?.project?.id) return;

    const { ProjectInsight } = await import('../models/ProjectInsight');

    // Extract insights from the deliverable's tool output data
    const data = deliverable.content?.data;
    if (!data) return;

    const insightRepo = AppDataSource.getRepository(ProjectInsight);
    const toolName = (deliverable.content?.metadata as any)?.toolUsed || deliverable.type;

    // Build summary from available data
    let summary = '';
    let keyFindings: string[] = [];
    let recommendations: string[] = [];

    // Extract from common output patterns
    if (data.summary) summary = typeof data.summary === 'string' ? data.summary : JSON.stringify(data.summary);
    if (data.keyTakeaways && Array.isArray(data.keyTakeaways)) keyFindings = data.keyTakeaways;
    if (data.actionItems && Array.isArray(data.actionItems)) recommendations = data.actionItems;

    // Trend analysis specific
    if (data.trends && Array.isArray(data.trends)) {
      keyFindings = data.trends.map((t: any) => t.name ? `${t.name}: ${t.description?.substring(0, 100) || ''}` : '').filter(Boolean);
    }

    // Competitor analysis specific
    if (data.competitors && Array.isArray(data.competitors)) {
      keyFindings = data.competitors.map((c: any) => `${c.name}: ${c.description?.substring(0, 100) || ''}`).filter(Boolean);
    }
    if (data.opportunities && Array.isArray(data.opportunities)) {
      recommendations = data.opportunities.map((o: any) => o.title || o.description || '').filter(Boolean);
    }

    // Only save if we have something meaningful
    if (!summary && keyFindings.length === 0 && recommendations.length === 0) return;

    // Cap at 50 insights per project
    const existingCount = await insightRepo.count({ where: { projectId: task.project.id } });
    if (existingCount >= 50) {
      // Delete oldest
      const oldest = await insightRepo.find({
        where: { projectId: task.project.id },
        order: { createdAt: 'ASC' },
        take: existingCount - 49,
      });
      if (oldest.length > 0) {
        await insightRepo.remove(oldest);
      }
    }

    const insight = insightRepo.create({
      projectId: task.project.id,
      toolName,
      deliverableId: deliverable.id,
      summary: summary || `Insights from ${toolName}`,
      keyFindings,
      recommendations,
      confidence: (deliverable.content?.metadata as any)?.dataSource === 'hybrid' ? 'high' : 'medium',
    });

    await insightRepo.save(insight);
    logger.info('📊 Project insight persisted', {
      projectId: task.project.id,
      toolName,
      deliverableId: deliverable.id,
      keyFindingsCount: keyFindings.length,
    });
  }

  /**
   * 🧠 Persist agent memory from deliverable (enables recall on memory page)
   */
  private async persistAgentMemory(deliverable: Deliverable, task: any, agentId: string): Promise<void> {
    if (!task?.project) return;

    const agent = await this.agentRepo.findOne({
      where: { id: agentId },
      relations: ['workspace'],
    });
    if (!agent) return;

    // Extract insights from deliverable content
    const data = deliverable.content?.data;
    if (!data) return;

    const insights: string[] = [];
    const toolName = (deliverable.content?.metadata as any)?.toolUsed || deliverable.type;

    // Extract from common patterns
    if (data.summary && typeof data.summary === 'string') {
      insights.push(data.summary);
    }
    if (data.keyTakeaways && Array.isArray(data.keyTakeaways)) {
      insights.push(...data.keyTakeaways.filter((t: any) => typeof t === 'string'));
    }
    if (data.actionItems && Array.isArray(data.actionItems)) {
      insights.push(...data.actionItems.filter((t: any) => typeof t === 'string'));
    }
    // Trend analysis
    if (data.trends && Array.isArray(data.trends)) {
      insights.push(...data.trends.map((t: any) => t.name ? `${t.name}: ${t.description || ''}`.trim() : '').filter(Boolean));
    }
    // Competitor analysis
    if (data.competitors && Array.isArray(data.competitors)) {
      insights.push(...data.competitors.map((c: any) => `${c.name}: ${c.description || ''}`.trim()).filter(Boolean));
    }
    if (data.opportunities && Array.isArray(data.opportunities)) {
      insights.push(...data.opportunities.map((o: any) => o.title || o.description || '').filter(Boolean));
    }
    // Interview/survey findings
    if (data.findings && Array.isArray(data.findings)) {
      insights.push(...data.findings.map((f: any) => typeof f === 'string' ? f : f.finding || f.description || '').filter(Boolean));
    }
    if (data.themes && Array.isArray(data.themes)) {
      insights.push(...data.themes.map((t: any) => typeof t === 'string' ? t : t.name || t.theme || '').filter(Boolean));
    }
    // SWOT
    if (data.strengths && Array.isArray(data.strengths)) insights.push(...data.strengths.filter((s: any) => typeof s === 'string'));
    if (data.weaknesses && Array.isArray(data.weaknesses)) insights.push(...data.weaknesses.filter((s: any) => typeof s === 'string'));

    // Fallback: use title + description if no structured insights
    if (insights.length === 0 && deliverable.title) {
      insights.push(`Completed ${toolName}: ${deliverable.title}`);
    }

    if (insights.length === 0) return;

    // Cap insights to avoid overwhelming memory
    const cappedInsights = insights.slice(0, 10);

    try {
      await MemoryService.learnFromTask({
        agent,
        workspace: agent.workspace,
        task,
        insights: cappedInsights,
        outcome: {
          success: true,
          metrics: {
            insightsExtracted: cappedInsights.length,
          },
        },
      });

      logger.info('🧠 Agent memory persisted from deliverable', {
        agentId,
        taskId: task.id,
        deliverableId: deliverable.id,
        memoriesCount: cappedInsights.length,
        toolName,
      });
    } catch (err) {
      logger.error('❌ MemoryService.learnFromTask failed', {
        agentId,
        taskId: task.id,
        error: err instanceof Error ? err.message : 'Unknown',
      });
    }
  }

  /**
   * 🎯 Map tool name to deliverable type
   */
  private mapToolToDeliverableType(toolName: string): DeliverableType | null {
    const mapping: Record<string, DeliverableType> = {
      // Research tools
      conduct_ai_interview: 'user_interview',
      create_ai_survey: 'survey_results',
      conduct_ai_survey: 'survey_results', // ✨ Alias for create_ai_survey
      analyze_competitors: 'competitor_analysis',
      research_competitors: 'competitor_analysis', // ✨ Smart auto-discovery
      create_comparison_matrix: 'competitor_analysis', // Matrix maps to competitor_analysis
      get_google_analytics_data: 'analytics_report',
      create_heuristic_evaluation: 'heuristic_evaluation', // ✨ Nielsen's 10 heuristics
      create_persona: 'persona', // ✨ UX persona creation
      web_search: 'web_research', // ✨ Web search results

      // Design tools
      create_journey_map: 'journey_map',
      create_user_flow: 'user_flow',
      create_wireframe: 'wireframe',
      create_ui_design: 'ui_design', // ✨ High-fidelity UI designs
      create_flowchart: 'flowchart', // ✨ Process flow diagrams
      create_erd: 'erd', // 🗄️ Entity-Relationship Diagrams
      create_mind_map: 'mind_map',
      create_information_architecture: 'information_architecture',
      create_site_map: 'site_map',
      create_table: 'data_table', // ✨ Structured data tables

      // 🆕 NEW DELIVERABLE TOOLS
      create_slide_deck: 'slide_deck',
      create_business_model_canvas: 'business_model_canvas',
      create_landing_page: 'landing_page',
      create_multi_page_website: 'multi_page_website', // 🌐 Full multi-page websites
      create_swot_analysis: 'swot_analysis',
      create_email_template: 'email_template',
      generate_code_component: 'code_component',
      create_pitch_deck: 'pitch_deck',

      // Documentation
      organize_team_meeting: 'meeting_notes',

      // Strategic tools
      predict_industry_trends: 'trend_analysis',

      // Data
      visualize_data: 'chart',

      // 📝 Professional Response (text-based deliverables)
      generate_professional_response: 'professional_document',

      // 🚨 text_report mapping REMOVED
      // Text-only deliverables are NOT professional
      // Agents MUST use actual tools (interview, survey, map, chart, etc.)
    };

    // Tools that should NOT create deliverables (communication/internal tools)
    const noDeliverableTools = ['text_report', 'requestApproval', 'sendMessage'];
    if (noDeliverableTools.includes(toolName)) {
      return null;
    }

    return mapping[toolName] || null;
  }

  /**
   * 🔍 Extract a meaningful summary from deliverable content
   * For visual deliverables like wireframes, extracts pageName or layoutDescription
   */
  private extractDeliverableSummary(d: Deliverable): string {
    const content = d.content as any;
    const type = d.type.toLowerCase();
    const formattedType = type.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
    
    // For wireframes, extract pageName or layoutDescription
    if (type.includes('wireframe') || type.includes('ui_design')) {
      const metadata = content?.data?.metadata || content?.metadata || {};
      if (metadata.pageName) {
        return `${metadata.deviceType || 'Screen'} design: ${metadata.pageName}`;
      }
      if (metadata.layoutDescription) {
        return metadata.layoutDescription.substring(0, 100);
      }
    }
    
    // For journey maps
    if (type.includes('journey')) {
      const data = content?.data || {};
      if (data.persona || data.title) {
        return `Journey map for ${data.persona || data.title}`;
      }
    }
    
    // For personas
    if (type.includes('persona')) {
      const data = content?.data || {};
      if (data.name) {
        return `User persona: ${data.name}`;
      }
    }
    
    // For user flows
    if (type.includes('flow') || type.includes('flowchart')) {
      const data = content?.data || {};
      if (data.title) {
        return `Flow: ${data.title}`;
      }
    }
    
    // For ERD (Entity-Relationship Diagrams)
    if (type === 'erd') {
      // Try to extract title from content.formats.svg
      const svg = content?.formats?.svg;
      if (typeof svg === 'string' && svg.includes('<svg')) {
        // Try to extract title from SVG title element or erd-title class
        const titleMatch = svg.match(/class="erd-title"[^>]*>([^<]+)</);
        if (titleMatch && titleMatch[1]) {
          return `Database Schema: ${titleMatch[1]}`;
        }
      }
      // Use task title or generic name
      return 'Entity-Relationship Diagram';
    }
    
    // For SWOT, BMC, Pitch Decks
    if (['swot_analysis', 'business_model_canvas', 'pitch_deck', 'slide_deck'].includes(type)) {
      const data = content?.data || {};
      const subject = data.title || data.companyName || data.brandName || '';
      return `${formattedType}${subject ? `: ${subject}` : ''}`;
    }

    // For Strategic Vision & Trends
    if (['strategic_vision', 'trend_analysis'].includes(type)) {
      const data = content?.data || {};
      const subject = data.industry || data.productName || data.title || '';
      return `${formattedType}${subject ? `: ${subject}` : ''}`;
    }

    // For Comparison Matrix
    if (type === 'comparison_matrix') {
       const data = content?.data || {};
       if (data.ourProduct?.name) {
         return `Comparison: ${data.ourProduct.name} vs Competitors`;
       }
    }

    // Default: use description or a formatted type name
    if (d.description && d.description.length > 10) {
      return d.description.substring(0, 100);
    }
    
    return formattedType;
  }

  /**
   * 🎨 Try rendering with new modular RenderingService
   * Returns rendered output if successful, null if type not supported or rendering fails
   * 
   * NOTE: Some types require special processing (like DB lookups) that the modular
   * renderers don't handle. These are excluded and fall back to legacy processing.
   */
  private async tryModularRender(
    type: DeliverableType,
    data: any
  ): Promise<{ html?: string; svg?: string; markdown?: string; json?: any } | null> {
    // 🚫 EXCLUDE types that need special database lookup or processing
    // These types have SVG content in a separate DB table that must be fetched
    const excludedTypes: DeliverableType[] = [
      'wireframe',     // SVG stored in Wireframe entity
      'ui_design',     // SVG stored in UIDesign entity
      'user_flow',     // May need async rendering
      // journey_map now uses new unified pipeline
      'mind_map',      // Uses legacy ToolkitRenderer
    ];
    
    if (excludedTypes.includes(type)) {
      logger.debug('🔄 Type excluded from modular render, using legacy', { type });
      return null;
    }

    // Check if the rendering service supports this type
    if (!renderingService.canRender(type)) {
      return null;
    }

    try {
      const result = await renderingService.render(type, data, { includeStyles: true });
      
      if (result.success && result.output) {
        logger.debug('🎨 Modular render successful', {
          type,
          renderer: result.rendererUsed,
          renderTime: result.renderTime,
          formats: Object.keys(result.output).filter(k => result.output?.[k as keyof typeof result.output]),
        });
        return result.output;
      }
      
      logger.debug('🔄 Modular render returned no output, using legacy', { type });
      return null;
    } catch (error) {
      logger.warn('⚠️ Modular render failed, falling back to legacy', {
        type,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * 🎨 Process tool output into structured deliverable content
   */
  private async processToolOutput(
    type: DeliverableType,
    toolOutput: ToolOutput
  ): Promise<Deliverable['content']> {
    const { output, metadata } = toolOutput;
    // String-safe version for .match() calls — output may be an object from multi-screen pipeline or API errors
    const outputStr: string = typeof output === 'string' ? output : (output != null ? JSON.stringify(output) : '');

    // Initialize content structure
    const content: Deliverable['content'] = {
      data: output,
      formats: {},
      metadata: {
        toolUsed: toolOutput.toolName,
        generatedBy: '',
        dataSource: metadata?.dataSource || 'ai_generated',
        confidence: metadata?.confidence || 0.85,
        processingTime: metadata?.processingTime,
      },
    };

    // 🎨 NEW: Try modular rendering first for supported types
    const modularOutput = await this.tryModularRender(type, output);
    if (modularOutput) {
      if (modularOutput.html) content.formats.html = modularOutput.html;
      if (modularOutput.svg) content.formats.svg = modularOutput.svg;
      if (modularOutput.markdown) content.formats.markdown = modularOutput.markdown;
      content.formats.json = output;
      
      logger.info('✅ Used modular renderer', { type });
      return content;
    }

    // Type-specific processing (legacy fallback)
    switch (type) {
      case 'user_interview':
        // ✅ NEW: Use professional interview template
        content.formats.html = this.renderInterviewWithTemplate(output);
        content.formats.markdown = this.renderInterviewMarkdown(output); // Keep for backward compatibility
        content.formats.json = output;
        break;

      case 'journey_map':
        const journeyMapSVG = this.renderJourneyMapSVG(output);
        content.formats.svg = journeyMapSVG;
        content.formats.html = this.wrapSVGInHTML(journeyMapSVG, 'Customer Journey Map');
        content.formats.json = output;
        break;

      case 'user_flow':
        const userFlowSVG = await this.renderUserFlowSVG(output);
        content.formats.svg = userFlowSVG;
        content.formats.html = this.wrapSVGInHTML(userFlowSVG, 'User Flow');
        content.formats.json = output;
        break;

      case 'survey_results':
        content.formats.html = this.renderSurveyResultsHTML(output);
        content.formats.json = output;
        break;

      case 'competitor_analysis':
        content.formats.html = this.renderCompetitorAnalysisHTML(output);
        content.formats.markdown = this.renderCompetitorAnalysisMarkdown(output);
        content.formats.json = output;
        break;

      case 'analytics_report':
        content.formats.html = this.renderAnalyticsReportHTML(output);
        content.formats.json = output;
        break;

      case 'trend_analysis':
        content.formats.html = this.renderTrendAnalysisHTML(output);
        content.formats.json = output;
        break;

      case 'persona':
        // ✅ FIX: PersonaResult has nested structure {persona: {...}}
        // Unwrap nested persona object before rendering
        const personaData = output.persona || output;
        
        // 🛡️ Validation: Ensure we have minimum required fields
        const hasValidPersona = personaData && (personaData.name || personaData.goals?.length || personaData.bio);
        
        if (!hasValidPersona) {
          logger.error('❌ Persona data is empty or malformed', { 
            outputPreview: JSON.stringify(output).substring(0, 500),
            hasPersonaKey: !!output.persona,
            personaDataKeys: personaData ? Object.keys(personaData) : [],
          });
          content.formats.html = this.renderEmptyPersonaPlaceholder();
        } else {
          content.formats.html = this.renderPersonaHTML(personaData);
        }
        content.formats.json = output;
        break;


      case 'mind_map':
        const mindMapSVG = this.renderMindMapSVG(output);
        content.formats.svg = mindMapSVG;
        content.formats.html = this.wrapSVGInHTML(mindMapSVG, 'Mind Map');
        content.formats.json = output;
        break;

      case 'wireframe':
        // ✅ FIX: Wireframe SVG rendering
        // Output is the success message, extract wireframe ID and fetch SVG
        logger.info('🎨 Processing wireframe deliverable', { 
          outputPreview: typeof output === 'string' ? output.substring(0, 200) : 'non-string',
        });
        
        try {
          const wireframeIdMatch = outputStr.match(/🆔 Wireframe ID: ([a-f0-9-]+)/);
          
          if (wireframeIdMatch) {
            const wireframeId = wireframeIdMatch[1];
            logger.info('🔍 Found wireframe ID, fetching SVG', { wireframeId });
            
            const wireframeRepo = AppDataSource.getRepository(Wireframe);
            const wireframe = await wireframeRepo.findOne({ where: { id: wireframeId } });
            
            if (wireframe && wireframe.content) {
              logger.info('✅ Wireframe SVG found', { 
                wireframeId,
                contentLength: wireframe.content.length,
                hasMetadata: !!wireframe.metadata,
              });
              
              content.formats.svg = wireframe.content; // SVG content
              content.formats.html = `<div class="wireframe-container">${wireframe.content}</div>`;
              content.data = wireframe.metadata; // Store metadata instead of success message
            } else {
              logger.warn('⚠️ Wireframe not found or has no content', { wireframeId, found: !!wireframe });
            }
          } else {
            logger.warn('⚠️ Wireframe ID not found in output', { output });
          }
        } catch (err) {
          logger.error('❌ Failed to fetch wireframe SVG', { error: err });
        }
        
        content.formats.json = output;
        content.formats.markdown = output;
        break;

      case 'ui_design':
        // ✅ UI Design SVG rendering
        // Output is the success message, extract design ID and fetch SVG
        logger.info('🎨 Processing UI design deliverable', { 
          outputPreview: typeof output === 'string' ? output.substring(0, 200) : 'non-string',
        });
        
        try {
          const designIdMatch = outputStr.match(/🆔 Design ID: ([a-f0-9-]+)/);
          
          if (designIdMatch) {
            const designId = designIdMatch[1];
            logger.info('🔍 Found UI design ID, fetching SVG', { designId });
            
            const designRepo = AppDataSource.getRepository(UIDesign);
            const design = await designRepo.findOne({ where: { id: designId } });
            
            if (design && design.content) {
              logger.info('✅ UI Design SVG found', { 
                designId,
                contentLength: design.content.length,
                hasMetadata: !!design.metadata,
              });
              
              content.formats.svg = design.content; // SVG content
              content.formats.html = `<div class="ui-design-container">${design.content}</div>`;
              // ✅ FIX: Include screenName in data for title generation
              content.data = { 
                ...design.metadata, 
                screenName: design.screenName, 
                screenType: design.screenType,
                deviceType: design.deviceType
              }; 
            } else {
              logger.warn('⚠️ UI Design not found or has no content', { designId, found: !!design });
            }
          } else {
            logger.warn('⚠️ UI Design ID not found in output', { output });
          }
        } catch (err) {
          logger.error('❌ Failed to fetch UI design SVG', { error: err });
        }
        
        content.formats.json = output;
        content.formats.markdown = output;
        break;

      case 'chart':
      case 'data_table':
      case 'metrics_dashboard':
        // Data visualizations - render as SVG charts
        content.formats.svg = this.renderChartSVG(output);
        content.formats.html = this.renderChartHTML(output);
        content.formats.json = output;
        break;

      case 'information_architecture':
        const iaSVG = this.renderIASVG(output);
        content.formats.svg = iaSVG;
        content.formats.html = this.wrapSVGInHTML(iaSVG, 'Information Architecture');
        content.formats.json = output;
        break;

      case 'flowchart':
        // ✨ NEW: Flowchart rendering (direct SVG from tool)
        logger.info('📊 Processing flowchart deliverable');
        if (typeof output === 'string' && output.includes('<svg')) {
          // Direct SVG output from tool
          content.formats.svg = output;
          content.formats.html = this.wrapSVGInHTML(output, 'Flowchart');
        } else {
          logger.warn('⚠️ Flowchart output is not valid SVG', { 
            outputType: typeof output,
            hasObjectData: typeof output === 'object',
          });
        }
        content.formats.json = output;
        break;

      case 'meeting_notes':
        // ✅ FIX: Parse output if it's a string (JSON stringified)
        let meetingData = output;
        if (typeof output === 'string') {
          try {
            meetingData = JSON.parse(output);
          } catch (e) {
            // If not JSON, treat as plain text
            meetingData = { notes: output, meetingTitle: 'Meeting Notes' };
          }
        }
        content.formats.markdown = this.renderMeetingNotesMarkdown(meetingData);
        content.formats.html = this.renderMeetingNotesHTML(meetingData);
        content.formats.json = meetingData;
        break;

      case 'research_report':
      case 'design_brief':
      case 'feature_spec':
        // Text-based reports (when agent doesn't use tools)
        content.formats.markdown = this.renderTextReportMarkdown(output);
        content.formats.html = this.renderTextReportHTML(output);
        content.formats.json = { content: output };
        break;

      case 'professional_document':
        // 📝 Professional text-based deliverables (strategies, plans, documentation)
        logger.info('📝 Processing professional document deliverable', {
          title: output?.title,
          category: output?.category,
          contentLength: output?.content?.length || 0,
        });
        
        // Handle structured output from generate_professional_response tool
        if (output?.type === 'text_deliverable') {
          // Structured output from the tool
          const markdownContent = this.renderProfessionalDocumentMarkdown(output);
          content.formats.markdown = markdownContent;
          content.formats.html = this.renderProfessionalDocumentHTML(output);
          content.formats.json = output;
          content.data = {
            title: output.title,
            category: output.category,
            summary: output.summary,
            actionItems: output.actionItems || [],
            metadata: output.metadata,
          };
        } else {
          // Fallback for string output
          content.formats.markdown = typeof output === 'string' ? output : JSON.stringify(output, null, 2);
          content.formats.html = this.renderTextReportHTML(output);
          content.formats.json = output;
        }
        break;

      // 🆕 NEW DELIVERABLE TYPES
      case 'slide_deck':
      case 'pitch_deck':
        // Presentation slides - HTML output from tools
        logger.info('🎤 Processing presentation deliverable', { type });
        if (output?.html) {
          content.formats.html = output.html;
        } else if (typeof output === 'string' && output.includes('<!DOCTYPE')) {
          content.formats.html = output;
        }
        if (output?.slides) {
          content.formats.slides = {
            slides: output.slides,
            totalSlides: output.totalSlides || output.slides.length,
          };
        }
        content.formats.json = output;
        break;

      case 'business_model_canvas':
      case 'swot_analysis':
        // SVG-based business diagrams
        logger.info('📊 Processing business diagram deliverable', { type });
        if (typeof output === 'string' && output.includes('<svg')) {
          content.formats.svg = output;
          content.formats.html = this.wrapSVGInHTML(output, type === 'business_model_canvas' ? 'Business Model Canvas' : 'SWOT Analysis');
        }
        content.formats.json = output;
        break;

      case 'landing_page':
      case 'email_template':
        // HTML content from marketing tools
        logger.info('📧 Processing marketing deliverable', { type });
        if (output?.html) {
          content.formats.html = output.html;
        } else if (typeof output === 'string' && output.includes('<!DOCTYPE')) {
          content.formats.html = output;
        }
        content.formats.json = output;
        break;

      case 'multi_page_website':
        // Multi-file website from multi-page website tool
        logger.info('🌐 Processing multi-page website deliverable', { 
          type,
          fileCount: output?.files?.length || 0,
          pages: output?.pages,
        });
        // Store files array in data for AutoDeployAction
        content.data = {
          files: output?.files || [],
          pages: output?.pages || [],
          primaryUrl: output?.primaryUrl || 'index.html',
        };
        // Also store first HTML as preview
        const indexFile = output?.files?.find((f: any) => f.path === 'index.html');
        if (indexFile) {
          content.formats.html = indexFile.content;
        }
        content.formats.json = output;
        break;

      case 'code_component':
      case 'code_module':
        // Code files from generator
        logger.info('💻 Processing code deliverable', { type });
        if (output?.files) {
          content.formats.code = {
            files: output.files,
            entryPoint: output.entryPoint,
          };
        }
        content.formats.json = output;
        break;

      default:
        // Generic processing
        content.formats.json = output;
        if (typeof output === 'string') {
          content.formats.markdown = output;
        } else {
          content.formats.markdown = this.generateFallbackMarkdown(output, type);
        }
    }

    return content;
  }

  /**
   * Convert any JSON object into readable markdown as a fallback
   */
  private generateFallbackMarkdown(obj: any, type: string): string {
    if (!obj || typeof obj !== 'object') return String(obj ?? '');

    const lines: string[] = [];
    const title = obj.title || obj.name || type.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
    lines.push(`# ${title}`);
    lines.push('');

    if (obj.description || obj.summary) {
      lines.push(obj.description || obj.summary);
      lines.push('');
    }

    for (const [key, value] of Object.entries(obj)) {
      if (['title', 'name', 'description', 'summary', '_error', '_fallback'].includes(key)) continue;
      if (value === null || value === undefined) continue;

      const heading = key.replace(/([A-Z])/g, ' $1').replace(/^./, (s: string) => s.toUpperCase());

      if (Array.isArray(value)) {
        if (value.length === 0) continue;
        lines.push(`## ${heading}`);
        lines.push('');
        for (const item of value) {
          if (typeof item === 'string') {
            lines.push(`- ${item}`);
          } else if (typeof item === 'object' && item !== null) {
            const label = item.title || item.name || item.label || '';
            const desc = item.description || item.body || item.text || '';
            lines.push(`- **${label}**${desc ? `: ${desc}` : ''}`);
          }
        }
        lines.push('');
      } else if (typeof value === 'object') {
        lines.push(`## ${heading}`);
        lines.push('');
        for (const [subKey, subVal] of Object.entries(value as Record<string, unknown>)) {
          lines.push(`- **${subKey}**: ${String(subVal)}`);
        }
        lines.push('');
      } else {
        lines.push(`**${heading}**: ${String(value)}`);
        lines.push('');
      }
    }

    return lines.join('\n');
  }

  /**
   * 📦 Create deliverable from tool output
   */
  async createFromToolOutput(params: CreateDeliverableParams): Promise<Deliverable | null> {
    const { taskId, agentId, toolOutput } = params;

    // 🛑 CRITICAL: Check if task was cancelled/deleted BEFORE doing any work
    // This prevents foreign key violations when task is deleted during execution
    try {
      const { AgentOrchestrator } = await import('./AgentOrchestrator');
      if (await AgentOrchestrator.isTaskCancelled(taskId)) {
        logger.warn('🛑 Task was cancelled/deleted, skipping deliverable creation', {
          taskId,
          agentId,
          toolName: toolOutput.toolName,
        });
        return null;
      }
    } catch (error) {
      // If import fails, continue with database check below
      logger.debug('Could not check cancellation status, continuing with database check', {
        taskId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }

    // 🛡️ PRODUCTION FIX: Verify task exists BEFORE processing (prevents foreign key violations)
    // 🔧 FIX: Include 'project' relation for lifecycle actions (auto-deploy needs project context)
    const task = await this.taskRepo.findOne({ 
      where: { id: taskId },
      relations: ['project'], // 🆕 Required for AutoDeployAction
    });
    if (!task) {
      logger.warn('⚠️ Task not found when creating deliverable (task was likely deleted)', {
        taskId,
        agentId,
        toolName: toolOutput.toolName,
        note: 'Task may have been deleted during execution. Skipping deliverable creation.',
      });
      return null; // Return null instead of throwing - non-critical operation
    }


    // Map tool to deliverable type
    const type = this.mapToolToDeliverableType(toolOutput.toolName);
    if (!type) {
      // Some tools don't create deliverables (e.g., requestApproval, sendMessage)
      // This is expected behavior, not an error
      return null;
    }

    // ✅ MULTIPLE SCREENS SUPPORT: For design tools, ALWAYS create new deliverables
    // Each screen/page should be a separate deliverable, even if same type
    const isDesignTool = toolOutput.toolName === 'create_wireframe' || toolOutput.toolName === 'create_ui_design';
    
    let existingDeliverable: Deliverable | null = null;
    
    if (!isDesignTool) {
      // ✅ For non-design tools, use simple type-based deduplication (update existing in same task)
      existingDeliverable = await this.deliverableRepo.findOne({
        where: { 
          taskId, 
          type,
          generatedBy: agentId 
        }
      });

      // 🛡️ PROJECT-WIDE DEDUPLICATION: Search for same title/type in the same project
      // Different agents might create the same deliverable (e.g. "User Progress Metrics" chart)
      if (!existingDeliverable) {
        const title = toolOutput.output?.title || task.title;
        // Use parentTaskId to scope the search (or task.id if no parent)
        const rootTaskId = task.parentTaskId || task.id;

        // Find any deliverable of same Type + Title (normalized) under same Root Task
        const existingSimilar = await this.deliverableRepo.createQueryBuilder('d')
          .innerJoin('d.task', 't')
          .where('(t.parentTaskId = :rootTaskId OR t.id = :rootTaskId)', { rootTaskId })
          .andWhere('d.type = :type', { type })
          // Strict title matching (ignore case/spacing)
          .andWhere('LOWER(TRIM(d.title)) = :title', { title: title.trim().toLowerCase() })
          .getOne();

        if (existingSimilar) {
          logger.info('⏭️ STRICT DE-DUPLICATION: Skipping identical deliverable', { 
            newTitle: title,
            type,
            existingId: existingSimilar.id,
            rootTaskId
          });
          return existingSimilar;
        }
      }

    if (existingDeliverable) {
        // 🛑 Double-check task still exists before updating deliverable
        const taskStillExists = await this.taskRepo.count({ where: { id: taskId } });
        if (!taskStillExists) {
          logger.warn('⚠️ Task was deleted during deliverable update, skipping', {
            taskId,
            deliverableId: existingDeliverable.id,
          });
          return null;
        }

      logger.info('Updating existing deliverable with new content', { 
        type, 
        taskId,
        existingDeliverableId: existingDeliverable.id,
      });
      
      const processedContent = await this.processToolOutput(type, toolOutput);
      existingDeliverable.content = processedContent;
      existingDeliverable.updatedAt = new Date();
      
        try {
      await this.deliverableRepo.save(existingDeliverable);
      return existingDeliverable; // Return updated deliverable
        } catch (error: any) {
          // Handle foreign key violation gracefully
          if (error?.code === '23503' || error?.message?.includes('foreign key constraint')) {
            logger.warn('⚠️ Foreign key violation when updating deliverable (task was deleted)', {
              taskId,
              deliverableId: existingDeliverable.id,
              error: error.message,
            });
            return null;
          }
          throw error; // Re-throw if it's a different error
        }
      }
    } else {
      // ✅ For design tools, skip deduplication - always create new deliverable
      // This allows multiple screens to each have their own deliverable
      logger.info('Creating new design deliverable (multiple screens supported)', {
        type,
        toolName: toolOutput.toolName,
        taskId,
      });
    }

    // 🛡️ Verify agent exists
    const agent = await this.agentRepo.findOne({ where: { id: agentId } });

    if (!agent) {
      logger.error('❌ Agent not found when creating deliverable', {
        taskId,
        agentId,
        toolName: toolOutput.toolName,
        note: 'Agent may have been deleted. Skipping deliverable creation.',
      });
      return null; // Return null instead of throwing - non-critical operation
    }

    // 🛡️ PRODUCTION: Validate tool output before processing
    const validationResult = DeliverableContentValidator.validate(
      toolOutput.output,
      toolOutput.toolName,
      task.title,
      type // Pass deliverable type for schema-aware validation
    );

    if (!validationResult.isValid) {
      logger.error('❌ Tool output validation failed', {
        taskId,
        agentId,
        toolName: toolOutput.toolName,
        issues: validationResult.issues,
        warnings: validationResult.warnings,
        qualityScore: validationResult.qualityScore,
      });

      // 🔄 PRODUCTION: Create fallback deliverable instead of failing completely
      const fallbackContent = DeliverableContentValidator.generateFallback(
        toolOutput.toolName,
        task.title,
        toolOutput.output,
        validationResult
      );

      // Create error deliverable with fallback content  
      const errorDeliverable = new Deliverable();
      errorDeliverable.title = `${task.title} (Error)`;
      errorDeliverable.type = 'research_report';
      errorDeliverable.taskId = taskId;
      errorDeliverable.generatedBy = agentId;
      errorDeliverable.content = {
        data: fallbackContent,
        formats: {
          html: `<div style="padding: 20px; border: 1px solid #fca5a5; border-radius: 8px; background-color: #fef2f2;">
            <h3 style="color: #dc2626; margin-bottom: 10px; font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 16px; font-weight: 600;">⚠️ Deliverable Generation Failed</h3>
            <p style="color: #991b1b; margin-bottom: 10px; font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 14px;">${fallbackContent.message}</p>
            <details style="margin-top: 10px;">
              <summary style="cursor: pointer; color: #dc2626; font-weight: 600; font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 14px;">Technical Details</summary>
              <pre style="background: #fee2e2; padding: 12px; border-radius: 6px; margin-top: 10px; overflow-x: auto; font-family: 'SF Mono', Monaco, Consolas, monospace; font-size: 13px; border: 1px solid #fecaca;">${JSON.stringify(fallbackContent.technicalDetails, null, 2)}</pre>
            </details>
          </div>`,
        },
        metadata: {
          validationFailed: true,
          qualityScore: validationResult.qualityScore,
          issues: validationResult.issues,
          warnings: validationResult.warnings,
        } as any, // Extended metadata for validation tracking
      };
      // 🛡️ PRODUCTION: Set required display field
      errorDeliverable.display = {
        previewable: true,
        downloadable: false,
        exportFormats: ['html'],
      };

      try {
      await this.deliverableRepo.save(errorDeliverable);
      
      logger.warn('🔄 Created fallback error deliverable', {
        deliverableId: errorDeliverable.id,
        taskId,
        toolName: toolOutput.toolName,
      });

      return errorDeliverable; // Return error deliverable instead of null
      } catch (error: any) {
        // 🛡️ Handle foreign key violations gracefully (task was deleted during save)
        if (error?.code === '23503' || error?.message?.includes('foreign key constraint')) {
          logger.warn('⚠️ Foreign key violation when creating error deliverable (task was deleted)', {
            taskId,
            agentId,
            toolName: toolOutput.toolName,
            errorCode: error?.code,
            errorMessage: error?.message,
          });
          return null; // Task was deleted, can't create deliverable
        }
        throw error; // Re-throw if it's a different error
      }
    }

    // Log quality warnings even if valid
    if (validationResult.warnings.length > 0) {
      logger.warn('⚠️ Tool output has quality warnings', {
        taskId,
        toolName: toolOutput.toolName,
        warnings: validationResult.warnings,
        qualityScore: validationResult.qualityScore,
      });
    }

    // Process tool output with sanitized content
    const content = await this.processToolOutput(type, {
      ...toolOutput,
      output: validationResult.sanitizedContent, // Use sanitized content
    });

    // 🆕 SCHEMA VALIDATION: Validate processed data against registered schema (soft enforcement)
    const schemaResult = DeliverableContentValidator.validateAgainstSchema(type, content.data);
    if (!schemaResult.schemaValid) {
      logger.warn('⚠️ Deliverable schema validation failed (soft)', {
        taskId,
        type,
        toolName: toolOutput.toolName,
        schemaErrors: schemaResult.schemaErrors,
        scoreAdjustment: schemaResult.scoreAdjustment,
      });

      // Store schema errors in reasoning.alternatives for quality gate visibility
      if (toolOutput.reasoning) {
        toolOutput.reasoning.alternatives = [
          ...toolOutput.reasoning.alternatives,
          ...schemaResult.schemaErrors.map(e => `[Schema] ${e}`),
        ];
      }
    }

    // 🆕 EMPTY DELIVERABLE CHECK: Skip saving if content has no meaningful data
    const isEmptyDeliverable = this.checkIfDeliverableIsEmpty(type, content.data);
    if (isEmptyDeliverable) {
      logger.warn('⏭️ Skipping empty deliverable creation', {
        taskId,
        agentId,
        toolName: toolOutput.toolName,
        type,
        reason: 'Content has no meaningful data',
      });
      return null;
    }

    // Generate title and description (pass task for context)
    let title = this.generateTitle(type, toolOutput.output, task);

    // ✅ NEW: Auto-inject related deliverables into professional documents to enhance context
    if (type === 'professional_document') {
      try {
        // We need the project ID to find related tasks
        const taskWithProject = await this.taskRepo.findOne({
          where: { id: taskId },
          relations: ['project']
        });

        if (taskWithProject?.project) {
           const projectId = taskWithProject.project.id;
           
           // Find all completed tasks in this project (excluding current)
           const projectTasks = await this.taskRepo.find({
             where: { 
               project: { id: projectId },
               status: 'completed'
             },
             relations: ['deliverables', 'assignedTo'],
             order: { completedAt: 'ASC' }
           });

           // Filter and map to simple structure
           // ✅ Deduplication: Ensure we don't show the same deliverable twice
           // Strategy: Group by TITLE and keep the LATEST one (projectTasks are ASC ordered)
           const latestDeliverablesByTitle = new Map<string, any>();
           
           for (const t of projectTasks) {
              if (t.id === taskId || !t.deliverables || t.deliverables.length === 0) continue;
              const d = t.deliverables[0];
              
              // Key by lowercase title to catch casing differences
              const key = d.title.trim().toLowerCase();
              
              latestDeliverablesByTitle.set(key, {
                 id: d.id,
                 title: d.title,
                 type: d.type,
                 // ✅ FIX: Extract meaningful summary for visual deliverables
                 summary: this.extractDeliverableSummary(d),
                 // ❌ REMOVED: agentRole - users don't need to see which agent created it
                 generatedAt: d.createdAt
               });
           }
           
           // Convert back to array (values are the latest versions)
           const finalRelatedDeliverables = Array.from(latestDeliverablesByTitle.values());

           if (finalRelatedDeliverables.length > 0 && content.data) {
             // Inject into data
             content.data.relatedDeliverables = finalRelatedDeliverables;
             content.data.projectId = projectId;
             
             // 🔄 Re-render HTML to include the new section (since we just modified data)
             content.formats.html = this.renderProfessionalDocumentHTML(content.data);
             
             logger.info('📚 Injected related deliverables into report', {
               taskId,
               count: finalRelatedDeliverables.length
             });
           }
        }
      } catch (err) {
        logger.warn('⚠️ Failed to inject related deliverables', { 
           taskId,
           error: err instanceof Error ? err.message : 'Unknown' 
        });
      }
    }
    
    // ✅ WIREFRAME/UI DESIGN FIX: Use pageName or screenName from metadata if available
    if ((type === 'wireframe' || type === 'ui_design') && (content.data?.pageName || content.data?.screenName)) {
      title = content.data.pageName || content.data.screenName;
    }
    
    const description = this.generateDescription(type, toolOutput.output);

    // Determine display options
    const display = this.getDisplayOptions(type);

    // Generate thumbnail
    const thumbnail = await this.generateThumbnail(type, content);

    // ✅ NEW: Generate persona-based analysis
    let analysis = null;
    try {
      const agent = await this.agentRepo.findOne({
        where: { id: agentId },
        relations: ['workspace'],
      });

      if (agent) {
        const { AnalysisGenerator } = await import('./AnalysisGenerator');
        analysis = await AnalysisGenerator.generateAnalysis(
          content.data,
          type,
          agent,
          task?.description || task?.title
        );
        logger.info('✅ Generated persona-based analysis for deliverable', {
          agentId,
          agentName: agent.name,
          deliverableType: type,
        });
      }
    } catch (error) {
      logger.error('❌ Failed to generate analysis for deliverable', {
        error: error instanceof Error ? error.message : 'Unknown',
        agentId,
        deliverableType: type,
      });
      // Continue without analysis - not critical
    }

    // 🛑 Final check: Verify task still exists before creating deliverable
    // This prevents foreign key violations if task was deleted during processing
    const taskStillExists = await this.taskRepo.count({ where: { id: taskId } });
    if (!taskStillExists) {
      logger.warn('⚠️ Task was deleted during deliverable creation, aborting', {
        taskId,
        agentId,
        toolName: toolOutput.toolName,
        type,
      });
      return null;
    }

    // 📚 Extract source references from tool output and populate metadata.references
    const sourceReferences = this.extractSourceReferences(toolOutput);
    if (sourceReferences.length > 0) {
      content.metadata = {
        ...content.metadata,
        references: sourceReferences,
      } as any;
      logger.info('📚 Populated metadata.references from tool output', {
        taskId,
        sourceCount: sourceReferences.length,
        toolName: toolOutput.toolName,
      });
    }

    // 📋 Extract structured sections from tool output for per-section editing
    const structuredSections = this.extractStructuredSections(toolOutput);
    if (structuredSections.length > 0) {
      content.data = {
        ...content.data,
        structuredSections,
      };
      logger.info('📋 Stored structured sections for per-section editing', {
        taskId,
        sectionCount: structuredSections.length,
        toolName: toolOutput.toolName,
      });
    }

    // Create deliverable
    const deliverable = this.deliverableRepo.create({
      type,
      title,
      description,
      content,
      display,
      thumbnail,
      analysis, // ✅ Add persona-based analysis
      reasoning: toolOutput.reasoning || null, // ✅ NEW: Persist AI reasoning breakdown
      taskId,
      generatedBy: agentId,
      relatedDeliverables: [],
      isFeatured: false,
      viewCount: 0,
      downloadCount: 0,
    });

    try {
    await this.deliverableRepo.save(deliverable);

    logger.info('Deliverable created successfully', {
      type,
      taskId,
      deliverableId: deliverable.id,
      agentId,
    });

    // 📸 Create version snapshot (async, non-blocking)
    this.createVersionSnapshot(deliverable, 'created').catch(() => {});

    // ✅ NEW: Trigger auto-review (async, non-blocking)
    this.triggerAutoReview(deliverable, task).catch(err => {
      logger.error('❌ Auto-review failed', {
        deliverableId: deliverable.id,
        error: err instanceof Error ? err.message : 'Unknown',
      });
    });

    // 🚀 NEW: Trigger Workflow Lifecycle System (async, non-blocking)
    // This handles professional auto-deployment, notifications, etc.
    // 🔧 FIX: Set task relation on deliverable so lifecycle can access project context
    deliverable.task = task; // 🆕 Required for AutoDeployAction
    workflowLifecycleService.onDeliverableCreated(deliverable).catch(err => {
      logger.error('❌ Lifecycle hook failed', {
        deliverableId: deliverable.id,
        error: err instanceof Error ? err.message : 'Unknown',
      });
    });

    // 📊 Persist project insights from tool output (async, non-blocking)
    this.persistProjectInsights(deliverable, task).catch(err => {
      logger.error('❌ Insight persistence failed', {
        deliverableId: deliverable.id,
        error: err instanceof Error ? err.message : 'Unknown',
      });
    });

    // 🧠 Persist agent memory from deliverable insights (async, non-blocking)
    this.persistAgentMemory(deliverable, task, agentId).catch(err => {
      logger.error('❌ Agent memory persistence failed', {
        deliverableId: deliverable.id,
        error: err instanceof Error ? err.message : 'Unknown',
      });
    });

    return deliverable;
    } catch (error: any) {
      // 🛡️ Handle foreign key violations gracefully (task was deleted during save)
      if (error?.code === '23503' || error?.message?.includes('foreign key constraint')) {
        logger.warn('⚠️ Foreign key violation when creating deliverable (task was deleted)', {
          taskId,
          agentId,
          toolName: toolOutput.toolName,
          type,
          errorCode: error?.code,
          errorMessage: error?.message,
        });
        return null; // Return null instead of throwing - task was deleted, non-critical
      }
      // Re-throw if it's a different error
      throw error;
    }
  }

  /**
   * 🎯 Get display options based on type
   */
  private getDisplayOptions(type: DeliverableType): Deliverable['display'] {
    const baseOptions = {
      previewable: true,
      downloadable: true,
      exportFormats: ['json'] as ExportFormat[],
    };

    const typeOptions: Partial<Record<DeliverableType, ExportFormat[]>> = {
      user_interview: ['json', 'markdown', 'html', 'pdf'],
      journey_map: ['svg', 'png', 'pdf', 'json'],
      user_flow: ['svg', 'png', 'pdf', 'json'],
      survey_results: ['json', 'html', 'pdf', 'csv'],
      competitor_analysis: ['json', 'markdown', 'html', 'pdf'],
      analytics_report: ['json', 'html', 'pdf', 'csv'],
      persona: ['json', 'html', 'pdf', 'png'],
      mind_map: ['svg', 'png', 'pdf', 'json'],
      information_architecture: ['svg', 'png', 'pdf', 'json'],
      meeting_notes: ['markdown', 'html', 'pdf', 'json'],
      // Text-based deliverables
      research_report: ['markdown', 'html', 'pdf', 'json'],
      design_brief: ['markdown', 'html', 'pdf', 'json'],
      feature_spec: ['markdown', 'html', 'pdf', 'json'],
      // Wireframe - JPEG only (no JSON)
      wireframe: ['jpeg'],
      // ✨ UI Design - SVG, PNG, PDF (high-fidelity designs)
      ui_design: ['svg', 'png', 'pdf', 'jpeg'],
      // ✨ NEW: Flowchart (SVG-based with export options)
      flowchart: ['svg', 'png', 'pdf', 'jpeg'],
      // 📝 Professional Document (text-based)
      professional_document: ['markdown', 'html', 'pdf', 'json'],
      // 🔮 Trend Analysis
      trend_analysis: ['html', 'json', 'pdf'],
      // 🆕 NEW DELIVERABLE TYPES
      slide_deck: ['html', 'pdf', 'pptx'],
      pitch_deck: ['html', 'pdf', 'pptx'],
      business_model_canvas: ['svg', 'png', 'pdf', 'json'],
      swot_analysis: ['svg', 'png', 'pdf', 'json'],
      landing_page: ['html', 'zip'],
      email_template: ['html', 'json'],
      code_component: ['zip', 'json'],
      code_module: ['zip', 'json'],
    };

    return {
      ...baseOptions,
      exportFormats: typeOptions[type] || baseOptions.exportFormats,
    };
  }

  /**
   * 📝 Generate unique, descriptive title from tool output
   */
  private generateTitle(type: DeliverableType, output: any, task?: any, _agent?: any): string {
    // Extract meaningful title from output first
    if (output.title) return output.title;
    if (output.name) return output.name;
    if (output.pageName) return output.pageName;
    if (output.screenName) return output.screenName;
    if (output.taskName) return output.taskName;
    if (output.flowName) return output.flowName;

    // Build context-rich titles to avoid duplicates
    const timestamp = new Date().toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    // For interviews: Include participant name + timestamp
    if (type === 'user_interview') {
      const participantName = output.participant?.name || output.persona?.name || 'Participant';
      return `Interview with ${participantName} (${timestamp})`;
    }

    // For journey maps: Include subject + timestamp
    if (type === 'journey_map') {
      let journeyName = output.journeyName || output.persona || 'Customer Journey';
      
      // ✅ FIX: Remove "Journey" or "Journey Map" from journeyName to avoid duplicates
      journeyName = journeyName.replace(/\s+Journey(\s+Map)?\s*$/i, '').trim();
      
      // If empty after cleanup, use default
      if (!journeyName) {
        journeyName = 'Customer Journey';
      }
      
      return `${journeyName} Journey Map`;
    }

    // ✅ SMART SURVEY TITLE: Parse from markdown if needed
    if (type === 'survey_results') {
      const title = output.surveyTitle || output.topic || 'Survey';
      let responseCount = output.responses?.length || output.totalResponses || 0;
      
      // Parse from markdown text if structured data missing
      if (responseCount === 0 && typeof output === 'string') {
        const responseMatch = output.match(/Total Responses[:\s]*(\d+)/i);
        if (responseMatch) {
          responseCount = parseInt(responseMatch[1]);
        } else {
          // Count response sections
          const responses = output.match(/##\s*Response\s*\d+/gi);
          if (responses) {
            responseCount = responses.length;
          }
        }
      }
      
      return responseCount > 0 
        ? `${title} - ${responseCount} Responses` 
        : title;
    }
    
    // ✅ SMART COMPETITOR ANALYSIS TITLE: Parse from markdown
    if (type === 'competitor_analysis') {
      let competitorCount = output.competitors?.length || 0;
      
      // Parse from markdown text if structured data missing
      if (competitorCount === 0 && typeof output === 'string') {
        const competitorMatch = output.match(/Competitors?\s*Analyzed[:\s]*(\d+)/i);
        if (competitorMatch) {
          competitorCount = parseInt(competitorMatch[1]);
        } else {
          // Count competitor sections (### 1., ### 2., etc.)
          const sections = output.match(/###\s*\d+\.\s+\w+/g);
          if (sections) {
            competitorCount = sections.length;
          }
        }
      }
      
      return competitorCount > 0 
        ? `Competitor Analysis - ${competitorCount} Competitors` 
        : 'Competitor Analysis';
    }

    // ✅ NEW: SWOT Analysis Title
    if (type === 'swot_analysis') {
      return output.title ? `SWOT Analysis: ${output.title}` : 'Strategic SWOT Analysis';
    }

    // ✅ NEW: Business Model Canvas Title
    if (type === 'business_model_canvas') {
      return output.title ? `BMC: ${output.title}` : 'Business Model Canvas';
    }

    // ✅ NEW: Trend Analysis Title
    if (type === 'trend_analysis') {
      return output.industry ? `Trend Analysis: ${output.industry}` : 'Industry Trend Forecast';
    }

    // ✅ NEW: Strategic Vision Title
    if (type === 'strategic_vision') {
      return output.productName ? `Strategic Vision: ${output.productName}` : 'Strategic Vision';
    }

    // ✅ SMART ERD TITLE
    if (type === 'erd') {
      const title = output.title || output.projectName || output.databaseName;
      if (title) {
        return `Database Schema: ${title}`;
      }
      return `Database Schema - ${timestamp}`;
    }

    if (type === 'user_flow') {
      return this.generateUserFlowTitle(output, task);
    }

    if (type === 'flowchart') {
      // Prefer explicit flow name from output
      const flowName = (typeof output === 'object' && output !== null && output.flowName)
        ? String(output.flowName)
        : undefined;

      const taskTitle = task?.title ? task.title.trim() : undefined;
      const baseTitle = flowName || taskTitle || 'Process Flow';

      return baseTitle.toLowerCase().includes('flowchart')
        ? baseTitle
        : `Flowchart - ${baseTitle}`;
    }

    // DON'T create generic "Research Report" titles
    // This is lazy and unprofessional
    if (type === 'research_report' && task && task.title) {
      // This should NEVER happen - text reports are forbidden
      // But if it does, make it descriptive
      return `⚠️ Text Report: ${task.title.substring(0, 40)} (Missing Visual Artifacts)`;
    }

    // For text reports without task, try to extract title from first line
    if (type === 'research_report' && typeof output === 'string') {
      const firstLine = output.split('\n')[0].trim();
      if (firstLine.startsWith('# ')) {
        return firstLine.substring(2).trim();
      }
      if (firstLine.length > 0 && firstLine.length < 100) {
        return firstLine;
      }
    }

    // Type-specific title generation
    const titles: Partial<Record<DeliverableType, string>> = {
      // ✅ MASTER DELIVERABLES
      comprehensive_report: 'Comprehensive Research Report',
      research_report: 'Research Report',
      design_package: 'Design Package',
      project_summary: 'Project Summary',
      // INTERNAL DELIVERABLES
      user_interview: `User Interview - ${output.persona?.name || 'Participant'}`,
      journey_map: `Journey Map - ${output.journeyName || 'Customer Journey'}`,
      user_flow: this.generateUserFlowTitle(output, task),
      survey_results: 'Survey Results', // Handled above with smart parsing
      competitor_analysis: 'Competitor Analysis', // Handled above with smart parsing
      analytics_report: 'Analytics Report',
      persona: output.persona?.name ? `Persona: ${output.persona.name}` : (output.name ? `Persona - ${output.name}` : 'User Persona'),
      mind_map: `Mind Map - ${output.centralIdea || 'Concept'}`,
      information_architecture: 'Information Architecture',
      meeting_notes: `Meeting Notes - ${output.meetingTitle || 'Team Meeting'}`,
      research_synthesis: 'Research Synthesis',
      usability_test: 'Usability Test Results',
      heuristic_evaluation: 'Heuristic Evaluation',
      web_research: 'Web Research Results',
      wireframe: this.generateWireframeTitle(output),
      ui_design: this.generateUIDesignTitle(output), // ✅ Uses dedicated UI Design title generation
      prototype: 'Prototype',
      mockup: 'Design Mockup',
      site_map: 'Site Map',
      design_brief: 'Design Brief',
      feature_spec: 'Feature Specification',
      test_plan: 'Test Plan',
      style_guide: 'Style Guide',
      content_strategy: 'Content Strategy',
      data_table: 'Data Table',
      chart: 'Data Visualization',
      infographic: 'Infographic',
      metrics_dashboard: 'Metrics Dashboard',
      decision_log: 'Decision Log',
      feedback_summary: 'Feedback Summary',
      flowchart: 'Flowchart', // ✅ Added flowchart title
      professional_document: output?.title || 'Professional Document', // 📝 Text-based deliverables
      // 🆕 NEW DELIVERABLE TYPES
      slide_deck: output?.title || 'Slide Deck',
      pitch_deck: output?.companyName ? `${output.companyName} Pitch Deck` : 'Pitch Deck',
      business_model_canvas: output?.title ? `BMC - ${output.title}` : 'Business Model Canvas',
      swot_analysis: output?.title || 'SWOT Analysis',
      landing_page: output?.brandName ? `${output.brandName} Landing Page` : 'Landing Page',
      email_template: output?.subject || 'Email Template',
      code_component: output?.componentName || (output?.name ? `${output.name} Component` : 'Code Component'),
      code_module: output?.name || 'Code Module',
    };

    return titles[type] || `${type} Deliverable`;
  }

  /**
   * 🎨 Generate Wireframe Title from metadata
   */
  private generateWireframeTitle(output: any): string {
    // Check if wireframe has metadata with pageName
    if (output?.metadata?.pageName) {
      return output.metadata.pageName;
    }
    
    // Check if output itself has pageName (direct from tool)
    if (output?.pageName) {
      return output.pageName;
    }
    
    // Fallback to generic title
    return 'Wireframe';
  }

  /**
   * 🎨 Generate UI Design Title from metadata
   */
  private generateUIDesignTitle(output: any): string {
    // Check if UI design has metadata with screenName or pageName
    if (output?.metadata?.screenName) {
      return `${output.metadata.screenName} - UI Design`;
    }
    if (output?.metadata?.pageName) {
      return `${output.metadata.pageName} - UI Design`;
    }
    
    // Check if output itself has screenName or pageName (direct from tool)
    if (output?.screenName) {
      return `${output.screenName} - UI Design`;
    }
    if (output?.pageName) {
      return `${output.pageName} - UI Design`;
    }
    
    // Fallback to generic title
    return 'UI Design';
  }

  /**
   * 🔄 Generate User Flow Title (Prevent "User Flow - User Flow" duplicates)
   */
  private generateUserFlowTitle(output: any, task?: Task | null): string {
    // Extract flow title from output
    let flowTitle: string | undefined;
    
    if (typeof output === 'object' && output !== null) {
      flowTitle = output.title || output.flowName || output.name;
    } else if (typeof output === 'string') {
      try {
        const parsed = JSON.parse(output);
        flowTitle = parsed.title || parsed.flowName || parsed.name;
      } catch {
        // Not JSON, ignore
      }
    }
    
    // Use task title as fallback
    const taskTitle = task?.title ? task.title.trim() : undefined;
    
    // Determine base title
    let baseTitle = flowTitle || taskTitle || 'User Flow';
    
    // ✅ FIX: Remove redundant "User Flow" prefix/suffix to prevent duplicates
    // Examples: "User Flow - User Flow" → "User Flow"
    //           "User Flow: Checkout Process" → "Checkout Process"
    baseTitle = baseTitle.replace(/^User Flow\s*[-:]\s*/i, ''); // Remove "User Flow -" prefix
    baseTitle = baseTitle.replace(/\s*[-:]\s*User Flow$/i, ''); // Remove "- User Flow" suffix
    baseTitle = baseTitle.replace(/^User Flow\s*$/i, 'User Flow'); // Single "User Flow" stays
    
    // If baseTitle is empty after cleanup, use default
    if (!baseTitle || baseTitle.trim().length === 0) {
      baseTitle = 'User Flow';
    }
    
    // Generate final title
    // If it already contains "User Flow", return as-is
    if (baseTitle.toLowerCase().includes('user flow')) {
      return baseTitle;
    }
    
    // Otherwise, prefix with "User Flow - "
    return `User Flow - ${baseTitle}`;
  }

  /**
   * 📄 Generate description from tool output
   */
  private generateDescription(type: DeliverableType, output: any): string | null {
    if (output.description) return this.cleanDescriptionText(output.description);
    if (output.summary) return this.cleanDescriptionText(output.summary);

    // For text reports, extract first 2-3 lines as description
    if (type === 'research_report' && typeof output === 'string') {
      const lines = output.split('\n').filter(line => {
        const trimmed = line.trim();
        // Skip empty lines, markdown headers, and section markers
        return trimmed.length > 0 &&
               !trimmed.startsWith('#') &&
               !trimmed.startsWith('━━━') &&
               !trimmed.startsWith('---') &&
               !trimmed.startsWith('Key Insights:') &&
               !trimmed.startsWith('**Key') &&
               trimmed.length > 20; // Skip very short lines
      });

      // Take first meaningful paragraph (not just a title)
      const descLines = lines.slice(0, 2).join(' ').trim();
      if (descLines.length > 0) {
        // Clean and limit to 180 characters
        const cleaned = this.cleanDescriptionText(descLines);
        return cleaned.length > 180
          ? cleaned.substring(0, 177) + '...'
          : cleaned;
      }
    }

    return null;
  }

  /**
   * 🧹 Clean description text from markdown formatting
   */
  private cleanDescriptionText(text: string): string {
    return text
      .replace(/\*\*/g, '') // Remove bold
      .replace(/\*/g, '') // Remove italic
      .replace(/#{1,6}\s/g, '') // Remove headers
      .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1') // Links → text only
      .replace(/`/g, '') // Remove code markers
      .replace(/\n+/g, ' ') // Newlines → spaces
      .replace(/\s+/g, ' ') // Multiple spaces → single space
      .trim();
  }

  /**
   * 🖼️ Generate thumbnail (placeholder for now)
   */
  private async generateThumbnail(_type: DeliverableType, _content: Deliverable['content']): Promise<string | null> {
    // TODO: Implement actual thumbnail generation
    // For now, return a placeholder based on type
    return null;
  }

  // ==========================================
  // 🎨 RENDERING FUNCTIONS
  // ==========================================

  /**
   * ✅ PROFESSIONAL: Render interview using professional template
   * Handles multiple data formats from different interview tools
   */
  private renderInterviewWithTemplate(data: any): string {
    try {
      // ✅ STEP 1: Parse stringified JSON if needed
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
          logger.info('✅ Parsed interview data from JSON string');
        } catch (e) {
          // If it's markdown, let old renderer handle it
          logger.info('📄 Interview data is markdown string, using old renderer');
          return this.renderInterviewHTML(data);
        }
      }

      // ✅ STEP 2: Ensure data is an object
      if (!data || typeof data !== 'object') {
        logger.warn('⚠️ Interview data is not an object, using fallback renderer');
        return this.renderInterviewHTML(data);
      }

      // ✅ ROOT CAUSE FIX: Extract single interview from interviews array
      // aiInterviewTool returns { interviews: [...], _formattedMarkdown: "..." }
      // We need to extract the first interview from the array
      let interviewSource = data;
      
      if (data.interviews && Array.isArray(data.interviews) && data.interviews.length > 0) {
        logger.info('✅ Detected interviews array, extracting first interview', {
          totalInterviews: data.interviews.length,
        });
        interviewSource = data.interviews[0]; // Use first interview
      }

      // ✅ STEP 3: Extract participant from different possible structures
      let participant: InterviewData['participant'];
      
      if (interviewSource.participant && typeof interviewSource.participant === 'object') {
        // aiInterviewTool format: data.participant is an object
        participant = {
          name: interviewSource.participant.name || 'Participant',
          age: interviewSource.participant.age,
          occupation: interviewSource.participant.occupation || '',
          background: interviewSource.participant.background || '',
          currentSituation: interviewSource.participant.currentSituation || '',
        };
      } else {
        // Legacy or alternative format: flat structure
        participant = {
          name: interviewSource.name || data.name || 'Participant',
          age: interviewSource.age || data.age,
          occupation: interviewSource.occupation || data.occupation || '',
          background: interviewSource.background || data.background || '',
          currentSituation: interviewSource.currentSituation || data.currentSituation || '',
        };
      }

      // ✅ STEP 4: Extract all required fields with robust aggregation for multi-participant
      let keyInsights: string[] = [];
      let notableQuotes: any[] = [];
      let recommendations: string[] = [];
      let painPoints: string[] = [];
      let satisfactions: string[] = [];

      if (data.interviews && Array.isArray(data.interviews) && data.interviews.length > 0) {
        // Aggregate from all interviews
        const insightSet = new Set<string>();
        const quoteSet = new Set<string>();
        const recSet = new Set<string>();
        const painSet = new Set<string>();
        const satSet = new Set<string>();

        data.interviews.forEach((iv: any) => {
          const ivInsights = iv.keyInsights || iv.insights || [];
          if (Array.isArray(ivInsights)) ivInsights.forEach(i => insightSet.add(String(i)));

          const ivQuotes = iv.quotes || iv.notableQuotes || [];
          if (Array.isArray(ivQuotes)) ivQuotes.forEach(q => quoteSet.add(typeof q === 'string' ? q : (q.text || q.quote || JSON.stringify(q))));

          const ivRecs = iv.recommendations || [];
          if (Array.isArray(ivRecs)) ivRecs.forEach(r => recSet.add(String(r)));

          const ivPain = iv.sentimentAnalysis?.painPoints || iv.painPoints || [];
          if (Array.isArray(ivPain)) ivPain.forEach(p => painSet.add(String(p)));

          const ivSat = iv.sentimentAnalysis?.satisfactions || iv.satisfactions || [];
          if (Array.isArray(ivSat)) ivSat.forEach(s => satSet.add(String(s)));
        });

        keyInsights = Array.from(insightSet);
        notableQuotes = Array.from(quoteSet);
        recommendations = Array.from(recSet);
        painPoints = Array.from(painSet);
        satisfactions = Array.from(satSet);
      } else {
        // Single interview
        keyInsights = Array.isArray(interviewSource.keyInsights) ? interviewSource.keyInsights : 
                      Array.isArray(interviewSource.insights) ? interviewSource.insights : [];
        notableQuotes = Array.isArray(interviewSource.quotes) ? interviewSource.quotes :
                        Array.isArray(interviewSource.notableQuotes) ? interviewSource.notableQuotes : [];
        recommendations = Array.isArray(interviewSource.recommendations) ? interviewSource.recommendations : [];
        painPoints = interviewSource.sentimentAnalysis?.painPoints || interviewSource.painPoints || [];
        satisfactions = interviewSource.sentimentAnalysis?.satisfactions || interviewSource.satisfactions || [];
      }

      const interviewData: InterviewData = {
        participant,
        keyInsights,
        notableQuotes,
        sentiment: {
          overall: interviewSource.sentimentAnalysis?.overall || interviewSource.sentiment?.overall || 'neutral',
          painPoints,
          satisfactions,
        },
        recommendations,
        transcript: Array.isArray(interviewSource.transcript) ? interviewSource.transcript : [],
      };

      // ✅ VALIDATION: Log if critical fields are empty
      if (interviewData.keyInsights.length === 0) {
        logger.warn('⚠️ Interview has no keyInsights', {
          hasKeyInsights: !!data.keyInsights,
          hasInsights: !!data.insights,
        });
      }

      if (interviewData.notableQuotes && interviewData.notableQuotes.length === 0) {
        logger.warn('⚠️ Interview has no quotes', {
          hasQuotes: !!data.quotes,
          hasNotableQuotes: !!data.notableQuotes,
        });
      }

      if (interviewData.recommendations.length === 0) {
        logger.warn('⚠️ Interview has no recommendations');
      }

      logger.info('✅ Interview data successfully mapped to InterviewData format', {
        participantName: interviewData.participant.name,
        insightsCount: interviewData.keyInsights.length,
        quotesCount: interviewData.notableQuotes?.length || 0,
        recommendationsCount: interviewData.recommendations.length,
        transcriptLength: interviewData.transcript?.length || 0,
      });

      // ✅ STEP 5: Render using professional template
      interviewData.locale = LocalizationService.detectLocale(`${participant.name} ${participant.background} ${keyInsights.join(' ')}`);
      return renderInterviewReport(interviewData);
    } catch (error) {
      logger.error('❌ Interview template rendering failed, falling back to old renderer', {
        error: error instanceof Error ? error.message : 'Unknown',
        stack: error instanceof Error ? error.stack : undefined,
      });
      // Fallback to old renderer
      return this.renderInterviewHTML(data);
    }
  }

  /**
   * ⚠️ DEPRECATED: Old markdown-based renderer (kept for backward compatibility)
   */
  private renderInterviewHTML(data: any): string {
    // 🔍 DEBUG: Log what we're receiving
    logger.info('🔍 renderInterviewHTML received:', {
      dataType: typeof data,
      isString: typeof data === 'string',
      hasFormattedMarkdown: data?._formattedMarkdown ? true : false,
      dataPreview: typeof data === 'string' ? data.substring(0, 100) : JSON.stringify(data).substring(0, 100),
    });

    // ✅ STEP 1: If data is a stringified JSON, parse it first
    if (typeof data === 'string' && data.trim().startsWith('{')) {
      try {
        data = JSON.parse(data);
        logger.info('✅ Parsed stringified JSON to object');
      } catch (e) {
        logger.warn('⚠️ Failed to parse JSON, treating as markdown string');
      }
    }

    // ✅ STEP 2: Check if data has _formattedMarkdown (new structured format)
    if (data && data._formattedMarkdown && typeof data._formattedMarkdown === 'string') {
      logger.info('✅ Using _formattedMarkdown field');
      data = data._formattedMarkdown; // Use the pre-formatted markdown
    }

    // ✅ STEP 3: Check if data is a Markdown string (from aiInterviewTool)
    if (typeof data === 'string') {
      // Convert Markdown to HTML using the same logic as renderTextReportHTML
      const content = data
        .split('\n\n')
        .map(para => {
          // Headers
          if (para.startsWith('# ')) {
            return `<h1>${this.parseInlineMarkdown(para.substring(2))}</h1>`;
          } else if (para.startsWith('## ')) {
            return `<h2>${this.parseInlineMarkdown(para.substring(3))}</h2>`;
          } else if (para.startsWith('### ')) {
            return `<h3>${this.parseInlineMarkdown(para.substring(4))}</h3>`;
          } else if (para.startsWith('#### ')) {
            return `<h4>${this.parseInlineMarkdown(para.substring(5))}</h4>`;
          } else if (para.startsWith('##### ')) {
            return `<h5>${this.parseInlineMarkdown(para.substring(6))}</h5>`;
          }
          // Lists
          else if (para.includes('\n- ') || para.startsWith('- ')) {
            const items = para.split('\n').filter(line => line.startsWith('- '));
            return `<ul>${items.map(item => `<li>${this.parseInlineMarkdown(item.substring(2))}</li>`).join('')}</ul>`;
          }
          // Numbered lists
          else if (para.match(/^\d+\. /)) {
            const items = para.split('\n').filter(line => line.match(/^\d+\. /));
            return `<ol>${items.map(item => `<li>${this.parseInlineMarkdown(item.replace(/^\d+\. /, ''))}</li>`).join('')}</ol>`;
          }
          // Regular paragraph
          else {
            return `<p>${this.parseInlineMarkdown(para)}</p>`;
          }
        })
        .join('\n');

      return `
        <div class="deliverable-interview">
          <style>
            .deliverable-interview {
              font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
              line-height: 1.6;
              color: #0f1013;
              max-width: 900px;
              margin: 0 auto;
              padding: 20px;
            }
            .deliverable-interview h1 {
              font-size: 32px;
              font-weight: 700;
              margin-bottom: 8px;
              color: #0f1013;
              letter-spacing: -0.5px;
            }
            .deliverable-interview h2 {
              font-size: 20px;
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
              font-size: 16px;
              font-weight: 600;
              margin-top: 20px;
              margin-bottom: 10px;
              color: #0f1013;
            }
            .deliverable-interview h4 {
              font-size: 14px;
              font-weight: 600;
              margin-top: 16px;
              margin-bottom: 8px;
              color: #0f1013;
            }
            .deliverable-interview h5 {
              font-size: 13px;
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
          </style>
          ${content}
        </div>
      `;
    }

    // ❌ SAFETY: If data is not a string and has no persona, return empty/error template
    // This prevents "undefined" from being rendered
    if (!data.persona || typeof data !== 'object') {
      return `
        <div class="deliverable-interview">
          <style>
            .deliverable-interview {
              font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
              line-height: 1.6;
              color: #0f1013;
              max-width: 900px;
              margin: 0 auto;
              padding: 20px;
            }
            .deliverable-interview h2 {
              font-size: 20px;
              font-weight: 600;
              color: #0f1013;
            }
            .deliverable-interview p {
              margin-bottom: 12px;
              color: #636466;
              font-size: 14px;
            }
          </style>
          <h2>Interview Data Unavailable</h2>
          <p>The interview data format is not recognized or incomplete. Please check the tool output.</p>
        </div>
      `;
    }

    // Legacy structured format support (only if data has persona)
    return `
      <div class="deliverable-interview">
        <h2>User Interview Report</h2>
        ${data.persona ? `
          <div class="persona-card">
            <h3>${data.persona.name || 'Unnamed Participant'}</h3>
            <p><strong>Age:</strong> ${data.persona.age || 'N/A'}</p>
            <p><strong>Background:</strong> ${data.persona.background || 'N/A'}</p>
          </div>
        ` : ''}
        ${data.questions && data.questions.length > 0 ? `
          <div class="interview-questions">
            <h3>Interview Questions & Answers</h3>
            ${data.questions.map((q: any, i: number) => `
              <div class="qa-pair">
                <p class="question"><strong>Q${i + 1}:</strong> ${q.question}</p>
                <p class="answer">${q.answer}</p>
              </div>
            `).join('')}
          </div>
        ` : ''}
        ${data.keyInsights ? `
          <div class="key-insights">
            <h3>Key Insights</h3>
            <ul>
              ${data.keyInsights.map((insight: string) => `<li>${insight}</li>`).join('')}
            </ul>
          </div>
        ` : ''}
      </div>
    `;
  }

  private renderInterviewMarkdown(data: any): string {
    // Check if data is already a Markdown string (from aiInterviewTool)
    if (typeof data === 'string') {
      return data;
    }

    // Legacy structured format support
    let md = `# User Interview Report\n\n`;

    if (data.persona) {
      md += `## Participant Profile\n\n`;
      md += `- **Name:** ${data.persona.name}\n`;
      md += `- **Age:** ${data.persona.age}\n`;
      md += `- **Background:** ${data.persona.background}\n\n`;
    }

    if (data.questions && data.questions.length > 0) {
      md += `## Interview Q&A\n\n`;
      data.questions.forEach((q: any, i: number) => {
        md += `### Q${i + 1}: ${q.question}\n\n`;
        md += `**A:** ${q.answer}\n\n`;
      });
    }

    if (data.keyInsights) {
      md += `## Key Insights\n\n`;
      data.keyInsights.forEach((insight: string) => {
        md += `- ${insight}\n`;
      });
    }

    return md;
  }

  private renderJourneyMapSVG(data: any): string {
    // Use ToolkitRenderer for professional journey maps
    try {
      // Parse journey map data if it's a string
      let journeyData: CustomerJourneyMapData = data;
      if (typeof data === 'string') {
        journeyData = JSON.parse(data);
      }

      // Use our professional toolkit renderer
      return ToolkitRenderer.renderCustomerJourneyMap(journeyData);
    } catch (error) {
      logger.error('Failed to render journey map with ToolkitRenderer', { 
        error: error instanceof Error ? error.message : String(error),
      });
      // Fallback to simple SVG
      return this.renderFallbackJourneyMapSVG(data);
    }
  }

  private renderFallbackJourneyMapSVG(data: any): string {
    // Fallback for backward compatibility
    let journeyData = data;
    if (typeof data === 'string') {
      try {
        journeyData = JSON.parse(data);
      } catch (e) {
        journeyData = data;
      }
    }

    const width = 1200;
    const height = 600;
    const stageWidth = width / (journeyData.stages?.length || 5);

    let svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">`;
    svg += `<defs><style>.stage{fill:#f0f4ff;stroke:#6172f3;stroke-width:2;rx:8;} .touchpoint{fill:#fff;stroke:#e7e7e9;stroke-width:1;} .text{font-family:Inter,sans-serif;font-size:14px;fill:#0f1013;}</style></defs>`;

    // Title
    svg += `<text x="50%" y="30" text-anchor="middle" class="text" font-size="20" font-weight="600">${journeyData.journeyName || 'Customer Journey Map'}</text>`;

    // Stages
    if (journeyData.stages && Array.isArray(journeyData.stages)) {
      journeyData.stages.forEach((stage: any, i: number) => {
        const x = i * stageWidth + 20;
        svg += `<rect class="stage" x="${x}" y="80" width="${stageWidth - 40}" height="100"/>`;
        svg += `<text x="${x + (stageWidth - 40) / 2}" y="135" text-anchor="middle" class="text" font-weight="600">${stage}</text>`;
      });
    }

    // Emotion line (sample)
    svg += `<path d="M 50,250 Q 300,200 600,220 Q 900,240 1150,210" stroke="#6172f3" stroke-width="3" fill="none"/>`;

    svg += `</svg>`;
    return svg;
  }

  private async renderUserFlowSVG(data: any): Promise<string> {
    // ✅ FIX: Convert User Flow to Flowchart style (deterministic Dagre.js layout)
    try {
      // Parse user flow data if it's a string
      let flowData: UserFlowData = data;
      if (typeof data === 'string') {
        flowData = JSON.parse(data);
      }



      // ✅ Safety Check: Ensure nodes exist
      if (!flowData?.nodes || !Array.isArray(flowData.nodes)) {
        logger.warn('⚠️ Invalid user flow data for rendering, returning empty SVG', { 
          hasNodes: !!flowData?.nodes,
          nodesType: typeof flowData?.nodes 
        });
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">
          <text x="50%" y="50%" text-anchor="middle" fill="#666" font-family="sans-serif">
            Unable to render user flow: Invalid data structure
          </text>
        </svg>`;
      }

      // ✅ Convert UserFlowData to FlowchartArgs format
      const { executeCreateFlowchart } = await import('../tools/flowchartTool');
      
      const flowchartArgs = {
        title: flowData.title || 'User Flow', // ✅ UserFlowData has 'title', not 'flowName'
        description: flowData.description || '',
        orientation: 'horizontal' as const, // Horizontal flow like flowchart
        nodes: flowData.nodes.map(node => ({
          id: node.id,
          type: this.mapUserFlowNodeTypeToFlowchartType(node.type),
          label: node.label,
          description: node.description,
        })),
        edges: flowData.edges.map(edge => ({
          from: edge.from,
          to: edge.to,
          label: edge.label,
          condition: edge.condition,
        })),
      };

      // ✅ Use flowchart tool's rendering (deterministic Dagre.js)
      const result = await executeCreateFlowchart(flowchartArgs);
      // Handle dual-format return: extract SVG string for deliverable pipeline
      return typeof result === 'string' ? result : result.svg;
    } catch (error) {
      logger.error('❌ Failed to render user flow as flowchart:', error);
      // Fallback to simple SVG
      return this.renderFallbackUserFlowSVG(data);
    }
  }

  /**
   * 🎨 Map User Flow node types to Flowchart node types
   */
  private mapUserFlowNodeTypeToFlowchartType(userFlowType: string): 'start' | 'end' | 'process' | 'decision' | 'input' | 'output' {
    const typeMap: Record<string, 'start' | 'end' | 'process' | 'decision' | 'input' | 'output'> = {
      'start': 'start',
      'end': 'end',
      'decision': 'decision',
      'action': 'process',
      'screen': 'input',
      'system': 'process',
    };
    
    return typeMap[userFlowType] || 'process';
  }

  private renderFallbackUserFlowSVG(data: any): string {
    // Fallback for backward compatibility
    let flowData = data;
    if (typeof data === 'string') {
      try {
        flowData = JSON.parse(data);
      } catch (e) {
        flowData = data;
      }
    }

    const width = 1000;
    const height = 800;

    let svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">`;
    svg += `<defs><style>.step{fill:#fff;stroke:#6172f3;stroke-width:2;rx:8;} .decision{fill:#fff4e6;stroke:#f59e0b;stroke-width:2;} .text{font-family:Inter,sans-serif;font-size:13px;fill:#0f1013;}</style></defs>`;

    // Title
    svg += `<text x="50%" y="30" text-anchor="middle" class="text" font-size="18" font-weight="600">${flowData.flowName || 'User Flow'}</text>`;

    // Steps (simple vertical layout)
    if (flowData.steps && Array.isArray(flowData.steps)) {
      flowData.steps.forEach((step: any, i: number) => {
        const y = 80 + i * 100;
        svg += `<rect class="step" x="350" y="${y}" width="300" height="60" rx="8"/>`;
        svg += `<text x="500" y="${y + 35}" text-anchor="middle" class="text">${typeof step === 'string' ? step : step.title || 'Step'}</text>`;

        if (i < flowData.steps.length - 1) {
          svg += `<line x1="500" y1="${y + 60}" x2="500" y2="${y + 100}" stroke="#6172f3" stroke-width="2" marker-end="url(#arrowhead)"/>`;
        }
      });
    }

    svg += `<defs><marker id="arrowhead" markerWidth="10" markerHeight="10" refX="5" refY="5" orient="auto"><polygon points="0 0, 10 5, 0 10" fill="#6172f3"/></marker></defs>`;
    svg += `</svg>`;
    return svg;
  }

  private renderSurveyResultsHTML(data: any): string {
    // 🔥 FIX: Parse data if it's a string (tool returns string output)
    let surveyData = data;
    if (typeof data === 'string') {
      // Extract survey data from markdown string (format: "# 📊 AI SURVEY RESULTS...")
      try {
        const jsonMatch = data.match(/```json\n([\s\S]*?)\n```/);
        if (jsonMatch) {
          surveyData = JSON.parse(jsonMatch[1]);
        } else {
          // Return the markdown string as HTML (already formatted)
          const { marked } = require('marked');
          // 🔥 FIX: Remove unnecessary metadata from old surveys
          let cleanedData = data
            .replace(/^✅ SURVEY COMPLETED SUCCESSFULLY\s*/gm, '')
            .replace(/⚠️ IMPORTANT NOTICE:.*?For production decisions.*?\n\n/gs, '')
            .replace(/---\s*\n## Survey Overview\s*\n[\s\S]*?---\s*\n/g, '\n')
            .replace(/---\s*\n_Full survey data.*?available for download\._\s*\n---\s*\n/g, '\n')
            .replace(/✅ TASK COMPLETE:.*?\n/g, '')
            .trim();
          
          // Apply premium styling wrapper even for markdown fallback
          return `<div class="deliverable-survey" style="font-family: 'Inter', sans-serif;">${marked(cleanedData)}</div>`;
        }
      } catch (e) {
        // If parsing fails, return markdown as is
        const { marked } = require('marked');
        // 🔥 FIX: Remove unnecessary metadata from old surveys
        let cleanedData = data
          .replace(/^✅ SURVEY COMPLETED SUCCESSFULLY\s*/gm, '')
          .replace(/⚠️ IMPORTANT NOTICE:.*?For production decisions.*?\n\n/gs, '')
          .replace(/---\s*\n## Survey Overview\s*\n[\s\S]*?---\s*\n/g, '\n')
          .replace(/---\s*\n_Full survey data.*?available for download\._\s*\n---\s*\n/g, '\n')
          .replace(/✅ TASK COMPLETE:.*?\n/g, '')
          .trim();
        
        // Apply premium styling wrapper even for markdown fallback
        return `<div class="deliverable-survey" style="font-family: 'Inter', sans-serif;">${marked(cleanedData)}</div>`;
      }
    }

    // 🔥 FIX: Use correct field names from survey tool output
    const locale = LocalizationService.detectLocale(`${surveyData.analysis?.summary || ''} ${surveyData.analysis?.keyFindings?.join(' ') || ''}`);
    const t = LocalizationService.getTranslations(locale);

    return `
      <div class="deliverable-survey" style="font-family: 'Inter', sans-serif;">
        <h2 style="font-size: 24px; font-weight: 700; color: #0f1013; margin-bottom: 24px; border-bottom: 2px solid #6172f3; padding-bottom: 12px; display: flex; align-items: center; gap: 12px;">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #6172f3;"><path d="M21 12V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7"/><path d="m9 9 5 5"/><path d="m15 9-6 6"/><path d="M21 19v-1a2 2 0 0 0-2-2h-1a2 2 0 0 0-2 2v1a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2Z"/></svg>
          ${t.results}
        </h2>
        
        ${surveyData.analysis && surveyData.analysis.summary ? `
          <div class="survey-summary" style="background: #f8faff; border: 1px solid #e0e7ff; border-radius: 12px; padding: 24px; margin-bottom: 32px;">
            <h3 style="font-size: 16px; font-weight: 600; color: #1e1b4b; margin: 0 0 12px 0; display: flex; align-items: center; gap: 8px;">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #6172f3;"><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M9 9h1"/><path d="M9 13h6"/><path d="M9 17h6"/></svg>
              ${t.surveySummary}
            </h3>
            <p style="margin: 0; color: #475569; line-height: 1.8; font-size: 15px;">${surveyData.analysis.summary}</p>
          </div>
        ` : ''}
        
        ${surveyData.analysis && surveyData.analysis.keyFindings && surveyData.analysis.keyFindings.length > 0 ? `
          <div class="survey-findings" style="margin-bottom: 40px;">
            <h3 style="font-size: 18px; font-weight: 600; color: #0f1013; margin-bottom: 20px; display: flex; align-items: center; gap: 10px;">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #10b981;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></svg>
              ${t.keyFindings}
            </h3>
            <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px;">
              ${surveyData.analysis.keyFindings.map((finding: string, i: number) => `
                <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.02); transition: all 0.2s ease;">
                  <div style="display: flex; gap: 12px; align-items: flex-start;">
                    <span style="width: 28px; height: 28px; background: #ecfdf5; color: #059669; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; flex-shrink: 0;">${i + 1}</span>
                    <p style="margin: 0; font-size: 14px; color: #334155; line-height: 1.6; font-weight: 500;">${finding}</p>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${surveyData.analysis && surveyData.analysis.charts && surveyData.analysis.charts.length > 0 ? `
          <div class="survey-charts" style="margin-bottom: 40px;">
            <h3 style="font-size: 18px; font-weight: 600; color: #0f1013; margin-bottom: 20px; display: flex; align-items: center; gap: 10px;">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #f59e0b;"><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10Z"/></svg>
              Visual Analysis
            </h3>
            <div style="display: flex; flex-direction: column; gap: 24px;">
              ${surveyData.analysis.charts.map((chart: any) => `
                <div class="survey-chart-container" style="background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,0.02);">
                  <h4 style="margin-bottom: 20px; color: #0f1013; font-size: 15px; font-weight: 600;">${chart.title}</h4>
                  <div style="max-width: 100%; overflow: auto;">
                    ${this.renderChartSVG(chart)}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
        
        ${surveyData.analysis && surveyData.analysis.recommendations && surveyData.analysis.recommendations.length > 0 ? `
          <div class="survey-recommendations">
            <h3 style="font-size: 18px; font-weight: 600; color: #0f1013; margin-bottom: 20px; display: flex; align-items: center; gap: 10px;">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #6172f3;"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
              ${t.recommendations}
            </h3>
            <div style="display: grid; gap: 12px;">
              ${surveyData.analysis.recommendations.map((rec: string, i: number) => `
                <div style="padding: 16px 20px; border: 1px solid #e2e8f0; border-radius: 12px; background: #fff; display: flex; gap: 16px; align-items: center; box-shadow: 0 1px 3px rgba(0,0,0,0.02);">
                  <span style="width: 32px; height: 32px; background: #f0f4ff; color: #6172f3; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 700; flex-shrink: 0;">${i + 1}</span>
                  <p style="margin: 0; font-size: 14px; color: #334155; line-height: 1.6;">${this.formatRecommendation(rec, locale)}</p>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  /**
   * Parse competitor analysis markdown to extract structured data
   */
  private parseCompetitorMarkdown(markdown: string): {
    competitors: any[];
    opportunities: any[];
    threats: any[];
    recommendations: any[];
    featureMatrix: string;
  } {
    const sections: any = {
      competitors: [],
      opportunities: [],
      threats: [],
      recommendations: [],
      featureMatrix: '',
    };

    try {
      // Split by h3 headers to find competitor profiles
      const competitorMatches = markdown.match(/###\s*\d+\.\s*\*\*\[?([^\]]+?)(?:\]\([^)]+\))?\*\*\s*\n([\s\S]*?)(?=###\s*\d+\.|## |$)/gi);
      if (competitorMatches) {
        for (const block of competitorMatches) {
          const nameMatch = block.match(/###\s*\d+\.\s*\*\*\[?([^\]]+?)(?:\]\(([^)]+)\))?\*\*/);
          if (nameMatch) {
            const competitor: any = {
              name: nameMatch[1].trim(),
              website: nameMatch[2] || '',
              description: '',
              strengths: [],
              weaknesses: [],
              features: [],
              pricing: '',
            };
            
            // Extract description (first paragraph after header)
            const descMatch = block.match(/\*\*\n\n([^*\n][^\n]+)/);
            if (descMatch) competitor.description = descMatch[1].trim();
            
            // Extract strengths
            const strengthMatch = block.match(/\*\*Strengths:\*\*\s*\n([\s\S]*?)(?=\*\*Weaknesses|\*\*Key Features|##|$)/i);
            if (strengthMatch) {
              competitor.strengths = strengthMatch[1].match(/[-*]\s+([^\n]+)/g)?.slice(0, 4).map((s: string) => s.replace(/^[-*]\s+/, '').trim()) || [];
            }
            
            // Extract weaknesses
            const weaknessMatch = block.match(/\*\*Weaknesses:\*\*\s*\n([\s\S]*?)(?=\*\*Key Features|\*\*UX|##|$)/i);
            if (weaknessMatch) {
              competitor.weaknesses = weaknessMatch[1].match(/[-*]\s+([^\n]+)/g)?.slice(0, 4).map((s: string) => s.replace(/^[-*❌]\s+/, '').trim()) || [];
            }
            
            // Extract features
            const featuresMatch = block.match(/\*\*Key Features:\*\*\s*\n([\s\S]*?)(?=\*\*UX|\*\*Pricing|##|$)/i);
            if (featuresMatch) {
              competitor.features = featuresMatch[1].match(/[-*]\s+([^\n]+)/g)?.slice(0, 5).map((s: string) => s.replace(/^[-*]\s+/, '').trim()) || [];
            }
            
            // Extract pricing
            const pricingMatch = block.match(/\*\*Pricing:\*\*\s*([^\n]+)/i);
            if (pricingMatch) competitor.pricing = pricingMatch[1].trim();
            
            sections.competitors.push(competitor);
          }
        }
      }
      
      // Extract opportunities
      const oppsSection = markdown.match(/## Opportunities\s*\n([\s\S]*?)(?=## Threats|## Strategic|$)/i);
      if (oppsSection) {
        const oppMatches = oppsSection[1].match(/\d+\.\s*\*\*([^*]+)\*\*\s*\(Impact:\s*(\w+)\)\s*\n([^\n]+)/gi);
        if (oppMatches) {
          for (const opp of oppMatches) {
            const parts = opp.match(/\d+\.\s*\*\*([^*]+)\*\*\s*\(Impact:\s*(\w+)\)\s*\n([^\n]+)/i);
            if (parts) {
              sections.opportunities.push({
                title: parts[1].trim(),
                impact: parts[2].trim(),
                description: parts[3].trim(),
              });
            }
          }
        }
      }
      
      // Extract threats
      const threatsSection = markdown.match(/## Threats\s*\n([\s\S]*?)(?=## Strategic|$)/i);
      if (threatsSection) {
        const threatMatches = threatsSection[1].match(/\d+\.\s*\*\*([^*]+)\*\*\s*\(Severity:\s*(\w+)\)\s*\n([^\n]+)/gi);
        if (threatMatches) {
          for (const threat of threatMatches) {
            const parts = threat.match(/\d+\.\s*\*\*([^*]+)\*\*\s*\(Severity:\s*(\w+)\)\s*\n([^\n]+)/i);
            if (parts) {
              sections.threats.push({
                title: parts[1].trim(),
                severity: parts[2].trim(),
                description: parts[3].trim(),
              });
            }
          }
        }
      }
      
      // Extract recommendations
      const recsSection = markdown.match(/## Strategic Recommendations\s*\n([\s\S]*?)$/i);
      if (recsSection) {
        const recMatches = recsSection[1].match(/\d+\.\s*\*\*([^*]+)\*\*\s*\(Priority:\s*(\w+)\s*\|\s*Effort:\s*(\w+)\)\s*\n([^\n]+)(?:\n([\s\S]*?))?(?=\d+\.\s*\*\*|$)/gi);
        if (recMatches) {
          for (const rec of recMatches) {
            const parts = rec.match(/\d+\.\s*\*\*([^*]+)\*\*\s*\(Priority:\s*(\w+)\s*\|\s*Effort:\s*(\w+)\)\s*\n([^\n]+)(?:\n([\s\S]*))?/i);
            if (parts) {
              const steps = parts[5]?.match(/[-*]\s+([^\n]+)/g)?.slice(0, 5).map((s: string) => s.replace(/^[-*]\s+/, '').trim()) || [];
              sections.recommendations.push({
                title: parts[1].trim(),
                priority: parts[2].trim(),
                effort: parts[3].trim(),
                description: parts[4].trim(),
                steps,
              });
            }
          }
        }
      }
      
      // Extract feature matrix table
      const tableMatch = markdown.match(/### Feature Matrix\s*\n(\|[\s\S]*?\|)\n\n/i);
      if (tableMatch) {
        const { marked } = require('marked');
        sections.featureMatrix = marked.parse(tableMatch[1]);
      }
    } catch (err) {
      logger.warn('Failed to parse competitor markdown', { error: err });
    }
    
    return sections;
  }

  /**
   * Render a single competitor card
   */
  private renderCompetitorCard(competitor: any, index: number): string {
    const initial = (competitor.name || 'C').charAt(0).toUpperCase();
    const colors = ['#6172f3', '#8b5cf6', '#ec4899', '#10b981', '#f59e0b'];
    const color = colors[index % colors.length];
    
    return `
      <div class="competitor-card">
        <div class="competitor-header">
          <div class="competitor-avatar" style="background: linear-gradient(135deg, ${color} 0%, ${color}90 100%);">${initial}</div>
          <div class="competitor-info">
            <h3>${competitor.name || 'Unknown'}</h3>
            ${competitor.website ? `<a href="${competitor.website}" target="_blank">${competitor.website.replace(/https?:\/\//, '').replace('www.', '').split('/')[0]}</a>` : ''}
          </div>
        </div>
        
        ${competitor.description ? `<div class="competitor-description">${competitor.description}</div>` : ''}
        
        <div class="sw-grid">
          ${competitor.strengths && competitor.strengths.length > 0 ? `
            <div class="sw-box strengths">
              <div class="sw-label">✓ Strengths</div>
              <ul class="sw-list">
                ${competitor.strengths.map((s: string) => `<li>${s}</li>`).join('')}
              </ul>
            </div>
          ` : ''}
          ${competitor.weaknesses && competitor.weaknesses.length > 0 ? `
            <div class="sw-box weaknesses">
              <div class="sw-label">✗ Weaknesses</div>
              <ul class="sw-list">
                ${competitor.weaknesses.map((w: string) => `<li>${w}</li>`).join('')}
              </ul>
            </div>
          ` : ''}
        </div>
        
        ${competitor.features && competitor.features.length > 0 ? `
          <div class="feature-tags">
            ${competitor.features.map((f: string) => `<span class="feature-tag">${f}</span>`).join('')}
          </div>
        ` : ''}
        
        ${competitor.pricing ? `
          <div class="pricing-row">
            <span class="pricing-badge">${competitor.pricing.substring(0, 60)}${competitor.pricing.length > 60 ? '...' : ''}</span>
          </div>
        ` : ''}
      </div>
    `;
  }

  private renderCompetitorAnalysisHTML(data: any): string {
    // 🌍 Detect locale and get translations
    const locale = LocalizationService.detectLocale(typeof data === 'string' ? data : JSON.stringify(data));
    const t = LocalizationService.getTranslations(locale);

    // ✅ Handle markdown string output (new parallel processing returns markdown)
    if (typeof data === 'string') {
      // Parse markdown sections to extract structured data for custom rendering
      const sections = this.parseCompetitorMarkdown(data);
      
      return `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
          <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
          <style>
            :root {
              --surface-pure: #ffffff;
              --surface-lv1: #f8f9fa;
              --surface-lv2: #f1f3f5;
              --text-primary: #0f1013;
              --text-secondary: #636466;
              --text-tertiary: #939395;
              --stroke-primary: #d1d5db;
              --stroke-secondary: #e7e7e9;
              --blue-600: #4f46e5;
              --blue-500: #6172f3;
              --blue-100: #e0eaff;
              --green-600: #059669;
              --green-500: #10b981;
              --green-100: #d1fae5;
              --orange-500: #f59e0b;
              --orange-100: #fef3c7;
              --red-600: #dc2626;
              --red-500: #ef4444;
              --red-100: #fee2e2;
              --purple-500: #8b5cf6;
              --purple-100: #ede9fe;
            }
            
            * { box-sizing: border-box; margin: 0; padding: 0; }
            
            body {
              font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
              font-size: 14px;
              line-height: 1.6;
              color: var(--text-secondary);
              background: linear-gradient(135deg, #f8f9fa 0%, #ffffff 100%);
              padding: 40px;
              -webkit-font-smoothing: antialiased;
            }
            
            .report-container { max-width: 1100px; margin: 0 auto; }
            
            /* Header */
            .report-header {
              background: linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4338ca 100%);
              border-radius: 16px;
              padding: 32px 40px;
              margin-bottom: 32px;
              color: white;
              position: relative;
              overflow: hidden;
            }
            .report-header::before {
              content: '';
              position: absolute;
              top: -50%;
              right: -20%;
              width: 400px;
              height: 400px;
              background: radial-gradient(circle, rgba(255,255,255,0.1) 0%, transparent 70%);
              border-radius: 50%;
            }
            .report-header h1 {
              font-size: 28px;
              font-weight: 800;
              margin-bottom: 8px;
              letter-spacing: -0.03em;
            }
            .report-header p { opacity: 0.85; font-size: 15px; }
            .header-stats {
              display: flex;
              gap: 24px;
              margin-top: 24px;
            }
            .stat-box {
              background: rgba(255,255,255,0.15);
              border-radius: 10px;
              padding: 12px 20px;
              backdrop-filter: blur(10px);
            }
            .stat-box .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.7; }
            .stat-box .value { font-size: 24px; font-weight: 700; }
            
            /* Section Headers */
            .section {
              background: var(--surface-pure);
              border: 1px solid var(--stroke-secondary);
              border-radius: 16px;
              padding: 28px;
              margin-bottom: 24px;
            }
            .section-header {
              display: flex;
              align-items: center;
              gap: 14px;
              margin-bottom: 24px;
              padding-bottom: 16px;
              border-bottom: 1px solid var(--stroke-secondary);
            }
            .section-icon {
              width: 40px;
              height: 40px;
              border-radius: 10px;
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 20px;
            }
            .section-title {
              font-size: 18px;
              font-weight: 700;
              color: var(--text-primary);
              letter-spacing: -0.02em;
            }
            .section-count {
              margin-left: auto;
              font-size: 12px;
              font-weight: 600;
              padding: 4px 12px;
              border-radius: 20px;
              background: var(--surface-lv2);
              color: var(--text-tertiary);
            }
            
            /* Competitor Cards */
            .competitor-grid { display: grid; gap: 20px; }
            .competitor-card {
              background: var(--surface-lv1);
              border-radius: 14px;
              padding: 24px;
              border: 1px solid var(--stroke-secondary);
              transition: all 0.2s ease;
            }
            .competitor-card:hover {
              border-color: var(--blue-500);
              box-shadow: 0 4px 20px rgba(97, 114, 243, 0.12);
            }
            .competitor-header {
              display: flex;
              align-items: center;
              gap: 16px;
              margin-bottom: 16px;
            }
            .competitor-avatar {
              width: 48px;
              height: 48px;
              border-radius: 12px;
              background: linear-gradient(135deg, var(--blue-500) 0%, var(--purple-500) 100%);
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 20px;
              font-weight: 700;
              color: white;
            }
            .competitor-info h3 {
              font-size: 16px;
              font-weight: 700;
              color: var(--text-primary);
              margin-bottom: 2px;
            }
            .competitor-info a {
              font-size: 12px;
              color: var(--blue-500);
              text-decoration: none;
            }
            
            /* Feature List */
            .feature-list { list-style: none; display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
            .feature-tag {
              font-size: 11px;
              padding: 4px 10px;
              background: var(--surface-lv2);
              border-radius: 6px;
              color: var(--text-secondary);
              font-weight: 500;
            }
            
            /* SWOT */
            .swot-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
            .swot-box { border-radius: 14px; padding: 20px; }
            .swot-box h4 { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 12px; display: flex; align-items: center; gap: 8px; }
            .swot-list { list-style: none; }
            .swot-list li { font-size: 13px; position: relative; padding-left: 18px; margin-bottom: 6px; }
            .swot-list li::before { content: '•'; position: absolute; left: 0; font-weight: 900; }
            
            .swot-strengths { background: var(--green-100); color: var(--green-600); }
            .swot-weaknesses { background: var(--red-100); color: var(--red-600); }
            .swot-opportunities { background: var(--blue-100); color: var(--blue-600); }
            .swot-threats { background: var(--orange-100); color: var(--orange-500); }
            
            /* Pricing/Reviews */
            .pricing-row {
              display: flex;
              align-items: center;
              gap: 16px;
              margin-top: 14px;
              padding-top: 14px;
              border-top: 1px solid var(--stroke-secondary);
            }
            .pricing-badge {
              font-size: 13px;
              font-weight: 600;
              color: var(--blue-600);
              background: var(--blue-100);
              padding: 6px 14px;
              border-radius: 20px;
            }
            .review-badge {
              font-size: 12px;
              color: var(--orange-500);
            }
            
            /* Opportunity/Threat Cards */
            .ot-grid {
              display: grid;
              grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
              gap: 16px;
            }
            .ot-card {
              padding: 20px;
              border-radius: 12px;
              border: 1px solid;
            }
            .ot-card.opportunity {
              background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
              border-color: #86efac;
            }
            .ot-card.threat {
              background: linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%);
              border-color: #fca5a5;
            }
            .ot-header {
              display: flex;
              align-items: center;
              gap: 10px;
              margin-bottom: 10px;
            }
            .ot-number {
              width: 26px;
              height: 26px;
              border-radius: 50%;
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 13px;
              font-weight: 700;
            }
            .ot-card.opportunity .ot-number {
              background: var(--green-500);
              color: white;
            }
            .ot-card.threat .ot-number {
              background: var(--red-500);
              color: white;
            }
            .ot-title {
              font-size: 14px;
              font-weight: 600;
              color: var(--text-primary);
            }
            .ot-impact {
              font-size: 10px;
              font-weight: 600;
              padding: 2px 8px;
              border-radius: 10px;
              margin-left: auto;
            }
            .ot-card.opportunity .ot-impact {
              background: #166534;
              color: white;
            }
            .ot-card.threat .ot-impact {
              background: #991b1b;
              color: white;
            }
            .ot-description {
              font-size: 13px;
              line-height: 1.6;
            }
            .ot-card.opportunity .ot-description { color: #166534; }
            .ot-card.threat .ot-description { color: #7f1d1d; }
            
            /* Recommendations */
            .rec-list { display: flex; flex-direction: column; gap: 16px; }
            .rec-card {
              display: flex;
              gap: 16px;
              padding: 20px;
              background: var(--surface-lv1);
              border-radius: 12px;
              border: 1px solid var(--stroke-secondary);
            }
            .rec-number {
              width: 36px;
              height: 36px;
              border-radius: 10px;
              background: linear-gradient(135deg, var(--blue-500) 0%, var(--purple-500) 100%);
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 16px;
              font-weight: 700;
              color: white;
              flex-shrink: 0;
            }
            .rec-content { flex: 1; }
            .rec-title {
              font-size: 15px;
              font-weight: 600;
              color: var(--text-primary);
              margin-bottom: 6px;
            }
            .rec-badges {
              display: flex;
              gap: 8px;
              margin-bottom: 10px;
            }
            .rec-badge {
              font-size: 10px;
              font-weight: 600;
              padding: 3px 10px;
              border-radius: 12px;
            }
            .rec-badge.priority-critical { background: var(--red-100); color: var(--red-600); }
            .rec-badge.priority-high { background: var(--orange-100); color: var(--orange-500); }
            .rec-badge.priority-medium { background: var(--blue-100); color: var(--blue-500); }
            .rec-badge.effort { background: var(--purple-100); color: var(--purple-500); }
            .rec-description {
              font-size: 13px;
              color: var(--text-secondary);
              line-height: 1.6;
            }
            .rec-steps {
              margin-top: 12px;
              padding-top: 12px;
              border-top: 1px dashed var(--stroke-secondary);
            }
            .rec-step {
              font-size: 12px;
              color: var(--text-tertiary);
              padding: 4px 0;
              padding-left: 20px;
              position: relative;
            }
            .rec-step::before {
              content: '→';
              position: absolute;
              left: 0;
              color: var(--blue-500);
              font-weight: 600;
            }
            
            /* Feature Matrix */
            table {
              width: 100%;
              border-collapse: separate;
              border-spacing: 0;
              font-size: 13px;
              border-radius: 12px;
              overflow: hidden;
              border: 1px solid var(--stroke-secondary);
              margin: 16px 0;
            }
            table thead tr {
              background: linear-gradient(135deg, var(--surface-lv2) 0%, #edf0f5 100%);
            }
            table th {
              padding: 14px 16px;
              text-align: center;
              font-weight: 600;
              font-size: 11px;
              color: var(--text-tertiary);
              text-transform: uppercase;
              letter-spacing: 0.06em;
              border-bottom: 2px solid var(--stroke-secondary);
              white-space: nowrap;
            }
            table th:first-child {
              text-align: left;
              border-top-left-radius: 12px;
            }
            table th:last-child {
              border-top-right-radius: 12px;
            }
            table tbody tr {
              transition: background-color 0.15s;
            }
            table tbody tr:nth-child(even) {
              background: var(--surface-lv1);
            }
            table tbody tr:hover {
              background: #f0f4ff;
            }
            table td {
              padding: 12px 16px;
              border-bottom: 1px solid var(--stroke-secondary);
              text-align: center;
              font-size: 13px;
              color: var(--text-secondary);
            }
            table tbody tr:last-child td {
              border-bottom: none;
            }
            table tbody tr:last-child td:first-child {
              border-bottom-left-radius: 12px;
            }
            table tbody tr:last-child td:last-child {
              border-bottom-right-radius: 12px;
            }
            table td:first-child {
              text-align: left;
              font-weight: 500;
              color: var(--text-primary);
              background: var(--surface-pure);
              position: sticky;
              left: 0;
            }
            
            /* Blockquotes */
            .review-quote {
              background: var(--surface-lv1);
              border-left: 3px solid var(--blue-500);
              border-radius: 0 10px 10px 0;
              padding: 14px 18px;
              margin: 10px 0;
              font-style: italic;
              font-size: 13px;
            }
            .review-source {
              font-size: 11px;
              color: var(--text-tertiary);
              font-style: normal;
              margin-top: 6px;
            }
          </style>
        </head>
        <body>
          <div class="report-container">
            <!-- Header -->
            <div class="report-header">
              <h1>${t.competitorAnalysis}</h1>
              <p>${t.marketPosition}</p>
              <div class="header-stats">
                <div class="stat-box">
                  <div class="label">${t.competitors}</div>
                  <div class="value">${sections.competitors?.length || 0}</div>
                </div>
                <div class="stat-box">
                  <div class="label">${t.opportunities}</div>
                  <div class="value">${sections.opportunities?.length || 0}</div>
                </div>
                <div class="stat-box">
                  <div class="label">${t.threats}</div>
                  <div class="value">${sections.threats?.length || 0}</div>
                </div>
              </div>
            </div>
            
            <!-- Competitors Section -->
            ${sections.competitors && sections.competitors.length > 0 ? `
            <div class="section">
              <div class="section-header">
                <div class="section-icon" style="background: var(--blue-100); color: var(--blue-500);">🏢</div>
                <div class="section-title">${t.competitorProfiles}</div>
                <div class="section-count">${sections.competitors.length} ${t.analyzed}</div>
              </div>
              <div class="competitor-grid">
                ${sections.competitors.map((c: any, i: number) => this.renderCompetitorCard(c, i)).join('')}
              </div>
            </div>
            ` : ''}
            
            <!-- Feature Matrix -->
            ${sections.featureMatrix ? `
            <div class="section">
              <div class="section-header">
                <div class="section-icon" style="background: var(--purple-100); color: var(--purple-500);">📊</div>
                <div class="section-title">${t.featureMatrix}</div>
              </div>
              ${sections.featureMatrix}
            </div>
            ` : ''}
            
            <!-- Opportunities -->
            ${sections.opportunities && sections.opportunities.length > 0 ? `
            <div class="section">
              <div class="section-header">
                <div class="section-icon" style="background: var(--green-100); color: var(--green-500);">🚀</div>
                <div class="section-title">${t.marketOpportunities}</div>
                <div class="section-count">${sections.opportunities.length} ${t.identified}</div>
              </div>
              <div class="ot-grid">
                ${sections.opportunities.map((o: any, i: number) => `
                  <div class="ot-card opportunity">
                    <div class="ot-header">
                      <div class="ot-number">${i + 1}</div>
                      <div class="ot-title">${o.title}</div>
                      ${o.impact ? `<div class="ot-impact">${o.impact}</div>` : ''}
                    </div>
                    <div class="ot-description">${o.description}</div>
                  </div>
                `).join('')}
              </div>
            </div>
            ` : ''}
            
            <!-- Threats -->
            ${sections.threats && sections.threats.length > 0 ? `
            <div class="section">
              <div class="section-header">
                <div class="section-icon" style="background: var(--red-100); color: var(--red-500);">⚠️</div>
                <div class="section-title">${t.competitiveThreats}</div>
                <div class="section-count">${sections.threats.length} ${t.identified}</div>
              </div>
              <div class="ot-grid">
                ${sections.threats.map((t: any, i: number) => `
                  <div class="ot-card threat">
                    <div class="ot-header">
                      <div class="ot-number">${i + 1}</div>
                      <div class="ot-title">${t.title}</div>
                      ${t.severity ? `<div class="ot-impact">${t.severity}</div>` : ''}
                    </div>
                    <div class="ot-description">${t.description}</div>
                  </div>
                `).join('')}
              </div>
            </div>
            ` : ''}
            
            <!-- Recommendations -->
            ${sections.recommendations && sections.recommendations.length > 0 ? `
            <div class="section">
              <div class="section-header">
                <div class="section-icon" style="background: linear-gradient(135deg, var(--blue-100) 0%, var(--purple-100) 100%); color: var(--blue-500);">💡</div>
                <div class="section-title">${t.strategicRecommendations}</div>
                <div class="section-count">${sections.recommendations.length} ${t.actions}</div>
              </div>
              <div class="rec-list">
                ${sections.recommendations.map((r: any, i: number) => `
                  <div class="rec-card">
                    <div class="rec-number">${i + 1}</div>
                    <div class="rec-content">
                      <div class="rec-title">${this.parseInlineMarkdown(r.title)}</div>
                      <div class="rec-badges">
                        ${r.priority ? `<span class="rec-badge priority-${r.priority.toLowerCase()}">${(t as any)[r.priority.toLowerCase()] || r.priority}</span>` : ''}
                        ${r.effort ? `<span class="rec-badge effort">${r.effort} ${t.effort}</span>` : ''}
                      </div>
                      <div class="rec-description">${this.parseInlineMarkdown(r.description)}</div>
                      ${r.steps && r.steps.length > 0 ? `
                        <div class="rec-steps">
                          ${r.steps.map((s: string) => `<div class="rec-step">${s}</div>`).join('')}
                        </div>
                      ` : ''}
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
            ` : ''}
          </div>
          <script>
            // Transform Yes/No cells to styled badges
            document.querySelectorAll('table td').forEach(td => {
              const text = td.textContent.trim();
              if (text === 'Yes') {
                td.innerHTML = '<span style="display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:20px;background:#d1fae5;color:#059669;font-size:12px;font-weight:600;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>Yes</span>';
              } else if (text === 'No') {
                td.innerHTML = '<span style="display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:20px;background:#fee2e2;color:#dc2626;font-size:12px;font-weight:600;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>No</span>';
              }
            });
          </script>
        </body>
        </html>
      `;
    }
    
    // Legacy: Handle structured JSON object (backward compatibility)
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body {
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            font-size: 14px;
            line-height: 1.7;
            padding: 0;
            margin: 0;
            background-color: #ffffff;
            color: #636466;
          }
          .deliverable-competitor {
            max-width: 1200px;
            margin: 0 auto;
          }
          h2 {
            font-size: 22px;
            font-weight: 600;
            margin: 0 0 16px 0;
            color: #0f1013;
          }
          .competitor-table {
            width: 100%;
            border-collapse: collapse;
            background: #ffffff;
            border: 1px solid #e7e7e9;
            border-radius: 8px;
            overflow: hidden;
            margin: 16px 0;
          }
          .competitor-table th {
            background-color: #f8f9fa;
            padding: 10px 12px;
            text-align: left;
            font-weight: 600;
            color: #0f1013;
            border-bottom: 2px solid #e7e7e9;
          }
          .competitor-table td {
            padding: 10px 12px;
            border-bottom: 1px solid #e7e7e9;
            color: #636466;
          }
          .competitor-table tr:last-child td {
            border-bottom: none;
          }
        </style>
      </head>
      <body>
        <div class="deliverable-competitor">
          <h2>Competitor Analysis</h2>
          ${data.competitors && data.competitors.length > 0 ? `
            <table class="competitor-table">
              <thead>
                <tr>
                  <th>Competitor</th>
                  <th>Strengths</th>
                  <th>Weaknesses</th>
                  <th>Key Features</th>
                </tr>
              </thead>
              <tbody>
                ${data.competitors.map((c: any) => `
                  <tr>
                    <td><strong>${c.name}</strong></td>
                    <td>${c.strengths?.join(', ') || '-'}</td>
                    <td>${c.weaknesses?.join(', ') || '-'}</td>
                    <td>${c.keyFeatures?.join(', ') || '-'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          ` : ''}
        </div>
      </body>
      </html>
    `;
  }

  private renderCompetitorAnalysisMarkdown(data: any): string {
    // ✅ FIX: If data is already markdown string, return it directly
    if (typeof data === 'string') {
      return data;
    }
    
    // Legacy: Convert structured JSON to markdown (backward compatibility)
    let md = `# Competitor Analysis\n\n`;
    
    if (data.competitors && data.competitors.length > 0) {
      data.competitors.forEach((c: any) => {
        md += `## ${c.name}\n\n`;
        if (c.strengths) md += `**Strengths:** ${c.strengths.join(', ')}\n\n`;
        if (c.weaknesses) md += `**Weaknesses:** ${c.weaknesses.join(', ')}\n\n`;
        if (c.keyFeatures) md += `**Key Features:** ${c.keyFeatures.join(', ')}\n\n`;
      });
    }

    return md;
  }

  private renderAnalyticsReportHTML(data: any): string {
    return `
      <div class="deliverable-analytics">
        <h2>Analytics Report</h2>
        ${data.metrics && data.metrics.length > 0 ? `
          <div class="metrics-grid">
            ${data.metrics.map((m: any) => `
              <div class="metric-card">
                <h4>${m.name}</h4>
                <p class="metric-value">${m.value}</p>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  private renderPersonaHTML(data: any): string {
    // 🛡️ Safe extraction helpers - handle both string[] and object[] formats
    const extractListItems = (items: any[] | undefined, textKey: string): string => {
      if (!items || !Array.isArray(items) || items.length === 0) return '';
      return items.map(item => {
        if (typeof item === 'string') return item;
        // Handle object format: {goal: "...", priority: "..."} or {frustration: "...", severity: "..."}
        const text = item[textKey] || item.description || item.text || item.title || JSON.stringify(item);
        const meta = item.priority || item.severity || item.frequency || '';
        return meta ? `${text} <span class="meta">(${meta})</span>` : text;
      }).join('</li><li>');
    };

    const extractQuotes = (quotes: any[] | undefined): string => {
      if (!quotes || !Array.isArray(quotes) || quotes.length === 0) return '';
      return quotes.map(q => {
        const quote = typeof q === 'string' ? q : q.quote || q.text || '';
        const context = typeof q === 'object' ? q.context : '';
        return `<blockquote>"${quote}"${context ? ` <cite>— ${context}</cite>` : ''}</blockquote>`;
      }).join('');
    };

    // 🎨 Professional persona card rendering
    return `
      <div class="deliverable-persona">
        <div class="persona-header">
          ${data.avatar ? `<img src="${data.avatar}" alt="${data.name}" class="persona-avatar" style="width:80px;height:80px;border-radius:50%;object-fit:cover;margin-right:16px;" />` : ''}
          <div class="persona-info">
            <h2 style="margin:0;">${data.name || 'User Persona'}</h2>
            ${data.age ? `<p style="margin:4px 0;color:#666;"><strong>Age:</strong> ${data.age}</p>` : ''}
            ${data.occupation ? `<p style="margin:4px 0;color:#666;"><strong>Occupation:</strong> ${data.occupation}</p>` : ''}
            ${data.location ? `<p style="margin:4px 0;color:#666;"><strong>Location:</strong> ${data.location}</p>` : ''}
          </div>
        </div>
        
        ${data.bio ? `<div class="persona-section"><h3>Biography</h3><p>${data.bio}</p></div>` : ''}
        ${data.background ? `<div class="persona-section"><h3>Background</h3><p>${data.background}</p></div>` : ''}
        
        ${data.goals?.length ? `<div class="persona-section"><h3>🎯 Goals & Motivations</h3><ul><li>${extractListItems(data.goals, 'goal')}</li></ul></div>` : ''}
        ${data.frustrations?.length ? `<div class="persona-section"><h3>😤 Pain Points & Frustrations</h3><ul><li>${extractListItems(data.frustrations, 'frustration')}</li></ul></div>` : ''}
        ${data.behaviors?.length ? `<div class="persona-section"><h3>📅 Behaviors & Habits</h3><ul><li>${extractListItems(data.behaviors, 'behavior')}</li></ul></div>` : ''}
        
        ${data.quotes?.length ? `<div class="persona-section"><h3>💬 Key Quotes</h3>${extractQuotes(data.quotes)}</div>` : ''}
        ${data.dayInLife ? `<div class="persona-section"><h3>📆 A Day in the Life</h3><p>${data.dayInLife}</p></div>` : ''}
        
        ${data.tools?.length ? `<div class="persona-section"><h3>🛠️ Tools Used</h3><p>${data.tools.join(', ')}</p></div>` : ''}
        ${data.brands?.length ? `<div class="persona-section"><h3>🏷️ Brand Affinities</h3><p>${data.brands.join(', ')}</p></div>` : ''}
      </div>
    `;
  }

  /**
   * 🛡️ Render placeholder for empty/malformed persona data
   * Shows helpful error message instead of blank content
   */
  private renderEmptyPersonaPlaceholder(): string {
    return `
      <div class="deliverable-persona deliverable-error" style="padding:24px;">
        <div class="error-banner" style="background:#fef2f2;border:1px solid #ef4444;padding:16px;border-radius:8px;margin-bottom:16px;">
          <h3 style="color:#991b1b;margin:0 0 8px 0;">⚠️ Persona Data Could Not Be Generated</h3>
          <p style="color:#7f1d1d;margin:8px 0;">The AI tool did not return valid persona data. This may be due to:</p>
          <ul style="color:#7f1d1d;margin:8px 0;padding-left:20px;">
            <li>Insufficient context in the task description</li>
            <li>AI model timeout or rate limiting</li>
            <li>Parsing error in the response</li>
          </ul>
          <p style="color:#7f1d1d;margin:8px 0;"><strong>Action:</strong> Try regenerating this deliverable or provide more specific persona requirements in your project settings.</p>
        </div>
      </div>
    `;
  }


  private renderMindMapSVG(data: any): string {
    // Use ToolkitRenderer for professional mind maps
    try {
      // Parse mind map data if it's a string
      let mapData: MindMapData = data;
      if (typeof data === 'string') {
        mapData = JSON.parse(data);
      }

      // Use our professional toolkit renderer
      return ToolkitRenderer.renderMindMap(mapData);
    } catch (error) {
      logger.error('Failed to render mind map with ToolkitRenderer', { 
        error: error instanceof Error ? error.message : String(error),
      });
      // Fallback to simple SVG
      return this.renderFallbackMindMapSVG(data);
    }
  }

  private renderFallbackMindMapSVG(data: any): string {
    // Fallback for backward compatibility
    let mapData = data;
    if (typeof data === 'string') {
      try {
        mapData = JSON.parse(data);
      } catch (e) {
        mapData = data;
      }
    }

    const width = 1200;
    const height = 800;

    let svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">`;
    svg += `<defs><style>.central{fill:#6172f3;stroke:#4f5fd8;stroke-width:3;} .branch{fill:#f0f4ff;stroke:#6172f3;stroke-width:2;} .text{font-family:Inter,sans-serif;font-size:13px;fill:#0f1013;} .central-text{fill:#fff;font-weight:600;}</style></defs>`;

    // Central node
    svg += `<ellipse class="central" cx="600" cy="400" rx="120" ry="60"/>`;
    svg += `<text x="600" y="410" text-anchor="middle" class="central-text">${mapData.centralIdea || 'Central Idea'}</text>`;

    // Branches (simple radial layout)
    if (mapData.branches && Array.isArray(mapData.branches)) {
      const angleStep = (2 * Math.PI) / mapData.branches.length;
      mapData.branches.forEach((branch: any, i: number) => {
        const angle = i * angleStep;
        const x = 600 + Math.cos(angle) * 300;
        const y = 400 + Math.sin(angle) * 200;

        svg += `<line x1="600" y1="400" x2="${x}" y2="${y}" stroke="#6172f3" stroke-width="2"/>`;
        svg += `<ellipse class="branch" cx="${x}" cy="${y}" rx="80" ry="40"/>`;
        svg += `<text x="${x}" y="${y + 5}" text-anchor="middle" class="text">${typeof branch === 'string' ? branch : branch.title || 'Branch'}</text>`;
      });
    }

    svg += `</svg>`;
    return svg;
  }

  private renderChartSVG(data: any): string {
    // Use ToolkitRenderer for professional charts
    try {
      // Parse chart data if it's a string
      let chartData: ChartData = data;
      if (typeof data === 'string') {
        chartData = this.attemptJsonParse(data) as ChartData;
      }

      // Use our professional toolkit renderer
      return ToolkitRenderer.renderChart(chartData);
    } catch (error) {
      logger.error('Failed to render chart with ToolkitRenderer', { 
        error: error instanceof Error ? error.message : String(error),
      });
      // Fallback to simple SVG
      return this.renderFallbackChartSVG(data);
    }
  }

  private renderFallbackChartSVG(data: any): string {
    // Fallback for backward compatibility
    let chartData = data;
    if (typeof data === 'string') {
      try {
        chartData = this.attemptJsonParse(data);
      } catch (e) {
        chartData = { type: 'bar', data: [], title: 'Data Visualization' };
      }
    }

    const width = 800;
    const height = 500;
    const padding = { top: 60, right: 40, bottom: 80, left: 80 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;

    let svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">`;
    svg += `<defs><style>
      .chart-title{font-family:Inter,sans-serif;font-size:18px;font-weight:600;fill:#0f1013;}
      .axis-label{font-family:Inter,sans-serif;font-size:12px;fill:#636466;}
      .bar{fill:#6172f3;transition:fill 0.3s;}
      .bar:hover{fill:#4f5fd8;}
      .grid-line{stroke:#e7e7e9;stroke-width:1;stroke-dasharray:4,4;}
      .axis-line{stroke:#0f1013;stroke-width:2;}
    </style></defs>`;

    // Background
    svg += `<rect width="${width}" height="${height}" fill="#ffffff"/>`;

    // Title
    const title = chartData.title || chartData.chartTitle || 'Data Visualization';
    svg += `<text x="${width / 2}" y="30" text-anchor="middle" class="chart-title">${title}</text>`;

    // Determine chart type
    const chartType = chartData.type || chartData.chartType || 'bar';
    const dataPoints = chartData.data || chartData.values || [];

    if (chartType === 'bar' && Array.isArray(dataPoints) && dataPoints.length > 0) {
      // Bar Chart
      const maxValue = Math.max(...dataPoints.map((d: any) => typeof d === 'number' ? d : d.value || 0));
      const barWidth = chartWidth / dataPoints.length * 0.7;
      const barSpacing = chartWidth / dataPoints.length;

      // Grid lines
      for (let i = 0; i <= 5; i++) {
        const y = padding.top + (chartHeight / 5) * i;
        svg += `<line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" class="grid-line"/>`;
        const value = maxValue - (maxValue / 5) * i;
        svg += `<text x="${padding.left - 10}" y="${y + 4}" text-anchor="end" class="axis-label">${Math.round(value)}</text>`;
      }

      // Bars
      dataPoints.forEach((point: any, i: number) => {
        const value = typeof point === 'number' ? point : point.value || 0;
        const label = typeof point === 'object' ? (point.label || point.name || `Item ${i + 1}`) : `${i + 1}`;

        const barHeight = (value / maxValue) * chartHeight;
        const x = padding.left + i * barSpacing + (barSpacing - barWidth) / 2;
        const y = padding.top + chartHeight - barHeight;

        svg += `<rect class="bar" x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="4"/>`;
        svg += `<text x="${x + barWidth / 2}" y="${height - padding.bottom + 20}" text-anchor="middle" class="axis-label">${label}</text>`;
        svg += `<text x="${x + barWidth / 2}" y="${y - 5}" text-anchor="middle" class="axis-label" font-weight="600">${value}</text>`;
      });
    } else if (chartType === 'line' && Array.isArray(dataPoints) && dataPoints.length > 0) {
      // Line Chart
      const maxValue = Math.max(...dataPoints.map((d: any) => typeof d === 'number' ? d : d.value || 0));
      const pointSpacing = chartWidth / (dataPoints.length - 1 || 1);

      // Grid lines
      for (let i = 0; i <= 5; i++) {
        const y = padding.top + (chartHeight / 5) * i;
        svg += `<line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" class="grid-line"/>`;
      }

      // Line path
      let pathD = '';
      dataPoints.forEach((point: any, i: number) => {
        const value = typeof point === 'number' ? point : point.value || 0;
        const x = padding.left + i * pointSpacing;
        const y = padding.top + chartHeight - (value / maxValue) * chartHeight;

        pathD += i === 0 ? `M ${x},${y}` : ` L ${x},${y}`;

        // Data point circles
        svg += `<circle cx="${x}" cy="${y}" r="5" fill="#6172f3" stroke="#fff" stroke-width="2"/>`;
      });

      svg += `<path d="${pathD}" stroke="#6172f3" stroke-width="3" fill="none"/>`;
    } else {
      // Fallback: Simple text display
      svg += `<text x="${width / 2}" y="${height / 2}" text-anchor="middle" class="axis-label">No data available for visualization</text>`;
    }

    // Axes
    svg += `<line class="axis-line" x1="${padding.left}" y1="${padding.top + chartHeight}" x2="${width - padding.right}" y2="${padding.top + chartHeight}"/>`;
    svg += `<line class="axis-line" x1="${padding.left}" y1="${padding.top}" x2="${padding.left}" y2="${padding.top + chartHeight}"/>`;

    svg += `</svg>`;
    return svg;
  }

  private renderChartHTML(data: any): string {
    // Guard: If data is markdown or non-JSON string, render as text report instead
    if (typeof data === 'string') {
      const trimmed = data.trim();
      if (trimmed.startsWith('#') || trimmed.startsWith('*') || trimmed.startsWith('-') || !trimmed.startsWith('{')) {
        logger.warn('renderChartHTML received non-JSON data, falling back to text render', {
          dataPreview: trimmed.substring(0, 100),
        });
        return this.renderTextReportHTML(data);
      }
    }
    
    let chartData: any;
    try {
      chartData = typeof data === 'string' ? this.attemptJsonParse(data) : data;
    } catch (parseError) {
      logger.warn('Failed to parse chart data as JSON using robust parser, falling back to text render', {
        error: parseError instanceof Error ? parseError.message : String(parseError),
      });
      return this.renderTextReportHTML(data);
    }
    
    const dataPoints = chartData.data || chartData.values || [];

    return `
      <div class="deliverable-chart">
        <div class="chart-svg-container">
          ${this.renderChartSVG(data)}
        </div>
        ${dataPoints.length > 0 ? `
          <div class="chart-data-table">
            <h3>Data Table</h3>
            <table>
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Value</th>
                </tr>
              </thead>
              <tbody>
                ${dataPoints.map((point: any, i: number) => `
                  <tr>
                    <td>${typeof point === 'object' ? (point.label || point.name || `Item ${i + 1}`) : `Item ${i + 1}`}</td>
                    <td>${typeof point === 'number' ? point : point.value || 0}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : ''}
      </div>
    `;
  }

  private renderIASVG(data: any): string {
    // Information Architecture tree diagram
    let iaData = data;
    if (typeof data === 'string') {
      // Check if data contains SVG code directly (from tool output)
      if (data.includes('<svg')) {
        // Extract SVG from markdown code blocks
        const svgMatch = data.match(/```svg\n?([\s\S]*?)\n?```/);
        if (svgMatch && svgMatch[1]) {
          return svgMatch[1].trim();
        }
        // Or extract raw SVG
        const rawSvgMatch = data.match(/(<svg[\s\S]*?<\/svg>)/);
        if (rawSvgMatch && rawSvgMatch[1]) {
          return rawSvgMatch[1].trim();
        }
      }

      try {
        iaData = JSON.parse(data);
      } catch (e) {
        iaData = data;
      }
    }

    const width = 1400;
    const height = 1000;

    let svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">`;
    svg += `<defs><style>.ia-section{fill:#fff;stroke:#6172f3;stroke-width:2;rx:6;} .text{font-family:Inter,sans-serif;font-size:12px;fill:#0f1013;}</style></defs>`;

    // Title
    svg += `<text x="50%" y="30" text-anchor="middle" class="text" font-size="18" font-weight="600">Information Architecture</text>`;

    // Sections (hierarchical layout)
    if (iaData.sections && Array.isArray(iaData.sections)) {
      iaData.sections.forEach((section: any, i: number) => {
        const x = 100 + (i % 4) * 300;
        const y = 100 + Math.floor(i / 4) * 150;
        
        svg += `<rect class="ia-section" x="${x}" y="${y}" width="250" height="100" rx="6"/>`;
        svg += `<text x="${x + 125}" y="${y + 55}" text-anchor="middle" class="text" font-weight="600">${typeof section === 'string' ? section : section.title || 'Section'}</text>`;
      });
    }

    svg += `</svg>`;
    return svg;
  }

  private renderMeetingNotesMarkdown(data: any): string {
    let md = `# ${data.meetingTitle || 'Meeting Notes'}\n\n`;
    
    if (data.date) md += `**Date:** ${data.date}\n`;
    if (data.attendees) md += `**Attendees:** ${data.attendees.join(', ')}\n\n`;
    
    if (data.agenda) {
      md += `## Agenda\n\n`;
      data.agenda.forEach((item: string) => {
        md += `- ${item}\n`;
      });
      md += `\n`;
    }

    if (data.notes) {
      md += `## Notes\n\n${data.notes}\n\n`;
    }

    if (data.actionItems) {
      md += `## Action Items\n\n`;
      data.actionItems.forEach((item: any) => {
        md += `- [ ] ${item.task || item} ${item.assignee ? `(@${item.assignee})` : ''}\n`;
      });
    }

    return md;
  }

  private renderMeetingNotesHTML(data: any): string {
    return `
      <div class="deliverable-meeting">
        <h2>${data.meetingTitle || 'Meeting Notes'}</h2>
        ${data.date ? `<p><strong>Date:</strong> ${data.date}</p>` : ''}
        ${data.attendees ? `<p><strong>Attendees:</strong> ${data.attendees.join(', ')}</p>` : ''}
        ${data.agenda ? `
          <div class="meeting-section">
            <h3>Agenda</h3>
            <ul>${data.agenda.map((item: string) => `<li>${item}</li>`).join('')}</ul>
          </div>
        ` : ''}
        ${data.notes ? `
          <div class="meeting-section">
            <h3>Notes</h3>
            <p>${data.notes}</p>
          </div>
        ` : ''}
        ${data.actionItems ? `
          <div class="meeting-section">
            <h3>Action Items</h3>
            <ul>${data.actionItems.map((item: any) => `<li>${item.task || item} ${item.assignee ? `<strong>(@${item.assignee})</strong>` : ''}</li>`).join('')}</ul>
          </div>
        ` : ''}
      </div>
    `;
  }

  /**
   * 📋 Get all deliverables for a task
   */
  async getByTaskId(taskId: string): Promise<Deliverable[]> {
    return this.deliverableRepo.find({
      where: { taskId },
      relations: ['generatedByAgent'],
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * 📦 Get single deliverable with relations
   */
  async getById(id: string): Promise<Deliverable | null> {
    return this.deliverableRepo.findOne({
      where: { id },
      relations: ['task', 'generatedByAgent'],
    });
  }

  /**
   * 📊 Increment view count
   */
  async incrementViewCount(id: string): Promise<void> {
    await this.deliverableRepo.increment({ id }, 'viewCount', 1);
  }

  /**
   * 💾 Increment download count
   */
  async incrementDownloadCount(id: string): Promise<void> {
    await this.deliverableRepo.increment({ id }, 'downloadCount', 1);
  }

  /**
   * 📝 Render text report as Markdown
   */
  private renderTextReportMarkdown(data: any): string {
    // If data is already a string, return it as-is
    if (typeof data === 'string') {
      return data;
    }

    // If data is an object with content
    if (data.content) {
      return data.content;
    }

    // Otherwise, stringify the object as markdown code block
    return `\`\`\`json\n${JSON.stringify(data, null, 2)}\n\`\`\``;
  }

  /**
   * 🔒 Escape HTML entities to prevent XSS attacks
   * Simple HTML entity escaping (for plain text that will be inserted into HTML)
   */
  private escapeHtml(text: string): string {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    };
    return text.replace(/[&<>"']/g, (char) => map[char]);
  }

  /**
   * 🧠 Robust JSON Parser
   * Attempts to parse JSON from string using production-ready JSONRepair utility
   */
  private attemptJsonParse(data: string): any {
    const trimmed = data.trim();
    
    // Use the robust JSONRepair utility which handles:
    // - Markdown code blocks
    // - Missing commas/quotes
    // - Comments
    // - Single quotes
    const result = JSONRepair.repairAndParse(trimmed);
    
    if (result.success) {
      if (result.repaired) {
        logger.info('🔧 JSON repaired successfully', {
          strategies: result.strategies,
          originalLength: result.originalLength,
          repairedLength: result.repairedLength,
        });
      }
      return result.data;
    }

    // Capture the first 500 chars of the failing input for debugging
    logger.error('❌ JSON Parsing failed even with repair', {
      inputPreview: trimmed.substring(0, 500) + (trimmed.length > 500 ? '...' : ''),
      strategiesTried: result.strategies,
    });

    throw new Error('Could not parse JSON from input string');
  }

  /**
   * 🔒 Sanitize HTML to prevent XSS attacks
   * Uses production-ready 'xss' library with strict whitelist
   */
  private sanitizeHtml(_dirty: string): string {
    return xss(_dirty, {
      whiteList: {
        // Text formatting
        p: [], strong: [], em: [], u: [], s: [],
        code: ['class'], pre: ['class'],
        
        // Headings
        h1: [], h2: [], h3: [], h4: [], h5: [], h6: [],
        
        // Lists
        ul: [], ol: [], li: [],
        
        // Tables
        table: ['class'], thead: [], tbody: [], tr: [], th: [], td: [],
        
        // Divisions
        div: ['class', 'id', 'style'],
        span: ['class', 'style'],
        
        // Links (sanitized)
        a: ['href', 'title', 'target'],
        
        // Images (from our own domain only - enforced by onTagAttr)
        img: ['src', 'alt', 'title', 'width', 'height'],
        
        // SVG elements for deliverables
        svg: ['width', 'height', 'viewBox', 'xmlns'],
        rect: ['x', 'y', 'width', 'height', 'fill', 'stroke', 'rx'],
        circle: ['cx', 'cy', 'r', 'fill', 'stroke'],
        text: ['x', 'y', 'fill', 'font-family', 'font-size', 'text-anchor', 'dominant-baseline'],
        line: ['x1', 'y1', 'x2', 'y2', 'stroke', 'stroke-width'],
        path: ['d', 'fill', 'stroke', 'stroke-width'],
        g: ['transform'],
      },
      stripIgnoreTag: true,
      stripIgnoreTagBody: ['script', 'style'],
    });
  }

  /**
   * 📝 Parse inline markdown (bold, italic, code) and convert to HTML
   * Does this BEFORE escaping to preserve HTML tags we generate
   */
  private parseInlineMarkdown(text: string): string {
    // First escape HTML to prevent XSS
    let result = this.escapeHtml(text);

    // Then convert markdown to HTML tags (these are safe since we control them)
    // Bold: **text** or __text__ → <strong>text</strong>
    result = result.replace(/\*\*([^\*]+)\*\*/g, '<strong>$1</strong>');
    result = result.replace(/__([^_]+)__/g, '<strong>$1</strong>');

    // Italic: *text* or _text_ → <em>text</em>
    result = result.replace(/\*([^\*]+)\*/g, '<em>$1</em>');
    result = result.replace(/_([^_]+)_/g, '<em>$1</em>');

    // Inline code: `code` → <code>code</code>
    result = result.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Links: [text](url) → <a href="url">text</a>
    result = result.replace(/\[([^\]]+)\]\(([^\)]+)\)/g, '<a href="$2" target="_blank">$1</a>');

    return result;
  }

  /**
   * 🎨 Format Recommendation Text
   * Extracts priorities, cleans formatting, and applies markdown
   */
  private formatRecommendation(text: string, locale: Locale = 'en'): string {
    if (!text) return '';
    const t = LocalizationService.getTranslations(locale);
    
    // 1. Clean leading artifacts (bullet points, numberings like "1. ", "- ")
    let cleaned = text.trim().replace(/^[\.\-\s\d]+\s*/, '');
    
    // 2. Extract priority and format as badge
    // Supports (High), [Critical], {Medium}, etc.
    const priorityMatch = cleaned.match(/\((Critical|High|Medium|Low)\)|\[(Critical|High|Medium|Low)\]/i);
    let badge = '';
    
    if (priorityMatch) {
      const priority = (priorityMatch[1] || priorityMatch[2]).toLowerCase() as keyof Translations;
      const label = t[priority] || priority;
      
      const badgeColors: Record<string, { bg: string, text: string }> = {
        critical: { bg: '#fee2e2', text: '#dc2626' },
        high: { bg: '#fef3c7', text: '#b45309' },
        medium: { bg: '#dbeafe', text: '#1e40af' },
        low: { bg: '#f0fdf4', text: '#166534' }
      };
      
      const color = badgeColors[priority as string] || badgeColors.medium;
      badge = `<span style="background: ${color.bg}; color: ${color.text}; padding: 2px 8px; border-radius: 12px; font-size: 10px; font-weight: 700; margin-left: 8px; text-transform: uppercase; vertical-align: middle; white-space: nowrap;">${label}</span>`;
      
      // Remove the priority tag from the text
      cleaned = cleaned.replace(priorityMatch[0], '').trim();
    }
    
    // 3. Simple Markdown support (Bold, Italic, Code)
    // We escape HTML first to be safe, then inject our allowed tags
    const escaped = cleaned
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
      
    const formatted = escaped
      .replace(/\*\*([^\*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^\*]+)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
      
    return `${formatted}${badge}`;
  }

  /**
   * 📝 Render text report as HTML
   */
  private renderTextReportHTML(data: any): string {
    let content = '';

    // If data is a string, convert to HTML
    if (typeof data === 'string') {
      // Simple markdown-like conversion with XSS protection
      content = data
        .split('\n\n')
        .map(para => {
          // Headers
          if (para.startsWith('# ')) {
            return `<h1>${this.parseInlineMarkdown(para.substring(2))}</h1>`;
          } else if (para.startsWith('## ')) {
            return `<h2>${this.parseInlineMarkdown(para.substring(3))}</h2>`;
          } else if (para.startsWith('### ')) {
            return `<h3>${this.parseInlineMarkdown(para.substring(4))}</h3>`;
          }
          // 🛑 FIX: Markdown tables (| ... | format)
          else if (para.includes('|') && para.includes('\n|')) {
            const lines = para.split('\n').filter(line => line.trim().startsWith('|'));
            if (lines.length >= 2) {
              // First line is header
              const headerCells = lines[0].split('|').filter(cell => cell.trim() !== '');
              // Second line is separator (|---|---|), skip it
              const dataRows = lines.slice(2);
              
              let tableHtml = '<table>';
              // Header row
              tableHtml += '<thead><tr>';
              headerCells.forEach(cell => {
                tableHtml += `<th>${this.parseInlineMarkdown(cell.trim())}</th>`;
              });
              tableHtml += '</tr></thead>';
              
              // Data rows
              tableHtml += '<tbody>';
              dataRows.forEach(row => {
                const cells = row.split('|').filter(cell => cell.trim() !== '');
                tableHtml += '<tr>';
                cells.forEach(cell => {
                  tableHtml += `<td>${this.parseInlineMarkdown(cell.trim())}</td>`;
                });
                tableHtml += '</tr>';
              });
              tableHtml += '</tbody></table>';
              
              return tableHtml;
            }
            // Fallback: if table detection failed, render as paragraph
            return `<p>${this.parseInlineMarkdown(para)}</p>`;
          }
          // Lists
          else if (para.includes('\n- ') || para.startsWith('- ')) {
            const items = para.split('\n').filter(line => line.startsWith('- '));
            return `<ul>${items.map(item => `<li>${this.parseInlineMarkdown(item.substring(2))}</li>`).join('')}</ul>`;
          }
          // Regular paragraph
          else {
            return `<p>${this.parseInlineMarkdown(para)}</p>`;
          }
        })
        .join('\n');
    } else if (data.content) {
      content = `<p>${this.parseInlineMarkdown(data.content)}</p>`;
    } else {
      content = `<pre><code>${this.escapeHtml(JSON.stringify(data, null, 2))}</code></pre>`;
    }

    return `
      <div class="deliverable-text-report">
        <style>
          .deliverable-text-report {
            font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            line-height: 1.6;
            color: #0f1013;
            max-width: 800px;
            margin: 0 auto;
            padding: 20px;
          }
          .deliverable-text-report h1 {
            font-size: 28px;
            font-weight: 600;
            margin-bottom: 16px;
            color: #0f1013;
          }
          .deliverable-text-report h2 {
            font-size: 22px;
            font-weight: 600;
            margin-top: 24px;
            margin-bottom: 12px;
            color: #0f1013;
          }
          .deliverable-text-report h3 {
            font-size: 18px;
            font-weight: 600;
            margin-top: 20px;
            margin-bottom: 10px;
            color: #0f1013;
          }
          .deliverable-text-report p {
            margin-bottom: 12px;
            color: #636466;
          }
          .deliverable-text-report ul {
            margin-bottom: 12px;
            padding-left: 24px;
          }
          .deliverable-text-report li {
            margin-bottom: 6px;
            color: #636466;
          }
          .deliverable-text-report pre {
            background: #f8f9fa;
            padding: 12px;
            border-radius: 6px;
            overflow-x: auto;
          }
          .deliverable-text-report code {
            font-family: 'SF Mono', Monaco, Consolas, monospace;
            font-size: 13px;
          }
          /* 🛑 FIX: Table styles for markdown tables */
          .deliverable-text-report table {
            width: 100%;
            border-collapse: collapse;
            margin: 16px 0;
            font-size: 14px;
            background: #ffffff;
            border: 1px solid #e7e7e9;
            border-radius: 8px;
            overflow: hidden;
          }
          .deliverable-text-report th {
            background: #f8f9fa;
            padding: 12px 16px;
            text-align: left;
            font-weight: 600;
            color: #0f1013;
            border-bottom: 2px solid #e7e7e9;
          }
          .deliverable-text-report td {
            padding: 10px 16px;
            border-bottom: 1px solid #e7e7e9;
            color: #636466;
          }
          .deliverable-text-report tr:last-child td {
            border-bottom: none;
          }
          .deliverable-text-report tr:hover {
            background: #f8f9fa;
          }
        </style>
        ${content}
      </div>
    `;
  }

  /**
   * 📝 Render Professional Document as Markdown
   * Used for strategies, plans, recommendations, documentation
   */
  private renderProfessionalDocumentMarkdown(data: any): string {
    const lines: string[] = [];
    
    // Title
    lines.push(`# ${data.title || 'Professional Document'}`);
    lines.push('');
    
    // Category badge
    if (data.category) {
      lines.push(`**📋 Category:** ${data.category.charAt(0).toUpperCase() + data.category.slice(1)}`);
      lines.push('');
    }
    
    // Executive Summary
    if (data.summary) {
      lines.push('## Executive Summary');
      lines.push('');
      lines.push(data.summary);
      lines.push('');
    }
    
    // Main Content (with duplicate Executive Summary removed)
    if (data.content) {
      // 🔥 FIX: Remove duplicate Executive Summary from content if summary is provided separately
      let cleanedContent = data.content;
      if (data.summary) {
        cleanedContent = data.content
          .replace(/^##\s*Executive\s*Summary\s*\n/gim, '')
          .replace(/^###\s*Executive\s*Summary\s*\n/gim, '')
          .replace(/^#\s*Executive\s*Summary\s*\n/gim, '')
          .trim();
      }
      if (cleanedContent) {
        lines.push('---');
        lines.push('');
        lines.push(cleanedContent);
        lines.push('');
      }
    }
    
    // Sections (if structured)
    if (data.sections && Array.isArray(data.sections) && data.sections.length > 0) {
      lines.push('---');
      lines.push('');
      data.sections.forEach((section: { heading?: string; title?: string; content: string }) => {
        lines.push(`## ${section.heading || section.title || 'Section'}`);
        lines.push('');
        lines.push(section.content);
        lines.push('');
      });
    }
    
    // Key Takeaways
    if (data.keyTakeaways && Array.isArray(data.keyTakeaways) && data.keyTakeaways.length > 0) {
      lines.push('## 🎯 Key Takeaways');
      lines.push('');
      data.keyTakeaways.forEach((takeaway: string) => {
        lines.push(`- ${takeaway}`);
      });
      lines.push('');
    }
    
    // Action Items
    if (data.actionItems && Array.isArray(data.actionItems) && data.actionItems.length > 0) {
      lines.push('## ✅ Action Items');
      lines.push('');
      data.actionItems.forEach((item: string, index: number) => {
        lines.push(`${index + 1}. ${item}`);
      });
      lines.push('');
    }
    
    // Target Audience
    if (data.targetAudience) {
      lines.push('---');
      lines.push('');
      lines.push(`**👥 Target Audience:** ${data.targetAudience}`);
      lines.push('');
    }
    
    // Footer with metadata
    if (data.metadata?.generatedAt) {
      lines.push('---');
      lines.push('');
      lines.push(`*Generated: ${new Date(data.metadata.generatedAt).toLocaleString()}*`);
    }
    
    return lines.join('\n');
  }

  /**
   * 📝 Render Professional Document as HTML
   * Professional styling for text-based deliverables
   */
  private renderProfessionalDocumentHTML(data: any): string {
    // 🔥 FIX: Remove duplicate Executive Summary from content if summary is provided separately
    let cleanedContent = data.content || '';
    if (data.summary && cleanedContent) {
      // Remove markdown executive summary headings that would create duplicates
      cleanedContent = cleanedContent
        .replace(/^##\s*Executive\s*Summary\s*\n?/gim, '')
        .replace(/^###\s*Executive\s*Summary\s*\n?/gim, '')
        .replace(/^#\s*Executive\s*Summary\s*\n?/gim, '')
        .trim();
      
      // 🔥 FIX: Also remove the first paragraph if it's substantially similar to the summary
      // This handles cases where content starts with duplicate summary text
      const summaryNormalized = data.summary.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
      const firstParagraphMatch = cleanedContent.match(/^([^\n]+)/);
      if (firstParagraphMatch) {
        const firstParagraph = firstParagraphMatch[1].toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
        // Check if first 50 chars overlap significantly (indicates duplicate)
        const summaryStart = summaryNormalized.substring(0, 60);
        const contentStart = firstParagraph.substring(0, 60);
        if (summaryStart && contentStart && (
          summaryStart.includes(contentStart.substring(0, 30)) ||
          contentStart.includes(summaryStart.substring(0, 30))
        )) {
          // Remove the first paragraph (duplicate of summary)
          cleanedContent = cleanedContent.replace(/^[^\n]+\n?/, '').trim();
        }
      }
    }

    return `
      <div class="professional-document">
        <style>
            background: transparent;
          }
          .professional-document h1 {
            font-size: 24px;
            font-weight: 700;
            margin-bottom: 8px;
            color: #0f1013;
            letter-spacing: -0.02em;
            line-height: 1.2;
          }
          .professional-document .meta-info {
            font-size: 12px;
            color: #939395;
            margin-bottom: 24px;
            display: flex;
            align-items: center;
            gap: 12px;
            font-weight: 500;
          }
          .professional-document h2 {
            font-size: 16px;
            font-weight: 700;
            color: #0f1013;
            margin-top: 32px;
            margin-bottom: 12px;
            letter-spacing: -0.01em;
            display: flex;
            align-items: center;
            gap: 8px;
            text-transform: uppercase;
            font-size: 12px;
            letter-spacing: 0.05em;
          }
          .professional-document h2::before {
            content: '';
            display: block;
            width: 3px;
            height: 14px;
            background: #6172f3;
            border-radius: 2px;
          }
          .professional-document h2:first-child {
            margin-top: 0;
          }
          .professional-document h3 {
            font-size: 15px;
            font-weight: 600;
            color: #0f1013;
            margin-top: 24px;
            margin-bottom: 10px;
          }
          .professional-document p {
            font-size: 14px;
            color: #636466;
            margin-bottom: 16px;
            line-height: 1.7;
          }
          .professional-document ul, .professional-document ol {
            margin: 16px 0;
            padding-left: 20px;
            color: #636466;
          }
          .professional-document li {
            margin-bottom: 8px;
            font-size: 14px;
            line-height: 1.6;
          }
          .professional-document .tag {
            font-size: 10px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            color: #6172f3;
            background: #e0eaff;
            padding: 4px 10px;
            border-radius: 6px;
          }
          .professional-document blockquote {
            border-left: 3px solid #6172f3;
            background: #f8f8f8;
            padding: 16px 20px;
            margin: 24px 0;
            font-style: italic;
            color: #4B4C4E;
            border-radius: 0 8px 8px 0;
            font-size: 14px;
          }
          .professional-document hr {
            border: none;
            border-top: 1px solid #e7e7e9;
            margin: 32px 0;
          }
          .professional-document .content-section {
            margin-top: 24px;
          }
          .professional-document .sections-container {
            margin-top: 24px;
          }
          .professional-document .section-block {
            margin-bottom: 24px;
          }
        </style>
        
        <div class="doc-header">
          <h1>${this.escapeHtml(data.title || 'Professional Document')}</h1>
          <div class="meta-info">
            ${data.category ? `<span class="tag">${data.category}</span>` : ''}
            ${data.metadata?.generatedAt ? `<span>Generated ${new Date(data.metadata.generatedAt).toLocaleDateString()}</span>` : ''}
          </div>
        </div>
        
        ${data.summary ? `
        <div style="margin-bottom: 16px;">
          <h2>Executive Summary</h2>
          <p>${this.escapeHtml(data.summary)}</p>
        </div>
        ` : ''}
        
        ${cleanedContent ? `
        <div class="content-section">
          ${this.renderMarkdownToHTML(cleanedContent)}
        </div>
        ` : ''}
        
        ${data.keyTakeaways && data.keyTakeaways.length > 0 ? `
        <div style="margin-top: 20px;">
          <h2>Key Takeaways</h2>
          <ul>
            ${data.keyTakeaways.map((t: string) => `<li>${this.escapeHtml(t)}</li>`).join('')}
          </ul>
        </div>
        ` : ''}
        
        ${data.sections && data.sections.length > 0 ? `
        <div class="sections-container">
          ${data.sections.map((section: { heading?: string; title?: string; content?: string }) => `
            <div class="section-block">
              ${(section.heading || section.title) ? `<h2>${this.escapeHtml(section.heading || section.title || '')}</h2>` : ''}
              ${section.content ? `<div>${this.renderMarkdownToHTML(section.content)}</div>` : ''}
            </div>
          `).join('')}
        </div>
        ` : ''}
        
        ${data.actionItems && data.actionItems.length > 0 ? `
        <div style="margin-top: 20px;">
          <h2>Action Items</h2>
          <ol>
            ${data.actionItems.map((item: string) => `<li>${this.escapeHtml(item)}</li>`).join('')}
          </ol>
        </div>
        ` : ''}
        
        ${data.targetAudience ? `
        <div style="margin-top: 24px; padding-top: 12px; border-top: 1px solid #e5e7eb; font-size: 13px; color: #6b7280;">
          <strong>Target Audience:</strong> ${this.escapeHtml(data.targetAudience)}
        </div>
        ` : ''}
      </div>
    `;
  }

  /**
   * 📝 Simple Markdown to HTML converter
   */
  private renderMarkdownToHTML(markdown: string): string {
    if (!markdown) return '';
    
    const lines = markdown.split('\n');
    const htmlBlocks: string[] = [];
    let currentParagraph: string[] = [];
    let listType: 'ul' | 'ol' | null = null;
    let listItems: string[] = [];
    
    const flushParagraph = () => {
      if (currentParagraph.length > 0) {
        const text = currentParagraph.join(' ').trim();
        if (text) {
          htmlBlocks.push(`<p>${this.parseInlineMarkdown(text)}</p>`);
        }
        currentParagraph = [];
      }
    };
    
    const flushList = () => {
      if (listItems.length > 0 && listType) {
        const tag = listType;
        htmlBlocks.push(`<${tag}>${listItems.map(item => `<li>${this.parseInlineMarkdown(item)}</li>`).join('')}</${tag}>`);
        listItems = [];
        listType = null;
        listType = null;
      }
    };
    
    for (const line of lines) {
      const trimmed = line.trim();
      
      // Empty line - flush current content
      if (!trimmed) {
        flushList();
        flushParagraph();
        continue;
      }
      
      // Headers (must start with # and have space after)
      if (trimmed.startsWith('### ')) {
        flushList();
        flushParagraph();
        htmlBlocks.push(`<h3>${this.parseInlineMarkdown(trimmed.substring(4))}</h3>`);
        continue;
      }
      if (trimmed.startsWith('## ')) {
        flushList();
        flushParagraph();
        htmlBlocks.push(`<h2>${this.parseInlineMarkdown(trimmed.substring(3))}</h2>`);
        continue;
      }
      if (trimmed.startsWith('# ')) {
        flushList();
        flushParagraph();
        htmlBlocks.push(`<h1>${this.parseInlineMarkdown(trimmed.substring(2))}</h1>`);
        continue;
      }
      
      // Bullet list
      if (trimmed.startsWith('- ')) {
        flushParagraph();
        if (listType !== 'ul') {
          flushList();
          listType = 'ul';
          listType = 'ul';
        }
        listItems.push(trimmed.substring(2));
        continue;
      }
      
      // Numbered list
      if (/^\d+\.\s/.test(trimmed)) {
        flushParagraph();
        if (listType !== 'ol') {
          flushList();
          listType = 'ol';
          listType = 'ol';
        }
        listItems.push(trimmed.replace(/^\d+\.\s/, ''));
        continue;
      }
      
      // Regular content - add to current paragraph
      flushList();
      currentParagraph.push(trimmed);
    }
    
    // Flush remaining content
    flushList();
    flushParagraph();
    
    return htmlBlocks.join('\n');
  }

  /**
   * 🎨 Wrap SVG in HTML with proper styling (aligns with frontend design system)
   */
  private wrapSVGInHTML(svg: string, title: string): string {
    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      margin: 0;
      padding: 20px;
      background: #ffffff;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
    }
    .svg-container {
      width: 100%;
      background: #ffffff;
      border-radius: 8px;
      border: 1px solid #e7e7e9;
      padding: 20px;
      box-shadow: 0px 4px 16px rgba(0, 0, 0, 0.05);
    }
    .svg-container svg {
      max-width: 100%;
      height: auto;
      display: block;
      margin: 0 auto;
    }
  </style>
</head>
<body>
  <div class="svg-container">
    ${svg}
  </div>
</body>
</html>
    `;
  }

  /**
   * ✅ NEW: Trigger auto-review for deliverable
   * Async method - runs in background after deliverable creation
   */
  private async triggerAutoReview(deliverable: Deliverable, task: Task): Promise<void> {
    try {
      logger.info('🔍 Starting auto-review', {
        deliverableId: deliverable.id,
        type: deliverable.type,
        taskId: task.id,
      });

      // Import QualityReviewerAgent (dynamic to avoid circular deps)
      const { QualityReviewerAgent } = await import('./QualityReviewerAgent');

      // Perform review
      const review = await QualityReviewerAgent.reviewDeliverable(deliverable, task);

      // Update deliverable with review results
      deliverable.qualityScore = review.score;
      deliverable.qualityLevel = review.level;
      deliverable.reviewFeedback = {
        strengths: review.strengths,
        improvements: review.improvements,
        summary: review.summary,
        criteria: review.criteria,
      };
      deliverable.reviewedAt = new Date();
      deliverable.reviewedBy = null; // AI review, no specific agent
      deliverable.autoReviewed = true;

      await this.deliverableRepo.save(deliverable);

      // Trigger quality gate hook (fires WebSocket suggestion for low scores)
      workflowLifecycleService.onDeliverableReviewed(deliverable, review).catch(err => {
        logger.error('Quality gate hook failed', { deliverableId: deliverable.id, error: err });
      });

      logger.info('✅ Auto-review completed', {
        deliverableId: deliverable.id,
        score: review.score,
        level: review.level,
      });

      // Emit WebSocket event for real-time update
      try {
        const { emitToWorkspace } = await import('../websocket/WebSocketService');
        const taskWithProject = await this.taskRepo.findOne({
          where: { id: task.id },
          relations: ['project', 'project.workspace'],
        });

        if (taskWithProject?.project?.workspace) {
          emitToWorkspace(taskWithProject.project.workspace.id, 'deliverable_reviewed', {
            deliverableId: deliverable.id,
            taskId: task.id,
            score: review.score,
            level: review.level,
          });
        }
      } catch (wsError) {
        logger.warn('⚠️ Failed to emit review WebSocket event', {
          error: wsError instanceof Error ? wsError.message : 'Unknown',
        });
      }
    } catch (error) {
      logger.error('❌ Auto-review failed', {
        deliverableId: deliverable.id,
        error: error instanceof Error ? error.message : 'Unknown',
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  }

  private renderTrendAnalysisHTML(data: any): string {
    // 🔥 FIX: Handle string output (if tool returned JSON string)
    let trendData = data;
    if (typeof data === 'string') {
      try {
        const jsonMatch = data.match(/```json\n([\s\S]*?)\n```/);
        if (jsonMatch) {
          trendData = JSON.parse(jsonMatch[1]);
        } else {
          trendData = JSON.parse(data);
        }
      } catch (e) {
        // Fallback to text report if parsing fails
        return this.renderTextReportHTML(data);
      }
    }

    if (!trendData.trends || !Array.isArray(trendData.trends)) {
        return this.renderTextReportHTML(data);
    }

    return `
      <div class="trend-analysis">
        <style>
          .trend-analysis {
            font-family: 'Inter', sans-serif;
            color: #1f2937;
          }
          .trend-header {
            margin-bottom: 32px;
            padding-bottom: 24px;
            border-bottom: 1px solid #e5e7eb;
          }
          .trend-summary {
            font-size: 1.1em;
            color: #4b5563;
            margin-bottom: 32px;
            line-height: 1.6;
          }
          .trend-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 24px;
            margin-bottom: 48px;
          }
          .trend-card {
            background: #ffffff;
            border: 1px solid #e5e7eb;
            border-radius: 12px;
            padding: 24px;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
            transition: transform 0.2s;
          }
          .trend-card:hover {
            transform: translateY(-2px);
            box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);
          }
          .trend-title {
            font-size: 1.25em;
            font-weight: 700;
            margin-bottom: 12px;
            color: #111827;
          }
          .trend-impact-badge {
            display: inline-block;
            padding: 4px 12px;
            border-radius: 9999px;
            font-size: 0.8em;
            font-weight: 600;
            margin-bottom: 16px;
          }
          .impact-High { background: #fee2e2; color: #991b1b; }
          .impact-Medium { background: #fef3c7; color: #92400e; }
          .impact-Low { background: #d1fae5; color: #065f46; }
          
          .wildcards-section {
            background: #f3f4f6;
            padding: 24px;
            border-radius: 12px;
            margin-top: 32px;
          }
        </style>

        <div class="trend-header">
            <h1>Trend Forecast: ${this.escapeHtml(trendData.industry)}</h1>
            <p><strong>Timeframe:</strong> ${this.escapeHtml(trendData.timeframe)}</p>
        </div>

        <div class="trend-summary">
            ${this.escapeHtml(trendData.summary)}
        </div>

        <h2>Key Trends</h2>
        <div class="trend-grid">
            ${trendData.trends.map((trend: any) => `
                <div class="trend-card">
                    <span class="trend-impact-badge impact-${trend.impact}">Impact: ${trend.impact}</span>
                    <div class="trend-title">${this.escapeHtml(trend.name)}</div>
                    <p>${this.escapeHtml(trend.description)}</p>
                    <div style="margin-top: 16px; font-size: 0.9em; color: #6b7280;">
                        <strong>Timeline:</strong> ${this.escapeHtml(trend.timeline)}
                    </div>
                </div>
            `).join('')}
        </div>

        ${trendData.wildcards && trendData.wildcards.length > 0 ? `
            <div class="wildcards-section">
                <h2>⚠️ Wildcards</h2>
                <ul>
                    ${trendData.wildcards.map((w: string) => `<li>${this.escapeHtml(w)}</li>`).join('')}
                </ul>
            </div>
        ` : ''}
      </div>
    `;
  }

  /**
   * Reverse mapping of mapToolToDeliverableType — maps deliverable type to tool name
   */
  private deliverableTypeToToolName(type: DeliverableType): string | null {
    const reverseMapping: Record<string, string> = {
      user_interview: 'conduct_ai_interview',
      survey_results: 'create_ai_survey',
      competitor_analysis: 'analyze_competitors',
      analytics_report: 'get_google_analytics_data',
      heuristic_evaluation: 'create_heuristic_evaluation',
      persona: 'create_persona',
      web_research: 'web_search',
      journey_map: 'create_journey_map',
      user_flow: 'create_user_flow',
      wireframe: 'create_wireframe',
      ui_design: 'create_ui_design',
      flowchart: 'create_flowchart',
      erd: 'create_erd',
      mind_map: 'create_mind_map',
      information_architecture: 'create_information_architecture',
      site_map: 'create_site_map',
      data_table: 'create_table',
      slide_deck: 'create_slide_deck',
      business_model_canvas: 'create_business_model_canvas',
      landing_page: 'create_landing_page',
      multi_page_website: 'create_multi_page_website',
      swot_analysis: 'create_swot_analysis',
      email_template: 'create_email_template',
      code_component: 'generate_code_component',
      pitch_deck: 'create_pitch_deck',
      meeting_notes: 'organize_team_meeting',
      trend_analysis: 'predict_industry_trends',
      chart: 'visualize_data',
      professional_document: 'generate_professional_response',
    };

    return reverseMapping[type] || null;
  }

  /**
   * Regenerate a deliverable with fresh AI output
   * Re-runs the original tool to produce genuinely new content.
   * @param deliverableId - ID of the deliverable to regenerate
   * @param context - User and workspace context for credits, plus optional feedback
   */
  async regenerate(
    deliverableId: string,
    context: { userId: string; workspaceId?: string; feedback?: string }
  ): Promise<Deliverable> {
    const deliverable = await this.deliverableRepo.findOne({
      where: { id: deliverableId },
      relations: ['task', 'task.assignedTo', 'task.project'],
    });

    if (!deliverable) {
      throw new Error('Deliverable not found');
    }

    // Import CreditService for balance check
    const { CreditService } = await import('./CreditService');

    // Check if original deliverable had low quality — free regeneration
    const originalQualityScore = deliverable.qualityScore ?? 100;
    const isFreeRegeneration = originalQualityScore < 50;

    if (isFreeRegeneration) {
      logger.info('🎁 Free regeneration — original quality score below 50', {
        deliverableId,
        originalQualityScore,
      });
    } else {
      // Balance check only — no hold. Per-API-call billing via CostTrackingService
      // already deducts actual token costs for each AI call during tool execution.
      // Using holdCredits here would cause double-charging (hold + per-call deductions).
      const estimate = await CreditService.estimateTaskCredits(
        deliverable.type,
        context.userId
      );

      const balance = await CreditService.getBalance(context.userId);
      if (balance.total < estimate.estimatedCredits) {
        throw new Error(`Insufficient credits for regeneration. Need ~${estimate.estimatedCredits.toFixed(1)}, have ${balance.total.toFixed(1)}`);
      }

      logger.info('💰 Credit check passed for regeneration', {
        deliverableId, balance: balance.total, estimated: estimate.estimatedCredits,
      });
    }

    // Look up the tool that created this deliverable
    const toolName = this.deliverableTypeToToolName(deliverable.type as DeliverableType);

    if (!toolName) {
      logger.warn('⚠️ No tool mapping found for regeneration, falling back to metadata bump', {
        deliverableId,
        type: deliverable.type,
      });
      // Fallback: bump version metadata (legacy behavior)
      const currentVersion = (deliverable.content?.metadata as any)?.regeneratedVersion || 1;
      deliverable.content = {
        ...deliverable.content,
        metadata: {
          ...deliverable.content?.metadata,
          regeneratedAt: new Date().toISOString(),
          regeneratedVersion: currentVersion + 1,
        } as any,
      };
      deliverable.updatedAt = new Date();
      await this.deliverableRepo.save(deliverable);
      return deliverable;
    }

    // Build regeneration args from original deliverable data
    const originalData = deliverable.content?.data || {};
    const regenerationArgs: any = {
      ...originalData,
      _workflowContext: {
        taskId: deliverable.task?.id,
        taskTitle: deliverable.task?.title,
        projectId: deliverable.task?.project?.id,
        projectName: deliverable.task?.project?.name,
      },
    };

    // Inject user feedback into args if provided
    if (context.feedback) {
      regenerationArgs._regenerationFeedback = context.feedback;
    }

    logger.info('🔄 Regenerating deliverable with real tool execution', {
      deliverableId,
      toolName,
      type: deliverable.type,
      hasFeedback: !!context.feedback,
    });

    try {
      // Execute the tool to get fresh content
      const { ToolExecutionService } = await import('./ToolExecutionService');
      const toolResult = await ToolExecutionService.executeTool(toolName, regenerationArgs);

      if (!toolResult.success || !toolResult.data) {
        throw new Error(`Tool execution failed: ${toolResult.error || 'Unknown error'}`);
      }

      // Create a new deliverable from the fresh tool output
      const newDeliverable = await this.createFromToolOutput({
        taskId: deliverable.task.id,
        agentId: deliverable.generatedBy || deliverable.task.assignedTo?.id || 'system',
        toolOutput: {
          toolName,
          output: toolResult.data,
        },
      });

      if (newDeliverable) {
        // Add free regeneration flag if applicable
        if (isFreeRegeneration) {
          newDeliverable.content = {
            ...newDeliverable.content,
            metadata: {
              ...newDeliverable.content?.metadata,
              freeRegeneration: true,
            } as any,
          };
          await this.deliverableRepo.save(newDeliverable);
        }

        // Mark old deliverable as superseded
        deliverable.content = {
          ...deliverable.content,
          metadata: {
            ...deliverable.content?.metadata,
            supersededBy: newDeliverable.id,
            supersededAt: new Date().toISOString(),
          } as any,
        };
        await this.deliverableRepo.save(deliverable);

        logger.info('✅ Deliverable regenerated successfully', {
          oldDeliverableId: deliverableId,
          newDeliverableId: newDeliverable.id,
          toolName,
          type: deliverable.type,
          isFreeRegeneration,
        });

        // 📸 Create version snapshot for the regenerated deliverable (async, non-blocking)
        this.createVersionSnapshot(newDeliverable, 'regenerated', 'Regenerated with fresh AI output').catch(() => {});

        return newDeliverable;
      }

      // If createFromToolOutput returned null, return original with updated metadata
      throw new Error('createFromToolOutput returned null');
    } catch (error) {
      logger.error('❌ Regeneration via tool failed, falling back to metadata bump', {
        deliverableId,
        toolName,
        error: error instanceof Error ? error.message : 'Unknown',
      });

      // Fallback: bump version metadata
      const currentVersion = (deliverable.content?.metadata as any)?.regeneratedVersion || 1;
      deliverable.content = {
        ...deliverable.content,
        metadata: {
          ...deliverable.content?.metadata,
          regeneratedAt: new Date().toISOString(),
          regeneratedVersion: currentVersion + 1,
          regenerationError: error instanceof Error ? error.message : 'Unknown error',
        } as any,
      };
      deliverable.updatedAt = new Date();
      await this.deliverableRepo.save(deliverable);
      return deliverable;
    }
  }
}

export const deliverableService = new DeliverableService();
