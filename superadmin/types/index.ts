// ============================================================================
// Centralized TypeScript Types — Emotix SuperAdmin
// ============================================================================

// User
export interface User {
  _id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  plan: 'FREE' | 'PRO' | 'TEAM';
  status: 'active' | 'banned' | 'deleted';
  credits?: number;
  createdAt: string;
  lastLoginAt?: string;
  fraudScore?: number;
  fraudFlags?: string[];
  quota?: UserQuota;
}

export interface UserQuota {
  maxProjects: number;
  maxTasks: number;
  maxAgents: number;
  maxChatMessages: number;
  maxBgAgentsPerWorkspace: number;
}

// Workspace
export interface Workspace {
  _id: string;
  name: string;
  ownerId: string;
  ownerEmail?: string;
  memberCount: number;
  projectCount: number;
  createdAt: string;
  plan?: string;
}

// Workflow
export interface Workflow {
  _id: string;
  name?: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'stopped';
  projectId?: string;
  projectName?: string;
  workspaceId?: string;
  workspaceName?: string;
  userId?: string;
  userEmail?: string;
  createdAt: string;
  completedAt?: string;
  duration?: number;
  nodeCount?: number;
  agentCount?: number;
  deliverableCount?: number;
  error?: string;
}

// Integration
export interface Integration {
  _id: string;
  type: 'google_analytics' | 'figma' | 'slack' | 'github' | string;
  userId: string;
  userEmail?: string;
  workspaceId?: string;
  workspaceName?: string;
  status: 'active' | 'expired' | 'revoked';
  createdAt: string;
  expiresAt?: string;
  lastUsedAt?: string;
}

// Deliverable
export interface Deliverable {
  _id: string;
  type: string;
  name?: string;
  status: 'draft' | 'completed' | 'reviewed';
  qualityScore?: number;
  workflowId?: string;
  projectId?: string;
  projectName?: string;
  workspaceId?: string;
  createdAt: string;
  content?: string;
  analysis?: string;
  reasoning?: string;
}

// Support Ticket
export interface SupportTicket {
  _id: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'critical';
  userId: string;
  userEmail?: string;
  category?: string;
  createdAt: string;
  updatedAt?: string;
  replies?: TicketReply[];
}

export interface TicketReply {
  _id: string;
  message: string;
  isInternal: boolean;
  authorId: string;
  authorEmail?: string;
  authorRole?: string;
  createdAt: string;
}

// Announcement
export interface Announcement {
  _id: string;
  title: string;
  content: string;
  type: 'info' | 'warning' | 'feature' | 'maintenance';
  status: 'draft' | 'published' | 'archived';
  targetAudience?: string;
  publishedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

// Credit Config
export interface CreditConfig {
  pricing: {
    taskCreation: number;
    agentExecution: number;
    chatMessage: number;
    bgAgent: number;
  };
  packages: CreditPackage[];
  autopilot: {
    enabled: boolean;
    threshold: number;
    topUpAmount: number;
  };
}

export interface CreditPackage {
  name: string;
  credits: number;
  price: number;
  popular?: boolean;
}

// Credit Transaction
export interface CreditTransaction {
  _id: string;
  userId: string;
  userEmail?: string;
  type: 'purchase' | 'usage' | 'refund' | 'admin_adjustment' | 'bonus';
  amount: number;
  balance: number;
  description?: string;
  createdAt: string;
}

// Global Settings
export interface GlobalSettings {
  aiModelStrategy: 'cost_optimized' | 'balanced' | 'quality_first' | 'speed_optimized' | 'custom';
  qualityThreshold: number;
  hybridConfig: {
    useGPT4ForComplexTasks: boolean;
    useClaudeForCreative: boolean;
    fallbackModel: string;
  };
}

// Fraud
export interface FraudStats {
  totalSuspicious: number;
  highRisk: number;
  mediumRisk: number;
  resolvedThisMonth: number;
  bannedThisMonth: number;
}

export interface SecurityAudit {
  _id: string;
  action: string;
  adminId?: string;
  adminEmail?: string;
  targetId?: string;
  targetType?: string;
  details?: string;
  ipAddress?: string;
  createdAt: string;
}

// Audit Log (new feature)
export interface AuditLogEntry {
  _id: string;
  action: string;
  adminId: string;
  adminEmail: string;
  targetId?: string;
  targetType?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

// Deployment (new feature)
export interface Deployment {
  _id: string;
  service: 'backend' | 'frontend' | 'superadmin' | 'landing-page';
  version: string;
  status: 'pending' | 'building' | 'deploying' | 'success' | 'failed' | 'rolled_back';
  branch: string;
  commit?: string;
  triggeredBy?: string;
  startedAt: string;
  completedAt?: string;
  logs?: string;
}

export interface ServiceStatus {
  service: string;
  version: string;
  status: 'healthy' | 'degraded' | 'down';
  uptime: number;
  lastDeployAt?: string;
}

// Startup Program (021)
export type ApplicationStatus = 'pending' | 'approved' | 'rejected';
export type CreditGrantStatus = 'not_applicable' | 'pending' | 'granted';
export type StartupStage = 'idea' | 'pre_seed' | 'seed' | 'series_a';
export type TeamSize = '1_2' | '3_5' | '6_10' | '10_plus';
export type ReferralSource =
  | 'google'
  | 'twitter_x'
  | 'linkedin'
  | 'friend'
  | 'producthunt'
  | 'newsletter'
  | 'youtube'
  | 'other';
export type StartupIndustry =
  | 'saas'
  | 'fintech'
  | 'healthtech'
  | 'edtech'
  | 'ecommerce'
  | 'developer_tools'
  | 'ai_ml'
  | 'consumer'
  | 'media_content'
  | 'climate'
  | 'logistics'
  | 'other';

export interface StartupApplication {
  id: string;
  founderName: string;
  email: string;
  startupName: string;
  websiteUrl?: string | null;
  stage: StartupStage;
  industry: StartupIndustry;
  teamSize: TeamSize;
  description: string;
  challenge: string;
  referralSource: ReferralSource;
  status: ApplicationStatus;
  creditGrantStatus: CreditGrantStatus;
  rejectionReason?: string | null;
  reviewedByAdminId?: string | null;
  reviewedByAdminName?: string | null;
  reviewedAt?: string | null;
  linkedUserId?: string | null;
  pendingEmailJobId?: string | null;
  approvedAt?: string | null;
  canUndo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StartupApplicationListItem {
  id: string;
  founderName: string;
  email: string;
  startupName: string;
  stage: StartupStage;
  industry: StartupIndustry;
  teamSize: TeamSize;
  status: ApplicationStatus;
  creditGrantStatus: CreditGrantStatus;
  createdAt: string;
  reviewedAt?: string | null;
  reviewedByAdminName?: string | null;
}

export interface StartupApplicationsResponse {
  data: StartupApplicationListItem[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
