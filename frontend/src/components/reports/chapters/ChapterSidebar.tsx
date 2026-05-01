'use client';

import React from 'react';
import type { Chapter } from './useChapters';

interface ChapterSidebarProps {
  chapters: Chapter[];
  activeChapterId: string;
  onChapterSelect: (id: string) => void;
}

export function ChapterSidebar({ chapters, activeChapterId, onChapterSelect }: ChapterSidebarProps) {
  return (
    <nav style={{
      width: '220px',
      flexShrink: 0,
      position: 'sticky',
      top: '24px',
      alignSelf: 'flex-start',
      backgroundColor: 'var(--paper)',
      border: '1px solid var(--whisper)',
      borderRadius: '12px',
      padding: '8px',
      overflow: 'hidden',
    }}>
      <div style={{
        fontSize: '10px',
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.08em',
        color: 'var(--stone)',
        padding: '8px 12px 12px',
      }}>
        Contents
      </div>

      {chapters.map((chapter) => {
        const isActive = chapter.id === activeChapterId;
        const Icon = chapter.icon;

        return (
          <button
            key={chapter.id}
            onClick={() => onChapterSelect(chapter.id)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 12px',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              textAlign: 'left',
              fontSize: '13px',
              fontWeight: isActive ? 600 : 400,
              color: isActive ? 'var(--ink)' : 'var(--stone)',
              backgroundColor: isActive ? 'color-mix(in srgb, var(--accent) 8%, var(--paper))' : 'transparent',
              borderLeft: isActive ? '3px solid var(--accent)' : '3px solid transparent',
              transition: 'all 0.15s ease',
            }}
          >
            <Icon
              size={15}
              style={{
                color: isActive ? 'var(--accent)' : 'var(--stone)',
                flexShrink: 0,
              }}
            />
            <span style={{
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}>
              {chapter.title}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
