import { BaseReportTemplate, ReportContext } from './BaseReportTemplate';
import { ReportLayout, ReportType } from '../../types/ReportLayout';
import { PersonaEngine } from '../../framework/persona/PersonaEngine';
import { UnifiedAIService } from '../../framework/integration/UnifiedAIService';
import { logger } from '../../config/logger';

export class StrategicVisionReportTemplate extends BaseReportTemplate {
  constructor(reportType: ReportType, context: ReportContext) {
    super(reportType, context);
  }

  getLayout(): ReportLayout {
    return {
      type: this.reportType,
      theme: {
        primaryColor: '#7C3AED',
        accentColor: '#F472B6',
        headerStyle: 'modern',
        spacing: 'spacious',
        typography: {
          headingFont: 'Inter',
          bodyFont: 'Inter',
        }
      },
      sections: [
        { id: 'executiveSummary', title: 'Executive Vision', component: 'text', order: 1, width: 'full', highlight: true },
      ],
      visualElements: {
        showTimeline: true,
        showMetrics: false,
        showQuotes: true,
        showDiagrams: true,
        showCharts: true,
        showTables: true,
        showImages: true,
      },
      metadata: {
        estimatedReadTime: 15,
        complexity: 'comprehensive',
        interactive: true,
      },
      displayConfig: {


        // Correct properties from ReportDisplayConfig
        badgeText: 'STRATEGY',
        badgeBackgroundColor: '#7C3AED',
        badgeTextColor: '#FFFFFF',
        displayName: 'Strategic Vision',
        icon: 'telescope'
      }
    };
  }

  protected async generateTitle(): Promise<string> {
    return `Strategic Vision 2030: ${this.context.task.title}`;
  }

  protected async generateCustomSections(): Promise<Record<string, any>> {
    return {
      scenarioPlanning: await this.generateScenarioPlanning(),
      futureRoadmap: await this.generateFutureRoadmap(),
      strategicBets: await this.generateStrategicBets(),
    };
  }

  private async generateScenarioPlanning(): Promise<any> {
    return this.completeWithJson({
      taskTitle: `Scenario Planning - ${this.context.task.title}`,
      prompt: `
        Analyze the current trends and project them 5 years into the future.
        Create 3 distinct scenarios:
        1. **Optimistic Case**: Everything goes right.
        2. **Pessimistic Case**: Major headwinds and failures.
        3. **Transformative Case**: A wildcard or paradigm shift occurs.
        
        For each, describe the state of the world/industry and the implications for our project.
        Return as JSON with keys: optimistic, pessimistic, transformative.
      `,
      fallback: { optimistic: 'N/A', pessimistic: 'N/A', transformative: 'N/A' },
      complexity: 'medium',
      temperature: 0.9,
    });
  }

  private async generateStrategicBets(): Promise<string[]> {
    return this.completeWithJson({
      taskTitle: `Strategic Bets - ${this.context.task.title}`,
      prompt: 'Identify 3 "Strategic Bets" - bold moves that could define the market leader in 5 years. Return as JSON array of strings.',
      fallback: ['Bet 1', 'Bet 2'],
      complexity: 'simple',
      temperature: 0.8,
    });
  }

  private async generateFutureRoadmap(): Promise<any> {
    return this.completeWithJson({
      taskTitle: `Future Roadmap - ${this.context.task.title}`,
      prompt: `
        Create a high-level roadmap with 3 horizons:
        Horizon 1 (Now-1yr): Core improvements.
        Horizon 2 (1-3yrs): Expansion and new capabilities.
        Horizon 3 (3-5yrs+): Transformative innovation.
        Return JSON: { horizon1: [], horizon2: [], horizon3: [] }
      `,
      fallback: { horizon1: [], horizon2: [], horizon3: [] },
      complexity: 'medium',
      temperature: 0.7,
    });
  }

  /**
   * 🏗️ GENERATE DYNAMIC SECTIONS
   * Implementation for Strategic Vision tool types - now uses centralized completeWithJson
   */
  protected async generateDynamicSections(): Promise<any[]> {
    const persona = PersonaEngine.buildPersona(this.context.agent);
    
    return this.completeWithJson<any[]>({
      taskTitle: `Vision Dynamic Sections - ${this.context.task.title}`,
      prompt: `
Based on the strategic vision research for "${this.context.task.title}", generate 5-7 dynamic foresight sections.
The research focuses on long-term project goals, industry trends, and future scenarios.

**GOAL:** Create a comprehensive strategic foresight synthesis.

**REQUIRED CORE SECTIONS:**
1. "Market Disruption Trends": 5-7 numbered trends with titles and descriptions.
2. "Strategic Scenarios": 3 analytical scenarios (Optimistic, Pessimistic, Transformative).
3. "Strategic Priorities": 4-6 prioritized recommendations for future positioning.
4. "Roadmap Milestones": 3-5 immediate concrete next steps. **CRITICAL: NEVER use placeholders like "[specific date]". Use relative timelines (e.g., "Phase 1", "Near-term") or specific events.**

**OPTIONAL THEMES:**
Suggested additional themes: "Strategic Competitive Moats", "Paradigm Shifts", "Value Proposition Evolution", "Ecosystem Impact Analysis".

**ITEM FORMAT RULES:**
- Every item MUST have BOTH "title" (2-6 word heading) AND "body" (2-3 sentence detailed description). NEVER leave "body" empty.
- If you generate a title, you MUST also generate a substantive body explaining the strategic rationale, expected impact, and implementation approach.

**JSON FORMAT:**
{
  "sections": [
    {
      "id": "unique_id",
      "title": "Professional Title",
      "icon": "lucide_icon_name",
      "type": "grid",
      "color": "#HEX_COLOR",
      "items": [
        { "title": "Strategic Signal", "body": "Detailed visionary description with rationale and expected impact. Must be 2-3 sentences minimum.", "tag": "horizon_level" }
      ]
    }
  ]
}

Write as ${persona.name}. Focus on visionary leadership and market-defining insights.
      `,
      fallback: [],
      complexity: 'complex',
      temperature: 0.8,
      extractKey: 'sections',
    });
  }

  protected getExecutiveSummaryPrompt(): string {
    return 'Write a visionary executive letter describing the future state of the industry and our place in it.';
  }

  protected getMethodologyPrompt(): string {
    return 'Explain your foresight methodology (e.g., trend analysis, scenario planning, signal detection).';
  }
}
