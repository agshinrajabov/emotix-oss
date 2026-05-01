'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  MessageSquare,
  Grid3X3,
  Download,
} from 'lucide-react';
import { TaskDeliveryPackage } from '@/types/deliveryPackage';

interface PitchDeckChapterProps {
  pkg: TaskDeliveryPackage;
}

interface Slide {
  title: string;
  content?: string;
  bullets?: string[];
  notes?: string;
  layout?: string;
}

/** Parse newline-separated content into bullet items */
function parseContentLines(content?: string): string[] {
  if (!content) return [];
  return content.split('\n').map(l => l.trim()).filter(Boolean);
}

// --- Inline styles ---

const containerStyle: React.CSSProperties = {
  width: '100%',
  background: 'var(--paper)',
  borderRadius: '12px',
  border: '1px solid var(--whisper)',
  overflow: 'hidden',
};

const containerFullscreenStyle: React.CSSProperties = {
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  zIndex: 50,
  borderRadius: 0,
  border: 'none',
  background: 'var(--paper)',
  display: 'flex',
  flexDirection: 'column',
};

const headerStyle: React.CSSProperties = {
  padding: '12px 20px',
  background: 'var(--paper)',
  borderBottom: '1px solid var(--whisper)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
};

const headerTitleStyle: React.CSSProperties = {
  fontSize: '15px',
  fontWeight: 600,
  color: 'var(--ink)',
  margin: 0,
};

const slideCounterStyle: React.CSSProperties = {
  fontSize: '13px',
  color: 'var(--stone)',
};

const headerActionsStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
};

const actionBtnBase: React.CSSProperties = {
  padding: '8px',
  borderRadius: '8px',
  cursor: 'pointer',
  transition: 'all 0.2s ease',
  border: '1px solid var(--whisper)',
  background: 'var(--paper)',
  color: 'var(--stone)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const actionBtnActiveExtra: React.CSSProperties = {
  background: 'var(--accent)',
  borderColor: 'var(--accent)',
  color: '#fff',
};

const stageStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  flex: 1,
  minHeight: 0,
  overflow: 'hidden',
};

const slideContainerStyle: React.CSSProperties = {
  flex: 1,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '40px',
  background: 'rgba(0,0,0,0.02)',
  position: 'relative',
};

const slideStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '900px',
  maxHeight: '100%',
  aspectRatio: '16 / 9',
  background: 'var(--paper)',
  borderRadius: '12px',
  boxShadow: '0 4px 24px rgba(0, 0, 0, 0.1)',
  padding: '48px',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  overflow: 'hidden',
};

const navArrowBase: React.CSSProperties = {
  position: 'absolute',
  top: '50%',
  transform: 'translateY(-50%)',
  width: '48px',
  height: '48px',
  borderRadius: '50%',
  background: 'var(--paper)',
  border: '1px solid var(--whisper)',
  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  transition: 'all 0.2s ease',
  color: 'var(--stone)',
};

const navArrowDisabled: React.CSSProperties = {
  opacity: 0.3,
  cursor: 'not-allowed',
};

const keyboardHintStyle: React.CSSProperties = {
  position: 'absolute',
  bottom: '12px',
  left: '50%',
  transform: 'translateX(-50%)',
  fontSize: '11px',
  color: 'var(--stone)',
  background: 'var(--paper)',
  padding: '6px 12px',
  borderRadius: '4px',
  boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
  whiteSpace: 'nowrap',
};

const kbdStyle: React.CSSProperties = {
  padding: '2px 6px',
  background: 'rgba(0,0,0,0.04)',
  border: '1px solid var(--whisper)',
  borderRadius: '3px',
  fontFamily: 'inherit',
  margin: '0 4px',
};

const thumbnailsStyle: React.CSSProperties = {
  display: 'flex',
  gap: '8px',
  padding: '12px 20px',
  background: 'var(--paper)',
  borderTop: '1px solid var(--whisper)',
  overflowX: 'auto',
  position: 'relative',
  zIndex: 2,
};

const thumbnailBase: React.CSSProperties = {
  flexShrink: 0,
  width: '80px',
  height: '45px',
  borderRadius: '4px',
  background: 'rgba(0,0,0,0.02)',
  border: '2px solid var(--whisper)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  transition: 'all 0.2s ease',
  fontSize: '11px',
  color: 'var(--stone)',
};

