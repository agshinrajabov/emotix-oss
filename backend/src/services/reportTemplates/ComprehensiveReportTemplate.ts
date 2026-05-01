/**
 * Comprehensive Report Template
 * 
 * Handles multi-tool tasks that produce multiple deliverable types.
 * This template aggregates all subtask deliverables into a unified,
 * comprehensive research report.
 * 
 * Features:
 * - Aggregates deliverables from multiple tools (interviews, mind maps, personas, etc.)
 * - Shows each deliverable type in its own section
 * - Provides a unified executive summary across all research
 * - Displays visual deliverables (charts, mind maps, etc.) inline
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { BaseReportTemplate, ReportContext } from './BaseReportTemplate';
import { ReportLayout, ReportSection, VisualElements, ReportType } from '../../types/ReportLayout';
import { PersonaEngine } from '../../framework/persona/PersonaEngine';
import { UnifiedAIService } from '../../framework/integration/UnifiedAIService';
import { ReportConfigService } from '../ReportConfigService';
import { logger } from '../../config/logger';

/**
 * 🔧 DYNAMIC CONFIGURATION
 * All limits and counts are derived from actual data or configurable here
 * NO hardcoded magic numbers scattered throughout the code
 */
const REPORT_CONFIG = {
  // Content preview length - scales with deliverable count
  getContentPreviewLength: (deliverableCount: number) => Math.min(800, 300 + deliverableCount * 100),
  
  // Max deliverables to include in AI prompts (to avoid token limits)
  getMaxDeliverablesForPrompt: (totalDeliverables: number) => Math.min(totalDeliverables, Math.max(3, Math.ceil(totalDeliverables * 0.6))),
  
  // Read time calculation: base + per deliverable type
  getReadTimeMinutes: (deliverableTypeCount: number) => Math.max(3, 2 + deliverableTypeCount * 2),
  
  // AI token limits - scale with complexity
  getMaxTokensForSection: (sectionType: 'findings' | 'insights' | 'recommendations' | 'nextSteps') => {
    const tokenMap = { findings: 1200, insights: 1000, recommendations: 1000, nextSteps: 800 };
    return tokenMap[sectionType];
  },
  
  // Dynamic item counts based on deliverable count
  getItemCounts: (deliverableCount: number) => ({
    keyFindings: Math.min(10, Math.max(4, Math.ceil(deliverableCount * 1.5))),
    insights: Math.min(8, Math.max(3, Math.ceil(deliverableCount * 1.2))),
    recommendations: Math.min(8, Math.max(3, Math.ceil(deliverableCount * 1.2))),
    nextSteps: Math.min(7, Math.max(3, Math.ceil(deliverableCount * 0.8))),
  }),
};

export class ComprehensiveReportTemplate extends BaseReportTemplate {
  private deliverableTypeSummary: Array<{
    type: string;
    reportType: ReportType;
    displayName: string;
    count: number;
    titles: string[];
  }>;

  constructor(reportType: ReportType, context: ReportContext) {
    super(reportType, context);
    
    // Analyze the deliverables to understand what types we have
    this.deliverableTypeSummary = ReportConfigService.getDeliverableTypeSummary(
      context.deliverables.map(d => ({ type: d.type, title: d.title }))
    );
    
    logger.info('📊 ComprehensiveReportTemplate initialized', {
      reportType,
      taskId: context.task?.id,
      deliverableTypes: this.deliverableTypeSummary.map(s => s.displayName),
      totalDeliverables: context.deliverables.length,
    });
  }

