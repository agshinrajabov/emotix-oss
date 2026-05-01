'use client';

import { useState, useEffect, useCallback } from 'react';
import { X, Plug, Check, ExternalLink, Loader2, Unplug, ChevronLeft, ChevronRight, BarChart3, Figma, Megaphone, BarChart, Flame, SquareKanban } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { integrationsApi, type Integration } from '@/lib/api/integrations';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { wsClient } from '@/lib/websocket';

/* ── Integration Type Registry ─────────────────────────────────────── */

interface IntegrationDef {
  type: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
  agents: string[];
  comingSoon?: boolean;
}

const INTEGRATION_TYPES: IntegrationDef[] = [
  {
    type: 'google_analytics',
    name: 'Google Analytics',
    description: 'Traffic data, user behavior, conversion metrics',
    icon: <BarChart3 size={18} />,
    color: '#ea580c',
    bgColor: 'rgba(234, 88, 12, 0.08)',
    agents: ['Marketing Strategist', 'Growth Advisor', 'Data Analyst', 'Product Manager'],
  },
  {
    type: 'figma',
    name: 'Figma',
    description: 'Design files, components, design tokens',
    icon: <Figma size={18} />,
    color: '#a259ff',
    bgColor: 'rgba(162, 89, 255, 0.08)',
    agents: ['UX Designer', 'Product Designer', 'Frontend Developer'],
    comingSoon: true,
  },
  {
    type: 'meta_ads',
    name: 'Meta Ads',
    description: 'Ad campaigns, audience insights, ROAS',
    icon: <Megaphone size={18} />,
    color: '#0081fb',
    bgColor: 'rgba(0, 129, 251, 0.08)',
    agents: ['Marketing Strategist', 'Growth Advisor', 'Content Strategist'],
  },
  {
    type: 'mixpanel',
    name: 'Mixpanel',
    description: 'Product analytics, funnels, retention',
    icon: <BarChart size={18} />,
    color: '#7856ff',
    bgColor: 'rgba(120, 86, 255, 0.08)',
    agents: ['Data Analyst', 'Product Manager'],
    comingSoon: true,
  },
  {
    type: 'jira',
    name: 'Jira',
    description: 'Project issues, sprints, and board data',
    icon: <SquareKanban size={18} />,
    color: '#0052CC',
    bgColor: 'rgba(0, 82, 204, 0.08)',
    agents: ['Product Strategist', 'Market Researcher', 'Technical Architect'],
  },
  {
    type: 'hotjar',
    name: 'Hotjar',
    description: 'Heatmaps, recordings, user feedback',
    icon: <Flame size={18} />,
    color: '#ff3c00',
    bgColor: 'rgba(255, 60, 0, 0.08)',
    agents: ['UX Designer', 'Product Manager'],
    comingSoon: true,
  },
];

/* ── Shared styles ─────────────────────────────────────────────────── */

const easeOutExpo = [0.16, 1, 0.3, 1] as const;

/* ── Component ─────────────────────────────────────────────────────── */

type DetailView = { type: string; integration: Integration | null } | null;

interface IntegrationModalProps {
  open: boolean;
  onClose: () => void;
}

