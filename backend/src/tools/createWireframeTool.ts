import { WireframeService } from '../services/WireframeService';
import { logger } from '../config/logger';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { PlatformContext } from '../utils/PlatformContext';

/**
 * Wireframe Generation Tool for AI Agents
 * Allows agents to create SVG wireframes on-demand
 * NO MOCK DATA - All wireframes are AI-generated
 */
export const createWireframeTool = () => {
  return {
    type: 'function' as const,
    function: {
      name: 'create_wireframe',
      description: `Create low-fidelity structural layouts for early-stage design exploration.

PURPOSE: Generate simple, grayscale layout sketches that focus on structure, hierarchy, and information architecture without visual styling. These are exploration tools for understanding layout before committing to visual design.

⚠️ CRITICAL - MULTIPLE SCREENS FOR FLOWS/WORKFLOWS:
This tool creates ONE screen per call. You MUST call this tool MULTIPLE TIMES when:
- Task mentions "user workflow", "user flow", "user journey", or "flow"
- Task lists multiple actions (e.g., "add items, track usage, generate orders" = 3 screens)
- Task uses commas/lists implying multiple steps or screens
- Task says "design screens for X, Y, and Z" (explicit multiple screens)

🧠 AI REASONING GUIDANCE:
Before calling this tool, analyze the task thoroughly:
1. "Does this task describe a user FLOW or JOURNEY?" → likely multiple screens
2. "Are there multiple ACTIONS or STEPS mentioned?" → one screen per action
3. "Is this a complete APP or just one PAGE/FEATURE?" → apps need multiple screens
4. "What screens would a real user need to complete this entire task?"

Then generate the APPROPRIATE number of screens. Single page tasks = 1 screen. Full app flows = multiple screens.

HOW TO DETECT MULTI-SCREEN TASKS:
✅ "Design user workflows for add inventory, track usage, and generate orders" → 3 screens
✅ "Create wireframes for login, dashboard, and settings" → 3 screens  
✅ "Design the checkout flow" → at least 3 screens (cart, payment, confirmation)
✅ "User journey from discovery to purchase" → 4+ screens

Example execution for "Design user workflows for add inventory, track usage, generate orders":
1. pageName: "Add Inventory Item", components: ["form header", "item name input", "quantity input", "supplier dropdown", "save button"]
2. pageName: "Track Usage", components: ["usage dashboard", "item list", "consumption chart", "date filter"]  
3. pageName: "Generate Orders", components: ["order form", "supplier list", "item quantities", "submit order button"]

USE THIS TOOL WHEN:
- The goal is to explore layout options and information hierarchy
- The task explicitly requests "wireframe" or "low-fidelity" mockups
- Early-stage design exploration before visual treatment
- Focusing on structure, placement, and flow rather than aesthetics
- Creating quick iterations to test different layout approaches
- The context suggests structural exploration is the primary need

OUTPUT CHARACTERISTICS:
- Simple, grayscale representation
- Focus on layout structure and component placement
- Minimal visual styling (no colors, shadows, or polish)
- Quick to create and iterate
- Suitable for internal team discussion and early feedback

NOT FOR:
- Production-ready visual designs (use create_ui_design instead)
- Client-facing mockups requiring visual polish
- Tasks requesting "high-fidelity" or "polished" designs
- When visual aesthetics and styling are the primary concern

DEVICE TYPE SELECTION:
- The system will AUTO-DETECT the correct device from project settings
- If project is "mobile_app" → mobile wireframe (375x812)
- If project is "web_app" or "website" → desktop wireframe (1440x1024)
- You can still specify deviceType, but project settings take priority

Use this tool when:
- Task explicitly requires wireframe/mockup creation
- Designing a new page or screen layout
- Stakeholders need to see UI structure
- Prototyping user flows visually

DO NOT use for:
- Research tasks (use web_search instead)
- Data analysis or documentation`,
      parameters: {
        type: 'object' as const,
        properties: {
          pageName: {
            type: 'string' as const,
            minLength: 1,
            description: 'Name of the page/screen (e.g., "Login Page", "Dashboard", "Product Listing")',
          },
          deviceType: {
            type: 'string' as const,
            enum: ['mobile', 'desktop', 'tablet'],
            description: 'Target device for the wireframe',
          },
          components: {
            type: 'array' as const,
            items: { type: 'object' as const },
            description: 'List of UI component objects. Each must have "type" and "label". Supported types (18): header, navigation, button, text-block, form-input, image-placeholder, card, card-grid, list, search, hero, footer, tab-bar, toggle, dropdown, avatar, divider, modal. Example: [{ type: "header", label: "App Header" }, { type: "form-input", label: "Email" }, { type: "button", label: "Submit" }]',
          },
          layoutDescription: {
            type: 'string' as const,
            minLength: 3,
            description: 'Layout hint keyword for the page structure. Use one of: "single-column", "two-column", "sidebar-left", "sidebar-right", or "stacked". The frontend renders wireframes deterministically from component data.',
          },
          variationLabel: {
            type: 'string' as const,
            description: 'Variation label for design options (e.g., "Option A: Question-first", "Option B: Visual-first", "Option C: Hybrid"). Use empty string "" for single wireframes, provide label for multiple variations.',
          },
        },
        required: ['pageName', 'deviceType', 'components', 'layoutDescription', 'variationLabel'],
        additionalProperties: false,
      },
    },
  };
};


