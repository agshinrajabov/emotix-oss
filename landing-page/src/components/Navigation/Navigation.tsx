'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/shared/Button';
import { content } from '@/content/landing';
import styles from './Navigation.module.css';

export function Navigation() {
  const { navigation } = content;

  return (
    <header className={styles.header}>
      <nav className={styles.nav}>
        <Link href={navigation.logo.href} className={styles.logo}>
          <Image src="/logo.svg" alt="Emotix Logo" width={24} height={24} />
          {navigation.logo.text}
        </Link>

        <div className={styles.links}>
          {navigation.links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={styles.link}
              {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            >
              {link.label}
            </Link>
          ))}
        </div>

        <Button
          href={navigation.cta.href}
          variant={navigation.cta.variant}
          size="sm"
        >
          {navigation.cta.label}
        </Button>
      </nav>
    </header>
  );
}
