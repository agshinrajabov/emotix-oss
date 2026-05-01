import { BaseReportTemplate, ReportContext } from './BaseReportTemplate';
import { ReportLayout, ReportSection, REPORT_THEMES, ReportType } from '../../types/ReportLayout';
import { PersonaEngine } from '../../framework/persona/PersonaEngine';
import { UnifiedAIService } from '../../framework/integration/UnifiedAIService';
import { logger } from '../../config/logger';

/**
 * Report Template for Wireframe/Design deliverables
 * Focuses on displaying the visual wireframe with design rationale
 * Context-aware: Uses project type (mobile_app, web_app) to generate relevant content
 * 
 * NO HARDCODED DETECTION - Report type is passed from ReportTemplateFactory
 * 
 * @author Emotix Team
 * @version 2.0.0 - Professional Architecture Refactor
 */
export class WireframeReportTemplate extends BaseReportTemplate {
  constructor(reportType: ReportType, context: ReportContext) {
    super(reportType, context);
  }

  /**
   * Get project type from context (mobile_app, web_app, etc.)
   */
  private getProjectType(): string {
    // Check project.projectType first
    const project = this.context.task?.project;
    if (project?.projectType) {
      return project.projectType;
    }
    // Fallback to wireframe metadata
    const wireframeData = this.getWireframeData();
    const deviceType = wireframeData?.metadata?.deviceType as string;
    if (deviceType === 'mobile') return 'mobile_app';
    if (deviceType === 'desktop') return 'web_app';
    return 'web_app'; // default
  }

  /**
   * Get device type label for display
   */
  private getDeviceLabel(): string {
    const wireframeData = this.getWireframeData();
    const deviceType = (wireframeData?.metadata?.deviceType as string) || 'desktop';
    const projectType = this.getProjectType();
    
    // Use project type first, then device type
    if (projectType === 'mobile_app' || deviceType === 'mobile') {
      return 'mobile';
    }
    if (projectType === 'website' || deviceType === 'desktop') {
      return 'desktop/web';
    }
    return deviceType;
  }

  /**
   * Check if this is a mobile project
   */
  private isMobileProject(): boolean {
    const projectType = this.getProjectType();
    return projectType === 'mobile_app' || projectType === 'mobile';
  }

  /**
   * Get wireframe/UI design deliverable data
   * ✅ Supports both 'wireframe' and 'ui_design' types
   * ✅ Returns FIRST design (for backward compatibility)
   */
  private getWireframeData(): { svgContent: string; metadata: Record<string, unknown> } | null {
    const designs = this.getAllDesignData();
    return designs.length > 0 ? designs[0] : null;
  }

  /**
   * Check if task requires multiple screens based on title/description
   */
  private taskRequiresMultipleScreens(): boolean {
    const taskTitle = this.context.task?.title?.toLowerCase() || '';
    const taskDescription = this.context.task?.description?.toLowerCase() || '';
    const combined = `${taskTitle} ${taskDescription}`;

    // Keywords that indicate multiple screens are intentionally requested
    const multiScreenKeywords = [
      'screens',           // plural
      'pages',             // plural  
      'flow',              // user flow
      'flows',             // plural
      'journey',           // user journey
      'multiple',          // explicit
      'all screens',       // explicit
      'full app',          // full application
      'complete app',      // complete application
      'and dashboard',     // screen A and screen B
      'and profile',
      'and settings',
      'and home',
      'and login',
      ', dashboard',       // comma-separated screens
      ', profile',
      ', settings',
      'login, signup',     // screen list
      'home, ',
      'metrics tracking',   // Specific to user's request
      'workout flow',      // Specific to fitness app
    ];

    const requiresMultiple = multiScreenKeywords.some(keyword => combined.includes(keyword)) || 
                             this.context.deliverables.filter(d => d.type === 'wireframe' || d.type === 'ui_design').length > 1;
    
    logger.info('WireframeTemplate: Checking multi-screen requirement', {
      taskTitle,
      deliverableCount: this.context.deliverables.length,
      requiresMultiple,
    });

    return requiresMultiple;
  }

