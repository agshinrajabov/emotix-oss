'use client';

import { useState, useEffect, RefObject } from 'react';
import { X } from 'lucide-react';
import { getAnnouncements, markAllAnnouncementsAsRead, markAnnouncementAsRead, Announcement } from '@/lib/api/announcements';
import { toast } from 'sonner';

interface ChangelogModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUnreadCountChange?: (count: number) => void;
  buttonRef?: RefObject<HTMLDivElement>;
}

export function ChangelogModal({ isOpen, onClose, onUnreadCountChange, buttonRef }: ChangelogModalProps) {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalPosition, setModalPosition] = useState({ top: 70, right: 20 });

  useEffect(() => {
    if (isOpen) {
      loadAnnouncements();
      
      // Calculate position based on button ref
      if (buttonRef?.current) {
        const rect = buttonRef.current.getBoundingClientRect();
        setModalPosition({
          top: rect.bottom + 8, // 8px gap below button
          right: window.innerWidth - rect.right, // Align right edge with button's right edge
        });
      }
    }
  }, [isOpen, buttonRef]);

  const loadAnnouncements = async () => {
    try {
      setLoading(true);
      const data = await getAnnouncements();
      setAnnouncements(data.announcements);
    } catch (error) {
      toast.error('Failed to load announcements');
    } finally {
      setLoading(false);
    }
  };

  const handleMarkAsRead = async (announcementId: string) => {
    try {
      await markAnnouncementAsRead(announcementId);
      setAnnouncements(prev => prev.map(a => 
        a.id === announcementId ? { ...a, isRead: true } : a
      ));
      const newUnreadCount = announcements.filter(a => a.id !== announcementId && !a.isRead).length;
      onUnreadCountChange?.(newUnreadCount);
    } catch (error) {
      // Silently fail
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await markAllAnnouncementsAsRead();
      setAnnouncements(prev => prev.map(a => ({ ...a, isRead: true })));
      onUnreadCountChange?.(0);
      toast.success('All announcements marked as read');
    } catch (error) {
      toast.error('Failed to mark as read');
    }
  };

  if (!isOpen) return null;

  const unreadCount = announcements.filter(a => !a.isRead).length;

  return (
    <>
      {/* Backdrop */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9998,
        }}
        onClick={onClose}
      />
      
      {/* Notification Panel */}
      <div
        style={{
          position: 'fixed',
          top: `${modalPosition.top}px`,
          right: `${modalPosition.right}px`,
          backgroundColor: '#ffffff',
          borderRadius: '8px',
          width: '360px',
          maxHeight: '500px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
          border: '1px solid #e7e7e9',
          zIndex: 9999,
          animation: 'slideDown 0.15s ease-out',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <style jsx>{`
          @keyframes slideDown {
            from {
              opacity: 0;
              transform: translateY(-8px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
        `}</style>
        {/* Header */}
        <div style={{
          padding: '16px',
          borderBottom: '1px solid #e7e7e9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <h2 style={{
            fontFamily: 'Inter, sans-serif',
            fontSize: '14px',
            fontWeight: 600,
            color: '#0f1013',
            margin: 0,
          }}>
            What's New
          </h2>
          <button
            onClick={onClose}
            style={{
              width: '24px',
              height: '24px',
              borderRadius: '4px',
              border: 'none',
              backgroundColor: 'transparent',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background-color 0.2s',
            }}
            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8f8f8'}
            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
          >
            <X style={{ width: '16px', height: '16px', color: '#636466' }} />
          </button>
        </div>

        {/* Content */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '12px',
        }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '32px', color: '#939395', fontSize: '13px' }}>
              Loading...
            </div>
          ) : announcements.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px', color: '#939395', fontSize: '13px' }}>
              No updates yet
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0px' }}>
              {announcements.map((announcement) => (
                <div
                  key={announcement.id}
                  onClick={() => {
                    if (!announcement.isRead) {
                      handleMarkAsRead(announcement.id);
                    }
                  }}
                  style={{
                    padding: '12px',
                    borderBottom: '1px solid #f3f4f6',
                    transition: 'background-color 0.15s',
                    cursor: announcement.isRead ? 'default' : 'pointer',
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8f9fa'}
                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                >
                  {/* Header */}
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '4px' }}>
                    <h3 style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: '13px',
                      fontWeight: 600,
                      color: '#0f1013',
                      margin: 0,
                      flex: 1,
                    }}>
                      {announcement.title}
                    </h3>
                    {!announcement.isRead && (
                      <span style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        backgroundColor: 'var(--accent)',
                        flexShrink: 0,
                      }} />
                    )}
                  </div>

                  {/* Description */}
                  <p style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '12px',
                    color: '#636466',
                    lineHeight: 1.5,
                    margin: '0 0 4px 0',
                  }}>
                    {announcement.description}
                  </p>

                  {/* Date */}
                  <p style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '11px',
                    color: '#939395',
                    margin: 0,
                  }}>
                    {new Date(announcement.publishedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        {unreadCount > 0 && (
          <div style={{
            padding: '12px',
            borderTop: '1px solid #e7e7e9',
            display: 'flex',
            justifyContent: 'center',
          }}>
            <button
              onClick={handleMarkAllAsRead}
              style={{
                padding: '6px 16px',
                backgroundColor: 'var(--accent)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 500,
                cursor: 'pointer',
                fontFamily: 'Inter, sans-serif',
                transition: 'background-color 0.15s',
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#4f5fd1'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#6172f3'}
            >
              Mark all as read
            </button>
          </div>
        )}
      </div>
    </>
  );
}

