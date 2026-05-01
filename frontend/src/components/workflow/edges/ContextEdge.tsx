'use client';

import { memo } from 'react';
import { BaseEdge, EdgeProps, getBezierPath, EdgeLabelRenderer } from '@xyflow/react';
import { useRouter } from 'next/navigation';
import { FileText, ExternalLink } from 'lucide-react';
import styles from './ContextEdge.module.css';

export interface ContextEdgeData {
    label?: string;
    onContextClick?: () => void;
    deliverable?: {
        id: string;
        type: string;
        title: string;
    };
    projectId?: string;
    deliverableCount?: number;
}

export const ContextEdge = memo(function ContextEdge({
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    animated,
    data,
    style = {},
}: EdgeProps) {
    const router = useRouter();
    const [edgePath, labelX, labelY] = getBezierPath({
        sourceX,
        sourceY,
        sourcePosition,
        targetX,
        targetY,
        targetPosition,
    });

    // Cast data to our expected type
    const edgeData = data as ContextEdgeData | undefined;

    const handleDeliverableClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        // Get deliverable ID - could be a string ID or an object
        const deliverableId = typeof edgeData?.deliverable?.id === 'string'
            ? edgeData.deliverable.id
            : (edgeData as any)?.deliverableIds?.[0];

        if (deliverableId && edgeData?.projectId) {
            // Navigate directly to this edge's deliverable (not all deliverables)
            router.push(`/office/${edgeData.projectId}/deliverable?id=${deliverableId}`);
        } else {
            // Fallback: open context panel (but this shouldn't happen if deliverable exists)
            edgeData?.onContextClick?.();
        }
    };

    return (
        <>
            <BaseEdge
                id={id}
                path={edgePath}
                style={{
                    ...style,
                    stroke: animated ? 'var(--info)' : 'var(--stone)',
                    strokeWidth: 2,
                    strokeOpacity: 0.8,
                }}
                className={animated ? styles.animatedEdge : styles.edge}
            />
            <EdgeLabelRenderer>
                <div
                    className={styles.edgeLabel}
                    style={{
                        position: 'absolute',
                        transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
                        pointerEvents: 'all',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        zIndex: 10,
                    }}
                    title={edgeData?.deliverable ? `View ${edgeData.deliverable.title}` : "View Context"}
                    onClick={handleDeliverableClick}
                >
                    {edgeData?.deliverable ? (
                        <>
                            <FileText size={10} />
                            <span>
                                {edgeData.deliverable.type.replace(/_/g, ' ')}
                                {edgeData.deliverableCount && edgeData.deliverableCount > 1 ? ` (+${edgeData.deliverableCount - 1})` : ''}
                            </span>
                            <ExternalLink size={8} style={{ opacity: 0.7 }} />
                        </>
                    ) : (
                        <>
                            <span>📦 {edgeData?.label || 'context'}</span>
                        </>
                    )}
                </div>
            </EdgeLabelRenderer>
        </>
    );
});

export default ContextEdge;
