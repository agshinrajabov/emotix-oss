import { AppDataSource } from '../config/database';
import { Integration } from '../models/Integration';
import { logger } from '../config/logger';
import { config } from '../config/env';
import { encrypt, decryptJSON, isEncrypted } from '../utils/encryption';
import jwt from 'jsonwebtoken';

// Mutex for token refresh (simple in-memory, use Redis for production clusters)
const refreshLocks = new Map<string, Promise<void>>();

/**
 * Meta Marketing API Objective Types
 * https://developers.facebook.com/docs/marketing-api/reference/ad-campaign-group
 */
export type MetaCampaignObjective =
  | 'OUTCOME_AWARENESS'
  | 'OUTCOME_TRAFFIC'
  | 'OUTCOME_ENGAGEMENT'
  | 'OUTCOME_LEADS'
  | 'OUTCOME_APP_PROMOTION'
  | 'OUTCOME_SALES';

/**
 * Meta Ads Targeting Spec
 * Simplified version of Meta's targeting spec
 */
export interface MetaTargetingSpec {
  geo_locations?: {
    countries?: string[];
    cities?: Array<{ key: string; radius?: number; distance_unit?: string }>;
  };
  age_min?: number;
  age_max?: number;
  genders?: number[]; // 1 = male, 2 = female
  interests?: Array<{ id: string; name: string }>;
  behaviors?: Array<{ id: string; name: string }>;
  custom_audiences?: Array<{ id: string }>;
}

/**
 * Meta Ad Account
 */
export interface MetaAdAccount {
  id: string;
  name: string;
  account_id: string;
  currency: string;
  timezone_name: string;
  account_status: number;
  business?: {
    id: string;
    name: string;
  };
}

/**
 * Campaign creation parameters
 */
export interface CreateCampaignParams {
  name: string;
  objective: MetaCampaignObjective;
  status?: 'ACTIVE' | 'PAUSED';
  special_ad_categories?: string[];
  daily_budget?: number;
  lifetime_budget?: number;
}

/**
 * Ad Set creation parameters
 */
export interface CreateAdSetParams {
  campaignId: string;
  name: string;
  targeting: MetaTargetingSpec;
  daily_budget?: number;
  lifetime_budget?: number;
  start_time?: string;
  end_time?: string;
  billing_event: 'IMPRESSIONS' | 'LINK_CLICKS' | 'APP_INSTALLS';
  optimization_goal: string;
  status?: 'ACTIVE' | 'PAUSED';
}

/**
 * Ad creation parameters
 */
export interface CreateAdParams {
  adSetId: string;
  name: string;
  creative: {
    title: string;
    body: string;
    image_url?: string;
    link_url?: string;
    call_to_action_type?: string;
  };
  status?: 'ACTIVE' | 'PAUSED';
}

/**
 * MetaAdsService
 *
 * Handles Meta (Facebook/Instagram) Ads OAuth and Marketing API interactions
 * Enables AI workflows to create and manage ad campaigns
 */
export class MetaAdsService {
  private static BASE_URL = 'https://graph.facebook.com/v19.0';
  private static AUTH_URL = 'https://www.facebook.com/v19.0/dialog/oauth';
  private static TOKEN_URL = 'https://graph.facebook.com/v19.0/oauth/access_token';

  // ==================== OAuth Helpers ====================

