'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { RefreshCw } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { digitalOfficeApi } from '@/lib/api/digitalOffice';
import { useIterations, useStartReValidation, useCompareIterations } from '@/lib/hooks/useIterations';
import { IterationTimeline } from '@/components/validation/IterationTimeline';
import { ComparisonView } from '@/components/validation/ComparisonView';

export default function IterationsPage() {
  const { productId } = useParams<{ productId: string }>();
  const router = useRouter();

  // Check chatMode and redirect
  const { data: officeData } = useQuery({
    queryKey: ['digital-office', productId],
    queryFn: () => digitalOfficeApi.getOffice(productId),
    enabled: !!productId,
  });

  useEffect(() => {
    if (officeData?.project?.chatMode) {
      router.push(`/chat/${productId}`);
    }
  }, [officeData, router, productId]);

  const { data, isLoading: iterationsLoading } = useIterations(productId);
  const [comparePair, setComparePair] = useState<[number, number] | null>(null);
  const [showRevalidate, setShowRevalidate] = useState(false);
  const [ideaText, setIdeaText] = useState('');

  const { data: comparison, isLoading: comparisonLoading } = useCompareIterations(
    productId,
    comparePair?.[0] ?? null,
    comparePair?.[1] ?? null,
  );

  const revalidateMutation = useStartReValidation();

  const handleRevalidate = () => {
    if (ideaText.length < 10) return;
    revalidateMutation.mutate(
      { projectId: productId, ideaDescription: ideaText },
      {
        onSuccess: () => {
          setShowRevalidate(false);
          setIdeaText('');
        },
      },
    );
  };

  if (iterationsLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '60px' }}>
        <InlineSpinner size="md" />
      </div>
    );
  }

  const iterations = data?.iterations || [];

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h1 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--ink)' }}>Validation Iterations</h1>
        <button
          onClick={() => setShowRevalidate(true)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 16px',
            background: 'var(--accent)',
            color: '#fff',
            border: 'none',
            borderRadius: '8px',
            fontWeight: 600,
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          <RefreshCw size={14} />
          Re-validate
        </button>
      </div>

      {/* Re-validate modal */}
      {showRevalidate && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            marginBottom: '24px',
            padding: '20px',
            border: '1px solid var(--accent)',
            borderRadius: '12px',
            background: 'var(--paper)',
          }}
        >
          <h3 style={{ fontSize: '15px', fontWeight: 600, margin: '0 0 12px', color: 'var(--ink)' }}>
            Update your idea and re-run validation
          </h3>
          <textarea
            value={ideaText}
            onChange={(e) => setIdeaText(e.target.value)}
            placeholder="Describe your updated idea (10-5000 characters)..."
            style={{
              width: '100%',
              minHeight: '100px',
              padding: '12px',
              border: '1px solid var(--whisper)',
              borderRadius: '8px',
              fontSize: '14px',
              resize: 'vertical',
              fontFamily: 'inherit',
            }}
          />
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <button
              onClick={handleRevalidate}
              disabled={revalidateMutation.isPending || ideaText.length < 10}
              style={{
                padding: '8px 16px',
                background: 'var(--accent)',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
                opacity: revalidateMutation.isPending ? 0.6 : 1,
              }}
            >
              {revalidateMutation.isPending ? 'Starting...' : 'Start Re-validation'}
            </button>
            <button
              onClick={() => setShowRevalidate(false)}
              style={{
                padding: '8px 16px',
                background: 'transparent',
                color: 'var(--stone)',
                border: '1px solid var(--whisper)',
                borderRadius: '6px',
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
          </div>
          {revalidateMutation.error && (
            <p style={{ color: 'var(--error)', fontSize: '13px', marginTop: '8px' }}>
              {revalidateMutation.error.message}
            </p>
          )}
        </motion.div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: iterations.length > 1 ? '320px 1fr' : '1fr',
          gap: '24px',
        }}
      >
        {/* Timeline */}
        <div>
          <IterationTimeline
            iterations={iterations}
            onCompare={(a, b) => setComparePair([a, b])}
            selectedPair={comparePair}
          />
        </div>

        {/* Comparison */}
        {iterations.length > 1 && (
          <div>
            {comparisonLoading && (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
                <InlineSpinner size="md" />
              </div>
            )}
            {comparison && <ComparisonView comparison={comparison} />}
            {!comparison && !comparisonLoading && (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--stone)', fontSize: '14px' }}>
                Select two iterations to compare
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
