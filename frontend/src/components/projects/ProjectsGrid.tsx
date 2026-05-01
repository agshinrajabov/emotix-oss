'use client';

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { projectApi } from '@/lib/api/projects';
import { getUsage } from '@/lib/api/usage';
import { workspaceApi } from '@/lib/api/workspaces';
import { wsClient } from '@/lib/websocket';
import { Workspace, Project, Task } from '@/types';
import {
  Plus,
  FolderOpen,
  Calendar,
  Edit2,
  Trash2,
  ChevronLeft,
  ListTodo,
  CheckCircle2,
  Clock
} from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { CreateProjectModal } from './CreateProjectModal';
import { CreateTaskModal } from './CreateTaskModal';
import { TaskCard } from './TaskCard';
import { TaskDetailsModal } from './TaskDetailsModal';
import { EditProjectModal } from './EditProjectModal';
import { toast } from 'sonner';

interface ProjectsGridProps {
  workspace: Workspace;
  onViewDeliverable?: () => void;
}

export function ProjectsGrid({ workspace, onViewDeliverable }: ProjectsGridProps) {
  const queryClient = useQueryClient();
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('create') === 'true' && params.get('tab') === 'projects') {
      setIsCreateProjectOpen(true);
      const newUrl = window.location.pathname + window.location.search.replace(/[?&]create=true/, '').replace(/[?&]tab=projects/, '');
      window.history.replaceState({}, '', newUrl || window.location.pathname);
    }
  }, []);

  useEffect(() => {
    const handleOpenCreateProject = () => setIsCreateProjectOpen(true);
    window.addEventListener('openCreateProjectModal', handleOpenCreateProject);
    return () => window.removeEventListener('openCreateProjectModal', handleOpenCreateProject);
  }, []);

  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [isEditProjectOpen, setIsEditProjectOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ['projects', workspace.id],
    queryFn: () => projectApi.getByWorkspace(workspace.id),
  });

  const { data: usage } = useQuery({
    queryKey: ['usage', workspace.id],
    queryFn: () => getUsage(workspace.id),
  });

  const { data: agentsData } = useQuery({
    queryKey: ['workspace', workspace.id],
    queryFn: () => workspaceApi.getById(workspace.id),
  });

  const agents = agentsData?.agents || [];

  useEffect(() => {
    const handleTaskUpdate = () => {
      queryClient.refetchQueries({ queryKey: ['projects', workspace.id], type: 'all' });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    };

    const handleTaskDeleted = (data: { taskId: string; projectId: string }) => {
      queryClient.setQueryData(['projects', workspace.id], (oldData: any) => {
        if (!oldData) return oldData;
        return oldData.map((project: any) => {
          if (project.id === data.projectId) {
            return { ...project, tasks: project.tasks?.filter((task: any) => task.id !== data.taskId) || [] };
          }
          return project;
        });
      });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    };

    wsClient.on('task_update', handleTaskUpdate);
    wsClient.on('task_completed', handleTaskUpdate);
    wsClient.on('task_progress', handleTaskUpdate);
    wsClient.on('task_deleted', handleTaskDeleted);

    return () => {
      wsClient.off('task_update', handleTaskUpdate);
      wsClient.off('task_completed', handleTaskUpdate);
      wsClient.off('task_progress', handleTaskUpdate);
      wsClient.off('task_deleted', handleTaskDeleted);
    };
  }, [workspace.id, queryClient]);

  const deleteMutation = useMutation({
    mutationFn: (projectId: string) => projectApi.delete(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', workspace.id] });
      toast.success('Project deleted');
    },
    onError: () => toast.error('Failed to delete project'),
  });

  const handleProjectClick = (projectId: string) => {
    setExpandedProjectId(expandedProjectId === projectId ? null : projectId);
  };

  const handleEditProject = (project: Project, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedProject(project);
    setIsEditProjectOpen(true);
  };

  const handleDeleteProject = async (projectId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('Delete this project and all its tasks?')) {
      deleteMutation.mutate(projectId);
    }
  };

  const handleCreateTask = (projectId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (usage && usage.usage.tasks.limit !== -1 && usage.usage.tasks.current >= usage.usage.tasks.limit) {
      toast.error(`Task limit reached (${usage.usage.tasks.limit})`, { description: 'Upgrade to create more' });
      return;
    }
    setSelectedProjectId(projectId);
    setIsCreateTaskOpen(true);
  };

  const getProjectStats = (project: Project) => {
    const tasks = project.tasks || [];
    const parentTasks = tasks.filter(t => !t.parentTaskId);
    const completedTasks = parentTasks.filter(t => t.status === 'completed').length;
    const totalTasks = parentTasks.length;
    const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
    return { completedTasks, totalTasks, progress };
  };

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'active': return { color: '#10b981', bg: '#d1fae5' };
      case 'completed': return { color: '#6172f3', bg: '#e0eaff' };
      case 'on-hold': return { color: '#f59e0b', bg: '#fef3c7' };
      default: return { color: '#939395', bg: '#f8f8f8' };
    }
  };

  if (isLoading) {
    return (
      <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <InlineSpinner size="lg" />
      </div>
    );
  }

  return (
    <div style={{ height: '100%', backgroundColor: '#f8f8f8', overflow: 'auto' }}>
      <div style={{ maxWidth: 1000, margin: '0 auto', padding: '32px 24px' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 600, color: '#0f1013', fontFamily: 'Inter, sans-serif', marginBottom: '4px' }}>
              Projects
            </h1>
            <p style={{ fontSize: '14px', color: '#636466', fontFamily: 'Inter, sans-serif' }}>
              Manage your research projects
            </p>
          </div>
          <button
            onClick={() => {
              if (usage && usage.usage.projects.limit !== -1 && usage.usage.projects.current >= usage.usage.projects.limit) {
                toast.error(`Project limit reached (${usage.usage.projects.limit})`);
                return;
              }
              setIsCreateProjectOpen(true);
            }}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px',
              fontSize: '13px', fontWeight: 500, color: '#ffffff', backgroundColor: 'var(--accent)',
              border: 'none', borderRadius: '6px', cursor: 'pointer', fontFamily: 'Inter, sans-serif',
            }}
          >
            <Plus style={{ width: 14, height: 14 }} />
            New Project
          </button>
        </div>

        {/* Empty State */}
        {projects.length === 0 && (
          <div style={{
            backgroundColor: '#ffffff', border: '1px solid #e7e7e9', borderRadius: '8px',
            padding: '48px 24px', textAlign: 'center',
          }}>
            <div style={{
              width: 48, height: 48, margin: '0 auto 16px', backgroundColor: '#f8f8f8',
              borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <FolderOpen style={{ width: 24, height: 24, color: '#939395' }} />
            </div>
            <h3 style={{ fontSize: '16px', fontWeight: 500, color: '#0f1013', fontFamily: 'Inter, sans-serif', marginBottom: '8px' }}>
              No projects yet
            </h3>
            <p style={{ fontSize: '14px', color: '#636466', fontFamily: 'Inter, sans-serif', marginBottom: '20px' }}>
              Create a project to organize your research tasks
            </p>
            <button
              onClick={() => setIsCreateProjectOpen(true)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 18px',
                fontSize: '14px', fontWeight: 500, color: '#ffffff', backgroundColor: 'var(--accent)',
                border: 'none', borderRadius: '6px', cursor: 'pointer', fontFamily: 'Inter, sans-serif',
              }}
            >
              Create project
            </button>
          </div>
        )}

        {/* Expanded Project View - Kanban */}
        {expandedProjectId && (() => {
          const project = projects.find(p => p.id === expandedProjectId);
          if (!project) return null;
          const stats = getProjectStats(project);
          const statusConfig = getStatusConfig(project.status);
          const tasks = project.tasks || [];
          const parentTasks = tasks.filter(t => !t.parentTaskId);

          const todoTasks = parentTasks.filter(t => ['pending', 'blocked', 'pending_approval'].includes(t.status?.toLowerCase() || ''));
          const inProgressTasks = parentTasks.filter(t => t.status?.toLowerCase() === 'in_progress');
          const completedTasks = parentTasks.filter(t => t.status === 'completed');

          return (
            <div>
              {/* Back button */}
              <button
                onClick={() => setExpandedProjectId(null)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px',
                  backgroundColor: '#ffffff', border: '1px solid #e7e7e9', borderRadius: '6px',
                  color: '#636466', fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif',
                  cursor: 'pointer', marginBottom: '16px',
                }}
              >
                <ChevronLeft style={{ width: 14, height: 14 }} />
                Back
              </button>

              {/* Project Header Card */}
              <div style={{
                backgroundColor: '#ffffff', border: '1px solid #e7e7e9', borderRadius: '8px',
                padding: '16px', marginBottom: '16px',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                      <h2 style={{ fontSize: '16px', fontWeight: 600, color: '#0f1013', fontFamily: 'Inter, sans-serif', margin: 0 }}>
                        {project.name}
                      </h2>
                      <span style={{
                        fontSize: '11px', fontWeight: 500, color: statusConfig.color,
                        backgroundColor: statusConfig.bg, padding: '2px 8px', borderRadius: '4px',
                      }}>
                        {project.status}
                      </span>
                    </div>
                    <p style={{ fontSize: '13px', color: '#636466', fontFamily: 'Inter, sans-serif', margin: 0 }}>
                      {stats.completedTasks} / {stats.totalTasks} tasks completed
                    </p>
                  </div>
                  <button
                    onClick={() => handleCreateTask(project.id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px',
                      fontSize: '13px', fontWeight: 500, color: '#ffffff', backgroundColor: 'var(--accent)',
                      border: 'none', borderRadius: '6px', cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                    }}
                  >
                    <Plus style={{ width: 14, height: 14 }} />
                    Add Task
                  </button>
                </div>
              </div>

              {/* Kanban Columns */}
              {parentTasks.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                  {/* To Do */}
                  <div style={{ backgroundColor: '#ffffff', border: '1px solid #e7e7e9', borderRadius: '8px', padding: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Clock style={{ width: 14, height: 14, color: '#6172f3' }} />
                        <span style={{ fontSize: '13px', fontWeight: 500, color: '#0f1013', fontFamily: 'Inter, sans-serif' }}>To Do</span>
                      </div>
                      <span style={{ fontSize: '11px', fontWeight: 600, color: '#6172f3', backgroundColor: '#e0eaff', padding: '2px 6px', borderRadius: '4px' }}>
                        {todoTasks.length}
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {todoTasks.map(task => (
                        <TaskCard key={task.id} task={task} workspaceId={workspace.id} onClick={() => setSelectedTask(task)} />
                      ))}
                      {todoTasks.length === 0 && (
                        <p style={{ fontSize: '12px', color: '#939395', fontFamily: 'Inter, sans-serif', textAlign: 'center', padding: '16px 0' }}>No tasks</p>
                      )}
                    </div>
                  </div>

                  {/* In Progress */}
                  <div style={{ backgroundColor: '#ffffff', border: '1px solid #e7e7e9', borderRadius: '8px', padding: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <InlineSpinner size="sm" />
                        <span style={{ fontSize: '13px', fontWeight: 500, color: '#0f1013', fontFamily: 'Inter, sans-serif' }}>In Progress</span>
                      </div>
                      <span style={{ fontSize: '11px', fontWeight: 600, color: '#f59e0b', backgroundColor: '#fef3c7', padding: '2px 6px', borderRadius: '4px' }}>
                        {inProgressTasks.length}
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {inProgressTasks.map(task => (
                        <TaskCard key={task.id} task={task} workspaceId={workspace.id} onClick={() => setSelectedTask(task)} />
                      ))}
                      {inProgressTasks.length === 0 && (
                        <p style={{ fontSize: '12px', color: '#939395', fontFamily: 'Inter, sans-serif', textAlign: 'center', padding: '16px 0' }}>No tasks</p>
                      )}
                    </div>
                  </div>

                  {/* Completed */}
                  <div style={{ backgroundColor: '#ffffff', border: '1px solid #e7e7e9', borderRadius: '8px', padding: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <CheckCircle2 style={{ width: 14, height: 14, color: '#10b981' }} />
                        <span style={{ fontSize: '13px', fontWeight: 500, color: '#0f1013', fontFamily: 'Inter, sans-serif' }}>Completed</span>
                      </div>
                      <span style={{ fontSize: '11px', fontWeight: 600, color: '#10b981', backgroundColor: '#d1fae5', padding: '2px 6px', borderRadius: '4px' }}>
                        {completedTasks.length}
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {completedTasks.map(task => (
                        <TaskCard key={task.id} task={task} workspaceId={workspace.id} onClick={() => setSelectedTask(task)} />
                      ))}
                      {completedTasks.length === 0 && (
                        <p style={{ fontSize: '12px', color: '#939395', fontFamily: 'Inter, sans-serif', textAlign: 'center', padding: '16px 0' }}>No tasks</p>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{
                  backgroundColor: '#ffffff', border: '1px solid #e7e7e9', borderRadius: '8px',
                  padding: '32px', textAlign: 'center',
                }}>
                  <ListTodo style={{ width: 24, height: 24, color: '#939395', margin: '0 auto 8px' }} />
                  <p style={{ fontSize: '13px', color: '#636466', fontFamily: 'Inter, sans-serif' }}>No tasks yet</p>
                </div>
              )}
            </div>
          );
        })()}

        {/* Projects Grid */}
        {!expandedProjectId && projects.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
            {projects.map((project) => {
              const stats = getProjectStats(project);
              const statusConfig = getStatusConfig(project.status);

              return (
                <div
                  key={project.id}
                  onClick={() => handleProjectClick(project.id)}
                  style={{
                    backgroundColor: '#ffffff', border: '1px solid #e7e7e9', borderRadius: '8px',
                    padding: '16px', cursor: 'pointer', transition: 'all 0.15s', position: 'relative',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = '#c3c3c4';
                    e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#e7e7e9';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  {/* Actions */}
                  <div style={{ position: 'absolute', top: '12px', right: '12px', display: 'flex', gap: '6px' }}>
                    <button
                      onClick={(e) => handleEditProject(project, e)}
                      style={{
                        width: 28, height: 28, borderRadius: '4px', backgroundColor: '#f8f8f8',
                        border: '1px solid #e7e7e9', display: 'flex', alignItems: 'center',
                        justifyContent: 'center', cursor: 'pointer',
                      }}
                    >
                      <Edit2 style={{ width: 12, height: 12, color: '#636466' }} />
                    </button>
                    <button
                      onClick={(e) => handleDeleteProject(project.id, e)}
                      style={{
                        width: 28, height: 28, borderRadius: '4px', backgroundColor: '#fef2f2',
                        border: '1px solid #fecaca', display: 'flex', alignItems: 'center',
                        justifyContent: 'center', cursor: 'pointer',
                      }}
                    >
                      <Trash2 style={{ width: 12, height: 12, color: '#ef4444' }} />
                    </button>
                  </div>

                  {/* Status */}
                  <div style={{
                    display: 'inline-flex', alignItems: 'center', gap: '4px',
                    padding: '3px 8px', backgroundColor: statusConfig.bg, borderRadius: '4px', marginBottom: '10px',
                  }}>
                    <span style={{ fontSize: '11px', fontWeight: 500, color: statusConfig.color, fontFamily: 'Inter, sans-serif' }}>
                      {project.status}
                    </span>
                  </div>

                  {/* Name */}
                  <h3 style={{
                    fontSize: '14px', fontWeight: 500, color: '#0f1013', fontFamily: 'Inter, sans-serif',
                    marginBottom: '4px', paddingRight: '70px',
                  }}>
                    {project.name}
                  </h3>

                  {/* Description */}
                  {project.description && (
                    <p style={{
                      fontSize: '13px', color: '#636466', fontFamily: 'Inter, sans-serif',
                      lineHeight: '18px', marginBottom: '12px',
                      overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box',
                      WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                    }}>
                      {project.description}
                    </p>
                  )}

                  {/* Progress */}
                  <div style={{ marginTop: project.description ? 0 : '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span style={{ fontSize: '11px', color: '#636466', fontFamily: 'Inter, sans-serif' }}>
                        {stats.completedTasks}/{stats.totalTasks} tasks
                      </span>
                      <span style={{ fontSize: '11px', fontWeight: 500, color: '#0f1013', fontFamily: 'Inter, sans-serif' }}>
                        {stats.progress}%
                      </span>
                    </div>
                    <div style={{ height: 4, backgroundColor: '#f3f4f6', borderRadius: 2, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${stats.progress}%`, backgroundColor: 'var(--accent)', transition: 'width 0.3s' }} />
                    </div>
                  </div>

                  {/* Footer */}
                  {project.deadline && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '10px' }}>
                      <Calendar style={{ width: 12, height: 12, color: '#939395' }} />
                      <span style={{ fontSize: '11px', color: '#939395', fontFamily: 'Inter, sans-serif' }}>
                        {new Date(project.deadline).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modals */}
      <CreateProjectModal isOpen={isCreateProjectOpen} onClose={() => setIsCreateProjectOpen(false)} workspaceId={workspace.id} />
      <CreateTaskModal
        isOpen={isCreateTaskOpen}
        onClose={() => { setIsCreateTaskOpen(false); setSelectedProjectId(null); }}
        projectId={selectedProjectId || ''}
        workspaceId={workspace.id}
        agents={agents}
      />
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
      {selectedProject && (
        <EditProjectModal
          isOpen={isEditProjectOpen}
          onClose={() => { setIsEditProjectOpen(false); setSelectedProject(null); }}
          project={selectedProject}
        />
      )}
    </div>
  );
}
