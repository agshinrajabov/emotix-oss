'use client';

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { TaskDeliveryPackage, ReportLayout } from '@/types/deliveryPackage';
import { ArtifactRenderer } from '../ArtifactRenderer';
import {
  MessageCircle,
  Users,
  FileText,
  Lightbulb,
  Quote,
  Layout,
  ArrowRight,
  Target
} from 'lucide-react';

interface InterviewReportViewProps {
  package: TaskDeliveryPackage;
  layout?: ReportLayout | null;
}

export function InterviewReportView({ package: pkg, layout }: InterviewReportViewProps) {
  // Data extraction
  const quotes = pkg.customSections?.participantQuotes || [];
  const deliverableTypeSummary = pkg.customSections?.deliverableTypeSummary || [];
  const rawVisualDeliverables = pkg.customSections?.visualFlowchart || [];
  // Filter out empty charts
  const visualDeliverables = Array.isArray(rawVisualDeliverables)
    ? rawVisualDeliverables.filter((v: any) => !v.svg?.includes('No data available'))
    : [];

  const reportType = pkg.reportType || layout?.type || 'interview';
  const isComprehensive = reportType === 'comprehensive' || visualDeliverables.length > 0;

  const parsedFindings = pkg.keyFindings ? (Array.isArray(pkg.keyFindings) ? pkg.keyFindings : []) : [];
  const parsedRecommendations = pkg.recommendations ? (Array.isArray(pkg.recommendations) ? pkg.recommendations : []) : [];

  // Config
  const badgeText = layout?.displayConfig?.badgeText || (reportType === 'comprehensive' ? 'COMPREHENSIVE RESEARCH' : 'USER INTERVIEWS');
  const badgeColor = {
    bg: layout?.displayConfig?.badgeBackgroundColor || 'var(--blue-primary-100)',
    text: layout?.displayConfig?.badgeTextColor || 'var(--blue-primary-700)'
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
          <MessageCircle size={14} /> {badgeText}
        </div>
        <h1 style={{
          fontSize: '42px', fontWeight: 800, color: 'var(--text-primary)',
          marginBottom: '16px', lineHeight: '1.1', letterSpacing: '-0.03em'
        }}>
          {pkg.title}
        </h1>
        <div style={{ display: 'flex', gap: '24px', fontSize: '14px', color: 'var(--text-secondary)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Users size={14} /> By {pkg.deliveredBy?.name || 'AI Researcher'}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            📅 {new Date(pkg.createdAt).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
        </div>
      </div>

      {/* 📄 EXECUTIVE SUMMARY */}
      <Card style={{ marginBottom: '40px', borderLeft: '4px solid var(--blue-primary-500)' }}>
        <SectionHeader icon={FileText} title="Executive Summary" color="var(--blue-primary-500)" />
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

      {/* 📊 SUMMARY CARDS (For Comprehensive Reports) */}
      {isComprehensive && deliverableTypeSummary.length > 0 && (
        <div style={{ marginBottom: '40px' }}>
          <SectionHeader icon={Layout} title="Research Scope" color="#6366f1" />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
            {deliverableTypeSummary.map((item: any, i: number) => {
              // Handle both string and object formats
              const displayText = typeof item === 'string' ? item : (item.displayName || item.type || 'Unknown');
              return (
                <div key={i} style={{
                  padding: '12px 20px', backgroundColor: '#fff', borderRadius: '50px',
                  border: '1px solid var(--stroke-secondary)', fontWeight: 600, fontSize: '14px',
                  color: 'var(--text-secondary)', boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
                }}>
                  ✨ {displayText}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 💡 FINDINGS & RECOMMENDATIONS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '40px', marginBottom: '48px' }}>
        <div>
          <SectionHeader icon={Lightbulb} title="Key Insights" color="#f59e0b" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {parsedFindings.slice(0, 5).map((finding: any, i: number) => (
              <Card key={i} style={{ padding: '20px', borderLeft: '3px solid #f59e0b' }}>
                <div style={{ fontWeight: 600, fontSize: '15px', color: 'var(--text-primary)', marginBottom: '8px' }}>
                  {typeof finding === 'string' ? finding : finding.title}
                </div>
                {typeof finding !== 'string' && finding.description && (
                  <div style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: '1.5' }}>
                    {finding.description}
                  </div>
                )}
              </Card>
            ))}
          </div>
        </div>
        <div>
          <SectionHeader icon={Target} title="Recommendations" color="#10b981" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {parsedRecommendations.slice(0, 5).map((rec: any, i: number) => (
              <Card key={i} style={{ padding: '20px', borderLeft: '3px solid #10b981' }}>
                <div style={{ fontWeight: 600, fontSize: '15px', color: 'var(--text-primary)', marginBottom: '8px' }}>
                  {typeof rec === 'string' ? rec : rec.title}
                </div>
                {typeof rec !== 'string' && rec.description && (
                  <div style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: '1.5' }}>
                    {rec.description}
                  </div>
                )}
              </Card>
            ))}
          </div>
        </div>
      </div>

      {/* 💬 PARTICIPANT QUOTES */}
      {quotes.length > 0 && (
        <div style={{ marginBottom: '48px' }}>
          <SectionHeader icon={Quote} title="Voice of the User" color="#ec4899" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px' }}>
            {quotes.map((q: any, i: number) => (
              <Card key={i} style={{ backgroundColor: '#fff0f5', borderColor: '#fbcfe8', position: 'relative' }}>
                <Quote size={32} color="#f9a8d4" style={{ position: 'absolute', top: '20px', left: '20px', opacity: 0.5 }} />
                <div style={{ position: 'relative', zIndex: 1, paddingLeft: '32px' }}>
                  <p style={{ fontSize: '16px', fontStyle: 'italic', color: '#831843', marginBottom: '16px', lineHeight: '1.6' }}>
                    "{q.quote || q.text || q}"
                  </p>
                  <div style={{ borderTop: '1px solid #fce7f3', paddingTop: '12px', fontSize: '13px', fontWeight: 600, color: '#be185d' }}>
                    — {q.participant || q.source || 'Participant'}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* 📦 ARTIFACTS (Transcripts etc) */}
      {pkg.artifacts && pkg.artifacts.length > 0 && (
        <div style={{ marginBottom: '48px' }}>
          <SectionHeader icon={FileText} title="Research Data" color="#8b5cf6" />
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
