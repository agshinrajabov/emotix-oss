'use client';

import React, { useState } from 'react';
import { ChevronLeft, ExternalLink, FileText, Lightbulb, BookOpen, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import styles from './SupportingPanel.module.css';

interface Resource {
    title: string;
    url?: string;
    type: string;
}

interface Analysis {
    title: string;
    content: string;
}

interface SupportingPanelProps {
    resources?: Resource[];
    methodology?: string;
    analysis?: Analysis[];
    recommendations?: string[];
    isOpen: boolean;
    onToggle: () => void;
}

type TabType = 'resources' | 'methodology' | 'analysis';

export const SupportingPanel: React.FC<SupportingPanelProps> = ({
    resources = [],
    methodology,
    analysis = [],
    recommendations = [],
    isOpen,
    onToggle,
}) => {
    const [activeTab, setActiveTab] = useState<TabType>('resources');

    // Count available content sections
    const hasResources = resources.length > 0;
    const hasMethodology = !!methodology;
    const hasAnalysis = analysis.length > 0 || recommendations.length > 0;

    const getResourceIcon = (type: string) => {
        switch (type) {
            case 'source':
            case 'url':
                return <ExternalLink size={16} />;
            default:
                return <FileText size={16} />;
        }
    };

    const renderContent = () => {
        switch (activeTab) {
            case 'resources':
                return hasResources ? (
                    <div>
                        {resources.map((resource) => (
                            <a
                                key={`${resource.type}-${resource.url}`}
                                href={resource.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={styles.resourceCard}
                            >
                                <div className={styles.resourceIcon}>
                                    {getResourceIcon(resource.type)}
                                </div>
                                <div className={styles.resourceInfo}>
                                    <p className={styles.resourceTitle}>{resource.title}</p>
                                    <span className={styles.resourceType}>{resource.type}</span>
                                </div>
                            </a>
                        ))}
                    </div>
                ) : (
                    <div className={styles.emptyState}>
                        <FileText size={32} />
                        <p>No resources available</p>
                    </div>
                );

            case 'methodology':
                return hasMethodology ? (
                    <div className={styles.methodologyContent}>
                        {methodology}
                    </div>
                ) : (
                    <div className={styles.emptyState}>
                        <BookOpen size={32} />
                        <p>No methodology documented</p>
                    </div>
                );

            case 'analysis':
                return hasAnalysis ? (
                    <div>
                        {analysis.map((item, index) => (
                            <div key={index} className={styles.analysisCard}>
                                <h3 className={styles.analysisTitle}>
                                    <Lightbulb size={16} style={{ color: 'var(--blue-primary-500)' }} />
                                    {item.title}
                                </h3>
                                <p className={styles.analysisContent}>{item.content}</p>
                            </div>
                        ))}
                        {recommendations.map((rec, index) => (
                            <div key={`rec-${index}`} className={styles.analysisCard}>
                                <h3 className={styles.analysisTitle}>
                                    <Lightbulb size={16} style={{ color: '#f59e0b' }} />
                                    Recommendation
                                </h3>
                                <p className={styles.analysisContent}>{rec}</p>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className={styles.emptyState}>
                        <Lightbulb size={32} />
                        <p>No analysis available</p>
                    </div>
                );
        }
    };

    return (
        <>
            {/* Toggle Button (when panel is closed) */}
            <AnimatePresence>
                {!isOpen && (
                    <motion.button
                        initial={{ x: 20, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        exit={{ x: 20, opacity: 0 }}
                        className={styles.toggleButton}
                        onClick={onToggle}
                        title="Show Supporting Content"
                    >
                        <ChevronLeft size={20} />
                    </motion.button>
                )}
            </AnimatePresence>

            {/* Panel */}
            <AnimatePresence>
                {isOpen && (
                    <div className={styles.panelOverlay}>
                        <motion.div
                            initial={{ x: 384 }}
                            animate={{ x: 0 }}
                            exit={{ x: 384 }}
                            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                            className={styles.panel}
                        >
                            {/* Header */}
                            <div className={styles.panelHeader}>
                                <h3 className={styles.panelTitle}>Supporting Content</h3>
                                <button className={styles.closeButton} onClick={onToggle}>
                                    <X size={18} />
                                </button>
                            </div>

                            {/* Tabs */}
                            <div className={styles.tabs}>
                                <button
                                    className={`${styles.tab} ${activeTab === 'resources' ? styles.tabActive : ''}`}
                                    onClick={() => setActiveTab('resources')}
                                >
                                    Resources {hasResources && `(${resources.length})`}
                                </button>
                                <button
                                    className={`${styles.tab} ${activeTab === 'methodology' ? styles.tabActive : ''}`}
                                    onClick={() => setActiveTab('methodology')}
                                >
                                    Methodology
                                </button>
                                <button
                                    className={`${styles.tab} ${activeTab === 'analysis' ? styles.tabActive : ''}`}
                                    onClick={() => setActiveTab('analysis')}
                                >
                                    Analysis
                                </button>
                            </div>

                            {/* Content */}
                            <div className={styles.panelContent}>
                                {renderContent()}
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </>
    );
};
