'use client';

import { useDroppable } from '@dnd-kit/core';
import { Task } from '@/types';
import { DraggableTaskCard } from './DraggableTaskCard';

interface KanbanColumnProps {
    status: string;
    title: string;
    tasks: Task[];
    workspaceId: string;
    onTaskClick: (task: Task) => void;
    color: string;
}

export function KanbanColumn({
    status,
    title,
    tasks,
    workspaceId,
    onTaskClick,
    color,
}: KanbanColumnProps) {
    const { setNodeRef, isOver } = useDroppable({
        id: status,
    });

    return (
        <div
            ref={setNodeRef}
            style={{
                minWidth: '280px',
                maxWidth: '320px',
                flex: '1 1 280px',
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: isOver ? '#f0f4ff' : '#f8f9fb',
                borderRadius: '12px',
                border: isOver ? '2px dashed #6172f3' : '1px solid #e7e7e9',
                transition: 'all 0.2s ease',
            }}
        >
            {/* Column Header */}
            <div
                style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid #e7e7e9',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                }}
            >
                <div
                    style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        backgroundColor: color,
                    }}
                />
                <h3
                    style={{
                        fontSize: '13px',
                        fontWeight: 600,
                        fontFamily: 'Inter, sans-serif',
                        color: '#0f1013',
                        margin: 0,
                        flex: 1,
                    }}
                >
                    {title}
                </h3>
                <span
                    style={{
                        fontSize: '12px',
                        fontWeight: 500,
                        fontFamily: 'Inter, sans-serif',
                        color: '#636466',
                        backgroundColor: '#e7e7e9',
                        padding: '2px 8px',
                        borderRadius: '10px',
                    }}
                >
                    {tasks.length}
                </span>
            </div>

            {/* Task List */}
            <div
                style={{
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    flex: 1,
                    minHeight: '200px',
                    overflowY: 'auto',
                    maxHeight: '500px',
                }}
            >
                {tasks.length === 0 ? (
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            height: '100px',
                            color: '#9ca3af',
                            fontSize: '13px',
                            fontFamily: 'Inter, sans-serif',
                        }}
                    >
                        No tasks
                    </div>
                ) : (
                    tasks.map((task) => (
                        <DraggableTaskCard
                            key={task.id}
                            task={task}
                            workspaceId={workspaceId}
                            onClick={() => onTaskClick(task)}
                        />
                    ))
                )}
            </div>
        </div>
    );
}
