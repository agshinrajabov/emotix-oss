'use client';

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  FileText, CheckCircle, Lightbulb, Quote, Activity, Users,
  Target, Globe, ClipboardList, User, Search, ExternalLink,
  TrendingUp, TrendingDown,
} from 'lucide-react';
import { TaskDeliveryPackage, DynamicSection, DynamicSectionItem } from '@/types/deliveryPackage';
import { ResearchMetrics } from './ResearchMetrics';

const getIconByName = (name?: string) => {
  const iconMap: Record<string, any> = {
    'file-text': FileText, 'check-circle': CheckCircle, 'lightbulb': Lightbulb,
    'quote': Quote, 'users': Users, 'activity': Activity,
  };
  return iconMap[name || ''] || FileText;
};

const getTagColors = (tag: string): { bg: string; text: string } => {
  if (/^critical/.test(tag)) return { bg: 'rgba(239, 68, 68, 0.12)', text: 'var(--error)' };
  if (/^high/.test(tag)) return { bg: 'rgba(245, 158, 11, 0.15)', text: 'var(--warning)' };
  if (/^medium/.test(tag)) return { bg: 'rgba(245, 158, 11, 0.12)', text: 'var(--warning)' };
  if (/^low/.test(tag)) return { bg: 'rgba(16, 185, 129, 0.12)', text: 'var(--success)' };
  if (/^immediate/.test(tag)) return { bg: 'rgba(239, 68, 68, 0.12)', text: 'var(--error)' };
  if (/^planned/.test(tag)) return { bg: 'rgba(59, 130, 246, 0.12)', text: 'var(--info)' };
  if (/^ongoing/.test(tag)) return { bg: 'rgba(97, 114, 243, 0.12)', text: 'var(--accent)' };
  if (/^positive/.test(tag)) return { bg: 'rgba(16, 185, 129, 0.12)', text: 'var(--success)' };
  if (/^negative/.test(tag)) return { bg: 'rgba(239, 68, 68, 0.12)', text: 'var(--error)' };
  if (/usability|ux/.test(tag)) return { bg: 'rgba(59, 130, 246, 0.12)', text: 'var(--info)' };
  if (/accessibility/.test(tag)) return { bg: 'rgba(97, 114, 243, 0.12)', text: 'var(--accent)' };
  if (/conversion/.test(tag)) return { bg: 'rgba(245, 158, 11, 0.12)', text: 'var(--warning)' };
  if (/engagement/.test(tag)) return { bg: 'rgba(59, 130, 246, 0.1)', text: 'var(--info)' };
  if (/mobile/.test(tag)) return { bg: 'rgba(16, 185, 129, 0.1)', text: 'var(--success)' };
  if (/design|visual/.test(tag)) return { bg: 'rgba(59, 130, 246, 0.1)', text: 'var(--info)' };
  return { bg: 'var(--whisper)', text: 'var(--stone)' };
};

const RESEARCH_TYPE_CONFIG: Record<string, { label: string; icon: any; badgeLabel: string }> = {
  'interviews': { label: 'Interview Findings', icon: Users, badgeLabel: 'interviews' },
  'competitive_analysis': { label: 'Competitive Analysis', icon: Target, badgeLabel: 'competitors' },
  'competitors': { label: 'Competitive Analysis', icon: Target, badgeLabel: 'competitors' },
  'surveys': { label: 'Survey Results', icon: ClipboardList, badgeLabel: 'responses' },
  'web_research': { label: 'Market Research', icon: Globe, badgeLabel: 'sources' },
  'personas': { label: 'User Personas', icon: User, badgeLabel: 'personas' },
};

