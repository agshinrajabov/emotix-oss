'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { superadminApi } from '@/lib/api/superadmin';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  ArrowLeft,
  User,
  Mail,
  Calendar,
  Trash2,
  Edit,
  Briefcase,
  CheckSquare,
  FileText,
  Zap,
  AlertCircle,
  Coins,
  Plus,
  Minus,
  CheckCircle,
  XCircle,
} from 'lucide-react';
import { api } from '@/lib/api/client';
import { PageHeader } from '@/components/shared/PageHeader';
import { LoadingState } from '@/components/shared/LoadingState';
import { EmptyState } from '@/components/shared/EmptyState';
import { Modal } from '@/components/shared/Modal';
import { TabBar } from '@/components/shared/TabBar';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { SessionsTable, type SessionSummary } from '@/components/sessions/SessionsTable';
import { SessionDetailPanel } from '@/components/sessions/SessionDetailPanel';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function UserDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const userId = params.userId as string;

  const [activeTab, setActiveTab] = useState<'overview' | 'sessions' | 'projects' | 'tasks' | 'deliverables' | 'designs' | 'quotas' | 'credits'>('overview');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showCreditModal, setShowCreditModal] = useState(false);
  const [creditModalMode, setCreditModalMode] = useState<'add' | 'deduct' | 'set'>('add');
  const [creditAmount, setCreditAmount] = useState<number>(100);
  const [creditReason, setCreditReason] = useState<string>('');
  const [creditLoading, setCreditLoading] = useState(false);
  const [userCredits, setUserCredits] = useState<{
    balance: { total: number; subscription: number; purchased: number; rollover: number; bonus: number };
    recentTransactions: any[];
    totalTransactions: number;
  } | null>(null);

  const { data: userDetails, isLoading } = useQuery({
    queryKey: ['user-details', userId],
    queryFn: () => superadminApi.getUserDetails(userId),
  });

  const { data: userSessionsData } = useQuery({
    queryKey: ['user-sessions', userId],
    queryFn: () => superadminApi.getUserSessions(userId),
    enabled: activeTab === 'sessions',
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => superadminApi.deleteUser(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      router.push('/users');
    },
  });

  const deleteProjectMutation = useMutation({
    mutationFn: (projectId: string) => superadminApi.deleteProject(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-details', userId] });
    },
  });

  const deleteTaskMutation = useMutation({
    mutationFn: (taskId: string) => superadminApi.deleteTask(taskId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-details', userId] });
    },
  });

  // Load user credits
  const loadUserCredits = async () => {
    try {
      const response = await api.get(`/superadmin/credits/user/${userId}`);
      setUserCredits(response.data);
    } catch (error) {
      console.error('Failed to load user credits:', error);
    }
  };

  // Adjust user credits
  const handleCreditAdjustment = async () => {
    if (!creditReason.trim()) {
      alert('Please provide a reason for the credit adjustment');
      return;
    }

    setCreditLoading(true);
    try {
      let amount: number;
      let actionText: string;

      if (creditModalMode === 'set') {
        const currentBalance = userCredits?.balance?.total || 0;
        amount = creditAmount - currentBalance;
        actionText = `Set balance to ${creditAmount}`;
      } else if (creditModalMode === 'add') {
        amount = creditAmount;
        actionText = `Added ${creditAmount}`;
      } else {
        amount = -creditAmount;
        actionText = `Deducted ${creditAmount}`;
      }

      await api.post('/superadmin/credits/adjust', {
        userId,
        amount,
        reason: creditReason,
      });

      await loadUserCredits();
      setShowCreditModal(false);
      setCreditAmount(100);
      setCreditReason('');
      alert(`Successfully ${actionText} credits`);
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to adjust credits');
    } finally {
      setCreditLoading(false);
    }
  };

  // Open credit modal with specific mode
  const openCreditModal = (mode: 'add' | 'deduct' | 'set') => {
    setCreditModalMode(mode);
    if (mode === 'set') {
      setCreditAmount(userCredits?.balance?.total || 0);
    } else {
      setCreditAmount(100);
    }
    setCreditReason('');
    setShowCreditModal(true);
  };

  // Load credits when tab changes to credits
  const handleTabChange = (tab: typeof activeTab) => {
    setActiveTab(tab);
    if (tab === 'credits' && !userCredits) {
      loadUserCredits();
    }
  };

  if (isLoading || !userDetails) {
    return (
      <div className="p-8">
        <LoadingState variant="full-page" message="Loading user details..." />
      </div>
    );
  }

  const { user, subscription, workspaces, projects, tasks, deliverables, stats } = userDetails;

  const tabs = [
    {
      value: 'overview',
      label: 'Overview',
      content: (
        <OverviewTab
          user={user}
          subscription={subscription}
          stats={stats}
          tasks={tasks}
          onSubscriptionChange={() => queryClient.invalidateQueries({ queryKey: ['user-details', userId] })}
        />
      ),
    },
    {
      value: 'sessions',
      label: 'Sessions',
      count: userSessionsData?.pagination?.total,
      content: (
        <>
          <SessionsTable
            sessions={(userSessionsData?.data ?? []) as SessionSummary[]}
            onRowClick={(s) => setSelectedSessionId(s.id)}
          />
          {selectedSessionId && (
            <SessionDetailPanel
              sessionId={selectedSessionId}
              onClose={() => setSelectedSessionId(null)}
            />
          )}
        </>
      ),
    },
    {
      value: 'projects',
      label: 'Projects',
      count: projects.length,
      content: (
        <ProjectsTab
          projects={projects}
          onDelete={(id: string) => deleteProjectMutation.mutate(id)}
          isDeleting={deleteProjectMutation.isPending}
        />
      ),
    },
    {
      value: 'tasks',
      label: 'Tasks',
      count: tasks.length,
      content: (
        <TasksTab
          tasks={tasks}
          onDelete={(id: string) => deleteTaskMutation.mutate(id)}
          isDeleting={deleteTaskMutation.isPending}
        />
      ),
    },
    {
      value: 'deliverables',
      label: 'Deliverables',
      count: deliverables.length,
      content: <DeliverablesTab deliverables={deliverables} />,
    },
    {
      value: 'designs',
      label: 'Designs',
      content: <DesignsTab userId={userId} />,
    },
    {
      value: 'quotas',
      label: 'Quotas',
      content: <QuotasTab quotas={userDetails.quotas} />,
    },
    {
      value: 'credits',
      label: 'Credits',
      content: (
        <div className="space-y-6">
          {/* Current Balance */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-6 bg-gradient-to-br from-accent-dim to-blue-50">
              <div className="flex items-center gap-3 mb-2">
                <Coins className="w-6 h-6 text-accent-primary" />
                <span className="text-sm font-medium text-accent-primary">Total Balance</span>
              </div>
              <p className="text-3xl font-bold text-ink">
                {userCredits?.balance?.total?.toFixed(1) || '—'}
              </p>
            </Card>
            <Card className="p-6 bg-gradient-to-br from-success-bg to-green-50">
              <div className="flex items-center gap-3 mb-2">
                <Zap className="w-6 h-6 text-success" />
                <span className="text-sm font-medium text-success-dark">Subscription Credits</span>
              </div>
              <p className="text-3xl font-bold text-ink">
                {userCredits?.balance?.subscription?.toFixed(1) || '—'}
              </p>
            </Card>
            <Card className="p-6 bg-gradient-to-br from-accent-dim to-accent-dim">
              <div className="flex items-center gap-3 mb-2">
                <Briefcase className="w-6 h-6 text-accent-primary" />
                <span className="text-sm font-medium text-accent-primary">Purchased Credits</span>
              </div>
              <p className="text-3xl font-bold text-ink">
                {userCredits?.balance?.purchased?.toFixed(1) || '—'}
              </p>
            </Card>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() => openCreditModal('add')}
              className="bg-success hover:bg-success/90"
            >
              <Plus className="w-4 h-4 mr-2" />
              Add Credits
            </Button>
            <Button
              onClick={() => openCreditModal('deduct')}
              variant="destructive"
            >
              <Minus className="w-4 h-4 mr-2" />
              Deduct Credits
            </Button>
            <Button
              onClick={() => openCreditModal('set')}
              variant="default"
            >
              <Edit className="w-4 h-4 mr-2" />
              Set Balance
            </Button>
            <Button
              onClick={() => loadUserCredits()}
              variant="outline"
            >
              Refresh
            </Button>
          </div>

          {/* Info */}
          <Card className="p-4 bg-warning-bg border-warning-border">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-warning mt-0.5" />
              <div>
                <p className="font-medium text-warning-dark">Credit Adjustment</p>
                <p className="text-sm text-warning-dark mt-1">
                  Use the "Add Credits" button to manually adjust this user's credit balance.
                  All adjustments are logged with the reason you provide.
                </p>
              </div>
            </div>
          </Card>
        </div>
      ),
    },
  ];

  return (
    <div className="p-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push('/users')}
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-ink">
              {user.name || user.email.split('@')[0]}
            </h1>
            <p className="text-sm text-stone">{user.email}</p>
          </div>
        </div>

        <div className="flex gap-3">
          <Button onClick={() => setShowEditModal(true)}>
            <Edit className="w-4 h-4 mr-2" />
            Edit User
          </Button>
          <Button
            onClick={() => setShowDeleteConfirm(true)}
            variant="destructive"
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Delete User
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <StatCard
          title="Workspaces"
          value={stats.totalWorkspaces}
          icon={<Briefcase className="w-5 h-5 text-accent-primary" />}
          subtitle={`${workspaces.length} active`}
        />
        <StatCard
          title="Projects"
          value={stats.totalProjects}
          icon={<FileText className="w-5 h-5 text-success" />}
          subtitle="Across all workspaces"
        />
        <StatCard
          title="Tasks"
          value={stats.totalTasks}
          icon={<CheckSquare className="w-5 h-5 text-accent-primary" />}
          subtitle={`${stats.tasksByStatus.completed} completed`}
        />
        <StatCard
          title="Weight Used"
          value={Number(stats.totalWeightUsed || 0).toFixed(1)}
          icon={<Zap className="w-5 h-5 text-warning" />}
          subtitle="Task complexity"
        />
      </div>

      {/* Tabs */}
      <TabBar
        tabs={tabs}
        value={activeTab}
        onValueChange={(value) => handleTabChange(value as typeof activeTab)}
      />

      {/* Credit Adjustment Modal */}
      {showCreditModal && (
        <Modal
          open={showCreditModal}
          onClose={() => setShowCreditModal(false)}
          title={
            creditModalMode === 'add' ? 'Add Credits' :
            creditModalMode === 'deduct' ? 'Deduct Credits' :
            'Set Balance'
          }
          size="md"
        >
          <div className="space-y-4">
            {/* Current Balance Info */}
            <Card className="p-3 bg-accent-dim">
              <p className="text-sm text-stone">
                Current Balance: <span className="font-semibold text-ink">{userCredits?.balance?.total?.toFixed(1) || 0}</span> credits
              </p>
            </Card>

            <div>
              <Label>
                {creditModalMode === 'set' ? 'New Balance' : 'Amount'}
              </Label>
              <Input
                type="number"
                value={creditAmount}
                onChange={(e) => setCreditAmount(Number(e.target.value))}
                min={creditModalMode === 'set' ? '0' : '1'}
                className="mt-1"
              />
              {creditModalMode === 'set' && (
                <p className="text-xs text-stone mt-1">
                  This will {creditAmount > (userCredits?.balance?.total || 0) ? 'add' : 'deduct'}{' '}
                  {Math.abs(creditAmount - (userCredits?.balance?.total || 0)).toFixed(1)} credits
                </p>
              )}
            </div>

            <div>
              <Label>Reason *</Label>
              <textarea
                value={creditReason}
                onChange={(e) => setCreditReason(e.target.value)}
                placeholder={
                  creditModalMode === 'add' ? 'e.g., Bonus for being an early adopter' :
                  creditModalMode === 'deduct' ? 'e.g., Refund adjustment' :
                  'e.g., Balance correction'
                }
                rows={3}
                className="w-full px-4 py-2 border border-whisper rounded-lg focus:ring-2 focus:ring-accent-primary focus:border-accent-primary mt-1"
              />
            </div>

            <div className="flex gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => setShowCreditModal(false)}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                onClick={handleCreditAdjustment}
                disabled={creditLoading}
                className={`flex-1 ${
                  creditModalMode === 'add' ? 'bg-success hover:bg-success/90' :
                  creditModalMode === 'deduct' ? 'bg-error hover:bg-error/90' :
                  ''
                }`}
              >
                {creditModalMode === 'add' && <Plus className="w-4 h-4 mr-2" />}
                {creditModalMode === 'deduct' && <Minus className="w-4 h-4 mr-2" />}
                {creditModalMode === 'set' && <Edit className="w-4 h-4 mr-2" />}
                {creditLoading ? 'Processing...' :
                  creditModalMode === 'add' ? `Add ${creditAmount} Credits` :
                  creditModalMode === 'deduct' ? `Deduct ${creditAmount} Credits` :
                  `Set to ${creditAmount} Credits`
                }
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <DeleteConfirmModal
          userName={user.name || user.email.split('@')[0]}
          userEmail={user.email}
          onConfirm={() => deleteMutation.mutate(userId)}
          onCancel={() => setShowDeleteConfirm(false)}
          isDeleting={deleteMutation.isPending}
        />
      )}

      {/* Edit User Modal */}
      {showEditModal && (
        <EditUserModal
          user={user}
          onClose={() => setShowEditModal(false)}
          onSuccess={() => {
            setShowEditModal(false);
            queryClient.invalidateQueries({ queryKey: ['user-details', userId] });
          }}
        />
      )}
    </div>
  );
}

