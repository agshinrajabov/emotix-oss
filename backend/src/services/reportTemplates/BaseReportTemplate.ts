import { Agent } from '../../models/Agent';
import { Task } from '../../models/Task';
import { Deliverable } from '../../models/Deliverable';
import { ReportLayout, ReportType, ReportTheme, REPORT_THEMES, DynamicSection } from '../../types/ReportLayout';
import { PersonaEngine } from '../../framework/persona/PersonaEngine';
import { UnifiedAIService } from '../../framework/integration/UnifiedAIService';
import { ReportConfigService } from '../ReportConfigService';
import { logger } from '../../config/logger';
import { JSONRepair } from '../../utils/jsonRepair';

/**
 * GeneratedReport Interface
 * 
 * 🔧 DYNAMIC SECTIONS ARCHITECTURE:
 * - Legacy fields (keyFindings, insights, etc.) are now OPTIONAL
 * - New `dynamicSections` field allows AI to generate appropriate sections
 * - Frontend should prefer `dynamicSections` when available
 */
export interface GeneratedReport {
  title: string;
  executiveSummary: string;
  methodology?: string;  // Now optional
  
  // 🔧 LEGACY FIELDS (kept for backward compatibility)
  keyFindings?: string[];
  insights?: string[];
  recommendations?: string[];
  nextSteps?: string[];
  customSections?: Record<string, any>;
  
  // 🔧 NEW: Dynamic sections - AI generates appropriate sections per deliverable type
  dynamicSections?: DynamicSection[];
}

export interface ReportContext {
  task: Task;
  agent: Agent;
  deliverables: Deliverable[];
  hasSubtasks?: boolean; // ✅ NEW: Flag to indicate if task has subtasks (for comprehensive report detection)
}

/**
 * Base Abstract Class for Report Templates
 * All report types must extend this class
 */
export abstract class BaseReportTemplate {
  protected reportType: ReportType;
  protected context: ReportContext;

  /**
   * Cached findings bundle — generated once, shared across the 4 getter methods
   */
  private findingsBundleCache: {
    keyFindings: string[];
    insights: string[];
    recommendations: string[];
    nextSteps: string[];
  } | null = null;

  constructor(reportType: ReportType, context: ReportContext) {
    this.reportType = reportType;
    this.context = context;
  }

  /**
   * Report-specific system prompt that keeps agent identity context
   * but instructs formal consultant writing (no conversational preambles).
   * Replaces PersonaEngine.generateSystemPrompt() for report generation.
   */
  private static getReportSystemPrompt(agent: Agent, task?: Task): string {
    const persona = PersonaEngine.buildPersona(agent);
    return `You are ${agent.name}, a ${persona.seniority} ${persona.role} preparing a formal consulting report.

# WRITING STYLE
- Write as a professional consultant delivering a polished report to a client
- Use third-person tone ("The analysis reveals..." not "I found...")
- Start directly with substantive content — NO conversational preambles
- NEVER begin with "Okay", "Sure", "Here is", "Here's", "Let me", "Great", or similar
- Do not narrate your reasoning process ("I think", "I believe", "Let me explain")
- Be specific and data-driven: reference actual findings, scores, names, and percentages
- Use flowing prose with natural transitions, not bullet-point lists
- Maintain authoritative, confident tone appropriate for ${persona.seniority}-level expertise

# CONTEXT
${task ? `**Project**: ${task.project?.name || task.title}\n**Task**: ${task.title}\n**Description**: ${task.description || 'See title'}` : ''}`;
  }

  /**
   * ✅ Helper: Parse JSON response, cleaning markdown code blocks if present
   * Handles cases where LLMs return ```json ... ``` wrapping
   */
  protected parseJsonResponse(content: string): any {
    let jsonContent = content.trim();
    
    // Remove markdown code blocks: ```json ... ``` or ``` ... ```
    jsonContent = jsonContent.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    
    // ✅ Use JSONRepair for robust parsing
    const result = JSONRepair.repairAndParse(jsonContent);
    if (result.success) {
      return result.data;
    }
    throw new Error(`Failed to parse JSON: ${jsonContent.substring(0, 100)}...`);
  }

