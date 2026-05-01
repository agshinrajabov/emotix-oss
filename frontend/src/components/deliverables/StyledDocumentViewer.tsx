'use client';

import React from 'react';
import { FileText, CheckCircle2, Target, Lightbulb, BookOpen, Download } from 'lucide-react';

interface StyledDocumentViewerProps {
    content: string;
    title?: string;
    onExportPDF?: () => void;
}

/**
 * Styled Document Viewer
 * Renders markdown content as beautiful, design-system-styled sections
 * - No raw markdown display
 * - Cards for each section
 * - Icons for different section types
 * - Clean typography
 */
export function StyledDocumentViewer({ content, title, onExportPDF }: StyledDocumentViewerProps) {
    // Parse content into sections
    const sections = parseContentToSections(content);

    return (
        <div style={{
            backgroundColor: '#fff',
            borderRadius: 12,
            overflow: 'hidden',
        }}>
            {/* Document Header */}
            {title && (
                <div style={{
                    padding: '20px 24px',
                    borderBottom: '1px solid #e7e7e9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#f8f9ff',
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <FileText style={{ width: 24, height: 24, color: '#6172f3' }} />
                        <h1 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: '#0f1013' }}>
                            {title}
                        </h1>
                    </div>
                    {onExportPDF && (
                        <button
                            onClick={onExportPDF}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '8px 16px',
                                backgroundColor: '#0f1013',
                                color: '#fff',
                                border: 'none',
                                borderRadius: 6,
                                cursor: 'pointer',
                                fontSize: 13,
                                fontWeight: 500,
                            }}
                        >
                            <Download style={{ width: 14, height: 14 }} />
                            Export PDF
                        </button>
                    )}
                </div>
            )}

            {/* Document Sections */}
            <div style={{ padding: 24 }}>
                {sections.map((section, index) => (
                    <DocumentSection key={index} section={section} />
                ))}
            </div>
        </div>
    );
}

interface Section {
    type: 'executive' | 'goals' | 'action' | 'content' | 'conclusion';
    heading: string;
    items: string[];
}

function DocumentSection({ section }: { section: Section }) {
    const config = getSectionConfig(section.type, section.heading);

    return (
        <div style={{
            marginBottom: 20,
            backgroundColor: config.bgColor,
            borderRadius: 12,
            border: `1px solid ${config.borderColor}`,
            overflow: 'hidden',
        }}>
            {/* Section Header */}
            <div style={{
                padding: '14px 20px',
                borderBottom: `1px solid ${config.borderColor}`,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
            }}>
                <config.icon style={{ width: 18, height: 18, color: config.iconColor }} />
                <h2 style={{
                    margin: 0,
                    fontSize: 15,
                    fontWeight: 600,
                    color: '#0f1013',
                }}>
                    {section.heading}
                </h2>
            </div>

            {/* Section Content */}
            <div style={{ padding: '16px 20px' }}>
                {section.items.map((item, i) => {
                    // Check if it's a numbered item
                    const numberedMatch = item.match(/^(\d+)\.\s+(.+)$/);
                    // Check if it's a bullet
                    const isBullet = item.startsWith('- ') || item.startsWith('• ');
                    // Check if it's a sub-heading (bold)
                    const boldMatch = item.match(/^\*\*(.+?)\*\*:?\s*(.*)$/);

                    if (numberedMatch) {
                        return (
                            <div key={i} style={{
                                display: 'flex',
                                gap: 12,
                                marginBottom: 12,
                                alignItems: 'flex-start',
                            }}>
                                <span style={{
                                    width: 24,
                                    height: 24,
                                    borderRadius: '50%',
                                    backgroundColor: config.iconColor,
                                    color: '#fff',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: 12,
                                    fontWeight: 600,
                                    flexShrink: 0,
                                }}>
                                    {numberedMatch[1]}
                                </span>
                                <span style={{ fontSize: 14, color: '#374151', lineHeight: 1.6 }}>
                                    {numberedMatch[2]}
                                </span>
                            </div>
                        );
                    }

                    if (isBullet) {
                        return (
                            <div key={i} style={{
                                display: 'flex',
                                gap: 10,
                                marginBottom: 8,
                                paddingLeft: 4,
                            }}>
                                <span style={{
                                    color: config.iconColor,
                                    fontWeight: 700,
                                    marginTop: 2,
                                }}>•</span>
                                <span style={{ fontSize: 14, color: '#374151', lineHeight: 1.6 }}>
                                    {item.replace(/^[-•]\s+/, '')}
                                </span>
                            </div>
                        );
                    }

                    if (boldMatch) {
                        return (
                            <div key={i} style={{ marginBottom: 12 }}>
                                <span style={{
                                    fontWeight: 600,
                                    color: '#0f1013',
                                    fontSize: 14,
                                }}>
                                    {boldMatch[1]}:
                                </span>
                                {boldMatch[2] && (
                                    <span style={{ fontSize: 14, color: '#374151', marginLeft: 4 }}>
                                        {boldMatch[2]}
                                    </span>
                                )}
                            </div>
                        );
                    }

                    // Regular paragraph
                    if (item.trim()) {
                        return (
                            <p key={i} style={{
                                margin: '0 0 10px 0',
                                fontSize: 14,
                                color: '#374151',
                                lineHeight: 1.7,
                            }}>
                                {item}
                            </p>
                        );
                    }

                    return null;
                })}
            </div>
        </div>
    );
}

