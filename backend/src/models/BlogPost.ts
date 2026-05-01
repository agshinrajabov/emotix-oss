import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BlogAuthor } from './BlogAuthor';
import { BlogCategory } from './BlogCategory';

export type BlogPostStatus = 'draft' | 'scheduled' | 'published' | 'archived';

@Entity('blog_posts')
@Index(['status'])
@Index(['publishedAt'])
@Index(['authorId'])
@Index(['categoryId'])
export class BlogPost {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  title!: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  slug!: string;

  @Column({ type: 'text', default: '' })
  content!: string;

  @Column({ type: 'text', nullable: true })
  excerpt!: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  coverImageUrl!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  coverImageAlt!: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'draft',
  })
  status!: BlogPostStatus;

  @Column({ type: 'timestamptz', nullable: true })
  publishedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  scheduledAt!: Date | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  scheduledJobId!: string | null;

  @Column({ type: 'uuid', nullable: true })
  authorId!: string | null;

  @Column({ type: 'uuid', nullable: true })
  categoryId!: string | null;

  @ManyToOne(() => BlogAuthor, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'authorId' })
  author!: BlogAuthor | null;

  @ManyToOne(() => BlogCategory, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'categoryId' })
  category!: BlogCategory | null;

  @Column({ type: 'int', default: 0 })
  wordCount!: number;

  @Column({ type: 'int', default: 1 })
  readingTimeMinutes!: number;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
