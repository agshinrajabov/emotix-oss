'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { useForm } from 'react-hook-form';
import { authApi } from '@/lib/api/auth';
import { useAuthStore } from '@/lib/store/authStore';
import styles from '../auth.module.css';

interface RegisterForm {
  email: string;
  agreeToTerms: boolean;
}

export default function RegisterPage() {
  const router = useRouter();
  const { setAuth } = useAuthStore();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterForm>();

  const [challenge, setChallenge] = useState<{ id: string; seed: string; difficulty: number } | null>(null);
  const [loadTime] = useState(Date.now());

  useState(() => {
    const fetchChallenge = async () => {
      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/auth/register-challenge`);
        const data = await response.json();
        setChallenge(data);
      } catch (err) {
        console.error('Failed to fetch security challenge');
      }
    };
    fetchChallenge();
  });

  const solveChallenge = async (seed: string, difficulty: number) => {
    let nonce = 0;
    const prefix = '0'.repeat(difficulty);

    while (true) {
      const data = new TextEncoder().encode(seed + nonce);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

      if (hashHex.startsWith(prefix)) {
        return { nonce, hashHex };
      }
      nonce++;

      if (nonce > 1000000) return null;
    }
  };

  const onSubmit = async (data: RegisterForm & { phone_alt?: string }) => {
    if (!data.agreeToTerms) {
      setError('Please agree to the Terms and Privacy Policy');
      return;
    }

    setIsLoading(true);
    setError('');
    setSuccess(false);

    try {
      let securityData = {};

      if (challenge) {
        const solution = await solveChallenge(challenge.seed, challenge.difficulty);
        if (solution) {
          securityData = {
            sec_id: challenge.id,
            sec_nonce: solution.nonce.toString(),
            sec_sol: solution.hashHex,
            sec_ts: loadTime.toString(),
          };
        }
      }

      const response = await authApi.register({
        email: data.email,
        agreeToTerms: data.agreeToTerms,
        phone_alt: data.phone_alt || '',
        ...securityData,
      });

      if (response.token && response.user) {
        setAuth(response.user, response.token);
        router.push('/');
      } else {
        setSuccess(true);
        setUserEmail(data.email);
      }
    } catch (err: any) {
      const errorCode = err.response?.data?.code;
      const errorMessage = err.response?.data?.error;

      if (errorCode === 'USER_EXISTS') {
        setError('An account with this email already exists. Please sign in instead.');
      } else {
        setError(errorMessage || 'Failed to register. Please try again.');
      }

      window.location.reload();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      {/* Left Side - Register Form */}
      <div className={styles.formSide}>
        <Link href="/" className={styles.logo} style={{ textDecoration: 'none' }}>
          <Image src="/logo.svg" alt="Emotix Logo" width={28} height={28} />
          <span className={styles.logoText}>Emotix</span>
        </Link>

        <div className={styles.formContainer}>
          <form onSubmit={handleSubmit(onSubmit)} className={styles.form}>
            <div className={styles.formCard}>
              {success ? (
                <div className={styles.successCenter}>
                  <div className={styles.successIconBox}>
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--success)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="2" y="4" width="20" height="16" rx="2" />
                      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                    </svg>
                  </div>
                  <h1 className={styles.successHeading}>Check your inbox</h1>
                  <p className={styles.successSubtext}>
                    We sent a login link to<br />
                    <span className={styles.successEmail}>{userEmail}</span>
                  </p>

                  <div className={styles.infoBox}>
                    <div className={styles.infoBoxContent}>
                      <svg className={styles.infoBoxIcon} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <line x1="12" y1="16" x2="12" y2="12" />
                        <line x1="12" y1="8" x2="12.01" y2="8" />
                      </svg>
                      <p className={styles.infoBoxText}>
                        Click the link in the email to continue. Link expires in 15 minutes. Check your spam folder if you don&apos;t see it.
                      </p>
                    </div>
                  </div>

                  <p className={styles.retryText}>
                    Didn&apos;t receive the email?{' '}
                    <button
                      type="button"
                      className={styles.inlineButton}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSuccess(false);
                        setError('');
                      }}
                    >
                      Try again
                    </button>
                  </p>
                </div>
              ) : (
                <>
                  <div className={styles.headerGroup}>
                    <h1 className={styles.heading}>Create your account</h1>
                    <p className={styles.subtitle}>Research your startup idea with AI agents</p>
                  </div>
                </>
              )}

              {error && !success && (
                <div className={styles.errorAlert}>
                  <p className={styles.errorAlertText}>{error}</p>
                </div>
              )}

              {!success && (
                <div className={styles.fieldStack}>
                  <div className={styles.fieldGroup}>
                    <input
                      type="text"
                      {...register('phone_alt' as any)}
                      className={styles.honeypot}
                      tabIndex={-1}
                      autoComplete="off"
                    />

                    <label htmlFor="email" className={styles.label}>Email</label>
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

                  <div className={styles.checkboxGroup}>
                    <input
                      type="checkbox"
                      id="agreeToTerms"
                      className={styles.checkbox}
                      {...register('agreeToTerms', {
                        required: 'You must agree to continue',
                      })}
                    />
                    <label htmlFor="agreeToTerms" className={styles.checkboxLabel}>
                      I agree to the{' '}
                      <Link href="/terms" target="_blank" rel="noopener noreferrer" className={styles.accentLink}>
                        Terms of Service
                      </Link>{' '}
                      and{' '}
                      <Link href="/privacy" target="_blank" rel="noopener noreferrer" className={styles.accentLink}>
                        Privacy Policy
                      </Link>
                    </label>
                  </div>
                  {errors.agreeToTerms && (
                    <p className={styles.fieldError}>{errors.agreeToTerms.message}</p>
                  )}

                  <button type="submit" disabled={isLoading} className={styles.primaryButton}>
                    {isLoading ? 'Creating account...' : 'Get started free'}
                  </button>

                  <div className={styles.divider}>
                    <div className={styles.dividerLine} />
                    <span className={styles.dividerText}>or continue with</span>
                    <div className={styles.dividerLine} />
                  </div>

                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={() => {
                      window.location.href = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/auth/google`;
                    }}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                    </svg>
                    Google
                  </button>

                  <p className={styles.footerText}>
                    Already have an account?{' '}
                    <Link href="/login" className={styles.link}>Sign in</Link>
                  </p>
                </div>
              )}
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
            <span className={styles.badgeText}>Built for startup founders</span>
          </div>

          <h2 className={styles.showcaseHeading}>
            Validate your idea<br />before you build
          </h2>
          <p className={styles.showcaseText}>
            Describe your startup idea and get instant market research, competitor analysis, and product strategy — powered by AI agents.
          </p>

          <div className={styles.featureList}>
            {[
              {
                icon: (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                  </svg>
                ),
                text: 'Market research in minutes, not weeks',
              },
              {
                icon: (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                ),
                text: 'Competitor analysis on autopilot',
              },
              {
                icon: (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="20" x2="18" y2="10" />
                    <line x1="12" y1="20" x2="12" y2="4" />
                    <line x1="6" y1="20" x2="6" y2="14" />
                  </svg>
                ),
                text: 'From idea to product strategy',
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
