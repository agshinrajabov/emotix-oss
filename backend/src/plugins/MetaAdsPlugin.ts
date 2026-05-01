import { BaseIntegrationPlugin } from './IntegrationPlugin';
import { z } from 'zod';
import { logger } from '../config/logger';
import { MetaAdsService } from '../services/MetaAdsService';
import { Integration } from '../models/Integration';

// Local tool helper (same pattern as GoogleAnalyticsPlugin)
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
      parameters: zodToJsonSchema(config.parameters),
    },
    execute: config.execute,
  };
}

function zodToJsonSchema(schema: z.ZodType): any {
  if (schema instanceof z.ZodObject) {
    const shape = schema._def.shape();
    const properties: Record<string, any> = {};
    const required: string[] = [];
    for (const [key, value] of Object.entries(shape)) {
      properties[key] = zodTypeToJsonSchema(value as z.ZodType);
      if (!(value instanceof z.ZodOptional)) required.push(key);
    }
    return { type: 'object', properties, required: required.length > 0 ? required : undefined };
  }
  return { type: 'object', properties: {} };
}

function zodTypeToJsonSchema(zodType: z.ZodType): any {
  if (zodType instanceof z.ZodString) return { type: 'string', description: (zodType._def as any).description };
  if (zodType instanceof z.ZodNumber) return { type: 'number' };
  if (zodType instanceof z.ZodBoolean) return { type: 'boolean' };
  if (zodType instanceof z.ZodArray) return { type: 'array', items: zodTypeToJsonSchema(zodType._def.type) };
  if (zodType instanceof z.ZodEnum) return { type: 'string', enum: zodType._def.values };
  if (zodType instanceof z.ZodOptional) return zodTypeToJsonSchema(zodType._def.innerType);
  if (zodType instanceof z.ZodDefault) {
    const inner = zodTypeToJsonSchema(zodType._def.innerType);
    inner.default = zodType._def.defaultValue();
    return inner;
  }
  return { type: 'string' };
}

/**
 * Meta Ads Integration Plugin
 * Provides tools for agents to interact with Meta Marketing API
 * for campaign management and insights
 */
export class MetaAdsPlugin extends BaseIntegrationPlugin {
  readonly type = 'meta_ads';
  readonly name = 'Meta Ads';
  readonly version = '1.0.0';

  private adAccountId?: string;

  async initialize(integration: Integration): Promise<void> {
    await super.initialize(integration);
    this.adAccountId = this.getConfig('selectedAdAccountId');
  }

  validateConfig(config: Record<string, any>): boolean {
    // Ad account selection is required for full functionality
    // but we allow initialization without it (user can select later)
    return !!config.selectedAdAccountId;
  }

  async testConnection(): Promise<boolean> {
    try {
      if (!this.integration) return false;
      const result = await MetaAdsService.testConnection(this.integration);
      logger.info('Testing Meta Ads connection', { adAccountId: this.adAccountId, success: result.success });
      return result.success;
    } catch (error) {
      logger.error('Meta Ads connection test failed', { error });
      return false;
    }
  }

