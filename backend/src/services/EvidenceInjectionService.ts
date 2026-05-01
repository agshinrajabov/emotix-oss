/**
 * EvidenceInjectionService — Inject real validation evidence into agent system prompts
 *
 * When a project has validation data, this service formats the evidence
 * (complaints, competitors, pricing) for injection into agent prompts,
 * ensuring deliverables reference real data instead of AI hallucinations.
 *
 * Branch: 054-founder-lifecycle-platform
 */

import { AppDataSource } from '../config/database';
import { ValidationReport } from '../models/ValidationReport';
import { EvidenceItem, EvidenceSourceCategory, EvidenceType } from '../models/EvidenceItem';
import { logger } from '../config/logger';

export interface EvidenceContext {
  hasEvidence: boolean;
  contextBlock: string;
  evidenceCount: number;
  topComplaints: EvidenceItem[];
  topCompetitors: EvidenceItem[];
  topPricing: EvidenceItem[];
}

export class EvidenceInjectionService {
  /**
   * Get formatted evidence context for a project's agent system prompt.
   * Returns a structured text block that can be prepended to any agent's instructions.
   */
  static async getEvidenceContext(projectId: string): Promise<EvidenceContext> {
    const empty: EvidenceContext = { hasEvidence: false, contextBlock: '', evidenceCount: 0, topComplaints: [], topCompetitors: [], topPricing: [] };

    try {
      const reportRepo = AppDataSource.getRepository(ValidationReport);
      const report = await reportRepo.findOne({
        where: { projectId, status: 'completed' as any },
        order: { createdAt: 'DESC' },
        relations: ['evidenceItems'],
      });

      if (!report || !report.evidenceItems || report.evidenceItems.length === 0) {
        return empty;
      }

      const evidence = report.evidenceItems;
      const complaints = evidence.filter(e => e.evidenceType === 'complaint' || e.evidenceType === 'discussion').sort((a, b) => b.relevanceScore - a.relevanceScore);
      const competitors = evidence.filter(e => e.evidenceType === 'competitor' || e.evidenceType === 'review').sort((a, b) => b.relevanceScore - a.relevanceScore);
      const pricing = evidence.filter(e => e.evidenceType === 'pricing').sort((a, b) => b.relevanceScore - a.relevanceScore);
      const funding = evidence.filter(e => e.evidenceType === 'funding');

      const topComplaints = complaints.slice(0, 8);
      const topCompetitors = competitors.slice(0, 5);
      const topPricing = pricing.slice(0, 5);

      // Build the context block
      const sections: string[] = [];

      sections.push(`REAL MARKET EVIDENCE (from validation report — score ${report.overallScore}/10, ${evidence.length} evidence items from live internet searches)`);
      sections.push('You MUST reference at least 3 of these real evidence items (by source URL) in your deliverable output. Use actual quotes and real data — do NOT fabricate.');
      sections.push('');

      if (topComplaints.length > 0) {
        sections.push(`=== USER COMPLAINTS & DISCUSSIONS (${complaints.length} total) ===`);
        for (const c of topComplaints) {
          sections.push(`- [${c.sourceCategory}] "${c.snippet.substring(0, 200)}" — ${c.sourceUrl}`);
        }
        sections.push('');
      }

      if (topCompetitors.length > 0) {
        sections.push(`=== COMPETITORS & REVIEWS (${competitors.length} total) ===`);
        for (const c of topCompetitors) {
          sections.push(`- ${c.sourceTitle}: "${c.snippet.substring(0, 200)}" — ${c.sourceUrl}`);
        }
        sections.push('');
      }

      if (topPricing.length > 0) {
        sections.push(`=== PRICING DATA (${pricing.length} total) ===`);
        for (const p of topPricing) {
          sections.push(`- ${p.sourceTitle}: "${p.snippet.substring(0, 200)}" — ${p.sourceUrl}`);
        }
        sections.push('');
      }

      if (funding.length > 0) {
        sections.push(`=== FUNDING SIGNALS (${funding.length} total) ===`);
        for (const f of funding.slice(0, 3)) {
          sections.push(`- ${f.sourceTitle}: "${f.snippet.substring(0, 150)}" — ${f.sourceUrl}`);
        }
        sections.push('');
      }

      if (report.scores) {
        sections.push('=== VALIDATION SCORES ===');
        sections.push(`Overall: ${report.overallScore}/10 (${report.overallLabel})`);
        sections.push(`Demand: ${report.scores.demandStrength.score}/10 — ${report.scores.demandStrength.justification}`);
        sections.push(`Competition: ${report.scores.competitionDensity.score}/10 — ${report.scores.competitionDensity.justification}`);
        sections.push(`WTP: ${report.scores.willingnessToPay.score}/10 — ${report.scores.willingnessToPay.justification}`);
        sections.push('');
      }

      const contextBlock = sections.join('\n');

      logger.info('Evidence context prepared for agent injection', {
        projectId,
        evidenceCount: evidence.length,
        complaints: complaints.length,
        competitors: competitors.length,
        pricing: pricing.length,
        contextLength: contextBlock.length,
      });

      return {
        hasEvidence: true,
        contextBlock,
        evidenceCount: evidence.length,
        topComplaints,
        topCompetitors,
        topPricing,
      };
    } catch (error) {
      logger.warn('Failed to load evidence context', {
        projectId,
        error: error instanceof Error ? error.message : 'Unknown',
      });
      return empty;
    }
  }

