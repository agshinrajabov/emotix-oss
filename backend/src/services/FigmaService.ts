import { AppDataSource } from '../config/database';
import { Integration } from '../models/Integration';
import { logger } from '../config/logger';
import { encrypt, decryptJSON, isEncrypted } from '../utils/encryption';
import jwt from 'jsonwebtoken';

// Mutex for token refresh
const refreshLocks = new Map<string, Promise<void>>();

/**
 * FigmaService
 * 
 * Handles Figma OAuth authentication and API interactions
 * Allows importing/exporting designs and design systems
 */
export class FigmaService {
  private static BASE_URL = 'https://api.figma.com/v1';
  private static AUTH_URL = 'https://www.figma.com/oauth';
  private static TOKEN_URL = 'https://api.figma.com/v1/oauth/token';

  // ==================== OAuth Helpers ====================

  /**
   * Generate OAuth authorization URL
   */
  static generateAuthUrl(state: string): string {
    const clientId = process.env.FIGMA_CLIENT_ID;
    const redirectUri = process.env.FIGMA_REDIRECT_URI || 
      'http://localhost:3001/api/integrations/figma/callback';

    const scopes = [
      'file_content:read',
      'file_metadata:read',
      'file_comments:read',
      'file_comments:write',
      'library_content:read',
      'team_library_content:read',
    ].join(' ');

    const params = new URLSearchParams({
      client_id: clientId!,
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
      logger.warn('Invalid Figma OAuth state', { error: (error as Error).message });
      return null;
    }
  }

  /**
   * Exchange authorization code for tokens
   */
  static async exchangeCodeForTokens(code: string): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    userId: string;
  }> {
    const clientId = process.env.FIGMA_CLIENT_ID;
    const clientSecret = process.env.FIGMA_CLIENT_SECRET;
    const redirectUri = process.env.FIGMA_REDIRECT_URI || 
      'http://localhost:3001/api/integrations/figma/callback';

    const response = await fetch(this.TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: clientId!,
        client_secret: clientSecret!,
        redirect_uri: redirectUri,
        code,
        grant_type: 'authorization_code',
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to exchange code: ${error}`);
    }

    const data = await response.json() as any;
    
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresIn: data.expires_in,
      userId: data.user_id,
    };
  }

  // ==================== Token Management ====================

  /**
   * Get valid credentials, refreshing if needed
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

    // Need to refresh
    const lockKey = `figma-${integration.id}`;
    if (!refreshLocks.has(lockKey)) {
      const refreshPromise = this.refreshToken(integration)
        .finally(() => refreshLocks.delete(lockKey));
      refreshLocks.set(lockKey, refreshPromise);
    }
    
    await refreshLocks.get(lockKey);
    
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

    const clientId = process.env.FIGMA_CLIENT_ID;
    const clientSecret = process.env.FIGMA_CLIENT_SECRET;
    const redirectUri = process.env.FIGMA_REDIRECT_URI || 
      'http://localhost:3001/api/integrations/figma/callback';

    const response = await fetch(this.TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: clientId!,
        client_secret: clientSecret!,
        redirect_uri: redirectUri,
        refresh_token: credentials.refreshToken,
        grant_type: 'refresh_token',
      }),
    });

    if (!response.ok) {
      integration.status = 'error';
      integration.lastError = 'Token refresh failed. Please reconnect.';
      await integrationRepo.save(integration);
      throw new Error('Failed to refresh Figma token');
    }

    const data = await response.json() as any;
    
    const encryptedCreds = encrypt({
      accessToken: data.access_token,
      refreshToken: data.refresh_token || credentials.refreshToken,
      expiryDate: Date.now() + (data.expires_in * 1000),
    });

    integration.credentials = { encrypted: encryptedCreds } as any;
    integration.lastSyncedAt = new Date();
    integration.lastError = null;
    integration.status = 'active';
    
    await integrationRepo.save(integration);
    logger.info('Figma token refreshed', { integrationId: integration.id });
  }

  /**
   * Decrypt stored credentials
   */
  static decryptCredentials(integration: Integration): {
    accessToken: string;
    refreshToken: string;
    expiryDate: number;
  } {
    const creds = integration.credentials as any;
    
    if (creds.encrypted && isEncrypted(creds.encrypted)) {
      return decryptJSON(creds.encrypted);
    }
    
    return {
      accessToken: creds.accessToken || '',
      refreshToken: creds.refreshToken || '',
      expiryDate: creds.expiryDate || 0,
    };
  }

  /**
   * Encrypt and save credentials
   */
  static encryptCredentials(credentials: {
    accessToken: string;
    refreshToken: string;
    expiryDate: number;
  }): any {
    return { encrypted: encrypt(credentials) };
  }

  // ==================== Figma API Methods ====================

  /**
   * Make authenticated request to Figma API
   */
  private static async apiRequest(
    integration: Integration,
    endpoint: string,
    options: RequestInit = {}
  ): Promise<any> {
    const credentials = await this.getValidCredentials(integration);
    
    const response = await fetch(`${this.BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Authorization': `Bearer ${credentials.accessToken}`,
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Figma API error: ${response.status} - ${error}`);
    }

    return response.json();
  }

  /**
   * Get current user info
   */
  static async getCurrentUser(integration: Integration): Promise<{
    id: string;
    email: string;
    handle: string;
    imgUrl: string;
  }> {
    const data = await this.apiRequest(integration, '/me');
    return data;
  }

  /**
   * Get file metadata
   */
  static async getFile(integration: Integration, fileKey: string): Promise<{
    name: string;
    lastModified: string;
    version: string;
    document: any;
    components: Record<string, any>;
    styles: Record<string, any>;
  }> {
    const data = await this.apiRequest(integration, `/files/${fileKey}`);
    return data;
  }

  /**
   * Get file metadata only (faster)
   */
  static async getFileMetadata(integration: Integration, fileKey: string): Promise<{
    name: string;
    lastModified: string;
    version: string;
    thumbnailUrl: string;
  }> {
    const data = await this.apiRequest(integration, `/files/${fileKey}?depth=1`);
    return {
      name: data.name,
      lastModified: data.lastModified,
      version: data.version,
      thumbnailUrl: data.thumbnailUrl,
    };
  }

  /**
   * Export frames/nodes as images
   */
  static async exportImages(
    integration: Integration,
    fileKey: string,
    nodeIds: string[],
    format: 'png' | 'svg' | 'jpg' | 'pdf' = 'png',
    scale: number = 2
  ): Promise<Record<string, string>> {
    const params = new URLSearchParams({
      ids: nodeIds.join(','),
      format,
      scale: scale.toString(),
    });

    const data = await this.apiRequest(
      integration,
      `/images/${fileKey}?${params.toString()}`
    );

    return data.images;
  }

  /**
   * Get components from file
   */
  static async getComponents(integration: Integration, fileKey: string): Promise<Array<{
    key: string;
    name: string;
    description: string;
    thumbnailUrl: string;
  }>> {
    const data = await this.apiRequest(integration, `/files/${fileKey}/components`);
    
    return Object.values(data.meta?.components || {}).map((comp: any) => ({
      key: comp.key,
      name: comp.name,
      description: comp.description || '',
      thumbnailUrl: comp.thumbnail_url,
    }));
  }

  /**
   * Get styles from file
   */
  static async getStyles(integration: Integration, fileKey: string): Promise<Array<{
    key: string;
    name: string;
    styleType: string;
    description: string;
  }>> {
    const data = await this.apiRequest(integration, `/files/${fileKey}/styles`);
    
    return Object.values(data.meta?.styles || {}).map((style: any) => ({
      key: style.key,
      name: style.name,
      styleType: style.style_type,
      description: style.description || '',
    }));
  }

  /**
   * Get variables from file (design tokens)
   */
  static async getVariables(integration: Integration, fileKey: string): Promise<{
    collections: Array<{
      id: string;
      name: string;
      modes: Array<{ modeId: string; name: string }>;
    }>;
    variables: Array<{
      id: string;
      name: string;
      resolvedType: string;
      valuesByMode: Record<string, any>;
    }>;
  }> {
    const data = await this.apiRequest(integration, `/files/${fileKey}/variables/local`);
    
    const collections = Object.values(data.meta?.variableCollections || {}).map((col: any) => ({
      id: col.id,
      name: col.name,
      modes: col.modes,
    }));

    const variables = Object.values(data.meta?.variables || {}).map((v: any) => ({
      id: v.id,
      name: v.name,
      resolvedType: v.resolvedType,
      valuesByMode: v.valuesByMode,
    }));

    return { collections, variables };
  }


  /**
   * List team projects
   */
  static async getTeamProjects(integration: Integration, teamId: string): Promise<Array<{
    id: string;
    name: string;
  }>> {
    const data = await this.apiRequest(integration, `/teams/${teamId}/projects`);
    return data.projects || [];
  }

  /**
   * List project files
   */
  static async getProjectFiles(integration: Integration, projectId: string): Promise<Array<{
    key: string;
    name: string;
    thumbnailUrl: string;
    lastModified: string;
  }>> {
    const data = await this.apiRequest(integration, `/projects/${projectId}/files`);
    
    return (data.files || []).map((file: any) => ({
      key: file.key,
      name: file.name,
      thumbnailUrl: file.thumbnail_url,
      lastModified: file.last_modified,
    }));
  }
}
