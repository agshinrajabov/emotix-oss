'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { getSubscription, getPaymentHistory, getUpcomingInvoice, getInvoicePdf } from '@/lib/api/billing';
import { getCreditBalance, getCreditTransactions } from '@/lib/api/credits';
import { CreditCard, Download, Calendar, DollarSign, FileText, ExternalLink, Coins, Plus, RefreshCw, History, TrendingUp } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { format } from 'date-fns';

interface PlanBillingInfoProps {
  onNavigateToPricing?: () => void;
  onBuyCredits?: () => void;
}

export function PlanBillingInfo({ onNavigateToPricing, onBuyCredits }: PlanBillingInfoProps) {
  const { currentWorkspace } = useWorkspaceStore();

  // Fetch subscription
  const { data: subscription, isLoading: isLoadingSubscription } = useQuery({
    queryKey: ['subscription', currentWorkspace?.id],
    queryFn: () => getSubscription(currentWorkspace!.id),
    enabled: !!currentWorkspace?.id,
  });

  // Fetch payment history
  const { data: paymentData, isLoading: _isLoadingPayments } = useQuery({
    queryKey: ['paymentHistory', currentWorkspace?.id],
    queryFn: () => getPaymentHistory(currentWorkspace!.id),
    enabled: !!currentWorkspace?.id && subscription?.planTier !== 'free',
  });

  // Fetch upcoming invoice
  const { data: upcomingData, isLoading: _isLoadingUpcoming } = useQuery({
    queryKey: ['upcomingInvoice', currentWorkspace?.id],
    queryFn: () => getUpcomingInvoice(currentWorkspace!.id),
    enabled: !!currentWorkspace?.id && subscription?.planTier !== 'free',
  });

  // Fetch credit balance with polling for realtime updates
  const { data: creditBalance } = useQuery({
    queryKey: ['creditBalance', currentWorkspace?.id],
    queryFn: () => getCreditBalance(),
    enabled: !!currentWorkspace?.id,
    refetchInterval: 10000, // Poll every 10 seconds for realtime updates
  });

  // Fetch recent credit transactions
  const { data: creditTransactionsData } = useQuery({
    queryKey: ['creditTransactions', currentWorkspace?.id],
    queryFn: () => getCreditTransactions({ limit: 3 }),
    enabled: !!currentWorkspace?.id,
  });

  const handleDownloadInvoice = async (invoiceId: string) => {
    try {
      const { pdfUrl } = await getInvoicePdf(invoiceId);
      window.open(pdfUrl, '_blank');
    } catch (error) {
      console.error('Failed to download invoice:', error);
    }
  };

  if (isLoadingSubscription) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '48px' }}>
        <InlineSpinner size="md" />
      </div>
    );
  }

  const planTier = subscription?.planTier || 'free';
  const planNames: Record<string, string> = {
    free: 'Free Plan',
    pro: 'Pro Plan',
    team: 'Team Plan',
  };

  const planPrices: Record<string, string> = {
    free: '$0/month',
    pro: '$49/month',
    team: '$99/month',
  };

  const planColors: Record<string, string> = {
    free: '#636466',
    pro: '#6172f3',
    team: '#7F56D9',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Current Plan Section */}
      <div>
        <h3
          style={{
            fontFamily: 'Inter, sans-serif',
            fontSize: '16px',
            fontWeight: 600,
            lineHeight: '24px',
            color: '#0f1013',
            marginBottom: '16px',
          }}
        >
          Current Plan
        </h3>

        <div
          style={{
            padding: '20px',
            backgroundColor: '#ffffff',
            border: '1px solid #e7e7e9',
            borderRadius: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '12px',
                background: `linear-gradient(135deg, ${planColors[planTier]} 0%, ${planColors[planTier]}CC 100%)`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CreditCard style={{ width: '24px', height: '24px', color: '#ffffff' }} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <p
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '16px',
                  fontWeight: 600,
                  lineHeight: '24px',
                  color: '#0f1013',
                  margin: 0,
                }}
              >
                {planNames[planTier]}
              </p>
              <p
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '14px',
                  fontWeight: 400,
                  lineHeight: '20px',
                  color: '#636466',
                  margin: 0,
                }}
              >
                {planPrices[planTier]}
              </p>
            </div>
          </div>

          {planTier === 'free' && (
            <button
              onClick={() => {
                if (onNavigateToPricing) {
                  onNavigateToPricing();
                }
              }}
              style={{
                height: '36px',
                padding: '8px 14px',
                backgroundColor: 'var(--accent)',
                border: '1px solid #6172f3',
                borderRadius: '6px',
                fontFamily: 'Inter, sans-serif',
                fontSize: '14px',
                fontWeight: 500,
                lineHeight: '20px',
                color: '#ffffff',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              className="login-button"
            >
              Upgrade Plan
            </button>
          )}

          {planTier !== 'free' && subscription?.status === 'active' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  backgroundColor: '#10B981',
                }}
              />
              <span
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '14px',
                  fontWeight: 500,
                  lineHeight: '20px',
                  color: '#10B981',
                }}
              >
                Active
              </span>
            </div>
          )}
        </div>

        {/* Subscription Details */}
        {planTier !== 'free' && subscription && (
          <div
            style={{
              marginTop: '12px',
              padding: '16px',
              backgroundColor: '#f9fafb',
              borderRadius: '8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            {subscription.currentPeriodStart && subscription.currentPeriodEnd && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Calendar style={{ width: '16px', height: '16px', color: '#636466' }} />
                <span
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '13px',
                    fontWeight: 400,
                    lineHeight: '18px',
                    color: '#636466',
                  }}
                >
                  Billing period:{' '}
                  <strong style={{ color: '#0f1013' }}>
                    {format(new Date(subscription.currentPeriodStart), 'MMM d, yyyy')} -{' '}
                    {format(new Date(subscription.currentPeriodEnd), 'MMM d, yyyy')}
                  </strong>
                </span>
              </div>
            )}

            {subscription.cancelAtPeriodEnd && (
              <div
                style={{
                  padding: '8px 12px',
                  backgroundColor: '#FEF3C7',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <span
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '13px',
                    fontWeight: 500,
                    lineHeight: '18px',
                    color: '#92400E',
                  }}
                >
                  ⚠️ Your subscription will be canceled at the end of the current period
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Credit Balance Section */}
      <div>
        <h3
          style={{
            fontFamily: 'Inter, sans-serif',
            fontSize: '16px',
            fontWeight: 600,
            lineHeight: '24px',
            color: '#0f1013',
            marginBottom: '16px',
          }}
        >
          Credit Balance
        </h3>

        <div
          style={{
            padding: '20px',
            backgroundColor: '#ffffff',
            border: '1px solid #e7e7e9',
            borderRadius: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '12px',
                  background: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Coins style={{ width: '24px', height: '24px', color: '#ffffff' }} />
              </div>
              <div>
                <p
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '28px',
                    fontWeight: 700,
                    lineHeight: '32px',
                    color: '#f59e0b',
                    margin: 0,
                  }}
                >
                  {creditBalance?.total != null ? Math.round(creditBalance.total).toLocaleString() : '0'}
                </p>
                <p
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '14px',
                    fontWeight: 400,
                    lineHeight: '20px',
                    color: '#636466',
                    margin: 0,
                  }}
                >
                  available credits
                </p>
              </div>
            </div>

            {onBuyCredits && (
              <button
                onClick={onBuyCredits}
                style={{
                  height: '36px',
                  padding: '8px 14px',
                  backgroundColor: '#f59e0b',
                  border: 'none',
                  borderRadius: '6px',
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '14px',
                  fontWeight: 500,
                  lineHeight: '20px',
                  color: '#ffffff',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Plus style={{ width: '16px', height: '16px' }} />
                Buy Credits
              </button>
            )}
          </div>

          {/* Credit Breakdown */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: '12px',
              padding: '16px',
              backgroundColor: '#f9fafb',
              borderRadius: '8px',
              marginBottom: creditTransactionsData?.transactions?.length ? '16px' : '0',
            }}
          >
            <div style={{ textAlign: 'center' }}>
              <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#636466', marginBottom: '4px' }}>
                Subscription
              </p>
              <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '16px', fontWeight: 600, color: '#16a34a' }}>
                {creditBalance?.subscription != null ? Math.round(creditBalance.subscription).toLocaleString() : '0'}
              </p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#636466', marginBottom: '4px' }}>
                Top-Up
              </p>
              <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '16px', fontWeight: 600, color: '#2563eb' }}>
                {creditBalance?.topUp != null ? Math.round(creditBalance.topUp).toLocaleString() : '0'}
              </p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#636466', marginBottom: '4px' }}>
                Bonus
              </p>
              <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '16px', fontWeight: 600, color: '#a855f7' }}>
                {creditBalance?.bonus != null ? Math.round(creditBalance.bonus).toLocaleString() : '0'}
              </p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#636466', marginBottom: '4px' }}>
                Rollover
              </p>
              <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '16px', fontWeight: 600, color: '#0891b2' }}>
                {creditBalance?.rollover != null ? Math.round(creditBalance.rollover).toLocaleString() : '0'}
              </p>
            </div>
          </div>

          {/* Recent Transactions */}
          {creditTransactionsData?.transactions && creditTransactionsData.transactions.length > 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <History style={{ width: '14px', height: '14px', color: '#636466' }} />
                <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', fontWeight: 500, color: '#636466' }}>
                  Recent Activity
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {creditTransactionsData.transactions.map((tx) => (
                  <div
                    key={tx.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      backgroundColor: '#f9fafb',
                      borderRadius: '6px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div
                        style={{
                          width: '28px',
                          height: '28px',
                          borderRadius: '6px',
                          backgroundColor: tx.amount >= 0 ? '#d1fae5' : '#fee2e2',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {tx.amount >= 0 ? (
                          <TrendingUp style={{ width: '14px', height: '14px', color: '#16a34a' }} />
                        ) : (
                          <RefreshCw style={{ width: '14px', height: '14px', color: '#dc2626' }} />
                        )}
                      </div>
                      <div>
                        <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', fontWeight: 500, color: '#0f1013', margin: 0 }}>
                          {tx.description}
                        </p>
                        <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '11px', color: '#939395', margin: 0 }}>
                          {format(new Date(tx.createdAt), 'MMM d, yyyy')}
                        </p>
                      </div>
                    </div>
                    <span
                      style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '13px',
                        fontWeight: 600,
                        color: tx.amount >= 0 ? '#16a34a' : '#dc2626',
                      }}
                    >
                      {tx.amount >= 0 ? '+' : ''}{tx.amount}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Upcoming Invoice Section */}
      {upcomingData?.upcomingInvoice && (
        <div>
          <h3
            style={{
              fontFamily: 'Inter, sans-serif',
              fontSize: '16px',
              fontWeight: 600,
              lineHeight: '24px',
              color: '#0f1013',
              marginBottom: '16px',
            }}
          >
            Upcoming Invoice
          </h3>

          <div
            style={{
              padding: '20px',
              backgroundColor: '#ffffff',
              border: '1px solid #e7e7e9',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '12px',
                  backgroundColor: '#f9fafb',
                  border: '1px solid #e7e7e9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <DollarSign style={{ width: '24px', height: '24px', color: '#6172f3' }} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <p
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '16px',
                    fontWeight: 600,
                    lineHeight: '24px',
                    color: '#0f1013',
                    margin: 0,
                  }}
                >
                  {upcomingData.upcomingInvoice.currency} {upcomingData.upcomingInvoice.amount}
                </p>
                <p
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '14px',
                    fontWeight: 400,
                    lineHeight: '20px',
                    color: '#636466',
                    margin: 0,
                  }}
                >
                  Due on {format(new Date(upcomingData.upcomingInvoice.nextPaymentAttempt || upcomingData.upcomingInvoice.periodEnd), 'MMM d, yyyy')}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Payment History Section */}
      {planTier !== 'free' && paymentData && paymentData.payments.length > 0 && (
        <div>
          <h3
            style={{
              fontFamily: 'Inter, sans-serif',
              fontSize: '16px',
              fontWeight: 600,
              lineHeight: '24px',
              color: '#0f1013',
              marginBottom: '16px',
            }}
          >
            Payment History
          </h3>

          <div
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #e7e7e9',
              borderRadius: '12px',
              overflow: 'hidden',
            }}
          >
            {/* Table Header */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr 1fr 80px',
                gap: '16px',
                padding: '12px 20px',
                backgroundColor: '#f9fafb',
                borderBottom: '1px solid #e7e7e9',
              }}
            >
              <span
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '12px',
                  fontWeight: 600,
                  lineHeight: '16px',
                  color: '#636466',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Date
              </span>
              <span
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '12px',
                  fontWeight: 600,
                  lineHeight: '16px',
                  color: '#636466',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Invoice
              </span>
              <span
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '12px',
                  fontWeight: 600,
                  lineHeight: '16px',
                  color: '#636466',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Amount
              </span>
              <span
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '12px',
                  fontWeight: 600,
                  lineHeight: '16px',
                  color: '#636466',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Status
              </span>
              <span
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '12px',
                  fontWeight: 600,
                  lineHeight: '16px',
                  color: '#636466',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Action
              </span>
            </div>

            {/* Table Rows */}
            {paymentData.payments.map((payment: any, index: number) => (
              <div
                key={payment.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr 1fr 1fr 80px',
                  gap: '16px',
                  padding: '16px 20px',
                  borderBottom: index < paymentData.payments.length - 1 ? '1px solid #e7e7e9' : 'none',
                }}
              >
                <span
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '14px',
                    fontWeight: 400,
                    lineHeight: '20px',
                    color: '#0f1013',
                  }}
                >
                  {format(new Date(payment.paidAt || payment.createdAt), 'MMM d, yyyy')}
                </span>
                <span
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '14px',
                    fontWeight: 400,
                    lineHeight: '20px',
                    color: '#636466',
                  }}
                >
                  {payment.number || payment.id.slice(0, 12)}
                </span>
                <span
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '14px',
                    fontWeight: 500,
                    lineHeight: '20px',
                    color: '#0f1013',
                  }}
                >
                  {payment.currency} {payment.amount.toFixed(2)}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <div
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      backgroundColor: payment.status === 'paid' ? '#10B981' : payment.status === 'open' ? '#F59E0B' : '#EF4444',
                    }}
                  />
                  <span
                    style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: '14px',
                      fontWeight: 400,
                      lineHeight: '20px',
                      color: payment.status === 'paid' ? '#10B981' : payment.status === 'open' ? '#F59E0B' : '#EF4444',
                      textTransform: 'capitalize',
                    }}
                  >
                    {payment.status}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {payment.invoicePdf && (
                    <button
                      onClick={() => handleDownloadInvoice(payment.id)}
                      style={{
                        width: '32px',
                        height: '32px',
                        backgroundColor: 'transparent',
                        border: '1px solid #e7e7e9',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                      }}
                      className="login-button"
                      title="Download invoice"
                    >
                      <Download style={{ width: '16px', height: '16px', color: '#636466' }} />
                    </button>
                  )}
                  {payment.hostedInvoiceUrl && (
                    <button
                      onClick={() => window.open(payment.hostedInvoiceUrl, '_blank')}
                      style={{
                        width: '32px',
                        height: '32px',
                        backgroundColor: 'transparent',
                        border: '1px solid #e7e7e9',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                      }}
                      className="login-button"
                      title="View invoice"
                    >
                      <ExternalLink style={{ width: '16px', height: '16px', color: '#636466' }} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {paymentData.payments.length === 0 && (
            <div
              style={{
                padding: '48px 20px',
                textAlign: 'center',
                color: '#636466',
                fontFamily: 'Inter, sans-serif',
                fontSize: '14px',
                fontWeight: 400,
                lineHeight: '20px',
              }}
            >
              <FileText style={{ width: '48px', height: '48px', color: '#e7e7e9', margin: '0 auto 16px' }} />
              <p style={{ margin: 0 }}>No payment history yet</p>
            </div>
          )}
        </div>
      )}

      {/* Free Plan Message */}
      {planTier === 'free' && (
        <div
          style={{
            padding: '20px',
            backgroundColor: '#f9fafb',
            border: '1px solid #e7e7e9',
            borderRadius: '12px',
            textAlign: 'center',
          }}
        >
          <p
            style={{
              fontFamily: 'Inter, sans-serif',
              fontSize: '14px',
              fontWeight: 400,
              lineHeight: '20px',
              color: '#636466',
              margin: '0 0 12px 0',
            }}
          >
            You are currently on the Free plan. Upgrade to unlock more features.
          </p>
          <button
            onClick={() => {
              if (onNavigateToPricing) {
                onNavigateToPricing();
              }
            }}
            style={{
              height: '36px',
              padding: '8px 14px',
              backgroundColor: 'var(--accent)',
              border: '1px solid #6172f3',
              borderRadius: '6px',
              fontFamily: 'Inter, sans-serif',
              fontSize: '14px',
              fontWeight: 500,
              lineHeight: '20px',
              color: '#ffffff',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
            className="login-button"
          >
            View Plans
          </button>
        </div>
      )}
    </div>
  );
}

