import { AppDataSource } from '../config/database';
import { Integration } from '../models/Integration';
import { logger } from '../config/logger';
import { encrypt, decryptJSON, isEncrypted } from '../utils/encryption';
import jwt from 'jsonwebtoken';

// Mutex for token refresh (simple in-memory, use Redis for production clusters)
const refreshLocks = new Map<string, Promise<void>>();

/**
 * JiraService
 *
 * Handles Jira Cloud OAuth 2.0 (3LO) authentication and read-only API
 * interactions. Follows the same patterns as FigmaService and
 * IntegrationService for OAuth state, token refresh, and credential
 * encryption.
 */
export class JiraService {
  private static AUTH_URL = 'https://auth.atlassian.com/authorize';
  private static TOKEN_URL = 'https://auth.atlassian.com/oauth/token';
  private static API_BASE = 'https://api.atlassian.com';

  // ==================== OAuth Helpers ====================

  /**
   * Generate the Jira OAuth 2.0 (3LO) authorization URL.
   *
   * @param state - Signed JWT state parameter for CSRF protection
   * @returns Full authorization URL to redirect the user to
   */
  static generateAuthUrl(state: string): string {
    const clientId = process.env.JIRA_CLIENT_ID;
    if (!clientId) {
      throw new Error('JIRA_CLIENT_ID environment variable is required');
    }

    const redirectUri =
      process.env.JIRA_REDIRECT_URI ||
      'http://localhost:3001/api/integrations/jira/callback';

    const scopes = [
      'read:jira-work',
      'read:jira-user',
      'offline_access',
      'read:board-scope:jira-software',
    ].join(' ');

    const params = new URLSearchParams({
      audience: 'api.atlassian.com',
      client_id: clientId,
      scope: scopes,
      redirect_uri: redirectUri,
      response_type: 'code',
      prompt: 'consent',
      state,
    });

    return `${this.AUTH_URL}?${params.toString()}`;
  }

