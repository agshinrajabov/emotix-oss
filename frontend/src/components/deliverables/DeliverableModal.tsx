'use client';

import React, { useEffect, useCallback } from 'react';
import { X, Download, Copy, Maximize2 } from 'lucide-react';
import { Deliverable } from '@/types';
import { DeliverableViewer } from './DeliverableViewer';
import { toast } from 'sonner';
import { deliverableApi } from '@/lib/api/deliverables';

interface DeliverableModalProps {
    deliverable: Deliverable;
    onClose: () => void;
}

/**
 * Full-screen modal for viewing deliverables
 * - Shows DeliverableViewer in large format
 * - Export buttons (PDF, etc.)
 * - Copy for Figma for visual types
 * - Close on Escape or overlay click
 */
export function DeliverableModal({ deliverable, onClose }: DeliverableModalProps) {
    // Close on Escape key
    const handleKeyDown = useCallback((e: KeyboardEvent) => {
        if (e.key === 'Escape') {
            onClose();
        }
    }, [onClose]);

    useEffect(() => {
        document.addEventListener('keydown', handleKeyDown);
        document.body.style.overflow = 'hidden'; // Prevent background scroll
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = '';
        };
    }, [handleKeyDown]);

    // Check if this type supports Copy for Figma
    const supportsFigmaCopy = ['wireframe', 'ui_design', 'flowchart', 'user_flow'].includes(deliverable.type);
    const hasSvg = !!deliverable.content?.formats?.svg;

    // Handle PDF export
    const handlePdfExport = async () => {
        try {
            const sanitizedTitle = deliverable.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
            const isDiagramType = ['flowchart', 'user_flow', 'mind_map', 'information_architecture'].includes(deliverable.type);
            const orientation = isDiagramType ? 'landscape' : 'portrait';
            await deliverableApi.downloadPDF(deliverable.id, sanitizedTitle, orientation);
            toast.success('PDF downloaded!');
        } catch (error) {
            toast.error('Failed to download PDF');
        }
    };

    // Handle Copy for Figma
    const handleCopyForFigma = () => {
        let svgContent = deliverable.content?.formats?.svg || '';

        // Decode base64 if needed
        if (svgContent.startsWith('data:image/svg+xml;base64,')) {
            try {
                const base64Data = svgContent.split(',')[1];
                svgContent = atob(base64Data);
            } catch (e) {
                console.error('Failed to decode SVG:', e);
            }
        }

        navigator.clipboard.writeText(svgContent).then(() => {
            toast.success('Copied! Paste into Figma (Cmd/Ctrl+V)');
        }).catch(() => {
            toast.error('Failed to copy to clipboard');
        });
    };

    return (
        <div
            style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'rgba(0, 0, 0, 0.6)',
                backdropFilter: 'blur(4px)',
                zIndex: 9999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 24,
            }}
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                style={{
                    backgroundColor: '#fff',
                    borderRadius: 16,
                    width: '100%',
                    maxWidth: 1200,
                    maxHeight: '90vh',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                }}
            >
                {/* Header */}
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '16px 20px',
                        borderBottom: '1px solid #e7e7e9',
                        backgroundColor: '#fafafa',
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <Maximize2 style={{ width: 18, height: 18, color: '#6172f3' }} />
                        <h2 style={{ fontSize: 16, fontWeight: 600, color: '#0f1013', margin: 0 }}>
                            {deliverable.title}
                        </h2>
                        <span
                            style={{
                                fontSize: 11,
                                padding: '2px 8px',
                                borderRadius: 4,
                                backgroundColor: '#f0f0f1',
                                color: '#636466',
                                textTransform: 'capitalize',
                            }}
                        >
                            {deliverable.type.replace(/_/g, ' ')}
                        </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {/* PDF Export */}
                        <button
                            onClick={handlePdfExport}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '8px 14px',
                                borderRadius: 6,
                                border: '1px solid #e7e7e9',
                                backgroundColor: '#fff',
                                color: '#0f1013',
                                fontSize: 13,
                                fontWeight: 500,
                                cursor: 'pointer',
                            }}
                        >
                            <Download size={14} />
                            PDF
                        </button>

                        {/* Copy for Figma */}
                        {supportsFigmaCopy && hasSvg && (
                            <button
                                onClick={handleCopyForFigma}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    padding: '8px 14px',
                                    borderRadius: 6,
                                    border: '1px solid #6172f3',
                                    backgroundColor: '#f8f9ff',
                                    color: '#6172f3',
                                    fontSize: 13,
                                    fontWeight: 500,
                                    cursor: 'pointer',
                                    whiteSpace: 'nowrap',
                                    flexShrink: 0,
                                }}
                            >
                                <Copy size={14} />
                                Copy for Figma
                            </button>
                        )}

                        {/* Close button */}
                        <button
                            onClick={onClose}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: 36,
                                height: 36,
                                borderRadius: 8,
                                border: '1px solid #e7e7e9',
                                backgroundColor: '#fff',
                                cursor: 'pointer',
                            }}
                        >
                            <X size={18} color="#636466" />
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div
                    style={{
                        flex: 1,
                        overflow: 'auto',
                        padding: 0,
                    }}
                >
                    <DeliverableViewer deliverable={deliverable} />
                </div>
            </div>
        </div>
    );
}

export default DeliverableModal;
