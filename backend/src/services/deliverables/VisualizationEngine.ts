/**
 * Visualization Engine
 * 
 * Unified rendering orchestrator with fallback chain pattern.
 * Ensures high-quality output by trying multiple renderers in order.
 * 
 * @author Emotix Engineering
 * @version 1.0.0
 */

import { DeliverableType } from '../../models/Deliverable';
import { IRenderer, RenderResult } from './types';
import { logger } from '../../config/logger';

// Import existing renderers and templates
import { renderCustomerJourneyMap } from '../../toolkit/templates/CustomerJourneyMap';
import { renderInterviewReport } from '../../toolkit/templates/InterviewReport';
import { CustomerJourneyMapData } from '../../toolkit/types';

/**
 * Renderer chain - tries renderers in order until one succeeds
 */
class RendererChain {
  private renderers: IRenderer[];

  constructor(renderers: IRenderer[]) {
    // Sort by priority (highest first)
    this.renderers = [...renderers].sort((a, b) => b.priority - a.priority);
  }

  async render(data: any): Promise<RenderResult> {
    let lastError: Error | null = null;

    for (let i = 0; i < this.renderers.length; i++) {
      const renderer = this.renderers[i];
      
      try {
        // Check if renderer can handle this data
        if (!renderer.canRender(data)) {
          logger.debug(`Renderer ${renderer.name} cannot handle data, skipping`, {
            renderer: renderer.name,
          });
          continue;
        }

        // Attempt render
        const result = await renderer.render(data);
        
        if (result.isComplete) {
          return {
            ...result,
            rendererUsed: renderer.name,
            fallbackCount: i,
          };
        } else {
          logger.debug(`Renderer ${renderer.name} produced incomplete result, trying fallback`, {
            renderer: renderer.name,
          });
        }
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        logger.warn(`Renderer ${renderer.name} failed, trying fallback`, {
          renderer: renderer.name,
          error: lastError.message,
        });
      }
    }

    // All renderers failed
    throw new Error(
      `All renderers failed. Last error: ${lastError?.message || 'Unknown'}`
    );
  }
}

/**
 * Professional Journey Map Renderer
 * Uses the full CustomerJourneyMap template with grid layout
 */
class ProfessionalJourneyMapRenderer implements IRenderer {
  name = 'ProfessionalJourneyMapRenderer';
  priority = 100;

  canRender(data: any): boolean {
    return data && Array.isArray(data.stages) && data.stages.length > 0;
  }

  async render(data: any): Promise<RenderResult> {
    const journeyData: CustomerJourneyMapData = {
      title: data.title || 'Customer Journey Map',
      persona: data.persona || { name: 'User', goals: [] },
      stages: data.stages.map((stage: any) => ({
        name: stage.name || 'Stage',
        touchpoints: stage.touchpoints || [],
        actions: stage.actions || [],
        thoughts: stage.thoughts || [],
        painPoints: stage.painPoints || [],
        opportunities: stage.opportunities || [],
        quote: stage.quote,
        emotions: stage.emotions || 'neutral',
        emotionScore: typeof stage.emotionScore === 'number' ? stage.emotionScore : 0,
      })),
    };

    const svg = renderCustomerJourneyMap(journeyData);
    
    // Check if SVG is complete (has OBJECTIVES, NEEDS rows)
    const isComplete = svg.includes('OBJECTIVES') && svg.includes('NEEDS');
    
    return {
      formats: {
        svg,
        html: this.wrapSVGInHTML(svg, journeyData.title),
        json: data,
      },
      rendererUsed: this.name,
      fallbackCount: 0,
      isComplete,
      metadata: {
        dataPoints: journeyData.stages.length,
        visualElements: this.countSVGElements(svg),
      },
    };
  }

  private wrapSVGInHTML(svg: string, title: string): string {
    return `
      <div class="journey-map-container" style="max-width: 100%; overflow-x: auto;">
        <h2 style="font-family: Inter, sans-serif; font-size: 24px; margin-bottom: 16px;">${title}</h2>
        ${svg}
      </div>
    `;
  }

  private countSVGElements(svg: string): number {
    const elementMatches = svg.match(/<(rect|text|path|circle|line|polygon)/g);
    return elementMatches?.length || 0;
  }
}

