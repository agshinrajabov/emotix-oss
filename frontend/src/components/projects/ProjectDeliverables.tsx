'use client';

import { useMemo } from 'react';
import { FileText, CheckCircle2, Download, ChevronRight, Package } from 'lucide-react';
import { Project, Task } from '@/types';
import { DeliverablesGallery } from '@/components/deliverables/DeliverablesGallery';

interface ProjectDeliverablesProps {
  project: Project;
}


export function ProjectDeliverables({ project }: ProjectDeliverablesProps) {
  // Get all completed tasks
  const completedTasks = project.tasks?.filter(t => t.status === 'completed') || [];
  
  // Group tasks: only show parent tasks, with their subtasks nested
  const groupedTasks = useMemo(() => {
    const allTasks = completedTasks;
    
    // Separate parent tasks and subtasks
    const parentTasks = allTasks.filter(t => !t.parentTaskId);
    const subtasksMap = new Map<string, Task[]>();
    
    // Group subtasks by their parent
    allTasks.forEach(task => {
      if (task.parentTaskId) {
        const existing = subtasksMap.get(task.parentTaskId) || [];
        existing.push(task);
        subtasksMap.set(task.parentTaskId, existing);
      }
    });
    
    // Create grouped structure
    return parentTasks.map(mainTask => ({
      mainTask,
      subtasks: subtasksMap.get(mainTask.id) || []
    }));
  }, [completedTasks]);


  const handleExport = (task: Task) => {
    // Create a downloadable text file
    const content = `
PROJECT: ${project.name}
${project.description ? `DESCRIPTION: ${project.description}\n` : ''}
${'='.repeat(80)}

TASK: ${task.title}
DESCRIPTION: ${task.description || 'N/A'}
COMPLETED BY: ${task.assignedTo?.name || 'Unknown'} (${task.assignedTo?.role || 'N/A'})
COMPLETED AT: ${task.completedAt ? new Date(task.completedAt).toLocaleString() : 'N/A'}

${'='.repeat(80)}

RESULT:

${task.result}
`;

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/\s+/g, '_')}_${task.title.replace(/\s+/g, '_')}_result.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportAll = () => {
    const content = `
PROJECT DELIVERABLES REPORT
${'='.repeat(80)}

PROJECT: ${project.name}
${project.description ? `DESCRIPTION: ${project.description}\n` : ''}
TOTAL COMPLETED TASKS: ${completedTasks.length}
REPORT GENERATED: ${new Date().toLocaleString()}

${'='.repeat(80)}

${completedTasks.map((task: Task, index: number) => `
TASK ${index + 1}: ${task.title}
${'-'.repeat(80)}

DESCRIPTION: ${task.description || 'N/A'}
ASSIGNED TO: ${task.assignedTo?.name || 'Unknown'} (${task.assignedTo?.role || 'N/A'})
COMPLETED AT: ${task.completedAt ? new Date(task.completedAt).toLocaleString() : 'N/A'}
PRIORITY: ${task.priority}

RESULT:

${task.result}

${'='.repeat(80)}
`).join('\n')}
`;

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/\s+/g, '_')}_All_Deliverables.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (groupedTasks.length === 0) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '400px', flexDirection: 'column', padding: '48px', textAlign: 'center' }}>
        <Package style={{ width: '64px', height: '64px', color: '#d1d5db', marginBottom: '24px' }} />
        <h3 style={{ fontSize: '18px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: '0 0 8px' }}>
          No Deliverables Yet
        </h3>
        <p style={{ fontSize: '14px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0, maxWidth: '400px' }}>
          Complete tasks to see rich deliverables, research insights, and artifacts here.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid #e7e7e9' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <Package style={{ width: '20px', height: '20px', color: '#636466' }} />
            <h2 style={{ fontSize: '18px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0 }}>
              Project Deliverables
            </h2>
          </div>
          <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
            {groupedTasks.length} {groupedTasks.length === 1 ? 'task' : 'tasks'} with deliverables
          </p>
        </div>
        <button
          onClick={handleExportAll}
          className="login-button"
          style={{
            height: '36px',
            padding: '0 16px',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: 'var(--accent)',
            color: '#ffffff',
            fontSize: '13px',
            fontWeight: 500,
            fontFamily: 'Inter, sans-serif',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            transition: '0.2s',
            boxShadow: '0px 4px 6px 0px inset rgba(255, 255, 255, 0.18)',
          }}
        >
          <Download style={{ width: '14px', height: '14px' }} />
          Export All
        </button>
      </div>

      {/* Grouped Deliverables */}
      {groupedTasks.map((group, groupIndex) => (
        <div
          key={group.mainTask.id}
          style={{
            border: '1px solid #e7e7e9',
            borderRadius: '12px',
            backgroundColor: '#ffffff',
            overflow: 'hidden',
          }}
        >
          {/* Main Task Header */}
          <div style={{ padding: '20px', borderBottom: '1px solid #e7e7e9', backgroundColor: '#f8f9fa' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '12px' }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <span style={{ 
                    display: 'inline-flex', 
                    alignItems: 'center', 
                    padding: '2px 10px', 
                    borderRadius: '6px', 
                    fontSize: '11px', 
                    fontWeight: 600, 
                    fontFamily: 'Inter, sans-serif',
                    backgroundColor: '#dcfce7',
                    color: '#16a34a',
                  }}>
                    Task #{groupIndex + 1}
                  </span>
                  <span style={{ 
                    display: 'inline-flex', 
                    alignItems: 'center', 
                    padding: '2px 8px', 
                    borderRadius: '6px', 
                    fontSize: '11px', 
                    fontWeight: 500, 
                    fontFamily: 'Inter, sans-serif',
                    border: '1px solid #e7e7e9',
                    backgroundColor: '#ffffff',
                    color: '#0f1013',
                  }}>
                    {group.mainTask.priority}
                  </span>
                  {group.subtasks.length > 0 && (
                    <span style={{ 
                      display: 'inline-flex', 
                      alignItems: 'center', 
                      padding: '2px 8px', 
                      borderRadius: '6px', 
                      fontSize: '11px', 
                      fontWeight: 500, 
                      fontFamily: 'Inter, sans-serif',
                      backgroundColor: '#e0e7ff',
                      color: '#4338ca',
                    }}>
                      {group.subtasks.length} {group.subtasks.length === 1 ? 'subtask' : 'subtasks'}
                    </span>
                  )}
                </div>
                <h3 style={{ fontSize: '16px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: '0 0 6px' }}>
                  {group.mainTask.title}
                </h3>
                {group.mainTask.description && (
                  <p style={{ fontSize: '14px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
                    {group.mainTask.description}
                  </p>
                )}
              </div>
              <button
                onClick={() => handleExport(group.mainTask)}
                style={{
                  height: '32px',
                  width: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '6px',
                  border: '1px solid #e7e7e9',
                  backgroundColor: '#ffffff',
                  cursor: 'pointer',
                  transition: '0.2s',
                  flexShrink: 0,
                }}
              >
                <Download style={{ width: '14px', height: '14px', color: '#636466' }} />
              </button>
            </div>

            {/* Agent Info */}
            {group.mainTask.assignedTo && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '12px' }}>
                <div style={{ 
                  width: '24px', 
                  height: '24px', 
                  borderRadius: '50%', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  fontSize: '10px', 
                  fontWeight: 600,
                  background: 'linear-gradient(to bottom right, #a78bfa, #60a5fa)',
                  color: '#ffffff',
                }}>
                  {group.mainTask.assignedTo.name.substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
                    {group.mainTask.assignedTo.name}
                  </div>
                  <div style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#636466' }}>
                    {group.mainTask.assignedTo.role.replace('_', ' ')}
                  </div>
                </div>
                {group.mainTask.completedAt && (
                  <>
                    <span style={{ color: '#e7e7e9', margin: '0 4px' }}>•</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466' }}>
                      <CheckCircle2 style={{ width: '14px', height: '14px', color: '#16a34a' }} />
                      <span>{new Date(group.mainTask.completedAt).toLocaleDateString()}</span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Deliverables Content */}
          <div style={{ padding: '24px' }}>
            {/* ✅ MASTER DELIVERABLE ONLY (Comprehensive Report) */}
            <div style={{ marginBottom: 0 }}>
              <div style={{ marginBottom: '16px' }}>
                <h4 style={{ fontSize: '14px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FileText style={{ width: '16px', height: '16px', color: '#636466' }} />
                  Comprehensive Report
                </h4>
                <DeliverablesGallery taskId={group.mainTask.id} masterOnly={true} />
              </div>
            </div>

            {/* ❌ REMOVED: Subtask Deliverables (Now merged into master) */}
            {false && group.subtasks.length > 0 && (
              <div>
                <h4 style={{ fontSize: '14px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: '0 0 16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Package style={{ width: '16px', height: '16px', color: '#636466' }} />
                  Subtask Deliverables
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {group.subtasks.map((subtask, subtaskIndex) => (
                    <div
                      key={subtask.id}
                      style={{
                        padding: '16px',
                        backgroundColor: '#f8f9fa',
                        borderRadius: '8px',
                        border: '1px solid #e7e7e9',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '12px' }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: '11px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#636466', marginBottom: '4px' }}>
                            Subtask {subtaskIndex + 1}
                          </div>
                          <h5 style={{ fontSize: '14px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: '0 0 4px' }}>
                            {subtask.title}
                          </h5>
                          {subtask.description && (
                            <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
                              {subtask.description}
                            </p>
                          )}
                        </div>
                      </div>
                      <DeliverablesGallery taskId={subtask.id} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Full Text Result (Collapsible) */}
            {group.mainTask.result && (
              <div style={{ marginTop: '24px' }}>
                <details className="group">
                  <summary className="cursor-pointer list-none">
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '12px',
                      backgroundColor: '#f8f9fa',
                      borderRadius: '8px',
                      border: '1px solid #e7e7e9',
                      cursor: 'pointer',
                    }}>
                      <ChevronRight style={{ width: '14px', height: '14px', color: '#636466' }} className="transition-transform group-open:rotate-90" />
                      <FileText style={{ width: '14px', height: '14px', color: '#636466' }} />
                      <span style={{ fontSize: '13px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
                        Full Text Result
                      </span>
                      <span style={{
                        marginLeft: 'auto',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontSize: '11px',
                        fontWeight: 500,
                        fontFamily: 'Inter, sans-serif',
                        backgroundColor: '#ffffff',
                        color: '#636466',
                        border: '1px solid #e7e7e9',
                      }}>
                        Click to expand
                      </span>
                    </div>
                  </summary>
                  <div style={{ marginTop: '12px' }}>
                    <div style={{
                      maxHeight: '600px',
                      width: '100%',
                      overflow: 'auto',
                    }}>
                      <div style={{
                        fontSize: '13px',
                        lineHeight: '1.6',
                        backgroundColor: '#f8f9fa',
                        padding: '16px',
                        borderRadius: '8px',
                        border: '1px solid #e7e7e9',
                        fontFamily: 'Inter, sans-serif',
                        color: '#0f1013',
                      }}>
                        {group.mainTask.result}
                      </div>
                    </div>
                  </div>
                </details>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
