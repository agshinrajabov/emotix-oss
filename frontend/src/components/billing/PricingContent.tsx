'use client';

import { useState, useEffect } from 'react';
import { Check, Sparkles, Users, Building2, Zap, Coins, X } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { createCheckoutSession, getSubscription, type Subscription } from '@/lib/api/billing';
import { toast } from 'sonner';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { TopUpModal } from '@/components/credits/TopUpModal';

interface PlanFeature {
  text: string;
  included: boolean;
}

interface PricingPlan {
  id: 'free' | 'starter' | 'pro';
  name: string;
  description: string;
  icon: typeof Sparkles;
  monthlyPrice: number;
  yearlyPrice: number;
  monthlyCredits: number;
  dailyBonus: number;
  features: PlanFeature[];
  highlighted?: boolean;
  cta: string;
}

const plans: PricingPlan[] = [
  {
    id: 'free',
    name: 'Free',
    description: '14-day free trial with full Pro access',
    icon: Sparkles,
    monthlyPrice: 0,
    yearlyPrice: 0,
    monthlyCredits: 50,
    dailyBonus: 0,
    cta: 'Free Tier',
    features: [
      { text: '14-day free trial (full Pro access)', included: true },
      { text: '5 sessions/month after trial', included: true },
      { text: '50 credits', included: true },
      { text: 'Basic research tools', included: true },
      { text: 'Buy extra credits', included: false },
      { text: 'Credit rollover', included: false },
      { text: 'Priority support', included: false },
    ],
  },
  {
    id: 'starter',
    name: 'Starter',
    description: 'For professionals and creators',
    icon: Zap,
    monthlyPrice: 19,
    yearlyPrice: 190,
    monthlyCredits: 30,
    dailyBonus: 0,
    highlighted: true,
    cta: 'Upgrade to Starter',
    features: [
      { text: '30 research queries/month', included: true },
      { text: '5 projects', included: true },
      { text: 'All research tools', included: true },
      { text: 'Buy top-up credits', included: true },
      { text: '1-month credit rollover', included: true },
      { text: 'Priority email support', included: true },
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    description: 'For power users and teams',
    icon: Users,
    monthlyPrice: 49,
    yearlyPrice: 468,
    monthlyCredits: 0,
    dailyBonus: 0,
    cta: 'Upgrade to Pro',
    features: [
      { text: 'Unlimited research queries', included: true },
      { text: 'Unlimited projects', included: true },
      { text: 'All research tools', included: true },
      { text: 'Buy top-up credits', included: true },
      { text: '1-month credit rollover', included: true },
      { text: 'Priority support', included: true },
    ],
  },
];

export function PricingContent() {
  const [billingPeriod, setBillingPeriod] = useState<'monthly' | 'yearly'>('monthly');
  const [loading, setLoading] = useState<string | null>(null);
  const [showCreditModal, setShowCreditModal] = useState(false);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [loadingSubscription, setLoadingSubscription] = useState(true);
  const { currentWorkspace } = useWorkspaceStore();

  // Fetch current subscription
  useEffect(() => {
    const fetchSubscription = async () => {
      if (!currentWorkspace?.id) {
        setLoadingSubscription(false);
        return;
      }
      
      try {
        const sub = await getSubscription(currentWorkspace.id);
        setSubscription(sub);
      } catch (error) {
        // No subscription found = free tier
        setSubscription(null);
      } finally {
        setLoadingSubscription(false);
      }
    };

    fetchSubscription();
  }, [currentWorkspace?.id]);

  // Get current plan tier
  const currentPlan = subscription?.planTier || 'free';

  const handleUpgrade = async (planId: 'starter' | 'pro') => {
    try {
      setLoading(planId);

      if (!currentWorkspace?.id) {
        toast.error('Please select a workspace first');
        setLoading(null);
        return;
      }

      const { url } = await createCheckoutSession({
        workspaceId: currentWorkspace.id,
        planTier: planId,
        billingPeriod,
      });

      window.location.href = url;
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to start checkout');
      setLoading(null);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: '#f8f8f8',
        overflowY: 'auto',
        padding: '32px',
      }}
    >
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '32px' }}>
        <h1
          style={{
            fontFamily: 'Inter, sans-serif',
            fontSize: '24px',
            fontWeight: 600,
            color: '#0f1013',
            marginBottom: '8px',
          }}
        >
          Plans & Pricing
        </h1>
        <p
          style={{
            fontFamily: 'Inter, sans-serif',
            fontSize: '14px',
            color: '#636466',
            marginBottom: '24px',
          }}
        >
          Choose the perfect plan for your AI research needs
        </p>

        {/* Billing Toggle */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            backgroundColor: '#ffffff',
            padding: '4px',
            borderRadius: '8px',
            border: '1px solid #e7e7e9',
          }}
        >
          <button
            onClick={() => setBillingPeriod('monthly')}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              fontWeight: 500,
              border: 'none',
              cursor: 'pointer',
              transition: 'all 0.2s',
              backgroundColor: billingPeriod === 'monthly' ? '#6172f3' : 'transparent',
              color: billingPeriod === 'monthly' ? '#ffffff' : '#636466',
            }}
          >
            Monthly
          </button>
          <button
            onClick={() => setBillingPeriod('yearly')}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              fontWeight: 500,
              border: 'none',
              cursor: 'pointer',
              transition: 'all 0.2s',
              backgroundColor: billingPeriod === 'yearly' ? '#6172f3' : 'transparent',
              color: billingPeriod === 'yearly' ? '#ffffff' : '#636466',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            Yearly
            <span
              style={{
                fontSize: '11px',
                backgroundColor: billingPeriod === 'yearly' ? 'rgba(255,255,255,0.2)' : '#ffecd8',
                color: billingPeriod === 'yearly' ? '#ffffff' : '#0f1013',
                padding: '2px 6px',
                borderRadius: '4px',
                fontWeight: 500,
              }}
            >
              -20%
            </span>
          </button>
        </div>
      </div>

      {/* Pricing Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '16px',
          marginBottom: '24px',
          maxWidth: '900px',
          margin: '0 auto 24px',
        }}
      >
        {plans.map((plan) => {
          const Icon = plan.icon;
          const price = billingPeriod === 'monthly' ? plan.monthlyPrice : plan.yearlyPrice;
          const monthlyEquivalent =
            billingPeriod === 'yearly' && plan.yearlyPrice > 0
              ? (plan.yearlyPrice / 12).toFixed(0)
              : null;
          const isCurrentPlan = plan.id === currentPlan;

          return (
            <div
              key={plan.id}
              style={{
                position: 'relative',
                backgroundColor: '#ffffff',
                borderRadius: '12px',
                padding: '20px',
                border: plan.highlighted ? '2px solid #6172f3' : '1px solid #e7e7e9',
                transition: 'all 0.2s',
              }}
            >
              {/* Highlighted Badge */}
              {plan.highlighted && (
                <div
                  style={{
                    position: 'absolute',
                    top: '-10px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    backgroundColor: 'var(--accent)',
                    color: '#ffffff',
                    padding: '3px 10px',
                    borderRadius: '4px',
                    fontSize: '11px',
                    fontWeight: 500,
                    fontFamily: 'Inter, sans-serif',
                  }}
                >
                  Popular
                </div>
              )}

              {/* Plan Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '8px',
                    backgroundColor: plan.highlighted ? '#e0eaff' : '#f8f8f8',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Icon
                    style={{
                      width: '18px',
                      height: '18px',
                      color: plan.highlighted ? '#6172f3' : '#636466',
                    }}
                  />
                </div>
                <div>
                  <h3
                    style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: '16px',
                      fontWeight: 600,
                      color: '#0f1013',
                      margin: 0,
                    }}
                  >
                    {plan.name}
                  </h3>
                  <p
                    style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: '12px',
                      color: '#939395',
                      margin: 0,
                    }}
                  >
                    {plan.description}
                  </p>
                </div>
              </div>

              {/* Price */}
              <div style={{ marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                  <span
                    style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: '28px',
                      fontWeight: 700,
                      color: '#0f1013',
                    }}
                  >
                    ${price}
                  </span>
                  {price > 0 && (
                    <span
                      style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '13px',
                        color: '#636466',
                      }}
                    >
                      /{billingPeriod === 'monthly' ? 'mo' : 'yr'}
                    </span>
                  )}
                </div>
                {monthlyEquivalent && (
                  <p
                    style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: '12px',
                      color: '#939395',
                      marginTop: '2px',
                    }}
                  >
                    ${monthlyEquivalent}/month billed annually
                  </p>
                )}
              </div>

              {/* Credits Badge */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 10px',
                  backgroundColor: plan.highlighted ? '#e0eaff' : '#f8f8f8',
                  borderRadius: '6px',
                  marginBottom: '16px',
                }}
              >
                <Coins
                  style={{
                    width: '14px',
                    height: '14px',
                    color: plan.highlighted ? '#6172f3' : '#636466',
                  }}
                />
                <span
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '13px',
                    fontWeight: 600,
                    color: plan.highlighted ? '#6172f3' : '#0f1013',
                  }}
                >
                  {plan.monthlyCredits > 0 ? `${plan.monthlyCredits.toLocaleString()} research queries/month` : plan.id === 'pro' ? 'Unlimited research queries' : 'Free tier'}
                </span>
                {plan.dailyBonus > 0 && (
                  <span
                    style={{
                      marginLeft: 'auto',
                      fontSize: '11px',
                      backgroundColor: 'var(--accent)',
                      color: '#ffffff',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      fontWeight: 500,
                    }}
                  >
                    +{plan.dailyBonus}/day
                  </span>
                )}
              </div>

              {/* CTA Button */}
              <button
                onClick={() => !isCurrentPlan && plan.id !== 'free' && handleUpgrade(plan.id as 'starter' | 'pro')}
                disabled={isCurrentPlan || loading === plan.id || loadingSubscription}
                style={{
                  width: '100%',
                  padding: '10px 16px',
                  borderRadius: '8px',
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '14px',
                  fontWeight: 500,
                  border: plan.highlighted && !isCurrentPlan ? 'none' : '1px solid #e7e7e9',
                  cursor: isCurrentPlan || loadingSubscription ? 'not-allowed' : 'pointer',
                  transition: 'all 0.2s',
                  marginBottom: '16px',
                  backgroundColor: isCurrentPlan 
                    ? '#10b981' // Green for current plan
                    : plan.highlighted 
                      ? '#6172f3' 
                      : '#ffffff',
                  color: isCurrentPlan || plan.highlighted ? '#ffffff' : '#0f1013',
                }}
              >
                {loadingSubscription ? (
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                    <InlineSpinner size="sm" />
                    Loading...
                  </span>
                ) : loading === plan.id ? (
                  'Processing...'
                ) : isCurrentPlan ? (
                  '✓ Current Plan'
                ) : plan.id === 'free' ? (
                  'Free Tier'
                ) : (
                  `Upgrade to ${plan.name}`
                )}
              </button>

              {/* Features */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {plan.features.map((feature, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div
                      style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        backgroundColor: feature.included ? '#e0eaff' : '#f8f8f8',
                      }}
                    >
                      {feature.included ? (
                        <Check
                          style={{
                            width: '10px',
                            height: '10px',
                            color: '#6172f3',
                          }}
                        />
                      ) : (
                        <X
                          style={{
                            width: '10px',
                            height: '10px',
                            color: '#c3c3c4',
                          }}
                        />
                      )}
                    </div>
                    <span
                      style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '13px',
                        color: feature.included ? '#0f1013' : '#939395',
                      }}
                    >
                      {feature.text}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Buy More Credits */}
      <div
        style={{
          maxWidth: '900px',
          margin: '0 auto 16px',
          padding: '16px 20px',
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e7e7e9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '8px',
              backgroundColor: '#e0eaff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Coins style={{ width: '20px', height: '20px', color: '#6172f3' }} />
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
              Need More Credits?
            </h3>
            <p
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '12px',
                color: '#636466',
                margin: 0,
              }}
            >
              Purchase additional credits anytime
            </p>
          </div>
        </div>
        <button
          onClick={() => setShowCreditModal(true)}
          style={{
            padding: '8px 16px',
            backgroundColor: 'var(--accent)',
            color: '#ffffff',
            borderRadius: '8px',
            fontFamily: 'Inter, sans-serif',
            fontSize: '13px',
            fontWeight: 500,
            border: 'none',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
        >
          Buy Credits
        </button>
      </div>

      {/* Enterprise */}
      <div
        style={{
          maxWidth: '900px',
          margin: '0 auto',
          padding: '20px',
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e7e7e9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '8px',
              backgroundColor: '#f8f8f8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Building2 style={{ width: '20px', height: '20px', color: '#636466' }} />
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
              Enterprise
            </h3>
            <p
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '12px',
                color: '#636466',
                margin: 0,
              }}
            >
              10,000+ credits, SSO, dedicated support
            </p>
          </div>
        </div>
        <a
          href="mailto:agshin@emotix.co?subject=Emotix Enterprise Inquiry"
          style={{
            padding: '8px 16px',
            backgroundColor: '#0f1013',
            color: '#ffffff',
            borderRadius: '8px',
            fontFamily: 'Inter, sans-serif',
            fontSize: '13px',
            fontWeight: 500,
            border: 'none',
            cursor: 'pointer',
            transition: 'all 0.2s',
            textDecoration: 'none',
            display: 'inline-block',
          }}
        >
          Contact Sales
        </a>
      </div>

      <TopUpModal isOpen={showCreditModal} onClose={() => setShowCreditModal(false)} />
    </div>
  );
}
