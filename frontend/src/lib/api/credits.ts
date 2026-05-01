import { apiClient } from './client';

/**
 * Credit Balance Interface (031 redesign — integer credits)
 */
export interface CreditBalance {
  total: number;
  subscription: number;
  daily: { remaining: number; limit: number; resetsAt: string };
  monthly: { remaining: number; allocated: number };
  rollover: number;
  bonus: number;
  topUp: number;
  planTier: string;
  isLowBalance: boolean;
  periodStart: string | null;
  periodEnd: string | null;
  currentPeriodUsage?: number;
  status?: 'ok' | 'warning' | 'critical';
  autoRefill?: {
    enabled: boolean;
    threshold?: number;
    packageId?: string;
  };
}

export interface CreditPackage {
  id: string;
  name: string;
  credits: number;
  priceUsd: number;
  bonusPercent: number;
  popular?: boolean;
}

export interface CreditTransaction {
  id: string;
  type: 'subscription_allocation' | 'purchase' | 'usage' | 'refund' | 'bonus' | 'rollover' | 'expiry' | 'adjustment' | 'auto_refill';
  amount: number;
  balanceAfter: number;
  description: string;
  metadata?: {
    messageComplexity?: string;
    agentCount?: number;
    sessionId?: string;
    model?: string;
    tokensUsed?: number;
    toolName?: string;
    taskTitle?: string;
  };
  createdAt: string;
}

export interface CreditEstimate {
  taskType: string;
  estimatedCredits: number;
  currentBalance: number;
  hasEnoughCredits: boolean;
}

export interface AutopilotCheck {
  canRun: boolean;
  reason?: string;
}

export interface TopUpPurchase {
  id: string;
  purchasedAmount: number;
  remainingAmount: number;
  priceUsd: number;
  purchaseDate: string;
  expiryDate: string;
}

export interface PlanInfo {
  tier: string;
  name: string;
  monthlyCredits: number;
  dailyBonus: number;
  price: { monthly: number; yearly: number };
  features: { rollover: boolean; topUps: boolean; perUserLimits: boolean };
  note?: string;
}

/**
 * Get current credit balance (no workspaceId — single pool per user)
 */
export async function getCreditBalance(): Promise<CreditBalance> {
  const response = await apiClient.get('/api/credits/balance');
  return response.data.data;
}

/**
 * Get subscription plans
 */
export async function getCreditPlans(): Promise<PlanInfo[]> {
  const response = await apiClient.get('/api/credits/plans');
  return response.data.plans;
}

/**
 * Get available credit packages
 */
export async function getCreditPackages(): Promise<CreditPackage[]> {
  const response = await apiClient.get('/api/credits/packages');
  return response.data.data;
}

/**
 * Create checkout session for credit purchase
 */
export async function purchaseCredits(params: {
  packageId: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<{ sessionId: string; url: string }> {
  const response = await apiClient.post('/api/credits/purchase', params);
  return response.data.data;
}

/**
 * Purchase credit top-up (Starter/Pro only)
 */
export async function purchaseTopUp(quantity: number): Promise<{ checkoutUrl: string }> {
  const response = await apiClient.post('/api/credits/top-up', { quantity });
  return response.data;
}

/**
 * Get active top-up purchases
 */
export async function getTopUps(): Promise<{ topUps: TopUpPurchase[]; totalRemaining: number }> {
  const response = await apiClient.get('/api/credits/top-ups');
  return response.data;
}

/**
 * Pre-check if user has enough credits for a message
 */
export async function checkMessageCredits(messageComplexity?: string): Promise<{
  allowed: boolean;
  cost: number;
  remainingAfter?: number;
  currentBalance?: number;
  upgrade?: { message: string; plans: string[] };
}> {
  const response = await apiClient.post('/api/credits/check-message', { messageComplexity });
  return response.data;
}

/**
 * Get credit estimate for a task type
 */
export async function getCreditEstimate(taskType: string): Promise<CreditEstimate> {
  const response = await apiClient.get(`/api/credits/estimate/${taskType}`);
  return response.data.data;
}

/**
 * Get transaction history
 */
export async function getCreditTransactions(params?: {
  limit?: number;
  offset?: number;
  type?: string;
}): Promise<{ transactions: CreditTransaction[]; total: number; hasMore: boolean }> {
  const response = await apiClient.get('/api/credits/transactions', { params });
  return {
    transactions: response.data.data,
    total: response.data.total,
    hasMore: response.data.hasMore ?? false,
  };
}

/**
 * Check if autopilot can run
 */
export async function checkAutopilotCredits(): Promise<AutopilotCheck> {
  const response = await apiClient.get('/api/credits/check-autopilot');
  return response.data.data;
}

/**
 * Update auto-refill settings
 */
export async function updateAutoRefill(params: {
  enabled: boolean;
  threshold?: number;
  packageId?: string;
}): Promise<void> {
  await apiClient.post('/api/credits/auto-refill', params);
}