  /**
   * Generate a signed OAuth state parameter (JWT with 10-minute expiry).
   */
  static generateOAuthState(
    userId: string,
    workspaceId: string,
    productId?: string
  ): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET environment variable is required for OAuth');
    }
    return jwt.sign(
      {
        userId,
        workspaceId,
        productId,
        nonce: Math.random().toString(36).slice(2),
      },
      secret,
      { expiresIn: '10m' }
    );
  }

  /**
   * Validate and parse the OAuth state parameter.
   *
   * @returns Decoded payload or null if invalid/expired
   */
  static validateOAuthState(
    state: string
  ): { userId: string; workspaceId: string; productId?: string } | null {
    try {
      const secret = process.env.JWT_SECRET;
      if (!secret) {
        throw new Error(
          'JWT_SECRET environment variable is required for OAuth'
        );
      }
      const decoded = jwt.verify(state, secret) as {
        userId: string;
        workspaceId: string;
        productId?: string;
      };
      return {
        userId: decoded.userId,
        workspaceId: decoded.workspaceId,
        productId: decoded.productId,
      };
    } catch (error) {
      logger.warn('Invalid Jira OAuth state', {
        error: (error as Error).message,
      });
      return null;
    }
  }

  /**
   * Exchange an authorization code for access and refresh tokens.
   */
  static async exchangeCodeForTokens(code: string): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    scope: string;
  }> {
    const clientId = process.env.JIRA_CLIENT_ID;
    const clientSecret = process.env.JIRA_CLIENT_SECRET;
    const redirectUri =
      process.env.JIRA_REDIRECT_URI ||
      'http://localhost:3001/api/integrations/jira/callback';

    if (!clientId || !clientSecret) {
      throw new Error(
        'JIRA_CLIENT_ID and JIRA_CLIENT_SECRET are required'
      );
    }

    const response = await fetch(this.TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      logger.error('Jira token exchange failed', {
        status: response.status,
        body: errorText,
      });
      throw new Error(`Failed to exchange code for tokens: ${errorText}`);
    }

    const data = (await response.json()) as any;

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresIn: data.expires_in,
      scope: data.scope || '',
    };
  }

  // ==================== Credential Encryption ====================

  /**
   * Encrypt credentials for storage in the Integration entity.
   */
  static encryptCredentials(credentials: {
    accessToken: string;
    refreshToken: string;
    expiryDate: number;
    scope?: string;
  }): any {
    return { encrypted: encrypt(credentials) };
  }

  /**
   * Decrypt stored credentials from the Integration entity.
   */
  static decryptCredentials(integration: Integration): {
    accessToken: string;
    refreshToken: string;
    expiryDate: number;
    scope?: string;
  } {
    const creds = integration.credentials as any;

    if (creds.encrypted && isEncrypted(creds.encrypted)) {
      return decryptJSON(creds.encrypted);
    }

    // Legacy unencrypted format
    return {
      accessToken: creds.accessToken || '',
      refreshToken: creds.refreshToken || '',
      expiryDate: creds.expiryDate || 0,
      scope: creds.scope,
    };
  }

  // ==================== Token Management ====================

  /**
   * Get valid credentials, refreshing if the token expires within 5 minutes.
   * Uses a mutex to prevent concurrent refresh races.
   */
  static async getValidCredentials(integration: Integration): Promise<{
    accessToken: string;
    refreshToken: string;
    expiryDate: number;
  }> {
    const credentials = this.decryptCredentials(integration);

    // Token still valid for more than 5 minutes
    const expiresIn = credentials.expiryDate - Date.now();
    if (expiresIn > 5 * 60 * 1000) {
      return credentials;
    }

    // Need to refresh — use mutex to prevent concurrent refreshes
    const lockKey = `jira-${integration.id}`;
    if (!refreshLocks.has(lockKey)) {
      const refreshPromise = this.refreshToken(integration).finally(() =>
        refreshLocks.delete(lockKey)
      );
      refreshLocks.set(lockKey, refreshPromise);
    }

    await refreshLocks.get(lockKey);

    // Re-fetch integration to get updated tokens
    const integrationRepo = AppDataSource.getRepository(Integration);
    const updated = await integrationRepo.findOne({
      where: { id: integration.id },
    });
    if (!updated) throw new Error('Integration not found after refresh');

    return this.decryptCredentials(updated);
  }

  /**
   * Refresh the OAuth access token.
   *
   * CRITICAL: Atlassian uses rotating refresh tokens — each refresh returns
   * a new refresh token that must be persisted. The old refresh token is
   * immediately invalidated.
   */
  static async refreshToken(integration: Integration): Promise<void> {
    const integrationRepo = AppDataSource.getRepository(Integration);
    const credentials = this.decryptCredentials(integration);

    if (!credentials.refreshToken) {
      throw new Error('No refresh token available');
    }

    const clientId = process.env.JIRA_CLIENT_ID;
    const clientSecret = process.env.JIRA_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      throw new Error(
        'JIRA_CLIENT_ID and JIRA_CLIENT_SECRET are required'
      );
    }

    try {
      const response = await fetch(this.TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grant_type: 'refresh_token',
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: credentials.refreshToken,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.error('Jira token refresh failed', {
          integrationId: integration.id,
          status: response.status,
          body: errorText,
        });
        integration.status = 'error';
        integration.lastError = 'Token refresh failed. Please reconnect.';
        await integrationRepo.save(integration);
        throw new Error(`Failed to refresh Jira token: ${errorText}`);
      }

      const data = (await response.json()) as any;

      // CRITICAL: Persist BOTH new accessToken AND new refreshToken
      // Atlassian uses rotating refresh tokens — the old one is now invalid
      const encryptedCreds = encrypt({
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiryDate: Date.now() + data.expires_in * 1000,
        scope: data.scope || credentials.scope || '',
      });

      integration.credentials = { encrypted: encryptedCreds } as any;
      integration.lastSyncedAt = new Date();
      integration.lastError = null;
      integration.status = 'active';

      await integrationRepo.save(integration);

      logger.info('Jira token refreshed successfully', {
        integrationId: integration.id,
      });
    } catch (error) {
      if ((error as Error).message.includes('Failed to refresh')) {
        throw error;
      }
      // Unexpected error — mark integration as errored
      integration.status = 'error';
      integration.lastError = 'Token refresh failed unexpectedly. Please reconnect.';
      await integrationRepo.save(integration);
      throw error;
    }
  }

  // ==================== Jira API Client Methods ====================

  /**
   * Make an authenticated request to the Jira Cloud REST API.
   *
   * @param integration - Integration entity with stored credentials
   * @param cloudId     - Atlassian Cloud site ID
   * @param path        - API path (e.g., `/rest/api/3/project/search`)
   * @param params      - Optional query parameters
   */
  private static async makeRequest(
    integration: Integration,
    cloudId: string,
    path: string,
    params?: Record<string, string>
  ): Promise<any> {
    const credentials = await this.getValidCredentials(integration);

    let url = `${this.API_BASE}/ex/jira/${cloudId}${path}`;
    if (params && Object.keys(params).length > 0) {
      const searchParams = new URLSearchParams(params);
      url += `?${searchParams.toString()}`;
    }

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${credentials.accessToken}`,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      logger.error('Jira API request failed', {
        integrationId: integration.id,
        cloudId,
        path,
        status: response.status,
        body: errorText,
      });
      throw new Error(
        `Jira API error (${response.status}): ${errorText}`
      );
    }

    return response.json();
  }

  /**
   * Get all Jira Cloud sites accessible to the authenticated user.
   * Uses the OAuth token directly (no cloudId needed).
   *
   * @param accessToken - Valid OAuth access token
   * @returns Array of accessible Atlassian sites
   */
  static async getAccessibleSites(
    accessToken: string
  ): Promise<
    Array<{
      id: string;
      url: string;
      name: string;
      scopes: string[];
      avatarUrl: string;
    }>
  > {
    const response = await fetch(
      `${this.API_BASE}/oauth/token/accessible-resources`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Failed to get accessible sites: ${errorText}`
      );
    }

    return response.json() as any;
  }

  /**
   * Get all projects in the Jira Cloud site.
   *
   * @param integration - Integration entity
   * @param cloudId     - Atlassian Cloud site ID
   * @param maxResults  - Maximum number of results (default: 50)
   */
  static async getProjects(
    integration: Integration,
    cloudId: string,
    maxResults: number = 50
  ): Promise<{
    values: Array<{
      id: string;
      key: string;
      name: string;
      projectTypeKey: string;
      avatarUrls: Record<string, string>;
    }>;
    total: number;
  }> {
    return this.makeRequest(integration, cloudId, '/rest/api/3/project/search', {
      maxResults: maxResults.toString(),
    });
  }

  /**
   * Search issues using JQL.
   *
   * @param integration - Integration entity
   * @param cloudId     - Atlassian Cloud site ID
   * @param jql         - JQL query string
   * @param fields      - Comma-separated list of fields to return
   * @param maxResults  - Maximum number of results (default: 25)
   */
  static async searchIssues(
    integration: Integration,
    cloudId: string,
    jql: string,
    fields: string = 'summary,status,assignee,priority,issuetype,created,updated,description',
    maxResults: number = 25
  ): Promise<{
    issues: Array<{
      id: string;
      key: string;
      self: string;
      fields: Record<string, any>;
    }>;
    total: number;
    maxResults: number;
  }> {
    return this.makeRequest(integration, cloudId, '/rest/api/3/search/jql', {
      jql,
      fields,
      maxResults: maxResults.toString(),
    });
  }

  /**
   * Get a single issue by key (e.g., "PROJ-123").
   *
   * @param integration - Integration entity
   * @param cloudId     - Atlassian Cloud site ID
   * @param issueKey    - Issue key (e.g., "PROJ-123")
   * @param fields      - Comma-separated list of fields to return
   */
  static async getIssue(
    integration: Integration,
    cloudId: string,
    issueKey: string,
    fields: string = 'summary,status,assignee,priority,issuetype,created,updated,description,comment'
  ): Promise<{
    id: string;
    key: string;
    self: string;
    fields: Record<string, any>;
  }> {
    return this.makeRequest(
      integration,
      cloudId,
      `/rest/api/3/issue/${encodeURIComponent(issueKey)}`,
      { fields }
    );
  }

  /**
   * Get boards in the Jira Cloud site, optionally filtered by project.
   *
   * @param integration - Integration entity
   * @param cloudId     - Atlassian Cloud site ID
   * @param projectKey  - Optional project key to filter boards
   */
  static async getBoards(
    integration: Integration,
    cloudId: string,
    projectKey?: string
  ): Promise<{
    values: Array<{
      id: number;
      name: string;
      type: string;
      location: {
        projectId: number;
        projectKey: string;
        projectName: string;
      };
    }>;
    total: number;
  }> {
    const params: Record<string, string> = {};
    if (projectKey) {
      params.projectKeyOrId = projectKey;
    }
    return this.makeRequest(
      integration,
      cloudId,
      '/rest/agile/1.0/board',
      params
    );
  }

  /**
   * Get sprints for a board.
   *
   * @param integration - Integration entity
   * @param cloudId     - Atlassian Cloud site ID
   * @param boardId     - Board ID
   * @param state       - Sprint state filter (default: 'active')
   */
  static async getSprints(
    integration: Integration,
    cloudId: string,
    boardId: number,
    state: string = 'active'
  ): Promise<{
    values: Array<{
      id: number;
      name: string;
      state: string;
      startDate: string;
      endDate: string;
      goal: string;
    }>;
    total: number;
  }> {
    return this.makeRequest(
      integration,
      cloudId,
      `/rest/agile/1.0/board/${boardId}/sprint`,
      { state }
    );
  }

  /**
   * Get issues in a specific sprint.
   *
   * @param integration - Integration entity
   * @param cloudId     - Atlassian Cloud site ID
   * @param sprintId    - Sprint ID
   */
  static async getSprintIssues(
    integration: Integration,
    cloudId: string,
    sprintId: number
  ): Promise<{
    issues: Array<{
      id: string;
      key: string;
      fields: Record<string, any>;
    }>;
    total: number;
  }> {
    return this.makeRequest(
      integration,
      cloudId,
      `/rest/agile/1.0/sprint/${sprintId}/issue`
    );
  }

  // ==================== JQL Helpers ====================

  /**
   * Build a JQL query string from structured filter parameters.
   * Properly escapes special JQL characters in user input.
   */
  static buildJQL(
    projectKey: string,
    filters: {
      query?: string;
      status?: string;
      type?: string;
      assignee?: string;
      label?: string;
    }
  ): string {
    const clauses: string[] = [`project = "${projectKey}"`];

    if (filters.query) {
      const escaped = filters.query.replace(/"/g, '\\"');
      clauses.push(`text ~ "${escaped}"`);
    }
    if (filters.status) {
      const escaped = filters.status.replace(/"/g, '\\"');
      clauses.push(`status = "${escaped}"`);
    }
    if (filters.type) {
      const escaped = filters.type.replace(/"/g, '\\"');
      clauses.push(`issuetype = "${escaped}"`);
    }
    if (filters.assignee) {
      const escaped = filters.assignee.replace(/"/g, '\\"');
      clauses.push(`assignee = "${escaped}"`);
    }
    if (filters.label) {
      const escaped = filters.label.replace(/"/g, '\\"');
      clauses.push(`labels = "${escaped}"`);
    }

    return `${clauses.join(' AND ')} ORDER BY updated DESC`;
  }
}
