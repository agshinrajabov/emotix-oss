'use client';

import { useEffect, useRef, useState } from 'react';

export interface SeoCheck {
  id: string;
  label: string;
  pass: boolean;
  hint: string;
}

export interface SeoAnalysisResult {
  seoScore: number;
  aeoScore: number;
  checks: SeoCheck[];
}

interface SeoInput {
  title: string;
  content: string;
  slug: string;
  metaDescription?: string;
  focusKeyphrase?: string;
  metaTitle?: string;
  faqEntries?: { question: string; answer: string }[];
  conciseAnswer?: string;
  aiSummary?: string;
  primaryQuestion?: string;
}

const TRANSITION_WORDS = [
  'also', 'additionally', 'furthermore', 'moreover', 'besides', 'in addition',
  'first', 'second', 'third', 'finally', 'next', 'then', 'after that',
  'subsequently', 'previously', 'however', 'but', 'yet', 'although', 'though',
  'nevertheless', 'nonetheless', 'on the other hand', 'in contrast', 'conversely',
  'meanwhile', 'because', 'since', 'therefore', 'thus', 'consequently',
  'as a result', 'for this reason', 'due to', 'hence', 'for example',
  'for instance', 'such as', 'specifically', 'in particular', 'to illustrate',
  'in fact', 'indeed', 'certainly', 'above all', 'most importantly', 'especially',
  'in summary', 'in conclusion', 'to summarize', 'overall', 'in brief', 'in short',
  'similarly', 'likewise', 'in the same way', 'at the same time', 'while', 'as well as',
];

const PASSIVE_AUXILIARIES = ['was', 'were', 'is', 'are', 'been', 'being', 'be', 'am', 'get', 'got', 'gotten'];
const IRREGULAR_PAST_PARTICIPLES = new Set([
  'done', 'gone', 'seen', 'known', 'written', 'given', 'made', 'taken', 'found',
  'said', 'told', 'thought', 'brought', 'built', 'bought', 'caught', 'felt', 'held',
  'kept', 'left', 'lost', 'met', 'paid', 'put', 'ran', 'sent', 'set', 'shown',
  'sold', 'spent', 'stood', 'taught', 'won',
]);

function isPastParticiple(word: string): boolean {
  return word.endsWith('ed') || word.endsWith('en') || IRREGULAR_PAST_PARTICIPLES.has(word.toLowerCase());
}

function hasPassiveVoice(sentence: string): boolean {
  const words = sentence.toLowerCase().split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    if (PASSIVE_AUXILIARIES.includes(words[i])) {
      for (let j = i + 1; j <= Math.min(i + 5, words.length - 1); j++) {
        if (isPastParticiple(words[j])) return true;
      }
    }
  }
  return false;
}

