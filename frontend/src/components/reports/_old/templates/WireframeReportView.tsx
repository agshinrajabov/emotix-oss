'use client';

import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { TaskDeliveryPackage, ReportLayout } from '@/types/deliveryPackage';
import {
  FileText,
  Layout,
  Lightbulb,
  Target,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Monitor,
  MousePointer
} from 'lucide-react';
import { ArtifactRenderer } from '../ArtifactRenderer';

interface WireframeReportViewProps {
  package: TaskDeliveryPackage;
  layout?: ReportLayout | null;
}

export function WireframeReportView({ package: pkg }: WireframeReportViewProps) {
  // Extract wireframe data
  const wireframeDesigns = pkg.customSections?.wireframeDesigns as Array<{
    svgContent: string;
    title: string;
    pageName: string;
    deviceType: string;
    components: string[];
  }> || [];

  // Backward compatibility
  const wireframeSvg = pkg.customSections?.wireframeSvg || '';
  const pageName = pkg.customSections?.pageName || pkg.title || 'Wireframe';
  const deviceType = pkg.customSections?.deviceType || 'desktop';
  const components = pkg.customSections?.components || [];

  const hasMultipleDesigns = wireframeDesigns.length > 0;
  const designsToShow = hasMultipleDesigns ? wireframeDesigns : wireframeSvg ? [{
    svgContent: wireframeSvg,
    title: pageName,
    pageName,
    deviceType,
    components,
  }] : [];

  // Expanded state
  const initialExpanded: Record<number, boolean> = {};
  designsToShow.forEach((_, index) => { initialExpanded[index] = true; });
  const [wireframeExpanded, setWireframeExpanded] = useState<Record<number, boolean>>(initialExpanded);

  // Copy state
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  // Helpers
  const scaleUpSvgForFigma = (svgContent: string): string => {
    const SCALE = 2;
    let scaledSvg = svgContent.replace(/width="(\d+)"/, (_, w) => `width="${parseInt(w) * SCALE}"`);
    scaledSvg = scaledSvg.replace(/height="(\d+)"/, (_, h) => `height="${parseInt(h) * SCALE}"`);
    return scaledSvg.replace('<svg', '<!-- Emotix Design - Paste this in Figma (Cmd+V) -->\n<svg');
  };

  const handleCopyToFigma = async (svgContent: string, index: number) => {
    try {
      const scaledSvg = scaleUpSvgForFigma(svgContent);
      await navigator.clipboard.writeText(scaledSvg);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 3000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const isUIDesign = pkg.reportType === 'ui_design';
  const badgeText = isUIDesign ? 'UI DESIGN' : 'WIREFRAME';
  // Use purple/fuchsia theme
  const badgeColor = isUIDesign
    ? { bg: '#fae8ff', text: '#d946ef' }
    : { bg: '#f3e8ff', text: '#9333ea' };

  const parsedInsights = pkg.keyFindings ? (Array.isArray(pkg.keyFindings) ? pkg.keyFindings : []) : [];
  const parsedRationale = pkg.customSections?.designRationale || [];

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
          <Layout size={14} /> {badgeText}
        </div>
        <h1 style={{
          fontSize: '42px', fontWeight: 800, color: 'var(--text-primary)',
          marginBottom: '16px', lineHeight: '1.1', letterSpacing: '-0.03em'
        }}>
          {pkg.title}
        </h1>
        <div style={{ display: 'flex', gap: '24px', fontSize: '14px', color: 'var(--text-secondary)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <MousePointer size={14} /> By {pkg.deliveredBy?.name || 'AI Designer'}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            📅 {new Date(pkg.createdAt).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
        </div>
      </div>

      {/* 📄 EXECUTIVE SUMMARY */}
      <Card style={{ marginBottom: '40px', borderLeft: '4px solid #a855f7' }}>
        <SectionHeader icon={FileText} title="Design Overview" color="#a855f7" />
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

      {/* 🎨 WIREFRAME DESIGNS */}
      <div style={{ marginBottom: '48px' }}>
        <SectionHeader icon={Layout} title={hasMultipleDesigns ? "Screens" : "Design"} color="#8b5cf6" />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
          {designsToShow.map((design, i) => (
            <Card key={i} style={{ padding: '0', overflow: 'hidden' }}>
              {/* Toolbar */}
              <div style={{
                padding: '16px 24px', backgroundColor: '#fafafa', borderBottom: '1px solid var(--stroke-secondary)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ padding: '6px', backgroundColor: '#fff', borderRadius: '6px', border: '1px solid var(--stroke-secondary)' }}>
                    <Monitor size={16} color="#6b7280" />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '15px', fontWeight: 600, margin: 0 }}>{design.title || design.pageName}</h3>
                    <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>{design.deviceType}</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '12px' }}>
                  <button
                    onClick={() => handleCopyToFigma(design.svgContent, i)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      padding: '8px 16px', borderRadius: '8px',
                      backgroundColor: copiedIndex === i ? '#dcfce7' : '#fff',
                      border: copiedIndex === i ? '1px solid #22c55e' : '1px solid var(--stroke-secondary)',
                      color: copiedIndex === i ? '#166534' : 'var(--text-secondary)',
                      fontSize: '13px', fontWeight: 600, cursor: 'pointer',
                      transition: 'all 0.2s'
                    }}
                  >
                    {copiedIndex === i ? <Check size={14} /> : <Copy size={14} />}
                    {copiedIndex === i ? 'Copied!' : 'Copy to Figma'}
                  </button>
                  <button
                    onClick={() => setWireframeExpanded(prev => ({ ...prev, [i]: !prev[i] }))}
                    style={{ padding: '8px', borderRadius: '8px', border: '1px solid var(--stroke-secondary)', backgroundColor: '#fff', cursor: 'pointer' }}
                  >
                    {wireframeExpanded[i] ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                </div>
              </div>

              {/* Canvas */}
              {wireframeExpanded[i] && (
                <>
                  <div style={{
                    backgroundColor: '#f3f4f6', padding: '40px',
                    display: 'flex', justifyContent: 'center', alignItems: 'center',
                    minHeight: '400px', overflow: 'auto'
                  }}>
                    <div
                      dangerouslySetInnerHTML={{ __html: design.svgContent }}
                      style={{
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                        borderRadius: '4px', backgroundColor: '#fff'
                      }}
                    />
                  </div>

                  {/* Components List */}
                  {design.components && design.components.length > 0 && (
                    <div style={{ padding: '24px', backgroundColor: '#fff', borderTop: '1px solid var(--stroke-secondary)' }}>
                      <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-tertiary)', marginBottom: '12px', textTransform: 'uppercase' }}>Components Used</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {design.components.map((comp: string, j: number) => (
                          <div key={j} style={{ padding: '6px 12px', backgroundColor: '#f9fafb', border: '1px solid var(--stroke-secondary)', borderRadius: '6px', fontSize: '13px', color: '#4b5563' }}>
                            {comp}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </Card>
          ))}
        </div>
      </div>

      {/* 💡 DESIGN INSIGHTS & RATIONALE */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '40px', marginBottom: '48px' }}>
        {parsedInsights.length > 0 && (
          <div>
            <SectionHeader icon={Lightbulb} title="Design Insights" color="#f59e0b" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {parsedInsights.map((insight: any, i) => (
                <Card key={i} style={{ padding: '16px', borderLeft: '3px solid #f59e0b' }}>
                  <div style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)' }}>
                    {typeof insight === 'string' ? insight : insight.title || insight.description}
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}
        {parsedRationale.length > 0 && (
          <div>
            <SectionHeader icon={Target} title="Design Rationale" color="#10b981" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {parsedRationale.map((rat: any, i: number) => (
                <Card key={i} style={{ padding: '16px', borderLeft: '3px solid #10b981' }}>
                  <div style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)' }}>
                    {typeof rat === 'string' ? rat : rat.title || rat.description}
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 📦 ARTIFACTS */}
      {pkg.artifacts && pkg.artifacts.length > 0 && (
        <div style={{ marginBottom: '48px' }}>
          <SectionHeader icon={FileText} title="Design Assets" color="#ec4899" />
          <ArtifactRenderer artifacts={pkg.artifacts} />
        </div>
      )}

      {/* 👣 NEXT STEPS */}
      {pkg.nextSteps && pkg.nextSteps.length > 0 && (
        <Card style={{ background: 'linear-gradient(to right, #f8fafc, #fff)' }}>
          <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ArrowRight size={20} /> Next Iteration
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
