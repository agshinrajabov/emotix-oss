'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { X, ExternalLink } from 'lucide-react';
import { superadminApi } from '@/lib/api/superadmin';
import {
  StartupApplication,
  ApplicationStatus,
  CreditGrantStatus,
} from '@/types';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { LoadingState } from '@/components/shared/LoadingState';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getApplicationStatusVariant(
  status: ApplicationStatus,
): 'default' | 'warning' | 'success' | 'error' {
  switch (status) {
    case 'pending':
      return 'warning';
    case 'approved':
      return 'success';
    case 'rejected':
      return 'error';
    default:
      return 'default';
  }
}

function getCreditGrantVariant(
  status: CreditGrantStatus,
): 'default' | 'warning' | 'success' {
  switch (status) {
    case 'granted':
      return 'success';
    case 'pending':
      return 'warning';
    case 'not_applicable':
    default:
      return 'default';
  }
}

function formatStage(stage: string): string {
  return stage.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatIndustry(industry: string): string {
  return industry.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatTeamSize(size: string): string {
  return size.replace(/_/g, '-').replace('plus', '+');
}

function formatReferralSource(source: string): string {
  const map: Record<string, string> = {
    google: 'Google',
    twitter_x: 'Twitter / X',
    linkedin: 'LinkedIn',
    friend: 'Friend / Word of mouth',
    producthunt: 'Product Hunt',
    newsletter: 'Newsletter',
    youtube: 'YouTube',
    other: 'Other',
  };
  return map[source] ?? source;
}

// ---------------------------------------------------------------------------
// Detail row helper
// ---------------------------------------------------------------------------

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-stone/70 mb-0.5">
        {label}
      </dt>
      <dd className="text-sm text-ink">{value}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section helper
// ---------------------------------------------------------------------------

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-stone/60 mb-2">
        {title}
      </h3>
      <p className="text-sm text-ink leading-relaxed">{children}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Undo countdown display
// ---------------------------------------------------------------------------

function UndoCountdown({ approvedAt }: { approvedAt: string }) {
  const UNDO_WINDOW_MINUTES = 10;
  const elapsed = (Date.now() - new Date(approvedAt).getTime()) / 1000 / 60;
  const remaining = Math.max(0, Math.ceil(UNDO_WINDOW_MINUTES - elapsed));
  return (
    <span className="text-xs text-stone">
      Undo available for {remaining} minute{remaining !== 1 ? 's' : ''}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface Props {
  applicationId: string;
  onClose: () => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ApplicationDetailPanel({ applicationId, onClose }: Props) {
  const queryClient = useQueryClient();

  const [showApproveConfirm, setShowApproveConfirm] = useState(false);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const { data: application, isLoading } = useQuery<StartupApplication>({
    queryKey: ['superadmin-application', applicationId],
    queryFn: () => superadminApi.getApplication(applicationId),
  });

  const approveMutation = useMutation({
    mutationFn: () => superadminApi.approveApplication(applicationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['superadmin-applications'] });
      queryClient.invalidateQueries({ queryKey: ['superadmin-application', applicationId] });
      setShowApproveConfirm(false);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (reason?: string) => superadminApi.rejectApplication(applicationId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['superadmin-applications'] });
      queryClient.invalidateQueries({ queryKey: ['superadmin-application', applicationId] });
      setShowRejectDialog(false);
      setRejectReason('');
    },
  });

  const undoMutation = useMutation({
    mutationFn: () => superadminApi.undoApplicationApproval(applicationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['superadmin-applications'] });
      queryClient.invalidateQueries({ queryKey: ['superadmin-application', applicationId] });
    },
  });

  const resendMutation = useMutation({
    mutationFn: () => superadminApi.resendApplicationEmail(applicationId),
  });

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 z-40"
        aria-hidden="true"
        onClick={onClose}
      />

      {/* Slide-over panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Application detail"
        className="fixed right-0 top-0 h-full w-[480px] max-w-full bg-paper z-50 overflow-y-auto shadow-xl flex flex-col"
      >
        {/* Panel header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-whisper shrink-0">
          <span className="text-sm font-semibold text-stone uppercase tracking-wide">
            Application Detail
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-stone hover:text-ink"
            onClick={onClose}
            aria-label="Close panel"
          >
            <X size={18} />
          </Button>
        </div>

        {/* Panel body */}
        <div className="flex-1 px-6 py-5 space-y-6">
          {isLoading || !application ? (
            <LoadingState message="Loading application..." />
          ) : (
            <>
              {/* ---- Identity ---- */}
              <div className="space-y-1">
                <div className="flex items-start gap-3 flex-wrap">
                  <h2 className="text-xl font-bold text-ink leading-tight">
                    {application.startupName}
                  </h2>
                  <StatusBadge
                    variant={getApplicationStatusVariant(application.status)}
                    dot
                    size="md"
                  >
                    {application.status.charAt(0).toUpperCase() +
                      application.status.slice(1)}
                  </StatusBadge>
                </div>
                <p className="text-sm text-stone">{application.founderName}</p>
                <p className="text-sm text-stone">{application.email}</p>
                {application.websiteUrl && (
                  <a
                    href={application.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-accent-primary hover:underline"
                  >
                    {application.websiteUrl}
                    <ExternalLink size={13} />
                  </a>
                )}
              </div>

              <Separator className="bg-whisper" />

              {/* ---- Quick facts ---- */}
              <dl className="grid grid-cols-3 gap-4">
                <DetailRow label="Stage" value={formatStage(application.stage)} />
                <DetailRow
                  label="Industry"
                  value={formatIndustry(application.industry)}
                />
                <DetailRow
                  label="Team Size"
                  value={`${formatTeamSize(application.teamSize)} people`}
                />
              </dl>

              <Separator className="bg-whisper" />

              {/* ---- About ---- */}
              <Section title="About this startup">
                {application.description}
              </Section>

              {/* ---- Challenge ---- */}
              <Section title="Biggest challenge">
                {application.challenge}
              </Section>

              {/* ---- Referral ---- */}
              <Section title="How they found Emotix">
                {formatReferralSource(application.referralSource)}
              </Section>

              <Separator className="bg-whisper" />

              {/* ---- Review info ---- */}
              {application.status === 'approved' && (
                <div className="space-y-3">
                  <div className="text-sm text-stone">
                    Approved
                    {application.reviewedByAdminName && (
                      <> by <span className="font-medium text-ink">{application.reviewedByAdminName}</span></>
                    )}
                    {application.reviewedAt && (
                      <> on{' '}
                        <span className="font-medium text-ink">
                          {new Date(application.reviewedAt).toLocaleString()}
                        </span>
                      </>
                    )}
                  </div>
                  {application.creditGrantStatus !== 'not_applicable' && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-stone">Credit grant:</span>
                      <StatusBadge
                        variant={getCreditGrantVariant(application.creditGrantStatus)}
                        size="sm"
                      >
                        {application.creditGrantStatus === 'granted'
                          ? 'Granted'
                          : 'Pending'}
                      </StatusBadge>
                    </div>
                  )}
                </div>
              )}

              {application.status === 'rejected' && (
                <div className="space-y-2">
                  <div className="text-sm text-stone">
                    Rejected
                    {application.reviewedByAdminName && (
                      <> by <span className="font-medium text-ink">{application.reviewedByAdminName}</span></>
                    )}
                    {application.reviewedAt && (
                      <> on{' '}
                        <span className="font-medium text-ink">
                          {new Date(application.reviewedAt).toLocaleString()}
                        </span>
                      </>
                    )}
                  </div>
                  {application.rejectionReason && (
                    <div className="rounded-md bg-error-bg border border-error-border px-3 py-2">
                      <p className="text-xs font-medium text-stone/70 uppercase tracking-wide mb-0.5">
                        Reason
                      </p>
                      <p className="text-sm text-ink">{application.rejectionReason}</p>
                    </div>
                  )}
                </div>
              )}

              {/* ---- Timestamps ---- */}
              <div className="grid grid-cols-2 gap-4">
                <DetailRow
                  label="Submitted"
                  value={new Date(application.createdAt).toLocaleString()}
                />
                <DetailRow
                  label="Last updated"
                  value={new Date(application.updatedAt).toLocaleString()}
                />
              </div>
            </>
          )}
        </div>

        {/* ---- Action footer ---- */}
        {!isLoading && application && (
          <div className="shrink-0 border-t border-whisper px-6 py-4 bg-paper space-y-3">
            {application.status === 'pending' && (
              <>
                {/* Approve confirmation area */}
                {showApproveConfirm ? (
                  <div className="rounded-md border border-whisper bg-paper p-3 space-y-3">
                    <p className="text-sm font-medium text-ink">
                      Approve this application and grant 300 credits?
                    </p>
                    <div className="flex gap-2">
                      <Button
                        className="flex-1"
                        onClick={() => approveMutation.mutate()}
                        disabled={approveMutation.isPending}
                        data-testid="btn-approve-confirm"
                      >
                        {approveMutation.isPending ? 'Approving...' : 'Confirm Approve'}
                      </Button>
                      <Button
                        variant="ghost"
                        className="flex-1"
                        onClick={() => setShowApproveConfirm(false)}
                        disabled={approveMutation.isPending}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : null}

                {/* Reject dialog area */}
                {showRejectDialog ? (
                  <div className="rounded-md border border-whisper bg-paper p-3 space-y-3">
                    <p className="text-sm font-medium text-ink">
                      Rejection reason (optional)
                    </p>
                    <textarea
                      className="w-full rounded-md border border-whisper bg-paper px-3 py-2 text-sm text-ink placeholder:text-stone/50 resize-none focus:outline-none focus:ring-1 focus:ring-stone/30"
                      rows={3}
                      placeholder="Explain why this application is being rejected..."
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <Button
                        variant="destructive"
                        className="flex-1"
                        onClick={() => rejectMutation.mutate(rejectReason || undefined)}
                        disabled={rejectMutation.isPending}
                        data-testid="btn-reject-confirm"
                      >
                        {rejectMutation.isPending ? 'Rejecting...' : 'Confirm Rejection'}
                      </Button>
                      <Button
                        variant="ghost"
                        className="flex-1"
                        onClick={() => {
                          setShowRejectDialog(false);
                          setRejectReason('');
                        }}
                        disabled={rejectMutation.isPending}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : null}

                {/* Primary action row — only shown when neither dialog is open */}
                {!showApproveConfirm && !showRejectDialog && (
                  <div className="flex gap-3">
                    <Button
                      className="flex-1"
                      onClick={() => setShowApproveConfirm(true)}
                      disabled={approveMutation.isPending}
                      data-testid="btn-approve"
                    >
                      Approve
                    </Button>
                    <Button
                      variant="destructive"
                      className="flex-1"
                      onClick={() => setShowRejectDialog(true)}
                      disabled={rejectMutation.isPending}
                      data-testid="btn-reject"
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </>
            )}

            {application.status === 'approved' && application.canUndo && (
              <div className="space-y-2">
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => undoMutation.mutate()}
                  disabled={undoMutation.isPending}
                  data-testid="btn-undo-approval"
                >
                  {undoMutation.isPending ? 'Undoing...' : 'Undo Approval'}
                </Button>
                {application.approvedAt && (
                  <div className="text-center">
                    <UndoCountdown approvedAt={application.approvedAt} />
                  </div>
                )}
              </div>
            )}

            {application.status === 'approved' && !application.canUndo && (
              <div className="space-y-2">
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => resendMutation.mutate()}
                  disabled={resendMutation.isPending}
                  data-testid="btn-resend-email"
                >
                  {resendMutation.isPending ? 'Sending...' : 'Re-send Approval Email'}
                </Button>
                {resendMutation.isSuccess && (
                  <p className="text-center text-xs text-green-600 font-medium">
                    Email sent!
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
