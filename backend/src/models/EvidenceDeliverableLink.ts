import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { EvidenceItem } from './EvidenceItem';
import { UserAgentChat } from './UserAgentChat';

export type EvidenceUsageType = 'pain_point' | 'quote' | 'competitor_ref' | 'pricing_ref' | 'design_input';

@Entity('evidence_deliverable_links')
@Index(['deliverableMessageId'])
@Index(['evidenceItemId'])
export class EvidenceDeliverableLink {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  evidenceItemId: string;

  @ManyToOne(() => EvidenceItem, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'evidenceItemId' })
  evidenceItem: EvidenceItem;

  @Column('uuid')
  deliverableMessageId: string;

  @ManyToOne(() => UserAgentChat, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'deliverableMessageId' })
  deliverableMessage: UserAgentChat;

  @Column({ type: 'varchar', length: 30 })
  usageType: EvidenceUsageType;

  @CreateDateColumn()
  createdAt: Date;
}
