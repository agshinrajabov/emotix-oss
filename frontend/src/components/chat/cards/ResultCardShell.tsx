'use client';

import { useState, useRef, useCallback, createContext, useContext } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Maximize2, X, Edit3, Check, Target, BarChart3, Users, Lightbulb, Sparkles, FileText, Zap, Link2, Shield, Route, Layout, GitBranch, Table2, Database, LayoutGrid, CheckCircle2 } from 'lucide-react';
import { CardStreamPulse } from '@/components/loading';
import { updateCard } from '@/lib/api/sessions';

// ── Card Theme Configuration ────────────────────────────────────────────────

interface CardThemeConfig {
  accentColor: string;
  icon: React.ComponentType<{ size?: number | string; style?: React.CSSProperties }>;
  label: string;
}

export const CARD_THEMES: Record<string, CardThemeConfig> = {
  competitor_landscape: { accentColor: '#0d9488', icon: Target, label: 'Competitors' },
  market_data: { accentColor: '#059669', icon: BarChart3, label: 'Market Data' },
  persona_profile: { accentColor: '#7c3aed', icon: Users, label: 'Personas' },
  strategy_insight: { accentColor: '#d97706', icon: Lightbulb, label: 'Strategy' },
  intent_integration: { accentColor: '#2563eb', icon: Zap, label: 'Integration' },
  cross_project_link: { accentColor: '#0891b2', icon: Link2, label: 'Cross-Project' },
  pm_synthesis: { accentColor: '#6172f3', icon: Sparkles, label: 'Synthesis' },
  generic_result: { accentColor: '#78716c', icon: FileText, label: 'Analysis' },
  swot_analysis: { accentColor: '#dc2626', icon: Shield, label: 'SWOT' },
  journey_map: { accentColor: '#7c3aed', icon: Route, label: 'Journey Map' },
  data_chart: { accentColor: '#059669', icon: BarChart3, label: 'Chart' },
  wireframe: { accentColor: '#0891b2', icon: Layout, label: 'Wireframe' },
  flowchart: { accentColor: '#ea580c', icon: GitBranch, label: 'Architecture' },
  comparison_matrix: { accentColor: '#0d9488', icon: Table2, label: 'Comparison' },
  erd_diagram: { accentColor: '#6366f1', icon: Database, label: 'Data Model' },
  product_validation: { accentColor: '#6172f3', icon: Target, label: 'Validation' },
  business_model_canvas: { accentColor: '#d97706', icon: LayoutGrid, label: 'Business Model' },
  monetization_analysis: { accentColor: '#059669', icon: BarChart3, label: 'Monetization' },
  analytics_summary: { accentColor: '#f59e0b', icon: BarChart3, label: 'Analytics' },
  ga_connect_prompt: { accentColor: '#f59e0b', icon: BarChart3, label: 'Google Analytics' },
  ga_property_select: { accentColor: '#f59e0b', icon: BarChart3, label: 'Google Analytics' },
  validation_report: { accentColor: '#6366f1', icon: CheckCircle2, label: 'Market Validation' },
};

// Context for child card components to know if editing is active
interface CardEditContext {
  isEditing: boolean;
  onFieldChange: (patch: Record<string, unknown>) => void;
}
const CardEditCtx = createContext<CardEditContext>({ isEditing: false, onFieldChange: () => {} });
export const useCardEdit = () => useContext(CardEditCtx);

interface ResultCardShellProps {
  messageId: string;
  sessionId: string;
  agentName: string;
  agentRole: string;
  agentColor?: string;
  agentId?: string | null;
  cardType?: string;
  status?: 'streaming' | 'complete' | 'error' | null;
  editable?: boolean;
  exportable?: boolean;
  children: React.ReactNode;
  /** Render function for expanded view — receives isExpanded flag for layout changes */
  expandedChildren?: React.ReactNode;
  /** Called when Edit mode toggled — child component provides editable fields */
  onEditToggle?: (editing: boolean) => void;
  /** Called when user edits card data — triggers debounced auto-save */
  onCardDataChange?: (patch: Record<string, unknown>) => void;
  /** Called when @agentName chip is clicked — inserts token into input */
  onAgentMention?: (agentName: string, agentId: string) => void;
}

