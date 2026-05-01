'use client';

import { useState } from 'react';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { GitBranch, X, Save } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { connectionApi } from '@/lib/api/connections';
import { Agent } from '@/types';

interface ConnectionPanelProps {
  workspaceId: string;
  agents: Agent[];
  onConnectionsChange?: () => void;
}

export function ConnectionPanel({ workspaceId, agents, onConnectionsChange }: ConnectionPanelProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [fromAgentId, setFromAgentId] = useState<string>('');
  const [toAgentId, setToAgentId] = useState<string>('');
  const [connectionType, setConnectionType] = useState<'reports_to' | 'approval' | 'collaboration'>('reports_to');
  const [reason, setReason] = useState<string>('');
  const [approvalMode, setApprovalMode] = useState<'smart' | 'force'>('smart');
  const [editingConnection, setEditingConnection] = useState<string | null>(null);
  const queryClient = useQueryClient();

  // Fetch connections
  const { data: connections = [] } = useQuery({
    queryKey: ['connections', workspaceId],
    queryFn: () => connectionApi.getWorkspaceConnections(workspaceId),
    refetchInterval: 30000,
  });

  // Create connection mutation
  const createMutation = useMutation({
    mutationFn: connectionApi.createConnection,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['connections', workspaceId] });
      setIsCreating(false);
      setFromAgentId('');
      setToAgentId('');
      setReason('');
      setApprovalMode('smart');
      onConnectionsChange?.();
    },
  });

  // Update connection mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => connectionApi.updateConnection(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['connections', workspaceId] });
      setEditingConnection(null);
      setReason('');
      onConnectionsChange?.();
    },
  });

  // Delete connection mutation
  const deleteMutation = useMutation({
    mutationFn: connectionApi.deleteConnection,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['connections', workspaceId] });
      onConnectionsChange?.();
    },
  });

  const handleCreate = () => {
    if (fromAgentId && toAgentId && fromAgentId !== toAgentId) {
      createMutation.mutate({
        workspaceId,
        fromAgentId,
        toAgentId,
        connectionType,
        reason: reason || null,
        approvalMode: connectionType === 'approval' ? approvalMode : null,
      });
    }
  };

  const handleUpdateReason = (connectionId: string) => {
    updateMutation.mutate({
      id: connectionId,
      data: { reason: reason || null },
    });
  };

  const getConnectionTypeColor = (type: string) => {
    switch (type) {
      case 'reports_to':
        return 'bg-purple-100 text-purple-800';
      case 'approval':
        return 'bg-yellow-100 text-yellow-800';
      case 'collaboration':
        return 'bg-blue-100 text-blue-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getConnectionTypeLabel = (type: string) => {
    switch (type) {
      case 'reports_to':
        return '📊 Reports To';
      case 'approval':
        return '✅ Approval';
      case 'collaboration':
        return '💬 Collaborates';
      default:
        return type;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '0' }}>
      {/* Minimal Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '10px', borderBottom: '1px solid #e7e7e9' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <GitBranch style={{ width: '16px', height: '16px', color: '#636466' }} />
          <span style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
            Connections
          </span>
          <span style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#939395' }}>
            ({connections.length})
          </span>
        </div>
        {!isCreating && agents.length > 0 && (
          <button
            onClick={() => setIsCreating(!isCreating)}
            style={{
              padding: '4px 10px',
              fontSize: '12px',
              fontWeight: 500,
              fontFamily: 'Inter, sans-serif',
              borderRadius: '6px',
              border: '1px solid #e7e7e9',
              backgroundColor: '#ffffff',
              color: '#6172f3',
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
            + Add
          </button>
        )}
      </div>

      <div>
        {/* Create Connection Form - Minimal */}
        {isCreating && (
          <div
            style={{
              padding: '12px',
              borderRadius: '6px',
              border: '1px solid #e7e7e9',
              backgroundColor: '#fafafa',
              marginBottom: '10px',
            }}
          >
            <div style={{ fontSize: '12px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', marginBottom: '12px' }}>
              New Connection
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'block', marginBottom: '6px' }}>
                  From Agent
                </label>
                <Select value={fromAgentId} onValueChange={setFromAgentId}>
                  <SelectTrigger style={{ height: '36px', fontSize: '13px' }}>
                    <SelectValue placeholder="Select agent..." />
                  </SelectTrigger>
                  <SelectContent>
                    {agents.map((agent) => (
                      <SelectItem key={agent.id} value={agent.id}>
                        {agent.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'block', marginBottom: '6px' }}>
                  To Agent
                </label>
                <Select value={toAgentId} onValueChange={setToAgentId}>
                  <SelectTrigger style={{ height: '36px', fontSize: '13px' }}>
                    <SelectValue placeholder="Select agent..." />
                  </SelectTrigger>
                  <SelectContent>
                    {agents.filter(a => a.id !== fromAgentId).map((agent) => (
                      <SelectItem key={agent.id} value={agent.id}>
                        {agent.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'block', marginBottom: '6px' }}>
                  Type
                </label>
                <Select value={connectionType} onValueChange={(v: any) => setConnectionType(v)}>
                  <SelectTrigger style={{ height: '36px', fontSize: '13px' }}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="collaboration">🤝 Collaboration</SelectItem>
                    <SelectItem value="reports_to">👥 Reports To</SelectItem>
                    <SelectItem value="approval">✅ Approval</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Approval Mode Selector (only for approval connections) */}
              {connectionType === 'approval' && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                  <label className="text-sm font-semibold mb-2 block text-yellow-800">
                    ⚠️ Approval Mode
                  </label>
                  <Select value={approvalMode} onValueChange={(v: 'smart' | 'force') => setApprovalMode(v)}>
                    <SelectTrigger className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="smart">
                        <div className="flex flex-col items-start py-1">
                          <span className="font-medium">🧠 Smart (AI Decides)</span>
                          <span className="text-xs text-muted-foreground">
                            Agent requests approval for important decisions only
                          </span>
                        </div>
                      </SelectItem>
                      <SelectItem value="force">
                        <div className="flex flex-col items-start py-1">
                          <span className="font-medium">🔒 Force (Every Task)</span>
                          <span className="text-xs text-muted-foreground">
                            Agent MUST get approval before completing ANY task
                          </span>
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-yellow-700 mt-2">
                    {approvalMode === 'force'
                      ? '⚠️ This agent will be blocked until approval is granted for every task.'
                      : '💡 The AI will decide when approval is needed based on importance.'}
                  </p>
                </div>
              )}

              <div>
                <label style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', display: 'block', marginBottom: '6px' }}>
                  Note (Optional)
                </label>
                <Textarea
                  placeholder="Add a note..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                  style={{ fontSize: '12px', minHeight: '60px' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '6px', marginTop: '12px' }}>
                <button
                  onClick={handleCreate}
                  disabled={!fromAgentId || !toAgentId || createMutation.isPending}
                  className="login-button"
                  style={{
                    flex: 1,
                    height: '32px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: 'var(--accent)',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 500,
                    fontFamily: 'Inter, sans-serif',
                    cursor: !fromAgentId || !toAgentId || createMutation.isPending ? 'not-allowed' : 'pointer',
                    opacity: !fromAgentId || !toAgentId || createMutation.isPending ? 0.5 : 1,
                    transition: 'all 0.2s',
                  }}
                >
                  {createMutation.isPending ? 'Adding...' : 'Add'}
                </button>
                <button
                  onClick={() => setIsCreating(false)}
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
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Connections List - Minimal */}
        <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
          {connections.length === 0 && !isCreating ? (
            <div style={{ textAlign: 'center', padding: '32px 16px' }}>
              <GitBranch size={32} color="#e7e7e9" style={{ margin: '0 auto 12px' }} />
              <div style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', marginBottom: '4px' }}>
                No Connections
              </div>
              <div style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#939395' }}>
                Connect agents to define workflows
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {connections.map((connection) => {
                const borderColor = getConnectionTypeColor(connection.connectionType).includes('purple') ? '#9333EA' : getConnectionTypeColor(connection.connectionType).includes('yellow') ? '#EAB308' : '#3B82F6';

                return (
                  <div
                    key={connection.id}
                    style={{
                      padding: '10px',
                      borderRadius: '6px',
                      border: '1px solid #e7e7e9',
                      borderLeft: `3px solid ${borderColor}`,
                      backgroundColor: '#fafafa',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                      <div style={{ flex: 1 }}>
                        {/* Agent Names */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                          <span style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
                            {connection.fromAgent.name}
                          </span>
                          <span style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#939395' }}>
                            →
                          </span>
                          <span style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
                            {connection.toAgent.name}
                          </span>
                        </div>

                        {/* Connection Type Badge */}
                        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '2px 8px',
                              borderRadius: '10px',
                              fontSize: '11px',
                              fontWeight: 600,
                              fontFamily: 'Inter, sans-serif',
                              backgroundColor: `${borderColor}15`,
                              color: borderColor,
                            }}
                          >
                            {getConnectionTypeLabel(connection.connectionType)}
                          </span>
                          {connection.connectionType === 'approval' && connection.approvalMode && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                padding: '2px 6px',
                                borderRadius: '8px',
                                fontSize: '10px',
                                fontWeight: 600,
                                fontFamily: 'Inter, sans-serif',
                                backgroundColor: connection.approvalMode === 'force' ? '#fef2f2' : '#eff6ff',
                                color: connection.approvalMode === 'force' ? '#dc2626' : '#2563eb',
                                border: `1px solid ${connection.approvalMode === 'force' ? '#fecaca' : '#bfdbfe'}`,
                              }}
                            >
                              {connection.approvalMode === 'force' ? '🔒 Force' : '🧠 Smart'}
                            </span>
                          )}
                        </div>

                        {/* Reason */}
                        {connection.reason && editingConnection !== connection.id && (
                          <div style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#939395', marginTop: '6px', fontStyle: 'italic' }}>
                            {connection.reason}
                          </div>
                        )}

                        {/* Edit Reason Textarea */}
                        {editingConnection === connection.id && (
                          <div style={{ marginTop: '8px' }}>
                            <Textarea
                              placeholder="Add reason..."
                              value={reason}
                              onChange={(e) => setReason(e.target.value)}
                              rows={2}
                              style={{ fontSize: '12px' }}
                            />
                          </div>
                        )}
                      </div>

                      {/* Action Buttons */}
                      <div style={{ display: 'flex', gap: '2px' }}>
                        {editingConnection === connection.id ? (
                          <button
                            onClick={() => handleUpdateReason(connection.id)}
                            disabled={updateMutation.isPending}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              width: '24px',
                              height: '24px',
                              borderRadius: '4px',
                              border: 'none',
                              backgroundColor: 'transparent',
                              color: '#16a34a',
                              cursor: updateMutation.isPending ? 'not-allowed' : 'pointer',
                              transition: 'all 0.2s',
                              opacity: updateMutation.isPending ? 0.5 : 1,
                              flexShrink: 0,
                            }}
                            onMouseEnter={(e) => {
                              if (!updateMutation.isPending) {
                                e.currentTarget.style.backgroundColor = '#dcfce7';
                              }
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor = 'transparent';
                            }}
                          >
                            <Save style={{ width: '14px', height: '14px' }} />
                          </button>
                        ) : null}
                        <button
                          onClick={() => {
                            if (editingConnection === connection.id) {
                              setEditingConnection(null);
                              setReason('');
                            } else {
                              if (window.confirm(`Delete connection: ${connection.fromAgent.name} → ${connection.toAgent.name}?`)) {
                                deleteMutation.mutate(connection.id);
                              }
                            }
                          }}
                          disabled={deleteMutation.isPending}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '24px',
                            height: '24px',
                            borderRadius: '4px',
                            border: 'none',
                            backgroundColor: 'transparent',
                            color: '#dc2626',
                            cursor: deleteMutation.isPending ? 'not-allowed' : 'pointer',
                            transition: 'all 0.2s',
                            opacity: deleteMutation.isPending ? 0.5 : 1,
                            flexShrink: 0,
                          }}
                          onMouseEnter={(e) => {
                            if (!deleteMutation.isPending) {
                              e.currentTarget.style.backgroundColor = '#fee2e2';
                            }
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'transparent';
                          }}
                        >
                          <X style={{ width: '14px', height: '14px' }} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

