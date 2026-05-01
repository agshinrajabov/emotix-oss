import { z } from 'zod';
import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';
import { SearXNGService as SerperService } from '../services/SearXNGService';

export const predictTrendsToolSchema = z.object({
  industry: z.string().describe('The industry or market to analyze (e.g., "SaaS", "FinTech", "Remote Work").'),
  timeframe: z.enum(['1y', '3y', '5y', '10y']).describe('The forecast horizon.'),
  focus_area: z.string().optional().describe('Specific area to focus on (e.g., "AI adoption", "Consumer behavior").'),
  
  // 🎯 Workflow Context (injected by ToolExecutionService)
  _workflowContext: z.object({
    taskId: z.string().optional(),
    taskTitle: z.string().optional(),
    taskDescription: z.string().optional(),
    projectId: z.string().optional(),
    projectName: z.string().optional(),
    workspaceId: z.string().optional(),
    workspaceName: z.string().optional(),
    agentRole: z.string().optional(),
  }).optional(),
});

export type PredictTrendsArgs = z.infer<typeof predictTrendsToolSchema>;

/**
 * 💎 PREMIUM Trend Interface with Market Data
 */
interface Trend {
  name: string;
  description: string;
  impact: 'High' | 'Medium' | 'Low';
  probability: 'High' | 'Medium' | 'Low';
  timeline: string;
  
  // 🆕 Premium Data Fields
  marketSize?: string;           // e.g., "$45B by 2027"
  growthRate?: string;           // e.g., "32% CAGR"
  keyPlayers?: string[];         // e.g., ["Salesforce", "ServiceNow", "HubSpot"]
  
  // 🆕 Strategic Insights
  whyItMatters: string;          // Pain point it solves
  competitiveAdvantage: string;  // How to win with this trend
  riskFactors: string[];         // What could go wrong
  
  signals: string[];
  implications: string[];
}

interface Wildcard {
  name: string;
  description: string;
  probability: string;
  potentialImpact: string;
  preparationStrategy: string;
}

interface TrendAnalysisResult {
  industry: string;
  timeframe: string;
  
  // 🆕 Executive Summary
  executiveSummary: string;
  
  // Core Analysis
  trends: Trend[];
  wildcards: Wildcard[];
  
  // 🆕 Strategic Recommendations
  topOpportunities: string[];
  immediateActions: string[];
  
  summary: string;
}

/**
 * Get tracking context for cost tracking
 */
function getTrackingContext(): { workspaceId?: string; agentId?: string; taskId?: string } {
  try {
    const { AgentOrchestrator } = require('../services/AgentOrchestrator');
    for (const [agentId, task] of AgentOrchestrator.currentTaskContext.entries()) {
      if (task && task.project?.workspace?.id) {
        return {
          workspaceId: task.project.workspace.id,
          agentId: AgentOrchestrator.currentAgentContext.get(task.id) || agentId,
          taskId: task.id,
        };
      }
    }
    return {};
  } catch (error) {
    logger.warn('⚠️ Could not get tracking context for tool', { error: error instanceof Error ? error.message : 'Unknown' });
    return {};
  }
}

/**
 * Search for real market data using Serper web search
 */
