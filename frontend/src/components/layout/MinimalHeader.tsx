'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Settings, FolderOpen, CreditCard, LogOut, ChevronDown, User, Headphones, Shield, MessageSquare, BarChart3 } from 'lucide-react';
import { useAuthStore } from '@/lib/store/authStore';
import { CreditBalance } from '@/components/credits';
import { TopUpModal } from '@/components/credits/TopUpModal';
import { useCreditSocket } from '@/lib/hooks/useCreditSocket';

export function MinimalHeader() {
  const router = useRouter();
  const { isAuthenticated, user, clearAuth } = useAuthStore();

  // Wire real-time credit balance updates via WebSocket
  useCreditSocket();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [showCreditModal, setShowCreditModal] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    clearAuth();
    router.push('/');
    setDropdownOpen(false);
  };

  const menuItems = [
    { label: 'Settings', icon: Settings, href: '/settings' },
    { label: 'Products', icon: FolderOpen, href: '/settings/projects' },
    { label: 'Billing', icon: CreditCard, href: '/billing' },
    { label: 'Support', icon: Headphones, href: '/support' },
  ];

  // 🛡️ ADMIN ONLY: Fraud Detection
  if (user?.isSuperAdmin) {
    menuItems.unshift({ label: 'Fraud Detection', icon: Shield, href: '/admin/fraud' });
  }

  return (
    <>
      <header style={{
        height: 56,
        backgroundColor: 'var(--paper)',
        borderBottom: '1px solid var(--whisper)',
        display: 'grid',
        gridTemplateColumns: '1fr auto 1fr',
        alignItems: 'center',
        padding: '0 24px',
        position: 'sticky',
        top: 0,
        zIndex: 100,
      }}>
        {/* Logo */}
        <Link href="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center' }}>
          <Image
            src="/logo.svg"
            alt="Emotix"
            width={28}
            height={28}
            priority
          />
        </Link>

        {/* Center Nav */}
        {isAuthenticated && (
          <nav style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Link
              href="/chat"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                fontSize: 13,
                fontWeight: 500,
                color: 'var(--ink)',
                textDecoration: 'none',
                borderRadius: 6,
                transition: 'background-color 0.15s',
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--paper)'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
            >
              <MessageSquare style={{ width: 14, height: 14, color: 'var(--accent)' }} />
              Chat
            </Link>
            <Link
              href="/settings/projects"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                fontSize: 13,
                fontWeight: 400,
                color: 'var(--stone)',
                textDecoration: 'none',
                borderRadius: 6,
                transition: 'background-color 0.15s',
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--paper)'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
            >
              Products
            </Link>
            <Link
              href="/portfolio"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                fontSize: 13,
                fontWeight: 400,
                color: 'var(--stone)',
                textDecoration: 'none',
                borderRadius: 6,
                transition: 'background-color 0.15s',
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--paper)'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
            >
              <BarChart3 style={{ width: 14, height: 14 }} />
              Portfolio
            </Link>
          </nav>
        )}

        {/* Right Side */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', justifyContent: 'flex-end' }}>
          {isAuthenticated ? (
            <>
              {/* Credit Balance */}
              <CreditBalance
                compact
                onPurchaseClick={() => setShowCreditModal(true)}
              />

              {/* Profile Dropdown */}
              <div ref={dropdownRef} style={{ position: 'relative' }}>
                <button
                  onClick={() => setDropdownOpen(!dropdownOpen)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '4px 8px 4px 4px',
                    backgroundColor: dropdownOpen ? 'var(--paper)' : 'transparent',
                    border: '1px solid',
                    borderColor: dropdownOpen ? 'var(--whisper)' : 'transparent',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    if (!dropdownOpen) {
                      e.currentTarget.style.backgroundColor = 'var(--paper)';
                      e.currentTarget.style.borderColor = 'var(--whisper)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!dropdownOpen) {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.borderColor = 'transparent';
                    }
                  }}
                >
                  {/* Avatar */}
                  <div style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    backgroundColor: 'var(--accent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <span style={{
                      color: '#ffffff',
                      fontSize: '11px',
                      fontWeight: 600,
  
                    }}>
                      {user?.name?.charAt(0).toUpperCase() || user?.email?.charAt(0).toUpperCase() || 'U'}
                    </span>
                  </div>
                  <ChevronDown style={{
                    width: 14,
                    height: 14,
                    color: 'var(--stone)',
                    transform: dropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.15s',
                  }} />
                </button>

                {/* Dropdown Menu */}
                {dropdownOpen && (
                  <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 4px)',
                    right: 0,
                    minWidth: 180,
                    backgroundColor: 'var(--paper)',
                    border: '1px solid var(--whisper)',
                    borderRadius: '8px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                    overflow: 'hidden',
                    zIndex: 1000,
                  }}>
                    {/* User Info */}
                    <div style={{
                      padding: '12px 14px',
                      borderBottom: '1px solid var(--whisper)',
                    }}>
                      <p style={{
                        fontSize: '13px',
                        fontWeight: 500,
                        color: 'var(--ink)',
    
                        margin: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}>
                        {user?.name || 'User'}
                      </p>
                      <p style={{
                        fontSize: '12px',
                        color: 'var(--stone)',
    
                        margin: '2px 0 0 0',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}>
                        {user?.email}
                      </p>
                    </div>

                    {/* Menu Items */}
                    <div style={{ padding: '6px' }}>
                      {menuItems.map((item) => (
                        <Link
                          key={item.label}
                          href={item.href}
                          onClick={() => setDropdownOpen(false)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '8px 10px',
                            fontSize: '13px',
                            fontWeight: 400,
                            color: 'var(--ink)',
                            textDecoration: 'none',
                            borderRadius: '4px',
                            transition: 'background-color 0.15s',
        
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--paper)'}
                          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                        >
                          <item.icon style={{ width: 14, height: 14, color: 'var(--stone)' }} />
                          {item.label}
                        </Link>
                      ))}
                    </div>

                    {/* Logout */}
                    <div style={{ padding: '6px', borderTop: '1px solid var(--whisper)' }}>
                      <button
                        onClick={handleLogout}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          width: '100%',
                          padding: '8px 10px',
                          fontSize: '13px',
                          fontWeight: 400,
                          color: 'var(--error)',
                          backgroundColor: 'transparent',
                          border: 'none',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          transition: 'background-color 0.15s',
      
                          textAlign: 'left',
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#fef2f2'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                      >
                        <LogOut style={{ width: 14, height: 14 }} />
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            /* Sign In Button */
            <Link
              href="/login"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                fontSize: '13px',
                fontWeight: 500,
                color: '#ffffff',
                backgroundColor: 'var(--accent)',
                textDecoration: 'none',
                borderRadius: '6px',
                transition: 'all 0.15s',
                fontFamily: 'inherit',
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--accent-hover)'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'var(--accent)'}
            >
              <User style={{ width: 14, height: 14 }} />
              Sign in
            </Link>
          )}
        </div>
      </header>

      <TopUpModal isOpen={showCreditModal} onClose={() => setShowCreditModal(false)} />
    </>
  );
}
