'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { getPublicReport } from '@/lib/api/deliveryPackages';
import { getPublicCard, getPublicSession } from '@/lib/api/sessions';
import type { TaskDeliveryPackage } from '@/types/deliveryPackage';
import type { SharedCardData, SharedSessionData } from '@/lib/api/sessions';
import { ReportRenderer } from '@/components/reports/ReportRenderer';
import { LoadingScreen, GenericAnimation } from '@/components/loading';

// ---------------------------------------------------------------------------
// Discriminated union for the three share types
// ---------------------------------------------------------------------------
type ShareData =
  | { type: 'report'; data: TaskDeliveryPackage }
  | { type: 'card'; data: SharedCardData }
  | { type: 'session'; data: SharedSessionData };

// ---------------------------------------------------------------------------
// Design constants
// ---------------------------------------------------------------------------
const COLORS = {
  ink: '#0a0a0b',
  paper: '#fafaf9',
  stone: '#78716c',
  whisper: '#e7e5e4',
  accent: '#6172f3',
  accentDim: 'rgba(97, 114, 243, 0.08)',
  success: '#10b981',
  successDim: 'rgba(16, 185, 129, 0.08)',
  error: '#ef4444',
  errorDim: 'rgba(239, 68, 68, 0.08)',
  warning: '#f59e0b',
  warningDim: 'rgba(245, 158, 11, 0.08)',
  info: '#3b82f6',
  infoDim: 'rgba(59, 130, 246, 0.08)',
  white: '#ffffff',
} as const;

const FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

// ---------------------------------------------------------------------------
// Helper: human-friendly card type label
// ---------------------------------------------------------------------------
function cardTypeLabel(cardType: string): string {
  const labels: Record<string, string> = {
    competitor_landscape: 'Competitor Landscape',
    market_data: 'Market Data',
    persona_profile: 'Persona Profile',
    strategy_insight: 'Strategy Insight',
    monetization_analysis: 'Monetization Analysis',
    intent_integration: 'Intent Integration',
    cross_project_link: 'Cross-Project Link',
    agent_thinking: 'Agent Thinking',
    pm_synthesis: 'PM Synthesis',
    generic_result: 'Research Result',
    swot_analysis: 'SWOT Analysis',
    journey_map: 'Journey Map',
    data_chart: 'Data Chart',
    wireframe: 'Wireframe',
    flowchart: 'Flowchart',
    comparison_matrix: 'Comparison Matrix',
    erd_diagram: 'ERD Diagram',
    product_validation: 'Product Validation',
    agent_summary: 'Agent Summary',
    business_model_canvas: 'Business Model Canvas',
    analytics_summary: 'Analytics Summary',
  };
  return labels[cardType] || cardType.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

// ---------------------------------------------------------------------------
// Helper: format date
// ---------------------------------------------------------------------------
function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

// ---------------------------------------------------------------------------
// Helper: render markdown-ish text to HTML with editorial typography
// ---------------------------------------------------------------------------
function renderMarkdown(text: string): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\*\*([^*]+)\*\*/g, '<strong style="font-weight:600;color:' + COLORS.ink + '">$1</strong>')
    .replace(/__([^_]+)__/g, '<strong style="font-weight:600;color:' + COLORS.ink + '">$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(
      /^### (.+)$/gm,
      '<h4 style="font-size:16px;font-weight:600;margin:28px 0 8px;color:' + COLORS.ink + ';letter-spacing:-0.01em">$1</h4>'
    )
    .replace(
      /^## (.+)$/gm,
      '<h3 style="font-size:18px;font-weight:600;margin:32px 0 10px;color:' + COLORS.ink + ';letter-spacing:-0.02em">$1</h3>'
    )
    .replace(
      /^# (.+)$/gm,
      '<h2 style="font-size:22px;font-weight:700;margin:36px 0 12px;color:' + COLORS.ink + ';letter-spacing:-0.03em">$1</h2>'
    )
    .replace(
      /^\s*[-*]\s+(.+)$/gm,
      '<li style="margin-left:20px;margin-bottom:6px;list-style:disc;color:' + COLORS.ink + '">$1</li>'
    )
    .replace(
      /^\s*\d+\.\s+(.+)$/gm,
      '<li style="margin-left:20px;margin-bottom:6px;list-style:decimal;color:' + COLORS.ink + '">$1</li>'
    )
    .replace(/\n\n/g, '<br/><br/>')
    .replace(/\n/g, '<br/>');
}

// ---------------------------------------------------------------------------
// Shared Header component
// ---------------------------------------------------------------------------
function ShareHeader() {
  return (
    <header style={{
      position: 'sticky',
      top: 0,
      zIndex: 100,
      backgroundColor: COLORS.white,
      borderBottom: `1px solid ${COLORS.whisper}`,
    }}>
      <div style={{
        maxWidth: '720px',
        margin: '0 auto',
        padding: '14px 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <a
          href="https://emotix.co"
          style={{
            textDecoration: 'none',
            fontFamily: FONT,
            fontSize: '18px',
            fontWeight: 700,
            letterSpacing: '-0.03em',
            color: COLORS.ink,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <svg width="28" height="28" viewBox="0 0 34 34" fill="none">
            <path d="M29.55 32.88c-.4.1-1.4.1-6.92.1-4.99 0-5.35.12-6.86-.11-.23-.05-.72-.24-1.09-.41-.95-.44-1.8-1.28-2.3-2.26-.39-.75-.47-1.12-.6-2.64-.14-1.64-.72-2.81-1.92-3.93-.51-.47-.84-.69-1.39-.96-.92-.44-1.42-.56-2.67-.65-1.76-.12-2.65-.48-3.68-1.48-.7-.68-1.01-1.16-1.33-2.06-.19-.53-.22-.72-.22-1.52 0-1.06.11-1.5.61-2.44.62-1.17 1.9-2.15 3.22-2.46.34-.08 1.08-.19 1.64-.23.56-.04 1.23-.15 1.5-.23 1.73-.54 3.15-1.8 3.82-3.41.3-.71.41-1.23.46-2.16.08-1.37.38-2.26 1.06-3.16.6-.79 1.35-1.75 2.61-1.94.21-.03.55-.04.55-.04l6.39-.02c6.18-.02 6.4-.02 7.05.13 1.91.44 3.36 1.8 3.87 3.62.15.52.17.74.13 1.52-.04.99-.16 1.42-.62 2.27-.36.66-1.35 1.62-2.06 1.97-1.19.6-.56.55-7.96.6-6.42.04-6.66.05-7.23.2-2.84.76-4.6 2.97-4.6 5.77 0 1.07.17 1.77.68 2.72.3.58.5.83 1.11 1.43.83.8 1.54 1.22 2.58 1.53.59.17.6.17 7.27.22 6.19.04 6.71.05 7.11.18 2.35.76 3.75 2.6 3.75 4.92 0 1.39-.49 2.53-1.52 3.54-.5.49-.77.68-1.29.93-.37.17-.88.37-1.13.43Z" fill="#6A52F4"/>
            <circle cx="5.1" cy="6.1" r="4.2" fill="#6A52F4"/>
            <circle cx="5.1" cy="27.9" r="4.2" fill="#6A52F4"/>
            <circle cx="16.9" cy="17" r="4.2" fill="#6A52F4"/>
            <circle cx="28.7" cy="17" r="4.2" fill="#6A52F4"/>
          </svg>
          EMOTIX
        </a>
        <a
          href="https://emotix.co"
          style={{
            padding: '8px 18px',
            backgroundColor: COLORS.ink,
            color: COLORS.white,
            borderRadius: '6px',
            fontSize: '13px',
            fontWeight: 500,
            textDecoration: 'none',
            letterSpacing: '-0.01em',
            transition: 'opacity 0.2s',
          }}
        >
          Try Emotix
        </a>
      </div>
    </header>
  );
}

// ---------------------------------------------------------------------------
// Shared Footer component
// ---------------------------------------------------------------------------
function ShareFooter({ date }: { date?: string }) {
  return (
    <footer style={{
      maxWidth: '720px',
      margin: '0 auto',
      padding: '48px 24px 64px',
    }}>
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '8px',
      }}>
        <p style={{
          fontFamily: FONT,
          fontSize: '13px',
          color: COLORS.stone,
          letterSpacing: '-0.01em',
        }}>
          Generated by{' '}
          <a
            href="https://emotix.co"
            style={{
              color: COLORS.ink,
              textDecoration: 'none',
              fontWeight: 600,
            }}
          >
            emotix
          </a>
        </p>
        {date && (
          <p style={{
            fontFamily: FONT,
            fontSize: '12px',
            color: COLORS.stone,
            opacity: 0.7,
          }}>
            {formatDate(date)}
          </p>
        )}
        <a
          href="https://emotix.co"
          style={{
            marginTop: '12px',
            fontFamily: FONT,
            fontSize: '13px',
            color: COLORS.accent,
            textDecoration: 'none',
            fontWeight: 500,
          }}
        >
          Try Emotix &rarr;
        </a>
      </div>
    </footer>
  );
}

// ---------------------------------------------------------------------------
// Card Content Renderers
// ---------------------------------------------------------------------------

// Helper: render a bullet list of strings
function BulletList({ items, color }: { items: string[]; color: string }) {
  return (
    <div>
      {items.map((item, i) => {
        const text = typeof item === 'object' && item !== null
          ? (item as Record<string, unknown>).label
            ? `${String((item as Record<string, unknown>).label)}${(item as Record<string, unknown>).insight ? ` — ${String((item as Record<string, unknown>).insight)}` : ''}`
            : JSON.stringify(item)
          : String(item);
        return (
          <div key={i} style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '6px' }}>
            <span style={{ width: '4px', height: '4px', borderRadius: '50%', backgroundColor: color, flexShrink: 0, marginTop: '7px' }} />
            <span style={{ fontSize: '14px', color: COLORS.ink, lineHeight: 1.5 }}>{text}</span>
          </div>
        );
      })}
    </div>
  );
}

