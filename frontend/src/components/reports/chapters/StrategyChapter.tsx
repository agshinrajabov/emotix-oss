'use client';

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Target, ArrowRight, Network, Compass, TrendingUp, DollarSign,
  Rocket, BarChart2, Shield, FileText,
} from 'lucide-react';
import { TaskDeliveryPackage, DynamicSection, DynamicSectionItem } from '@/types/deliveryPackage';
import { cleanAgentThinking, TECHNICAL_DIAGRAM_TYPES } from './utils';
import { ArtifactContentRenderer } from './ArtifactContentRenderer';

const sanitizeRecommendation = (text: string): string => {
  if (!text || typeof text !== 'string') return '';
  let cleaned = cleanAgentThinking(text);
  return cleaned
    .replace(/^[\s\.\-\*\d\#\)]+\s*/g, '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/^\s*:\s*/g, '')
    .trim();
};

type Priority = 'high' | 'medium' | 'low';

const PRIORITY_CONFIG: Record<Priority, { color: string; bg: string; border: string }> = {
  high: { color: 'var(--error)', bg: 'rgba(239, 68, 68, 0.10)', border: 'var(--error)' },
  medium: { color: 'var(--warning)', bg: 'rgba(245, 158, 11, 0.10)', border: 'var(--warning)' },
  low: { color: 'var(--success)', bg: 'rgba(16, 185, 129, 0.10)', border: 'var(--success)' },
};

const STRATEGY_ICON_MAP: Record<string, any> = {
  'trending-up': TrendingUp, 'dollar-sign': DollarSign, 'rocket': Rocket,
  'bar-chart-2': BarChart2, 'shield': Shield, 'target': Target,
  'file-text': FileText, 'compass': Compass, 'network': Network,
};

const getStrategyIcon = (name?: string) => STRATEGY_ICON_MAP[name || ''] || FileText;

const getStrategyTagColors = (tag: string): { bg: string; text: string } => {
  const lower = tag.toLowerCase().replace(/_/g, ' ');
  if (/critical|high.?impact|high.?risk/.test(lower)) return { bg: 'rgba(239, 68, 68, 0.12)', text: 'var(--error)' };
  if (/medium|moderate/.test(lower)) return { bg: 'rgba(245, 158, 11, 0.12)', text: 'var(--warning)' };
  if (/low|quick.?win/.test(lower)) return { bg: 'rgba(16, 185, 129, 0.12)', text: 'var(--success)' };
  if (/growth|opportunity/.test(lower)) return { bg: 'rgba(59, 130, 246, 0.12)', text: 'var(--info)' };
  return { bg: 'var(--whisper)', text: 'var(--stone)' };
};

function extractPriority(text: string): Priority {
  const lower = text.toLowerCase();
  if (/\b(critical|urgent|immediate|high.?priority|must.?have|p0|p1)\b/.test(lower)) return 'high';
  if (/\b(low.?priority|nice.?to.?have|optional|long.?term|future|p3|p4)\b/.test(lower)) return 'low';
  return 'medium';
}

interface StrategyChapterProps {
  pkg: TaskDeliveryPackage;
}

export function StrategyChapter({ pkg }: StrategyChapterProps) {
  // Get technical diagram artifacts
  let technicalArtifacts = [];

  if (pkg.metadata?.chapterArtifacts?.strategy) {
    // New packages: use chapterArtifacts mapping
    const strategyArtifactIds = pkg.metadata.chapterArtifacts.strategy.map(s => s.artifactId);
    technicalArtifacts = pkg.artifacts?.filter(a => strategyArtifactIds.includes(a.id)) || [];
  } else {
    // Old packages: filter by TECHNICAL_DIAGRAM_TYPES
    technicalArtifacts = pkg.artifacts?.filter(a =>
      TECHNICAL_DIAGRAM_TYPES.includes(a.type?.toLowerCase() || '')
    ) || [];
  }

  // Filter strategy-targeted dynamic sections
  const strategySections: DynamicSection[] = (pkg.dynamicSections || [])
    .filter((s: DynamicSection) => s.targetChapter === 'strategy');

  const projectName = pkg.title || pkg.task?.title || '';
  const hasRecommendations = pkg.recommendations && pkg.recommendations.length > 0;
  const hasContent = !!(hasRecommendations || technicalArtifacts.length > 0 || strategySections.length > 0);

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
          <Compass size={32} style={{ color: 'var(--stone)', opacity: 0.5, marginBottom: '16px' }} />
          <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)', margin: '0 0 8px 0' }}>
            No strategy content yet
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--stone)', lineHeight: 1.6, maxWidth: '420px', margin: '0 auto 16px' }}>
            This tab shows technical architecture diagrams and strategic recommendations.
            {projectName
              ? ` For "${projectName}", no strategic analysis was generated as part of this deliverable.`
              : ' No architecture diagrams or recommendations are available for this deliverable.'}
          </p>
          <p style={{ fontSize: '12px', color: 'var(--stone)', opacity: 0.7, margin: 0 }}>
            Upgrade to a comprehensive package to include strategic recommendations and architecture diagrams.
          </p>
        </section>
      )}

      {/* Recommendations */}
      {pkg.recommendations && pkg.recommendations.length > 0 && (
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
            <Target size={16} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>Recommendations</h2>
            <span style={{
              marginLeft: 'auto',
              fontSize: '11px', fontWeight: 500, padding: '3px 8px',
              backgroundColor: 'color-mix(in srgb, var(--accent) 15%, var(--paper))', borderRadius: '10px', color: 'var(--accent)',
            }}>
              {pkg.recommendations.length} items
            </span>
          </div>
          {/* Implementation Roadmap — priority distribution bar */}
          {pkg.recommendations.length >= 3 && (() => {
            const priorities = pkg.recommendations
              .map(r => extractPriority(sanitizeRecommendation(r)))
              .filter(Boolean);
            const counts = { high: 0, medium: 0, low: 0 };
            priorities.forEach(p => counts[p]++);
            const total = priorities.length;
            if (total === 0) return null;

            return (
              <div style={{ padding: '16px 20px 0 20px' }}>
                <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--stone)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Implementation Roadmap
                </div>
                <div style={{ display: 'flex', height: '6px', borderRadius: '3px', overflow: 'hidden', gap: '2px' }}>
                  {counts.high > 0 && <div style={{ flex: counts.high, backgroundColor: 'var(--error)', borderRadius: '3px' }} />}
                  {counts.medium > 0 && <div style={{ flex: counts.medium, backgroundColor: 'var(--warning)', borderRadius: '3px' }} />}
                  {counts.low > 0 && <div style={{ flex: counts.low, backgroundColor: 'var(--success)', borderRadius: '3px' }} />}
                </div>
                <div style={{ display: 'flex', gap: '16px', marginTop: '6px', fontSize: '11px', color: 'var(--stone)' }}>
                  {counts.high > 0 && <span>{counts.high} high priority</span>}
                  {counts.medium > 0 && <span>{counts.medium} medium</span>}
                  {counts.low > 0 && <span>{counts.low} low</span>}
                </div>
              </div>
            );
          })()}
          <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {pkg.recommendations.map((rec, i) => {
              const cleanRec = sanitizeRecommendation(rec);
              if (!cleanRec) return null;

              const priority = extractPriority(cleanRec);
              const pConfig = PRIORITY_CONFIG[priority];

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
                  border: '1px solid var(--whisper)',
                  borderLeft: `3px solid ${pConfig.border}`,
                  borderRadius: '10px',
                  backgroundColor: 'var(--paper)',
                  display: 'flex', alignItems: 'flex-start', gap: '14px',
                }}>
                  <span style={{
                    width: '28px', height: '28px',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    backgroundColor: 'color-mix(in srgb, var(--accent) 15%, var(--paper))', color: 'var(--accent)',
                    borderRadius: '8px', fontSize: '13px', fontWeight: 700, flexShrink: 0,
                  }}>{i + 1}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: title ? '6px' : '0' }}>
                      {title && (
                        <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', lineHeight: 1.4, flex: 1 }}>
                          {title}
                        </div>
                      )}
                      <span style={{
                        fontSize: '10px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em',
                        padding: '2px 8px', borderRadius: '10px', flexShrink: 0,
                        backgroundColor: pConfig.bg, color: pConfig.color,
                      }}>
                        {priority}
                      </span>
                    </div>
                    {title && body ? (
                      <div style={{ fontSize: '13px', color: 'var(--stone)', lineHeight: 1.6 }}>
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
                      </div>
                    ) : title && !body ? (
                      <div style={{ fontSize: '13px', color: 'var(--stone)', lineHeight: 1.6, fontStyle: 'italic', opacity: 0.6 }}>
                        Details pending — regenerate report for full content.
                      </div>
                    ) : (
                      <div style={{ fontSize: '14px', color: 'var(--stone)', lineHeight: 1.6 }}>
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{rec}</ReactMarkdown>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Next Steps */}
      {pkg.nextSteps && pkg.nextSteps.length > 0 && (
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
            <ArrowRight size={16} style={{ color: 'var(--stone)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>Next Steps</h2>
          </div>
          <div style={{ padding: '20px' }}>
            <ul style={{ margin: 0, paddingLeft: '20px', color: 'var(--stone)', fontSize: '14px', lineHeight: 1.7 }}>
              {pkg.nextSteps.map((step, i) => (
                <li key={i} style={{ marginBottom: '8px' }}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{step}</ReactMarkdown>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Technical Architecture */}
      {technicalArtifacts.length > 0 && (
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
            <Network size={16} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>Technical Architecture</h2>
            <span style={{
              marginLeft: 'auto',
              fontSize: '11px', fontWeight: 500, padding: '3px 8px',
              backgroundColor: 'color-mix(in srgb, var(--accent) 15%, var(--paper))', borderRadius: '10px', color: 'var(--accent)',
            }}>
              {technicalArtifacts.length} {technicalArtifacts.length === 1 ? 'diagram' : 'diagrams'}
            </span>
          </div>
          <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {technicalArtifacts.map((artifact) => (
              <div key={artifact.id}>
                <h3 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', marginBottom: '12px' }}>
                  {artifact.title}
                </h3>
                <ArtifactContentRenderer artifact={artifact} productType={pkg.productType} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Strategy Dynamic Sections (Market Opportunity, Business Model, GTM, KPIs, Risk) */}
      {strategySections.map((section) => {
        const SectionIcon = getStrategyIcon(section.icon);
        const accentColor = section.color || 'var(--accent)';

        return (
          <section key={section.id} style={{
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
              <SectionIcon size={16} style={{ color: accentColor }} />
              <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
                {section.title}
              </h2>
              <span style={{
                marginLeft: 'auto',
                fontSize: '11px', fontWeight: 500, padding: '3px 8px',
                backgroundColor: `color-mix(in srgb, ${accentColor} 15%, var(--paper))`,
                borderRadius: '10px', color: accentColor,
              }}>
                {section.items.length} {section.items.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            <div style={{
              padding: '20px',
              display: section.type === 'grid' ? 'grid' : 'block',
              gridTemplateColumns: section.type === 'grid' ? 'repeat(auto-fill, minmax(280px, 1fr))' : 'none',
              gap: '16px',
            }}>
              {section.items.map((item: string | DynamicSectionItem, i: number) => {
                const isString = typeof item === 'string';
                const title = isString ? undefined : (item as DynamicSectionItem).title;
                const body = isString ? item : (item as DynamicSectionItem).body;
                const tag = isString ? undefined : (item as DynamicSectionItem).tag;

                if (section.type === 'bullets') {
                  return (
                    <div key={i} style={{
                      display: 'flex', gap: '10px',
                      marginBottom: i === section.items.length - 1 ? 0 : '12px',
                      fontSize: '14px', lineHeight: 1.6, color: 'var(--stone)',
                    }}>
                      <div style={{ marginTop: '8px', width: '4px', height: '4px', borderRadius: '50%', backgroundColor: accentColor, flexShrink: 0 }} />
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
                    </div>
                  );
                }

                return (
                  <div key={i} style={{
                    padding: section.type === 'grid' ? '16px' : '0',
                    border: section.type === 'grid' ? '1px solid var(--whisper)' : 'none',
                    borderRadius: section.type === 'grid' ? '10px' : '0',
                    backgroundColor: section.type === 'grid' ? 'var(--paper)' : 'transparent',
                    marginBottom: section.type === 'grid' ? '0' : (i === section.items.length - 1 ? 0 : '16px'),
                  }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                      {section.type === 'list' && (
                        <span style={{
                          width: '24px', height: '24px',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          backgroundColor: `color-mix(in srgb, ${accentColor} 15%, var(--paper))`,
                          color: accentColor,
                          borderRadius: '6px', fontSize: '11px', fontWeight: 700, flexShrink: 0,
                        }}>{i + 1}</span>
                      )}
                      <div style={{ flex: 1 }}>
                        {title && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                            <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)' }}>{title}</span>
                            {tag && (() => {
                              const { bg, text: textColor } = getStrategyTagColors(tag);
                              const displayLabel = tag.replace(/_/g, ' ').split(' ')
                                .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
                              return (
                                <span style={{
                                  fontSize: '10px', backgroundColor: bg, padding: '2px 6px',
                                  borderRadius: '4px', textTransform: 'uppercase', letterSpacing: '0.02em',
                                  fontWeight: 600, color: textColor,
                                }}>{displayLabel}</span>
                              );
                            })()}
                          </div>
                        )}
                        {body ? (
                          <div style={{ fontSize: '14px', color: 'var(--stone)', lineHeight: 1.6 }}>
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
                          </div>
                        ) : title ? (
                          <div style={{ fontSize: '13px', color: 'var(--stone)', lineHeight: 1.6, fontStyle: 'italic', opacity: 0.6 }}>
                            Details pending — regenerate report for full content.
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
