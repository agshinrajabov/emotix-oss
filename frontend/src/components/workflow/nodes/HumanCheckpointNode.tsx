'use client';

import { memo } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { PauseCircle, UserCheck } from 'lucide-react';
import styles from './HumanCheckpointNode.module.css';

export interface HumanCheckpointNodeData {
    id: string;
    label?: string;
    description?: string;
    status: 'pending' | 'waiting' | 'completed' | 'skipped';
}

export const HumanCheckpointNode = memo(function HumanCheckpointNode({ data, selected }: NodeProps) {
    const nodeData = data as unknown as HumanCheckpointNodeData;
    const { label, description, status } = nodeData;

    return (
        <div className={`${styles.checkpointNode} ${styles[status]} ${selected ? styles.selected : ''}`}>
            <Handle type="target" position={Position.Left} className={styles.handle} />

            <div className={styles.content}>
                <div className={styles.iconWrapper}>
                    {status === 'waiting' ? (
                        <PauseCircle size={20} className={styles.pauseIcon} />
                    ) : (
                        <UserCheck size={20} className={styles.checkIcon} />
                    )}
                </div>
                <div className={styles.info}>
                    <div className={styles.title}>{label || 'Human Review'}</div>
                    {description && <div className={styles.description}>{description}</div>}
                </div>
            </div>

            <Handle type="source" position={Position.Right} className={styles.handle} />
        </div>
    );
});

export default HumanCheckpointNode;
