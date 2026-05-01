'use client';

import { format } from 'date-fns';
import { FileText, Eye, Download, Clock, CheckCircle2 } from 'lucide-react';
import type { TaskDeliveryPackage, PackageSummary } from '@/types/deliveryPackage';

/**
 * Strip markdown formatting for plain text display
 */
const stripMarkdown = (text: string): string => {
  if (!text) return '';
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/#{1,6}\s*/g, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/^[-*+]\s+/gm, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\n{2,}/g, ' ')
    .replace(/\n/g, ' ')
    .trim();
};

const ARTIFACT_TYPE_COLORS: Record<string, { bg: string; text: string }> = {
  wireframe: { bg: '#dbeafe', text: '#1e40af' },
  ui_design: { bg: '#e0e7ff', text: '#3730a3' },
  erd: { bg: '#fef3c7', text: '#92400e' },
  flowchart: { bg: '#d1fae5', text: '#065f46' },
  competitor_analysis: { bg: '#fce7f3', text: '#9d174d' },
  survey: { bg: '#cffafe', text: '#155e75' },
  user_interview: { bg: '#f3e8ff', text: '#6b21a8' },
  web_research: { bg: '#dbeafe', text: '#1e40af' },
  slide_deck: { bg: '#fef3c7', text: '#92400e' },
};

const getTypeLabel = (type: string): string => {
  const labels: Record<string, string> = {
    wireframe: 'Wireframe', ui_design: 'UI Design', erd: 'ERD',
    flowchart: 'Flowchart', competitor_analysis: 'Competitor',
    user_interview: 'Interview', survey: 'Survey', web_research: 'Research',
    slide_deck: 'Slides', professional_document: 'Document',
    user_flow: 'User Flow', persona: 'Persona',
  };
  return labels[type] || type.replace(/_/g, ' ');
};

interface PackageCardProps {
  package: TaskDeliveryPackage | PackageSummary;
  onClick: () => void;
}

export function PackageCard({ package: pkg, onClick }: PackageCardProps) {
  const statusColors = {
    draft: 'bg-gray-100 text-gray-700',
    in_progress: 'bg-blue-100 text-blue-700',
    completed: 'bg-green-100 text-green-700',
    reviewed: 'bg-purple-100 text-purple-700',
  };

  const statusIcons = {
    draft: Clock,
    in_progress: Clock,
    completed: CheckCircle2,
    reviewed: CheckCircle2,
  };

  const StatusIcon = statusIcons[pkg.status];

  // Get artifact type counts - either from summary or from full package
  const artifactTypeCounts: Record<string, number> =
    'artifactTypeCounts' in pkg
      ? (pkg as PackageSummary).artifactTypeCounts || {}
      : ('artifacts' in pkg && pkg.artifacts)
        ? pkg.artifacts.reduce((acc: Record<string, number>, a: any) => {
            acc[a.type] = (acc[a.type] || 0) + 1;
            return acc;
          }, {})
        : {};

  const totalArtifacts = Object.values(artifactTypeCounts).reduce((a, b) => a + b, 0);

  // Agent info
  const agentName = 'agentName' in pkg ? pkg.agentName :
    'deliveredBy' in pkg ? (pkg as TaskDeliveryPackage).deliveredBy?.name : undefined;
  const agentRole = 'agentRole' in pkg ? pkg.agentRole :
    'deliveredBy' in pkg ? (pkg as TaskDeliveryPackage).deliveredBy?.role : undefined;

  return (
    <div
      onClick={onClick}
      className="button-hover button-card"
      style={{
        position: 'relative',
        backgroundColor: 'var(--paper)',
        borderRadius: '12px',
        border: '1px solid var(--whisper)',
        cursor: 'pointer',
        padding: '24px',
        transition: 'all 0.2s ease'
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '16px' }}>
        <div style={{ flex: 1 }}>
          <h3 style={{
            fontSize: '16px',
            fontWeight: 600,
            color: 'var(--ink)',
            marginBottom: '4px'
          }}>
            {pkg.title}
          </h3>
          {/* Agent attribution */}
          {agentName && (
            <p style={{ fontSize: '12px', color: 'var(--stone)' }}>
              by {agentName}{agentRole ? ` · ${agentRole}` : ''}
            </p>
          )}
        </div>
        <div className={`px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1 ${statusColors[pkg.status]}`}>
          <StatusIcon className="h-3 w-3" />
          {pkg.status.replace('_', ' ')}
        </div>
      </div>

      {/* Executive Summary Preview */}
      <p style={{
        fontSize: '13px',
        color: 'var(--stone)',
        lineHeight: '1.5',
        marginBottom: '16px',
        display: '-webkit-box',
        WebkitLineClamp: 2,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden'
      }}>
        {stripMarkdown(pkg.executiveSummary || '')}
      </p>

      {/* Artifact Type Chips */}
      {Object.keys(artifactTypeCounts).length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px' }}>
          {Object.entries(artifactTypeCounts).slice(0, 4).map(([type, count]) => {
            const colors = ARTIFACT_TYPE_COLORS[type] || { bg: '#f1f1f3', text: 'var(--stone)' };
            return (
              <span
                key={type}
                style={{
                  padding: '3px 8px',
                  backgroundColor: colors.bg,
                  color: colors.text,
                  borderRadius: '10px',
                  fontSize: '11px',
                  fontWeight: 500,
                }}
              >
                {getTypeLabel(type)}{count > 1 ? ` ×${count}` : ''}
              </span>
            );
          })}
          {Object.keys(artifactTypeCounts).length > 4 && (
            <span style={{
              padding: '3px 8px',
              backgroundColor: '#f1f1f3',
              color: 'var(--stone)',
              borderRadius: '10px',
              fontSize: '11px',
              fontWeight: 500,
            }}>
              +{Object.keys(artifactTypeCounts).length - 4} more
            </span>
          )}
        </div>
      )}

      {/* Stats Row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <FileText style={{ width: '16px', height: '16px', color: 'var(--stone)' }} />
          <span style={{ fontSize: '13px', color: 'var(--stone)' }}>
            {totalArtifacts} artifact{totalArtifacts !== 1 ? 's' : ''}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Eye style={{ width: '16px', height: '16px', color: 'var(--stone)' }} />
          <span style={{ fontSize: '13px', color: 'var(--stone)' }}>{pkg.viewCount} views</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Download style={{ width: '16px', height: '16px', color: 'var(--stone)' }} />
          <span style={{ fontSize: '13px', color: 'var(--stone)' }}>{pkg.downloadCount} downloads</span>
        </div>
      </div>

      {/* Footer */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: '16px',
        borderTop: '1px solid var(--whisper)'
      }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {pkg.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              style={{
                padding: '4px 8px',
                backgroundColor: '#f8f8f8',
                color: 'var(--stone)',
                borderRadius: '4px',
                fontSize: '11px',
                fontWeight: 500
              }}
            >
              {tag}
            </span>
          ))}
          {pkg.tags.length > 3 && (
            <span style={{
              padding: '4px 8px',
              backgroundColor: '#f8f8f8',
              color: 'var(--stone)',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: 500
            }}>
              +{pkg.tags.length - 3}
            </span>
          )}
        </div>
        <span style={{ fontSize: '12px', color: 'var(--stone)' }}>
          {format(new Date(pkg.createdAt), 'MMM d, yyyy')}
        </span>
      </div>
    </div>
  );
}