  /**
   * Get ALL wireframe/UI design deliverables
   * ✅ Smart filtering: Shows only latest for single-screen tasks
   * ✅ Shows all for multi-screen tasks (flows, journeys, multiple screens)
   */
  private getAllDesignData(): Array<{ svgContent: string; metadata: Record<string, unknown>; title?: string; createdAt?: Date }> {
    // ✅ Get ALL wireframe and ui_design deliverables
    let designDeliverables = this.context.deliverables.filter(
      (d) => d.type === 'wireframe' || d.type === 'ui_design' || d.type === 'landing_page'
    );

    if (designDeliverables.length === 0) {
      logger.warn('WireframeTemplate: No wireframe or UI design deliverables found', {
        availableTypes: this.context.deliverables.map(d => d.type),
      });
      return [];
    }

    // ✅ Sort by creation date (newest first)
    designDeliverables = designDeliverables.sort((a, b) => {
      const dateA = new Date(a.createdAt || 0).getTime();
      const dateB = new Date(b.createdAt || 0).getTime();
      return dateB - dateA; // Newest first
    });

    // ✅ SMART FILTERING: If task doesn't need multiple screens, show only latest
    if (!this.taskRequiresMultipleScreens() && designDeliverables.length > 1) {
      logger.info('WireframeTemplate: Single-screen task detected, showing only latest design', {
        totalDeliverables: designDeliverables.length,
        showingOnly: 1,
      });
      designDeliverables = [designDeliverables[0]]; // Keep only the newest
    }

    const designs: Array<{ svgContent: string; metadata: Record<string, unknown>; title?: string; createdAt?: Date }> = [];

    for (const deliverable of designDeliverables) {
      let svgContent = '';
      let metadata: Record<string, unknown> = {};

      const content = deliverable.content as unknown;

      if (typeof content === 'string') {
        svgContent = content;
      } else if (content && typeof content === 'object') {
        const contentObj = content as Record<string, unknown>;
        if (contentObj.data && typeof contentObj.data === 'string') {
          svgContent = contentObj.data;
          metadata = (contentObj.metadata as Record<string, unknown>) || {};
        } else if (contentObj.formats && typeof contentObj.formats === 'object') {
          const formats = contentObj.formats as Record<string, unknown>;
          if (formats.svg && typeof formats.svg === 'string') {
            svgContent = formats.svg;
            // ✅ UI designs store metadata in content.data, wireframes in content.metadata
            metadata = (contentObj.metadata as Record<string, unknown>) || 
                       (contentObj.data as Record<string, unknown>) || {};
          }
        }
      }

      if (svgContent) {
        designs.push({
          svgContent,
          metadata,
          title: deliverable.title || (metadata.screenName as string) || deliverable.type,
          createdAt: deliverable.createdAt,
        });
      }
    }

    logger.info('WireframeTemplate: Found design data', {
      designCount: designs.length,
      deliverableTypes: designDeliverables.map(d => d.type),
      hasSvgs: designs.map(d => !!d.svgContent),
      isMultiScreen: this.taskRequiresMultipleScreens(),
    });

    return designs;
  }

