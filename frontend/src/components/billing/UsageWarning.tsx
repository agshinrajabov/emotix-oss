'use client';

import { AlertCircle, TrendingUp, X } from 'lucide-react';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface UsageWarningProps {
  resourceType: 'agents' | 'projects' | 'tasks' | 'chatMessages';
  current: number;
  limit: number;
  onNavigateToPricing?: () => void;
}

const RESOURCE_LABELS = {
  agents: 'AI Agents',
  projects: 'Projects',
  tasks: 'Tasks',
  chatMessages: 'Chat Messages',
};

export function UsageWarning({ resourceType, current, limit, onNavigateToPricing }: UsageWarningProps) {
  const router = useRouter();
  const [isDismissed, setIsDismissed] = useState(false);
  
  const percentage = (current / limit) * 100;
  const isAtLimit = current >= limit;
  const isNearLimit = percentage >= 80 && !isAtLimit;

  if (isDismissed || (!isAtLimit && !isNearLimit)) {
    return null;
  }

  const label = RESOURCE_LABELS[resourceType];

  return (
    <div style={{
      backgroundColor: isAtLimit ? '#fee2e2' : '#ffecd8',
      border: `1px solid ${isAtLimit ? '#dc2626' : '#f59e0b'}`,
      borderRadius: '12px',
      padding: '16px',
      marginBottom: '16px',
      display: 'flex',
      alignItems: 'flex-start',
      gap: '12px',
    }}>
      <AlertCircle style={{
        width: '20px',
        height: '20px',
        color: isAtLimit ? '#dc2626' : '#f59e0b',
        flexShrink: 0,
        marginTop: '2px',
      }} />
      
      <div style={{ flex: 1 }}>
        <p style={{
          fontFamily: 'Inter, sans-serif',
          fontSize: '14px',
          fontWeight: 500,
          color: isAtLimit ? '#dc2626' : '#f59e0b',
          marginBottom: '4px',
        }}>
          {isAtLimit ? `${label} Limit Reached` : `${label} Limit Warning`}
        </p>
        <p style={{
          fontFamily: 'Inter, sans-serif',
          fontSize: '13px',
          color: isAtLimit ? '#dc2626' : '#f59e0b',
          marginBottom: '8px',
        }}>
          {isAtLimit 
            ? `You've reached your limit of ${limit} ${label.toLowerCase()} per month. Upgrade to continue.`
            : `You've used ${current} of ${limit} ${label.toLowerCase()} (${percentage.toFixed(0)}%). Consider upgrading.`
          }
        </p>
        <button
          onClick={() => {
            if (onNavigateToPricing) {
              onNavigateToPricing();
            } else {
              router.push('/pricing');
            }
          }}
          style={{
            padding: '6px 12px',
            backgroundColor: 'var(--accent)',
            color: '#ffffff',
            borderRadius: '6px',
            fontFamily: 'Inter, sans-serif',
            fontSize: '13px',
            fontWeight: 500,
            border: 'none',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <TrendingUp style={{ width: '14px', height: '14px' }} />
          Upgrade Plan
        </button>
      </div>

      {!isAtLimit && (
        <button
          onClick={() => setIsDismissed(true)}
          style={{
            padding: '4px',
            backgroundColor: 'transparent',
            border: 'none',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <X style={{
            width: '16px',
            height: '16px',
            color: '#f59e0b',
          }} />
        </button>
      )}
    </div>
  );
}

