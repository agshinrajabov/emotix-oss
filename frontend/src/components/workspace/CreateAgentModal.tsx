'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { workspaceApi } from '@/lib/api/workspaces';
import { Workspace } from '@/types';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { CharacterCustomizer, AgentCustomizationData } from '@/components/agents/CharacterCustomizer';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';

interface CreateAgentModalProps {
  workspace: Workspace;
  isOpen: boolean;
  onClose: () => void;
}

export function CreateAgentModal({ workspace, isOpen, onClose }: CreateAgentModalProps) {
  const queryClient = useQueryClient();
  const { agents, addAgent } = useWorkspaceStore();
  const [error, setError] = useState('');

  const createAgentMutation = useMutation({
    mutationFn: (data: AgentCustomizationData) =>
      workspaceApi.createAgent(workspace.id, {
        name: data.name,
        role: data.role,
        seniorityLevel: data.seniorityLevel,
        skills: [],
        personalityTraits: data.personalityTraits,
        position: data.position,
        // ✅ NEW: Send simplified appearance data
        color: data.color,
        profilePicture: data.profilePicture,
        // ⚠️ DEPRECATED: Keep for backward compatibility
        avatarConfig: data.avatarConfig,
        reportsToId: data.reportsTo,
        selectedTools: data.selectedTools,
      }),
    onSuccess: (newAgent) => {
      // Add the new agent to Zustand store immediately
      addAgent(newAgent);
      // Also invalidate React Query cache for consistency
      queryClient.invalidateQueries({ queryKey: ['workspace-agents', workspace.id] });
      onClose();
    },
    onError: (err: any) => {
      const errorMessage = err.response?.data?.error || 'Failed to create agent';
      setError(errorMessage);
      // ✅ User feedback
      toast.error('Failed to create agent', {
        description: errorMessage,
      });
    },
  });

  const handleComplete = (data: AgentCustomizationData) => {
    setError('');
    createAgentMutation.mutate(data);
  };

  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent 
        style={{
          maxWidth: '896px',
          maxHeight: '90vh',
          overflowY: 'auto',
          borderRadius: '16px',
          border: '1px solid #e7e7e9',
          backgroundColor: '#ffffff',
          padding: '32px',
          boxShadow: '0px 10px 30px rgba(0, 0, 0, 0.1)',
        }}
      >
        {error && (
          <div 
            style={{
              backgroundColor: '#FEF2F2',
              color: '#DC2626',
              padding: '12px',
              borderRadius: '8px',
              fontSize: '14px',
              fontFamily: 'Inter, sans-serif',
              marginBottom: '16px',
              border: '1px solid #FECACA',
            }}
          >
            {error}
          </div>
        )}
        <CharacterCustomizer
          onComplete={handleComplete}
          onCancel={onClose}
          existingAgents={agents}
        />
      </DialogContent>
    </Dialog>
  );
}