/**
 * Standard Journey Map Renderer
 * Simpler emotion curve visualization
 */
class StandardJourneyMapRenderer implements IRenderer {
  name = 'StandardJourneyMapRenderer';
  priority = 50;

  canRender(data: any): boolean {
    return data && Array.isArray(data.stages) && data.stages.length > 0;
  }

  async render(data: any): Promise<RenderResult> {
    const stageCount = data.stages.length;
    const width = Math.max(800, stageCount * 200);
    const height = 500;
    const stageWidth = width / stageCount;

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`;
    
    // Background
    svg += `<rect width="${width}" height="${height}" fill="#f8f9ff" rx="12"/>`;
    
    // Title
    svg += `<text x="${width/2}" y="40" text-anchor="middle" font-family="Inter, sans-serif" font-size="24" font-weight="600" fill="#0f1013">${data.title || 'Journey Map'}</text>`;
    
    // Stage Labels
    data.stages.forEach((stage: any, i: number) => {
      const x = (i + 0.5) * stageWidth;
      svg += `
        <g transform="translate(${x}, 80)">
          <rect x="-70" y="-20" width="140" height="40" rx="8" fill="#d1fae5" stroke="#10b981" stroke-width="1"/>
          <text x="0" y="5" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#0f1013">${(stage.name || 'Stage').substring(0, 20)}</text>
        </g>
      `;
    });

    // Emotion Curve
    const emotionY = (score: number) => 250 - score * 50;
    let emotionPath = `M 50 ${emotionY(data.stages[0]?.emotionScore || 0)}`;
    
    data.stages.forEach((stage: any, i: number) => {
      const x = 50 + (i + 0.5) * stageWidth;
      const y = emotionY(stage.emotionScore || 0);
      emotionPath += ` L ${x} ${y}`;
    });
    
    svg += `<path d="${emotionPath}" stroke="#6172f3" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    
    // Emotion Points
    data.stages.forEach((stage: any, i: number) => {
      const x = 50 + (i + 0.5) * stageWidth;
      const y = emotionY(stage.emotionScore || 0);
      const score = stage.emotionScore || 0;
      const color = score > 0.5 ? '#10b981' : score < -0.5 ? '#ef4444' : '#f59e0b';
      svg += `<circle cx="${x}" cy="${y}" r="10" fill="${color}" stroke="white" stroke-width="2"/>`;
    });

    // Pain Points (bottom section)
    svg += `<text x="50" y="${height - 120}" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="#0f1013">Pain Points:</text>`;
    
    let painPointY = height - 95;
    data.stages.forEach((stage: any, i: number) => {
      if (stage.painPoints && stage.painPoints.length > 0) {
        const x = 60 + (i * stageWidth);
        svg += `<text x="${x}" y="${painPointY}" font-family="Inter, sans-serif" font-size="11" fill="#636466">• ${(stage.painPoints[0] || '').substring(0, 30)}</text>`;
      }
    });

    // Opportunities (above pain points)
    svg += `<text x="50" y="${height - 65}" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="#0f1013">Opportunities:</text>`;
    
    data.stages.forEach((stage: any, i: number) => {
      if (stage.opportunities && stage.opportunities.length > 0) {
        const x = 60 + (i * stageWidth);
        svg += `<text x="${x}" y="${height - 40}" font-family="Inter, sans-serif" font-size="11" fill="#10b981">💡 ${(stage.opportunities[0] || '').substring(0, 30)}</text>`;
      }
    });

    svg += `</svg>`;

    return {
      formats: {
        svg,
        html: `<div class="journey-map-standard">${svg}</div>`,
        json: data,
      },
      rendererUsed: this.name,
      fallbackCount: 0,
      isComplete: true,
      metadata: {
        dataPoints: stageCount,
      },
    };
  }
}

/**
 * Minimal Journey Map Renderer (Last Resort)
 */
class MinimalJourneyMapRenderer implements IRenderer {
  name = 'MinimalJourneyMapRenderer';
  priority = 10;

  canRender(_data: any): boolean {
    return true; // Always can render something
  }

