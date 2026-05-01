// 🎯 Workflow Context Type (injected by ToolExecutionService to all tools)
export interface WorkflowContext {
  taskId?: string;
  taskTitle?: string;
  taskDescription?: string;
  projectId?: string;
  projectName?: string;
  workspaceId?: string;
  workspaceName?: string;
  agentRole?: string;
}

// Helper type for tools to use _workflowContext
export interface WithWorkflowContext {
  _workflowContext?: WorkflowContext;
}

export interface DeliverableContent {
  type: 'html' | 'markdown' | 'json' | 'image' | 'error';
  content: string | any;
  metadata?: Record<string, any>;
}