  /**
   * Get layout for comprehensive report
   * Dynamically builds sections based on deliverable types
   */
  getLayout(): ReportLayout {
    const sections: ReportSection[] = [
      // Always include executive summary first
      {
        id: 'executive-summary',
        title: 'Executive Summary',
        component: 'ExecutiveSummary',
        order: 1,
        width: 'full',
        highlight: true,
        icon: 'file-text',
      },
      // Research overview - what was done
      {
        id: 'research-overview',
        title: 'Research Overview',
        component: 'ResearchOverview',
        order: 2,
        width: 'full',
        highlight: true,
        icon: 'layers',
      },
    ];

    let order = 3;

    // Add sections for each deliverable type
    for (const summary of this.deliverableTypeSummary) {
      // Visual deliverables get their own section with the visual
      if (this.hasVisualContent(summary.reportType)) {
        sections.push({
          id: `visual-${summary.type}`,
          title: summary.displayName,
          component: summary.type === 'wireframe' || summary.type === 'ui_design' ? 'WireframeViewer' : 'FlowchartDiagram',
          order: order++,
          width: 'full',
          highlight: true,
          icon: this.getIconForType(summary.reportType),
        });
      }
      
      // Add insights section for this deliverable type
      sections.push({
        id: `insights-${summary.type}`,
        title: `${summary.displayName} Insights`,
        component: 'DeliverableInsights',
        order: order++,
        width: 'full',
        highlight: false,
        icon: 'lightbulb',
      });
    }

    // Common sections for all comprehensive reports
    sections.push({
      id: 'methodology',
      title: 'Research Methodology',
      component: 'Methodology',
      order: order++,
      width: 'full',
      highlight: false,
      collapsible: true,
      icon: 'settings',
    });

    const visualElements: VisualElements = {
      showTimeline: this.hasDeliverableType('journey'),
      showMetrics: this.hasDeliverableType('chart') || this.hasDeliverableType('survey'),
      showQuotes: this.hasDeliverableType('interview'),
      showDiagrams: this.hasAnyVisualContent(),
      showCharts: this.hasDeliverableType('chart'),
      showTables: true,
      showImages: false,
    };

    return {
      type: this.reportType,
      theme: {
        ...this.getBaseTheme(),
        primaryColor: '#1f2937', // Dark gray for comprehensive
        accentColor: '#6366f1', // Indigo accent
        spacing: 'spacious',
      },
      sections,
      visualElements,
      metadata: {
        estimatedReadTime: this.calculateReadTime(),
        complexity: 'comprehensive',
        interactive: true,
      },
    };
  }

  /**
   * Check if a report type has visual content
   * 🔧 DYNAMIC: Uses ReportConfigService instead of hardcoded list
   */
  private hasVisualContent(reportType: ReportType): boolean {
    return ReportConfigService.hasVisualOutputForReportType(reportType);
  }

  /**
   * Check if any deliverable has visual content
   */
  private hasAnyVisualContent(): boolean {
    return this.deliverableTypeSummary.some(s => this.hasVisualContent(s.reportType));
  }

  /**
   * Check if a specific deliverable type exists
   */
  private hasDeliverableType(type: string): boolean {
    return this.deliverableTypeSummary.some(s => s.type === type || s.reportType === type);
  }

  /**
   * Get icon for deliverable type
   * 🔧 DYNAMIC: Uses ReportConfigService instead of hardcoded map
   */
  private getIconForType(reportType: ReportType): string {
    return ReportConfigService.getIconForReportType(reportType);
  }

  /**
   * Calculate estimated read time based on content
   * 🔧 DYNAMIC: Uses config formula based on deliverable type count
   */
  private calculateReadTime(): number {
    return REPORT_CONFIG.getReadTimeMinutes(this.deliverableTypeSummary.length);
  }
  
  /**
   * Override: Get executive summary prompt for comprehensive report
   * 🔧 DYNAMIC: Uses config for deliverable limits
   */
  protected getExecutiveSummaryPrompt(): string {
    const persona = PersonaEngine.buildPersona(this.context.agent);
    
    const deliverableDescriptions = this.deliverableTypeSummary
      .map(s => `- ${s.displayName}: ${s.count} deliverable(s)`)
      .join('\n');

    const maxDeliverables = REPORT_CONFIG.getMaxDeliverablesForPrompt(this.context.deliverables.length);
    const summaryPointsCount = Math.min(7, Math.max(4, this.deliverableTypeSummary.length + 2));

    return `As ${persona.name}, a ${persona.seniority} ${persona.role}, generate a comprehensive executive summary for this multi-phase research project.

**Task:** ${this.context.task.title}
**Description:** ${this.context.task.description || 'N/A'}

**Research Components Completed:**
${deliverableDescriptions}

**Total Deliverables:** ${this.context.deliverables.length}

**Deliverable Content:**
${this.context.deliverables.slice(0, maxDeliverables).map(d => `
### ${d.title} (${d.type})
${this.extractContentPreview(d)}
`).join('\n')}

Create an executive summary with this structure:

**REQUIRED ELEMENTS (weave into the numbered points):**
- **Opportunity statement**: Open with 1 sentence describing the market opportunity discovered through this research
- **Key discovery**: Highlight the single most important finding across all deliverables
- **Strategic implication**: Close with what should happen next based on the research
- Include at least one market/financial data point (market size, growth rate, competitor count, user metric)

**FORMAT:** ${summaryPointsCount} numbered points with clear headings. Each point must:
1. Reference a specific finding, data point, or deliverable by name
2. Connect research phases to show how findings reinforce each other
3. Include actionable takeaways, not just observations

Do NOT use generic phrases like "comprehensive research was conducted" or "further analysis is needed".
Use first person perspective.`;
  }