/** Parse pipe-delimited competitor body from backend dynamicSections */
const parseCompetitorBody = (body: string) => {
  const parts = body.split(' | ');
  let description = '';
  let website = '';
  let pricing = '';
  let strengths: string[] = [];
  let weaknesses: string[] = [];
  let marketData = '';

  for (const part of parts) {
    const t = part.trim();
    if (t.startsWith('🔗 ')) {
      website = t.slice(2).trim();
    } else if (t.startsWith('💰 ')) {
      pricing = t.slice(2).trim();
    } else if (t.startsWith('Strengths: ')) {
      strengths = t.replace('Strengths: ', '').split(', ').filter(Boolean);
    } else if (t.startsWith('Weaknesses: ')) {
      weaknesses = t.replace('Weaknesses: ', '').split(', ').filter(Boolean);
    } else if (t.startsWith('📊 ')) {
      marketData = t.slice(2).trim();
    } else if (!description && t.length > 0) {
      description = t;
    }
  }
  return { description, website, pricing, strengths, weaknesses, marketData };
};

const POSITION_STYLES: Record<string, { label: string; bg: string; color: string }> = {
  'market-leader': { label: 'Market Leader', bg: 'rgba(16, 185, 129, 0.12)', color: 'var(--success)' },
  'challenger': { label: 'Challenger', bg: 'rgba(59, 130, 246, 0.12)', color: 'var(--info)' },
  'niche': { label: 'Niche Player', bg: 'rgba(97, 114, 243, 0.12)', color: 'var(--accent)' },
  'follower': { label: 'Follower', bg: 'var(--whisper)', color: 'var(--stone)' },
};

interface ResearchChapterProps {
  pkg: TaskDeliveryPackage;
}

