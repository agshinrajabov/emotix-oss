'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { LoadingScreen, GenericAnimation, InlineSpinner } from '@/components/loading';
import {
  ChevronLeft,
  Trash2,
  RefreshCw,
  Download,
  Share2,
  AlertCircle,
  FileText,
  Code,
  FileJson,
  X,
  Check,
  Copy,
  Globe,
  Lock,
  CheckCircle2,
  Presentation,
} from 'lucide-react';
import {
  getWorkspacePackages,
  regeneratePackage,
  deletePackage,
  exportPackagePDF,
  exportPackageJSON,
  exportPackageHTML,
  getShareStatus,
  toggleSharing,
  generatePitchDeck,
  ShareStatus,
} from '@/lib/api/deliveryPackages';
import { projectApi } from '@/lib/api/projects';
import { useAuthStore } from '@/lib/store/authStore';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { useQueryClient } from '@tanstack/react-query';
import type { TaskDeliveryPackage } from '@/types/deliveryPackage';
import { ProductRenderer } from '@/components/products/ProductRenderer';
import { ProductViewer } from '@/components/products/ProductViewer';

type ExportFormat = 'pdf' | 'html' | 'json';

// Determine expected deliverables based on task/template
function determineExpectedDeliverables(task: any): string[] {
  // Map of common templates to their expected deliverables
  const templates: Record<string, string[]> = {
    'validate': ['competitor_analysis'],
    'research': ['competitor_analysis', 'user_interview', 'survey_results'],
    'full_brief': ['competitor_analysis', 'user_interview', 'user_flow', 'journey_map'],
  };

  // Try to determine template from task title or description
  const taskStr = `${task.title} ${task.description || ''}`.toLowerCase();

  for (const [template, deliverables] of Object.entries(templates)) {
    if (taskStr.includes(template) || taskStr.includes(templates[template as keyof typeof templates].join(' '))) {
      return deliverables;
    }
  }

  // Default expected deliverables
  return ['competitor_analysis', 'user_interview'];
}

// Human-readable deliverable names
const deliverableNames: Record<string, string> = {
  'competitor_analysis': 'Competitor Analysis',
  'user_interview': 'User Interviews',
  'survey_results': 'User Survey',
  'user_flow': 'User Flow',
  'journey_map': 'Journey Map',
  'wireframe': 'Wireframes',
  'ui_design': 'UI Design',
  'persona': 'User Personas',
};

