'use client';

import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { Task } from '@/types';
import { TaskCard } from './TaskCard';
import { GripVertical } from 'lucide-react';

interface DraggableTaskCardProps {
    task: Task;
    workspaceId: string;
    onClick?: () => void;
}

export function DraggableTaskCard({
    task,
    workspaceId,
    onClick,
}: DraggableTaskCardProps) {
    const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
        id: task.id,
        data: {
            task,
            status: task.status,
        },
    });

    const style = {
        transform: CSS.Translate.toString(transform),
        opacity: isDragging ? 0.5 : 1,
        cursor: isDragging ? 'grabbing' : 'grab',
        position: 'relative' as const,
    };

    // Don't allow dragging tasks that are currently executing
    const isExecuting = task.status === 'in_progress';

    return (
        <div
            ref={setNodeRef}
            style={style}
            {...(isExecuting ? {} : { ...attributes, ...listeners })}
        >
            {/* Drag Handle Indicator */}
            {!isExecuting && (
                <div
                    style={{
                        position: 'absolute',
                        left: '4px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: '#9ca3af',
                        opacity: isDragging ? 0 : 0.5,
                        transition: 'opacity 0.2s',
                        zIndex: 1,
                    }}
                >
                    <GripVertical size={16} />
                </div>
            )}

            <div
                onClick={(e) => {
                    // Prevent click when dragging
                    if (isDragging) {
                        e.preventDefault();
                        e.stopPropagation();
                        return;
                    }
                    onClick?.();
                }}
                style={{
                    paddingLeft: isExecuting ? '0' : '20px',
                }}
            >
                <TaskCard
                    task={task}
                    workspaceId={workspaceId}
                />
            </div>
        </div>
    );
}
