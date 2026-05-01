'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useChatStore } from '@/lib/store/chatStore';
import { getSession, getMessages, regenerateSuggestions } from '@/lib/api/sessions';
import { ProjectSidebar } from '@/components/sidebar/ProjectSidebar';
import { ChatThread } from '@/components/chat/ChatThread';
import { ChatInput } from '@/components/chat/ChatInput';
import { GAPropertySelector } from '@/components/chat/GAPropertySelector';
import { AlertTriangle, X } from 'lucide-react';
import { SessionActions } from '@/components/chat/SessionActions';
import { googleAnalyticsCommand } from '@/lib/commands/analytics';
import type { GACommandAction } from '@/lib/commands/analytics';
import { SuggestionChips } from '@/components/chat/SuggestionChips';
import { wsClient } from '@/lib/websocket';
import { sendMessage } from '@/lib/api/sessions';
import { integrationsApi } from '@/lib/api/integrations';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';

interface ChatSessionPageProps {
  params: { sessionId: string };
}

export default function ChatSessionPage({ params }: ChatSessionPageProps) {
  const { sessionId } = params;
  const router = useRouter();
  const { setMessages, setCurrentSession, setPagination, appendMessage, replaceMessage, removeMessage, setIsLoading } = useChatStore();
  const [promptText, setPromptText] = useState<string | undefined>();

  // Track active OAuth popup polling so we can clear it on unmount
  const oauthPollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    return () => {
      if (oauthPollTimerRef.current) clearInterval(oauthPollTimerRef.current);
    };
  }, []);

  // Set current session in store
  useEffect(() => {
    setCurrentSession(sessionId);
  }, [sessionId, setCurrentSession]);

  // Fetch session details (agents come from here)
  const { data: sessionData, error: sessionError } = useQuery({
    queryKey: ['session', sessionId],
    queryFn: () => getSession(sessionId),
    staleTime: 60_000,
    retry: (failureCount, error: any) => {
      if (error?.response?.status === 404) return false;
      return failureCount < 2;
    },
  });

  // Redirect to /chat if session not found (deleted or invalid)
  useEffect(() => {
    if ((sessionError as any)?.response?.status === 404) {
      setCurrentSession(null);
      router.replace('/chat');
    }
  }, [sessionError, router, setCurrentSession]);

  // Fetch initial messages
  const { data: messagesData } = useQuery({
    queryKey: ['session-messages', sessionId],
    queryFn: () => getMessages(sessionId, 50),
    staleTime: 30_000,
    enabled: !sessionError,
  });

  // Load messages into store when fetched
  useEffect(() => {
    if (messagesData) {
      setMessages(messagesData.messages);
      setPagination(messagesData.hasMore, messagesData.nextCursor);
      // Re-generate suggestions for existing sessions with messages
      if (messagesData.messages.length > 0) {
        regenerateSuggestions(sessionId).catch(() => {});
      }
    }
  }, [messagesData, setMessages, setPagination, sessionId]);

  // Clarifying questions are now handled via the API response (clarification field)
  // in ChatInput.tsx — no WebSocket listener needed.

  // ---- GA Tag Flow (042) ----
  const workspace = useWorkspaceStore((s) => s.currentWorkspace);
  const [gaTag, setGaTag] = useState<{ propertyId: string; propertyName: string; integrationId: string } | null>(null);

  // ---- Jira Tag Flow (049) ----
  const [jiraTag, setJiraTag] = useState<{ projectKey: string; projectName: string; integrationId: string } | null>(null);

  // ---- Meta Ads Tag Flow (050) ----
  const [metaAdsTag, setMetaAdsTag] = useState<{ adAccountName: string; integrationId: string } | null>(null);
  const [selectorState, setSelectorState] = useState<{
    visible: boolean;
    mode: 'not_connected' | 'selecting_property';
    properties: Array<{ propertyId: string; propertyName: string }>;
    integrationId: string | null;
  }>({ visible: false, mode: 'not_connected', properties: [], integrationId: null });

  // Format GA analytics data as a context string for agents
  const formatGAContext = useCallback((data: any): string => {
    if (!data.summary) return '[Google Analytics: No data available yet]';
    const s = data.summary;
    const lines = [
      `[Google Analytics Context — ${data.selectedPropertyName || data.propertyName || 'Your Property'}, Last ${data.dateRange || '30d'}]`,
      `Sessions: ${s.sessions?.toLocaleString()} | Users: ${s.users?.toLocaleString()} | New Users: ${s.newUsers?.toLocaleString()}`,
      `Bounce Rate: ${s.bounceRate}% | Avg Session Duration: ${Math.floor((s.avgSessionDuration || 0) / 60)}m ${Math.round((s.avgSessionDuration || 0) % 60)}s`,
    ];
    if (s.topPages?.length) {
      lines.push(`Top Pages: ${s.topPages.slice(0, 5).map((p: any) => `${p.path} (${p.views} views)`).join(', ')}`);
    }
    if (s.topSources?.length) {
      lines.push(`Top Sources: ${s.topSources.slice(0, 5).map((src: any) => `${src.source}/${src.medium} (${src.sessions} sessions)`).join(', ')}`);
    }
    if (s.topCountries?.length) {
      lines.push(`Top Countries: ${s.topCountries.slice(0, 5).map((c: any) => `${c.country} (${c.users} users)`).join(', ')}`);
    }
    return lines.join('\n');
  }, []);

  // Handle /googleanalytics command — returns action, sets tag or shows selector
  const handleGACommand = useCallback(async () => {
    if (!workspace?.id) return;

    try {
      // Always go through the command handler to get the right action
      const result = await googleAnalyticsCommand.handler({
        workspaceId: workspace.id,
        sessionId,
      }) as GACommandAction;

      if (result.action === 'add_ga_tag') {
        if (gaTag) {
          // Tag already set — show property selector to change property (US3)
          // Fetch integration directly to get all available properties from config
          const integrations = await integrationsApi.getAll();
          const gaIntegration = integrations.find((i) => i.type === 'google_analytics' && i.status === 'active');
          const configProperties = gaIntegration?.config?.availableProperties || [];
          const properties = configProperties.map((p) => ({ propertyId: p.propertyId || p.name, propertyName: p.displayName || p.name }));
          // Fallback: if config has no properties, at least show current
          if (properties.length === 0 && gaTag.propertyId) {
            properties.push({ propertyId: gaTag.propertyId, propertyName: gaTag.propertyName });
          }
          setSelectorState({
            visible: true,
            mode: 'selecting_property',
            properties,
            integrationId: result.integrationId || gaTag.integrationId || gaIntegration?.id || null,
          });
        } else {
          setGaTag({ propertyId: result.propertyId, propertyName: result.propertyName, integrationId: result.integrationId });
        }
      } else if (result.action === 'show_auth') {
        setSelectorState({ visible: true, mode: 'not_connected', properties: [], integrationId: null });
      } else if (result.action === 'show_property_selector') {
        setSelectorState({ visible: true, mode: 'selecting_property', properties: result.properties, integrationId: result.integrationId });
      }
    } catch (err) {
      console.error('Failed to handle GA command', err);
    }
  }, [workspace?.id, sessionId, gaTag]);

  // Handle Jira tag — checks if connected + has project selected
  // When tag is already active, show project list to change project
  const handleJiraCommand = useCallback(async () => {
    if (!workspace?.id) return;
    try {
      const integrations = await integrationsApi.getAll();
      const jiraIntegration = integrations.find((i) => i.type === 'jira' && i.status === 'active' && i.workspaceId === workspace.id);

      if (!jiraIntegration) return;
      if (!jiraIntegration.config?.selectedProjectId) return;

      if (jiraTag) {
        // Tag already active — show available projects to switch
        const projects = jiraIntegration.config?.availableProjects || [];
        if (projects.length <= 1) {
          // Only one project — nothing to switch to, just remove tag
          setJiraTag(null);
          return;
        }
        // Show project picker: cycle to next project or present a simple selection
        // For now, open a prompt-like flow: set the tag with next available project
        const currentIdx = projects.findIndex((p) => p.key === jiraTag.projectKey);
        const nextIdx = (currentIdx + 1) % projects.length;
        const next = projects[nextIdx];
        // Actually change the project selection on the backend too
        await integrationsApi.selectJiraProject(jiraIntegration.id, next.id, next.key, next.name);
        setJiraTag({
          projectKey: next.key,
          projectName: next.name,
          integrationId: jiraIntegration.id,
        });
      } else {
        setJiraTag({
          projectKey: jiraIntegration.config.selectedProjectKey || 'JIRA',
          projectName: jiraIntegration.config.selectedProjectName || 'Jira Project',
          integrationId: jiraIntegration.id,
        });
      }
    } catch (err) {
      console.error('Failed to handle Jira command', err);
    }
  }, [workspace?.id, jiraTag]);

  // Handle Meta Ads tag — checks if connected + has ad account selected
  // When tag is already active, cycle through available ad accounts
  const handleMetaAdsCommand = useCallback(async () => {
    if (!workspace?.id) return;
    try {
      const integrations = await integrationsApi.getAll();
      const metaIntegration = integrations.find((i) => i.type === 'meta_ads' && i.status === 'active' && i.workspaceId === workspace.id);

      if (!metaIntegration) return;
      if (!metaIntegration.config?.selectedAdAccountId) return;

      if (metaAdsTag) {
        // Tag already active — cycle to next ad account if multiple
        const accounts = metaIntegration.config?.availableAdAccounts || [];
        if (accounts.length <= 1) {
          setMetaAdsTag(null);
          return;
        }
        const currentIdx = accounts.findIndex((a) => a.name === metaAdsTag.adAccountName || a.accountId === metaIntegration.config?.selectedAdAccountId);
        const nextIdx = (currentIdx + 1) % accounts.length;
        const next = accounts[nextIdx];
        await integrationsApi.selectAdAccount(metaIntegration.id, next.id);
        setMetaAdsTag({
          adAccountName: next.name || `Account ${next.accountId}`,
          integrationId: metaIntegration.id,
        });
      } else {
        setMetaAdsTag({
          adAccountName: metaIntegration.config.adAccountName || 'Meta Ads',
          integrationId: metaIntegration.id,
        });
      }
    } catch (err) {
      console.error('Failed to handle Meta Ads command', err);
    }
  }, [workspace?.id, metaAdsTag]);

  // OAuth connect handler — opens popup, listens for integration:connected
  const handleGAConnect = useCallback(async () => {
    if (!workspace?.id) return;
    try {
      const authUrl = await integrationsApi.getGoogleAnalyticsAuthUrl(workspace.id);
      const popup = window.open(authUrl, 'ga-oauth', 'width=600,height=700,left=200,top=100');

      const onConnected = async (event: any) => {
        if (event.workspaceId !== workspace.id || event.type !== 'google_analytics') return;
        wsClient.off('integration:connected', onConnected);

        try {
          const summary = await integrationsApi.getAnalyticsSummary(workspace.id);

          if (summary.connected && summary.propertySelected) {
            // Single property auto-selected → add tag directly
            setGaTag({
              propertyId: summary.propertyId || '',
              propertyName: summary.propertyName || 'Analytics',
              integrationId: summary.integrationId || '',
            });
            setSelectorState((prev) => ({ ...prev, visible: false }));
          } else if (summary.connected && summary.availableProperties && summary.availableProperties.length > 0) {
            // Multiple properties → show selector
            setSelectorState({
              visible: true,
              mode: 'selecting_property',
              properties: summary.availableProperties.map((p) => ({ propertyId: p.id, propertyName: p.name })),
              integrationId: summary.integrationId || '',
            });
          }
        } catch (err) {
          console.error('Failed to fetch GA summary after connect', err);
        }
      };
      wsClient.on('integration:connected', onConnected);

      // Poll for popup closed without auth — tracked in a ref so unmount can clean it up
      if (oauthPollTimerRef.current) clearInterval(oauthPollTimerRef.current);
      oauthPollTimerRef.current = setInterval(() => {
        if (popup && popup.closed) {
          if (oauthPollTimerRef.current) {
            clearInterval(oauthPollTimerRef.current);
            oauthPollTimerRef.current = null;
          }
          setTimeout(() => {
            wsClient.off('integration:connected', onConnected);
          }, 2000);
        }
      }, 500);
    } catch (err) {
      console.error('Failed to start GA OAuth', err);
    }
  }, [workspace?.id]);

  // Property selection from selector panel
  const handleGASelectProperty = useCallback(async (propertyId: string, propertyName: string) => {
    const integrationId = selectorState.integrationId;
    if (!integrationId) return;

    try {
      await integrationsApi.selectProperty(integrationId, propertyId);
      setGaTag({ propertyId, propertyName, integrationId });
      setSelectorState((prev) => ({ ...prev, visible: false }));
    } catch (err) {
      console.error('Failed to select GA property', err);
    }
  }, [selectorState.integrationId]);

  // Send message with GA context injected (T005)
  const handleSendWithGA = useCallback(async (userContent: string) => {
    if (!workspace?.id || !gaTag) return;

    // Optimistic UI: show user message immediately (with prefix so tag pill renders instantly)
    const gaPrefix = `[Google Analytics Context — ${gaTag.propertyName}]\n---\n`;
    const optimisticId = `optimistic-ga-${Date.now()}`;
    appendMessage({
      id: optimisticId,
      senderType: 'user',
      content: gaPrefix + userContent,
      cardType: null,
      cardData: null,
      agentName: null,
      agentRole: null,
      agentId: null,
      mentions: null,
      status: null,
      timestamp: new Date().toISOString(),
      deliverableGroupId: null,
      deliverableSequence: null,
    });

    try {
      const summary = await integrationsApi.getAnalyticsSummary(workspace.id);
      const gaContext = formatGAContext(summary);
      const enrichedContent = `${gaContext}\n---\n${userContent}`;

      setIsLoading(true);
      const loadingTimeout = setTimeout(() => setIsLoading(false), 300_000);

      try {
        const { userMessage } = await sendMessage(sessionId, { content: enrichedContent, gaContext: true });
        // Replace optimistic message with real one
        replaceMessage(optimisticId, {
          id: userMessage.id,
          senderType: 'user',
          content: userMessage.content, // Keep full content — renderer strips prefix, detectIntegrationTags reads it
          cardType: null,
          cardData: null,
          agentName: null,
          agentRole: null,
          agentId: null,
          mentions: userMessage.mentions ?? null,
          status: null,
          timestamp: userMessage.timestamp,
          deliverableGroupId: null,
          deliverableSequence: null,
        });
        // Clear GA tag after sending
        setGaTag(null);
      } catch {
        clearTimeout(loadingTimeout);
        setIsLoading(false);
        removeMessage(optimisticId);
        throw new Error('Failed to send');
      }
    } catch (err) {
      removeMessage(optimisticId);
      console.error('Failed to send GA-enriched message', err);
      throw err;
    }
  }, [workspace?.id, gaTag, sessionId, appendMessage, replaceMessage, removeMessage, setIsLoading, formatGAContext]);

  // Send message with Jira context — tells backend to use Jira tools
  const handleSendWithJira = useCallback(async (userContent: string) => {
    if (!workspace?.id || !jiraTag) return;

    const jiraContext = `[Jira Context — Project: ${jiraTag.projectKey} (${jiraTag.projectName})]\nThe user has Jira connected. Use the search_jira_issues and get_jira_issue_details tools to reference real project data when relevant.`;
    const enrichedContent = `${jiraContext}\n---\n${userContent}`;

    // Optimistic UI: show user message immediately (with prefix so tag pill renders instantly)
    const optimisticId = `optimistic-jira-${Date.now()}`;
    appendMessage({
      id: optimisticId,
      senderType: 'user',
      content: enrichedContent,
      cardType: null,
      cardData: null,
      agentName: null,
      agentRole: null,
      agentId: null,
      mentions: null,
      status: null,
      timestamp: new Date().toISOString(),
      deliverableGroupId: null,
      deliverableSequence: null,
    });

    try {
      setIsLoading(true);
      const loadingTimeout = setTimeout(() => setIsLoading(false), 300_000);

      try {
        const { userMessage } = await sendMessage(sessionId, { content: enrichedContent, jiraContext: true });
        replaceMessage(optimisticId, {
          id: userMessage.id,
          senderType: 'user',
          content: userMessage.content,
          cardType: null,
          cardData: null,
          agentName: null,
          agentRole: null,
          agentId: null,
          mentions: userMessage.mentions ?? null,
          status: null,
          timestamp: userMessage.timestamp,
          deliverableGroupId: null,
          deliverableSequence: null,
        });
        // Keep Jira tag active (unlike GA which clears after send)
        // Users often want to ask multiple questions about their Jira data
      } catch {
        clearTimeout(loadingTimeout);
        setIsLoading(false);
        removeMessage(optimisticId);
        throw new Error('Failed to send');
      }
    } catch (err) {
      removeMessage(optimisticId);
      console.error('Failed to send Jira-enriched message', err);
      throw err;
    }
  }, [workspace?.id, jiraTag, sessionId, appendMessage, replaceMessage, removeMessage, setIsLoading]);

  // Send message with Meta Ads context — tells backend to use Meta Ads tools
  const handleSendWithMetaAds = useCallback(async (userContent: string) => {
    if (!workspace?.id || !metaAdsTag) return;

    const metaContext = `[Meta Ads Context — Account: ${metaAdsTag.adAccountName}]\nThe user has Meta Ads connected. Use the get_meta_campaign_insights, list_meta_campaigns, get_meta_audience_insights, and get_meta_ad_account_info tools to pull real ad performance data when relevant.`;
    const enrichedContent = `${metaContext}\n---\n${userContent}`;

    const optimisticId = `optimistic-meta-${Date.now()}`;
    appendMessage({
      id: optimisticId,
      senderType: 'user',
      content: enrichedContent,
      cardType: null,
      cardData: null,
      agentName: null,
      agentRole: null,
      agentId: null,
      mentions: null,
      status: null,
      timestamp: new Date().toISOString(),
      deliverableGroupId: null,
      deliverableSequence: null,
    });

    try {

      setIsLoading(true);
      const loadingTimeout = setTimeout(() => setIsLoading(false), 300_000);

      try {
        const { userMessage } = await sendMessage(sessionId, { content: enrichedContent, metaAdsContext: true });
        replaceMessage(optimisticId, {
          id: userMessage.id,
          senderType: 'user',
          content: userMessage.content,
          cardType: null,
          cardData: null,
          agentName: null,
          agentRole: null,
          agentId: null,
          mentions: userMessage.mentions ?? null,
          status: null,
          timestamp: userMessage.timestamp,
          deliverableGroupId: null,
          deliverableSequence: null,
        });
        // Keep Meta Ads tag active across messages
      } catch {
        clearTimeout(loadingTimeout);
        setIsLoading(false);
        removeMessage(optimisticId);
        throw new Error('Failed to send');
      }
    } catch (err) {
      removeMessage(optimisticId);
      console.error('Failed to send Meta Ads-enriched message', err);
      throw err;
    }
  }, [workspace?.id, metaAdsTag, sessionId, appendMessage, replaceMessage, removeMessage, setIsLoading]);

  return (
    <div
      style={{
        display: 'flex',
        height: '100%',
        overflow: 'hidden',
        backgroundColor: 'var(--paper)',
      }}
    >
      {/* Left sidebar */}
      <ProjectSidebar />

      {/* Main chat area — centered like Claude/Gemini */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          overflow: 'hidden',
        }}
      >
        {/* Session header with title + actions */}
        {sessionData && (
          <div
            style={{
              flexShrink: 0,
              borderBottom: '1px solid var(--whisper)',
              padding: '10px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              maxWidth: '100%',
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <h1
                style={{
                  fontSize: 15,
                  fontWeight: 600,
                  color: 'var(--ink)',
                  margin: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {sessionData.name}
              </h1>
              {sessionData.agents.length > 0 && (
                <p
                  style={{
                    fontSize: 12,
                    color: 'var(--stone)',
                    margin: '2px 0 0 0',
                  }}
                >
                  {sessionData.agents.length} agent{sessionData.agents.length !== 1 ? 's' : ''}
                </p>
              )}
            </div>
            <SessionActions sessionId={sessionId} sessionName={sessionData.name} />
          </div>
        )}

        {/* Partial results banner */}
        <PartialResultsBanner />

        {/* Chat thread (scrollable, centered) */}
        <ChatThread
          sessionId={sessionId}
          onPromptSelect={setPromptText}
        />

        {/* GA Property Selector + Input pinned at bottom (centered) */}
        <div style={{ flexShrink: 0, position: 'relative' }}>
          {selectorState.visible && (
            <div style={{ position: 'relative', maxWidth: 720, margin: '0 auto', padding: '0 24px' }}>
              <GAPropertySelector
                mode={selectorState.mode}
                properties={selectorState.properties}
                selectedPropertyId={gaTag?.propertyId || null}
                integrationId={selectorState.integrationId}
                onConnect={handleGAConnect}
                onSelectProperty={handleGASelectProperty}
                onClose={() => setSelectorState((prev) => ({ ...prev, visible: false }))}
              />
            </div>
          )}
          <SuggestionChips
            onSuggestionClick={async (text, targetCardType) => {
              useChatStore.getState().clearSuggestions();
              const { setIsLoading, appendMessage } = useChatStore.getState();
              setIsLoading(true);
              const optimisticId = `optimistic-suggestion-${Date.now()}`;
              appendMessage({
                id: optimisticId,
                senderType: 'user',
                content: text,
                cardType: null,
                cardData: null,
                agentName: null,
                agentRole: null,
                agentId: null,
                mentions: null,
                status: null,
                timestamp: new Date().toISOString(),
                deliverableGroupId: null,
                deliverableSequence: null,
              });
              try {
                const { userMessage } = await sendMessage(sessionId, {
                  content: text,
                  narrowScope: true,
                  targetCardType,
                });
                useChatStore.getState().replaceMessage(optimisticId, {
                  ...userMessage,
                  deliverableGroupId: null,
                  deliverableSequence: null,
                });
              } catch {
                useChatStore.getState().removeMessage(optimisticId);
                setIsLoading(false);
              }
            }}
          />
          <ChatInput
            sessionId={sessionId}
            initialText={promptText}
            workspaceAgents={sessionData?.agents}
            onGACommand={handleGACommand}
            gaTag={gaTag}
            onGATagClear={() => setGaTag(null)}
            onSendWithGA={handleSendWithGA}
            jiraTag={jiraTag}
            onJiraTagClear={() => setJiraTag(null)}
            onSendWithJira={handleSendWithJira}
            onJiraCommand={handleJiraCommand}
            metaAdsTag={metaAdsTag}
            onMetaAdsTagClear={() => setMetaAdsTag(null)}
            onSendWithMetaAds={handleSendWithMetaAds}
            onMetaAdsCommand={handleMetaAdsCommand}
            onInputChange={(text) => {
              const store = useChatStore.getState();
              if (text.trim()) {
                store.hideSuggestions();
              } else {
                store.showSuggestions();
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}

function PartialResultsBanner() {
  const { partialResults, setPartialResults } = useChatStore();
  if (!partialResults || partialResults.failedAgents.length === 0) return null;

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      padding: '8px 16px', margin: '0 auto', maxWidth: 768,
      backgroundColor: 'var(--warning-bg, #fef3c7)', borderRadius: 8,
      fontSize: 13, color: 'var(--ink)',
    }}>
      <AlertTriangle size={16} style={{ color: 'var(--warning, #f59e0b)', flexShrink: 0 }} />
      <span style={{ flex: 1 }}>
        Some agents couldn&apos;t complete: {partialResults.failedAgents.map(a => a.name).join(', ')}.
        Showing available results.
      </span>
      <button onClick={() => setPartialResults(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}>
        <X size={14} style={{ color: 'var(--stone)' }} />
      </button>
    </div>
  );
}
