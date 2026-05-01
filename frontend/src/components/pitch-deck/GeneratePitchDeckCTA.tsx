'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Presentation, AlertTriangle } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { useGeneratePitchDeck } from '@/lib/hooks/usePitchDeck';

interface GeneratePitchDeckCTAProps {
  projectId: string;
  hasCompletedValidation: boolean;
}

export function GeneratePitchDeckCTA({ projectId, hasCompletedValidation }: GeneratePitchDeckCTAProps) {
  const [showWarning, setShowWarning] = useState(false);
  const { mutate, isPending, data, error } = useGeneratePitchDeck();

  if (!hasCompletedValidation) return null;

  const handleClick = () => {
    mutate(projectId, {
      onSuccess: (result) => {
        if (result.isThinData) {
          setShowWarning(true);
        }
      },
    });
  };

  return (
    <div>
      <motion.button
        onClick={handleClick}
        disabled={isPending}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '10px 20px',
          background: 'var(--accent)',
          color: '#fff',
          border: 'none',
          borderRadius: '8px',
          fontWeight: 600,
          fontSize: '14px',
          cursor: isPending ? 'wait' : 'pointer',
          opacity: isPending ? 0.7 : 1,
        }}
      >
        {isPending ? (
          <InlineSpinner size="md" />
        ) : (
          <Presentation size={16} />
        )}
        {isPending ? 'Generating...' : 'Generate Pitch Deck'}
      </motion.button>

      <AnimatePresence>
        {showWarning && data?.isThinData && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            style={{
              marginTop: '12px',
              padding: '12px 16px',
              background: 'var(--warning-bg, #fef3c7)',
              border: '1px solid var(--warning, #f59e0b)',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              fontSize: '13px',
              color: 'var(--ink)',
            }}
          >
            <AlertTriangle size={16} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: '1px' }} />
            <div>
              <strong>Limited data available.</strong> Some fields will be estimated.
              Missing: {data.estimatedFields.join(', ')}.
              Consider re-running validation for better results.
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <p style={{ color: 'var(--error)', fontSize: '13px', marginTop: '8px' }}>
          {error.message || 'Failed to generate pitch deck'}
        </p>
      )}

      {data && !data.isThinData && (
        <p style={{ color: 'var(--success)', fontSize: '13px', marginTop: '8px' }}>
          Pitch deck generation in progress. Track it in your task list.
        </p>
      )}
    </div>
  );
}
