'use client';

import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { TaskDeliveryPackage, ReportLayout, Artifact, DynamicSection, DynamicSectionItem } from '@/types/deliveryPackage';
import { DevicePreview, detectDeviceType } from '@/components/ui/DevicePreview';
import { SvgViewer } from '@/components/viewers/SvgViewer';
import { WireframeCarousel } from '@/components/reports/WireframeCarousel';
import { DeploymentBanner } from '@/components/reports/DeploymentBanner';
import {
  FileText,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Quote,
  Activity,
  Users,
  CheckCircle,
  Lightbulb,
  Target,
  ArrowRight,
  TrendingUp,
  Shield,
  Search,
  Layout,
  MessageSquare,
  Map,
  ClipboardList,
  // Globe moved to DeploymentBanner component
} from 'lucide-react';

// ✅ ICON MAP HELPER
const getIconByName = (name?: string) => {
  const iconMap: Record<string, any> = {
    'file-text': FileText,
    'check-circle': CheckCircle,
    'lightbulb': Lightbulb,
    'target': Target,
    'arrow-right': ArrowRight,
    'quote': Quote,
    'users': Users,
    'activity': Activity,
    'trending-up': TrendingUp,
    'shield': Shield,
    'search': Search,
    'layout': Layout,
    'message-square': MessageSquare,
    'map': Map,
    'clipboard-list': ClipboardList
  };
  return iconMap[name || ''] || FileText;
};

/**
 * 🧹 Clean agent chain-of-thought and tool code from content
 * Strips patterns like "Okay, I understand...", "tool_code", "Let me..."
 * that shouldn't appear in user-facing deliverables
 */
