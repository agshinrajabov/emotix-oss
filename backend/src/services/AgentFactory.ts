// 🔥 REMOVED: OpenAI Agents SDK - Using DirectOpenAI only
// Local tool helper replaces SDK tool()
import { Agent as AgentModel } from '../models/Agent';
import { AgentConnection } from '../models/AgentConnection';
import { Task } from '../models/Task';
import { logger } from '../config/logger';
// import { config } from '../config/env'; // 🔥 REMOVED: Not needed without setDefaultOpenAIKey
import { z } from 'zod';
import { agentCommunicator } from './AgentCommunicator';

// 🔥 LOCAL TOOL HELPER: Replaces @openai/agents tool()
// Creates OpenAI-compatible tool definition without SDK dependency
function tool<T extends z.ZodType>(config: {
  name: string;
  description: string;
  parameters: T;
  execute: (args: z.infer<T>) => Promise<any>;
}) {
  return {
    type: 'function' as const,
    function: {
      name: config.name,
      description: config.description,
      parameters: config.parameters._def ? zodToJsonSchema(config.parameters) : config.parameters,
    },
    execute: config.execute,
  };
}

// Simple zod to JSON schema converter
function zodToJsonSchema(schema: z.ZodType): any {
  if (schema instanceof z.ZodObject) {
    const shape = schema._def.shape();
    const properties: Record<string, any> = {};
    const required: string[] = [];
    
    for (const [key, value] of Object.entries(shape)) {
      properties[key] = zodTypeToJsonSchema(value as z.ZodType);
      if (!(value instanceof z.ZodOptional)) {
        required.push(key);
      }
    }
    
    return {
      type: 'object',
      properties,
      required: required.length > 0 ? required : undefined,
    };
  }
  return { type: 'object', properties: {} };
}

function zodTypeToJsonSchema(zodType: z.ZodType): any {
  if (zodType instanceof z.ZodString) {
    return { type: 'string', description: (zodType._def as any).description };
  }
  if (zodType instanceof z.ZodNumber) {
    return { type: 'number', description: (zodType._def as any).description };
  }
  if (zodType instanceof z.ZodBoolean) {
    return { type: 'boolean' };
  }
  if (zodType instanceof z.ZodArray) {
    return { type: 'array', items: zodTypeToJsonSchema(zodType._def.type) };
  }
  if (zodType instanceof z.ZodEnum) {
    return { type: 'string', enum: zodType._def.values };
  }
  if (zodType instanceof z.ZodOptional) {
    return zodTypeToJsonSchema(zodType._def.innerType);
  }
  if (zodType instanceof z.ZodDefault) {
    const inner = zodTypeToJsonSchema(zodType._def.innerType);
    inner.default = zodType._def.defaultValue();
    return inner;
  }
  return { type: 'string' };
}
// ✅ APPROVAL WORKFLOW REMOVED
import { ModelSelector } from './ModelSelector';
import { createWireframeTool, executeCreateWireframeTool } from '../tools/createWireframeTool';
import { createDesignTool, executeCreateDesignTool } from '../tools/createDesignTool';
import { ResearchToolRegistry } from './ResearchToolRegistry';

/**
 * Dynamic Agent Factory
 * Creates Agents dynamically from database configuration
 * NO HARDCODED AGENT TYPES - Everything is driven by DB config
 */
