import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ProjectDeployment } from './ProjectDeployment';

export interface ReferralSources {
  [source: string]: number; // e.g. { "google": 42, "direct": 18, "twitter": 7 }
}

export interface DeviceBreakdown {
  desktop: number;
  mobile: number;
  tablet: number;
}

export interface CountryBreakdown {
  [countryCode: string]: number; // e.g. { "US": 120, "DE": 45 }
}

@Entity('landing_page_analytics')
@Index(['deploymentId', 'date'], { unique: true })
export class LandingPageAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index()
  deploymentId: string;

  @ManyToOne(() => ProjectDeployment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'deploymentId' })
  deployment: ProjectDeployment;

  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'int', default: 0 })
  visitorCount: number;

  @Column({ type: 'int', default: 0 })
  uniqueVisitorCount: number;

  @Column({ type: 'int', default: 0 })
  signupCount: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0 })
  bounceRate: number;

  @Column({ type: 'int', default: 0 })
  avgTimeOnPageSeconds: number;

  @Column('jsonb', { default: {} })
  referralSources: ReferralSources;

  @Column('jsonb', { nullable: true })
  deviceBreakdown: DeviceBreakdown | null;

  @Column('jsonb', { nullable: true })
  topCountries: CountryBreakdown | null;

  @CreateDateColumn()
  createdAt: Date;
}
