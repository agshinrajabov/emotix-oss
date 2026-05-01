import { BaseReportTemplate, ReportContext } from './BaseReportTemplate';
import { ReportLayout, ReportSection, VisualElements, ReportType } from '../../types/ReportLayout';
import { PersonaEngine } from '../../framework/persona/PersonaEngine';
import { UnifiedAIService } from '../../framework/integration/UnifiedAIService';
import { logger } from '../../config/logger';

/**
 * Interview Report Template
 * 
 * Handles text-heavy report types:
 * - interview: User interview research
 * - persona: User persona creation
 * - heuristic_evaluation: Heuristic evaluation reports
 * 
 * NO HARDCODED DETECTION - Report type is passed from ReportTemplateFactory
 * which gets it from ReportConfigService (single source of truth).
 * 
 * @author Emotix Team
 * @version 2.0.0 - Professional Architecture Refactor
 */
export class InterviewReportTemplate extends BaseReportTemplate {
  /**
   * Constructor receives reportType from factory - NO detection logic here!
   * @param reportType - The report type (from ReportConfigService)
   * @param context - The report context
   */
  constructor(reportType: ReportType, context: ReportContext) {
    // Simply pass through - no detection logic needed!
    super(reportType, context);
    
    logger.info('📄 InterviewReportTemplate initialized', {
      reportType,
      taskId: context.task?.id,
    });
  }

  getLayout(): ReportLayout {
    const sections: ReportSection[] = [
      {
        id: 'executive-summary',
        title: 'Executive Summary',
        component: 'ExecutiveSummary',
        order: 1,
        width: 'full',
        highlight: true,
        icon: 'file-text',
      },
    ];

    // Conditionally add interview-specific sections
    if (this.reportType === 'interview') {
      sections.push(
        {
          id: 'participant-quotes',
          title: 'Key Participant Quotes',
          component: 'ParticipantQuotes',
          order: 2,
          width: 'half',
          highlight: true,
          collapsible: false,
          icon: 'quote',
        },
        {
          id: 'emotional-journey',
          title: 'Emotional Journey',
          component: 'EmotionalJourney',
          order: 4,
          width: 'full',
          highlight: true,
          icon: 'activity',
        }
      );
    }

    // Always include methodology and artifacts
    sections.push(
      {
        id: 'methodology',
        title: 'Research Methodology',
        component: 'Methodology',
        order: 3,
        width: 'half',
        highlight: false,
        collapsible: true,
        icon: 'settings',
      },
      {
        id: 'artifacts',
        title: this.reportType === 'heuristic_evaluation' ? 'Evaluation Data' : 'Interview Transcripts',
        component: 'Artifacts',
        order: 5,
        width: 'full',
        highlight: false,
        collapsible: true,
        icon: 'file',
      }
    );

    const visualElements: VisualElements = {
      showTimeline: true,
      showMetrics: true,
      showQuotes: true,
      showDiagrams: false,
      showCharts: true,
      showTables: false,
      showImages: false,
    };

    return {
      type: this.reportType, // ✅ Use reportType from constructor (via ReportConfigService)
      theme: {
        ...this.getBaseTheme(),
        spacing: 'comfortable',
      },
      sections,
      visualElements,
      metadata: {
        estimatedReadTime: 8,
        complexity: 'moderate',
        interactive: true,
      },
    };
  }

  protected async generateCustomSections(): Promise<Record<string, any>> {
    const quotes = await this.extractParticipantQuotes();
    const emotionalJourney = await this.analyzeEmotionalJourney();
    const participantProfiles = await this.generateParticipantProfiles();

    return {
      participantQuotes: quotes,
      emotionalJourney,
      participantProfiles,
    };
  }

  protected getExecutiveSummaryPrompt(): string {
    return `Write a compelling executive summary for user interview research. Highlight the most important insights about user needs, pain points, and opportunities discovered through the interviews.`;
  }

