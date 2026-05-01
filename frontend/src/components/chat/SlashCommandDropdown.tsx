'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BarChart3, Figma, Megaphone, BarChart, Flame, SquareKanban, MoreHorizontal } from 'lucide-react';
import { getAllCommands } from '@/lib/commands';

/* ── Integration items shown inline ──────────────────────────────────── */

interface IntegrationItem {
  id: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
  comingSoon?: boolean;
}

const INTEGRATIONS: IntegrationItem[] = [
  { id: 'google_analytics', name: 'Google Analytics', description: 'Traffic, users, conversions', icon: <BarChart3 size={14} />, color: '#ea580c', bgColor: 'rgba(234, 88, 12, 0.08)' },
  { id: 'figma', name: 'Figma', description: 'Design files, components', icon: <Figma size={14} />, color: '#a259ff', bgColor: 'rgba(162, 89, 255, 0.08)' },
  { id: 'meta_ads', name: 'Meta Ads', description: 'Campaigns, audiences, ROAS', icon: <Megaphone size={14} />, color: '#0081fb', bgColor: 'rgba(0, 129, 251, 0.08)' },
  { id: 'jira', name: 'Jira', description: 'Issues, sprints, boards', icon: <SquareKanban size={14} />, color: '#0052CC', bgColor: 'rgba(0, 82, 204, 0.08)' },
  { id: 'mixpanel', name: 'Mixpanel', description: 'Funnels, retention', icon: <BarChart size={14} />, color: '#7856ff', bgColor: 'rgba(120, 86, 255, 0.08)', comingSoon: true },
  { id: 'hotjar', name: 'Hotjar', description: 'Heatmaps, recordings', icon: <Flame size={14} />, color: '#ff3c00', bgColor: 'rgba(255, 60, 0, 0.08)', comingSoon: true },
];

const MAX_VISIBLE_INTEGRATIONS = 6;

/* ── Unified dropdown item type ──────────────────────────────────────── */

interface DropdownItem {
  type: 'command' | 'integration' | 'see_all';
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  iconColor: string;
  iconBg: string;
  disabled?: boolean;
}

/* ── Component ───────────────────────────────────────────────────────── */

interface SlashCommandDropdownProps {
  query: string;
  onSelect: (commandName: string) => void;
  onSelectIntegration: (integrationId: string) => void;
  onOpenIntegrations: () => void;
  onDismiss: () => void;
}

