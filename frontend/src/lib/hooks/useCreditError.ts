'use client';

import { create } from 'zustand';

interface CreditErrorState {
  isOpen: boolean;
  requiredCredits?: number;
  currentBalance?: number;
  errorCode?: string;
  errorMessage?: string;
  options?: Array<{ label: string; action: string; url?: string }>;
  showError: (details?: { required?: number; available?: number; code?: string; message?: string; options?: Array<{ label: string; action: string; url?: string }> }) => void;
  hideError: () => void;
}

export const useCreditErrorStore = create<CreditErrorState>((set) => ({
  isOpen: false,
  requiredCredits: undefined,
  currentBalance: undefined,
  errorCode: undefined,
  errorMessage: undefined,
  options: undefined,
  showError: (details) => set({
    isOpen: true,
    requiredCredits: details?.required,
    currentBalance: details?.available,
    errorCode: details?.code,
    errorMessage: details?.message,
    options: details?.options,
  }),
  hideError: () => set({
    isOpen: false,
    requiredCredits: undefined,
    currentBalance: undefined,
    errorCode: undefined,
    errorMessage: undefined,
    options: undefined,
  }),
}));

/**
 * Handle API response and check for INSUFFICIENT_CREDITS error
 * Usage: handleCreditError(error) in catch blocks
 */
export function handleCreditError(error: any): boolean {
  const code = error?.code || error?.response?.data?.code;
  if (code === 'INSUFFICIENT_CREDITS' || code === 'LIMIT_EXCEEDED') {
    const data = error?.response?.data || error;
    const details = data?.details;
    useCreditErrorStore.getState().showError({
      required: details?.required,
      available: details?.available,
      code,
      message: data?.error || data?.message,
      options: data?.options,
    });
    return true;
  }
  return false;
}

/**
 * Check API response for credit errors
 * Usage: await checkCreditResponse(response)
 */
export async function checkCreditResponse(response: Response): Promise<void> {
  if (response.status === 402) {
    const data = await response.json();
    if (data.code === 'INSUFFICIENT_CREDITS') {
      useCreditErrorStore.getState().showError({
        required: data.details?.required,
        available: data.details?.available,
      });
      throw new Error(data.message || 'Insufficient credits');
    }
  }
}
