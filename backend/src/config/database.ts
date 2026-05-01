import { DataSource } from 'typeorm';
import { config } from './env';
import path from 'path';

// Import all models explicitly for better type safety
import { User } from '../models/User';
import { Workspace } from '../models/Workspace';
import { Agent } from '../models/Agent';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { AgentMessage } from '../models/AgentMessage';
import { AgentConversation } from '../models/AgentConversation';
import { DesignArtifact } from '../models/DesignArtifact';
import { FigmaIntegration } from '../models/FigmaIntegration';
import { AgentAction } from '../models/AgentAction';
import { Integration } from '../models/Integration';
import { AgentConnection } from '../models/AgentConnection';
import { ApprovalRequest } from '../models/ApprovalRequest';
import { ResearchSource } from '../models/ResearchSource';
import { AgentMemory } from '../models/AgentMemory';
import { Wireframe } from '../models/Wireframe';
import { UIDesign } from '../models/UIDesign';
import { UserAgentChat } from '../models/UserAgentChat';
import { AgentTool } from '../models/AgentTool';
import { Deliverable } from '../models/Deliverable';
import { BackgroundAgent } from '../models/BackgroundAgent';
import { SupportTicket } from '../models/SupportTicket';
// Cost tracking & subscription models
import { ApiUsageLog } from '../models/ApiUsageLog';
import { UserQuota } from '../models/UserQuota';
import { CostMetric } from '../models/CostMetric';
import { CostEntry } from '../models/CostEntry';
import { Subscription } from '../models/Subscription';
import { SupportTicketReply } from '../models/SupportTicketReply';
import { Announcement } from '../models/Announcement';
import { UserAnnouncement } from '../models/UserAnnouncement';
import { GlobalSettings } from '../models/GlobalSettings';
// Autonomous mode
import { AutonomousTask } from '../models/AutonomousTask';
import { AutonomousCycle } from '../models/AutonomousCycle';
import { AutonomousAuditLog } from '../models/AutonomousAuditLog';
// Delivery packages
import { TaskDeliveryPackage } from '../models/TaskDeliveryPackage';
// Credit system
import { UserCredits } from '../models/UserCredits';
import { CreditTransaction } from '../models/CreditTransaction';
import { CreditConfig } from '../models/CreditConfig';
import { CreditTopUp } from '../models/CreditTopUp';
import { WorkflowTemplate } from '../models/WorkflowTemplate';
import { WorkflowExecution } from '../models/WorkflowExecution';
// Pulse system (Weekly AI Check-in)
import { ProjectPulse } from '../models/ProjectPulse';
// Deployment system (Cloudflare Pages)
import { ProjectDeployment } from '../models/ProjectDeployment';
// Security Audit
import { SecurityAudit } from '../models/SecurityAudit';
// Persistent Insights (Cross-Deliverable Context)
import { ProjectInsight } from '../models/ProjectInsight';
// Version History
import { DeliverableVersion } from '../models/DeliverableVersion';
// Invitation System
import { Invitation } from '../models/Invitation';
// Retention Engine (005)
import { LandingPageAnalytics } from '../models/LandingPageAnalytics';
import { CompetitorAlert } from '../models/CompetitorAlert';
import { EmailSequence } from '../models/EmailSequence';
import { ValidationIteration } from '../models/ValidationIteration';
import { InterviewGuide } from '../models/InterviewGuide';
import { StartupApplication } from '../models/StartupApplication';
// Blog CMS (023)
import { BlogPost } from '../models/BlogPost';
import { BlogSeoMeta } from '../models/BlogSeoMeta';
import { BlogCategory } from '../models/BlogCategory';
import { BlogTag } from '../models/BlogTag';
import { BlogPostTag } from '../models/BlogPostTag';
import { BlogSlugRedirect } from '../models/BlogSlugRedirect';
import { BlogAuthor } from '../models/BlogAuthor';
// Market Validation Engine (052)
import { ValidationReport } from '../models/ValidationReport';
import { EvidenceItem } from '../models/EvidenceItem';
import { MarketWatch } from '../models/MarketWatch';
import { MarketAlert } from '../models/MarketAlert';
// Founder Lifecycle Platform (054)
import { EvidenceDeliverableLink } from '../models/EvidenceDeliverableLink';
import { PortfolioComparison } from '../models/PortfolioComparison';
// Promo Code System (053)
import { PromoCode } from '../models/PromoCode';
import { PromoRedemption } from '../models/PromoRedemption';
// Roast My Startup (055)
import { RoastLog } from '../models/RoastLog';

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: config.db.host,
  port: config.db.port,
  username: config.db.username,
  password: config.db.password,
  database: config.db.database,
  synchronize: false, // NEVER use in production - always use migrations
  logging: config.nodeEnv === 'development' ? ['error', 'warn', 'migration'] : false,
  // 🚀 Production-ready connection pool configuration
  extra: {
    max: 20,                      // Maximum number of connections in pool
    min: 5,                       // Minimum number of connections in pool
    idleTimeoutMillis: 30000,     // Close idle connections after 30s
    connectionTimeoutMillis: 2000, // Fail fast if can't connect in 2s
  },
  entities: [
    User,
    Workspace,
    Agent,
    Project,
    Task,
    AgentMessage,
    AgentConversation,
    DesignArtifact,
    FigmaIntegration,
    AgentAction,
    Integration,
    AgentConnection,
    ApprovalRequest,
    ResearchSource,
    AgentMemory,
    Wireframe,
    UIDesign,
    UserAgentChat,
    AgentTool,
    Deliverable,
    BackgroundAgent,
    SupportTicket,
    SupportTicketReply,
    // Cost tracking & subscription
    ApiUsageLog,
    UserQuota,
    CostMetric,
    CostEntry,
    Subscription,
    // Announcements
    Announcement,
    UserAnnouncement,
    // Global Settings (AI Strategy, etc.)
    GlobalSettings,
    // Autonomous Mode
    AutonomousTask,
    AutonomousCycle,
    AutonomousAuditLog,
    // Delivery Packages
    TaskDeliveryPackage,
    // Credit System
    UserCredits,
    CreditTransaction,
    CreditConfig,
    CreditTopUp,
    WorkflowTemplate,
    WorkflowExecution,
    // Pulse System (Weekly AI Check-in)
    ProjectPulse,
    // Deployment System (Cloudflare Pages)
    ProjectDeployment,
    // Security Audit
    SecurityAudit,
    // Persistent Insights (Cross-Deliverable Context)
    ProjectInsight,
    // Version History
    DeliverableVersion,
    // Invitation System
    Invitation,
    // Retention Engine (005)
    LandingPageAnalytics,
    CompetitorAlert,
    EmailSequence,
    ValidationIteration,
    InterviewGuide,
    // Startup Program
    StartupApplication,
    // Blog CMS (023)
    BlogPost,
    BlogSeoMeta,
    BlogCategory,
    BlogTag,
    BlogPostTag,
    BlogSlugRedirect,
    BlogAuthor,
    // Market Validation Engine (052)
    ValidationReport,
    EvidenceItem,
    MarketWatch,
    MarketAlert,
    // Founder Lifecycle Platform (054)
    EvidenceDeliverableLink,
    PortfolioComparison,
    // Promo Code System (053)
    PromoCode,
    PromoRedemption,
    // Roast My Startup (055)
    RoastLog,
  ],
  migrations: [path.join(__dirname, '../migrations/**/*{.ts,.js}')],
  subscribers: [path.join(__dirname, '../subscribers/**/*{.ts,.js}')],
});

export const initializeDatabase = async (): Promise<void> => {
  const logger = (await import('./logger')).logger;
  
  try {
    await AppDataSource.initialize();
    logger.info('✅ Database connection established');
    
    // Run migrations in production
    if (config.nodeEnv === 'production') {
      await AppDataSource.runMigrations();
      logger.info('✅ Database migrations completed');
    }
  } catch (error) {
    logger.error('❌ Database connection failed:', { 
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }
};