export function ResultCardShell({
  messageId,
  sessionId,
  agentName,
  agentRole,
  agentColor,
  agentId,
  cardType,
  status = 'complete',
  editable = true,
  exportable: _exportable = true,
  children,
  expandedChildren,
  onEditToggle,
  onAgentMention,
}: ResultCardShellProps) {
  const theme = cardType ? CARD_THEMES[cardType] ?? CARD_THEMES['generic_result'] : null;
  const ThemeIcon = theme?.icon;
  const [isExpanded, setIsExpanded] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout>>();

  const handleEditToggle = () => {
    const next = !isEditing;
    setIsEditing(next);
    onEditToggle?.(next);
  };

  const handleFieldChange = useCallback((patch: Record<string, unknown>) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaveState('saving');
    saveTimerRef.current = setTimeout(async () => {
      try {
        await updateCard(sessionId, messageId, patch);
        setSaveState('saved');
        setTimeout(() => setSaveState('idle'), 2000);
      } catch {
        setSaveState('idle');
      }
    }, 1500);
  }, [sessionId, messageId]);

  const isStreaming = status === 'streaming';

  const cardContent = (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      style={{
        border: '1px solid var(--whisper)',
        borderLeft: theme ? `3px solid ${theme.accentColor}` : '1px solid var(--whisper)',
        borderRadius: 12,
        padding: '20px 24px',
        backgroundColor: 'var(--paper)',
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        transition: 'box-shadow 0.2s',
        position: 'relative',
        marginBottom: 12,
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLDivElement).style.boxShadow = '0 4px 8px rgba(0,0,0,0.06)';
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLDivElement).style.boxShadow = '0 1px 3px rgba(0,0,0,0.04)';
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 16,
          position: 'relative',
        }}
      >
        {isStreaming && <CardStreamPulse />}
        {/* Agent attribution chip + card type badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={() => agentId && onAgentMention?.(agentName, agentId)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: 'none',
              border: 'none',
              cursor: agentId && onAgentMention ? 'pointer' : 'default',
              padding: 0,
            }}
          >
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: theme?.accentColor ?? agentColor ?? 'var(--accent)',
                flexShrink: 0,
              }}
            />
            <span style={{ fontSize: 12, color: 'var(--stone)', fontWeight: 500 }}>
              {agentName}
            </span>
            <span style={{ fontSize: 11, color: 'var(--stone)', opacity: 0.7 }}>
              · {agentRole}
            </span>
          </button>
          {theme && ThemeIcon && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                backgroundColor: `${theme.accentColor}10`,
                borderRadius: 6,
                padding: '2px 8px',
              }}
            >
              <ThemeIcon size={12} style={{ color: theme.accentColor }} />
              <span style={{ fontSize: 10, fontWeight: 600, color: theme.accentColor, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                {theme.label}
              </span>
            </div>
          )}
        </div>

        {/* Status + actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {isStreaming && (
            <span style={{ fontSize: 11, color: 'var(--accent)' }}>Generating…</span>
          )}
          {saveState === 'saving' && (
            <span style={{ fontSize: 11, color: 'var(--stone)' }}>Saving…</span>
          )}
          {saveState === 'saved' && (
            <span style={{ fontSize: 11, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 3 }}>
              <Check size={11} /> Saved
            </span>
          )}

          {/* Expand */}
          <button
            onClick={() => setIsExpanded(true)}
            title="Expand"
            style={iconBtnStyle}
          >
            <Maximize2 size={13} />
          </button>
        </div>
      </div>

      {/* Card body */}
      <CardEditCtx.Provider value={{ isEditing, onFieldChange: handleFieldChange }}>
        <div>{children}</div>
      </CardEditCtx.Provider>

      {/* Footer actions — Edit only (Export/Share moved to session-level SessionActions) */}
      {!isStreaming && editable && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            marginTop: 16,
            paddingTop: 12,
            borderTop: '1px solid var(--whisper)',
          }}
        >
          <ActionButton
            onClick={handleEditToggle}
            icon={<Edit3 size={12} />}
            label={isEditing ? 'Done' : 'Edit'}
            active={isEditing}
          />
        </div>
      )}
    </motion.div>
  );

  return (
    <>
      {cardContent}

      {/* Expanded full-screen overlay */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 50,
              backgroundColor: 'rgba(0,0,0,0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 24,
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsExpanded(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              style={{
                backgroundColor: 'var(--paper)',
                borderRadius: 16,
                border: '1px solid var(--whisper)',
                padding: '24px 28px',
                maxWidth: cardType === 'wireframe' ? '95vw' : 800,
                width: '100%',
                maxHeight: '90vh',
                overflowY: 'auto',
                position: 'relative',
              }}
            >
              {/* Close */}
              <button
                onClick={() => setIsExpanded(false)}
                style={{
                  position: 'absolute',
                  top: 16,
                  right: 16,
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  border: '1px solid var(--whisper)',
                  backgroundColor: 'transparent',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--stone)',
                }}
              >
                <X size={16} />
              </button>

              {/* Expanded header */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <div
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      backgroundColor: agentColor || 'var(--accent)',
                    }}
                  />
                  <span style={{ fontSize: 13, color: 'var(--stone)', fontWeight: 500 }}>
                    {agentName} · {agentRole}
                  </span>
                </div>
              </div>

              {/* Expanded body */}
              <CardEditCtx.Provider value={{ isEditing, onFieldChange: handleFieldChange }}>
                <div>{expandedChildren || children}</div>
              </CardEditCtx.Provider>

              {/* Expanded actions — Edit only */}
              {editable && (
                <div style={{ display: 'flex', gap: 8, marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--whisper)' }}>
                  <ActionButton
                    onClick={handleEditToggle}
                    icon={<Edit3 size={12} />}
                    label={isEditing ? 'Done editing' : 'Edit'}
                    active={isEditing}
                  />
                  {saveState === 'saving' && (
                    <span style={{ fontSize: 12, color: 'var(--stone)', alignSelf: 'center' }}>Saving…</span>
                  )}
                  {saveState === 'saved' && (
                    <span style={{ fontSize: 12, color: 'var(--success)', alignSelf: 'center', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Check size={12} /> Saved
                    </span>
                  )}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// ---- Small helpers ----

const iconBtnStyle: React.CSSProperties = {
  width: 26,
  height: 26,
  borderRadius: 6,
  border: '1px solid var(--whisper)',
  backgroundColor: 'transparent',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: 'var(--stone)',
};

function ActionButton({
  onClick,
  icon,
  label,
  active = false,
}: {
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        padding: '4px 10px',
        borderRadius: 6,
        border: `1px solid ${active ? 'var(--accent)' : 'var(--whisper)'}`,
        backgroundColor: active ? 'rgba(97, 114, 243, 0.12)' : 'transparent',
        color: active ? 'var(--accent)' : 'var(--stone)',
        fontSize: 12,
        cursor: 'pointer',
        fontWeight: 500,
      }}
    >
      {icon}
      {label}
    </button>
  );
}

