'use client';

import React, { useRef, useCallback, useEffect } from 'react';
import type { WireframePage } from '@/types/wireframe';
import { WF_COLORS, WF_FONT, WF_RADIUS } from '@/lib/wireframe/design-tokens';
import { WireframeRenderer } from './WireframeRenderer';

interface WireframePageNavProps {
  pages: WireframePage[];
  activePage: number;
  onPageChange: (index: number) => void;
}

export function WireframePageNav({ pages, activePage, onPageChange }: WireframePageNavProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const goToPrev = useCallback(() => {
    if (activePage > 0) {
      onPageChange(activePage - 1);
    }
  }, [activePage, onPageChange]);

  const goToNext = useCallback(() => {
    if (activePage < pages.length - 1) {
      onPageChange(activePage + 1);
    }
  }, [activePage, pages.length, onPageChange]);

  // Auto-scroll thumbnail strip to keep active page visible
  useEffect(() => {
    if (!scrollRef.current) return;
    const container = scrollRef.current;
    const activeThumb = container.children[activePage] as HTMLElement | undefined;
    if (activeThumb) {
      activeThumb.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activePage]);

  if (pages.length <= 1) return null;

  const isFirst = activePage === 0;
  const isLast = activePage === pages.length - 1;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '10px 0 4px',
        fontFamily: WF_FONT.family,
      }}
    >
      {/* Prev arrow */}
      <button
        onClick={goToPrev}
        disabled={isFirst}
        style={{
          flexShrink: 0,
          width: 28,
          height: 28,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          border: `1px solid ${WF_COLORS.border}`,
          borderRadius: WF_RADIUS,
          backgroundColor: WF_COLORS.fill,
          color: isFirst ? WF_COLORS.textLight : WF_COLORS.textDark,
          cursor: isFirst ? 'default' : 'pointer',
          opacity: isFirst ? 0.5 : 1,
        }}
        aria-label="Previous page"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path d="M9 3L5 7L9 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {/* Thumbnail strip */}
      <div
        ref={scrollRef}
        style={{
          display: 'flex',
          gap: 8,
          overflowX: 'auto',
          flex: 1,
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
        }}
      >
        {pages.map((page, index) => {
          const isActive = index === activePage;
          return (
            <button
              key={index}
              onClick={() => onPageChange(index)}
              style={{
                flexShrink: 0,
                width: 80,
                height: 60,
                overflow: 'hidden',
                borderRadius: WF_RADIUS,
                border: `2px solid ${isActive ? WF_COLORS.accent : WF_COLORS.border}`,
                backgroundColor: WF_COLORS.bg,
                cursor: 'pointer',
                position: 'relative',
                padding: 0,
                display: 'block',
              }}
              aria-label={`Go to page ${index + 1}: ${page.pageName}`}
              aria-current={isActive ? 'page' : undefined}
            >
              {/* Scaled-down thumbnail preview */}
              <div
                style={{
                  pointerEvents: 'none',
                  transformOrigin: 'top left',
                  transform: 'scale(0.15)',
                  width: 'max-content',
                }}
              >
                <WireframeRenderer
                  deviceType={page.deviceType}
                  components={page.components}
                  layoutDescription={page.layoutDescription}
                  noFrame
                />
              </div>

              {/* Page number overlay */}
              <div
                style={{
                  position: 'absolute',
                  bottom: 2,
                  right: 3,
                  fontSize: WF_FONT.sizeXs,
                  fontWeight: WF_FONT.weightBold,
                  color: isActive ? WF_COLORS.accent : WF_COLORS.textLight,
                  backgroundColor: 'rgba(255,255,255,0.85)',
                  borderRadius: 3,
                  padding: '1px 3px',
                  lineHeight: 1,
                }}
              >
                {index + 1}
              </div>
            </button>
          );
        })}
      </div>

      {/* Next arrow */}
      <button
        onClick={goToNext}
        disabled={isLast}
        style={{
          flexShrink: 0,
          width: 28,
          height: 28,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          border: `1px solid ${WF_COLORS.border}`,
          borderRadius: WF_RADIUS,
          backgroundColor: WF_COLORS.fill,
          color: isLast ? WF_COLORS.textLight : WF_COLORS.textDark,
          cursor: isLast ? 'default' : 'pointer',
          opacity: isLast ? 0.5 : 1,
        }}
        aria-label="Next page"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path d="M5 3L9 7L5 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {/* Page counter */}
      <span
        style={{
          flexShrink: 0,
          fontSize: WF_FONT.sizeSm,
          fontWeight: WF_FONT.weightMedium,
          color: WF_COLORS.textLight,
          whiteSpace: 'nowrap',
        }}
      >
        {activePage + 1} of {pages.length}
      </span>
    </div>
  );
}
