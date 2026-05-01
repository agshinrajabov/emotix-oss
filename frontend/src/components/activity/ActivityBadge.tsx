'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Activity, Sparkles, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ActivityDropdown } from './ActivityDropdown';
import { useActiveAgents } from '@/lib/hooks/useActiveAgents';

const SPOTLIGHT_DISMISS_KEY = 'emotix-activity-spotlight-session';

export function ActivityBadge() {
  const [isOpen, setIsOpen] = useState(false);
  const [showSpotlight, setShowSpotlight] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const prevActiveCountRef = useRef(0);

  const {
    activeCount,
    activeTasks,
    recentCompletions,
    hasNewActivity,
    clearNotifications,
  } = useActiveAgents();

  // Auto-open dropdown + spotlight when tasks start (0 → 1+)
  useEffect(() => {
    const wasIdle = prevActiveCountRef.current === 0;
    const isNowActive = activeCount > 0;
    prevActiveCountRef.current = activeCount;

    if (wasIdle && isNowActive) {
      // Check if user already dismissed spotlight this session
      const dismissed = sessionStorage.getItem(SPOTLIGHT_DISMISS_KEY);
      if (!dismissed) {
        setShowSpotlight(true);
        setIsOpen(true);
        clearNotifications();
      } else {
        // Even if spotlight dismissed, still auto-open dropdown
        setIsOpen(true);
        clearNotifications();
      }
    }

    // Auto-dismiss spotlight after 8 seconds (dropdown stays open)
    if (!showSpotlight) return;
    const timer = setTimeout(() => setShowSpotlight(false), 8000);
    return () => clearTimeout(timer);
  }, [activeCount, clearNotifications, showSpotlight]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setShowSpotlight(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleToggle = () => {
    setIsOpen(!isOpen);
    setShowSpotlight(false);
    if (!isOpen) {
      clearNotifications();
    }
  };

  const dismissSpotlight = useCallback(() => {
    setShowSpotlight(false);
    sessionStorage.setItem(SPOTLIGHT_DISMISS_KEY, 'true');
  }, []);

  const isWorking = activeCount > 0;

  return (
    <>
      {/* Spotlight ring around the badge — like onboarding guide */}
      <AnimatePresence>
        {showSpotlight && buttonRef.current && (
          <>
            {/* Pulsing ring */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
              style={{
                position: 'fixed',
                left: buttonRef.current.getBoundingClientRect().left - 6,
                top: buttonRef.current.getBoundingClientRect().top - 6,
                width: buttonRef.current.getBoundingClientRect().width + 12,
                height: buttonRef.current.getBoundingClientRect().height + 12,
                border: '2px solid var(--accent)',
                borderRadius: 12,
                boxShadow: '0 0 0 4px rgba(97, 114, 243, 0.15), 0 0 20px rgba(97, 114, 243, 0.1)',
                pointerEvents: 'none',
                zIndex: 10000,
                animation: 'spotlightPulse 2s ease-in-out infinite',
              }}
            />

            {/* Tooltip card pointing at the badge */}
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.97 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              style={{
                position: 'fixed',
                top: buttonRef.current.getBoundingClientRect().bottom + 16,
                right: Math.max(12, window.innerWidth - buttonRef.current.getBoundingClientRect().right - 40),
                width: 280,
                backgroundColor: 'var(--paper)',
                borderRadius: 12,
                boxShadow: '0 8px 32px rgba(0,0,0,0.12), 0 0 0 1px rgba(0,0,0,0.04)',
                padding: 16,
                zIndex: 10001,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={14} style={{ color: 'var(--accent)' }} />
                  <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Live Activity
                  </span>
                </div>
                <button
                  onClick={dismissSpotlight}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: 2,
                    color: 'var(--stone)',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <X size={14} />
                </button>
              </div>

              <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', margin: '0 0 4px' }}>
                Your agents are working!
              </p>
              <p style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--stone)', margin: 0 }}>
                Track real-time progress, see what stage they're on, and watch deliverables appear as they're completed.
              </p>

              {/* Arrow pointing up toward the badge */}
              <div style={{
                position: 'absolute',
                top: -6,
                right: 48,
                width: 12,
                height: 12,
                backgroundColor: 'var(--paper)',
                transform: 'rotate(45deg)',
                boxShadow: '-1px -1px 0 0 rgba(0,0,0,0.04)',
              }} />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Badge button */}
      <div style={{ position: 'relative' }}>
        <button
          ref={buttonRef}
          onClick={handleToggle}
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 12px',
            backgroundColor: isWorking ? 'rgba(97, 114, 243, 0.08)' : 'var(--paper)',
            border: isWorking ? '1px solid rgba(97, 114, 243, 0.25)' : '1px solid var(--whisper)',
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: 500,
            color: isWorking ? 'var(--accent)' : 'var(--stone)',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = isWorking
              ? 'rgba(97, 114, 243, 0.14)'
              : 'var(--whisper)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = isWorking
              ? 'rgba(97, 114, 243, 0.08)'
              : 'var(--paper)';
          }}
        >
          <Activity
            style={{
              width: '16px',
              height: '16px',
              animation: isWorking ? 'badgePulse 2s ease-in-out infinite' : 'none',
            }}
          />

          {isWorking ? (
            <span>{activeCount} working</span>
          ) : (
            <span>Activity</span>
          )}

          {/* Notification Dot */}
          {hasNewActivity && !isOpen && (
            <div style={{
              position: 'absolute',
              top: '-3px',
              right: '-3px',
              width: '8px',
              height: '8px',
              backgroundColor: 'var(--error)',
              border: '2px solid var(--paper)',
              borderRadius: '50%',
            }} />
          )}
        </button>

        {/* Dropdown */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              ref={dropdownRef}
              initial={{ opacity: 0, y: -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              <ActivityDropdown
                activeTasks={activeTasks}
                recentCompletions={recentCompletions}
                onClose={() => { setIsOpen(false); setShowSpotlight(false); }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <style jsx>{`
        @keyframes badgePulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.8; transform: scale(1.05); }
        }
        @keyframes spotlightPulse {
          0%, 100% { box-shadow: 0 0 0 4px rgba(97, 114, 243, 0.15), 0 0 20px rgba(97, 114, 243, 0.1); }
          50% { box-shadow: 0 0 0 8px rgba(97, 114, 243, 0.08), 0 0 30px rgba(97, 114, 243, 0.15); }
        }
      `}</style>
    </>
  );
}
