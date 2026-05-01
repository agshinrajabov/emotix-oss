'use client';

import { Suspense, useState, useRef, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { authApi } from '@/lib/api/auth';
import styles from '../../(auth)/auth.module.css';

export default function VerifyInvitationPage() {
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
      <VerifyInvitationContent />
    </Suspense>
  );
}

function VerifyInvitationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const invitationId = searchParams.get('invitationId');

  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Auto-focus first input
  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  // Cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  // Redirect after success
  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => router.push('/dashboard'), 2000);
    return () => clearTimeout(timer);
  }, [success, router]);

  const handleChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return; // Only digits

    const newCode = [...code];
    newCode[index] = value.slice(-1); // Only last digit
    setCode(newCode);
    setError('');

    // Auto-advance to next input
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    // Auto-submit when all 6 digits entered
    const fullCode = newCode.join('');
    if (fullCode.length === 6) {
      submitCode(fullCode);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pastedData.length === 0) return;

    const newCode = [...code];
    for (let i = 0; i < pastedData.length && i < 6; i++) {
      newCode[i] = pastedData[i];
    }
    setCode(newCode);
    setError('');

    // Focus last filled input or the one after
    const nextIndex = Math.min(pastedData.length, 5);
    inputRefs.current[nextIndex]?.focus();

    // Auto-submit if 6 digits pasted
    if (pastedData.length === 6) {
      submitCode(pastedData);
    }
  };

  const submitCode = async (codeStr: string) => {
    if (!invitationId || submitting) return;

    setSubmitting(true);
    setError('');
    try {
      await authApi.verifyInvitationCode({ invitationId, code: codeStr });
      setSuccess(true);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Verification failed');
      // Clear code on error
      setCode(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!invitationId || resendCooldown > 0) return;

    try {
      await authApi.resendInvitationCode(invitationId);
      setResendCooldown(60);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to resend code');
    }
  };

  if (!invitationId) {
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
                  <h1 className={styles.heading}>Invalid Request</h1>
                  <p className={styles.subtitle}>Missing verification context. Please use the link from your invitation email.</p>
                </div>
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
          <div className={styles.form}>
            <div className={styles.formCard}>
              {success ? (
                <div className={styles.successCenter}>
                  <div className={styles.successIconBox}>
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--success)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                  <h1 className={styles.successHeading}>Email verified!</h1>
                  <p className={styles.successSubtext}>
                    Your account is all set. Redirecting to your dashboard...
                  </p>
                </div>
              ) : (
                <>
                  <div className={styles.headerGroup}>
                    <h1 className={styles.heading}>Verify your email</h1>
                    <p className={styles.subtitle}>
                      We sent a 6-digit verification code to your email. Enter it below to complete your account setup.
                    </p>
                  </div>

                  {error && (
                    <div className={styles.errorAlert}>
                      <p className={styles.errorAlertText}>{error}</p>
                    </div>
                  )}

                  {/* Code input grid */}
                  <div style={{
                    display: 'flex',
                    justifyContent: 'center',
                    gap: 'var(--space-3)',
                    marginBottom: 'var(--space-8)',
                  }}>
                    {code.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => { inputRefs.current[index] = el; }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleChange(index, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(index, e)}
                        onPaste={index === 0 ? handlePaste : undefined}
                        disabled={submitting}
                        style={{
                          width: '52px',
                          height: '60px',
                          textAlign: 'center',
                          fontSize: 'var(--text-2xl)',
                          fontWeight: 'var(--font-bold)',
                          color: 'var(--ink)',
                          background: 'var(--paper)',
                          border: `2px solid ${digit ? 'var(--accent)' : 'var(--whisper)'}`,
                          borderRadius: 'var(--radius-lg)',
                          outline: 'none',
                          transition: 'border-color 0.15s ease',
                          caretColor: 'var(--accent)',
                        }}
                        onFocus={(e) => {
                          e.target.style.borderColor = 'var(--accent)';
                          e.target.style.boxShadow = '0 0 0 3px var(--accent-dim)';
                        }}
                        onBlur={(e) => {
                          e.target.style.borderColor = digit ? 'var(--accent)' : 'var(--whisper)';
                          e.target.style.boxShadow = 'none';
                        }}
                      />
                    ))}
                  </div>

                  {submitting && (
                    <p style={{ textAlign: 'center', color: 'var(--stone)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-6)' }}>
                      Verifying...
                    </p>
                  )}

                  <div className={styles.infoBox}>
                    <div className={styles.infoBoxContent}>
                      <svg className={styles.infoBoxIcon} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <line x1="12" y1="16" x2="12" y2="12" />
                        <line x1="12" y1="8" x2="12.01" y2="8" />
                      </svg>
                      <p className={styles.infoBoxText}>
                        The code expires in 10 minutes. Check your spam folder if you don&apos;t see the email.
                      </p>
                    </div>
                  </div>

                  <p className={styles.retryText} style={{ textAlign: 'center' }}>
                    Didn&apos;t receive the code?{' '}
                    <button
                      type="button"
                      className={styles.inlineButton}
                      onClick={handleResend}
                      disabled={resendCooldown > 0}
                      style={resendCooldown > 0 ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                    >
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
                    </button>
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