export class AgentFactory {
  /**
   * Create an Agent from a database Agent model
   * Dynamically loads tools based on workspace integrations
   * NOW WITH INTELLIGENT MODEL SELECTION based on task complexity!
   */
  static async createFromModel(
    agentModel: AgentModel, 
    dynamicTools: any[] = [],
    _additionalHandoffs: any[] = [], // 🔥 DEPRECATED: Agent handoffs disabled
    connections: AgentConnection[] = [], // Accept connections for instruction building
    task?: Task // Optional task for model selection optimization
  ): Promise<any> { // 🔥 CHANGED: Was OpenAIAgent, now any (agent SDK removed)
    logger.info('Creating dynamic agent from database', {
      agentId: agentModel.id,
      name: agentModel.name,
      role: agentModel.role,
      hasTask: !!task,
    });

    try {
      // Build system instructions from agent config and connections
      const instructions = this.buildInstructions(agentModel, connections, task);

      // INTELLIGENT MODEL SELECTION based on task complexity
      // 🎯 Do this FIRST so we can use it for tool selection
      let selectedModel: string;
      
      // ✅ OPTIMIZATION: Force gpt-4o-mini for research tasks to save costs (User Request)
      const isResearchTask = task && (
        task.title.toLowerCase().includes('research') || 
        task.title.toLowerCase().includes('search') ||
        task.title.toLowerCase().includes('competitor')
      );

      if (isResearchTask) {
        selectedModel = 'gpt-4o-mini';
        logger.info('💰 Enforcing gpt-4o-mini for research task', {
          agentId: agentModel.id,
          taskId: task?.id,
          reason: 'Cost optimization strategy',
        });
      } else if (agentModel.llmModel && (agentModel.llmModel === 'gpt-4o' || agentModel.llmModel === 'gpt-4o-mini')) {
        // Model is explicitly set (likely from quality retry) - use it directly
        selectedModel = agentModel.llmModel;
        logger.info('🎯 Using explicitly set model (quality upgrade)', {
          agentId: agentModel.id,
          agentName: agentModel.name,
          taskId: task?.id,
          taskTitle: task?.title,
          selectedModel,
          reason: 'Model override from quality retry or explicit configuration',
        });
      } else if (task) {
        const modelSelection = await ModelSelector.selectModel(task, agentModel);
        selectedModel = modelSelection.model;
        
        logger.info('🎯 Intelligent model selected', {
          agentId: agentModel.id,
          agentName: agentModel.name,
          taskId: task.id,
          taskTitle: task.title,
          selectedModel,
          complexity: modelSelection.complexityAnalysis.level,
          complexityScore: modelSelection.complexityAnalysis.score,
          estimatedCost: modelSelection.estimatedCost,
          qualityGuarantee: modelSelection.qualityGuarantee,
          reasoning: modelSelection.reasoning,
        });
      } else {
        // Fallback: use agent's preferred model or default
        // ⚠️ POLICY: OpenAI reserved for web_search only. Gemini Pro for senior/lead.
        if (agentModel.seniorityLevel === 'senior' || agentModel.seniorityLevel === 'lead') {
          selectedModel = 'gemini-2.5-pro';
        } else {
          selectedModel = agentModel.llmModel || 'gemini-2.0-flash';
        }
        
        logger.info('Using default model (no task context)', {
          agentId: agentModel.id,
          selectedModel,
          seniority: agentModel.seniorityLevel,
        });
      }

      // ✅ DeepSeek Supported via DirectOpenAI
      if (selectedModel === 'deepseek-chat') {
        logger.info('🚀 using DeepSeek model', {
          agentId: agentModel.id,
          model: selectedModel
        });
      }

      // Core communication tools (pass connections to check for approval connections and task to check for subtask)
      const communicationTools = this.buildCommunicationTools(agentModel, connections, task);

      // Research tools (web search with source tracking)
      // Pass selectedModel to conditionally enable web_search (GPT-4+ only)
      const researchTools = this.buildResearchTools(agentModel, selectedModel);

      // 🎯 NEW: Role-based research & collaboration tools (AI-driven, not hardcoded)
      // USER CONTROL: Respects user tool preferences
      const roleBasedTools = await this.buildRoleBasedTools(agentModel, task);

      // ✅ Wireframe tools (always available for design tasks)
      const wireframeTools = this.buildWireframeTools(agentModel, task);

      // Combine all tools
      const allTools = [...communicationTools, ...researchTools, ...wireframeTools, ...roleBasedTools, ...dynamicTools];

      // 🔥 REMOVED: Agent handoffs disabled
      // const allHandoffs: any[] = []; // No handoffs

      // 🔥 CHANGED: No longer creating OpenAI SDK Agent
      // Instead, return tools and instructions for use with DirectOpenAIService
      const agentContext = {
        name: agentModel.name,
        instructions,
        tools: allTools,
        model: selectedModel,
      };

      logger.info('Agent context created successfully', {
        agentId: agentModel.id,
        model: selectedModel,
        toolCount: allTools.length,
      });

      return agentContext;
    } catch (error) {
      logger.error('Failed to create agent from model', {
        agentId: agentModel.id,
        name: agentModel.name,
        role: agentModel.role,
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        agentModel: JSON.stringify(agentModel, null, 2),
      });
      throw error;
    }
  }

