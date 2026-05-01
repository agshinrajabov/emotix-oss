/**
 * Market Validation Tool — "Validate your startup idea with real market evidence"
 *
 * Orchestrates the full validation flow:
 * 1. Generate site-specific search queries
 * 2. Execute batch searches across Reddit, HN, G2, ProductHunt, etc.
 * 3. Classify evidence by sentiment, type, and relevance
 * 4. Compute 5-dimension validation scores
 * 5. Generate opinionated recommendations
 * 6. Persist ValidationReport + EvidenceItems
 * 7. Return structured card data
 *
 * Branch: 052-market-validation-engine
 */

import { AppDataSource } from '../config/database';
import { logger } from '../config/logger';
import { CostTrackingService } from '../services/CostTrackingService';
import { MarketSearchService } from '../services/MarketSearchService';
import { ValidationScoringService, ClassifiedEvidence } from '../services/ValidationScoringService';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { ValidationReport, ValidationReportStatus } from '../models/ValidationReport';
import { EvidenceItem } from '../models/EvidenceItem';
import { Project } from '../models/Project';
import { emitToWorkspace } from '../websocket/WebSocketService';

interface MarketValidationArgs {
  ideaDescription: string;
  focusAreas?: string[];
  sourceCategories?: string[];
  _workflowContext?: {
    taskId?: string;
    taskTitle?: string;
    projectId?: string;
    projectName?: string;
    workspaceId?: string;
    agentRole?: string;
    project?: any;
  };
}

function emitProgress(
  workspaceId: string | undefined,
  sessionId: string | undefined,
  reportId: string,
  stage: string,
  message: string,
  percentage: number,
  currentSource?: string,
  resultsFound?: number,
) {
  if (workspaceId) {
    emitToWorkspace(workspaceId, 'session:validation-progress', {
      reportId,
      sessionId,
      stage,
      message,
      percentage,
      currentSource,
      resultsFound,
    });
  }
}

/** Maximum wall-clock time for a single validation run (5 minutes). */
const MAX_VALIDATION_TIME_MS = 5 * 60 * 1000;

/**
 * Check whether the validation has exceeded its time budget.
 * Returns true if we should abort and return partial results.
 */
function isTimedOut(startTime: number): boolean {
  return Date.now() - startTime > MAX_VALIDATION_TIME_MS;
}

