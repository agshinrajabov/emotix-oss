'use client';

import React, { useMemo } from 'react';
import { CheckCircle2, Clock, ArrowRight, X, Search, Brain, Palette, Package, Settings } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { projectApi } from '@/lib/api/projects';
import { type ActiveTask } from '@/lib/hooks/useActiveAgents';
import { useSmoothedProgress } from '@/lib/hooks/useSmoothedProgress';
import { STAGE_GROUPS, type StageGroup } from '@/lib/utils/progressStageMap';

interface RecentCompletion {
  id: string;
  title: string;
  completedAt: Date;
  type: string;
}

interface ActivityDropdownProps {
  activeTasks: ActiveTask[];
  recentCompletions: RecentCompletion[];
  onClose: () => void;
}

// Stage group icon mapping
const GROUP_ICONS: Record<StageGroup, React.ReactNode> = {
  setup:    <Settings style={{ width: 10, height: 10 }} />,
  research: <Search style={{ width: 10, height: 10 }} />,
  analysis: <Brain style={{ width: 10, height: 10 }} />,
  creation: <Palette style={{ width: 10, height: 10 }} />,
  delivery: <Package style={{ width: 10, height: 10 }} />,
};

// Agent avatar colors based on name hash
function getAgentColor(name?: string): string {
  if (!name) return 'var(--accent)';
  const colors = ['#6172f3', '#8b5cf6', '#ec4899', '#f97316', '#14b8a6', '#06b6d4'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

function getInitials(name?: string): string {
  if (!name) return 'AI';
  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

// Individual task card with smoothed progress
function ActiveTaskCard({ task, onStop }: { task: ActiveTask; onStop: (id: string, e: React.MouseEvent) => void }) {
  const { smoothedProgress, currentStageInfo, stageGroupIndex } = useSmoothedProgress({
    percentage: task.progress,
    stage: task.stage,
  });

  const elapsedText = useMemo(() => {
    const seconds = Math.floor((Date.now() - task.startedAt.getTime()) / 1000);
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
    return `${Math.floor(seconds / 3600)}h`;
  }, [task.startedAt]);

  return (
    <div style={{
      padding: '14px',
      backgroundColor: 'var(--paper)',
      border: '1px solid var(--whisper)',
      borderRadius: '10px',
      position: 'relative',
    }}>
      {/* Header: Avatar + Agent + Time + Stop */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        marginBottom: '10px',
      }}>
        {/* Agent Avatar */}
        <div style={{
          width: '28px',
          height: '28px',
          borderRadius: '50%',
          backgroundColor: getAgentColor(task.agentName),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}>
          <span style={{ fontSize: '10px', fontWeight: 700, color: '#fff' }}>
            {getInitials(task.agentName)}
          </span>
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)' }}>
              {task.agentName || 'AI Agent'}
            </span>
            {task.agentRole && (
              <span style={{
                fontSize: '10px',
                fontWeight: 500,
                color: 'var(--stone)',
                backgroundColor: 'var(--whisper)',
                padding: '1px 6px',
                borderRadius: '4px',
              }}>
                {task.agentRole}
              </span>
            )}
          </div>
        </div>

        <span style={{ fontSize: '11px', color: 'var(--stone)', flexShrink: 0 }}>
          {elapsedText}
        </span>

        {/* Stop button */}
        <button
          onClick={(e) => onStop(task.id, e)}
          title="Stop Task"
          style={{
            width: '22px',
            height: '22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'transparent',
            border: '1px solid var(--whisper)',
            borderRadius: '4px',
            cursor: 'pointer',
            color: 'var(--stone)',
            flexShrink: 0,
            transition: 'all 0.15s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = 'var(--error)';
            e.currentTarget.style.borderColor = 'var(--error)';
            e.currentTarget.style.color = '#fff';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
            e.currentTarget.style.borderColor = 'var(--whisper)';
            e.currentTarget.style.color = 'var(--stone)';
          }}
        >
          <X style={{ width: 12, height: 12 }} />
        </button>
      </div>

      {/* Task Title (stable) */}
      <p style={{
        fontSize: '12px',
        fontWeight: 500,
        color: 'var(--ink)',
        margin: '0 0 10px 0',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}>
        {task.taskTitle || task.title}
      </p>

      {/* Stage Stepper Dots */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        marginBottom: '10px',
      }}>
        {STAGE_GROUPS.map((group, i) => {
          const isCompleted = i < stageGroupIndex;
          const isActive = i === stageGroupIndex;
          return (
            <React.Fragment key={group.key}>
              {i > 0 && (
                <div style={{
                  flex: 1,
                  height: '2px',
                  backgroundColor: isCompleted ? 'var(--accent)' : 'var(--whisper)',
                  transition: 'background-color 0.4s ease',
                }} />
              )}
              <div
                title={group.label}
                style={{
                  width: '20px',
                  height: '20px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: isCompleted ? 'var(--accent)' : isActive ? 'var(--accent)' : 'transparent',
                  border: `2px solid ${isCompleted || isActive ? 'var(--accent)' : 'var(--whisper)'}`,
                  color: isCompleted || isActive ? '#fff' : 'var(--stone)',
                  transition: 'all 0.4s ease',
                  animation: isActive ? 'stepperPulse 2s ease-in-out infinite' : 'none',
                  flexShrink: 0,
                }}
              >
                {isCompleted ? (
                  <CheckCircle2 style={{ width: 10, height: 10 }} />
                ) : (
                  GROUP_ICONS[group.key]
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {/* Current action (friendly message) */}
      <p style={{
        fontSize: '11px',
        color: 'var(--stone)',
        margin: '0 0 8px 0',
        fontStyle: 'italic',
      }}>
        {currentStageInfo.label}
      </p>

      {/* Smoothed progress bar */}
      <div style={{
        width: '100%',
        height: '3px',
        backgroundColor: 'var(--whisper)',
        borderRadius: '2px',
        overflow: 'hidden',
        marginBottom: task.deliverables && task.deliverables.length > 0 ? '10px' : '0',
      }}>
        <div style={{
          width: `${smoothedProgress}%`,
          height: '100%',
          backgroundColor: 'var(--accent)',
          borderRadius: '2px',
          transition: 'width 0.6s cubic-bezier(0.4, 0, 0.2, 1)',
        }} />
      </div>

      {/* Deliverable chips */}
      {task.deliverables && task.deliverables.length > 0 && (
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '4px',
        }}>
          <AnimatePresence>
            {task.deliverables.map((d, i) => (
              <motion.span
                key={`${d.type}-${i}`}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                layout
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  fontSize: '10px',
                  fontWeight: 500,
                  color: 'var(--success)',
                  backgroundColor: 'rgba(16, 185, 129, 0.08)',
                  border: '1px solid rgba(16, 185, 129, 0.2)',
                  padding: '2px 8px',
                  borderRadius: '10px',
                }}
              >
                <CheckCircle2 style={{ width: 8, height: 8 }} />
                {d.title}
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

export function ActivityDropdown({ activeTasks, recentCompletions, onClose }: ActivityDropdownProps) {
  const router = useRouter();

  const formatTimeAgo = (date: Date) => {
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 60) return `${seconds}s ago`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  };

  const handleStopTask = async (taskId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();

    if (confirm('Are you sure you want to stop this task?')) {
      try {
        await projectApi.forceStopTask(taskId);
        onClose();
        window.location.reload();
      } catch (error) {
        console.error('Failed to stop task:', error);
        alert('Failed to stop task. Please try again.');
      }
    }
  };

  return (
    <div style={{
      position: 'absolute',
      top: 'calc(100% + 8px)',
      right: 0,
      width: '400px',
      maxHeight: '520px',
      backgroundColor: 'var(--paper)',
      border: '1px solid var(--whisper)',
      borderRadius: '12px',
      boxShadow: '0 10px 40px rgba(0,0,0,0.12)',
      overflow: 'hidden',
      zIndex: 1000,
    }}>
      {/* Header */}
      <div style={{
        padding: '16px 20px',
        borderBottom: '1px solid var(--whisper)',
      }}>
        <h3 style={{
          fontSize: '15px',
          fontWeight: 600,
          color: 'var(--ink)',
          margin: 0,
        }}>
          Agent Activity
        </h3>
        <p style={{
          fontSize: '12px',
          color: 'var(--stone)',
          margin: '4px 0 0 0',
        }}>
          Your AI agents working 24/7
        </p>
      </div>

      {/* Content */}
      <div style={{
        maxHeight: '400px',
        overflowY: 'auto',
      }}>
        {/* Active Tasks */}
        {activeTasks.length > 0 && (
          <div style={{ padding: '12px 16px' }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              marginBottom: '12px',
            }}>
              <div style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                backgroundColor: 'var(--accent)',
                animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
              }} />
              <span style={{
                fontSize: '11px',
                fontWeight: 600,
                color: 'var(--accent)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}>
                Working Now ({activeTasks.length})
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {activeTasks.slice(0, 3).map((task) => {
                if (!task || !task.id) return null;
                return (
                  <ActiveTaskCard
                    key={task.id}
                    task={task}
                    onStop={handleStopTask}
                  />
                );
              })}
              {activeTasks.length > 3 && (
                <p style={{
                  fontSize: '11px',
                  color: 'var(--stone)',
                  textAlign: 'center',
                  margin: '4px 0 0 0',
                }}>
                  +{activeTasks.length - 3} more running
                </p>
              )}
            </div>
          </div>
        )}

        {/* Recent Completions */}
        {recentCompletions.length > 0 && (
          <div style={{
            padding: '12px 16px',
            borderTop: activeTasks.length > 0 ? '1px solid var(--whisper)' : 'none',
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              marginBottom: '12px',
            }}>
              <CheckCircle2 style={{ width: '14px', height: '14px', color: 'var(--stone)' }} />
              <span style={{
                fontSize: '11px',
                fontWeight: 600,
                color: 'var(--stone)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}>
                Completed Today ({recentCompletions.length})
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {recentCompletions.slice(0, 3).map((completion) => (
                <div
                  key={completion.id}
                  style={{
                    padding: '10px 12px',
                    backgroundColor: 'var(--paper)',
                    border: '1px solid var(--whisper)',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    transition: 'background-color 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--whisper)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--paper)';
                  }}
                  onClick={() => {
                    router.push(`/research/${completion.id}`);
                    onClose();
                  }}
                >
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      flex: 1,
                      minWidth: 0,
                    }}>
                      <CheckCircle2 style={{
                        width: '14px',
                        height: '14px',
                        color: 'var(--success)',
                        flexShrink: 0,
                      }} />
                      <span style={{
                        fontSize: '13px',
                        color: 'var(--ink)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}>
                        {completion.title}
                      </span>
                    </div>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      flexShrink: 0,
                    }}>
                      <span style={{
                        fontSize: '11px',
                        color: 'var(--stone)',
                      }}>
                        {formatTimeAgo(completion.completedAt)}
                      </span>
                      <ArrowRight style={{
                        width: '12px',
                        height: '12px',
                        color: 'var(--stone)',
                        opacity: 0.5,
                      }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Empty State */}
        {activeTasks.length === 0 && recentCompletions.length === 0 && (
          <div style={{
            padding: '40px 20px',
            textAlign: 'center',
          }}>
            <Clock style={{
              width: '32px',
              height: '32px',
              color: 'var(--whisper)',
              margin: '0 auto 12px',
            }} />
            <p style={{
              fontSize: '13px',
              color: 'var(--stone)',
              margin: 0,
            }}>
              No active agents right now
            </p>
            <p style={{
              fontSize: '12px',
              color: 'var(--stone)',
              margin: '4px 0 0 0',
              opacity: 0.7,
            }}>
              Create a product to start agents working
            </p>
          </div>
        )}
      </div>

      {/* Footer */}
      <div style={{
        padding: '12px 16px',
        borderTop: '1px solid var(--whisper)',
      }}>
        <button
          onClick={() => {
            router.push('/settings/projects');
            onClose();
          }}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '8px',
            backgroundColor: 'transparent',
            border: 'none',
            borderRadius: '6px',
            fontSize: '13px',
            fontWeight: 500,
            color: 'var(--stone)',
            cursor: 'pointer',
            transition: 'background-color 0.15s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = 'var(--whisper)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          View All Products
          <ArrowRight style={{ width: '14px', height: '14px' }} />
        </button>
      </div>

      <style jsx>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); box-shadow: 0 0 0 0 rgba(97, 114, 243, 0.7); }
          50% { opacity: 0.85; transform: scale(1.25); box-shadow: 0 0 0 6px rgba(97, 114, 243, 0); }
        }
        @keyframes stepperPulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(97, 114, 243, 0.6); }
          50% { box-shadow: 0 0 0 8px rgba(97, 114, 243, 0); }
        }
      `}</style>
    </div>
  );
}