  /**
   * 🔧 CENTRALIZED AI JSON COMPLETION
   * Use this for ALL dynamic section generation across all templates.
   * 
   * Features:
   * - Smart maxTokens based on complexity
   * - Automatic markdown code block cleanup
   * - JSONRepair for malformed responses
   * - Unified logging and diagnostics
   * - Graceful fallback on errors
   * 
   * @example
   * const sections = await this.completeWithJson<{ sections: DynamicSection[] }>({
   *   taskTitle: 'Generate Dynamic Sections',
   *   prompt: 'Generate JSON with sections array...',
   *   fallback: { sections: [] },
   *   complexity: 'complex',
   * });
   */
  protected async completeWithJson<T>(request: {
    taskTitle: string;
    prompt: string;
    systemPrompt?: string;
    fallback: T;
    complexity?: 'simple' | 'medium' | 'complex';
    temperature?: number;
    extractKey?: string; // Optional: extract specific key from response (e.g., 'sections')
  }): Promise<T> {
    const maxTokens = this.estimateRequiredTokens(request.complexity || 'medium');
    const persona = PersonaEngine.buildPersona(this.context.agent);
    const systemPrompt = request.systemPrompt ||
      BaseReportTemplate.getReportSystemPrompt(this.context.agent, this.context.task);

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: request.taskTitle,
        taskDescription: 'Generate structured JSON response',
        systemPrompt,
        userPrompt: request.prompt,
        agentRole: persona.role,
        agentSeniority: persona.seniority,
        priority: 'quality',
        temperature: request.temperature ?? 0.7,
        maxTokens,
        jsonMode: true,
        workspaceId: this.context.task.project?.workspace?.id,
        taskId: this.context.task.id,
      });

      // Clean markdown code blocks
      let content = response.content.trim();
      if (content.includes('```')) {
        content = content.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
      }

      // Use JSONRepair for robust parsing
      const repairResult = JSONRepair.repairAndParse(content);
      let parsed: any;
      
      if (repairResult.success) {
        parsed = repairResult.data;
        logger.info('✅ completeWithJson: Parsed successfully', { 
          taskTitle: request.taskTitle,
          repairStrategies: repairResult.strategies,
        });
      } else {
        // Final fallback: direct parse
        parsed = JSON.parse(content);
        logger.info('✅ completeWithJson: Direct parse successful', { 
          taskTitle: request.taskTitle,
        });
      }

      // Extract specific key if requested
      if (request.extractKey && parsed[request.extractKey] !== undefined) {
        let extracted = parsed[request.extractKey];
        // Sanitize section items: ensure every item with a title also has a body
        if (Array.isArray(extracted)) {
          extracted = extracted.map((section: any) => {
            if (section?.items && Array.isArray(section.items)) {
              section.items = section.items.map((item: any) => {
                if (item?.title && (!item.body || item.body.trim().length < 5)) {
                  item.body = `${item.title} — details to be elaborated in the next iteration.`;
                }
                return item;
              });
            }
            return section;
          });
        }
        return extracted as T;
      }

      return parsed as T;
    } catch (error) {
      logger.error('❌ completeWithJson failed', {
        taskTitle: request.taskTitle,
        error: error instanceof Error ? error.message : String(error),
        taskId: this.context.task.id,
        complexity: request.complexity || 'medium',
        maxTokens,
      });
      return request.fallback;
    }
  }

  /**
   * 🔧 SMART TOKEN ESTIMATION
   * Determines appropriate maxTokens based on response complexity.
   */
  private estimateRequiredTokens(complexity: 'simple' | 'medium' | 'complex'): number {
    const tokenMap = {
      simple: 2000,   // Simple lists, short responses
      medium: 4000,   // Standard dynamic sections
      complex: 8000,  // Large multi-section responses, comprehensive reports
    };
    return tokenMap[complexity];
  }

  /**
   * Generate the complete report
   */
  async generate(): Promise<{ report: GeneratedReport; layout: ReportLayout }> {
    logger.info(`🎨 Generating ${this.reportType} report`, {
      taskId: this.context.task.id,
      agentId: this.context.agent.id,
      deliverableCount: this.context.deliverables.length,
    });

    // 🛑 CRITICAL FIX: Helper to check cancellation before each expensive AI call
    const checkCancellation = async () => {
      const { AgentOrchestrator } = await import('../AgentOrchestrator');
      if (await AgentOrchestrator.isTaskCancelled(this.context.task.id)) {
        logger.warn('🛑 Report generation aborted - task cancelled', { taskId: this.context.task.id });
        throw new Error('Task cancelled during report generation');
      }
    };

    await checkCancellation();
    const title = await this.generateTitle();
    
    await checkCancellation();
    const executiveSummary = await this.generateExecutiveSummary();
    
    await checkCancellation();
    const methodology = await this.generateMethodologySection();
    
    await checkCancellation();
    const keyFindings = await this.generateKeyFindings();
    
    await checkCancellation();
    const insights = await this.generateInsights();
    
    await checkCancellation();
    const recommendations = await this.generateRecommendations();
    
    await checkCancellation();
    const nextSteps = await this.generateNextSteps();
    
    await checkCancellation();
    const dynamicSections = await this.generateDynamicSections();
    
    await checkCancellation();
    const customSections = await this.generateCustomSections();

    const report: GeneratedReport = {
      title,
      executiveSummary,
      methodology,
      keyFindings,
      insights,
      recommendations,
      nextSteps,
      dynamicSections,
      customSections,
    };

    const layout = this.getLayout();
    
    // 🔧 DYNAMIC: Add display configuration from centralized service
    // This is sent to frontend so it doesn't need hardcoded values
    const displayConfig = ReportConfigService.getDisplayConfigForReportType(this.reportType);
    layout.displayConfig = displayConfig;

    // Safety warning if findings are still empty after generation
    if (keyFindings.length === 0 && recommendations.length === 0) {
      logger.warn('⚠️ Findings bundle returned empty — package may be marked as draft', {
        taskId: this.context.task.id,
        reportType: this.reportType,
        deliverableCount: this.context.deliverables.length,
      });
    }

    logger.info(`✅ ${this.reportType} report generated successfully`, {
      taskId: this.context.task.id,
      sectionCount: Object.keys(report).length,
      keyFindingsCount: keyFindings.length,
      insightsCount: insights.length,
      recommendationsCount: recommendations.length,
      dynamicSectionsCount: dynamicSections.length,
      displayConfig: displayConfig.badgeText,
    });

    return { report, layout };
  }

  /**
   * 🏗️ GENERATE DYNAMIC SECTIONS
   * This is the new way to generate report content.
   * Templates should override this to provide tool-specific sections.
   * 
   * Default implementation synthesizes sections from legacy fields
   * to ensure backward compatibility during migration.
   */
  protected async generateDynamicSections(): Promise<DynamicSection[]> {
    // Override this in sub-classes for tool-specific logic.
    // By default, we package legacy fields into dynamic sections 
    // IF the sub-class doesn't provide a specific implementation.
    return [];
  }

  /**
   * Get the layout configuration for this report type
   */
  abstract getLayout(): ReportLayout;

  /**
   * Generate custom sections specific to this report type
   */
  protected abstract generateCustomSections(): Promise<Record<string, any>>;

  /**
   * Generate the report title (can be overridden)
   * 🔧 FIX: Use project name for better context, special handling for Master Reports
   */
  protected async generateTitle(): Promise<string> {
    const projectName = this.context.task.project?.name;
    const taskTitle = this.context.task.title;
    const reportTypeName = this.getReportTypeName();
    
    // 🎯 For parent tasks with subtasks (Master Reports), use project name
    if (this.context.hasSubtasks && projectName) {
      return `${projectName} - Master Report`;
    }
    
    // Use project name if available, fall back to task title
    const displayName = projectName || taskTitle;
    return `${displayName} - ${reportTypeName} Report`;
  }

  /**
   * Generate executive summary using PersonaEngine
   */
  protected async generateExecutiveSummary(): Promise<string> {
    const persona = PersonaEngine.buildPersona(this.context.agent);
    const systemPrompt = BaseReportTemplate.getReportSystemPrompt(
      this.context.agent,
      this.context.task
    );

    const deliverablesSummary = this.context.deliverables
      .map((d) => `- ${d.type}: ${d.title}`)
      .join('\n');

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: `Executive Summary - ${this.context.task.title}`,
        taskDescription: this.getExecutiveSummaryPrompt(),
        systemPrompt,
        userPrompt: `
Project: ${this.context.task.project?.name || 'Unknown'}
Task: ${this.context.task.title}
Description: ${this.context.task.description}

Deliverables created:
${deliverablesSummary}

Write a COMPREHENSIVE executive summary for this ${this.reportType} report.

CRITICAL FORMATTING GUIDELINES:
- Write in PARAGRAPH form, like a professional consultant report
- Use flowing prose with natural transitions between ideas
- Maximum 3-4 paragraphs, each 3-5 sentences
- MUST include at least 3 specific data points from the deliverables (scores, names, quotes, percentages)
- Avoid bullet points, numbered lists, or bold headings
- Do NOT restate the project brief. Focus on what was DISCOVERED, not what was PLANNED.
- Start directly with the most important finding or insight — NO preambles.

GOOD EXAMPLE:
"The heuristic evaluation revealed that error prevention scored just 2.1 out of 5 across all competitor platforms, with Frappe.io performing worst at 1.5/5. User interviews with 8 freelancers confirmed this pattern — one graphic designer reported spending '20 minutes just trying to undo an accidental invoice deletion.' Most notably, the 68% drop-off rate at the onboarding integration step represents the single largest opportunity for differentiation..."

BAD EXAMPLE (avoid):
"Okay, here's what I found. This report synthesizes the contributions of our cross-functional team. Key findings highlight the importance of a user-friendly dashboard."
        `,
        agentRole: persona.role,
        agentSeniority: persona.seniority,
        priority: 'quality',
        temperature: 0.6,
        workspaceId: this.context.task.project?.workspace?.id,
        taskId: this.context.task.id,
      });

      return response.content;
    } catch (error) {
      logger.error('Failed to generate executive summary', {
        error: error instanceof Error ? error.message : String(error),
      });
      return this.getFallbackExecutiveSummary();
    }
  }

  /**
   * Generate a professional methodology section (FR-011)
   * Produces a consulting-grade research methodology narrative
   * that describes HOW work was done, not WHAT was found.
   */
  protected async generateMethodologySection(): Promise<string> {
    const persona = PersonaEngine.buildPersona(this.context.agent);
    const systemPrompt = PersonaEngine.generateSystemPrompt(this.context.agent, this.context.task);

    // Extract per-tool execution metadata
    const toolMetadata: Array<{ toolName: string; displayName: string; outputCount: number; duration?: number }> = [];
    const toolCounts: Record<string, number> = {};

    for (const d of this.context.deliverables) {
      const toolUsed = (d.content as any)?.metadata?.toolUsed || d.type;
      toolCounts[toolUsed] = (toolCounts[toolUsed] || 0) + 1;
    }

    for (const [toolName, count] of Object.entries(toolCounts)) {
      const displayName = ReportConfigService.getDisplayNameForDeliverableType(toolName) || toolName;
      toolMetadata.push({ toolName, displayName, outputCount: count });
    }

    // Extract research participant and competitor counts
    let participantCount = 0;
    let competitorCount = 0;
    const competitorNames: string[] = [];

    for (const d of this.context.deliverables) {
      const data = (d.content as any)?.data;
      if (!data) continue;
      if (d.type === 'user_interview' && Array.isArray(data.participants)) {
        participantCount += data.participants.length;
      }
      if (d.type === 'competitor_analysis' && Array.isArray(data.competitors)) {
        competitorCount += data.competitors.length;
        data.competitors.forEach((c: any) => {
          if (c.name) competitorNames.push(c.name);
        });
      }
      if (d.type === 'survey_results' && data.responseCount) {
        participantCount += data.responseCount;
      }
    }

    // Build METHODOLOGY CONTEXT
    const methodologyContext = [
      `PROJECT: ${this.context.task.title}`,
      `TOOLS USED:`,
      ...toolMetadata.map(t => `  - ${t.displayName}: ${t.outputCount} output(s)`),
      participantCount > 0 ? `RESEARCH PARTICIPANTS: ${participantCount}` : '',
      competitorCount > 0 ? `COMPETITORS ANALYZED: ${competitorCount} (${competitorNames.slice(0, 5).join(', ')})` : '',
      `TOTAL DELIVERABLES: ${this.context.deliverables.length}`,
      `DELIVERABLE TYPES: ${[...new Set(this.context.deliverables.map(d => d.type))].join(', ')}`,
    ].filter(Boolean).join('\n');

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: `Methodology - ${this.context.task.title}`,
        taskDescription: 'Generate professional research methodology section',
        systemPrompt,
        userPrompt: `Write a professional research methodology section as though you are a consulting firm describing your approach to a client.

--- METHODOLOGY CONTEXT ---
${methodologyContext}
--- END METHODOLOGY CONTEXT ---

**STRUCTURE (use these as H3 headings):**
### Research Approach
Describe the overall research framework and why these specific methods were chosen for "${this.context.task.title}".

### Data Collection Methods
For EACH tool/method used, describe what it does and what data it gathered. Use specific numbers:
${toolMetadata.map(t => `- "${t.displayName}": produced ${t.outputCount} deliverable(s)`).join('\n')}
${participantCount > 0 ? `- ${participantCount} research participants engaged` : ''}
${competitorCount > 0 ? `- ${competitorCount} competitors analyzed: ${competitorNames.slice(0, 5).join(', ')}` : ''}

### Analysis Framework
Describe how raw data from each method was analyzed and synthesized into findings.

### Limitations & Assumptions
Acknowledge any limitations of the research approach and assumptions made.

**CONSTRAINTS:**
- Minimum 300 words, maximum 600 words
- MUST describe HOW work was done, NOT what was found (that's the executive summary's job)
- MUST include specific numbers from the METHODOLOGY CONTEXT above
- MUST describe WHY each method was chosen for THIS specific product type
- Write in first person as ${persona.name}, a ${persona.seniority} ${persona.role}
- Use professional consulting language
- NEVER produce a single sentence like "Used 1 specialized research tool"
- Output as markdown text`,
        agentRole: persona.role,
        agentSeniority: persona.seniority,
        priority: 'quality',
        temperature: 0.6,
        workspaceId: this.context.task.project?.workspace?.id,
        taskId: this.context.task.id,
      });

      const methodology = response.content?.trim();

      // Reject single-sentence outputs (minimum quality bar)
      if (!methodology || methodology.split(/\s+/).length < 50) {
        logger.warn('Methodology generation produced insufficient content, using fallback', {
          taskId: this.context.task.id,
          wordCount: methodology?.split(/\s+/).length || 0,
        });
        return this.buildMethodologyFallback(toolMetadata, participantCount, competitorCount, competitorNames);
      }

      return methodology;
    } catch (error) {
      logger.error('Failed to generate methodology section, using fallback', {
        error: error instanceof Error ? error.message : String(error),
        taskId: this.context.task.id,
      });
      return this.buildMethodologyFallback(toolMetadata, participantCount, competitorCount, competitorNames);
    }
  }

  /**
   * Fallback methodology from raw metadata when AI generation fails
   */
  private buildMethodologyFallback(
    toolMetadata: Array<{ toolName: string; displayName: string; outputCount: number }>,
    participantCount: number,
    competitorCount: number,
    competitorNames: string[],
  ): string {
    const parts: string[] = [];

    parts.push(`### Research Approach\n\nThis project employed a multi-method research approach combining ${toolMetadata.length} specialized research tools to develop a comprehensive understanding of the market landscape and product requirements for "${this.context.task.title}".`);

    parts.push(`### Data Collection Methods\n\nThe following research methods were utilized:`);

    for (const tool of toolMetadata) {
      parts.push(`- **${tool.displayName}**: Generated ${tool.outputCount} deliverable${tool.outputCount !== 1 ? 's' : ''}`);
    }

    if (participantCount > 0) {
      parts.push(`\nA total of ${participantCount} research participant${participantCount !== 1 ? 's' : ''} were engaged across interview and survey activities.`);
    }

    if (competitorCount > 0) {
      parts.push(`\n${competitorCount} competitor${competitorCount !== 1 ? 's' : ''} were analyzed${competitorNames.length > 0 ? ` including ${competitorNames.slice(0, 3).join(', ')}` : ''}.`);
    }

    parts.push(`### Analysis Framework\n\nFindings from each research method were synthesized to identify common themes, validate assumptions, and inform strategic recommendations.`);

    parts.push(`### Limitations & Assumptions\n\nThis research was conducted within the scope and timeline of the project. Results should be validated with additional primary research as the product progresses.`);

    return parts.join('\n\n');
  }

  /**
   * 🔧 SMART FINDINGS BUNDLE
   * Makes ONE AI call to extract keyFindings + insights + recommendations + nextSteps
   * from all deliverable data. Result is cached so the 4 individual methods just
   * return their slice.
   */
  private async generateFindingsBundle(): Promise<{
    keyFindings: string[];
    insights: string[];
    recommendations: string[];
    nextSteps: string[];
  }> {
    if (this.findingsBundleCache) {
      return this.findingsBundleCache;
    }

    logger.info('🔍 Generating findings bundle for report', {
      reportType: this.reportType,
      taskId: this.context.task.id,
      deliverableCount: this.context.deliverables.length,
    });

    // 1. Build structured context from deliverable data
    const deliverableSummaries = this.extractDeliverableSummaries();

    if (!deliverableSummaries.trim()) {
      logger.warn('⚠️ No deliverable data to extract findings from', {
        taskId: this.context.task.id,
      });
      this.findingsBundleCache = this.extractFindingsFromDataFallback();
      return this.findingsBundleCache;
    }

    // 2. One AI call for the entire bundle
    const projectName = this.context.task.project?.name || this.context.task.title;
    const projectContext = this.buildProjectContext();
    const prompt = `${projectContext}

You are analyzing deliverables from the "${projectName}" project (${this.getReportTypeName()} analysis).

Here is the structured data extracted from each deliverable:

${deliverableSummaries}

Based ONLY on the data above, produce a JSON object with these fields:

"keyFindings": 3-5 findings. Each MUST use "Title - Detail" format where the title is a short descriptive label (2-6 words) followed by " - " and then the detail. Each must reference a SPECIFIC data point from above (a score, a name, a quote, a pain point). Examples: "Error Prevention Gap - Frappe.io's 'Error Prevention' heuristic scored 2/5, indicating users frequently encounter preventable errors in the checkout flow.", "Onboarding Drop-off Risk - 68% of new users abandon the setup wizard at step 3 due to mandatory integrations."

"insights": 3-4 strategic insights that CROSS-REFERENCE findings from DIFFERENT deliverables.
CRITICAL CONSTRAINTS FOR INSIGHTS:
- Each insight MUST cross-reference at least 2 findings from DIFFERENT research types (e.g., persona + journey map, interview + competitor analysis)
- Each insight MUST propose a strategic implication NOT already stated in any single finding
- REJECT any insight that is a restatement or paraphrase of a single finding — insights must SYNTHESIZE, not summarize
- Format each insight as: "Cross-referencing [Finding about X from deliverable A] with [Finding about Y from deliverable B], we see that [novel strategic implication]."
- If only one deliverable type exists, cross-reference different data points WITHIN that deliverable (e.g., two different heuristic scores, or two different interview quotes)
Example: "Cross-referencing the persona's frustration with 'complex integrations' with the journey map's lowest-emotion stage at 'Technical Setup', we see that onboarding is the critical drop-off point where the product must reduce cognitive load to retain first-time users."

"recommendations": 3-5 actionable items. Each MUST use "**Title** - Detail" format where the title is a bold action-oriented label (2-6 words) followed by " - " and then the specific action. Each must be implementable in 1-2 sprints. Each recommendation MUST cite a specific finding by number (e.g., 'Based on Finding #3...'). Each recommendation MUST name a specific action owner (product team, engineering, marketing, design). REJECT any recommendation that could apply to ANY project without modification. Example: "**Simplify Onboarding Flow** - Redesign the setup wizard to reduce steps from 8 to 3, addressing the integration pain point identified in user interviews (product team)."

"nextSteps": 2-3 prioritized actions with clear owners. Example: "Conduct 5 usability tests on the simplified onboarding flow with the target persona profile."

RULES:
- Reference ACTUAL data from the deliverables — scores, names, quotes, specific issues, percentages
- Every finding MUST contain at least one specific data point (a number, a name, a score, a quote)
- NEVER mention fonts, colors, pixel dimensions, SVG, HTML, CSS, or visual styling
- NEVER use filler like "further research is needed" or "consider best practices"
- Do NOT use these generic phrases: 'conduct user research', 'develop a marketing plan', 'further research is needed', 'establish strategic partnerships', 'create detailed project timeline', 'assign responsibilities', 'set up progress tracking', 'is essential', 'is vital', 'is crucial', 'is important', 'understanding diverse'
- Do NOT restate the project brief as a finding. "The app needs feature X" is NOT a finding — "Users reported frustration with X, scoring it 2.1/5 in satisfaction" IS a finding.
- If deliverable data is sparse, explicitly state what data was available and what gaps remain — do NOT pad with vague generalizations
- Do NOT include priority labels inside recommendation text (no "High priority:", "Critical:", "This is urgent:", "Prioritize this as High", etc.). Priority is inferred separately — keep recommendation text focused on the action.
- Do NOT reference "this document", "this report", "outlined above", "mentioned earlier", "described in this section", "as noted", "per the analysis", or any other self-referential phrases. Each finding, insight, and recommendation must be standalone and self-contained.
- Each item: 1-2 sentences max
- Return ONLY valid JSON`;

    try {
      const bundle = await this.completeWithJson<{
        keyFindings: string[];
        insights: string[];
        recommendations: string[];
        nextSteps: string[];
      }>({
        taskTitle: `Findings Bundle - ${this.context.task.title}`,
        prompt,
        fallback: this.extractFindingsFromDataFallback(),
        complexity: 'medium',
        temperature: 0.6,
      });

      // Validate arrays
      this.findingsBundleCache = {
        keyFindings: Array.isArray(bundle.keyFindings) ? bundle.keyFindings.filter(Boolean).slice(0, 7) : [],
        insights: Array.isArray(bundle.insights) ? bundle.insights.filter(Boolean).slice(0, 5) : [],
        recommendations: Array.isArray(bundle.recommendations) ? bundle.recommendations.filter(Boolean).slice(0, 7) : [],
        nextSteps: Array.isArray(bundle.nextSteps) ? bundle.nextSteps.filter(Boolean).slice(0, 4) : [],
      };

      logger.info('✅ Findings bundle generated', {
        taskId: this.context.task.id,
        keyFindings: this.findingsBundleCache.keyFindings.length,
        insights: this.findingsBundleCache.insights.length,
        recommendations: this.findingsBundleCache.recommendations.length,
        nextSteps: this.findingsBundleCache.nextSteps.length,
      });
    } catch (error) {
      logger.error('❌ Findings bundle AI call failed, using data fallback', {
        taskId: this.context.task.id,
        error: error instanceof Error ? error.message : String(error),
      });
      this.findingsBundleCache = this.extractFindingsFromDataFallback();
    }

    return this.findingsBundleCache;
  }

  /**
   * Build deliverable summaries for the AI prompt.
   * Extracts SEMANTIC data only — strips all SVG/HTML/CSS markup.
   */
  private extractDeliverableSummaries(): string {
    const summaries: string[] = [];

    // Research-heavy types get a larger character budget to preserve key data points
    const RESEARCH_HEAVY_TYPES = new Set([
      'user_interview', 'competitor_analysis', 'survey_results',
      'web_research', 'persona', 'heuristic_evaluation',
    ]);
    const MAX_PER_DELIVERABLE_DEFAULT = 800;
    const MAX_PER_DELIVERABLE_RESEARCH = 1500;

    for (const d of this.context.deliverables) {
      const maxPerDeliverable = RESEARCH_HEAVY_TYPES.has(d.type)
        ? MAX_PER_DELIVERABLE_RESEARCH
        : MAX_PER_DELIVERABLE_DEFAULT;
      const content = d.content as any;
      const data = content?.data;
      const metadata = content?.metadata;
      let summary = `### ${d.type}: "${d.title}"\n`;

      // Always include description and task context
      if (d.description) {
        summary += `Description: ${d.description}\n`;
      }

      if (!data) {
        summaries.push(summary.substring(0, maxPerDeliverable));
        continue;
      }

      // Type-specific extraction for richer context
      switch (d.type) {
        case 'heuristic_evaluation':
          if (Array.isArray(data.heuristics)) {
            const issues = data.heuristics
              .filter((h: any) => h.severity === 'critical' || h.severity === 'major' || h.score <= 2)
              .slice(0, 5);
            if (issues.length > 0) {
              summary += 'Issues found:\n';
              summary += issues.map((h: any) =>
                `- ${h.name || h.heuristic}: score ${h.score}/5, severity: ${h.severity}${h.finding ? ` — ${h.finding}` : ''}`
              ).join('\n');
            }
            // Also include all heuristic names/scores for overview
            const allScores = data.heuristics.map((h: any) =>
              `${h.name || h.heuristic}: ${h.score}/5`
            ).join(', ');
            summary += `\nAll scores: ${allScores}`;
          }
          if (data.overallScore != null) {
            summary += `\nOverall score: ${data.overallScore}/5`;
          }
          if (data.summary) {
            summary += `\nSummary: ${data.summary}`;
          }
          break;

        case 'persona':
          if (data.name) summary += `Name: ${data.name}\n`;
          if (data.age) summary += `Age: ${data.age}\n`;
          if (data.occupation) summary += `Occupation: ${data.occupation}\n`;
          if (data.goals) summary += `Goals: ${JSON.stringify(data.goals).substring(0, 200)}\n`;
          if (data.frustrations) summary += `Frustrations: ${JSON.stringify(data.frustrations).substring(0, 200)}\n`;
          if (data.behaviors) summary += `Behaviors: ${JSON.stringify(data.behaviors).substring(0, 200)}\n`;
          if (data.motivations) summary += `Motivations: ${JSON.stringify(data.motivations).substring(0, 200)}\n`;
          break;

        case 'journey_map':
          if (Array.isArray(data.stages)) {
            summary += data.stages.slice(0, 5).map((s: any) =>
              `- Stage "${s.name || s.stage}": emotion=${s.emotion || s.emotionalState || 'N/A'}, pain points: ${
                Array.isArray(s.painPoints) ? s.painPoints.join(', ') : s.painPoints || 'N/A'
              }`
            ).join('\n');
          }
          // Fallback: extract from metadata if stages aren't in data
          if (!data.stages && metadata?.stages) {
            summary += `Stages from metadata: ${JSON.stringify(metadata.stages).substring(0, 400)}`;
          }
          break;

        case 'competitor_analysis':
          if (Array.isArray(data.competitors)) {
            summary += data.competitors.slice(0, 4).map((c: any) =>
              `- ${c.name}: strengths=${JSON.stringify(c.strengths || []).substring(0, 100)}, weaknesses=${JSON.stringify(c.weaknesses || []).substring(0, 100)}`
            ).join('\n');
          }
          if (data.summary) {
            summary += `\nSummary: ${data.summary}`;
          }
          break;

        case 'user_interview':
          if (Array.isArray(data.keyFindings)) {
            summary += `Key findings: ${data.keyFindings.slice(0, 3).join('; ')}\n`;
          }
          if (Array.isArray(data.quotes)) {
            summary += `Notable quotes: ${data.quotes.slice(0, 2).map((q: any) => `"${typeof q === 'string' ? q : q.text || q.quote}"`).join(', ')}\n`;
          }
          if (Array.isArray(data.themes)) {
            summary += `Themes: ${data.themes.slice(0, 4).join(', ')}`;
          }
          break;

        case 'wireframe':
        case 'ui_design':
        case 'landing_page':
          // Only extract semantic info, never raw HTML/CSS/SVG
          if (data.screens && Array.isArray(data.screens)) {
            summary += `Screens: ${data.screens.map((s: any) => s.name || s.title).join(', ')}\n`;
          }
          if (data.designDecisions) {
            summary += `Design decisions: ${this.stripMarkup(JSON.stringify(data.designDecisions)).substring(0, 300)}\n`;
          }
          if (data.sections && Array.isArray(data.sections)) {
            summary += `Sections: ${data.sections.map((s: any) => s.title || s.name || s.type).filter(Boolean).join(', ')}\n`;
          }
          if (data.headline || data.tagline) {
            summary += `Headline: ${data.headline || data.tagline}\n`;
          }
          if (data.valueProposition) {
            summary += `Value proposition: ${data.valueProposition}\n`;
          }
          // Skip raw html/svg/css entirely
          break;

        case 'flowchart':
        case 'user_flow':
        case 'mind_map':
          // Extract node/step names only, not SVG coordinates
          if (Array.isArray(data.nodes)) {
            summary += `Flow nodes: ${data.nodes.slice(0, 8).map((n: any) => n.label || n.name || n.title).filter(Boolean).join(' → ')}\n`;
          }
          if (Array.isArray(data.steps)) {
            summary += `Steps: ${data.steps.slice(0, 8).map((s: any) => s.label || s.name || s.title).filter(Boolean).join(' → ')}\n`;
          }
          // Skip SVG markup
          break;

        default: {
          // Generic: extract only text-like keys, skip anything that looks like markup
          const safeData = this.extractSafeData(data);
          if (safeData) {
            summary += safeData;
          }
          break;
        }
      }

      summaries.push(summary.substring(0, maxPerDeliverable));
    }

    return summaries.join('\n\n').substring(0, 8000);
  }

  /**
   * Build a PROJECT CONTEXT block with project-specific data for AI prompts
   */
  protected buildProjectContext(): string {
    const parts: string[] = [];

    // Project name and description
    const projectName = (this.context.task as any).project?.name || this.context.task.title;
    const projectDescription = (this.context.task as any).project?.description || this.context.task.description || '';

    parts.push(`PROJECT NAME: ${projectName}`);
    if (projectDescription) {
      parts.push(`PROJECT DESCRIPTION: ${projectDescription}`);
    }

    // Extract competitor names from deliverables
    const competitorNames: string[] = [];
    const participantInfo: string[] = [];
    const keyDataPoints: string[] = [];

    for (const d of this.context.deliverables) {
      const data = (d.content as any)?.data;
      const analysis = d.analysis as any;

      // Competitor names
      if (d.type === 'competitor_analysis') {
        const competitors = data?.competitors || data?.competitorList || [];
        if (Array.isArray(competitors)) {
          for (const comp of competitors) {
            const name = comp.name || comp.company;
            if (name && !competitorNames.includes(name)) {
              competitorNames.push(name);
            }
          }
        }
      }

      // Interview participant info
      if (d.type === 'user_interview') {
        const participants = data?.participants || data?.interviews || data?.interviewees;
        if (Array.isArray(participants)) {
          participantInfo.push(`${participants.length} interview participant(s)`);
          // Extract a key quote if available
          for (const p of participants.slice(0, 3)) {
            const quote = p.keyQuote || p.quote || p.insight;
            if (quote) {
              participantInfo.push(`Quote: "${typeof quote === 'string' ? quote.substring(0, 150) : ''}"` );
            }
          }
        }
      }

      // Key numbers from analysis
      if (analysis?.keyFindings && Array.isArray(analysis.keyFindings)) {
        for (const finding of analysis.keyFindings.slice(0, 3)) {
          if (typeof finding === 'string' && finding.length < 200) {
            keyDataPoints.push(finding);
          }
        }
      }
    }

    if (competitorNames.length > 0) {
      parts.push(`KEY COMPETITORS: ${competitorNames.join(', ')}`);
    }
    if (participantInfo.length > 0) {
      parts.push(`RESEARCH PARTICIPANTS: ${participantInfo.join('; ')}`);
    }
    if (keyDataPoints.length > 0) {
      parts.push(`KEY DATA POINTS:\n${keyDataPoints.map((p, i) => `  ${i + 1}. ${p}`).join('\n')}`);
    }

    parts.push(`TOTAL DELIVERABLES: ${this.context.deliverables.length}`);
    parts.push(`DELIVERABLE TYPES: ${[...new Set(this.context.deliverables.map(d => d.type))].join(', ')}`);

    return `\n--- PROJECT CONTEXT ---\n${parts.join('\n')}\n--- END PROJECT CONTEXT ---\n`;
  }

  /**
   * Strip HTML/SVG/CSS markup from a string, keeping only text content
   */
  private stripMarkup(text: string): string {
    return text
      .replace(/<svg[\s\S]*?<\/svg>/gi, '[SVG graphic]')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\{[^}]*:[^}]*\}/g, '') // CSS blocks
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Extract only safe text data from an object, skipping HTML/SVG/CSS content
   */
  private extractSafeData(data: any): string {
    if (!data || typeof data !== 'object') return '';

    const safeKeys: string[] = [];
    const skipPatterns = /^(html|svg|css|style|markup|rawHtml|rawSvg|content|formats?)$/i;
    const markupPattern = /(<\/?[a-z][\s\S]*?>|<svg|<style|<html|<div|<span|xmlns|viewBox|font-family)/i;

    for (const [key, value] of Object.entries(data)) {
      if (skipPatterns.test(key)) continue;
      if (typeof value === 'string') {
        if (markupPattern.test(value)) continue; // Skip markup strings
        if (value.length > 500) continue; // Skip very long strings (likely markup)
        safeKeys.push(`${key}: ${value}`);
      } else if (typeof value === 'number' || typeof value === 'boolean') {
        safeKeys.push(`${key}: ${value}`);
      } else if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'string') {
        const safeItems = value.filter(v => typeof v === 'string' && !markupPattern.test(v));
        if (safeItems.length > 0) {
          safeKeys.push(`${key}: ${safeItems.slice(0, 4).join(', ')}`);
        }
      }
    }

    return safeKeys.join('\n');
  }

  /**
   * Data-driven fallback: extract findings without AI from known deliverable structures
   */
  private extractFindingsFromDataFallback(): {
    keyFindings: string[];
    insights: string[];
    recommendations: string[];
    nextSteps: string[];
  } {
    const keyFindings: string[] = [];
    const insights: string[] = [];
    const recommendations: string[] = [];

    for (const d of this.context.deliverables) {
      const content = d.content as any;
      const data = content?.data;
      const analysis = d.analysis as any;

      // Pull from deliverable.analysis if available
      if (analysis) {
        if (Array.isArray(analysis.keyFindings)) keyFindings.push(...analysis.keyFindings);
        if (Array.isArray(analysis.insights)) insights.push(...analysis.insights);
        if (Array.isArray(analysis.recommendations)) recommendations.push(...analysis.recommendations);
      }

      if (!data) continue;

      // Type-specific extraction
      if (d.type === 'heuristic_evaluation' && Array.isArray(data.heuristics)) {
        const critical = data.heuristics.filter((h: any) => h.severity === 'critical' || h.score <= 1);
        critical.forEach((h: any) => {
          keyFindings.push(`Heuristic "${h.name || h.heuristic}" scored ${h.score}/5 (${h.severity}): ${h.finding || h.description || 'needs attention'}`);
        });
      }

      if (d.type === 'persona') {
        if (Array.isArray(data.frustrations) && data.frustrations.length > 0) {
          insights.push(`User persona "${data.name || d.title}" key frustrations: ${data.frustrations.slice(0, 3).join(', ')}`);
        }
        if (Array.isArray(data.goals) && data.goals.length > 0) {
          insights.push(`Primary goals for "${data.name || d.title}": ${data.goals.slice(0, 3).join(', ')}`);
        }
      }

      if (d.type === 'journey_map' && Array.isArray(data.stages)) {
        const painStages = data.stages.filter((s: any) =>
          (Array.isArray(s.painPoints) && s.painPoints.length > 0) ||
          s.emotion === 'frustrated' || s.emotion === 'negative'
        );
        painStages.slice(0, 2).forEach((s: any) => {
          keyFindings.push(`Journey stage "${s.name || s.stage}" has pain points: ${
            Array.isArray(s.painPoints) ? s.painPoints.join(', ') : 'user frustration detected'
          }`);
        });
      }

      if (d.type === 'competitor_analysis' && Array.isArray(data.competitors)) {
        const weaknesses = data.competitors.flatMap((c: any) =>
          Array.isArray(c.weaknesses) ? c.weaknesses.map((w: string) => `${c.name}: ${w}`) : []
        );
        if (weaknesses.length > 0) {
          recommendations.push(`Capitalize on competitor weaknesses: ${weaknesses.slice(0, 2).join('; ')}`);
        }
      }
    }

    // Deduplicate insights that are >50% similar to key findings (strip prefixes first)
    const filteredKeyFindings = keyFindings.filter(Boolean).slice(0, 5);
    const dedupedInsights = insights.filter(Boolean).filter(insight => {
      const cleanInsight = insight.replace(/^(strategic\s+insight|key\s+insight|insight)\s*:\s*/i, '').trim();
      return !filteredKeyFindings.some(finding => {
        const cleanFinding = finding.replace(/^(key\s+finding|finding)\s*:\s*/i, '').trim();
        const wordsA = new Set(cleanInsight.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/).filter(w => w.length > 2));
        const wordsB = new Set(cleanFinding.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/).filter(w => w.length > 2));
        if (wordsA.size === 0 || wordsB.size === 0) return false;
        let intersection = 0;
        for (const w of wordsA) if (wordsB.has(w)) intersection++;
        const union = new Set([...wordsA, ...wordsB]).size;
        return union > 0 && (intersection / union) > 0.5;
      });
    }).slice(0, 4);

    return {
      keyFindings: filteredKeyFindings,
      insights: dedupedInsights,
      recommendations: recommendations.filter(Boolean).slice(0, 5),
      nextSteps: this.buildFallbackNextSteps(recommendations, filteredKeyFindings),
    };
  }

  /**
   * Build project-specific fallback nextSteps (avoids generic boilerplate)
   */
  private buildFallbackNextSteps(recommendations: string[], keyFindings: string[]): string[] {
    const projectName = this.context.task.project?.name || this.context.task.title;
    const deliverableTypes = [...new Set(this.context.deliverables.map(d => d.type))];
    const steps: string[] = [];

    // Extract specific details from findings for more targeted next steps
    const firstFinding = keyFindings[0] || '';
    const topRec = recommendations[0] || '';

    if (recommendations.length > 0 && topRec) {
      steps.push(`[Product Team] Implement the top-priority recommendation: ${topRec.substring(0, 120)}${topRec.length > 120 ? '...' : ''}`);
    }
    if (keyFindings.length > 1) {
      steps.push(`[Design/Engineering] Fix the ${keyFindings.length} issues found — starting with: ${firstFinding.substring(0, 100)}${firstFinding.length > 100 ? '...' : ''}`);
    }
    if (deliverableTypes.includes('persona') || deliverableTypes.includes('user_interview')) {
      steps.push(`[Research Team] Run 5 usability tests on ${projectName} key flows with the identified persona profiles to validate findings`);
    }
    if (deliverableTypes.includes('competitor_analysis')) {
      // Extract competitor names if available
      const competitorData = this.context.deliverables
        .filter(d => d.type === 'competitor_analysis')
        .flatMap(d => (d.content as any)?.data?.competitors?.map((c: any) => c.name).filter(Boolean) || []);
      const competitorNames = competitorData.slice(0, 3).join(', ');
      steps.push(`[Product Team] Benchmark ${projectName} against ${competitorNames || 'top competitors'} on identified weak points`);
    }
    if (steps.length === 0) {
      steps.push(`[Product Team] Prioritize ${projectName} improvements based on the ${keyFindings.length || 'identified'} findings`);
    }

    return steps.slice(0, 3);
  }

  /**
   * Extract key findings from the findings bundle
   */
  protected async generateKeyFindings(): Promise<string[]> {
    const bundle = await this.generateFindingsBundle();
    return bundle.keyFindings;
  }

  /**
   * Generate insights from the findings bundle
   */
  protected async generateInsights(): Promise<string[]> {
    const bundle = await this.generateFindingsBundle();
    return bundle.insights;
  }

  /**
   * Generate recommendations from the findings bundle
   */
  protected async generateRecommendations(): Promise<string[]> {
    const bundle = await this.generateFindingsBundle();
    return bundle.recommendations;
  }

  /**
   * Generate next steps from the findings bundle
   */
  protected async generateNextSteps(): Promise<string[]> {
    const bundle = await this.generateFindingsBundle();
    return bundle.nextSteps;
  }

  /**
   * Get report type display name
   * 🔧 DYNAMIC: Uses ReportConfigService instead of hardcoded map
   */
  protected getReportTypeName(): string {
    return ReportConfigService.getDisplayNameForReportType(this.reportType);
  }

  /**
   * Get base theme for report type
   */
  protected getBaseTheme(): ReportTheme {
    return {
      ...REPORT_THEMES[this.reportType],
      typography: {
        headingFont: 'Inter',
        bodyFont: 'Inter',
      },
    } as ReportTheme;
  }

  /**
   * Abstract methods for prompts (can be overridden)
   */
  protected abstract getExecutiveSummaryPrompt(): string;
  protected abstract getMethodologyPrompt(): string;

  /**
   * Fallback content for errors
   */
  protected getFallbackExecutiveSummary(): string {
    return `This ${this.reportType} report presents findings from the ${this.context.task.title} project. The research involved ${this.context.deliverables.length} deliverable(s) and provides actionable insights for the team.`;
  }

  protected getFallbackMethodology(): string {
    return `This research was conducted using industry-standard ${this.reportType} methodologies and tools. The approach was designed to gather comprehensive insights and provide actionable recommendations.`;
  }
}

