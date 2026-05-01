'use client';

import { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Task, Agent } from '@/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { projectApi } from '@/lib/api/projects';
import { researchSourceApi } from '@/lib/api/researchSources';
import { deliverableApi } from '@/lib/api/deliverables';
import { Clock, Flag, User, FileText, Calendar, Search, ExternalLink, Globe, ListChecks, Package, Trash2, Edit2, RotateCcw, Check, X } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { wsClient } from '@/lib/websocket';
import { toast } from 'sonner';
import { QualityBadge } from '../deliverables/QualityBadge';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface TaskDetailsModalProps {
  task: Task;
  workspaceId: string;
  agents: Agent[];
  isOpen: boolean;
  onClose: () => void;
  onViewDeliverable?: () => void;
}

export function TaskDetailsModal({ task, workspaceId, agents, isOpen, onClose, onViewDeliverable }: TaskDetailsModalProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [activeTab, setActiveTab] = useState('details');
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || '');
  const [assignedAgentId, setAssignedAgentId] = useState(task.assignedTo?.id || '');
  const [priority, setPriority] = useState(task.priority);
  const [deadline, setDeadline] = useState(
    task.deadline ? new Date(task.deadline).toISOString().split('T')[0] : ''
  );
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // ✅ PRODUCTION: Progress tracking state
  const [subtaskProgress, setSubtaskProgress] = useState<Record<string, {
    stage: string;
    message: string;
    percentage?: number;
    current?: number;
    total?: number;
    toolName?: string;
    deliverableType?: string;
    deliverablesCreated?: number;
  }>>({});

  // 🔥 NEW: Progress event history for detailed timeline view
  const [subtaskProgressHistory, setSubtaskProgressHistory] = useState<Record<string, Array<{
    timestamp: number;
    stage: string;
    message: string;
    percentage?: number;
    current?: number;
    total?: number;
    toolName?: string;
    type?: 'info' | 'success' | 'warning' | 'error';
  }>>>({});

  const [expandedSubtasks, setExpandedSubtasks] = useState<Set<string>>(new Set());

  // ✅ NEW: Subtask edit state (tracking which subtask is being edited)
  const [editingSubtaskId, setEditingSubtaskId] = useState<string | null>(null);
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState<string>('');
  const [editingSubtaskDescription, setEditingSubtaskDescription] = useState<string>('');
  const [shouldRegenerateAfterUpdate, setShouldRegenerateAfterUpdate] = useState<boolean>(false);

  // 🔥 NEW: Main task progress tracking
  const [mainTaskProgress, setMainTaskProgress] = useState<{
    stage: string;
    message: string;
    percentage?: number;
    current?: number;
    total?: number;
    toolName?: string;
    deliverableType?: string;
    deliverablesCreated?: number;
  } | null>(null);
  const [isMainTaskExpanded, setIsMainTaskExpanded] = useState(true);

  const deleteConfirmRef = useRef<HTMLDivElement | null>(null);

  const queryClient = useQueryClient();

  // Fetch research sources for this task
  const { data: researchSources, isLoading: isLoadingSources } = useQuery({
    queryKey: ['research-sources', 'task', task.id],
    queryFn: async () => {
      const sources = await researchSourceApi.getTaskSources(task.id);
      return sources;
    },
    enabled: isOpen,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  });

  // Fetch sub-tasks for this task
  const { data: subTasks, isLoading: isLoadingSubTasks } = useQuery({
    queryKey: ['subtasks', task.id],
    queryFn: () => projectApi.getSubTasks(task.id),
    enabled: isOpen,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  });

  // 🔥 FIX: Auto-expand in_progress subtasks when modal opens or subtasks load
  useEffect(() => {
    if (isOpen && subTasks) {
      const inProgressSubtasks = subTasks.filter(st => st.status === 'in_progress' || st.status === 'completed');
      if (inProgressSubtasks.length > 0) {
        setExpandedSubtasks(prev => {
          const newSet = new Set(prev);
          inProgressSubtasks.forEach(st => newSet.add(st.id));
          return newSet;
        });
      }
    }
  }, [isOpen, subTasks]);

  // WebSocket listeners for real-time task updates with AGGRESSIVE refetching
  useEffect(() => {
    if (!isOpen) return;

    // 🔥 FIX: Join workspace room IMMEDIATELY to receive progress events
    // This must happen before any events are emitted
    const socket = wsClient.getSocket();
    const isConnected = wsClient.isConnected();

    // Join workspace room immediately
    if (isConnected) {
      wsClient.joinWorkspace(workspaceId);
    } else if (socket) {
      // If not connected yet, wait for connection then join
      const onConnect = () => {
        wsClient.joinWorkspace(workspaceId);
        socket.off('connect', onConnect);
      };
      socket.on('connect', onConnect);

      // Socket should auto-connect via wsClient.connect() called elsewhere
      // Just wait for the connect event
    }

    const handleTaskUpdate = (data: any) => {
      // Update if this event is for our task or its subtasks
      if (data.taskId === task.id || data.parentTaskId === task.id) {
        // 🔥 FIX: Auto-expand subtask when it becomes in_progress
        if (data.status === 'in_progress' && data.taskId !== task.id) {
          setExpandedSubtasks(prev => {
            const newSet = new Set(prev);
            newSet.add(data.taskId);
            return newSet;
          });
        }

        queryClient.refetchQueries({
          queryKey: ['projects', workspaceId],
          type: 'all',
        });

        queryClient.refetchQueries({
          queryKey: ['subtasks', task.id],
          type: 'all',
        });

        queryClient.invalidateQueries({ queryKey: ['projects'] });
        queryClient.invalidateQueries({ queryKey: ['subtasks'] });
      }
    };

    const handleTaskCompleted = (data: any) => {
      // Update if this event is for our task or its subtasks
      if (data.taskId === task.id || data.parentTaskId === task.id) {
        // If this is a subtask completion, add completion event to history
        if (data.taskId !== task.id && data.taskId) {
          setSubtaskProgressHistory(prev => {
            const history = prev[data.taskId] || [];
            return {
              ...prev,
              [data.taskId]: [...history, {
                timestamp: Date.now(),
                stage: 'completed',
                message: 'Task completed successfully',
                percentage: 100,
                type: 'success' as const,
              }].slice(-50),
            };
          });

          // Update progress to show completion
          setSubtaskProgress(prev => ({
            ...prev,
            [data.taskId]: {
              stage: 'completed',
              message: 'Completed',
              percentage: 100,
            },
          }));
        }

        queryClient.refetchQueries({
          queryKey: ['projects', workspaceId],
          type: 'all',
        });

        queryClient.refetchQueries({
          queryKey: ['subtasks', task.id],
          type: 'all',
        });

        queryClient.invalidateQueries({ queryKey: ['projects'] });
        queryClient.invalidateQueries({ queryKey: ['subtasks'] });
      }
    };

    const handleDeliverableCreated = (data: any) => {
      // Refresh deliverables for this task or its subtasks
      if (data.taskId === task.id || data.parentTaskId === task.id) {
        queryClient.refetchQueries({
          queryKey: ['deliverables', 'task', task.id],
          type: 'all',
        });

        queryClient.refetchQueries({
          queryKey: ['deliverables', 'task', data.taskId],
          type: 'all',
        });

        queryClient.invalidateQueries({ queryKey: ['deliverables'] });
      }
    };

    // ✅ NEW: Listen for deliverable quality reviews
    const handleDeliverableReviewed = (data: any) => {
      // Refresh deliverables when quality review completes
      if (data.taskId === task.id || data.parentTaskId === task.id) {
        queryClient.refetchQueries({
          queryKey: ['deliverables', 'task', task.id],
          type: 'all',
        });

        queryClient.refetchQueries({
          queryKey: ['deliverables', 'task', data.taskId],
          type: 'all',
        });

        queryClient.invalidateQueries({ queryKey: ['deliverables'] });

        // Show toast notification
        toast.success(`Quality review completed: ${data.score}/100 (${data.level})`);
      }
    };

    // ✅ PRODUCTION: Listen for task progress events
    const handleTaskProgress = (data: any) => {
      if (!data.taskId || !data.progress) {
        return;
      }

      // 🔥 NEW: Differentiate between main task and subtask progress
      if (data.taskId === task.id) {
        // This is progress for the main task
        setMainTaskProgress(data.progress);
        setIsMainTaskExpanded(true); // Auto-expand when progress starts
      } else {
        // This is progress for a subtask - check if subtask exists
        const subtaskExists = subTasks?.some(st => st.id === data.taskId);
        if (!subtaskExists) {
          // Subtask not loaded yet - refetch to ensure UI is in sync
          queryClient.refetchQueries({
            queryKey: ['subtasks', task.id],
            type: 'all',
          });
        }

        // This is progress for a subtask
        const progressData = {
          ...data.progress,
          timestamp: Date.now(),
          type: data.progress.type || 'info' as const,
        };

        // Update current progress
        setSubtaskProgress(prev => ({
          ...prev,
          [data.taskId]: data.progress,
        }));

        // Add to history timeline
        setSubtaskProgressHistory(prev => {
          const history = prev[data.taskId] || [];
          const newHistory = [...history, progressData].slice(-50); // Keep last 50 events

          // Auto-expand when progress starts
          if (newHistory.length === 1) {
            setExpandedSubtasks(prevExpanded => {
              const newSet = new Set(prevExpanded);
              newSet.add(data.taskId);
              return newSet;
            });
          }

          return {
            ...prev,
            [data.taskId]: newHistory,
          };
        });
      }
    };

    wsClient.on('task_update', handleTaskUpdate);
    wsClient.on('task_completed', handleTaskCompleted);
    wsClient.on('deliverable_created', handleDeliverableCreated);
    wsClient.on('deliverable_reviewed', handleDeliverableReviewed);
    wsClient.on('task_progress', handleTaskProgress);

    return () => {
      wsClient.off('task_update', handleTaskUpdate);
      wsClient.off('task_completed', handleTaskCompleted);
      wsClient.off('deliverable_created', handleDeliverableCreated);
      wsClient.off('deliverable_reviewed', handleDeliverableReviewed);
      wsClient.off('task_progress', handleTaskProgress);

      // Clean up connect listener if socket exists
      if (socket) {
        socket.off('connect');
      }
    };
  }, [isOpen, task.id, workspaceId, queryClient, subTasks]);

  const updateTaskMutation = useMutation({
    mutationFn: (data: any) => projectApi.updateTask(task.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
      setIsEditing(false);
    },
    onError: (err: any) => {
      toast.error('Failed to update task', {
        description: err.response?.data?.error || 'Please try again.',
      });
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: (newStatus: string) => projectApi.updateTask(task.id, { status: newStatus }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['research-sources', 'task', task.id] });
    },
    onError: (err: any) => {
      toast.error('Failed to update status', {
        description: err.response?.data?.error || 'Please try again.',
      });
    },
  });

  // ✅ NEW: Subtask update mutation
  const updateSubtaskMutation = useMutation({
    mutationFn: ({ subtaskId, title, description, regenerate }: { subtaskId: string; title?: string; description?: string; regenerate?: boolean }) =>
      projectApi.updateSubtask(subtaskId, { title, description, regenerate }),
    onSuccess: (response: { data: Task; message: string; regenerated: boolean }) => {
      queryClient.invalidateQueries({ queryKey: ['subtasks', task.id] });
      queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
      setEditingSubtaskId(null);
      setEditingSubtaskTitle('');
      setEditingSubtaskDescription('');
      setShouldRegenerateAfterUpdate(false);

      if (response.regenerated) {
        toast.success('Subtask updated and regeneration started');
      } else {
        toast.success('Subtask updated successfully');
      }
    },
    onError: (err: any) => {
      toast.error('Failed to update subtask', {
        description: err.response?.data?.error || 'Please try again.',
      });
    },
  });

  // ✅ NEW: Subtask regenerate mutation
  const regenerateSubtaskMutation = useMutation({
    mutationFn: (subtaskId: string) => projectApi.regenerateSubtask(subtaskId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subtasks', task.id] });
      queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
      toast.success('Subtask regeneration started');
    },
    onError: (err: any) => {
      toast.error('Failed to regenerate subtask', {
        description: err.response?.data?.error || 'Please try again.',
      });
    },
  });

  const deleteTaskMutation = useMutation({
    mutationFn: () => projectApi.deleteTask(task.id),
    // ✅ OPTIMISTIC UPDATE: Close modal and update UI IMMEDIATELY
    onMutate: async () => {
      // Close modal and hide confirm immediately for instant feedback
      setShowDeleteConfirm(false);
      onClose();

      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: ['projects', workspaceId] });

      // Snapshot the previous value
      const previousProjects = queryClient.getQueryData(['projects', workspaceId]);

      // Optimistically remove the task from cache
      queryClient.setQueryData(['projects', workspaceId], (oldData: any) => {
        if (!oldData) return oldData;

        return oldData.map((project: any) => ({
          ...project,
          tasks: project.tasks?.filter((t: any) => t.id !== task.id) || [],
        }));
      });

      // Show toast immediately
      toast.success('Task deleted successfully');

      // Return context for rollback
      return { previousProjects };
    },
    onError: (err: any, _variables, context) => {
      // Rollback on error
      if (context?.previousProjects) {
        queryClient.setQueryData(['projects', workspaceId], context.previousProjects);
      }
      toast.error('Failed to delete task', {
        description: err?.response?.data?.error || 'Please try again.',
      });
    },
    onSettled: () => {
      // Invalidate to ensure consistency (background refresh)
      queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['deliverables'] });
      queryClient.invalidateQueries({ queryKey: ['subtasks'] });
    },
  });

  useEffect(() => {
    if (!isOpen) {
      setShowDeleteConfirm(false);
    }
  }, [isOpen, task.id]);

  useEffect(() => {
    if (!showDeleteConfirm) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (deleteConfirmRef.current && !deleteConfirmRef.current.contains(event.target as Node)) {
        setShowDeleteConfirm(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showDeleteConfirm]);

  const handleSave = () => {
    updateTaskMutation.mutate({
      title,
      description,
      assignedToId: assignedAgentId || null,
      priority,
      deadline: deadline ? new Date(deadline).toISOString() : null,
    });
  };

  const handleStartTask = () => {
    if (assignedAgentId) {
      updateStatusMutation.mutate('in_progress');
    }
  };

  const getBadgeColors = (status: string) => {
    switch (status) {
      case 'pending': return { backgroundColor: '#f3f4f6', color: '#6b7280' };
      case 'in_progress': return { backgroundColor: '#dbeafe', color: '#2563eb' };
      case 'completed': return { backgroundColor: '#dcfce7', color: '#16a34a' };
      case 'blocked': return { backgroundColor: '#fee2e2', color: '#dc2626' };
      case 'pending_approval': return { backgroundColor: '#fef3c7', color: '#d97706' };
      default: return { backgroundColor: '#f3f4f6', color: '#6b7280' };
    }
  };

  const getPriorityColors = (priority: string) => {
    switch (priority) {
      case 'low': return { backgroundColor: '#f3f4f6', color: '#6b7280' };
      case 'medium': return { backgroundColor: '#dbeafe', color: '#2563eb' };
      case 'high': return { backgroundColor: '#fed7aa', color: '#ea580c' };
      case 'urgent': return { backgroundColor: '#fee2e2', color: '#dc2626' };
      default: return { backgroundColor: '#f3f4f6', color: '#6b7280' };
    }
  };

  const statusBadge = getBadgeColors(task.status);
  const priorityBadge = getPriorityColors(task.priority);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent style={{
        maxWidth: '680px',
        padding: '24px',
        borderRadius: '12px',
        maxHeight: '90vh',
        overflowY: 'auto',
        transition: 'max-width 0.3s ease',
      }}>
        {/* Header */}
        <div style={{ marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0 }}>
              Task Details
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  fontSize: '11px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  backgroundColor: statusBadge.backgroundColor,
                  color: statusBadge.color,
                }}
              >
                {task.status.replace('_', ' ')}
              </span>
              {!isEditing && (
                <button
                  onClick={() => setIsEditing(true)}
                  style={{
                    height: '32px',
                    padding: '0 12px',
                    borderRadius: '6px',
                    border: '1px solid #e7e7e9',
                    backgroundColor: '#ffffff',
                    color: '#636466',
                    fontSize: '12px',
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
                  Edit
                </button>
              )}
              <div style={{ position: 'relative' }}>
                <button
                  onClick={() => setShowDeleteConfirm((prev) => !prev)}
                  style={{
                    height: '32px',
                    padding: '0 12px',
                    borderRadius: '6px',
                    border: '1px solid #ef4444',
                    backgroundColor: '#ef4444',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 500,
                    fontFamily: 'Inter, sans-serif',
                    cursor: deleteTaskMutation.isPending ? 'not-allowed' : 'pointer',
                    transition: 'all 0.2s',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    opacity: deleteTaskMutation.isPending ? 0.6 : 1,
                  }}
                  disabled={deleteTaskMutation.isPending}
                  onMouseEnter={(e) => {
                    if (!deleteTaskMutation.isPending) {
                      e.currentTarget.style.backgroundColor = '#dc2626';
                      e.currentTarget.style.borderColor = '#dc2626';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!deleteTaskMutation.isPending) {
                      e.currentTarget.style.backgroundColor = '#ef4444';
                      e.currentTarget.style.borderColor = '#ef4444';
                    }
                  }}
                >
                  <Trash2 style={{ width: '14px', height: '14px' }} />
                  Delete
                </button>

                {showDeleteConfirm && (
                  <div
                    ref={deleteConfirmRef}
                    style={{
                      position: 'absolute',
                      top: '40px',
                      right: 0,
                      background: '#ffffff',
                      border: '1px solid #e7e7e9',
                      borderRadius: '8px',
                      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
                      padding: '16px',
                      minWidth: '260px',
                      zIndex: 1000,
                    }}
                  >
                    <p style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 600, color: '#0f1013' }}>
                      Delete this task?
                    </p>
                    <p style={{ margin: '0 0 16px 0', fontSize: '12px', color: '#636466' }}>
                      All subtasks and deliverables will be removed. This action cannot be undone.
                    </p>
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                      <button
                        onClick={() => setShowDeleteConfirm(false)}
                        disabled={deleteTaskMutation.isPending}
                        style={{
                          padding: '6px 12px',
                          fontSize: '13px',
                          fontWeight: 500,
                          borderRadius: '6px',
                          border: '1px solid #e7e7e9',
                          background: '#ffffff',
                          color: '#0f1013',
                          cursor: deleteTaskMutation.isPending ? 'not-allowed' : 'pointer',
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => deleteTaskMutation.mutate()}
                        disabled={deleteTaskMutation.isPending}
                        style={{
                          padding: '6px 12px',
                          fontSize: '13px',
                          fontWeight: 500,
                          borderRadius: '6px',
                          border: 'none',
                          background: '#ef4444',
                          color: '#ffffff',
                          cursor: deleteTaskMutation.isPending ? 'not-allowed' : 'pointer',
                          opacity: deleteTaskMutation.isPending ? 0.6 : 1,
                        }}
                      >
                        {deleteTaskMutation.isPending ? 'Deleting...' : 'Delete'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
            View and manage task details
          </p>
        </div>

        {/* Tabs */}
        <div style={{ marginBottom: '20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '4px', padding: '4px', borderRadius: '8px', backgroundColor: '#f8f9ff' }}>
            <button
              onClick={() => setActiveTab('details')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '8px 12px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: activeTab === 'details' ? '#ffffff' : 'transparent',
                color: activeTab === 'details' ? '#0f1013' : '#636466',
                fontSize: '12px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                cursor: 'pointer',
                transition: 'all 0.2s',
                boxShadow: activeTab === 'details' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              }}
            >
              <FileText style={{ width: '14px', height: '14px' }} />
              Details
            </button>
            <button
              onClick={() => setActiveTab('subtasks')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '8px 12px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: activeTab === 'subtasks' ? '#ffffff' : 'transparent',
                color: activeTab === 'subtasks' ? '#0f1013' : '#636466',
                fontSize: '12px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                cursor: 'pointer',
                transition: 'all 0.2s',
                boxShadow: activeTab === 'subtasks' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              }}
            >
              <ListChecks style={{ width: '14px', height: '14px' }} />
              Sub-tasks
            </button>
            <button
              onClick={() => setActiveTab('sources')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '8px 12px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: activeTab === 'sources' ? '#ffffff' : 'transparent',
                color: activeTab === 'sources' ? '#0f1013' : '#636466',
                fontSize: '12px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                cursor: 'pointer',
                transition: 'all 0.2s',
                boxShadow: activeTab === 'sources' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              }}
            >
              <Search style={{ width: '14px', height: '14px' }} />
              Sources {researchSources && researchSources.length > 0 && `(${researchSources.length})`}
            </button>
          </div>
        </div>

        {/* Tab Content: Details */}
        {activeTab === 'details' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Title */}
            <div>
              <label style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                <FileText style={{ width: '14px', height: '14px' }} />
                Title
              </label>
              {isEditing ? (
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  style={{ height: '38px', fontSize: '13px' }}
                  className="login-input"
                />
              ) : (
                <p style={{ fontSize: '13px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0 }}>
                  {task.title}
                </p>
              )}
            </div>

            {/* Description */}
            <div>
              <label style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'block', marginBottom: '6px' }}>
                Description
              </label>
              {isEditing ? (
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  style={{ fontSize: '12px', minHeight: '80px' }}
                  className="login-input"
                />
              ) : (
                <div style={{
                  fontSize: '13px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                }}>
                  {task.description ? (
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        p: ({ node, ...props }) => <p style={{ marginBottom: '8px', lineHeight: '1.6' }} {...props} />,
                        h1: ({ node, ...props }) => <h1 style={{ fontSize: '18px', fontWeight: 600, color: '#0f1013', margin: '20px 0 12px', letterSpacing: '-0.02em' }} {...props} />,
                        h2: ({ node, ...props }) => <h2 style={{ fontSize: '16px', fontWeight: 600, color: '#0f1013', margin: '16px 0 10px', letterSpacing: '-0.01em' }} {...props} />,
                        h3: ({ node, ...props }) => <h3 style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013', margin: '14px 0 8px' }} {...props} />,
                        h4: ({ node, ...props }) => <h4 style={{ fontSize: '13px', fontWeight: 600, color: '#0f1013', margin: '12px 0 6px' }} {...props} />,
                        ul: ({ node, ...props }) => <ul style={{ listStyleType: 'disc', paddingLeft: '20px', marginBottom: '12px', color: '#636466' }} {...props} />,
                        ol: ({ node, ...props }) => <ol style={{ listStyleType: 'decimal', paddingLeft: '20px', marginBottom: '12px', color: '#636466' }} {...props} />,
                        li: ({ node, ...props }) => <li style={{ marginBottom: '4px', lineHeight: '1.5' }} {...props} />,
                        a: ({ node, ...props }) => <a style={{ color: '#6172f3', textDecoration: 'none', fontWeight: 500 }} target="_blank" rel="noopener noreferrer" {...props} />,
                        blockquote: ({ node, ...props }) => <blockquote style={{ borderLeft: '3px solid #e7e7e9', paddingLeft: '14px', color: '#6b7280', fontStyle: 'italic', margin: '16px 0' }} {...props} />,
                        code: ({ node, inline, className, children, ...props }: any) => {
                          return !inline ? (
                            <div style={{ backgroundColor: '#f8f9ff', borderRadius: '8px', padding: '12px 16px', overflowX: 'auto', margin: '12px 0', border: '1px solid #e7e7e9' }}>
                              <code style={{ fontFamily: 'Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace', fontSize: '12px', color: '#374151', lineHeight: '1.5', display: 'block' }} {...props}>
                                {children}
                              </code>
                            </div>
                          ) : (
                            <code style={{ fontFamily: 'Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace', fontSize: '12px', backgroundColor: '#f3f4f6', padding: '2px 5px', borderRadius: '4px', color: '#4b5563' }} {...props}>
                              {children}
                            </code>
                          )
                        },
                        pre: ({ node, ...props }) => <div {...(props as any)} style={{ margin: 0 }} />,
                        hr: ({ node, ...props }) => <hr style={{ border: 'none', borderTop: '1px solid #e7e7e9', margin: '20px 0' }} {...props} />,
                        table: ({ node, ...props }) => <div style={{ overflowX: 'auto', marginBottom: '16px', borderRadius: '8px', border: '1px solid #e7e7e9' }}><table style={{ width: '100%', borderCollapse: 'collapse' }} {...props} /></div>,
                        thead: ({ node, ...props }) => <thead style={{ backgroundColor: '#f9fafb' }} {...props} />,
                        th: ({ node, ...props }) => <th style={{ borderBottom: '1px solid #e7e7e9', padding: '10px 14px', textAlign: 'left', fontWeight: 600, fontSize: '12px', color: '#374151' }} {...props} />,
                        td: ({ node, ...props }) => <td style={{ borderBottom: '1px solid #f3f4f6', padding: '10px 14px', fontSize: '13px', color: '#4b5563' }} {...props} />,
                        strong: ({ node, ...props }) => <strong style={{ fontWeight: 600, color: '#111827' }} {...props} />,
                      }}
                    >
                      {task.description}
                    </ReactMarkdown>
                  ) : (
                    <span style={{ fontStyle: 'italic', color: '#9ca3af' }}>No description provided</span>
                  )}
                </div>
              )}
            </div>

            {/* 🔥 NEW: Main Task Progress */}
            {(task.status === 'in_progress' || task.status === 'completed') && mainTaskProgress && (
              <div style={{
                marginTop: '8px',
                padding: '12px',
                borderRadius: '8px',
                backgroundColor: '#f0f9ff',
                border: '1px solid #bae6fd',
              }}>
                <button
                  onClick={() => setIsMainTaskExpanded(!isMainTaskExpanded)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: 0,
                    marginBottom: isMainTaskExpanded ? '8px' : 0,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{
                      fontSize: '16px',
                      transition: 'transform 0.2s',
                      transform: isMainTaskExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                    }}>
                      ▼
                    </div>
                    <span style={{
                      fontSize: '12px',
                      fontWeight: 600,
                      fontFamily: 'Inter, sans-serif',
                      color: '#0369a1'
                    }}>
                      Task Progress
                    </span>
                    {mainTaskProgress.percentage !== undefined && (
                      <span style={{
                        fontSize: '11px',
                        fontWeight: 600,
                        fontFamily: 'Inter, sans-serif',
                        color: '#0369a1',
                        backgroundColor: '#e0f2fe',
                        padding: '2px 8px',
                        borderRadius: '10px',
                      }}>
                        {mainTaskProgress.percentage}%
                      </span>
                    )}
                  </div>
                  <span style={{
                    fontSize: '11px',
                    fontFamily: 'Inter, sans-serif',
                    color: '#0369a1'
                  }}>
                    {isMainTaskExpanded ? 'Collapse' : 'Expand'}
                  </span>
                </button>

                {isMainTaskExpanded && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <InlineSpinner size="sm" />
                      <span style={{
                        fontSize: '12px',
                        fontWeight: 500,
                        fontFamily: 'Inter, sans-serif',
                        color: '#0369a1'
                      }}>
                        {mainTaskProgress.stage}
                      </span>
                    </div>

                    <p style={{
                      fontSize: '11px',
                      fontFamily: 'Inter, sans-serif',
                      color: '#0c4a6e',
                      margin: 0,
                      wordBreak: 'break-word',
                    }}>
                      {mainTaskProgress.message}
                    </p>

                    {mainTaskProgress.current !== undefined && mainTaskProgress.total !== undefined && (
                      <div style={{ marginTop: '4px' }}>
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          marginBottom: '4px'
                        }}>
                          <span style={{
                            fontSize: '10px',
                            fontFamily: 'Inter, sans-serif',
                            color: '#0369a1'
                          }}>
                            Progress: {mainTaskProgress.current} / {mainTaskProgress.total}
                          </span>
                        </div>
                        <div style={{
                          width: '100%',
                          height: '4px',
                          backgroundColor: '#e0f2fe',
                          borderRadius: '2px',
                          overflow: 'hidden',
                        }}>
                          <div style={{
                            width: `${mainTaskProgress.percentage || 0}%`,
                            height: '100%',
                            backgroundColor: '#0369a1',
                            transition: 'width 0.3s ease',
                          }} />
                        </div>
                      </div>
                    )}

                    {mainTaskProgress.toolName && (
                      <div style={{
                        marginTop: '4px',
                        padding: '6px 8px',
                        backgroundColor: '#e0f2fe',
                        borderRadius: '4px',
                      }}>
                        <span style={{
                          fontSize: '10px',
                          fontFamily: 'Inter, sans-serif',
                          color: '#075985',
                          fontWeight: 500,
                        }}>
                          🔧 Tool: {mainTaskProgress.toolName}
                        </span>
                      </div>
                    )}

                    {mainTaskProgress.deliverablesCreated !== undefined && mainTaskProgress.deliverablesCreated > 0 && (
                      <div style={{
                        marginTop: '4px',
                        padding: '6px 8px',
                        backgroundColor: '#dcfce7',
                        borderRadius: '4px',
                      }}>
                        <span style={{
                          fontSize: '10px',
                          fontFamily: 'Inter, sans-serif',
                          color: '#15803d',
                          fontWeight: 500,
                        }}>
                          ✅ {mainTaskProgress.deliverablesCreated} deliverable(s) created
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Assigned Agent */}
            <div>
              <label style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                <User style={{ width: '14px', height: '14px' }} />
                Assigned To
              </label>
              {isEditing ? (
                <select
                  value={assignedAgentId}
                  onChange={(e) => setAssignedAgentId(e.target.value)}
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
                  <option value="">No agent assigned</option>
                  {agents.map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {agent.name}
                    </option>
                  ))}
                </select>
              ) : (
                <div>
                  {task.assignedTo ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div
                        style={{
                          width: '24px',
                          height: '24px',
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, #a78bfa 0%, #60a5fa 100%)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '10px',
                          fontWeight: 600,
                          fontFamily: 'Inter, sans-serif',
                          color: '#ffffff',
                        }}
                      >
                        {task.assignedTo.name.substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <p style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0 }}>
                          {task.assignedTo.name}
                        </p>
                        <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
                          {task.assignedTo.role.replace('_', ' ')}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#d97706', backgroundColor: '#fef3c7', padding: '10px 12px', borderRadius: '6px', border: '1px solid #fde68a', margin: 0 }}>
                      ⚠️ No agent assigned - Assign an agent to start this task
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Priority */}
            <div>
              <label style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                <Flag style={{ width: '14px', height: '14px' }} />
                Priority
              </label>
              {isEditing ? (
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Task['priority'])}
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
              ) : (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '4px 10px',
                    borderRadius: '10px',
                    fontSize: '11px',
                    fontWeight: 600,
                    fontFamily: 'Inter, sans-serif',
                    backgroundColor: priorityBadge.backgroundColor,
                    color: priorityBadge.color,
                  }}
                >
                  {task.priority}
                </span>
              )}
            </div>

            {/* Deadline */}
            <div>
              <label style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                <Calendar style={{ width: '14px', height: '14px' }} />
                Deadline
              </label>
              {isEditing ? (
                <Input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  style={{ height: '38px', fontSize: '13px' }}
                  className="login-input"
                />
              ) : (
                <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
                  {task.deadline ? (
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Clock style={{ width: '12px', height: '12px' }} />
                      {new Date(task.deadline).toLocaleDateString()}
                    </span>
                  ) : (
                    <span>No deadline set</span>
                  )}
                </p>
              )}
            </div>

            {/* Task Result - Redirect to Deliverables */}
            {task.status === 'completed' && task.deliverables && task.deliverables.length > 0 && onViewDeliverable && (
              <div>
                <label style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'block', marginBottom: '6px' }}>
                  Research Deliverables
                </label>
                <div
                  style={{
                    padding: '16px',
                    backgroundColor: '#f0f9ff',
                    border: '1px solid #bfdbfe',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                  }}
                >
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--accent)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Package size={20} style={{ color: '#ffffff' }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <h4 style={{ fontSize: '13px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: '0 0 4px 0' }}>
                      Comprehensive Report Ready
                    </h4>
                    <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
                      View the complete research report with all findings and insights
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      onViewDeliverable();
                      onClose();
                    }}
                    style={{
                      padding: '8px 16px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: 'var(--accent)',
                      color: '#ffffff',
                      fontSize: '12px',
                      fontWeight: 500,
                      fontFamily: 'Inter, sans-serif',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      whiteSpace: 'nowrap',
                      boxShadow: '0px 4px 6px 0px inset rgba(255, 255, 255, 0.18)',
                    }}
                    className="login-button"
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#3538cd';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = '#6172f3';
                    }}
                  >
                    View Report →
                  </button>
                </div>
              </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', gap: '8px', paddingTop: '16px', marginTop: '16px', borderTop: '1px solid #e7e7e9' }}>
              {isEditing ? (
                <>
                  <button
                    onClick={handleSave}
                    disabled={updateTaskMutation.isPending}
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
                      cursor: updateTaskMutation.isPending ? 'not-allowed' : 'pointer',
                      opacity: updateTaskMutation.isPending ? 0.6 : 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      transition: 'all 0.2s',
                      boxShadow: '0px 4px 6px 0px inset rgba(255, 255, 255, 0.18)',
                    }}
                  >
                    {updateTaskMutation.isPending && <InlineSpinner size="sm" />}
                    Save Changes
                  </button>
                  <button
                    onClick={() => setIsEditing(false)}
                    style={{
                      height: '38px',
                      padding: '0 16px',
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
                </>
              ) : (
                <>
                  {task.status === 'pending' && assignedAgentId && (
                    <button
                      onClick={handleStartTask}
                      disabled={updateStatusMutation.isPending}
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
                        cursor: updateStatusMutation.isPending ? 'not-allowed' : 'pointer',
                        opacity: updateStatusMutation.isPending ? 0.6 : 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        transition: 'all 0.2s',
                        boxShadow: '0px 4px 6px 0px inset rgba(255, 255, 255, 0.18)',
                      }}
                    >
                      {updateStatusMutation.isPending && <InlineSpinner size="sm" />}
                      Start Task
                    </button>
                  )}
                  {task.status === 'in_progress' && (
                    <button
                      onClick={() => updateStatusMutation.mutate('completed')}
                      disabled={updateStatusMutation.isPending}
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
                        cursor: updateStatusMutation.isPending ? 'not-allowed' : 'pointer',
                        opacity: updateStatusMutation.isPending ? 0.6 : 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        transition: 'all 0.2s',
                        boxShadow: '0px 4px 6px 0px inset rgba(255, 255, 255, 0.18)',
                      }}
                    >
                      Mark Complete
                    </button>
                  )}
                  <button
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
                    Close
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Tab Content: Sub-tasks */}
        {activeTab === 'subtasks' && (
          <div style={{ marginTop: '16px' }}>
            {isLoadingSubTasks ? (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: '#636466' }}>
                <InlineSpinner size="lg" />
                <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', margin: 0 }}>Loading sub-tasks...</p>
              </div>
            ) : subTasks && subTasks.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {subTasks.map((subtask) => (
                  <div
                    key={subtask.id}
                    style={{
                      padding: '12px',
                      borderRadius: '6px',
                      border: '1px solid #e7e7e9',
                      backgroundColor: '#ffffff',
                      cursor: 'pointer',
                      transition: '0.2s',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.08)';
                      e.currentTarget.style.transform = 'translateY(-2px)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.boxShadow = 'none';
                      e.currentTarget.style.transform = 'translateY(0)';
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      {/* ✅ Edit Mode: Title Input */}
                      {editingSubtaskId === subtask.id ? (
                        <input
                          type="text"
                          value={editingSubtaskTitle}
                          onChange={(e) => setEditingSubtaskTitle(e.target.value)}
                          style={{
                            flex: 1,
                            padding: '6px 10px',
                            fontSize: '13px',
                            fontWeight: 600,
                            fontFamily: 'Inter, sans-serif',
                            color: '#0f1013',
                            border: '1px solid #6172f3',
                            borderRadius: '6px',
                            outline: 'none',
                            backgroundColor: '#ffffff',
                          }}
                          placeholder="Subtask title"
                          autoFocus
                        />
                      ) : (
                        <h4 style={{ fontSize: '13px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0, flex: 1 }}>
                          {subtask.title}
                        </h4>
                      )}
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          padding: '2px 8px',
                          borderRadius: '10px',
                          fontSize: '11px',
                          fontWeight: 600,
                          fontFamily: 'Inter, sans-serif',
                          ...getBadgeColors(subtask.status),
                        }}
                      >
                        {subtask.status}
                      </span>
                      {/* ✅ Edit & Regenerate Buttons */}
                      {editingSubtaskId === subtask.id ? (
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              updateSubtaskMutation.mutate({
                                subtaskId: subtask.id,
                                title: editingSubtaskTitle,
                                description: editingSubtaskDescription,
                                regenerate: shouldRegenerateAfterUpdate,
                              });
                            }}
                            disabled={updateSubtaskMutation.isPending}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: '4px 8px',
                              borderRadius: '6px',
                              backgroundColor: '#10B981',
                              border: '1px solid #10B981',
                              color: '#ffffff',
                              cursor: updateSubtaskMutation.isPending ? 'not-allowed' : 'pointer',
                              opacity: updateSubtaskMutation.isPending ? 0.5 : 1,
                              transition: 'all 0.2s',
                            }}
                            title="Save changes"
                          >
                            <Check style={{ width: '14px', height: '14px' }} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingSubtaskId(null);
                              setEditingSubtaskTitle('');
                              setEditingSubtaskDescription('');
                              setShouldRegenerateAfterUpdate(false);
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: '4px 8px',
                              borderRadius: '6px',
                              backgroundColor: '#ffffff',
                              border: '1px solid #e7e7e9',
                              color: '#636466',
                              cursor: 'pointer',
                              transition: 'all 0.2s',
                            }}
                            title="Cancel"
                          >
                            <X style={{ width: '14px', height: '14px' }} />
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingSubtaskId(subtask.id);
                              setEditingSubtaskTitle(subtask.title);
                              setEditingSubtaskDescription(subtask.description || '');
                              setShouldRegenerateAfterUpdate(false); // Reset checkbox
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: '4px 8px',
                              borderRadius: '6px',
                              backgroundColor: '#ffffff',
                              border: '1px solid #e7e7e9',
                              color: '#636466',
                              cursor: 'pointer',
                              transition: 'all 0.2s',
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.backgroundColor = '#f8f9fa';
                              e.currentTarget.style.borderColor = '#6172f3';
                              e.currentTarget.style.color = '#6172f3';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor = '#ffffff';
                              e.currentTarget.style.borderColor = '#e7e7e9';
                              e.currentTarget.style.color = '#636466';
                            }}
                            title="Edit subtask"
                          >
                            <Edit2 style={{ width: '14px', height: '14px' }} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm('Are you sure you want to regenerate this subtask? The current result will be cleared and the agent will recreate it.')) {
                                regenerateSubtaskMutation.mutate(subtask.id);
                              }
                            }}
                            disabled={regenerateSubtaskMutation.isPending || !subtask.assignedTo}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: '4px 8px',
                              borderRadius: '6px',
                              backgroundColor: '#ffffff',
                              border: '1px solid #e7e7e9',
                              color: '#636466',
                              cursor: regenerateSubtaskMutation.isPending || !subtask.assignedTo ? 'not-allowed' : 'pointer',
                              opacity: regenerateSubtaskMutation.isPending || !subtask.assignedTo ? 0.5 : 1,
                              transition: 'all 0.2s',
                            }}
                            onMouseEnter={(e) => {
                              if (!regenerateSubtaskMutation.isPending && subtask.assignedTo) {
                                e.currentTarget.style.backgroundColor = '#fef3c7';
                                e.currentTarget.style.borderColor = '#F59E0B';
                                e.currentTarget.style.color = '#F59E0B';
                              }
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor = '#ffffff';
                              e.currentTarget.style.borderColor = '#e7e7e9';
                              e.currentTarget.style.color = '#636466';
                            }}
                            title={!subtask.assignedTo ? 'No agent assigned' : 'Regenerate subtask'}
                          >
                            <RotateCcw style={{ width: '14px', height: '14px' }} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* ✅ BLOCKED REASON - Show why task is blocked */}
                    {subtask.status === 'blocked' && subtask.blockedReason && (
                      <div style={{
                        marginTop: '8px',
                        padding: '8px 12px',
                        backgroundColor: '#fef2f2',
                        border: '1px solid #fecaca',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px'
                      }}>
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: '2px' }}>
                          <circle cx="12" cy="12" r="10"></circle>
                          <line x1="12" y1="8" x2="12" y2="12"></line>
                          <line x1="12" y1="16" x2="12.01" y2="16"></line>
                        </svg>
                        <div style={{ flex: 1 }}>
                          <p style={{ fontSize: '11px', fontWeight: 600, color: '#991b1b', margin: '0 0 2px', fontFamily: 'Inter, sans-serif' }}>
                            Task Blocked
                          </p>
                          <p style={{ fontSize: '11px', color: '#dc2626', margin: 0, fontFamily: 'Inter, sans-serif', lineHeight: 1.5 }}>
                            {subtask.blockedReason}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* ✅ Edit Mode: Description Textarea */}
                    {editingSubtaskId === subtask.id ? (
                      <>
                        <textarea
                          value={editingSubtaskDescription}
                          onChange={(e) => setEditingSubtaskDescription(e.target.value)}
                          style={{
                            width: '100%',
                            minHeight: '60px',
                            padding: '8px 10px',
                            fontSize: '12px',
                            fontFamily: 'Inter, sans-serif',
                            color: '#0f1013',
                            border: '1px solid #6172f3',
                            borderRadius: '6px',
                            outline: 'none',
                            backgroundColor: '#ffffff',
                            resize: 'vertical',
                            marginBottom: '8px',
                          }}
                          placeholder="Subtask description (optional)"
                        />
                        {/* ✅ Regenerate Checkbox */}
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '8px 10px',
                          backgroundColor: '#fef3c7',
                          border: '1px solid #F59E0B',
                          borderRadius: '6px',
                          marginBottom: '8px',
                        }}>
                          <input
                            type="checkbox"
                            id={`regenerate-${subtask.id}`}
                            checked={shouldRegenerateAfterUpdate}
                            onChange={(e) => setShouldRegenerateAfterUpdate(e.target.checked)}
                            style={{
                              width: '16px',
                              height: '16px',
                              cursor: 'pointer',
                              accentColor: '#F59E0B',
                            }}
                          />
                          <label
                            htmlFor={`regenerate-${subtask.id}`}
                            style={{
                              fontSize: '12px',
                              fontFamily: 'Inter, sans-serif',
                              color: '#92400e',
                              cursor: 'pointer',
                              margin: 0,
                              flex: 1,
                            }}
                          >
                            Regenerate subtask after update
                            <span style={{ fontSize: '11px', color: '#a16207', marginLeft: '4px' }}>
                              (Will reset status and trigger agent)
                            </span>
                          </label>
                        </div>
                      </>
                    ) : (
                      subtask.description && (
                        <p style={{
                          fontSize: '12px',
                          fontFamily: 'Inter, sans-serif',
                          color: '#636466',
                          margin: '0 0 8px',
                          wordBreak: 'break-word',
                          whiteSpace: 'pre-wrap',
                          overflowWrap: 'break-word',
                        }}>
                          {subtask.description}
                        </p>
                      )
                    )}

                    {/* ✅ PRODUCTION: Progress Tracking UI - Show for in_progress or completed tasks */}
                    {/* 🔥 FIX: Always show progress section for in_progress/completed, even if no progress data yet */}
                    {(() => {
                      // Normalize status (handle both 'in_progress' and 'in progress')
                      const normalizedStatus = subtask.status?.toLowerCase().replace(/\s+/g, '_');
                      const shouldShowProgress = normalizedStatus === 'in_progress' || normalizedStatus === 'completed';

                      // Debug logging
                      if (normalizedStatus === 'in_progress' || normalizedStatus === 'completed') {
                        console.log('📊 Rendering progress section for subtask:', {
                          subtaskId: subtask.id,
                          status: subtask.status,
                          normalizedStatus,
                          hasProgress: !!subtaskProgress[subtask.id],
                          isExpanded: expandedSubtasks.has(subtask.id),
                        });
                      }

                      if (!shouldShowProgress) return null;

                      return (
                        <div style={{ marginTop: '8px', marginBottom: '8px' }}>
                          <button
                            onClick={() => {
                              setExpandedSubtasks(prev => {
                                const newSet = new Set(prev);
                                if (newSet.has(subtask.id)) {
                                  newSet.delete(subtask.id);
                                } else {
                                  newSet.add(subtask.id);
                                }
                                return newSet;
                              });
                            }}
                            style={{
                              width: '100%',
                              padding: '8px 12px',
                              backgroundColor: subtask.status === 'completed' ? '#dcfce7' : '#eff6ff',
                              border: subtask.status === 'completed' ? '1px solid #86efac' : '1px solid #bfdbfe',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              fontFamily: 'Inter, sans-serif',
                              fontSize: '11px',
                              transition: 'all 0.2s',
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.backgroundColor = subtask.status === 'completed' ? '#bbf7d0' : '#dbeafe';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor = subtask.status === 'completed' ? '#dcfce7' : '#eff6ff';
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                              {subtask.status === 'completed' ? (
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  width="14"
                                  height="14"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="#16a34a"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <polyline points="20 6 9 17 4 12"></polyline>
                                </svg>
                              ) : (
                                <InlineSpinner size="sm" />
                              )}
                              <span style={{ color: subtask.status === 'completed' ? '#15803d' : '#1e40af', fontWeight: 500 }}>
                                {subtaskProgress[subtask.id]?.message || (subtask.status === 'completed' ? 'Completed' : 'Processing...')}
                              </span>
                              {/* Show percentage if available */}
                              {subtaskProgress[subtask.id]?.percentage !== undefined && (
                                <span style={{ color: subtask.status === 'completed' ? '#15803d' : '#1e40af', fontSize: '10px', opacity: 0.8 }}>
                                  ({subtask.status === 'completed' ? 100 : subtaskProgress[subtask.id].percentage}%)
                                </span>
                              )}
                            </div>
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke={subtask.status === 'completed' ? '#16a34a' : '#2563eb'}
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{
                                transform: expandedSubtasks.has(subtask.id) ? 'rotate(180deg)' : 'rotate(0deg)',
                                transition: 'transform 0.2s',
                              }}
                            >
                              <polyline points="6 9 12 15 18 9"></polyline>
                            </svg>
                          </button>

                          {expandedSubtasks.has(subtask.id) && (
                            <div style={{
                              marginTop: '8px',
                              padding: '12px',
                              backgroundColor: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              borderRadius: '6px',
                              fontSize: '11px',
                              fontFamily: 'Inter, sans-serif',
                              maxHeight: '400px',
                              overflowY: 'auto',
                            }}>
                              {/* Current Status Summary */}
                              {subtaskProgress[subtask.id] && (
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '12px', paddingBottom: '12px', borderBottom: '1px solid #e2e8f0' }}>
                                  <div>
                                    <span style={{ color: '#64748b', display: 'block', marginBottom: '2px', fontSize: '10px' }}>Stage:</span>
                                    <span style={{ color: '#0f172a', fontWeight: 500 }}>
                                      {subtaskProgress[subtask.id].stage?.replace(/_/g, ' ') || (subtask.status === 'completed' ? 'Completed' : 'Processing')}
                                    </span>
                                  </div>
                                  {subtaskProgress[subtask.id].percentage !== undefined && (
                                    <div>
                                      <span style={{ color: '#64748b', display: 'block', marginBottom: '2px', fontSize: '10px' }}>Progress:</span>
                                      <span style={{ color: '#0f172a', fontWeight: 500 }}>
                                        {subtask.status === 'completed' ? 100 : subtaskProgress[subtask.id].percentage}%
                                      </span>
                                    </div>
                                  )}
                                  {subtaskProgress[subtask.id].toolName && (
                                    <div>
                                      <span style={{ color: '#64748b', display: 'block', marginBottom: '2px', fontSize: '10px' }}>Tool:</span>
                                      <span style={{ color: '#0f172a', fontWeight: 500 }}>
                                        {subtaskProgress[subtask.id].toolName?.replace(/_/g, ' ')}
                                      </span>
                                    </div>
                                  )}
                                  {subtaskProgress[subtask.id].current !== undefined && subtaskProgress[subtask.id].total !== undefined && (
                                    <div>
                                      <span style={{ color: '#64748b', display: 'block', marginBottom: '2px', fontSize: '10px' }}>Items:</span>
                                      <span style={{ color: '#0f172a', fontWeight: 500 }}>
                                        {subtask.status === 'completed' ? subtaskProgress[subtask.id].total : subtaskProgress[subtask.id].current} / {subtaskProgress[subtask.id].total}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* ✅ Completed Subtask: Show Result & Deliverables */}
                              {subtask.status === 'completed' && (
                                <div style={{ marginBottom: '12px' }}>
                                  {/* Subtask Result */}
                                  {subtask.result && (
                                    <div style={{ marginBottom: '12px' }}>
                                      <div style={{ fontSize: '10px', fontWeight: 600, color: '#64748b', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                        Result
                                      </div>
                                      <div style={{
                                        padding: '10px',
                                        backgroundColor: '#f0fdf4',
                                        border: '1px solid #bbf7d0',
                                        borderRadius: '6px',
                                        fontSize: '11px',
                                        color: '#15803d',
                                        lineHeight: '1.5',
                                        whiteSpace: 'pre-wrap',
                                        wordBreak: 'break-word',
                                      }}>
                                        {subtask.result}
                                      </div>
                                    </div>
                                  )}

                                  {/* Deliverables */}
                                  <SubtaskDeliverables subtaskId={subtask.id} />
                                </div>
                              )}

                              {/* Progress Timeline */}
                              {subtaskProgressHistory[subtask.id] && subtaskProgressHistory[subtask.id].length > 0 && (
                                <div>
                                  <div style={{ fontSize: '10px', fontWeight: 600, color: '#64748b', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                    Progress Timeline
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    {subtaskProgressHistory[subtask.id].map((event, idx) => {
                                      const getEventIcon = () => {
                                        switch (event.type) {
                                          case 'success':
                                            return (
                                              <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                                                <polyline points="20 6 9 17 4 12"></polyline>
                                              </svg>
                                            );
                                          case 'warning':
                                            return (
                                              <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                                                <path d="M12 9v4"></path>
                                                <path d="M12 17h.01"></path>
                                                <circle cx="12" cy="12" r="10"></circle>
                                              </svg>
                                            );
                                          case 'error':
                                            return (
                                              <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                                                <circle cx="12" cy="12" r="10"></circle>
                                                <line x1="12" y1="8" x2="12" y2="12"></line>
                                                <line x1="12" y1="16" x2="12.01" y2="16"></line>
                                              </svg>
                                            );
                                          default:
                                            return (
                                              <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#3b82f6', flexShrink: 0 }}></div>
                                            );
                                        }
                                      };

                                      const getEventColor = () => {
                                        switch (event.type) {
                                          case 'success': return '#16a34a';
                                          case 'warning': return '#f59e0b';
                                          case 'error': return '#dc2626';
                                          default: return '#3b82f6';
                                        }
                                      };

                                      const timeAgo = Math.round((Date.now() - event.timestamp) / 1000);
                                      const timeText = timeAgo < 60 ? `${timeAgo}s ago` : timeAgo < 3600 ? `${Math.round(timeAgo / 60)}m ago` : `${Math.round(timeAgo / 3600)}h ago`;

                                      return (
                                        <div
                                          key={idx}
                                          style={{
                                            display: 'flex',
                                            alignItems: 'flex-start',
                                            gap: '8px',
                                            padding: '6px 8px',
                                            backgroundColor: idx % 2 === 0 ? '#ffffff' : 'transparent',
                                            borderRadius: '4px',
                                            borderLeft: `2px solid ${getEventColor()}`,
                                          }}
                                        >
                                          <div style={{ marginTop: '2px' }}>
                                            {getEventIcon()}
                                          </div>
                                          <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '2px' }}>
                                              <span style={{ color: '#0f172a', fontWeight: 500, fontSize: '11px' }}>
                                                {event.message}
                                              </span>
                                              <span style={{ color: '#94a3b8', fontSize: '9px', flexShrink: 0 }}>
                                                {timeText}
                                              </span>
                                            </div>
                                            {event.percentage !== undefined && (
                                              <div style={{ marginTop: '4px' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                  <div style={{ flex: 1, height: '4px', backgroundColor: '#e2e8f0', borderRadius: '2px', overflow: 'hidden' }}>
                                                    <div
                                                      style={{
                                                        height: '100%',
                                                        backgroundColor: getEventColor(),
                                                        width: `${event.percentage}%`,
                                                        transition: 'width 0.3s ease',
                                                      }}
                                                    />
                                                  </div>
                                                  <span style={{ color: '#64748b', fontSize: '9px', minWidth: '35px', textAlign: 'right' }}>
                                                    {event.percentage}%
                                                  </span>
                                                </div>
                                              </div>
                                            )}
                                            {event.current !== undefined && event.total !== undefined && (
                                              <div style={{ marginTop: '4px', fontSize: '10px', color: '#64748b' }}>
                                                {event.current} of {event.total} completed
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* Fallback if no history yet */}
                              {(!subtaskProgressHistory[subtask.id] || subtaskProgressHistory[subtask.id].length === 0) && (
                                <div style={{ padding: '12px', textAlign: 'center', color: '#94a3b8', fontSize: '10px' }}>
                                  Progress events will appear here as the task executes...
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '11px', color: '#939395' }}>
                      {subtask.priority && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Flag style={{ width: '10px', height: '10px' }} />
                          {subtask.priority}
                        </span>
                      )}
                      {subtask.assignedTo && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <User style={{ width: '10px', height: '10px' }} />
                          {subtask.assignedTo.name}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: '#636466' }}>
                <ListChecks style={{ width: '48px', height: '48px', margin: '0 auto 12px', opacity: 0.2 }} />
                <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', margin: '0 0 4px' }}>No sub-tasks yet</p>
                <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', margin: 0 }}>
                  Sub-tasks will be automatically generated when the task planning feature is enabled
                </p>
              </div>
            )}
          </div>
        )}

        {/* Tab Content: Deliverable */}

        {/* Tab Content: Sources */}
        {activeTab === 'sources' && (
          <div style={{ marginTop: '16px' }}>
            <h3 style={{ fontSize: '13px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Globe style={{ width: '14px', height: '14px' }} />
              Research Sources
            </h3>

            {isLoadingSources ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 0' }}>
                <InlineSpinner size="lg" />
              </div>
            ) : researchSources && researchSources.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '400px', overflowY: 'auto' }}>
                {researchSources.map((source) => (
                  <div
                    key={source.id}
                    style={{
                      padding: '12px',
                      border: '1px solid #e7e7e9',
                      borderRadius: '6px',
                      backgroundColor: '#ffffff',
                      transition: 'all 0.2s',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#f8f9ff';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = '#ffffff';
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'start', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
                      <h4 style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0, flex: 1 }}>
                        {source.title}
                      </h4>
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: '#6172f3', flexShrink: 0 }}
                      >
                        <ExternalLink style={{ width: '14px', height: '14px' }} />
                      </a>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#636466', marginBottom: '8px' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Globe style={{ width: '12px', height: '12px' }} />
                        {source.metadata?.domain || new URL(source.url).hostname}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <User style={{ width: '12px', height: '12px' }} />
                        {source.agent?.name}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock style={{ width: '12px', height: '12px' }} />
                        {new Date(source.accessedAt).toLocaleDateString()}
                      </span>
                    </div>

                    {source.metadata?.searchQuery && (
                      <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid #e7e7e9' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            padding: '2px 8px',
                            borderRadius: '10px',
                            fontSize: '10px',
                            fontWeight: 500,
                            fontFamily: 'Inter, sans-serif',
                            backgroundColor: '#f3f4f6',
                            color: '#6b7280',
                          }}
                        >
                          Query: {source.metadata.searchQuery}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '40px 0', color: '#636466' }}>
                <Search style={{ width: '48px', height: '48px', margin: '0 auto 12px', opacity: 0.2 }} />
                <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', margin: '0 0 4px' }}>No research sources yet</p>
                <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', margin: 0 }}>
                  Sources will appear here when the agent researches information for this task
                </p>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * ✅ NEW: SubtaskDeliverables Component
 * Displays deliverables created by a subtask (quality only, no click)
 */
function SubtaskDeliverables({ subtaskId }: { subtaskId: string }) {
  const { data: deliverables, isLoading } = useQuery({
    queryKey: ['deliverables', 'task', subtaskId],
    queryFn: () => deliverableApi.getByTaskId(subtaskId),
    staleTime: 30000, // Cache for 30 seconds
  });

  if (isLoading) {
    return (
      <div style={{ textAlign: 'center', padding: '12px', color: '#94a3b8', fontSize: '10px' }}>
        Loading deliverables...
      </div>
    );
  }

  if (!deliverables || deliverables.length === 0) {
    return null; // Don't show anything if no deliverables
  }

  // Filter deliverables that have quality scores
  const deliverablesWithQuality = deliverables.filter(d => d.qualityScore !== null && d.qualityScore !== undefined);

  if (deliverablesWithQuality.length === 0) {
    return null; // Don't show anything if no quality scores
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {deliverablesWithQuality.map((deliverable) => (
        <div key={deliverable.id}>
          {deliverable.qualityScore && (
            <QualityBadge
              score={deliverable.qualityScore}
              level={deliverable.qualityLevel}
              reviewFeedback={deliverable.reviewFeedback}
              reviewedAt={deliverable.reviewedAt}
              autoReviewed={deliverable.autoReviewed}
            />
          )}
        </div>
      ))}
    </div>
  );
}
