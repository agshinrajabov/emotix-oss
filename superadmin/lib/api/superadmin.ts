import { apiClient } from './client';

export interface SystemDashboard {
  overview: {
    totalUsers: number;
    activeUsers: number;
    totalWorkspaces: number;
    totalProjects: number;
    totalTasks: number;
    totalAgents: number;
  };
  costAnalytics: {
    totalCostUSD: number;
    avgCostPerUser: number;
    costByService: Record<string, number>;
    costTrend: Array<{ date: string; cost: number }>;
  };
  userMetrics: {
    newUsersToday: number;
    newUsersThisWeek: number;
    newUsersThisMonth: number;
    activeUsersToday: number;
    avgTasksPerUser: number;
    avgProjectsPerUser: number;
    avgTokensPerUser: number;
  };
  revenueVsCost: {
    totalRevenue: number;
    totalCosts: number;
    grossProfit: number;
    profitMargin: number;
  };
  topUsers: Array<{
    userId: string;
    email: string;
    totalCost: number;
    totalTokens: number;
    totalTasks: number;
    plan: string;
  }>;
  systemHealth: {
    databaseStatus: 'healthy' | 'degraded' | 'down';
    redisStatus: 'healthy' | 'degraded' | 'down';
    queueStatus: 'healthy' | 'degraded' | 'down';
    avgResponseTime: number;
    errorRate: number;
  };
}

export interface BackgroundAgentCosts {
  period: { days: number; start: Date; end: Date };
  totalCost: number;
  totalTokens: number;
  totalJobs: number;
  byAgentType: Record<string, { count: number; tokens: number; cost: number }>;
  byWorkspace: Array<{
    workspaceId: string;
    workspaceName: string;
    totalCost: number;
    totalJobs: number;
  }>;
}

export interface PlatformCostSummary {
  period: { days: number; start: Date; end: Date };
  totalCost: number;
  totalTokens: number;
  totalRequests: number;
  byWorkspace: Record<string, { cost: number; tokens: number; requests: number }>;
  byService: Record<string, { cost: number; tokens: number; requests: number }>;
  backgroundAgentCosts: {
    totalCost: number;
    totalTokens: number;
    totalJobs: number;
    byAgentType: Record<string, { count: number; tokens: number; cost: number }>;
  };
  // ✅ NEW: Real-time costs from Redis
  realTimeCosts?: {
    date: string;
    totalCost: number;
    workspaceCount: number;
    topWorkspaces: Array<{
      workspaceId: string;
      cost: number;
      taskCount: number;
    }>;
  };
}