  protected getMethodologyPrompt(): string {
    return `Explain the interview methodology used - how participants were selected, interview structure, questions asked, and analysis approach. Make it sound human and reflect your personal approach to user research.`;
  }

  // Helper methods

  private extractInterviewContent(): string {
    // ✅ FIX: Extract from actual content.data.interviews, not just analysis
    const interviewDeliverables = this.context.deliverables.filter(
      (d) => d.type === 'user_interview' || d.type === 'survey_results' || d.type === 'professional_document'
    );

    const interviewMap = new Map<string, string>();
    const analysisParts: string[] = [];

    // Aggregated data for cross-participant analysis
    const participantRoster: string[] = [];
    const allPainPoints = new Map<string, { count: number; participants: string[] }>();
    const topQuotes: Array<{ quote: string; participant: string; role: string }> = [];
    const emotionalPhases: Array<{ participant: string; phase: string; sentiment: string; detail: string }> = [];

    for (const d of interviewDeliverables) {
      const content = d.content as any;
      const interviews = content?.data?.interviews || [];

      if (interviews.length > 0) {
        // Extract from actual interview data
        for (const interview of interviews) {
          const participant = interview.participant;
          const participantName = participant?.name?.trim() || 'Anonymous';
          const participantRole = participant?.occupation || 'User';

          // Build participant roster entry
          const rosterEntry = `${participantName} (${participantRole}${participant?.age ? `, age ${participant.age}` : ''})`;
          if (!participantRoster.includes(rosterEntry)) {
            participantRoster.push(rosterEntry);
          }

          // Only add each participant's interview once to the AI context
          if (interviewMap.has(participantName)) continue;

          const responses = interview.responses || [];

          let interviewText = `\n--- Interview with ${participantName} ---\n`;
          interviewText += `Role: ${participantRole}\n`;

          if (participant?.background) {
            interviewText += `Background: ${participant.background.substring(0, 300)}\n`;
          }

          if (participant?.personality) {
            interviewText += `Personality: ${participant.personality.substring(0, 150)}\n`;
          }

          if (participant?.currentSituation) {
            interviewText += `Current Situation: ${participant.currentSituation.substring(0, 200)}\n`;
          }

          // Pain points with frequency tracking
          if (participant?.painPoints?.length > 0) {
            interviewText += `Pain Points:\n`;
            for (const pp of participant.painPoints.slice(0, 5)) {
              interviewText += `- ${pp}\n`;
              // Track cross-participant pain point frequency
              const normalized = pp.toLowerCase().trim();
              const existing = allPainPoints.get(normalized);
              if (existing) {
                existing.count++;
                if (!existing.participants.includes(participantName)) {
                  existing.participants.push(participantName);
                }
              } else {
                allPainPoints.set(normalized, { count: 1, participants: [participantName] });
              }
            }
          }

          if (participant?.motivations?.length > 0) {
            interviewText += `Motivations:\n`;
            for (const m of participant.motivations.slice(0, 3)) {
              interviewText += `- ${m}\n`;
            }
          }

          if (participant?.goals?.length > 0) {
            interviewText += `Goals:\n`;
            for (const g of participant.goals.slice(0, 3)) {
              interviewText += `- ${typeof g === 'string' ? g : g.goal || g.description || JSON.stringify(g)}\n`;
            }
          }

          // Extract notable quotes from responses (up to 200 chars each, keep 3-5 per participant)
          if (responses.length > 0) {
            interviewText += `Key Responses:\n`;
            let quotesCollected = 0;
            for (const r of responses.slice(0, 7)) {
              const answer = r.answer?.substring(0, 300) || 'No answer';
              interviewText += `Q: ${r.question}\nA: ${answer}\n\n`;

              // Collect best quotes for the cross-participant summary (50-200 chars = substantive but concise)
              if (r.answer && r.answer.length > 50 && r.answer.length <= 500 && quotesCollected < 3) {
                topQuotes.push({
                  quote: r.answer.substring(0, 200),
                  participant: participantName,
                  role: participantRole,
                });
                quotesCollected++;
              }
            }
          }

          // Extract emotional journey data from interview-level annotations
          if (interview.emotionalJourney && Array.isArray(interview.emotionalJourney)) {
            for (const ej of interview.emotionalJourney.slice(0, 4)) {
              emotionalPhases.push({
                participant: participantName,
                phase: ej.phase || ej.stage || 'Unknown',
                sentiment: ej.sentiment || ej.emotion || 'neutral',
                detail: ej.description || ej.detail || '',
              });
            }
          }

          if (interview.insights?.length > 0) {
            interviewText += `Insights:\n`;
            for (const insight of interview.insights.slice(0, 4)) {
              interviewText += `- ${insight.insight || insight}\n`;
              // Collect insight quotes too
              if (insight.quote && topQuotes.length < 8) {
                topQuotes.push({
                  quote: insight.quote.substring(0, 200),
                  participant: participantName,
                  role: participantRole,
                });
              }
            }
          }

          interviewMap.set(participantName, interviewText);
        }
      } else if (d.analysis) {
        // Fallback to analysis field if no structured interviews, only if we don't have better data
        analysisParts.push(`
Analysis from ${d.title}:
${typeof d.analysis === 'string' ? d.analysis : JSON.stringify(d.analysis, null, 2)}
        `.trim());
      }
    }

    // Build enriched content with cross-participant summaries
    const sections: string[] = [];

    // Participant roster
    if (participantRoster.length > 0) {
      sections.push(`\n=== PARTICIPANT ROSTER (${participantRoster.length} participants) ===\n${participantRoster.map((p, i) => `${i + 1}. ${p}`).join('\n')}`);
    }

    // Top quotes with attribution
    if (topQuotes.length > 0) {
      const uniqueQuotes = topQuotes.slice(0, 5);
      sections.push(`\n=== KEY QUOTES ===\n${uniqueQuotes.map(q => `"${q.quote}" -- ${q.participant} (${q.role})`).join('\n')}`);
    }

    // Pain point frequency analysis
    if (allPainPoints.size > 0) {
      const sortedPainPoints = Array.from(allPainPoints.entries())
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 8);
      sections.push(`\n=== PAIN POINTS BY FREQUENCY ===\n${sortedPainPoints.map(([pp, data]) => `- "${pp}" (mentioned by ${data.count} participant${data.count > 1 ? 's' : ''}: ${data.participants.join(', ')})`).join('\n')}`);
    }

