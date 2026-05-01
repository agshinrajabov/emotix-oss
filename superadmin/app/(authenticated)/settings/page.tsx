'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { superadminApi } from '@/lib/api/superadmin';
import { useState, useEffect } from 'react';
import { Brain, DollarSign, Sparkles, Save, CheckCircle } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { LoadingState } from '@/components/shared/LoadingState';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

// ── Types ────────────────────────────────────────────────────────────────────

type AiModelStrategy = 'gemini_first' | 'cost_optimized' | 'hybrid';

interface FeatureToggles {
  guestSessionsEnabled: boolean;
  blogEnabled: boolean;
  startupProgramEnabled: boolean;
  autonomousModeEnabled: boolean;
}

interface CreditPricing {
  perMessage: number;
  perDeliverable: number;
  perWebSearch: number;
  perSession: number;
  welcomeBonus: number;
}

interface GlobalSettings {
  id?: string;
  aiModelStrategy: AiModelStrategy;
  qualityThreshold: number;
  maxAgentsPerMessage: number;
  featureToggles: FeatureToggles | null;
  creditPricing: CreditPricing | null;
}

// ── Defaults ─────────────────────────────────────────────────────────────────

const DEFAULT_FEATURE_TOGGLES: FeatureToggles = {
  guestSessionsEnabled: false,
  blogEnabled: true,
  startupProgramEnabled: false,
  autonomousModeEnabled: false,
};

const DEFAULT_CREDIT_PRICING: CreditPricing = {
  perMessage: 1,
  perDeliverable: 5,
  perWebSearch: 2,
  perSession: 0,
  welcomeBonus: 15,
};

// ── Strategy cards ───────────────────────────────────────────────────────────

const STRATEGY_OPTIONS: {
  value: AiModelStrategy;
  label: string;
  description: string;
  icon: React.ReactNode;
}[] = [
  {
    value: 'gemini_first',
    label: 'Gemini First',
    description: 'Route all requests to Gemini. Fall back to DeepSeek, then OpenAI only for web search.',
    icon: <Sparkles className="w-5 h-5 text-accent-primary" />,
  },
  {
    value: 'cost_optimized',
    label: 'Cost Optimized',
    description: 'Prefer DeepSeek for cost savings. Use Gemini for high-quality tasks and OpenAI only for web search.',
    icon: <DollarSign className="w-5 h-5 text-success" />,
  },
  {
    value: 'hybrid',
    label: 'Balanced',
    description: 'Smart routing based on task type: Gemini → DeepSeek → OpenAI (web search only).',
    icon: <Brain className="w-5 h-5 text-info" />,
  },
];

