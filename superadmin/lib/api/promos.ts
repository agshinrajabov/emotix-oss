import { apiClient } from './client';

// =============================================================================
// Types
// =============================================================================

export interface PromoCodeItem {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed_amount' | 'trial_extension';
  discountValue: number;
  discountDuration: 'once' | 'repeating' | 'forever';
  durationInMonths: number | null;
  expiresAt: string | null;
  maxRedemptions: number | null;
  maxPerUser: number;
  channel: string;
  applicablePlans: string[];
  status: 'active' | 'disabled' | 'expired';
  notes: string | null;
  syncStatus: 'synced' | 'pending' | 'failed';
  totalRedemptions: number;
  totalDiscountGiven: number;
  createdAt: string;
  updatedAt: string;
}

export interface PromoCodeDetail extends PromoCodeItem {
  redemptions: PromoRedemption[];
}

export interface PromoRedemption {
  id: string;
  userId: string;
  userEmail: string;
  redeemedAt: string;
  discountApplied: number;
}

export interface CreatePromoCodeDto {
  code: string;
  discountType: 'percentage' | 'fixed_amount' | 'trial_extension';
  discountValue: number;
  discountDuration: 'once' | 'repeating' | 'forever';
  durationInMonths?: number | null;
  expiresAt?: string | null;
  maxRedemptions?: number | null;
  maxPerUser?: number;
  channel: string;
  applicablePlans?: string[];
  notes?: string | null;
}

export interface PromoListResponse {
  data: PromoCodeItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PromoAnalytics {
  totalPromos: number;
  activePromos: number;
  totalRedemptions: number;
  totalDiscountGiven: number;
  topChannels: { channel: string; count: number }[];
}

export interface PromoAnalyticsDetailed {
  summary: {
    totalRedemptions: number;
    totalDiscountGiven: number;
    topChannel: string;
    activeCodesCount: number;
    conversionRate: number;
  };
  byChannel: { channel: string; redemptions: number; discountGiven: number }[];
  byDay: { date: string; redemptions: number; discountGiven: number }[];
  byCode: { code: string; redemptions: number; discountGiven: number; channel: string }[];
}

// =============================================================================
// API
// =============================================================================

export const promosApi = {
  list: (params?: Record<string, any>) =>
    apiClient
      .get<PromoListResponse>('/superadmin/promos', { params })
      .then((r) => r.data),

  get: (id: string) =>
    apiClient
      .get<PromoCodeDetail>(`/superadmin/promos/${id}`)
      .then((r) => r.data),

  create: (data: CreatePromoCodeDto) =>
    apiClient
      .post<PromoCodeItem>('/superadmin/promos', data)
      .then((r) => r.data),

  update: (id: string, data: Partial<CreatePromoCodeDto>) =>
    apiClient
      .patch<PromoCodeItem>(`/superadmin/promos/${id}`, data)
      .then((r) => r.data),

  toggleStatus: (id: string, status: 'active' | 'disabled') =>
    apiClient
      .patch<PromoCodeItem>(`/superadmin/promos/${id}/toggle`, { status })
      .then((r) => r.data),

  delete: (id: string) =>
    apiClient.delete(`/superadmin/promos/${id}`).then((r) => r.data),

  analytics: (params?: Record<string, any>) =>
    apiClient
      .get<PromoAnalytics>('/superadmin/promos/analytics', { params })
      .then((r) => r.data),

  analyticsDetailed: (params?: Record<string, any>) =>
    apiClient
      .get<PromoAnalyticsDetailed>('/superadmin/promos/analytics', { params })
      .then((r) => r.data),

  exportCsv: (params?: Record<string, any>) =>
    apiClient
      .get<string>('/superadmin/promos/analytics/export', {
        params,
        responseType: 'blob',
      })
      .then((r) => r.data),
};
