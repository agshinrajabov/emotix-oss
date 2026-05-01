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
import { 
  UIDesign, 
  copySVGToClipboard, 
  downloadDesignAsSVG, 
  downloadDesignAsPNG,
  markDesignAsCopied 
} from '@/lib/api/designs';
import { DeviceFrame } from './DeviceFrame';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { formatDistance } from 'date-fns';
import {
  Download,
  Maximize2,
  Minimize2,
  Monitor,
  Smartphone,
  Tablet,
  CheckCircle2,
  Clock,
  Palette,
  Moon,
  Image,
  FileImage,
  Figma,
  Frame,
  Square,
} from 'lucide-react';

// Design System Colors
const COLORS = {
  surfacePure: '#ffffff',
  surfaceLv1: '#f8f8f8',
  textPrimary: '#0f1013',
  textSecondary: '#636466',
  textTertiary: '#939395',
  strokeSecondary: '#e7e7e9',
  bluePrimary: '#6172f3',
  blueLight: '#e0eaff',
  success: '#10b981',
};

// Style colors for badges
const STYLE_COLORS: Record<string, { bg: string; text: string }> = {
  minimal: { bg: '#f5f5f5', text: '#333333' },
  bold: { bg: '#FF3366', text: '#ffffff' },
  playful: { bg: '#7C3AED', text: '#ffffff' },
  corporate: { bg: '#1E40AF', text: '#ffffff' },
  luxury: { bg: '#B8860B', text: '#ffffff' },
  startup: { bg: '#8B5CF6', text: '#ffffff' },
  healthcare: { bg: '#0D9488', text: '#ffffff' },
  fintech: { bg: '#0EA5E9', text: '#ffffff' },
  ecommerce: { bg: '#F97316', text: '#ffffff' },
  saas: { bg: '#6366F1', text: '#ffffff' },
};

interface UIDesignViewerProps {
  design: UIDesign | null;
  isOpen: boolean;
  onClose: () => void;
}

/**
 * UIDesignViewer Component
 * Professional viewer for AI-generated high-fidelity UI designs
 * Features: Full-screen view, Copy to Figma, Download SVG/PNG
 */