  /**
   * Generate custom sections for wireframe/UI design report
   * ✅ Supports multiple screens - returns array of all designs
   * Uses project type as fallback for deviceType if metadata is missing
   */
  protected async generateCustomSections(): Promise<Record<string, unknown>> {
    const allDesigns = this.getAllDesignData();

    if (allDesigns.length === 0) {
      return {
        wireframeSvg: null,
        wireframeMetadata: null,
        wireframeDesigns: [], // ✅ Array for multiple designs
      };
    }

    // ✅ FIX: Always use project type to determine deviceType
    // This ensures mobile projects show mobile even if old wireframe was generated incorrectly
    const isMobile = this.isMobileProject();

    // ✅ For backward compatibility: first design as single wireframeSvg
    const firstDesign = allDesigns[0];
    const deviceType = isMobile ? 'mobile' : (firstDesign.metadata?.deviceType as string) || 'desktop';

    // ✅ Process all designs into array format
    // ✅ FIX: Prioritize screenName from metadata over generic titles like "Wireframe" or "UI Design"
    const designsArray = allDesigns.map((design, index) => {
      // Extract screen name from various possible locations
      const screenName = (design.metadata?.screenName as string) || 
                         (design.metadata?.pageName as string) || 
                         (design.metadata?.screen_name as string);
      
      // Use screen name if available, otherwise use a descriptive fallback
      // Avoid generic titles like "Wireframe" or "UI Design" as the name
      const isGenericTitle = !design.title || 
                             design.title.toLowerCase().includes('wireframe') || 
                             design.title.toLowerCase().includes('ui design') ||
                             design.title.toLowerCase() === 'wireframe' ||
                             design.title.toLowerCase() === 'ui_design' ||
                             design.title.match(/^screen \d+$/i); // Also avoid generic "Screen 1" if possible
      
      const displayName = screenName || 
                          (!isGenericTitle ? design.title : null) || 
                          (design.metadata?.pageName as string) ||
                          `Screen ${index + 1}`;
      
      return {
        svgContent: design.svgContent,
        metadata: design.metadata,
        title: displayName,
        pageName: displayName,
        screenName: displayName, // ✅ Add explicit screenName field
        deviceType: isMobile ? 'mobile' : (design.metadata?.deviceType as string) || 'desktop',
        components: (design.metadata?.components as string[]) || [],
        annotations: (design.metadata?.annotations as string[]) || [],
        layoutDescription: (design.metadata?.layoutDescription as string) || '',
      };
    });

    return {
      // ✅ Backward compatibility: single design
      wireframeSvg: firstDesign.svgContent,
      wireframeMetadata: firstDesign.metadata,
      pageName: designsArray[0].pageName || this.context.task.title,
      deviceType,
      components: designsArray[0].components,
      layoutDescription: designsArray[0].layoutDescription,
      // ✅ NEW: Array of all designs for multiple screens
      wireframeDesigns: designsArray,
      designCount: designsArray.length,
    };
  }

  /**
   * Get layout for wireframe report
   */
  getLayout(): ReportLayout {
    // ✅ Dynamic title based on report type
    const designTitle = this.reportType === 'ui_design' ? 'UI Design' : 'Wireframe Design';
    
    const sections: ReportSection[] = [
      {
        id: 'executive-summary',
        title: 'Design Overview',
        component: 'ExecutiveSummary',
        order: 1,
        width: 'full',
        highlight: true,
        icon: 'file-text',
      },
      {
        id: 'wireframeSvg',
        title: designTitle, // ✅ Dynamic: "UI Design" or "Wireframe Design"
        component: 'WireframeViewer',
        order: 2,
        width: 'full',
        highlight: true,
        icon: 'layout',
      },
    ];

    return {
      type: this.reportType, // ✅ FIX: Use actual report type (ui_design or wireframe) instead of hardcoded 'wireframe'
      theme: {
        ...REPORT_THEMES[this.reportType] || REPORT_THEMES.wireframe,
        typography: {
          headingFont: 'Inter',
          bodyFont: 'Inter',
        },
      } as ReportLayout['theme'],
      sections,
      visualElements: {
        showTimeline: false,
        showMetrics: false,
        showQuotes: false,
        showDiagrams: true,
        showCharts: false,
        showTables: false,
        showImages: true,
      },
      metadata: {
        estimatedReadTime: 3,
        complexity: 'moderate',
        interactive: true,
      },
    };
  }

  /**
   * Get executive summary prompt for wireframe
   * Context-aware: Uses project type for relevant content
   */
  protected getExecutiveSummaryPrompt(): string {
    const isMobile = this.isMobileProject();
    const projectType = this.getProjectType();
    const deviceLabel = this.getDeviceLabel();
    const reportTypeLabel = this.reportType === 'ui_design' ? 'UI design' : 'wireframe design';

    if (isMobile) {
      return `Generate a CONCISE executive summary (3-4 points max) for a MOBILE APP ${reportTypeLabel} deliverable.
This is for a ${projectType} project targeting ${deviceLabel} devices.

Keep it brief and focused:
- Mobile-first design approach (1 sentence)
- Key UI components and layout decisions (1-2 sentences)
- Mobile user experience considerations (thumb zones, touch targets) (1 sentence)

IMPORTANT: 
- Maximum 4 numbered points
- Each point should be 1-2 sentences, not paragraphs
- This is a MOBILE APP ${reportTypeLabel}, NOT a website
- Be concise - avoid verbose explanations`;
    }

    return `Generate a CONCISE executive summary (3-4 points max) for a ${reportTypeLabel} deliverable.
Keep it brief:
- Design approach and goals (1 sentence)
- Key components and layout decisions (1-2 sentences)
- User experience considerations (1 sentence)

IMPORTANT: Maximum 4 numbered points, each 1-2 sentences. Be concise.`;
  }