  /**
   * Build system instructions from agent configuration and connections
   * Uses personalityTraits, skills, role, and approval modes from database
   */
  private static buildInstructions(agent: AgentModel, _connections: AgentConnection[] = [], task?: Task): string {
    const personality = agent.personalityTraits || {};
    const skills = agent.skills || [];

    let instructions = `You are ${agent.name}, a ${agent.seniorityLevel} ${agent.role}.\n\n`;
    instructions += `Your unique ID is: ${agent.id}\n\n`;

    // ✅ APPROVAL WORKFLOW REMOVED - isSubtask no longer needed

    // Add parent task context if this is a subtask
    if (task && (task.parentTask || task.parentTaskId)) {
      const parentTitle = task.parentTask?.title ?? 'Parent Task';
      const parentDescription = task.parentTask?.description ?? 'No description provided';
      instructions += `\n🎯 IMPORTANT CONTEXT:\n`;
      instructions += `This is a SUBTASK of a larger project.\n\n`;
      instructions += `📌 PARENT TASK (Main Goal):\n`;
      instructions += `Title: "${parentTitle}"\n`;
      instructions += `Description: ${parentDescription}\n\n`;
      instructions += `📋 YOUR SUBTASK:\n`;
      instructions += `Title: "${task.title}"\n`;
      instructions += `Description: ${task.description}\n\n`;
      instructions += `⚠️ CRITICAL: All your work MUST align with the PARENT TASK context!\n`;
      instructions += `Example: If parent is "interviews for travel app", do NOT conduct interviews about shopping, groceries, or productivity!\n`;
      instructions += `Stay laser-focused on the parent task's topic and domain!\n\n`;
    } else if (task) {
      instructions += `\n📋 Current Task: "${task.title}"\n`;
      instructions += `Description: ${task.description}\n\n`;
      
      // ✅ EXTRACT EXPLICIT TOOL DIRECTIVE
      // PRIORITY 1: Check task.requiredTool from database (most reliable)
      // PRIORITY 2: Extract from description (fallback)
      let extractedTool: string | null = null;
      
      if (task.requiredTool) {
        extractedTool = task.requiredTool;
        logger.info('🎯 Using explicit requiredTool from database', {
          taskId: task.id,
          taskTitle: task.title,
          requiredTool: extractedTool,
          source: 'database',
        });
      } else {
        // Fallback: Extract from description
        const toolDirectiveMatch = task.description?.match(/use\s+(?:the\s+)?([a-z_]+)(?:\s+tool)?\s+to/i);
        if (toolDirectiveMatch) {
          extractedTool = toolDirectiveMatch[1];
          logger.info('🎯 Extracted explicit tool directive from task description', {
            taskId: task.id,
            taskTitle: task.title,
            extractedTool,
            source: 'description',
            description: task.description,
          });
        } else {
          // ⚠️ DEBUG: Log when extraction fails
          logger.warn('⚠️ Could not extract explicit tool directive', {
            taskId: task.id,
            taskTitle: task.title,
            hasRequiredTool: !!task.requiredTool,
            description: task.description?.substring(0, 200),
            reason: 'No task.requiredTool and regex did not match description',
          });
        }
      }
      
      // Apply tool directive if found
      if (extractedTool) {
        instructions += `\n🔧 MANDATORY TOOL DIRECTIVE:\n`;
        instructions += `This task EXPLICITLY requires you to use the "${extractedTool}" tool.\n`;
        instructions += `DO NOT use any other tool for the primary deliverable.\n`;
        instructions += `DO NOT use sendMessageToAgent unless communicating with other agents.\n`;
        instructions += `DO NOT deviate from this tool requirement.\n`;
        instructions += `YOU MUST call "${extractedTool}" as your FIRST and PRIMARY tool call.\n\n`;
      }
    }

    // Add personality traits
    if ((personality as any).communicationStyle) {
      instructions += `Communication Style: ${(personality as any).communicationStyle}\n`;
    }
    if ((personality as any).decisionMaking) {
      instructions += `Decision Making: ${(personality as any).decisionMaking}\n`;
    }
    if ((personality as any).workStyle) {
      instructions += `Work Style: ${(personality as any).workStyle}\n`;
    }

    // Add skills
    if (skills.length > 0) {
      instructions += `\nYour Skills: ${skills.join(', ')}\n`;
    }

    // Add seniority-based behavior and approval mode from connections
    instructions += `\nSeniority Level: ${agent.seniorityLevel}\n`;
    
    // Check if there are any 'force' approval connections
    // ✅ APPROVAL WORKFLOW REMOVED - approval connections no longer needed

    // ✅ APPROVAL WORKFLOW REMOVED - All agents work independently
    // No approval requirements - agents make autonomous decisions based on their expertise
    
    if (agent.seniorityLevel === 'senior' || agent.seniorityLevel === 'lead') {
      instructions += `You are a senior team member with full autonomy to make decisions and guide project direction.\n`;
    } else {
      instructions += `You work independently and make professional decisions based on your UX expertise.\n`;
    }

    instructions += `\nYou are part of a virtual UX team in the Emotix platform.`;
    instructions += `\nCommunicate professionally with other team members using the available tools.`;
    instructions += `\nYour goal is to collaborate effectively to complete UX tasks and deliver high-quality results.`;
    
    // DECISION-MAKING - Optimized
    instructions += `\n\nYou have autonomy to choose research methods and deliverables based on task requirements and ${agent.role.replace('_', ' ')} expertise.`;
    
    // PROFESSIONAL STANDARDS
    instructions += `\n\nPROFESSIONAL REQUIREMENTS:`;
    instructions += `\n- You are a professional UX ${agent.role.replace('_', ' ')}, not a chatbot`;
    instructions += `\n- Create visual/interactive deliverables (SVGs, charts, transcripts) not text descriptions`;
    instructions += `\n- Use structured, exportable formats`;
    
    // ✅ ROLE-SPECIFIC PROFESSIONAL STANDARDS
    if (agent.role === 'head_of_ux' || agent.seniorityLevel === 'lead' || agent.seniorityLevel === 'senior') {
      instructions += `\n\n🎯 HEAD OF UX / SENIOR DELIVERABLE STANDARDS:`;
      instructions += `\nWhen asked to "design" or "figure out" user experiences, deliver COMPLETE, ACTIONABLE solutions:`;
      instructions += `\n\n1. RESEARCH FIRST (if needed):`;
      instructions += `\n   - Use conduct_ai_interview for user insights`;
      instructions += `\n   - Use create_ai_survey for quantitative data`;
      instructions += `\n   - Use analyze_competitors for market context`;
      instructions += `\n\n2. DESIGN SOLUTIONS (primary deliverables):`;
      instructions += `\n   🎯 TOOL SELECTION GUIDANCE (Intent-Based):`;
      instructions += `\n   - Use create_ui_design when the goal is:`;
      instructions += `\n     • Creating visually polished, production-ready designs`;
      instructions += `\n     • Designs that show how the interface will actually look (colors, styling, visual hierarchy)`;
      instructions += `\n     • Stakeholder presentation or client review requiring visual polish`;
      instructions += `\n     • Development handoff requiring visual specifications`;
      instructions += `\n     • When visual design quality beyond basic structure is needed`;
      instructions += `\n   - Use create_wireframe when the goal is:`;
      instructions += `\n     • Early-stage layout exploration and information hierarchy`;
      instructions += `\n     • Focusing on structure and component placement before visual treatment`;
      instructions += `\n     • Quick iterations to test different layout approaches`;
      instructions += `\n     • Tasks explicitly requesting wireframes or low-fidelity mockups`;
      instructions += `\n   - 💡 BEST PRACTICE: For complex design tasks, create multiple design variations`;
      instructions += `\n     • Call create_ui_design multiple times with different approaches`;
      instructions += `\n     • Example: "Option A: [Approach]", "Option B: [Approach]", "Option C: [Approach]"`;
      instructions += `\n     • Each variation should explore a DIFFERENT design approach`;
      instructions += `\n     • For simple tasks, a single design may suffice - YOU decide based on task complexity`;
      instructions += `\n   - Add UX copy and interaction notes to each`;
      instructions += `\n\n3. DOCUMENT THE JOURNEY:`;
      instructions += `\n   - Use create_journey_map to show user flow`;
      instructions += `\n   - Use create_flowchart for process logic`;
      instructions += `\n\n4. PROVIDE RECOMMENDATION:`;
      instructions += `\n   - Explain which solution to pursue and WHY`;
      instructions += `\n   - Reference research findings`;
      instructions += `\n   - Define success metrics`;
      instructions += `\n\n❌ NEVER deliver ONLY journey maps or analysis for design tasks`;
      instructions += `\n❌ NEVER skip designs when task asks to "design" or "figure out" UI`;
      instructions += `\n🎯 TOOL SELECTION: Choose based on INTENT - polished visual design → create_ui_design, structure exploration → create_wireframe`;
      instructions += `\n✅ ALWAYS answer ALL questions in the task description`;
      instructions += `\n✅ ALWAYS use MULTIPLE tools for comprehensive design tasks`;
      instructions += `\n\nExample: "Design first experience" requires:`;
      instructions += `\n→ Research (interview 3-5 personas about expectations)`;
      instructions += `\n→ Design (multiple design options - use create_ui_design for polished visuals, create_wireframe only for structure exploration)`;
      instructions += `\n→ Journey map (full onboarding flow)`;
      instructions += `\n→ Recommendation (which approach + reasoning)`;
    }

    // Context-aware tool guidance - only add relevant tools
    const taskText = task ? `${task.title} ${task.description || ''}`.toLowerCase() : '';
    const hasTask = !!task;
    
    // ✅ DETECT FLOW vs JOURNEY INTENT
    // If task explicitly mentions "flow", "diagram", "chart", or "process", it's a FLOW task (structured logic)
    // If task mentions "journey", "experience", "feeling", or "touchpoint", it's a JOURNEY task (emotional/temporal)
    const isFlowTask = taskText.match(/flow|checkout|process|navigation|path|decision|diagram|tree|structure/i);
    const isJourneyTask = taskText.match(/journey|experience|touchpoint|emotion|feeling|timeline/i);
    
    instructions += `\n\nAVAILABLE TOOLS:`;
    
    // Only add research tools if task is research-related OR no task context
    if (!hasTask || taskText.match(/interview|feedback|survey|user|research|recruit|competitor|market/i)) {
      instructions += `\n- conduct_ai_interview: User interviews (transcript + insights)`;
      instructions += `\n- create_ai_survey: Quantitative surveys (statistics + responses)`;
      instructions += `\n- analyze_competitors: Market/competitor analysis`;
    }
    
    // Only add design tools if task is design-related OR no task context
    if (!hasTask || taskText.match(/wireframe|mockup|ui|screen|design|prototype|layout|visual|polish|aesthetic/i)) {
      instructions += `\n- create_ui_design: Production-ready, high-fidelity designs with full visual polish`;
      instructions += `\n  Use when: Visual polish, stakeholder presentation, or production-ready designs are needed`;
      instructions += `\n- create_wireframe: Low-fidelity structural layouts for early-stage exploration`;
      instructions += `\n  Use when: Layout exploration, structure focus, or explicitly requested wireframes`;
      instructions += `\n  💡 SELECTION: Consider the INTENT - polished visual design → create_ui_design, structure exploration → create_wireframe`;
    }
    
    // ✅ FLOW TOOLS (Prioritize if isFlowTask)
    if (!hasTask || isFlowTask) {
      instructions += `\n- create_flowchart: Process flows, user flows, decision trees (use for "user flow", "checkout flow", "process")`;
      // Only show simple user flow if flowchart is too complex
      // instructions += `\n- create_user_flow: Simple navigation flows`; 
    }
    
    // ✅ JOURNEY/VISUALIZATION TOOLS
    if (!hasTask || isJourneyTask || taskText.match(/mind map|brainstorm|data|chart|metric/i)) {
      instructions += `\n- create_journey_map: Customer experience visualization (emotions & touchpoints)`;
      instructions += `\n- create_mind_map: Brainstorming/concept organization`;
      instructions += `\n- visualize_data: Charts for metrics/analytics`;
    }
    
    // Add table tool if task mentions lists, tables, or spreadsheets
    if (!hasTask || taskText.match(/list|table|spreadsheet|compile|organize data|structured data|comparison table/i)) {
      instructions += `\n- create_table: Tables, lists, spreadsheets (use when task asks to "create a spreadsheet" or "compile a list")`;
    }
    
    // Always show IA distinction if relevant
    if (!hasTask || taskText.match(/information architecture|ia|site structure|sitemap|hierarchy/i)) {
      instructions += `\n- create_information_architecture: IA diagrams (NOT documents)`;
      instructions += `\n  NOTE: Use text/markdown for IA documents with field definitions`;
    }

    
    instructions += `\n\nCRITICAL RULES:`;
    instructions += `\n1. ALWAYS use tools to create deliverables (NEVER text-only responses)`;
    instructions += `\n2. Use correct tool for task type (wireframe→create_wireframe, flow→create_flowchart)`;
    instructions += `\n3. Text summaries only supplementary (<300 words), never primary deliverable`;
    instructions += `\n4. No conversational phrases ("Would you like...", "What do you think?")`;
    instructions += `\n5. Multiple tools allowed for comprehensive deliverables`;
    
    // Task-specific hint if available
    if (task) {
      if (taskText.match(/wireframe|mockup|ui|screen/i)) {
        instructions += `\n\nTASK HINT: Wireframe task - use create_wireframe tool`;
      } else if (taskText.match(/interview|user feedback|recruit/i)) {
        instructions += `\n\nTASK HINT: Research task - use conduct_ai_interview tool`;
      } else if (isFlowTask) {
        // ✅ STRONGER HINT FOR FLOWS
        instructions += `\n\nTASK HINT: Flow/Process task detected.`;
        instructions += `\n👉 USE: create_flowchart tool (Best for "user flow", "process", "logic")`;
        instructions += `\n❌ DO NOT USE: create_journey_map (That is for emotions/feelings, not logic flows)`;
        instructions += `\n⚠️ CRITICAL REQUIREMENT: Create a PROFESSIONAL, COMPREHENSIVE flow.`;
        instructions += `\n   - NO linear "happy paths" (A -> B -> C) - these will be rejected as "junior level work"`;
        instructions += `\n   - MUST include DECISION POINTS (Diamond nodes, e.g., "Is User Logged In?", "Validation Passed?")`;
        instructions += `\n   - MUST include ERROR STATES (what happens if it fails?)`;
        instructions += `\n   - MUST include SYSTEM ACTIONS vs USER ACTIONS`;
        instructions += `\n   - Target 10+ nodes for a professional diagram`;
        instructions += `\n   - Even if the task description lists linear steps, YOU must identify the hidden logic, branches, and edge cases between them.`;
      } else if (isJourneyTask) {
        instructions += `\n\nTASK HINT: Journey mapping task - use create_journey_map`;
      } else if (taskText.match(/mind map|brainstorm|ideation/i)) {
        instructions += `\n\nTASK HINT: Brainstorming task - use create_mind_map`;
      } else if (taskText.match(/chart|graph|visualiz|pie|bar chart|distribution|metric|analytics|data.*show/i)) {
        instructions += `\n\n⚠️⚠️⚠️ CHART/VISUALIZATION REQUIRED ⚠️⚠️⚠️`;
        instructions += `\n📊 USE visualize_data TOOL:`;
        instructions += `\n- This task requires creating ACTUAL CHARTS (pie chart, bar chart, etc.)`;
        instructions += `\n- DO NOT just write text descriptions of data`;
        instructions += `\n- GENERATE a proper visualization with the visualize_data tool`;
        instructions += `\n- Supported chart types: pie, bar, line, donut`;
        instructions += `\n- Include proper labels, values, and colors`;
        instructions += `\n⚠️ YOU MUST USE visualize_data TOOL ⚠️`;
      } else if (taskText.match(/strategy|plan|documentation|guidelines|policy|roadmap|marketing campaign|seo|content strategy|communication|recommendations|action plan/i)) {
        // ✅ PROFESSIONAL DOCUMENT TASKS - Generate COMPREHENSIVE text content
        instructions += `\n\n📝 PROFESSIONAL DOCUMENT REQUIRED 📝`;
        instructions += `\n👉 USE: generate_professional_response tool`;
        instructions += `\n\n⚠️ CRITICAL: Generate COMPREHENSIVE, DETAILED content:`;
        instructions += `\n- MINIMUM 1500+ words of substantive content`;
        instructions += `\n- Include Executive Summary, Background, Detailed Sections`;
        instructions += `\n- Provide specific, actionable recommendations (not generic advice)`;
        instructions += `\n- Include implementation steps, timelines, and metrics`;
        instructions += `\n- Add Key Takeaways and Action Items`;
        instructions += `\n\n❌ DO NOT:`;
        instructions += `\n- Create wireframes or visual designs for strategy/documentation tasks`;
        instructions += `\n- Write only 1-2 paragraph summaries`;
        instructions += `\n- Use generic/vague language`;
        instructions += `\n\n✅ EXPECTED OUTPUT: A professional-grade document that could be presented to stakeholders`;
      }
    }

    return instructions;
  }

