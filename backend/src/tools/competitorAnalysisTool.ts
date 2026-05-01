import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { PlanConfigService } from '../services/PlanConfigService';
import { SearXNGService as SerperService } from '../services/SearXNGService';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { ContextBuilder, type CompetitorAnalysisToolContext } from '../services/ContextBuilder';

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
 * Competitor Analysis Tool
 * 
 * Analyzes competitor products/services to identify:
 * - Strengths and weaknesses
 * - Feature comparison
 * - UX patterns
 * - Differentiation opportunities
 * 
 * Uses web search + AI analysis for comprehensive insights
 */

interface CompetitorAnalysisArgs {
  competitors: string[]; // Competitor names or URLs
  focusAreas?: string[]; // What to analyze (features, UX, pricing, etc.)
  productContext?: string; // Your product context for comparison
  targetCountry?: string; // Target country for location-aware analysis (e.g., "Germany", "Japan")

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

interface CompetitorProfile {
  name: string;
  website?: string; // ✨ NEW: Official website URL
  description: string;
  strengths: string[];
  weaknesses: string[];
  keyFeatures: string[];
  uxHighlights: string[];
  pricing?: string;
  targetAudience?: string;
  // ✨ NEW: Citations and verifiable data
  sources?: {
    website?: string;
    appStore?: string;
    playStore?: string;
    g2?: string;
    capterra?: string;
    crunchbase?: string;
  };
  userReviews?: {
    quote: string;
    source: string; // e.g., "App Store", "G2"
    rating?: number;
  }[];
  marketData?: {
    fundingRaised?: string;
    monthlyUsers?: string;
    foundedYear?: string;
  };
  isLocal?: boolean; // Whether competitor was discovered via local/country-specific search
}

interface CompetitorAnalysisResult {
  analysisId: string;
  competitorProfiles: CompetitorProfile[];
  comparison: {
    featureMatrix: Record<string, Record<string, boolean | string>>;
    strengthsComparison: string;
    weaknessesComparison: string;
  };
  opportunities: any[]; // Changed from string[] to support structured objects
  threats: any[];
  recommendations: any[];
}

/**
 * Execute Competitor Analysis
 */

/**
 * Execute Competitor Analysis
 */
export async function executeAnalyzeCompetitors(args: CompetitorAnalysisArgs): Promise<string> {
  try {
    // 🎯 DYNAMIC CONTEXT: Extract workflow context for progress tracking
    const ctx = args._workflowContext;

    // ✅ VALIDATION: Reject generic/placeholder competitor names
    const genericPatterns = [
      /^company\s*[a-z]$/i,        // "Company A", "Company B"
      /^competitor\s*[a-z]$/i,     // "Competitor A", "Competitor B"
      /^example\s*[a-z]?$/i,       // "Example A", "Example"
      /^placeholder/i,             // "Placeholder X"
      /^competitor\s*\d+$/i,       // "Competitor 1", "Competitor 2"
      /^company\s*\d+$/i,          // "Company 1", "Company 2"
    ];

    const invalidCompetitors = args.competitors.filter(comp =>
      genericPatterns.some(pattern => pattern.test(comp.trim()))
    );

    if (invalidCompetitors.length > 0) {
      const guidance = `Cannot analyze generic competitor names (${invalidCompetitors.join(', ')}). Use web_search first to gather real company names, then retry analyze_competitors.`;

      logger.warn('🚫 Generic competitor names rejected', {
        invalidCompetitors,
        providedCompetitors: args.competitors,
      });

      // ✅ AGENTIC FIX: Return guidance string to allow self-correction
      // Do NOT throw error, as it terminates the task in Direct mode
      return `❌ ERROR: ${guidance}

👉 ACTION REQUIRED: Call the 'web_search' tool to find real competitors in this domain.
Example: web_search({ query: "competitors in [domain]" })`;
    }

    // ✨ NEW: Validate that competitors are not too vague
    const tooVaguePatterns = [
      /^app$/i,
      /^tool$/i,
      /^platform$/i,
      /^software$/i,
      /^company$/i,
      /^product$/i,
    ];

    const vagueCompetitors = args.competitors.filter(comp =>
      tooVaguePatterns.some(pattern => pattern.test(comp.trim()))
    );

    if (vagueCompetitors.length > 0) {
      const guidance = `Competitor names are too vague (${vagueCompetitors.join(', ')}). Please provide specific company/product names (e.g., "Notion AI", "Perplexity AI", "ChatGPT").`;

      logger.warn('🚫 Vague competitor names rejected', {
        vagueCompetitors,
        providedCompetitors: args.competitors,
      });

      // ✅ AGENTIC FIX: Return guidance string to allow self-correction
      return `❌ ERROR: ${guidance}

👉 ACTION REQUIRED: Call 'web_search' to find specific product names.`;
    }

    // 🔧 CONTEXT ENRICHMENT: Build rich product context from project data
    let enrichedProductContext = args.productContext || '';
    let competitorContext: CompetitorAnalysisToolContext | null = null;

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
          competitorContext = ContextBuilder.forTool('analyze_competitors', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });

          // Build enriched product context for "us vs them" framing
          const contextParts: string[] = [];
          if (enrichedProductContext) contextParts.push(enrichedProductContext);
          if (competitorContext.projectName) contextParts.push(`Our Product: ${competitorContext.projectName}`);
          if (competitorContext.goals?.primary) contextParts.push(`Primary Goal: ${competitorContext.goals.primary}`);
          if (competitorContext.targetAudience?.demographics) contextParts.push(`Target Audience: ${competitorContext.targetAudience.demographics}`);
          if (competitorContext.targetAudience?.painPoints?.length) contextParts.push(`Key Pain Points: ${competitorContext.targetAudience.painPoints.join('; ')}`);
          if (competitorContext.competitors?.differentiators) contextParts.push(`Our Differentiator: ${competitorContext.competitors.differentiators}`);
          if (competitorContext.goals?.successMetrics?.length) contextParts.push(`Success Metrics: ${competitorContext.goals.successMetrics.join(', ')}`);

          enrichedProductContext = contextParts.join('\n');

          logger.info('🔧 Enriched product context for competitor analysis', {
            hasGoals: !!competitorContext.goals?.primary,
            hasAudience: !!competitorContext.targetAudience?.demographics,
            hasDifferentiators: !!competitorContext.competitors?.differentiators,
            contextLength: enrichedProductContext.length,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for competitor analysis', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    logger.info('🔍 Starting Competitor Analysis', {
      competitorCount: args.competitors.length,
      focusAreas: args.focusAreas || ['general'],
      hasEnrichedContext: enrichedProductContext.length > 0,
      targetCountry: args.targetCountry || null,
    });

    const analysisId = `analysis_${Date.now()}`;
    
    // ✅ DYNAMIC LIMIT: Get max competitors based on user's plan
    const trackingContext = getTrackingContext();
    let MAX_COMPETITORS = 5; // Fallback
    
    if (trackingContext.taskId) {
      try {
        const { Task } = require('../models/Task');
        const { AppDataSource } = require('../config/database');
        const taskRepo = AppDataSource.getRepository(Task);
        const task = await taskRepo.findOne({
          where: { id: trackingContext.taskId },
          relations: ['project', 'project.workspace', 'project.workspace.owner'],
        });
        
        if (task?.project?.workspace?.owner?.id) {
          const userId = task.project.workspace.owner.id;
          const workspaceId = task.project.workspace.id;
          const limits = await PlanConfigService.getLimitsForUser(userId, workspaceId);
          MAX_COMPETITORS = limits.maxCompetitorsPerAnalysis === -1 
            ? 20 // Enterprise: high limit
            : limits.maxCompetitorsPerAnalysis;
          
          logger.info('✅ Using plan-based competitor limit', {
            userId,
            maxCompetitors: MAX_COMPETITORS,
          });
        }
      } catch (error) {
        logger.warn('Could not get plan-based competitor limit, using default', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }
    
    const competitorsToAnalyze = args.competitors.slice(0, MAX_COMPETITORS);
    
    if (args.competitors.length > MAX_COMPETITORS) {
      logger.warn(`⚠️ Too many competitors (${args.competitors.length}). Limiting to ${MAX_COMPETITORS} based on your plan.`, {
        requested: args.competitors.length,
        analyzing: MAX_COMPETITORS,
        skipped: args.competitors.slice(MAX_COMPETITORS).join(', '),
        recommendation: 'Upgrade your plan to analyze more competitors simultaneously',
      });
    }
    
    // ✅ FIX: Analyze competitors in PARALLEL (not sequential) to avoid timeout
    // This reduces analysis time from ~70s to ~10s for 7 competitors
    logger.info('🚀 Analyzing competitors in parallel', {
      count: competitorsToAnalyze.length,
    });
    
    // 🛑 Check if task was cancelled/deleted before starting parallel analysis
    if (trackingContext.taskId) {
      const { AgentOrchestrator } = require('../services/AgentOrchestrator');
      if (await AgentOrchestrator.isTaskCancelled(trackingContext.taskId)) {
        logger.warn('🛑 Task was cancelled/deleted, aborting competitor analysis', {
          taskId: trackingContext.taskId,
          competitorCount: competitorsToAnalyze.length,
        });
        throw new Error('Task was cancelled or deleted');
      }
    }
    
    // 📊 Analyze competitors sequentially with progress tracking
    const competitorProfiles: CompetitorProfile[] = [];
    const allSourceReferences: Array<{ title: string; url: string; snippet: string }> = [];
    const totalCompetitors = competitorsToAnalyze.length;

    for (let i = 0; i < competitorsToAnalyze.length; i++) {
      const competitor = competitorsToAnalyze[i];

      // 📊 Emit progress: Analyzing competitor X of Y
      if (ctx?.workspaceId && ctx?.taskId) {
        const percentage = Math.round(20 + ((i / totalCompetitors) * 60));
        emitToWorkspace(ctx.workspaceId, 'task_progress', {
          taskId: ctx.taskId,
          progress: {
            stage: 'analyzing_competitors',
            message: `Analyzing competitor: ${competitor} (${i + 1}/${totalCompetitors})`,
            percentage,
            toolName: 'analyze_competitors',
          },
        });
      }

      // 🛑 Check cancellation before each competitor analysis
      if (trackingContext.taskId) {
        const { AgentOrchestrator } = require('../services/AgentOrchestrator');
        if (await AgentOrchestrator.isTaskCancelled(trackingContext.taskId)) {
          logger.warn('🛑 Task was cancelled/deleted during competitor analysis', {
            taskId: trackingContext.taskId,
            competitor,
          });
          throw new Error('Task was cancelled or deleted');
        }
      }

      const profileResult = await analyzeCompetitor(competitor, args.focusAreas || [], enrichedProductContext || undefined, args.targetCountry);
      competitorProfiles.push(profileResult.profile);
      // Collect unique source references across all competitors
      const seenUrls = new Set(allSourceReferences.map(s => s.url));
      for (const source of profileResult.sourceReferences) {
        if (!seenUrls.has(source.url)) {
          seenUrls.add(source.url);
          allSourceReferences.push(source);
        }
      }
    }

    logger.info('✅ All competitor profiles analyzed', {
      count: competitorProfiles.length,
    });

    // ========================================
    // PER-COMPETITOR GAP-FILL (T010)
    // ========================================
    // For competitors with incomplete data, run targeted follow-up searches
    let gapFillCallsUsed = 0;
    const MAX_GAP_FILL_CALLS = 4;

    for (const profile of competitorProfiles) {
      if (gapFillCallsUsed >= MAX_GAP_FILL_CALLS) break;

      const missingDescription = !profile.description || profile.description.length < 20;
      const missingPricing = !profile.pricing || profile.pricing === 'Unknown' || profile.pricing === 'N/A';
      const fewStrengths = profile.strengths.length < 2;
      const fewWeaknesses = profile.weaknesses.length < 2;

      if (!missingDescription && !missingPricing && !fewStrengths && !fewWeaknesses) {
        continue; // Profile is complete enough
      }

      logger.info('🔄 Gap-filling incomplete competitor profile', {
        competitor: profile.name,
        missingDescription,
        missingPricing,
        fewStrengths,
        fewWeaknesses,
      });

      try {
        // Targeted search for missing data
        if ((fewStrengths || fewWeaknesses) && gapFillCallsUsed < MAX_GAP_FILL_CALLS) {
          const reviewQuery = `${profile.name} review pros cons ${new Date().getFullYear()}`;
          const reviewResult = await SerperService.searchForAI(reviewQuery, { num: 5 }, trackingContext);
          gapFillCallsUsed++;

          // Extract strengths/weaknesses from search results using simple heuristics
          const reviewLines = reviewResult.split('\n').filter(l => l.trim().length > 0);
          for (const line of reviewLines) {
            const lower = line.toLowerCase();
            if ((lower.includes('pro') || lower.includes('strength') || lower.includes('advantage') || lower.includes('great')) && profile.strengths.length < 3) {
              const cleaned = line.replace(/^[\s\-\*•]+/, '').replace(/^(pros?|strengths?|advantages?)[\s:]+/i, '').trim();
              if (cleaned.length > 10 && cleaned.length < 150 && !profile.strengths.includes(cleaned)) {
                profile.strengths.push(cleaned);
              }
            }
            if ((lower.includes('con') || lower.includes('weakness') || lower.includes('disadvantage') || lower.includes('lacks')) && profile.weaknesses.length < 3) {
              const cleaned = line.replace(/^[\s\-\*•]+/, '').replace(/^(cons?|weaknesses?|disadvantages?)[\s:]+/i, '').trim();
              if (cleaned.length > 10 && cleaned.length < 150 && !profile.weaknesses.includes(cleaned)) {
                profile.weaknesses.push(cleaned);
              }
            }
          }
        }

        if (missingPricing && gapFillCallsUsed < MAX_GAP_FILL_CALLS) {
          const pricingQuery = `${profile.name} pricing plans ${new Date().getFullYear()}`;
          const pricingResult = await SerperService.searchForAI(pricingQuery, { num: 5 }, trackingContext);
          gapFillCallsUsed++;

          // Try to extract pricing from search results
          const pricingLines = pricingResult.split('\n');
          for (const line of pricingLines) {
            const priceMatch = line.match(/\$[\d,]+(?:\.\d{2})?(?:\s*[-–\/]\s*\$[\d,]+(?:\.\d{2})?)?(?:\s*\/\s*(?:mo|month|yr|year|user))?/i);
            if (priceMatch && (!profile.pricing || profile.pricing === 'Unknown' || profile.pricing === 'N/A')) {
              profile.pricing = priceMatch[0].trim();
              break;
            }
          }
        }
      } catch (gfErr) {
        logger.warn('⚠️ Per-competitor gap-fill failed', {
          competitor: profile.name,
          error: gfErr instanceof Error ? gfErr.message : String(gfErr),
        });
      }
    }

    if (gapFillCallsUsed > 0) {
      logger.info('✅ Per-competitor gap-fill completed', {
        callsUsed: gapFillCallsUsed,
        maxCalls: MAX_GAP_FILL_CALLS,
      });
    }

    // ========================================
    // LOCAL COMPETITOR DISCOVERY (targetCountry)
    // ========================================
    // If targetCountry is set, search for local competitors in that market
    if (args.targetCountry) {
      const existingNames = new Set(competitorProfiles.map(p => p.name.toLowerCase()));
      const productCategory = args.productContext || args.focusAreas?.join(' ') || 'similar companies';
      const localSearchQuery = `${productCategory} in ${args.targetCountry}`;

      logger.info('🌍 Searching for local competitors', {
        targetCountry: args.targetCountry,
        query: localSearchQuery,
      });

      try {
        const localResult = await SerperService.searchWithSources(localSearchQuery, { num: 10 }, trackingContext);

        // Extract company names from search results using AI
        const extractResp = await UnifiedAIService.complete({
          taskTitle: 'Extract local competitor names',
          taskDescription: `Extract company names from search results for ${args.targetCountry}`,
          workspaceId: trackingContext.workspaceId || undefined,
          agentId: trackingContext.agentId || undefined,
          taskId: trackingContext.taskId || undefined,
          systemPrompt: 'Extract company/product names from search results. Return a JSON array of strings with just the names. Only include actual companies, not generic terms.',
          userPrompt: `From these search results about "${localSearchQuery}", extract specific company/product names:\n\n${localResult.text}\n\nReturn as JSON array of strings. Max 5 names.`,
          priority: 'cost',
          temperature: 0.2,
          jsonMode: true,
        });

        let localNames: string[] = [];
        try {
          const repairResult = JSONRepair.repairAndParse(extractResp.content);
          if (repairResult.success) {
            const parsed = repairResult.data;
            localNames = Array.isArray(parsed) ? parsed : (parsed.names || parsed.companies || []);
          }
        } catch {
          logger.warn('⚠️ Could not parse local competitor names from AI response');
        }

        // Filter out already-analyzed competitors and generic names
        const newLocalNames = localNames
          .filter(name => typeof name === 'string' && name.length > 2)
          .filter(name => !existingNames.has(name.toLowerCase()))
          .slice(0, 3); // Limit to 3 additional local competitors

        if (newLocalNames.length > 0) {
          logger.info('🌍 Found new local competitors to analyze', {
            targetCountry: args.targetCountry,
            localCompetitors: newLocalNames,
          });

          for (const localComp of newLocalNames) {
            // Check plan limits
            if (competitorProfiles.length >= MAX_COMPETITORS) {
              logger.warn('⚠️ Reached max competitor limit, skipping remaining local competitors', {
                limit: MAX_COMPETITORS,
                skipped: localComp,
              });
              break;
            }

            const localProfile = await analyzeCompetitor(localComp, args.focusAreas || [], enrichedProductContext || undefined, args.targetCountry);
            localProfile.profile.isLocal = true;
            competitorProfiles.push(localProfile.profile);

            const seenUrls = new Set(allSourceReferences.map(s => s.url));
            for (const source of localProfile.sourceReferences) {
              if (!seenUrls.has(source.url)) {
                seenUrls.add(source.url);
                allSourceReferences.push(source);
              }
            }
          }

          logger.info('✅ Local competitor analysis completed', {
            targetCountry: args.targetCountry,
            localCompetitorsAdded: newLocalNames.length,
            totalCompetitors: competitorProfiles.length,
          });
        } else {
          logger.info('🌍 No new local competitors found beyond existing list', {
            targetCountry: args.targetCountry,
          });
        }

        // Add local search sources to reference list
        const seenUrls = new Set(allSourceReferences.map(s => s.url));
        for (const source of localResult.sources) {
          if (!seenUrls.has(source.url)) {
            seenUrls.add(source.url);
            allSourceReferences.push(source);
          }
        }
      } catch (localErr) {
        logger.warn('⚠️ Local competitor discovery failed', {
          targetCountry: args.targetCountry,
          error: localErr instanceof Error ? localErr.message : String(localErr),
        });
      }
    }

    // ✨ NEW: Validate analysis quality - warn but don't fail unless data is really bad
    const qualityIssues: string[] = [];
    
    competitorProfiles.forEach((profile) => {
      // Check 1: Must have a website (real companies have websites)
      // NOTE: Only count as issue if both website AND description are missing
      const hasWebsite = !!profile.website;
      const hasDescription = profile.description && profile.description.length >= 50;
      
      if (!hasWebsite && !hasDescription) {
        // Profile has almost no useful data
        qualityIssues.push(`${profile.name}: Missing both website URL and description`);
      }
      
      // Check 2: Pricing should not be generic ranges
      if (profile.pricing && profile.pricing.match(/\$\d+-\$\d+/)) {
        // This pattern like "$10-$20" suggests fabricated data
        logger.warn(`${profile.name}: Pricing looks generic/fabricated`, { pricing: profile.pricing });
      }
    });
    
    // If ALL profiles have critical issues, reject the analysis
    // Changed from 50% to 100% - be more forgiving
    if (qualityIssues.length === competitorProfiles.length && competitorProfiles.length > 0) {
      // All profiles are missing critical data
      const errorMsg = `❌ Analysis quality check failed. All ${competitorProfiles.length} profiles are missing critical data (no website AND no description):\n\n${qualityIssues.join('\n')}\n\nPlease ensure web_search is working properly and competitors are real companies with online presence.`;
      
      logger.error('❌ Competitor analysis quality check failed', {
        totalProfiles: competitorProfiles.length,
        issuesFound: qualityIssues.length,
        issues: qualityIssues,
      });
      
      throw new Error(errorMsg);
    } else if (qualityIssues.length > 0) {
      // Some issues but not critical - proceed with warning
      logger.warn('⚠️ Some competitor profiles have data quality issues (proceeding anyway)', {
        issuesFound: qualityIssues.length,
        totalProfiles: competitorProfiles.length,
        issues: qualityIssues,
      });
    }

    // 📊 Emit progress: Generating insights
    if (ctx?.workspaceId && ctx?.taskId) {
      emitToWorkspace(ctx.workspaceId, 'task_progress', {
        taskId: ctx.taskId,
        progress: {
          stage: 'generating_insights',
          message: 'Generating competitive analysis and insights...',
          percentage: 85,
          toolName: 'analyze_competitors',
        },
      });
    }

    // ✅ FIX: Generate comparison and SWOT in PARALLEL (independent operations)
    logger.info('🚀 Generating comparison and SWOT analysis in parallel');

    const [comparison, swot] = await Promise.all([
      generateComparison(competitorProfiles, enrichedProductContext || undefined),
      generateSWOT(competitorProfiles, enrichedProductContext || undefined),
    ]);

    logger.info('✅ Comparison and SWOT analysis completed');

    // 📊 Emit progress: Analysis complete
    if (ctx?.workspaceId && ctx?.taskId) {
      emitToWorkspace(ctx.workspaceId, 'task_progress', {
        taskId: ctx.taskId,
        progress: {
          stage: 'analysis_complete',
          message: `Competitor analysis complete for ${competitorProfiles.length} competitors`,
          percentage: 100,
          toolName: 'analyze_competitors',
        },
      });
    }

    const result: CompetitorAnalysisResult = {
      analysisId,
      competitorProfiles,
      comparison,
      opportunities: swot.opportunities,
      threats: swot.threats,
      recommendations: swot.recommendations,
    };

    const formatted = formatAnalysisResult(result, args.targetCountry);

    logger.info('✅ Competitor Analysis completed', {
      analysisId,
      competitorsAnalyzed: competitorProfiles.length,
      opportunitiesFound: swot.opportunities.length,
      sourceReferenceCount: allSourceReferences.length,
    });

    // Return formatted string with source references embedded as hidden JSON for extraction
    // DeliverableService can parse this to populate metadata.references
    if (allSourceReferences.length > 0) {
      return formatted + `\n\n<!-- EMOTIX_SOURCE_REFERENCES:${JSON.stringify(allSourceReferences)} -->`;
    }
    return formatted;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('❌ Competitor analysis failed', {
      error: errorMessage,
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw error instanceof Error ? error : new Error(errorMessage);
  }
}

/**
 * 🔍 Perform comprehensive web search for competitor information
 * Uses OpenAI Agent with web_search tool to get current, factual data
 * 
 * ✨ NEW: Multi-stage search for comprehensive data:
 * - Stage 1: Company overview + website
 * - Stage 2: Pricing + features
 * - Stage 3: User reviews + ratings
 */
async function searchCompetitorInfo(competitor: string, targetCountry?: string): Promise<{
  overview: string;
  pricingData: string;
  reviewsData: string;
  sourceReferences: Array<{ title: string; url: string; snippet: string }>;
}> {
  try {
    logger.info(`🔍 SearXNG searching for: ${competitor} (multi-stage)`);

    // 🛑 Check cancellation before each stage
    const searchContext = getTrackingContext();

    // ✨ STAGE 1: Company Overview + Website Discovery
    logger.info(`🔍 Stage 1: Searching for ${competitor} overview and website`);
    if (searchContext.taskId) {
      const { AgentOrchestrator } = require('../services/AgentOrchestrator');
      if (await AgentOrchestrator.isTaskCancelled(searchContext.taskId)) {
        throw new Error('Task was cancelled or deleted');
      }
    }

    const countrysuffix = targetCountry ? ` in ${targetCountry}` : '';
    const overviewQuery = `${competitor} official website company description products features${countrysuffix}`;
    const overviewResult = await SerperService.searchWithSources(overviewQuery, { num: 10 }, searchContext);

    // ✨ STAGE 2: Pricing Data
    logger.info(`🔍 Stage 2: Searching for ${competitor} pricing and plans`);
    if (searchContext.taskId) {
      const { AgentOrchestrator } = require('../services/AgentOrchestrator');
      if (await AgentOrchestrator.isTaskCancelled(searchContext.taskId)) {
        throw new Error('Task was cancelled or deleted');
      }
    }

    const pricingQuery = `${competitor} pricing plans subscription cost free trial`;
    const pricingResult = await SerperService.searchWithSources(pricingQuery, { num: 10 }, searchContext);

    // ✨ STAGE 3: User Reviews & Ratings
    logger.info(`🔍 Stage 3: Searching for ${competitor} user reviews and ratings`);
    if (searchContext.taskId) {
      const { AgentOrchestrator } = require('../services/AgentOrchestrator');
      if (await AgentOrchestrator.isTaskCancelled(searchContext.taskId)) {
        throw new Error('Task was cancelled or deleted');
      }
    }

    const reviewsQuery = `${competitor} user reviews ratings G2 Capterra Trustpilot`;
    const reviewsResult = await SerperService.searchWithSources(reviewsQuery, { num: 10 }, searchContext);

    // Collect unique sources across all stages
    const seenUrls = new Set<string>();
    const sourceReferences: Array<{ title: string; url: string; snippet: string }> = [];
    for (const result of [overviewResult, pricingResult, reviewsResult]) {
      for (const source of result.sources) {
        if (!seenUrls.has(source.url)) {
          seenUrls.add(source.url);
          sourceReferences.push(source);
        }
      }
    }

    logger.info(`✅ SearXNG search completed for: ${competitor} (3 stages, $0 cost, ${sourceReferences.length} sources)`);

    return {
      overview: overviewResult.text,
      pricingData: pricingResult.text,
      reviewsData: reviewsResult.text,
      sourceReferences,
    };
  } catch (error) {
    logger.error(`❌ Web search failed for ${competitor}`, {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return {
      overview: `Unable to fetch web information for ${competitor}. Error: ${error instanceof Error ? error.message : 'Unknown'}`,
      pricingData: 'Pricing data unavailable',
      reviewsData: 'Reviews unavailable',
      sourceReferences: [],
    };
  }
}

/**
 * Analyze a single competitor
 * ✅ NEW: Uses multi-stage web_search to get comprehensive, verifiable data
 */
async function analyzeCompetitor(
  competitor: string,
  focusAreas: string[],
  productContext?: string,
  targetCountry?: string
): Promise<{ profile: CompetitorProfile; sourceReferences: Array<{ title: string; url: string; snippet: string }> }> {
  // 🛑 Check if task was cancelled before starting competitor analysis
  const trackingContext = getTrackingContext();
  if (trackingContext.taskId) {
    const { AgentOrchestrator } = require('../services/AgentOrchestrator');
    if (await AgentOrchestrator.isTaskCancelled(trackingContext.taskId)) {
      logger.warn('🛑 Task was cancelled/deleted, aborting competitor analysis', {
        taskId: trackingContext.taskId,
        competitor,
      });
      throw new Error('Task was cancelled or deleted');
    }
  }

  // ✅ STEP 1: Multi-stage web search for comprehensive information
  const webSearchResults = await searchCompetitorInfo(competitor, targetCountry);

  // ✅ STEP 2: Extract structured data with citations
  const countryContext = targetCountry ? `\n**Target Country:** ${targetCountry} (prioritize local/regional data for this market)` : '';
  const analysisPrompt = `Analyze this competitor based on web search results: ${competitor}${countryContext}

**Web Search Data (Overview):**
${webSearchResults.overview}

**Web Search Data (Pricing):**
${webSearchResults.pricingData}

**Web Search Data (User Reviews):**
${webSearchResults.reviewsData}

${productContext ? `**Our Product Context:** ${productContext}` : ''}

**Focus areas:** ${focusAreas.length > 0 ? focusAreas.join(', ') : 'general overview'}

Based on the web search results above, provide a comprehensive analysis including:

1. **name**: Exact company/product name (string)
2. **website**: Official website home page URL ONLY (e.g. "https://www.notion.so"). DO NOT use sub-pages, listicles, blog posts, or search result pages. If not found, return null.
3. **description**: Company/product description from official sources (string)
4. **strengths**: Array of 3-5 key strengths based on actual data (array of strings)
5. **weaknesses**: Array of 3-5 weaknesses based on actual data (array of strings)
6. **keyFeatures**: Notable features from their actual product (array of strings)
7. **uxHighlights**: What they do well in user experience (array of strings)
8. **pricing**: Actual current pricing with details (string)
9. **targetAudience**: Based on their actual market positioning (string)
10. **sources**: Object with URLs found during search:
    - website: Official website URL
    - appStore: App Store URL if found
    - playStore: Play Store URL if found
    - g2: G2 profile URL if found
    - capterra: Capterra profile URL if found
    - crunchbase: Crunchbase profile URL if found
11. **userReviews**: Array of 2-3 actual user review quotes with sources:
    - quote: Exact user quote (string)
    - source: Where it was found (string, e.g., "App Store", "G2")
    - rating: User's rating if available (number, 1-5)
12. **marketData**: Market information if found:
    - fundingRaised: Total funding raised (string, e.g., "$50M")
    - monthlyUsers: Approximate monthly users (string, e.g., "1M+")
    - foundedYear: Year founded (string)

⚠️ CRITICAL RULES:
- Use ONLY factual information from the web search results
- Extract actual URLs whenever mentioned in search results
- Include real user review quotes with proper attribution
- If data is not found, use null or empty arrays (don't fabricate)
- Pricing must be actual pricing found in search results
- Website URL must be the official home page. Reject URLs containing "blog", "article", "best-of", "vs", "review".

Output as JSON matching this exact structure.`;

  // Reuse trackingContext from above
  const aiResp = await UnifiedAIService.complete({
    taskTitle: 'Analyze competitor with structured data extraction',
    taskDescription: `Extract structured data for ${competitor}`,
    workspaceId: trackingContext.workspaceId || undefined,
    agentId: trackingContext.agentId || undefined,
    taskId: trackingContext.taskId || undefined,
    systemPrompt: 'You are a professional competitive intelligence analyst. Extract ONLY factual information from web search results. Never fabricate data. Always include citations and URLs.',
    userPrompt: analysisPrompt,
    priority: 'cost',
    temperature: 0.3, // Lower temperature for more factual extraction
    jsonMode: true,
  });
  const response = { choices: [{ message: { content: aiResp.content } }] };

  // 🛡️ PRODUCTION: Use JSONRepair for robust profile parsing
  let profile: any = {};
  try {
    const content = response.choices[0]?.message?.content;
    if (!content || content.trim().length === 0) {
      throw new Error('OpenAI returned empty response');
    }
    
    const repairResult = JSONRepair.repairAndParse(content);
    if (repairResult.success) {
      profile = repairResult.data;
    } else {
      throw new Error(`JSON repair failed: ${repairResult.strategies.join(', ')}`);
    }
  } catch (parseError) {
    logger.error('❌ Failed to parse competitor profile JSON', {
      competitor,
      error: parseError instanceof Error ? parseError.message : 'Unknown parse error',
      rawContent: response.choices[0]?.message?.content?.substring(0, 200),
    });
    // Return minimal profile instead of failing completely
    profile = {
      name: competitor,
      description: 'Analysis failed - could not parse OpenAI response',
      strengths: [],
      weaknesses: [],
      keyFeatures: [],
      uxHighlights: [],
    };
  }

  // ✅ TYPE-SAFE ARRAY NORMALIZATION: Ensure all array fields are actual arrays
  const normalizeArray = (value: any): string[] => {
    if (Array.isArray(value)) {
      return value.map(item => typeof item === 'string' ? item : JSON.stringify(item));
    }
    if (typeof value === 'string') {
      return [value]; // Single string -> array
    }
    return []; // Invalid -> empty array
  };

  // ✅ TYPE SAFETY: Ensure string fields are always strings (not objects/arrays) - fixes [object Object] display bug
  const normalizeString = (value: any): string | undefined => {
    if (!value) return undefined;
    if (typeof value === 'string') return value;
    if (typeof value === 'object') return JSON.stringify(value, null, 2);
    return String(value);
  };

  // ✨ NEW: Normalize sources object
  const normalizeSources = (value: any): CompetitorProfile['sources'] => {
    if (!value || typeof value !== 'object') return undefined;
    return {
      website: normalizeString(value.website),
      appStore: normalizeString(value.appStore),
      playStore: normalizeString(value.playStore),
      g2: normalizeString(value.g2),
      capterra: normalizeString(value.capterra),
      crunchbase: normalizeString(value.crunchbase),
    };
  };

  // ✨ NEW: Normalize user reviews array
  const normalizeReviews = (value: any): CompetitorProfile['userReviews'] => {
    if (!Array.isArray(value)) return undefined;
    return value.map(review => ({
      quote: normalizeString(review.quote) || '',
      source: normalizeString(review.source) || '',
      rating: typeof review.rating === 'number' ? review.rating : undefined,
    })).filter(r => r.quote && r.source);
  };

  // ✨ NEW: Normalize market data object
  const normalizeMarketData = (value: any): CompetitorProfile['marketData'] => {
    if (!value || typeof value !== 'object') return undefined;
    return {
      fundingRaised: normalizeString(value.fundingRaised),
      monthlyUsers: normalizeString(value.monthlyUsers),
      foundedYear: normalizeString(value.foundedYear),
    };
  };

  return {
    profile: {
      name: profile.name || competitor,
      website: normalizeString(profile.website),
      description: profile.description || '',
      strengths: normalizeArray(profile.strengths),
      weaknesses: normalizeArray(profile.weaknesses),
      keyFeatures: normalizeArray(profile.keyFeatures),
      uxHighlights: normalizeArray(profile.uxHighlights),
      pricing: normalizeString(profile.pricing),
      targetAudience: normalizeString(profile.targetAudience),
      sources: normalizeSources(profile.sources),
      userReviews: normalizeReviews(profile.userReviews),
      marketData: normalizeMarketData(profile.marketData),
    },
    sourceReferences: webSearchResults.sourceReferences,
  };
}

/**
 * Convert a JSON object to readable markdown list format
 * Example: { "Company A": ["strength1", "strength2"] } -> **Company A:**\n- strength1\n- strength2
 */
function convertObjectToMarkdownList(obj: any): string {
  if (!obj || typeof obj !== 'object') {
    return 'No data available';
  }
  
  let markdown = '';
  
  for (const [key, value] of Object.entries(obj)) {
    markdown += `**${key}:**\n`;
    
    if (Array.isArray(value)) {
      value.forEach(item => {
        markdown += `- ${item}\n`;
      });
    } else if (typeof value === 'object') {
      // Nested object
      markdown += convertObjectToMarkdownList(value);
    } else {
      markdown += `${value}\n`;
    }
    
    markdown += '\n';
  }
  
  return markdown;
}

/**
 * Generate comparison matrix and insights
 */
async function generateComparison(
  competitors: CompetitorProfile[],
  productContext?: string
): Promise<CompetitorAnalysisResult['comparison']> {
  const competitorData = JSON.stringify(competitors, null, 2);
  const trackingContext = getTrackingContext();

  // ✅ FIX: Extract competitor names explicitly for clear instruction
  const competitorNames = competitors.map(c => c.name);

  const aiResp = await UnifiedAIService.complete({
    taskTitle: 'Compare competitors',
    taskDescription: `Compare ${competitors.length} competitors`,
    workspaceId: trackingContext.workspaceId || undefined,
    agentId: trackingContext.agentId || undefined,
    taskId: trackingContext.taskId || undefined,
    systemPrompt: `You are analyzing competitors. Create a comparison with this EXACT structure:

1. featureMatrix: Object mapping COMMON features to ALL competitors
   - Structure: { "Feature Name": { "CompetitorA": true/false, "CompetitorB": true/false, "CompetitorC": true/false, ... } }
   
   ⚠️ CRITICAL RULES FOR featureMatrix:
   - EVERY feature MUST have a value (true or false) for EVERY competitor
   - The competitors are: ${competitorNames.join(', ')}
   - So each feature object MUST have exactly ${competitorNames.length} keys
   - Values MUST be boolean: true = has feature, false = does not have feature
   - Pick 10-15 COMMON features that can be compared across ALL competitors
   - Features should be generic categories like: "AI-Powered Generation", "Custom Templates", "Team Collaboration", "Export Options", "Mobile App", "Free Trial", "API Access", etc.
   - DO NOT list competitor-specific unique features
   
   CORRECT Example (for 3 competitors):
   {
     "AI-Powered Generation": { "Pitchfy.ai": true, "Venngage": true, "QuillBot": false },
     "Custom Templates": { "Pitchfy.ai": true, "Venngage": true, "QuillBot": true },
     "Mobile App": { "Pitchfy.ai": false, "Venngage": true, "QuillBot": true }
   }
   
   WRONG Example (missing competitors):
   {
     "AI Concept Generator": { "Pitchfy.ai": true },  // ❌ Missing other competitors!
     "Infographic Maker": { "Venngage": true }        // ❌ Missing other competitors!
   }

2. strengthsComparison: Summary comparing all competitors' strengths (string)
3. weaknessesComparison: Summary comparing all competitors' weaknesses (string)

${productContext ? `Context: ${productContext}` : ''}

Output as valid JSON.`,
    userPrompt: `Generate comparison for these ${competitorNames.length} competitors:\n\nCompetitor Names: ${competitorNames.join(', ')}\n\nFull Data:\n${competitorData}\n\n⚠️ CRITICAL: Each feature in featureMatrix MUST have exactly ${competitorNames.length} keys (one for each competitor: ${competitorNames.join(', ')}). Do NOT create features that only apply to one competitor.`,
    priority: 'cost',
    temperature: 0.5,
    jsonMode: true,
  });
  const response = { choices: [{ message: { content: aiResp.content } }] };

  // 🛡️ PRODUCTION: Use JSONRepair for robust comparison parsing
  try {
    const content = response.choices[0]?.message?.content;
    if (!content || content.trim().length === 0) {
      throw new Error('OpenAI returned empty response for comparison');
    }
    
    const repairResult = JSONRepair.repairAndParse(content);
    if (!repairResult.success) {
      throw new Error(`JSON repair failed: ${repairResult.strategies.join(', ')}`);
    }
    
    const parsed = repairResult.data;
    
    // ✅ FIX: VALIDATION - Ensure featureMatrix uses competitor names, not numeric indices
    // AND ensure EVERY feature has ALL competitors
    if (parsed.featureMatrix && typeof parsed.featureMatrix === 'object') {
      let hasNumericKeys = false;
      let hasMissingCompetitors = false;
      
      for (const feature in parsed.featureMatrix) {
        const competitorKeys = Object.keys(parsed.featureMatrix[feature]);
        
        // Check if any keys are numeric (0, 1, 2, etc.)
        for (const key of competitorKeys) {
          if (/^\d+$/.test(key)) {
            hasNumericKeys = true;
            logger.warn('⚠️ Detected numeric keys in featureMatrix, attempting to fix', {
              feature,
              numericKey: key,
              expectedCompetitorNames: competitorNames,
            });
            
            // ✅ FIX: Map numeric indices to actual competitor names
            const numericIndex = parseInt(key, 10);
            if (numericIndex >= 0 && numericIndex < competitorNames.length) {
              const actualName = competitorNames[numericIndex];
              parsed.featureMatrix[feature][actualName] = parsed.featureMatrix[feature][key];
              delete parsed.featureMatrix[feature][key];
              logger.info(`✅ Fixed: Replaced numeric key "${key}" with "${actualName}"`);
            }
          }
        }
        
        // ✅ FIX: Ensure ALL competitors have a value for this feature
        for (const compName of competitorNames) {
          if (!(compName in parsed.featureMatrix[feature])) {
            hasMissingCompetitors = true;
            // Default to false if competitor not mentioned
            parsed.featureMatrix[feature][compName] = false;
            logger.info(`✅ Added missing competitor "${compName}" to feature "${feature}" with value false`);
          }
        }
      }
      
      if (hasNumericKeys) {
        logger.warn('⚠️ AI returned numeric keys in featureMatrix despite explicit instructions. Auto-fixed, but consider adjusting temperature or model.', {
          competitorNames,
        });
      }
      
      if (hasMissingCompetitors) {
        logger.warn('⚠️ AI did not include all competitors for some features. Auto-filled missing values with false.', {
          competitorNames,
        });
      }
    }
    
    // ✅ TYPE SAFETY: Ensure strengthsComparison and weaknessesComparison are markdown formatted
    // If OpenAI returns objects, convert them to readable markdown lists
    const strengthsComparison = typeof parsed.strengthsComparison === 'string' 
      ? parsed.strengthsComparison 
      : convertObjectToMarkdownList(parsed.strengthsComparison);
    
    const weaknessesComparison = typeof parsed.weaknessesComparison === 'string'
      ? parsed.weaknessesComparison
      : convertObjectToMarkdownList(parsed.weaknessesComparison);
    
    return {
      featureMatrix: parsed.featureMatrix || {},
      strengthsComparison,
      weaknessesComparison,
    };
  } catch (parseError) {
    logger.error('❌ Failed to parse comparison JSON', {
      error: parseError instanceof Error ? parseError.message : 'Unknown parse error',
      rawContent: response.choices[0]?.message?.content?.substring(0, 200),
    });
    // Return minimal comparison structure instead of failing
    return {
      featureMatrix: {},
      strengthsComparison: 'Comparison analysis failed - could not parse OpenAI response',
      weaknessesComparison: 'Comparison analysis failed - could not parse OpenAI response',
    };
  }
}

/**
 * Generate SWOT analysis and opportunities
 */
async function generateSWOT(competitorProfiles: CompetitorProfile[], productContext?: string): Promise<{
  opportunities: Array<{ title: string; description: string; impact: string }>;
  threats: Array<{ title: string; description: string; severity: string }>;
  recommendations: Array<{ title: string; description: string; priority: string; impact: string; effort: string; implementation: string[] }>;
}> {
  const competitorData = competitorProfiles.map(c => `
${c.name}:
- Strengths: ${c.strengths.join(', ')}
- Weaknesses: ${c.weaknesses.join(', ')}
- Features: ${c.keyFeatures.join(', ')}
`).join('\n');

  const trackingContext = getTrackingContext();

  const response = await UnifiedAIService.complete({
    taskTitle: 'Generate SWOT Analysis',
    taskDescription: 'Analyze competitors to identify opportunities and threats',
    workspaceId: trackingContext.workspaceId,
    agentId: trackingContext.agentId,
    taskId: trackingContext.taskId,
    systemPrompt: `You are an AI research assistant analyzing competitive data. Identify opportunities, threats, and strategic recommendations based on the provided search results${productContext ? ', framed against the given product context' : ''}.

${productContext ? `IMPORTANT: Frame ALL analysis through the lens of OUR product positioning. Every opportunity should be something WE can exploit. Every threat should be from THEIR perspective against US. Recommendations should be specific to OUR strategic advantage.` : ''}

CRITICAL: Return a valid JSON object with detailed structured arrays.

Structure:
{
  "opportunities": [
    { "title": "Short catchy title", "description": "Detailed explanation of the opportunity for OUR product...", "impact": "High/Medium/Low" }
  ],
  "threats": [
    { "title": "Short catchy title", "description": "Detailed explanation of how this threatens OUR position...", "severity": "High/Medium/Low" }
  ],
  "recommendations": [
    {
      "title": "Actionable strategy title",
      "description": "What WE should do based on competitor weaknesses and our strengths...",
      "priority": "Critical/High/Medium/Low",
      "impact": "High/Medium/Low",
      "effort": "High/Medium/Low",
      "implementation": ["Step 1", "Step 2", "Step 3"]
    }
  ]
}

Provide 3-5 items for each category. Be specific, actionable, and always tie back to our product's competitive position.`,
    userPrompt: `Analyze using this competitor data:\n\n${competitorData}\n\n${productContext ? `Our Product Context:\n${productContext}\n\nREMINDER: Every insight must be framed as "us vs them" — what can WE do better, where are THEY vulnerable, what threats do THEY pose to US.` : ''}`,
    priority: 'cost',
    temperature: 0.7, // Higher temperature for creativity
    jsonMode: true,
  });

  try {
    const repairResult = JSONRepair.repairAndParse(response.content);
    
    if (!repairResult.success) {
      throw new Error(`JSON repair failed: ${repairResult.strategies.join(', ')}`);
    }
    
    const parsed = repairResult.data;
    const defaults = { title: 'Unknown', description: '', impact: 'Medium', severity: 'Medium', priority: 'Medium', effort: 'Medium', implementation: [] };

    // Helper to normalize objects
    const normalizeOps = (arr: any) => Array.isArray(arr) ? arr.map((item: any) => typeof item === 'string' ? { ...defaults, title: item, description: item } : { ...defaults, ...item }) : [];
    const normalizeThreats = (arr: any) => Array.isArray(arr) ? arr.map((item: any) => typeof item === 'string' ? { ...defaults, title: item, description: item } : { ...defaults, ...item }) : [];
    const normalizeRecs = (arr: any) => Array.isArray(arr) ? arr.map((item: any) => typeof item === 'string' ? { ...defaults, title: item, description: item } : { ...defaults, ...item }) : [];

    return {
      opportunities: normalizeOps(parsed.opportunities),
      threats: normalizeThreats(parsed.threats),
      recommendations: normalizeRecs(parsed.recommendations),
    };
  } catch (error) {
    logger.error('❌ Failed to parse SWOT JSON', { error });
    return {
      opportunities: [],
      threats: [],
      recommendations: [],
    };
  }
}

/**
 * Format analysis result for agent
 * ✨ NEW: Enhanced with citations, URLs, and user reviews
 */
function formatAnalysisResult(result: CompetitorAnalysisResult, targetCountry?: string): string {
  let output = `# 🔍 COMPETITOR ANALYSIS REPORT\n\n`;

  output += `## Analysis Overview\n`;
  output += `- **Analysis ID:** ${result.analysisId}\n`;
  output += `- **Competitors Analyzed:** ${result.competitorProfiles.length}\n`;
  if (targetCountry) {
    const localCount = result.competitorProfiles.filter(p => p.isLocal).length;
    const globalCount = result.competitorProfiles.length - localCount;
    output += `- **Target Country:** ${targetCountry}\n`;
    output += `- **Global Competitors:** ${globalCount}\n`;
    output += `- **Local Competitors (${targetCountry}):** ${localCount}\n`;
  }
  output += `- **Opportunities Identified:** ${result.opportunities.length}\n`;
  output += `- **Threats Identified:** ${result.threats.length}\n\n`;

  // Competitor Profiles
  output += `## Competitor Profiles\n\n`;
  result.competitorProfiles.forEach((comp, idx) => {
    // Build scope label for local vs global when targetCountry is active
    const scopeLabel = targetCountry && comp.isLocal ? ` 🌍 Local (${targetCountry})` : (targetCountry ? ' 🌐 Global' : '');
    // ✨ NEW: Bold name with clickable URL
    if (comp.website) {
      output += `### ${idx + 1}. **[${comp.name}](${comp.website})**${scopeLabel}\n\n`;
    } else {
      output += `### ${idx + 1}. **${comp.name}**${scopeLabel}\n\n`;
    }
    
    output += `${comp.description}\n\n`;
    
    // ✨ NEW: Market Data Section
    if (comp.marketData && (comp.marketData.fundingRaised || comp.marketData.monthlyUsers || comp.marketData.foundedYear)) {
      output += `**Market Data:**\n`;
      if (comp.marketData.fundingRaised) output += `- 💰 Funding: ${comp.marketData.fundingRaised}\n`;
      if (comp.marketData.monthlyUsers) output += `- 👥 Monthly Users: ${comp.marketData.monthlyUsers}\n`;
      if (comp.marketData.foundedYear) output += `- 📅 Founded: ${comp.marketData.foundedYear}\n`;
      output += `\n`;
    }
    
    output += `**Strengths:**\n`;
    comp.strengths.forEach(s => output += `- ${s}\n`);
    output += `\n`;
    
    output += `**Weaknesses:**\n`;
    comp.weaknesses.forEach(w => output += `- ❌ ${w}\n`);
    output += `\n`;
    
    if (comp.keyFeatures.length > 0) {
      output += `**Key Features:**\n`;
      comp.keyFeatures.forEach(f => output += `- ${f}\n`);
      output += `\n`;
    }
    
    if (comp.uxHighlights.length > 0) {
      output += `**UX Highlights:**\n`;
      comp.uxHighlights.forEach(ux => output += `- 🎨 ${ux}\n`);
      output += `\n`;
    }
    
    if (comp.pricing) {
      output += `**Pricing:** ${comp.pricing}\n\n`;
    }
    
    if (comp.targetAudience) {
      output += `**Target Audience:** ${comp.targetAudience}\n\n`;
    }
    
    // ✨ NEW: User Reviews Section
    if (comp.userReviews && comp.userReviews.length > 0) {
      output += `**User Reviews:**\n`;
      comp.userReviews.forEach(review => {
        const ratingStars = review.rating ? ` (${review.rating}⭐)` : '';
        output += `> "${review.quote}" - *${review.source}${ratingStars}*\n\n`;
      });
    }
    
    // ✨ NEW: Sources Section with clickable links
    if (comp.sources) {
      output += `**Sources:**\n`;
      if (comp.sources.website) output += `- 🌐 [Official Website](${comp.sources.website})\n`;
      if (comp.sources.appStore) output += `- 📱 [App Store](${comp.sources.appStore})\n`;
      if (comp.sources.playStore) output += `- 🤖 [Play Store](${comp.sources.playStore})\n`;
      if (comp.sources.g2) output += `- 📊 [G2 Profile](${comp.sources.g2})\n`;
      if (comp.sources.capterra) output += `- 💼 [Capterra Profile](${comp.sources.capterra})\n`;
      if (comp.sources.crunchbase) output += `- 💰 [Crunchbase](${comp.sources.crunchbase})\n`;
      output += `\n`;
    }
    
    output += `---\n\n`;
  });

  // Comparison
  output += `## Competitive Comparison\n\n`;
  
  // ✨ NEW: Feature Matrix Table
  if (result.comparison.featureMatrix && Object.keys(result.comparison.featureMatrix).length > 0) {
    const features = Object.keys(result.comparison.featureMatrix);
    const allCompetitors = Array.from(new Set(
      features.flatMap(f => Object.keys(result.comparison.featureMatrix[f]))
    )).sort();

    if (allCompetitors.length > 0) {
      output += `### Feature Matrix\n\n`;
      output += `| Feature | ${allCompetitors.join(' | ')} |\n`;
      output += `|---|${allCompetitors.map(() => '---').join('|')}|\n`;
      
      features.forEach(feature => {
        output += `| ${feature} |`;
        allCompetitors.forEach(comp => {
          const val = result.comparison.featureMatrix[feature][comp];
          let cellDisplay = '';
          if (val === true || val === 'true' || val === 'Yes' || val === 'yes') {
            cellDisplay = 'Yes';
          } else if (val === false || val === 'false' || val === 'No' || val === 'no') {
            cellDisplay = 'No';
          } else if (!val) {
            cellDisplay = '-';
          } else {
            const valStr = String(val);
            const isCompetitorName = allCompetitors.some(c => c === valStr || valStr.includes(c));
            if (isCompetitorName) cellDisplay = 'Yes';
            else cellDisplay = valStr;
          }
          output += ` ${cellDisplay} |`;
        });
        output += `\n`;
      });
      output += `\n`;
    }
  }

  output += `### Strengths Analysis\n${result.comparison.strengthsComparison}\n\n`;
  output += `### Weaknesses Analysis\n${result.comparison.weaknessesComparison}\n\n`;

  // Opportunities
  output += `## Opportunities\n\n`;
  (result.opportunities as any[]).forEach((opp, idx) => {
    // Handle both string and structure object
    const title = typeof opp === 'object' ? opp.title || 'Opportunity' : opp;
    const desc = typeof opp === 'object' ? opp.description : '';
    const impact = typeof opp === 'object' && opp.impact ? ` (Impact: ${opp.impact})` : '';
    
    output += `${idx + 1}. **${title}**${impact}\n`;
    if (desc) output += `   ${desc}\n`;
  });
  output += `\n`;

  // Threats
  output += `## Threats\n\n`;
  (result.threats as any[]).forEach((threat, idx) => {
    const title = typeof threat === 'object' ? threat.title || 'Threat' : threat;
    const desc = typeof threat === 'object' ? threat.description : '';
    const severity = typeof threat === 'object' && threat.severity ? ` (Severity: ${threat.severity})` : '';
    
    output += `${idx + 1}. **${title}**${severity}\n`;
    if (desc) output += `   ${desc}\n`;
  });
  output += `\n`;

  // Recommendations
  output += `## Strategic Recommendations\n\n`;
  (result.recommendations as any[]).forEach((rec, idx) => {
    const title = typeof rec === 'object' ? rec.title || 'Recommendation' : rec;
    const desc = typeof rec === 'object' ? rec.description : '';
    const meta = typeof rec === 'object' ? `(Priority: ${rec.priority || 'Medium'} | Effort: ${rec.effort || 'Medium'})` : '';
    
    output += `${idx + 1}. **${title}** ${meta}\n`;
    if (desc) output += `   ${desc}\n`;
    if (typeof rec === 'object' && rec.implementation && rec.implementation.length > 0) {
      rec.implementation.forEach((step: string) => output += `   - ${step}\n`);
    }
  });

  return output;
}
