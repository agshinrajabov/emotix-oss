'use client';

import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { Download, ZoomIn, ZoomOut } from 'lucide-react';

interface SvgVisualizationViewerProps {
  svg: string; // Raw SVG code
  toolType: string;
  taskId: string;
}

const TOOL_LABELS: Record<string, { label: string; color: string }> = {
  create_journey_map: { label: '🗺️ Customer Journey Map', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  create_user_flow: { label: '🔀 User Flow Diagram', color: 'bg-green-50 text-green-700 border-green-200' },
  create_mind_map: { label: '🧠 Mind Map', color: 'bg-yellow-50 text-yellow-700 border-yellow-200' },
  create_information_architecture: { label: '🏗️ Information Architecture', color: 'bg-purple-50 text-purple-700 border-purple-200' },
  create_wireframe: { label: '📱 Wireframe', color: 'bg-gray-50 text-gray-700 border-gray-200' },
};

/**
 * SvgVisualizationViewer
 * 
 * Displays SVG visualizations with zoom controls and download
 */
export function SvgVisualizationViewer({ svg, toolType, taskId }: SvgVisualizationViewerProps) {
  const [scale, setScale] = useState(1);

  const toolInfo = TOOL_LABELS[toolType] || { label: 'Visualization', color: 'bg-gray-50 text-gray-700 border-gray-200' };

  const handleDownloadSvg = () => {
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${toolType}-${taskId}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleZoomIn = () => setScale(Math.min(2, scale + 0.1));
  const handleZoomOut = () => setScale(Math.max(0.5, scale - 0.1));

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between flex-wrap gap-4">
          <Badge variant="outline" className={toolInfo.color}>
            {toolInfo.label}
          </Badge>
          
          <div className="flex items-center gap-2">
            {/* Zoom controls */}
            <div className="flex items-center gap-1 border rounded-md">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleZoomOut}
                className="h-8 px-2"
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
              <span className="px-2 text-sm text-muted-foreground min-w-[60px] text-center">
                {Math.round(scale * 100)}%
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleZoomIn}
                className="h-8 px-2"
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadSvg}
              className="gap-2"
            >
              <Download className="h-4 w-4" />
              Download SVG
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {/* SVG Display */}
        <div className="overflow-auto border rounded-lg bg-gray-50 dark:bg-gray-900 p-4 max-h-[600px]">
          <div
            style={{
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              transition: 'transform 0.2s ease',
            }}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </div>
      </CardContent>
    </Card>
  );
}

