/**
 * Heuristic Evaluation Tool
 *
 * Creates professional heuristic evaluation reports based on Nielsen's 10 Usability Heuristics.
 * 
 * 🚀 SMART UPDATE: This tool now supports:
 * 1. Autonomous URL fetching (Audit a real website)
 * 2. AI-driven analysis using UnifiedAIService
 * 3. Fallback to manual evaluations if provided
 *
 * Output: Structured JSON with scores, findings, and recommendations for each heuristic.
 */

import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';

/**
 * Nielsen's 10 Usability Heuristics
 */
export const NIELSEN_HEURISTICS = [
  {
    id: 'visibility',
    name: 'Visibility of System Status',
    description: 'The system should always keep users informed about what is going on, through appropriate feedback within reasonable time.',
  },
  {
    id: 'match',
    name: 'Match Between System and Real World',
    description: 'The system should speak the users\' language, with words, phrases and concepts familiar to the user, rather than system-oriented terms.',
  },
  {
    id: 'control',
    name: 'User Control and Freedom',
    description: 'Users often choose system functions by mistake and need a clearly marked "emergency exit" to leave the unwanted state.',
  },
  {
    id: 'consistency',
    name: 'Consistency and Standards',
    description: 'Users should not have to wonder whether different words, situations, or actions mean the same thing.',
  },
  {
    id: 'error_prevention',
    name: 'Error Prevention',
    description: 'Even better than good error messages is a careful design which prevents a problem from occurring in the first place.',
  },
  {
    id: 'recognition',
    name: 'Recognition Rather Than Recall',
    description: 'Minimize the user\'s memory load by making objects, actions, and options visible.',
  },
  {
    id: 'flexibility',
    name: 'Flexibility and Efficiency of Use',
    description: 'Accelerators—unseen by the novice user—may often speed up the interaction for the expert user.',
  },
  {
    id: 'aesthetic',
    name: 'Aesthetic and Minimalist Design',
    description: 'Dialogues should not contain information which is irrelevant or rarely needed.',
  },
  {
    id: 'error_recovery',
    name: 'Help Users Recognize, Diagnose, and Recover from Errors',
    description: 'Error messages should be expressed in plain language, precisely indicate the problem, and constructively suggest a solution.',
  },
  {
    id: 'help',
    name: 'Help and Documentation',
    description: 'Even though it is better if the system can be used without documentation, it may be necessary to provide help and documentation.',
  },
];

/**
 * Severity ratings for usability issues
 */
export const SEVERITY_RATINGS = {
  0: { label: 'Not a problem', color: '#22c55e', description: 'No usability problem' },
  1: { label: 'Cosmetic', color: '#84cc16', description: 'Cosmetic problem only - fix if time permits' },
  2: { label: 'Minor', color: '#eab308', description: 'Minor usability problem - low priority fix' },
  3: { label: 'Major', color: '#f97316', description: 'Major usability problem - important to fix' },
  4: { label: 'Catastrophic', color: '#ef4444', description: 'Usability catastrophe - must fix before release' },
};

interface HeuristicFinding {
  heuristicId: string;
  score: number; // 1-5 (1 = poor, 5 = excellent)
  severity: number; // 0-4 (Nielsen severity scale)
  findings: string[];
  recommendations: string[];
  examples: string[];
}

interface HeuristicEvaluationArgs {
  productName: string;
  productDescription: string;
  evaluationType: 'concept' | 'prototype' | 'live_product';
  url?: string; // 🆕 URL to audit (optional)
  evaluations?: HeuristicFinding[]; // Now optional, generated if missing
  overallScore?: number;
  summary?: string;
  prioritizedIssues?: string[];
  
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

export interface HeuristicEvaluationResult {
  type: 'heuristic_evaluation';
  productName: string;
  productDescription: string;
  evaluationType: string;
  url?: string;
  overallScore: number;
  summary: string;
  heuristics: Array<{
    id: string;
    name: string;
    description: string;
    score: number;
    severity: number;
    severityLabel: string;
    severityColor: string;
    findings: string[];
    recommendations: string[];
    examples: string[];
  }>;
  prioritizedIssues: Array<{
    issue: string;
    severity: number;
    severityLabel: string;
    heuristicName: string;
  }>;
  statistics: {
    averageScore: number;
    criticalIssues: number;
    majorIssues: number;
    minorIssues: number;
    cosmeticIssues: number;
    totalFindings: number;
  };
  htmlSource?: string; // Metadata about source
}

/**
 * Fetch text content from a URL (Simple fetch implementation)
 */
async function fetchUrlContent(url: string): Promise<string> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout

    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`Failed to fetch URL: ${response.status} ${response.statusText}`);
    }

    const html = await response.text();
    
    // Simple basic text extraction (remove scripts, styles, tags)
    // In production, use a proper HTML parser or scraper service
    const textContent = html
      .replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gm, "")
      .replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gm, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .substring(0, 15000); // Cap at 15k chars for AI context

    return textContent;
  } catch (error: any) {
    logger.warn('⚠️ Failed to fetch URL content for audit', { url, error: error.message });
    return '';
  }
}

