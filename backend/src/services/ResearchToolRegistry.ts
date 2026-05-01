import { logger } from '../config/logger';
import { Agent } from '../models/Agent';
import { AppDataSource } from '../config/database';
import { AgentTool } from '../models/AgentTool';
import { executeAIInterview } from '../tools/aiInterviewTool';
import { executeOrganizeMeeting } from '../tools/aiMeetingTool';
import { executeCreateSurvey } from '../tools/aiSurveyTool';
import { executeWebSearch } from '../tools/webSearchTool';
import { executeAnalyzeCompetitors } from '../tools/competitorAnalysisTool';
import { executeGetGoogleAnalyticsData } from '../tools/googleAnalyticsTool';
import { executeSearchJiraIssues, executeGetJiraIssueDetails } from '../tools/jiraTool';
import {
  executeListMetaCampaigns, executeGetMetaCampaignInsights, executeGetMetaAdAccountInfo,
  executeGetMetaInsights, executeListMetaAdSets, executeGetMetaAdSetDetails,
  executeListMetaAds, executeGetMetaAdDetails, executeGetMetaAdCreatives,
  executeSearchMetaInterests, executeGetMetaInterestSuggestions,
  executeSearchMetaBehaviors, executeSearchMetaDemographics,
  executeSearchMetaGeoLocations, executeSearchMetaAds,
} from '../tools/metaAdsTool';

// NEW: JSON-based toolkit tools (return structured data, not SVG)
import { executeCreateJourneyMap } from '../tools/journeyMapTool';
import { executeCreateUserFlow } from '../tools/userFlowTool';
import { executeCreateMindMap } from '../tools/mindMapTool';
import { executeVisualizeData } from '../tools/chartTool';

// NEW: Flowchart tool (for process flows, user flows, decision trees)
import { executeCreateFlowchart } from '../tools/flowchartTool';

// NEW: ERD tool (for database schema design)
import { executeCreateERD } from '../tools/erdTool';

// NEW: Table/List tool (for spreadsheets, lists, structured data)
import { executeCreateTable } from '../tools/createTableTool';

// OLD: SVG-based tools (deprecated, keeping for backward compatibility)
import { executeCreateIA } from '../tools/iaTool'; // Professional IA renderer

// Wireframe tool (low-fidelity)
import { executeCreateWireframeTool } from '../tools/createWireframeTool';

// UI Design tool (high-fidelity) - uses Gemini 3 Pro for polished designs
import { executeCreateDesignTool } from '../tools/createDesignTool';

// Heuristic Evaluation tool
import { executeHeuristicEvaluation } from '../tools/heuristicEvaluationTool';

// Persona tool
import { executeCreatePersona } from '../tools/personaTool';

// Professional Response tool (for text-based deliverables: strategies, plans, documentation)
import { executeGenerateProfessionalResponse } from '../tools/generateProfessionalResponseTool';

// 🆕 NEW DELIVERABLE TOOLS
import { executeCreateSlideDeck } from '../tools/slideDeckTool';
import { executeCreateBMC } from '../tools/businessModelCanvasTool';
import { executeCreateLandingPage } from '../tools/landingPageTool';
import { executeCreateMultiPageWebsite } from '../tools/multiPageWebsiteTool';
import { executeUpdateWebsite } from '../tools/updateWebsiteTool';
import { executeCreateSWOT } from '../tools/swotAnalysisTool';
import { executeCreateEmailTemplate } from '../tools/emailTemplateTool';
import { executeGenerateCodeComponent } from '../tools/codeComponentTool';
import { executeCreatePitchDeck } from '../tools/pitchDeckTool';
import { executePredictIndustryTrends } from '../tools/predictTrendsTool';
import { executeSmartCompetitorResearch } from '../tools/smartCompetitorResearchTool';
import { executeMarketValidation } from '../tools/marketValidationTool';
import { executeCreateMetaAdsCampaignTool } from '../tools/metaAdsTool';
import { executeCreateAdCreativeTool } from '../tools/adCreativeTool';

// 🚀 Cloudflare Deployment Tool
import { executeDeployToCloudflare, deployToCloudflareSchema } from '../tools/deployToCloudfareTool';

/**
 * Research Tool Registry
 * 
 * Provides role-based research and collaboration tools for AI agents.
 * Tools are NOT hardcoded to specific workflows - agents decide when to use them.
 * 
 * Philosophy:
 * - Agents are autonomous: THEY decide which tools to use
 * - No buttons, no forced flows
 * - Role-based: Each role gets relevant tools
 * - Production-ready: Real implementations, no mocks
 */

export interface ResearchToolDefinition {
  name: string;
  description: string;
  parameters: any;
  roles: string[]; // Which roles can use this tool
  category: 'research' | 'design' | 'collaboration' | 'analysis';
  requiresWebSearch?: boolean; // ✅ NEW: Mark if tool needs web_search (forces gpt-4o/gpt-4o-mini)
  execute: (args: any) => Promise<string | any>; // ✅ Allow both string and structured data
}

/**
 * 🎯 CATEGORY-TOOL MAP
 * 
 * Maps project categories to their RECOMMENDED tools.
 * Used by SemanticToolSelector and TaskPlanGenerator to select appropriate tools
 * based on the project's category (detected from user prompt).
 * 
 * This ensures that:
 * - Software projects get code/ERD/flowchart tools
 * - Marketing projects get professional response tools
 * - Design projects get wireframe/UI design tools
 * - etc.
 */
export const CATEGORY_TOOL_MAP: Record<string, string[]> = {
  // Software/Technical projects → code, architecture, database tools
  'software_development': [
    'create_erd',
    'create_flowchart', 
    'create_wireframe', // ✅ Added for UI tasks in software projects
    'generate_code_component',
    'create_information_architecture',
    'generate_professional_response', // For documentation
  ],
  
  // Design/UX projects → visual design tools
  'design_product': [
    'create_wireframe',
    'create_ui_design',
    'create_user_flow',
    'create_journey_map',
    'create_persona',
    'create_heuristic_evaluation',
  ],
  
  // Research/Academic projects → analysis and research tools
  'academic_research': [
    'conduct_ai_interview',
    'create_ai_survey',
    'generate_professional_response',
    'create_slide_deck',
    'visualize_data',
  ],
  
  // Marketing projects → content and strategy tools  
  'marketing_campaign': [
    'generate_professional_response',
    'create_comparison_matrix',
    'create_landing_page',
    'create_wireframe', // ✅ Added for landing page mockups
    'create_email_template',
    'create_slide_deck',
    'visualize_data',
    'create_meta_ads_campaign',
    'create_ad_creative',
  ],
  
  // Business strategy projects → planning and analysis tools
  'business_strategy': [
    'create_pitch_deck',
    'create_business_model_canvas',
    'create_swot_analysis',
    'generate_professional_response',
    'create_comparison_matrix',
    'research_competitors',
  ],
  
  // Content creation projects → writing and media tools
  'content_creation': [
    'generate_professional_response',
    'create_slide_deck',
    'create_mind_map',
  ],
  
  // Data analysis projects → visualization and analysis tools
  'data_analysis': [
    'visualize_data',
    'create_table',
    'generate_professional_response',
    'create_flowchart',
  ],
  
  // General/fallback → universal tools
  'general': [
    'generate_professional_response',
    'create_mind_map',
    'visualize_data',
    'visualize_data',
    'conduct_ai_interview',
    'create_wireframe', // ✅ Added as general capability
  ],
  
  // 🎮 Game design projects → game development tools
  'game_design': [
    'generate_professional_response', // For GDD (Game Design Document)
    'create_flowchart', // Game logic, state machines
    'create_user_flow', // Player journey
    'create_mind_map', // Feature brainstorming
    'create_wireframe', // UI mockups
  ],
  
  // 📖 Creative writing / Story projects → narrative tools
  'creative_writing': [
    'generate_professional_response', // Story content, scripts
    'create_mind_map', // Plot/character brainstorming
    'create_persona', // Character development
    'create_flowchart', // Story branching
  ],
};

export class ResearchToolRegistry {
  private static tools: Map<string, ResearchToolDefinition> = new Map();
  private static initialized = false;

  /**
   * Initialize all research tools
   * Called once on startup
   */
  static initialize(): void {
    if (this.initialized) return;

    logger.info('🔧 Initializing Research Tool Registry...');

    // Register all built-in research tools
    this.registerResearchTools();
    this.registerDesignTools();
    this.registerCollaborationTools();
    this.registerAnalysisTools();
    this.registerAnalysisTools();
    this.registerPresentationTools(); // 🆕 New deliverable tools
    this.registerMarketingTools(); // 🆕 New marketing tools

    this.initialized = true;
    logger.info(`✅ Research Tool Registry initialized with ${this.tools.size} tools`);
  }

