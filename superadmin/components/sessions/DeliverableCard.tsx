'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SessionMessage {
  id: string;
  role: 'user' | 'agent' | 'system';
  content: string;
  cardType: string | null;
  cardData: any | null;
  agentName: string | null;
  deliverableGroupId: string | null;
  createdAt: string;
}

// ── Shared primitives ─────────────────────────────────────────────────────────

function Label({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-wide text-stone/60 mb-1.5">
      {children}
    </p>
  );
}

function Bullet({ items }: { items: string[] }) {
  if (!items?.length) return null;
  return (
    <ul className="space-y-1">
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-1.5 text-sm text-ink">
          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-stone/40" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function Tag({ children, color = 'default' }: { children: React.ReactNode; color?: 'default' | 'success' | 'error' | 'warning' | 'accent' }) {
  const cls = {
    default: 'bg-whisper text-stone',
    success: 'bg-[#f0fdf4] text-[#16a34a]',
    error: 'bg-[#fef2f2] text-[#dc2626]',
    warning: 'bg-[#fffbeb] text-[#d97706]',
    accent: 'bg-accent-dim text-accent-primary',
  }[color];
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', cls)}>
      {children}
    </span>
  );
}

// ── Card type renderers ───────────────────────────────────────────────────────

function PersonaProfileCard({ cardData }: { cardData: any }) {
  const personas = cardData?.personas ?? [];
  if (!personas.length) return <p className="text-sm text-stone">No personas data</p>;
  return (
    <div className="space-y-4">
      {personas.map((p: any, i: number) => (
        <div key={i} className="rounded-lg border border-whisper p-3 space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-ink">{p.name}</span>
            {p.role && <Tag color="accent">{p.role}</Tag>}
            {p.age && <Tag>{p.age} yrs</Tag>}
          </div>
          {p.bio && <p className="text-xs text-stone leading-relaxed">{p.bio}</p>}
          <div className="grid grid-cols-2 gap-3 mt-2">
            {p.goals?.length > 0 && (
              <div><Label>Goals</Label><Bullet items={p.goals} /></div>
            )}
            {p.painPoints?.length > 0 && (
              <div><Label>Pain Points</Label><Bullet items={p.painPoints} /></div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function JourneyMapCard({ cardData }: { cardData: any }) {
  const stages = cardData?.stages ?? [];
  return (
    <div className="space-y-3">
      {cardData?.title && <p className="text-sm font-semibold text-ink">{cardData.title}</p>}
      {stages.map((stage: any, i: number) => (
        <div key={i} className="rounded-lg border border-whisper p-3">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-semibold text-ink">{stage.name}</span>
            {stage.duration && <Tag>{stage.duration}</Tag>}
            {stage.emotionScore !== undefined && (
              <Tag color={stage.emotionScore >= 7 ? 'success' : stage.emotionScore >= 4 ? 'warning' : 'error'}>
                Score {stage.emotionScore}/10
              </Tag>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {stage.painPoints?.length > 0 && (
              <div><Label>Pain Points</Label><Bullet items={stage.painPoints} /></div>
            )}
            {stage.opportunities?.length > 0 && (
              <div><Label>Opportunities</Label><Bullet items={stage.opportunities} /></div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function StrategyInsightCard({ cardData }: { cardData: any }) {
  const points = cardData?.points ?? [];
  return (
    <div className="space-y-3">
      {cardData?.taskName && <p className="text-sm font-semibold text-ink">{cardData.taskName}</p>}
      {cardData?.summary && <p className="text-xs text-stone leading-relaxed">{cardData.summary}</p>}
      {points.length > 0 && (
        <div className="space-y-2">
          {points.map((pt: any, i: number) => (
            <div key={i} className="flex items-start gap-2">
              {pt.priority && (
                <Tag color={pt.priority === 'high' ? 'error' : pt.priority === 'medium' ? 'warning' : 'default'}>
                  {pt.priority}
                </Tag>
              )}
              <div>
                {pt.label && <p className="text-xs font-medium text-stone">{pt.label}</p>}
                <p className="text-sm text-ink">{pt.insight}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ComparisonMatrixCard({ cardData }: { cardData: any }) {
  const features = cardData?.features ?? [];
  const competitors = cardData?.competitors ?? (features[0]?.ratings ? Object.keys(features[0].ratings) : []);

  const ratingColor = (r: string) => {
    if (r === 'full') return 'success';
    if (r === 'partial') return 'warning';
    if (r === 'none') return 'error';
    return 'default';
  };

  return (
    <div className="space-y-3">
      {cardData?.title && <p className="text-sm font-semibold text-ink">{cardData.title}</p>}
      {features.length > 0 && competitors.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr>
                <th className="text-left text-stone py-1 pr-3 font-medium">Feature</th>
                {competitors.map((c: string) => (
                  <th key={c} className="text-center text-stone py-1 px-2 font-medium whitespace-nowrap">{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {features.map((f: any, i: number) => (
                <tr key={i} className="border-t border-whisper">
                  <td className="py-1.5 pr-3 text-ink">{f.name}</td>
                  {competitors.map((c: string) => (
                    <td key={c} className="py-1.5 px-2 text-center">
                      <Tag color={ratingColor(f.ratings?.[c] ?? 'default')}>
                        {f.ratings?.[c] ?? '—'}
                      </Tag>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {cardData?.insights?.length > 0 && (
        <div><Label>Insights</Label><Bullet items={cardData.insights} /></div>
      )}
    </div>
  );
}

function CompetitorLandscapeCard({ cardData }: { cardData: any }) {
  const competitors = cardData?.competitors ?? [];
  return (
    <div className="space-y-3">
      {cardData?.summary && <p className="text-sm text-stone leading-relaxed">{cardData.summary}</p>}
      {cardData?.marketGap && (
        <div>
          <Label>Market Gap</Label>
          <p className="text-sm text-ink">{cardData.marketGap}</p>
        </div>
      )}
      {competitors.length > 0 && (
        <div className="space-y-2">
          <Label>Competitors ({cardData?.totalFound ?? competitors.length})</Label>
          {competitors.map((c: any, i: number) => (
            <div key={i} className="rounded-md border border-whisper px-3 py-2">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-sm font-medium text-ink">{c.name}</span>
                {c.threatLevel && (
                  <Tag color={c.threatLevel === 'high' ? 'error' : c.threatLevel === 'medium' ? 'warning' : 'default'}>
                    {c.threatLevel}
                  </Tag>
                )}
              </div>
              {c.description && <p className="text-xs text-stone">{c.description}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ProductValidationCard({ cardData }: { cardData: any }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 flex-wrap">
        {cardData?.overallScore !== undefined && (
          <div className="text-center">
            <p className="text-2xl font-bold text-accent-primary">{cardData.overallScore}/10</p>
            <p className="text-[10px] text-stone">Score</p>
          </div>
        )}
        {cardData?.overallVerdict && <Tag color="accent">{cardData.overallVerdict}</Tag>}
        {cardData?.confidence && <Tag>{cardData.confidence} confidence</Tag>}
      </div>
      {cardData?.keyFinding && (
        <div>
          <Label>Key Finding</Label>
          <p className="text-sm text-ink">{cardData.keyFinding}</p>
        </div>
      )}
      {cardData?.bottomLine && (
        <div>
          <Label>Bottom Line</Label>
          <p className="text-sm text-ink">{cardData.bottomLine}</p>
        </div>
      )}
      {cardData?.risks?.length > 0 && (
        <div>
          <Label>Risks</Label>
          <div className="space-y-2">
            {cardData.risks.map((r: any, i: number) => (
              <div key={i} className="rounded-md border border-whisper px-3 py-2">
                <div className="flex items-center gap-2 mb-1">
                  <Tag color={r.severity === 'high' ? 'error' : r.severity === 'medium' ? 'warning' : 'default'}>
                    {r.severity}
                  </Tag>
                </div>
                <p className="text-xs text-ink">{r.risk}</p>
                {r.mitigation && <p className="text-xs text-stone mt-0.5">↳ {r.mitigation}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
      {cardData?.actionItems?.length > 0 && (
        <div><Label>Action Items</Label><Bullet items={cardData.actionItems} /></div>
      )}
    </div>
  );
}

function WireframeCard({ cardData }: { cardData: any }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        {cardData?.pageName && <p className="text-sm font-semibold text-ink">{cardData.pageName}</p>}
        {cardData?.deviceType && <Tag>{cardData.deviceType}</Tag>}
      </div>
      {cardData?.layoutDescription && (
        <p className="text-xs text-stone leading-relaxed">{cardData.layoutDescription}</p>
      )}
      {cardData?.components?.length > 0 && (
        <div>
          <Label>Components</Label>
          <div className="flex flex-wrap gap-1.5">
            {cardData.components.map((c: any, i: number) => (
              <Tag key={i}>{typeof c === 'string' ? c : c.name ?? c.type ?? JSON.stringify(c)}</Tag>
            ))}
          </div>
        </div>
      )}
      {cardData?.annotations?.length > 0 && (
        <div><Label>Annotations</Label><Bullet items={cardData.annotations} /></div>
      )}
    </div>
  );
}

function GenericCard({ cardType, cardData, content }: { cardType: string | null; cardData: any; content: string }) {
  // Try to extract useful fields from cardData
  const summary = cardData?.summary || cardData?.description || cardData?.headline;
  const items = cardData?.items || cardData?.points || cardData?.steps || cardData?.keyPoints;

  return (
    <div className="space-y-2">
      {cardType && <Tag>{cardType.replace(/_/g, ' ')}</Tag>}
      {summary && <p className="text-sm text-stone leading-relaxed">{summary}</p>}
      {items?.length > 0 && <Bullet items={items.map((x: any) => (typeof x === 'string' ? x : x.insight ?? x.label ?? JSON.stringify(x)))} />}
      {!summary && !items?.length && (
        <pre className="whitespace-pre-wrap text-sm text-ink font-sans leading-relaxed">{content}</pre>
      )}
    </div>
  );
}

// ── Main card content dispatcher ──────────────────────────────────────────────

function CardBody({ cardType, cardData, content }: { cardType: string | null; cardData: any; content: string }) {
  switch (cardType) {
    case 'persona_profile':
      return <PersonaProfileCard cardData={cardData} />;
    case 'journey_map':
      return <JourneyMapCard cardData={cardData} />;
    case 'strategy_insight':
      return <StrategyInsightCard cardData={cardData} />;
    case 'comparison_matrix':
      return <ComparisonMatrixCard cardData={cardData} />;
    case 'competitor_landscape':
      return <CompetitorLandscapeCard cardData={cardData} />;
    case 'product_validation':
      return <ProductValidationCard cardData={cardData} />;
    case 'wireframe':
      return <WireframeCard cardData={cardData} />;
    case 'agent_summary':
      return null; // rendered as group header
    case 'validation_report':
      return <GenericCard cardType={cardType} cardData={cardData} content={content} />;
    default:
      return <GenericCard cardType={cardType} cardData={cardData} content={content} />;
  }
}

// ── Deliverable group card (collapsible) ─────────────────────────────────────

interface DeliverableCardProps {
  groupId: string;
  messages: SessionMessage[];
}

export function DeliverableCard({ groupId: _groupId, messages }: DeliverableCardProps) {
  const [expanded, setExpanded] = useState(true);

  // Separate summary from deliverable cards
  const summaryMsg = messages.find((m) => m.cardType === 'agent_summary');
  const cards = messages.filter((m) => m.cardType !== 'agent_summary');

  const agentName = messages[0]?.agentName ?? 'Agent';
  const count = cards.length;

  const summaryData = summaryMsg?.cardData;
  const headline = summaryData?.headline;
  const summary = summaryData?.summary;

  return (
    <div className="rounded-xl border border-whisper overflow-hidden">
      {/* Group header */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center gap-3 px-4 py-3 bg-whisper/40 text-left hover:bg-whisper/60 transition-colors"
      >
        <span className="flex h-2 w-2 shrink-0 rounded-full bg-accent-primary" />
        <span className="text-sm font-semibold text-ink flex-1 truncate">{agentName}</span>
        <span className="inline-flex items-center gap-1 rounded-full bg-accent-dim px-2.5 py-0.5 text-[11px] font-medium text-accent-primary shrink-0">
          {count} {count === 1 ? 'deliverable' : 'deliverables'}
        </span>
        {expanded ? (
          <ChevronUp size={14} className="shrink-0 text-stone" />
        ) : (
          <ChevronDown size={14} className="shrink-0 text-stone" />
        )}
      </button>

      {/* Agent summary — always visible */}
      {(headline || summary) && (
        <div className="px-4 py-3 bg-accent-dim/10 border-b border-whisper flex items-start gap-2">
          <Sparkles size={13} className="shrink-0 text-accent-primary mt-0.5" />
          <div>
            {headline && <p className="text-sm font-semibold text-ink">{headline}</p>}
            {summary && <p className="text-xs text-stone leading-relaxed mt-0.5">{summary}</p>}
          </div>
        </div>
      )}

      {/* Cards */}
      {expanded && cards.length > 0 && (
        <div className="divide-y divide-whisper">
          {cards.map((msg) => {
            const body = <CardBody cardType={msg.cardType} cardData={msg.cardData} content={msg.content} />;
            if (!body) return null;
            return (
              <div key={msg.id} className="px-4 py-4 bg-paper">
                {msg.cardType && msg.cardType !== 'generic_result' && (
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-stone/50 mb-2">
                    {msg.cardType.replace(/_/g, ' ')}
                  </p>
                )}
                {body}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
