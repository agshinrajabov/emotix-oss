'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Plus, Edit2, Trash2, FileText, Tag, Users } from 'lucide-react';
import { toast } from 'sonner';
import { blogApi, PostListItem } from '@/lib/api/blog';
import { PageHeader } from '@/components/shared/PageHeader';
import { LoadingState } from '@/components/shared/LoadingState';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { SearchInput } from '@/components/shared/SearchInput';
import { PostStatusBadge } from '@/components/blog/PostStatusBadge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type StatusFilter = 'all' | 'draft' | 'scheduled' | 'published' | 'archived';

const STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Draft' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' },
];

function SeoScoreDot({ score }: { score: number }) {
  const color = score >= 70 ? 'bg-green-500' : score >= 40 ? 'bg-yellow-500' : 'bg-red-400';
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`w-2 h-2 rounded-full ${color}`} />
      <span className="text-sm text-gray-600">{score}</span>
    </span>
  );
}

export default function BlogPage() {
  const [posts, setPosts] = useState<PostListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const loadPosts = useCallback(async () => {
    try {
      setLoading(true);
      const params: Record<string, string | number> = { page, limit: 20 };
      if (search) params.search = search;
      if (statusFilter !== 'all') params.status = statusFilter;
      const data = await blogApi.listPosts(params);
      setPosts(data.posts);
      setTotalPages(data.totalPages);
      setTotal(data.total);
    } catch {
      toast.error('Failed to load posts');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const handleDelete = async (id: string) => {
    try {
      setDeleteLoading(true);
      await blogApi.deletePost(id);
      toast.success('Post deleted');
      setDeleteConfirm(null);
      loadPosts();
    } catch {
      toast.error('Failed to delete post');
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="shrink-0 border-b border-whisper bg-paper px-6 py-4">
        <div className="flex items-center justify-between">
          <PageHeader
            title="Blog"
            description="Manage blog posts with SEO and AEO optimization"
          />
          <div className="flex items-center gap-2">
            <Link href="/blog/authors">
              <Button variant="outline" size="sm">
                <Users className="h-4 w-4 mr-1.5" />
                Authors
              </Button>
            </Link>
            <Link href="/blog/categories">
              <Button variant="outline" size="sm">
                <Tag className="h-4 w-4 mr-1.5" />
                Categories
              </Button>
            </Link>
            <Link href="/blog/new">
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                New Post
              </Button>
            </Link>
          </div>
        </div>

        {/* Filters row */}
        <div className="flex items-center gap-3 mt-4">
          {/* Status tabs */}
          <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
            {STATUS_TABS.map(tab => (
              <button
                key={tab.value}
                onClick={() => setStatusFilter(tab.value)}
                className={`px-3 py-1.5 text-sm rounded-md font-medium transition-colors ${
                  statusFilter === tab.value
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search posts..."
            className="w-64"
          />

          <span className="text-sm text-stone ml-auto">{total} post{total !== 1 ? 's' : ''}</span>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto bg-accent-dim p-6">
        {loading ? (
          <LoadingState message="Loading posts..." />
        ) : posts.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No posts found"
            description={
              search || statusFilter !== 'all'
                ? 'Try adjusting your filters or search query.'
                : 'Create your first blog post to get started.'
            }
            action={
              !search && statusFilter === 'all'
                ? { label: 'New Post', onClick: () => window.location.assign('/blog/new') }
                : undefined
            }
          />
        ) : (
          <div className="bg-white rounded-xl border border-whisper overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-whisper bg-gray-50">
                  <th className="text-left px-4 py-3 font-medium text-stone">Title</th>
                  <th className="text-left px-4 py-3 font-medium text-stone">Status</th>
                  <th className="text-left px-4 py-3 font-medium text-stone">Category</th>
                  <th className="text-right px-4 py-3 font-medium text-stone">Words</th>
                  <th className="text-center px-4 py-3 font-medium text-stone">SEO</th>
                  <th className="text-left px-4 py-3 font-medium text-stone">Created</th>
                  <th className="text-right px-4 py-3 font-medium text-stone">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-whisper">
                {posts.map(post => (
                  <tr key={post.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="max-w-xs">
                        <Link
                          href={`/blog/${post.id}/edit`}
                          className="font-medium text-ink hover:text-accent-primary line-clamp-1"
                        >
                          {post.title}
                        </Link>
                        <p className="text-xs text-stone mt-0.5 truncate">/blog/{post.slug}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <PostStatusBadge status={post.status} />
                      {post.scheduledAt && post.status === 'scheduled' && (
                        <p className="text-xs text-stone mt-1">
                          {new Date(post.scheduledAt).toLocaleDateString()}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-stone">
                      {post.category?.name || <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-4 py-3 text-right text-stone">
                      {post.wordCount > 0 ? post.wordCount.toLocaleString() : '—'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <SeoScoreDot score={post.seoScore} />
                    </td>
                    <td className="px-4 py-3 text-stone whitespace-nowrap">
                      {new Date(post.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 justify-end">
                        <Link href={`/blog/${post.id}/edit`}>
                          <Button variant="outline" size="icon" className="h-8 w-8">
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                        <Button
                          variant="destructive"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => setDeleteConfirm(post.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-whisper">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                >
                  Previous
                </Button>
                <span className="text-sm text-stone">
                  Page {page} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteConfirm !== null}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={() => deleteConfirm && handleDelete(deleteConfirm)}
        title="Delete Post"
        description="Are you sure you want to delete this post? This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteLoading}
      />
    </div>
  );
}