  /**
   * Override: Get methodology prompt for comprehensive report
   */
  protected getMethodologyPrompt(): string {
    const persona = PersonaEngine.buildPersona(this.context.agent);
    
    const methodDescriptions = this.deliverableTypeSummary
      .map(s => `- **${s.displayName}**: ${this.getMethodDescription(s.reportType)}`)
      .join('\n');

    return `As ${persona.name}, a ${persona.seniority} ${persona.role}, describe the comprehensive research methodology used for this project.

**Task:** ${this.context.task.title}

**Research Methods Used:**
${methodDescriptions}

Explain:
1. The overall research approach and why multiple methods were used
2. How each research phase contributed to the overall understanding
3. The sequence and rationale for the research activities
4. How findings from each phase informed subsequent phases
5. The synthesis approach used to combine insights

Write in first person, be thorough but concise.`;
  }

  /**
   * Get method description for a report type
   * 🔧 DYNAMIC: Uses ReportConfigService instead of hardcoded map
   */
  private getMethodDescription(reportType: ReportType): string {
    return ReportConfigService.getMethodologyDescriptionForReportType(reportType);
  }

  /**
   * Extract content preview from deliverable
   * 🔧 DYNAMIC: Preview length scales with deliverable count
   */
  private extractContentPreview(deliverable: any): string {
    try {
      const content = deliverable.content;
      if (!content) return 'Content not available';
      
      // Dynamic preview length based on total deliverables
      const previewLength = REPORT_CONFIG.getContentPreviewLength(this.context.deliverables.length);
      
      if (content.formats?.markdown) {
        const text = content.formats.markdown;
        return text.length > previewLength ? text.substring(0, previewLength) + '...' : text;
      }
      if (content.data) {
        const jsonStr = JSON.stringify(content.data, null, 2);
        return jsonStr.length > previewLength ? jsonStr.substring(0, previewLength) + '...' : jsonStr;
      }
      return 'Content available';
    } catch {
      return 'Content available';
    }
  }

  /**
   * Override: Generate custom sections for comprehensive report
   */
  protected async generateCustomSections(): Promise<Record<string, any>> {
    // Get visual content from deliverables
    const visualFlowchart = this.context.deliverables
      .filter(d => d.content?.formats?.svg)
      .map(d => ({
        title: d.title,
        type: d.type,
        svg: d.content.formats.svg,
      }));

    // Get deliverable artifacts for display
    const artifacts = this.context.deliverables.map(d => ({
      id: d.id,
      title: d.title,
      type: d.type,
      displayName: ReportConfigService.getDisplayNameForDeliverableType(d.type),
    }));

    return {
      visualFlowchart: visualFlowchart.length > 0 ? visualFlowchart : null,
      artifacts,
      deliverableTypeSummary: this.deliverableTypeSummary,
      totalDeliverables: this.context.deliverables.length,
    };
  }

  /**
   * 🏗️ GENERATE DYNAMIC SECTIONS
   * Synthesis for comprehensive multi-tool reports
   */
  protected async generateDynamicSections(): Promise<any[]> {
    const persona = PersonaEngine.buildPersona(this.context.agent);
    const systemPrompt = PersonaEngine.generateSystemPrompt(this.context.agent, this.context.task);

    // Build structured project context from deliverable data
    const projectContext = this.buildProjectContext();

    const deliverableSummaries = this.deliverableTypeSummary
      .map(s => `- ${s.displayName}: ${s.count} deliverable(s) (${s.titles.join(', ')})`)
      .join('\n');

    // Run research synthesis + strategy sections in parallel
    const [researchSections, strategySections] = await Promise.all([
      this.generateResearchSynthesisSections(persona, systemPrompt, projectContext, deliverableSummaries),
      this.generateStrategySections(persona, systemPrompt, projectContext, deliverableSummaries),
    ]);

    return [...researchSections, ...strategySections];
  }

