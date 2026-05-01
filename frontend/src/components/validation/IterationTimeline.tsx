'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, XCircle, ChevronDown, GitCompare } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { IterationData } from '@/lib/api/validationIterations';

interface IterationTimelineProps {
  iterations: IterationData[];
  onCompare: (a: number, b: number) => void;
  selectedPair?: [number, number] | null;
}

const statusConfig = {
  completed: { icon: CheckCircle2, color: 'var(--success)', label: 'Completed' },
  running: { icon: InlineSpinner, color: 'var(--accent)', label: 'Running' },
  failed: { icon: XCircle, color: 'var(--error)', label: 'Failed' },
};

export function IterationTimeline({ iterations, onCompare, selectedPair }: IterationTimelineProps) {
  const [expanded, setExpanded] = useState(false);
  const showCollapse = iterations.length > 5;
  const visible = showCollapse && !expanded ? iterations.slice(-5) : iterations;

  return (
    <div style={{ position: 'relative' }}>
      {showCollapse && !expanded && (
        <button
          onClick={() => setExpanded(true)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: '6px 12px',
            background: 'var(--whisper)',
            border: 'none',
            borderRadius: '6px',
            fontSize: '12px',
            color: 'var(--stone)',
            cursor: 'pointer',
            marginBottom: '12px',
          }}
        >
          <ChevronDown size={14} />
          Show {iterations.length - 5} older iterations
        </button>
      )}

      <div style={{ position: 'relative', paddingLeft: '24px' }}>
        {/* Vertical line */}
        <div
          style={{
            position: 'absolute',
            left: '7px',
            top: '8px',
            bottom: '8px',
            width: '2px',
            background: 'var(--whisper)',
          }}
        />

        <AnimatePresence>
          {visible.map((iteration, idx) => {
            const config = statusConfig[iteration.status];
            const isSelected = selectedPair?.includes(iteration.iterationNumber);

            return (
              <motion.div
                key={iteration.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.05 }}
                style={{
                  position: 'relative',
                  marginBottom: '16px',
                  padding: '12px 16px',
                  background: isSelected ? 'var(--accent-bg, rgba(97,114,243,0.06))' : 'var(--paper)',
                  border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--whisper)'}`,
                  borderRadius: '8px',
                }}
              >
                {/* Timeline dot */}
                <div
                  style={{
                    position: 'absolute',
                    left: '-24px',
                    top: '16px',
                    width: '16px',
                    height: '16px',
                    borderRadius: '50%',
                    background: 'var(--paper)',
                    border: `2px solid ${config.color}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: config.color }} />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ fontWeight: 600, fontSize: '14px', color: 'var(--ink)' }}>
                    Iteration {iteration.iterationNumber}
                  </span>
                  <span
                    style={{
                      fontSize: '11px',
                      padding: '2px 8px',
                      borderRadius: '4px',
                      background: config.color,
                      color: '#fff',
                      fontWeight: 500,
                    }}
                  >
                    {config.label}
                  </span>
                </div>

                <p style={{ fontSize: '13px', color: 'var(--stone)', margin: '4px 0', lineHeight: 1.4 }}>
                  {iteration.ideaDescription.length > 120
                    ? iteration.ideaDescription.slice(0, 120) + '...'
                    : iteration.ideaDescription}
                </p>

                {iteration.summary?.comparisonToPrevious && (
                  <p style={{ fontSize: '12px', color: 'var(--accent)', fontStyle: 'italic', margin: '4px 0 0' }}>
                    {iteration.summary.comparisonToPrevious}
                  </p>
                )}

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '8px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--stone)' }}>
                    {new Date(iteration.createdAt).toLocaleDateString()}
                  </span>
                  {idx > 0 && iteration.status === 'completed' && visible[idx - 1]?.status === 'completed' && (
                    <button
                      onClick={() => onCompare(visible[idx - 1].iterationNumber, iteration.iterationNumber)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 8px',
                        background: 'transparent',
                        border: '1px solid var(--whisper)',
                        borderRadius: '4px',
                        fontSize: '11px',
                        color: 'var(--accent)',
                        cursor: 'pointer',
                      }}
                    >
                      <GitCompare size={12} />
                      Compare
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
