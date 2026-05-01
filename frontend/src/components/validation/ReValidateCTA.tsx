'use client';

import { RefreshCw } from 'lucide-react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { IterationData } from '@/lib/api/validationIterations';

interface ReValidateCTAProps {
  projectId: string;
  hasCompletedValidation: boolean;
  iterations?: IterationData[];
}

export function ReValidateCTA({ projectId, hasCompletedValidation, iterations }: ReValidateCTAProps) {
  if (!hasCompletedValidation) return null;

  const iterationCount = iterations?.length || 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <Link href={`/office/${projectId}/iterations`}>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 16px',
            background: 'transparent',
            color: 'var(--accent)',
            border: '1px solid var(--accent)',
            borderRadius: '8px',
            fontWeight: 600,
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          <RefreshCw size={14} />
          Re-validate
          {iterationCount > 1 && (
            <span
              style={{
                marginLeft: '4px',
                padding: '1px 6px',
                background: 'var(--accent)',
                color: '#fff',
                borderRadius: '10px',
                fontSize: '11px',
              }}
            >
              {iterationCount}
            </span>
          )}
        </motion.button>
      </Link>
    </div>
  );
}