  /**
   * Get tools for a specific agent based on their role + user preferences
   * Agent decides when to use these tools - we just provide them
   * 
   * USER CONTROL: Checks database for user-customized tool assignments
   */
  static async getToolsForAgent(agent: Agent): Promise<ResearchToolDefinition[]> {
    this.initialize();

    // Step 1: Get default tools based on role (with normalized matching)
    const normalizedAgentRole = this.normalizeRole(agent.role);
    const defaultTools: ResearchToolDefinition[] = [];
    for (const [_name, tool] of this.tools) {
      // Check if tool allows all roles
      if (tool.roles.includes('*')) {
        defaultTools.push(tool);
        continue;
      }
      // Check with normalized role matching
      const hasMatchingRole = tool.roles.some(
        allowedRole => this.normalizeRole(allowedRole) === normalizedAgentRole
      );
      if (hasMatchingRole) {
        defaultTools.push(tool);
      }
    }

    try {
      // Step 2: Check user preferences
      const toolRepo = AppDataSource.getRepository(AgentTool);
      const userToolPrefs = await toolRepo.find({
        where: { agent: { id: agent.id } },
      });

      if (userToolPrefs.length === 0) {
        // No customization, return defaults
        logger.info(`📦 Providing ${defaultTools.length} default tools for ${agent.name} (${agent.role})`);
        return defaultTools;
      }

      // Step 3: Apply user customizations
      const filteredTools = defaultTools.filter((tool) => {
        const userPref = userToolPrefs.find((pref) => pref.toolName === tool.name);
        
        // If user explicitly disabled this tool, exclude it
        if (userPref && !userPref.isEnabled) {
          return false;
        }
        
        return true;
      });

      logger.info(`📦 Providing ${filteredTools.length} tools for ${agent.name} (${defaultTools.length} defaults, ${userToolPrefs.filter(p => !p.isEnabled).length} disabled)`, {
        agentId: agent.id,
        customizations: userToolPrefs.length,
      });

      return filteredTools;
    } catch (error) {
      // Fallback: return defaults if database query fails
      logger.warn('Failed to fetch user tool preferences, returning defaults', {
        agentId: agent.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      return defaultTools;
    }
  }

  /**
   * Get tools for agent (sync version for backwards compatibility)
   * Use getToolsForAgent (async) for user customizations
   */
  static getToolsForAgentSync(agent: Agent): ResearchToolDefinition[] {
    this.initialize();

    const normalizedAgentRole = this.normalizeRole(agent.role);
    const agentTools: ResearchToolDefinition[] = [];

    for (const [_name, tool] of this.tools) {
      // Check if tool allows all roles
      if (tool.roles.includes('*')) {
        agentTools.push(tool);
        continue;
      }
      // Check with normalized role matching
      const hasMatchingRole = tool.roles.some(
        allowedRole => this.normalizeRole(allowedRole) === normalizedAgentRole
      );
      if (hasMatchingRole) {
        agentTools.push(tool);
      }
    }

    return agentTools;
  }

  /**
   * Get tool by name
   */
  static getToolByName(toolName: string): ResearchToolDefinition | null {
    this.initialize();
    return this.tools.get(toolName) || null;
  }

  /**
   * Get all available tools (for admin/debugging)
   */
  static getAllTools(): ResearchToolDefinition[] {
    this.initialize();
    return Array.from(this.tools.values());
  }

  /**
   * 🆕 Get tools filtered by role string ONLY
   * 
   * Use this when you only have a role string (not full Agent entity).
   * For full Agent with database preferences, use getToolsForAgent().
   * 
   * @param roleString - The agent's role (e.g., 'ux_designer', 'UX Designer', 'developer')
   * @returns Tools that the role is allowed to use
   */
  static getToolsForRole(roleString: string): ResearchToolDefinition[] {
    this.initialize();
    
    const normalizedRole = this.normalizeRole(roleString);
    const matchedTools: ResearchToolDefinition[] = [];

    for (const [_name, tool] of this.tools) {
      // Check if tool allows all roles
      if (tool.roles.includes('*')) {
        matchedTools.push(tool);
        continue;
      }
      
      // Check if any of the tool's allowed roles matches (normalized)
      const hasMatchingRole = tool.roles.some(
        allowedRole => this.normalizeRole(allowedRole) === normalizedRole
      );
      
      if (hasMatchingRole) {
        matchedTools.push(tool);
      }
    }

    logger.info(`📦 getToolsForRole: Found ${matchedTools.length} tools for role "${roleString}"`, {
      normalizedRole,
      toolCount: matchedTools.length,
    });

    return matchedTools;
  }

  /**
   * 🆕 Normalize role strings for consistent matching
   * 
   * Handles variations like:
   * - "ux_designer" → "uxdesigner"
   * - "UX Designer" → "uxdesigner"
   * - "senior-developer" → "seniordeveloper"
   */
  private static normalizeRole(role: string): string {
    return role.toLowerCase().replace(/[_\s\-]/g, '');
  }


  /**
   * Register a new tool
   */
  static registerTool(tool: ResearchToolDefinition): void {
    this.tools.set(tool.name, tool);
    logger.info(`🔧 Registered tool: ${tool.name} for roles: ${tool.roles.join(', ')}`);
  }

  // ============================================================================
  // RESEARCH TOOLS
  // ============================================================================

  private static registerResearchTools(): void {
    // 1. AI Interview Tool
    this.registerTool({
      name: 'conduct_ai_interview',
      description: `Conduct in-depth USER RESEARCH interviews with AI participants matching your target personas. Generate qualitative insights with full transcripts.

⚠️ USE THIS ONLY FOR: User research, customer feedback, user testing
❌ DO NOT USE FOR: Competitor analysis, market research, finding companies, creating lists

If task mentions "competitor", "market analysis", or "find companies" → Use analyze_competitors or web_search instead!`,
      parameters: {
        type: 'object',
        properties: {
          persona: {
            type: 'string',
            description: 'Detailed description of target persona (e.g., "28-year-old pregnant woman, first pregnancy, works from home, tech-savvy but overwhelmed")',
          },
          topic: {
            type: 'string',
            description: 'What you want to learn about (e.g., "pregnancy tracking app experience", "online shopping frustrations")',
          },
          interviewStyle: {
            type: 'string',
            enum: ['structured', 'conversational'],
            description: 'Interview format',
          },
          questionCount: {
            type: 'number',
            description: 'Number of questions (for structured interviews, defaults to 5)',
            default: 5,
          },
        },
        required: ['persona', 'topic', 'interviewStyle', 'questionCount'],
        additionalProperties: false,
      },
      roles: ['ux_researcher', 'ux_research', 'ux_designer', 'product_manager', 'product_designer', 'head_of_ux'],
      category: 'research',
      execute: executeAIInterview,
    });

    // 2. AI Survey Tool
    this.registerTool({
      name: 'create_ai_survey',
      description: `Generate AI-powered survey responses from diverse personas with quantitative analysis. Use this for SURVEYS with multiple respondents, not interviews.

⚠️ USE THIS ONLY FOR: Quantitative surveys, questionnaires, polls with many responses
❌ DO NOT USE FOR: User interviews (use conduct_ai_interview instead), interview guides

Recommended: 3 personas, 8 responses each, 3-8 questions for optimal performance.`,
      parameters: {
        type: 'object',
        properties: {
          questions: {
            type: 'array',
            items: { type: 'string' },
            description: 'Survey questions (3-10 questions recommended)',
          },
          personas: {
            type: 'array',
            items: { type: 'string' },
            description: 'Array of persona descriptions (2-5 personas recommended)',
          },
          responseCount: {
            type: 'number',
            description: 'Responses per persona (5-10 recommended for speed, max 20 for detailed analysis)',
            default: 8,
          },
        },
        required: ['questions', 'personas', 'responseCount'],
        additionalProperties: false,
      },
      roles: ['ux_researcher', 'ux_designer', 'product_manager', 'product_designer', 'head_of_ux'],
      category: 'research',
      execute: executeCreateSurvey,
    });

    // Register alias for common mistake: conduct_ai_survey → create_ai_survey
    this.registerTool({
      name: 'conduct_ai_survey',
      description: `Generate AI-powered survey responses from diverse personas with quantitative analysis. Recommended: 3 personas, 8 responses each, 3-8 questions for optimal performance.`,
      parameters: {
        type: 'object',
        properties: {
          questions: {
            type: 'array',
            items: { type: 'string' },
            description: 'Survey questions (3-10 questions recommended)',
          },
          personas: {
            type: 'array',
            items: { type: 'string' },
            description: 'Array of persona descriptions (2-5 personas recommended)',
          },
          responseCount: {
            type: 'number',
            description: 'Responses per persona (5-10 recommended for speed, max 20 for detailed analysis)',
          },
        },
        required: ['questions', 'personas', 'responseCount'],
        additionalProperties: false,
      },
      roles: ['ux_researcher', 'ux_designer', 'product_manager', 'product_designer', 'head_of_ux'],
      category: 'research',
      execute: executeCreateSurvey, // Same function
    });
  }

  // ============================================================================
  // DESIGN TOOLS (SVG-based visual deliverables)
  // ============================================================================

  private static registerDesignTools(): void {
    // Customer Journey Map (NEW: Returns JSON data for professional rendering)
    this.registerTool({
      name: 'create_journey_map',
      description: `Create professional CUSTOMER JOURNEY MAPS showing user emotions, touchpoints, and pain points across time.

✅ USE FOR: Customer experience mapping, user journey visualization, touchpoint analysis
❌ DO NOT USE FOR: Process flows (use create_flowchart), navigation flows (use create_user_flow), brainstorming (use create_mind_map)`,
      parameters: {
        type: 'object',
        properties: {
          persona: {
            type: 'string',
            description: 'Detailed user persona (name, age, occupation, context). Example: "Sarah, 32, working mom who shops online for convenience"'
          },
          scenario: {
            type: 'string',
            description: 'The journey scenario to map. Example: "Booking a vacation rental online" or "First-time user onboarding for mobile app"'
          },
        },
        required: ['persona', 'scenario'],
        additionalProperties: false,
      },
      roles: ['ux_researcher', 'ux_designer', 'product_manager', 'product_designer', 'head_of_ux'],
      category: 'design',
      execute: executeCreateJourneyMap,
    });

    // User Flow Diagram (NEW: Returns JSON data for professional rendering)
    this.registerTool({
      name: 'create_user_flow',
      description: `Create USER FLOW DIAGRAMS for simple navigation paths between screens.

✅ USE FOR: Linear navigation, page-to-page flows, onboarding sequences without complex branching
❌ DO NOT USE FOR: Process logic with decisions (use create_flowchart), journey mapping (use create_journey_map), brainstorming (use create_mind_map)`,
      parameters: {
        type: 'object',
        properties: {
          taskName: {
            type: 'string',
            description: 'Name of the task or flow (e.g., "User Registration Flow", "Checkout Process")'
          },
          userGoal: {
            type: 'string',
            description: 'What the user wants to achieve (e.g., "Create an account and start using the app")'
          },
          startPoint: {
            type: 'string',
            description: 'Starting point of the flow (e.g., "Landing page", "Home screen")'
          },
          endPoint: {
            type: 'string',
            description: 'End point of the flow (e.g., "Dashboard", "Success confirmation")'
          },
          includeErrorStates: {
            type: 'boolean',
            description: 'Whether to include error and alternative paths (true/false)'
          },
        },
        required: ['taskName', 'userGoal', 'startPoint', 'endPoint', 'includeErrorStates'],
        additionalProperties: false,
      },
      roles: ['ux_designer', 'ux_researcher', 'product_manager', 'product_designer', 'head_of_ux'],
      category: 'design',
      execute: executeCreateUserFlow,
    });

    // Mind Map (NEW: Returns JSON data for professional rendering)
    this.registerTool({
      name: 'create_mind_map',
      description: `Create MIND MAPS for brainstorming, organizing ideas, and visualizing concepts hierarchically.

✅ USE FOR: Brainstorming, organizing insights, conceptual hierarchies, feature categorization
❌ DO NOT USE FOR: Lists/tables (use create_table), process flows (use create_flowchart), user journeys (use create_journey_map)`,
      parameters: {
        type: 'object',
        properties: {
          centralIdea: {
            type: 'string',
            description: 'The central concept or topic (e.g., "E-commerce Mobile App Features", "User Onboarding Strategy")'
          },
          context: {
            type: 'string',
            description: 'Context or domain for brainstorming (e.g., "B2C mobile shopping app", "SaaS user experience improvement")'
          },
        },
        required: ['centralIdea', 'context'],
        additionalProperties: false,
      },
      roles: ['ux_researcher', 'ux_designer', 'product_manager', 'head_of_ux', 'content_strategist'],
      category: 'design',
      execute: executeCreateMindMap,
    });

    // Wireframe Tool
    this.registerTool({
      name: 'create_wireframe',
      description: `Create professional SVG wireframes for UI pages/screens.

✅ USE FOR: UI/UX design layouts, screen mockups, interface structure
❌ DO NOT USE FOR: 
  - Strategies, plans, marketing campaigns (use generate_professional_response)
  - Documentation, text reports (use generate_professional_response)
  - Process flows (use create_flowchart)

💡 BEST PRACTICE: For complex design tasks, consider creating multiple variations:
- Use variationLabel to differentiate designs (e.g., "Option A: Question-first", "Option B: Visual-first")
- Each variation should explore a different approach or hypothesis
- Call this tool multiple times to create each variation separately
- For simple tasks, a single wireframe may be sufficient - use your judgment`,
      parameters: {
        type: 'object',
        properties: {
          pageName: {
            type: 'string',
            description: 'Name of the page/screen (e.g., "Login Page", "Dashboard", "Product Listing")'
          },
          deviceType: {
            type: 'string',
            enum: ['mobile', 'desktop', 'tablet'],
            description: 'Target device for the wireframe'
          },
          components: {
            type: 'array',
            items: { type: 'string' },
            description: 'List of UI components to include (e.g., ["header", "search bar", "product grid", "footer"])'
          },
          layoutDescription: {
            type: 'string',
            description: 'Detailed description of the layout structure and user flow'
          },
          variationLabel: {
            type: 'string',
            description: 'Variation label for design options (e.g., "Option A: Question-first", "Option B: Visual-first", "Option C: Hybrid"). Use empty string "" for single wireframes.'
          },
        },
        required: ['pageName', 'deviceType', 'components', 'layoutDescription', 'variationLabel'],
        additionalProperties: false,
      },
      roles: ['ux_designer', 'product_designer', 'head_of_ux', 'ux_researcher'],
      category: 'design',
      execute: async (args: any) => {
        const { logger } = await import('../config/logger');

        if (!args._injectedTask || !args._injectedAgent) {
          // Fallback 1: Try to recover context from _workflowContext
          if (args._workflowContext?.taskId) {
            try {
              const { AppDataSource } = await import('../config/database');
              const { Task } = await import('../models/Task');
              const taskRepo = AppDataSource.getRepository(Task);
              const task = await taskRepo.findOne({
                where: { id: args._workflowContext.taskId },
                relations: ['assignedTo', 'project'],
              });
              if (task) args._injectedTask = task;
              if (task?.assignedTo) args._injectedAgent = task.assignedTo;
            } catch (lookupErr) {
              logger.warn('⚠️ Wireframe context fallback lookup failed', {
                taskId: args._workflowContext.taskId,
                error: lookupErr instanceof Error ? lookupErr.message : String(lookupErr),
              });
            }
          }

          // Fallback 2: If still missing, skip gracefully with warning
          if (!args._injectedTask || !args._injectedAgent) {
            logger.warn('⚠️ Wireframe tool skipped — agent/task context unavailable (will be handled by AgentFactory if available)', {
              argsKeys: Object.keys(args),
              hasWorkflowContext: !!args._workflowContext,
            });
            return {
              _skipped: true,
              _reason: 'Wireframe context unavailable — tool skipped gracefully. Agent context is injected by AgentFactory when available.',
              type: 'wireframe',
              pageName: args.pageName || 'Unknown',
              deviceType: args.deviceType || 'desktop',
              components: args.components || [],
              layoutDescription: args.layoutDescription || '',
            };
          }
        }

        return executeCreateWireframeTool({
          ...args,
          task: args._injectedTask,
          agent: args._injectedAgent,
        });
      },
    });

    // UI Design Tool (HIGH-FIDELITY) - uses Gemini 3 Pro for polished designs
    this.registerTool({
      name: 'create_ui_design',
      description: `🎨 CREATE HIGH-FIDELITY UI DESIGN - Production-ready, polished visual designs with colors, typography, shadows, and modern aesthetics.

USE THIS TOOL WHEN:
- The goal is to create a visually polished, production-ready design
- The deliverable needs to show how the interface will actually look
- Creating designs for stakeholder presentation
- The context suggests a need for aesthetic polish, not just layout

❌ DO NOT USE FOR:
  - Text-based strategies, plans, marketing campaigns (use generate_professional_response)
  - Documentation or written reports (use generate_professional_response)
  - Wireframe requests (use create_wireframe)

DESIGN STYLES AVAILABLE:
- minimal: Clean, whitespace-focused (Apple, Stripe style)
- bold: Vibrant colors, strong typography (Spotify, Discord style)  
- playful: Rounded, warm colors (Notion, Headspace style)
- corporate: Professional, blue tones (Salesforce, LinkedIn style)
- luxury: Dark theme, gold accents (premium brands)
- startup: Gradients, modern feel (Linear, Vercel style)
- healthcare: Calming, accessible (Oscar, Calm style)
- fintech: Data-focused, secure (Robinhood, Coinbase style)
- ecommerce: Product-focused, conversion-optimized
- saas: Dashboard-ready, feature-rich

OUTPUT: SVG that can be directly copied to Figma for further editing.`,
      parameters: {
        type: 'object',
        properties: {
          screenName: {
            type: 'string',
            description: 'Name of the screen (e.g., "Home Page", "User Dashboard", "Product Detail")',
          },
          screenType: {
            type: 'string',
            enum: ['landing', 'dashboard', 'form', 'list', 'detail', 'settings', 'onboarding', 'checkout', 'profile', 'auth'],
            description: 'Type of screen to optimize layout patterns',
          },
          deviceType: {
            type: 'string',
            enum: ['mobile', 'desktop', 'tablet'],
            description: 'Target device for the design',
          },
          style: {
            type: 'string',
            enum: ['minimal', 'bold', 'playful', 'corporate', 'luxury', 'startup', 'healthcare', 'fintech', 'ecommerce', 'saas'],
            description: 'Visual style preset for the design',
          },
          components: {
            type: 'array',
            items: { type: 'string' },
            description: 'List of UI components to include (e.g., ["hero section", "feature cards", "pricing table", "testimonials", "CTA button"])',
          },
          description: {
            type: 'string',
            description: 'Detailed description of the screen purpose, content, and user goals',
          },
          primaryColor: {
            type: 'string',
            description: 'Optional: Brand primary color in hex format (e.g., "#6366F1"). Leave empty to use style preset.',
          },
          darkMode: {
            type: 'boolean',
            description: 'Whether to generate dark mode version (default: false)',
          },
        },
        required: ['screenName', 'screenType', 'deviceType', 'style', 'components', 'description'],
        additionalProperties: false,
      },
      roles: ['ux_designer', 'ux_researcher', 'product_manager', 'product_designer', 'head_of_ux'],
      category: 'design',
      execute: async (args: any) => {
        // ✅ FIXED: Use ONLY injected context from AgentFactory
        const { logger } = await import('../config/logger');
        
        if (!args._injectedTask || !args._injectedAgent) {
          logger.error('❌ UI Design tool called without injected context', {
            argsKeys: Object.keys(args),
            hasTask: !!args._injectedTask,
            hasAgent: !!args._injectedAgent,
            argsPreview: JSON.stringify(args).substring(0, 200)
          });
          throw new Error('UI Design tool requires task and agent context from AgentFactory');
        }
        
        return executeCreateDesignTool({
          ...args,
          task: args._injectedTask,
          agent: args._injectedAgent,
        });
      },
    });

    // Table/List Creation (NEW: For spreadsheets, lists, structured data)
    this.registerTool({
      name: 'create_table',
      description: `Create TABLES, LISTS, or SPREADSHEETS with structured data in rows and columns.

✅ USE FOR: Spreadsheets, comparison tables, data lists, structured compilations, competitor lists
❌ DO NOT USE FOR: Visual diagrams (use create_mind_map), analysis reports (use analyze_competitors), brainstorming (use create_mind_map)

WHEN TASK SAYS: "create a spreadsheet", "compile a list", "make a table", "organize in rows" → Use THIS tool!`,
      parameters: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'Title of the table/list (e.g., "Top 10 Competitors in AI Design Tools")'
          },
          headers: {
            type: 'array',
            items: { type: 'string' },
            description: 'Column headers (e.g., ["Company Name", "Website", "Key Features", "Pricing"])'
          },
          rows: {
            type: 'array',
            items: {
              type: 'array',
              items: { type: 'string' },
            },
            description: 'Table rows, each row is an array matching the header count'
          },
          format: {
            type: 'string',
            enum: ['table', 'list', 'checklist'],
            description: 'Output format: table (default), list (detailed), or checklist (trackable)',
            default: 'table'
          },
        },
        required: ['title', 'headers', 'rows', 'format'],
        additionalProperties: false,
      },
      roles: ['ux_researcher', 'ux_designer', 'product_manager', 'business_analyst', 'head_of_ux'],
      category: 'design',
      execute: executeCreateTable,
    });

