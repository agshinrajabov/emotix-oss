'use client';

import { Download, FileText, Trash2 } from 'lucide-react';
import { DeliverableViewer } from './DeliverableViewer';
import { MasterDeliverableViewer } from './MasterDeliverableViewer';
import { deliverableApi } from '@/lib/api/deliverables';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

interface GroupedDeliverableViewerProps {
  group: {
    taskId: string;
    taskTitle: string;
    projectName: string;
    deliverables: any[];
  };
  onDeleted?: () => void;
}

export function GroupedDeliverableViewer({ group, onDeleted }: GroupedDeliverableViewerProps) {
  const queryClient = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const handleDeleteAll = async () => {
    if (!showDeleteConfirm) {
      setShowDeleteConfirm(true);
      return;
    }

    setDeleting(true);
    try {
      const result = await deliverableApi.deleteMaster(group.taskId, true);
      toast.success(result.message || `Deleted ${result.deletedCount} deliverable(s)`);
      
      // Invalidate queries to refresh the list
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['deliverables'] }),
        queryClient.invalidateQueries({ queryKey: ['deliverables', group.taskId] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['subtasks'] }),
      ]);
      
      // Call onDeleted callback
      if (onDeleted) {
        onDeleted();
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete deliverables');
      setShowDeleteConfirm(false);
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadAll = () => {
    // Combine all deliverables into one HTML
    const combinedHTML = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${group.taskTitle} - ${group.projectName}</title>
  <style>
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      line-height: 1.6;
      max-width: 1200px;
      margin: 0 auto;
      padding: 40px 20px;
      background: #ffffff;
    }
    .deliverable-section {
      margin-bottom: 60px;
      page-break-after: always;
    }
    .deliverable-title {
      font-size: 24px;
      font-weight: 600;
      color: #0f1013;
      margin-bottom: 20px;
      padding-bottom: 12px;
      border-bottom: 2px solid #6172f3;
    }
    .deliverable-content {
      padding: 20px 0;
    }
    /* Ensure SVGs are responsive */
    svg {
      max-width: 100%;
      height: auto;
    }
    /* Wireframe container responsive styling */
    .wireframe-container {
      width: 100%;
      max-width: 100%;
      overflow: visible;
    }
    .wireframe-container svg {
      max-width: 100% !important;
      height: auto !important;
      display: block;
    }
  </style>
</head>
<body>
  <h1 style="font-size: 32px; font-weight: 700; color: #0f1013; margin-bottom: 12px;">
    ${group.taskTitle}
  </h1>
  <p style="font-size: 14px; color: #636466; margin-bottom: 40px;">
    ${group.projectName} • ${group.deliverables.length} deliverables
  </p>
  
  ${group.deliverables.map((d: any, index: number) => {
    // Get title from deliverable
    const title = d.title || d.type.replace(/_/g, ' ');
    
    // Get content - try different formats
    let content = '';
    if (d.content?.formats?.html) {
      // ✅ FIX: Unescape HTML entities (JSONB storage escapes them)
      content = d.content.formats.html
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&'); // ⚠️ Do this last!
    } else if (d.content?.formats?.svg) {
      content = `<div class="wireframe-container">${d.content.formats.svg}</div>`;
    } else if (d.content?.data) {
      content = `<pre>${JSON.stringify(d.content.data, null, 2)}</pre>`;
    }
    
    return `
      <div class="deliverable-section">
        <h2 class="deliverable-title">${index + 1}. ${title}</h2>
        <div class="deliverable-content">
          ${content}
        </div>
      </div>
    `;
  }).join('\n')}
</body>
</html>
    `.trim();

    // Create download
    const blob = new Blob([combinedHTML], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${group.taskTitle.replace(/\s+/g, '_')}_All_Deliverables.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header with Export */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '16px 20px',
        borderBottom: '1px solid #e7e7e9',
        background: '#ffffff',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <FileText size={20} color="#6172f3" />
          <h3 style={{ fontSize: '16px', fontWeight: 600, color: '#0f1013', margin: 0 }}>
            {group.deliverables.length} Deliverables
          </h3>
        </div>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            onClick={handleDownloadAll}
            style={{
              padding: '8px 14px',
              fontSize: '13px',
              fontWeight: 500,
              border: '1px solid #e7e7e9',
              background: '#ffffff',
              color: '#0f1013',
              borderRadius: '6px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = '#6172f3';
              e.currentTarget.style.background = '#f0f4ff';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = '#e7e7e9';
              e.currentTarget.style.background = '#ffffff';
            }}
          >
            <Download size={14} />
            Download All
          </button>

          {/* Delete All Button */}
          <button
            onClick={handleDeleteAll}
            disabled={deleting}
            style={{
              padding: '8px 14px',
              fontSize: '13px',
              fontWeight: 500,
              border: '1px solid #ef4444',
              background: showDeleteConfirm ? '#dc2626' : '#ef4444',
              color: '#ffffff',
              borderRadius: '6px',
              cursor: deleting ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s',
              opacity: deleting ? 0.6 : 1,
            }}
            onMouseEnter={(e) => {
              if (!deleting && !showDeleteConfirm) {
                e.currentTarget.style.background = '#dc2626';
              }
            }}
            onMouseLeave={(e) => {
              if (!showDeleteConfirm) {
                e.currentTarget.style.background = '#ef4444';
              }
            }}
          >
            <Trash2 size={14} />
            {showDeleteConfirm ? (deleting ? 'Deleting...' : 'Confirm Delete All') : 'Delete All'}
          </button>
        </div>
      </div>

      {/* Content - All deliverables stacked */}
      <div style={{ flex: 1, overflow: 'auto', background: '#f8f9fa' }}>
        {group.deliverables.map((deliverable: any, index: number) => {
          // Get a nice title
          const title = deliverable.title || deliverable.type.replace(/_/g, ' ');
          
          // Check if it's a comprehensive report (master deliverable)
          const isMaster = deliverable.isMaster || deliverable.type === 'comprehensive_report';
          
          return (
            <div
              key={deliverable.id}
              style={{
                marginBottom: '24px',
                background: '#ffffff',
                borderRadius: '8px',
                overflow: 'hidden',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
              }}
            >
              {/* Mini Title - Only show for non-master deliverables */}
              {!isMaster && (
                <div style={{
                  padding: '12px 20px',
                  background: '#f8f9fa',
                  borderBottom: '1px solid #e7e7e9',
                }}>
                  <h4 style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    color: '#0f1013',
                    margin: 0,
                  }}>
                    {index + 1}. {title}
                  </h4>
                </div>
              )}
              
              {/* Content */}
              <div style={{ minHeight: isMaster ? '600px' : '400px' }}>
                {isMaster ? (
                  <MasterDeliverableViewer deliverable={deliverable} onDeleted={onDeleted} />
                ) : (
                  <DeliverableViewer deliverable={deliverable} onDeleted={onDeleted} />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

