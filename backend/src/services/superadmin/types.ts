/**
 * SuperAdmin Type Definitions
 * Shared types for SuperAdmin analytics and management
 */

export interface SystemOverview {
  totalUsers: number;
  totalWorkspaces: number;
  totalProjects: number;
  totalAgents: number;
  totalTasks: number;
  activeUsers: number;
  newUsersThisMonth: number;
  newUsersThisWeek: number;
  newUsersToday: number;
  activeUsersToday: number;
}

export interface CostAnalytics {
  totalCost: number;
  totalTokens: number;
  totalCalls: number;
  avgCostPerCall: number;
  avgTokensPerCall: number;
  modelBreakdown: Record<string, { calls: number; tokens: number; cost: number }>;
  apiTypeBreakdown: Record<string, { calls: number; cost: number }>;
}

export interface UserMetrics {
  totalUsers: number;
  planDistribution: {
    free: number;
    pro: number;
    team: number;
    enterprise: number;
  };
  totalTasksUsed: number;
  totalTokensUsed: number;
  totalChatMessagesUsed: number;
  avgTasksPerUser: string;
  avgProjectsPerUser: string;
  avgTokensPerUser: number;
}

export interface RevenueVsCost {
  totalRevenue: number;
  totalCosts: number;
  grossProfit: number;
  profitMargin: number; // Percentage
}

export interface TopUser {
  userId: string;
  userEmail: string;
  tasksUsed: number;
  tokensUsed: number;
  chatMessagesUsed: number;
  totalCost: number;
  planTier: string;
}

export interface SystemHealth {
  errorRate: number; // Percentage
  rateLimitRate: number; // Percentage
  avgResponseTime: number; // Milliseconds
  totalCallsLast24h: number;
  status: 'healthy' | 'degraded' | 'critical';
  databaseStatus: string;
  redisStatus: string;
  queueStatus: string;
}

export interface DateRangeFilter {
  startDate: Date;
  endDate: Date;
}

export interface SystemDashboard {
  overview: SystemOverview;
  costAnalytics: CostAnalytics;
  userMetrics: UserMetrics;
  revenueVsCost: RevenueVsCost;
  topUsers: TopUser[];
  systemHealth: SystemHealth;
}

export interface UserAnalytics {
  user: {
    id: string;
    email: string;
    fullName: string;
    plan: string;
    createdAt: Date;
    lastActive: Date;
  };
  usage: {
    totalTasks: number;
    totalProjects: number;
    totalAgents: number;
    totalWorkspaces: number;
    totalCost: number;
    totalTokens: number;
  };
  quota: {
    tasksUsed: number;
    tokensUsed: number;
    chatMessagesUsed: number;
    apiCallsUsed: number;
    agentsCreated: number;
    projectsCreated: number;
    taskWeightUsed: number;
  };
}

export interface UserUpdateData {
  email?: string;
  fullName?: string;
  isActive?: boolean;
}

export interface CostBreakdownParams {
  startDate: Date;
  endDate: Date;
  groupBy: 'model' | 'apiType' | 'user' | 'workspace';
}

export interface ModelUsageStatsParams {
  startDate: Date;
  endDate: Date;
  model?: string;
}

