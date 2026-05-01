'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Mail,
  MailPlus,
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  MoreHorizontal,
  Send,
  KeyRound,
  Ban,
  Eye,
} from 'lucide-react';
import { superadminApi } from '@/lib/api/superadmin';
import {
  PageHeader,
  StatsCard,
  DataTable,
  StatusBadge,
  SearchInput,
  FilterSelect,
  Modal,
  ConfirmDialog,
  Pagination,
  PageTransition,
  type Column,
} from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

// =============================================================================
// Types
// =============================================================================

interface Invitation {
  id: string;
  email: string;
  companyName: string | null;
  personalNote: string | null;
  initialCredits: number;
  status: 'pending' | 'accepted' | 'verified' | 'expired' | 'revoked';
  inviteResendCount: number;
  codeResendCount: number;
  verificationAttempts: number;
  invitedBy: { id: string; name: string; email: string } | null;
  acceptedBy: { id: string; name: string; email: string } | null;
  createdAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  verifiedAt: string | null;
  revokedAt: string | null;
}

const statusVariant: Record<string, 'info' | 'warning' | 'success' | 'default' | 'error'> = {
  pending: 'info',
  accepted: 'warning',
  verified: 'success',
  expired: 'default',
  revoked: 'error',
};

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// =============================================================================
// Page
// =============================================================================

