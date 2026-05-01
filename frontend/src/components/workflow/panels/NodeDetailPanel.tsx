'use client';

import { useState, useEffect } from 'react';
import { X, FileText, Activity, MessageSquare, Send, Trash2, BarChart2, Figma, Plus, Trash } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { useAuthStore } from '@/lib/store/authStore';
import styles from './NodeDetailPanel.module.css';

// Integration type definitions
type IntegrationType = 'google_analytics' | 'figma';

interface IntegrationConfig {
    type: IntegrationType;
    label: string;
    icon: React.ReactNode;
}

// Role to available integrations mapping
const ROLE_INTEGRATIONS: Record<string, IntegrationType[]> = {
    data_analyst: ['google_analytics'],
    marketing_specialist: ['google_analytics'],
    marketing_strategist: ['google_analytics'],
    product_manager: ['google_analytics'],
    business_analyst: ['google_analytics'],
    ux_designer: ['figma', 'google_analytics'],
    ux_ui_designer: ['figma'],
    ui_ux_designer: ['figma', 'google_analytics'],
    product_designer: ['figma'],
    ui_designer: ['figma'],
    head_of_ux: ['figma', 'google_analytics'],
};

const INTEGRATION_INFO: Record<IntegrationType, IntegrationConfig> = {
    google_analytics: { type: 'google_analytics', label: 'Google Analytics', icon: <BarChart2 size={14} /> },
    figma: { type: 'figma', label: 'Figma', icon: <Figma size={14} /> },
};

interface GAProperty {
    propertyId: string;
    displayName: string;
}

interface NodeDetailPanelProps {
    node: any;
    executionId?: string;
    workspaceId?: string;
    onClose: () => void;
    onReviewSubmit?: (nodeId: string, review: string) => Promise<void>;
    onDelete?: (nodeId: string) => void;
    isEditable?: boolean;
}