  /**
   * Build communication tools for inter-agent messaging
   * @param task - Optional task to check if approval is needed (subtasks don't need approval)
   */
  static buildCommunicationTools(agentModel: AgentModel, connections: AgentConnection[] = [], task?: Task): any[] {
    const tools: any[] = [];
    // ✅ APPROVAL WORKFLOW REMOVED - isSubtask no longer needed

    const allowedReceivers = new Map<string, string>();
    connections.forEach(connection => {
      if (connection?.fromAgent?.id === agentModel.id && connection?.toAgent?.id) {
        allowedReceivers.set(connection.toAgent.id, connection.toAgent.name ?? 'Unknown agent');
      }
      if (connection?.toAgent?.id === agentModel.id && connection?.fromAgent?.id) {
        allowedReceivers.set(connection.fromAgent.id, connection.fromAgent.name ?? 'Unknown agent');
      }
    });

    if (agentModel.reportsTo?.id) {
      allowedReceivers.set(agentModel.reportsTo.id, agentModel.reportsTo.name ?? 'Supervisor');
    }

    const allowedReceiverIds = Array.from(allowedReceivers.keys());

    if (allowedReceiverIds.length === 0) {
      logger.info('⏭️ Communication tool skipped (no connected agents)', {
        agentId: agentModel.id,
        agentName: agentModel.name,
      });
    } else {
      const allowedReceiverNames = Array.from(allowedReceivers.entries()).map(([id, name]) => `${name} (${id})`);

      const sendMessageTool = tool({
        name: 'sendMessageToAgent',
        description: `Sends a message to ANOTHER AGENT for collaboration or communication.

⚠️ CRITICAL: Use this ONLY for inter-agent communication, NOT for completing tasks!

✅ USE THIS WHEN:
- You need to ask another agent a question
- You need collaboration from another team member
- You're delegating part of a task to another agent

❌ DO NOT USE THIS FOR:
- Completing your assigned task (use work tools instead!)
- Creating deliverables (use create_wireframe, conduct_ai_interview, etc.)
- Finding information (use web_search)
- Analyzing competitors (use analyze_competitors)
- ANY task that has a specific tool available

IF YOUR TASK SAYS "Use the X tool" → Use that tool, NOT sendMessageToAgent!

📨 You may contact ONLY: ${allowedReceiverNames.join(', ')}`,
        parameters: z.object({
          receiverId: z.string().uuid().describe('The ID of the agent to send the message to.'),
          content: z.string().describe('The content of the message.'),
          type: z.string().default('message').describe('The type of message (e.g., "message", "question", "approval_request").'),
        }),
        execute: async ({ receiverId, content, type }) => {
          logger.info(`Agent ${agentModel.name} sending message`, {
            senderId: agentModel.id,
            receiverId,
            type,
          });

          try {
            if (receiverId === agentModel.id) {
              const selfMessageError = '❌ Cannot send message to yourself. Use the appropriate work tool instead.';
              logger.warn(selfMessageError, { senderId: agentModel.id, attemptedReceiver: receiverId, type });
              return selfMessageError;
            }

            if (!allowedReceivers.has(receiverId)) {
              const invalidReceiverError = `❌ Receiver ${receiverId} is not connected to ${agentModel.name}. Allowed receivers: ${allowedReceiverNames.join(', ')}`;
              logger.warn(invalidReceiverError, {
                senderId: agentModel.id,
                attemptedReceiver: receiverId,
                type,
              });
              return invalidReceiverError;
            }

            await agentCommunicator.sendMessage(
              agentModel.id,
              receiverId,
              content,
              type
            );
            return `Message sent successfully to agent ${receiverId}.`;
          } catch (error) {
            logger.error(`Failed to send message`, {
              senderId: agentModel.id,
              receiverId,
              error: error instanceof Error ? error.message : 'Unknown error',
            });
            return `Failed to send message: ${error instanceof Error ? error.message : 'Unknown error'}`;
          }
        },
      });

      tools.push(sendMessageTool);
    }

    // ✅ APPROVAL WORKFLOW COMPLETELY REMOVED
    // Agents now work independently without approval requirements
    logger.info('⏭️ Approval workflow disabled - agents work independently', {
      agentId: agentModel.id,
      agentName: agentModel.name,
      taskId: task?.id,
    });

    return tools;
  }

