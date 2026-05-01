import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { User } from './User';

@Entity('support_tickets')
export class SupportTicket {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid')
  userId!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column({ type: 'varchar', length: 50 })
  category!: 'technical' | 'billing' | 'feature' | 'general';

  @Column({ type: 'varchar', length: 255 })
  subject!: string;

  @Column({ type: 'text' })
  message!: string;

  @Column({ type: 'varchar', length: 255 })
  email!: string;

  @Column('jsonb', { nullable: true })
  attachments!: {
    filename: string;
    originalName: string;
    size: number;
    mimeType: string;
    url: string;
  }[] | null;

  @Column({ 
    type: 'varchar', 
    length: 20, 
    default: 'open' 
  })
  status!: 'open' | 'in_progress' | 'resolved' | 'closed';

  @Column({ type: 'text', nullable: true })
  response?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

