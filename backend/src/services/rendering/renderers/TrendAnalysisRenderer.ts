/**
 * TrendAnalysisRenderer - Renders trend forecasts and strategic vision data
 * 
 * Handles:
 * - trend_analysis
 * - strategic_vision
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { DeliverableType } from '../../../models/Deliverable';
import { BaseRenderer, RenderOptions, RenderedOutput, TrendAnalysisData } from '../types';
import { escapeHtml, parseInlineMarkdown } from '../../../styles/cssBuilder';
import { COLORS, TEXT, TYPOGRAPHY, SPACING, BORDERS, SHADOWS } from '../../../styles/tokens';

export class TrendAnalysisRenderer extends BaseRenderer<TrendAnalysisData> {
  readonly name = 'TrendAnalysisRenderer';
  
  readonly supportedTypes: DeliverableType[] = [
    'trend_analysis',
    'strategic_vision',
  ];
  
  readonly supportedFormats: (keyof RenderedOutput)[] = ['html', 'markdown', 'json'];

  async render(data: TrendAnalysisData, options: RenderOptions = {}): Promise<RenderedOutput> {
    const includeStyles = options.includeStyles !== false;
    
    return {
      html: this.renderHTML(data, includeStyles),
      markdown: this.renderMarkdown(data),
      json: data,
    };
  }

  validate(data: any): true | string {
    if (!data) return 'Trend analysis data is required';
    if (!data.trends || !Array.isArray(data.trends)) {
      return 'Trends array is required';
    }
    return true;
  }

  // ===========================================================================
  // HTML RENDERING
  // ===========================================================================

  private renderHTML(data: TrendAnalysisData, includeStyles: boolean): string {
    const styleBlock = includeStyles ? this.getStyles() : '';
    
    return `
      ${styleBlock}
      <div class="trend-report">
        ${this.renderHeader(data)}
        ${this.renderSummary(data)}
        ${this.renderTrends(data)}
        ${this.renderWildcards(data)}
      </div>
    `;
  }

  private getStyles(): string {
    return `
      <style>
        .trend-report {
          font-family: ${TYPOGRAPHY.fontFamily.sans};
          color: ${TEXT.primary};
          max-width: 1000px;
          margin: 0 auto;
          padding: ${SPACING[8]};
          background: ${COLORS.neutral[0]};
        }

        .trend-header {
          background: linear-gradient(135deg, ${COLORS.violet[600]}, ${COLORS.pink[500]});
          color: ${COLORS.neutral[0]};
          padding: ${SPACING[10]};
          border-radius: ${BORDERS.radius['2xl']};
          margin-bottom: ${SPACING[8]};
        }

        .trend-header h1 {
          font-size: ${TYPOGRAPHY.fontSize['3xl']};
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
          margin-bottom: ${SPACING[2]};
        }

        .trend-header .badge {
          display: inline-block;
          background: rgba(255, 255, 255, 0.2);
          color: ${COLORS.neutral[0]};
          padding: ${SPACING[1]} ${SPACING[4]};
          border-radius: ${BORDERS.radius.full};
          font-size: ${TYPOGRAPHY.fontSize.xs};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          text-transform: uppercase;
          letter-spacing: 0.05em;
          margin-bottom: ${SPACING[4]};
        }

        .trend-meta {
          display: flex;
          gap: ${SPACING[6]};
          margin-top: ${SPACING[4]};
          font-size: ${TYPOGRAPHY.fontSize.sm};
          opacity: 0.9;
        }

        .trend-summary {
          font-size: ${TYPOGRAPHY.fontSize.lg};
          line-height: ${TYPOGRAPHY.lineHeight.relaxed};
          color: ${TEXT.secondary};
          margin-bottom: ${SPACING[8]};
          padding: ${SPACING[6]};
          background: ${COLORS.neutral[50]};
          border-radius: ${BORDERS.radius.lg};
          border-left: 4px solid ${COLORS.violet[500]};
        }

        .trends-section h2 {
          font-size: ${TYPOGRAPHY.fontSize.xl};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          margin-bottom: ${SPACING[6]};
          color: ${TEXT.primary};
        }

        .trend-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
          gap: ${SPACING[6]};
          margin-bottom: ${SPACING[8]};
        }

        .trend-card {
          background: ${COLORS.neutral[0]};
          border: 1px solid ${COLORS.neutral[200]};
          border-radius: ${BORDERS.radius.xl};
          padding: ${SPACING[6]};
          transition: all 0.2s ease;
        }

        .trend-card:hover {
          box-shadow: ${SHADOWS.lg};
          transform: translateY(-4px);
        }

        .trend-card .impact-badge {
          display: inline-block;
          padding: ${SPACING[1]} ${SPACING[3]};
          border-radius: ${BORDERS.radius.full};
          font-size: ${TYPOGRAPHY.fontSize.xs};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          margin-bottom: ${SPACING[3]};
        }

        .trend-card .impact-badge.high {
          background: ${COLORS.error[100]};
          color: ${COLORS.error[700]};
        }

        .trend-card .impact-badge.medium {
          background: ${COLORS.warning[100]};
          color: ${COLORS.warning[700]};
        }

        .trend-card .impact-badge.low {
          background: ${COLORS.success[100]};
          color: ${COLORS.success[700]};
        }

        .trend-card h3 {
          font-size: ${TYPOGRAPHY.fontSize.lg};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          color: ${TEXT.primary};
          margin-bottom: ${SPACING[3]};
        }

        .trend-card p {
          font-size: ${TYPOGRAPHY.fontSize.sm};
          line-height: ${TYPOGRAPHY.lineHeight.relaxed};
          color: ${TEXT.secondary};
          margin-bottom: ${SPACING[4]};
        }

        .trend-card .timeline {
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${COLORS.violet[600]};
          font-weight: ${TYPOGRAPHY.fontWeight.medium};
        }

        .wildcards-section {
          background: ${COLORS.warning[50]};
          padding: ${SPACING[6]};
          border-radius: ${BORDERS.radius.xl};
          border: 1px solid ${COLORS.warning[200]};
        }

        .wildcards-section h2 {
          font-size: ${TYPOGRAPHY.fontSize.lg};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          color: ${COLORS.warning[800]};
          margin-bottom: ${SPACING[4]};
          display: flex;
          align-items: center;
          gap: ${SPACING[2]};
        }

        .wildcards-list {
          list-style: none;
          padding: 0;
          margin: 0;
        }

        .wildcards-list li {
          padding: ${SPACING[3]} 0;
          border-bottom: 1px solid ${COLORS.warning[200]};
          color: ${TEXT.secondary};
          font-size: ${TYPOGRAPHY.fontSize.sm};
        }

        .wildcards-list li:last-child {
          border-bottom: none;
        }

        .wildcards-list li::before {
          content: '⚡';
          margin-right: ${SPACING[2]};
        }
      </style>
    `;
  }

  private renderHeader(data: TrendAnalysisData): string {
    return `
      <header class="trend-header">
        <span class="badge">TREND FORECAST</span>
        <h1>Trend Analysis: ${escapeHtml(data.industry || 'Industry Trends')}</h1>
        <div class="trend-meta">
          ${data.timeframe ? `<span>📅 ${escapeHtml(data.timeframe)}</span>` : ''}
          <span>📊 ${data.trends?.length || 0} Trends Identified</span>
        </div>
      </header>
    `;
  }

  private renderDataSourceBadge(data: TrendAnalysisData): string {
    const dataSource = (data as any).metadata?.dataSource;
    if (dataSource === 'hybrid') {
      return `
        <div style="display: inline-flex; align-items: center; gap: 6px; padding: 8px 16px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; margin-bottom: ${SPACING[6]}; font-size: ${TYPOGRAPHY.fontSize.sm}; color: #065f46; font-weight: ${TYPOGRAPHY.fontWeight.medium};">
          <span style="font-size: 14px;">&#x2705;</span>
          Enriched with live market data
        </div>
      `;
    }
    return `
      <div style="display: inline-flex; align-items: center; gap: 6px; padding: 8px 16px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; margin-bottom: ${SPACING[6]}; font-size: ${TYPOGRAPHY.fontSize.sm}; color: #92400e; font-weight: ${TYPOGRAPHY.fontWeight.medium};">
        <span style="font-size: 14px;">&#x26A0;</span>
        AI-estimated data &mdash; verify before use
      </div>
    `;
  }

  private renderSummary(data: TrendAnalysisData): string {
    if (!data.summary) return '';

    return `
      ${this.renderDataSourceBadge(data)}
      <div class="trend-summary">
        ${parseInlineMarkdown(escapeHtml(data.summary))}
      </div>
    `;
  }

  private renderTrends(data: TrendAnalysisData): string {
    if (!data.trends || data.trends.length === 0) return '';
    
    return `
      <section class="trends-section">
        <h2>🔮 Key Trends</h2>
        <div class="trend-grid">
          ${data.trends.map(trend => this.renderTrendCard(trend)).join('')}
        </div>
      </section>
    `;
  }

  private renderTrendCard(trend: TrendAnalysisData['trends'][0]): string {
    const impactClass = (trend.impact || 'Medium').toLowerCase();
    
    return `
      <div class="trend-card">
        <span class="impact-badge ${impactClass}">
          Impact: ${trend.impact || 'Medium'}
        </span>
        <h3>${escapeHtml(trend.name)}</h3>
        ${trend.description ? `<p>${parseInlineMarkdown(escapeHtml(trend.description))}</p>` : ''}
        ${trend.timeline ? `<div class="timeline">📅 ${escapeHtml(trend.timeline)}</div>` : ''}
      </div>
    `;
  }

  private renderWildcards(data: TrendAnalysisData): string {
    if (!data.wildcards || data.wildcards.length === 0) return '';
    
    return `
      <section class="wildcards-section">
        <h2>⚠️ Wildcards & Disruptions</h2>
        <ul class="wildcards-list">
          ${data.wildcards.map(w => `<li>${escapeHtml(w)}</li>`).join('')}
        </ul>
      </section>
    `;
  }

  // ===========================================================================
  // MARKDOWN RENDERING
  // ===========================================================================

  private renderMarkdown(data: TrendAnalysisData): string {
    const sections: string[] = [];

    sections.push(`# Trend Analysis: ${data.industry || 'Industry Trends'}`);
    
    if (data.timeframe) {
      sections.push(`**Timeframe:** ${data.timeframe}`);
    }

    if (data.summary) {
      sections.push(`## Summary\n\n${data.summary}`);
    }

    if (data.trends && data.trends.length > 0) {
      const trendsList = data.trends.map(t => {
        let entry = `### ${t.name}\n`;
        entry += `**Impact:** ${t.impact || 'Medium'}\n\n`;
        if (t.description) entry += `${t.description}\n\n`;
        if (t.timeline) entry += `*Timeline: ${t.timeline}*\n`;
        return entry;
      }).join('\n---\n\n');
      
      sections.push(`## Key Trends\n\n${trendsList}`);
    }

    if (data.wildcards && data.wildcards.length > 0) {
      sections.push(`## ⚠️ Wildcards\n\n${data.wildcards.map(w => `- ${w}`).join('\n')}`);
    }

    return sections.join('\n\n');
  }
}
