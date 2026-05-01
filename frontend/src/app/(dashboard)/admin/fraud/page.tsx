'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';
import { Shield, AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';

interface SecurityAudit {
    id: string;
    event: string;
    reason: string;
    ip: string;
    email: string | null;
    userAgent: string | null;
    details: any;
    createdAt: string;
}

interface AuditResponse {
    data: SecurityAudit[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
}

export default function FraudDetectionPage() {
    const [page, setPage] = useState(1);

    const { data, isLoading, isError } = useQuery<AuditResponse>({
        queryKey: ['security-audits', page],
        queryFn: async () => {
            const response = await apiClient.get<AuditResponse>(`/superadmin/security-audits?page=${page}&limit=20`);
            return response.data;
        },
    });

    const getReasonColor = (reason: string) => {
        switch (reason) {
            case 'honeypot': return '#dc2626'; // Red
            case 'pow_failed': return '#d97706'; // Orange
            case 'too_fast': return '#2563eb'; // Blue
            default: return '#636466'; // Gray
        }
    };

    const getReasonLabel = (reason: string) => {
        switch (reason) {
            case 'honeypot': return 'Honeypot Trap';
            case 'pow_failed': return 'Proof of Work Failed';
            case 'too_fast': return 'Submission Too Fast';
            case 'invalid_challenge': return 'Invalid Challenge';
            default: return reason;
        }
    };

    if (isLoading) {
        return (
            <div style={{ padding: '40px', textAlign: 'center', backgroundColor: '#f8f8f8', minHeight: '100vh' }}>
                <p>Loading security logs...</p>
            </div>
        );
    }

    if (isError) {
        return (
            <div style={{ padding: '40px', textAlign: 'center', backgroundColor: '#f8f8f8', minHeight: '100vh', color: '#dc2626' }}>
                <AlertTriangle style={{ margin: '0 auto 10px', display: 'block' }} />
                <p>Failed to load security logs. You may not have permission to view this page.</p>
            </div>
        );
    }

    return (
        <div style={{
            padding: '32px 40px',
            backgroundColor: '#f8f8f8',
            minHeight: '100vh',
            fontFamily: 'Inter, sans-serif'
        }}>
            {/* Header */}
            <div style={{ marginBottom: '32px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                    <div style={{
                        width: '40px',
                        height: '40px',
                        backgroundColor: '#e0eaff',
                        borderRadius: '8px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#2563eb'
                    }}>
                        <Shield size={20} />
                    </div>
                    <h1 style={{ fontSize: '24px', fontWeight: 600, color: '#0f1013', margin: 0 }}>
                        Fraud Detection & Security Audits
                    </h1>
                </div>
                <p style={{ color: '#636466', fontSize: '14px', margin: 0, paddingLeft: '52px' }}>
                    Monitor blocked bot attempts and suspicious activities in real-time.
                </p>
            </div>

            {/* Stats Cards (Placeholders using real total count) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px', marginBottom: '32px' }}>
                <div style={{ padding: '20px', backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e7e7e9' }}>
                    <p style={{ fontSize: '13px', color: '#636466', marginBottom: '8px' }}>Total Blocked Attempts</p>
                    <p style={{ fontSize: '24px', fontWeight: 600, color: '#0f1013', margin: 0 }}>{data?.pagination.total || 0}</p>
                </div>
                {/* We could add more specific stats here if backend provided aggregations */}
            </div>

            {/* Logs Table */}
            <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '12px',
                border: '1px solid #e7e7e9',
                overflow: 'hidden'
            }}>
                <div style={{
                    padding: '16px 24px',
                    borderBottom: '1px solid #e7e7e9',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                }}>
                    <h2 style={{ fontSize: '16px', fontWeight: 600, margin: 0 }}>Security Logs</h2>
                    <div style={{ display: 'flex', gap: '12px' }}>
                        {/* Future: Add filters here */}
                    </div>
                </div>

                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                        <thead>
                            <tr style={{ backgroundColor: '#f9fafb', borderBottom: '1px solid #e7e7e9', textAlign: 'left' }}>
                                <th style={{ padding: '12px 24px', color: '#636466', fontWeight: 500 }}>Time</th>
                                <th style={{ padding: '12px 24px', color: '#636466', fontWeight: 500 }}>Event</th>
                                <th style={{ padding: '12px 24px', color: '#636466', fontWeight: 500 }}>Reason</th>
                                <th style={{ padding: '12px 24px', color: '#636466', fontWeight: 500 }}>Target Email</th>
                                <th style={{ padding: '12px 24px', color: '#636466', fontWeight: 500 }}>IP Address</th>
                                <th style={{ padding: '12px 24px', color: '#636466', fontWeight: 500 }}>Details</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data?.data.map((audit) => (
                                <tr key={audit.id} style={{ borderBottom: '1px solid #e7e7e9' }}>
                                    <td style={{ padding: '16px 24px', color: '#636466' }}>
                                        {format(new Date(audit.createdAt), 'MMM d, HH:mm:ss')}
                                    </td>
                                    <td style={{ padding: '16px 24px', fontWeight: 500 }}>
                                        {audit.event}
                                    </td>
                                    <td style={{ padding: '16px 24px' }}>
                                        <span style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            padding: '4px 10px',
                                            borderRadius: '100px',
                                            fontSize: '12px',
                                            fontWeight: 500,
                                            backgroundColor: `${getReasonColor(audit.reason || '')}15`,
                                            color: getReasonColor(audit.reason || '')
                                        }}>
                                            {getReasonLabel(audit.reason || 'Unknown')}
                                        </span>
                                    </td>
                                    <td style={{ padding: '16px 24px', color: '#0f1013' }}>
                                        {audit.email || '-'}
                                    </td>
                                    <td style={{ padding: '16px 24px', fontFamily: 'monospace', color: '#636466' }}>
                                        {audit.ip || '-'}
                                    </td>
                                    <td style={{ padding: '16px 24px', color: '#636466', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {JSON.stringify(audit.details)}
                                    </td>
                                </tr>
                            ))}
                            {(!data?.data || data.data.length === 0) && (
                                <tr>
                                    <td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: '#636466' }}>
                                        No security events found.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <div style={{
                    padding: '16px 24px',
                    borderTop: '1px solid #e7e7e9',
                    display: 'flex',
                    justifyContent: 'flex-end',
                    gap: '12px'
                }}>
                    <button
                        onClick={() => setPage(p => Math.max(1, p - 1))}
                        disabled={page === 1}
                        style={{
                            padding: '8px 16px',
                            borderRadius: '6px',
                            border: '1px solid #e7e7e9',
                            backgroundColor: '#ffffff',
                            cursor: page === 1 ? 'not-allowed' : 'pointer',
                            color: page === 1 ? '#9ca3af' : '#0f1013'
                        }}
                    >
                        Previous
                    </button>
                    <button
                        onClick={() => setPage(p => p + 1)}
                        disabled={!data || page >= data.pagination.totalPages}
                        style={{
                            padding: '8px 16px',
                            borderRadius: '6px',
                            border: '1px solid #e7e7e9',
                            backgroundColor: '#ffffff',
                            cursor: (!data || page >= data.pagination.totalPages) ? 'not-allowed' : 'pointer',
                            color: (!data || page >= data.pagination.totalPages) ? '#9ca3af' : '#0f1013'
                        }}
                    >
                        Next
                    </button>
                </div>
            </div>
        </div>
    );
}
