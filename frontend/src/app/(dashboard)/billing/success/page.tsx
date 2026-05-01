'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle, ArrowRight, Sparkles } from 'lucide-react';
import { PageLoader } from '@/components/loading';
import { toast } from 'sonner';

function BillingSuccessContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [verifying, setVerifying] = useState(true);

  useEffect(() => {
    const sessionId = searchParams.get('session_id');
    
    if (!sessionId) {
      toast.error('Invalid session');
      router.push('/billing');
      return;
    }

    // Simulate verification delay (webhook will handle actual activation)
    const timer = setTimeout(() => {
      setVerifying(false);
      toast.success('Payment successful! Your subscription is now active.');
    }, 2000);

    return () => clearTimeout(timer);
  }, [searchParams, router]);

  const handleContinue = () => {
    router.push('/billing');
  };

  if (verifying) {
    return <PageLoader />;
  }

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '80vh',
      padding: '24px',
    }}>
      {/* Success Icon with Animation */}
      <div style={{
        width: '96px',
        height: '96px',
        borderRadius: '50%',
        background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: '24px',
        boxShadow: '0 20px 25px -5px rgba(16, 185, 129, 0.2)',
        animation: 'successPulse 0.6s ease-in-out',
      }}>
        <CheckCircle style={{ width: '56px', height: '56px', color: 'white' }} />
      </div>

      {/* Success Message */}
      <div style={{ textAlign: 'center', maxWidth: '560px', marginBottom: '32px' }}>
        <h1 style={{ 
          fontSize: '32px', 
          fontWeight: 700, 
          color: '#101828',
          marginBottom: '12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
        }}>
          Payment Successful! 
          <Sparkles style={{ width: '28px', height: '28px', color: '#f59e0b' }} />
        </h1>
        
        <p style={{ 
          fontSize: '16px', 
          color: '#667085', 
          lineHeight: '1.6',
          marginBottom: '8px',
        }}>
          Welcome to your upgraded plan! Your workspace now has access to all premium features.
        </p>

        <p style={{ 
          fontSize: '14px', 
          color: '#6172f3',
          fontWeight: 500,
        }}>
          🎉 Your team is ready to do amazing work!
        </p>
      </div>

      {/* Benefits Card */}
      <div style={{
        background: '#f9fafb',
        border: '1px solid #e5e7eb',
        borderRadius: '12px',
        padding: '24px',
        maxWidth: '480px',
        width: '100%',
        marginBottom: '32px',
      }}>
        <h3 style={{ 
          fontSize: '16px', 
          fontWeight: 600, 
          color: '#101828',
          marginBottom: '16px',
        }}>
          What's unlocked:
        </h3>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {[
            'Unlimited AI agents and projects',
            'Advanced research tools & analytics',
            'Priority support',
            'Custom integrations',
          ].map((benefit, index) => (
            <div 
              key={index}
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '12px',
              }}
            >
              <CheckCircle style={{ 
                width: '20px', 
                height: '20px', 
                color: '#10b981',
                flexShrink: 0,
              }} />
              <span style={{ fontSize: '14px', color: '#374151' }}>
                {benefit}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Action Buttons */}
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
        <button
          onClick={handleContinue}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '12px 24px',
            background: 'linear-gradient(135deg, #6172f3 0%, #4f46e5 100%)',
            color: 'white',
            border: 'none',
            borderRadius: '8px',
            fontSize: '14px',
            fontWeight: 600,
            cursor: 'pointer',
            boxShadow: '0 4px 6px -1px rgba(97, 114, 243, 0.2)',
            transition: 'all 0.2s',
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.transform = 'translateY(-2px)';
            e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(97, 114, 243, 0.3)';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(97, 114, 243, 0.2)';
          }}
        >
          Go to Billing Dashboard
          <ArrowRight style={{ width: '16px', height: '16px' }} />
        </button>

        <button
          onClick={() => router.push('/dashboard')}
          style={{
            padding: '12px 24px',
            background: 'white',
            color: '#374151',
            border: '1px solid #d1d5db',
            borderRadius: '8px',
            fontSize: '14px',
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.background = '#f9fafb';
            e.currentTarget.style.borderColor = '#9ca3af';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.background = 'white';
            e.currentTarget.style.borderColor = '#d1d5db';
          }}
        >
          Back to Dashboard
        </button>
      </div>

      {/* Additional Info */}
      <p style={{ 
        fontSize: '12px', 
        color: '#9ca3af',
        textAlign: 'center',
        marginTop: '32px',
        maxWidth: '480px',
      }}>
        You'll receive a confirmation email shortly. If you have any questions, 
        feel free to reach out to our support team.
      </p>

      <style jsx>{`
        @keyframes successPulse {
          0% {
            transform: scale(0.8);
            opacity: 0;
          }
          50% {
            transform: scale(1.1);
          }
          100% {
            transform: scale(1);
            opacity: 1;
          }
        }
      `}</style>
    </div>
  );
}

export default function BillingSuccessPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <BillingSuccessContent />
    </Suspense>
  );
}