async function searchMarketData(
  industry: string,
  timeframe: string,
  focusArea: string
): Promise<{ marketOverview: string; trendData: string; statisticsData: string; queriesUsed: number; sourceReferences: Array<{ title: string; url: string; snippet: string }> } | null> {
  try {
    const currentYear = new Date().getFullYear();
    const trackingContext = getTrackingContext();

    const [marketOverviewResult, trendDataResult, statisticsDataResult] = await Promise.all([
      SerperService.searchWithSources(
        `"${industry}" market size growth rate ${currentYear}`,
        { num: 10 },
        trackingContext
      ),
      SerperService.searchWithSources(
        `"${industry}" ${focusArea} trends forecast ${timeframe}`,
        { num: 10 },
        trackingContext
      ),
      SerperService.searchWithSources(
        `"${industry}" key players market statistics ${currentYear}`,
        { num: 10 },
        trackingContext
      ),
    ]);

    // Collect all unique sources
    const seenUrls = new Set<string>();
    const sourceReferences: Array<{ title: string; url: string; snippet: string }> = [];
    for (const result of [marketOverviewResult, trendDataResult, statisticsDataResult]) {
      for (const source of result.sources) {
        if (!seenUrls.has(source.url)) {
          seenUrls.add(source.url);
          sourceReferences.push(source);
        }
      }
    }

    logger.info('✅ Serper market data search completed for trend analysis', {
      industry,
      queriesUsed: 3,
      marketOverviewLength: marketOverviewResult.text.length,
      trendDataLength: trendDataResult.text.length,
      statisticsDataLength: statisticsDataResult.text.length,
      sourceCount: sourceReferences.length,
    });

    return {
      marketOverview: marketOverviewResult.text,
      trendData: trendDataResult.text,
      statisticsData: statisticsDataResult.text,
      queriesUsed: 3,
      sourceReferences,
    };
  } catch (error) {
    logger.warn('⚠️ Web search for market data failed, continuing without real data', {
      industry,
      error: error instanceof Error ? error.message : 'Unknown',
    });
    return null;
  }
}

