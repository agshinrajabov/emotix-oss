'use client';

import React from 'react';
import { Download, Eye, ExternalLink } from 'lucide-react';
import { getDeliverableTypeConfig, EXPORT_FORMAT_CONFIG } from '@/lib/deliverableTypeUtils';
import styles from './DeliverableCard.module.css';

interface DeliverableCardProps {
    id: string;
    type: string;
    title: string;
    description?: string;
    thumbnail?: string;
    status?: 'draft' | 'final' | 'reviewed';
    exportFormats?: string[];
    createdAt?: string;
    onClick?: () => void;
    onExport?: (format: string) => void;
    onPreview?: () => void;
    compact?: boolean;  // For grid views
}

export const DeliverableCard: React.FC<DeliverableCardProps> = ({
    id: _id,
    type,
    title,
    description,
    thumbnail,
    status = 'final',
    exportFormats = ['pdf', 'html'],
    createdAt,
    onClick,
    onExport,
    onPreview,
    compact = false,
}) => {
    const config = getDeliverableTypeConfig(type);
    const IconComponent = config.icon;

    const handleExport = (e: React.MouseEvent, format: string) => {
        e.stopPropagation();
        onExport?.(format);
    };

    const handlePreview = (e: React.MouseEvent) => {
        e.stopPropagation();
        onPreview?.();
    };

    return (
        <div
            className={`${styles.card} ${compact ? styles.compact : ''}`}
            onClick={onClick}
            data-type={type}
            data-category={config.category}
        >
            {/* Status Badge */}
            <div className={`${styles.statusBadge} ${styles[status]}`}>
                {status === 'reviewed' ? '✓ Reviewed' : status}
            </div>

            {/* Thumbnail or Icon */}
            <div
                className={styles.thumbnail}
                style={{ backgroundColor: config.bgColor }}
            >
                {thumbnail ? (
                    <img src={thumbnail} alt={title} className={styles.thumbnailImg} />
                ) : (
                    <IconComponent
                        size={compact ? 32 : 48}
                        strokeWidth={1.5}
                        style={{ color: config.color }}
                    />
                )}
            </div>

            {/* Content */}
            <div className={styles.content}>
                {/* Type Label */}
                <span
                    className={styles.typeLabel}
                    style={{ color: config.color, backgroundColor: config.bgColor }}
                >
                    {config.label}
                </span>

                {/* Title */}
                <h4 className={styles.title}>{title}</h4>

                {/* Description (only in full mode) */}
                {!compact && description && (
                    <p className={styles.description}>{description}</p>
                )}

                {/* Meta Info */}
                {createdAt && !compact && (
                    <span className={styles.meta}>
                        {new Date(createdAt).toLocaleDateString()}
                    </span>
                )}
            </div>

            {/* Actions */}
            <div className={styles.actions}>
                {/* Preview Button */}
                <button
                    className={styles.actionBtn}
                    onClick={handlePreview}
                    title="Preview"
                >
                    <Eye size={16} />
                </button>

                {/* Export Dropdown */}
                {exportFormats.length > 0 && (
                    <div className={styles.exportDropdown}>
                        <button className={styles.actionBtn} title="Export">
                            <Download size={16} />
                        </button>
                        <div className={styles.exportMenu}>
                            {exportFormats.map((format) => {
                                const formatConfig = EXPORT_FORMAT_CONFIG[format];
                                const FormatIcon = formatConfig?.icon || Download;
                                return (
                                    <button
                                        key={format}
                                        className={styles.exportOption}
                                        onClick={(e) => handleExport(e, format)}
                                    >
                                        <FormatIcon size={14} />
                                        <span>{formatConfig?.label || format.toUpperCase()}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Open in new tab */}
                <button
                    className={styles.actionBtn}
                    title="Open"
                >
                    <ExternalLink size={16} />
                </button>
            </div>
        </div>
    );
};

export default DeliverableCard;