function analyze(input: SeoInput): SeoAnalysisResult {
  const parser = new DOMParser();
  const doc = parser.parseFromString(input.content || '', 'text/html');
  const plainText = (doc.body?.textContent || '').replace(/\s+/g, ' ').trim();
  const words = plainText.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  const sentences = plainText.split(/[.!?]+/).map(s => s.trim()).filter(Boolean);
  const paragraphs = Array.from(doc.querySelectorAll('p')).map(p => (p.textContent || '').trim()).filter(Boolean);
  const headings = Array.from(doc.querySelectorAll('h2, h3, h4')).map(h => (h.textContent || '').toLowerCase());
  const images = Array.from(doc.querySelectorAll('img'));
  const links = Array.from(doc.querySelectorAll('a[href]')).map(a => a.getAttribute('href') || '');

  const kp = (input.focusKeyphrase || '').toLowerCase().trim();
  const hasKp = kp.length > 0;

  const checks: SeoCheck[] = [];

  // 1. Keyphrase in title
  checks.push({
    id: 'keyphrase-in-title',
    label: 'Keyphrase in SEO title',
    pass: hasKp ? input.title.toLowerCase().includes(kp) : false,
    hint: hasKp ? 'Add your focus keyphrase to the SEO title.' : 'Enter a focus keyphrase to enable this check.',
  });

  // 2. Keyphrase in intro (first 10%)
  const introText = plainText.slice(0, Math.max(1, Math.floor(plainText.length * 0.1))).toLowerCase();
  checks.push({
    id: 'keyphrase-in-intro',
    label: 'Keyphrase in introduction',
    pass: hasKp ? introText.includes(kp) : false,
    hint: hasKp ? 'Use your keyphrase in the first paragraph of your content.' : 'Enter a focus keyphrase to enable this check.',
  });

  // 3. Keyphrase density (0.5%–2.5%)
  const kpWords = kp.split(/\s+/).filter(Boolean);
  let kpCount = 0;
  if (hasKp && wordCount > 0) {
    const lowerWords = words.map(w => w.toLowerCase().replace(/[^a-z]/g, ''));
    for (let i = 0; i <= lowerWords.length - kpWords.length; i++) {
      if (kpWords.every((kpw, j) => lowerWords[i + j] === kpw)) kpCount++;
    }
  }
  const density = wordCount > 0 ? (kpCount / wordCount) * 100 : 0;
  checks.push({
    id: 'keyphrase-density',
    label: 'Keyphrase density (0.5%–2.5%)',
    pass: hasKp ? (density >= 0.5 && density <= 2.5) : false,
    hint: hasKp
      ? `Current density: ${density.toFixed(1)}%. Use your keyphrase more naturally (aim for 0.5–2.5%).`
      : 'Enter a focus keyphrase to enable this check.',
  });

  // 4. Keyphrase in slug
  const slugKp = kp.replace(/\s+/g, '-');
  checks.push({
    id: 'keyphrase-in-slug',
    label: 'Keyphrase in slug',
    pass: hasKp ? input.slug.toLowerCase().includes(slugKp) : false,
    hint: hasKp ? 'Include your focus keyphrase in the post URL slug.' : 'Enter a focus keyphrase to enable this check.',
  });

  // 5. Keyphrase in meta description
  checks.push({
    id: 'keyphrase-in-meta-description',
    label: 'Keyphrase in meta description',
    pass: hasKp && (input.metaDescription || '').toLowerCase().includes(kp),
    hint: hasKp ? 'Add your focus keyphrase to the meta description.' : 'Enter a focus keyphrase to enable this check.',
  });

  // 6. Keyphrase in subheading
  checks.push({
    id: 'keyphrase-in-subheading',
    label: 'Keyphrase in subheading',
    pass: hasKp ? headings.some(h => h.includes(kp)) : false,
    hint: hasKp ? 'Use your keyphrase in at least one subheading (H2, H3, or H4).' : 'Enter a focus keyphrase to enable this check.',
  });

  // 7. Sentence length
  const longSentences = sentences.filter(s => s.split(/\s+/).length > 20).length;
  const sentenceLengthPass = sentences.length === 0 || (longSentences / sentences.length) <= 0.25;
  checks.push({
    id: 'sentence-length',
    label: 'Sentence length',
    pass: sentenceLengthPass,
    hint: 'Break up long sentences — aim for under 20 words per sentence.',
  });

  // 8. Passive voice
  const passiveSentences = sentences.filter(hasPassiveVoice).length;
  const passivePass = sentences.length === 0 || (passiveSentences / sentences.length) <= 0.1;
  checks.push({
    id: 'passive-voice',
    label: 'Passive voice usage',
    pass: passivePass,
    hint: 'Reduce passive voice — write more active, direct sentences.',
  });

  // 9. Paragraph length
  const longParas = paragraphs.filter(p => p.split(/\s+/).length > 150).length;
  const paraPass = paragraphs.length === 0 || (longParas / paragraphs.length) <= 0.25;
  checks.push({
    id: 'paragraph-length',
    label: 'Paragraph length',
    pass: paraPass,
    hint: 'Break up long paragraphs — aim for under 150 words per paragraph.',
  });

  // 10. Transition words
  const transitionSentences = sentences.filter(s => {
    const sl = s.toLowerCase();
    return TRANSITION_WORDS.some(
      tw => sl.startsWith(tw) || sl.includes(` ${tw} `) || sl.includes(` ${tw},`)
    );
  }).length;
  const transitionPass = sentences.length === 0 || (transitionSentences / sentences.length) >= 0.2;
  checks.push({
    id: 'transition-words',
    label: 'Transition words',
    pass: transitionPass,
    hint: 'Use more transition words to improve text flow (aim for 20% of sentences).',
  });

  // 11. Subheading distribution (no 300-word block without heading)
  let subheadingPass = true;
  const contentHtml = input.content || '';
  const sections = contentHtml.split(/<h[2-4][^>]*>/i);
  for (const section of sections.slice(1)) {
    const sectionDoc = parser.parseFromString(section, 'text/html');
    const sectionText = (sectionDoc.body?.textContent || '').replace(/\s+/g, ' ').trim();
    if (sectionText.split(/\s+/).length > 300) {
      subheadingPass = false;
      break;
    }
  }
  checks.push({
    id: 'subheading-distribution',
    label: 'Subheading distribution',
    pass: subheadingPass,
    hint: 'Add subheadings to break up long sections — no block should exceed 300 words.',
  });

  // 12. Image alt text
  const allImgsHaveAlt = images.every(img => (img.getAttribute('alt') || '').trim().length > 0);
  checks.push({
    id: 'image-alt-text',
    label: 'Image alt text',
    pass: images.length === 0 || allImgsHaveAlt,
    hint: 'Add alt text to all images for accessibility and SEO.',
  });

  // 13. Links
  const internalLinks = links.filter(h => h.includes('emotix.co'));
  const externalLinks = links.filter(h => h.startsWith('http') && !h.includes('emotix.co'));
  checks.push({
    id: 'links',
    label: 'Internal & outbound links',
    pass: internalLinks.length >= 1 && externalLinks.length >= 1,
    hint: 'Add at least one internal link to emotix.co and one external link.',
  });

  // Score
  const passed = checks.filter(c => c.pass).length;
  const seoScore = checks.length > 0 ? Math.round((passed / checks.length) * 100) : 0;

  // AEO score
  let aeoScore = 0;
  if ((input.conciseAnswer || '').trim().length > 0) aeoScore++;
  if ((input.faqEntries || []).length >= 1) aeoScore++;
  if ((input.aiSummary || '').trim().length > 0) aeoScore++;
  if ((input.primaryQuestion || '').trim().length > 0) aeoScore++;

  return { seoScore, aeoScore, checks };
}

export function useSEOAnalysis(input: SeoInput): SeoAnalysisResult {
  const [result, setResult] = useState<SeoAnalysisResult>({ seoScore: 0, aeoScore: 0, checks: [] });
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (typeof window !== 'undefined') {
        setResult(analyze(input));
      }
    }, 800);
    return () => clearTimeout(timerRef.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    input.title,
    input.content,
    input.slug,
    input.metaDescription,
    input.focusKeyphrase,
    input.metaTitle,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    JSON.stringify(input.faqEntries),
    input.conciseAnswer,
    input.aiSummary,
    input.primaryQuestion,
  ]);

  return result;
}
