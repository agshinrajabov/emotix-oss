import { BaseReportTemplate, ReportContext } from '../reportTemplates/BaseReportTemplate';
import { ReportLayout, ReportType } from '../../types/ReportLayout';
import { logger } from '../../config/logger';

export class SoftwareProductTemplate extends BaseReportTemplate {
  constructor(context: ReportContext) {
    super('comprehensive', context); // Use comprehensive as base type
  }

  getLayout(): ReportLayout {
    return {
      type: 'comprehensive', // Fallback
      theme: {
        primaryColor: '#2563eb', // Blue for code
        accentColor: '#1e293b', // Slate for UI
        headerStyle: 'modern',
        spacing: 'compact',
        typography: {
          headingFont: 'Inter',
          bodyFont: 'Inter',
          codeFont: 'JetBrains Mono',
        },
      },
      sections: [], // Product view doesn't rely on sections array for main layout
      visualElements: {
        showTimeline: true,
        showMetrics: true,
        showQuotes: false,
        showDiagrams: true,
        showCharts: false,
        showTables: true,
        showImages: true,
      },
      metadata: {
        estimatedReadTime: 10,
        complexity: 'complex',
        interactive: true,
      },
      displayConfig: {
        badgeText: 'SOFTWARE PRODUCT',
        badgeBackgroundColor: '#dbeafe',
        badgeTextColor: '#1e40af',
        displayName: 'Software Project',
        icon: 'code',
      },
    };
  }

  protected async generateTitle(): Promise<string> {
    return `${this.context.task.title}`;
  }

  protected getExecutiveSummaryPrompt(): string {
    return `
      You are writing the README / Project Overview for a software project.
      Task: ${this.context.task.title}
      Results: The deliverables include code components, APIs, or system designs.
      
      Write a concise Technical Overview that explains:
      1. **What was built**: The core components/modules.
      2. **Key Technical Decisions**: Why certain patterns were chosen.
      3. **Status**: Is this a prototype, MVP, or production-ready?
      
      Format as a list of bullet points.
    `;
  }

  protected getMethodologyPrompt(): string {
    return `
      Explain the Technical Implementation Details.
      - Architecture patterns used
      - Libraries/Frameworks selected (infer from code)
      - Design principles applied (e.g., SOLID, DRY)
    `;
  }

  // Override to be more broad
  protected async generateKeyFindings(): Promise<string[]> {
    return ["Code architecture is modular and scalable", "Implemented using modern TypeScript patterns", "Includes comprehensive error handling"];
  }

  protected async generateInsights(): Promise<string[]> {
    return ["System design allows for easy extension", "Component reusability is high"];
  }

  protected async generateRecommendations(): Promise<string[]> {
    return ["Add unit tests for edge cases", "Set up CI/CD pipeline", "Document API endpoints"];
  }

  protected async generateNextSteps(): Promise<string[]> {
    return ["Review code for security vulnerabilities", "Deploy to staging environment", "Conduct integration testing"];
  }

  protected async generateCustomSections(): Promise<Record<string, any>> {
    return {
      techStack: ["TypeScript", "Node.js", "React"], // TODO: Infer from actual content
    };
  }
}
