'use client';

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Artifact } from '@/types/deliveryPackage';
import { DevicePreview, detectDeviceType } from '@/components/ui/DevicePreview';
import { SvgViewer } from '@/components/viewers/SvgViewer';
import { ClipboardList } from 'lucide-react';

interface ArtifactContentRendererProps {
  artifact: Artifact;
  productType?: string;
}

/**
 * Renders artifact content based on its format (SVG, HTML, Markdown, sections, etc.)
 * Extracted from GenericReportView for reuse across chapter components.
 */
export function ArtifactContentRenderer({ artifact, productType }: ArtifactContentRendererProps) {
  const content = artifact.content || {};
  const artType = artifact.type as string;
  const isVisualArtifact = artType === 'wireframe' || artType === 'ui_design' || artType === 'user_flow' || artType === 'flowchart';

  // Smart SVG detection - check multiple possible locations
  let svgContent: string | null = null;

  if (content.svg && typeof content.svg === 'string' && content.svg.trim()) {
    svgContent = content.svg;
  } else if (content.markdown && typeof content.markdown === 'string' &&
    (content.markdown.includes('<svg') || content.markdown.includes('<?xml'))) {
    svgContent = content.markdown;
  } else if (typeof content === 'string' && (content.includes('<svg') || content.includes('<?xml'))) {
    svgContent = content;
  } else if (content.formats?.svg && typeof content.formats.svg === 'string') {
    svgContent = content.formats.svg;
  } else if (typeof content.data === 'string' && (content.data.includes('<svg') || content.data.includes('<?xml'))) {
    svgContent = content.data;
  }

  // Render SVG
  if (svgContent) {
    const svgElement = (
      <SvgViewer
        svgContent={svgContent}
        title={artifact.title || 'Diagram'}
        showFullscreenButton={true}
      />
    );

    if (isVisualArtifact) {
      const deviceType = detectDeviceType(
        productType,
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

  // Pull out other formats
  const html = content.html || content.formats?.html;
  const markdown = content.markdown || content.formats?.markdown;

  // CSS overrides for HTML content
  const cssOverrides = `
    <style>
      .doc-header { display: none !important; }
      .professional-document > div[style*="margin-bottom"]:first-of-type:has(h2) { display: none !important; }
      .professional-document > div:first-of-type > h2:first-child,
      .professional-document > div:first-of-type > h2:first-child + p { display: none !important; }
      .content-section > h2:first-child, .content-section > h3:first-child { display: none !important; }
      .content-section > h2:first-child + p, .content-section > h3:first-child + p { display: none !important; }
      .professional-document { padding: 16px !important; }
      .professional-document .meta-info { margin-bottom: 16px !important; }
      .professional-document h2 { margin-top: 16px !important; margin-bottom: 8px !important; font-size: 16px !important; }
      .professional-document h3 { margin-top: 12px !important; margin-bottom: 6px !important; font-size: 15px !important; }
      .professional-document p { margin-bottom: 10px !important; font-size: 14px !important; line-height: 1.6 !important; }
      .professional-document ul, .professional-document ol { margin: 8px 0 !important; }
      .professional-document li { margin-bottom: 4px !important; font-size: 14px !important; }
      body { margin: 0; padding: 0; background: #ffffff; }
      html { background: #ffffff; }
    </style>
  `;

  // HTML content
  if (html && html.trim()) {
    const isComplexHtml = html.includes('<style>') ||
      html.includes('<!DOCTYPE') ||
      html.includes('<html') ||
      html.includes('deliverable-survey');

    if (isComplexHtml) {
      const hasMethodology = html.includes('Methodology') || html.includes('methodology');
      const hasProjectContext = html.includes('Project Context') || html.includes('project-context');
      const hasActionItems = html.includes('Action Items') || html.includes('action-items');
      const hasConclusion = html.includes('Conclusion') || html.includes('conclusion');
      const hasAppendix = html.includes('Appendix') || html.includes('appendix');

      const uniqueSections = [
        hasMethodology && 'Methodology',
        hasProjectContext && 'Project Context',
        hasActionItems && 'Action Items',
        hasConclusion && 'Conclusion',
        hasAppendix && 'Appendix',
      ].filter(Boolean);

      if (uniqueSections.length === 0) {
        return (
          <div style={{
            width: '100%',
            height: '500px',
            border: '1px solid var(--whisper)',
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
          backgroundColor: 'var(--paper)',
          borderRadius: '12px',
          border: '1px solid var(--whisper)',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.03)',
          position: 'relative',
          overflow: 'hidden',
        }}>
          <div style={{ position: 'relative', zIndex: 1 }}>
            <div style={{
              fontSize: '14px',
              fontWeight: 600,
              color: 'var(--ink)',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ClipboardList size={16} style={{ color: 'var(--info)' }} />
                Additional Analysis
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '20px' }}>
              {uniqueSections.map((section, i) => (
                <span key={i} style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  padding: '4px 10px',
                  backgroundColor: 'color-mix(in srgb, var(--accent) 15%, var(--paper))',
                  borderRadius: '6px',
                  color: 'var(--accent)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em'
                }}>
                  {section}
                </span>
              ))}
            </div>

            <div style={{
              borderRadius: '8px',
              border: '1px solid var(--whisper)',
              backgroundColor: 'var(--paper)',
              overflow: 'hidden',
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
        style={{ fontSize: '14px', lineHeight: 1.7, color: 'var(--stone)' }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  // Markdown content
  if (markdown && markdown.trim()) {
    return (
      <div style={{ fontSize: '14px', lineHeight: 1.7, color: 'var(--stone)' }}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            p: ({ children }) => <p style={{ marginBottom: '12px' }}>{children}</p>,
            h1: ({ children }) => <h1 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '12px', color: 'var(--ink)' }}>{children}</h1>,
            h2: ({ children }) => <h2 style={{ fontSize: '17px', fontWeight: 600, marginBottom: '10px', marginTop: '20px', color: 'var(--ink)' }}>{children}</h2>,
            h3: ({ children }) => <h3 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '8px', marginTop: '16px', color: 'var(--ink)' }}>{children}</h3>,
            ul: ({ children }) => <ul style={{ marginLeft: '20px', marginBottom: '12px' }}>{children}</ul>,
            ol: ({ children }) => <ol style={{ marginLeft: '20px', marginBottom: '12px' }}>{children}</ol>,
            li: ({ children }) => <li style={{ marginBottom: '6px' }}>{children}</li>,
            strong: ({ children }) => <strong style={{ fontWeight: 600, color: 'var(--ink)' }}>{children}</strong>,
          }}
        >
          {markdown}
        </ReactMarkdown>
      </div>
    );
  }

  // Markdown in content.data
  if (typeof content.data === 'string' && content.data.trim() && !content.data.startsWith('<')) {
    return (
      <div style={{ fontSize: '14px', lineHeight: 1.7, color: 'var(--stone)' }}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            p: ({ children }) => <p style={{ marginBottom: '12px' }}>{children}</p>,
            h1: ({ children }) => <h4 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px', color: 'var(--ink)' }}>{children}</h4>,
            h2: ({ children }) => <h4 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '10px', color: 'var(--ink)' }}>{children}</h4>,
            h3: ({ children }) => <h5 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '8px', color: 'var(--ink)' }}>{children}</h5>,
            ul: ({ children }) => <ul style={{ paddingLeft: '24px', marginBottom: '12px', listStyleType: 'disc' }}>{children}</ul>,
            ol: ({ children }) => <ol style={{ paddingLeft: '24px', marginBottom: '12px' }}>{children}</ol>,
            li: ({ children }) => <li style={{ marginBottom: '4px' }}>{children}</li>,
            strong: ({ children }) => <strong style={{ fontWeight: 600, color: 'var(--ink)' }}>{children}</strong>,
          }}
        >
          {content.data}
        </ReactMarkdown>
      </div>
    );
  }

  // Sections array
  if (content.sections && Array.isArray(content.sections) && content.sections.length > 0) {
    return (
      <div style={{ fontSize: '14px', lineHeight: 1.7, color: 'var(--stone)' }}>
        {content.sections.map((section: any, idx: number) => (
          <div key={idx} style={{ marginBottom: '20px' }}>
            {section.title && (
              <h4 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '10px', color: 'var(--ink)' }}>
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

  // User flows
  if (content.userFlows && Array.isArray(content.userFlows) && content.userFlows.length > 0) {
    return (
      <div style={{ fontSize: '14px', lineHeight: 1.7, color: 'var(--stone)' }}>
        {content.userFlows.map((flow: any, idx: number) => (
          <div key={idx} style={{ marginBottom: '20px', padding: '16px', backgroundColor: 'var(--paper)', borderRadius: '8px' }}>
            <h4 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '10px', color: 'var(--ink)' }}>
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

  // Chart data
  if (content.chartData || content.data?.chartData || content.datasets) {
    const chartData = content.chartData || content.data?.chartData || { datasets: content.datasets };
    try {
      return (
        <div style={{ padding: '20px', backgroundColor: 'var(--paper)', borderRadius: '8px' }}>
          <pre style={{ fontSize: '12px', overflow: 'auto', maxHeight: '400px' }}>
            {JSON.stringify(chartData, null, 2)}
          </pre>
        </div>
      );
    } catch {
      return <div style={{ color: 'var(--error)', padding: '16px' }}>Unable to render chart data</div>;
    }
  }

  // Fallback
  return (
    <div style={{
      padding: '24px',
      textAlign: 'center',
      color: 'var(--stone)',
      fontSize: '13px',
    }}>
      No content available
    </div>
  );
}
