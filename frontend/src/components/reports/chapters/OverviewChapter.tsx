'use client';

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { FileText, AlertTriangle, LayoutDashboard } from 'lucide-react';
import { TaskDeliveryPackage } from '@/types/deliveryPackage';
import { DeploymentBanner } from '@/components/reports/DeploymentBanner';
import { cleanAgentThinking } from './utils';

interface OverviewChapterProps {
  pkg: TaskDeliveryPackage;
}

export function OverviewChapter({ pkg }: OverviewChapterProps) {
  const deploymentUrl = pkg.deploymentUrl || (pkg.task as any)?.project?.websiteUrl || null;
  const projectName = pkg.title || pkg.task?.title || '';
  const hasContent = !!(pkg.executiveSummary || deploymentUrl);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Deployment Banner */}
      {deploymentUrl && (() => {
        const landingPageArtifact = pkg.artifacts?.find(a =>
          a.type?.toLowerCase() === 'landing_page' ||
          a.type?.toLowerCase() === 'website'
        );
        const workspaceId = (pkg.task as any)?.project?.workspaceId ||
          (pkg.task as any)?.project?.workspace?.id ||
          (pkg as any).workspaceId;

        const projectId = pkg.projectId || (pkg.task as any)?.project?.id;

        return (
          <DeploymentBanner
            deploymentUrl={deploymentUrl}
            subdomain={pkg.deploymentSubdomain}
            status={pkg.deploymentStatus as 'live' | 'building' | 'failed' || 'live'}
            deliverableId={landingPageArtifact?.id}
            workspaceId={workspaceId}
            projectId={projectId}
          />
        );
      })()}

      {/* Failed Subtask Banner (EC-003) */}
      {pkg.metadata?.failedSubtasks && Array.isArray(pkg.metadata.failedSubtasks) && pkg.metadata.failedSubtasks.length > 0 && (
        <section style={{
          backgroundColor: 'rgba(239, 68, 68, 0.06)',
          border: '1px solid rgba(239, 68, 68, 0.2)',
          borderRadius: '12px',
          padding: '16px 20px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <AlertTriangle size={18} style={{ color: 'var(--warning)' }} />
            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: 'var(--ink)' }}>
              Partial Delivery
            </h3>
            <span style={{ fontSize: '12px', color: 'var(--stone)' }}>
              {pkg.metadata.failedSubtasks.length} item{pkg.metadata.failedSubtasks.length > 1 ? 's' : ''} could not be completed
            </span>
          </div>
          {pkg.metadata.failedSubtasks.map((failed: any, idx: number) => (
            <div key={idx} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '8px 12px', backgroundColor: 'var(--paper)', borderRadius: '8px',
              marginBottom: idx < pkg.metadata!.failedSubtasks.length - 1 ? '6px' : '0',
              border: '1px solid var(--whisper)',
            }}>
              <div>
                <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--ink)' }}>
                  {failed.type || failed.title || 'Unknown deliverable'}
                </span>
                {failed.reason && (
                  <span style={{ fontSize: '12px', color: 'var(--stone)', marginLeft: '8px' }}>
                    — {failed.reason}
                  </span>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Executive Summary */}
      {pkg.executiveSummary && (
        <section style={{
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--whisper)',
          borderRadius: '12px',
          overflow: 'hidden',
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--whisper)',
            backgroundColor: 'var(--paper)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <FileText size={16} style={{ color: 'var(--accent)' }} />
              <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
                Summary
              </h2>
            </div>
          </div>
          <div style={{ padding: '20px' }}>
            <div style={{ color: 'var(--stone)', fontSize: '14px', lineHeight: 1.7 }}>
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  p: ({ children }) => <p style={{ marginBottom: '12px' }}>{children}</p>,
                  strong: ({ children }) => <strong style={{ color: 'var(--ink)', fontWeight: 500 }}>{children}</strong>,
                  ul: ({ children }) => <ul style={{ marginLeft: '20px', marginBottom: '12px' }}>{children}</ul>,
                  li: ({ children }) => <li style={{ marginBottom: '4px' }}>{children}</li>,
                }}
              >
                {cleanAgentThinking(pkg.executiveSummary || '')}
              </ReactMarkdown>
            </div>
          </div>
        </section>
      )}

      {/* Empty State */}
      {!hasContent && (
        <section style={{
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--whisper)',
          borderRadius: '12px',
          padding: '40px 24px',
          textAlign: 'center',
        }}>
          <LayoutDashboard size={32} style={{ color: 'var(--stone)', opacity: 0.5, marginBottom: '16px' }} />
          <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)', margin: '0 0 8px 0' }}>
            No overview content yet
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--stone)', lineHeight: 1.6, maxWidth: '420px', margin: '0 auto 16px' }}>
            This tab shows your executive summary, deployment status, and methodology overview.
            {projectName
              ? ` For "${projectName}", this content has not been generated yet.`
              : ' No summary or deployment information is available for this deliverable.'}
          </p>
          <p style={{ fontSize: '12px', color: 'var(--stone)', opacity: 0.7, margin: 0 }}>
            Upgrade to a comprehensive package to include executive overviews and deployment tracking.
          </p>
        </section>
      )}

      {/* Metadata Bar */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '16px',
        fontSize: '13px',
        color: 'var(--stone)',
      }}>
        {pkg.deliveredBy && (
          <span>
            by <strong style={{ color: 'var(--ink)', fontWeight: 500 }}>{pkg.deliveredBy.name}</strong>
            {pkg.deliveredBy.role && ` (${pkg.deliveredBy.role})`}
          </span>
        )}
        {pkg.createdAt && (
          <span>
            {new Date(pkg.createdAt).toLocaleDateString('en-US', {
              day: 'numeric', month: 'long', year: 'numeric'
            })}
          </span>
        )}
        {pkg.status && (
          <span style={{
            padding: '2px 8px',
            backgroundColor: pkg.status === 'completed' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.15)',
            color: pkg.status === 'completed' ? 'var(--success)' : 'var(--warning)',
            borderRadius: '10px',
            fontSize: '11px',
            fontWeight: 500,
            textTransform: 'capitalize',
          }}>
            {pkg.status}
          </span>
        )}
      </div>
    </div>
  );
}
