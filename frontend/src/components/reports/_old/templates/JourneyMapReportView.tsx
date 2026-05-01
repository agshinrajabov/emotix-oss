'use client';

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { TaskDeliveryPackage, ReportLayout } from '@/types/deliveryPackage';
import { MermaidDiagram } from '@/components/ui/MermaidDiagram';
import { ArtifactRenderer } from '../ArtifactRenderer';
import {
  MapPin,
  TrendingUp,
  AlertCircle,
  Lightbulb,
  Footprints,
  Calendar,
  User,
  Layout,
  Flag,
  ArrowRight
} from 'lucide-react';

// ============================================================================
// 🔧 DYNAMIC CONFIGURATION
// ============================================================================

interface FallbackConfig {
  diagramTitle: string;
  showJourneySections: boolean;
  icon: React.ElementType | null;
}

const FALLBACK_CONFIG: Record<string, FallbackConfig> = {
  journey: { diagramTitle: 'User Flow Diagram', showJourneySections: true, icon: Footprints },
  chart: { diagramTitle: 'Data Visualization', showJourneySections: false, icon: TrendingUp },
  mind_map: { diagramTitle: 'Mind Map', showJourneySections: false, icon: Layout },
  information_architecture: { diagramTitle: 'Information Architecture', showJourneySections: false, icon: Layout },
  comprehensive: { diagramTitle: 'Research Deliverables', showJourneySections: false, icon: Layout },
};

function getDisplayConfig(layout?: ReportLayout | null): {
  badge: string;
  badgeColor: { bg: string; text: string };
  diagramTitle: string;
  showJourneySections: boolean;
} {
  const reportType = layout?.type || 'journey';
  const fallback = FALLBACK_CONFIG[reportType] || FALLBACK_CONFIG.journey;

  if (layout?.displayConfig) {
    return {
      badge: layout.displayConfig.badgeText,
      badgeColor: {
        bg: layout.displayConfig.badgeBackgroundColor,
        text: layout.displayConfig.badgeTextColor,
      },
      diagramTitle: fallback.diagramTitle,
      showJourneySections: fallback.showJourneySections,
    };
  }

  return {
    badge: 'JOURNEY REPORT',
    badgeColor: { bg: 'var(--blue-primary-100)', text: 'var(--blue-primary-700)' },
    diagramTitle: fallback.diagramTitle,
    showJourneySections: fallback.showJourneySections,
  };
}

interface JourneyMapReportViewProps {
  package: TaskDeliveryPackage;
  layout?: ReportLayout | null;
}

