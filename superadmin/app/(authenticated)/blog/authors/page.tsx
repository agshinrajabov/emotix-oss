'use client';

import { useState, useEffect, useCallback } from 'react';
import { Users, Plus, Edit2, Trash2, Twitter, Linkedin } from 'lucide-react';
import { toast } from 'sonner';
import { blogApi, BlogAuthor } from '@/lib/api/blog';
import { PageHeader } from '@/components/shared/PageHeader';
import { LoadingState } from '@/components/shared/LoadingState';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface AuthorFormState {
  name: string;
  bio: string;
  avatarUrl: string;
  xHandle: string;
  linkedinUrl: string;
}

const EMPTY_FORM: AuthorFormState = {
  name: '',
  bio: '',
  avatarUrl: '',
  xHandle: '',
  linkedinUrl: '',
};

function AuthorAvatar({ author }: { author: BlogAuthor }) {
  const initials = author.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (author.avatarUrl) {
    return (
      <img
        src={author.avatarUrl}
        alt={author.name}
        className="h-8 w-8 rounded-full object-cover border border-whisper"
      />
    );
  }

  return (
    <div className="h-8 w-8 rounded-full bg-accent-dim flex items-center justify-center border border-whisper">
      <span className="text-xs font-semibold text-accent-primary">{initials}</span>
    </div>
  );
}

