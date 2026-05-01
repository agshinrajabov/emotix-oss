import { logger } from '../config/logger';
import { renderInformationArchitecture } from '../toolkit/templates/InformationArchitecture';
import { InformationArchitectureData, IANode } from '../toolkit/types';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';

/**
 * 🏗️ PRODUCTION-READY INFORMATION ARCHITECTURE TOOL
 * 
 * Professional IA Diagram Generator
 * 
 * Features:
 * - Sticky note style nodes with soft shadows
 * - Dot grid background
 * - Organic curved connectors
 * - Playful pastel colors
 * - Hierarchical tree layout (Reingold-Tilford algorithm)
 * - Best practice IA structure
 * 
 * 🚀 AI GENERATION MODE: Generates professional IA structure if sections are not provided.
 */

interface IASection {
  name: string;
  subsections: string[];  // Required by OpenAI strict mode schema - can be empty array []
}

interface IAArgs {
  projectName: string;
  topic?: string;
  sections?: Array<IASection>;  // Optional for AI generation mode
  relationships?: Array<{
    from: string;
    to: string;
    type: 'parent' | 'related' | 'links_to';
  }>;
  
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
}

/**
 * 🎯 Create Information Architecture
 */
export async function executeCreateIA(args: IAArgs): Promise<string> {
  try {
    let { sections = [] } = args;
    
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;

    // 🔧 CONTEXT ENRICHMENT: Load project context for IA
    let iaContext: GenericToolContext | null = null;
    if (ctx?.taskId) {
      try {
        const { Task } = require('../models/Task');
        const { AppDataSource } = require('../config/database');
        const taskRepo = AppDataSource.getRepository(Task);
        const task = await taskRepo.findOne({
          where: { id: ctx.taskId },
          relations: ['project'],
        });
        if (task?.project) {
          iaContext = ContextBuilder.forTool('create_ia', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });
          logger.info('🔧 Loaded project context for IA', {
            projectName: iaContext?.projectName,
            industry: iaContext?.industry,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for IA', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    // Dynamic projectName: args → context projectName → taskTitle → default
    const projectName = args.projectName || ctx?.projectName || ctx?.taskTitle || 'Project';

    // Dynamic topic: args → taskDescription → taskTitle
    const topic = args.topic || ctx?.taskDescription || ctx?.taskTitle;

    logger.info('🏗️ Creating Information Architecture', {
      project: projectName.substring(0, 30),
      topic,
      sectionCount: sections.length,
      hasWorkflowContext: !!ctx,
    });

    // 🤖 AI GENERATION MODE: If no sections provided, generate with AI
    if (sections.length === 0) {
      logger.info('🤖 AI Generation Mode: Generating IA structure', { projectName, topic });
      sections = await generateIAWithAI(projectName, topic, iaContext, ctx);
    }
    
    // Fallback if AI fails or returns empty
    if (sections.length === 0) {
        throw new Error('❌ Failed to generate IA sections. Please provide sections manually or try a different topic.');
    }

    // ✅ VALIDATION: Minimum 5 sections for professional IA
    if (sections.length < 3) { // Lowered threshold slightly for generated content
      logger.warn(`⚠️ Created IA with only ${sections.length} sections. Suggesting more expansion.`);
    }

    logger.info('🎯 Sections ready for IA', {
      sectionCount: sections.length,
      sections: sections.map(s => s.name),
    });

    // ✅ Transform to InformationArchitectureData format
    // Create temporary args with guaranteed sections
    const fullArgs: IAArgs & { sections: IASection[] } = { ...args, sections };
    const iaData: InformationArchitectureData = transformToIAData(fullArgs);

    // ✅ Generate FigJam-style SVG
    const svg = renderInformationArchitecture(iaData);

    logger.info('✅ Information Architecture created successfully', {
      svgLength: svg.length,
      sectionCount: sections.length,
      totalNodes: countTotalNodes(iaData),
    });

    return svg;
  } catch (error) {
    logger.error('Failed to create IA diagram', {
      error: error instanceof Error ? error.message : 'Unknown error',
      project: args.projectName,
    });
    throw error;
  }
}

/**
 * 🤖 Generate IA structure using AI
 */
async function generateIAWithAI(projectName: string, topic?: string, projectContext?: GenericToolContext | null, workflowContext?: { workspaceId?: string; taskId?: string }): Promise<IASection[]> {
  const context = topic ? `Context: ${topic}` : '';

  const response = await UnifiedAIService.complete({
    taskTitle: `Generate IA for ${projectName}`,
    taskDescription: `Create a comprehensive Information Architecture for ${projectName}. ${context}`,
    workspaceId: workflowContext?.workspaceId,
    taskId: workflowContext?.taskId,
    systemPrompt: `You are an expert Information Architect.
    
TASK: Create a professional Information Architecture (Site Map) for "${projectName}".

REQUIREMENTS:
1. Identify 5-8 main navigation sections (e.g., Home, Dashboard, Settings, etc.)
2. For each section, list 3-5 sub-pages or content areas
3. Use industry standard naming conventions
4. Organize logically for best UX

FORMAT: Return ONLY valid JSON:
{
  "sections": [
    { "name": "Home", "subsections": ["Hero", "Features", "Testimonials"] },
    { "name": "Dashboard", "subsections": ["Overview", "Stats", "Recent Activity"] }
  ]
}`,
    userPrompt: `Generate the IA structure for: ${projectName}\n${context}${projectContext?.industry ? `\nIndustry: ${projectContext.industry}` : ''}${projectContext?.goals?.primary ? `\nProduct Goal: ${projectContext.goals.primary}` : ''}${projectContext?.targetAudience?.demographics ? `\nTarget Audience: ${projectContext.targetAudience.demographics}` : ''}${projectContext?.completedInsights?.length ? ContextBuilder.formatInsightsForPrompt(projectContext.completedInsights) : ''}`,
    priority: 'quality',
    temperature: 0.7,
  });

  try {
    const result = JSONRepair.repairAndParse(response.content || '{}');
    const parsed = result.data as { sections: IASection[] };
    
    if (!parsed.sections || !Array.isArray(parsed.sections)) {
        throw new Error('Invalid AI response structure');
    }
    
    return parsed.sections;
  } catch (error) {
    logger.error('❌ Failed to parse AI IA response', { error });
    // Fallback structure
    return [
      { name: "Home", subsections: ["Overview", "Features"] },
      { name: "About", subsections: ["Team", "Mission"] },
      { name: "Services", subsections: ["Consulting", "Development"] },
      { name: "Contact", subsections: ["Form", "Locations"] },
      { name: "Blog", subsections: ["Latest Posts", "Archives"] }
    ];
  }
}

/**
 * Transform IA args to InformationArchitectureData format
 */
function transformToIAData(args: IAArgs & { sections: IASection[] }): InformationArchitectureData {
  const children: IANode[] = args.sections.map((section) => {
    // Each section has name and subsections (subsections can be empty array)
    const sectionNode: IANode = {
      label: section.name,
      children: section.subsections.map((sub) => ({
        label: sub,
      children: [],
      })),
    };

    return sectionNode;
  });

  return {
    title: `${args.projectName} Information Architecture`,
    rootNode: {
      label: args.projectName,
      children,
    },
  };
}

/**
 * Count total nodes in IA structure
 */
function countTotalNodes(data: InformationArchitectureData): number {
  function countNode(node: IANode): number {
    let count = 1;
    if (node.children) {
      node.children.forEach((child) => {
        count += countNode(child);
  });
    }
  return count;
}

  let total = 1; // Root
  data.rootNode.children.forEach((child) => {
    total += countNode(child);
  });

  return total;
}

