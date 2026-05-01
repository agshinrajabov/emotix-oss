import { AppDataSource } from '../config/database';
import { BlogAuthor } from '../models/BlogAuthor';
import { BlogPost } from '../models/BlogPost';
import { logger } from '../config/logger';

function generateSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100);
}

export class BlogAuthorService {
  /**
   * Returns all authors ordered by name.
   */
  static async list(): Promise<BlogAuthor[]> {
    const authors = await AppDataSource.getRepository(BlogAuthor).find({ order: { name: 'ASC' } });
    logger.debug('BlogAuthorService.list', { count: authors.length });
    return authors;
  }

  /**
   * Creates a new author. Slug is auto-generated from name; a timestamp suffix
   * is appended if the slug already exists.
   */
  static async create(data: {
    name: string;
    bio?: string;
    avatarUrl?: string;
    xHandle?: string;
    linkedinUrl?: string;
  }): Promise<BlogAuthor> {
    const repo = AppDataSource.getRepository(BlogAuthor);
    let slug = generateSlug(data.name);
    const existing = await repo.findOne({ where: { slug } });
    if (existing) slug = `${slug}-${Date.now()}`;
    const author = repo.create({
      name: data.name,
      slug,
      bio: data.bio || null,
      avatarUrl: data.avatarUrl || null,
      xHandle: data.xHandle || null,
      linkedinUrl: data.linkedinUrl || null,
    });
    const saved = await repo.save(author);
    logger.info('BlogAuthorService.create', { id: saved.id, name: saved.name });
    return saved;
  }

  /**
   * Updates mutable fields on an existing author.
   * Regenerates the slug only when the name actually changes.
   * Throws 404 if not found.
   */
  static async update(
    id: string,
    data: Partial<{
      name: string;
      bio: string | null;
      avatarUrl: string | null;
      xHandle: string | null;
      linkedinUrl: string | null;
    }>
  ): Promise<BlogAuthor> {
    const repo = AppDataSource.getRepository(BlogAuthor);
    const author = await repo.findOne({ where: { id } });
    if (!author) throw Object.assign(new Error('Author not found'), { status: 404 });
    if (data.name && data.name !== author.name) {
      author.slug = generateSlug(data.name);
    }
    Object.assign(author, data);
    const saved = await repo.save(author);
    logger.info('BlogAuthorService.update', { id });
    return saved;
  }

  /**
   * Deletes an author. All posts authored by this author have their authorId
   * set to null before deletion.
   * Throws 404 if not found.
   */
  static async delete(id: string): Promise<{ success: boolean; postsUpdated: number }> {
    const repo = AppDataSource.getRepository(BlogAuthor);
    const author = await repo.findOne({ where: { id } });
    if (!author) throw Object.assign(new Error('Author not found'), { status: 404 });
    const result = await AppDataSource.getRepository(BlogPost).update({ authorId: id }, { authorId: null });
    const postsUpdated = result.affected || 0;
    await repo.delete(id);
    logger.info('BlogAuthorService.delete', { id, postsUpdated });
    return { success: true, postsUpdated };
  }
}