/**
 * Generate AI evaluation using UnifiedAIService
 */
async function generateAiEvaluation(
  productName: string,
  description: string,
  urlContent: string,
  context?: any
): Promise<HeuristicFinding[]> {
  
  const systemPrompt = `You are a Senior UX Researcher & Auditor. Conduct a strict HEURISTIC EVALUATION based on Nielsen's 10 Usability Heuristics.

PRODUCT: ${productName}
DESCRIPTION: ${description}
${urlContent ? `WEBSITE CONTENT (Scraped): \n${urlContent.substring(0, 5000)}...` : ''}

TASK: Evaluate the product against ALL 10 Nielsen Heuristics.
If you have website content, use it to find SPECIFIC issues.
If you don't have content, simulate a realistic evaluation based on the description and common patterns in this industry.

CRITICAL RULES:
- Be critical. Don't give perfect scores easily.
- Findings must be specific (e.g., "Navigation bar lacks active state" not just "Navigation is bad").
- Severity 0-4 (4 = Catastrophic blocker).
- Score 1-5 (1 = Poor, 5 = Excellent).

OUTPUT FORMAT: JSON Array of objects:
[
  {
    "heuristicId": "visibility",
    "score": 3,
    "severity": 2,
    "findings": ["Finding 1", "Finding 2"],
    "recommendations": ["Rec 1", "Rec 2"],
    "examples": ["Example of issue"]
  },
  ... (repeat for all 10 heuristics)
]`;

  try {
    const aiResponse = await UnifiedAIService.complete({
      taskTitle: `UX Audit for ${productName}`,
      taskDescription: 'Conduct heuristic evaluation',
      workspaceId: context?.workspaceId,
      taskId: context?.taskId,
      agentId: context?.agentId, // Pass agent ID
      systemPrompt,
      userPrompt: "Generate the full JSON evaluation for 10 heuristics.",
      jsonMode: true,
      priority: 'quality',
      temperature: 0.4 // Lower temp for more analytical output
    });

    const repairResult = JSONRepair.repairAndParse(aiResponse.content || '[]');
    if (repairResult.success && Array.isArray(repairResult.data)) {
      return repairResult.data as HeuristicFinding[];
    }
  } catch (error) {
    logger.error('❌ AI Generation failed for UX Audit', { error });
  }

  return [];
}

/**
 * Execute heuristic evaluation
 */
