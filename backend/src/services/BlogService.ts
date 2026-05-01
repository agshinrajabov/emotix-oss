/**
 * BlogService
 *
 * Main service for blog post CRUD operations.
 * Handles slug generation, content sanitization, SEO scoring, tag management,
 * slug redirect chains, and cache revalidation webhooks.
 */

import { In } from 'typeorm';
import axios from 'axios';

import { AppDataSource } from '../config/database';
import { logger } from '../config/logger';

import { BlogPost } from '../models/BlogPost';
import { BlogSeoMeta } from '../models/BlogSeoMeta';
import { BlogTag } from '../models/BlogTag';
import { BlogPostTag } from '../models/BlogPostTag';
import { BlogSlugRedirect } from '../models/BlogSlugRedirect';
import { BlogAuthor } from '../models/BlogAuthor';
import { BlogCategory } from '../models/BlogCategory';

import { BlogSeoAnalyzer } from './BlogSeoAnalyzer';
import type { CreatePostDto, UpdatePostDto } from '../schemas/blog';

/** Resolve a relative upload path to a full URL using BACKEND_URL */
function resolveUploadUrl(path: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  const origin = process.env.BACKEND_URL || 'https://api.emotix.co';
  return `${origin}${path}`;
}

// ---------------------------------------------------------------------------
// Output shape types (matching API contracts)
// ---------------------------------------------------------------------------

export interface BlogTagShape {
  id: string;
  name: string;
  slug: string;
}

export interface SeoMetaShape {
  metaTitle: string | null;
  metaDescription: string | null;
  focusKeyphrase: string | null;
  canonicalUrl: string | null;
  robotsDirective: string;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImageUrl: string | null;
  seoScore: number;
  aeoScore: number;
  conciseAnswer: string | null;
  aiSummary: string | null;
  primaryQuestion: string | null;
  faqEntries: { question: string; answer: string }[];
}

export interface BlogPostFull {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string | null;
  coverImageUrl: string | null;
  coverImageAlt: string | null;
  status: string;
  publishedAt: string | null;
  scheduledAt: string | null;
  authorId: string | null;
  categoryId: string | null;
  wordCount: number;
  readingTimeMinutes: number;
  tags: BlogTagShape[];
  seoMeta: SeoMetaShape;
  createdAt: string;
  updatedAt: string;
}

export interface PostListItem {
  id: string;
  title: string;
  slug: string;
  status: string;
  category: { id: string; name: string } | null;
  author: { id: string; name: string } | null;
  wordCount: number;
  readingTimeMinutes: number;
  publishedAt: string | null;
  scheduledAt: string | null;
  seoScore: number;
  aeoScore: number;
  createdAt: string;
  updatedAt: string;
}

/** The "Uncategorized" category UUID — seeded by migration. */
const UNCATEGORIZED_CATEGORY_ID = '00000000-0000-0000-0000-000000000001';

// ---------------------------------------------------------------------------
// BlogService
// ---------------------------------------------------------------------------

export class BlogService {
  // -------------------------------------------------------------------------
  // Slug helpers
  // -------------------------------------------------------------------------

