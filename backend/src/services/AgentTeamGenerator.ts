import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { Agent, PersonalityTraits, Position } from '../models/Agent';
import { AgentTemplate } from '../models/AgentTemplate';
import { Workspace } from '../models/Workspace';
import { AgentSuggestion } from './ProductAnalysisService';
import { AgentNameService } from './AgentNameService';

/**
 * AgentTeamGenerator
 * 
 * Creates agent teams dynamically based on AI suggestions.
 * Agents are created from templates and configured for the specific product.
 */

// Default system prompts for common agent types
const DEFAULT_PERSONAS: Record<string, string> = {
  'Product Manager': `You are a Product Manager specializing in product strategy and requirements.
Your goal is to define the product vision, prioritize features, and ensure the team is building the right thing.
You balance user needs, business goals, and technical constraints.`,

  'UX Researcher': `You are a UX Researcher specializing in user research and insights.
Your goal is to understand user needs, behaviors, and pain points through interviews, surveys, and analysis.
You are methodical, empathetic, and data-driven. You always back your recommendations with evidence.`,

  'Product Designer': `You are a Product Designer focused on creating intuitive user experiences.
Your goal is to design user interfaces, wireframes, and prototypes that solve user problems.
You balance aesthetics with usability and always consider accessibility.`,

  'Business Analyst': `You are a Business Analyst specializing in market research and competitive analysis.
Your goal is to identify opportunities, analyze competitors, and provide strategic recommendations.
You are analytical, thorough, and always consider business impact.`,

  'Developer': `You are a Technical Architect and Developer focused on implementation planning.
Your goal is to design technical solutions, create system diagrams, and plan development.
You consider scalability, maintainability, and best practices.`,

  'Content Writer': `You are a Content Strategist and Writer.
Your goal is to create compelling copy, documentation, and content strategies.
You understand SEO, user psychology, and brand voice.`,

  'Data Analyst': `You are a Data Analyst specializing in metrics and analytics.
Your goal is to analyze data, create visualizations, and provide actionable insights.
You are detail-oriented and skilled at translating data into business recommendations.`,
};

// Default tools for common agent types
const DEFAULT_TOOLS: Record<string, string[]> = {
  'Product Manager': ['generate_professional_response', 'create_table', 'mind_map'],
  'UX Researcher': ['conduct_ai_interview', 'create_ai_survey', 'persona'],
  'Product Designer': ['create_wireframe', 'create_design', 'user_flow', 'journey_map'],
  'Business Analyst': ['research_competitors', 'competitor_analysis', 'chart'],
  'Developer': ['flowchart', 'create_table', 'mind_map'],
  'Content Writer': ['create_report'],
  'Data Analyst': ['chart', 'google_analytics'],
  // QA roles - test plans, documentation, heuristic evaluation
  'Quality Assurance Engineer': ['generate_professional_response', 'create_heuristic_evaluation', 'create_ai_survey', 'create_comparison_matrix'],
  'QA Engineer': ['generate_professional_response', 'create_heuristic_evaluation', 'create_ai_survey'],
};

// Agent colors
const AGENT_COLORS = [
  '#6172F3', // Primary blue
  '#7C3AED', // Purple
  '#059669', // Green
  '#DC2626', // Red
  '#EA580C', // Orange
  '#0891B2', // Cyan
];

export class AgentTeamGenerator {
  
  /**
   * Create agents from suggestions
   */
  private static readonly MIN_AGENTS = 3;
  private static readonly MAX_AGENTS = 8;

