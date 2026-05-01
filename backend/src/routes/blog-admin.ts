import { Router, Response, Request } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { superadminAuth } from '../middleware/superadmin';
import { CsrfService } from '../services/CsrfService';
import { logger } from '../config/logger';
import { BlogCategoryService } from '../services/BlogCategoryService';
import { BlogTagService } from '../services/BlogTagService';
import { BlogAuthorService } from '../services/BlogAuthorService';
import { BlogService } from '../services/BlogService';
import { UploadService, UploadType } from '../services/UploadService';
import {
  createCategorySchema,
  updateCategorySchema,
  createTagSchema,
  createAuthorSchema,
  updateAuthorSchema,
  createPostSchema,
  updatePostSchema,
} from '../schemas/blog';
import { ZodError } from 'zod';

const router = Router();

// CSRF protection for all blog admin mutations (skip for multipart upload)
router.use((req, res, next) => {
  if (req.path === '/upload-image' && req.method === 'POST') {
    return next(); // Skip CSRF for file uploads — auth enforced via authenticate + superadminAuth
  }
  return CsrfService.protect()(req, res, next);
});

// All route handlers are added here by subsequent tasks (T018–T023, T053, T058–T060)

// ── Categories (B1) ──────────────────────────────────────────────────────
router.get('/categories', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const categories = await BlogCategoryService.list();
    res.json({ categories });
  } catch (e: any) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

router.post('/categories', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = createCategorySchema.parse(req.body);
    const category = await BlogCategoryService.create(body.name, body.description);
    res.status(201).json(category);
  } catch (e: any) {
    if (e instanceof ZodError) return res.status(400).json({ error: 'Validation error', details: e.errors });
    res.status(e.status || 500).json({ error: e.message });
  }
});

router.patch('/categories/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = updateCategorySchema.parse(req.body);
    const category = await BlogCategoryService.update(req.params.id, body);
    res.json(category);
  } catch (e: any) {
    if (e instanceof ZodError) return res.status(400).json({ error: 'Validation error', details: e.errors });
    res.status(e.status || 500).json({ error: e.message });
  }
});

router.delete('/categories/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const result = await BlogCategoryService.delete(req.params.id);
    res.json(result);
  } catch (e: any) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// ── Tags (B2) ──────────────────────────────────────────────────────────
router.get('/tags', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const tags = await BlogTagService.list();
    res.json({ tags });
  } catch (e: any) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

router.post('/tags', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = createTagSchema.parse(req.body);
    const tag = await BlogTagService.create(body.name);
    res.status(201).json(tag);
  } catch (e: any) {
    if (e instanceof ZodError) return res.status(400).json({ error: 'Validation error', details: e.errors });
    res.status(e.status || 500).json({ error: e.message });
  }
});

router.delete('/tags/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const result = await BlogTagService.delete(req.params.id);
    res.json(result);
  } catch (e: any) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// ── Authors (C) ────────────────────────────────────────────────────────
router.get('/authors', authenticate, superadminAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const authors = await BlogAuthorService.list();
    res.json({ authors });
  } catch (e: any) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

router.post('/authors', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = createAuthorSchema.parse(req.body);
    const author = await BlogAuthorService.create({
      name: body.name,
      bio: body.bio,
      avatarUrl: body.avatarUrl,
      xHandle: body.xHandle,
      linkedinUrl: body.linkedinUrl,
    });
    res.status(201).json(author);
  } catch (e: any) {
    if (e instanceof ZodError) return res.status(400).json({ error: 'Validation error', details: e.errors });
    res.status(e.status || 500).json({ error: e.message });
  }
});

router.patch('/authors/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = updateAuthorSchema.parse(req.body);
    const author = await BlogAuthorService.update(req.params.id, body);
    res.json(author);
  } catch (e: any) {
    if (e instanceof ZodError) return res.status(400).json({ error: 'Validation error', details: e.errors });
    res.status(e.status || 500).json({ error: e.message });
  }
});

