'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Upload, X, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { blogApi, BlogCategory, BlogTag, BlogAuthor } from '@/lib/api/blog';
import { parseMarkdownImport } from '@/lib/utils/parseMarkdownImport';
import { TiptapEditor } from '@/components/blog/TiptapEditor';
import { SEOAnalysisPanel } from '@/components/blog/SEOAnalysisPanel';
import { AEOPanel } from '@/components/blog/AEOPanel';
import { SocialPreviewPanel } from '@/components/blog/SocialPreviewPanel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LoadingState } from '@/components/shared/LoadingState';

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

const INITIAL_FORM: FormState = {
  title: '',
  slug: '',
  content: '',
  excerpt: '',
  coverImageUrl: '',
  coverImageAlt: '',
  categoryId: '',
  authorId: '',
  tagIds: [],
  metaTitle: '',
  metaDescription: '',
  focusKeyphrase: '',
  canonicalUrl: '',
  robotsDirective: 'index,follow',
  conciseAnswer: '',
  aiSummary: '',
  primaryQuestion: '',
  faqEntries: [],
  ogTitle: '',
  ogDescription: '',
  ogImageUrl: '',
};

export default function NewPostPage() {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState('content');
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [tags, setTags] = useState<BlogTag[]>([]);
  const [authors, setAuthors] = useState<BlogAuthor[]>([]);
  const [metaLoading, setMetaLoading] = useState(true);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const mdImportRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const loadMeta = async () => {
      try {
        setMetaLoading(true);
        const [cats, tgs, auths] = await Promise.all([
          blogApi.listCategories(),
          blogApi.listTags(),
          blogApi.listAuthors(),
        ]);
        setCategories(cats);
        setTags(tgs);
        setAuthors(auths);
      } catch {
        toast.error('Failed to load categories/tags/authors');
      } finally {
        setMetaLoading(false);
      }
    };
    loadMeta();
  }, []);

  // Auto-generate slug from title
  useEffect(() => {
    if (!slugManuallyEdited && form.title) {
      setForm(prev => ({ ...prev, slug: slugify(form.title) }));
    }
  }, [form.title, slugManuallyEdited]);

  const setField = useCallback(<K extends keyof FormState>(field: K, value: FormState[K]) => {
    setForm(prev => ({ ...prev, [field]: value }));
  }, []);

  const handleSeoFieldChange = useCallback((field: string, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
  }, []);

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { url } = await blogApi.uploadImage(file);
      setField('coverImageUrl', url);
      toast.success('Cover image uploaded');
    } catch {
      toast.error('Cover image upload failed');
    }
  };

  const handleMarkdownImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setImporting(true);
      const text = await file.text();
      const parsed = await parseMarkdownImport(text);
      setForm(prev => ({
        ...prev,
        title: parsed.title || prev.title,
        slug: parsed.slug || prev.slug,
        excerpt: parsed.excerpt || prev.excerpt,
        content: parsed.content || prev.content,
        coverImageAlt: parsed.coverImageAlt || prev.coverImageAlt,
        metaTitle: parsed.metaTitle || prev.metaTitle,
        metaDescription: parsed.metaDescription || prev.metaDescription,
        focusKeyphrase: parsed.focusKeyphrase || prev.focusKeyphrase,
        canonicalUrl: parsed.canonicalUrl || prev.canonicalUrl,
        primaryQuestion: parsed.primaryQuestion || prev.primaryQuestion,
        conciseAnswer: parsed.conciseAnswer || prev.conciseAnswer,
        aiSummary: parsed.aiSummary || prev.aiSummary,
        faqEntries: parsed.faqEntries.length > 0 ? parsed.faqEntries : prev.faqEntries,
        ogTitle: parsed.ogTitle || prev.ogTitle,
        ogDescription: parsed.ogDescription || prev.ogDescription,
      }));
      if (parsed.slug) setSlugManuallyEdited(true);
      toast.success(`Imported "${file.name}" — ${parsed.faqEntries.length} FAQs, content loaded`);
    } catch {
      toast.error('Failed to parse markdown file');
    } finally {
      setImporting(false);
      // Reset so the same file can be re-imported
      e.target.value = '';
    }
  };

  const toggleTag = (tagId: string) => {
    setForm(prev => ({
      ...prev,
      tagIds: prev.tagIds.includes(tagId)
        ? prev.tagIds.filter(id => id !== tagId)
        : [...prev.tagIds, tagId],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('Post title is required');
      return;
    }

    try {
      setSubmitting(true);
      const post = await blogApi.createPost({
        title: form.title,
        slug: form.slug || slugify(form.title),
        content: form.content,
        excerpt: form.excerpt || null,
        coverImageUrl: form.coverImageUrl || null,
        coverImageAlt: form.coverImageAlt || null,
        categoryId: form.categoryId || null,
        authorId: form.authorId || null,
        status: 'draft',
        tagIds: form.tagIds,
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
      });
      toast.success('Post created as draft');
      router.push(`/blog/${post.id}/edit`);
    } catch {
      toast.error('Failed to create post');
    } finally {
      setSubmitting(false);
    }
  };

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
              <h1 className="text-xl font-bold text-ink">New Post</h1>
              <p className="text-sm text-stone">Create a new blog post</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => mdImportRef.current?.click()}
              disabled={importing}
              className="gap-2"
            >
              <FileText className="h-4 w-4" />
              {importing ? 'Importing...' : 'Import .md'}
            </Button>
            <Button variant="outline" onClick={() => router.push('/blog')}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={submitting || !form.title.trim()}>
              {submitting ? 'Creating...' : 'Create Draft'}
            </Button>
          </div>
          <input
            ref={mdImportRef}
            type="file"
            accept=".md,.markdown,text/markdown,text/plain"
            className="hidden"
            onChange={handleMarkdownImport}
          />
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto bg-accent-dim">
        <form onSubmit={handleSubmit} className="max-w-7xl mx-auto p-6 grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-6">
          {/* Main column */}
          <div className="space-y-6">
            {/* Title */}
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
                    placeholder="post-url-slug"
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
                  placeholder="Brief summary shown in post listings..."
                  rows={2}
                  className="mt-1"
                  maxLength={300}
                />
              </div>
            </div>

            {/* Content tabs */}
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
                      src={form.coverImageUrl}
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

            {/* Metadata */}
            {metaLoading ? (
              <div className="bg-white rounded-xl border border-whisper p-5">
                <LoadingState message="Loading options..." />
              </div>
            ) : (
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
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