  /**
   * Generate research synthesis sections (existing logic, extracted)
   */
  private async generateResearchSynthesisSections(
    persona: ReturnType<typeof PersonaEngine.buildPersona>,
    systemPrompt: string,
    projectContext: string,
    deliverableSummaries: string,
  ): Promise<any[]> {
    try {
      const response = await UnifiedAIService.complete({
        taskTitle: `Synthesis Sections - ${this.context.task.title}`,
        taskDescription: `Create cross-deliverable synthesis sections for comprehensive report`,
        systemPrompt,
        userPrompt: `
${projectContext}

Based on this comprehensive multi-phase research for "${this.context.task.title}", generate 5-7 dynamic synthesis sections.
${this.context.deliverables.find(d => d.content?.metadata?.deploymentUrl)?.content.metadata.deploymentUrl ? `\n**LIVE DEPLOYMENT URL:** ${this.context.deliverables.find(d => d.content?.metadata?.deploymentUrl)?.content.metadata.deploymentUrl}\n(Please reference this live prototype/site in the report where relevant)\n` : ''}
Research conducted:
${deliverableSummaries}

**GOAL:** Create a unified meta-analysis across all research deliverables.

**DATA SPECIFICITY CONSTRAINTS:**
- Every section MUST reference specific data from the PROJECT CONTEXT above (competitor names, participant quotes, specific numbers)
- Cross-reference between sections: if Interview Findings mention a pain point, Recommendations should address that specific pain point by number
- Use the actual project name throughout, not generic terms like 'the product' or 'the application'
- NEVER use these generic phrases: 'conduct further research', 'develop a comprehensive plan', 'establish partnerships', 'further analysis is needed'

**CROSS-REFERENCE REQUIREMENTS:**
- Connect interview quotes to persona pain points (cite specific participant names if available)
- Link competitor weaknesses to our landing page value propositions
- Map journey map friction points to recommended next steps
- Reference specific deliverables by name when drawing conclusions
- Every recommendation must trace back to a specific finding from at least one deliverable
- If interviews and personas both exist, show how interview data informed persona creation
- If competitor analysis and landing page both exist, highlight which differentiators are featured

**REQUIRED CORE SECTIONS:**
1. "Unified Research Findings": 6-8 numbered analytical findings synthesized across deliverables. Each finding must reference which deliverable(s) it draws from.
2. "Cross-Deliverable Patterns": 3-5 deeper insights on how different research pieces connect. Show explicit links between deliverable types.
   CRITICAL: Each pattern MUST cross-reference at least 2 different deliverable types. Each pattern MUST propose a strategic implication NOT stated in any single deliverable. REJECT any pattern that merely restates a finding from one deliverable. Format: "Cross-referencing [X from deliverable A] with [Y from deliverable B], we see that [novel insight]."
3. "Strategic Action Roadmap": 4-6 prioritized recommendations for implementation. Each must cite supporting evidence from at least 2 deliverables.
4. "Post-Research Next Steps": 3-5 immediate concrete actions. **CRITICAL: NEVER use placeholders like "[specific date]". Use relative timelines or project milestones.**

**OPTIONAL THEMES:**
Suggested additional themes: "Strategic Gaps Identified", "User Sentiment Synthesis", "Technical & Design Alignment", "Market Positioning Validation".

**ITEM FORMAT RULES:**
- Every item MUST have BOTH "title" (2-6 word heading) AND "body" (2-3 sentence description). NEVER leave "body" empty.
- Each body MUST contain at least one specific data point (a score, a name, a quote, a percentage).

**JSON FORMAT:**
{
  "sections": [
    {
      "id": "unique_id",
      "title": "Synthesis Title",
      "icon": "lucide_icon_name",
      "type": "grid", // list, grid, bullets, text
      "color": "#6366f1",
      "items": [
        { "title": "Point Title", "body": "Synthesis of findings from multiple deliverables with specific data points. Must be 2-3 sentences minimum.", "tag": "impact_tag" }
      ]
    }
  ]
}

Write as ${persona.name}. Focus on the strategic value of combining these different research methods.
        `,
        agentRole: persona.role,
        agentSeniority: persona.seniority,
        priority: 'quality',
        temperature: 0.7,
        jsonMode: true,
        workspaceId: this.context.task.project?.workspace?.id,
        taskId: this.context.task.id,
      });

      const parsed = JSON.parse(response.content);
      return parsed.sections || [];
    } catch (error) {
      logger.error('Failed to generate research synthesis sections', {
        error: error instanceof Error ? error.message : String(error),
        taskId: this.context.task.id,
      });
      return [];
    }
  }