// ── Main component ────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(false);

  const { data: rawSettings, isLoading } = useQuery({
    queryKey: ['superadmin-settings-global'],
    queryFn: () => superadminApi.getGlobalSettings(),
  });

  const [strategy, setStrategy] = useState<AiModelStrategy>('gemini_first');
  const [qualityThreshold, setQualityThreshold] = useState<number>(7);
  const [maxAgentsPerMessage, setMaxAgentsPerMessage] = useState<number>(5);
  const [featureToggles, setFeatureToggles] = useState<FeatureToggles>(DEFAULT_FEATURE_TOGGLES);
  const [creditPricing, setCreditPricing] = useState<CreditPricing>(DEFAULT_CREDIT_PRICING);
  const [hasChanges, setHasChanges] = useState(false);

  // Populate form from fetched data
  useEffect(() => {
    if (!rawSettings) return;
    setStrategy(rawSettings.aiModelStrategy ?? 'gemini_first');
    setQualityThreshold(rawSettings.qualityThreshold ?? 7);
    setMaxAgentsPerMessage(rawSettings.maxAgentsPerMessage ?? 5);
    setFeatureToggles(rawSettings.featureToggles ?? DEFAULT_FEATURE_TOGGLES);
    setCreditPricing(rawSettings.creditPricing ?? DEFAULT_CREDIT_PRICING);
    setHasChanges(false);
  }, [rawSettings]);

  const saveMutation = useMutation({
    mutationFn: () =>
      superadminApi.updateGlobalSettings({
        aiModelStrategy: strategy,
        qualityThreshold,
        maxAgentsPerMessage,
        featureToggles,
        creditPricing,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['superadmin-settings-global'] });
      setHasChanges(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    },
  });

  const markChanged = () => setHasChanges(true);

  if (isLoading) {
    return (
      <div className="p-8">
        <LoadingState message="Loading settings..." />
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Settings"
        description="Platform-wide configuration for AI models, features, and credit pricing"
        actions={
          <div className="flex items-center gap-3">
            {hasChanges && (
              <span className="text-xs text-warning font-medium">Unsaved changes</span>
            )}
            {saved && (
              <span className="flex items-center gap-1 text-xs text-success font-medium">
                <CheckCircle size={14} />
                Saved
              </span>
            )}
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending || !hasChanges}
              className="gap-2"
            >
              <Save size={16} />
              {saveMutation.isPending ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        }
      />

      <div className="space-y-6 mt-2">
        {/* ── Section 1: AI Model Strategy ────────────────────────────────── */}
        <Card className="border-whisper">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-ink">AI Model Strategy</CardTitle>
            <p className="text-xs text-stone">
              Controls how requests are routed across Gemini, DeepSeek, and OpenAI.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {STRATEGY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => { setStrategy(opt.value); markChanged(); }}
                  className={cn(
                    'rounded-lg border p-3 text-left transition-colors',
                    strategy === opt.value
                      ? 'border-accent-primary bg-accent-dim/30'
                      : 'border-whisper bg-paper hover:border-stone/40',
                  )}
                >
                  <div className="mb-2">{opt.icon}</div>
                  <p className="text-sm font-medium text-ink mb-0.5">{opt.label}</p>
                  <p className="text-xs text-stone leading-relaxed">{opt.description}</p>
                </button>
              ))}
            </div>

            {/* Quality threshold slider */}
            <div className="pt-2">
              <Label className="text-xs font-medium text-ink">
                Quality Threshold: <span className="text-accent-primary font-semibold">{qualityThreshold}</span>/10
              </Label>
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={qualityThreshold}
                onChange={(e) => { setQualityThreshold(parseFloat(e.target.value)); markChanged(); }}
                className="w-full mt-2 accent-accent-primary"
              />
              <div className="flex justify-between text-xs text-stone mt-1">
                <span>1 — Permissive</span>
                <span>10 — Strict</span>
              </div>
            </div>

            {/* Max agents per message */}
            <div className="pt-2">
              <Label htmlFor="maxAgentsPerMessage" className="text-xs font-medium text-ink">
                Max Agents Per Message: <span className="text-accent-primary font-semibold">{maxAgentsPerMessage}</span>
              </Label>
              <p className="text-xs text-stone mt-0.5 mb-2">
                Maximum number of agents dispatched per user message. Lower values reduce cost and speed up sessions.
              </p>
              <Input
                id="maxAgentsPerMessage"
                type="number"
                min={1}
                max={10}
                value={maxAgentsPerMessage}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(10, parseInt(e.target.value) || 5));
                  setMaxAgentsPerMessage(val);
                  markChanged();
                }}
                className="h-9 text-sm w-24"
              />
            </div>
          </CardContent>
        </Card>

        {/* ── Section 2: Feature Toggles ──────────────────────────────────── */}
        <Card className="border-whisper">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-ink">Feature Toggles</CardTitle>
            <p className="text-xs text-stone">Enable or disable platform features globally.</p>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {(
                [
                  { key: 'guestSessionsEnabled', label: 'Guest Sessions', description: 'Allow unauthenticated users to start a session' },
                  { key: 'blogEnabled', label: 'Blog', description: 'Show blog section on landing page and enable CMS' },
                  { key: 'startupProgramEnabled', label: 'Startup Program', description: 'Accept startup program applications' },
                  { key: 'autonomousModeEnabled', label: 'Autonomous Mode', description: 'Enable 24/7 background orchestrator for workspace agents' },
                ] as const
              ).map(({ key, label, description }) => (
                <div key={key} className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-ink">{label}</p>
                    <p className="text-xs text-stone">{description}</p>
                  </div>
                  <Switch
                    checked={featureToggles[key] ?? false}
                    onCheckedChange={(checked) => {
                      setFeatureToggles((prev) => ({ ...prev, [key]: checked }));
                      markChanged();
                    }}
                  />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* ── Section 3: Credit Pricing ────────────────────────────────────── */}
        <Card className="border-whisper">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-ink">Credit Pricing</CardTitle>
            <p className="text-xs text-stone">Credits deducted per action. Set to 0 to make free.</p>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(
                [
                  { key: 'perMessage', label: 'Per Message' },
                  { key: 'perDeliverable', label: 'Per Deliverable' },
                  { key: 'perWebSearch', label: 'Per Web Search' },
                  { key: 'perSession', label: 'Per Session Start' },
                  { key: 'welcomeBonus', label: 'Welcome Bonus (New Users)' },
                ] as const
              ).map(({ key, label }) => (
                <div key={key} className="space-y-1.5">
                  <Label htmlFor={key} className="text-xs font-medium text-ink">
                    {label}
                  </Label>
                  <Input
                    id={key}
                    type="number"
                    min={0}
                    step={0.5}
                    value={creditPricing[key] ?? 0}
                    onChange={(e) => {
                      setCreditPricing((prev) => ({
                        ...prev,
                        [key]: parseFloat(e.target.value) || 0,
                      }));
                      markChanged();
                    }}
                    className="h-9 text-sm"
                  />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
