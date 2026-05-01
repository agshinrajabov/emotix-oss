'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { apiClient } from '@/lib/api/client';
import { IdeaHeader } from '@/components/portfolio/IdeaHeader';
import { ScoreBreakdown } from '@/components/portfolio/ScoreBreakdown';
import { DeliverableTile } from '@/components/portfolio/DeliverableTile';
import { MessageSquare, RotateCcw, FileDown, Share2, X } from 'lucide-react';

// Card renderers — same components used in Chat
import { PersonaCard } from '@/components/chat/cards/PersonaCard';
import { CompetitorCard } from '@/components/chat/cards/CompetitorCard';
import { WireframeCard } from '@/components/chat/cards/WireframeCard';
import { StrategyCard } from '@/components/chat/cards/StrategyCard';
import { MonetizationCard } from '@/components/chat/cards/MonetizationCard';
import { MarketCard } from '@/components/chat/cards/MarketCard';
import { JourneyMapCard } from '@/components/chat/cards/JourneyMapCard';
import { SwotCard } from '@/components/chat/cards/SwotCard';
import { ChartCard } from '@/components/chat/cards/ChartCard';
import { ComparisonMatrixCard } from '@/components/chat/cards/ComparisonMatrixCard';
import { BusinessModelCanvasCard } from '@/components/chat/cards/BusinessModelCanvasCard';
import { FlowchartCard } from '@/components/chat/cards/FlowchartCard';
import { ErdCard } from '@/components/chat/cards/ErdCard';
import { ValidationReportCard } from '@/components/chat/cards/ValidationReportCard';
import { GenericResultCard } from '@/components/chat/cards/GenericResultCard';

interface Deliverable {
  id: string;
  cardType: string;
  cardData: any;
  content: string;
  agent?: { name: string; role: string } | null;
}

