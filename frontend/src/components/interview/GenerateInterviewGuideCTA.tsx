'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, ChevronDown } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { useCreateInterviewGuide } from '@/lib/hooks/useInterviewGuides';

interface PersonaOption {
  id: string;
  title: string;
}

interface GenerateInterviewGuideCTAProps {
  projectId: string;
  hasCompletedValidation: boolean;
  personas?: PersonaOption[];
  existingGuideCount?: number;
  onGuideCreated?: (guideId: string) => void;
}

export function GenerateInterviewGuideCTA({
  projectId,
  hasCompletedValidation,
  personas = [],
  existingGuideCount = 0,
  onGuideCreated,
}: GenerateInterviewGuideCTAProps) {
  const [showSelector, setShowSelector] = useState(false);
  const { mutate, isPending, error } = useCreateInterviewGuide();

  if (!hasCompletedValidation) return null;

  const handleGenerate = (personaDeliverableId?: string) => {
    setShowSelector(false);
    mutate(
      { projectId, options: personaDeliverableId ? { personaDeliverableId } : undefined },
      {
        onSuccess: (result) => {
          onGuideCreated?.(result.guide.id);
        },
      },
    );
  };

  return (
    <div style={{ position: 'relative' }}>
      <motion.button
        onClick={() => (personas.length > 1 ? setShowSelector(!showSelector) : handleGenerate())}
        disabled={isPending}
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
          cursor: isPending ? 'wait' : 'pointer',
          opacity: isPending ? 0.6 : 1,
        }}
      >
        {isPending ? (
          <InlineSpinner size="sm" />
        ) : (
          <MessageSquare size={14} />
        )}
        {isPending ? 'Generating...' : 'Interview Guide'}
        {existingGuideCount > 0 && (
          <span
            style={{
              padding: '1px 6px',
              background: 'var(--accent)',
              color: '#fff',
              borderRadius: '10px',
              fontSize: '11px',
            }}
          >
            {existingGuideCount}
          </span>
        )}
        {personas.length > 1 && !isPending && <ChevronDown size={12} />}
      </motion.button>

      <AnimatePresence>
        {showSelector && personas.length > 1 && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              marginTop: '4px',
              background: 'var(--paper)',
              border: '1px solid var(--whisper)',
              borderRadius: '8px',
              boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
              minWidth: '200px',
              zIndex: 10,
              overflow: 'hidden',
            }}
          >
            <button
              onClick={() => handleGenerate()}
              style={{
                display: 'block',
                width: '100%',
                padding: '10px 14px',
                background: 'transparent',
                border: 'none',
                borderBottom: '1px solid var(--whisper)',
                fontSize: '13px',
                color: 'var(--ink)',
                textAlign: 'left',
                cursor: 'pointer',
                fontWeight: 500,
              }}
            >
              All personas (general)
            </button>
            {personas.map((persona) => (
              <button
                key={persona.id}
                onClick={() => handleGenerate(persona.id)}
                style={{
                  display: 'block',
                  width: '100%',
                  padding: '10px 14px',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: '1px solid var(--whisper)',
                  fontSize: '13px',
                  color: 'var(--ink)',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                {persona.title}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <p style={{ color: 'var(--error)', fontSize: '12px', marginTop: '6px' }}>
          {error.message || 'Failed to generate guide'}
        </p>
      )}
    </div>
  );
}
