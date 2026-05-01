import { logger } from '../config/logger';
import { AppDataSource } from '../config/database';
import { Integration } from '../models/Integration';
import { Deliverable } from '../models/Deliverable';
import { MetaAdsService, MetaCampaignObjective } from '../services/MetaAdsService';

/**
 * Meta Ads Campaign Creation Tool
 * Allows agents to structure and deploy Meta Ads campaigns
 *
 * Enhanced with:
 * - Workflow context injection for accessing project integrations
 * - Auto-enrichment from Persona deliverables
 * - Direct publishing to Meta when integration is connected
 */
export const createMetaAdsCampaignTool = () => {
  return {
    type: 'function' as const,
    function: {
      name: 'create_meta_ads_campaign',
      description: `Create and structure a Meta Ads (Facebook/Instagram) campaign.

USE THIS TOOL WHEN:
- Creating new Meta/Facebook/Instagram ad campaigns
- Defining target audiences and demographic segments
- Setting up ad sets and creative assets for social media marketing
- Planning social media advertising strategy

FEATURES:
- If Meta Ads integration is connected, can publish directly to Meta
- Auto-enriches targeting from Persona deliverables in the project
- Returns campaign structure for review before publishing

NOT FOR:
- General web search (use web_search)
- Landing page design (use create_landing_page)
- Budget management (unless part of a campaign structure)`,
      parameters: {
        type: 'object' as const,
        properties: {
          campaignName: {
            type: 'string' as const,
            description: 'Name of the campaign (e.g., "Fitness App - Q1 User Growth")',
          },
          objective: {
            type: 'string' as const,
            enum: ['OUTCOME_AWARENESS', 'OUTCOME_TRAFFIC', 'OUTCOME_ENGAGEMENT', 'OUTCOME_LEADS', 'OUTCOME_APP_PROMOTION', 'OUTCOME_SALES'],
            description: 'The primary goal of the campaign (Meta API v19+ objectives)',
          },
          targetAudience: {
            type: 'object' as const,
            properties: {
              locations: { type: 'array', items: { type: 'string' }, description: 'Target countries/regions' },
              ageRange: {
                type: 'object',
                properties: {
                  min: { type: 'number', description: 'Minimum age (18-65)' },
                  max: { type: 'number', description: 'Maximum age (18-65)' },
                },
                description: 'Target age range'
              },
              interests: { type: 'array', items: { type: 'string' }, description: 'Interest-based targeting' },
              behaviors: { type: 'array', items: { type: 'string' }, description: 'Behavior-based targeting' },
            },
            required: ['locations', 'interests'],
            description: 'Target audience specification (can be auto-enriched from Persona deliverables)',
          },
          budget: {
            type: 'object' as const,
            properties: {
              amount: { type: 'number', description: 'Budget amount in cents (e.g., 5000 = $50.00)' },
              type: { type: 'string', enum: ['daily', 'lifetime'], description: 'Budget type' },
              currency: { type: 'string', description: 'Currency code (e.g., USD)' },
            },
            required: ['amount', 'type'],
            description: 'Campaign budget configuration',
          },
          adSets: {
            type: 'array' as const,
            items: {
              type: 'object' as const,
              properties: {
                name: { type: 'string' },
                placements: { type: 'array', items: { type: 'string' }, description: 'Ad placements (e.g., facebook_feed, instagram_stories)' },
                headline: { type: 'string' },
                adCopy: { type: 'string' },
                callToAction: { type: 'string', description: 'CTA button type' },
                imageUrl: { type: 'string', description: 'Optional image URL for the ad' },
                linkUrl: { type: 'string', description: 'Destination URL' },
              },
              required: ['name', 'headline', 'adCopy'],
            },
            description: 'Ad sets with creative content',
          },
          publishToMeta: {
            type: 'boolean' as const,
            description: 'If true and Meta Ads integration is connected, creates the campaign in Meta Ads Manager. Default: false (draft mode)',
          },
          enrichFromPersona: {
            type: 'boolean' as const,
            description: 'If true, auto-enriches targeting from Persona deliverables in the project. Default: true',
          },
        },
        required: ['campaignName', 'objective', 'targetAudience', 'budget', 'adSets'],
        additionalProperties: false,
      },
    },
  };
};

