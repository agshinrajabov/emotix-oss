/**
 * TemplateMarketplaceService - CRUD operations for report templates
 * 
 * Manages custom templates per workspace with support for
 * public marketplace and cloning functionality.
 * 
 * @author Emotix Team
 * @version 1.0.0
 */

import { Repository } from 'typeorm';
import { AppDataSource } from '../../config/database';
import { logger } from '../../config/logger';
import {
  ReportTemplate,
  TemplateCategory,
  TemplateLayout,
  TemplateSection,
  TemplateStyling,
} from '../../models/ReportTemplate';

// =============================================================================
// TYPES
// =============================================================================

export interface CreateTemplateInput {
  name: string;
  description?: string;
  category: TemplateCategory;
  layout?: TemplateLayout;
  sections?: TemplateSection[];
  styling?: TemplateStyling;
  isPublic?: boolean;
  tags?: string[];
}

export interface UpdateTemplateInput {
  name?: string;
  description?: string;
  category?: TemplateCategory;
  layout?: TemplateLayout;
  sections?: TemplateSection[];
  styling?: TemplateStyling;
  isPublic?: boolean;
  tags?: string[];
}

export interface TemplateSearchOptions {
  category?: TemplateCategory;
  query?: string;
  tags?: string[];
  limit?: number;
  offset?: number;
}

// =============================================================================
// SERVICE
// =============================================================================

class TemplateMarketplaceServiceImpl {
  private get repo(): Repository<ReportTemplate> {
    return AppDataSource.getRepository(ReportTemplate);
  }

  // ===========================================================================
  // CREATE
  // ===========================================================================

  /**
   * Create a new template for a workspace
   */
  async createTemplate(
    workspaceId: string,
    userId: string,
    input: CreateTemplateInput
  ): Promise<ReportTemplate> {
    const template = this.repo.create({
      ...input,
      workspaceId,
      createdBy: userId,
      layout: input.layout || { type: 'single-column' },
      sections: input.sections || [],
      styling: input.styling || {},
      isPublic: input.isPublic || false,
      tags: input.tags || [],
    });

    const saved = await this.repo.save(template);
    
    logger.info('📝 Template created', {
      templateId: saved.id,
      name: saved.name,
      workspaceId,
    });

    return saved;
  }

  // ===========================================================================
  // READ
  // ===========================================================================

  /**
   * Get template by ID
   */
  async getById(templateId: string): Promise<ReportTemplate | null> {
    return this.repo.findOne({
      where: { id: templateId },
      relations: ['workspace'],
    });
  }

  /**
   * Get all templates for a workspace
   */
  async getTemplatesForWorkspace(
    workspaceId: string,
    options: TemplateSearchOptions = {}
  ): Promise<ReportTemplate[]> {
    const { category, query, tags, limit = 50, offset = 0 } = options;

    const queryBuilder = this.repo
      .createQueryBuilder('template')
      .where('template.workspace_id = :workspaceId', { workspaceId });

    if (category) {
      queryBuilder.andWhere('template.category = :category', { category });
    }

    if (query) {
      queryBuilder.andWhere(
        '(template.name ILIKE :query OR template.description ILIKE :query)',
        { query: `%${query}%` }
      );
    }

    if (tags && tags.length > 0) {
      queryBuilder.andWhere('template.tags && :tags', { tags });
    }

    return queryBuilder
      .orderBy('template.usageCount', 'DESC')
      .addOrderBy('template.createdAt', 'DESC')
      .skip(offset)
      .take(limit)
      .getMany();
  }

  /**
   * Get public templates (marketplace)
   */
  async getPublicTemplates(options: TemplateSearchOptions = {}): Promise<ReportTemplate[]> {
    const { category, query, tags, limit = 50, offset = 0 } = options;

    const queryBuilder = this.repo
      .createQueryBuilder('template')
      .where('template.isPublic = true');

    if (category) {
      queryBuilder.andWhere('template.category = :category', { category });
    }

    if (query) {
      queryBuilder.andWhere(
        '(template.name ILIKE :query OR template.description ILIKE :query)',
        { query: `%${query}%` }
      );
    }

    if (tags && tags.length > 0) {
      queryBuilder.andWhere('template.tags && :tags', { tags });
    }

    return queryBuilder
      .orderBy('template.isFeatured', 'DESC')
      .addOrderBy('template.usageCount', 'DESC')
      .skip(offset)
      .take(limit)
      .getMany();
  }

