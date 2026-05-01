'use client';

import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Wireframe, copySVGToClipboard, downloadWireframeAsSVG, markWireframeAsCopied } from '@/lib/api/wireframes';
import type { WireframePage } from '@/types/wireframe';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { formatDistance } from 'date-fns';
import {
  Copy,
  Download,
  Maximize2,
  Monitor,
  Smartphone,
  Tablet,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { WireframeRenderer } from './WireframeRenderer';
import { WireframePageNav } from './WireframePageNav';

interface WireframeViewerProps {
  wireframe: Wireframe | null;
  isOpen: boolean;
  onClose: () => void;
  /** Optional multi-page wireframe data for structured rendering */
  pages?: WireframePage[];
}

/**
 * WireframeViewer Component
 * Professional viewer for AI-generated wireframes.
 * Supports both legacy SVG content and structured multi-page wireframes.
 * NO MOCK DATA - Displays real wireframes from backend
 */
export function WireframeViewer({ wireframe, isOpen, onClose, pages }: WireframeViewerProps) {
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [activePage, setActivePage] = useState(0);
  const queryClient = useQueryClient();

  const markAsCopiedMutation = useMutation({
    mutationFn: (wireframeId: string) => markWireframeAsCopied(wireframeId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wireframes'] });
    },
    onError: (error: Error) => {
      alert(`❌ Failed to mark as copied: ${error.message}`);
    },
  });

  if (!wireframe) return null;

  const hasMultiplePages = pages && pages.length > 1;
  const hasStructuredPages = pages && pages.length > 0;
  const clampedActive = hasStructuredPages ? Math.min(activePage, pages.length - 1) : 0;
  const currentPage = hasStructuredPages ? pages[clampedActive] : null;

  const handleCopyToClipboard = async () => {
    try {
      await copySVGToClipboard(wireframe.content);
      await markAsCopiedMutation.mutateAsync(wireframe.id);
      alert('✅ SVG copied to clipboard! Paste in Figma.');
    } catch (error) {
      alert('❌ Failed to copy SVG');
    }
  };

  const handleDownload = () => {
    downloadWireframeAsSVG(wireframe);
    alert('✅ Wireframe downloaded!');
  };

  const getDeviceIcon = () => {
    const deviceType = currentPage?.deviceType || wireframe.metadata.deviceType;
    switch (deviceType) {
      case 'mobile':
        return <Smartphone className="h-4 w-4" />;
      case 'tablet':
        return <Tablet className="h-4 w-4" />;
      case 'desktop':
        return <Monitor className="h-4 w-4" />;
    }
  };

  const displayPageName = currentPage?.pageName || wireframe.metadata.pageName;
  const displayDeviceType = currentPage?.deviceType || wireframe.metadata.deviceType;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className={`flex flex-col ${isFullScreen ? 'max-w-[95vw] max-h-[95vh]' : 'max-w-[90vw] max-h-[90vh]'}`}>
        <DialogHeader className="flex-shrink-0">
          <DialogTitle className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span>{displayPageName}</span>
              <Badge variant="outline" className="flex items-center gap-1.5">
                {getDeviceIcon()}
                <span className="capitalize">{displayDeviceType}</span>
              </Badge>
              {!hasStructuredPages && (
                <Badge variant="secondary" className="flex items-center gap-1.5">
                  {wireframe.metadata.dimensions.width} x {wireframe.metadata.dimensions.height}
                </Badge>
              )}
              {hasMultiplePages && (
                <Badge variant="secondary" className="flex items-center gap-1.5">
                  Page {clampedActive + 1} of {pages.length}
                </Badge>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsFullScreen(!isFullScreen)}
            >
              <Maximize2 className="h-4 w-4" />
            </Button>
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4 overflow-hidden flex-1 min-h-0">
          {/* Metadata */}
          <div className="flex items-center justify-between text-sm text-muted-foreground flex-shrink-0">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1.5">
                <span className="font-medium">Created by:</span>
                <span>{wireframe.agent.name}</span>
              </div>
              <Separator orientation="vertical" className="h-4" />
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                <span>{formatDistance(new Date(wireframe.createdAt), new Date(), { addSuffix: true })}</span>
              </div>
              {wireframe.metadata.generationTime && (
                <>
                  <Separator orientation="vertical" className="h-4" />
                  <span>Generated in {(wireframe.metadata.generationTime / 1000).toFixed(2)}s</span>
                </>
              )}
            </div>
            {wireframe.status === 'copied_to_figma' && (
              <Badge variant="default" className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Copied {wireframe.copyCount}x</span>
              </Badge>
            )}
          </div>

          {/* Wireframe Preview */}
          <ScrollArea className="flex-1 border rounded-lg bg-gray-50">
            <div className="flex items-center justify-center p-8 min-h-full">
              <div
                className="bg-white rounded-lg shadow-lg overflow-hidden"
                style={{
                  maxWidth: '100%',
                  maxHeight: '100%',
                }}
              >
                {hasStructuredPages && currentPage ? (
                  <WireframeRenderer
                    deviceType={currentPage.deviceType}
                    components={currentPage.components}
                    annotations={currentPage.annotations}
                    layoutDescription={currentPage.layoutDescription}
                    expanded={isFullScreen}
                  />
                ) : (
                  <div
                    dangerouslySetInnerHTML={{ __html: wireframe.content }}
                    style={{
                      width: '100%',
                      height: '100%',
                    }}
                    className="[&>svg]:max-w-full [&>svg]:max-h-[60vh] [&>svg]:h-auto [&>svg]:w-auto"
                  />
                )}
              </div>
            </div>
          </ScrollArea>

          {/* Multi-page navigation */}
          {hasMultiplePages && (
            <div className="flex-shrink-0 px-2">
              <WireframePageNav
                pages={pages}
                activePage={clampedActive}
                onPageChange={setActivePage}
              />
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between flex-shrink-0">
            <div className="flex flex-wrap gap-2">
              {wireframe.metadata.components.map((component, index) => (
                <Badge key={index} variant="outline">
                  {component}
                </Badge>
              ))}
            </div>
            <div className="flex gap-2">
              <Button onClick={handleDownload} variant="outline">
                <Download className="h-4 w-4 mr-2" />
                Download SVG
              </Button>
              <Button onClick={handleCopyToClipboard}>
                <Copy className="h-4 w-4 mr-2" />
                Copy to Figma
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
