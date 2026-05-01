import { DesignGeneratorService, DesignStyle, GenerateDesignParams } from '../services/DesignGeneratorService';
import { logger } from '../config/logger';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { PlatformContext } from '../utils/PlatformContext';

/**
 * UI Design Generation Tool for AI Agents
 * 
 * This is a SEPARATE tool from wireframes.
 * - Wireframes: Low-fidelity, sketch-style, grayscale → for layout exploration
 * - UI Designs: High-fidelity, polished, colorful → for visual design
 * 
 * Creates production-ready SVG designs that can be copied to Figma.
 */
export const createDesignTool = () => {
  return {
    type: 'function' as const,
    function: {
      name: 'create_ui_design',
      description: `Create production-ready, high-fidelity user interface designs with full visual polish.

PURPOSE: Generate polished, visually complete UI designs that look like final products - with colors, typography, shadows, icons, and modern aesthetics. These are designs you could show to stakeholders or hand off to developers.

IMPORTANT - MULTIPLE SCREENS:
⚠️ This tool creates ONE screen per call. If a task requires multiple screens (e.g., "Design login, dashboard, and profile screens"), you MUST call this tool MULTIPLE TIMES - once for each screen. Each call creates a separate design deliverable.

Example for multiple screens:
- Task: "Design login, dashboard, and settings screens"
- Action: Call create_ui_design THREE times:
  1. screenName: "Login Screen", screenType: "auth"
  2. screenName: "Dashboard", screenType: "dashboard"  
  3. screenName: "Settings", screenType: "settings"

USE THIS TOOL WHEN:
- The goal is to create a visually polished, production-ready design
- The deliverable needs to show how the interface will actually look (colors, styling, visual hierarchy)
- Creating designs for stakeholder presentation or client review
- Building design system components with full visual treatment
- The task implies a need for visual design quality beyond basic structure
- The context suggests a need for aesthetic polish, not just layout

OUTPUT CHARACTERISTICS:
- Full color palette with gradients, shadows, and visual depth
- Typography hierarchy with proper font weights and sizes
- Modern UI elements (buttons, cards, inputs) with realistic styling
- Professional appearance suitable for client presentation
- Ready for development handoff or Figma import

OUTPUT FORMATS:
- svg (default): High-fidelity SVG that can be copied to Figma
- html: Deployable HTML/CSS page with working interactivity

For production-ready deployable code, use outputFormat: "html".

NOT FOR:
- Early-stage layout exploration (use create_wireframe instead)
- Simple structural mockups without visual treatment
- Tasks explicitly requesting "wireframe" or "low-fidelity"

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
        type: 'object' as const,
        properties: {
          screenName: {
            type: 'string' as const,
            minLength: 1,
            description: 'Name of the screen (e.g., "Home Page", "User Dashboard", "Product Detail")',
          },
          screenType: {
            type: 'string' as const,
            enum: ['landing', 'dashboard', 'form', 'list', 'detail', 'settings', 'onboarding', 'checkout', 'profile', 'auth'],
            description: 'Type of screen to optimize layout patterns',
          },
          deviceType: {
            type: 'string' as const,
            enum: ['mobile', 'desktop', 'tablet'],
            description: 'Target device for the design',
          },
          style: {
            type: 'string' as const,
            enum: ['minimal', 'bold', 'playful', 'corporate', 'luxury', 'startup', 'healthcare', 'fintech', 'ecommerce', 'saas'],
            description: 'Visual style preset for the design',
          },
          components: {
            type: 'array' as const,
            items: { type: 'string' as const },
            description: 'List of UI components to include (e.g., ["hero section", "feature cards", "pricing table", "testimonials", "CTA button"])',
          },
          description: {
            type: 'string' as const,
            minLength: 20,
            description: 'Detailed description of the screen purpose, content, and user goals',
          },
          primaryColor: {
            type: 'string' as const,
            description: 'Brand primary color in hex format (e.g., "#6366F1"). Use empty string "" to use style preset default colors.',
          },
          darkMode: {
            type: 'boolean' as const,
            description: 'Whether to generate dark mode version. Use false for light mode.',
          },
          outputFormat: {
            type: 'string' as const,
            enum: ['svg', 'html'],
            description: 'Output format: "svg" for Figma import, "html" for deployable webpage with working CSS and interactivity. Default: svg',
          },
        },
        required: ['screenName', 'screenType', 'deviceType', 'style', 'components', 'description', 'primaryColor', 'darkMode', 'outputFormat'],
        additionalProperties: false,
      },
    },
  };
};

/**
 * Determine device type from project settings
 */


/**
 * Execute the create_ui_design tool
 */
export const executeCreateDesignTool = async (args: {
  screenName: string;
  screenType: 'landing' | 'dashboard' | 'form' | 'list' | 'detail' | 'settings' | 'onboarding' | 'checkout' | 'profile' | 'auth';
  deviceType: 'mobile' | 'desktop' | 'tablet';
  style: DesignStyle;
  components: string[];
  description: string;
  primaryColor?: string;
  darkMode?: boolean;
  outputFormat?: 'svg' | 'html';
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
}): Promise<any> => {  // 🚀 Changed to any to support both string and object returns (test mode)

  const { screenName, screenType, style, components, description, primaryColor, darkMode, task, agent, outputFormat } = args;
  
  // Auto-detect device type from project
  const deviceType = PlatformContext.resolveDeviceType(task, args.deviceType);

  logger.info('🎨 AI Agent creating UI design', {
    agentId: agent.id,
    agentName: agent.name,
    taskId: task.id,
    screenName,
    screenType,
    style,
    deviceType,
    darkMode,
    outputFormat: outputFormat || 'svg',
  });

  try {
    const startTime = Date.now();

    // Generate the design with cost tracking context and COMPREHENSIVE project context
    const params: GenerateDesignParams = {
      screenName,
      screenType,
      deviceType,
      style,
      components,
      description,
      brandColors: primaryColor ? { primary: primaryColor } : undefined,
      darkMode,
      outputFormat: outputFormat || 'svg',
      // ✅ COMPREHENSIVE Project Context - ALL project details for AI understanding
      projectContext: task.project ? {
        // Basic Info
        name: task.project.name,
        description: task.project.description || undefined,
        status: task.project.status || undefined,
        deadline: task.project.deadline || undefined,
        
        // Project Type & Industry
        projectType: task.project.projectType || undefined,
        industry: task.project.industry || undefined,
        websiteUrl: task.project.websiteUrl || undefined,
        appName: task.project.appName || undefined,
        
        // Target Audience
        targetAudience: task.project.targetAudience || undefined,
        
        // Goals & Objectives
        goals: task.project.goals || undefined,
        
        // Technical Context
        technicalContext: task.project.technicalContext || undefined,
        
        // Competitors & References
        competitorsAndReferences: task.project.competitorsAndReferences || undefined,
        
        // Constraints & Requirements
        constraints: task.project.constraints || undefined,
        
        // Research Phase
        researchNeeds: task.project.researchNeeds || undefined,
        
        // Design Requirements (includes brandGuidelines)
        designRequirements: task.project.designRequirements || undefined,
        
        // Project Stage
        stage: task.project.stage || undefined,
        
        // AI Context
        aiContext: task.project.aiContext || undefined,
      } : undefined,
      // Cost tracking context
      workspaceId: task.project?.workspace?.id || agent.workspace?.id,
      agentId: agent.id,
      taskId: task.id,
      userId: task.project?.workspace?.owner?.id,
    };

    const svgContent = await DesignGeneratorService.generateDesign(params);
    const generationTime = Date.now() - startTime;

    // Get dimensions for metadata
    const dimensions = {
      mobile: { width: 390, height: 844 },
      tablet: { width: 834, height: 1194 },
      desktop: { width: 1440, height: 900 },
    }[deviceType];

    // 🧪 TEST MODE: Skip database save if mock task UUID is used
    const isTestMode = task.id === '00000000-0000-0000-0000-000000000001';
    
    if (isTestMode) {
      logger.info('🧪 Test Mode: Skipping database save for UI design', {
        screenName,
        style,
        generationTime,
      });
      
      // Return design data without saving to database
      return {
        type: 'ui_design',
        testMode: true,
        screenName,
        screenType,
        deviceType,
        dimensions,
        style,
        components,
        description,
        darkMode: darkMode || false,
        generationTime,
        svgContent,
        message: `✅ UI Design generated successfully (Test Mode - not saved to database)`,
      };
    }

    // Save to database (production mode only)
    const design = await DesignGeneratorService.save({
      task,
      agent,
      content: svgContent,
      metadata: {
        screenName,
        screenType,
        deviceType,
        style,
        components,
        description,
        dimensions,
        generationTime,
        darkMode: darkMode || false,
        primaryColor,
      },
    });

    logger.info('✅ UI Design created successfully', {
      designId: design.id,
      screenName,
      style,
      generationTime,
    });

    // Emit WebSocket event
    emitToWorkspace(task.project?.workspace?.id || agent.workspace.id, 'design_created', {
      designId: design.id,
      taskId: task.id,
      agentId: agent.id,
      agentName: agent.name,
      screenName,
      screenType,
      style,
      deviceType,
      createdAt: design.createdAt,
    });

    return `✅ UI Design created successfully!

🎨 Design Details:
📱 Screen: ${screenName}
🎯 Type: ${screenType}
📐 Device: ${deviceType} (${dimensions.width}x${dimensions.height}px)
🎭 Style: ${style}
${darkMode ? '🌙 Mode: Dark\n' : ''}🧩 Components: ${components.join(', ')}
⏱️ Generation time: ${(generationTime / 1000).toFixed(2)}s
🆔 Design ID: ${design.id}

📋 How to use:
1. Copy the SVG from the design viewer
2. Paste directly into Figma (Cmd/Ctrl + V)
3. All elements become editable Figma layers
4. Adjust colors, typography, and spacing as needed

The high-fidelity design is ready for review and can be exported to Figma for further refinement.`;


  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    logger.error('❌ Failed to create UI design', {
      agentId: agent.id,
      taskId: task.id,
      screenName,
      style,
      error: errorMessage,
    });

    return `❌ Failed to create UI design: ${errorMessage}

Please try:
1. Simplify the component list
2. Use a clearer description
3. Try a different style preset`;
  }
};

/**
 * Get available design styles for UI display
 */
export const getDesignStyles = () => DesignGeneratorService.getAvailableStyles();

