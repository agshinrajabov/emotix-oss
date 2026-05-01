'use client';

import React from 'react';
import { X, AlertTriangle, Rocket, Scissors, Calendar, Building2 } from 'lucide-react';

interface WeightLimitError {
  error: string;
  code: 'WEIGHT_LIMIT_EXCEEDED' | 'ENTERPRISE_REQUIRED';
  details: {
    currentWeight: number;
    maxWeight: number;
    requestedWeight: number;
    overage?: number;
    overagePercentage?: number;
    planTier: string;
    daysUntilReset?: number;
    currentLimit?: number;
    multiplier?: number;
  };
  options?: Array<{
    id: string;
    title: string;
    description: string;
    recommended?: boolean;
    benefits?: string[];
    action: {
      type: string;
      url?: string;
      targetPlan?: string;
      estimatedSavings?: number;
      resetDate?: string;
      daysRemaining?: number;
    };
  }>;
  recommendation?: {
    title: string;
    description: string;
    benefits: string[];
    action: {
      type: string;
      url: string;
      email?: string;
    };
  };
}

interface WeightLimitDialogProps {
  error: WeightLimitError;
  onClose: () => void;
  onAction?: (actionType: string) => void;
}

export function WeightLimitDialog({ error, onClose, onAction }: WeightLimitDialogProps) {
  const isEnterpriseRequired = error.code === 'ENTERPRISE_REQUIRED';

  const handleAction = (actionType: string, url?: string) => {
    if (onAction) {
      onAction(actionType);
    }
    
    if (url) {
      window.location.href = url;
    }
  };

  const getIcon = (actionType: string) => {
    switch (actionType) {
      case 'upgrade_plan':
        return <Rocket className="w-5 h-5" />;
      case 'modify_task':
        return <Scissors className="w-5 h-5" />;
      case 'schedule_task':
        return <Calendar className="w-5 h-5" />;
      case 'contact_sales':
        return <Building2 className="w-5 h-5" />;
      default:
        return <AlertTriangle className="w-5 h-5" />;
    }
  };

  if (isEnterpriseRequired) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
          {/* Header */}
          <div className="p-6 border-b border-gray-200 flex items-center justify-between bg-gradient-to-r from-purple-50 to-blue-50">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-purple-100 rounded-lg">
                <Building2 className="w-6 h-6 text-purple-600" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-gray-900">
                  Enterprise Plan Required
                </h2>
                <p className="text-sm text-gray-600">
                  Your task requires unlimited capacity
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          {/* Content */}
          <div className="p-6 space-y-6">
            {/* Stats */}
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Requested Task Weight</p>
                  <p className="text-2xl font-bold text-red-600">
                    {error.details.requestedWeight?.toFixed(1)} weight
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Your Current Limit</p>
                  <p className="text-2xl font-bold text-gray-700">
                    {error.details.currentLimit} weight
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Requires</p>
                  <p className="text-2xl font-bold text-purple-600">
                    {error.details.multiplier}x capacity
                  </p>
                </div>
              </div>
            </div>

            {/* Enterprise Benefits */}
            <div>
              <h3 className="font-semibold text-gray-900 mb-3">
                Enterprise Plan Includes:
              </h3>
              <div className="space-y-2">
                {error.recommendation?.benefits.map((benefit, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <div className="w-5 h-5 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <svg className="w-3 h-3 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <span className="text-sm text-gray-700">{benefit}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* CTA */}
            <div className="flex gap-3">
              <button
                onClick={() => handleAction('contact_sales', error.recommendation?.action.url)}
                className="flex-1 bg-gradient-to-r from-purple-600 to-blue-600 text-white px-6 py-3 rounded-lg font-medium hover:from-purple-700 hover:to-blue-700 transition-all shadow-lg hover:shadow-xl flex items-center justify-center gap-2"
              >
                <Building2 className="w-5 h-5" />
                Contact Sales Team
              </button>
              <button
                onClick={onClose}
                className="px-6 py-3 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Standard Weight Limit Exceeded
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="p-6 border-b border-gray-200 flex items-center justify-between bg-red-50">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-red-100 rounded-lg">
              <AlertTriangle className="w-6 h-6 text-red-600" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-gray-900">
                Task Complexity Limit Exceeded
              </h2>
              <p className="text-sm text-gray-600">
                Your task is too complex for remaining capacity
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Usage Stats */}
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-gray-50 rounded-lg p-4">
              <p className="text-xs text-gray-600 mb-1">Current Usage</p>
              <p className="text-2xl font-bold text-gray-900">
                {error.details.currentWeight.toFixed(1)}
              </p>
              <p className="text-xs text-gray-500">weight used</p>
            </div>
            <div className="bg-gray-50 rounded-lg p-4">
              <p className="text-xs text-gray-600 mb-1">This Task</p>
              <p className="text-2xl font-bold text-orange-600">
                +{error.details.requestedWeight.toFixed(1)}
              </p>
              <p className="text-xs text-gray-500">weight needed</p>
            </div>
            <div className="bg-red-50 rounded-lg p-4 border border-red-200">
              <p className="text-xs text-gray-600 mb-1">Would Be</p>
              <p className="text-2xl font-bold text-red-600">
                {(error.details.currentWeight + error.details.requestedWeight).toFixed(1)} / {error.details.maxWeight}
              </p>
              <p className="text-xs text-red-600 font-medium">
                {error.details.overagePercentage?.toFixed(1)}% over limit
              </p>
            </div>
          </div>

          {/* Options */}
          <div>
            <h3 className="font-semibold text-gray-900 mb-3">Choose an option:</h3>
            <div className="space-y-3">
              {error.options?.map((option) => (
                <button
                  key={option.id}
                  onClick={() => handleAction(option.action.type, option.action.url)}
                  className={`w-full text-left p-4 rounded-lg border-2 transition-all hover:shadow-md ${
                    option.recommended
                      ? 'border-blue-500 bg-blue-50 hover:border-blue-600'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`p-2 rounded-lg ${
                      option.recommended ? 'bg-blue-100' : 'bg-gray-100'
                    }`}>
                      {getIcon(option.action.type)}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className="font-medium text-gray-900">{option.title}</h4>
                        {option.recommended && (
                          <span className="px-2 py-0.5 bg-blue-600 text-white text-xs font-medium rounded-full">
                            Recommended
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-gray-600 mb-2">{option.description}</p>
                      
                      {option.benefits && option.benefits.length > 0 && (
                        <ul className="space-y-1">
                          {option.benefits.slice(0, 3).map((benefit, idx) => (
                            <li key={idx} className="text-xs text-gray-500 flex items-center gap-1">
                              <span className="text-green-500">✓</span>
                              {benefit}
                            </li>
                          ))}
                        </ul>
                      )}
                      
                      {option.action.estimatedSavings && (
                        <p className="text-xs text-green-600 mt-2 font-medium">
                          Saves ~{option.action.estimatedSavings.toFixed(1)} weight
                        </p>
                      )}
                      
                      {option.action.daysRemaining && (
                        <p className="text-xs text-gray-500 mt-2">
                          Resets in {option.action.daysRemaining} days
                        </p>
                      )}
                    </div>
                    <div className="text-gray-400">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Cancel */}
          <button
            onClick={onClose}
            className="w-full py-3 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

