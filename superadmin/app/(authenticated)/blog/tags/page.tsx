'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Tag, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { blogApi, BlogTag } from '@/lib/api/blog';
import { PageHeader } from '@/components/shared/PageHeader';
import { LoadingState } from '@/components/shared/LoadingState';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export default function TagsPage() {
  const [tags, setTags] = useState<BlogTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTagName, setNewTagName] = useState('');
  const [addLoading, setAddLoading] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<BlogTag | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadTags = useCallback(async () => {
    try {
      setLoading(true);
      const data = await blogApi.listTags();
      setTags(data);
    } catch {
      toast.error('Failed to load tags');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTags();
  }, [loadTags]);

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newTagName.trim();
    if (!name) return;
    if (tags.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
      toast.error('A tag with this name already exists');
      return;
    }
    try {
      setAddLoading(true);
      await blogApi.createTag({ name });
      toast.success(`Tag "${name}" added`);
      setNewTagName('');
      loadTags();
      inputRef.current?.focus();
    } catch {
      toast.error('Failed to add tag');
    } finally {
      setAddLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    try {
      setDeleteLoading(true);
      await blogApi.deleteTag(deleteConfirm.id);
      toast.success(`Tag "${deleteConfirm.name}" deleted`);
      setDeleteConfirm(null);
      loadTags();
    } catch {
      toast.error('Failed to delete tag');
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
            title="Blog Tags"
            description="Manage tags to label and cross-link blog posts"
          />
        </div>

        {/* Inline add row */}
        <form onSubmit={handleAddTag} className="flex items-center gap-2 mt-4">
          <Input
            ref={inputRef}
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
            placeholder="New tag name..."
            className="w-56"
            disabled={addLoading}
          />
          <Button type="submit" size="sm" disabled={addLoading || !newTagName.trim()}>
            <Plus className="h-4 w-4 mr-1.5" />
            {addLoading ? 'Adding...' : 'Add Tag'}
          </Button>
        </form>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto bg-accent-dim p-6">
        {loading ? (
          <LoadingState message="Loading tags..." />
        ) : tags.length === 0 ? (
          <EmptyState
            icon={Tag}
            title="No tags yet"
            description="Add your first tag using the input above."
          />
        ) : (
          <div className="bg-white rounded-xl border border-whisper p-6">
            <p className="text-xs font-medium uppercase tracking-wide text-stone/60 mb-4">
              {tags.length} tag{tags.length !== 1 ? 's' : ''}
            </p>
            <div className="flex flex-wrap gap-2">
              {tags.map((tag) => (
                <span
                  key={tag.id}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border border-whisper bg-accent-dim',
                    'px-3 py-1.5 text-sm font-medium text-ink transition-colors'
                  )}
                >
                  <span>{tag.name}</span>
                  {tag.postCount > 0 && (
                    <span className="text-xs text-stone">({tag.postCount})</span>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteConfirm(tag)}
                    className="ml-0.5 rounded-full p-0.5 text-stone hover:bg-red-100 hover:text-error transition-colors"
                    aria-label={`Delete tag ${tag.name}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={deleteConfirm !== null}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={handleDelete}
        title="Delete Tag"
        description={
          deleteConfirm
            ? deleteConfirm.postCount > 0
              ? `"${deleteConfirm.name}" is used on ${deleteConfirm.postCount} post${deleteConfirm.postCount !== 1 ? 's' : ''}. It will be removed from those posts. This action cannot be undone.`
              : `Are you sure you want to delete the tag "${deleteConfirm.name}"? This action cannot be undone.`
            : undefined
        }
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteLoading}
      />
    </div>
  );
}
