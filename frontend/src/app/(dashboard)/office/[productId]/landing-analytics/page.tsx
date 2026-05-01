'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { AnalyticsDashboard } from '@/components/analytics/AnalyticsDashboard';
import { digitalOfficeApi } from '@/lib/api/digitalOffice';
import { apiClient } from '@/lib/api/client';

export default function LandingAnalyticsPage() {
  const params = useParams();
  const router = useRouter();
  const productId = params.productId as string;

  // Check chatMode and redirect
  const { data: officeData } = useQuery({
    queryKey: ['digital-office', productId],
    queryFn: () => digitalOfficeApi.getOffice(productId),
    enabled: !!productId,
  });

  useEffect(() => {
    if (officeData?.project?.chatMode) {
      router.push(`/chat/${productId}`);
    }
  }, [officeData, router, productId]);

  // Fetch deployment for this project
  const { data: deployment, isLoading } = useQuery({
    queryKey: ['project-deployment', productId],
    queryFn: async () => {
      const res = await apiClient.get(`/api/projects/${productId}/deployment`);
      return res.data;
    },
    enabled: !!productId,
    retry: false,
  });

  const deploymentId = deployment?.id;
  const hasAnalytics = deployment?.analyticsEnabled;

  if (isLoading) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--stone)' }}>
        Loading...
      </div>
    );
  }

  return (
    <div>
      {/* Action Bar */}
      <div
        style={{
          background: 'var(--paper)',
          borderBottom: '1px solid var(--whisper)',
          padding: '16px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: 16,
        }}
      >
        <button
          onClick={() => router.push(`/office/${productId}`)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            padding: '6px 10px',
            background: 'transparent',
            border: '1px solid var(--whisper)',
            borderRadius: 6,
            cursor: 'pointer',
            fontSize: 13,
            color: 'var(--stone)',
          }}
        >
          <ArrowLeft size={14} />
          Back
        </button>
        <div>
          <h1 style={{ fontSize: 18, fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
            Landing Page Analytics
          </h1>
          <p style={{ fontSize: 12, color: 'var(--stone)', margin: '4px 0 0 0' }}>
            Visitor tracking and conversion metrics
          </p>
        </div>
      </div>

      {/* Content */}
      <div style={{ padding: 24 }}>
        {!hasAnalytics || !deploymentId ? (
          <div
            style={{
              padding: 40,
              textAlign: 'center',
              background: 'var(--paper)',
              border: '1px solid var(--whisper)',
              borderRadius: 12,
            }}
          >
            <p style={{ fontSize: 14, color: 'var(--stone)', margin: 0 }}>
              No landing page deployed with analytics enabled.
              Deploy a landing page to start tracking visitors.
            </p>
          </div>
        ) : (
          <AnalyticsDashboard deploymentId={deploymentId} />
        )}
      </div>
    </div>
  );
}
