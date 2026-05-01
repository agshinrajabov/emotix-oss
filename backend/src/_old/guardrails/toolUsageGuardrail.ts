/**
 * Tool Usage Guardrail
 * 
 * Enforces professional tool usage for UX work.
 * Prevents agents from providing text-only responses.
 * 
 * How it works:
 * 1. Checks if agent used any tools after execution
 * 2. If no tools used, triggers tripwire to halt execution
 * 3. Agent can retry with corrected behavior
 */

// 🔥 LOCAL TYPE: Replaces SDK OutputGuardrail
import { logger } from '../config/logger';

// 🔥 LOCAL TYPE: Replaces @openai/agents OutputGuardrail
type OutputGuardrail = {
  name: string;
  execute: (params: {
    agentOutput: any;
    agent: { name: string };
    context: any;
  }) => Promise<{
    tripwireTriggered: boolean;
    outputInfo: Record<string, any>;
  }>;
};

export const toolUsageGuardrail: OutputGuardrail = {
  name: 'enforce_tool_usage',
  
  /**
   * GUARDRAIL FUNCTION: Validates agent output
   * Triggers tripwire if agent didn't use tools
   */
  execute: async ({ agentOutput, agent, context }) => {
    // Check if agent used any tools during execution
    const toolOutputs = (context as any)?.toolOutputs || [];
    const hasTools = toolOutputs.length > 0;
    
    logger.info('🔍 Tool usage guardrail check', {
      agentName: agent.name,
      toolCount: toolOutputs.length,
      hasTools,
      willTrigger: !hasTools,
    });
    
    // If agent used tools, pass validation
    if (hasTools) {
      return {
        tripwireTriggered: false,
        outputInfo: {
          toolsUsed: toolOutputs.map((t: any) => t.toolName),
          toolCount: toolOutputs.length,
        },
      };
    }
    
    // ❌ NO TOOLS USED - TRIGGER TRIPWIRE (Expected behavior, will halt execution)
    const task = (context as any)?.task;
    const taskText = task ? `${task.title} ${task.description || ''}`.toLowerCase() : '';
    
    logger.warn('🔄 Tool usage guardrail triggered - forcing tool usage on retry', {
      agentName: agent.name,
      taskTitle: task?.title,
      taskId: task?.id,
      outputLength: typeof agentOutput === 'string' ? agentOutput.length : 0,
      willRetry: true,
    });
    
    // Determine which tool should have been used based on task keywords
    let requiredTool = 'a professional UX tool';
    let toolExample = '';
    let specificInstructions = '';
    
    if (taskText.includes('interview')) {
      requiredTool = 'conduct_ai_interview';
      toolExample = 'conduct_ai_interview';
      specificInstructions = `
EXAMPLE:
conduct_ai_interview({
  participantName: "Sarah Johnson",
  participantProfile: "Target user, 28-35 age range",
  interviewType: "user_research",
  questions: ["Tell me about your experience...", "What challenges do you face..."],
  questionCount: 8
})`;
    } else if (taskText.includes('survey')) {
      requiredTool = 'create_ai_survey';
      toolExample = 'create_ai_survey';
      specificInstructions = `
EXAMPLE:
create_ai_survey({
  surveyTitle: "User Experience Survey",
  targetAudience: "Mobile app users",
  questions: ["How satisfied are you...", "What features..."],
  responseCount: 50
})`;
    } else if (taskText.includes('journey') || taskText.includes('map')) {
      requiredTool = 'create_journey_map';
      toolExample = 'create_journey_map';
      specificInstructions = `
EXAMPLE:
create_journey_map({
  personaName: "Tech-Savvy Shopper",
  scenario: "Online shopping experience",
  stages: ["Awareness", "Research", "Purchase", "Support"],
  touchpoints: JSON.stringify({"Awareness": ["Social media", "Search"]}),
  emotions: JSON.stringify({"Awareness": "curious"})
})`;
    } else if (taskText.includes('flow') || taskText.includes('diagram')) {
      requiredTool = 'create_user_flow';
      toolExample = 'create_user_flow';
      specificInstructions = `
EXAMPLE:
create_user_flow({
  flowName: "User Registration Flow",
  startPoint: "Landing page",
  endPoint: "Welcome dashboard",
  steps: [{step: "Enter email", type: "input"}, ...]
})`;
    } else if (taskText.includes('wireframe') || taskText.includes('mockup')) {
      requiredTool = 'create_wireframe';
      toolExample = 'create_wireframe';
      specificInstructions = `
EXAMPLE:
create_wireframe({
  screenName: "Dashboard",
  deviceType: "desktop",
  layout: "grid",
  components: [{type: "header", ...}, ...]
})`;
    } else if (taskText.includes('data') || taskText.includes('metric') || taskText.includes('analyz')) {
      requiredTool = 'visualize_data';
      toolExample = 'visualize_data';
      specificInstructions = `
EXAMPLE:
visualize_data({
  title: "User Engagement Metrics",
  chartType: "line",
  dataPoints: [{label: "Week 1", value: 120}, ...]
})`;
    } else if (taskText.includes('competitor')) {
      requiredTool = 'analyze_competitors';
      toolExample = 'analyze_competitors';
      specificInstructions = `
EXAMPLE:
analyze_competitors({
  competitors: ["Replika", "Character.AI", "Midjourney"],  // ⚠️ USE REAL COMPETITOR NAMES, NOT "Competitor A/B/C"
  criteria: ["Features", "Pricing", "UX"],
  analysisType: "feature_comparison"
})

⚠️ CRITICAL: Always use REAL company/product names from your research.
❌ NEVER use generic placeholders like "Competitor A", "Competitor B", etc.`;
    } else {
      // Generic guidance for unknown task types
      specificInstructions = `
AVAILABLE TOOLS:
- conduct_ai_interview: For user research
- create_ai_survey: For collecting feedback
- create_journey_map: For mapping user experiences
- create_user_flow: For workflow diagrams
- create_wireframe: For screen layouts
- visualize_data: For charts and graphs
- analyze_competitors: For competitive analysis

Choose the most appropriate tool for this task.`;
    }
    
    // Return tripwire result
    return {
      tripwireTriggered: true,
      outputInfo: {
        reason: `Text-only response rejected. You MUST use ${requiredTool} tool.`,
        requiredTool,
        toolExample,
        guidance: `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🚨 YOUR PREVIOUS RESPONSE WAS REJECTED 🚨
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

REASON: You provided a text-only response without using any professional tools.

❌ WHAT YOU DID WRONG:
You wrote a text summary/explanation instead of creating an actual deliverable.
This is UNPROFESSIONAL and NOT ACCEPTABLE for UX work.

✅ WHAT YOU MUST DO NOW:
1. Call the ${requiredTool} tool IMMEDIATELY
2. Provide REAL parameters (not placeholders)
3. Create an ACTUAL deliverable (not text description)

${specificInstructions}

🔥 THIS IS YOUR FINAL CHANCE 🔥
- DO NOT explain what you would do
- DO NOT provide text summaries
- DO NOT describe the tool
- JUST CALL THE TOOL: ${toolExample}()

If you fail to use a tool again, the task will be marked as FAILED.
        `.trim(),
      },
    };
  },
};

