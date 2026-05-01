'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { superadminApi } from '@/lib/api/superadmin';
import {
    Plug,
    CheckCircle,
    AlertTriangle,
    Trash2,
    Database,
    Cloud,
    Code,
    Palette,
    BarChart3,
    MessageSquare,
    Zap,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatsCard } from '@/components/shared/StatsCard';
import { SearchInput } from '@/components/shared/SearchInput';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { DataTable, Column } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { AlertBanner } from '@/components/shared/AlertBanner';
import { LoadingState } from '@/components/shared/LoadingState';

interface Integration {
    id: string;
    type: string;
    workspaceId: string;
    workspaceName: string;
    ownerEmail: string;
    status: 'active' | 'inactive';
    tokenStatus: 'valid' | 'expired';
    createdAt: string;
    lastSyncedAt: string | null;
    properties?: any[];
}

// Dynamic integration type config - easy to extend
const INTEGRATION_TYPES: Record<string, { label: string; icon: typeof Plug; color: string }> = {
    google_analytics: { label: 'Google Analytics', icon: BarChart3, color: 'text-warning' },
    figma: { label: 'Figma', icon: Palette, color: 'text-accent-primary' },
    slack: { label: 'Slack', icon: MessageSquare, color: 'text-success' },
    github: { label: 'GitHub', icon: Code, color: 'text-stone' },
    jira: { label: 'Jira', icon: Zap, color: 'text-accent-primary' },
    notion: { label: 'Notion', icon: Database, color: 'text-ink' },
    aws: { label: 'AWS', icon: Cloud, color: 'text-warning' },
};

function getIntegrationConfig(type: string) {
    return INTEGRATION_TYPES[type] || { label: formatLabel(type), icon: Plug, color: 'text-stone' };
}