  /**
   * Get methodology prompt for wireframe design
   * Context-aware: Uses project type for relevant content
   */
  protected getMethodologyPrompt(): string {
    const isMobile = this.isMobileProject();
    const projectType = this.getProjectType();
    const reportTypeLabel = this.reportType === 'ui_design' ? 'UI design' : 'wireframe';

    if (isMobile) {
      return `Write a CONCISE methodology (2-3 short paragraphs max) for this MOBILE APP ${reportTypeLabel}.
This is for a ${projectType} project.

Keep it brief:
- Mobile-first design principles (1-2 sentences)
- Touch-friendly layout and component selection (1-2 sentences)
- Platform considerations (iOS/Android) (1 sentence)

IMPORTANT: Maximum 3 short paragraphs. Be concise - avoid verbose explanations.`;
    }

    return `Write a CONCISE methodology (2-3 short paragraphs max) for this ${reportTypeLabel}.
Keep it brief:
- User-centered design principles (1-2 sentences)
- Layout and component selection approach (1-2 sentences)
- Iteration process (1 sentence)

IMPORTANT: Maximum 3 short paragraphs. Be concise.`;
  }

  /**
   * 🏗️ GENERATE DYNAMIC SECTIONS
   * Implementation for Wireframe and UI Design tool types
   */
  protected async generateDynamicSections(): Promise<any[]> {
    const persona = PersonaEngine.buildPersona(this.context.agent);
    const systemPrompt = PersonaEngine.generateSystemPrompt(this.context.agent, this.context.task);
    const designs = this.getAllDesignData();

    if (designs.length === 0) return [];

    // Extract component lists from all designs for AI context
    const componentsSummary = designs
      .map(d => `- ${d.title}: ${(d.metadata?.components as string[] || []).join(', ')}`)
      .join('\n');

    try {
      const response = await UnifiedAIService.complete({
        taskTitle: `Design Dynamic Sections - ${this.context.task.title}`,
        taskDescription: `Determine best design-rationale sections for ${this.reportType} results`,
        systemPrompt,
        userPrompt: `
Based on the design work for "${this.context.task.title}" (Type: ${this.reportType}), generate 5-7 dynamic design-focused sections.
${this.context.deliverables.find(d => d.content?.metadata?.deploymentUrl)?.content.metadata.deploymentUrl ? `\n**LIVE DEPLOYMENT URL:** ${this.context.deliverables.find(d => d.content?.metadata?.deploymentUrl)?.content.metadata.deploymentUrl}\n(Please reference this live prototype/site in the report where relevant)\n` : ''}
The designs include the following components:
${componentsSummary}

**GOAL:** Create a comprehensive design rationale and UX synthesis.

**REQUIRED CORE SECTIONS:**
1. "Core Design Components": 5-7 numbered elements identified in the wireframes/UI.
2. "Design & UX Rationale": 3-5 insights on why specific patterns were chosen.
3. "Implementation Priorities": 4-6 prioritized recommendations for developers.
4. "Design Iteration Plan": 3-5 immediate concrete next steps. **CRITICAL: NEVER use placeholders like "[specific date]". Use relative timelines (e.g., "End of Week", "Version 1.1") or milestones.**

**OPTIONAL THEMES:**
Suggested additional themes: "UX Flow Rationale", "Component Strategy", "Navigation Hierarchy", "Visual Identity Alignment", "Accessibility Considerations".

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
        { "title": "Design Decision", "body": "Detailed rationale for the design pattern", "tag": "rationale" }
      ]
    }
  ]
}

Write as ${persona.name}. Focus on design excellence and user experience.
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
      logger.error('Failed to generate dynamic sections for design report', {
        error: error instanceof Error ? error.message : String(error),
        taskId: this.context.task.id,
      });
      return [];
    }
  }
}
