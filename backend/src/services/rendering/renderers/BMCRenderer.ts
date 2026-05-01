/**
 * BMCRenderer - Renders Business Model Canvas (BMC)
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { DeliverableType } from '../../../models/Deliverable';
import { BaseRenderer, RenderOptions, RenderedOutput, BMCData } from '../types';
import { COLORS, TYPOGRAPHY, SPACING, BORDERS, SHADOWS } from '../../../styles/tokens';

export class BMCRenderer extends BaseRenderer<BMCData> {
  readonly name = 'BMCRenderer';
  
  readonly supportedTypes: DeliverableType[] = ['business_model_canvas'];
  
  readonly supportedFormats: (keyof RenderedOutput)[] = ['html', 'markdown', 'json'];

  async render(data: BMCData, options: RenderOptions = {}): Promise<RenderedOutput> {
    const includeStyles = options.includeStyles !== false;
    
    return {
      html: this.renderHTML(data, includeStyles),
      markdown: this.renderMarkdown(data),
      json: data,
    };
  }

  validate(data: any): true | string {
    if (!data) return 'BMC data is required';
    if (!data.title) return 'BMC title is required';
    
    const requiredBlocks = [
      'keyPartners', 'keyActivities', 'keyResources', 
      'valuePropositions', 'customerRelationships', 'channels', 
      'customerSegments', 'costStructure', 'revenueStreams'
    ];
    
    for (const block of requiredBlocks) {
      if (!data[block] || !Array.isArray(data[block].items)) {
        return `Required block missing or invalid: ${block}`;
      }
    }
    
    return true;
  }

  private renderHTML(data: BMCData, includeStyles: boolean): string {
    const styleBlock = includeStyles ? this.getStyles() : '';
    
    return `
      ${styleBlock}
      <div class="bmc-wrapper">
        <header class="bmc-header">
          <h1>Business Model Canvas</h1>
          <div class="bmc-title">${this.escapeHtml(data.title)}</div>
          ${data.description ? `<p class="bmc-desc">${this.escapeHtml(data.description)}</p>` : ''}
        </header>

        <div class="bmc-container">
          <!-- Main Blocks -->
          <div class="bmc-block bmc-partners">
             <div class="block-header"><span class="icon">🤝</span><h3>Key Partners</h3></div>
             <div class="block-content">${this.formatList(data.keyPartners.items)}</div>
          </div>
          
          <div class="bmc-column-group">
            <div class="bmc-block bmc-activities">
              <div class="block-header"><span class="icon">⚡</span><h3>Key Activities</h3></div>
              <div class="block-content">${this.formatList(data.keyActivities.items)}</div>
            </div>
            <div class="bmc-block bmc-resources">
              <div class="block-header"><span class="icon">💎</span><h3>Key Resources</h3></div>
              <div class="block-content">${this.formatList(data.keyResources.items)}</div>
            </div>
          </div>
          
          <div class="bmc-block bmc-proposition">
             <div class="block-header"><span class="icon">🎁</span><h3>Value Propositions</h3></div>
             <div class="block-content">${this.formatList(data.valuePropositions.items)}</div>
          </div>
          
          <div class="bmc-column-group">
            <div class="bmc-block bmc-relationships">
              <div class="block-header"><span class="icon">❤️</span><h3>Customer Relationships</h3></div>
              <div class="block-content">${this.formatList(data.customerRelationships.items)}</div>
            </div>
            <div class="bmc-block bmc-channels">
              <div class="block-header"><span class="icon">🚚</span><h3>Channels</h3></div>
              <div class="block-content">${this.formatList(data.channels.items)}</div>
            </div>
          </div>
          
          <div class="bmc-block bmc-segments">
             <div class="block-header"><span class="icon">👥</span><h3>Customer Segments</h3></div>
             <div class="block-content">${this.formatList(data.customerSegments.items)}</div>
          </div>

          <!-- Bottom Blocks -->
          <div class="bmc-footer-group">
            <div class="bmc-block bmc-costs">
               <div class="block-header"><span class="icon">💸</span><h3>Cost Structure</h3></div>
               <div class="block-content">${this.formatList(data.costStructure.items)}</div>
            </div>
            <div class="bmc-block bmc-revenue">
               <div class="block-header"><span class="icon">💰</span><h3>Revenue Streams</h3></div>
               <div class="block-content">${this.formatList(data.revenueStreams.items)}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private getStyles(): string {
    return `
      <style>
        .bmc-wrapper {
          font-family: ${TYPOGRAPHY.fontFamily.sans};
          padding: ${SPACING[8]};
          background: #f8fafc;
          border-radius: ${BORDERS.radius['3xl']};
          margin: 0 auto;
        }
        
        .bmc-header { 
          text-align: center; 
          margin-bottom: ${SPACING[8]}; 
        }
        
        .bmc-header h1 { 
          color: ${COLORS.neutral[500]}; 
          font-size: ${TYPOGRAPHY.fontSize.sm};
          text-transform: uppercase;
          letter-spacing: 0.1em;
          margin: 0 0 ${SPACING[2]} 0;
        }
        
        .bmc-title {
          font-size: ${TYPOGRAPHY.fontSize['3xl']};
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
          color: ${COLORS.neutral[900]};
          margin-bottom: ${SPACING[2]};
        }
        
        .bmc-desc {
          color: ${COLORS.neutral[500]};
          max-width: 600px;
          margin: 0 auto;
        }
        
        .bmc-container {
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          grid-template-rows: auto auto;
          gap: 2px;
          background: #e2e8f0;
          border: 2px solid #e2e8f0;
          box-shadow: ${SHADOWS.xl};
          border-radius: ${BORDERS.radius.lg};
          overflow: hidden;
        }
        
        .bmc-block {
          background: white;
          padding: ${SPACING[4]};
          display: flex;
          flex-direction: column;
        }
        
        .block-header {
          display: flex;
          align-items: center;
          gap: ${SPACING[2]};
          margin-bottom: ${SPACING[3]};
          border-bottom: 2px solid #f1f5f9;
          padding-bottom: ${SPACING[2]};
        }
        
        .block-header .icon { font-size: 18px; }
        
        .block-header h3 {
          font-size: 11px;
          text-transform: uppercase;
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
          color: ${COLORS.neutral[600]};
          margin: 0;
          letter-spacing: 0.025em;
        }
        
        .block-content { flex: 1; }
        
        .bmc-column-group {
          display: flex;
          flex-direction: column;
          gap: 2px;
          background: #e2e8f0;
        }
        
        .bmc-footer-group {
          grid-column: 1 / span 5;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 2px;
          background: #e2e8f0;
        }
        
        /* Layout spans */
        .bmc-partners, .bmc-proposition, .bmc-segments { grid-row: 1; min-height: 400px; }
        .bmc-column-group { grid-row: 1; }
        
        .bmc-block ul { padding: 0; margin: 0; list-style: none; }
        .bmc-block li { 
          font-size: ${TYPOGRAPHY.fontSize.xs}; 
          margin-bottom: ${SPACING[2]}; 
          color: ${COLORS.neutral[800]};
          line-height: 1.4;
          position: relative;
          padding-left: ${SPACING[4]};
        }
        
        .bmc-block li::before {
          content: '•';
          position: absolute;
          left: 0;
          color: #cbd5e1;
        }

        .bmc-proposition { background-color: #f0f9ff; }
        .bmc-proposition .block-header { border-bottom-color: #e0f2fe; }

        @media (max-width: 1024px) {
          .bmc-container { display: flex; flex-direction: column; }
          .bmc-block { min-height: auto !important; border-bottom: 1px solid #f1f5f9; }
          .bmc-footer-group { display: block; }
        }
      </style>
    `;
  }

  private renderMarkdown(data: BMCData): string {
    return `
# Business Model Canvas: ${data.title}
${data.description || ''}

## Key Partners
${data.keyPartners.items.map(i => `- ${i}`).join('\n')}

## Key Activities
${data.keyActivities.items.map(i => `- ${i}`).join('\n')}

## Key Resources
${data.keyResources.items.map(i => `- ${i}`).join('\n')}

## Value Propositions
${data.valuePropositions.items.map(i => `- ${i}`).join('\n')}

## Customer Relationships
${data.customerRelationships.items.map(i => `- ${i}`).join('\n')}

## Channels
${data.channels.items.map(i => `- ${i}`).join('\n')}

## Customer Segments
${data.customerSegments.items.map(i => `- ${i}`).join('\n')}

## Cost Structure
${data.costStructure.items.map(i => `- ${i}`).join('\n')}

## Revenue Streams
${data.revenueStreams.items.map(i => `- ${i}`).join('\n')}
    `.trim();
  }
}
