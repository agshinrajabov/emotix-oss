'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { RoastForm } from '@/components/roast/RoastForm';
import { RoastLoading } from '@/components/roast/RoastLoading';
import { RoastResult } from '@/components/roast/RoastResult';
import { submitRoast, getRoast, getRoastStats } from '@/lib/roast-api';
import type { RoastResponse, RoastData } from '@/lib/roast-api';
import styles from '@/components/roast/Roast.module.css';

function RoastPageContent() {
  const searchParams = useSearchParams();
  const resultId = searchParams.get('id');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<RoastResponse | null>(null);
  const [totalRoasts, setTotalRoasts] = useState<number | null>(null);
  const [result, setResult] = useState<RoastData | null>(null);
  const [resultError, setResultError] = useState<string | null>(null);

  // Load stats on mount
  useEffect(() => {
    getRoastStats().then((stats) => setTotalRoasts(stats.totalRoasts));
  }, []);

  // Load result if ?id= param exists
  useEffect(() => {
    if (!resultId) {
      setResult(null);
      setResultError(null);
      return;
    }

    // Check sessionStorage first (instant if we just submitted)
    const cached = sessionStorage.getItem(`roast:${resultId}`);
    if (cached) {
      try {
        setResult(JSON.parse(cached));
        sessionStorage.removeItem(`roast:${resultId}`);
        return;
      } catch {
        // Fall through
      }
    }

    // Fetch from API
    setIsLoading(true);
    getRoast(resultId).then((response) => {
      if (response.success && response.data) {
        setResult(response.data);
      } else {
        setResultError(response.error || "This roast has expired or doesn't exist.");
      }
      setIsLoading(false);
    }).catch(() => {
      setResultError('Failed to load roast results.');
      setIsLoading(false);
    });
  }, [resultId]);

  const handleSubmit = async (url: string) => {
    setIsLoading(true);
    setError(null);
    setResult(null);
    setResultError(null);

    try {
      const response = await submitRoast(url);

      if (response.success && response.data) {
        // Store in sessionStorage for instant display
        sessionStorage.setItem(`roast:${response.data.id}`, JSON.stringify(response.data));
        // Update URL with query param (no page reload in static export)
        window.history.pushState({}, '', `/roast?id=${response.data.id}`);
        setResult(response.data);
        setIsLoading(false);
      } else {
        setError(response);
        setIsLoading(false);
      }
    } catch (err) {
      setError({ success: false, error: 'Something went wrong. Please try again.' });
      setIsLoading(false);
    }
  };

  const handleRoastAnother = () => {
    setResult(null);
    setResultError(null);
    setError(null);
    window.history.pushState({}, '', '/roast');
  };

  // Show result if available
  if (result) {
    return (
      <div className={styles.pageContainer}>
        <RoastResult data={result} />
        <div style={{ textAlign: 'center', marginTop: '2rem' }}>
          <button onClick={handleRoastAnother} className={styles.backLink}>
            &larr; Roast another startup
          </button>
        </div>
      </div>
    );
  }

  // Show result error
  if (resultError) {
    return (
      <div className={styles.pageContainer}>
        <div className={styles.errorContainer}>
          <p className={styles.errorMessage}>{resultError}</p>
          <p className={styles.errorDetail}>This roast may have expired. Try roasting again!</p>
          <button onClick={handleRoastAnother} className={styles.backLink}>
            &larr; Roast another startup
          </button>
        </div>
      </div>
    );
  }

  // Show input form
  return (
    <div className={styles.pageContainer}>
      <div className={styles.heroSection}>
        <h1 className={styles.pageTitle}>
          Get your startup<br />roasted by AI
        </h1>
        <p className={styles.pageSubtitle}>
          Enter your URL. We&apos;ll tell you what&apos;s broken, missing, and confusing — in 30 seconds.
        </p>

        {isLoading ? (
          <RoastLoading />
        ) : (
          <>
            <RoastForm onSubmit={handleSubmit} isLoading={isLoading} />

            {error && (
              <div className={styles.errorContainer}>
                <p className={styles.errorMessage}>{error.error}</p>
                {error.retryAfter && (
                  <p className={styles.countdown}>
                    Try again in {Math.ceil(error.retryAfter / 3600)} hours
                  </p>
                )}
                {error.upsellUrl && (
                  <div className={styles.upsellBlock}>
                    <p className={styles.upsellLabel}>Want unlimited analysis?</p>
                    <a href={error.upsellUrl} className={styles.upsellCta} target="_blank" rel="noopener noreferrer">
                      Try Emotix Free &rarr;
                    </a>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {totalRoasts !== null && totalRoasts > 0 && (
          <p className={styles.counter}>
            {totalRoasts.toLocaleString()} startups roasted so far
          </p>
        )}
      </div>
    </div>
  );
}

export default function RoastPage() {
  return (
    <Suspense fallback={
      <div className={styles.pageContainer}>
        <div className={styles.heroSection}>
          <p className={styles.loadingMessage}>Loading...</p>
        </div>
      </div>
    }>
      <RoastPageContent />
    </Suspense>
  );
}
