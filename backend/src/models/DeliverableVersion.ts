import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Deliverable } from './Deliverable';

@Entity('deliverable_versions')
export class DeliverableVersion {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Deliverable, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'deliverableId' })
  deliverable!: Deliverable;

  @Column('uuid')
  deliverableId!: string;

  @Column('int')
  version!: number;

  @Column('jsonb')
  content!: any;

  @Column('varchar')
  changeType!: 'created' | 'edited' | 'regenerated' | 'section_regenerated';

  @Column('varchar', { nullable: true })
  changeDescription!: string;

  @Column('uuid', { nullable: true })
  changedBy!: string;

  @CreateDateColumn()
  createdAt!: Date;
}
