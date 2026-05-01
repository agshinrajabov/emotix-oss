'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useState } from 'react';
import styles from '@/styles/startups.module.css';

// ============================================================
// Types
// ============================================================

type FormStep = 1 | 2 | 3;
type SubmitStatus = 'idle' | 'loading' | 'success' | 'duplicate' | 'error';

interface FormData {
  founderName: string;
  email: string;
  startupName: string;
  websiteUrl: string;
  stage: string;
  industry: string;
  teamSize: string;
  description: string;
  challenge: string;
  referralSource: string;
  _honey: string;
}

interface ValidationErrors {
  [key: string]: string;
}

// ============================================================
// Dropdown Options
// ============================================================

const STAGE_OPTIONS = [
  { value: 'idea', label: 'Idea / Pre-MVP' },
  { value: 'pre_seed', label: 'Pre-Seed' },
  { value: 'seed', label: 'Seed' },
  { value: 'series_a', label: 'Series A' },
];

const INDUSTRY_OPTIONS = [
  { value: 'saas', label: 'SaaS' },
  { value: 'fintech', label: 'Fintech' },
  { value: 'healthtech', label: 'Healthtech' },
  { value: 'edtech', label: 'Edtech' },
  { value: 'ecommerce', label: 'E-commerce' },
  { value: 'developer_tools', label: 'Developer Tools' },
  { value: 'ai_ml', label: 'AI / ML' },
  { value: 'consumer', label: 'Consumer' },
  { value: 'media_content', label: 'Media & Content' },
  { value: 'climate', label: 'Climate / Sustainability' },
  { value: 'logistics', label: 'Logistics' },
  { value: 'other', label: 'Other' },
];

const TEAM_SIZE_OPTIONS = [
  { value: '1_2', label: '1–2 people' },
  { value: '3_5', label: '3–5 people' },
  { value: '6_10', label: '6–10 people' },
  { value: '10_plus', label: '10+ people' },
];

const REFERRAL_OPTIONS = [
  { value: 'google', label: 'Google' },
  { value: 'twitter_x', label: 'Twitter / X' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'friend', label: 'Friend or colleague' },
  { value: 'producthunt', label: 'Product Hunt' },
  { value: 'newsletter', label: 'Newsletter' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'other', label: 'Other' },
];

// ============================================================
// Step labels for the progress indicator
// ============================================================

const STEP_LABELS: Record<FormStep, string> = {
  1: 'Identity',
  2: 'Startup Info',
  3: 'Tell Us More',
};

// ============================================================
// Word count helper
// ============================================================

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

// ============================================================
// Validation per step
// ============================================================

function validateStep(step: FormStep, data: FormData): ValidationErrors {
  const errors: ValidationErrors = {};

  if (step === 1) {
    if (!data.founderName || data.founderName.trim().length < 2) {
      errors.founderName = 'Please enter your full name (at least 2 characters).';
    }
    if (!data.email || !data.email.includes('@')) {
      errors.email = 'Please enter a valid email address.';
    }
  }

  if (step === 2) {
    if (!data.startupName || data.startupName.trim().length < 2) {
      errors.startupName = 'Please enter your startup name (at least 2 characters).';
    }
    if (!data.stage) {
      errors.stage = 'Please select your current stage.';
    }
    if (!data.industry) {
      errors.industry = 'Please select your industry.';
    }
    if (!data.teamSize) {
      errors.teamSize = 'Please select your team size.';
    }
  }

  if (step === 3) {
    const descWords = countWords(data.description);
    if (descWords < 10) {
      errors.description = `Please write at least 10 words (currently ${descWords}).`;
    }
    const challengeWords = countWords(data.challenge);
    if (challengeWords < 10) {
      errors.challenge = `Please write at least 10 words (currently ${challengeWords}).`;
    }
    if (!data.referralSource) {
      errors.referralSource = 'Please let us know how you heard about us.';
    }
  }

  return errors;
}

// ============================================================
// Sub-components
// ============================================================

interface ProgressProps {
  currentStep: FormStep;
}

