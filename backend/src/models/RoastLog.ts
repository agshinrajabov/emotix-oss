import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('roast_logs')
@Index(['createdAt'])
@Index(['normalizedUrl'])
export class RoastLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 2048 })
  url: string;

  @Column({ type: 'varchar', length: 512 })
  normalizedUrl: string;

  @Column({ type: 'varchar', length: 32 })
  urlHash: string;

  @Column({ type: 'varchar', length: 64 })
  ipHash: string;

  @Column({ type: 'int' })
  overallScore: number;

  @Column({ type: 'varchar', length: 200 })
  verdict: string;

  @Column({ type: 'jsonb' })
  categories: Array<{
    name: string;
    score: number;
    weight: number;
    comment: string;
  }>;

  @Column({ type: 'jsonb' })
  topFixes: string[];

  @Column({ type: 'jsonb', nullable: true })
  lighthouse: {
    performance: number;
    seo: number;
    accessibility: number;
    bestPractices: number;
  } | null;

  @Column({ type: 'jsonb', nullable: true })
  pageData: Record<string, any> | null;

  @Column({ type: 'varchar', length: 512, nullable: true })
  screenshotPath: string | null;

  @Column({ type: 'boolean', default: false })
  cached: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
