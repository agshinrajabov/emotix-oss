/**
 * DeploymentBanner Component
 * 
 * Shows a prominent banner for deployed websites with:
 * - Live iframe preview of the deployed site
 * - QR code for mobile access
 * - Animated status indicator
 * - Visit button
 * - 🎨 Edit Website button (visual editor)
 */

import React, { useState } from 'react';
import { Globe, ExternalLink, Smartphone, Monitor, CheckCircle, Pencil } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store/authStore';
import { SubdomainEditModal } from './SubdomainEditModal';

interface DeploymentBannerProps {
    deploymentUrl: string;
    subdomain?: string;
    status?: 'live' | 'building' | 'failed';
    deliverableId?: string;  // 🎨 For visual editor navigation
    workspaceId?: string;    // 🎨 For editor route
    projectId?: string;      // For subdomain change
}

// Simple QR Code generator using Google Charts API (no dependencies needed)
const QRCode: React.FC<{ url: string; size?: number }> = ({ url, size = 80 }) => {
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(url)}&bgcolor=ffffff&color=059669`;

    return (
        <img
            src={qrUrl}
            alt="QR Code"
            width={size}
            height={size}
            style={{ borderRadius: '8px', border: '2px solid white' }}
        />
    );
};

export const DeploymentBanner: React.FC<DeploymentBannerProps> = ({
    deploymentUrl: initialDeploymentUrl,
    subdomain,
    status = 'live',
    deliverableId,
    workspaceId,
    projectId,
}) => {
    const router = useRouter();
    const { token } = useAuthStore();
    const [previewLoaded, setPreviewLoaded] = useState(false);
    const [showSubdomainModal, setShowSubdomainModal] = useState(false);
    const [deploymentUrl, setDeploymentUrl] = useState(initialDeploymentUrl);
    const showPreview = true; // Always show preview for now

    const displayUrl = deploymentUrl.replace(/^https?:\/\//, '');
    const currentSubdomain = subdomain || displayUrl.split('.')[0] || '';
    const canChangeSubdomain = !!projectId && !!token; // Hide on public/unauthenticated views

    // 🎨 Navigate to visual editor
    const handleEditWebsite = () => {
        if (deliverableId && workspaceId) {
            router.push(`/workspace/${workspaceId}/editor/${deliverableId}`);
        }
    };

    return (
        <div style={{
            background: 'linear-gradient(135deg, var(--success) 0%, #059669 50%, #047857 100%)',
            borderRadius: '16px',
            overflow: 'hidden',
            boxShadow: '0 10px 40px -10px rgba(16, 185, 129, 0.4)',
        }}>
            {/* Header */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px',
                borderBottom: '1px solid rgba(255,255,255,0.15)',
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '50%',
                        backgroundColor: 'rgba(255,255,255,0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        animation: status === 'live' ? 'pulse 2s infinite' : undefined,
                    }}>
                        <Globe size={24} color="white" />
                    </div>
                    <div>
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            color: 'white',
                            fontSize: '12px',
                            fontWeight: 600,
                            textTransform: 'uppercase',
                            letterSpacing: '0.1em',
                            opacity: 0.9,
                        }}>
                            <span style={{
                                width: '8px',
                                height: '8px',
                                borderRadius: '50%',
                                backgroundColor: status === 'live' ? 'var(--success)' : 'var(--warning)',
                                boxShadow: status === 'live' ? '0 0 8px rgba(16, 185, 129, 0.6)' : undefined,
                            }} />
                            {status === 'live' ? 'Your Website is Live!' : 'Building...'}
                        </div>
                        <div style={{
                            color: 'white',
                            fontSize: '18px',
                            fontWeight: 700,
                            marginTop: '4px',
                        }}>
                            {displayUrl}
                        </div>
                    </div>
                </div>

                {/* Action Buttons */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {/* Change Domain Button */}
                    {canChangeSubdomain && (
                        <button
                            onClick={() => setShowSubdomainModal(true)}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '10px 18px',
                                backgroundColor: 'rgba(255,255,255,0.15)',
                                color: 'white',
                                border: '2px solid rgba(255,255,255,0.3)',
                                borderRadius: '25px',
                                fontSize: '14px',
                                fontWeight: 600,
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                            }}
                            onMouseOver={(e) => {
                                e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.25)';
                                e.currentTarget.style.transform = 'scale(1.05)';
                            }}
                            onMouseOut={(e) => {
                                e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.15)';
                                e.currentTarget.style.transform = 'scale(1)';
                            }}
                        >
                            <Globe size={16} />
                            <span>Change Domain</span>
                        </button>
                    )}

                    {/* 🎨 Edit Website Button */}
                    {deliverableId && workspaceId && (
                        <button
                            onClick={handleEditWebsite}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '10px 18px',
                                backgroundColor: 'rgba(255,255,255,0.15)',
                                color: 'white',
                                border: '2px solid rgba(255,255,255,0.3)',
                                borderRadius: '25px',
                                fontSize: '14px',
                                fontWeight: 600,
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                            }}
                            onMouseOver={(e) => {
                                e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.25)';
                                e.currentTarget.style.transform = 'scale(1.05)';
                            }}
                            onMouseOut={(e) => {
                                e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.15)';
                                e.currentTarget.style.transform = 'scale(1)';
                            }}
                        >
                            <Pencil size={16} />
                            <span>Edit Website</span>
                        </button>
                    )}

                    {/* Visit Button */}
                    <a
                        href={deploymentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '10px 20px',
                            backgroundColor: 'white',
                            color: 'var(--success)',
                            borderRadius: '25px',
                            fontSize: '14px',
                            fontWeight: 600,
                            textDecoration: 'none',
                            transition: 'all 0.2s',
                            boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                        }}
                        onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.05)'}
                        onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1)'}
                    >
                        <span>Visit Live Site</span>
                        <ExternalLink size={16} />
                    </a>
                </div>
            </div>

            {/* Preview & QR Section */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr auto',
                gap: '20px',
                padding: '20px',
                backgroundColor: 'rgba(0,0,0,0.1)',
            }}>

                {/* Live Preview */}
                <div style={{
                    backgroundColor: 'var(--paper)',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.05)',
                }}>
                    {/* Browser Chrome */}
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '8px 12px',
                        backgroundColor: 'var(--whisper)',
                        borderBottom: '1px solid var(--stone)',
                    }}>
                        <div style={{ display: 'flex', gap: '6px' }}>
                            <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'var(--error)' }} />
                            <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'var(--warning)' }} />
                            <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'var(--accent)' }} />
                        </div>
                        <div style={{
                            flex: 1,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '4px 10px',
                            backgroundColor: 'white',
                            borderRadius: '6px',
                            fontSize: '11px',
                            color: 'var(--stone)',
                        }}>
                            <Monitor size={12} />
                            {displayUrl}
                        </div>
                    </div>

                    {/* Iframe Preview */}
                    <div style={{ position: 'relative', height: '180px', backgroundColor: 'white' }}>
                        {!previewLoaded && (
                            <div style={{
                                position: 'absolute',
                                inset: 0,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: 'var(--paper)',
                            }}>
                                <InlineSpinner size="lg" />
                            </div>
                        )}
                        {showPreview && (
                            <iframe
                                src={deploymentUrl}
                                title="Site Preview"
                                onLoad={() => setPreviewLoaded(true)}
                                style={{
                                    width: '100%',
                                    height: '100%',
                                    border: 'none',
                                    pointerEvents: 'none',
                                    opacity: previewLoaded ? 1 : 0,
                                    transition: 'opacity 0.3s',
                                }}
                                sandbox="allow-scripts"
                            />
                        )}
                    </div>
                </div>

                {/* QR Code & Mobile Access */}
                <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '12px',
                    padding: '16px',
                    backgroundColor: 'rgba(255,255,255,0.1)',
                    borderRadius: '12px',
                    minWidth: '130px',
                }}>
                    <div style={{
                        padding: '10px',
                        backgroundColor: 'white',
                        borderRadius: '12px',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                    }}>
                        <QRCode url={deploymentUrl} size={90} />
                    </div>
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        color: 'white',
                        fontSize: '11px',
                        fontWeight: 500,
                        opacity: 0.9,
                    }}>
                        <Smartphone size={14} />
                        Scan to Visit
                    </div>
                </div>
            </div>

            {/* Footer Stats */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '24px',
                padding: '12px 20px',
                backgroundColor: 'rgba(0,0,0,0.15)',
                borderTop: '1px solid rgba(255,255,255,0.1)',
            }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: 'white',
                    fontSize: '12px',
                    opacity: 0.9,
                }}>
                    <CheckCircle size={14} />
                    SSL Secured
                </div>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: 'white',
                    fontSize: '12px',
                    opacity: 0.9,
                }}>
                    <Globe size={14} />
                    Globally Distributed
                </div>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: 'white',
                    fontSize: '12px',
                    opacity: 0.9,
                }}>
                    <Monitor size={14} />
                    Hosted on Cloudflare
                </div>
            </div>

            {/* Animations */}
            <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.7; }
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>

            {/* Subdomain Edit Modal */}
            {canChangeSubdomain && projectId && (
                <SubdomainEditModal
                    projectId={projectId}
                    currentSubdomain={currentSubdomain}
                    isOpen={showSubdomainModal}
                    onClose={() => setShowSubdomainModal(false)}
                    onSuccess={(newUrl) => {
                        setDeploymentUrl(newUrl);
                        setPreviewLoaded(false);
                    }}
                />
            )}
        </div>
    );
};

export default DeploymentBanner;
