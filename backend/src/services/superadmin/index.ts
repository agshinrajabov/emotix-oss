/**
 * SuperAdmin Services - Unified Export Facade
 * 
 * Provides backward compatibility while exposing modular services
 * 
 * Architecture:
 * - UserManagementService: User CRUD, quota management
 * - SystemAnalyticsService: Cost, revenue, metrics
 * - BackgroundAgentManagementService: BG agent monitoring
 */

// Import services for use in facade
import { UserManagementService } from './UserManagementService';
import { SystemAnalyticsService } from './SystemAnalyticsService';
import { BackgroundAgentManagementService } from './BackgroundAgentManagementService';

// Re-export individual services
export { UserManagementService } from './UserManagementService';
export { SystemAnalyticsService } from './SystemAnalyticsService';
export { BackgroundAgentManagementService } from './BackgroundAgentManagementService';

// Export types
export type {
  SystemOverview,
  CostAnalytics,
  UserMetrics,
  RevenueVsCost,
  TopUser,
  SystemHealth,
  SystemDashboard,
  UserAnalytics,
  UserUpdateData,
  DateRangeFilter,
  CostBreakdownParams,
  ModelUsageStatsParams,
} from './types';

// Facade class for backward compatibility
export class SuperAdminService {
  // User Management
  static async getAllUsers(...args: Parameters<typeof UserManagementService.getAllUsers>) {
    return UserManagementService.getAllUsers(...args);
  }
  
  static async getUserDetails(...args: Parameters<typeof UserManagementService.getUserDetails>) {
    return UserManagementService.getUserDetails(...args);
  }
  
  static async getUserAnalytics(...args: Parameters<typeof UserManagementService.getUserAnalytics>) {
    return UserManagementService.getUserAnalytics(...args);
  }
  
  static async updateUser(...args: Parameters<typeof UserManagementService.updateUser>) {
    return UserManagementService.updateUser(...args);
  }
  
  static async deleteUser(...args: Parameters<typeof UserManagementService.deleteUser>) {
    return UserManagementService.deleteUser(...args);
  }

  static async restoreUser(...args: Parameters<typeof UserManagementService.restoreUser>) {
    return UserManagementService.restoreUser(...args);
  }

  static async permanentlyDeleteUser(...args: Parameters<typeof UserManagementService.permanentlyDeleteUser>) {
    return UserManagementService.permanentlyDeleteUser(...args);
  }

  static async deleteProject(...args: Parameters<typeof UserManagementService.deleteProject>) {
    return UserManagementService.deleteProject(...args);
  }
  
  static async deleteTask(...args: Parameters<typeof UserManagementService.deleteTask>) {
    return UserManagementService.deleteTask(...args);
  }
  
  static async updateUserPlan(...args: Parameters<typeof UserManagementService.updateUserPlan>) {
    return UserManagementService.updateUserPlan(...args);
  }
  
  static async updateUserQuota(...args: Parameters<typeof UserManagementService.updateUserQuota>) {
    return UserManagementService.updateUserQuota(...args);
  }
  
  static async updateUserStatus(...args: Parameters<typeof UserManagementService.updateUserStatus>) {
    return UserManagementService.updateUserStatus(...args);
  }

  static async getUserDesigns(...args: Parameters<typeof UserManagementService.getUserDesigns>) {
    return UserManagementService.getUserDesigns(...args);
  }

  // System Analytics
  static async getSystemDashboard(...args: Parameters<typeof SystemAnalyticsService.getSystemDashboard>) {
    return SystemAnalyticsService.getSystemDashboard(...args);
  }
  
  static async getPlatformCostSummary(...args: Parameters<typeof SystemAnalyticsService.getPlatformCostSummary>) {
    return SystemAnalyticsService.getPlatformCostSummary(...args);
  }
  
  static async getBackgroundAgentCostBreakdown(...args: Parameters<typeof SystemAnalyticsService.getBackgroundAgentCostBreakdown>) {
    return SystemAnalyticsService.getBackgroundAgentCostBreakdown(...args);
  }
  
  static async getTaskWeightAnalytics(...args: Parameters<typeof SystemAnalyticsService.getTaskWeightAnalytics>) {
    return SystemAnalyticsService.getTaskWeightAnalytics(...args);
  }
  
  static async getDetailedCostBreakdown(...args: Parameters<typeof SystemAnalyticsService.getDetailedCostBreakdown>) {
    return SystemAnalyticsService.getDetailedCostBreakdown(...args);
  }
  
  static async getRealTimeTrackingStatus(...args: Parameters<typeof SystemAnalyticsService.getRealTimeTrackingStatus>) {
    return SystemAnalyticsService.getRealTimeTrackingStatus(...args);
  }
  
  static async getModelUsageStats(...args: Parameters<typeof SystemAnalyticsService.getModelUsageStats>) {
    return SystemAnalyticsService.getModelUsageStats(...args);
  }

  // Background Agent Management
  static async getAllBackgroundAgents(...args: Parameters<typeof BackgroundAgentManagementService.getAllBackgroundAgents>) {
    return BackgroundAgentManagementService.getAllBackgroundAgents(...args);
  }
  
  static async getBackgroundAgentJobs(...args: Parameters<typeof BackgroundAgentManagementService.getBackgroundAgentJobs>) {
    return BackgroundAgentManagementService.getBackgroundAgentJobs(...args);
  }
  
  static async triggerBackgroundAgent(...args: Parameters<typeof BackgroundAgentManagementService.triggerBackgroundAgent>) {
    return BackgroundAgentManagementService.triggerBackgroundAgent(...args);
  }
}

