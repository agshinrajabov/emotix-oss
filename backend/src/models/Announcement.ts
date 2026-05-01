import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('announcements')
export class Announcement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 50 })
  version!: string; // e.g., "1.2.0"

  @Column({ type: 'varchar', length: 255 })
  title!: string;

  @Column({ type: 'text' })
  description!: string;

  @Column({ 
    type: 'enum', 
    enum: ['feature', 'improvement', 'bugfix', 'announcement'],
    default: 'feature'
  })
  type!: 'feature' | 'improvement' | 'bugfix' | 'announcement';

  @Column({ type: 'varchar', length: 500, nullable: true })
  imageUrl?: string; // Screenshot or GIF URL

  @Column({ type: 'boolean', default: false })
  isHighlight!: boolean; // Show with special badge

  @Column({ type: 'boolean', default: true })
  isActive!: boolean; // Soft delete / unpublish

  @Column({ type: 'int', default: 0 })
  order!: number; // Display order (higher = shown first)

  @CreateDateColumn()
  publishedAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