interface MetaAdsCampaignArgs {
  campaignName: string;
  objective: string;
  targetAudience: {
    locations: string[];
    ageRange?: { min: number; max: number } | string;
    interests: string[];
    behaviors?: string[];
  };
  budget: {
    amount: number;
    type: 'daily' | 'lifetime';
    currency?: string;
  } | number; // Support legacy number format
  adSets: Array<{
    name: string;
    headline: string;
    adCopy: string;
    callToAction?: string;
    placements?: string[];
    imageUrl?: string;
    linkUrl?: string;
  }>;
  publishToMeta?: boolean;
  enrichFromPersona?: boolean;
  // Workflow context (injected by the agent execution system)
  _workflowContext?: {
    workspaceId?: string;
    projectId?: string;
    taskId?: string;
    agentId?: string;
  };
  agent?: any;
}

/**
 * Execute the create_meta_ads_campaign tool
 *
 * This enhanced version:
 * 1. Checks for Persona deliverables in the project and auto-enriches targeting
 * 2. If publishToMeta=true and integration exists, creates real campaign
 * 3. Returns structured campaign data with status
 */
export const executeCreateMetaAdsCampaignTool = async (args: MetaAdsCampaignArgs): Promise<any> => {
  const {
    campaignName,
    objective,
    targetAudience,
    budget,
    adSets,
    publishToMeta = false,
    enrichFromPersona = true,
    _workflowContext,
    agent
  } = args;

  logger.info('Agent creating Meta Ads campaign', {
    agentId: agent?.id,
    campaignName,
    objective,
    publishToMeta,
    hasWorkflowContext: !!_workflowContext,
  });

  // Validate critical fields
  if (!campaignName || !objective) {
    throw new Error('Missing critical Meta Ads campaign fields: campaignName and objective are required');
  }

  // Normalize budget to object format
  const normalizedBudget = typeof budget === 'number'
    ? { amount: budget * 100, type: 'daily' as const, currency: 'USD' }
    : { ...budget, currency: budget.currency || 'USD' };

  // Normalize age range
  let normalizedAgeRange = { min: 18, max: 65 };
  if (targetAudience.ageRange) {
    if (typeof targetAudience.ageRange === 'string') {
      const match = targetAudience.ageRange.match(/(\d+)[-–](\d+)/);
      if (match) {
        normalizedAgeRange = { min: parseInt(match[1]), max: parseInt(match[2]) };
      }
    } else if (typeof targetAudience.ageRange === 'object') {
      normalizedAgeRange = targetAudience.ageRange;
    }
  }

  // Build the campaign structure
  let enrichedTargeting = {
    locations: targetAudience.locations,
    ageRange: normalizedAgeRange,
    interests: targetAudience.interests || [],
    behaviors: targetAudience.behaviors || [],
  };

  // Auto-enrich from Persona deliverables if enabled and context available
  let personaEnrichmentApplied = false;
  if (enrichFromPersona && _workflowContext?.projectId) {
    try {
      const personaData = await loadPersonaData(_workflowContext.projectId);
      if (personaData) {
        const personaTargeting = MetaAdsService.buildTargetingFromPersona(personaData);

        // Merge persona targeting with provided targeting (provided values take precedence)
        if (!enrichedTargeting.ageRange.min && personaTargeting.age_min) {
          enrichedTargeting.ageRange.min = personaTargeting.age_min;
        }
        if (!enrichedTargeting.ageRange.max && personaTargeting.age_max) {
          enrichedTargeting.ageRange.max = personaTargeting.age_max;
        }
        if (personaTargeting.interests?.length && enrichedTargeting.interests.length === 0) {
          enrichedTargeting.interests = personaTargeting.interests.map(i => i.name).filter(Boolean);
        }
        if (personaTargeting.behaviors?.length && enrichedTargeting.behaviors.length === 0) {
          enrichedTargeting.behaviors = personaTargeting.behaviors.map(b => b.name).filter(Boolean);
        }

        personaEnrichmentApplied = true;
        logger.info('Enriched targeting from Persona deliverable', { projectId: _workflowContext.projectId });
      }
    } catch (error) {
      logger.warn('Failed to load Persona data for enrichment', { error: (error as Error).message });
    }
  }

  // Build the campaign structure
  const campaignStructure = {
    campaignName,
    objective: normalizeObjective(objective),
    budget: normalizedBudget,
    targetAudience: enrichedTargeting,
    adSetsCount: adSets?.length || 0,
    adSets: adSets?.map(adSet => ({
      name: adSet.name,
      placements: adSet.placements || ['facebook_feed', 'instagram_feed'],
      creative: {
        headline: adSet.headline,
        body: adSet.adCopy,
        callToAction: adSet.callToAction || 'LEARN_MORE',
        imageUrl: adSet.imageUrl,
        linkUrl: adSet.linkUrl,
      },
    })),
    enrichedFromPersona: personaEnrichmentApplied,
    generatedAt: new Date().toISOString(),
  };

  // Attempt to publish to Meta if requested
  if (publishToMeta && _workflowContext?.workspaceId) {
    try {
      const result = await publishCampaignToMeta(
        _workflowContext.workspaceId,
        campaignStructure
      );

      return {
        status: 'published',
        data: {
          ...campaignStructure,
          metaCampaignId: result.campaignId,
          metaAdSetIds: result.adSetIds,
          publishedAt: new Date().toISOString(),
        },
        message: `Campaign "${campaignName}" published to Meta Ads successfully.`,
      };
    } catch (error) {
      logger.warn('Failed to publish to Meta, returning draft', { error: (error as Error).message });

      return {
        status: 'draft',
        data: campaignStructure,
        publishError: (error as Error).message,
        message: `Campaign "${campaignName}" structured as draft (failed to publish: ${(error as Error).message}).`,
      };
    }
  }

  // Return draft campaign structure
  return {
    status: 'draft',
    data: campaignStructure,
    message: `Meta Ads Campaign "${campaignName}" structured successfully.${personaEnrichmentApplied ? ' Targeting enriched from Persona data.' : ''}`,
  };
};