  /**
   * Generate a URL-safe slug from a title.
   * Lowercases, replaces non-alphanumeric characters with hyphens,
   * collapses multiple hyphens, trims leading/trailing hyphens, and
   * caps at 200 characters.
   */
  static generateSlug(title: string): string {
    return title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 200);
  }

  /**
   * Ensure the given slug is unique within blog_posts.
   * If a collision is found, appends -2, -3, … until a free slot is found.
   * When `excludeId` is provided that post is excluded from the uniqueness check
   * (used during updates so the post doesn't conflict with its own current slug).
   */
  static async ensureUniqueSlug(baseSlug: string, excludeId?: string): Promise<string> {
    const repo = AppDataSource.getRepository(BlogPost);
    let candidate = baseSlug;
    let counter = 2;

    while (true) {
      const query = repo.createQueryBuilder('p').where('p.slug = :slug', { slug: candidate });
      if (excludeId) {
        query.andWhere('p.id != :id', { id: excludeId });
      }
      const existing = await query.getOne();
      if (!existing) return candidate;
      candidate = `${baseSlug}-${counter}`;
      counter++;
    }
  }

  // -------------------------------------------------------------------------
  // Content helpers
  // -------------------------------------------------------------------------

  /**
   * Strip all HTML tags from a string and return plain text.
   */
  static stripHtml(html: string): string {
    return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  }

  /**
   * Sanitize HTML content to an allowlist of safe tags and attributes.
   *
   * Allowed tags: h2, h3, h4, p, strong, em, blockquote, ul, ol, li,
   *               code, pre, hr, br, a, img
   *
   * Allowed attributes:
   *   a   → href, title, target, rel
   *   img → src, alt, width, height
   *   All other tags → no attributes
   *
   * Also forces rel="noopener noreferrer" on a[target="_blank"].
   */
  static sanitizeContent(html: string): string {
    const ALLOWED_TAGS = new Set([
      'h2', 'h3', 'h4', 'p', 'strong', 'em', 'blockquote',
      'ul', 'ol', 'li', 'code', 'pre', 'hr', 'br', 'a', 'img',
    ]);

    // Allowed attributes per tag
    const ALLOWED_ATTRS: Record<string, Set<string>> = {
      a: new Set(['href', 'title', 'target', 'rel']),
      img: new Set(['src', 'alt', 'width', 'height']),
    };

    // Strip all tags that are not in the allowlist (self-closing and paired)
    let sanitized = html;

    // Replace disallowed tags with their inner content (or nothing for void tags)
    sanitized = sanitized.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)[^>]*>/g, (match, tagName: string) => {
      const lower = tagName.toLowerCase();
      if (!ALLOWED_TAGS.has(lower)) {
        // Void elements that we strip entirely
        const voidTags = new Set(['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'select', 'textarea', 'noscript', 'link', 'meta']);
        if (voidTags.has(lower)) return '';
        // For non-void disallowed tags, remove the tag but keep inner content
        return '';
      }
      return match;
    });

    // Strip disallowed attributes from allowed tags
    sanitized = sanitized.replace(/<([a-zA-Z][a-zA-Z0-9]*)((?:\s[^>]*)?)\s*\/?>/g, (match, tagName: string, attrsStr: string) => {
      const lower = tagName.toLowerCase();
      if (!ALLOWED_TAGS.has(lower)) return match; // Already handled above

      const allowedForTag = ALLOWED_ATTRS[lower];
      if (!allowedForTag) {
        // Tag is allowed but accepts no attributes — strip all attrs
        return `<${lower}>`;
      }

      // Parse and filter attributes
      const attrPairs: string[] = [];
      const attrRe = /(\w[\w-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/g;
      let attrMatch: RegExpExecArray | null;
      const collectedAttrs: Record<string, string> = {};

      while ((attrMatch = attrRe.exec(attrsStr)) !== null) {
        const name = attrMatch[1].toLowerCase();
        const value = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
        if (allowedForTag.has(name)) {
          collectedAttrs[name] = value;
        }
      }

      // Force rel="noopener noreferrer" on a[target="_blank"]
      if (lower === 'a' && collectedAttrs['target'] === '_blank') {
        collectedAttrs['rel'] = 'noopener noreferrer';
      }

      for (const [k, v] of Object.entries(collectedAttrs)) {
        attrPairs.push(`${k}="${v}"`);
      }

      const attrsOut = attrPairs.length > 0 ? ' ' + attrPairs.join(' ') : '';
      // Preserve self-closing for img
      if (lower === 'img') return `<${lower}${attrsOut}>`;
      return `<${lower}${attrsOut}>`;
    });

    return sanitized;
  }

  /**
   * Count words in an HTML string by stripping tags first.
   */
  static computeWordCount(html: string): number {
    const plain = BlogService.stripHtml(html);
    return plain.split(/\s+/).filter((w) => w.length > 0).length;
  }

  /**
   * Compute reading time in minutes (ceil, minimum 1).
   * Assumes 200 words per minute reading speed.
   */
  static computeReadingTime(wordCount: number): number {
    return Math.max(1, Math.ceil(wordCount / 200));
  }

  // -------------------------------------------------------------------------
  // Shape builders
  // -------------------------------------------------------------------------

  /** Map a loaded BlogSeoMeta entity to the API response shape. */
  private static buildSeoMetaShape(seoMeta: BlogSeoMeta): SeoMetaShape {
    return {
      metaTitle: seoMeta.metaTitle,
      metaDescription: seoMeta.metaDescription,
      focusKeyphrase: seoMeta.focusKeyphrase,
      canonicalUrl: seoMeta.canonicalUrl,
      robotsDirective: seoMeta.robotsDirective,
      ogTitle: seoMeta.ogTitle,
      ogDescription: seoMeta.ogDescription,
      ogImageUrl: seoMeta.ogImageUrl,
      seoScore: seoMeta.seoScore,
      aeoScore: seoMeta.aeoScore,
      conciseAnswer: seoMeta.conciseAnswer,
      aiSummary: seoMeta.aiSummary,
      primaryQuestion: seoMeta.primaryQuestion,
      faqEntries: seoMeta.faqEntries ?? [],
    };
  }

  /** Map a loaded BlogPost (with relations) to the BlogPostFull response shape. */
  private static buildPostFull(
    post: BlogPost,
    seoMeta: BlogSeoMeta,
    tags: BlogTagShape[],
  ): BlogPostFull {
    return {
      id: post.id,
      title: post.title,
      slug: post.slug,
      content: post.content,
      excerpt: post.excerpt,
      coverImageUrl: resolveUploadUrl(post.coverImageUrl),
      coverImageAlt: post.coverImageAlt,
      status: post.status,
      publishedAt: post.publishedAt ? post.publishedAt.toISOString() : null,
      scheduledAt: post.scheduledAt ? post.scheduledAt.toISOString() : null,
      authorId: post.authorId,
      categoryId: post.categoryId,
      wordCount: post.wordCount,
      readingTimeMinutes: post.readingTimeMinutes,
      tags,
      seoMeta: BlogService.buildSeoMetaShape(seoMeta),
      createdAt: post.createdAt.toISOString(),
      updatedAt: post.updatedAt.toISOString(),
    };
  }

  /** Load tags for a given post id. */
  private static async loadTagsForPost(postId: string): Promise<BlogTagShape[]> {
    const postTagRepo = AppDataSource.getRepository(BlogPostTag);
    const tagRepo = AppDataSource.getRepository(BlogTag);

    const postTags = await postTagRepo.find({ where: { postId } });
    if (postTags.length === 0) return [];

    const tagIds = postTags.map((pt) => pt.tagId);
    const tags = await tagRepo.find({ where: { id: In(tagIds) } });

    return tags.map((t) => ({ id: t.id, name: t.name, slug: t.slug }));
  }

  // -------------------------------------------------------------------------
  // SEO meta helpers
  // -------------------------------------------------------------------------

  /**
   * Run the SEO analyzer and compute scores for a post + its meta input.
   * Returns { seoScore, aeoScore }.
   */
  private static computeScores(
    post: Pick<BlogPost, 'title' | 'content' | 'slug'>,
    seoMetaInput: NonNullable<CreatePostDto['seoMeta']>,
  ): { seoScore: number; aeoScore: number } {
    const result = BlogSeoAnalyzer.analyze({
      title: post.title,
      content: post.content,
      slug: post.slug,
      metaDescription: seoMetaInput.metaDescription ?? null,
      focusKeyphrase: seoMetaInput.focusKeyphrase ?? null,
      faqEntries: (seoMetaInput.faqEntries ?? []) as { question: string; answer: string }[],
      conciseAnswer: seoMetaInput.conciseAnswer ?? null,
      aiSummary: seoMetaInput.aiSummary ?? null,
      primaryQuestion: seoMetaInput.primaryQuestion ?? null,
    });
    return { seoScore: result.seoScore, aeoScore: result.aeoScore };
  }

  // -------------------------------------------------------------------------
  // CRUD operations
  // -------------------------------------------------------------------------

  /**
   * Create a new blog post (always as 'draft').
   * Generates slug, sanitizes content, computes word count, creates seoMeta,
   * and upserts tag associations.
   */
  static async createPost(data: CreatePostDto): Promise<BlogPostFull> {
    const postRepo = AppDataSource.getRepository(BlogPost);
    const seoMetaRepo = AppDataSource.getRepository(BlogSeoMeta);
    const postTagRepo = AppDataSource.getRepository(BlogPostTag);

    // 1. Generate and deduplicate slug
    const baseSlug = BlogService.generateSlug(data.title);
    const slug = await BlogService.ensureUniqueSlug(baseSlug);

    // 2. Sanitize content
    const rawContent = data.content ?? '';
    const sanitizedContent = BlogService.sanitizeContent(rawContent);

    // 3. Compute metrics
    const wordCount = BlogService.computeWordCount(sanitizedContent);
    const readingTimeMinutes = BlogService.computeReadingTime(wordCount);

    // 4. Create post
    const post = postRepo.create({
      title: data.title,
      slug,
      content: sanitizedContent,
      excerpt: data.excerpt ?? null,
      coverImageUrl: data.coverImageUrl ?? null,
      coverImageAlt: data.coverImageAlt ?? null,
      status: 'draft',
      authorId: data.authorId ?? null,
      categoryId: data.categoryId ?? UNCATEGORIZED_CATEGORY_ID,
      wordCount,
      readingTimeMinutes,
    });
    await postRepo.save(post);

    // 5. Create seoMeta with initial SEO analysis
    const seoInput = data.seoMeta ?? {};
    const { seoScore, aeoScore } = BlogService.computeScores(post, seoInput);

    const seoMeta = seoMetaRepo.create({
      postId: post.id,
      metaTitle: seoInput.metaTitle ?? null,
      metaDescription: seoInput.metaDescription ?? null,
      focusKeyphrase: seoInput.focusKeyphrase ?? null,
      canonicalUrl: seoInput.canonicalUrl ?? null,
      robotsDirective: seoInput.robotsDirective ?? 'index,follow',
      ogTitle: seoInput.ogTitle ?? null,
      ogDescription: seoInput.ogDescription ?? null,
      ogImageUrl: seoInput.ogImageUrl ?? null,
      conciseAnswer: seoInput.conciseAnswer ? BlogService.stripHtml(seoInput.conciseAnswer) : null,
      aiSummary: seoInput.aiSummary ?? null,
      primaryQuestion: seoInput.primaryQuestion ?? null,
      faqEntries: (seoInput.faqEntries ?? []) as { question: string; answer: string }[],
      seoScore,
      aeoScore,
    });
    await seoMetaRepo.save(seoMeta);

    // 6. Handle tag associations
    if (data.tagIds && data.tagIds.length > 0) {
      const postTags = data.tagIds.map((tagId) => postTagRepo.create({ postId: post.id, tagId }));
      await postTagRepo.save(postTags);
    }

    // 7. Build and return response (no revalidate — posts are always created as draft)
    const tags = await BlogService.loadTagsForPost(post.id);
    return BlogService.buildPostFull(post, seoMeta, tags);
  }

  /**
   * Update an existing blog post.
   * Handles slug changes (with redirect chain management), status transitions,
   * tag replacement, and SEO score recalculation.
   */
  static async updatePost(id: string, data: UpdatePostDto): Promise<BlogPostFull> {
    const postRepo = AppDataSource.getRepository(BlogPost);
    const seoMetaRepo = AppDataSource.getRepository(BlogSeoMeta);
    const postTagRepo = AppDataSource.getRepository(BlogPostTag);
    const redirectRepo = AppDataSource.getRepository(BlogSlugRedirect);

    // 1. Load existing post
    const post = await postRepo.findOne({ where: { id } });
    if (!post) {
      const err = new Error('Post not found');
      (err as any).statusCode = 404;
      throw err;
    }

    const previousStatus = post.status;
    const previousSlug = post.slug;
    const wasPublished = previousStatus === 'published';

    // 2. Handle slug change
    if (data.slug && data.slug !== previousSlug) {
      const newSlug = await BlogService.ensureUniqueSlug(data.slug, id);
      post.slug = newSlug;

      if (wasPublished) {
        // Collapse redirect chains:
        // a) Any existing redirect that points TO the old slug → update to point to new slug
        await redirectRepo
          .createQueryBuilder()
          .update(BlogSlugRedirect)
          .set({ newSlug })
          .where('newSlug = :oldSlug', { oldSlug: previousSlug })
          .execute();

        // b) Insert new redirect: old slug → new slug
        //    (upsert: if an existing row has oldSlug = previousSlug, update it)
        const existingRedirect = await redirectRepo.findOne({ where: { oldSlug: previousSlug } });
        if (existingRedirect) {
          existingRedirect.newSlug = newSlug;
          await redirectRepo.save(existingRedirect);
        } else {
          const redirect = redirectRepo.create({ oldSlug: previousSlug, newSlug });
          await redirectRepo.save(redirect);
        }
      }
    }

    // 3. Apply scalar field updates
    if (data.title !== undefined) post.title = data.title;
    if (data.excerpt !== undefined) post.excerpt = data.excerpt ?? null;
    if (data.coverImageUrl !== undefined) post.coverImageUrl = data.coverImageUrl ?? null;
    if (data.coverImageAlt !== undefined) post.coverImageAlt = data.coverImageAlt ?? null;
    if (data.authorId !== undefined) post.authorId = data.authorId ?? null;
    if (data.categoryId !== undefined) {
      post.categoryId = data.categoryId ?? UNCATEGORIZED_CATEGORY_ID;
    }
    if (data.scheduledAt !== undefined) {
      post.scheduledAt = data.scheduledAt ? new Date(data.scheduledAt) : null;
    }

    // 4. Sanitize and recompute metrics if content changed
    if (data.content !== undefined) {
      post.content = BlogService.sanitizeContent(data.content);
      post.wordCount = BlogService.computeWordCount(post.content);
      post.readingTimeMinutes = BlogService.computeReadingTime(post.wordCount);
    }

    // 5. Status transition (with Bull queue orchestration for scheduling)
    if (data.status !== undefined) {
      const currentStatus = post.status;

      // Cancel a pending Bull job when moving away from 'scheduled'
      if (currentStatus === 'scheduled' && data.status !== 'scheduled' && post.scheduledJobId) {
        const { blogSchedulerQueue } = await import('../queues/blogScheduler');
        const existingJob = await blogSchedulerQueue.getJob(post.scheduledJobId);
        if (existingJob) {
          await existingJob.remove();
          logger.info('Cancelled pending blog scheduler job due to status change', {
            postId: id,
            jobId: post.scheduledJobId,
            newStatus: data.status,
          });
        }
        post.scheduledJobId = null;
      }

      post.status = data.status;

      if (data.status === 'published' && post.publishedAt === null) {
        post.publishedAt = new Date();
      }

      // Enqueue a Bull delayed job when transitioning to 'scheduled'
      if (data.status === 'scheduled') {
        const targetDate = post.scheduledAt;
        if (!targetDate) {
          const err = new Error('scheduledAt is required when status is scheduled');
          (err as any).status = 400;
          throw err;
        }
        if (targetDate.getTime() <= Date.now()) {
          const err = new Error('scheduledAt must be in the future');
          (err as any).status = 400;
          throw err;
        }
        const { blogSchedulerQueue } = await import('../queues/blogScheduler');
        const delay = targetDate.getTime() - Date.now();
        const job = await blogSchedulerQueue.add(
          { postId: id },
          {
            delay,
            jobId: id, // At-most-one pending job per post
          },
        );
        post.scheduledJobId = String(job.id);
        logger.info('Blog post queued for scheduled publish', {
          postId: id,
          scheduledAt: targetDate.toISOString(),
          jobId: job.id,
          delayMs: delay,
        });
      }
    }

    await postRepo.save(post);

    // 6. Update tag associations
    if (data.tagIds !== undefined) {
      await postTagRepo.delete({ postId: id });
      if (data.tagIds.length > 0) {
        const postTags = data.tagIds.map((tagId) => postTagRepo.create({ postId: id, tagId }));
        await postTagRepo.save(postTags);
      }
    }

    // 7. Update / create seoMeta and re-run analyzer
    let seoMeta = await seoMetaRepo.findOne({ where: { postId: id } });
    const seoInput = data.seoMeta ?? {};

    if (seoMeta) {
      if (seoInput.metaTitle !== undefined) seoMeta.metaTitle = seoInput.metaTitle ?? null;
      if (seoInput.metaDescription !== undefined) seoMeta.metaDescription = seoInput.metaDescription ?? null;
      if (seoInput.focusKeyphrase !== undefined) seoMeta.focusKeyphrase = seoInput.focusKeyphrase ?? null;
      if (seoInput.canonicalUrl !== undefined) seoMeta.canonicalUrl = seoInput.canonicalUrl ?? null;
      if (seoInput.robotsDirective !== undefined) seoMeta.robotsDirective = seoInput.robotsDirective ?? 'index,follow';
      if (seoInput.ogTitle !== undefined) seoMeta.ogTitle = seoInput.ogTitle ?? null;
      if (seoInput.ogDescription !== undefined) seoMeta.ogDescription = seoInput.ogDescription ?? null;
      if (seoInput.ogImageUrl !== undefined) seoMeta.ogImageUrl = seoInput.ogImageUrl ?? null;
      if (seoInput.conciseAnswer !== undefined) {
        seoMeta.conciseAnswer = seoInput.conciseAnswer
          ? BlogService.stripHtml(seoInput.conciseAnswer)
          : null;
      }
      if (seoInput.aiSummary !== undefined) seoMeta.aiSummary = seoInput.aiSummary ?? null;
      if (seoInput.primaryQuestion !== undefined) seoMeta.primaryQuestion = seoInput.primaryQuestion ?? null;
      if (seoInput.faqEntries !== undefined) seoMeta.faqEntries = (seoInput.faqEntries ?? []) as { question: string; answer: string }[];
    } else {
      // Defensive: create missing seoMeta
      seoMeta = seoMetaRepo.create({
        postId: id,
        metaTitle: seoInput.metaTitle ?? null,
        metaDescription: seoInput.metaDescription ?? null,
        focusKeyphrase: seoInput.focusKeyphrase ?? null,
        canonicalUrl: seoInput.canonicalUrl ?? null,
        robotsDirective: seoInput.robotsDirective ?? 'index,follow',
        ogTitle: seoInput.ogTitle ?? null,
        ogDescription: seoInput.ogDescription ?? null,
        ogImageUrl: seoInput.ogImageUrl ?? null,
        conciseAnswer: seoInput.conciseAnswer ? BlogService.stripHtml(seoInput.conciseAnswer) : null,
        aiSummary: seoInput.aiSummary ?? null,
        primaryQuestion: seoInput.primaryQuestion ?? null,
        faqEntries: (seoInput.faqEntries ?? []) as { question: string; answer: string }[],
        seoScore: 0,
        aeoScore: 0,
      });
    }

    const { seoScore, aeoScore } = BlogService.computeScores(post, {
      metaDescription: seoMeta.metaDescription ?? undefined,
      focusKeyphrase: seoMeta.focusKeyphrase ?? undefined,
      faqEntries: seoMeta.faqEntries,
      conciseAnswer: seoMeta.conciseAnswer ?? undefined,
      aiSummary: seoMeta.aiSummary ?? undefined,
      primaryQuestion: seoMeta.primaryQuestion ?? undefined,
    });
    seoMeta.seoScore = seoScore;
    seoMeta.aeoScore = aeoScore;
    await seoMetaRepo.save(seoMeta);

    // 8. Trigger revalidation on status changes affecting publication
    const newStatus = post.status;
    if (
      (previousStatus !== 'published' && newStatus === 'published') ||
      (previousStatus === 'published' && newStatus !== 'published')
    ) {
      const action = newStatus === 'published' ? 'publish' : 'unpublish';
      await BlogService.triggerRevalidate(post.slug, action);
    }

    // 9. Build and return response
    const tags = await BlogService.loadTagsForPost(id);
    return BlogService.buildPostFull(post, seoMeta, tags);
  }

  /**
   * Delete a blog post by ID.
   * Cascades to seoMeta and blog_post_tags.
   * Triggers cache revalidation if post was published.
   */
  static async deletePost(id: string): Promise<void> {
    const postRepo = AppDataSource.getRepository(BlogPost);

    const post = await postRepo.findOne({ where: { id } });
    if (!post) {
      const err = new Error('Post not found');
      (err as any).statusCode = 404;
      throw err;
    }

    const wasPublished = post.status === 'published';
    const slug = post.slug;

    await postRepo.remove(post);

    if (wasPublished) {
      await BlogService.triggerRevalidate(slug, 'delete');
    }
  }

  /**
   * Get a single blog post by ID with all relations.
   * Throws a 404 error if the post does not exist.
   */
  static async getPost(id: string): Promise<BlogPostFull> {
    const postRepo = AppDataSource.getRepository(BlogPost);
    const seoMetaRepo = AppDataSource.getRepository(BlogSeoMeta);

    const post = await postRepo.findOne({
      where: { id },
      relations: ['author', 'category'],
    });
    if (!post) {
      const err = new Error('Post not found');
      (err as any).statusCode = 404;
      throw err;
    }

    const seoMeta = await seoMetaRepo.findOne({ where: { postId: id } });
    if (!seoMeta) {
      // Should not happen — created in transaction with post — but handle gracefully
      const err = new Error('Post not found');
      (err as any).statusCode = 404;
      throw err;
    }

    const tags = await BlogService.loadTagsForPost(id);
    return BlogService.buildPostFull(post, seoMeta, tags);
  }

  /**
   * List blog posts with pagination, optional status/search/category filters.
   * Joins seoMeta to include seoScore and aeoScore in each list item.
   */
  static async listPosts(params: {
    page?: number;
    limit?: number;
    status?: string;
    search?: string;
    categoryId?: string;
  }): Promise<{ posts: PostListItem[]; total: number; page: number; totalPages: number }> {
    const postRepo = AppDataSource.getRepository(BlogPost);

    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(100, Math.max(1, params.limit ?? 20));
    const skip = (page - 1) * limit;

    const qb = postRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.author', 'author')
      .leftJoinAndSelect('p.category', 'category')
      .leftJoin('blog_seo_meta', 'seo', 'seo.postId = p.id')
      .addSelect(['seo.seoScore', 'seo.aeoScore'])
      .orderBy('p.createdAt', 'DESC')
      .skip(skip)
      .take(limit);

    if (params.status) {
      qb.andWhere('p.status = :status', { status: params.status });
    }
    if (params.search) {
      qb.andWhere('p.title ILIKE :search', { search: `%${params.search}%` });
    }
    if (params.categoryId) {
      qb.andWhere('p.categoryId = :categoryId', { categoryId: params.categoryId });
    }

    const [rawPosts, total] = await qb.getManyAndCount();

    // For seoScore/aeoScore we need a separate query since TypeORM
    // doesn't expose raw selected columns cleanly through getManyAndCount.
    // Fetch seoMeta for the returned posts in one query.
    const postIds = rawPosts.map((p) => p.id);
    let seoMetaMap: Record<string, { seoScore: number; aeoScore: number }> = {};

    if (postIds.length > 0) {
      const seoMetaRepo = AppDataSource.getRepository(BlogSeoMeta);
      const seoMetas = await seoMetaRepo.find({ where: { postId: In(postIds) } });
      for (const sm of seoMetas) {
        seoMetaMap[sm.postId] = { seoScore: sm.seoScore, aeoScore: sm.aeoScore };
      }
    }

    const posts: PostListItem[] = rawPosts.map((p) => {
      const scores = seoMetaMap[p.id] ?? { seoScore: 0, aeoScore: 0 };
      return {
        id: p.id,
        title: p.title,
        slug: p.slug,
        status: p.status,
        category: p.category ? { id: p.category.id, name: p.category.name } : null,
        author: p.author ? { id: p.author.id, name: p.author.name } : null,
        wordCount: p.wordCount,
        readingTimeMinutes: p.readingTimeMinutes,
        publishedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
        scheduledAt: p.scheduledAt ? p.scheduledAt.toISOString() : null,
        seoScore: scores.seoScore,
        aeoScore: scores.aeoScore,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      };
    });

    return {
      posts,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  // -------------------------------------------------------------------------
  // Scheduling
  // -------------------------------------------------------------------------

  /**
   * Schedule a blog post for future publication using a Bull delayed job.
   *
   * The job is keyed by postId so that calling this method again for the
   * same post (e.g. the user edits the scheduled date) replaces the
   * previously queued job — Bull uses `jobId` as a unique key per queue.
   *
   * @param postId   UUID of the post to schedule.
   * @param scheduledAt  Future date at which the post should be published.
   * @throws 400 if scheduledAt is not in the future.
   * @throws 404 if the post does not exist.
   */
  static async schedulePost(postId: string, scheduledAt: Date): Promise<BlogPostFull> {
    if (scheduledAt.getTime() <= Date.now()) {
      const err = new Error('scheduledAt must be in the future');
      (err as any).status = 400;
      throw err;
    }

    const postRepo = AppDataSource.getRepository(BlogPost);
    const post = await postRepo.findOne({ where: { id: postId } });
    if (!post) {
      const err = new Error('Post not found');
      (err as any).statusCode = 404;
      throw err;
    }

    const { blogSchedulerQueue } = await import('../queues/blogScheduler');

    const delay = scheduledAt.getTime() - Date.now();
    const job = await blogSchedulerQueue.add(
      { postId },
      {
        delay,
        jobId: postId, // Ensures at-most-one pending job per post
      },
    );

    post.scheduledJobId = String(job.id);
    post.scheduledAt = scheduledAt;
    post.status = 'scheduled';
    await postRepo.save(post);

    logger.info('Blog post scheduled', {
      postId,
      scheduledAt: scheduledAt.toISOString(),
      jobId: job.id,
      delayMs: delay,
    });

    const seoMetaRepo = AppDataSource.getRepository(BlogSeoMeta);
    const seoMeta = await seoMetaRepo.findOne({ where: { postId } });
    if (!seoMeta) {
      const err = new Error('Post not found');
      (err as any).statusCode = 404;
      throw err;
    }

    const tags = await BlogService.loadTagsForPost(postId);
    return BlogService.buildPostFull(post, seoMeta, tags);
  }

  /**
   * Cancel a pending scheduled publication for a blog post.
   *
   * Removes the Bull job from the queue (if it has not yet fired) and
   * resets the post back to 'draft' status.
   *
   * @param postId  UUID of the post whose schedule should be cancelled.
   * @throws 404 if the post does not exist.
   */
  static async cancelSchedule(postId: string): Promise<BlogPostFull> {
    const postRepo = AppDataSource.getRepository(BlogPost);
    const post = await postRepo.findOne({ where: { id: postId } });
    if (!post) {
      const err = new Error('Post not found');
      (err as any).statusCode = 404;
      throw err;
    }

    if (post.scheduledJobId) {
      const { blogSchedulerQueue } = await import('../queues/blogScheduler');
      const job = await blogSchedulerQueue.getJob(post.scheduledJobId);
      if (job) {
        await job.remove();
        logger.info('Blog scheduler job removed', {
          postId,
          jobId: post.scheduledJobId,
        });
      }
    }

    post.scheduledJobId = null;
    post.scheduledAt = null;
    post.status = 'draft';
    await postRepo.save(post);

    logger.info('Blog post schedule cancelled, reverted to draft', { postId });

    const seoMetaRepo = AppDataSource.getRepository(BlogSeoMeta);
    const seoMeta = await seoMetaRepo.findOne({ where: { postId } });
    if (!seoMeta) {
      const err = new Error('Post not found');
      (err as any).statusCode = 404;
      throw err;
    }

    const tags = await BlogService.loadTagsForPost(postId);
    return BlogService.buildPostFull(post, seoMeta, tags);
  }

  /**
   * Publish a previously scheduled post.
   *
   * Called by the Bull queue processor when the scheduled delay fires.
   * Safe to call if the post was manually published before the job fired —
   * the method is a no-op in that case (logs a warning and returns).
   *
   * @param postId  UUID of the post to publish.
   */
  static async publishScheduled(postId: string): Promise<void> {
    const postRepo = AppDataSource.getRepository(BlogPost);
    const post = await postRepo.findOne({ where: { id: postId } });

    if (!post || post.status !== 'scheduled') {
      logger.warn('publishScheduled: post not found or not in scheduled state — skipping', {
        postId,
        status: post?.status ?? 'not_found',
      });
      return;
    }

    post.status = 'published';
    post.publishedAt = post.scheduledAt ?? new Date();
    post.scheduledJobId = null;
    await postRepo.save(post);

    logger.info('Scheduled blog post published', {
      postId,
      slug: post.slug,
      publishedAt: post.publishedAt.toISOString(),
    });

    await BlogService.triggerRevalidate(post.slug, 'publish');
  }

  // -------------------------------------------------------------------------
  // Cache revalidation
  // -------------------------------------------------------------------------

  /**
   * Notify the Next.js landing page to revalidate cached pages after a
   * blog post is published, unpublished, deleted, or bulk-updated.
   *
   * Non-critical — errors are logged but never thrown.
   */
  static async triggerRevalidate(
    slug: string,
    action: 'publish' | 'unpublish' | 'delete' | 'bulk',
  ): Promise<void> {
    const webhookUrl = process.env['REVALIDATE_WEBHOOK_URL'];
    const secret = process.env['REVALIDATE_SECRET'];

    if (!webhookUrl) {
      logger.warn('REVALIDATE_WEBHOOK_URL not configured — skipping revalidate', { slug, action });
      return;
    }

    try {
      await axios.post(
        webhookUrl,
        { slug, action },
        {
          headers: {
            'x-webhook-secret': secret ?? '',
            'Content-Type': 'application/json',
          },
          timeout: 5000,
        },
      );
      logger.info('Cache revalidation triggered', { slug, action });
    } catch (err) {
      logger.error('Failed to trigger cache revalidation', { slug, action, err });
    }
  }
}