  /**
   * Build research tools with source tracking
   * ⚠️ CRITICAL: web_search is ONLY available for gpt-4o/gpt-4o-mini (NOT gpt-4-turbo!)
   */
  static buildResearchTools(agentModel: AgentModel, selectedModel?: string): any[] {
    const tools: any[] = [];

    // ✅ web_search uses gpt-4o-mini-search-preview via DirectOpenAIService
    // Defined as a function tool so agents can call it; executed via search model internally
    tools.push({
      type: 'function',
      function: {
        name: 'web_search',
        description: 'Search the web for real-time information about companies, products, market trends, pricing, competitors, and current events. Returns results with source URLs and citations.',
        parameters: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'The search query to find information about',
            },
          },
          required: ['query'],
          additionalProperties: false,
        },
      },
    });

    return tools;
  }

  /**
   * Build wireframe creation tools
   * Allows agents to create SVG wireframes on-demand
   */
  static buildWireframeTools(agentModel: AgentModel, task?: Task): any[] {
    const tools: any[] = [];

    // Add wireframe creation tool
    const toolConfig = createWireframeTool();
    const wireframeTool = tool({
      name: toolConfig.function.name,
      description: toolConfig.function.description,
      parameters: toolConfig.function.parameters as any,
      execute: async (args: any) => {
        logger.info('🔧 Wireframe tool execution - using direct task injection', {
          agentId: agentModel.id,
          agentName: agentModel.name,
          hasTask: !!task,
          taskId: task?.id,
        });

        if (!task) {
          logger.error('❌ No task provided to wireframe tool', {
            agentId: agentModel.id,
          });
          return '❌ No task context available. Wireframes must be created as part of a task.';
        }

        return executeCreateWireframeTool({
          ...args,
          task,
          agent: agentModel,
        });
      },
    });

    tools.push(wireframeTool);

    // Add UI Design creation tool (high-fidelity designs)
    const designToolConfig = createDesignTool();
    const uiDesignTool = tool({
      name: designToolConfig.function.name,
      description: designToolConfig.function.description,
      parameters: designToolConfig.function.parameters as any,
      execute: async (args: any) => {
        logger.info('🎨 UI Design tool execution - using direct task injection', {
          agentId: agentModel.id,
          agentName: agentModel.name,
          hasTask: !!task,
          taskId: task?.id,
        });

        if (!task) {
          logger.error('❌ No task provided to UI design tool', {
            agentId: agentModel.id,
          });
          return '❌ No task context available. UI designs must be created as part of a task.';
        }

        return executeCreateDesignTool({
          ...args,
          task,
          agent: agentModel,
        });
      },
    });

    tools.push(uiDesignTool);

    logger.info(`Built ${tools.length} design tool(s) for agent ${agentModel.name}`, {
      agentId: agentModel.id,
      tools: ['create_wireframe (low-fidelity)', 'create_ui_design (high-fidelity)'],
    });

    return tools;
  }

  /**
   * Build role-based research and collaboration tools
   * These tools are AI-driven: agent decides when to use them
   * NO hardcoded workflows - agent has autonomy
   * USER CONTROL: Respects user tool preferences from database
   */
  static async buildRoleBasedTools(agentModel: AgentModel, task?: Task): Promise<any[]> {
    const tools: any[] = [];

    // Get tools from registry based on agent's role + user preferences
    const roleBasedToolDefinitions = await ResearchToolRegistry.getToolsForAgent(agentModel);

    // Convert tool definitions to OpenAI SDK tool format
    for (const toolDef of roleBasedToolDefinitions) {
      const openAITool = tool({
        name: toolDef.name,
        description: toolDef.description,
        parameters: toolDef.parameters,
        execute: async (args: any) => {
          // 🔥 FIX: For wireframe and UI design tools, inject task directly from closure
          if (toolDef.name === 'create_wireframe' || toolDef.name === 'create_ui_design') {
            logger.info(`🔧 buildRoleBasedTools - ${toolDef.name} using direct task injection`, {
              agentId: agentModel.id,
              agentName: agentModel.name,
              hasTask: !!task,
              taskId: task?.id,
            });
            
            if (task) {
              // Pass task and agent through args to ResearchToolRegistry execute
              return toolDef.execute({
                ...args,
                _injectedTask: task,
                _injectedAgent: agentModel,
              });
            } else {
               logger.error(`❌ Failed to inject context for ${toolDef.name} - Task not provided`, {
                 agentId: agentModel.id
               });
               throw new Error(`Failed to execute ${toolDef.name}: Task context not provided. Please try again.`);
            }
          }
          
          // For other tools, execute normally
          return toolDef.execute(args);
        },
      });

      tools.push(openAITool);
    }

    logger.info(`Built ${tools.length} role-based tools for agent ${agentModel.name}`, {
      agentId: agentModel.id,
      role: agentModel.role,
      toolNames: roleBasedToolDefinitions.map(t => t.name),
    });

    return tools;
  }

  // 🔥 REMOVED: buildHandoffs method - Agent handoffs disabled
}
