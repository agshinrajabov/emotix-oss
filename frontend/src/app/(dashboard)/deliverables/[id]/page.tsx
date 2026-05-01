'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, FileText } from 'lucide-react';
import { deliverableApi } from '@/lib/api/deliverables';
import { DeliverableViewer } from '@/components/deliverables/DeliverableViewer';
import { MasterDeliverableViewer } from '@/components/deliverables/MasterDeliverableViewer';
import { Deliverable } from '@/types';
import { LoadingScreen, GenericAnimation } from '@/components/loading';

export default function DeliverablePage() {
    const params = useParams();
    const router = useRouter();
    const deliverableId = params.id as string;

    const [deliverable, setDeliverable] = useState<Deliverable | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const fetchDeliverable = async () => {
            try {
                setLoading(true);
                setError(null);
                const data = await deliverableApi.getById(deliverableId);
                setDeliverable(data);
            } catch (err: any) {
                setError(err.response?.data?.error || 'Failed to load deliverable');
            } finally {
                setLoading(false);
            }
        };

        if (deliverableId) {
            fetchDeliverable();
        }
    }, [deliverableId]);

    const handleDeleted = () => {
        router.push('/dashboard');
    };

    // Check if this is a master deliverable
    const isMasterDeliverable = deliverable?.type === 'comprehensive_report' ||
        (deliverable?.content?.data?.type === 'comprehensive_report');

    if (loading) {
        return <LoadingScreen animation={<GenericAnimation />} text="Opening deliverable..." />;
    }

    if (error || !deliverable) {
        return (
            <div style={{
                height: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#f8f9fa',
            }}>
                <div style={{
                    textAlign: 'center',
                    padding: '40px',
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    border: '1px solid #e7e7e9',
                    maxWidth: '400px',
                }}>
                    <FileText size={48} style={{ color: '#e7e7e9', marginBottom: '16px' }} />
                    <h2 style={{
                        fontSize: '18px',
                        fontWeight: 600,
                        color: '#0f1013',
                        marginBottom: '8px'
                    }}>
                        Deliverable Not Found
                    </h2>
                    <p style={{
                        fontSize: '14px',
                        color: '#636466',
                        marginBottom: '24px',
                        lineHeight: 1.5,
                    }}>
                        {error || 'The deliverable you are looking for does not exist or has been deleted.'}
                    </p>
                    <button
                        onClick={() => router.push('/dashboard')}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '10px 20px',
                            backgroundColor: 'var(--accent)',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '8px',
                            fontSize: '14px',
                            fontWeight: 500,
                            cursor: 'pointer',
                        }}
                    >
                        <ArrowLeft size={16} />
                        Back to Dashboard
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div style={{
            minHeight: '100vh',
            backgroundColor: '#f8f9fa',
            padding: '24px',
        }}>
            {/* Header */}
            <div style={{
                maxWidth: '1200px',
                margin: '0 auto 24px',
                display: 'flex',
                alignItems: 'center',
                gap: '16px',
            }}>
                <button
                    onClick={() => router.back()}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '8px 16px',
                        backgroundColor: '#ffffff',
                        border: '1px solid #e7e7e9',
                        borderRadius: '8px',
                        fontSize: '13px',
                        fontWeight: 500,
                        color: '#636466',
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                    }}
                >
                    <ArrowLeft size={16} />
                    Back
                </button>
                <div style={{ flex: 1 }}>
                    <h1 style={{
                        fontSize: '20px',
                        fontWeight: 600,
                        color: '#0f1013',
                        margin: 0,
                    }}>
                        {deliverable.title}
                    </h1>
                    <p style={{
                        fontSize: '13px',
                        color: '#636466',
                        margin: '4px 0 0',
                    }}>
                        {deliverable.type?.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
                    </p>
                </div>
            </div>

            {/* Deliverable Content */}
            <div style={{
                maxWidth: '1200px',
                margin: '0 auto',
            }}>
                {isMasterDeliverable ? (
                    <MasterDeliverableViewer deliverable={deliverable} onDeleted={handleDeleted} />
                ) : (
                    <DeliverableViewer deliverable={deliverable} onDeleted={handleDeleted} />
                )}
            </div>
        </div>
    );
}
