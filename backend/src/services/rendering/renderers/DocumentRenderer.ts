/**
 * DocumentRenderer - Renders professional documents and research reports
 * 
 * Handles:
 * - professional_document
 * - research_report
 * - research_synthesis
 * - design_brief
 * - feature_spec
 * - content_strategy
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { DeliverableType } from '../../../models/Deliverable';
import { BaseRenderer, RenderOptions, RenderedOutput } from '../types';
import { escapeHtml, parseInlineMarkdown } from '../../../styles/cssBuilder';
import { COLORS, TEXT, TYPOGRAPHY, SPACING, BORDERS } from '../../../styles/tokens';

interface DocumentData {
  title?: string;
  subtitle?: string;
  author?: string;
  date?: string;
  summary?: string;
  sections?: Array<{
    title: string;
    content: string;
    type?: 'text' | 'list' | 'quote' | 'callout';
  }>;
  keyPoints?: string[];
  recommendations?: string[];
  nextSteps?: string[];
  appendix?: string;
  customSections?: Record<string, any>;
}

export class DocumentRenderer extends BaseRenderer<DocumentData> {
  readonly name = 'DocumentRenderer';
  
  readonly supportedTypes: DeliverableType[] = [
    'professional_document',
    'research_report',
    'design_brief',
    'feature_spec',
    'content_strategy',
    'project_summary',
  ];
  
  readonly supportedFormats: (keyof RenderedOutput)[] = ['html', 'markdown', 'json'];

  async render(data: DocumentData, options: RenderOptions = {}): Promise<RenderedOutput> {
    const includeStyles = options.includeStyles !== false;
    
    return {
      html: this.renderHTML(data, includeStyles),
      markdown: this.renderMarkdown(data),
      json: data,
    };
  }

  validate(data: any): true | string {
    if (!data) return 'Document data is required';
    return true;
  }

  // ===========================================================================
  // HTML RENDERING
  // ===========================================================================

  private renderHTML(data: DocumentData, includeStyles: boolean): string {
    const styleBlock = includeStyles ? this.getStyles() : '';
    
    return `
      ${styleBlock}
      <article class="document-report">
        ${this.renderHeader(data)}
        ${this.renderSummary(data)}
        ${this.renderKeyPoints(data)}
        ${this.renderSections(data)}
        ${this.renderCustomSections(data)}
        ${this.renderRecommendations(data)}
        ${this.renderNextSteps(data)}
        ${this.renderAppendix(data)}
      </article>
    `;
  }

  private getStyles(): string {
    return `
      <style>
        .document-report {
          font-family: ${TYPOGRAPHY.fontFamily.sans};
          color: ${TEXT.primary};
          max-width: 800px;
          margin: 0 auto;
          padding: ${SPACING[10]};
          background: ${COLORS.neutral[0]};
          line-height: ${TYPOGRAPHY.lineHeight.relaxed};
        }

        .document-header {
          margin-bottom: ${SPACING[10]};
          padding-bottom: ${SPACING[8]};
          border-bottom: 3px solid ${COLORS.primary[500]};
        }

        .document-header .badge {
          display: inline-block;
          background: ${COLORS.primary[100]};
          color: ${COLORS.primary[700]};
          padding: ${SPACING[1]} ${SPACING[4]};
          border-radius: ${BORDERS.radius.full};
          font-size: ${TYPOGRAPHY.fontSize.xs};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          text-transform: uppercase;
          letter-spacing: 0.05em;
          margin-bottom: ${SPACING[4]};
        }

        .document-header h1 {
          font-size: ${TYPOGRAPHY.fontSize['4xl']};
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
          color: ${TEXT.primary};
          margin: 0 0 ${SPACING[2]} 0;
          line-height: ${TYPOGRAPHY.lineHeight.tight};
        }

        .document-header .subtitle {
          font-size: ${TYPOGRAPHY.fontSize.xl};
          color: ${TEXT.secondary};
          margin-bottom: ${SPACING[4]};
        }

        .document-meta {
          display: flex;
          gap: ${SPACING[6]};
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${TEXT.tertiary};
        }

        .document-meta span {
          display: flex;
          align-items: center;
          gap: ${SPACING[2]};
        }

        .document-summary {
          font-size: ${TYPOGRAPHY.fontSize.lg};
          color: ${TEXT.secondary};
          background: ${COLORS.neutral[50]};
          padding: ${SPACING[6]};
          border-radius: ${BORDERS.radius.xl};
          border-left: 4px solid ${COLORS.primary[500]};
          margin-bottom: ${SPACING[8]};
        }

        .key-points-section {
          background: ${COLORS.primary[50]};
          padding: ${SPACING[6]};
          border-radius: ${BORDERS.radius.xl};
          margin-bottom: ${SPACING[8]};
        }

        .key-points-section h2 {
          font-size: ${TYPOGRAPHY.fontSize.lg};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          color: ${COLORS.primary[700]};
          margin-bottom: ${SPACING[4]};
        }

        .key-points-list {
          list-style: none;
          padding: 0;
          margin: 0;
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
          gap: ${SPACING[3]};
        }

        .key-points-list li {
          display: flex;
          align-items: flex-start;
          gap: ${SPACING[2]};
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${TEXT.primary};
        }

        .key-points-list li::before {
          content: '✓';
          color: ${COLORS.primary[600]};
          font-weight: bold;
          flex-shrink: 0;
        }

        .document-section {
          margin-bottom: ${SPACING[8]};
        }

        .document-section h2 {
          font-size: ${TYPOGRAPHY.fontSize.xl};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          color: ${TEXT.primary};
          margin-bottom: ${SPACING[4]};
          padding-bottom: ${SPACING[2]};
          border-bottom: 2px solid ${COLORS.neutral[200]};
        }

        .document-section .content {
          font-size: ${TYPOGRAPHY.fontSize.base};
          color: ${TEXT.secondary};
        }

        .document-section .content p {
          margin-bottom: ${SPACING[4]};
        }

        .document-section .callout {
          background: ${COLORS.info[50]};
          border-left: 4px solid ${COLORS.info[500]};
          padding: ${SPACING[4]};
          border-radius: 0 ${BORDERS.radius.lg} ${BORDERS.radius.lg} 0;
          margin: ${SPACING[4]} 0;
        }

        .document-section .quote {
          font-style: italic;
          padding: ${SPACING[4]} ${SPACING[6]};
          background: ${COLORS.neutral[50]};
          border-left: 4px solid ${COLORS.neutral[400]};
          margin: ${SPACING[4]} 0;
        }

        .recommendations-section {
          background: ${COLORS.success[50]};
          padding: ${SPACING[6]};
          border-radius: ${BORDERS.radius.xl};
          margin-bottom: ${SPACING[8]};
        }

        .recommendations-section h2 {
          font-size: ${TYPOGRAPHY.fontSize.lg};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          color: ${COLORS.success[700]};
          margin-bottom: ${SPACING[4]};
        }

        .recommendations-list {
          list-style: none;
          padding: 0;
          margin: 0;
        }

        .recommendations-list li {
          display: flex;
          align-items: flex-start;
          gap: ${SPACING[3]};
          padding: ${SPACING[3]} 0;
          border-bottom: 1px solid ${COLORS.success[200]};
          font-size: ${TYPOGRAPHY.fontSize.sm};
        }

        .recommendations-list li:last-child {
          border-bottom: none;
        }

        .recommendations-list li::before {
          content: '→';
          color: ${COLORS.success[600]};
          font-weight: bold;
          flex-shrink: 0;
        }

        .next-steps-section {
          background: ${COLORS.warning[50]};
          padding: ${SPACING[6]};
          border-radius: ${BORDERS.radius.xl};
          margin-bottom: ${SPACING[8]};
        }

        .next-steps-section h2 {
          font-size: ${TYPOGRAPHY.fontSize.lg};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          color: ${COLORS.warning[700]};
          margin-bottom: ${SPACING[4]};
        }

        .next-steps-list {
          list-style: none;
          padding: 0;
          margin: 0;
          counter-reset: step;
        }

        .next-steps-list li {
          display: flex;
          align-items: flex-start;
          gap: ${SPACING[3]};
          padding: ${SPACING[3]} 0;
          font-size: ${TYPOGRAPHY.fontSize.sm};
          counter-increment: step;
        }

        .next-steps-list li::before {
          content: counter(step);
          display: flex;
          align-items: center;
          justify-content: center;
          width: 24px;
          height: 24px;
          background: ${COLORS.warning[500]};
          color: ${COLORS.neutral[0]};
          border-radius: ${BORDERS.radius.full};
          font-size: ${TYPOGRAPHY.fontSize.xs};
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
          flex-shrink: 0;
        }

        .appendix-section {
          margin-top: ${SPACING[10]};
          padding-top: ${SPACING[8]};
          border-top: 2px solid ${COLORS.neutral[200]};
        }

        .appendix-section h2 {
          font-size: ${TYPOGRAPHY.fontSize.lg};
          color: ${TEXT.tertiary};
          margin-bottom: ${SPACING[4]};
        }

        .appendix-section .content {
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${TEXT.tertiary};
        }

        /* Custom Sections Styles */
        .custom-section {
          margin-bottom: ${SPACING[8]};
          border: 1px solid ${COLORS.neutral[200]};
          border-radius: ${BORDERS.radius.xl};
          overflow: hidden;
        }

        .custom-section-header {
          background: ${COLORS.neutral[50]};
          padding: ${SPACING[4]} ${SPACING[6]};
          border-bottom: 1px solid ${COLORS.neutral[200]};
          display: flex;
          align-items: center;
          gap: ${SPACING[3]};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          color: ${TEXT.primary};
        }

        .custom-section-body {
          padding: ${SPACING[6]};
        }

        .quote-card {
          padding: ${SPACING[4]};
          background: ${COLORS.primary[50]};
          border-left: 4px solid ${COLORS.primary[500]};
          border-radius: ${BORDERS.radius.md};
          margin-bottom: ${SPACING[4]};
          font-style: italic;
          color: ${TEXT.secondary};
        }

        .journey-phases {
          display: flex;
          gap: ${SPACING[4]};
          overflow-x: auto;
          padding-bottom: ${SPACING[4]};
        }

        .journey-phase {
          min-width: 180px;
          padding: ${SPACING[4]};
          background: ${COLORS.neutral[50]};
          border-radius: ${BORDERS.radius.lg};
        }

        .phase-title {
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          font-size: ${TYPOGRAPHY.fontSize.sm};
          margin-bottom: ${SPACING[1]};
        }

        .phase-sentiment {
          font-size: ${TYPOGRAPHY.fontSize.xs};
          text-transform: uppercase;
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
          margin-bottom: ${SPACING[2]};
        }

        .sentiment-frustrated { color: ${COLORS.error[600]}; }
        .sentiment-engaged { color: ${COLORS.success[600]}; }
        .sentiment-hopeful { color: ${COLORS.primary[600]}; }

        .profile-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
          gap: ${SPACING[4]};
        }

        .profile-card {
          padding: ${SPACING[4]};
          border: 1px solid ${COLORS.neutral[200]};
          border-radius: ${BORDERS.radius.lg};
        }

        .profile-header {
          display: flex;
          align-items: center;
          gap: ${SPACING[3]};
          margin-bottom: ${SPACING[3]};
        }

        .profile-avatar {
          width: 32px;
          height: 32px;
          background: ${COLORS.primary[100]};
          color: ${COLORS.primary[700]};
          border-radius: ${BORDERS.radius.full};
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
        }
      </style>
    `;
  }

  private renderHeader(data: DocumentData): string {
    return `
      <header class="document-header">
        <span class="badge">Professional Document</span>
        <h1>${escapeHtml(data.title || 'Document')}</h1>
        ${data.subtitle ? `<p class="subtitle">${escapeHtml(data.subtitle)}</p>` : ''}
        <div class="document-meta">
          ${data.author ? `<span>✍️ ${escapeHtml(data.author)}</span>` : ''}
          ${data.date ? `<span>📅 ${escapeHtml(data.date)}</span>` : ''}
        </div>
      </header>
    `;
  }

  private renderSummary(data: DocumentData): string {
    if (!data.summary) return '';
    
    return `
      <div class="document-summary">
        ${parseInlineMarkdown(escapeHtml(data.summary))}
      </div>
    `;
  }

  private renderKeyPoints(data: DocumentData): string {
    if (!data.keyPoints || data.keyPoints.length === 0) return '';
    
    return `
      <section class="key-points-section">
        <h2>Key Points</h2>
        <ul class="key-points-list">
          ${data.keyPoints.map(point => `<li>${parseInlineMarkdown(escapeHtml(point))}</li>`).join('')}
        </ul>
      </section>
    `;
  }

  private renderSections(data: DocumentData): string {
    if (!data.sections || data.sections.length === 0) return '';
    
    return data.sections.map(section => {
      let contentHtml = '';
      const sectionContent = section.content || '';

      switch (section.type) {
        case 'list':
          const items = sectionContent.split('\n').filter(Boolean);
          contentHtml = `<ul>${items.map(item => `<li>${parseInlineMarkdown(escapeHtml(item))}</li>`).join('')}</ul>`;
          break;
        case 'quote':
          contentHtml = `<blockquote class="quote">${parseInlineMarkdown(escapeHtml(sectionContent))}</blockquote>`;
          break;
        case 'callout':
          contentHtml = `<div class="callout">${parseInlineMarkdown(escapeHtml(sectionContent))}</div>`;
          break;
        default:
          contentHtml = sectionContent.split('\n\n').map(p =>
            `<p>${parseInlineMarkdown(escapeHtml(p))}</p>`
          ).join('');
      }
      
      return `
        <section class="document-section">
          <h2>${escapeHtml(section.title || 'Untitled Section')}</h2>
          <div class="content">${contentHtml}</div>
        </section>
      `;
    }).join('');
  }

  private renderRecommendations(data: DocumentData): string {
    if (!data.recommendations || data.recommendations.length === 0) return '';
    
    return `
      <section class="recommendations-section">
        <h2>Recommendations</h2>
        <ul class="recommendations-list">
          ${data.recommendations.map(rec => `<li>${parseInlineMarkdown(escapeHtml(rec))}</li>`).join('')}
        </ul>
      </section>
    `;
  }

  private renderNextSteps(data: DocumentData): string {
    if (!data.nextSteps || data.nextSteps.length === 0) return '';
    
    return `
      <section class="next-steps-section">
        <h2>Next Steps</h2>
        <ul class="next-steps-list">
          ${data.nextSteps.map(step => `<li>${parseInlineMarkdown(escapeHtml(step))}</li>`).join('')}
        </ul>
      </section>
    `;
  }

  private renderAppendix(data: DocumentData): string {
    if (!data.appendix) return '';
    
    return `
      <section class="appendix-section">
        <h2>Appendix</h2>
        <div class="content">
          ${parseInlineMarkdown(escapeHtml(data.appendix))}
        </div>
      </section>
    `;
  }

  private renderCustomSections(data: DocumentData): string {
    if (!data.customSections) return '';
    
    const { participantQuotes, emotionalJourney, participantProfiles } = data.customSections;
    const items: string[] = [];

    // Participant Quotes
    if (participantQuotes && Array.isArray(participantQuotes) && participantQuotes.length > 0) {
      items.push(`
        <section class="custom-section">
          <div class="custom-section-header">💬 Key Participant Quotes</div>
          <div class="custom-section-body">
            ${participantQuotes.map(quote => `
              <div class="quote-card">${parseInlineMarkdown(escapeHtml(quote))}</div>
            `).join('')}
          </div>
        </section>
      `);
    }

    // Emotional Journey
    if (emotionalJourney && Array.isArray(emotionalJourney.phases)) {
      items.push(`
        <section class="custom-section">
          <div class="custom-section-header">📈 Emotional Journey</div>
          <div class="custom-section-body">
            <div class="journey-phases">
              ${emotionalJourney.phases.map((phase: any) => `
                <div class="journey-phase">
                  <div class="phase-title">${escapeHtml(phase.phase || '')}</div>
                  <div class="phase-sentiment sentiment-${phase.sentiment || 'neutral'}">${escapeHtml(phase.sentiment || '')}</div>
                  <div style="font-size: 11px; color: ${TEXT.tertiary}">${escapeHtml(phase.description || '')}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </section>
      `);
    }

    // Participant Profiles
    if (participantProfiles && Array.isArray(participantProfiles) && participantProfiles.length > 0) {
      items.push(`
        <section class="custom-section">
          <div class="custom-section-header">👥 Participant Profiles</div>
          <div class="custom-section-body">
            <div class="profile-grid">
              ${participantProfiles.map((profile: any) => `
                <div class="profile-card">
                  <div class="profile-header">
                    <div class="profile-avatar">${escapeHtml(profile.name?.[0] || 'P')}</div>
                    <div>
                      <div style="font-weight: 600; font-size: 13px">${escapeHtml(profile.name || 'Anonymous')}</div>
                      <div style="font-size: 11px; color: ${TEXT.tertiary}">${escapeHtml(profile.role || 'User')}</div>
                    </div>
                  </div>
                  <div style="font-size: 12px; color: ${TEXT.secondary}">${escapeHtml(profile.context || '')}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </section>
      `);
    }

    return items.join('');
  }

  // ===========================================================================
  // MARKDOWN RENDERING
  // ===========================================================================

  private renderMarkdown(data: DocumentData): string {
    const sections: string[] = [];

    sections.push(`# ${data.title || 'Document'}`);
    
    if (data.subtitle) sections.push(`*${data.subtitle}*`);
    
    const meta: string[] = [];
    if (data.author) meta.push(`**Author:** ${data.author}`);
    if (data.date) meta.push(`**Date:** ${data.date}`);
    if (meta.length) sections.push(meta.join(' | '));

    if (data.summary) {
      sections.push(`## Summary\n\n${data.summary}`);
    }

    if (data.keyPoints?.length) {
      sections.push(`## Key Points\n\n${data.keyPoints.map(p => `- ✓ ${p}`).join('\n')}`);
    }

    if (data.sections?.length) {
      for (const section of data.sections) {
        sections.push(`## ${section.title || 'Untitled Section'}\n\n${section.content || ''}`);
      }
    }

    if (data.recommendations?.length) {
      sections.push(`## Recommendations\n\n${data.recommendations.map((r, i) => `${i + 1}. ${r}`).join('\n')}`);
    }

    if (data.nextSteps?.length) {
      sections.push(`## Next Steps\n\n${data.nextSteps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`);
    }

    if (data.appendix) {
      sections.push(`## Appendix\n\n${data.appendix}`);
    }

    return sections.join('\n\n---\n\n');
  }
}
