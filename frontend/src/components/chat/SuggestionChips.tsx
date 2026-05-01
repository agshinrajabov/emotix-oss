'use client';

import { useEffect, useState } from 'react';
import { useChatStore } from '@/lib/store/chatStore';
import {
  Users, BarChart3, Layout, DollarSign, Route, Rocket,
  Layers, Target, Lightbulb, Sparkles, ArrowRight, ChevronDown,
} from 'lucide-react';

interface SuggestionChipsProps {
  onSuggestionClick: (text: string, targetCardType?: string) => void;
}

const CATEGORY_CONFIG: Record<string, { icon: typeof Sparkles; color: string; bg: string }> = {
  persona_profile: { icon: Users, color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.06)' },
  competitor_landscape: { icon: BarChart3, color: '#059669', bg: 'rgba(5, 150, 105, 0.06)' },
  wireframe: { icon: Layout, color: '#0891b2', bg: 'rgba(8, 145, 178, 0.06)' },
  pricing_strategy: { icon: DollarSign, color: '#d97706', bg: 'rgba(217, 119, 6, 0.06)' },
  monetization_analysis: { icon: DollarSign, color: '#d97706', bg: 'rgba(217, 119, 6, 0.06)' },
  journey_map: { icon: Route, color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.06)' },
  gtm_strategy: { icon: Rocket, color: '#dc2626', bg: 'rgba(220, 38, 38, 0.06)' },
  architecture_diagram: { icon: Layers, color: '#2563eb', bg: 'rgba(37, 99, 235, 0.06)' },
  strategy_insight: { icon: Lightbulb, color: '#d97706', bg: 'rgba(217, 119, 6, 0.06)' },
  market_data: { icon: BarChart3, color: '#059669', bg: 'rgba(5, 150, 105, 0.06)' },
  comparison_matrix: { icon: Target, color: '#059669', bg: 'rgba(5, 150, 105, 0.06)' },
  swot_analysis: { icon: Target, color: '#2563eb', bg: 'rgba(37, 99, 235, 0.06)' },
  business_model_canvas: { icon: Layers, color: '#d97706', bg: 'rgba(217, 119, 6, 0.06)' },
};

const DEFAULT_CONFIG = { icon: Sparkles, color: 'var(--accent)', bg: 'rgba(97, 114, 243, 0.06)' };

export function SuggestionChips({ onSuggestionClick }: SuggestionChipsProps) {
  const suggestions = useChatStore((s) => s.suggestions);
  const suggestionsVisible = useChatStore((s) => s.suggestionsVisible);
  const [mounted, setMounted] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const show = suggestions.length > 0 && suggestionsVisible;

  useEffect(() => {
    if (show) {
      requestAnimationFrame(() => setMounted(true));
      setExpanded(false);
    } else {
      setMounted(false);
      setExpanded(false);
    }
  }, [show]);

  if (!show) return null;

  const chips = suggestions.slice(0, 3);

  return (
    <div
      className="flex flex-col w-full max-w-[720px] mx-auto px-6 pt-2 pb-4"
      style={{
        opacity: mounted ? 1 : 0,
        transform: mounted ? 'translateY(0)' : 'translateY(8px)',
        transition: 'opacity 0.2s ease-out, transform 0.2s ease-out',
      }}
    >
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-2 w-full text-left py-1"
        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0' }}
      >
        <span
          className="text-[10px] font-semibold uppercase tracking-widest"
          style={{ color: 'var(--stone)', opacity: 0.4 }}
        >
          What&apos;s next?
        </span>
        <span
          className="text-[10px] font-medium"
          style={{ color: 'var(--accent)', opacity: 0.6 }}
        >
          {chips.length} suggestion{chips.length !== 1 ? 's' : ''}
        </span>
        <ChevronDown
          size={12}
          style={{
            color: 'var(--stone)',
            opacity: 0.4,
            transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s ease-out',
            marginLeft: 'auto',
          }}
        />
      </button>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          maxHeight: expanded ? 300 : 0,
          overflow: 'hidden',
          opacity: expanded ? 1 : 0,
          transition: 'max-height 0.25s ease-out, opacity 0.2s ease-out',
          marginTop: expanded ? 8 : 0,
        }}
      >
        {chips.map((suggestion, i) => {
          const config = CATEGORY_CONFIG[suggestion.category ?? ''] ?? DEFAULT_CONFIG;
          const Icon = config.icon;

          return (
            <button
              key={`chip-${i}`}
              onClick={() => onSuggestionClick(suggestion.text, suggestion.category || undefined)}
              style={{
                transitionDelay: `${i * 50}ms`,
                opacity: expanded ? 1 : 0,
                transform: expanded ? 'translateY(0)' : 'translateY(4px)',
                transition: `opacity 0.2s ease-out ${i * 50}ms, transform 0.2s ease-out ${i * 50}ms, border-color 0.15s, background-color 0.15s`,
              }}
              className="suggestion-chip group flex items-start gap-3 w-full text-left px-3.5 py-2.5 rounded-xl border"
            >
              <div
                className="flex-shrink-0 mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center"
                style={{ backgroundColor: config.bg }}
              >
                <Icon size={14} style={{ color: config.color }} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-semibold leading-tight" style={{ color: 'var(--ink)' }}>
                  {suggestion.text}
                </div>
                {suggestion.rationale && (
                  <div
                    className="text-[11px] leading-snug mt-0.5 line-clamp-1"
                    style={{ color: 'var(--stone)', opacity: 0.7 }}
                  >
                    {suggestion.rationale}
                  </div>
                )}
              </div>
              <ArrowRight
                size={14}
                className="flex-shrink-0 mt-1.5 opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ color: config.color }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
