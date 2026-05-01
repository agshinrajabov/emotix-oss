'use client';

import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { TaskDeliveryPackage } from '@/types/deliveryPackage';
import { cleanAgentThinking } from './utils';
import {
  Clock, ExternalLink, Wrench, BookOpen, GitBranch, Archive,
  BarChart3, Shield, BookText, AlertTriangle, ChevronDown, ChevronRight,
} from 'lucide-react';

interface AppendixChapterProps {
  pkg: TaskDeliveryPackage;
}

interface AppendixData {
  toolsUsed?: Array<{
    toolName: string;
    displayName: string;
    description?: string;
    deliverableCount: number;
    executionTime?: number;
  }>;
  sources?: Array<{
    title: string;
    url?: string;
    type: string;
  }>;
  methodologyDetail?: string;
  methodologyNarrative?: string;
  processingTimeline?: Array<{
    phase: string;
    startTime?: string;
    endTime?: string;
    startedAt?: string;
    completedAt?: string;
    duration?: number;
    toolsUsed?: string[];
  }>;
  totalProcessingTime?: number;
  participantCount?: number;
  competitorCount?: number;
  dataQualityAssessment?: {
    overall: number;
    dimensions: Array<{ label: string; score: number; maxScore: number }>;
  };
  glossary?: Array<{ term: string; definition: string }>;
  confidenceLevels?: Array<{
    artifactTitle: string;
    artifactType: string;
    confidence: 'high' | 'medium' | 'low';
    reasoning?: string;
  }>;
  limitations?: string[];
}

const markdownComponents = {
  p: ({ children }: any) => <p style={{ marginBottom: '12px' }}>{children}</p>,
  h1: ({ children }: any) => <h1 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '12px', color: 'var(--ink)' }}>{children}</h1>,
  h2: ({ children }: any) => <h2 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '10px', marginTop: '20px', color: 'var(--ink)' }}>{children}</h2>,
  h3: ({ children }: any) => <h3 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '8px', marginTop: '16px', color: 'var(--ink)' }}>{children}</h3>,
  ul: ({ children }: any) => <ul style={{ paddingLeft: '24px', marginBottom: '12px', listStyleType: 'disc' }}>{children}</ul>,
  ol: ({ children }: any) => <ol style={{ paddingLeft: '24px', marginBottom: '12px' }}>{children}</ol>,
  li: ({ children }: any) => <li style={{ marginBottom: '6px' }}>{children}</li>,
  strong: ({ children }: any) => <strong style={{ fontWeight: 600, color: 'var(--ink)' }}>{children}</strong>,
  code: ({ children }: any) => <code style={{ fontSize: '13px', padding: '2px 6px', backgroundColor: 'var(--paper)', borderRadius: '4px', color: 'var(--accent)' }}>{children}</code>,
  hr: () => <hr style={{ border: 'none', borderTop: '1px solid var(--whisper)', margin: '20px 0' }} />,
  blockquote: ({ children }: any) => <blockquote style={{ borderLeft: '3px solid var(--accent)', paddingLeft: '16px', margin: '12px 0', color: 'var(--stone)', fontStyle: 'italic' }}>{children}</blockquote>,
};

const sectionCard = {
  backgroundColor: 'var(--paper)',
  border: '1px solid var(--whisper)',
  borderRadius: '12px',
  overflow: 'hidden' as const,
};

const sectionHeader = {
  padding: '16px 20px',
  borderBottom: '1px solid var(--whisper)',
  backgroundColor: 'var(--paper)',
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
};

function getConfidenceColor(level: string) {
  if (level === 'high') return { bg: 'rgba(16, 185, 129, 0.12)', text: 'var(--success)' };
  if (level === 'medium') return { bg: 'rgba(245, 158, 11, 0.12)', text: 'var(--warning)' };
  return { bg: 'rgba(239, 68, 68, 0.12)', text: 'var(--error)' };
}

function getSourceTypeBadgeColor(type: string) {
  const lower = type.toLowerCase();
  if (lower.includes('academic') || lower.includes('research')) return { bg: '#eff6ff', text: '#1e40af' };
  if (lower.includes('web') || lower.includes('article')) return { bg: '#f0fdf4', text: '#15803d' };
  if (lower.includes('competitor')) return { bg: '#fef3c7', text: '#92400e' };
  if (lower.includes('documentation') || lower.includes('api')) return { bg: '#fef3c7', text: '#92400e' };
  return { bg: '#f3f4f6', text: '#374151' };
}

