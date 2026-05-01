'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, MessageSquare, Grid3X3 } from 'lucide-react';
import styles from './SlideDeckViewer.module.css';

interface Slide {
    id: string;
    title: string;
    content?: string;
    bullets?: string[];
    notes?: string;
    layout: 'title' | 'content' | 'comparison' | 'image' | 'closing' | 'stats' | 'bullets' | 'team' | 'cta';
}

interface SlideDeckData {
    title: string;
    theme?: string;
    slides: Slide[];
}

interface SlideDeckViewerProps {
    data: SlideDeckData;
    downloadFormats?: string[];
}

export const SlideDeckViewer: React.FC<SlideDeckViewerProps> = ({ data }) => {
    const [currentSlide, setCurrentSlide] = useState(0);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [showNotes, setShowNotes] = useState(false);
    const [showThumbnails, setShowThumbnails] = useState(true);

    const { slides, title } = data;
    const totalSlides = slides.length;

    // Keyboard navigation
    const handleKeyDown = useCallback((e: KeyboardEvent) => {
        switch (e.key) {
            case 'ArrowRight':
            case ' ':
                if (currentSlide < totalSlides - 1) {
                    setCurrentSlide(prev => prev + 1);
                }
                break;
            case 'ArrowLeft':
                if (currentSlide > 0) {
                    setCurrentSlide(prev => prev - 1);
                }
                break;
            case 'Escape':
                setIsFullscreen(false);
                break;
            case 'f':
            case 'F':
                setIsFullscreen(prev => !prev);
                break;
        }
    }, [currentSlide, totalSlides]);

    useEffect(() => {
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleKeyDown]);

    const goToSlide = (index: number) => {
        setCurrentSlide(Math.max(0, Math.min(index, totalSlides - 1)));
    };

    const currentSlideData = slides[currentSlide];

    // Parse newline-separated content into bullet items
    const parseContentLines = (content?: string): string[] => {
        if (!content) return [];
        return content.split('\n').map(l => l.trim()).filter(Boolean);
    };

    const renderSlideContent = (slide: Slide) => {
        const bullets = slide.bullets || parseContentLines(slide.content);
        const hasBullets = bullets.length > 1;

        switch (slide.layout) {
            case 'title':
                return (
                    <div className={styles.slideTitle}>
                        <h1>{slide.title}</h1>
                        {slide.content && <p>{slide.content}</p>}
                    </div>
                );

            case 'stats':
            case 'bullets':
            case 'team':
                return (
                    <div className={styles.slideContent}>
                        <h2>{slide.title}</h2>
                        {hasBullets ? (
                            <ul className={styles.slideBullets}>
                                {bullets.map((bullet, idx) => (
                                    <li key={idx}>{bullet}</li>
                                ))}
                            </ul>
                        ) : (
                            slide.content && <p>{slide.content}</p>
                        )}
                    </div>
                );

            case 'cta':
            case 'closing':
                return (
                    <div className={styles.slideTitle}>
                        <h1>{slide.title}</h1>
                        {slide.content && <p>{slide.content}</p>}
                    </div>
                );

            case 'content':
            default:
                return (
                    <div className={styles.slideContent}>
                        <h2>{slide.title}</h2>
                        {hasBullets ? (
                            <ul className={styles.slideBullets}>
                                {bullets.map((bullet, idx) => (
                                    <li key={idx}>{bullet}</li>
                                ))}
                            </ul>
                        ) : (
                            slide.content && <p>{slide.content}</p>
                        )}
                    </div>
                );
        }
    };

    return (
        <div className={`${styles.container} ${isFullscreen ? styles.containerFullscreen : ''}`}>
            {/* Header */}
            <div className={styles.header}>
                <div>
                    <h2 className={styles.title}>{title}</h2>
                    <span className={styles.slideCounter}>
                        Slide {currentSlide + 1} of {totalSlides}
                    </span>
                </div>

                <div className={styles.headerActions}>
                    <button
                        className={`${styles.actionBtn} ${showThumbnails ? styles.actionBtnActive : ''}`}
                        onClick={() => setShowThumbnails(!showThumbnails)}
                        title="Toggle thumbnails"
                    >
                        <Grid3X3 size={18} />
                    </button>
                    <button
                        className={`${styles.actionBtn} ${showNotes ? styles.actionBtnActive : ''}`}
                        onClick={() => setShowNotes(!showNotes)}
                        title="Toggle speaker notes"
                    >
                        <MessageSquare size={18} />
                    </button>
                    <button
                        className={styles.actionBtn}
                        onClick={() => setIsFullscreen(!isFullscreen)}
                        title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                    >
                        {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                    </button>
                </div>
            </div>

            {/* Main Stage */}
            <div className={`${styles.stage} ${isFullscreen ? styles.stageFullscreen : ''}`}>
                <div className={styles.slideContainer}>
                    {/* Navigation Arrows */}
                    <button
                        className={`${styles.navArrow} ${styles.navArrowLeft}`}
                        onClick={() => goToSlide(currentSlide - 1)}
                        disabled={currentSlide === 0}
                    >
                        <ChevronLeft size={24} />
                    </button>

                    {/* Slide */}
                    <div className={styles.slide}>
                        {renderSlideContent(currentSlideData)}
                    </div>

                    <button
                        className={`${styles.navArrow} ${styles.navArrowRight}`}
                        onClick={() => goToSlide(currentSlide + 1)}
                        disabled={currentSlide === totalSlides - 1}
                    >
                        <ChevronRight size={24} />
                    </button>

                    {/* Keyboard hint */}
                    <div className={styles.keyboardHint}>
                        <kbd>←</kbd> <kbd>→</kbd> Navigate • <kbd>F</kbd> Fullscreen
                    </div>
                </div>
            </div>

            {/* Thumbnail Strip */}
            {showThumbnails && (
                <div className={styles.thumbnails}>
                    {slides.map((slide, index) => (
                        <button
                            key={slide.id}
                            className={`${styles.thumbnail} ${currentSlide === index ? styles.thumbnailActive : ''}`}
                            onClick={() => goToSlide(index)}
                        >
                            {index + 1}
                        </button>
                    ))}
                </div>
            )}

            {/* Speaker Notes */}
            {showNotes && currentSlideData.notes && (
                <div className={styles.notesPanel}>
                    <h4 className={styles.notesHeader}>Speaker Notes</h4>
                    <p className={styles.notesContent}>{currentSlideData.notes}</p>
                </div>
            )}
        </div>
    );
};
