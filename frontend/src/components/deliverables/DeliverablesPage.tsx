'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { projectApi } from '@/lib/api/projects';
import { Workspace } from '@/types';
import { Package, FileText, Calendar } from 'lucide-react';
import { useState, useEffect } from 'react';
import { MasterDeliverableViewer } from './MasterDeliverableViewer';
import { GroupedDeliverableViewer } from './GroupedDeliverableViewer';
import { useSocket } from '@/lib/websocket';

interface DeliverablesPageProps {
  workspace: Workspace;
}

export function DeliverablesPage({ workspace }: DeliverablesPageProps) {
  const queryClient = useQueryClient();
  const socket = useSocket();
  const [selectedDeliverable, setSelectedDeliverable] = useState<any | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<any | null>(null); // For grouped deliverables
  const [selectedProjectId, setSelectedProjectId] = useState<string | 'all'>('all'); // Project filter

  // Fetch all projects for the workspace
  const { data: projects, isLoading } = useQuery({
    queryKey: ['projects', workspace.id],
    queryFn: () => projectApi.getByWorkspace(workspace.id),
  });

  // ✅ Listen for deliverables_deleted WebSocket event
  useEffect(() => {
    if (!socket) return;

    const handleDeliverablesDeleted = (data: { taskId: string; deletedCount: number; deleteAll: boolean }) => {
      console.log('📡 deliverables_deleted event received:', data);

      // Invalidate queries to refresh the list
      queryClient.invalidateQueries({ queryKey: ['projects', workspace.id] });
      queryClient.invalidateQueries({ queryKey: ['deliverables'] });

      // If currently viewing the deleted deliverables, go back to list
      if (selectedGroup?.taskId === data.taskId) {
        setSelectedDeliverable(null);
        setSelectedGroup(null);
      }
    };

    socket.on('deliverables_deleted', handleDeliverablesDeleted);

    return () => {
      socket.off('deliverables_deleted', handleDeliverablesDeleted);
    };
  }, [socket, queryClient, workspace.id, selectedGroup]);

  // Extract all deliverables from all completed tasks
  const allDeliverables = projects?.flatMap(project =>
    project.tasks
      ?.filter(task => task.status === 'completed') // ✅ Allow subtask deliverables too
      .flatMap(task => {
        // Get ALL deliverables for this task (not just master ones)
        // ✅ FIX: Show wireframes, user flows, and all other deliverables
        const taskDeliverables = task.deliverables || [];
        return taskDeliverables.map(deliverable => ({
          ...deliverable,
          projectName: project.name,
          projectId: project.id,
          taskTitle: task.title,
          taskId: task.id,
        }));
      }) || []
  ) || [];

  // ✅ GROUP DELIVERABLES BY TASK
  // If multiple deliverables from same task → group them into one card
  const groupedDeliverables = allDeliverables.reduce((acc, deliverable) => {
    const key = `${deliverable.taskId}`;

    if (!acc[key]) {
      acc[key] = {
        taskId: deliverable.taskId,
        taskTitle: deliverable.taskTitle,
        projectName: deliverable.projectName,
        projectId: deliverable.projectId,
        deliverables: [],
      };
    }

    acc[key].deliverables.push(deliverable);
    return acc;
  }, {} as Record<string, {
    taskId: string;
    taskTitle: string;
    projectName: string;
    projectId: string;
    deliverables: any[];
  }>);

  // ✅ FILTER: If a task has a comprehensive report, show ONLY that
  // (because charts, interviews, etc. are already inside it)
  const filteredGroupedDeliverables = Object.keys(groupedDeliverables).reduce((acc, key) => {
    const group = groupedDeliverables[key];
    const masterReport = group.deliverables.find((d: any) => d.isMaster || d.type === 'comprehensive_report');

    if (masterReport) {
      // If comprehensive report exists, show ONLY that
      acc[key] = {
        ...group,
        deliverables: [masterReport],
      };
    } else {
      // Otherwise, show all deliverables
      acc[key] = group;
    }
    return acc;
  }, {} as Record<string, {
    taskId: string;
    taskTitle: string;
    projectName: string;
    projectId: string;
    deliverables: any[];
  }>);

  // 🆕 HELPER: Check if a deliverable is empty (has no meaningful content)
  const isEmptyDeliverable = (deliverable: any): boolean => {
    const content = deliverable?.content;
    if (!content) return true;

    const data = content.data;
    if (!data) return true;

    // Check for empty competitor analysis
    if (deliverable.type === 'competitor_analysis') {
      const competitors = data.competitors || [];
      const opportunities = data.opportunities || [];
      const threats = data.threats || [];
      if (competitors.length === 0 && opportunities.length === 0 && threats.length === 0) {
        return true;
      }
    }

    // Check for empty survey results
    if (deliverable.type === 'survey_results') {
      const responses = data.responses || [];
      if (responses.length === 0) return true;
    }

    // Check for empty interview
    if (deliverable.type === 'user_interview') {
      const insights = data.insights || [];
      if (insights.length === 0) return true;
    }

    return false;
  };

  // 🆕 FILTER OUT EMPTY DELIVERABLES
  Object.keys(filteredGroupedDeliverables).forEach(key => {
    const group = filteredGroupedDeliverables[key];
    group.deliverables = group.deliverables.filter((d: any) => !isEmptyDeliverable(d));
  });

  // Remove groups with no deliverables left
  Object.keys(filteredGroupedDeliverables).forEach(key => {
    if (filteredGroupedDeliverables[key].deliverables.length === 0) {
      delete filteredGroupedDeliverables[key];
    }
  });

  // ✅ FILTER BY PROJECT
  let groupedDeliverablesArray = Object.values(filteredGroupedDeliverables).filter(group =>
    selectedProjectId === 'all' || group.projectId === selectedProjectId
  );

  // ✅ SORT BY MOST RECENT DATE (createdAt from the latest deliverable in each group)
  groupedDeliverablesArray = groupedDeliverablesArray.sort((a, b) => {
    const aLatestDate = Math.max(...a.deliverables.map((d: any) => new Date(d.createdAt).getTime()));
    const bLatestDate = Math.max(...b.deliverables.map((d: any) => new Date(d.createdAt).getTime()));
    return bLatestDate - aLatestDate; // Most recent first
  });

  if (isLoading) {
    return (
      <div style={{
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f8f9fa',
      }}>
        <div style={{ textAlign: 'center' }}>
          <Package size={48} color="#6172f3" style={{ margin: '0 auto 16px' }} />
          <p style={{ fontSize: '14px', color: '#636466' }}>Loading deliverables...</p>
        </div>
      </div>
    );
  }

  if (selectedDeliverable) {
    return (
      <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
        {/* Back Button */}
        <div style={{
          padding: '16px 24px',
          borderBottom: '1px solid #e7e7e9',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
        }}>
          <button
            onClick={() => {
              setSelectedDeliverable(null);
              setSelectedGroup(null);
            }}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              border: '1px solid #e7e7e9',
              backgroundColor: '#ffffff',
              color: '#636466',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            ← Back to All Deliverables
          </button>
          <div style={{ fontSize: '14px', color: '#636466' }}>
            {selectedDeliverable.projectName} / {selectedDeliverable.taskTitle}
            {selectedGroup && ` (${selectedGroup.deliverables.length} deliverables)`}
          </div>
        </div>

        {/* Deliverable Viewer */}
        <div style={{ flex: 1, overflow: 'hidden' }}>
          {selectedGroup ? (
            // Show grouped deliverables with unified export
            <GroupedDeliverableViewer
              group={selectedGroup}
              onDeleted={() => {
                setSelectedDeliverable(null);
                setSelectedGroup(null);
              }}
            />
          ) : (
            // Show single deliverable
            <MasterDeliverableViewer
              deliverable={selectedDeliverable}
              onDeleted={() => {
                setSelectedDeliverable(null);
                setSelectedGroup(null);
              }}
            />
          )}
        </div>
      </div>
    );
  }

  // ✅ Show empty state only when no deliverables at all
  if (allDeliverables.length === 0) {
    return (
      <div style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#ffffff',
      }}>
        {/* Header with Filter */}
        <div style={{
          padding: '24px',
          borderBottom: '1px solid #e7e7e9',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Package size={24} color="#6172f3" />
            <h1 style={{
              fontSize: '24px',
              fontWeight: 700,
              color: '#0f1013',
              margin: 0,
            }}>
              All Deliverables
            </h1>
          </div>
        </div>

        {/* Empty State */}
        <div style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <div style={{ textAlign: 'center', maxWidth: '400px' }}>
            <Package size={56} color="#c7d2fe" style={{ margin: '0 auto 20px' }} />
            <h2 style={{
              fontSize: '18px',
              fontWeight: 600,
              color: '#0f1013',
              marginBottom: '8px'
            }}>
              No Deliverables Yet
            </h2>
            <p style={{ fontSize: '14px', color: '#636466', lineHeight: 1.6 }}>
              Complete tasks in your projects to generate deliverables. They will appear here automatically.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      height: '100%',
      overflow: 'auto',
      backgroundColor: '#ffffff',
    }}>
      {/* Header */}
      <div style={{
        padding: '24px',
        borderBottom: '1px solid #e7e7e9',
        position: 'sticky',
        top: 0,
        backgroundColor: '#ffffff',
        zIndex: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Package size={24} color="#6172f3" />
            <h1 style={{
              fontSize: '24px',
              fontWeight: 700,
              color: '#0f1013',
              margin: 0,
            }}>
              All Deliverables
            </h1>
          </div>

          {/* Project Filter Dropdown */}
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            style={{
              padding: '8px 32px 8px 12px',
              borderRadius: '8px',
              border: '1px solid #e7e7e9',
              backgroundColor: '#ffffff',
              color: '#0f1013',
              fontSize: '14px',
              fontWeight: 500,
              cursor: 'pointer',
              outline: 'none',
              transition: 'all 0.2s',
              appearance: 'none',
              backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23636466' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E")`,
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'right 10px center',
              minWidth: '200px',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = '#6172f3';
              e.currentTarget.style.boxShadow = '0 0 0 3px rgba(97, 114, 243, 0.1)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = '#e7e7e9';
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            <option value="all">All Projects</option>
            {projects?.map(project => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </div>

        <p style={{ fontSize: '14px', color: '#636466', margin: 0 }}>
          {groupedDeliverablesArray.length === 0 ? (
            selectedProjectId === 'all' ? (
              `No deliverables yet`
            ) : (
              `No deliverables in this project`
            )
          ) : (
            `Showing ${groupedDeliverablesArray.length} ${groupedDeliverablesArray.length === 1 ? 'task' : 'tasks'} with deliverables`
          )}
        </p>
      </div>

      {/* Deliverables Grid */}
      <div style={{
        padding: '24px',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
        gap: '16px',
      }}>
        {/* Empty State for Filtered Results */}
        {groupedDeliverablesArray.length === 0 && selectedProjectId !== 'all' && (
          <div style={{
            gridColumn: '1 / -1',
            padding: '60px 24px',
            textAlign: 'center',
          }}>
            <Package size={48} color="#c7d2fe" style={{ margin: '0 auto 16px' }} />
            <h3 style={{
              fontSize: '16px',
              fontWeight: 600,
              color: '#0f1013',
              marginBottom: '8px'
            }}>
              No Deliverables in This Project
            </h3>
            <p style={{ fontSize: '14px', color: '#636466' }}>
              Complete tasks in this project to generate deliverables.
            </p>
          </div>
        )}

        {groupedDeliverablesArray.map((group) => {
          // If only 1 deliverable in group, show it normally
          // If multiple deliverables, show as grouped card
          const isGrouped = group.deliverables.length > 1;
          const mainDeliverable = group.deliverables[0]; // Use first deliverable for preview

          return (
            <div
              key={group.taskId}
              onClick={() => {
                // If grouped, save the group and show first deliverable
                if (isGrouped) {
                  setSelectedGroup(group);
                } else {
                  setSelectedGroup(null);
                }
                const comprehensiveReport = group.deliverables.find(d => d.isMaster);
                setSelectedDeliverable(comprehensiveReport || mainDeliverable);
              }}
              style={{
                padding: '20px',
                borderRadius: '12px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff',
                cursor: 'pointer',
                transition: 'all 0.2s',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
                minHeight: '180px',
                display: 'flex',
                flexDirection: 'column',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#6172f3';
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(97, 114, 243, 0.15)';
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = '#e7e7e9';
                e.currentTarget.style.boxShadow = '0 1px 3px rgba(0, 0, 0, 0.05)';
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              {/* Type Badge */}
              <div style={{ marginBottom: '12px' }}>
                {isGrouped ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      backgroundColor: '#f0f4ff',
                      color: '#6172f3',
                      fontSize: '11px',
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                    }}>
                      <FileText size={12} />
                      {group.deliverables.length} deliverables
                    </span>
                  </div>
                ) : (
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    backgroundColor: '#f0f4ff',
                    color: '#6172f3',
                    fontSize: '11px',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                  }}>
                    <FileText size={12} />
                    {mainDeliverable.type.replace(/_/g, ' ')}
                  </span>
                )}
              </div>

              {/* Title */}
              <h3 style={{
                fontSize: '16px',
                fontWeight: 600,
                color: '#0f1013',
                margin: '0 0 8px 0',
                lineHeight: 1.4,
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                wordBreak: 'break-word',
                overflowWrap: 'break-word',
              }}>
                {group.taskTitle}
                {isGrouped && (
                  <span style={{ fontSize: '14px', fontWeight: 400, color: '#9ca3af', marginLeft: '8px' }}>
                    ({group.deliverables.length})
                  </span>
                )}
              </h3>

              {/* Project & Task Info */}
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                marginBottom: '12px',
              }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '12px',
                  color: '#636466',
                }}>
                  <Package size={14} />
                  {group.projectName}
                </div>
              </div>

              {/* Footer: Date & Generated By */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: '12px',
                marginTop: '12px',
                borderTop: '1px solid #f1f1f2',
                fontSize: '12px',
                color: '#9ca3af',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Calendar size={12} />
                  {new Date(mainDeliverable.createdAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

