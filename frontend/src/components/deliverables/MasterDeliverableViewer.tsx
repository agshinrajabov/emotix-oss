'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Deliverable } from '@/types';
import {
  FileText,
  Users,
  Map,
  Target,
  Lightbulb,
  MessageSquare,
  CheckCircle,
  Download,
  Maximize2,
  FileDown,
  Trash2,
  Globe,
  RefreshCw,
  Edit3,
  History,
  RotateCcw,
} from 'lucide-react';
import { SectionEditor } from './SectionEditor';
import { deliverableApi } from '@/lib/api/deliverables';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';

interface MasterDeliverableViewerProps {
  deliverable: Deliverable;
  onDeleted?: () => void;
}

interface Section {
  id: string;
  title: string;
  icon: React.ReactNode;
  element: HTMLElement | null;
}

export function MasterDeliverableViewer({ deliverable, onDeleted }: MasterDeliverableViewerProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<'full' | 'sections'>('full');
  const [activeSection, setActiveSection] = useState<string>('executive-summary');
  const [sections, setSections] = useState<Section[]>([]);
  const [htmlContent, setHtmlContent] = useState<string>('');
  const [showPDFModal, setShowPDFModal] = useState<boolean>(false);
  const [pdfExporting, setPdfExporting] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<boolean>(false);
  const pdfModalRef = useRef<HTMLDivElement>(null);
  const deleteModalRef = useRef<HTMLDivElement>(null);

  // Version history state
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [versions, setVersions] = useState<Array<{ id: string; version: number; changeType: string; changeDescription: string; createdAt: string }>>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);

  // Per-section editing state
  const [editingSection, setEditingSection] = useState<string | null>(null);

  // Per-section regeneration state
  const [regeneratingSection, setRegeneratingSection] = useState<string | null>(null);
  const [sectionFeedback, setSectionFeedback] = useState<Record<string, string>>({});
  const [showSectionFeedback, setShowSectionFeedback] = useState<string | null>(null);

  // Get structured sections if available
  const structuredSections: Array<{ id: string; heading: string; content: string; confidence?: string }> =
    deliverable.content?.data?.structuredSections || [];

  // Extract HTML content and unescape HTML entities
  useEffect(() => {
    let html = deliverable.content?.formats?.html || '';

    // ✅ FIX: Unescape HTML entities that got double-escaped during JSON storage
    // Backend stores HTML in JSONB, which escapes < > & " etc.
    // IMPORTANT: Replace &amp; LAST to avoid breaking other entities
    html = html
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&'); // ⚠️ Do this last!

    setHtmlContent(html);
  }, [deliverable]);

  // Parse sections from HTML (after it's rendered)
  useEffect(() => {
    if (!htmlContent || viewMode !== 'sections') return;

    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlContent, 'text/html');

    const detectedSections: Section[] = [];

    // Find all section divs with IDs (more reliable than parsing h2 titles)
    const sectionDivs = doc.querySelectorAll('[id^="section-"]');
    sectionDivs.forEach((section) => {
      const sectionId = section.getAttribute('id') || '';
      const h2 = section.querySelector('h2');
      const title = h2?.textContent || sectionId.replace('section-', '').replace(/-/g, ' ');
      const id = sectionId; // Use the actual ID from HTML

      let icon: React.ReactNode = <FileText size={16} />;

      // Assign icons based on section title
      if (title.includes('Executive') || title.includes('Summary')) {
        icon = <Target size={16} />;
      } else if (title.includes('Interview') || title.includes('Participant')) {
        icon = <Users size={16} />;
      } else if (title.includes('Journey') || title.includes('Map')) {
        icon = <Map size={16} />;
      } else if (title.includes('Insight') || title.includes('Finding')) {
        icon = <Lightbulb size={16} />;
      } else if (title.includes('Quote')) {
        icon = <MessageSquare size={16} />;
      } else if (title.includes('Recommendation')) {
        icon = <CheckCircle size={16} />;
      }

      detectedSections.push({
        id,
        title,
        icon,
        element: null, // We'll find these in the actual rendered DOM
      });
    });

    setSections(detectedSections);
    if (detectedSections.length > 0) {
      setActiveSection(detectedSections[0].id);
    }
  }, [htmlContent, viewMode]);

  const scrollToSection = (sectionId: string) => {
    setActiveSection(sectionId);

    // ✅ Send message to iframe to scroll to section
    const iframe = document.querySelector('iframe');
    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.postMessage({
        action: 'scrollToSection',
        sectionId: sectionId, // ✅ FIX: Don't add 'section-' prefix, ID already has it
      }, '*');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([htmlContent], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deliverable.title.replace(/\s+/g, '_')}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Convert SVG to JPEG for wireframes
  const convertSvgToJpeg = async (svgContent: string, title: string) => {
    try {
      // Parse SVG content if it's base64
      let svgString = svgContent;
      if (svgContent.startsWith('data:image/svg+xml;base64,')) {
        const base64Data = svgContent.split(',')[1];
        svgString = atob(base64Data);
      }

      // Create a blob from SVG
      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);

      // Create an image element
      const img = new Image();
      img.onload = () => {
        // Create canvas
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;

        // Draw white background (JPEG doesn't support transparency)
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);

          // Convert to JPEG
          canvas.toBlob((blob) => {
            if (blob) {
              const jpegUrl = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = jpegUrl;
              a.download = `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.jpeg`;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(jpegUrl);
              toast.success('JPEG downloaded successfully');
            }
          }, 'image/jpeg', 0.95);
        }

        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        toast.error('Failed to convert SVG to JPEG');
        URL.revokeObjectURL(url);
      };
      img.src = url;
    } catch (error) {
      console.error('Failed to convert SVG to JPEG:', error);
      toast.error('Failed to convert SVG to JPEG');
    }
  };

  // Handle JPEG export for wireframes
  const handleJpegExport = async () => {
    if (deliverable.content?.formats?.svg) {
      await convertSvgToJpeg(deliverable.content.formats.svg, deliverable.title);
    } else {
      toast.error('SVG content not available for JPEG conversion');
    }
  };

  // 📄 Handle PDF Export
  const handlePDFExport = async (orientation: 'portrait' | 'landscape') => {
    setPdfExporting(true);
    try {
      const filename = deliverable.title.replace(/\s+/g, '_');
      await deliverableApi.downloadPDF(deliverable.id, filename, orientation);
      toast.success(`PDF exported successfully (${orientation})`);
      setShowPDFModal(false);
    } catch (error) {
      console.error('PDF export error:', error);
      toast.error('Failed to export PDF. Please try again.');
    } finally {
      setPdfExporting(false);
    }
  };

  // Handle delete
  const handleDelete = async () => {
    if (!showDeleteConfirm) {
      setShowDeleteConfirm(true);
      return;
    }

    setDeleting(true);
    try {
      await deliverableApi.delete(deliverable.id);
      toast.success('Deliverable deleted successfully');

      // 🔥 FIX: Invalidate all relevant queries
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['deliverables'] }),
        queryClient.invalidateQueries({ queryKey: ['deliverables-unified'] }),
        queryClient.invalidateQueries({ queryKey: ['delivery-packages'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['subtasks'] }),
        queryClient.invalidateQueries({ queryKey: ['subtasks', deliverable.taskId] }),
      ]);

      // Small delay to ensure UI updates before navigation
      await new Promise(resolve => setTimeout(resolve, 100));

      // If onDeleted callback provided, use it (for DeliverablesPage)
      // Otherwise, navigate to dashboard
      if (onDeleted) {
        onDeleted();
      } else {
        router.push('/dashboard');
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete deliverable');
      setShowDeleteConfirm(false);
    } finally {
      setDeleting(false);
    }
  };

  // Close modals on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (pdfModalRef.current && !pdfModalRef.current.contains(event.target as Node)) {
        setShowPDFModal(false);
      }
      if (deleteModalRef.current && !deleteModalRef.current.contains(event.target as Node)) {
        setShowDeleteConfirm(false);
      }
    };

    if (showPDFModal || showDeleteConfirm) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }

    return undefined;
  }, [showPDFModal, showDeleteConfirm]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '16px 20px',
          borderBottom: '1px solid #e7e7e9',
          background: '#ffffff',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <FileText size={20} color="#6172f3" />
          <h3
            style={{
              fontSize: '16px',
              fontWeight: 600,
              color: '#0f1013',
              margin: 0,
            }}
          >
            {deliverable.title}
          </h3>
          {/* Data source confidence badge */}
          {(deliverable.content?.metadata as any)?.dataSource === 'hybrid' && (
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '4px',
              padding: '2px 8px', fontSize: '11px', fontWeight: 500,
              background: '#DBEAFE', color: '#1E40AF', borderRadius: '9999px',
            }}>
              Data-backed
            </span>
          )}
          {(deliverable.content?.metadata as any)?.dataSource === 'ai_generated' && (
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '4px',
              padding: '2px 8px', fontSize: '11px', fontWeight: 500,
              background: '#F3F4F6', color: '#6B7280', borderRadius: '9999px',
            }}>
              AI Generated
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {/* View Live Button */}
          {((deliverable.content as any)?.metadata?.deploymentUrl || (deliverable as any).deploymentUrl) && (
            <a
              href={((deliverable.content as any)?.metadata?.deploymentUrl || (deliverable as any).deploymentUrl)}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '6px',
                border: '1px solid #10b981', // Green border
                backgroundColor: '#ecfdf5', // Light green bg
                color: '#059669', // Green text
                fontSize: '13px',
                fontWeight: 600,
                fontFamily: 'Inter, sans-serif',
                textDecoration: 'none',
                cursor: 'pointer',
                transition: 'all 0.2s',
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

          {/* View Mode Toggle */}
          <div
            style={{
              display: 'inline-flex',
              background: '#f8f9fa',
              borderRadius: '6px',
              padding: '2px',
            }}
          >
            <button
              onClick={() => setViewMode('full')}
              style={{
                padding: '6px 12px',
                fontSize: '13px',
                fontWeight: 500,
                border: 'none',
                background: viewMode === 'full' ? '#ffffff' : 'transparent',
                color: viewMode === 'full' ? '#0f1013' : '#636466',
                borderRadius: '4px',
                cursor: 'pointer',
                transition: '0.2s',
                boxShadow: viewMode === 'full' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              }}
            >
              <Maximize2 size={14} style={{ marginRight: '6px', verticalAlign: 'middle' }} />
              Full Report
            </button>
            <button
              onClick={() => setViewMode('sections')}
              style={{
                padding: '6px 12px',
                fontSize: '13px',
                fontWeight: 500,
                border: 'none',
                background: viewMode === 'sections' ? '#ffffff' : 'transparent',
                color: viewMode === 'sections' ? '#0f1013' : '#636466',
                borderRadius: '4px',
                cursor: 'pointer',
                transition: '0.2s',
                boxShadow: viewMode === 'sections' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              }}
            >
              <FileText size={14} style={{ marginRight: '6px', verticalAlign: 'middle' }} />
              By Section
            </button>
          </div>

          {/* Download HTML Button */}
          <button
            onClick={handleDownload}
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
              transition: '0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#f8f9fa';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = '#ffffff';
            }}
          >
            <Download size={14} />
            Download HTML
          </button>

          {/* PDF Export Button */}
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setShowPDFModal(!showPDFModal)}
              style={{
                padding: '8px 14px',
                fontSize: '13px',
                fontWeight: 500,
                border: '1px solid #6172f3',
                background: '#6172f3',
                color: '#ffffff',
                borderRadius: '6px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                transition: '0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = '#3538cd';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = '#6172f3';
              }}
            >
              <FileDown size={14} />
              Export PDF
            </button>

            {/* 🎯 Mini Modal for PDF Orientation */}
            {showPDFModal && (
              <div
                ref={pdfModalRef}
                style={{
                  position: 'absolute',
                  top: '48px',
                  right: '0',
                  background: '#ffffff',
                  border: '1px solid #e7e7e9',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
                  padding: '8px',
                  minWidth: '200px',
                  zIndex: 1000,
                }}
              >
                <div style={{ marginBottom: '8px', padding: '4px 8px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#636466', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Choose Orientation
                  </div>
                </div>

                {/* Portrait Option */}
                <button
                  onClick={() => handlePDFExport('portrait')}
                  disabled={pdfExporting}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    fontSize: '13px',
                    fontWeight: 500,
                    border: 'none',
                    background: 'transparent',
                    color: '#0f1013',
                    borderRadius: '6px',
                    cursor: pdfExporting ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    transition: '0.2s',
                    opacity: pdfExporting ? 0.5 : 1,
                  }}
                  onMouseEnter={(e) => {
                    if (!pdfExporting) e.currentTarget.style.background = '#f8f9fa';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                  }}
                >
                  <svg width="20" height="24" viewBox="0 0 20 24" fill="none">
                    <rect x="1" y="1" width="18" height="22" rx="2" stroke="#0f1013" strokeWidth="1.5" fill="#fff" />
                    <line x1="4" y1="5" x2="16" y2="5" stroke="#636466" strokeWidth="1" />
                    <line x1="4" y1="9" x2="16" y2="9" stroke="#636466" strokeWidth="1" />
                    <line x1="4" y1="13" x2="12" y2="13" stroke="#636466" strokeWidth="1" />
                  </svg>
                  <span>Portrait</span>
                </button>

                {/* Landscape Option */}
                <button
                  onClick={() => handlePDFExport('landscape')}
                  disabled={pdfExporting}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    fontSize: '13px',
                    fontWeight: 500,
                    border: 'none',
                    background: 'transparent',
                    color: '#0f1013',
                    borderRadius: '6px',
                    cursor: pdfExporting ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    transition: '0.2s',
                    opacity: pdfExporting ? 0.5 : 1,
                  }}
                  onMouseEnter={(e) => {
                    if (!pdfExporting) e.currentTarget.style.background = '#f8f9fa';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                  }}
                >
                  <svg width="24" height="20" viewBox="0 0 24 20" fill="none">
                    <rect x="1" y="1" width="22" height="18" rx="2" stroke="#0f1013" strokeWidth="1.5" fill="#fff" />
                    <line x1="4" y1="5" x2="20" y2="5" stroke="#636466" strokeWidth="1" />
                    <line x1="4" y1="9" x2="20" y2="9" stroke="#636466" strokeWidth="1" />
                    <line x1="4" y1="13" x2="14" y2="13" stroke="#636466" strokeWidth="1" />
                  </svg>
                  <span>Landscape</span>
                </button>
              </div>
            )}
          </div>

          {/* JPEG Export Button for Wireframes */}
          {deliverable.type?.toLowerCase() === 'wireframe' && deliverable.content?.formats?.svg && (
            <button
              onClick={handleJpegExport}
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
                transition: '0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = '#f8f9fa';
                e.currentTarget.style.borderColor = '#6172f3';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = '#ffffff';
                e.currentTarget.style.borderColor = '#e7e7e9';
              }}
            >
              <Download size={14} />
              JPEG
            </button>
          )}

          {/* Version History Button */}
          <button
            onClick={async () => {
              if (!showVersionHistory) {
                setVersionsLoading(true);
                try {
                  const versionList = await deliverableApi.getVersions(deliverable.id);
                  setVersions(versionList);
                } catch { }
                setVersionsLoading(false);
              }
              setShowVersionHistory(!showVersionHistory);
            }}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '8px 14px', borderRadius: '6px',
              border: '1px solid #e7e7e9', backgroundColor: showVersionHistory ? '#6172f3' : '#ffffff',
              color: showVersionHistory ? '#ffffff' : '#636466',
              fontSize: '13px', fontWeight: 500, cursor: 'pointer',
            }}
          >
            <History size={14} />
            History
          </button>

          {/* Delete Button */}
          <div style={{ position: 'relative' }}>
            <button
              onClick={handleDelete}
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
                transition: '0.2s',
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
              {showDeleteConfirm ? 'Confirm Delete' : 'Delete'}
            </button>

            {/* Delete Confirmation Modal */}
            {showDeleteConfirm && (
              <div
                ref={deleteModalRef}
                style={{
                  position: 'absolute',
                  top: '48px',
                  right: '0',
                  background: '#ffffff',
                  border: '1px solid #e7e7e9',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
                  padding: '16px',
                  minWidth: '280px',
                  zIndex: 1000,
                }}
              >
                <p style={{ margin: '0 0 12px 0', fontSize: '14px', color: '#0f1013', fontWeight: 500 }}>
                  Delete this deliverable?
                </p>
                <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#636466' }}>
                  This action cannot be undone. The deliverable will be permanently deleted.
                </p>
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => setShowDeleteConfirm(false)}
                    disabled={deleting}
                    style={{
                      padding: '6px 12px',
                      fontSize: '13px',
                      fontWeight: 500,
                      border: '1px solid #e7e7e9',
                      background: '#ffffff',
                      color: '#0f1013',
                      borderRadius: '6px',
                      cursor: deleting ? 'not-allowed' : 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDelete}
                    disabled={deleting}
                    style={{
                      padding: '6px 12px',
                      fontSize: '13px',
                      fontWeight: 500,
                      border: 'none',
                      background: '#ef4444',
                      color: '#ffffff',
                      borderRadius: '6px',
                      cursor: deleting ? 'not-allowed' : 'pointer',
                      opacity: deleting ? 0.6 : 1,
                    }}
                  >
                    {deleting ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sources Footer */}
      {(() => {
        const references = (deliverable.content as any)?.metadata?.references;
        if (!references || !Array.isArray(references) || references.length === 0) return null;
        return (
          <div
            style={{
              borderTop: '1px solid var(--whisper, #e7e7e9)',
              padding: '16px 20px',
              background: 'var(--paper, #ffffff)',
              fontSize: '13px',
              color: 'var(--stone, #636466)',
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: '8px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Sources
            </div>
            <ol style={{ margin: 0, paddingLeft: '20px', lineHeight: '1.8' }}>
              {references.map((ref: { title: string; url: string; snippet?: string }, idx: number) => (
                <li key={idx} style={{ marginBottom: '4px' }}>
                  <a
                    href={ref.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--accent, #6172f3)', textDecoration: 'none' }}
                    onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none'; }}
                  >
                    {ref.title}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        );
      })()}

      {/* Content Area */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Section Navigation (only in sections mode) */}
        {viewMode === 'sections' && sections.length > 0 && (
          <div
            style={{
              width: '240px',
              borderRight: '1px solid #e7e7e9',
              background: '#f8f9fa',
              overflowY: 'auto',
              padding: '16px 0',
            }}
          >
            <div style={{ padding: '0 16px 12px', fontSize: '12px', fontWeight: 600, color: '#636466', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Sections
            </div>
            {sections.map((section) => (
              <button
                key={section.id}
                onClick={() => scrollToSection(section.id)}
                style={{
                  width: '100%',
                  padding: '10px 16px',
                  border: 'none',
                  background: activeSection === section.id ? '#ffffff' : 'transparent',
                  color: activeSection === section.id ? '#6172f3' : '#0f1013',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  fontSize: '14px',
                  fontWeight: activeSection === section.id ? 600 : 400,
                  borderLeft: activeSection === section.id ? '3px solid #6172f3' : '3px solid transparent',
                  transition: '0.2s',
                }}
                onMouseEnter={(e) => {
                  if (activeSection !== section.id) {
                    e.currentTarget.style.background = '#ffffff';
                  }
                }}
                onMouseLeave={(e) => {
                  if (activeSection !== section.id) {
                    e.currentTarget.style.background = 'transparent';
                  }
                }}
              >
                {section.icon}
                {section.title}
              </button>
            ))}
          </div>
        )}

        {/* Report Content */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            background: '#ffffff',
          }}
        >
          {structuredSections.length > 0 ? (
            <div style={{ padding: '32px 40px', maxWidth: '900px', margin: '0 auto' }}>
              {structuredSections.map((section) => (
                <div
                  key={section.id}
                  id={`section-${section.id}`}
                  style={{
                    marginBottom: '32px',
                    padding: '20px 24px',
                    borderRadius: '8px',
                    border: '1px solid transparent',
                    transition: 'border-color 0.2s',
                    position: 'relative',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#e7e7e9'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'transparent'; }}
                >
                  {/* Section header with actions */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#0f1013', margin: 0 }}>
                        {section.heading}
                      </h2>
                      {section.confidence && (
                        <span style={{
                          padding: '2px 8px', fontSize: '11px', fontWeight: 500, borderRadius: '9999px',
                          background: section.confidence === 'high' ? '#D1FAE5' : section.confidence === 'medium' ? '#FEF3C7' : '#F3F4F6',
                          color: section.confidence === 'high' ? '#065F46' : section.confidence === 'medium' ? '#92400E' : '#6B7280',
                        }}>
                          {section.confidence === 'high' ? 'Data-backed' : section.confidence === 'medium' ? 'Inferred' : 'AI Estimate'}
                        </span>
                      )}
                    </div>
                    {/* Section action buttons (visible on hover via parent border) */}
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        onClick={() => {
                          setEditingSection(editingSection === section.id ? null : section.id);
                          setShowSectionFeedback(null);
                        }}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '4px',
                          padding: '4px 10px', fontSize: '12px', fontWeight: 500,
                          background: editingSection === section.id ? '#6172f3' : '#F3F4F6',
                          color: editingSection === section.id ? '#ffffff' : '#374151',
                          border: 'none', borderRadius: '6px', cursor: 'pointer',
                        }}
                      >
                        <Edit3 size={12} />
                        {editingSection === section.id ? 'Editing' : 'Edit'}
                      </button>
                      <button
                        onClick={() => {
                          if (showSectionFeedback === section.id) {
                            setShowSectionFeedback(null);
                          } else {
                            setShowSectionFeedback(section.id);
                          }
                        }}
                        disabled={regeneratingSection === section.id}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '4px',
                          padding: '4px 10px', fontSize: '12px', fontWeight: 500,
                          background: '#F3F4F6', color: '#374151', border: 'none',
                          borderRadius: '6px', cursor: 'pointer',
                        }}
                      >
                        <RefreshCw size={12} />
                        {regeneratingSection === section.id ? 'Regenerating...' : 'Regenerate'}
                      </button>
                    </div>
                  </div>

                  {/* Section regeneration feedback input */}
                  {showSectionFeedback === section.id && (
                    <div style={{ display: 'flex', gap: '6px', marginBottom: '12px' }}>
                      <input
                        type="text"
                        placeholder="What should be improved? (optional)"
                        value={sectionFeedback[section.id] || ''}
                        onChange={(e) => setSectionFeedback(prev => ({ ...prev, [section.id]: e.target.value }))}
                        style={{
                          flex: 1, padding: '6px 10px', fontSize: '12px',
                          border: '1px solid #E5E7EB', borderRadius: '6px', outline: 'none',
                        }}
                      />
                      <button
                        onClick={async () => {
                          setRegeneratingSection(section.id);
                          try {
                            await deliverableApi.regenerateSection(
                              deliverable.id, section.id, sectionFeedback[section.id]
                            );
                            toast.success(`"${section.heading}" regenerated`);
                            setShowSectionFeedback(null);
                            setSectionFeedback(prev => ({ ...prev, [section.id]: '' }));
                            await queryClient.invalidateQueries({ queryKey: ['deliverables'] });
                            await queryClient.invalidateQueries({ queryKey: ['deliverables-unified'] });
                          } catch (err: any) {
                            toast.error(err.response?.data?.error || 'Failed to regenerate section');
                          } finally {
                            setRegeneratingSection(null);
                          }
                        }}
                        disabled={regeneratingSection === section.id}
                        style={{
                          padding: '6px 14px', fontSize: '12px', fontWeight: 600,
                          background: regeneratingSection === section.id ? '#D1D5DB' : '#6172f3',
                          color: '#ffffff', border: 'none', borderRadius: '6px',
                          cursor: regeneratingSection === section.id ? 'not-allowed' : 'pointer',
                        }}
                      >
                        Go
                      </button>
                    </div>
                  )}

                  {/* Section content */}
                  {editingSection === section.id ? (
                    <SectionEditor
                      content={section.content}
                      onSave={async (html: string) => {
                        try {
                          await deliverableApi.updateSection(deliverable.id, section.id, html);
                          toast.success(`"${section.heading}" updated`);
                          setEditingSection(null);
                          await queryClient.invalidateQueries({ queryKey: ['deliverables'] });
                          await queryClient.invalidateQueries({ queryKey: ['deliverables-unified'] });
                        } catch (err: any) {
                          toast.error(err.response?.data?.error || 'Failed to update section');
                        }
                      }}
                      onCancel={() => setEditingSection(null)}
                    />
                  ) : (
                    <div
                      style={{ fontSize: '14px', lineHeight: '1.7', color: '#374151' }}
                      dangerouslySetInnerHTML={{ __html: section.content }}
                    />
                  )}
                </div>
              ))}
            </div>
          ) : htmlContent ? (
            <iframe
              srcDoc={htmlContent}
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
              }}
              title={deliverable.title}
            />
          ) : (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100%',
                color: '#636466',
              }}
            >
              No content available
            </div>
          )}
        </div>

        {/* Version History Sidebar */}
        {showVersionHistory && (
          <div style={{
            width: '280px', borderLeft: '1px solid #e7e7e9',
            background: '#f8f9fa', overflowY: 'auto', padding: '16px',
          }}>
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013', marginBottom: '12px' }}>
              Version History
            </div>
            {versionsLoading ? (
              <div style={{ fontSize: '13px', color: '#6B7280' }}>Loading...</div>
            ) : versions.length === 0 ? (
              <div style={{ fontSize: '13px', color: '#6B7280' }}>No versions yet</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {versions.map((v, idx) => (
                  <div key={v.id} style={{
                    padding: '10px 12px', borderRadius: '6px',
                    border: '1px solid #e7e7e9', background: idx === 0 ? '#EEF2FF' : '#ffffff',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 600, color: '#0f1013' }}>
                        v{v.version}
                      </span>
                      <span style={{
                        padding: '2px 6px', fontSize: '10px', fontWeight: 500, borderRadius: '4px',
                        background: v.changeType === 'created' ? '#D1FAE5' : v.changeType === 'regenerated' ? '#DBEAFE' : '#FEF3C7',
                        color: v.changeType === 'created' ? '#065F46' : v.changeType === 'regenerated' ? '#1E40AF' : '#92400E',
                      }}>
                        {v.changeType}
                      </span>
                    </div>
                    <p style={{ fontSize: '12px', color: '#6B7280', margin: '0 0 6px 0' }}>
                      {v.changeDescription}
                    </p>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '11px', color: '#9CA3AF' }}>
                        {new Date(v.createdAt).toLocaleString()}
                      </span>
                      {idx > 0 && (
                        <button
                          onClick={async () => {
                            if (window.confirm(`Revert to version ${v.version}?`)) {
                              try {
                                await deliverableApi.revertToVersion(deliverable.id, v.id);
                                toast.success(`Reverted to v${v.version}`);
                                await queryClient.invalidateQueries({ queryKey: ['deliverables'] });
                                await queryClient.invalidateQueries({ queryKey: ['deliverables-unified'] });
                                setShowVersionHistory(false);
                              } catch (err: any) {
                                toast.error('Failed to revert');
                              }
                            }
                          }}
                          style={{
                            display: 'flex', alignItems: 'center', gap: '4px',
                            padding: '3px 8px', fontSize: '11px', fontWeight: 500,
                            background: 'transparent', color: '#6172f3',
                            border: '1px solid #6172f3', borderRadius: '4px', cursor: 'pointer',
                          }}
                        >
                          <RotateCcw size={10} />
                          Revert
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