  /**
   * Get evidence items filtered by relevance to a specific card type.
   */
  static async getEvidenceForCardType(projectId: string, cardType: string): Promise<EvidenceItem[]> {
    const context = await this.getEvidenceContext(projectId);
    if (!context.hasEvidence) return [];

    switch (cardType) {
      case 'persona_profile':
        return context.topComplaints; // Complaints → persona pain points
      case 'journey_map':
        return [...context.topComplaints, ...context.topCompetitors].slice(0, 10);
      case 'strategy_insight':
      case 'monetization_analysis':
        return [...context.topPricing, ...context.topCompetitors].slice(0, 10);
      case 'competitor_landscape':
      case 'comparison_matrix':
        return context.topCompetitors;
      case 'wireframe':
        return context.topComplaints.slice(0, 5); // Design inputs from complaints
      default:
        return [...context.topComplaints, ...context.topCompetitors, ...context.topPricing].slice(0, 10);
    }
  }

  /**
   * Generate MVP builder step-specific prompts using validation evidence.
   *
   * Each step receives a tailored prompt that references real market data:
   * - design: top complaints as wireframe inputs
   * - architecture: tech stack based on idea type, audience, and competitor landscape
   * - landing: competitor positioning, validated value props, and pricing evidence
   * - deploy: simple deployment instruction
   */
  static async getMVPStepPrompt(projectId: string, step: string): Promise<string> {
    const context = await this.getEvidenceContext(projectId);
    if (!context.hasEvidence) return '';

    const complaintsText = context.topComplaints
      .slice(0, 5)
      .map((c, i) => `${i + 1}. "${c.snippet.substring(0, 200)}" — Source: ${c.sourceUrl}`)
      .join('\n');
    const competitorsText = context.topCompetitors
      .slice(0, 5)
      .map((c, i) => `${i + 1}. ${c.sourceTitle}: "${c.snippet.substring(0, 150)}" — ${c.sourceUrl}`)
      .join('\n');
    const pricingText = context.topPricing
      .slice(0, 3)
      .map((p, i) => `${i + 1}. ${p.sourceTitle}: "${p.snippet.substring(0, 150)}" — ${p.sourceUrl}`)
      .join('\n');

    switch (step) {
      case 'design':
        return [
          `Create evidence-informed wireframes for an MVP that addresses these ${context.topComplaints.length} REAL user pain points discovered during market validation:`,
          '',
          '=== TOP USER COMPLAINTS ===',
          complaintsText || '(No complaint evidence available)',
          '',
          competitorsText ? `=== COMPETITOR REFERENCE ===\n${competitorsText}\n` : '',
          'REQUIREMENTS:',
          '- Design a maximum of 4-5 key screens (keep it MVP-scoped)',
          '- Every screen must solve at least one of the real complaints listed above',
          '- Reference the source URLs when explaining design decisions',
          '- Identify what competitors get wrong and how your wireframes improve on that',
          '- Prioritize mobile-first if complaints mention mobile/app experience',
        ].filter(Boolean).join('\n');

      case 'architecture':
        return [
          'Recommend a technical architecture and tech stack for this MVP based on the validated market evidence:',
          '',
          '=== USER NEEDS (from real complaints) ===',
          complaintsText || '(No complaint evidence available)',
          '',
          '=== COMPETITOR LANDSCAPE ===',
          competitorsText || '(No competitor evidence available)',
          '',
          pricingText ? `=== PRICING CONTEXT ===\n${pricingText}\n` : '',
          'REQUIREMENTS:',
          '- Recommend frontend framework, backend/API approach, database, and hosting',
          '- Justify choices based on the audience needs and scale implied by the evidence',
          '- Consider what competitors are built with (if visible) and where they have technical gaps',
          '- Optimize for speed-to-market — this is an MVP, not a production system',
          '- Include estimated monthly infrastructure cost for the first 1,000 users',
        ].filter(Boolean).join('\n');

      case 'landing':
        return [
          'Generate landing page copy that positions this product against real competitors using validated evidence:',
          '',
          '=== VALIDATED PAIN POINTS (use as hero copy / value props) ===',
          complaintsText || '(No complaint evidence available)',
          '',
          '=== COMPETITOR POSITIONING ===',
          competitorsText || '(No competitor evidence available)',
          '',
          pricingText ? `=== MARKET PRICING ===\n${pricingText}\n` : '',
          'REQUIREMENTS:',
          '- Hero section: Lead with the #1 validated pain point in the user\'s own words',
          '- Features section: Map each feature to a specific real complaint it solves',
          '- Social proof: Reference the volume of complaints as market demand signal',
          '- Pricing: Position based on the competitor pricing evidence above',
          '- CTA: Focus on early access / waitlist signup for validation',
          '- Keep copy concise — max 5 sections, each with clear heading + 2-3 sentences',
        ].filter(Boolean).join('\n');

      case 'deploy':
        return 'Deploy the generated landing page to a staging URL using Cloudflare Pages. Provide the deployment URL when complete so the founder can share it for early user feedback.';

      default:
        return '';
    }
  }
}