  /**
   * Get featured templates
   */
  async getFeaturedTemplates(limit = 10): Promise<ReportTemplate[]> {
    return this.repo.find({
      where: { isPublic: true, isFeatured: true },
      order: { usageCount: 'DESC' },
      take: limit,
    });
  }

  // ===========================================================================
  // UPDATE
  // ===========================================================================

  /**
   * Update a template
   */
  async updateTemplate(
    templateId: string,
    workspaceId: string,
    userId: string,
    input: UpdateTemplateInput
  ): Promise<ReportTemplate | null> {
    const template = await this.repo.findOne({
      where: { id: templateId },
    });

    if (!template) {
      return null;
    }

    if (!template.canEdit(userId, workspaceId)) {
      throw new Error('Not authorized to edit this template');
    }

    // Merge updates
    if (input.name !== undefined) template.name = input.name;
    if (input.description !== undefined) template.description = input.description;
    if (input.category !== undefined) template.category = input.category;
    if (input.layout !== undefined) template.layout = input.layout;
    if (input.sections !== undefined) template.sections = input.sections;
    if (input.styling !== undefined) template.styling = input.styling;
    if (input.isPublic !== undefined) template.isPublic = input.isPublic;
    if (input.tags !== undefined) template.tags = input.tags;

    const updated = await this.repo.save(template);
    
    logger.info('📝 Template updated', {
      templateId,
      name: updated.name,
    });

    return updated;
  }

  // ===========================================================================
  // DELETE
  // ===========================================================================

  /**
   * Delete a template
   */
  async deleteTemplate(
    templateId: string,
    workspaceId: string,
    userId: string
  ): Promise<boolean> {
    const template = await this.repo.findOne({
      where: { id: templateId },
    });

    if (!template) {
      return false;
    }

    if (!template.canEdit(userId, workspaceId)) {
      throw new Error('Not authorized to delete this template');
    }

    await this.repo.remove(template);
    
    logger.info('🗑️ Template deleted', { templateId });
    
    return true;
  }

  // ===========================================================================
  // CLONE
  // ===========================================================================

  /**
   * Clone a template to a workspace
   */
  async cloneTemplate(
    templateId: string,
    targetWorkspaceId: string,
    userId: string
  ): Promise<ReportTemplate | null> {
    const source = await this.repo.findOne({
      where: { id: templateId },
    });

    if (!source) {
      return null;
    }

    // Check visibility
    if (!source.isVisibleTo(targetWorkspaceId)) {
      throw new Error('Template is not accessible');
    }

    const cloneData = source.clone(targetWorkspaceId, userId);
    const cloned = this.repo.create(cloneData);
    const saved = await this.repo.save(cloned);

    // Increment usage count of source
    await this.incrementUsageCount(templateId);

    logger.info('📋 Template cloned', {
      sourceId: templateId,
      clonedId: saved.id,
      targetWorkspaceId,
    });

    return saved;
  }

  // ===========================================================================
  // USAGE TRACKING
  // ===========================================================================

  /**
   * Increment usage count when template is used
   */
  async incrementUsageCount(templateId: string): Promise<void> {
    await this.repo.increment({ id: templateId }, 'usageCount', 1);
  }

  /**
   * Get most used templates in a workspace
   */
  async getMostUsed(workspaceId: string, limit = 5): Promise<ReportTemplate[]> {
    return this.repo.find({
      where: { workspaceId },
      order: { usageCount: 'DESC' },
      take: limit,
    });
  }

  // ===========================================================================
  // STATS
  // ===========================================================================

  /**
   * Get template stats for a workspace
   */
  async getWorkspaceStats(workspaceId: string): Promise<{
    totalTemplates: number;
    byCategory: Record<string, number>;
    publicCount: number;
  }> {
    const templates = await this.repo.find({
      where: { workspaceId },
      select: ['category', 'isPublic'],
    });

    const byCategory: Record<string, number> = {};
    let publicCount = 0;

    for (const t of templates) {
      byCategory[t.category] = (byCategory[t.category] || 0) + 1;
      if (t.isPublic) publicCount++;
    }

    return {
      totalTemplates: templates.length,
      byCategory,
      publicCount,
    };
  }
}

// =============================================================================
// SINGLETON EXPORT
// =============================================================================

export const templateMarketplaceService = new TemplateMarketplaceServiceImpl();
export { TemplateMarketplaceServiceImpl as TemplateMarketplaceService };