  /**
   * Generate OAuth authorization URL
   */
  static generateAuthUrl(state: string): string {
    const appId = config.meta.appId;
    const redirectUri = config.meta.redirectUri;

    if (!appId) {
      throw new Error('META_APP_ID environment variable is required');
    }

    // Scopes required for Meta Ads API
    const scopes = [
      'ads_management',
      'ads_read',
      'business_management',
      'pages_read_engagement',
    ].join(',');

    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: redirectUri,
      scope: scopes,
      state,
      response_type: 'code',
    });

    return `${this.AUTH_URL}?${params.toString()}`;
  }

  /**
   * Generate signed OAuth state parameter
   */
  static generateOAuthState(userId: string, workspaceId: string, productId?: string): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET environment variable is required for OAuth');
    }
    return jwt.sign(
      { userId, workspaceId, productId, nonce: Math.random().toString(36).slice(2) },
      secret,
      { expiresIn: '10m' }
    );
  }

  /**
   * Validate and parse OAuth state parameter
   */
  static validateOAuthState(state: string): { userId: string; workspaceId: string; productId?: string } | null {
    try {
      const secret = process.env.JWT_SECRET;
      if (!secret) {
        throw new Error('JWT_SECRET environment variable is required for OAuth');
      }
      const decoded = jwt.verify(state, secret) as { userId: string; workspaceId: string; productId?: string };
      return { userId: decoded.userId, workspaceId: decoded.workspaceId, productId: decoded.productId };
    } catch (error) {
      logger.warn('Invalid Meta Ads OAuth state', { error: (error as Error).message });
      return null;
    }
  }

  /**
   * Exchange authorization code for access token
   */
  static async exchangeCodeForTokens(code: string): Promise<{
    accessToken: string;
    expiresIn: number;
    tokenType: string;
  }> {
    const appId = config.meta.appId;
    const appSecret = config.meta.appSecret;
    const redirectUri = config.meta.redirectUri;

    if (!appId || !appSecret) {
      throw new Error('META_APP_ID and META_APP_SECRET are required');
    }

    const params = new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      redirect_uri: redirectUri,
      code,
    });

    const response = await fetch(`${this.TOKEN_URL}?${params.toString()}`);

    if (!response.ok) {
      const error = await response.text();
      logger.error('Meta OAuth token exchange failed', { error });
      throw new Error(`Failed to exchange code: ${error}`);
    }

    const data = await response.json() as any;

    return {
      accessToken: data.access_token,
      expiresIn: data.expires_in || 5184000, // Default 60 days
      tokenType: data.token_type || 'bearer',
    };
  }

  /**
   * Exchange short-lived token for long-lived token
   */
  static async exchangeForLongLivedToken(shortLivedToken: string): Promise<{
    accessToken: string;
    expiresIn: number;
    tokenType: string;
  }> {
    const appId = config.meta.appId;
    const appSecret = config.meta.appSecret;

    if (!appId || !appSecret) {
      throw new Error('META_APP_ID and META_APP_SECRET are required');
    }

    const params = new URLSearchParams({
      grant_type: 'fb_exchange_token',
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: shortLivedToken,
    });

    const response = await fetch(`${this.TOKEN_URL}?${params.toString()}`);

    if (!response.ok) {
      const error = await response.text();
      logger.error('Meta long-lived token exchange failed', { error });
      throw new Error(`Failed to exchange for long-lived token: ${error}`);
    }

    const data = await response.json() as any;

    return {
      accessToken: data.access_token,
      expiresIn: data.expires_in || 5184000, // 60 days for long-lived tokens
      tokenType: data.token_type || 'bearer',
    };
  }

  // ==================== Token Management ====================

  /**
   * Get valid OAuth credentials, refreshing if needed
   * Uses mutex to prevent race conditions
   */
  static async getValidCredentials(integration: Integration): Promise<{
    accessToken: string;
    expiryDate: number;
  }> {
    const credentials = this.decryptCredentials(integration);

    // Check if token will expire in next 5 minutes
    const expiresIn = credentials.expiryDate - Date.now();
    if (expiresIn > 5 * 60 * 1000) {
      return credentials;
    }

    // Token is about to expire - Meta tokens need to be refreshed differently
    // Long-lived tokens can be exchanged again before they expire
    const lockKey = `meta-${integration.id}`;

    if (!refreshLocks.has(lockKey)) {
      const refreshPromise = this.refreshToken(integration)
        .finally(() => refreshLocks.delete(lockKey));
      refreshLocks.set(lockKey, refreshPromise);
    }

    await refreshLocks.get(lockKey);

    // Re-fetch integration to get updated tokens
    const integrationRepo = AppDataSource.getRepository(Integration);
    const updated = await integrationRepo.findOne({ where: { id: integration.id } });
    if (!updated) throw new Error('Integration not found after refresh');

    return this.decryptCredentials(updated);
  }

  /**
   * Refresh OAuth access token
   * Note: Meta's long-lived tokens can be refreshed by exchanging them again
   */
  static async refreshToken(integration: Integration): Promise<void> {
    const integrationRepo = AppDataSource.getRepository(Integration);
    const credentials = this.decryptCredentials(integration);

    try {
      // Try to exchange current token for a new long-lived token
      const newTokens = await this.exchangeForLongLivedToken(credentials.accessToken);

      // Encrypt and save new tokens
      integration.credentials = this.encryptCredentials({
        accessToken: newTokens.accessToken,
        expiryDate: Date.now() + (newTokens.expiresIn * 1000),
        tokenType: newTokens.tokenType,
      });

      integration.lastSyncedAt = new Date();
      integration.lastError = null;
      integration.status = 'active';

      await integrationRepo.save(integration);

      logger.info('Meta Ads token refreshed successfully', { integrationId: integration.id });
    } catch (error) {
      integration.status = 'error';
      integration.lastError = 'Token refresh failed. Please reconnect.';
      await integrationRepo.save(integration);
      throw error;
    }
  }

  /**
   * Decrypt stored credentials
   */
  static decryptCredentials(integration: Integration): {
    accessToken: string;
    expiryDate: number;
    tokenType?: string;
  } {
    const creds = integration.credentials as any;

    // Handle encrypted format
    if (creds.encrypted && isEncrypted(creds.encrypted)) {
      return decryptJSON(creds.encrypted);
    }

    // Handle legacy unencrypted format
    return {
      accessToken: creds.accessToken || '',
      expiryDate: creds.expiryDate || 0,
      tokenType: creds.tokenType,
    };
  }

  /**
   * Encrypt and save credentials
   */
  static encryptCredentials(credentials: {
    accessToken: string;
    expiryDate: number;
    tokenType?: string;
  }): any {
    return { encrypted: encrypt(credentials) };
  }

  // ==================== Meta Marketing API ====================

  /**
   * Make authenticated API request
   */
  private static async apiRequest<T>(
    integration: Integration,
    endpoint: string,
    options: {
      method?: 'GET' | 'POST' | 'DELETE';
      body?: any;
      params?: Record<string, string>;
    } = {}
  ): Promise<T> {
    const credentials = await this.getValidCredentials(integration);

    let url = `${this.BASE_URL}${endpoint}`;
    const queryParams = new URLSearchParams({
      access_token: credentials.accessToken,
      ...options.params,
    });

    if (options.method === 'GET' || !options.method) {
      url = `${url}?${queryParams.toString()}`;
    }

    const fetchOptions: RequestInit = {
      method: options.method || 'GET',
    };

    if (options.method === 'POST' && options.body) {
      fetchOptions.headers = { 'Content-Type': 'application/json' };
      fetchOptions.body = JSON.stringify({
        ...options.body,
        access_token: credentials.accessToken,
      });
    }

    const response = await fetch(url, fetchOptions);

    if (!response.ok) {
      const errorData = await response.json() as any;
      logger.error('Meta API request failed', {
        endpoint,
        error: errorData.error?.message || 'Unknown error',
        code: errorData.error?.code,
      });
      throw new Error(errorData.error?.message || 'Meta API request failed');
    }

    return response.json() as Promise<T>;
  }

  /**
   * Get user's ad accounts
   */
  static async getAdAccounts(integration: Integration): Promise<MetaAdAccount[]> {
    const response = await this.apiRequest<{
      data: MetaAdAccount[];
    }>(integration, '/me/adaccounts', {
      params: {
        fields: 'id,name,account_id,currency,timezone_name,account_status,business{id,name}',
      },
    });

    return response.data || [];
  }

  /**
   * Get ad account details
   */
  static async getAdAccountDetails(
    integration: Integration,
    adAccountId: string
  ): Promise<MetaAdAccount> {
    const accountId = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;

    return this.apiRequest<MetaAdAccount>(integration, `/${accountId}`, {
      params: {
        fields: 'id,name,account_id,currency,timezone_name,account_status,business{id,name}',
      },
    });
  }

  /**
   * Create a campaign
   */
  static async createCampaign(
    integration: Integration,
    adAccountId: string,
    params: CreateCampaignParams
  ): Promise<{ id: string }> {
    const accountId = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;

    const credentials = await this.getValidCredentials(integration);

    const body = new URLSearchParams({
      access_token: credentials.accessToken,
      name: params.name,
      objective: params.objective,
      status: params.status || 'PAUSED',
      special_ad_categories: JSON.stringify(params.special_ad_categories || []),
    });

    if (params.daily_budget) {
      body.append('daily_budget', params.daily_budget.toString());
    }
    if (params.lifetime_budget) {
      body.append('lifetime_budget', params.lifetime_budget.toString());
    }

    const response = await fetch(`${this.BASE_URL}/${accountId}/campaigns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    if (!response.ok) {
      const errorData = await response.json() as any;
      logger.error('Failed to create campaign', {
        error: errorData.error?.message,
        code: errorData.error?.code,
      });
      throw new Error(errorData.error?.message || 'Failed to create campaign');
    }

    return response.json() as Promise<{ id: string }>;
  }

  /**
   * Create an ad set
   */
  static async createAdSet(
    integration: Integration,
    adAccountId: string,
    params: CreateAdSetParams
  ): Promise<{ id: string }> {
    const accountId = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;

    const credentials = await this.getValidCredentials(integration);

    const body = new URLSearchParams({
      access_token: credentials.accessToken,
      campaign_id: params.campaignId,
      name: params.name,
      targeting: JSON.stringify(params.targeting),
      billing_event: params.billing_event,
      optimization_goal: params.optimization_goal,
      status: params.status || 'PAUSED',
    });

    if (params.daily_budget) {
      body.append('daily_budget', params.daily_budget.toString());
    }
    if (params.lifetime_budget) {
      body.append('lifetime_budget', params.lifetime_budget.toString());
    }
    if (params.start_time) {
      body.append('start_time', params.start_time);
    }
    if (params.end_time) {
      body.append('end_time', params.end_time);
    }

    const response = await fetch(`${this.BASE_URL}/${accountId}/adsets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    if (!response.ok) {
      const errorData = await response.json() as any;
      logger.error('Failed to create ad set', {
        error: errorData.error?.message,
        code: errorData.error?.code,
      });
      throw new Error(errorData.error?.message || 'Failed to create ad set');
    }

    return response.json() as Promise<{ id: string }>;
  }

  /**
   * Create an ad
   */
  static async createAd(
    integration: Integration,
    adAccountId: string,
    params: CreateAdParams
  ): Promise<{ id: string }> {
    const accountId = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;

    const credentials = await this.getValidCredentials(integration);

    // First, create the ad creative
    const creativeBody = new URLSearchParams({
      access_token: credentials.accessToken,
      name: `Creative for ${params.name}`,
      object_story_spec: JSON.stringify({
        page_id: integration.config?.pageId, // Requires a page ID
        link_data: {
          message: params.creative.body,
          name: params.creative.title,
          link: params.creative.link_url,
          call_to_action: params.creative.call_to_action_type ? {
            type: params.creative.call_to_action_type,
          } : undefined,
        },
      }),
    });

    const creativeResponse = await fetch(`${this.BASE_URL}/${accountId}/adcreatives`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: creativeBody,
    });

    if (!creativeResponse.ok) {
      const errorData = await creativeResponse.json() as any;
      logger.error('Failed to create ad creative', {
        error: errorData.error?.message,
        code: errorData.error?.code,
      });
      throw new Error(errorData.error?.message || 'Failed to create ad creative');
    }

    const creative = await creativeResponse.json() as { id: string };

    // Then create the ad
    const adBody = new URLSearchParams({
      access_token: credentials.accessToken,
      name: params.name,
      adset_id: params.adSetId,
      creative: JSON.stringify({ creative_id: creative.id }),
      status: params.status || 'PAUSED',
    });

    const response = await fetch(`${this.BASE_URL}/${accountId}/ads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: adBody,
    });

    if (!response.ok) {
      const errorData = await response.json() as any;
      logger.error('Failed to create ad', {
        error: errorData.error?.message,
        code: errorData.error?.code,
      });
      throw new Error(errorData.error?.message || 'Failed to create ad');
    }

    return response.json() as Promise<{ id: string }>;
  }

  /**
   * Get campaign insights
   */
  static async getCampaignInsights(
    integration: Integration,
    campaignId: string,
    dateRange: { since: string; until: string }
  ): Promise<{
    impressions: number;
    clicks: number;
    spend: number;
    reach: number;
    cpm: number;
    cpc: number;
    ctr: number;
  }> {
    const response = await this.apiRequest<{
      data: Array<{
        impressions: string;
        clicks: string;
        spend: string;
        reach: string;
        cpm: string;
        cpc: string;
        ctr: string;
      }>;
    }>(integration, `/${campaignId}/insights`, {
      params: {
        fields: 'impressions,clicks,spend,reach,cpm,cpc,ctr',
        time_range: JSON.stringify(dateRange),
      },
    });

    const data = response.data?.[0];
    if (!data) {
      return {
        impressions: 0,
        clicks: 0,
        spend: 0,
        reach: 0,
        cpm: 0,
        cpc: 0,
        ctr: 0,
      };
    }

    return {
      impressions: parseInt(data.impressions) || 0,
      clicks: parseInt(data.clicks) || 0,
      spend: parseFloat(data.spend) || 0,
      reach: parseInt(data.reach) || 0,
      cpm: parseFloat(data.cpm) || 0,
      cpc: parseFloat(data.cpc) || 0,
      ctr: parseFloat(data.ctr) || 0,
    };
  }

  /**
   * Get campaigns for an ad account
   */
  static async getCampaigns(
    integration: Integration,
    adAccountId: string,
    limit: number = 100
  ): Promise<Array<{
    id: string;
    name: string;
    status: string;
    objective: string;
    created_time: string;
  }>> {
    const accountId = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;

    const response = await this.apiRequest<{
      data: Array<{
        id: string;
        name: string;
        status: string;
        objective: string;
        created_time: string;
      }>;
    }>(integration, `/${accountId}/campaigns`, {
      params: {
        fields: 'id,name,status,objective,created_time',
        limit: limit.toString(),
      },
    });

    return response.data || [];
  }

  // ==================== Persona Enrichment ====================

  /**
   * Build targeting spec from Persona deliverable data
   * Extracts demographics, interests, and behaviors from persona analysis
   */
  static buildTargetingFromPersona(personaData: any): MetaTargetingSpec {
    const targeting: MetaTargetingSpec = {};

    // Extract age range
    if (personaData.demographics?.age || personaData.ageRange) {
      const ageStr = personaData.demographics?.age || personaData.ageRange;
      const ageMatch = ageStr.match(/(\d+)[-–](\d+)/);
      if (ageMatch) {
        targeting.age_min = parseInt(ageMatch[1]);
        targeting.age_max = parseInt(ageMatch[2]);
      } else {
        // Single age value - set a range around it
        const singleAge = parseInt(ageStr);
        if (!isNaN(singleAge)) {
          targeting.age_min = Math.max(18, singleAge - 5);
          targeting.age_max = Math.min(65, singleAge + 5);
        }
      }
    }

    // Extract location
    if (personaData.demographics?.location || personaData.location) {
      const location = personaData.demographics?.location || personaData.location;
      // For now, just note the location - actual targeting would need geo IDs
      // This could be enhanced with a geo lookup service
      targeting.geo_locations = {
        countries: this.inferCountryCodes(location),
      };
    }

    // Extract interests from persona
    if (personaData.interests || personaData.psychographics?.interests) {
      const interests = personaData.interests || personaData.psychographics?.interests || [];
      // Meta interests require specific IDs - for now, store the names
      // In production, you'd use the Targeting Search API to get IDs
      targeting.interests = Array.isArray(interests)
        ? interests.map((i: string) => ({ id: '', name: i }))
        : [];
    }

    // Extract behaviors
    if (personaData.behaviors || personaData.psychographics?.behaviors) {
      const behaviors = personaData.behaviors || personaData.psychographics?.behaviors || [];
      targeting.behaviors = Array.isArray(behaviors)
        ? behaviors.map((b: string) => ({ id: '', name: b }))
        : [];
    }

    // Gender (if specified)
    if (personaData.demographics?.gender || personaData.gender) {
      const gender = (personaData.demographics?.gender || personaData.gender || '').toLowerCase();
      if (gender === 'male') {
        targeting.genders = [1];
      } else if (gender === 'female') {
        targeting.genders = [2];
      }
      // If unspecified or 'all', don't set genders (targets all)
    }

    logger.info('Built targeting spec from persona', { targeting });
    return targeting;
  }

  /**
   * Infer country codes from location text
   */
  private static inferCountryCodes(location: string): string[] {
    const locationLower = location.toLowerCase();
    const countryMap: Record<string, string> = {
      'united states': 'US',
      'usa': 'US',
      'us': 'US',
      'america': 'US',
      'united kingdom': 'GB',
      'uk': 'GB',
      'england': 'GB',
      'canada': 'CA',
      'australia': 'AU',
      'germany': 'DE',
      'france': 'FR',
      'spain': 'ES',
      'italy': 'IT',
      'japan': 'JP',
      'china': 'CN',
      'india': 'IN',
      'brazil': 'BR',
      'mexico': 'MX',
    };

    for (const [name, code] of Object.entries(countryMap)) {
      if (locationLower.includes(name)) {
        return [code];
      }
    }

    // Default to US if no match
    return ['US'];
  }

  // ==================== Ad Sets ====================

  /**
   * List ad sets, optionally filtered by campaign
   */
  static async getAdSets(
    integration: Integration,
    adAccountId: string,
    options: { campaignId?: string; limit?: number } = {}
  ): Promise<Array<{
    id: string;
    name: string;
    status: string;
    daily_budget: string;
    lifetime_budget: string;
    campaign_id: string;
    targeting: any;
    optimization_goal: string;
    billing_event: string;
    start_time: string;
    end_time: string;
    created_time: string;
  }>> {
    const accountId = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;
    const endpoint = options.campaignId
      ? `/${options.campaignId}/adsets`
      : `/${accountId}/adsets`;

    const response = await this.apiRequest<{ data: any[] }>(integration, endpoint, {
      params: {
        fields: 'id,name,status,daily_budget,lifetime_budget,campaign_id,targeting,optimization_goal,billing_event,start_time,end_time,created_time',
        limit: (options.limit || 25).toString(),
      },
    });

    return response.data || [];
  }

  /**
   * Get detailed ad set info
   */
  static async getAdSetDetails(
    integration: Integration,
    adSetId: string
  ): Promise<any> {
    return this.apiRequest<any>(integration, `/${adSetId}`, {
      params: {
        fields: 'id,name,status,daily_budget,lifetime_budget,campaign_id,targeting,optimization_goal,billing_event,bid_amount,bid_strategy,start_time,end_time,created_time,updated_time',
      },
    });
  }

  // ==================== Ads ====================

  /**
   * List ads, optionally filtered by campaign or ad set
   */
  static async getAds(
    integration: Integration,
    adAccountId: string,
    options: { campaignId?: string; adSetId?: string; limit?: number } = {}
  ): Promise<Array<{
    id: string;
    name: string;
    status: string;
    adset_id: string;
    campaign_id: string;
    creative: { id: string };
    created_time: string;
  }>> {
    const accountId = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;
    let endpoint: string;

    if (options.adSetId) {
      endpoint = `/${options.adSetId}/ads`;
    } else if (options.campaignId) {
      endpoint = `/${options.campaignId}/ads`;
    } else {
      endpoint = `/${accountId}/ads`;
    }

    const response = await this.apiRequest<{ data: any[] }>(integration, endpoint, {
      params: {
        fields: 'id,name,status,adset_id,campaign_id,creative{id},created_time',
        limit: (options.limit || 25).toString(),
      },
    });

    return response.data || [];
  }

  /**
   * Get detailed ad info
   */
  static async getAdDetails(
    integration: Integration,
    adId: string
  ): Promise<any> {
    return this.apiRequest<any>(integration, `/${adId}`, {
      params: {
        fields: 'id,name,status,adset_id,campaign_id,creative{id,name,title,body,image_url,thumbnail_url,link_url,call_to_action_type},bid_amount,created_time,updated_time',
      },
    });
  }

  // ==================== Creatives ====================

  /**
   * Get ad creative details
   */
  static async getAdCreatives(
    integration: Integration,
    adId: string
  ): Promise<any> {
    const response = await this.apiRequest<{ data: any[] }>(integration, `/${adId}/adcreatives`, {
      params: {
        fields: 'id,name,title,body,image_url,thumbnail_url,link_url,call_to_action_type,object_story_spec,asset_feed_spec,effective_object_story_id',
      },
    });

    return response.data || [];
  }

  // ==================== Universal Insights ====================

  /**
   * Get insights for any object (account, campaign, ad set, ad) with optional breakdowns
   */
  static async getInsights(
    integration: Integration,
    objectId: string,
    options: {
      timeRange?: { since: string; until: string };
      breakdown?: string;
      level?: 'account' | 'campaign' | 'adset' | 'ad';
    } = {}
  ): Promise<any[]> {
    const params: Record<string, string> = {
      fields: 'impressions,clicks,spend,reach,cpm,cpc,ctr,actions,cost_per_action_type,frequency,conversions,cost_per_conversion',
    };

    if (options.timeRange) {
      params.time_range = JSON.stringify(options.timeRange);
    } else {
      // Default last 30 days
      params.time_range = JSON.stringify({
        since: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        until: new Date().toISOString().split('T')[0],
      });
    }

    if (options.breakdown) {
      params.breakdowns = options.breakdown;
    }

    if (options.level) {
      params.level = options.level;
    }

    const response = await this.apiRequest<{ data: any[] }>(integration, `/${objectId}/insights`, { params });

    return response.data || [];
  }

  // ==================== Targeting Research ====================

  /**
   * Search targetable interests by keyword
   */
  static async searchInterests(
    integration: Integration,
    query: string,
    limit: number = 25
  ): Promise<any[]> {
    const response = await this.apiRequest<{ data: any[] }>(integration, '/search', {
      params: {
        type: 'adinterest',
        q: query,
        limit: limit.toString(),
      },
    });

    return response.data || [];
  }

  /**
   * Get interest suggestions based on existing interests
   */
  static async getInterestSuggestions(
    integration: Integration,
    interestList: string[],
    limit: number = 25
  ): Promise<any[]> {
    const response = await this.apiRequest<{ data: any[] }>(integration, '/search', {
      params: {
        type: 'adinterestsuggestion',
        interest_list: JSON.stringify(interestList),
        limit: limit.toString(),
      },
    });

    return response.data || [];
  }

  /**
   * Search behavioral targeting options
   */
  static async searchBehaviors(
    integration: Integration,
    limit: number = 50
  ): Promise<any[]> {
    const response = await this.apiRequest<{ data: any[] }>(integration, '/search', {
      params: {
        type: 'adTargetingCategory',
        class: 'behaviors',
        limit: limit.toString(),
      },
    });

    return response.data || [];
  }

  /**
   * Search demographic targeting options
   */
  static async searchDemographics(
    integration: Integration,
    demographicClass?: string,
    limit: number = 50
  ): Promise<any[]> {
    const params: Record<string, string> = {
      type: 'adTargetingCategory',
      class: demographicClass || 'demographics',
      limit: limit.toString(),
    };

    const response = await this.apiRequest<{ data: any[] }>(integration, '/search', { params });

    return response.data || [];
  }

  /**
   * Search geographic locations for targeting
   */
  static async searchGeoLocations(
    integration: Integration,
    query: string,
    locationTypes?: string[],
    limit: number = 25
  ): Promise<any[]> {
    const params: Record<string, string> = {
      type: 'adgeolocation',
      q: query,
      limit: limit.toString(),
    };

    if (locationTypes?.length) {
      params.location_types = JSON.stringify(locationTypes);
    }

    const response = await this.apiRequest<{ data: any[] }>(integration, '/search', { params });

    return response.data || [];
  }

  /**
   * Generic search across Meta Ads objects
   */
  static async searchAds(
    integration: Integration,
    adAccountId: string,
    query: string
  ): Promise<any[]> {
    const accountId = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;

    // Search campaigns
    const campaigns = await this.apiRequest<{ data: any[] }>(integration, `/${accountId}/campaigns`, {
      params: {
        fields: 'id,name,status,objective',
        filtering: JSON.stringify([{ field: 'name', operator: 'CONTAIN', value: query }]),
        limit: '10',
      },
    });

    // Search ad sets
    const adSets = await this.apiRequest<{ data: any[] }>(integration, `/${accountId}/adsets`, {
      params: {
        fields: 'id,name,status,campaign_id',
        filtering: JSON.stringify([{ field: 'name', operator: 'CONTAIN', value: query }]),
        limit: '10',
      },
    });

    // Search ads
    const ads = await this.apiRequest<{ data: any[] }>(integration, `/${accountId}/ads`, {
      params: {
        fields: 'id,name,status,adset_id,campaign_id',
        filtering: JSON.stringify([{ field: 'name', operator: 'CONTAIN', value: query }]),
        limit: '10',
      },
    });

    return [
      ...(campaigns.data || []).map((c: any) => ({ ...c, _type: 'campaign' })),
      ...(adSets.data || []).map((a: any) => ({ ...a, _type: 'adset' })),
      ...(ads.data || []).map((a: any) => ({ ...a, _type: 'ad' })),
    ];
  }

  // ==================== Test Connection ====================

  /**
   * Test the Meta Ads connection
   */
  static async testConnection(integration: Integration): Promise<{
    success: boolean;
    message: string;
    data?: any;
  }> {
    try {
      const credentials = await this.getValidCredentials(integration);

      // Test by fetching user info
      const response = await fetch(
        `${this.BASE_URL}/me?access_token=${credentials.accessToken}&fields=id,name`
      );

      if (!response.ok) {
        return {
          success: false,
          message: 'Failed to connect to Meta. Token may be invalid.',
        };
      }

      const userData = await response.json() as { id: string; name: string };

      // Also verify ad account access if configured
      if (integration.config?.selectedAdAccountId) {
        try {
          await this.getAdAccountDetails(integration, integration.config.selectedAdAccountId);
        } catch {
          return {
            success: false,
            message: 'Connected to Meta but cannot access the selected ad account.',
          };
        }
      }

      return {
        success: true,
        message: 'Successfully connected to Meta Ads',
        data: {
          userId: userData.id,
          userName: userData.name,
          adAccountId: integration.config?.selectedAdAccountId,
        },
      };
    } catch (error) {
      logger.error('Meta Ads connection test failed', { error: (error as Error).message });
      return {
        success: false,
        message: (error as Error).message,
      };
    }
  }
}
