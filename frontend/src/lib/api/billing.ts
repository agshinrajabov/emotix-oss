import { apiClient } from './client';

export interface Subscription {
  id: string;
  userId: string;
  workspaceId: string;
  planTier: 'free' | 'starter' | 'pro';
  status: 'active' | 'canceled' | 'past_due' | 'incomplete';
  stripeSubscriptionId?: string;
  stripeCustomerId?: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  cancelAtPeriodEnd?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserQuota {
  tasksUsed: number;
  chatMessagesUsed: number;
  tokensUsed: number;
  tasksLimit: number;
  chatMessagesLimit: number;
  tokensLimit: number;
  periodStart: string;
  periodEnd: string;
}

export interface UsageData {
  planTier: 'free' | 'starter' | 'pro';
  usage: {
    agents: {
      current: number;
      limit: number;
      percentage: number;
    };
    projects: {
      current: number;
      limit: number;
      percentage: number;
    };
    tasks: {
      current: number;
      limit: number;
      percentage: number;
    };
    chatMessages: {
      current: number;
      limit: number;
      percentage: number;
    };
  };
  periodStart: string;
  periodEnd: string;
}

/**
 * Create Stripe checkout session
 */
export const createCheckoutSession = async (data: {
  workspaceId: string;
  planTier: 'starter' | 'pro';
  billingPeriod: 'monthly' | 'yearly';
  promoCode?: string;
}): Promise<{ url: string }> => {
  const response = await apiClient.post('/api/billing/create-checkout-session', data);
  return response.data;
};

/**
 * Create billing portal session
 */
export const createPortalSession = async (workspaceId: string): Promise<{ url: string }> => {
  const response = await apiClient.post('/api/billing/create-portal-session', { workspaceId });
  return response.data;
};

/**
 * Get subscription for workspace
 */
export const getSubscription = async (workspaceId: string): Promise<Subscription> => {
  const response = await apiClient.get(`/api/billing/subscription/${workspaceId}`);
  return response.data;
};

/**
 * Cancel subscription
 */
export const cancelSubscription = async (
  subscriptionId: string,
  immediately: boolean = false
): Promise<{ success: boolean; message: string }> => {
  const response = await apiClient.post(`/api/billing/cancel/${subscriptionId}`, { immediately });
  return response.data;
};

/**
 * Reactivate subscription
 */
export const reactivateSubscription = async (
  subscriptionId: string
): Promise<{ success: boolean; message: string }> => {
  const response = await apiClient.post(`/api/billing/reactivate/${subscriptionId}`);
  return response.data;
};

/**
 * Get workspace usage (agents, projects, tasks, chat)
 */
export const getWorkspaceUsage = async (workspaceId: string): Promise<UsageData> => {
  const response = await apiClient.get(`/api/usage/${workspaceId}`);
  return response.data;
};

/**
 * Get usage metrics for workspace (cost tracking)
 */
export const getUsageMetrics = async (workspaceId: string): Promise<UserQuota> => {
  const response = await apiClient.get(`/api/billing/usage/${workspaceId}`);
  return response.data;
};

/**
 * Get payment history for workspace
 */
export const getPaymentHistory = async (workspaceId: string): Promise<{ payments: any[] }> => {
  const response = await apiClient.get(`/api/billing/payment-history/${workspaceId}`);
  return response.data;
};

/**
 * Get upcoming invoice for workspace
 */
export const getUpcomingInvoice = async (workspaceId: string): Promise<{ upcomingInvoice: any | null }> => {
  const response = await apiClient.get(`/api/billing/upcoming-invoice/${workspaceId}`);
  return response.data;
};

/**
 * Get invoice PDF URL
 */
export const getInvoicePdf = async (invoiceId: string): Promise<{ pdfUrl: string }> => {
  const response = await apiClient.get(`/api/billing/invoice-pdf/${invoiceId}`);
  return response.data;
};

/**
 * Validate a promo code against a specific plan and billing period
 */
export interface PromoValidationResult {
  valid: boolean;
  code: string;
  discountType?: string;
  discountValue?: number;
  discountDuration?: string;
  durationInMonths?: number;
  originalPrice?: number;
  discountAmount?: number;
  finalPrice?: number;
  message?: string;
  error?: string;
}

export const validatePromo = async (params: {
  code: string;
  planTier: 'starter' | 'pro';
  billingPeriod: 'monthly' | 'yearly';
}): Promise<PromoValidationResult> => {
  const response = await apiClient.post('/api/billing/validate-promo', params);
  return response.data;
};

