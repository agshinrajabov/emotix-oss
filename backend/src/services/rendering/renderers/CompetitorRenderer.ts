/**
 * CompetitorRenderer - Renders competitor analysis and comparison matrices
 * 
 * Handles:
 * - competitor_analysis
 * - comparison_matrix
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { DeliverableType } from '../../../models/Deliverable';
import { BaseRenderer, RenderOptions, RenderedOutput, CompetitorData } from '../types';
import { escapeHtml, parseInlineMarkdown } from '../../../styles/cssBuilder';
import { COLORS, TEXT, TYPOGRAPHY, SPACING, BORDERS, SHADOWS } from '../../../styles/tokens';

export class CompetitorRenderer extends BaseRenderer<CompetitorData> {
  readonly name = 'CompetitorRenderer';
  
  readonly supportedTypes: DeliverableType[] = [
    'competitor_analysis',
  ];
  
  readonly supportedFormats: (keyof RenderedOutput)[] = ['html', 'markdown', 'json'];

  async render(data: CompetitorData, options: RenderOptions = {}): Promise<RenderedOutput> {
    const includeStyles = options.includeStyles !== false;
    
    return {
      html: this.renderHTML(data, includeStyles),
      markdown: this.renderMarkdown(data),
      json: data,
    };
  }

  validate(data: any): true | string {
    if (!data) return 'Competitor data is required';
    if (!data.competitors || !Array.isArray(data.competitors)) {
      return 'Competitors array is required';
    }
    return true;
  }

  // ===========================================================================
  // HTML RENDERING
  // ===========================================================================

  private renderHTML(data: CompetitorData, includeStyles: boolean): string {
    const styleBlock = includeStyles ? this.getStyles() : '';
    
    return `
      ${styleBlock}
      <div class="competitor-report">
        ${this.renderHeader(data)}
        ${this.renderCompetitorGrid(data)}
        ${this.renderSWOT(data)}
        ${this.renderRecommendations(data)}
      </div>
    `;
  }

  private getStyles(): string {
    return `
      <style>
        .competitor-report {
          font-family: ${TYPOGRAPHY.fontFamily.sans};
          color: ${TEXT.primary};
          max-width: 1100px;
          margin: 0 auto;
          padding: ${SPACING[8]};
          background: ${COLORS.neutral[0]};
        }

        .competitor-header {
          background: linear-gradient(135deg, ${COLORS.violet[500]}, ${COLORS.pink[500]});
          color: ${COLORS.neutral[0]};
          padding: ${SPACING[10]};
          border-radius: ${BORDERS.radius['2xl']};
          margin-bottom: ${SPACING[8]};
          text-align: center;
        }

        .competitor-header .badge {
          display: inline-block;
          background: rgba(255, 255, 255, 0.2);
          padding: ${SPACING[1]} ${SPACING[4]};
          border-radius: ${BORDERS.radius.full};
          font-size: ${TYPOGRAPHY.fontSize.xs};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          text-transform: uppercase;
          margin-bottom: ${SPACING[4]};
        }

        .competitor-header h1 {
          font-size: ${TYPOGRAPHY.fontSize['3xl']};
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
          margin: 0;
        }

        .competitor-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
          gap: ${SPACING[6]};
          margin-bottom: ${SPACING[10]};
        }

        .competitor-card {
          background: ${COLORS.neutral[0]};
          border: 1px solid ${COLORS.neutral[200]};
          border-radius: ${BORDERS.radius.xl};
          padding: ${SPACING[6]};
          transition: all 0.2s ease;
        }

        .competitor-card:hover {
          box-shadow: ${SHADOWS.lg};
          transform: translateY(-4px);
        }

        .competitor-card h3 {
          font-size: ${TYPOGRAPHY.fontSize.xl};
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
          color: ${TEXT.primary};
          margin-bottom: ${SPACING[2]};
        }

        .competitor-card .description {
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${TEXT.secondary};
          margin-bottom: ${SPACING[4]};
          line-height: ${TYPOGRAPHY.lineHeight.relaxed};
        }

        .competitor-card .market-position {
          display: inline-block;
          background: ${COLORS.primary[100]};
          color: ${COLORS.primary[700]};
          padding: ${SPACING[1]} ${SPACING[3]};
          border-radius: ${BORDERS.radius.full};
          font-size: ${TYPOGRAPHY.fontSize.xs};
          font-weight: ${TYPOGRAPHY.fontWeight.medium};
          margin-bottom: ${SPACING[4]};
        }

        .competitor-section {
          margin-bottom: ${SPACING[4]};
        }

        .competitor-section h4 {
          font-size: ${TYPOGRAPHY.fontSize.sm};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          color: ${TEXT.tertiary};
          text-transform: uppercase;
          letter-spacing: 0.03em;
          margin-bottom: ${SPACING[2]};
          display: flex;
          align-items: center;
          gap: ${SPACING[2]};
        }

        .strengths-list, .weaknesses-list {
          list-style: none;
          padding: 0;
          margin: 0;
        }

        .strengths-list li {
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${COLORS.success[700]};
          padding: ${SPACING[1]} 0;
          padding-left: ${SPACING[5]};
          position: relative;
        }

        .strengths-list li::before {
          content: '✓';
          position: absolute;
          left: 0;
          color: ${COLORS.success[500]};
          font-weight: bold;
        }

        .weaknesses-list li {
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${COLORS.error[700]};
          padding: ${SPACING[1]} 0;
          padding-left: ${SPACING[5]};
          position: relative;
        }

        .weaknesses-list li::before {
          content: '✗';
          position: absolute;
          left: 0;
          color: ${COLORS.error[500]};
          font-weight: bold;
        }

        .swot-section {
          margin-bottom: ${SPACING[10]};
        }

        .swot-section h2 {
          font-size: ${TYPOGRAPHY.fontSize.xl};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          margin-bottom: ${SPACING[6]};
          color: ${TEXT.primary};
        }

        .swot-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: ${SPACING[4]};
        }

        .swot-card {
          padding: ${SPACING[5]};
          border-radius: ${BORDERS.radius.lg};
        }

        .swot-card.opportunities {
          background: ${COLORS.success[50]};
          border: 1px solid ${COLORS.success[200]};
        }

        .swot-card.threats {
          background: ${COLORS.error[50]};
          border: 1px solid ${COLORS.error[200]};
        }

        .swot-card h3 {
          font-size: ${TYPOGRAPHY.fontSize.md};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          margin-bottom: ${SPACING[3]};
        }

        .swot-card.opportunities h3 { color: ${COLORS.success[700]}; }
        .swot-card.threats h3 { color: ${COLORS.error[700]}; }

        .swot-card ul {
          list-style: none;
          padding: 0;
          margin: 0;
        }

        .swot-card li {
          font-size: ${TYPOGRAPHY.fontSize.sm};
          padding: ${SPACING[2]} 0;
          border-bottom: 1px solid rgba(0,0,0,0.05);
        }

        .swot-card li:last-child { border-bottom: none; }

        .recommendations-section h2 {
          font-size: ${TYPOGRAPHY.fontSize.xl};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          margin-bottom: ${SPACING[6]};
          color: ${TEXT.primary};
        }

        .recommendations-list {
          list-style: none;
          padding: 0;
        }

        .recommendations-list li {
          display: flex;
          align-items: flex-start;
          gap: ${SPACING[4]};
          padding: ${SPACING[4]};
          background: ${COLORS.primary[50]};
          border-radius: ${BORDERS.radius.lg};
          margin-bottom: ${SPACING[3]};
          font-size: ${TYPOGRAPHY.fontSize.sm};
          line-height: ${TYPOGRAPHY.lineHeight.relaxed};
        }

        .recommendations-list li::before {
          content: '→';
          color: ${COLORS.primary[600]};
          font-size: ${TYPOGRAPHY.fontSize.lg};
          font-weight: bold;
          flex-shrink: 0;
        }
      </style>
    `;
  }

  private renderHeader(data: CompetitorData): string {
    return `
      <header class="competitor-header">
        <span class="badge">Competitive Analysis</span>
        <h1>${escapeHtml(data.title || 'Competitive Landscape')}</h1>
      </header>
    `;
  }

  private renderCompetitorGrid(data: CompetitorData): string {
    if (!data.competitors || data.competitors.length === 0) return '';
    
    return `
      <div class="competitor-grid">
        ${data.competitors.map(comp => this.renderCompetitorCard(comp)).join('')}
      </div>
    `;
  }

  private renderCompetitorCard(competitor: CompetitorData['competitors'][0]): string {
    const marketParts = [
      competitor.marketData?.foundedYear ? `Founded ${competitor.marketData.foundedYear}` : '',
      competitor.marketData?.fundingRaised ? `Funding: ${competitor.marketData.fundingRaised}` : '',
      competitor.marketData?.monthlyUsers ? `${competitor.marketData.monthlyUsers} users` : '',
    ].filter(Boolean);

    return `
      <div class="competitor-card">
        <h3>${escapeHtml(competitor.name)}</h3>
        ${competitor.marketPosition ? `<span class="market-position">${escapeHtml(competitor.marketPosition)}</span>` : ''}
        ${competitor.description ? `<p class="description">${parseInlineMarkdown(escapeHtml(competitor.description))}</p>` : ''}
        ${competitor.website ? `<p class="description"><a href="${escapeHtml(competitor.website)}" target="_blank" rel="noopener noreferrer">🔗 ${escapeHtml(competitor.website)}</a></p>` : ''}
        ${competitor.pricing ? `<p class="description"><strong>Pricing:</strong> ${escapeHtml(competitor.pricing)}</p>` : ''}
        ${marketParts.length > 0 ? `<p class="description" style="color:${TEXT.secondary};font-size:${TYPOGRAPHY.fontSize.sm};">${marketParts.map(p => escapeHtml(p)).join(' · ')}</p>` : ''}

        ${competitor.keyFeatures && competitor.keyFeatures.length > 0 ? `
          <div class="competitor-section">
            <h4>✨ Key Features</h4>
            <ul class="strengths-list">
              ${competitor.keyFeatures.map(f => `<li>${escapeHtml(f)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}

        ${competitor.strengths && competitor.strengths.length > 0 ? `
          <div class="competitor-section">
            <h4>💪 Strengths</h4>
            <ul class="strengths-list">
              ${competitor.strengths.map(s => `<li>${escapeHtml(s)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}

        ${competitor.weaknesses && competitor.weaknesses.length > 0 ? `
          <div class="competitor-section">
            <h4>🎯 Weaknesses</h4>
            <ul class="weaknesses-list">
              ${competitor.weaknesses.map(w => `<li>${escapeHtml(w)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}
      </div>
    `;
  }

  private renderSWOT(data: CompetitorData): string {
    if ((!data.opportunities || data.opportunities.length === 0) && 
        (!data.threats || data.threats.length === 0)) {
      return '';
    }
    
    return `
      <section class="swot-section">
        <h2>Market Analysis</h2>
        <div class="swot-grid">
          ${data.opportunities && data.opportunities.length > 0 ? `
            <div class="swot-card opportunities">
              <h3>💡 Opportunities</h3>
              <ul>
                ${data.opportunities.map(o => `<li>${parseInlineMarkdown(escapeHtml(o))}</li>`).join('')}
              </ul>
            </div>
          ` : ''}
          
          ${data.threats && data.threats.length > 0 ? `
            <div class="swot-card threats">
              <h3>⚠️ Threats</h3>
              <ul>
                ${data.threats.map(t => `<li>${parseInlineMarkdown(escapeHtml(t))}</li>`).join('')}
              </ul>
            </div>
          ` : ''}
        </div>
      </section>
    `;
  }

  private renderRecommendations(data: CompetitorData): string {
    if (!data.recommendations || data.recommendations.length === 0) return '';
    
    return `
      <section class="recommendations-section">
        <h2>Strategic Recommendations</h2>
        <ul class="recommendations-list">
          ${data.recommendations.map(r => `<li>${parseInlineMarkdown(escapeHtml(r))}</li>`).join('')}
        </ul>
      </section>
    `;
  }

  // ===========================================================================
  // MARKDOWN RENDERING
  // ===========================================================================

  private renderMarkdown(data: CompetitorData): string {
    const sections: string[] = [];

    sections.push(`# ${data.title || 'Competitive Analysis'}`);

    if (data.competitors && data.competitors.length > 0) {
      sections.push('## Competitors\n');
      
      for (const comp of data.competitors) {
        let compSection = `### ${comp.name}\n`;
        if (comp.marketPosition) compSection += `**Position:** ${comp.marketPosition}\n\n`;
        if (comp.description) compSection += `${comp.description}\n\n`;
        if (comp.pricing) compSection += `**Pricing:** ${comp.pricing}\n\n`;
        
        if (comp.strengths?.length) {
          compSection += `**Strengths:**\n${comp.strengths.map(s => `- ✓ ${s}`).join('\n')}\n\n`;
        }
        if (comp.weaknesses?.length) {
          compSection += `**Weaknesses:**\n${comp.weaknesses.map(w => `- ✗ ${w}`).join('\n')}\n\n`;
        }
        
        sections.push(compSection);
      }
    }

    if (data.opportunities?.length) {
      sections.push(`## Opportunities\n\n${data.opportunities.map(o => `- 💡 ${o}`).join('\n')}`);
    }

    if (data.threats?.length) {
      sections.push(`## Threats\n\n${data.threats.map(t => `- ⚠️ ${t}`).join('\n')}`);
    }

    if (data.recommendations?.length) {
      sections.push(`## Recommendations\n\n${data.recommendations.map((r, i) => `${i + 1}. ${r}`).join('\n')}`);
    }

    return sections.join('\n\n---\n\n');
  }
}