    // Visualize Data (NEW: Professional charts from data)
    this.registerTool({
      name: 'visualize_data',
      description: `Visualize QUANTITATIVE DATA with professional charts (bar, line, pie).

✅ USE FOR: Metrics dashboards, KPI summaries, survey results, numerical comparisons
❌ DO NOT USE FOR: Qualitative insights (use create_mind_map), process flows (use create_flowchart), IA diagrams (use create_information_architecture)`,
      parameters: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'Professional title for this chart (e.g., "User Satisfaction (Q4 2025)")'
          },
          dataDescription: {
            type: 'string',
            description: 'Description of what data to visualize. Include details about the data points, categories, and what the chart should show. Example: "User satisfaction scores by feature: Search (4.5), Checkout (3.8), Profile (4.2)"'
          },
          findings: {
            type: 'array',
            items: { type: 'string' },
            description: '3-5 key findings derived from this data. Format as "Title - Description".'
          }
        },
        required: ['title', 'dataDescription'],
        additionalProperties: false,
      },
      roles: ['ux_researcher', 'ux_designer', 'product_manager', 'data_analyst', 'head_of_ux'],
      category: 'design',
      execute: executeVisualizeData,
    });

    // Information Architecture
    this.registerTool({
      name: 'create_information_architecture',
      description: `Create professional INFORMATION ARCHITECTURE (IA) diagrams with sticky notes, dot grid background, and pastel colors.

✅ USE FOR: Site maps, content hierarchies, app navigation structure planning
❌ DO NOT USE FOR: User flows (use create_user_flow), process flows (use create_flowchart), brainstorming (use create_mind_map)

OUTPUT: Professional SVG diagram with:
- Sticky note style nodes with soft shadows
- Dot grid background
- Pastel colors (yellow root, blue/green/pink branches)
- Hierarchical tree layout`,
      parameters: {
        type: 'object',
        properties: {
          projectName: { 
            type: 'string',
            description: 'App or website name (e.g., "Rituel App")'
          },
          topic: {
            type: 'string',
            description: 'Optional topic/description for AI generation if sections are not provided'
          },
          sections: { 
            type: 'array', 
            items: { 
              type: 'object',
              properties: {
                name: { type: 'string', description: 'Section name (e.g., "Onboarding", "Dashboard")' },
                subsections: { 
            type: 'array', 
            items: { type: 'string' }, 
                  description: 'Child pages/subsections (e.g., ["Welcome", "Tutorial"])'
                }
              },
              required: ['name', 'subsections'],
              additionalProperties: false
            }, 
            description: `Main navigation sections with subsections. IF EMPTY, AI will generate professional IA based on projectName/topic.

Example:
[
  { "name": "Onboarding", "subsections": ["Welcome", "Calibration", "Tutorial"] },
  { "name": "Dashboard", "subsections": ["Overview", "Recent Activity", "Quick Actions"] }
]`
          },
        },
        required: ['projectName'],

        additionalProperties: false,
      },
      roles: ['ux_designer', 'ux_researcher', 'information_architect', 'head_of_ux'],
      category: 'design',
      execute: executeCreateIA,
    });

    // ✨ NEW: Site Map Tool (Alias to Information Architecture)
    this.registerTool({
      name: 'create_site_map',
      description: `Visualize the hierarchical structure of a website or application (Sitemap).
      
✅ USE FOR: Mapping entire website structure, visualizing navigation depth, planning content organization
❌ DO NOT USE FOR: UI designs (use create_wireframe), process logic (use create_flowchart)

Produces a professional hierarchical tree diagram.`,
      parameters: {
        type: 'object',
        properties: {
          projectName: { type: 'string', description: 'Website or app name' },
          topic: { type: 'string', description: 'Optional topic/description for AI generation' },
          sections: { 
            type: 'array', 
            items: { 
              type: 'object',
              properties: {
                name: { type: 'string', description: 'Section name' },
                subsections: { type: 'array', items: { type: 'string' } }
              },
              required: ['name', 'subsections'],
              additionalProperties: false
            },
            description: 'Main navigation sections. IF EMPTY, AI will generate.'
          },
        },
        required: ['projectName'],
        additionalProperties: false
      },
      roles: ['ux_designer', 'ux_researcher', 'information_architect', 'head_of_ux'],
      category: 'design',
      execute: executeCreateIA,
    });

    // ✨ NEW: Flowchart Tool
    this.registerTool({
      name: 'create_flowchart',
      description: `Create COMPREHENSIVE, PROFESSIONAL FLOWCHARTS for process flows, user flows, and decision trees.

✅ USE FOR: Complex workflows, checkout processes, registration flows, decision logic
❌ DO NOT USE FOR: Simple linear lists (use create_user_flow), journey mapping (use create_journey_map)

⚠️ QUALITY STANDARDS (STRICTLY ENFORCED):
1. BRANCHING LOGIC: Must include at least 2-3 DECISION NODES (diamonds)
2. ERROR HANDLING: Must show what happens when things go wrong (Error paths)
3. DEPTH: Avoid simple A->B->C linear paths. Real flows have loops and conditions.
4. DETAIL: Distinguish between "User enters data" and "System validates data"

Example: Instead of "User logs in -> Dashboard", show:
"User enters creds" -> "System validates?" (Diamond) -> [No] -> "Show error" -> "User retries"
                                                      -> [Yes] -> "Dashboard"`,
      parameters: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'Flowchart title (e.g., "Checkout User Flow", "Registration Process")'
          },
          nodes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', description: 'Unique node ID (e.g., "start", "step_1", "decision_payment")' },
                type: { 
                  type: 'string',
                  enum: ['start', 'end', 'process', 'decision', 'input', 'output'],
                  description: 'Node shape type: start/end (oval), process (rectangle), decision (diamond)'
                },
                label: { type: 'string', description: 'Node label/text (keep concise)' },
              },
              required: ['id', 'type', 'label'],
              additionalProperties: false, // ✅ FIX: Required by OpenAI API
            },
            description: 'Array of flowchart nodes (steps, decisions, start/end points)'
          },
          edges: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                from: { type: 'string', description: 'Source node ID' },
                to: { type: 'string', description: 'Target node ID' },
              },
              required: ['from', 'to'],
              additionalProperties: false, // ✅ FIX: Required by OpenAI API
            },
            description: 'Array of connections between nodes (arrows showing flow direction)'
          },
        },
        required: ['title', 'nodes', 'edges'],
        additionalProperties: false,
      },
      roles: ['ux_designer', 'ux_researcher', 'product_designer', 'head_of_ux'],
      category: 'design',
      execute: executeCreateFlowchart,
    });

    // 🗄️ NEW: ERD Tool (Entity-Relationship Diagram)
    this.registerTool({
      name: 'create_erd',
      description: `Create professional ENTITY-RELATIONSHIP DIAGRAMS (ERD) for database schema design.

Produces visual database diagrams similar to dbdiagram.io with:
- Tables with blue headers and column definitions
- Data types (varchar, int, boolean, timestamp, etc.)
- Primary Key (🔑) and Foreign Key (🔗) indicators
- Relationship lines with cardinality (1:1, 1:N, N:N)

✅ USE FOR: Database schema design, data modeling, entity relationships, backend architecture
❌ DO NOT USE FOR: Process flows (use create_flowchart), UI designs (use create_wireframe), user journeys (use create_journey_map)`,
      parameters: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'Professional title for the ERD. DO NOT use generic titles like "ERD" or "Database Schema". Be specific, e.g., "Restaurant Inventory Management System Schema" or "User Authentication & Profile Database Model".'
          },
          description: {
            type: 'string',
            description: 'Brief description of the database purpose'
          },
          tables: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string', description: 'Table name (e.g., "users", "orders", "products")' },
                columns: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string', description: 'Column name (e.g., "id", "email", "created_at")' },
                      type: { type: 'string', description: 'Data type (e.g., "int", "varchar", "boolean", "timestamp")' },
                      isPrimaryKey: { type: 'boolean', description: 'Is this the primary key?' },
                      isForeignKey: { type: 'boolean', description: 'Is this a foreign key?' },
                      references: { type: 'string', description: 'FK reference (e.g., "users.id")' },
                    },
                    required: ['name', 'type'],
                    additionalProperties: false,
                  },
                  description: 'Array of columns in this table'
                },
              },
              required: ['name', 'columns'],
              additionalProperties: false,
            },
            description: 'Array of database tables'
          },
          relationships: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                from: { type: 'string', description: 'Source table.column (e.g., "orders.user_id")' },
                to: { type: 'string', description: 'Target table.column (e.g., "users.id")' },
                type: { type: 'string', enum: ['1:1', '1:N', 'N:1', 'N:N'], description: 'Cardinality type' },
              },
              required: ['from', 'to', 'type'],
              additionalProperties: false,
            },
            description: 'Array of relationships between tables'
          },
        },
        required: ['title', 'tables'],
        additionalProperties: false,
      },
      roles: ['developer', 'senior_developer', 'backend_developer', 'database_architect', 'software_engineer'], // ✅ FIX: Restricted to developer roles only
      category: 'design',
      execute: executeCreateERD,
    });
  }

  // ============================================================================
  // COLLABORATION TOOLS
  // ============================================================================

  private static registerCollaborationTools(): void {
    // AI Team Meeting
    this.registerTool({
      name: 'organize_team_meeting',
      description: `Organize AI TEAM MEETINGS for collaboration, brainstorming, or decision alignment.

✅ USE FOR: Team syncs, design reviews, cross-functional workshops, approval discussions
❌ DO NOT USE FOR: Individual research tasks (use conduct_ai_interview/create_ai_survey), deliverable creation (use create_table/visualize_data/etc.)`,
      parameters: {
        type: 'object',
        properties: {
          topic: { type: 'string' },
          invitees: { type: 'array', items: { type: 'string' } },
          duration: { type: 'string', default: '30 minutes' },
          context: { type: 'string', default: '' },
        },
        required: ['topic', 'invitees', 'duration', 'context'],
        additionalProperties: false,
      },
      roles: ['*'], // All roles can organize meetings
      category: 'collaboration',
      execute: executeOrganizeMeeting,
    });
  }

  // ============================================================================
  // ANALYSIS TOOLS
  // ============================================================================

  private static registerAnalysisTools(): void {
    // 1. Web Search Tool (Base capability)
    this.registerTool({
      name: 'web_search',
      description: 'Search the web for real-time information, news, and data. Use this when you need current information not in your training data.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'The search query optimized for search engines',
          },
          numResults: {
            type: 'number',
            description: 'Number of results to return (default: 5)',
          },
        },
        required: ['query'],
      },
      roles: ['*'], // Available to all agents
      requiresWebSearch: true,
      category: 'research',
      execute: executeWebSearch,
    });

    // Competitor Analysis
    this.registerTool({
      name: 'analyze_competitors',
      description: `Analyze KNOWN competitors in-depth. This tool performs detailed analysis of specific companies.

⚠️ CRITICAL REQUIREMENTS:
1. You MUST already have competitor names/URLs (from web_search or user input)
2. Limit to 5 competitors per analysis (max 5 to prevent timeout)
3. This tool does NOT search for competitors - it analyzes existing ones

✅ USE THIS WHEN: You have specific competitor names and need detailed analysis
❌ DO NOT USE FOR: Finding/discovering competitors, searching for companies, creating lists

If task says "find competitors" or "search for competitors" → Use web_search first, THEN use this tool!

OUTPUT STRUCTURE: Your analysis MUST include:
- "competitors": array of {name, url, strengths[], weaknesses[], pricing, keyFeatures[], targetAudience}
- "marketOverview": 2-3 paragraph market summary with market size and growth data
- "opportunities": array of strategic opportunities with priority (Critical/High/Medium)
- "threats": array of competitive threats
- "comparison.featureMatrix": record of feature → competitor → value for side-by-side comparison
- "recommendations": array of actionable recommendations with rationale`,
      parameters: {
        type: 'object',
        properties: {
          competitors: { type: 'array', items: { type: 'string' }, maxItems: 5, description: 'Competitor names or URLs (MUST be specific company names, max 5 per analysis)' },
          focusAreas: { type: 'array', items: { type: 'string' }, description: 'What to analyze (features, UX, pricing, etc.)' },
          targetCountry: { type: 'string', description: 'Target country for location-aware analysis. When set, searches include country-specific results and discovers local competitors (e.g., "Germany", "Japan", "Brazil")' },
        },
        required: ['competitors', 'focusAreas'],
        additionalProperties: false,
      },
      roles: ['ux_researcher', 'ux_designer', 'product_manager', 'business_analyst', 'head_of_ux'],
      category: 'analysis',
      requiresWebSearch: true, // ✅ CRITICAL: Force gpt-4o/gpt-4o-mini for web_search support
        execute: executeAnalyzeCompetitors,
    });

    // 🔍 Smart Competitor Research Tool (Self-discovery via search)
    this.registerTool({
      name: 'research_competitors',
      description: `🚀 SMART TOOL: Automatically discover and analyze competitors in any domain.
      
This is a META-TOOL that combines two steps:
1. Web search to FIND competitors (discovers 5-7 real companies)
2. Comprehensive analysis of discovered competitors

✅ USE THIS WHEN:
- Task says "find competitors" or "research competitors"
- You don't know specific competitor names
- You need to discover what competitors exist in a space
- User asks to COMPARE specific products (pass their names in targetProducts)

💡 IMPORTANT: When the user names specific products to compare (e.g., "Compare Slack vs Teams vs Discord"),
pass those names in the targetProducts array. This ensures the search finds those exact products.

⚠️ NOTE: If you already know competitor names, use 'analyze_competitors' instead (faster).`,
      parameters: {
        type: 'object',
        properties: {
          domain: { type: 'string', description: 'The market/domain to research' },
          targetCount: { type: 'number', description: 'How many competitors to find (5-7 recommended)' },
          focusAreas: { type: 'array', items: { type: 'string' }, description: 'What to analyze (features, pricing, UX, etc.)' },
          productContext: { type: 'string', description: 'Your product context for comparison' },
          targetCountry: { type: 'string', description: 'Target country for location-aware analysis. Discovers local competitors alongside global ones (e.g., "Germany", "Japan")' },
          targetProducts: { type: 'array', items: { type: 'string' }, description: 'Explicit product names to compare (e.g., ["Slack", "Teams", "Discord"]). When provided, searches for these specific products instead of generic discovery.' },
        },
        required: ['domain', 'targetCount', 'focusAreas', 'productContext'],
        additionalProperties: false,
      },
      roles: ['ux_researcher', 'product_manager', 'business_analyst', 'head_of_ux'],
      category: 'research',
      requiresWebSearch: true,
      execute: executeSmartCompetitorResearch,
    });

    // 🔮 Industry Trend Forecast Tool
    this.registerTool({
      name: 'predict_industry_trends',
      description: `Predict market and industry trends based on competitive signals and market research.
      
✅ USE FOR: Market outlook, strategic planning, trend forecasting, future-proofing
❌ DO NOT USE FOR: Current competitor data (use analyze_competitors)`,
      parameters: {
        type: 'object',
        properties: {
          industry: { type: 'string', description: 'The industry or market to analyze' },
          timeframe: { type: 'string', enum: ['1y', '3y', '5y', '10y'], description: 'Forecast horizon' },
          focus_area: { type: 'string', description: 'Specific area to focus on (optional)' },
        },
        required: ['industry', 'timeframe'],
        additionalProperties: false,
      },
      roles: ['product_manager', 'business_analyst', 'ux_researcher', 'head_of_ux'],
      category: 'analysis',
      execute: executePredictIndustryTrends,
    });

    // 🔬 Market Validation Tool
    this.registerTool({
      name: 'validate_market',
      description: `Validate a startup idea with REAL market evidence from live internet sources (Reddit, HN, G2, ProductHunt, App Store, Crunchbase). Returns a structured validation report with scores across 5 dimensions (Demand, Competition, Willingness to Pay, Timing, Accessibility) backed by real URLs, quotes, and data. ⚠️ This tool runs 10-15 searches and takes 2-4 minutes to complete.`,
      parameters: {
        type: 'object',
        properties: {
          ideaDescription: {
            type: 'string',
            description: 'The startup idea to validate. Include the problem being solved and target audience.',
          },
          focusAreas: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional focus areas for the validation (e.g., "pricing", "mobile apps", "B2B").',
          },
        },
        required: ['ideaDescription'],
        additionalProperties: false,
      },
      roles: ['market_validator', 'product_manager', 'product_strategist', 'product_owner', 'competitive_strategist', 'market_analyst'],
      category: 'research',
      requiresWebSearch: true,
      execute: executeMarketValidation,
    });

    // 🔭 Strategic Vision Tool
    this.registerTool({
      name: 'create_strategic_vision',
      description: `Develop a comprehensive strategic vision and roadmap for the next 3-5 years.
      
✅ USE FOR: Long-term planning, product vision, mission alignment, strategic roadmaps
❌ DO NOT USE FOR: Tactical action plans (use generate_professional_response)`,
      parameters: {
        type: 'object',
        properties: {
          productName: { type: 'string', description: 'Product or company name' },
          marketContext: { type: 'string', description: 'Current market situation' },
          coreGoals: { type: 'array', items: { type: 'string' }, description: 'Top 3-5 strategic goals' },
        },
        required: ['productName', 'marketContext', 'coreGoals'],
        additionalProperties: false,
      },
      roles: ['product_manager', 'head_of_ux', 'business_analyst'],
      category: 'analysis',
      execute: executeGenerateProfessionalResponse,
    });

      // 🔍 Smart Competitor Research Tool (Remvoed: Serper Disabled)
      // const { executeSmartCompetitorResearch } = require('../tools/smartCompetitorResearchTool');
      
      // this.registerTool({
      //   name: 'research_competitors',
      //   description: `🚀 SMART TOOL: Automatically discover and analyze competitors in any domain.
      //
      // This is a META-TOOL that combines two steps:
      // 1. Web search to FIND competitors (discovers 5-7 real companies)
      // 2. Comprehensive analysis of discovered competitors
      //
      // ✅ USE THIS WHEN:
      // - Task says "find competitors" or "research competitors"
      // - You don't know specific competitor names
      // - You need to discover what competitors exist in a space
      //
      // ✅ WHAT IT DOES:
      // 1. Searches web for real companies/products in the domain
      // 2. Extracts actual competitor names (rejects generic names)
      // 3. Performs full analysis with URLs, pricing, reviews, market data
      // 4. Generates professional report with citations
      //
      // Example: "Research competitors in AI decision-making tools"
      // → Discovers: Notion AI, ChatGPT, Perplexity, Claude, etc.
      // → Analyzes each with real data from web
      // → Returns comprehensive report
      //
      // ⚠️ NOTE: If you already know competitor names, use 'analyze_competitors' instead (faster).`,
      //   parameters: {
      //     type: 'object',
      //     properties: {
      //       domain: {
      //         type: 'string',
      //         description: 'The market/domain to research (e.g., "AI-powered decision-making tools")',
      //       },
      //       targetCount: {
      //         type: 'number',
      //         description: 'How many competitors to find (5-7 recommended)',
      //       },
      //       focusAreas: {
      //         type: 'array',
      //         items: { type: 'string' },
      //         description: 'What to analyze (features, pricing, UX, user reviews, etc.)',
      //       },
      //       productContext: {
      //         type: 'string',
      //         description: 'Your product context for comparison',
      //       },
      //     },
      //     required: ['domain', 'targetCount', 'focusAreas', 'productContext'],
      //     additionalProperties: false,
      //   },
      //   roles: ['ux_researcher', 'product_manager', 'business_analyst', 'head_of_ux'],
      //   category: 'research',
      //   requiresWebSearch: true, // ✅ CRITICAL: Force gpt-4o/gpt-4o-mini for web_search support
      //   execute: executeSmartCompetitorResearch,
      // });

      // 🎯 Competitor Comparison Matrix Tool (NEW!)
      const { executeComparisonMatrix } = require('../tools/competitorComparisonMatrixTool');
      
      this.registerTool({
        name: 'create_comparison_matrix',
        description: `Create visual comparison matrix showing your product vs competitors side-by-side.

Generates a professional HTML table with:
- Feature-by-feature comparison (✅/🟡/❌)
- Color-coded cells for easy scanning
- Your product highlighted in green
- Strategic insights: unique advantages, competitive gaps, recommendations

Perfect for: stakeholder presentations, strategy meetings, product planning, feature prioritization.

⚠️ IMPORTANT: You need competitor data first (from analyze_competitors tool) before creating matrix.
REQUIRED: Use data-grounded comparisons that reference specific competitor pricing, features, and weaknesses from Prior Research Context rather than generic category comparisons.`,
        parameters: {
          type: 'object',
          properties: {
            ourProduct: {
              type: 'object',
              description: 'Your product details',
              properties: {
                name: { type: 'string', description: 'Product name' },
                description: { type: 'string', description: 'Product description' },
                features: { 
                  type: 'array', 
                  items: { type: 'string' },
                  description: 'List of features your product has'
                },
                pricing: { type: 'string', description: 'Pricing model' },
              },
              required: ['name', 'description', 'features', 'pricing'],
              additionalProperties: false, // ✅ Required for OpenAI strict mode
            },
            competitors: {
              type: 'array',
              description: 'Competitor products to compare against (from analyze_competitors results)',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string', description: 'Competitor name' },
                  website: { type: 'string', description: 'Competitor website URL' },
                  features: { 
                    type: 'array', 
                    items: { type: 'string' },
                    description: 'List of competitor features'
                  },
                  pricing: { type: 'string', description: 'Competitor pricing model' },
                },
                required: ['name', 'website', 'features', 'pricing'],
                additionalProperties: false, // ✅ Required for OpenAI strict mode
              },
            },
          },
          required: ['ourProduct', 'competitors'],
          additionalProperties: false,
        },
        roles: ['ux_researcher', 'product_manager', 'business_analyst', 'head_of_ux'],
        category: 'analysis',
        execute: executeComparisonMatrix,
      });

      // ============================================================================
      // DATA INTEGRATIONS (Real Quantitative Data)
      // ============================================================================

      // Google Analytics Tool
      this.registerTool({
        name: 'get_google_analytics_data',
        description: `Fetch real user behavior data from Google Analytics 4. Access sessions, bounce rates, demographics, and traffic source metrics.`,
        parameters: {
          type: 'object',
          properties: {
            metrics: {
              type: 'array',
              items: { type: 'string' },
              description: 'Metrics to fetch (e.g., ["sessions", "pageviews", "bounceRate"])',
            },
            dimensions: {
              type: 'array',
              items: { type: 'string' },
              description: 'Dimensions to group by (e.g., ["pagePath", "deviceCategory"])',
              default: [],
            },
            dateRange: {
              type: 'object',
              properties: {
                startDate: { 
                  type: 'string',
                  description: 'Start date (e.g., "30daysAgo", "2024-01-01")',
                },
                endDate: { 
                  type: 'string',
                  description: 'End date (e.g., "today", "2024-01-31")',
                },
              },
              required: ['startDate', 'endDate'],
              additionalProperties: false,
              description: 'Date range (defaults to last 30 days)',
              default: { startDate: '30daysAgo', endDate: 'today' },
            },
            limit: {
              type: 'number',
              description: 'Maximum number of results (default 20)',
              default: 20,
            },
          },
          required: ['metrics', 'dimensions', 'dateRange', 'limit'],
          additionalProperties: false,
        },
        roles: ['data_analyst', 'marketing_specialist', 'product_manager', 'business_analyst'], // Only roles that need analytics data
        category: 'research',
        execute: executeGetGoogleAnalyticsData,
      });

    // Jira: Search Issues Tool
      this.registerTool({
        name: 'search_jira_issues',
        description: `Search issues in the user's connected Jira project. Returns real issue data (keys, summaries, statuses, types, priorities, assignees).

⚠️ USE THIS ONLY WHEN: The user has Jira connected (jiraContext is true) and asks about their project tasks, issues, backlog, or sprint items.
❌ DO NOT USE WHEN: No Jira context — fabricate nothing, tell the user to connect Jira first.`,
        parameters: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'Text search keyword (optional — leave empty to get all recent issues)',
            },
            status: {
              type: 'string',
              description: 'Filter by status (e.g., "To Do", "In Progress", "Done")',
            },
            type: {
              type: 'string',
              description: 'Filter by issue type (e.g., "Story", "Bug", "Task", "Epic")',
            },
            assignee: {
              type: 'string',
              description: 'Filter by assignee display name',
            },
            label: {
              type: 'string',
              description: 'Filter by label',
            },
            maxResults: {
              type: 'number',
              description: 'Maximum number of results (default 25, max 50)',
              default: 25,
            },
          },
          required: [],
          additionalProperties: false,
        },
        roles: ['product_manager', 'data_analyst', 'business_analyst', 'ux_researcher', 'senior_developer'],
        category: 'research',
        execute: executeSearchJiraIssues,
      });

      // Jira: Get Issue Details Tool
      this.registerTool({
        name: 'get_jira_issue_details',
        description: `Get detailed information about a specific Jira issue by its key (e.g., PROJ-123). Returns summary, description, status, type, priority, assignee, comments, and dates.

⚠️ USE THIS ONLY WHEN: You have a specific issue key to look up from the user's connected Jira project.`,
        parameters: {
          type: 'object',
          properties: {
            issueKey: {
              type: 'string',
              description: 'Jira issue key (e.g., "KAN-1", "PROJ-123")',
            },
          },
          required: ['issueKey'],
          additionalProperties: false,
        },
        roles: ['product_manager', 'data_analyst', 'business_analyst', 'ux_researcher', 'senior_developer'],
        category: 'research',
        execute: executeGetJiraIssueDetails,
      });

    // Meta Ads: List Campaigns
      this.registerTool({
        name: 'list_meta_campaigns',
        description: `List Meta (Facebook/Instagram) ad campaigns for the connected ad account. Returns campaign names, statuses, objectives, and creation dates.

⚠️ USE THIS ONLY WHEN: The user has Meta Ads connected (metaAdsContext is true) and asks about their campaigns or ad performance.`,
        parameters: {
          type: 'object',
          properties: {
            limit: {
              type: 'number',
              description: 'Maximum number of campaigns to return (default 25)',
              default: 25,
            },
          },
          required: [],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeListMetaCampaigns,
      });

      // Meta Ads: Get Campaign Insights
      this.registerTool({
        name: 'get_meta_campaign_insights',
        description: `Get performance insights for a specific Meta Ads campaign. Returns impressions, clicks, spend, reach, CPM, CPC, and CTR.

⚠️ USE THIS AFTER list_meta_campaigns to get a specific campaign's metrics.`,
        parameters: {
          type: 'object',
          properties: {
            campaignId: {
              type: 'string',
              description: 'Meta campaign ID (get from list_meta_campaigns first)',
            },
            since: {
              type: 'string',
              description: 'Start date in YYYY-MM-DD format (default: 30 days ago)',
            },
            until: {
              type: 'string',
              description: 'End date in YYYY-MM-DD format (default: today)',
            },
          },
          required: ['campaignId'],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeGetMetaCampaignInsights,
      });

      // Meta Ads: Get Account Info
      this.registerTool({
        name: 'get_meta_ad_account_info',
        description: `Get information about the connected Meta Ads account including name, currency, timezone, and status.`,
        parameters: {
          type: 'object',
          properties: {},
          required: [],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeGetMetaAdAccountInfo,
      });

      // Meta Ads: Universal Insights with Breakdowns
      this.registerTool({
        name: 'get_meta_insights',
        description: `Get performance insights for any Meta Ads object (account, campaign, ad set, ad) with optional breakdowns by age, gender, placement, device, or country.

⚠️ USE THIS for detailed analytics with breakdowns. For simple campaign metrics, use get_meta_campaign_insights instead.`,
        parameters: {
          type: 'object',
          properties: {
            object_id: { type: 'string', description: 'Meta object ID (account/campaign/adset/ad). Omit to use account level.' },
            since: { type: 'string', description: 'Start date YYYY-MM-DD (default: 30 days ago)' },
            until: { type: 'string', description: 'End date YYYY-MM-DD (default: today)' },
            breakdown: { type: 'string', description: 'Breakdown dimension: age, gender, publisher_platform, device_platform, country, region' },
            level: { type: 'string', enum: ['account', 'campaign', 'adset', 'ad'], description: 'Aggregation level' },
          },
          required: [],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeGetMetaInsights,
      });

      // Meta Ads: List Ad Sets
      this.registerTool({
        name: 'list_meta_adsets',
        description: `List Meta Ads ad sets, optionally filtered by campaign. Returns names, statuses, budgets, and targeting summaries.

⚠️ USE THIS to drill down from campaigns to ad sets.`,
        parameters: {
          type: 'object',
          properties: {
            campaign_id: { type: 'string', description: 'Filter by campaign ID (optional)' },
            limit: { type: 'number', description: 'Maximum results (default 25)' },
          },
          required: [],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeListMetaAdSets,
      });

      // Meta Ads: Get Ad Set Details
      this.registerTool({
        name: 'get_meta_adset_details',
        description: `Get detailed info for a specific Meta Ads ad set including targeting, budget, schedule, and optimization settings.`,
        parameters: {
          type: 'object',
          properties: {
            adset_id: { type: 'string', description: 'The ad set ID' },
          },
          required: ['adset_id'],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeGetMetaAdSetDetails,
      });

      // Meta Ads: List Ads
      this.registerTool({
        name: 'list_meta_ads',
        description: `List Meta Ads individual ads, filtered by campaign or ad set. Returns names, statuses, and creative IDs.`,
        parameters: {
          type: 'object',
          properties: {
            campaign_id: { type: 'string', description: 'Filter by campaign ID (optional)' },
            adset_id: { type: 'string', description: 'Filter by ad set ID (optional)' },
            limit: { type: 'number', description: 'Maximum results (default 25)' },
          },
          required: [],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeListMetaAds,
      });

      // Meta Ads: Get Ad Details
      this.registerTool({
        name: 'get_meta_ad_details',
        description: `Get detailed info for a specific Meta ad including status, bid, and creative content.`,
        parameters: {
          type: 'object',
          properties: {
            ad_id: { type: 'string', description: 'The ad ID' },
          },
          required: ['ad_id'],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeGetMetaAdDetails,
      });

      // Meta Ads: Get Ad Creatives
      this.registerTool({
        name: 'get_meta_ad_creatives',
        description: `Get creative content for a Meta ad — text, headlines, descriptions, images, CTAs, and dynamic creative variants.`,
        parameters: {
          type: 'object',
          properties: {
            ad_id: { type: 'string', description: 'The ad ID to fetch creatives for' },
          },
          required: ['ad_id'],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeGetMetaAdCreatives,
      });

      // Meta Ads: Search Interests
      this.registerTool({
        name: 'search_meta_interests',
        description: `Search Meta targetable interests by keyword. Returns interest names, IDs, audience sizes, and categories for ad targeting.`,
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Keyword to search (e.g., "fitness apps", "startup founders")' },
            limit: { type: 'number', description: 'Maximum results (default 25)' },
          },
          required: ['query'],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeSearchMetaInterests,
      });

      // Meta Ads: Interest Suggestions
      this.registerTool({
        name: 'get_meta_interest_suggestions',
        description: `Get related interest suggestions based on existing interests. Useful for expanding targeting reach.`,
        parameters: {
          type: 'object',
          properties: {
            interest_list: { type: 'array', items: { type: 'string' }, description: 'List of interest names to get suggestions for' },
            limit: { type: 'number', description: 'Maximum results (default 25)' },
          },
          required: ['interest_list'],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeGetMetaInterestSuggestions,
      });

      // Meta Ads: Search Behaviors
      this.registerTool({
        name: 'search_meta_behaviors',
        description: `List behavioral targeting options available in Meta Ads (e.g., device usage, purchase behavior, travel).`,
        parameters: {
          type: 'object',
          properties: {
            limit: { type: 'number', description: 'Maximum results (default 50)' },
          },
          required: [],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeSearchMetaBehaviors,
      });

      // Meta Ads: Search Demographics
      this.registerTool({
        name: 'search_meta_demographics',
        description: `List demographic targeting options (education, life events, relationship status, work, etc.).`,
        parameters: {
          type: 'object',
          properties: {
            demographic_class: { type: 'string', description: 'Demographic class to filter (e.g., "education_statuses", "life_events", "work_employers")' },
            limit: { type: 'number', description: 'Maximum results (default 50)' },
          },
          required: [],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeSearchMetaDemographics,
      });

      // Meta Ads: Search Geo Locations
      this.registerTool({
        name: 'search_meta_geo_locations',
        description: `Search geographic locations for Meta Ads targeting — cities, countries, regions, zip codes.`,
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Location name to search (e.g., "New York", "Estonia")' },
            location_types: { type: 'array', items: { type: 'string' }, description: 'Types to include: country, region, city, zip, geo_market, electoral_district' },
            limit: { type: 'number', description: 'Maximum results (default 25)' },
          },
          required: ['query'],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeSearchMetaGeoLocations,
      });

      // Meta Ads: Search All Objects
      this.registerTool({
        name: 'search_meta_ads',
        description: `Search across all Meta Ads objects (campaigns, ad sets, ads) by name. Returns matching results with types.`,
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Search query to match against campaign/adset/ad names' },
          },
          required: ['query'],
          additionalProperties: false,
        },
        roles: ['marketing_specialist', 'product_manager', 'data_analyst', 'business_analyst'],
        category: 'research',
        execute: executeSearchMetaAds,
      });

    // Heuristic Evaluation Tool
    this.registerTool({
      name: 'create_heuristic_evaluation',
      description: `Create professional HEURISTIC EVALUATION reports based on Nielsen's 10 Usability Heuristics.

✅ USE FOR: Evaluating UI/UX against usability principles, expert reviews, design audits
❌ DO NOT USE FOR: Brainstorming (use create_mind_map), user research (use conduct_user_interview), competitive analysis (use analyze_competitors)

This tool creates a STRUCTURED EVALUATION with:
- Scores (1-5) for each heuristic
- Severity ratings (0-4, Nielsen scale)
- Specific findings and examples
- Prioritized recommendations

Nielsen's 10 Heuristics:
1. visibility - Visibility of System Status
2. match - Match Between System and Real World
3. control - User Control and Freedom
4. consistency - Consistency and Standards
5. error_prevention - Error Prevention
6. recognition - Recognition Rather Than Recall
7. flexibility - Flexibility and Efficiency of Use
8. aesthetic - Aesthetic and Minimalist Design
9. error_recovery - Help Users Recognize, Diagnose, and Recover from Errors
10. help - Help and Documentation

Severity Scale:
0 = Not a problem
1 = Cosmetic (fix if time permits)
2 = Minor (low priority)
3 = Major (important to fix)
4 = Catastrophic (must fix before release)`,
      parameters: {
        type: 'object',
        properties: {
          productName: {
            type: 'string',
            description: 'Name of the product being evaluated (e.g., "Rituel App")',
          },
          productDescription: {
            type: 'string',
            description: 'Brief description of the product and its purpose',
          },
          evaluationType: {
            type: 'string',
            enum: ['concept', 'prototype', 'live_product'],
            description: 'Stage of the product: concept (idea), prototype (design/mockup), live_product (released)',
          },
          url: {
            type: 'string',
            description: 'URL of the live product to audit (optional). If provided, the tool will fetch and analyze the page content.',
          },
          evaluations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                heuristicId: {
                  type: 'string',
                  enum: ['visibility', 'match', 'control', 'consistency', 'error_prevention', 'recognition', 'flexibility', 'aesthetic', 'error_recovery', 'help'],
                  description: 'Which heuristic is being evaluated',
                },
                score: {
                  type: 'number',
                  description: 'Score from 1 (poor) to 5 (excellent)',
                },
                severity: {
                  type: 'number',
                  description: 'Severity of issues found: 0 (none), 1 (cosmetic), 2 (minor), 3 (major), 4 (catastrophic)',
                },
                findings: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Specific usability issues found for this heuristic',
                },
                recommendations: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Recommendations to improve this heuristic',
                },
                examples: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Specific examples or screenshots references',
                },
              },
              required: ['heuristicId', 'score', 'severity', 'findings', 'recommendations', 'examples'],
              additionalProperties: false,
            },
            description: 'Evaluations for each heuristic. If omitted, the AI will generate them based on the product description and URL.',
          },
          overallScore: {
            type: 'number',
            description: 'Overall usability score (0-100). Auto-calculated if omitted.',
          },
          summary: {
            type: 'string',
            description: 'Executive summary. Auto-generated if omitted.',
          },
          prioritizedIssues: {
            type: 'array',
            items: { type: 'string' },
            description: 'Top priority issues. Auto-generated if omitted.',
          },
        },
        required: ['productName', 'productDescription', 'evaluationType'],
        additionalProperties: false,
      },
      roles: ['ux_researcher', 'ux_designer', 'head_of_ux', 'product_manager'],
      category: 'research',
      execute: executeHeuristicEvaluation,
    });

    // Persona Creation Tool
    this.registerTool({
      name: 'create_persona',
      description: `Create professional UX PERSONAS based on user research data.

✅ USE FOR: Creating user archetypes, documenting target users, synthesizing interview insights into personas
❌ DO NOT USE FOR: Individual user profiles, customer lists, demographic reports

This tool creates a COMPLETE PERSONA with:
- Demographics (age, occupation, education, tech savviness)
- Goals & Motivations (prioritized)
- Pain Points & Frustrations (with severity)
- Behaviors & Habits (with frequency)
- Quotes that capture their voice
- Brand/Tool affinities
- Day-in-the-life scenario

REQUIRED: Each persona MUST include a 'bio' field (15-50 words) describing their background, daily context, and relationship to the product category.
REQUIRED: Pain points MUST reference real market gaps or competitor shortcomings from Prior Research Context when available.
REQUIRED: Goals MUST reference specific market dynamics, not generic statements.

Output is structured JSON suitable for persona cards, documentation, and stakeholder presentations.`,
      parameters: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Persona name (e.g., "Sarah the Skeptic", "Tech-Savvy Tom")',
          },
          age: {
            type: 'number',
            description: 'Persona age (e.g., 32)',
          },
          occupation: {
            type: 'string',
            description: 'Job title or role (e.g., "Product Manager at a SaaS startup")',
          },
          location: {
            type: 'string',
            description: 'Location (e.g., "San Francisco, CA")',
          },
          bio: {
            type: 'string',
            description: 'Brief biography summarizing who this person is (2-3 sentences)',
          },
          demographics: {
            type: 'object',
            properties: {
              education: {
                type: 'string',
                description: 'Education level (e.g., "Bachelor\'s in Computer Science")',
              },
              income: {
                type: 'string',
                description: 'Income range (e.g., "$80,000-$120,000")',
              },
              familyStatus: {
                type: 'string',
                description: 'Family status (e.g., "Married with 2 kids")',
              },
              techSavviness: {
                type: 'string',
                enum: ['low', 'medium', 'high', 'expert'],
                description: 'Technical proficiency level',
              },
            },
            required: ['education', 'income', 'familyStatus', 'techSavviness'],
            additionalProperties: false,
          },
          goals: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                goal: { type: 'string', description: 'What they want to achieve' },
                priority: { type: 'string', enum: ['high', 'medium', 'low'], description: 'Priority level' },
                motivation: { type: 'string', description: 'Why this goal matters to them' },
              },
              required: ['goal', 'priority', 'motivation'],
              additionalProperties: false,
            },
            description: 'User goals (minimum 2)',
            minItems: 2,
          },
          frustrations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                frustration: { type: 'string', description: 'Pain point or frustration' },
                severity: { type: 'string', enum: ['critical', 'major', 'minor'], description: 'How severe is this issue' },
                context: { type: 'string', description: 'When/where this frustration occurs' },
              },
              required: ['frustration', 'severity', 'context'],
              additionalProperties: false,
            },
            description: 'Pain points and frustrations (minimum 2)',
            minItems: 2,
          },
          behaviors: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                behavior: { type: 'string', description: 'Behavior or habit' },
                frequency: { type: 'string', enum: ['daily', 'weekly', 'monthly', 'occasionally'], description: 'How often' },
                context: { type: 'string', description: 'Context for this behavior' },
              },
              required: ['behavior', 'frequency', 'context'],
              additionalProperties: false,
            },
            description: 'Behaviors and habits (minimum 2)',
            minItems: 2,
          },
          quotes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                quote: { type: 'string', description: 'Direct quote that captures their voice' },
                context: { type: 'string', description: 'Context for this quote' },
              },
              required: ['quote', 'context'],
              additionalProperties: false,
            },
            description: 'Representative quotes',
          },
          brands: {
            type: 'array',
            items: { type: 'string' },
            description: 'Brands they use/trust (e.g., ["Apple", "Notion", "Spotify"])',
          },
          tools: {
            type: 'array',
            items: { type: 'string' },
            description: 'Tools/apps they use regularly',
          },
          personalityTraits: {
            type: 'array',
            items: { type: 'string' },
            description: 'Key personality traits (e.g., ["Analytical", "Risk-averse", "Early adopter"])',
          },
          dayInLife: {
            type: 'string',
            description: 'A day in the life narrative (optional)',
          },
          scenario: {
            type: 'string',
            description: 'A scenario showing how they might use the product (optional)',
          },
        },
        required: ['name', 'age', 'occupation', 'location', 'bio', 'demographics', 'goals', 'frustrations', 'behaviors', 'quotes', 'brands', 'tools', 'personalityTraits', 'dayInLife', 'scenario'],
        additionalProperties: false,
      },
      roles: ['ux_researcher', 'ux_designer', 'product_manager', 'head_of_ux'],
      category: 'research',
      execute: executeCreatePersona,
    });

    // 📝 Professional Response Tool (text-based deliverables)
    this.registerTool({
      name: 'generate_professional_response',
      description: `Generate professional TEXT-BASED deliverables like a human consultant.

✅ USE THIS FOR (Human-like text outputs):
- Marketing campaigns, strategies, and plans
- Content strategies and SEO plans
- Business recommendations and analysis
- Process documentation and guidelines
- Policy documents and procedures
- Action plans and roadmaps
- Training materials and guides
- Communication strategies
- Support documentation and FAQs
- Quality guidelines and standards

❌ DO NOT USE FOR (Visual deliverables):
- UI/UX designs (use create_ui_design)
- Wireframes (use create_wireframe)
- Flowcharts/diagrams (use create_flowchart)
- Data visualizations (use visualize_data)
- Journey maps (use create_journey_map)
- Personas (use create_persona)

OUTPUT STRUCTURE: Your document MUST include:
- "title": document title
- "sections": array of {heading, content} with 3+ sections minimum
- "summary": executive summary (2-3 paragraphs) with specific evidence and metrics
- "actionItems": array of specific, time-bound next steps
- "recommendations": prioritized recommendations with rationale
- "keyTakeaways": array of 3-5 key takeaways for the reader

OUTPUT: Professional Markdown document with structured sections, recommendations, and action items.`,
      parameters: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'Document title (e.g., "Marketing Campaign Strategy for Q1 2024")'
          },
          category: {
            type: 'string',
            enum: ['strategy', 'plan', 'analysis', 'recommendation', 'documentation', 'guidelines', 'report'],
            description: 'Type of professional document'
          },
          content: {
            type: 'string',
            description: 'Full Markdown content with headers, bullet points, and formatting'
          },
          sectionHeadings: {
            type: 'array',
            items: { type: 'string' },
            description: 'Section headings in order (e.g., ["Executive Overview", "Market Analysis", "Strategic Pillars"]). Must match sectionContents length.',
          },
          sectionContents: {
            type: 'array',
            items: { type: 'string' },
            description: 'Section content in Markdown, parallel to sectionHeadings. Each entry is the body text for the corresponding heading.',
          },
          actionItems: {
            type: 'array',
            items: { type: 'string' },
            description: 'Recommended next steps or action items',
            default: [] // ✅ FIX: Add default to comply with additionalProperties: false
          },
          summary: {
            type: 'string',
            description: 'Executive summary (2-3 sentences)'
          },
          targetAudience: {
            type: 'string',
            description: 'Who this document is for (optional)',
            default: '' // ✅ FIX: Add default to comply with additionalProperties: false
          },
          keyTakeaways: {
            type: 'array',
            items: { type: 'string' },
            description: 'Key takeaways or highlights (optional)',
            default: [] // ✅ FIX: Add default to comply with additionalProperties: false
          }
        },
        required: ['title', 'category', 'content', 'summary'],
        additionalProperties: false,
      },
      roles: ['*'], // All roles can use this - enables human-like responses for any agent
      category: 'analysis',
      execute: executeGenerateProfessionalResponse,
    });
  }

  // ============================================================================
  // 🆕 PRESENTATION & BUSINESS TOOLS
  // ============================================================================

  private static registerPresentationTools(): void {
    // Slide Deck Tool
    this.registerTool({
      name: 'create_slide_deck',
      description: `Create PROFESSIONAL SLIDE PRESENTATIONS for pitches, talks, and reports.

✅ USE FOR: Product pitches, research presentations, training materials, strategy decks
❌ DO NOT USE FOR: Written reports (use generate_professional_response), diagrams (use create_flowchart)

OUTPUT: HTML presentation with professional styling, speaker notes, and print support.`,
      parameters: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'Presentation title (e.g., "Q4 Product Strategy")',
          },
          subtitle: {
            type: 'string',
            description: 'Presentation subtitle (optional)',
          },
          author: {
            type: 'string',
            description: 'Author/presenter name (optional)',
          },
          theme: {
            type: 'string',
            enum: ['professional', 'modern', 'minimal', 'dark', 'corporate'],
            description: 'Visual theme for the presentation',
          },
          slides: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string', description: 'Slide title' },
                content: {
                  type: 'string',
                  description: 'Slide content - use newlines for multiple paragraphs or bullet points',
                },
                notes: { type: 'string', description: 'Speaker notes (optional)' },
                layout: {
                  type: 'string',
                  enum: ['title', 'content', 'two-column', 'bullets'],
                  description: 'Slide layout type',
                },
              },
              required: ['title', 'content'],
              additionalProperties: false,
            },
            description: 'Array of slides (5-15 slides recommended)',
          },
        },
        required: ['title', 'slides'],
        additionalProperties: false,
      },
      roles: ['product_manager', 'business_analyst', 'ux_researcher', 'marketing_specialist', 'head_of_ux'],
      category: 'analysis',
      execute: executeCreateSlideDeck,
    });

    // Business Model Canvas Tool
    this.registerTool({
      name: 'create_business_model_canvas',
      description: `Create BUSINESS MODEL CANVAS (BMC) for startup planning and business strategy.

✅ USE FOR: Startup planning, business model visualization, investor presentations
❌ DO NOT USE FOR: SWOT analysis (coming soon), financial models (use spreadsheet)

OUTPUT: Professional SVG visualization of the 9-block BMC framework.`,
      parameters: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'Business name or project name',
          },
          description: {
            type: 'string',
            description: 'Brief business description (optional)',
          },
          keyPartners: {
            type: 'object',
            properties: { items: { type: 'array', items: { type: 'string' } } },
            required: ['items'],
            description: 'Key partners and suppliers',
          },
          keyActivities: {
            type: 'object',
            properties: { items: { type: 'array', items: { type: 'string' } } },
            required: ['items'],
            description: 'Key activities the business performs',
          },
          keyResources: {
            type: 'object',
            properties: { items: { type: 'array', items: { type: 'string' } } },
            required: ['items'],
            description: 'Key resources needed',
          },
          valuePropositions: {
            type: 'object',
            properties: { items: { type: 'array', items: { type: 'string' } } },
            required: ['items'],
            description: 'Value propositions - why customers choose you',
          },
          customerRelationships: {
            type: 'object',
            properties: { items: { type: 'array', items: { type: 'string' } } },
            required: ['items'],
            description: 'How you maintain customer relationships',
          },
          channels: {
            type: 'object',
            properties: { items: { type: 'array', items: { type: 'string' } } },
            required: ['items'],
            description: 'Channels to reach customers',
          },
          customerSegments: {
            type: 'object',
            properties: { items: { type: 'array', items: { type: 'string' } } },
            required: ['items'],
            description: 'Target customer segments',
          },
          costStructure: {
            type: 'object',
            properties: { items: { type: 'array', items: { type: 'string' } } },
            required: ['items'],
            description: 'Cost structure - main costs',
          },
          revenueStreams: {
            type: 'object',
            properties: { items: { type: 'array', items: { type: 'string' } } },
            required: ['items'],
            description: 'Revenue streams - how you make money',
          },
        },
        required: ['title', 'valuePropositions', 'customerSegments', 'revenueStreams'],
        additionalProperties: false,
      },
      roles: ['product_manager', 'business_analyst', 'head_of_ux'],
      category: 'analysis',
      execute: executeCreateBMC,
    });

    // Landing Page Tool
    this.registerTool({
      name: 'create_landing_page',
      description: `Create PROFESSIONAL LANDING PAGES for products, campaigns, and launches.

✅ USE FOR: Product launches, marketing campaigns, lead generation pages
❌ DO NOT USE FOR: Full websites (too complex), app screens (use create_ui_design)

OUTPUT: Responsive HTML/CSS landing page with hero, features, testimonials, and CTA.`,
      parameters: {
        type: 'object',
        properties: {
          brandName: {
            type: 'string',
            description: 'Brand or product name',
          },
          headline: {
            type: 'string',
            description: 'Main headline (e.g., "The Future of Work is Here")',
          },
          subheadline: {
            type: 'string',
            description: 'Supporting subheadline text',
          },
          ctaText: {
            type: 'string',
            description: 'Call-to-action button text (e.g., "Get Started Free")',
          },
          brandColor: {
            type: 'string',
            description: 'Primary brand color in hex (e.g., "#3B82F6")',
          },
          theme: {
            type: 'string',
            enum: ['light', 'dark'],
            description: 'Page theme',
          },
          features: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                icon: { type: 'string', description: 'Emoji icon (e.g., "🚀")' },
                title: { type: 'string', description: 'Feature title' },
                description: { type: 'string', description: 'Feature description' },
              },
              required: ['title', 'description'],
              additionalProperties: false,
            },
            description: 'Features to highlight (3-6 recommended)',
          },
          testimonials: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                quote: { type: 'string', description: 'Testimonial quote' },
                author: { type: 'string', description: 'Author name' },
                role: { type: 'string', description: 'Author role/title' },
                company: { type: 'string', description: 'Author company' },
              },
              required: ['quote', 'author'],
              additionalProperties: false,
            },
            description: 'Customer testimonials (optional, 2-3 recommended)',
          },
        },
        required: ['brandName', 'headline', 'subheadline', 'ctaText', 'features'],
        additionalProperties: false,
      },
      roles: ['marketing_specialist', 'product_manager', 'ux_designer', 'content_strategist'],
      category: 'design',
      execute: executeCreateLandingPage,
    });

    // 🌐 Multi-Page Website Tool
    this.registerTool({
      name: 'create_multi_page_website',
      description: `Create COMPLETE MULTI-PAGE WEBSITES with consistent branding, navigation, and multiple pages.

✅ USE FOR: Full business websites, company sites, portfolio sites, e-commerce landing sites
❌ DO NOT USE FOR: Single landing pages (use create_landing_page), complex web apps

OUTPUT: Multiple HTML files (home, about, pricing, etc.) + CSS + JS with auto-deploy to subdomain.`,
      parameters: {
        type: 'object',
        properties: {
          businessName: {
            type: 'string',
            description: 'Company or business name',
          },
          tagline: {
            type: 'string',
            description: 'Short tagline or slogan',
          },
          description: {
            type: 'string',
            description: 'Brief business description',
          },
          industry: {
            type: 'string',
            description: 'Industry or sector (e.g., "SaaS", "E-commerce", "Agency")',
          },
          pages: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                type: { 
                  type: 'string', 
                  enum: ['home', 'about', 'features', 'pricing', 'contact', 'faq', 'team', 'testimonials', 'services', 'portfolio', 'custom'],
                  description: 'Page type' 
                },
                title: { type: 'string', description: 'Page title' },
                slug: { type: 'string', description: 'URL slug (e.g., "about" for about.html)' },
                description: { type: 'string', description: 'Page meta description (optional)' },
              },
              required: ['type', 'title', 'slug'],
              additionalProperties: false,
            },
            description: 'Pages to generate (minimum: home)',
          },
          brandColor: {
            type: 'string',
            description: 'Primary brand color in hex (e.g., "#3B82F6")',
          },
          theme: {
            type: 'string',
            enum: ['light', 'dark'],
            description: 'Website theme',
          },
          hero: {
            type: 'object',
            properties: {
              headline: { type: 'string', description: 'Main headline' },
              subheadline: { type: 'string', description: 'Supporting text' },
              ctaText: { type: 'string', description: 'CTA button text' },
              ctaUrl: { type: 'string', description: 'CTA button URL' },
            },
            additionalProperties: false,
          },
          features: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                description: { type: 'string' },
                icon: { type: 'string', description: 'Emoji icon' },
              },
              required: ['title', 'description'],
              additionalProperties: false,
            },
            description: 'Features list (for features page/section)',
          },
          pricing: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string', description: 'Plan name' },
                price: { type: 'string', description: 'Price (e.g., "$29")' },
                period: { type: 'string', description: 'Billing period (month/year)' },
                features: { type: 'array', items: { type: 'string' }, description: 'Included features' },
                isPopular: { type: 'boolean', description: 'Mark as most popular' },
                ctaText: { type: 'string', description: 'Button text' },
              },
              required: ['name', 'price', 'features'],
              additionalProperties: false,
            },
            description: 'Pricing tiers (for pricing page)',
          },
          team: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                role: { type: 'string' },
                bio: { type: 'string' },
                linkedIn: { type: 'string' },
              },
              required: ['name', 'role'],
              additionalProperties: false,
            },
            description: 'Team members (for team page)',
          },
          testimonials: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                quote: { type: 'string' },
                author: { type: 'string' },
                role: { type: 'string' },
                company: { type: 'string' },
              },
              required: ['quote', 'author'],
              additionalProperties: false,
            },
            description: 'Customer testimonials',
          },
          faq: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                answer: { type: 'string' },
              },
              required: ['question', 'answer'],
              additionalProperties: false,
            },
            description: 'FAQ items',
          },
          contact: {
            type: 'object',
            properties: {
              email: { type: 'string' },
              phone: { type: 'string' },
              address: { type: 'string' },
            },
            additionalProperties: false,
            description: 'Contact information',
          },
        },
        required: ['businessName', 'pages'],
        additionalProperties: false,
      },
      roles: ['marketing_specialist', 'product_manager', 'ux_designer', 'web_developer', 'content_strategist'],
      category: 'design',
      execute: executeCreateMultiPageWebsite,
    });

    // 🔄 Update Website Tool
    this.registerTool({
      name: 'update_website',
      description: `UPDATE an existing deployed website with new or modified pages.

✅ USE FOR: Editing deployed websites, updating page content, adding new pages to existing sites
❌ DO NOT USE FOR: Creating new websites (use create_landing_page or create_multi_page_website)

OUTPUT: Re-deploys the website with updated files to the same subdomain.`,
      parameters: {
        type: 'object',
        properties: {
          files: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                path: { 
                  type: 'string', 
                  description: 'File path (e.g., "index.html", "about.html", "css/styles.css")' 
                },
                content: { 
                  type: 'string', 
                  description: 'Full content of the file' 
                },
              },
              required: ['path', 'content'],
              additionalProperties: false,
            },
            description: 'Files to update or add to the website',
          },
          reason: {
            type: 'string',
            description: 'Reason for the update (e.g., "Update pricing", "Add testimonials")',
          },
        },
        required: ['files'],
        additionalProperties: false,
      },
      roles: ['marketing_specialist', 'product_manager', 'web_developer', 'content_strategist'],
      category: 'design',
      execute: executeUpdateWebsite,
    });

    // SWOT Analysis Tool
    this.registerTool({
      name: 'create_swot_analysis',
      description: `Create SWOT ANALYSIS diagrams for strategic planning.

✅ USE FOR: Competitive analysis, strategic planning, business assessment
❌ DO NOT USE FOR: Business model (use create_business_model_canvas)

OUTPUT: Professional SVG with 4-quadrant SWOT visualization.`,
      parameters: {
        type: 'object',
        properties: {
          title: { 
            type: 'string', 
            description: 'Professional title for the SWOT analysis. DO NOT use generic titles like "SWOT Analysis". Be specific, e.g., "Market Expansion Strategy SWOT" or "Competitors Performance Analysis".' 
          },
          description: { type: 'string', description: 'Brief context (optional)' },
          strengths: { type: 'array', items: { type: 'string' }, description: 'Internal strengths' },
          weaknesses: { type: 'array', items: { type: 'string' }, description: 'Internal weaknesses' },
          opportunities: { type: 'array', items: { type: 'string' }, description: 'External opportunities' },
          threats: { type: 'array', items: { type: 'string' }, description: 'External threats' },
        },
        required: ['title', 'strengths', 'weaknesses', 'opportunities', 'threats'],
        additionalProperties: false,
      },
      roles: ['product_manager', 'business_analyst', 'head_of_ux'],
      category: 'analysis',
      execute: executeCreateSWOT,
    });

    // Email Template Tool
    this.registerTool({
      name: 'create_email_template',
      description: `Create PROFESSIONAL EMAIL TEMPLATES for marketing and transactional emails.

✅ USE FOR: Marketing campaigns, product announcements, newsletters, welcome emails
❌ DO NOT USE FOR: Landing pages (use create_landing_page)

OUTPUT: Responsive HTML email compatible with major email clients.`,
      parameters: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['marketing', 'transactional', 'newsletter', 'announcement'],
            description: 'Email type',
          },
          subject: { type: 'string', description: 'Email subject line' },
          brandName: { type: 'string', description: 'Brand/company name' },
          brandColor: { type: 'string', description: 'Primary brand color (hex)' },
          headline: { type: 'string', description: 'Email headline' },
          body: {
            type: 'string',
            description: 'Email body - single paragraph or multiple paragraphs (use double newlines)',
          },
          ctaText: { type: 'string', description: 'Call-to-action button text' },
          ctaUrl: { type: 'string', description: 'CTA button URL' },
        },
        required: ['type', 'subject', 'brandName', 'headline', 'body'],
        additionalProperties: false,
      },
      roles: ['marketing_specialist', 'content_strategist', 'product_manager'],
      category: 'design',
      execute: executeCreateEmailTemplate,
    });

    // Code Component Tool
    this.registerTool({
      name: 'generate_code_component',
      description: `Generate FUNCTIONAL CODE COMPONENTS for React, Vue, or plain HTML.

✅ USE FOR: UI components, page templates, reusable modules
❌ DO NOT USE FOR: Full applications, complex systems

OUTPUT: Code files ready to use in your project.`,
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Component name (e.g., "UserProfile", "ProductCard")' },
          description: { type: 'string', description: 'What the component does' },
          framework: {
            type: 'string',
            enum: ['react', 'vue', 'html'],
            description: 'Target framework',
          },
          componentType: {
            type: 'string',
            enum: ['page', 'component', 'layout', 'form', 'list', 'card'],
            description: 'Type of component',
          },
          features: {
            type: 'array',
            items: { type: 'string' },
            description: 'Features to include (optional)',
          },
          styling: {
            type: 'string',
            enum: ['tailwind', 'css-modules', 'inline', 'styled-components'],
            description: 'Styling approach',
          },
          typescript: { type: 'boolean', description: 'Use TypeScript (default: true)' },
        },
        required: ['name', 'description', 'framework', 'componentType'],
        additionalProperties: false,
      },
      roles: ['ux_designer', 'product_designer', 'developer'],
      category: 'design',
      execute: executeGenerateCodeComponent,
    });

    // Pitch Deck Tool
    this.registerTool({
      name: 'create_pitch_deck',
      description: `Create INVESTOR PITCH DECKS with standard startup structure.

✅ USE FOR: Investor presentations, startup pitches, funding rounds
❌ DO NOT USE FOR: General presentations (use create_slide_deck)

OUTPUT: Professional HTML pitch deck with dark theme and standard structure.`,
      parameters: {
        type: 'object',
        properties: {
          companyName: { type: 'string', description: 'Company/startup name' },
          tagline: { type: 'string', description: 'One-line description' },
          problem: { type: 'string', description: 'The problem you solve' },
          solution: { type: 'string', description: 'Your solution' },
          marketSize: {
            type: 'object',
            properties: {
              tam: { type: 'string', description: 'Total Addressable Market' },
              sam: { type: 'string', description: 'Serviceable Addressable Market' },
              som: { type: 'string', description: 'Serviceable Obtainable Market' },
            },
            required: ['tam', 'sam', 'som'],
            description: 'Market size metrics',
          },
          businessModel: {
            type: 'array',
            items: { type: 'string' },
            description: 'How you make money',
          },
          traction: {
            type: 'array',
            items: { type: 'string' },
            description: 'Key metrics and achievements (optional)',
          },
          team: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                role: { type: 'string' },
                credential: { type: 'string' },
              },
              required: ['name', 'role'],
              additionalProperties: false,
            },
            description: 'Team members (optional)',
          },
          fundingAsk: { type: 'string', description: 'Amount raising (optional)' },
          useOfFunds: {
            type: 'array',
            items: { type: 'string' },
            description: 'How funds will be used (optional)',
          },
          primaryColor: { type: 'string', description: 'Brand color (hex)' },
        },
        required: ['companyName', 'tagline', 'problem', 'solution', 'businessModel'],
        additionalProperties: false,
      },
      roles: ['product_manager', 'business_analyst', 'head_of_ux'],
      category: 'analysis',
      execute: executeCreatePitchDeck,
    });
  }

  // ============================================================================
  // MARKETING TOOLS
  // ============================================================================

  private static registerMarketingTools(): void {
    // Meta Ads Campaign
    this.registerTool({
      name: 'create_meta_ads_campaign',
      description: `Create and structure a META ADS (Facebook/Instagram) campaign.

USE FOR: New ad campaigns, defining target audiences, setting up ad sets.
FEATURES:
- If Meta Ads integration is connected, can publish directly to Meta
- Auto-enriches targeting from Persona deliverables in the project
❌ NOT FOR: General web search, landing pages.`,
      parameters: {
        type: 'object',
        properties: {
          campaignName: {
            type: 'string',
            description: 'Name of the campaign',
          },
          objective: {
            type: 'string',
            enum: ['OUTCOME_AWARENESS', 'OUTCOME_TRAFFIC', 'OUTCOME_ENGAGEMENT', 'OUTCOME_LEADS', 'OUTCOME_APP_PROMOTION', 'OUTCOME_SALES'],
            description: 'The primary goal of the campaign (Meta API v19+ objectives)',
          },
          targetAudience: {
            type: 'object',
            properties: {
              locations: { type: 'array', items: { type: 'string' } },
              ageRange: {
                type: 'object',
                properties: {
                  min: { type: 'number', description: 'Minimum age (18-65)' },
                  max: { type: 'number', description: 'Maximum age (18-65)' },
                },
              },
              interests: { type: 'array', items: { type: 'string' } },
              behaviors: { type: 'array', items: { type: 'string' } },
            },
            required: ['locations', 'interests'],
          },
          budget: {
            type: 'object',
            properties: {
              amount: { type: 'number', description: 'Budget amount in cents' },
              type: { type: 'string', enum: ['daily', 'lifetime'] },
              currency: { type: 'string', description: 'Currency code (default: USD)' },
            },
            required: ['amount', 'type'],
          },
          adSets: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                placements: { type: 'array', items: { type: 'string' } },
                headline: { type: 'string' },
                adCopy: { type: 'string' },
                callToAction: { type: 'string' },
                imageUrl: { type: 'string' },
                linkUrl: { type: 'string' },
              },
              required: ['name', 'headline', 'adCopy'],
            },
          },
          publishToMeta: {
            type: 'boolean',
            description: 'If true and Meta Ads integration is connected, publishes to Meta. Default: false',
          },
          enrichFromPersona: {
            type: 'boolean',
            description: 'If true, auto-enriches targeting from Persona deliverables. Default: true',
          },
        },
        required: ['campaignName', 'objective', 'targetAudience', 'budget', 'adSets'],
        additionalProperties: false,
      },
      roles: ['marketing_specialist', 'digital_marketer', 'growth_marketer'],
      category: 'research', // Using research category for strategy tools
      execute: executeCreateMetaAdsCampaignTool,
    });

    // Ad Creative
    this.registerTool({
      name: 'create_ad_creative',
      description: `Generate AD COPY and VISUAL DESCRIPTIONS for marketing campaigns.
      
USE FOR: Writing ad copy, headlines, and visual briefs for designers.
❌ NOT FOR: Layout design (use create_ui_design), landing pages.`,
      parameters: {
        type: 'object',
        properties: {
          adTitle: {
            type: 'string',
            description: 'Internal title',
          },
          platform: {
            type: 'string',
            enum: ['META', 'GOOGLE', 'LINKEDIN', 'TWITTER', 'TIKTOK'],
          },
          headlines: {
            type: 'array',
            items: { type: 'string' },
            description: 'Headline variations',
          },
          primaryText: {
            type: 'string',
            description: 'Main ad copy',
          },
          visualDescription: {
            type: 'string',
            description: 'Description of the image/video to create',
          },
          callToAction: {
            type: 'string',
          },
        },
        required: ['adTitle', 'platform', 'headlines', 'primaryText', 'visualDescription', 'callToAction'],
        additionalProperties: false,
      },
      roles: ['marketing_specialist', 'digital_marketer', 'growth_marketer', 'content_strategist'],
      category: 'design',
      execute: executeCreateAdCreativeTool,
    });

    // 🚀 Deploy to Cloudflare Tool
    this.registerTool({
      name: 'deploy_to_cloudflare',
      description: deployToCloudflareSchema.description,
      parameters: deployToCloudflareSchema.parameters,
      roles: ['*'], // All roles can deploy
      category: 'design',
      execute: executeDeployToCloudflare,
    });
  }
}

// Initialize on module load
ResearchToolRegistry.initialize();

