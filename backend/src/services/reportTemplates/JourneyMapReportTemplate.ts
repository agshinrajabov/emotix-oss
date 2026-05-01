import { BaseReportTemplate, ReportContext } from './BaseReportTemplate';
import { ReportLayout, ReportSection, VisualElements, ReportType } from '../../types/ReportLayout';
import { PersonaEngine } from '../../framework/persona/PersonaEngine';
import { UnifiedAIService } from '../../framework/integration/UnifiedAIService';
import { ReportConfigService } from '../ReportConfigService';
import { logger } from '../../config/logger';

/**
 * Journey Map Report Template
 * 
 * Handles visual/diagram-based report types:
 * - journey: User journey maps
 * - mind_map: Mind map visualizations
 * - chart: Data visualizations
 * - information_architecture: IA diagrams
 * - flowchart: Process flows
 * 
 * NO HARDCODED DETECTION - Report type is passed from ReportTemplateFactory
 * which gets it from ReportConfigService (single source of truth).
 * 
 * @author Emotix Team
 * @version 2.0.0 - Professional Architecture Refactor
 */
export class JourneyMapReportTemplate extends BaseReportTemplate {
  /**
   * Constructor receives reportType from factory - NO detection logic here!
   * @param reportType - The report type (from ReportConfigService)
   * @param context - The report context
   */
  constructor(reportType: ReportType, context: ReportContext) {
    // Simply pass through - no detection logic needed!
    super(reportType, context);
    
    logger.info('📄 JourneyMapReportTemplate initialized', {
      reportType,
      taskId: context.task?.id,
      hasVisualOutput: ReportConfigService.getToolConfig(
        this.getToolNameFromDeliverables()
      )?.hasVisualOutput ?? true,
    });
  }

  /**
   * Helper to get tool name from deliverables (for logging/config lookup)
   */
  private getToolNameFromDeliverables(): string {
    // Try to find a tool name from deliverable types
    const deliverableTypes = this.context.deliverables.map(d => d.type);
    for (const type of deliverableTypes) {
      // Use ReportConfigService to find matching tool
      const allTools = ReportConfigService.getAllToolNames();
      for (const tool of allTools) {
        if (ReportConfigService.getDeliverableTypeForTool(tool) === type) {
          return tool;
        }
      }
    }
    return 'unknown';
  }

  /**
   * Check if this report type should show visual diagrams
   * Uses the reportType passed to constructor (from ReportConfigService)
   */
  private hasVisualContent(): boolean {
    const visualTypes: ReportType[] = ['journey', 'mind_map', 'chart', 'information_architecture'];
    return visualTypes.includes(this.reportType);
  }

  /**
   * Get section titles based on reportType (no keyword detection!)
   */
  private getSectionTitlesForReportType(): {
    diagramTitle: string;
    overviewTitle: string;
    challengesTitle: string;
    insightsTitle: string;
  } {
    switch (this.reportType) {
      case 'information_architecture':
        return {
          diagramTitle: 'Information Architecture',
          overviewTitle: 'Structure Overview',
          challengesTitle: 'IA Considerations',
          insightsTitle: 'Architecture Insights',
        };
      case 'mind_map':
        return {
          diagramTitle: 'Mind Map',
          overviewTitle: 'Concept Overview',
          challengesTitle: 'Considerations & Challenges',
          insightsTitle: 'Brainstorming Insights',
        };
      case 'chart':
        return {
          diagramTitle: 'Data Visualization',
          overviewTitle: 'Data Overview',
          challengesTitle: 'Data Limitations',
          insightsTitle: 'Data Insights',
        };
      case 'journey':
      default:
        return {
          diagramTitle: 'User Flow Diagram',
          overviewTitle: 'Journey Overview',
          challengesTitle: 'Pain Points & Friction',
          insightsTitle: 'Journey Insights',
        };
    }
  }

  /**
   * Get icon for report type
   */
  private getIconForReportType(): string {
    switch (this.reportType) {
      case 'information_architecture':
        return 'sitemap';
      case 'chart':
        return 'bar-chart';
      case 'mind_map':
        return 'git-branch';
      case 'journey':
      default:
        return 'share-2';
    }
  }

  /**
   * Get methodology section title based on report type
   */
  private getMethodologyTitle(): string {
    switch (this.reportType) {
      case 'chart':
        return 'Data Methodology';
      case 'mind_map':
        return 'Brainstorming Approach';
      default:
        return 'Research Methodology';
    }
  }

