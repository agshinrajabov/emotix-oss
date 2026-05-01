'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { HelpCircle, ArrowRight, SkipForward } from 'lucide-react';

interface ClarifyingQuestion {
  id: string;
  text: string;
  options?: string[];
}

interface ClarifyingQuestionsProps {
  questions: ClarifyingQuestion[];
  onAnswer: (answers: string) => void;
  onSkip: () => void;
  skipAllowed?: boolean;
}

export function ClarifyingQuestions({ questions, onAnswer, onSkip, skipAllowed = true }: ClarifyingQuestionsProps) {
  const [selections, setSelections] = useState<Record<string, string>>({});

  const handleOptionClick = (questionId: string, option: string) => {
    setSelections(prev => ({ ...prev, [questionId]: option }));
  };

  const handleSubmit = () => {
    const answerParts = questions.map(q => {
      const answer = selections[q.id];
      return answer ? `${q.text} → ${answer}` : null;
    }).filter(Boolean);
    if (answerParts.length > 0) {
      onAnswer(`[Context: ${answerParts.join('; ')}]`);
    }
  };

  const allAnswered = questions.every(q => selections[q.id]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      style={{
        maxWidth: 640,
        margin: '16px auto',
        padding: 20,
        borderRadius: 12,
        border: '1px solid var(--whisper)',
        backgroundColor: 'var(--paper)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <HelpCircle size={18} style={{ color: 'var(--accent)' }} />
        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>
          A few quick questions to improve your results
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {questions.map((q) => (
          <div key={q.id}>
            <p style={{ fontSize: 13, color: 'var(--ink)', marginBottom: 8 }}>{q.text}</p>
            {q.options && q.options.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {q.options.map((option) => (
                  <button
                    key={option}
                    onClick={() => handleOptionClick(q.id, option)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 6,
                      border: selections[q.id] === option
                        ? '1.5px solid var(--accent)'
                        : '1px solid var(--whisper)',
                      backgroundColor: selections[q.id] === option
                        ? 'var(--accent-bg, rgba(97,114,243,0.08))'
                        : 'transparent',
                      color: selections[q.id] === option ? 'var(--accent)' : 'var(--stone)',
                      fontSize: 13,
                      cursor: 'pointer',
                      transition: 'all 0.15s',
                    }}
                  >
                    {option}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: skipAllowed ? 'space-between' : 'flex-end', alignItems: 'center', marginTop: 20 }}>
        {skipAllowed && (
          <button
            onClick={onSkip}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '8px 14px', borderRadius: 8,
              border: '1px solid var(--whisper)',
              backgroundColor: 'transparent',
              color: 'var(--stone)', fontSize: 13, cursor: 'pointer',
            }}
          >
            <SkipForward size={14} />
            Skip and start researching
          </button>
        )}

        {allAnswered && (
          <motion.button
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            onClick={handleSubmit}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '8px 16px', borderRadius: 8,
              border: 'none',
              backgroundColor: 'var(--accent)',
              color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer',
            }}
          >
            Continue
            <ArrowRight size={14} />
          </motion.button>
        )}
      </div>
    </motion.div>
  );
}