const cleanAgentThinking = (text: string): string => {
  if (!text || typeof text !== 'string') return text;

  // Patterns that indicate agent thinking/reasoning (not final output)
  const thinkingPatterns = [
    // Common thinking prefixes
    /^Okay,?\s*I\s*(understand|need|will|should|'ll|have to)[^.!]*[.!]\s*/gi,
    /^Great!?\s*[^.!]*[.!]\s*/gi,
    /^(Let me|I'll|I will|I should|I need to)[^.!]*[.!]\s*/gi,
    /^(First|Now|Next),?\s*(I|let me|we)[^.!]*[.!]\s*/gi,
    /^(Alright|Sure|Perfect|Got it)[^.!]*[.!]\s*/gi,

    // Tool code blocks (Gemini function calling syntax)
    /tool_code[\s\S]*?(?=\n\n|$)/gi,
    /```tool_code[\s\S]*?```/gi,
    /\b\w+\.(search|call|invoke|execute)\([^)]*\)/g,

    // Thinking out loud
    /^I think[^.!]*[.!]\s*/gi,
    /^(Looking at|Analyzing|Reviewing)[^.!]*[.!]\s*/gi,

    // Multi-line thinking blocks at start
    /^[\s\S]{0,100}Let's get started!?\s*/gi,
  ];

  let cleaned = text;

  // Apply each pattern (iterate to catch nested patterns)
  for (let i = 0; i < 3; i++) {
    for (const pattern of thinkingPatterns) {
      cleaned = cleaned.replace(pattern, '');
    }
  }

  return cleaned.trim();
};

/**
 * 🧹 Sanitize recommendation text to remove markdown artifacts
 * Cleans patterns like ". **Title** (Critical)" → "Title (Critical)"
 */
const sanitizeRecommendation = (text: string): string => {
  if (!text || typeof text !== 'string') return '';
  // First clean agent thinking, then format artifacts
  let cleaned = cleanAgentThinking(text);
  return cleaned
    .replace(/^[\s\.\-\*\d\#\)]+\s*/g, '')  // Remove leading dots, numbers, hashes, asterisks
    .replace(/\*\*/g, '')                     // Remove markdown bold **
    .replace(/\*/g, '')                       // Remove single asterisks
    .replace(/^\s*:\s*/g, '')                 // Remove leading colons
    .trim();
};

interface GenericReportViewProps {
  package: TaskDeliveryPackage;
  layout?: ReportLayout | null;
}

/**
 * GenericReportView - Content only, no header
 * Header is handled by parent page (/research/[id]/page.tsx)
 */
export function GenericReportView({ package: pkg }: GenericReportViewProps) {
  // ✅ FIX: Start with all artifacts collapsed to avoid duplicate content display
  // The summary already shows key information, users can expand if they want full details
  const [expandedArtifacts, setExpandedArtifacts] = useState<Set<string>>(new Set());

  const toggleArtifact = (id: string) => {
    setExpandedArtifacts(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // 🎯 Convert artifact type to professional human-readable label
  const getTypeLabel = (type: string): string => {
    const labels: Record<string, string> = {
      // Database & Development
      'erd': 'Database Schema',
      'database_schema': 'Database Schema',
      'flowchart': 'Process Flow',
      'code_component': 'Code Component',

      // Design
      'wireframe': 'Wireframe',
      'ui_design': 'UI Design',
      'user_flow': 'User Flow',

      // Research
      'user_interview': 'Interview',
      'survey': 'Survey',
      'survey_results': 'Survey Results',
      'journey_map': 'Journey Map',
      'persona': 'Persona',
      'heuristic_evaluation': 'UX Audit',
      'web_research': 'Web Research',

      // Strategy & Analysis
      'competitor_analysis': 'Competitor Analysis',
      'swot_analysis': 'SWOT Analysis',
      'business_model_canvas': 'Business Model',
      'data_visualization': 'Data Visualization',
      'chart': 'Chart',
      'comparison_matrix': 'Comparison Matrix',

      // Architecture
      'information_architecture': 'Information Architecture',
      'site_map': 'Site Map',
      'mind_map': 'Mind Map',

      // Documents
      'professional_document': 'Document',
      'meeting_notes': 'Meeting Notes',

      // Presentations
      'slide_deck': 'Presentation',
      'pitch_deck': 'Pitch Deck',

      // Fallback
      'other': 'Document',
    };
    return labels[type] || type.replace(/_/g, ' ');
  };

  // ✅ NEW: Open document in full view
  const openDocumentFullscreen = (title: string, html: string) => {
    const fullscreenWindow = window.open('', '_blank');
    if (!fullscreenWindow) return;

    fullscreenWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>${title} - Full View</title>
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
          .content-wrapper {
            position: absolute;
            top: 56px;
            left: 0;
            right: 0;
            bottom: 0;
            overflow-y: auto;
            overflow-x: hidden;
            padding: 40px 24px;
          }
          .document-container {
            width: 100%;
            max-width: 900px;
            margin: 0 auto;
            background: #ffffff;
            padding: 60px;
            border: 1px solid #E5E7EB;
            border-radius: 12px;
            box-shadow: 0 4px 24px rgba(0,0,0,0.06);
            height: auto;
            min-height: min-content;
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
          <h1>📄 ${title}</h1>
          <span class="header-info">Full Document View • Press Escape to close</span>
        </div>
        <div class="content-wrapper">
          <div class="document-container">
            ${html}
          </div>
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
  };

  // Render artifact content - clean, no nested headers
  const renderArtifactContent = (artifact: Artifact) => {
    const content = artifact.content || {};
    const artType = artifact.type as string;
    const isVisualArtifact = artType === 'wireframe' || artType === 'ui_design' || artType === 'user_flow' || artType === 'flowchart';

    // 🔧 FIX: Smart SVG detection - check multiple possible locations
    let svgContent: string | null = null;

    // 1. Check standard location: content.svg
    if (content.svg && typeof content.svg === 'string' && content.svg.trim()) {
      svgContent = content.svg;
    }
    // 2. Check if SVG is in markdown field (common for ERD tools)
    else if (content.markdown && typeof content.markdown === 'string' &&
      (content.markdown.includes('<svg') || content.markdown.includes('<?xml'))) {
      svgContent = content.markdown;
    }
    // 3. Check if content itself is an SVG string
    else if (typeof content === 'string' && (content.includes('<svg') || content.includes('<?xml'))) {
      svgContent = content;
    }
    // 4. Check nested formats.svg
    else if (content.formats?.svg && typeof content.formats.svg === 'string') {
      svgContent = content.formats.svg;
    }
    // 5. 🆕 Check content.data for SVG (ERD tool stores here)
    else if (typeof content.data === 'string' && (content.data.includes('<svg') || content.data.includes('<?xml'))) {
      svgContent = content.data;
    }

    // Render SVG if found - using shared SvgViewer component
    if (svgContent) {
      const svgElement = (
        <SvgViewer
          svgContent={svgContent}
          title={artifact.title || 'Diagram'}
          showFullscreenButton={true}
        />
      );

      // Wrap wireframe/ui_design in device preview
      if (isVisualArtifact) {
        const deviceType = detectDeviceType(
          pkg.productType,
          undefined,
          artifact.content?.data?.deviceType
        );
        return (
          <DevicePreview deviceType={deviceType} title={artifact.title}>
            {svgElement}
          </DevicePreview>
        );
      }

      return svgElement;
    }

    // Pull out other formats after SVG check
    // 🔧 FIX: Check nested formats as well
    const html = content.html || content.formats?.html;
    const markdown = content.markdown || content.formats?.markdown;


    // HTML content - render directly without iframe when possible
    if (html && html.trim()) {
      // Check if it's complex HTML or needs specific styling (like surveys)
      const isComplexHtml = html.includes('<style>') ||
        html.includes('<!DOCTYPE') ||
        html.includes('<html') ||
        html.includes('deliverable-survey');

      // 🔥 CSS overrides to fix common issues: duplicates, spacing, etc.
      const cssOverrides = `
        <style>
          /* Hide duplicate header (title + meta shown separately) */
          .doc-header { display: none !important; }
          
          /* 🔥 FIX: Hide the FIRST summary block (div with h2 Executive Summary + p) */
          /* This is shown outside iframe, so hide duplicate inside */
          .professional-document > div[style*="margin-bottom"]:first-of-type:has(h2) {
            display: none !important;
          }
          
          /* Fallback for browsers without :has() - hide first h2 + p in document */
          .professional-document > div:first-of-type > h2:first-child,
          .professional-document > div:first-of-type > h2:first-child + p {
            display: none !important;
          }
          
          /* 🔥 FIX: Hide duplicate Executive Summary in content-section */
          .content-section > h2:first-child,
          .content-section > h3:first-child {
            display: none !important;
          }
          .content-section > h2:first-child + p,
          .content-section > h3:first-child + p {
            display: none !important;
          }
          
          /* 🔥 FIX: Reduce excessive spacing (32px -> 16-20px) */
          .professional-document { padding: 16px !important; }
          .professional-document .meta-info { margin-bottom: 16px !important; }
          .professional-document h2 { margin-top: 16px !important; margin-bottom: 8px !important; font-size: 16px !important; }
          .professional-document h3 { margin-top: 12px !important; margin-bottom: 6px !important; font-size: 15px !important; }
          .professional-document p { margin-bottom: 10px !important; font-size: 14px !important; line-height: 1.6 !important; }
          .professional-document ul, .professional-document ol { margin: 8px 0 !important; }
          .professional-document li { margin-bottom: 4px !important; font-size: 14px !important; }
          .sections-container { margin: 12px 0 !important; }
          .sections-container > div { margin-bottom: 12px !important; }
          div[style*="margin: 32px"] { margin: 12px 0 !important; }
          div[style*="margin-bottom: 32px"] { margin-bottom: 12px !important; }
          div[style*="margin-bottom: 24px"] { margin-bottom: 12px !important; }
          
          /* Survey Styling (Premium) - Refined Spacing */
          .deliverable-survey { 
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; 
            padding: 16px; 
            color: #0F1013;
          }
          
          /* Header */
          .deliverable-survey h1 { 
            font-size: 22px; 
            font-weight: 600; 
            color: #0F1013; 
            margin: 0 0 24px 0; 
            padding-bottom: 16px; 
            border-bottom: 1px solid #E7E7E9;
            letter-spacing: -0.02em;
          }
          
          /* Section Headers */
          .deliverable-survey h2 { 
            font-size: 15px; 
            font-weight: 600; 
            color: #0F1013; 
            margin: 32px 0 16px 0;
            padding: 0;
            background: none;
            border: none;
            text-transform: uppercase;
            letter-spacing: 0.03em;
            display: flex;
            align-items: center;
            gap: 8px;
          }
          
          /* Add accent decoration to H2 */
          .deliverable-survey h2::before {
            content: '';
            display: block;
            width: 4px;
            height: 16px;
            background: #6172F3;
            border-radius: 2px;
          }

          /* Sub-sections */
          .deliverable-survey h3 { 
            font-size: 15px; 
            font-weight: 600; 
            color: #1a1a1a; 
            margin: 24px 0 12px 0; 
          }
          
          /* Body Text */
          .deliverable-survey p { 
            font-size: 14px; 
            line-height: 1.7; 
            color: #4B4C4E; 
            margin-bottom: 16px; 
          }
          
          /* Lists */
          .deliverable-survey ul, .deliverable-survey ol { 
            margin: 16px 0 16px 20px; 
            padding: 0;
          }
          
          .deliverable-survey li { 
            margin-bottom: 8px; 
            color: #4B4C4E; 
            font-size: 14px; 
            line-height: 1.7; 
          }
          
          .deliverable-survey strong { 
            font-weight: 600; 
            color: #0F1013; 
          }
          
          /* Participant Quote Blocks */
          .deliverable-survey blockquote { 
            border-left: 3px solid #6172F3; 
            background: #F8FAFB; 
            padding: 16px 20px; 
            margin: 20px 0; 
            font-style: normal; 
            color: #4B4C4E; 
            border-radius: 0 8px 8px 0;
            font-size: 14px;
            line-height: 1.6;
          }
          
          /* Cards for Persona/Participant */
          .deliverable-survey h3:has(+ p > strong) {
            background: #F8FAFB;
            border: 1px solid #E7E7E9;
            padding: 12px 16px;
            border-radius: 8px 8px 0 0;
            margin-bottom: 0;
            border-bottom: none;
            font-size: 14px;
          }
          
          .deliverable-survey h3:has(+ p > strong) + p {
            background: #FFFFFF;
            border: 1px solid #E7E7E9;
            padding: 16px;
            margin-top: 0;
            border-radius: 0 0 8px 8px;
            font-size: 13px;
          }
          
          /* Data Tables */
          table {
            width: 100%;
            border-collapse: collapse;
            margin: 16px 0;
            background: #ffffff;
            border: 1px solid #E7E7E9;
            border-radius: 8px;
            overflow: hidden;
          }
          th {
            background: #F8FAFB;
            padding: 12px;
            text-align: left;
            font-weight: 600;
            font-size: 13px;
            color: #0F1013;
            border-bottom: 1px solid #E7E7E9;
          }
          td {
            padding: 10px 12px;
            border-bottom: 1px solid #E7E7E9;
            font-size: 13px;
            color: #4B4C4E;
          }
          tr:last-child td { border-bottom: none; }
          
          /* Clean background */
          body { margin: 0; padding: 0; background: #ffffff; }
          html { background: #ffffff; }
        </style>
      `;

      if (isComplexHtml) {
        // ✅ IMPROVED: Check if document has REAL unique content beyond what's in summary
        const hasMethodology = html.includes('Methodology') || html.includes('methodology');
        const hasProjectContext = html.includes('Project Context') || html.includes('project-context');
        const hasActionItems = html.includes('Action Items') || html.includes('action-items');
        const hasConclusion = html.includes('Conclusion') || html.includes('conclusion');
        const hasAppendix = html.includes('Appendix') || html.includes('appendix');

        // Only count REAL unique sections, not generic "has h2 tags"
        const uniqueSections = [
          hasMethodology && 'Methodology',
          hasProjectContext && 'Project Context',
          hasActionItems && 'Action Items',
          hasConclusion && 'Conclusion',
          hasAppendix && 'Appendix',
        ].filter(Boolean);

        // ✅ FIX: If no unique sections, render the full HTML in a safe container instead of returning null
        if (uniqueSections.length === 0) {
          return (
            <div style={{
              width: '100%',
              height: '500px',
              border: '1px solid #e7e7e9',
              borderRadius: '8px',
              overflow: 'hidden'
            }}>
              <iframe
                srcDoc={cssOverrides + html}
                style={{ width: '100%', height: '100%', border: 'none' }}
                title={artifact.title}
              />
            </div>
          );
        }

        return (
          <div style={{
            padding: '24px',
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e7e7e9',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.03)',
            position: 'relative',
            overflow: 'hidden',
          }}>
            {/* IA-Inspired Dot Grid Background */}
            <div style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundImage: 'radial-gradient(#E5E7EB 1.2px, transparent 1.2px)',
              backgroundSize: '24px 24px',
              opacity: 0.4,
              pointerEvents: 'none',
              zIndex: 0
            }} />

            <div style={{ position: 'relative', zIndex: 1 }}>
              <div style={{
                fontSize: '14px',
                fontWeight: 600,
                color: '#0f1013',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ClipboardList size={16} className="text-blue-500" />
                  Additional Analysis
                </div>

                {/* Fullscreen Button */}
                <button
                  onClick={() => openDocumentFullscreen(artifact.title || 'Document', cssOverrides + html)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    background: '#ffffff',
                    border: '1px solid #e7e7e9',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: 600,
                    color: '#636466',
                    cursor: 'pointer',
                    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    const btn = e.currentTarget;
                    btn.style.background = '#f9fafb';
                    btn.style.borderColor = '#d1d5db';
                  }}
                  onMouseLeave={(e) => {
                    const btn = e.currentTarget;
                    btn.style.background = '#ffffff';
                    btn.style.borderColor = '#e7e7e9';
                  }}
                >
                  <ExternalLink size={12} />
                  View Full Size
                </button>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '20px' }}>
                {uniqueSections.map((section, i) => (
                  <span key={i} style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    padding: '4px 10px',
                    backgroundColor: '#e0eaff',
                    borderRadius: '6px',
                    color: '#6172f3',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em'
                  }}>
                    {section}
                  </span>
                ))}
              </div>

              <div style={{
                borderRadius: '8px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff',
                overflow: 'hidden',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)'
              }}>
                <iframe
                  srcDoc={cssOverrides + html}
                  style={{ width: '100%', height: '400px', border: 'none' }}
                  title={artifact.title}
                />
              </div>
            </div>
          </div>
        );
      }

      return (
        <div
          style={{
            fontSize: '14px',
            lineHeight: 1.7,
            color: '#636466',
          }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }

    // Markdown content
    if (markdown && markdown.trim()) {
      return (
        <div style={{ fontSize: '14px', lineHeight: 1.7, color: '#636466' }}>
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              p: ({ children }) => <p style={{ marginBottom: '12px' }}>{children}</p>,
              h1: ({ children }) => <h1 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '12px', color: '#0f1013' }}>{children}</h1>,
              h2: ({ children }) => <h2 style={{ fontSize: '17px', fontWeight: 600, marginBottom: '10px', marginTop: '20px', color: '#0f1013' }}>{children}</h2>,
              h3: ({ children }) => <h3 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '8px', marginTop: '16px', color: '#0f1013' }}>{children}</h3>,
              ul: ({ children }) => <ul style={{ marginLeft: '20px', marginBottom: '12px' }}>{children}</ul>,
              ol: ({ children }) => <ol style={{ marginLeft: '20px', marginBottom: '12px' }}>{children}</ol>,
              li: ({ children }) => <li style={{ marginBottom: '6px' }}>{children}</li>,
              strong: ({ children }) => <strong style={{ fontWeight: 600, color: '#0f1013' }}>{children}</strong>,
            }}
          >
            {markdown}
          </ReactMarkdown>
        </div>
      );
    }

    // 🆕 Check for markdown content in content.data (web_research stores here)
    if (typeof content.data === 'string' && content.data.trim() && !content.data.startsWith('<')) {
      return (
        <div style={{ fontSize: '14px', lineHeight: 1.7, color: '#636466' }}>
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              p: ({ children }) => <p style={{ marginBottom: '12px' }}>{children}</p>,
              h1: ({ children }) => <h4 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px', color: '#1a1a1a' }}>{children}</h4>,
              h2: ({ children }) => <h4 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '10px', color: '#1a1a1a' }}>{children}</h4>,
              h3: ({ children }) => <h5 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '8px', color: '#1a1a1a' }}>{children}</h5>,
              ul: ({ children }) => <ul style={{ paddingLeft: '24px', marginBottom: '12px', listStyleType: 'disc' }}>{children}</ul>,
              ol: ({ children }) => <ol style={{ paddingLeft: '24px', marginBottom: '12px' }}>{children}</ol>,
              li: ({ children }) => <li style={{ marginBottom: '4px' }}>{children}</li>,
              strong: ({ children }) => <strong style={{ fontWeight: 600, color: '#1a1a1a' }}>{children}</strong>,
            }}
          >
            {content.data}
          </ReactMarkdown>
        </div>
      );
    }

    // 🆕 FIX: Handle professional_document with sections array (User Flow Diagrams)
    if (content.sections && Array.isArray(content.sections) && content.sections.length > 0) {
      return (
        <div style={{ fontSize: '14px', lineHeight: 1.7, color: '#636466' }}>
          {content.sections.map((section: any, idx: number) => (
            <div key={idx} style={{ marginBottom: '20px' }}>
              {section.title && (
                <h4 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '10px', color: '#1a1a1a' }}>
                  {section.title}
                </h4>
              )}
              {section.content && (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{section.content}</ReactMarkdown>
              )}
              {section.steps && Array.isArray(section.steps) && (
                <ol style={{ paddingLeft: '24px', marginTop: '8px' }}>
                  {section.steps.map((step: any, stepIdx: number) => (
                    <li key={stepIdx} style={{ marginBottom: '6px' }}>
                      {typeof step === 'string' ? step : step.description || step.title || JSON.stringify(step)}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ))}
        </div>
      );
    }

    // 🆕 FIX: Handle userFlows array 
    if (content.userFlows && Array.isArray(content.userFlows) && content.userFlows.length > 0) {
      return (
        <div style={{ fontSize: '14px', lineHeight: 1.7, color: '#636466' }}>
          {content.userFlows.map((flow: any, idx: number) => (
            <div key={idx} style={{ marginBottom: '20px', padding: '16px', backgroundColor: '#f8f9fa', borderRadius: '8px' }}>
              <h4 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '10px', color: '#1a1a1a' }}>
                {flow.title || flow.name || `User Flow ${idx + 1}`}
              </h4>
              {flow.description && <p style={{ marginBottom: '12px' }}>{flow.description}</p>}
              {flow.steps && Array.isArray(flow.steps) && (
                <ol style={{ paddingLeft: '24px' }}>
                  {flow.steps.map((step: any, stepIdx: number) => (
                    <li key={stepIdx} style={{ marginBottom: '6px' }}>
                      {typeof step === 'string' ? step : step.action || step.description || step.title || JSON.stringify(step)}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ))}
        </div>
      );
    }

    // 🆕 FIX: Handle chart/visualization data with safe number formatting
    if (content.chartData || content.data?.chartData || content.datasets) {
      const chartData = content.chartData || content.data?.chartData || { datasets: content.datasets };
      try {
        return (
          <div style={{ padding: '20px', backgroundColor: '#f8f9fa', borderRadius: '8px' }}>
            <pre style={{ fontSize: '12px', overflow: 'auto', maxHeight: '400px' }}>
              {JSON.stringify(chartData, null, 2)}
            </pre>
          </div>
        );
      } catch (e) {
        return <div style={{ color: '#ef4444', padding: '16px' }}>Unable to render chart data</div>;
      }
    }

    // Fallback - no content
    return (
      <div style={{
        padding: '24px',
        textAlign: 'center',
        color: '#939395',
        fontSize: '13px',
      }}>
        No content available
      </div>
    );
  };


  const renderStandardSections = () => {
    const sections = [];

    if (pkg.keyFindings && pkg.keyFindings.length > 0) {
      sections.push(
        <section key="findings" style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e7e7e9',
          borderRadius: '12px',
          overflow: 'hidden',
          marginBottom: '24px'
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e7e7e9',
            backgroundColor: '#fafafa',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <CheckCircle size={16} style={{ color: '#059669' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013', margin: 0 }}>Key Findings</h2>
          </div>
          <div style={{
            padding: '20px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
            gap: '16px'
          }}>
            {pkg.keyFindings.map((finding, i) => {
              // Extract title from finding text (first sentence or before " - ")
              const parts = finding.split(' - ');
              const hasTitle = parts.length > 1 && parts[0].length < 80;
              const title = hasTitle ? parts[0] : `Finding ${i + 1}`;
              const body = hasTitle ? parts.slice(1).join(' - ') : finding;

              return (
                <div key={i} style={{
                  padding: '16px',
                  border: '1px solid #e7e7e9',
                  borderRadius: '10px',
                  backgroundColor: '#ffffff',
                  transition: 'box-shadow 0.15s, border-color 0.15s',
                }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    <span style={{
                      width: '28px',
                      height: '28px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: '#dcfce7',
                      color: '#059669',
                      borderRadius: '8px',
                      fontSize: '13px',
                      fontWeight: 700,
                      flexShrink: 0,
                    }}>
                      {i + 1}
                    </span>
                    <div style={{ flex: 1 }}>
                      <div style={{
                        fontSize: '14px',
                        fontWeight: 600,
                        color: '#0f1013',
                        marginBottom: '6px',
                        lineHeight: 1.4,
                      }}>
                        {title}
                      </div>
                      <div style={{
                        fontSize: '13px',
                        color: '#636466',
                        lineHeight: 1.6,
                      }}>
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    if (pkg.insights && pkg.insights.length > 0) {
      sections.push(
        <section key="insights" style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e7e7e9',
          borderRadius: '12px',
          overflow: 'hidden',
          marginBottom: '24px'
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e7e7e9',
            backgroundColor: '#fafafa',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <Lightbulb size={16} style={{ color: '#eab308' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013', margin: 0 }}>Deep Insights</h2>
          </div>
          <div style={{ padding: '20px' }}>
            <ul style={{ margin: 0, paddingLeft: '20px', color: '#636466', fontSize: '14px', lineHeight: 1.7 }}>
              {pkg.insights.map((insight, i) => (
                <li key={i} style={{ marginBottom: '8px' }}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{insight}</ReactMarkdown>
                </li>
              ))}
            </ul>
          </div>
        </section>
      );
    }

    if (pkg.recommendations && pkg.recommendations.length > 0) {
      sections.push(
        <section key="recommendations" style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e7e7e9',
          borderRadius: '12px',
          overflow: 'hidden',
          marginBottom: '24px'
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e7e7e9',
            backgroundColor: '#fafafa',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <Target size={16} style={{ color: '#6172f3' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013', margin: 0 }}>Recommendations</h2>
            <span style={{
              marginLeft: 'auto',
              fontSize: '11px',
              fontWeight: 500,
              padding: '3px 8px',
              backgroundColor: '#e0eaff',
              borderRadius: '10px',
              color: '#6172f3',
            }}>
              {pkg.recommendations.length} items
            </span>
          </div>
          <div style={{
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}>
            {pkg.recommendations.map((rec, i) => {
              // 🧹 Sanitize the recommendation text first
              const cleanRec = sanitizeRecommendation(rec);
              if (!cleanRec) return null;  // Skip empty after cleaning

              // Try to extract a title from the recommendation (first sentence or before colon)
              const colonIndex = cleanRec.indexOf(':');
              const periodIndex = cleanRec.indexOf('.');
              let title = '';
              let body = cleanRec;

              if (colonIndex > 0 && colonIndex < 60) {
                title = cleanRec.substring(0, colonIndex).trim();
                body = cleanRec.substring(colonIndex + 1).trim();
              } else if (periodIndex > 0 && periodIndex < 80) {
                title = cleanRec.substring(0, periodIndex + 1).trim();
                body = cleanRec.substring(periodIndex + 1).trim();
              }

              return (
                <div key={i} style={{
                  padding: '16px',
                  border: '1px solid #e7e7e9',
                  borderRadius: '10px',
                  backgroundColor: '#ffffff',
                  transition: 'border-color 0.15s, box-shadow 0.15s',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '14px',
                }}>
                  {/* Number Badge */}
                  <span style={{
                    width: '28px',
                    height: '28px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#e0eaff',
                    color: '#6172f3',
                    borderRadius: '8px',
                    fontSize: '13px',
                    fontWeight: 700,
                    flexShrink: 0,
                  }}>
                    {i + 1}
                  </span>

                  {/* Content */}
                  <div style={{ flex: 1 }}>
                    {title ? (
                      <>
                        <div style={{
                          fontSize: '14px',
                          fontWeight: 600,
                          color: '#0f1013',
                          marginBottom: '6px',
                          lineHeight: 1.4,
                        }}>
                          {title}
                        </div>
                        <div style={{
                          fontSize: '13px',
                          color: '#636466',
                          lineHeight: 1.6,
                        }}>
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
                        </div>
                      </>
                    ) : (
                      <div style={{
                        fontSize: '14px',
                        color: '#4b4c4e',
                        lineHeight: 1.6,
                      }}>
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{rec}</ReactMarkdown>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    if (pkg.nextSteps && pkg.nextSteps.length > 0) {
      sections.push(
        <section key="nextSteps" style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e7e7e9',
          borderRadius: '12px',
          overflow: 'hidden',
          marginBottom: '24px'
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e7e7e9',
            backgroundColor: '#fafafa',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <ArrowRight size={16} style={{ color: '#636466' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013', margin: 0 }}>Next Steps</h2>
          </div>
          <div style={{ padding: '20px' }}>
            <ul style={{ margin: 0, paddingLeft: '20px', color: '#636466', fontSize: '14px', lineHeight: 1.7 }}>
              {pkg.nextSteps.map((step, i) => (
                <li key={i} style={{ marginBottom: '8px' }}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{step}</ReactMarkdown>
                </li>
              ))}
            </ul>
          </div>
        </section>
      );
    }

    return sections;
  };

  /**
   * 🎨 Get badge colors based on tag semantics
   */
  const getTagColors = (tag: string): { bg: string; text: string } => {
    // Priority/severity tags → red/orange/yellow/green spectrum
    if (/^critical/.test(tag)) return { bg: '#FEE2E2', text: '#991B1B' };
    if (/^high/.test(tag)) return { bg: '#FFEDD5', text: '#9A3412' };
    if (/^medium/.test(tag)) return { bg: '#FEF9C3', text: '#854D0E' };
    if (/^low/.test(tag)) return { bg: '#DCFCE7', text: '#166534' };

    // Timing tags
    if (/^immediate/.test(tag)) return { bg: '#FEE2E2', text: '#991B1B' };
    if (/^planned/.test(tag)) return { bg: '#DBEAFE', text: '#1E40AF' };
    if (/^ongoing/.test(tag)) return { bg: '#F3E8FF', text: '#6B21A8' };

    // Sentiment tags
    if (/^positive/.test(tag)) return { bg: '#DCFCE7', text: '#166534' };
    if (/^negative/.test(tag)) return { bg: '#FEE2E2', text: '#991B1B' };

    // Domain/category tags → blue/purple/teal tones
    if (/usability|ux/.test(tag)) return { bg: '#DBEAFE', text: '#1E40AF' };
    if (/accessibility/.test(tag)) return { bg: '#E0E7FF', text: '#3730A3' };
    if (/conversion/.test(tag)) return { bg: '#FDE68A', text: '#92400E' };
    if (/engagement/.test(tag)) return { bg: '#CFFAFE', text: '#155E75' };
    if (/mobile/.test(tag)) return { bg: '#D1FAE5', text: '#065F46' };
    if (/trust|credibility/.test(tag)) return { bg: '#E0E7FF', text: '#3730A3' };
    if (/behavioral/.test(tag)) return { bg: '#FCE7F3', text: '#9D174D' };
    if (/psychological/.test(tag)) return { bg: '#F3E8FF', text: '#6B21A8' };
    if (/design|visual/.test(tag)) return { bg: '#CFFAFE', text: '#155E75' };
    if (/content/.test(tag)) return { bg: '#FEF3C7', text: '#92400E' };
    if (/testing/.test(tag)) return { bg: '#DBEAFE', text: '#1E40AF' };
    if (/personalization/.test(tag)) return { bg: '#FCE7F3', text: '#9D174D' };

    // Default gray
    return { bg: '#f1f1f3', text: '#636466' };
  };

  /**
   * 🏗️ RENDER DYNAMIC SECTIONS
   * Renders AI-generated sections with flex layouts
   */
  const renderDynamicSections = () => {
    if (!pkg.dynamicSections || pkg.dynamicSections.length === 0) return null;

    return pkg.dynamicSections.map((section: DynamicSection) => {
      const SectionIcon = getIconByName(section.icon);
      const accentColor = section.color || '#636466';

      return (
        <section key={section.id} style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e7e7e9',
          borderRadius: '12px',
          overflow: 'hidden',
          marginBottom: '24px'
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e7e7e9',
            backgroundColor: '#fafafa',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <SectionIcon size={16} style={{ color: accentColor }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013', margin: 0 }}>
              {section.title}
            </h2>
          </div>

          <div style={{
            padding: '20px',
            display: section.type === 'grid' ? 'grid' : 'block',
            gridTemplateColumns: section.type === 'grid' ? 'repeat(auto-fill, minmax(280px, 1fr))' : 'none',
            gap: '16px'
          }}>
            {section.items.map((item: string | DynamicSectionItem, i: number) => {
              const isString = typeof item === 'string';
              const title = isString ? undefined : (item as DynamicSectionItem).title;
              const body = isString ? item : (item as DynamicSectionItem).body;
              const tag = isString ? undefined : (item as DynamicSectionItem).tag;

              if (section.type === 'bullets') {
                return (
                  <div key={i} style={{
                    display: 'flex',
                    gap: '10px',
                    marginBottom: i === section.items.length - 1 ? 0 : '12px',
                    fontSize: '14px',
                    lineHeight: 1.6,
                    color: '#4b4c4e'
                  }}>
                    <div style={{ marginTop: '8px', width: '4px', height: '4px', borderRadius: '50%', backgroundColor: accentColor, flexShrink: 0 }} />
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
                  </div>
                );
              }

              return (
                <div key={i} style={{
                  padding: section.type === 'grid' ? '16px' : '0',
                  border: section.type === 'grid' ? '1px solid #e7e7e9' : 'none',
                  borderRadius: section.type === 'grid' ? '10px' : '0',
                  backgroundColor: section.type === 'grid' ? '#ffffff' : 'transparent',
                  marginBottom: section.type === 'grid' ? '0' : (i === section.items.length - 1 ? 0 : '16px'),
                }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    {section.type === 'list' && (
                      <span style={{
                        width: '24px',
                        height: '24px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: '#f1f1f3',
                        color: '#636466',
                        borderRadius: '6px',
                        fontSize: '11px',
                        fontWeight: 700,
                        flexShrink: 0,
                      }}>{i + 1}</span>
                    )}

                    <div style={{ flex: 1 }}>
                      {title && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                          <span style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013' }}>
                            {tag ? title.replace(/\s*\((?:Critical|High|Medium|Low|Immediate|Planned|Ongoing|critical|high|medium|low|immediate|planned|ongoing)[^)]*\)\s*$/i, '').trim() : title}
                          </span>
                          {tag && (() => {
                            const normalizedTag = tag.toLowerCase().replace(/_/g, ' ').trim();
                            const { bg, text: textColor } = getTagColors(normalizedTag);
                            const displayLabel = normalizedTag
                              .replace(/\bpriority\b/, '').trim()
                              .split(' ').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
                            return (
                              <span style={{
                                fontSize: '10px',
                                backgroundColor: bg,
                                padding: '2px 6px',
                                borderRadius: '4px',
                                textTransform: 'uppercase',
                                letterSpacing: '0.02em',
                                fontWeight: 600,
                                color: textColor,
                              }}>{displayLabel}</span>
                            );
                          })()}
                        </div>
                      )}
                      <div style={{
                        fontSize: '14px',
                        color: '#4b4c4e',
                        lineHeight: 1.6
                      }}>
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      );
    });
  };

  const renderCustomSections = () => {
    if (!pkg.customSections) return null;

    const { participantQuotes, emotionalJourney, participantProfiles } = pkg.customSections;
    const sections = [];

    // Participant Quotes
    if (participantQuotes && Array.isArray(participantQuotes) && participantQuotes.length > 0) {
      sections.push(
        <section key="quotes" style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e7e7e9',
          borderRadius: '12px',
          overflow: 'hidden',
          marginBottom: '24px'
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e7e7e9',
            backgroundColor: '#fafafa',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <Quote size={16} style={{ color: '#6172f3' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013', margin: 0 }}>
              Key Participant Quotes
            </h2>
          </div>
          <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {participantQuotes.map((quote: string, i: number) => (
              <div key={i} style={{
                padding: '16px',
                backgroundColor: '#f8f9ff',
                borderRadius: '8px',
                borderLeft: '4px solid #6172f3',
                fontSize: '14px',
                lineHeight: 1.6,
                color: '#4b4c4e',
                fontStyle: 'italic'
              }}>
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{quote}</ReactMarkdown>
              </div>
            ))}
          </div>
        </section>
      );
    }

    // Emotional Journey
    // ✅ FIX: Skip if using generic fallback phases (useless for the user)
    const genericFallbackPhases = ['Initial Contact', 'Exploration', 'Challenge Discovery', 'Solution Understanding'];
    const isEmotionalJourneyFallback = emotionalJourney?.phases?.length === 4 &&
      emotionalJourney.phases.every((p: any) => genericFallbackPhases.includes(p.phase)) &&
      (!emotionalJourney.painPoints || emotionalJourney.painPoints.length === 0) &&
      (!emotionalJourney.motivations || emotionalJourney.motivations.length === 0);

    if (emotionalJourney && emotionalJourney.phases && !isEmotionalJourneyFallback) {
      sections.push(
        <section key="journey" style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e7e7e9',
          borderRadius: '12px',
          overflow: 'hidden',
          marginBottom: '24px'
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e7e7e9',
            backgroundColor: '#fafafa',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <Activity size={16} style={{ color: '#6172f3' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013', margin: 0 }}>
              Emotional Journey
            </h2>
          </div>
          <div style={{ padding: '20px' }}>
            <div style={{ display: 'flex', gap: '12px', overflowX: 'auto', paddingBottom: '16px' }}>
              {emotionalJourney.phases.map((phase: any, i: number) => (
                <div key={i} style={{
                  minWidth: '200px',
                  padding: '16px',
                  backgroundColor: '#f5f5f5',
                  borderRadius: '10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}>
                  <div style={{ fontWeight: 600, fontSize: '13px', color: '#0f1013' }}>{phase.phase}</div>
                  <div style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    color: phase.sentiment === 'frustrated' ? '#dc2626' : phase.sentiment === 'engaged' ? '#059669' : '#6172f3'
                  }}>
                    {phase.sentiment}
                  </div>
                  {phase.description && (
                    <div style={{ fontSize: '12px', color: '#636466', lineHeight: 1.5 }}>
                      {phase.description}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {(emotionalJourney.painPoints || emotionalJourney.motivations) && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginTop: '20px' }}>
                {emotionalJourney.painPoints?.length > 0 && (
                  <div>
                    <h3 style={{ fontSize: '12px', fontWeight: 600, color: '#dc2626', marginBottom: '8px' }}>Pain Points</h3>
                    <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '13px', color: '#636466' }}>
                      {emotionalJourney.painPoints.map((pp: string, i: number) => <li key={i} style={{ marginBottom: '4px' }}>{pp}</li>)}
                    </ul>
                  </div>
                )}
                {emotionalJourney.motivations?.length > 0 && (
                  <div>
                    <h3 style={{ fontSize: '12px', fontWeight: 600, color: '#059669', marginBottom: '8px' }}>Motivations</h3>
                    <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '13px', color: '#636466' }}>
                      {emotionalJourney.motivations.map((m: string, i: number) => <li key={i} style={{ marginBottom: '4px' }}>{m}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      );
    }

    // Participant Profiles
    // ✅ FIX: Skip if all profiles are "Anonymous" with no real data
    const hasRealProfiles = participantProfiles?.some((p: any) =>
      (p.name && p.name !== 'Anonymous') ||
      (p.painPoints && p.painPoints.length > 0) ||
      (p.motivations && p.motivations.length > 0) ||
      (p.background && p.background.trim())
    );

    if (participantProfiles && Array.isArray(participantProfiles) && participantProfiles.length > 0 && hasRealProfiles) {
      sections.push(
        <section key="profiles" style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e7e7e9',
          borderRadius: '12px',
          overflow: 'hidden',
          marginBottom: '24px'
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e7e7e9',
            backgroundColor: '#fafafa',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <Users size={16} style={{ color: '#6172f3' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013', margin: 0 }}>
              Participant Profiles
            </h2>
          </div>
          <div style={{ padding: '20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
            {participantProfiles.map((profile: any, i: number) => (
              <div key={i} style={{
                padding: '16px',
                border: '1px solid #e7e7e9',
                borderRadius: '8px',
                backgroundColor: '#ffffff'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                  <div style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    backgroundColor: '#e0eaff',
                    color: '#6172f3',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '14px',
                    fontWeight: 600
                  }}>
                    {profile.name?.[0] || 'P'}
                  </div>
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013' }}>{profile.name || 'Anonymous'}</div>
                    <div style={{ fontSize: '11px', color: '#939395' }}>{profile.role}{profile.age ? `, ${profile.age}` : ''}</div>
                  </div>
                </div>
                {profile.context && (
                  <p style={{ fontSize: '12px', color: '#636466', marginBottom: '12px', lineHeight: 1.5 }}>
                    {profile.context}
                  </p>
                )}
                <div style={{ fontSize: '11px' }}>
                  <div style={{ fontWeight: 600, color: '#4b4c4e', marginBottom: '4px' }}>Key Insights:</div>
                  <ul style={{ margin: 0, paddingLeft: '12px', color: '#636466' }}>
                    {profile.painPoints?.slice(0, 2).map((pp: string, j: number) => <li key={j}>{pp}</li>)}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </section>
      );
    }

    // ✅ Wireframe Designs - Show in carousel with annotations
    // 1. Try to get explicit grouping from backend
    let wireframeDesigns = pkg.customSections?.wireframeDesigns as Array<{
      svgContent: string;
      title: string;
      screenName?: string;
      deviceType?: 'mobile' | 'tablet' | 'desktop';
      components?: string[];
      annotations?: string[];
    }> | undefined;

    // 2. Count visual artifacts in pkg.artifacts to compare
    const visualArtifactsFromPkg = pkg.artifacts?.filter(a =>
      ['wireframe', 'ui_design', 'ui-design'].includes(a.type?.toLowerCase() || '')
    ) || [];

    // 3. FALLBACK: Auto-group from individual artifacts if:
    //    - No custom wireframe designs provided
    //    - OR customSections has LESS wireframes than artifacts (incomplete grouping)
    const customWireframeCount = wireframeDesigns?.length || 0;
    const artifactWireframeCount = visualArtifactsFromPkg.length;
    const shouldUseFallback = customWireframeCount === 0 || customWireframeCount < artifactWireframeCount;

    if (shouldUseFallback && artifactWireframeCount > 0) {
      wireframeDesigns = visualArtifactsFromPkg.map(a => {
        // Extract SVG content (supports multiple content structures)
        let svgContent = '';
        if (a.content?.svg) svgContent = a.content.svg;
        else if (typeof a.content === 'string' && a.content.includes('<svg')) svgContent = a.content;
        else if (a.content?.formats?.svg) svgContent = a.content.formats.svg;
        // Also check for HTML content (UI designs) - check formats.html FIRST as that's where landing pages store HTML
        else if (a.content?.formats?.html) svgContent = a.content.formats.html;
        else if (a.content?.html) svgContent = a.content.html;
        else if (typeof a.content === 'string' && a.content.includes('<!DOCTYPE')) svgContent = a.content;


        // Extract device type
        let deviceType = detectDeviceType(pkg.productType, undefined, a.content?.data?.deviceType);

        // Map 'web' (from detectDeviceType) to 'desktop' (for WireframeCarousel)
        if (deviceType === 'web') {
          deviceType = 'desktop';
        }

        // Extract annotations from data if available
        const annotations = a.content?.data?.annotations || [];

        return {
          svgContent,
          title: a.title,
          screenName: a.title,
          deviceType: deviceType as 'mobile' | 'tablet' | 'desktop',
          annotations
        };
      }).filter(d => d.svgContent); // Ensure we have content
    }


    if (wireframeDesigns && wireframeDesigns.length > 0) {
      // Check if most designs are wireframes (SVG) or UI designs (HTML)
      const wireframeItems = wireframeDesigns.filter(d =>
        d.svgContent.includes('<svg') || d.title?.toLowerCase().includes('wireframe')
      );
      const uiDesignItems = wireframeDesigns.filter(d =>
        d.svgContent.includes('<!DOCTYPE') || d.svgContent.includes('<html') ||
        d.title?.toLowerCase().includes('landing') || d.title?.toLowerCase().includes('ui design')
      );

      // Separate wireframes and UI designs
      if (wireframeItems.length > 0) {
        sections.push(
          <section key="wireframe-carousel" style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e7e7e9',
            borderRadius: '12px',
            overflow: 'hidden',
            marginBottom: '24px'
          }}>
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid #e7e7e9',
              backgroundColor: '#fafafa',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}>
              <Layout size={16} style={{ color: '#6172f3' }} />
              <h2 style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013', margin: 0 }}>
                Wireframes ({wireframeItems.length} screens)
              </h2>
            </div>
            <div style={{ padding: 0 }}>
              <WireframeCarousel
                screens={wireframeItems}
                showAnnotations={true}
                deviceType={wireframeItems[0]?.deviceType || 'mobile'}
                exportMode={false}
              />
            </div>
          </section>
        );
      }

      if (uiDesignItems.length > 0) {
        sections.push(
          <section key="ui-design-carousel" style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e7e7e9',
            borderRadius: '12px',
            overflow: 'hidden',
            marginBottom: '24px'
          }}>
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid #e7e7e9',
              backgroundColor: '#fafafa',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}>
              <Layout size={16} style={{ color: '#6172f3' }} />
              <h2 style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013', margin: 0 }}>
                UI Design ({uiDesignItems.length} screens)
              </h2>
            </div>
            <div style={{ padding: 0 }}>
              <WireframeCarousel
                screens={uiDesignItems}
                showAnnotations={true}
                deviceType={uiDesignItems[0]?.deviceType || 'mobile'}
                exportMode={false}
              />
            </div>
          </section>
        );
      }
    }


    return sections;
  };

  // 🚀 Get deployment URL with fallback to project.websiteUrl
  const deploymentUrl = pkg.deploymentUrl || (pkg.task as any)?.project?.websiteUrl || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>

      {/* 🚀 LIVE URL BANNER with Preview & QR Code */}
      {deploymentUrl && (() => {
        // 🎨 Find landing page artifact for Edit button
        const landingPageArtifact = pkg.artifacts?.find(a =>
          a.type?.toLowerCase() === 'landing_page' ||
          a.type?.toLowerCase() === 'website'
        );
        // Try to get workspaceId from task.project.workspace or task.project
        const workspaceId = (pkg.task as any)?.project?.workspaceId ||
          (pkg.task as any)?.project?.workspace?.id ||
          (pkg as any).workspaceId;

        const projectId = pkg.projectId || (pkg.task as any)?.project?.id;

        return (
          <DeploymentBanner
            deploymentUrl={deploymentUrl}
            subdomain={pkg.deploymentSubdomain}
            status={pkg.deploymentStatus as 'live' | 'building' | 'failed' || 'live'}
            deliverableId={landingPageArtifact?.id}
            workspaceId={workspaceId}
            projectId={projectId}
          />
        );
      })()}


      {/* Executive Summary */}
      {pkg.executiveSummary && (
        <section style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e7e7e9',
          borderRadius: '12px',
          overflow: 'hidden',
          marginBottom: '24px',
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e7e7e9',
            backgroundColor: '#fafafa',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <FileText size={16} style={{ color: '#6172f3' }} />
              <h2 style={{
                fontSize: '14px',
                fontWeight: 600,
                color: '#0f1013',
                margin: 0,
              }}>
                Summary
              </h2>
            </div>
          </div>
          <div style={{ padding: '20px' }}>
            <div style={{
              color: '#636466',
              fontSize: '14px',
              lineHeight: 1.7,
            }}>
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  p: ({ children }) => <p style={{ marginBottom: '12px' }}>{children}</p>,
                  strong: ({ children }) => <strong style={{ color: '#0f1013', fontWeight: 500 }}>{children}</strong>,
                  ul: ({ children }) => <ul style={{ marginLeft: '20px', marginBottom: '12px' }}>{children}</ul>,
                  li: ({ children }) => <li style={{ marginBottom: '4px' }}>{children}</li>,
                }}
              >
                {cleanAgentThinking(pkg.executiveSummary || '')}
              </ReactMarkdown>
            </div>
          </div>
        </section>
      )}

      {/* Dynamic AI-Generated Sections (Flexible per tool type) */}
      {renderDynamicSections()}

      {/* Legacy Standard sections (Findings, Insights, etc.) */}
      {renderStandardSections()}

      {/* Custom Data Sections (Quotes, Journey, Profiles) */}
      {renderCustomSections()}

      {/* Artifacts / Deliverables */}
      {pkg.artifacts && pkg.artifacts.length > 0 && (() => {
        // ✅ Wireframe Designs check for filtering
        // 1. Check explicit backend grouping
        const wireframeDesigns = pkg.customSections?.wireframeDesigns as any[];
        let hasCarousel = wireframeDesigns && wireframeDesigns.length > 0;

        // 2. Check frontend auto-grouping (Fallback)
        // If no explicit grouping (hasCarousel is false), check if we have multiple wireframe artifacts
        // This matches the logic used in renderCustomSections to decide whether to show the carousel
        if (!hasCarousel) {
          const visualArtifacts = pkg.artifacts.filter(a =>
            ['wireframe', 'ui_design', 'ui-design'].includes(a.type?.toLowerCase() || '')
          );
          if (visualArtifacts.length > 1) {
            hasCarousel = true;
          }
        }

        // ✅ Filter out meta-deliverables that shouldn't appear in the list
        // - professional_document: The main document (we're already viewing it)
        // - comprehensive_report: Master report type (self-referential)
        // - wireframe/ui_design: ONLY hide if they are already in the carousel at the top
        const filteredArtifacts = pkg.artifacts.filter((a) => {
          const type = a.type?.toLowerCase() || '';
          const isMeta = ['professional_document', 'comprehensive_report', 'document'].includes(type);
          const isWireframe = ['wireframe', 'ui_design', 'ui-design'].includes(type);

          if (isMeta) return false;
          if (isWireframe && hasCarousel) return false; // Hide if carousel handles it

          return true;
        });

        if (filteredArtifacts.length === 0) return null;

        return (
          <section style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e7e7e9',
            borderRadius: '12px',
            overflow: 'hidden',
          }}>
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid #e7e7e9',
              backgroundColor: '#fafafa',
            }}>
              <h2 style={{
                fontSize: '14px',
                fontWeight: 600,
                color: '#0f1013',
                margin: 0,
              }}>
                Deliverables ({filteredArtifacts.length})
              </h2>
            </div>

            <div>
              {filteredArtifacts.map((artifact, index) => {
                const isExpanded = expandedArtifacts.has(artifact.id);
                const isLast = index === filteredArtifacts.length - 1;

                return (
                  <div
                    key={artifact.id}
                    style={{
                      borderBottom: isLast ? 'none' : '1px solid #e7e7e9',
                    }}
                  >
                    {/* Artifact Header */}
                    <button
                      onClick={() => toggleArtifact(artifact.id)}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '14px 20px',
                        backgroundColor: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
                        <span style={{
                          width: '24px',
                          height: '24px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: '#e0eaff',
                          color: '#6172f3',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: 600,
                          flexShrink: 0,
                        }}>
                          {index + 1}
                        </span>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{
                            fontSize: '13px',
                            fontWeight: 500,
                            color: '#0f1013',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}>
                            {artifact.title}
                          </div>
                          {artifact.description && (
                            <div style={{
                              fontSize: '12px',
                              color: '#939395',
                              marginTop: '2px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}>
                              {artifact.description}
                            </div>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, marginLeft: '12px' }}>
                        <span style={{
                          fontSize: '11px',
                          fontWeight: 500,
                          padding: '3px 8px',
                          backgroundColor: '#f5f5f5',
                          borderRadius: '4px',
                          color: '#636466',
                          textTransform: 'capitalize',
                        }}>
                          {getTypeLabel(artifact.type || 'other')}
                        </span>
                        {isExpanded ? (
                          <ChevronUp size={16} style={{ color: '#939395' }} />
                        ) : (
                          <ChevronDown size={16} style={{ color: '#939395' }} />
                        )}
                      </div>
                    </button>

                    {/* Artifact Content */}
                    {isExpanded && (
                      <div style={{ padding: '0 20px 16px' }}>
                        {renderArtifactContent(artifact)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })()}

      {/* Related Deliverables */}
      {pkg.relatedDeliverables && pkg.relatedDeliverables.length > 0 && (
        <section style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e7e7e9',
          borderRadius: '12px',
          overflow: 'hidden',
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e7e7e9',
            backgroundColor: '#fafafa',
          }}>
            <h2 style={{
              fontSize: '14px',
              fontWeight: 600,
              color: '#0f1013',
              margin: 0,
            }}>
              Supporting Work from Team
            </h2>
          </div>

          <div style={{ padding: '12px' }}>
            {pkg.relatedDeliverables.map((related) => (
              <a
                key={related.id}
                href={`/office/${pkg.projectId}/deliverable?id=${related.id}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px',
                  backgroundColor: '#fafafa',
                  borderRadius: '8px',
                  textDecoration: 'none',
                  marginBottom: '8px',
                  transition: 'background-color 0.15s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                  <FileText size={14} style={{ color: '#6172f3', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{
                      fontSize: '13px',
                      fontWeight: 500,
                      color: '#0f1013',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}>
                      {related.title}
                    </div>
                    {related.summary && (
                      <div style={{
                        fontSize: '12px',
                        color: '#939395',
                        marginTop: '2px',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}>
                        {/* ✅ FIX: Show full summary if short, truncate only if long */}
                        {related.summary.length > 60
                          ? `${related.summary.substring(0, 60)}...`
                          : related.summary}
                      </div>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, marginLeft: '12px' }}>
                  <span style={{
                    fontSize: '10px',
                    fontWeight: 500,
                    padding: '3px 6px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #e7e7e9',
                    borderRadius: '4px',
                    color: '#636466',
                    textTransform: 'capitalize',
                  }}>
                    {getTypeLabel(related.type)}
                  </span>
                  <ExternalLink size={12} style={{ color: '#939395' }} />
                </div>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
