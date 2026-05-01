'use client';

import { motion } from 'framer-motion';
import { Plus, Minus, Equal, ArrowRight } from 'lucide-react';
import { IterationComparison, ComparisonSection } from '@/lib/api/validationIterations';

interface ComparisonViewProps {
  comparison: IterationComparison;
}

function CompetitorsSection({ section }: { section: ComparisonSection }) {
  return (
    <div>
      {section.added && section.added.length > 0 && (
        <div style={{ marginBottom: '8px' }}>
          {section.added.map((name) => (
            <div key={name} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 0', color: 'var(--success)' }}>
              <Plus size={14} /> <span style={{ fontSize: '13px' }}>{name}</span>
              <span style={{ fontSize: '11px', background: 'var(--success)', color: '#fff', padding: '1px 6px', borderRadius: '4px' }}>NEW</span>
            </div>
          ))}
        </div>
      )}
      {section.removed && section.removed.length > 0 && (
        <div style={{ marginBottom: '8px' }}>
          {section.removed.map((name) => (
            <div key={name} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 0', color: 'var(--error)' }}>
              <Minus size={14} /> <span style={{ fontSize: '13px', textDecoration: 'line-through' }}>{name}</span>
            </div>
          ))}
        </div>
      )}
      {section.unchanged && section.unchanged.length > 0 && (
        <div style={{ color: 'var(--stone)' }}>
          {section.unchanged.map((name) => (
            <div key={name} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 0' }}>
              <Equal size={14} /> <span style={{ fontSize: '13px' }}>{name}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MarketSizeSection({ section }: { section: ComparisonSection }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: '12px', alignItems: 'center' }}>
      <div style={{ padding: '8px', background: 'var(--whisper)', borderRadius: '6px', fontSize: '13px' }}>
        {section.previous ? JSON.stringify(section.previous) : 'N/A'}
      </div>
      <ArrowRight size={16} style={{ color: 'var(--stone)' }} />
      <div style={{ padding: '8px', background: 'var(--accent-bg, rgba(97,114,243,0.06))', borderRadius: '6px', fontSize: '13px' }}>
        {section.current ? JSON.stringify(section.current) : 'N/A'}
      </div>
    </div>
  );
}

function PersonasSection({ section }: { section: ComparisonSection }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
      <div>
        <span style={{ fontSize: '12px', color: 'var(--stone)', fontWeight: 500 }}>Previous ({section.previousCount})</span>
        <ul style={{ paddingLeft: '16px', margin: '4px 0', fontSize: '13px' }}>
          {(section.previous as string[] || []).map((p: string) => <li key={p}>{p}</li>)}
        </ul>
      </div>
      <div>
        <span style={{ fontSize: '12px', color: 'var(--stone)', fontWeight: 500 }}>Updated ({section.currentCount})</span>
        <ul style={{ paddingLeft: '16px', margin: '4px 0', fontSize: '13px' }}>
          {(section.current as string[] || []).map((p: string) => <li key={p}>{p}</li>)}
        </ul>
      </div>
    </div>
  );
}

function PositioningSection({ section }: { section: ComparisonSection }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
      <div style={{ padding: '12px', border: '1px solid var(--whisper)', borderRadius: '8px', fontSize: '13px', lineHeight: 1.5 }}>
        <span style={{ fontSize: '11px', color: 'var(--stone)', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Previous</span>
        {String(section.previous || 'N/A')}
      </div>
      <div style={{ padding: '12px', border: '1px solid var(--accent)', borderRadius: '8px', fontSize: '13px', lineHeight: 1.5 }}>
        <span style={{ fontSize: '11px', color: 'var(--accent)', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Updated</span>
        {String(section.current || 'N/A')}
      </div>
    </div>
  );
}

const sectionRenderers: Record<string, React.FC<{ section: ComparisonSection }>> = {
  competitors: CompetitorsSection,
  market_size: MarketSizeSection,
  personas: PersonasSection,
  positioning: PositioningSection,
};

export function ComparisonView({ comparison }: ComparisonViewProps) {
  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: '24px', padding: '16px', background: 'var(--accent-bg, rgba(97,114,243,0.06))', borderRadius: '8px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
          Iteration {comparison.iterationA.number} vs {comparison.iterationB.number}
        </h3>
        <p style={{ fontSize: '13px', color: 'var(--stone)', margin: '4px 0 0' }}>
          Comparing changes between validation iterations
        </p>
      </div>

      {/* Sections */}
      {comparison.sections.map((section, idx) => {
        const Renderer = sectionRenderers[section.type];
        if (!Renderer) return null;

        return (
          <motion.div
            key={section.type}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.08 }}
            style={{
              marginBottom: '16px',
              padding: '16px',
              border: '1px solid var(--whisper)',
              borderRadius: '8px',
            }}
          >
            <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: '0 0 12px' }}>
              {section.label}
            </h4>
            <Renderer section={section} />
          </motion.div>
        );
      })}
    </div>
  );
}