export const executeCreateWireframeTool = async (args: {
  pageName: string;
  deviceType: 'mobile' | 'desktop' | 'tablet';
  components: string[];
  layoutDescription: string;
  variationLabel: string;
  task: any;
  agent: any;
  
  // 🎯 Workflow Context (injected by ToolExecutionService)
  _workflowContext?: {
    taskId?: string;
    taskTitle?: string;
    taskDescription?: string;
    projectId?: string;
    projectName?: string;
    workspaceId?: string;
    workspaceName?: string;
    agentRole?: string;
  };
}): Promise<string | { svg: string; data: Record<string, any> }> => {

  const { pageName, components, layoutDescription, variationLabel, task, agent } = args;
  
  // ✅ FIX: Auto-detect device type from project settings using centralized utility
  const deviceType = PlatformContext.resolveDeviceType(task, args.deviceType);

  logger.info('🎨 Agent creating wireframe', {
    agentId: agent.id,
    agentName: agent.name,
    taskId: task.id,
    pageName,
    deviceType,
  });

  try {
    const startTime = Date.now();

    // ✅ Extract project context for better results
    const context = args._workflowContext as any;
    const projectContext = {
      projectName: context?.projectName,
      projectDescription: context?.taskDescription || context?.projectKnowledge?.goals?.[0], 
      // Note: We'll use the task description or project goal as a proxy if full description isn't available
    };

    // Generate SVG using OpenAI
    const { svg: svgContent, annotations } = await WireframeService.generateSVG({
      pageName,
      deviceType,
      components,
      layoutDescription,
      projectContext, // 👈 Passing context
    });

    const generationTime = Date.now() - startTime;

    // Determine dimensions for metadata
    const dimensions =
      deviceType === 'mobile'
        ? { width: 375, height: 812 }
        : deviceType === 'tablet'
        ? { width: 768, height: 1024 }
        : { width: 1440, height: 1024 };

    // 🧪 TEST MODE: Skip database save if _testMode flag is present
    const isTestMode = (args as any)._testMode === true || 
                        task.id === '00000000-0000-0000-0000-000000000001';
    
    if (isTestMode) {
      logger.info('🧪 Test Mode: Skipping database save for wireframe', {
        pageName,
        deviceType,
        generationTime,
        annotationsCount: annotations?.length || 0
      });

      // Return dual-format wireframe data without saving to database
      return {
        svg: svgContent,
        data: {
          pageName: variationLabel ? `${variationLabel}: ${pageName}` : pageName,
          deviceType,
          components,
          annotations: annotations || [],
          testMode: true,
          dimensions,
          layoutDescription,
          generationTime,
        },
      };
    }

    // Save to database (production mode only)
    const wireframe = await WireframeService.save({
      task,
      agent,
      content: svgContent,
      metadata: {
        pageName: variationLabel ? `${variationLabel}: ${pageName}` : pageName,
        deviceType,
        components,
        layoutDescription,
        dimensions,
        generationTime,
        variationLabel,
        annotations, // ✅ Save annotations to metadata
      },
      workspaceId: args._workflowContext?.workspaceId || task.project?.workspace?.id || agent.workspace?.id,
    });

    logger.info('✅ Wireframe created successfully', {
      wireframeId: wireframe.id,
      pageName,
      deviceType,
      generationTime,
    });

    // Emit WebSocket event to notify frontend
    emitToWorkspace(task.project?.workspace?.id || agent.workspace.id, 'wireframe_created', {
      wireframeId: wireframe.id,
      taskId: task.id,
      agentId: agent.id,
      agentName: agent.name,
      pageName,
      deviceType,
      createdAt: wireframe.createdAt,
    });

    // Return dual-format: SVG + structured data for chat pipeline
    return {
      svg: svgContent,
      data: {
        pageName: variationLabel ? `${variationLabel}: ${pageName}` : pageName,
        deviceType,
        components,
        annotations: annotations || [],
        wireframeId: wireframe.id,
        dimensions,
        generationTime,
      },
    };

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    logger.error('❌ Failed to create wireframe', {
      agentId: agent.id,
      taskId: task.id,
      pageName,
      error: errorMessage,
    });

    return `❌ Failed to create wireframe: ${errorMessage}

Please try again with a clearer layout description or fewer components.`;
  }
};

