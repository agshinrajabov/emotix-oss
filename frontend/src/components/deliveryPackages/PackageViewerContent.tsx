'use client';

import { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { format } from 'date-fns';
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Lightbulb,
  Target,
  ArrowRight,
  CheckCircle2,
  Calendar,
  Clock,
  Cpu,
  Wrench,
  Zap,
} from 'lucide-react';
import type { TaskDeliveryPackage, Artifact } from '@/types/deliveryPackage';

interface PackageViewerContentProps {
  package: TaskDeliveryPackage;
}

interface Section {
  id: string;
  label: string;
  icon: React.ComponentType<any>;
  ref: React.RefObject<HTMLElement>;
}

export function PackageViewerContent({
  package: pkg
}: PackageViewerContentProps) {
  const [expandedArtifacts, setExpandedArtifacts] = useState<Set<string>>(new Set());
  const [activeSection, setActiveSection] = useState<string>('summary');

  // ✅ Section refs for scroll navigation
  const summaryRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null); // For PDF export
  const methodologyRef = useRef<HTMLElement>(null);
  const artifactsRef = useRef<HTMLElement>(null);
  const findingsRef = useRef<HTMLElement>(null);
  const insightsRef = useRef<HTMLElement>(null);
  const recommendationsRef = useRef<HTMLElement>(null);
  const nextStepsRef = useRef<HTMLElement>(null);

  const sections: Section[] = [
    { id: 'summary', label: 'Executive Summary', icon: FileText, ref: summaryRef },
    { id: 'methodology', label: 'Methodology', icon: CheckCircle2, ref: methodologyRef },
    { id: 'artifacts', label: 'Research Artifacts', icon: FileText, ref: artifactsRef },
    ...(pkg.keyFindings.length > 0 ? [{ id: 'findings', label: 'Key Findings', icon: CheckCircle2, ref: findingsRef }] : []),
    ...(pkg.insights.length > 0 ? [{ id: 'insights', label: 'Insights', icon: Lightbulb, ref: insightsRef }] : []),
    ...(pkg.recommendations.length > 0 ? [{ id: 'recommendations', label: 'Recommendations', icon: Target, ref: recommendationsRef }] : []),
    ...(pkg.nextSteps.length > 0 ? [{ id: 'nextSteps', label: 'Next Steps', icon: ArrowRight, ref: nextStepsRef }] : []),
  ];

  // ✅ Smooth scroll to section
  const scrollToSection = (sectionRef: React.RefObject<HTMLElement>, sectionId: string) => {
    if (sectionRef.current) {
      sectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveSection(sectionId);
    }
  };

  // ✅ Track active section on scroll
  useEffect(() => {
    const handleScroll = () => {
      const scrollPosition = window.scrollY + 150; // Offset for sticky header

      for (let i = sections.length - 1; i >= 0; i--) {
        const section = sections[i];
        if (section.ref.current && section.ref.current.offsetTop <= scrollPosition) {
          setActiveSection(section.id);
          break;
        }
      }
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [sections]);

  const toggleArtifact = (artifactId: string) => {
    setExpandedArtifacts((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(artifactId)) {
        newSet.delete(artifactId);
      } else {
        newSet.add(artifactId);
      }
      return newSet;
    });
  };

  const renderArtifactContent = (artifact: Artifact) => {
    // ✅ FIX: Try to render HTML/SVG/Markdown first, fallback to JSON only if none exist
    if (artifact.content.html && artifact.content.html.trim().length > 0) {
      return (
        <div
          className="prose max-w-none"
          style={{
            fontFamily: 'Inter, sans-serif',
            fontSize: '14px',
            lineHeight: '1.7',
            color: 'var(--text-primary)'
          }}
          dangerouslySetInnerHTML={{ __html: artifact.content.html }}
        />
      );
    }

    if (artifact.content.svg && artifact.content.svg.trim().length > 0) {
      return (
        <div
          className="w-full overflow-auto"
          dangerouslySetInnerHTML={{ __html: artifact.content.svg }}
        />
      );
    }

    if (artifact.content.markdown && artifact.content.markdown.trim().length > 0) {
      return (
        <div className="prose max-w-none whitespace-pre-wrap" style={{
          fontFamily: 'Inter, sans-serif',
          fontSize: '14px',
          lineHeight: '1.7',
          color: 'var(--text-primary)'
        }}>
          {artifact.content.markdown}
        </div>
      );
    }

    // ✅ Only show JSON if no other format available
    return (
      <div style={{
        backgroundColor: 'var(--surface-lv1)',
        padding: '16px',
        borderRadius: 'var(--radius-8)',
        overflow: 'auto',
        fontSize: '13px',
        fontFamily: 'monospace',
        color: 'var(--text-secondary)'
      }}>
        {JSON.stringify(artifact.content, null, 2)}
      </div>
    );
  };

  return (
    <>
      {/* ✅ Section Navigation */}
      <div style={{
        position: 'sticky',
        top: 0,
        left: 0,
        backgroundColor: 'var(--surface-lv1)',
        borderBottom: '1px solid var(--stroke-secondary)',
        padding: '12px 24px',
        overflowX: 'auto',
        zIndex: 9,
        display: 'flex',
        gap: '8px',
        whiteSpace: 'nowrap',
      }}>
        {sections.map((section) => {
          const Icon = section.icon;
          const isActive = activeSection === section.id;

          return (
            <button
              key={section.id}
              onClick={() => scrollToSection(section.ref, section.id)}
              className="button-hover"
              style={{
                padding: '8px 14px',
                borderRadius: 'var(--radius-8)',
                border: 'none',
                backgroundColor: isActive ? 'var(--blue-primary-500)' : 'transparent',
                color: isActive ? 'white' : 'var(--text-secondary)',
                fontSize: '13px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                transition: 'all 0.15s ease',
              }}
            >
              <Icon style={{ width: '14px', height: '14px' }} />
              {section.label}
            </button>
          );
        })}
      </div>

      {/* Header */}
      <div style={{
        position: 'sticky',
        top: 0,
        backgroundColor: 'var(--surface-pure)',
        borderBottom: '1px solid var(--stroke-secondary)',
        padding: '24px 32px',
        borderRadius: 'var(--radius-12) var(--radius-12) 0 0',
        zIndex: 10
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <div style={{ flex: 1, paddingRight: '32px' }}>
            <h1 style={{
              fontSize: '24px',
              fontWeight: 600,
              color: 'var(--text-primary)',
              fontFamily: 'Inter, sans-serif',
              marginBottom: '8px'
            }}>{pkg.title}</h1>
            {/* ✅ NEW: Show task name */}
            {pkg.task?.title && (
              <p style={{
                fontSize: '14px',
                fontWeight: 500,
                color: 'var(--blue-primary-500)',
                fontFamily: 'Inter, sans-serif',
                marginBottom: '8px'
              }}>
                Task: {pkg.task.title}
              </p>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '13px', color: 'var(--text-secondary)', fontFamily: 'Inter, sans-serif' }}>
              {/* ❌ REMOVED: Agent name - users don't need to see which AI agent created this */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Calendar style={{ width: '16px', height: '16px' }} />
                <span>{format(new Date(pkg.createdAt), 'MMMM d, yyyy')}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div ref={contentRef} style={{ padding: '24px 32px', display: 'flex', flexDirection: 'column', gap: '32px' }}>
        {/* Executive Summary */}
        <section ref={summaryRef as React.RefObject<HTMLDivElement>}>
          <h2 style={{
            fontSize: '16px',
            fontWeight: 600,
            color: 'var(--text-primary)',
            fontFamily: 'Inter, sans-serif',
            marginBottom: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <FileText style={{ width: '20px', height: '20px', color: 'var(--blue-primary-500)' }} />
            Executive Summary
          </h2>
          <div
            className="prose prose-sm max-w-none"
            style={{
              color: 'var(--text-secondary)',
              fontFamily: 'Inter, sans-serif',
              fontSize: '14px',
              lineHeight: '1.7',
            }}
          >
            <ReactMarkdown
              components={{
                p: ({ node, ...props }) => <p style={{ marginBottom: '12px', lineHeight: '1.7' }} {...props} />,
                ul: ({ node, ...props }) => <ul style={{ marginLeft: '24px', marginBottom: '16px', listStyleType: 'disc' }} {...props} />,
                ol: ({ node, ...props }) => <ol style={{ marginLeft: '24px', marginBottom: '16px', listStyleType: 'decimal' }} {...props} />,
                li: ({ node, ...props }) => <li style={{ marginBottom: '8px', lineHeight: '1.6' }} {...props} />,
                strong: ({ node, ...props }) => <strong style={{ fontWeight: 600, color: 'var(--text-primary)' }} {...props} />,
                h1: ({ node, ...props }) => <h1 style={{ fontSize: '20px', fontWeight: 600, marginTop: '20px', marginBottom: '12px', color: 'var(--text-primary)' }} {...props} />,
                h2: ({ node, ...props }) => <h2 style={{ fontSize: '18px', fontWeight: 600, marginTop: '18px', marginBottom: '10px', color: 'var(--text-primary)' }} {...props} />,
                h3: ({ node, ...props }) => <h3 style={{ fontSize: '16px', fontWeight: 600, marginTop: '16px', marginBottom: '8px', color: 'var(--text-primary)' }} {...props} />,
                h4: ({ node, ...props }) => <h4 style={{ fontSize: '15px', fontWeight: 600, marginTop: '14px', marginBottom: '6px', color: 'var(--text-primary)' }} {...props} />,
              }}
            >
              {pkg.executiveSummary}
            </ReactMarkdown>
          </div>
        </section>

        {/* Methodology */}
        <section ref={methodologyRef as React.RefObject<HTMLDivElement>} style={{
          backgroundColor: 'var(--surface-lv1)',
          borderRadius: 'var(--radius-12)',
          padding: '24px'
        }}>
          <h2 style={{
            fontSize: '16px',
            fontWeight: 600,
            color: 'var(--text-primary)',
            fontFamily: 'Inter, sans-serif',
            marginBottom: '12px'
          }}>Methodology</h2>
          <div
            className="prose prose-sm max-w-none"
            style={{
              color: 'var(--text-secondary)',
              fontFamily: 'Inter, sans-serif',
              fontSize: '14px',
              lineHeight: '1.7',
            }}
          >
            <ReactMarkdown
              components={{
                p: ({ node, ...props }) => <p style={{ marginBottom: '12px', lineHeight: '1.7' }} {...props} />,
                ul: ({ node, ...props }) => <ul style={{ marginLeft: '24px', marginBottom: '16px', listStyleType: 'disc' }} {...props} />,
                ol: ({ node, ...props }) => <ol style={{ marginLeft: '24px', marginBottom: '16px', listStyleType: 'decimal' }} {...props} />,
                li: ({ node, ...props }) => <li style={{ marginBottom: '8px', lineHeight: '1.6' }} {...props} />,
                strong: ({ node, ...props }) => <strong style={{ fontWeight: 600, color: 'var(--text-primary)' }} {...props} />,
                h1: ({ node, ...props }) => <h1 style={{ fontSize: '20px', fontWeight: 600, marginTop: '20px', marginBottom: '12px', color: 'var(--text-primary)' }} {...props} />,
                h2: ({ node, ...props }) => <h2 style={{ fontSize: '18px', fontWeight: 600, marginTop: '18px', marginBottom: '10px', color: 'var(--text-primary)' }} {...props} />,
                h3: ({ node, ...props }) => <h3 style={{ fontSize: '16px', fontWeight: 600, marginTop: '16px', marginBottom: '8px', color: 'var(--text-primary)' }} {...props} />,
                h4: ({ node, ...props }) => <h4 style={{ fontSize: '15px', fontWeight: 600, marginTop: '14px', marginBottom: '6px', color: 'var(--text-primary)' }} {...props} />,
              }}
            >
              {pkg.methodology}
            </ReactMarkdown>
          </div>
        </section>

        {/* Artifacts */}
        <section ref={artifactsRef as React.RefObject<HTMLDivElement>}>
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <FileText className="h-5 w-5 text-purple-600" />
            Research Artifacts ({pkg.artifacts.length})
          </h2>
          <div className="space-y-3">
            {pkg.artifacts.map((artifact) => (
              <div
                key={artifact.id}
                className="border border-gray-200 rounded-lg overflow-hidden"
              >
                <button
                  onClick={() => toggleArtifact(artifact.id)}
                  className="w-full flex items-center justify-between p-4 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex items-center justify-center w-8 h-8 rounded-full bg-purple-100 text-purple-600 text-sm font-medium">
                      {artifact.order}
                    </span>
                    <div className="text-left">
                      <h3 className="font-medium text-gray-900">{artifact.title}</h3>
                      {artifact.description && (
                        <p className="text-sm text-gray-500">{artifact.description}</p>
                      )}
                    </div>
                  </div>
                  {expandedArtifacts.has(artifact.id) ? (
                    <ChevronUp className="h-5 w-5 text-gray-400" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-gray-400" />
                  )}
                </button>
                {expandedArtifacts.has(artifact.id) && (
                  <div className="p-6 border-t border-gray-200 bg-white">
                    {renderArtifactContent(artifact)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Key Findings */}
        {pkg.keyFindings.length > 0 && (
          <section ref={findingsRef as React.RefObject<HTMLDivElement>} className="bg-yellow-50 rounded-lg p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-yellow-600" />
              Key Findings
            </h2>
            <ul className="space-y-3">
              {pkg.keyFindings.map((finding, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  <span className="flex items-center justify-center w-6 h-6 rounded-full bg-yellow-200 text-yellow-800 text-xs font-medium flex-shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span className="text-gray-700">{finding}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Insights */}
        {pkg.insights.length > 0 && (
          <section ref={insightsRef as React.RefObject<HTMLDivElement>}>
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Lightbulb className="h-5 w-5 text-orange-600" />
              Insights
            </h2>
            <ul className="space-y-3" style={{ listStyle: 'none', paddingLeft: 0 }}>
              {pkg.insights.map((insight, idx) => (
                <li key={idx} style={{
                  fontSize: '15px',
                  color: 'var(--text-primary)',
                  paddingLeft: '30px',
                  position: 'relative',
                  lineHeight: '1.7',
                  marginBottom: '10px',
                  fontFamily: 'Inter, sans-serif',
                }}>
                  <span style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    width: '20px',
                    height: '20px',
                    backgroundColor: '#F59E0B',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 600,
                  }}>
                    {idx + 1}
                  </span>
                  {insight}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Recommendations */}
        {pkg.recommendations.length > 0 && (
          <section ref={recommendationsRef as React.RefObject<HTMLDivElement>} className="bg-blue-50 rounded-lg p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Target className="h-5 w-5 text-blue-600" />
              Recommendations
            </h2>
            <ul className="space-y-3">
              {pkg.recommendations.map((rec, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  <span className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-200 text-blue-800 text-xs font-medium flex-shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span className="text-gray-700">{rec}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Next Steps */}
        {pkg.nextSteps.length > 0 && (
          <section ref={nextStepsRef as React.RefObject<HTMLDivElement>}>
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <ArrowRight className="h-5 w-5 text-green-600" />
              Next Steps
            </h2>
            <ul className="space-y-3" style={{ listStyle: 'none', paddingLeft: 0 }}>
              {pkg.nextSteps.map((step, idx) => (
                <li key={idx} style={{
                  fontSize: '14px',
                  color: 'var(--text-primary)',
                  paddingLeft: '30px',
                  position: 'relative',
                  lineHeight: '1.7',
                  fontFamily: 'Inter, sans-serif',
                }}>
                  <span style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    width: '20px',
                    height: '20px',
                    backgroundColor: '#10B981',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 600,
                  }}>
                    {idx + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ✨ NEW: Execution History */}
        {pkg.customSections?.executionHistory && (
          <section style={{
            backgroundColor: 'var(--surface-lv1)',
            borderRadius: 'var(--radius-12)',
            padding: '20px 24px',
            border: '1px solid var(--stroke-secondary)',
          }}>
            <h2 style={{
              fontSize: '15px',
              fontWeight: 600,
              color: 'var(--text-secondary)',
              fontFamily: 'Inter, sans-serif',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <Clock style={{ width: '18px', height: '18px', color: 'var(--text-tertiary)' }} />
              Execution Details
            </h2>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '16px',
            }}>
              {/* Agent - removed to hide AI agent details from users */}

              {/* Model */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Cpu style={{ width: '16px', height: '16px', color: 'var(--purple-primary-500)' }} />
                <div>
                  <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontFamily: 'Inter, sans-serif', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Model</div>
                  <div style={{ fontSize: '13px', color: 'var(--text-primary)', fontFamily: 'Inter, sans-serif', fontWeight: 500 }}>
                    {pkg.customSections.executionHistory.modelUsed || 'GPT-4o-mini'}
                  </div>
                </div>
              </div>

              {/* Duration */}
              {pkg.customSections.executionHistory.duration && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Clock style={{ width: '16px', height: '16px', color: 'var(--green-primary-500)' }} />
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontFamily: 'Inter, sans-serif', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Duration</div>
                    <div style={{ fontSize: '13px', color: 'var(--text-primary)', fontFamily: 'Inter, sans-serif', fontWeight: 500 }}>
                      {pkg.customSections.executionHistory.duration < 60
                        ? `${pkg.customSections.executionHistory.duration}s`
                        : `${Math.floor(pkg.customSections.executionHistory.duration / 60)}m ${pkg.customSections.executionHistory.duration % 60}s`
                      }
                    </div>
                  </div>
                </div>
              )}

              {/* Tokens */}
              {pkg.customSections.executionHistory.tokensUsed && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Zap style={{ width: '16px', height: '16px', color: 'var(--orange-primary-500)' }} />
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontFamily: 'Inter, sans-serif', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Tokens</div>
                    <div style={{ fontSize: '13px', color: 'var(--text-primary)', fontFamily: 'Inter, sans-serif', fontWeight: 500 }}>
                      {pkg.customSections.executionHistory.tokensUsed.toLocaleString()}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Tools Used */}
            {pkg.customSections.executionHistory.toolsUsed && pkg.customSections.executionHistory.toolsUsed.length > 0 && (
              <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid var(--stroke-secondary)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                  <Wrench style={{ width: '14px', height: '14px', color: 'var(--text-tertiary)' }} />
                  <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontFamily: 'Inter, sans-serif', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Tools Used</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {pkg.customSections.executionHistory.toolsUsed.map((tool: string, idx: number) => (
                    <span
                      key={idx}
                      style={{
                        padding: '4px 10px',
                        backgroundColor: 'var(--surface-lv2)',
                        borderRadius: 'var(--radius-6)',
                        fontSize: '12px',
                        fontFamily: 'Inter, sans-serif',
                        color: 'var(--text-secondary)',
                        fontWeight: 500,
                      }}
                    >
                      {tool}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </>
  );
}