/**
 * Load Persona deliverable data from the project
 */
async function loadPersonaData(projectId: string): Promise<any | null> {
  try {
    const deliverableRepo = AppDataSource.getRepository(Deliverable);

    // Find the most recent Persona deliverable in the project
    // Deliverables are linked to Tasks, which are linked to Projects
    const personaDeliverable = await deliverableRepo
      .createQueryBuilder('deliverable')
      .innerJoin('deliverable.task', 'task')
      .innerJoin('task.project', 'project')
      .where('project.id = :projectId', { projectId })
      .andWhere('deliverable.type = :type', { type: 'persona' })
      .orderBy('deliverable.createdAt', 'DESC')
      .getOne();

    if (personaDeliverable?.content) {
      // The content is stored as DeliverableContent interface
      // Extract the data property which contains the actual persona data
      const content = personaDeliverable.content as any;

      // Try to get the data from the content structure
      if (content.data) {
        return content.data;
      }

      // Parse the content if it's a JSON string
      if (typeof content === 'string') {
        try {
          return JSON.parse(content);
        } catch {
          return content;
        }
      }
      return content;
    }

    return null;
  } catch (error) {
    logger.warn('Error loading persona data', { projectId, error: (error as Error).message });
    return null;
  }
}

/**
 * Publish campaign to Meta Ads Manager
 */
