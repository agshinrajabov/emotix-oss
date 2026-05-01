import React, { useState } from 'react';
import { ExternalLink, QrCode, X, Globe, Pencil } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';

interface LiveDeploymentBannerProps {
    url: string;
    deliverableId?: string; // 🎨 For visual editor navigation
    workspaceId?: string;   // 🎨 For editor route
}

export function LiveDeploymentBanner({ url, deliverableId, workspaceId }: LiveDeploymentBannerProps) {
    const router = useRouter();
    const [showQr, setShowQr] = useState(false);
    const [dismissed, setDismissed] = useState(false);

    // Auto-prepend https if missing
    const fullUrl = url.startsWith('http') ? url : `https://${url}`;

    // Navigate to visual editor
    const handleEditWebsite = () => {
        if (deliverableId && workspaceId) {
            router.push(`/workspace/${workspaceId}/editor/${deliverableId}`);
        }
    };

    if (dismissed || !url) return null;

    return (
        <div style={{
            background: 'linear-gradient(90deg, #10b981 0%, #059669 100%)',
            color: 'white',
            padding: '12px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            position: 'relative',
            zIndex: 50,
            borderBottom: '1px solid rgba(255,255,255,0.1)',
            fontFamily: 'Inter, sans-serif'
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: 'rgba(255,255,255,0.2)',
                    padding: '4px 10px',
                    borderRadius: '20px',
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.5px'
                }}>
                    <span style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        background: '#ffffff',
                        boxShadow: '0 0 10px rgba(255,255,255,0.8)'
                    }} />
                    LIVE PREVIEW
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Globe size={16} style={{ opacity: 0.9 }} />
                    <a
                        href={fullUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                            color: 'white',
                            fontWeight: 500,
                            fontSize: '14px',
                            textDecoration: 'none',
                            borderBottom: '1px solid rgba(255,255,255,0.4)',
                            paddingBottom: '0px'
                        }}
                    >
                        {fullUrl.replace(/^https?:\/\//, '')}
                    </a>
                    <ExternalLink size={12} style={{ opacity: 0.7 }} />
                </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                {/* 🎨 Edit Website Button */}
                {deliverableId && workspaceId && (
                    <button
                        onClick={handleEditWebsite}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            background: 'rgba(255,255,255,0.15)',
                            border: '1px solid rgba(255,255,255,0.3)',
                            borderRadius: '6px',
                            padding: '6px 12px',
                            color: 'white',
                            fontSize: '13px',
                            fontWeight: 500,
                            cursor: 'pointer',
                            transition: 'all 0.2s'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.25)'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.15)'}
                    >
                        <Pencil size={14} />
                        Edit Website
                    </button>
                )}

                <div style={{ position: 'relative' }}>
                    <button
                        onClick={() => setShowQr(!showQr)}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            background: showQr ? 'white' : 'rgba(255,255,255,0.15)',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '6px 12px',
                            color: showQr ? '#059669' : 'white',
                            fontSize: '13px',
                            fontWeight: 500,
                            cursor: 'pointer',
                            transition: 'all 0.2s'
                        }}
                    >
                        <QrCode size={16} />
                        {showQr ? 'Hide QR' : 'Show QR Code'}
                    </button>

                    <AnimatePresence>
                        {showQr && (
                            <motion.div
                                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                style={{
                                    position: 'absolute',
                                    top: '100%',
                                    right: 0,
                                    marginTop: '12px',
                                    background: 'white',
                                    padding: '24px',
                                    borderRadius: '16px',
                                    boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15), 0 10px 10px -5px rgba(0,0,0,0.1)',
                                    zIndex: 100,
                                    width: '260px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    border: '1px solid #e7e7e9'
                                }}
                            >
                                <img
                                    src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(fullUrl)}&color=059669`}
                                    alt="QR Code"
                                    style={{ width: '180px', height: '180px', borderRadius: '4px' }}
                                />
                                <div style={{ marginTop: '16px', textAlign: 'center' }}>
                                    <p style={{ margin: '0', fontSize: '14px', color: '#0f1013', fontWeight: 600 }}>Scan to view on mobile</p>
                                    <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#6b7280' }}>Point your camera at the code</p>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                <button
                    onClick={() => setDismissed(true)}
                    style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.7)', cursor: 'pointer', padding: '4px', borderRadius: '50%' }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                >
                    <X size={18} />
                </button>
            </div>
        </div>
    );
}