export default function IdeaDetailPage() {
  const params = useParams();
  const ideaId = params.ideaId as string;

  const [session, setSession] = useState<any>(null);
  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState('');
  const [expandedDeliverable, setExpandedDeliverable] = useState<Deliverable | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [sessionRes, messagesRes] = await Promise.all([
        apiClient.get(`/api/sessions/${ideaId}`),
        apiClient.get(`/api/sessions/${ideaId}/messages`),
      ]);

      const sessionData = sessionRes.data?.session ?? sessionRes.data;
      setSession(sessionData);
      setNotes(sessionData?.portfolioNotes ?? '');

      // Filter deliverables (agent messages with card data)
      const msgs = messagesRes.data?.messages ?? messagesRes.data ?? [];
      const cards = msgs.filter((m: any) => m.senderType === 'agent' && m.cardType && m.cardType !== 'agent_summary');
      setDeliverables(cards);

      // Find validation report from deliverables
      const validationCard = cards.find((c: any) => c.cardType === 'validation_report' || c.cardType === 'market_validation');
      if (validationCard?.cardData) {
        setReport(validationCard.cardData);
      }
    } catch (err) {
      console.error('Failed to load idea detail', err);
    } finally {
      setLoading(false);
    }
  }, [ideaId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleStar = async () => {
    if (!session) return;
    const newVal = !(session.starred ?? false);
    try {
      await apiClient.patch(`/api/portfolio/projects/${ideaId}`, { starred: newVal });
      setSession((s: any) => ({ ...s, starred: newVal }));
    } catch { /* ignore */ }
  };

  const handleArchive = async () => {
    if (!session) return;
    const newStatus = session.status === 'archived' ? 'active' : 'archived';
    try {
      await apiClient.patch(`/api/portfolio/projects/${ideaId}`, { status: newStatus });
      setSession((s: any) => ({ ...s, status: newStatus }));
    } catch { /* ignore */ }
  };

  const saveNotes = async (value: string) => {
    try {
      await apiClient.patch(`/api/portfolio/projects/${ideaId}`, { notes: value });
    } catch { /* ignore */ }
  };

  if (loading) {
    return (
      <div style={{ maxWidth: 800, margin: '0 auto', padding: 24 }}>
        <div style={{ height: 24, width: 120, backgroundColor: 'var(--whisper)', borderRadius: 4, marginBottom: 16 }} />
        <div style={{ height: 32, width: 300, backgroundColor: 'var(--whisper)', borderRadius: 4, marginBottom: 8 }} />
        <div style={{ height: 200, backgroundColor: 'var(--whisper)', borderRadius: 12 }} />
      </div>
    );
  }

  if (!session) {
    return (
      <div style={{ maxWidth: 800, margin: '0 auto', padding: 24, textAlign: 'center', color: 'var(--stone)' }}>
        Idea not found
      </div>
    );
  }

  const overallScore = report?.overallScore ?? session?.marketContext?.lastValidationScore ?? null;
  const overallLabel = report?.overallLabel ?? null;
  const scores = report?.scores ?? null;
  const recommendations = report?.recommendations ?? [];
  const evidenceStats = report?.evidenceStats ?? null;

  return (
    <div style={{ maxWidth: 800, margin: '0 auto', padding: 24 }}>
      {/* Header */}
      <IdeaHeader
        idea={{
          id: ideaId,
          name: session.name,
          overallScore,
          overallLabel,
          starred: session.starred ?? false,
          status: session.status ?? 'active',
        }}
        onStar={handleStar}
        onArchive={handleArchive}
        onShare={() => { navigator.clipboard.writeText(window.location.href); }}
      />

      {/* Score Breakdown */}
      <ScoreBreakdown scores={scores} ideaId={ideaId} />

      {/* Deliverables Grid */}
      {deliverables.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 12 }}>
            Deliverables ({deliverables.length})
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
            {deliverables.map(d => (
              <DeliverableTile
                key={d.id}
                deliverable={{
                  id: d.id,
                  cardType: d.cardType,
                  cardData: d.cardData,
                  agentName: d.agent?.name ?? 'Agent',
                  agentRole: d.agent?.role ?? '',
                  content: d.content,
                }}
                onClick={() => setExpandedDeliverable(d)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Recommendations */}
      {recommendations.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 12 }}>
            Recommendations
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {recommendations.map((rec: any, i: number) => {
              const borderColor = rec.priority === 'high' ? '#ef4444' : rec.priority === 'medium' ? '#f59e0b' : '#22c55e';
              return (
                <div key={i} style={{ borderLeft: `3px solid ${borderColor}`, padding: '10px 12px', borderRadius: '0 8px 8px 0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', flex: 1 }}>{rec.title}</span>
                    <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 6px', borderRadius: 4, backgroundColor: `${borderColor}20`, color: borderColor, textTransform: 'uppercase' }}>
                      {rec.priority}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--stone)', lineHeight: 1.5 }}>{rec.body}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Evidence Summary */}
      {evidenceStats && (
        <div style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 12 }}>
            Evidence
          </h2>
          <div style={{ fontSize: 12, color: 'var(--stone)' }}>
            {evidenceStats.totalResults ?? 0} search results · {evidenceStats.sourcesWithResults ?? 0} sources
          </div>
        </div>
      )}

      {/* Notes */}
      <div style={{ marginBottom: 80 }}>
        <h2 style={{ fontSize: 12, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 8 }}>
          Founder Notes
        </h2>
        <textarea
          value={notes}
          onChange={e => setNotes(e.target.value)}
          onBlur={() => saveNotes(notes)}
          placeholder="Add notes about this idea..."
          maxLength={500}
          style={{
            width: '100%', minHeight: 80, padding: 12, borderRadius: 8,
            border: '1px solid var(--whisper)', backgroundColor: 'var(--paper)',
            fontSize: 13, color: 'var(--ink)', lineHeight: 1.5, resize: 'vertical',
            fontFamily: 'inherit',
          }}
        />
        <div style={{ fontSize: 10, color: 'var(--stone)', textAlign: 'right', marginTop: 4 }}>
          {notes.length}/500
        </div>
      </div>

      {/* Sticky Action Bar */}
      <div style={{
        position: 'fixed', bottom: 0, left: 0, right: 0,
        backgroundColor: 'var(--paper)', borderTop: '1px solid var(--whisper)',
        padding: '10px 24px', display: 'flex', justifyContent: 'center', gap: 8,
        zIndex: 50,
      }}>
        <a href={`/chat/${ideaId}`} style={{
          display: 'flex', alignItems: 'center', gap: 6, padding: '7px 16px',
          borderRadius: 6, border: '1px solid var(--accent)', color: 'var(--accent)',
          fontSize: 13, fontWeight: 600, textDecoration: 'none',
        }}>
          <MessageSquare size={14} /> Open in Chat
        </a>
        <a href={`/chat/${ideaId}`} style={{
          display: 'flex', alignItems: 'center', gap: 6, padding: '7px 16px',
          borderRadius: 6, border: 'none', backgroundColor: 'var(--accent)', color: '#fff',
          fontSize: 13, fontWeight: 600, textDecoration: 'none',
        }}>
          <RotateCcw size={14} /> Re-validate
        </a>
        <button style={{
          display: 'flex', alignItems: 'center', gap: 6, padding: '7px 16px',
          borderRadius: 6, border: '1px solid var(--whisper)', backgroundColor: 'transparent',
          color: 'var(--stone)', fontSize: 13, fontWeight: 500, cursor: 'pointer',
        }}>
          <FileDown size={14} /> Export
        </button>
        <button onClick={() => { navigator.clipboard.writeText(window.location.href); }} style={{
          display: 'flex', alignItems: 'center', gap: 6, padding: '7px 16px',
          borderRadius: 6, border: '1px solid var(--whisper)', backgroundColor: 'transparent',
          color: 'var(--stone)', fontSize: 13, fontWeight: 500, cursor: 'pointer',
        }}>
          <Share2 size={14} /> Share
        </button>
      </div>

      {/* Deliverable Modal */}
      {expandedDeliverable && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 100,
            backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 24,
          }}
          onClick={() => setExpandedDeliverable(null)}
        >
          <div
            style={{
              backgroundColor: 'var(--paper)', borderRadius: 16, maxWidth: 800, width: '100%',
              maxHeight: '90vh', overflowY: 'auto', padding: 24, position: 'relative',
            }}
            onClick={e => e.stopPropagation()}
          >
            <button
              onClick={() => setExpandedDeliverable(null)}
              style={{
                position: 'absolute', top: 16, right: 16, width: 32, height: 32,
                borderRadius: 8, border: '1px solid var(--whisper)', backgroundColor: 'transparent',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'var(--stone)',
              }}
            >
              <X size={16} />
            </button>
            {/* Render the actual card component based on cardType */}
            {(() => {
              const d = expandedDeliverable;
              const cardData = d.cardData;
              const agentName = d.agent?.name ?? 'Agent';
              const agentRole = d.agent?.role ?? '';
              const commonProps = {
                messageId: d.id,
                sessionId: ideaId,
                status: 'complete' as const,
                agentColor: '#6366f1',
              };
              const data = { ...cardData, agentName, agentRole };

              switch (d.cardType) {
                case 'persona_profile':
                  return <PersonaCard {...commonProps} data={data} />;
                case 'competitor_landscape':
                  return <CompetitorCard {...commonProps} data={data} />;
                case 'wireframe':
                  return <WireframeCard {...commonProps} data={data} />;
                case 'strategy_insight':
                  return <StrategyCard {...commonProps} data={data} />;
                case 'monetization_analysis':
                case 'pricing_strategy':
                  return <MonetizationCard {...commonProps} data={data} />;
                case 'market_data':
                  return <MarketCard {...commonProps} data={data} />;
                case 'journey_map':
                  return <JourneyMapCard {...commonProps} data={data} />;
                case 'swot_analysis':
                  return <SwotCard {...commonProps} data={data} />;
                case 'data_chart':
                  return <ChartCard {...commonProps} data={data} />;
                case 'comparison_matrix':
                  return <ComparisonMatrixCard {...commonProps} data={data} />;
                case 'business_model_canvas':
                  return <BusinessModelCanvasCard {...commonProps} data={data} />;
                case 'flowchart':
                  return <FlowchartCard {...commonProps} data={data} />;
                case 'erd_diagram':
                  return <ErdCard {...commonProps} data={data} />;
                case 'market_validation':
                case 'validation_report':
                  return <ValidationReportCard {...commonProps} data={data} />;
                default:
                  return <GenericResultCard {...commonProps} content={d.content || 'Deliverable content'} agentName={agentName} agentRole={agentRole} />;
              }
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