// Helper: section label
function SectionLabel({ children, color }: { children: string; color?: string }) {
  return (
    <div style={{
      fontSize: '11px',
      fontWeight: 600,
      textTransform: 'uppercase' as const,
      letterSpacing: '0.05em',
      color: color || COLORS.stone,
      marginBottom: '10px',
    }}>
      {children}
    </div>
  );
}

// Helper: small pill badge
function Badge({ children, bg, color }: { children: string; bg?: string; color?: string }) {
  return (
    <span style={{
      display: 'inline-block',
      padding: '3px 10px',
      backgroundColor: bg || COLORS.paper,
      border: `1px solid ${COLORS.whisper}`,
      borderRadius: '100px',
      fontSize: '12px',
      color: color || COLORS.stone,
      fontWeight: 500,
    }}>
      {children}
    </span>
  );
}

function CompetitorLandscapeRenderer({ cardData, content }: { cardData: Record<string, unknown>; content: string }) {
  const summary = (cardData?.summary || cardData?.overview) as string | undefined;
  const competitors = (cardData?.competitors || cardData?.items) as Array<Record<string, unknown>> | undefined;
  const marketGap = cardData?.marketGap as string | undefined;
  const totalFound = cardData?.totalFound as number | undefined;

  return (
    <div>
      {summary && (
        <p style={{
          fontSize: '16px',
          lineHeight: 1.7,
          color: COLORS.ink,
          marginBottom: '32px',
          borderLeft: `2px solid ${COLORS.accent}`,
          paddingLeft: '20px',
        }}>
          {summary}
        </p>
      )}

      {typeof totalFound === 'number' && (
        <p style={{ fontSize: '13px', color: COLORS.stone, marginBottom: '16px' }}>
          {totalFound} competitor{totalFound !== 1 ? 's' : ''} identified
        </p>
      )}

      {Array.isArray(competitors) && competitors.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
          {competitors.map((comp: Record<string, unknown>, i: number) => (
            <div key={i} style={{
              padding: '24px 0',
              borderBottom: i < competitors.length - 1 ? `1px solid ${COLORS.whisper}` : 'none',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                <h4 style={{
                  fontSize: '16px',
                  fontWeight: 600,
                  color: COLORS.ink,
                  letterSpacing: '-0.01em',
                  margin: 0,
                }}>
                  {String(comp.name || comp.title || `Competitor ${i + 1}`)}
                </h4>
                {!!comp.url && (
                  <a href={String(comp.url)} target="_blank" rel="noopener noreferrer" style={{ fontSize: '12px', color: COLORS.accent, textDecoration: 'none' }}>
                    {String(comp.url).replace(/^https?:\/\//, '').split('/')[0]}
                  </a>
                )}
              </div>
              {!!(comp.tagline || comp.description) && (
                <p style={{ fontSize: '15px', color: COLORS.stone, lineHeight: 1.7, marginBottom: '8px' }}>
                  {String(comp.tagline || comp.description)}
                </p>
              )}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
                {!!comp.pricing && <Badge>{`Pricing: ${String(comp.pricing)}`}</Badge>}
                {!!comp.marketPosition && <Badge>{String(comp.marketPosition)}</Badge>}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                {!!comp.strengths && (
                  <div style={{ flex: '1 1 45%', minWidth: '200px' }}>
                    <SectionLabel color={COLORS.success}>Strengths</SectionLabel>
                    {Array.isArray(comp.strengths)
                      ? <BulletList items={(comp.strengths as string[]).map(s => String(s))} color={COLORS.success} />
                      : <p style={{ fontSize: '14px', color: COLORS.ink, lineHeight: 1.5 }}>{String(comp.strengths)}</p>
                    }
                  </div>
                )}
                {!!comp.weaknesses && (
                  <div style={{ flex: '1 1 45%', minWidth: '200px' }}>
                    <SectionLabel color={COLORS.error}>Weaknesses</SectionLabel>
                    {Array.isArray(comp.weaknesses)
                      ? <BulletList items={(comp.weaknesses as string[]).map(s => String(s))} color={COLORS.error} />
                      : <p style={{ fontSize: '14px', color: COLORS.ink, lineHeight: 1.5 }}>{String(comp.weaknesses)}</p>
                    }
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {marketGap && (
        <div style={{
          marginTop: '24px',
          padding: '20px',
          backgroundColor: COLORS.accentDim,
          borderRadius: '8px',
        }}>
          <SectionLabel color={COLORS.accent}>Market Gap</SectionLabel>
          <p style={{ fontSize: '15px', color: COLORS.ink, lineHeight: 1.6 }}>{marketGap}</p>
        </div>
      )}

      {(!competitors || competitors.length === 0) && !summary && content && (
        <div
          style={{ fontSize: '16px', lineHeight: 1.7, color: COLORS.ink }}
          dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
        />
      )}
    </div>
  );
}

function PersonaProfileRenderer({ cardData, content }: { cardData: Record<string, unknown>; content: string }) {
  // Handle personas[] array format (from PersonaCardData)
  const personas = cardData?.personas as Array<Record<string, unknown>> | undefined;

  // Also handle flat format where fields are directly on cardData
  const flatName = (cardData?.name || cardData?.personaName) as string | undefined;

  // Normalize to array: either from personas[] or from flat cardData
  const personaList: Array<Record<string, unknown>> = Array.isArray(personas) && personas.length > 0
    ? personas
    : flatName
      ? [cardData]
      : [];

  if (personaList.length === 0 && content) {
    return (
      <div
        style={{ fontSize: '16px', lineHeight: 1.7, color: COLORS.ink }}
        dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      {personaList.map((persona, idx) => {
        const name = String(persona.name || persona.personaName || `Persona ${idx + 1}`);
        const role = persona.role as string | undefined;
        const age = persona.age as string | undefined;
        const goals = persona.goals as string[] | undefined;
        const painPoints = (persona.painPoints || persona.frustrations) as string[] | undefined;
        const quote = persona.quote as string | undefined;

        return (
          <div key={idx} style={{ borderBottom: idx < personaList.length - 1 ? `1px solid ${COLORS.whisper}` : 'none', paddingBottom: idx < personaList.length - 1 ? '32px' : '0' }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
              marginBottom: '20px',
            }}>
              <div style={{
                width: '52px',
                height: '52px',
                borderRadius: '50%',
                backgroundColor: COLORS.accent,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}>
                <span style={{ color: COLORS.white, fontSize: '20px', fontWeight: 700 }}>
                  {name.charAt(0).toUpperCase()}
                </span>
              </div>
              <div>
                <h4 style={{
                  fontSize: '18px',
                  fontWeight: 600,
                  color: COLORS.ink,
                  letterSpacing: '-0.02em',
                  margin: 0,
                }}>
                  {name}
                </h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                  {role && <Badge>{role}</Badge>}
                  {age && <Badge>{`Age: ${age}`}</Badge>}
                </div>
              </div>
            </div>

            {quote && (
              <blockquote style={{
                margin: '0 0 20px 0',
                padding: '16px 20px',
                borderLeft: `3px solid ${COLORS.accent}`,
                backgroundColor: COLORS.accentDim,
                borderRadius: '0 8px 8px 0',
                fontSize: '15px',
                fontStyle: 'italic',
                color: COLORS.ink,
                lineHeight: 1.6,
              }}>
                &ldquo;{quote}&rdquo;
              </blockquote>
            )}

            {Array.isArray(goals) && goals.length > 0 && (
              <div style={{ marginBottom: '20px' }}>
                <SectionLabel color={COLORS.success}>Goals</SectionLabel>
                <BulletList items={goals.map(g => String(g))} color={COLORS.success} />
              </div>
            )}

            {Array.isArray(painPoints) && painPoints.length > 0 && (
              <div style={{ marginBottom: '20px' }}>
                <SectionLabel color={COLORS.error}>Pain Points</SectionLabel>
                <BulletList items={painPoints.map(p => String(p))} color={COLORS.error} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function SwotAnalysisRenderer({ cardData }: { cardData: Record<string, unknown> }) {
  const quadrants = [
    { key: 'strengths', label: 'Strengths', color: COLORS.success },
    { key: 'weaknesses', label: 'Weaknesses', color: COLORS.error },
    { key: 'opportunities', label: 'Opportunities', color: COLORS.info },
    { key: 'threats', label: 'Threats', color: COLORS.warning },
  ];

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(2, 1fr)',
      gap: '1px',
      backgroundColor: COLORS.whisper,
      borderRadius: '8px',
      overflow: 'hidden',
    }}>
      {quadrants.map(({ key, label, color }) => {
        const items = cardData?.[key];
        return (
          <div key={key} style={{
            backgroundColor: COLORS.white,
            padding: '24px',
          }}>
            <SectionLabel color={color}>{label}</SectionLabel>
            {Array.isArray(items) ? (
              <BulletList items={items.map(item => typeof item === 'string' ? item : String(item))} color={color} />
            ) : items ? (
              <p style={{ fontSize: '14px', color: COLORS.ink, lineHeight: 1.5 }}>{String(items)}</p>
            ) : (
              <p style={{ fontSize: '13px', color: COLORS.stone, fontStyle: 'italic' }}>--</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Wireframe visual block renderers
// ---------------------------------------------------------------------------
function WireframeBlock({ type, label }: { type: string; label: string }) {
  const t = type.toLowerCase().replace(/[_-]/g, '');

  if (t === 'header') {
    return (
      <div style={{ height: '48px', backgroundColor: '#1a1a2e', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px' }}>
        <span style={{ color: '#ffffff', fontSize: '13px', fontWeight: 600, letterSpacing: '-0.01em' }}>{label}</span>
        <div style={{ width: '28px', height: '28px', borderRadius: '50%', border: '2px solid rgba(255,255,255,0.5)' }} />
      </div>
    );
  }

  if (t === 'navigation' || t === 'nav') {
    return (
      <div style={{ height: '44px', display: 'flex', alignItems: 'center', gap: '24px', padding: '0 16px', borderBottom: '1px solid #e0e0e0', backgroundColor: '#ffffff' }}>
        <span style={{ fontSize: '14px', fontWeight: 700, color: '#1a1a2e', letterSpacing: '-0.02em' }}>Logo</span>
        {label.split(/[,/·]/).slice(0, 4).map((link, i) => (
          <span key={i} style={{ fontSize: '12px', color: '#888', fontWeight: 500 }}>{link.trim() || `Link ${i + 1}`}</span>
        ))}
      </div>
    );
  }

  if (t === 'hero') {
    return (
      <div style={{ minHeight: '160px', backgroundColor: '#fafafa', padding: '32px 24px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div style={{ fontSize: '20px', fontWeight: 700, color: '#1a1a2e', marginBottom: '12px', letterSpacing: '-0.02em' }}>{label}</div>
        <div style={{ width: '70%', height: '8px', backgroundColor: '#e0e0e0', borderRadius: '4px', marginBottom: '6px' }} />
        <div style={{ width: '50%', height: '8px', backgroundColor: '#e8e8e8', borderRadius: '4px', marginBottom: '20px' }} />
        <div style={{ display: 'flex', gap: '10px' }}>
          <div style={{ padding: '8px 20px', backgroundColor: '#1a1a2e', borderRadius: '6px', color: '#fff', fontSize: '12px', fontWeight: 600 }}>Button</div>
          <div style={{ padding: '8px 20px', border: '1.5px solid #1a1a2e', borderRadius: '6px', color: '#1a1a2e', fontSize: '12px', fontWeight: 500 }}>Text link</div>
        </div>
      </div>
    );
  }

  if (t === 'search') {
    return (
      <div style={{ padding: '8px 16px' }}>
        <div style={{ height: '44px', border: '1.5px solid #ccc', borderRadius: '22px', display: 'flex', alignItems: 'center', padding: '0 16px', gap: '10px', backgroundColor: '#fff' }}>
          <span style={{ fontSize: '16px', color: '#999' }}>{'\u25CB'}</span>
          <span style={{ fontSize: '13px', color: '#aaa' }}>{label}</span>
        </div>
      </div>
    );
  }

  if (t === 'card' || t === 'cardgrid') {
    return (
      <div style={{ padding: '8px 16px' }}>
        <div style={{ border: '1px solid #e0e0e0', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#fff' }}>
          <div style={{ height: '60px', backgroundColor: '#e8e8e8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: '12px', color: '#bbb' }}>Image</span>
          </div>
          <div style={{ padding: '12px' }}>
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#1a1a2e', marginBottom: '8px' }}>{label}</div>
            <div style={{ width: '90%', height: '6px', backgroundColor: '#e8e8e8', borderRadius: '3px', marginBottom: '5px' }} />
            <div style={{ width: '65%', height: '6px', backgroundColor: '#f0f0f0', borderRadius: '3px' }} />
          </div>
        </div>
      </div>
    );
  }

  if (t === 'image' || t === 'imageplaceholder') {
    return (
      <div style={{ padding: '8px 16px' }}>
        <div style={{ height: '100px', backgroundColor: '#e8e8e8', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', width: '141%', height: '1px', backgroundColor: '#d0d0d0', transform: 'rotate(45deg)' }} />
          <div style={{ position: 'absolute', width: '141%', height: '1px', backgroundColor: '#d0d0d0', transform: 'rotate(-45deg)' }} />
          <span style={{ fontSize: '12px', color: '#999', backgroundColor: '#e8e8e8', padding: '0 6px', position: 'relative', zIndex: 1 }}>{label}</span>
        </div>
      </div>
    );
  }

  if (t === 'button') {
    return (
      <div style={{ padding: '8px 16px', display: 'flex' }}>
        <div style={{ padding: '10px 24px', backgroundColor: '#1a1a2e', borderRadius: '24px', color: '#fff', fontSize: '13px', fontWeight: 600 }}>{label}</div>
      </div>
    );
  }

  if (t === 'footer') {
    return (
      <div style={{ padding: '16px', backgroundColor: '#f5f5f5', borderTop: '1px solid #e0e0e0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '12px', color: '#888' }}>{label}</span>
        <span style={{ fontSize: '11px', color: '#aaa' }}>Home {'\u00B7'} About {'\u00B7'} Contact</span>
      </div>
    );
  }

  if (t === 'forminput' || t === 'form') {
    return (
      <div style={{ padding: '8px 16px' }}>
        <div style={{ fontSize: '12px', fontWeight: 600, color: '#555', marginBottom: '6px' }}>{label}</div>
        <div style={{ height: '38px', border: '1.5px solid #d0d0d0', borderRadius: '6px', backgroundColor: '#fff' }} />
      </div>
    );
  }

  if (t === 'list') {
    return (
      <div style={{ padding: '8px 16px' }}>
        <div style={{ fontSize: '14px', fontWeight: 600, color: '#1a1a2e', marginBottom: '10px' }}>{label}</div>
        {[85, 70, 60].map((w, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
            <div style={{ width: '32px', height: '32px', backgroundColor: '#e8e8e8', borderRadius: '4px', flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <div style={{ width: `${w}%`, height: '6px', backgroundColor: '#e0e0e0', borderRadius: '3px', marginBottom: '4px' }} />
              <div style={{ width: `${w - 20}%`, height: '5px', backgroundColor: '#f0f0f0', borderRadius: '3px' }} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (t === 'textblock' || t === 'text') {
    return (
      <div style={{ padding: '8px 16px' }}>
        <div style={{ fontSize: '14px', fontWeight: 600, color: '#1a1a2e', marginBottom: '10px' }}>{label}</div>
        {[95, 88, 72, 80].map((w, i) => (
          <div key={i} style={{ width: `${w}%`, height: '6px', backgroundColor: i < 2 ? '#e0e0e0' : '#ebebeb', borderRadius: '3px', marginBottom: '6px' }} />
        ))}
      </div>
    );
  }

  if (t === 'divider') {
    return (
      <div style={{ padding: '4px 16px' }}>
        <div style={{ height: '1px', backgroundColor: '#e0e0e0' }} />
      </div>
    );
  }

  if (t === 'toggle') {
    return (
      <div style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '13px', color: '#1a1a2e', fontWeight: 500 }}>{label}</span>
        <div style={{ width: '40px', height: '22px', backgroundColor: '#1a1a2e', borderRadius: '11px', position: 'relative' }}>
          <div style={{ position: 'absolute', top: '2px', right: '2px', width: '18px', height: '18px', borderRadius: '50%', backgroundColor: '#fff' }} />
        </div>
      </div>
    );
  }

  if (t === 'dropdown') {
    return (
      <div style={{ padding: '8px 16px' }}>
        <div style={{ fontSize: '12px', fontWeight: 600, color: '#555', marginBottom: '6px' }}>{label}</div>
        <div style={{ height: '38px', border: '1.5px solid #d0d0d0', borderRadius: '6px', backgroundColor: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 12px' }}>
          <span style={{ fontSize: '13px', color: '#aaa' }}>Select...</span>
          <span style={{ fontSize: '10px', color: '#999' }}>{'\u25BC'}</span>
        </div>
      </div>
    );
  }

  if (t === 'tabbar') {
    const tabs = label.split(/[,/·|]/).map(s => s.trim()).filter(Boolean);
    const tabLabels = tabs.length > 1 ? tabs : ['Tab 1', 'Tab 2', 'Tab 3'];
    return (
      <div style={{ display: 'flex', borderBottom: '2px solid #e0e0e0' }}>
        {tabLabels.map((tab, i) => (
          <div key={i} style={{
            padding: '10px 16px',
            fontSize: '12px',
            fontWeight: i === 0 ? 700 : 500,
            color: i === 0 ? '#1a1a2e' : '#aaa',
            borderBottom: i === 0 ? '2px solid #1a1a2e' : 'none',
            marginBottom: '-2px',
          }}>
            {tab}
          </div>
        ))}
      </div>
    );
  }

  // generic / default
  return (
    <div style={{ padding: '8px 16px' }}>
      <div style={{
        minHeight: '48px',
        border: '1.5px dashed #ccc',
        borderRadius: '6px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px',
      }}>
        <span style={{ fontSize: '13px', color: '#999' }}>{label}</span>
      </div>
    </div>
  );
}

function WireframeDeviceFrame({ deviceType, children }: { deviceType: string; children: React.ReactNode }) {
  const d = (deviceType || 'desktop').toLowerCase();

  if (d === 'mobile') {
    return (
      <div style={{ maxWidth: '375px', margin: '0 auto' }}>
        <div style={{
          border: '2px solid #1a1a2e',
          borderRadius: '28px',
          overflow: 'hidden',
          backgroundColor: '#fff',
          boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
        }}>
          {/* Notch */}
          <div style={{ height: '28px', backgroundColor: '#1a1a2e', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: '4px' }}>
            <div style={{ width: '80px', height: '6px', backgroundColor: '#333', borderRadius: '3px' }} />
          </div>
          {/* Content */}
          <div style={{ minHeight: '500px' }}>
            {children}
          </div>
          {/* Home indicator */}
          <div style={{ height: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ width: '100px', height: '4px', backgroundColor: '#ddd', borderRadius: '2px' }} />
          </div>
        </div>
      </div>
    );
  }

  if (d === 'tablet') {
    return (
      <div style={{ maxWidth: '600px', margin: '0 auto' }}>
        <div style={{
          border: '2px solid #1a1a2e',
          borderRadius: '16px',
          overflow: 'hidden',
          backgroundColor: '#fff',
          boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
        }}>
          <div style={{ minHeight: '400px' }}>
            {children}
          </div>
        </div>
      </div>
    );
  }

  // Desktop: browser chrome
  return (
    <div style={{ margin: '0 auto' }}>
      <div style={{
        border: '2px solid #e0e0e0',
        borderRadius: '10px',
        overflow: 'hidden',
        backgroundColor: '#fff',
        boxShadow: '0 4px 24px rgba(0,0,0,0.06)',
      }}>
        {/* Browser chrome */}
        <div style={{ height: '36px', backgroundColor: '#f5f5f5', borderBottom: '1px solid #e0e0e0', display: 'flex', alignItems: 'center', padding: '0 12px', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '6px' }}>
            <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#ff5f57' }} />
            <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#febc2e' }} />
            <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#28c840' }} />
          </div>
          <div style={{ flex: 1, marginLeft: '8px' }}>
            <div style={{ height: '20px', backgroundColor: '#fff', borderRadius: '4px', border: '1px solid #e0e0e0', maxWidth: '300px', display: 'flex', alignItems: 'center', padding: '0 8px' }}>
              <span style={{ fontSize: '10px', color: '#bbb' }}>example.com</span>
            </div>
          </div>
        </div>
        {/* Content */}
        <div style={{ minHeight: '300px' }}>
          {children}
        </div>
      </div>
    </div>
  );
}

function WireframeShareRenderer({ cardData }: { cardData: Record<string, unknown> }) {
  const pageName = cardData?.pageName as string | undefined;
  const deviceType = cardData?.deviceType as string | undefined;
  const svg = cardData?.svg as string | undefined;
  const components = cardData?.components as Array<string | Record<string, unknown>> | undefined;
  const annotations = cardData?.annotations as string[] | undefined;

  return (
    <div>
      {/* Page name heading + device badge */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
        {pageName && (
          <h3 style={{ fontSize: '18px', fontWeight: 600, color: COLORS.ink, letterSpacing: '-0.02em', margin: 0 }}>
            {pageName}
          </h3>
        )}
        {deviceType && (
          <Badge bg={COLORS.accentDim} color={COLORS.accent}>{deviceType.charAt(0).toUpperCase() + deviceType.slice(1)}</Badge>
        )}
      </div>

      {/* SVG wireframe if available */}
      {svg && (
        <div
          style={{
            marginBottom: '24px',
            padding: '16px',
            backgroundColor: COLORS.paper,
            borderRadius: '8px',
            border: `1px solid ${COLORS.whisper}`,
            overflow: 'auto',
          }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      )}

      {/* Visual wireframe blocks */}
      {Array.isArray(components) && components.length > 0 && !svg && (
        <WireframeDeviceFrame deviceType={deviceType || 'desktop'}>
          {components.map((comp, i) => {
            const isString = typeof comp === 'string';
            const compObj = comp as Record<string, unknown>;
            const compType = isString ? 'generic' : String(compObj.type || 'generic');
            const compLabel = isString ? String(comp) : String(compObj.label || compObj.name || compObj.title || '');

            return <WireframeBlock key={i} type={compType} label={compLabel} />;
          })}
        </WireframeDeviceFrame>
      )}

      {/* Component list fallback when SVG is present (brief summary below SVG) */}
      {Array.isArray(components) && components.length > 0 && svg && (
        <div style={{ marginBottom: '16px' }}>
          <SectionLabel>{`Components (${components.length})`}</SectionLabel>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {components.map((comp, i) => {
              const isString = typeof comp === 'string';
              const compObj = comp as Record<string, unknown>;
              const compLabel = isString ? String(comp) : String(compObj.label || compObj.name || compObj.title || '');
              return <Badge key={i}>{compLabel}</Badge>;
            })}
          </div>
        </div>
      )}

      {/* Annotations */}
      {Array.isArray(annotations) && annotations.length > 0 && (
        <div style={{ marginTop: '20px' }}>
          <SectionLabel>Annotations</SectionLabel>
          <BulletList items={annotations.map(a => String(a))} color={COLORS.stone} />
        </div>
      )}
    </div>
  );
}

function StrategyInsightRenderer({ cardData, content }: { cardData: Record<string, unknown>; content: string }) {
  const summary = (cardData?.summary || cardData?.description) as string | undefined;
  const points = cardData?.points as Array<string | Record<string, unknown>> | undefined;

  const priorityColors: Record<string, string> = {
    high: COLORS.error,
    medium: COLORS.warning,
    low: COLORS.success,
  };

  return (
    <div>
      {summary && (
        <div style={{
          padding: '24px',
          backgroundColor: COLORS.accentDim,
          borderRadius: '8px',
          marginBottom: '24px',
        }}>
          <p style={{
            fontSize: '16px',
            color: COLORS.ink,
            lineHeight: 1.7,
            margin: 0,
          }}>
            {summary}
          </p>
        </div>
      )}
      {Array.isArray(points) && points.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {points.map((point, i) => {
            if (typeof point === 'string') {
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
                  <span style={{ width: '5px', height: '5px', borderRadius: '50%', backgroundColor: COLORS.accent, flexShrink: 0, marginTop: '7px' }} />
                  <span style={{ fontSize: '15px', color: COLORS.ink, lineHeight: 1.6 }}>{point}</span>
                </div>
              );
            }
            const ptObj = point as Record<string, unknown>;
            const label = String(ptObj.label || '');
            const insight = String(ptObj.insight || '');
            const priority = String(ptObj.priority || '');
            const dotColor = priorityColors[priority] || COLORS.accent;

            return (
              <div key={i} style={{
                padding: '16px',
                borderRadius: '8px',
                border: `1px solid ${COLORS.whisper}`,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: insight ? '6px' : '0' }}>
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: dotColor, flexShrink: 0 }} />
                  <span style={{ fontSize: '15px', fontWeight: 600, color: COLORS.ink }}>{label}</span>
                  {priority && (
                    <Badge bg={priority === 'high' ? COLORS.errorDim : priority === 'medium' ? COLORS.warningDim : COLORS.successDim} color={dotColor}>
                      {priority}
                    </Badge>
                  )}
                </div>
                {insight && (
                  <p style={{ fontSize: '14px', color: COLORS.stone, lineHeight: 1.6, margin: 0, paddingLeft: '14px' }}>{insight}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
      {!summary && (!points || points.length === 0) && content && (
        <div
          style={{ fontSize: '16px', lineHeight: 1.7, color: COLORS.ink }}
          dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
        />
      )}
    </div>
  );
}

function ComparisonMatrixRenderer({ cardData }: { cardData: Record<string, unknown> }) {
  const title = cardData?.title as string | undefined;
  const ourProduct = cardData?.ourProduct as string | undefined;
  const competitors = cardData?.competitors as string[] | undefined;
  const features = cardData?.features as Array<Record<string, unknown>> | undefined;
  const insights = cardData?.insights as Record<string, unknown> | undefined;

  // If data matches the proper ComparisonMatrixCardData format
  if (ourProduct && Array.isArray(features) && features.length > 0) {
    const allProducts = [ourProduct, ...(Array.isArray(competitors) ? competitors : [])];

    const ratingIcon = (rating: string) => {
      switch (rating) {
        case 'full': return { symbol: '\u25CF', color: COLORS.success };
        case 'partial': return { symbol: '\u25D0', color: COLORS.warning };
        case 'none': return { symbol: '\u25CB', color: COLORS.error };
        default: return { symbol: '\u2014', color: COLORS.stone };
      }
    };

    return (
      <div>
        {title && <h3 style={{ fontSize: '18px', fontWeight: 600, color: COLORS.ink, marginBottom: '20px', letterSpacing: '-0.02em' }}>{title}</h3>}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '10px 16px', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' as const, letterSpacing: '0.05em', color: COLORS.stone, borderBottom: `2px solid ${COLORS.whisper}` }}>
                  Feature
                </th>
                {allProducts.map((prod, i) => (
                  <th key={i} style={{
                    textAlign: 'center', padding: '10px 16px', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' as const, letterSpacing: '0.05em',
                    color: i === 0 ? COLORS.accent : COLORS.stone,
                    borderBottom: `2px solid ${COLORS.whisper}`,
                  }}>
                    {prod}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {features.map((feature, ri) => {
                const featureName = String(feature.name || '');
                const ratings = (feature.ratings || {}) as Record<string, string>;
                return (
                  <tr key={ri}>
                    <td style={{ padding: '10px 16px', color: COLORS.ink, fontWeight: 500, borderBottom: ri < features.length - 1 ? `1px solid ${COLORS.whisper}` : 'none' }}>
                      {featureName}
                    </td>
                    {allProducts.map((prod, ci) => {
                      const rating = ratings[prod] || 'unknown';
                      const { symbol, color } = ratingIcon(rating);
                      return (
                        <td key={ci} style={{ textAlign: 'center', padding: '10px 16px', fontSize: '16px', color, borderBottom: ri < features.length - 1 ? `1px solid ${COLORS.whisper}` : 'none' }}>
                          {symbol}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Insights */}
        {insights && (
          <div style={{ marginTop: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {Array.isArray(insights.advantages) && insights.advantages.length > 0 && (
              <div>
                <SectionLabel color={COLORS.success}>Advantages</SectionLabel>
                <BulletList items={(insights.advantages as string[]).map(a => String(a))} color={COLORS.success} />
              </div>
            )}
            {Array.isArray(insights.gaps) && insights.gaps.length > 0 && (
              <div>
                <SectionLabel color={COLORS.error}>Gaps</SectionLabel>
                <BulletList items={(insights.gaps as string[]).map(g => String(g))} color={COLORS.error} />
              </div>
            )}
            {Array.isArray(insights.recommendations) && insights.recommendations.length > 0 && (
              <div>
                <SectionLabel color={COLORS.info}>Recommendations</SectionLabel>
                <BulletList items={(insights.recommendations as string[]).map(r => String(r))} color={COLORS.info} />
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // Fallback for legacy row/column format
  const headers = (cardData?.headers || cardData?.columns) as string[] | undefined;
  const rows = (cardData?.rows || cardData?.data || cardData?.items) as Array<Record<string, unknown> | string[]> | undefined;

  if (!Array.isArray(rows) || rows.length === 0) return null;

  const isArrayRows = Array.isArray(rows[0]);
  const allHeaders = headers || (isArrayRows ? [] : Object.keys(rows[0] as Record<string, unknown>));

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
        {allHeaders.length > 0 && (
          <thead>
            <tr>
              {allHeaders.map((h, i) => (
                <th key={i} style={{ textAlign: 'left', padding: '10px 16px', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' as const, letterSpacing: '0.05em', color: COLORS.stone, borderBottom: `2px solid ${COLORS.whisper}` }}>
                  {String(h)}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, ri) => {
            const cells = isArrayRows
              ? (row as string[])
              : allHeaders.map(h => String((row as Record<string, unknown>)[h] ?? ''));
            return (
              <tr key={ri}>
                {cells.map((cell, ci) => (
                  <td key={ci} style={{
                    padding: '10px 16px', color: COLORS.ink, lineHeight: 1.5,
                    borderBottom: ri < rows.length - 1 ? `1px solid ${COLORS.whisper}` : 'none',
                    ...(ci === 0 ? { fontWeight: 500 } : {}),
                  }}>
                    {typeof cell === 'string' ? cell : String(cell)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function MarketDataRenderer({ cardData }: { cardData: Record<string, unknown> }) {
  const summary = cardData?.summary as string | undefined;
  const metrics = cardData?.metrics as Array<Record<string, unknown>> | undefined;
  const segments = cardData?.segments as Array<Record<string, unknown>> | undefined;

  return (
    <div>
      {summary && (
        <p style={{
          fontSize: '16px',
          lineHeight: 1.7,
          color: COLORS.ink,
          marginBottom: '28px',
          borderLeft: `2px solid ${COLORS.accent}`,
          paddingLeft: '20px',
        }}>
          {summary}
        </p>
      )}

      {/* Metric cards */}
      {Array.isArray(metrics) && metrics.length > 0 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.min(metrics.length, 3)}, 1fr)`,
          gap: '12px',
          marginBottom: '28px',
        }}>
          {metrics.map((m, i) => (
            <div key={i} style={{
              padding: '20px',
              borderRadius: '8px',
              border: `1px solid ${COLORS.whisper}`,
              textAlign: 'center',
            }}>
              <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' as const, letterSpacing: '0.05em', color: COLORS.stone, marginBottom: '8px' }}>
                {String(m.label || '')}
              </div>
              <div style={{ fontSize: '24px', fontWeight: 700, color: COLORS.accent, letterSpacing: '-0.02em' }}>
                {String(m.value || '')}
              </div>
              {!!m.subtext && (
                <div style={{ fontSize: '12px', color: COLORS.stone, marginTop: '4px' }}>{String(m.subtext)}</div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Market segments */}
      {Array.isArray(segments) && segments.length > 0 && (
        <div>
          <SectionLabel>Market Segments</SectionLabel>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {segments.map((seg, i) => (
              <div key={i} style={{ padding: '16px', borderRadius: '8px', border: `1px solid ${COLORS.whisper}` }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <span style={{ fontSize: '15px', fontWeight: 600, color: COLORS.ink }}>{String(seg.name || '')}</span>
                  {!!seg.size && <Badge>{String(seg.size)}</Badge>}
                </div>
                {!!seg.description && (
                  <p style={{ fontSize: '14px', color: COLORS.stone, lineHeight: 1.6, margin: 0 }}>{String(seg.description)}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ProductValidationRenderer({ cardData }: { cardData: Record<string, unknown> }) {
  const overallScore = cardData?.overallScore as number | undefined;
  const overallVerdict = cardData?.overallVerdict as string | undefined;
  const dimensions = cardData?.dimensions as Array<Record<string, unknown>> | undefined;
  const risks = cardData?.risks as Array<Record<string, unknown>> | undefined;
  const validationActions = cardData?.validationActions as string[] | undefined;
  const bottomLine = cardData?.bottomLine as string | undefined;

  const verdictColors: Record<string, { bg: string; color: string }> = {
    Proceed: { bg: COLORS.successDim, color: COLORS.success },
    Pivot: { bg: COLORS.errorDim, color: COLORS.error },
    Investigate: { bg: COLORS.warningDim, color: COLORS.warning },
  };
  const vc = verdictColors[overallVerdict || ''] || { bg: COLORS.accentDim, color: COLORS.accent };

  const statusColors: Record<string, string> = {
    green: COLORS.success,
    yellow: COLORS.warning,
    red: COLORS.error,
  };

  return (
    <div>
      {/* Score + Verdict header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '20px',
        marginBottom: '28px',
        padding: '24px',
        borderRadius: '8px',
        backgroundColor: vc.bg,
      }}>
        {typeof overallScore === 'number' && (
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            backgroundColor: COLORS.white,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            border: `3px solid ${vc.color}`,
          }}>
            <span style={{ fontSize: '22px', fontWeight: 700, color: vc.color }}>
              {overallScore}
            </span>
          </div>
        )}
        <div>
          {overallVerdict && (
            <div style={{ fontSize: '22px', fontWeight: 700, color: vc.color, letterSpacing: '-0.02em' }}>
              {overallVerdict}
            </div>
          )}
          {bottomLine && (
            <p style={{ fontSize: '15px', color: COLORS.ink, lineHeight: 1.6, marginTop: '4px' }}>{bottomLine}</p>
          )}
        </div>
      </div>

      {/* Dimensions */}
      {Array.isArray(dimensions) && dimensions.length > 0 && (
        <div style={{ marginBottom: '24px' }}>
          <SectionLabel>Validation Dimensions</SectionLabel>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {dimensions.map((dim, i) => {
              const dimColor = statusColors[String(dim.status || '')] || COLORS.stone;
              return (
                <div key={i} style={{ padding: '16px', borderRadius: '8px', border: `1px solid ${COLORS.whisper}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: dimColor, flexShrink: 0 }} />
                      <span style={{ fontSize: '15px', fontWeight: 600, color: COLORS.ink }}>{String(dim.name || '')}</span>
                    </div>
                    {typeof dim.score === 'number' && (
                      <span style={{ fontSize: '14px', fontWeight: 700, color: dimColor }}>{dim.score}/10</span>
                    )}
                  </div>
                  {!!dim.rationale && <p style={{ fontSize: '14px', color: COLORS.stone, lineHeight: 1.6, margin: '0 0 4px 16px' }}>{String(dim.rationale)}</p>}
                  {!!dim.recommendation && <p style={{ fontSize: '13px', color: COLORS.accent, margin: '0 0 0 16px' }}>{String(dim.recommendation)}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Risks */}
      {Array.isArray(risks) && risks.length > 0 && (
        <div style={{ marginBottom: '24px' }}>
          <SectionLabel color={COLORS.error}>Risks</SectionLabel>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {risks.map((risk, i) => {
              const severity = String(risk.severity || '');
              const sevColor = severity === 'high' ? COLORS.error : severity === 'medium' ? COLORS.warning : COLORS.success;
              return (
                <div key={i} style={{ padding: '12px 16px', borderRadius: '8px', border: `1px solid ${COLORS.whisper}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <span style={{ fontSize: '14px', fontWeight: 600, color: COLORS.ink }}>{String(risk.risk || '')}</span>
                    <Badge bg={severity === 'high' ? COLORS.errorDim : severity === 'medium' ? COLORS.warningDim : COLORS.successDim} color={sevColor}>{severity}</Badge>
                  </div>
                  {!!risk.mitigation && <p style={{ fontSize: '13px', color: COLORS.stone, margin: 0, lineHeight: 1.5 }}>{String(risk.mitigation)}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Validation Actions */}
      {Array.isArray(validationActions) && validationActions.length > 0 && (
        <div>
          <SectionLabel color={COLORS.info}>Next Steps</SectionLabel>
          <BulletList items={validationActions.map(a => String(a))} color={COLORS.info} />
        </div>
      )}
    </div>
  );
}

function AgentSummaryShareRenderer({ cardData, content }: { cardData: Record<string, unknown>; content: string }) {
  const headline = (cardData?.headline || cardData?.title) as string | undefined;
  const summary = (cardData?.summary || cardData?.description || cardData?.content) as string | undefined;
  const deliverableCount = cardData?.deliverableCount as number | undefined;
  const cardTypes = cardData?.cardTypes as string[] | undefined;
  const confidence = cardData?.confidence as string | undefined;

  const confidenceColors: Record<string, { bg: string; color: string }> = {
    high: { bg: COLORS.successDim, color: COLORS.success },
    medium: { bg: COLORS.warningDim, color: COLORS.warning },
    low: { bg: COLORS.errorDim, color: COLORS.error },
  };
  const cc = confidenceColors[confidence || ''] || { bg: COLORS.accentDim, color: COLORS.accent };

  return (
    <div>
      {headline && (
        <h3 style={{
          fontSize: '20px',
          fontWeight: 600,
          color: COLORS.ink,
          letterSpacing: '-0.02em',
          marginBottom: '12px',
          lineHeight: 1.3,
        }}>
          {headline}
        </h3>
      )}

      {/* Meta badges row */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
        {typeof deliverableCount === 'number' && (
          <Badge bg={COLORS.accentDim} color={COLORS.accent}>{`${deliverableCount} deliverable${deliverableCount !== 1 ? 's' : ''}`}</Badge>
        )}
        {confidence && (
          <Badge bg={cc.bg} color={cc.color}>{`${confidence} confidence`}</Badge>
        )}
      </div>

      {(summary || content) && (
        <div
          style={{ fontSize: '16px', lineHeight: 1.7, color: COLORS.ink }}
          dangerouslySetInnerHTML={{ __html: renderMarkdown(summary || content) }}
        />
      )}

      {/* Card types produced */}
      {Array.isArray(cardTypes) && cardTypes.length > 0 && (
        <div style={{ marginTop: '20px' }}>
          <SectionLabel>Deliverables Produced</SectionLabel>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {cardTypes.map((ct, i) => (
              <Badge key={i}>{cardTypeLabel(ct)}</Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function JourneyMapRenderer({ cardData }: { cardData: Record<string, unknown> }) {
  const persona = cardData?.persona as Record<string, unknown> | undefined;
  const stages = cardData?.stages as Array<Record<string, unknown>> | undefined;
  const criticalMoments = cardData?.criticalMoments as string[] | undefined;

  const emotionColor = (score: number) => {
    if (score >= 7) return COLORS.success;
    if (score >= 4) return COLORS.warning;
    return COLORS.error;
  };

  return (
    <div>
      {/* Persona header */}
      {persona && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '24px' }}>
          <div style={{
            width: '40px', height: '40px', borderRadius: '50%', backgroundColor: COLORS.accent,
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <span style={{ color: COLORS.white, fontSize: '16px', fontWeight: 700 }}>
              {String(persona.name || 'P').charAt(0).toUpperCase()}
            </span>
          </div>
          <div>
            <span style={{ fontSize: '15px', fontWeight: 600, color: COLORS.ink }}>{String(persona.name || '')}</span>
            {!!persona.occupation && <span style={{ fontSize: '13px', color: COLORS.stone, marginLeft: '8px' }}>{String(persona.occupation)}</span>}
          </div>
        </div>
      )}

      {/* Stages */}
      {Array.isArray(stages) && stages.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
          {stages.map((stage, i) => {
            const score = typeof stage.emotionScore === 'number' ? stage.emotionScore : 5;
            const touchpoints = Array.isArray(stage.touchpoints) ? stage.touchpoints : [];
            const painPoints = Array.isArray(stage.painPoints) ? stage.painPoints : [];
            const opportunities = Array.isArray(stage.opportunities) ? stage.opportunities : [];

            return (
              <div key={i} style={{
                padding: '20px 0',
                borderBottom: i < stages.length - 1 ? `1px solid ${COLORS.whisper}` : 'none',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{
                      fontSize: '11px', fontWeight: 600, color: COLORS.accent,
                      fontFamily: '"JetBrains Mono", monospace',
                    }}>
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span style={{ fontSize: '16px', fontWeight: 600, color: COLORS.ink }}>{String(stage.name || '')}</span>
                    {!!stage.duration && <Badge>{String(stage.duration)}</Badge>}
                  </div>
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: '6px',
                    padding: '4px 10px', borderRadius: '100px',
                    backgroundColor: emotionColor(score) + '14',
                  }}>
                    <span style={{ fontSize: '13px', fontWeight: 600, color: emotionColor(score) }}>{score}/10</span>
                  </div>
                </div>

                {touchpoints.length > 0 && (
                  <div style={{ marginBottom: '8px', paddingLeft: '32px' }}>
                    <SectionLabel color={COLORS.info}>Touchpoints</SectionLabel>
                    <BulletList items={touchpoints.map((t: unknown) => String(t))} color={COLORS.info} />
                  </div>
                )}
                {painPoints.length > 0 && (
                  <div style={{ marginBottom: '8px', paddingLeft: '32px' }}>
                    <SectionLabel color={COLORS.error}>Pain Points</SectionLabel>
                    <BulletList items={painPoints.map((p: unknown) => String(p))} color={COLORS.error} />
                  </div>
                )}
                {opportunities.length > 0 && (
                  <div style={{ paddingLeft: '32px' }}>
                    <SectionLabel color={COLORS.success}>Opportunities</SectionLabel>
                    <BulletList items={opportunities.map((o: unknown) => String(o))} color={COLORS.success} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Critical moments */}
      {Array.isArray(criticalMoments) && criticalMoments.length > 0 && (
        <div style={{ marginTop: '20px', padding: '16px', backgroundColor: COLORS.warningDim, borderRadius: '8px' }}>
          <SectionLabel color={COLORS.warning}>Critical Moments</SectionLabel>
          <BulletList items={criticalMoments.map(m => String(m))} color={COLORS.warning} />
        </div>
      )}
    </div>
  );
}

function FlowchartRenderer({ cardData }: { cardData: Record<string, unknown> }) {
  const title = cardData?.title as string | undefined;
  const description = cardData?.description as string | undefined;
  const svg = cardData?.svg as string | undefined;
  const nodeCount = cardData?.nodeCount as number | undefined;
  const tableCount = cardData?.tableCount as number | undefined;

  return (
    <div>
      {title && (
        <h3 style={{ fontSize: '18px', fontWeight: 600, color: COLORS.ink, letterSpacing: '-0.02em', marginBottom: '8px' }}>
          {title}
        </h3>
      )}
      {description && (
        <p style={{ fontSize: '15px', color: COLORS.stone, lineHeight: 1.7, marginBottom: '20px' }}>{description}</p>
      )}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        {typeof nodeCount === 'number' && <Badge>{`${nodeCount} nodes`}</Badge>}
        {typeof tableCount === 'number' && <Badge>{`${tableCount} tables`}</Badge>}
      </div>
      {svg && (
        <div
          style={{
            padding: '16px',
            backgroundColor: COLORS.paper,
            borderRadius: '8px',
            border: `1px solid ${COLORS.whisper}`,
            overflow: 'auto',
          }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      )}
    </div>
  );
}

function ChartDataRenderer({ cardData }: { cardData: Record<string, unknown> }) {
  const title = cardData?.title as string | undefined;
  const chartType = cardData?.chartType as string | undefined;
  const data = cardData?.data as Array<Record<string, unknown>> | undefined;
  const findings = cardData?.findings as string[] | undefined;

  return (
    <div>
      {title && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
          <h3 style={{ fontSize: '18px', fontWeight: 600, color: COLORS.ink, letterSpacing: '-0.02em', margin: 0 }}>{title}</h3>
          {chartType && <Badge>{chartType}</Badge>}
        </div>
      )}

      {/* Data table representation */}
      {Array.isArray(data) && data.length > 0 && (
        <div style={{ overflowX: 'auto', marginBottom: '20px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '10px 16px', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' as const, letterSpacing: '0.05em', color: COLORS.stone, borderBottom: `2px solid ${COLORS.whisper}` }}>Label</th>
                <th style={{ textAlign: 'right', padding: '10px 16px', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' as const, letterSpacing: '0.05em', color: COLORS.stone, borderBottom: `2px solid ${COLORS.whisper}` }}>Value</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row, i) => (
                <tr key={i}>
                  <td style={{ padding: '10px 16px', color: COLORS.ink, fontWeight: 500, borderBottom: i < data.length - 1 ? `1px solid ${COLORS.whisper}` : 'none' }}>{String(row.label || '')}</td>
                  <td style={{ padding: '10px 16px', color: COLORS.accent, fontWeight: 600, textAlign: 'right', borderBottom: i < data.length - 1 ? `1px solid ${COLORS.whisper}` : 'none' }}>{String(row.value ?? '')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Findings */}
      {Array.isArray(findings) && findings.length > 0 && (
        <div>
          <SectionLabel color={COLORS.info}>Key Findings</SectionLabel>
          <BulletList items={findings.map(f => String(f))} color={COLORS.info} />
        </div>
      )}
    </div>
  );
}

function BusinessModelCanvasRenderer({ cardData }: { cardData: Record<string, unknown> }) {
  const blocks = [
    { key: 'keyPartners', label: 'Key Partners', col: '1/2', row: '1/3' },
    { key: 'keyActivities', label: 'Key Activities', col: '2/3', row: '1/2' },
    { key: 'valuePropositions', label: 'Value Propositions', col: '3/4', row: '1/3' },
    { key: 'customerRelationships', label: 'Customer Relationships', col: '4/5', row: '1/2' },
    { key: 'customerSegments', label: 'Customer Segments', col: '5/6', row: '1/3' },
    { key: 'keyResources', label: 'Key Resources', col: '2/3', row: '2/3' },
    { key: 'channels', label: 'Channels', col: '4/5', row: '2/3' },
    { key: 'costStructure', label: 'Cost Structure', col: '1/4', row: '3/4' },
    { key: 'revenueStreams', label: 'Revenue Streams', col: '4/6', row: '3/4' },
  ];

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(5, 1fr)',
      gridTemplateRows: 'repeat(3, auto)',
      gap: '1px',
      backgroundColor: COLORS.whisper,
      borderRadius: '8px',
      overflow: 'hidden',
    }}>
      {blocks.map(({ key, label, col, row }) => {
        const value = cardData?.[key];
        const items: string[] = typeof value === 'string' ? [value]
          : Array.isArray(value) ? value.map((v: unknown) => String(v))
          : [];

        return (
          <div key={key} style={{
            gridColumn: col,
            gridRow: row,
            backgroundColor: COLORS.white,
            padding: '16px',
            minHeight: '100px',
          }}>
            <SectionLabel color={COLORS.accent}>{label}</SectionLabel>
            {items.length > 0 ? (
              <BulletList items={items} color={COLORS.accent} />
            ) : (
              <p style={{ fontSize: '13px', color: COLORS.stone, fontStyle: 'italic' }}>--</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function SynthesisRenderer({ cardData }: { cardData: Record<string, unknown> }) {
  const summary = cardData?.summary as string | undefined;
  const keyActions = cardData?.keyActions as string[] | undefined;
  const specialistHighlights = cardData?.specialistHighlights as Array<Record<string, unknown>> | undefined;

  return (
    <div>
      {summary && (
        <p style={{
          fontSize: '16px',
          lineHeight: 1.7,
          color: COLORS.ink,
          marginBottom: '28px',
          borderLeft: `2px solid ${COLORS.accent}`,
          paddingLeft: '20px',
        }}>
          {summary}
        </p>
      )}

      {Array.isArray(keyActions) && keyActions.length > 0 && (
        <div style={{ marginBottom: '24px' }}>
          <SectionLabel color={COLORS.success}>Key Actions</SectionLabel>
          <BulletList items={keyActions.map(a => String(a))} color={COLORS.success} />
        </div>
      )}

      {Array.isArray(specialistHighlights) && specialistHighlights.length > 0 && (
        <div>
          <SectionLabel>Specialist Highlights</SectionLabel>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {specialistHighlights.map((sh, i) => (
              <div key={i} style={{
                padding: '16px',
                borderRadius: '8px',
                border: `1px solid ${COLORS.whisper}`,
              }}>
                <div style={{ fontSize: '13px', fontWeight: 600, color: COLORS.accent, marginBottom: '4px' }}>
                  {String(sh.agent || '')}
                </div>
                <p style={{ fontSize: '14px', color: COLORS.ink, lineHeight: 1.6, margin: 0 }}>
                  {String(sh.highlight || '')}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Generic card content renderer (dispatches to all card types)
// ---------------------------------------------------------------------------
function CardContentRenderer({ cardType, cardData, content }: { cardType: string; cardData: Record<string, unknown> | null; content: string }) {
  if (cardData) {
    switch (cardType) {
      case 'competitor_landscape':
        return <CompetitorLandscapeRenderer cardData={cardData} content={content} />;
      case 'persona_profile':
        return <PersonaProfileRenderer cardData={cardData} content={content} />;
      case 'swot_analysis':
        return <SwotAnalysisRenderer cardData={cardData} />;
      case 'wireframe':
        return <WireframeShareRenderer cardData={cardData} />;
      case 'strategy_insight':
      case 'monetization_analysis':
        return <StrategyInsightRenderer cardData={cardData} content={content} />;
      case 'comparison_matrix':
        return <ComparisonMatrixRenderer cardData={cardData} />;
      case 'agent_summary':
        return <AgentSummaryShareRenderer cardData={cardData} content={content} />;
      case 'market_data':
        return <MarketDataRenderer cardData={cardData} />;
      case 'product_validation':
        return <ProductValidationRenderer cardData={cardData} />;
      case 'journey_map':
        return <JourneyMapRenderer cardData={cardData} />;
      case 'flowchart':
      case 'erd_diagram':
        return <FlowchartRenderer cardData={cardData} />;
      case 'data_chart':
        return <ChartDataRenderer cardData={cardData} />;
      case 'business_model_canvas':
        return <BusinessModelCanvasRenderer cardData={cardData} />;
      case 'pm_synthesis':
        return <SynthesisRenderer cardData={cardData} />;
    }
  }

  // Default: render content as formatted text
  if (content) {
    return (
      <div
        style={{ fontSize: '16px', lineHeight: 1.7, color: COLORS.ink }}
        dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
      />
    );
  }

  // Last resort: only render string/number values from cardData, never objects
  if (cardData && typeof cardData === 'object') {
    const entries = Object.entries(cardData).filter(([key, value]) => {
      if (['svg', 'html', 'title', 'type', 'agentName', 'agentRole', 'generatedAt', 'editable', 'exportable'].includes(key)) return false;
      if (typeof value === 'boolean') return false;
      if (value === null || value === undefined) return false;
      return typeof value === 'string' || typeof value === 'number';
    });

    if (entries.length === 0) return <p style={{ fontSize: '15px', color: COLORS.stone }}>No content available.</p>;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {entries.map(([key, value]) => {
          const label = key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/^./, s => s.toUpperCase());
          return (
            <div key={key}>
              <SectionLabel>{label}</SectionLabel>
              <div style={{ fontSize: '15px', color: COLORS.ink, lineHeight: 1.6 }}>{String(value)}</div>
            </div>
          );
        })}
      </div>
    );
  }

  return <p style={{ fontSize: '15px', color: COLORS.stone }}>No content available.</p>;
}

// ---------------------------------------------------------------------------
// Shared card view (single card)
// ---------------------------------------------------------------------------
function SharedCardView({ card }: { card: SharedCardData }) {
  const title = (card.cardData?.title as string) || cardTypeLabel(card.cardType);

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: COLORS.white,
      fontFamily: FONT,
    }}>
      <ShareHeader />

      <main style={{
        maxWidth: '720px',
        margin: '0 auto',
        padding: '0 24px',
      }}>
        {/* Hero */}
        <div style={{ padding: '48px 0 32px' }}>
          <div style={{
            fontSize: '11px',
            fontWeight: 600,
            textTransform: 'uppercase' as const,
            letterSpacing: '0.05em',
            color: COLORS.accent,
            marginBottom: '12px',
          }}>
            {cardTypeLabel(card.cardType)}
          </div>
          <h1 style={{
            fontSize: 'clamp(24px, 4vw, 36px)',
            fontWeight: 700,
            color: COLORS.ink,
            letterSpacing: '-0.03em',
            lineHeight: 1.15,
            margin: 0,
          }}>
            {title}
          </h1>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            marginTop: '16px',
            fontSize: '13px',
            color: COLORS.stone,
          }}>
            {(card.agentName || card.agentRole) && (
              <span>
                {card.agentName}{card.agentRole ? ` \u00B7 ${card.agentRole}` : ''}
              </span>
            )}
            {card.createdAt && (card.agentName || card.agentRole) && (
              <span style={{ color: COLORS.whisper }}>|</span>
            )}
            {card.createdAt && (
              <span>{formatDate(card.createdAt)}</span>
            )}
          </div>
          {card.sessionTitle && (
            <p style={{
              fontSize: '13px',
              color: COLORS.stone,
              marginTop: '6px',
              opacity: 0.7,
            }}>
              From: {card.sessionTitle}
            </p>
          )}
        </div>

        {/* Divider */}
        <div style={{ height: '1px', backgroundColor: COLORS.whisper }} />

        {/* Content */}
        <div style={{ padding: '32px 0 48px' }}>
          <CardContentRenderer
            cardType={card.cardType}
            cardData={card.cardData}
            content={card.content}
          />
        </div>
      </main>

      <div style={{ height: '1px', backgroundColor: COLORS.whisper, maxWidth: '720px', margin: '0 auto' }} />
      <ShareFooter date={card.createdAt} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared session view (multiple cards)
// ---------------------------------------------------------------------------
function SharedSessionView({ session }: { session: SharedSessionData }) {
  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: COLORS.white,
      fontFamily: FONT,
    }}>
      <ShareHeader />

      <main style={{
        maxWidth: '720px',
        margin: '0 auto',
        padding: '0 24px',
      }}>
        {/* Hero */}
        <div style={{ padding: '48px 0 32px' }}>
          <h1 style={{
            fontSize: 'clamp(28px, 4vw, 42px)',
            fontWeight: 700,
            color: COLORS.ink,
            letterSpacing: '-0.03em',
            lineHeight: 1.1,
            margin: 0,
          }}>
            {session.sessionTitle}
          </h1>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            marginTop: '16px',
            fontSize: '13px',
            color: COLORS.stone,
          }}>
            {session.createdAt && (
              <span>{formatDate(session.createdAt)}</span>
            )}
            <span style={{ color: COLORS.whisper }}>|</span>
            <span>{session.cards.length} result{session.cards.length !== 1 ? 's' : ''}</span>
          </div>
        </div>

        {/* Divider */}
        <div style={{ height: '1px', backgroundColor: COLORS.whisper }} />

        {/* Cards */}
        {session.cards.length === 0 && (
          <div style={{
            textAlign: 'center',
            padding: '64px 24px',
            color: COLORS.stone,
            fontSize: '15px',
          }}>
            This session has no result cards yet.
          </div>
        )}

        {session.cards.map((card, index) => {
          // Use pageName for wireframes, persona name for personas, title field, or fallback to card type label
          const title = card.cardType === 'wireframe' && card.cardData?.pageName
            ? `Wireframe: ${String(card.cardData.pageName)}`
            : card.cardType === 'persona_profile' && (card.cardData?.name || (card.cardData?.personas as any)?.[0]?.name)
              ? `Persona: ${String(card.cardData.name || (card.cardData.personas as any)?.[0]?.name)}`
              : (card.cardData?.title as string) || cardTypeLabel(card.cardType);
          return (
            <section key={index}>
              <div style={{ padding: '40px 0 32px' }}>
                {/* Card type badge */}
                <div style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  textTransform: 'uppercase' as const,
                  letterSpacing: '0.05em',
                  color: COLORS.accent,
                  marginBottom: '8px',
                }}>
                  {cardTypeLabel(card.cardType)}
                </div>

                {/* Card title */}
                <h2 style={{
                  fontSize: '22px',
                  fontWeight: 600,
                  color: COLORS.ink,
                  letterSpacing: '-0.02em',
                  lineHeight: 1.25,
                  margin: 0,
                }}>
                  {title}
                </h2>

                {/* Agent attribution */}
                {(card.agentName || card.agentRole) && (
                  <p style={{
                    fontSize: '13px',
                    color: COLORS.stone,
                    marginTop: '6px',
                  }}>
                    {card.agentName}{card.agentRole ? ` \u00B7 ${card.agentRole}` : ''}
                  </p>
                )}

                {/* Card content */}
                <div style={{ marginTop: '24px' }}>
                  <CardContentRenderer
                    cardType={card.cardType}
                    cardData={card.cardData}
                    content={
                      typeof card.cardData?.content === 'string'
                        ? card.cardData.content as string
                        : (card.cardData?.summary as string) || ''
                    }
                  />
                </div>
              </div>

              {/* Section divider */}
              {index < session.cards.length - 1 && (
                <div style={{ height: '1px', backgroundColor: COLORS.whisper }} />
              )}
            </section>
          );
        })}
      </main>

      <div style={{ height: '1px', backgroundColor: COLORS.whisper, maxWidth: '720px', margin: '0 auto' }} />
      <ShareFooter date={session.createdAt} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Report share view (existing delivery package rendering, preserved exactly)
// ---------------------------------------------------------------------------
function ReportShareView({ pkg }: { pkg: TaskDeliveryPackage }) {
  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#f8f9fa',
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
    }}>
      {/* Header */}
      <header style={{
        backgroundColor: '#ffffff',
        borderBottom: '1px solid #e7e7e9',
        padding: '16px 24px',
        position: 'sticky',
        top: 0,
        zIndex: 100,
      }}>
        <div style={{
          maxWidth: '1200px',
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            {/* Emotix Logo */}
            <a href="/" style={{ textDecoration: 'none' }}>
              <svg width="32" height="32" viewBox="0 0 40 40" fill="none">
                <rect width="40" height="40" rx="8" fill="#6172f3" />
                <path d="M12 20C12 15.5817 15.5817 12 20 12V12C24.4183 12 28 15.5817 28 20V20C28 24.4183 24.4183 28 20 28V28C15.5817 28 12 24.4183 12 20V20Z" stroke="white" strokeWidth="2" />
                <circle cx="16.5" cy="18.5" r="1.5" fill="white" />
                <circle cx="23.5" cy="18.5" r="1.5" fill="white" />
                <path d="M16 23C16 23 17.5 25 20 25C22.5 25 24 23 24 23" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </a>
            <div>
              <div style={{ fontSize: '12px', color: '#6172f3', fontWeight: 500, marginBottom: '2px' }}>
                Shared Report
              </div>
              <h1 style={{ fontSize: '16px', fontWeight: 600, color: '#0f1013' }}>
                {pkg.title}
              </h1>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {pkg.deploymentUrl && (
              <a
                href={pkg.deploymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 16px',
                  backgroundColor: 'var(--accent)',
                  color: '#ffffff',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: 500,
                  textDecoration: 'none',
                  boxShadow: '0 1px 3px rgba(5, 150, 105, 0.3)',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  View Live
                </span>
              </a>
            )}
            {pkg.status && (
              <span style={{
                padding: '4px 10px',
                backgroundColor: pkg.status === 'completed' ? '#dcfce7' : '#fef3c7',
                color: pkg.status === 'completed' ? '#166534' : '#92400e',
                borderRadius: '20px',
                fontSize: '12px',
                fontWeight: 500,
                textTransform: 'capitalize',
              }}>
                {pkg.status}
              </span>
            )}
            <a
              href="/"
              style={{
                padding: '8px 16px',
                backgroundColor: 'var(--accent)',
                color: '#ffffff',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: 500,
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              Try Emotix
            </a>
          </div>
        </div>
      </header>

      {/* Report Content */}
      <main style={{ padding: '32px 24px' }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
          <ReportRenderer package={pkg} />
        </div>
      </main>

      {/* Footer */}
      <footer style={{
        backgroundColor: '#ffffff',
        borderTop: '1px solid #e7e7e9',
        padding: '24px',
        textAlign: 'center',
      }}>
        <p style={{ fontSize: '13px', color: '#9ca3af' }}>
          Generated by <a href="/" style={{ color: '#6172f3', textDecoration: 'none', fontWeight: 500 }}>Emotix</a> - AI Team Platform
        </p>
        {pkg.createdAt && (
          <p style={{ fontSize: '12px', color: '#d1d5db', marginTop: '4px' }}>
            Created {new Date(pkg.createdAt).toLocaleDateString('en-US', {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </p>
        )}
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main page component
// ---------------------------------------------------------------------------
export default function PublicSharePage() {
  const params = useParams();
  const token = params?.token as string;

  const [shareData, setShareData] = useState<ShareData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Update document title and OG tags based on loaded data
  useEffect(() => {
    if (shareData) {
      let title = 'Emotix';
      let description = 'AI-generated research by Emotix';

      switch (shareData.type) {
        case 'report': {
          const pkg = shareData.data;
          title = `${pkg.title} | Emotix Report`;
          description = pkg.executiveSummary
            ? pkg.executiveSummary.substring(0, 160) + '...'
            : `${pkg.title} - AI-generated research report by Emotix`;
          break;
        }
        case 'card': {
          const card = shareData.data;
          const cardTitle = (card.cardData?.title as string) || cardTypeLabel(card.cardType);
          title = `${cardTitle} | Emotix`;
          description = card.content
            ? card.content.substring(0, 160) + '...'
            : `${cardTitle} - AI-generated result by Emotix`;
          break;
        }
        case 'session': {
          const session = shareData.data;
          title = `${session.sessionTitle} | Emotix Session`;
          description = `${session.sessionTitle} - ${session.cards.length} result${session.cards.length !== 1 ? 's' : ''} generated by Emotix`;
          break;
        }
      }

      document.title = title;

      // Update or create meta tags
      const setMeta = (attr: string, key: string, content: string) => {
        let el = document.querySelector(`meta[${attr}="${key}"]`);
        if (!el) {
          el = document.createElement('meta');
          el.setAttribute(attr, key);
          document.head.appendChild(el);
        }
        el.setAttribute('content', content);
      };

      setMeta('name', 'description', description);
      setMeta('property', 'og:title', title);
      setMeta('property', 'og:description', description);
      setMeta('property', 'og:type', 'article');
      setMeta('property', 'og:site_name', 'Emotix');
    } else if (error) {
      document.title = 'Unavailable | Emotix';
    } else {
      document.title = 'Loading... | Emotix';
    }

    return () => {
      document.title = 'Emotix - AI Team Platform';
    };
  }, [shareData, error]);

  // Fetch data with fallback chain: report -> card -> session
  useEffect(() => {
    const fetchData = async () => {
      if (!token) {
        setError('Invalid share link');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);

        // 1. Try delivery package report
        try {
          const reportData = await getPublicReport(token);
          if (reportData) {
            setShareData({ type: 'report', data: reportData });
            return;
          }
        } catch {
          // Not a report token, continue
        }

        // 2. Try shared card
        const cardData = await getPublicCard(token);
        if (cardData) {
          setShareData({ type: 'card', data: cardData });
          return;
        }

        // 3. Try shared session
        const sessionData = await getPublicSession(token);
        if (sessionData) {
          setShareData({ type: 'session', data: sessionData });
          return;
        }

        // All three failed
        setError('This link is no longer available or has been revoked.');
      } catch (err: unknown) {
        const error = err as { code?: string; message?: string };
        if (error?.code === 'ERR_NETWORK' || error?.message?.includes('Network Error')) {
          setError('Unable to connect to server. This may be a network or CORS issue.');
        } else {
          setError('This link is no longer available or has been revoked.');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [token]);

  // Loading state
  if (loading) {
    return <LoadingScreen animation={<GenericAnimation />} text="Loading shared content..." />;
  }

  // Error / not found state
  if (error || !shareData) {
    return (
      <div style={{
        minHeight: '100vh',
        backgroundColor: COLORS.white,
        display: 'flex',
        flexDirection: 'column',
        fontFamily: FONT,
      }}>
        <ShareHeader />
        <div style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '48px 24px',
        }}>
          <div style={{
            textAlign: 'center',
            maxWidth: '420px',
          }}>
            <div style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              backgroundColor: COLORS.errorDim,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 24px',
            }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={COLORS.error} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            </div>
            <h1 style={{
              fontSize: '22px',
              fontWeight: 700,
              color: COLORS.ink,
              letterSpacing: '-0.03em',
              marginBottom: '8px',
            }}>
              Content Unavailable
            </h1>
            <p style={{
              fontSize: '15px',
              color: COLORS.stone,
              lineHeight: 1.6,
              marginBottom: '28px',
            }}>
              {error || 'This link is no longer available or has been revoked.'}
            </p>
            <a
              href="https://emotix.co"
              style={{
                display: 'inline-block',
                padding: '10px 24px',
                backgroundColor: COLORS.ink,
                color: COLORS.white,
                borderRadius: '6px',
                fontSize: '14px',
                fontWeight: 500,
                textDecoration: 'none',
                letterSpacing: '-0.01em',
              }}
            >
              Go to Emotix
            </a>
          </div>
        </div>
      </div>
    );
  }

  // Route to the correct renderer
  switch (shareData.type) {
    case 'card':
      return <SharedCardView card={shareData.data} />;
    case 'session':
      return <SharedSessionView session={shareData.data} />;
    case 'report':
      return <ReportShareView pkg={shareData.data} />;
  }
}
