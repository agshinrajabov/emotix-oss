'use client';

import { useSEOAnalysis } from './useSEOAnalysis';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface Props {
  title: string;
  content: string;
  slug: string;
  metaTitle: string;
  metaDescription: string;
  focusKeyphrase: string;
  canonicalUrl: string;
  robotsDirective: string;
  onSeoFieldChange: (field: string, value: string) => void;
}

function ScoreBadge({ score }: { score: number }) {
  const color = score >= 70
    ? 'bg-green-100 text-green-800'
    : score >= 40
    ? 'bg-yellow-100 text-yellow-800'
    : 'bg-red-100 text-red-800';
  const dotColor = score >= 70 ? 'bg-green-500' : score >= 40 ? 'bg-yellow-500' : 'bg-red-500';
  const label = score >= 70 ? 'Good' : score >= 40 ? 'OK' : 'Needs Work';
  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold ${color}`}>
      <span className={`w-2 h-2 rounded-full ${dotColor}`} />
      {score}/100 — {label}
    </span>
  );
}

function CheckRow({ check }: { check: { id: string; label: string; pass: boolean; hint: string } }) {
  return (
    <div className="flex items-start gap-2.5 py-2 border-b border-gray-50 last:border-0">
      <span className={`mt-0.5 text-base ${check.pass ? 'text-green-500' : 'text-red-500'}`}>
        {check.pass ? '✓' : '✗'}
      </span>
      <div>
        <p className={`text-sm font-medium ${check.pass ? 'text-gray-700' : 'text-gray-900'}`}>
          {check.label}
        </p>
        {!check.pass && (
          <p className="text-xs text-gray-500 mt-0.5">{check.hint}</p>
        )}
      </div>
    </div>
  );
}

function MetaTitleBar({ value }: { value: string }) {
  const px = value.length * 9.4;
  const pct = Math.min(100, (px / 565) * 100);
  const good = px >= 285 && px <= 565;
  return (
    <div className="mt-1.5">
      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${good ? 'bg-green-500' : 'bg-red-400'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-xs text-gray-400 mt-0.5">
        {value.length} chars · ~{Math.round(px)}px {good ? '✓ Good' : '(285–565px ideal)'}
      </p>
    </div>
  );
}

export function SEOAnalysisPanel({
  title,
  content,
  slug,
  metaTitle,
  metaDescription,
  focusKeyphrase,
  canonicalUrl,
  robotsDirective,
  onSeoFieldChange,
}: Props) {
  const { seoScore, checks } = useSEOAnalysis({
    title,
    content,
    slug,
    metaTitle,
    metaDescription,
    focusKeyphrase,
  });

  return (
    <div className="space-y-6">
      {/* Score */}
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-gray-900">SEO Analysis</h3>
        <ScoreBadge score={seoScore} />
      </div>

      {/* Focus keyphrase */}
      <div>
        <Label htmlFor="focusKeyphrase">Focus Keyphrase</Label>
        <Input
          id="focusKeyphrase"
          value={focusKeyphrase}
          onChange={e => onSeoFieldChange('focusKeyphrase', e.target.value)}
          placeholder="e.g. AI market research agents"
          className="mt-1"
        />
        <p className="text-xs text-gray-400 mt-1">The main keyword you want this post to rank for.</p>
      </div>

      {/* Meta title */}
      <div>
        <Label htmlFor="metaTitle">
          Meta Title <span className="text-gray-400 font-normal">({metaTitle.length}/70)</span>
        </Label>
        <Input
          id="metaTitle"
          value={metaTitle}
          onChange={e => onSeoFieldChange('metaTitle', e.target.value)}
          maxLength={70}
          className="mt-1"
        />
        <MetaTitleBar value={metaTitle} />
      </div>

      {/* Meta description */}
      <div>
        <Label htmlFor="metaDescription">
          Meta Description{' '}
          <span
            className={`font-normal ${
              metaDescription.length > 155
                ? 'text-red-500'
                : metaDescription.length > 70
                ? 'text-green-500'
                : 'text-gray-400'
            }`}
          >
            ({metaDescription.length}/160)
          </span>
        </Label>
        <Textarea
          id="metaDescription"
          value={metaDescription}
          onChange={e => onSeoFieldChange('metaDescription', e.target.value)}
          maxLength={160}
          rows={3}
          className="mt-1"
          placeholder="Brief description for search engines (70–155 chars ideal)"
        />
      </div>

      {/* Canonical URL */}
      <div>
        <Label htmlFor="canonicalUrl">
          Canonical URL <span className="text-gray-400 font-normal">(optional)</span>
        </Label>
        <Input
          id="canonicalUrl"
          value={canonicalUrl}
          onChange={e => onSeoFieldChange('canonicalUrl', e.target.value)}
          placeholder="https://emotix.co/blog/..."
          className="mt-1"
        />
      </div>

      {/* Robots directive */}
      <div>
        <Label htmlFor="robotsDirective">Robots</Label>
        <select
          id="robotsDirective"
          value={robotsDirective}
          onChange={e => onSeoFieldChange('robotsDirective', e.target.value)}
          className="mt-1 w-full rounded-md border border-gray-200 px-3 py-2 text-sm"
        >
          <option value="index,follow">index, follow</option>
          <option value="noindex,follow">noindex, follow</option>
          <option value="index,nofollow">index, nofollow</option>
          <option value="noindex,nofollow">noindex, nofollow</option>
        </select>
      </div>

      {/* Checklist */}
      <div>
        <h4 className="text-sm font-semibold text-gray-700 mb-2">Checks</h4>
        <div className="rounded-lg border border-gray-100 bg-white px-3 divide-y divide-gray-50">
          {checks.map(check => (
            <CheckRow key={check.id} check={check} />
          ))}
        </div>
      </div>
    </div>
  );
}
