'use client';

import React, { useState } from 'react';
import { X, Lightbulb, Plus } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';

interface AddNodeModalProps {
    isOpen: boolean;
    isCreating: boolean;
    onClose: () => void;
    onSubmit: (role: string, customTask?: string) => void;
}

// Agent types with user-friendly descriptions
const AGENT_TYPES = [
    {
        role: 'Product Manager',
        color: '#6172f3',
        description: 'Plans features and prioritizes work',
        emoji: '📋',
    },
    {
        role: 'UX/UI Designer',
        color: '#ec4899',
        description: 'Creates beautiful and usable interfaces',
        emoji: '🎨',
    },
    {
        role: 'Research Analyst',
        color: '#10b981',
        description: 'Gathers insights and analyzes data',
        emoji: '🔍',
    },
    {
        role: 'Backend Developer',
        color: '#f59e0b',
        description: 'Builds the server and database',
        emoji: '⚙️',
    },
    {
        role: 'Frontend Developer',
        color: '#3b82f6',
        description: 'Builds the user interface',
        emoji: '💻',
    },
    {
        role: 'Mobile Developer',
        color: '#06b6d4',
        description: 'Builds iOS and Android apps',
        emoji: '📱',
    },
    {
        role: 'QA Engineer',
        color: '#8b5cf6',
        description: 'Tests and ensures quality',
        emoji: '🧪',
    },
    {
        role: 'DevOps Engineer',
        color: '#64748b',
        description: 'Manages deployment and infrastructure',
        emoji: '🔧',
    },
    {
        role: 'Marketing Specialist',
        color: '#f43f5e',
        description: 'Promotes and grows the product',
        emoji: '📢',
    },
    {
        role: 'Copywriter',
        color: '#a855f7',
        description: 'Writes compelling content and copy',
        emoji: '✍️',
    },
    {
        role: 'Data Analyst',
        color: '#14b8a6',
        description: 'Analyzes metrics and trends',
        emoji: '📊',
    },
    {
        role: 'Content Creator',
        color: '#fb923c',
        description: 'Creates media and visual content',
        emoji: '🎬',
    },
];

