'use client';

import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { projectApi } from '@/lib/api/projects';
import { Agent } from '@/types';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { WeightLimitDialog } from './WeightLimitDialog';

interface CreateTaskModalProps {
  projectId: string;
  workspaceId: string;
  agents: Agent[];
  isOpen: boolean;
  onClose: () => void;
}

interface TaskForm {
  title: string;
  description: string;
  assignedToId: string;
  priority: string;
  deadline: string;
  autoPlanning: boolean;
}

export function CreateTaskModal({ projectId, workspaceId, agents, isOpen, onClose }: CreateTaskModalProps) {
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [weightLimitError, setWeightLimitError] = useState<any>(null);
  const [_weightWarning, setWeightWarning] = useState<any>(null);

  const { register, handleSubmit, reset, control, formState: { errors } } = useForm<TaskForm>({
    defaultValues: {
      priority: 'medium',
      autoPlanning: true, // By default enabled
    },
  });

  const createTaskMutation = useMutation({
    mutationFn: (data: TaskForm) =>
      projectApi.createTask(projectId, {
        title: data.title,
        description: data.description,
        assignedToId: data.assignedToId || undefined,
        priority: data.priority,
        deadline: data.deadline || undefined,
        autoPlanning: data.autoPlanning,
      }),
    onSuccess: () => {
      // Invalidate projects list query
      queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
      // Also invalidate individual project query if it exists
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      // Invalidate workspace projects
      queryClient.invalidateQueries({ queryKey: ['workspace', workspaceId, 'projects'] });
      reset();
      setWeightWarning(null);
      onClose();
    },
    onError: (err: any) => {
      // Check if it's a weight limit error
      if (err.response?.data?.code === 'WEIGHT_LIMIT_EXCEEDED' || err.response?.data?.code === 'ENTERPRISE_REQUIRED') {
        setWeightLimitError(err.response.data);
      } else {
        setError(err.response?.data?.error || 'Failed to create task');
      }
    },
  });

  const onSubmit = (data: TaskForm) => {
    setError('');
    setWeightLimitError(null);
    createTaskMutation.mutate(data);
  };

  // Show weight limit dialog if blocked
  if (weightLimitError) {
    return (
      <WeightLimitDialog
        error={weightLimitError}
        onClose={() => {
          setWeightLimitError(null);
          onClose();
        }}
        onAction={(actionType) => {
          if (actionType === 'modify_task') {
            // Close dialog, keep modal open for editing
            setWeightLimitError(null);
          } else {
            // For upgrade/schedule, close everything
            setWeightLimitError(null);
            onClose();
          }
        }}
      />
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent style={{ maxWidth: '520px', padding: '24px', borderRadius: '12px' }}>
        {/* Minimal Header */}
        <div style={{ marginBottom: '20px' }}>
          <h2 style={{ fontSize: '16px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', marginBottom: '4px' }}>
            Create New Task
          </h2>
          <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
            Add a task and assign it to an agent
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {error && (
              <div style={{ padding: '10px 12px', borderRadius: '6px', backgroundColor: '#fee2e2', border: '1px solid #fecaca' }}>
                <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#dc2626', margin: 0 }}>
                  {error}
                </p>
              </div>
            )}

            {/* Task Title */}
            <div>
              <label htmlFor="title" style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'block', marginBottom: '6px' }}>
                Task Title *
              </label>
              <Input
                id="title"
                placeholder="e.g., Conduct user interviews"
                {...register('title', { required: 'Task title is required' })}
                style={{ height: '38px', fontSize: '13px' }}
                className="login-input"
              />
              {errors.title && (
                <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#dc2626', marginTop: '4px' }}>
                  {errors.title.message}
                </p>
              )}
            </div>

            {/* Description */}
            <div>
              <label htmlFor="description" style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'block', marginBottom: '6px' }}>
                Description
              </label>
              <Textarea
                id="description"
                placeholder="Describe what needs to be done..."
                rows={2}
                {...register('description')}
                style={{ fontSize: '12px', minHeight: '60px' }}
                className="login-input"
              />
            </div>

            {/* Assign To */}
            <div>
              <label htmlFor="assignedToId" style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'block', marginBottom: '6px' }}>
                Assign To
              </label>
              <select 
                id="assignedToId" 
                {...register('assignedToId')}
                className="login-input"
                style={{
                  height: '38px',
                  width: '100%',
                  borderRadius: '6px',
                  border: '1px solid #e7e7e9',
                  backgroundColor: '#ffffff',
                  padding: '0 12px',
                  fontSize: '13px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  outline: 'none',
                }}
              >
                <option value="">Unassigned</option>
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Priority & Deadline */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label htmlFor="priority" style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'block', marginBottom: '6px' }}>
                  Priority
                </label>
                <select 
                  id="priority" 
                  {...register('priority')}
                  className="login-input"
                  style={{
                    height: '38px',
                    width: '100%',
                    borderRadius: '6px',
                    border: '1px solid #e7e7e9',
                    backgroundColor: '#ffffff',
                    padding: '0 12px',
                    fontSize: '13px',
                    fontFamily: 'Inter, sans-serif',
                    color: '#0f1013',
                    outline: 'none',
                  }}
                >
                  <option value="low">🟢 Low</option>
                  <option value="medium">🔵 Medium</option>
                  <option value="high">🟠 High</option>
                  <option value="urgent">🔴 Urgent</option>
                </select>
              </div>

              <div>
                <label htmlFor="deadline" style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'block', marginBottom: '6px' }}>
                  Deadline
                </label>
                <Input
                  id="deadline"
                  type="datetime-local"
                  {...register('deadline')}
                  style={{ height: '38px', fontSize: '13px' }}
                  className="login-input"
                />
              </div>
            </div>

            {/* Auto-Planning Toggle */}
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '12px', borderRadius: '6px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe' }}>
              <Controller
                name="autoPlanning"
                control={control}
                render={({ field }) => (
                  <input
                    type="checkbox"
                    id="autoPlanning"
                    checked={field.value}
                    onChange={field.onChange}
                    style={{ width: '16px', height: '16px', cursor: 'pointer', marginTop: '2px' }}
                    className="checkbox-input"
                  />
                )}
              />
              <div style={{ flex: 1 }}>
                <label htmlFor="autoPlanning" style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', cursor: 'pointer', display: 'block', marginBottom: '4px' }}>
                  🎯 Auto-Generate Task Plan
                </label>
                <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
                  Break down this task into sub-tasks using AI (recommended)
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: '8px', marginTop: '24px' }}>
            <button 
              type="button"
              onClick={onClose}
              style={{
                flex: 1,
                height: '38px',
                borderRadius: '6px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff',
                color: '#636466',
                fontSize: '13px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#f8f9ff';
                e.currentTarget.style.borderColor = '#6172f3';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#ffffff';
                e.currentTarget.style.borderColor = '#e7e7e9';
              }}
            >
              Cancel
            </button>
            <button 
              type="submit"
              disabled={createTaskMutation.isPending}
              className="login-button"
              style={{
                flex: 1,
                height: '38px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: 'var(--accent)',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                cursor: createTaskMutation.isPending ? 'not-allowed' : 'pointer',
                opacity: createTaskMutation.isPending ? 0.6 : 1,
                transition: 'all 0.2s',
                boxShadow: '0px 4px 6px 0px inset rgba(255, 255, 255, 0.18)',
              }}
            >
              {createTaskMutation.isPending ? 'Creating...' : 'Create Task'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

