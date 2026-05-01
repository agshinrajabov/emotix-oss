/**
 * @deprecated This file is deprecated and maintained for backward compatibility only.
 * 
 * Please use the modular services instead:
 * - import { UserManagementService } from './superadmin/UserManagementService'
 * - import { SystemAnalyticsService } from './superadmin/SystemAnalyticsService'
 * - import { BackgroundAgentManagementService } from './superadmin/BackgroundAgentManagementService'
 * 
 * Or use the unified facade:
 * - import { SuperAdminService } from './superadmin'
 * 
 * This file will be removed in a future release.
 */

// Re-export the new modular SuperAdminService facade
export { SuperAdminService } from './superadmin';

// Also export individual services for direct access
export { UserManagementService } from './superadmin/UserManagementService';
export { SystemAnalyticsService } from './superadmin/SystemAnalyticsService';
export { BackgroundAgentManagementService } from './superadmin/BackgroundAgentManagementService';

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
} from './superadmin/types';
