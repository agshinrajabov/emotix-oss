'use client';

import { useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { PromoCodeItem, CreatePromoCodeDto } from '@/lib/api/promos';

// =============================================================================
// Types
// =============================================================================

interface PromoCodeFormProps {
  initialData?: PromoCodeItem;
  onSubmit: (data: CreatePromoCodeDto) => Promise<void>;
  isEdit?: boolean;
}

interface FormState {
  code: string;
  discountType: 'percentage' | 'fixed_amount' | 'trial_extension';
  discountValue: string;
  discountDuration: 'once' | 'repeating' | 'forever';
  durationInMonths: string;
  expiresAt: string;
  maxRedemptions: string;
  maxPerUser: string;
  channel: string;
  applicablePlans: string[];
  notes: string;
}

// =============================================================================
// Constants
// =============================================================================

const CHANNEL_SUGGESTIONS = [
  'Product Hunt',
  'Telegram',
  'WhatsApp',
  'Twitter',
  'Influencer',
  'Email',
  'Discord',
  'Reddit',
];

const PLAN_OPTIONS = [
  { value: 'starter', label: 'Starter' },
  { value: 'pro', label: 'Pro' },
];

const DISCOUNT_TYPE_LABELS: Record<string, string> = {
  percentage: 'Percentage',
  fixed_amount: 'Fixed Amount',
  trial_extension: 'Trial Extension',
};

const DURATION_LABELS: Record<string, string> = {
  once: 'Once',
  repeating: 'Repeating',
  forever: 'Forever',
};

// =============================================================================
// Component
// =============================================================================

export function PromoCodeForm({ initialData, onSubmit, isEdit }: PromoCodeFormProps) {
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState<FormState>({
    code: initialData?.code ?? '',
    discountType: initialData?.discountType ?? 'percentage',
    discountValue: initialData?.discountValue?.toString() ?? '',
    discountDuration: initialData?.discountDuration ?? 'once',
    durationInMonths: initialData?.durationInMonths?.toString() ?? '',
    expiresAt: initialData?.expiresAt
      ? new Date(initialData.expiresAt).toISOString().split('T')[0]
      : '',
    maxRedemptions: initialData?.maxRedemptions?.toString() ?? '',
    maxPerUser: initialData?.maxPerUser?.toString() ?? '1',
    channel: initialData?.channel ?? '',
    applicablePlans: initialData?.applicablePlans ?? ['starter', 'pro'],
    notes: initialData?.notes ?? '',
  });

  const setField = useCallback(<K extends keyof FormState>(field: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  }, []);

  const togglePlan = (plan: string) => {
    setForm((prev) => ({
      ...prev,
      applicablePlans: prev.applicablePlans.includes(plan)
        ? prev.applicablePlans.filter((p) => p !== plan)
        : [...prev.applicablePlans, plan],
    }));
  };

  const getValueSuffix = (): string => {
    switch (form.discountType) {
      case 'percentage':
        return '%';
      case 'fixed_amount':
        return '$';
      case 'trial_extension':
        return 'days';
      default:
        return '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.code.trim()) return;
    if (!form.discountValue || Number(form.discountValue) <= 0) return;
    if (!form.channel.trim()) return;

    try {
      setSubmitting(true);
      const dto: CreatePromoCodeDto = {
        code: form.code.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
        discountType: form.discountType,
        discountValue: Number(form.discountValue),
        discountDuration: form.discountDuration,
        durationInMonths:
          form.discountDuration === 'repeating' && form.durationInMonths
            ? Number(form.durationInMonths)
            : null,
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
        maxRedemptions: form.maxRedemptions ? Number(form.maxRedemptions) : null,
        maxPerUser: form.maxPerUser ? Number(form.maxPerUser) : 1,
        channel: form.channel.trim(),
        applicablePlans: form.applicablePlans,
        notes: form.notes.trim() || null,
      };
      await onSubmit(dto);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Code */}
      <div className="bg-white rounded-xl border border-whisper p-5 space-y-5">
        <h3 className="text-sm font-semibold text-ink">Promo Code Details</h3>

        <div className="space-y-2">
          <Label htmlFor="code" className="text-sm font-medium text-ink">
            Code <span className="text-red-500">*</span>
          </Label>
          <Input
            id="code"
            value={form.code}
            onChange={(e) => setField('code', e.target.value.toUpperCase())}
            placeholder="e.g. LAUNCH50"
            required
            disabled={isEdit}
            className="font-mono uppercase"
            maxLength={32}
          />
          {isEdit && (
            <p className="text-xs text-stone">Promo code cannot be changed after creation.</p>
          )}
        </div>

        {/* Discount Type + Value */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink">
              Discount Type <span className="text-red-500">*</span>
            </Label>
            <Select
              value={form.discountType}
              onValueChange={(v) =>
                setField('discountType', v as FormState['discountType'])
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(DISCOUNT_TYPE_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="discountValue" className="text-sm font-medium text-ink">
              Discount Value <span className="text-red-500">*</span>
            </Label>
            <div className="relative">
              <Input
                id="discountValue"
                type="number"
                min="0"
                step={form.discountType === 'percentage' ? '1' : '0.01'}
                max={form.discountType === 'percentage' ? '100' : undefined}
                value={form.discountValue}
                onChange={(e) => setField('discountValue', e.target.value)}
                placeholder="0"
                required
                className="pr-12"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-stone pointer-events-none">
                {getValueSuffix()}
              </span>
            </div>
          </div>
        </div>

        {/* Duration */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink">Duration</Label>
            <Select
              value={form.discountDuration}
              onValueChange={(v) =>
                setField('discountDuration', v as FormState['discountDuration'])
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(DURATION_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {form.discountDuration === 'repeating' && (
            <div className="space-y-2">
              <Label htmlFor="durationInMonths" className="text-sm font-medium text-ink">
                Duration in Months <span className="text-red-500">*</span>
              </Label>
              <Input
                id="durationInMonths"
                type="number"
                min="1"
                max="36"
                value={form.durationInMonths}
                onChange={(e) => setField('durationInMonths', e.target.value)}
                placeholder="e.g. 3"
                required
              />
            </div>
          )}
        </div>
      </div>

      {/* Limits & Channel */}
      <div className="bg-white rounded-xl border border-whisper p-5 space-y-5">
        <h3 className="text-sm font-semibold text-ink">Limits & Distribution</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="expiresAt" className="text-sm font-medium text-ink">
              Expires At
            </Label>
            <Input
              id="expiresAt"
              type="date"
              value={form.expiresAt}
              onChange={(e) => setField('expiresAt', e.target.value)}
            />
            <p className="text-xs text-stone">Leave empty for no expiration.</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="maxRedemptions" className="text-sm font-medium text-ink">
              Max Redemptions
            </Label>
            <Input
              id="maxRedemptions"
              type="number"
              min="1"
              value={form.maxRedemptions}
              onChange={(e) => setField('maxRedemptions', e.target.value)}
              placeholder="Unlimited"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="maxPerUser" className="text-sm font-medium text-ink">
              Max Per User
            </Label>
            <Input
              id="maxPerUser"
              type="number"
              min="1"
              value={form.maxPerUser}
              onChange={(e) => setField('maxPerUser', e.target.value)}
              placeholder="1"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="channel" className="text-sm font-medium text-ink">
              Channel <span className="text-red-500">*</span>
            </Label>
            <Input
              id="channel"
              value={form.channel}
              onChange={(e) => setField('channel', e.target.value)}
              placeholder="e.g. Product Hunt"
              required
              list="channel-suggestions"
            />
            <datalist id="channel-suggestions">
              {CHANNEL_SUGGESTIONS.map((ch) => (
                <option key={ch} value={ch} />
              ))}
            </datalist>
          </div>
        </div>

        {/* Applicable Plans */}
        <div className="space-y-2">
          <Label className="text-sm font-medium text-ink">Applicable Plans</Label>
          <div className="flex gap-3">
            {PLAN_OPTIONS.map((plan) => {
              const checked = form.applicablePlans.includes(plan.value);
              return (
                <label
                  key={plan.value}
                  className="flex items-center gap-2 cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePlan(plan.value)}
                    className="h-4 w-4 rounded border-gray-300 text-accent-primary focus:ring-accent-primary"
                  />
                  <span className="text-sm text-ink">{plan.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* Notes */}
      <div className="bg-white rounded-xl border border-whisper p-5 space-y-4">
        <h3 className="text-sm font-semibold text-ink">Notes</h3>
        <Textarea
          value={form.notes}
          onChange={(e) => setField('notes', e.target.value)}
          placeholder="Internal notes about this promo code..."
          rows={3}
        />
      </div>

      {/* Submit */}
      <div className="flex justify-end gap-3">
        <Button
          type="submit"
          disabled={submitting || !form.code.trim() || !form.discountValue || !form.channel.trim()}
          className="bg-accent-primary hover:bg-accent-hover text-white"
        >
          {submitting
            ? isEdit
              ? 'Updating...'
              : 'Creating...'
            : isEdit
              ? 'Update Promo Code'
              : 'Create Promo Code'}
        </Button>
      </div>
    </form>
  );
}
