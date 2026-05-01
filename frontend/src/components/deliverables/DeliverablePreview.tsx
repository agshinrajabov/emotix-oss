'use client';

import React, { useState } from 'react';
import {
    ChevronLeft,
    ChevronRight,
    Download,
    Maximize2,
    Copy,
    Check,
    FileText
} from 'lucide-react';
import { getDeliverableTypeConfig } from '@/lib/deliverableTypeUtils';
import styles from './DeliverablePreview.module.css';

interface DeliverablePreviewProps {
    type: string;
    title: string;
    content: {
        data?: any;
        formats?: {
            svg?: string;
            html?: string;
            markdown?: string;
            code?: {
                files: { filename: string; content: string; language: string }[];
                entryPoint?: string;
            };
            slides?: {
                slides: { title: string; content: string; notes?: string }[];
                totalSlides: number;
            };
        };
    };
    onClose?: () => void;
    onExport?: (format: string) => void;
}

export const DeliverablePreview: React.FC<DeliverablePreviewProps> = ({
    type,
    title,
    content,
    onClose: _onClose,
    onExport,
}) => {
    const config = getDeliverableTypeConfig(type);
    const [currentSlide, setCurrentSlide] = useState(0);
    const [currentFile, setCurrentFile] = useState(0);
    const [copied, setCopied] = useState(false);

    const formats = content.formats || {};

    // Determine which preview to show
    const renderPreview = () => {
        // 1. Slides Preview
        if (formats.slides) {
            const slides = formats.slides.slides || [];
            return (
                <div className={styles.slidesPreview}>
                    <div className={styles.slideViewer}>
                        <div className={styles.slideContent}>
                            <h3>{slides[currentSlide]?.title}</h3>
                            <div
                                className={styles.slideBody}
                                dangerouslySetInnerHTML={{
                                    __html: slides[currentSlide]?.content || ''
                                }}
                            />
                        </div>
                    </div>

                    {/* Slide Navigation */}
                    <div className={styles.slideNav}>
                        <button
                            disabled={currentSlide === 0}
                            onClick={() => setCurrentSlide(s => s - 1)}
                            className={styles.navBtn}
                        >
                            <ChevronLeft size={20} />
                        </button>
                        <span className={styles.slideCounter}>
                            {currentSlide + 1} / {slides.length}
                        </span>
                        <button
                            disabled={currentSlide === slides.length - 1}
                            onClick={() => setCurrentSlide(s => s + 1)}
                            className={styles.navBtn}
                        >
                            <ChevronRight size={20} />
                        </button>
                    </div>

                    {/* Speaker Notes */}
                    {slides[currentSlide]?.notes && (
                        <div className={styles.speakerNotes}>
                            <strong>Speaker Notes:</strong>
                            <p>{slides[currentSlide].notes}</p>
                        </div>
                    )}
                </div>
            );
        }

        // 2. Code Preview
        if (formats.code) {
            const files = formats.code.files || [];
            const currentFileData = files[currentFile];

            return (
                <div className={styles.codePreview}>
                    {/* File Tabs */}
                    <div className={styles.fileTabs}>
                        {files.map((file, idx) => (
                            <button
                                key={file.filename}
                                className={`${styles.fileTab} ${idx === currentFile ? styles.active : ''}`}
                                onClick={() => setCurrentFile(idx)}
                            >
                                {file.filename}
                            </button>
                        ))}
                    </div>

                    {/* Code Viewer */}
                    <div className={styles.codeViewer}>
                        <div className={styles.codeHeader}>
                            <span className={styles.language}>{currentFileData?.language}</span>
                            <button
                                className={styles.copyBtn}
                                onClick={() => {
                                    navigator.clipboard.writeText(currentFileData?.content || '');
                                    setCopied(true);
                                    setTimeout(() => setCopied(false), 2000);
                                }}
                            >
                                {copied ? <Check size={14} /> : <Copy size={14} />}
                                {copied ? 'Copied!' : 'Copy'}
                            </button>
                        </div>
                        <pre className={styles.codeContent}>
                            <code>{currentFileData?.content}</code>
                        </pre>
                    </div>
                </div>
            );
        }

        // 3. SVG Preview
        if (formats.svg) {
            return (
                <div className={styles.svgPreview}>
                    <div
                        className={styles.svgContainer}
                        dangerouslySetInnerHTML={{ __html: formats.svg }}
                    />
                </div>
            );
        }

        // 4. HTML Preview
        if (formats.html) {
            return (
                <div className={styles.htmlPreview}>
                    <iframe
                        srcDoc={formats.html}
                        className={styles.htmlFrame}
                        sandbox="allow-scripts"
                        title={title}
                    />
                </div>
            );
        }

        // 5. Markdown Preview
        if (formats.markdown) {
            return (
                <div className={styles.markdownPreview}>
                    <pre className={styles.markdownContent}>{formats.markdown}</pre>
                </div>
            );
        }

        // 6. Fallback - JSON/Raw Data
        return (
            <div className={styles.jsonPreview}>
                <FileText size={48} className={styles.fallbackIcon} />
                <p>Preview not available for this type</p>
                {content.data && (
                    <pre className={styles.jsonContent}>
                        {JSON.stringify(content.data, null, 2)}
                    </pre>
                )}
            </div>
        );
    };

    return (
        <div className={styles.preview}>
            {/* Header */}
            <div className={styles.header}>
                <div className={styles.headerLeft}>
                    <span
                        className={styles.typeLabel}
                        style={{ color: config.color, backgroundColor: config.bgColor }}
                    >
                        {config.label}
                    </span>
                    <h2 className={styles.title}>{title}</h2>
                </div>
                <div className={styles.headerActions}>
                    <button
                        className={styles.actionBtn}
                        onClick={() => onExport?.('pdf')}
                    >
                        <Download size={16} />
                        Export
                    </button>
                    <button className={styles.actionBtn}>
                        <Maximize2 size={16} />
                    </button>
                </div>
            </div>

            {/* Preview Content */}
            <div className={styles.content}>
                {renderPreview()}
            </div>
        </div>
    );
};

export default DeliverablePreview;
