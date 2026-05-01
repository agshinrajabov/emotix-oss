import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/api/client';
import { wsClient } from '@/lib/websocket';
import { COMPLETION_SOUND } from '@/lib/sounds';

export interface WorkflowExecution {
  id: string;
  projectId: string;
  templateId: string;
  status: 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'stopped';
  nodes: any[];
  edges: any[];
  nodeStates: Record<string, any>;
  context: any;
  activeNodeIds: string[];
  stats: any;
}

export function useWorkflowExecution(projectId: string) {
  const [execution, setExecution] = useState<WorkflowExecution | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch active execution
  const fetchExecution = useCallback(async () => {
    if (!projectId) return;

    try {
      setLoading(true);
      const response = await apiClient.get(`/api/workflows/executions/project/${projectId}`);
      setExecution(response.data);
    } catch (err: any) {
      if (err.response?.status === 404) {
        setExecution(null);
      } else {
        console.error('Failed to fetch workflow execution:', err);
        setError('Failed to load workflow status');
      }
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  // Initial fetch
  useEffect(() => {
    fetchExecution();
  }, [fetchExecution]);

  // WebSocket subscriptions
  useEffect(() => {
    if (!projectId || !execution) return;

    const handleStatusChanged = (data: any) => {
      if (data.executionId === execution.id) {
        setExecution(prev => prev ? { ...prev, status: data.status } : null);
      }
    };

    const handleNodeStarted = (data: any) => {
      if (data.executionId === execution.id) {
        fetchExecution(); // Refetch for full state or manually update local state
      }
    };

    const handleNodeCompleted = (data: any) => {
      if (data.executionId === execution.id) {
        fetchExecution();
      }
    };

    const handleWorkflowCompleted = (data: any) => {
      if (data.executionId === execution.id) {
        console.log('🎉 Workflow completed!', data);

        // Play completion sound
        try {
          const audio = new Audio(COMPLETION_SOUND);
          audio.volume = 0.5;
          audio.play().catch(() => {}); // Ignore autoplay restrictions
        } catch (e) {
          // Audio not supported
        }

        // Show browser notification (if permitted)
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Workflow Complete! 🎉', {
            body: `Your workflow has finished successfully.`,
            icon: '/favicon.ico'
          });
        }

        // Dispatch custom event for UI to show toast/modal
        window.dispatchEvent(new CustomEvent('workflow-completed', {
          detail: { executionId: execution.id, stats: data.stats }
        }));

        setExecution(prev => prev ? {
          ...prev,
          status: 'completed',
          stats: data.stats
        } : null);
        // Refetch to get final state
        fetchExecution();
      }
    };

    const handleWorkflowFailed = (data: any) => {
      if (data.workflowExecutionId === execution.id) {
        console.error('❌ Workflow failed!', data);

        // Show browser notification (if permitted)
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Workflow Failed ❌', {
            body: data.errorMessage || 'Your workflow encountered an error.',
            icon: '/favicon.ico'
          });
        }

        // Dispatch custom event for UI to show error toast/modal
        window.dispatchEvent(new CustomEvent('workflow-failed', {
          detail: {
            executionId: execution.id,
            errorMessage: data.errorMessage,
            failedTaskId: data.failedTaskId
          }
        }));

        setExecution(prev => prev ? {
          ...prev,
          status: 'failed'
        } : null);
        setError(data.errorMessage || 'Workflow failed');

        // Refetch to get final state
        fetchExecution();
      }
    };

    wsClient.on('workflow:status_changed', handleStatusChanged);
    wsClient.on('workflow:node_started', handleNodeStarted);
    wsClient.on('workflow:node_completed', handleNodeCompleted);
    wsClient.on('workflow:completed', handleWorkflowCompleted);
    wsClient.on('workflow:failed', handleWorkflowFailed);
    wsClient.on('workflow:paused', fetchExecution);
    wsClient.on('workflow:resumed', fetchExecution);
    wsClient.on('workflow:stopped', fetchExecution);

    return () => {
      wsClient.off('workflow:status_changed', handleStatusChanged);
      wsClient.off('workflow:node_started', handleNodeStarted);
      wsClient.off('workflow:node_completed', handleNodeCompleted);
      wsClient.off('workflow:completed', handleWorkflowCompleted);
      wsClient.off('workflow:failed', handleWorkflowFailed);
      wsClient.off('workflow:paused', fetchExecution);
      wsClient.off('workflow:resumed', fetchExecution);
      wsClient.off('workflow:stopped', fetchExecution);
    };
  }, [projectId, execution?.id, fetchExecution]);

  const startWorkflow = async (templateId: string) => {
    try {
      const response = await apiClient.post('/api/workflows/executions', {
        projectId,
        templateId
      });
      
      const newExecution = response.data;
      setExecution(newExecution);
      return newExecution;
    } catch (err) {
      console.error(err);
      throw err;
    }
  };

  const pauseWorkflow = async () => {
    if (!execution) return;
    try {
      await apiClient.post(`/api/workflows/executions/${execution.id}/pause`);
      // State update handled by WS or next fetch
    } catch (err) {
      console.error(err);
    }
  };

  const resumeWorkflow = async (feedback?: string) => {
    if (!execution) return;
    try {
      await apiClient.post(`/api/workflows/executions/${execution.id}/resume`, {
        feedback
      });
    } catch (err) {
      console.error(err);
    }
  };

  const stopWorkflow = async () => {
    if (!execution) return;
    try {
      await apiClient.post(`/api/workflows/executions/${execution.id}/stop`);
    } catch (err) {
      console.error(err);
    }
  };

  return {
    execution,
    loading,
    error,
    startWorkflow,
    pauseWorkflow,
    resumeWorkflow,
    stopWorkflow,
    refreshReference: fetchExecution
  };
}
