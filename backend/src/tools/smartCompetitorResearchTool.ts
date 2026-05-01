/**
 * 🔍 Smart Competitor Discovery & Analysis Tool
 * 
 * This is a META-TOOL that combines:
 * 1. Web search to FIND competitors (using Serper - 25x cheaper than OpenAI)
 * 2. Analysis of discovered competitors
 * 
 * Handles the full workflow so the agent doesn't have to orchestrate manually.
 */

import { logger } from '../config/logger';
import { executeAnalyzeCompetitors } from './competitorAnalysisTool';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { SearXNGService as SerperService } from '../services/SearXNGService';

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
 * Normalize competitor name for deduplication across search stages.
 * Strips common suffixes, parentheticals, lowercases, and trims.
 */
function normalizeCompetitorName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s*(inc\.?|llc\.?|ltd\.?|corp\.?|co\.?|gmbh|b\.v\.|s\.a\.?)\s*$/i, '')
    .replace(/\s*\(.*?\)\s*/g, '')
    .trim();
}

/**
 * Extract geographic tokens from a product description.
 * Returns matched country/region/city terms for use in search queries.
 */
function extractGeographicTokens(description: string): string[] {
  const GEO_PATTERNS = [
    // Countries
    /\b(Estonia|Latvia|Lithuania|Finland|Sweden|Norway|Denmark|Iceland|Netherlands|Belgium|Austria|Switzerland|Germany|France|Spain|Italy|Poland|Czech Republic|Hungary|Romania|Bulgaria|Ukraine|Russia|Turkey|Israel|UAE|Saudi Arabia|India|China|Japan|South Korea|Singapore|Australia|New Zealand|Brazil|Mexico|Canada|Argentina|Colombia|Chile|Nigeria|Kenya|South Africa|Egypt|Indonesia|Malaysia|Thailand|Philippines|Vietnam|Pakistan|Bangladesh)\b/gi,
    // Regions
    /\b(Baltic|Nordic|Nordics|Scandinavia|Scandinavian|DACH|Central Europe|Eastern Europe|Western Europe|Middle East|MENA|Southeast Asia|South Asia|APAC|Asia.Pacific|Latin America|LATAM|Sub.Saharan Africa|North Africa|East Africa|West Africa)\b/gi,
    // Major cities (non-US)
    /\b(Tallinn|Riga|Vilnius|Helsinki|Stockholm|Oslo|Copenhagen|Amsterdam|Berlin|Munich|Frankfurt|Paris|London|Madrid|Barcelona|Rome|Milan|Warsaw|Prague|Budapest|Bucharest|Kyiv|Istanbul|Tel Aviv|Dubai|Mumbai|Delhi|Bangalore|Shanghai|Beijing|Tokyo|Seoul|Singapore|Sydney|Melbourne|São Paulo|Mexico City|Toronto|Buenos Aires|Lagos|Nairobi|Johannesburg|Cairo|Jakarta|Kuala Lumpur|Bangkok)\b/gi,
  ];

  const found = new Set<string>();
  for (const pattern of GEO_PATTERNS) {
    const matches = description.match(pattern);
    if (matches) {
      for (const m of matches) found.add(m.trim());
    }
  }
  return Array.from(found);
}

