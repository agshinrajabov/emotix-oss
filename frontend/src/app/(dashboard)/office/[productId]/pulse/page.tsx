'use client';

import React, { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { digitalOfficeApi } from '@/lib/api/digitalOffice';
import { ArrowLeft } from 'lucide-react';
import { PulseDashboard } from '@/components/pulse';

export default function PulsePage() {
    const params = useParams();
    const router = useRouter();
    const projectId = params.productId as string;

    // Check chatMode and redirect
    const { data: officeData } = useQuery({
        queryKey: ['digital-office', projectId],
        queryFn: () => digitalOfficeApi.getOffice(projectId),
        enabled: !!projectId,
    });

    useEffect(() => {
        if (officeData?.project?.chatMode) {
            router.push(`/chat/${projectId}`);
        }
    }, [officeData, router, projectId]);

    return (
        <div style={{ minHeight: '100vh', background: 'var(--paper)' }}>
            {/* Navigation */}
            <div style={{
                padding: '16px 24px',
                borderBottom: '1px solid var(--whisper)',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
            }}>
                <button
                    onClick={() => router.back()}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '6px 12px',
                        border: '1px solid var(--whisper)',
                        borderRadius: 6,
                        background: 'var(--paper)',
                        color: 'var(--stone)',
                        fontSize: 13,
                        cursor: 'pointer',
                    }}
                >
                    <ArrowLeft style={{ width: 14, height: 14 }} />
                    Back
                </button>
            </div>

            {/* Dashboard */}
            <PulseDashboard projectId={projectId} />
        </div>
    );
}
