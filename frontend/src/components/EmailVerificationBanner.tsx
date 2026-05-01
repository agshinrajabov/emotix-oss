'use client';

import { useState } from 'react';
import { X, Mail, AlertCircle } from 'lucide-react';
import { authApi } from '@/lib/api/auth';
import { useAuthStore } from '@/lib/store/authStore';

export function EmailVerificationBanner() {
  const { user } = useAuthStore();
  const [isVisible, setIsVisible] = useState(() => {
    // Check if banner was dismissed in this session
    if (typeof window !== 'undefined') {
      return !sessionStorage.getItem('emailVerificationBannerDismissed');
    }
    return true;
  });
  const [isResending, setIsResending] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<'success' | 'error'>('success');

  // Only show banner if user is not verified and banner hasn't been dismissed
  if (!user || user.emailVerified || !isVisible) {
    return null;
  }

  const handleResend = async () => {
    if (!user?.email) return;

    setIsResending(true);
    setMessage('');

    try {
      const response = await authApi.resendVerification(user.email);
      setMessage(response.message || 'Verification email sent!');
      setMessageType('success');
    } catch (error: any) {
      setMessage(error.response?.data?.error || 'Failed to send email. Please try again.');
      setMessageType('error');
    } finally {
      setIsResending(false);
    }
  };

  const handleDismiss = () => {
    setIsVisible(false);
    // Store dismissal in session storage (not persistent across browser sessions)
    sessionStorage.setItem('emailVerificationBannerDismissed', 'true');
  };

  return (
    <div
      style={{
        width: '100%',
        backgroundColor: '#FEF3C7',
        borderBottom: '1px solid #FCD34D',
        boxShadow: '0px 1px 3px rgba(0, 0, 0, 0.1)',
      }}
    >
      <div
        style={{
          maxWidth: '1400px',
          margin: '0 auto',
          padding: '12px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
        }}
      >
        {/* Left side - Icon + Message */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              backgroundColor: '#FBBF24',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <AlertCircle size={18} color="#78350F" />
          </div>

          <div style={{ flex: 1 }}>
            <p
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '14px',
                fontWeight: 500,
                lineHeight: '20px',
                color: '#78350F',
                margin: 0,
              }}
            >
              Please verify your email address
            </p>
            <p
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '13px',
                fontWeight: 400,
                lineHeight: '18px',
                color: '#92400E',
                margin: '2px 0 0 0',
              }}
            >
              Check your inbox for the verification link or request a new one below.
            </p>
            {message && (
              <p
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '13px',
                  fontWeight: 500,
                  lineHeight: '18px',
                  color: messageType === 'success' ? '#15803D' : '#DC2626',
                  margin: '4px 0 0 0',
                }}
              >
                {message}
              </p>
            )}
          </div>
        </div>

        {/* Right side - Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            onClick={handleResend}
            disabled={isResending}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              backgroundColor: '#FBBF24',
              color: '#78350F',
              border: 'none',
              borderRadius: '6px',
              fontFamily: 'Inter, sans-serif',
              fontSize: '14px',
              fontWeight: 500,
              cursor: isResending ? 'not-allowed' : 'pointer',
              opacity: isResending ? 0.6 : 1,
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              if (!isResending) {
                e.currentTarget.style.backgroundColor = '#F59E0B';
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#FBBF24';
            }}
          >
            <Mail size={16} />
            {isResending ? 'Sending...' : 'Resend Email'}
          </button>

          <button
            onClick={handleDismiss}
            style={{
              width: '28px',
              height: '28px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'transparent',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              transition: 'background-color 0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#FDE68A';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <X size={18} color="#78350F" />
          </button>
        </div>
      </div>
    </div>
  );
}

