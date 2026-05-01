import { Task } from '@/types';
import { Clock, Flag, Play, Pause, CheckCircle2, AlertCircle, RotateCcw, StopCircle } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { projectApi } from '@/lib/api/projects';
import { toast } from 'sonner';

interface TaskCardProps {
  task: Task;
  workspaceId: string;
  onClick?: () => void;
}

export function TaskCard({ task, workspaceId, onClick }: TaskCardProps) {
  const queryClient = useQueryClient();

  const updateStatusMutation = useMutation({
    mutationFn: (newStatus: string) => projectApi.updateTask(task.id, { status: newStatus }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
    },
  });

  const forceStopMutation = useMutation({
    mutationFn: () => projectApi.forceStopTask(task.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
      toast.success('Task stopped successfully');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'Failed to stop task');
    },
  });

  const handleStatusClick = (e: React.MouseEvent, newStatus: string) => {
    e.stopPropagation();
    updateStatusMutation.mutate(newStatus);
  };

  const handleForceStop = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('Are you sure you want to force stop this task? This will cancel the current execution.')) {
      forceStopMutation.mutate();
    }
  };

  const getBadgeColors = (status: string) => {
    switch (status) {
      case 'pending': return { bg: '#f3f4f6', color: '#6b7280' };
      case 'in_progress': return { bg: '#dbeafe', color: '#2563eb' };
      case 'completed': return { bg: '#dcfce7', color: '#16a34a' };
      case 'blocked': return { bg: '#fee2e2', color: '#dc2626' };
      case 'pending_approval': return { bg: '#fef3c7', color: '#d97706' };
      case 'cancelled': return { bg: '#fef2f2', color: '#991b1b' };
      default: return { bg: '#f3f4f6', color: '#6b7280' };
    }
  };

  const getPriorityColors = (priority: string) => {
    switch (priority) {
      case 'low': return { bg: '#f3f4f6', color: '#6b7280' };
      case 'medium': return { bg: '#dbeafe', color: '#2563eb' };
      case 'high': return { bg: '#fed7aa', color: '#ea580c' };
      case 'urgent': return { bg: '#fee2e2', color: '#dc2626' };
      default: return { bg: '#f3f4f6', color: '#6b7280' };
    }
  };

  const statusBadge = getBadgeColors(task.status);
  const priorityBadge = getPriorityColors(task.priority);

  return (
    <div
      onClick={onClick}
      style={{
        position: 'relative',
        padding: '12px',
        borderRadius: '6px',
        border: '1px solid #e7e7e9',
        backgroundColor: '#ffffff',
        cursor: 'pointer',
        transition: 'all 0.2s',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(0, 0, 0, 0.1)';
        e.currentTarget.style.transform = 'translateY(-1px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = 'none';
        e.currentTarget.style.transform = 'translateY(0)';
      }}
    >
      {/* Force Stop Button for Running Tasks - Bottom Right Corner */}
      {task.status === 'in_progress' && (
        <button
          onClick={handleForceStop}
          disabled={forceStopMutation.isPending}
          title="Force stop task"
          style={{
            position: 'absolute',
            bottom: '8px',
            right: '8px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '6px',
            borderRadius: '6px',
            backgroundColor: '#ffffff',
            border: '1px solid #e7e7e9',
            cursor: forceStopMutation.isPending ? 'not-allowed' : 'pointer',
            transition: 'all 0.2s',
            zIndex: 10,
            opacity: forceStopMutation.isPending ? 0.5 : 1,
          }}
          onMouseEnter={(e) => {
            if (!forceStopMutation.isPending) {
              e.currentTarget.style.backgroundColor = '#fee2e2';
              e.currentTarget.style.borderColor = '#dc2626';
            }
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = '#ffffff';
            e.currentTarget.style.borderColor = '#e7e7e9';
          }}
        >
          <StopCircle style={{ width: '14px', height: '14px', color: '#dc2626' }} />
        </button>
      )}

      {/* Restart Button for Completed Tasks - Bottom Right Corner */}
      {task.status === 'completed' && (
        <button
          onClick={(e) => handleStatusClick(e, 'pending')}
          title="Restart task"
          style={{
            position: 'absolute',
            bottom: '8px',
            right: '8px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '6px',
            borderRadius: '6px',
            backgroundColor: '#ffffff',
            border: '1px solid #e7e7e9',
            cursor: 'pointer',
            transition: 'all 0.2s',
            zIndex: 10,
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#dcfce7';
            e.currentTarget.style.borderColor = '#16a34a';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = '#ffffff';
            e.currentTarget.style.borderColor = '#e7e7e9';
          }}
        >
          <RotateCcw style={{ width: '14px', height: '14px', color: '#16a34a' }} />
        </button>
      )}

      {/* Task Title */}
      <h4 style={{
        fontSize: '13px',
        fontWeight: 600,
        fontFamily: 'Inter, sans-serif',
        color: '#0f1013',
        marginBottom: '6px',
        wordBreak: 'break-word',
        overflowWrap: 'break-word',
      }}>
        {task.title}
      </h4>

      {/* Task Description */}
      {task.description && (
        <p style={{
          fontSize: '12px',
          fontFamily: 'Inter, sans-serif',
          color: '#636466',
          marginBottom: '10px',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          wordBreak: 'break-word',
          overflowWrap: 'break-word',
        }}>
          {task.description}
        </p>
      )}

      {/* Task Metadata */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {/* Status & Priority */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '2px 8px',
              borderRadius: '10px',
              fontSize: '11px',
              fontWeight: 600,
              fontFamily: 'Inter, sans-serif',
              backgroundColor: statusBadge.bg,
              color: statusBadge.color,
            }}
          >
            {task.status.replace('_', ' ')}
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 8px',
              borderRadius: '10px',
              fontSize: '11px',
              fontWeight: 600,
              fontFamily: 'Inter, sans-serif',
              backgroundColor: priorityBadge.bg,
              color: priorityBadge.color,
            }}
          >
            <Flag style={{ width: '10px', height: '10px' }} />
            {task.priority}
          </span>
        </div>

        {/* Assigned Agent */}
        {task.assignedTo && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <div
              style={{
                width: '20px',
                height: '20px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #a78bfa 0%, #60a5fa 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '9px',
                fontWeight: 600,
                fontFamily: 'Inter, sans-serif',
                color: '#ffffff',
              }}
            >
              {task.assignedTo.name.substring(0, 2).toUpperCase()}
            </div>
            <span style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466' }}>
              {task.assignedTo.name}
            </span>
          </div>
        )}

        {/* Deadline */}
        {task.deadline && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Clock style={{ width: '12px', height: '12px', color: '#636466' }} />
            <span style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#636466' }}>
              {new Date(task.deadline).toLocaleDateString()}
            </span>
          </div>
        )}

        {/* Quick Status Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', paddingTop: '8px', marginTop: '8px', borderTop: '1px solid #e7e7e9' }}>
          {task.status !== 'completed' && (
            <>
              {task.status !== 'in_progress' && task.assignedTo && (
                <button
                  onClick={(e) => handleStatusClick(e, 'in_progress')}
                  disabled={updateStatusMutation.isPending}
                  style={{
                    height: '28px',
                    padding: '0 10px',
                    borderRadius: '6px',
                    border: '1px solid #e7e7e9',
                    backgroundColor: '#ffffff',
                    color: '#636466',
                    fontSize: '11px',
                    fontWeight: 500,
                    fontFamily: 'Inter, sans-serif',
                    cursor: updateStatusMutation.isPending ? 'not-allowed' : 'pointer',
                    opacity: updateStatusMutation.isPending ? 0.5 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    transition: 'all 0.2s',
                  }}
                >
                  <Play style={{ width: '12px', height: '12px' }} />
                  Start
                </button>
              )}
              {task.status !== 'in_progress' && !task.assignedTo && (
                <div style={{
                  fontSize: '11px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#d97706',
                  backgroundColor: '#fef3c7',
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid #fde68a',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  flex: 1,
                }}>
                  <AlertCircle style={{ width: '12px', height: '12px' }} />
                  Assign an agent
                </div>
              )}
              {task.status === 'in_progress' && (
                <button
                  onClick={(e) => handleStatusClick(e, 'pending')}
                  disabled={updateStatusMutation.isPending}
                  style={{
                    height: '28px',
                    padding: '0 10px',
                    borderRadius: '6px',
                    border: '1px solid #e7e7e9',
                    backgroundColor: '#ffffff',
                    color: '#636466',
                    fontSize: '11px',
                    fontWeight: 500,
                    fontFamily: 'Inter, sans-serif',
                    cursor: updateStatusMutation.isPending ? 'not-allowed' : 'pointer',
                    opacity: updateStatusMutation.isPending ? 0.5 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    transition: 'all 0.2s',
                  }}
                >
                  <Pause style={{ width: '12px', height: '12px' }} />
                  Pause
                </button>
              )}
              {task.status !== 'completed' && (
                <button
                  onClick={(e) => handleStatusClick(e, 'completed')}
                  disabled={updateStatusMutation.isPending}
                  style={{
                    height: '28px',
                    padding: '0 10px',
                    borderRadius: '6px',
                    border: '1px solid #e7e7e9',
                    backgroundColor: '#ffffff',
                    color: '#636466',
                    fontSize: '11px',
                    fontWeight: 500,
                    fontFamily: 'Inter, sans-serif',
                    cursor: updateStatusMutation.isPending ? 'not-allowed' : 'pointer',
                    opacity: updateStatusMutation.isPending ? 0.5 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    transition: 'all 0.2s',
                  }}
                >
                  <CheckCircle2 style={{ width: '12px', height: '12px' }} />
                  Complete
                </button>
              )}
              {task.status === 'blocked' && (
                <button
                  onClick={(e) => handleStatusClick(e, 'pending')}
                  disabled={updateStatusMutation.isPending}
                  style={{
                    height: '28px',
                    padding: '0 10px',
                    borderRadius: '6px',
                    border: '1px solid #e7e7e9',
                    backgroundColor: '#ffffff',
                    color: '#636466',
                    fontSize: '11px',
                    fontWeight: 500,
                    fontFamily: 'Inter, sans-serif',
                    cursor: updateStatusMutation.isPending ? 'not-allowed' : 'pointer',
                    opacity: updateStatusMutation.isPending ? 0.5 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    transition: 'all 0.2s',
                  }}
                >
                  <AlertCircle style={{ width: '12px', height: '12px' }} />
                  Reset
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

