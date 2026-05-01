import { AppDataSource } from '../config/database';
import { Integration } from '../models/Integration';
import { logger } from '../config/logger';
import { google } from 'googleapis';
import { BetaAnalyticsDataClient } from '@google-analytics/data';
import { encrypt, decryptJSON, isEncrypted } from '../utils/encryption';
import jwt from 'jsonwebtoken';

// Mutex for token refresh (simple in-memory, use Redis for production clusters)
const refreshLocks = new Map<string, Promise<void>>();

/**
 * IntegrationService
 * 
 * Centralized business logic for third-party integrations
 * Handles OAuth, token refresh, and data fetching
 */
export class IntegrationService {
  
  // ==================== OAuth Helpers ====================
  
  /**
   * Get OAuth2 client for Google APIs
   */
  static getOAuth2Client() {
    return new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      // Prioritize explicit GA callback, default to localhost integration callback
      // DO NOT use GOOGLE_REDIRECT_URI as that is for User Auth (login)
      process.env.GOOGLE_ANALYTICS_REDIRECT_URI || 'http://localhost:3001/api/integrations/google-analytics/callback'
    );
  }

  /**
   * Generate signed OAuth state parameter
   */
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
      return { 
        userId: decoded.userId, 
        workspaceId: decoded.workspaceId,
        productId: decoded.productId
      };
    } catch (error) {
      logger.warn('Invalid OAuth state', { error: (error as Error).message });
      return null;
    }
  }

  // ==================== Token Management ====================

  /**
   * Get valid OAuth credentials, refreshing if needed
   * Uses mutex to prevent race conditions
   */
  static async getValidCredentials(integration: Integration): Promise<{
    accessToken: string;
    refreshToken: string;
    expiryDate: number;
  }> {
    const credentials = this.decryptCredentials(integration);
    
    // Check if token will expire in next 5 minutes
    const expiresIn = credentials.expiryDate - Date.now();
    if (expiresIn > 5 * 60 * 1000) {
      return credentials;
    }

    // Need to refresh - use mutex to prevent concurrent refreshes
    const lockKey = integration.id;
    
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
   */
  static async refreshToken(integration: Integration): Promise<void> {
    const integrationRepo = AppDataSource.getRepository(Integration);
    const credentials = this.decryptCredentials(integration);
    
    if (!credentials.refreshToken) {
      throw new Error('No refresh token available');
    }

    const oauth2Client = this.getOAuth2Client();
    oauth2Client.setCredentials({
      refresh_token: credentials.refreshToken,
    });

    try {
      const { credentials: newTokens } = await oauth2Client.refreshAccessToken();
      
      // Encrypt and save new tokens
      const encryptedCreds = encrypt({
        accessToken: newTokens.access_token || '',
        refreshToken: credentials.refreshToken, // Keep existing refresh token
        expiryDate: newTokens.expiry_date || Date.now() + 3600000,
        tokenType: newTokens.token_type || 'Bearer',
        scope: newTokens.scope || '',
      });

      integration.credentials = { encrypted: encryptedCreds } as any;
      integration.lastSyncedAt = new Date();
      integration.lastError = null;
      integration.status = 'active';
      
      await integrationRepo.save(integration);
      
      logger.info('Token refreshed successfully', { integrationId: integration.id });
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
    refreshToken: string;
    expiryDate: number;
    tokenType?: string;
    scope?: string;
  } {
    const creds = integration.credentials as any;
    
    // Handle encrypted format
    if (creds.encrypted && isEncrypted(creds.encrypted)) {
      return decryptJSON(creds.encrypted);
    }
    
    // Handle legacy unencrypted format
    return {
      accessToken: creds.accessToken || '',
      refreshToken: creds.refreshToken || '',
      expiryDate: creds.expiryDate || 0,
      tokenType: creds.tokenType,
      scope: creds.scope,
    };
  }

  /**
   * Encrypt and save credentials
   */
  static encryptCredentials(credentials: {
    accessToken: string;
    refreshToken: string;
    expiryDate: number;
    tokenType?: string;
    scope?: string;
  }): any {
    return { encrypted: encrypt(credentials) };
  }

  // ==================== Google Analytics Data ====================

  /**
   * Get authenticated GA4 Data client
   */
  static async getGA4Client(integration: Integration): Promise<BetaAnalyticsDataClient> {
    const credentials = await this.getValidCredentials(integration);
    
    const oauth2Client = this.getOAuth2Client();
    oauth2Client.setCredentials({
      access_token: credentials.accessToken,
      refresh_token: credentials.refreshToken,
      expiry_date: credentials.expiryDate,
    });

    return new BetaAnalyticsDataClient({ authClient: oauth2Client });
  }

  /**
   * Get traffic overview (sessions, users, pageviews)
   */
  static async getTrafficOverview(
    integration: Integration,
    dateRange: '7d' | '30d' | '90d' = '30d'
  ): Promise<{
    summary: { totalUsers: number; totalSessions: number; totalPageviews: number; bounceRate: number };
    daily: Array<{ date: string; users: number; sessions: number; pageviews: number }>;
  }> {
    const client = await this.getGA4Client(integration);
    const propertyId = integration.config?.selectedPropertyId;
    
    if (!propertyId) throw new Error('No property selected');

    const startDate = dateRange === '7d' ? '7daysAgo' : dateRange === '30d' ? '30daysAgo' : '90daysAgo';

    const [response] = await this.withRetry(() => 
      client.runReport({
        property: `properties/${propertyId}`,
        dateRanges: [{ startDate, endDate: 'today' }],
        dimensions: [{ name: 'date' }],
        metrics: [
          { name: 'activeUsers' },
          { name: 'sessions' },
          { name: 'screenPageViews' },
          { name: 'bounceRate' },
        ],
      })
    );

    const daily = (response.rows || []).map((row: any) => ({
      date: row.dimensionValues?.[0]?.value || '',
      users: parseInt(row.metricValues?.[0]?.value || '0'),
      sessions: parseInt(row.metricValues?.[1]?.value || '0'),
      pageviews: parseInt(row.metricValues?.[2]?.value || '0'),
    }));

    const summary = {
      totalUsers: daily.reduce((sum, d) => sum + d.users, 0),
      totalSessions: daily.reduce((sum, d) => sum + d.sessions, 0),
      totalPageviews: daily.reduce((sum, d) => sum + d.pageviews, 0),
      bounceRate: parseFloat(response.rows?.[0]?.metricValues?.[3]?.value || '0'),
    };

    return { summary, daily };
  }

  /**
   * Get audience demographics (country, device, browser)
   */
  static async getAudienceData(integration: Integration): Promise<{
    byCountry: Array<{ country: string; users: number; sessions: number }>;
    byDevice: Array<{ device: string; users: number; percentage: number }>;
    byBrowser: Array<{ browser: string; users: number }>;
  }> {
    const client = await this.getGA4Client(integration);
    const propertyId = integration.config?.selectedPropertyId;
    
    if (!propertyId) throw new Error('No property selected');

    const [countryResponse, deviceResponse, browserResponse] = await Promise.all([
      this.withRetry(() => client.runReport({
        property: `properties/${propertyId}`,
        dateRanges: [{ startDate: '30daysAgo', endDate: 'today' }],
        dimensions: [{ name: 'country' }],
        metrics: [{ name: 'activeUsers' }, { name: 'sessions' }],
        limit: 10,
      })),
      this.withRetry(() => client.runReport({
        property: `properties/${propertyId}`,
        dateRanges: [{ startDate: '30daysAgo', endDate: 'today' }],
        dimensions: [{ name: 'deviceCategory' }],
        metrics: [{ name: 'activeUsers' }],
      })),
      this.withRetry(() => client.runReport({
        property: `properties/${propertyId}`,
        dateRanges: [{ startDate: '30daysAgo', endDate: 'today' }],
        dimensions: [{ name: 'browser' }],
        metrics: [{ name: 'activeUsers' }],
        limit: 5,
      })),
    ]);

    const byCountry = (countryResponse[0].rows || []).map((row: any) => ({
      country: row.dimensionValues?.[0]?.value || 'Unknown',
      users: parseInt(row.metricValues?.[0]?.value || '0'),
      sessions: parseInt(row.metricValues?.[1]?.value || '0'),
    }));

    const totalDeviceUsers = (deviceResponse[0].rows || []).reduce(
      (sum: number, row: any) => sum + parseInt(row.metricValues?.[0]?.value || '0'), 0
    );
    const byDevice = (deviceResponse[0].rows || []).map((row: any) => {
      const users = parseInt(row.metricValues?.[0]?.value || '0');
      return {
        device: row.dimensionValues?.[0]?.value || 'Unknown',
        users,
        percentage: totalDeviceUsers > 0 ? Math.round((users / totalDeviceUsers) * 100) : 0,
      };
    });

    const byBrowser = (browserResponse[0].rows || []).map((row: any) => ({
      browser: row.dimensionValues?.[0]?.value || 'Unknown',
      users: parseInt(row.metricValues?.[0]?.value || '0'),
    }));

    return { byCountry, byDevice, byBrowser };
  }

  /**
   * Get top pages by views
   */
  static async getTopPages(
    integration: Integration,
    limit: number = 20
  ): Promise<Array<{
    pagePath: string;
    pageTitle: string;
    views: number;
    avgTimeOnPage: number;
    bounceRate: number;
  }>> {
    const client = await this.getGA4Client(integration);
    const propertyId = integration.config?.selectedPropertyId;
    
    if (!propertyId) throw new Error('No property selected');

    const [response] = await this.withRetry(() => 
      client.runReport({
        property: `properties/${propertyId}`,
        dateRanges: [{ startDate: '30daysAgo', endDate: 'today' }],
        dimensions: [{ name: 'pagePath' }, { name: 'pageTitle' }],
        metrics: [
          { name: 'screenPageViews' },
          { name: 'averageSessionDuration' },
          { name: 'bounceRate' },
        ],
        limit,
        orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
      })
    );

    return (response.rows || []).map((row: any) => ({
      pagePath: row.dimensionValues?.[0]?.value || '',
      pageTitle: row.dimensionValues?.[1]?.value || '',
      views: parseInt(row.metricValues?.[0]?.value || '0'),
      avgTimeOnPage: parseFloat(row.metricValues?.[1]?.value || '0'),
      bounceRate: parseFloat(row.metricValues?.[2]?.value || '0'),
    }));
  }

  /**
   * Get conversion/event data
   */
  static async getConversions(integration: Integration): Promise<Array<{
    eventName: string;
    eventCount: number;
    users: number;
  }>> {
    const client = await this.getGA4Client(integration);
    const propertyId = integration.config?.selectedPropertyId;
    
    if (!propertyId) throw new Error('No property selected');

    const [response] = await this.withRetry(() => 
      client.runReport({
        property: `properties/${propertyId}`,
        dateRanges: [{ startDate: '30daysAgo', endDate: 'today' }],
        dimensions: [{ name: 'eventName' }],
        metrics: [{ name: 'eventCount' }, { name: 'totalUsers' }],
        limit: 20,
        orderBys: [{ metric: { metricName: 'eventCount' }, desc: true }],
      })
    );

    return (response.rows || []).map((row: any) => ({
      eventName: row.dimensionValues?.[0]?.value || '',
      eventCount: parseInt(row.metricValues?.[0]?.value || '0'),
      users: parseInt(row.metricValues?.[1]?.value || '0'),
    }));
  }

  /**
   * Get real-time active users
   */
  static async getRealTimeData(integration: Integration): Promise<{
    activeUsers: number;
    byPage: Array<{ pagePath: string; activeUsers: number }>;
  }> {
    const client = await this.getGA4Client(integration);
    const propertyId = integration.config?.selectedPropertyId;
    
    if (!propertyId) throw new Error('No property selected');

    const [activeUsersResponse, byPageResponse] = await Promise.all([
      this.withRetry(() => client.runRealtimeReport({
        property: `properties/${propertyId}`,
        metrics: [{ name: 'activeUsers' }],
      })),
      this.withRetry(() => client.runRealtimeReport({
        property: `properties/${propertyId}`,
        dimensions: [{ name: 'unifiedScreenName' }],
        metrics: [{ name: 'activeUsers' }],
        limit: 10,
      })),
    ]);

    const activeUsers = parseInt(activeUsersResponse[0].rows?.[0]?.metricValues?.[0]?.value || '0');
    const byPage = (byPageResponse[0].rows || []).map((row: any) => ({
      pagePath: row.dimensionValues?.[0]?.value || '',
      activeUsers: parseInt(row.metricValues?.[0]?.value || '0'),
    }));

    return { activeUsers, byPage };
  }

  /**
   * Run custom report with any metrics/dimensions
   */
  static async getCustomReport(
    integration: Integration,
    params: {
      dimensions: string[];
      metrics: string[];
      dateRange?: { startDate: string; endDate: string };
      limit?: number;
      orderBy?: { field: string; desc?: boolean };
    }
  ): Promise<{
    headers: string[];
    rows: Array<Record<string, string | number>>;
  }> {
    const client = await this.getGA4Client(integration);
    const propertyId = integration.config?.selectedPropertyId;
    
    if (!propertyId) throw new Error('No property selected');

    const [response] = await this.withRetry(() => 
      client.runReport({
        property: `properties/${propertyId}`,
        dateRanges: [params.dateRange || { startDate: '30daysAgo', endDate: 'today' }],
        dimensions: params.dimensions.map(d => ({ name: d })),
        metrics: params.metrics.map(m => ({ name: m })),
        limit: params.limit || 100,
        orderBys: params.orderBy ? [{
          [params.dimensions.includes(params.orderBy.field) ? 'dimension' : 'metric']: {
            [params.dimensions.includes(params.orderBy.field) ? 'dimensionName' : 'metricName']: params.orderBy.field
          },
          desc: params.orderBy.desc ?? true,
        }] : undefined,
      })
    );

    const headers = [...params.dimensions, ...params.metrics];
    const rows = (response.rows || []).map((row: any) => {
      const result: Record<string, string | number> = {};
      params.dimensions.forEach((dim, i) => {
        result[dim] = row.dimensionValues?.[i]?.value || '';
      });
      params.metrics.forEach((metric, i) => {
        const value = row.metricValues?.[i]?.value || '0';
        result[metric] = value.includes('.') ? parseFloat(value) : parseInt(value);
      });
      return result;
    });

    return { headers, rows };
  }

  // ==================== Helpers ====================

  /**
   * Retry wrapper for API calls
   */
  private static async withRetry<T>(
    fn: () => Promise<T>,
    maxRetries: number = 3,
    baseDelayMs: number = 1000
  ): Promise<T> {
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error: any) {
        lastError = error;
        
        // Don't retry on auth errors
        if (error.code === 401 || error.code === 403) {
          throw error;
        }
        
        // Retry on transient errors
        if (attempt < maxRetries - 1) {
          const delay = baseDelayMs * Math.pow(2, attempt);
          logger.warn(`API call failed, retrying in ${delay}ms`, {
            attempt: attempt + 1,
            error: error.message,
          });
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    
    throw lastError;
  }
}