const thumbnailActiveExtra: React.CSSProperties = {
  borderColor: 'var(--accent)',
  background: 'rgba(97, 114, 243, 0.08)',
  color: 'var(--accent)',
  fontWeight: 600,
};

const notesPanelStyle: React.CSSProperties = {
  padding: '16px 20px',
  background: 'rgba(0,0,0,0.02)',
  borderTop: '1px solid var(--whisper)',
};

const notesHeaderStyle: React.CSSProperties = {
  fontSize: '11px',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: 'var(--stone)',
  margin: '0 0 8px 0',
};

const notesContentStyle: React.CSSProperties = {
  fontSize: '13px',
  lineHeight: 1.6,
  color: 'var(--stone)',
  margin: 0,
};

// Slide content styles (kept from original)

const slideTitleStyle: React.CSSProperties = {
  textAlign: 'center',
};

const slideTitleH1: React.CSSProperties = {
  fontSize: '28px',
  fontWeight: 700,
  color: 'var(--ink)',
  margin: '0 0 12px 0',
  lineHeight: 1.3,
};

const slideContentH2: React.CSSProperties = {
  fontSize: '22px',
  fontWeight: 600,
  color: 'var(--ink)',
  margin: '0 0 16px 0',
  lineHeight: 1.3,
};

const bulletList: React.CSSProperties = {
  listStyle: 'none',
  padding: 0,
  margin: 0,
};

const bulletItem: React.CSSProperties = {
  fontSize: '14px',
  color: 'var(--stone)',
  padding: '6px 0 6px 20px',
  position: 'relative',
  lineHeight: 1.6,
};

const bulletDot: React.CSSProperties = {
  position: 'absolute',
  left: 0,
  top: '50%',
  transform: 'translateY(-50%)',
  width: '6px',
  height: '6px',
  backgroundColor: 'var(--accent)',
  borderRadius: '50%',
};

const exportingOverlayStyle: React.CSSProperties = {
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  zIndex: 100,
  background: 'rgba(0,0,0,0.5)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const exportingBoxStyle: React.CSSProperties = {
  background: 'var(--paper)',
  borderRadius: '12px',
  padding: '32px 48px',
  textAlign: 'center',
  boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
};

// --- Render helpers ---

function renderSlideContent(slide: Slide) {
  const bullets = slide.bullets || parseContentLines(slide.content);
  const hasBullets = bullets.length > 1;
  const layout = slide.layout || 'content';

  if (layout === 'title' || layout === 'closing' || layout === 'cta') {
    return (
      <div style={slideTitleStyle}>
        <h3 style={slideTitleH1}>{slide.title}</h3>
        {slide.content && (
          <p style={{ fontSize: '15px', color: 'var(--stone)', margin: 0, lineHeight: 1.6 }}>
            {slide.content}
          </p>
        )}
      </div>
    );
  }

  return (
    <div>
      <h3 style={slideContentH2}>{slide.title}</h3>
      {hasBullets ? (
        <ul style={bulletList}>
          {bullets.map((b, idx) => (
            <li key={idx} style={bulletItem}>
              <span style={bulletDot} />
              {b}
            </li>
          ))}
        </ul>
      ) : (
        slide.content && (
          <p style={{ fontSize: '14px', color: 'var(--stone)', margin: 0, lineHeight: 1.6 }}>
            {slide.content}
          </p>
        )
      )}
    </div>
  );
}

// --- Main component ---