function getSectionConfig(_type: string, heading: string) {
    const lower = heading.toLowerCase();

    if (lower.includes('summary') || lower.includes('overview') || lower.includes('executive')) {
        return {
            icon: BookOpen,
            bgColor: '#f8f9ff',
            borderColor: '#e0e7ff',
            iconColor: '#6172f3',
        };
    }

    if (lower.includes('action') || lower.includes('next step') || lower.includes('todo')) {
        return {
            icon: CheckCircle2,
            bgColor: '#f0fdf4',
            borderColor: '#bbf7d0',
            iconColor: '#16a34a',
        };
    }

    if (lower.includes('goal') || lower.includes('objective') || lower.includes('target')) {
        return {
            icon: Target,
            bgColor: '#fef3c7',
            borderColor: '#fcd34d',
            iconColor: '#d97706',
        };
    }

    if (lower.includes('recommendation') || lower.includes('insight') || lower.includes('key')) {
        return {
            icon: Lightbulb,
            bgColor: '#fdf4ff',
            borderColor: '#f5d0fe',
            iconColor: '#a855f7',
        };
    }

    // Default
    return {
        icon: FileText,
        bgColor: '#ffffff',
        borderColor: '#e7e7e9',
        iconColor: '#636466',
    };
}

function parseContentToSections(content: string): Section[] {
    const lines = content.split('\n');
    const sections: Section[] = [];
    let currentSection: Section | null = null;

    for (const line of lines) {
        const trimmed = line.trim();

        // Skip empty lines and separators
        if (!trimmed || trimmed === '---' || trimmed.startsWith('*Generated:')) {
            continue;
        }

        // Check for heading (# or ##)
        const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
        if (headingMatch) {
            // Save previous section
            if (currentSection && currentSection.items.length > 0) {
                sections.push(currentSection);
            }

            const heading = headingMatch[1].replace(/[#*_]/g, '').trim();
            const type = categorizeSection(heading);

            currentSection = {
                type,
                heading,
                items: [],
            };
            continue;
        }

        // Add content to current section
        if (currentSection) {
            // Skip duplicate headings in content
            if (!trimmed.startsWith('**📋')) {
                currentSection.items.push(trimmed);
            }
        } else {
            // Content before first heading - create intro section
            currentSection = {
                type: 'content',
                heading: 'Overview',
                items: [trimmed],
            };
        }
    }

    // Save last section
    if (currentSection && currentSection.items.length > 0) {
        sections.push(currentSection);
    }

    // Remove duplicate sections (e.g., two "Executive Summary")
    const uniqueSections = sections.filter((section, index, self) =>
        index === self.findIndex(s => s.heading === section.heading)
    );

    return uniqueSections;
}

function categorizeSection(heading: string): Section['type'] {
    const lower = heading.toLowerCase();

    if (lower.includes('summary') || lower.includes('overview') || lower.includes('introduction')) {
        return 'executive';
    }
    if (lower.includes('goal') || lower.includes('objective')) {
        return 'goals';
    }
    if (lower.includes('action') || lower.includes('next') || lower.includes('todo') || lower.includes('conclusion')) {
        return 'action';
    }

    return 'content';
}

export default StyledDocumentViewer;
