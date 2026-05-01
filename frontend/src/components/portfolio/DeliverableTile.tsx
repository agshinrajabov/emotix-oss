'use client';

const CARD_TYPE_COLORS: Record<string, string> = {
  market_validation: '#6366f1',
  validation_report: '#6366f1',
  persona_profile: '#7c3aed',
  wireframe: '#0891b2',
  strategy_insight: '#d97706',
  competitor_landscape: '#059669',
  comparison_matrix: '#059669',
  market_data: '#059669',
  monetization_analysis: '#d97706',
  pricing_strategy: '#d97706',
  journey_map: '#7c3aed',
  swot_analysis: '#2563eb',
  business_model_canvas: '#d97706',
  data_chart: '#2563eb',
  architecture_diagram: '#2563eb',
  gtm_strategy: '#dc2626',
  agent_summary: '#6b7280',
};

const CARD_TYPE_LABELS: Record<string, string> = {
  market_validation: 'Market Validation',
  validation_report: 'Market Validation',
  persona_profile: 'Personas',
  wireframe: 'Wireframe',
  strategy_insight: 'Strategy',
  competitor_landscape: 'Competitors',
  comparison_matrix: 'Comparison',
  market_data: 'Market Data',
  monetization_analysis: 'Monetization',
  pricing_strategy: 'Pricing',
  journey_map: 'Journey Map',
  swot_analysis: 'SWOT',
  business_model_canvas: 'Business Model',
  data_chart: 'Data Chart',
  architecture_diagram: 'Architecture',
  gtm_strategy: 'GTM Strategy',
  agent_summary: 'Summary',
};

interface DeliverableTileProps {
  deliverable: {
    id: string;
    cardType: string;
    cardData: any;
    agentName: string;
    agentRole: string;
    content: string;
  };
  onClick: () => void;
}

export function DeliverableTile({ deliverable, onClick }: DeliverableTileProps) {
  const color = CARD_TYPE_COLORS[deliverable.cardType] ?? '#6b7280';
  const label = CARD_TYPE_LABELS[deliverable.cardType] ?? deliverable.cardType.replace(/_/g, ' ');
  const summary = deliverable.cardData?.summary
    || deliverable.content?.slice(0, 80)
    || 'View deliverable';

  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', flexDirection: 'column', gap: 8,
        padding: 14, borderRadius: 10,
        border: '1px solid var(--whisper)', backgroundColor: 'var(--paper)',
        cursor: 'pointer', textAlign: 'left', width: '100%',
        transition: 'border-color 0.15s, box-shadow 0.15s',
        minHeight: 90,
      }}
      onMouseEnter={e => {
        e.currentTarget.style.borderColor = color;
        e.currentTarget.style.boxShadow = `0 2px 8px ${color}15`;
      }}
      onMouseLeave={e => {
        e.currentTarget.style.borderColor = 'var(--whisper)';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{
          width: 8, height: 8, borderRadius: '50%', backgroundColor: color, flexShrink: 0,
        }} />
        <span style={{ fontSize: 12, fontWeight: 600, color, textTransform: 'capitalize' }}>
          {label}
        </span>
      </div>

      <div style={{ fontSize: 11, color: 'var(--stone)', opacity: 0.7 }}>
        {deliverable.agentName} · {deliverable.agentRole}
      </div>

      <div style={{
        fontSize: 12, color: 'var(--ink)', lineHeight: 1.4,
        overflow: 'hidden', display: '-webkit-box',
        WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
      }}>
        {typeof summary === 'string' ? summary : 'Click to view'}
      </div>
    </button>
  );
}
