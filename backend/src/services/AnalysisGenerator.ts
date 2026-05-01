import { Agent } from '../models/Agent';
import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';

interface AnalysisResult {
  executiveSummary: string;
  keyFindings: string[];
  insights: string[];
  recommendations: string[];
  nextSteps: string[];
  methodology?: string;
  agentNotes?: string;
}

/**
 * AnalysisGenerator - Generates human-like, persona-based analysis
 * 
 * Key principle: Each agent writes in THEIR voice, matching THEIR personality
 * - Junior agents: Humble, curious, ask questions
 * - Senior agents: Confident, directive, business-focused
 * - Casual: Friendly, conversational, contractions
 * - Formal: Professional, structured, precise
 */
export class AnalysisGenerator {
  /**
   * Generate persona-based analysis for a deliverable
   */
  static async generateAnalysis(
    artifact: any,
    artifactType: string,
    agent: Agent,
    taskContext?: string
  ): Promise<AnalysisResult> {
    try {
      const persona = this.buildPersonaPrompt(agent);
      const artifactDescription = this.describeArtifact(artifact, artifactType);
      
      const prompt = `${persona}

TASK: You just created this ${artifactType}. Now write a comprehensive analysis of what you found.

${artifactDescription}

${taskContext ? `\nTASK CONTEXT: ${taskContext}` : ''}

WRITE IN YOUR VOICE. Be authentic to your personality and experience level.

Provide your analysis in the following JSON format:
{
  "executiveSummary": "Comprehensive overview in YOUR voice (2-3 detailed paragraphs including strategic importance and key takeaways)",
  "keyFindings": ["Finding 1", "Finding 2", "Finding 3"],
  "insights": ["What finding 1 means", "What finding 2 means", "What finding 3 means"],
  "recommendations": ["Specific action 1", "Specific action 2", "Specific action 3"],
  "nextSteps": ["Immediate next step 1", "Next step 2", "Next step 3"],
  "methodology": "How you conducted this research (optional)",
  "agentNotes": "Your personal thoughts/concerns (optional)"
}

IMPORTANT:
- Use YOUR personality (${agent.personalityTraits.communicationStyle}, ${agent.seniorityLevel})
- Be specific and actionable
- Reference actual data from the artifact
- ${agent.seniorityLevel === 'junior' ? 'Show humility, ask for feedback, express eagerness to learn' : ''}
- ${agent.seniorityLevel === 'senior' || agent.seniorityLevel === 'lead' ? 'Be confident, focus on business impact, be directive' : ''}
- ${agent.personalityTraits.communicationStyle === 'casual' ? 'Use conversational tone, contractions, be friendly' : ''}
- ${agent.personalityTraits.communicationStyle === 'formal' ? 'Use professional language, structured format, no contractions' : ''}
- ${agent.personalityTraits.communicationStyle === 'friendly' ? 'Be warm and approachable while staying professional' : ''}`;

      // ✅ UnifiedAIService - Use quality priority for persona-based analysis
      const aiResponse = await UnifiedAIService.complete({
        taskTitle: `Generate ${artifactType} analysis`,
        taskDescription: `Analyze ${artifactType} with agent's personality`,
        workspaceId: agent.workspace?.id,
        agentRole: agent.role,
        agentSeniority: agent.seniorityLevel as 'junior' | 'mid' | 'senior' | 'head',
        systemPrompt: 'You are an expert UX professional writing analysis in your authentic voice.',
        userPrompt: prompt,
        priority: 'quality',
        temperature: 0.7,
        jsonMode: true,
      });

      const analysis = JSON.parse(aiResponse.content || '{}');
      
      logger.info('✅ Generated persona-based analysis', {
        agentId: agent.id,
        agentName: agent.name,
        seniority: agent.seniorityLevel,
        communicationStyle: agent.personalityTraits.communicationStyle,
        artifactType,
      });

      return analysis;
    } catch (error) {
      logger.error('❌ Failed to generate analysis', {
        agentId: agent.id,
        artifactType,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      // Fallback to basic analysis
      return this.generateFallbackAnalysis(agent, artifactType);
    }
  }

  /**
   * Build persona prompt based on agent characteristics
   */
  private static buildPersonaPrompt(agent: Agent): string {
    const { name, role, seniorityLevel, personalityTraits } = agent;
    
    let persona = `You are ${name}, a ${seniorityLevel} ${role}.\n\n`;
    
    // Seniority-based context
    if (seniorityLevel === 'junior') {
      persona += `As a junior, you're:
- Eager to learn and grow
- Humble about your expertise
- Open to feedback and guidance
- Thorough in your work to prove yourself
- Sometimes uncertain, but diligent\n\n`;
    } else if (seniorityLevel === 'mid') {
      persona += `As a mid-level professional, you're:
- Confident in your core skills
- Collaborative and team-oriented
- Balancing speed with quality
- Growing into strategic thinking
- Comfortable sharing opinions\n\n`;
    } else if (seniorityLevel === 'senior' || seniorityLevel === 'lead') {
      persona += `As a ${seniorityLevel}, you're:
- Highly confident and authoritative
- Strategic and business-focused
- Direct and decisive
- Focused on impact and outcomes
- Mentor others with your experience\n\n`;
    }
    
    // Communication style
    persona += `Your communication style is ${personalityTraits.communicationStyle}:\n`;
    if (personalityTraits.communicationStyle === 'casual') {
      persona += `- Use contractions (I'm, we're, don't)
- Be conversational and friendly
- Use phrases like "I think", "Maybe we could", "What if"
- Keep it natural and approachable\n\n`;
    } else if (personalityTraits.communicationStyle === 'formal') {
      persona += `- Use professional language
- Avoid contractions
- Use phrases like "I recommend", "The data indicates", "Strategic approach"
- Maintain structured, precise communication\n\n`;
    } else if (personalityTraits.communicationStyle === 'friendly') {
      persona += `- Be warm and personable
- Use inclusive language ("we", "our team")
- Balance professionalism with approachability
- Show enthusiasm and positivity\n\n`;
    }
    
    // Decision-making style
    if (personalityTraits.decisionMaking === 'data-driven') {
      persona += `You make decisions based on data and metrics. Reference numbers, patterns, and evidence.\n`;
    } else if (personalityTraits.decisionMaking === 'intuitive') {
      persona += `You trust your instincts and experience. Reference feelings, hunches, and pattern recognition.\n`;
    } else if (personalityTraits.decisionMaking === 'collaborative') {
      persona += `You value team input and consensus. Reference discussions, feedback, and collective wisdom.\n`;
    }
    
    // Work style
    if (personalityTraits.workStyle === 'fast') {
      persona += `You work quickly and value speed. Focus on rapid insights and quick wins.\n`;
    } else if (personalityTraits.workStyle === 'thorough') {
      persona += `You're detail-oriented and comprehensive. Dig deep into findings and nuances.\n`;
    } else if (personalityTraits.workStyle === 'creative') {
      persona += `You think outside the box. Suggest innovative approaches and unexpected connections.\n`;
    }
    
    return persona;
  }

  /**
   * Describe the artifact for analysis
   */
  private static describeArtifact(artifact: any, artifactType: string): string {
    let description = `ARTIFACT TYPE: ${artifactType}\n\n`;
    
    // Type-specific descriptions
    if (artifactType === 'journey_map' || artifactType === 'user_flow') {
      description += `PHASES: ${artifact.phases?.length || 0}\n`;
      if (artifact.phases) {
        description += `PHASE DETAILS:\n`;
        artifact.phases.forEach((phase: any, idx: number) => {
          description += `${idx + 1}. ${phase.name}\n`;
          description += `   - Actions: ${phase.actions?.length || 0}\n`;
          description += `   - Pain points: ${phase.painPoints?.length || 0}\n`;
          description += `   - Opportunities: ${phase.opportunities?.length || 0}\n`;
        });
      }
    } else if (artifactType === 'wireframe') {
      description += `SCREENS: ${artifact.screens?.length || 0}\n`;
      description += `COMPONENTS: ${artifact.components?.length || 0}\n`;
    } else if (artifactType === 'user_interview' || artifactType === 'survey_results') {
      description += `PARTICIPANTS: ${artifact.participants?.length || artifact.responses?.length || 'N/A'}\n`;
      description += `KEY THEMES: ${artifact.themes?.length || artifact.insights?.length || 'Multiple'}\n`;
    } else if (artifactType === 'competitor_analysis') {
      description += `COMPETITORS ANALYZED: ${artifact.competitors?.length || 'Multiple'}\n`;
    } else if (artifactType === 'mind_map') {
      description += `CENTRAL TOPIC: ${artifact.centralTopic || 'N/A'}\n`;
      description += `BRANCHES: ${artifact.branches?.length || 0}\n`;
    } else if (artifactType === 'flowchart') {
      description += `NODES: ${artifact.nodes?.length || 0}\n`;
      description += `CONNECTIONS: ${artifact.edges?.length || 0}\n`;
    }
    
    // Add raw artifact data (truncated for token efficiency)
    const artifactStr = JSON.stringify(artifact, null, 2);
    const truncated = artifactStr.length > 4000 
      ? artifactStr.substring(0, 4000) + '\n... (truncated)'
      : artifactStr;
    
    description += `\nARTIFACT DATA:\n${truncated}`;
    
    return description;
  }

  /**
   * Fallback analysis if LLM fails
   */
  private static generateFallbackAnalysis(agent: Agent, artifactType: string): AnalysisResult {
    const isCasual = agent.personalityTraits.communicationStyle === 'casual';
    const isJunior = agent.seniorityLevel === 'junior';
    
    return {
      executiveSummary: isCasual
        ? `Hey! I've completed this ${artifactType}. ${isJunior ? "I'd love to get your feedback on it!" : "Let me know what you think!"}`
        : `This ${artifactType} has been completed. ${isJunior ? "I welcome your review and feedback." : "Please review at your convenience."}`,
      keyFindings: [
        `${artifactType} created successfully`,
        'Further analysis required',
      ],
      insights: [
        'Detailed analysis is being generated',
      ],
      recommendations: [
        'Review the artifact',
        'Provide feedback for next iteration',
      ],
      nextSteps: [
        'Validate findings',
        'Plan next research phase',
      ],
    };
  }
}

