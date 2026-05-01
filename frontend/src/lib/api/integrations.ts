import { apiClient } from './client';

export interface Integration {
  id: string;
  type: string;
  name: string;
  status: 'active' | 'inactive' | 'error' | 'expired';
  config?: {
    defaultDateRange?: string;
    defaultMetrics?: string[];
    defaultDimensions?: string[];
    selectedPropertyId?: string | null;
    availableProperties?: Array<{
      name: string;
      displayName: string;
      propertyId: string;
    }>;
    // Figma config
    figmaUserId?: string;
    selectedFileKey?: string;
    selectedFileName?: string;
    selectedFileThumbnail?: string;
    // Meta Ads config
    selectedAdAccountId?: string | null;
    adAccountName?: string | null;
    availableAdAccounts?: Array<{
      id: string;
      name: string;
      accountId: string;
      currency: string;
      timezone: string;
    }>;
    // Jira config
    availableSites?: Array<{
      id: string;
      name: string;
      url: string;
      avatarUrl?: string;
      scopes: string[];
    }>;
    selectedSiteId?: string | null;
    selectedSiteName?: string | null;
    selectedSiteUrl?: string | null;
    availableProjects?: Array<{
      id: string;
      key: string;
      name: string;
      projectTypeKey: string;
      avatarUrl?: string;
    }>;
    selectedProjectId?: string | null;
    selectedProjectKey?: string | null;
    selectedProjectName?: string | null;
    permissions?: string[];
  };
  lastSyncedAt?: string;
  lastError?: string;
  createdAt: string;
  workspaceId: string;
}

export interface TrafficOverview {
  summary: {
    totalUsers: number;
    totalSessions: number;
    totalPageviews: number;
    bounceRate: number;
  };
  daily: Array<{
    date: string;
    users: number;
    sessions: number;
    pageviews: number;
  }>;
}

export interface AudienceData {
  byCountry: Array<{ country: string; users: number; sessions: number }>;
  byDevice: Array<{ device: string; users: number; percentage: number }>;
  byBrowser: Array<{ browser: string; users: number }>;
}

export interface TopPage {
  pagePath: string;
  pageTitle: string;
  views: number;
  avgTimeOnPage: number;
  bounceRate: number;
}

export interface ConversionEvent {
  eventName: string;
  eventCount: number;
  users: number;
}

export interface RealTimeData {
  activeUsers: number;
  byPage: Array<{ pagePath: string; activeUsers: number }>;
}

export interface CustomReportResult {
  headers: string[];
  rows: Array<Record<string, string | number>>;
}

// Meta Ads Types
export interface MetaCampaign {
  id: string;
  name: string;
  status: string;
  objective: string;
  created_time: string;
}

export interface MetaCampaignInsights {
  impressions: number;
  clicks: number;
  spend: number;
  reach: number;
  cpm: number;
  cpc: number;
  ctr: number;
}

