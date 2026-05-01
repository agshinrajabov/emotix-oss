'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, ChevronDown, ChevronUp, Copy, Check, Star } from 'lucide-react';
import { InterviewGuideData, InterviewQuestionData } from '@/lib/api/interviewGuides';

interface InterviewGuideViewProps {
  guide: InterviewGuideData;
}

const categoryLabels: Record<string, string> = {
  problem_validation: 'Problem Validation',
  solution_fit: 'Solution Fit',
  competitor_awareness: 'Competitor Awareness',
  willingness_to_pay: 'Willingness to Pay',
  current_behavior: 'Current Behavior',
};

const categoryColors: Record<string, string> = {
  problem_validation: 'var(--error)',
  solution_fit: 'var(--success)',
  competitor_awareness: 'var(--info)',
  willingness_to_pay: 'var(--warning)',
  current_behavior: 'var(--accent)',
};

function QuestionCard({ question, index }: { question: InterviewQuestionData; index: number }) {
  const [showFollowUp, setShowFollowUp] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
      style={{
        padding: '14px 16px',
        borderLeft: `3px solid ${categoryColors[question.category] || 'var(--whisper)'}`,
        background: 'var(--paper)',
        borderRadius: '0 8px 8px 0',
        marginBottom: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
        <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--stone)', minWidth: '24px' }}>
          {question.orderIndex}.
        </span>
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: '14px', fontWeight: 500, color: 'var(--ink)', margin: 0, lineHeight: 1.5 }}>
            {question.questionText}
            {question.isRequired && (
              <Star size={12} style={{ marginLeft: '6px', color: 'var(--warning)', verticalAlign: 'middle' }} />
            )}
          </p>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '6px' }}>
            <span style={{ fontSize: '11px', color: 'var(--stone)', display: 'flex', alignItems: 'center', gap: '3px' }}>
              <Clock size={11} /> ~{question.estimatedMinutes}min
            </span>
            {question.followUpPrompts.length > 0 && (
              <button
                onClick={() => setShowFollowUp(!showFollowUp)}
                style={{
                  fontSize: '11px',
                  color: 'var(--accent)',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px',
                }}
              >
                {showFollowUp ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                {question.followUpPrompts.length} follow-ups
              </button>
            )}
          </div>

          <AnimatePresence>
            {showFollowUp && (
              <motion.ul
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                style={{ paddingLeft: '16px', margin: '8px 0 0', listStyle: 'disc' }}
              >
                {question.followUpPrompts.map((fp, i) => (
                  <li key={i} style={{ fontSize: '13px', color: 'var(--stone)', margin: '4px 0' }}>
                    {fp}
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}

export function InterviewGuideView({ guide }: InterviewGuideViewProps) {
  const [copied, setCopied] = useState(false);

  // Group questions by category
  const grouped = guide.questions.reduce<Record<string, InterviewQuestionData[]>>((acc, q) => {
    const cat = q.category || 'other';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(q);
    return acc;
  }, {});

  const handleCopyAll = () => {
    const text = guide.questions
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((q) => {
        let out = `${q.orderIndex}. ${q.questionText}`;
        if (q.followUpPrompts.length > 0) {
          out += '\n   Follow-ups:';
          q.followUpPrompts.forEach(fp => { out += `\n   - ${fp}`; });
        }
        return out;
      })
      .join('\n\n');

    navigator.clipboard.writeText(`Interview Guide: ${guide.title}\n\n${text}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--ink)', margin: 0 }}>
            {guide.title}
          </h2>
          <button
            onClick={handleCopyAll}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              background: copied ? 'var(--success)' : 'var(--whisper)',
              color: copied ? '#fff' : 'var(--ink)',
              border: 'none',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied!' : 'Copy All'}
          </button>
        </div>

        <div style={{ display: 'flex', gap: '12px', fontSize: '13px', color: 'var(--stone)' }}>
          {guide.personaTarget && <span>Target: {guide.personaTarget}</span>}
          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Clock size={13} /> ~{guide.estimatedDurationMinutes} minutes
          </span>
          <span
            style={{
              padding: '2px 8px',
              background: 'var(--whisper)',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: 500,
            }}
          >
            {guide.interviewType.replace('_', ' ')}
          </span>
        </div>
      </div>

      {/* Grouped questions */}
      {Object.entries(grouped).map(([category, questions]) => (
        <div key={category} style={{ marginBottom: '24px' }}>
          <h3
            style={{
              fontSize: '14px',
              fontWeight: 600,
              color: categoryColors[category] || 'var(--ink)',
              margin: '0 0 10px',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            {categoryLabels[category] || category}
          </h3>
          {questions
            .sort((a, b) => a.orderIndex - b.orderIndex)
            .map((q, idx) => (
              <QuestionCard key={q.orderIndex} question={q} index={idx} />
            ))}
        </div>
      ))}
    </div>
  );
}
