import { apiClient } from './client';

export interface ApprovalRequest {
  id: string;
  decision: string;
  context: any;
  status: 'pending' | 'approved' | 'rejected';
  approverFeedback: string | null;
  respondedAt: string | null;
  createdAt: string;
  requester: {
    id: string;
    name: string;
    role: string;
    seniorityLevel: string;
  };
  approver: {
    id: string;
    name: string;
    role: string;
    seniorityLevel: string;
  };
  task?: {
    id: string;
    title: string;
    description: string;
    status: string;
    project: {
      id: string;
      name: string;
    };
  };
}

export const approvalApi = {
  // Get all approvals for a workspace
  getWorkspaceApprovals: async (workspaceId: string): Promise<ApprovalRequest[]> => {
    const response = await apiClient.get(`/api/approvals/workspace/${workspaceId}`);
    return response.data.data;
  },

  // Get pending approvals for a workspace
  getPendingApprovals: async (workspaceId: string): Promise<ApprovalRequest[]> => {
    const response = await apiClient.get(`/api/approvals/pending/workspace/${workspaceId}`);
    return response.data.data;
  },

  // Respond to an approval request
  respondToApproval: async (
    approvalId: string,
    approved: boolean,
    feedback?: string
  ): Promise<ApprovalRequest> => {
    const response = await apiClient.post(`/api/approvals/${approvalId}/respond`, {
      approved,
      feedback,
    });
    return response.data.data;
  },
};
