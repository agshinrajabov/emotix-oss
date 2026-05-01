'use client';

import { useState, useEffect, useCallback } from 'react';
import { X, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { getAnnouncements, markAnnouncementAsRead, Announcement } from '@/lib/api/announcements';
import { useAnnouncementSocket } from '@/lib/hooks/useAnnouncementSocket';

const DISMISS_KEY = 'announcementBannerDismissed';

export function AnnouncementBanner() {
  const [latestAnnouncement, setLatestAnnouncement] = useState<Announcement | null>(null);
  const [isDismissed, setIsDismissed] = useState(() => {
    if (typeof window !== 'undefined') {
      return !!sessionStorage.getItem(DISMISS_KEY);
    }
    return false;
  });

  const loadAnnouncements = async () => {
    try {
      const data = await getAnnouncements();
      const unread = data.announcements.filter((a) => !a.isRead);
      if (unread.length > 0) {
        setLatestAnnouncement(unread[0]);
        // Reset dismiss on new unread announcements
        setIsDismissed(false);
        sessionStorage.removeItem(DISMISS_KEY);
      }
    } catch {
      // Silently fail
    }
  };

  useEffect(() => {
    loadAnnouncements();
  }, []);

  // Real-time: new announcement arrives via WebSocket
  const handleNewAnnouncement = useCallback((announcement: Announcement) => {
    setLatestAnnouncement(announcement);
    setIsDismissed(false);
    sessionStorage.removeItem(DISMISS_KEY);
  }, []);
  useAnnouncementSocket(handleNewAnnouncement);

  const handleDismiss = async () => {
    setIsDismissed(true);
    sessionStorage.setItem(DISMISS_KEY, 'true');
    if (latestAnnouncement) {
      try {
        await markAnnouncementAsRead(latestAnnouncement.id);
      } catch {
        // Silently fail
      }
    }
  };

  const handleMarkRead = async () => {
    if (latestAnnouncement) {
      try {
        await markAnnouncementAsRead(latestAnnouncement.id);
      } catch {
        // Silently fail
      }
    }
    setIsDismissed(true);
    sessionStorage.setItem(DISMISS_KEY, 'true');
  };

  if (!latestAnnouncement || isDismissed) {
    return null;
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{ duration: 0.25 }}
        style={{
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--whisper)',
          borderLeft: '3px solid var(--accent)',
          borderRadius: 8,
          padding: '14px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        {/* Icon */}
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: '50%',
            backgroundColor: 'rgba(97, 114, 243, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Sparkles size={16} color="var(--accent)" />
        </div>

        {/* Content */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <p
            style={{
              fontSize: 14,
              fontWeight: 600,
              lineHeight: '20px',
              color: 'var(--ink)',
              margin: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {latestAnnouncement.title}
          </p>
          <p
            style={{
              fontSize: 13,
              fontWeight: 400,
              lineHeight: '18px',
              color: 'var(--stone)',
              margin: '2px 0 0 0',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {latestAnnouncement.description}
          </p>
        </div>

        {/* View All button */}
        <button
          onClick={handleMarkRead}
          style={{
            padding: '6px 12px',
            fontSize: 13,
            fontWeight: 500,
            color: 'var(--accent)',
            backgroundColor: 'transparent',
            border: '1px solid var(--accent)',
            borderRadius: 6,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            transition: 'all 0.2s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = 'rgba(97, 114, 243, 0.06)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          Got it
        </button>

        {/* Dismiss */}
        <button
          onClick={handleDismiss}
          style={{
            width: 28,
            height: 28,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'transparent',
            border: 'none',
            borderRadius: 4,
            cursor: 'pointer',
            flexShrink: 0,
            transition: 'background-color 0.2s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = 'var(--whisper)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <X size={16} color="var(--stone)" />
        </button>
      </motion.div>
    </AnimatePresence>
  );
}
