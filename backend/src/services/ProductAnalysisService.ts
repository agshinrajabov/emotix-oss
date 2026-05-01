import { logger } from '../config/logger';
import { DeepSeekClient } from './DeepSeekClient';
import { AppDataSource } from '../config/database';
import { AgentTemplate } from '../models/AgentTemplate';
import { LayoutType } from '../models/DashboardLayout';
import { ProjectCategory } from '../models/Project';
import { ProjectIntent } from './ProjectIntentAnalyzer';


/**
 * ProductAnalysisService
 * 
 * Uses DeepSeek AI to analyze product prompts and determine:
 * 1. Product type and complexity
 * 2. Best dashboard layout
 * 3. Recommended agent team
 * 4. Initial task plan
 * 5. 🆕 Project category for deliverable classification
 */

export interface ProductAnalysisResult {
  productType: string;
  industry: string;
  complexity: 'low' | 'medium' | 'high';
  suggestedLayout: LayoutType;
  keywords: string[];
  confidence: number;
  suggestedAgents: AgentSuggestion[];
  suggestedTasks: TaskSuggestion[];
  projectCategory: ProjectCategory;
  // 🆕 Conversation history and context
  conversationContext?: {
    history: { role: 'user' | 'assistant', content: string }[];
    gatheredInfo: Record<string, any>;
  };
  // 🆕 AI-detected project intent (for auto-deployment etc.)
  projectIntent?: ProjectIntent;
  
  // 🆕 Rich Context for Design/Dev
  targetAudience?: {
    demographics?: string;
    userPersonas?: string[];
    marketSize?: string;
  };
  goals?: {
    primary: string;
    secondary?: string[];
    successMetrics?: string[];
  };
  competitorsAndReferences?: {
    competitors?: string[];
    inspirations?: string[];
    differentiators?: string;
  };
  // 🎨 Visual Identity (Shared across all deliverables)
  visualIdentity: {
    theme: 'light' | 'dark' | 'auto';
    style: 'minimal' | 'bold' | 'luxury' | 'tech' | 'organic' | 'corporate' | 'playful';
    primaryColor: string; // Hex code
    accentColor: string; // Hex code
    backgroundColor: string; // Hex code
    typography: 'sans' | 'serif' | 'mono';
  };
}

export interface AgentSuggestion {
  role: string;
  reason: string;
  priority: number; // 1-5, 1 = essential
  tools: string[];
  templateId?: string; // If matched to existing template
}

export interface TaskSuggestion {
  title: string;
  description: string;
  assignToRole: string;
  tool: string;
  priority: 'high' | 'medium' | 'low';
  estimatedMinutes: number;
}

// Layout definitions for AI selection
const LAYOUT_DEFINITIONS = {
  startup_mvp: {
    name: 'Startup MVP',
    bestFor: ['saas', 'startup', 'mvp', 'early-stage', 'lean'],
    description: 'For early-stage startups building their first product',
  },
  research_lab: {
    name: 'Research Lab',
    bestFor: ['research', 'academic', 'study', 'analysis', 'consulting'],
    description: 'For research-heavy projects requiring deep analysis',
  },
  design_studio: {
    name: 'Design Studio',
    bestFor: ['design', 'ui/ux', 'creative', 'agency', 'branding'],
    description: 'For design-focused products with heavy visual work',
  },
  enterprise_ops: {
    name: 'Enterprise Ops',
    bestFor: ['enterprise', 'b2b', 'corporate', 'operations', 'internal'],
    description: 'For B2B and enterprise products with complex workflows',
  },
  ecommerce_hub: {
    name: 'E-Commerce Hub',
    bestFor: ['ecommerce', 'marketplace', 'retail', 'shop', 'store'],
    description: 'For online stores and marketplace products',
  },
  content_factory: {
    name: 'Content Factory',
    bestFor: ['content', 'media', 'publishing', 'blog', 'social'],
    description: 'For content-driven products and media platforms',
  },
};

export class ProductAnalysisService {
  