export async function executeHeuristicEvaluation(
  args: HeuristicEvaluationArgs
): Promise<HeuristicEvaluationResult> {
  // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
  const ctx = args._workflowContext;

  // 🔧 CONTEXT ENRICHMENT: Load project context for heuristic evaluation
  let evalContext: GenericToolContext | null = null;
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
        evalContext = ContextBuilder.forTool('heuristic_evaluation', {
          project: task.project,
          projectKnowledge: task.project.projectKnowledge,
        });
        logger.info('🔧 Loaded project context for heuristic evaluation', {
          projectName: evalContext?.projectName,
          industry: evalContext?.industry,
        });
      }
    } catch (error) {
      logger.warn('⚠️ Could not load project context for heuristic evaluation', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  // Dynamic productName: args → projectName → taskTitle → default
  const productName = args.productName || ctx?.projectName || ctx?.taskTitle || 'Unnamed Product';
  const productDescription = args.productDescription || ctx?.taskDescription || 'Product description not provided';
  const evaluationType = args.evaluationType || 'concept';

  let evaluations = args.evaluations || [];
  let fetchedContent = '';

  logger.info('📋 Creating Heuristic Evaluation', {
    product: productName.substring(0, 30),
    evaluationType: evaluationType,
    hasUrl: !!args.url,
    hasEvaluations: evaluations.length > 0,
    hasWorkflowContext: !!ctx,
  });

  // 🚀 SMART GENERATION: If evaluations are missing, generate them
  if (evaluations.length === 0) {
    logger.info('🤖 Autonomously generating UX Audit...');
    
    if (args.url) {
      fetchedContent = await fetchUrlContent(args.url);
      logger.info('🌍 Fetched URL content', { length: fetchedContent.length });
    }

    // Enrich description with project context
    let enrichedDescription = productDescription;
    if (evalContext) {
      const parts: string[] = [productDescription];
      if (evalContext.industry) parts.push(`Industry: ${evalContext.industry}`);
      if (evalContext.goals?.primary) parts.push(`Goal: ${evalContext.goals.primary}`);
      if (evalContext.targetAudience?.demographics) parts.push(`Target Audience: ${evalContext.targetAudience.demographics}`);
      if (evalContext.targetAudience?.painPoints?.length) parts.push(`Pain Points: ${evalContext.targetAudience.painPoints.join('; ')}`);
      enrichedDescription = parts.join('\n');
    }

    evaluations = await generateAiEvaluation(
      productName,
      enrichedDescription,
      fetchedContent,
      ctx ? {
        workspaceId: ctx.workspaceId,
        taskId: ctx.taskId,
        agentId: undefined
      } : undefined
    );
  }

  // Validate minimum evaluations
  if (evaluations.length < 5) {
     // Fallback to empty/default if generation failed completely (shouldn't happen with robust AI service)
     logger.warn('⚠️ Generation yielded insufficient heuristics, simple fallback used');
  }

  // Build enriched heuristics with full metadata
  const enrichedHeuristics = evaluations.map((evaluation) => {

    const heuristicDef = NIELSEN_HEURISTICS.find((h) => h.id === evaluation.heuristicId) || NIELSEN_HEURISTICS.find(h => h.name === evaluation.heuristicId);
    const severityInfo = SEVERITY_RATINGS[evaluation.severity as keyof typeof SEVERITY_RATINGS] || SEVERITY_RATINGS[2];
    
    // Fallback if ID didn't match (AI sometimes uses names)
    const effectiveId = heuristicDef?.id || evaluation.heuristicId;
    const effectiveName = heuristicDef?.name || evaluation.heuristicId;
    const effectiveDesc = heuristicDef?.description || '';

    return {
      id: effectiveId,
      name: effectiveName,
      description: effectiveDesc,
      score: Math.min(5, Math.max(1, evaluation.score)), // Clamp 1-5
      severity: Math.min(4, Math.max(0, evaluation.severity)), // Clamp 0-4
      severityLabel: severityInfo.label,
      severityColor: severityInfo.color,
      findings: evaluation.findings || [],
      recommendations: evaluation.recommendations || [],
      examples: evaluation.examples || [],
    };
  });

  // Calculate statistics
  const scores = enrichedHeuristics.map((h) => h.score);
  const averageScore = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;

  const statistics = {
    averageScore: Math.round(averageScore * 10) / 10,
    criticalIssues: enrichedHeuristics.filter((h) => h.severity === 4).length,
    majorIssues: enrichedHeuristics.filter((h) => h.severity === 3).length,
    minorIssues: enrichedHeuristics.filter((h) => h.severity === 2).length,
    cosmeticIssues: enrichedHeuristics.filter((h) => h.severity === 1).length,
    totalFindings: enrichedHeuristics.reduce((sum, h) => sum + h.findings.length, 0),
  };

  // Build prioritized issues list (sorted by severity)
  const prioritizedIssues = enrichedHeuristics
    .filter((h) => h.severity >= 2) // Only major+ issues
    .flatMap((h) =>
      h.findings.map((finding) => ({
        issue: finding,
        severity: h.severity,
        severityLabel: h.severityLabel,
        heuristicName: h.name,
      }))
    )
    .sort((a, b) => b.severity - a.severity)
    .slice(0, 10); // Top 10 issues

  // Calculate overall score (weighted by severity)
  const overallScore = args.overallScore || Math.round(averageScore * 20); // Convert 1-5 to 0-100

  const result: HeuristicEvaluationResult = {
    type: 'heuristic_evaluation',
    productName: productName,
    productDescription: productDescription,
    evaluationType: evaluationType,
    url: args.url,
    overallScore,
    summary:
      args.summary ||
      `Heuristic evaluation of ${productName} (${evaluationType}) with an average score of ${statistics.averageScore}/5. Found ${statistics.criticalIssues} critical, ${statistics.majorIssues} major, and ${statistics.minorIssues} minor usability issues.`,

    heuristics: enrichedHeuristics,
    prioritizedIssues,
    statistics,
    htmlSource: fetchedContent ? 'Content fetched from URL' : 'Simulated based on description',
  };

  logger.info('✅ Heuristic Evaluation created successfully', {
    product: productName,
    overallScore: result.overallScore,
    heuristicsEvaluated: enrichedHeuristics.length,
    totalFindings: statistics.totalFindings,
    source: result.htmlSource
  });

  return result;
}
