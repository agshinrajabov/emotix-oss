import { AppDataSource } from '../config/database';
import { WorkflowTemplate, WorkflowNodeDefinition, WorkflowEdgeDefinition } from '../models/WorkflowTemplate';
import { WorkflowExecution, WorkflowStatus, NodeExecutionState, WorkflowContext } from '../models/WorkflowExecution';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { Agent } from '../models/Agent';
import { Deliverable } from '../models/Deliverable';
import { TaskDeliveryPackage } from '../models/TaskDeliveryPackage';
import { logger } from '../config/logger';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { SemanticToolSelector } from './SemanticToolSelector';
import { Repository, In } from 'typeorm';

/**
 * 🔍 Agent Resolution Result
 * Tracks how an agent was resolved for a workflow node, enabling full traceability
 */
export interface AgentResolutionResult {
  status: 'resolved' | 'fallback_used' | 'failed';
  agentId: string | null;
  agentRole: string | null;
  resolvedRole: string;          // The role that was searched for
  originalRole: string;          // The original requested role
  fallbackReason?: string;       // Why fallback was used
  matchType: 'exact' | 'normalized' | 'keyword' | 'semantic' | 'any_available' | 'none';
  attemptLog: {
    step: string;
    query: string;
    result: 'found' | 'not_found';
  }[];
}

/**
 * 🧠 Semantic Role Mappings
 * Maps similar roles to help find the best agent when exact match fails
 */
const SEMANTIC_ROLE_MAPPINGS: Record<string, string[]> = {
  'marketing_specialist': ['digital marketer', 'marketing manager', 'growth specialist', 'campaign manager', 'meta ads specialist'],
  'ux_designer': ['ui designer', 'product designer', 'interface designer', 'visual designer', 'experience designer'],
  'ux_researcher': ['user researcher', 'research analyst', 'usability expert', 'research specialist'],
  'qa_engineer': ['quality assurance', 'test engineer', 'tester', 'qa specialist', 'quality analyst'],
  'developer': ['software engineer', 'programmer', 'coder', 'full stack developer', 'backend developer', 'frontend developer'],
  'product_manager': ['product owner', 'pm', 'product lead'],
  'data_analyst': ['business analyst', 'analytics specialist', 'data scientist'],
  'copywriter': ['content writer', 'content creator', 'content strategist'],
};

/**
 * WorkflowExecutionService
 * 
 * Core engine for executing agent workflows.
 * Handles:
 * - Starting workflows from templates
 * - Sequential/parallel node execution
 * - Context passing between nodes
 * - Pause/resume/stop controls
 * - Real-time status updates via WebSocket
 */
export class WorkflowExecutionService {
  private templateRepo: Repository<WorkflowTemplate>;
  private executionRepo: Repository<WorkflowExecution>;
  private taskRepo: Repository<Task>;
  private agentRepo: Repository<Agent>;
  private deliverableRepo: Repository<Deliverable>;
  private projectRepo: Repository<Project>;

  constructor() {
    this.templateRepo = AppDataSource.getRepository(WorkflowTemplate);
    this.executionRepo = AppDataSource.getRepository(WorkflowExecution);
    this.taskRepo = AppDataSource.getRepository(Task);
    this.agentRepo = AppDataSource.getRepository(Agent);
    this.deliverableRepo = AppDataSource.getRepository(Deliverable);
    this.projectRepo = AppDataSource.getRepository(Project);
  }