export const superadminApi = {
  // Get system-wide dashboard
  getDashboard: async (dateRange?: { startDate: Date; endDate: Date }): Promise<SystemDashboard> => {
    const params = dateRange
      ? {
          startDate: dateRange.startDate.toISOString(),
          endDate: dateRange.endDate.toISOString(),
        }
      : undefined;
    
    const response = await apiClient.get('/superadmin/dashboard', { params });
    return response.data;
  },

  // Get platform-wide cost summary
  getPlatformCosts: async (days: number = 30): Promise<PlatformCostSummary> => {
    const response = await apiClient.get('/superadmin/costs/platform', {
      params: { days },
    });
    return response.data;
  },

  // Get background agent cost breakdown
  getBackgroundAgentCosts: async (days: number = 30): Promise<BackgroundAgentCosts> => {
    const response = await apiClient.get('/superadmin/costs/background-agents', {
      params: { days },
    });
    return response.data;
  },

  // Get all users
  getUsers: async () => {
    const response = await apiClient.get('/superadmin/users');
    return response.data;
  },

  // Update user plan
  updateUserPlan: async (userId: string, plan: string) => {
    const response = await apiClient.patch(`/superadmin/users/${userId}/plan`, { plan });
    return response.data;
  },

  // Update user quota
  updateUserQuota: async (userId: string, quotaUpdates: any) => {
    const response = await apiClient.patch(`/superadmin/users/${userId}/quota`, quotaUpdates);
    return response.data;
  },

  // Get user details
  getUserDetails: async (userId: string) => {
    const response = await apiClient.get(`/superadmin/users/${userId}`);
    return response.data;
  },

  // Ban/Unban user
  toggleUserStatus: async (userId: string, status: 'active' | 'banned') => {
    const response = await apiClient.patch(`/superadmin/users/${userId}/status`, { status });
    return response.data;
  },

  // 💰 Get task weight analytics (NEW!)
  getTaskWeightAnalytics: async (days: number = 30) => {
    const response = await apiClient.get('/superadmin/task-weight-analytics', {
      params: { days },
    });
    return response.data;
  },

  // 🔥 Delete user and all data
  deleteUser: async (userId: string) => {
    const response = await apiClient.delete(`/superadmin/users/${userId}`);
    return response.data;
  },

  // ✏️ Update user details
  updateUserDetails: async (userId: string, updates: { email?: string; firstName?: string; lastName?: string }) => {
    const response = await apiClient.patch(`/superadmin/users/${userId}`, updates);
    return response.data;
  },

  // 🔥 Delete project
  deleteProject: async (projectId: string) => {
    const response = await apiClient.delete(`/superadmin/projects/${projectId}`);
    return response.data;
  },

  // 🔥 Delete task
  deleteTask: async (taskId: string) => {
    const response = await apiClient.delete(`/superadmin/tasks/${taskId}`);
    return response.data;
  },

  // 🔥 Delete deliverable
  deleteDeliverable: async (deliverableId: string) => {
    const response = await apiClient.delete(`/superadmin/deliverables/${deliverableId}`);
    return response.data;
  },

  // 🎨 Get user UI designs
  getUserDesigns: async (userId: string) => {
    const response = await apiClient.get(`/superadmin/users/${userId}/designs`);
    return response.data;
  },

  // ============================================================================
  // ============================================================================
  // 🏢 WORKSPACE MANAGEMENT (NEW)
  // ============================================================================

  // Get all workspaces
  getWorkspaces: async (params?: { limit?: number; offset?: number }) => {
    const response = await apiClient.get('/superadmin/workspaces', { params });
    return response.data;
  },

  // Get workspace details
  getWorkspaceDetails: async (workspaceId: string) => {
    const response = await apiClient.get(`/superadmin/workspaces/${workspaceId}`);
    return response.data;
  },

  // Delete workspace
  deleteWorkspace: async (workspaceId: string) => {
    const response = await apiClient.delete(`/superadmin/workspaces/${workspaceId}`);
    return response.data;
  },

  // ============================================================================
  // 🔗 INTEGRATIONS MANAGEMENT (NEW)
  // ============================================================================

  // Get all integrations
  getIntegrations: async () => {
    const response = await apiClient.get('/superadmin/integrations');
    return response.data;
  },

  // Get Google Analytics integrations
  getGoogleIntegrations: async () => {
    const response = await apiClient.get('/superadmin/integrations/google');
    return response.data;
  },

  // Get Figma integrations
  getFigmaIntegrations: async () => {
    const response = await apiClient.get('/superadmin/integrations/figma');
    return response.data;
  },

  // Revoke an integration
  revokeIntegration: async (integrationId: string) => {
    const response = await apiClient.delete(`/superadmin/integrations/${integrationId}`);
    return response.data;
  },

  // ============================================================================
  // 👤 ENHANCED USER MANAGEMENT (NEW)
  // ============================================================================

  // Get user's workspaces
  getUserWorkspaces: async (userId: string) => {
    const response = await apiClient.get(`/superadmin/users/${userId}/workspaces`);
    return response.data;
  },

  // Add credits to user
  addUserCredits: async (userId: string, data: { amount: number; workspaceId?: string; reason?: string }) => {
    const response = await apiClient.post(`/superadmin/users/${userId}/credits`, data);
    return response.data;
  },

  // Get all credit transactions
  getCreditTransactions: async (params?: { limit?: number; offset?: number; type?: string }) => {
    const response = await apiClient.get('/superadmin/credits/transactions', { params });
    return response.data;
  },

  // ============================================================================
  // 📦 DELIVERABLES MANAGEMENT (NEW)
  // ============================================================================

  // Get all deliverables platform-wide
  getDeliverables: async (params?: { limit?: number; offset?: number; type?: string; workspaceId?: string; projectId?: string }) => {
    const response = await apiClient.get('/superadmin/deliverables', { params });
    return response.data;
  },

  // Get deliverable statistics
  getDeliverableStats: async () => {
    const response = await apiClient.get('/superadmin/deliverables/stats');
    return response.data;
  },

  // Get deliverable details
  getDeliverableDetails: async (deliverableId: string) => {
    const response = await apiClient.get(`/superadmin/deliverables/${deliverableId}`);
    return response.data;
  },

  // ============================================================================
  // 📊 PULSE ANALYTICS (Weekly AI Check-in Monitoring)
  // ============================================================================

  // Get pulse generation analytics
  getPulseAnalytics: async (days: number = 30) => {
    const response = await apiClient.get('/superadmin/pulse/analytics', {
      params: { days },
    });
    return response.data;
  },

  // Get paginated pulse list
  getPulseList: async (params?: { limit?: number; offset?: number; projectId?: string }) => {
    const response = await apiClient.get('/superadmin/pulse/list', { params });
    return response.data;
  },

  // ============================================================================
  // 🛡️ FRAUD DETECTION (NEW)
  // ============================================================================

  // Get suspicious accounts with fraud flags
  getFraudSuspiciousUsers: async (minScore: number = 20) => {
    const response = await apiClient.get('/superadmin/fraud/suspicious', {
      params: { minScore },
    });
    return response.data;
  },

  // Get fraud detection statistics
  getFraudStats: async () => {
    const response = await apiClient.get('/superadmin/fraud/stats');
    return response.data;
  },

  // Resolve a fraud flag (mark as false positive)
  resolveFraudFlag: async (userId: string, flagIndex: number) => {
    const response = await apiClient.post(`/superadmin/fraud/${userId}/resolve`, { flagIndex });
    return response.data;
  },

  // Ban user for fraud
  banUserForFraud: async (userId: string, reason: string) => {
    const response = await apiClient.post(`/superadmin/fraud/${userId}/ban`, { reason });
    return response.data;
  },

  // Get security audit logs
  getSecurityAudits: async (page: number = 1, limit: number = 20) => {
    const response = await apiClient.get('/superadmin/security-audits', {
      params: { page, limit },
    });
    return response.data;
  },

  // ============================================================================
  // 🎫 SUPPORT TICKETS
  // ============================================================================

  // Get all support tickets
  getSupportTickets: async () => {
    const response = await apiClient.get('/superadmin/support/tickets');
    return response.data;
  },

  // Get single ticket with details
  getSupportTicketById: async (ticketId: string) => {
    const response = await apiClient.get(`/superadmin/support/tickets/${ticketId}`);
    return response.data;
  },

  // Get ticket replies
  getTicketReplies: async (ticketId: string) => {
    const response = await apiClient.get(`/superadmin/support/tickets/${ticketId}/replies`);
    return response.data;
  },

  // Reply to a ticket
  replyToTicket: async (ticketId: string, message: string, isInternal: boolean = false) => {
    const response = await apiClient.post(`/superadmin/support/tickets/${ticketId}/reply`, {
      message,
      isInternal,
    });
    return response.data;
  },

  // Update ticket status
  updateTicketStatus: async (ticketId: string, status: 'open' | 'in_progress' | 'resolved' | 'closed') => {
    const response = await apiClient.patch(`/superadmin/support/tickets/${ticketId}`, { status });
    return response.data;
  },

  // ============================================================================
  // ⚙️ GLOBAL SETTINGS
  // ============================================================================

  // Get global platform settings
  getGlobalSettings: async () => {
    const response = await apiClient.get('/superadmin/settings/global');
    return response.data;
  },

  // Update global platform settings
  updateGlobalSettings: async (settings: {
    aiModelStrategy: string;
    qualityThreshold: number;
    maxAgentsPerMessage?: number;
    hybridConfig?: Record<string, any>;
    featureToggles?: object | null;
    creditPricing?: object | null;
  }) => {
    const response = await apiClient.put('/superadmin/settings/global', settings);
    return response.data;
  },

  // Get AI model performance stats
  getModelPerformance: async () => {
    const response = await apiClient.get('/superadmin/stats/model-performance');
    return response.data;
  },

  // ============================================================================
  // 📋 AUDIT LOG (NEW FEATURE)
  // ============================================================================

  getAuditLogs: async (params?: { page?: number; limit?: number; adminId?: string; action?: string; startDate?: string; endDate?: string }) => {
    const response = await apiClient.get('/superadmin/audit-logs', { params });
    return response.data;
  },

  getAuditLogStats: async () => {
    const response = await apiClient.get('/superadmin/audit-logs/stats');
    return response.data;
  },

  getAuditLogDetail: async (logId: string) => {
    const response = await apiClient.get(`/superadmin/audit-logs/${logId}`);
    return response.data;
  },

  // ============================================================================
  // 🚀 DEPLOYMENT MANAGEMENT (NEW FEATURE)
  // ============================================================================
  // INVITATIONS
  // ============================================================================

  getInvitations: async (params?: { status?: string; search?: string; page?: number; limit?: number }) => {
    const response = await apiClient.get('/superadmin/invitations', { params });
    return response.data;
  },

  getInvitationStats: async () => {
    const response = await apiClient.get('/superadmin/invitations/stats');
    return response.data;
  },

  getInvitationDetails: async (id: string) => {
    const response = await apiClient.get(`/superadmin/invitations/${id}`);
    return response.data;
  },

  createInvitation: async (data: { email: string; initialCredits: number; companyName?: string; personalNote?: string }) => {
    const response = await apiClient.post('/superadmin/invitations', data);
    return response.data;
  },

  createBulkInvitations: async (data: { emails: string[]; initialCredits: number; companyName?: string; personalNote?: string }) => {
    const response = await apiClient.post('/superadmin/invitations/bulk', data);
    return response.data;
  },

  resendInvitation: async (id: string) => {
    const response = await apiClient.post(`/superadmin/invitations/${id}/resend`);
    return response.data;
  },

  resendVerificationCode: async (id: string) => {
    const response = await apiClient.post(`/superadmin/invitations/${id}/resend-code`);
    return response.data;
  },

  revokeInvitation: async (id: string) => {
    const response = await apiClient.post(`/superadmin/invitations/${id}/revoke`);
    return response.data;
  },

  // ============================================================================
  // DEPLOYMENTS
  // ============================================================================

  getDeployments: async (params?: { service?: string; limit?: number; offset?: number }) => {
    const response = await apiClient.get('/superadmin/deployments', { params });
    return response.data;
  },

  getDeploymentDetail: async (deploymentId: string) => {
    const response = await apiClient.get(`/superadmin/deployments/${deploymentId}`);
    return response.data;
  },

  triggerDeploy: async (data: { service: string; branch: string }) => {
    const response = await apiClient.post('/superadmin/deployments/trigger', data);
    return response.data;
  },

  rollbackDeploy: async (deploymentId: string) => {
    const response = await apiClient.post(`/superadmin/deployments/${deploymentId}/rollback`);
    return response.data;
  },

  getDeploymentLogs: async (deploymentId: string) => {
    const response = await apiClient.get(`/superadmin/deployments/${deploymentId}/logs`);
    return response.data;
  },

  getServiceStatuses: async () => {
    const response = await apiClient.get('/superadmin/deployments/services/status');
    return response.data;
  },

  // ============================================================================
  // STARTUP PROGRAM (021)
  // ============================================================================

  getApplications: async (params?: {
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    order?: string;
  }) => {
    const response = await apiClient.get('/superadmin/applications', { params });
    return response.data;
  },

  getApplication: async (id: string) => {
    const response = await apiClient.get(`/superadmin/applications/${id}`);
    return response.data;
  },

  approveApplication: async (id: string) => {
    const response = await apiClient.post(`/superadmin/applications/${id}/approve`);
    return response.data;
  },

  rejectApplication: async (id: string, reason?: string) => {
    const response = await apiClient.post(`/superadmin/applications/${id}/reject`, { reason });
    return response.data;
  },

  undoApplicationApproval: async (id: string) => {
    const response = await apiClient.post(`/superadmin/applications/${id}/undo`);
    return response.data;
  },

  resendApplicationEmail: async (id: string) => {
    const response = await apiClient.post(`/superadmin/applications/${id}/resend-email`);
    return response.data;
  },

  // ── Sessions (024-superadmin-overhaul) ─────────────────────────────────────

  getSessions: async (params?: {
    page?: number;
    limit?: number;
    status?: string;
    userId?: string;
    search?: string;
  }) => {
    const response = await apiClient.get('/superadmin/sessions', { params });
    return response.data;
  },

  getSessionDetail: async (sessionId: string) => {
    const response = await apiClient.get(`/superadmin/sessions/${sessionId}`);
    return response.data;
  },

  getUserSessions: async (
    userId: string,
    params?: { page?: number; limit?: number; status?: string },
  ) => {
    const response = await apiClient.get(`/superadmin/users/${userId}/sessions`, { params });
    return response.data;
  },

  // ============================================================================
  // 🔥 ROAST MY STARTUP (055)
  // ============================================================================

  getRoasts: async () => {
    const response = await apiClient.get('/superadmin/roasts');
    return response.data;
  },
};

