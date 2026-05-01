import { AppDataSource } from '../config/database';
import { Integration } from '../models/Integration';
import { Task } from '../models/Task';
import { Agent } from '../models/Agent';
import { IntegrationService } from '../services/IntegrationService';
import { logger } from '../config/logger';

/**
 * Google Analytics Tool
 * 
 * Allows AI agents to fetch REAL quantitative data from Google Analytics 4
 * Uses IntegrationService for secure, reliable data fetching with auto token refresh
 */

interface GAToolArgs {
  integrationId?: string;
  reportType?: 'overview' | 'audience' | 'pages' | 'conversions' | 'realtime' | 'custom';
  dateRange?: '7d' | '30d' | '90d';
  customQuery?: {
    dimensions: string[];
    metrics: string[];
    limit?: number;
  };
  task?: Task;
  agent?: Agent;
  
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
 * Execute: Get Google Analytics Data
 * Enhanced with comprehensive data access via IntegrationService
 */
export async function executeGetGoogleAnalyticsData(args: GAToolArgs): Promise<string> {
  try {
    logger.info('🔍 Agent requesting Google Analytics data', {
      agentId: args.agent?.id || 'unknown',
      agentName: args.agent?.name || 'unknown',
      taskId: args.task?.id || 'unknown',
      reportType: args.reportType || 'overview',
    });

    // 1. Find active Google Analytics integration
    const integrationRepo = AppDataSource.getRepository(Integration);
    
    let integration: Integration | null = null;

    if (args.integrationId) {
      integration = await integrationRepo.findOne({
        where: { 
          id: args.integrationId,
          type: 'google_analytics',
          status: 'active',
        },
        relations: ['workspace', 'workspace.owner'],
      });
    } else {
      // Auto-detect from workspace
      const workspaceId = args._workflowContext?.workspaceId || args.task?.project?.workspace?.id;
      if (!workspaceId) {
        return `❌ Cannot determine workspace. No integrationId, task, or workflow context provided.

AGENT DECISION: Falling back to AI-generated data methods.

RECOMMENDATION: Ask user to connect Google Analytics in Integrations page for real user data.`;
      }
      integration = await integrationRepo.findOne({
        where: {
          workspace: { id: workspaceId },
          type: 'google_analytics',
          status: 'active',
        },
        relations: ['workspace', 'workspace.owner'],
      });
    }

    // 2. Check if integration exists
    if (!integration) {
      return `❌ Google Analytics integration not found or not active.

AGENT DECISION: Falling back to AI-generated data methods.

RECOMMENDATION: Ask user to connect Google Analytics in Integrations page for real user data.`;
    }

    // 3. Auto-select first property if none selected
    if (!integration.config?.selectedPropertyId) {
      if (integration.config?.availableProperties && integration.config.availableProperties.length > 0) {
        // Auto-select the first available property
        integration.config.selectedPropertyId = integration.config.availableProperties[0].propertyId;
        await integrationRepo.save(integration);
        logger.info('📊 Auto-selected first GA4 property', { 
          propertyId: integration.config.selectedPropertyId,
          propertyName: integration.config.availableProperties[0].displayName
        });
      } else {
        return `❌ No Google Analytics properties found.

RECOMMENDATION: The connected Google account may not have access to any GA4 properties. Ask the user to verify their GA4 setup.`;
      }
    }

    // 4. Fetch data using IntegrationService (handles token refresh automatically)
    const reportType = args.reportType || 'overview';
    let data: any;
    let report: string;

    switch (reportType) {
      case 'overview': {
        data = await IntegrationService.getTrafficOverview(integration, args.dateRange || '30d');
        report = formatTrafficOverview(data);
        break;
      }
      
      case 'audience': {
        data = await IntegrationService.getAudienceData(integration);
        report = formatAudienceData(data);
        break;
      }
      
      case 'pages': {
        data = await IntegrationService.getTopPages(integration, 15);
        report = formatTopPages(data);
        break;
      }
      
      case 'conversions': {
        data = await IntegrationService.getConversions(integration);
        report = formatConversions(data);
        break;
      }
      
      case 'realtime': {
        data = await IntegrationService.getRealTimeData(integration);
        report = formatRealTimeData(data);
        break;
      }
      
      case 'custom': {
        if (!args.customQuery) {
          return '❌ customQuery is required for custom report type';
        }
        data = await IntegrationService.getCustomReport(integration, {
          dimensions: args.customQuery.dimensions,
          metrics: args.customQuery.metrics,
          limit: args.customQuery.limit || 50,
        });
        report = formatCustomReport(data, args.customQuery.metrics, args.customQuery.dimensions);
        break;
      }
      
      default:
        return `❌ Unknown report type: ${reportType}`;
    }

    // 5. Update integration sync time
    integration.lastSyncedAt = new Date();
    integration.lastError = null;
    await integrationRepo.save(integration);

    logger.info('✅ Google Analytics data provided to agent', {
      agentId: args.agent?.id || 'unknown',
      taskId: args.task?.id || 'unknown',
      integrationId: integration.id,
      reportType,
    });

    return report;
  } catch (error) {
    logger.error('❌ Failed to fetch Google Analytics data for agent', {
      agentId: args.agent?.id || 'unknown',
      taskId: args.task?.id || 'unknown',
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    return `❌ Failed to fetch Google Analytics data: ${
      error instanceof Error ? error.message : 'Unknown error'
    }

AGENT DECISION: Use alternative data collection methods (AI interviews, surveys, web research).`;
  }
}

// ==================== Formatting Functions ====================

function formatTrafficOverview(data: any): string {
  const { summary, daily } = data;
  
  let report = `📊 GOOGLE ANALYTICS - TRAFFIC OVERVIEW
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📈 Summary:
• Total Users: ${summary.totalUsers.toLocaleString()}
• Total Sessions: ${summary.totalSessions.toLocaleString()}
• Total Pageviews: ${summary.totalPageviews.toLocaleString()}
• Bounce Rate: ${(summary.bounceRate * 100).toFixed(1)}%

📅 Daily Breakdown (last ${daily.length} days):
`;

  // Show last 7 days
  daily.slice(-7).forEach((d: any) => {
    report += `  ${d.date}: ${d.users} users, ${d.sessions} sessions, ${d.pageviews} pageviews\n`;
  });

  return report;
}

function formatAudienceData(data: any): string {
  const { byCountry, byDevice, byBrowser } = data;
  
  let report = `👥 GOOGLE ANALYTICS - AUDIENCE DATA
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🌍 Top Countries:
`;
  byCountry.slice(0, 5).forEach((c: any, i: number) => {
    report += `  ${i + 1}. ${c.country}: ${c.users.toLocaleString()} users\n`;
  });

  report += `\n📱 Device Breakdown:\n`;
  byDevice.forEach((d: any) => {
    report += `  • ${d.device}: ${d.percentage}% (${d.users.toLocaleString()} users)\n`;
  });

  report += `\n🌐 Top Browsers:\n`;
  byBrowser.slice(0, 3).forEach((b: any) => {
    report += `  • ${b.browser}: ${b.users.toLocaleString()} users\n`;
  });

  return report;
}

function formatTopPages(data: any[]): string {
  let report = `📄 GOOGLE ANALYTICS - TOP PAGES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
  data.forEach((page: any, i: number) => {
    report += `${i + 1}. ${page.pageTitle || page.pagePath}
   Path: ${page.pagePath}
   Views: ${page.views.toLocaleString()} | Bounce: ${(page.bounceRate * 100).toFixed(1)}%
`;
  });

  return report;
}

function formatConversions(data: any[]): string {
  let report = `🎯 GOOGLE ANALYTICS - CONVERSIONS/EVENTS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
  data.forEach((event: any, i: number) => {
    report += `${i + 1}. ${event.eventName}
   Count: ${event.eventCount.toLocaleString()} | Users: ${event.users.toLocaleString()}
`;
  });

  return report;
}

function formatRealTimeData(data: any): string {
  return `⚡ GOOGLE ANALYTICS - REAL-TIME DATA
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🟢 Active Users Now: ${data.activeUsers}

📄 Currently Viewing:
${data.byPage.map((p: any, i: number) => `  ${i + 1}. ${p.pagePath}: ${p.activeUsers} users`).join('\n')}
`;
}

function formatCustomReport(data: any, metrics: string[], dimensions: string[]): string {
  let report = `📊 GOOGLE ANALYTICS - CUSTOM REPORT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Dimensions: ${dimensions.join(', ')}
Metrics: ${metrics.join(', ')}

Results (${data.rows.length} rows):
`;
  data.rows.slice(0, 20).forEach((row: any, i: number) => {
    const dims = dimensions.map(d => row[d]).join(' | ');
    const mets = metrics.map(m => `${m}: ${row[m]}`).join(', ');
    report += `${i + 1}. ${dims}\n   ${mets}\n`;
  });

  return report;
}

// ==================== Convenience Functions ====================

export async function getTrafficOverview(args: Omit<GAToolArgs, 'reportType'>): Promise<string> {
  return executeGetGoogleAnalyticsData({ ...args, reportType: 'overview' });
}

export async function getAudienceData(args: Omit<GAToolArgs, 'reportType'>): Promise<string> {
  return executeGetGoogleAnalyticsData({ ...args, reportType: 'audience' });
}

export async function getTopPages(args: Omit<GAToolArgs, 'reportType'>): Promise<string> {
  return executeGetGoogleAnalyticsData({ ...args, reportType: 'pages' });
}

export async function getConversions(args: Omit<GAToolArgs, 'reportType'>): Promise<string> {
  return executeGetGoogleAnalyticsData({ ...args, reportType: 'conversions' });
}

export async function getRealTimeData(args: Omit<GAToolArgs, 'reportType'>): Promise<string> {
  return executeGetGoogleAnalyticsData({ ...args, reportType: 'realtime' });
}
