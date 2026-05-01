import { Router, Request, Response } from 'express';
import { AppDataSource } from '../config/database';
import { logger } from '../config/logger';
import { BlogPost } from '../models/BlogPost';
import { BlogSeoMeta } from '../models/BlogSeoMeta';
import { BlogAuthor } from '../models/BlogAuthor';
import { BlogCategory } from '../models/BlogCategory';
import { BlogTag } from '../models/BlogTag';
import { BlogPostTag } from '../models/BlogPostTag';
import { BlogSlugRedirect } from '../models/BlogSlugRedirect';

const router = Router();

/** Resolve a relative upload path to a full URL */
function resolveUploadUrl(path: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  const origin = process.env.BACKEND_URL || 'https://api.emotix.co';
  return `${origin}${path}`;
}

// Public routes - no authentication required

// ── T024: GET /posts/:slug ──────────────────────────────────────────────────
router.get('/posts/:slug', async (req: Request, res: Response) => {
  try {
    const { slug } = req.params;

    const postRepo = AppDataSource.getRepository(BlogPost);
    const seoMetaRepo = AppDataSource.getRepository(BlogSeoMeta);
    const postTagRepo = AppDataSource.getRepository(BlogPostTag);
    const tagRepo = AppDataSource.getRepository(BlogTag);
    const redirectRepo = AppDataSource.getRepository(BlogSlugRedirect);

    // Load post with author and category relations
    const post = await postRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.author', 'author')
      .leftJoinAndSelect('p.category', 'category')
      .where('p.slug = :slug', { slug })
      .andWhere('p.status = :status', { status: 'published' })
      .getOne();

    if (!post) {
      // Check slug redirect table
      const redirect = await redirectRepo.findOne({ where: { oldSlug: slug } });
      if (redirect) {
        return res.status(200).json({ redirect: `/blog/${redirect.newSlug}` });
      }
      return res.status(404).json({ error: 'Not found' });
    }

    // Load SEO meta separately
    const seoMeta = await seoMetaRepo.findOne({ where: { postId: post.id } });

    // Load tags via blog_post_tags JOIN
    const postTags = await postTagRepo.find({ where: { postId: post.id } });
    let tags: { name: string; slug: string }[] = [];
    if (postTags.length > 0) {
      const tagIds = postTags.map((pt) => pt.tagId);
      const tagEntities = await tagRepo
        .createQueryBuilder('t')
        .whereInIds(tagIds)
        .getMany();
      tags = tagEntities.map((t) => ({ name: t.name, slug: t.slug }));
    }

    res.json({
      id: post.id,
      title: post.title,
      slug: post.slug,
      content: post.content,
      excerpt: post.excerpt,
      coverImageUrl: resolveUploadUrl(post.coverImageUrl),
      coverImageAlt: post.coverImageAlt,
      status: post.status,
      publishedAt: post.publishedAt ? post.publishedAt.toISOString() : null,
      wordCount: post.wordCount,
      readingTimeMinutes: post.readingTimeMinutes,
      author: post.author
        ? {
            name: post.author.name,
            slug: post.author.slug,
            bio: post.author.bio,
            avatarUrl: resolveUploadUrl(post.author.avatarUrl),
            xHandle: post.author.xHandle,
            linkedinUrl: post.author.linkedinUrl,
          }
        : null,
      category: post.category
        ? { name: post.category.name, slug: post.category.slug }
        : null,
      tags,
      seoMeta: seoMeta
        ? {
            metaTitle: seoMeta.metaTitle,
            metaDescription: seoMeta.metaDescription,
            focusKeyphrase: seoMeta.focusKeyphrase,
            canonicalUrl: seoMeta.canonicalUrl,
            robotsDirective: seoMeta.robotsDirective,
            ogTitle: seoMeta.ogTitle,
            ogDescription: seoMeta.ogDescription,
            ogImageUrl: resolveUploadUrl(seoMeta.ogImageUrl),
            seoScore: seoMeta.seoScore,
            aeoScore: seoMeta.aeoScore,
            conciseAnswer: seoMeta.conciseAnswer,
            aiSummary: seoMeta.aiSummary,
            primaryQuestion: seoMeta.primaryQuestion,
            faqEntries: seoMeta.faqEntries ?? [],
          }
        : null,
    });
  } catch (e: any) {
    logger.error('GET /blog/posts/:slug error', { error: e.message });
    res.status(e.status || 500).json({ error: e.message });
  }
});