  getTools() {
    const integration = this.integration;
    const adAccountId = this.adAccountId;

    if (!integration || !adAccountId) {
      logger.warn('Meta Ads plugin not fully configured', { hasIntegration: !!integration, hasAdAccount: !!adAccountId });
      return [];
    }

    return [
      // Get campaign performance insights
      tool({
        name: 'get_meta_campaign_insights',
        description: `Get performance insights for Meta (Facebook/Instagram) ad campaigns. Returns metrics like impressions, clicks, spend, reach, CPM, CPC, and CTR.

USE THIS TOOL WHEN:
- Analyzing ad campaign performance
- Checking ROI and engagement metrics
- Comparing campaign effectiveness
- Reviewing advertising spend`,
        parameters: z.object({
          campaignId: z.string().describe('The Meta campaign ID to get insights for'),
          since: z.string().optional().describe('Start date in YYYY-MM-DD format (default: 30 days ago)'),
          until: z.string().optional().describe('End date in YYYY-MM-DD format (default: today)'),
        }),
        execute: async ({ campaignId, since, until }) => {
          try {
            logger.info('Fetching Meta campaign insights', { campaignId, since, until });

            const dateRange = {
              since: since || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
              until: until || new Date().toISOString().split('T')[0],
            };

            const insights = await MetaAdsService.getCampaignInsights(integration, campaignId, dateRange);

            return {
              success: true,
              data: {
                campaignId,
                dateRange,
                metrics: insights,
              },
              message: 'Retrieved campaign insights successfully',
            };
          } catch (error: any) {
            logger.error('Failed to fetch Meta campaign insights', { error: error.message });
            return {
              success: false,
              error: error.message,
            };
          }
        },
      }),

      // List campaigns
      tool({
        name: 'list_meta_campaigns',
        description: `List Meta (Facebook/Instagram) ad campaigns for the connected ad account. Returns campaign names, statuses, objectives, and creation dates.

USE THIS TOOL WHEN:
- Viewing all active campaigns
- Finding a campaign ID for further analysis
- Checking campaign statuses`,
        parameters: z.object({
          limit: z.number().optional().default(25).describe('Maximum number of campaigns to return'),
        }),
        execute: async ({ limit }) => {
          try {
            logger.info('Listing Meta campaigns', { adAccountId, limit });

            const campaigns = await MetaAdsService.getCampaigns(integration, adAccountId!, limit);

            return {
              success: true,
              data: {
                adAccountId,
                campaigns,
                totalCount: campaigns.length,
              },
              message: `Retrieved ${campaigns.length} campaigns`,
            };
          } catch (error: any) {
            logger.error('Failed to list Meta campaigns', { error: error.message });
            return {
              success: false,
              error: error.message,
            };
          }
        },
      }),

      // Get audience insights
      tool({
        name: 'get_meta_audience_insights',
        description: `Get audience demographic and interest data for Meta ad targeting. Useful for understanding your target audience on Facebook and Instagram.

USE THIS TOOL WHEN:
- Researching target audience characteristics
- Planning ad targeting strategies
- Analyzing audience demographics
- Identifying interest-based targeting options`,
        parameters: z.object({
          location: z.string().optional().describe('Target location (country or region)'),
          interests: z.array(z.string()).optional().describe('Interests to filter by'),
        }),
        execute: async ({ location, interests }) => {
          try {
            logger.info('Fetching Meta audience insights', { location, interests });

            // Note: Meta's Audience Insights API has limited public access
            // This returns a structured response that could be enriched with actual API calls
            // when full Audience Insights API access is available

            return {
              success: true,
              data: {
                adAccountId,
                parameters: { location, interests },
                // In production, this would call Meta's Audience Insights API
                // For now, return a helpful message
                note: 'Audience insights require Meta Business Suite access. Use the buildTargetingFromPersona method for AI-generated targeting.',
              },
              message: 'Audience insights query prepared',
            };
          } catch (error: any) {
            logger.error('Failed to fetch Meta audience insights', { error: error.message });
            return {
              success: false,
              error: error.message,
            };
          }
        },
      }),

      // Get ad account info
      tool({
        name: 'get_meta_ad_account_info',
        description: `Get information about the connected Meta Ads account including currency, timezone, and status.

USE THIS TOOL WHEN:
- Checking ad account configuration
- Verifying account status
- Getting currency and timezone info for budget planning`,
        parameters: z.object({}),
        execute: async () => {
          try {
            logger.info('Fetching Meta ad account info', { adAccountId });

            const accountInfo = await MetaAdsService.getAdAccountDetails(integration, adAccountId!);

            return {
              success: true,
              data: accountInfo,
              message: 'Retrieved ad account information',
            };
          } catch (error: any) {
            logger.error('Failed to fetch Meta ad account info', { error: error.message });
            return {
              success: false,
              error: error.message,
            };
          }
        },
      }),
    ];
  }
}