export function JourneyMapReportView({ package: pkg, layout }: JourneyMapReportViewProps) {
  const touchpoints = pkg.customSections?.touchpoints || [];
  const painPoints = pkg.customSections?.painPoints || [];
  const opportunities = pkg.customSections?.opportunities || [];
  const visualFlowchart = pkg.customSections?.visualFlowchart;
  const reportType = pkg.reportType || layout?.type || 'journey';
  const { badge: badgeText, badgeColor, diagramTitle, showJourneySections } = getDisplayConfig(layout);

  const getEmotionIcon = (emotion: string) => {
    const emotionLower = (emotion || '').toLowerCase();
    if (emotionLower.includes('positive') || emotionLower.includes('happy') || emotionLower.includes('satisfied')) {
      return <span style={{ fontSize: '24px', lineHeight: 1 }}>😃</span>;
    } else if (emotionLower.includes('negative') || emotionLower.includes('frustrated') || emotionLower.includes('angry')) {
      return <span style={{ fontSize: '24px', lineHeight: 1 }}>😫</span>;
    } else {
      return <span style={{ fontSize: '24px', lineHeight: 1 }}>😐</span>;
    }
  };

  const SectionHeader = ({ icon: Icon, title, color }: { icon: any, title: string, color: string }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: '32px', height: '32px', borderRadius: '8px',
        backgroundColor: `${color}15`, color: color
      }}>
        <Icon size={18} strokeWidth={2.5} />
      </div>
      <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '-0.02em', margin: 0 }}>
        {title}
      </h2>
    </div>
  );

  const Card = ({ children, style }: { children: React.ReactNode, style?: React.CSSProperties }) => (
    <div style={{
      backgroundColor: 'var(--surface-pure)',
      border: '1px solid var(--stroke-secondary)',
      borderRadius: 'var(--radius-12)',
      padding: '24px',
      boxShadow: '0px 2px 4px rgba(0,0,0,0.02)',
      ...style
    }}>
      {children}
    </div>
  );

  return (
    <div style={{
      width: '100%',
      backgroundColor: 'var(--surface-lv1)',
      minHeight: '100vh',
      padding: '40px',
      fontFamily: 'Inter, sans-serif',
      color: 'var(--text-primary)'
    }}>

      {/* 🟢 HEADER HERO */}
      <div style={{ marginBottom: '40px' }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: '8px',
          padding: '6px 12px', backgroundColor: badgeColor.bg, color: badgeColor.text,
          borderRadius: '20px', fontSize: '12px', fontWeight: 700, marginBottom: '20px',
          boxShadow: '0 2px 6px rgba(0,0,0,0.1)'
        }}>
          <Flag size={14} /> {badgeText}
        </div>
        <h1 style={{
          fontSize: '42px', fontWeight: 800, color: 'var(--text-primary)',
          marginBottom: '16px', lineHeight: '1.1', letterSpacing: '-0.03em'
        }}>
          {pkg.title}
        </h1>
        <div style={{ display: 'flex', gap: '24px', fontSize: '14px', color: 'var(--text-secondary)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <User size={14} /> By {pkg.deliveredBy?.name || 'AI Researcher'}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Calendar size={14} /> {new Date(pkg.createdAt).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
        </div>
      </div>

      {/* 📄 EXECUTIVE SUMMARY */}
      <Card style={{ marginBottom: '40px', borderLeft: '4px solid var(--blue-primary-500)' }}>
        <SectionHeader icon={Layout} title="Executive Overview" color="var(--blue-primary-500)" />
        <div className="prose prose-sm max-w-none" style={{ color: 'var(--text-secondary)', fontSize: '15px', lineHeight: '1.7' }}>
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
            p: ({ node, ...props }) => <p style={{ marginBottom: '16px' }} {...props} />,
            strong: ({ node, ...props }) => <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }} {...props} />,
            ul: ({ node, ...props }) => <ul style={{ marginLeft: '20px', marginBottom: '16px', listStyleType: 'disc' }} {...props} />,
            li: ({ node, ...props }) => <li style={{ marginBottom: '8px' }} {...props} />
          }}>
            {pkg.executiveSummary}
          </ReactMarkdown>
        </div>
      </Card>

      {/* 🎨 VISUAL DIAGRAM */}
      {(visualFlowchart || reportType === 'chart' || reportType === 'mind_map' || reportType === 'information_architecture') && (
        <Card style={{ marginBottom: '48px', padding: '0', overflow: 'hidden' }}>
          <div style={{ padding: '24px 24px 0 24px' }}>
            <SectionHeader icon={Layout} title={diagramTitle} color="#8b5cf6" />
          </div>
          <div style={{
            backgroundColor: '#fafafa',
            borderTop: '1px solid var(--stroke-secondary)',
            borderBottom: '1px solid var(--stroke-secondary)',
            display: 'flex',
            justifyContent: 'center',
            padding: '32px'
          }}>
            {visualFlowchart ? (
              <MermaidDiagram chart={visualFlowchart} />
            ) : (
              <div style={{ color: '#9ca3af', fontStyle: 'italic' }}>Visualization generating...</div>
            )}
          </div>
        </Card>
      )}

      {/* 🗺️ JOURNEY STAGES (Timeline) */}
      {showJourneySections && touchpoints.length > 0 && (
        <div style={{ marginBottom: '48px' }}>
          <SectionHeader icon={MapPin} title="User Journey Stages" color="#ec4899" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {touchpoints.map((step: any, i: number) => (
              <Card key={i} style={{ display: 'flex', gap: '24px', alignItems: 'flex-start', position: 'relative' }}>
                {/* Step Indicator */}
                <div style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', minWidth: '80px'
                }}>
                  <div style={{
                    width: '32px', height: '32px', borderRadius: '50%',
                    backgroundColor: 'var(--text-primary)', color: '#fff',
                    display: 'grid', placeItems: 'center', fontWeight: 700
                  }}>
                    {i + 1}
                  </div>
                  {/* Vertical Line Connector (optional, CSS hacky here so excluded for simplicity) */}
                </div>

                {/* Content */}
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                    <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>{step.stage}</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                      {step.emotion && getEmotionIcon(step.emotion)}
                      <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '4px' }}>{step.emotion}</span>
                    </div>
                  </div>

                  <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '16px', lineHeight: '1.6' }}>
                    {step.description}
                  </p>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', fontSize: '13px' }}>
                    {step.doing && (
                      <div style={{ backgroundColor: '#f8fafc', padding: '12px', borderRadius: '8px' }}>
                        <div style={{ fontWeight: 600, color: '#334155', marginBottom: '4px', textTransform: 'uppercase', fontSize: '11px' }}>Doing</div>
                        <div style={{ color: '#475569' }}>{step.doing}</div>
                      </div>
                    )}
                    {step.thinking && (
                      <div style={{ backgroundColor: '#f8fafc', padding: '12px', borderRadius: '8px' }}>
                        <div style={{ fontWeight: 600, color: '#334155', marginBottom: '4px', textTransform: 'uppercase', fontSize: '11px' }}>Thinking</div>
                        <div style={{ color: '#475569' }}>{step.thinking}</div>
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* ⚠️ PAIN POINTS & OPPORTUNITIES */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '40px', marginBottom: '48px' }}>
        {painPoints.length > 0 && (
          <div>
            <SectionHeader icon={AlertCircle} title="Pain Points" color="#ef4444" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {painPoints.map((point: any, i: number) => (
                <Card key={i} style={{ padding: '16px', borderLeft: '3px solid #ef4444' }}>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{point.issue || point}</div>
                  {point.impact && <div style={{ fontSize: '13px', color: '#b91c1c', marginTop: '4px' }}>Impact: {point.impact}</div>}
                </Card>
              ))}
            </div>
          </div>
        )}
        {opportunities.length > 0 && (
          <div>
            <SectionHeader icon={Lightbulb} title="Opportunities" color="#f59e0b" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {opportunities.map((opp: any, i: number) => (
                <Card key={i} style={{ padding: '16px', borderLeft: '3px solid #f59e0b' }}>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{opp.suggestion || opp}</div>
                  {opp.priority && <div style={{ fontSize: '13px', color: '#b45309', marginTop: '4px' }}>Priority: {opp.priority}</div>}
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 📦 ARTIFACTS */}
      {pkg.artifacts && pkg.artifacts.length > 0 && (
        <div style={{ marginBottom: '48px' }}>
          <SectionHeader icon={Layout} title="Supporting Artifacts" color="#6366f1" />
          <ArtifactRenderer artifacts={pkg.artifacts} />
        </div>
      )}

      {/* 👣 NEXT STEPS */}
      {pkg.nextSteps && pkg.nextSteps.length > 0 && (
        <Card style={{ background: 'linear-gradient(to right, #f8fafc, #fff)' }}>
          <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ArrowRight size={20} /> Recommended Next Steps
          </h3>
          <div style={{ display: 'grid', gap: '12px' }}>
            {pkg.nextSteps.map((step, i) => (
              <div key={i} style={{ display: 'flex', gap: '16px', alignItems: 'center', padding: '16px', backgroundColor: '#fff', borderRadius: '8px', border: '1px solid var(--stroke-secondary)' }}>
                <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: 'var(--text-primary)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: '12px', fontWeight: 700 }}>{i + 1}</div>
                <span style={{ fontSize: '15px', fontWeight: 500 }}>{step}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

    </div>
  );
}
