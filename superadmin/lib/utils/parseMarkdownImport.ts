import { marked } from 'marked';

export interface FaqEntry {
  question: string;
  answer: string;
}

export interface ParsedMarkdownImport {
  // Core
  title: string;
  slug: string;
  excerpt: string;
  content: string; // HTML
  coverImageAlt: string;
  // SEO
  metaTitle: string;
  metaDescription: string;
  focusKeyphrase: string;
  canonicalUrl: string;
  // AEO
  primaryQuestion: string;
  conciseAnswer: string;
  aiSummary: string;
  faqEntries: FaqEntry[];
  // Social
  ogTitle: string;
  ogDescription: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function extractYamlFrontmatter(text: string): { meta: Record<string, string>; body: string } {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: text };

  const meta: Record<string, string> = {};
  for (const line of match[1].split('\n')) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim();
    const val = line.slice(colonIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (key && val) meta[key] = val;
  }
  return { meta, body: match[2] };
}

function extractYamlBlock(text: string): Record<string, string> {
  const result: Record<string, string> = {};

  // Handle multi-line values (indented continuation lines)
  const lines = text.split('\n');
  let currentKey = '';
  let currentVal: string[] = [];

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;

    const colonIdx = line.indexOf(':');
    // New key: not indented
    if (colonIdx > 0 && !line.startsWith(' ') && !line.startsWith('\t')) {
      if (currentKey) {
        result[currentKey] = currentVal.join(' ').replace(/^["'>|]|["']$/g, '').trim();
      }
      currentKey = line.slice(0, colonIdx).trim();
      const rawVal = line.slice(colonIdx + 1).trim();
      // Multi-line block indicators > or |
      currentVal = rawVal && rawVal !== '>' && rawVal !== '|' ? [rawVal] : [];
    } else if (currentKey && (line.startsWith(' ') || line.startsWith('\t'))) {
      // Continuation of multi-line value
      currentVal.push(line.trim());
    }
  }
  if (currentKey) {
    result[currentKey] = currentVal.join(' ').replace(/^["'>|]|["']$/g, '').trim();
  }

  return result;
}

function extractSection(text: string, heading: string): string {
  const escapedHeading = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`#{1,3}\\s*${escapedHeading}[\\s\\S]*?(?=\\n#{1,3}\\s|$)`, 'i');
  const match = text.match(regex);
  return match ? match[0] : '';
}

function extractFencedBlock(text: string, lang = ''): string {
  const fence = lang
    ? new RegExp('```' + lang + '\\r?\\n([\\s\\S]*?)```', 'i')
    : /```[\w]*\r?\n([\s\S]*?)```/;
  const match = text.match(fence);
  return match ? match[1].trim() : '';
}

function extractBlogBody(text: string): string {
  // Look for ## 6. Blog post body / ## 6. Blog post with a fenced markdown block inside
  const sectionMatch = text.match(/##\s*6\..*?\n([\s\S]*?)(?=\n##\s*7\.|$)/i);
  const sectionText = sectionMatch ? sectionMatch[1] : text;

  // Try to find a ```markdown fenced block inside the section
  const mdBlock = extractFencedBlock(sectionText, 'markdown');
  if (mdBlock) return mdBlock;

  // Try any fenced block in the section
  const anyBlock = extractFencedBlock(sectionText);
  if (anyBlock) return anyBlock;

  // Fall back to the raw section content — strip trailing section separators (---)
  return sectionText.trim().replace(/\n---\s*$/g, '').trim();
}

function parseFaqEntries(text: string): FaqEntry[] {
  const entries: FaqEntry[] = [];

  // Pattern 1: **Q: ...** \n A: ...
  const pattern1 = /\*\*Q(?:\d+)?:?\*\*\s*([^\n]+)\n+(?:\*\*A(?:\d+)?:?\*\*\s*)?([^\n]+(?:\n(?!\*\*Q)[^\n]+)*)/gi;
  let match;
  while ((match = pattern1.exec(text)) !== null) {
    const q = match[1].trim();
    const a = match[2].trim();
    if (q && a) entries.push({ question: q, answer: a });
  }
  if (entries.length > 0) return entries;

  // Pattern 2: **Q: question** followed by A: answer on next lines
  const lines = text.split('\n');
  let i = 0;
  while (i < lines.length) {
    const qMatch = lines[i].match(/^\*\*(?:Q\d*:?\s*)?(.*?)\*\*\s*$/);
    if (qMatch) {
      const question = qMatch[1].trim();
      const answerLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].match(/^\*\*(?:Q\d*:?)/)) {
        const aLine = lines[i].replace(/^A:?\s*/, '').trim();
        if (aLine) answerLines.push(aLine);
        i++;
      }
      if (question && answerLines.length > 0) {
        entries.push({ question, answer: answerLines.join(' ') });
      }
    } else {
      i++;
    }
  }

  return entries;
}

async function markdownToHtml(md: string): Promise<string> {
  marked.setOptions({ gfm: true, breaks: true });
  return await marked.parse(md);
}

// ---------------------------------------------------------------------------
// Main parser
// ---------------------------------------------------------------------------

export async function parseMarkdownImport(fileText: string): Promise<ParsedMarkdownImport> {
  const result: ParsedMarkdownImport = {
    title: '',
    slug: '',
    excerpt: '',
    content: '',
    coverImageAlt: '',
    metaTitle: '',
    metaDescription: '',
    focusKeyphrase: '',
    canonicalUrl: '',
    primaryQuestion: '',
    conciseAnswer: '',
    aiSummary: '',
    faqEntries: [],
    ogTitle: '',
    ogDescription: '',
  };

  // -------------------------------------------------------------------------
  // 1. Try to extract YAML frontmatter
  // -------------------------------------------------------------------------
  const { meta: frontmatter, body } = extractYamlFrontmatter(fileText);

  if (Object.keys(frontmatter).length > 0) {
    result.title = frontmatter.title || '';
    result.slug = frontmatter.slug || '';
    result.metaDescription = frontmatter.description || '';
    result.excerpt = frontmatter.description || '';
    result.focusKeyphrase = frontmatter.focusKeyword || frontmatter.focusKeyphrase || '';
    result.canonicalUrl = frontmatter.canonical || frontmatter.canonicalUrl || '';
    result.coverImageAlt = frontmatter.ogImageAlt || '';
    result.metaTitle = frontmatter.title || '';
  }

  // -------------------------------------------------------------------------
  // 2. Check if this is our content pack format (has numbered sections)
  // -------------------------------------------------------------------------
  const isContentPack = /##\s*[12]\.\s*(SEO|AEO)/i.test(fileText);

  if (isContentPack) {
    // SEO metadata block (yaml code block in section 1)
    const seoSection = extractSection(fileText, '1\\. SEO');
    const seoBlock = extractFencedBlock(seoSection, 'yaml') || extractFencedBlock(seoSection);
    if (seoBlock) {
      const seo = extractYamlBlock(seoBlock);
      result.title = result.title || seo.title || '';
      result.slug = result.slug || seo.slug || '';
      result.metaDescription = result.metaDescription || seo.description || '';
      result.excerpt = result.excerpt || seo.description || '';
      result.focusKeyphrase = result.focusKeyphrase || seo.focusKeyword || seo.focusKeyphrase || '';
      result.canonicalUrl = result.canonicalUrl || seo.canonical || seo.canonicalUrl || '';
      result.coverImageAlt = result.coverImageAlt || seo.ogImageAlt || '';
      result.metaTitle = result.metaTitle || seo.title || '';
      result.ogTitle = result.ogTitle || seo.ogTitle || '';
      result.ogDescription = result.ogDescription || seo.ogDescription || '';
    }

    // AEO block (yaml code block in section 2)
    const aeoSection = extractSection(fileText, '2\\. AEO');
    const aeoBlock = extractFencedBlock(aeoSection, 'yaml') || extractFencedBlock(aeoSection);
    if (aeoBlock) {
      const aeo = extractYamlBlock(aeoBlock);
      result.primaryQuestion = aeo.primaryQuestion || '';
      result.conciseAnswer = aeo.conciseAnswer || '';
      result.aiSummary = aeo.aiSummary || '';
    }

    // FAQ entries (section 3)
    const faqSection = extractSection(fileText, '3\\. FAQ');
    if (faqSection) {
      result.faqEntries = parseFaqEntries(faqSection);
    }

    // Blog post body (section 6 — markdown code block)
    const bodyMarkdown = extractBlogBody(fileText);
    if (bodyMarkdown) {
      result.content = await markdownToHtml(bodyMarkdown);
    }
  } else {
    // -----------------------------------------------------------------------
    // 3. Plain markdown file or markdown with frontmatter only
    //    — convert the whole body to HTML as content
    // -----------------------------------------------------------------------
    const contentMarkdown = Object.keys(frontmatter).length > 0 ? body : fileText;

    // Try to extract title from first H1 if not already set
    if (!result.title) {
      const h1 = contentMarkdown.match(/^#\s+(.+)$/m);
      if (h1) result.title = h1[1].trim();
    }

    result.content = await markdownToHtml(contentMarkdown);
  }

  // -------------------------------------------------------------------------
  // 4. Enforce field length limits
  // -------------------------------------------------------------------------
  result.metaTitle = result.metaTitle.slice(0, 60);
  result.metaDescription = result.metaDescription.slice(0, 160);
  result.excerpt = result.excerpt.slice(0, 300);
  result.conciseAnswer = result.conciseAnswer.slice(0, 300);
  result.aiSummary = result.aiSummary.slice(0, 500);
  result.primaryQuestion = result.primaryQuestion.slice(0, 255);
  result.faqEntries = result.faqEntries.slice(0, 10);

  return result;
}
