'use client';

import React, { ReactNode } from 'react';

type DeviceType = 'mobile' | 'tablet' | 'desktop' | 'web';

interface DevicePreviewProps {
    children: ReactNode;
    deviceType: DeviceType;
    title?: string;
}

/**
 * DevicePreview - Wraps content in a device simulator frame
 * Supports mobile, tablet, and desktop/web views
 */
export function DevicePreview({ children, deviceType, title }: DevicePreviewProps) {
    // Get device dimensions based on type
    const getDeviceStyles = () => {
        switch (deviceType) {
            case 'mobile':
                return {
                    width: '375px',
                    height: '812px',
                    borderRadius: '40px',
                    padding: '12px',
                };
            case 'tablet':
                return {
                    width: '768px',
                    height: '1024px',
                    borderRadius: '24px',
                    padding: '16px',
                };
            case 'desktop':
            case 'web':
            default:
                return {
                    width: '100%',
                    height: 'auto',
                    minHeight: '600px',
                    borderRadius: '12px',
                    padding: '0',
                };
        }
    };

    const deviceStyles = getDeviceStyles();
    const isMobileOrTablet = deviceType === 'mobile' || deviceType === 'tablet';

    if (!isMobileOrTablet) {
        // Desktop/Web - simple browser chrome
        return (
            <div style={{
                backgroundColor: '#1a1a1a',
                borderRadius: '12px',
                overflow: 'hidden',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            }}>
                {/* Browser Chrome */}
                <div style={{
                    padding: '12px 16px',
                    backgroundColor: '#2a2a2a',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                }}>
                    {/* Traffic lights */}
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: '#ff5f57' }} />
                        <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: '#febc2e' }} />
                        <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: '#28c840' }} />
                    </div>
                    {/* URL Bar */}
                    <div style={{
                        flex: 1,
                        backgroundColor: '#1a1a1a',
                        borderRadius: '6px',
                        padding: '8px 12px',
                        fontSize: '12px',
                        color: '#888',
                        fontFamily: 'SF Mono, Monaco, monospace',
                    }}>
                        {title || 'Preview'}
                    </div>
                </div>
                {/* Content */}
                <div style={{
                    backgroundColor: '#ffffff',
                    minHeight: '500px',
                }}>
                    {children}
                </div>
            </div>
        );
    }

    // Mobile/Tablet - device frame
    return (
        <div style={{
            display: 'flex',
            justifyContent: 'center',
            padding: '8px', // ✅ Reduced from 24px
            backgroundColor: 'transparent', // ✅ Changed from #f0f0f0 for better embedding
            borderRadius: '16px',
            width: '100%',
            overflow: 'hidden',
        }}>
            <div style={{
                width: deviceStyles.width,
                height: deviceStyles.height,
                backgroundColor: '#1a1a1a',
                borderRadius: deviceStyles.borderRadius,
                padding: deviceStyles.padding,
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25), inset 0 0 0 3px #333',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
            }}>
                {/* Device Notch (for mobile) */}
                {deviceType === 'mobile' && (
                    <div style={{
                        display: 'flex',
                        justifyContent: 'center',
                        paddingBottom: '8px',
                    }}>
                        <div style={{
                            width: '120px',
                            height: '28px',
                            backgroundColor: '#1a1a1a',
                            borderRadius: '0 0 20px 20px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}>
                            <div style={{
                                width: '60px',
                                height: '6px',
                                backgroundColor: '#333',
                                borderRadius: '3px',
                            }} />
                        </div>
                    </div>
                )}

                {/* Screen Content */}
                <div style={{
                    flex: 1,
                    backgroundColor: '#ffffff',
                    borderRadius: deviceType === 'mobile' ? '32px' : '16px',
                    overflow: 'hidden',
                }}>
                    {children}
                </div>

                {/* Home Indicator (for mobile) */}
                {deviceType === 'mobile' && (
                    <div style={{
                        display: 'flex',
                        justifyContent: 'center',
                        paddingTop: '8px',
                    }}>
                        <div style={{
                            width: '134px',
                            height: '5px',
                            backgroundColor: '#fff',
                            borderRadius: '3px',
                        }} />
                    </div>
                )}
            </div>
        </div>
    );
}

/**
 * Detect device type from project or artifact metadata
 */
export function detectDeviceType(
    projectType?: string | null,
    platform?: string[] | null,
    artifactDeviceType?: string | null
): DeviceType {
    // First check artifact-level deviceType
    if (artifactDeviceType) {
        if (artifactDeviceType === 'mobile') return 'mobile';
        if (artifactDeviceType === 'tablet') return 'tablet';
        if (artifactDeviceType === 'desktop') return 'desktop';
    }

    // Check platform array
    if (platform && platform.length > 0) {
        if (platform.includes('ios') || platform.includes('android')) return 'mobile';
        if (platform.includes('web')) return 'web';
    }

    // Check project type
    if (projectType) {
        if (projectType.includes('mobile')) return 'mobile';
        if (projectType.includes('web') || projectType.includes('website')) return 'web';
    }

    // Default to web
    return 'web';
}

/**
 * Detect device type from SVG content by parsing dimensions and comments
 */
export function detectDeviceTypeFromSvg(svgContent: string): DeviceType {
    // Check for device comment: <!-- Device: mobile (375x812) -->
    const commentMatch = svgContent.match(/Device:\s*(mobile|tablet|desktop)/i);
    if (commentMatch) {
        const device = commentMatch[1].toLowerCase();
        if (device === 'mobile') return 'mobile';
        if (device === 'tablet') return 'tablet';
        if (device === 'desktop') return 'desktop';
    }

    // Parse SVG dimensions
    const widthMatch = svgContent.match(/width=["']?(\d+)/);
    const heightMatch = svgContent.match(/height=["']?(\d+)/);

    if (widthMatch && heightMatch) {
        const width = parseInt(widthMatch[1], 10);
        const height = parseInt(heightMatch[1], 10);

        // Mobile: ~375-430 width, ~667-932 height (various iPhone sizes)
        if (width >= 320 && width <= 450 && height >= 600 && height <= 1000) {
            return 'mobile';
        }

        // Tablet: ~768-834 width, ~1024-1194 height (iPad)
        if (width >= 700 && width <= 900 && height >= 900 && height <= 1400) {
            return 'tablet';
        }
    }

    // Default to web
    return 'web';
}