export default function InvitationsPage() {
  const queryClient = useQueryClient();

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const limit = 20;

  // Modals
  const [showNewModal, setShowNewModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedInvitation, setSelectedInvitation] = useState<Invitation | null>(null);
  const [revokeId, setRevokeId] = useState<string | null>(null);

  // New invitation form
  const [newEmail, setNewEmail] = useState('');
  const [newCredits, setNewCredits] = useState('100');
  const [newCompany, setNewCompany] = useState('');
  const [newNote, setNewNote] = useState('');

  // Bulk invite form
  const [bulkEmails, setBulkEmails] = useState('');
  const [bulkCredits, setBulkCredits] = useState('100');
  const [bulkCompany, setBulkCompany] = useState('');
  const [bulkNote, setBulkNote] = useState('');

  // =========================================================================
  // Queries
  // =========================================================================

  const { data: stats } = useQuery({
    queryKey: ['invitation-stats'],
    queryFn: superadminApi.getInvitationStats,
  });

  const { data: invitationsData, isLoading } = useQuery({
    queryKey: ['invitations', { status: statusFilter, search, page, limit }],
    queryFn: () =>
      superadminApi.getInvitations({
        status: statusFilter || undefined,
        search: search || undefined,
        page,
        limit,
      }),
  });

  const invitations: Invitation[] = invitationsData?.data || [];
  const total = invitationsData?.total || 0;
  const totalPages = Math.ceil(total / limit);

  // =========================================================================
  // Mutations
  // =========================================================================

  const createMutation = useMutation({
    mutationFn: superadminApi.createInvitation,
    onSuccess: () => {
      toast.success('Invitation sent successfully');
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
      queryClient.invalidateQueries({ queryKey: ['invitation-stats'] });
      setShowNewModal(false);
      resetNewForm();
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'Failed to create invitation');
    },
  });

  const bulkMutation = useMutation({
    mutationFn: superadminApi.createBulkInvitations,
    onSuccess: (data: any) => {
      toast.success(`Sent ${data.sent.length} invitations${data.skipped.length > 0 ? `, ${data.skipped.length} skipped` : ''}`);
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
      queryClient.invalidateQueries({ queryKey: ['invitation-stats'] });
      setShowBulkModal(false);
      resetBulkForm();
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'Failed to send bulk invitations');
    },
  });

  const resendMutation = useMutation({
    mutationFn: superadminApi.resendInvitation,
    onSuccess: () => {
      toast.success('Invitation resent');
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'Failed to resend');
    },
  });

  const resendCodeMutation = useMutation({
    mutationFn: superadminApi.resendVerificationCode,
    onSuccess: () => {
      toast.success('Verification code resent');
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'Failed to resend code');
    },
  });

  const revokeMutation = useMutation({
    mutationFn: superadminApi.revokeInvitation,
    onSuccess: () => {
      toast.success('Invitation revoked');
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
      queryClient.invalidateQueries({ queryKey: ['invitation-stats'] });
      setRevokeId(null);
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'Failed to revoke');
    },
  });

  // =========================================================================
  // Helpers
  // =========================================================================

  function resetNewForm() {
    setNewEmail('');
    setNewCredits('100');
    setNewCompany('');
    setNewNote('');
  }

  function resetBulkForm() {
    setBulkEmails('');
    setBulkCredits('100');
    setBulkCompany('');
    setBulkNote('');
  }

  function parseBulkEmails(text: string): string[] {
    return text
      .split(/[\n,;]+/)
      .map((e) => e.trim())
      .filter(Boolean);
  }

  // =========================================================================
  // Table columns
  // =========================================================================

  const columns: Column<Invitation>[] = [
    {
      key: 'email',
      header: 'Email',
      render: (inv) => (
        <div>
          <p className="text-sm font-medium text-ink">{inv.email}</p>
          {inv.companyName && <p className="text-xs text-stone">{inv.companyName}</p>}
        </div>
      ),
    },
    {
      key: 'credits',
      header: 'Credits',
      render: (inv) => <span className="text-sm text-ink font-medium">{Number(inv.initialCredits).toLocaleString()}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (inv) => (
        <StatusBadge variant={statusVariant[inv.status]} dot>
          {inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}
        </StatusBadge>
      ),
    },
    {
      key: 'sentBy',
      header: 'Sent By',
      render: (inv) => <span className="text-sm text-stone">{inv.invitedBy?.name || '-'}</span>,
    },
    {
      key: 'createdAt',
      header: 'Created',
      render: (inv) => <span className="text-xs text-stone">{formatDate(inv.createdAt)}</span>,
    },
    {
      key: 'acceptedAt',
      header: 'Accepted',
      render: (inv) => <span className="text-xs text-stone">{formatDate(inv.acceptedAt)}</span>,
    },
    {
      key: 'actions',
      header: '',
      className: 'w-10',
      render: (inv) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <MoreHorizontal size={16} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() => {
                setSelectedInvitation(inv);
                setShowDetailModal(true);
              }}
            >
              <Eye size={14} className="mr-2" />
              View Details
            </DropdownMenuItem>
            {inv.status === 'pending' && (
              <>
                <DropdownMenuItem onClick={() => resendMutation.mutate(inv.id)}>
                  <Send size={14} className="mr-2" />
                  Resend Invitation
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-error"
                  onClick={() => setRevokeId(inv.id)}
                >
                  <Ban size={14} className="mr-2" />
                  Revoke
                </DropdownMenuItem>
              </>
            )}
            {inv.status === 'accepted' && (
              <DropdownMenuItem onClick={() => resendCodeMutation.mutate(inv.id)}>
                <KeyRound size={14} className="mr-2" />
                Resend Verification Code
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  // =========================================================================
  // Render
  // =========================================================================

  return (
    <PageTransition>
      <div className="space-y-6">
        <PageHeader
          title="Invitations"
          description="Invite new users to Emotix and track their onboarding progress"
        />

        {/* Stats */}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          <StatsCard title="Total" value={stats?.total || 0} icon={Mail} />
          <StatsCard title="Pending" value={stats?.pending || 0} icon={Clock} variant="accent" />
          <StatsCard title="Accepted" value={stats?.accepted || 0} icon={Users} variant="warning" />
          <StatsCard title="Verified" value={stats?.verified || 0} icon={CheckCircle2} variant="success" />
          <StatsCard title="Expired" value={stats?.expired || 0} icon={AlertTriangle} />
          <StatsCard title="Revoked" value={stats?.revoked || 0} icon={XCircle} variant="error" />
        </div>

        {/* Toolbar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 gap-3">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search by email or company..."
              className="max-w-xs"
            />
            <FilterSelect
              value={statusFilter || 'all'}
              onChange={(v) => {
                setStatusFilter(v === 'all' ? '' : v);
                setPage(1);
              }}
              options={[
                { label: 'All Statuses', value: 'all' },
                { label: 'Pending', value: 'pending' },
                { label: 'Accepted', value: 'accepted' },
                { label: 'Verified', value: 'verified' },
                { label: 'Expired', value: 'expired' },
                { label: 'Revoked', value: 'revoked' },
              ]}
            />
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setShowBulkModal(true)}
              className="gap-2"
            >
              <Users size={16} />
              Bulk Invite
            </Button>
            <Button onClick={() => setShowNewModal(true)} className="gap-2 bg-accent-primary hover:bg-accent-hover text-white">
              <MailPlus size={16} />
              New Invitation
            </Button>
          </div>
        </div>

        {/* Table */}
        <DataTable
          columns={columns}
          data={invitations}
          loading={isLoading}
          emptyMessage="No invitations found"
          rowKey={(inv) => inv.id}
        />

        {totalPages > 1 && (
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        )}

        {/* ================================================================= */}
        {/* New Invitation Modal                                              */}
        {/* ================================================================= */}
        <Modal
          open={showNewModal}
          onClose={() => {
            setShowNewModal(false);
            resetNewForm();
          }}
          title="New Invitation"
          description="Send an invitation email to a new user"
          footer={
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setShowNewModal(false)}>
                Cancel
              </Button>
              <Button
                className="bg-accent-primary hover:bg-accent-hover text-white"
                disabled={!newEmail || !newCredits || createMutation.isPending}
                onClick={() =>
                  createMutation.mutate({
                    email: newEmail,
                    initialCredits: Number(newCredits),
                    companyName: newCompany || undefined,
                    personalNote: newNote || undefined,
                  })
                }
              >
                {createMutation.isPending ? 'Sending...' : 'Send Invitation'}
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email *</Label>
              <Input
                id="email"
                type="email"
                placeholder="user@company.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="credits">Initial Credits *</Label>
              <Input
                id="credits"
                type="number"
                min="1"
                placeholder="100"
                value={newCredits}
                onChange={(e) => setNewCredits(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="company">Company (optional)</Label>
              <Input
                id="company"
                placeholder="Acme Inc."
                value={newCompany}
                onChange={(e) => setNewCompany(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="note">Personal Note (optional)</Label>
              <Textarea
                id="note"
                placeholder="Welcome to Emotix! We're excited to have you..."
                rows={3}
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
              />
            </div>
          </div>
        </Modal>

        {/* ================================================================= */}
        {/* Bulk Invite Modal                                                 */}
        {/* ================================================================= */}
        <Modal
          open={showBulkModal}
          onClose={() => {
            setShowBulkModal(false);
            resetBulkForm();
          }}
          title="Bulk Invite"
          description="Invite multiple users at once"
          size="lg"
          footer={
            <div className="flex items-center justify-between w-full">
              <span className="text-sm text-stone">
                {parseBulkEmails(bulkEmails).length} email(s) detected
              </span>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setShowBulkModal(false)}>
                  Cancel
                </Button>
                <Button
                  className="bg-accent-primary hover:bg-accent-hover text-white"
                  disabled={parseBulkEmails(bulkEmails).length === 0 || !bulkCredits || bulkMutation.isPending}
                  onClick={() =>
                    bulkMutation.mutate({
                      emails: parseBulkEmails(bulkEmails),
                      initialCredits: Number(bulkCredits),
                      companyName: bulkCompany || undefined,
                      personalNote: bulkNote || undefined,
                    })
                  }
                >
                  {bulkMutation.isPending ? 'Sending...' : `Send ${parseBulkEmails(bulkEmails).length} Invitations`}
                </Button>
              </div>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="bulkEmails">Emails (comma, semicolon, or newline separated) *</Label>
              <Textarea
                id="bulkEmails"
                placeholder={"john@company.com\njane@company.com\nbob@company.com"}
                rows={6}
                value={bulkEmails}
                onChange={(e) => setBulkEmails(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bulkCredits">Initial Credits per user *</Label>
              <Input
                id="bulkCredits"
                type="number"
                min="1"
                placeholder="100"
                value={bulkCredits}
                onChange={(e) => setBulkCredits(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="bulkCompany">Company (optional)</Label>
                <Input
                  id="bulkCompany"
                  placeholder="Acme Inc."
                  value={bulkCompany}
                  onChange={(e) => setBulkCompany(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bulkNote">Personal Note (optional)</Label>
                <Input
                  id="bulkNote"
                  placeholder="Welcome to Emotix!"
                  value={bulkNote}
                  onChange={(e) => setBulkNote(e.target.value)}
                />
              </div>
            </div>
          </div>
        </Modal>

        {/* ================================================================= */}
        {/* Detail Modal                                                      */}
        {/* ================================================================= */}
        <Modal
          open={showDetailModal}
          onClose={() => {
            setShowDetailModal(false);
            setSelectedInvitation(null);
          }}
          title="Invitation Details"
          size="lg"
        >
          {selectedInvitation && (
            <div className="space-y-6">
              {/* Header */}
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-lg font-semibold text-ink">{selectedInvitation.email}</p>
                  {selectedInvitation.companyName && (
                    <p className="text-sm text-stone">{selectedInvitation.companyName}</p>
                  )}
                </div>
                <StatusBadge variant={statusVariant[selectedInvitation.status]} dot>
                  {selectedInvitation.status.charAt(0).toUpperCase() + selectedInvitation.status.slice(1)}
                </StatusBadge>
              </div>

              {/* Info grid */}
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-stone">Credits</p>
                  <p className="font-medium text-ink">{Number(selectedInvitation.initialCredits).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-stone">Sent By</p>
                  <p className="font-medium text-ink">{selectedInvitation.invitedBy?.name || '-'}</p>
                </div>
                <div>
                  <p className="text-stone">Created</p>
                  <p className="font-medium text-ink">{formatDate(selectedInvitation.createdAt)}</p>
                </div>
                <div>
                  <p className="text-stone">Expires</p>
                  <p className="font-medium text-ink">{formatDate(selectedInvitation.expiresAt)}</p>
                </div>
                <div>
                  <p className="text-stone">Accepted</p>
                  <p className="font-medium text-ink">{formatDate(selectedInvitation.acceptedAt)}</p>
                </div>
                <div>
                  <p className="text-stone">Verified</p>
                  <p className="font-medium text-ink">{formatDate(selectedInvitation.verifiedAt)}</p>
                </div>
                {selectedInvitation.revokedAt && (
                  <div>
                    <p className="text-stone">Revoked</p>
                    <p className="font-medium text-error">{formatDate(selectedInvitation.revokedAt)}</p>
                  </div>
                )}
                {selectedInvitation.acceptedBy && (
                  <div>
                    <p className="text-stone">Accepted By</p>
                    <p className="font-medium text-ink">
                      {selectedInvitation.acceptedBy.name} ({selectedInvitation.acceptedBy.email})
                    </p>
                  </div>
                )}
              </div>

              {/* Personal note */}
              {selectedInvitation.personalNote && (
                <div>
                  <p className="text-sm text-stone mb-1">Personal Note</p>
                  <div className="rounded-lg border border-whisper bg-paper p-3 text-sm text-ink">
                    {selectedInvitation.personalNote}
                  </div>
                </div>
              )}

              {/* Resend stats */}
              <div className="flex gap-4 text-xs text-stone">
                <span>Invite resends: {selectedInvitation.inviteResendCount}/5</span>
                <span>Code resends: {selectedInvitation.codeResendCount}/5</span>
                <span>Verification attempts: {selectedInvitation.verificationAttempts}/5</span>
              </div>

              {/* Actions */}
              <div className="flex gap-2 pt-2 border-t border-whisper">
                {selectedInvitation.status === 'pending' && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => resendMutation.mutate(selectedInvitation.id)}
                      disabled={resendMutation.isPending}
                    >
                      <Send size={14} />
                      Resend Invitation
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-error hover:text-error"
                      onClick={() => {
                        setShowDetailModal(false);
                        setRevokeId(selectedInvitation.id);
                      }}
                    >
                      <Ban size={14} />
                      Revoke
                    </Button>
                  </>
                )}
                {selectedInvitation.status === 'accepted' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => resendCodeMutation.mutate(selectedInvitation.id)}
                    disabled={resendCodeMutation.isPending}
                  >
                    <KeyRound size={14} />
                    Resend Verification Code
                  </Button>
                )}
              </div>
            </div>
          )}
        </Modal>

        {/* ================================================================= */}
        {/* Revoke Confirmation                                               */}
        {/* ================================================================= */}
        <ConfirmDialog
          open={!!revokeId}
          onClose={() => setRevokeId(null)}
          onConfirm={() => revokeId && revokeMutation.mutate(revokeId)}
          title="Revoke Invitation"
          description="Are you sure you want to revoke this invitation? The user will no longer be able to accept it."
          confirmLabel="Revoke"
          variant="destructive"
          loading={revokeMutation.isPending}
        />
      </div>
    </PageTransition>
  );
}
