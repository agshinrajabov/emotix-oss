'use client';

import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { wsClient } from '@/lib/websocket';
import { workspaceApi } from '@/lib/api/workspaces';
import { Activity, MessageSquare, CheckCircle, Clock, Zap, Brain, Palette } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';

interface AgentAction {
  id: string;
  agentId: string;
  agentName: string;
  actionType: string;
  actionName: string;
  status: string;
  timestamp: Date;
  durationMs?: number;
}

interface AgentActivityFeedProps {
  workspaceId: string;
}

export function AgentActivityFeed({ workspaceId }: AgentActivityFeedProps) {
  const [activities, setActivities] = useState<AgentAction[]>([]);

  // Fetch initial actions from backend
  const { data: initialActions, isLoading } = useQuery({
    queryKey: ['workspace-actions', workspaceId],
    queryFn: () => workspaceApi.getActions(workspaceId, { limit: 50 }),
    enabled: !!workspaceId,
  });

  // Set initial actions
  useEffect(() => {
    if (initialActions) {
      const formattedActions = initialActions.map((action: any) => ({
        id: action.id,
        agentId: action.agent?.id || action.agentId,
        agentName: action.agent?.name || 'Unknown Agent',
        actionType: action.actionType,
        actionName: action.actionName || action.actionType,
        status: action.status,
        timestamp: new Date(action.createdAt),
        durationMs: action.durationMs,
      }));
      setActivities(formattedActions);
    }
  }, [initialActions]);

  useEffect(() => {
    // Listen for real-time agent actions
    const handleAgentAction = (data: any) => {
      const newActivity: AgentAction = {
        id: Math.random().toString(),
        agentId: data.agentId,
        agentName: data.agentName,
        actionType: data.actionType,
        actionName: data.actionName || data.actionType,
        status: data.status,
        timestamp: new Date(),
        durationMs: data.durationMs,
      };
      setActivities((prev) => [newActivity, ...prev].slice(0, 50)); // Keep last 50
    };

    const handleAgentStatus = (data: any) => {
      const newActivity: AgentAction = {
        id: Math.random().toString(),
        agentId: data.agentId,
        agentName: data.agentName || 'Agent',
        actionType: 'status_change',
        actionName: `Changed status to ${data.status}`,
        status: 'completed',
        timestamp: new Date(),
      };
      setActivities((prev) => [newActivity, ...prev].slice(0, 50));
    };

    wsClient.on('agent_action', handleAgentAction);
    wsClient.on('agent_status', handleAgentStatus);

    return () => {
      wsClient.off('agent_action', handleAgentAction);
      wsClient.off('agent_status', handleAgentStatus);
    };
  }, [workspaceId]);

  const getActionIcon = (actionType: string) => {
    switch (actionType) {
      case 'research':
        return Brain;
      case 'design':
        return Palette;
      case 'communicate':
        return MessageSquare;
      case 'task_completed':
        return CheckCircle;
      case 'status_change':
        return Activity;
      default:
        return Zap;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return { backgroundColor: '#dcfce7', color: '#15803d' };
      case 'in_progress':
      case 'started':
        return { backgroundColor: '#dbeafe', color: '#1e40af' };
      case 'failed':
        return { backgroundColor: '#fee2e2', color: '#991b1b' };
      default:
        return { backgroundColor: '#f3f4f6', color: '#636466' };
    }
  };

  const formatTimestamp = (timestamp: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - timestamp.getTime();
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHour = Math.floor(diffMin / 60);

    if (diffSec < 60) return `${diffSec}s ago`;
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHour < 24) return `${diffHour}h ago`;
    return timestamp.toLocaleDateString();
  };

  return (
    <div style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      borderRadius: '8px',
      border: '1px solid #e7e7e9',
      backgroundColor: '#ffffff',
      overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{
        padding: '16px',
        borderBottom: '1px solid #e7e7e9',
        flexShrink: 0,
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          marginBottom: '4px',
        }}>
          <Activity style={{ width: '18px', height: '18px', color: '#636466' }} />
          <h3 style={{
            fontSize: '16px',
            fontWeight: 600,
            fontFamily: 'Inter, sans-serif',
            color: '#0f1013',
            margin: 0,
          }}>
            Activity Feed
          </h3>
        </div>
        <p style={{
          fontSize: '12px',
          fontFamily: 'Inter, sans-serif',
          color: '#636466',
          margin: 0,
        }}>
          Real-time stream of agent actions and updates
        </p>
      </div>

      {/* Content */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '16px',
      }}>
        {isLoading ? (
          <div style={{
            textAlign: 'center',
            padding: '60px 20px',
          }}>
            <InlineSpinner size="md" />
            <p style={{
              fontSize: '13px',
              fontFamily: 'Inter, sans-serif',
              color: '#636466',
              margin: 0,
            }}>
              Loading activity feed...
            </p>
          </div>
        ) : activities.length === 0 ? (
          <div style={{
            textAlign: 'center',
            padding: '60px 20px',
          }}>
            <Activity style={{
              width: '48px',
              height: '48px',
              margin: '0 auto 16px',
              color: '#e7e7e9',
            }} />
            <p style={{
              fontSize: '13px',
              fontFamily: 'Inter, sans-serif',
              color: '#636466',
              margin: 0,
            }}>
              No activity yet. Agent actions will appear here in real-time.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {activities.map((activity) => {
              const Icon = getActionIcon(activity.actionType);
              const statusColor = getStatusColor(activity.status);
              
              return (
                <div
                  key={activity.id}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px',
                    padding: '12px',
                    backgroundColor: '#ffffff',
                    borderRadius: '8px',
                    border: '1px solid #e7e7e9',
                    transition: '0.2s',
                  }}
                  className="table-row-hover"
                >
                  <div style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #ddd6fe 0%, #bfdbfe 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <Icon style={{ width: '18px', height: '18px', color: '#8b5cf6' }} />
                  </div>
                  
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      gap: '8px',
                      marginBottom: '4px',
                    }}>
                      <p style={{
                        fontSize: '13px',
                        fontWeight: 500,
                        fontFamily: 'Inter, sans-serif',
                        color: '#0f1013',
                        margin: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}>
                        {activity.agentName}
                      </p>
                      <span style={{
                        fontSize: '11px',
                        fontFamily: 'Inter, sans-serif',
                        color: '#939395',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                      }}>
                        {formatTimestamp(activity.timestamp)}
                      </span>
                    </div>
                    
                    <p style={{
                      fontSize: '12px',
                      fontFamily: 'Inter, sans-serif',
                      color: '#636466',
                      margin: '0 0 8px 0',
                    }}>
                      {activity.actionName}
                    </p>
                    
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontSize: '11px',
                        fontWeight: 500,
                        fontFamily: 'Inter, sans-serif',
                        ...statusColor,
                      }}>
                        {activity.status}
                      </span>
                      
                      {activity.durationMs && (
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '11px',
                          fontFamily: 'Inter, sans-serif',
                          color: '#939395',
                        }}>
                          <Clock style={{ width: '12px', height: '12px' }} />
                          <span>{(activity.durationMs / 1000).toFixed(1)}s</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