export interface SmartCompetitorResearchArgs {
  domain: string; // e.g., "AI-powered decision-making tools"
  targetCount?: number; // How many competitors to find (default 5)
  focusAreas?: string[]; // What to analyze
  productContext?: string; // Your product for comparison
  targetCountry?: string; // Target country for location-aware analysis (e.g., "Germany", "Japan")
  targetProducts?: string[]; // 065 fix: explicit product names to compare (e.g., ["Slack", "Teams", "Discord"])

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
 * Execute Smart Competitor Research
 * Step 1: Web search to find competitors
 * Step 2: Analyze discovered competitors
 */
export async function executeSmartCompetitorResearch(
  args: SmartCompetitorResearchArgs
): Promise<string> {
  const trackingContext = getTrackingContext();
  const { workspaceId, taskId } = trackingContext;
  
  // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
  const ctx = args._workflowContext;

  // Helper to emit progress
  const emitProgress = (subStep: string, message: string, subProgress: number) => {
    if (workspaceId && taskId) {
      emitToWorkspace(workspaceId, 'task_progress', {
        taskId,
        progress: {
          stage: 'tool_execution',
          toolName: 'research_competitors',
          subStep,
          message,
          subProgress,
        },
      });
    }
  };

  try {
    // Dynamic domain and productContext from workflow context
    const domain = args.domain || ctx?.taskTitle || ctx?.projectName || 'SaaS productivity tools';
    const targetCount = args.targetCount || 5;
    const productContext = args.productContext || ctx?.taskDescription || ctx?.projectName || 'General software product';

    logger.info('🔍 Starting Smart Competitor Research', {
      domain: domain,
      targetCount: targetCount,
      hasWorkflowContext: !!ctx,
    });

    // ========================================
    // STEP 1: DISCOVER COMPETITORS (using Serper - 25x cheaper!)
    // ========================================
    logger.info('📊 Step 1: Discovering competitors via Serper web search');
    emitProgress('web_search', 'Searching the web for competitors...', 10);

    // Extract geographic tokens from product context for geo-aware search (US5)
    const geoTokens = extractGeographicTokens(productContext);
    const geoSuffix = geoTokens.length > 0 ? ` ${geoTokens.slice(0, 2).join(' ')}` : '';
    const geoLabel = geoTokens.length > 0 ? geoTokens.slice(0, 2).join(', ') : 'Global/US Market — geography not specified';

    if (geoTokens.length > 0) {
      logger.info('🌍 Geographic signals detected', { geoTokens, geoSuffix });
    }

    // 065 fix: use explicit product names when provided (e.g., "Slack vs Teams vs Discord")
    const targetProducts = args.targetProducts?.filter(p => p.trim().length > 0) ?? [];
    const searchQuery = targetProducts.length >= 2
      ? `${targetProducts.join(' vs ')} comparison review features pricing 2026${geoSuffix}`
      : `${domain}${geoSuffix} competitors alternative companies products ${targetCount} best`;

    if (targetProducts.length >= 2) {
      logger.info('🎯 Using explicit product names for comparison', { targetProducts });
    }
    logger.info('🌐 Executing Serper search for competitors');
    emitProgress('web_search', `Searching for ${targetProducts.length >= 2 ? targetProducts.join(' vs ') : `${targetCount} competitors in "${domain}"`}...`, 20);


    // 💰 SerperService handles cost tracking internally
    const searchOutput = await SerperService.searchForAI(searchQuery, { num: 20 }, trackingContext);
    
    logger.info('✅ Serper search completed', {
      outputLength: searchOutput.length,
    });
    emitProgress('web_search', 'Web search completed, processing results...', 40);

    // ========================================
    // STEP 2: EXTRACT COMPETITOR NAMES
    // ========================================
    logger.info('📝 Step 2: Extracting competitor names from search results');
    emitProgress('extracting', 'Extracting competitor names from search results...', 50);

    let competitorNames = await extractCompetitorNames(searchOutput);

    // Validate names: reject generic/vague words
    const INVALID_NAMES = new Set(['app', 'best', 'top', 'free', 'the', 'new', 'pro', 'tool', 'platform', 'software']);
    competitorNames = competitorNames.filter(n =>
      n.length >= 3 &&
      !INVALID_NAMES.has(n.toLowerCase()) &&
      !/^\d+$/.test(n) // Not just numbers
    );

    // If too few valid names, retry with refined query (FR-010: threshold raised to 5 for quality)
    if (competitorNames.length < 5) {
      logger.info('🔄 Too few competitors found (< 5), retrying with refined query', {
        found: competitorNames.length,
        originalQuery: searchQuery,
      });
      emitProgress('refining', 'Refining search to find more competitors...', 45);

      const refinedQuery = `best ${domain} apps companies 2026 reviews alternatives`;
      const refinedOutput = await SerperService.searchForAI(refinedQuery, { num: 20 }, trackingContext);
      const refinedNames = await extractCompetitorNames(refinedOutput);

      // Merge and deduplicate
      const allNames = [...competitorNames, ...refinedNames];
      const seen = new Set<string>();
      competitorNames = allNames.filter(n => {
        const normalized = normalizeCompetitorName(n);
        if (seen.has(normalized) || INVALID_NAMES.has(normalized) || n.length < 3 || /^\d+$/.test(n)) return false;
        seen.add(normalized);
        return true;
      });
    }

    // ========================================
    // STAGE 2: LISTICLE EXTRACTION (T008)
    // ========================================
    // Detect listicle URLs from search output and extract additional company names
    if (competitorNames.length < targetCount) {
      const listiclePatterns = /(?:https?:\/\/[^\s\]]+)(?=.*(?:best|top|alternatives|review|compare))/gi;
      const listicleKeywords = /(best|top\s+\d+|alternatives|review|compare)/i;
      // Check search output for listicle-like titles
      const searchLines = searchOutput.split('\n');
      const listicleLines = searchLines.filter(line => listicleKeywords.test(line)).slice(0, 3);

      if (listicleLines.length > 0) {
        logger.info('📰 Stage 2: Extracting from listicle-style results', {
          listicleCount: listicleLines.length,
          currentCompetitors: competitorNames.length,
        });
        emitProgress('listicle', 'Scanning review articles for additional competitors...', 52);

        // Extract competitor names from listicle snippets using existing pipeline
        const listicleText = listicleLines.join('\n');
        const listicleNames = await extractCompetitorNames(listicleText);
        const listicleValidated = listicleNames.filter(n =>
          n.length >= 3 &&
          !INVALID_NAMES.has(n.toLowerCase()) &&
          !/^\d+$/.test(n) &&
          !competitorNames.some(existing => normalizeCompetitorName(existing) === normalizeCompetitorName(n))
        );

        if (listicleValidated.length > 0) {
          competitorNames = [...competitorNames, ...listicleValidated];
          logger.info('✅ Stage 2: Additional competitors from listicles', {
            added: listicleValidated.length,
            total: competitorNames.length,
          });
        }
      }
    }

    // ========================================
    // STAGE 3: GAP-FILL REFINEMENT (T009)
    // ========================================
    // If still below target after Stage 1+2, try alternative query patterns
    if (competitorNames.length < targetCount) {
      logger.info('🔍 Stage 3: Gap-fill with alternative queries', {
        currentCount: competitorNames.length,
        targetCount,
      });
      emitProgress('gap_fill', 'Searching for additional competitors with alternative queries...', 55);

      const currentYear = new Date().getFullYear();
      const gapFillQueries = [
        `best ${domain} services companies reviews ${currentYear}`,
        `${domain} market leaders top companies`,
      ];
      // Add "vs alternatives" query if we have at least one competitor
      if (competitorNames.length > 0) {
        gapFillQueries.push(`${competitorNames[0]} vs alternatives`);
      }

      // Max 2 additional Serper calls for gap-filling
      let gapFillCalls = 0;
      for (const gfQuery of gapFillQueries) {
        if (competitorNames.length >= targetCount || gapFillCalls >= 2) break;
        try {
          const gfOutput = await SerperService.searchForAI(gfQuery, { num: 10 }, trackingContext);
          const gfNames = await extractCompetitorNames(gfOutput);
          const newNames = gfNames.filter(n =>
            n.length >= 3 &&
            !INVALID_NAMES.has(n.toLowerCase()) &&
            !/^\d+$/.test(n) &&
            !competitorNames.some(existing => normalizeCompetitorName(existing) === normalizeCompetitorName(n))
          );
          if (newNames.length > 0) {
            competitorNames = [...competitorNames, ...newNames];
            logger.info('✅ Stage 3: Gap-fill found additional competitors', {
              query: gfQuery,
              added: newNames.length,
              total: competitorNames.length,
            });
          }
          gapFillCalls++;
        } catch (gfErr) {
          logger.warn('⚠️ Gap-fill query failed', { query: gfQuery, error: gfErr instanceof Error ? gfErr.message : String(gfErr) });
          gapFillCalls++;
        }
      }
    }

    // ========================================
    // STAGE 4: MARKET LEADER SEARCH (T006)
    // ========================================
    // If still below 5 competitors for well-known markets, search for market leaders specifically
    if (competitorNames.length < Math.min(5, targetCount) && targetCount >= 5) {
      logger.info('🏆 Stage 4: Market leader search', {
        currentCount: competitorNames.length,
        targetCount,
      });
      emitProgress('market_leaders', 'Searching for market leaders...', 57);

      const currentYear = new Date().getFullYear();
      const stage4Queries = [
        `"${domain}" market leaders top companies ${currentYear}`,
        `best "${domain}" alternatives comparison ${currentYear}`,
      ];

      let stage4Calls = 0;
      for (const s4Query of stage4Queries) {
        if (competitorNames.length >= Math.min(5, targetCount) || stage4Calls >= 2) break;
        try {
          const s4Output = await SerperService.searchForAI(s4Query, { num: 10 }, trackingContext);
          const s4Names = await extractCompetitorNames(s4Output);
          const newNames = s4Names.filter(n =>
            n.length >= 3 &&
            !INVALID_NAMES.has(n.toLowerCase()) &&
            !/^\d+$/.test(n) &&
            !competitorNames.some(existing => normalizeCompetitorName(existing) === normalizeCompetitorName(n))
          );
          if (newNames.length > 0) {
            competitorNames = [...competitorNames, ...newNames];
            logger.info('✅ Stage 4: Market leader search found additional competitors', {
              query: s4Query,
              added: newNames.length,
              total: competitorNames.length,
            });
          }
          stage4Calls++;
        } catch (s4Err) {
          logger.warn('⚠️ Stage 4 query failed', { query: s4Query, error: s4Err instanceof Error ? s4Err.message : String(s4Err) });
          stage4Calls++;
        }
      }
    }

    // Deduplicate final list
    {
      const seen = new Set<string>();
      competitorNames = competitorNames.filter(n => {
        const normalized = normalizeCompetitorName(n);
        if (seen.has(normalized)) return false;
        seen.add(normalized);
        return true;
      });
    }

    // Cap at targetCount
    competitorNames = competitorNames.slice(0, targetCount);

    if (competitorNames.length === 0) {
      throw new Error(
        `No competitors found in search results. Search output: ${searchOutput.substring(0, 200)}...`
      );
    }

    // ========================================
    // QUALITY GATE (T011)
    // ========================================
    if (competitorNames.length < 5) {
      logger.warn('⚠️ Competitor quality gate: below minimum threshold', {
        count: competitorNames.length,
        minimum: 5,
        domain,
        stagesCompleted: 4,
      });
    }

    logger.info('✅ Extracted competitors (all stages)', {
      count: competitorNames.length,
      competitors: competitorNames,
    });
    emitProgress('extracting', `Found ${competitorNames.length} competitors: ${competitorNames.slice(0, 3).join(', ')}...`, 60);

    // ========================================
    // STEP 3: ANALYZE DISCOVERED COMPETITORS (with partial result fallback)
    // ========================================
    logger.info('🔬 Step 3: Analyzing discovered competitors');
    emitProgress('analyzing', `Analyzing ${competitorNames.length} competitors...`, 70);

    let analysis = '';
    let completedSteps = 2;

    try {
      analysis = await executeAnalyzeCompetitors({
        competitors: competitorNames,
        focusAreas: args.focusAreas || ['features', 'pricing', 'UX', 'user reviews'],
        productContext: productContext,
        targetCountry: args.targetCountry,
        _workflowContext: args._workflowContext,
      });
      completedSteps = 3;
    } catch (analyzeErr) {
      // Step 3 failed — return partial results from steps 1 & 2
      const errMsg = analyzeErr instanceof Error ? analyzeErr.message : String(analyzeErr);
      logger.warn('⚠️ Competitor analysis (step 3) failed — returning partial results from discovery', {
        error: errMsg,
        competitorsFound: competitorNames.length,
      });
      analysis = `\n## ⚠️ Detailed Analysis Unavailable\n\nCompetitor analysis timed out or failed: ${errMsg}\n\nThe competitor names above were discovered via web search and can be researched individually.\n`;
    }

    emitProgress('completing', 'Competitor research completed', 100);
    logger.info('✅ Smart Competitor Research completed', {
      competitorsFound: competitorNames.length,
      completedSteps,
    });

    // Prepend discovery summary to analysis
    const summary = `
# 🔍 Competitor Discovery & Analysis

## Discovery Summary

**Domain Searched:** ${domain}

**Market Focus:** ${geoLabel}

**Competitors Found:** ${competitorNames.length}

**Analysis Depth:** ${completedSteps === 3 ? 'Full (search + extraction + analysis)' : 'Partial (search + extraction only)'}

### Discovered Competitors:
${competitorNames.map((name, idx) => `${idx + 1}. **${name}**`).join('\n')}

---

`;

    return summary + analysis;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('❌ Smart competitor research failed', {
      error: errorMessage,
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw error instanceof Error ? error : new Error(errorMessage);
  }
}

/**
 * Extract competitor names from web search results using AI
 */
async function extractCompetitorNames(searchOutput: string): Promise<string[]> {
  // 🛡️ First, try to extract names directly from markdown-style lists
  // This is a fast fallback that doesn't require AI
  const markdownExtracted = extractFromMarkdown(searchOutput);
  if (markdownExtracted.length > 0) {
    logger.info('✅ Extracted competitors from markdown format (no AI needed)', {
      count: markdownExtracted.length,
      names: markdownExtracted,
    });
    return markdownExtracted;
  }

  // If markdown extraction failed, use AI
  const { UnifiedAIService } = require('../framework/integration/UnifiedAIService');
  const { JSONRepair } = require('../utils/jsonRepair');
  const trackingContext = getTrackingContext();

  try {
    const response = await UnifiedAIService.complete({
      taskTitle: 'Extract competitor names from search',
      taskDescription: 'Parse search results to extract real competitor names',
      workspaceId: trackingContext.workspaceId || undefined,
      agentId: trackingContext.agentId || undefined,
      taskId: trackingContext.taskId || undefined,
      systemPrompt: `You are a data extraction specialist. Extract only real, specific company/product names from text.

CRITICAL RULES:
1. Output MUST be a valid JSON array of strings.
2. Extract ONLY specific brand/product names (e.g., "Notion", "ChatGPT", "Peloton").
3. DO NOT extract list titles like "Top 10 Tools", "Best Alternatives", "List of companies".
4. DO NOT extract generic terms like "freelance marketplace", "AI tool".
5. DO NOT extract sentences or common English words (e.g., "What", "See", "How").
6. DO NOT extract dev agencies, consulting firms, or software development companies (e.g., "Fitness App Solutions", "Web Design Agency"). Only extract PRODUCT companies that end users buy/use.
7. Focus on companies that SELL PRODUCTS or SERVICES directly to end users or businesses.

Example INVALID output: ["Top 10 AI Tools", "What", "Fitness App Solutions", "Digital Marketing Agency"]
Example VALID output: ["Peloton", "Fitbod", "Nike Training Club", "MyFitnessPal"]`,
      userPrompt: `Extract competitor names from this search result:

${searchOutput}

Output as JSON array: ["Name 1", "Name 2", ...]`,
      model: 'gemini-2.0-flash-exp', // Fast, smart model
      jsonMode: true,
    });

    // Validated parsing using JSONRepair
    const rawNames = JSONRepair.repairArray(response.content);
    
    // 🛡️ Filter garbage names
    const cleanNames = rawNames
      .map((name: string) => name.trim())
      // Remove if too long (likely a sentence/title)
      .filter((name: string) => name.length < 50)
      // Remove listicle titles - improved regex
      .filter((name: string) => !/^(top|best|list of|the top|the best)\s/i.test(name))
      // Remove digits at start if it looks like a list item "1. Name"
      .map((name: string) => name.replace(/^\d+\.\s*/, ''))
      // Remove single common English words that are never company names
      .filter((name: string) => !SINGLE_WORD_BLOCKLIST.has(name.toLowerCase()))
      // Remove dev agencies / consultancies (not actual product competitors)
      .filter((name: string) => !DEV_AGENCY_PATTERN.test(name))
      // Remove names ending in "Solutions", "Services", etc. (B2B service companies, not products)
      .filter((name: string) => !SERVICE_COMPANY_SUFFIX.test(name))
      // Deduplicate
      .filter((value: string, index: number, self: string[]) => self.indexOf(value) === index);

    if (cleanNames.length > 0) {
      logger.info('✅ Extracted valid competitors via AI', {
        count: cleanNames.length,
        names: cleanNames,
      });
      return cleanNames;
    }

    throw new Error('No valid names found after filtering');

  } catch (error) {
     logger.warn('⚠️ AI extraction failed, falling back to basic extraction', {
      error: error instanceof Error ? error.message : 'Unknown',
    });

    // 🔧 FALLBACK: Try regex-based extraction from common search result patterns
    // Look for capitalized multi-word names (brand names) in the search output
    const brandNamePattern = /(?:^|\s)([A-Z][a-z]+(?:\s[A-Z][a-z]+){0,2}(?:\.\w+)?)\b/g;
    const candidates: string[] = [];
    let regexMatch;

    while ((regexMatch = brandNamePattern.exec(searchOutput)) !== null) {
      const name = regexMatch[1].trim();
      if (name.length >= 3 && name.length <= 40) {
        candidates.push(name);
      }
    }

    // Deduplicate and take top entries by frequency
    const frequency = new Map<string, number>();
    for (const name of candidates) {
      frequency.set(name, (frequency.get(name) || 0) + 1);
    }

    const sortedByFreq = [...frequency.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 8);

    const validated = validateCompetitorNames(sortedByFreq);

    if (validated.length > 0) {
      logger.info('✅ Regex fallback extracted competitors', {
        count: validated.length,
        names: validated,
      });
      return validated;
    }

    return [];
  }
}

/**
 * Extract competitor names from markdown-style lists
 * Handles formats like:
 * ### 1. Company Name (Serper format)
 * 1. **Name** - description
 * - Name: description
 * * **Name**
 */
function extractFromMarkdown(text: string): string[] {
  const names: string[] = [];
  let match;
  
  // Pattern 1: Serper format "### 1. Company Name" or "### 2. Product Inc"
  const serperHeaderPattern = /###\s*\d+\.\s*([^\n]+)/gm;
  while ((match = serperHeaderPattern.exec(text)) !== null) {
    const name = match[1].trim();
    // Clean up any trailing markdown or URLs
    const cleanName = name.split(' - ')[0].split(' | ')[0].trim();
    if (cleanName.length > 2) {
      names.push(cleanName);
    }
  }
  
  if (names.length > 0) {
    return validateCompetitorNames(names);
  }
  
  // Pattern 2: "1. **Name**" or "- **Name**"
  const boldPattern = /(?:^|\n)(?:\d+\.|-|\*)\s*\*\*([^*]+)\*\*/gm;
  while ((match = boldPattern.exec(text)) !== null) {
    names.push(match[1].trim());
  }
  
  if (names.length > 0) {
    return validateCompetitorNames(names);
  }
  
  // Pattern 3: "- Name: description" or "* Name: description"
  const colonPattern = /(?:^|\n)(?:\d+\.|-|\*)\s*([^:\n]+):/gm;
  while ((match = colonPattern.exec(text)) !== null) {
    const name = match[1].trim();
    // Filter out Serper-specific headers and common patterns
    const skipPatterns = [
      'URL', 'Brief', 'Description', 'Website', 'Features', 'Name',
      'Published', 'Source', 'Q', 'Products', 'Founders', 'Founded',
      'Industry', 'Headquarters', 'CEO', 'Sales', 'Subsidiaries',
      'Related People', 'Date', 'Areas Of Involvement'
    ];
    if (!skipPatterns.some(p => name.toLowerCase() === p.toLowerCase())) {
      names.push(name);
    }
  }
  
  return validateCompetitorNames(names);
}

/**
 * Single common English words that are NEVER real company/product names.
 * Catches garbage like "What", "See", "How", "Get", etc. from LLM hallucinations.
 */
const SINGLE_WORD_BLOCKLIST = new Set([
  'what', 'who', 'how', 'why', 'when', 'where', 'which',
  'the', 'this', 'that', 'these', 'those',
  'see', 'get', 'use', 'try', 'find', 'make', 'take', 'give', 'know', 'help',
  'best', 'top', 'free', 'new', 'pro', 'good', 'great', 'more', 'most',
  'app', 'tool', 'platform', 'software', 'service', 'system', 'solution',
  'here', 'there', 'also', 'just', 'like', 'with', 'from', 'into',
  'and', 'but', 'for', 'not', 'all', 'can', 'had', 'has', 'her', 'his',
  'our', 'out', 'own', 'too', 'was', 'were', 'will', 'you', 'your',
  'its', 'let', 'may', 'say', 'she', 'two', 'way',
  'merchants', 'users', 'customers', 'clients', 'companies', 'people',
  'pricing', 'features', 'market', 'data', 'about', 'home', 'blog',
]);

/**
 * Pattern for dev agencies / consultancies / service providers that are NOT product competitors.
 * Also catches generic "[Domain] Solutions/Services" patterns.
 */
const DEV_AGENCY_PATTERN = /\b(agency|agencies|consulting|consultancy|development\s+(?:company|firm|studio|shop)|web\s+design|app\s+development|software\s+(?:development|house|studio)|digital\s+(?:agency|marketing)|freelance|outsourcing)\b/i;

/**
 * Names ending with "Solutions" or "Services" are almost always B2B service companies,
 * not consumer/SaaS products. Exception: well-known brands explicitly allowed.
 */
const SERVICE_COMPANY_SUFFIX = /\b(solutions|services|technologies|systems|enterprises|group|associates|partners|labs)\s*$/i;

/**
 * Validate and filter competitor names
 */
// Company suffixes that validate a name is likely a real company (bypass word count check)
const COMPANY_SUFFIXES = ['Inc', 'LLC', 'Ltd', 'Corp', 'Co', 'GmbH', 'B.V.', 'S.A.', 'Inc.', 'LLC.', 'Ltd.', 'Corp.'];

function validateCompetitorNames(names: any[]): string[] {
  const seen = new Set<string>(); // Track duplicates (case-insensitive)

  return names.filter((name: any) => {
      if (typeof name !== 'string') return false;

      // 🛑 FIX: Aggressive Pre-cleaning and Validation
      // 1. Strip markdown characters (*, #, -, [], ())
      let cleanName = name.replace(/[\*#\[\]]/g, '').trim();

      // 2. Remove leading "X. " numbering (e.g., "1. Company")
      cleanName = cleanName.replace(/^\d+[\.\)]\s*/, '');

      // 3. Strip parenthetical content before validation (e.g., "Notion (Founded 2016)" → "Notion")
      cleanName = cleanName.replace(/\s*\(.*?\)\s*/g, '').trim();

      if (cleanName.length < 2) return false;
      if (cleanName.length > 60) return false; // Company names are rarely this long

      // 4. Check if name has a company suffix (bypasses word count validation)
      const hasCompanySuffix = COMPANY_SUFFIXES.some(suffix =>
        cleanName.endsWith(suffix) || cleanName.endsWith(suffix + '.')
      );

      // 5. Word Count Check (AFTER stripping parentheticals): applied only if no company suffix
      const wordCount = cleanName.split(/\s+/).length;
      if (!hasCompanySuffix && wordCount > 6) return false;

      // 6. Start Character Check: Valid names start with letters (A-Z)
      if (!/^[a-zA-Z]/.test(cleanName)) return false;

      const lowerName = cleanName.toLowerCase();

      // 🛑 FIX: Reject variations of "Name" that slip through regex extraction
      if (lowerName === 'name' || lowerName === 'name:' || lowerName.startsWith('name:')) {
        return false;
      }

      // Reject generic patterns
      const genericPatterns = [
        /^company\s*[a-z0-9]$/i,
        /^competitor\s*[a-z0-9]$/i,
        /^tool\s*[a-z0-9]$/i,
        /^app\s*[a-z0-9]$/i,
        /^product\s*[a-z0-9]$/i,
        /^example\s*/i,
        /^sample\s*/i,
        /^name$/i,
        /^url$/i,
        /^brief$/i,
        /^website$/i,
        /^description$/i,
      ];

      if (genericPatterns.some((pattern) => pattern.test(cleanName))) {
        return false;
      }

      // 🛑 FIX: Reject known irrelevant domain services (not actual product competitors)
      const irrelevantDomains = [
        /^name\.com$/i,
        /^domain/i,
        /^hosting/i,
        /^registrar/i,
      ];
      if (irrelevantDomains.some((pattern) => pattern.test(cleanName))) {
        return false;
      }

      // 🛑 FIX: Reject Article/Listicle Titles (e.g., "Top 10 Tools", "Best Alternatives")
      const articleTitlePatterns = [
        /^\d+\s+(best|top|greatest|awesome)/i, // "10 Best..."
        /^(the\s+)?\d+\s+(best|top)/i, // "The 5 Top..."
        /^best\s/i, // "Best Invoicing Software", "Best Personal Training"
        /^(the\s+)?best\s/i, // "The Best Personal"
        /alternatives/i, // "X Alternatives"
        /competitors/i, // "X Competitors"
        /guide/i, // "Guide to..."
        /review/i, // "X Review"
        /vs/i, // "X vs Y"
        /^\d{4}$/, // FIXED: Only reject names that ARE entirely a year (not "Notion 2016")
        /list\s+of/i,
        /comparison/i,
        /best\s+ai/i, // "Best AI..."
        /top\s+ai/i, // "Top AI..."
        /how\s+to/i, // "How to..."
        /\bapps?\b$/i, // Ends with "App" or "Apps" — e.g. "Training Apps"
        /\bsoftware\b$/i, // Ends with "Software" — e.g. "Best Invoicing Software"
        /\btools?\b$/i, // Ends with "Tool" or "Tools" — e.g. "Core Invoicing Tools"
        /\bplatforms?\b$/i, // Ends with "Platform" or "Platforms"
        /\bbusinesses?\b$/i, // "Small Businesses"
        /\bfreelancers?\b$/i, // "Freelancers"
        /outlook\s+\d{4}/i, // "Market Outlook 2025-2032"
        /\n/, // Contains newlines — garbled text like "Experience\nDiscover"
      ];

      if (articleTitlePatterns.some((pattern) => pattern.test(cleanName))) {
        return false;
      }

      // 🛑 FIX: Reject single common words that are never company names
      if (SINGLE_WORD_BLOCKLIST.has(lowerName)) {
        return false;
      }

      // 🛑 FIX: Reject dev agencies / consultancies (not product competitors)
      if (DEV_AGENCY_PATTERN.test(cleanName)) {
        return false;
      }

      // 🛑 FIX: Reject names ending in "Solutions", "Services", etc. (B2B service companies)
      if (SERVICE_COMPANY_SUFFIX.test(cleanName)) {
        return false;
      }

      // 🛑 FIX: Reject very short names (1-2 chars) or common first names used as single words
      // Single words <= 4 chars are almost never product names (but allow known brands via bypass)
      if (wordCount === 1 && cleanName.length <= 4) {
        return false;
      }

      // 🛑 FIX: Reject duplicates (case-insensitive)
      const normalizedName = lowerName;
      if (seen.has(normalizedName)) {
        return false;
      }
      seen.add(normalizedName);

      return true;
  });
}

