import { useState, useEffect } from 'react';
import { wsClient } from '@/lib/websocket';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';

export interface ActiveTask {
  id: string;
  title: string;
  status: string;
  startedAt: Date;
  progress?: number;
  currentMessage?: string;
  stage?: string;
  agentName?: string;
  agentRole?: string;
  deliverables?: { type: string; title: string }[];
  taskTitle?: string;
}

interface RecentCompletion {
  id: string;
  title: string;
  completedAt: Date;
  type: string;
}

interface ActivityState {
  activeCount: number;
  activeTasks: ActiveTask[];
  recentCompletions: RecentCompletion[];
  hasNewActivity: boolean;
}

export function useActiveAgents() {
  const { currentWorkspace } = useWorkspaceStore();
  const [activity, setActivity] = useState<ActivityState>({
    activeCount: 0,
    activeTasks: [],
    recentCompletions: [],
    hasNewActivity: false,
  });

  useEffect(() => {
    if (!currentWorkspace?.id) return;

    const workspaceId = currentWorkspace.id;

    // Listen for task progress (active tasks)
    const handleTaskProgress = (data: any) => {
      if (!data || !data.taskId) return;
      const { taskId, stage, message, percentage } = data;

      setActivity(prev => {
        const existingIndex = prev.activeTasks.findIndex(t => t.id === taskId);
        const existing = existingIndex >= 0 ? prev.activeTasks[existingIndex] : null;

        const task: ActiveTask = {
          id: taskId,
          title: message || stage || 'Processing...',
          status: 'in_progress',
          startedAt: existing?.startedAt || new Date(),
          progress: percentage,
          currentMessage: message,
          // New fields
          stage: data.progress?.stage || stage,
          agentName: data.agentName || existing?.agentName,
          agentRole: data.agentRole || existing?.agentRole,
          deliverables: existing?.deliverables || [],
          // Keep original task title stable — don't overwrite with progress messages
          taskTitle: existing?.taskTitle || data.taskTitle || message || stage || 'Processing...',
        };

        const newActiveTasks = existingIndex >= 0
          ? prev.activeTasks.map((t, i) => i === existingIndex ? task : t)
          : [...prev.activeTasks, task];

        return {
          ...prev,
          activeTasks: newActiveTasks,
          activeCount: newActiveTasks.length,
        };
      });
    };

    // Listen for task completion
    const handleTaskCompleted = (data: any) => {
      if (!data || !data.taskId) return;
      const { taskId, task } = data;

      setActivity(prev => {
        const newActiveTasks = prev.activeTasks.filter(t => t.id !== taskId);

        const completion: RecentCompletion = {
          id: taskId,
          title: task?.title || 'Product brief completed',
          completedAt: new Date(),
          type: 'task',
        };

        const newRecentCompletions = [completion, ...prev.recentCompletions].slice(0, 5);

        return {
          ...prev,
          activeTasks: newActiveTasks,
          activeCount: newActiveTasks.length,
          recentCompletions: newRecentCompletions,
          hasNewActivity: true,
        };
      });
    };

    // Listen for deliverable creation — also attach to matching active task
    const handleDeliverableCreated = (data: any) => {
      if (!data || !data.deliverable || !data.deliverable.id) return;
      const { deliverable } = data;

      setActivity(prev => {
        // Attach deliverable to matching active task
        const newActiveTasks = prev.activeTasks.map(t => {
          if (t.id === data.taskId) {
            return {
              ...t,
              deliverables: [
                ...(t.deliverables || []),
                { type: deliverable.type || 'deliverable', title: deliverable.title || 'Deliverable' },
              ],
            };
          }
          return t;
        });

        const completion: RecentCompletion = {
          id: deliverable.id,
          title: deliverable.title || 'Deliverable created',
          completedAt: new Date(),
          type: 'deliverable',
        };

        const newRecentCompletions = [completion, ...prev.recentCompletions].slice(0, 5);

        return {
          ...prev,
          activeTasks: newActiveTasks,
          recentCompletions: newRecentCompletions,
          hasNewActivity: true,
        };
      });
    };

    // Subscribe to WebSocket events
    wsClient.on('task_progress', handleTaskProgress);
    wsClient.on('task_completed', handleTaskCompleted);
    wsClient.on('deliverable_created', handleDeliverableCreated);

    // Join workspace room
    if (wsClient.isConnected()) {
      wsClient.joinWorkspace(workspaceId);
    }

    // Cleanup
    return () => {
      wsClient.off('task_progress', handleTaskProgress);
      wsClient.off('task_completed', handleTaskCompleted);
      wsClient.off('deliverable_created', handleDeliverableCreated);
      wsClient.leaveWorkspace(workspaceId);
    };
  }, [currentWorkspace?.id]);

  // Clear notification dot
  const clearNotifications = () => {
    setActivity(prev => ({
      ...prev,
      hasNewActivity: false,
    }));
  };

  return {
    ...activity,
    clearNotifications,
  };
}