async function publishCampaignToMeta(
  workspaceId: string,
  campaignStructure: any
): Promise<{ campaignId: string; adSetIds: string[] }> {
  const integrationRepo = AppDataSource.getRepository(Integration);

  // Find Meta Ads integration for the workspace
  const integration = await integrationRepo.findOne({
    where: {
      workspace: { id: workspaceId },
      type: 'meta_ads',
      status: 'active',
    },
    relations: ['workspace'],
  });

  if (!integration) {
    throw new Error('No active Meta Ads integration found for this workspace');
  }

  if (!integration.config?.selectedAdAccountId) {
    throw new Error('No ad account selected in Meta Ads integration');
  }

  const adAccountId = integration.config.selectedAdAccountId;

  // Create the campaign
  const campaign = await MetaAdsService.createCampaign(
    integration,
    adAccountId,
    {
      name: campaignStructure.campaignName,
      objective: campaignStructure.objective as MetaCampaignObjective,
      status: 'PAUSED', // Always create paused for review
      daily_budget: campaignStructure.budget.type === 'daily' ? campaignStructure.budget.amount : undefined,
      lifetime_budget: campaignStructure.budget.type === 'lifetime' ? campaignStructure.budget.amount : undefined,
    }
  );

  logger.info('Created Meta campaign', { campaignId: campaign.id, name: campaignStructure.campaignName });

  // Create ad sets (optional - only if we have proper targeting)
  const adSetIds: string[] = [];

  // Note: Creating ad sets requires more detailed configuration
  // For MVP, we return the campaign ID and let the user configure ad sets in Meta Ads Manager

  return {
    campaignId: campaign.id,
    adSetIds,
  };
}

/**
 * Normalize objective to Meta API v19+ format
 */
function normalizeObjective(objective: string): MetaCampaignObjective {
  const mapping: Record<string, MetaCampaignObjective> = {
    'AWARENESS': 'OUTCOME_AWARENESS',
    'TRAFFIC': 'OUTCOME_TRAFFIC',
    'ENGAGEMENT': 'OUTCOME_ENGAGEMENT',
    'LEADS': 'OUTCOME_LEADS',
    'APP_PROMOTION': 'OUTCOME_APP_PROMOTION',
    'SALES': 'OUTCOME_SALES',
    // Already normalized
    'OUTCOME_AWARENESS': 'OUTCOME_AWARENESS',
    'OUTCOME_TRAFFIC': 'OUTCOME_TRAFFIC',
    'OUTCOME_ENGAGEMENT': 'OUTCOME_ENGAGEMENT',
    'OUTCOME_LEADS': 'OUTCOME_LEADS',
    'OUTCOME_APP_PROMOTION': 'OUTCOME_APP_PROMOTION',
    'OUTCOME_SALES': 'OUTCOME_SALES',
  };

  return mapping[objective.toUpperCase()] || 'OUTCOME_AWARENESS';
}

// ============================================================================
// META ADS READ TOOLS (for ResearchToolRegistry)
// ============================================================================

/**
 * Find the active Meta Ads integration for a workspace.
 */
async function findMetaAdsIntegration(workspaceId: string): Promise<{ integration: Integration; adAccountId: string } | null> {
  const integrationRepo = AppDataSource.getRepository(Integration);
  const integration = await integrationRepo.findOne({
    where: { workspace: { id: workspaceId }, type: 'meta_ads', status: 'active' },
    relations: ['workspace'],
  });
  if (!integration) return null;
  const adAccountId = integration.config?.selectedAdAccountId;
  if (!adAccountId) return null;
  return { integration, adAccountId };
}

/**
 * List Meta Ads campaigns for the connected account.
 */
