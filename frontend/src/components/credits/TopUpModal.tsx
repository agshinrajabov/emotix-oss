'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { purchaseTopUp } from '@/lib/api/credits';

interface TopUpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const OPTIONS = [
  { quantity: 25, price: 10 },
  { quantity: 50, price: 20 },
  { quantity: 75, price: 30 },
  { quantity: 100, price: 40 },
] as const;

export function TopUpModal({ isOpen, onClose }: TopUpModalProps) {
  const [selected, setSelected] = useState(50);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  if (!isOpen || !mounted) return null;

  const handlePurchase = async () => {
    setLoading(true);
    setError(null);
    try {
      const { checkoutUrl } = await purchaseTopUp(selected);
      if (checkoutUrl) window.location.href = checkoutUrl;
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to start checkout');
    } finally {
      setLoading(false);
    }
  };

  const selectedOption = OPTIONS.find(o => o.quantity === selected)!;

  const modal = (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-sm mx-4 p-5">

        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold text-[var(--ink)]">Buy Credits</h2>
          <button
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--whisper)] transition-colors"
          >
            <X size={18} className="text-[var(--stone)]" />
          </button>
        </div>

        {/* Options grid */}
        <div className="grid grid-cols-2 gap-2.5 mb-4">
          {OPTIONS.map((opt) => (
            <button
              key={opt.quantity}
              onClick={() => setSelected(opt.quantity)}
              className={`p-3.5 rounded-lg border-2 text-left transition-all ${
                selected === opt.quantity
                  ? 'border-[var(--accent)] bg-[var(--accent-dim)]'
                  : 'border-[var(--whisper)] hover:border-[var(--stone)]'
              }`}
            >
              <div className="text-xl font-bold text-[var(--ink)] tabular-nums">{opt.quantity}</div>
              <div className="text-[11px] text-[var(--stone)] mb-1">credits</div>
              <div className="text-sm font-semibold text-[var(--ink)]">${opt.price}</div>
            </button>
          ))}
        </div>

        <p className="text-[11px] text-[var(--stone)] mb-4">
          Valid for 12 months. Top-up credits are used after daily and monthly credits.
        </p>

        {error && (
          <p className="text-xs text-[var(--error)] mb-3">{error}</p>
        )}

        <button
          onClick={handlePurchase}
          disabled={loading}
          className="w-full py-2.5 text-sm font-medium text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-lg transition-colors disabled:opacity-50"
        >
          {loading ? 'Redirecting...' : `Buy ${selectedOption.quantity} credits — $${selectedOption.price}`}
        </button>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
