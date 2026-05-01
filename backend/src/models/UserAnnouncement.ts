import { Entity, PrimaryGeneratedColumn, CreateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { User } from './User';
import { Announcement } from './Announcement';

@Entity('user_announcements')
@Index(['user', 'announcement'], { unique: true }) // User can only read an announcement once
export class UserAnnouncement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @ManyToOne(() => Announcement, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'announcementId' })
  announcement!: Announcement;

  @CreateDateColumn()
  readAt!: Date;
}