export async function executeListMetaCampaigns(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace. The user can connect Meta Ads in Settings > Integrations.';

    const limit = args.limit || 25;
    const campaigns = await MetaAdsService.getCampaigns(ctx.integration, ctx.adAccountId, limit);

    if (!campaigns || campaigns.length === 0) {
      return 'No campaigns found in the connected Meta Ads account.';
    }

    let report = `Found ${campaigns.length} Meta Ads campaigns:\n\n`;
    for (const c of campaigns) {
      report += `- [${c.id}] ${c.name} (${c.status} | ${c.objective}) — Created: ${c.created_time?.split('T')[0] || 'Unknown'}\n`;
    }
    return report.trim();
  } catch (error) {
    return `Failed to list Meta campaigns: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

/**
 * Get performance insights for a specific Meta Ads campaign.
 */
export async function executeGetMetaCampaignInsights(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace.';

    const campaignId = args.campaignId;
    if (!campaignId) return 'Campaign ID is required. Use list_meta_campaigns first to find campaign IDs.';

    const dateRange = {
      since: args.since || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      until: args.until || new Date().toISOString().split('T')[0],
    };

    const insights = await MetaAdsService.getCampaignInsights(ctx.integration, campaignId, dateRange);

    return `Campaign Insights (${dateRange.since} to ${dateRange.until}):
- Impressions: ${insights.impressions?.toLocaleString() || 0}
- Clicks: ${insights.clicks?.toLocaleString() || 0}
- Spend: $${insights.spend || 0}
- Reach: ${insights.reach?.toLocaleString() || 0}
- CPM: $${insights.cpm || 0}
- CPC: $${insights.cpc || 0}
- CTR: ${insights.ctr || 0}%`;
  } catch (error) {
    return `Failed to get campaign insights: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

/**
 * Get Meta Ads account info.
 */
export async function executeGetMetaAdAccountInfo(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace.';

    const info = await MetaAdsService.getAdAccountDetails(ctx.integration, ctx.adAccountId);

    return `Meta Ads Account Info:
- Account ID: ${ctx.adAccountId}
- Name: ${info.name || 'Unknown'}
- Currency: ${info.currency || 'Unknown'}
- Timezone: ${info.timezone_name || 'Unknown'}
- Status: ${info.account_status === 1 ? 'Active' : 'Inactive'}`;
  } catch (error) {
    return `Failed to get account info: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

// ============================================================================
// NEW READ TOOLS (051-meta-ads-full-integration)
// ============================================================================

/**
 * Universal insights for any object with breakdowns.
 */
export async function executeGetMetaInsights(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace.';

    const objectId = args.object_id || ctx.adAccountId;
    const timeRange = (args.since && args.until)
      ? { since: args.since, until: args.until }
      : undefined;

    const insights = await MetaAdsService.getInsights(ctx.integration, objectId, {
      timeRange,
      breakdown: args.breakdown,
      level: args.level,
    });

    if (!insights.length) {
      return `No insights data available for object ${objectId}${args.breakdown ? ` with breakdown by ${args.breakdown}` : ''}.`;
    }

    let report = `Insights for ${objectId}${args.breakdown ? ` (breakdown: ${args.breakdown})` : ''}:\n\n`;
    for (const row of insights) {
      // Include breakdown dimension if present
      const breakdownLabel = args.breakdown ? ` [${row[args.breakdown] || 'unknown'}]` : '';
      report += `${breakdownLabel}\n`;
      report += `  Impressions: ${parseInt(row.impressions || '0').toLocaleString()}\n`;
      report += `  Clicks: ${parseInt(row.clicks || '0').toLocaleString()}\n`;
      report += `  Spend: $${parseFloat(row.spend || '0').toFixed(2)}\n`;
      report += `  Reach: ${parseInt(row.reach || '0').toLocaleString()}\n`;
      report += `  CPM: $${parseFloat(row.cpm || '0').toFixed(2)}\n`;
      report += `  CPC: $${parseFloat(row.cpc || '0').toFixed(2)}\n`;
      report += `  CTR: ${parseFloat(row.ctr || '0').toFixed(2)}%\n`;
      report += `  Frequency: ${parseFloat(row.frequency || '0').toFixed(2)}\n`;
      if (row.actions?.length) {
        report += `  Actions:\n`;
        for (const action of row.actions) {
          report += `    - ${action.action_type}: ${action.value}\n`;
        }
      }
      report += '\n';
    }
    return report.trim();
  } catch (error) {
    return `Failed to get insights: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

/**
 * List ad sets, optionally filtered by campaign.
 */
export async function executeListMetaAdSets(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace.';

    const adSets = await MetaAdsService.getAdSets(ctx.integration, ctx.adAccountId, {
      campaignId: args.campaign_id,
      limit: args.limit,
    });

    if (!adSets.length) {
      return `No ad sets found${args.campaign_id ? ` for campaign ${args.campaign_id}` : ''}.`;
    }

    let report = `Found ${adSets.length} ad sets${args.campaign_id ? ` for campaign ${args.campaign_id}` : ''}:\n\n`;
    for (const s of adSets) {
      const budget = s.daily_budget ? `$${(parseInt(s.daily_budget) / 100).toFixed(2)}/day` : s.lifetime_budget ? `$${(parseInt(s.lifetime_budget) / 100).toFixed(2)} lifetime` : 'No budget set';
      const targeting = s.targeting || {};
      const targetingSummary = [
        targeting.age_min && targeting.age_max ? `Age ${targeting.age_min}-${targeting.age_max}` : null,
        targeting.geo_locations?.countries?.length ? `Countries: ${targeting.geo_locations.countries.join(', ')}` : null,
        targeting.interests?.length ? `${targeting.interests.length} interests` : null,
      ].filter(Boolean).join(' | ') || 'No targeting';

      report += `- [${s.id}] ${s.name}\n`;
      report += `  Status: ${s.status} | Budget: ${budget}\n`;
      report += `  Optimization: ${s.optimization_goal || 'N/A'} | Billing: ${s.billing_event || 'N/A'}\n`;
      report += `  Targeting: ${targetingSummary}\n\n`;
    }
    return report.trim();
  } catch (error) {
    return `Failed to list ad sets: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

/**
 * Get detailed ad set info.
 */
export async function executeGetMetaAdSetDetails(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace.';

    if (!args.adset_id) return 'Ad set ID is required.';

    const details = await MetaAdsService.getAdSetDetails(ctx.integration, args.adset_id);

    const targeting = details.targeting || {};
    let report = `Ad Set Details: ${details.name}\n`;
    report += `- ID: ${details.id}\n`;
    report += `- Status: ${details.status}\n`;
    report += `- Campaign: ${details.campaign_id}\n`;
    report += `- Daily Budget: ${details.daily_budget ? `$${(parseInt(details.daily_budget) / 100).toFixed(2)}` : 'N/A'}\n`;
    report += `- Lifetime Budget: ${details.lifetime_budget ? `$${(parseInt(details.lifetime_budget) / 100).toFixed(2)}` : 'N/A'}\n`;
    report += `- Optimization Goal: ${details.optimization_goal || 'N/A'}\n`;
    report += `- Billing Event: ${details.billing_event || 'N/A'}\n`;
    report += `- Bid Strategy: ${details.bid_strategy || 'N/A'}\n`;
    report += `- Schedule: ${details.start_time || 'N/A'} → ${details.end_time || 'Ongoing'}\n`;
    report += `\nTargeting:\n`;
    report += `- Age: ${targeting.age_min || 18}–${targeting.age_max || 65}\n`;
    report += `- Genders: ${targeting.genders?.length ? targeting.genders.map((g: number) => g === 1 ? 'Male' : 'Female').join(', ') : 'All'}\n`;
    report += `- Locations: ${JSON.stringify(targeting.geo_locations || {})}\n`;
    if (targeting.interests?.length) {
      report += `- Interests: ${targeting.interests.map((i: any) => i.name).join(', ')}\n`;
    }
    if (targeting.behaviors?.length) {
      report += `- Behaviors: ${targeting.behaviors.map((b: any) => b.name).join(', ')}\n`;
    }
    return report.trim();
  } catch (error) {
    return `Failed to get ad set details: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

/**
 * List ads, filtered by campaign or ad set.
 */
export async function executeListMetaAds(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace.';

    const ads = await MetaAdsService.getAds(ctx.integration, ctx.adAccountId, {
      campaignId: args.campaign_id,
      adSetId: args.adset_id,
      limit: args.limit,
    });

    if (!ads.length) {
      return `No ads found${args.campaign_id ? ` for campaign ${args.campaign_id}` : ''}${args.adset_id ? ` for ad set ${args.adset_id}` : ''}.`;
    }

    let report = `Found ${ads.length} ads:\n\n`;
    for (const ad of ads) {
      report += `- [${ad.id}] ${ad.name} (${ad.status})\n`;
      report += `  Ad Set: ${ad.adset_id} | Campaign: ${ad.campaign_id}\n`;
      report += `  Creative ID: ${ad.creative?.id || 'N/A'}\n\n`;
    }
    return report.trim();
  } catch (error) {
    return `Failed to list ads: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

/**
 * Get detailed ad info.
 */
export async function executeGetMetaAdDetails(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace.';

    if (!args.ad_id) return 'Ad ID is required.';

    const details = await MetaAdsService.getAdDetails(ctx.integration, args.ad_id);

    let report = `Ad Details: ${details.name}\n`;
    report += `- ID: ${details.id}\n`;
    report += `- Status: ${details.status}\n`;
    report += `- Ad Set: ${details.adset_id}\n`;
    report += `- Campaign: ${details.campaign_id}\n`;
    report += `- Bid Amount: ${details.bid_amount || 'Auto'}\n`;
    if (details.creative) {
      report += `\nCreative:\n`;
      report += `  - ID: ${details.creative.id}\n`;
      report += `  - Title: ${details.creative.title || 'N/A'}\n`;
      report += `  - Body: ${details.creative.body || 'N/A'}\n`;
      report += `  - Link: ${details.creative.link_url || 'N/A'}\n`;
      report += `  - CTA: ${details.creative.call_to_action_type || 'N/A'}\n`;
    }
    return report.trim();
  } catch (error) {
    return `Failed to get ad details: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

/**
 * Get ad creative content.
 */
export async function executeGetMetaAdCreatives(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace.';

    if (!args.ad_id) return 'Ad ID is required.';

    const creatives = await MetaAdsService.getAdCreatives(ctx.integration, args.ad_id);

    if (!creatives.length) {
      return `No creatives found for ad ${args.ad_id}.`;
    }

    let report = `Creatives for ad ${args.ad_id}:\n\n`;
    for (const c of creatives) {
      report += `Creative: ${c.name || c.id}\n`;
      report += `- Title: ${c.title || 'N/A'}\n`;
      report += `- Body: ${c.body || 'N/A'}\n`;
      report += `- Image URL: ${c.image_url || 'N/A'}\n`;
      report += `- Link URL: ${c.link_url || 'N/A'}\n`;
      report += `- CTA Type: ${c.call_to_action_type || 'N/A'}\n`;

      // Dynamic creative variants (asset_feed_spec)
      if (c.asset_feed_spec) {
        const spec = c.asset_feed_spec;
        if (spec.titles?.length) {
          report += `- Title Variants: ${spec.titles.map((t: any) => t.text).join(' | ')}\n`;
        }
        if (spec.bodies?.length) {
          report += `- Body Variants: ${spec.bodies.map((b: any) => b.text).join(' | ')}\n`;
        }
        if (spec.descriptions?.length) {
          report += `- Description Variants: ${spec.descriptions.map((d: any) => d.text).join(' | ')}\n`;
        }
      }

      // Object story spec
      if (c.object_story_spec?.link_data) {
        const ld = c.object_story_spec.link_data;
        report += `- Story Headline: ${ld.name || 'N/A'}\n`;
        report += `- Story Message: ${ld.message || 'N/A'}\n`;
        report += `- Story Link: ${ld.link || 'N/A'}\n`;
        report += `- Story Description: ${ld.description || 'N/A'}\n`;
      }
      report += '\n';
    }
    return report.trim();
  } catch (error) {
    return `Failed to get ad creatives: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

/**
 * Search targetable interests by keyword.
 */
export async function executeSearchMetaInterests(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace.';

    if (!args.query) return 'Search query is required.';

    const interests = await MetaAdsService.searchInterests(ctx.integration, args.query, args.limit || 25);

    if (!interests.length) {
      return `No targetable interests found for "${args.query}".`;
    }

    let report = `Found ${interests.length} targetable interests for "${args.query}":\n\n`;
    for (const i of interests) {
      const audienceSize = i.audience_size ? ` (audience: ${parseInt(i.audience_size).toLocaleString()})` : '';
      report += `- [${i.id}] ${i.name}${audienceSize}\n`;
      if (i.path?.length) {
        report += `  Category: ${i.path.join(' > ')}\n`;
      }
    }
    return report.trim();
  } catch (error) {
    return `Failed to search interests: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

/**
 * Get related interest suggestions.
 */
export async function executeGetMetaInterestSuggestions(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace.';

    if (!args.interest_list?.length) return 'At least one interest name is required.';

    const suggestions = await MetaAdsService.getInterestSuggestions(ctx.integration, args.interest_list, args.limit || 25);

    if (!suggestions.length) {
      return `No interest suggestions found for: ${args.interest_list.join(', ')}.`;
    }

    let report = `${suggestions.length} interest suggestions based on [${args.interest_list.join(', ')}]:\n\n`;
    for (const s of suggestions) {
      const audienceSize = s.audience_size ? ` (audience: ${parseInt(s.audience_size).toLocaleString()})` : '';
      report += `- [${s.id}] ${s.name}${audienceSize}\n`;
    }
    return report.trim();
  } catch (error) {
    return `Failed to get interest suggestions: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

/**
 * Search behavioral targeting options.
 */
export async function executeSearchMetaBehaviors(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace.';

    const behaviors = await MetaAdsService.searchBehaviors(ctx.integration, args.limit || 50);

    if (!behaviors.length) {
      return 'No behavioral targeting options found.';
    }

    let report = `Found ${behaviors.length} behavioral targeting options:\n\n`;
    for (const b of behaviors) {
      const audienceSize = b.audience_size ? ` (audience: ${parseInt(b.audience_size).toLocaleString()})` : '';
      report += `- [${b.id}] ${b.name}${audienceSize}\n`;
      if (b.description) report += `  ${b.description}\n`;
    }
    return report.trim();
  } catch (error) {
    return `Failed to search behaviors: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

/**
 * Search demographic targeting options.
 */
export async function executeSearchMetaDemographics(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace.';

    const demographics = await MetaAdsService.searchDemographics(ctx.integration, args.demographic_class, args.limit || 50);

    if (!demographics.length) {
      return `No demographic targeting options found${args.demographic_class ? ` for class "${args.demographic_class}"` : ''}.`;
    }

    let report = `Found ${demographics.length} demographic targeting options${args.demographic_class ? ` (${args.demographic_class})` : ''}:\n\n`;
    for (const d of demographics) {
      const audienceSize = d.audience_size ? ` (audience: ${parseInt(d.audience_size).toLocaleString()})` : '';
      report += `- [${d.id}] ${d.name}${audienceSize}\n`;
      if (d.description) report += `  ${d.description}\n`;
    }
    return report.trim();
  } catch (error) {
    return `Failed to search demographics: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

/**
 * Search geographic locations for targeting.
 */
export async function executeSearchMetaGeoLocations(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace.';

    if (!args.query) return 'Search query is required.';

    const locations = await MetaAdsService.searchGeoLocations(ctx.integration, args.query, args.location_types, args.limit || 25);

    if (!locations.length) {
      return `No geographic locations found for "${args.query}".`;
    }

    let report = `Found ${locations.length} locations for "${args.query}":\n\n`;
    for (const loc of locations) {
      report += `- [${loc.key}] ${loc.name}`;
      if (loc.region) report += `, ${loc.region}`;
      if (loc.country_name) report += ` (${loc.country_name})`;
      report += ` — Type: ${loc.type || 'unknown'}`;
      if (loc.supports_city) report += ' [supports city targeting]';
      report += '\n';
    }
    return report.trim();
  } catch (error) {
    return `Failed to search geo locations: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

/**
 * Generic search across all Meta Ads objects.
 */
export async function executeSearchMetaAds(args: any): Promise<string> {
  try {
    const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
    if (!workspaceId) return 'Meta Ads integration not available: unable to determine workspace.';

    const ctx = await findMetaAdsIntegration(workspaceId);
    if (!ctx) return 'Meta Ads is not connected for this workspace.';

    if (!args.query) return 'Search query is required.';

    const results = await MetaAdsService.searchAds(ctx.integration, ctx.adAccountId, args.query);

    if (!results.length) {
      return `No results found for "${args.query}".`;
    }

    let report = `Found ${results.length} results for "${args.query}":\n\n`;
    for (const r of results) {
      const type = r._type?.toUpperCase() || 'UNKNOWN';
      report += `- [${type}] [${r.id}] ${r.name} (${r.status})\n`;
    }
    return report.trim();
  } catch (error) {
    return `Failed to search Meta Ads: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}
