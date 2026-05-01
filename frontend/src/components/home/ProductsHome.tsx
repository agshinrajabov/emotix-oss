'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  FileText,
  Clock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Plus,
  TrendingUp
} from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { projectApi } from '@/lib/api/projects';

interface ProductsHomeProps {
  workspaceId: string;
}

export function ProductsHome({ workspaceId }: ProductsHomeProps) {
  const router = useRouter();

  const { data: projects, isLoading } = useQuery({
    queryKey: ['projects', workspaceId],
    queryFn: () => projectApi.getByWorkspace(workspaceId),
    staleTime: 30000,
  });

  if (isLoading) {
    return (
      <div style={{
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        <InlineSpinner size="lg" />
      </div>
    );
  }

  const sortedProjects = [...(projects || [])].sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  // Calculate stats
  const totalTasks = sortedProjects.reduce((sum, p) => sum + (p.tasks?.length || 0), 0);
  const completedTasks = sortedProjects.reduce((sum, p) =>
    sum + (p.tasks?.filter(t => t.status === 'completed').length || 0), 0);
  const inProgressTasks = sortedProjects.reduce((sum, p) =>
    sum + (p.tasks?.filter(t => t.status === 'in_progress').length || 0), 0);

  return (
    <div style={{
      height: '100%',
      backgroundColor: '#f8f8f8',
      overflow: 'auto',
    }}>
      <div style={{
        maxWidth: 900,
        margin: '0 auto',
        padding: '32px 24px',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '20px',
        }}>
          <div>
            <h1 style={{
              fontSize: '20px',
              fontWeight: 600,
              color: '#0f1013',
              fontFamily: 'Inter, sans-serif',
              marginBottom: '4px',
            }}>
              Products
            </h1>
            <p style={{
              fontSize: '14px',
              color: '#636466',
              fontFamily: 'Inter, sans-serif',
            }}>
              Your product research projects
            </p>
          </div>

          <button
            onClick={() => router.push('/start')}
            className="login-button"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              fontSize: '13px',
              fontWeight: 500,
              color: '#ffffff',
              backgroundColor: 'var(--accent)',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              fontFamily: 'Inter, sans-serif',
            }}
          >
            <Plus style={{ width: 14, height: 14 }} />
            New Product
          </button>
        </div>

        {/* Running Tasks Banner - Show when there are in_progress tasks */}
        {inProgressTasks > 0 && (() => {
          // Find the first in_progress task (flatten from projects)
          const runningTask = sortedProjects
            .flatMap(p => p.tasks || [])
            .find(t => t.status === 'in_progress');

          if (!runningTask) return null;

          const handleCancel = async () => {
            if (!confirm('Are you sure you want to cancel this research? Progress will be lost.')) return;
            try {
              await projectApi.forceStopTask(runningTask.id);
              // Refetch projects to update the UI
              window.location.reload();
            } catch (error) {
              console.error('Failed to cancel task:', error);
              alert('Failed to cancel task. Please try again.');
            }
          };

          return (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              backgroundColor: '#fef3c7',
              border: '1px solid #fbbf24',
              borderRadius: '8px',
              marginBottom: '20px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <InlineSpinner size="md" />
                <span style={{
                  fontSize: '13px',
                  fontWeight: 500,
                  color: '#92400e',
                  fontFamily: 'Inter, sans-serif',
                }}>
                  "{runningTask.title?.substring(0, 40)}..." is running in the background
                </span>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={() => router.push(`/start/generating?task=${runningTask.id}`)}
                  style={{
                    padding: '6px 12px',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: '#ffffff',
                    backgroundColor: 'var(--accent)',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontFamily: 'Inter, sans-serif',
                  }}
                >
                  Resume
                </button>
                <button
                  onClick={handleCancel}
                  style={{
                    padding: '6px 12px',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: '#dc2626',
                    backgroundColor: '#ffffff',
                    border: '1px solid #dc2626',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontFamily: 'Inter, sans-serif',
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          );
        })()}

        {/* Stats Bar - Only show if we have projects */}
        {sortedProjects.length > 0 && (
          <div style={{
            display: 'flex',
            gap: '12px',
            marginBottom: '20px',
          }}>
            {[
              { label: 'Products', value: sortedProjects.length, color: '#0f1013' },
              { label: 'Completed', value: completedTasks, color: '#10b981' },
              { label: 'In Progress', value: inProgressTasks, color: '#6172f3' },
              { label: 'Total Tasks', value: totalTasks, color: '#636466' },
            ].map((stat, i) => (
              <div
                key={i}
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #e7e7e9',
                  borderRadius: '8px',
                  padding: '12px 16px',
                  flex: 1,
                }}
              >
                <div style={{
                  fontSize: '20px',
                  fontWeight: 600,
                  color: stat.color,
                  fontFamily: 'Inter, sans-serif',
                  marginBottom: '2px',
                }}>
                  {stat.value}
                </div>
                <div style={{
                  fontSize: '12px',
                  color: '#939395',
                  fontFamily: 'Inter, sans-serif',
                }}>
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty State */}
        {sortedProjects.length === 0 && (
          <div style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e7e7e9',
            borderRadius: '8px',
            padding: '48px 24px',
            textAlign: 'center',
          }}>
            <div style={{
              width: 48,
              height: 48,
              margin: '0 auto 16px',
              backgroundColor: '#f8f8f8',
              borderRadius: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <TrendingUp style={{ width: 24, height: 24, color: '#939395' }} />
            </div>

            <h3 style={{
              fontSize: '16px',
              fontWeight: 500,
              color: '#0f1013',
              fontFamily: 'Inter, sans-serif',
              marginBottom: '8px',
            }}>
              Start your first product research
            </h3>

            <p style={{
              fontSize: '14px',
              color: '#636466',
              fontFamily: 'Inter, sans-serif',
              marginBottom: '20px',
              maxWidth: 360,
              margin: '0 auto 20px',
              lineHeight: '20px',
            }}>
              Describe your product idea and get AI-generated market research, competitor analysis, user personas, and more.
            </p>

            <button
              onClick={() => router.push('/start')}
              className="login-button"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '10px 18px',
                fontSize: '14px',
                fontWeight: 500,
                color: '#ffffff',
                backgroundColor: 'var(--accent)',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontFamily: 'Inter, sans-serif',
              }}
            >
              Start now
              <ArrowRight style={{ width: 16, height: 16 }} />
            </button>
          </div>
        )}

        {/* Products Grid */}
        {sortedProjects.length > 0 && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: '12px',
          }}>
            {sortedProjects.map((project) => {
              const tasks = project.tasks || [];
              const completedCount = tasks.filter(t => t.status === 'completed').length;
              const totalCount = tasks.length;
              const hasInProgress = tasks.some(t => t.status === 'in_progress');
              const hasFailed = tasks.some(t => t.status === 'failed' || t.status === 'blocked');

              let status: 'complete' | 'in_progress' | 'failed' | 'empty' = 'empty';
              if (totalCount > 0) {
                if (completedCount === totalCount) status = 'complete';
                else if (hasFailed) status = 'failed';
                else if (hasInProgress || completedCount > 0) status = 'in_progress';
              }

              const statusConfig = {
                complete: { color: '#10b981', bg: '#d1fae5', icon: <CheckCircle2 style={{ width: 12, height: 12 }} />, text: 'Complete' },
                in_progress: { color: '#6172f3', bg: '#e0eaff', icon: <Clock style={{ width: 12, height: 12 }} />, text: 'In Progress' },
                failed: { color: '#ef4444', bg: '#fee2e2', icon: <AlertCircle style={{ width: 12, height: 12 }} />, text: 'Issues' },
                empty: { color: '#939395', bg: '#f8f8f8', icon: <FileText style={{ width: 12, height: 12 }} />, text: 'No tasks' },
              };

              const config = statusConfig[status];

              // Get the main task (first completed or first task)
              const mainTask = tasks.find(t => t.status === 'completed') || tasks[0];

              return (
                <div
                  key={project.id}
                  onClick={() => {
                    if (mainTask && mainTask.status === 'completed') {
                      router.push(`/workspace/${workspaceId}/reports/${mainTask.id}`);
                    } else {
                      router.push(`/dashboard?tab=projects`);
                    }
                  }}
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #e7e7e9',
                    borderRadius: '8px',
                    padding: '16px',
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = '#c3c3c4';
                    e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#e7e7e9';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  {/* Header with status */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '10px',
                  }}>
                    <div style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '3px 8px',
                      backgroundColor: config.bg,
                      borderRadius: '4px',
                    }}>
                      <span style={{ color: config.color }}>{config.icon}</span>
                      <span style={{
                        fontSize: '11px',
                        fontWeight: 500,
                        color: config.color,
                        fontFamily: 'Inter, sans-serif',
                      }}>
                        {config.text}
                      </span>
                    </div>

                    <span style={{
                      fontSize: '11px',
                      color: '#939395',
                      fontFamily: 'Inter, sans-serif',
                    }}>
                      {new Date(project.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric'
                      })}
                    </span>
                  </div>

                  {/* Title */}
                  <h3 style={{
                    fontSize: '14px',
                    fontWeight: 500,
                    color: '#0f1013',
                    fontFamily: 'Inter, sans-serif',
                    marginBottom: '4px',
                    lineHeight: '20px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                  }}>
                    {project.name}
                  </h3>

                  {/* Description */}
                  {project.description && (
                    <p style={{
                      fontSize: '13px',
                      color: '#636466',
                      fontFamily: 'Inter, sans-serif',
                      lineHeight: '18px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                    }}>
                      {project.description}
                    </p>
                  )}

                  {/* Progress bar */}
                  {totalCount > 0 && (
                    <div style={{ marginTop: '12px' }}>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: '4px',
                      }}>
                        <span style={{
                          fontSize: '11px',
                          color: '#636466',
                          fontFamily: 'Inter, sans-serif',
                        }}>
                          {completedCount}/{totalCount} deliverables
                        </span>
                        <span style={{
                          fontSize: '11px',
                          color: '#939395',
                          fontFamily: 'Inter, sans-serif',
                        }}>
                          {Math.round((completedCount / totalCount) * 100)}%
                        </span>
                      </div>
                      <div style={{
                        height: 4,
                        backgroundColor: '#e7e7e9',
                        borderRadius: 2,
                        overflow: 'hidden',
                      }}>
                        <div
                          style={{
                            height: '100%',
                            width: `${(completedCount / totalCount) * 100}%`,
                            backgroundColor: status === 'complete' ? '#10b981' : '#6172f3',
                            borderRadius: 2,
                            transition: 'width 0.3s ease',
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* New Product Card */}
            <div
              onClick={() => router.push('/start')}
              style={{
                backgroundColor: '#ffffff',
                border: '1px dashed #e7e7e9',
                borderRadius: '8px',
                padding: '16px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 140,
                transition: 'all 0.15s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#6172f3';
                e.currentTarget.style.backgroundColor = '#f8f9ff';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = '#e7e7e9';
                e.currentTarget.style.backgroundColor = '#ffffff';
              }}
            >
              <div style={{
                width: 32,
                height: 32,
                backgroundColor: '#f8f8f8',
                borderRadius: 6,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '8px',
              }}>
                <Plus style={{ width: 16, height: 16, color: '#636466' }} />
              </div>
              <span style={{
                fontSize: '13px',
                fontWeight: 500,
                color: '#636466',
                fontFamily: 'Inter, sans-serif',
              }}>
                New Product
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