export function SlashCommandDropdown({ query, onSelect, onSelectIntegration, onOpenIntegrations, onDismiss }: SlashCommandDropdownProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  // Filter commands (exclude integration-related ones — shown inline in Integrations section)
  const commands = getAllCommands().filter((cmd) =>
    cmd.name !== 'integrations' &&
    cmd.name !== 'googleanalytics' &&
    cmd.name !== 'jira' &&
    cmd.name.toLowerCase().includes(query.toLowerCase())
  );

  // Filter integrations by query
  const filteredIntegrations = INTEGRATIONS.filter((int) =>
    int.name.toLowerCase().includes(query.toLowerCase()) ||
    int.id.toLowerCase().includes(query.toLowerCase())
  );

  const visibleIntegrations = filteredIntegrations.slice(0, MAX_VISIBLE_INTEGRATIONS);
  const hasMore = filteredIntegrations.length > MAX_VISIBLE_INTEGRATIONS;

  // Build unified item list for keyboard navigation
  const items: DropdownItem[] = [];

  // Commands first
  for (const cmd of commands) {
    const Icon = cmd.icon;
    items.push({
      type: 'command',
      id: cmd.name,
      label: `/${cmd.name}`,
      description: cmd.description,
      icon: <Icon size={14} />,
      iconColor: 'var(--accent)',
      iconBg: 'rgba(97, 114, 243, 0.1)',
    });
  }

  // Integrations
  for (const int of visibleIntegrations) {
    items.push({
      type: 'integration',
      id: int.id,
      label: int.name,
      description: int.comingSoon ? 'Coming soon' : int.description,
      icon: int.icon,
      iconColor: int.color,
      iconBg: int.bgColor,
      disabled: int.comingSoon,
    });
  }

  // "See all integrations" row
  if (hasMore || (!query && filteredIntegrations.length > 0)) {
    items.push({
      type: 'see_all',
      id: '__see_all__',
      label: 'See all integrations',
      description: '',
      icon: <MoreHorizontal size={14} />,
      iconColor: 'var(--stone)',
      iconBg: 'var(--whisper)',
    });
  }

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleItemAction = useCallback((item: DropdownItem) => {
    if (item.disabled) return;
    if (item.type === 'command') {
      onSelect(item.id);
    } else if (item.type === 'integration') {
      onSelectIntegration(item.id);
    } else if (item.type === 'see_all') {
      onOpenIntegrations();
    }
  }, [onSelect, onSelectIntegration, onOpenIntegrations]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const enabledItems = items.filter(i => !i.disabled);
      if (enabledItems.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => {
          let next = (i + 1) % items.length;
          while (items[next]?.disabled) next = (next + 1) % items.length;
          return next;
        });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => {
          let next = (i - 1 + items.length) % items.length;
          while (items[next]?.disabled) next = (next - 1 + items.length) % items.length;
          return next;
        });
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const item = items[selectedIndex];
        if (item && !item.disabled) handleItemAction(item);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onDismiss();
      }
    },
    [items, selectedIndex, handleItemAction, onDismiss]
  );

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  if (items.length === 0) return null;

  // Check if we have both commands and integrations to show section headers
  const hasCommands = items.some(i => i.type === 'command');
  const hasIntegrations = items.some(i => i.type === 'integration' || i.type === 'see_all');

  let commandsRendered = false;
  let integrationsRendered = false;

  return (
    <AnimatePresence>
      <motion.div
        ref={listRef}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
        style={{
          position: 'absolute',
          bottom: '100%',
          left: 0,
          right: 0,
          marginBottom: 6,
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--whisper)',
          borderRadius: 12,
          boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
          overflow: 'hidden',
          zIndex: 10,
          maxHeight: 360,
          overflowY: 'auto',
        }}
      >
        {items.map((item, i) => {
          let sectionHeader: React.ReactNode = null;

          // Section header for Commands
          if (item.type === 'command' && !commandsRendered && hasCommands) {
            commandsRendered = true;
            sectionHeader = (
              <div key="header-commands" style={{ padding: '6px 12px', borderBottom: hasIntegrations ? 'none' : undefined }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                  Commands
                </span>
              </div>
            );
          }

          // Section header for Integrations
          if ((item.type === 'integration' || item.type === 'see_all') && !integrationsRendered) {
            integrationsRendered = true;
            sectionHeader = (
              <div key="header-integrations" style={{
                padding: '6px 12px',
                borderTop: hasCommands ? '1px solid var(--whisper)' : undefined,
              }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                  Integrations
                </span>
              </div>
            );
          }

          return (
            <div key={item.id}>
              {sectionHeader}
              <button
                onClick={() => handleItemAction(item)}
                onMouseEnter={() => !item.disabled && setSelectedIndex(i)}
                disabled={item.disabled}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  width: '100%',
                  padding: '8px 12px',
                  border: 'none',
                  backgroundColor: !item.disabled && i === selectedIndex ? 'rgba(97, 114, 243, 0.06)' : 'transparent',
                  cursor: item.disabled ? 'default' : 'pointer',
                  opacity: item.disabled ? 0.45 : 1,
                  textAlign: 'left',
                  fontFamily: 'inherit',
                  transition: 'background-color 0.1s',
                }}
              >
                <div style={{
                  width: 28, height: 28, borderRadius: 6,
                  backgroundColor: item.iconBg,
                  color: item.iconColor,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  {item.icon}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>
                    {item.label}
                  </div>
                  {item.description && (
                    <div style={{ fontSize: 11, color: 'var(--stone)' }}>
                      {item.description}
                    </div>
                  )}
                </div>
                {item.disabled && (
                  <span style={{
                    fontSize: 10, fontWeight: 600, color: 'var(--stone)',
                    backgroundColor: 'var(--whisper)', borderRadius: 9999, padding: '2px 8px',
                    flexShrink: 0,
                  }}>
                    Soon
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </motion.div>
    </AnimatePresence>
  );
}
