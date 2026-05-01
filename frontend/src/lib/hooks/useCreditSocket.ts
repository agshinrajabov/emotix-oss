import { useEffect, useCallback } from 'react';
import { wsClient } from '@/lib/websocket';
import { useCreditStore } from '@/lib/store/creditStore';

interface CreditBalanceUpdatedEvent {
  userId: string;
  balance: number;
  daily?: { remaining: number; limit: number };
  type: string;
  change: number;
  description?: string;
}

/**
 * Hook that listens for real-time credit balance updates via WebSocket.
 * Updates the Zustand credit store on each event.
 */
export function useCreditSocket() {
  const fetchBalance = useCreditStore((s) => s.fetchBalance);
  const updateFromWebSocket = useCreditStore((s) => s.updateFromWebSocket);

  const handleCreditUpdate = useCallback(
    (data: CreditBalanceUpdatedEvent) => {
      updateFromWebSocket({
        balance: data.balance,
        daily: data.daily,
        type: data.type,
        change: data.change,
      });
    },
    [updateFromWebSocket]
  );

  const handleLowBalance = useCallback(
    (data: { balance: number; threshold: number; planTier: string }) => {
      // Force isLowBalance in the store when server pushes this event
      updateFromWebSocket({ balance: data.balance });
    },
    [updateFromWebSocket]
  );

  useEffect(() => {
    wsClient.on('credit_balance_updated', handleCreditUpdate);
    wsClient.on('credit_low_balance', handleLowBalance);
    return () => {
      wsClient.off('credit_balance_updated', handleCreditUpdate);
      wsClient.off('credit_low_balance', handleLowBalance);
    };
  }, [handleCreditUpdate, handleLowBalance]);

  // Initial fetch + fallback polling
  useEffect(() => {
    fetchBalance(true);

    const intervalId = setInterval(() => {
      if (!wsClient.isConnected()) {
        fetchBalance(false);
      }
    }, 10000);

    return () => clearInterval(intervalId);
  }, [fetchBalance]);
}
