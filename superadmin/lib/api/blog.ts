import { apiClient } from './client';

// Types
export interface PostListItem {
  id: string;
  title: string;
  slug: string;
  status: 'draft' | 'scheduled' | 'published' | 'archived';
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

export interface SeoMeta {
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

// Input type for seoMeta in create/update payloads — seoScore and aeoScore are computed server-side
export type SeoMetaInput = Partial<Omit<SeoMeta, 'seoScore' | 'aeoScore'>>;

export interface BlogPostFull {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string | null;
  coverImageUrl: string | null;
  coverImageAlt: string | null;
  status: 'draft' | 'scheduled' | 'published' | 'archived';
  publishedAt: string | null;
  scheduledAt: string | null;
  authorId: string | null;
  categoryId: string | null;
  wordCount: number;
  readingTimeMinutes: number;
  tags: { id: string; name: string; slug: string }[];
  seoMeta: SeoMeta;
  createdAt: string;
  updatedAt: string;
}

export interface BlogCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  postCount: number;
}

export interface BlogTag {
  id: string;
  name: string;
  slug: string;
  postCount: number;
}

export interface BlogAuthor {
  id: string;
  name: string;
  slug: string;
  bio: string | null;
  avatarUrl: string | null;
  xHandle: string | null;
  linkedinUrl: string | null;
}

// Post API
export const blogApi = {
  // Posts
  listPosts: (params?: { page?: number; limit?: number; status?: string; search?: string; categoryId?: string }) =>
    apiClient.get('/superadmin/blog/posts', { params }).then(r => r.data as { posts: PostListItem[]; total: number; page: number; totalPages: number }),

  getPost: (id: string) =>
    apiClient.get(`/superadmin/blog/posts/${id}`).then(r => r.data as BlogPostFull),

  createPost: (data: Partial<Omit<BlogPostFull, 'seoMeta'>> & { title: string; tagIds?: string[]; seoMeta?: SeoMetaInput }) =>
    apiClient.post('/superadmin/blog/posts', data).then(r => r.data as BlogPostFull),

  updatePost: (id: string, data: Partial<Omit<BlogPostFull, 'seoMeta'>> & { tagIds?: string[]; seoMeta?: SeoMetaInput }) =>
    apiClient.patch(`/superadmin/blog/posts/${id}`, data).then(r => r.data as BlogPostFull),

  deletePost: (id: string) =>
    apiClient.delete(`/superadmin/blog/posts/${id}`).then(r => r.data as { success: boolean }),

  uploadImage: (file: File) => {
    const formData = new FormData();
    formData.append('image', file);
    return apiClient.post('/superadmin/blog/upload-image', formData, {
      headers: { 'Content-Type': undefined },
    }).then(r => r.data as { url: string; filename: string; size: number; mimeType: string });
  },

  // Categories
  listCategories: () =>
    apiClient.get('/superadmin/blog/categories').then(r => r.data.categories as BlogCategory[]),

  createCategory: (data: { name: string; description?: string }) =>
    apiClient.post('/superadmin/blog/categories', data).then(r => r.data as BlogCategory),

  updateCategory: (id: string, data: { name?: string; description?: string }) =>
    apiClient.patch(`/superadmin/blog/categories/${id}`, data).then(r => r.data as BlogCategory),

  deleteCategory: (id: string) =>
    apiClient.delete(`/superadmin/blog/categories/${id}`).then(r => r.data as { success: boolean; postsReassigned: number }),

  // Tags
  listTags: () =>
    apiClient.get('/superadmin/blog/tags').then(r => r.data.tags as BlogTag[]),

  createTag: (data: { name: string }) =>
    apiClient.post('/superadmin/blog/tags', data).then(r => r.data as BlogTag),

  deleteTag: (id: string) =>
    apiClient.delete(`/superadmin/blog/tags/${id}`).then(r => r.data as { success: boolean }),

  // Authors
  listAuthors: () =>
    apiClient.get('/superadmin/blog/authors').then(r => r.data.authors as BlogAuthor[]),

  createAuthor: (data: Partial<BlogAuthor> & { name: string }) =>
    apiClient.post('/superadmin/blog/authors', data).then(r => r.data as BlogAuthor),

  updateAuthor: (id: string, data: Partial<BlogAuthor>) =>
    apiClient.patch(`/superadmin/blog/authors/${id}`, data).then(r => r.data as BlogAuthor),

  deleteAuthor: (id: string) =>
    apiClient.delete(`/superadmin/blog/authors/${id}`).then(r => r.data as { success: boolean; postsUpdated: number }),
};
