/**
 * SWOTRenderer - Renders SWOT Analysis diagrams
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { DeliverableType } from '../../../models/Deliverable';
import { BaseRenderer, RenderOptions, RenderedOutput, SWOTData } from '../types';
import { COLORS, TEXT, TYPOGRAPHY, SPACING, BORDERS, SHADOWS } from '../../../styles/tokens';

export class SWOTRenderer extends BaseRenderer<SWOTData> {
  readonly name = 'SWOTRenderer';
  
  readonly supportedTypes: DeliverableType[] = ['swot_analysis'];
  
  readonly supportedFormats: (keyof RenderedOutput)[] = ['html', 'markdown', 'json'];

  async render(data: SWOTData, options: RenderOptions = {}): Promise<RenderedOutput> {
    const includeStyles = options.includeStyles !== false;
    
    return {
      html: this.renderHTML(data, includeStyles),
      markdown: this.renderMarkdown(data),
      json: data,
    };
  }

  validate(data: any): true | string {
    if (!data) return 'SWOT data is required';
    if (!Array.isArray(data.strengths)) return 'Strengths must be an array';
    if (!Array.isArray(data.weaknesses)) return 'Weaknesses must be an array';
    if (!Array.isArray(data.opportunities)) return 'Opportunities must be an array';
    if (!Array.isArray(data.threats)) return 'Threats must be an array';
    return true;
  }

  private renderHTML(data: SWOTData, includeStyles: boolean): string {
    const styleBlock = includeStyles ? this.getStyles() : '';
    
    return `
      ${styleBlock}
      <div class="swot-container">
        <header class="swot-header">
          <h1>${this.escapeHtml(data.title || 'SWOT Analysis')}</h1>
          ${data.description ? `<p>${this.escapeHtml(data.description)}</p>` : ''}
        </header>
        
        <div class="swot-grid">
          <div class="swot-quadrant strengths">
            <div class="quadrant-header">
              <span class="icon">💪</span>
              <h2>Strengths</h2>
            </div>
            ${this.formatList(data.strengths)}
          </div>
          
          <div class="swot-quadrant weaknesses">
            <div class="quadrant-header">
              <span class="icon">⚠️</span>
              <h2>Weaknesses</h2>
            </div>
            ${this.formatList(data.weaknesses)}
          </div>
          
          <div class="swot-quadrant opportunities">
            <div class="quadrant-header">
              <span class="icon">🚀</span>
              <h2>Opportunities</h2>
            </div>
            ${this.formatList(data.opportunities)}
          </div>
          
          <div class="swot-quadrant threats">
            <div class="quadrant-header">
              <span class="icon">🔥</span>
              <h2>Threats</h2>
            </div>
            ${this.formatList(data.threats)}
          </div>
        </div>
      </div>
    `;
  }

  private getStyles(): string {
    return `
      <style>
        .swot-container {
          font-family: ${TYPOGRAPHY.fontFamily.sans};
          color: ${TEXT.primary};
          max-width: 1000px;
          margin: 0 auto;
          padding: ${SPACING[8]};
          background: white;
          border-radius: ${BORDERS.radius['2xl']};
        }
        
        .swot-header {
          text-align: center;
          margin-bottom: ${SPACING[8]};
        }
        
        .swot-header h1 {
          font-size: ${TYPOGRAPHY.fontSize['3xl']};
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
          margin: 0 0 ${SPACING[2]} 0;
          color: ${COLORS.neutral[900]};
        }
        
        .swot-header p {
          font-size: ${TYPOGRAPHY.fontSize.lg};
          color: ${COLORS.neutral[500]};
          margin: 0;
        }
        
        .swot-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          grid-template-rows: auto auto;
          gap: ${SPACING[6]};
        }
        
        .swot-quadrant {
          padding: ${SPACING[6]};
          border-radius: ${BORDERS.radius.xl};
          min-height: 250px;
          box-shadow: ${SHADOWS.sm};
          transition: transform 0.2s ease, box-shadow 0.2s ease;
        }
        
        .swot-quadrant:hover {
          transform: translateY(-4px);
          box-shadow: ${SHADOWS.md};
        }
        
        .quadrant-header {
          display: flex;
          align-items: center;
          gap: ${SPACING[3]};
          margin-bottom: ${SPACING[4]};
          padding-bottom: ${SPACING[3]};
          border-bottom: 2px solid rgba(0,0,0,0.05);
        }
        
        .quadrant-header h2 {
          font-size: ${TYPOGRAPHY.fontSize.xl};
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
          margin: 0;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        
        .quadrant-header .icon {
          font-size: 24px;
        }
        
        .strengths { 
          background-color: ${COLORS.success[50]}; 
          border: 1px solid ${COLORS.success[200]}; 
        }
        .strengths h2 { color: ${COLORS.success[700]}; }
        
        .weaknesses { 
          background-color: ${COLORS.warning[50]}; 
          border: 1px solid ${COLORS.warning[200]}; 
        }
        .weaknesses h2 { color: ${COLORS.warning[700]}; }
        
        .opportunities { 
          background-color: ${COLORS.primary[50]}; 
          border: 1px solid ${COLORS.primary[200]}; 
        }
        .opportunities h2 { color: ${COLORS.primary[700]}; }
        
        .threats { 
          background-color: ${COLORS.error[50]}; 
          border: 1px solid ${COLORS.error[200]}; 
        }
        .threats h2 { color: ${COLORS.error[700]}; }
        
        .swot-quadrant ul {
          padding: 0;
          margin: 0;
          list-style: none;
        }
        
        .swot-quadrant li {
          margin-bottom: ${SPACING[3]};
          font-size: ${TYPOGRAPHY.fontSize.sm};
          line-height: ${TYPOGRAPHY.lineHeight.relaxed};
          position: relative;
          padding-left: ${SPACING[5]};
          color: ${COLORS.neutral[700]};
        }
        
        .swot-quadrant li::before {
          content: '•';
          position: absolute;
          left: 0;
          font-weight: bold;
        }
        
        .strengths li::before { color: ${COLORS.success[500]}; }
        .weaknesses li::before { color: ${COLORS.warning[500]}; }
        .opportunities li::before { color: ${COLORS.primary[500]}; }
        .threats li::before { color: ${COLORS.error[500]}; }

        @media (max-width: 640px) {
          .swot-grid {
            grid-template-columns: 1fr;
          }
        }
      </style>
    `;
  }

  private renderMarkdown(data: SWOTData): string {
    return `
# SWOT Analysis: ${data.title || 'Untitled'}
${data.description || ''}

## 💪 Strengths
${data.strengths.map(s => `- ${s}`).join('\n')}

## ⚠️ Weaknesses
${data.weaknesses.map(w => `- ${w}`).join('\n')}

## 🚀 Opportunities
${data.opportunities.map(o => `- ${o}`).join('\n')}

## 🔥 Threats
${data.threats.map(t => `- ${t}`).join('\n')}
    `.trim();
  }
}