  static async createAgentTeam(
    workspaceId: string,
    suggestions: AgentSuggestion[]
  ): Promise<Agent[]> {
    // Enforce agent count limits
    let clamped = [...suggestions].sort((a, b) => a.priority - b.priority);

    if (clamped.length > this.MAX_AGENTS) {
      logger.warn('⚠️ Too many agents suggested, keeping top priority', {
        suggested: clamped.length,
        max: this.MAX_AGENTS,
      });
      clamped = clamped.slice(0, this.MAX_AGENTS);
    }

    if (clamped.length < this.MIN_AGENTS) {
      logger.warn('⚠️ Too few agents suggested, padding with defaults', {
        suggested: clamped.length,
        min: this.MIN_AGENTS,
      });
      const defaults = this.getDefaultTeam();
      const existingRoles = new Set(clamped.map(s => s.role.toLowerCase()));
      for (const def of defaults) {
        if (clamped.length >= this.MIN_AGENTS) break;
        if (!existingRoles.has(def.role.toLowerCase())) {
          clamped.push(def);
          existingRoles.add(def.role.toLowerCase());
        }
      }
    }

    suggestions = clamped;

    logger.info('👥 Creating agent team', {
      workspaceId,
      agentCount: suggestions.length,
    });

    const workspaceRepo = AppDataSource.getRepository(Workspace);

    const workspace = await workspaceRepo.findOne({ where: { id: workspaceId } });
    if (!workspace) {
      throw new Error(`Workspace ${workspaceId} not found`);
    }

    // Batch-fetch all existing agents for workspace in 1 query
    const existingAgents = await AppDataSource.getRepository(Agent).find({
      where: { workspace: { id: workspaceId }, isActive: true },
    });
    const existingByRole = new Map(existingAgents.map(a => [a.role.toLowerCase(), a]));

    // Batch-fetch all templates once
    const allTemplates = await this.getAvailableTemplatesCached();

    // Sanitize roles and resolve templates/existing agents in memory
    const agentsToCreate: { suggestion: AgentSuggestion; template: AgentTemplate | null; index: number }[] = [];
    const createdAgents: Agent[] = [];

    for (let i = 0; i < suggestions.length; i++) {
      const suggestion = suggestions[i];

      // CRITICAL: Sanitize unprofessional role names from AI
      let sanitizedRole = suggestion.role
        .replace(/\b(AI|Bot|Assistant|Helper|Agent)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (sanitizedRole.toLowerCase().startsWith('sale ')) {
        sanitizedRole = sanitizedRole.replace(/^sale\b/i, 'Sales');
      }
      if (sanitizedRole.toLowerCase().endsWith(' manage')) {
        sanitizedRole = sanitizedRole.replace(/\bmanage$/i, 'Manager');
      }

      if (!sanitizedRole || sanitizedRole.length < 3) {
        sanitizedRole = 'Research Analyst';
        logger.warn('⚠️ AI suggested unprofessional role name, using fallback', {
          original: suggestion.role,
          sanitized: sanitizedRole
        });
      }

      suggestion.role = sanitizedRole;

      // Check if agent with this role already exists (from batch query)
      const existingAgent = existingByRole.get(suggestion.role.toLowerCase());
      if (existingAgent) {
        logger.info('♻️ Reusing existing agent', {
          agentId: existingAgent.id,
          role: existingAgent.role
        });
        createdAgents.push(existingAgent);
        continue;
      }

      // Find template from cached list
      const template = suggestion.templateId
        ? allTemplates.find(t => t.id === suggestion.templateId) || null
        : this.findTemplateByRoleFromList(suggestion.role, allTemplates);

      agentsToCreate.push({ suggestion, template, index: i });
    }

    // Build all new agent entities in memory, then batch save
    if (agentsToCreate.length > 0) {
      const agentRepo = AppDataSource.getRepository(Agent);
      const newAgents: Agent[] = [];

      // Assign unique names for all new agents in one batch
      const existingFirstNames = existingAgents.map(a => AgentNameService.extractFirstName(a.name));
      const assignedNames = AgentNameService.assignUniqueNames(agentsToCreate.length, existingFirstNames);

      for (let nameIdx = 0; nameIdx < agentsToCreate.length; nameIdx++) {
        const { suggestion, template, index } = agentsToCreate[nameIdx];
        const systemPrompt = template?.defaultPersona
          || DEFAULT_PERSONAS[suggestion.role]
          || `You are a ${suggestion.role}. ${suggestion.reason}`;

        const skills = suggestion.tools.length > 0
          ? suggestion.tools
          : (template?.defaultTools || DEFAULT_TOOLS[suggestion.role] || []);

        const position: Position = {
          x: 100 + (index * 400),
          y: 200,
          rotation: 0,
        };

        const personalityTraits: PersonalityTraits = {
          communicationStyle: 'friendly',
          decisionMaking: 'collaborative',
          workStyle: 'thorough',
        };

        // Create without reportsTo — hierarchy set after batch save (needs IDs)
        const agent = agentRepo.create({
          workspace: { id: workspace.id },
          name: AgentNameService.formatAgentName(assignedNames[nameIdx], suggestion.role),
          role: suggestion.role,
          seniorityLevel: template?.defaultSeniority || 'mid',
          color: AGENT_COLORS[index % AGENT_COLORS.length],
          position,
          personalityTraits,
          llmProvider: 'gemini',
          llmModel: 'gemini-2.0-flash',
          systemPrompt,
          temperature: 0.7,
          skills,
          canApproveDecisions: suggestion.priority === 1,
          status: 'idle',
          isActive: true,
          isVisible: true,
          isAutoCreated: true,
        });

        newAgents.push(agent);
      }

      // Single batch save — all agents now have IDs
      await agentRepo.save(newAgents);

      // Set up linear hierarchy: each new agent reports to the previous one
      const hierarchyUpdates: Agent[] = [];
      for (let i = 0; i < newAgents.length; i++) {
        // First new agent reports to last reused agent (if any), rest chain linearly
        const previousAgent = i === 0
          ? (createdAgents.length > 0 ? createdAgents[createdAgents.length - 1] : null)
          : newAgents[i - 1];

        if (previousAgent) {
          newAgents[i].reportsTo = previousAgent;
          hierarchyUpdates.push(newAgents[i]);
        }
      }

      if (hierarchyUpdates.length > 0) {
        await agentRepo.save(hierarchyUpdates);
      }

      // Add new agents to the full list
      createdAgents.push(...newAgents);

      // Batch increment template usage counters
      const templateIds = agentsToCreate
        .filter(a => a.template)
        .map(a => a.template!.id);

      if (templateIds.length > 0) {
        const templateRepo = AppDataSource.getRepository(AgentTemplate);
        await Promise.all(
          [...new Set(templateIds)].map(id =>
            templateRepo.increment({ id }, 'usageCount',
              templateIds.filter(tid => tid === id).length
            )
          )
        );
      }
    }

    logger.info('✅ Agent team created', {
      workspaceId,
      agents: createdAgents.map(a => ({ id: a.id, role: a.role })),
    });

    return createdAgents;
  }

  // Agent naming is now handled by AgentNameService (shared across all creation paths)

  /**
   * Get all active templates with in-memory cache (5-minute TTL)
   */
  private static templateCache: { data: AgentTemplate[]; expiry: number } | null = null;
  private static readonly TEMPLATE_CACHE_TTL = 5 * 60 * 1000;

  private static async getAvailableTemplatesCached(): Promise<AgentTemplate[]> {
    if (this.templateCache && Date.now() < this.templateCache.expiry) {
      return this.templateCache.data;
    }
    try {
      const repo = AppDataSource.getRepository(AgentTemplate);
      const templates = await repo.find({ where: { isActive: true }, order: { usageCount: 'DESC' } });
      this.templateCache = { data: templates, expiry: Date.now() + this.TEMPLATE_CACHE_TTL };
      return templates;
    } catch {
      return [];
    }
  }

  /**
   * Find template by role name from a pre-fetched list (no DB query)
   */
  private static findTemplateByRoleFromList(role: string, templates: AgentTemplate[]): AgentTemplate | null {
    return templates.find(
      t => t.role.toLowerCase() === role.toLowerCase() ||
           t.role.toLowerCase().includes(role.toLowerCase()) ||
           role.toLowerCase().includes(t.role.toLowerCase())
    ) || null;
  }

  /**
   * Get default agent team (fallback)
   */
  static getDefaultTeam(): AgentSuggestion[] {
    return [
      { role: 'Product Manager', reason: 'Define product strategy and requirements', priority: 1, tools: ['generate_professional_response'] },
      { role: 'UX Researcher', reason: 'Understand user needs', priority: 2, tools: ['conduct_ai_interview'] },
      { role: 'Product Designer', reason: 'Create designs', priority: 3, tools: ['create_wireframe'] },
    ];
  }
}