function AuthorFormFields({
  form,
  onChange,
}: {
  form: AuthorFormState;
  onChange: (updates: Partial<AuthorFormState>) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="author-name">
          Name <span className="text-error">*</span>
        </Label>
        <Input
          id="author-name"
          value={form.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="e.g. Jane Smith"
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="author-bio">Bio</Label>
        <Textarea
          id="author-bio"
          value={form.bio}
          onChange={(e) => onChange({ bio: e.target.value })}
          placeholder="Short biography shown under blog posts"
          rows={3}
          className="resize-none"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="author-avatar">Avatar URL</Label>
        <Input
          id="author-avatar"
          value={form.avatarUrl}
          onChange={(e) => onChange({ avatarUrl: e.target.value })}
          placeholder="https://..."
          type="url"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="author-x">X Handle</Label>
          <Input
            id="author-x"
            value={form.xHandle}
            onChange={(e) => onChange({ xHandle: e.target.value })}
            placeholder="@username"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="author-linkedin">LinkedIn URL</Label>
          <Input
            id="author-linkedin"
            value={form.linkedinUrl}
            onChange={(e) => onChange({ linkedinUrl: e.target.value })}
            placeholder="https://linkedin.com/in/..."
            type="url"
          />
        </div>
      </div>
    </div>
  );
}

export default function AuthorsPage() {
  const [authors, setAuthors] = useState<BlogAuthor[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteConfirm, setDeleteConfirm] = useState<BlogAuthor | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Modal state — null = closed, 'create' = new author, BlogAuthor = editing
  const [modalState, setModalState] = useState<'create' | BlogAuthor | null>(null);
  const [form, setForm] = useState<AuthorFormState>(EMPTY_FORM);
  const [formLoading, setFormLoading] = useState(false);

  const loadAuthors = useCallback(async () => {
    try {
      setLoading(true);
      const data = await blogApi.listAuthors();
      setAuthors(data);
    } catch {
      toast.error('Failed to load authors');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAuthors();
  }, [loadAuthors]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setModalState('create');
  };

  const openEdit = (author: BlogAuthor) => {
    setForm({
      name: author.name,
      bio: author.bio ?? '',
      avatarUrl: author.avatarUrl ?? '',
      xHandle: author.xHandle ?? '',
      linkedinUrl: author.linkedinUrl ?? '',
    });
    setModalState(author);
  };

  const closeModal = () => {
    setModalState(null);
    setForm(EMPTY_FORM);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Name is required');
      return;
    }

    const payload: Partial<BlogAuthor> & { name: string } = {
      name: form.name.trim(),
      bio: form.bio.trim() || undefined,
      avatarUrl: form.avatarUrl.trim() || undefined,
      xHandle: form.xHandle.trim() || undefined,
      linkedinUrl: form.linkedinUrl.trim() || undefined,
    };

    try {
      setFormLoading(true);
      if (modalState === 'create') {
        await blogApi.createAuthor(payload);
        toast.success('Author created');
      } else if (modalState && typeof modalState === 'object') {
        await blogApi.updateAuthor(modalState.id, payload);
        toast.success('Author updated');
      }
      closeModal();
      loadAuthors();
    } catch {
      toast.error(modalState === 'create' ? 'Failed to create author' : 'Failed to update author');
    } finally {
      setFormLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    try {
      setDeleteLoading(true);
      await blogApi.deleteAuthor(deleteConfirm.id);
      toast.success(`Author "${deleteConfirm.name}" deleted`);
      setDeleteConfirm(null);
      loadAuthors();
    } catch {
      toast.error('Failed to delete author');
    } finally {
      setDeleteLoading(false);
    }
  };

  const isEditing = modalState !== null && modalState !== 'create';
  const modalOpen = modalState !== null;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="shrink-0 border-b border-whisper bg-paper px-6 py-4">
        <div className="flex items-center justify-between">
          <PageHeader
            title="Blog Authors"
            description="Manage the people who write blog posts"
          />
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4 mr-2" />
            New Author
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto bg-accent-dim p-6">
        {loading ? (
          <LoadingState message="Loading authors..." />
        ) : authors.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No authors yet"
            description="No authors yet. Add your first author to assign posts."
            action={{ label: 'New Author', onClick: openCreate }}
          />
        ) : (
          <div className="bg-white rounded-xl border border-whisper overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-whisper bg-gray-50">
                  <th className="text-left px-4 py-3 font-medium text-stone">Author</th>
                  <th className="text-left px-4 py-3 font-medium text-stone">Bio</th>
                  <th className="text-left px-4 py-3 font-medium text-stone">Socials</th>
                  <th className="text-right px-4 py-3 font-medium text-stone">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-whisper">
                {authors.map((author) => (
                  <tr key={author.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <AuthorAvatar author={author} />
                        <div>
                          <p className="font-medium text-ink">{author.name}</p>
                          <p className="text-xs text-stone font-mono">/authors/{author.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-stone max-w-xs line-clamp-2 text-sm">
                        {author.bio || <span className="text-gray-300">—</span>}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {author.xHandle && (
                          <span className="inline-flex items-center gap-1 text-xs text-stone">
                            <Twitter className="h-3.5 w-3.5" />
                            {author.xHandle}
                          </span>
                        )}
                        {author.linkedinUrl && (
                          <span className="inline-flex items-center gap-1 text-xs text-stone">
                            <Linkedin className="h-3.5 w-3.5" />
                            LinkedIn
                          </span>
                        )}
                        {!author.xHandle && !author.linkedinUrl && (
                          <span className="text-gray-300">—</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 justify-end">
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => openEdit(author)}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="destructive"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => setDeleteConfirm(author)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={isEditing ? 'Edit Author' : 'New Author'}
        description={
          isEditing
            ? 'Update this author profile.'
            : 'Add a new author to assign to blog posts.'
        }
        size="md"
        footer={
          <div className="flex gap-2">
            <Button variant="outline" onClick={closeModal} disabled={formLoading}>
              Cancel
            </Button>
            <Button form="author-form" type="submit" disabled={formLoading}>
              {formLoading
                ? isEditing
                  ? 'Saving...'
                  : 'Creating...'
                : isEditing
                ? 'Save Changes'
                : 'Create Author'}
            </Button>
          </div>
        }
      >
        <form id="author-form" onSubmit={handleFormSubmit}>
          <AuthorFormFields
            form={form}
            onChange={(updates) => setForm((prev) => ({ ...prev, ...updates }))}
          />
        </form>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={deleteConfirm !== null}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={handleDelete}
        title="Delete Author"
        description={
          deleteConfirm
            ? `Are you sure you want to delete "${deleteConfirm.name}"? Their posts will have no assigned author. This action cannot be undone.`
            : undefined
        }
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteLoading}
      />
    </div>
  );
}
