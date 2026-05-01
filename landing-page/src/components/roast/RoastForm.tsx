'use client';

import { useState, FormEvent } from 'react';
import { motion } from 'framer-motion';
import styles from './Roast.module.css';

interface RoastFormProps {
  onSubmit: (url: string) => void;
  isLoading: boolean;
}

export function RoastForm({ onSubmit, isLoading }: RoastFormProps) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');

    let normalizedUrl = url.trim();
    if (!normalizedUrl) {
      setError('Please enter a URL');
      return;
    }

    // Auto-add https:// if missing
    if (!/^https?:\/\//i.test(normalizedUrl)) {
      normalizedUrl = `https://${normalizedUrl}`;
    }

    try {
      new URL(normalizedUrl);
    } catch {
      setError('Please enter a valid URL');
      return;
    }

    onSubmit(normalizedUrl);
  };

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      <div className={styles.inputWrapper}>
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://your-startup.com"
          className={styles.urlInput}
          disabled={isLoading}
          autoFocus
        />
        <motion.button
          type="submit"
          className={styles.submitButton}
          disabled={isLoading}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          {isLoading ? 'Roasting...' : 'Roast'}
        </motion.button>
      </div>
      {error && <p className={styles.errorText}>{error}</p>}
    </form>
  );
}
