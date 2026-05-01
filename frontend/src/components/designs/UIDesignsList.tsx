'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { UIDesign, getDesignsByWorkspace } from '@/lib/api/designs';
import { UIDesignViewer } from './UIDesignViewer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDistance } from 'date-fns';
import {
  Monitor,
  Smartphone,
  Tablet,
  Moon,
  ChevronRight,
  Image,
  Figma,
} from 'lucide-react';
import { InlineSpinner } from '@/components/loading';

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
};

// Style colors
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

interface UIDesignsListProps {
  workspaceId: string;
}

/**
 * UIDesignsList Component
 * Displays all UI designs for a workspace in a gallery view
 */
export function UIDesignsList({ workspaceId }: UIDesignsListProps) {
  const [selectedDesign, setSelectedDesign] = useState<UIDesign | null>(null);

  const { data: designs = [], isLoading } = useQuery({
    queryKey: ['designs', 'workspace', workspaceId],
    queryFn: () => getDesignsByWorkspace(workspaceId),
  });

  const getDeviceIcon = (deviceType: string) => {
    switch (deviceType) {
      case 'mobile':
        return <Smartphone className="h-4 w-4" />;
      case 'tablet':
        return <Tablet className="h-4 w-4" />;
      case 'desktop':
        return <Monitor className="h-4 w-4" />;
      default:
        return <Monitor className="h-4 w-4" />;
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <InlineSpinner size="lg" />
      </div>
    );
  }

  if (designs.length === 0) {
    return (
      <div 
        className="flex flex-col items-center justify-center py-16 px-4 rounded-lg"
        style={{ backgroundColor: COLORS.surfaceLv1 }}
      >
        <div 
          className="w-16 h-16 rounded-full flex items-center justify-center mb-4"
          style={{ backgroundColor: COLORS.blueLight }}
        >
          <Image className="h-8 w-8" style={{ color: COLORS.bluePrimary }} />
        </div>
        <h3 
          style={{ 
            fontSize: '18px', 
            fontWeight: 600, 
            color: COLORS.textPrimary,
            marginBottom: '8px',
          }}
        >
          No UI Designs Yet
        </h3>
        <p 
          style={{ 
            fontSize: '14px', 
            color: COLORS.textSecondary,
            textAlign: 'center',
            maxWidth: '400px',
          }}
        >
          When AI agents create high-fidelity UI designs, they&apos;ll appear here. 
          Ask an agent to &quot;design a login screen&quot; or &quot;create a dashboard UI&quot;.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {designs.map((design) => {
          const styleColor = STYLE_COLORS[design.style] || STYLE_COLORS.minimal;
          
          return (
            <div
              key={design.id}
              onClick={() => setSelectedDesign(design)}
              className="rounded-xl overflow-hidden cursor-pointer transition-all hover:shadow-lg hover:-translate-y-1"
              style={{
                backgroundColor: COLORS.surfacePure,
                border: `1px solid ${COLORS.strokeSecondary}`,
              }}
            >
              {/* Preview */}
              <div 
                className="relative aspect-[4/3] overflow-hidden"
                style={{ 
                  backgroundColor: design.darkMode ? '#1a1a1a' : COLORS.surfaceLv1,
                }}
              >
                <div
                  dangerouslySetInnerHTML={{ __html: design.content }}
                  className="absolute inset-0 flex items-center justify-center p-4 [&>svg]:max-w-full [&>svg]:max-h-full [&>svg]:w-auto [&>svg]:h-auto"
                  style={{ transform: 'scale(0.5)', transformOrigin: 'center' }}
                />
                
                {/* Overlay on hover */}
                <div className="absolute inset-0 bg-black/0 hover:bg-black/10 transition-colors flex items-center justify-center">
                  <div className="opacity-0 hover:opacity-100 transition-opacity">
                    <Button 
                      size="sm"
                      style={{ backgroundColor: COLORS.bluePrimary }}
                    >
                      View Design
                      <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  </div>
                </div>
                
                {/* Device badge */}
                <div className="absolute top-3 left-3">
                  <Badge 
                    variant="secondary" 
                    className="flex items-center gap-1 bg-white/90 backdrop-blur-sm"
                  >
                    {getDeviceIcon(design.deviceType)}
                    <span className="capitalize">{design.deviceType}</span>
                  </Badge>
                </div>
                
                {/* Dark mode badge */}
                {design.darkMode && (
                  <div className="absolute top-3 right-3">
                    <Badge variant="secondary" className="bg-gray-900 text-white">
                      <Moon className="h-3 w-3 mr-1" />
                      Dark
                    </Badge>
                  </div>
                )}
              </div>
              
              {/* Info */}
              <div className="p-4">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h3 
                    style={{ 
                      fontSize: '15px', 
                      fontWeight: 600, 
                      color: COLORS.textPrimary,
                      lineHeight: 1.3,
                    }}
                  >
                    {design.screenName}
                  </h3>
                  <Badge 
                    style={{ 
                      backgroundColor: styleColor.bg, 
                      color: styleColor.text,
                      fontSize: '11px',
                      flexShrink: 0,
                    }}
                  >
                    {design.style}
                  </Badge>
                </div>
                
                <div 
                  className="flex items-center gap-2 text-xs mb-3"
                  style={{ color: COLORS.textTertiary }}
                >
                  <span>{design.agent.name}</span>
                  <span>•</span>
                  <span>{formatDistance(new Date(design.createdAt), new Date(), { addSuffix: true })}</span>
                </div>
                
                <div className="flex items-center justify-between">
                  <div className="flex flex-wrap gap-1">
                    {design.metadata.components.slice(0, 2).map((comp, i) => (
                      <Badge key={i} variant="outline" className="text-xs">
                        {comp}
                      </Badge>
                    ))}
                    {design.metadata.components.length > 2 && (
                      <Badge variant="outline" className="text-xs">
                        +{design.metadata.components.length - 2}
                      </Badge>
                    )}
                  </div>
                  
                  {design.status === 'copied_to_figma' && (
                    <div 
                      className="flex items-center gap-1 text-xs"
                      style={{ color: '#10b981' }}
                    >
                      <Figma className="h-3 w-3" />
                      <span>{design.copyCount}×</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Viewer Modal */}
      <UIDesignViewer
        design={selectedDesign}
        isOpen={!!selectedDesign}
        onClose={() => setSelectedDesign(null)}
      />
    </>
  );
}

