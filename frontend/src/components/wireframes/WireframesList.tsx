'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getProjectWireframes, Wireframe } from '@/lib/api/wireframes';
import { WireframeViewer } from './WireframeViewer';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { formatDistance } from 'date-fns';
import {
  FileImage,
  Monitor,
  Smartphone,
  Tablet,
  Eye,
  Download,
  Copy,
} from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { downloadWireframeAsSVG, copySVGToClipboard } from '@/lib/api/wireframes';

interface WireframesListProps {
  projectId: string;
}

/**
 * WireframesList Component
 * Displays all wireframes for a project in a grid
 * NO MOCK DATA - Fetches real AI-generated wireframes
 */
export function WireframesList({ projectId }: WireframesListProps) {
  const [selectedWireframe, setSelectedWireframe] = useState<Wireframe | null>(null);
  const [isViewerOpen, setIsViewerOpen] = useState(false);

  const { data: wireframes, isLoading, error } = useQuery({
    queryKey: ['wireframes', 'project', projectId],
    queryFn: async () => {
      console.log('🔍 Fetching wireframes for project:', projectId);
      try {
        const result = await getProjectWireframes(projectId);
        console.log('✅ Wireframes fetched:', result);
        return result;
      } catch (err) {
        console.error('❌ Wireframes fetch error:', err);
        throw err;
      }
    },
    refetchOnWindowFocus: false,
    retry: false,
  });

  const handleView = (wireframe: Wireframe) => {
    setSelectedWireframe(wireframe);
    setIsViewerOpen(true);
  };

  const handleQuickCopy = async (wireframe: Wireframe, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await copySVGToClipboard(wireframe.content);
      alert('✅ SVG copied to clipboard!');
    } catch (error) {
      alert('❌ Failed to copy SVG');
    }
  };

  const handleQuickDownload = (wireframe: Wireframe, e: React.MouseEvent) => {
    e.stopPropagation();
    downloadWireframeAsSVG(wireframe);
    alert('✅ Wireframe downloaded!');
  };

  const getDeviceIcon = (deviceType: 'mobile' | 'desktop' | 'tablet') => {
    switch (deviceType) {
      case 'mobile':
        return <Smartphone className="h-3.5 w-3.5" />;
      case 'tablet':
        return <Tablet className="h-3.5 w-3.5" />;
      case 'desktop':
        return <Monitor className="h-3.5 w-3.5" />;
    }
  };

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <Card key={i} className="h-64">
            <CardContent className="flex items-center justify-center h-full">
              <InlineSpinner size="lg" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <FileImage className="h-12 w-12 mx-auto mb-3 text-destructive opacity-50" />
        <p className="font-semibold text-destructive">Failed to load wireframes</p>
        <p className="text-sm mt-2 text-muted-foreground">
          {error instanceof Error ? error.message : 'Unknown error'}
        </p>
        <Button 
          variant="outline" 
          className="mt-4"
          onClick={() => window.location.reload()}
        >
          Retry
        </Button>
      </div>
    );
  }

  if (!wireframes || wireframes.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <FileImage className="h-12 w-12 mx-auto mb-3 opacity-50" />
        <p>No wireframes yet</p>
        <p className="text-sm mt-1">AI agents will create wireframes when needed</p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {wireframes.map((wireframe) => (
          <div
            key={wireframe.id}
            className="group border rounded-lg overflow-hidden hover:shadow-lg transition-all cursor-pointer bg-card"
            onClick={() => handleView(wireframe)}
          >
            {/* Preview */}
            <div className="relative bg-gray-50 h-48 flex items-center justify-center p-4 overflow-hidden">
              <div
                className="w-full h-full flex items-center justify-center"
                style={{
                  transform: 'scale(0.25)',
                  transformOrigin: 'center center',
                }}
              >
                <div
                  dangerouslySetInnerHTML={{ __html: wireframe.content }}
                  className="[&>svg]:max-w-full [&>svg]:max-h-full [&>svg]:w-auto [&>svg]:h-auto"
                />
              </div>
              {/* Hover overlay */}
              <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleView(wireframe);
                  }}
                >
                  <Eye className="h-4 w-4 mr-1.5" />
                  View
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={(e) => handleQuickCopy(wireframe, e)}
                >
                  <Copy className="h-4 w-4 mr-1.5" />
                  Copy
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={(e) => handleQuickDownload(wireframe, e)}
                >
                  <Download className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Info */}
            <div className="p-4">
              <div className="flex items-start justify-between mb-2">
                <h3 className="font-semibold line-clamp-1">{wireframe.metadata.pageName}</h3>
                <Badge variant="outline" className="flex items-center gap-1 ml-2">
                  {getDeviceIcon(wireframe.metadata.deviceType)}
                  <span className="text-xs">{wireframe.metadata.deviceType}</span>
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground space-y-1">
                <div className="flex items-center justify-between">
                  <span>By {wireframe.agent.name}</span>
                  <span>{wireframe.metadata.dimensions.width}×{wireframe.metadata.dimensions.height}</span>
                </div>
                <div>
                  {formatDistance(new Date(wireframe.createdAt), new Date(), { addSuffix: true })}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <WireframeViewer
        wireframe={selectedWireframe}
        isOpen={isViewerOpen}
        onClose={() => {
          setIsViewerOpen(false);
          setSelectedWireframe(null);
        }}
      />
    </>
  );
}

