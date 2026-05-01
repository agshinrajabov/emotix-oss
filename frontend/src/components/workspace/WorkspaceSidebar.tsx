'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { Workspace } from '@/types';
import {
  LayoutDashboard,
  Briefcase,
  MessageSquare,
  BarChart3,
  Brain,
  Plug,
  HelpCircle,
  Menu,
  Sparkles,
  Rocket,
  MessageCircle as MessageCircleIcon,
  FileText,
  CreditCard,
  User,
  Bot,
  Home,
} from 'lucide-react';
import { CreateAgentModal } from './CreateAgentModal';
import { AgentChat } from '../agents/AgentChat';
import { AgentToolsManager } from '../agents/AgentToolsManager';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
// Removed: OnboardingChecklist (replaced by ProductTour)
import { getSubscription, Subscription } from '@/lib/api/billing';

interface WorkspaceSidebarProps {
  workspace: Workspace | null;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
}

export function WorkspaceSidebar({ workspace, activeTab, onTabChange }: WorkspaceSidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isCreateAgentOpen, setIsCreateAgentOpen] = useState(false);
  const [chatAgentId, setChatAgentId] = useState<string | null>(null);
  const [chatAgentName, setChatAgentName] = useState<string>('');
  const [toolsAgentId, setToolsAgentId] = useState<string | null>(null);
  const [toolsAgentName, setToolsAgentName] = useState<string>('');
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [subscriptionLoaded, setSubscriptionLoaded] = useState(false);

  // Sidebar always visible, even without workspace

  const mainMenuItems = [
    { id: 'home', label: 'Products', icon: Home },
    { id: 'workspace', label: 'Agents', icon: LayoutDashboard },
    { id: 'projects', label: 'Tasks', icon: Briefcase },
    { id: 'reports', label: 'Reports', icon: FileText },
    { id: 'background-agents', label: 'Background', icon: Bot },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'memory', label: 'Memory', icon: Brain },
    { id: 'conversations', label: 'Conversations', icon: MessageSquare },
    { id: 'integrations', label: 'Integrations', icon: Plug },
  ];

  const agentMenuItems = [
    { id: 'agent-chat', label: 'Chat with Agents', icon: MessageCircleIcon, color: '#6172f3' },
  ];

  const footerMenuItems = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'billing', label: 'Billing', icon: CreditCard },
    { id: 'support', label: 'Support', icon: HelpCircle },
  ];

  // Fetch subscription data
  useEffect(() => {
    if (workspace?.id) {
      setSubscriptionLoaded(false);
      getSubscription(workspace.id)
        .then((sub) => {
          setSubscription(sub);
          setSubscriptionLoaded(true);
        })
        .catch(() => {
          // Silently fail - treat as free tier if no subscription found
          setSubscription(null);
          setSubscriptionLoaded(true);
        });
    }
  }, [workspace?.id]);

  // Listen for custom event to open agent modal (from onboarding)
  useEffect(() => {
    const handleOpenAgentModal = () => {
      if (workspace) {
        setIsCreateAgentOpen(true);
      }
    };

    window.addEventListener('open-create-agent-modal', handleOpenAgentModal);
    return () => {
      window.removeEventListener('open-create-agent-modal', handleOpenAgentModal);
    };
  }, [workspace]);

  return (
    <>
      <aside
        style={{
          width: isCollapsed ? '80px' : '270px',
          height: '100vh',
          backgroundColor: '#f8f8f8',
          borderRight: '1px solid #e7e7e9',
          display: 'flex',
          flexDirection: 'column',
          transition: 'width 0.3s ease',
        }}
      >
        {/* Header - 72px */}
        <div
          style={{
            height: '72px',
            borderBottom: '1px solid #e7e7e9',
            padding: '20px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
          }}
        >
          {!isCollapsed && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {/* Logo */}
              <Image
                src="/logo.svg"
                alt="Emotix Logo"
                width={30}
                height={30}
                style={{ display: 'block', flexShrink: 0 }}
              />
              <span
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '18px',
                  fontWeight: 600,
                  lineHeight: '24px',
                  letterSpacing: '-0.198px',
                  color: '#0f1013',
                }}
              >
                Emotix
              </span>
            </div>
          )}
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            style={{
              width: '32px',
              height: '32px',
              border: '1px solid #e7e7e9',
              borderRadius: '8px',
              backgroundColor: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <Menu style={{ width: '20px', height: '20px', color: '#636466' }} />
          </button>
        </div>

        {/* Content - Scrollable */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '20px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
          className="custom-scrollbar"
        >
          {/* Main Menu */}
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {mainMenuItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  data-tour={item.id}
                  onClick={() => onTabChange?.(item.id)}
                  style={{
                    height: '40px',
                    borderRadius: '8px',
                    padding: '0 12px',
                    backgroundColor: isActive ? '#ffffff' : 'transparent',
                    border: isActive ? '1px solid #e7e7e9' : '1px solid transparent',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    width: '100%',
                    justifyContent: isCollapsed ? 'center' : 'flex-start',
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.5)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.backgroundColor = 'transparent';
                    }
                  }}
                >
                  <Icon style={{ width: '20px', height: '20px', color: '#636466', flexShrink: 0 }} />
                  {!isCollapsed && (
                    <span
                      style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '14px',
                        fontWeight: 500,
                        lineHeight: '20px',
                        letterSpacing: '-0.084px',
                        color: '#636466',
                        flex: 1,
                        textAlign: 'left',
                      }}
                    >
                      {item.label}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Divider */}
          {!isCollapsed && (
            <div
              style={{
                height: '1px',
                backgroundColor: '#c3c3c4',
                opacity: 0.2,
              }}
            />
          )}

          {/* Removed: Onboarding Checklist (replaced by ProductTour) */}

          {/* Agent Menu */}
          {!isCollapsed && (
            <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {agentMenuItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onTabChange?.(item.id)}
                    style={{
                      height: '40px',
                      borderRadius: '8px',
                      padding: '0 12px',
                      backgroundColor: isActive ? 'rgba(97, 114, 243, 0.1)' : 'transparent',
                      border: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      cursor: 'pointer',
                      transition: 'background-color 0.2s',
                      width: '100%',
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.5)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.backgroundColor = 'transparent';
                      }
                    }}
                  >
                    <Icon style={{ width: '20px', height: '20px', color: isActive ? '#6172f3' : item.color, flexShrink: 0 }} />
                    <span
                      style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '14px',
                        fontWeight: isActive ? 600 : 500,
                        lineHeight: '20px',
                        letterSpacing: '-0.084px',
                        color: isActive ? '#6172f3' : '#636466',
                        flex: 1,
                        textAlign: 'left',
                      }}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* Spacer - pushes upgrade card to bottom */}
          <div style={{ flex: 1 }} />

          {/* Upgrade Card - only show if user is on free tier or no active subscription (after loading) */}
          {!isCollapsed && subscriptionLoaded && (!subscription || subscription.planTier === 'free') && (
            <div
              style={{
                borderRadius: '12px',
                backgroundColor: '#ffffff',
                border: '1px solid #e7e7e9',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                marginTop: 'auto',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div
                    style={{
                      padding: '10px',
                      borderRadius: '8px',
                      backgroundColor: '#ffffff',
                      boxShadow: '0px 1px 2px 0px rgba(102,170,253,0.13), 0px 0px 0px 1px rgba(102,170,253,0.08)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Sparkles style={{ width: '20px', height: '20px', color: '#6172f3' }} />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                    <span
                      style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '14px',
                        fontWeight: 400,
                        lineHeight: '20px',
                        color: '#0f1013',
                      }}
                    >
                      Current Plan
                    </span>
                    <span
                      style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '14px',
                        fontWeight: 500,
                        lineHeight: '20px',
                        color: '#0f1013',
                      }}
                    >
                      Pro trial
                    </span>
                  </div>
                </div>
                <p
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '12px',
                    fontWeight: 400,
                    lineHeight: '16px',
                    color: '#636466',
                    margin: 0,
                  }}
                >
                  Upgrade to pro get the latest and exclusive features
                </p>
              </div>
              <button
                onClick={() => onTabChange?.('pricing')}
                style={{
                  padding: '10px',
                  borderRadius: '8px',
                  background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  width: '100%',
                  boxShadow: '0px 2px 4px 0px rgba(245, 158, 11, 0.3)',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%)';
                  e.currentTarget.style.boxShadow = '0px 4px 8px 0px rgba(245, 158, 11, 0.4)';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)';
                  e.currentTarget.style.boxShadow = '0px 2px 4px 0px rgba(245, 158, 11, 0.3)';
                  e.currentTarget.style.transform = 'translateY(0)';
                }}
              >
                <Rocket style={{ width: '18px', height: '18px', color: '#ffffff' }} />
                <span
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '14px',
                    fontWeight: 600,
                    lineHeight: '20px',
                    letterSpacing: '-0.084px',
                    color: '#ffffff',
                  }}
                >
                  Upgrade to Pro
                </span>
              </button>
            </div>
          )}

          {/* Footer Menu Items */}
          {!isCollapsed && (
            <div style={{ padding: '12px', borderTop: '1px solid #e7e7e9', marginTop: 'auto' }}>
              {footerMenuItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onTabChange?.(item.id)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      backgroundColor: isActive ? '#e0eaff' : 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      transition: 'background-color 0.2s',
                      marginBottom: '4px',
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) e.currentTarget.style.backgroundColor = '#f8f8f8';
                    }}
                    onMouseLeave={(e) => {
                      if (!isActive) e.currentTarget.style.backgroundColor = 'transparent';
                    }}
                  >
                    <Icon
                      style={{
                        width: '20px',
                        height: '20px',
                        color: isActive ? '#6172f3' : '#636466',
                      }}
                    />
                    <span
                      style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '14px',
                        fontWeight: isActive ? 600 : 500,
                        lineHeight: '20px',
                        letterSpacing: '-0.084px',
                        color: isActive ? '#6172f3' : '#636466',
                      }}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {workspace && (
        <CreateAgentModal
          workspace={workspace}
          isOpen={isCreateAgentOpen}
          onClose={() => setIsCreateAgentOpen(false)}
        />
      )}

      {chatAgentId && workspace && (
        <AgentChat
          agentId={chatAgentId}
          agentName={chatAgentName}
          workspaceId={workspace.id}
          isOpen={!!chatAgentId}
          onClose={() => {
            setChatAgentId(null);
            setChatAgentName('');
          }}
        />
      )}

      {toolsAgentId && (
        <Dialog
          open={!!toolsAgentId}
          onOpenChange={() => {
            setToolsAgentId(null);
            setToolsAgentName('');
          }}
        >
          <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Manage Tools - {toolsAgentName}</DialogTitle>
            </DialogHeader>
            <AgentToolsManager agentId={toolsAgentId} agentName={toolsAgentName} />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
