/**
 * InterviewRenderer - Renders interview and research data
 * 
 * Handles:
 * - user_interview
 * - persona
 * - heuristic_evaluation
 * - usability_test
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { DeliverableType } from '../../../models/Deliverable';
import { BaseRenderer, RenderOptions, RenderedOutput, InterviewData } from '../types';
import { escapeHtml, parseInlineMarkdown } from '../../../styles/cssBuilder';
import { COLORS, TEXT, TYPOGRAPHY, SPACING, BORDERS, SHADOWS } from '../../../styles/tokens';

export class InterviewRenderer extends BaseRenderer<InterviewData> {
  readonly name = 'InterviewRenderer';
  
  readonly supportedTypes: DeliverableType[] = [
    'user_interview',
    'persona',
    'heuristic_evaluation',
    'usability_test',
    'research_synthesis',
  ];
  
  readonly supportedFormats: (keyof RenderedOutput)[] = ['html', 'markdown', 'json'];

  async render(data: InterviewData, options: RenderOptions = {}): Promise<RenderedOutput> {
    const includeStyles = options.includeStyles !== false;
    
    return {
      html: this.renderHTML(data, includeStyles),
      markdown: this.renderMarkdown(data),
      json: data,
    };
  }

  validate(data: any): true | string {
    if (!data) return 'Interview data is required';
    // Flexible validation - we can render partial data
    return true;
  }

  // ===========================================================================
  // HTML RENDERING
  // ===========================================================================

  private renderHTML(data: InterviewData, includeStyles: boolean): string {
    const styleBlock = includeStyles ? this.getStyles() : '';
    
    // ✅ FIX: Normalize data to handle both field naming conventions
    const normalizedData = this.normalizeData(data);
    
    return `
      ${styleBlock}
      <div class="interview-report">
        ${this.renderSyntheticDisclaimer(data)}
        ${this.renderHeader(normalizedData)}
        ${this.renderSummary(normalizedData)}
        ${this.renderInsights(normalizedData)}
        ${this.renderPainPoints(normalizedData)}
        ${this.renderOpportunities(normalizedData)}
        ${this.renderQuotes(normalizedData)}
        ${this.renderRecommendations(normalizedData)}
        ${this.renderMethodology(normalizedData)}
      </div>
    `;
  }

  /**
   * ✅ Normalize interview data to handle different field naming conventions
   * Supports both: insights/keyInsights, quotes/notableQuotes, etc.
   */
  private normalizeData(data: InterviewData): InterviewData {
    // Handle nested data structures (from tool output wrapper)
    const source = data as any;
    const interviews = source.interviews || [];
    const isMultiParticipant = Array.isArray(interviews) && interviews.length > 1;

    // ✅ FIX: Detect and map PERSONA data structure to interview fields
    // Persona has: name, goals, frustrations, bio, behaviors, quotes
    // Interview needs: insights, painPoints, opportunities, summary
    const isPersonaData = source.name && (source.goals || source.frustrations || source.bio);
    if (isPersonaData) {
      // Map persona fields to interview fields for consistent rendering
      const personaTitle = source.name ? `Persona: ${source.name}` : 'User Persona';
      const personaSummary = [
        source.bio,
        source.occupation ? `**Occupation:** ${source.occupation}` : '',
        source.age ? `**Age:** ${source.age}` : '',
        source.location ? `**Location:** ${source.location}` : '',
      ].filter(Boolean).join('\n\n');

      // Extract goals as insights (map goal objects to strings)
      const insights = (source.goals || []).map((g: any) => 
        typeof g === 'string' ? g : g.goal || g.description || String(g)
      );

      // Extract frustrations as pain points
      const painPoints = (source.frustrations || []).map((f: any) =>
        typeof f === 'string' ? f : f.frustration || f.description || String(f)
      );

      // Extract behaviors as opportunities (what they do = opportunities to help)
      const opportunities = (source.behaviors || []).map((b: any) =>
        typeof b === 'string' ? b : b.behavior || b.description || String(b)
      );

      // Map quotes
      const quotes = (source.quotes || []).map((q: any) => ({
        text: typeof q === 'string' ? q : q.quote || q.text || String(q),
        author: source.name || 'Persona',
      }));

      return {
        ...data,
        title: personaTitle,
        summary: personaSummary,
        insights,
        painPoints,
        opportunities,
        quotes,
        recommendations: source.recommendations || [],
        participants: 1,
      };
    }

    // Title - try multiple sources
    let title = data.title;
    if (!title) {
      if (isMultiParticipant) {
        title = `User Research Analysis (${interviews.length} Participants)`;
      } else {
        const participant = (interviews[0] || source).participant;
        title = participant?.name ? `Interview with ${participant.name}` : 'User Interview Report';
      }
    }

    // Aggregate data if it's multi-participant
    let insights = data.insights || source.keyInsights || source.aggregatedInsights || [];
    let painPoints = data.painPoints || source.painPoints || [];
    let opportunities = data.opportunities || source.opportunities || [];
    let quotes = data.quotes || source.notableQuotes || source.quotes || [];

    if (isMultiParticipant && interviews.length > 0) {
      // Aggregate from all interviews if available
      const allInsights = new Set<string>(Array.isArray(insights) ? insights : []);
      const allPainPoints = new Set<string>(Array.isArray(painPoints) ? painPoints : []);
      const allOpportunities = new Set<string>(Array.isArray(opportunities) ? opportunities : []);
      
      interviews.forEach((interview: any) => {
        // Collect insights
        const iInsights = interview.keyInsights || interview.insights || [];
        if (Array.isArray(iInsights)) iInsights.forEach(i => allInsights.add(String(i)));

        // Collect pain points from sentiment analysis or flat fields
        const iPainPoints = interview.sentimentAnalysis?.painPoints || interview.painPoints || interview.frustrations || [];
        if (Array.isArray(iPainPoints)) iPainPoints.forEach(p => allPainPoints.add(String(p)));

        // Collect opportunities/satisfactions
        const iOpps = interview.sentimentAnalysis?.satisfactions || interview.opportunities || interview.satisfactions || [];
        if (Array.isArray(iOpps)) iOpps.forEach(o => allOpportunities.add(String(o)));
      });

      insights = Array.from(allInsights);
      painPoints = Array.from(allPainPoints);
      opportunities = Array.from(allOpportunities);
    } else {
      // Single participant - handle aiInterviewTool structure
      const singleSource = interviews[0] || source;
      
      if (!insights.length) {
        insights = singleSource.keyInsights || singleSource.insights || [];
      }
      
      if (!painPoints.length) {
        painPoints = singleSource.sentimentAnalysis?.painPoints || singleSource.painPoints || singleSource.frustrations || [];
      }
      
      if (!opportunities.length) {
        opportunities = singleSource.sentimentAnalysis?.satisfactions || singleSource.opportunities || singleSource.satisfactions || [];
      }
    }

    return {
      ...data,
      title,
      summary: data.summary || source.description || source.overview || source._formattedMarkdown,
      insights: Array.isArray(insights) ? insights : [],
      painPoints: Array.isArray(painPoints) ? painPoints : [],
      opportunities: Array.isArray(opportunities) ? opportunities : [],
      quotes: this.normalizeQuotes(quotes),
      recommendations: data.recommendations || source.recommendations || [],
      methodology: data.methodology || source.method,
      participants: data.participants || interviews.length || 1,
    };
  }

  /**
   * ✅ Normalize quotes to consistent format
   */
  private normalizeQuotes(quotes: any[]): Array<{ text: string; author?: string }> {
    if (!quotes || !Array.isArray(quotes)) return [];
    
    return quotes.map(q => {
      if (typeof q === 'string') {
        return { text: q };
      }
      return {
        text: q.text || q.quote || q.content || String(q),
        author: q.author || q.participant || q.speaker,
      };
    }).filter(q => q.text);
  }

  private getStyles(): string {
    return `
      <style>
        .interview-report {
          font-family: ${TYPOGRAPHY.fontFamily.sans};
          color: ${TEXT.primary};
          max-width: 900px;
          margin: 0 auto;
          padding: ${SPACING[8]};
          background: ${COLORS.neutral[0]};
        }

        .interview-header {
          margin-bottom: ${SPACING[8]};
          padding-bottom: ${SPACING[6]};
          border-bottom: 2px solid ${COLORS.primary[500]};
        }

        .interview-header h1 {
          font-size: ${TYPOGRAPHY.fontSize['3xl']};
          font-weight: ${TYPOGRAPHY.fontWeight.bold};
          color: ${TEXT.primary};
          margin-bottom: ${SPACING[2]};
        }

        .interview-header .subtitle {
          font-size: ${TYPOGRAPHY.fontSize.lg};
          color: ${TEXT.secondary};
        }

        .interview-meta {
          display: flex;
          gap: ${SPACING[6]};
          margin-top: ${SPACING[4]};
        }

        .interview-meta-item {
          display: flex;
          align-items: center;
          gap: ${SPACING[2]};
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${TEXT.secondary};
        }

        .interview-section {
          margin-bottom: ${SPACING[8]};
        }

        .interview-section h2 {
          font-size: ${TYPOGRAPHY.fontSize.xl};
          font-weight: ${TYPOGRAPHY.fontWeight.semibold};
          color: ${TEXT.primary};
          margin-bottom: ${SPACING[4]};
          padding-bottom: ${SPACING[2]};
          border-bottom: 2px solid ${COLORS.primary[200]};
        }

        .interview-summary {
          font-size: ${TYPOGRAPHY.fontSize.md};
          line-height: ${TYPOGRAPHY.lineHeight.relaxed};
          color: ${TEXT.secondary};
          background: ${COLORS.neutral[50]};
          padding: ${SPACING[6]};
          border-radius: ${BORDERS.radius.lg};
          border-left: 4px solid ${COLORS.primary[500]};
        }

        .insight-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: ${SPACING[4]};
        }

        .insight-card {
          background: ${COLORS.neutral[0]};
          border: 1px solid ${COLORS.neutral[200]};
          border-radius: ${BORDERS.radius.lg};
          padding: ${SPACING[5]};
          transition: all 0.2s ease;
        }

        .insight-card:hover {
          box-shadow: ${SHADOWS.md};
          transform: translateY(-2px);
        }

        .insight-card.pain-point {
          border-left: 4px solid ${COLORS.error[500]};
        }

        .insight-card.opportunity {
          border-left: 4px solid ${COLORS.success[500]};
        }

        .insight-card.insight {
          border-left: 4px solid ${COLORS.primary[500]};
        }

        .insight-card p {
          font-size: ${TYPOGRAPHY.fontSize.sm};
          line-height: ${TYPOGRAPHY.lineHeight.relaxed};
          color: ${TEXT.secondary};
        }

        .quote-card {
          background: ${COLORS.neutral[50]};
          padding: ${SPACING[6]};
          border-radius: ${BORDERS.radius.lg};
          margin-bottom: ${SPACING[4]};
          position: relative;
        }

        .quote-card::before {
          content: '"';
          position: absolute;
          top: ${SPACING[2]};
          left: ${SPACING[4]};
          font-size: 48px;
          color: ${COLORS.primary[200]};
          font-family: Georgia, serif;
          line-height: 1;
        }

        .quote-text {
          font-size: ${TYPOGRAPHY.fontSize.md};
          font-style: italic;
          color: ${TEXT.primary};
          padding-left: ${SPACING[8]};
          line-height: ${TYPOGRAPHY.lineHeight.relaxed};
        }

        .quote-author {
          margin-top: ${SPACING[3]};
          padding-left: ${SPACING[8]};
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${TEXT.secondary};
          font-weight: ${TYPOGRAPHY.fontWeight.medium};
        }

        .recommendation-list {
          list-style: none;
          padding: 0;
        }

        .recommendation-list li {
          display: flex;
          align-items: flex-start;
          gap: ${SPACING[3]};
          padding: ${SPACING[4]};
          background: ${COLORS.success[50]};
          border-radius: ${BORDERS.radius.md};
          margin-bottom: ${SPACING[3]};
        }

        .recommendation-list li::before {
          content: '→';
          color: ${COLORS.success[600]};
          font-weight: bold;
          flex-shrink: 0;
        }

        .methodology-box {
          background: ${COLORS.neutral[100]};
          padding: ${SPACING[5]};
          border-radius: ${BORDERS.radius.lg};
          font-size: ${TYPOGRAPHY.fontSize.sm};
          color: ${TEXT.secondary};
          line-height: ${TYPOGRAPHY.lineHeight.relaxed};
        }
      </style>
    `;
  }

  private renderSyntheticDisclaimer(data: InterviewData): string {
    // Check if this is synthetic/AI-generated interview data
    const source = data as any;
    const isSynthetic = source.isSynthetic || source.syntheticDisclaimer ||
      (source.interviews && source.interviews.some((i: any) => i?.participant?.isSynthetic));

    if (!isSynthetic) return '';

    return `
      <div style="background: #FEF3CD; border: 1px solid #F0D38E; border-radius: 8px; padding: 16px; margin-bottom: ${SPACING[6]};">
        <div style="display: flex; align-items: flex-start; gap: 12px;">
          <span style="font-size: 20px; flex-shrink: 0;">&#x26A0;&#xFE0F;</span>
          <div>
            <h4 style="margin: 0 0 6px 0; font-size: ${TYPOGRAPHY.fontSize.sm}; font-weight: ${TYPOGRAPHY.fontWeight.semibold}; color: #92400E;">
              AI-Simulated Research
            </h4>
            <p style="margin: 0 0 8px 0; font-size: ${TYPOGRAPHY.fontSize.sm}; color: #78350F; line-height: 1.5;">
              This interview was conducted with AI-generated synthetic personas. Responses represent plausible user perspectives based on the persona profiles, not real human feedback.
            </p>
            <p style="margin: 0; font-size: ${TYPOGRAPHY.fontSize.xs}; color: #92400E; font-weight: ${TYPOGRAPHY.fontWeight.medium};">
              Use these insights as hypotheses to validate with real users.
            </p>
          </div>
        </div>
      </div>
    `;
  }

  private renderHeader(data: InterviewData): string {
    if (!data.title && !data.description) return '';
    
    return `
      <header class="interview-header">
        ${data.title ? `<h1>${escapeHtml(data.title)}</h1>` : ''}
        ${data.description ? `<p class="subtitle">${escapeHtml(data.description)}</p>` : ''}
        <div class="interview-meta">
          ${data.participants ? `
            <div class="interview-meta-item">
              <span>👤</span>
              <span>${data.participants} participants</span>
            </div>
          ` : ''}
          ${data.duration ? `
            <div class="interview-meta-item">
              <span>⏱️</span>
              <span>${escapeHtml(data.duration)}</span>
            </div>
          ` : ''}
        </div>
      </header>
    `;
  }

  private renderSummary(data: InterviewData): string {
    if (!data.summary) return '';
    
    return `
      <section class="interview-section">
        <h2>Executive Summary</h2>
        <div class="interview-summary">
          ${parseInlineMarkdown(escapeHtml(data.summary))}
        </div>
      </section>
    `;
  }

  private renderInsights(data: InterviewData): string {
    if (!data.insights || data.insights.length === 0) return '';
    
    return `
      <section class="interview-section">
        <h2>Key Insights</h2>
        <div class="insight-grid">
          ${data.insights.map(insight => `
            <div class="insight-card insight">
              <p>${parseInlineMarkdown(escapeHtml(insight))}</p>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  private renderPainPoints(data: InterviewData): string {
    if (!data.painPoints || data.painPoints.length === 0) return '';
    
    return `
      <section class="interview-section">
        <h2>Pain Points</h2>
        <div class="insight-grid">
          ${data.painPoints.map(point => `
            <div class="insight-card pain-point">
              <p>${parseInlineMarkdown(escapeHtml(point))}</p>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  private renderOpportunities(data: InterviewData): string {
    if (!data.opportunities || data.opportunities.length === 0) return '';
    
    return `
      <section class="interview-section">
        <h2>Opportunities</h2>
        <div class="insight-grid">
          ${data.opportunities.map(opp => `
            <div class="insight-card opportunity">
              <p>${parseInlineMarkdown(escapeHtml(opp))}</p>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  private renderQuotes(data: InterviewData): string {
    if (!data.quotes || data.quotes.length === 0) return '';
    
    return `
      <section class="interview-section">
        <h2>Notable Quotes</h2>
        ${data.quotes.map(quote => `
          <div class="quote-card">
            <p class="quote-text">${escapeHtml(quote.text)}</p>
            ${quote.author ? `<p class="quote-author">— ${escapeHtml(quote.author)}</p>` : ''}
          </div>
        `).join('')}
      </section>
    `;
  }

  private renderRecommendations(data: InterviewData): string {
    if (!data.recommendations || data.recommendations.length === 0) return '';
    
    return `
      <section class="interview-section">
        <h2>Recommendations</h2>
        <ul class="recommendation-list">
          ${data.recommendations.map(rec => `
            <li>${this.formatRecommendation(rec)}</li>
          `).join('')}
        </ul>
      </section>
    `;
  }

  /**
   * 🎨 Format Recommendation Text
   * Extracts priorities, cleans formatting, and applies markdown
   */
  private formatRecommendation(text: string): string {
    if (!text) return '';

    // 1. Remove leading artifacts like ". " or "- " or "1. "
    let cleaned = text.trim().replace(/^[\.\-\s\d]+\s*/, '');

    // 2. Extract priority and create badge
    const priorityMatch = cleaned.match(/\((Critical|High|Medium|Low)\)|\[(Critical|High|Medium|Low)\]/i);
    let badge = '';
    if (priorityMatch) {
      const priority = (priorityMatch[1] || priorityMatch[2]).toLowerCase();
      const label = priority.charAt(0).toUpperCase() + priority.slice(1);
      
      const badgeColors: Record<string, { bg: string, text: string }> = {
        critical: { bg: '#fee2e2', text: '#dc2626' },
        high: { bg: '#fef3c7', text: '#b45309' },
        medium: { bg: '#dbeafe', text: '#1e40af' },
        low: { bg: '#f0fdf4', text: '#166534' }
      };
      
      const color = badgeColors[priority] || badgeColors.medium;
      badge = `<span style="background: ${color.bg}; color: ${color.text}; padding: 2px 8px; border-radius: 12px; font-size: 11px; font-weight: 700; margin-left: 8px; text-transform: uppercase; vertical-align: middle; white-space: nowrap;">${label}</span>`;
      
      // Remove the priority from the text
      cleaned = cleaned.replace(priorityMatch[0], '').trim();
    }

    // 3. Parse inline markdown
    // parseInlineMarkdown handle escaping internally if needed, but the import from cssBuilder is basic
    return parseInlineMarkdown(escapeHtml(cleaned)) + badge;
  }

  private renderMethodology(data: InterviewData): string {
    if (!data.methodology) return '';
    
    return `
      <section class="interview-section">
        <h2>Methodology</h2>
        <div class="methodology-box">
          ${parseInlineMarkdown(escapeHtml(data.methodology))}
        </div>
      </section>
    `;
  }

  // ===========================================================================
  // MARKDOWN RENDERING
  // ===========================================================================

  private renderMarkdown(data: InterviewData): string {
    const sections: string[] = [];

    if (data.title) {
      sections.push(`# ${data.title}`);
    }

    if (data.description) {
      sections.push(`*${data.description}*`);
    }

    if (data.summary) {
      sections.push(`## Executive Summary\n\n${data.summary}`);
    }

    if (data.insights && data.insights.length > 0) {
      sections.push(`## Key Insights\n\n${data.insights.map(i => `- ${i}`).join('\n')}`);
    }

    if (data.painPoints && data.painPoints.length > 0) {
      sections.push(`## Pain Points\n\n${data.painPoints.map(p => `- ❌ ${p}`).join('\n')}`);
    }

    if (data.opportunities && data.opportunities.length > 0) {
      sections.push(`## Opportunities\n\n${data.opportunities.map(o => `- ✅ ${o}`).join('\n')}`);
    }

    if (data.quotes && data.quotes.length > 0) {
      const quotesSection = data.quotes.map(q => 
        `> "${q.text}"${q.author ? `\n> — *${q.author}*` : ''}`
      ).join('\n\n');
      sections.push(`## Notable Quotes\n\n${quotesSection}`);
    }

    if (data.recommendations && data.recommendations.length > 0) {
      sections.push(`## Recommendations\n\n${data.recommendations.map((r, i) => `${i + 1}. ${r}`).join('\n')}`);
    }

    if (data.methodology) {
      sections.push(`## Methodology\n\n${data.methodology}`);
    }

    return sections.join('\n\n---\n\n');
  }
}
