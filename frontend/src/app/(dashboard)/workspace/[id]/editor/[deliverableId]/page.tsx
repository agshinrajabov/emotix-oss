'use client';

import { useParams, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { PageLoader } from '@/components/loading';

// Dynamic import to avoid SSR issues with iframe
const VisualEditor = dynamic(
    () => import('@/components/website-editor/VisualEditor'),
    {
        ssr: false,
        loading: () => <PageLoader label="Loading Visual Editor…" />
    }
);

/**
 * 🎨 Visual Website Editor Page
 * 
 * Route: /workspace/[id]/editor/[deliverableId]
 * 
 * Provides WordPress-like editing experience for deployed landing pages.
 */
export default function EditorPage() {
    const params = useParams();
    const router = useRouter();

    const workspaceId = params?.id as string;
    const deliverableId = params?.deliverableId as string;

    if (!deliverableId) {
        return (
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100vh',
                background: '#0f172a',
                color: '#f8fafc'
            }}>
                <div style={{ textAlign: 'center' }}>
                    <h1 style={{ marginBottom: '16px' }}>Invalid Editor URL</h1>
                    <p style={{ color: '#94a3b8', marginBottom: '24px' }}>
                        No deliverable ID provided
                    </p>
                    <button
                        onClick={() => router.back()}
                        style={{
                            padding: '10px 20px',
                            background: '#3b82f6',
                            color: 'white',
                            border: 'none',
                            borderRadius: '6px',
                            cursor: 'pointer'
                        }}
                    >
                        Go Back
                    </button>
                </div>
            </div>
        );
    }

    const handleClose = () => {
        router.push(`/workspace/${workspaceId}/reports`);
    };

    return (
        <VisualEditor
            deliverableId={deliverableId}
            onClose={handleClose}
        />
    );
}
