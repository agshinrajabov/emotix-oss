'use client';

import React from 'react';
import { AlertCircle, CreditCard, X } from 'lucide-react';
import Link from 'next/link';

interface InsufficientCreditsModalProps {
    isOpen: boolean;
    onClose: () => void;
    requiredCredits?: number;
    currentBalance?: number;
    planTier?: 'free' | 'starter' | 'pro';
    dailyLimit?: number;
}

export function InsufficientCreditsModal({
    isOpen,
    onClose,
    requiredCredits,
    currentBalance,
    planTier = 'free',
    dailyLimit = 3,
}: InsufficientCreditsModalProps) {
    if (!isOpen) return null;

    return (
        <div
            style={{
                position: 'fixed',
                inset: 0,
                zIndex: 50,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(0, 0, 0, 0.5)',
                fontFamily: 'Inter, sans-serif',
            }}
            onClick={onClose}
        >
            <div
                style={{
                    backgroundColor: '#fff',
                    borderRadius: 16,
                    padding: 32,
                    maxWidth: 420,
                    width: '90%',
                    boxShadow: '0 20px 40px rgba(0, 0, 0, 0.15)',
                }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Icon */}
                <div
                    style={{
                        width: 56,
                        height: 56,
                        borderRadius: '50%',
                        backgroundColor: '#fef2f2',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 20px',
                    }}
                >
                    <AlertCircle size={28} style={{ color: '#dc2626' }} />
                </div>

                {/* Title */}
                <h2
                    style={{
                        fontSize: 20,
                        fontWeight: 600,
                        color: '#0f1013',
                        textAlign: 'center',
                        margin: '0 0 8px',
                    }}
                >
                    Insufficient Credits
                </h2>

                {/* Description */}
                <p
                    style={{
                        fontSize: 14,
                        color: '#636466',
                        textAlign: 'center',
                        margin: '0 0 24px',
                        lineHeight: 1.5,
                    }}
                >
                    {requiredCredits && currentBalance !== undefined ? (
                        <>
                            This operation requires approximately <strong>{requiredCredits}</strong> credits.
                            You currently have <strong>{Math.floor(currentBalance)}</strong> credits.
                        </>
                    ) : (
                        <>
                            You don't have enough credits to complete this operation.
                            Please purchase more credits to continue.
                        </>
                    )}
                </p>

                {/* Daily credits reminder */}
                {dailyLimit > 0 && (planTier === 'free' || planTier === 'starter') && (
                    <p
                        style={{
                            fontSize: 13,
                            color: '#636466',
                            textAlign: 'center',
                            margin: '0 0 16px',
                            padding: '10px 14px',
                            backgroundColor: '#f0fdf4',
                            borderRadius: 8,
                            border: '1px solid #bbf7d0',
                        }}
                    >
                        Come back tomorrow for <strong>{dailyLimit}</strong> free daily credits
                    </p>
                )}

                {/* Actions */}
                <div style={{ display: 'flex', gap: 12 }}>
                    {planTier === 'free' ? (
                        <Link
                            href="/pricing"
                            style={{
                                flex: 1,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 8,
                                padding: '12px 16px',
                                backgroundColor: 'var(--accent)',
                                border: 'none',
                                borderRadius: 8,
                                fontSize: 14,
                                fontWeight: 500,
                                color: '#fff',
                                textDecoration: 'none',
                            }}
                            onClick={onClose}
                        >
                            Upgrade Plan
                        </Link>
                    ) : (
                        <>
                            <button
                                onClick={onClose}
                                style={{
                                    flex: 1,
                                    padding: '12px 16px',
                                    backgroundColor: '#f8f8f8',
                                    border: '1px solid #e7e7e9',
                                    borderRadius: 8,
                                    fontSize: 14,
                                    cursor: 'pointer',
                                    color: '#636466',
                                }}
                            >
                                Cancel
                            </button>
                            <Link
                                href="/billing"
                                style={{
                                    flex: 1,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 8,
                                    padding: '12px 16px',
                                    backgroundColor: 'var(--accent)',
                                    border: 'none',
                                    borderRadius: 8,
                                    fontSize: 14,
                                    fontWeight: 500,
                                    color: '#fff',
                                    textDecoration: 'none',
                                }}
                                onClick={onClose}
                            >
                                <CreditCard size={16} />
                                Buy Credits
                            </Link>
                        </>
                    )}
                </div>

                {/* Close button */}
                <button
                    onClick={onClose}
                    style={{
                        position: 'absolute',
                        top: 16,
                        right: 16,
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        padding: 4,
                        color: '#939395',
                    }}
                >
                    <X size={20} />
                </button>
            </div>
        </div>
    );
}
