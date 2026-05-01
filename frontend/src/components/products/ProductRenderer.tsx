import React from 'react';
import { TaskDeliveryPackage } from '@/types/deliveryPackage';
import { ReportRenderer } from '@/components/reports/ReportRenderer';
import { CodebaseProductView } from './views/CodebaseProductView';
import { PresentationProductView } from './views/PresentationProductView';
import { Layout, MonitorPlay, FileText } from 'lucide-react';

interface ProductRendererProps {
    package: TaskDeliveryPackage;
}

export const ProductRenderer: React.FC<ProductRendererProps> = ({ package: pkg }) => {
    const { productType = 'report' } = pkg;

    // Render appropriate view based on product type
    switch (productType) {
        case 'software':
            return (
                <div className="flex flex-col gap-6">
                    {/* Codebase Viewer */}
                    <CodebaseProductView package={pkg} />

                    {/* Fallback to report view for supporting documentation */}
                    <div className="opacity-75 mt-8 border-t pt-8">
                        <div className="flex items-center gap-2 mb-4 text-gray-400 font-medium">
                            <FileText size={16} />
                            <span>Supporting Documentation & Analysis</span>
                        </div>
                        <ReportRenderer package={pkg} />
                    </div>
                </div>
            );

        case 'design':
            // TODO: Replace with DesignProductView
            return (
                <div className="flex flex-col gap-6 p-6">
                    <div className="bg-purple-50 border border-purple-100 rounded-lg p-6 text-center">
                        <Layout size={48} className="mx-auto mb-4 text-purple-500" />
                        <h2 className="text-xl font-semibold text-purple-900 mb-2">Design Gallery</h2>
                        <p className="text-purple-700">
                            This product contains UI designs, wireframes, and user flows.
                        </p>
                    </div>
                    <ReportRenderer package={pkg} />
                </div>
            );

        case 'presentation':
            return (
                <div className="flex flex-col gap-6">
                    {/* Slide Deck Viewer */}
                    <PresentationProductView package={pkg} />

                    <div className="opacity-75 mt-8 border-t pt-8">
                        <div className="flex items-center gap-2 mb-4 text-gray-400 font-medium">
                            <FileText size={16} />
                            <span>Supporting Documentation</span>
                        </div>
                        <ReportRenderer package={pkg} />
                    </div>
                </div>
            );

        case 'campaign':
            // TODO: Replace with CampaignProductView
            return (
                <div className="flex flex-col gap-6 p-6">
                    <div className="bg-green-50 border border-green-100 rounded-lg p-6 text-center">
                        <MonitorPlay size={48} className="mx-auto mb-4 text-green-500" />
                        <h2 className="text-xl font-semibold text-green-900 mb-2">Marketing Campaign</h2>
                        <p className="text-green-700">
                            This product contains marketing assets, copy, and strategy.
                        </p>
                    </div>
                    <ReportRenderer package={pkg} />
                </div>
            );

        case 'report':
        default:
            return <ReportRenderer package={pkg} />;
    }
};