export function AddNodeModal({ isOpen, isCreating, onClose, onSubmit }: AddNodeModalProps) {
    const [selectedRole, setSelectedRole] = useState<string | null>(null);
    const [customTask, setCustomTask] = useState('');
    const [showTaskInput, setShowTaskInput] = useState(false);
    const [showCustomRole, setShowCustomRole] = useState(false);
    const [customRoleName, setCustomRoleName] = useState('');

    if (!isOpen) return null;

    const handleSubmit = () => {
        const finalRole = showCustomRole ? customRoleName.trim() : selectedRole;
        if (!finalRole) return;
        onSubmit(finalRole, customTask.trim() || undefined);
        // Reset state
        setSelectedRole(null);
        setCustomTask('');
        setShowTaskInput(false);
        setShowCustomRole(false);
        setCustomRoleName('');
    };

    const handleClose = () => {
        setSelectedRole(null);
        setCustomTask('');
        setShowTaskInput(false);
        setShowCustomRole(false);
        setCustomRoleName('');
        onClose();
    };

    return (
        <div style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            fontFamily: 'Inter, sans-serif',
        }}>
            <div style={{
                backgroundColor: 'var(--paper)',
                borderRadius: 16,
                boxShadow: '0 20px 60px rgba(0, 0, 0, 0.2)',
                width: '100%',
                maxWidth: 520,
                maxHeight: '80vh',
                overflow: 'hidden',
            }}>
                {/* Header */}
                <div style={{
                    padding: '20px 24px',
                    borderBottom: '1px solid var(--whisper)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                }}>
                    <div>
                        <h2 style={{ fontSize: 18, fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
                            Add Team Member
                        </h2>
                        <p style={{ fontSize: 13, color: 'var(--stone)', margin: '4px 0 0' }}>
                            Choose who should work on the next step
                        </p>
                    </div>
                    <button
                        onClick={handleClose}
                        style={{
                            padding: 8,
                            background: 'transparent',
                            border: 'none',
                            cursor: 'pointer',
                            borderRadius: 8,
                            color: 'var(--stone)',
                        }}
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Content */}
                <div style={{ padding: 24, overflowY: 'auto', maxHeight: 'calc(80vh - 180px)' }}>
                    {isCreating ? (
                        <div style={{
                            padding: 40,
                            textAlign: 'center',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 12,
                        }}>
                            <InlineSpinner size="lg" />
                            <div style={{ fontSize: 14, color: 'var(--stone)' }}>
                                Setting up your team member...
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--stone)' }}>
                                This may take a few seconds
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* Agent Type Grid - Minimal */}
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(3, 1fr)',
                                gap: 8,
                            }}>
                                {AGENT_TYPES.map((agent) => {
                                    const isSelected = selectedRole === agent.role;
                                    return (
                                        <button
                                            key={agent.role}
                                            onClick={() => {
                                                setSelectedRole(agent.role);
                                                setShowCustomRole(false);
                                            }}
                                            style={{
                                                padding: '10px 8px',
                                                background: isSelected ? `${agent.color}15` : 'var(--paper)',
                                                border: `2px solid ${isSelected ? agent.color : 'transparent'}`,
                                                borderRadius: 10,
                                                cursor: 'pointer',
                                                textAlign: 'center',
                                                transition: 'all 0.15s ease',
                                            }}
                                        >
                                            <div style={{ fontSize: 18, marginBottom: 2 }}>
                                                {agent.emoji}
                                            </div>
                                            <div style={{
                                                fontSize: 11,
                                                fontWeight: 600,
                                                color: isSelected ? agent.color : '#0f1013',
                                                lineHeight: 1.2,
                                                marginBottom: 2,
                                            }}>
                                                {agent.role}
                                            </div>
                                            <div style={{
                                                fontSize: 9,
                                                color: 'var(--stone)',
                                                lineHeight: 1.2,
                                            }}>
                                                {agent.description}
                                            </div>
                                        </button>
                                    );
                                })}

                                {/* Other/Custom Role Button */}
                                <button
                                    onClick={() => {
                                        setShowCustomRole(true);
                                        setSelectedRole(null);
                                    }}
                                    style={{
                                        padding: '10px 8px',
                                        background: showCustomRole ? '#f8f9fb' : 'var(--paper)',
                                        border: `2px solid ${showCustomRole ? 'var(--accent)' : 'transparent'}`,
                                        borderRadius: 10,
                                        cursor: 'pointer',
                                        textAlign: 'center',
                                        transition: 'all 0.15s ease',
                                    }}
                                >
                                    <div style={{
                                        fontSize: 20,
                                        marginBottom: 4,
                                        color: 'var(--stone)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                    }}>
                                        <Plus size={20} />
                                    </div>
                                    <div style={{
                                        fontSize: 11,
                                        fontWeight: 500,
                                        color: showCustomRole ? 'var(--accent)' : 'var(--stone)',
                                        lineHeight: 1.2,
                                        textAlign: 'center',
                                    }}>
                                        Other
                                    </div>
                                </button>
                            </div>

                            {/* Custom Role Name Input */}
                            {showCustomRole && (
                                <div style={{ marginTop: 16 }}>
                                    <label style={{
                                        display: 'block',
                                        fontSize: 13,
                                        fontWeight: 500,
                                        color: 'var(--ink)',
                                        marginBottom: 8,
                                    }}>
                                        Role name
                                    </label>
                                    <input
                                        type="text"
                                        value={customRoleName}
                                        onChange={(e) => setCustomRoleName(e.target.value)}
                                        placeholder="E.g., SEO Specialist, Social Media Manager..."
                                        autoFocus
                                        style={{
                                            width: '100%',
                                            padding: 12,
                                            border: '1px solid var(--whisper)',
                                            borderRadius: 10,
                                            fontSize: 14,
                                            fontFamily: 'Inter, sans-serif',
                                        }}
                                    />
                                </div>
                            )}

                            {/* Optional Task Description */}
                            {(selectedRole || (showCustomRole && customRoleName.trim())) && (
                                <div style={{ marginTop: 20 }}>
                                    {!showTaskInput ? (
                                        <button
                                            onClick={() => setShowTaskInput(true)}
                                            style={{
                                                width: '100%',
                                                padding: '12px 16px',
                                                background: 'transparent',
                                                border: '1px dashed var(--whisper)',
                                                borderRadius: 10,
                                                cursor: 'pointer',
                                                fontSize: 13,
                                                color: 'var(--stone)',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                gap: 8,
                                            }}
                                        >
                                            <Lightbulb size={16} />
                                            Add specific instructions (optional)
                                        </button>
                                    ) : (
                                        <div>
                                            <label style={{
                                                display: 'block',
                                                fontSize: 13,
                                                fontWeight: 500,
                                                color: 'var(--ink)',
                                                marginBottom: 8,
                                            }}>
                                                What should they work on? (optional)
                                            </label>
                                            <textarea
                                                value={customTask}
                                                onChange={(e) => setCustomTask(e.target.value)}
                                                placeholder="E.g., Design the login page with social auth buttons..."
                                                style={{
                                                    width: '100%',
                                                    padding: 12,
                                                    border: '1px solid var(--whisper)',
                                                    borderRadius: 10,
                                                    fontSize: 13,
                                                    resize: 'vertical',
                                                    minHeight: 80,
                                                    fontFamily: 'Inter, sans-serif',
                                                }}
                                            />
                                            <p style={{
                                                fontSize: 11,
                                                color: 'var(--stone)',
                                                marginTop: 6,
                                                marginBottom: 0,
                                            }}>
                                                Leave empty to let AI decide the best task
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </>
                    )}
                </div>

                {/* Footer */}
                {!isCreating && (
                    <div style={{
                        padding: '16px 24px',
                        borderTop: '1px solid var(--whisper)',
                        display: 'flex',
                        justifyContent: 'flex-end',
                        gap: 12,
                    }}>
                        <button
                            onClick={handleClose}
                            style={{
                                padding: '10px 20px',
                                background: 'transparent',
                                border: '1px solid var(--whisper)',
                                borderRadius: 8,
                                fontSize: 14,
                                fontWeight: 500,
                                color: 'var(--stone)',
                                cursor: 'pointer',
                            }}
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleSubmit}
                            disabled={!selectedRole && !(showCustomRole && customRoleName.trim())}
                            style={{
                                padding: '10px 24px',
                                background: (selectedRole || (showCustomRole && customRoleName.trim())) ? 'var(--accent)' : 'var(--whisper)',
                                border: 'none',
                                borderRadius: 8,
                                fontSize: 14,
                                fontWeight: 500,
                                color: (selectedRole || (showCustomRole && customRoleName.trim())) ? '#fff' : '#939395',
                                cursor: (selectedRole || (showCustomRole && customRoleName.trim())) ? 'pointer' : 'not-allowed',
                            }}
                        >
                            Add to Workflow
                        </button>
                    </div>
                )}
            </div>
        </div >
    );
}

export default AddNodeModal;