  getLayout(): ReportLayout {
    // ✅ Use reportType from constructor (via ReportConfigService) - NO detection!
    const hasVisual = this.hasVisualContent();
    
    // ✅ Section titles based on reportType (no keyword detection!)
    const sectionTitles = this.getSectionTitlesForReportType();

    const sections: ReportSection[] = [
      {
        id: 'executive-summary',
        title: 'Executive Summary',
        component: 'ExecutiveSummary',
        order: 1,
        width: 'full',
        highlight: true,
        icon: 'file-text',
      },
      // ✅ Dynamically add visual diagram section if this report type has visual output
      ...(hasVisual ? [{
        id: 'visualFlowchart', // Matches key in customSections
        title: sectionTitles.diagramTitle,
        component: 'FlowchartDiagram', // Frontend component
        order: 1.5,
        width: 'full' as const,
        highlight: true,
        icon: this.getIconForReportType(),
      }] : []),
      {
        id: 'methodology',
        title: this.getMethodologyTitle(),
        component: 'Methodology',
        order: 2,
        width: 'full',
        highlight: false,
        collapsible: true,
        icon: 'settings',
      },
    ];

    const visualElements: VisualElements = {
      showTimeline: true,
      showMetrics: true,
      showQuotes: true,
      showDiagrams: true,
      showCharts: true,
      showTables: false,
      showImages: false,
    };

    return {
      type: this.reportType,
      theme: {
        ...this.getBaseTheme(),
        spacing: 'spacious',
      },
      sections,
      visualElements,
      metadata: {
        estimatedReadTime: this.reportType === 'mind_map' ? 5 : 10,
        complexity: this.reportType === 'mind_map' ? 'simple' : 'moderate',
        interactive: true,
      },
    };
  }