  /**
   * 🔧 Extract summary from deliverable content
   * Checks multiple possible locations since different tools store data differently
   */
  private extractSummaryFromContent(content: any, type?: string): string {
    if (!content) return '';
    
    // 1. Check root level summary
    if (content.summary && typeof content.summary === 'string') {
      return content.summary.substring(0, 500);
    }
    
    // 2. Check data.summary
    if (content.data?.summary && typeof content.data.summary === 'string') {
      return content.data.summary.substring(0, 500);
    }
    
    // 3. Check data.executiveSummary
    if (content.data?.executiveSummary && typeof content.data.executiveSummary === 'string') {
      return content.data.executiveSummary.substring(0, 500);
    }
    
    // 4. If data is a string (markdown/text), extract first meaningful paragraph
    if (typeof content.data === 'string') {
      // Skip if it's SVG or XML
      if (content.data.startsWith('<?xml') || content.data.startsWith('<svg')) {
        return type === 'erd' ? 'Database schema diagram with entity relationships' : 'Visual diagram';
      }
      // Extract first paragraph, removing markdown headers
      const text = content.data
        .replace(/^#+\s*/gm, '') // Remove markdown headers
        .replace(/\*\*/g, '')    // Remove bold markers
        .split('\n\n')
        .find((p: string) => p.trim().length > 20);
      return text?.substring(0, 500) || '';
    }
    
    // 5. Check data.description
    if (content.data?.description && typeof content.data.description === 'string') {
      return content.data.description.substring(0, 500);
    }
    
    // 6. Check data.title for flows/diagrams
    if (content.data?.title && typeof content.data.title === 'string') {
      return `${type || 'Deliverable'}: ${content.data.title}`;
    }
    
    return '';
  }

  /**
   * 🔧 Extract key insights from deliverable content
   */
  private extractKeyInsightsFromContent(content: any): string[] {
    if (!content) return [];
    const insights: string[] = [];
    
    if (content.data?.keyInsights?.length) insights.push(...content.data.keyInsights);
    if (content.data?.insights?.length) insights.push(...content.data.insights);
    if (content.data?.findings?.length) insights.push(...content.data.findings);
    if (content.keyInsights?.length) insights.push(...content.keyInsights);
    if (content.insights?.length) insights.push(...content.insights);
    
    // Extract from markdown if data is string
    if (typeof content.data === 'string' && !content.data.startsWith('<')) {
      const match = content.data.match(/(?:Key Findings|Key Insights|Findings)[:\s]*\n((?:[-*]\s*.+\n?)+)/i);
      if (match) {
        const bullets = match[1].match(/[-*]\s*(.+)/g);
        if (bullets) insights.push(...bullets.map((b: string) => b.replace(/^[-*]\s*/, '').trim()).slice(0, 5));
      }
    }
    
    return [...new Set(insights)].slice(0, 10);
  }

  /**
   * 🔧 Extract recommendations from deliverable content
   */
  private extractRecommendationsFromContent(content: any): string[] {
    if (!content) return [];
    const recommendations: string[] = [];
    
    if (content.data?.recommendations?.length) recommendations.push(...content.data.recommendations);
    if (content.recommendations?.length) recommendations.push(...content.recommendations);
    if (content.data?.actionItems?.length) recommendations.push(...content.data.actionItems);
    if (content.data?.nextSteps?.length) recommendations.push(...content.data.nextSteps);
    
    // Extract from markdown if data is string
    if (typeof content.data === 'string' && !content.data.startsWith('<')) {
      const match = content.data.match(/(?:Recommendations|Next Steps|Action Items)[:\s]*\n((?:[-*\d.]\s*.+\n?)+)/i);
      if (match) {
        const bullets = match[1].match(/[-*\d.]\s*(.+)/g);
        if (bullets) recommendations.push(...bullets.map((b: string) => b.replace(/^[-*\d.]\s*/, '').trim()).slice(0, 5));
      }
    }
    
    return [...new Set(recommendations)].slice(0, 10);
  }

  /**
   * 🔧 Extract a meaningful content preview from deliverable
   * Provides actual content for agents to build upon, not just metadata
   */
  private extractContentPreview(content: any, type?: string, maxLength: number = 2000): string {
    if (!content) return '';
    
    // For markdown/text content in data
    if (typeof content.data === 'string') {
      // Skip SVG/XML content - describe it instead
      if (content.data.startsWith('<?xml') || content.data.startsWith('<svg')) {
        // Try to extract info from SVG content
        const titleMatch = content.data.match(/class="erd-title"[^>]*>([^<]+)</);
        const descMatch = content.data.match(/class="erd-desc"[^>]*>([^<]+)</);
        return [
          type === 'erd' ? 'Database schema with the following entities:' : 'Visual diagram:',
          titleMatch?.[1] || '',
          descMatch?.[1] || '',
          this.extractTableNamesFromERD(content.data),
        ].filter(Boolean).join('\n');
      }
      // Return truncated text content
      return content.data.substring(0, maxLength);
    }
    
    // For structured data, serialize key fields
    if (content.data && typeof content.data === 'object') {
      const preview: string[] = [];
      
      // User flow: describe nodes and edges
      if (content.data.nodes?.length || content.data.edges?.length) {
        preview.push('Flow contains:');
        if (content.data.nodes?.length) {
          const nodeLabels = content.data.nodes
            .map((n: any) => n.label || n.name || n.id)
            .filter(Boolean)
            .slice(0, 10);
          preview.push(`- Steps: ${nodeLabels.join(', ')}`);
        }
        if (content.data.description) {
          preview.push(`- Description: ${content.data.description}`);
        }
      }
      
      // Document: extract sections
      if (content.data.sections?.length) {
        preview.push('Document sections:');
        content.data.sections.forEach((s: any) => {
          preview.push(`- ${s.title || s.heading || 'Section'}`);
        });
      }
      
      // General: stringify with limit
      if (preview.length === 0) {
        try {
          const str = JSON.stringify(content.data, null, 2);
          preview.push(str.substring(0, maxLength));
        } catch {
          preview.push('[Complex structured data]');
        }
      }
      
      return preview.join('\n').substring(0, maxLength);
    }
    
    return '';
  }

  /**
   * Helper to extract table names from ERD SVG
   */
  private extractTableNamesFromERD(svg: string): string {
    const tableMatches = svg.matchAll(/class="table-name"[^>]*>([^<]+)</g);
    const tables = [...tableMatches].map(m => m[1]).filter(Boolean);
    if (tables.length > 0) {
      return `Tables: ${tables.join(', ')}`;
    }
    return '';
  }

  /**
   * Start a dynamic workflow execution (Auto-Start)
   * Determining project type and selecting appropriate template automatically
   */
  /**
   * Start a dynamic workflow execution (Auto-Start)
   * Determining project type and selecting appropriate template automatically
   */
  /**
   * Start a dynamic workflow execution (Auto-Start)
   * Determining project type and selecting appropriate template automatically
   */
  async startDynamicWorkflow(
    projectId: string,
    userId: string,
    description: string,
    analysisResult?: any // ProductAnalysisResult
  ): Promise<WorkflowExecution> {
    logger.info('🚀 Auto-starting dynamic workflow', { projectId, userId });

    // 1. DYNAMIC ANALYSIS: Analyze project to determine agents and initial flow
    // We use dynamic imports to avoid circular dependencies
    const { ProductAnalysisService } = await import('./ProductAnalysisService');
    const { AgentTeamGenerator } = await import('./AgentTeamGenerator');

    // Analyze the product idea (pass workspaceId for cost tracking)
    const project = await this.projectRepo.findOne({ 
      where: { id: projectId },
      relations: ['workspace']
    });
    
    if (!project || !project.workspace) {
      throw new Error(`Project ${projectId} or workspace not found`);
    }

    // 🎯 CRITICAL: Check user's credit balance before starting workflow
    // Same pattern as startWorkflowFromAgents() — balance check only, no hold.
    // Per-API-call billing via CostTrackingService already deducts actual costs.
    const { CreditService } = await import('./CreditService');
    const userBalance = await CreditService.getBalance(userId);
    const creditConfig = await CreditService.getConfig();
    const minBalance = creditConfig.autopilotCredits?.minBalanceToRun || 5;

    if (userBalance.total < minBalance) {
      logger.warn('❌ Auto-start blocked - insufficient credits', {
        userId, projectId, balance: userBalance.total, required: minBalance,
      });
      throw new Error(`Insufficient credits to start workflow. Need ${minBalance}, have ${userBalance.total.toFixed(1)}`);
    }

    logger.info('💰 Credit check passed for auto-start', {
      userId, balance: userBalance.total, minRequired: minBalance,
    });

    const analysis = await ProductAnalysisService.analyzeProduct(description, project.workspace.id, undefined, userId);
    
    logger.info('🧠 AI Analysis Complete', {
      productType: analysis.productType,
      agentCount: analysis.suggestedAgents.length,
      confidence: analysis.confidence
    });

    // 2. TEAM CREATION: Create necessary agents
    // (project already fetched above for cost tracking)

    const agents = await AgentTeamGenerator.createAgentTeam(
      project.workspace.id,
      analysis.suggestedAgents
    );

    // Call shared initialization
    return this.initializeDynamicWorkflow(
      projectId, 
      userId, 
      agents, 
      analysis.suggestedTasks, 
      description,
      analysis // Pass full analysis result
    );
  }

  /**
   * Start a workflow using the project's EXISTING agents
   * This is called from dashboard when user clicks "Start" button
   * No new agents are created, just uses what's already in the project
   */
  async startWorkflowFromAgents(
    projectId: string,
    userId: string
  ): Promise<WorkflowExecution> {
    logger.info('🚀 Starting workflow from existing agents', { projectId, userId });

    // 1. Get project with workspace
    const project = await this.projectRepo.findOne({ 
      where: { id: projectId },
      relations: ['workspace']
    });
    
    if (!project || !project.workspace) {
      throw new Error(`Project ${projectId} or workspace not found`);
    }

    // 🎯 CRITICAL: Check user's credit balance before starting workflow
    const { CreditService } = await import('./CreditService');
    const userBalance = await CreditService.getBalance(userId);
    const creditConfig = await CreditService.getConfig();

    // Use configured minimum balance (default: 5 credits) - not just > 0
    const minBalance = creditConfig.autopilotCredits?.minBalanceToRun || 5;

    if (userBalance.total < minBalance) {
      logger.warn('❌ Workflow start blocked - insufficient credits', {
        userId,
        projectId,
        balance: userBalance.total,
        required: minBalance
      });
      throw new Error(`Insufficient credits. You need at least ${minBalance} credits to run workflows. Current balance: ${userBalance.total.toFixed(1)}`);
    }
    
    logger.info('💰 Credit check passed', { 
      userId, 
      balance: userBalance.total,
      minRequired: minBalance
    });

    // 2. Get ACTIVE agents for this workspace (ordered by createdAt for consistency with frontend)
    const agents = await this.agentRepo.find({
      where: { 
        workspace: { id: project.workspace.id },
        isActive: true  // Only use active agents, ignore deleted ones
      },
      relations: ['reportsTo'],  // Load reportsTo for hierarchical connections
      order: { createdAt: 'ASC' }
    });

    if (agents.length === 0) {
      throw new Error('No active agents found for this project. Please create agents first.');
    }

    logger.info('📋 Using existing agents for workflow', {
      projectId,
      agentCount: agents.length,
      agents: agents.map(a => a.role)
    });

    // 3. Get existing tasks for this project (optional, for task assignments)
    const existingTasks = await this.taskRepo.find({
      where: { project: { id: projectId } },
      relations: ['assignedTo']
    });

    // 4. Check for existing execution to REUSE (preserving positions!)
    const existingExecution = await this.executionRepo.findOne({
      where: { projectId },
      order: { createdAt: 'DESC' }
    });

    if (existingExecution) {
      // Reuse existing execution - just reset the node states
      logger.info('♻️ Reusing existing execution to preserve positions', { 
        executionId: existingExecution.id,
        nodeCount: existingExecution.nodes?.length
      });

      // Reset node states to pending (but keep the same nodes with their positions!)
      const resetNodeStates: Record<string, any> = {};
      for (const node of existingExecution.nodes || []) {
        resetNodeStates[node.id] = {
          status: 'pending',
          deliverables: [],
        };
      }

      existingExecution.status = 'running';
      existingExecution.nodeStates = resetNodeStates;
      existingExecution.activeNodeIds = [];
      existingExecution.startedAt = new Date();
      existingExecution.completedAt = null as any;
      existingExecution.pauseReason = null as any;
      existingExecution.pausedAtNodeId = null as any;

      // Reset global context to avoid stale data from previous runs
      existingExecution.context = {
        deliverables: [],
        projectKnowledge: existingExecution.context?.projectKnowledge || {
          userInsights: [],
          designDecisions: [],
          constraints: [],
          goals: [],
        },
        humanFeedback: [],
        humanReviews: [],
        variables: {},
      };

      await this.executionRepo.save(existingExecution);

      // Start from the beginning
      const startNode = existingExecution.nodes.find((n: any) => 
        n.type === 'start' || 
        !existingExecution.edges.some((e: any) => e.target === n.id)
      );

      if (startNode) {
        await this.startNode(existingExecution, startNode, project);
      }

      // Emit WebSocket event
      emitToWorkspace(project.workspace.id, 'workflow:started', {
        executionId: existingExecution.id,
        projectId,
        nodeStates: existingExecution.nodeStates,
      });

      return existingExecution;
    }

    // 5. Also clean up zombie agents (isActive: false) for this workspace
    const zombieAgents = await this.agentRepo.find({
      where: { 
        workspace: { id: project.workspace.id },
        isActive: false
      }
    });

    if (zombieAgents.length > 0) {
      logger.info('🧟 Removing zombie agents', {
        projectId,
        zombieCount: zombieAgents.length,
        zombieRoles: zombieAgents.map(a => a.role)
      });
      
      await this.agentRepo.remove(zombieAgents);
    }

    // 6. Build suggested tasks from existing tasks or create defaults
    const suggestedTasks = existingTasks.length > 0 
      ? existingTasks.map(t => ({
          title: t.title,
          description: t.description,
          assignToRole: t.assignedTo?.role || 'Product Manager',
          tool: t.requiredTool || null
        }))
      : agents.map(a => ({
          title: `${a.role} Analysis`,
          description: `Analyze project requirements from ${a.role} perspective`,
          assignToRole: a.role,
          tool: null
        }));

    // 7. Initialize pipeline (creates new execution)
    return this.initializeDynamicWorkflow(
      projectId, 
      userId, 
      agents, 
      suggestedTasks, 
      project.description || 'Project workflow',
      null // No fresh analysis for existing agents execution
    );
  }

  /**
   * Generate role-specific default task with rich description
   */
  private generateDefaultTaskForRole(role: string, projectDescription: string): { title: string; description: string; tool: string | null } {
    const roleLower = role.toLowerCase();
    
    // Role-specific task templates
    // Keys are matched with .includes() so use broad terms (e.g. 'designer' matches 'Product Designer')
    const roleTemplates: Record<string, { title: string; description: string; tool: string | null }> = {
      'product manager': {
        title: 'Define Product Requirements',
        description: `Analyze the project "${projectDescription}" and create a comprehensive Product Requirements Document (PRD). Include:
1. Executive summary and product vision
2. Target user personas and their needs
3. Core features with priority levels (P0, P1, P2)
4. Success metrics and KPIs
5. Timeline and milestones
6. Risk assessment and mitigation strategies`,
        tool: 'generate_professional_response'
      },
      'product designer': {
        title: 'Design Wireframes & UI',
        description: `Design the user interface for "${projectDescription}". Create wireframes for the main screens showing:
1. Navigation structure and information hierarchy
2. Key screen layouts (home, main feature, settings, onboarding)
3. User interaction patterns and flows
4. Component placement and visual hierarchy
5. Responsive considerations for mobile/tablet/desktop
6. Accessibility patterns (touch targets, contrast, labels)`,
        tool: 'create_wireframe'
      },
      'ux/ui designer': {
        title: 'Design Wireframes & UI',
        description: `Design the user experience for "${projectDescription}". Deliverables should include:
1. User flow diagrams showing key journeys
2. Wireframes for main screens
3. Visual design system (colors, typography, components)
4. Interaction patterns and micro-animations
5. Accessibility considerations (WCAG compliance)
6. Responsive design breakpoints`,
        tool: 'create_wireframe'
      },
      'senior developer': {
        title: 'Design Database Schema',
        description: `Design the database schema for "${projectDescription}". Include:
1. Entity-Relationship Diagram with all tables
2. Primary keys, foreign keys, and indexes
3. Data types and constraints for each column
4. Relationships (one-to-many, many-to-many)
5. Timestamps and audit fields
6. Normalization considerations`,
        tool: 'create_erd'
      },
      'backend developer': {
        title: 'Design Backend Architecture',
        description: `Design the backend architecture for "${projectDescription}". Include:
1. System architecture diagram (microservices/monolith)
2. Database schema design with relationships
3. API endpoints specification (RESTful/GraphQL)
4. Authentication & authorization strategy
5. Third-party integrations required
6. Scalability and performance considerations`,
        tool: 'create_erd'
      },
      'frontend developer': {
        title: 'Frontend Implementation Plan',
        description: `Plan the frontend implementation for "${projectDescription}". Cover:
1. Technology stack selection and justification
2. Component hierarchy and state management
3. Routing structure and navigation
4. API integration points
5. Performance optimization strategies
6. Testing approach (unit, integration, e2e)`,
        tool: 'generate_professional_response'
      },
      'ux researcher': {
        title: 'Research User Needs',
        description: `Conduct user research for "${projectDescription}". Include:
1. User interviews with target personas
2. Pain points and unmet needs analysis
3. Behavioral patterns and usage contexts
4. Competitive UX benchmarking
5. Key insights and recommendations
6. Prioritized list of user requirements`,
        tool: 'conduct_ai_interview'
      },
      'research analyst': {
        title: 'Market & Competitive Research',
        description: `Conduct comprehensive research for "${projectDescription}". Analyze:
1. Market size and growth trends
2. Competitor analysis (features, pricing, positioning)
3. Target audience demographics and behavior
4. Industry best practices and innovations
5. Potential partnerships and opportunities
6. SWOT analysis`,
        tool: 'conduct_ai_interview'
      },
      'data analyst': {
        title: 'Design Data Visualizations',
        description: `Create data visualizations for "${projectDescription}". Include:
1. Key metrics and KPI dashboards
2. Market trend charts and graphs
3. User behavior analytics visualizations
4. Revenue/growth projections
5. Competitive comparison charts
6. Data-driven insights summary`,
        tool: 'visualize_data'
      },
      'landing page developer': {
        title: 'Create Website Landing Page',
        description: `Create a professional landing page for "${projectDescription}". Include:
1. Hero section with value proposition
2. Features showcase with icons/visuals
3. Social proof (testimonials, stats)
4. How-it-works/process section
5. Pricing or CTA section
6. Footer with links and contact info`,
        tool: 'create_landing_page'
      },
      'sales/marketing specialist': {
        title: 'Go-to-Market Strategy',
        description: `Develop go-to-market strategy for "${projectDescription}". Include:
1. Value proposition and messaging framework
2. Target market segmentation
3. Pricing strategy options
4. Marketing channels and tactics
5. Sales funnel and conversion strategy
6. Launch plan with timeline`,
        tool: 'generate_professional_response'
      },
      'qa engineer': {
        title: 'Quality Assurance Plan',
        description: `Create QA strategy for "${projectDescription}". Define:
1. Test plan overview and objectives
2. Test case categories (functional, performance, security)
3. Automation strategy and tools
4. Bug tracking and severity levels
5. Regression testing approach
6. Release criteria checklist`,
        tool: 'generate_professional_response'
      }
    };

    // Find matching template or generate generic one
    for (const [key, template] of Object.entries(roleTemplates)) {
      if (roleLower.includes(key) || key.includes(roleLower)) {
        return template;
      }
    }

    // Generic fallback with more detail
    return {
      title: `${role} Analysis & Deliverables`,
      description: `As a ${role}, analyze "${projectDescription}" from your professional perspective. Provide:
1. Expert assessment of requirements relevant to your domain
2. Key recommendations and best practices
3. Potential challenges and solutions
4. Detailed deliverables appropriate to your expertise
5. Timeline estimates for your contributions
6. Dependencies and collaboration needs with other team members`,
      tool: 'create_document'
    };
  }

  /**
   * Validate that the AI planner's tool choice is appropriate for the agent role.
   * Uses SemanticToolSelector.getAffinityToolsForRole() as single source of truth
   * (25+ roles) instead of a local hardcoded map.
   */
  private validateToolForRole(role: string, aiTool: string): string {
    const affinityTools = SemanticToolSelector.getAffinityToolsForRole(role);

    // Unknown role — trust the AI
    if (affinityTools.length === 0) {
      return aiTool;
    }

    // AI's choice is valid for this role
    if (affinityTools.includes(aiTool)) {
      return aiTool;
    }

    // AI picked a tool outside this role's expertise — use preferred tool
    logger.warn('⚠️ Tool-role mismatch corrected', {
      role, aiTool, correctedTo: affinityTools[0],
    });
    return affinityTools[0];
  }

  /**
   * Initialize a dynamic workflow with pre-existing agents and tasks
   * Used by products.new.ts to avoid double analysis
   */
  async initializeDynamicWorkflow(
    projectId: string,
    userId: string,
    agents: Agent[],
    suggestedTasks: any[],
    projectDescription: string,
    analysisResult?: any // ProductAnalysisResult
  ): Promise<WorkflowExecution> {
    const project = await this.projectRepo.findOne({ 
      where: { id: projectId },
      relations: ['workspace']
    });
    
    if (!project) throw new Error('Project not found');

    // 3. GRAPH CONSTRUCTION: Build nodes and edges
    // We create a linear flow based on the suggested agents' priority/order
    // Agent 1 -> Agent 2 -> Agent 3 ...
    const nodes: WorkflowNodeDefinition[] = [];
    const edges: WorkflowEdgeDefinition[] = [];
    
    agents.forEach((agent, index) => {
      // Find suggested task for this role
      const matchedTask = suggestedTasks.find(
        t => t.assignToRole?.toLowerCase() === agent.role.toLowerCase() ||
             t.assignToRole?.toLowerCase().includes(agent.role.toLowerCase())
      ) || this.generateDefaultTaskForRole(agent.role, projectDescription);

      // Validate tool against role affinity — correct only clear mismatches
      const toolHint = this.validateToolForRole(agent.role, matchedTask.tool);

      nodes.push({
        id: agent.id, // Use agent ID as node ID for simplicity
        type: 'agent',
        agentRole: agent.role,
        label: agent.role,
        position: agent.position
          ? { x: agent.position.x, y: agent.position.y }
          : { x: 100 + (index * 500), y: 150 + (index % 2 === 0 ? 0 : 200) }, // Wider Zig-zag layout
        taskTemplate: {
          title: matchedTask.title,
          description: matchedTask.description,
          toolHint,
        }
      });

      // Connect based on reportsTo hierarchy (not linear)
      if (agent.reportsTo) {
        // Hierarchical connection: this agent reports to another
          edges.push({
          id: `e-${agent.reportsTo.id}-${agent.id}`,
          source: agent.reportsTo.id,
          target: agent.id,
          label: 'context'
        });
      } else if (index > 0) {
        // Fallback: if no reportsTo, use linear connection for backwards compatibility
        const prevAgent = agents[index - 1];
        edges.push({
          id: `e-${prevAgent.id}-${agent.id}`,
          source: prevAgent.id,
          target: agent.id,
          label: 'context'
        });
        }
    });

    // 4. EXECUTION START: Create execution record directly (No Template ID)
    const execution = this.executionRepo.create({
      projectId,
      templateId: null, // Dynamic, no template
      status: 'running',
      nodes: nodes,
      edges: edges,
      nodeStates: nodes.reduce((acc, node) => ({
        ...acc,
        [node.id]: { status: 'pending' }
      }), {}),
      context: {
        deliverables: [],
        projectKnowledge: {
          userInsights: analysisResult?.targetAudience ? [
            `Target Audience: ${JSON.stringify(analysisResult.targetAudience)}`,
            ...(analysisResult.competitorsAndReferences?.competitors ? [`Competitors: ${analysisResult.competitorsAndReferences.competitors.join(', ')}`] : [])
          ] : [],
          designDecisions: analysisResult?.visualIdentity ? [
            `Visual Identity: ${JSON.stringify(analysisResult.visualIdentity)}`
          ] : [],
          constraints: analysisResult?.competitorsAndReferences?.differentiators ? [
            `Differentiators: ${analysisResult.competitorsAndReferences.differentiators}`
          ] : [],
          goals: analysisResult?.goals ? [
            `Primary Goal: ${analysisResult.goals.primary}`,
            ...(analysisResult.goals.secondary || [])
          ] : [projectDescription],
        },
        humanFeedback: [],
        variables: {},
      },
      activeNodeIds: [],
      startedAt: new Date(),
      startedByUserId: userId,
      stats: {
        totalNodes: nodes.length,
        completedNodes: 0,
        failedNodes: 0,
      },
    });

    await this.executionRepo.save(execution);

    // Find and start root nodes
    const rootNodes = nodes.filter(n => !edges.some(e => e.target === n.id));
    
    logger.info('🎬 Starting dynamic workflow execution', {
      executionId: execution.id,
      rootNodeCount: rootNodes.length,
      agents: nodes.map(n => n.agentRole)
    });

    for (const node of rootNodes) {
      await this.startNode(execution, node, project);
    }

    // Emit event
    if (project.workspace) {
      emitToWorkspace(project.workspace.id, 'workflow:started', {
        executionId: execution.id,
        projectId,
        templateName: 'Dynamic Workflow',
        nodeCount: nodes.length,
      });
    }

    return execution;
  }

  /**
   * Start a new workflow execution from a template
   */
  async startWorkflow(
    projectId: string,
    templateId: string,
    userId: string
  ): Promise<WorkflowExecution> {
    logger.info('🚀 Starting workflow execution', { projectId, templateId, userId });

    // Load template
    const template = await this.templateRepo.findOne({ where: { id: templateId } });
    if (!template) {
      throw new Error(`Workflow template ${templateId} not found`);
    }

    // Load project
    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: ['workspace'],
    });
    if (!project) {
      throw new Error(`Project ${projectId} not found`);
    }

    // 🎯 CRITICAL: Check user's credit balance before starting workflow
    const { CreditService } = await import('./CreditService');
    const userBalance = await CreditService.getBalance(userId);
    const creditConfig = await CreditService.getConfig();

    // Use configured minimum balance (default: 5 credits) - not just > 0
    const minBalance = creditConfig.autopilotCredits?.minBalanceToRun || 5;

    if (userBalance.total < minBalance) {
      logger.warn('❌ Workflow start blocked - insufficient credits', {
        userId,
        projectId,
        templateId,
        balance: userBalance.total,
        required: minBalance
      });
      throw new Error(`Insufficient credits. You need at least ${minBalance} credits to run workflows. Current balance: ${userBalance.total.toFixed(1)}`);
    }
    
    logger.info('💰 Credit check passed', { 
      userId, 
      templateId,
      balance: userBalance.total,
      minRequired: minBalance
    });

    // Initialize node states - all pending
    const nodeStates: Record<string, NodeExecutionState> = {};
    for (const node of template.nodes) {
      nodeStates[node.id] = { status: 'pending' };
    }

    // Initialize context seeded from Project entity fields
    const seededUserInsights: string[] = [];
    const seededConstraints: string[] = [];
    const seededGoals: string[] = [];

