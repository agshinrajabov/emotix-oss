'use client';

import { InsufficientCreditsModal } from '@/components/credits';
import { useCreditErrorStore } from '@/lib/hooks/useCreditError';

/**
 * Global credit error handler - add to root layout
 * Shows modal when INSUFFICIENT_CREDITS error occurs
 */
export function CreditErrorProvider() {
    const { isOpen, requiredCredits, currentBalance, hideError } = useCreditErrorStore();

    return (
        <InsufficientCreditsModal
            isOpen={isOpen}
            onClose={hideError}
            requiredCredits={requiredCredits}
            currentBalance={currentBalance}
        />
    );
}