export function IntegrationModal({ open, onClose }: IntegrationModalProps) {
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<DetailView>(null);
  const workspace = useWorkspaceStore((s) => s.currentWorkspace);

  const loadIntegrations = useCallback(async () => {
    if (!workspace?.id) return;
    setLoading(true);
    try {
      const all = await integrationsApi.getAll();
      setIntegrations(all.filter((i) => i.workspaceId === workspace.id));
    } catch {
      setIntegrations([]);
    } finally {
      setLoading(false);
    }
  }, [workspace?.id]);

  useEffect(() => {
    if (open) {
      loadIntegrations();
      setDetail(null);
    }
  }, [open, loadIntegrations]);

  useEffect(() => {
    if (!open) return;
    const handler = () => loadIntegrations();
    wsClient.on('integration:connected', handler);
    return () => { wsClient.off('integration:connected', handler); };
  }, [open, loadIntegrations]);

  if (!open) return null;

  const getIntegration = (type: string) =>
    integrations.find((i) => i.type === type && i.status === 'active');

  const connectedCount = INTEGRATION_TYPES.filter(
    (t) => !t.comingSoon && getIntegration(t.type)
  ).length;

  return (
    <AnimatePresence>
      {open && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {/* Overlay */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(10, 10, 11, 0.4)' }}
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.4, ease: easeOutExpo }}
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: 460,
              margin: '0 24px',
              backgroundColor: 'var(--paper)',
              borderRadius: 12,
              border: '1px solid var(--whisper)',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.08)',
              overflow: 'hidden',
            }}
          >
            {/* Header */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 20px',
              borderBottom: '1px solid var(--whisper)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {detail ? (
                  <button
                    onClick={() => setDetail(null)}
                    style={{
                      width: 28, height: 28, borderRadius: 8, border: 'none',
                      backgroundColor: 'transparent', color: 'var(--stone)',
                      cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      transition: 'background-color 0.2s',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'var(--whisper)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                  >
                    <ChevronLeft size={16} />
                  </button>
                ) : (
                  <div style={{
                    width: 32, height: 32, borderRadius: 8,
                    backgroundColor: 'rgba(97, 114, 243, 0.12)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <Plug size={16} style={{ color: 'var(--accent)' }} />
                  </div>
                )}
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)', letterSpacing: '-0.01em' }}>
                    {detail
                      ? INTEGRATION_TYPES.find((t) => t.type === detail.type)?.name
                      : 'Integrations'}
                  </div>
                  {!detail && (
                    <div style={{ fontSize: 12, color: 'var(--stone)', marginTop: 1 }}>
                      {connectedCount} connected
                    </div>
                  )}
                </div>
              </div>
              <button
                onClick={onClose}
                style={{
                  width: 28, height: 28, borderRadius: 8, border: 'none',
                  backgroundColor: 'transparent', color: 'var(--stone)',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'background-color 0.2s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'var(--whisper)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '12px 16px', maxHeight: 400, overflowY: 'auto' }}>
              {loading ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, padding: '24px 0' }}>
                  <Loader2 size={20} style={{ color: 'var(--stone)', animation: 'spin 1s linear infinite' }} />
                  <span style={{ fontSize: 13, color: 'var(--stone)' }}>Loading integrations…</span>
                </div>
              ) : detail ? (
                <IntegrationDetail
                  def={INTEGRATION_TYPES.find((t) => t.type === detail.type)!}
                  integration={getIntegration(detail.type) ?? detail.integration}
                  workspaceId={workspace?.id ?? ''}
                  onRefresh={loadIntegrations}
                  onBack={() => setDetail(null)}
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {INTEGRATION_TYPES.map((def) => {
                    const connected = getIntegration(def.type);
                    return (
                      <IntegrationRow
                        key={def.type}
                        def={def}
                        connected={connected}
                        onClick={() => {
                          if (!def.comingSoon) {
                            setDetail({ type: def.type, integration: connected ?? null });
                          }
                        }}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ── Integration Row (list view) ───────────────────────────────────── */

function IntegrationRow({
  def, connected, onClick,
}: {
  def: IntegrationDef;
  connected: Integration | undefined;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={def.comingSoon}
      style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '10px 12px', borderRadius: 10,
        border: '1px solid var(--whisper)',
        backgroundColor: 'var(--paper)',
        cursor: def.comingSoon ? 'default' : 'pointer',
        opacity: def.comingSoon ? 0.5 : 1,
        transition: 'border-color 0.4s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
        width: '100%', textAlign: 'left', fontFamily: 'inherit',
      }}
      onMouseEnter={(e) => {
        if (!def.comingSoon) {
          e.currentTarget.style.borderColor = 'var(--stone)';
          e.currentTarget.style.boxShadow = '0 4px 8px rgba(0, 0, 0, 0.06)';
        }
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'var(--whisper)';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      {/* Icon */}
      <div style={{
        width: 36, height: 36, borderRadius: 8,
        backgroundColor: def.bgColor, color: def.color,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0,
      }}>
        {def.icon}
      </div>

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>{def.name}</div>
        <div style={{ fontSize: 11, color: 'var(--stone)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {def.description}
        </div>
      </div>

      {/* Status */}
      {def.comingSoon ? (
        <span style={{
          fontSize: 10, fontWeight: 600, color: 'var(--stone)',
          backgroundColor: 'var(--whisper)', borderRadius: 9999, padding: '2px 8px',
          flexShrink: 0, letterSpacing: '0.025em',
        }}>
          Soon
        </span>
      ) : connected ? (
        <div style={{
          width: 8, height: 8, borderRadius: 9999,
          backgroundColor: 'var(--success)', flexShrink: 0,
        }} title="Connected" />
      ) : (
        <ChevronRight size={14} style={{ color: 'var(--stone)', flexShrink: 0 }} />
      )}
    </button>
  );
}

/* ── Integration Detail View ───────────────────────────────────────── */

function IntegrationDetail({
  def, integration, workspaceId, onRefresh, onBack,
}: {
  def: IntegrationDef;
  integration: Integration | null;
  workspaceId: string;
  onRefresh: () => void;
  onBack: () => void;
}) {
  const [connecting, setConnecting] = useState(false);
  const [selectingProperty, setSelectingProperty] = useState(false);
  const [changingProperty, setChangingProperty] = useState(false);
  const [selectingJiraSite, setSelectingJiraSite] = useState(false);
  const [selectingJiraProject, setSelectingJiraProject] = useState(false);
  const [changingJiraSite, setChangingJiraSite] = useState(false);
  const [changingJiraProject, setChangingJiraProject] = useState(false);
  const [selectingAdAccount, setSelectingAdAccount] = useState(false);
  const [changingAdAccount, setChangingAdAccount] = useState(false);
  const [error, setError] = useState('');

  const handleConnect = async () => {
    if (!workspaceId) return;
    setConnecting(true);
    setError('');
    try {
      let authUrl: string;
      if (def.type === 'google_analytics') {
        authUrl = await integrationsApi.getGoogleAnalyticsAuthUrl(workspaceId);
      } else if (def.type === 'figma') {
        authUrl = await integrationsApi.getFigmaAuthUrl(workspaceId);
      } else if (def.type === 'meta_ads') {
        authUrl = await integrationsApi.getMetaAdsAuthUrl(workspaceId);
      } else if (def.type === 'jira') {
        authUrl = await integrationsApi.getJiraAuthUrl(workspaceId);
      } else {
        throw new Error(`No auth flow for ${def.type}`);
      }
      const popup = window.open(authUrl, `${def.type}-oauth`, 'width=600,height=700,left=200,top=100');
      const timer = setInterval(() => {
        if (popup?.closed) {
          clearInterval(timer);
          onRefresh();
          setConnecting(false);
        }
      }, 500);
      setTimeout(() => {
        clearInterval(timer);
        if (popup && !popup.closed) popup.close();
        onRefresh();
        setConnecting(false);
      }, 300_000);
    } catch {
      setError('Failed to start connection. Please try again.');
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!integration) return;
    try {
      await integrationsApi.delete(integration.id);
      onRefresh();
      onBack();
    } catch {
      setError('Failed to disconnect.');
    }
  };

  const handleSelectProperty = async (propertyId: string) => {
    if (!integration) return;
    setSelectingProperty(true);
    try {
      await integrationsApi.selectProperty(integration.id, propertyId);
      setChangingProperty(false);
      onRefresh();
    } catch {
      setError('Failed to select property.');
    } finally {
      setSelectingProperty(false);
    }
  };

  const handleSelectJiraSite = async (siteId: string) => {
    if (!integration) return;
    setSelectingJiraSite(true);
    try {
      await integrationsApi.selectJiraSite(integration.id, siteId);
      setChangingJiraSite(false);
      onRefresh();
    } catch {
      setError('Failed to select site.');
    } finally {
      setSelectingJiraSite(false);
    }
  };

  const handleSelectJiraProject = async (project: { id: string; key: string; name: string }) => {
    if (!integration) return;
    setSelectingJiraProject(true);
    try {
      await integrationsApi.selectJiraProject(integration.id, project.id, project.key, project.name);
      setChangingJiraProject(false);
      onRefresh();
    } catch {
      setError('Failed to select project.');
    } finally {
      setSelectingJiraProject(false);
    }
  };

  const handleSelectAdAccount = async (adAccountId: string) => {
    if (!integration) return;
    setSelectingAdAccount(true);
    try {
      await integrationsApi.selectAdAccount(integration.id, adAccountId);
      setChangingAdAccount(false);
      onRefresh();
    } catch {
      setError('Failed to select ad account.');
    } finally {
      setSelectingAdAccount(false);
    }
  };

  // Auto-select Meta Ads account if only one available
  useEffect(() => {
    if (
      def.type === 'meta_ads' &&
      integration &&
      !integration.config?.selectedAdAccountId &&
      integration.config?.availableAdAccounts?.length === 1
    ) {
      handleSelectAdAccount(integration.config.availableAdAccounts[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [integration?.config?.availableAdAccounts, integration?.config?.selectedAdAccountId]);

  // Auto-select Jira site if only one available
  useEffect(() => {
    if (
      def.type === 'jira' &&
      integration &&
      !integration.config?.selectedSiteId &&
      integration.config?.availableSites?.length === 1
    ) {
      handleSelectJiraSite(integration.config.availableSites[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [integration?.config?.availableSites, integration?.config?.selectedSiteId]);

  // ── Not Connected ──
  if (!integration) {
    return (
      <div style={{ textAlign: 'center', padding: '20px 0' }}>
        <div style={{
          width: 48, height: 48, borderRadius: 12,
          backgroundColor: def.bgColor, color: def.color,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 14px',
        }}>
          {def.icon}
        </div>
        <p style={{ fontSize: 13, color: 'var(--stone)', marginBottom: 8, lineHeight: 1.5 }}>
          Connect {def.name} to let these agents use your data:
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, justifyContent: 'center', marginBottom: 20 }}>
          {def.agents.map((a) => (
            <span key={a} style={{
              fontSize: 10, color: def.color, backgroundColor: def.bgColor,
              borderRadius: 9999, padding: '3px 10px', fontWeight: 500,
            }}>
              {a}
            </span>
          ))}
        </div>
        {connecting ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '8px 0' }}>
            <Loader2 size={20} style={{ color: def.color, animation: 'spin 1s linear infinite' }} />
            <span style={{ fontSize: 13, color: 'var(--stone)' }}>Waiting for authorization…</span>
          </div>
        ) : (
          <button
            onClick={handleConnect}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '9px 20px', borderRadius: 8, border: 'none',
              backgroundColor: def.color, color: '#ffffff',
              fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
              transition: 'opacity 0.2s, transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.9'; }}
            onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
          >
            <ExternalLink size={14} />
            Connect {def.name}
          </button>
        )}
        {error && <p style={{ fontSize: 12, color: 'var(--error)', marginTop: 12 }}>{error}</p>}
      </div>
    );
  }

  // ── Connected: GA needs property selection (or user clicked "Change Property") ──
  if (def.type === 'google_analytics' && (!integration.config?.selectedPropertyId || changingProperty)) {
    const currentPropertyId = integration.config?.selectedPropertyId;

    return (
      <div>
        <p style={{ fontSize: 13, color: 'var(--stone)', marginBottom: 12 }}>
          Select a GA4 property to analyze:
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {(integration.config?.availableProperties || []).map((prop) => {
            const propId = prop.propertyId || prop.name;
            const isActive = propId === currentPropertyId;
            return (
              <button
                key={propId}
                onClick={() => handleSelectProperty(propId)}
                disabled={selectingProperty}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 14px', borderRadius: 10,
                  border: isActive ? `1.5px solid ${def.color}` : '1px solid var(--whisper)',
                  backgroundColor: isActive ? def.bgColor : 'var(--paper)',
                  cursor: selectingProperty ? 'wait' : 'pointer',
                  transition: 'border-color 0.4s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
                  textAlign: 'left', width: '100%', fontFamily: 'inherit',
                  opacity: selectingProperty ? 0.6 : 1,
                }}
                onMouseEnter={(e) => {
                  if (!selectingProperty && !isActive) {
                    e.currentTarget.style.borderColor = 'var(--stone)';
                    e.currentTarget.style.boxShadow = '0 4px 8px rgba(0, 0, 0, 0.06)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.borderColor = 'var(--whisper)';
                    e.currentTarget.style.boxShadow = 'none';
                  }
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>
                    {prop.displayName || prop.name}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--stone)', marginTop: 2 }}>
                    {propId}
                  </div>
                </div>
                {isActive && (
                  <Check size={14} style={{ color: def.color, flexShrink: 0 }} />
                )}
              </button>
            );
          })}
          {(integration.config?.availableProperties || []).length === 0 && (
            <p style={{ fontSize: 13, color: 'var(--stone)', textAlign: 'center', padding: 16 }}>
              No GA4 properties found. Create a property in Google Analytics first.
            </p>
          )}
        </div>

        {/* Cancel — go back to connected view */}
        {changingProperty && (
          <button
            onClick={() => setChangingProperty(false)}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              gap: 6, width: '100%', padding: '8px 0', marginTop: 12,
              borderRadius: 8, border: 'none', backgroundColor: 'transparent',
              color: 'var(--stone)', fontSize: 12, fontWeight: 500,
              cursor: 'pointer', fontFamily: 'inherit',
              transition: 'color 0.2s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--ink)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--stone)'; }}
          >
            Cancel
          </button>
        )}
      </div>
    );
  }

  // ── Jira: Site Selection ──
  if (def.type === 'jira' && integration && (!integration.config?.selectedSiteId || changingJiraSite)) {
    const sites = integration.config?.availableSites || [];
    const currentSiteId = integration.config?.selectedSiteId;

    return (
      <div>
        <p style={{ fontSize: 13, color: 'var(--stone)', marginBottom: 12 }}>
          Select an Atlassian site:
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {sites.map((site) => {
            const isActive = site.id === currentSiteId;
            return (
              <button
                key={site.id}
                onClick={() => handleSelectJiraSite(site.id)}
                disabled={selectingJiraSite}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 14px', borderRadius: 10,
                  border: isActive ? `1.5px solid ${def.color}` : '1px solid var(--whisper)',
                  backgroundColor: isActive ? def.bgColor : 'var(--paper)',
                  cursor: selectingJiraSite ? 'wait' : 'pointer',
                  transition: 'border-color 0.4s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
                  textAlign: 'left', width: '100%', fontFamily: 'inherit',
                  opacity: selectingJiraSite ? 0.6 : 1,
                }}
                onMouseEnter={(e) => {
                  if (!selectingJiraSite && !isActive) {
                    e.currentTarget.style.borderColor = 'var(--stone)';
                    e.currentTarget.style.boxShadow = '0 4px 8px rgba(0, 0, 0, 0.06)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.borderColor = 'var(--whisper)';
                    e.currentTarget.style.boxShadow = 'none';
                  }
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>{site.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--stone)', marginTop: 2 }}>{site.url}</div>
                </div>
                {isActive && <Check size={14} style={{ color: def.color, flexShrink: 0 }} />}
              </button>
            );
          })}
          {sites.length === 0 && (
            <p style={{ fontSize: 13, color: 'var(--stone)', textAlign: 'center', padding: 16 }}>
              No accessible Atlassian sites found. Check your Atlassian permissions.
            </p>
          )}
        </div>
        {changingJiraSite && (
          <button
            onClick={() => setChangingJiraSite(false)}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              gap: 6, width: '100%', padding: '8px 0', marginTop: 12,
              borderRadius: 8, border: 'none', backgroundColor: 'transparent',
              color: 'var(--stone)', fontSize: 12, fontWeight: 500,
              cursor: 'pointer', fontFamily: 'inherit', transition: 'color 0.2s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--ink)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--stone)'; }}
          >
            Cancel
          </button>
        )}
        {error && <p style={{ fontSize: 12, color: 'var(--error)', marginTop: 12 }}>{error}</p>}
      </div>
    );
  }

  // ── Jira: Project Selection ──
  if (def.type === 'jira' && integration && integration.config?.selectedSiteId && (!integration.config?.selectedProjectId || changingJiraProject)) {
    const projects = integration.config?.availableProjects || [];
    const currentProjectId = integration.config?.selectedProjectId;

    return (
      <div>
        <p style={{ fontSize: 13, color: 'var(--stone)', marginBottom: 12 }}>
          Select a Jira project:
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {projects.map((project) => {
            const isActive = project.id === currentProjectId;
            return (
              <button
                key={project.id}
                onClick={() => handleSelectJiraProject(project)}
                disabled={selectingJiraProject}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 14px', borderRadius: 10,
                  border: isActive ? `1.5px solid ${def.color}` : '1px solid var(--whisper)',
                  backgroundColor: isActive ? def.bgColor : 'var(--paper)',
                  cursor: selectingJiraProject ? 'wait' : 'pointer',
                  transition: 'border-color 0.4s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
                  textAlign: 'left', width: '100%', fontFamily: 'inherit',
                  opacity: selectingJiraProject ? 0.6 : 1,
                }}
                onMouseEnter={(e) => {
                  if (!selectingJiraProject && !isActive) {
                    e.currentTarget.style.borderColor = 'var(--stone)';
                    e.currentTarget.style.boxShadow = '0 4px 8px rgba(0, 0, 0, 0.06)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.borderColor = 'var(--whisper)';
                    e.currentTarget.style.boxShadow = 'none';
                  }
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>{project.key}</span>
                    <span style={{
                      fontSize: 10, color: 'var(--stone)', backgroundColor: 'var(--whisper)',
                      borderRadius: 4, padding: '1px 6px', fontWeight: 500,
                    }}>
                      {project.projectTypeKey}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--stone)', marginTop: 2 }}>{project.name}</div>
                </div>
                {isActive && <Check size={14} style={{ color: def.color, flexShrink: 0 }} />}
              </button>
            );
          })}
          {projects.length === 0 && (
            <p style={{ fontSize: 13, color: 'var(--stone)', textAlign: 'center', padding: 16 }}>
              No Jira projects found on this site.
            </p>
          )}
        </div>
        <button
          onClick={() => { setChangingJiraProject(false); setChangingJiraSite(true); }}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: 6, width: '100%', padding: '8px 0', marginTop: 12,
            borderRadius: 8, border: 'none', backgroundColor: 'transparent',
            color: 'var(--stone)', fontSize: 12, fontWeight: 500,
            cursor: 'pointer', fontFamily: 'inherit', transition: 'color 0.2s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--ink)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--stone)'; }}
        >
          Change site
        </button>
        {error && <p style={{ fontSize: 12, color: 'var(--error)', marginTop: 12 }}>{error}</p>}
      </div>
    );
  }

  // ── Meta Ads: Ad Account Selection ──
  if (def.type === 'meta_ads' && integration && (!integration.config?.selectedAdAccountId || changingAdAccount)) {
    const accounts = integration.config?.availableAdAccounts || [];
    const currentAccountId = integration.config?.selectedAdAccountId;

    // Error / expired state — show reconnect
    if (integration.status === 'error' || integration.status === 'expired') {
      return (
        <div style={{ textAlign: 'center', padding: '20px 0' }}>
          <div style={{
            width: 48, height: 48, borderRadius: 12,
            backgroundColor: 'rgba(239, 68, 68, 0.08)', color: 'var(--error)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 14px',
          }}>
            <Unplug size={20} />
          </div>
          <p style={{ fontSize: 13, color: 'var(--error)', marginBottom: 4, fontWeight: 500 }}>
            Connection Error
          </p>
          <p style={{ fontSize: 12, color: 'var(--stone)', marginBottom: 16, lineHeight: 1.5 }}>
            {integration.lastError || 'Connection expired. Please reconnect.'}
          </p>
          <button
            onClick={handleConnect}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '9px 20px', borderRadius: 8, border: 'none',
              backgroundColor: def.color, color: '#ffffff',
              fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
              transition: 'opacity 0.2s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.9'; }}
            onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
          >
            <ExternalLink size={14} />
            Reconnect
          </button>
          <div style={{ marginTop: 12 }}>
            <button
              onClick={handleDisconnect}
              style={{
                fontSize: 12, color: 'var(--stone)', backgroundColor: 'transparent',
                border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                transition: 'color 0.2s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--error)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--stone)'; }}
            >
              Disconnect instead
            </button>
          </div>
        </div>
      );
    }

    return (
      <div>
        <p style={{ fontSize: 13, color: 'var(--stone)', marginBottom: 12 }}>
          Select a Meta ad account:
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {accounts.map((acc) => {
            const isActive = acc.id === currentAccountId;
            return (
              <button
                key={acc.id}
                onClick={() => handleSelectAdAccount(acc.id)}
                disabled={selectingAdAccount}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 14px', borderRadius: 10,
                  border: isActive ? `1.5px solid ${def.color}` : '1px solid var(--whisper)',
                  backgroundColor: isActive ? def.bgColor : 'var(--paper)',
                  cursor: selectingAdAccount ? 'wait' : 'pointer',
                  transition: 'border-color 0.4s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
                  textAlign: 'left', width: '100%', fontFamily: 'inherit',
                  opacity: selectingAdAccount ? 0.6 : 1,
                }}
                onMouseEnter={(e) => {
                  if (!selectingAdAccount && !isActive) {
                    e.currentTarget.style.borderColor = 'var(--stone)';
                    e.currentTarget.style.boxShadow = '0 4px 8px rgba(0, 0, 0, 0.06)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.borderColor = 'var(--whisper)';
                    e.currentTarget.style.boxShadow = 'none';
                  }
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>{acc.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--stone)', marginTop: 2 }}>
                    {acc.currency} · {acc.timezone}
                  </div>
                </div>
                {isActive && <Check size={14} style={{ color: def.color, flexShrink: 0 }} />}
              </button>
            );
          })}
          {accounts.length === 0 && (
            <p style={{ fontSize: 13, color: 'var(--stone)', textAlign: 'center', padding: 16, lineHeight: 1.5 }}>
              No ad accounts found.{' '}
              <a
                href="https://business.facebook.com"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: def.color, textDecoration: 'underline' }}
              >
                Create one at business.facebook.com
              </a>
            </p>
          )}
        </div>
        {changingAdAccount && (
          <button
            onClick={() => setChangingAdAccount(false)}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              gap: 6, width: '100%', padding: '8px 0', marginTop: 12,
              borderRadius: 8, border: 'none', backgroundColor: 'transparent',
              color: 'var(--stone)', fontSize: 12, fontWeight: 500,
              cursor: 'pointer', fontFamily: 'inherit', transition: 'color 0.2s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--ink)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--stone)'; }}
          >
            Cancel
          </button>
        )}
        {error && <p style={{ fontSize: 12, color: 'var(--error)', marginTop: 12 }}>{error}</p>}
      </div>
    );
  }

  // ── Connected + Ready ──
  const propertyName = def.type === 'google_analytics'
    ? integration.config?.availableProperties?.find(
        (p) => (p.propertyId || p.name) === integration.config?.selectedPropertyId
      )?.displayName || 'Selected Property'
    : def.type === 'figma'
    ? integration.config?.selectedFileName || 'Connected'
    : def.type === 'meta_ads'
    ? integration.config?.adAccountName || 'Connected'
    : def.type === 'jira'
    ? `${integration.config?.selectedProjectKey} — ${integration.config?.selectedProjectName}`
    : 'Connected';

  const jiraSiteName = def.type === 'jira' ? integration.config?.selectedSiteName : undefined;

  return (
    <div>
      {/* Status card */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '12px 14px', borderRadius: 10,
        backgroundColor: 'rgba(16, 185, 129, 0.06)',
        border: '1px solid rgba(16, 185, 129, 0.15)',
        marginBottom: 16,
      }}>
        <Check size={16} style={{ color: 'var(--success)', flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>Connected</div>
          <div style={{ fontSize: 12, color: 'var(--stone)', marginTop: 2 }}>{propertyName}</div>
          {jiraSiteName && (
            <div style={{ fontSize: 11, color: 'var(--stone)', marginTop: 1 }}>{jiraSiteName}</div>
          )}
        </div>
      </div>

      {/* Agent access */}
      <p style={{
        fontSize: 11, fontWeight: 600, color: 'var(--stone)',
        marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.025em',
      }}>
        Agents with access
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 20 }}>
        {def.agents.map((a) => (
          <span key={a} style={{
            fontSize: 10, color: def.color, backgroundColor: def.bgColor,
            borderRadius: 9999, padding: '3px 10px', fontWeight: 500,
          }}>
            {a}
          </span>
        ))}
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: 8 }}>
        {def.type === 'google_analytics' && (
          <button
            onClick={() => setChangingProperty(true)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '7px 14px', borderRadius: 8,
              border: '1px solid var(--whisper)', backgroundColor: 'transparent',
              color: 'var(--ink)', fontSize: 12, fontWeight: 500,
              cursor: 'pointer', fontFamily: 'inherit',
              transition: 'border-color 0.4s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--stone)';
              e.currentTarget.style.boxShadow = '0 1px 2px rgba(0, 0, 0, 0.04)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--whisper)';
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            Change Property
          </button>
        )}
        {def.type === 'meta_ads' && (
          <button
            onClick={() => setChangingAdAccount(true)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '7px 14px', borderRadius: 8,
              border: '1px solid var(--whisper)', backgroundColor: 'transparent',
              color: 'var(--ink)', fontSize: 12, fontWeight: 500,
              cursor: 'pointer', fontFamily: 'inherit',
              transition: 'border-color 0.4s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--stone)';
              e.currentTarget.style.boxShadow = '0 1px 2px rgba(0, 0, 0, 0.04)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--whisper)';
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            Change Account
          </button>
        )}
        {def.type === 'jira' && (
          <button
            onClick={() => setChangingJiraProject(true)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '7px 14px', borderRadius: 8,
              border: '1px solid var(--whisper)', backgroundColor: 'transparent',
              color: 'var(--ink)', fontSize: 12, fontWeight: 500,
              cursor: 'pointer', fontFamily: 'inherit',
              transition: 'border-color 0.4s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--stone)';
              e.currentTarget.style.boxShadow = '0 1px 2px rgba(0, 0, 0, 0.04)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--whisper)';
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            Change Project
          </button>
        )}
        <button
          onClick={handleDisconnect}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '7px 14px', borderRadius: 8,
            border: '1px solid rgba(239, 68, 68, 0.2)',
            backgroundColor: 'rgba(239, 68, 68, 0.04)',
            color: 'var(--error)', fontSize: 12, fontWeight: 500,
            cursor: 'pointer', fontFamily: 'inherit',
            transition: 'background-color 0.2s, border-color 0.2s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.08)';
            e.currentTarget.style.borderColor = 'rgba(239, 68, 68, 0.3)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.04)';
            e.currentTarget.style.borderColor = 'rgba(239, 68, 68, 0.2)';
          }}
        >
          <Unplug size={13} />
          Disconnect
        </button>
      </div>
      {error && <p style={{ fontSize: 12, color: 'var(--error)', marginTop: 12 }}>{error}</p>}
    </div>
  );
}
