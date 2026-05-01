'use client';

import { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { ArrowUp, Paperclip, X, Bot, Hash, Plug, BarChart3, SquareKanban, Megaphone, Settings2 } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { sendMessage } from '@/lib/api/sessions';
import type { AgentSummary } from '@/lib/api/sessions';
import { useChatStore } from '@/lib/store/chatStore';
import {
  detectAtTrigger,
  detectHashTrigger,
} from '@/lib/hooks/useMentionParser';
import { MentionDropdown } from './MentionDropdown';
import { IntegrationModal } from './IntegrationModal';
import { SlashCommandDropdown } from './SlashCommandDropdown';
import { parseSlashCommand, getCommand } from '@/lib/commands';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';

interface GATag {
  propertyId: string;
  propertyName: string;
  integrationId: string;
}

interface JiraTag {
  projectKey: string;
  projectName: string;
  integrationId: string;
}

interface MetaAdsTag {
  adAccountName: string;
  integrationId: string;
}

interface ChatInputProps {
  sessionId: string;
  initialText?: string;
  workspaceAgents?: AgentSummary[];
  onGACommand?: () => Promise<void> | void;
  gaTag?: GATag | null;
  onGATagClear?: () => void;
  onSendWithGA?: (content: string) => Promise<void>;
  jiraTag?: JiraTag | null;
  onJiraTagClear?: () => void;
  onSendWithJira?: (content: string) => Promise<void>;
  onJiraCommand?: () => Promise<void> | void;
  metaAdsTag?: MetaAdsTag | null;
  onMetaAdsTagClear?: () => void;
  onSendWithMetaAds?: (content: string) => Promise<void>;
  onMetaAdsCommand?: () => Promise<void> | void;
  onInputChange?: (text: string) => void;
}

interface MentionItem {
  id: string;
  name: string;
}

export function ChatInput({ sessionId, initialText, workspaceAgents = [], onGACommand, gaTag, onGATagClear, onSendWithGA, jiraTag, onJiraTagClear, onSendWithJira, onJiraCommand, metaAdsTag, onMetaAdsTagClear, onSendWithMetaAds, onMetaAdsCommand, onInputChange }: ChatInputProps) {
  const [text, setText] = useState(initialText ?? '');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [gaLoading, setGaLoading] = useState(false);
  const [jiraLoading, setJiraLoading] = useState(false);
  const [metaAdsLoading, setMetaAdsLoading] = useState(false);
  const [mentionMode, setMentionMode] = useState<'agent' | 'project' | null>(null);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionStartPos, setMentionStartPos] = useState(-1);
  const [selectedAgents, setSelectedAgents] = useState<MentionItem[]>([]);
  const [selectedProjects, setSelectedProjects] = useState<MentionItem[]>([]);
  const [integrationModalOpen, setIntegrationModalOpen] = useState(false);
  const [showIntegrationPicker, setShowIntegrationPicker] = useState(false);
  const integrationPickerRef = useRef<HTMLDivElement>(null);
  const [showSlashCommands, setShowSlashCommands] = useState(false);
  const [slashQuery, setSlashQuery] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { appendMessage, replaceMessage, removeMessage, setIsLoading, sessions, currentSessionId, messages } = useChatStore();
  const workspace = useWorkspaceStore((s) => s.currentWorkspace);

  // Use Zustand store's currentSessionId as authoritative source for sending.
  // The store is updated synchronously by sidebar's handleNewSession/setCurrentSession,
  // while the URL param (sessionId prop) updates asynchronously after router.push completes.
  // This prevents the race condition where a message is sent to the OLD session
  // when the user types quickly after clicking "New Session".
  const activeSessionId = currentSessionId ?? sessionId;

  // Placeholder changes after first message in a session
  const hasHistory = messages.length > 0;
  const placeholder = hasHistory
    ? 'Ask a follow-up...'
    : 'Ask anything about your market...';

  // Sync initialText prop into state
  useEffect(() => {
    if (initialText) {
      setText(initialText);
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  }, [initialText]);

  // Close integration picker on click outside
  useEffect(() => {
    if (!showIntegrationPicker) return;
    const handler = (e: MouseEvent) => {
      if (integrationPickerRef.current && !integrationPickerRef.current.contains(e.target as Node)) {
        setShowIntegrationPicker(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showIntegrationPicker]);

  const agents = useMemo(
    () => workspaceAgents.map((a) => ({ id: a.id, name: a.name, role: a.role, color: a.color })),
    [workspaceAgents]
  );

  const projectOptions = useMemo(
    () => sessions.map((s) => ({ id: s.id, name: s.name })),
    [sessions]
  );

  const handleRemoveAgent = useCallback((id: string) => {
    setSelectedAgents((prev) => prev.filter((a) => a.id !== id));
    textareaRef.current?.focus();
  }, []);

  const handleRemoveProject = useCallback((id: string) => {
    setSelectedProjects((prev) => prev.filter((p) => p.id !== id));
    textareaRef.current?.focus();
  }, []);

  // Auto-grow textarea + detect mention triggers
  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    const cursorPos = e.target.selectionStart ?? value.length;
    setText(value);
    onInputChange?.(value);

    // Auto-grow
    const ta = e.target;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;

    // Detect @mention or #project trigger
    const atTrigger = detectAtTrigger(value, cursorPos);
    if (atTrigger.active) {
      setMentionMode('agent');
      setMentionQuery(atTrigger.query);
      setMentionStartPos(atTrigger.startPos);
      return;
    }

    const hashTrigger = detectHashTrigger(value, cursorPos);
    if (hashTrigger.active) {
      setMentionMode('project');
      setMentionQuery(hashTrigger.query);
      setMentionStartPos(hashTrigger.startPos);
      return;
    }

    // Detect slash command trigger
    if (value.startsWith('/')) {
      const partial = value.slice(1).toLowerCase();
      setShowSlashCommands(true);
      setSlashQuery(partial);
    } else {
      setShowSlashCommands(false);
      setSlashQuery('');
    }

    setMentionMode(null);
  };

  const triggerGACommand = useCallback(async () => {
    if (!onGACommand || gaLoading) return;
    setGaLoading(true);
    try {
      await onGACommand();
    } finally {
      setGaLoading(false);
    }
  }, [onGACommand, gaLoading]);

  const triggerJiraCommand = useCallback(async () => {
    if (!onJiraCommand || jiraLoading) return;
    // Don't show loading when tag is already active (just switching project)
    if (!jiraTag) setJiraLoading(true);
    try {
      await onJiraCommand();
    } finally {
      setJiraLoading(false);
    }
  }, [onJiraCommand, jiraLoading, jiraTag]);

  const triggerMetaAdsCommand = useCallback(async () => {
    if (!onMetaAdsCommand || metaAdsLoading) return;
    if (!metaAdsTag) setMetaAdsLoading(true);
    try {
      await onMetaAdsCommand();
    } finally {
      setMetaAdsLoading(false);
    }
  }, [onMetaAdsCommand, metaAdsLoading, metaAdsTag]);

  const handleSlashCommandSelect = useCallback(async (commandName: string) => {
    setShowSlashCommands(false);
    setText('');

    // Integrations command opens the modal
    if (commandName === 'integrations') {
      setIntegrationModalOpen(true);
      return;
    }

    // GA command uses the tag flow instead of card flow
    if (commandName === 'googleanalytics') {
      triggerGACommand();
      return;
    }

    if (commandName === 'jira') {
      triggerJiraCommand();
      return;
    }

    if (commandName === 'metaads') {
      triggerMetaAdsCommand();
      return;
    }

    const command = getCommand(commandName);
    if (!command || !workspace?.id) return;

    setIsSending(true);
    try {
      const result = await command.handler({
        workspaceId: workspace.id,
        sessionId: activeSessionId,
      });

      // Insert as a local system message (for non-GA commands that return CardResult)
      if ('cardType' in result) {
        appendMessage({
          id: `cmd-${Date.now()}`,
          senderType: 'system',
          content: `/${commandName}`,
          cardType: result.cardType as any,
          cardData: result.cardData,
          agentName: null,
          agentRole: null,
          agentId: null,
          mentions: null,
          status: 'complete',
          timestamp: new Date().toISOString(),
          deliverableGroupId: null,
          deliverableSequence: null,
        });
      }
    } catch {
      setSendError(`Failed to execute /${commandName}`);
    } finally {
      setIsSending(false);
    }
  }, [workspace?.id, activeSessionId, appendMessage, triggerGACommand, triggerJiraCommand]);

  const handleMentionSelect = useCallback(
    (id: string, name: string) => {
      const cursorPos = textareaRef.current?.selectionStart ?? text.length;
      // Remove the trigger text (@query or #query) from the textarea
      const newText = text.slice(0, mentionStartPos) + text.slice(cursorPos);
      setText(newText);
      setMentionMode(null);

      if (mentionMode === 'agent') {
        setSelectedAgents((prev) =>
          prev.some((a) => a.id === id) ? prev : [...prev, { id, name }]
        );
      } else if (mentionMode === 'project') {
        setSelectedProjects((prev) =>
          prev.some((p) => p.id === id) ? prev : [...prev, { id, name }]
        );
      }

      requestAnimationFrame(() => {
        const pos = mentionStartPos;
        textareaRef.current?.focus();
        textareaRef.current?.setSelectionRange(pos, pos);
      });
    },
    [text, mentionMode, mentionStartPos]
  );

  const handleSubmit = useCallback(async () => {
    const trimmed = text.trim();
    if ((!trimmed && selectedAgents.length === 0 && selectedProjects.length === 0 && !gaTag && !jiraTag && !metaAdsTag) || isSending) return;

    // Clear proactive suggestions when user sends a new message
    useChatStore.getState().clearSuggestions();

    // Check if it's a slash command (typed directly instead of selecting from dropdown)
    const parsed = parseSlashCommand(trimmed);
    if (parsed) {
      if (parsed.name === 'integrations') {
        setText('');
        setShowSlashCommands(false);
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
        setIntegrationModalOpen(true);
        return;
      }
      if (parsed.name === 'googleanalytics') {
        setText('');
        setShowSlashCommands(false);
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
        triggerGACommand();
        return;
      }
      if (parsed.name === 'jira') {
        setText('');
        setShowSlashCommands(false);
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
        triggerJiraCommand();
        return;
      }
      const command = getCommand(parsed.name);
      if (command) {
        handleSlashCommandSelect(parsed.name);
        return;
      }
    }

    // If GA tag is present, send with GA context via parent handler
    if (gaTag && onSendWithGA && trimmed) {
      setIsSending(true);
      setText('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      try {
        await onSendWithGA(trimmed);
      } catch {
        setText(trimmed);
        setSendError('Failed to send message. Please try again.');
      } finally {
        setIsSending(false);
      }
      return;
    }

    // If Jira tag is present, send with Jira context via parent handler
    if (jiraTag && onSendWithJira && trimmed) {
      setIsSending(true);
      setText('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      try {
        await onSendWithJira(trimmed);
      } catch {
        setText(trimmed);
        setSendError('Failed to send message. Please try again.');
      } finally {
        setIsSending(false);
      }
      return;
    }

    // If Meta Ads tag is present, send with Meta Ads context via parent handler
    if (metaAdsTag && onSendWithMetaAds && trimmed) {
      setIsSending(true);
      setText('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      try {
        await onSendWithMetaAds(trimmed);
      } catch {
        setText(trimmed);
        setSendError('Failed to send message. Please try again.');
      } finally {
        setIsSending(false);
      }
      return;
    }

    setIsSending(true);
    setIsLoading(true);
    setSendError(null);

    // Safety timeout — reset loading after 5 min if no WebSocket response.
    // Agents with tool calls (research_competitors, web_search) can take 3-4 minutes total.
    // The real "loading done" signal comes from advanceAgent() in chatStore when all agents complete.
    const loadingTimeout = setTimeout(() => setIsLoading(false), 300_000);
    setText('');
    setMentionMode(null);
    const mentionedAgents = selectedAgents.map((a) => ({ agentId: a.id, agentName: a.name }));
    const mentionedProjects = selectedProjects.map((p) => ({ projectId: p.id, projectName: p.name }));
    setSelectedAgents([]);
    setSelectedProjects([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    // Optimistic UI: show user message immediately before API call
    const optimisticId = `optimistic-${Date.now()}`;
    appendMessage({
      id: optimisticId,
      senderType: 'user',
      content: trimmed,
      cardType: null,
      cardData: null,
      agentName: null,
      agentRole: null,
      agentId: null,
      mentions: mentionedAgents.length > 0 || mentionedProjects.length > 0
        ? { agents: mentionedAgents, projects: mentionedProjects }
        : null,
      status: null,
      timestamp: new Date().toISOString(),
      deliverableGroupId: null,
      deliverableSequence: null,
    });

    try {
      const { userMessage, clarification } = await sendMessage(activeSessionId, {
        content: trimmed,
        mentions:
          mentionedAgents.length > 0 || mentionedProjects.length > 0
            ? { agents: mentionedAgents, projects: mentionedProjects }
            : undefined,
        targetAgentIds: mentionedAgents.map((a) => a.agentId),
        referencedProjectIds: mentionedProjects.map((p) => p.projectId),
      });

      // Replace optimistic message with real one (server ID + timestamp)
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

      // If backend returned a clarification question, inject as system chat bubble
      if (clarification) {
        setIsLoading(false);
        clearTimeout(loadingTimeout);
        appendMessage({
          id: `clarify-${Date.now()}`,
          senderType: 'system',
          content: clarification,
          cardType: null,
          cardData: null,
          agentName: null,
          agentRole: null,
          agentId: null,
          mentions: null,
          status: 'complete',
          timestamp: new Date().toISOString(),
          deliverableGroupId: null,
          deliverableSequence: null,
        });
      }
    } catch (err) {
      clearTimeout(loadingTimeout);
      // Remove optimistic message on failure
      removeMessage(optimisticId);
      setText(trimmed);
      setSelectedAgents(mentionedAgents.map((a) => ({ id: a.agentId, name: a.agentName })));
      setSelectedProjects(mentionedProjects.map((p) => ({ id: p.projectId, name: p.projectName })));
      setSendError('Failed to send message. Please try again.');
      setIsLoading(false);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
        textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
      }
    } finally {
      setIsSending(false);
      // NOTE: isLoading stays true — reset when agent response arrives via WebSocket
    }
  }, [text, isSending, activeSessionId, appendMessage, replaceMessage, removeMessage, setIsLoading, selectedAgents, selectedProjects, gaTag, onGACommand, onSendWithGA, jiraTag, onJiraCommand, onSendWithJira]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Let MentionDropdown handle keyboard when active
    if (mentionMode && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Tab' || e.key === 'Escape')) {
      return;
    }
    if (mentionMode && e.key === 'Enter') {
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const hasText = text.trim().length > 0 || selectedAgents.length > 0 || selectedProjects.length > 0 || !!gaTag || !!jiraTag || !!metaAdsTag;

  return (
    <div
      style={{
        flexShrink: 0,
        padding: '0 24px 16px',
        backgroundColor: 'var(--paper)',
      }}
    >
      <div
        style={{
          maxWidth: 720,
          margin: '0 auto',
          position: 'relative',
        }}
      >
        {/* SlashCommandDropdown positioned above input */}
        {showSlashCommands && (
          <SlashCommandDropdown
            query={slashQuery}
            onSelect={handleSlashCommandSelect}
            onSelectIntegration={(integrationId) => {
              setShowSlashCommands(false);
              setText('');
              if (textareaRef.current) textareaRef.current.style.height = 'auto';
              if (integrationId === 'google_analytics') {
                triggerGACommand();
              } else if (integrationId === 'jira') {
                triggerJiraCommand();
              } else if (integrationId === 'meta_ads') {
                triggerMetaAdsCommand();
              } else {
                // For other integrations, open the modal (future: direct connect)
                setIntegrationModalOpen(true);
              }
            }}
            onOpenIntegrations={() => {
              setShowSlashCommands(false);
              setText('');
              if (textareaRef.current) textareaRef.current.style.height = 'auto';
              setIntegrationModalOpen(true);
            }}
            onDismiss={() => setShowSlashCommands(false)}
          />
        )}

        {/* MentionDropdown positioned above input */}
        {mentionMode && (
          <MentionDropdown
            type={mentionMode}
            query={mentionQuery}
            agents={agents}
            projects={projectOptions}
            onSelect={handleMentionSelect}
            onDismiss={() => setMentionMode(null)}
          />
        )}

        {/* Integration picker — positioned above input like MentionDropdown */}
        {showIntegrationPicker && (
          <div
            ref={integrationPickerRef}
            style={{
              backgroundColor: 'var(--paper)',
              border: '1px solid var(--whisper)',
              borderRadius: 12,
              boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
              padding: 6,
              marginBottom: 8,
              zIndex: 50,
            }}
          >
            <div style={{ padding: '4px 10px 6px', fontSize: 11, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              Add Integration
            </div>
            {/* Google Analytics */}
            <button
              type="button"
              onClick={() => {
                setShowIntegrationPicker(false);
                triggerGACommand();
              }}
              disabled={!!gaTag || gaLoading}
              style={integrationPickerItemStyle}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--whisper)'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent'; }}
            >
              <div style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: 'rgba(245, 158, 11, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <BarChart3 size={14} style={{ color: '#d97706' }} />
              </div>
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>Google Analytics</div>
                <div style={{ fontSize: 11, color: 'var(--stone)' }}>{gaTag ? 'Already added' : 'Add analytics context'}</div>
              </div>
              {gaTag && <span style={{ fontSize: 10, color: 'var(--success)', fontWeight: 600 }}>Active</span>}
            </button>
            {/* Jira */}
            <button
              type="button"
              onClick={() => {
                setShowIntegrationPicker(false);
                triggerJiraCommand();
              }}
              disabled={!!jiraTag || jiraLoading}
              style={integrationPickerItemStyle}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--whisper)'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent'; }}
            >
              <div style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: 'rgba(0, 82, 204, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <SquareKanban size={14} style={{ color: '#0052CC' }} />
              </div>
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>Jira</div>
                <div style={{ fontSize: 11, color: 'var(--stone)' }}>{jiraTag ? 'Already added' : 'Add project context'}</div>
              </div>
              {jiraTag && <span style={{ fontSize: 10, color: 'var(--success)', fontWeight: 600 }}>Active</span>}
            </button>
            {/* Meta Ads */}
            <button
              type="button"
              onClick={() => {
                setShowIntegrationPicker(false);
                triggerMetaAdsCommand();
              }}
              disabled={!!metaAdsTag || metaAdsLoading}
              style={integrationPickerItemStyle}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--whisper)'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent'; }}
            >
              <div style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: 'rgba(0, 129, 251, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Megaphone size={14} style={{ color: '#0081fb' }} />
              </div>
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>Meta Ads</div>
                <div style={{ fontSize: 11, color: 'var(--stone)' }}>{metaAdsTag ? 'Already added' : 'Add ad account context'}</div>
              </div>
              {metaAdsTag && <span style={{ fontSize: 10, color: 'var(--success)', fontWeight: 600 }}>Active</span>}
            </button>
            {/* Divider */}
            <div style={{ height: 1, backgroundColor: 'var(--whisper)', margin: '4px 0' }} />
            {/* Manage integrations */}
            <button
              type="button"
              onClick={() => {
                setShowIntegrationPicker(false);
                setIntegrationModalOpen(true);
              }}
              style={integrationPickerItemStyle}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--whisper)'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent'; }}
            >
              <div style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: 'rgba(97, 114, 243, 0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Settings2 size={14} style={{ color: 'var(--accent)' }} />
              </div>
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>Manage Integrations</div>
                <div style={{ fontSize: 11, color: 'var(--stone)' }}>Connect or configure</div>
              </div>
            </button>
          </div>
        )}

        {/* Input container */}
        <div
          style={{
            border: '1px solid var(--whisper)',
            borderRadius: 24,
            backgroundColor: 'var(--paper)',
            boxShadow: '0 2px 12px rgba(0,0,0,0.04), 0 0 0 1px rgba(0,0,0,0.02)',
            transition: 'border-color 0.2s, box-shadow 0.2s',
          }}
          onFocusCapture={(e) => {
            e.currentTarget.style.borderColor = 'var(--stone)';
            e.currentTarget.style.boxShadow = '0 2px 16px rgba(0,0,0,0.06), 0 0 0 1px rgba(0,0,0,0.04)';
          }}
          onBlurCapture={(e) => {
            if (e.relatedTarget && (e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) return;
            e.currentTarget.style.borderColor = 'var(--whisper)';
            e.currentTarget.style.boxShadow = '0 2px 12px rgba(0,0,0,0.04), 0 0 0 1px rgba(0,0,0,0.02)';
          }}
        >
          {/* Mention badge chips — shown when selections are present */}
          {(selectedAgents.length > 0 || selectedProjects.length > 0 || gaTag || jiraTag || metaAdsTag) && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
                padding: '10px 16px 0',
              }}
            >
              {selectedAgents.map((agent) => (
                <span
                  key={`agent-${agent.id}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '3px 6px 3px 8px',
                    borderRadius: 12,
                    backgroundColor: 'rgba(97, 114, 243, 0.1)',
                    color: 'var(--accent)',
                    fontSize: 13,
                    fontWeight: 500,
                    lineHeight: '20px',
                  }}
                >
                  <Bot size={12} style={{ flexShrink: 0 }} />
                  {agent.name}
                  <button
                    type="button"
                    onClick={() => handleRemoveAgent(agent.id)}
                    style={removeBtnStyle}
                    onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.6'; }}
                  >
                    <X size={10} />
                  </button>
                </span>
              ))}
              {selectedProjects.map((project) => (
                <span
                  key={`project-${project.id}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '3px 6px 3px 8px',
                    borderRadius: 12,
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    color: 'var(--success)',
                    fontSize: 13,
                    fontWeight: 500,
                    lineHeight: '20px',
                  }}
                >
                  <Hash size={12} style={{ flexShrink: 0 }} />
                  {project.name}
                  <button
                    type="button"
                    onClick={() => handleRemoveProject(project.id)}
                    style={removeBtnStyle}
                    onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.6'; }}
                  >
                    <X size={10} />
                  </button>
                </span>
              ))}
              {gaTag && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '3px 6px 3px 8px',
                    borderRadius: 12,
                    backgroundColor: 'rgba(245, 158, 11, 0.1)',
                    color: '#d97706',
                    fontSize: 13,
                    fontWeight: 500,
                    lineHeight: '20px',
                    cursor: 'pointer',
                  }}
                  onClick={triggerGACommand}
                  title="Click to change property"
                >
                  {gaLoading ? (
                    <InlineSpinner size="sm" />
                  ) : (
                    <BarChart3 size={12} style={{ flexShrink: 0 }} />
                  )}
                  {gaTag.propertyName}
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onGATagClear?.(); }}
                    style={removeBtnStyle}
                    onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.6'; }}
                  >
                    <X size={10} />
                  </button>
                </span>
              )}
              {jiraTag && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '3px 6px 3px 8px',
                    borderRadius: 12,
                    backgroundColor: 'rgba(0, 82, 204, 0.1)',
                    color: '#0052CC',
                    fontSize: 13,
                    fontWeight: 500,
                    lineHeight: '20px',
                    cursor: 'pointer',
                  }}
                  onClick={() => setIntegrationModalOpen(true)}
                  title="Click to change project"
                >
                  {jiraLoading ? (
                    <InlineSpinner size="sm" />
                  ) : (
                    <SquareKanban size={12} style={{ flexShrink: 0 }} />
                  )}
                  {jiraTag.projectKey}
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onJiraTagClear?.(); }}
                    style={removeBtnStyle}
                    onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.6'; }}
                  >
                    <X size={10} />
                  </button>
                </span>
              )}
              {metaAdsTag && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '3px 6px 3px 8px',
                    borderRadius: 12,
                    backgroundColor: 'rgba(0, 129, 251, 0.1)',
                    color: '#0081fb',
                    fontSize: 13,
                    fontWeight: 500,
                    lineHeight: '20px',
                    cursor: 'pointer',
                  }}
                  onClick={triggerMetaAdsCommand}
                  title="Click to toggle Meta Ads context"
                >
                  {metaAdsLoading ? (
                    <InlineSpinner size="sm" />
                  ) : (
                    <Megaphone size={12} style={{ flexShrink: 0 }} />
                  )}
                  {metaAdsTag.adAccountName}
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onMetaAdsTagClear?.(); }}
                    style={removeBtnStyle}
                    onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.6'; }}
                  >
                    <X size={10} />
                  </button>
                </span>
              )}
            </div>
          )}

          {/* Textarea row */}
          <div style={{ padding: '16px 20px 10px' }}>
            <textarea
              ref={textareaRef}
              value={text}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              disabled={isSending}
              placeholder={placeholder}
              aria-label="Message input"
              rows={2}
              style={{
                width: '100%',
                border: 'none',
                outline: 'none',
                resize: 'none',
                backgroundColor: 'transparent',
                fontSize: 15,
                color: 'var(--ink)',
                lineHeight: 1.6,
                minHeight: 40,
                maxHeight: 200,
                overflow: 'auto',
                fontFamily: 'inherit',
              }}
            />
          </div>

          {/* Bottom toolbar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 10px 10px',
            }}
          >
            {/* Left actions */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <button
                type="button"
                title="Attach file"
                aria-label="Attach file"
                style={toolbarBtnStyle}
                onClick={() => {}}
              >
                <Paperclip size={16} />
              </button>
              <button
                type="button"
                title="Mention an agent (@)"
                aria-label="Mention an agent"
                onClick={() => {
                  const newText = text + (text.length > 0 && !text.endsWith(' ') ? ' @' : '@');
                  const startPos = newText.lastIndexOf('@');
                  setText(newText);
                  setMentionMode('agent');
                  setMentionQuery('');
                  setMentionStartPos(startPos);
                  requestAnimationFrame(() => {
                    textareaRef.current?.focus();
                    textareaRef.current?.setSelectionRange(newText.length, newText.length);
                  });
                }}
                style={toolbarBtnStyle}
              >
                <span style={{ fontSize: 14, fontWeight: 600 }}>@</span>
              </button>
              <button
                type="button"
                title="Add integration"
                aria-label="Add integration"
                onClick={() => setShowIntegrationPicker(!showIntegrationPicker)}
                style={{
                  ...toolbarBtnStyle,
                  backgroundColor: showIntegrationPicker ? 'var(--whisper)' : 'transparent',
                }}
              >
                <Plug size={16} />
              </button>
              <button
                type="button"
                title="Reference a project (#)"
                aria-label="Reference a project"
                onClick={() => {
                  const newText = text + (text.length > 0 && !text.endsWith(' ') ? ' #' : '#');
                  const startPos = newText.lastIndexOf('#');
                  setText(newText);
                  setMentionMode('project');
                  setMentionQuery('');
                  setMentionStartPos(startPos);
                  requestAnimationFrame(() => {
                    textareaRef.current?.focus();
                    textareaRef.current?.setSelectionRange(newText.length, newText.length);
                  });
                }}
                style={toolbarBtnStyle}
              >
                <span style={{ fontSize: 14, fontWeight: 600 }}>#</span>
              </button>
            </div>

            {/* Send button */}
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!hasText || isSending}
              aria-label="Send message"
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                border: 'none',
                backgroundColor: hasText && !isSending ? 'var(--accent)' : 'var(--whisper)',
                color: hasText && !isSending ? '#ffffff' : 'var(--stone)',
                cursor: hasText && !isSending ? 'pointer' : 'default',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                transition: 'background-color 0.15s, color 0.15s',
              }}
            >
              {isSending ? (
                <InlineSpinner size="md" />
              ) : (
                <ArrowUp size={16} />
              )}
            </button>
          </div>
        </div>

        {/* Send error */}
        {sendError && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              marginTop: 8,
              padding: '6px 12px',
              borderRadius: 8,
              backgroundColor: 'rgba(239, 68, 68, 0.08)',
              fontSize: 12,
              color: 'var(--error)',
            }}
          >
            <span>{sendError}</span>
            <button
              onClick={() => { setSendError(null); handleSubmit(); }}
              style={{
                border: 'none',
                background: 'none',
                color: 'var(--accent)',
                fontWeight: 600,
                fontSize: 12,
                cursor: 'pointer',
                padding: '2px 6px',
                fontFamily: 'inherit',
              }}
            >
              Retry
            </button>
          </div>
        )}

        {/* Disclaimer */}
        <p style={{ fontSize: 11, color: 'var(--stone)', textAlign: 'center', marginTop: 8, opacity: 0.6 }}>
          Research is backed by real-time data. Always validate key decisions with your own expertise.
        </p>
      </div>

      {/* Integration Modal */}
      <IntegrationModal
        open={integrationModalOpen}
        onClose={() => setIntegrationModalOpen(false)}
      />
    </div>
  );
}

const toolbarBtnStyle: React.CSSProperties = {
  width: 32,
  height: 32,
  borderRadius: 8,
  border: 'none',
  backgroundColor: 'transparent',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: 'var(--stone)',
  transition: 'background-color 0.12s',
};

const integrationPickerItemStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  width: '100%',
  padding: '8px 10px',
  border: 'none',
  borderRadius: 8,
  backgroundColor: 'transparent',
  cursor: 'pointer',
  transition: 'background-color 0.12s',
};

const removeBtnStyle: React.CSSProperties = {
  width: 16,
  height: 16,
  borderRadius: '50%',
  border: 'none',
  backgroundColor: 'transparent',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: 'inherit',
  opacity: 0.6,
  padding: 0,
  flexShrink: 0,
  transition: 'opacity 0.12s',
};
