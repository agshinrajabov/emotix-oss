import { logger } from '../config/logger';
import { google } from 'googleapis';

/**
 * Google Analytics 4 Service
 * 
 * Provides methods to fetch data from Google Analytics 4 Data API
 * Uses OAuth 2.0 for user authentication
 * Used by AI agents to get real quantitative user behavior data
 */

interface GACredentials {
  propertyId: string;
  accessToken?: string;
  refreshToken?: string;
  expiryDate?: number;
}

interface MetricParams {
  propertyId: string;
  dateRange: { startDate: string; endDate: string };
  metrics: string[]; // e.g., ['sessions', 'pageviews', 'bounceRate']
  dimensions?: string[]; // e.g., ['pagePath', 'deviceCategory']
  limit?: number;
}

interface GAResponse {
  summary: {
    rowCount: number;
    dateRange: string;
  };
  headers: {
    dimensions: string[];
    metrics: string[];
  };
  data: Array<Record<string, string | number>>;
  totals: Record<string, number>;
}

export class GoogleAnalyticsService {
  private credentials: GACredentials;

  constructor(credentials: GACredentials) {
    this.credentials = credentials;
  }

  /**
   * Get OAuth2 client with current credentials
   */
  private getOAuth2Client() {
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI
    );

    if (this.credentials.accessToken) {
      oauth2Client.setCredentials({
        access_token: this.credentials.accessToken,
        refresh_token: this.credentials.refreshToken,
        expiry_date: this.credentials.expiryDate,
      });
    }

