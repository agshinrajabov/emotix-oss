'use client';

import React, { useState } from 'react';
import { AlertTriangle, X, CreditCard } from 'lucide-react';
import Link from 'next/link';
import { useCreditStore } from '@/lib/store/creditStore';

interface LowCreditBannerProps {
    threshold?: number;
}

export function LowCreditBanner({ threshold = 50 }: LowCreditBannerProps) {
    const [dismissed, setDismissed] = useState(false);
    const balance = useCreditStore((s) => s.balance);
    const isCriticalBalance = useCreditStore((s) => s.isCriticalBalance);

    // Don't show if dismissed, loading, or has enough credits
    if (dismissed || !balance || balance.total >= threshold) {
        return null;
    }

    const isCritical = isCriticalBalance;

    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 24px',
                backgroundColor: isCritical ? '#fef2f2' : '#fffbeb',
                borderBottom: `1px solid ${isCritical ? '#fecaca' : '#fde68a'}`,
                fontFamily: 'Inter, sans-serif',
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <AlertTriangle
                    size={18}
                    style={{ color: isCritical ? '#dc2626' : '#d97706' }}
                />
                <span style={{ fontSize: 14, color: isCritical ? '#dc2626' : '#92400e' }}>
                    {isCritical ? (
                        <>
                            <strong>Critical:</strong> You have only {Math.floor(balance.total)} credits left.
                            Some operations may fail.
                        </>
                    ) : (
                        <>
                            <strong>Low balance:</strong> You have {Math.floor(balance.total)} credits remaining.
                        </>
                    )}
                </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Link
                    href="/billing?action=topup"
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '6px 14px',
                        backgroundColor: isCritical ? '#dc2626' : '#d97706',
                        color: '#fff',
                        borderRadius: 6,
                        fontSize: 13,
                        fontWeight: 500,
                        textDecoration: 'none',
                    }}
                >
                    <CreditCard size={14} />
                    Buy Credits
                </Link>
                <button
                    onClick={() => setDismissed(true)}
                    style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        padding: 4,
                        color: isCritical ? '#dc2626' : '#d97706',
                    }}
                >
                    <X size={16} />
                </button>
            </div>
        </div>
    );
}
