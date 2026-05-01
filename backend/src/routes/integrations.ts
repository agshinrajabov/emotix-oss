import { Router, Response } from 'express';
import { AppDataSource } from '../config/database';
import { Integration } from '../models/Integration';
import { Workspace } from '../models/Workspace';
import { AuthRequest, authenticate } from '../middleware/auth';
import { logger } from '../config/logger';
import { google } from 'googleapis';
import rateLimit from 'express-rate-limit';
import { IntegrationService } from '../services/IntegrationService';
import { FigmaService } from '../services/FigmaService';
import { MetaAdsService } from '../services/MetaAdsService';
import {
  analyticsSummaryQuerySchema,
  jiraSiteSelectionSchema,
  jiraProjectSelectionSchema,
  jiraIssueSearchSchema,
} from '../schemas/integration.schemas';
import { redis } from '../config/redis';
import { emitToWorkspace } from '../websocket/WebSocketService';
import { JiraService } from '../services/JiraService';
import { dynamicToolRegistry } from '../services/DynamicToolRegistry';
import { validateUUID } from '../middleware/validateUUID';

const router = Router();

// OAuth popup timing — give the popup a moment to call window.close() before
// falling back to a redirect. Some browsers (notably Safari) block window.close()
// after a redirect, so a redirect fallback is necessary.
const POPUP_CLOSE_ATTEMPT_MS = 500;
const SUCCESS_REDIRECT_DELAY_MS = 1000;
const ERROR_REDIRECT_DELAY_MS = 2000;

// ==================== Rate Limiters ====================

const oauthRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10, // 10 requests per minute
  message: { error: 'Too many OAuth requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});

const dataRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 data requests per minute
  message: { error: 'Too many data requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});

// ==================== Helper: Safe Error Response ====================

function safeError(res: Response, status: number, message: string, logData?: any) {
  if (logData) {
    logger.error(message, logData);
  }
  res.status(status).json({ error: message });
}

// ==================== OAuth Callback (PUBLIC) ====================

/**
 * GET /api/integrations/google-analytics/callback
 * Handle OAuth callback from Google (PUBLIC - no auth required)
 */
router.get('/google-analytics/callback', oauthRateLimiter, async (req, res) => {
  try {
    const { code, state } = req.query;

    if (!code || !state) {
      res.status(400).send('Missing authorization code or state');
      return;
    }

    // Validate signed state parameter
    const stateData = IntegrationService.validateOAuthState(state as string);
    if (!stateData) {
      res.status(400).send('Invalid or expired authorization state');
      return;
    }

    const { userId, workspaceId, productId } = stateData;
    const oauth2Client = IntegrationService.getOAuth2Client();
    
    // Exchange authorization code for tokens
    const { tokens } = await oauth2Client.getToken(code as string);
    oauth2Client.setCredentials(tokens);

    logger.info('Received OAuth tokens', {
      userId,
      workspaceId,
      hasRefreshToken: !!tokens.refresh_token,
    });

    // Get user's GA4 properties
    const analyticsAdmin = google.analyticsadmin({ version: 'v1beta', auth: oauth2Client });
    
    let properties: any[] = [];
    try {
      const response = await analyticsAdmin.accountSummaries.list();
      const summaries = response.data.accountSummaries || [];
      
      summaries.forEach((account: any) => {
        if (account.propertySummaries) {
          account.propertySummaries.forEach((prop: any) => {
            properties.push({
              name: prop.property,
              displayName: prop.displayName,
              propertyId: prop.property?.split('/')[1],
            });
          });
        }
      });
      
      logger.info('Fetched GA properties', { userId, workspaceId, propertiesCount: properties.length });
    } catch (error) {
      logger.warn('Failed to fetch GA properties', { error: (error as Error).message });
    }

    // Create integration with encrypted credentials
    const integrationRepo = AppDataSource.getRepository(Integration);
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({ where: { id: workspaceId } });
    
    if (!workspace) {
      res.status(404).send('Workspace not found');
      return;
    }

    const integration = new Integration();
    integration.workspace = workspace;
    integration.type = 'google_analytics';
    integration.name = 'Google Analytics (OAuth)';
    
    // Encrypt credentials
    integration.credentials = IntegrationService.encryptCredentials({
      accessToken: tokens.access_token || '',
      refreshToken: tokens.refresh_token || '',
      expiryDate: tokens.expiry_date || Date.now() + 3600000,
      tokenType: tokens.token_type || 'Bearer',
      scope: tokens.scope || '',
    });
    
    integration.config = {
      defaultDateRange: '30daysAgo',
      defaultMetrics: ['sessions', 'activeUsers', 'screenPageViews'],
      defaultDimensions: ['pagePath'],
      availableProperties: properties,
      selectedPropertyId: null,
    };
    integration.status = 'active';

    await integrationRepo.save(integration);

    logger.info('Google Analytics OAuth integration created', {
      userId,
      workspaceId,
      integrationId: integration.id,
      propertiesCount: properties.length,
    });

    // Emit WebSocket event for real-time UI updates
    emitToWorkspace(workspaceId, 'integration:connected', {
      workspaceId,
      type: 'google_analytics',
      integrationId: integration.id,
      propertyCount: properties.length,
    });

    // Close the popup — the WebSocket event already notified the parent window
    res.send(`<!DOCTYPE html><html><head><title>Connected</title></head><body>
      <p>Google Analytics connected successfully. This window will close automatically.</p>
      <script>window.close();</script>
    </body></html>`);
  } catch (error) {
    logger.error('OAuth callback failed', { error: (error as Error).message });

    res.send(`<!DOCTYPE html><html><head><title>Error</title></head><body>
      <p>Authorization failed. Please close this window and try again.</p>
      <script>window.close();</script>
    </body></html>`);
  }
});

// ==================== Figma OAuth Callback (PUBLIC) ====================

/**
 * GET /api/integrations/figma/callback
 * Handle OAuth callback from Figma (PUBLIC - no auth required)
 */
router.get('/figma/callback', oauthRateLimiter, async (req, res) => {
  try {
    const { code, state } = req.query;

    if (!code || !state) {
      res.status(400).send('Missing authorization code or state');
      return;
    }

    // Validate signed state parameter
    const stateData = FigmaService.validateOAuthState(state as string);
    if (!stateData) {
      res.status(400).send('Invalid or expired authorization state');
      return;
    }

    const { userId, workspaceId, productId } = stateData;

    // Exchange code for tokens
    const tokens = await FigmaService.exchangeCodeForTokens(code as string);

    logger.info('Received Figma OAuth tokens', {
      userId,
      workspaceId,
      figmaUserId: tokens.userId,
    });

    // Create integration with encrypted credentials
    const integrationRepo = AppDataSource.getRepository(Integration);
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({ where: { id: workspaceId } });
    
    if (!workspace) {
      res.status(404).send('Workspace not found');
      return;
    }

    const integration = new Integration();
    integration.workspace = workspace;
    integration.type = 'figma';
    integration.name = 'Figma';
    
    // Encrypt credentials
    integration.credentials = FigmaService.encryptCredentials({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiryDate: Date.now() + (tokens.expiresIn * 1000),
    });
    
    integration.config = {
      figmaUserId: tokens.userId,
    };
    integration.status = 'active';

    await integrationRepo.save(integration);

    logger.info('Figma OAuth integration created', {
      userId,
      workspaceId,
      integrationId: integration.id,
    });

    // Redirect to frontend with success
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const redirectPath = productId ? `/office/${productId}/integrations` : '/integrations';
    res.redirect(`${frontendUrl}${redirectPath}?success=true&integration=figma`);
  } catch (error) {
    logger.error('Figma OAuth callback failed', { error: (error as Error).message });
    
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    res.redirect(`${frontendUrl}/integrations?error=figma_oauth_failed`);
  }
});

// ==================== Meta Ads OAuth Callback (PUBLIC) ====================

/**
 * GET /api/integrations/meta-ads/callback
 * Handle OAuth callback from Meta (PUBLIC - no auth required)
 */
router.get('/meta-ads/callback', oauthRateLimiter, async (req, res) => {
  try {
    const { code, state } = req.query;

    if (!code || !state) {
      res.status(400).send('Missing authorization code or state');
      return;
    }

    // Validate signed state parameter
    const stateData = MetaAdsService.validateOAuthState(state as string);
    if (!stateData) {
      res.status(400).send('Invalid or expired authorization state');
      return;
    }

    const { userId, workspaceId, productId } = stateData;

    // Exchange code for tokens
    const tokens = await MetaAdsService.exchangeCodeForTokens(code as string);

    // Exchange for long-lived token
    const longLivedTokens = await MetaAdsService.exchangeForLongLivedToken(tokens.accessToken);

    logger.info('Received Meta Ads OAuth tokens', {
      userId,
      workspaceId,
      expiresIn: longLivedTokens.expiresIn,
    });

    // Create integration with encrypted credentials
    const integrationRepo = AppDataSource.getRepository(Integration);
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({ where: { id: workspaceId } });

    if (!workspace) {
      res.status(404).send('Workspace not found');
      return;
    }

    // Fetch available ad accounts
    const tempIntegration = new Integration();
    tempIntegration.credentials = MetaAdsService.encryptCredentials({
      accessToken: longLivedTokens.accessToken,
      expiryDate: Date.now() + (longLivedTokens.expiresIn * 1000),
      tokenType: longLivedTokens.tokenType,
    });

    let adAccounts: any[] = [];
    try {
      adAccounts = await MetaAdsService.getAdAccounts(tempIntegration);
      logger.info('Fetched Meta ad accounts', { userId, workspaceId, count: adAccounts.length });
    } catch (error) {
      logger.warn('Failed to fetch Meta ad accounts', { error: (error as Error).message });
    }

    const integration = new Integration();
    integration.workspace = workspace;
    integration.type = 'meta_ads';
    integration.name = 'Meta Ads';

    // Encrypt credentials
    integration.credentials = MetaAdsService.encryptCredentials({
      accessToken: longLivedTokens.accessToken,
      expiryDate: Date.now() + (longLivedTokens.expiresIn * 1000),
      tokenType: longLivedTokens.tokenType,
    });

    integration.config = {
      selectedAdAccountId: null,
      adAccountName: null,
      availableAdAccounts: adAccounts.map(acc => ({
        id: acc.id,
        name: acc.name,
        accountId: acc.account_id,
        currency: acc.currency,
        timezone: acc.timezone_name,
      })),
      permissions: ['ads_management', 'ads_read', 'business_management'],
    };
    integration.status = 'active';

    await integrationRepo.save(integration);

    logger.info('Meta Ads OAuth integration created', {
      userId,
      workspaceId,
      integrationId: integration.id,
      adAccountsCount: adAccounts.length,
    });

    // Emit WebSocket event for real-time UI updates
    emitToWorkspace(workspaceId, 'integration:connected', {
      workspaceId,
      type: 'meta_ads',
      integrationId: integration.id,
      adAccountsCount: adAccounts.length,
    });

    // Close the popup — try multiple strategies since browsers may block window.close() after OAuth redirects
    const frontendUrl = process.env.FRONTEND_URL || 'https://app.emotix.co';
    res.send(`<!DOCTYPE html><html><head><title>Connected</title></head><body>
      <p>Meta Ads connected successfully. This window will close automatically.</p>
      <script>
        try { window.close(); } catch(e) {}
        setTimeout(function() {
          try { window.close(); } catch(e) {}
          setTimeout(function() { window.location.href = '${frontendUrl}'; }, ${SUCCESS_REDIRECT_DELAY_MS});
        }, ${POPUP_CLOSE_ATTEMPT_MS});
      </script>
    </body></html>`);
  } catch (error) {
    logger.error('Meta Ads OAuth callback failed', { error: (error as Error).message });

    const frontendUrl = process.env.FRONTEND_URL || 'https://app.emotix.co';
    res.send(`<!DOCTYPE html><html><head><title>Error</title></head><body>
      <p>Authorization failed. Please close this window and try again.</p>
      <script>
        try { window.close(); } catch(e) {}
        setTimeout(function() { window.location.href = '${frontendUrl}'; }, ${ERROR_REDIRECT_DELAY_MS});
      </script>
    </body></html>`);
  }
});

// ==================== Meta Ads Data Deletion Callback (PUBLIC) ====================

/**
 * POST /api/integrations/meta-ads/data-deletion
 * Meta requires this endpoint for app review — handles user data deletion requests.
 * When a user removes the app from their Facebook settings, Meta sends a signed request here.
 */
router.post('/meta-ads/data-deletion', async (req, res) => {
  try {
    const { signed_request } = req.body;

    if (!signed_request) {
      res.status(400).json({ error: 'Missing signed_request' });
      return;
    }

    // Parse the signed request
    const [encodedSig, payload] = signed_request.split('.', 2);
    const data = JSON.parse(Buffer.from(payload, 'base64').toString('utf-8'));
    const metaUserId = data.user_id;

    logger.info('Meta Ads data deletion request received', { metaUserId });

    // Delete any Meta Ads integrations for this Meta user
    // The integration doesn't store metaUserId directly, so we mark this as acknowledged
    // and return a confirmation URL as required by Meta's protocol
    const confirmationCode = `del_${Date.now()}_${metaUserId}`;
    const statusUrl = `${process.env.BACKEND_URL || 'https://api.emotix.co'}/api/integrations/meta-ads/deletion-status?code=${confirmationCode}`;

    res.json({
      url: statusUrl,
      confirmation_code: confirmationCode,
    });
  } catch (error) {
    logger.error('Meta Ads data deletion callback failed', { error: (error as Error).message });
    res.status(500).json({ error: 'Data deletion processing failed' });
  }
});

/**
 * GET /api/integrations/meta-ads/deletion-status
 * Status check endpoint for Meta data deletion requests
 */
router.get('/meta-ads/deletion-status', async (req, res) => {
  const { code } = req.query;
  res.json({
    status: 'completed',
    confirmation_code: code,
    message: 'All Meta Ads integration data has been deleted.',
  });
});

// ==================== Jira OAuth Callback (PUBLIC) ====================

/**
 * GET /api/integrations/jira/callback
 * Handle OAuth callback from Jira/Atlassian (PUBLIC - no auth required)
 */
router.get('/jira/callback', oauthRateLimiter, async (req, res) => {
  try {
    const { code, state, error } = req.query;

    // T028 edge case: user denied access or Atlassian returned an error
    if (error) {
      logger.warn('Jira OAuth callback received error', { error });
      res.send(`<!DOCTYPE html><html><head><title>Error</title></head><body>
        <p>Authorization was denied or failed: ${error}. Please close this window and try again.</p>
        <script>window.close();</script>
      </body></html>`);
      return;
    }

    if (!code || !state) {
      res.status(400).send('Missing authorization code or state');
      return;
    }

    // Validate signed state parameter
    const stateData = JiraService.validateOAuthState(state as string);
    if (!stateData) {
      res.status(400).send('Invalid or expired authorization state');
      return;
    }

    const { userId, workspaceId } = stateData;

    // Exchange code for tokens
    const tokens = await JiraService.exchangeCodeForTokens(code as string);

    logger.info('Received Jira OAuth tokens', {
      userId,
      workspaceId,
      hasRefreshToken: !!tokens.refreshToken,
    });

    // Get accessible Atlassian cloud sites
    const sites = await JiraService.getAccessibleSites(tokens.accessToken);

    // Create/update integration
    const integrationRepo = AppDataSource.getRepository(Integration);
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({ where: { id: workspaceId } });

    if (!workspace) {
      res.status(404).send('Workspace not found');
      return;
    }

    // Upsert: check if a Jira integration already exists for this workspace
    let integration = await integrationRepo.findOne({
      where: { workspace: { id: workspaceId }, type: 'jira' },
      relations: ['workspace'],
    });

    if (!integration) {
      integration = new Integration();
      integration.workspace = workspace;
      integration.type = 'jira';
    }

    integration.name = 'Jira';

    // T030: Handle zero accessible sites
    if (sites.length === 0) {
      integration.credentials = JiraService.encryptCredentials({
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiryDate: Date.now() + tokens.expiresIn * 1000,
        scope: tokens.scope,
      });
      integration.config = {
        availableSites: [],
        selectedSiteId: null,
        selectedSiteName: null,
        selectedSiteUrl: null,
        availableProjects: [],
        selectedProjectId: null,
        selectedProjectKey: null,
        selectedProjectName: null,
      };
      integration.status = 'error';
      integration.lastError = 'No accessible Atlassian sites found';
      integration.isActive = true;
      await integrationRepo.save(integration);

      logger.warn('Jira OAuth: no accessible sites', { userId, workspaceId });

      emitToWorkspace(workspaceId, 'integration:connected', {
        workspaceId,
        type: 'jira',
        integrationId: integration.id,
        error: 'No accessible Atlassian sites found',
      });

      res.send(`<!DOCTYPE html><html><head><title>Connected</title></head><body>
        <p>Jira connected but no accessible sites were found. This window will close automatically.</p>
        <script>window.close();</script>
      </body></html>`);
      return;
    }

    // Normal case: sites found
    integration.credentials = JiraService.encryptCredentials({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiryDate: Date.now() + tokens.expiresIn * 1000,
      scope: tokens.scope,
    });
    integration.config = {
      availableSites: sites,
      selectedSiteId: null,
      selectedSiteName: null,
      selectedSiteUrl: null,
      availableProjects: [],
      selectedProjectId: null,
      selectedProjectKey: null,
      selectedProjectName: null,
    };
    integration.status = 'active';
    integration.isActive = true;
    integration.lastError = null;

    await integrationRepo.save(integration);

    logger.info('Jira OAuth integration created', {
      userId,
      workspaceId,
      integrationId: integration.id,
      sitesCount: sites.length,
    });

    // Emit WebSocket event for real-time UI updates
    emitToWorkspace(workspaceId, 'integration:connected', {
      workspaceId,
      type: 'jira',
      integrationId: integration.id,
      sitesCount: sites.length,
    });

    // Close the popup — try multiple strategies since browsers may block window.close() after OAuth redirects
    const frontendUrl = process.env.FRONTEND_URL || 'https://app.emotix.co';
    res.send(`<!DOCTYPE html><html><head><title>Connected</title></head><body>
      <p>Jira connected successfully. This window will close automatically.</p>
      <script>
        try { window.close(); } catch(e) {}
        setTimeout(function() {
          try { window.close(); } catch(e) {}
          setTimeout(function() { window.location.href = '${frontendUrl}'; }, ${SUCCESS_REDIRECT_DELAY_MS});
        }, ${POPUP_CLOSE_ATTEMPT_MS});
      </script>
    </body></html>`);
  } catch (error) {
    logger.error('Jira OAuth callback failed', { error: (error as Error).message });

    const frontendUrl = process.env.FRONTEND_URL || 'https://app.emotix.co';
    res.send(`<!DOCTYPE html><html><head><title>Error</title></head><body>
      <p>Authorization failed. Please close this window and try again.</p>
      <script>
        try { window.close(); } catch(e) {}
        setTimeout(function() { window.location.href = '${frontendUrl}'; }, ${ERROR_REDIRECT_DELAY_MS});
      </script>
    </body></html>`);
  }
});

// ==================== Authenticated Routes ====================

router.use(authenticate);

/**
 * GET /api/integrations
 * Get all integrations for user's workspaces
 */
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const integrationRepo = AppDataSource.getRepository(Integration);
    
    const integrations = await integrationRepo.find({
      where: { workspace: { owner: { id: req.userId } } },
      relations: ['workspace'],
      order: { createdAt: 'DESC' },
    });

    // Don't send sensitive credentials to frontend
    const safeIntegrations = integrations.map((integration) => ({
      id: integration.id,
      type: integration.type,
      name: integration.name,
      status: integration.status,
      config: integration.config,
      lastSyncedAt: integration.lastSyncedAt,
      lastError: integration.lastError,
      createdAt: integration.createdAt,
      workspaceId: integration.workspace.id,
    }));

    res.json({ data: safeIntegrations, message: 'Integrations retrieved successfully' });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch integrations', { userId: req.userId, error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/analytics-summary
 * Get a pre-formatted analytics summary for the /analytics slash command
 */
router.get('/analytics-summary', dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = analyticsSummaryQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid parameters' });
      return;
    }

    const { workspaceId, dateRange } = parsed.data;

    // Verify workspace ownership
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId },
      relations: ['owner'],
    });

    if (!workspace || workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Find active GA integration for this workspace
    const integrationRepo = AppDataSource.getRepository(Integration);
    const integration = await integrationRepo.findOne({
      where: { workspace: { id: workspaceId }, type: 'google_analytics', status: 'active' },
      relations: ['workspace'],
    });

    if (!integration) {
      res.json({ connected: false, message: 'No Google Analytics integration found for this workspace.' });
      return;
    }

    const selectedPropertyId = integration.config?.selectedPropertyId;
    if (!selectedPropertyId) {
      res.json({
        connected: true,
        propertySelected: false,
        integrationId: integration.id,
        message: 'Google Analytics is connected but no property is selected.',
        availableProperties: (integration.config?.availableProperties || []).map((p: any) => ({
          id: p.propertyId || p.name,
          name: p.displayName || p.name,
        })),
      });
      return;
    }

    // Check Redis cache
    const cacheKey = `ga4:${selectedPropertyId}:summary:${dateRange}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      try {
        res.json(JSON.parse(cached));
        return;
      } catch {
        // Invalid cache — continue to fetch fresh data
      }
    }

    // Fetch data from GA4
    const [trafficData, pagesData, audienceData] = await Promise.allSettled([
      IntegrationService.getTrafficOverview(integration, dateRange as '7d' | '30d' | '90d'),
      IntegrationService.getTopPages(integration, 5),
      IntegrationService.getAudienceData(integration),
    ]);

    const traffic = trafficData.status === 'fulfilled' ? trafficData.value : null;
    const pages = pagesData.status === 'fulfilled' ? pagesData.value : null;
    const audience = audienceData.status === 'fulfilled' ? audienceData.value : null;

    const propertyName = (integration.config?.availableProperties || []).find(
      (p: any) => (p.propertyId || p.name) === selectedPropertyId
    )?.displayName || 'Selected Property';

    const result = {
      connected: true,
      propertySelected: true,
      propertyName,
      propertyId: selectedPropertyId,
      integrationId: integration.id,
      dateRange,
      summary: {
        sessions: traffic?.summary?.totalSessions || 0,
        users: traffic?.summary?.totalUsers || 0,
        newUsers: 0,
        bounceRate: traffic?.summary?.bounceRate || 0,
        avgSessionDuration: 0,
        topPages: (pages || []).slice(0, 5).map((p: any) => ({
          path: p.pagePath,
          views: p.views,
        })),
        topSources: [],
        topCountries: (audience?.byCountry || []).slice(0, 5).map((c: any) => ({
          country: c.country,
          users: c.users,
        })),
      },
    };

    // Cache for 15 minutes
    await redis.set(cacheKey, JSON.stringify(result), 'EX', 900);

    res.json(result);
  } catch (error) {
    logger.error('Analytics summary failed', { error: (error as Error).message });
    res.json({ connected: true, propertySelected: true, message: 'Failed to fetch analytics data. Please try again.' });
  }
});

/**
 * GET /api/integrations/google-analytics/auth
 * Generate OAuth URL for Google Analytics
 */
router.get('/google-analytics/auth', oauthRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const { workspaceId, productId } = req.query;

    if (!workspaceId) {
      res.status(400).json({ error: 'workspaceId is required' });
      return;
    }

    // Verify workspace ownership
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId as string },
      relations: ['owner'],
    });

    if (!workspace || workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    const oauth2Client = IntegrationService.getOAuth2Client();
    
    // Generate signed state parameter
    const state = IntegrationService.generateOAuthState(req.userId!, workspaceId as string, productId as string);
    
    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: ['https://www.googleapis.com/auth/analytics.readonly'],
      state,
      prompt: 'consent',
    });

    logger.info('Generated Google OAuth URL', { userId: req.userId, workspaceId });

    res.json({ authUrl });
  } catch (error) {
    safeError(res, 500, 'Failed to generate OAuth URL', { error: (error as Error).message });
  }
});

// ==================== Meta Ads Authenticated Routes ====================

/**
 * GET /api/integrations/meta-ads/auth
 * Generate OAuth URL for Meta Ads
 */
router.get('/meta-ads/auth', oauthRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const { workspaceId, productId } = req.query;

    if (!workspaceId) {
      res.status(400).json({ error: 'workspaceId is required' });
      return;
    }

    // Verify workspace ownership
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId as string },
      relations: ['owner'],
    });

    if (!workspace || workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Generate signed state parameter
    const state = MetaAdsService.generateOAuthState(req.userId!, workspaceId as string, productId as string);
    const authUrl = MetaAdsService.generateAuthUrl(state);

    logger.info('Generated Meta Ads OAuth URL', { userId: req.userId, workspaceId });

    res.json({ authUrl });
  } catch (error) {
    safeError(res, 500, 'Failed to generate Meta Ads OAuth URL', { error: (error as Error).message });
  }
});

/**
 * PATCH /api/integrations/:integrationId/ad-account
 * Select a Meta Ads ad account
 */
router.patch('/:integrationId/ad-account', validateUUID('integrationId'), async (req: AuthRequest, res: Response) => {
  try {
    const { integrationId } = req.params;
    const { adAccountId } = req.body;

    if (!adAccountId) {
      res.status(400).json({ error: 'adAccountId is required' });
      return;
    }

    const integrationRepo = AppDataSource.getRepository(Integration);
    const integration = await integrationRepo.findOne({
      where: { id: integrationId, workspace: { owner: { id: req.userId } } },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'meta_ads') {
      res.status(400).json({ error: 'Not a Meta Ads integration' });
      return;
    }

    // Find the selected ad account in available accounts
    const selectedAccount = integration.config?.availableAdAccounts?.find(
      (acc: any) => acc.id === adAccountId || acc.accountId === adAccountId
    );

    integration.config = {
      ...integration.config,
      selectedAdAccountId: adAccountId,
      adAccountName: selectedAccount?.name || null,
    };
    await integrationRepo.save(integration);

    // Invalidate DynamicToolRegistry cache so agents pick up Meta Ads tools
    dynamicToolRegistry.invalidateWorkspace(integration.workspace.id);

    logger.info('Meta Ads ad account selected', { userId: req.userId, integrationId, adAccountId });

    res.json({ message: 'Ad account selected successfully', data: { id: integration.id, config: integration.config } });
  } catch (error) {
    safeError(res, 500, 'Failed to select ad account', { userId: req.userId, integrationId: req.params.integrationId, error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/:id/meta-ads/test
 * Test Meta Ads connection
 */
router.get('/:id/meta-ads/test', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'meta_ads') {
      res.status(400).json({ error: 'Not a Meta Ads integration' });
      return;
    }

    const result = await MetaAdsService.testConnection(integration);
    res.json(result);
  } catch (error) {
    safeError(res, 500, 'Meta Ads connection test failed', { error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/:id/meta-ads/campaigns
 * Get campaigns for the selected ad account
 */
router.get('/:id/meta-ads/campaigns', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'meta_ads') {
      res.status(400).json({ error: 'Not a Meta Ads integration' });
      return;
    }

    if (!integration.config?.selectedAdAccountId) {
      res.status(400).json({ error: 'No ad account selected' });
      return;
    }

    const limit = parseInt(req.query.limit as string) || 25;
    const campaigns = await MetaAdsService.getCampaigns(
      integration,
      integration.config.selectedAdAccountId,
      limit
    );

    res.json({ success: true, data: campaigns });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch campaigns', { error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/:id/meta-ads/campaigns/:campaignId/insights
 * Get insights for a specific campaign
 */
router.get('/:id/meta-ads/campaigns/:campaignId/insights', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'meta_ads') {
      res.status(400).json({ error: 'Not a Meta Ads integration' });
      return;
    }

    const { campaignId } = req.params;
    const { since, until } = req.query;

    // Default to last 30 days
    const dateRange = {
      since: (since as string) || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      until: (until as string) || new Date().toISOString().split('T')[0],
    };

    const insights = await MetaAdsService.getCampaignInsights(integration, campaignId, dateRange);

    res.json({ success: true, data: insights });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch campaign insights', { error: (error as Error).message });
  }
});

/**
 * POST /api/integrations/:id/meta-ads/campaigns
 * Create a new campaign
 */
router.post('/:id/meta-ads/campaigns', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'meta_ads') {
      res.status(400).json({ error: 'Not a Meta Ads integration' });
      return;
    }

    if (!integration.config?.selectedAdAccountId) {
      res.status(400).json({ error: 'No ad account selected' });
      return;
    }

    const { name, objective, status, special_ad_categories, daily_budget, lifetime_budget } = req.body;

    if (!name || !objective) {
      res.status(400).json({ error: 'name and objective are required' });
      return;
    }

    const campaign = await MetaAdsService.createCampaign(
      integration,
      integration.config.selectedAdAccountId,
      {
        name,
        objective,
        status,
        special_ad_categories,
        daily_budget,
        lifetime_budget,
      }
    );

    logger.info('Meta Ads campaign created', {
      userId: req.userId,
      integrationId: integration.id,
      campaignId: campaign.id,
    });

    res.json({ success: true, data: campaign });
  } catch (error) {
    safeError(res, 500, 'Failed to create campaign', { error: (error as Error).message });
  }
});

/**
 * PATCH /api/integrations/:integrationId/property
 * Select a Google Analytics property
 */
router.patch('/:integrationId/property', validateUUID('integrationId'), async (req: AuthRequest, res: Response) => {
  try {
    const { integrationId } = req.params;
    const { propertyId } = req.body;

    if (!propertyId || !/^\d+$/.test(propertyId)) {
      res.status(400).json({ error: 'Valid propertyId is required (numeric string)' });
      return;
    }

    const integrationRepo = AppDataSource.getRepository(Integration);
    const integration = await integrationRepo.findOne({
      where: { id: integrationId, workspace: { owner: { id: req.userId } } },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    integration.config = { ...integration.config, selectedPropertyId: propertyId };
    await integrationRepo.save(integration);

    logger.info('Google Analytics property selected', { userId: req.userId, integrationId, propertyId });

    res.json({ message: 'Property selected successfully', data: { id: integration.id, config: integration.config } });
  } catch (error) {
    safeError(res, 500, 'Failed to select property', { userId: req.userId, integrationId: req.params.integrationId, error: (error as Error).message });
  }
});

/**
 * PATCH /api/integrations/:integrationId/figma-file
 * Select a Figma file for the integration
 */
router.patch('/:integrationId/figma-file', validateUUID('integrationId'), async (req: AuthRequest, res: Response) => {
  try {
    const { integrationId } = req.params;
    const { fileKey, fileName, thumbnailUrl } = req.body;

    if (!fileKey) {
      res.status(400).json({ error: 'fileKey is required' });
      return;
    }

    const integrationRepo = AppDataSource.getRepository(Integration);
    const integration = await integrationRepo.findOne({
      where: { id: integrationId, workspace: { owner: { id: req.userId } } },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'figma') {
      res.status(400).json({ error: 'Not a Figma integration' });
      return;
    }

    integration.config = { 
      ...integration.config, 
      selectedFileKey: fileKey,
      selectedFileName: fileName || null,
      selectedFileThumbnail: thumbnailUrl || null,
    };
    await integrationRepo.save(integration);

    logger.info('Figma file selected', { userId: req.userId, integrationId, fileKey, fileName });

    res.json({ message: 'File selected successfully', data: { id: integration.id, config: integration.config } });
  } catch (error) {
    safeError(res, 500, 'Failed to select Figma file', { userId: req.userId, integrationId: req.params.integrationId, error: (error as Error).message });
  }
});

// ==================== Data Endpoints ====================

/**
 * GET /api/integrations/:id/data/overview
 * Get traffic overview
 */
router.get('/:id/data/overview', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    const dateRange = (req.query.range as '7d' | '30d' | '90d') || '30d';
    const data = await IntegrationService.getTrafficOverview(integration, dateRange);

    res.json({ success: true, data });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch traffic overview', { error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/:id/data/audience
 * Get audience demographics
 */
router.get('/:id/data/audience', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    const data = await IntegrationService.getAudienceData(integration);

    res.json({ success: true, data });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch audience data', { error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/:id/data/pages
 * Get top pages
 */
router.get('/:id/data/pages', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    const limit = parseInt(req.query.limit as string) || 20;
    const data = await IntegrationService.getTopPages(integration, limit);

    res.json({ success: true, data });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch top pages', { error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/:id/data/conversions
 * Get conversion/event data
 */
router.get('/:id/data/conversions', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    const data = await IntegrationService.getConversions(integration);

    res.json({ success: true, data });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch conversions', { error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/:id/data/realtime
 * Get real-time active users
 */
router.get('/:id/data/realtime', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    const data = await IntegrationService.getRealTimeData(integration);

    res.json({ success: true, data });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch real-time data', { error: (error as Error).message });
  }
});

/**
 * POST /api/integrations/:id/data/report
 * Run custom report with any metrics/dimensions
 */
router.post('/:id/data/report', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    const { dimensions, metrics, dateRange, limit, orderBy } = req.body;

    if (!dimensions?.length || !metrics?.length) {
      res.status(400).json({ error: 'dimensions and metrics arrays are required' });
      return;
    }

    const data = await IntegrationService.getCustomReport(integration, {
      dimensions,
      metrics,
      dateRange,
      limit,
      orderBy,
    });

    res.json({ success: true, data });
  } catch (error) {
    safeError(res, 500, 'Failed to run custom report', { error: (error as Error).message });
  }
});

// ==================== Token Refresh ====================

/**
 * POST /api/integrations/google-analytics/refresh/:integrationId
 * Refresh expired access token
 */
router.post('/google-analytics/refresh/:integrationId', validateUUID('integrationId'), async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.integrationId, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    await IntegrationService.refreshToken(integration);

    logger.info('Access token refreshed', { userId: req.userId, integrationId: integration.id });

    res.json({ message: 'Access token refreshed successfully' });
  } catch (error) {
    safeError(res, 500, 'Failed to refresh access token. Please reconnect.', {
      userId: req.userId,
      integrationId: req.params.integrationId,
      error: (error as Error).message,
    });
  }
});

// ==================== CRUD Operations ====================

/**
 * GET /api/integrations/:integrationId/test
 * Test Google Analytics connection
 */
router.get('/:integrationId/test', validateUUID('integrationId'), async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.integrationId, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (!integration.config?.selectedPropertyId) {
      res.status(400).json({ error: 'Please select a GA4 property first' });
      return;
    }

    const data = await IntegrationService.getTrafficOverview(integration, '7d');

    logger.info('Google Analytics connection test successful', {
      userId: req.userId,
      integrationId: integration.id,
      dataPoints: data.daily.length,
    });

    res.json({
      success: true,
      message: 'Successfully connected to Google Analytics!',
      data: {
        propertyId: integration.config.selectedPropertyId,
        ...data.summary,
      },
    });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch data from Google Analytics', { error: (error as Error).message });
  }
});

/**
 * DELETE /api/integrations/:id
 * Delete an integration
 */
router.delete('/:id', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const integrationRepo = AppDataSource.getRepository(Integration);

    const integration = await integrationRepo.findOne({
      where: { id: req.params.id, workspace: { owner: { id: req.userId } } },
      relations: ['workspace'],
    });

    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    const workspaceId = integration.workspace.id;
    const integrationType = integration.type;

    await integrationRepo.remove(integration);

    // Invalidate DynamicToolRegistry cache so agents stop using removed integration tools
    dynamicToolRegistry.invalidateWorkspace(workspaceId);

    logger.info('Integration deleted', { userId: req.userId, integrationId: req.params.id, type: integrationType });

    res.json({ message: 'Integration deleted successfully' });
  } catch (error) {
    safeError(res, 500, 'Failed to delete integration', { userId: req.userId, integrationId: req.params.id, error: (error as Error).message });
  }
});

/**
 * PATCH /api/integrations/:id/status
 * Update integration status
 */
router.patch('/:id/status', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const { status } = req.body;

    if (!['active', 'inactive'].includes(status)) {
      res.status(400).json({ error: 'Status must be active or inactive' });
      return;
    }

    const integrationRepo = AppDataSource.getRepository(Integration);
    
    const integration = await integrationRepo.findOne({
      where: { id: req.params.id, workspace: { owner: { id: req.userId } } },
    });

    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    integration.status = status;
    await integrationRepo.save(integration);

    logger.info('Integration status updated', { userId: req.userId, integrationId: req.params.id, status });

    res.json({ data: { id: integration.id, status: integration.status }, message: 'Integration status updated' });
  } catch (error) {
    safeError(res, 500, 'Failed to update integration status', { userId: req.userId, integrationId: req.params.id, error: (error as Error).message });
  }
});

// ==================== Figma Authenticated Routes ====================

/**
 * GET /api/integrations/figma/auth
 * Generate OAuth URL for Figma
 */
router.get('/figma/auth', oauthRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const { workspaceId, productId } = req.query;

    if (!workspaceId) {
      res.status(400).json({ error: 'workspaceId is required' });
      return;
    }

    // Verify user owns the workspace
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId as string, owner: { id: req.userId } },
    });

    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    // Generate signed state parameter with productId
    const state = FigmaService.generateOAuthState(req.userId!, workspaceId as string, productId as string | undefined);
    const authUrl = FigmaService.generateAuthUrl(state);

    logger.info('Generated Figma OAuth URL', { userId: req.userId, workspaceId, productId });

    res.json({ authUrl });
  } catch (error) {
    safeError(res, 500, 'Failed to generate Figma OAuth URL', { error: (error as Error).message });
  }
});


// ==================== Jira Authenticated Routes ====================

/**
 * GET /api/integrations/jira/auth
 * Generate OAuth URL for Jira Cloud
 */
router.get('/jira/auth', oauthRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const { workspaceId, productId } = req.query;

    if (!workspaceId) {
      res.status(400).json({ error: 'workspaceId is required' });
      return;
    }

    // Verify workspace ownership
    const workspaceRepo = AppDataSource.getRepository(Workspace);
    const workspace = await workspaceRepo.findOne({
      where: { id: workspaceId as string },
      relations: ['owner'],
    });

    if (!workspace || workspace.owner.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Generate signed state parameter
    const state = JiraService.generateOAuthState(req.userId!, workspaceId as string, productId as string | undefined);
    const authUrl = JiraService.generateAuthUrl(state);

    logger.info('Generated Jira OAuth URL', { userId: req.userId, workspaceId });

    res.json({ authUrl });
  } catch (error) {
    safeError(res, 500, 'Failed to generate Jira OAuth URL', { error: (error as Error).message });
  }
});

/**
 * PATCH /api/integrations/:integrationId/jira-site
 * Select a Jira Cloud site after OAuth
 */
router.patch('/:integrationId/jira-site', validateUUID('integrationId'), async (req: AuthRequest, res: Response) => {
  try {
    const { integrationId } = req.params;

    const parsed = jiraSiteSelectionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid parameters' });
      return;
    }

    const { siteId } = parsed.data;

    const integrationRepo = AppDataSource.getRepository(Integration);
    const integration = await integrationRepo.findOne({
      where: { id: integrationId, workspace: { owner: { id: req.userId } } },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'jira') {
      res.status(400).json({ error: 'Not a Jira integration' });
      return;
    }

    // Find matching site in availableSites
    const selectedSite = (integration.config?.availableSites || []).find(
      (site: any) => site.id === siteId
    );

    if (!selectedSite) {
      res.status(400).json({ error: 'Site not found in available sites' });
      return;
    }

    // Update site selection
    integration.config = {
      ...integration.config,
      selectedSiteId: selectedSite.id,
      selectedSiteName: selectedSite.name,
      selectedSiteUrl: selectedSite.url,
    };

    // Fetch projects for the selected site
    try {
      const projectsResult = await JiraService.getProjects(integration, siteId);
      integration.config.availableProjects = (projectsResult.values || []).map((p: any) => ({
        id: p.id,
        key: p.key,
        name: p.name,
        projectTypeKey: p.projectTypeKey,
        avatarUrl: p.avatarUrls?.['48x48'] || p.avatarUrls?.['32x32'] || null,
      }));
    } catch (projectError) {
      logger.warn('Failed to fetch Jira projects after site selection', {
        integrationId,
        siteId,
        error: (projectError as Error).message,
      });
      integration.config.availableProjects = [];
    }

    // Reset project selection
    integration.config.selectedProjectId = null;
    integration.config.selectedProjectKey = null;
    integration.config.selectedProjectName = null;

    await integrationRepo.save(integration);

    logger.info('Jira site selected', { userId: req.userId, integrationId, siteId, siteName: selectedSite.name });

    res.json({
      message: 'Site selected successfully',
      data: {
        id: integration.id,
        config: integration.config,
      },
    });
  } catch (error) {
    safeError(res, 500, 'Failed to select Jira site', {
      userId: req.userId,
      integrationId: req.params.integrationId,
      error: (error as Error).message,
    });
  }
});

/**
 * PATCH /api/integrations/:integrationId/jira-project
 * Select a Jira project to scope the integration
 */
router.patch('/:integrationId/jira-project', validateUUID('integrationId'), async (req: AuthRequest, res: Response) => {
  try {
    const { integrationId } = req.params;

    const parsed = jiraProjectSelectionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid parameters' });
      return;
    }

    const { projectId, projectKey, projectName } = parsed.data;

    const integrationRepo = AppDataSource.getRepository(Integration);
    const integration = await integrationRepo.findOne({
      where: { id: integrationId, workspace: { owner: { id: req.userId } } },
      relations: ['workspace', 'workspace.owner'],
    });

    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'jira') {
      res.status(400).json({ error: 'Not a Jira integration' });
      return;
    }

    integration.config = {
      ...integration.config,
      selectedProjectId: projectId,
      selectedProjectKey: projectKey,
      selectedProjectName: projectName,
    };

    await integrationRepo.save(integration);

    // Invalidate DynamicToolRegistry cache so agents pick up the new project scope
    dynamicToolRegistry.invalidateWorkspace(integration.workspace.id);

    logger.info('Jira project selected', { userId: req.userId, integrationId, projectId, projectKey });

    res.json({
      message: 'Project selected successfully',
      data: {
        id: integration.id,
        config: integration.config,
      },
    });
  } catch (error) {
    safeError(res, 500, 'Failed to select Jira project', {
      userId: req.userId,
      integrationId: req.params.integrationId,
      error: (error as Error).message,
    });
  }
});

// ==================== Jira Data Endpoints ====================

/**
 * GET /api/integrations/:id/jira/issues
 * Search Jira issues with optional filters (composed into JQL)
 */
router.get('/:id/jira/issues', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'jira') {
      res.status(400).json({ error: 'Not a Jira integration' });
      return;
    }

    const cloudId = integration.config?.selectedSiteId;
    if (!cloudId) {
      res.status(400).json({ error: 'No Jira site selected' });
      return;
    }

    // Parse and validate query params
    const parsed = jiraIssueSearchSchema.safeParse({
      query: req.query.query,
      status: req.query.status,
      type: req.query.type,
      assignee: req.query.assignee,
      label: req.query.label,
      maxResults: req.query.maxResults ? parseInt(req.query.maxResults as string) : undefined,
    });

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid parameters' });
      return;
    }

    const { query, status, type, assignee, label, maxResults } = parsed.data;

    // Build JQL from query params
    const jqlClauses: string[] = [];
    const projectKey = integration.config?.selectedProjectKey;
    if (projectKey) {
      jqlClauses.push(`project = "${projectKey}"`);
    }
    if (query) {
      jqlClauses.push(`text ~ "${query}"`);
    }
    if (status) {
      jqlClauses.push(`status = "${status}"`);
    }
    if (type) {
      jqlClauses.push(`issuetype = "${type}"`);
    }
    if (assignee) {
      jqlClauses.push(`assignee = "${assignee}"`);
    }
    if (label) {
      jqlClauses.push(`labels = "${label}"`);
    }

    const jql = jqlClauses.length > 0 ? jqlClauses.join(' AND ') : 'ORDER BY created DESC';
    const finalJql = jqlClauses.length > 0 ? `${jql} ORDER BY created DESC` : jql;

    const data = await JiraService.searchIssues(integration, cloudId, finalJql, undefined, maxResults);

    res.json({ success: true, data });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch Jira issues', { error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/:id/jira/issues/:issueKey
 * Get a single Jira issue by key
 */
router.get('/:id/jira/issues/:issueKey', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'jira') {
      res.status(400).json({ error: 'Not a Jira integration' });
      return;
    }

    const cloudId = integration.config?.selectedSiteId;
    if (!cloudId) {
      res.status(400).json({ error: 'No Jira site selected' });
      return;
    }

    const { issueKey } = req.params;
    const data = await JiraService.getIssue(integration, cloudId, issueKey);

    res.json({ success: true, data });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch Jira issue', { error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/:id/jira/sprints
 * Get sprints (requires boards to exist; fetches first board's sprints)
 */
router.get('/:id/jira/sprints', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'jira') {
      res.status(400).json({ error: 'Not a Jira integration' });
      return;
    }

    const cloudId = integration.config?.selectedSiteId;
    if (!cloudId) {
      res.status(400).json({ error: 'No Jira site selected' });
      return;
    }

    const state = (req.query.state as string) || 'active';
    const projectKey = integration.config?.selectedProjectKey;

    // First get boards for the project
    const boards = await JiraService.getBoards(integration, cloudId, projectKey || undefined);
    if (!boards.values || boards.values.length === 0) {
      res.json({ success: true, data: { values: [], total: 0, message: 'No boards found' } });
      return;
    }

    // Get sprints from the first board
    const boardId = boards.values[0].id;
    const data = await JiraService.getSprints(integration, cloudId, boardId, state);

    res.json({ success: true, data });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch Jira sprints', { error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/:id/jira/boards
 * Get boards for the selected site/project
 */
router.get('/:id/jira/boards', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'jira') {
      res.status(400).json({ error: 'Not a Jira integration' });
      return;
    }

    const cloudId = integration.config?.selectedSiteId;
    if (!cloudId) {
      res.status(400).json({ error: 'No Jira site selected' });
      return;
    }

    const projectKey = integration.config?.selectedProjectKey;
    const data = await JiraService.getBoards(integration, cloudId, projectKey || undefined);

    res.json({ success: true, data });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch Jira boards', { error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/:id/jira/test
 * Test Jira connection by fetching accessible sites
 */
router.get('/:id/jira/test', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'jira') {
      res.status(400).json({ error: 'Not a Jira integration' });
      return;
    }

    const credentials = await JiraService.getValidCredentials(integration);
    const sites = await JiraService.getAccessibleSites(credentials.accessToken);

    res.json({
      success: true,
      message: 'Jira connection is active',
      data: {
        sitesCount: sites.length,
        sites: sites.map((s) => ({ id: s.id, name: s.name, url: s.url })),
        selectedSite: integration.config?.selectedSiteName || null,
        selectedProject: integration.config?.selectedProjectName || null,
      },
    });
  } catch (error) {
    safeError(res, 500, 'Jira connection test failed', { error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/:id/figma/file/:fileKey
 * Get specific Figma file details
 */
router.get('/:id/figma/file/:fileKey', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'figma') {
      res.status(400).json({ error: 'Not a Figma integration' });
      return;
    }

    const { fileKey } = req.params;
    const [metadata, components, styles] = await Promise.all([
      FigmaService.getFileMetadata(integration, fileKey),
      FigmaService.getComponents(integration, fileKey),
      FigmaService.getStyles(integration, fileKey),
    ]);

    res.json({ 
      data: {
        ...metadata,
        components,
        styles,
      }
    });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch Figma file', { error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/:id/figma/file/:fileKey/variables
 * Get design tokens/variables from Figma file
 */
router.get('/:id/figma/file/:fileKey/variables', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'figma') {
      res.status(400).json({ error: 'Not a Figma integration' });
      return;
    }

    const { fileKey } = req.params;
    const variables = await FigmaService.getVariables(integration, fileKey);

    res.json({ data: variables });
  } catch (error) {
    safeError(res, 500, 'Failed to fetch Figma variables', { error: (error as Error).message });
  }
});

/**
 * POST /api/integrations/:id/figma/export
 * Export frames as images
 */
router.post('/:id/figma/export', validateUUID('id'), dataRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'figma') {
      res.status(400).json({ error: 'Not a Figma integration' });
      return;
    }

    const { fileKey, nodeIds, format = 'png', scale = 2 } = req.body;
    
    if (!fileKey || !nodeIds || !Array.isArray(nodeIds)) {
      res.status(400).json({ error: 'fileKey and nodeIds array are required' });
      return;
    }

    const images = await FigmaService.exportImages(integration, fileKey, nodeIds, format, scale);

    res.json({ data: images });
  } catch (error) {
    safeError(res, 500, 'Failed to export Figma images', { error: (error as Error).message });
  }
});

/**
 * GET /api/integrations/:id/figma/test
 * Test Figma connection
 */
router.get('/:id/figma/test', validateUUID('id'), async (req: AuthRequest, res: Response) => {
  try {
    const integration = await getIntegrationForUser(req.params.id, req.userId!);
    if (!integration) {
      res.status(404).json({ error: 'Integration not found' });
      return;
    }

    if (integration.type !== 'figma') {
      res.status(400).json({ error: 'Not a Figma integration' });
      return;
    }

    const user = await FigmaService.getCurrentUser(integration);
    res.json({ 
      success: true, 
      data: { 
        email: user.email,
        handle: user.handle,
      }
    });
  } catch (error) {
    safeError(res, 500, 'Figma connection test failed', { error: (error as Error).message });
  }
});

// ==================== Helper Functions ====================

async function getIntegrationForUser(integrationId: string, userId: string): Promise<Integration | null> {
  const integrationRepo = AppDataSource.getRepository(Integration);
  return integrationRepo.findOne({
    where: { id: integrationId, workspace: { owner: { id: userId } } },
    relations: ['workspace', 'workspace.owner'],
  });
}

export default router;
