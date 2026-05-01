'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { X, Check, AlertCircle, Globe } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { useAuthStore } from '@/lib/store/authStore';
import { changeDeploymentSubdomain, checkSubdomainAvailability } from '@/lib/api/deliveryPackages';

interface SubdomainEditModalProps {
  projectId: string;
  currentSubdomain: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newUrl: string) => void;
}

export function SubdomainEditModal({
  projectId,
  currentSubdomain,
  isOpen,
  onClose,
  onSuccess,
}: SubdomainEditModalProps) {
  const { token } = useAuthStore();
  const [value, setValue] = useState(currentSubdomain);
  const [sanitized, setSanitized] = useState(currentSubdomain);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset state when modal opens or currentSubdomain changes
  useEffect(() => {
    if (isOpen) {
      setValue(currentSubdomain);
      setSanitized(currentSubdomain);
      setAvailable(null);
      setChecking(false);
      setSaving(false);
      setError(null);
    }
  }, [isOpen, currentSubdomain]);

  // Debounced availability check
  useEffect(() => {
    if (!value.trim() || value === currentSubdomain) {
      setAvailable(null);
      setChecking(false);
      return;
    }

    setChecking(true);
    setAvailable(null);

    const timer = setTimeout(async () => {
      if (!token) return;
      try {
        const result = await checkSubdomainAvailability(value, token, projectId);
        setSanitized(result.sanitized);
        setAvailable(result.available);
      } catch {
        setAvailable(null);
      } finally {
        setChecking(false);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [value, token, currentSubdomain, projectId]);

  const handleSave = useCallback(async () => {
    if (!token || !available || saving) return;
    setSaving(true);
    setError(null);

    try {
      const result = await changeDeploymentSubdomain(projectId, value, token);
      if (result.success && result.deploymentUrl) {
        onSuccess(result.deploymentUrl);
        onClose();
      } else {
        setError(result.error || 'Failed to change subdomain');
      }
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || 'Failed to change subdomain');
    } finally {
      setSaving(false);
    }
  }, [token, available, saving, projectId, value, onSuccess, onClose]);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(0,0,0,0.5)',
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{
        backgroundColor: 'var(--paper)',
        borderRadius: '16px',
        padding: '28px',
        width: '100%',
        maxWidth: '460px',
        boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Globe size={20} style={{ color: 'var(--accent)' }} />
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: 'var(--ink)' }}>
              Change Domain
            </h3>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              padding: '4px', borderRadius: '6px', color: 'var(--stone)',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Input */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          border: '2px solid',
          borderColor: available === true ? 'var(--success)' : available === false ? 'var(--error)' : 'var(--whisper)',
          borderRadius: '10px',
          overflow: 'hidden',
          transition: 'border-color 0.2s',
        }}>
          <input
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
            placeholder="your-subdomain"
            disabled={saving}
            style={{
              flex: 1,
              padding: '12px 14px',
              border: 'none',
              outline: 'none',
              fontSize: '15px',
              fontWeight: 500,
              color: 'var(--ink)',
              backgroundColor: 'transparent',
            }}
          />
          <span style={{
            padding: '12px 14px',
            fontSize: '14px',
            color: 'var(--stone)',
            backgroundColor: 'rgba(0,0,0,0.03)',
            borderLeft: '1px solid var(--whisper)',
            whiteSpace: 'nowrap',
          }}>
            .emotix.app
          </span>
        </div>

        {/* Status */}
        <div style={{ minHeight: '28px', marginTop: '10px', fontSize: '13px' }}>
          {checking && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--stone)' }}>
              <InlineSpinner size="sm" />
              Checking availability...
            </div>
          )}
          {!checking && available === true && sanitized && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--success)' }}>
              <Check size={14} />
              {sanitized}.emotix.app is available
            </div>
          )}
          {!checking && available === false && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--error)' }}>
              <AlertCircle size={14} />
              This subdomain is already taken
            </div>
          )}
          {value === currentSubdomain && (
            <div style={{ color: 'var(--stone)' }}>
              This is your current subdomain
            </div>
          )}
        </div>

        {/* Error */}
        {error && (
          <div style={{
            marginTop: '8px',
            padding: '10px 12px',
            backgroundColor: 'rgba(239, 68, 68, 0.08)',
            borderRadius: '8px',
            fontSize: '13px',
            color: 'var(--error)',
          }}>
            {error}
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
          <button
            onClick={onClose}
            disabled={saving}
            style={{
              padding: '10px 18px',
              borderRadius: '8px',
              border: '1px solid var(--whisper)',
              backgroundColor: 'transparent',
              color: 'var(--stone)',
              fontSize: '14px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!available || saving || value === currentSubdomain}
            style={{
              padding: '10px 22px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: available && !saving && value !== currentSubdomain ? 'var(--accent)' : 'var(--whisper)',
              color: available && !saving && value !== currentSubdomain ? 'white' : 'var(--stone)',
              fontSize: '14px',
              fontWeight: 600,
              cursor: available && !saving ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            {saving && <InlineSpinner size="sm" />}
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>

        <style>{`
          @keyframes spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    </div>
  );
}
