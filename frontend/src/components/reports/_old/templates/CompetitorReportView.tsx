'use client';

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { TaskDeliveryPackage, ReportLayout } from '@/types/deliveryPackage';
import { ArtifactRenderer } from '../ArtifactRenderer';
import {
  Trophy,
  AlertTriangle,
  TrendingUp,
  Shield,
  Target,
  Lightbulb,
  ArrowRight,
  Zap,
  Layout,
  Search,
  Globe,
} from 'lucide-react';

interface CompetitorReportViewProps {
  package: TaskDeliveryPackage;
  layout?: ReportLayout | null;
}

export function CompetitorReportView({ package: pkg }: CompetitorReportViewProps) {
  // ============================================================================
  // 🧹 DATA PARSING HELPERS
  // ============================================================================
  const parseSwotItem = (item: any): { title: string; description?: string } => {
    if (typeof item === 'string') {
      if (item.trim().startsWith('{')) {
        try {
          const parsed = JSON.parse(item);
          if (parsed.title || parsed.description) {
            return { title: parsed.title || '', description: parsed.description };
          }
        } catch { /* ignore */ }
      }
      return { title: item };
    }
    if (typeof item === 'object' && item !== null) {
      return { title: item.title || item.name || '', description: item.description };
    }
    return { title: String(item) };
  };

  const parseSwotArray = (value: any): { title: string; description?: string }[] => {
    if (!value) return [];
    if (Array.isArray(value)) return value.map(parseSwotItem);
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) return parsed.map(parseSwotItem);
      } catch {
        return [{ title: value }];
      }
    }
    return [];
  };

  const parseRecommendations = (value: any): { title: string; description?: string; actionability?: string }[] => {
    if (!value) return [];
    if (Array.isArray(value)) {
      return value.map((item: any) => {
        if (typeof item === 'string') {
          if (item.trim().startsWith('{')) {
            try {
              const parsed = JSON.parse(item);
              return { title: parsed.title || '', description: parsed.description, actionability: parsed.actionability };
            } catch { return { title: item }; }
          }
          return { title: item };
        }
        if (typeof item === 'object' && item !== null) {
          return { title: item.title || '', description: item.description, actionability: item.actionability };
        }
        return { title: String(item) };
      });
    }
    return [];
  };

  // ============================================================================
  // 📊 DATA PREPARATION
  // ============================================================================
  const rawSwotData = pkg.customSections?.swotAnalysis || { strengths: [], weaknesses: [], opportunities: [], threats: [] };
  const swotData = {
    strengths: parseSwotArray(rawSwotData.strengths),
    weaknesses: parseSwotArray(rawSwotData.weaknesses),
    opportunities: parseSwotArray(rawSwotData.opportunities),
    threats: parseSwotArray(rawSwotData.threats),
  };
  const competitors = pkg.customSections?.competitors || [];
  const parsedFindings = pkg.keyFindings ? parseSwotArray(pkg.keyFindings) : [];
  const parsedRecommendations = pkg.recommendations ? parseRecommendations(pkg.recommendations) : [];

  // ============================================================================
  // 🎨 STYLES & COMPONENTS
  // ============================================================================
  // Using global CSS variables: --surface-lv1, --surface-pure, --stroke-secondary, --text-primary

  const SectionHeader = ({ icon: Icon, title, color }: { icon: any, title: string, color: string }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: '32px', height: '32px', borderRadius: '8px',
        backgroundColor: `${color}15`, color: color // 15% opacity bg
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
      backgroundColor: 'var(--surface-lv1)', // App-like background
      minHeight: '100vh',
      padding: '40px',
      fontFamily: 'Inter, sans-serif',
      color: 'var(--text-primary)'
    }}>

      {/* 🟢 HEADER HERO */}
      <div style={{ marginBottom: '40px' }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: '8px',
          padding: '6px 12px', backgroundColor: 'var(--blue-primary-100)', color: 'var(--blue-primary-700)',
          borderRadius: '20px', fontSize: '12px', fontWeight: 700, marginBottom: '20px',
          boxShadow: '0 2px 6px rgba(97, 114, 243, 0.15)'
        }}>
          <Trophy size={14} /> COMPETITIVE INTELLIGENCE
        </div>
        <h1 style={{
          fontSize: '42px', fontWeight: 800, color: 'var(--text-primary)',
          marginBottom: '16px', lineHeight: '1.1', letterSpacing: '-0.03em'
        }}>
          {pkg.title}
        </h1>
        <div style={{ display: 'flex', gap: '24px', fontSize: '14px', color: 'var(--text-secondary)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: '#ddd', display: 'grid', placeItems: 'center', fontSize: '10px' }}>🤖</div>
            By {pkg.deliveredBy?.name || 'AI Analyst'}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            📅 {new Date(pkg.createdAt).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
        </div>
      </div>

      {/* 📄 EXECUTIVE SUMMARY CARD */}
      <Card style={{ marginBottom: '40px', borderLeft: '4px solid var(--blue-primary-500)' }}>
        <SectionHeader icon={Layout} title="Executive Summary" color="var(--blue-primary-500)" />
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

      {/* ⚔️ SWOT MATRIX GRID */}
      <div style={{ marginBottom: '48px' }}>
        <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Shield size={24} color="var(--text-primary)" /> Strategic Analysis
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
          {/* Strengths */}
          <Card style={{ backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px', color: '#15803d' }}>
              <TrendingUp size={20} /> <h3 style={{ fontWeight: 700 }}>Strengths</h3>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {swotData.strengths.map((item, i) => (
                <div key={i} style={{ backgroundColor: '#fff', padding: '12px', borderRadius: '8px', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                  <div style={{ fontWeight: 600, fontSize: '14px', color: '#15803d' }}>{item.title}</div>
                  {item.description && <div style={{ fontSize: '13px', color: '#4b5563', marginTop: '4px' }}>{item.description}</div>}
                </div>
              ))}
            </div>
          </Card>
          {/* Weaknesses */}
          <Card style={{ backgroundColor: '#fef2f2', borderColor: '#fecaca' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px', color: '#b91c1c' }}>
              <AlertTriangle size={20} /> <h3 style={{ fontWeight: 700 }}>Weaknesses</h3>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {swotData.weaknesses.map((item, i) => (
                <div key={i} style={{ backgroundColor: '#fff', padding: '12px', borderRadius: '8px', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                  <div style={{ fontWeight: 600, fontSize: '14px', color: '#b91c1c' }}>{item.title}</div>
                  {item.description && <div style={{ fontSize: '13px', color: '#4b5563', marginTop: '4px' }}>{item.description}</div>}
                </div>
              ))}
            </div>
          </Card>
          {/* Opportunities */}
          <Card style={{ backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px', color: '#1d4ed8' }}>
              <Zap size={20} /> <h3 style={{ fontWeight: 700 }}>Opportunities</h3>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {swotData.opportunities.map((item, i) => (
                <div key={i} style={{ backgroundColor: '#fff', padding: '12px', borderRadius: '8px', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                  <div style={{ fontWeight: 600, fontSize: '14px', color: '#1d4ed8' }}>{item.title}</div>
                  {item.description && <div style={{ fontSize: '13px', color: '#4b5563', marginTop: '4px' }}>{item.description}</div>}
                </div>
              ))}
            </div>
          </Card>
          {/* Threats */}
          <Card style={{ backgroundColor: '#fff7ed', borderColor: '#fed7aa' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px', color: '#c2410c' }}>
              <Target size={20} /> <h3 style={{ fontWeight: 700 }}>Threats</h3>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {swotData.threats.map((item, i) => (
                <div key={i} style={{ backgroundColor: '#fff', padding: '12px', borderRadius: '8px', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                  <div style={{ fontWeight: 600, fontSize: '14px', color: '#c2410c' }}>{item.title}</div>
                  {item.description && <div style={{ fontSize: '13px', color: '#4b5563', marginTop: '4px' }}>{item.description}</div>}
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* 🆚 COMPETITOR CARDS */}
      {competitors.length > 0 && (
        <div style={{ marginBottom: '48px' }}>
          <SectionHeader icon={Search} title="Market Players" color="#8b5cf6" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
            {competitors.map((comp: any, i: number) => (
              <Card key={i} style={{ padding: '0', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                <div style={{ padding: '24px', backgroundColor: '#fafafa', borderBottom: '1px solid var(--stroke-secondary)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                    <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>{comp.name}</h3>
                    {comp.marketShare && <span style={{ padding: '4px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 600, backgroundColor: '#eef2ff', color: '#6366f1' }}>{comp.marketShare}</span>}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                    {comp.website && <a href={comp.website} target="_blank" rel="noopener" style={{ fontSize: '12px', color: '#636466', display: 'flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}><Globe size={12} /> Website</a>}
                  </div>
                </div>
                <div style={{ padding: '24px', flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: '1.6', margin: 0 }}>{comp.description}</p>
                  {comp.features && Array.isArray(comp.features) && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: 'auto' }}>
                      {comp.features.slice(0, 4).map((f: string, j: number) => (
                        <span key={j} style={{ fontSize: '11px', padding: '4px 8px', borderRadius: '4px', backgroundColor: '#f3f4f6', color: '#4b5563' }}>{f}</span>
                      ))}
                      {comp.features.length > 4 && <span style={{ fontSize: '11px', padding: '4px 8px', color: '#9ca3af' }}>+{comp.features.length - 4} more</span>}
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* 💡 KEY FINDINGS & RECOMMENDATIONS GRID */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '40px', marginBottom: '48px' }}>
        <div>
          <SectionHeader icon={Lightbulb} title="Key Findings" color="#f59e0b" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {parsedFindings.map((finding, i) => (
              <Card key={i} style={{ padding: '20px', borderLeft: '3px solid #f59e0b' }}>
                <div style={{ fontWeight: 600, fontSize: '15px', color: 'var(--text-primary)', marginBottom: '8px' }}>{finding.title}</div>
                {finding.description && <div style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: '1.5' }}>{finding.description}</div>}
              </Card>
            ))}
          </div>
        </div>
        <div>
          <SectionHeader icon={ArrowRight} title="Strategic Moves" color="#10b981" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {parsedRecommendations.map((rec, i) => (
              <Card key={i} style={{ padding: '20px', borderLeft: '3px solid #10b981' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <div style={{ fontWeight: 600, fontSize: '15px', color: 'var(--text-primary)' }}>{rec.title}</div>
                  {rec.actionability && (
                    <span style={{
                      fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '12px', height: 'fit-content',
                      backgroundColor: rec.actionability === 'High' ? '#dcfce7' : '#f3f4f6',
                      color: rec.actionability === 'High' ? '#166534' : '#4b5563'
                    }}>{rec.actionability}</span>
                  )}
                </div>
                {rec.description && <div style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: '1.5' }}>{rec.description}</div>}
              </Card>
            ))}
          </div>
        </div>
      </div>

      {/* 📦 ARTIFACTS (Tables, Charts) */}
      {pkg.artifacts && pkg.artifacts.length > 0 && (
        <div style={{ marginBottom: '48px' }}>
          <SectionHeader icon={Layout} title="Supporting Artifacts" color="#6366f1" />
          <ArtifactRenderer artifacts={pkg.artifacts} />
        </div>
      )}

      {/* 👣 NEXT STEPS */}
      {pkg.nextSteps && pkg.nextSteps.length > 0 && (
        <Card style={{ background: 'linear-gradient(to right, #f8fafc, #fff)' }}>
          <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '20px' }}>Recommended Next Steps</h3>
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