export async function executePredictIndustryTrends(args: PredictTrendsArgs): Promise<TrendAnalysisResult> {
  // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
  const ctx = args._workflowContext;
  
  // Dynamic industry: args → projectName → taskTitle → default
  const industry = args.industry || ctx?.projectName || ctx?.taskTitle || 'Technology and Software';
  const timeframe = args.timeframe || '3y';
  const focus_area = args.focus_area || ctx?.taskDescription || 'AI and Automation';
  
  // 🔧 CONTEXT ENRICHMENT: Load project context for industry-aware trends
  let trendContext: GenericToolContext | null = null;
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
        trendContext = ContextBuilder.forTool('predict_trends', {
          project: task.project,
          projectKnowledge: task.project.projectKnowledge,
        });
        logger.info('🔧 Loaded project context for trend analysis', {
          projectName: trendContext?.projectName,
          industry: trendContext?.industry,
          insightCount: trendContext?.completedInsights?.length || 0,
        });
      }
    } catch (error) {
      logger.warn('⚠️ Could not load project context for trends', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  logger.info('🔮 Executing PREMIUM predict_industry_trends', { industry, timeframe, focus_area, hasWorkflowContext: !!ctx });

  // 🌐 PHASE 1: Search for real market data before AI synthesis
  const webSearchData = await searchMarketData(industry, timeframe, focus_area);
  if (webSearchData) {
    logger.info('🌐 Real market data available for trend analysis', { queriesUsed: webSearchData.queriesUsed });
  } else {
    logger.warn('⚠️ No web search data available, AI will estimate all data');
  }

  try {
    // Build project-specific context for the prompt
    let projectGuidance = '';
    if (trendContext) {
      const parts: string[] = [];
      if (trendContext.projectName) parts.push(`Our Product: ${trendContext.projectName}`);
      if (trendContext.goals?.primary) parts.push(`Our Goal: ${trendContext.goals.primary}`);
      if (trendContext.targetAudience?.demographics) parts.push(`Our Audience: ${trendContext.targetAudience.demographics}`);
      if (trendContext.completedInsights?.length) {
        parts.push(`Prior Research:\n${trendContext.completedInsights.map(i => `  - [${i.toolName}] ${i.summary}`).join('\n')}`);
      }
      if (parts.length > 0) {
        projectGuidance = `\n\nPRODUCT CONTEXT — Tailor trends to our specific positioning:\n${parts.join('\n')}`;
      }
    }

    const response = await UnifiedAIService.complete({
      taskTitle: `Premium Trend Analysis: ${industry} (${timeframe})`,
      taskDescription: `Deep strategic analysis of future trends for ${industry} over the next ${timeframe}.`,
      workspaceId: ctx?.workspaceId,
      taskId: ctx?.taskId,
      systemPrompt: `You are an AI research assistant. Synthesize market data from provided search results into a structured trend analysis. Be explicit about what comes from search results vs. AI inference.

REQUIREMENTS:
1. **BE SPECIFIC, NOT GENERIC:**
   - ❌ BAD: "AI will transform the industry"
   - ✅ GOOD: "Vertical AI Copilots for legal document review will capture $12B market by 2027"

2. **INCLUDE REAL DATA FROM SEARCH RESULTS:**
   - Market size estimates (e.g., "$45B by 2027")
   - Growth rates (e.g., "32% CAGR")
   - Key players (actual company names)

3. **STRATEGIC DEPTH:**
   - "Why It Matters": The specific pain point this trend solves
   - "Competitive Advantage": How to capitalize on this trend
   - "Risk Factors": What could derail adoption

4. **WILDCARDS:** Low-probability, high-impact events with preparation strategies

5. **ACTIONABLE OUTPUT:**
   - Top 3 investment opportunities
   - 3 immediate actions for next quarter

6. **DATA SOURCING:** All market sizes, growth rates, and statistics must come from the search results when provided. If a data point is NOT found in the search results, prefix it with "[AI Estimate]".

7. **CITATIONS:** When citing data from search results, use [n] notation (e.g., [1], [2]) referencing the numbered source list provided. This helps users verify claims.

8. **CONFIDENCE:** For each trend, include a "confidence" field: "high" if backed by multiple search results, "medium" if inferred from limited data, "low" if speculative.

FORMAT: Return ONLY valid JSON matching TrendAnalysisResult structure.`,
      userPrompt: `
ANALYSIS REQUEST:
- Industry: ${industry}
- Timeframe: ${timeframe}
- Focus Area: ${focus_area}
${projectGuidance}
${webSearchData ? `
REAL MARKET DATA (from web search — cite these, do NOT fabricate):

=== Market Overview ===
${webSearchData.marketOverview}

=== Trend Signals ===
${webSearchData.trendData}

=== Industry Statistics ===
${webSearchData.statisticsData}

CRITICAL: Use the data above for market sizes, growth rates, and key players. If a specific data point is not in the search results, prefix your estimate with "[AI Estimate]".
` : `
NOTE: No web search data was available. Prefix ALL market sizes, growth rates, and statistics with "[AI Estimate]".
`}
Generate a PREMIUM trend analysis with:

1. Executive Summary (2-3 sentences, CEO-level insight)

2. 5-6 Specific Trends, each with:
   - Name (specific, not generic)
   - Description (concrete, not buzzwordy)
   - Impact & Probability
   - Timeline
   - Market Size & Growth Rate
   - Key Players (real companies)
   - Why It Matters (pain point)
   - Competitive Advantage (how to win)
   - Risk Factors
   - Observable Signals
   - Strategic Implications

3. 2-3 Wildcards with preparation strategies

4. Top 3 Investment Opportunities

5. 3 Immediate Actions for next quarter

Return as valid JSON.`,
      priority: 'quality',
      temperature: 0.7, // Slightly lower for more factual output
      jsonMode: true,
    });

    const repairResult = JSONRepair.repairAndParse(response.content);
    if (!repairResult.success) {
      logger.error('❌ JSONRepair failed', {
        strategies: repairResult.strategies,
        contentPreview: response.content?.substring(0, 500),
      });
      throw new Error(`Failed to parse AI response: ${repairResult.strategies.join(', ')}`);
    }

    const result = repairResult.data as any; // Use any for flexible field access
    
    // 🔍 DEBUG: Log all available keys in the response
    logger.info('🔍 DEBUG: AI Response keys', {
      availableKeys: Object.keys(result),
      rawPreview: JSON.stringify(result).substring(0, 1000),
    });
    
    // 🛡️ VALIDATION LAYER: Check for alternative field names
    // Trends
    let trends = result.trends;
    if (!Array.isArray(trends) || trends.length === 0) {
      const altFields = ['trend_analysis', 'key_trends', 'industry_trends', 'market_trends', 'predictions'];
      for (const field of altFields) {
        if (Array.isArray(result[field]) && result[field].length > 0) {
          logger.info('✅ Found trends in alternative field', { field, count: result[field].length });
          trends = result[field];
          break;
        }
      }
    }
    
    // Wildcards
    let wildcards = result.wildcards;
    if (!Array.isArray(wildcards) || wildcards.length === 0) {
      const altFields = ['wild_cards', 'wildcard_events', 'black_swans', 'disruptions'];
      for (const field of altFields) {
        if (Array.isArray(result[field]) && result[field].length > 0) {
          logger.info('✅ Found wildcards in alternative field', { field, count: result[field].length });
          wildcards = result[field];
          break;
        }
      }
    }
    
    // Top Opportunities
    let topOpportunities = result.topOpportunities;
    if (!Array.isArray(topOpportunities) || topOpportunities.length === 0) {
      const altFields = ['top_opportunities', 'investment_opportunities', 'opportunities', 'key_opportunities'];
      for (const field of altFields) {
        if (Array.isArray(result[field]) && result[field].length > 0) {
          logger.info('✅ Found topOpportunities in alternative field', { field, count: result[field].length });
          topOpportunities = result[field];
          break;
        }
      }
    }
    
    // Immediate Actions
    let immediateActions = result.immediateActions;
    if (!Array.isArray(immediateActions) || immediateActions.length === 0) {
      const altFields = ['immediate_actions', 'action_items', 'next_steps', 'recommended_actions'];
      for (const field of altFields) {
        if (Array.isArray(result[field]) && result[field].length > 0) {
          logger.info('✅ Found immediateActions in alternative field', { field, count: result[field].length });
          immediateActions = result[field];
          break;
        }
      }
    }
    
    // Executive Summary
    let executiveSummary = result.executiveSummary || result.executive_summary || result.summary_executive || result.overview;
    
    logger.info('📊 Trend analysis parsed', {
      trendsCount: trends?.length || 0,
      wildcardsCount: wildcards?.length || 0,
      opportunitiesCount: topOpportunities?.length || 0,
      actionsCount: immediateActions?.length || 0,
    });
    
    // 🛡️ VALIDATION: Ensure trends array is not empty — provide fallback if needed
    if (!Array.isArray(trends) || trends.length === 0) {
      logger.warn('⚠️ No trends found after all alternative checks, generating fallback');
      const projectName = trendContext?.projectName || industry;
      trends = [
        {
          name: `AI Automation in ${industry}`,
          description: `Increasing adoption of AI-powered automation across ${industry} workflows`,
          impact: 'High',
          probability: 'High',
          timeline: timeframe === '1y' ? '6-12 months' : '1-2 years',
          whyItMatters: `Reduces operational costs and improves efficiency for ${projectName}`,
          competitiveAdvantage: 'Early adopters will capture market share from manual-process competitors',
          riskFactors: ['Implementation complexity', 'Data quality requirements'],
          signals: ['Growing VC investment in AI startups', 'Enterprise AI adoption rates increasing'],
          implications: ['Workforce upskilling needs', 'New competitive dynamics'],
        },
        {
          name: `Personalization at Scale`,
          description: `Data-driven personalization becoming table stakes in ${industry}`,
          impact: 'High',
          probability: 'Medium',
          timeline: timeframe === '1y' ? '6-12 months' : '1-3 years',
          whyItMatters: 'Users expect tailored experiences; generic solutions lose market share',
          competitiveAdvantage: 'Deep user data creates defensible moat',
          riskFactors: ['Privacy regulations', 'Data collection challenges'],
          signals: ['Rising customer expectations', 'Competitor personalization features'],
          implications: ['Investment in data infrastructure', 'Privacy-first design patterns'],
        },
      ];
    }

    // Enrich with metadata
    return {
      industry: industry,
      timeframe: timeframe,
      executiveSummary: executiveSummary || `Strategic trend analysis for ${industry} over ${timeframe}`,
      summary: result.summary || `Premium trend analysis for ${industry} (${timeframe})`,
      trends: trends,
      wildcards: wildcards || [],
      topOpportunities: topOpportunities || [],
      immediateActions: immediateActions || [],
      metadata: {
        dataSource: webSearchData ? 'hybrid' : 'ai_generated',
        searchQueriesUsed: webSearchData?.queriesUsed || 0,
      },
      sourceReferences: webSearchData?.sourceReferences || [],
    } as TrendAnalysisResult;

  } catch (error) {
    logger.error('❌ Failed to predict trends', { error });
    throw error;
  }
}
