'use client';

import React from 'react';
import { TaskDeliveryPackage } from '@/types/deliveryPackage';
import { ReportRenderer } from '@/components/reports/ReportRenderer';

interface ProductViewerProps {
    package: TaskDeliveryPackage;
}

/**
 * ProductViewer - Content wrapper only, no header
 * Header is handled by parent page (/research/[id]/page.tsx)
 */
export const ProductViewer: React.FC<ProductViewerProps> = ({ package: pkg }) => {
    return (
        <div>
            <ReportRenderer package={pkg} />
        </div>
    );
};
