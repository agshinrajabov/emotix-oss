'use client';

import { memo } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import styles from './StartEndNode.module.css';

export interface StartEndNodeData {
    type: 'start' | 'end';
    label?: string;
}

export const StartEndNode = memo(function StartEndNode({ data, selected }: NodeProps) {
    const nodeData = data as unknown as StartEndNodeData;
    const { type, label } = nodeData;
    const isStart = type === 'start';

    return (
        <div className={`${styles.node} ${styles[type]} ${selected ? styles.selected : ''}`}>
            {!isStart && (
                <Handle type="target" position={Position.Left} className={styles.handle} />
            )}

            <div className={styles.content}>
                {label || (isStart ? 'Start' : 'End')}
            </div>

            {isStart && (
                <Handle type="source" position={Position.Right} className={styles.handle} />
            )}
        </div>
    );
});

export default StartEndNode;
