import { z } from 'zod';

const slugSchema = z
  .string()
  .min(3)
  .max(200)
  .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens only');

const faqEntrySchema = z.object({
  question: z.string().min(1).max(255),
  answer: z.string().min(1).max(2000),
});

const seoMetaSchema = z
  .object({
    metaTitle: z.string().max(70).optional().nullable(),
    metaDescription: z.string().max(160).optional().nullable(),
    focusKeyphrase: z.string().max(100).optional().nullable(),
    canonicalUrl: z.string().url().optional().nullable().or(z.literal('')),
    robotsDirective: z
      .enum(['index,follow', 'noindex,follow', 'index,nofollow', 'noindex,nofollow'])
      .optional(),
    ogTitle: z.string().max(70).optional().nullable(),
    ogDescription: z.string().max(200).optional().nullable(),
    ogImageUrl: z.string().optional().nullable(),
    conciseAnswer: z.string().max(300).optional().nullable(),
    aiSummary: z.string().max(500).optional().nullable(),
    primaryQuestion: z.string().max(255).optional().nullable(),
    faqEntries: z.array(faqEntrySchema).max(10).optional().nullable(),
  })
  .optional();

export const createPostSchema = z.object({
  title: z.string().min(1).max(255),
  content: z.string().max(1_000_000).optional().default(''),
  excerpt: z.string().max(500).optional(),
  coverImageUrl: z.string().optional(),
  coverImageAlt: z.string().max(255).optional(),
  authorId: z.string().uuid().optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  tagIds: z.array(z.string().uuid()).max(20).optional(),
  seoMeta: seoMetaSchema,
});

export const updatePostSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  content: z.string().max(1_000_000).optional(),
  excerpt: z.string().max(500).optional().nullable(),
  coverImageUrl: z.string().optional().nullable(),
  coverImageAlt: z.string().max(255).optional().nullable(),
  slug: slugSchema.optional(),
  status: z.enum(['draft', 'scheduled', 'published', 'archived']).optional(),
  scheduledAt: z.string().datetime().optional().nullable(),
  authorId: z.string().uuid().optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  tagIds: z.array(z.string().uuid()).max(20).optional(),
  seoMeta: seoMetaSchema,
});

export const createCategorySchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(1000).optional(),
});

export const updateCategorySchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(1000).optional().nullable(),
});

export const createTagSchema = z.object({
  name: z.string().min(1).max(100),
});

export const createAuthorSchema = z.object({
  name: z.string().min(1).max(100),
  bio: z.string().max(300).optional(),
  avatarUrl: z.string().optional(),
  xHandle: z.string().max(100).optional(),
  linkedinUrl: z.string().url().optional().or(z.literal('')),
});

export const updateAuthorSchema = createAuthorSchema.partial();

// Inferred types
export type CreatePostDto = z.infer<typeof createPostSchema>;
export type UpdatePostDto = z.infer<typeof updatePostSchema>;
export type CreateCategoryDto = z.infer<typeof createCategorySchema>;
export type UpdateCategoryDto = z.infer<typeof updateCategorySchema>;
export type CreateTagDto = z.infer<typeof createTagSchema>;
export type CreateAuthorDto = z.infer<typeof createAuthorSchema>;
export type UpdateAuthorDto = z.infer<typeof updateAuthorSchema>;
