'use client';

import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  autonomousApi,
  DirectorActivity,
  DirectorDecision,
  AutonomousConfigResponse
} from '@/lib/api/autonomous';
import { Agent } from '@/types';
import { useSocket } from '@/lib/websocket';
import {
  X,
  Send,
  Check,
  XCircle,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { toast } from 'sonner';

interface AIDirectorDashboardProps {
  workspaceId: string;
  token: string;
  agents: Agent[];
  isOpen: boolean;
  onClose: () => void;
}

export function AIDirectorDashboard({
  workspaceId,
  token,
  agents: _agents,
  isOpen,
  onClose,
}: AIDirectorDashboardProps) {
  const queryClient = useQueryClient();
  const socket = useSocket();
  const activityLogRef = useRef<HTMLDivElement>(null);
  const [command, setCommand] = useState('');
  const [showActivities, setShowActivities] = useState(true);

  // Fetch config
  const { data: config } = useQuery<AutonomousConfigResponse>({
    queryKey: ['autonomous-config', workspaceId],
    queryFn: () => autonomousApi.getConfig(workspaceId, token),
    enabled: isOpen,
    refetchInterval: 60000,
  });

  // Fetch activities
  const { data: activities = [] } = useQuery<DirectorActivity[]>({
    queryKey: ['director-activity', workspaceId],
    queryFn: () => autonomousApi.getDirectorActivity(workspaceId, token),
    enabled: isOpen,
    refetchInterval: 30000,
  });

  // Fetch pending approvals
  const { data: approvals = [] } = useQuery<DirectorDecision[]>({
    queryKey: ['director-approvals', workspaceId],
    queryFn: () => autonomousApi.getDirectorApprovals(workspaceId, token),
    enabled: isOpen,
    refetchInterval: 30000,
  });

  // WebSocket subscriptions
  useEffect(() => {
    if (!socket || !isOpen) return;

    const handleUpdate = () => {
      queryClient.invalidateQueries({ queryKey: ['director-activity', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['director-approvals', workspaceId] });
    };

    socket.on('director_activity', handleUpdate);
    socket.on('autonomous_cycle_completed', handleUpdate);

    return () => {
      socket.off('director_activity', handleUpdate);
      socket.off('autonomous_cycle_completed', handleUpdate);
    };
  }, [socket, isOpen, workspaceId, queryClient]);

  // Auto-scroll
  useEffect(() => {
    if (activityLogRef.current) {
      activityLogRef.current.scrollTop = activityLogRef.current.scrollHeight;
    }
  }, [activities]);

  // Send command mutation
  const sendCommandMutation = useMutation({
    mutationFn: (cmd: string) => autonomousApi.sendDirectorCommand(workspaceId, cmd, token),
    onSuccess: () => {
      setCommand('');
      queryClient.invalidateQueries({ queryKey: ['director-activity', workspaceId] });
    },
    onError: (error: Error) => {
      toast.error('Failed', { description: error.message });
    },
  });

  // Approval mutation
  const approvalMutation = useMutation({
    mutationFn: ({ decisionId, approved }: { decisionId: string; approved: boolean }) =>
      autonomousApi.handleDirectorApproval(workspaceId, decisionId, approved, undefined, token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['director-approvals', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['director-activity', workspaceId] });
    },
  });

  const isActive = config?.enabled || false;

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.3)',
          zIndex: 99,
        }}
      />

      {/* Compact Modal */}
      <div
        style={{
          position: 'fixed',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '400px',
          maxHeight: '500px',
          backgroundColor: '#0f0f10',
          borderRadius: '16px',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.4)',
          zIndex: 100,
          overflow: 'hidden',
          fontFamily: 'Inter, system-ui, sans-serif',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #222',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, #8b5cf6 0%, #6366f1 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sparkles size={14} color="#fff" />
            </div>
            <div>
              <div style={{ fontSize: '14px', fontWeight: 600, color: '#fff' }}>
                AI Director
              </div>
              <div style={{ fontSize: '11px', color: '#666' }}>
                {isActive ? 'Listening...' : 'Inactive'}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: 'transparent',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={16} color="#666" />
          </button>
        </div>

        {/* Pending Approvals */}
        {approvals.length > 0 && (
          <div style={{ padding: '12px 16px', borderBottom: '1px solid #222' }}>
            {approvals.slice(0, 2).map((approval) => (
              <div
                key={approval.id}
                style={{
                  padding: '10px 12px',
                  backgroundColor: '#1a1a1c',
                  borderRadius: '8px',
                  marginBottom: '8px',
                  border: '1px solid #333',
                }}
              >
                <div style={{ fontSize: '12px', color: '#e5e5e5', marginBottom: '8px', lineHeight: 1.4 }}>
                  {approval.reasoning}
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    onClick={() => approvalMutation.mutate({ decisionId: approval.id, approved: true })}
                    disabled={approvalMutation.isPending}
                    style={{
                      flex: 1,
                      height: '28px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: 'var(--accent)',
                      color: '#fff',
                      fontSize: '11px',
                      fontWeight: 500,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '4px',
                    }}
                  >
                    <Check size={12} /> Approve
                  </button>
                  <button
                    onClick={() => approvalMutation.mutate({ decisionId: approval.id, approved: false })}
                    disabled={approvalMutation.isPending}
                    style={{
                      flex: 1,
                      height: '28px',
                      borderRadius: '6px',
                      border: '1px solid #444',
                      backgroundColor: 'transparent',
                      color: '#999',
                      fontSize: '11px',
                      fontWeight: 500,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '4px',
                    }}
                  >
                    <XCircle size={12} /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Activity Log */}
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <button
            onClick={() => setShowActivities(!showActivities)}
            style={{
              padding: '10px 16px',
              border: 'none',
              backgroundColor: 'transparent',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '11px',
              fontWeight: 500,
              color: '#666',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            <span>Activity ({activities.length})</span>
            <ChevronDown
              size={14}
              style={{
                transform: showActivities ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 0.2s',
              }}
            />
          </button>

          {showActivities && (
            <div
              ref={activityLogRef}
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '0 16px 12px',
                maxHeight: '200px',
              }}
            >
              {activities.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '20px', color: '#555', fontSize: '12px' }}>
                  No activity yet
                </div>
              ) : (
                activities.slice(-10).map((activity) => (
                  <div
                    key={activity.id}
                    style={{
                      padding: '8px 0',
                      borderBottom: '1px solid #1a1a1c',
                    }}
                  >
                    <div style={{ fontSize: '12px', color: '#ccc', lineHeight: 1.5 }}>
                      {activity.content}
                    </div>
                    <div style={{ fontSize: '10px', color: '#555', marginTop: '2px' }}>
                      {new Date(activity.timestamp).toLocaleTimeString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Command Input */}
        {isActive && (
          <div
            style={{
              padding: '12px 16px',
              borderTop: '1px solid #222',
              display: 'flex',
              gap: '8px',
            }}
          >
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && command.trim() && sendCommandMutation.mutate(command.trim())}
              placeholder="Give a command..."
              style={{
                flex: 1,
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid #333',
                backgroundColor: '#1a1a1c',
                color: '#fff',
                fontSize: '13px',
                outline: 'none',
              }}
            />
            <button
              onClick={() => command.trim() && sendCommandMutation.mutate(command.trim())}
              disabled={sendCommandMutation.isPending || !command.trim()}
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#6366f1',
                color: '#fff',
                cursor: sendCommandMutation.isPending || !command.trim() ? 'not-allowed' : 'pointer',
                opacity: sendCommandMutation.isPending || !command.trim() ? 0.5 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {sendCommandMutation.isPending ? (
                <InlineSpinner size="md" />
              ) : (
                <Send size={16} />
              )}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