  /**
   * 🎯 GENERATE STRATEGY SECTIONS
   * Produces business-depth strategy content: Market Opportunity, Business Model,
   * Go-to-Market, KPIs, Risk Assessment — all tagged for the Strategy chapter.
   */
  private async generateStrategySections(
    persona: ReturnType<typeof PersonaEngine.buildPersona>,
    systemPrompt: string,
    projectContext: string,
    deliverableSummaries: string,
  ): Promise<any[]> {
    try {
      const maxDeliverables = REPORT_CONFIG.getMaxDeliverablesForPrompt(this.context.deliverables.length);
      const deliverableContent = this.context.deliverables.slice(0, maxDeliverables).map(d =>
        `### ${d.title} (${d.type})\n${this.extractContentPreview(d)}`
      ).join('\n\n');

      const response = await UnifiedAIService.complete({
        taskTitle: `Strategy Sections - ${this.context.task.title}`,
        taskDescription: `Generate business strategy sections for comprehensive report`,
        systemPrompt,
        userPrompt: `
${projectContext}

You are producing the STRATEGY chapter for a comprehensive report on "${this.context.task.title}".

Research conducted:
${deliverableSummaries}

Deliverable content:
${deliverableContent}

Generate exactly 5 strategy sections. Each section MUST use data from the PROJECT CONTEXT above — competitor names, market data, user quotes, specific findings. Do NOT produce generic strategy content.

**REQUIRED SECTIONS:**

1. **"Market Opportunity"** (id: "market_opportunity")
   - TAM/SAM/SOM estimates grounded in the research findings
   - Market growth drivers and timing factors
   - 3-4 items, each with a specific market data point or estimate
   - icon: "trending-up", color: "#10b981", type: "grid"

2. **"Business Model & Revenue"** (id: "business_model")
   - Revenue streams and monetization approach
   - Pricing tiers or unit economics (reference competitor pricing if available)
   - 3-4 items covering revenue model, key metrics, competitive pricing position
   - icon: "dollar-sign", color: "#6366f1", type: "grid"

3. **"Go-to-Market Strategy"** (id: "gtm_strategy")
   - Launch plan with channels and phased timeline
   - Target segments (reference personas/interviews if available)
   - 4-5 items: launch channels, early adopter strategy, growth tactics, partnerships
   - icon: "rocket", color: "#f59e0b", type: "list"

4. **"KPIs & Success Metrics"** (id: "kpis_metrics")
   - Measurable targets tied to research findings
   - Leading and lagging indicators
   - 4-6 items: each with a metric name, target value, and measurement method
   - icon: "bar-chart-2", color: "#3b82f6", type: "grid"

5. **"Risk Assessment & Mitigation"** (id: "risk_assessment")
   - Top risks identified from research (competitive, market, execution, technical)
   - Each risk with a specific mitigation strategy
   - 4-5 items: risk title, severity tag, mitigation detail
   - icon: "shield", color: "#ef4444", type: "list"

**ITEM FORMAT RULES:**
- Every item MUST have "title" (2-6 words) AND "body" (2-3 sentences with specific data). NEVER leave "body" empty.
- Use "tag" for severity/priority labels where appropriate (e.g., "high_impact", "critical", "quick_win").
- Reference actual competitor names, user quotes, and data points from the project context.
- NEVER use generic filler like "further research needed" or "TBD".
- If specific market data is unavailable from research, provide reasoned estimates with stated assumptions.

**JSON FORMAT:**
{
  "sections": [
    {
      "id": "section_id",
      "title": "Section Title",
      "icon": "lucide_icon_name",
      "type": "grid",
      "color": "#hexcolor",
      "targetChapter": "strategy",
      "items": [
        { "title": "Item Title", "body": "Detailed content with specific data points.", "tag": "impact_tag" }
      ]
    }
  ]
}

Write as ${persona.name}. Ground every claim in the research data available.
        `,
        agentRole: persona.role,
        agentSeniority: persona.seniority,
        priority: 'quality',
        temperature: 0.7,
        jsonMode: true,
        workspaceId: this.context.task.project?.workspace?.id,
        taskId: this.context.task.id,
      });

      const parsed = JSON.parse(response.content);
      const sections = parsed.sections || [];

      // Ensure all strategy sections are tagged
      for (const section of sections) {
        section.targetChapter = 'strategy';
      }

      return sections;
    } catch (error) {
      logger.error('Failed to generate strategy sections', {
        error: error instanceof Error ? error.message : String(error),
        taskId: this.context.task.id,
      });
      return [];
    }
  }
}