  /**
   * Analyze a product prompt and return complete analysis
   * @param prompt - The product idea description
   * @param workspaceId - Optional workspace ID for cost tracking
   * @param conversationContext - Optional context from conversational refinement
   */
  static async analyzeProduct(
    prompt: string,
    workspaceId?: string,
    conversationContext?: any,
    userId?: string
  ): Promise<ProductAnalysisResult> {
    logger.info('🔍 Starting product analysis', { 
      promptLength: prompt.length, 
      workspaceId,
      hasContext: !!conversationContext 
    });
    
    // Get available agent templates for context
    const templates = await this.getAvailableTemplates();
    const templatesList = templates.map(t => `- ${t.role} (${t.category}): ${t.description}`).join('\n');
    
    const analysisPrompt = `
You are a product strategy AI. Analyze the following product idea and provide a structured analysis.

PRODUCT IDEA:
"${prompt}"

AVAILABLE AGENT TEMPLATES:
${templatesList}

AVAILABLE DASHBOARD LAYOUTS:
${Object.entries(LAYOUT_DEFINITIONS).map(([key, val]) => 
  `- ${key}: ${val.name} - Best for: ${val.bestFor.join(', ')}`
).join('\n')}

Respond with a JSON object containing:
{
  "productType": "string (e.g., 'saas', 'marketplace', 'mobile_app', 'research', 'ecommerce', 'content')",
  "industry": "string (e.g., 'fintech', 'healthcare', 'education', 'retail')",
  "complexity": "low | medium | high",
  "suggestedLayout": "startup_mvp | research_lab | design_studio | enterprise_ops | ecommerce_hub | content_factory",
  "projectCategory": "software_development | design_product | academic_research | marketing_campaign | business_strategy | content_creation | data_analysis | general",
  "keywords": ["array of 5-10 key terms from the product description"],
  "confidence": 0.0-1.0,
  "suggestedAgents": [
    {
      "role": "exact role name from templates above",
      "reason": "why this agent is needed for this product",
      "priority": 1-5 (1=essential, 5=nice-to-have),
      "tools": ["tool names the agent will use"]
    }
  ],
  "suggestedTasks": [
    {
      "title": "short task title",
      "description": "detailed task description",
      "assignToRole": "agent role name",
      "tool": "primary tool to use",
      "priority": "high | medium | low",
      "estimatedMinutes": 10-60
    }
    }
  ],
  "targetAudience": {
    "demographics": "age range, occupation, location",
    "userPersonas": ["Primary Persona", "Secondary Persona"],
    "marketSize": "brief market description"
  },
  "goals": {
    "primary": "Main objective of the product",
    "secondary": ["Supporting goal 1", "Supporting goal 2"],
    "successMetrics": ["Metric 1", "Metric 2"]
  },
  "competitorsAndReferences": {
    "competitors": ["Competitor A", "Competitor B"],
    "inspirations": ["App X for UX", "App Y for visual style"],
    "differentiators": "Unique value proposition"
  },
  "projectIntent": {
    "projectType": "website | web_app | mobile_app | research | other",
    "deliverableType": "deployable_website | report | design | other",
    "needsDeployment": boolean,
    "suggestedSubdomain": "string | null (suggest a short slug if it's a website/web_app)",
    "reasoning": "brief explanation of your intent classification",
    "targetPlatforms": ["web", "mobile", etc.]
  }
}

${conversationContext ? `
CONVERSATIONAL CONTEXT GATHERED:
${JSON.stringify(conversationContext, null, 2)}

Use the above context to refine the agents, tasks, and project details. 
If the user mentioned an existing website or app, ensure the "Product Designer" or "Developer" includes tasks for auditing or migrating it.
` : ''}

PROJECT CATEGORIES (pick the most appropriate one):
- software_development: For apps, APIs, websites, or any coding/development work. Deliverables: code, docs, schemas
- design_product: For UI/UX, wireframes, mockups, design systems. Deliverables: mockups, prototypes, assets
- academic_research: For papers, theses, studies. Deliverables: slides, papers, citations
- marketing_campaign: For ads, campaigns, social media. Deliverables: landing pages, emails, content
- business_strategy: For pitches, business plans, strategy. Deliverables: pitch decks, BMC, SWOT
- content_creation: For articles, videos, scripts. Deliverables: written content, scripts
- data_analysis: For dashboards, analytics, charts. Deliverables: reports, visualizations
- general: Default when unclear. Deliverables: reports, insights

VALID TOOL NAMES (you MUST only use these exact names in the "tool" field):
- create_wireframe — low-fidelity wireframe for a screen
- create_ui_design — high-fidelity UI mockup
- conduct_ai_interview — user interview simulation
- create_ai_survey — user survey
- create_journey_map — customer journey map
- create_user_flow — user flow diagram (NOT "create_user_flows")
- create_mind_map — mind map / brainstorm
- create_persona — user persona
- create_flowchart — process flowchart
- create_erd — database schema / ERD (NOT "create_database_schema")
- create_information_architecture — site map / IA
- analyze_competitors — competitive analysis (NOT "create_competitive_analysis")
- web_research — web search and research
- create_strategic_vision — strategic vision document
- create_comparison_matrix — feature comparison
- create_heuristic_evaluation — UX heuristic evaluation
- generate_professional_response — professional document / report / PRD / strategy doc (use for ANY written document)
- create_landing_page — single landing page (HTML)
- create_multi_page_website — multi-page website
- create_slide_deck — presentation slides
- create_pitch_deck — investor pitch deck
- create_business_model_canvas — BMC
- create_swot_analysis — SWOT analysis
- create_email_template — email template
- create_table — data table
- visualize_data — chart / visualization
- generate_code_component — code component
- create_meta_ads_campaign — Meta/Facebook ads

GUIDELINES:
- Suggest 3-8 agents based on product needs (not more)
- Suggest 5-10 initial tasks in logical order
- Match agents to existing templates when possible
- Tasks should follow a natural product development flow
- Be specific about why each agent is needed
- CRITICAL: Every suggested team MUST include a "Product Manager" as the lead agent.
- CRITICAL: The "tool" field MUST use EXACT names from the VALID TOOL NAMES list above. Do NOT invent tool names.
- ROLE CLARITY FOR WEBSITES/APPS:
  - If building a mobile app, the "Product Designer" MUST use 'create_wireframe' to design screen layouts. Wireframes are essential for mobile apps.
  - If building a website/web app, the "Product Designer" should use 'create_wireframe' for layout exploration.
  - The "Developer" agent handles the actual "Landing Page" implementation using 'create_landing_page' (preferred for websites).
  - IMPORTANT: Do NOT use 'create_ui_design' for the final website implementation. Use 'create_landing_page' for deployable HTML.
  - This separation prevents "double work" where both agents try to "build" the product.
  - CRITICAL: For mobile_app or saas projects, ALWAYS assign at least one task with 'create_wireframe' to the Product Designer.
- For product requirements, strategy docs, analysis documents: use 'generate_professional_response'
- For database design: use 'create_erd' (NOT create_database_schema)
- For user flow diagrams: use 'create_user_flow' (singular, NOT create_user_flows)
- For competitive analysis: use 'analyze_competitors' (NOT create_competitive_analysis)
- CRITICAL: Use standard professional job titles (e.g. "Product Manager", "Senior Developer", "Content Strategist").
- DO NOT use generic or amateur names like "AI Assistant", "Research Bot", or "Helper".

Return ONLY valid JSON, no markdown.
`;

    try {
      const response = await DeepSeekClient.createChatCompletion({
        messages: [
          { role: 'system', content: 'You are a product analysis AI. Always respond with valid JSON only.' },
          { role: 'user', content: analysisPrompt },
        ],
        temperature: 0.3, // Lower temperature for more consistent output
        max_tokens: 2000,
        response_format: { type: 'json_object' },
        // 💰 Cost tracking
        workspaceId,
        userId,
      });

      const analysis = JSON.parse(response.content) as ProductAnalysisResult;

      // 🎨 Ensure Visual Identity Defaults
      if (!analysis.visualIdentity) {
        analysis.visualIdentity = {
          theme: 'light',
          style: 'minimal',
          primaryColor: '#6172f3',
          accentColor: '#f472b6',
          backgroundColor: '#ffffff',
          typography: 'sans'
        };
      }
      
      // Match suggested agents to templates (reuse already-fetched templates)
      analysis.suggestedAgents = await this.matchAgentsToTemplates(analysis.suggestedAgents, templates);

      // Use intent from merged AI response (no second AI call needed)
      const intent: ProjectIntent = analysis.projectIntent || {
        projectType: 'other',
        deliverableType: 'other',
        needsDeployment: false,
        targetPlatforms: ['web'],
      };
      analysis.projectIntent = intent;
      
      // 🚀 ROBUST Deploy Task Injection
      const promptLower = prompt.toLowerCase();
      const isWebsiteProject = 
        intent.projectType === 'website' || 
        intent.projectType === 'web_app' ||
        intent.deliverableType === 'deployable_website';
      
      const hasWebsiteKeywords =
        /\b(website|web\s*site|landing\s*page|web\s*app|webapp|portal|platform|site|saas)\b/i.test(prompt);

      // Product-level projects (apps, platforms) always benefit from a landing page
      const isProductProject =
        /\b(mobile\s*app|app\b|application|marketplace|dashboard|product|startup|mvp)\b/i.test(prompt);

      const needsDeploy =
        intent.needsDeployment === true ||  // AI explicitly said yes
        isWebsiteProject ||                  // Project type indicates web
        hasWebsiteKeywords ||                // Keywords in prompt
        isProductProject;                    // Product-level projects need a landing page
      
      // Exclude if user explicitly asks for research/strategy only
      const explicitlyNoCode = 
        /\b(research\s*only|strategy\s*only|no\s*code|don't\s*build|just\s*plan|planning\s*only)\b/i.test(prompt);
      
      if (needsDeploy && !explicitlyNoCode) {
        // 🔍 Detect if user wants multi-page website or just landing page
        const multiPageKeywords = /\b(multiple\s*pages?|multi[\-\s]*page|about\s*page|pricing\s*page|contact\s*page|several\s*pages?|full\s*website|complete\s*website|portal|home\s*page\s*and|pages?\s*like|faq\s*page|team\s*page|services?\s*page)\b/i;
        const needsMultiPage = multiPageKeywords.test(prompt);
        
        const hasWebsiteTask = analysis.suggestedTasks.some(
          t => t.tool === 'create_landing_page' || 
               t.tool === 'create_multi_page_website' || 
               t.title.toLowerCase().includes('landing page') ||
               t.title.toLowerCase().includes('website')
        );
        
        if (!hasWebsiteTask) {
          if (needsMultiPage) {
            // 🌐 Multi-page website needed
            const webDevRole = 'Web Developer';
            
            const hasWebDevAgent = analysis.suggestedAgents.some(
              a => a.role.toLowerCase().includes('web developer') || 
                   a.role.toLowerCase().includes('landing page')
            );
            
            if (!hasWebDevAgent) {
              analysis.suggestedAgents.push({
                role: webDevRole,
                reason: 'design and build the complete multi-page website',
                priority: 4,
                tools: ['create_multi_page_website'],
              });
            }
            
            analysis.suggestedTasks.push({
              title: 'Create Multi-Page Website',
              description: `Design and generate a complete, professional multi-page website for ${intent.suggestedSubdomain || 'the project'}. Include Home, About, and other relevant pages based on the business needs. The website will be automatically deployed to our live platform.`,
              assignToRole: webDevRole,
              tool: 'create_multi_page_website',
              priority: 'medium',
              estimatedMinutes: 15,
            });
            
            logger.info('🌐 Auto-injected create_multi_page_website task', {
              suggestedSubdomain: intent.suggestedSubdomain,
            });
          } else {
            // 📄 Single landing page
            const landingRole = 'Landing Page Developer';
            
            const hasLandingAgent = analysis.suggestedAgents.some(
              a => a.role.toLowerCase() === landingRole.toLowerCase()
            );
            
            if (!hasLandingAgent) {
              analysis.suggestedAgents.push({
                role: landingRole,
                reason: 'design and build the high-converting landing page',
                priority: 4,
                tools: ['create_landing_page'],
              });
            }
            
            analysis.suggestedTasks.push({
              title: 'Create Website Landing Page',
              description: `Design and generate a professional, responsive landing page for the ${intent.suggestedSubdomain || 'project'} website. Once created, it will be automatically deployed to our live platform.`,
              assignToRole: landingRole,
              tool: 'create_landing_page',
              priority: 'medium',
              estimatedMinutes: 10,
            });
            
            logger.info('🎨 Auto-injected create_landing_page task (lifecycle-powered)', {
              suggestedSubdomain: intent.suggestedSubdomain,
            });
          }
        }
      }
      
      // 🎨 Wireframe Injection: Apps and products need wireframes
      const isDesignableProject =
        /\b(mobile\s*app|app\b|application|dashboard|saas|platform|marketplace|portal|webapp|web\s*app)\b/i.test(prompt);

      if (isDesignableProject && !explicitlyNoCode) {
        const hasWireframeTask = analysis.suggestedTasks.some(
          t => t.tool === 'create_wireframe' || t.tool === 'create_ui_design'
        );

        if (!hasWireframeTask) {
          // Check if there's already a designer agent, or add one
          const hasDesignerAgent = analysis.suggestedAgents.some(
            a => a.role.toLowerCase().includes('designer')
          );

          if (!hasDesignerAgent) {
            analysis.suggestedAgents.push({
              role: 'Product Designer',
              reason: 'create wireframes and visual designs for the product interface',
              priority: 3,
              tools: ['create_wireframe'],
            });
          }

          // Find the designer agent role name for task assignment
          const designerAgent = analysis.suggestedAgents.find(
            a => a.role.toLowerCase().includes('designer')
          );
          const designerRole = designerAgent?.role || 'Product Designer';

          // Ensure the designer has a wireframe task
          const designerTask = analysis.suggestedTasks.find(
            t => t.assignToRole?.toLowerCase() === designerRole.toLowerCase()
          );

          if (designerTask && designerTask.tool !== 'create_wireframe' && designerTask.tool !== 'create_ui_design') {
            // Designer exists but got wrong tool — add a separate wireframe task
            analysis.suggestedTasks.push({
              title: 'Design Wireframes & UI',
              description: `Create wireframe layouts for the key screens of the ${analysis.productType || 'product'}. Focus on information hierarchy, user flow, and mobile-first responsive design.`,
              assignToRole: designerRole,
              tool: 'create_wireframe',
              priority: 'high',
              estimatedMinutes: 15,
            });
          } else if (!designerTask) {
            analysis.suggestedTasks.push({
              title: 'Design Wireframes & UI',
              description: `Create wireframe layouts for the key screens of the ${analysis.productType || 'product'}. Focus on information hierarchy, user flow, and mobile-first responsive design.`,
              assignToRole: designerRole,
              tool: 'create_wireframe',
              priority: 'high',
              estimatedMinutes: 15,
            });
          }

          logger.info('🎨 Auto-injected create_wireframe task for product project', {
            productType: analysis.productType,
            designerRole,
          });
        }
      }

      logger.info('✅ Product analysis complete', {
        productType: analysis.productType,
        layout: analysis.suggestedLayout,
        agentCount: analysis.suggestedAgents.length,
        taskCount: analysis.suggestedTasks.length,
        confidence: analysis.confidence,
        model: response.model,
        needsDeployment: intent.needsDeployment,
      });

      return analysis;
    } catch (error: any) {
      logger.error('❌ Product analysis failed', { error: error.message });
      
      // Return a sensible default if AI fails
      return this.getDefaultAnalysis(prompt, conversationContext);
    }
  }

  /**
   * Get available agent templates from database (with in-memory cache)
   */
  private static templateCache: { data: AgentTemplate[]; expiry: number } | null = null;
  private static readonly TEMPLATE_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  private static async getAvailableTemplates(): Promise<AgentTemplate[]> {
    // Return cached if still valid
    if (this.templateCache && Date.now() < this.templateCache.expiry) {
      return this.templateCache.data;
    }

    try {
      const repo = AppDataSource.getRepository(AgentTemplate);
      const templates = await repo.find({ where: { isActive: true }, order: { usageCount: 'DESC' } });
      this.templateCache = { data: templates, expiry: Date.now() + this.TEMPLATE_CACHE_TTL };
      return templates;
    } catch {
      // Return empty if table doesn't exist yet
      return [];
    }
  }

  /**
   * Match AI suggestions to existing templates
   */
  private static async matchAgentsToTemplates(
    suggestions: AgentSuggestion[],
    preloadedTemplates?: AgentTemplate[]
  ): Promise<AgentSuggestion[]> {
    const templates = preloadedTemplates || await this.getAvailableTemplates();

    return suggestions.map(suggestion => {
      const matchedTemplate = templates.find(
        t => t.role.toLowerCase() === suggestion.role.toLowerCase() ||
             t.role.toLowerCase().includes(suggestion.role.toLowerCase())
      );
      
      if (matchedTemplate) {
        return {
          ...suggestion,
          templateId: matchedTemplate.id,
          tools: suggestion.tools.length > 0 ? suggestion.tools : matchedTemplate.defaultTools,
        };
      }
      
      return suggestion;
    });
  }

  /**
   * Fallback analysis if AI fails
   */
  private static getDefaultAnalysis(prompt: string, conversationContext?: any): ProductAnalysisResult {
    const lowerPrompt = prompt.toLowerCase();
    
    // Simple keyword matching for fallback
    let layout: LayoutType = 'startup_mvp';
    let productType = 'saas';
    let projectCategory: ProjectCategory = 'general';
    
    if (lowerPrompt.includes('research') || lowerPrompt.includes('study') || lowerPrompt.includes('academic') || lowerPrompt.includes('thesis') || lowerPrompt.includes('paper')) {
      layout = 'research_lab';
      productType = 'research';
      projectCategory = 'academic_research';
    } else if (lowerPrompt.includes('design') || lowerPrompt.includes('ui') || lowerPrompt.includes('wireframe') || lowerPrompt.includes('mockup')) {
      layout = 'design_studio';
      productType = 'design';
      projectCategory = 'design_product';
    } else if (lowerPrompt.includes('code') || lowerPrompt.includes('develop') || lowerPrompt.includes('software') || lowerPrompt.includes('api') || lowerPrompt.includes('app')) {
      layout = 'startup_mvp';
      productType = 'software';
      projectCategory = 'software_development';
    } else if (lowerPrompt.includes('marketing') || lowerPrompt.includes('campaign') || lowerPrompt.includes('ads') || lowerPrompt.includes('social media')) {
      layout = 'content_factory';
      productType = 'marketing';
      projectCategory = 'marketing_campaign';
    } else if (lowerPrompt.includes('pitch') || lowerPrompt.includes('business') || lowerPrompt.includes('strategy') || lowerPrompt.includes('investor')) {
      layout = 'enterprise_ops';
      productType = 'business';
      projectCategory = 'business_strategy';
    } else if (lowerPrompt.includes('content') || lowerPrompt.includes('blog') || lowerPrompt.includes('article') || lowerPrompt.includes('video')) {
      layout = 'content_factory';
      productType = 'content';
      projectCategory = 'content_creation';
    } else if (lowerPrompt.includes('shop') || lowerPrompt.includes('store') || lowerPrompt.includes('marketplace')) {
      layout = 'ecommerce_hub';
      productType = 'ecommerce';
      projectCategory = 'software_development';
    } else if (lowerPrompt.includes('data') || lowerPrompt.includes('analytics') || lowerPrompt.includes('dashboard') || lowerPrompt.includes('chart')) {
      layout = 'research_lab';
      productType = 'analytics';
      projectCategory = 'data_analysis';
    } else if (lowerPrompt.includes('enterprise') || lowerPrompt.includes('b2b')) {
      layout = 'enterprise_ops';
      productType = 'enterprise';
      projectCategory = 'software_development';
    }

    return {
      productType,
      industry: 'general',
      complexity: 'medium',
      suggestedLayout: layout,
      keywords: prompt.split(' ').slice(0, 5),
      confidence: 0.5,
      projectCategory,
      suggestedAgents: [
        { role: 'Product Manager', reason: 'Define product strategy and requirements', priority: 1, tools: ['generate_professional_response'] },
        { role: 'UX Researcher', reason: 'Understand user needs', priority: 2, tools: ['conduct_ai_interview'] },
        { role: 'Product Designer', reason: 'Create product designs', priority: 3, tools: ['create_wireframe'] },
      ],
      suggestedTasks: [
        { title: 'Competitor Analysis', description: 'Research main competitors', assignToRole: 'Business Analyst', tool: 'research_competitors', priority: 'high', estimatedMinutes: 15 },
        { title: 'User Interviews', description: 'Understand target user needs', assignToRole: 'UX Researcher', tool: 'conduct_ai_interview', priority: 'high', estimatedMinutes: 20 },
        { title: 'User Flows', description: 'Map out key user journeys', assignToRole: 'Product Designer', tool: 'create_wireframe', priority: 'medium', estimatedMinutes: 15 },
      ],
      visualIdentity: {
        theme: 'light',
        style: 'minimal',
        primaryColor: '#2563EB', // Default Blue
        accentColor: '#F472B6', // Default Pink
        backgroundColor: '#FFFFFF',
        typography: 'sans',
      },
      // 🛡️ Fallback: Preserve context if we have it
      targetAudience: conversationContext?.gatheredInfo?.targetAudience ? {
        demographics: conversationContext.gatheredInfo.targetAudience,
        marketSize: 'Unknown',
        userPersonas: []
      } : undefined,
      goals: conversationContext?.gatheredInfo?.mainFeature ? {
        primary: conversationContext.gatheredInfo.mainFeature,
        secondary: []
      } : {
        primary: prompt,
        secondary: []
      },
      competitorsAndReferences: conversationContext?.gatheredInfo?.url ? {
        competitors: [],
        inspirations: [conversationContext.gatheredInfo.url],
        differentiators: 'Existing Project URL provided'
      } : undefined
    };
  }

  /**
   * Quick analysis for layout selection only (faster)
   */
  static async quickLayoutSelection(prompt: string): Promise<LayoutType> {
    const lowerPrompt = prompt.toLowerCase();
    
    // Quick keyword matching
    for (const [layoutKey, layoutDef] of Object.entries(LAYOUT_DEFINITIONS)) {
      for (const keyword of layoutDef.bestFor) {
        if (lowerPrompt.includes(keyword)) {
          return layoutKey as LayoutType;
        }
      }
    }
    
    // Default to startup_mvp
    return 'startup_mvp';
  }

  /**
   * 🆕 Refine Prompt Conversational Logic
   * Determines if the prompt needs more info and generates follow-up questions
   */
  static async refinePrompt(
    prompt: string,
    history: { role: 'user' | 'assistant', content: string }[] = [],
    workspaceId?: string,
    userId?: string
  ): Promise<{
    needsMoreInfo: boolean;
    question?: string;
    gatheredInfo: Record<string, any>;
    isReady: boolean;
  }> {
    logger.info('🧠 Refining product prompt', { prompt, historyLength: history.length });

    const refinementPrompt = `
You are a Senior Product Strategist. Your goal is to understand a user's product idea well enough to build a Digital Office for it.

CURRENT PROMPT: "${prompt}"

CONVERSATION HISTORY:
${history.map(m => `${m.role.toUpperCase()}: ${m.content}`).join('\n')}

DIRECTIONS:
1. Analyze if the current information is enough to determine:
   - What the product is.
   - Target audience.
   - If it's a new idea or an existing project (URL etc).
   - Core functionality.

2. If information is VAGUE or CRITICAL pieces are missing (like whether it exists or who it is for), ask ONE concise, natural follow-up question.
3. If the user provided a URL or mentioned an existing app, acknowledge it.
4. If you have enough info to proceed to full analysis, set isReady to true.

MAX 1 QUESTION total in a conversation. If you already asked 1 question, just proceed (set isReady to true).

Respond with JSON only:
{
  "needsMoreInfo": boolean,
  "question": "string | null (if needsMoreInfo is true)",
  "gatheredInfo": {
    "isExisting": boolean | null,
    "url": "string | null",
    "targetAudience": "string | null",
    "mainFeature": "string | null"
  },
  "isReady": boolean
}
`;

    try {
      const response = await DeepSeekClient.createChatCompletion({
        messages: [
          { role: 'system', content: 'You are a product strategist AI. Always respond with valid JSON only.' },
          { role: 'user', content: refinementPrompt },
        ],
        temperature: 0.3,
        max_tokens: 500,
        response_format: { type: 'json_object' },
        workspaceId,
        userId,
      });

      const result = JSON.parse(response.content);
      
      // Auto-ready if history is too long (safety valve — 1 question max)
      if (history.length >= 2) { // 1 turn each
        result.isReady = true;
        result.needsMoreInfo = false;
      }

      return result;
    } catch (error: any) {
      logger.error('❌ Prompt refinement failed', { error: error.message });
      return {
        needsMoreInfo: false,
        gatheredInfo: {},
        isReady: true
      };
    }
  }
}
