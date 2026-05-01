import Link from 'next/link';
import Image from 'next/image';
import { content } from '@/content/landing';
import styles from './Footer.module.css';

export function Footer() {
  const { footer } = content;

  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        <div className={styles.top}>
          <div className={styles.brand}>
            <span className={styles.logo}>
              <Image src="/logo.svg" alt="Emotix Logo" width={24} height={24} />
              {footer.logo}
            </span>
          </div>

          <div className={styles.columns}>
            {footer.columns.map((column) => (
              <div key={column.title} className={styles.column}>
                <h3 className={styles.columnTitle}>{column.title}</h3>
                <ul className={styles.links}>
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className={styles.link}
                        {...(link.external
                          ? { target: '_blank', rel: 'noopener noreferrer' }
                          : {})}
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.bottom}>
          <span className={styles.copyright}>{footer.legal.copyright}</span>
          <div className={styles.legalLinks}>
            {footer.legal.links.map((link, index) => (
              <span key={link.href}>
                <Link href={link.href} className={styles.legalLink}>
                  {link.label}
                </Link>
                {index < footer.legal.links.length - 1 && (
                  <span className={styles.separator}>·</span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