/**
 * Quality Guardrail
 * 
 * Ensures deliverables meet minimum quality standards.
 * Checks for completeness, proper formatting, and professional content.
 */
export const qualityGuardrail: OutputGuardrail = {
  name: 'ensure_quality',
  
  execute: async ({ agent, context }) => {
    const toolOutputs = (context as any)?.toolOutputs || [];
    
    if (toolOutputs.length === 0) {
      // Let toolUsageGuardrail handle this
      return {
        tripwireTriggered: false,
        outputInfo: {
          skipped: 'No tools used, toolUsageGuardrail will handle',
        },
      };
    }
    
    // Check if tool outputs seem incomplete or low-quality
    for (const toolOutput of toolOutputs) {
      const outputStr = JSON.stringify(toolOutput.output || {});
      
      // Check for placeholder content
      if (outputStr.includes('TODO') || 
          outputStr.includes('placeholder') || 
          outputStr.includes('example') ||
          outputStr.includes('...')) {
        logger.warn('⚠️ Quality issue: Placeholder content detected', {
          agentName: agent.name,
          toolName: toolOutput.toolName,
        });
        
        return {
          tripwireTriggered: true,
          outputInfo: {
            reason: 'Output quality below professional standards - placeholder content detected',
            issue: 'placeholder_content',
            guidance: `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
⚠️ OUTPUT QUALITY ISSUE DETECTED ⚠️
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Your deliverable contains placeholder content or is incomplete.

❌ ISSUES FOUND:
- Placeholder text (TODO, placeholder, example, ...)
- OR content too short/incomplete

✅ WHAT YOU MUST DO:
1. Provide REAL, COMPLETE data
2. No placeholders or TODOs
3. Professional, detailed content
4. Sufficient detail for actual use

Re-generate the deliverable with COMPLETE, PROFESSIONAL content.
            `.trim(),
          },
        };
      }
      
      // Check for minimum content length
      if (outputStr.length < 100) {
        logger.warn('⚠️ Quality issue: Output too short', {
          agentName: agent.name,
          toolName: toolOutput.toolName,
          length: outputStr.length,
        });
        
        return {
          tripwireTriggered: true,
          outputInfo: {
            reason: 'Output quality below professional standards - content too short',
            issue: 'insufficient_length',
            actualLength: outputStr.length,
            minimumLength: 100,
            guidance: `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
⚠️ OUTPUT TOO SHORT ⚠️
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Your deliverable is too short and lacks sufficient detail.

❌ ISSUE:
- Output length: ${outputStr.length} characters (minimum: 100)

✅ WHAT YOU MUST DO:
1. Provide comprehensive, detailed content
2. Include all necessary information
3. Create professional-quality deliverables
4. Use realistic data and examples

Re-generate the deliverable with MORE DETAIL and PROFESSIONAL DEPTH.
            `.trim(),
          },
        };
      }
    }
    
    // Quality acceptable
    return {
      tripwireTriggered: false,
      outputInfo: {
        passed: true,
        toolCount: toolOutputs.length,
        quality: 'acceptable',
      },
    };
  },
};
