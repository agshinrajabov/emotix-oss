'use client';

import React, { useRef, useEffect } from 'react';
import type { Chapter } from './useChapters';

interface ChapterTabBarProps {
  chapters: Chapter[];
  activeChapterId: string;
  onChapterSelect: (id: string) => void;
}

export function ChapterTabBar({ chapters, activeChapterId, onChapterSelect }: ChapterTabBarProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);

  // Scroll active tab into view
  useEffect(() => {
    if (activeRef.current && scrollRef.current) {
      const container = scrollRef.current;
      const tab = activeRef.current;
      const tabLeft = tab.offsetLeft;
      const tabWidth = tab.offsetWidth;
      const containerWidth = container.offsetWidth;
      const scrollLeft = container.scrollLeft;

      if (tabLeft < scrollLeft || tabLeft + tabWidth > scrollLeft + containerWidth) {
        container.scrollTo({
          left: tabLeft - containerWidth / 2 + tabWidth / 2,
          behavior: 'smooth',
        });
      }
    }
  }, [activeChapterId]);

  return (
    <div
      ref={scrollRef}
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 10,
        backgroundColor: 'var(--paper)',
        borderBottom: '1px solid var(--whisper)',
        display: 'flex',
        gap: '4px',
        padding: '8px 16px',
        overflowX: 'auto',
        WebkitOverflowScrolling: 'touch',
        scrollSnapType: 'x mandatory',
        msOverflowStyle: 'none',
        scrollbarWidth: 'none',
      }}
    >
      {chapters.map((chapter) => {
        const isActive = chapter.id === activeChapterId;
        const Icon = chapter.icon;

        return (
          <button
            key={chapter.id}
            ref={isActive ? activeRef : undefined}
            onClick={() => onChapterSelect(chapter.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: isActive ? 600 : 400,
              color: isActive ? 'var(--accent)' : 'var(--stone)',
              backgroundColor: isActive ? 'color-mix(in srgb, var(--accent) 8%, var(--paper))' : 'transparent',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              scrollSnapAlign: 'start',
              transition: 'all 0.15s ease',
            }}
          >
            <Icon size={14} />
            {chapter.title}
          </button>
        );
      })}

      {/* Hide scrollbar */}
      <style>{`
        div::-webkit-scrollbar { display: none; }
      `}</style>
    </div>
  );
}
