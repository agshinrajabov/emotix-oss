'use client';

import React, { useState, useEffect } from 'react';
import { CheckCircle2, XCircle, Clock, AlertCircle } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { approvalApi } from '@/lib/api/approvals';
import { wsClient } from '@/lib/websocket';

interface ApprovalFeedProps {
  workspaceId: string;
}

export function ApprovalFeed({ workspaceId }: ApprovalFeedProps) {
  const [respondingTo, setRespondingTo] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const queryClient = useQueryClient();

  // Fetch approvals
  const { data: approvals = [], isLoading } = useQuery({
    queryKey: ['approvals', workspaceId],
    queryFn: () => approvalApi.getWorkspaceApprovals(workspaceId),
    refetchInterval: 30000, // Refresh every 30s
  });

  // Respond to approval mutation
  const respondMutation = useMutation({
    mutationFn: ({ requestId, approved, feedback }: { requestId: string; approved: boolean; feedback: string }) =>
      approvalApi.respondToApproval(requestId, approved, feedback),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approvals', workspaceId] });
      setRespondingTo(null);
      setFeedback('');
    },
  });

  // Listen for real-time approval events
  useEffect(() => {
    const handleApprovalRequested = () => {
      queryClient.invalidateQueries({ queryKey: ['approvals', workspaceId] });
    };

    const handleApprovalResponse = () => {
      queryClient.invalidateQueries({ queryKey: ['approvals', workspaceId] });
    };

    wsClient.on('approval_requested', handleApprovalRequested);
    wsClient.on('approval_response', handleApprovalResponse);

    return () => {
      wsClient.off('approval_requested', handleApprovalRequested);
      wsClient.off('approval_response', handleApprovalResponse);
    };
  }, [workspaceId, queryClient]);

  const handleRespond = (requestId: string, approved: boolean) => {
    respondMutation.mutate({
      requestId,
      approved,
      feedback,
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return { backgroundColor: '#fef3c7', color: '#92400e' };
      case 'approved':
        return { backgroundColor: '#dcfce7', color: '#15803d' };
      case 'rejected':
        return { backgroundColor: '#fee2e2', color: '#991b1b' };
      case 'cancelled':
        return { backgroundColor: '#f3f4f6', color: '#636466' };
      default:
        return { backgroundColor: '#f3f4f6', color: '#636466' };
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending':
        return <Clock style={{ width: '14px', height: '14px' }} />;
      case 'approved':
        return <CheckCircle2 style={{ width: '14px', height: '14px' }} />;
      case 'rejected':
        return <XCircle style={{ width: '14px', height: '14px' }} />;
      default:
        return <AlertCircle style={{ width: '14px', height: '14px' }} />;
    }
  };

  const pendingApprovals = approvals.filter(a => a.status === 'pending');
  const completedApprovals = approvals.filter(a => a.status !== 'pending');

  if (isLoading) {
    return (
      <div style={{
        padding: '16px',
        borderRadius: '8px',
        border: '1px solid #e7e7e9',
        backgroundColor: '#ffffff',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <h3 style={{
            fontSize: '16px',
            fontWeight: 600,
            fontFamily: 'Inter, sans-serif',
            color: '#0f1013',
            margin: 0,
          }}>
            🔔 Approval Requests
          </h3>
        </div>
        <p style={{
          fontSize: '13px',
          fontFamily: 'Inter, sans-serif',
          color: '#636466',
          margin: 0,
        }}>
          Loading approvals...
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Pending Approvals */}
      {pendingApprovals.length > 0 && (
        <div style={{
          borderRadius: '8px',
          border: '1px solid #f59e0b',
          backgroundColor: '#fffbeb',
          overflow: 'hidden',
        }}>
          <div style={{
            padding: '12px 16px',
            borderBottom: '1px solid #fbbf24',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Clock style={{ width: '18px', height: '18px', color: '#f59e0b' }} />
              <h3 style={{
                fontSize: '16px',
                fontWeight: 600,
                fontFamily: 'Inter, sans-serif',
                color: '#0f1013',
                margin: 0,
              }}>
                Pending Approvals ({pendingApprovals.length})
              </h3>
            </div>
          </div>
          <div style={{
            maxHeight: '400px',
            overflowY: 'auto',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}>
            {pendingApprovals.map((approval) => {
              const statusColor = getStatusColor(approval.status);
              return (
                <div
                  key={approval.id}
                  style={{
                    padding: '16px',
                    borderRadius: '8px',
                    border: '1px solid #fbbf24',
                    backgroundColor: '#ffffff',
                  }}
                >
                  {/* Header */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    marginBottom: '12px',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, #a78bfa 0%, #60a5fa 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#ffffff',
                        fontSize: '13px',
                        fontWeight: 600,
                        fontFamily: 'Inter, sans-serif',
                      }}>
                        {approval.requester.name.substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div style={{
                          fontSize: '13px',
                          fontWeight: 600,
                          fontFamily: 'Inter, sans-serif',
                          color: '#0f1013',
                        }}>
                          {approval.requester.name}
                        </div>
                        <div style={{
                          fontSize: '11px',
                          fontFamily: 'Inter, sans-serif',
                          color: '#636466',
                        }}>
                          {approval.requester.role}
                        </div>
                      </div>
                    </div>
                    <span style={{
                      padding: '4px 10px',
                      borderRadius: '4px',
                      fontSize: '11px',
                      fontWeight: 600,
                      fontFamily: 'Inter, sans-serif',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      ...statusColor,
                    }}>
                      {getStatusIcon(approval.status)}
                      {approval.status}
                    </span>
                  </div>

                  {/* Decision */}
                  <div style={{
                    marginBottom: '12px',
                    padding: '12px',
                    backgroundColor: '#f8f9ff',
                    borderRadius: '6px',
                    border: '1px solid #e7e7e9',
                  }}>
                    <div style={{
                      fontSize: '12px',
                      fontWeight: 600,
                      fontFamily: 'Inter, sans-serif',
                      color: '#0f1013',
                      marginBottom: '4px',
                    }}>
                      Decision:
                    </div>
                    <div style={{
                      fontSize: '12px',
                      fontFamily: 'Inter, sans-serif',
                      color: '#636466',
                      lineHeight: '18px',
                    }}>
                      {approval.decision}
                    </div>
                  </div>

                  {/* Context */}
                  {approval.context && (
                    <div style={{
                      marginBottom: '12px',
                      padding: '12px',
                      backgroundColor: '#eff6ff',
                      borderRadius: '6px',
                      border: '1px solid #bfdbfe',
                    }}>
                      <div style={{
                        fontSize: '12px',
                        fontWeight: 600,
                        fontFamily: 'Inter, sans-serif',
                        color: '#1e40af',
                        marginBottom: '4px',
                      }}>
                        Context:
                      </div>
                      <div style={{
                        fontSize: '11px',
                        fontFamily: 'Inter, sans-serif',
                        color: '#1e40af',
                      }}>
                        {approval.context.reasoning && (
                          <div><strong>Reasoning:</strong> {approval.context.reasoning}</div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Task Link */}
                  {approval.task && (
                    <div style={{
                      marginBottom: '12px',
                      fontSize: '11px',
                      fontFamily: 'Inter, sans-serif',
                      color: '#636466',
                    }}>
                      Related Task: <span style={{ fontWeight: 500 }}>{approval.task.title}</span>
                    </div>
                  )}

                  {/* Response UI */}
                  {respondingTo === approval.id ? (
                    <div style={{
                      marginTop: '12px',
                      padding: '12px',
                      backgroundColor: '#f8f9ff',
                      borderRadius: '6px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}>
                      <textarea
                        placeholder="Provide your feedback..."
                        value={feedback}
                        onChange={(e) => setFeedback(e.target.value)}
                        style={{
                          minHeight: '80px',
                          padding: '10px 12px',
                          borderRadius: '6px',
                          border: '1px solid #e7e7e9',
                          backgroundColor: '#ffffff',
                          fontSize: '12px',
                          fontFamily: 'Inter, sans-serif',
                          color: '#0f1013',
                          resize: 'vertical',
                          outline: 'none',
                        }}
                        className="login-input"
                      />
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          onClick={() => handleRespond(approval.id, true)}
                          disabled={respondMutation.isPending}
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
                            cursor: respondMutation.isPending ? 'not-allowed' : 'pointer',
                            opacity: respondMutation.isPending ? 0.6 : 1,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            transition: '0.2s',
                          }}
                          className="login-button"
                        >
                          <CheckCircle2 style={{ width: '14px', height: '14px' }} />
                          Approve
                        </button>
                        <button
                          onClick={() => handleRespond(approval.id, false)}
                          disabled={respondMutation.isPending}
                          style={{
                            height: '32px',
                            padding: '0 12px',
                            borderRadius: '6px',
                            border: 'none',
                            backgroundColor: '#dc2626',
                            color: '#ffffff',
                            fontSize: '12px',
                            fontWeight: 500,
                            fontFamily: 'Inter, sans-serif',
                            cursor: respondMutation.isPending ? 'not-allowed' : 'pointer',
                            opacity: respondMutation.isPending ? 0.6 : 1,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            transition: '0.2s',
                          }}
                          className="login-button"
                        >
                          <XCircle style={{ width: '14px', height: '14px' }} />
                          Reject
                        </button>
                        <button
                          onClick={() => {
                            setRespondingTo(null);
                            setFeedback('');
                          }}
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
                            transition: '0.2s',
                          }}
                          className="button-hover"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '12px' }}>
                      <button
                        onClick={() => setRespondingTo(approval.id)}
                        style={{
                          height: '32px',
                          padding: '0 16px',
                          borderRadius: '6px',
                          border: '1px solid #e7e7e9',
                          backgroundColor: '#ffffff',
                          color: '#636466',
                          fontSize: '12px',
                          fontWeight: 500,
                          fontFamily: 'Inter, sans-serif',
                          cursor: 'pointer',
                          transition: '0.2s',
                        }}
                        className="button-hover"
                      >
                        Respond
                      </button>
                      <div style={{
                        fontSize: '11px',
                        fontFamily: 'Inter, sans-serif',
                        color: '#636466',
                      }}>
                        Awaiting {approval.approver.name}
                      </div>
                    </div>
                  )}

                  {/* Timestamp */}
                  <div style={{
                    fontSize: '10px',
                    fontFamily: 'Inter, sans-serif',
                    color: '#939395',
                    marginTop: '8px',
                  }}>
                    Requested {new Date(approval.createdAt).toLocaleString()}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Completed Approvals */}
      <div style={{
        borderRadius: '8px',
        border: '1px solid #e7e7e9',
        backgroundColor: '#ffffff',
        overflow: 'hidden',
      }}>
        <div style={{
          padding: '12px 16px',
          borderBottom: '1px solid #e7e7e9',
        }}>
          <h3 style={{
            fontSize: '16px',
            fontWeight: 600,
            fontFamily: 'Inter, sans-serif',
            color: '#0f1013',
            margin: 0,
          }}>
            📜 Approval History
          </h3>
        </div>
        <div style={{
          padding: '12px',
        }}>
          {completedApprovals.length === 0 ? (
            <p style={{
              fontSize: '13px',
              fontFamily: 'Inter, sans-serif',
              color: '#636466',
              textAlign: 'center',
              padding: '40px 20px',
              margin: 0,
            }}>
              No approval history yet
            </p>
          ) : (
            <div style={{
              maxHeight: '300px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}>
              {completedApprovals.map((approval) => {
                const statusColor = getStatusColor(approval.status);
                return (
                  <div
                    key={approval.id}
                    style={{
                      padding: '12px',
                      borderRadius: '6px',
                      backgroundColor: '#f8f9ff',
                      border: '1px solid #e7e7e9',
                    }}
                  >
                    <div style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                    }}>
                      <div style={{ flex: 1 }}>
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          marginBottom: '4px',
                        }}>
                          <span style={{
                            fontSize: '12px',
                            fontWeight: 500,
                            fontFamily: 'Inter, sans-serif',
                            color: '#0f1013',
                          }}>
                            {approval.requester.name}
                          </span>
                          <span style={{
                            fontSize: '11px',
                            fontFamily: 'Inter, sans-serif',
                            color: '#939395',
                          }}>
                            →
                          </span>
                          <span style={{
                            fontSize: '12px',
                            fontFamily: 'Inter, sans-serif',
                            color: '#0f1013',
                          }}>
                            {approval.approver.name}
                          </span>
                        </div>
                        <div style={{
                          fontSize: '11px',
                          fontFamily: 'Inter, sans-serif',
                          color: '#636466',
                          marginBottom: '4px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}>
                          {approval.decision}
                        </div>
                        {approval.approverFeedback && (
                          <div style={{
                            fontSize: '11px',
                            fontFamily: 'Inter, sans-serif',
                            marginTop: '4px',
                            padding: '8px',
                            backgroundColor: '#ffffff',
                            borderRadius: '4px',
                            border: '1px solid #e7e7e9',
                          }}>
                            <strong>Feedback:</strong> {approval.approverFeedback}
                          </div>
                        )}
                      </div>
                      <span style={{
                        padding: '4px 10px',
                        borderRadius: '4px',
                        fontSize: '11px',
                        fontWeight: 600,
                        fontFamily: 'Inter, sans-serif',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        marginLeft: '8px',
                        flexShrink: 0,
                        ...statusColor,
                      }}>
                        {getStatusIcon(approval.status)}
                        {approval.status}
                      </span>
                    </div>
                    <div style={{
                      fontSize: '10px',
                      fontFamily: 'Inter, sans-serif',
                      color: '#939395',
                      marginTop: '8px',
                    }}>
                      {new Date(approval.createdAt).toLocaleDateString()}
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