  async render(data: any): Promise<RenderResult> {
    const stages = Array.isArray(data?.stages) ? data.stages : [];
    const width = 800;
    const height = 200;

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`;
    svg += `<rect width="${width}" height="${height}" fill="#f8f9ff" rx="8"/>`;
    svg += `<text x="400" y="40" text-anchor="middle" font-family="Inter, sans-serif" font-size="18" font-weight="600" fill="#0f1013">${data?.title || 'Customer Journey'}</text>`;
    
    // Simple stage boxes
    const stageWidth = (width - 100) / Math.max(stages.length, 1);
    stages.forEach((stage: any, i: number) => {
      const x = 50 + i * stageWidth;
      svg += `<rect x="${x}" y="80" width="${stageWidth - 20}" height="60" rx="6" fill="#e0eaff" stroke="#6172f3"/>`;
      svg += `<text x="${x + (stageWidth - 20) / 2}" y="115" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" fill="#0f1013">${(stage.name || `Stage ${i+1}`).substring(0, 15)}</text>`;
    });
    
    // Arrow line
    if (stages.length > 1) {
      svg += `<line x1="50" y1="170" x2="${width - 50}" y2="170" stroke="#6172f3" stroke-width="2" marker-end="url(#arrow)"/>`;
      svg += `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="#6172f3"/></marker></defs>`;
    }

    svg += `</svg>`;

    return {
      formats: {
        svg,
        html: `<div class="journey-map-minimal">${svg}</div>`,
        json: data,
      },
      rendererUsed: this.name,
      fallbackCount: 0,
      isComplete: false, // Mark as incomplete since it's minimal
      metadata: {
        dataPoints: stages.length,
      },
    };
  }
}

/**
 * Interview Report Renderer
 */
class InterviewReportRenderer implements IRenderer {
  name = 'InterviewReportRenderer';
  priority = 100;

  canRender(data: any): boolean {
    return data && (Array.isArray(data.interviews) || data.participant || data.transcript);
  }

  async render(data: any): Promise<RenderResult> {
    try {
      // Handle both single interview and multiple interview format
      const interviews = Array.isArray(data.interviews) ? data.interviews : [data];
      
      let html = '<div class="interview-report">';
      
      for (const interview of interviews) {
        // Build InterviewData structure
        const interviewData = {
          participant: interview.participant || { name: 'Participant' },
          questions: this.formatTranscriptAsQuestions(interview.transcript || []),
          keyInsights: interview.keyInsights || [],
          quotes: interview.quotes || [],
          sentiment: interview.sentimentAnalysis?.overall || 'neutral',
          recommendations: interview.recommendations || [],
        };

        // Use toolkit template if available
        try {
          html += renderInterviewReport(interviewData);
        } catch {
          // Fallback to simple HTML
          html += this.renderSimpleInterview(interview);
        }
      }
      
      html += '</div>';

      return {
        formats: {
          html,
          markdown: this.renderInterviewMarkdown(interviews),
          json: data,
        },
        rendererUsed: this.name,
        fallbackCount: 0,
        isComplete: true,
        metadata: {
          dataPoints: interviews.length,
        },
      };
    } catch (error) {
      throw new Error(`Interview rendering failed: ${error}`);
    }
  }

  private formatTranscriptAsQuestions(transcript: any[]): any[] {
    const questions: any[] = [];
    let currentQuestion = '';
    
    for (const entry of transcript) {
      if (entry.speaker === 'Interviewer') {
        currentQuestion = entry.message;
      } else if (currentQuestion) {
        questions.push({
          question: currentQuestion,
          answer: entry.message,
        });
        currentQuestion = '';
      }
    }
    
    return questions;
  }

  private renderSimpleInterview(interview: any): string {
    const p = interview.participant || {};
    return `
      <div style="margin-bottom: 24px; padding: 20px; background: #f8f9ff; border-radius: 12px;">
        <h3 style="margin-bottom: 12px; color: #0f1013;">👤 ${p.name || 'Participant'}</h3>
        <p style="color: #636466; font-size: 14px;">
          ${p.occupation ? `<strong>Occupation:</strong> ${p.occupation}<br/>` : ''}
          ${p.age ? `<strong>Age:</strong> ${p.age}` : ''}
        </p>
        ${interview.keyInsights?.length ? `
          <h4 style="margin-top: 16px; color: #0f1013;">Key Insights:</h4>
          <ul style="color: #636466;">${interview.keyInsights.map((i: string) => `<li>${i}</li>`).join('')}</ul>
        ` : ''}
      </div>
    `;
  }