export function PitchDeckChapter({ pkg }: PitchDeckChapterProps) {
  const pitchDeck = (pkg.metadata as any)?.pitchDeck;
  const slides: Slide[] = pitchDeck?.slides || [];
  const totalSlides = slides.length;

  const [currentSlide, setCurrentSlide] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [showThumbnails, setShowThumbnails] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const offscreenRef = useRef<HTMLDivElement>(null);

  // Keyboard navigation (must be before any early return)
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (totalSlides === 0) return;

    // Skip if user is typing in an input
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    switch (e.key) {
      case 'ArrowRight':
      case ' ':
        e.preventDefault();
        setCurrentSlide(prev => Math.min(prev + 1, totalSlides - 1));
        break;
      case 'ArrowLeft':
        e.preventDefault();
        setCurrentSlide(prev => Math.max(prev - 1, 0));
        break;
      case 'Escape':
        setIsFullscreen(false);
        break;
      case 'f':
      case 'F':
        if (!e.ctrlKey && !e.metaKey) {
          setIsFullscreen(prev => !prev);
        }
        break;
    }
  }, [totalSlides]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // Early return for empty state (after all hooks)
  if (!pitchDeck || totalSlides === 0) {
    return (
      <div style={{
        padding: '40px',
        textAlign: 'center',
        color: 'var(--stone)',
        fontSize: '14px',
      }}>
        No pitch deck available. Generate one from the toolbar above.
      </div>
    );
  }

  const currentSlideData = slides[currentSlide];

  const goToSlide = (index: number) => {
    setCurrentSlide(Math.max(0, Math.min(index, totalSlides - 1)));
  };

  // PDF export
  const exportPitchDeckPDF = async () => {
    if (!offscreenRef.current) return;
    setIsExporting(true);

    try {
      const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
        import('jspdf'),
        import('html2canvas'),
      ]);

      // Landscape A4-ish dimensions in px for rendering
      const slideW = 1280;
      const slideH = 720;

      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'px',
        format: [slideW, slideH],
      });

      const offscreen = offscreenRef.current;

      for (let i = 0; i < slides.length; i++) {
        // Render slide into offscreen container
        const slideEl = document.createElement('div');
        slideEl.style.width = `${slideW}px`;
        slideEl.style.height = `${slideH}px`;
        slideEl.style.padding = '60px 72px';
        slideEl.style.display = 'flex';
        slideEl.style.flexDirection = 'column';
        slideEl.style.justifyContent = 'center';
        slideEl.style.background = '#ffffff';
        slideEl.style.fontFamily = 'Inter, system-ui, sans-serif';
        slideEl.style.overflow = 'hidden';
        slideEl.style.position = 'relative';

        // Build slide HTML
        const slide = slides[i];
        const buls = slide.bullets || parseContentLines(slide.content);
        const layout = slide.layout || 'content';
        const isCenter = layout === 'title' || layout === 'closing' || layout === 'cta';

        let html = '';
        if (isCenter) {
          html = `
            <div style="text-align:center;">
              <h1 style="font-size:42px;font-weight:700;color:#0a0a0b;margin:0 0 16px 0;line-height:1.3;">${slide.title}</h1>
              ${slide.content ? `<p style="font-size:22px;color:#636466;margin:0;line-height:1.6;">${slide.content}</p>` : ''}
            </div>
          `;
        } else {
          html = `<h2 style="font-size:34px;font-weight:600;color:#0a0a0b;margin:0 0 24px 0;line-height:1.3;">${slide.title}</h2>`;
          if (buls.length > 1) {
            html += '<ul style="list-style:none;padding:0;margin:0;">';
            for (const b of buls) {
              html += `<li style="font-size:20px;color:#636466;padding:8px 0 8px 28px;position:relative;line-height:1.6;">
                <span style="position:absolute;left:0;top:50%;transform:translateY(-50%);width:8px;height:8px;background:#6172f3;border-radius:50%;"></span>
                ${b}
              </li>`;
            }
            html += '</ul>';
          } else if (slide.content) {
            html += `<p style="font-size:20px;color:#636466;margin:0;line-height:1.6;">${slide.content}</p>`;
          }
        }

        // Slide number watermark
        html += `<div style="position:absolute;bottom:24px;right:36px;font-size:14px;color:#9ca3af;">${i + 1} / ${slides.length}</div>`;

        slideEl.innerHTML = html;
        offscreen.appendChild(slideEl);

        const canvas = await html2canvas(slideEl, {
          width: slideW,
          height: slideH,
          scale: 2,
          backgroundColor: '#ffffff',
          logging: false,
        });

        offscreen.removeChild(slideEl);

        if (i > 0) pdf.addPage();
        const imgData = canvas.toDataURL('image/jpeg', 0.92);
        pdf.addImage(imgData, 'JPEG', 0, 0, slideW, slideH);
      }

      const deckTitle = pitchDeck.title || 'pitch_deck';
      const safeName = deckTitle.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
      pdf.save(`${safeName}_pitch_deck.pdf`);
    } catch (err) {
      console.error('PDF export failed:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const outerStyle: React.CSSProperties = isFullscreen
    ? containerFullscreenStyle
    : containerStyle;

  return (
    <>
      <div style={outerStyle}>
        {/* Header */}
        <div style={headerStyle}>
          <div>
            <h2 style={headerTitleStyle}>Pitch Deck</h2>
            <span style={slideCounterStyle}>
              Slide {currentSlide + 1} of {totalSlides}
            </span>
          </div>

          <div style={headerActionsStyle}>
            <button
              style={{ ...actionBtnBase, ...(showThumbnails ? actionBtnActiveExtra : {}) }}
              onClick={() => setShowThumbnails(v => !v)}
              title="Toggle thumbnails"
            >
              <Grid3X3 size={18} />
            </button>
            <button
              style={{ ...actionBtnBase, ...(showNotes ? actionBtnActiveExtra : {}) }}
              onClick={() => setShowNotes(v => !v)}
              title="Toggle speaker notes"
            >
              <MessageSquare size={18} />
            </button>
            <button
              style={actionBtnBase}
              onClick={() => setIsFullscreen(v => !v)}
              title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            >
              {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
            <button
              style={actionBtnBase}
              onClick={exportPitchDeckPDF}
              disabled={isExporting}
              title="Download as PDF"
            >
              <Download size={18} />
            </button>
          </div>
        </div>

        {/* Main Stage */}
        <div style={isFullscreen ? { ...stageStyle, height: 'calc(100vh - 150px)' } : { ...stageStyle, height: '500px' }}>
          <div style={slideContainerStyle}>
            {/* Left arrow */}
            <button
              style={{
                ...navArrowBase,
                left: '20px',
                ...(currentSlide === 0 ? navArrowDisabled : {}),
              }}
              onClick={() => goToSlide(currentSlide - 1)}
              disabled={currentSlide === 0}
            >
              <ChevronLeft size={24} />
            </button>

            {/* Slide */}
            <div style={slideStyle}>
              {renderSlideContent(currentSlideData)}
            </div>

            {/* Right arrow */}
            <button
              style={{
                ...navArrowBase,
                right: '20px',
                ...(currentSlide === totalSlides - 1 ? navArrowDisabled : {}),
              }}
              onClick={() => goToSlide(currentSlide + 1)}
              disabled={currentSlide === totalSlides - 1}
            >
              <ChevronRight size={24} />
            </button>

            {/* Keyboard hint */}
            <div style={keyboardHintStyle}>
              <kbd style={kbdStyle}>&larr;</kbd>
              <kbd style={kbdStyle}>&rarr;</kbd>
              {' Navigate '}
              <span style={{ margin: '0 6px' }}>&middot;</span>
              <kbd style={kbdStyle}>F</kbd>
              {' Fullscreen'}
            </div>
          </div>
        </div>

        {/* Thumbnail strip */}
        {showThumbnails && (
          <div style={thumbnailsStyle}>
            {slides.map((_slide, index) => (
              <button
                key={index}
                style={{
                  ...thumbnailBase,
                  ...(currentSlide === index ? thumbnailActiveExtra : {}),
                }}
                onClick={() => goToSlide(index)}
              >
                {index + 1}
              </button>
            ))}
          </div>
        )}

        {/* Speaker notes panel */}
        {showNotes && currentSlideData.notes && (
          <div style={notesPanelStyle}>
            <h4 style={notesHeaderStyle}>Speaker Notes</h4>
            <p style={notesContentStyle}>{currentSlideData.notes}</p>
          </div>
        )}
      </div>

      {/* Off-screen render target for PDF export */}
      <div
        ref={offscreenRef}
        style={{
          position: 'fixed',
          left: '-9999px',
          top: 0,
          width: '1280px',
          pointerEvents: 'none',
          opacity: 0,
        }}
      />

      {/* Exporting overlay */}
      {isExporting && (
        <div style={exportingOverlayStyle}>
          <div style={exportingBoxStyle}>
            <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--ink)', marginBottom: '8px' }}>
              Generating PDF...
            </div>
            <div style={{ fontSize: '13px', color: 'var(--stone)' }}>
              Rendering {totalSlides} slides to landscape PDF
            </div>
          </div>
        </div>
      )}
    </>
  );
}