// ── T025: GET /posts ────────────────────────────────────────────────────────
router.get('/posts', async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt((req.query['page'] as string) || '1', 10));
    const rawLimit = parseInt((req.query['limit'] as string) || '12', 10);
    const limit = Math.min(50, Math.max(1, rawLimit));
    const categorySlug = req.query['categorySlug'] as string | undefined;
    const tagSlug = req.query['tagSlug'] as string | undefined;
    const skip = (page - 1) * limit;

    const postRepo = AppDataSource.getRepository(BlogPost);

    const qb = postRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.author', 'author')
      .leftJoinAndSelect('p.category', 'category')
      .where('p.status = :status', { status: 'published' })
      .orderBy('p.publishedAt', 'DESC')
      .skip(skip)
      .take(limit);

    if (categorySlug) {
      // Filter on the already-joined 'category' alias to avoid duplicate JOIN
      qb.andWhere('category.slug = :categorySlug', { categorySlug });
    }

    if (tagSlug) {
      qb.innerJoin(
        'blog_post_tags',
        'bpt',
        'bpt."postId" = p.id',
      ).innerJoin(
        'blog_tags',
        'bt',
        'bt.id = bpt."tagId" AND bt.slug = :tagSlug',
        { tagSlug },
      );
    }

    const [rawPosts, total] = await qb.getManyAndCount();

    const posts = rawPosts.map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      excerpt: p.excerpt,
      coverImageUrl: resolveUploadUrl(p.coverImageUrl),
      coverImageAlt: p.coverImageAlt,
      publishedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
      readingTimeMinutes: p.readingTimeMinutes,
      category: p.category ? { name: p.category.name, slug: p.category.slug } : null,
      author: p.author ? { name: p.author.name, avatarUrl: resolveUploadUrl(p.author.avatarUrl) } : null,
    }));

    res.json({
      posts,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (e: any) {
    logger.error('GET /blog/posts error', { error: e.message });
    res.status(e.status || 500).json({ error: e.message });
  }
});

// ── T068: GET /sitemap ──────────────────────────────────────────────────────
router.get('/sitemap', async (_req: Request, res: Response) => {
  try {
    const postRepo = AppDataSource.getRepository(BlogPost);

    const posts = await postRepo
      .createQueryBuilder('p')
      .select(['p.id', 'p.slug', 'p.updatedAt', 'p.publishedAt'])
      .where('p.status = :status', { status: 'published' })
      .orderBy('p.publishedAt', 'DESC')
      .getMany();

    const result = posts.map((p) => ({
      slug: p.slug,
      updatedAt: p.updatedAt.toISOString(),
      publishedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
    }));

    res.json(result);
  } catch (e: any) {
    logger.error('GET /blog/sitemap error', { error: e.message });
    res.status(500).json({ error: e.message });
  }
});

// ── T069: GET /rss.xml ──────────────────────────────────────────────────────
router.get('/rss.xml', async (_req: Request, res: Response) => {
  try {
    const postRepo = AppDataSource.getRepository(BlogPost);
    const seoMetaRepo = AppDataSource.getRepository(BlogSeoMeta);

    const posts = await postRepo
      .createQueryBuilder('p')
      .where('p.status = :status', { status: 'published' })
      .orderBy('p.publishedAt', 'DESC')
      .take(20)
      .getMany();

    const baseUrl = 'https://emotix.co';

    const items = await Promise.all(
      posts.map(async (p) => {
        const seoMeta = await seoMetaRepo.findOne({ where: { postId: p.id } });
        const description = seoMeta?.metaDescription || p.excerpt || '';
        const pubDate = p.publishedAt ? p.publishedAt.toUTCString() : new Date().toUTCString();
        const link = `${baseUrl}/blog/${p.slug}`;

        return [
          '    <item>',
          `      <title><![CDATA[${p.title}]]></title>`,
          `      <link>${link}</link>`,
          `      <description><![CDATA[${description}]]></description>`,
          `      <pubDate>${pubDate}</pubDate>`,
          `      <guid isPermaLink="true">${link}</guid>`,
          '    </item>',
        ].join('\n');
      }),
    );

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
      '  <channel>',
      '    <title>Emotix Blog</title>',
      `    <link>${baseUrl}/blog</link>`,
      '    <description>AI agents for startup founders</description>',
      '    <language>en-us</language>',
      `    <atom:link href="${baseUrl}/blog/rss.xml" rel="self" type="application/rss+xml"/>`,
      ...items,
      '  </channel>',
      '</rss>',
    ].join('\n');

    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
    res.status(200).send(xml);
  } catch (e: any) {
    logger.error('GET /blog/rss.xml error', { error: e.message });
    res.status(500).json({ error: e.message });
  }
});

export default router;
