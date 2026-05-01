'use client';

import { useState, useEffect, useCallback } from 'react';
import { FolderOpen, Plus, Check, X, Trash2, Edit2 } from 'lucide-react';
import { toast } from 'sonner';
import { blogApi, BlogCategory } from '@/lib/api/blog';
import { PageHeader } from '@/components/shared/PageHeader';
import { LoadingState } from '@/components/shared/LoadingState';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface EditingRow {
  id: string;
  name: string;
  description: string;
}

interface CategoryFormState {
  name: string;
  description: string;
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingRow, setEditingRow] = useState<EditingRow | null>(null);
  const [saveLoading, setSaveLoading] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<BlogCategory | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [createForm, setCreateForm] = useState<CategoryFormState>({ name: '', description: '' });

  const loadCategories = useCallback(async () => {
    try {
      setLoading(true);
      const data = await blogApi.listCategories();
      setCategories(data);
    } catch {
      toast.error('Failed to load categories');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const handleStartEdit = (category: BlogCategory) => {
    setEditingRow({
      id: category.id,
      name: category.name,
      description: category.description ?? '',
    });
  };

  const handleCancelEdit = () => {
    setEditingRow(null);
  };

  const handleSaveEdit = async () => {
    if (!editingRow) return;
    if (!editingRow.name.trim()) {
      toast.error('Name is required');
      return;
    }
    try {
      setSaveLoading(true);
      await blogApi.updateCategory(editingRow.id, {
        name: editingRow.name.trim(),
        description: editingRow.description.trim() || undefined,
      });
      toast.success('Category updated');
      setEditingRow(null);
      loadCategories();
    } catch {
      toast.error('Failed to update category');
    } finally {
      setSaveLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    try {
      setDeleteLoading(true);
      await blogApi.deleteCategory(deleteConfirm.id);
      toast.success('Category deleted');
      setDeleteConfirm(null);
      loadCategories();
    } catch {
      toast.error('Failed to delete category');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.name.trim()) {
      toast.error('Name is required');
      return;
    }
    try {
      setCreateLoading(true);
      await blogApi.createCategory({
        name: createForm.name.trim(),
        description: createForm.description.trim() || undefined,
      });
      toast.success('Category created');
      setCreateOpen(false);
      setCreateForm({ name: '', description: '' });
      loadCategories();
    } catch {
      toast.error('Failed to create category');
    } finally {
      setCreateLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="shrink-0 border-b border-whisper bg-paper px-6 py-4">
        <div className="flex items-center justify-between">
          <PageHeader
            title="Blog Categories"
            description="Organize blog posts by topic"
          />
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            New Category
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto bg-accent-dim p-6">
        {loading ? (
          <LoadingState message="Loading categories..." />
        ) : categories.length === 0 ? (
          <EmptyState
            icon={FolderOpen}
            title="No categories yet"
            description="No categories yet. Create your first one."
            action={{ label: 'New Category', onClick: () => setCreateOpen(true) }}
          />
        ) : (
          <div className="bg-white rounded-xl border border-whisper overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-whisper bg-gray-50">
                  <th className="text-left px-4 py-3 font-medium text-stone">Name</th>
                  <th className="text-left px-4 py-3 font-medium text-stone">Slug</th>
                  <th className="text-left px-4 py-3 font-medium text-stone">Description</th>
                  <th className="text-right px-4 py-3 font-medium text-stone">Post Count</th>
                  <th className="text-right px-4 py-3 font-medium text-stone">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-whisper">
                {categories.map((category) => {
                  const isEditing = editingRow?.id === category.id;

                  return (
                    <tr key={category.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <Input
                            value={editingRow.name}
                            onChange={(e) =>
                              setEditingRow((prev) => prev && { ...prev, name: e.target.value })
                            }
                            className="h-8 text-sm"
                            autoFocus
                          />
                        ) : (
                          <span className="font-medium text-ink">{category.name}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-stone font-mono text-xs">{category.slug}</td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <Input
                            value={editingRow.description}
                            onChange={(e) =>
                              setEditingRow((prev) => prev && { ...prev, description: e.target.value })
                            }
                            className="h-8 text-sm"
                            placeholder="Optional description"
                          />
                        ) : (
                          <span className="text-stone line-clamp-1">
                            {category.description || <span className="text-gray-300">—</span>}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-stone">{category.postCount}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1 justify-end">
                          {isEditing ? (
                            <>
                              <Button
                                variant="default"
                                size="icon"
                                className="h-8 w-8"
                                onClick={handleSaveEdit}
                                disabled={saveLoading}
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-8 w-8"
                                onClick={handleCancelEdit}
                                disabled={saveLoading}
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => handleStartEdit(category)}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="destructive"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => setDeleteConfirm(category)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Modal */}
      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setCreateForm({ name: '', description: '' });
        }}
        title="New Category"
        description="Add a new blog category to organize posts."
        size="sm"
        footer={
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setCreateOpen(false);
                setCreateForm({ name: '', description: '' });
              }}
              disabled={createLoading}
            >
              Cancel
            </Button>
            <Button form="create-category-form" type="submit" disabled={createLoading}>
              {createLoading ? 'Creating...' : 'Create Category'}
            </Button>
          </div>
        }
      >
        <form id="create-category-form" onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cat-name">Name <span className="text-error">*</span></Label>
            <Input
              id="cat-name"
              value={createForm.name}
              onChange={(e) => setCreateForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="e.g. Product Updates"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cat-description">Description</Label>
            <Textarea
              id="cat-description"
              value={createForm.description}
              onChange={(e) => setCreateForm((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Optional — describe what this category covers"
              rows={3}
              className="resize-none"
            />
          </div>
        </form>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={deleteConfirm !== null}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={handleDelete}
        title="Delete Category"
        description={
          deleteConfirm
            ? deleteConfirm.postCount > 0
              ? `"${deleteConfirm.name}" has ${deleteConfirm.postCount} post${deleteConfirm.postCount !== 1 ? 's' : ''}. Those posts will be uncategorized. This action cannot be undone.`
              : `Are you sure you want to delete "${deleteConfirm.name}"? This action cannot be undone.`
            : undefined
        }
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteLoading}
      />
    </div>
  );
}