function formatLabel(type: string) {
    return type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

export default function IntegrationsPage() {
    const queryClient = useQueryClient();
    const [activeFilter, setActiveFilter] = useState<string>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [revokeConfirm, setRevokeConfirm] = useState<string | null>(null);

    // Fetch integrations
    const { data: integrationsData, isLoading } = useQuery({
        queryKey: ['superadmin-integrations'],
        queryFn: () => superadminApi.getIntegrations(),
    });

    // Revoke integration mutation
    const revokeMutation = useMutation({
        mutationFn: (integrationId: string) => superadminApi.revokeIntegration(integrationId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['superadmin-integrations'] });
            setRevokeConfirm(null);
        },
    });

    const integrations: Integration[] = integrationsData?.data || [];

    // Calculate dynamic type stats
    const typeStats = useMemo(() => {
        const stats: Record<string, number> = {};
        integrations.forEach(i => {
            stats[i.type] = (stats[i.type] || 0) + 1;
        });
        return stats;
    }, [integrations]);

    // Get unique types for tabs
    const uniqueTypes = useMemo(() => Object.keys(typeStats).sort(), [typeStats]);

    // Filter integrations
    const filteredIntegrations = useMemo(() => {
        return integrations.filter(i => {
            const matchesType = activeFilter === 'all' || i.type === activeFilter;
            const matchesSearch = searchQuery === '' ||
                i.workspaceName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                i.ownerEmail?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                i.type.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesType && matchesSearch;
        });
    }, [integrations, activeFilter, searchQuery]);

    const expiredCount = integrations.filter(i => i.tokenStatus === 'expired').length;
    const activeCount = integrations.filter(i => i.status === 'active').length;

    const getStatusBadge = (status: string, tokenStatus: string) => {
        if (tokenStatus === 'expired') {
            return <StatusBadge variant="warning">Expired</StatusBadge>;
        }
        if (status === 'active') {
            return <StatusBadge variant="success">Active</StatusBadge>;
        }
        return <StatusBadge variant="default">Inactive</StatusBadge>;
    };

    const columns: Column<Integration>[] = [
        {
            key: 'type',
            header: 'Type',
            render: (integration) => {
                const config = getIntegrationConfig(integration.type);
                const Icon = config.icon;
                return (
                    <div className="flex items-center gap-2">
                        <Icon className={config.color} size={20} />
                        <span className="font-medium text-ink">{config.label}</span>
                    </div>
                );
            },
        },
        {
            key: 'workspaceName',
            header: 'Workspace',
            render: (integration) => (
                <span className="text-ink">{integration.workspaceName || 'Unknown'}</span>
            ),
        },
        {
            key: 'ownerEmail',
            header: 'Owner',
            render: (integration) => (
                <span className="text-stone">{integration.ownerEmail}</span>
            ),
        },
        {
            key: 'status',
            header: 'Status',
            render: (integration) => getStatusBadge(integration.status, integration.tokenStatus),
        },
        {
            key: 'lastSyncedAt',
            header: 'Last Synced',
            render: (integration) => (
                <span className="text-stone text-sm">
                    {integration.lastSyncedAt
                        ? new Date(integration.lastSyncedAt).toLocaleDateString()
                        : 'Never'}
                </span>
            ),
        },
        {
            key: 'createdAt',
            header: 'Connected',
            render: (integration) => (
                <span className="text-stone text-sm">
                    {new Date(integration.createdAt).toLocaleDateString()}
                </span>
            ),
        },
        {
            key: 'actions',
            header: 'Actions',
            render: (integration) => (
                <button
                    onClick={() => setRevokeConfirm(integration.id)}
                    className="p-1 text-stone hover:text-error transition-colors"
                    title="Revoke Integration"
                >
                    <Trash2 size={18} />
                </button>
            ),
        },
    ];

    const filterOptions = [
        { value: 'all', label: 'All Types' },
        ...uniqueTypes.map(type => ({
            value: type,
            label: `${getIntegrationConfig(type).label} (${typeStats[type]})`,
        })),
    ];

    return (
        <div className="flex flex-col h-full overflow-hidden">
            <div className="shrink-0 border-b border-whisper bg-paper px-6 py-4">
                <PageHeader
                    title="Integrations"
                    description="Manage third-party integrations across all workspaces"
                />
            </div>

            <div className="flex-1 overflow-y-auto p-6">
                {/* Stats Grid - Dynamic based on types */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4 mb-6">
                    <StatsCard
                        title="Total"
                        value={integrations.length}
                        icon={Plug}
                        variant="accent"
                    />
                    <StatsCard
                        title="Active"
                        value={activeCount}
                        icon={CheckCircle}
                        variant="success"
                    />
                    <StatsCard
                        title="Expired"
                        value={expiredCount}
                        icon={AlertTriangle}
                        variant="error"
                    />
                    {uniqueTypes.slice(0, 3).map(type => {
                        const config = getIntegrationConfig(type);
                        const Icon = config.icon;
                        return (
                            <StatsCard
                                key={type}
                                title={config.label}
                                value={typeStats[type]}
                                icon={Icon}
                            />
                        );
                    })}
                </div>

                {/* Expired Tokens Warning */}
                {expiredCount > 0 && (
                    <div className="mb-6">
                        <AlertBanner variant="warning">
                            <strong>{expiredCount} integration{expiredCount > 1 ? 's have' : ' has'} expired tokens.</strong>
                            {' '}Users need to re-authenticate.
                        </AlertBanner>
                    </div>
                )}

                {/* Search and Filter */}
                <div className="flex flex-col sm:flex-row gap-4 mb-6">
                    <div className="flex-1">
                        <SearchInput
                            value={searchQuery}
                            onChange={setSearchQuery}
                            placeholder="Search by workspace, owner, or type..."
                        />
                    </div>
                    <FilterSelect
                        value={activeFilter}
                        onChange={setActiveFilter}
                        options={filterOptions}
                    />
                </div>

                {/* Table */}
                {isLoading ? (
                    <LoadingState message="Loading integrations..." />
                ) : (
                    <DataTable
                        columns={columns}
                        data={filteredIntegrations}
                        emptyMessage="No integrations found"
                    />
                )}
            </div>

            {/* Revoke Confirmation Dialog */}
            <ConfirmDialog
                open={revokeConfirm !== null}
                onClose={() => setRevokeConfirm(null)}
                onConfirm={() => revokeConfirm && revokeMutation.mutate(revokeConfirm)}
                title="Revoke Integration"
                description="Are you sure you want to revoke this integration? The user will need to reconnect."
                confirmLabel="Revoke"
                variant="destructive"
                loading={revokeMutation.isPending}
            />
        </div>
    );
}
