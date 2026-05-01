'use client';

import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { autonomousApi, AutonomousConfigResponse } from '@/lib/api/autonomous';
import { Agent } from '@/types';
import { useSocket, wsClient } from '@/lib/websocket';
import {
  X,
  Play,
  Pause,
  Activity,
  TrendingUp,
  ChevronRight,
  Zap,
  Terminal,
} from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { toast } from 'sonner';
import { AutonomousAuditTrail } from './AutonomousAuditTrail';

interface AutonomousSidePanelProps {
  workspaceId: string;
  token: string;
  agents: Agent[];
  isOpen: boolean;
  onClose: () => void;
}

export function AutonomousSidePanel({
  workspaceId,
  token,
  agents: _agents,
  isOpen,
  onClose,
}: AutonomousSidePanelProps) {
  const queryClient = useQueryClient();
  const socket = useSocket();
  const [isExpanded, setIsExpanded] = useState(false);
  const [isLogExpanded, setIsLogExpanded] = useState(true);

  // Fetch config
  const { data: config, isLoading } = useQuery<AutonomousConfigResponse>({
    queryKey: ['autonomous-config', workspaceId],
    queryFn: () => autonomousApi.getConfig(workspaceId, token),
    enabled: isOpen,
    refetchInterval: 30000,
  });

  // Fetch tasks
  const { data: tasks = [] } = useQuery({
    queryKey: ['autonomous-tasks', workspaceId],
    queryFn: () => autonomousApi.getTasks(workspaceId, undefined, token),
    enabled: isOpen && isExpanded,
    refetchInterval: 15000,
  });

  // Fetch budget
  const { data: budget } = useQuery({
    queryKey: ['workspace-budget', workspaceId],
    queryFn: () => autonomousApi.getBudgetStatus(workspaceId, token),
    enabled: isOpen,
    refetchInterval: 60000,
  });

  // Join workspace room for WebSocket events
  useEffect(() => {
    if (!isOpen || !workspaceId) return;

    wsClient.joinWorkspace(workspaceId);

    return () => {
      // wsClient.leaveWorkspace(workspaceId);
    };
  }, [isOpen, workspaceId]);

  // WebSocket subscriptions for real-time updates
  useEffect(() => {
    if (!socket || !isOpen) return;

    const handleUpdate = () => {
      queryClient.invalidateQueries({ queryKey: ['autonomous-config', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['autonomous-tasks', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['autonomous-audit-logs', workspaceId] });
    };

    socket.on('autonomous_phase_changed', handleUpdate);
    socket.on('autonomous_cycle_completed', handleUpdate);
    socket.on('task_completed', handleUpdate);
    socket.on('autonomous:audit_log', handleUpdate);

    return () => {
      socket.off('autonomous_phase_changed', handleUpdate);
      socket.off('autonomous_cycle_completed', handleUpdate);
      socket.off('task_completed', handleUpdate);
      socket.off('autonomous:audit_log', handleUpdate);
    };
  }, [socket, isOpen, workspaceId, queryClient]);

  // Toggle mutation
  const toggleMutation = useMutation({
    mutationFn: () => autonomousApi.toggleAutonomousMode(
      workspaceId,
      !config?.enabled,
      {
        qualityThreshold: 70,
        cycleInterval: 2,
        safetyLimits: {
          maxCostPerDay: 10,
          maxTasksPerDay: 20,
          maxConcurrentTasks: 3,
        },
      },
      token
    ),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['autonomous-config', workspaceId] });
      toast.success(data.enabled ? 'Autopilot enabled' : 'Autopilot disabled');
    },
    onError: (error: Error) => {
      toast.error('Failed', { description: error.message });
    },
  });

  // Run cycle mutation
  const runCycleMutation = useMutation({
    mutationFn: () => autonomousApi.runDirectorCycle(workspaceId, token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['autonomous-tasks', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['autonomous-audit-logs', workspaceId] });
      toast.success('Cycle started successfully!', { id: 'run-cycle' });
    },
    onError: (error: Error) => {
      toast.error('Cycle failed', { id: 'run-cycle', description: error.message });
    },
  });

  // Emergency stop
  const stopMutation = useMutation({
    mutationFn: () => autonomousApi.emergencyStop(workspaceId, token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['autonomous-config', workspaceId] });
      toast.warning('Autopilot stopped');
    },
  });

  const isActive = config?.enabled || false;
  const phase = config?.phase || 'idle';
  const runningCount = tasks.filter(t => t.status === 'running').length;
  const completedCount = tasks.filter(t => t.status === 'completed').length;

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.2)',
          zIndex: 99,
        }}
      />

      {/* Compact Panel */}
      <div
        style={{
          position: 'fixed',
          top: '80px',
          right: '20px',
          width: '320px',
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.12)',
          zIndex: 100,
          overflow: 'hidden',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #f0f0f0',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: isActive ? '#10b981' : '#e5e7eb',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'background-color 0.2s',
              }}
            >
              <Zap size={16} color={isActive ? '#ffffff' : '#9ca3af'} />
            </div>
            <div>
              <div style={{ fontSize: '14px', fontWeight: 600, color: '#111' }}>
                Autopilot
              </div>
              <div style={{ fontSize: '11px', color: '#6b7280' }}>
                {isActive ? getPhaseLabel(phase) : 'Disabled'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              onClick={() => toggleMutation.mutate()}
              disabled={toggleMutation.isPending || isLoading}
              style={{
                width: '44px',
                height: '24px',
                borderRadius: '12px',
                border: 'none',
                backgroundColor: isActive ? '#10b981' : '#e5e7eb',
                cursor: 'pointer',
                position: 'relative',
                transition: 'background-color 0.2s',
                opacity: toggleMutation.isPending ? 0.5 : 1,
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: '2px',
                  left: isActive ? '22px' : '2px',
                  width: '20px',
                  height: '20px',
                  borderRadius: '10px',
                  backgroundColor: '#ffffff',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                  transition: 'left 0.2s',
                }}
              />
            </button>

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
              <X size={16} color="#9ca3af" />
            </button>
          </div>
        </div>

        {/* Quick Stats */}
        {isActive && (
          <div
            style={{
              padding: '12px 16px',
              display: 'flex',
              gap: '12px',
              borderBottom: '1px solid #f0f0f0',
            }}
          >
            <QuickStat
              label="Running"
              value={runningCount}
              color="#f59e0b"
              icon={<Activity size={12} />}
            />
            <QuickStat
              label="Done"
              value={completedCount}
              color="#10b981"
              icon={<TrendingUp size={12} />}
            />
            {budget && (
              <QuickStat
                label="Credits"
                value={`${budget.currentCost.toFixed(0)}`}
                color="#6366f1"
                subtext={`/${budget.limit}`}
              />
            )}
          </div>
        )}

        {/* Action Buttons */}
        {isActive && (
          <div
            style={{
              padding: '12px 16px',
              display: 'flex',
              gap: '8px',
            }}
          >
            <button
              onClick={() => runCycleMutation.mutate()}
              disabled={runCycleMutation.isPending}
              style={{
                flex: 1,
                height: '36px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: runCycleMutation.isPending ? '#dbeafe' : '#f3f4f6',
                color: runCycleMutation.isPending ? '#2563eb' : '#374151',
                fontSize: '13px',
                fontWeight: 500,
                cursor: runCycleMutation.isPending ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                transition: 'all 0.15s',
              }}
            >
              {runCycleMutation.isPending ? (
                <>
                  <InlineSpinner size="sm" />
                  Analyzing...
                </>
              ) : (
                <>
                  <Play size={14} /> Analyze & Improve
                </>
              )}
            </button>
            <button
              onClick={() => stopMutation.mutate()}
              disabled={stopMutation.isPending}
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                border: '1px solid #fecaca',
                backgroundColor: '#fef2f2',
                color: '#dc2626',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Pause size={14} />
            </button>
          </div>
        )}

        {/* Audit Trail Section */}
        {isActive && (
          <div style={{ borderTop: '1px solid #f0f0f0' }}>
            <button
              onClick={() => setIsLogExpanded(!isLogExpanded)}
              style={{
                width: '100%',
                padding: '10px 16px',
                border: 'none',
                backgroundColor: '#fafafa',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '12px',
                fontWeight: 500,
                color: '#6b7280',
              }}
            >
              <span className="flex items-center gap-2">
                <Terminal size={14} />
                Activity Audit Trail
              </span>
              <ChevronRight
                size={14}
                className={`transition-transform duration-200 ${isLogExpanded ? 'rotate-90' : ''}`}
              />
            </button>

            {isLogExpanded && (
              <div className="bg-slate-50 p-2 overflow-hidden border-t border-slate-100">
                <AutonomousAuditTrail workspaceId={workspaceId} compact />
              </div>
            )}
          </div>
        )}

        {/* Tasks Section */}
        {isActive && (
          <div style={{ borderTop: '1px solid #f0f0f0' }}>
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              style={{
                width: '100%',
                padding: '10px 16px',
                border: 'none',
                backgroundColor: '#fafafa',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '12px',
                fontWeight: 500,
                color: '#6b7280',
              }}
            >
              <span>Recent Tasks ({tasks.length})</span>
              <ChevronRight
                size={14}
                className={`transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`}
              />
            </button>

            {isExpanded && tasks.length > 0 && (
              <div className="max-h-[200px] overflow-y-auto p-2 space-y-1">
                {tasks.slice(0, 5).map(task => (
                  <div key={task.id} className="p-2 bg-white rounded border border-slate-100 text-xs">
                    <div className="font-medium text-slate-800 truncate">{task.title}</div>
                    <div className="text-slate-500 text-[10px] mt-0.5">{task.status}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Empty State */}
        {!isActive && (
          <div style={{ padding: '24px 16px', textAlign: 'center' }}>
            <div style={{ fontSize: '13px', color: '#6b7280', marginBottom: '12px' }}>
              Enable autopilot to let AI manage your workspace automatically
            </div>
            <button
              onClick={() => toggleMutation.mutate()}
              disabled={toggleMutation.isPending}
              style={{
                padding: '10px 20px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'var(--accent)',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              Enable Autopilot
            </button>
          </div>
        )}
      </div>
    </>
  );
}

function QuickStat({ label, value, color, icon, subtext }: any) {
  return (
    <div style={{ flex: 1, textAlign: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', marginBottom: '2px' }}>
        {icon && <span style={{ color }}>{icon}</span>}
        <span style={{ fontSize: '10px', color: '#9ca3af', textTransform: 'uppercase' }}>{label}</span>
      </div>
      <div style={{ fontSize: '16px', fontWeight: 700, color: '#111' }}>
        {value}{subtext && <span style={{ fontSize: '11px', fontWeight: 400, color: '#9ca3af' }}>{subtext}</span>}
      </div>
    </div>
  );
}

function getPhaseLabel(phase: string): string {
  switch (phase) {
    case 'idle': return 'Idle';
    case 'analyzing': return 'Analyzing...';
    case 'active': return 'Working';
    case 'paused': return 'Paused';
    default: return 'Active';
  }
}
