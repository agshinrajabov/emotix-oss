import { AppDataSource } from '../config/database';
import { BlogCategory } from '../models/BlogCategory';
import { BlogPost } from '../models/BlogPost';
import { logger } from '../config/logger';

function generateSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100);
}

export class BlogCategoryService {
  /**
   * Returns all categories ordered by name, each with a live post count.
   */
  static async list(): Promise<(BlogCategory & { postCount: number })[]> {
    const repo = AppDataSource.getRepository(BlogCategory);
    const categories = await repo.find({ order: { name: 'ASC' } });
    const postRepo = AppDataSource.getRepository(BlogPost);
    const result = await Promise.all(categories.map(async (cat) => {
      const postCount = await postRepo.count({ where: { categoryId: cat.id } });
      return { ...cat, postCount };
    }));
    logger.debug('BlogCategoryService.list', { count: result.length });
    return result;
  }

  /**
   * Creates a new category. Throws 409 if the name already exists.
   */
  static async create(name: string, description?: string): Promise<BlogCategory & { postCount: number }> {
    const repo = AppDataSource.getRepository(BlogCategory);
    const existing = await repo.findOne({ where: { name } });
    if (existing) throw Object.assign(new Error('Category name already exists'), { status: 409 });
    let slug = generateSlug(name);
    const existingSlug = await repo.findOne({ where: { slug } });
    if (existingSlug) slug = `${slug}-${Date.now()}`;
    const cat = repo.create({ name, slug, description: description || null });
    const saved = await repo.save(cat);
    logger.info('BlogCategoryService.create', { id: saved.id, name: saved.name });
    return { ...saved, postCount: 0 };
  }

  /**
   * Updates name and/or description of an existing category.
   * Throws 404 if not found, 409 if new name conflicts.
   */
  static async update(id: string, data: { name?: string; description?: string | null }): Promise<BlogCategory & { postCount: number }> {
    const repo = AppDataSource.getRepository(BlogCategory);
    const cat = await repo.findOne({ where: { id } });
    if (!cat) throw Object.assign(new Error('Category not found'), { status: 404 });
    if (data.name && data.name !== cat.name) {
      const existing = await repo.findOne({ where: { name: data.name } });
      if (existing) throw Object.assign(new Error('Category name already exists'), { status: 409 });
      cat.name = data.name;
      cat.slug = generateSlug(data.name);
    }
    if (data.description !== undefined) cat.description = data.description ?? null;
    const saved = await repo.save(cat);
    const postCount = await AppDataSource.getRepository(BlogPost).count({ where: { categoryId: id } });
    logger.info('BlogCategoryService.update', { id });
    return { ...saved, postCount };
  }

  /**
   * Deletes a category. Posts are reassigned to null (uncategorized).
   * Throws 400 if attempting to delete the protected "uncategorized" slug.
   */
  static async delete(id: string): Promise<{ success: boolean; postsReassigned: number }> {
    const repo = AppDataSource.getRepository(BlogCategory);
    const cat = await repo.findOne({ where: { id } });
    if (!cat) throw Object.assign(new Error('Category not found'), { status: 404 });
    if (cat.slug === 'uncategorized') {
      throw Object.assign(new Error('Cannot delete the Uncategorized category'), { status: 400 });
    }
    const postRepo = AppDataSource.getRepository(BlogPost);
    const result = await postRepo.update({ categoryId: id }, { categoryId: null });
    const postsReassigned = result.affected || 0;
    await repo.delete(id);
    logger.info('BlogCategoryService.delete', { id, postsReassigned });
    return { success: true, postsReassigned };
  }
}
