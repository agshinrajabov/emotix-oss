import { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { Navigation } from '@/components/Navigation';
import { Footer } from '@/components/Footer';
import styles from './blog.module.css';

export const metadata: Metadata = {
  title: 'Blog | Emotix',
  description: 'Insights on AI agents, startup research, and product building from the Emotix team.',
  alternates: {
    canonical: '/blog',
    types: {
      'application/rss+xml': [{ url: '/blog/rss.xml', title: 'Emotix Blog RSS Feed' }],
    },
  },
};

interface PostSummary {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  coverImageUrl: string | null;
  publishedAt: string;
  readingTimeMinutes: number;
  category: { name: string; slug: string } | null;
  tags: { name: string; slug: string }[];
}

async function getPosts(): Promise<{ posts: PostSummary[]; total: number; totalPages: number }> {
  try {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.emotix.co/api';
    const res = await fetch(`${apiUrl}/public/blog/posts?page=1&limit=100`);
    if (!res.ok) return { posts: [], total: 0, totalPages: 0 };
    return res.json();
  } catch {
    return { posts: [], total: 0, totalPages: 0 };
  }
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

export default async function BlogPage() {
  const { posts } = await getPosts();

  return (
    <div className={styles.pageWrapper}>
      <Navigation />

      <header className={styles.hero}>
        <div className={styles.heroContainer}>
          <h1 className={styles.heroTitle}>The Strategist's Guide.</h1>
          <p className={styles.heroSubtitle}>
            Insights on AI agents, startup research, and product building.
          </p>
        </div>
      </header>

      <main className={styles.main}>
        {posts.length === 0 ? (
          <div className={styles.empty}>
            <p>No posts yet. Check back soon.</p>
          </div>
        ) : (
          <>
            <div className={styles.grid}>
              {posts.map((post) => (
                <article key={post.id} className={styles.card}>
                  <Link href={`/blog/${post.slug}`} className={styles.cardLink}>
                    <div className={styles.cardImage}>
                      {post.coverImageUrl ? (
                        <Image
                          src={post.coverImageUrl}
                          alt={post.title}
                          fill
                          style={{ objectFit: 'cover' }}
                          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                        />
                      ) : (
                        <div className={styles.cardImagePlaceholder} />
                      )}
                    </div>
                    <div className={styles.cardBody}>
                      {post.category && (
                        <span className={styles.category}>{post.category.name}</span>
                      )}
                      <h2 className={styles.cardTitle}>{post.title}</h2>
                      {post.excerpt && <p className={styles.cardExcerpt}>{post.excerpt}</p>}
                      <div className={styles.cardMeta}>
                        <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
                        <span>{post.readingTimeMinutes} min read</span>
                      </div>
                    </div>
                  </Link>
                </article>
              ))}
            </div>

          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
