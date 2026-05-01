'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { XCircle, Coins } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { getCreditPackages, purchaseCredits, CreditPackage } from '@/lib/api/credits';
interface CreditPurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CreditPurchaseModal({ isOpen, onClose }: CreditPurchaseModalProps) {
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hoveredPackageId, setHoveredPackageId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadPackages();
    }
  }, [isOpen]);

  const loadPackages = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getCreditPackages();
      setPackages(data);
    } catch (err) {
      setError('Failed to load packages');
      console.error('Failed to load credit packages:', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePurchase = async (packageId: string) => {
    try {
      setPurchasing(packageId);
      setError(null);

      const { url } = await purchaseCredits({
        packageId,
        successUrl: `${window.location.origin}/dashboard?credit_success=true`,
        cancelUrl: `${window.location.origin}/dashboard?credit_cancel=true`,
      });

      window.location.href = url;
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create checkout session');
      setPurchasing(null);
    }
  };

  if (!isOpen || !mounted) return null;

  const modalContent = (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'auto',
      }}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          zIndex: -1,
        }}
      />

      {/* Modal */}
      <div
        style={{
          position: 'relative',
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          padding: '32px',
          maxWidth: '800px',
          width: '90%',
          maxHeight: '90vh',
          overflow: 'auto',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
          zIndex: 1,
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Coins style={{ width: '24px', height: '24px', color: '#6172f3' }} />
            <h2
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '20px',
                fontWeight: 600,
                color: '#0f1013',
                margin: 0,
              }}
            >
              Buy Credit Packages
            </h2>
          </div>
          <button
            onClick={onClose}
            style={{
              padding: '8px',
              backgroundColor: '#f8f8f8',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <XCircle style={{ width: '20px', height: '20px', color: '#636466' }} />
          </button>
        </div>

        {/* Error Message */}
        {error && (
          <div
            style={{
              marginBottom: '16px',
              padding: '12px 16px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '8px',
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              color: '#dc2626',
            }}
          >
            {error}
          </div>
        )}

        {/* Content */}
        {loading ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '48px 0',
            }}
          >
            <InlineSpinner size="md" />
          </div>
        ) : packages.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 0' }}>
            <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '14px', color: '#636466' }}>
              No packages available.
            </p>
            <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#939395', marginTop: '4px' }}>
              Please upgrade your subscription to purchase credits.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {packages.map((pkg) => (
              <button
                key={pkg.id}
                onClick={() => purchasing === null && handlePurchase(pkg.id)}
                onMouseEnter={() => setHoveredPackageId(pkg.id)}
                onMouseLeave={() => setHoveredPackageId(null)}
                style={{
                  padding: '16px 20px',
                  borderRadius: '10px',
                  border: (pkg.popular || hoveredPackageId === pkg.id) ? '1px solid #6172f3' : '1px solid #e7e7e9',
                  backgroundColor: hoveredPackageId === pkg.id ? '#fafbff' : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '16px',
                  transition: 'all 0.15s',
                  cursor: 'pointer',
                  width: '100%',
                  textAlign: 'left',
                  outline: 'none',
                }}
              >
                {/* Left: Credits info */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <div style={{
                    width: 44,
                    height: 44,
                    borderRadius: 10,
                    backgroundColor: pkg.popular ? '#6172f3' : '#f3f4f6',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <Coins style={{ width: 20, height: 20, color: pkg.popular ? '#ffffff' : '#636466' }} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '15px',
                        fontWeight: 600,
                        color: '#0f1013',
                      }}>
                        {pkg.credits.toLocaleString()} credits
                      </span>
                      {pkg.popular && (
                        <span style={{
                          fontSize: '10px',
                          fontWeight: 600,
                          padding: '2px 6px',
                          backgroundColor: 'var(--accent)',
                          color: '#ffffff',
                          borderRadius: '4px',
                          textTransform: 'uppercase',
                        }}>
                          Best Value
                        </span>
                      )}
                      {pkg.bonusPercent > 0 && (
                        <span style={{
                          fontSize: '11px',
                          fontWeight: 500,
                          color: '#16a34a',
                        }}>
                          +{pkg.bonusPercent}% bonus
                        </span>
                      )}
                    </div>
                    <span style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: '13px',
                      color: '#939395',
                    }}>
                      {pkg.name}
                    </span>
                  </div>
                </div>

                {/* Right: Price + Button */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <span style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '18px',
                    fontWeight: 600,
                    color: '#0f1013',
                  }}>
                    ${Math.round(pkg.priceUsd)}
                  </span>
                  <button
                    onClick={(e) => { e.stopPropagation(); handlePurchase(pkg.id); }}
                    disabled={purchasing !== null}
                    style={{
                      padding: '10px 20px',
                      backgroundColor: (pkg.popular || hoveredPackageId === pkg.id) ? '#6172f3' : 'transparent',
                      color: (pkg.popular || hoveredPackageId === pkg.id) ? '#ffffff' : '#6172f3',
                      borderRadius: '8px',
                      fontFamily: 'Inter, sans-serif',
                      fontSize: '13px',
                      fontWeight: 500,
                      border: '1px solid #6172f3',
                      cursor: 'pointer',
                      opacity: purchasing !== null ? 0.6 : 1,
                      transition: 'all 0.15s',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {purchasing === pkg.id ? 'Processing...' : 'Buy'}
                  </button>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
