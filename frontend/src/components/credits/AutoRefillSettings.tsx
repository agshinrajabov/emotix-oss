'use client';

import { useState, useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import { getCreditPackages, updateAutoRefill, CreditPackage } from '@/lib/api/credits';
import { toast } from 'sonner';

interface AutoRefillData {
  enabled: boolean;
  threshold?: number;
  packageId?: string;
}

interface AutoRefillSettingsProps {
  initialData?: AutoRefillData;
}

export function AutoRefillSettings({ initialData }: AutoRefillSettingsProps) {
  const [enabled, setEnabled] = useState(initialData?.enabled ?? false);
  const [threshold, setThreshold] = useState(initialData?.threshold ?? 20);
  const [packageId, setPackageId] = useState(initialData?.packageId ?? '');
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    getCreditPackages()
      .then(setPackages)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (initialData && !dirty) {
      setEnabled(initialData.enabled);
      setThreshold(initialData.threshold ?? 20);
      setPackageId(initialData.packageId ?? '');
    }
  }, [initialData]);

  const handleSave = async () => {
    try {
      setSaving(true);
      await updateAutoRefill({
        enabled,
        threshold,
        packageId: packageId || undefined,
      });
      setDirty(false);
      toast.success('Auto-refill settings saved');
    } catch {
      toast.error('Failed to save auto-refill settings');
    } finally {
      setSaving(false);
    }
  };

  const markDirty = () => setDirty(true);

  return (
    <div style={{
      padding: '20px',
      backgroundColor: 'var(--paper)',
      borderRadius: '12px',
      border: '1px solid var(--whisper)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <RefreshCw style={{ width: '16px', height: '16px', color: 'var(--stone)' }} />
          <span style={{
            fontSize: '14px',
            fontWeight: 500,
            color: 'var(--ink)',
          }}>
            Auto-Refill
          </span>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
          <span style={{ fontSize: '13px', color: 'var(--stone)' }}>
            {enabled ? 'On' : 'Off'}
          </span>
          <div
            onClick={() => { setEnabled(!enabled); markDirty(); }}
            style={{
              width: '44px',
              height: '24px',
              borderRadius: '12px',
              backgroundColor: enabled ? 'var(--accent)' : 'var(--whisper)',
              position: 'relative',
              cursor: 'pointer',
              transition: 'background-color 0.2s',
            }}
          >
            <div style={{
              width: '20px',
              height: '20px',
              borderRadius: '10px',
              backgroundColor: '#ffffff',
              position: 'absolute',
              top: '2px',
              left: enabled ? '22px' : '2px',
              transition: 'left 0.2s',
              boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
            }} />
          </div>
        </label>
      </div>

      {enabled && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <label style={{
              fontSize: '12px',
              color: 'var(--stone)',
              display: 'block',
              marginBottom: '4px',
            }}>
              Refill when balance drops below
            </label>
            <input
              type="number"
              value={threshold}
              onChange={(e) => { setThreshold(parseInt(e.target.value) || 0); markDirty(); }}
              min={5}
              max={500}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid var(--whisper)',
                fontSize: '14px',
                color: 'var(--ink)',
                backgroundColor: '#ffffff',
              }}
            />
          </div>

          <div>
            <label style={{
              fontSize: '12px',
              color: 'var(--stone)',
              display: 'block',
              marginBottom: '4px',
            }}>
              Credit package to purchase
            </label>
            <select
              value={packageId}
              onChange={(e) => { setPackageId(e.target.value); markDirty(); }}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid var(--whisper)',
                fontSize: '14px',
                color: 'var(--ink)',
                backgroundColor: '#ffffff',
              }}
            >
              <option value="">Select a package</option>
              {packages.map((pkg) => (
                <option key={pkg.id} value={pkg.id}>
                  {pkg.name} — {pkg.credits} credits (${pkg.priceUsd.toFixed(2)})
                </option>
              ))}
            </select>
          </div>

          {dirty && (
            <button
              onClick={handleSave}
              disabled={saving}
              style={{
                padding: '8px 16px',
                backgroundColor: 'var(--accent)',
                color: '#ffffff',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: 500,
                border: 'none',
                cursor: saving ? 'not-allowed' : 'pointer',
                opacity: saving ? 0.7 : 1,
                transition: 'opacity 0.2s',
                alignSelf: 'flex-end',
              }}
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
