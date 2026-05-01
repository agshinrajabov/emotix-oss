import { apiClient } from './client';
import type { Project, Task } from '@/types';

export const projectApi = {
  create: async (
    workspaceId: string,
    data: {
      name: string;
      description?: string;
      deadline?: string;
    }
  ): Promise<Project> => {
    const response = await apiClient.post('/api/projects', {
      ...data,
      workspaceId,
    });
    return response.data.data;
  },

  getByWorkspace: async (workspaceId: string): Promise<Project[]> => {
    const response = await apiClient.get(`/api/workspaces/${workspaceId}/projects`);
    return response.data.data;
  },

  getTask: async (taskId: string): Promise<Task> => {
    const response = await apiClient.get(`/api/projects/tasks/${taskId}`);
    return response.data.data;
  },

  createTask: async (
    projectId: string,
    data: {
      title: string;
      description?: string;
      assignedToId?: string;
      priority?: string;
      deadline?: string;
      autoPlanning?: boolean;
    }
  ): Promise<Task> => {
    const response = await apiClient.post(`/api/projects/${projectId}/tasks`, {
      ...data,
      projectId,
    });
    return response.data.data;
  },

  getMetrics: async (projectId: string): Promise<any> => {
    const response = await apiClient.get(`/api/projects/${projectId}/metrics`);
    return response.data.data;
  },

  updateTask: async (taskId: string, data: { status?: string; priority?: string; assignedToId?: string }): Promise<Task> => {
    const response = await apiClient.patch(`/api/projects/tasks/${taskId}`, data);
    return response.data.data;
  },

  getSubTasks: async (taskId: string): Promise<Task[]> => {
    const response = await apiClient.get(`/api/tasks/${taskId}/subtasks`);
    return response.data.data;
  },

  update: async (
    projectId: string,
    data: {
      name?: string;
      description?: string;
      deadline?: string;
      status?: string;
    }
  ): Promise<Project> => {
    const response = await apiClient.patch(`/api/projects/${projectId}`, data);
    return response.data.data;
  },

  delete: async (projectId: string): Promise<void> => {
    await apiClient.delete(`/api/projects/${projectId}`);
  },

  deleteTask: async (taskId: string): Promise<void> => {
    await apiClient.delete(`/api/projects/tasks/${taskId}`);
  },

  forceStopTask: async (taskId: string): Promise<{
    message: string;
    taskId: string;
    previousStatus: string;
    newStatus: string;
  }> => {
    const response = await apiClient.post(`/api/tasks/${taskId}/force-stop`);
    return response.data;
  },

  updateSubtask: async (subtaskId: string, data: { title?: string; description?: string; regenerate?: boolean }): Promise<{
    data: Task;
    message: string;
    regenerated: boolean;
  }> => {
    const response = await apiClient.patch(`/api/tasks/subtasks/${subtaskId}`, data);
    return response.data;
  },

  regenerateSubtask: async (subtaskId: string): Promise<{
    data: Task;
    message: string;
  }> => {
    const response = await apiClient.post(`/api/tasks/subtasks/${subtaskId}/regenerate`);
    return response.data;
  },
};
