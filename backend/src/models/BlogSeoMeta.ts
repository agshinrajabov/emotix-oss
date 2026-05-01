import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToOne, JoinColumn } from 'typeorm';
import { BlogPost } from './BlogPost';

@Entity('blog_seo_meta')
export class BlogSeoMeta {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', unique: true })
  postId!: string;

  @OneToOne(() => BlogPost, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'postId' })
  post!: BlogPost;

  @Column({ type: 'varchar', length: 70, nullable: true })
  metaTitle!: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  metaDescription!: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  focusKeyphrase!: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  canonicalUrl!: string | null;

  @Column({ type: 'varchar', length: 50, default: 'index,follow' })
  robotsDirective!: string;

  @Column({ type: 'varchar', length: 70, nullable: true })
  ogTitle!: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  ogDescription!: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  ogImageUrl!: string | null;

  @Column({ type: 'int', default: 0 })
  seoScore!: number;

  @Column({ type: 'int', default: 0 })
  aeoScore!: number;

  @Column({ type: 'varchar', length: 300, nullable: true })
  conciseAnswer!: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  aiSummary!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  primaryQuestion!: string | null;

  @Column({ type: 'jsonb', default: '[]' })
  faqEntries!: { question: string; answer: string }[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