  private renderInterviewMarkdown(interviews: any[]): string {
    let md = '# User Interview Report\n\n';
    
    for (const interview of interviews) {
      const p = interview.participant || {};
      md += `## Interview: ${p.name || 'Participant'}\n\n`;
      md += `- **Occupation:** ${p.occupation || 'N/A'}\n`;
      md += `- **Age:** ${p.age || 'N/A'}\n\n`;
      
      if (interview.keyInsights?.length) {
        md += '### Key Insights\n\n';
        interview.keyInsights.forEach((insight: string, i: number) => {
          md += `${i + 1}. ${insight}\n`;
        });
        md += '\n';
      }
      
      if (interview.recommendations?.length) {
        md += '### Recommendations\n\n';
        interview.recommendations.forEach((rec: string, i: number) => {
          md += `${i + 1}. ${rec}\n`;
        });
        md += '\n';
      }
    }
    
    return md;
  }
}

/**
 * Persona Card Renderer
 */
class PersonaCardRenderer implements IRenderer {
  name = 'PersonaCardRenderer';
  priority = 100;

  canRender(data: any): boolean {
    const persona = data?.persona || data;
    return persona && (persona.name || persona.occupation);
  }

  async render(data: any): Promise<RenderResult> {
    const persona = data?.persona || data;
    
    const html = this.renderPersonaCard(persona);
    const markdown = this.renderPersonaMarkdown(persona);

    return {
      formats: {
        html,
        markdown,
        json: data,
      },
      rendererUsed: this.name,
      fallbackCount: 0,
      isComplete: true,
      metadata: {
        dataPoints: (persona.goals?.length || 0) + (persona.frustrations?.length || 0),
      },
    };
  }

