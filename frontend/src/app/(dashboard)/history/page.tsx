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
  Search,
  FolderKanban,
  MessageSquare,
} from 'lucide-react';
import { projectApi } from '@/lib/api/projects';
import { getSessions } from '@/lib/api/sessions';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { LoadingScreen, GenericAnimation } from '@/components/loading';

export default function HistoryPage() {
  const router = useRouter();
  const { currentWorkspace } = useWorkspaceStore();

  const { data: projects, isLoading } = useQuery({
    queryKey: ['projects', currentWorkspace?.id],
    queryFn: () => currentWorkspace ? projectApi.getByWorkspace(currentWorkspace.id) : Promise.resolve([]),
    enabled: !!currentWorkspace?.id,
    staleTime: 30000,
  });

  const { data: sessions, isLoading: isLoadingSessions } = useQuery({
    queryKey: ['sessions'],
    queryFn: getSessions,
    staleTime: 30000,
  });

  if (isLoading || isLoadingSessions) {
    return <LoadingScreen animation={<GenericAnimation />} text="Loading history..." />;
  }

  // Sort by newest first
  const sortedProjects = [...(projects || [])].sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  // Filter to only show projects with completed tasks (actual products)
  const projectsWithBriefs = sortedProjects.filter(p =>
    p.tasks?.some(t => t.status === 'completed')
  );

  return (
    <div style={{
      height: '100%',
      backgroundColor: 'var(--paper)',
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
          marginBottom: '32px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              backgroundColor: 'rgba(97, 114, 243, 0.12)',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <FolderKanban style={{ width: '18px', height: '18px', color: 'var(--accent)' }} />
            </div>
            <div>
              <h1 style={{
                fontSize: '18px',
                fontWeight: 600,
          
                color: 'var(--ink)',
                margin: 0,
              }}>
                Products
              </h1>
              <p style={{
                fontSize: '13px',
          
                color: 'var(--stone)',
                margin: 0,
              }}>
                Your research projects and briefs
              </p>
            </div>
          </div>

          <button
            onClick={() => router.push('/chat')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              fontSize: '13px',
              fontWeight: 500,
              color: 'var(--paper)',
              backgroundColor: 'var(--accent)',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            <Plus style={{ width: 14, height: 14 }} />
            New Session
          </button>
        </div>

        {/* Chat Sessions */}
        {sessions && sessions.length > 0 && (
          <div style={{ marginBottom: 32 }}>
            <h2 style={{
              fontSize: '13px',
              fontWeight: 600,
              color: 'var(--stone)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              marginBottom: 12,
            }}>
              Chat Sessions
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {sessions.slice(0, 10).map((session) => (
                <div
                  key={session.id}
                  onClick={() => router.push(`/chat/${session.id}`)}
                  style={{
                    backgroundColor: 'var(--paper)',
                    border: '1px solid var(--whisper)',
                    borderRadius: '8px',
                    padding: '14px 16px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = 'var(--accent)';
                    e.currentTarget.style.boxShadow = '0 2px 8px rgba(97, 114, 243, 0.08)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--whisper)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  <div style={{
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    backgroundColor: 'rgba(97, 114, 243, 0.08)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <MessageSquare style={{ width: 18, height: 18, color: 'var(--accent)' }} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      fontSize: 14,
                      fontWeight: 500,
                      color: 'var(--ink)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}>
                      {session.name}
                    </div>
                    {session.lastMessage && (
                      <div style={{
                        fontSize: 13,
                        color: 'var(--stone)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        marginTop: 2,
                      }}>
                        {session.lastMessage}
                      </div>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--stone)', flexShrink: 0 }}>
                    <Clock style={{ width: 12, height: 12, display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
                    {new Date(session.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Empty State */}
        {projectsWithBriefs.length === 0 && (!sessions || sessions.length === 0) && (
          <div style={{
            backgroundColor: 'var(--paper)',
            border: '1px solid var(--whisper)',
            borderRadius: '8px',
            padding: '48px 24px',
            textAlign: 'center',
          }}>
            <div style={{
              width: 48,
              height: 48,
              margin: '0 auto 16px',
              backgroundColor: 'var(--paper)',
              borderRadius: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Search style={{ width: 24, height: 24, color: 'var(--stone)' }} />
            </div>

            <h3 style={{
              fontSize: '16px',
              fontWeight: 500,
              color: 'var(--ink)',
              marginBottom: '8px',
            }}>
              No history yet
            </h3>

            <p style={{
              fontSize: '14px',
              color: 'var(--stone)',
              marginBottom: '20px',
              maxWidth: 360,
              margin: '0 auto 20px',
              lineHeight: '20px',
            }}>
              Describe your startup idea and our AI agents will research competitors, analyze the market, and provide strategic insights.
            </p>

            <button
              onClick={() => router.push('/chat')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '10px 18px',
                fontSize: '14px',
                fontWeight: 500,
                color: 'var(--paper)',
                backgroundColor: 'var(--accent)',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
              }}
            >
              Start a session
              <ArrowRight style={{ width: 16, height: 16 }} />
            </button>
          </div>
        )}

        {/* Products List */}
        {projectsWithBriefs.length > 0 && (
          <div>
            <h2 style={{
              fontSize: '13px',
              fontWeight: 600,
              color: 'var(--stone)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              marginBottom: 12,
            }}>
              Products
            </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {projectsWithBriefs.map((project) => {
              const tasks = project.tasks || [];
              const completedTasks = tasks.filter(t => t.status === 'completed');
              const mainTask = completedTasks[0] || tasks[0];
              const hasInProgress = tasks.some(t => t.status === 'in_progress');
              const allComplete = completedTasks.length === tasks.length && tasks.length > 0;

              let status: 'complete' | 'in_progress' | 'partial' = 'partial';
              if (allComplete) status = 'complete';
              else if (hasInProgress) status = 'in_progress';

              const statusConfig = {
                complete: { color: 'var(--success)', bg: '#d1fae5', icon: <CheckCircle2 style={{ width: 12, height: 12 }} />, text: 'Complete' },
                in_progress: { color: 'var(--accent)', bg: 'rgba(97, 114, 243, 0.12)', icon: <Clock style={{ width: 12, height: 12 }} />, text: 'In Progress' },
                partial: { color: 'var(--warning)', bg: '#fef3c7', icon: <AlertCircle style={{ width: 12, height: 12 }} />, text: 'Partial' },
              };

              const config = statusConfig[status];

              return (
                <div
                  key={project.id}
                  onClick={() => {
                    if (mainTask) {
                      router.push(`/research/${mainTask.id}`);
                    }
                  }}
                  style={{
                    backgroundColor: 'var(--paper)',
                    border: '1px solid var(--whisper)',
                    borderRadius: '8px',
                    padding: '16px',
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = 'var(--whisper)';
                    e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--whisper)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  <div style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: '16px',
                  }}>
                    {/* Left: Title and description */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h3 style={{
                        fontSize: '14px',
                        fontWeight: 500,
                        color: 'var(--ink)',
                        marginBottom: '4px',
                        lineHeight: '20px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}>
                        {project.name}
                      </h3>

                      {project.description && (
                        <p style={{
                          fontSize: '13px',
                          color: 'var(--stone)',
                          lineHeight: '18px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}>
                          {project.description}
                        </p>
                      )}

                      {/* Deliverables count */}
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        marginTop: '8px',
                      }}>
                        <span style={{
                          fontSize: '12px',
                          color: 'var(--stone)',
                        }}>
                          <FileText style={{ width: 12, height: 12, display: 'inline', marginRight: 4, verticalAlign: 'middle' }} />
                          {completedTasks.length} deliverable{completedTasks.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                    </div>

                    {/* Right: Status and date */}
                    <div style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                      gap: '8px',
                      flexShrink: 0,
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
                        }}>
                          {config.text}
                        </span>
                      </div>

                      <span style={{
                        fontSize: '11px',
                        color: 'var(--stone)',
                      }}>
                        {new Date(project.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          </div>
        )}
      </div>
    </div>
  );
}
