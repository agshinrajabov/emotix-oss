'use client';

import React, { useEffect, useRef, useState } from 'react';

interface MermaidDiagramProps {
  chart: string;
}

function MermaidDiagramInner({ chart }: MermaidDiagramProps) {
  const [svg, setSvg] = useState<string>('');
  const id = useRef(`mermaid-${Math.random().toString(36).substr(2, 9)}`);

  useEffect(() => {
    // Handle raw SVG content directly
    if (chart.trim().startsWith('<svg') || chart.trim().startsWith('<?xml')) {
      setSvg(chart);
      return;
    }

    // T008: Lazy-load mermaid (~1.5MB) only when needed
    let cancelled = false;
    import('mermaid').then(({ default: mermaid }) => {
      if (cancelled) return;

      mermaid.initialize({
        startOnLoad: false,
        theme: 'neutral',
        securityLevel: 'loose',
        fontFamily: 'Inter, sans-serif'
      });

      mermaid.render(id.current, chart).then(({ svg }) => {
        if (!cancelled) setSvg(svg);
      }).catch((error) => {
        console.error('Failed to render mermaid chart:', error);
        if (!cancelled) {
          setSvg(`<pre style="color: red; padding: 10px;">Error rendering chart: ${error instanceof Error ? error.message : 'Unknown error'}</pre>`);
        }
      });
    });

    return () => { cancelled = true; };
  }, [chart]);

  return (
    <div
      style={{
        width: '100%',
        overflowX: 'auto',
        display: 'flex',
        justifyContent: 'center',
        padding: '24px',
        backgroundColor: '#ffffff',
        borderRadius: '8px',
        border: '1px solid #e7e7e9'
      }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export { MermaidDiagramInner as MermaidDiagram };
