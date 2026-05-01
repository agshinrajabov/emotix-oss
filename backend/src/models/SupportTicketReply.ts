import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { SupportTicket } from './SupportTicket';
import { User } from './User';

@Entity('support_ticket_replies')
export class SupportTicketReply {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid')
  ticketId!: string;

  @ManyToOne(() => SupportTicket, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ticketId' })
  ticket!: SupportTicket;

  @Column('uuid', { nullable: true })
  userId!: string | null; // null if admin reply

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'userId' })
  user!: User | null;

  @Column({ type: 'text' })
  message!: string;

  @Column('jsonb', { nullable: true })
  attachments!:
    | {
        filename: string;
        originalName: string;
        size: number;
        mimeType: string;
        url: string;
      }[]
    | null;

  @Column({ type: 'boolean', default: false })
  isAdminReply!: boolean; // true if SuperAdmin replied

  @Column({ type: 'varchar', length: 255, nullable: true })
  adminName!: string | null; // Admin name if isAdminReply = true

  @Column({ type: 'boolean', default: false })
  isInternal!: boolean; // Internal notes (not visible to user)

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

