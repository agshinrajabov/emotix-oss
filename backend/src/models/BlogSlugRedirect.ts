import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';

@Entity('blog_slug_redirects')
export class BlogSlugRedirect {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 255, unique: true })
  oldSlug!: string;

  @Column({ type: 'varchar', length: 255 })
  newSlug!: string;

  @CreateDateColumn()
  createdAt!: Date;
}
