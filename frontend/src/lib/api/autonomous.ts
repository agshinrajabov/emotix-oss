import axios from 'axios';
import type {
  AutonomousConfig,
  AutonomousTask,
  AutonomousCycle,
  AutonomousPhase,
  AutonomousGoals,
} from '@/types/autonomous';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

/**
 * ✅ AUTONOMOUS MODE API CLIENT
 * Interact with 24/7 autonomous AI workforce
 */

export interface AutonomousConfigResponse {
  enabled: boolean;
  config: AutonomousConfig | null;
  phase: AutonomousPhase;
  goals: AutonomousGoals | null;
}

export const autonomousApi = {
  /**
   * Get autonomous configuration for workspace
   */
  async getConfig(workspaceId: string, token: string): Promise<AutonomousConfigResponse> {
    const response = await axios.get<{
      data: AutonomousConfigResponse;
    }>(`${API_BASE_URL}/api/autonomous/workspaces/${workspaceId}/autonomous/config`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.data.data;
  },

  /**
   * Enable/disable autonomous mode
   */
  async toggleAutonomousMode(
    workspaceId: string,
    enabled: boolean,
    config: Partial<AutonomousConfig>,
    token: string
  ) {
    const response = await axios.post<{
      data: { enabled: boolean; config?: AutonomousConfig };
    }>(
      `${API_BASE_URL}/api/autonomous/workspaces/${workspaceId}/autonomous/toggle`,
      { enabled, config },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data.data;
  },

  /**
   * Get autonomous cycles (history)
   */
  async getCycles(workspaceId: string, token: string) {
    const response = await axios.get<{ data: AutonomousCycle[] }>(
      `${API_BASE_URL}/api/autonomous/workspaces/${workspaceId}/autonomous/cycles`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data.data;
  },

  /**
   * Get autonomous tasks
   */
  async getTasks(
    workspaceId: string,
    status?: string,
    token?: string
  ) {
    const params = status ? { status } : {};
    const response = await axios.get<{ data: AutonomousTask[] }>(
      `${API_BASE_URL}/api/autonomous/workspaces/${workspaceId}/autonomous/tasks`,
      {
        params,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }
    );
    return response.data.data;
  },

  /**
   * Trigger manual cycle (for testing)
   */
  async triggerCycle(workspaceId: string, token: string) {
    const response = await axios.post<{
      data: AutonomousCycle;
      message: string;
    }>(
      `${API_BASE_URL}/api/autonomous/workspaces/${workspaceId}/autonomous/trigger-cycle`,
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
  },

  /**
   * Emergency stop - kill all autonomous tasks
   */
  async emergencyStop(workspaceId: string, token: string) {
    const response = await axios.post<{
      data: { stopped: boolean };
      message: string;
    }>(
      `${API_BASE_URL}/api/autonomous/workspaces/${workspaceId}/autonomous/emergency-stop`,
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
  },

  /**
   * Cancel individual autonomous task
   */
  async cancelTask(taskId: string, token: string) {
    const response = await axios.post<{
      data: AutonomousTask;
      message: string;
    }>(
      `${API_BASE_URL}/api/autonomous/tasks/${taskId}/cancel`,
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
  },

  // ============================================================================
  // AI DIRECTOR API
  // ============================================================================

  /**
   * Get AI Director activity log
   */
  async getDirectorActivity(workspaceId: string, token: string) {
    const response = await axios.get<{
      data: DirectorActivity[];
    }>(`${API_BASE_URL}/api/autonomous/workspaces/${workspaceId}/director/activity`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.data.data;
  },

  /**
   * Get AI Director pending approvals
   */
  async getDirectorApprovals(workspaceId: string, token: string) {
    const response = await axios.get<{
      data: DirectorDecision[];
    }>(`${API_BASE_URL}/api/autonomous/workspaces/${workspaceId}/director/approvals`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.data.data;
  },

  /**
   * Approve or reject a director decision
   */
  async handleDirectorApproval(
    workspaceId: string,
    decisionId: string,
    approved: boolean,
    feedback: string | undefined,
    token: string
  ) {
    const response = await axios.post<{
      data: { success: boolean };
      message: string;
    }>(
      `${API_BASE_URL}/api/autonomous/workspaces/${workspaceId}/director/approvals/${decisionId}`,
      { approved, feedback },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
  },

  /**
   * Send a command to the AI Director
   */
  async sendDirectorCommand(workspaceId: string, command: string, token: string) {
    const response = await axios.post<{
      data: { success: boolean };
      message: string;
    }>(
      `${API_BASE_URL}/api/autonomous/workspaces/${workspaceId}/director/command`,
      { command },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
  },

  /**
   * Trigger AI Director cycle manually
   */
  async runDirectorCycle(workspaceId: string, token: string) {
    const response = await axios.post<{
      data: { success: boolean };
      message: string;
    }>(
      `${API_BASE_URL}/api/autonomous/workspaces/${workspaceId}/director/run-cycle`,
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
  },

  /**
   * Get workspace budget status
   */
  async getBudgetStatus(workspaceId: string, token: string) {
    const response = await axios.get<{
      data: BudgetStatus;
    }>(`${API_BASE_URL}/api/autonomous/workspaces/${workspaceId}/budget`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.data.data;
  },
};

// ============================================================================
// AI DIRECTOR TYPES
// ============================================================================

export type DirectorActivityType = 
  | 'thinking'
  | 'decision'
  | 'action'
  | 'result'
  | 'question'
  | 'insight'
  | 'error';

export interface DirectorActivity {
  id: string;
  timestamp: Date;
  type: DirectorActivityType;
  content: string;
  details?: Record<string, unknown>;
  relatedEntities?: {
    agents?: string[];
    tasks?: string[];
    projects?: string[];
    deliverables?: string[];
  };
}

export interface DirectorDecision {
  id: string;
  type: string;
  reasoning: string;
  requiresApproval: boolean;
  estimatedCost?: number;
  payload: Record<string, unknown>;
}

export interface BudgetStatus {
  withinBudget: boolean;
  currentCost: number;
  remainingBudget: number;
  limit: number;
  details?: {
    workspaceId: string;
    date: string;
    totalCost: number;
    taskCount: number;
    tokenCount: number;
  };
}

