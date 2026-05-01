'use client';

import React from 'react';
import { Layout, FileText, ExternalLink, Palette } from 'lucide-react';
import { TaskDeliveryPackage } from '@/types/deliveryPackage';
import { WireframeCarousel } from '@/components/reports/WireframeCarousel';
import { detectDeviceType } from '@/components/ui/DevicePreview';
import { ArtifactContentRenderer } from './ArtifactContentRenderer';
import { VISUAL_DESIGN_TYPES, getTypeLabel } from './utils';

interface DesignsChapterProps {
  pkg: TaskDeliveryPackage;
}

export function DesignsChapter({ pkg }: DesignsChapterProps) {
  // Build wireframe screens from customSections or artifacts
  let wireframeDesigns = pkg.customSections?.wireframeDesigns as Array<{
    svgContent: string;
    title: string;
    screenName?: string;
    deviceType?: 'mobile' | 'tablet' | 'desktop';
    components?: string[];
    annotations?: string[];
  }> | undefined;

  const visualArtifactsFromPkg = pkg.artifacts?.filter(a =>
    ['wireframe', 'ui_design', 'ui-design'].includes(a.type?.toLowerCase() || '')
  ) || [];

  const customWireframeCount = wireframeDesigns?.length || 0;
  const artifactWireframeCount = visualArtifactsFromPkg.length;
  const shouldUseFallback = customWireframeCount === 0 || customWireframeCount < artifactWireframeCount;

  if (shouldUseFallback && artifactWireframeCount > 0) {
    wireframeDesigns = visualArtifactsFromPkg.map(a => {
      let svgContent = '';
      if (a.content?.svg) svgContent = a.content.svg;
      else if (typeof a.content === 'string' && a.content.includes('<svg')) svgContent = a.content;
      else if (a.content?.formats?.svg) svgContent = a.content.formats.svg;
      else if (a.content?.formats?.html) svgContent = a.content.formats.html;
      else if (a.content?.html) svgContent = a.content.html;
      else if (typeof a.content === 'string' && a.content.includes('<!DOCTYPE')) svgContent = a.content;

      let deviceType = detectDeviceType(pkg.productType, undefined, a.content?.data?.deviceType);
      if (deviceType === 'web') deviceType = 'desktop';

      const annotations = a.content?.data?.annotations || [];

      return {
        svgContent, title: a.title, screenName: a.title,
        deviceType: deviceType as 'mobile' | 'tablet' | 'desktop',
        annotations,
      };
    }).filter(d => d.svgContent);
  }

  // Separate wireframes and UI designs
  const wireframeItems = wireframeDesigns?.filter(d =>
    d.svgContent.includes('<svg') || d.title?.toLowerCase().includes('wireframe')
  ) || [];
  const uiDesignItems = wireframeDesigns?.filter(d =>
    d.svgContent.includes('<!DOCTYPE') || d.svgContent.includes('<html') ||
    d.title?.toLowerCase().includes('landing') || d.title?.toLowerCase().includes('ui design')
  ) || [];

  // Other visual design artifacts (only if specified in chapterArtifacts or matching VISUAL_DESIGN_TYPES)
  const designArtifactRefs = pkg.metadata?.chapterArtifacts?.designs;
  const otherDesignArtifacts = pkg.artifacts?.filter(a => {
    // If chapterArtifacts.designs exists, use that list
    if (designArtifactRefs && Array.isArray(designArtifactRefs)) {
      return designArtifactRefs.some(ref => ref.artifactId === a.id);
    }
    // Otherwise, filter to VISUAL_DESIGN_TYPES only (excludes technical diagrams)
    const type = a.type?.toLowerCase() || '';
    return VISUAL_DESIGN_TYPES.includes(type);
  }) || [];

  // Design-type related deliverables (links to other deliverables) - filter to visual types only
  const designRelated = pkg.relatedDeliverables?.filter(r =>
    VISUAL_DESIGN_TYPES.includes(r.type?.toLowerCase() || '')
  ) || [];

  const projectName = pkg.title || pkg.task?.title || '';
  const hasContent = wireframeItems.length > 0 || uiDesignItems.length > 0 || otherDesignArtifacts.length > 0 || designRelated.length > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Empty State */}
      {!hasContent && (
        <section style={{
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--whisper)',
          borderRadius: '12px',
          padding: '40px 24px',
          textAlign: 'center',
        }}>
          <Palette size={32} style={{ color: 'var(--stone)', opacity: 0.5, marginBottom: '16px' }} />
          <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)', margin: '0 0 8px 0' }}>
            No design content yet
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--stone)', lineHeight: 1.6, maxWidth: '420px', margin: '0 auto 16px' }}>
            This tab shows wireframes, UI mockups, and visual design artifacts.
            {projectName
              ? ` For "${projectName}", no design assets were generated as part of this deliverable.`
              : ' No wireframes, mockups, or visual designs are available for this deliverable.'}
          </p>
          <p style={{ fontSize: '12px', color: 'var(--stone)', opacity: 0.7, margin: 0 }}>
            Upgrade to a comprehensive package to include wireframes, UI designs, and visual mockups.
          </p>
        </section>
      )}

      {/* Wireframes */}
      {wireframeItems.length > 0 && (
        <section style={{
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--whisper)',
          borderRadius: '12px',
          overflow: 'hidden',
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--whisper)',
            backgroundColor: 'var(--paper)',
            display: 'flex', alignItems: 'center', gap: '10px',
          }}>
            <Layout size={16} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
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
      )}

      {/* UI Designs */}
      {uiDesignItems.length > 0 && (
        <section style={{
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--whisper)',
          borderRadius: '12px',
          overflow: 'hidden',
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--whisper)',
            backgroundColor: 'var(--paper)',
            display: 'flex', alignItems: 'center', gap: '10px',
          }}>
            <Layout size={16} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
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
      )}

      {/* Other visual design artifacts */}
      {otherDesignArtifacts.map(artifact => (
        <section key={artifact.id} style={{
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--whisper)',
          borderRadius: '12px',
          overflow: 'hidden',
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--whisper)',
            backgroundColor: 'var(--paper)',
          }}>
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
              {artifact.title}
            </h2>
          </div>
          <div style={{ padding: '20px' }}>
            <ArtifactContentRenderer artifact={artifact} productType={pkg.productType} />
          </div>
        </section>
      ))}

      {/* Design-type related deliverables (links) */}
      {designRelated.length > 0 && (
        <section style={{
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--whisper)',
          borderRadius: '12px',
          overflow: 'hidden',
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--whisper)',
            backgroundColor: 'var(--paper)',
            display: 'flex', alignItems: 'center', gap: '10px',
          }}>
            <Layout size={16} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
              Design Deliverables
            </h2>
          </div>
          <div style={{ padding: '12px' }}>
            {designRelated.map((related) => (
              <a
                key={related.id}
                href={`/office/${pkg.projectId}/deliverable?id=${related.id}`}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '12px', backgroundColor: 'var(--paper)', borderRadius: '8px',
                  textDecoration: 'none', marginBottom: '8px',
                  transition: 'background-color 0.15s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                  <FileText size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{
                      fontSize: '13px', fontWeight: 500, color: 'var(--ink)',
                      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    }}>{related.title}</div>
                    {related.summary && (
                      <div style={{
                        fontSize: '12px', color: 'var(--stone)', marginTop: '2px',
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                      }}>
                        {related.summary.length > 80 ? `${related.summary.substring(0, 80)}...` : related.summary}
                      </div>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, marginLeft: '12px' }}>
                  <span style={{
                    fontSize: '10px', fontWeight: 500, padding: '3px 6px',
                    backgroundColor: 'color-mix(in srgb, var(--accent) 15%, var(--paper))', border: '1px solid var(--whisper)',
                    borderRadius: '4px', color: 'var(--accent)', textTransform: 'capitalize',
                  }}>{getTypeLabel(related.type)}</span>
                  <ExternalLink size={12} style={{ color: 'var(--stone)' }} />
                </div>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
