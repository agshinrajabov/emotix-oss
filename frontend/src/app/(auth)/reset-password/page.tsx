'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { useForm } from 'react-hook-form';
import { authApi } from '@/lib/api/auth';
import styles from '../auth.module.css';

interface ResetPasswordForm {
  password: string;
  confirmPassword: string;
}

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ResetPasswordForm>();

  const password = watch('password');

  const [passwordChecks, setPasswordChecks] = useState({
    minLength: false,
    hasUppercase: false,
    hasLowercase: false,
    hasNumber: false,
    hasSpecial: false,
  });

  useEffect(() => {
    if (!token) {
      setError('Invalid or missing reset token');
    }
  }, [token]);

  useEffect(() => {
    if (password) {
      setPasswordChecks({
        minLength: password.length >= 8,
        hasUppercase: /[A-Z]/.test(password),
        hasLowercase: /[a-z]/.test(password),
        hasNumber: /\d/.test(password),
        hasSpecial: /[@$!%*?&#]/.test(password),
      });
    } else {
      setPasswordChecks({
        minLength: false,
        hasUppercase: false,
        hasLowercase: false,
        hasNumber: false,
        hasSpecial: false,
      });
    }
  }, [password]);

  const onSubmit = async (data: ResetPasswordForm) => {
    if (!token) {
      setError('Invalid or missing reset token');
      return;
    }

    setIsLoading(true);
    setError('');
    setSuccess(false);

    try {
      await authApi.resetPassword(token, data.password);
      setSuccess(true);

      setTimeout(() => {
        router.push('/login');
      }, 2000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to reset password');
    } finally {
      setIsLoading(false);
    }
  };

  const PasswordRequirementItem = ({ passed, label }: { passed: boolean; label: string }) => (
    <div className={styles.passwordReqItem}>
      <span className={`${styles.passwordReqIcon} ${passed ? styles.passwordReqIconPassed : styles.passwordReqIconPending}`}>
        {passed ? '\u2713' : '\u25CB'}
      </span>
      <span className={`${styles.passwordReqText} ${passed ? styles.passwordReqTextPassed : styles.passwordReqTextPending}`}>
        {label}
      </span>
    </div>
  );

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
                <h1 className={styles.heading}>Reset password</h1>
                <p className={styles.subtitle}>Enter your new password below</p>
              </div>

              {success && (
                <div className={styles.successAlert}>
                  <p className={styles.successAlertTitle}>Password reset successful</p>
                  <p className={styles.successAlertText}>Redirecting to login...</p>
                </div>
              )}

              {error && (
                <div className={styles.errorAlert}>
                  <p className={styles.errorAlertText}>{error}</p>
                </div>
              )}

              <div className={styles.fieldStack}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="password" className={styles.label}>New Password</label>
                  <div className={styles.inputWrapper}>
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Enter new password"
                      className={`${styles.input} ${styles.inputWithIcon}`}

                      {...register('password', {
                        required: 'Password is required',
                        minLength: {
                          value: 8,
                          message: 'Password must be at least 8 characters',
                        },
                        pattern: {
                          value: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#])[A-Za-z\d@$!%*?&#]{8,}$/,
                          message: 'Password must include uppercase, lowercase, number, and special character',
                        },
                      })}
                    />
                    <button
                      type="button"
                      className={styles.inputToggle}
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                          <line x1="1" y1="1" x2="23" y2="23" />
                        </svg>
                      ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                  </div>
                  {errors.password && (
                    <p className={styles.fieldError}>{errors.password.message}</p>
                  )}
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="confirmPassword" className={styles.label}>Confirm Password</label>
                  <div className={styles.inputWrapper}>
                    <input
                      id="confirmPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      placeholder="Confirm new password"
                      className={`${styles.input} ${styles.inputWithIcon}`}

                      {...register('confirmPassword', {
                        required: 'Please confirm your password',
                        validate: (value) => value === password || 'Passwords do not match',
                      })}
                    />
                    <button
                      type="button"
                      className={styles.inputToggle}
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    >
                      {showConfirmPassword ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                          <line x1="1" y1="1" x2="23" y2="23" />
                        </svg>
                      ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className={styles.fieldError}>{errors.confirmPassword.message}</p>
                  )}
                </div>

                <div className={styles.passwordReqs}>
                  <p className={styles.passwordReqsTitle}>Password requirements:</p>
                  <div className={styles.passwordReqsList}>
                    <PasswordRequirementItem passed={passwordChecks.minLength} label="At least 8 characters" />
                    <PasswordRequirementItem passed={passwordChecks.hasUppercase} label="Contains uppercase letter" />
                    <PasswordRequirementItem passed={passwordChecks.hasLowercase} label="Contains lowercase letter" />
                    <PasswordRequirementItem passed={passwordChecks.hasNumber} label="Contains number" />
                    <PasswordRequirementItem passed={passwordChecks.hasSpecial} label="Contains special character (@$!%*?&#)" />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading || success || !token}
                  className={styles.primaryButton}
                >
                  {isLoading ? 'Resetting...' : success ? 'Password reset' : 'Reset password'}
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
            <span className={styles.badgeText}>Almost there</span>
          </div>

          <h2 className={styles.showcaseHeading}>
            Set a strong<br />password
          </h2>
          <p className={styles.showcaseText}>
            Choose a password that&apos;s unique to your Emotix account. A strong password helps protect your AI team and data.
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
                text: 'End-to-end encryption',
              },
              {
                icon: (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                ),
                text: 'Your data stays yours',
              },
              {
                icon: (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ),
                text: 'Password never stored in plain text',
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

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <ResetPasswordContent />
    </Suspense>
  );
}
