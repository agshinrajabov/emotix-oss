import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  Index,
} from 'typeorm';
import { Workspace } from './Workspace';

/**
 * Integration Model
 * 
 * Stores third-party service integrations (Google Analytics, Mixpanel, etc.)
 * Allows AI agents to access real quantitative data for research
 */

@Entity('integrations')
@Index(['workspaceId', 'type'], { unique: true })
export class Integration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  workspace: Workspace;

  @Column('uuid')
  workspaceId: string;

  @Column('varchar')
  type: string; // 'google_analytics', 'mixpanel', 'amplitude', etc.

  @Column('varchar')
  name: string; // User-friendly name (e.g., "Production Website")

  @Column('jsonb')
  credentials: {
    // Encrypted credentials (different per integration type)
    accessToken?: string;
    refreshToken?: string;
    expiryDate?: number; // OAuth token expiry timestamp
    tokenType?: string;
    scope?: string;
    propertyId?: string; // GA4 property ID
    projectId?: string;
    apiKey?: string;
    serviceAccountKey?: string;
  };

  @Column('jsonb', { nullable: true })
  config: {
    // Integration-specific configuration
    defaultDateRange?: string; // e.g., "30daysAgo"
    defaultMetrics?: string[];
    defaultDimensions?: string[];
    timezone?: string;
    selectedPropertyId?: string | null; // User-selected GA4 property ID
    availableProperties?: Array<{
      name: string;
      displayName: string;
      propertyId: string;
    }>;
    // Figma-specific
    figmaUserId?: string;
    // Allow additional integration-specific properties
    [key: string]: any;
  };

  @Column('varchar', { default: 'active' })
  status: string; // 'active', 'inactive', 'error', 'expired'

  @Column('boolean', { default: true })
  isActive: boolean;

  @Column('timestamp', { nullable: true })
  lastSyncedAt: Date | null;

  @Column('text', { nullable: true })
  lastError: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
