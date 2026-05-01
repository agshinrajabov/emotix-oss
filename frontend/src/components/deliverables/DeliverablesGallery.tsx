'use client';

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Deliverable, DeliverableType } from '@/types';
import { deliverableApi } from '@/lib/api/deliverables';
import { getProjectPackages } from '@/lib/api/deliveryPackages';
import { useAuthStore } from '@/lib/store/authStore';
import { DeliverableViewer } from './DeliverableViewer';
import { MasterDeliverableViewer } from './MasterDeliverableViewer';
import {
  FileText,
  Users,
  BarChart,
  Map,
  GitBranch,
  Box,
  Image as ImageIcon,
  Table as TableIcon,
  Package,
} from 'lucide-react';
import { InlineSpinner } from '@/components/loading';

interface DeliverablesGalleryProps {
  taskId?: string;
  agentId?: string;
  projectId?: string; // ✅ New prop
  masterOnly?: boolean;
}

export function DeliverablesGallery({ taskId, agentId, projectId, masterOnly = false }: DeliverablesGalleryProps) {
  const router = useRouter();
  const { token } = useAuthStore();
  const [selectedDeliverable, setSelectedDeliverable] = useState<Deliverable | null>(null);

  const { data: deliverables, isLoading } = useQuery({
    queryKey: ['deliverables-unified', taskId || agentId || projectId, masterOnly],
    queryFn: async () => {
      let items: Deliverable[] = [];

      // 1. Fetch standard deliverables
      if (taskId) items = await deliverableApi.getByTaskId(taskId);
      else if (agentId) items = await deliverableApi.getByAgentId(agentId);
      else if (projectId) items = await deliverableApi.getByProjectId(projectId);

      // 2. Fetch Delivery Packages (Master Reports) if projectId is available
      if (projectId && token) {
        try {
          const packages = await getProjectPackages(projectId, token);

          // Map packages to Deliverable interface for unified rendering
          const mappedPackages: Deliverable[] = packages.map(pkg => ({
            id: pkg.id,
            type: 'comprehensive_report' as DeliverableType,
            title: pkg.title || 'Master Project Brief',
            description: pkg.executiveSummary || 'Comprehensive report aggregating all project research and findings.',
            isMaster: true,
            isFeatured: true,
            createdAt: pkg.createdAt,
            updatedAt: pkg?.updatedAt || pkg.createdAt,
            taskId: pkg.taskId || '',
            generatedBy: 'system',
            viewCount: 0,
            downloadCount: 0,
            content: {
              data: pkg,
              formats: { html: 'available', pdf: 'available' },
              metadata: { dataSource: 'hybrid', generatedBy: 'MasterDeliverableService' }
            },
            display: {
              previewable: true,
              downloadable: true,
              exportFormats: ['pdf', 'html', 'json']
            },
            // Special flag to handle navigation
            _isDeliveryPackage: true
          } as any));

          items = [...mappedPackages, ...items];
        } catch (err) {
          console.error('Failed to fetch delivery packages:', err);
        }
      }

      return items;
    },
    enabled: !!taskId || !!agentId || !!projectId,
    staleTime: 0, // Always consider data stale
    refetchOnMount: 'always', // Force refetch when component mounts
  });

  // ✅ Filter to show only master deliverables if requested
  // Also deduplicate items with same title and type (keeping the latest/first one) to avoid showing 'context' duplicates
  const filteredDeliverables = useMemo(() => {
    let result = deliverables || [];

    // Filter by masterOnly - only show project-level delivery packages, not task-level reports
    if (masterOnly) {
      result = result.filter((d: any) => d._isDeliveryPackage === true);
    }

    // Deduplicate by Title + Type
    const seen = new Set();
    result = result.filter(d => {
      const key = `${d.title.trim()}|${d.type}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    return result;
  }, [deliverables, masterOnly]);

  const getTypeIcon = (type: DeliverableType) => {
    const iconProps = { size: 20, strokeWidth: 2 };

    switch (type) {
      case 'user_interview':
      case 'survey_results':
      case 'persona':
        return <Users {...iconProps} />;
      case 'competitor_analysis':
      case 'analytics_report':
      case 'chart':
      case 'metrics_dashboard':
        return <BarChart {...iconProps} />;
      case 'journey_map':
      case 'site_map':
        return <Map {...iconProps} />;
      case 'user_flow':
      case 'information_architecture':
        return <GitBranch {...iconProps} />;
      case 'wireframe':
      case 'prototype':
      case 'mockup':
        return <ImageIcon {...iconProps} />;
      case 'data_table':
        return <TableIcon {...iconProps} />;
      case 'mind_map':
        return <Box {...iconProps} />;
      default:
        return <FileText {...iconProps} />;
    }
  };

  const getTypeColor = (type: DeliverableType): string => {
    if (type.includes('interview') || type.includes('survey') || type.includes('research')) {
      return '#10b981';
    }
    if (type.includes('map') || type.includes('flow') || type.includes('wireframe')) {
      return '#6172f3';
    }
    if (type.includes('analytics') || type.includes('data') || type.includes('chart')) {
      return '#f59e0b';
    }
    if (type.includes('persona')) {
      return '#8b5cf6';
    }
    return '#6b7280';
  };

  const getTypeColorDim = (type: DeliverableType): string => {
    if (type.includes('interview') || type.includes('survey') || type.includes('research')) {
      return 'rgba(16, 185, 129, 0.08)';
    }
    if (type.includes('map') || type.includes('flow') || type.includes('wireframe')) {
      return 'rgba(97, 114, 243, 0.08)';
    }
    if (type.includes('analytics') || type.includes('data') || type.includes('chart')) {
      return 'rgba(245, 158, 11, 0.08)';
    }
    if (type.includes('persona')) {
      return 'rgba(139, 92, 246, 0.08)';
    }
    return 'rgba(107, 114, 128, 0.08)';
  };

  if (isLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '300px' }}>
        <InlineSpinner size="md" />
      </div>
    );
  }

  if (!filteredDeliverables || filteredDeliverables.length === 0) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '300px',
          padding: '40px',
          textAlign: 'center',
        }}
      >
        <div style={{
          width: 64,
          height: 64,
          borderRadius: '50%',
          backgroundColor: 'var(--accent-dim)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 16,
        }}>
          <Package size={28} style={{ color: 'var(--accent)' }} />
        </div>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)', margin: '0 0 6px 0' }}>
          No Deliverables Yet
        </h3>
        <p style={{ fontSize: 14, color: 'var(--stone)', margin: 0 }}>
          Deliverables will appear here once agents use research or design tools.
        </p>
      </div>
    );
  }

  // If a deliverable is selected, show full viewer
  if (selectedDeliverable) {
    return (
      <div style={{ height: '70vh', display: 'flex', flexDirection: 'column' }}>
        <button
          onClick={() => setSelectedDeliverable(null)}
          style={{
            alignSelf: 'flex-start',
            padding: '8px 16px',
            marginBottom: '16px',
            borderRadius: '6px',
            border: '1px solid var(--whisper)',
            backgroundColor: 'var(--paper)',
            color: 'var(--ink)',
            fontSize: '13px',
            fontWeight: 500,
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = 'var(--accent-bg)';
            e.currentTarget.style.borderColor = 'var(--accent)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'var(--paper)';
            e.currentTarget.style.borderColor = 'var(--whisper)';
          }}
        >
          ← Back to Gallery
        </button>
        <div style={{ flex: 1, border: '1px solid var(--whisper)', borderRadius: 'var(--radius-lg)', overflow: 'hidden', minHeight: 0 }}>
          {/* ✅ Use MasterDeliverableViewer for comprehensive reports */}
          {selectedDeliverable.isMaster ? (
            <MasterDeliverableViewer deliverable={selectedDeliverable} />
          ) : (
            <DeliverableViewer deliverable={selectedDeliverable} />
          )}
        </div>
      </div>
    );
  }

  // Gallery view
  return (
    <div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: '16px',
        }}
      >
        {filteredDeliverables.map((deliverable) => (
          <div
            key={deliverable.id}
            onClick={() => {
              if ((deliverable as any)._isDeliveryPackage) {
                // Navigate to full research report page
                router.push(`/research/${deliverable.id}`);
              } else {
                setSelectedDeliverable(deliverable);
              }
            }}
            style={{
              padding: 16,
              backgroundColor: 'var(--paper)',
              border: '1px solid var(--whisper)',
              borderRadius: 'var(--radius-lg)',
              boxShadow: 'var(--shadow-sm)',
              cursor: 'pointer',
              transition: 'all 0.2s',
              display: 'flex',
              flexDirection: 'column',
              minWidth: 280,
              height: 240,
              overflow: 'hidden',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--accent)';
              e.currentTarget.style.boxShadow = 'var(--shadow-md)';
              e.currentTarget.style.transform = 'translateY(-2px)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--whisper)';
              e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
              e.currentTarget.style.transform = 'translateY(0)';
            }}
          >
            <div style={{ flex: 1 }}>
              {/* Icon */}
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '10px',
                  backgroundColor: getTypeColorDim(deliverable.type),
                  color: getTypeColor(deliverable.type),
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '12px',
                }}
              >
                {getTypeIcon(deliverable.type)}
              </div>

              {/* Title & Type */}
              <h3
                style={{
                  fontSize: 15,
                  fontWeight: 600,
                  color: 'var(--ink)',
                  margin: '0 0 4px 0',
                  lineHeight: 1.4,
                }}
              >
                {deliverable.title}
              </h3>
              <p
                style={{
                  fontSize: 12,
                  color: 'var(--stone)',
                  margin: '0 0 12px 0',
                }}
              >
                {deliverable.type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
              </p>

              {/* Description */}
              {deliverable.description && (
                <p
                  style={{
                    fontSize: 13,
                    color: 'var(--text-tertiary)',
                    margin: '0 0 12px 0',
                    lineHeight: 1.5,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {/* Clean markdown formatting from description */}
                  {deliverable.description
                    .replace(/\*\*/g, '') // Remove bold markers
                    .replace(/\*/g, '') // Remove italic markers
                    .replace(/#{1,6}\s/g, '') // Remove heading markers
                    .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1') // Remove links but keep text
                    .replace(/`/g, '') // Remove code markers
                    .replace(/\n+/g, ' ') // Replace newlines with spaces
                    .trim()}
                </p>
              )}
            </div>

            {/* Metadata Footer */}
            <div
              style={{
                display: 'flex',
                gap: '12px',
                paddingTop: '12px',
                borderTop: '1px solid var(--whisper)',
                fontSize: 11,
                color: 'var(--text-tertiary)',
              }}
            >
              {deliverable.content.metadata.dataSource && (
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      backgroundColor: deliverable.content.metadata.dataSource === 'real' ? 'var(--success)' : 'var(--accent)',
                    }}
                  />
                  {deliverable.content.metadata.dataSource === 'real' ? 'Real' : 'AI'}
                </span>
              )}
              {deliverable.viewCount > 0 && <span>{deliverable.viewCount} views</span>}
              <span>{deliverable.display.exportFormats.length} formats</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