router.delete('/authors/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const result = await BlogAuthorService.delete(req.params.id);
    res.json(result);
  } catch (e: any) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// ── Posts (T018–T022) ──────────────────────────────────────────────────────

// T018 – List posts
router.get('/posts', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const page = Math.max(1, parseInt((req.query['page'] as string) || '1', 10));
    const rawLimit = parseInt((req.query['limit'] as string) || '20', 10);
    const limit = Math.min(100, Math.max(1, rawLimit));
    const status = req.query['status'] as string | undefined;
    const search = req.query['search'] as string | undefined;
    const categoryId = req.query['categoryId'] as string | undefined;

    const result = await BlogService.listPosts({ page, limit, status, search, categoryId });

    res.json({
      posts: result.posts,
      total: result.total,
      page: result.page,
      limit,
      totalPages: result.totalPages,
    });
  } catch (e: any) {
    logger.error('GET /blog-admin/posts error', { error: e.message });
    res.status(e.status || e.statusCode || 500).json({ error: e.message });
  }
});

// T019 – Create post
router.post('/posts', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = createPostSchema.parse(req.body);
    const post = await BlogService.createPost(body);
    res.status(201).json(post);
  } catch (e: any) {
    if (e instanceof ZodError) return res.status(400).json({ error: 'Validation error', details: e.errors });
    logger.error('POST /blog-admin/posts error', { error: e.message });
    res.status(e.status || e.statusCode || 500).json({ error: e.message });
  }
});

// T020 – Get post by ID
router.get('/posts/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const post = await BlogService.getPost(req.params['id']);
    res.json(post);
  } catch (e: any) {
    if (e.statusCode === 404 || e.status === 404) {
      return res.status(404).json({ error: 'Not found' });
    }
    logger.error('GET /blog-admin/posts/:id error', { error: e.message });
    res.status(e.status || e.statusCode || 500).json({ error: e.message });
  }
});

// T021 – Update post
router.patch('/posts/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = updatePostSchema.parse(req.body);
    const post = await BlogService.updatePost(req.params['id'], body);
    res.json(post);
  } catch (e: any) {
    if (e instanceof ZodError) return res.status(400).json({ error: 'Validation error', details: e.errors });
    if (e.statusCode === 404 || e.status === 404) {
      return res.status(404).json({ error: 'Not found' });
    }
    logger.error('PATCH /blog-admin/posts/:id error', { error: e.message });
    res.status(e.status || e.statusCode || 500).json({ error: e.message });
  }
});

// T022 – Delete post
router.delete('/posts/:id', authenticate, superadminAuth, async (req: AuthRequest, res: Response) => {
  try {
    await BlogService.deletePost(req.params['id']);
    res.json({ success: true });
  } catch (e: any) {
    if (e.statusCode === 404 || e.status === 404) {
      return res.status(404).json({ error: 'Not found' });
    }
    logger.error('DELETE /blog-admin/posts/:id error', { error: e.message });
    res.status(e.status || e.statusCode || 500).json({ error: e.message });
  }
});

// ── Image upload (T023) ────────────────────────────────────────────────────

// T023 – Upload blog image
// CSRF exempt: multipart/form-data requests lose the X-CSRF-Token header
// in axios 1.x FormData handling. Auth is enforced via authenticate + superadminAuth.
router.post(
  '/upload-image',
  authenticate,
  superadminAuth,
  UploadService.createUploadMiddleware(UploadType.BLOG, 'image', 1),
  (req: Request, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'No image file provided' });
      }
      const info = UploadService.getFileInfo(file, UploadType.BLOG);
      res.json({
        url: info.url,
        filename: info.filename,
        size: info.size,
        mimeType: info.mimeType,
      });
    } catch (e: any) {
      logger.error('POST /blog-admin/upload-image error', { error: e.message });
      res.status(e.status || e.statusCode || 500).json({ error: e.message });
    }
  },
);

export { router as blogAdminRouter };
export default router;