function StatCard({ title, value, icon, subtitle }: {
  title: string;
  value: number | string;
  icon: React.ReactNode;
  subtitle: string;
}) {
  return (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-stone text-sm">{title}</h3>
        {icon}
      </div>
      <p className="text-3xl font-bold text-ink">{value}</p>
      <p className="mt-2 text-sm text-stone">{subtitle}</p>
    </Card>
  );
}

function OverviewTab({ user, subscription, stats, tasks, onSubscriptionChange }: any) {
  const recentTasks = tasks.slice(0, 10);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [planLoading, setPlanLoading] = useState(false);

  return (
    <div className="space-y-6">
      {/* User Info */}
      <div className="grid grid-cols-2 gap-4">
        <InfoRow icon={<Mail />} label="Email" value={user.email} />
        <InfoRow icon={<User />} label="Name" value={user.name || user.email.split('@')[0]} />
        <InfoRow icon={<Calendar />} label="Joined" value={new Date(user.createdAt).toLocaleDateString()} />
        <InfoRow
          icon={<Zap />}
          label="Plan"
          value={subscription?.planTier?.toUpperCase() || 'FREE'}
        />
      </div>

      {/* Account Security Section */}
      <Card className="p-5 bg-gradient-to-r from-accent-dim to-blue-50">
        <h3 className="font-semibold text-ink mb-4 flex items-center gap-2">
          <span>🔐</span>
          Account Security
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="p-3">
            <p className="text-xs text-stone mb-1">Email Verified</p>
            <p className={`font-semibold ${user.emailVerified ? 'text-success' : 'text-error'}`}>
              {user.emailVerified ? '✓ Verified' : '✗ Not Verified'}
            </p>
          </Card>
          <Card className="p-3">
            <p className="text-xs text-stone mb-1">Last Login</p>
            <p className="font-medium text-ink">
              {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString() : 'Never'}
            </p>
          </Card>
          <Card className="p-3">
            <p className="text-xs text-stone mb-1">Last Login IP</p>
            <p className="font-mono text-sm text-ink">
              {user.lastLoginIp || '—'}
            </p>
          </Card>
          <Card className="p-3">
            <p className="text-xs text-stone mb-1">Account Status</p>
            <p className={`font-semibold ${user.isActive ? 'text-success' : 'text-error'}`}>
              {user.isActive ? '✓ Active' : '✗ Banned'}
            </p>
          </Card>
        </div>
      </Card>

      {/* Subscription Details Section */}
      <Card className="p-5 bg-gradient-to-r from-accent-dim to-blue-50">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-ink flex items-center gap-2">
            <span>💳</span>
            Subscription Details
          </h3>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowPlanModal(true)}
            >
              Change Plan
            </Button>
            {subscription && (
              <Button
                variant="destructive"
                size="sm"
                disabled={planLoading}
                onClick={async () => {
                  if (!confirm('Cancel this subscription? User will revert to free tier.')) return;
                  setPlanLoading(true);
                  try {
                    await api.delete(`/superadmin/users/${user.id}/subscription`);
                    onSubscriptionChange?.();
                  } catch (e: any) {
                    alert(e.response?.data?.error || 'Failed to cancel subscription');
                  } finally {
                    setPlanLoading(false);
                  }
                }}
              >
                Cancel Subscription
              </Button>
            )}
          </div>
        </div>
        {subscription ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card className="p-3">
              <p className="text-xs text-stone mb-1">Stripe Customer ID</p>
              {subscription.stripeCustomerId?.startsWith('manual_') ? (
                <p className="font-mono text-xs text-stone italic">Manual Plan</p>
              ) : subscription.stripeCustomerId ? (
                <a
                  href={`https://dashboard.stripe.com/customers/${subscription.stripeCustomerId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-xs text-accent-primary hover:underline"
                >
                  {subscription.stripeCustomerId.slice(0, 18)}...
                </a>
              ) : (
                <p className="text-stone">—</p>
              )}
            </Card>
            <Card className="p-3">
              <p className="text-xs text-stone mb-1">Plan Tier</p>
              <p className={`font-semibold ${
                subscription.planTier === 'pro' ? 'text-accent-primary' :
                subscription.planTier === 'team' ? 'text-info' :
                subscription.planTier === 'enterprise' ? 'text-warning' : 'text-stone'
              }`}>
                {subscription.planTier?.toUpperCase() || 'FREE'}
              </p>
            </Card>
            <Card className="p-3">
              <p className="text-xs text-stone mb-1">Subscription Status</p>
              <p className={`font-semibold ${
                subscription.status === 'active' ? 'text-success' :
                subscription.status === 'trialing' ? 'text-accent-primary' :
                subscription.status === 'past_due' ? 'text-warning' : 'text-error'
              }`}>
                {subscription.status?.charAt(0).toUpperCase() + subscription.status?.slice(1)}
              </p>
            </Card>
            <Card className="p-3">
              <p className="text-xs text-stone mb-1">Period Ends</p>
              <p className="font-medium text-ink">
                {subscription.currentPeriodEnd
                  ? new Date(subscription.currentPeriodEnd).toLocaleDateString()
                  : '—'}
              </p>
            </Card>
          </div>
        ) : (
          <p className="text-sm text-stone">No subscription. User is on the free tier.</p>
        )}
      </Card>

      {/* Change Plan Modal */}
      {showPlanModal && (
        <Modal open={showPlanModal} title="Change Subscription Plan" onClose={() => setShowPlanModal(false)}>
          <div className="space-y-4">
            <p className="text-sm text-stone">Select a plan for <strong>{user.email}</strong></p>
            <div className="grid grid-cols-3 gap-3">
              {(['free', 'starter', 'pro'] as const).map((tier) => (
                <button
                  key={tier}
                  disabled={planLoading}
                  className={`p-4 rounded-lg border-2 text-center transition-colors ${
                    subscription?.planTier === tier
                      ? 'border-accent-primary bg-accent-dim'
                      : 'border-whisper hover:border-accent-primary/50'
                  }`}
                  onClick={async () => {
                    if (subscription?.planTier === tier) return;
                    setPlanLoading(true);
                    try {
                      if (tier === 'free') {
                        await api.delete(`/superadmin/users/${user.id}/subscription`);
                      } else {
                        await api.put(`/superadmin/users/${user.id}/subscription`, { planTier: tier });
                      }
                      onSubscriptionChange?.();
                      setShowPlanModal(false);
                    } catch (e: any) {
                      alert(e.response?.data?.error || 'Failed to change plan');
                    } finally {
                      setPlanLoading(false);
                    }
                  }}
                >
                  <p className="font-bold text-ink text-lg">{tier.toUpperCase()}</p>
                  <p className="text-xs text-stone mt-1">
                    {tier === 'free' ? '$0/mo' : tier === 'starter' ? '$29/mo' : '$79/mo'}
                  </p>
                  {subscription?.planTier === tier && (
                    <p className="text-xs text-accent-primary mt-2">Current Plan</p>
                  )}
                </button>
              ))}
            </div>
            {planLoading && <p className="text-sm text-stone text-center">Updating...</p>}
          </div>
        </Modal>
      )}

      {/* Task Status Breakdown */}
      <div>
        <h3 className="font-semibold text-ink mb-3">Task Status Breakdown</h3>
        <div className="grid grid-cols-4 gap-3">
          <StatusCard label="Pending" count={stats.tasksByStatus.pending} color="gray" />
          <StatusCard label="In Progress" count={stats.tasksByStatus.in_progress} color="blue" />
          <StatusCard label="Completed" count={stats.tasksByStatus.completed} color="green" />
          <StatusCard label="Blocked" count={stats.tasksByStatus.blocked} color="red" />
        </div>
      </div>

      {/* Recent Tasks */}
      <div>
        <h3 className="font-semibold text-ink mb-3">Recent Tasks</h3>
        <div className="space-y-2">
          {recentTasks.map((task: any) => (
            <Card key={task.id} className="p-3 flex items-center justify-between">
              <div className="flex-1">
                <p className="font-medium text-ink text-sm">{task.title}</p>
                <p className="text-xs text-stone">{task.project?.name}</p>
              </div>
              <TaskStatusBadge status={task.status} />
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

function ProjectsTab({ projects, onDelete, isDeleting }: any) {
  if (projects.length === 0) {
    return <EmptyState icon={FileText} title="No projects yet" />;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="border-b border-whisper">
          <tr>
            <th className="pb-3 text-left text-sm font-semibold text-stone">Project Name</th>
            <th className="pb-3 text-left text-sm font-semibold text-stone">Workspace</th>
            <th className="pb-3 text-left text-sm font-semibold text-stone">Status</th>
            <th className="pb-3 text-left text-sm font-semibold text-stone">Created</th>
            <th className="pb-3 text-right text-sm font-semibold text-stone">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-whisper">
          {projects.map((project: any) => (
            <tr key={project.id} className="hover:bg-accent-dim/30">
              <td className="py-3 text-sm font-medium text-ink">{project.name}</td>
              <td className="py-3 text-sm text-stone">{project.workspace?.name}</td>
              <td className="py-3 text-sm">
                <StatusBadge variant="success">
                  {project.status || 'active'}
                </StatusBadge>
              </td>
              <td className="py-3 text-sm text-stone">
                {new Date(project.createdAt).toLocaleDateString()}
              </td>
              <td className="py-3 text-right">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onDelete(project.id)}
                  disabled={isDeleting}
                >
                  <Trash2 className="w-4 h-4 text-error" />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TasksTab({ tasks, onDelete, isDeleting }: any) {
  const [expandedTask, setExpandedTask] = useState<string | null>(null);
  const [expandedParents, setExpandedParents] = useState<Set<string>>(new Set());

  if (tasks.length === 0) {
    return <EmptyState icon={CheckSquare} title="No tasks yet" />;
  }

  const parentTasks = tasks.filter((t: any) => !t.parentTaskId);
  const childTasksMap = new Map<string, any[]>();

  tasks.forEach((task: any) => {
    if (task.parentTaskId) {
      const children = childTasksMap.get(task.parentTaskId) || [];
      children.push(task);
      childTasksMap.set(task.parentTaskId, children);
    }
  });

  childTasksMap.forEach((children) => {
    children.sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
  });

  const toggleParent = (parentId: string) => {
    setExpandedParents(prev => {
      const next = new Set(prev);
      if (next.has(parentId)) {
        next.delete(parentId);
      } else {
        next.add(parentId);
      }
      return next;
    });
  };

  const hasChildren = (taskId: string) => childTasksMap.has(taskId) && childTasksMap.get(taskId)!.length > 0;

  const renderTaskRow = (task: any, isChild: boolean = false) => (
    <tr
      key={task.id}
      className={`hover:bg-accent-dim/30 ${isChild ? 'bg-accent-dim/10' : ''}`}
    >
      <td className="py-3 text-sm font-medium text-ink">
        <div className={isChild ? 'pl-8' : ''}>
          <div className="flex items-center gap-2">
            {!isChild && hasChildren(task.id) && (
              <button
                onClick={() => toggleParent(task.id)}
                className="w-5 h-5 flex items-center justify-center text-stone hover:text-ink hover:bg-accent-dim rounded"
              >
                {expandedParents.has(task.id) ? (
                  <Minus className="w-3 h-3" />
                ) : (
                  <Plus className="w-3 h-3" />
                )}
              </button>
            )}
            {!isChild && !hasChildren(task.id) && <span className="w-5" />}
            {isChild && <span className="text-stone text-xs mr-1">└─</span>}
            <span className={isChild ? 'text-stone' : ''}>{task.title}</span>
            {!isChild && hasChildren(task.id) && (
              <StatusBadge variant="accent" size="sm">
                {childTasksMap.get(task.id)!.length} subtasks
              </StatusBadge>
            )}
            {task.status === 'blocked' && task.blockedReason && (
              <button
                onClick={() => setExpandedTask(expandedTask === task.id ? null : task.id)}
                className="text-error hover:text-error/80"
              >
                <AlertCircle className="w-4 h-4" />
              </button>
            )}
          </div>
          {task.status === 'blocked' && task.blockedReason && expandedTask === task.id && (
            <Card className="mt-2 p-3 bg-error-bg border-error-border ml-5">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-error mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs font-medium text-error">Blocked Reason:</p>
                  <p className="text-xs text-error mt-1">{task.blockedReason}</p>
                </div>
              </div>
            </Card>
          )}
        </div>
      </td>
      <td className="py-3 text-sm text-stone">
        {isChild ? <span className="text-stone">—</span> : task.project?.name}
      </td>
      <td className="py-3"><TaskStatusBadge status={task.status} /></td>
      <td className="py-3"><PriorityBadge priority={task.priority} /></td>
      <td className="py-3 text-right">
        <TaskCostBreakdown costBreakdown={task.costBreakdown} />
      </td>
      <td className="py-3 text-right">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onDelete(task.id)}
          disabled={isDeleting}
        >
          <Trash2 className="w-4 h-4 text-error" />
        </Button>
      </td>
    </tr>
  );

  return (
    <div className="overflow-x-auto">
      <div className="flex items-center gap-4 mb-3 text-xs text-stone">
        <span className="flex items-center gap-1">
          <Plus className="w-3 h-3" /> Click to expand subtasks
        </span>
        <span className="flex items-center gap-1">
          <StatusBadge variant="accent" size="sm">N subtasks</StatusBadge>
          = has child tasks
        </span>
      </div>

      <table className="w-full">
        <thead className="border-b border-whisper">
          <tr>
            <th className="pb-3 text-left text-sm font-semibold text-stone">Task Title</th>
            <th className="pb-3 text-left text-sm font-semibold text-stone">Project</th>
            <th className="pb-3 text-left text-sm font-semibold text-stone">Status</th>
            <th className="pb-3 text-left text-sm font-semibold text-stone">Priority</th>
            <th className="pb-3 text-right text-sm font-semibold text-stone">Cost 💰</th>
            <th className="pb-3 text-right text-sm font-semibold text-stone">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-whisper">
          {parentTasks.map((task: any) => (
            <>
              {renderTaskRow(task, false)}
              {expandedParents.has(task.id) && childTasksMap.get(task.id)?.map((child: any) => (
                renderTaskRow(child, true)
              ))}
            </>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TaskCostBreakdown({ costBreakdown }: { costBreakdown: any }) {
  const [showDetails, setShowDetails] = useState(false);

  if (!costBreakdown || costBreakdown.total === 0) {
    return <span className="text-xs text-stone">$0.00</span>;
  }

  const getModelDisplayName = (model: string): string => {
    const lowerModel = model.toLowerCase();
    if (lowerModel.includes('gemini')) return 'Gemini';
    if (lowerModel.includes('deepseek')) return 'DeepSeek';
    if (lowerModel.includes('gpt-4o-mini')) return 'GPT-4o-mini';
    if (lowerModel.includes('gpt-4o')) return 'GPT-4o';
    if (lowerModel.includes('gpt-4')) return 'GPT-4';
    if (lowerModel.includes('gpt-3.5')) return 'GPT-3.5';
    return model;
  };

  const getModelColor = (modelName: string): { text: string } => {
    if (modelName.includes('Gemini')) return { text: 'text-accent-primary' };
    if (modelName.includes('DeepSeek')) return { text: 'text-info' };
    if (modelName.includes('GPT')) return { text: 'text-success' };
    return { text: 'text-stone' };
  };

  const totalCost = costBreakdown.total.toFixed(3);
  const modelEntries = Object.entries(costBreakdown.byModel);

  return (
    <div
      className="relative group"
      onMouseEnter={() => setShowDetails(true)}
      onMouseLeave={() => setShowDetails(false)}
    >
      <span className="text-sm font-semibold text-success cursor-pointer px-2 py-1 rounded hover:bg-success-bg transition-colors">
        ${totalCost}
      </span>

      {showDetails && modelEntries.length > 0 && (
        <Card
          className="absolute right-0 top-full mt-1 p-3 z-30 min-w-[200px] shadow-xl"
          onMouseEnter={() => setShowDetails(true)}
          onMouseLeave={() => setShowDetails(false)}
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-stone mb-2 pb-2 border-b border-whisper">
            <span>💰</span>
            <span>Cost by Model</span>
          </div>

          <div className="space-y-1.5">
            {modelEntries.map(([model, cost]: [string, any]) => {
              const displayName = getModelDisplayName(model);
              const colors = getModelColor(displayName);
              const modelCost = Number(cost).toFixed(4);

              return (
                <div key={model} className="flex items-center justify-between text-xs">
                  <span className={`font-medium ${colors.text}`}>
                    {displayName}:
                  </span>
                  <span className="font-mono font-semibold text-ink">
                    ${modelCost}
                  </span>
                </div>
              );
            })}

            <div className="flex items-center justify-between text-xs pt-1.5 mt-1.5 border-t border-whisper font-bold">
              <span className="text-stone">Total:</span>
              <span className="text-success font-mono">
                ${totalCost}
              </span>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

function DeliverablesTab({ deliverables }: any) {
  const [selectedDeliverable, setSelectedDeliverable] = useState<any>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const deleteMutation = useMutation({
    mutationFn: (deliverableId: string) => superadminApi.deleteDeliverable(deliverableId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-details'] });
      setShowDeleteConfirm(null);
    },
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'success';
      case 'in_progress': return 'accent';
      case 'pending': return 'warning';
      case 'needs_review': return 'warning';
      default: return 'default';
    }
  };

  if (deliverables.length === 0) {
    return <EmptyState icon={FileText} title="No reports/deliverables yet" />;
  }

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {deliverables.map((deliverable: any) => (
          <Card key={deliverable.id} className="p-4 hover:shadow-md transition-shadow">
            <div className="flex items-start justify-between mb-3">
              <div className="flex-1">
                <h4 className="font-medium text-ink text-sm line-clamp-2">{deliverable.title}</h4>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs text-stone">{deliverable.type}</span>
                  {deliverable.status && (
                    <StatusBadge variant={getStatusColor(deliverable.status) as any} size="sm">
                      {deliverable.status}
                    </StatusBadge>
                  )}
                </div>
              </div>
              <FileText className="w-5 h-5 text-accent-primary flex-shrink-0" />
            </div>

            <div className="text-xs text-stone space-y-1">
              <p className="truncate">📋 Task: {deliverable.task?.title || 'N/A'}</p>
              <p className="truncate">📁 Project: {deliverable.task?.project?.name || 'N/A'}</p>
              {deliverable.agentName && (
                <p className="truncate">🤖 Agent: {deliverable.agentName} ({deliverable.agentRole})</p>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-stone">
              <span>{new Date(deliverable.createdAt).toLocaleDateString()}</span>
              {deliverable.isPublic && (
                <span className="text-success font-medium">🌐 Public</span>
              )}
            </div>

            <div className="mt-3 flex gap-2">
              <Button
                size="sm"
                onClick={() => setSelectedDeliverable(deliverable)}
                className="flex-1"
              >
                View Content
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setShowDeleteConfirm(deliverable.id)}
              >
                Delete
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {/* Deliverable Content Modal */}
      {selectedDeliverable && (
        <Modal
          open={!!selectedDeliverable}
          onClose={() => setSelectedDeliverable(null)}
          title={selectedDeliverable.title}
          size="xl"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="text-sm text-stone">{selectedDeliverable.type}</span>
              {selectedDeliverable.status && (
                <StatusBadge variant={getStatusColor(selectedDeliverable.status) as any}>
                  {selectedDeliverable.status}
                </StatusBadge>
              )}
              {selectedDeliverable.agentName && (
                <span className="text-sm text-stone">by {selectedDeliverable.agentName}</span>
              )}
            </div>

            {selectedDeliverable.artifacts && selectedDeliverable.artifacts.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-ink mb-3">Artifacts ({selectedDeliverable.artifacts.length})</h4>
                <div className="grid grid-cols-2 gap-3">
                  {selectedDeliverable.artifacts.map((artifact: any, idx: number) => (
                    <Card key={idx} className="p-3 bg-accent-dim">
                      <p className="font-medium text-ink text-xs">{artifact.title || artifact.type}</p>
                      <p className="text-stone text-xs mt-1">{artifact.description || 'No description'}</p>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            <div className="prose max-w-none">
              {selectedDeliverable.content && typeof selectedDeliverable.content === 'string' && selectedDeliverable.content.includes('<svg') ? (
                <div dangerouslySetInnerHTML={{ __html: selectedDeliverable.content }} />
              ) : selectedDeliverable.content && typeof selectedDeliverable.content === 'string' && selectedDeliverable.content.includes('<') ? (
                <iframe srcDoc={selectedDeliverable.content} className="w-full h-[600px] border-0" />
              ) : (
                <pre className="bg-accent-dim p-4 rounded text-sm overflow-auto max-h-[500px]">
                  {JSON.stringify(selectedDeliverable.content, null, 2)}
                </pre>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <Modal
          open={!!showDeleteConfirm}
          onClose={() => setShowDeleteConfirm(null)}
          title="Delete Deliverable?"
          size="sm"
        >
          <div className="space-y-4">
            <p className="text-sm text-stone">This action cannot be undone.</p>
            <div className="flex gap-3 justify-end">
              <Button
                variant="outline"
                onClick={() => setShowDeleteConfirm(null)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => deleteMutation.mutate(showDeleteConfirm)}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

function QuotasTab({ quotas }: any) {
  if (!quotas || quotas.length === 0) {
    return (
      <EmptyState
        icon={Zap}
        title="No Quota Records"
        description="This user has no workspace-specific quota records. Quota tracking starts when the user performs tasks in their workspaces."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="text-sm text-stone mb-4">
        Usage statistics per workspace
      </div>
      {quotas.map((quota: any) => (
        <Card key={quota.id} className="p-4 hover:border-accent-primary transition-colors">
          <h4 className="font-medium text-ink mb-3 flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-accent-primary" />
            {quota.workspace?.name || 'Unknown Workspace'}
          </h4>
          <div className="grid grid-cols-3 gap-4 text-sm">
            <Card className="p-3 bg-accent-dim">
              <p className="text-stone text-xs mb-1">Tasks Used</p>
              <p className="font-semibold text-ink text-lg">{quota.tasksUsed || 0}</p>
            </Card>
            <Card className="p-3 bg-accent-dim">
              <p className="text-stone text-xs mb-1">Weight Used</p>
              <p className="font-semibold text-ink text-lg">{Number(quota.taskWeightUsed || 0).toFixed(1)}</p>
            </Card>
            <Card className="p-3 bg-accent-dim">
              <p className="text-stone text-xs mb-1">Agents Used</p>
              <p className="font-semibold text-ink text-lg">{quota.agentsUsed || 0}</p>
            </Card>
          </div>
        </Card>
      ))}
    </div>
  );
}

function DesignsTab({ userId }: { userId: string }) {
  const [selectedDesign, setSelectedDesign] = useState<any>(null);

  const { data: designs = [], isLoading } = useQuery({
    queryKey: ['user-designs', userId],
    queryFn: () => superadminApi.getUserDesigns(userId),
  });

  const getStyleColor = (style: string) => {
    const colors: Record<string, { bg: string; text: string }> = {
      minimal: { bg: 'bg-paper', text: 'text-stone' },
      bold: { bg: 'bg-error-bg', text: 'text-error' },
      playful: { bg: 'bg-accent-dim', text: 'text-accent-primary' },
      corporate: { bg: 'bg-accent-dim', text: 'text-accent-primary' },
      luxury: { bg: 'bg-warning-bg', text: 'text-warning-dark' },
      startup: { bg: 'bg-accent-dim', text: 'text-accent-primary' },
      healthcare: { bg: 'bg-success-bg', text: 'text-success-dark' },
      fintech: { bg: 'bg-info-bg', text: 'text-info' },
      ecommerce: { bg: 'bg-warning-bg', text: 'text-warning-dark' },
      saas: { bg: 'bg-accent-dim', text: 'text-accent-primary' },
    };
    return colors[style] || { bg: 'bg-paper', text: 'text-stone' };
  };

  const getDeviceIcon = (deviceType: string) => {
    switch (deviceType) {
      case 'mobile': return '📱';
      case 'tablet': return '📲';
      case 'desktop': return '🖥️';
      default: return '📱';
    }
  };

  if (isLoading) {
    return <LoadingState variant="full-page" message="Loading designs..." />;
  }

  if (designs.length === 0) {
    return (
      <EmptyState
        title="No UI designs yet"
        description="AI-generated high-fidelity designs will appear here"
      />
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {designs.map((design: any) => {
          const styleColor = getStyleColor(design.style);

          return (
            <Card
              key={design.id}
              className="overflow-hidden hover:shadow-md transition-shadow"
            >
              <div
                className="relative aspect-[4/3] overflow-hidden cursor-pointer"
                style={{
                  backgroundColor: design.darkMode ? '#1a1a1a' : '#f8f8f8',
                }}
                onClick={() => setSelectedDesign(design)}
              >
                <div
                  dangerouslySetInnerHTML={{ __html: design.content }}
                  className="absolute inset-0 flex items-center justify-center p-2 [&>svg]:max-w-full [&>svg]:max-h-full [&>svg]:w-auto [&>svg]:h-auto"
                  style={{ transform: 'scale(0.4)', transformOrigin: 'center' }}
                />

                <div className="absolute top-2 left-2">
                  <StatusBadge variant="default" size="sm">
                    {getDeviceIcon(design.deviceType)} {design.deviceType}
                  </StatusBadge>
                </div>

                {design.darkMode && (
                  <div className="absolute top-2 right-2">
                    <StatusBadge variant="default" size="sm">
                      🌙 Dark
                    </StatusBadge>
                  </div>
                )}
              </div>

              <div className="p-3">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h4 className="font-medium text-ink text-sm line-clamp-1">{design.screenName}</h4>
                  <StatusBadge variant="default" size="sm" className={`${styleColor.bg} ${styleColor.text}`}>
                    {design.style}
                  </StatusBadge>
                </div>

                <div className="text-xs text-stone space-y-1">
                  <p className="truncate">🤖 Agent: {design.agent?.name || 'N/A'}</p>
                  <p className="truncate">📁 Project: {design.project?.name || 'N/A'}</p>
                  <p className="truncate">📋 Task: {design.task?.title || 'N/A'}</p>
                </div>

                <div className="mt-2 flex items-center justify-between text-xs text-stone">
                  <span>{new Date(design.createdAt).toLocaleDateString()}</span>
                  {design.status === 'copied_to_figma' && (
                    <span className="text-success font-medium">
                      ✅ Copied {design.copyCount}×
                    </span>
                  )}
                </div>

                <Button
                  size="sm"
                  onClick={() => setSelectedDesign(design)}
                  className="w-full mt-3"
                >
                  View Design
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Design Preview Modal */}
      {selectedDesign && (
        <Modal
          open={!!selectedDesign}
          onClose={() => setSelectedDesign(null)}
          title={selectedDesign.screenName}
          size="xl"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <StatusBadge variant="default" className={`${getStyleColor(selectedDesign.style).bg} ${getStyleColor(selectedDesign.style).text}`}>
                {selectedDesign.style}
              </StatusBadge>
              <span className="text-sm text-stone">
                {getDeviceIcon(selectedDesign.deviceType)} {selectedDesign.deviceType}
              </span>
              <span className="text-sm text-stone">
                {selectedDesign.metadata?.dimensions?.width}×{selectedDesign.metadata?.dimensions?.height}
              </span>
              {selectedDesign.darkMode && (
                <span className="text-sm text-stone">🌙 Dark Mode</span>
              )}
              {selectedDesign.agent && (
                <span className="text-sm text-stone">by {selectedDesign.agent.name}</span>
              )}
            </div>

            <Card
              className="p-8 flex items-center justify-center"
              style={{
                backgroundColor: selectedDesign.darkMode ? '#1a1a1a' : '#f8f8f8',
                minHeight: '500px',
              }}
            >
              <div
                dangerouslySetInnerHTML={{ __html: selectedDesign.content }}
                className="[&>svg]:max-w-full [&>svg]:max-h-[70vh] [&>svg]:w-auto [&>svg]:h-auto"
              />
            </Card>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <Card className="p-3 bg-accent-dim">
                <p className="text-stone">Screen Type</p>
                <p className="font-medium text-ink">{selectedDesign.screenType}</p>
              </Card>
              <Card className="p-3 bg-accent-dim">
                <p className="text-stone">Style</p>
                <p className="font-medium text-ink capitalize">{selectedDesign.style}</p>
              </Card>
              <Card className="p-3 bg-accent-dim">
                <p className="text-stone">Copy Count</p>
                <p className="font-medium text-ink">{selectedDesign.copyCount}×</p>
              </Card>
              <Card className="p-3 bg-accent-dim">
                <p className="text-stone">Export Count</p>
                <p className="font-medium text-ink">{selectedDesign.exportCount}×</p>
              </Card>
            </div>

            {selectedDesign.metadata?.components && (
              <div>
                <p className="text-sm text-stone mb-2">Components:</p>
                <div className="flex flex-wrap gap-2">
                  {selectedDesign.metadata.components.map((comp: string, idx: number) => (
                    <StatusBadge key={idx} variant="default" size="sm">
                      {comp}
                    </StatusBadge>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}

// Helper components
function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Card className="p-3 bg-accent-dim flex items-center gap-3">
      <div className="text-stone">{icon}</div>
      <div>
        <p className="text-xs text-stone">{label}</p>
        <p className="font-medium text-ink text-sm">{value}</p>
      </div>
    </Card>
  );
}

function StatusCard({ label, count, color }: { label: string; count: number; color: string }) {
  const colors = {
    gray: 'bg-paper text-stone',
    blue: 'bg-accent-dim text-accent-primary',
    green: 'bg-success-bg text-success',
    red: 'bg-error-bg text-error',
  };

  return (
    <Card className={`${colors[color as keyof typeof colors]} p-3 text-center`}>
      <p className="text-2xl font-bold">{count}</p>
      <p className="text-xs font-medium mt-1">{label}</p>
    </Card>
  );
}

function TaskStatusBadge({ status }: { status: string }) {
  const variants: Record<string, 'default' | 'accent' | 'success' | 'error'> = {
    pending: 'default',
    in_progress: 'accent',
    completed: 'success',
    blocked: 'error',
  };

  return (
    <StatusBadge variant={variants[status] || 'default'}>
      {status.replace('_', ' ')}
    </StatusBadge>
  );
}

function PriorityBadge({ priority }: { priority: string }) {
  const variants: Record<string, 'default' | 'accent' | 'warning' | 'error'> = {
    low: 'default',
    medium: 'accent',
    high: 'warning',
    urgent: 'error',
  };

  return (
    <StatusBadge variant={variants[priority] || 'default'}>
      {priority}
    </StatusBadge>
  );
}

function DeleteConfirmModal({ userName, userEmail, onConfirm, onCancel, isDeleting }: any) {
  return (
    <Modal
      open={true}
      onClose={onCancel}
      title="Delete User"
      size="sm"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-3 bg-error-bg rounded-full">
            <AlertCircle className="w-6 h-6 text-error" />
          </div>
        </div>

        <p className="text-stone">
          Are you sure you want to delete <strong className="text-ink">{userName}</strong> ({userEmail})?
        </p>

        <Card className="p-3 bg-error-bg border-error-border">
          <p className="text-sm text-error font-medium">⚠️ This action cannot be undone!</p>
          <p className="text-xs text-error mt-1">
            All workspaces, projects, tasks, and deliverables will be permanently deleted.
          </p>
        </Card>

        <div className="flex gap-3">
          <Button
            variant="outline"
            onClick={onCancel}
            disabled={isDeleting}
            className="flex-1"
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={isDeleting}
            className="flex-1"
          >
            {isDeleting ? 'Deleting...' : 'Delete User'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function EditUserModal({ user, onClose, onSuccess }: any) {
  const [formData, setFormData] = useState({
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
  });

  const queryClient = useQueryClient();

  const updateMutation = useMutation({
    mutationFn: (updates: any) => superadminApi.updateUserDetails(user.id, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-details', user.id] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      onSuccess();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate(formData);
  };

  return (
    <Modal
      open={true}
      onClose={onClose}
      title="Edit User"
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label>Email</Label>
          <Input
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            className="mt-1"
            required
          />
        </div>

        <div>
          <Label>First Name</Label>
          <Input
            type="text"
            value={formData.firstName}
            onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
            className="mt-1"
            required
          />
        </div>

        <div>
          <Label>Last Name</Label>
          <Input
            type="text"
            value={formData.lastName}
            onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
            className="mt-1"
            required
          />
        </div>

        <div className="flex gap-3 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={updateMutation.isPending}
            className="flex-1"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={updateMutation.isPending}
            className="flex-1"
          >
            {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
