'use client';

import { create } from 'zustand';
import { CreditBalance, getCreditBalance } from '@/lib/api/credits';

interface CreditStore {
  balance: CreditBalance | null;
  isLoading: boolean;
  lastUpdated: number;
  isLowBalance: boolean;
  isCriticalBalance: boolean;

  setBalance: (data: CreditBalance) => void;
  updateFromWebSocket: (data: {
    balance: number;
    daily?: { remaining: number; limit: number };
    type?: string;
    change?: number;
  }) => void;
  fetchBalance: (showLoading?: boolean) => Promise<void>;
  reset: () => void;
}

export const useCreditStore = create<CreditStore>((set, get) => ({
  balance: null,
  isLoading: true,
  lastUpdated: 0,
  isLowBalance: false,
  isCriticalBalance: false,

  setBalance: (data: CreditBalance) => {
    set({
      balance: data,
      isLoading: false,
      lastUpdated: Date.now(),
      isLowBalance: data.isLowBalance,
      isCriticalBalance: data.total <= 5,
    });
  },

  updateFromWebSocket: (data) => {
    const current = get().balance;
    if (!current) return;

    const updated: CreditBalance = {
      ...current,
      total: data.balance,
      daily: data.daily ? {
        remaining: data.daily.remaining,
        limit: data.daily.limit,
        resetsAt: current.daily?.resetsAt || new Date().toISOString(),
      } : current.daily,
    };

    set({
      balance: updated,
      isLoading: false,
      lastUpdated: Date.now(),
      isLowBalance: data.balance < Math.ceil((current.monthly?.allocated || 30) * 0.2),
      isCriticalBalance: data.balance <= 5,
    });
  },

  fetchBalance: async (showLoading = false) => {
    if (showLoading) set({ isLoading: true });
    try {
      const data = await getCreditBalance();
      get().setBalance(data);
    } catch (err) {
      console.error('Failed to fetch credit balance:', err);
      set({ isLoading: false });
    }
  },

  reset: () => {
    set({
      balance: null,
      isLoading: true,
      lastUpdated: 0,
      isLowBalance: false,
      isCriticalBalance: false,
    });
  },
}));
