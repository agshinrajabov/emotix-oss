/**
 * BlogSeoAnalyzer
 *
 * Pure TypeScript SEO/AEO analyzer — zero npm dependencies.
 * Uses regex for HTML parsing (server-side; no DOMParser available in Node).
 */

// ---------------------------------------------------------------------------
// Public interfaces
// ---------------------------------------------------------------------------

export interface SeoCheck {
  id: string;
  label: string;
  pass: boolean;
  hint: string;
}

export interface SeoAnalysisInput {
  title: string;
  content: string; // HTML
  slug: string;
  metaDescription?: string | null;
  focusKeyphrase?: string | null;
  metaTitle?: string | null;
  faqEntries?: { question: string; answer: string }[];
  conciseAnswer?: string | null;
  aiSummary?: string | null;
  primaryQuestion?: string | null;
}

export interface SeoAnalysisResult {
  seoScore: number; // 0-100
  aeoScore: number; // 0-4
  checks: SeoCheck[];
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Remove all HTML tags and collapse whitespace to single spaces. */
function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Alias of stripHtml — returns plain text from HTML. */
function extractText(html: string): string {
  return stripHtml(html);
}

/** Split plain text into sentences on `. `, `! `, `? ` boundaries. */
function getSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Split plain text into word tokens. */
function getWords(text: string): string[] {
  return text.split(/\s+/).filter((w) => w.length > 0);
}

/** Extract content of all <p> elements as plain text strings. */
function getParagraphs(html: string): string[] {
  const paragraphs: string[] = [];
  const re = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const text = stripHtml(match[1]).trim();
    if (text.length > 0) {
      paragraphs.push(text);
    }
  }
  return paragraphs;
}

/** Extract text content of all H2/H3/H4 elements. */
function getHeadings(html: string): string[] {
  const headings: string[] = [];
  const re = /<h[234][^>]*>([\s\S]*?)<\/h[234]>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const text = stripHtml(match[1]).trim();
    if (text.length > 0) {
      headings.push(text);
    }
  }
  return headings;
}

/** Extract all <img> tags and their alt attributes. */
function getImages(html: string): { src: string; alt: string }[] {
  const images: { src: string; alt: string }[] = [];
  const re = /<img([^>]*)>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const attrs = match[1];
    const srcMatch = /src=["']([^"']*)["']/i.exec(attrs);
    const altMatch = /alt=["']([^"']*)["']/i.exec(attrs);
    images.push({
      src: srcMatch ? srcMatch[1] : '',
      alt: altMatch ? altMatch[1] : '',
    });
  }
  return images;
}

/** Extract all href values from <a> tags. */
function getLinks(html: string): string[] {
  const links: string[] = [];
  const re = /<a\s[^>]*href=["']([^"']*)["'][^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    links.push(match[1]);
  }
  return links;
}

/** Normalize a keyphrase to lowercase trimmed string. */
function normalizeKeyphrase(kp: string): string {
  return kp.toLowerCase().trim();
}

/** Case-insensitive substring check. */
function keyphraseInText(text: string, kp: string): boolean {
  return text.toLowerCase().includes(kp.toLowerCase());
}

// ---------------------------------------------------------------------------
// Passive-voice helpers
// ---------------------------------------------------------------------------

const PASSIVE_AUXILIARIES = new Set([
  'was', 'were', 'is', 'are', 'been', 'being', 'be', 'am',
  'get', 'got', 'gotten',
]);

const IRREGULAR_PAST_PARTICIPLES = new Set([
  'done', 'gone', 'seen', 'known', 'written', 'given', 'made', 'taken',
  'found', 'said', 'told', 'thought', 'brought', 'built', 'bought', 'caught',
  'felt', 'held', 'kept', 'left', 'lost', 'met', 'paid', 'put', 'ran',
  'sent', 'set', 'shown', 'sold', 'spent', 'stood', 'taught', 'won',
]);

/** Returns true if a word looks like a past participle. */
function isPastParticiple(word: string): boolean {
  const w = word.toLowerCase();
  if (IRREGULAR_PAST_PARTICIPLES.has(w)) return true;
  if (w.endsWith('ed') || w.endsWith('en')) return true;
  return false;
}

