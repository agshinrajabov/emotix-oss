'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, FileText, Smartphone, Monitor, Tablet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

/**
 * WireframeScreen - Single screen data in carousel
 */
interface WireframeScreen {
    svgContent: string;
    title: string;
    screenName?: string;
    annotations?: string[];
    deviceType?: 'mobile' | 'tablet' | 'desktop';
    components?: string[];
}

interface WireframeCarouselProps {
    screens: WireframeScreen[];
    showAnnotations?: boolean;
    deviceType?: 'mobile' | 'tablet' | 'desktop';
    exportMode?: boolean; // ✅ NEW: Support for static export layout
}

/**
 * WireframeCarousel Component
 * Shows multiple wireframe screens with pagination and annotations
 */
export function WireframeCarousel({
    screens,
    showAnnotations = true,
    deviceType = 'mobile',
    exportMode = false // ✅ Added here
}: WireframeCarouselProps) {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Ensure valid index
    const safeIndex = Math.min(currentIndex, screens.length - 1);
    const currentScreen = screens[safeIndex];

    // Navigation handlers
    const goToPrev = useCallback(() => {
        setCurrentIndex((prev) => (prev > 0 ? prev - 1 : screens.length - 1));
    }, [screens.length]);

    const goToNext = useCallback(() => {
        setCurrentIndex((prev) => (prev < screens.length - 1 ? prev + 1 : 0));
    }, [screens.length]);

    // Keyboard navigation
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'ArrowLeft') goToPrev();
            if (e.key === 'ArrowRight') goToNext();
            if (e.key === 'Escape' && isFullscreen) setIsFullscreen(false);
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [goToPrev, goToNext, isFullscreen]);

    // Device icon helper
    const getDeviceIcon = () => {
        switch (currentScreen?.deviceType || deviceType) {
            case 'mobile': return <Smartphone size={14} />;
            case 'tablet': return <Tablet size={14} />;
            case 'desktop': return <Monitor size={14} />;
            default: return <Smartphone size={14} />;
        }
    };

    if (!screens || screens.length === 0) {
        return (
            <div style={{
                padding: '40px',
                textAlign: 'center',
                color: '#939395',
                backgroundColor: '#fafafa',
                borderRadius: '12px',
            }}>
                No wireframe screens available
            </div>
        );
    }

    // ✅ EXPORT MODE: Render all screens in a static layout
    if (exportMode) {
        const isMobile = (screens[0]?.deviceType || deviceType) === 'mobile';

        return (
            <div style={{
                display: 'flex',
                flexDirection: isMobile ? 'row' : 'column',
                flexWrap: 'wrap',
                gap: '24px',
                padding: '24px',
                backgroundColor: '#ffffff',
            }}>
                {screens.map((screen, idx) => (
                    <div key={idx} style={{
                        flex: isMobile ? '1 1 calc(50% - 12px)' : '1 1 100%',
                        minWidth: isMobile ? '300px' : 'none',
                        border: '1px solid #e7e7e9',
                        borderRadius: '12px',
                        overflow: 'hidden',
                        backgroundColor: '#fafafa',
                    }}>
                        <div style={{
                            padding: '10px 16px',
                            borderBottom: '1px solid #e7e7e9',
                            fontWeight: 600,
                            fontSize: '13px',
                            backgroundColor: '#ffffff'
                        }}>
                            {screen.screenName || screen.title || `Screen ${idx + 1}`}
                        </div>
                        <div style={{ padding: '12px', display: 'flex', justifyContent: 'center' }}>
                            <div style={{
                                width: '100%',
                                maxWidth: isMobile ? '320px' : '100%',
                                backgroundColor: '#ffffff',
                                borderRadius: '8px',
                                padding: '4px',
                                boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
                            }}>
                                <div
                                    dangerouslySetInnerHTML={{ __html: screen.svgContent || '' }}
                                    style={{ width: '100%', height: 'auto' }}
                                    className="[&>svg]:max-w-full [&>svg]:h-auto"
                                />
                            </div>
                        </div>
                        {showAnnotations && screen.annotations && screen.annotations.length > 0 && (
                            <div style={{ padding: '12px 16px', borderTop: '1px solid #e7e7e9', backgroundColor: '#ffffff' }}>
                                <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', marginBottom: '8px', color: '#6172f3' }}>
                                    Design Notes
                                </div>
                                <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                                    {screen.annotations.map((note, i) => {
                                        const noteText = typeof note === 'string' ? note : (note as any)?.text || '';
                                        return (
                                            <li key={i} style={{ fontSize: '12px', color: '#4b4c4e', marginBottom: '4px', display: 'flex', gap: '8px' }}>
                                                <span style={{ color: '#6172f3', fontWeight: 600 }}>{i + 1}.</span>
                                                <span>{noteText}</span>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        );
    }


    // ✅ FULLSCREEN VIEW
    if (isFullscreen) {
        return (
            <div style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: '#ffffff',
                zIndex: 100000, // ✅ Increased Z-Index to ensure it's on top of everything
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
            }}>
                {/* Fullscreen Header */}
                <div style={{
                    padding: '16px 24px',
                    borderBottom: '1px solid #e7e7e9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#ffffff',
                    zIndex: 10, // Ensure header stays on top of content
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1, minWidth: 0 }}>
                        <h2 style={{ fontSize: '16px', fontWeight: 600, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {currentScreen?.screenName || currentScreen?.title || `Screen ${safeIndex + 1}`}
                        </h2>
                        <Badge variant="outline" className="flex items-center gap-1.5 flex-shrink-0">
                            {getDeviceIcon()}
                            <span className="capitalize">{currentScreen?.deviceType || deviceType}</span>
                        </Badge>
                        <span style={{ fontSize: '14px', color: '#636466', flexShrink: 0 }}>
                            {safeIndex + 1} of {screens.length}
                        </span>
                    </div>

                    {/* Centered Pagination Controls for Fullscreen */}
                    <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <Button
                            variant="secondary"
                            size="icon"
                            onClick={goToPrev}
                            disabled={screens.length <= 1}
                            className="rounded-full shadow-sm"
                        >
                            <ChevronLeft size={20} />
                        </Button>
                        <span style={{ fontSize: '14px', fontWeight: 500, minWidth: '40px', textAlign: 'center' }}>
                            {safeIndex + 1} / {screens.length}
                        </span>
                        <Button
                            variant="secondary"
                            size="icon"
                            onClick={goToNext}
                            disabled={screens.length <= 1}
                            className="rounded-full shadow-sm"
                        >
                            <ChevronRight size={20} />
                        </Button>
                    </div>

                    <Button variant="ghost" size="icon" onClick={() => setIsFullscreen(false)} className="flex-shrink-0">
                        <Maximize2 size={20} style={{ transform: 'rotate(180deg)' }} /> {/* Minimize icon */}
                    </Button>
                </div>

                {/* Fullscreen Content Area */}
                <div style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'row', // Always row for desktop layout (sidebar on right)
                    overflow: 'hidden',
                    height: '100%',
                    position: 'relative',
                }}>
                    {/* Main Presentation Area */}
                    <div style={{
                        flex: 1,
                        backgroundColor: '#f5f5f5',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center', // Center vertically
                        padding: '32px', // Increased padding to prevent edge clipping
                        overflow: 'auto', // ✅ Changed from hidden to auto to allow scrolling if content is too tall
                        position: 'relative',
                    }}>

                        {/* Wireframe Container - Responsive */}
                        <div style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            minHeight: 'min-content', // Ensure it can grow
                        }}>
                            <div
                                style={{
                                    backgroundColor: '#ffffff',
                                    borderRadius: '20px',
                                    boxShadow: '0 20px 50px rgba(0,0,0,0.15)',
                                    padding: '12px',
                                    width: '100%',
                                    // Adaptive max width based on device type
                                    maxWidth: (currentScreen?.deviceType || deviceType) === 'mobile' ? '420px'
                                        : (currentScreen?.deviceType || deviceType) === 'tablet' ? '800px' : '1200px',
                                    transition: 'max-width 0.3s ease',
                                }}
                            >
                                <div
                                    dangerouslySetInnerHTML={{ __html: currentScreen?.svgContent || '' }}
                                    className="[&>svg]:w-full [&>svg]:h-auto"
                                    style={{ display: 'block' }}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Annotations Sidebar (Collapsible/Responsive) */}
                    {showAnnotations && (
                        <div style={{
                            width: '320px',
                            borderLeft: '1px solid #e7e7e9',
                            backgroundColor: '#ffffff',
                            overflowY: 'auto',
                            padding: '24px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '20px',
                            flexShrink: 0,
                            zIndex: 20,
                            boxShadow: '-4px 0 24px rgba(0,0,0,0.02)',
                        }}>
                            <div>
                                <h3 style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <FileText size={16} className="text-blue-500" />
                                    Design Notes
                                </h3>
                                <p style={{ fontSize: '12px', color: '#636466' }}>
                                    Key interactions and layout decisions
                                </p>
                            </div>

                            {currentScreen?.annotations && currentScreen.annotations.length > 0 ? (
                                <ul style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: 0, margin: 0, listStyle: 'none' }}>
                                    {currentScreen.annotations.map((note, idx) => {
                                        const noteText = typeof note === 'string' ? note : (note as any)?.text || '';
                                        return (
                                            <li key={idx} style={{ display: 'flex', gap: '12px', fontSize: '13px', lineHeight: 1.6, color: '#374151' }}>
                                                <span style={{
                                                    width: '24px',
                                                    height: '24px',
                                                    borderRadius: '6px',
                                                    backgroundColor: '#eff6ff',
                                                    color: '#3b82f6',
                                                    fontWeight: 600,
                                                    fontSize: '12px',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    flexShrink: 0,
                                                    marginTop: '2px',
                                                }}>
                                                    {idx + 1}
                                                </span>
                                                <span>{noteText}</span>
                                            </li>
                                        );
                                    })}
                                </ul>
                            ) : (
                                <div style={{
                                    padding: '20px',
                                    backgroundColor: '#f9fafb',
                                    borderRadius: '8px',
                                    color: '#6b7280',
                                    fontSize: '13px',
                                    textAlign: 'center',
                                    border: '1px dashed #e5e7eb'
                                }}>
                                    No annotations for this screen.
                                </div>
                            )}

                            {/* Component Tags */}
                            {currentScreen?.components && (
                                <div style={{ marginTop: 'auto', paddingTop: '24px', borderTop: '1px solid #f3f4f6' }}>
                                    <h4 style={{ fontSize: '12px', fontWeight: 600, color: '#6b7280', marginBottom: '12px', textTransform: 'uppercase' }}>
                                        Components Used
                                    </h4>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                        {currentScreen.components.map((comp, i) => (
                                            <Badge key={i} variant="secondary" className="text-xs font-normal">
                                                {comp}
                                            </Badge>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e7e7e9',
            borderRadius: '12px',
            overflow: 'hidden',
        }}>
            {/* Header with Navigation */}
            <div style={{
                padding: '14px 20px',
                borderBottom: '1px solid #e7e7e9',
                backgroundColor: '#fafafa',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                height: '60px', // ✅ Fixed height to prevent resizing
            }}>
                {/* Left: Screen title and badge */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
                    <span style={{
                        fontSize: '14px',
                        fontWeight: 600,
                        color: '#0f1013',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                    }}>
                        {currentScreen?.screenName || currentScreen?.title || `Screen ${safeIndex + 1}`}
                    </span>
                    <Badge variant="outline" className="flex items-center gap-1.5 text-xs flex-shrink-0">
                        {getDeviceIcon()}
                        <span className="capitalize">{currentScreen?.deviceType || deviceType}</span>
                    </Badge>
                </div>

                {/* Center: Pagination - ✅ Fixed width container to prevent jumping */}
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    width: '140px', // Fixed width
                    justifyContent: 'center',
                }}>
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={goToPrev}
                        disabled={screens.length <= 1}
                        style={{ width: '32px', height: '32px' }}
                    >
                        <ChevronLeft size={18} />
                    </Button>

                    <span style={{
                        fontSize: '13px',
                        fontWeight: 500,
                        color: '#636466',
                        minWidth: '48px',
                        textAlign: 'center',
                    }}>
                        {safeIndex + 1} / {screens.length}
                    </span>

                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={goToNext}
                        disabled={screens.length <= 1}
                        style={{ width: '32px', height: '32px' }}
                    >
                        <ChevronRight size={18} />
                    </Button>
                </div>

                {/* Right: Actions */}
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setIsFullscreen(!isFullscreen)}
                    style={{ width: '32px', height: '32px' }}
                >
                    <Maximize2 size={16} />
                </Button>
            </div>

            {/* SVG Content */}
            <div style={{
                padding: '12px', // ✅ Reduced from 24px
                backgroundColor: '#f5f5f5',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                minHeight: '400px',
                width: '100%',
                overflow: 'hidden',
            }}>
                <div
                    style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '16px',
                        boxShadow: '0 4px 24px rgba(0, 0, 0, 0.08)',
                        padding: '4px', // ✅ Reduced from 8px
                        width: '100%',
                        maxWidth: (currentScreen?.deviceType || deviceType) === 'mobile' ? '400px' : (currentScreen?.deviceType || deviceType) === 'tablet' ? '800px' : '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                    }}
                >
                    <div
                        dangerouslySetInnerHTML={{ __html: currentScreen?.svgContent || '' }}
                        style={{
                            width: '100%',
                            height: 'auto',
                            display: 'flex',
                            justifyContent: 'center',
                        }}
                        className="[&>svg]:max-w-full [&>svg]:h-auto [&>svg]:w-full"
                    />
                </div>
            </div>

            {/* Dot Indicators */}
            {screens.length > 1 && (
                <div style={{
                    display: 'flex',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '12px',
                    backgroundColor: '#f5f5f5',
                    borderTop: '1px solid #e7e7e9',
                }}>
                    {screens.map((_, idx) => (
                        <button
                            key={idx}
                            onClick={() => setCurrentIndex(idx)}
                            style={{
                                width: idx === safeIndex ? '24px' : '8px',
                                height: '8px',
                                borderRadius: '4px',
                                backgroundColor: idx === safeIndex ? '#6172f3' : '#d1d5db',
                                border: 'none',
                                cursor: 'pointer',
                                transition: 'all 0.2s ease',
                            }}
                        />
                    ))}
                </div>
            )}

            {/* Annotations Panel */}
            {showAnnotations && currentScreen?.annotations && currentScreen.annotations.length > 0 && (
                <div style={{
                    padding: '16px 20px',
                    borderTop: '1px solid #e7e7e9',
                    backgroundColor: '#ffffff',
                }}>
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        marginBottom: '12px',
                    }}>
                        <FileText size={14} style={{ color: '#6172f3' }} />
                        <span style={{
                            fontSize: '13px',
                            fontWeight: 600,
                            color: '#0f1013',
                        }}>
                            Design Notes
                        </span>
                    </div>
                    <ul style={{
                        margin: 0,
                        padding: 0,
                        listStyle: 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                    }}>
                        {currentScreen.annotations.map((note, idx) => {
                            const noteText = typeof note === 'string' ? note : (note as any)?.text || '';
                            return (
                                <li
                                    key={idx}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        gap: '10px',
                                        fontSize: '13px',
                                        color: '#4b4c4e',
                                        lineHeight: 1.5,
                                    }}
                                >
                                    <span style={{
                                        width: '20px',
                                        height: '20px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        backgroundColor: '#e0eaff',
                                        color: '#6172f3',
                                        borderRadius: '4px',
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        flexShrink: 0,
                                    }}>
                                        {idx + 1}
                                    </span>
                                    <span>{noteText}</span>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}

            {/* Components list */}
            {currentScreen?.components && currentScreen.components.length > 0 && (
                <div style={{
                    padding: '12px 20px',
                    borderTop: '1px solid #e7e7e9',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '6px',
                }}>
                    {currentScreen.components.map((comp, idx) => (
                        <Badge key={idx} variant="secondary" className="text-xs">
                            {comp}
                        </Badge>
                    ))}
                </div>
            )}
        </div>
    );
}

export default WireframeCarousel;