    // Seed target audience insights
    if (project.targetAudience) {
      if (project.targetAudience.demographics) {
        seededUserInsights.push(`Target Demographics: ${project.targetAudience.demographics}`);
      }
      if (project.targetAudience.userPersonas && project.targetAudience.userPersonas.length > 0) {
        seededUserInsights.push(`User Personas: ${project.targetAudience.userPersonas.join(', ')}`);
      }
      if (project.targetAudience.marketSize) {
        seededUserInsights.push(`Market Size: ${project.targetAudience.marketSize}`);
      }
    }

    // Seed goals
    if (project.goals) {
      if (project.goals.primary) {
        seededGoals.push(`Primary Goal: ${project.goals.primary}`);
      }
      if (project.goals.secondary && project.goals.secondary.length > 0) {
        seededGoals.push(...project.goals.secondary.map((g: string) => `Secondary Goal: ${g}`));
      }
      if (project.goals.successMetrics && project.goals.successMetrics.length > 0) {
        seededGoals.push(`Success Metrics: ${project.goals.successMetrics.join(', ')}`);
      }
    }

    // Seed constraints & competitors
    if (project.competitorsAndReferences) {
      if (project.competitorsAndReferences.competitors && project.competitorsAndReferences.competitors.length > 0) {
        seededConstraints.push(`Competitors: ${project.competitorsAndReferences.competitors.join(', ')}`);
      }
      if (project.competitorsAndReferences.differentiators) {
        seededConstraints.push(`Differentiator: ${project.competitorsAndReferences.differentiators}`);
      }
    }
    if (project.constraints) {
      if (project.constraints.budget) seededConstraints.push(`Budget: ${project.constraints.budget}`);
      if (project.constraints.timeline) seededConstraints.push(`Timeline: ${project.constraints.timeline}`);
      if (project.constraints.mustHaveFeatures && project.constraints.mustHaveFeatures.length > 0) {
        seededConstraints.push(`Must-Have Features: ${project.constraints.mustHaveFeatures.join(', ')}`);
      }
    }

    logger.info('🌱 Seeded projectKnowledge from Project entity', {
      projectId,
      userInsights: seededUserInsights.length,
      goals: seededGoals.length,
      constraints: seededConstraints.length,
    });

    const context: WorkflowContext = {
      deliverables: [],
      projectKnowledge: {
        userInsights: seededUserInsights,
        designDecisions: [],
        constraints: seededConstraints,
        goals: seededGoals,
        completedInsights: [], // Cross-tool insight accumulation
      },
      humanFeedback: [],
      humanReviews: [],
      variables: {},
    };

    // Create execution record inside a transaction to ensure atomicity
    const execution = await AppDataSource.transaction(async (manager) => {
      const exec = manager.getRepository(WorkflowExecution).create({
        projectId,
        templateId,
        status: 'running',
        nodes: template.nodes,
        edges: template.edges,
        nodeStates,
        context,
        activeNodeIds: [],
        startedAt: new Date(),
        startedByUserId: userId,
        stats: {
          totalNodes: template.nodes.length,
          completedNodes: 0,
          failedNodes: 0,
        },
      });

      await manager.getRepository(WorkflowExecution).save(exec);
      await manager.getRepository(WorkflowTemplate).increment({ id: templateId }, 'usageCount', 1);
      return exec;
    });

    // Find and start root nodes (nodes with no incoming edges)
    const rootNodes = this.findRootNodes(template.nodes, template.edges);
    
    logger.info('🎬 Starting root nodes', {
      executionId: execution.id,
      rootNodeCount: rootNodes.length,
      rootNodeIds: rootNodes.map(n => n.id),
    });

    // Start each root node
    for (const node of rootNodes) {
      await this.startNode(execution, node, project);
    }

    // Emit WebSocket event
    if (project.workspace) {
      emitToWorkspace(project.workspace.id, 'workflow:started', {
        executionId: execution.id,
        projectId,
        templateName: template.name,
        nodeCount: template.nodes.length,
      });
    }