/** Detect passive voice in a sentence using the auxiliary + participle heuristic. */
function hasPassiveVoice(sentence: string): boolean {
  const words = sentence.toLowerCase().split(/\s+/).filter((w) => w.length > 0);
  for (let i = 0; i < words.length; i++) {
    const bare = words[i].replace(/[^a-z]/g, '');
    if (PASSIVE_AUXILIARIES.has(bare)) {
      // look up to 5 words ahead for a past participle
      for (let j = i + 1; j <= i + 5 && j < words.length; j++) {
        const candidate = words[j].replace(/[^a-z]/g, '');
        if (candidate.length > 2 && isPastParticiple(candidate)) {
          return true;
        }
      }
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Transition words
// ---------------------------------------------------------------------------

const TRANSITION_WORDS: string[] = [
  'also', 'additionally', 'furthermore', 'moreover', 'besides', 'in addition',
  'first', 'second', 'third', 'finally', 'next', 'then', 'after that',
  'subsequently', 'previously', 'however', 'but', 'yet', 'although', 'though',
  'nevertheless', 'nonetheless', 'on the other hand', 'in contrast',
  'conversely', 'meanwhile', 'because', 'since', 'therefore', 'thus',
  'consequently', 'as a result', 'for this reason', 'due to', 'hence',
  'for example', 'for instance', 'such as', 'specifically', 'in particular',
  'to illustrate', 'in fact', 'indeed', 'certainly', 'above all',
  'most importantly', 'especially', 'in summary', 'in conclusion',
  'to summarize', 'overall', 'in brief', 'in short', 'similarly', 'likewise',
  'in the same way', 'at the same time', 'while', 'as well as',
];

function hasTransitionWord(sentence: string): boolean {
  const lower = sentence.toLowerCase();
  for (const tw of TRANSITION_WORDS) {
    if (lower.includes(tw)) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Subheading distribution helper
// ---------------------------------------------------------------------------

/**
 * Split raw HTML into text sections between H2/H3/H4 tags,
 * then count words in each section.
 */
function getWordCountsBetweenHeadings(html: string): number[] {
  // Split on heading tags (both opening and closing) — keep the delimiters
  const parts = html.split(/(<h[234][^>]*>[\s\S]*?<\/h[234]>)/gi);
  const wordCounts: number[] = [];
  let buffer = '';

  for (const part of parts) {
    if (/^<h[234]/i.test(part)) {
      // Flush accumulated non-heading content
      if (buffer.trim().length > 0) {
        const wc = getWords(stripHtml(buffer)).length;
        if (wc > 0) wordCounts.push(wc);
      }
      buffer = '';
    } else {
      buffer += part;
    }
  }
  // Flush trailing content after last heading (or entire content if no headings)
  if (buffer.trim().length > 0) {
    const wc = getWords(stripHtml(buffer)).length;
    if (wc > 0) wordCounts.push(wc);
  }

  return wordCounts;
}

// ---------------------------------------------------------------------------
// Main analyzer class
// ---------------------------------------------------------------------------

export class BlogSeoAnalyzer {
  /**
   * Analyze a blog post's SEO and AEO quality.
   *
   * @param input - Post fields needed for analysis
   * @returns Scores and granular check results
   */
  static analyze(input: SeoAnalysisInput): SeoAnalysisResult {
    const {
      title,
      content,
      slug,
      metaDescription,
      focusKeyphrase,
      faqEntries,
      conciseAnswer,
      aiSummary,
      primaryQuestion,
    } = input;

    const hasKeyphrase = Boolean(focusKeyphrase && focusKeyphrase.trim().length > 0);
    const kp = hasKeyphrase ? normalizeKeyphrase(focusKeyphrase!) : '';

    const plainText = extractText(content);
    const sentences = getSentences(plainText);
    const paragraphs = getParagraphs(content);
    const headings = getHeadings(content);
    const images = getImages(content);
    const links = getLinks(content);
    const words = getWords(plainText);
    const wordCount = words.length;

    const noKpHint = 'Enter a focus keyphrase to analyze keyphrase-related checks.';

    // -----------------------------------------------------------------------
    // SEO check builders
    // -----------------------------------------------------------------------

    const checks: SeoCheck[] = [];

    // 1. Keyphrase in title
    if (!hasKeyphrase) {
      checks.push({
        id: 'keyphrase-in-title',
        label: 'Keyphrase in SEO title',
        pass: false,
        hint: noKpHint,
      });
    } else {
      checks.push({
        id: 'keyphrase-in-title',
        label: 'Keyphrase in SEO title',
        pass: keyphraseInText(title, kp),
        hint: 'Add your focus keyphrase to the SEO title.',
      });
    }

    // 2. Keyphrase in intro (first 10% of plain text)
    if (!hasKeyphrase) {
      checks.push({
        id: 'keyphrase-in-intro',
        label: 'Keyphrase in introduction',
        pass: false,
        hint: noKpHint,
      });
    } else {
      const introLength = Math.max(1, Math.floor(plainText.length * 0.1));
      const intro = plainText.slice(0, introLength);
      checks.push({
        id: 'keyphrase-in-intro',
        label: 'Keyphrase in introduction',
        pass: keyphraseInText(intro, kp),
        hint: 'Use your keyphrase in the first paragraph of your content.',
      });
    }

    // 3. Keyphrase density (0.5%–2.5%)
    if (!hasKeyphrase) {
      checks.push({
        id: 'keyphrase-density',
        label: 'Keyphrase density',
        pass: false,
        hint: noKpHint,
      });
    } else {
      let kpCount = 0;
      if (wordCount > 0) {
        const lowerText = plainText.toLowerCase();
        const lowerKp = kp;
        let searchFrom = 0;
        while (true) {
          const idx = lowerText.indexOf(lowerKp, searchFrom);
          if (idx === -1) break;
          kpCount++;
          searchFrom = idx + lowerKp.length;
        }
      }
      const kpWords = kp.split(/\s+/).filter((w) => w.length > 0).length;
      const density = wordCount > 0 ? (kpCount * kpWords) / wordCount : 0;
      checks.push({
        id: 'keyphrase-density',
        label: 'Keyphrase density',
        pass: density >= 0.005 && density <= 0.025,
        hint: 'Use your keyphrase more naturally throughout the text (aim for 0.5–2.5%).',
      });
    }

    // 4. Keyphrase in slug
    if (!hasKeyphrase) {
      checks.push({
        id: 'keyphrase-in-slug',
        label: 'Keyphrase in slug',
        pass: false,
        hint: noKpHint,
      });
    } else {
      const kpWords = kp.split(/\s+/).filter((w) => w.length > 0);
      const slugLower = slug.toLowerCase();
      const allWordsInSlug = kpWords.every((word) => slugLower.includes(word));
      checks.push({
        id: 'keyphrase-in-slug',
        label: 'Keyphrase in slug',
        pass: allWordsInSlug,
        hint: 'Include your focus keyphrase in the post URL slug.',
      });
    }

    // 5. Keyphrase in meta description
    if (!hasKeyphrase) {
      checks.push({
        id: 'keyphrase-in-meta-description',
        label: 'Keyphrase in meta description',
        pass: false,
        hint: noKpHint,
      });
    } else {
      const metaDesc = metaDescription ?? '';
      checks.push({
        id: 'keyphrase-in-meta-description',
        label: 'Keyphrase in meta description',
        pass: metaDesc.length > 0 && keyphraseInText(metaDesc, kp),
        hint: 'Add your focus keyphrase to the meta description.',
      });
    }

    // 6. Keyphrase in subheading
    if (!hasKeyphrase) {
      checks.push({
        id: 'keyphrase-in-subheading',
        label: 'Keyphrase in subheading',
        pass: false,
        hint: noKpHint,
      });
    } else {
      const anyHeadingHasKp = headings.some((h) => keyphraseInText(h, kp));
      checks.push({
        id: 'keyphrase-in-subheading',
        label: 'Keyphrase in subheading',
        pass: anyHeadingHasKp,
        hint: 'Use your keyphrase in at least one subheading (H2, H3, or H4).',
      });
    }

    // 7. Sentence length (≤25% exceed 20 words)
    {
      const longSentences = sentences.filter((s) => getWords(s).length > 20);
      const ratio = sentences.length > 0 ? longSentences.length / sentences.length : 0;
      checks.push({
        id: 'sentence-length',
        label: 'Sentence length',
        pass: ratio <= 0.25,
        hint: 'Break up long sentences — aim for under 20 words per sentence.',
      });
    }

    // 8. Passive voice (≤10% of sentences)
    {
      const passiveSentences = sentences.filter(hasPassiveVoice);
      const ratio = sentences.length > 0 ? passiveSentences.length / sentences.length : 0;
      checks.push({
        id: 'passive-voice',
        label: 'Passive voice use',
        pass: ratio <= 0.1,
        hint: 'Reduce passive voice — write more active, direct sentences.',
      });
    }

    // 9. Paragraph length (≤25% exceed 150 words)
    {
      const longParas = paragraphs.filter((p) => getWords(p).length > 150);
      const ratio = paragraphs.length > 0 ? longParas.length / paragraphs.length : 0;
      checks.push({
        id: 'paragraph-length',
        label: 'Paragraph length',
        pass: ratio <= 0.25,
        hint: 'Break up long paragraphs — aim for under 150 words per paragraph.',
      });
    }

    // 10. Transition words (≥20% of sentences)
    {
      const transitionSentences = sentences.filter(hasTransitionWord);
      const ratio = sentences.length > 0 ? transitionSentences.length / sentences.length : 0;
      checks.push({
        id: 'transition-words',
        label: 'Transition words',
        pass: ratio >= 0.2,
        hint: 'Use more transition words to improve text flow (aim for 20% of sentences).',
      });
    }

    // 11. Subheading distribution (no section > 300 words)
    {
      const sectionWordCounts = getWordCountsBetweenHeadings(content);
      const hasLongSection = sectionWordCounts.some((wc) => wc > 300);
      checks.push({
        id: 'subheading-distribution',
        label: 'Subheading distribution',
        pass: !hasLongSection,
        hint: 'Add subheadings to break up long sections — no block should exceed 300 words.',
      });
    }

    // 12. Image alt text
    {
      const allHaveAlt = images.length === 0 || images.every((img) => img.alt.trim().length > 0);
      checks.push({
        id: 'image-alt-text',
        label: 'Image alt attributes',
        pass: allHaveAlt,
        hint: 'Add alt text to all images for accessibility and SEO.',
      });
    }

    // 13. Internal + external links
    {
      const internalLinks = links.filter((href) => href.includes('emotix.co'));
      const externalLinks = links.filter(
        (href) => href.startsWith('http') && !href.includes('emotix.co'),
      );
      checks.push({
        id: 'links',
        label: 'Internal and external links',
        pass: internalLinks.length >= 1 && externalLinks.length >= 1,
        hint: 'Add at least one internal link to emotix.co and one external link.',
      });
    }

    // -----------------------------------------------------------------------
    // SEO score calculation
    // -----------------------------------------------------------------------

    const keyphraseCheckIds = new Set([
      'keyphrase-in-title',
      'keyphrase-in-intro',
      'keyphrase-density',
      'keyphrase-in-slug',
      'keyphrase-in-meta-description',
      'keyphrase-in-subheading',
    ]);

    let applicableCount = 0;
    let passedCount = 0;

    for (const check of checks) {
      if (!hasKeyphrase && keyphraseCheckIds.has(check.id)) {
        // Skipped — not applicable
        continue;
      }
      applicableCount++;
      if (check.pass) passedCount++;
    }

    const seoScore =
      applicableCount > 0 ? Math.min(100, Math.round((passedCount / applicableCount) * 100)) : 0;

    // -----------------------------------------------------------------------
    // AEO checks (4 total)
    // -----------------------------------------------------------------------

    let aeoScore = 0;

    if (conciseAnswer && conciseAnswer.trim().length > 0) aeoScore++;
    if (faqEntries && faqEntries.length >= 1) aeoScore++;
    if (aiSummary && aiSummary.trim().length > 0) aeoScore++;
    if (primaryQuestion && primaryQuestion.trim().length > 0) aeoScore++;

    return { seoScore, aeoScore, checks };
  }
}
