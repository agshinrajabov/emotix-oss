'use client';

import { useState, useEffect } from 'react';
import { Tag, X, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { validatePromo, type PromoValidationResult } from '@/lib/api/billing';

/**
 * Integration: Import PromoCodeInput into the pricing/checkout page.
 *
 * Example usage in PricingContent or any checkout flow:
 *
 * ```tsx
 * import { PromoCodeInput } from '@/components/billing/PromoCodeInput';
 *
 * const [promoCode, setPromoCode] = useState<string | null>(null);
 * const [discount, setDiscount] = useState<PromoDiscount | null>(null);
 *
 * <PromoCodeInput
 *   planTier={selectedPlan}
 *   billingPeriod={billingPeriod}
 *   onValidated={(code, discount) => {
 *     setPromoCode(code);
 *     setDiscount(discount);
 *   }}
 * />
 *
 * // Then pass promoCode to createCheckoutSession:
 * const { url } = await createCheckoutSession({
 *   workspaceId: currentWorkspace.id,
 *   planTier: selectedPlan,
 *   billingPeriod,
 *   promoCode: promoCode ?? undefined,
 * });
 * ```
 */

export interface PromoDiscount {
  originalPrice: number;
  discountAmount: number;
  finalPrice: number;
  message: string;
}

interface PromoCodeInputProps {
  planTier: 'starter' | 'pro';
  billingPeriod: 'monthly' | 'yearly';
  onValidated: (promoCode: string | null, discount: PromoDiscount | null) => void;
  initialCode?: string;
}

export function PromoCodeInput({ planTier, billingPeriod, onValidated, initialCode }: PromoCodeInputProps) {
  const [code, setCode] = useState(initialCode || '');
  const [loading, setLoading] = useState(false);
  const [applied, setApplied] = useState<PromoValidationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [autoApplied, setAutoApplied] = useState(false);

  // Auto-apply initial code from URL
  useEffect(() => {
    if (initialCode && !autoApplied) {
      setAutoApplied(true);
      setCode(initialCode.toUpperCase());
      // Trigger validation after a short delay to let component mount
      setTimeout(() => {
        const btn = document.getElementById('promo-apply-btn');
        btn?.click();
      }, 300);
    }
  }, [initialCode, autoApplied]);

  const handleApply = async () => {
    const trimmed = code.trim();
    if (!trimmed) return;

    setLoading(true);
    setError(null);

    try {
      const result = await validatePromo({
        code: trimmed,
        planTier,
        billingPeriod,
      });

      if (result.valid) {
        setApplied(result);
        setError(null);
        onValidated(result.code, {
          originalPrice: result.originalPrice ?? 0,
          discountAmount: result.discountAmount ?? 0,
          finalPrice: result.finalPrice ?? 0,
          message: result.message ?? 'Promo applied',
        });
      } else {
        setApplied(null);
        setError(result.error || result.message || 'Invalid promo code');
        onValidated(null, null);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.response?.data?.message || 'Failed to validate promo code';
      setApplied(null);
      setError(msg);
      onValidated(null, null);
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = () => {
    setCode('');
    setApplied(null);
    setError(null);
    onValidated(null, null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleApply();
    }
  };

  // Applied state — show the validated code with a remove button
  if (applied) {
    return (
      <div style={{ width: '100%' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 12px',
            backgroundColor: '#ecfdf5',
            borderRadius: '8px',
            border: '1px solid #a7f3d0',
          }}
        >
          <CheckCircle2
            style={{ width: '16px', height: '16px', color: '#10b981', flexShrink: 0 }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontFamily: 'Inter, sans-serif',
                fontSize: '13px',
                fontWeight: 600,
                color: '#065f46',
              }}
            >
              <Tag style={{ width: '12px', height: '12px' }} />
              {applied.code}
            </div>
            {applied.message && (
              <p
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '12px',
                  color: '#047857',
                  margin: '2px 0 0 0',
                }}
              >
                {applied.message}
              </p>
            )}
          </div>
          <button
            onClick={handleRemove}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '24px',
              height: '24px',
              borderRadius: '4px',
              border: 'none',
              backgroundColor: 'transparent',
              cursor: 'pointer',
              color: '#065f46',
              flexShrink: 0,
              transition: 'background-color 0.15s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#d1fae5';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
            title="Remove promo code"
          >
            <X style={{ width: '14px', height: '14px' }} />
          </button>
        </div>

        {/* Discount breakdown */}
        {applied.originalPrice != null && applied.finalPrice != null && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '8px 12px',
              marginTop: '6px',
              backgroundColor: '#f8f8f8',
              borderRadius: '6px',
              fontFamily: 'Inter, sans-serif',
              fontSize: '12px',
              color: '#636466',
            }}
          >
            <span>
              <span style={{ textDecoration: 'line-through', marginRight: '6px' }}>
                ${applied.originalPrice.toFixed(2)}
              </span>
              <span style={{ fontWeight: 600, color: '#10b981' }}>
                ${applied.finalPrice.toFixed(2)}
              </span>
              <span style={{ marginLeft: '4px' }}>
                /{billingPeriod === 'monthly' ? 'mo' : 'yr'}
              </span>
            </span>
            <span style={{ color: '#10b981', fontWeight: 500 }}>
              -${(applied.discountAmount ?? 0).toFixed(2)} off
            </span>
          </div>
        )}
      </div>
    );
  }

  // Input state — code entry with apply button
  return (
    <div style={{ width: '100%' }}>
      <div style={{ display: 'flex', gap: '8px' }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <Tag
            style={{
              position: 'absolute',
              left: '10px',
              top: '50%',
              transform: 'translateY(-50%)',
              width: '14px',
              height: '14px',
              color: '#939395',
              pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              if (error) setError(null);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Promo code"
            disabled={loading}
            style={{
              width: '100%',
              padding: '9px 12px 9px 32px',
              borderRadius: '8px',
              border: error ? '1px solid #fca5a5' : '1px solid #e7e7e9',
              backgroundColor: '#ffffff',
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              color: '#0f1013',
              outline: 'none',
              transition: 'border-color 0.15s',
              letterSpacing: '0.5px',
              boxSizing: 'border-box',
            }}
            onFocus={(e) => {
              if (!error) {
                e.currentTarget.style.borderColor = '#6172f3';
              }
            }}
            onBlur={(e) => {
              if (!error) {
                e.currentTarget.style.borderColor = '#e7e7e9';
              }
            }}
          />
        </div>
        <button
          id="promo-apply-btn"
          onClick={handleApply}
          disabled={loading || !code.trim()}
          style={{
            padding: '9px 16px',
            borderRadius: '8px',
            border: '1px solid #e7e7e9',
            backgroundColor: code.trim() && !loading ? '#0f1013' : '#f8f8f8',
            color: code.trim() && !loading ? '#ffffff' : '#939395',
            fontFamily: 'Inter, sans-serif',
            fontSize: '13px',
            fontWeight: 500,
            cursor: code.trim() && !loading ? 'pointer' : 'not-allowed',
            transition: 'all 0.15s',
            whiteSpace: 'nowrap',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            flexShrink: 0,
          }}
        >
          {loading ? (
            <>
              <Loader2
                style={{
                  width: '14px',
                  height: '14px',
                  animation: 'spin 1s linear infinite',
                }}
              />
              Checking...
            </>
          ) : (
            'Apply'
          )}
        </button>
      </div>

      {/* Error message */}
      {error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            marginTop: '6px',
            fontFamily: 'Inter, sans-serif',
            fontSize: '12px',
            color: '#dc2626',
          }}
        >
          <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
          {error}
        </div>
      )}

      {/* Spin animation for loader */}
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
