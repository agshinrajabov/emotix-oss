'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ArrowLeft, Upload, X, Clock, Save, Send, Archive, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { blogApi, BlogPostFull, BlogCategory, BlogTag, BlogAuthor } from '@/lib/api/blog';
import { resolveUploadUrl } from '@/lib/api/client';
import { TiptapEditor } from '@/components/blog/TiptapEditor';
import { SEOAnalysisPanel } from '@/components/blog/SEOAnalysisPanel';
import { AEOPanel } from '@/components/blog/AEOPanel';
import { SocialPreviewPanel } from '@/components/blog/SocialPreviewPanel';
import { PostStatusBadge } from '@/components/blog/PostStatusBadge';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { LoadingState } from '@/components/shared/LoadingState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim()
    .replace(/^-+|-+$/g, '');
}

interface FaqEntry {
  question: string;
  answer: string;
}

interface FormState {
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  coverImageUrl: string;
  coverImageAlt: string;
  categoryId: string;
  authorId: string;
  tagIds: string[];
  scheduledAt: string;
  // SEO
  metaTitle: string;
  metaDescription: string;
  focusKeyphrase: string;
  canonicalUrl: string;
  robotsDirective: string;
  // AEO
  conciseAnswer: string;
  aiSummary: string;
  primaryQuestion: string;
  faqEntries: FaqEntry[];
  // Social
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
}

function postToForm(post: BlogPostFull): FormState {
  return {
    title: post.title,
    slug: post.slug,
    content: post.content,
    excerpt: post.excerpt || '',
    coverImageUrl: post.coverImageUrl || '',
    coverImageAlt: post.coverImageAlt || '',
    categoryId: post.categoryId || '',
    authorId: post.authorId || '',
    tagIds: post.tags.map(t => t.id),
    scheduledAt: post.scheduledAt ? post.scheduledAt.slice(0, 16) : '',
    metaTitle: post.seoMeta?.metaTitle || '',
    metaDescription: post.seoMeta?.metaDescription || '',
    focusKeyphrase: post.seoMeta?.focusKeyphrase || '',
    canonicalUrl: post.seoMeta?.canonicalUrl || '',
    robotsDirective: post.seoMeta?.robotsDirective || 'index,follow',
    conciseAnswer: post.seoMeta?.conciseAnswer || '',
    aiSummary: post.seoMeta?.aiSummary || '',
    primaryQuestion: post.seoMeta?.primaryQuestion || '',
    faqEntries: post.seoMeta?.faqEntries || [],
    ogTitle: post.seoMeta?.ogTitle || '',
    ogDescription: post.seoMeta?.ogDescription || '',
    ogImageUrl: post.seoMeta?.ogImageUrl || '',
  };
}

function buildUpdatePayload(form: FormState, status?: BlogPostFull['status']) {
  return {
    title: form.title,
    slug: form.slug || slugify(form.title),
    content: form.content,
    excerpt: form.excerpt || null,
    coverImageUrl: form.coverImageUrl || null,
    coverImageAlt: form.coverImageAlt || null,
    categoryId: form.categoryId || null,
    authorId: form.authorId || null,
    tagIds: form.tagIds,
    ...(status ? { status } : {}),
    ...(form.scheduledAt ? { scheduledAt: new Date(form.scheduledAt).toISOString() } : {}),
    seoMeta: {
      metaTitle: form.metaTitle || null,
      metaDescription: form.metaDescription || null,
      focusKeyphrase: form.focusKeyphrase || null,
      canonicalUrl: form.canonicalUrl || null,
      robotsDirective: form.robotsDirective,
      ogTitle: form.ogTitle || null,
      ogDescription: form.ogDescription || null,
      ogImageUrl: form.ogImageUrl || null,
      conciseAnswer: form.conciseAnswer || null,
      aiSummary: form.aiSummary || null,
      primaryQuestion: form.primaryQuestion || null,
      faqEntries: form.faqEntries,
    },
  };
}

