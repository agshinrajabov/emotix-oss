'use client';

import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { DndContext, DragEndEvent, closestCenter } from '@dnd-kit/core';
import { wsClient } from '@/lib/websocket';
import { projectApi } from '@/lib/api/projects';
import { workspaceApi } from '@/lib/api/workspaces';
import { getUsage } from '@/lib/api/usage';
import { Workspace } from '@/types';
import { Plus, Briefcase } from 'lucide-react';
import { CreateProjectModal } from './CreateProjectModal';
import { CreateTaskModal } from './CreateTaskModal';
import { TaskDetailsModal } from './TaskDetailsModal';
import { KanbanColumn } from './KanbanColumn';
import { Task } from '@/types';
import { toast } from 'sonner';

interface ProjectBoardProps {
  workspace: Workspace;
  onViewDeliverable?: () => void;
}

export function ProjectBoard({ workspace, onViewDeliverable }: ProjectBoardProps) {
  const queryClient = useQueryClient();
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  // Fetch projects for workspace
  const { data: projects = [], isLoading: projectsLoading } = useQuery({
    queryKey: ['projects', workspace.id],
    queryFn: () => projectApi.getByWorkspace(workspace.id),
  });

  // WebSocket listeners for real-time task updates with AGGRESSIVE refetching
  useEffect(() => {
    const handleTaskPlanCreated = (_data: any) => {
      queryClient.refetchQueries({
        queryKey: ['projects', workspace.id],
        type: 'all',
      });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    };

    const handleTaskUpdate = (data: any) => {
      queryClient.refetchQueries({
        queryKey: ['projects', workspace.id],
        type: 'all',
      });

      if (data.parentTaskId) {
        queryClient.refetchQueries({
          queryKey: ['subtasks', data.parentTaskId],
          type: 'all',
        });
      }

      queryClient.refetchQueries({
        predicate: (query) => query.queryKey[0] === 'subtasks',
        type: 'all',
      });

      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['subtasks'] });
    };

    const handleTaskCompleted = (data: any) => {
      queryClient.refetchQueries({
        queryKey: ['projects', workspace.id],
        type: 'all',
      });

      if (data.parentTaskId) {
        queryClient.refetchQueries({
          queryKey: ['subtasks', data.parentTaskId],
          type: 'all',
        });
      }

      queryClient.refetchQueries({
        predicate: (query) => query.queryKey[0] === 'subtasks',
        type: 'all',
      });

      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['subtasks'] });
    };

    const handleDeliverableCreated = (_data: any) => {
      queryClient.refetchQueries({
        predicate: (query) => query.queryKey[0] === 'deliverables',
        type: 'all',
      });

      queryClient.invalidateQueries({ queryKey: ['deliverables'] });
    };

    // ✅ NEW: Handle task deleted - INSTANT UI update via WebSocket
    const handleTaskDeleted = (data: { taskId: string; projectId: string }) => {
      // Optimistically remove task from cache immediately
      queryClient.setQueryData(['projects', workspace.id], (oldData: any) => {
        if (!oldData) return oldData;

        return oldData.map((project: any) => {
          if (project.id === data.projectId) {
            return {
              ...project,
              tasks: project.tasks?.filter((task: any) => task.id !== data.taskId) || [],
            };
          }
          return project;
        });
      });

      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['subtasks'] });
    };

    wsClient.on('task_plan_created', handleTaskPlanCreated);
    wsClient.on('task_update', handleTaskUpdate);
    wsClient.on('task_completed', handleTaskCompleted);
    wsClient.on('deliverable_created', handleDeliverableCreated);
    wsClient.on('task_deleted', handleTaskDeleted); // ✅ NEW

    return () => {
      wsClient.off('task_plan_created', handleTaskPlanCreated);
      wsClient.off('task_update', handleTaskUpdate);
      wsClient.off('task_completed', handleTaskCompleted);
      wsClient.off('deliverable_created', handleDeliverableCreated);
      wsClient.off('task_deleted', handleTaskDeleted); // ✅ NEW
    };
  }, [workspace.id, queryClient]);

  // Fetch workspace with agents
  const { data: workspaceData } = useQuery({
    queryKey: ['workspace-detail', workspace.id],
    queryFn: () => workspaceApi.getById(workspace.id),
  });

  const agents = workspaceData?.agents || [];

  const handleCreateTask = async (projectId: string) => {
    try {
      const usage = await getUsage(workspace.id);
      if (usage.usage.tasks.current >= usage.usage.tasks.limit) {
        toast.error(`Monthly task limit reached (${usage.usage.tasks.limit}). Upgrade or wait until next month.`);
        return;
      }
      setSelectedProjectId(projectId);
      setIsCreateTaskOpen(true);
    } catch (error) {
      setSelectedProjectId(projectId);
      setIsCreateTaskOpen(true);
    }
  };

  if (projectsLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">Loading projects...</p>
      </div>
    );
  }

  return (
    <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Minimal Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid #e7e7e9' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <Briefcase style={{ width: '20px', height: '20px', color: '#636466' }} />
            <h2 style={{ fontSize: '18px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0 }}>
              Projects
            </h2>
          </div>
          <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
            Manage projects and assign tasks
          </p>
        </div>
        <button
          onClick={async () => {
            try {
              const usage = await getUsage(workspace.id);
              if (usage.usage.projects.current >= usage.usage.projects.limit) {
                toast.error(`Project limit reached (${usage.usage.projects.limit}). Upgrade to create more projects.`);
                return;
              }
              setIsCreateProjectOpen(true);
            } catch (error) {
              setIsCreateProjectOpen(true);
            }
          }}
          className="login-button"
          style={{
            height: '36px',
            padding: '0 16px',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: 'var(--accent)',
            color: '#ffffff',
            fontSize: '13px',
            fontWeight: 500,
            fontFamily: 'Inter, sans-serif',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            transition: 'all 0.2s',
            boxShadow: '0px 4px 6px 0px inset rgba(255, 255, 255, 0.18)',
          }}
        >
          <Plus style={{ width: '14px', height: '14px' }} />
          New Project
        </button>
      </div>

      {/* Projects List */}
      {projects.length === 0 ? (
        <div style={{ padding: '48px 32px', textAlign: 'center', border: '1px solid #e7e7e9', borderRadius: '8px', backgroundColor: '#fafafa' }}>
          <Briefcase size={48} color="#e7e7e9" style={{ margin: '0 auto 16px' }} />
          <h3 style={{ fontSize: '16px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', marginBottom: '8px' }}>
            No Projects Yet
          </h3>
          <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', marginBottom: '20px' }}>
            Create your first project to get started
          </p>
          <button
            onClick={async () => {
              try {
                const usage = await getUsage(workspace.id);
                if (usage.usage.projects.current >= usage.usage.projects.limit) {
                  toast.error(`Project limit reached (${usage.usage.projects.limit}). Upgrade to create more projects.`);
                  return;
                }
                setIsCreateProjectOpen(true);
              } catch (error) {
                setIsCreateProjectOpen(true);
              }
            }}
            className="login-button"
            style={{
              height: '36px',
              padding: '0 16px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: 'var(--accent)',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 500,
              fontFamily: 'Inter, sans-serif',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s',
              boxShadow: '0px 4px 6px 0px inset rgba(255, 255, 255, 0.18)',
            }}
          >
            <Plus style={{ width: '14px', height: '14px' }} />
            Create Project
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {projects.map((project) => (
            <div
              key={project.id}
              style={{
                border: '1px solid #e7e7e9',
                borderRadius: '8px',
                backgroundColor: '#ffffff',
              }}
            >
              {/* Project Header */}
              <div style={{ padding: '16px', borderBottom: '1px solid #e7e7e9' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      <h3 style={{ fontSize: '15px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0 }}>
                        {project.name}
                      </h3>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          padding: '2px 8px',
                          borderRadius: '10px',
                          fontSize: '11px',
                          fontWeight: 600,
                          fontFamily: 'Inter, sans-serif',
                          backgroundColor: project.status === 'active' ? '#dcfce7' : '#f3f4f6',
                          color: project.status === 'active' ? '#16a34a' : '#6b7280',
                        }}
                      >
                        {project.status}
                      </span>
                    </div>
                    {project.description && (
                      <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
                        {project.description}
                      </p>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      onClick={() => handleCreateTask(project.id)}
                      className="login-button"
                      style={{
                        height: '32px',
                        padding: '0 12px',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: 'var(--accent)',
                        color: '#ffffff',
                        fontSize: '12px',
                        fontWeight: 500,
                        fontFamily: 'Inter, sans-serif',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        transition: 'all 0.2s',
                        boxShadow: '0px 4px 6px 0px inset rgba(255, 255, 255, 0.18)',
                      }}
                    >
                      <Plus style={{ width: '14px', height: '14px' }} />
                      Add Task
                    </button>
                  </div>
                </div>
              </div>

              {/* Project Content - Kanban Board */}
              <div style={{ padding: '16px' }}>
                <DndContext
                  collisionDetection={closestCenter}
                  onDragEnd={(event: DragEndEvent) => {
                    const { active, over } = event;
                    if (!over) return;

                    const taskId = active.id as string;
                    const newStatus = over.id as string;
                    const taskData = active.data.current as { task: Task; status: string } | undefined;

                    // Don't do anything if dropped on same column
                    if (taskData?.status === newStatus) return;

                    // Find the task being dragged
                    const draggedTask = project.tasks?.find(t => t.id === taskId);
                    if (!draggedTask) return;

                    // Optimistic update
                    queryClient.setQueryData(['projects', workspace.id], (oldData: any) => {
                      if (!oldData) return oldData;
                      return oldData.map((p: any) => {
                        if (p.id === project.id) {
                          return {
                            ...p,
                            tasks: p.tasks?.map((t: any) =>
                              t.id === taskId ? { ...t, status: newStatus } : t
                            ),
                          };
                        }
                        return p;
                      });
                    });

                    // API call to persist
                    projectApi.updateTask(taskId, { status: newStatus })
                      .then(() => {
                        toast.success(`Task moved to ${newStatus.replace('_', ' ')}`);
                      })
                      .catch(() => {
                        toast.error('Failed to update task status');
                        // Revert optimistic update
                        queryClient.invalidateQueries({ queryKey: ['projects', workspace.id] });
                      });
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      gap: '12px',
                      overflowX: 'auto',
                      paddingBottom: '8px',
                    }}
                  >
                    <KanbanColumn
                      status="pending"
                      title="Pending"
                      color="#9ca3af"
                      tasks={project.tasks?.filter(t => t.status === 'pending' && !t.parentTaskId) || []}
                      workspaceId={workspace.id}
                      onTaskClick={(task) => setSelectedTask(task)}
                    />
                    <KanbanColumn
                      status="in_progress"
                      title="In Progress"
                      color="#3b82f6"
                      tasks={project.tasks?.filter(t => t.status === 'in_progress' && !t.parentTaskId) || []}
                      workspaceId={workspace.id}
                      onTaskClick={(task) => setSelectedTask(task)}
                    />
                    <KanbanColumn
                      status="pending_approval"
                      title="Pending Approval"
                      color="#f59e0b"
                      tasks={project.tasks?.filter(t => t.status === 'pending_approval' && !t.parentTaskId) || []}
                      workspaceId={workspace.id}
                      onTaskClick={(task) => setSelectedTask(task)}
                    />
                    <KanbanColumn
                      status="blocked"
                      title="Blocked"
                      color="#ef4444"
                      tasks={project.tasks?.filter(t => t.status === 'blocked' && !t.parentTaskId) || []}
                      workspaceId={workspace.id}
                      onTaskClick={(task) => setSelectedTask(task)}
                    />
                    <KanbanColumn
                      status="completed"
                      title="Completed"
                      color="#22c55e"
                      tasks={project.tasks?.filter(t => t.status === 'completed' && !t.parentTaskId) || []}
                      workspaceId={workspace.id}
                      onTaskClick={(task) => setSelectedTask(task)}
                    />
                  </div>
                </DndContext>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modals */}
      <CreateProjectModal
        workspaceId={workspace.id}
        isOpen={isCreateProjectOpen}
        onClose={() => setIsCreateProjectOpen(false)}
      />

      {selectedProjectId && (
        <CreateTaskModal
          projectId={selectedProjectId}
          workspaceId={workspace.id}
          agents={agents}
          isOpen={isCreateTaskOpen}
          onClose={() => {
            setIsCreateTaskOpen(false);
            setSelectedProjectId(null);
          }}
        />
      )}

      {selectedTask && (
        <TaskDetailsModal
          task={selectedTask}
          workspaceId={workspace.id}
          agents={agents}
          isOpen={!!selectedTask}
          onClose={() => setSelectedTask(null)}
          onViewDeliverable={onViewDeliverable}
        />
      )}
    </div>
  );
}

