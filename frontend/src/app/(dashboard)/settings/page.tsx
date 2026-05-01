'use client';

import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { profileApi } from '@/lib/api/profile';
import { Lock, Trash2, AlertTriangle, CheckCircle, AlertCircle } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store/authStore';

export default function SettingsPage() {
  const router = useRouter();
  const { clearAuth } = useAuthStore();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const updatePasswordMutation = useMutation({
    mutationFn: (data: { currentPassword: string; newPassword: string }) =>
      profileApi.updatePassword(data.currentPassword, data.newPassword),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMessage('Password updated successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
    },
    onError: (error: any) => {
      setErrorMessage(error.response?.data?.error || 'Failed to update password');
      setTimeout(() => setErrorMessage(''), 3000);
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: profileApi.deleteAccount,
    onSuccess: () => {
      clearAuth();
      router.push('/login');
    },
    onError: () => {
      setErrorMessage('Failed to delete account');
      setTimeout(() => setErrorMessage(''), 3000);
    },
  });

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setErrorMessage('New passwords do not match');
      setTimeout(() => setErrorMessage(''), 3000);
      return;
    }
    if (newPassword.length < 6) {
      setErrorMessage('New password must be at least 6 characters');
      setTimeout(() => setErrorMessage(''), 3000);
      return;
    }
    updatePasswordMutation.mutate({ currentPassword, newPassword });
  };

  return (
    <div className="h-full overflow-y-auto bg-[var(--paper)]">
      <div className="max-w-[640px] mx-auto px-6 py-8 space-y-6">

        {/* Header */}
        <div>
          <h1 className="text-lg font-semibold text-[var(--ink)]">Settings</h1>
          <p className="text-xs text-[var(--stone)]">Manage your account settings and preferences</p>
        </div>

        {/* Alerts */}
        {successMessage && (
          <div className="flex items-center gap-2 p-3 text-sm bg-[var(--success-bg)] border border-[var(--success-border)] rounded-lg text-[var(--success)]">
            <CheckCircle size={16} className="shrink-0" />
            {successMessage}
          </div>
        )}
        {errorMessage && (
          <div className="flex items-center gap-2 p-3 text-sm bg-[var(--error-bg)] border border-[var(--error-border)] rounded-lg text-[var(--error)]">
            <AlertCircle size={16} className="shrink-0" />
            {errorMessage}
          </div>
        )}

        {/* Change Password */}
        <form onSubmit={handlePasswordSubmit} className="bg-white rounded-xl border border-[var(--whisper)] p-6">
          <div className="flex items-center gap-2 mb-5">
            <Lock size={16} className="text-[var(--stone)]" />
            <h2 className="text-sm font-semibold text-[var(--ink)]">Change Password</h2>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1.5">Current Password</label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                required
                className="w-full h-10 px-3 text-sm rounded-lg border border-[var(--whisper)] bg-white text-[var(--ink)] placeholder:text-[var(--stone)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-dim)] transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1.5">New Password</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password (min 6 characters)"
                required
                minLength={6}
                className="w-full h-10 px-3 text-sm rounded-lg border border-[var(--whisper)] bg-white text-[var(--ink)] placeholder:text-[var(--stone)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-dim)] transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1.5">Confirm New Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                required
                minLength={6}
                className="w-full h-10 px-3 text-sm rounded-lg border border-[var(--whisper)] bg-white text-[var(--ink)] placeholder:text-[var(--stone)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-dim)] transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={updatePasswordMutation.isPending}
              className="flex items-center justify-center gap-2 h-10 px-5 mt-2 text-sm font-medium text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-lg transition-colors disabled:opacity-50"
            >
              {updatePasswordMutation.isPending ? (
                <>
                  <InlineSpinner size="md" />
                  Updating...
                </>
              ) : (
                <>
                  <Lock size={15} />
                  Update Password
                </>
              )}
            </button>
          </div>
        </form>

        {/* Danger Zone */}
        <div className="bg-[var(--error-bg)] rounded-xl border border-[var(--error-border)] p-6">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle size={16} className="text-[var(--error)]" />
            <h2 className="text-sm font-semibold text-[var(--error)]">Danger Zone</h2>
          </div>

          <p className="text-xs text-[var(--error)] leading-relaxed mb-4">
            Once you delete your account, there is no going back. All your data, workspaces, and agents will be permanently deleted.
          </p>

          {!showDeleteConfirm ? (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="flex items-center gap-2 h-9 px-4 text-sm font-medium text-[var(--error)] bg-white border border-[var(--error-border)] rounded-lg hover:bg-[var(--error-bg)] transition-colors"
            >
              <Trash2 size={14} />
              Delete Account
            </button>
          ) : (
            <div className="p-4 bg-white rounded-lg border border-[var(--error-border)]">
              <p className="text-sm font-medium text-[var(--error)] mb-3">
                Are you absolutely sure? This action cannot be undone.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => deleteAccountMutation.mutate()}
                  disabled={deleteAccountMutation.isPending}
                  className="flex items-center gap-1.5 h-9 px-4 text-sm font-medium text-white bg-[var(--error)] rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                  {deleteAccountMutation.isPending ? (
                    <>
                      <InlineSpinner size="sm" />
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 size={14} />
                      Yes, Delete My Account
                    </>
                  )}
                </button>
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={deleteAccountMutation.isPending}
                  className="h-9 px-4 text-sm font-medium text-[var(--stone)] bg-white border border-[var(--whisper)] rounded-lg hover:text-[var(--ink)] transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