export function ResearchChapter({ pkg }: ResearchChapterProps) {
  const projectName = pkg.title || pkg.task?.title || '';
  const hasKeyFindings = pkg.keyFindings && pkg.keyFindings.length > 0;
  const hasInsights = pkg.insights && pkg.insights.length > 0;

  // Group dynamic sections by researchType for structured rendering
  const grouped = new Map<string, DynamicSection[]>();
  const ungrouped: DynamicSection[] = [];

  for (const section of (pkg.dynamicSections || [])) {
    if (section.targetChapter === 'strategy') continue; // Strategy sections render in StrategyChapter
    const rt = (section as any).researchType;
    if (rt && RESEARCH_TYPE_CONFIG[rt]) {
      const list = grouped.get(rt) || [];
      list.push(section);
      grouped.set(rt, list);
    } else {
      ungrouped.push(section);
    }
  }

  const hasDynamicSections = grouped.size > 0 || ungrouped.length > 0;
  const hasContent = !!(hasDynamicSections || hasKeyFindings || hasInsights);

  const renderSectionCard = (section: DynamicSection) => {
    const SectionIcon = getIconByName(section.icon);
    const accentColor = section.color || 'var(--stone)';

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
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
        }}>
          <SectionIcon size={16} style={{ color: accentColor }} />
          <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
            {section.title}
          </h2>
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
                      backgroundColor: 'var(--whisper)', color: 'var(--stone)',
                      borderRadius: '6px', fontSize: '11px', fontWeight: 700, flexShrink: 0,
                    }}>{i + 1}</span>
                  )}
                  <div style={{ flex: 1 }}>
                    {title && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                        <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)' }}>
                          {tag ? title.replace(/\s*\((?:Critical|High|Medium|Low|Immediate|Planned|Ongoing|critical|high|medium|low|immediate|planned|ongoing)[^)]*\)\s*$/i, '').trim() : title}
                        </span>
                        {tag && (() => {
                          const normalizedTag = tag.toLowerCase().replace(/_/g, ' ').trim();
                          const { bg, text: textColor } = getTagColors(normalizedTag);
                          const displayLabel = normalizedTag.replace(/\bpriority\b/, '').trim()
                            .split(' ').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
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
  };

  // Build position map from customSections.competitiveLandscape
  const positionMap = new Map<string, string>();
  const landscape = pkg.customSections?.competitiveLandscape;
  if (landscape?.competitors && Array.isArray(landscape.competitors)) {
    landscape.competitors.forEach((c: any) => {
      if (c.name && c.position) positionMap.set(c.name.toLowerCase(), c.position);
    });
  }

  const renderCompetitorSection = (sections: DynamicSection[]) => {
    // Collect all competitor items from all sections in this group
    const allItems: Array<{ title: string; body: string; tag?: string }> = [];
    for (const section of sections) {
      for (const item of section.items) {
        if (typeof item !== 'string') allItems.push(item as DynamicSectionItem);
      }
    }

    return (
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
        gap: '16px',
      }}>
        {allItems.map((item, i) => {
          const { description, website, pricing, strengths, weaknesses, marketData } =
            parseCompetitorBody(item.body || '');
          const position = positionMap.get((item.title || '').toLowerCase());
          const posStyle = position ? POSITION_STYLES[position] : undefined;
          const initial = (item.title || 'C')[0].toUpperCase();

          return (
            <div key={i} style={{
              border: '1px solid var(--whisper)',
              borderRadius: '12px',
              backgroundColor: 'var(--paper)',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }}>
              {/* Card Header */}
              <div style={{
                padding: '16px 18px',
                borderBottom: '1px solid var(--whisper)',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
              }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  backgroundColor: 'color-mix(in srgb, var(--accent) 12%, var(--paper))',
                  color: 'var(--accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '15px',
                  fontWeight: 700,
                  flexShrink: 0,
                }}>
                  {initial}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--ink)', lineHeight: 1.3 }}>
                    {item.title}
                  </div>
                  {website && (
                    <a
                      href={website.startsWith('http') ? website : `https://${website}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        fontSize: '12px',
                        color: 'var(--accent)',
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                        marginTop: '2px',
                      }}
                    >
                      {website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                      <ExternalLink size={10} />
                    </a>
                  )}
                </div>
                {posStyle && (
                  <span style={{
                    fontSize: '10px',
                    fontWeight: 600,
                    padding: '3px 8px',
                    borderRadius: '6px',
                    backgroundColor: posStyle.bg,
                    color: posStyle.color,
                    textTransform: 'uppercase',
                    letterSpacing: '0.03em',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}>
                    {posStyle.label}
                  </span>
                )}
              </div>

              {/* Card Body */}
              <div style={{ padding: '16px 18px', flex: 1, display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {description && (
                  <p style={{ fontSize: '13px', color: 'var(--stone)', lineHeight: 1.6, margin: 0 }}>
                    {description}
                  </p>
                )}

                {/* Strengths & Weaknesses */}
                {(strengths.length > 0 || weaknesses.length > 0) && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    {strengths.length > 0 && (
                      <div>
                        <div style={{
                          fontSize: '11px',
                          fontWeight: 600,
                          color: 'var(--success)',
                          marginBottom: '6px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}>
                          <TrendingUp size={11} /> Strengths
                        </div>
                        {strengths.map((s, j) => (
                          <div key={j} style={{
                            fontSize: '12px',
                            color: 'var(--stone)',
                            lineHeight: 1.5,
                            paddingLeft: '10px',
                            position: 'relative',
                            marginBottom: '3px',
                          }}>
                            <span style={{
                              position: 'absolute',
                              left: 0,
                              top: '6px',
                              width: '4px',
                              height: '4px',
                              borderRadius: '50%',
                              backgroundColor: 'var(--success)',
                            }} />
                            {s}
                          </div>
                        ))}
                      </div>
                    )}
                    {weaknesses.length > 0 && (
                      <div>
                        <div style={{
                          fontSize: '11px',
                          fontWeight: 600,
                          color: 'var(--error)',
                          marginBottom: '6px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}>
                          <TrendingDown size={11} /> Weaknesses
                        </div>
                        {weaknesses.map((w, j) => (
                          <div key={j} style={{
                            fontSize: '12px',
                            color: 'var(--stone)',
                            lineHeight: 1.5,
                            paddingLeft: '10px',
                            position: 'relative',
                            marginBottom: '3px',
                          }}>
                            <span style={{
                              position: 'absolute',
                              left: 0,
                              top: '6px',
                              width: '4px',
                              height: '4px',
                              borderRadius: '50%',
                              backgroundColor: 'var(--error)',
                            }} />
                            {w}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Card Footer — pricing & market data */}
              {(pricing || marketData) && (
                <div style={{
                  padding: '10px 18px',
                  borderTop: '1px solid var(--whisper)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '16px',
                  flexWrap: 'wrap',
                  fontSize: '11px',
                  color: 'var(--stone)',
                }}>
                  {pricing && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      💰 {pricing}
                    </span>
                  )}
                  {marketData && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      📊 {marketData}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const hasResearchMetrics = !!(pkg.customSections?.researchMetrics?.charts?.length || pkg.customSections?.researchMetrics?.summaryStats?.length);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Research Metrics: Charts & Stats */}
      {hasResearchMetrics && <ResearchMetrics pkg={pkg} />}

      {/* Empty State */}
      {!hasContent && !hasResearchMetrics && (
        <section style={{
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--whisper)',
          borderRadius: '12px',
          padding: '40px 24px',
          textAlign: 'center',
        }}>
          <Search size={32} style={{ color: 'var(--stone)', opacity: 0.5, marginBottom: '16px' }} />
          <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)', margin: '0 0 8px 0' }}>
            No research content yet
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--stone)', lineHeight: 1.6, maxWidth: '420px', margin: '0 auto 16px' }}>
            This tab shows interview findings, competitive analysis, and market research.
            {projectName
              ? ` For "${projectName}", no research data was generated as part of this deliverable.`
              : ' No research findings, insights, or analysis are available for this deliverable.'}
          </p>
          <p style={{ fontSize: '12px', color: 'var(--stone)', opacity: 0.7, margin: 0 }}>
            Upgrade to a comprehensive package to include in-depth research and competitive analysis.
          </p>
        </section>
      )}

      {/* Grouped Dynamic Sections (by researchType) */}
      {Array.from(grouped.entries()).map(([researchType, sections]) => {
        const config = RESEARCH_TYPE_CONFIG[researchType];
        const GroupIcon = config.icon;
        const isCompetitors = researchType === 'competitors' || researchType === 'competitive_analysis';

        // For competitors, count total items across all sections
        const badgeCount = isCompetitors
          ? sections.reduce((sum, s) => sum + s.items.length, 0)
          : sections.length;

        return (
          <div key={researchType} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Subsection Header */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              paddingBottom: '12px',
              borderBottom: '2px solid color-mix(in srgb, var(--accent) 20%, var(--whisper))',
            }}>
              <div style={{
                width: '28px',
                height: '28px',
                borderRadius: '8px',
                backgroundColor: 'color-mix(in srgb, var(--accent) 10%, var(--paper))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <GroupIcon size={14} style={{ color: 'var(--accent)' }} />
              </div>
              <h3 style={{
                fontSize: '15px',
                fontWeight: 700,
                color: 'var(--ink)',
                margin: 0,
                flex: 1,
              }}>
                {config.label}
              </h3>
              <span style={{
                fontSize: '11px',
                fontWeight: 600,
                color: 'var(--stone)',
                backgroundColor: 'var(--whisper)',
                padding: '3px 8px',
                borderRadius: '6px',
                letterSpacing: '0.02em',
              }}>
                {badgeCount} {badgeCount === 1 ? config.badgeLabel.replace(/s$/, '') : config.badgeLabel}
              </span>
            </div>
            {/* Sections within this research type */}
            {isCompetitors ? renderCompetitorSection(sections) : sections.map(renderSectionCard)}
          </div>
        );
      })}

      {/* Ungrouped Dynamic Sections (backward compatibility) */}
      {ungrouped.map(renderSectionCard)}

      {/* Key Findings */}
      {pkg.keyFindings && pkg.keyFindings.length > 0 && (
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
            <CheckCircle size={16} style={{ color: 'var(--success)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>Key Findings</h2>
          </div>
          <div style={{
            padding: '20px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
            gap: '16px',
          }}>
            {pkg.keyFindings.map((finding, i) => {
              // Try multiple separators to extract a descriptive title
              let title = '';
              let body = finding;

              // Try " - " separator first
              const dashParts = finding.split(' - ');
              if (dashParts.length > 1 && dashParts[0].length < 80) {
                title = dashParts[0];
                body = dashParts.slice(1).join(' - ');
              }

              // Try ": " separator
              if (!title) {
                const colonIdx = finding.indexOf(': ');
                if (colonIdx > 0 && colonIdx < 80) {
                  title = finding.substring(0, colonIdx);
                  body = finding.substring(colonIdx + 2);
                }
              }

              // Auto-extract first sentence as title
              if (!title) {
                const sentenceEnd = finding.indexOf('. ');
                if (sentenceEnd > 0 && sentenceEnd < 100) {
                  title = finding.substring(0, sentenceEnd);
                  body = finding.substring(sentenceEnd + 2);
                }
              }

              // Last resort: first 6 words
              if (!title) {
                const words = finding.split(/\s+/);
                if (words.length > 6) {
                  title = words.slice(0, 6).join(' ') + '...';
                  body = finding;
                }
              }

              return (
                <div key={i} style={{
                  padding: '16px',
                  border: '1px solid var(--whisper)',
                  borderRadius: '10px',
                  backgroundColor: 'var(--paper)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    <span style={{
                      width: '28px', height: '28px',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      backgroundColor: 'rgba(16, 185, 129, 0.12)', color: 'var(--success)',
                      borderRadius: '8px', fontSize: '13px', fontWeight: 700, flexShrink: 0,
                    }}>{i + 1}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', marginBottom: '6px', lineHeight: 1.4 }}>
                        {title}
                      </div>
                      <div style={{ fontSize: '13px', color: 'var(--stone)', lineHeight: 1.6 }}>
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Insights */}
      {pkg.insights && pkg.insights.length > 0 && (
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
            <Lightbulb size={16} style={{ color: 'var(--warning)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>Deep Insights</h2>
          </div>
          <div style={{ padding: '20px' }}>
            <ul style={{ margin: 0, paddingLeft: '20px', color: 'var(--stone)', fontSize: '14px', lineHeight: 1.7 }}>
              {pkg.insights.map((insight, i) => (
                <li key={i} style={{ marginBottom: '8px' }}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{insight}</ReactMarkdown>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Custom Sections: Participant Quotes */}
      {pkg.customSections?.participantQuotes?.length > 0 && (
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
            <Quote size={16} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>Key Participant Quotes</h2>
          </div>
          <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {pkg.customSections!.participantQuotes.map((quote: string, i: number) => (
              <div key={i} style={{
                padding: '16px',
                backgroundColor: 'color-mix(in srgb, var(--accent) 5%, var(--paper))',
                borderRadius: '8px',
                borderLeft: '4px solid var(--accent)',
                fontSize: '14px', lineHeight: 1.6, color: 'var(--stone)', fontStyle: 'italic',
              }}>
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{quote}</ReactMarkdown>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Custom Sections: Emotional Journey */}
      {(() => {
        const emotionalJourney = pkg.customSections?.emotionalJourney;
        const genericFallbackPhases = ['Initial Contact', 'Exploration', 'Challenge Discovery', 'Solution Understanding'];
        const isEmotionalJourneyFallback = emotionalJourney?.phases?.length === 4 &&
          emotionalJourney.phases.every((p: any) => genericFallbackPhases.includes(p.phase)) &&
          (!emotionalJourney.painPoints || emotionalJourney.painPoints.length === 0) &&
          (!emotionalJourney.motivations || emotionalJourney.motivations.length === 0);

        if (!emotionalJourney?.phases || isEmotionalJourneyFallback) return null;

        return (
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
              <Activity size={16} style={{ color: 'var(--accent)' }} />
              <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>Emotional Journey</h2>
            </div>
            <div style={{ padding: '20px' }}>
              <div style={{ display: 'flex', gap: '12px', overflowX: 'auto', paddingBottom: '16px' }}>
                {emotionalJourney.phases.map((phase: any, i: number) => (
                  <div key={i} style={{
                    minWidth: '200px', padding: '16px', backgroundColor: 'var(--paper)',
                    borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '8px',
                  }}>
                    <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--ink)' }}>{phase.phase}</div>
                    <div style={{
                      fontSize: '11px', fontWeight: 600, textTransform: 'uppercase',
                      color: phase.sentiment === 'frustrated' ? 'var(--error)' : phase.sentiment === 'engaged' ? 'var(--success)' : 'var(--accent)',
                    }}>
                      {phase.sentiment}
                    </div>
                    {phase.description && (
                      <div style={{ fontSize: '12px', color: 'var(--stone)', lineHeight: 1.5 }}>{phase.description}</div>
                    )}
                  </div>
                ))}
              </div>
              {(emotionalJourney.painPoints || emotionalJourney.motivations) && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginTop: '20px' }}>
                  {emotionalJourney.painPoints?.length > 0 && (
                    <div>
                      <h3 style={{ fontSize: '12px', fontWeight: 600, color: 'var(--error)', marginBottom: '8px' }}>Pain Points</h3>
                      <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '13px', color: 'var(--stone)' }}>
                        {emotionalJourney.painPoints.map((pp: string, i: number) => <li key={i} style={{ marginBottom: '4px' }}>{pp}</li>)}
                      </ul>
                    </div>
                  )}
                  {emotionalJourney.motivations?.length > 0 && (
                    <div>
                      <h3 style={{ fontSize: '12px', fontWeight: 600, color: 'var(--success)', marginBottom: '8px' }}>Motivations</h3>
                      <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '13px', color: 'var(--stone)' }}>
                        {emotionalJourney.motivations.map((m: string, i: number) => <li key={i} style={{ marginBottom: '4px' }}>{m}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        );
      })()}

      {/* Custom Sections: Participant Profiles */}
      {(() => {
        const participantProfiles = pkg.customSections?.participantProfiles;
        const hasRealProfiles = participantProfiles?.some((p: any) =>
          (p.name && p.name !== 'Anonymous') ||
          (p.painPoints && p.painPoints.length > 0) ||
          (p.motivations && p.motivations.length > 0) ||
          (p.background && p.background.trim())
        );

        if (!participantProfiles?.length || !hasRealProfiles) return null;

        return (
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
              <Users size={16} style={{ color: 'var(--accent)' }} />
              <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>Participant Profiles</h2>
            </div>
            <div style={{ padding: '20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
              {participantProfiles.map((profile: any, i: number) => (
                <div key={i} style={{
                  padding: '16px', border: '1px solid var(--whisper)',
                  borderRadius: '8px', backgroundColor: 'var(--paper)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                    <div style={{
                      width: '32px', height: '32px', borderRadius: '50%',
                      backgroundColor: 'color-mix(in srgb, var(--accent) 15%, var(--paper))', color: 'var(--accent)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '14px', fontWeight: 600,
                    }}>
                      {profile.name?.[0] || 'P'}
                    </div>
                    <div>
                      <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)' }}>{profile.name || 'Anonymous'}</div>
                      <div style={{ fontSize: '11px', color: 'var(--stone)' }}>{profile.role}{profile.age ? `, ${profile.age}` : ''}</div>
                    </div>
                  </div>
                  {profile.context && (
                    <p style={{ fontSize: '12px', color: 'var(--stone)', marginBottom: '12px', lineHeight: 1.5 }}>
                      {profile.context}
                    </p>
                  )}
                  <div style={{ fontSize: '11px' }}>
                    <div style={{ fontWeight: 600, color: 'var(--stone)', marginBottom: '4px' }}>Key Insights:</div>
                    <ul style={{ margin: 0, paddingLeft: '12px', color: 'var(--stone)' }}>
                      {profile.painPoints?.slice(0, 2).map((pp: string, j: number) => <li key={j}>{pp}</li>)}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })()}
    </div>
  );
}
