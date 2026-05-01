'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle, XCircle } from 'lucide-react';
import { PageLoader, InlineSpinner } from '@/components/loading';
import { authApi } from '@/lib/api/auth';
import { useAuthStore } from '@/lib/store/authStore';

function VerifyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, updateUser } = useAuthStore();
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [message, setMessage] = useState('Verifying your email...');
  const [countdown, setCountdown] = useState(5);

  useEffect(() => {
    const token = searchParams.get('token');

    if (!token) {
      setStatus('error');
      setMessage('Invalid verification link. No token provided.');
      return;
    }

    verifyEmail(token);
  }, [searchParams]);

  useEffect(() => {
    if (status === 'success' && countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }

    if (status === 'success' && countdown === 0) {
      router.push('/dashboard');
      return;
    }
    
    return undefined;
  }, [status, countdown, router]);

  const verifyEmail = async (token: string) => {
    try {
      const response = await authApi.verifyEmail(token);
      
      // Update user in auth store
      if (user) {
        updateUser({ ...user, emailVerified: true });
      }

      setStatus('success');
      setMessage(response.message || 'Email verified successfully!');
    } catch (error: any) {
      setStatus('error');
      setMessage(
        error.response?.data?.error ||
        'Failed to verify email. The link may be invalid or expired.'
      );
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f8f8f8',
        padding: '24px',
      }}
    >
      <div
        style={{
          maxWidth: '500px',
          width: '100%',
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          border: '1px solid #e7e7e9',
          boxShadow: '0px 4px 12px rgba(0, 0, 0, 0.05)',
          padding: '48px',
          textAlign: 'center',
        }}
      >
        {/* Status Icon */}
        <div
          style={{
            width: '80px',
            height: '80px',
            margin: '0 auto 24px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor:
              status === 'verifying'
                ? '#E0EAFF'
                : status === 'success'
                ? '#D1FAE5'
                : '#FEE2E2',
          }}
        >
          {status === 'verifying' && (
            <InlineSpinner size="md" />
          )}
          {status === 'success' && <CheckCircle size={40} color="#10B981" />}
          {status === 'error' && <XCircle size={40} color="#DC2626" />}
        </div>

        {/* Logo */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            marginBottom: '24px',
          }}
        >
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #6172f3 0%, #3538cd 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: '16px',
              fontWeight: 600,
              fontFamily: 'Inter, sans-serif',
            }}
          >
            E
          </div>
          <span
            style={{
              fontFamily: 'Inter, sans-serif',
              fontSize: '20px',
              fontWeight: 600,
              color: '#0f1013',
            }}
          >
            Emotix
          </span>
        </div>

        {/* Title */}
        <h1
          style={{
            fontFamily: 'Inter, sans-serif',
            fontSize: '28px',
            fontWeight: 600,
            lineHeight: '36px',
            color: '#0f1013',
            margin: '0 0 12px 0',
          }}
        >
          {status === 'verifying' && 'Verifying Email'}
          {status === 'success' && 'Email Verified!'}
          {status === 'error' && 'Verification Failed'}
        </h1>

        {/* Message */}
        <p
          style={{
            fontFamily: 'Inter, sans-serif',
            fontSize: '16px',
            fontWeight: 400,
            lineHeight: '24px',
            color: '#636466',
            margin: '0 0 32px 0',
          }}
        >
          {message}
        </p>

        {/* Success: Countdown */}
        {status === 'success' && (
          <div
            style={{
              padding: '16px',
              backgroundColor: '#D1FAE5',
              borderRadius: '8px',
              marginBottom: '24px',
            }}
          >
            <p
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '14px',
                fontWeight: 500,
                color: '#065F46',
                margin: 0,
              }}
            >
              Redirecting to dashboard in {countdown} seconds...
            </p>
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {status === 'success' && (
            <Link
              href="/dashboard"
              style={{
                display: 'inline-block',
                width: '100%',
                padding: '12px 24px',
                backgroundColor: 'var(--accent)',
                color: '#ffffff',
                textDecoration: 'none',
                borderRadius: '8px',
                fontFamily: 'Inter, sans-serif',
                fontSize: '16px',
                fontWeight: 500,
                transition: 'background-color 0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#4c5fd5';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#6172f3';
              }}
            >
              Go to Dashboard
            </Link>
          )}

          {status === 'error' && (
            <>
              <Link
                href="/register"
                style={{
                  display: 'inline-block',
                  width: '100%',
                  padding: '12px 24px',
                  backgroundColor: 'var(--accent)',
                  color: '#ffffff',
                  textDecoration: 'none',
                  borderRadius: '8px',
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '16px',
                  fontWeight: 500,
                  transition: 'background-color 0.2s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#4c5fd5';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#6172f3';
                }}
              >
                Try Again
              </Link>

              <Link
                href="/login"
                style={{
                  display: 'inline-block',
                  width: '100%',
                  padding: '12px 24px',
                  backgroundColor: 'transparent',
                  color: '#6172f3',
                  textDecoration: 'none',
                  border: '1px solid #6172f3',
                  borderRadius: '8px',
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '16px',
                  fontWeight: 500,
                  transition: 'all 0.2s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#f0f3ff';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }}
              >
                Back to Login
              </Link>
            </>
          )}
        </div>

        {/* Help Text */}
        {status === 'error' && (
          <p
            style={{
              fontFamily: 'Inter, sans-serif',
              fontSize: '14px',
              fontWeight: 400,
              lineHeight: '20px',
              color: '#939395',
              margin: '24px 0 0 0',
            }}
          >
            Need help?{' '}
            <a
              href="mailto:support@emotix.com"
              style={{
                color: '#6172f3',
                textDecoration: 'none',
              }}
            >
              Contact Support
            </a>
          </p>
        )}
      </div>

      <style jsx>{`
        @keyframes spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
      `}</style>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <VerifyContent />
    </Suspense>
  );
}

