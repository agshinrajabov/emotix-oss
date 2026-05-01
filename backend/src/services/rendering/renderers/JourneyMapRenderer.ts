/**
 * JourneyMapRenderer - Renders journey maps, user flows, and mind maps
 * 
 * Handles:
 * - journey_map
 * - user_flow
 * - mind_map
 * - flowchart
 * - information_architecture
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { DeliverableType } from '../../../models/Deliverable';
import { BaseRenderer, RenderOptions, RenderedOutput, JourneyMapData } from '../types';
import { escapeHtml } from '../../../styles/cssBuilder';
import { COLORS, TEXT, TYPOGRAPHY, SPACING, BORDERS, SHADOWS } from '../../../styles/tokens';

export class JourneyMapRenderer extends BaseRenderer<JourneyMapData> {
  readonly name = 'JourneyMapRenderer';
  
  readonly supportedTypes: DeliverableType[] = [
    'journey_map',
    'user_flow',
    'mind_map',
    'flowchart',
    'information_architecture',
    'site_map',
  ];
  
  readonly supportedFormats: (keyof RenderedOutput)[] = ['html', 'svg', 'markdown', 'json'];

  async render(data: JourneyMapData, options: RenderOptions = {}): Promise<RenderedOutput> {
    const includeStyles = options.includeStyles !== false;
    
    return {
      html: this.renderHTML(data, includeStyles),
      svg: this.renderSVG(data),
      markdown: this.renderMarkdown(data),
      json: data,
    };
  }

  validate(data: any): true | string {
    if (!data) return 'Journey map data is required';
    if (!data.stages || !Array.isArray(data.stages)) {
      return 'Stages array is required';
    }
    return true;
  }

  // ===========================================================================
  // HTML RENDERING
  // ===========================================================================

  private renderHTML(data: JourneyMapData, includeStyles: boolean): string {
    const styleBlock = includeStyles ? this.getStyles() : '';
    
    return `
      ${styleBlock}
      <div class="journey-map">
        ${this.renderHeader(data)}
        ${this.renderTimeline(data)}
        ${this.renderStagesGrid(data)}
      </div>
    `;
  }

  private getStyles(): string {
    return `
      <style>
        .journey-map {
          font-family: ${TYPOGRAPHY.fontFamily.sans};
          color: ${TEXT.primary};
          margin: 0 auto;
          padding: ${SPACING[8]};
          background: ${COLORS.neutral[0]};
        }

        .journey-header {
          text-align: center;
          margin-bottom: ${SPACING[10]};
        }

        .journey-header h1 {
          font-size: ${TYPOGRAPHY.fontSize['3xl']};
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
          color: ${TEXT.primary};
          margin-bottom: ${SPACING[2]};
        }

        .journey-header .persona-badge {
          display: inline-block;
          background: ${COLORS.success[100]};
          color: ${COLORS.success[700]};
          padding: ${SPACING[1]} ${SPACING[4]};
          border-radius: ${BORDERS.radius.full};
          font-size: ${TYPOGRAPHY.fontSize.sm};
          font-weight: ${TYPOGRAPHY.fontWeight.medium};
        }

        .journey-timeline {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: ${SPACING[8]};
          padding: ${SPACING[4]} 0;
          border-bottom: 2px solid ${COLORS.neutral[200]};
          position: relative;
        }

        .journey-timeline::before {
          content: '';
          position: absolute;
          top: 50%;
          left: 0;
          right: 0;
          height: 4px;
          background: linear-gradient(90deg, ${COLORS.success[500]}, ${COLORS.primary[500]}, ${COLORS.violet[500]});
          border-radius: ${BORDERS.radius.full};
          z-index: 0;
        }

        .timeline-stage {
          position: relative;
          z-index: 1;
          background: ${COLORS.neutral[0]};
          padding: ${SPACING[2]} ${SPACING[4]};
          border-radius: ${BORDERS.radius.lg};
          font-size: ${TYPOGRAPHY.fontSize.sm};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          color: ${TEXT.primary};
          box-shadow: ${SHADOWS.sm};
          border: 2px solid ${COLORS.primary[500]};
        }

        .stages-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
          gap: ${SPACING[6]};
        }

        .stage-card {
          background: ${COLORS.neutral[0]};
          border: 1px solid ${COLORS.neutral[200]};
          border-radius: ${BORDERS.radius.xl};
          padding: ${SPACING[6]};
          transition: all 0.2s ease;
        }

        .stage-card:hover {
          box-shadow: ${SHADOWS.lg};
          transform: translateY(-4px);
        }

        .stage-card h3 {
          font-size: ${TYPOGRAPHY.fontSize.lg};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          color: ${TEXT.primary};
          margin-bottom: ${SPACING[3]};
          padding-bottom: ${SPACING[2]};
          border-bottom: 2px solid ${COLORS.primary[500]};
        }

        .stage-card .description {
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${TEXT.secondary};
          margin-bottom: ${SPACING[4]};
          line-height: ${TYPOGRAPHY.lineHeight.relaxed};
        }

        .stage-section {
          margin-bottom: ${SPACING[4]};
        }

        .stage-section h4 {
          font-size: ${TYPOGRAPHY.fontSize.xs};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          color: ${TEXT.tertiary};
          text-transform: uppercase;
          letter-spacing: 0.05em;
          margin-bottom: ${SPACING[2]};
        }

        .touchpoints-list, .pain-points-list, .opportunities-list {
          list-style: none;
          padding: 0;
          margin: 0;
        }

        .touchpoints-list li {
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${TEXT.secondary};
          padding: ${SPACING[1]} 0;
          padding-left: ${SPACING[4]};
          position: relative;
        }

        .touchpoints-list li::before {
          content: '📍';
          position: absolute;
          left: 0;
        }

        .pain-points-list li {
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${COLORS.error[600]};
          padding: ${SPACING[1]} 0;
          padding-left: ${SPACING[4]};
          position: relative;
        }

        .pain-points-list li::before {
          content: '⚠️';
          position: absolute;
          left: 0;
        }

        .opportunities-list li {
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${COLORS.success[600]};
          padding: ${SPACING[1]} 0;
          padding-left: ${SPACING[4]};
          position: relative;
        }

        .opportunities-list li::before {
          content: '💡';
          position: absolute;
          left: 0;
        }

        .emotion-meter {
          display: flex;
          align-items: center;
          gap: ${SPACING[2]};
          margin-top: ${SPACING[3]};
        }

        .emotion-bar {
          flex: 1;
          height: 8px;
          background: ${COLORS.neutral[200]};
          border-radius: ${BORDERS.radius.full};
          overflow: hidden;
        }

        .emotion-fill {
          height: 100%;
          border-radius: ${BORDERS.radius.full};
          transition: width 0.3s ease;
        }

        .emotion-fill.positive { background: ${COLORS.success[500]}; }
        .emotion-fill.neutral { background: ${COLORS.warning[500]}; }
        .emotion-fill.negative { background: ${COLORS.error[500]}; }

        .emotion-label {
          font-size: ${TYPOGRAPHY.fontSize.xs};
          color: ${TEXT.tertiary};
          min-width: 60px;
        }
      </style>
    `;
  }

  private renderHeader(data: JourneyMapData): string {
    return `
      <header class="journey-header">
        <h1>${escapeHtml(data.title || 'Customer Journey Map')}</h1>
        ${data.persona ? `<span class="persona-badge">👤 ${escapeHtml(data.persona)}</span>` : ''}
      </header>
    `;
  }

  private renderTimeline(data: JourneyMapData): string {
    if (!data.stages || data.stages.length === 0) return '';
    
    return `
      <div class="journey-timeline">
        ${data.stages.map(stage => `
          <div class="timeline-stage">${escapeHtml(stage.name)}</div>
        `).join('')}
      </div>
    `;
  }

  private renderStagesGrid(data: JourneyMapData): string {
    if (!data.stages || data.stages.length === 0) return '';
    
    return `
      <div class="stages-grid">
        ${data.stages.map(stage => this.renderStageCard(stage)).join('')}
      </div>
    `;
  }

  private renderStageCard(stage: JourneyMapData['stages'][0]): string {
    const emotionPercent = stage.emotions !== undefined 
      ? Math.round((stage.emotions + 1) / 2 * 100) 
      : 50;
    const emotionClass = stage.emotions !== undefined
      ? (stage.emotions > 0.3 ? 'positive' : stage.emotions < -0.3 ? 'negative' : 'neutral')
      : 'neutral';

    return `
      <div class="stage-card">
        <h3>${escapeHtml(stage.name)}</h3>
        ${stage.description ? `<p class="description">${escapeHtml(stage.description)}</p>` : ''}
        
        ${stage.touchpoints && stage.touchpoints.length > 0 ? `
          <div class="stage-section">
            <h4>Touchpoints</h4>
            <ul class="touchpoints-list">
              ${stage.touchpoints.map(t => `<li>${escapeHtml(t)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}
        
        ${stage.painPoints && stage.painPoints.length > 0 ? `
          <div class="stage-section">
            <h4>Pain Points</h4>
            <ul class="pain-points-list">
              ${stage.painPoints.map(p => `<li>${escapeHtml(p)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}
        
        ${stage.opportunities && stage.opportunities.length > 0 ? `
          <div class="stage-section">
            <h4>Opportunities</h4>
            <ul class="opportunities-list">
              ${stage.opportunities.map(o => `<li>${escapeHtml(o)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}
        
        <div class="emotion-meter">
          <span class="emotion-label">Emotion</span>
          <div class="emotion-bar">
            <div class="emotion-fill ${emotionClass}" style="width: ${emotionPercent}%"></div>
          </div>
        </div>
      </div>
    `;
  }

  // ===========================================================================
  // SVG RENDERING
  // ===========================================================================

  private renderSVG(data: JourneyMapData): string {
    const stageCount = data.stages?.length || 0;
    const width = Math.max(800, stageCount * 200);
    const height = 400;
    const stageWidth = width / (stageCount || 1);

    return `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
        <defs>
          <linearGradient id="emotionGradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" style="stop-color:${COLORS.error[500]}" />
            <stop offset="50%" style="stop-color:${COLORS.warning[500]}" />
            <stop offset="100%" style="stop-color:${COLORS.success[500]}" />
          </linearGradient>
        </defs>
        
        <!-- Background -->
        <rect width="${width}" height="${height}" fill="${COLORS.neutral[50]}" rx="12"/>
        
        <!-- Title -->
        <text x="${width/2}" y="40" text-anchor="middle" font-family="Inter, sans-serif" font-size="24" font-weight="600" fill="${TEXT.primary}">
          ${escapeHtml(data.title || 'Journey Map')}
        </text>
        
        <!-- Emotion Line -->
        <path d="M 50 200 ${data.stages?.map((s, i) => {
          const x = 50 + (i + 0.5) * stageWidth;
          const y = 200 - (s.emotions || 0) * 80;
          return `L ${x} ${y}`;
        }).join(' ') || ''} L ${width - 50} 200" 
          stroke="url(#emotionGradient)" stroke-width="4" fill="none" stroke-linecap="round"/>
        
        <!-- Stage Labels -->
        ${data.stages?.map((stage, i) => {
          const x = 50 + (i + 0.5) * stageWidth;
          return `
            <g transform="translate(${x}, 320)">
              <rect x="-60" y="-15" width="120" height="30" rx="6" fill="${COLORS.primary[500]}"/>
              <text x="0" y="5" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" font-weight="500" fill="white">
                ${escapeHtml(stage.name.substring(0, 15))}
              </text>
            </g>
          `;
        }).join('') || ''}
        
        <!-- Emotion Points -->
        ${data.stages?.map((stage, i) => {
          const x = 50 + (i + 0.5) * stageWidth;
          const y = 200 - (stage.emotions || 0) * 80;
          const color = (stage.emotions || 0) > 0.3 ? COLORS.success[500] : (stage.emotions || 0) < -0.3 ? COLORS.error[500] : COLORS.warning[500];
          return `
            <circle cx="${x}" cy="${y}" r="8" fill="${color}" stroke="white" stroke-width="2"/>
          `;
        }).join('') || ''}
      </svg>
    `;
  }

  // ===========================================================================
  // MARKDOWN RENDERING
  // ===========================================================================

  private renderMarkdown(data: JourneyMapData): string {
    const sections: string[] = [];

    sections.push(`# ${data.title || 'Customer Journey Map'}`);
    
    if (data.persona) {
      sections.push(`**Persona:** ${data.persona}`);
    }

    if (data.stages && data.stages.length > 0) {
      const stagesSections = data.stages.map(stage => {
        let stageContent = `## ${stage.name}\n\n`;
        if (stage.description) stageContent += `${stage.description}\n\n`;
        
        if (stage.touchpoints?.length) {
          stageContent += `### Touchpoints\n${stage.touchpoints.map(t => `- 📍 ${t}`).join('\n')}\n\n`;
        }
        if (stage.painPoints?.length) {
          stageContent += `### Pain Points\n${stage.painPoints.map(p => `- ⚠️ ${p}`).join('\n')}\n\n`;
        }
        if (stage.opportunities?.length) {
          stageContent += `### Opportunities\n${stage.opportunities.map(o => `- 💡 ${o}`).join('\n')}\n\n`;
        }
        
        return stageContent;
      });
      
      sections.push(stagesSections.join('\n---\n\n'));
    }

    return sections.join('\n\n');
  }
}