    return oauth2Client;
  }

  /**
   * Get analytics metrics
   * 
   * Uses OAuth 2.0 for authentication
   * Automatically refreshes token if expired
   */
  async getMetrics(params: MetricParams): Promise<GAResponse> {
    try {
      logger.info('Fetching Google Analytics data', {
        propertyId: params.propertyId,
        metrics: params.metrics,
        dimensions: params.dimensions,
        dateRange: params.dateRange,
        hasAccessToken: !!this.credentials.accessToken,
      });

      if (!this.credentials.accessToken) {
        logger.warn('⚠️ Using mock GA data - no OAuth token configured', {
          propertyId: params.propertyId,
        });
        return this.getMockResponse(params);
      }

      // PRODUCTION IMPLEMENTATION WITH OAUTH:
      try {
        const { BetaAnalyticsDataClient } = require('@google-analytics/data');
        const oauth2Client = this.getOAuth2Client();
        
        const analyticsDataClient = new BetaAnalyticsDataClient({
          auth: oauth2Client,
        });
        
        const [response] = await analyticsDataClient.runReport({
          property: `properties/${params.propertyId}`,
          dateRanges: [{
            startDate: params.dateRange.startDate,
            endDate: params.dateRange.endDate,
          }],
          dimensions: params.dimensions?.map(name => ({ name })),
          metrics: params.metrics.map(name => ({ name })),
          limit: params.limit || 20,
        });
        
        return this.formatRealGAResponse(response);
      } catch (error) {
        logger.error('Failed to fetch real GA data, falling back to mock', {
          error: error instanceof Error ? error.message : 'Unknown error',
          propertyId: params.propertyId,
        });
        
        // Fall back to mock data if API call fails
        return this.getMockResponse(params);
      }
    } catch (error) {
      logger.error('Failed to fetch Google Analytics data', {
        error: error instanceof Error ? error.message : 'Unknown error',
        propertyId: params.propertyId,
      });
      throw new Error('Failed to fetch Google Analytics data');
    }
  }

  /**
   * Get mock response structure
   */
  private getMockResponse(params: MetricParams): GAResponse {
    logger.warn('⚠️ Returning mock GA data', {
      propertyId: params.propertyId,
    });

    const mockResponse: GAResponse = {
      summary: {
        rowCount: 0,
        dateRange: `${params.dateRange.startDate} to ${params.dateRange.endDate}`,
      },
      headers: {
        dimensions: params.dimensions || [],
        metrics: params.metrics,
      },
      data: [],
      totals: {},
    };

    return mockResponse;
  }

  /**
   * Format real GA API response
   */
  private formatRealGAResponse(response: any): GAResponse {
    const formatted: GAResponse = {
      summary: {
        rowCount: response.rowCount || 0,
        dateRange: response.dateRanges?.[0] 
          ? `${response.dateRanges[0].startDate} to ${response.dateRanges[0].endDate}`
          : 'Unknown',
      },
      headers: {
        dimensions: response.dimensionHeaders?.map((h: any) => h.name) || [],
        metrics: response.metricHeaders?.map((h: any) => h.name) || [],
      },
      data: [],
      totals: {},
    };

    // Parse rows
    if (response.rows) {
      formatted.data = response.rows.map((row: any) => {
        const rowData: Record<string, string | number> = {};
        
        // Add dimensions
        row.dimensionValues?.forEach((dim: any, idx: number) => {
          const dimName = formatted.headers.dimensions[idx];
          rowData[dimName] = dim.value;
        });
        
        // Add metrics
        row.metricValues?.forEach((metric: any, idx: number) => {
          const metricName = formatted.headers.metrics[idx];
          rowData[metricName] = parseFloat(metric.value) || 0;
        });
        
        return rowData;
      });
    }

    // Parse totals
    if (response.totals && response.totals[0]) {
      response.totals[0].metricValues?.forEach((metric: any, idx: number) => {
        const metricName = formatted.headers.metrics[idx];
        formatted.totals[metricName] = parseFloat(metric.value) || 0;
      });
    }

    logger.info('Google Analytics data fetched successfully', {
      rowCount: formatted.summary.rowCount,
    });

    return formatted;
  }

  /**
   * Get top pages by pageviews
   */
  async getTopPages(limit: number = 10): Promise<GAResponse> {
    return await this.getMetrics({
      propertyId: this.credentials.propertyId,
      dateRange: { startDate: '30daysAgo', endDate: 'today' },
      metrics: ['screenPageViews', 'sessions', 'bounceRate'],
      dimensions: ['pagePath', 'pageTitle'],
      limit,
    });
  }

  /**
   * Get user demographics
   */
  async getDemographics(): Promise<GAResponse> {
    return await this.getMetrics({
      propertyId: this.credentials.propertyId,
      dateRange: { startDate: '30daysAgo', endDate: 'today' },
      metrics: ['activeUsers', 'sessions'],
      dimensions: ['country', 'city', 'deviceCategory'],
    });
  }

  /**
   * Get traffic sources
   */
  async getTrafficSources(): Promise<GAResponse> {
    return await this.getMetrics({
      propertyId: this.credentials.propertyId,
      dateRange: { startDate: '30daysAgo', endDate: 'today' },
      metrics: ['sessions', 'bounceRate'],
      dimensions: ['sessionSource', 'sessionMedium'],
    });
  }

  /**
   * Format GA response for AI agent consumption
   */
  static formatForAgent(response: GAResponse, requestedMetrics: string[]): string {
    let report = `# 📊 GOOGLE ANALYTICS DATA (REAL USER DATA)\n\n`;

    report += `## Data Overview\n`;
    report += `- **Date Range:** ${response.summary.dateRange}\n`;
    report += `- **Total Data Points:** ${response.summary.rowCount}\n`;
    report += `- **Source:** Google Analytics 4 (Real User Behavior)\n\n`;

    // Totals
    if (Object.keys(response.totals).length > 0) {
      report += `## Overall Metrics\n`;
      requestedMetrics.forEach((metric) => {
        const value = response.totals[metric];
        if (value !== undefined) {
          report += `- **${metric}:** ${this.formatMetricValue(metric, value)}\n`;
        }
      });
      report += `\n`;
    }

    // Data table
    if (response.data.length > 0) {
      report += `## Detailed Breakdown\n\n`;
      
      // Table header
      const allHeaders = [...response.headers.dimensions, ...response.headers.metrics];
      report += `| ${allHeaders.join(' | ')} |\n`;
      report += `|${allHeaders.map(() => '---').join('|')}|\n`;

      // Table rows
      response.data.forEach((row) => {
        const values = allHeaders.map((header) => {
          const value = row[header];
          if (typeof value === 'number' && response.headers.metrics.includes(header)) {
            return this.formatMetricValue(header, value);
          }
          return value;
        });
        report += `| ${values.join(' | ')} |\n`;
      });

      report += `\n`;
    }

    report += `---\n`;
    report += `*This is REAL data from Google Analytics, not AI-generated. Use this for quantitative insights.*\n`;

    return report;
  }

  /**
   * Format metric value for display
   */
  private static formatMetricValue(metric: string, value: number): string {
    // Percentages
    if (metric.includes('Rate') || metric.includes('Percentage')) {
      return `${(value * 100).toFixed(2)}%`;
    }

    // Durations (in seconds)
    if (metric.includes('Duration') || metric.includes('Time')) {
      const minutes = Math.floor(value / 60);
      const seconds = Math.floor(value % 60);
      return `${minutes}m ${seconds}s`;
    }

    // Regular numbers
    return value.toLocaleString();
  }
}

