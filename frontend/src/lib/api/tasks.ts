import { apiClient } from './client';

export const taskApi = {
  /**
   * Get sub-tasks for a parent task
   */
  async getSubtasks(taskId: string) {
    const response = await apiClient.get(`/api/tasks/${taskId}/subtasks`);
    return response.data.data;
  },
};

