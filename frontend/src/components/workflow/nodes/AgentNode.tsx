'use client';

import { memo } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { CheckCircle2, Clock, XCircle, AlertCircle } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import styles from './AgentNode.module.css';

export interface AgentNodeData {
    id: string;
    agentRole: string;
    taskTemplate?: {
        title: string;
        description: string;
        toolHint?: string;
    };
    status: 'pending' | 'running' | 'completed' | 'failed' | 'waiting' | 'skipped';
    agent?: {
        id: string;
        name: string;
        role: string;
        color?: string;
    };
    deliverables: string[];
    isHumanCheckpoint?: boolean;
}

export const AgentNode = memo(function AgentNode({ data, selected }: NodeProps) {
    const nodeData = data as unknown as AgentNodeData;
    const { agent, status, taskTemplate, deliverables = [], isHumanCheckpoint, agentRole } = nodeData;

    const getStatusIcon = () => {
        switch (status) {
            case 'running':
                return <InlineSpinner size="md" />;
            case 'completed':
                return <CheckCircle2 size={16} className={styles.completedIcon} />;
            case 'waiting':
            case 'pending':
                return <Clock size={16} className={styles.waitingIcon} />;
            case 'failed':
                return <XCircle size={16} className={styles.failedIcon} />;
            default:
                return <AlertCircle size={16} className={styles.defaultIcon} />;
        }
    };

    const getStatusLabel = () => {
        switch (status) {
            case 'running':
                return 'Working...';
            case 'completed':
                return 'Done';
            case 'waiting':
                return 'Waiting';
            case 'pending':
                return 'Pending';
            case 'failed':
                return 'Failed';
            case 'skipped':
                return 'Skipped';
            default:
                return status;
        }
    };

    return (
        <div
            className={`${styles.agentNode} ${styles[`status-${status}`]} ${selected ? styles.selected : ''
                } ${isHumanCheckpoint ? styles.checkpoint : ''}`}
        >
            {/* Input Handle */}
            <Handle
                type="target"
                position={Position.Left}
                className={styles.handleInput}
            />

            {/* Status Badge */}
            <div className={styles.statusBadge}>
                {getStatusIcon()}
                <span>{getStatusLabel()}</span>
            </div>

            {/* Agent Info */}
            <div className={styles.agentInfo}>
                <div
                    className={styles.agentAvatar}
                    style={{ backgroundColor: agent?.color || 'var(--accent)' }}
                >
                    {(agent?.name?.[0] || agentRole?.[0] || '?').toUpperCase()}
                </div>
                <div className={styles.agentDetails}>
                    <div className={styles.agentName}>
                        {agent?.name || agentRole || 'Unknown Agent'}
                    </div>
                    <div className={styles.agentRole}>
                        {agent?.role || agentRole}
                    </div>
                </div>
            </div>

            {/* Task Info */}
            {taskTemplate && (
                <div className={styles.taskInfo}>
                    <div className={styles.taskTitle}>{taskTemplate.title}</div>
                    {taskTemplate.toolHint && (
                        <div className={styles.toolHint}>🛠️ {taskTemplate.toolHint}</div>
                    )}
                </div>
            )}

            {/* Deliverables Count - with pulse animation and click to view */}
            {deliverables.length > 0 && (
                <div
                    className={styles.deliverables}
                    onClick={(e) => {
                        e.stopPropagation();
                        // Emit custom event to open deliverables panel
                        window.dispatchEvent(new CustomEvent('view-agent-deliverables', {
                            detail: { agentId: agent?.id || nodeData.id, deliverables }
                        }));
                    }}
                    title="Click to view deliverables"
                >
                    <span className={styles.deliverablesDot} />
                    📄 {deliverables.length} deliverable{deliverables.length > 1 ? 's' : ''}
                </div>
            )}

            {/* Human Checkpoint Indicator */}
            {isHumanCheckpoint && (
                <div className={styles.checkpointBadge}>
                    👤 Human Review
                </div>
            )}

            {/* Output Handle */}
            <Handle
                type="source"
                position={Position.Right}
                className={styles.handleOutput}
            />
        </div>
    );
});

export default AgentNode;
