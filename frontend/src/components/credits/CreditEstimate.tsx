'use client';

import { useState, useEffect } from 'react';
import { Coins, AlertTriangle, Check, RefreshCw } from 'lucide-react';
import { getCreditEstimate, CreditEstimate as CreditEstimateType } from '@/lib/api/credits';
interface CreditEstimateProps {
  taskType: string;
  onPurchaseClick?: () => void;
  showWarningOnly?: boolean;
}

export function CreditEstimate({ taskType, onPurchaseClick, showWarningOnly = false }: CreditEstimateProps) {
  const [estimate, setEstimate] = useState<CreditEstimateType | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadEstimate();
  }, [taskType]);

  const loadEstimate = async () => {
    try {
      setLoading(true);
      const data = await getCreditEstimate(taskType);
      setEstimate(data);
    } catch (err) {
      console.error('Failed to load credit estimate:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <RefreshCw className="h-3 w-3 animate-spin" />
        <span>Calculating credits...</span>
      </div>
    );
  }

  if (!estimate) return null;

  // Only show if there's an issue
  if (showWarningOnly && estimate.hasEnoughCredits) {
    return null;
  }

  // Not enough credits - warning
  if (!estimate.hasEnoughCredits) {
    return (
      <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
        <AlertTriangle className="h-5 w-5 text-amber-500 flex-shrink-0" />
        <div className="flex-1">
          <p className="text-sm font-medium text-amber-800">
            Insufficient credits
          </p>
          <p className="text-xs text-amber-600">
            This task requires ~{estimate.estimatedCredits} credits. You have {Math.floor(estimate.currentBalance)}.
          </p>
        </div>
        {onPurchaseClick && (
          <button
            onClick={onPurchaseClick}
            className="px-3 py-1.5 text-xs font-medium bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors"
          >
            Buy Credits
          </button>
        )}
      </div>
    );
  }

  // Has enough credits - info display
  return (
    <div className="flex items-center gap-2 text-sm text-gray-600">
      <Coins className="h-4 w-4 text-violet-500" />
      <span>
        Est. <span className="font-medium text-gray-900">{estimate.estimatedCredits}</span> credits
      </span>
      <span className="text-gray-400">•</span>
      <span className="flex items-center gap-1">
        <Check className="h-3 w-3 text-green-500" />
        Balance: {Math.floor(estimate.currentBalance)}
      </span>
    </div>
  );
}