export const NodeDetailPanel = ({ node, executionId, workspaceId, onClose, onReviewSubmit, onDelete, isEditable }: NodeDetailPanelProps) => {
    const { data } = node;
    const isAgent = node.type === 'agent';
    const { token } = useAuthStore();

    // Normalize agent role (spaces and slashes to underscores)
    const agentRole = data.agentRole?.toLowerCase().replace(/[\s\/]+/g, '_') || '';
    const availableIntegrations = ROLE_INTEGRATIONS[agentRole] || [];

    const [review, setReview] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    // Track previous review - initialize from node data or empty
    const [previousReview, setPreviousReview] = useState<string>(data.humanReview || '');

    // Active integrations for this agent (what user has added)
    const [activeIntegrations, setActiveIntegrations] = useState<IntegrationType[]>([]);
    const [showAddDropdown, setShowAddDropdown] = useState(false);

    // Workspace integrations status
    const [connectedIntegrations, setConnectedIntegrations] = useState<Record<IntegrationType, any>>({} as any);
    const [loading, setLoading] = useState(false);

    // Analytics settings
    const [gaProperties, setGaProperties] = useState<GAProperty[]>([]);
    const [selectedPropertyId, setSelectedPropertyId] = useState<string>(data.analyticsPropertyId || '');
    const [savingProperty, setSavingProperty] = useState(false);

    // Figma settings
    const [figmaFileUrl, setFigmaFileUrl] = useState<string>(data.figmaFileUrl || '');
    const [savingFigma, setSavingFigma] = useState(false);

    // Fetch workspace integrations when panel opens
    useEffect(() => {
        if (isAgent && workspaceId && availableIntegrations.length > 0) {
            fetchIntegrations();
        }
    }, [isAgent, workspaceId, availableIntegrations.length]);

    const fetchIntegrations = async () => {
        if (!workspaceId) return;
        setLoading(true);
        const connected: Record<IntegrationType, any> = {} as any;

        try {
            // Fetch all integration types that are available for this role
            for (const intType of availableIntegrations) {
                const res = await fetch(
                    `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/integrations?workspaceId=${workspaceId}&type=${intType}`,
                    { headers: { 'Authorization': `Bearer ${token}` } }
                );
                if (res.ok) {
                    const response = await res.json();
                    const integrations = response.data || response; // Handle both { data: [...] } and direct array
                    if (integrations && integrations.length > 0) {
                        connected[intType] = integrations[0];

                        // Pre-populate data
                        if (intType === 'google_analytics' && integrations[0].config?.availableProperties) {
                            setGaProperties(integrations[0].config.availableProperties);
                        }
                        if (intType === 'figma' && integrations[0].config?.selectedFileUrl && !figmaFileUrl) {
                            setFigmaFileUrl(integrations[0].config.selectedFileUrl);
                        }
                    }
                }
            }
            setConnectedIntegrations(connected);

            // Fetch agent's CURRENT config from backend (not stale node data)
            const agentId = data.agent?.id || data.agentId;
            if (agentId) {
                const agentRes = await fetch(
                    `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/agents/${agentId}`,
                    { headers: { 'Authorization': `Bearer ${token}` } }
                );
                if (agentRes.ok) {
                    const response = await agentRes.json();
                    // Handle { data: {...} } wrapper
                    const agentData = response.data || response;
                    const active: IntegrationType[] = [];

                    // Extract analyticsPropertyId - check direct field or parse from skills
                    let analyticsPropertyId = agentData.analyticsPropertyId;
                    if (!analyticsPropertyId && agentData.skills) {
                        const configSkill = agentData.skills.find((s: string) => s.startsWith('__analytics_config:'));
                        if (configSkill) {
                            try {
                                const configJson = configSkill.replace('__analytics_config:', '');
                                const config = JSON.parse(configJson);
                                analyticsPropertyId = config.analyticsPropertyId;
                            } catch (e) {
                                console.error('Failed to parse analytics config from skills:', e);
                            }
                        }
                    }

                    // Use fresh agent config
                    if (analyticsPropertyId && connected.google_analytics) {
                        active.push('google_analytics');
                        setSelectedPropertyId(analyticsPropertyId);
                    }
                    if ((agentData.figmaFileUrl) && connected.figma) {
                        active.push('figma');
                        setFigmaFileUrl(agentData.figmaFileUrl);
                    }
                    setActiveIntegrations(active);
                }
            }
        } catch (err) {
            console.error('Failed to fetch integrations:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleAddIntegration = async (type: IntegrationType) => {
        if (!activeIntegrations.includes(type)) {
            setActiveIntegrations([...activeIntegrations, type]);
        }
        setShowAddDropdown(false);

        // Auto-save to backend with default values
        if (data.agent?.id) {
            try {
                if (type === 'google_analytics' && gaProperties.length > 0) {
                    // Auto-select first property and save
                    const firstPropertyId = gaProperties[0].propertyId;
                    setSelectedPropertyId(firstPropertyId);
                    await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/agents/${data.agent.id}/analytics-config`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                        body: JSON.stringify({ analyticsPropertyId: firstPropertyId })
                    });
                }
                // Figma doesn't auto-save until user provides URL
            } catch (err) {
                console.error('Failed to auto-save integration:', err);
            }
        }
    };

    const handleRemoveIntegration = async (type: IntegrationType) => {
        setActiveIntegrations(activeIntegrations.filter(t => t !== type));

        // Clear config on backend
        if (data.agent?.id) {
            try {
                if (type === 'google_analytics') {
                    await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/agents/${data.agent.id}/analytics-config`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                        body: JSON.stringify({ analyticsPropertyId: null })
                    });
                } else if (type === 'figma') {
                    await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/agents/${data.agent.id}/figma-config`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                        body: JSON.stringify({ figmaFileUrl: null })
                    });
                }
            } catch (err) {
                console.error('Failed to clear integration:', err);
            }
        }
    };

    const handlePropertyChange = async (propertyId: string) => {
        setSelectedPropertyId(propertyId);
        if (!data.agent?.id) return;

        setSavingProperty(true);
        try {
            await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/agents/${data.agent.id}/analytics-config`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ analyticsPropertyId: propertyId })
            });
        } catch (err) {
            console.error('Failed to save analytics config:', err);
        } finally {
            setSavingProperty(false);
        }
    };

    const handleFigmaUrlSave = async () => {
        if (!data.agent?.id || !figmaFileUrl.trim()) return;

        setSavingFigma(true);
        try {
            await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/agents/${data.agent.id}/figma-config`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ figmaFileUrl: figmaFileUrl.trim() })
            });
        } catch (err) {
            console.error('Failed to save Figma config:', err);
        } finally {
            setSavingFigma(false);
        }
    };

    const handleSubmitReview = async () => {
        if (!review.trim() || !executionId) return;

        setSubmitting(true);
        try {
            await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/workflows/executions/${executionId}/human-review`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ nodeId: node.id, review: review.trim(), agentRole: data.agentRole }),
            });

            if (onReviewSubmit) await onReviewSubmit(node.id, review.trim());
            // Update local previous review state so it shows immediately
            setPreviousReview(review.trim());
            setSubmitted(true);
            setReview('');
        } catch (err) {
            console.error('Failed to submit review:', err);
        } finally {
            setSubmitting(false);
        }
    };

    // Get integrations that can be added (connected but not yet active)
    const addableIntegrations = availableIntegrations.filter(
        type => connectedIntegrations[type] && !activeIntegrations.includes(type)
    );

    return (
        <div className={styles.panel}>
            <div className={styles.header}>
                <h3>{data.label || data.taskTemplate?.title || 'Node Details'}</h3>
                <div style={{ display: 'flex', gap: '8px' }}>
                    {isEditable && onDelete && (
                        <button onClick={() => { if (confirm('Delete this node?')) { onDelete(node.id); onClose(); } }} className={styles.deleteBtn} title="Delete Node">
                            <Trash2 size={18} />
                        </button>
                    )}
                    <button onClick={onClose} className={styles.closeBtn}><X size={18} /></button>
                </div>
            </div>

            {/* Scrollable Body - contains all content */}
            <div className={styles.scrollBody}>
                <div className={styles.content}>
                    {/* Status Section */}
                    <div className={styles.sectionInline}>
                        <div className={styles.label}>Status</div>
                        <div className={`${styles.statusBadge} ${styles[data.status]}`}>{data.status || 'pending'}</div>
                    </div>

                    {/* Agent Info */}
                    {isAgent && (
                        <div className={styles.agentInfo}>
                            <div className={styles.agentAvatar}>{data.agentRole?.charAt(0).toUpperCase() || 'A'}</div>
                            <div className={styles.agentDetails}>
                                <div className={styles.role}>{data.agentRole}</div>
                                {data.agent && <div className={styles.name}>{data.agent.name}</div>}
                            </div>
                        </div>
                    )}

                    {/* Integrations Section - Dynamic */}
                    {isAgent && availableIntegrations.length > 0 && (
                        <div className={styles.section}>
                            <div className={styles.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span>Integrations</span>
                                {addableIntegrations.length > 0 && (
                                    <div style={{ position: 'relative' }}>
                                        <button
                                            onClick={() => setShowAddDropdown(!showAddDropdown)}
                                            style={{
                                                display: 'flex', alignItems: 'center', gap: 4,
                                                padding: '4px 8px', background: 'var(--accent)', color: '#fff',
                                                border: 'none', borderRadius: 4, fontSize: 10, cursor: 'pointer'
                                            }}
                                        >
                                            <Plus size={10} /> Add
                                        </button>
                                        {showAddDropdown && (
                                            <div style={{
                                                position: 'absolute', top: '100%', right: 0, marginTop: 4,
                                                background: '#fff', border: '1px solid var(--whisper)', borderRadius: 6,
                                                boxShadow: '0 4px 12px rgba(0,0,0,0.08)', zIndex: 10, minWidth: 200
                                            }}>
                                                {addableIntegrations.map(type => (
                                                    <button
                                                        key={type}
                                                        onClick={() => handleAddIntegration(type)}
                                                        style={{
                                                            display: 'flex', alignItems: 'center', gap: 8,
                                                            width: '100%', padding: '8px 12px', background: 'transparent',
                                                            border: 'none', color: 'var(--ink)', fontSize: 12, cursor: 'pointer',
                                                            textAlign: 'left'
                                                        }}
                                                    >
                                                        {INTEGRATION_INFO[type].icon}
                                                        {INTEGRATION_INFO[type].label}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {loading ? (
                                <div className={styles.analyticsPlaceholder}>
                                    <InlineSpinner size="sm" /> Loading integrations...
                                </div>
                            ) : activeIntegrations.length === 0 ? (
                                <div className={styles.analyticsPlaceholder}>
                                    {Object.keys(connectedIntegrations).length === 0
                                        ? 'Connect integrations in Settings to enable'
                                        : 'Click + Add to configure integrations'}
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    {/* Google Analytics Config */}
                                    {activeIntegrations.includes('google_analytics') && connectedIntegrations.google_analytics && (
                                        <div style={{ padding: 10, background: 'var(--paper)', borderRadius: 8, border: '1px solid var(--whisper)' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--stone)' }}>
                                                    <BarChart2 size={12} /> Analytics Source
                                                </div>
                                                <button onClick={() => handleRemoveIntegration('google_analytics')} style={{ background: 'transparent', border: 'none', color: 'var(--error)', cursor: 'pointer', padding: 2 }}>
                                                    <Trash size={12} />
                                                </button>
                                            </div>
                                            <select
                                                value={selectedPropertyId}
                                                onChange={(e) => handlePropertyChange(e.target.value)}
                                                disabled={savingProperty}
                                                className={styles.analyticsSelect}
                                            >
                                                {gaProperties.map((prop) => (
                                                    <option key={prop.propertyId} value={prop.propertyId}>{prop.displayName}</option>
                                                ))}
                                            </select>
                                        </div>
                                    )}

                                    {/* Figma Config */}
                                    {activeIntegrations.includes('figma') && connectedIntegrations.figma && (
                                        <div style={{ padding: 10, background: 'var(--paper)', borderRadius: 8, border: '1px solid var(--whisper)' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--stone)' }}>
                                                    <Figma size={12} /> Figma File
                                                </div>
                                                <button onClick={() => handleRemoveIntegration('figma')} style={{ background: 'transparent', border: 'none', color: 'var(--error)', cursor: 'pointer', padding: 2 }}>
                                                    <Trash size={12} />
                                                </button>
                                            </div>
                                            <div style={{ display: 'flex', gap: 6 }}>
                                                <input
                                                    type="text"
                                                    value={figmaFileUrl}
                                                    onChange={(e) => setFigmaFileUrl(e.target.value)}
                                                    placeholder="Paste Figma file URL..."
                                                    className={styles.analyticsSelect}
                                                    style={{ flex: 1 }}
                                                />
                                                <button
                                                    onClick={handleFigmaUrlSave}
                                                    disabled={savingFigma || !figmaFileUrl.trim()}
                                                    style={{
                                                        padding: '8px 12px', background: savingFigma ? 'var(--whisper)' : 'var(--accent)',
                                                        color: '#fff', border: 'none', borderRadius: 6,
                                                        cursor: savingFigma ? 'not-allowed' : 'pointer', fontSize: 11
                                                    }}
                                                >
                                                    {savingFigma ? <InlineSpinner size="sm" /> : 'Save'}
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Task Description */}
                    {data.taskTemplate?.description && (
                        <div className={styles.section}>
                            <div className={styles.label}>Task Description</div>
                            <p className={styles.description}>{data.taskTemplate.description}</p>
                        </div>
                    )}

                    {/* Deliverables */}
                    {data.deliverables?.length > 0 && (
                        <div className={styles.section}>
                            <div className={styles.label}><FileText size={14} /> Deliverables ({data.deliverables.length})</div>
                            <div className={styles.deliverableGrid}>
                                {data.deliverables.map((id: string, i: number) => (
                                    <div
                                        key={id}
                                        className={styles.deliverableCard}
                                        onClick={() => window.open(`/deliverables/${id}`, '_blank')}
                                        style={{ cursor: 'pointer' }}
                                        title="Click to view deliverable"
                                    >
                                        <div className={`${styles.deliverableIcon} ${styles.document}`}>📄</div>
                                        <span className={styles.deliverableTitle}>Deliverable {i + 1}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Output */}
                    {(data.output || data.result) && (
                        <div className={styles.section}>
                            <div className={styles.label}><Activity size={14} /> Output</div>
                            <pre className={styles.output}>
                                {typeof (data.output || data.result) === 'string' ? (data.output || data.result) : JSON.stringify(data.output || data.result, null, 2)}
                            </pre>
                        </div>
                    )}

                </div>

                {/* Human Review - Fixed Footer */}
                {isAgent && executionId && (
                    <div className={styles.reviewSection}>
                        <div className={styles.label}><MessageSquare size={14} /> Human Review</div>

                        {/* Show previous review if exists */}
                        {previousReview && (
                            <div style={{
                                padding: '10px 12px',
                                background: 'var(--paper)',
                                borderRadius: '8px',
                                marginBottom: '10px',
                                border: '1px solid var(--whisper)'
                            }}>
                                <div style={{
                                    fontSize: '10px',
                                    color: 'var(--stone)',
                                    marginBottom: '6px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                }}>
                                    <MessageSquare size={10} />
                                    Previous Review
                                </div>
                                <div style={{
                                    fontSize: '12px',
                                    color: 'var(--ink)',
                                    lineHeight: '1.4'
                                }}>
                                    {previousReview}
                                </div>
                            </div>
                        )}

                        {submitted ? (
                            <div className={styles.reviewSubmitted}>✅ Review submitted</div>
                        ) : (
                            <>
                                <textarea value={review} onChange={(e) => setReview(e.target.value)} placeholder="Add your feedback..." className={styles.reviewInput} rows={3} />
                                <button onClick={handleSubmitReview} disabled={!review.trim() || submitting} className={styles.submitBtn}>
                                    {submitting ? <><InlineSpinner size="sm" /> Submitting...</> : <><Send size={14} /> Submit Review</>}
                                </button>
                            </>
                        )}
                    </div>
                )}
            </div>
            {/* End of scrollBody */}
        </div>
    );
};
