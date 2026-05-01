import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Navigation } from '@/components/Navigation';
import { Footer } from '@/components/Footer';
import styles from './post.module.css';

// Static export: generate all published post slugs at build time.
// Next.js 14 with output:'export' requires prerenderRoutes.length > 0,
// so we return a sentinel slug when no posts exist yet.
export async function generateStaticParams() {
  try {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.emotix.co/api';
    const res = await fetch(`${apiUrl}/public/blog/sitemap`);
    if (res.ok) {
      const posts: Array<{ slug: string }> = await res.json();
      if (posts.length > 0) return posts.map((p) => ({ slug: p.slug }));
    }
  } catch {}
  // Fallback: sentinel keeps output:'export' build from failing with 0 paths
  return [{ slug: '_no_posts' }];
}

interface BlogPost {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string | null;
  coverImageUrl: string | null;
  coverImageAlt: string | null;
  publishedAt: string;
  updatedAt: string;
  readingTimeMinutes: number;
  wordCount: number;
  author: {
    name: string;
    bio: string | null;
    avatarUrl: string | null;
    xHandle: string | null;
    linkedinUrl: string | null;
  } | null;
  category: { name: string; slug: string } | null;
  tags: { name: string; slug: string }[];
  seoMeta: {
    metaTitle: string | null;
    metaDescription: string | null;
    canonicalUrl: string | null;
    robotsDirective: string;
    ogTitle: string | null;
    ogDescription: string | null;
    ogImageUrl: string | null;
    conciseAnswer: string | null;
    aiSummary: string | null;
    primaryQuestion: string | null;
    faqEntries: { question: string; answer: string }[];
  };
}

async function getPost(slug: string): Promise<BlogPost | null> {
  try {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.emotix.co/api';
    const res = await fetch(`${apiUrl}/public/blog/posts/${slug}`);
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  if (params.slug === '_no_posts') return {};
  const post = await getPost(params.slug);
  if (!post) return {};

  const title = post.seoMeta.metaTitle || post.title;
  const description = post.seoMeta.aiSummary || post.seoMeta.metaDescription || post.excerpt || '';
  const ogImage = post.seoMeta.ogImageUrl || post.coverImageUrl;
  const canonical = post.seoMeta.canonicalUrl || `https://emotix.co/blog/${post.slug}`;

  return {
    title: `${title} | Emotix Blog`,
    description,
    alternates: { canonical },
    robots: post.seoMeta.robotsDirective || 'index,follow',
    openGraph: {
      title: post.seoMeta.ogTitle || title,
      description: post.seoMeta.ogDescription || description,
      images: ogImage ? [{ url: ogImage }] : [],
      url: canonical,
      type: 'article',
      siteName: 'Emotix',
    },
    twitter: {
      card: 'summary_large_image',
      title: post.seoMeta.ogTitle || title,
      description: post.seoMeta.ogDescription || description,
      images: ogImage ? [ogImage] : [],
    },
    other: post.seoMeta.aiSummary ? { 'llms:description': post.seoMeta.aiSummary } : {},
  };
}

export default async function BlogPostPage({ params }: { params: { slug: string } }) {
  if (params.slug === '_no_posts') notFound();

  const post = await getPost(params.slug);

  if (!post) notFound();

  const siteUrl = 'https://emotix.co';
  const postUrl = `${siteUrl}/blog/${post.slug}`;

  const graph: object[] = [
    {
      '@type': 'BlogPosting',
      headline: post.title,
      datePublished: post.publishedAt,
      dateModified: post.updatedAt,
      author: post.author
        ? {
            '@type': 'Person',
            name: post.author.name,
            ...(post.author.xHandle
              ? { sameAs: [`https://x.com/${post.author.xHandle.replace('@', '')}`] }
              : {}),
          }
        : { '@type': 'Organization', name: 'Emotix' },
      publisher: { '@type': 'Organization', name: 'Emotix', url: siteUrl },
      image: post.coverImageUrl || undefined,
      url: postUrl,
      description: post.seoMeta.metaDescription || post.excerpt || '',
      articleBody: stripHtml(post.content),
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['.article-summary', '.article-intro'],
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Blog', item: `${siteUrl}/blog` },
        { '@type': 'ListItem', position: 2, name: post.title, item: postUrl },
      ],
    },
  ];

  if (post.seoMeta.faqEntries.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: post.seoMeta.faqEntries.map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: { '@type': 'Answer', text: f.answer },
      })),
    });
  }

  const jsonLd = { '@context': 'https://schema.org', '@graph': graph };

  return (
    <div className={styles.pageWrapper}>
      <Navigation />

      <article className={styles.article}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />

        <header className={styles.header}>
          <nav className={styles.breadcrumb}>
            <Link href="/blog">Blog</Link>
            {post.category && (
              <>
                <span className={styles.breadcrumbSep}>›</span>
                <Link href={`/blog/category/${post.category.slug}`}>{post.category.name}</Link>
              </>
            )}
          </nav>

          <h1 className={styles.title}>{post.title}</h1>

          <div className={styles.meta}>
            <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
            <span>{post.readingTimeMinutes} min read</span>
            {post.wordCount > 0 && <span>{post.wordCount.toLocaleString()} words</span>}
          </div>
        </header>

        {post.coverImageUrl && (
          <div className={styles.coverImage}>
            <Image
              src={post.coverImageUrl}
              alt={post.coverImageAlt || post.title}
              fill
              priority
              style={{ objectFit: 'cover' }}
              sizes="(max-width: 1200px) 100vw, 1200px"
            />
          </div>
        )}

        {post.seoMeta.conciseAnswer && (
          <div className={`${styles.conciseAnswer} article-summary`} data-speakable="true" role="note">
            <p className={styles.conciseAnswerLabel}>Quick Answer</p>
            <p>{post.seoMeta.conciseAnswer}</p>
          </div>
        )}

        <div
          className={`${styles.content} article-intro`}
          dangerouslySetInnerHTML={{ __html: post.content }}
        />

        {post.seoMeta.faqEntries.length > 0 && (
          <section className={styles.faq}>
            <h2 className={styles.faqTitle}>Frequently Asked Questions</h2>
            {post.seoMeta.faqEntries.map((faq, i) => (
              <div key={i} className={styles.faqItem}>
                <h3 className={styles.faqQuestion}>{faq.question}</h3>
                <p className={`${styles.faqAnswer} faq-answer`}>{faq.answer}</p>
              </div>
            ))}
          </section>
        )}

        {post.tags.length > 0 && (
          <div className={styles.tags}>
            {post.tags.map((tag) => (
              <Link key={tag.slug} href={`/blog/tag/${tag.slug}`} className={styles.tag}>
                {tag.name}
              </Link>
            ))}
          </div>
        )}

        {post.author && (
          <div className={styles.author}>
            {post.author.avatarUrl && (
              <div className={styles.authorAvatar}>
                <Image
                  src={post.author.avatarUrl}
                  alt={post.author.name}
                  fill
                  style={{ objectFit: 'cover' }}
                />
              </div>
            )}
            <div className={styles.authorInfo}>
              <p className={styles.authorName}>{post.author.name}</p>
              {post.author.bio && <p className={styles.authorBio}>{post.author.bio}</p>}
              <div className={styles.authorLinks}>
                {post.author.xHandle && (
                  <a
                    href={`https://x.com/${post.author.xHandle.replace('@', '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    X / Twitter
                  </a>
                )}
                {post.author.linkedinUrl && (
                  <a href={post.author.linkedinUrl} target="_blank" rel="noopener noreferrer">
                    LinkedIn
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </article>

      <Footer />
    </div>
  );
}