export default function ResearchViewPage() {
  const params = useParams();
  const router = useRouter();
  const { token } = useAuthStore();
  const { currentWorkspace } = useWorkspaceStore();
  const queryClient = useQueryClient();

  const taskId = params?.id as string;

  const [pkg, setPkg] = useState<TaskDeliveryPackage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [taskData, setTaskData] = useState<any>(null);
  const [missingDeliverables, setMissingDeliverables] = useState<string[]>([]);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('pdf');
  const [shareStatus, setShareStatus] = useState<ShareStatus | null>(null);
  const [sharingLoading, setSharingLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isGeneratingPitchDeck, setIsGeneratingPitchDeck] = useState(false);

  const exportModalRef = useRef<HTMLDivElement>(null);
  const shareModalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fetchReport = async () => {
      try {
        setLoading(true);
        if (!token || !currentWorkspace?.id) {
          throw new Error('Not authenticated');
        }

        const packages = await getWorkspacePackages(currentWorkspace.id, token);

        // 1. Try finding package by ID
        let foundPackage = packages.find((p) => p.id === taskId);

        // 2. Try finding package by task ID (direct match)
        if (!foundPackage) {
          foundPackage = packages.find((p) => p.taskId === taskId);
        }

        // 3. Try finding package by project ID (from workflow canvas)
        if (!foundPackage) {
          foundPackage = packages.find((p) => p.projectId === taskId);
        }

        // 4. If not found, check if it's a subtask ID or just a raw task ID
        if (!foundPackage) {
          try {
            const task = await projectApi.getTask(taskId);

            // Check for package via parent task
            if (task && task.parentTaskId) {
              foundPackage = packages.find((p) => p.taskId === task.parentTaskId);
            }

            // If still not found, handle "Task exists but Package missing"
            if (!foundPackage && task) {
              if (task.status === 'in_progress') {
                setError('Report is still being generated. Please check back in a few moments.');
                return;
              }
              if (task.status === 'completed') {
                // Task completed but no package - analyze what deliverables exist
                setTaskData(task);

                // Determine expected deliverables based on task description
                const expectedDeliverables = determineExpectedDeliverables(task);
                const existingDeliverables = task.deliverables?.map((d: any) => d.type) || [];
                const missing = expectedDeliverables.filter(exp => !existingDeliverables.includes(exp));

                setMissingDeliverables(missing);

                if (existingDeliverables.length === 0) {
                  setError('Report generation failed or data is missing. Please try regenerating.');
                } else {
                  // Partial success - some deliverables exist
                  setError('The product brief generation encountered an issue. Some sections may be incomplete or missing.');
                }
                return;
              }
            }
          } catch (e) {
            // Ignore error if task fetch fails (maybe it wasn't a task ID)
            console.log('ID is not a valid task ID or fetch failed', e);
          }
        }

        if (!foundPackage) {
          throw new Error('Report not found');
        }

        setPkg(foundPackage);
      } catch (err) {
        console.error('Error fetching report:', err);
        setError(err instanceof Error ? err.message : 'Failed to load report');
      } finally {
        setLoading(false);
      }
    };

    if (currentWorkspace?.id && taskId && token) {
      fetchReport();
    }
  }, [currentWorkspace?.id, taskId, token]);

  // Close modals on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (exportModalRef.current && !exportModalRef.current.contains(event.target as Node)) {
        setShowExportModal(false);
      }
      if (shareModalRef.current && !shareModalRef.current.contains(event.target as Node)) {
        setShowShareModal(false);
      }
    };

    if (showExportModal || showShareModal) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showExportModal, showShareModal]);

  const handleOpenShareModal = async () => {
    setShowShareModal(true);
    if (!shareStatus && pkg && token) {
      try {
        setSharingLoading(true);
        const status = await getShareStatus(pkg.id, token);
        setShareStatus(status);
      } catch (err) {
        console.error('Error loading share status:', err);
      } finally {
        setSharingLoading(false);
      }
    }
  };

  const handleToggleSharing = async (enable: boolean) => {
    if (!pkg || !token) return;

    try {
      setSharingLoading(true);
      const status = await toggleSharing(pkg.id, token, enable);
      setShareStatus(status);
      setCopied(false);
    } catch (err) {
      console.error('Error toggling sharing:', err);
      toast.error('Failed to update sharing settings');
    } finally {
      setSharingLoading(false);
    }
  };

  const handleCopyLink = () => {
    if (!shareStatus?.shareToken) return;

    const shareUrl = `${window.location.origin}/share/${shareStatus.shareToken}`;
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success('Link copied to clipboard');
  };

  const handleBack = () => {
    // Navigate back to workflow if we have projectId, otherwise to projects list
    if (pkg?.projectId) {
      router.push(`/office/${pkg.projectId}`);
    } else {
      router.push('/settings/projects');
    }
  };

  useEffect(() => {
    if (pkg) {
      console.log('📦 [ResearchView] Package data:', {
        id: pkg.id,
        title: pkg.title,
        deploymentUrl: pkg.deploymentUrl,
        reportType: pkg.reportType,
        artifacts: pkg.artifacts?.length
      });
    }
  }, [pkg]);

  const handleRegenerate = async () => {
    if (!pkg || !token) return;

    try {
      setIsRegenerating(true);
      const updated = await regeneratePackage(pkg.id, token);
      setPkg(updated);
      toast.success('Report regenerated successfully');
    } catch (err) {
      console.error('Error regenerating package:', err);

      // Handle the case where the API call fails or times out
      if (err instanceof Error && err.message.includes('timeout')) {
        toast.warning('Regeneration started but is taking longer than expected. Please check back soon.');
      } else {
        toast.error('Failed to regenerate report. Please try again.');
      }
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleDelete = async () => {
    if (!pkg || !token) return;

    if (!window.confirm('Are you sure you want to delete this report? This action cannot be undone.')) {
      return;
    }

    try {
      await deletePackage(pkg.id, token);

      // Invalidate relevant queries
      if (queryClient) {
        await queryClient.invalidateQueries({ queryKey: ['delivery-packages'] });
        await queryClient.invalidateQueries({ queryKey: ['deliverables-unified'] });
        await queryClient.invalidateQueries({ queryKey: ['projects'] });
      }

      // Navigate back to the workflow (office) page
      router.push(`/office/${pkg.projectId}`);
      toast.success('Report deleted successfully');
    } catch (err) {
      console.error('Error deleting package:', err);
      toast.error('Failed to delete report. Please try again.');
    }
  };

  const handleTaskDelete = async () => {
    if (!taskId || !token) return;

    if (!window.confirm('Are you sure you want to delete this task? This cannot be undone.')) {
      return;
    }

    try {
      // 🔥 FIX: Properly await deletion before navigating
      await projectApi.deleteTask(taskId);

      // Invalidate relevant queries to ensure UI reflects deletion
      if (queryClient) {
        await queryClient.invalidateQueries({ queryKey: ['delivery-packages'] });
        await queryClient.invalidateQueries({ queryKey: ['deliverables-unified'] });
        await queryClient.invalidateQueries({ queryKey: ['projects'] });
      }

      // Navigate only after successful deletion
      router.push('/');
      toast.success('Task and incomplete report deleted');
    } catch (err) {
      console.error('Error deleting task:', err);
      toast.error('Failed to delete task. Please try again.');
    }
  };

  const handleExport = async () => {
    if (!pkg || !token) return;

    try {
      setExporting(true);
      const baseFilename = (pkg.title || 'report').replace(/[^a-z0-9]/gi, '_').toLowerCase();

      switch (selectedFormat) {
        case 'pdf':
          await exportPackagePDF(pkg.id, token, `${baseFilename}_report.pdf`);
          break;
        case 'html':
          exportPackageHTML(pkg, `${baseFilename}_report.html`);
          break;
        case 'json':
          exportPackageJSON(pkg, `${baseFilename}_report.json`);
          break;
      }

      setShowExportModal(false);
      toast.success(`Report exported as ${selectedFormat.toUpperCase()}`);
    } catch (err) {
      console.error('Error exporting:', err);
      toast.error(`Failed to export as ${selectedFormat.toUpperCase()}. Please try again.`);
    } finally {
      setExporting(false);
    }
  };

  const handleGeneratePitchDeck = async () => {
    if (!pkg || !token) return;

    // If pitch deck already exists with actual slides, just scroll to the chapter
    if (pkg.metadata?.pitchDeck?.slides?.length > 0) {
      toast.info('Pitch deck already generated. Check the "Pitch Deck" chapter tab.');
      return;
    }

    try {
      setIsGeneratingPitchDeck(true);
      const pitchDeckData = await generatePitchDeck(pkg.id, token);

      // Update the local package state with the new pitch deck
      setPkg({
        ...pkg,
        metadata: {
          ...(pkg.metadata || {}),
          pitchDeck: pitchDeckData,
        },
      });

      toast.success(`Pitch deck created with ${pitchDeckData.totalSlides} slides`);
    } catch (err) {
      console.error('Error generating pitch deck:', err);
      toast.error('Failed to generate pitch deck. Please try again.');
    } finally {
      setIsGeneratingPitchDeck(false);
    }
  };

  if (loading) {
    return <LoadingScreen animation={<GenericAnimation />} text="Loading your deliverable..." />;
  }

  if (error || !pkg) {
    // Determine error type
    const isStillGenerating = error?.includes('still being generated');
    const isPartialFailure = error?.includes('Some sections may be incomplete') && taskData;
    const isTotalFailure = error?.includes('failed') || error?.includes('data is missing');

    // For partial failures, show breakdown
    if (isPartialFailure && taskData) {
      const existingTypes = taskData.deliverables?.map((d: any) => d.type) || [];
      const existingDeliverables = existingTypes.map((type: string) => deliverableNames[type] || type);
      const missingNames = missingDeliverables.map(type => deliverableNames[type] || type);

      return (
        <div style={{
          height: '100%',
          backgroundColor: '#f8f8f8',
          overflow: 'auto',
          padding: '32px 24px'
        }}>
          <div style={{ maxWidth: '600px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ textAlign: 'center', marginBottom: '32px' }}>
              <AlertCircle style={{
                width: '48px',
                height: '48px',
                color: '#f59e0b',
                margin: '0 auto 16px'
              }} />
              <h2 style={{
                fontSize: '20px',
                fontWeight: 600,
                color: '#0f1013',
                fontFamily: 'Inter, sans-serif',
                marginBottom: '8px'
              }}>
                Product Brief Partially Complete
              </h2>
              <p style={{
                fontSize: '14px',
                color: '#636466',
                fontFamily: 'Inter, sans-serif',
                lineHeight: '20px'
              }}>
                Some sections generated successfully, but others are missing. You can view what's available and regenerate missing sections.
              </p>
            </div>

            {/* Available Sections */}
            {existingDeliverables.length > 0 && (
              <div style={{
                backgroundColor: '#ffffff',
                border: '1px solid #e7e7e9',
                borderRadius: '8px',
                padding: '20px',
                marginBottom: '16px'
              }}>
                <h3 style={{
                  fontSize: '14px',
                  fontWeight: 600,
                  color: '#10b981',
                  fontFamily: 'Inter, sans-serif',
                  marginBottom: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}>
                  <CheckCircle2 style={{ width: 16, height: 16 }} />
                  Available Sections ({existingDeliverables.length})
                </h3>
                <ul style={{
                  margin: 0,
                  padding: '0 0 0 24px',
                  fontSize: '13px',
                  color: '#636466',
                  lineHeight: '24px'
                }}>
                  {existingDeliverables.map((name: string, i: number) => (
                    <li key={i}>{name}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Missing Sections */}
            {missingNames.length > 0 && (
              <div style={{
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: '8px',
                padding: '20px',
                marginBottom: '24px'
              }}>
                <h3 style={{
                  fontSize: '14px',
                  fontWeight: 600,
                  color: '#f59e0b',
                  fontFamily: 'Inter, sans-serif',
                  marginBottom: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}>
                  <AlertCircle style={{ width: 16, height: 16 }} />
                  Missing Sections ({missingNames.length})
                </h3>
                <ul style={{
                  margin: 0,
                  padding: '0 0 0 24px',
                  fontSize: '13px',
                  color: '#92400e',
                  lineHeight: '24px'
                }}>
                  {missingNames.map((name: string, i: number) => (
                    <li key={i}>{name}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={handleBack}
                style={{
                  flex: 1,
                  padding: '12px 16px',
                  backgroundColor: '#ffffff',
                  color: '#0f1013',
                  borderRadius: '8px',
                  border: '1px solid #e7e7e9',
                  fontSize: '14px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  fontFamily: 'Inter, sans-serif',
                }}
              >
                Back to Products
              </button>
              <button
                onClick={() => {
                  // TODO: Implement partial regeneration
                  alert('Regeneration feature coming soon. For now, please create a new product brief.');
                  router.push('/');
                }}
                style={{
                  flex: 1,
                  padding: '12px 16px',
                  backgroundColor: 'var(--accent)',
                  color: '#ffffff',
                  borderRadius: '8px',
                  border: 'none',
                  fontSize: '14px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  fontFamily: 'Inter, sans-serif',
                }}
              >
                Regenerate Missing
              </button>
            </div>
          </div>
        </div>
      );
    }

    // For other error types, show simple message
    return (
      <div style={{
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f8f8f8'
      }}>
        <div style={{ textAlign: 'center', maxWidth: '600px', padding: '20px' }}>
          <AlertCircle style={{
            width: '48px',
            height: '48px',
            color: isStillGenerating ? '#f59e0b' : '#ef4444',
            margin: '0 auto 16px'
          }} />
          <h3 style={{
            fontSize: '16px',
            fontWeight: 600,
            color: '#0f1013',
            fontFamily: 'Inter, sans-serif',
            marginBottom: '8px'
          }}>
            {isStillGenerating ? 'Product Brief In Progress' :
              isTotalFailure ? 'Product Brief Unavailable' :
                'Product Brief Not Found'}
          </h3>
          <p style={{
            color: '#636466',
            fontSize: '14px',
            fontFamily: 'Inter, sans-serif',
            marginBottom: '16px',
            lineHeight: '20px'
          }}>
            {isStillGenerating ?
              'Your product brief is still being generated. This usually takes 5-15 minutes.' :
              isTotalFailure ?
                'The generation failed completely. No sections were created successfully.' :
                'We couldn\'t find this product brief. It may have been deleted or the link is incorrect.'}
          </p>
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
            <button
              onClick={handleBack}
              style={{
                padding: '8px 14px',
                backgroundColor: '#ffffff',
                color: '#0f1013',
                borderRadius: '8px',
                border: '1px solid #e7e7e9',
                fontSize: '14px',
                fontWeight: 500,
                cursor: 'pointer',
                fontFamily: 'Inter, sans-serif',
                whiteSpace: 'nowrap',
              }}
            >
              Back to Products
            </button>
            {(isStillGenerating || isTotalFailure) && (
              <button
                onClick={() => router.push('/')}
                style={{
                  padding: '8px 14px',
                  backgroundColor: 'var(--accent)',
                  color: '#ffffff',
                  borderRadius: '8px',
                  border: 'none',
                  fontSize: '14px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  fontFamily: 'Inter, sans-serif',
                  whiteSpace: 'nowrap',
                }}
              >
                {isTotalFailure ? 'Start New Product' : 'Create Another'}
              </button>
            )}

            {/* Delete Option for Stuck Tasks */}
            {isTotalFailure && (
              <button
                onClick={handleTaskDelete}
                style={{
                  padding: '8px 14px',
                  backgroundColor: '#fee2e2',
                  color: '#ef4444',
                  borderRadius: '8px',
                  border: '1px solid #fecaca',
                  fontSize: '14px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  fontFamily: 'Inter, sans-serif',
                  whiteSpace: 'nowrap',
                }}
              >
                Delete Product
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      fontFamily: 'Inter, sans-serif',
      backgroundColor: '#f8f8f8'
    }}>
      {/* Export Modal */}
      {showExportModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 100
        }}>
          <div
            ref={exportModalRef}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '0',
              width: '480px',
              maxWidth: '90vw',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              overflow: 'hidden'
            }}
          >
            {/* Modal Header */}
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid #e7e7e9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Download size={18} color="#6172f3" />
                <h2 style={{
                  fontSize: '15px',
                  fontWeight: 600,
                  color: '#0f1013',
                  margin: 0
                }}>
                  Export Report
                </h2>
              </div>
              <button
                onClick={() => setShowExportModal(false)}
                style={{
                  padding: '6px',
                  backgroundColor: 'transparent',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <X size={18} color="#636466" />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '20px' }}>
              {/* Format Options */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: '10px',
                marginBottom: '20px'
              }}>
                {[
                  { id: 'pdf' as ExportFormat, label: 'PDF', desc: 'Print-ready', icon: FileText },
                  { id: 'html' as ExportFormat, label: 'HTML', desc: 'Web page', icon: Code },
                  { id: 'json' as ExportFormat, label: 'JSON', desc: 'Raw data', icon: FileJson },
                ].map(({ id, label, desc, icon: Icon }) => (
                  <button
                    key={id}
                    onClick={() => setSelectedFormat(id)}
                    style={{
                      padding: '14px 12px',
                      backgroundColor: selectedFormat === id ? '#f0f4ff' : '#ffffff',
                      border: `1px solid ${selectedFormat === id ? '#6172f3' : '#e7e7e9'}`,
                      borderRadius: '8px',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '6px',
                      transition: 'all 0.15s',
                    }}
                  >
                    <Icon
                      size={20}
                      color={selectedFormat === id ? '#6172f3' : '#636466'}
                    />
                    <span style={{
                      fontSize: '13px',
                      fontWeight: 500,
                      color: selectedFormat === id ? '#6172f3' : '#0f1013',
                    }}>
                      {label}
                    </span>
                    <span style={{
                      fontSize: '11px',
                      color: '#939395',
                    }}>
                      {desc}
                    </span>
                  </button>
                ))}
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  onClick={() => setShowExportModal(false)}
                  style={{
                    flex: 1,
                    padding: '10px 16px',
                    backgroundColor: '#ffffff',
                    color: '#0f1013',
                    border: '1px solid #e7e7e9',
                    borderRadius: '6px',
                    fontSize: '13px',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleExport}
                  disabled={exporting}
                  style={{
                    flex: 1,
                    padding: '10px 16px',
                    backgroundColor: 'var(--accent)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '13px',
                    fontWeight: 500,
                    cursor: exporting ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    opacity: exporting ? 0.7 : 1
                  }}
                >
                  {exporting ? (
                    <>
                      <InlineSpinner size="sm" />
                      Exporting...
                    </>
                  ) : (
                    <>
                      <Download size={14} />
                      Export
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div style={{
        height: '60px',
        backgroundColor: '#ffffff',
        borderBottom: '1px solid #e7e7e9',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 24px',
        flexShrink: 0
      }}>
        <button
          onClick={handleBack}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 12px',
            backgroundColor: '#ffffff',
            border: '1px solid #e7e7e9',
            borderRadius: '8px',
            color: '#636466',
            fontSize: '13px',
            fontWeight: 500,
            cursor: 'pointer',
            transition: 'all 0.15s'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = '#c3c3c4';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = '#e7e7e9';
          }}
        >
          <ChevronLeft size={16} />
          Workflow
        </button>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '6px' }}>
          {/* ✅ Live Deployment Link */}
          {pkg?.deploymentUrl && (
            <a
              href={pkg.deploymentUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: '6px 10px',
                backgroundColor: '#ecfdf5', // Light green bg
                color: '#059669', // Green text
                border: '1px solid #10b981', // Green border
                borderRadius: '6px',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '13px',
                fontWeight: 500,
                cursor: 'pointer',
                textDecoration: 'none',
                transition: 'all 0.15s'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#10b981';
                e.currentTarget.style.color = '#ffffff';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#ecfdf5';
                e.currentTarget.style.color = '#059669';
              }}
            >
              <Globe size={14} />
              View Live
            </a>
          )}

          <button
            onClick={handleRegenerate}
            disabled={isRegenerating}
            style={{
              padding: '6px 10px',
              backgroundColor: '#ffffff',
              color: isRegenerating ? '#939395' : '#636466',
              border: '1px solid #e7e7e9',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '13px',
              fontWeight: 500,
              cursor: isRegenerating ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s',
              opacity: isRegenerating ? 0.7 : 1
            }}
            onMouseEnter={(e) => {
              if (!isRegenerating) e.currentTarget.style.borderColor = '#c3c3c4';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = '#e7e7e9';
            }}
          >
            <RefreshCw size={14} className={isRegenerating ? "animate-spin" : ""} />
            {isRegenerating ? 'Regenerating...' : 'Regenerate'}
          </button>

          <button
            onClick={handleGeneratePitchDeck}
            disabled={isGeneratingPitchDeck}
            style={{
              padding: '6px 10px',
              backgroundColor: pkg?.metadata?.pitchDeck?.slides?.length ? '#f0fdf4' : '#ffffff',
              color: pkg?.metadata?.pitchDeck?.slides?.length ? '#059669' : isGeneratingPitchDeck ? '#939395' : '#636466',
              border: `1px solid ${pkg?.metadata?.pitchDeck?.slides?.length ? '#86efac' : '#e7e7e9'}`,
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '13px',
              fontWeight: 500,
              cursor: isGeneratingPitchDeck ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s',
              opacity: isGeneratingPitchDeck ? 0.7 : 1,
            }}
            onMouseEnter={(e) => {
              if (!isGeneratingPitchDeck) e.currentTarget.style.borderColor = '#c3c3c4';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = pkg?.metadata?.pitchDeck?.slides?.length ? '#86efac' : '#e7e7e9';
            }}
          >
            {isGeneratingPitchDeck ? (
              <InlineSpinner size="sm" />
            ) : (
              <Presentation size={14} />
            )}
            {isGeneratingPitchDeck ? 'Generating...' : pkg?.metadata?.pitchDeck?.slides?.length ? 'Pitch Deck' : 'Pitch Deck'}
          </button>

          <button
            onClick={() => setShowExportModal(true)}
            style={{
              padding: '6px 10px',
              backgroundColor: 'var(--accent)',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            <Download size={14} />
            Export
          </button>

          <div style={{ position: 'relative' }}>
            <button
              onClick={handleOpenShareModal}
              style={{
                padding: '6px 10px',
                backgroundColor: '#ffffff',
                color: '#636466',
                border: '1px solid #e7e7e9',
                borderRadius: '6px',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '13px',
                fontWeight: 500,
                cursor: 'pointer',
                transition: 'all 0.15s'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#c3c3c4';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = '#e7e7e9';
              }}
            >
              <Share2 size={14} />
              Share
            </button>

            {/* Share Dropdown */}
            {showShareModal && (
              <div
                ref={shareModalRef}
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  right: 0,
                  backgroundColor: '#ffffff',
                  borderRadius: '8px',
                  border: '1px solid #e7e7e9',
                  boxShadow: '0 10px 40px rgba(0,0,0,0.12)',
                  width: '340px',
                  zIndex: 100,
                  padding: '16px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <h3 style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013' }}>
                    Share Report
                  </h3>
                  <button
                    onClick={() => setShowShareModal(false)}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: '#636466',
                      display: 'flex',
                      padding: '4px'
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>

                {sharingLoading ? (
                  <div style={{ display: 'flex', justifyContent: 'center', padding: '16px' }}>
                    <InlineSpinner size="md" />
                  </div>
                ) : (
                  <>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      backgroundColor: shareStatus?.isPublic ? '#f0fdf4' : '#f8f8f8',
                      borderRadius: '6px',
                      border: shareStatus?.isPublic ? '1px solid #86efac' : '1px solid #e7e7e9',
                      marginBottom: '12px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {shareStatus?.isPublic ? (
                          <Globe size={16} style={{ color: '#22c55e' }} />
                        ) : (
                          <Lock size={16} style={{ color: '#636466' }} />
                        )}
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 500, color: '#0f1013' }}>
                            {shareStatus?.isPublic ? 'Public' : 'Private'}
                          </div>
                          <div style={{ fontSize: '11px', color: '#636466' }}>
                            {shareStatus?.isPublic ? 'Anyone can view' : 'Only you'}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => handleToggleSharing(!shareStatus?.isPublic)}
                        style={{
                          padding: '4px 10px',
                          backgroundColor: shareStatus?.isPublic ? '#ffffff' : '#6172f3',
                          color: shareStatus?.isPublic ? '#0f1013' : '#ffffff',
                          border: shareStatus?.isPublic ? '1px solid #e7e7e9' : 'none',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: 500,
                          cursor: 'pointer'
                        }}
                      >
                        {shareStatus?.isPublic ? 'Disable' : 'Enable'}
                      </button>
                    </div>

                    {shareStatus?.isPublic && shareStatus.shareToken && (
                      <div style={{
                        display: 'flex',
                        gap: '6px'
                      }}>
                        <input
                          type="text"
                          readOnly
                          value={`${window.location.origin}/share/${shareStatus.shareToken}`}
                          style={{
                            flex: 1,
                            padding: '8px 10px',
                            backgroundColor: '#f8f8f8',
                            border: '1px solid #e7e7e9',
                            borderRadius: '6px',
                            fontSize: '12px',
                            color: '#0f1013',
                            outline: 'none'
                          }}
                        />
                        <button
                          onClick={handleCopyLink}
                          style={{
                            padding: '8px 12px',
                            backgroundColor: copied ? '#22c55e' : '#6172f3',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '6px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '12px',
                            fontWeight: 500,
                            cursor: 'pointer',
                          }}
                        >
                          {copied ? <Check size={14} /> : <Copy size={14} />}
                          {copied ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <button
            onClick={handleDelete}
            style={{
              padding: '6px 10px',
              backgroundColor: '#fff5f5',
              color: '#ef4444',
              border: '1px solid #fecaca',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {/* Report Header + Content */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
      }}>
        {/* Title Section */}
        <div style={{
          backgroundColor: '#ffffff',
          borderBottom: '1px solid #e7e7e9',
          padding: '24px 24px',
        }}>
          <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
            {/* Type Badge */}
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '4px 10px',
              backgroundColor: '#e0eaff',
              color: '#6172f3',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: 600,
              letterSpacing: '0.03em',
              textTransform: 'uppercase',
              marginBottom: '12px',
            }}>
              {pkg.layout?.displayConfig?.badgeText || pkg.layout?.type?.toUpperCase() || 'REPORT'}
            </div>

            {/* Title */}
            <h1 style={{
              fontSize: '22px',
              fontWeight: 600,
              color: '#0f1013',
              marginBottom: '8px',
              lineHeight: 1.3,
              letterSpacing: '-0.02em',
            }}>
              {pkg.title}
            </h1>

            {/* Meta Info */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
              fontSize: '13px',
              color: '#939395',
            }}>
              <span>
                {new Date(pkg.createdAt).toLocaleDateString('en-US', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric'
                })}
              </span>
            </div>
          </div>
        </div>

        {/* Content Area */}
        <div style={{ padding: '24px' }}>
          <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
            {isRegenerating ? (
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '80px 0',
                opacity: 1,
                transition: 'opacity 0.3s ease'
              }}>
                {/* Premium SVG Animation */}
                <div style={{ marginBottom: '32px', position: 'relative', width: '80px', height: '80px' }}>
                  <style jsx>{`
                    @keyframes spin-slow {
                      0% { transform: rotate(0deg); }
                      100% { transform: rotate(360deg); }
                    }
                    @keyframes pulse {
                      0%, 100% { transform: scale(1); opacity: 1; }
                      50% { transform: scale(0.85); opacity: 0.7; }
                    }
                    @keyframes float {
                      0%, 100% { transform: translateY(0px); }
                      50% { transform: translateY(-10px); }
                    }
                  `}</style>

                  {/* Outer Ring */}
                  <svg
                    width="80"
                    height="80"
                    viewBox="0 0 80 80"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      animation: 'spin-slow 8s linear infinite'
                    }}
                  >
                    <circle
                      cx="40"
                      cy="40"
                      r="38"
                      fill="none"
                      stroke="#e0eaff"
                      strokeWidth="2"
                      strokeDasharray="10 6"
                    />
                  </svg>

                  {/* Inner Abstract Shape */}
                  <svg
                    width="48"
                    height="48"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#6172f3"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{
                      position: 'absolute',
                      top: '16px',
                      left: '16px',
                      animation: 'pulse 3s ease-in-out infinite'
                    }}
                  >
                    <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
                  </svg>

                  {/* Floating Particles */}
                  <div style={{ position: 'absolute', top: -10, right: -10, animation: 'float 4s ease-in-out infinite' }}>
                    <svg width="12" height="12" viewBox="0 0 12 12">
                      <circle cx="6" cy="6" r="2" fill="#818cf8" />
                    </svg>
                  </div>
                  <div style={{ position: 'absolute', bottom: 0, left: -10, animation: 'float 5s ease-in-out infinite reverse' }}>
                    <svg width="8" height="8" viewBox="0 0 8 8">
                      <circle cx="4" cy="4" r="1.5" fill="#c7d2fe" />
                    </svg>
                  </div>
                </div>

                <h3 style={{
                  fontSize: '18px',
                  fontWeight: 600,
                  color: '#0f1013',
                  marginBottom: '12px',
                  letterSpacing: '-0.01em'
                }}>
                  Regenerating Deliverable
                </h3>
                <p style={{
                  fontSize: '14px',
                  color: '#636466',
                  textAlign: 'center',
                  maxWidth: '400px',
                  lineHeight: '1.6'
                }}>
                  Our AI is analyzing the latest data to update your report. <br />
                  This involves fetching new content and re-evaluating metrics.
                </p>
              </div>
            ) : (
              pkg.primaryProduct ? (
                <ProductViewer package={pkg} />
              ) : (
                <ProductRenderer package={pkg} />
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
