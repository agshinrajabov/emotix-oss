'use client';

import { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, Eye, EyeOff, Star } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api/client';
import { PageHeader } from '@/components/shared/PageHeader';
import { LoadingState } from '@/components/shared/LoadingState';
import { Modal } from '@/components/shared/Modal';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';

interface Announcement {
    id: string;
    version: string;
    title: string;
    description: string;
    type: 'feature' | 'improvement' | 'bugfix' | 'announcement';
    imageUrl?: string;
    isHighlight: boolean;
    isActive: boolean;
    order: number;
    publishedAt: string;
    updatedAt: string;
}

export default function AnnouncementsPage() {
    const [announcements, setAnnouncements] = useState<Announcement[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
    const [formData, setFormData] = useState({
        version: '',
        title: '',
        description: '',
        type: 'feature' as 'feature' | 'improvement' | 'bugfix' | 'announcement',
        imageUrl: '',
        isHighlight: false,
        order: 0,
    });

    useEffect(() => {
        loadAnnouncements();
    }, []);

    const loadAnnouncements = async () => {
        try {
            setLoading(true);
            const response = await api.get('/superadmin/announcements');
            setAnnouncements(response.data.data || []);
        } catch (error: any) {
            console.warn('Announcements API error:', error.response?.status);
            setAnnouncements([]);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        try {
            if (editingId) {
                await api.put(`/superadmin/announcements/${editingId}`, formData);
                toast.success('Announcement updated');
            } else {
                await api.post('/superadmin/announcements', formData);
                toast.success('Announcement created');
            }
            setShowModal(false);
            resetForm();
            loadAnnouncements();
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Failed to save announcement');
        }
    };

    const handleDelete = async (id: string) => {
        try {
            await api.delete(`/superadmin/announcements/${id}`);
            toast.success('Announcement deleted');
            loadAnnouncements();
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Failed to delete announcement');
        }
    };

    const handleToggleActive = async (announcement: Announcement) => {
        try {
            await api.put(`/superadmin/announcements/${announcement.id}`, {
                ...announcement,
                isActive: !announcement.isActive,
            });
            toast.success(announcement.isActive ? 'Announcement unpublished' : 'Announcement published');
            loadAnnouncements();
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Failed to toggle announcement');
        }
    };

    const openEditModal = (announcement: Announcement) => {
        setEditingId(announcement.id);
        setFormData({
            version: announcement.version,
            title: announcement.title,
            description: announcement.description,
            type: announcement.type,
            imageUrl: announcement.imageUrl || '',
            isHighlight: announcement.isHighlight,
            order: announcement.order,
        });
        setShowModal(true);
    };

    const resetForm = () => {
        setEditingId(null);
        setFormData({
            version: '',
            title: '',
            description: '',
            type: 'feature',
            imageUrl: '',
            isHighlight: false,
            order: 0,
        });
    };

    const getTypeBadge = (type: string) => {
        const statusMap: Record<string, 'info' | 'success' | 'error' | 'warning'> = {
            feature: 'info',
            improvement: 'success',
            bugfix: 'error',
            announcement: 'warning',
        };
        return (
            <StatusBadge variant={statusMap[type] || 'default'} size="sm">
                {type}
            </StatusBadge>
        );
    };

    return (
        <div className="flex flex-col h-full overflow-hidden">
            <div className="shrink-0 border-b border-whisper bg-paper px-6 py-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Announcements"
                        description="Manage What's New announcements for users"
                    />
                    <Button onClick={() => { resetForm(); setShowModal(true); }}>
                        <Plus className="h-4 w-4 mr-2" />
                        New Announcement
                    </Button>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto bg-accent-dim p-6">
                {loading ? (
                    <LoadingState message="Loading announcements..." />
                ) : announcements.length === 0 ? (
                    <div className="text-center py-12 text-stone">
                        No announcements yet. Create your first one!
                    </div>
                ) : (
                    <div className="space-y-4 max-w-4xl">
                        {announcements.map((announcement) => (
                            <Card key={announcement.id}>
                                <CardContent className="p-5">
                                    <div className="flex justify-between items-start">
                                        <div className="flex-1">
                                            <div className="flex items-center gap-3 mb-2">
                                                <StatusBadge variant="default" size="sm">
                                                    {announcement.version}
                                                </StatusBadge>
                                                {getTypeBadge(announcement.type)}
                                                {announcement.isHighlight && (
                                                    <Star className="w-4 h-4 text-warning fill-warning" />
                                                )}
                                                {!announcement.isActive && (
                                                    <StatusBadge variant="error" size="sm">
                                                        Draft
                                                    </StatusBadge>
                                                )}
                                            </div>
                                            <h3 className="text-base font-semibold text-ink mb-2">
                                                {announcement.title}
                                            </h3>
                                            <p className="text-sm text-stone mb-3 leading-relaxed">
                                                {announcement.description}
                                            </p>
                                            {announcement.imageUrl && (
                                                <p className="text-xs text-stone">
                                                    Image: {announcement.imageUrl}
                                                </p>
                                            )}
                                            <p className="text-xs text-stone mt-2">
                                                Published: {new Date(announcement.publishedAt).toLocaleDateString()}
                                            </p>
                                        </div>
                                        <div className="flex gap-2">
                                            <Button
                                                onClick={() => handleToggleActive(announcement)}
                                                variant="outline"
                                                size="icon"
                                                title={announcement.isActive ? 'Unpublish' : 'Publish'}
                                            >
                                                {announcement.isActive ? (
                                                    <Eye className="w-4 h-4" />
                                                ) : (
                                                    <EyeOff className="w-4 h-4" />
                                                )}
                                            </Button>
                                            <Button
                                                onClick={() => openEditModal(announcement)}
                                                variant="outline"
                                                size="icon"
                                            >
                                                <Edit2 className="w-4 h-4" />
                                            </Button>
                                            <Button
                                                onClick={() => setDeleteConfirm(announcement.id)}
                                                variant="destructive"
                                                size="icon"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </Button>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}
            </div>

            {/* Create/Edit Modal */}
            <Modal
                open={showModal}
                onClose={() => setShowModal(false)}
                title={editingId ? 'Edit Announcement' : 'New Announcement'}
            >
                <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                        <label className="block text-sm font-medium text-ink mb-1">
                            Version *
                        </label>
                        <Input
                            type="text"
                            required
                            value={formData.version}
                            onChange={(e) => setFormData({ ...formData, version: e.target.value })}
                            placeholder="e.g., 1.2.0"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-ink mb-1">
                            Title *
                        </label>
                        <Input
                            type="text"
                            required
                            value={formData.title}
                            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                            placeholder="e.g., New Flowchart Tool"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-ink mb-1">
                            Description *
                        </label>
                        <Textarea
                            required
                            value={formData.description}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                            placeholder="Describe the update..."
                            rows={4}
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-ink mb-1">
                            Type
                        </label>
                        <Select
                            value={formData.type}
                            onValueChange={(value: any) => setFormData({ ...formData, type: value })}
                        >
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="feature">Feature</SelectItem>
                                <SelectItem value="improvement">Improvement</SelectItem>
                                <SelectItem value="bugfix">Bug Fix</SelectItem>
                                <SelectItem value="announcement">Announcement</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-ink mb-1">
                            Image URL (Optional)
                        </label>
                        <Input
                            type="text"
                            value={formData.imageUrl}
                            onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                            placeholder="https://example.com/image.jpg"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-ink mb-1">
                            Order (Higher = shown first)
                        </label>
                        <Input
                            type="number"
                            value={formData.order}
                            onChange={(e) => setFormData({ ...formData, order: parseInt(e.target.value) || 0 })}
                        />
                    </div>

                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="isHighlight"
                            checked={formData.isHighlight}
                            onCheckedChange={(checked) => setFormData({ ...formData, isHighlight: checked as boolean })}
                        />
                        <label htmlFor="isHighlight" className="text-sm text-ink cursor-pointer">
                            Mark as Highlight (show star badge)
                        </label>
                    </div>

                    <div className="flex gap-3 pt-4">
                        <Button type="submit" className="flex-1">
                            {editingId ? 'Update' : 'Create'}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setShowModal(false)}
                            className="flex-1"
                        >
                            Cancel
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Delete Confirmation Dialog */}
            <ConfirmDialog
                open={deleteConfirm !== null}
                onClose={() => setDeleteConfirm(null)}
                onConfirm={() => deleteConfirm && handleDelete(deleteConfirm)}
                title="Delete Announcement"
                description="Are you sure you want to delete this announcement? This action cannot be undone."
                confirmLabel="Delete"
                variant="destructive"
            />
        </div>
    );
}
