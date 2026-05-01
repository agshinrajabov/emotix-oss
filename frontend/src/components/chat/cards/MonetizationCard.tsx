'use client';

import React from 'react';
import { ResultCardShell } from './ResultCardShell';

interface PricingTier {
  name: string;
  price: string;
  features: string[];
}

interface MonetizationCardData {
  revenueModel?: string;
  pricingTiers?: PricingTier[];
  unitEconomics?: string;
  competitorPricing?: string;
  projections?: string;
  summary: string;
  agentName: string;
  agentRole: string;
}

interface MonetizationCardProps {
  messageId: string;
  sessionId: string;
  data: MonetizationCardData;
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

function MonetizationCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: MonetizationCardProps) {
  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName}
      agentRole={data.agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="monetization_analysis"
      status={status}
      editable={false}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      <MonetizationCardBody data={data} />
    </ResultCardShell>
  );
}

function MonetizationCardBody({ data }: { data: MonetizationCardData }) {
  const tiers = (Array.isArray(data.pricingTiers) ? data.pricingTiers : [])
    .filter((t) => (t.name ?? '').toString().trim() && (t.price ?? '').toString().trim());
  const hasStructuredContent = tiers.length > 0 || data.revenueModel || data.unitEconomics;

  if (!hasStructuredContent) {
    // Fallback: render summary as text
    return (
      <div style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.6 }}>
        {data.summary}
      </div>
    );
  }

  return (
    <>
      {/* Revenue Model */}
      {data.revenueModel && (
        <div style={{ marginBottom: 14 }}>
          <div style={sectionLabelStyle}>Revenue Model</div>
          <div style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.5 }}>
            {data.revenueModel}
          </div>
        </div>
      )}

      {/* Pricing Tiers */}
      {tiers.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <div style={sectionLabelStyle}>Pricing Tiers</div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(tiers.length, 3)}, 1fr)`, gap: 8 }}>
            {tiers.map((tier, idx) => (
              <div
                key={idx}
                style={{
                  border: '1px solid var(--whisper)',
                  borderRadius: 8,
                  padding: '10px 12px',
                  backgroundColor: idx === Math.floor(tiers.length / 2) ? 'rgba(245, 158, 11, 0.04)' : 'transparent',
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>
                  {tier.name}
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#D97706', marginBottom: 8 }}>
                  {tier.price}
                </div>
                {Array.isArray(tier.features) && tier.features.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {tier.features.map((feature, fIdx) => (
                      <div key={fIdx} style={{ fontSize: 11, color: 'var(--stone)', lineHeight: 1.4, display: 'flex', alignItems: 'flex-start', gap: 4 }}>
                        <span style={{ color: '#D97706', flexShrink: 0 }}>-</span>
                        <span>{feature}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unit Economics */}
      {data.unitEconomics && (
        <div style={{ marginBottom: 14 }}>
          <div style={sectionLabelStyle}>Unit Economics</div>
          <div style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.5 }}>
            {data.unitEconomics}
          </div>
        </div>
      )}

      {/* Competitor Pricing */}
      {data.competitorPricing && (
        <div style={{ marginBottom: 14 }}>
          <div style={sectionLabelStyle}>Competitor Pricing</div>
          <div style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.5 }}>
            {data.competitorPricing}
          </div>
        </div>
      )}

      {/* Projections */}
      {data.projections && (
        <div style={{ marginBottom: 0 }}>
          <div style={sectionLabelStyle}>Revenue Projections</div>
          <div style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.5 }}>
            {data.projections}
          </div>
        </div>
      )}

      {/* Summary (only if there's structured content above) */}
      {data.summary && tiers.length > 0 && (
        <div style={{
          marginTop: 14,
          padding: '8px 12px',
          backgroundColor: 'rgba(245, 158, 11, 0.06)',
          borderRadius: 8,
          border: '1px solid rgba(245, 158, 11, 0.15)',
          fontSize: 12,
          color: 'var(--stone)',
          lineHeight: 1.5,
        }}>
          {data.summary}
        </div>
      )}
    </>
  );
}

const sectionLabelStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 600,
  color: 'var(--stone)',
  marginBottom: 6,
  textTransform: 'uppercase',
  letterSpacing: '0.03em',
};

export const MonetizationCard = React.memo(MonetizationCardInner);
