import { AppDataSource } from '../config/database';
import { BlogTag } from '../models/BlogTag';
import { logger } from '../config/logger';

function generateSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100);
}

export class BlogTagService {
  /**
   * Returns all tags ordered by name, each with a live post count via the
   * blog_post_tags join table.
   */
  static async list(): Promise<(BlogTag & { postCount: number })[]> {
    const repo = AppDataSource.getRepository(BlogTag);
    const tags = await repo.find({ order: { name: 'ASC' } });
    const result = await Promise.all(tags.map(async (tag) => {
      const count = await AppDataSource.query(
        'SELECT COUNT(*) FROM blog_post_tags WHERE "tagId" = $1',
        [tag.id]
      );
      return { ...tag, postCount: parseInt(count[0].count, 10) };
    }));
    logger.debug('BlogTagService.list', { count: result.length });
    return result;
  }

  /**
   * Creates a new tag. Throws 409 if the name already exists.
   */
  static async create(name: string): Promise<BlogTag & { postCount: number }> {
    const repo = AppDataSource.getRepository(BlogTag);
    const existing = await repo.findOne({ where: { name } });
    if (existing) throw Object.assign(new Error('Tag already exists'), { status: 409 });
    let slug = generateSlug(name);
    const existingSlug = await repo.findOne({ where: { slug } });
    if (existingSlug) slug = `${slug}-${Date.now()}`;
    const tag = repo.create({ name, slug });
    const saved = await repo.save(tag);
    logger.info('BlogTagService.create', { id: saved.id, name: saved.name });
    return { ...saved, postCount: 0 };
  }

  /**
   * Deletes a tag by ID. The join table rows are removed via cascade.
   * Throws 404 if not found.
   */
  static async delete(id: string): Promise<{ success: boolean }> {
    const repo = AppDataSource.getRepository(BlogTag);
    const tag = await repo.findOne({ where: { id } });
    if (!tag) throw Object.assign(new Error('Tag not found'), { status: 404 });
    await repo.delete(id);
    logger.info('BlogTagService.delete', { id });
    return { success: true };
  }
}
