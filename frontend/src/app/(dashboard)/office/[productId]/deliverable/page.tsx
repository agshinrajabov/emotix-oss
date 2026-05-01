'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { digitalOfficeApi } from '@/lib/api/digitalOffice';
import { ArrowLeft, Download, Copy } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { DevicePreview, detectDeviceTypeFromSvg } from '@/components/ui/DevicePreview';
import { SvgViewer } from '@/components/viewers/SvgViewer';
import { LoadingScreen, GenericAnimation } from '@/components/loading';

interface DeliverableData {
    id: string;
    title: string;
    type: string;
    content?: string;
    fullContent?: string;
    summary?: string;
    createdAt?: string;
    metadata?: {
        deviceType?: 'mobile' | 'desktop' | 'tablet';
        [key: string]: any;
    };
}

export default function DeliverablePage() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const productId = params.productId as string;

    const [deliverable, setDeliverable] = useState<DeliverableData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    // Check chatMode and redirect
    useEffect(() => {
        if (productId) {
            digitalOfficeApi.getOffice(productId).then((officeData) => {
                if (officeData?.project?.chatMode) {
                    router.push(`/chat/${productId}`);
                }
            }).catch(() => {});
        }
    }, [productId, router]);

    useEffect(() => {
        const loadDeliverable = async () => {
            const id = searchParams.get('id');
            if (!id) {
                setError('No deliverable ID provided');
                setLoading(false);
                return;
            }

            // Try localStorage first
            const storedData = localStorage.getItem('emotix_current_deliverable');
            if (storedData) {
                try {
                    const parsed = JSON.parse(storedData);
                    if (parsed.id === id) {
                        setDeliverable(parsed);
                        setLoading(false);
                        return;
                    }
                } catch (e) {
                    console.error('Failed to parse deliverable data:', e);
                }
            }

            // Fallback: Fetch from API
            try {
                const { deliverableApi } = await import('@/lib/api/deliverables');
                const data = await deliverableApi.getById(id);
                if (data) {
                    const rawContent = data.content as any;
                    let contentStr = '';

                    // Extract content from various formats
                    if (typeof rawContent === 'string') {
                        contentStr = rawContent;
                    } else if (rawContent?.formats?.html) {
                        contentStr = rawContent.formats.html;
                    } else if (rawContent?.formats?.markdown) {
                        contentStr = rawContent.formats.markdown;
                    } else if (rawContent?.html) {
                        contentStr = rawContent.html;
                    } else if (rawContent?.svg) {
                        contentStr = rawContent.svg;
                    } else if (rawContent) {
                        contentStr = JSON.stringify(rawContent, null, 2);
                    }

                    setDeliverable({
                        id: data.id,
                        title: data.title,
                        type: data.type,
                        content: contentStr,
                        fullContent: contentStr,
                        summary: (data as any).summary || (data as any).description || '',
                        createdAt: data.createdAt,
                    });
                } else {
                    setError('Deliverable not found');
                }
            } catch (e) {
                console.error('Failed to fetch deliverable:', e);
                setError('Failed to load deliverable');
            }
            setLoading(false);
        };

        loadDeliverable();
    }, [searchParams]);

    const handleExportPDF = () => {
        if (!deliverable?.fullContent) return;

        const printWindow = window.open('', '_blank');
        if (printWindow) {
            printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>${deliverable.title || 'Document'}</title>
          <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
          <style>
            body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; padding: 48px; max-width: 800px; margin: 0 auto; line-height: 1.7; color: #0f1013; }
            h1 { font-size: 24px; font-weight: 600; margin-bottom: 8px; letter-spacing: -0.02em; }
            h2 { font-size: 18px; font-weight: 600; margin-top: 32px; margin-bottom: 16px; color: #0f1013; }
            h3 { font-size: 15px; font-weight: 600; margin-top: 24px; margin-bottom: 12px; }
            p { color: #636466; margin-bottom: 16px; font-size: 15px; }
            ul, ol { color: #636466; margin-bottom: 16px; padding-left: 24px; }
            li { margin-bottom: 8px; font-size: 15px; }
            .type-badge { display: inline-block; padding: 4px 12px; background: #f8f8f8; border-radius: 6px; font-size: 12px; font-weight: 500; color: #636466; margin-bottom: 24px; text-transform: uppercase; letter-spacing: 0.05em; }
            @media print { body { padding: 24px; } }
          </style>
        </head>
        <body>
          <h1>${deliverable.title || 'Document'}</h1>
          <div class="type-badge">${(deliverable.type || 'Document').replace(/_/g, ' ')}</div>
          <div>${deliverable.fullContent}</div>
        </body>
        </html>
      `);
            printWindow.document.close();
            printWindow.print();
        }
    };

    const handleCopyContent = async () => {
        if (!deliverable?.fullContent) return;
        try {
            await navigator.clipboard.writeText(deliverable.fullContent);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (e) {
            console.error('Failed to copy:', e);
        }
    };

    // Detect content type
    const getContentType = (content: string): 'svg' | 'html' | 'markdown' | 'json' => {
        if (!content) return 'markdown';
        const trimmed = content.trim();
        if (trimmed.startsWith('<svg') || trimmed.includes('<svg')) return 'svg';
        if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html') || trimmed.includes('<div')) return 'html';
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';
        return 'markdown';
    };

    // Clean HTML content - inject CSS and parse markdown syntax
    const getCleanedHtml = (html: string): string => {
        // Parse markdown syntax that appears as raw text in HTML
        let processedHtml = html
            // Headers: ### text -> <h3>text</h3>
            .replace(/<p>### ([^<]+)<\/p>/g, '<h3 style="font-size: 18px; font-weight: 600; color: #0f1013; margin-top: 24px; margin-bottom: 12px;">$1</h3>')
            .replace(/<p>## ([^<]+)<\/p>/g, '<h2 style="font-size: 20px; font-weight: 600; color: #0f1013; margin-top: 28px; margin-bottom: 14px;">$1</h2>')
            .replace(/<p># ([^<]+)<\/p>/g, '<h1 style="font-size: 24px; font-weight: 600; color: #0f1013; margin-top: 32px; margin-bottom: 16px;">$1</h1>')
            // Also handle headers at start of line (not wrapped in <p>)
            .replace(/^### (.+)$/gm, '<h3 style="font-size: 18px; font-weight: 600; color: #0f1013; margin-top: 24px; margin-bottom: 12px;">$1</h3>')
            .replace(/^## (.+)$/gm, '<h2 style="font-size: 20px; font-weight: 600; color: #0f1013; margin-top: 28px; margin-bottom: 14px;">$1</h2>')
            .replace(/^# (.+)$/gm, '<h1 style="font-size: 24px; font-weight: 600; color: #0f1013; margin-top: 32px; margin-bottom: 16px;">$1</h1>')
            // Bold: **text** -> <strong>text</strong>
            .replace(/\*\*([^*]+)\*\*/g, '<strong style="color: #0f1013; font-weight: 600;">$1</strong>')
            // Italic: *text* -> <em>text</em> (but not **text**)
            .replace(/(?<!\*)\*(?!\*)([^*]+)\*(?!\*)/g, '<em>$1</em>')
            // Lists: - text -> <li>text</li>
            .replace(/<p>- ([^<]+)<\/p>/g, '<li style="margin-bottom: 8px; color: #636466; line-height: 1.6;">$1</li>')
            // Code: `text` -> <code>text</code>
            .replace(/`([^`]+)`/g, '<code style="background-color: #f8f9fa; padding: 2px 6px; border-radius: 4px; font-size: 13px; font-family: SF Mono, Monaco, Consolas, monospace; color: #6172f3;">$1</code>');

        // Wrap consecutive <li> items in <ul>
        processedHtml = processedHtml.replace(/(<li[^>]*>.*?<\/li>\s*)+/g, (match) => {
            return `<ul style="margin-bottom: 16px; padding-left: 24px; list-style-type: disc;">${match}</ul>`;
        });

        return `
            <style>
                .doc-header { display: none !important; }
                .professional-document { 
                    padding: 24px !important; 
                    background: #ffffff !important;
                }
                body { 
                    margin: 0; 
                    padding: 24px; 
                    background: #ffffff; 
                    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
                    font-size: 15px;
                    line-height: 1.7;
                    color: #636466;
                }
                html { background: #ffffff; }
                h1, h2, h3, h4 { color: #0f1013; }
                p { margin-bottom: 12px; color: #636466; }
                ul, ol { margin-bottom: 16px; padding-left: 24px; }
                li { margin-bottom: 8px; }
                strong { color: #0f1013; font-weight: 600; }
                .content { color: #636466; }
                .document-section { margin-bottom: 24px; }
                .document-summary { 
                    padding: 16px 20px; 
                    background: #f8f9fa; 
                    border-radius: 8px; 
                    margin-bottom: 24px;
                    color: #636466;
                    font-style: italic;
                }
            </style>
            ${processedHtml}
        `;
    };

    // Render SVG content with optional device preview - using shared SvgViewer component
    const renderSvgContent = () => {
        if (!deliverable) return null;
        const isVisual = deliverable.type === 'wireframe' || deliverable.type === 'ui_design' || deliverable.type === 'user_flow';

        const svgElement = (
            <SvgViewer
                svgContent={deliverable.content || ''}
                title={deliverable.title || 'Diagram'}
                showFullscreenButton={true}
            />
        );

        if (isVisual) {
            const deviceType = detectDeviceTypeFromSvg(deliverable.content || '');
            return (
                <DevicePreview deviceType={deviceType} title={deliverable.title}>
                    {svgElement}
                </DevicePreview>
            );
        }
        return svgElement;
    };

    // Loading state
    if (loading) {
        return <LoadingScreen animation={<GenericAnimation />} text="Loading deliverable..." />;
    }

    // Error state
    if (error || !deliverable) {
        return (
            <div style={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'var(--surface-lv1)',
                fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
            }}>
                <div style={{
                    textAlign: 'center',
                    padding: '48px',
                    backgroundColor: 'var(--surface-pure)',
                    borderRadius: 'var(--radius-12)',
                    border: '1px solid var(--stroke-secondary)',
                    maxWidth: '400px',
                }}>
                    <div style={{ fontSize: '48px', marginBottom: '16px' }}>📄</div>
                    <h2 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
                        {error || 'Deliverable not found'}
                    </h2>
                    <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '24px' }}>
                        The document you're looking for doesn't exist or has been removed.
                    </p>
                    <button
                        onClick={() => router.back()}
                        style={{
                            padding: '10px 20px',
                            backgroundColor: 'var(--blue-primary-500)',
                            color: 'white',
                            border: 'none',
                            borderRadius: 'var(--radius-8)',
                            fontSize: '14px',
                            fontWeight: 500,
                            cursor: 'pointer',
                        }}
                    >
                        Go Back
                    </button>
                </div>
            </div>
        );
    }

    const contentType = getContentType(deliverable.content || '');
    const isVisual = deliverable.type === 'wireframe' || deliverable.type === 'ui_design' || contentType === 'svg';

    return (
        <div style={{
            minHeight: '100vh',
            backgroundColor: 'var(--surface-lv1)',
            fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
        }}>
            <style dangerouslySetInnerHTML={{
                __html: `
                /* 🚀 Universal Full-Width Overrides for Deliverables */
                .svg-container, 
                .bmc-wrapper, 
                .journey-map,
                .report-container {
                    max-width: 100% !important;
                    width: 100% !important;
                }
                
                /* Reset centered body from some backend templates */
                body {
                    max-width: 100% !important;
                    display: block !important;
                    padding: 0 !important;
                    background: transparent !important;
                }

                /* Ensure SVG fills container */
                svg {
                    width: 100% !important;
                    height: auto !important;
                }
            `}} />
            {/* Minimal Header */}
            <header style={{
                position: 'sticky',
                top: 0,
                backgroundColor: 'var(--surface-pure)',
                borderBottom: '1px solid var(--stroke-secondary)',
                padding: '12px 24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                zIndex: 100,
            }}>
                <button
                    onClick={() => router.back()}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 12px',
                        backgroundColor: 'transparent',
                        border: '1px solid var(--stroke-secondary)',
                        borderRadius: 'var(--radius-8)',
                        cursor: 'pointer',
                        fontSize: '13px',
                        fontWeight: 500,
                        color: 'var(--text-secondary)',
                        transition: 'all 0.15s ease',
                    }}
                >
                    <ArrowLeft size={16} />
                    Back
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {/* Regular Copy button - only show for non-visual deliverables */}
                    {!(
                        (deliverable.type === 'wireframe' || deliverable.type === 'ui_design' || deliverable.type === 'flowchart' || deliverable.type === 'erd') &&
                        deliverable.content?.includes('<svg')
                    ) && (
                            <button
                                onClick={handleCopyContent}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '8px 12px',
                                    backgroundColor: 'transparent',
                                    border: '1px solid var(--stroke-secondary)',
                                    borderRadius: 'var(--radius-8)',
                                    cursor: 'pointer',
                                    fontSize: '13px',
                                    fontWeight: 500,
                                    color: copied ? 'var(--blue-primary-500)' : 'var(--text-secondary)',
                                    transition: 'all 0.15s ease',
                                }}
                            >
                                <Copy size={14} />
                                {copied ? 'Copied!' : 'Copy'}
                            </button>
                        )}

                    {/* Copy for Figma - Only for wireframes, UI designs with SVG */}
                    {(deliverable.type === 'wireframe' || deliverable.type === 'ui_design' || deliverable.type === 'flowchart' || deliverable.type === 'erd') &&
                        deliverable.content?.includes('<svg') && (
                            <button
                                onClick={async () => {
                                    try {
                                        // Try multiple sources for clean SVG
                                        const { deliverableApi } = await import('@/lib/api/deliverables');
                                        const data = await deliverableApi.getById(deliverable.id);

                                        let svgContent = '';
                                        const rawContent = data?.content as any;

                                        // Priority 1: formats.svg (cleanest)
                                        if (rawContent?.formats?.svg) {
                                            svgContent = rawContent.formats.svg;
                                        }
                                        // Priority 2: Direct svg field
                                        else if (rawContent?.svg) {
                                            svgContent = rawContent.svg;
                                        }
                                        // Priority 3: Extract from HTML/content
                                        else {
                                            const contentToSearch = rawContent?.formats?.html || rawContent?.html || deliverable.content || '';
                                            const svgStartIndex = contentToSearch.indexOf('<svg');
                                            if (svgStartIndex !== -1) {
                                                const svgEndIndex = contentToSearch.indexOf('</svg>', svgStartIndex);
                                                if (svgEndIndex !== -1) {
                                                    svgContent = contentToSearch.substring(svgStartIndex, svgEndIndex + 6);
                                                } else {
                                                    // SVG is truncated
                                                    svgContent = contentToSearch.substring(svgStartIndex);
                                                }
                                            }
                                        }

                                        // Decode base64 if needed
                                        if (svgContent.startsWith('data:image/svg+xml;base64,')) {
                                            const base64Data = svgContent.split(',')[1];
                                            svgContent = atob(base64Data);
                                        }

                                        // ======= FIGMA CLEANUP =======
                                        // 1. Remove HTML comments (<!-- ... -->)
                                        svgContent = svgContent.replace(/<!--[\s\S]*?-->/g, '');

                                        // 2. Remove @import (Figma ignores them) and replace Inter with system fonts
                                        svgContent = svgContent.replace(/@import\s+url\([^)]+\);?/g, '');
                                        // Replace "Inter, sans-serif" with "SF Pro Display, Helvetica, Arial, sans-serif" (Figma-compatible)
                                        svgContent = svgContent.replace(/font-family=["']Inter,?\s*-?apple-system,?\s*BlinkMacSystemFont,?\s*sans-serif["']/gi, 'font-family="SF Pro Display, Helvetica Neue, Helvetica, Arial, sans-serif"');
                                        svgContent = svgContent.replace(/font-family=["']Inter,?\s*sans-serif["']/gi, 'font-family="SF Pro Display, Helvetica Neue, Helvetica, Arial, sans-serif"');
                                        svgContent = svgContent.replace(/font-family:\s*Inter[^;]*;/gi, 'font-family: SF Pro Display, Helvetica Neue, Helvetica, Arial, sans-serif;');

                                        // Remove empty style tags
                                        svgContent = svgContent.replace(/<style>\s*<\/style>/g, '');

                                        // 3. Ensure it starts with <svg
                                        const svgStart = svgContent.indexOf('<svg');
                                        if (svgStart > 0) {
                                            svgContent = svgContent.substring(svgStart);
                                        }

                                        // 4. Check if properly closed, if not add closing tags
                                        if (!svgContent.includes('</svg>')) {
                                            // Count unclosed <g> tags and close them
                                            const openGs = (svgContent.match(/<g[\s>]/g) || []).length;
                                            const closeGs = (svgContent.match(/<\/g>/g) || []).length;
                                            for (let i = 0; i < (openGs - closeGs); i++) {
                                                svgContent += '</g>';
                                            }
                                            // Close the SVG
                                            svgContent += '</svg>';
                                        }

                                        // 5. Clean up excess whitespace
                                        svgContent = svgContent.replace(/\n\s*\n/g, '\n').trim();

                                        if (svgContent && svgContent.startsWith('<svg')) {
                                            // Copy to clipboard
                                            await navigator.clipboard.writeText(svgContent);
                                            setCopied(true);
                                            setTimeout(() => setCopied(false), 2000);
                                        } else {
                                            console.error('No valid SVG found');
                                        }
                                    } catch (e) {
                                        console.error('Failed to copy SVG:', e);
                                    }
                                }}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '8px 12px',
                                    backgroundColor: '#f8f9ff',
                                    border: '1px solid var(--blue-primary-500)',
                                    borderRadius: 'var(--radius-8)',
                                    cursor: 'pointer',
                                    fontSize: '13px',
                                    fontWeight: 500,
                                    color: 'var(--blue-primary-500)',
                                    transition: 'all 0.15s ease',
                                    whiteSpace: 'nowrap',
                                    flexShrink: 0,
                                }}
                                onMouseEnter={(e) => {
                                    e.currentTarget.style.backgroundColor = 'var(--blue-primary-500)';
                                    e.currentTarget.style.color = 'white';
                                }}
                                onMouseLeave={(e) => {
                                    e.currentTarget.style.backgroundColor = '#f8f9ff';
                                    e.currentTarget.style.color = 'var(--blue-primary-500)';
                                }}
                            >
                                <Copy size={14} />
                                Copy for Figma
                            </button>
                        )}

                    <button
                        onClick={handleExportPDF}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '8px 16px',
                            backgroundColor: 'var(--blue-primary-500)',
                            color: 'white',
                            border: 'none',
                            borderRadius: 'var(--radius-8)',
                            cursor: 'pointer',
                            fontSize: '13px',
                            fontWeight: 500,
                        }}
                    >
                        <Download size={14} />
                        Export
                    </button>
                </div>
            </header>

            {/* Content */}
            <main style={{
                maxWidth: '100%',
                margin: '0 auto',
                padding: '32px 32px 64px',
            }}>
                {/* Document Header */}
                <div style={{ marginBottom: '32px' }}>
                    {/* Type Badge */}
                    <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '4px 10px',
                        backgroundColor: isVisual ? 'var(--blue-primary-100)' : 'var(--surface-lv1)',
                        color: isVisual ? 'var(--blue-primary-500)' : 'var(--text-secondary)',
                        borderRadius: 'var(--radius-4)',
                        fontSize: '11px',
                        fontWeight: 600,
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase',
                        marginBottom: '12px',
                    }}>
                        {(deliverable.type || 'document').replace(/_/g, ' ')}
                    </div>

                    {/* Title */}
                    <h1 style={{
                        fontSize: '28px',
                        fontWeight: 600,
                        color: 'var(--text-primary)',
                        marginBottom: '8px',
                        lineHeight: 1.3,
                        letterSpacing: '-0.02em',
                    }}>
                        {deliverable.title}
                    </h1>

                    {/* Meta */}
                    {deliverable.createdAt && (
                        <p style={{
                            fontSize: '13px',
                            color: 'var(--text-tertiary)',
                        }}>
                            Created {new Date(deliverable.createdAt).toLocaleDateString('en-US', {
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric',
                            })}
                        </p>
                    )}
                </div>

                {/* Summary Card (if available) */}
                {deliverable.summary && (
                    <div style={{
                        backgroundColor: 'var(--surface-pure)',
                        border: '1px solid var(--stroke-secondary)',
                        borderRadius: 'var(--radius-12)',
                        padding: '20px 24px',
                        marginBottom: '24px',
                    }}>
                        <p style={{
                            fontSize: '15px',
                            lineHeight: 1.7,
                            color: 'var(--text-secondary)',
                            margin: 0,
                        }}>
                            {deliverable.summary}
                        </p>
                    </div>
                )}

                {/* Main Content */}
                <div style={{
                    backgroundColor: 'var(--surface-pure)',
                    border: '1px solid var(--stroke-secondary)',
                    borderRadius: 'var(--radius-12)',
                    overflow: 'hidden',
                }}>
                    {contentType === 'svg' ? (
                        renderSvgContent()
                    ) : contentType === 'html' ? (
                        // HTML Content
                        <iframe
                            srcDoc={getCleanedHtml(deliverable.content || '')}
                            style={{
                                width: '100%',
                                minHeight: '200px',
                                border: 'none',
                                display: 'block',
                                backgroundColor: 'transparent',
                            }}
                            title={deliverable.title}
                            sandbox="allow-same-origin allow-scripts"
                            onLoad={(e) => {
                                const iframe = e.target as HTMLIFrameElement;
                                if (iframe.contentDocument) {
                                    const height = iframe.contentDocument.body.scrollHeight;
                                    iframe.style.height = `${height + 20}px`;
                                }
                            }}
                        />
                    ) : contentType === 'json' ? (
                        // JSON Content
                        <pre style={{
                            padding: '24px',
                            margin: 0,
                            fontSize: '13px',
                            lineHeight: 1.6,
                            color: 'var(--text-secondary)',
                            backgroundColor: '#f8f9fa',
                            overflow: 'auto',
                            fontFamily: 'SF Mono, Monaco, Consolas, monospace',
                        }}>
                            {deliverable.content}
                        </pre>
                    ) : (
                        // Markdown Content
                        <div style={{ padding: '32px' }}>
                            <div style={{
                                fontSize: '15px',
                                lineHeight: 1.8,
                                color: 'var(--text-secondary)',
                            }}>
                                <ReactMarkdown
                                    remarkPlugins={[remarkGfm]}
                                    components={{
                                        h1: ({ children }) => (
                                            <h1 style={{
                                                fontSize: '24px',
                                                fontWeight: 600,
                                                color: 'var(--text-primary)',
                                                marginTop: '32px',
                                                marginBottom: '16px',
                                                letterSpacing: '-0.02em',
                                            }}>{children}</h1>
                                        ),
                                        h2: ({ children }) => (
                                            <h2 style={{
                                                fontSize: '20px',
                                                fontWeight: 600,
                                                color: 'var(--text-primary)',
                                                marginTop: '28px',
                                                marginBottom: '14px',
                                                letterSpacing: '-0.01em',
                                            }}>{children}</h2>
                                        ),
                                        h3: ({ children }) => (
                                            <h3 style={{
                                                fontSize: '16px',
                                                fontWeight: 600,
                                                color: 'var(--text-primary)',
                                                marginTop: '24px',
                                                marginBottom: '12px',
                                            }}>{children}</h3>
                                        ),
                                        p: ({ children }) => (
                                            <p style={{
                                                marginBottom: '16px',
                                                color: 'var(--text-secondary)',
                                            }}>{children}</p>
                                        ),
                                        ul: ({ children }) => (
                                            <ul style={{
                                                marginBottom: '16px',
                                                paddingLeft: '24px',
                                                listStyleType: 'disc',
                                            }}>{children}</ul>
                                        ),
                                        ol: ({ children }) => (
                                            <ol style={{
                                                marginBottom: '16px',
                                                paddingLeft: '24px',
                                            }}>{children}</ol>
                                        ),
                                        li: ({ children }) => (
                                            <li style={{
                                                marginBottom: '8px',
                                                color: 'var(--text-secondary)',
                                            }}>{children}</li>
                                        ),
                                        strong: ({ children }) => (
                                            <strong style={{
                                                color: 'var(--text-primary)',
                                                fontWeight: 600,
                                            }}>{children}</strong>
                                        ),
                                        blockquote: ({ children }) => (
                                            <blockquote style={{
                                                borderLeft: '3px solid var(--blue-primary-500)',
                                                paddingLeft: '16px',
                                                marginLeft: 0,
                                                marginBottom: '16px',
                                                fontStyle: 'italic',
                                                color: 'var(--text-tertiary)',
                                            }}>{children}</blockquote>
                                        ),
                                        code: ({ children }) => (
                                            <code style={{
                                                backgroundColor: 'var(--surface-lv1)',
                                                padding: '2px 6px',
                                                borderRadius: '4px',
                                                fontSize: '13px',
                                                fontFamily: 'SF Mono, Monaco, Consolas, monospace',
                                            }}>{children}</code>
                                        ),
                                    }}
                                >
                                    {deliverable.content || '*No content available*'}
                                </ReactMarkdown>
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