    return execution;
  }

  /**
   * Find nodes with no incoming edges (root nodes)
   */
  private findRootNodes(
    nodes: WorkflowNodeDefinition[],
    edges: WorkflowEdgeDefinition[]
  ): WorkflowNodeDefinition[] {
    const nodesWithIncoming = new Set(edges.map(e => e.target));
    return nodes.filter(n => !nodesWithIncoming.has(n.id) && n.type !== 'end');
  }

  /**
   * Start a specific node in the workflow
   */
  private async startNode(
    execution: WorkflowExecution,
    node: WorkflowNodeDefinition,
    project: Project
  ): Promise<void> {
    logger.info('▶️ Starting workflow node', {
      executionId: execution.id,
      nodeId: node.id,
      nodeType: node.type,
      agentRole: node.agentRole,
    });

    // Update node state to running
    execution.nodeStates[node.id] = {
      status: 'running',
      startedAt: new Date().toISOString(),
    };

    // Add to active nodes
    execution.activeNodeIds = [...(execution.activeNodeIds || []), node.id];
    await this.executionRepo.save(execution);

    // Handle different node types
    if (node.type === 'human_checkpoint') {
      // Pause execution for human review
      await this.pauseForHumanReview(execution, node);
      return;
    }

    if (node.type === 'start') {
      // Start node just passes through
      await this.onNodeComplete(execution.id, node.id, []);
      return;
    }

    if (node.type === 'end') {
      // End node - complete the workflow
      await this.completeWorkflow(execution);
      return;
    }

    // Agent node - create and run task
    if (node.agentRole && node.taskTemplate) {
      await this.createAndRunAgentTask(execution, node, project);
    }
  }

  /**
   * 🔍 Resolve agent for a workflow node with full audit trail
   * Uses multiple strategies: exact match → normalized → keyword → semantic → fallback
   */
  private async resolveAgentForNode(
    node: WorkflowNodeDefinition,
    workspaceId: string
  ): Promise<AgentResolutionResult> {
    const result: AgentResolutionResult = {
      status: 'failed',
      agentId: null,
      agentRole: null,
      resolvedRole: node.agentRole || '',
      originalRole: node.agentRole || '',
      matchType: 'none',
      attemptLog: [],
    };

    if (!node.agentRole) {
      result.fallbackReason = 'Node missing agentRole property';
      return result;
    }

    // 1️⃣ EXACT MATCH (case-insensitive)
    let agent = await this.agentRepo.createQueryBuilder('agent')
      .where('agent.workspaceId = :workspaceId', { workspaceId })
      .andWhere('LOWER(agent.role) = LOWER(:role)', { role: node.agentRole })
      .andWhere('agent.isActive = :isActive', { isActive: true })
      .getOne();

    result.attemptLog.push({
      step: 'exact_match',
      query: `LOWER(role) = LOWER('${node.agentRole}')`,
      result: agent ? 'found' : 'not_found',
    });

    if (agent) {
      result.status = 'resolved';
      result.agentId = agent.id;
      result.agentRole = agent.role;
      result.matchType = 'exact';
      return result;
    }

    // 2️⃣ NORMALIZED MATCH (replace underscores with spaces)
    if (node.agentRole.includes('_')) {
      const normalizedRole = node.agentRole.replace(/_/g, ' ');
      agent = await this.agentRepo.createQueryBuilder('agent')
        .where('agent.workspaceId = :workspaceId', { workspaceId })
        .andWhere('LOWER(agent.role) = LOWER(:role)', { role: normalizedRole })
        .andWhere('agent.isActive = :isActive', { isActive: true })
        .getOne();

      result.attemptLog.push({
        step: 'normalized_match',
        query: `LOWER(role) = LOWER('${normalizedRole}')`,
        result: agent ? 'found' : 'not_found',
      });

      if (agent) {
        result.status = 'resolved';
        result.agentId = agent.id;
        result.agentRole = agent.role;
        result.matchType = 'normalized';
        result.resolvedRole = normalizedRole;
        return result;
      }
    }

    // 3️⃣ SEMANTIC MATCH (use role mappings)
    const roleKey = node.agentRole.toLowerCase().replace(/ /g, '_');
    const semanticMatches = SEMANTIC_ROLE_MAPPINGS[roleKey] || [];
    
    for (const semanticRole of semanticMatches) {
      agent = await this.agentRepo.createQueryBuilder('agent')
        .where('agent.workspaceId = :workspaceId', { workspaceId })
        .andWhere('LOWER(agent.role) LIKE LOWER(:role)', { role: `%${semanticRole}%` })
        .andWhere('agent.isActive = :isActive', { isActive: true })
        .getOne();

      result.attemptLog.push({
        step: 'semantic_match',
        query: `LOWER(role) LIKE '%${semanticRole}%'`,
        result: agent ? 'found' : 'not_found',
      });

      if (agent) {
        result.status = 'fallback_used';
        result.agentId = agent.id;
        result.agentRole = agent.role;
        result.matchType = 'semantic';
        result.resolvedRole = semanticRole;
        result.fallbackReason = `Semantic match: '${node.agentRole}' → '${agent.role}'`;
        logger.info('🧠 Semantic Agent Matching', { 
          requested: node.agentRole, 
          found: agent.role, 
          via: semanticRole 
        });
        return result;
      }
    }

    // 4️⃣ KEYWORD MATCH (extract significant words)
    const keywords = node.agentRole.toLowerCase().split(/[_ ]/).filter(w => w.length > 3);
    
    for (const keyword of keywords) {
      agent = await this.agentRepo.createQueryBuilder('agent')
        .where('agent.workspaceId = :workspaceId', { workspaceId })
        .andWhere('LOWER(agent.role) LIKE :keyword', { keyword: `%${keyword}%` })
        .andWhere('agent.isActive = :isActive', { isActive: true })
        .getOne();

      result.attemptLog.push({
        step: 'keyword_match',
        query: `LOWER(role) LIKE '%${keyword}%'`,
        result: agent ? 'found' : 'not_found',
      });

      if (agent) {
        result.status = 'fallback_used';
        result.agentId = agent.id;
        result.agentRole = agent.role;
        result.matchType = 'keyword';
        result.resolvedRole = keyword;
        result.fallbackReason = `Keyword match: '${node.agentRole}' → '${agent.role}' via '${keyword}'`;
        logger.info('🧠 Keyword Agent Matching', { 
          requested: node.agentRole, 
          found: agent.role, 
          match: keyword 
        });
        return result;
      }
    }

    // 5️⃣ LAST RESORT: Pick any available agent
    agent = await this.agentRepo.findOne({
      where: { workspace: { id: workspaceId }, isActive: true },
      order: { id: 'ASC' },
    });

    result.attemptLog.push({
      step: 'any_available',
      query: 'First active agent in workspace',
      result: agent ? 'found' : 'not_found',
    });

    if (agent) {
      result.status = 'fallback_used';
      result.agentId = agent.id;
      result.agentRole = agent.role;
      result.matchType = 'any_available';
      result.fallbackReason = `No matching agent found for '${node.agentRole}', using fallback: '${agent.role}'`;
      logger.warn('⚠️ Agent Fallback Used', { 
        requested: node.agentRole, 
        assigned: agent.role,
        reason: 'No matching agent found'
      });
      return result;
    }

    // ❌ TOTAL FAILURE
    result.fallbackReason = `No agents available in workspace for role: ${node.agentRole}`;
    logger.error('❌ Agent Resolution Failed', {
      role: node.agentRole,
      workspaceId,
      attempts: result.attemptLog.length,
    });

    return result;
  }

  /**
   * Create and run a task for an agent node
   */
  private async createAndRunAgentTask(
    execution: WorkflowExecution,
    node: WorkflowNodeDefinition,
    project: Project
  ): Promise<void> {
    if (!node.agentRole) {
      logger.warn('⚠️ Node missing agent role, skipping agent task creation', { nodeId: node.id });
      return;
    }

    // 🔍 Use the new resolution with full audit trail
    const resolution = await this.resolveAgentForNode(node, project.workspace?.id || '');
    
    // Store resolution in node state for debugging
    const currentNodeState = execution.nodeStates[node.id] || { status: 'pending' as const };
    execution.nodeStates[node.id] = {
      ...currentNodeState,
      agentId: resolution.agentId || undefined,
      output: {
        ...(currentNodeState.output || {}),
        agentResolution: {
          matchType: resolution.matchType,
          originalRole: resolution.originalRole,
          resolvedRole: resolution.resolvedRole,
          fallbackReason: resolution.fallbackReason,
          attemptCount: resolution.attemptLog.length,
        },
      },
    };

    if (resolution.status === 'failed' || !resolution.agentId) {
      logger.error('❌ No agent found for role (and no fallback available)', {
        role: node.agentRole,
        workspaceId: project.workspace?.id,
        resolution,
      });
      execution.nodeStates[node.id] = {
        ...execution.nodeStates[node.id],
        status: 'failed',
        error: `No agent found with role: ${node.agentRole}. ${resolution.fallbackReason || ''}`,
      };
      
      // 🔔 Emit WebSocket event for user notification
      if (project.workspace?.id) {
        emitToWorkspace(project.workspace.id, 'workflow:agent_resolution_failed', {
          executionId: execution.id,
          nodeId: node.id,
          requestedRole: node.agentRole,
          reason: resolution.fallbackReason,
          attemptLog: resolution.attemptLog,
        });
      }
      
      await this.executionRepo.save(execution);
      return;
    }

    // Get the resolved agent
    const agent = await this.agentRepo.findOne({ where: { id: resolution.agentId } });
    
    if (!agent) {
      // This shouldn't happen, but handle gracefully
      execution.nodeStates[node.id] = {
        ...execution.nodeStates[node.id],
        status: 'failed',
        error: `Agent ${resolution.agentId} not found after resolution`,
      };
      await this.executionRepo.save(execution);
      return;
    }

    // Build context from previous nodes
    const nodeContext = await this.buildNodeContext(execution, node.id);

    // 🧠 JIT Task Generation
    // If task template is generic or missing specific details, we generate them using AI
    // based on the context and the agent's role.
    let taskTitle = node.taskTemplate?.title;
    let taskDescription = node.taskTemplate?.description;
    let requiredTool = node.taskTemplate?.toolHint || null;

    if (!taskTitle || taskTitle === 'Dynamic Task') {
      try {
        // Dynamic Import to avoid circular dependencies
        const { UnifiedAIService } = await import('../framework/integration/UnifiedAIService');
        
        const contextSummary = JSON.stringify(nodeContext.previousDeliverables.map((d: any) => ({
          title: d.title,
          summary: d.summary,
          insights: d.keyInsights
        })));

        const prompt = `
          You are the ${agent.role} for the project "${project.name}".
          
          **Project Goal:** ${project.description}
          
          **Context from previous steps:**
          ${contextSummary}
          
          **Your Goal:**
          Based on the context above, determine the most critical SINGLE task you should perform right now to advance the project.
          
          **Format:**
          Return JSON: { "title": "Task Title", "description": "Detailed markdown description", "suggestedTool": "tool_name_or_null" }
        `;

        const aiResponse = await UnifiedAIService.complete({
            taskTitle: 'JIT Task Generation',
            taskDescription: 'Generating next task for workflow',
            workspaceId: project.workspace?.id,
            systemPrompt: 'You are an expert project manager agent. Return valid JSON.',
            userPrompt: prompt,
            priority: 'speed',
            temperature: 0.3,
            jsonMode: true
        });

        const generated = JSON.parse(aiResponse.content || '{}');
        
        if (generated.title) {
          logger.info('🧠 JIT Task Generated', { agent: agent.role, title: generated.title });
          taskTitle = generated.title;
          taskDescription = generated.description;
          // Only override tool if not explicitly set
          if (!requiredTool && generated.suggestedTool) {
            requiredTool = generated.suggestedTool;
          }
        }
      } catch (err) {
        logger.warn('⚠️ JIT Task Generation failed, falling back to specific template', { error: err });
        // Fallback is already set to node.taskTemplate values
      }
    }

    // Create task with context
    const task = this.taskRepo.create({
      title: taskTitle || 'Autonomous Task',
      description: this.enrichDescriptionWithContext(
        taskDescription || 'Perform the necessary actions based on context.',
        nodeContext
      ),
      project,
      assignedTo: agent,
      status: 'in_progress',
      priority: 'medium',
      requiredTool: requiredTool,
      // Store workflow context for later retrieval
      metadata: {
        workflowExecutionId: execution.id,
        workflowNodeId: node.id,
        workflowContext: nodeContext,
      },
    } as any);

    const savedTask = await this.taskRepo.save(task);
    const taskEntity = Array.isArray(savedTask) ? savedTask[0] : savedTask;

    // Update node state with task ID
    execution.nodeStates[node.id] = {
      ...execution.nodeStates[node.id],
      taskId: taskEntity.id,
      agentId: agent.id,
    };
    await this.executionRepo.save(execution);

    // Emit WebSocket event
    if (project.workspace) {
      emitToWorkspace(project.workspace.id, 'workflow:node_started', {
        executionId: execution.id,
        nodeId: node.id,
        taskId: taskEntity.id,
        agentId: agent.id,
        agentName: agent.name,
      });
    }

    logger.info('📝 Created task for workflow node', {
      executionId: execution.id,
      nodeId: node.id,
      taskId: taskEntity.id,
      agentId: agent.id,
    });

    // Note: Task execution is initiated by the queue worker which picks up 'in_progress' tasks
    // We queue it explicitly here to start processing immediately
    if (project.workspace) {
      const { queueAgentTask } = await import('../queue/worker');
      await queueAgentTask({
        agentId: agent.id,
        taskId: taskEntity.id,
        task: taskEntity,
        workspaceId: project.workspace.id,
        projectId: project.id
      });
    } else {
      logger.error('❌ Cannot queue task: Workspace not found for project', { projectId: project.id });
    }
  }

  /**
   * Build context for a node from its predecessors
   */
  private async buildNodeContext(
    execution: WorkflowExecution,
    nodeId: string
  ): Promise<any> {
    // Find incoming edges
    const incomingEdges = execution.edges.filter((e: any) => e.target === nodeId);
    
    const context = {
      previousDeliverables: [] as any[],
      projectKnowledge: execution.context.projectKnowledge,
      humanFeedback: execution.context.humanFeedback,
      humanReviews: execution.context.humanReviews || [], // Include human reviews from node settings
      workflowProgress: {
        completedSteps: Object.entries(execution.nodeStates)
          .filter(([_, state]) => state.status === 'completed')
          .map(([id]) => execution.nodes.find((n: any) => n.id === id)?.taskTemplate?.title || id),
        currentStep: execution.nodes.find((n: any) => n.id === nodeId)?.taskTemplate?.title || nodeId,
        remainingSteps: Object.entries(execution.nodeStates)
          .filter(([_, state]) => state.status === 'pending')
          .map(([id]) => execution.nodes.find((n: any) => n.id === id)?.taskTemplate?.title || id),
      },
    };

    // Gather deliverables from source nodes
    for (const edge of incomingEdges) {
      const sourceState = execution.nodeStates[edge.source];
      if (sourceState?.deliverables) {
        for (const deliverableId of sourceState.deliverables) {
          const deliverable = await this.deliverableRepo.findOne({
            where: { id: deliverableId },
          });
          if (deliverable) {
            context.previousDeliverables.push({
              id: deliverable.id,
              type: deliverable.type,
              title: deliverable.title,
              summary: this.extractSummaryFromContent(deliverable.content, deliverable.type),
              contentPreview: this.extractContentPreview(deliverable.content, deliverable.type),
              keyInsights: this.extractKeyInsightsFromContent(deliverable.content),
              recommendations: this.extractRecommendationsFromContent(deliverable.content),
            });
          }
        }
      }
    }

    return context;
  }

  /**
   * Enrich task description with workflow context
   */
  private enrichDescriptionWithContext(description: string, context: any): string {
    let enriched = description;

    if (context.previousDeliverables.length > 0) {
      enriched += '\n\n---\n## Previous Work (Build on this)\n\n';
      for (const d of context.previousDeliverables) {
        enriched += `### ${d.title}\n`;
        if (d.summary) enriched += `**Summary:** ${d.summary}\n\n`;
        
        // 🆕 Include content preview for agents to build upon
        if (d.contentPreview) {
          enriched += `**Content:**\n${d.contentPreview}\n\n`;
        }
        
        if (d.keyInsights?.length > 0) {
          enriched += '**Key Insights:**\n';
          d.keyInsights.forEach((insight: string) => {
            enriched += `- ${insight}\n`;
          });
          enriched += '\n';
        }
        if (d.recommendations?.length > 0) {
          enriched += '**Recommendations:**\n';
          d.recommendations.forEach((rec: string) => {
            enriched += `- ${rec}\n`;
          });
          enriched += '\n';
        }
      }
    }

    if (context.humanFeedback.length > 0) {
      enriched += '\n---\n## Human Feedback\n\n';
      for (const fb of context.humanFeedback) {
        enriched += `> ${fb.feedback}\n\n`;
      }
    }

    // Include human reviews from node settings (submitted via NodeDetailPanel)
    if (context.humanReviews && context.humanReviews.length > 0) {
      enriched += '\n---\n## Human Reviews (Node Feedback)\n\n';
      for (const review of context.humanReviews) {
        const agentInfo = review.agentRole ? `**${review.agentRole}:** ` : '';
        enriched += `${agentInfo}> ${review.review}\n\n`;
      }
    }

    return enriched;
  }

  /**
   * Called when a node (task) completes
   */
  async onNodeComplete(
    executionId: string,
    nodeId: string,
    deliverables: Deliverable[],
    output?: any
  ): Promise<void> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId },
      relations: ['project', 'project.workspace'],
    });

    if (!execution) {
      // This can happen when old tasks complete after execution was deleted/replaced
      logger.warn('⚠️ Execution not found for node completion (orphaned task)', { executionId, nodeId });
      return;
    }

    // 🛡️ GUARD: Don't process completions if workflow is not running
    if (execution.status !== 'running') {
      logger.warn('⚠️ Ignoring node completion - workflow is not running', { 
        executionId, 
        nodeId, 
        workflowStatus: execution.status 
      });
      return;
    }

    // 🛡️ GUARD: Don't process completions if node wasn't actually running
    const nodeState = execution.nodeStates[nodeId];
    if (!nodeState || nodeState.status !== 'running') {
      logger.warn('⚠️ Ignoring node completion - node was not in running state', { 
        executionId, 
        nodeId, 
        nodeStatus: nodeState?.status || 'no-state' 
      });
      return;
    }

    logger.info('✅ Workflow node completed', {
      executionId,
      nodeId,
      deliverableCount: deliverables.length,
    });

    // Update node state
    execution.nodeStates[nodeId] = {
      ...execution.nodeStates[nodeId],
      status: 'completed',
      completedAt: new Date().toISOString(),
      deliverables: deliverables.map(d => d.id),
      output: output || null,
    };

    // Remove from active nodes
    execution.activeNodeIds = (execution.activeNodeIds || []).filter(id => id !== nodeId);

    // Update stats
    execution.stats = {
      ...execution.stats,
      completedNodes: (execution.stats.completedNodes || 0) + 1,
    };

    // Add deliverables to context
    for (const d of deliverables) {
      execution.context.deliverables.push({
        nodeId,
        deliverableId: d.id,
        type: d.type,
        title: d.title,
        summary: this.extractSummaryFromContent(d.content, d.type),
        keyInsights: this.extractKeyInsightsFromContent(d.content),
        recommendations: this.extractRecommendationsFromContent(d.content),
      });
    }

    // Cross-tool context accumulation: extract insights from completed tool output
    // and append to projectKnowledge.completedInsights for subsequent tools
    try {
      const { ContextBuilder } = await import('./ContextBuilder');
      const nodeConfig = execution.nodes?.find((n: any) => n.id === nodeId);
      const toolName = nodeConfig?.data?.toolHint || nodeConfig?.data?.requiredTool || '';

      if (toolName && output) {
        const insight = ContextBuilder.extractInsightsFromToolOutput(toolName, output, nodeId);
        if (insight) {
          if (!execution.context.projectKnowledge.completedInsights) {
            execution.context.projectKnowledge.completedInsights = [];
          }
          execution.context.projectKnowledge.completedInsights.push(insight);

          logger.info('🔗 Cross-tool insight accumulated', {
            executionId,
            nodeId,
            toolName,
            summary: insight.summary.substring(0, 80),
            findingsCount: insight.keyFindings.length,
            totalInsights: execution.context.projectKnowledge.completedInsights.length,
          });
        }
      }
    } catch (insightError) {
      logger.warn('⚠️ Failed to accumulate cross-tool insights (non-critical)', {
        executionId,
        nodeId,
        error: insightError instanceof Error ? insightError.message : 'Unknown',
      });
    }

    await this.executionRepo.save(execution);

    // Emit WebSocket event
    if (execution.project?.workspace) {
      emitToWorkspace(execution.project.workspace.id, 'workflow:node_completed', {
        executionId,
        nodeId,
        deliverables: deliverables.map(d => ({
          id: d.id,
          type: d.type,
          title: d.title,
        })),
      });
    }

    // Find and start next nodes
    await this.startNextNodes(execution, nodeId);
  }

  /**
   * Called when a node (task) fails
   */
  async onNodeFailed(
    executionId: string,
    nodeId: string,
    errorMessage: string
  ): Promise<void> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId },
      relations: ['project', 'project.workspace'],
    });

    if (!execution) {
      logger.warn('⚠️ Execution not found for node failure (orphaned task)', { executionId, nodeId });
      return;
    }

    // Guard: Don't process failures if workflow is not running
    if (execution.status !== 'running') {
      logger.warn('⚠️ Ignoring node failure - workflow is not running', {
        executionId,
        nodeId,
        workflowStatus: execution.status,
      });
      return;
    }

    // Guard: Don't process failures if node wasn't actually running
    const nodeState = execution.nodeStates[nodeId];
    if (!nodeState || nodeState.status !== 'running') {
      logger.warn('⚠️ Ignoring node failure - node was not in running state', {
        executionId,
        nodeId,
        nodeStatus: nodeState?.status || 'no-state',
      });
      return;
    }

    logger.error('❌ Workflow node failed', {
      executionId,
      nodeId,
      errorMessage,
    });

    // Update node state
    execution.nodeStates[nodeId] = {
      ...execution.nodeStates[nodeId],
      status: 'failed',
      error: errorMessage,
      completedAt: new Date().toISOString(),
    };

    // Remove from active nodes
    execution.activeNodeIds = (execution.activeNodeIds || []).filter(id => id !== nodeId);

    // Update stats
    execution.stats = {
      ...execution.stats,
      failedNodes: (execution.stats.failedNodes || 0) + 1,
    };

    await this.executionRepo.save(execution);

    // Emit WebSocket event
    if (execution.project?.workspace) {
      emitToWorkspace(execution.project.workspace.id, 'workflow:node_failed', {
        executionId,
        nodeId,
        error: errorMessage,
      });
    }

    // Check if workflow should be marked as complete/failed
    await this.checkWorkflowCompletion(execution);
  }

  /**
   * Find and start next nodes after one completes
   */
  private async startNextNodes(
    execution: WorkflowExecution,
    completedNodeId: string
  ): Promise<void> {
    // 🛑 CRITICAL FIX: Check if execution is still running
    // If user stopped the workflow, do NOT start next nodes
    if (execution.status !== 'running') {
      logger.warn('🛑 Workflow is not running, skipping next nodes', { 
        executionId: execution.id, 
        status: execution.status 
      });
      return;
    }

    // Find outgoing edges
    const outgoingEdges = execution.edges.filter((e: any) => e.source === completedNodeId);

    if (outgoingEdges.length === 0) {
      // No more nodes - check if workflow is complete
      await this.checkWorkflowCompletion(execution);
      return;
    }

    // Load project for later use
    const project = await this.projectRepo.findOne({
      where: { id: execution.projectId },
      relations: ['workspace'],
    });

    for (const edge of outgoingEdges) {
      const targetNodeId = edge.target;
      const targetNode = execution.nodes.find((n: any) => n.id === targetNodeId);

      if (!targetNode) continue;

      // Check if all dependencies are met
      const incomingEdges = execution.edges.filter((e: any) => e.target === targetNodeId);
      const allDependenciesMet = incomingEdges.every((e: any) => 
        execution.nodeStates[e.source]?.status === 'completed'
      );

      if (allDependenciesMet && execution.nodeStates[targetNodeId]?.status === 'pending') {
        await this.startNode(execution, targetNode, project!);
      }
    }
  }

  /**
   * Check if workflow is complete
   */
  private async checkWorkflowCompletion(execution: WorkflowExecution): Promise<void> {
    // Check ALL nodes in the workflow, not just those with state
    const allNodes = execution.nodes || [];

    // If no nodes, nothing to complete
    if (allNodes.length === 0) {
      logger.warn('⚠️ No nodes in workflow, skipping completion check');
      return;
    }

    // Check if ALL nodes have a terminal status (completed, skipped, or failed)
    const nodeStatuses = allNodes.map((node: any) => ({
      nodeId: node.id,
      status: execution.nodeStates[node.id]?.status || 'pending',
    }));

    const allTerminal = nodeStatuses.every(
      n => n.status === 'completed' || n.status === 'skipped' || n.status === 'failed'
    );

    const failedNodes = nodeStatuses.filter(n => n.status === 'failed');
    const pendingNodes = nodeStatuses.filter(n => n.status === 'pending');
    const runningNodes = nodeStatuses.filter(n => n.status === 'running');

    logger.info('🔍 Checking workflow completion', {
      executionId: execution.id,
      totalNodes: allNodes.length,
      completedNodes: nodeStatuses.filter(n => n.status === 'completed').length,
      failedNodes: failedNodes.length,
      pendingNodes: pendingNodes.length,
      runningNodes: runningNodes.length,
      allTerminal,
    });

    if (allTerminal) {
      if (failedNodes.length > 0) {
        // At least one node failed — mark workflow as failed
        logger.error('❌ Workflow has failed nodes, marking as failed', {
          executionId: execution.id,
          failedNodeIds: failedNodes.map(n => n.nodeId),
        });
        await this.failWorkflow(execution, `${failedNodes.length} node(s) failed`);
      } else {
        logger.info('✅ All nodes completed, marking workflow as complete');
        await this.completeWorkflow(execution);
      }
    } else if (pendingNodes.length > 0 && runningNodes.length === 0) {
      // Some nodes are still pending but nothing is running - might need to start them
      logger.warn('⚠️ Workflow has pending nodes but nothing running', {
        pendingNodes: pendingNodes.map(n => n.nodeId),
      });
    }
  }

  /**
   * Mark workflow as failed
   */
  private async failWorkflow(execution: WorkflowExecution, reason: string): Promise<void> {
    execution.status = 'failed';
    execution.completedAt = new Date();
    execution.stats.totalDuration =
      new Date().getTime() - new Date(execution.startedAt!).getTime();

    await this.executionRepo.save(execution);

    // Emit WebSocket event
    const project = await this.projectRepo.findOne({
      where: { id: execution.projectId },
      relations: ['workspace'],
    });

    if (project?.workspace) {
      emitToWorkspace(project.workspace.id, 'workflow:failed', {
        executionId: execution.id,
        reason,
        stats: execution.stats,
      });
    }

    logger.error('❌ Workflow marked as failed', {
      executionId: execution.id,
      reason,
      stats: execution.stats,
    });
  }

  /**
   * Complete the workflow
   * 🔄 AUTONOMOUS MODE: If enabled, generates next phase instead of completing
   */
  private async completeWorkflow(execution: WorkflowExecution): Promise<void> {
    logger.info('🎉 Workflow phase completed', { executionId: execution.id });

    // Get project with workspace and owner for email notifications
    const project = await this.projectRepo.findOne({
      where: { id: execution.projectId },
      relations: ['workspace', 'workspace.owner', 'tasks'],
    });

    if (!project) {
      logger.warn('Project not found for workflow completion', { projectId: execution.projectId });
      return;
    }

    // 🔄 AUTONOMOUS MODE: Check if we should continue
    if (project.isAutonomous) {
      const shouldContinue = await this.checkAutonomousContinuation(project, execution);
      
      if (shouldContinue.continue) {
        logger.info('🔄 Autonomous mode: Starting next phase', { 
          projectId: project.id,
          currentPhase: execution.context.variables?.autonomousPhaseCount || 1,
        });
        
        await this.runAutonomousPhase(project, execution);
        return; // Don't mark as complete yet
      } else {
        logger.info('🛑 Autonomous mode: Stopping', { 
          reason: shouldContinue.reason,
          projectId: project.id,
        });
        
        // Send email notification that autonomous mode completed
        await this.sendAutonomousCompletionEmail(project, execution, shouldContinue.reason);
      }
    }

    // Mark workflow as completed
    execution.status = 'completed';
    execution.completedAt = new Date();
    execution.stats.totalDuration = 
      new Date().getTime() - new Date(execution.startedAt!).getTime();

    await this.executionRepo.save(execution);

    // 🎯 Create final product from all workflow deliverables
    try {
      await this.createFinalProduct(execution, project);
    } catch (err) {
      logger.error('Failed to create final product', { 
        executionId: execution.id, 
        error: err instanceof Error ? err.message : 'Unknown' 
      });
    }

    // Emit WebSocket event
    if (project?.workspace) {
      emitToWorkspace(project.workspace.id, 'workflow:completed', {
        executionId: execution.id,
        projectId: execution.projectId,
        stats: execution.stats,
        isAutonomous: project.isAutonomous,
      });
    }

    // ✉️ Start post-validation email sequence
    try {
      const { emailSequenceService } = await import('./EmailSequenceService');
      const owner = project?.workspace?.owner;
      if (owner) {
        await emailSequenceService.startPostValidationSequence(owner.id, execution.projectId);
      }
    } catch (err) {
      logger.error('Failed to start email sequence', {
        executionId: execution.id,
        error: err instanceof Error ? err.message : 'Unknown',
      });
    }

    // 🔄 Complete validation iteration if this is a re-validation
    try {
      const iterationId = execution.context?.variables?.validationIterationId;
      if (iterationId) {
        const { validationIterationService } = await import('./ValidationIterationService');
        // Collect deliverable and task IDs from this execution
        const deliverableIds: string[] = [];
        const taskIds: string[] = [];
        if (execution.nodeStates) {
          for (const state of Object.values(execution.nodeStates) as any[]) {
            if (state.taskId) taskIds.push(state.taskId);
            if (state.deliverableIds) deliverableIds.push(...state.deliverableIds);
          }
        }
        await validationIterationService.completeIteration(iterationId, deliverableIds, taskIds);
      }
    } catch (err) {
      logger.error('Failed to complete validation iteration', {
        executionId: execution.id,
        error: err instanceof Error ? err.message : 'Unknown',
      });
    }
  }

  /**
   * 🔄 Check if autonomous mode should continue
   */
  private async checkAutonomousContinuation(
    project: Project, 
    execution: WorkflowExecution
  ): Promise<{ continue: boolean; reason: string }> {
    // 🔍 RELOAD: Get latest stats (updated by CostTrackingService)
    const freshExecution = await this.executionRepo.findOne({ where: { id: execution.id } });
    if (freshExecution && freshExecution.stats) {
        execution.stats = freshExecution.stats;
        logger.debug('💰 Reloaded execution stats for budget check', {
            executionId: execution.id,
            spent: execution.stats.estimatedCost,
            budget: project.autonomousCreditBudget
        });
    }

    // 1. Budget check - only stop when credits exhausted
    const budget = project.autonomousCreditBudget || 0;
    const spent = execution.stats.estimatedCost || 0;
    
    if (budget > 0 && spent >= budget) {
      return { continue: false, reason: 'Credit budget exhausted' };
    }

    // 2. Check if user has enough credits in their account
    const { CreditService } = await import('./CreditService');
    const workspaceOwner = project.workspace?.owner;
    
    if (workspaceOwner) {
      const userBalance = await CreditService.getBalance(workspaceOwner.id);
      if (userBalance.total <= 0) {
        return { continue: false, reason: 'User credits exhausted' };
      }
    }

    // 3. AI decides if more work is needed
    const { AutonomousTaskGenerator } = await import('./AutonomousTaskGenerator');
    const result = await AutonomousTaskGenerator.generateNextTasks({
      projectDescription: project.description || '',
      projectCategory: project.projectCategory || 'general',
      completedDeliverables: execution.context.deliverables,
      projectGoals: execution.context.projectKnowledge.goals,
      currentPhase: execution.context.variables?.autonomousPhaseCount || 1,
      workspaceId: project.workspace?.id,
    });

    if (result.isProjectComplete || result.tasks.length === 0) {
      return { 
        continue: false, 
        reason: result.completionReason || 'AI determined project is complete' 
      };
    }

    // Store generated tasks for use in runAutonomousPhase
    execution.context.variables = {
      ...execution.context.variables,
      pendingAutonomousTasks: result.tasks,
      lastGenerationReasoning: result.reasoning,
    };
    await this.executionRepo.save(execution);

    return { continue: true, reason: 'Autonomous mode active' };
  }

  /**
   * 🔄 Run the next autonomous phase
   */
  private async runAutonomousPhase(
    project: Project, 
    execution: WorkflowExecution
  ): Promise<void> {
    const nextTasks = execution.context.variables?.pendingAutonomousTasks || [];
    
    if (nextTasks.length === 0) {
      // Nothing more to do, complete the workflow
      execution.status = 'completed';
      execution.completedAt = new Date();
      await this.executionRepo.save(execution);
      return;
    }

    // 1. Create new agents for tasks
    const { AgentTeamGenerator } = await import('./AgentTeamGenerator');
    const newAgents = await AgentTeamGenerator.createAgentTeam(
      project.workspace.id,
      nextTasks.map((t: any) => ({
        role: t.assignToRole,
        reason: `Autonomous Phase: ${t.title}`,
        priority: t.priority === 'high' ? 1 : t.priority === 'medium' ? 2 : 3,
        tools: [t.tool],
      }))
    );

    // 2. Create new nodes from agents and tasks
    const existingNodeCount = execution.nodes.length;
    const newNodes: WorkflowNodeDefinition[] = [];
    const newEdges: WorkflowEdgeDefinition[] = [];
    
    // Find the last completed node to connect from
    const lastCompletedNodeId = Object.entries(execution.nodeStates)
      .filter(([_, state]) => state.status === 'completed')
      .sort((a, b) => {
        const aTime = a[1].completedAt ? new Date(a[1].completedAt).getTime() : 0;
        const bTime = b[1].completedAt ? new Date(b[1].completedAt).getTime() : 0;
        return bTime - aTime;
      })[0]?.[0];

    newAgents.forEach((agent: any, index: number) => {
      const task = nextTasks[index];
      
      newNodes.push({
        id: agent.id,
        type: 'agent',
        agentRole: agent.role,
        label: agent.role,
        position: { 
          x: 100 + ((existingNodeCount + index) * 300), 
          y: 150 + (index % 2 === 0 ? 0 : 150) 
        },
        taskTemplate: {
          title: task.title,
          description: task.description,
          toolHint: task.tool,
        },
      });

      // Connect first new node to last completed node
      if (index === 0 && lastCompletedNodeId) {
        newEdges.push({
          id: `e-${lastCompletedNodeId}-${agent.id}`,
          source: lastCompletedNodeId,
          target: agent.id,
          label: 'autonomous-context',
        });
      } else if (index > 0) {
        // Chain subsequent nodes
        const prevAgent = newAgents[index - 1];
        newEdges.push({
          id: `e-${prevAgent.id}-${agent.id}`,
          source: prevAgent.id,
          target: agent.id,
          label: 'context',
        });
      }

      // Initialize node state
      execution.nodeStates[agent.id] = { status: 'pending' };
    });

    // 3. Update execution
    execution.nodes = [...execution.nodes, ...newNodes];
    execution.edges = [...execution.edges, ...newEdges];
    execution.context.variables = {
      ...execution.context.variables,
      autonomousPhaseCount: (execution.context.variables?.autonomousPhaseCount || 0) + 1,
      pendingAutonomousTasks: undefined, // Clear pending tasks
    };
    execution.stats.totalNodes = execution.nodes.length;
    execution.status = 'running';

    await this.executionRepo.save(execution);

    // 4. Update project last autonomous run
    project.lastAutonomousRun = new Date();
    await this.projectRepo.save(project);

    // 5. Start root nodes of new phase (first new node)
    if (newNodes.length > 0) {
      const rootNodes = newNodes.filter(n => !newEdges.some(e => e.target === n.id));
      
      for (const node of rootNodes) {
        await this.startNode(execution, node, project);
      }
    }

    // 6. Emit event
    if (project.workspace) {
      emitToWorkspace(project.workspace.id, 'workflow:autonomous_phase_started', {
        executionId: execution.id,
        phaseNumber: execution.context.variables.autonomousPhaseCount,
        newTasks: nextTasks.map((t: any) => t.title),
        totalNodes: execution.nodes.length,
      });
    }

    logger.info('🔄 Autonomous phase started', {
      executionId: execution.id,
      phase: execution.context.variables.autonomousPhaseCount,
      newTaskCount: newNodes.length,
      totalNodes: execution.nodes.length,
    });
  }

  /**
   * 📧 Send email notification when autonomous workflow completes
   */
  private async sendAutonomousCompletionEmail(
    project: Project,
    execution: WorkflowExecution,
    reason: string
  ): Promise<void> {
    try {
      const owner = project.workspace?.owner;
      if (!owner?.email) {
        logger.warn('Cannot send email - no owner email found', { projectId: project.id });
        return;
      }

      // Get deliverable summary
      const deliverableCount = execution.context.deliverables.length;
      const phases = execution.context.variables?.autonomousPhaseCount || 1;
      
      const { sendEmail } = await import('../utils/email');
      
      await sendEmail({
        to: owner.email,
        subject: `🎉 Your Digital Office has completed work on "${project.name}"`,
        html: `
          <h2>Your Digital Office has finished working!</h2>
          <p><strong>Project:</strong> ${project.name}</p>
          <p><strong>Reason for completion:</strong> ${reason}</p>
          <p><strong>Work completed:</strong></p>
          <ul>
            <li>Phases completed: ${phases}</li>
            <li>Deliverables created: ${deliverableCount}</li>
            <li>Total duration: ${Math.round((execution.stats.totalDuration || 0) / 60000)} minutes</li>
          </ul>
          <p><a href="${process.env.FRONTEND_URL}/office/${project.id}">View your deliverables →</a></p>
        `,
      });

      logger.info('📧 Autonomous completion email sent', { 
        email: owner.email, 
        projectId: project.id 
      });
    } catch (error) {
      logger.error('Failed to send autonomous completion email', {
        error: error instanceof Error ? error.message : 'Unknown',
        projectId: project.id,
      });
    }
  }

  /**
   * Create final product package from all workflow deliverables
   * 🎯 MASTER REPORT: Aggregates all agent deliverables into one comprehensive report
   */
  private async createFinalProduct(execution: WorkflowExecution, project: Project): Promise<void> {
    const { ProductBuilderFactory } = await import('./productBuilders');
    
    // Use statically-imported entities
    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);

    // Get all task IDs from this workflow execution
    const taskIds = Object.keys(execution.nodeStates)
      .map(nodeId => execution.nodeStates[nodeId].taskId)
      .filter((id): id is string => !!id);

    if (taskIds.length === 0) {
      logger.info('No tasks found in workflow, skipping final product creation');
      return;
    }

    // Fetch all deliverables from workflow tasks WITH agent relations
    // 🎯 FIX: Filter out any previously generated master reports to avoid self-reference
    const allDeliverables = await deliverableRepo
      .createQueryBuilder('d')
      .leftJoinAndSelect('d.generatedByAgent', 'agent')
      .where('d.taskId IN (:...taskIds)', { taskIds })
      .orderBy('d.createdAt', 'ASC')
      .getMany();

    const deliverables = allDeliverables.filter(d => !d.isMaster);

    logger.info('🏭 Creating final product (Master Report)', {
      executionId: execution.id,
      projectCategory: project.projectCategory,
      deliverableCount: deliverables.length,
      deliverableTypes: deliverables.map(d => d.type),
      taskIds,
    });

    // 🎯 BUILD ARTIFACTS from all deliverables
    const artifacts = deliverables.map((d, index) => ({
      id: d.id,
      type: d.type as any, // Cast to handle DeliverableType → ArtifactType
      title: d.title,
      description: d.description || '',
      content: d.content,
      displayFormat: ((d.content as any)?.formats?.svg ? 'svg' : 
                      (d.content as any)?.formats?.html ? 'html' : 'json') as 'svg' | 'html' | 'json' | 'markdown',
      order: index,
      generatedAt: d.createdAt,
      deliverableId: d.id,
    }));

    // 🎯 BUILD RELATED DELIVERABLES for cross-referencing
    const relatedDeliverables = deliverables.map(d => {
      const agent = d.generatedByAgent; // The Agent object from relation
      return {
        id: d.id,
        title: d.title,
        type: d.type,
        summary: (d.content as any)?.summary || (d.content as any)?.executiveSummary || '',
        agentRole: agent?.role || 'Unknown',
      };
    });

    // 🎯 AGGREGATE FINDINGS from all deliverables
    const keyFindings: string[] = [];
    const insights: string[] = [];
    const recommendations: string[] = [];
    const nextSteps: string[] = [];

    for (const d of deliverables) {
      const content = d.content as any;
      if (content?.findings) keyFindings.push(...content.findings);
      if (content?.keyFindings) keyFindings.push(...content.keyFindings);
      if (content?.insights) insights.push(...content.insights);
      if (content?.recommendations) recommendations.push(...content.recommendations);
      if (content?.nextSteps) nextSteps.push(...content.nextSteps);
      
      // Also extract from our smart extractors
      keyFindings.push(...this.extractKeyInsightsFromContent(content));
      recommendations.push(...this.extractRecommendationsFromContent(content));
    }

    // 🧠 AI-POWERED SYNTHESIS - Create unified report from all deliverables
    let executiveSummary = '';
    let synthesizedFindings: string[] = [];
    let synthesizedRecommendations: string[] = [];
    let synthesizedInsights: string[] = [];
    let synthesizedNextSteps: string[] = [];
    
    try {
      const { UnifiedAIService } = await import('../framework/integration/UnifiedAIService');
      
      // Build context from all deliverables
      const deliverablesSummary = deliverables.map(d => {
        const agent = d.generatedByAgent;
        const role = agent?.role || 'Agent';
        const summary = this.extractSummaryFromContent(d.content, d.type);
        const contentPreview = this.extractContentPreview(d.content, d.type, 1000);
        return `## ${role}: ${d.title}\n${summary}\n\n${contentPreview}`;
      }).join('\n\n---\n\n');
      
      const synthesisPrompt = `You are a Senior Business Analyst synthesizing a comprehensive report for "${project.name}".

**Project:** ${project.name}
**Description:** ${project.description || 'No description provided'}

**Team Contributions:**
${deliverablesSummary}

**Existing Findings:**
${[...new Set(keyFindings)].slice(0, 10).map(f => `- ${f}`).join('\n')}

**Existing Recommendations:**
${[...new Set(recommendations)].slice(0, 10).map(r => `- ${r}`).join('\n')}

---

**YOUR TASK:**
Create a SYNTHESIZED REPORT that:
1. Combines insights from ALL team members into a coherent narrative
2. Identifies cross-cutting themes and patterns
3. Prioritizes recommendations based on impact
4. Does NOT just list what each agent did — synthesize into unified conclusions

**CRITICAL RULES:**
- Every text field MUST reference "${project.name}" by name and include SPECIFIC data (numbers, percentages, metrics, names)
- NEVER use vague phrases like "significant opportunities", "robust solution", "key stakeholders"
- Each recommendation MUST be formatted as "Action Title: 2-3 sentence description with specific details, metrics, and rationale."
- Insights MUST be analytical interpretations — NOT restatements of findings
- Next steps MUST be concrete actions specific to ${project.name} with clear owners and deliverables

**REQUIRED OUTPUT FORMAT (JSON):**
{
  "executiveSummary": "2-3 paragraphs with SPECIFIC data points from the research. Include actual numbers, market sizes, user segments, or metrics discovered. Reference specific deliverables produced.",
  "keyFindings": [
    "Finding with specific data point or metric",
    "Finding 2 with concrete evidence",
    "Finding 3", "Finding 4", "Finding 5"
  ],
  "insights": [
    "IMPLICATION: What do the combined findings mean for ${project.name}'s strategy? (Do NOT repeat any number or metric from keyFindings)",
    "OPPORTUNITY: What gap or opportunity emerges from connecting the findings? (Must contain NEW analysis not in keyFindings)",
    "RISK: What risk or challenge should ${project.name} be aware of? (Must add new perspective, not restate findings)"
  ],
  "prioritizedRecommendations": [
    "Recommendation Title: 2-3 sentences explaining what to do, why, and expected impact with metrics.",
    "Second Priority Title: Description with specific implementation details.",
    "Third Priority Title: Description with measurable success criteria."
  ],
  "nextSteps": [
    "Specific action for ${project.name} with clear deliverable and owner",
    "Concrete milestone with timeline reference",
    "Measurable validation step tied to a specific finding",
    "Implementation action referencing a specific recommendation",
    "Review/testing step with specific criteria"
  ]
}`;

      logger.info('🧠 Generating AI synthesis for Master Report...');
      
      const response = await UnifiedAIService.complete({
        taskTitle: 'Master Report Synthesis',
        taskDescription: 'Synthesizing comprehensive report from all agent deliverables',
        workspaceId: project.workspace?.id,
        systemPrompt: 'You are an expert business analyst. Return only valid JSON.',
        userPrompt: synthesisPrompt,
        priority: 'quality',
        jsonMode: true,
      });
      
      if (response.content) {
        try {
          // Extract JSON from response content
          const jsonMatch = response.content.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            let synthesis: any;
            try {
              synthesis = JSON.parse(jsonMatch[0]);
            } catch (parseErr) {
              // JSON.parse failed — try JSONRepair (handles bad escape chars, trailing commas, etc.)
              logger.warn('⚠️ AI synthesis JSON.parse failed, attempting repair', {
                error: parseErr instanceof Error ? parseErr.message : 'Unknown',
                preview: jsonMatch[0].substring(0, 200),
              });
              const { JSONRepair } = await import('../utils/jsonRepair');
              const repairResult = JSONRepair.repairAndParse(jsonMatch[0]);
              if (repairResult.success) {
                synthesis = repairResult.data;
                logger.info('✅ JSONRepair recovered AI synthesis');
              } else {
                logger.warn('⚠️ JSONRepair also failed for AI synthesis');
              }
            }

            if (synthesis) {
              executiveSummary = synthesis.executiveSummary || '';
              synthesizedFindings = synthesis.keyFindings || [];
              synthesizedRecommendations = synthesis.prioritizedRecommendations || [];
              synthesizedInsights = synthesis.insights || [];
              synthesizedNextSteps = synthesis.nextSteps || [];

              logger.info('✅ AI synthesis complete', {
                summaryLength: executiveSummary.length,
                findingsCount: synthesizedFindings.length,
                recommendationsCount: synthesizedRecommendations.length,
                insightsCount: synthesizedInsights.length,
                nextStepsCount: synthesizedNextSteps.length,
              });
            }
          }
        } catch (parseErr) {
          logger.warn('⚠️ Failed to parse AI synthesis JSON', {
            error: parseErr instanceof Error ? parseErr.message : 'Unknown'
          });
        }
      }
    } catch (err) {
      logger.warn('⚠️ AI synthesis failed, using fallback', { 
        error: err instanceof Error ? err.message : 'Unknown' 
      });
    }
    
    // Fallback if AI synthesis fails
    if (!executiveSummary) {
      const agentContributions = deliverables.map(d => {
        const agent = d.generatedByAgent;
        const role = agent?.role || 'Agent';
        return `**${role}**: ${d.title}`;
      }).join('\n');
      
      executiveSummary = `This comprehensive report synthesizes work from ${deliverables.length} team members across the ${project.name} project.\n\n${agentContributions}`;
    }
    
    // Overlap coefficient (Szymkiewicz-Simpson) for dedup — more aggressive than Jaccard
    const wordSimilarity = (a: string, b: string): number => {
      const wordsA = new Set(a.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(w => w.length > 3));
      const wordsB = new Set(b.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(w => w.length > 3));
      if (wordsA.size === 0 || wordsB.size === 0) return 0;
      let intersection = 0;
      wordsA.forEach(w => { if (wordsB.has(w)) intersection++; });
      return intersection / Math.min(wordsA.size, wordsB.size);
    };

    // Strip prefixes like "Strategic insight:", "Key finding:" before comparing
    const stripPrefix = (s: string): string =>
      s.replace(/^(strategic\s+insight|key\s+insight|insight|key\s+finding|finding|recommendation)\s*:\s*/i, '').trim();

    // Smart dedup: overlap coefficient > 0.5 means duplicate
    const dedupeBySmartSimilarity = (items: string[]): string[] => {
      const result: string[] = [];
      for (const item of items) {
        const clean = stripPrefix(item);
        const isDupe = result.some(existing => wordSimilarity(stripPrefix(existing), clean) > 0.5);
        if (!isDupe && clean.length >= 10) result.push(item);
      }
      return result;
    };

    // Cross-dedup: remove items from `items` that are too similar to `against`
    const crossDedup = (items: string[], against: string[]): string[] => {
      return items.filter(item => {
        const clean = stripPrefix(item);
        return !against.some(ref => wordSimilarity(stripPrefix(ref), clean) > 0.5);
      });
    };

    // Generic next-steps blocklist
    const NEXTSTEPS_BLOCKLIST = [
      'review and approve deliverables', 'review and approve the deliverables',
      'schedule follow-up meetings', 'schedule follow-up meetings to discuss',
      'review and prioritize the recommendations', 'schedule team review',
      'gather additional data to inform', 'assign responsibilities',
      'set up progress tracking', 'create detailed project timeline',
      'conduct user research', 'develop a marketing plan',
      'further research is needed', 'establish strategic partnerships',
      'review and finalize', 'share with stakeholders', 'plan next phase',
      'discuss implementation details', 'milestone checkpoints',
    ];

    const filterGenericNextSteps = (steps: string[]): string[] => {
      return steps.filter(step => {
        const lower = step.toLowerCase();
        return !NEXTSTEPS_BLOCKLIST.some(blocked => lower.includes(blocked));
      });
    };

    // Merge synthesized with extracted (prioritize synthesis)
    keyFindings.unshift(...synthesizedFindings);
    recommendations.unshift(...synthesizedRecommendations);
    insights.unshift(...synthesizedInsights);
    nextSteps.unshift(...synthesizedNextSteps);

    // Apply smart deduplication
    const uniqueKeyFindings = dedupeBySmartSimilarity(keyFindings).slice(0, 6);
    const dedupedRecommendations = dedupeBySmartSimilarity(recommendations).slice(0, 6);

    // Ensure all recommendations have "Title: Body" format for frontend parsing
    const ensureTitleFormat = (rec: string): string => {
      const colonIdx = rec.indexOf(':');
      // Already has Title: Body format (colon in first 60 chars)
      if (colonIdx > 0 && colonIdx < 60) return rec;
      // Extract action phrase before prepositions as title
      const match = rec.match(/^(.{10,50}?)\s+(?:to\s|for\s|by\s|with\s|that\s|based\s|outlining\s|regarding\s|through\s|using\s|in\s+order\s)/i);
      if (match) {
        return `${match[1].trim()}: ${rec}`;
      }
      // Fallback: first 5 words as title
      const words = rec.split(/\s+/);
      if (words.length >= 6) {
        return `${words.slice(0, 5).join(' ')}: ${rec}`;
      }
      return rec;
    };
    const uniqueRecommendations = dedupedRecommendations.map(ensureTitleFormat);

    // Cross-dedup insights against findings (insights must NOT repeat findings)
    // Also check for shared numbers/metrics — if an insight contains the same specific number as a finding, it's a rehash
    const extractNumbers = (s: string): Set<string> => {
      const matches = s.match(/\$[\d,.]+\s*(?:billion|million|B|M|K)?|\d+%|\d+\.\d+/gi) || [];
      return new Set(matches.map(m => m.toLowerCase()));
    };
    const findingNumbers = new Set<string>();
    uniqueKeyFindings.forEach(f => extractNumbers(f).forEach(n => findingNumbers.add(n)));

    const dedupedInsights = dedupeBySmartSimilarity(insights);
    const uniqueInsights = crossDedup(dedupedInsights, uniqueKeyFindings)
      .filter(insight => {
        // Also filter insights that share specific numbers/metrics with findings
        const insightNums = extractNumbers(insight);
        if (insightNums.size === 0) return true; // No numbers — keep it
        let sharedCount = 0;
        insightNums.forEach(n => { if (findingNumbers.has(n)) sharedCount++; });
        return sharedCount < insightNums.size; // Keep only if it has at least 1 unique number
      })
      .slice(0, 4);

    // Filter generic next steps, then dedup
    const filteredNextSteps = filterGenericNextSteps(nextSteps);
    const uniqueNextSteps = dedupeBySmartSimilarity(filteredNextSteps).slice(0, 5);

    // Fallback for empty next steps: generate project-specific ones from actual findings
    if (uniqueNextSteps.length === 0 && uniqueKeyFindings.length > 0) {
      const projectName = project.name || 'the project';
      uniqueNextSteps.push(
        `Validate key findings through user interviews with ${projectName} target users`,
        `Build and test prototype addressing the top user pain points identified for ${projectName}`,
      );
      if (uniqueRecommendations.length > 0) {
        uniqueNextSteps.push(`Create implementation roadmap based on the ${uniqueRecommendations.length} prioritized recommendations above`);
        const topRec = stripPrefix(uniqueRecommendations[0]).substring(0, 80);
        uniqueNextSteps.push(`Execute highest-priority action: ${topRec}`);
      }
    }

    // NO fallback that duplicates findings into insights — if AI didn't generate insights, leave empty

    // Build product using ACTUAL DELIVERABLE TYPES
    const productResult = ProductBuilderFactory.build(deliverables);

    // Find or create the main delivery package for this project
    let mainPackage = await packageRepo.findOne({
      where: { projectId: project.id },
      order: { createdAt: 'DESC' },
    });

    if (mainPackage) {
      // UPDATE existing package with aggregated data
      mainPackage.title = `${project.name} - Master Report`;
      mainPackage.executiveSummary = executiveSummary;
      mainPackage.artifacts = artifacts;
      mainPackage.relatedDeliverables = relatedDeliverables;
      // 🎯 FIX: Use pre-deduplicated arrays with intelligent normalization
      mainPackage.keyFindings = uniqueKeyFindings;
      mainPackage.insights = uniqueInsights;
      mainPackage.recommendations = uniqueRecommendations;
      mainPackage.nextSteps = uniqueNextSteps;
      mainPackage.reportType = 'comprehensive';
      mainPackage.status = 'completed';
      mainPackage.deliveredAt = new Date();
      
      if (!mainPackage.primaryProduct) {
        mainPackage.primaryProduct = productResult.primaryProduct || undefined;
        mainPackage.supportingContent = productResult.supportingContent;
        mainPackage.productType = productResult.productType;
      } else {
        // Merge supporting content but keep existing primaryProduct
        mainPackage.supportingContent = {
          ...mainPackage.supportingContent,
          ...productResult.supportingContent,
        };
      }
      
      // 🎯 FIX: ALWAYS set Master Report layout (no conditional - override any existing)
      // This ensures the badge always shows "MASTER REPORT" regardless of existing layout
      mainPackage.layout = {
        type: 'comprehensive', // ✅ Valid ReportType enum value
        theme: mainPackage.layout?.theme, // Preserve existing theme if any
        metadata: mainPackage.layout?.metadata, // Preserve existing metadata
        sections: [
          { id: 'executive-summary', title: 'Executive Summary', component: 'ExecutiveSummary', order: 1, width: 'full', highlight: true },
          { id: 'deliverables', title: 'Team Deliverables', component: 'DeliverableGallery', order: 2, width: 'full', highlight: true },
          { id: 'key-findings', title: 'Key Findings', component: 'KeyFindings', order: 3, width: 'full', highlight: false },
          { id: 'recommendations', title: 'Recommendations', component: 'Recommendations', order: 4, width: 'full', highlight: false },
          { id: 'next-steps', title: 'Next Steps', component: 'NextSteps', order: 5, width: 'full', highlight: false },
        ],
        displayConfig: {
          badgeText: 'MASTER REPORT',
          badgeBackgroundColor: '#1f2937',
          badgeTextColor: '#ffffff',
          displayName: 'Master Report',
          icon: 'file-text',
        },
        visualElements: {
          showCharts: false,
          showImages: true,
          showQuotes: false,
          showTables: true,
          showMetrics: false,
          showDiagrams: true,
          showTimeline: false,
        },
      };
      
      await packageRepo.save(mainPackage);

      
      logger.info('✅ Updated package with Master Report', { 
        packageId: mainPackage.id,
        artifactCount: artifacts.length,
        findingsCount: keyFindings.length,
        productType: mainPackage.productType,
      });
    } else {
      // 🎯 FIX: Determine deliverer (default to first agent involved, or fallback)
      let deliveredById = deliverables[0]?.generatedByAgent?.id;
      
      if (!deliveredById) {
        // Fallback: try to find a Project Manager or any agent in the workspace to assign ownership
        try {
            const agentRepo = AppDataSource.getRepository(Agent);
            // Try to find ANY agent in this workspace (prefer PM)
            const fallbackAgent = await agentRepo.findOne({
                where: { workspace: { id: project.workspace?.id } },
                order: { createdAt: 'ASC' }
            });
            deliveredById = fallbackAgent?.id;
        } catch (e) {
            logger.warn('⚠️ Failed to find fallback agent for Master Report', { error: e });
        }
      }

      // 🎯 FIX: Use 'comprehensive' (valid ReportType) with proper displayConfig
      // Create a new package with full aggregation
      const newPackage = packageRepo.create({
        taskId: taskIds[0], // Use first task as reference
        deliveredById, // ✅ Assigned directly to avoid constraint violation
        title: `${project.name} - Master Report`,
        executiveSummary,
        methodology: productResult.supportingContent?.methodology || 'Multi-agent collaborative workflow',
        artifacts,
        // 🎯 FIX: Use pre-deduplicated arrays with intelligent normalization
        keyFindings: uniqueKeyFindings,
        insights: uniqueInsights,
        recommendations: uniqueRecommendations,
        nextSteps: uniqueNextSteps,
        relatedDeliverables,
        reportType: 'comprehensive',
        primaryProduct: productResult.primaryProduct || undefined,
        supportingContent: productResult.supportingContent,
        productType: productResult.productType,
        status: 'completed',
        deliveredAt: new Date(),
        projectId: project.id,
        workspaceId: project.workspace?.id,
        tags: ['workflow-report', 'master-report'],
        // 🎯 FIX: Use valid ReportType enum value with full displayConfig
        layout: {
          type: 'comprehensive', // ✅ Valid ReportType enum value
          sections: [
            { id: 'executive-summary', title: 'Executive Summary', component: 'ExecutiveSummary', order: 1, width: 'full', highlight: true },
            { id: 'deliverables', title: 'Team Deliverables', component: 'DeliverableGallery', order: 2, width: 'full', highlight: true },
            { id: 'key-findings', title: 'Key Findings', component: 'KeyFindings', order: 3, width: 'full', highlight: false },
            { id: 'recommendations', title: 'Recommendations', component: 'Recommendations', order: 4, width: 'full', highlight: false },
            { id: 'next-steps', title: 'Next Steps', component: 'NextSteps', order: 5, width: 'full', highlight: false },
          ],
          displayConfig: {
            badgeText: 'MASTER REPORT',
            badgeBackgroundColor: '#1f2937',
            badgeTextColor: '#ffffff',
            displayName: 'Master Report',
            icon: 'file-text',
          },
          visualElements: {
            showCharts: false,
            showImages: true,
            showQuotes: false,
            showTables: true,
            showMetrics: false,
            showDiagrams: true,
            showTimeline: false,
          },
        },
      });

      
      await packageRepo.save(newPackage);
      
      logger.info('✅ Created new Master Report package', { 
        packageId: newPackage.id,
        artifactCount: artifacts.length,
        findingsCount: keyFindings.length,
        productType: productResult.productType,
      });
    }
  }

  /**
   * Pause execution for human review
   */
  private async pauseForHumanReview(
    execution: WorkflowExecution,
    node: WorkflowNodeDefinition
  ): Promise<void> {
    logger.info('⏸️ Pausing workflow for human review', {
      executionId: execution.id,
      nodeId: node.id,
    });

    execution.status = 'paused';
    execution.pausedAtNodeId = node.id;
    execution.pauseReason = node.label || 'Human review checkpoint';

    await this.executionRepo.save(execution);

    // Emit WebSocket event
    const project = await this.projectRepo.findOne({
      where: { id: execution.projectId },
      relations: ['workspace'],
    });

    if (project?.workspace) {
      emitToWorkspace(project.workspace.id, 'workflow:paused', {
        executionId: execution.id,
        nodeId: node.id,
        reason: execution.pauseReason,
      });
    }
  }

  /**
   * Pause execution manually
   */
  async pauseExecution(executionId: string): Promise<WorkflowExecution> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId },
      relations: ['project', 'project.workspace'],
    });

    if (!execution) {
      throw new Error(`Execution ${executionId} not found`);
    }

    if (execution.status !== 'running') {
      throw new Error(`Cannot pause execution in ${execution.status} state`);
    }

    logger.info('⏸️ Pausing workflow execution...', { executionId });

    // Import AgentOrchestrator dynamically to avoid circular dependency
    const { AgentOrchestrator } = await import('./AgentOrchestrator');
    const orchestrator = new AgentOrchestrator();

    // Stop any currently running tasks
    for (const [nodeId, state] of Object.entries(execution.nodeStates)) {
      if (state.status === 'running' && state.taskId) {
        logger.info('⏸️ Stopping running task for pause', { nodeId, taskId: state.taskId });
        
        try {
          await orchestrator.forceStopTask(state.taskId);
          logger.info('✅ Task stopped for pause', { taskId: state.taskId });
        } catch (error: any) {
          logger.warn('⚠️ Failed to stop task for pause', { 
            taskId: state.taskId, 
            error: error.message 
          });
        }

        // Update node state to paused (not failed, so it can resume)
        execution.nodeStates[nodeId] = {
          ...state,
          status: 'pending', // Reset to pending so it can be resumed
        };
      }
    }

    // Also stop any in_progress tasks in the database for this project
    const inProgressTasks = await this.taskRepo.find({
      where: { 
        project: { id: execution.projectId },
        status: 'in_progress' as any
      }
    });

    for (const task of inProgressTasks) {
      try {
        await orchestrator.forceStopTask(task.id);
        logger.info('⏸️ Force stopped in_progress task for pause', { taskId: task.id });
      } catch (error: any) {
        logger.warn('⚠️ Failed to force stop task for pause', { taskId: task.id, error: error.message });
      }
      task.status = 'pending';
      task.result = null;
      await this.taskRepo.save(task);
    }

    execution.status = 'paused';
    execution.pauseReason = 'Manually paused';
    execution.pausedAtNodeId = execution.activeNodeIds?.[0] || null;
    execution.activeNodeIds = []; // Clear active nodes

    await this.executionRepo.save(execution);

    // Emit WebSocket event
    if (execution.project?.workspace) {
      emitToWorkspace(execution.project.workspace.id, 'workflow:paused', {
        executionId: execution.id,
        reason: 'Manually paused',
        nodeStates: execution.nodeStates,
      });
    }

    logger.info('⏸️ Workflow manually paused', { executionId });
    return execution;
  }

  /**
   * Resume execution
   * 🔄 NEW: Now supports resuming from both 'paused' AND 'stopped' states
   *        For stopped: continues from where it left off (completed nodes are skipped)
   */
  async resumeExecution(
    executionId: string,
    humanFeedback?: string
  ): Promise<WorkflowExecution> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId },
      relations: ['project', 'project.workspace'],
    });

    if (!execution) {
      throw new Error(`Execution ${executionId} not found`);
    }

    // 🔄 EXTENDED: Now handles both 'paused' and 'stopped' states
    if (execution.status !== 'paused' && execution.status !== 'stopped') {
      throw new Error(`Cannot resume execution in ${execution.status} state`);
    }

    const wasStopped = execution.status === 'stopped';

    // Add human feedback to context
    if (humanFeedback) {
      execution.context.humanFeedback.push({
        nodeId: execution.pausedAtNodeId || 'manual',
        feedback: humanFeedback,
        createdAt: new Date().toISOString(),
      });
    }

    // Mark checkpoint node as completed if it was a human checkpoint
    if (execution.pausedAtNodeId) {
      const pausedNode = execution.nodes.find((n: any) => n.id === execution.pausedAtNodeId);
      if (pausedNode?.isHumanCheckpoint) {
        execution.nodeStates[execution.pausedAtNodeId] = {
          ...execution.nodeStates[execution.pausedAtNodeId],
          status: 'completed',
          completedAt: new Date().toISOString(),
        };
      }
    }

    execution.status = 'running';
    const pausedNodeId = execution.pausedAtNodeId;
    execution.pausedAtNodeId = null;
    execution.pauseReason = null;

    await this.executionRepo.save(execution);

    // Emit WebSocket event
    if (execution.project?.workspace) {
      emitToWorkspace(execution.project.workspace.id, 'workflow:resumed', {
        executionId: execution.id,
        wasStopped,
      });
    }

    logger.info('▶️ Workflow resumed', { 
      executionId, 
      humanFeedback: !!humanFeedback,
      wasStopped,
    });

    // 🔄 NEW: Handle resuming from stopped state
    if (wasStopped) {
      // Find nodes that need to be restarted:
      // 1. Nodes that were 'running' or 'pending' when stopped
      // 2. Nodes that have all dependencies met but weren't started
      const nodesToRestart: any[] = [];
      
      for (const node of execution.nodes as any[]) {
        const nodeState = execution.nodeStates[node.id];
        
        // Skip already completed nodes
        if (nodeState?.status === 'completed') {
          logger.info('⏭️ Skipping completed node', { nodeId: node.id });
          continue;
        }
        
        // Check if node was in progress or cancelled
        if (nodeState?.status === 'running' || nodeState?.status === 'failed' || !nodeState) {
          // Check if all dependencies are met
          const incomingEdges = execution.edges.filter((e: any) => e.target === node.id);
          const allDependenciesMet = incomingEdges.every((e: any) => 
            execution.nodeStates[e.source]?.status === 'completed'
          );
          
          // If root node (no dependencies) or all deps met, restart it
          if (incomingEdges.length === 0 || allDependenciesMet) {
            nodesToRestart.push(node);
          }
        }
      }
      
      logger.info('🔄 Resuming workflow from checkpoint', {
        executionId,
        completedNodes: Object.values(execution.nodeStates).filter((s: any) => s.status === 'completed').length,
        nodesToRestart: nodesToRestart.length,
        nodeIdsToRestart: nodesToRestart.map(n => n.id),
      });
      
      // Load project for node execution
      const project = await this.projectRepo.findOne({
        where: { id: execution.projectId },
        relations: ['workspace'],
      });
      
      if (project) {
        // Restart all eligible nodes
        for (const node of nodesToRestart) {
          // Reset node state to pending before restarting
          execution.nodeStates[node.id] = {
            status: 'pending',
            startedAt: undefined,
            completedAt: undefined,
          };
          await this.executionRepo.save(execution);
          
          await this.startNode(execution, node, project);
        }
      }
    } else {
      // Continue from paused node (original behavior)
      if (pausedNodeId) {
        await this.startNextNodes(execution, pausedNodeId);
      }
    }

    return execution;
  }

  /**
   * Stop execution completely
   */
  async stopExecution(executionId: string): Promise<WorkflowExecution> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId },
      relations: ['project', 'project.workspace'],
    });

    if (!execution) {
      throw new Error(`Execution ${executionId} not found`);
    }

    logger.info('🛑 Stopping workflow execution...', { executionId });

    // Import AgentOrchestrator dynamically to avoid circular dependency
    const { AgentOrchestrator } = await import('./AgentOrchestrator');
    const orchestrator = new AgentOrchestrator();

    // Cancel any running tasks using forceStopTask
    for (const [nodeId, state] of Object.entries(execution.nodeStates)) {
      if (state.status === 'running' && state.taskId) {
        logger.info('🛑 Force stopping task for node', { nodeId, taskId: state.taskId });
        
        // Actually stop the task via AgentOrchestrator
        try {
          await orchestrator.forceStopTask(state.taskId);
          logger.info('✅ Task force stopped', { taskId: state.taskId });
        } catch (error: any) {
          logger.warn('⚠️ Failed to force stop task (may already be stopped)', { 
            taskId: state.taskId, 
            error: error.message 
          });
        }

        // Also update the task status in database
        const task = await this.taskRepo.findOne({ where: { id: state.taskId } });
        if (task) {
          task.status = 'cancelled';
          task.result = 'Workflow stopped by user';
          await this.taskRepo.save(task);
        }

        // Update node state to stopped
        execution.nodeStates[nodeId] = {
          ...state,
          status: 'failed', // or 'stopped' if you have that status
        };
      }
    }

    // Also cancel any pending OR in_progress tasks for this execution (catch any missed tasks)
    const tasksToCancel = await this.taskRepo.find({
      where: [
        { project: { id: execution.projectId }, status: 'pending' as any },
        { project: { id: execution.projectId }, status: 'in_progress' as any },
      ]
    });

    for (const task of tasksToCancel) {
      // Force stop if in_progress
      if (task.status === 'in_progress') {
        try {
          await orchestrator.forceStopTask(task.id);
          logger.info('🛑 Force stopped in_progress task', { taskId: task.id, title: task.title });
        } catch (error: any) {
          logger.warn('⚠️ Failed to force stop task', { taskId: task.id, error: error.message });
        }
      }
      
      task.status = 'cancelled';
      task.result = 'Workflow stopped by user';
      await this.taskRepo.save(task);
      logger.info('📭 Cancelled task', { taskId: task.id, previousStatus: task.status });
    }

    execution.status = 'stopped';
    execution.completedAt = new Date();

    await this.executionRepo.save(execution);

    // Emit WebSocket event
    if (execution.project?.workspace) {
      emitToWorkspace(execution.project.workspace.id, 'workflow:stopped', {
        executionId: execution.id,
        nodeStates: execution.nodeStates,
      });
    }

    logger.info('🛑 Workflow stopped successfully', { 
      executionId,
      cancelledTasksCount: Object.values(execution.nodeStates).filter(s => s.status === 'running').length,
      cancelledTasks: tasksToCancel.length
    });
    
    return execution;
  }

  /**
   * Get execution status
   */
  async getExecution(executionId: string): Promise<WorkflowExecution | null> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId },
      relations: ['project', 'template'],
    });

    // 🏥 Self-Repair: Hydrate missing deliverables from tasks if needed
    if (execution) {
      await this.hydrateMissingDeliverables(execution);
    }

    return execution;
  }

  /**
   * Self-healing: Populates missing deliverables in execution context/nodes from tasks
   * Handles legacy executions that ran before deliverable tracking was fully implemented
   */
  private async hydrateMissingDeliverables(execution: WorkflowExecution): Promise<void> {
    let hasChanges = false;
    
    // Ensure context structure exists
    if (!execution.context) {
        execution.context = {
            deliverables: [],
            projectKnowledge: {
                userInsights: [],
                designDecisions: [],
                constraints: [],
                goals: []
            },
            humanFeedback: [],
            humanReviews: [],
            variables: {}
        };
    }
    if (!execution.context.deliverables) execution.context.deliverables = [];

    // Use local copies to ensure TypeORM detects changes
    const updatedNodeStates = JSON.parse(JSON.stringify(execution.nodeStates || {}));
    const updatedContext = JSON.parse(JSON.stringify(execution.context || { deliverables: [] }));
    
    // Ensure context structure exists in copy
    if (!updatedContext.deliverables) updatedContext.deliverables = [];

    logger.info('🏥 Starting hydration check', { 
        executionId: execution.id, 
        nodesCount: Object.keys(updatedNodeStates).length 
    });

    // 🔍 Step 1: Recover missing taskIds from Task metadata
    const taskRepo = AppDataSource.getRepository(Task);
    const executionTasks = await taskRepo.createQueryBuilder('t')
        .where("t.metadata->>'workflowExecutionId' = :id", { id: execution.id })
        .getMany();

    logger.info(`🏥 Found ${executionTasks.length} tasks in metadata for execution ${execution.id}`);

    for (const task of executionTasks) {
        const nodeId = task.metadata?.workflowNodeId;
        if (nodeId && updatedNodeStates[nodeId] && !updatedNodeStates[nodeId].taskId) {
            updatedNodeStates[nodeId].taskId = task.id;
            hasChanges = true;
            logger.info(`🏥 Recovered taskId ${task.id} for nodeId ${nodeId}`);
        }
    }

    // 🔍 Step 2: Collect all task IDs that should have deliverables
    const allTaskIds = Object.values(updatedNodeStates)
        .filter((s: any) => s.status === 'completed' && s.taskId)
        .map((s: any) => s.taskId);
        
    logger.info(`🏥 Collected ${allTaskIds.length} task IDs from completed nodes for deliverable check`);

    if (allTaskIds.length === 0 && !hasChanges) {
        logger.info('🏥 No task IDs to check for deliverables, exiting hydration');
        return;
    }

    // Fetch all actual deliverables for these tasks
    const deliverables = allTaskIds.length > 0 
        ? await this.deliverableRepo.createQueryBuilder('d')
            .where('d.taskId IN (:...taskIds)', { taskIds: allTaskIds })
            .getMany()
        : [];

    logger.info(`🏥 Found ${deliverables.length} deliverables in database for these tasks`);

    // 🔍 Step 3: Link deliverables to Node States
    for (const [nodeId, state] of Object.entries(updatedNodeStates)) {
        const s = state as any;
        if (s.status === 'completed' && s.taskId) {
            const nodeDeliverables = deliverables.filter(d => d.taskId === s.taskId);
            if (nodeDeliverables.length > 0 && (!s.deliverables || s.deliverables.length === 0)) {
                s.deliverables = nodeDeliverables.map(d => d.id);
                hasChanges = true;
                logger.debug(`🏥 Linked ${nodeDeliverables.length} deliverables to node ${nodeId}`);
            }
        }
    }

    // 🔍 Step 4: Link deliverables to Context
    const existingContextIds = new Set((updatedContext.deliverables || []).map((d: any) => d.deliverableId));
    
    for (const d of deliverables) {
        if (!existingContextIds.has(d.id)) {
            // Find which node this belongs to
            const nodeIdEntry = Object.entries(updatedNodeStates).find(([_, s]: [string, any]) => s.taskId === d.taskId);
            const nodeId = nodeIdEntry ? nodeIdEntry[0] : undefined;

            if (nodeId) {
                updatedContext.deliverables.push({
                    nodeId,
                    deliverableId: d.id,
                    type: d.type,
                    title: d.title,
                    summary: (d.content as any)?.summary || d.description || d.title,
                    keyInsights: d.content?.data?.keyInsights || [],
                    recommendations: d.content?.data?.recommendations || [],
                });
                hasChanges = true;
            }
        }
    }

    if (hasChanges) {
        // 🔄 RACE CONDITION FIX: Reload execution to get latest state
        // This prevents overwriting concurrent status updates (e.g. from startNode)
        const freshExecution = await this.executionRepo.findOne({ where: { id: execution.id } });
        
        if (freshExecution) {
            logger.info('🔄 Reloaded execution before hydration save to prevent race condition', { executionId: execution.id });
            
            // Merge our hydration findings into the fresh execution
            // We only want to Update the deliverables list, NOT revert the status if it changed
            // But updatedNodeStates was built from stale data...
            // So we must re-apply the deliverable links to the FRESH node states
            
            freshExecution.context = {
                ...freshExecution.context,
                deliverables: updatedContext.deliverables // These are the hydrated ones
            };

            // Safely merge nodeStates
            for (const [nodeId, state] of Object.entries(updatedNodeStates)) {
                const s = state as any;
                if (freshExecution.nodeStates[nodeId]) {
                   // Only update deliverables, preserve status/timings from fresh DB state
                   freshExecution.nodeStates[nodeId].deliverables = s.deliverables;
                   // If we found output in hydration, sync it too if missing
                   if (s.output && !freshExecution.nodeStates[nodeId].output) {
                       freshExecution.nodeStates[nodeId].output = s.output;
                   }
                } else {
                    // New node state? Should not happen in hydration but safe to copy
                    freshExecution.nodeStates[nodeId] = s;
                }
            }

            logger.info('🏥 Deep Hydrated missing deliverables for execution', { 
                executionId: execution.id,
                tasksFound: executionTasks.length,
                deliverablesLinked: deliverables.length
            });
            await this.executionRepo.save(freshExecution);
        } else {
             logger.warn('⚠️ Execution disappeared during hydration', { executionId: execution.id });
        }
    } else {
        logger.info('🏥 No changes found during deep hydration scan (everything synchronized)');
    }
  }

  /**
   * Get active execution for a project
   * Returns the most recent execution (running, stopped, or paused) for display purposes
   */
  async getActiveExecution(projectId: string): Promise<WorkflowExecution | null> {
    // First try to find a running execution
    const running = await this.executionRepo.findOne({
      where: {
        projectId,
        status: 'running' as WorkflowStatus,
      },
      relations: ['template'],
    });
    
    if (running) {
        await this.hydrateMissingDeliverables(running);
        return running;
    }
    
    // If no running execution, return the most recent one (stopped, paused, etc.)
    // This allows the UI to display the last workflow state
    const recent = await this.executionRepo.findOne({
      where: { projectId },
      relations: ['template'],
      order: { createdAt: 'DESC' }
    });

    if (recent) {
        await this.hydrateMissingDeliverables(recent);
    }

    return recent;
  }

  /**
   * Get active execution containing a specific taskId
   * Used for cost tracking synchronization
   */
  async getActiveExecutionForTask(taskId: string): Promise<WorkflowExecution | null> {
    // We search across all active/running executions
    const executions = await this.executionRepo.find({
      where: {
        status: In(['running', 'paused', 'pending', 'completed'] as WorkflowStatus[])
      },
      order: { updatedAt: 'DESC' }
    });

    // Find the execution that contains this taskId in its nodeStates
    return executions.find(ex => 
      Object.values(ex.nodeStates || {}).some(state => state.taskId === taskId)
    ) || null;
  }

  /**
   * Add a new node to an existing workflow execution
   * Creates agent and task, then adds node to execution
   */
  async addNodeToExecution(
    executionId: string,
    data: {
      agentRole: string;
      position: { x: number; y: number };
      connectFrom?: string;
      taskTemplate?: {
        title: string;
        description: string;
        toolHint?: string;
      };
      customTask?: string; // User-provided task description
    }
  ): Promise<{ node: any; edge?: any; agent: Agent; task: Task }> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId },
      relations: ['project', 'project.workspace'],
    });

    if (!execution) {
      throw new Error(`Execution ${executionId} not found`);
    }

    const workspace = execution.project.workspace;

    // 1. Always create a NEW agent with unique name (even if same role exists)
    // This allows multiple agents with the same role to coexist in a workflow
    const personaNames = [
      // Female
      'Sofia', 'Elena', 'Amara', 'Nadia', 'Lena', 'Maya', 'Clara', 'Zara',
      'Priya', 'Aisha', 'Luna', 'Ivy', 'Mila', 'Layla', 'Rosa', 'Hana',
      'Aria', 'Yuki', 'Chloe', 'Ines', 'Leila', 'Freya', 'Sana', 'Vera',
      'Dina', 'Elif', 'Kira', 'Nina', 'Tara', 'Noor', 'Jade', 'Esme',
      'Lina', 'Mei', 'Sara', 'Alya', 'Iris', 'Eva', 'Dana', 'Anya',
      // Male
      'Leo', 'Marco', 'Ethan', 'Omar', 'Nico', 'Kai', 'Ravi', 'Lucas',
      'Mateo', 'Idris', 'Felix', 'Hugo', 'Amir', 'Soren', 'Dante', 'Emil',
      'Theo', 'Arjun', 'Liam', 'Yusuf', 'Ivan', 'Axel', 'Joel', 'Tariq',
      'Finn', 'Samir', 'Leon', 'Kenzo', 'Noah', 'Aran', 'Emir', 'Dario',
      'Adam', 'Rami', 'Zain', 'Erik', 'Alan', 'Riku', 'Ozan', 'Vito',
    ];

    // Collect names already used in this execution to avoid duplicates
    const usedNames = new Set<string>();
    const existingAgents = await this.agentRepo.find({
      where: { workspace: { id: workspace.id } },
      select: ['name'],
    });
    for (const a of existingAgents) {
      if (a.name) {
        const firstName = a.name.split(' ')[0];
        usedNames.add(firstName);
      }
    }

    // Pick a name not yet used in this workflow
    const availableNames = personaNames.filter(n => !usedNames.has(n));
    const namePool = availableNames.length > 0 ? availableNames : personaNames;
    const randomName = namePool[Math.floor(Math.random() * namePool.length)];

    // Create abbreviation from role (e.g., "Backend Developer" -> "BD")
    const roleAbbrev = data.agentRole
      .split(' ')
      .map((word: string) => word.charAt(0).toUpperCase())
      .join('');

    const agentName = `${randomName} (${roleAbbrev})`;
    
    const roleColors: Record<string, string> = {
      'product_manager': '#6366F1',
      'ux_researcher': '#8B5CF6',
      'ux_designer': '#EC4899',
      'business_analyst': '#14B8A6',
      'tech_lead': '#F59E0B',
      'developer': '#3B82F6',
      'qa_engineer': '#10B981',
      'backend developer': '#3B82F6',
      'frontend developer': '#8B5CF6',
      'qa engineer': '#10B981',
      'ux/ui designer': '#EC4899',
      'data analyst': '#14B8A6',
    };
    const roleColor = roleColors[data.agentRole.toLowerCase()] || '#6172F3';

    const agent = this.agentRepo.create({
      name: agentName,
      role: data.agentRole,
      workspace: workspace,
      color: roleColor,
      seniorityLevel: 'senior',
      position: data.position, // Use the provided position
      personalityTraits: {
        communicationStyle: 'friendly',
        decisionMaking: 'collaborative',
        workStyle: 'thorough',
      },
      systemPrompt: `You are a ${data.agentRole} helping with product development.`,
    });
    await this.agentRepo.save(agent);
    logger.info('🤖 Created new agent for workflow node', { agentId: agent.id, name: agentName, role: data.agentRole });

    // 2. Generate contextual task for this agent using AI
    let taskTitle = data.taskTemplate?.title || `${agent.name} Task`;
    let taskDescription = data.taskTemplate?.description || `Task assigned to ${agent.name}`;
    let toolHint = data.taskTemplate?.toolHint;

    // If no custom task template provided, generate one dynamically based on project
    if (!data.taskTemplate?.title) {
      try {
        const { DeepSeekClient } = await import('./DeepSeekClient');
        const projectDescription = execution.project.description || execution.project.name;
        
        const taskPrompt = `You are a product development AI. Generate a specific task for an agent.

PROJECT: "${projectDescription}"
AGENT ROLE: ${agent.name} (${data.agentRole})
${data.customTask ? `
USER INSTRUCTIONS: ${data.customTask}
` : ''}
Based on the project context${data.customTask ? ' and user instructions' : ''}, generate ONE specific task this agent should work on.

Respond with JSON only:
{
  "title": "short task title (max 50 chars)",
  "description": "detailed task description explaining what needs to be done",
  "toolHint": "suggested tool name like 'create_wireframe', 'conduct_ai_interview', 'research_competitors', etc."
}`;

        const response = await DeepSeekClient.createChatCompletion({
          messages: [
            { role: 'system', content: 'You are a task generation AI. Always respond with valid JSON only.' },
            { role: 'user', content: taskPrompt },
          ],
          temperature: 0.5,
          max_tokens: 300,
          response_format: { type: 'json_object' },
          workspaceId: workspace.id,
        });

        const generated = JSON.parse(response.content);
        taskTitle = generated.title || taskTitle;
        taskDescription = generated.description || taskDescription;
        toolHint = generated.toolHint || toolHint;

        logger.info('🧠 AI generated contextual task', { taskTitle, agentRole: data.agentRole });
      } catch (error: any) {
        logger.warn('⚠️ Failed to generate dynamic task, using defaults', { error: error.message });
      }
    }

    const task = this.taskRepo.create({
      title: taskTitle,
      description: taskDescription,
      status: 'pending' as const,
      priority: 'medium',
      project: execution.project,
      assignedTo: agent,
      requiredTool: toolHint,
    });
    await this.taskRepo.save(task);
    logger.info('📋 Created task for workflow node', { taskId: task.id, title: taskTitle });

    // 3. Build node object (include both top-level and data properties for compatibility)
    const nodeId = `node-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const taskTemplate = {
      title: taskTitle,
      description: taskDescription,
      toolHint: toolHint,
    };
    
    const node = {
      id: nodeId,
      type: 'agent',
      position: data.position,
      // Top-level properties for workflow execution compatibility
      agentRole: data.agentRole,
      taskTemplate: taskTemplate,
      // Data properties for React Flow compatibility
      data: {
        id: nodeId,
        agentId: agent.id,
        agentRole: data.agentRole,
        taskId: task.id,
        agent: {
          id: agent.id,
          name: agent.name,
          role: agent.role,
          color: agent.color,
        },
        taskTemplate: taskTemplate,
        status: 'pending',
        deliverables: [],
      },
    };

    // 4. Build edge if connectFrom provided
    let edge: any = undefined;
    if (data.connectFrom) {
      edge = {
        id: `e-${data.connectFrom}-${nodeId}`,
        source: data.connectFrom,
        target: nodeId,
        type: 'context',
      };
    }

    // 5. Update execution
    execution.nodes = [...(execution.nodes || []), node];
    if (edge) {
      execution.edges = [...(execution.edges || []), edge];
    }
    execution.nodeStates = {
      ...(execution.nodeStates || {}),
      [nodeId]: {
        status: 'pending',
        taskId: task.id,
        agentId: agent.id,
        deliverables: [],
      },
    };

    await this.executionRepo.save(execution);

    // 6. Emit WebSocket event
    emitToWorkspace(workspace.id, 'workflow:node_added', {
      executionId,
      node,
      edge,
      agent: { id: agent.id, name: agent.name, role: agent.role, color: agent.color },
      task: { id: task.id, title: task.title },
    });

    logger.info('✅ Node added to workflow execution', { 
      executionId, 
      nodeId, 
      agentId: agent.id, 
      taskId: task.id 
    });

    return { node, edge, agent, task };
  }

  /**
   * Add an edge (connection) between two nodes
   */
  async addEdgeToExecution(
    executionId: string,
    source: string,
    target: string
  ): Promise<any> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId },
      relations: ['project', 'project.workspace'],
    });

    if (!execution) {
      throw new Error(`Execution ${executionId} not found`);
    }

    // Validate source and target exist
    const sourceExists = execution.nodes?.some((n: any) => n.id === source);
    const targetExists = execution.nodes?.some((n: any) => n.id === target);

    if (!sourceExists) {
      throw new Error(`Source node ${source} not found in execution`);
    }
    if (!targetExists) {
      throw new Error(`Target node ${target} not found in execution`);
    }

    // Check if edge already exists
    const edgeExists = execution.edges?.some(
      (e: any) => e.source === source && e.target === target
    );
    if (edgeExists) {
      logger.warn('Edge already exists', { source, target });
      return execution.edges.find((e: any) => e.source === source && e.target === target);
    }

    // Create edge
    const edge = {
      id: `e-${source}-${target}`,
      source,
      target,
      type: 'context',
    };

    execution.edges = [...(execution.edges || []), edge];
    await this.executionRepo.save(execution);

    // Emit WebSocket event
    emitToWorkspace(execution.project.workspace.id, 'workflow:edge_added', {
      executionId,
      edge,
    });

    logger.info('🔗 Edge added to workflow execution', { executionId, source, target });

    return edge;
  }

  /**
   * Remove a node from workflow execution
   */
  async removeNodeFromExecution(executionId: string, nodeId: string): Promise<void> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId },
      relations: ['project', 'project.workspace'],
    });

    if (!execution) {
      throw new Error(`Execution ${executionId} not found`);
    }

    // Remove node
    execution.nodes = (execution.nodes || []).filter((n: any) => n.id !== nodeId);

    // Remove all edges connected to this node
    execution.edges = (execution.edges || []).filter(
      (e: any) => e.source !== nodeId && e.target !== nodeId
    );

    // Remove node state
    if (execution.nodeStates && execution.nodeStates[nodeId]) {
      delete execution.nodeStates[nodeId];
    }

    await this.executionRepo.save(execution);

    // Emit WebSocket event
    emitToWorkspace(execution.project.workspace.id, 'workflow:node_removed', {
      executionId,
      nodeId,
    });

    logger.info('🗑️ Node removed from workflow execution', { executionId, nodeId });
  }
}

// Singleton instance
export const workflowExecutionService = new WorkflowExecutionService();
