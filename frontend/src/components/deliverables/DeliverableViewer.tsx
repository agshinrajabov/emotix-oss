'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Deliverable, DeliverableType } from '@/types';
import {
  Download,
  FileText,
  Image as ImageIcon,
  Code,
  Table as TableIcon,
  Trash2,
  Copy,
  Maximize2,
  Globe,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { deliverableApi } from '@/lib/api/deliverables';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';

interface DeliverableViewerProps {
  deliverable: Deliverable;
  onDeleted?: () => void;
}

export function DeliverableViewer({ deliverable, onDeleted }: DeliverableViewerProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [deleting, setDeleting] = useState<boolean>(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<boolean>(false);
  const deleteModalRef = useRef<HTMLDivElement>(null);

  // Feedback state
  const [feedbackRating, setFeedbackRating] = useState<'positive' | 'negative' | null>(null);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(
    () => (deliverable.humanReviewsApplied && deliverable.humanReviewsApplied.length > 0) || false
  );
  const [showFeedbackInput, setShowFeedbackInput] = useState(false);

  // Quality suggestion state
  const [qualityBannerDismissed, setQualityBannerDismissed] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [regenerateFeedback, setRegenerateFeedback] = useState('');
  const [showRegenerateInput, setShowRegenerateInput] = useState(false);

  const handleFeedback = async (rating: 'positive' | 'negative') => {
    setFeedbackRating(rating);
    setShowFeedbackInput(true);
  };

  const submitFeedback = async () => {
    if (!feedbackRating) return;
    setFeedbackSubmitting(true);
    try {
      await deliverableApi.submitFeedback(deliverable.id, feedbackRating, feedbackComment || undefined);
      toast.success('Thanks for your feedback!');
      setFeedbackSubmitted(true);
      setShowFeedbackInput(false);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to submit feedback');
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      await deliverableApi.regenerate(deliverable.id, regenerateFeedback || undefined);
      toast.success('Deliverable regenerated successfully!');
      setShowRegenerateInput(false);
      setRegenerateFeedback('');
      // Invalidate queries to refresh
      await queryClient.invalidateQueries({ queryKey: ['deliverables'] });
      await queryClient.invalidateQueries({ queryKey: ['deliverables-unified'] });
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to regenerate deliverable');
    } finally {
      setRegenerating(false);
    }
  };

  const handleExport = async (format: string) => {
    try {
      const sanitizedTitle = deliverable.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();

      // Special handling for flowchart PDFs → use landscape orientation + Playwright pipeline
      if (format === 'pdf') {
        // Flowcharts and diagrams use landscape, others use portrait
        const isDiagramType = deliverable.type === 'flowchart' || deliverable.type === 'user_flow' || deliverable.type === 'mind_map' || deliverable.type === 'information_architecture';
        const inferredOrientation = isDiagramType ? 'landscape' : 'portrait';
        await deliverableApi.downloadPDF(deliverable.id, sanitizedTitle, inferredOrientation);
        return;
      }

      // Special handling for JPEG export (convert SVG to JPEG)
      if (format === 'jpeg' && deliverable.content?.formats?.svg) {
        await convertSvgToJpeg(deliverable.content.formats.svg, deliverable.title);
        return;
      }

      const fileExtension = format === 'markdown' ? 'md' : format;
      const filename = `${sanitizedTitle}.${fileExtension}`;

      await deliverableApi.downloadFile(deliverable.id, format as any, filename);
    } catch (error) {
      // Error handling already surfaced in API layer; no-op here to keep UI quiet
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

  // Close modal on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (deleteModalRef.current && !deleteModalRef.current.contains(event.target as Node)) {
        setShowDeleteConfirm(false);
      }
    };

    if (showDeleteConfirm) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }

    return undefined;
  }, [showDeleteConfirm]);

  const convertSvgToJpeg = async (svgContent: string, title: string) => {
    try {
      // Parse SVG content if it's base64
      let svgString = svgContent;
      if (svgContent.startsWith('data:image/svg+xml;base64,')) {
        const base64Data = svgContent.split(',')[1];
        svgString = atob(base64Data);
      }

      // ✅ Extract dimensions from SVG viewBox or width/height attributes
      const parser = new DOMParser();
      const svgDoc = parser.parseFromString(svgString, 'image/svg+xml');
      const svgElement = svgDoc.querySelector('svg');

      let width = 1200; // Default width
      let height = 800; // Default height

      if (svgElement) {
        // Try to get width/height from attributes
        const widthAttr = svgElement.getAttribute('width');
        const heightAttr = svgElement.getAttribute('height');

        if (widthAttr && heightAttr) {
          width = parseInt(widthAttr.replace(/[^0-9]/g, ''), 10) || width;
          height = parseInt(heightAttr.replace(/[^0-9]/g, ''), 10) || height;
        } else {
          // Try to get from viewBox
          const viewBox = svgElement.getAttribute('viewBox');
          if (viewBox) {
            const parts = viewBox.split(' ');
            if (parts.length === 4) {
              width = parseInt(parts[2], 10) || width;
              height = parseInt(parts[3], 10) || height;
            }
          }
        }
      }

      // Create a blob from SVG
      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);

      // Create an image element
      const img = new Image();

      // ✅ Add error handler
      img.onerror = () => {
        console.error('Failed to load SVG image');
        URL.revokeObjectURL(url);
        toast.error('Failed to convert SVG to JPEG');
      };

      img.onload = () => {
        // Create canvas with extracted or default dimensions
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        // Draw white background (JPEG doesn't support transparency)
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          // Calculate aspect ratio to fit image
          const scale = Math.min(
            canvas.width / img.width,
            canvas.height / img.height
          );
          const x = (canvas.width - img.width * scale) / 2;
          const y = (canvas.height - img.height * scale) / 2;

          ctx.drawImage(img, x, y, img.width * scale, img.height * scale);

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

      img.src = url;
    } catch (error) {
      console.error('Failed to convert SVG to JPEG:', error);
      toast.error('Failed to convert SVG to JPEG');
    }
  };

  // Add global SVG styles
  React.useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `
      .svg-container svg {
        /* Allow SVG to use its natural size, but scale down if too large */
        max-width: 100% !important;
        width: auto !important;
        height: auto !important;
        display: block !important;
      }
      .svg-container svg text {
        font-size: 12px !important;
      }
    `;
    document.head.appendChild(style);
    return () => {
      document.head.removeChild(style);
    };
  }, []);

  // ✅ Override export formats for wireframes (runtime fix for old data)
  const getExportFormats = (): string[] => {
    // Force JPEG for wireframes (always available)
    // Check type case-insensitively to handle any variations
    const isWireframe = deliverable.type?.toLowerCase() === 'wireframe';

    if (isWireframe) {
      const existingFormats = deliverable.display?.exportFormats || [];

      // Always include JPEG for wireframes (SVG can be converted to JPEG)
      // Use Set to avoid duplicates
      const wireframeFormats = new Set<string>(existingFormats);

      // Force add JPEG (always available for wireframes)
      wireframeFormats.add('jpeg');

      const finalFormats = Array.from(wireframeFormats);

      // Debug log (remove in production)
      if (process.env.NODE_ENV === 'development') {
        console.log('🔍 Wireframe export formats:', {
          type: deliverable.type,
          existingFormats,
          finalFormats,
        });
      }

      return finalFormats;
    }

    return deliverable.display?.exportFormats || [];
  };

  const getTypeIcon = (type: DeliverableType) => {
    const iconProps = { size: 18, strokeWidth: 2 };

    switch (type) {
      case 'journey_map':
      case 'user_flow':
      case 'mind_map':
      case 'site_map':
      case 'information_architecture':
      case 'flowchart':
      case 'erd':
        return <ImageIcon {...iconProps} />;
      case 'swot_analysis':
      case 'business_model_canvas':
      case 'strategic_vision':
      case 'trend_analysis':
        return <FileText {...iconProps} />;
      case 'data_table':
      case 'chart':
      case 'table':
        return <TableIcon {...iconProps} />;
      case 'wireframe':
      case 'ui_design':
      case 'prototype':
      case 'mockup':
      case 'code_component':
        return <Code {...iconProps} />;
      default:
        return <FileText {...iconProps} />;
    }
  };

  const getTypeColor = (type: DeliverableType): string => {
    if (type.includes('interview') || type.includes('survey') || type.includes('research') || type === 'competitor_analysis') {
      return '#10b981'; // green
    }
    if (type.includes('map') || type.includes('flow') || type.includes('wireframe') || type === 'erd' || type === 'site_map') {
      return '#6172f3'; // blue
    }
    if (type.includes('analytics') || type.includes('data') || type.includes('chart') || type === 'table') {
      return '#f59e0b'; // orange
    }
    if (type.includes('persona') || type === 'swot_analysis' || type === 'business_model_canvas') {
      return '#8b5cf6'; // purple
    }
    if (type === 'strategic_vision' || type === 'trend_analysis') {
      return '#3b82f6'; // deep blue
    }
    return '#6b7280'; // gray
  };

  const renderContent = () => {
    const { content } = deliverable;

    // SVG formats (diagrams)
    if (content.formats.svg) {
      let svgContent = content.formats.svg;

      // Handle different SVG formats that might come from backend
      // 1. If it's base64 encoded (data:image/svg+xml;base64,...)
      if (svgContent.startsWith('data:image/svg+xml;base64,')) {
        try {
          const base64Data = svgContent.split(',')[1];
          svgContent = atob(base64Data);
        } catch (e) {
          console.error('Failed to decode base64 SVG:', e);
        }
      }

      // 2. If it's a broken link format ![...](...), extract the base64
      if (svgContent.includes('data:image/svg+xml;base64,')) {
        const match = svgContent.match(/data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)/);
        if (match && match[1]) {
          try {
            svgContent = atob(match[1]);
          } catch (e) {
            console.error('Failed to extract SVG from markdown link:', e);
          }
        }
      }

      // 3. Ensure SVG has proper XML declaration
      if (!svgContent.trim().startsWith('<svg')) {
        // Try to extract SVG tag if wrapped
        const svgMatch = svgContent.match(/<svg[\s\S]*<\/svg>/i);
        if (svgMatch) {
          svgContent = svgMatch[0];
        }
      }

      // Check if this is a wireframe for special border styling
      const isWireframe = deliverable.type === 'wireframe';
      const deviceType = deliverable.content?.data?.metadata?.deviceType || 'desktop';

      // ✅ FIX: Responsive wireframe styles that scale to fit container
      const wireframeStyle = isWireframe ? {
        border: '2px solid #e7e7e9',
        borderRadius: deviceType === 'mobile' ? '24px' : '12px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
        backgroundColor: '#ffffff',
        overflow: 'hidden',
        // ✅ FIX: Scale to fit container, maintain aspect ratio
        maxWidth: deviceType === 'mobile' ? '375px' : '100%',
        width: deviceType === 'mobile' ? '375px' : '100%',
      } : {};

      // ✅ Function to open SVG in new fullscreen window
      const openFullscreen = () => {
        const fullscreenWindow = window.open('', '_blank');
        if (fullscreenWindow) {
          fullscreenWindow.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
              <title>${deliverable.title || 'Information Architecture'} - Full View</title>
              <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                html, body { 
                  width: 100%; 
                  height: 100%; 
                  background: #FAFAFA; 
                  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
                }
                .header {
                  position: fixed;
                  top: 0;
                  left: 0;
                  right: 0;
                  height: 56px;
                  background: #ffffff;
                  border-bottom: 1px solid #E5E7EB;
                  display: flex;
                  align-items: center;
                  justify-content: space-between;
                  padding: 0 24px;
                  z-index: 100;
                }
                .header h1 {
                  font-size: 16px;
                  font-weight: 600;
                  color: #111827;
                }
                .header-info {
                  font-size: 13px;
                  color: #6B7280;
                }
                .svg-wrapper {
                  position: absolute;
                  top: 56px;
                  left: 0;
                  right: 0;
                  bottom: 0;
                  overflow: auto;
                  padding: 24px;
                }
                .svg-wrapper svg {
                  display: block;
                  margin: 0 auto;
                }
                .controls {
                  position: fixed;
                  bottom: 24px;
                  right: 24px;
                  display: flex;
                  gap: 8px;
                  z-index: 100;
                }
                .control-btn {
                  width: 40px;
                  height: 40px;
                  border-radius: 8px;
                  border: 1px solid #E5E7EB;
                  background: #ffffff;
                  cursor: pointer;
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  font-size: 16px;
                  transition: all 0.15s;
                  box-shadow: 0 2px 4px rgba(0,0,0,0.1);
                }
                .control-btn:hover {
                  background: #F3F4F6;
                  border-color: #D1D5DB;
                }
              </style>
            </head>
            <body>
              <div class="header">
                <h1>📊 ${deliverable.title || 'Information Architecture'}</h1>
                <span class="header-info">Use scroll to pan • Press Escape to close</span>
              </div>
              <div class="svg-wrapper">
                ${svgContent}
              </div>
              <div class="controls">
                <button class="control-btn" onclick="window.close()" title="Close">✕</button>
              </div>
              <script>
                document.addEventListener('keydown', function(e) {
                  if (e.key === 'Escape') window.close();
                });
              </script>
            </body>
            </html>
          `);
          fullscreenWindow.document.close();
        }
      };

      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            overflow: 'auto',
            backgroundColor: isWireframe ? '#f8f9fa' : '#ffffff',
            borderRadius: '8px',
            padding: '24px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-start',
            alignItems: 'center',
            position: 'relative',
          }}
        >
          {/* ✅ Fullscreen/Expand Button */}
          <button
            onClick={openFullscreen}
            style={{
              position: 'absolute',
              top: '12px',
              right: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              background: '#ffffff',
              border: '1px solid #E5E7EB',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: 500,
              color: '#374151',
              boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
              transition: 'all 0.15s ease',
              zIndex: 10,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#F9FAFB';
              e.currentTarget.style.borderColor = '#D1D5DB';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = '#ffffff';
              e.currentTarget.style.borderColor = '#E5E7EB';
            }}
            title="View in full screen"
          >
            <Maximize2 size={16} />
            <span>View Full Size</span>
          </button>

          <div
            dangerouslySetInnerHTML={{ __html: svgContent }}
            style={{
              display: 'inline-block',
              maxWidth: '100%',
              marginTop: '40px',
              ...wireframeStyle,
            }}
            // ✅ FIX: CSS classes to ensure SVG scales properly within container
            className={`svg-container ${isWireframe ? 'wireframe-svg-container' : ''}`}
          />
          <style>{`
            .wireframe-svg-container svg {
              max-width: 100% !important;
              height: auto !important;
              display: block;
            }
            .svg-container svg {
              max-width: 100%;
              height: auto;
            }
          `}</style>
        </div>
      );
    }

    // HTML formats
    if (content.formats.html) {
      // ✅ FIX: Unescape HTML entities first (JSONB storage escapes them)
      let cleanHTML = content.formats.html
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&'); // ⚠️ Do this last!

      // ✅ INTERVIEW & PROFESSIONAL FIX: Use iframe for complex deliverables to preserve styles
      const useIframe = [
        'user_interview',
        'swot_analysis',
        'business_model_canvas',
        'trend_analysis',
        'strategic_vision',
        'competitor_analysis',
        'survey_results',
        'analytics_report',
        'research_report',
        'comprehensive_report',
        'project_summary',
        'professional_document',
        'heuristic_evaluation',
        'usability_test',
        'research_synthesis'
      ].includes(deliverable.type.toLowerCase());

      if (useIframe) {
        // Parse markdown syntax that appears as raw text in HTML
        let processedHtml = cleanHTML
          // Headers: ### text -> <h3>text</h3>
          .replace(/<p>### ([^<]+)<\/p>/g, '<h3 style="font-size: 18px; font-weight: 600; color: #0f1013; margin-top: 24px; margin-bottom: 12px;">$1</h3>')
          .replace(/<p>## ([^<]+)<\/p>/g, '<h2 style="font-size: 20px; font-weight: 600; color: #0f1013; margin-top: 28px; margin-bottom: 14px;">$1</h2>')
          .replace(/<p># ([^<]+)<\/p>/g, '<h1 style="font-size: 24px; font-weight: 600; color: #0f1013; margin-top: 32px; margin-bottom: 16px;">$1</h1>')
          // Also handle headers at start of line (not wrapped in <p>)
          .replace(/^### (.+)$/gm, '<h3 style="font-size: 18px; font-weight: 600; color: #0f1013; margin-top: 24px; margin-bottom: 12px;">$1</h3>')
          .replace(/^## (.+)$/gm, '<h2 style="font-size: 20px; font-weight: 600; color: #0f1013; margin-top: 28px; margin-bottom: 14px;">$1</h2>')
          .replace(/^# (.+)$/gm, '<h1 style="font-size: 24px; font-weight: 600; color: #0f1013; margin-top: 32px; margin-bottom: 16px;">$1</h1>')
          // Bold: **text** -> <strong>text</strong>
          .replace(/\*\*([^*]+)\*\*/g, '<strong style="color: #0f1013; font-weight: 600;">$1</strong>')
          // Italic: *text* -> <em>text</em> (but not **text**)
          .replace(/(?<!\*)\*(?!\*)([^*]+)\*(?!\*)/g, '<em>$1</em>')
          // Lists: - text -> <li>text</li>
          .replace(/<p>- ([^<]+)<\/p>/g, '<li style="margin-bottom: 8px; color: #636466; line-height: 1.6;">$1</li>')
          // Code: `text` -> <code>text</code>
          .replace(/`([^`]+)`/g, '<code style="background-color: #f8f9fa; padding: 2px 6px; border-radius: 4px; font-size: 13px; font-family: SF Mono, Monaco, Consolas, monospace; color: #6172f3;">$1</code>');

        // Wrap consecutive <li> items in <ul>
        processedHtml = processedHtml.replace(/(<li[^>]*>.*?<\/li>\s*)+/g, (match) => {
          return `<ul style="margin-bottom: 16px; padding-left: 24px; list-style-type: disc;">${match}</ul>`;
        });

        // Add global styles for better rendering
        const styledHtml = `
          <style>
            body { 
              margin: 0; 
              padding: 24px; 
              background: #ffffff; 
              font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
              font-size: 15px;
              line-height: 1.7;
              color: #636466;
            }
            h1, h2, h3, h4 { color: #0f1013; }
            p { margin-bottom: 12px; color: #636466; }
            ul, ol { margin-bottom: 16px; padding-left: 24px; }
            li { margin-bottom: 8px; }
            strong { color: #0f1013; font-weight: 600; }
            .content { color: #636466; }
            .document-section { margin-bottom: 24px; }
            .document-summary { 
              padding: 16px 20px; 
              background: #f8f9fa; 
              border-radius: 8px; 
              margin-bottom: 24px;
              color: #636466;
              font-style: italic;
            }
          </style>
          ${processedHtml}
        `;

        // Keep full HTML with <style> tags intact for iframe
        return (
          <div
            style={{
              width: '100%',
              minHeight: '800px', // Increased height for complex reports
              overflow: 'auto',
              backgroundColor: '#ffffff',
              border: '1px solid #e7e7e9',
              borderRadius: '8px',
              padding: '0',
            }}
          >
            <iframe
              srcDoc={styledHtml}
              title={deliverable.title}
              style={{
                width: '100%',
                minHeight: '800px',
                border: 'none',
              }}
              sandbox="allow-same-origin allow-scripts"
            />
          </div>
        );
      }

      // Strip out <style> tags from backend HTML (they don't render in dangerouslySetInnerHTML)
      // We'll use our own CSS instead
      cleanHTML = cleanHTML
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<div[^>]*class="deliverable-text-report"[^>]*>/gi, '<div>')
        .replace(/<div[^>]*class="deliverable-survey"[^>]*>/gi, '<div>')
        .trim();

      // Parse inline markdown that wasn't converted by backend (for old deliverables)
      // Bold: **text** → <strong>text</strong>
      cleanHTML = cleanHTML.replace(/\*\*([^\*]+)\*\*/g, '<strong>$1</strong>');
      // Italic: *text* → <em>text</em>
      cleanHTML = cleanHTML.replace(/(?<!\*)\*(?!\*)([^\*]+)\*(?!\*)/g, '<em>$1</em>');
      // Code: `text` → <code>text</code>
      cleanHTML = cleanHTML.replace(/`([^`]+)`/g, '<code>$1</code>');

      return (
        <>
          <style jsx global>{`
            .deliverable-html-content h1 {
              font-size: 28px !important;
              font-weight: 600 !important;
              margin-bottom: 16px !important;
              margin-top: 24px !important;
              color: #0f1013 !important;
              border-bottom: 2px solid #e7e7e9 !important;
              padding-bottom: 8px !important;
            }
            .deliverable-html-content h2 {
              font-size: 22px !important;
              font-weight: 600 !important;
              margin-bottom: 12px !important;
              margin-top: 20px !important;
              color: #0f1013 !important;
            }
            .deliverable-html-content h3 {
              font-size: 18px !important;
              font-weight: 600 !important;
              margin-bottom: 10px !important;
              margin-top: 16px !important;
              color: #0f1013 !important;
            }
            .deliverable-html-content h4 {
              font-size: 16px !important;
              font-weight: 600 !important;
              margin-bottom: 8px !important;
              margin-top: 14px !important;
              color: #0f1013 !important;
            }
            .deliverable-html-content p {
              margin-bottom: 12px !important;
              color: #636466 !important;
              line-height: 1.7 !important;
            }
            .deliverable-html-content ul,
            .deliverable-html-content ol {
              margin-bottom: 16px !important;
              padding-left: 28px !important;
              color: #636466 !important;
            }
            .deliverable-html-content li {
              margin-bottom: 8px !important;
              line-height: 1.6 !important;
            }
            .deliverable-html-content strong {
              font-weight: 600 !important;
              color: #0f1013 !important;
            }
            .deliverable-html-content em {
              font-style: italic !important;
              color: #636466 !important;
            }
            .deliverable-html-content code {
              background-color: #f8f9fa !important;
              padding: 2px 6px !important;
              border-radius: 4px !important;
              font-family: 'SF Mono', Monaco, Consolas, monospace !important;
              font-size: 13px !important;
              color: #6172f3 !important;
            }
            .deliverable-html-content pre {
              background-color: #f8f9fa !important;
              padding: 16px !important;
              border-radius: 8px !important;
              overflow-x: auto !important;
              margin-bottom: 16px !important;
            }
            .deliverable-html-content pre code {
              background-color: transparent !important;
              padding: 0 !important;
              color: #0f1013 !important;
              font-size: 13px !important;
            }
            .deliverable-html-content blockquote {
              border-left: 4px solid #6172f3 !important;
              padding-left: 16px !important;
              margin: 16px 0 !important;
              color: #636466 !important;
              font-style: italic !important;
            }
            .deliverable-html-content a {
              color: #6172f3 !important;
              text-decoration: none !important;
            }
            .deliverable-html-content a:hover {
              text-decoration: underline !important;
            }
            .deliverable-html-content table {
              width: 100% !important;
              border-collapse: collapse !important;
              margin-bottom: 16px !important;
            }
            .deliverable-html-content th,
            .deliverable-html-content td {
              padding: 10px 12px !important;
              border: 1px solid #e7e7e9 !important;
              text-align: left !important;
            }
            .deliverable-html-content th {
              background-color: #f8f9fa !important;
              font-weight: 600 !important;
              color: #0f1013 !important;
            }
            .deliverable-html-content td {
              color: #636466 !important;
            }
            .deliverable-html-content hr {
              border: none !important;
              border-top: 1px solid #e7e7e9 !important;
              margin: 24px 0 !important;
            }
            /* Override any inline styles from backend */
            .deliverable-html-content div {
              padding: 0 !important;
              margin: 0 !important;
              max-width: 100% !important;
            }
          `}</style>
          <div
            className="deliverable-html-content"
            style={{
              width: '100%',
              height: '100%',
              overflow: 'auto',
              backgroundColor: '#ffffff',
              border: '1px solid #e7e7e9',
              borderRadius: '8px',
              padding: '24px',
              fontFamily: 'Inter, sans-serif',
              fontSize: '14px',
              lineHeight: '1.6',
              color: '#0f1013',
            }}
            dangerouslySetInnerHTML={{ __html: cleanHTML }}
          />
        </>
      );
    }

    // Markdown formats
    if (content.formats.markdown) {
      return (
        <div
          className="markdown-content"
          style={{
            width: '100%',
            height: '100%',
            overflow: 'auto',
            backgroundColor: '#ffffff',
            border: '1px solid #e7e7e9',
            borderRadius: '8px',
            padding: '24px',
            fontFamily: 'Inter, sans-serif',
            fontSize: '14px',
            lineHeight: '1.6',
            color: '#0f1013',
          }}
        >
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content.formats.markdown}</ReactMarkdown>
          <style jsx>{`
            .markdown-content :global(h1) {
              font-size: 28px;
              font-weight: 600;
              margin-bottom: 16px;
              margin-top: 24px;
              color: #0f1013;
              border-bottom: 2px solid #e7e7e9;
              padding-bottom: 8px;
            }
            .markdown-content :global(h2) {
              font-size: 22px;
              font-weight: 600;
              margin-bottom: 12px;
              margin-top: 20px;
              color: #0f1013;
            }
            .markdown-content :global(h3) {
              font-size: 18px;
              font-weight: 600;
              margin-bottom: 10px;
              margin-top: 16px;
              color: #0f1013;
            }
            .markdown-content :global(h4) {
              font-size: 16px;
              font-weight: 600;
              margin-bottom: 8px;
              margin-top: 14px;
              color: #0f1013;
            }
            .markdown-content :global(p) {
              margin-bottom: 12px;
              color: #636466;
              line-height: 1.7;
            }
            .markdown-content :global(ul),
            .markdown-content :global(ol) {
              margin-bottom: 16px;
              padding-left: 28px;
              color: #636466;
            }
            .markdown-content :global(li) {
              margin-bottom: 8px;
              line-height: 1.6;
            }
            .markdown-content :global(strong) {
              font-weight: 600;
              color: #0f1013;
            }
            .markdown-content :global(em) {
              font-style: italic;
              color: #636466;
            }
            .markdown-content :global(code) {
              background-color: #f8f9fa;
              padding: 2px 6px;
              border-radius: 4px;
              font-family: 'SF Mono', Monaco, Consolas, monospace;
              font-size: 13px;
              color: #6172f3;
            }
            .markdown-content :global(pre) {
              background-color: #f8f9fa;
              padding: 16px;
              border-radius: 8px;
              overflow-x: auto;
              margin-bottom: 16px;
            }
            .markdown-content :global(pre code) {
              background-color: transparent;
              padding: 0;
              color: #0f1013;
              font-size: 13px;
            }
            .markdown-content :global(blockquote) {
              border-left: 4px solid #6172f3;
              padding-left: 16px;
              margin: 16px 0;
              color: #636466;
              font-style: italic;
            }
            .markdown-content :global(a) {
              color: #6172f3;
              text-decoration: none;
              border-bottom: 1px solid transparent;
              transition: border-color 0.2s;
            }
            .markdown-content :global(a:hover) {
              border-bottom-color: #6172f3;
            }
            .markdown-content :global(table) {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 16px;
            }
            .markdown-content :global(th),
            .markdown-content :global(td) {
              padding: 10px 12px;
              border: 1px solid #e7e7e9;
              text-align: left;
            }
            .markdown-content :global(th) {
              background-color: #f8f9fa;
              font-weight: 600;
              color: #0f1013;
            }
            .markdown-content :global(td) {
              color: #636466;
            }
            .markdown-content :global(hr) {
              border: none;
              border-top: 1px solid #e7e7e9;
              margin: 24px 0;
            }
          `}</style>
        </div>
      );
    }

    // JSON formats (fallback)
    if (content.formats.json || content.data) {
      const jsonData = content.formats.json || content.data;

      // If JSON contains just a string content, render as markdown
      if (jsonData && typeof jsonData === 'object' && typeof jsonData.content === 'string') {
        return (
          <div
            className="markdown-content"
            style={{
              width: '100%',
              height: '100%',
              overflow: 'auto',
              backgroundColor: '#ffffff',
              border: '1px solid #e7e7e9',
              borderRadius: '8px',
              padding: '24px',
              fontFamily: 'Inter, sans-serif',
              fontSize: '14px',
              lineHeight: '1.6',
              color: '#0f1013',
            }}
          >
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{jsonData.content}</ReactMarkdown>
            <style jsx>{`
              .markdown-content :global(h1) {
                font-size: 28px;
                font-weight: 600;
                margin-bottom: 16px;
                margin-top: 24px;
                color: #0f1013;
                border-bottom: 2px solid #e7e7e9;
                padding-bottom: 8px;
              }
              .markdown-content :global(h2) {
                font-size: 22px;
                font-weight: 600;
                margin-bottom: 12px;
                margin-top: 20px;
                color: #0f1013;
              }
              .markdown-content :global(h3) {
                font-size: 18px;
                font-weight: 600;
                margin-bottom: 10px;
                margin-top: 16px;
                color: #0f1013;
              }
              .markdown-content :global(h4) {
                font-size: 16px;
                font-weight: 600;
                margin-bottom: 8px;
                margin-top: 14px;
                color: #0f1013;
              }
              .markdown-content :global(p) {
                margin-bottom: 12px;
                color: #636466;
                line-height: 1.7;
              }
              .markdown-content :global(ul),
              .markdown-content :global(ol) {
                margin-bottom: 16px;
                padding-left: 28px;
                color: #636466;
              }
              .markdown-content :global(li) {
                margin-bottom: 8px;
                line-height: 1.6;
              }
              .markdown-content :global(strong) {
                font-weight: 600;
                color: #0f1013;
              }
              .markdown-content :global(em) {
                font-style: italic;
                color: #636466;
              }
              .markdown-content :global(code) {
                background-color: #f8f9fa;
                padding: 2px 6px;
                border-radius: 4px;
                font-family: 'SF Mono', Monaco, Consolas, monospace;
                font-size: 13px;
                color: #6172f3;
              }
              .markdown-content :global(pre) {
                background-color: #f8f9fa;
                padding: 16px;
                border-radius: 8px;
                overflow-x: auto;
                margin-bottom: 16px;
              }
              .markdown-content :global(pre code) {
                background-color: transparent;
                padding: 0;
                color: #0f1013;
                font-size: 13px;
              }
              .markdown-content :global(blockquote) {
                border-left: 4px solid #6172f3;
                padding-left: 16px;
                margin: 16px 0;
                color: #636466;
                font-style: italic;
              }
              .markdown-content :global(a) {
                color: #6172f3;
                text-decoration: none;
                border-bottom: 1px solid transparent;
                transition: border-color 0.2s;
              }
              .markdown-content :global(a:hover) {
                border-bottom-color: #6172f3;
              }
              .markdown-content :global(table) {
                width: 100%;
                border-collapse: collapse;
                margin-bottom: 16px;
              }
              .markdown-content :global(th),
              .markdown-content :global(td) {
                padding: 10px 12px;
                border: 1px solid #e7e7e9;
                text-align: left;
              }
              .markdown-content :global(th) {
                background-color: #f8f9fa;
                font-weight: 600;
                color: #0f1013;
              }
              .markdown-content :global(td) {
                color: #636466;
              }
              .markdown-content :global(hr) {
                border: none;
                border-top: 1px solid #e7e7e9;
                margin: 24px 0;
              }
            `}</style>
          </div>
        );
      }

      // Otherwise, show as JSON
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            overflow: 'auto',
            backgroundColor: '#f9fafb',
            border: '1px solid #e7e7e9',
            borderRadius: '8px',
            padding: '16px',
          }}
        >
          <pre
            style={{
              fontFamily: 'Monaco, monospace',
              fontSize: '12px',
              color: '#0f1013',
              margin: 0,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {JSON.stringify(jsonData, null, 2)}
          </pre>
        </div>
      );
    }

    return (
      <div style={{ padding: '40px', textAlign: 'center', color: '#939395' }}>
        <FileText size={48} style={{ margin: '0 auto 16px', opacity: 0.5 }} />
        <p style={{ fontSize: '14px', margin: 0 }}>No preview available for this deliverable type.</p>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <div
        style={{
          padding: '20px 24px',
          borderBottom: '1px solid #e7e7e9',
          backgroundColor: '#ffffff',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                backgroundColor: `${getTypeColor(deliverable.type)}15`,
                color: getTypeColor(deliverable.type),
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {getTypeIcon(deliverable.type)}
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0 }}>
                {deliverable.title}
              </h2>
              <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: '2px 0 0 0' }}>
                {deliverable.type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {(() => {
              const formats = getExportFormats();

              // Debug log for wireframes
              if (process.env.NODE_ENV === 'development' && deliverable.type?.toLowerCase() === 'wireframe') {
                console.log('🔍 Wireframe export formats in render:', {
                  type: deliverable.type,
                  formats,
                  displayFormats: deliverable.display?.exportFormats,
                });
              }

              return formats.map((format) => (
                <button
                  key={format}
                  onClick={() => handleExport(format)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '6px',
                    border: '1px solid #e7e7e9',
                    backgroundColor: '#ffffff',
                    color: '#0f1013',
                    fontSize: '13px',
                    fontWeight: 500,
                    fontFamily: 'Inter, sans-serif',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#f8f9ff';
                    e.currentTarget.style.borderColor = '#6172f3';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = '#ffffff';
                    e.currentTarget.style.borderColor = '#e7e7e9';
                  }}
                >
                  <Download size={14} />
                  {format === 'jpeg' ? 'JPEG' : format.toUpperCase()}
                </button>
              ));
            })()}

            {/* DEBUG LOGGING */}
            {console.log('🔍 DEBUG DELIVERABLE:', {
              id: deliverable.id,
              metadata: (deliverable.content as any)?.metadata,
              rootUrl: (deliverable as any).deploymentUrl,
              hasUrl: !!((deliverable.content as any)?.metadata?.deploymentUrl || (deliverable as any).deploymentUrl)
            })}

            {/* ✅ Live Deployment Link - Checks both metadata and root object */}
            {((deliverable.content as any)?.metadata?.deploymentUrl || (deliverable as any).deploymentUrl) && (
              <a
                href={deliverable.content.metadata?.deploymentUrl || (deliverable as any).deploymentUrl}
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

            {/* Copy for Figma - Only for wireframes, UI designs, flowcharts */}
            {(deliverable.type === 'wireframe' || deliverable.type === 'ui_design' || deliverable.type === 'flowchart' || deliverable.type === 'user_flow') && deliverable.content?.formats?.svg && (
              <button
                onClick={() => {
                  let svgContent = deliverable.content?.formats?.svg || '';
                  // Decode base64 if needed
                  if (svgContent.startsWith('data:image/svg+xml;base64,')) {
                    try {
                      const base64Data = svgContent.split(',')[1];
                      svgContent = atob(base64Data);
                    } catch (e) {
                      console.error('Failed to decode SVG:', e);
                    }
                  }
                  navigator.clipboard.writeText(svgContent).then(() => {
                    toast.success('Copied! Paste into Figma (Cmd/Ctrl+V)');
                  }).catch(() => {
                    toast.error('Failed to copy to clipboard');
                  });
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '6px',
                  border: '1px solid #6172f3',
                  backgroundColor: '#f8f9ff',
                  color: '#6172f3',
                  fontSize: '13px',
                  fontWeight: 500,
                  fontFamily: 'Inter, sans-serif',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#6172f3';
                  e.currentTarget.style.color = '#ffffff';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#f8f9ff';
                  e.currentTarget.style.color = '#6172f3';
                }}
              >
                <Copy size={14} />
                Copy for Figma
              </button>
            )}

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

        {deliverable.description && (
          <p style={{ fontSize: '14px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: '8px 0 0 0' }}>
            {/* Clean markdown formatting from description */}
            {deliverable.description
              .replace(/\*\*/g, '')
              .replace(/\*/g, '')
              .replace(/#{1,6}\s/g, '')
              .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1')
              .replace(/`/g, '')
              .replace(/\n+/g, ' ')
              .trim()}
          </p>
        )}

        {/* Metadata */}
        <div style={{ display: 'flex', gap: '16px', marginTop: '12px', fontSize: '12px', color: '#939395' }}>
          {deliverable.content.metadata.dataSource && (
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                backgroundColor: deliverable.content.metadata.dataSource === 'real' ? '#10b981' : '#6172f3'
              }} />
              {deliverable.content.metadata.dataSource === 'real' ? 'Real Data' : 'AI Generated'}
            </span>
          )}
          {deliverable.content.metadata.confidence && (
            <span>Confidence: {(deliverable.content.metadata.confidence * 100).toFixed(0)}%</span>
          )}
          {deliverable.viewCount > 0 && <span>{deliverable.viewCount} views</span>}
        </div>

        {/* ✅ NEW: Agent Analysis Section */}
        {deliverable.analysis && (
          <div style={{
            marginTop: '24px',
            padding: '20px',
            backgroundColor: '#f8f9fa',
            borderRadius: '12px',
            border: '1px solid #e7e7e9',
          }}>
            {/* Executive Summary */}
            <div style={{ marginBottom: '20px' }}>
              <h3 style={{
                fontSize: '16px',
                fontWeight: 600,
                color: '#0f1013',
                marginBottom: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <span style={{
                  fontSize: '20px',
                }}>💡</span>
                Agent's Summary
              </h3>
              <p style={{
                fontSize: '14px',
                color: '#636466',
                lineHeight: '1.6',
                fontStyle: 'italic',
              }}>
                {deliverable.analysis.executiveSummary}
              </p>
            </div>

            {/* Two Column Layout for Findings & Insights */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '16px',
              marginBottom: '20px',
            }}>
              {/* Key Findings */}
              {deliverable.analysis.keyFindings && deliverable.analysis.keyFindings.length > 0 && (
                <div>
                  <h4 style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    color: '#0f1013',
                    marginBottom: '8px',
                  }}>
                    🔍 Key Findings
                  </h4>
                  <ul style={{
                    margin: 0,
                    paddingLeft: '20px',
                    fontSize: '13px',
                    color: '#636466',
                    lineHeight: '1.6',
                  }}>
                    {deliverable.analysis.keyFindings.map((finding, idx) => (
                      <li key={idx} style={{ marginBottom: '6px' }}>{finding}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Insights */}
              {deliverable.analysis.insights && deliverable.analysis.insights.length > 0 && (
                <div>
                  <h4 style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    color: '#0f1013',
                    marginBottom: '8px',
                  }}>
                    💭 Insights
                  </h4>
                  <ul style={{
                    margin: 0,
                    paddingLeft: '20px',
                    fontSize: '13px',
                    color: '#636466',
                    lineHeight: '1.6',
                  }}>
                    {deliverable.analysis.insights.map((insight, idx) => (
                      <li key={idx} style={{ marginBottom: '6px' }}>{insight}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Recommendations */}
            {deliverable.analysis.recommendations && deliverable.analysis.recommendations.length > 0 && (
              <div style={{ marginBottom: '16px' }}>
                <h4 style={{
                  fontSize: '14px',
                  fontWeight: 600,
                  color: '#0f1013',
                  marginBottom: '8px',
                }}>
                  ✅ Recommendations
                </h4>
                <ul style={{
                  margin: 0,
                  paddingLeft: '20px',
                  fontSize: '13px',
                  color: '#636466',
                  lineHeight: '1.6',
                }}>
                  {deliverable.analysis.recommendations.map((rec, idx) => (
                    <li key={idx} style={{ marginBottom: '6px' }}>{rec}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Next Steps */}
            {deliverable.analysis.nextSteps && deliverable.analysis.nextSteps.length > 0 && (
              <div style={{ marginBottom: '16px' }}>
                <h4 style={{
                  fontSize: '14px',
                  fontWeight: 600,
                  color: '#0f1013',
                  marginBottom: '8px',
                }}>
                  🎯 Next Steps
                </h4>
                <ul style={{
                  margin: 0,
                  paddingLeft: '20px',
                  fontSize: '13px',
                  color: '#636466',
                  lineHeight: '1.6',
                }}>
                  {deliverable.analysis.nextSteps.map((step, idx) => (
                    <li key={idx} style={{ marginBottom: '6px' }}>{step}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Agent Notes (if any) */}
            {deliverable.analysis.agentNotes && (
              <div style={{
                marginTop: '16px',
                padding: '12px',
                backgroundColor: '#ffffff',
                borderRadius: '8px',
                borderLeft: '3px solid #6172f3',
              }}>
                <p style={{
                  fontSize: '13px',
                  color: '#636466',
                  margin: 0,
                  fontStyle: 'italic',
                }}>
                  <strong style={{ color: '#0f1013' }}>Agent's Note:</strong> {deliverable.analysis.agentNotes}
                </p>
              </div>
            )}
          </div>
        )}

        {/* ✅ NEW: AI Reasoning Breakdown (Lead SE Observability) */}
        {(deliverable as any).reasoning && (
          <div style={{
            marginTop: '16px',
            padding: '16px 20px',
            backgroundColor: '#faf5ff',
            borderRadius: '12px',
            border: '1px solid #e9d5ff',
          }}>
            <h3 style={{
              fontSize: '14px',
              fontWeight: 600,
              color: '#7c3aed',
              marginBottom: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}>
              <span style={{ fontSize: '16px' }}>🧠</span>
              AI Reasoning Breakdown
            </h3>

            {/* Approach */}
            {(deliverable as any).reasoning.approach && (
              <div style={{ marginBottom: '12px' }}>
                <h4 style={{ fontSize: '12px', fontWeight: 600, color: '#6b21a8', marginBottom: '4px' }}>
                  Approach
                </h4>
                <p style={{ fontSize: '13px', color: '#581c87', margin: 0, lineHeight: 1.5 }}>
                  {(deliverable as any).reasoning.approach}
                </p>
              </div>
            )}

            {/* Key Decisions */}
            {(deliverable as any).reasoning.decisions?.length > 0 && (
              <div style={{ marginBottom: '12px' }}>
                <h4 style={{ fontSize: '12px', fontWeight: 600, color: '#6b21a8', marginBottom: '4px' }}>
                  Key Decisions
                </h4>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', color: '#581c87', lineHeight: 1.5 }}>
                  {(deliverable as any).reasoning.decisions.map((d: string, i: number) => (
                    <li key={i} style={{ marginBottom: '4px' }}>{d}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Alternatives Considered */}
            {(deliverable as any).reasoning.alternatives?.length > 0 && (
              <div style={{ marginBottom: '12px' }}>
                <h4 style={{ fontSize: '12px', fontWeight: 600, color: '#6b21a8', marginBottom: '4px' }}>
                  Alternatives Considered
                </h4>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', color: '#581c87', opacity: 0.8, lineHeight: 1.5 }}>
                  {(deliverable as any).reasoning.alternatives.map((a: string, i: number) => (
                    <li key={i} style={{ marginBottom: '4px' }}>{a}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Confidence & Tools */}
            <div style={{ display: 'flex', gap: '16px', marginTop: '12px', fontSize: '12px', color: '#7c3aed' }}>
              {(deliverable as any).reasoning.confidence !== undefined && (
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    backgroundColor: (deliverable as any).reasoning.confidence >= 80 ? '#10b981' : (deliverable as any).reasoning.confidence >= 50 ? '#f59e0b' : '#ef4444'
                  }} />
                  Confidence: {(deliverable as any).reasoning.confidence}%
                </span>
              )}
              {(deliverable as any).reasoning.toolsUsed?.length > 0 && (
                <span>Tools: {(deliverable as any).reasoning.toolsUsed.join(', ')}</span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Quality Suggestion Banner (Phase 5) */}
      {deliverable.qualityScore != null && deliverable.qualityScore < 60 && !qualityBannerDismissed && (
        <div style={{
          padding: '12px 24px',
          backgroundColor: '#FFFBEB',
          borderBottom: '1px solid #FDE68A',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '12px',
        }}>
          <AlertTriangle size={18} style={{ color: '#D97706', marginTop: '2px', flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            {deliverable.qualityScore < 50 ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '0 0 4px 0' }}>
                <p style={{ margin: 0, fontSize: '13px', fontWeight: 600, color: '#92400E' }}>
                  This deliverable scored {deliverable.qualityScore}/100.
                </p>
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: '4px',
                  padding: '2px 8px', fontSize: '11px', fontWeight: 600,
                  background: '#D1FAE5', color: '#065F46', borderRadius: '9999px',
                }}>
                  Credits refunded — regenerate for free
                </span>
              </div>
            ) : (
              <p style={{ margin: '0 0 4px 0', fontSize: '13px', fontWeight: 600, color: '#92400E' }}>
                This deliverable scored {deliverable.qualityScore}/100. Consider regenerating with feedback.
              </p>
            )}
            {deliverable.reviewFeedback?.improvements && deliverable.reviewFeedback.improvements.length > 0 && (
              <ul style={{ margin: '4px 0 8px 0', paddingLeft: '16px', fontSize: '12px', color: '#B45309' }}>
                {deliverable.reviewFeedback.improvements.slice(0, 2).map((imp, idx) => (
                  <li key={idx}>{imp}</li>
                ))}
              </ul>
            )}
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              {!showRegenerateInput ? (
                <button
                  onClick={() => setShowRegenerateInput(true)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '6px',
                    padding: '6px 12px', fontSize: '12px', fontWeight: 600,
                    background: deliverable.qualityScore != null && deliverable.qualityScore < 50 ? '#10B981' : '#F59E0B',
                    color: '#ffffff', border: 'none',
                    borderRadius: '6px', cursor: 'pointer',
                  }}
                >
                  <RefreshCw size={12} />
                  {deliverable.qualityScore != null && deliverable.qualityScore < 50 ? 'Regenerate for Free' : 'Regenerate'}
                </button>
              ) : (
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flex: 1 }}>
                  <input
                    type="text"
                    placeholder="What should be improved?"
                    value={regenerateFeedback}
                    onChange={(e) => setRegenerateFeedback(e.target.value)}
                    style={{
                      flex: 1, padding: '6px 10px', fontSize: '12px',
                      border: '1px solid #FDE68A', borderRadius: '6px',
                      outline: 'none', background: '#ffffff',
                    }}
                  />
                  <button
                    onClick={handleRegenerate}
                    disabled={regenerating}
                    style={{
                      padding: '6px 12px', fontSize: '12px', fontWeight: 600,
                      background: regenerating ? '#D1D5DB' : '#F59E0B',
                      color: '#ffffff', border: 'none', borderRadius: '6px',
                      cursor: regenerating ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {regenerating ? 'Regenerating...' : 'Go'}
                  </button>
                </div>
              )}
              <button
                onClick={() => setQualityBannerDismissed(true)}
                style={{
                  padding: '4px 8px', fontSize: '11px', color: '#92400E',
                  background: 'transparent', border: '1px solid #FDE68A',
                  borderRadius: '4px', cursor: 'pointer',
                }}
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Content */}
      <div
        style={{
          flex: 1,
          padding: '24px',
          overflow: 'auto',
          backgroundColor: '#f8f9fa',
        }}
      >
        {renderContent()}
      </div>

      {/* Feedback Bar (Phase 4) */}
      <div style={{
        borderTop: '1px solid #e7e7e9',
        padding: '12px 24px',
        backgroundColor: '#f9fafb',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
      }}>
        {feedbackSubmitted ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#636466' }}>
            <span style={{ color: '#10b981' }}>&#x2713;</span>
            Thanks for your feedback
            <button
              onClick={() => { setFeedbackSubmitted(false); setFeedbackRating(null); setShowFeedbackInput(false); }}
              style={{
                fontSize: '12px', color: '#6172f3', background: 'none',
                border: 'none', cursor: 'pointer', textDecoration: 'underline',
              }}
            >
              Edit
            </button>
          </div>
        ) : !showFeedbackInput ? (
          <>
            <span style={{ fontSize: '13px', color: '#636466', fontWeight: 500 }}>Was this helpful?</span>
            <button
              onClick={() => handleFeedback('positive')}
              style={{
                display: 'flex', alignItems: 'center', gap: '4px',
                padding: '6px 12px', fontSize: '13px', fontWeight: 500,
                background: '#ffffff', border: '1px solid #e7e7e9',
                borderRadius: '6px', cursor: 'pointer', color: '#636466',
                transition: 'all 0.15s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#10b981'; e.currentTarget.style.color = '#10b981'; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#e7e7e9'; e.currentTarget.style.color = '#636466'; }}
            >
              <ThumbsUp size={14} /> Yes
            </button>
            <button
              onClick={() => handleFeedback('negative')}
              style={{
                display: 'flex', alignItems: 'center', gap: '4px',
                padding: '6px 12px', fontSize: '13px', fontWeight: 500,
                background: '#ffffff', border: '1px solid #e7e7e9',
                borderRadius: '6px', cursor: 'pointer', color: '#636466',
                transition: 'all 0.15s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#ef4444'; e.currentTarget.style.color = '#ef4444'; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#e7e7e9'; e.currentTarget.style.color = '#636466'; }}
            >
              <ThumbsDown size={14} /> No
            </button>
          </>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
            <span style={{
              fontSize: '13px', fontWeight: 500,
              color: feedbackRating === 'positive' ? '#10b981' : '#ef4444',
            }}>
              {feedbackRating === 'positive' ? <ThumbsUp size={14} /> : <ThumbsDown size={14} />}
            </span>
            <input
              type="text"
              placeholder="Any additional feedback? (optional)"
              value={feedbackComment}
              onChange={(e) => setFeedbackComment(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') submitFeedback(); }}
              style={{
                flex: 1, padding: '6px 12px', fontSize: '13px',
                border: '1px solid #e7e7e9', borderRadius: '6px',
                outline: 'none', background: '#ffffff',
              }}
              autoFocus
            />
            <button
              onClick={submitFeedback}
              disabled={feedbackSubmitting}
              style={{
                padding: '6px 14px', fontSize: '13px', fontWeight: 600,
                background: feedbackSubmitting ? '#D1D5DB' : '#6172f3',
                color: '#ffffff', border: 'none', borderRadius: '6px',
                cursor: feedbackSubmitting ? 'not-allowed' : 'pointer',
              }}
            >
              {feedbackSubmitting ? 'Sending...' : 'Submit'}
            </button>
            <button
              onClick={() => { setShowFeedbackInput(false); setFeedbackRating(null); }}
              style={{
                padding: '6px 10px', fontSize: '12px', color: '#636466',
                background: 'transparent', border: '1px solid #e7e7e9',
                borderRadius: '6px', cursor: 'pointer',
              }}
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