  private generateMermaidDiagram(data: any): string {
    if (!data.nodes || !data.edges) return '';

    // Define Theme Classes based on Design System (shadcn/ui + Brand)
    let mermaid = 'graph TD\n';
    mermaid += '  %% Styles\n';
    mermaid += '  classDef default fill:#ffffff,stroke:#e7e7e9,stroke-width:1px,color:#0f1013,font-family:Inter;\n';
    mermaid += '  classDef startEnd fill:#e0eaff,stroke:#6172f3,stroke-width:2px,color:#6172f3,font-weight:600;\n';
    mermaid += '  classDef decision fill:#fef3c7,stroke:#f59e0b,stroke-width:2px,color:#d97706,font-weight:600;\n';
    mermaid += '  classDef process fill:#ffffff,stroke:#e7e7e9,stroke-width:1px,color:#0f1013;\n';
    mermaid += '  classDef action fill:#f9fafb,stroke:#d1d5db,stroke-width:1px,color:#374151,stroke-dasharray: 5 5;\n';
    mermaid += '  linkStyle default stroke:#9ca3af,stroke-width:1px;\n\n';
    
    // Map of sanitized IDs
    const idMap = new Map<string, string>();
    
    data.nodes.forEach((node: any, index: number) => {
      const cleanId = `node_${index}`;
      idMap.set(node.id, cleanId);
      
      const label = (node.label || node.id).replace(/["()]/g, "'"); // Escape quotes/parens
      
      let shapeStart = '[';
      let shapeEnd = ']';
      let className = 'process';
      
      const type = (node.type || '').toLowerCase();
      
      if (type === 'start' || type === 'end') { 
        shapeStart = '(['; 
        shapeEnd = '])';
        className = 'startEnd';
      }
      else if (type === 'decision') { 
        shapeStart = '{'; 
        shapeEnd = '}';
        className = 'decision';
      }
      else if (type === 'action') {
        shapeStart = '>'; 
        shapeEnd = ']';
        className = 'action';
      }
      
      mermaid += `  ${cleanId}${shapeStart}"${label}"${shapeEnd}:::${className}\n`;
    });

    data.edges.forEach((edge: any) => {
      const sourceId = idMap.get(edge.source) || edge.source;
      const targetId = idMap.get(edge.target) || edge.target;
      const label = edge.label ? `|"${edge.label.replace(/["()]/g, "'")}"|` : '';
      
      mermaid += `  ${sourceId} -->${label} ${targetId}\n`;
    });

    return mermaid;
  }

  protected async generateCustomSections(): Promise<Record<string, any>> {
    // ✅ FIX: Generate touchpoints directly for frontend "Journey Timeline"
    const data = this.getJourneyMapData();
    let touchpoints: any[] = [];
    let visualFlowchart = '';

    // DEBUG LOGGING
    if (data) {
      logger.info('JourneyMapTemplate: Data loaded', { 
        hasNodes: !!data.nodes, 
        nodeCount: data.nodes?.length,
        hasEdges: !!data.edges,
        hasStages: !!data.stages 
      });
    } else {
      logger.warn('JourneyMapTemplate: No data found');
    }

    if (data) {
      // ✅ HANDLE RAW SVG
      if (data._isRawSvg && data.svgContent) {
        visualFlowchart = data.svgContent;
        logger.info('JourneyMapTemplate: Using pre-rendered SVG flowchart', { length: visualFlowchart.length });
      }
      // Handle structured journey map data
      else if (data.stages) {
        touchpoints = data.stages.map((s: any) => ({
          stage: s.name || 'Stage',
          name: s.name || 'Step',
          description: s.description || '',
          emotion: this.getSentimentLabel(s.emotion || 0),
          actions: s.actions || []
        }));
      }

      // ✅ Generate Mermaid Flowchart if nodes/edges exist (and not already SVG)
      if (!data._isRawSvg && data.nodes && data.edges) {
        visualFlowchart = this.generateMermaidDiagram(data);
        logger.info('JourneyMapTemplate: Mermaid diagram generated', { length: visualFlowchart.length });
      }
    }

    // Keep legacy generators for other sections or fallbacks
    const journeyOverview = await this.generateJourneyOverview();
    const emotionalCurve = await this.generateEmotionalCurve();
    const painPoints = await this.extractPainPoints();
    const opportunities = await this.identifyOpportunities();

    // ✅ DEBUG: Log what we're returning
    logger.info('JourneyMapTemplate: Returning customSections', {
      hasTouchpoints: touchpoints.length > 0,
      hasVisualFlowchart: !!visualFlowchart,
      visualFlowchartLength: visualFlowchart.length,
      visualFlowchartPreview: visualFlowchart ? visualFlowchart.substring(0, 100) : 'empty',
    });

    return {
      touchpoints, // ✅ This enables the visual timeline in frontend
      visualFlowchart, // ✅ This enables the visual flowchart in frontend
      journeyOverview,
      emotionalCurve,
      painPoints,
      opportunities,
    };
  }

  /**
   * 🏗️ GENERATE DYNAMIC SECTIONS
   * Implementation for Journey/IA/Mindmap tool types
   */
  protected async generateDynamicSections(): Promise<any[]> {
    const persona = PersonaEngine.buildPersona(this.context.agent);
    const systemPrompt = PersonaEngine.generateSystemPrompt(this.context.agent, this.context.task);
    const deliverablesSummary = this.context.deliverables
      .map(d => `- ${d.title} (${d.type})`)
      .join('\n');

    // Define suggested sections based on report type to guide the AI
    let suggestedSections = '';
    if (this.reportType === 'information_architecture') {
      suggestedSections = 'Site Structure, Content Hierarchy, Navigation Patterns, IA Considerations';
    } else if (this.reportType === 'journey') {
      suggestedSections = 'User Flow Patterns, Emotional Highlights, Friction Points, Opportunities';
    } else if (this.reportType === 'mind_map') {
      suggestedSections = 'Core Concepts, Idea Clusters, Strategic Themes, Potential Directions';
    }

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: `Generate Dynamic Sections - ${this.context.task.title}`,
        taskDescription: `Determine best report sections for ${this.reportType} results`,
        systemPrompt,
        userPrompt: `
Based on the results for "${this.context.task.title}" (Type: ${this.reportType}), generate 5-7 dynamic report sections.
The deliverables are:
${deliverablesSummary}

**GOAL:** Create a comprehensive experience and flow synthesis.

**REQUIRED CORE SECTIONS:**
1. "Key Process Findings": 5-7 numbered analytical findings (Title - Bullet).
2. "Experience & Flow Insights": 3-5 deeper insights on user behavior or structure.
3. "Strategic Recommendations": 4-6 prioritized recommendations.
4. "Immediate Action Items": 3-5 concrete next steps. **CRITICAL: NEVER use placeholders like "[specific date]". Use relative timelines (e.g., "Next Sprint", "Q2") or milestones.**

**OPTIONAL THEMES:**
Suggested additional themes: ${suggestedSections || '"User Flow Patterns", "Emotional Highlights", "Friction Points", "Opportunities"'}.

**JSON FORMAT:**
{
  "sections": [
    {
      "id": "unique_id",
      "title": "Professional Title",
      "icon": "lucide_icon_name", 
      "type": "grid", // list, grid, bullets, text
      "color": "#HEX_COLOR", 
      "items": [
        { "title": "Item Title", "body": "Detailed description or finding", "tag": "optional_tag" }
      ]
    }
  ]
}

Write as ${persona.name}. Focus on ${this.reportType} best practices.
        `,
        agentRole: persona.role,
        agentSeniority: persona.seniority,
        priority: 'quality',
        temperature: 0.7,
        jsonMode: true,
        workspaceId: this.context.task.project?.workspace?.id,
        taskId: this.context.task.id,
      });

      const parsed = this.parseJsonResponse(response.content);
      return parsed.sections || [];
    } catch (error) {
      logger.error('Failed to generate dynamic sections', {
        error: error instanceof Error ? error.message : String(error),
        taskId: this.context.task.id,
      });
      return [];
    }
  }

  protected getExecutiveSummaryPrompt(): string {
    // Use reportType from constructor (via ReportConfigService) - NO detection!
    switch (this.reportType) {
      case 'information_architecture':
        return `Write an executive summary for this Information Architecture. Highlight the overall structure, main sections, navigation hierarchy, content organization strategy, and how it supports user goals and business objectives.`;
      case 'mind_map':
        return `Write an executive summary for this brainstorming/ideation exercise. Highlight the central concept, main branches of ideas, key themes, and potential next steps.`;
      case 'chart':
        return `Write an executive summary for this data visualization. Highlight the key metrics, notable trends, significant data points, and what the data reveals about user behavior or patterns.`;
      case 'journey':
      default:
    return `Write an executive summary for journey map research. Highlight the user's path, emotional highs and lows, pain points, and opportunities for improvement.`;
    }
  }

  protected getMethodologyPrompt(): string {
    // Use reportType from constructor (via ReportConfigService) - NO detection!
    switch (this.reportType) {
      case 'information_architecture':
        return `Explain the information architecture methodology - how the structure was designed, what user research informed the hierarchy, card sorting results, and how content was organized to support user mental models and findability.`;
      case 'mind_map':
        return `Explain the brainstorming/mind mapping methodology - how ideas were generated, organized, and prioritized. Describe the ideation approach and categorization.`;
      case 'chart':
        return `Explain the data collection and visualization methodology - how the data was gathered, analyzed, and visualized. Describe the chart types used and why they were chosen to represent this data.`;
      case 'journey':
      default:
    return `Explain the journey mapping methodology - how the journey was mapped, data sources, analysis approach, and validation methods.`;
    }
  }

  // Custom section generators

  private getJourneyMapData(): any | null {
    // DEBUG: Log available deliverables
    logger.info('JourneyMapTemplate: Searching for deliverables', { 
      availableTypes: this.context.deliverables.map(d => d.type),
      count: this.context.deliverables.length 
    });

    // Try to find a journey map deliverable first
    let deliverable = this.context.deliverables.find(
      d => d.type === 'journey_map'
    );

    // If not found, check for user flow
    if (!deliverable) {
      deliverable = this.context.deliverables.find(
        d => d.type === 'user_flow'
      );
    }

    // If not found, check for flowchart
    if (!deliverable) {
      deliverable = this.context.deliverables.find(
        d => d.type === 'flowchart'
      );
    }

    // If not found, check for mind_map
    if (!deliverable) {
      deliverable = this.context.deliverables.find(
        d => d.type === 'mind_map'
      );
    }

    // If not found, check for chart
    if (!deliverable) {
      deliverable = this.context.deliverables.find(
        d => d.type === 'chart'
      );
    }

    // If not found, check for information_architecture
    if (!deliverable) {
      deliverable = this.context.deliverables.find(
        d => d.type === 'information_architecture'
      );
    }

    // If not found, check for ERD (Entity-Relationship Diagram)
    if (!deliverable) {
      deliverable = this.context.deliverables.find(
        d => d.type === 'erd'
      );
    }

    if (!deliverable) {
      logger.warn('JourneyMapTemplate: No matching deliverable found');
      return null;
    }

    let data: any = null;
    const content = deliverable.content as any;
    const visualTypes = ['flowchart', 'mind_map', 'chart', 'information_architecture', 'erd'];
    
    // ✅ CHECK FOR RAW SVG (Flowchart/Mind Map/Chart/IA)
    if (visualTypes.includes(deliverable.type) && 
        typeof content === 'string' && content.includes('<svg')) {
      logger.info('JourneyMapTemplate: Found raw SVG content', { type: deliverable.type });
      return {
        _isRawSvg: true,
        svgContent: content,
        deliverableType: deliverable.type
      };
    }
    // ✅ CHECK FOR RAW SVG IN OBJECT (Flowchart/Mind Map/Chart)
    else if (visualTypes.includes(deliverable.type) && 
             typeof content === 'object' && content.data && 
             typeof content.data === 'string' && content.data.includes('<svg')) {
      logger.info('JourneyMapTemplate: Found raw SVG content in data object', { type: deliverable.type });
      return {
        _isRawSvg: true,
        svgContent: content.data,
        deliverableType: deliverable.type
      };
    }
    // ✅ CHECK FOR SVG IN formats.svg (Mind Map/Chart)
    else if (visualTypes.includes(deliverable.type) && 
             typeof content === 'object' && content.formats?.svg) {
      logger.info('JourneyMapTemplate: Found SVG in formats.svg', { type: deliverable.type });
      return {
        _isRawSvg: true,
        svgContent: content.formats.svg,
        deliverableType: deliverable.type
      };
    }

    // content might be string or object
    if (typeof deliverable.content === 'string') {
      try {
        data = JSON.parse(deliverable.content);
      } catch (e) {
        return null;
      }
    } else {
      // content might be { data: ... } or just the data
      data = (deliverable.content as any).data || deliverable.content;
    }

    // ✅ ADAPTER: If this is User Flow or Flowchart data
    if ((deliverable.type === 'user_flow' || deliverable.type === 'flowchart') && data) {
      // If it has nodes, it's a flow
      if (data.nodes || data.steps) {
        return this.convertFlowToJourney(data);
      }
    }

    return data;
  }

  /**
   * Convert User Flow data (nodes/edges) to Journey Map data (stages)
   * so the report template can render it.
   */
  private convertFlowToJourney(flowData: any): any {
    if (!flowData || !Array.isArray(flowData.nodes)) return flowData;

    const stages = flowData.nodes.map((node: any) => ({
      name: node.label || node.id,
      description: node.description || '',
      touchpoints: [node.type], // Action, Screen, Decision
      // Default neutral emotion for flow steps
      emotion: 0,
      painPoints: [],
      opportunities: [],
      actions: [node.type === 'action' ? node.label : `View ${node.label}`],
      thoughts: []
    }));

    return {
      ...flowData, // ✅ Preserve original nodes/edges for Mermaid diagram
      title: flowData.title,
      persona: { name: 'User', goals: [] }, // Flow data often lacks persona
      stages
    };
  }

  private async generateJourneyOverview(): Promise<any> {
    const data = this.getJourneyMapData();
    
    if (data && data.stages) {
      return {
        stages: data.stages.map((s: any) => ({
          stage: s.name,
          duration: s.duration || 'varies',
          sentiment: this.getSentimentLabel(s.emotion)
        })),
        totalDuration: 'Variable',
        criticalMoments: data.stages.filter((s: any) => Math.abs(s.emotion || 0) > 1).map((s: any) => s.name)
      };
    }

    // Fallback — use project name to make it less generic
    const projectName = this.context.task.project?.name || this.context.task.title;
    return {
      stages: [
        { stage: `Discovers ${projectName}`, duration: '1-2 days', sentiment: 'curious' },
        { stage: `Evaluates ${projectName}`, duration: '3-5 days', sentiment: 'evaluating' },
        { stage: 'Signs Up / First Use', duration: '15-30 minutes', sentiment: 'hopeful' },
        { stage: 'Onboarding & Setup', duration: '1-3 days', sentiment: 'learning' },
        { stage: 'Regular Usage', duration: 'ongoing', sentiment: 'satisfied' },
      ],
      totalDuration: '1-2 weeks to active user',
      criticalMoments: ['First signup experience', 'Onboarding completion', 'First value delivered'],
    };
  }

  private getSentimentLabel(score: number): string {
    if (score >= 1.5) return 'delighted';
    if (score >= 0.5) return 'satisfied';
    if (score >= -0.5) return 'neutral';
    if (score >= -1.5) return 'frustrated';
    return 'angry';
  }

  private async generateEmotionalCurve(): Promise<any> {
    const data = this.getJourneyMapData();

    if (data && data.stages) {
      return {
        timeline: data.stages.map((s: any) => ({
          point: s.name,
          emotion: this.getSentimentLabel(s.emotion || 0),
          score: this.mapEmotionToScore(s.emotion || 0)
        }))
      };
    }

    return {
      timeline: [
        { point: 'Discovery', emotion: 'excited', score: 7 },
        { point: 'First Use', emotion: 'confused', score: 4 },
        { point: 'Understanding', emotion: 'confident', score: 8 },
        { point: 'Challenge', emotion: 'frustrated', score: 3 },
        { point: 'Success', emotion: 'satisfied', score: 9 },
      ],
    };
  }

  private mapEmotionToScore(val: number): number {
    // Map -2..2 to 1..10
    // -2 -> 1, 0 -> 5.5, 2 -> 10
    return Math.round(((val + 2) / 4) * 9 + 1);
  }

  private async extractPainPoints(): Promise<string[]> {
    const data = this.getJourneyMapData();

    if (data && data.stages) {
      // Flatten all pain points from all stages
      const points = data.stages.flatMap((s: any) => s.painPoints || []);
      if (points.length > 0) return points.slice(0, 10);
    }

    // ✅ If no data, generate context-aware potential friction points
    try {
      const persona = PersonaEngine.buildPersona(this.context.agent);
      const response = await UnifiedAIService.complete({
        taskTitle: `Potential Friction Analysis - ${this.context.task.title}`,
        taskDescription: 'Identify potential user friction points based on the flow/journey',
        systemPrompt: PersonaEngine.generateSystemPrompt(this.context.agent, this.context.task),
        userPrompt: `
Analyze the user flow/journey for "${this.context.task.title}" and identify 4-6 potential user pain points or friction areas.
These should be logical risks or design challenges relevant to this specific flow (not generic "checkout" issues unless it's a checkout task).

Format as JSON object:
{
  "points": [
    {
      "title": "Short Title",
      "description": "Detailed description of the pain point"
    }
  ]
}
        `,
        agentRole: persona.role,
        agentSeniority: persona.seniority,
        priority: 'quality',
        temperature: 0.7,
        jsonMode: true,
        workspaceId: this.context.task.project?.workspace?.id,
        taskId: this.context.task.id,
      });

      const parsed = this.parseJsonResponse(response.content);
      if (parsed.points && parsed.points.length > 0) {
        return parsed.points;
      }
    } catch (e) {
      logger.warn('Failed to generate AI pain points, falling back to generic', { error: e });
    }

    return [
      'Potential confusion in navigation steps',
      'Lack of clear guidance for new users',
      'Decision fatigue at complex branch points',
      'Unclear feedback on user actions',
      'Information overload in dense sections',
    ];
  }

  private async identifyOpportunities(): Promise<string[]> {
    const data = this.getJourneyMapData();

    if (data && data.stages) {
      const opps = data.stages.flatMap((s: any) => s.opportunities || []);
      if (opps.length > 0) return opps.slice(0, 10);
    }

    // ✅ If no data, generate context-aware opportunities
    try {
      const persona = PersonaEngine.buildPersona(this.context.agent);
      const response = await UnifiedAIService.complete({
        taskTitle: `Opportunity Analysis - ${this.context.task.title}`,
        taskDescription: 'Identify design opportunities based on the flow/journey',
        systemPrompt: PersonaEngine.generateSystemPrompt(this.context.agent, this.context.task),
        userPrompt: `
Analyze the user flow/journey for "${this.context.task.title}" and identify 4-6 opportunities to delight the user or improve the experience.
Focus on specific enhancements relevant to this flow.

Format as JSON object:
{
  "opportunities": [
    {
      "title": "Short Title",
      "description": "Detailed description of the opportunity"
    }
  ]
}
        `,
        agentRole: persona.role,
        agentSeniority: persona.seniority,
        priority: 'quality',
        temperature: 0.7,
        jsonMode: true,
        workspaceId: this.context.task.project?.workspace?.id,
        taskId: this.context.task.id,
      });

      const parsed = this.parseJsonResponse(response.content);
      if (parsed.opportunities && parsed.opportunities.length > 0) {
        return parsed.opportunities;
      }
    } catch (e) {
      logger.warn('Failed to generate AI opportunities, falling back to generic', { error: e });
    }

    return [
      'Streamline the primary user path',
      'Add contextual help at decision points',
      'Reduce steps in critical flows',
      'Provide clearer progress indicators',
      'Celebrate user milestones',
    ];
  }

}