function ProgressIndicator({ currentStep }: ProgressProps) {
  const steps: FormStep[] = [1, 2, 3];

  return (
    <div className={styles.progress} role="list" aria-label="Form progress">
      {steps.map((step, index) => {
        const isDone = step < currentStep;
        const isActive = step === currentStep;

        return (
          <div key={step} className={styles.progressStep} role="listitem">
            <div
              className={[
                styles.progressDot,
                isActive ? styles.progressDotActive : '',
                isDone ? styles.progressDotDone : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-current={isActive ? 'step' : undefined}
            >
              {isDone ? (
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path
                    d="M2.5 7L5.5 10L11.5 4"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : (
                step
              )}
            </div>
            <span
              className={[styles.progressLabel, isActive ? styles.progressLabelActive : '']
                .filter(Boolean)
                .join(' ')}
            >
              {STEP_LABELS[step]}
            </span>
            {index < steps.length - 1 && (
              <div
                className={[
                  styles.progressConnector,
                  isDone ? styles.progressConnectorDone : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-hidden="true"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

interface FieldProps {
  id: string;
  label: string;
  error?: string;
  optional?: boolean;
  hint?: string;
  children: React.ReactNode;
}

function FormField({ id, label, error, optional, hint, children }: FieldProps) {
  return (
    <div className={styles.formGroup}>
      <label htmlFor={id} className={styles.label}>
        {label}
        {optional && <span className={styles.labelOptional}>(optional)</span>}
      </label>
      {children}
      {hint && !error && <p className={styles.hint}>{hint}</p>}
      {error && (
        <p className={styles.hint} style={{ color: '#dc2626' }} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

interface SelectFieldProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  placeholder?: string;
  options: { value: string; label: string }[];
}

function SelectField({ placeholder, options, ...props }: SelectFieldProps) {
  return (
    <div className={styles.selectWrapper}>
      <select className={styles.select} {...props}>
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

// ============================================================
// Main Page Component
// ============================================================

const INITIAL_FORM_DATA: FormData = {
  founderName: '',
  email: '',
  startupName: '',
  websiteUrl: '',
  stage: '',
  industry: '',
  teamSize: '',
  description: '',
  challenge: '',
  referralSource: '',
  _honey: '',
};

export default function StartupsPage() {
  const [step, setStep] = useState<FormStep>(1);
  const [formData, setFormData] = useState<FormData>(INITIAL_FORM_DATA);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [status, setStatus] = useState<SubmitStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');

  // --------------------------------------------------------
  // Field change handler
  // --------------------------------------------------------

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    // Clear individual field error on change
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  }

  // --------------------------------------------------------
  // Step navigation
  // --------------------------------------------------------

  function handleNext() {
    const stepErrors = validateStep(step, formData);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    setErrors({});
    setStep((prev) => (prev < 3 ? ((prev + 1) as FormStep) : prev));
  }

  function handleBack() {
    setErrors({});
    setStatus('idle');
    setErrorMessage('');
    setStep((prev) => (prev > 1 ? ((prev - 1) as FormStep) : prev));
  }

  // --------------------------------------------------------
  // Submit
  // --------------------------------------------------------

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    // Bot protection: abort if honeypot is filled
    if (formData._honey) {
      return;
    }

    const stepErrors = validateStep(3, formData);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }

    setStatus('loading');
    setErrorMessage('');

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'https://api.emotix.co';
      const res = await fetch(`${apiUrl}/api/startup-applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          founderName: formData.founderName.trim(),
          email: formData.email.trim().toLowerCase(),
          startupName: formData.startupName.trim(),
          websiteUrl: formData.websiteUrl.trim() || undefined,
          stage: formData.stage,
          industry: formData.industry,
          teamSize: formData.teamSize,
          description: formData.description.trim(),
          challenge: formData.challenge.trim(),
          referralSource: formData.referralSource,
        }),
      });

      if (res.status === 201) {
        setStatus('success');
        return;
      }

      if (res.status === 409) {
        setStatus('duplicate');
        return;
      }

      if (res.status === 429) {
        setStatus('error');
        setErrorMessage("You've sent too many applications recently. Please try again later.");
        return;
      }

      // Any other non-ok status
      let message = 'Something went wrong. Please try again.';
      try {
        const body = await res.json();
        if (body?.message) message = body.message;
      } catch {
        // Ignore JSON parse errors
      }
      setStatus('error');
      setErrorMessage(message);
    } catch {
      setStatus('error');
      setErrorMessage('Network error. Please check your connection and try again.');
    }
  }

  // --------------------------------------------------------
  // Success screen
  // --------------------------------------------------------

  if (status === 'success') {
    return (
      <div className={styles.page}>
        <header className={styles.header}>
          <div className={styles.headerInner}>
            <Link href="/" className={styles.logo}>
              <Image
                src="/logo.svg"
                alt="Emotix"
                width={24}
                height={24}
                className={styles.logoMark}
              />
              Emotix
            </Link>
          </div>
        </header>

        <main className={styles.main} id="main-content">
          <div className={styles.formCard}>
            <div className={styles.successScreen}>
              <div className={styles.successIcon} aria-hidden="true">
                <span className={styles.successIconInner}>
                  <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                    <path
                      d="M5 14L10.5 19.5L23 7"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </div>
              <h1 className={styles.successTitle}>Application received.</h1>
              <p className={styles.successMessage}>
                We'll review your application and get back to you within 48 hours. Keep building.
              </p>
              <Link href="/" className={styles.successBack}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M10 12L6 8L10 4"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                Back to home
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // --------------------------------------------------------
  // Main form
  // --------------------------------------------------------

  const isLoading = status === 'loading';

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.logo}>
            <Image
              src="/logo.svg"
              alt="Emotix"
              width={24}
              height={24}
              className={styles.logoMark}
            />
            Emotix
          </Link>
        </div>
      </header>

      <main className={styles.main} id="main-content">
        <div className={styles.formCard}>
          {/* Page header */}
          <div className={styles.formHeader}>
            <h1 className={styles.formTitle}>Apply to the Startups Program.</h1>
            <p className={styles.formSubtitle}>
              Get early access, credits, and a direct line to the Emotix team.
            </p>
          </div>

          {/* Progress */}
          <ProgressIndicator currentStep={step} />
          <p className={styles.stepLabel}>
            Step {step} of 3 — {STEP_LABELS[step]}
          </p>

          {/* Duplicate message stays visible across steps */}
          {status === 'duplicate' && (
            <div className={styles.inlineMessage + ' ' + styles.inlineMessageDuplicate} role="alert">
              You've already applied with this email address — we'll be in touch soon.
            </div>
          )}

          {/* Generic error message */}
          {status === 'error' && errorMessage && (
            <div className={styles.inlineMessage + ' ' + styles.inlineMessageError} role="alert">
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            {/* Honeypot — must stay in DOM across all steps */}
            <div className={styles.honeyField} aria-hidden="true">
              <label htmlFor="_honey">Leave this blank</label>
              <input
                type="text"
                id="_honey"
                name="_honey"
                value={formData._honey}
                onChange={handleChange}
                tabIndex={-1}
                autoComplete="off"
              />
            </div>

            {/* ---- Step 1: Identity ---- */}
            {step === 1 && (
              <div className={styles.fieldset}>
                <FormField
                  id="founderName"
                  label="Your full name"
                  error={errors.founderName}
                >
                  <input
                    type="text"
                    id="founderName"
                    name="founderName"
                    value={formData.founderName}
                    onChange={handleChange}
                    placeholder="Jane Doe"
                    className={styles.input}
                    autoComplete="name"
                    autoFocus
                  />
                </FormField>

                <FormField
                  id="email"
                  label="Work email"
                  error={errors.email}
                >
                  <input
                    type="email"
                    id="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="jane@yourstartup.com"
                    className={styles.input}
                    autoComplete="email"
                    inputMode="email"
                  />
                </FormField>
              </div>
            )}

            {/* ---- Step 2: Startup Info ---- */}
            {step === 2 && (
              <div className={styles.fieldset}>
                <FormField
                  id="startupName"
                  label="Startup name"
                  error={errors.startupName}
                >
                  <input
                    type="text"
                    id="startupName"
                    name="startupName"
                    value={formData.startupName}
                    onChange={handleChange}
                    placeholder="Acme Inc."
                    className={styles.input}
                    autoFocus
                  />
                </FormField>

                <FormField
                  id="websiteUrl"
                  label="Website"
                  optional
                  error={errors.websiteUrl}
                >
                  <input
                    type="text"
                    id="websiteUrl"
                    name="websiteUrl"
                    value={formData.websiteUrl}
                    onChange={handleChange}
                    placeholder="https://yourstartup.com"
                    className={styles.input}
                    autoComplete="url"
                    inputMode="url"
                  />
                </FormField>

                <FormField
                  id="stage"
                  label="Current stage"
                  error={errors.stage}
                >
                  <SelectField
                    id="stage"
                    name="stage"
                    value={formData.stage}
                    onChange={handleChange}
                    placeholder="Select a stage"
                    options={STAGE_OPTIONS}
                  />
                </FormField>

                <FormField
                  id="industry"
                  label="Industry"
                  error={errors.industry}
                >
                  <SelectField
                    id="industry"
                    name="industry"
                    value={formData.industry}
                    onChange={handleChange}
                    placeholder="Select an industry"
                    options={INDUSTRY_OPTIONS}
                  />
                </FormField>

                <FormField
                  id="teamSize"
                  label="Team size"
                  error={errors.teamSize}
                >
                  <SelectField
                    id="teamSize"
                    name="teamSize"
                    value={formData.teamSize}
                    onChange={handleChange}
                    placeholder="Select team size"
                    options={TEAM_SIZE_OPTIONS}
                  />
                </FormField>
              </div>
            )}

            {/* ---- Step 3: Tell Us More ---- */}
            {step === 3 && (
              <div className={styles.fieldset}>
                <FormField
                  id="description"
                  label="Describe your startup"
                  error={errors.description}
                  hint="10–150 words. What do you build and who is it for?"
                >
                  <textarea
                    id="description"
                    name="description"
                    value={formData.description}
                    onChange={handleChange}
                    placeholder="We build software that helps early-stage founders validate product ideas before writing code..."
                    className={styles.textarea}
                    autoFocus
                  />
                </FormField>

                <FormField
                  id="challenge"
                  label="What is your biggest challenge right now?"
                  error={errors.challenge}
                  hint="10–100 words. Be specific — it helps us tailor the program."
                >
                  <textarea
                    id="challenge"
                    name="challenge"
                    value={formData.challenge}
                    onChange={handleChange}
                    placeholder="Our biggest challenge is understanding whether our target customers actually have this problem..."
                    className={styles.textarea}
                  />
                </FormField>

                <FormField
                  id="referralSource"
                  label="How did you hear about Emotix?"
                  error={errors.referralSource}
                >
                  <SelectField
                    id="referralSource"
                    name="referralSource"
                    value={formData.referralSource}
                    onChange={handleChange}
                    placeholder="Select a source"
                    options={REFERRAL_OPTIONS}
                  />
                </FormField>
              </div>
            )}

            {/* ---- Actions ---- */}
            <div className={step === 1 ? styles.actionsEnd + ' ' + styles.actions : styles.actions}>
              {step > 1 && (
                <button
                  type="button"
                  className={styles.btnBack}
                  onClick={handleBack}
                  disabled={isLoading}
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M10 12L6 8L10 4"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  Back
                </button>
              )}

              {step < 3 ? (
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={handleNext}
                >
                  Next
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M6 4L10 8L6 12"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              ) : (
                <button
                  type="submit"
                  className={styles.btnPrimary}
                  disabled={isLoading}
                >
                  {isLoading ? 'Submitting...' : 'Submit application'}
                </button>
              )}
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
