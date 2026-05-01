'use client';

import React from 'react';
import { TaskDeliveryPackage } from '@/types/deliveryPackage';
import { ChapteredReportView } from './templates/ChapteredReportView';

interface ReportRendererProps {
  package: TaskDeliveryPackage;
  inline?: boolean;
  onClose?: () => void;
  onRegenerate?: () => void;
  onDelete?: () => void;
}

/**
 * ReportRenderer: Unified report renderer
 * Uses ChapteredReportView for structured, navigable experience
 */
export function ReportRenderer({ package: pkg }: ReportRendererProps) {
  return (
    <ChapteredReportView
      package={pkg}
    />
  );
}