export const integrationsApi = {
  // ==================== Core CRUD ====================

  async getAll(): Promise<Integration[]> {
    const response = await apiClient.get('/api/integrations');
    return response.data.data;
  },

  async delete(integrationId: string): Promise<void> {
    await apiClient.delete(`/api/integrations/${integrationId}`);
  },

  async updateStatus(integrationId: string, status: 'active' | 'inactive'): Promise<Integration> {
    const response = await apiClient.patch(`/api/integrations/${integrationId}/status`, { status });
    return response.data.data;
  },

  // ==================== OAuth ====================

  /**
   * Get auth URL for Google Analytics
   */
  async getGoogleAnalyticsAuthUrl(workspaceId: string, productId?: string): Promise<string> {
    const params = new URLSearchParams({ workspaceId });
    if (productId) params.append('productId', productId);
    const response = await apiClient.get(`/api/integrations/google-analytics/auth?${params.toString()}`);
    return response.data.authUrl;
  },

  async refreshGoogleAnalyticsToken(integrationId: string): Promise<void> {
    await apiClient.post(`/api/integrations/google-analytics/refresh/${integrationId}`);
  },

  async selectProperty(integrationId: string, propertyId: string): Promise<Integration> {
    const response = await apiClient.patch(`/api/integrations/${integrationId}/property`, { propertyId });
    return response.data.data;
  },

  async testConnection(integrationId: string): Promise<any> {
    const response = await apiClient.get(`/api/integrations/${integrationId}/test`);
    return response.data;
  },

  // ==================== Data Fetching ====================

  /**
   * Get traffic overview (sessions, users, pageviews)
   */
  async getTrafficOverview(integrationId: string, range: '7d' | '30d' | '90d' = '30d'): Promise<TrafficOverview> {
    const response = await apiClient.get(`/api/integrations/${integrationId}/data/overview`, {
      params: { range },
    });
    return response.data.data;
  },

  /**
   * Get audience demographics (country, device, browser)
   */
  async getAudienceData(integrationId: string): Promise<AudienceData> {
    const response = await apiClient.get(`/api/integrations/${integrationId}/data/audience`);
    return response.data.data;
  },

  /**
   * Get top pages by views
   */
  async getTopPages(integrationId: string, limit: number = 20): Promise<TopPage[]> {
    const response = await apiClient.get(`/api/integrations/${integrationId}/data/pages`, {
      params: { limit },
    });
    return response.data.data;
  },

  /**
   * Get conversion/event data
   */
  async getConversions(integrationId: string): Promise<ConversionEvent[]> {
    const response = await apiClient.get(`/api/integrations/${integrationId}/data/conversions`);
    return response.data.data;
  },

  /**
   * Get real-time active users
   */
  async getRealTimeData(integrationId: string): Promise<RealTimeData> {
    const response = await apiClient.get(`/api/integrations/${integrationId}/data/realtime`);
    return response.data.data;
  },

  /**
   * Run custom report with any metrics/dimensions
   */
  async getCustomReport(
    integrationId: string,
    params: {
      dimensions: string[];
      metrics: string[];
      dateRange?: { startDate: string; endDate: string };
      limit?: number;
      orderBy?: { field: string; desc?: boolean };
    }
  ): Promise<CustomReportResult> {
    const response = await apiClient.post(`/api/integrations/${integrationId}/data/report`, params);
    return response.data.data;
  },

  // ==================== Analytics Summary ====================

  /**
   * Get a pre-formatted analytics summary for the active GA4 property in a workspace.
   * Used by the /analytics slash command.
   */
  async getAnalyticsSummary(workspaceId: string, dateRange: string = '30d'): Promise<{
    connected: boolean;
    propertySelected?: boolean;
    propertyName?: string;
    propertyId?: string;
    integrationId?: string;
    dateRange?: string;
    message?: string;
    availableProperties?: Array<{ id: string; name: string }>;
    summary?: {
      sessions: number;
      users: number;
      newUsers: number;
      bounceRate: number;
      avgSessionDuration: number;
      topPages: Array<{ path: string; views: number }>;
      topSources: Array<{ source: string; medium: string; sessions: number }>;
      topCountries: Array<{ country: string; users: number }>;
    };
  }> {
    const response = await apiClient.get('/api/integrations/analytics-summary', {
      params: { workspaceId, dateRange },
    });
    return response.data;
  },

  // ==================== Figma ====================

  /**
   * Get Figma OAuth URL
   */
  async getFigmaAuthUrl(workspaceId: string, productId?: string): Promise<string> {
    const response = await apiClient.get('/api/integrations/figma/auth', {
      params: { workspaceId, productId },
    });
    return response.data.authUrl;
  },


  /**
   * Get Figma file details with components and styles
   */
  async getFigmaFile(integrationId: string, fileKey: string): Promise<{
    name: string;
    lastModified: string;
    thumbnailUrl: string;
    components: Array<{ key: string; name: string; description: string }>;
    styles: Array<{ key: string; name: string; styleType: string }>;
  }> {
    const response = await apiClient.get(`/api/integrations/${integrationId}/figma/file/${fileKey}`);
    return response.data.data;
  },

  /**
   * Get design tokens/variables from Figma file
   */
  async getFigmaVariables(integrationId: string, fileKey: string): Promise<{
    collections: Array<{ id: string; name: string }>;
    variables: Array<{ id: string; name: string; resolvedType: string }>;
  }> {
    const response = await apiClient.get(`/api/integrations/${integrationId}/figma/file/${fileKey}/variables`);
    return response.data.data;
  },

  /**
   * Export Figma frames as images
   */
  async exportFigmaImages(
    integrationId: string,
    fileKey: string,
    nodeIds: string[],
    format: 'png' | 'svg' | 'jpg' = 'png',
    scale: number = 2
  ): Promise<Record<string, string>> {
    const response = await apiClient.post(`/api/integrations/${integrationId}/figma/export`, {
      fileKey,
      nodeIds,
      format,
      scale,
    });
    return response.data.data;
  },

  /**
   * Test Figma connection
   */
  async testFigmaConnection(integrationId: string): Promise<{ email: string; handle: string }> {
    const response = await apiClient.get(`/api/integrations/${integrationId}/figma/test`);
    return response.data.data;
  },

  /**
   * Select a Figma file for the integration
   */
  async selectFigmaFile(
    integrationId: string,
    fileKey: string,
    fileName?: string,
    thumbnailUrl?: string
  ): Promise<{ id: string; config: any }> {
    const response = await apiClient.patch(`/api/integrations/${integrationId}/figma-file`, {
      fileKey,
      fileName,
      thumbnailUrl,
    });
    return response.data.data;
  },

  // ==================== Meta Ads ====================

  /**
   * Get Meta Ads OAuth URL
   */
  async getMetaAdsAuthUrl(workspaceId: string, productId?: string): Promise<string> {
    const response = await apiClient.get('/api/integrations/meta-ads/auth', {
      params: { workspaceId, productId },
    });
    return response.data.authUrl;
  },

  /**
   * Select a Meta Ads ad account
   */
  async selectAdAccount(
    integrationId: string,
    adAccountId: string
  ): Promise<{ id: string; config: any }> {
    const response = await apiClient.patch(`/api/integrations/${integrationId}/ad-account`, {
      adAccountId,
    });
    return response.data.data;
  },

  /**
   * Test Meta Ads connection
   */
  async testMetaAdsConnection(integrationId: string): Promise<{
    success: boolean;
    message: string;
    data?: { userId: string; userName: string; adAccountId?: string };
  }> {
    const response = await apiClient.get(`/api/integrations/${integrationId}/meta-ads/test`);
    return response.data;
  },

  /**
   * Get Meta Ads campaigns
   */
  async getMetaCampaigns(integrationId: string, limit?: number): Promise<MetaCampaign[]> {
    const response = await apiClient.get(`/api/integrations/${integrationId}/meta-ads/campaigns`, {
      params: { limit },
    });
    return response.data.data;
  },

  /**
   * Get Meta Ads campaign insights
   */
  async getMetaCampaignInsights(
    integrationId: string,
    campaignId: string,
    dateRange?: { since: string; until: string }
  ): Promise<MetaCampaignInsights> {
    const response = await apiClient.get(
      `/api/integrations/${integrationId}/meta-ads/campaigns/${campaignId}/insights`,
      { params: dateRange }
    );
    return response.data.data;
  },

  // ==================== Jira ====================

  /**
   * Get Jira OAuth URL
   */
  async getJiraAuthUrl(workspaceId: string, productId?: string): Promise<string> {
    const params = new URLSearchParams({ workspaceId });
    if (productId) params.append('productId', productId);
    const response = await apiClient.get(`/api/integrations/jira/auth?${params.toString()}`);
    return response.data.authUrl;
  },

  /**
   * Select a Jira cloud site
   */
  async selectJiraSite(integrationId: string, siteId: string): Promise<Integration> {
    const response = await apiClient.patch(`/api/integrations/${integrationId}/jira-site`, { siteId });
    return response.data.data;
  },

  /**
   * Select a Jira project
   */
  async selectJiraProject(
    integrationId: string,
    projectId: string,
    projectKey: string,
    projectName: string
  ): Promise<Integration> {
    const response = await apiClient.patch(`/api/integrations/${integrationId}/jira-project`, {
      projectId,
      projectKey,
      projectName,
    });
    return response.data.data;
  },
};
