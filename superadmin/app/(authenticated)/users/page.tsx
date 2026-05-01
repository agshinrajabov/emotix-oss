'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { useRouter } from 'next/navigation';
import {
  Eye,
  Edit,
  Ban,
  Trash2,
  Coins,
  RefreshCw,
  CheckCircle,
  XCircle,
  Clock,
  User as UserIcon,
} from 'lucide-react';
import EditPlanModal from '@/components/users/EditPlanModal';
import EditQuotaModal from '@/components/users/EditQuotaModal';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchInput } from '@/components/shared/SearchInput';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { DataTable, Column } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { LoadingState } from '@/components/shared/LoadingState';
import { EmptyState } from '@/components/shared/EmptyState';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

interface User {
  id: string;
  email: string;
  name: string;
  isActive: boolean;
  isSuperAdmin: boolean;
  createdAt: string;
  plan: 'FREE' | 'PRO' | 'TEAM';
  totalCost: number;
  totalTokens: number;
  projectsUsed: number;
  tasksUsed: number;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  emailVerified: boolean;
  stripeCustomerId: string | null;
  subscriptionEndsAt: string | null;
  deletedAt: string | null;
}

export default function UsersPage() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPlan, setFilterPlan] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [editPlanOpen, setEditPlanOpen] = useState(false);
  const [editQuotaOpen, setEditQuotaOpen] = useState(false);

  // Delete confirmation modal state
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [userToDelete, setUserToDelete] = useState<User | null>(null);

  // Ban/Unban confirmation state
  const [banConfirmOpen, setBanConfirmOpen] = useState(false);
  const [userToBan, setUserToBan] = useState<User | null>(null);

  // Restore confirmation state
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [userToRestore, setUserToRestore] = useState<User | null>(null);

  // Fetch users
  const { data: users, isLoading } = useQuery({
    queryKey: ['superadmin-users'],
    queryFn: async () => {
      const response = await api.get('/superadmin/users');
      return response.data.data as User[];
    },
  });

  // Ban/Unban mutation
  const banMutation = useMutation({
    mutationFn: async ({ userId, isActive }: { userId: string; isActive: boolean }) => {
      await api.patch(`/superadmin/users/${userId}/status`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['superadmin-users'] });
      setBanConfirmOpen(false);
      setUserToBan(null);
    },
  });

  // Delete user mutation (SOFT DELETE - 30 day recovery)
  const deleteMutation = useMutation({
    mutationFn: async (userId: string) => {
      await api.delete(`/superadmin/users/${userId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['superadmin-users'] });
      setDeleteConfirmOpen(false);
      setUserToDelete(null);
      setDeleteConfirmText('');
    },
  });

  // Restore user mutation
  const restoreMutation = useMutation({
    mutationFn: async (userId: string) => {
      await api.post(`/superadmin/users/${userId}/restore`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['superadmin-users'] });
      setRestoreConfirmOpen(false);
      setUserToRestore(null);
    },
  });

  // Filter users
  const filteredUsers = users?.filter((user) => {
    const matchesSearch =
      user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.name.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesPlan = filterPlan === 'all' || user.plan === filterPlan;
    const matchesStatus =
      filterStatus === 'all' ||
      (filterStatus === 'active' && user.isActive) ||
      (filterStatus === 'banned' && !user.isActive);

    return matchesSearch && matchesPlan && matchesStatus;
  });

  const handleBanToggle = (user: User) => {
    setUserToBan(user);
    setBanConfirmOpen(true);
  };

  const handleDeleteUser = (user: User) => {
    setUserToDelete(user);
    setDeleteConfirmOpen(true);
  };

  const handleRestoreUser = (user: User) => {
    setUserToRestore(user);
    setRestoreConfirmOpen(true);
  };

  const handleEditPlan = (user: User) => {
    setSelectedUser(user);
    setEditPlanOpen(true);
  };

  const handleEditQuota = (user: User) => {
    setSelectedUser(user);
    setEditQuotaOpen(true);
  };

  const columns: Column<User>[] = [
    {
      key: 'user',
      header: 'User',
      render: (user) => (
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-accent-dim rounded-full flex items-center justify-center relative">
            <UserIcon className="w-5 h-5 text-accent-primary" />
            {user.emailVerified && (
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-success rounded-full flex items-center justify-center border-2 border-paper">
                <CheckCircle className="w-2.5 h-2.5 text-white" />
              </span>
            )}
          </div>
          <div>
            <div className="font-medium text-ink flex items-center gap-1">
              {user.name}
              {user.isSuperAdmin && (
                <StatusBadge variant="error" size="sm">ADMIN</StatusBadge>
              )}
            </div>
            <div className="text-sm text-stone">{user.email}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plan',
      render: (user) => (
        <StatusBadge
          variant={
            user.plan === 'FREE' ? 'default' :
            user.plan === 'PRO' ? 'accent' : 'info'
          }
        >
          {user.plan}
        </StatusBadge>
      ),
    },
    {
      key: 'usage',
      header: 'Usage',
      render: (user) => (
        <div className="text-sm">
          <div className="text-ink">{user.projectsUsed} projects</div>
          <div className="text-xs text-stone">{user.tasksUsed} tasks</div>
        </div>
      ),
    },
    {
      key: 'tokens',
      header: 'Tokens',
      render: (user) => (
        <div className="text-sm">
          <div className="font-medium text-ink">
            {(user.totalTokens || 0).toLocaleString()}
          </div>
          <div className="text-xs text-stone">
            ${Number(user.totalCost || 0).toFixed(2)}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (user) => {
        if (user.deletedAt) {
          return (
            <div>
              <StatusBadge variant="warning" dot>
                Deleted
              </StatusBadge>
              <div className="text-xs text-stone mt-1">
                Recoverable until {new Date(new Date(user.deletedAt).getTime() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString()}
              </div>
            </div>
          );
        }
        return user.isActive ? (
          <StatusBadge variant="success" dot>
            Active
          </StatusBadge>
        ) : (
          <StatusBadge variant="error" dot>
            Banned
          </StatusBadge>
        );
      },
    },
    {
      key: 'lastLogin',
      header: 'Last Login',
      render: (user) => {
        if (user.lastLoginAt) {
          return (
            <div className="text-sm">
              <div className="text-ink">{new Date(user.lastLoginAt).toLocaleDateString()}</div>
              <div className="text-xs text-stone">{user.lastLoginIp || '—'}</div>
            </div>
          );
        }
        return <span className="text-sm text-stone italic">Never</span>;
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (user) => (
        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
          <Button
            size="sm"
            variant="ghost"
            onClick={(e) => {
              e.stopPropagation();
              router.push(`/users/${user.id}`);
            }}
            title="View Details"
          >
            <Eye className="w-4 h-4" />
          </Button>

          {user.deletedAt ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={(e) => {
                e.stopPropagation();
                handleRestoreUser(user);
              }}
              disabled={restoreMutation.isPending}
              title="Restore User (Reactivate within 30 days)"
            >
              <RefreshCw className="w-4 h-4 text-success" />
            </Button>
          ) : (
            <>
              <Button
                size="sm"
                variant="ghost"
                onClick={(e) => {
                  e.stopPropagation();
                  handleEditPlan(user);
                }}
                title="Edit Plan"
              >
                <Edit className="w-4 h-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={(e) => {
                  e.stopPropagation();
                  handleEditQuota(user);
                }}
                title="Edit Quota"
              >
                <Coins className="w-4 h-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={(e) => {
                  e.stopPropagation();
                  handleBanToggle(user);
                }}
                disabled={user.isSuperAdmin || banMutation.isPending}
                title={user.isActive ? 'Ban User' : 'Unban User'}
              >
                <Ban className={`w-4 h-4 ${user.isActive ? 'text-error' : 'text-success'}`} />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteUser(user);
                }}
                disabled={user.isSuperAdmin || deleteMutation.isPending}
                title="Delete User (Soft delete, 30-day recovery)"
              >
                <Trash2 className="w-4 h-4 text-error" />
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="p-8 space-y-6">
      <PageHeader
        title="Users Management"
        description="Manage user accounts, plans, and quotas"
      />

      {/* Filters */}
      <Card className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search by email or name..."
          />

          <FilterSelect
            options={[
              { value: 'all', label: 'All Plans' },
              { value: 'FREE', label: 'Free' },
              { value: 'PRO', label: 'Pro' },
              { value: 'TEAM', label: 'Team' },
            ]}
            value={filterPlan}
            onChange={setFilterPlan}
            placeholder="Filter by plan"
          />

          <FilterSelect
            options={[
              { value: 'all', label: 'All Status' },
              { value: 'active', label: 'Active' },
              { value: 'banned', label: 'Banned' },
            ]}
            value={filterStatus}
            onChange={setFilterStatus}
            placeholder="Filter by status"
          />
        </div>
      </Card>

      {/* Users Table */}
      {isLoading ? (
        <Card className="p-6">
          <LoadingState variant="full-page" message="Loading users..." />
        </Card>
      ) : filteredUsers && filteredUsers.length > 0 ? (
        <DataTable
          columns={columns}
          data={filteredUsers}
          onRowClick={(user) => router.push(`/users/${user.id}`)}
          rowKey={(user) => user.id}
        />
      ) : (
        <Card className="p-6">
          <EmptyState
            icon={UserIcon}
            title="No users found"
            description="Try adjusting your search or filter criteria"
          />
        </Card>
      )}

      {/* Edit Plan Modal */}
      {selectedUser && (
        <>
          <EditPlanModal
            user={selectedUser}
            isOpen={editPlanOpen}
            onClose={() => {
              setEditPlanOpen(false);
              setSelectedUser(null);
            }}
          />
          <EditQuotaModal
            user={selectedUser}
            isOpen={editQuotaOpen}
            onClose={() => {
              setEditQuotaOpen(false);
              setSelectedUser(null);
            }}
          />
        </>
      )}

      {/* Delete Confirmation Modal */}
      {userToDelete && (
        <Modal
          open={deleteConfirmOpen}
          onClose={() => {
            setDeleteConfirmOpen(false);
            setUserToDelete(null);
            setDeleteConfirmText('');
          }}
          title="Soft Delete (30-Day Recovery)"
          size="md"
        >
          <div className="space-y-4">
            <p className="text-sm text-ink">
              Are you sure you want to DELETE <strong>{userToDelete.email}</strong>?
            </p>

            <div className="bg-warning-bg border border-warning-border rounded-lg p-4">
              <p className="text-sm text-warning-dark font-medium mb-2">This will:</p>
              <ul className="text-sm text-warning-dark space-y-1 list-disc list-inside">
                <li>Mark the user as deleted</li>
                <li>Deactivate their account</li>
                <li>Preserve all data for 30 days</li>
              </ul>
              <p className="text-sm text-warning-dark mt-2">
                You can restore the user within 30 days. After 30 days, data will be permanently deleted.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-ink mb-2">
                Type <span className="font-bold">DELETE</span> to confirm
              </label>
              <Input
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="font-mono"
              />
            </div>

            <div className="flex gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => {
                  setDeleteConfirmOpen(false);
                  setUserToDelete(null);
                  setDeleteConfirmText('');
                }}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => deleteMutation.mutate(userToDelete.id)}
                disabled={deleteConfirmText !== 'DELETE' || deleteMutation.isPending}
                className="flex-1"
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete User'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Ban/Unban Confirmation Modal */}
      {userToBan && (
        <Modal
          open={banConfirmOpen}
          onClose={() => {
            setBanConfirmOpen(false);
            setUserToBan(null);
          }}
          title={userToBan.isActive ? 'Ban User' : 'Unban User'}
          size="sm"
        >
          <div className="space-y-4">
            <p className="text-sm text-ink">
              Are you sure you want to {userToBan.isActive ? 'ban' : 'unban'}{' '}
              <strong>{userToBan.email}</strong>?
            </p>

            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={() => {
                  setBanConfirmOpen(false);
                  setUserToBan(null);
                }}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                variant={userToBan.isActive ? 'destructive' : 'default'}
                onClick={() =>
                  banMutation.mutate({ userId: userToBan.id, isActive: !userToBan.isActive })
                }
                disabled={banMutation.isPending}
                className="flex-1"
              >
                {banMutation.isPending ? 'Processing...' : userToBan.isActive ? 'Ban' : 'Unban'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Restore Confirmation Modal */}
      {userToRestore && (
        <Modal
          open={restoreConfirmOpen}
          onClose={() => {
            setRestoreConfirmOpen(false);
            setUserToRestore(null);
          }}
          title="Restore User"
          size="sm"
        >
          <div className="space-y-4">
            <p className="text-sm text-ink">
              Restore <strong>{userToRestore.email}</strong>? This will reactivate their account.
            </p>

            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={() => {
                  setRestoreConfirmOpen(false);
                  setUserToRestore(null);
                }}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                variant="default"
                onClick={() => restoreMutation.mutate(userToRestore.id)}
                disabled={restoreMutation.isPending}
                className="flex-1"
              >
                {restoreMutation.isPending ? 'Restoring...' : 'Restore'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
