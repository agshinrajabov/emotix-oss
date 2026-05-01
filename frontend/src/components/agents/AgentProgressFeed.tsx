'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { wsClient } from '@/lib/websocket';

interface ProgressEvent {
  agentId: string;
  agentName: string;
  taskId: string;
  type: 'thinking' | 'step_started' | 'tool_call' | 'tool_result';
  content?: string;
  toolName?: string;
  timestamp: number;
}

interface AgentProgressFeedProps {
  workspaceId: string;
  taskId?: string;
}

export function AgentProgressFeed({ workspaceId: _workspaceId, taskId }: AgentProgressFeedProps) {
  const [events, setEvents] = useState<ProgressEvent[]>([]);
  const [isConnected, setIsConnected] = useState(wsClient.isConnected());

  useEffect(() => {
    setIsConnected(wsClient.isConnected());

    const handleConnect = () => setIsConnected(true);
    const handleDisconnect = () => setIsConnected(false);

    const handleProgress = (data: any) => {
      if (taskId && data.taskId !== taskId) return;

      const event: ProgressEvent = {
        ...data,
        timestamp: Date.now(),
      };

      setEvents((prev) => [...prev, event].slice(-20));
    };

    wsClient.on('connect', handleConnect);
    wsClient.on('disconnect', handleDisconnect);
    wsClient.on('agent_progress', handleProgress);

    return () => {
      wsClient.off('connect', handleConnect);
      wsClient.off('disconnect', handleDisconnect);
      wsClient.off('agent_progress', handleProgress);
    };
  }, [taskId]);

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getEventMessage = (event: ProgressEvent): string => {
    switch (event.type) {
      case 'thinking':
        return event.content || 'Thinking...';
      case 'tool_call':
        return `Using ${event.toolName || 'tool'}`;
      case 'tool_result':
        return `${event.toolName || 'Tool'} completed`;
      case 'step_started':
        return 'Processing...';
      default:
        return 'Working...';
    }
  };

  return (
    <div style={{
      backgroundColor: '#ffffff',
      borderRadius: '8px',
      border: '1px solid #e7e7e9',
      overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{
        padding: '12px 16px',
        borderBottom: '1px solid #e7e7e9',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <h3 style={{
          fontSize: '14px',
          fontWeight: 500,
          fontFamily: 'Inter, sans-serif',
          color: '#0f1013',
          margin: 0,
        }}>
          Activity
        </h3>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '3px 8px',
          backgroundColor: isConnected ? '#d1fae5' : '#f8f8f8',
          borderRadius: '4px',
        }}>
          <div style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            backgroundColor: isConnected ? '#10b981' : '#939395',
          }} />
          <span style={{
            fontSize: '11px',
            fontWeight: 500,
            color: isConnected ? '#10b981' : '#939395',
            fontFamily: 'Inter, sans-serif',
          }}>
            {isConnected ? 'Live' : 'Offline'}
          </span>
        </div>
      </div>

      {/* Content */}
      <div style={{
        maxHeight: '240px',
        overflowY: 'auto',
        padding: '8px',
      }}>
        {events.length === 0 ? (
          <div style={{
            padding: '32px 16px',
            textAlign: 'center',
          }}>
            <Clock style={{ width: 24, height: 24, color: '#939395', margin: '0 auto 8px' }} />
            <p style={{
              fontSize: '13px',
              fontFamily: 'Inter, sans-serif',
              color: '#636466',
              margin: 0,
            }}>
              No activity yet
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {events.map((event, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  backgroundColor: '#f8f8f8',
                }}
              >
                {event.type === 'tool_result' ? (
                  <CheckCircle2 style={{ width: 14, height: 14, color: '#10b981', flexShrink: 0 }} />
                ) : (
                  <InlineSpinner size="sm" />
                )}

                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{
                    fontSize: '13px',
                    fontFamily: 'Inter, sans-serif',
                    color: '#0f1013',
                    margin: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}>
                    {getEventMessage(event)}
                  </p>
                </div>

                <span style={{
                  fontSize: '11px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#939395',
                  flexShrink: 0,
                }}>
                  {formatTime(event.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