export default function EditPostPage() {
  const router = useRouter();
  const params = useParams();
  const postId = params.id as string;

  const [post, setPost] = useState<BlogPostFull | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState('content');
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [tags, setTags] = useState<BlogTag[]>([]);
  const [authors, setAuthors] = useState<BlogAuthor[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const autoSaveRef = useRef<ReturnType<typeof setInterval>>();
  const coverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const [postData, cats, tgs, auths] = await Promise.all([
          blogApi.getPost(postId),
          blogApi.listCategories(),
          blogApi.listTags(),
          blogApi.listAuthors(),
        ]);
        setPost(postData);
        setForm(postToForm(postData));
        setCategories(cats);
        setTags(tgs);
        setAuthors(auths);
      } catch {
        toast.error('Failed to load post');
        router.push('/blog');
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [postId, router]);

  // Auto-save for drafts every 30 seconds
  useEffect(() => {
    if (!form || !post || post.status !== 'draft') return;

    autoSaveRef.current = setInterval(async () => {
      try {
        await blogApi.updatePost(postId, buildUpdatePayload(form));
        setLastSaved(new Date());
      } catch {
        // Silent auto-save failure — don't interrupt user
      }
    }, 30_000);

    return () => clearInterval(autoSaveRef.current);
  }, [form, post, postId]);

  // Auto-generate slug from title when not manually edited
  useEffect(() => {
    if (!form || slugManuallyEdited) return;
    const generated = slugify(form.title);
    if (generated !== form.slug) {
      setForm(prev => prev ? { ...prev, slug: generated } : prev);
    }
  }, [form?.title, slugManuallyEdited]);

  const setField = useCallback(<K extends keyof FormState>(field: K, value: FormState[K]) => {
    setForm(prev => prev ? { ...prev, [field]: value } : prev);
  }, []);

  const handleSeoFieldChange = useCallback((field: string, value: string) => {
    setForm(prev => prev ? { ...prev, [field]: value } : prev);
  }, []);

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !form) return;
    try {
      const { url } = await blogApi.uploadImage(file);
      setField('coverImageUrl', url);
      toast.success('Cover image uploaded');
    } catch {
      toast.error('Cover image upload failed');
    }
  };

  const toggleTag = (tagId: string) => {
    if (!form) return;
    setForm(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        tagIds: prev.tagIds.includes(tagId)
          ? prev.tagIds.filter(id => id !== tagId)
          : [...prev.tagIds, tagId],
      };
    });
  };

  const save = async (status?: BlogPostFull['status']) => {
    if (!form) return;
    try {
      setSubmitting(true);
      const updated = await blogApi.updatePost(postId, buildUpdatePayload(form, status));
      setPost(updated);
      setForm(postToForm(updated));
      setLastSaved(new Date());
      const messages: Record<string, string> = {
        published: 'Post published',
        scheduled: 'Post scheduled',
        draft: 'Saved as draft',
        archived: 'Post archived',
      };
      toast.success(status ? (messages[status] || 'Saved') : 'Post saved');
    } catch {
      toast.error('Failed to save post');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    try {
      setDeleteLoading(true);
      await blogApi.deletePost(postId);
      toast.success('Post deleted');
      router.push('/blog');
    } catch {
      toast.error('Failed to delete post');
    } finally {
      setDeleteLoading(false);
    }
  };

  if (loading || !form || !post) {
    return (
      <div className="flex h-full items-center justify-center">
        <LoadingState variant="full-page" message="Loading post..." />
      </div>
    );
  }

  const isDraft = post.status === 'draft';
  const isPublished = post.status === 'published';
  const isScheduled = post.status === 'scheduled';
  const isArchived = post.status === 'archived';

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="shrink-0 border-b border-whisper bg-paper px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.push('/blog')}
              className="h-8 w-8"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-ink line-clamp-1 max-w-md">
                  {post.title}
                </h1>
                <PostStatusBadge status={post.status} />
              </div>
              <p className="text-xs text-stone mt-0.5">
                {lastSaved
                  ? `Last saved: ${lastSaved.toLocaleTimeString()}`
                  : `Updated: ${new Date(post.updatedAt).toLocaleString()}`}
              </p>
            </div>
          </div>

          {/* Action buttons based on status */}
          <div className="flex items-center gap-2">
            {/* Save draft — always available */}
            <Button
              variant="outline"
              onClick={() => save('draft')}
              disabled={submitting}
            >
              <Save className="h-4 w-4 mr-1.5" />
              Save Draft
            </Button>

            {/* Publish — for draft/scheduled/archived */}
            {(isDraft || isScheduled || isArchived) && (
              <Button onClick={() => save('published')} disabled={submitting}>
                <Send className="h-4 w-4 mr-1.5" />
                {submitting ? 'Publishing...' : 'Publish Now'}
              </Button>
            )}

            {/* Schedule — for draft */}
            {isDraft && form.scheduledAt && (
              <Button variant="outline" onClick={() => save('scheduled')} disabled={submitting}>
                <Clock className="h-4 w-4 mr-1.5" />
                Schedule
              </Button>
            )}

            {/* Unpublish — for published */}
            {isPublished && (
              <Button variant="outline" onClick={() => save('draft')} disabled={submitting}>
                Unpublish
              </Button>
            )}

            {/* Archive */}
            {!isArchived && (
              <Button
                variant="outline"
                onClick={() => save('archived')}
                disabled={submitting}
                className="text-yellow-700 hover:text-yellow-800"
              >
                <Archive className="h-4 w-4 mr-1.5" />
                Archive
              </Button>
            )}

            {/* Delete */}
            <Button
              variant="destructive"
              size="icon"
              onClick={() => setDeleteConfirm(true)}
              disabled={submitting}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto bg-accent-dim">
        <div className="max-w-7xl mx-auto p-6 grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-6">
          {/* Main column */}
          <div className="space-y-6">
            {/* Title / slug / excerpt */}
            <div className="bg-white rounded-xl border border-whisper p-5 space-y-4">
              <div>
                <Label htmlFor="title" className="text-sm font-medium text-ink">
                  Title <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="title"
                  value={form.title}
                  onChange={e => setField('title', e.target.value)}
                  placeholder="Enter post title..."
                  required
                  className="mt-1 text-lg font-medium"
                />
              </div>

              <div>
                <Label htmlFor="slug" className="text-sm font-medium text-ink">
                  Slug
                </Label>
                <div className="flex mt-1">
                  <span className="inline-flex items-center px-3 rounded-l-md border border-r-0 border-gray-200 bg-gray-50 text-gray-400 text-sm">
                    /blog/
                  </span>
                  <Input
                    id="slug"
                    value={form.slug}
                    onChange={e => {
                      setSlugManuallyEdited(true);
                      setField('slug', e.target.value);
                    }}
                    className="rounded-l-none"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="excerpt" className="text-sm font-medium text-ink">
                  Excerpt <span className="text-gray-400 font-normal">(optional)</span>
                </Label>
                <Textarea
                  id="excerpt"
                  value={form.excerpt}
                  onChange={e => setField('excerpt', e.target.value)}
                  rows={2}
                  className="mt-1"
                  maxLength={300}
                />
              </div>
            </div>

            {/* Tabs */}
            <div className="bg-white rounded-xl border border-whisper overflow-hidden">
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <div className="border-b border-whisper">
                  <TabsList className="bg-transparent rounded-none h-auto p-0 gap-0 px-4">
                    {(['content', 'seo', 'aeo', 'social'] as const).map(tab => (
                      <TabsTrigger
                        key={tab}
                        value={tab}
                        className="rounded-none border-b-2 border-transparent px-4 py-3 text-sm font-medium text-stone capitalize data-[state=active]:border-accent-primary data-[state=active]:text-accent-primary data-[state=active]:shadow-none hover:text-ink"
                      >
                        {tab === 'seo' ? 'SEO' : tab === 'aeo' ? 'AEO' : tab.charAt(0).toUpperCase() + tab.slice(1)}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </div>

                <div className="p-5">
                  <TabsContent value="content" className="mt-0">
                    <TiptapEditor
                      content={form.content}
                      onChange={value => setField('content', value)}
                    />
                  </TabsContent>

                  <TabsContent value="seo" className="mt-0">
                    <SEOAnalysisPanel
                      title={form.title}
                      content={form.content}
                      slug={form.slug}
                      metaTitle={form.metaTitle}
                      metaDescription={form.metaDescription}
                      focusKeyphrase={form.focusKeyphrase}
                      canonicalUrl={form.canonicalUrl}
                      robotsDirective={form.robotsDirective}
                      onSeoFieldChange={handleSeoFieldChange}
                    />
                  </TabsContent>

                  <TabsContent value="aeo" className="mt-0">
                    <AEOPanel
                      conciseAnswer={form.conciseAnswer}
                      aiSummary={form.aiSummary}
                      primaryQuestion={form.primaryQuestion}
                      faqEntries={form.faqEntries}
                      onFieldChange={handleSeoFieldChange}
                      onFaqChange={entries => setField('faqEntries', entries)}
                    />
                  </TabsContent>

                  <TabsContent value="social" className="mt-0">
                    <SocialPreviewPanel
                      ogTitle={form.ogTitle}
                      ogDescription={form.ogDescription}
                      ogImageUrl={form.ogImageUrl}
                      postTitle={form.title}
                      postExcerpt={form.excerpt}
                      coverImageUrl={form.coverImageUrl}
                      onFieldChange={handleSeoFieldChange}
                    />
                  </TabsContent>
                </div>
              </Tabs>
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-5">
            {/* Cover image */}
            <div className="bg-white rounded-xl border border-whisper p-5">
              <h3 className="text-sm font-semibold text-ink mb-3">Cover Image</h3>
              {form.coverImageUrl ? (
                <div className="space-y-2">
                  <div className="relative w-full aspect-video rounded-lg overflow-hidden border border-gray-200">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveUploadUrl(form.coverImageUrl)}
                      alt={form.coverImageAlt || 'Cover'}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => { setField('coverImageUrl', ''); setField('coverImageAlt', ''); }}
                      className="absolute top-2 right-2 bg-white rounded-full p-1 shadow hover:bg-gray-50"
                    >
                      <X className="h-3 w-3 text-gray-600" />
                    </button>
                  </div>
                  <Input
                    value={form.coverImageAlt}
                    onChange={e => setField('coverImageAlt', e.target.value)}
                    placeholder="Alt text..."
                    className="text-xs"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="w-full aspect-video rounded-lg border-2 border-dashed border-gray-200 flex flex-col items-center justify-center gap-2 hover:bg-gray-50 transition-colors"
                >
                  <Upload className="h-6 w-6 text-gray-400" />
                  <span className="text-xs text-gray-400">Upload cover image</span>
                </button>
              )}
              <input
                ref={coverInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleCoverUpload}
              />
            </div>

            {/* Post settings */}
            <div className="bg-white rounded-xl border border-whisper p-5 space-y-4">
              <h3 className="text-sm font-semibold text-ink">Post Settings</h3>

              {/* Category */}
              <div>
                <Label className="text-xs text-stone">Category</Label>
                <Select
                  value={form.categoryId || 'none'}
                  onValueChange={v => setField('categoryId', v === 'none' ? '' : v)}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select category..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No category</SelectItem>
                    {categories.map(cat => (
                      <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Author */}
              <div>
                <Label className="text-xs text-stone">Author</Label>
                <Select
                  value={form.authorId || 'none'}
                  onValueChange={v => setField('authorId', v === 'none' ? '' : v)}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select author..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No author</SelectItem>
                    {authors.map(a => (
                      <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Tags */}
              {tags.length > 0 && (
                <div>
                  <Label className="text-xs text-stone">Tags</Label>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {tags.map(tag => {
                      const selected = form.tagIds.includes(tag.id);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() => toggleTag(tag.id)}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                            selected
                              ? 'bg-accent-primary text-white'
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                          }`}
                        >
                          {tag.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Schedule date — only for draft */}
              {(isDraft || isScheduled) && (
                <div>
                  <Label htmlFor="scheduledAt" className="text-xs text-stone">
                    Schedule Publish Date <span className="text-gray-400 font-normal">(optional)</span>
                  </Label>
                  <Input
                    id="scheduledAt"
                    type="datetime-local"
                    value={form.scheduledAt}
                    onChange={e => setField('scheduledAt', e.target.value)}
                    className="mt-1 text-sm"
                    min={new Date().toISOString().slice(0, 16)}
                  />
                  {form.scheduledAt && (
                    <p className="text-xs text-stone mt-1">
                      After setting date, click &quot;Schedule&quot; in the header.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Post stats */}
            <div className="bg-white rounded-xl border border-whisper p-5">
              <h3 className="text-sm font-semibold text-ink mb-3">Post Stats</h3>
              <dl className="space-y-2">
                <div className="flex justify-between text-sm">
                  <dt className="text-stone">Words</dt>
                  <dd className="font-medium text-ink">{post.wordCount.toLocaleString()}</dd>
                </div>
                <div className="flex justify-between text-sm">
                  <dt className="text-stone">Reading time</dt>
                  <dd className="font-medium text-ink">{post.readingTimeMinutes} min</dd>
                </div>
                <div className="flex justify-between text-sm">
                  <dt className="text-stone">SEO score</dt>
                  <dd className="font-medium text-ink">{post.seoMeta?.seoScore ?? 0}/100</dd>
                </div>
                <div className="flex justify-between text-sm">
                  <dt className="text-stone">AEO score</dt>
                  <dd className="font-medium text-ink">{post.seoMeta?.aeoScore ?? 0}/4</dd>
                </div>
                {post.publishedAt && (
                  <div className="flex justify-between text-sm">
                    <dt className="text-stone">Published</dt>
                    <dd className="font-medium text-ink">
                      {new Date(post.publishedAt).toLocaleDateString()}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteConfirm}
        onClose={() => setDeleteConfirm(false)}
        onConfirm={handleDelete}
        title="Delete Post"
        description="Are you sure you want to delete this post? This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteLoading}
      />
    </div>
  );
}
