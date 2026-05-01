'use client';

import { Suspense, useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { authApi } from '@/lib/api/auth';
import { useAuthStore } from '@/lib/store/authStore';
import styles from '../../(auth)/auth.module.css';

interface PasswordReqs {
  length: boolean;
  uppercase: boolean;
  lowercase: boolean;
  number: boolean;
  special: boolean;
}

function checkPassword(pw: string): PasswordReqs {
  return {
    length: pw.length >= 8,
    uppercase: /[A-Z]/.test(pw),
    lowercase: /[a-z]/.test(pw),
    number: /[0-9]/.test(pw),
    special: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pw),
  };
}

export default function AcceptInvitationPage() {
  return (
    <Suspense fallback={
      <div className={styles.page}>
        <div className={styles.formSide}>
          <div className={styles.logo}>
            <Image src="/logo.svg" alt="Emotix Logo" width={28} height={28} />
            <span className={styles.logoText}>Emotix</span>
          </div>
          <div className={styles.formContainer}>
            <div className={styles.form}>
              <div className={styles.formCard}>
                <div className={styles.headerGroup}>
                  <h1 className={styles.heading}>Loading...</h1>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    }>
      <AcceptInvitationContent />
    </Suspense>
  );
}

function AcceptInvitationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const { setAuth } = useAuthStore();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [invitation, setInvitation] = useState<{
    id: string;
    email: string;
    companyName: string | null;
    initialCredits: number;
  } | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const reqs = checkPassword(password);
  const allReqsMet = Object.values(reqs).every(Boolean);

  // Validate token on mount
  useEffect(() => {
    if (!token) {
      setError('Missing invitation token');
      setLoading(false);
      return;
    }

    authApi
      .validateInvitation(token)
      .then((data) => {
        setInvitation(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.response?.data?.error || 'Invalid or expired invitation');
        setLoading(false);
      });
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Name is required');
      return;
    }

    if (!allReqsMet) {
      setError('Password does not meet requirements');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setSubmitting(true);
    try {
      const response = await authApi.acceptInvitation({
        token: token!,
        name: name.trim(),
        password,
      });

      setAuth(response.user, response.token);
      router.push(`/invite/verify?invitationId=${response.invitationId}`);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to accept invitation');
    } finally {
      setSubmitting(false);
    }
  };

  // Loading state
  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.formSide}>
          <div className={styles.logo}>
            <Image src="/logo.svg" alt="Emotix Logo" width={28} height={28} />
            <span className={styles.logoText}>Emotix</span>
          </div>
          <div className={styles.formContainer}>
            <div className={styles.form}>
              <div className={styles.formCard}>
                <div className={styles.headerGroup}>
                  <h1 className={styles.heading}>Validating invitation...</h1>
                  <p className={styles.subtitle}>Please wait while we verify your invitation link.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Error state (no valid invitation)
  if (!invitation) {
    return (
      <div className={styles.page}>
        <div className={styles.formSide}>
          <div className={styles.logo}>
            <Image src="/logo.svg" alt="Emotix Logo" width={28} height={28} />
            <span className={styles.logoText}>Emotix</span>
          </div>
          <div className={styles.formContainer}>
            <div className={styles.form}>
              <div className={styles.formCard}>
                <div className={styles.headerGroup}>
                  <h1 className={styles.heading}>Invalid Invitation</h1>
                  <p className={styles.subtitle}>{error || 'This invitation link is invalid or has expired.'}</p>
                </div>
                <p className={styles.footerText}>
                  Already have an account?{' '}
                  <Link href="/login" className={styles.link}>Sign in</Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.formSide}>
        <div className={styles.logo}>
          <Image src="/logo.svg" alt="Emotix Logo" width={28} height={28} />
          <span className={styles.logoText}>Emotix</span>
        </div>

        <div className={styles.formContainer}>
          <form onSubmit={handleSubmit} className={styles.form}>
            <div className={styles.formCard}>
              <div className={styles.headerGroup}>
                <h1 className={styles.heading}>Accept your invitation</h1>
                <p className={styles.subtitle}>
                  Set up your account to get started
                  {invitation.companyName ? ` with ${invitation.companyName}` : ''}.
                </p>
              </div>

              {/* Invitation info */}
              <div className={styles.infoBox}>
                <div className={styles.infoBoxContent}>
                  <svg className={styles.infoBoxIcon} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                  </svg>
                  <p className={styles.infoBoxText}>
                    Signing up as <strong style={{ color: 'var(--ink)' }}>{invitation.email}</strong> with{' '}
                    <strong style={{ color: 'var(--ink)' }}>{invitation.initialCredits.toLocaleString()} credits</strong>.
                  </p>
                </div>
              </div>

              {error && (
                <div className={styles.errorAlert}>
                  <p className={styles.errorAlertText}>{error}</p>
                </div>
              )}

              <div className={styles.fieldStack}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="name" className={styles.label}>Full Name</label>
                  <input
                    id="name"
                    type="text"
                    placeholder="John Doe"
                    className={styles.input}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="password" className={styles.label}>Password</label>
                  <div className={styles.inputWrapper}>
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Create a strong password"
                      className={`${styles.input} ${styles.inputWithIcon}`}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className={styles.inputToggle}
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                          <line x1="1" y1="1" x2="23" y2="23" />
                        </svg>
                      ) : (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                {/* Password requirements */}
                {password.length > 0 && (
                  <div className={styles.passwordReqs}>
                    <p className={styles.passwordReqsTitle}>Password requirements</p>
                    <div className={styles.passwordReqsList}>
                      {[
                        { met: reqs.length, label: 'At least 8 characters' },
                        { met: reqs.uppercase, label: 'One uppercase letter' },
                        { met: reqs.lowercase, label: 'One lowercase letter' },
                        { met: reqs.number, label: 'One number' },
                        { met: reqs.special, label: 'One special character' },
                      ].map((req) => (
                        <div key={req.label} className={styles.passwordReqItem}>
                          <span className={`${styles.passwordReqIcon} ${req.met ? styles.passwordReqIconPassed : styles.passwordReqIconPending}`}>
                            {req.met ? '\u2713' : '\u2022'}
                          </span>
                          <span className={`${styles.passwordReqText} ${req.met ? styles.passwordReqTextPassed : styles.passwordReqTextPending}`}>
                            {req.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className={styles.fieldGroup}>
                  <label htmlFor="confirmPassword" className={styles.label}>Confirm Password</label>
                  <input
                    id="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Confirm your password"
                    className={styles.input}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                  {confirmPassword && password !== confirmPassword && (
                    <p className={styles.fieldError}>Passwords do not match</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || !allReqsMet || password !== confirmPassword || !name.trim()}
                  className={styles.primaryButton}
                >
                  {submitting ? 'Creating account...' : 'Create Account'}
                </button>
              </div>

              <p className={styles.footerText}>
                Already have an account?{' '}
                <Link href="/login" className={styles.link}>Sign in</Link>
              </p>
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
            <span className={styles.badgeText}>You&apos;re invited!</span>
          </div>

          <h2 className={styles.showcaseHeading}>
            Welcome to<br />Emotix
          </h2>
          <p className={styles.showcaseText}>
            Your AI-powered design and research workspace.
            Create custom AI agents that collaborate in real-time
            to deliver professional insights automatically.
          </p>

          <div className={styles.featureList}>
            {[
              { text: `${invitation.initialCredits.toLocaleString()} credits to get started` },
              { text: 'AI agents ready in minutes' },
              { text: 'Professional research & analysis' },
            ].map((feature, i) => (
              <div key={i} className={styles.featureItem}>
                <div className={styles.featureIcon}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </div>
                <span className={styles.featureText}>{feature.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
