'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, FileText, ExternalLink, FolderOpen } from 'lucide-react';
import { TaskDeliveryPackage } from '@/types/deliveryPackage';
import { ArtifactContentRenderer } from './ArtifactContentRenderer';
import { getTypeLabel } from './utils';

interface DocumentsChapterProps {
  pkg: TaskDeliveryPackage;
}

/** Professional document types that belong in the Documents chapter */
const DOCUMENT_TYPES = [
  'strategic_vision',
  'professional_document',
  'business_model_canvas',
  'meeting_notes',
  'swot_analysis',
  'api_documentation',
  'code_component',
  'code_module',
  'slide_deck',
  'pitch_deck',
  'presentation',
  'email_template',
  'social_media_content',
  'ad_copy',
];

export function DocumentsChapter({ pkg }: DocumentsChapterProps) {
  const [expandedArtifacts, setExpandedArtifacts] = useState<Set<string>>(new Set());

  const toggleArtifact = (id: string) => {
    setExpandedArtifacts(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Filter to professional documents only
  const documentArtifactIds = pkg.metadata?.chapterArtifacts?.documents?.map(d => d.artifactId);
  const filteredArtifacts = pkg.artifacts?.filter(a => {
    // If chapterArtifacts.documents exists, use that list
    if (documentArtifactIds && Array.isArray(documentArtifactIds)) {
      return documentArtifactIds.includes(a.id);
    }
    // Otherwise, filter to DOCUMENT_TYPES only
    const type = a.type?.toLowerCase() || '';
    return DOCUMENT_TYPES.includes(type);
  }) || [];

  // Document-type related deliverables (links) - filter to document types only
  const documentRelated = pkg.relatedDeliverables?.filter(r => {
    const type = r.type?.toLowerCase() || '';
    return DOCUMENT_TYPES.includes(type);
  }) || [];

  const projectName = pkg.title || pkg.task?.title || '';
  const hasContent = filteredArtifacts.length > 0 || documentRelated.length > 0;

  if (!hasContent) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <section style={{
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--whisper)',
          borderRadius: '12px',
          padding: '40px 24px',
          textAlign: 'center',
        }}>
          <FolderOpen size={32} style={{ color: 'var(--stone)', opacity: 0.5, marginBottom: '16px' }} />
          <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)', margin: '0 0 8px 0' }}>
            No documents yet
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--stone)', lineHeight: 1.6, maxWidth: '420px', margin: '0 auto 16px' }}>
            This tab shows professional documents like strategic vision, PRDs, and business plans.
            {projectName
              ? ` For "${projectName}", no document deliverables were generated.`
              : ' No professional documents are available for this deliverable.'}
          </p>
          <p style={{ fontSize: '12px', color: 'var(--stone)', opacity: 0.7, margin: 0 }}>
            Upgrade to a comprehensive package to include strategic documents and business plans.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Artifact accordion */}
      {filteredArtifacts.length > 0 && (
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
          }}>
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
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
                    borderBottom: isLast ? 'none' : '1px solid var(--whisper)',
                  }}
                >
                  <button
                    onClick={() => toggleArtifact(artifact.id)}
                    style={{
                      width: '100%',
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '14px 20px',
                      backgroundColor: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
                      <span style={{
                        width: '24px', height: '24px',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        backgroundColor: 'color-mix(in srgb, var(--accent) 15%, var(--paper))', color: 'var(--accent)',
                        borderRadius: '6px', fontSize: '12px', fontWeight: 600, flexShrink: 0,
                      }}>{index + 1}</span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{
                          fontSize: '13px', fontWeight: 500, color: 'var(--ink)',
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                        }}>{artifact.title}</div>
                        {artifact.description && (
                          <div style={{
                            fontSize: '12px', color: 'var(--stone)', marginTop: '2px',
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                          }}>{artifact.description}</div>
                        )}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, marginLeft: '12px' }}>
                      <span style={{
                        fontSize: '11px', fontWeight: 500, padding: '3px 8px',
                        backgroundColor: 'var(--paper)', borderRadius: '4px',
                        color: 'var(--stone)', textTransform: 'capitalize',
                      }}>{getTypeLabel(artifact.type || 'other')}</span>
                      {isExpanded ? (
                        <ChevronUp size={16} style={{ color: 'var(--stone)' }} />
                      ) : (
                        <ChevronDown size={16} style={{ color: 'var(--stone)' }} />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div style={{ padding: '0 20px 16px' }}>
                      <ArtifactContentRenderer artifact={artifact} productType={pkg.productType} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Document-type related deliverables (links) */}
      {documentRelated.length > 0 && (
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
          }}>
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
              Related Documents
            </h2>
          </div>
          <div style={{ padding: '12px' }}>
            {documentRelated.map((related) => (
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
                    backgroundColor: 'var(--paper)', border: '1px solid var(--whisper)',
                    borderRadius: '4px', color: 'var(--stone)', textTransform: 'capitalize',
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