    // Emotional journey summary
    if (emotionalPhases.length > 0) {
      sections.push(`\n=== EMOTIONAL JOURNEY DATA ===\n${emotionalPhases.map(ej => `- ${ej.participant} at "${ej.phase}": ${ej.sentiment}${ej.detail ? ` - ${ej.detail.substring(0, 150)}` : ''}`).join('\n')}`);
    }

    // Individual interview details
    sections.push(...Array.from(interviewMap.values()));

    // Analysis fallbacks
    sections.push(...analysisParts);

    return sections.join('\n\n');
  }

  private async extractParticipantQuotes(): Promise<string[]> {
    // ✅ FIX: Extract quotes from actual interview content (not analysis field)
    const quotesMap = new Map<string, string>();
    
    for (const deliverable of this.context.deliverables) {
      if (deliverable.type === 'user_interview' || deliverable.type === 'professional_document') {
        const analysis = deliverable.analysis as any;
        if (analysis?.keyQuotes) {
          analysis.keyQuotes.forEach((q: string) => quotesMap.set(q, q));
        } else if (analysis?.quotes) {
          analysis.quotes.forEach((q: string) => quotesMap.set(q, q));
        }
        
        const content = deliverable.content as any;
        const interviews = content?.data?.interviews || [];
        
        for (const interview of interviews) {
          const participant = interview.participant;
          const responses = interview.responses || [];
          
          for (const response of responses) {
            if (response.answer && response.answer.length > 50 && response.answer.length < 300) {
              const participantName = participant?.name || 'Participant';
              const quoteWithAttr = `"${response.answer}" - ${participantName}`;
              quotesMap.set(quoteWithAttr, quoteWithAttr);
            }
          }
          
          if (interview.insights) {
            for (const insight of interview.insights.slice(0, 2)) {
              if (insight.quote) {
                const quoteWithAttr = `"${insight.quote}" - ${participant?.name || 'Participant'}`;
                quotesMap.set(quoteWithAttr, quoteWithAttr);
              }
            }
          }
        }
      }
    }

    return Array.from(quotesMap.values()).slice(0, 8);
  }

  private async analyzeEmotionalJourney(): Promise<any> {
    // ✅ FIX: Analyze actual emotional patterns from interview content
    const phases: Array<{ phase: string; sentiment: string; description?: string; participants?: string[] }> = [];
    const painPoints: string[] = [];
    const painPointParticipants = new Map<string, string[]>();
    const motivations: string[] = [];
    const emotionalData: Array<{ participant: string; phase: string; sentiment: string; detail: string }> = [];

    for (const deliverable of this.context.deliverables) {
      if (deliverable.type === 'user_interview' || deliverable.type === 'professional_document') {
        const content = deliverable.content as any;
        const interviews = content?.data?.interviews || [];

        for (const interview of interviews) {
          const participant = interview.participant;
          const participantName = participant?.name?.trim() || 'Anonymous';

          // Extract pain points with participant attribution
          if (participant?.painPoints) {
            for (const pp of participant.painPoints.slice(0, 4)) {
              painPoints.push(pp);
              const normalized = pp.toLowerCase().trim();
              const existing = painPointParticipants.get(normalized) || [];
              if (!existing.includes(participantName)) {
                existing.push(participantName);
                painPointParticipants.set(normalized, existing);
              }
            }
          }

          // Extract motivations
          if (participant?.motivations) {
            motivations.push(...participant.motivations.slice(0, 3));
          }

          // Extract interview-level emotional journey annotations
          if (interview.emotionalJourney && Array.isArray(interview.emotionalJourney)) {
            for (const ej of interview.emotionalJourney.slice(0, 4)) {
              emotionalData.push({
                participant: participantName,
                phase: ej.phase || ej.stage || 'Unknown',
                sentiment: ej.sentiment || ej.emotion || 'neutral',
                detail: ej.description || ej.detail || '',
              });
            }
          }
        }
      }
    }

    // Build dynamic emotional journey phases from actual data
    if (emotionalData.length > 0) {
      // Use actual emotional journey data when available
      const phaseMap = new Map<string, { sentiments: string[]; details: string[]; participants: string[] }>();
      for (const ed of emotionalData) {
        const existing = phaseMap.get(ed.phase) || { sentiments: [], details: [], participants: [] };
        existing.sentiments.push(ed.sentiment);
        if (ed.detail) existing.details.push(ed.detail.substring(0, 150));
        if (!existing.participants.includes(ed.participant)) existing.participants.push(ed.participant);
        phaseMap.set(ed.phase, existing);
      }
      for (const [phaseName, data] of phaseMap) {
        // Pick the most common sentiment
        const sentimentCounts = new Map<string, number>();
        for (const s of data.sentiments) {
          sentimentCounts.set(s, (sentimentCounts.get(s) || 0) + 1);
        }
        const dominantSentiment = Array.from(sentimentCounts.entries())
          .sort((a, b) => b[1] - a[1])[0]?.[0] || 'neutral';

        phases.push({
          phase: phaseName,
          sentiment: dominantSentiment,
          description: data.details[0] || `Reported by ${data.participants.join(', ')}`,
          participants: data.participants,
        });
      }
    } else if (painPoints.length > 0 || motivations.length > 0) {
      // Synthesize phases from pain points and motivations
      phases.push({
        phase: 'Discovery',
        sentiment: 'curious',
        description: 'Users exploring the product with initial expectations',
      });

      if (painPoints.length > 0) {
        // Use the most frequently reported pain point as the challenge description
        const topPainPoint = Array.from(painPointParticipants.entries())
          .sort((a, b) => b[1].length - a[1].length)[0];
        phases.push({
          phase: 'Challenges',
          sentiment: 'frustrated',
          description: topPainPoint
            ? `${topPainPoint[0]} (reported by ${topPainPoint[1].join(', ')})`
            : painPoints[0] || 'Users encountering friction points',
          participants: topPainPoint ? topPainPoint[1] : undefined,
        });

        // Add a second challenge phase if there are distinct pain points
        if (painPointParticipants.size > 1) {
          const secondPainPoint = Array.from(painPointParticipants.entries())
            .sort((a, b) => b[1].length - a[1].length)[1];
          if (secondPainPoint) {
            phases.push({
              phase: 'Secondary Friction',
              sentiment: 'confused',
              description: `${secondPainPoint[0]} (reported by ${secondPainPoint[1].join(', ')})`,
              participants: secondPainPoint[1],
            });
          }
        }
      }

      phases.push({
        phase: 'Understanding',
        sentiment: 'engaged',
        description: 'Users developing familiarity with features',
      });

      if (motivations.length > 0) {
        phases.push({
          phase: 'Goals',
          sentiment: 'hopeful',
          description: motivations[0] || 'Users working toward their objectives',
        });
      }
    } else {
      // Fallback to generic phases
      phases.push(
        { phase: 'Initial Contact', sentiment: 'curious' },
        { phase: 'Exploration', sentiment: 'engaged' },
        { phase: 'Challenge Discovery', sentiment: 'frustrated' },
        { phase: 'Solution Understanding', sentiment: 'hopeful' }
      );
    }

    // Build enriched pain points with participant attribution
    const enrichedPainPoints = Array.from(painPointParticipants.entries())
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 7)
      .map(([pp, participants]) => ({
        painPoint: pp,
        frequency: participants.length,
        reportedBy: participants,
      }));

    return {
      phases,
      painPoints: enrichedPainPoints.length > 0
        ? enrichedPainPoints
        : [...new Set(painPoints)].slice(0, 5),
      motivations: [...new Set(motivations)].slice(0, 5),
    };
  }

  private async generateParticipantProfiles(): Promise<any[]> {
    // ✅ FIX: Extract and deduplicate participant profiles from interview content
    const profileMap = new Map<string, any>();
    
    for (const deliverable of this.context.deliverables) {
      if (deliverable.type === 'user_interview' || deliverable.type === 'professional_document') {
        const content = deliverable.content as any;
        const interviews = content?.data?.interviews || [];
        
        for (const interview of interviews) {
          const participant = interview.participant;
          
          if (participant && participant.name) {
            const name = participant.name.trim();
            const existing = profileMap.get(name);
            
            if (existing) {
              // Merge attributes for existing participant
              if (!existing.age && participant.age) existing.age = participant.age;
              if (!existing.role && participant.occupation) existing.role = participant.occupation;
              
              // Combine and unique pain points
              const currentPainPoints = new Set(existing.painPoints);
              (participant.painPoints || []).forEach((pp: string) => currentPainPoints.add(pp));
              existing.painPoints = Array.from(currentPainPoints).slice(0, 3);
              
              // Combine and unique motivations
              const currentMotivations = new Set(existing.motivations);
              (participant.motivations || []).forEach((m: string) => currentMotivations.add(m));
              existing.motivations = Array.from(currentMotivations).slice(0, 3);
            } else {
              // Create new entry
              profileMap.set(name, {
                id: `P${profileMap.size + 1}`,
                name: name,
                role: participant.occupation || 'User',
                age: participant.age || null,
                background: participant.background?.substring(0, 200) || null,
                personality: participant.personality?.substring(0, 150) || null,
                context: participant.currentSituation?.substring(0, 200) || 'Interview participant',
                painPoints: participant.painPoints?.slice(0, 3) || [],
                motivations: participant.motivations?.slice(0, 3) || [],
              });
            }
          }
        }
      }
    }
    
    const profiles = Array.from(profileMap.values());
    
    // If no actual profiles found, return generic ones
    if (profiles.length === 0) {
      const interviewCount = this.context.deliverables.filter(
        (d) => d.type === 'user_interview'
      ).length;
      
      return Array.from({ length: Math.min(interviewCount || 1, 5) }, (_, i) => ({
        id: `P${i + 1}`,
        role: 'User',
        context: 'Interview participant',
      }));
    }
    
    return profiles.slice(0, 8); // Limit to 8 profiles
  }

  /**
   * 🏗️ GENERATE DYNAMIC SECTIONS
   * Implementation for Interview, Persona, and Heuristic Evaluation - now uses centralized completeWithJson
   */
  protected async generateDynamicSections(): Promise<any[]> {
    const persona = PersonaEngine.buildPersona(this.context.agent);
    const interviewContent = this.extractInterviewContent();
    const projectContext = this.buildProjectContext();

    // Define suggested sections based on report type to guide the AI
    let suggestedSections = '';
    if (this.reportType === 'interview') {
      suggestedSections = 'User Pain Points, Behavioral Patterns, Feature Requests, Accessibility Notes';
    } else if (this.reportType === 'persona') {
      suggestedSections = 'User Archetypes, Core Motivations, Technology Adoption, Emotional Drivers';
    } else if (this.reportType === 'heuristic_evaluation') {
      suggestedSections = 'Heuristic Violations, Severity Analysis, Quick Wins, Long-term UX Improvements';
    }

    const deploymentUrl = this.context.deliverables.find(d => d.content?.metadata?.deploymentUrl)?.content.metadata.deploymentUrl;

    return this.completeWithJson<any[]>({
      taskTitle: `Interview Dynamic Sections - ${this.context.task.title}`,
      prompt: `
${projectContext}

Based on the research results for "${this.context.task.title}" (Type: ${this.reportType}), generate 5-7 dynamic report sections.
${deploymentUrl ? `\n**LIVE DEPLOYMENT URL:** ${deploymentUrl}\n(Please reference this live prototype/site in the report where relevant)\n` : ''}
The research data includes:
${interviewContent.substring(0, 15000)}

**GOAL:** Create a comprehensive research synthesis.

**REQUIRED CORE SECTIONS:**
1. "Key Findings": 5-7 numbered analytical findings (Title - Bullet).
2. "Deep Insights": 3-5 psychological or behavioral patterns.
3. "Executive Recommendations": 4-6 prioritized, actionable items. Reference specific interview participant quotes by name when making recommendations. Cite specific pain points discovered (not generic "user pain points").
4. "Strategic Next Steps": 3-5 immediate concrete actions. **CRITICAL: NEVER use placeholders like "[specific date]". Use relative timelines (e.g., "Next week", "Phase 2") or milestones.**

**CITATION RULES:**
- When referencing a pain point, name the specific pain point and which participant(s) reported it.
- When making a recommendation, tie it to a specific quote or finding from the data above.
- Do NOT use generic phrases like "users reported issues" — instead say e.g. "Sarah Chen (Product Manager) noted that 'the onboarding flow takes too many steps'".
- Each recommendation must cite at least one specific pain point by name, not generic "user pain points".

**OPTIONAL THEMES:**
${suggestedSections ? `Suggested additional themes: ${suggestedSections}` : ''}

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
        { "title": "Navigation Issues", "body": "Users consistently struggled to find the settings menu.", "tag": "high_priority" }
      ]
    }
  ]
}

Write as ${persona.name}. Focus on human-centric insights.
      `,
      fallback: [],
      complexity: 'complex',
      temperature: 0.7,
      extractKey: 'sections',
    });
  }
}

