'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bot, Hash } from 'lucide-react';

interface AgentOption {
  id: string;
  name: string;
  role: string;
  color?: string;
}

interface ProjectOption {
  id: string;
  name: string;
}

interface MentionDropdownProps {
  type: 'agent' | 'project';
  query: string;
  agents?: AgentOption[];
  projects?: ProjectOption[];
  onSelect: (id: string, name: string) => void;
  onDismiss: () => void;
}

export function MentionDropdown({
  type,
  query,
  agents = [],
  projects = [],
  onSelect,
  onDismiss,
}: MentionDropdownProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const items = type === 'agent'
    ? agents
        .filter((a) => a.name.toLowerCase().includes(query.toLowerCase()))
        .map((a) => ({ id: a.id, name: a.name, subtitle: a.role, color: a.color }))
    : projects
        .filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))
        .map((p) => ({ id: p.id, name: p.name, subtitle: undefined, color: undefined }));

  // Reset selection when items change
  useEffect(() => {
    setSelectedIndex(0);
  }, [items.length, query]);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (items.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => (i + 1) % items.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => (i - 1 + items.length) % items.length);
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const item = items[selectedIndex];
        if (item) onSelect(item.id, item.name);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onDismiss();
      }
    },
    [items, selectedIndex, onSelect, onDismiss]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  if (items.length === 0) return null;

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
          left: 18,
          right: 18,
          marginBottom: 6,
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--whisper)',
          borderRadius: 12,
          boxShadow: '0 4px 16px rgba(0,0,0,0.08), 0 0 0 1px rgba(0,0,0,0.02)',
          maxHeight: 240,
          overflowY: 'auto',
          zIndex: 100,
          padding: 4,
        }}
      >
        <div style={{ padding: '6px 12px', fontSize: 11, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          {type === 'agent' ? 'Agents' : 'Projects'}
        </div>
        {items.map((item, idx) => (
          <button
            key={item.id}
            onClick={() => onSelect(item.id, item.name)}
            onMouseEnter={() => setSelectedIndex(idx)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '8px 12px',
              border: 'none',
              borderRadius: 8,
              backgroundColor: idx === selectedIndex ? 'rgba(97, 114, 243, 0.08)' : 'transparent',
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background-color 0.1s',
            }}
          >
            {/* Icon */}
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                backgroundColor: item.color
                  ? `${item.color}20`
                  : type === 'agent'
                    ? 'rgba(97, 114, 243, 0.1)'
                    : 'rgba(16, 185, 129, 0.1)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {type === 'agent' ? (
                <Bot size={14} style={{ color: item.color || 'var(--accent)' }} />
              ) : (
                <Hash size={14} style={{ color: 'var(--success)' }} />
              )}
            </div>

            {/* Text */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {type === 'agent' ? '@' : '#'}{item.name}
              </div>
              {item.subtitle && (
                <div style={{ fontSize: 11, color: 'var(--stone)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {item.subtitle}
                </div>
              )}
            </div>
          </button>
        ))}
      </motion.div>
    </AnimatePresence>
  );
}