export function UIDesignViewer({ design, isOpen, onClose }: UIDesignViewerProps) {
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const [showDeviceFrame, setShowDeviceFrame] = useState(true); // Show device frame by default
  const queryClient = useQueryClient();

  const markAsCopiedMutation = useMutation({
    mutationFn: (designId: string) => markDesignAsCopied(designId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['designs'] });
    },
  });

  if (!design) return null;

  const handleCopyToClipboard = async () => {
    try {
      await copySVGToClipboard(design.content);
      await markAsCopiedMutation.mutateAsync(design.id);
      // Show success toast or notification
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  };

  const handleDownloadSVG = () => {
    downloadDesignAsSVG(design);
    setShowDownloadMenu(false);
  };

  const handleDownloadPNG = async () => {
    try {
      await downloadDesignAsPNG(design);
      setShowDownloadMenu(false);
    } catch (error) {
      console.error('Failed to download PNG:', error);
    }
  };

  const getDeviceIcon = () => {
    switch (design.deviceType) {
      case 'mobile':
        return <Smartphone className="h-4 w-4" />;
      case 'tablet':
        return <Tablet className="h-4 w-4" />;
      case 'desktop':
        return <Monitor className="h-4 w-4" />;
    }
  };

  const styleColor = STYLE_COLORS[design.style] || STYLE_COLORS.minimal;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent 
        className={`flex flex-col ${isFullScreen ? 'max-w-[98vw] max-h-[98vh]' : 'max-w-6xl max-h-[90vh]'}`}
        style={{ fontFamily: 'Inter, sans-serif' }}
      >
        <DialogHeader className="flex-shrink-0">
          <DialogTitle className="flex items-center justify-between">
            <div className="flex items-center gap-3 flex-wrap">
              {/* Screen Name */}
              <span style={{ fontWeight: 600, fontSize: '18px', color: COLORS.textPrimary }}>
                {design.screenName}
              </span>
              
              {/* Style Badge */}
              <Badge 
                style={{ 
                  backgroundColor: styleColor.bg, 
                  color: styleColor.text,
                  fontWeight: 500,
                }}
              >
                <Palette className="h-3 w-3 mr-1" />
                {design.style}
              </Badge>
              
              {/* Device Badge */}
              <Badge variant="outline" className="flex items-center gap-1.5">
                {getDeviceIcon()}
                <span className="capitalize">{design.deviceType}</span>
              </Badge>
              
              {/* Dimensions */}
              <Badge variant="secondary">
                {design.metadata.dimensions.width} × {design.metadata.dimensions.height}
              </Badge>
              
              {/* Dark Mode Indicator */}
              {design.darkMode && (
                <Badge variant="outline" className="flex items-center gap-1">
                  <Moon className="h-3 w-3" />
                  Dark
                </Badge>
              )}
            </div>
            
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsFullScreen(!isFullScreen)}
              title={isFullScreen ? 'Exit full screen' : 'Full screen'}
            >
              {isFullScreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </Button>
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4 overflow-hidden flex-1 min-h-0">
          {/* Metadata Row */}
          <div className="flex items-center justify-between text-sm flex-shrink-0 flex-wrap gap-2">
            <div className="flex items-center gap-4 flex-wrap" style={{ color: COLORS.textSecondary }}>
              <div className="flex items-center gap-1.5">
                <span style={{ fontWeight: 500 }}>Created by:</span>
                <span style={{ color: COLORS.textPrimary }}>{design.agent.name}</span>
                <Badge variant="outline" className="text-xs">{design.agent.role}</Badge>
              </div>
              
              <Separator orientation="vertical" className="h-4" />
              
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                <span>{formatDistance(new Date(design.createdAt), new Date(), { addSuffix: true })}</span>
              </div>
              
              {design.metadata.generationTime && (
                <>
                  <Separator orientation="vertical" className="h-4" />
                  <span>Generated in {(design.metadata.generationTime / 1000).toFixed(2)}s</span>
                </>
              )}
              
              {design.task && (
                <>
                  <Separator orientation="vertical" className="h-4" />
                  <span>Task: {design.task.title}</span>
                </>
              )}
            </div>
            
            {design.status === 'copied_to_figma' && (
              <Badge 
                style={{ 
                  backgroundColor: COLORS.success, 
                  color: '#ffffff',
                }}
                className="flex items-center gap-1.5"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Copied to Figma {design.copyCount}×</span>
              </Badge>
            )}
          </div>

          {/* View Mode Toggle */}
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-sm" style={{ color: COLORS.textSecondary }}>Preview:</span>
            <div className="flex bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => setShowDeviceFrame(true)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm transition-colors ${
                  showDeviceFrame 
                    ? 'bg-white shadow text-gray-900' 
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Frame className="h-3.5 w-3.5" />
                Device
              </button>
              <button
                onClick={() => setShowDeviceFrame(false)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm transition-colors ${
                  !showDeviceFrame 
                    ? 'bg-white shadow text-gray-900' 
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Square className="h-3.5 w-3.5" />
                Raw SVG
              </button>
            </div>
            <span className="text-xs ml-2" style={{ color: COLORS.textTertiary }}>
              {showDeviceFrame ? '(Copy to Figma copies raw SVG)' : '(Actual design without frame)'}
            </span>
          </div>

          {/* SVG Preview with Device Frame */}
          <ScrollArea 
            className="flex-1 rounded-lg overflow-hidden"
            style={{ 
              backgroundColor: design.darkMode ? '#1a1a1a' : COLORS.surfaceLv1,
              border: `1px solid ${COLORS.strokeSecondary}`,
            }}
          >
            <div className="flex items-center justify-center p-8 min-h-full">
              {showDeviceFrame ? (
                /* Device Frame Preview */
                <DeviceFrame deviceType={design.deviceType} darkMode={design.darkMode}>
                  <div
                    dangerouslySetInnerHTML={{ __html: design.content }}
                    className="w-full h-full [&>svg]:w-full [&>svg]:h-full [&>svg]:object-cover"
                  />
                </DeviceFrame>
              ) : (
                /* Raw SVG Preview */
                <div
                  className="rounded-lg shadow-2xl overflow-hidden"
                  style={{
                    backgroundColor: design.darkMode ? '#0a0a0a' : COLORS.surfacePure,
                    maxWidth: '100%',
                  }}
                >
                  <div
                    dangerouslySetInnerHTML={{ __html: design.content }}
                    style={{
                      width: '100%',
                      height: '100%',
                    }}
                    className="[&>svg]:max-w-full [&>svg]:max-h-[65vh] [&>svg]:h-auto [&>svg]:w-auto"
                  />
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Components & Actions Row */}
          <div className="flex items-center justify-between flex-shrink-0 gap-4 flex-wrap">
            {/* Component Tags */}
            <div className="flex flex-wrap gap-2 flex-1">
              {design.metadata.components.slice(0, 6).map((component, index) => (
                <Badge 
                  key={index} 
                  variant="outline"
                  style={{ fontSize: '12px' }}
                >
                  {component}
                </Badge>
              ))}
              {design.metadata.components.length > 6 && (
                <Badge variant="secondary">
                  +{design.metadata.components.length - 6} more
                </Badge>
              )}
            </div>
            
            {/* Action Buttons */}
            <div className="flex gap-2 flex-shrink-0">
              {/* Download Dropdown */}
              <div className="relative">
                <Button 
                  variant="outline"
                  onClick={() => setShowDownloadMenu(!showDownloadMenu)}
                >
                  <Download className="h-4 w-4 mr-2" />
                  Download
                </Button>
                
                {showDownloadMenu && (
                  <div 
                    className="absolute right-0 bottom-full mb-2 bg-white rounded-lg shadow-lg border p-1 z-50"
                    style={{ minWidth: '160px' }}
                  >
                    <button
                      onClick={handleDownloadSVG}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-100 rounded"
                    >
                      <FileImage className="h-4 w-4" />
                      Download SVG
                    </button>
                    <button
                      onClick={handleDownloadPNG}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-100 rounded"
                    >
                      <Image className="h-4 w-4" />
                      Download PNG (2x)
                    </button>
                  </div>
                )}
              </div>
              
              {/* Copy to Figma Button */}
              <Button 
                onClick={handleCopyToClipboard}
                style={{ 
                  backgroundColor: COLORS.bluePrimary,
                  color: '#ffffff',
                }}
                className="hover:opacity-90"
              >
                <Figma className="h-4 w-4 mr-2" />
                Copy to Figma
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

