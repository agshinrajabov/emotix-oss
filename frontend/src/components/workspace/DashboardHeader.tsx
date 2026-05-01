'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Workspace } from '@/types';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Search, ChevronDown, LogOut, User, HelpCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store/authStore';
import { ChangelogModal } from '@/components/changelog/ChangelogModal';
import { getAnnouncements } from '@/lib/api/announcements';
import { CreditBalance } from '@/components/credits';
import { TopUpModal } from '@/components/credits/TopUpModal';
import { useAnnouncementSocket } from '@/lib/hooks/useAnnouncementSocket';
import { useCreditSocket } from '@/lib/hooks/useCreditSocket';

interface DashboardHeaderProps {
  workspace: Workspace | null;
  onLogout: () => void;
  onTabChange?: (tabId: string) => void;
}

export function DashboardHeader({ workspace: _workspace, onLogout, onTabChange }: DashboardHeaderProps) {
  const router = useRouter();
  const { user } = useAuthStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [showChangelog, setShowChangelog] = useState(false);
  const [showCreditModal, setShowCreditModal] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const whatsNewButtonRef = useRef<HTMLDivElement>(null);

  // Real-time announcement updates
  const handleNewAnnouncement = useCallback(() => {
    setUnreadCount((prev) => prev + 1);
  }, []);
  useAnnouncementSocket(handleNewAnnouncement);

  // Real-time credit balance updates via WebSocket
  useCreditSocket();

  // Load unread count on mount
  useEffect(() => {
    loadUnreadCount();
  }, []);

  const loadUnreadCount = async () => {
    try {
      const data = await getAnnouncements();
      setUnreadCount(data.unreadCount);
    } catch (error) {
      // Silently fail
    }
  };

  return (
    <header
      style={{
        height: '60px',
        backgroundColor: '#ffffff',
        borderBottom: '1px solid #e7e7e9',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 20px',
        flexShrink: 0,
      }}
    >
      {/* Left: Search Bar */}
      <div style={{ width: '340px' }}>
        <div
          style={{
            height: '36px',
            backgroundColor: '#ffffff',
            border: '1px solid #e7e7e9',
            borderRadius: '6px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '0 10px',
          }}
        >
          <Search style={{ width: '16px', height: '16px', color: '#636466', flexShrink: 0 }} />
          <input
            type="text"
            placeholder="Search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              backgroundColor: 'transparent',
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              fontWeight: 400,
              lineHeight: '18px',
              color: '#0f1013',
            }}
            className="login-input"
          />
        </div>
      </div>

      {/* Right: Actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        {/* New Product Button */}
        <button
          onClick={() => router.push('/start')}
          className="login-button"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 14px',
            fontSize: '13px',
            fontWeight: 500,
            color: '#ffffff',
            backgroundColor: 'var(--accent)',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
            fontFamily: 'Inter, sans-serif',
          }}
        >
          + New
        </button>

        {/* Credit Balance */}
        <CreditBalance
          compact
          onPurchaseClick={() => setShowCreditModal(true)}
        />

        {/* What's New Badge */}
        <div 
          ref={whatsNewButtonRef}
          style={{ position: 'relative', display: 'flex', alignItems: 'center', cursor: 'pointer' }}
          onClick={() => setShowChangelog(true)}
        >
          <span
            style={{
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              fontWeight: 500,
              lineHeight: '18px',
              color: '#0f1013',
              whiteSpace: 'nowrap',
            }}
          >
            What's New?
          </span>
          {unreadCount > 0 && (
            <div
              style={{
                position: 'absolute',
                right: '-6px',
                top: '3px',
                width: '4px',
                height: '4px',
                backgroundColor: '#EF4444',
                borderRadius: '50%',
              }}
            />
          )}
        </div>

        {/* Language Selector */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              style={{
                height: '36px',
                padding: '8px 10px',
                backgroundColor: '#ffffff',
                border: '1px solid #e7e7e9',
                borderRadius: '6px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              className="login-button"
            >
              <span style={{ fontSize: '16px', lineHeight: '16px' }}>🇺🇸</span>
              <span
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '13px',
                  fontWeight: 500,
                  lineHeight: '18px',
                  color: '#0f1013',
                  whiteSpace: 'nowrap',
                }}
              >
                English
              </span>
              <ChevronDown style={{ width: '16px', height: '16px', color: '#636466' }} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent 
            align="end"
            style={{
              minWidth: '160px',
              padding: '6px',
              borderRadius: '8px',
              border: '1px solid #e7e7e9',
              backgroundColor: '#ffffff',
              boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
            }}
          >
            <DropdownMenuItem 
              style={{
                fontSize: '13px',
                padding: '8px 10px',
                borderRadius: '6px',
                cursor: 'pointer',
              }}
            >
              🇺🇸 English
            </DropdownMenuItem>
            <DropdownMenuItem 
              disabled
              style={{
                fontSize: '13px',
                padding: '8px 10px',
                borderRadius: '6px',
                cursor: 'not-allowed',
                opacity: 0.5,
              }}
            >
              🇫🇷 French <span style={{ fontSize: '11px', color: '#939395' }}>(Soon)</span>
            </DropdownMenuItem>
            <DropdownMenuItem 
              disabled
              style={{
                fontSize: '13px',
                padding: '8px 10px',
                borderRadius: '6px',
                cursor: 'not-allowed',
                opacity: 0.5,
              }}
            >
              🇪🇸 Español <span style={{ fontSize: '11px', color: '#939395' }}>(Soon)</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User Profile */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                cursor: 'pointer',
                border: 'none',
                backgroundColor: 'transparent',
                padding: 0,
                transition: 'opacity 0.2s',
              }}
            >
              {/* Avatar with online indicator */}
              <div style={{ position: 'relative', flexShrink: 0 }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    background: user?.avatar ? 'transparent' : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ffffff',
                    fontSize: '14px',
                    fontWeight: 600,
                    fontFamily: 'Inter, sans-serif',
                    overflow: 'hidden',
                  }}
                >
                  {user?.avatar ? (
                    <img 
                      src={user.avatar} 
                      alt="Profile" 
                      style={{ 
                        width: '100%', 
                        height: '100%', 
                        objectFit: 'cover' 
                      }} 
                    />
                  ) : (
                    user?.email?.charAt(0).toUpperCase() || 'U'
                  )}
                </div>
                <div
                  style={{
                    position: 'absolute',
                    right: '0',
                    bottom: '0',
                    width: '12px',
                    height: '12px',
                    backgroundColor: '#10B981',
                    border: '2px solid #ffffff',
                    borderRadius: '50%',
                  }}
                />
              </div>

              {/* User Info */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: '2px',
                }}
              >
                <span
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '13px',
                    fontWeight: 500,
                    lineHeight: '16px',
                    color: '#0f1013',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {user?.email?.split('@')[0] || 'User'}
                </span>
                <span
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '11px',
                    fontWeight: 400,
                    lineHeight: '14px',
                    color: '#636466',
                    whiteSpace: 'nowrap',
                    maxWidth: '110px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {user?.email || 'user@example.com'}
                </span>
              </div>

              <ChevronDown style={{ width: '16px', height: '16px', color: '#636466' }} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent 
            align="end" 
            style={{ 
              minWidth: '180px',
              padding: '6px',
              borderRadius: '8px',
              border: '1px solid #e7e7e9',
              backgroundColor: '#ffffff',
              boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
            }}
          >
            <DropdownMenuLabel style={{ fontSize: '11px', fontWeight: 600, padding: '6px 10px', color: '#636466' }}>
              My Account
            </DropdownMenuLabel>
            <DropdownMenuSeparator style={{ margin: '4px 0', backgroundColor: '#e7e7e9' }} />
            <DropdownMenuItem 
              onClick={() => onTabChange?.('profile')}
              style={{
                fontSize: '13px',
                padding: '8px 10px',
                borderRadius: '6px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <User style={{ width: '14px', height: '14px' }} />
              Profile
            </DropdownMenuItem>
            <DropdownMenuItem 
              onClick={() => onTabChange?.('support')}
              style={{
                fontSize: '13px',
                padding: '8px 10px',
                borderRadius: '6px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <HelpCircle style={{ width: '14px', height: '14px' }} />
              Support
            </DropdownMenuItem>
            <DropdownMenuSeparator style={{ margin: '4px 0', backgroundColor: '#e7e7e9' }} />
            <DropdownMenuItem 
              onClick={onLogout}
              style={{
                fontSize: '13px',
                padding: '8px 10px',
                borderRadius: '6px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                color: '#EF4444',
              }}
            >
              <LogOut style={{ width: '14px', height: '14px' }} />
              Logout
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Changelog Modal */}
      <ChangelogModal
        isOpen={showChangelog}
        onClose={() => setShowChangelog(false)}
        onUnreadCountChange={setUnreadCount}
        buttonRef={whatsNewButtonRef}
      />

      <TopUpModal isOpen={showCreditModal} onClose={() => setShowCreditModal(false)} />
    </header>
  );
}
