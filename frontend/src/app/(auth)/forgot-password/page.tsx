'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useForm } from 'react-hook-form';
import { authApi } from '@/lib/api/auth';
import styles from '../auth.module.css';

interface ForgotPasswordForm {
  email: string;
}

export default function ForgotPasswordPage() {
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordForm>();

  const onSubmit = async (data: ForgotPasswordForm) => {
    setIsLoading(true);
    setError('');
    setSuccess(false);

    try {
      await authApi.forgotPassword(data.email);
      setSuccess(true);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to send reset email');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      {/* Left Side - Form */}
      <div className={styles.formSide}>
        <div className={styles.logo}>
          <Image src="/logo.svg" alt="Emotix Logo" width={28} height={28} />
          <span className={styles.logoText}>Emotix</span>
        </div>

        <div className={styles.formContainer}>
          <form onSubmit={handleSubmit(onSubmit)} className={styles.form}>
            <div className={styles.formCard}>
              <div className={styles.headerGroup}>
                <h1 className={styles.heading}>Forgot password</h1>
                <p className={styles.subtitle}>Enter your email and we&apos;ll send you a reset link</p>
              </div>

              {success && (
                <div className={styles.successAlert}>
                  <p className={styles.successAlertTitle}>Email sent</p>
                  <p className={styles.successAlertText}>
                    Check your inbox for password reset instructions. The link expires in 1 hour.
                  </p>
                </div>
              )}

              {error && (
                <div className={styles.errorAlert}>
                  <p className={styles.errorAlertText}>{error}</p>
                </div>
              )}

              <div className={styles.fieldStack}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="email" className={styles.label}>Email address</label>
                  <input
                    id="email"
                    type="email"
                    placeholder="you@company.com"
                    className={styles.input}
                    {...register('email', {
                      required: 'Email is required',
                      pattern: {
                        value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                        message: 'Invalid email address',
                      },
                    })}
                  />
                  {errors.email && (
                    <p className={styles.fieldError}>{errors.email.message}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isLoading || success}
                  className={styles.primaryButton}
                >
                  {isLoading ? 'Sending...' : success ? 'Email sent' : 'Send reset link'}
                </button>

                <p className={styles.footerText}>
                  Remember your password?{' '}
                  <Link href="/login" className={styles.link}>Back to login</Link>
                </p>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Right Side - Showcase */}
      <div className={styles.showcaseSide}>
        <div className={styles.showcaseGlow} />
        <div className={styles.showcaseContent}>
          <div className={styles.badge}>
            <div className={styles.badgeDot} />
            <span className={styles.badgeText}>Secure & reliable</span>
          </div>

          <h2 className={styles.showcaseHeading}>
            We&apos;ve got<br />your back
          </h2>
          <p className={styles.showcaseText}>
            Your security is our priority. Reset your password quickly and get back to building with your AI team.
          </p>

          <div className={styles.featureList}>
            {[
              {
                icon: (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                ),
                text: 'Enterprise-grade encryption',
              },
              {
                icon: (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                ),
                text: 'SOC 2 compliant infrastructure',
              },
              {
                icon: (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ),
                text: 'Reset link expires in 1 hour',
              },
            ].map((feature, i) => (
              <div key={i} className={styles.featureItem}>
                <div className={styles.featureIcon}>{feature.icon}</div>
                <span className={styles.featureText}>{feature.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