function formatDuration(ms: number) {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}m`;
}

export function AppendixChapter({ pkg }: AppendixChapterProps) {
  const appendixData = pkg.customSections?.appendixData as AppendixData | undefined;
  const cleanedMethodology = cleanAgentThinking(pkg.methodology || '');
  const [glossaryOpen, setGlossaryOpen] = useState(true);

  const projectName = pkg.title || pkg.task?.title || '';

  if (!appendixData && !cleanedMethodology.trim()) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <section style={{ ...sectionCard, padding: '40px 24px', textAlign: 'center' }}>
          <Archive size={32} style={{ color: 'var(--stone)', opacity: 0.5, marginBottom: '16px' }} />
          <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)', margin: '0 0 8px 0' }}>
            No appendix content yet
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--stone)', lineHeight: 1.6, maxWidth: '420px', margin: '0 auto 16px' }}>
            This tab shows methodology details, tools used, and data sources.
            {projectName
              ? ` For "${projectName}", no supplementary data was generated.`
              : ' No methodology details or reference data are available for this deliverable.'}
          </p>
        </section>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>

      {/* Methodology Narrative (replaces the old 1-line methodologyDetail) */}
      {(appendixData?.methodologyNarrative || appendixData?.methodologyDetail) && (
        <section style={sectionCard}>
          <div style={sectionHeader}>
            <BookOpen size={16} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
              Research Methodology
            </h2>
          </div>
          <div style={{ padding: '20px' }}>
            <div style={{ color: 'var(--stone)', fontSize: '14px', lineHeight: 1.7 }}>
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                {appendixData?.methodologyNarrative || appendixData?.methodologyDetail || ''}
              </ReactMarkdown>
            </div>
          </div>
        </section>
      )}

      {/* Data Quality Assessment */}
      {appendixData?.dataQualityAssessment && (
        <section style={sectionCard}>
          <div style={sectionHeader}>
            <BarChart3 size={16} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
              Data Quality Assessment
            </h2>
            <span style={{
              marginLeft: 'auto',
              fontSize: '13px',
              fontWeight: 700,
              color: appendixData.dataQualityAssessment.overall >= 70 ? 'var(--success)' : appendixData.dataQualityAssessment.overall >= 40 ? 'var(--warning)' : 'var(--error)',
            }}>
              {appendixData.dataQualityAssessment.overall}%
            </span>
          </div>
          <div style={{ padding: '20px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {appendixData.dataQualityAssessment.dimensions.map((dim, idx) => (
                <div key={idx}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--ink)' }}>{dim.label}</span>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--stone)' }}>{dim.score}/{dim.maxScore}</span>
                  </div>
                  <div style={{
                    height: '8px',
                    backgroundColor: 'var(--whisper)',
                    borderRadius: '4px',
                    overflow: 'hidden',
                  }}>
                    <div style={{
                      height: '100%',
                      width: `${(dim.score / dim.maxScore) * 100}%`,
                      backgroundColor: dim.score >= 70 ? 'var(--success)' : dim.score >= 40 ? 'var(--warning)' : 'var(--error)',
                      borderRadius: '4px',
                      transition: 'width 0.3s ease',
                    }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Confidence Levels */}
      {appendixData?.confidenceLevels && appendixData.confidenceLevels.length > 0 && (
        <section style={sectionCard}>
          <div style={sectionHeader}>
            <Shield size={16} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
              Confidence Levels
            </h2>
          </div>
          <div style={{ padding: '20px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {appendixData.confidenceLevels.map((item, idx) => {
                const colors = getConfidenceColor(item.confidence);
                return (
                  <div key={idx} style={{
                    padding: '12px 16px',
                    border: '1px solid var(--whisper)',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                  }}>
                    <span style={{
                      fontSize: '10px',
                      fontWeight: 600,
                      color: colors.text,
                      backgroundColor: colors.bg,
                      padding: '3px 8px',
                      borderRadius: '4px',
                      textTransform: 'uppercase',
                    }}>
                      {item.confidence}
                    </span>
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--ink)' }}>
                        {item.artifactTitle}
                      </span>
                      {item.reasoning && (
                        <p style={{ fontSize: '12px', color: 'var(--stone)', margin: '2px 0 0 0' }}>
                          {item.reasoning}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Tools & Methods */}
      {appendixData?.toolsUsed && appendixData.toolsUsed.length > 0 && (
        <section style={sectionCard}>
          <div style={sectionHeader}>
            <Wrench size={16} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
              Tools & Methods
            </h2>
          </div>
          <div style={{ padding: '20px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
              {appendixData.toolsUsed.map((tool, idx) => (
                <div key={idx} style={{ padding: '16px', backgroundColor: 'var(--paper)', border: '1px solid var(--whisper)', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '8px' }}>
                    <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>{tool.displayName}</h3>
                    <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--accent)', backgroundColor: 'color-mix(in srgb, var(--accent) 10%, var(--paper))', padding: '2px 8px', borderRadius: '4px' }}>
                      {tool.deliverableCount} {tool.deliverableCount === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                  {tool.description && (
                    <p style={{ fontSize: '12px', color: 'var(--stone)', lineHeight: 1.5, margin: '0 0 8px 0' }}>{tool.description}</p>
                  )}
                  {tool.executionTime !== undefined && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--stone)' }}>
                      <Clock size={12} />
                      <span>{formatDuration(tool.executionTime)}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Sources & References */}
      {appendixData?.sources && appendixData.sources.length > 0 && (
        <section style={sectionCard}>
          <div style={sectionHeader}>
            <BookOpen size={16} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
              Sources & References
            </h2>
          </div>
          <div style={{ padding: '20px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {appendixData.sources.map((source, idx) => {
                const badgeColor = getSourceTypeBadgeColor(source.type);
                return (
                  <div key={idx} style={{ padding: '12px 16px', backgroundColor: 'var(--paper)', border: '1px solid var(--whisper)', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span style={{ fontSize: '10px', fontWeight: 600, color: badgeColor.text, backgroundColor: badgeColor.bg, padding: '3px 8px', borderRadius: '4px', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
                      {source.type}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h3 style={{ fontSize: '13px', fontWeight: 500, color: 'var(--ink)', margin: 0 }}>{source.title}</h3>
                    </div>
                    {source.url && (
                      <a href={source.url} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--accent)', textDecoration: 'none', whiteSpace: 'nowrap' }}>
                        View <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Glossary (collapsible) */}
      {appendixData?.glossary && appendixData.glossary.length > 0 && (
        <section style={sectionCard}>
          <button
            onClick={() => setGlossaryOpen(!glossaryOpen)}
            style={{
              ...sectionHeader,
              width: '100%',
              cursor: 'pointer',
              border: 'none',
              borderBottom: glossaryOpen ? '1px solid var(--whisper)' : 'none',
            }}
          >
            <BookText size={16} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0, flex: 1, textAlign: 'left' }}>
              Glossary
            </h2>
            <span style={{ fontSize: '11px', color: 'var(--stone)' }}>{appendixData.glossary.length} terms</span>
            {glossaryOpen ? <ChevronDown size={14} style={{ color: 'var(--stone)' }} /> : <ChevronRight size={14} style={{ color: 'var(--stone)' }} />}
          </button>
          {glossaryOpen && (
            <div style={{ padding: '20px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {[...appendixData.glossary].sort((a, b) => a.term.localeCompare(b.term)).map((entry, idx) => (
                  <div key={idx} style={{ paddingBottom: idx < appendixData.glossary!.length - 1 ? '12px' : 0, borderBottom: idx < appendixData.glossary!.length - 1 ? '1px solid var(--whisper)' : 'none' }}>
                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)' }}>{entry.term}</span>
                    <p style={{ fontSize: '13px', color: 'var(--stone)', margin: '4px 0 0 0', lineHeight: 1.5 }}>{entry.definition}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Limitations */}
      {appendixData?.limitations && appendixData.limitations.length > 0 && (
        <section style={{
          ...sectionCard,
          borderColor: 'rgba(245, 158, 11, 0.3)',
          backgroundColor: 'rgba(245, 158, 11, 0.03)',
        }}>
          <div style={sectionHeader}>
            <AlertTriangle size={16} style={{ color: 'var(--warning)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
              Research Limitations
            </h2>
          </div>
          <div style={{ padding: '20px' }}>
            <ul style={{ margin: 0, paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {appendixData.limitations.map((limitation, idx) => (
                <li key={idx} style={{ fontSize: '13px', color: 'var(--stone)', lineHeight: 1.6 }}>
                  {limitation}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Processing Timeline */}
      {appendixData?.processingTimeline && appendixData.processingTimeline.length > 0 && (
        <section style={sectionCard}>
          <div style={sectionHeader}>
            <GitBranch size={16} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
              Processing Timeline
            </h2>
            {appendixData.totalProcessingTime !== undefined && (
              <span style={{ fontSize: '11px', color: 'var(--stone)', marginLeft: 'auto' }}>
                Total: {formatDuration(appendixData.totalProcessingTime)}
              </span>
            )}
          </div>
          <div style={{ padding: '20px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {appendixData.processingTimeline.map((phase, idx) => {
                const startTime = phase.startTime || phase.startedAt;
                const endTime = phase.endTime || phase.completedAt;
                return (
                  <div key={idx} style={{ padding: '12px 16px', backgroundColor: 'var(--paper)', border: '1px solid var(--whisper)', borderLeft: '3px solid var(--accent)', borderRadius: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>{phase.phase}</h3>
                      {phase.duration !== undefined && (
                        <span style={{ fontSize: '12px', color: 'var(--stone)', fontWeight: 500 }}>{formatDuration(phase.duration)}</span>
                      )}
                    </div>
                    {startTime && endTime && (
                      <div style={{ fontSize: '11px', color: 'var(--stone)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={11} />
                        <span>{new Date(startTime).toLocaleTimeString()} &rarr; {new Date(endTime).toLocaleTimeString()}</span>
                      </div>
                    )}
                    {phase.toolsUsed && phase.toolsUsed.length > 0 && (
                      <div style={{ marginTop: '8px', display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                        {phase.toolsUsed.map((tool, toolIdx) => (
                          <span key={toolIdx} style={{ fontSize: '10px', color: 'var(--stone)', backgroundColor: '#f9fafb', padding: '2px 6px', borderRadius: '3px', border: '1px solid var(--whisper)' }}>
                            {tool}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Fallback: Legacy Methodology Section */}
      {!appendixData && cleanedMethodology.trim() && (
        <section style={sectionCard}>
          <div style={sectionHeader}>
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>Methodology</h2>
          </div>
          <div style={{ padding: '20px' }}>
            <div style={{ color: 'var(--stone)', fontSize: '14px', lineHeight: 1.7 }}>
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                {cleanedMethodology}
              </ReactMarkdown>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
