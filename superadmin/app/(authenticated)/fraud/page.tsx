'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { superadminApi } from '@/lib/api/superadmin';
import {
    Shield,
    AlertTriangle,
    Ban,
    CheckCircle,
    Users,
    Eye,
    Link2,
    RefreshCw,
    FileText,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatsCard } from '@/components/shared/StatsCard';
import { DataTable, Column } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Modal } from '@/components/shared/Modal';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Pagination } from '@/components/shared/Pagination';
import { LoadingState } from '@/components/shared/LoadingState';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

interface SuspiciousUser {
    userId: string;
    email: string;
    name: string;
    fraudScore: number;
    fraudFlags: Array<{
        type: string;
        detectedAt: string;
        details: string;
        resolved: boolean;
    }> | null;
    registrationIp: string | null;
    registrationFingerprint: string | null;
    createdAt: string;
    linkedAccounts: Array<{ id: string; email: string; reason: string }>;
}

interface FraudStats {
    flaggedUsers: number;
    highRiskUsers: number;
    bannedUsers: number;
    avgFraudScore: number;
}

interface SecurityAudit {
    id: number;
    event: string;
    reason: string;
    ip: string;
    email: string | null;
    details: any;
    createdAt: string;
}

export default function FraudPage() {
    const queryClient = useQueryClient();
    const [selectedUser, setSelectedUser] = useState<SuspiciousUser | null>(null);
    const [banReason, setBanReason] = useState('');
    const [showBanModal, setShowBanModal] = useState(false);
    const [auditPage, setAuditPage] = useState(1);

    // Fetch fraud stats
    const { data: stats, isLoading: statsLoading } = useQuery<FraudStats>({
        queryKey: ['fraud-stats'],
        queryFn: superadminApi.getFraudStats,
    });

    // Fetch suspicious users
    const { data: suspiciousData, isLoading: usersLoading, refetch } = useQuery<{ data: SuspiciousUser[]; total: number }>({
        queryKey: ['fraud-suspicious'],
        queryFn: () => superadminApi.getFraudSuspiciousUsers(0),
    });

    // Fetch security audits
    const { data: auditData, isLoading: auditLoading } = useQuery<{
        data: SecurityAudit[];
        total: number;
        page: number;
        totalPages: number;
    }>({
        queryKey: ['security-audits', auditPage],
        queryFn: () => superadminApi.getSecurityAudits(auditPage),
    });

    // Ban mutation
    const banMutation = useMutation({
        mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
            superadminApi.banUserForFraud(userId, reason),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['fraud-suspicious'] });
            queryClient.invalidateQueries({ queryKey: ['fraud-stats'] });
            setShowBanModal(false);
            setBanReason('');
        },
    });

    // Resolve flag mutation
    const resolveMutation = useMutation({
        mutationFn: ({ userId, flagIndex }: { userId: string; flagIndex: number }) =>
            superadminApi.resolveFraudFlag(userId, flagIndex),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['fraud-suspicious'] });
            queryClient.invalidateQueries({ queryKey: ['fraud-stats'] });
        },
    });

    const handleBan = (user: SuspiciousUser) => {
        setSelectedUser(user);
        setShowBanModal(true);
    };

    const confirmBan = () => {
        if (selectedUser && banReason) {
            banMutation.mutate({ userId: selectedUser.userId, reason: banReason });
        }
    };

    const handleResolve = (userId: string, flagIndex: number) => {
        resolveMutation.mutate({ userId, flagIndex });
    };

    const getFraudScoreColor = (score: number) => {
        if (score >= 70) return 'text-error bg-error-bg';
        if (score >= 40) return 'text-warning bg-warning-bg';
        return 'text-warning bg-warning-bg';
    };

    const formatDate = (dateStr: string) => {
        return new Date(dateStr).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    };

    const suspiciousColumns: Column<SuspiciousUser>[] = [
        {
            key: 'name',
            header: 'User',
            render: (user) => (
                <div>
                    <p className="font-medium text-ink">{user.name}</p>
                    <p className="text-sm text-stone">{user.email}</p>
                    <p className="text-xs text-stone">{formatDate(user.createdAt)}</p>
                </div>
            ),
        },
        {
            key: 'fraudScore',
            header: 'Score',
            render: (user) => (
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-sm font-medium ${getFraudScoreColor(user.fraudScore)}`}>
                    {user.fraudScore}
                </span>
            ),
        },
        {
            key: 'flags',
            header: 'Flags',
            render: (user) => (
                <div className="space-y-1">
                    {user.fraudFlags?.filter(f => !f.resolved).map((flag, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                            <StatusBadge variant="error" size="sm">
                                {flag.type.replace(/_/g, ' ')}
                            </StatusBadge>
                            <button
                                onClick={() => handleResolve(user.userId, idx)}
                                className="text-xs text-success hover:underline"
                                disabled={resolveMutation.isPending}
                            >
                                Resolve
                            </button>
                        </div>
                    ))}
                </div>
            ),
        },
        {
            key: 'linkedAccounts',
            header: 'Linked Accounts',
            render: (user) => (
                user.linkedAccounts?.length > 0 ? (
                    <div className="space-y-1">
                        {user.linkedAccounts.slice(0, 3).map((acc, idx) => (
                            <div key={idx} className="flex items-center gap-1 text-xs">
                                <Link2 className="h-3 w-3 text-stone" />
                                <span className="text-stone">{acc.email}</span>
                                <span className="text-stone">({acc.reason})</span>
                            </div>
                        ))}
                        {user.linkedAccounts.length > 3 && (
                            <span className="text-xs text-stone">
                                +{user.linkedAccounts.length - 3} more
                            </span>
                        )}
                    </div>
                ) : (
                    <span className="text-stone text-sm">None</span>
                )
            ),
        },
        {
            key: 'registrationIp',
            header: 'Registration IP',
            render: (user) => (
                <code className="text-xs bg-accent-dim px-2 py-1 rounded text-stone">
                    {user.registrationIp || 'N/A'}
                </code>
            ),
        },
        {
            key: 'actions',
            header: 'Actions',
            render: (user) => (
                <div className="flex gap-2">
                    <button
                        onClick={() => window.open(`/users/${user.userId}`, '_blank')}
                        className="p-1.5 text-accent-primary hover:bg-accent-dim rounded"
                        title="View User"
                    >
                        <Eye className="h-4 w-4" />
                    </button>
                    <button
                        onClick={() => handleBan(user)}
                        className="p-1.5 text-error hover:bg-error-bg rounded"
                        title="Ban User"
                    >
                        <Ban className="h-4 w-4" />
                    </button>
                </div>
            ),
        },
    ];

    const auditColumns: Column<SecurityAudit>[] = [
        {
            key: 'createdAt',
            header: 'Timestamp',
            render: (audit) => (
                <span className="whitespace-nowrap text-sm text-stone">
                    {new Date(audit.createdAt).toLocaleString()}
                </span>
            ),
        },
        {
            key: 'event',
            header: 'Event',
            render: (audit) => (
                <StatusBadge variant={audit.event === 'registration_blocked' ? 'error' : 'default'} size="sm">
                    {audit.event}
                </StatusBadge>
            ),
        },
        {
            key: 'reason',
            header: 'Reason',
            render: (audit) => (
                <span className="text-sm text-ink capitalize">{audit.reason}</span>
            ),
        },
        {
            key: 'ip',
            header: 'IP Address',
            render: (audit) => (
                <code className="text-sm text-stone">{audit.ip}</code>
            ),
        },
        {
            key: 'details',
            header: 'Details',
            render: (audit) => (
                <span className="text-sm text-stone max-w-md truncate block">
                    {JSON.stringify(audit.details)}
                </span>
            ),
        },
    ];

    return (
        <div className="space-y-6 p-8">
            {/* Header */}
            <div className="flex justify-between items-center">
                <PageHeader
                    title="Fraud Detection"
                    description="Monitor suspicious accounts and multi-account abuse"
                />
                <Button
                    onClick={() => refetch()}
                    variant="outline"
                >
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Refresh
                </Button>
            </div>

            {/* Stats Cards */}
            {statsLoading ? (
                <LoadingState />
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <StatsCard
                        title="Flagged Users"
                        value={stats?.flaggedUsers || 0}
                        icon={AlertTriangle}
                        variant="warning"
                    />
                    <StatsCard
                        title="High Risk (50+)"
                        value={stats?.highRiskUsers || 0}
                        icon={Shield}
                        variant="error"
                    />
                    <StatsCard
                        title="Banned for Fraud"
                        value={stats?.bannedUsers || 0}
                        icon={Ban}
                    />
                    <StatsCard
                        title="Avg Fraud Score"
                        value={stats?.avgFraudScore || 0}
                        icon={Users}
                        variant="accent"
                    />
                </div>
            )}

            {/* Suspicious Users Table */}
            <div className="bg-paper rounded-xl shadow-sm border border-whisper">
                <div className="p-4 border-b border-whisper">
                    <h2 className="font-semibold text-ink">Suspicious Accounts</h2>
                </div>

                {usersLoading ? (
                    <LoadingState message="Loading suspicious users..." />
                ) : suspiciousData?.data?.length === 0 ? (
                    <div className="text-center py-12 text-stone">
                        <CheckCircle className="h-12 w-12 mx-auto text-success mb-2" />
                        <p>No suspicious accounts detected</p>
                    </div>
                ) : (
                    <DataTable
                        columns={suspiciousColumns}
                        data={suspiciousData?.data || []}
                        emptyMessage="No suspicious users found"
                    />
                )}
            </div>

            {/* Ban Modal */}
            {showBanModal && selectedUser && (
                <Modal
                    open={showBanModal}
                    onClose={() => setShowBanModal(false)}
                    title="Ban User for Fraud"
                >
                    <div className="space-y-4">
                        <p className="text-stone">
                            Are you sure you want to ban <strong className="text-ink">{selectedUser.email}</strong>?
                            This will deactivate their account.
                        </p>
                        <div>
                            <label className="block text-sm font-medium text-ink mb-1">
                                Reason (required)
                            </label>
                            <Textarea
                                rows={3}
                                value={banReason}
                                onChange={(e) => setBanReason(e.target.value)}
                                placeholder="Multi-account abuse detected..."
                            />
                        </div>
                        <div className="flex justify-end gap-3">
                            <Button
                                onClick={() => setShowBanModal(false)}
                                variant="outline"
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={confirmBan}
                                disabled={!banReason || banMutation.isPending}
                                variant="destructive"
                            >
                                {banMutation.isPending ? 'Banning...' : 'Ban User'}
                            </Button>
                        </div>
                    </div>
                </Modal>
            )}

            {/* Security Audit Logs */}
            <div className="bg-paper rounded-xl shadow-sm border border-whisper">
                <div className="p-4 border-b border-whisper flex justify-between items-center">
                    <div className="flex items-center gap-2">
                        <FileText className="h-5 w-5 text-stone" />
                        <h2 className="font-semibold text-ink">Security Audit Logs</h2>
                    </div>
                </div>

                {auditLoading ? (
                    <LoadingState message="Loading audit logs..." />
                ) : auditData?.data?.length === 0 ? (
                    <div className="text-center py-12 text-stone">
                        <p>No audit logs found</p>
                    </div>
                ) : (
                    <div>
                        <DataTable
                            columns={auditColumns}
                            data={auditData?.data || []}
                            emptyMessage="No audit logs found"
                        />

                        {/* Pagination */}
                        <div className="p-4 border-t border-whisper">
                            <Pagination
                                page={auditPage}
                                totalPages={auditData?.totalPages || 1}
                                onPageChange={setAuditPage}
                            />
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
