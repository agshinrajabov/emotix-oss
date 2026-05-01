'use client';

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { TaskDeliveryPackage, ReportLayout } from '@/types/deliveryPackage';
import { ArtifactRenderer } from '../ArtifactRenderer';
import {
  BarChart2,
  Users,
  FileText,
  Lightbulb,
  Target,
  ArrowRight,
  MessageSquare,
  CheckCircle,
} from 'lucide-react';

interface SurveyReportViewProps {
  package: TaskDeliveryPackage;
  layout?: ReportLayout | null;
}

export function SurveyReportView({ package: pkg, layout }: SurveyReportViewProps) {
  // Data extraction
  const questions = pkg.customSections?.questions || [];

  const parsedFindings = pkg.keyFindings ? (Array.isArray(pkg.keyFindings) ? pkg.keyFindings : []) : [];
  const parsedRecommendations = pkg.recommendations ? (Array.isArray(pkg.recommendations) ? pkg.recommendations : []) : [];

  // Config
  const badgeText = layout?.displayConfig?.badgeText || 'SURVEY ANALYSIS';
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
          <BarChart2 size={14} /> {badgeText}
        </div>
        <h1 style={{
          fontSize: '42px', fontWeight: 800, color: 'var(--text-primary)',
          marginBottom: '16px', lineHeight: '1.1', letterSpacing: '-0.03em'
        }}>
          {pkg.title}
        </h1>
        <div style={{ display: 'flex', gap: '24px', fontSize: '14px', color: 'var(--text-secondary)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Users size={14} /> By {pkg.deliveredBy?.name || 'AI Analyst'}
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

      {/* 📊 KEY FINDINGS GRID */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px', marginBottom: '48px' }}>
        <Card style={{ backgroundColor: '#fff7ed', borderColor: '#ffedd5' }}>
          <SectionHeader icon={Lightbulb} title="Key Insights" color="#ea580c" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {parsedFindings.slice(0, 5).map((finding: any, i: number) => (
              <div key={i} style={{ display: 'flex', gap: '12px', alignItems: 'start' }}>
                <div style={{
                  minWidth: '24px', height: '24px', borderRadius: '50%',
                  backgroundColor: '#fff', color: '#ea580c',
                  display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: '12px'
                }}>{i + 1}</div>
                <div style={{ fontSize: '14px', color: '#431407', lineHeight: '1.5' }}>
                  {typeof finding === 'string' ? finding : finding.title || finding.description}
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card style={{ backgroundColor: '#ecfdf5', borderColor: '#d1fae5' }}>
          <SectionHeader icon={Target} title="Strategic Recommendations" color="#059669" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {parsedRecommendations.slice(0, 5).map((rec: any, i: number) => (
              <div key={i} style={{ display: 'flex', gap: '12px', alignItems: 'start' }}>
                <CheckCircle size={20} color="#059669" style={{ marginTop: '2px' }} />
                <div style={{ fontSize: '14px', color: '#064e3b', lineHeight: '1.5' }}>
                  {typeof rec === 'string' ? rec : rec.title || rec.description}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* ❓ SURVEY QUESTIONS */}
      {questions.length > 0 && (
        <div style={{ marginBottom: '48px' }}>
          <SectionHeader icon={MessageSquare} title="Question Analysis" color="#6366f1" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '24px' }}>
            {questions.map((q: any, i: number) => (
              <Card key={i} style={{ padding: '0', overflow: 'hidden' }}>
                <div style={{ padding: '20px', backgroundColor: '#fafafa', borderBottom: '1px solid var(--stroke-secondary)' }}>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#6366f1', marginBottom: '8px', textTransform: 'uppercase' }}>Question {i + 1}</div>
                  <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>{q.question}</h3>
                </div>
                <div style={{ padding: '24px' }}>
                  {q.stats && (
                    <div style={{ marginBottom: '16px' }}>
                      <h4 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-tertiary)', marginBottom: '12px' }}>KEY STATISTICS</h4>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                        {Object.entries(q.stats).map(([label, val]: [string, any], j) => (
                          <div key={j} style={{ padding: '8px 12px', backgroundColor: '#f8fafc', borderRadius: '6px', fontSize: '13px' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>{label}: </span>
                            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{String(val)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {q.insight && (
                    <div style={{ padding: '12px', backgroundColor: '#eff6ff', borderRadius: '8px', color: '#1e40af', fontSize: '14px', lineHeight: '1.6' }}>
                      <span style={{ fontWeight: 600 }}>Insight: </span> {q.insight}
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* 📦 ARTIFACTS */}
      {pkg.artifacts && pkg.artifacts.length > 0 && (
        <div style={{ marginBottom: '48px' }}>
          <SectionHeader icon={BarChart2} title="Charts & Data" color="#8b5cf6" />
          <ArtifactRenderer artifacts={pkg.artifacts} />
        </div>
      )}

      {/* 👣 NEXT STEPS */}
      {pkg.nextSteps && pkg.nextSteps.length > 0 && (
        <Card style={{ background: 'linear-gradient(to right, #f8fafc, #fff)' }}>
          <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ArrowRight size={20} /> Recommended Actions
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