  private renderPersonaCard(persona: any): string {
    const avatarUrl = persona.avatar || `https://api.dicebear.com/7.x/personas/svg?seed=${encodeURIComponent(persona.name || 'user')}`;
    
    return `
      <div style="font-family: Inter, sans-serif; max-width: 800px; margin: 0 auto; padding: 24px; background: #fff; border-radius: 16px; box-shadow: 0 4px 20px rgba(0,0,0,0.08);">
        <!-- Header -->
        <div style="display: flex; gap: 24px; margin-bottom: 24px;">
          <img src="${avatarUrl}" alt="${persona.name}" style="width: 120px; height: 120px; border-radius: 50%; object-fit: cover; border: 4px solid #e0eaff;"/>
          <div>
            <h1 style="margin: 0 0 8px; font-size: 28px; color: #0f1013;">${persona.name || 'User Persona'}</h1>
            <p style="margin: 0 0 4px; font-size: 16px; color: #6172f3;">${persona.occupation || ''}</p>
            <p style="margin: 0; font-size: 14px; color: #636466;">${persona.location || ''} ${persona.age ? `• ${persona.age} years old` : ''}</p>
          </div>
        </div>
        
        <!-- Bio -->
        ${persona.bio ? `<p style="color: #636466; line-height: 1.6; margin-bottom: 24px;">${persona.bio}</p>` : ''}
        
        <!-- Goals & Frustrations Grid -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
          <!-- Goals -->
          <div style="padding: 20px; background: #f0fdf4; border-radius: 12px;">
            <h3 style="margin: 0 0 12px; font-size: 16px; color: #10b981;">🎯 Goals</h3>
            <ul style="margin: 0; padding-left: 20px; color: #636466;">
              ${(persona.goals || []).map((g: any) => `<li style="margin-bottom: 8px;">${typeof g === 'string' ? g : g.goal || ''}</li>`).join('')}
            </ul>
          </div>
          
          <!-- Frustrations -->
          <div style="padding: 20px; background: #fef2f2; border-radius: 12px;">
            <h3 style="margin: 0 0 12px; font-size: 16px; color: #ef4444;">😤 Frustrations</h3>
            <ul style="margin: 0; padding-left: 20px; color: #636466;">
              ${(persona.frustrations || []).map((f: any) => `<li style="margin-bottom: 8px;">${typeof f === 'string' ? f : f.frustration || ''}</li>`).join('')}
            </ul>
          </div>
        </div>
        
        <!-- Quotes -->
        ${persona.quotes?.length ? `
          <div style="margin-top: 24px; padding: 20px; background: #f8f9ff; border-left: 4px solid #6172f3; border-radius: 0 12px 12px 0;">
            <h3 style="margin: 0 0 12px; font-size: 14px; color: #6172f3;">💬 In Their Words</h3>
            ${persona.quotes.map((q: any) => `<p style="margin: 0 0 8px; font-style: italic; color: #636466;">"${typeof q === 'string' ? q : q.quote || ''}"</p>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  private renderPersonaMarkdown(persona: any): string {
    let md = `# ${persona.name || 'User Persona'}\n\n`;
    md += `**${persona.occupation || 'User'}**`;
    if (persona.age) md += ` | ${persona.age} years old`;
    if (persona.location) md += ` | ${persona.location}`;
    md += '\n\n';
    
    if (persona.bio) md += `${persona.bio}\n\n`;
    
    if (persona.goals?.length) {
      md += '## 🎯 Goals\n\n';
      persona.goals.forEach((g: any) => {
        md += `- ${typeof g === 'string' ? g : g.goal || ''}\n`;
      });
      md += '\n';
    }
    
    if (persona.frustrations?.length) {
      md += '## 😤 Frustrations\n\n';
      persona.frustrations.forEach((f: any) => {
        md += `- ${typeof f === 'string' ? f : f.frustration || ''}\n`;
      });
      md += '\n';
    }
    
    return md;
  }
}

/**
 * Main Visualization Engine
 */
export class VisualizationEngine {
  private rendererChains: Map<DeliverableType, RendererChain> = new Map();
  private static instance: VisualizationEngine;

  private constructor() {
    this.registerDefaultRenderers();
  }

  /**
   * Get singleton instance
   */
  static getInstance(): VisualizationEngine {
    if (!VisualizationEngine.instance) {
      VisualizationEngine.instance = new VisualizationEngine();
    }
    return VisualizationEngine.instance;
  }

  /**
   * Register default renderer chains
   */
  private registerDefaultRenderers(): void {
    // Journey Map: Professional → Standard → Minimal
    this.rendererChains.set('journey_map', new RendererChain([
      new ProfessionalJourneyMapRenderer(),
      new StandardJourneyMapRenderer(),
      new MinimalJourneyMapRenderer(),
    ]));

    // Interview: Report → Simple
    this.rendererChains.set('user_interview', new RendererChain([
      new InterviewReportRenderer(),
    ]));

    // Persona: Card
    this.rendererChains.set('persona', new RendererChain([
      new PersonaCardRenderer(),
    ]));

    logger.info('🎨 VisualizationEngine initialized', {
      registeredTypes: Array.from(this.rendererChains.keys()),
    });
  }

  /**
   * Render a deliverable
   */
  async render(type: DeliverableType, data: any): Promise<RenderResult> {
    const chain = this.rendererChains.get(type);
    
    if (!chain) {
      logger.warn(`No renderer chain for type: ${type}, using generic render`);
      return this.genericRender(data);
    }

    const startTime = Date.now();
    const result = await chain.render(data);
    
    logger.info('📸 Deliverable rendered', {
      type,
      renderer: result.rendererUsed,
      fallbacks: result.fallbackCount,
      isComplete: result.isComplete,
      renderTimeMs: Date.now() - startTime,
    });

    return result;
  }

  /**
   * Generic render for unsupported types
   */
  private genericRender(data: any): RenderResult {
    return {
      formats: {
        json: data,
        markdown: '```json\n' + JSON.stringify(data, null, 2) + '\n```',
      },
      rendererUsed: 'GenericRenderer',
      fallbackCount: 0,
      isComplete: false,
    };
  }

  /**
   * Register a custom renderer chain
   */
  registerChain(type: DeliverableType, renderers: IRenderer[]): void {
    this.rendererChains.set(type, new RendererChain(renderers));
  }
}

// Export singleton
export const visualizationEngine = VisualizationEngine.getInstance();
