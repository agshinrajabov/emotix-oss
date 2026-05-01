'use client';

import { useState, useEffect } from 'react';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadingState } from '@/components/shared/LoadingState';

interface User {
  id: string;
  email: string;
  name: string;
}

interface EditQuotaModalProps {
  user: User;
  isOpen: boolean;
  onClose: () => void;
}

interface Quota {
  projectsPerMonth: number;
  tasksPerMonth: number;
  agentsPerWorkspace: number;
  chatMessagesPerMonth: number;
  bgAgentsPerWorkspace: number;
}

export default function EditQuotaModal({ user, isOpen, onClose }: EditQuotaModalProps) {
  const queryClient = useQueryClient();
  const [quotaData, setQuotaData] = useState<Quota>({
    projectsPerMonth: 0,
    tasksPerMonth: 0,
    agentsPerWorkspace: 0,
    chatMessagesPerMonth: 0,
    bgAgentsPerWorkspace: 0,
  });

  // Fetch user details to get current quota
  const { data: userDetails, isLoading } = useQuery({
    queryKey: ['superadmin-user-details', user.id],
    queryFn: async () => {
      const response = await api.get(`/superadmin/users/${user.id}`);
      return response.data.data;
    },
    enabled: isOpen,
  });

  useEffect(() => {
    if (userDetails?.quota) {
      setQuotaData({
        projectsPerMonth: userDetails.quota.projectsPerMonth || 0,
        tasksPerMonth: userDetails.quota.tasksPerMonth || 0,
        agentsPerWorkspace: userDetails.quota.agentsPerWorkspace || 0,
        chatMessagesPerMonth: userDetails.quota.chatMessagesPerMonth || 0,
        bgAgentsPerWorkspace: userDetails.quota.bgAgentsPerWorkspace || 0,
      });
    }
  }, [userDetails]);

  const updateQuotaMutation = useMutation({
    mutationFn: async (updates: Partial<Quota>) => {
      await api.patch(`/superadmin/users/${user.id}/quota`, updates);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['superadmin-users'] });
      queryClient.invalidateQueries({ queryKey: ['superadmin-user-details', user.id] });
      onClose();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateQuotaMutation.mutate(quotaData);
  };

  const handleChange = (field: keyof Quota, value: string) => {
    const numValue = parseInt(value) || 0;
    setQuotaData((prev) => ({ ...prev, [field]: numValue }));
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title="Edit Quota"
      description={user.email}
      size="lg"
      className="max-h-[90vh] overflow-y-auto"
      footer={
        !isLoading && (
          <div className="flex gap-3 w-full">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={updateQuotaMutation.isPending}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              onClick={handleSubmit}
              disabled={updateQuotaMutation.isPending}
              className="flex-1"
            >
              {updateQuotaMutation.isPending ? 'Updating...' : 'Update Quota'}
            </Button>
          </div>
        )
      }
    >
      {isLoading ? (
        <LoadingState variant="inline" message="Loading quota details..." />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Projects Per Month */}
          <div className="space-y-2">
            <Label htmlFor="projectsPerMonth" className="text-ink">
              Projects Per Month
            </Label>
            <Input
              id="projectsPerMonth"
              type="number"
              value={quotaData.projectsPerMonth}
              onChange={(e) => handleChange('projectsPerMonth', e.target.value)}
              min="0"
              className="border-whisper focus:ring-accent-primary focus:border-accent-primary"
            />
          </div>

          {/* Tasks Per Month */}
          <div className="space-y-2">
            <Label htmlFor="tasksPerMonth" className="text-ink">
              Tasks Per Month
            </Label>
            <Input
              id="tasksPerMonth"
              type="number"
              value={quotaData.tasksPerMonth}
              onChange={(e) => handleChange('tasksPerMonth', e.target.value)}
              min="0"
              className="border-whisper focus:ring-accent-primary focus:border-accent-primary"
            />
          </div>

          {/* Agents Per Workspace */}
          <div className="space-y-2">
            <Label htmlFor="agentsPerWorkspace" className="text-ink">
              Agents Per Workspace
            </Label>
            <Input
              id="agentsPerWorkspace"
              type="number"
              value={quotaData.agentsPerWorkspace}
              onChange={(e) => handleChange('agentsPerWorkspace', e.target.value)}
              min="0"
              className="border-whisper focus:ring-accent-primary focus:border-accent-primary"
            />
          </div>

          {/* Chat Messages Per Month */}
          <div className="space-y-2">
            <Label htmlFor="chatMessagesPerMonth" className="text-ink">
              Chat Messages Per Month
            </Label>
            <Input
              id="chatMessagesPerMonth"
              type="number"
              value={quotaData.chatMessagesPerMonth}
              onChange={(e) => handleChange('chatMessagesPerMonth', e.target.value)}
              min="0"
              className="border-whisper focus:ring-accent-primary focus:border-accent-primary"
            />
          </div>

          {/* Background Agents Per Workspace */}
          <div className="space-y-2">
            <Label htmlFor="bgAgentsPerWorkspace" className="text-ink">
              Background Agents Per Workspace
            </Label>
            <Input
              id="bgAgentsPerWorkspace"
              type="number"
              value={quotaData.bgAgentsPerWorkspace}
              onChange={(e) => handleChange('bgAgentsPerWorkspace', e.target.value)}
              min="0"
              className="border-whisper focus:ring-accent-primary focus:border-accent-primary"
            />
          </div>
        </form>
      )}
    </Modal>
  );
}
