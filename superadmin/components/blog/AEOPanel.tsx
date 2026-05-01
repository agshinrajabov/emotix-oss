'use client';

import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

interface FaqEntry {
  question: string;
  answer: string;
}

interface Props {
  conciseAnswer: string;
  aiSummary: string;
  primaryQuestion: string;
  faqEntries: FaqEntry[];
  onFieldChange: (field: string, value: string) => void;
  onFaqChange: (entries: FaqEntry[]) => void;
}

function AeoScoreBadge({ score }: { score: number }) {
  const colors = [
    'bg-red-100 text-red-700',
    'bg-red-100 text-red-700',
    'bg-yellow-100 text-yellow-700',
    'bg-green-100 text-green-700',
    'bg-green-100 text-green-700',
  ];
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${colors[score] || colors[0]}`}>
      AEO: {score}/4
    </span>
  );
}

export function AEOPanel({
  conciseAnswer,
  aiSummary,
  primaryQuestion,
  faqEntries,
  onFieldChange,
  onFaqChange,
}: Props) {
  const aeoScore =
    [conciseAnswer, aiSummary, primaryQuestion].filter(v => v.trim()).length +
    (faqEntries.length >= 1 ? 1 : 0);

  const addFaq = () => {
    if (faqEntries.length < 10) {
      onFaqChange([...faqEntries, { question: '', answer: '' }]);
    }
  };

  const removeFaq = (i: number) => {
    onFaqChange(faqEntries.filter((_, idx) => idx !== i));
  };

  const updateFaq = (i: number, field: 'question' | 'answer', value: string) => {
    const updated = faqEntries.map((e, idx) => (idx === i ? { ...e, [field]: value } : e));
    onFaqChange(updated);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-gray-900">AI Search Optimization</h3>
        <AeoScoreBadge score={aeoScore} />
      </div>

      <div>
        <Label htmlFor="primaryQuestion">
          Primary Question <span className="text-gray-400 font-normal">(for Speakable schema)</span>
        </Label>
        <Input
          id="primaryQuestion"
          value={primaryQuestion}
          onChange={e => onFieldChange('primaryQuestion', e.target.value)}
          placeholder="e.g. What are AI market research agents?"
          className="mt-1"
          maxLength={255}
        />
        <p className="text-xs text-gray-400 mt-1">
          The main question this post answers. Used in structured data for voice AI.
        </p>
      </div>

      <div>
        <Label htmlFor="conciseAnswer">
          Concise Answer <span className="text-gray-400 font-normal">({conciseAnswer.length}/300)</span>
        </Label>
        <Textarea
          id="conciseAnswer"
          value={conciseAnswer}
          onChange={e => onFieldChange('conciseAnswer', e.target.value)}
          placeholder="A direct 1-2 sentence answer shown as a callout box near the top of the post."
          rows={3}
          className="mt-1"
          maxLength={300}
        />
        <p className="text-xs text-gray-400 mt-1">
          Targets Google featured snippet (position zero). Plain text only — no HTML.
        </p>
      </div>

      <div>
        <Label htmlFor="aiSummary">
          AI Summary <span className="text-gray-400 font-normal">({aiSummary.length}/500)</span>
        </Label>
        <Textarea
          id="aiSummary"
          value={aiSummary}
          onChange={e => onFieldChange('aiSummary', e.target.value)}
          placeholder="A plain-language summary optimized for AI crawlers (ChatGPT, Perplexity, Gemini). Write as a direct answer."
          rows={4}
          className="mt-1"
          maxLength={500}
        />
        <p className="text-xs text-gray-400 mt-1">
          Used as the meta description and in llms:description meta tag for AI citation engines.
        </p>
      </div>

      <div>
        <div className="flex items-center justify-between mb-3">
          <Label>
            FAQ Entries <span className="text-gray-400 font-normal">({faqEntries.length}/10)</span>
          </Label>
          {faqEntries.length < 10 && (
            <Button type="button" variant="outline" size="sm" onClick={addFaq}>
              + Add FAQ
            </Button>
          )}
        </div>

        {faqEntries.length === 0 && (
          <div className="text-center py-6 border-2 border-dashed border-gray-200 rounded-lg">
            <p className="text-sm text-gray-400">
              No FAQ entries yet. Add FAQ entries to generate FAQPage JSON-LD schema.
            </p>
            <Button type="button" variant="outline" size="sm" onClick={addFaq} className="mt-2">
              + Add First FAQ
            </Button>
          </div>
        )}

        <div className="space-y-4">
          {faqEntries.map((faq, i) => (
            <div key={i} className="border border-gray-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-500">FAQ #{i + 1}</span>
                <button
                  type="button"
                  onClick={() => removeFaq(i)}
                  className="text-xs text-red-500 hover:text-red-700"
                >
                  Remove
                </button>
              </div>
              <div>
                <Label className="text-xs">Question</Label>
                <Input
                  value={faq.question}
                  onChange={e => updateFaq(i, 'question', e.target.value)}
                  placeholder="Question..."
                  className="mt-1"
                  maxLength={255}
                />
              </div>
              <div>
                <Label className="text-xs">Answer</Label>
                <Textarea
                  value={faq.answer}
                  onChange={e => updateFaq(i, 'answer', e.target.value)}
                  placeholder="Answer..."
                  rows={3}
                  className="mt-1"
                  maxLength={2000}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
