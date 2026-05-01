'use client';

import React from 'react';

interface SvgViewerProps {
  /** SVG content string */
  svgContent: string;
  /** Title for the diagram (used in fullscreen header) */
  title?: string;
  /** Show the fullscreen button */
  showFullscreenButton?: boolean;
  /** Additional class name for the container */
  className?: string;
  /** Background color */
  backgroundColor?: string;
}

/**
 * SvgViewer - Unified SVG rendering component
 * 
 * Features:
 * - Clean SVG rendering with proper scaling
 * - Fullscreen view with pan/scroll support
 * - XML declaration cleanup
 * - Consistent styling across the app
 */
export function SvgViewer({
  svgContent,
  title = 'Diagram',
  showFullscreenButton = true,
  className = '',
  backgroundColor = '#ffffff',
}: SvgViewerProps) {
  // Clean SVG content
  const cleanSvg = React.useMemo(() => {
    let cleaned = svgContent;

    // Remove XML declaration if present
    if (cleaned.includes('<?xml')) {
      cleaned = cleaned.replace(/<\?xml[^?]*\?>\s*/g, '');
    }

    // Add responsive styling to SVG tag
    cleaned = cleaned.replace(/<svg/, '<svg style="width:100%;height:auto"');

    return cleaned;
  }, [svgContent]);

  // Open fullscreen window
  const openFullscreen = () => {
    const fullscreenWindow = window.open('', '_blank');
    if (!fullscreenWindow) return;

    fullscreenWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>${title} - Full View</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          html, body { 
            width: 100%; 
            height: 100%; 
            background: #FAFAFA; 
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
          }
          .header {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            height: 56px;
            background: #ffffff;
            border-bottom: 1px solid #E5E7EB;
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 0 24px;
            z-index: 100;
          }
          .header h1 {
            font-size: 16px;
            font-weight: 600;
            color: #111827;
          }
          .header-info {
            font-size: 13px;
            color: #6B7280;
          }
          .svg-wrapper {
            position: absolute;
            top: 56px;
            left: 0;
            right: 0;
            bottom: 0;
            overflow: auto;
            padding: 24px;
          }
          .svg-wrapper svg {
            display: block;
            margin: 0 auto;
          }
          .controls {
            position: fixed;
            bottom: 24px;
            right: 24px;
            display: flex;
            gap: 8px;
            z-index: 100;
          }
          .control-btn {
            width: 40px;
            height: 40px;
            border-radius: 8px;
            border: 1px solid #E5E7EB;
            background: #ffffff;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 16px;
            transition: all 0.15s;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
          }
          .control-btn:hover {
            background: #F3F4F6;
            border-color: #D1D5DB;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>📊 ${title}</h1>
          <span class="header-info">Use scroll to pan • Press Escape to close</span>
        </div>
        <div class="svg-wrapper">
          ${svgContent}
        </div>
        <div class="controls">
          <button class="control-btn" onclick="window.close()" title="Close">✕</button>
        </div>
        <script>
          document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape') window.close();
          });
        </script>
      </body>
      </html>
    `);
    fullscreenWindow.document.close();
  };

  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '24px',
        backgroundColor,
        position: 'relative',
      }}
    >
      {/* Fullscreen Button */}
      {showFullscreenButton && (
        <button
          onClick={openFullscreen}
          style={{
            position: 'absolute',
            top: '12px',
            right: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 14px',
            background: '#ffffff',
            border: '1px solid #E5E7EB',
            borderRadius: '8px',
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: 500,
            color: '#374151',
            boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
            transition: 'all 0.15s ease',
            zIndex: 10,
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = '#F9FAFB';
            (e.currentTarget as HTMLButtonElement).style.borderColor = '#D1D5DB';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = '#ffffff';
            (e.currentTarget as HTMLButtonElement).style.borderColor = '#E5E7EB';
          }}
          title="View in full screen"
        >
          ⛶ View Full Size
        </button>
      )}

      {/* SVG Content */}
      <div
        dangerouslySetInnerHTML={{ __html: cleanSvg }}
      />
    </div>
  );
}
