'use client';

import { Coins, TrendingDown, RefreshCw } from 'lucide-react';
import { useCreditStore } from '@/lib/store/creditStore';

interface CreditBalanceProps {
  onPurchaseClick?: () => void;
  compact?: boolean;
  showDetails?: boolean;
}

export function CreditBalance({
  onPurchaseClick,
  compact = false,
  showDetails = false,
}: CreditBalanceProps) {
  const balance = useCreditStore((s) => s.balance);
  const isLoading = useCreditStore((s) => s.isLoading);
  const isLowBalance = useCreditStore((s) => s.isLowBalance);
  const fetchBalance = useCreditStore((s) => s.fetchBalance);

  if (isLoading) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: compact ? '6px 10px' : '8px 12px',
        }}
      >
        <RefreshCw
          style={{
            width: '14px',
            height: '14px',
            color: '#939395',
            animation: 'spin 1s linear infinite',
          }}
        />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (!balance) {
    return null;
  }

  // Compact version for header
  if (compact) {
    return (
      <button
        onClick={onPurchaseClick}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 10px',
          borderRadius: '6px',
          border: '1px solid #e7e7e9',
          backgroundColor: isLowBalance ? '#fef3c7' : '#ffffff',
          cursor: 'pointer',
          transition: 'all 0.2s',
        }}
      >
        <Coins
          style={{
            width: '14px',
            height: '14px',
            color: isLowBalance ? '#d97706' : '#6172f3',
          }}
        />
        <span
          style={{
            fontFamily: 'Inter, sans-serif',
            fontSize: '13px',
            fontWeight: 500,
            color: isLowBalance ? '#d97706' : '#0f1013',
          }}
        >
          {Math.floor(balance.total)}
        </span>
        {isLowBalance && (
          <TrendingDown
            style={{
              width: '12px',
              height: '12px',
              color: '#d97706',
            }}
          />
        )}
      </button>
    );
  }

  // Full version with details
  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        padding: '16px',
        border: '1px solid #e7e7e9',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              backgroundColor: '#e0eaff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Coins style={{ width: '16px', height: '16px', color: '#6172f3' }} />
          </div>
          <div>
            <h3
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '14px',
                fontWeight: 600,
                color: '#0f1013',
                margin: 0,
              }}
            >
              Credits
            </h3>
            <p
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '11px',
                color: '#939395',
                margin: 0,
              }}
            >
              Available balance
            </p>
          </div>
        </div>
        <button
          onClick={() => fetchBalance(true)}
          style={{
            width: '28px',
            height: '28px',
            borderRadius: '6px',
            border: '1px solid #e7e7e9',
            backgroundColor: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
          title="Refresh"
        >
          <RefreshCw style={{ width: '12px', height: '12px', color: '#636466' }} />
        </button>
      </div>

      {/* Balance Display */}
      <div style={{ marginBottom: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
          <span
            style={{
              fontFamily: 'Inter, sans-serif',
              fontSize: '28px',
              fontWeight: 700,
              color: isLowBalance ? '#d97706' : '#0f1013',
            }}
          >
            {Math.floor(balance.total)}
          </span>
          <span
            style={{
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              color: '#636466',
            }}
          >
            credits
          </span>
        </div>
        {isLowBalance && (
          <span
            style={{
              display: 'inline-block',
              marginTop: '4px',
              padding: '2px 6px',
              backgroundColor: '#fef3c7',
              color: '#d97706',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: 500,
              fontFamily: 'Inter, sans-serif',
            }}
          >
            Low balance
          </span>
        )}
      </div>

      {/* Breakdown */}
      {showDetails && (
        <div
          style={{
            marginBottom: '12px',
            paddingTop: '12px',
            borderTop: '1px solid #e7e7e9',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: '6px',
            }}
          >
            <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#636466' }}>
              Subscription
            </span>
            <span
              style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', fontWeight: 500, color: '#0f1013' }}
            >
              {Math.floor(balance.subscription)}
            </span>
          </div>
          {balance.topUp > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
              <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#636466' }}>
                Top-Up
              </span>
              <span
                style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', fontWeight: 500, color: '#0f1013' }}
              >
                {Math.floor(balance.topUp)}
              </span>
            </div>
          )}
          {balance.bonus > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#10b981' }}>
                Bonus
              </span>
              <span
                style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', fontWeight: 500, color: '#10b981' }}
              >
                {Math.floor(balance.bonus)}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Purchase Button */}
      {onPurchaseClick && (
        <button
          onClick={onPurchaseClick}
          style={{
            width: '100%',
            padding: '10px 16px',
            borderRadius: '8px',
            fontFamily: 'Inter, sans-serif',
            fontSize: '13px',
            fontWeight: 500,
            border: 'none',
            cursor: 'pointer',
            transition: 'all 0.2s',
            backgroundColor: isLowBalance ? '#d97706' : '#6172f3',
            color: '#ffffff',
          }}
        >
          {isLowBalance ? 'Add Credits Now' : 'Buy More Credits'}
        </button>
      )}
    </div>
  );
}
