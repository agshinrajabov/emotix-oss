'use client';

import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Sparkles,
  Calendar,
  ExternalLink,
  AlertCircle,
  Coins,
  Plus,
  Minus,
  Clock,
  ArrowUpRight,
  ChevronRight,
} from 'lucide-react';
import {
  getSubscription,
  createPortalSession,
  createCheckoutSession,
  cancelSubscription,
  reactivateSubscription,
  Subscription,
} from '@/lib/api/billing';
import {
  getCreditBalance,
  getCreditTransactions,
  getTopUps,
  CreditBalance,
  CreditTransaction,
  TopUpPurchase,
} from '@/lib/api/credits';
import { toast } from 'sonner';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { TopUpModal } from '@/components/credits/TopUpModal';
import { PromoCodeInput } from '@/components/billing/PromoCodeInput';

const PLAN_LABELS: Record<string, { name: string; desc: string }> = {
  free: { name: 'Free', desc: '30 credits/mo + 3 daily bonus' },
  starter: { name: 'Starter', desc: '30 research queries/month' },
  pro: { name: 'Pro', desc: 'Unlimited research queries' },
};

export default function BillingPage() {
  const searchParams = useSearchParams();
  const { currentWorkspace } = useWorkspaceStore();

  // Get promo code from URL or localStorage (survives login redirect)
  const promoFromUrl = useMemo(() => {
    const fromUrl = searchParams?.get('promo');
    if (fromUrl) {
      if (typeof localStorage !== 'undefined') localStorage.setItem('emotix_promo', fromUrl);
      return fromUrl;
    }
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('emotix_promo');
      if (stored) return stored;
    }
    return undefined;
  }, [searchParams]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [creditBalance, setCreditBalance] = useState<CreditBalance | null>(null);
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [topUps, setTopUps] = useState<TopUpPurchase[]>([]);
  const [actionLoading, setActionLoading] = useState(false);
  const [showTopUpModal, setShowTopUpModal] = useState(false);
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'yearly'>('monthly');
  const [promoCode, setPromoCode] = useState<string | null>(null);
  const [promoPercent, setPromoPercent] = useState<number | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<'starter' | 'pro'>('starter');

  useEffect(() => {
    if (currentWorkspace?.id) loadAll();
  }, [currentWorkspace?.id]);

  // Auto-open top-up modal from banner link (?action=topup)
  useEffect(() => {
    if (searchParams?.get('action') === 'topup' && !loading) {
      setShowTopUpModal(true);
    }
  }, [searchParams, loading]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sub, balance, txData, topUpData] = await Promise.all([
        getSubscription(currentWorkspace!.id).catch(() => null),
        getCreditBalance().catch(() => null),
        getCreditTransactions({ limit: 5 }).catch(() => ({ transactions: [], total: 0, hasMore: false })),
        getTopUps().catch(() => ({ topUps: [], totalRemaining: 0 })),
      ]);
      setSubscription(sub);
      if (balance) setCreditBalance(balance);
      setTransactions(txData.transactions);
      setTopUps(topUpData.topUps);
    } catch {
      toast.error('Failed to load billing data');
    } finally {
      setLoading(false);
    }
  };

  const planTier = subscription?.planTier || 'free';
  const plan = PLAN_LABELS[planTier] || PLAN_LABELS.free;
  const isPaid = planTier !== 'free';

  const dailyResetCountdown = useMemo(() => {
    if (!creditBalance?.daily?.resetsAt) return null;
    const diff = new Date(creditBalance.daily.resetsAt).getTime() - Date.now();
    if (diff <= 0) return null;
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    return `${h}h ${m}m`;
  }, [creditBalance?.daily?.resetsAt]);

  const creditPercent = creditBalance
    ? Math.min(100, Math.round((creditBalance.total / (creditBalance.monthly?.allocated || creditBalance.total || 1)) * 100))
    : 0;

  const handleCheckout = async (planTier: 'starter' | 'pro', period?: 'monthly' | 'yearly') => {
    if (!currentWorkspace?.id) return;
    try {
      setActionLoading(true);
      const { url } = await createCheckoutSession({
        workspaceId: currentWorkspace.id,
        planTier,
        billingPeriod: period || billingInterval,
        promoCode: promoCode || undefined,
      });
      // Clear stored promo after redirecting to checkout
      if (typeof localStorage !== 'undefined') localStorage.removeItem('emotix_promo');
      window.location.href = url;
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to start checkout');
      setActionLoading(false);
    }
  };

  const handleManageBilling = async () => {
    try {
      setActionLoading(true);
      const { url } = await createPortalSession(currentWorkspace!.id);
      window.location.href = url;
    } catch (error: any) {
      if (error.response?.data?.isManualSubscription) {
        toast.info('Your subscription was manually upgraded. Contact support for billing changes.');
      } else {
        toast.error(error.response?.data?.error || 'Failed to open billing portal');
      }
      setActionLoading(false);
    }
  };

  const handleCancel = async () => {
    if (!subscription?.id) return;
    if (!window.confirm('Cancel your subscription? You\'ll keep access until the billing period ends.')) return;
    try {
      setActionLoading(true);
      await cancelSubscription(subscription.id, false);
      toast.success('Subscription will cancel at period end');
      loadAll();
    } catch {
      toast.error('Failed to cancel subscription');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReactivate = async () => {
    if (!subscription?.id) return;
    try {
      setActionLoading(true);
      await reactivateSubscription(subscription.id);
      toast.success('Subscription reactivated');
      loadAll();
    } catch {
      toast.error('Failed to reactivate');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full bg-[var(--paper)]">
        <p className="text-sm text-[var(--stone)]">Loading...</p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-[var(--paper)]">
      <div className="max-w-[640px] mx-auto px-6 py-8 space-y-6">

        {/* Hero: Credit Balance */}
        <div className="bg-white rounded-xl border border-[var(--whisper)] p-6">
          <div className="flex items-center justify-between mb-6">
            <p className="text-sm font-medium text-[var(--stone)]">Credit Balance</p>
            <button
              onClick={() => setShowTopUpModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--accent)] bg-[var(--accent-dim)] rounded-lg hover:bg-[var(--accent-bg)] transition-colors"
            >
              <Plus size={14} />
              Buy Credits
            </button>
          </div>

          <div className="flex items-baseline gap-2 mb-1">
            <span className="text-4xl font-bold text-[var(--ink)] tabular-nums">
              {Math.round(Number(creditBalance?.total ?? 0))}
            </span>
            <span className="text-sm text-[var(--stone)]">credits remaining</span>
          </div>

          {/* Progress bar */}
          <div className="mt-4 mb-3">
            <div className="h-2 bg-[var(--whisper)] rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${creditPercent}%`,
                  backgroundColor: creditPercent < 20 ? 'var(--error)' : creditPercent < 50 ? 'var(--warning)' : 'var(--accent)',
                }}
              />
            </div>
          </div>

          {/* Credit breakdown */}
          <div className="grid grid-cols-2 gap-3 mt-4">
            {creditBalance?.daily && creditBalance.daily.limit > 0 && (
              <div className="p-3 bg-[var(--paper)] rounded-lg">
                <p className="text-[11px] text-[var(--stone)] mb-1">Daily bonus</p>
                <p className="text-sm font-semibold text-[var(--ink)] tabular-nums">{creditBalance.daily.remaining} <span className="text-[var(--stone)] font-normal">/ {creditBalance.daily.limit}</span></p>
              </div>
            )}
            {creditBalance?.monthly && (
              <div className="p-3 bg-[var(--paper)] rounded-lg">
                <p className="text-[11px] text-[var(--stone)] mb-1">Monthly</p>
                <p className="text-sm font-semibold text-[var(--ink)] tabular-nums">{creditBalance.monthly.remaining} <span className="text-[var(--stone)] font-normal">/ {creditBalance.monthly.allocated}</span></p>
              </div>
            )}
            {(creditBalance?.rollover ?? 0) > 0 && (
              <div className="p-3 bg-[var(--paper)] rounded-lg">
                <p className="text-[11px] text-[var(--stone)] mb-1">Rollover</p>
                <p className="text-sm font-semibold text-[var(--ink)] tabular-nums">{creditBalance!.rollover}</p>
              </div>
            )}
            {(creditBalance?.topUp ?? 0) > 0 && (
              <div className="p-3 bg-[var(--paper)] rounded-lg">
                <p className="text-[11px] text-[var(--stone)] mb-1">Top-up</p>
                <p className="text-sm font-semibold text-[var(--ink)] tabular-nums">{creditBalance!.topUp}</p>
              </div>
            )}
          </div>

          {/* Daily reset countdown */}
          {dailyResetCountdown && creditBalance?.daily && creditBalance.daily.limit > 0 && (
            <div className="flex items-center gap-1.5 mt-3 text-xs text-[var(--stone)]">
              <Clock size={12} />
              <span>Daily credits reset in {dailyResetCountdown}</span>
            </div>
          )}

          {/* Out of credits */}
          {creditBalance && creditBalance.total === 0 && (
            <div className="mt-4 p-3 bg-[var(--error-bg)] border border-[var(--error-border)] rounded-lg">
              <p className="text-sm font-medium text-[var(--error)] mb-1">Out of credits</p>
              <p className="text-xs text-[var(--error)]">
                {creditBalance.daily?.limit > 0
                  ? `Come back tomorrow for ${creditBalance.daily.limit} free daily credits, or upgrade your plan.`
                  : 'Upgrade your plan or purchase top-up credits to continue.'}
              </p>
              <button
                onClick={() => handleCheckout('starter')}
                disabled={actionLoading}
                className="mt-2 px-3 py-1.5 text-xs font-medium text-white bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-50"
              >
                Upgrade Plan
              </button>
            </div>
          )}
        </div>

        {/* Plan Card */}
        <div className="bg-white rounded-xl border border-[var(--whisper)] p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[var(--accent-dim)] flex items-center justify-center">
                <Sparkles size={18} className="text-[var(--accent)]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-[var(--ink)]">{plan.name}</h2>
                  <span className={`px-2 py-0.5 text-[11px] font-medium rounded-md ${
                    isPaid
                      ? 'bg-[var(--accent-dim)] text-[var(--accent)]'
                      : 'bg-[var(--whisper)] text-[var(--stone)]'
                  }`}>
                    {subscription?.status === 'active' ? 'Active' : (subscription?.status || 'Active').replace('_', ' ')}
                  </span>
                </div>
                <p className="text-xs text-[var(--stone)]">{plan.desc}</p>
              </div>
            </div>

            {!isPaid && (
              <button
                onClick={() => document.getElementById('compare-plans')?.scrollIntoView({ behavior: 'smooth' })}
                className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-hover)] transition-colors"
              >
                Upgrade
                <ArrowUpRight size={14} />
              </button>
            )}
          </div>

          {/* Billing period */}
          {isPaid && subscription?.currentPeriodEnd && (
            <div className="flex items-center gap-2 text-xs text-[var(--stone)] mb-4">
              <Calendar size={13} />
              <span>
                Renews {new Date(subscription.currentPeriodEnd).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </span>
            </div>
          )}

          {/* Cancel warning */}
          {subscription?.cancelAtPeriodEnd && (
            <div className="flex items-start gap-2.5 p-3 bg-[var(--warning-bg)] border border-[var(--warning-border)] rounded-lg mb-4">
              <AlertCircle size={16} className="text-[var(--warning)] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-[var(--warning-dark)]">Canceling at period end</p>
                <p className="text-xs text-[var(--warning-dark)] opacity-80">
                  Access until {subscription.currentPeriodEnd && new Date(subscription.currentPeriodEnd).toLocaleDateString()}.
                  You can reactivate anytime before then.
                </p>
              </div>
            </div>
          )}

          {/* Actions */}
          {isPaid && (
            <div className="flex items-center gap-3 pt-2 border-t border-[var(--whisper)]">
              <button
                onClick={handleManageBilling}
                disabled={actionLoading}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--stone)] hover:text-[var(--ink)] transition-colors"
              >
                <ExternalLink size={13} />
                Manage Billing
              </button>

              {subscription?.cancelAtPeriodEnd ? (
                <button
                  onClick={handleReactivate}
                  disabled={actionLoading}
                  className="text-xs font-medium text-[var(--success)] hover:underline"
                >
                  Reactivate
                </button>
              ) : (
                <button
                  onClick={handleCancel}
                  disabled={actionLoading}
                  className="text-xs font-medium text-[var(--stone)] hover:text-[var(--error)] transition-colors"
                >
                  Cancel Plan
                </button>
              )}
            </div>
          )}
        </div>

        {/* Credit Usage - merged into Credit Balance block above */}

        {/* Plan Comparison */}
        {!isPaid && (
          <div id="compare-plans" className="bg-white rounded-xl border border-[var(--whisper)] p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-medium text-[var(--ink)]">Compare Plans</h3>
              <div className="flex items-center bg-[var(--whisper)] rounded-lg p-0.5">
                <button
                  onClick={() => setBillingInterval('monthly')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${billingInterval === 'monthly' ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--stone)]'}`}
                >
                  Monthly
                </button>
                <button
                  onClick={() => setBillingInterval('yearly')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${billingInterval === 'yearly' ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--stone)]'}`}
                >
                  Yearly <span className="text-[var(--success)]">Save 20%</span>
                </button>
              </div>
            </div>

            {/* Promo Code Input */}
            <div className="mb-4">
              <PromoCodeInput
                planTier={selectedPlan}
                billingPeriod={billingInterval}
                initialCode={promoFromUrl}
                onValidated={(code, discount) => {
                  setPromoCode(code);
                  if (discount) {
                    const pct = discount.originalPrice > 0
                      ? Math.round((discount.discountAmount / discount.originalPrice) * 100)
                      : null;
                    setPromoPercent(pct);
                  } else {
                    setPromoPercent(null);
                    // Clear stored promo so refresh doesn't re-apply
                    if (typeof localStorage !== 'undefined') localStorage.removeItem('emotix_promo');
                    if (searchParams?.get('promo')) {
                      const url = new URL(window.location.href);
                      url.searchParams.delete('promo');
                      window.history.replaceState({}, '', url.toString());
                    }
                  }
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Starter */}
              <div
                className={`border rounded-lg p-5 cursor-pointer transition-colors flex flex-col ${selectedPlan === 'starter' ? 'border-[var(--accent)] bg-[var(--accent-dim)]/30' : 'border-[var(--whisper)] hover:border-[var(--accent)]'}`}
                onClick={() => setSelectedPlan('starter')}
              >
                <h4 className="text-sm font-semibold text-[var(--ink)] mb-1">Starter</h4>
                {promoCode && promoPercent ? (() => {
                  const orig = billingInterval === 'monthly' ? 19 : 190;
                  const discounted = (orig * (100 - promoPercent) / 100).toFixed(2);
                  return (
                    <>
                      <p className="text-2xl font-bold text-[var(--success)]">
                        ${discounted}
                        <span className="text-xs font-normal text-[var(--stone)]">/{billingInterval === 'monthly' ? 'mo' : 'yr'}</span>
                      </p>
                      <p className="text-xs text-[var(--stone)]">
                        <span className="line-through">${orig}</span>
                        <span className="ml-1 text-[var(--success)] font-medium">{promoPercent}% off</span>
                      </p>
                    </>
                  );
                })() : (
                  <>
                    <p className="text-2xl font-bold text-[var(--ink)]">
                      ${billingInterval === 'monthly' ? '19' : '190'}
                      <span className="text-xs font-normal text-[var(--stone)]">/{billingInterval === 'monthly' ? 'mo' : 'yr'}</span>
                    </p>
                    {billingInterval === 'yearly' && (
                      <p className="text-xs text-[var(--stone)]">$15.83/mo</p>
                    )}
                  </>
                )}
                <ul className="mt-4 space-y-2 text-xs text-[var(--stone)] flex-1">
                  <li>30 research queries/month</li>
                  <li>5 projects</li>
                  <li>Credit rollover (1 month)</li>
                  <li>Top-up purchases</li>
                </ul>
                <button
                  onClick={() => handleCheckout('starter')}
                  disabled={actionLoading}
                  className="w-full mt-4 py-2.5 text-xs font-medium text-[var(--accent)] border border-[var(--accent)] rounded-lg hover:bg-[var(--accent-dim)] transition-colors disabled:opacity-50"
                >
                  Get Starter
                </button>
              </div>

              {/* Pro */}
              <div
                className={`border-2 rounded-lg p-5 relative cursor-pointer transition-colors flex flex-col ${selectedPlan === 'pro' ? 'border-[var(--accent)] bg-[var(--accent-dim)]/30' : 'border-[var(--whisper)]'}`}
                onClick={() => setSelectedPlan('pro')}
              >
                <span className="absolute -top-2.5 left-3 px-2 py-0.5 text-[10px] font-bold text-white bg-[var(--accent)] rounded-md">POPULAR</span>
                <h4 className="text-sm font-semibold text-[var(--ink)] mb-1">Pro</h4>
                {promoCode && promoPercent ? (() => {
                  const orig = billingInterval === 'monthly' ? 49 : 468;
                  const discounted = (orig * (100 - promoPercent) / 100).toFixed(2);
                  return (
                    <>
                      <p className="text-2xl font-bold text-[var(--success)]">
                        ${discounted}
                        <span className="text-xs font-normal text-[var(--stone)]">/{billingInterval === 'monthly' ? 'mo' : 'yr'}</span>
                      </p>
                      <p className="text-xs text-[var(--stone)]">
                        <span className="line-through">${orig}</span>
                        <span className="ml-1 text-[var(--success)] font-medium">{promoPercent}% off</span>
                      </p>
                    </>
                  );
                })() : (
                  <>
                    <p className="text-2xl font-bold text-[var(--ink)]">
                      ${billingInterval === 'monthly' ? '49' : '468'}
                      <span className="text-xs font-normal text-[var(--stone)]">/{billingInterval === 'monthly' ? 'mo' : 'yr'}</span>
                    </p>
                    {billingInterval === 'yearly' && (
                      <p className="text-xs text-[var(--stone)]">$39/mo</p>
                    )}
                  </>
                )}
                <ul className="mt-4 space-y-2 text-xs text-[var(--stone)]">
                  <li>Unlimited research queries</li>
                  <li>Unlimited projects</li>
                  <li>Credit rollover (1 month)</li>
                  <li>Top-up purchases</li>
                  <li>Priority support</li>
                </ul>
                <button
                  onClick={() => handleCheckout('pro')}
                  disabled={actionLoading}
                  className="w-full mt-4 py-2.5 text-xs font-medium text-white bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-50"
                >
                  Get Pro
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Active Top-Ups */}
        {topUps.length > 0 && (
          <div className="bg-white rounded-xl border border-[var(--whisper)] p-6">
            <h3 className="text-sm font-medium text-[var(--ink)] mb-3">Active Top-Up Credits</h3>
            <div className="space-y-2">
              {topUps.map((topUp) => (
                <div key={topUp.id} className="flex items-center justify-between py-2 border-b border-[var(--whisper)] last:border-0">
                  <div>
                    <p className="text-sm text-[var(--ink)]">
                      {topUp.remainingAmount} of {topUp.purchasedAmount} credits remaining
                    </p>
                    <p className="text-xs text-[var(--stone)]">
                      Expires {new Date(topUp.expiryDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                  </div>
                  <span className="text-xs text-[var(--stone)]">${topUp.priceUsd}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent Activity */}
        {transactions.length > 0 && (
          <div className="bg-white rounded-xl border border-[var(--whisper)] p-6">
            <h3 className="text-sm font-medium text-[var(--ink)] mb-4">Recent Activity</h3>
            <div className="space-y-0">
              {transactions.slice(0, 5).map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between py-2.5 border-b border-[var(--whisper)] last:border-0"
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                      tx.amount >= 0 ? 'bg-[var(--success-bg)]' : 'bg-[var(--error-bg)]'
                    }`}>
                      {tx.amount >= 0 ? (
                        <Plus size={14} className="text-[var(--success)]" />
                      ) : (
                        <Minus size={14} className="text-[var(--error)]" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm text-[var(--ink)]">{tx.description}</p>
                      <p className="text-xs text-[var(--stone)]">
                        {new Date(tx.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </p>
                    </div>
                  </div>
                  <span className={`text-sm font-semibold tabular-nums ${
                    tx.amount >= 0 ? 'text-[var(--success)]' : 'text-[var(--error)]'
                  }`}>
                    {tx.amount >= 0 ? '+' : ''}{Number(tx.amount) % 1 === 0 ? Math.round(Number(tx.amount)) : Number(tx.amount).toFixed(1)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Upgrade CTA for free users */}
        {!isPaid && (
          <button
            onClick={() => document.getElementById('compare-plans')?.scrollIntoView({ behavior: 'smooth' })}
            className="w-full flex items-center justify-between p-4 bg-white rounded-xl border border-[var(--whisper)] hover:border-[var(--accent)] transition-colors group"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[var(--accent-dim)] flex items-center justify-center">
                <Coins size={18} className="text-[var(--accent)]" />
              </div>
              <div className="text-left">
                <p className="text-sm font-medium text-[var(--ink)]">Unlock more credits</p>
                <p className="text-xs text-[var(--stone)]">Starter from $19/mo with rollover & top-ups</p>
              </div>
            </div>
            <ChevronRight size={16} className="text-[var(--stone)] group-hover:text-[var(--accent)] transition-colors" />
          </button>
        )}
      </div>

      <TopUpModal isOpen={showTopUpModal} onClose={() => setShowTopUpModal(false)} />
    </div>
  );
}
