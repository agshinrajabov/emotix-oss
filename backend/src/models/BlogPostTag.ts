import { Entity, PrimaryColumn, ManyToOne, JoinColumn } from 'typeorm';
import { BlogPost } from './BlogPost';
import { BlogTag } from './BlogTag';

@Entity('blog_post_tags')
export class BlogPostTag {
  @PrimaryColumn({ type: 'uuid' })
  postId!: string;

  @PrimaryColumn({ type: 'uuid' })
  tagId!: string;

  @ManyToOne(() => BlogPost, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'postId' })
  post!: BlogPost;

  @ManyToOne(() => BlogTag, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tagId' })
  tag!: BlogTag;
}