export async function executeMarketValidation(args: MarketValidationArgs): Promise<string> {
  const startTime = Date.now();
  const ctx = args._workflowContext;
  const workspaceId = ctx?.workspaceId;
  const projectId = ctx?.projectId;

  logger.info('validate_market tool context', {
    hasWorkflowContext: !!ctx,
    projectId: projectId || 'MISSING',
    workspaceId: workspaceId || 'MISSING',
    contextKeys: ctx ? Object.keys(ctx) : [],
  });

  if (!args.ideaDescription || args.ideaDescription.trim().length < 5) {
    return JSON.stringify({
      error: true,
      message: 'Please describe your startup idea in more detail. What problem are you solving, and for whom?',
    });
  }

  // Check for vague input — only block if extremely minimal (2 words or less)
  // Short but clear inputs like "AI-powered fitness coaching app" (4 words) are valid
  const words = args.ideaDescription.trim().split(/\s+/);
  if (words.length <= 2) {
    return JSON.stringify({
      error: false,
      clarificationNeeded: true,
      message: `Your idea "${args.ideaDescription}" is quite brief. Could you provide more detail?\n\n1. What specific problem are you solving?\n2. Who is your target audience?\n\nExample: "AI-powered invoice management for freelancers who struggle with late payments"`,
    });
  }

  const reportRepo = AppDataSource.getRepository(ValidationReport);
  const evidenceRepo = AppDataSource.getRepository(EvidenceItem);

  // Create initial report record
  let report: ValidationReport | null = null;
  if (projectId && workspaceId) {
    try {
      report = reportRepo.create({
        projectId,
        workspaceId,
        userId: ctx?.taskId || projectId, // Best effort — tool context may not have userId
        ideaDescription: args.ideaDescription,
        status: 'running' as ValidationReportStatus,
      });
      report = await reportRepo.save(report);
    } catch (err) {
      logger.warn('⚠️ Could not persist validation report to DB', {
        error: err instanceof Error ? err.message : 'Unknown',
      });
    }
  }

  const reportId = report?.id || 'temp';

  try {
    // ── Stage 1: Generate & execute searches ──────────────────────────
    emitProgress(workspaceId, undefined, reportId, 'searching', 'Generating targeted search queries...', 5);

    const queries = MarketSearchService.generateQueries(args.ideaDescription);

    emitProgress(workspaceId, undefined, reportId, 'searching', `Searching ${queries.length} sources across Reddit, HN, G2, ProductHunt, and more...`, 10);

    let allResults = await MarketSearchService.executeSearches(
      queries,
      workspaceId ? { workspaceId } : undefined,
      (stage, source, resultsFound) => {
        emitProgress(workspaceId, undefined, reportId, 'searching', `Searching ${source}...`, 10 + Math.min(30, resultsFound), source, resultsFound);
      },
    );

    // Adaptive deepening for underrepresented sources
    const deepeningResults = await MarketSearchService.deepenUnderrepresented(
      allResults,
      args.ideaDescription,
      workspaceId ? { workspaceId } : undefined,
    );
    if (deepeningResults.length > 0) {
      allResults = [...allResults, ...deepeningResults];
    }

    // T015: Retry failed sources — sources with 0 results get broader queries
    const sourceCoveragePreRetry = MarketSearchService.getSourceCoverage(allResults);
    const failedSources = Object.entries(sourceCoveragePreRetry.bySource)
      .filter(([_, count]) => count === 0)
      .map(([source]) => source as import('../models/EvidenceItem').EvidenceSourceCategory);
    if (failedSources.length > 0 && !isTimedOut(startTime)) {
      const retryResults = await MarketSearchService.retryFailedQueries(
        failedSources,
        args.ideaDescription,
        workspaceId ? { workspaceId } : undefined,
      );
      if (retryResults.length > 0) {
        allResults = [...allResults, ...retryResults];
      }
    }

    const sourceCoverage = MarketSearchService.getSourceCoverage(allResults);

    // ── Timeout check after search stage ────────────────────────────────
    if (isTimedOut(startTime)) {
      logger.warn('Validation timeout after search stage — returning partial results', { reportId, elapsedMs: Date.now() - startTime });
      if (report) {
        await reportRepo.update(report.id, { status: 'partial' as ValidationReportStatus, executionTimeMs: Date.now() - startTime, evidenceStats: sourceCoverage });
      }
      return JSON.stringify({
        reportId: report?.id,
        status: 'partial',
        message: 'Validation timed out during evidence analysis. Search results were collected but scoring is incomplete.',
        evidenceStats: sourceCoverage,
        executionTimeMs: Date.now() - startTime,
        ideaDescription: args.ideaDescription,
      });
    }

    emitProgress(workspaceId, undefined, reportId, 'analyzing', `Found ${sourceCoverage.totalResults} results from ${sourceCoverage.sourcesWithResults} sources. Analyzing evidence...`, 45);

    // ── Stage 2: Classify evidence ────────────────────────────────────
    const classified = await ValidationScoringService.classifyEvidence(
      allResults,
      args.ideaDescription,
      workspaceId,
    );

    // Filter to relevant evidence (relevanceScore >= 0.15)
    // Lowered from 0.3 to keep more evidence; competitor-specific filter handles quality
    let relevantEvidence = classified.filter((e) => e.relevanceScore >= 0.15);

    // T002: Competitor-specific relevance check via LLM
    // Verify that items classified as "competitor" are actual software/products in the same market
    const competitorEvidence = relevantEvidence.filter((e) => e.evidenceType === 'competitor');
    const nonCompetitorEvidence = relevantEvidence.filter((e) => e.evidenceType !== 'competitor');
    if (competitorEvidence.length > 0 && !isTimedOut(startTime)) {
      try {
        const competitorTitles = competitorEvidence.map((e, i) => ({ idx: i, title: e.sourceTitle, url: e.sourceUrl }));
        const verifyResponse = await UnifiedAIService.complete({
          taskTitle: 'Competitor Relevance Verification',
          taskDescription: 'Verify competitor results are actual products/services',
          workspaceId,
          systemPrompt: 'You are a market research analyst. For each result, determine if it is an actual software product, platform, or service that competes with the given idea. Return JSON array only.',
          userPrompt: `Startup idea: "${args.ideaDescription}"

For each result, answer YES or NO — is this an actual software product, platform, or service that competes with the idea above?

Results:
${JSON.stringify(competitorTitles, null, 2)}

Return JSON array: [{ "idx": number, "isCompetitor": boolean }]
Ensure all string values are properly JSON-escaped.`,
          jsonMode: true,
          priority: 'speed',
          forceModel: 'gemini-flash',
          temperature: 0.1,
          maxTokens: 1000,
        });

        let verifications: Array<{ idx: number; isCompetitor: boolean }> = [];
        try {
          const parsed = JSON.parse(verifyResponse.content);
          verifications = Array.isArray(parsed) ? parsed : (parsed.items || parsed.results || []);
        } catch {
          // If parsing fails, keep all competitors
          verifications = competitorEvidence.map((_, i) => ({ idx: i, isCompetitor: true }));
        }

        const filteredCompetitors = competitorEvidence.filter((_, i) => {
          const v = verifications.find((vr) => vr.idx === i);
          return v ? v.isCompetitor : true; // Keep if not verified (fail-open)
        });

        const removedCount = competitorEvidence.length - filteredCompetitors.length;
        if (removedCount > 0) {
          logger.info('Competitor relevance filter removed irrelevant results', {
            originalCount: competitorEvidence.length,
            removedCount,
            keptCount: filteredCompetitors.length,
          });
        }

        relevantEvidence = [...nonCompetitorEvidence, ...filteredCompetitors];
      } catch (err) {
        logger.warn('Competitor relevance check failed, keeping all competitors', {
          error: err instanceof Error ? err.message : 'Unknown',
        });
        // Fail-open: keep all competitors if verification fails
      }
    }

    // ── Timeout check after classification stage ─────────────────────────
    if (isTimedOut(startTime)) {
      logger.warn('Validation timeout after classification stage — returning partial results', { reportId, elapsedMs: Date.now() - startTime, evidenceCount: relevantEvidence.length });
      if (report) {
        await reportRepo.update(report.id, { status: 'partial' as ValidationReportStatus, executionTimeMs: Date.now() - startTime, evidenceStats: sourceCoverage });
      }
      return JSON.stringify({
        reportId: report?.id,
        status: 'partial',
        message: 'Validation timed out during scoring. Evidence was classified but scores are incomplete.',
        evidenceStats: sourceCoverage,
        evidenceCount: relevantEvidence.length,
        executionTimeMs: Date.now() - startTime,
        ideaDescription: args.ideaDescription,
      });
    }

    emitProgress(workspaceId, undefined, reportId, 'scoring', `${relevantEvidence.length} relevant evidence items classified. Computing validation scores...`, 65);

    // ── Stage 3: Compute scores ───────────────────────────────────────
    const scores = ValidationScoringService.computeScores(relevantEvidence, args.ideaDescription);
    const overall = ValidationScoringService.computeOverallScore(scores, relevantEvidence.length);

    // ── Timeout check after scoring stage ─────────────────────────────────
    if (isTimedOut(startTime)) {
      logger.warn('Validation timeout after scoring stage — returning partial results with scores but no recommendations', { reportId, elapsedMs: Date.now() - startTime });
      if (report) {
        await reportRepo.update(report.id, {
          status: 'partial' as ValidationReportStatus,
          overallScore: overall.score,
          overallLabel: overall.label,
          scores,
          evidenceStats: sourceCoverage,
          executionTimeMs: Date.now() - startTime,
        });
      }
      return JSON.stringify({
        reportId: report?.id,
        status: 'partial',
        message: 'Validation timed out before generating recommendations. Scores are available but recommendations are missing.',
        overallScore: overall.score,
        overallLabel: overall.label,
        scores: {
          demandStrength: { score: scores.demandStrength.score, label: scores.demandStrength.label, justification: scores.demandStrength.justification },
          competitionDensity: { score: scores.competitionDensity.score, label: scores.competitionDensity.label, justification: scores.competitionDensity.justification },
          willingnessToPay: { score: scores.willingnessToPay.score, label: scores.willingnessToPay.label, justification: scores.willingnessToPay.justification },
          marketTiming: { score: scores.marketTiming.score, label: scores.marketTiming.label, justification: scores.marketTiming.justification },
          accessibility: { score: scores.accessibility.score, label: scores.accessibility.label, justification: scores.accessibility.justification },
        },
        recommendations: [],
        evidenceStats: sourceCoverage,
        executionTimeMs: Date.now() - startTime,
        ideaDescription: args.ideaDescription,
      });
    }

    emitProgress(workspaceId, undefined, reportId, 'generating_recommendations', `Score: ${overall.score}/10 (${overall.label}). Generating recommendations...`, 80);

    // ── Stage 4: Generate recommendations ─────────────────────────────
    const recommendations = await ValidationScoringService.generateRecommendations(
      scores,
      relevantEvidence,
      args.ideaDescription,
      workspaceId,
    );

    emitProgress(workspaceId, undefined, reportId, 'generating_recommendations', 'Finalizing validation report...', 95);

    // ── Stage 5: Source diversity check ──────────────────────────────
    // Count unique source categories that have actual evidence (not just search results)
    const evidenceSourceCategories = new Set(relevantEvidence.map((e) => e.sourceCategory));
    // 062 fix: lowered from 3 to 2 — with domain keyword searches, fewer distinct categories are tagged
    const diversityThreshold = 2;
    const hasSufficientDiversity = evidenceSourceCategories.size >= diversityThreshold;
    const sourceWarning = !hasSufficientDiversity
      ? `Limited source diversity -- only ${evidenceSourceCategories.size} of 9 source categories returned results`
      : undefined;

    // ── Stage 6: Persist to DB ────────────────────────────────────────
    const executionTimeMs = Date.now() - startTime;

    // Save evidence items to DB
    const savedEvidenceIds: string[] = [];
    if (report) {
      for (const ev of relevantEvidence) {
        try {
          const item = evidenceRepo.create({
            reportId: report.id,
            sourceCategory: ev.sourceCategory,
            sourceUrl: ev.sourceUrl,
            sourceTitle: ev.sourceTitle,
            snippet: ev.snippet.substring(0, 2000),
            publishedAt: ev.publishedAt,
            sentiment: ev.sentiment,
            relevanceScore: ev.relevanceScore,
            evidenceType: ev.evidenceType,
            metadata: ev.metadata,
          });
          const saved = await evidenceRepo.save(item);
          savedEvidenceIds.push(saved.id);
        } catch (err) {
          logger.warn('⚠️ Failed to save evidence item', {
            error: err instanceof Error ? err.message : 'Unknown',
          });
        }
      }

      // Link evidence IDs to score justifications
      const evidenceByType = new Map<string, string[]>();
      for (let i = 0; i < relevantEvidence.length && i < savedEvidenceIds.length; i++) {
        const type = relevantEvidence[i].evidenceType;
        if (!evidenceByType.has(type)) evidenceByType.set(type, []);
        evidenceByType.get(type)!.push(savedEvidenceIds[i]);
      }

      scores.demandStrength.evidenceIds = [
        ...(evidenceByType.get('complaint') || []).slice(0, 3),
        ...(evidenceByType.get('discussion') || []).slice(0, 2),
      ];
      scores.competitionDensity.evidenceIds = (evidenceByType.get('competitor') || []).slice(0, 3);
      scores.willingnessToPay.evidenceIds = [
        ...(evidenceByType.get('pricing') || []).slice(0, 2),
        ...(evidenceByType.get('review') || []).slice(0, 2),
      ];
      scores.marketTiming.evidenceIds = [
        ...(evidenceByType.get('launch') || []).slice(0, 2),
        ...(evidenceByType.get('funding') || []).slice(0, 2),
      ];

      // Update report — use evidence-based diversity check
      // 062 fix: wrap in try/catch to prevent reports stuck at "partial"
      const finalStatus: ValidationReportStatus = hasSufficientDiversity ? 'completed' : 'partial';
      try {
        await reportRepo.update(report.id, {
          status: finalStatus,
          overallScore: overall.score,
          overallLabel: overall.label,
          scores,
          recommendations,
          evidenceStats: sourceCoverage,
          searchQueries: queries.map((q) => q.query),
          executionTimeMs,
        });
      } catch (updateErr) {
        logger.error('Failed to update report with full data, retrying with status only', {
          reportId: report.id, error: updateErr instanceof Error ? updateErr.message : 'Unknown',
        });
        // Retry with just status + score so the report doesn't stay stuck
        try {
          await reportRepo.update(report.id, { status: finalStatus, overallScore: overall.score, overallLabel: overall.label, executionTimeMs });
        } catch (retryErr) {
          logger.error('Report status update retry also failed', { reportId: report.id });
        }
      }

      // Update project marketContext (with incremental merge)
      if (projectId) {
        try {
          const projectRepo = AppDataSource.getRepository(Project);
          const existingProject = await projectRepo.findOne({ where: { id: projectId } });
          const existingCtx = existingProject?.marketContext ?? null;

          // Merge competitors: deduplicate by name, keep existing + add new
          const newCompetitors = relevantEvidence
            .filter((e) => e.evidenceType === 'competitor')
            .map((e) => ({ name: e.sourceTitle.substring(0, 100), url: e.sourceUrl, lastSeen: new Date().toISOString().split('T')[0] }));

          const existingCompetitorNames = new Set(
            (existingCtx?.knownCompetitors ?? []).map((c) => c.name.toLowerCase()),
          );
          const mergedCompetitors = [
            ...(existingCtx?.knownCompetitors ?? []),
            ...newCompetitors.filter((c) => !existingCompetitorNames.has(c.name.toLowerCase())),
          ].slice(0, 20);

          // Determine demand trend by comparing with previous report score
          let demandTrend: 'growing' | 'stable' | 'declining' = 'stable';
          const previousReport = await reportRepo.findOne({
            where: { projectId, status: 'completed' as ValidationReportStatus },
            order: { createdAt: 'DESC' },
            select: ['id', 'overallScore'],
          });
          if (previousReport?.overallScore != null && report?.id !== previousReport.id) {
            const delta = overall.score - previousReport.overallScore;
            if (delta > 0.5) demandTrend = 'growing';
            else if (delta < -0.5) demandTrend = 'declining';
          }

          // Extract pricing benchmarks from evidence metadata
          const pricingEvidence = relevantEvidence.filter((e) => e.evidenceType === 'pricing');
          const pricingBenchmarks: { low?: number; median?: number; high?: number; currency?: string } = { ...(existingCtx?.pricingBenchmarks ?? {}) };
          if (pricingEvidence.length > 0) {
            const prices = pricingEvidence
              .map((e) => e.metadata?.price as number | undefined)
              .filter((p): p is number => typeof p === 'number' && p > 0);
            if (prices.length > 0) {
              prices.sort((a, b) => a - b);
              pricingBenchmarks.low = prices[0];
              pricingBenchmarks.high = prices[prices.length - 1];
              pricingBenchmarks.median = prices[Math.floor(prices.length / 2)];
              pricingBenchmarks.currency = 'USD';
            }
          }

          // Build update payload: marketContext + session name from idea description
          const updatePayload: Record<string, any> = {
            marketContext: {
              lastValidationScore: overall.score,
              lastValidationDate: new Date().toISOString(),
              knownCompetitors: mergedCompetitors,
              pricingBenchmarks,
              demandTrend,
              keyFindings: recommendations.slice(0, 3).map((r) => r.title),
              totalValidations: (existingCtx?.totalValidations || 0) + 1,
              watchEnabled: existingCtx?.watchEnabled ?? false,
            },
          };

          // Use the idea description as the session/project name instead of "Session 3/19/2026"
          const currentName = existingProject?.name || '';
          const isDefaultName = !currentName || /^Session\s+\d/i.test(currentName);
          if (isDefaultName) {
            updatePayload.name = args.ideaDescription.substring(0, 80);
          }

          await projectRepo.update(projectId, updatePayload);
        } catch (err) {
          logger.warn('Failed to update project marketContext', {
            error: err instanceof Error ? err.message : 'Unknown',
          });
        }
      }
    }

    // ── Stage 7: Return card data ─────────────────────────────────────

    // ── T026 [US9]: Actual evidence counts for summary text ──
    const actualTotalCollected = classified.length;
    const actualSourcesSearched = sourceCoverage.sourcesSearched;
    const actualEvidenceDisplayed = Math.min(relevantEvidence.length, 50);
    const competitorCount = relevantEvidence.filter(e => e.evidenceType === 'competitor').length;
    const demandSignalCount = relevantEvidence.filter(e => ['complaint', 'discussion', 'feature_request'].includes(e.evidenceType)).length;

    // ── T027 [US10]: Dynamic report opening text based on score range ──
    const ideaName = args.ideaDescription.substring(0, 80);
    let reportSummary: string;
    if (overall.score >= 7) {
      reportSummary = `Strong demand signals found for "${ideaName}". ${demandSignalCount} discussions and ${actualEvidenceDisplayed} evidence items across ${actualSourcesSearched} sources confirm active market interest.`;
    } else if (overall.score >= 4) {
      const tension = competitorCount > 3
        ? `demand exists but ${competitorCount} competitors already serve this space`
        : demandSignalCount < 3
          ? `some market activity detected but only ${demandSignalCount} direct demand signals found`
          : `moderate interest detected with ${demandSignalCount} demand signals across ${actualSourcesSearched} sources`;
      reportSummary = `Mixed signals for "${ideaName}". ${tension}.`;
    } else {
      const concern = demandSignalCount === 0
        ? `No active demand discussions found across ${actualSourcesSearched} sources`
        : competitorCount > 5
          ? `${competitorCount} established competitors dominate this space with limited unmet demand`
          : `Only ${demandSignalCount} demand signals found from ${actualTotalCollected} total results analyzed`;
      reportSummary = `Limited market evidence for "${ideaName}". ${concern}.`;
    }

    const cardData = {
      reportId: report?.id,
      overallScore: overall.score,
      overallLabel: overall.label,
      // T027: Dynamic opening text
      reportSummary,
      scores: {
        demandStrength: { score: scores.demandStrength.score, label: scores.demandStrength.label, justification: scores.demandStrength.justification },
        competitionDensity: { score: scores.competitionDensity.score, label: scores.competitionDensity.label, justification: scores.competitionDensity.justification },
        willingnessToPay: { score: scores.willingnessToPay.score, label: scores.willingnessToPay.label, justification: scores.willingnessToPay.justification },
        marketTiming: { score: scores.marketTiming.score, label: scores.marketTiming.label, justification: scores.marketTiming.justification },
        accessibility: { score: scores.accessibility.score, label: scores.accessibility.label, justification: scores.accessibility.justification },
      },
      recommendations: recommendations.map((r) => ({
        type: r.type,
        title: r.title,
        body: r.body,
        priority: r.priority,
      })),
      evidence: relevantEvidence.slice(0, 50).map((e) => ({
        sourceCategory: e.sourceCategory,
        sourceUrl: e.sourceUrl,
        sourceTitle: e.sourceTitle,
        snippet: e.snippet.substring(0, 300),
        publishedAt: e.publishedAt?.toISOString() || null,
        sentiment: e.sentiment,
        relevanceScore: e.relevanceScore,
        evidenceType: e.evidenceType,
      })),
      evidenceStats: sourceCoverage,
      evidenceShown: actualEvidenceDisplayed,
      // T004 + T026: Metadata for transparency — actual counts through the pipeline
      totalEvidenceCollected: actualTotalCollected,
      sourcesSearched: actualSourcesSearched,
      evidenceDisplayed: actualEvidenceDisplayed,
      demandSignalCount,
      competitorCount,
      sourceWarning,
      searchQueries: queries.map((q) => q.query),
      executionTimeMs,
      ideaDescription: args.ideaDescription,
      projectId: projectId || undefined,
    };

    // ── Cost tracking (non-critical — failures are logged and swallowed) ──
    try {
      // SearXNG is self-hosted (zero cost), but we still track the query volume
      // for observability. If we were using Serper, cost would be ~$0.001/query.
      const searchQueryCount = queries.length;
      await CostTrackingService.logApiCall({
        apiType: 'tool_call',
        model: 'searxng-search',
        inputTokens: 0,
        outputTokens: 0,
        executionTimeMs,
        status: 'success',
        workspaceId: workspaceId || '',
        taskId: ctx?.taskId,
        taskTitle: 'Market Validation',
        toolCallCount: searchQueryCount,
        toolNames: ['market_validation'],
      });
    } catch (costErr) {
      logger.debug('Cost tracking failed for market validation (non-critical)', {
        error: costErr instanceof Error ? costErr.message : 'Unknown',
      });
    }

    logger.info('Market validation complete', {
      reportId: report?.id,
      overallScore: overall.score,
      evidenceCount: relevantEvidence.length,
      executionTimeMs,
    });

    return JSON.stringify(cardData);
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : 'Unknown error';
    // Log the full error (including stack) for debugging, but never expose it to the user
    logger.error('Market validation failed', {
      error: rawMsg,
      stack: error instanceof Error ? error.stack : undefined,
      reportId,
      elapsedMs: Date.now() - startTime,
    });

    if (report) {
      try {
        await reportRepo.update(report.id, {
          status: 'failed' as ValidationReportStatus,
          executionTimeMs: Date.now() - startTime,
        });
      } catch (dbErr) {
        logger.warn('Failed to update report status to failed', {
          error: dbErr instanceof Error ? dbErr.message : 'Unknown',
        });
      }
    }

    // Sanitize error message for user — strip stack traces and internal paths
    const safeMsg = rawMsg.length > 200 ? rawMsg.substring(0, 200) + '...' : rawMsg;
    const userMessage = safeMsg.includes('/') || safeMsg.includes('\\') || safeMsg.includes('at ')
      ? 'An internal error occurred during market validation.'
      : safeMsg;

    return JSON.stringify({
      error: true,
      message: `Market validation encountered an error: ${userMessage}. Some sources may have been unavailable. Please try again.`,
      reportId: report?.id,
      executionTimeMs: Date.now() - startTime,
    });
  }
}
