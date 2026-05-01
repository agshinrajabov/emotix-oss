'use client';

import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, CheckCircle, AlertCircle, Mail, ArrowRight, Clock, Users, FileCheck, RefreshCw, ChevronDown, ChevronUp, ThumbsUp, ThumbsDown, MessageCircle } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { workspaceApi } from '@/lib/api/workspaces';
import { wsClient } from '@/lib/websocket';
import ReactMarkdown from 'react-markdown';
import {
  getPackagesNeedingReview,
  submitHumanReview
} from '@/lib/api/deliveryPackages';

// Design System Colors (from globals.css)
const COLORS = {
  // Surfaces
  surfacePure: '#ffffff',
  surfaceLv1: '#f8f8f8',
  surfaceHover: '#f3f4f6',

  // Text
  textPrimary: '#0f1013',
  textSecondary: '#636466',
  textTertiary: '#939395',
  textWhite: '#ffffff',

  // Strokes
  strokeSecondary: '#e7e7e9',
  strokeHover: '#c3c3c4',

  // Brand
  bluePrimary: '#6172f3',
  bluePrimaryLight: 'rgba(97, 114, 243, 0.08)',
  bluePrimaryHover: '#4f5fd7',

  // Status
  success: '#16a34a',
  successLight: 'rgba(22, 163, 74, 0.08)',
  warning: '#f59e0b',
  warningLight: 'rgba(245, 158, 11, 0.08)',
  danger: '#dc2626',
  dangerLight: 'rgba(220, 38, 38, 0.08)',
  info: '#2563eb',
  infoLight: 'rgba(37, 99, 235, 0.08)',
};

interface Message {
  id: string;
  content: string;
  type: string;
  timestamp: string;
  sender: {
    id: string;
    name: string;
    role: string;
  };
  receiver: {
    id: string;
    name: string;
    role: string;
  };
}

interface AgentConversationThreadProps {
  workspaceId: string;
  agentId?: string;
  token?: string;
}

export function AgentConversationThread({ workspaceId, agentId, token }: AgentConversationThreadProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeTab, setActiveTab] = useState<'messages' | 'review'>('messages');
  const [expandedReview, setExpandedReview] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<string>('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const initializedRef = useRef(false);
  const queryClient = useQueryClient();

  const { data: initialMessages = [], isLoading } = useQuery({
    queryKey: ['agent-messages', workspaceId],
    queryFn: () => workspaceApi.getMessages(workspaceId, { limit: 50 }),
  });

  // Fetch packages needing review
  const { data: packagesNeedingReview = [], isLoading: reviewLoading } = useQuery({
    queryKey: ['packages-needing-review', workspaceId],
    queryFn: () => token ? getPackagesNeedingReview(workspaceId, token) : Promise.resolve([]),
    enabled: !!token,
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Submit review mutation
  const reviewMutation = useMutation({
    mutationFn: async ({ packageId, action, notes }: {
      packageId: string;
      action: 'approve' | 'request_changes' | 'reject';
      notes?: string;
    }) => {
      if (!token) throw new Error('No token');
      return submitHumanReview(packageId, token, action, notes);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['packages-needing-review', workspaceId] });
      setExpandedReview(null);
      setReviewNotes('');
    },
  });

  useEffect(() => {
    initializedRef.current = false;
  }, [workspaceId]);

  useEffect(() => {
    if (initialMessages.length > 0 && !initializedRef.current) {
      setMessages(initialMessages);
      initializedRef.current = true;
    }
  }, [initialMessages]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    const handleNewMessage = (data: Message) => {
      setMessages((prev) => [...prev, data].slice(-50));
    };

    const handlePackageNeedsReview = () => {
      // Refresh the review queue when a new package needs review
      queryClient.invalidateQueries({ queryKey: ['packages-needing-review', workspaceId] });
    };

    const handlePackageReviewed = () => {
      // Refresh the review queue when a package is reviewed
      queryClient.invalidateQueries({ queryKey: ['packages-needing-review', workspaceId] });
    };

    wsClient.on('agent_message', handleNewMessage);
    wsClient.on('package_needs_review', handlePackageNeedsReview);
    wsClient.on('package_reviewed', handlePackageReviewed);

    return () => {
      wsClient.off('agent_message', handleNewMessage);
      wsClient.off('package_needs_review', handlePackageNeedsReview);
      wsClient.off('package_reviewed', handlePackageReviewed);
    };
  }, [workspaceId, queryClient]);

  const getMessageTypeConfig = (type: string) => {
    switch (type) {
      case 'approval_request':
        return {
          icon: <AlertCircle style={{ width: '14px', height: '14px' }} />,
          label: 'Approval Request',
          color: COLORS.warning,
          bgColor: COLORS.warningLight
        };
      case 'approval_response':
        return {
          icon: <CheckCircle style={{ width: '14px', height: '14px' }} />,
          label: 'Approved',
          color: COLORS.success,
          bgColor: COLORS.successLight
        };
      case 'question':
        return {
          icon: <Mail style={{ width: '14px', height: '14px' }} />,
          label: 'Question',
          color: COLORS.info,
          bgColor: COLORS.infoLight
        };
      default:
        return {
          icon: <MessageSquare style={{ width: '14px', height: '14px' }} />,
          label: 'Message',
          color: COLORS.bluePrimary,
          bgColor: COLORS.bluePrimaryLight
        };
    }
  };

  const filteredMessages = agentId
    ? messages.filter((m) => m.sender.id === agentId || m.receiver.id === agentId)
    : messages;

  if (isLoading) {
    return (
      <div style={{
        padding: '20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
        backgroundColor: COLORS.surfaceLv1,
        minHeight: '100%'
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <MessageSquare style={{ width: '20px', height: '20px', color: COLORS.textSecondary }} />
              <h1 style={{
                fontSize: '18px',
                fontWeight: 600,
                fontFamily: 'Inter, sans-serif',
                color: COLORS.textPrimary,
                margin: 0
              }}>
                Conversations
              </h1>
            </div>
            <p style={{
              fontSize: '13px',
              fontFamily: 'Inter, sans-serif',
              color: COLORS.textSecondary,
              margin: 0
            }}>
              Real-time agent communication and collaboration
            </p>
          </div>
        </div>

        {/* Loading State */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '400px',
          backgroundColor: COLORS.surfacePure,
          borderRadius: '8px',
          border: `1px solid ${COLORS.strokeSecondary}`
        }}>
          <div style={{ textAlign: 'center' }}>
            <InlineSpinner size="md" />
            <p style={{
              fontSize: '13px',
              fontFamily: 'Inter, sans-serif',
              color: COLORS.textSecondary,
              margin: 0
            }}>
              Loading conversations...
            </p>
          </div>
        </div>
      </div>
    );
  }

  const getQualityColor = (level: string) => {
    switch (level) {
      case 'excellent': return COLORS.success;
      case 'good': return COLORS.info;
      case 'fair': return COLORS.warning;
      case 'poor': return COLORS.danger;
      default: return COLORS.textSecondary;
    }
  };

  const getQualityBg = (level: string) => {
    switch (level) {
      case 'excellent': return COLORS.successLight;
      case 'good': return COLORS.infoLight;
      case 'fair': return COLORS.warningLight;
      case 'poor': return COLORS.dangerLight;
      default: return 'rgba(99, 100, 102, 0.08)';
    }
  };

  return (
    <div style={{
      padding: '20px',
      display: 'flex',
      flexDirection: 'column',
      gap: '20px',
      backgroundColor: COLORS.surfaceLv1,
      minHeight: '100%'
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <MessageSquare style={{ width: '20px', height: '20px', color: COLORS.textSecondary }} />
            <h1 style={{
              fontSize: '18px',
              fontWeight: 600,
              fontFamily: 'Inter, sans-serif',
              color: COLORS.textPrimary,
              margin: 0
            }}>
              Conversations
            </h1>
          </div>
          <p style={{
            fontSize: '13px',
            fontFamily: 'Inter, sans-serif',
            color: COLORS.textSecondary,
            margin: 0
          }}>
            Real-time agent communication and collaboration
          </p>
        </div>

        {/* Stats Badge */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 16px',
          backgroundColor: COLORS.surfacePure,
          borderRadius: '8px',
          border: `1px solid ${COLORS.strokeSecondary}`
        }}>
          <Users style={{ width: '16px', height: '16px', color: COLORS.bluePrimary }} />
          <span style={{
            fontSize: '13px',
            fontWeight: 500,
            fontFamily: 'Inter, sans-serif',
            color: COLORS.textPrimary
          }}>
            {filteredMessages.length} messages
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          onClick={() => setActiveTab('messages')}
          className="button-hover"
          style={{
            padding: '10px 20px',
            borderRadius: '8px',
            border: activeTab === 'messages' ? `1px solid ${COLORS.bluePrimary}` : `1px solid ${COLORS.strokeSecondary}`,
            backgroundColor: activeTab === 'messages' ? COLORS.bluePrimary : COLORS.surfacePure,
            color: activeTab === 'messages' ? COLORS.textWhite : COLORS.textSecondary,
            fontSize: '13px',
            fontWeight: 500,
            fontFamily: 'Inter, sans-serif',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all 0.2s',
          }}
        >
          <MessageCircle style={{ width: '16px', height: '16px' }} />
          Messages
        </button>
        <button
          onClick={() => setActiveTab('review')}
          className="button-hover"
          style={{
            padding: '10px 20px',
            borderRadius: '8px',
            border: activeTab === 'review' ? `1px solid ${COLORS.bluePrimary}` : `1px solid ${COLORS.strokeSecondary}`,
            backgroundColor: activeTab === 'review' ? COLORS.bluePrimary : COLORS.surfacePure,
            color: activeTab === 'review' ? COLORS.textWhite : COLORS.textSecondary,
            fontSize: '13px',
            fontWeight: 500,
            fontFamily: 'Inter, sans-serif',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all 0.2s',
            position: 'relative',
          }}
        >
          <FileCheck style={{ width: '16px', height: '16px' }} />
          Review Queue
          {packagesNeedingReview.length > 0 && (
            <span style={{
              position: 'absolute',
              top: '-6px',
              right: '-6px',
              backgroundColor: COLORS.danger,
              color: COLORS.textWhite,
              fontSize: '10px',
              fontWeight: 600,
              padding: '2px 6px',
              borderRadius: '10px',
              minWidth: '18px',
              textAlign: 'center',
            }}>
              {packagesNeedingReview.length}
            </span>
          )}
        </button>
      </div>

      {/* Content Container */}
      {activeTab === 'review' ? (
        /* Review Queue */
        <div style={{
          flex: 1,
          backgroundColor: COLORS.surfacePure,
          borderRadius: '8px',
          border: `1px solid ${COLORS.strokeSecondary}`,
          overflow: 'hidden'
        }}>
          {reviewLoading ? (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: '300px'
            }}>
              <InlineSpinner size="md" />
            </div>
          ) : packagesNeedingReview.length === 0 ? (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '80px 20px',
              textAlign: 'center'
            }}>
              <div style={{
                width: '56px',
                height: '56px',
                borderRadius: '12px',
                backgroundColor: COLORS.successLight,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '16px'
              }}>
                <CheckCircle style={{ width: '24px', height: '24px', color: COLORS.success }} />
              </div>
              <h3 style={{
                fontSize: '15px',
                fontWeight: 600,
                fontFamily: 'Inter, sans-serif',
                color: COLORS.textPrimary,
                margin: '0 0 8px 0'
              }}>
                All caught up
              </h3>
              <p style={{
                fontSize: '13px',
                fontFamily: 'Inter, sans-serif',
                color: COLORS.textSecondary,
                margin: 0,
                maxWidth: '320px'
              }}>
                No deliverables need your review right now. Great work!
              </p>
            </div>
          ) : (
            <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {packagesNeedingReview.map((pkg: any) => {
                const qualityGate = pkg.customSections?.qualityGate;
                const isExpanded = expandedReview === pkg.id;

                return (
                  <div
                    key={pkg.id}
                    style={{
                      backgroundColor: COLORS.surfacePure,
                      border: `1px solid ${COLORS.strokeSecondary}`,
                      borderRadius: '8px',
                      overflow: 'hidden',
                      transition: 'border-color 0.2s',
                    }}
                  >
                    {/* Review Card Header */}
                    <div
                      onClick={() => setExpandedReview(isExpanded ? null : pkg.id)}
                      style={{
                        padding: '16px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        backgroundColor: isExpanded ? COLORS.bluePrimaryLight : COLORS.surfacePure,
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                          <h3 style={{
                            fontSize: '14px',
                            fontWeight: 600,
                            fontFamily: 'Inter, sans-serif',
                            color: COLORS.textPrimary,
                            margin: 0
                          }}>
                            {pkg.title}
                          </h3>
                          {qualityGate && (
                            <span style={{
                              padding: '3px 8px',
                              borderRadius: '4px',
                              backgroundColor: getQualityBg(qualityGate.level),
                              color: getQualityColor(qualityGate.level),
                              fontSize: '11px',
                              fontWeight: 600,
                              fontFamily: 'Inter, sans-serif',
                            }}>
                              {qualityGate.score}/100
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <span style={{
                            fontSize: '12px',
                            fontFamily: 'Inter, sans-serif',
                            color: COLORS.textSecondary
                          }}>
                            {pkg.reportType || 'Report'}
                          </span>
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp style={{ width: '20px', height: '20px', color: COLORS.textSecondary }} />
                      ) : (
                        <ChevronDown style={{ width: '20px', height: '20px', color: COLORS.textSecondary }} />
                      )}
                    </div>

                    {/* Expanded Review Section */}
                    {isExpanded && (
                      <div style={{
                        padding: '16px',
                        borderTop: `1px solid ${COLORS.strokeSecondary}`,
                        backgroundColor: COLORS.bluePrimaryLight
                      }}>
                        {/* AI Quality Assessment */}
                        {qualityGate && (
                          <div style={{ marginBottom: '16px' }}>
                            <div style={{
                              fontSize: '12px',
                              fontWeight: 600,
                              fontFamily: 'Inter, sans-serif',
                              color: COLORS.textSecondary,
                              marginBottom: '8px',
                              textTransform: 'uppercase',
                              letterSpacing: '0.5px'
                            }}>
                              AI Quality Assessment
                            </div>
                            <div style={{
                              padding: '12px',
                              backgroundColor: COLORS.surfacePure,
                              borderRadius: '6px',
                              border: `1px solid ${COLORS.strokeSecondary}`,
                            }}>
                              <p style={{
                                fontSize: '13px',
                                fontFamily: 'Inter, sans-serif',
                                color: COLORS.textSecondary,
                                margin: '0 0 12px 0',
                                lineHeight: '20px'
                              }}>
                                {qualityGate.reasoning}
                              </p>

                              {qualityGate.strengths?.length > 0 && (
                                <div style={{ marginBottom: '10px' }}>
                                  <div style={{
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    color: COLORS.success,
                                    marginBottom: '4px'
                                  }}>
                                    Strengths
                                  </div>
                                  <ul style={{
                                    margin: 0,
                                    paddingLeft: '16px',
                                    fontSize: '12px',
                                    color: COLORS.textSecondary,
                                    lineHeight: '18px'
                                  }}>
                                    {qualityGate.strengths.map((s: string, i: number) => (
                                      <li key={i}>{s}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                              {qualityGate.improvements?.length > 0 && (
                                <div>
                                  <div style={{
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    color: COLORS.warning,
                                    marginBottom: '4px'
                                  }}>
                                    Areas for Improvement
                                  </div>
                                  <ul style={{
                                    margin: 0,
                                    paddingLeft: '16px',
                                    fontSize: '12px',
                                    color: COLORS.textSecondary,
                                    lineHeight: '18px'
                                  }}>
                                    {qualityGate.improvements.map((s: string, i: number) => (
                                      <li key={i}>{s}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Review Notes Input */}
                        <div style={{ marginBottom: '16px' }}>
                          <label style={{
                            fontSize: '12px',
                            fontWeight: 600,
                            fontFamily: 'Inter, sans-serif',
                            color: COLORS.textSecondary,
                            display: 'block',
                            marginBottom: '6px'
                          }}>
                            Your Review Notes (optional)
                          </label>
                          <textarea
                            value={reviewNotes}
                            onChange={(e) => setReviewNotes(e.target.value)}
                            placeholder="Add feedback for the agent..."
                            style={{
                              width: '100%',
                              minHeight: '80px',
                              padding: '10px 12px',
                              borderRadius: '6px',
                              border: `1px solid ${COLORS.strokeSecondary}`,
                              fontSize: '13px',
                              fontFamily: 'Inter, sans-serif',
                              resize: 'vertical',
                              outline: 'none',
                              backgroundColor: COLORS.surfacePure,
                            }}
                          />
                        </div>

                        {/* Action Buttons */}
                        <div style={{ display: 'flex', gap: '10px' }}>
                          <button
                            onClick={() => reviewMutation.mutate({
                              packageId: pkg.id,
                              action: 'approve',
                              notes: reviewNotes || undefined
                            })}
                            disabled={reviewMutation.isPending}
                            style={{
                              flex: 1,
                              padding: '10px 16px',
                              borderRadius: '6px',
                              border: `1px solid ${COLORS.strokeSecondary}`,
                              backgroundColor: COLORS.surfacePure,
                              color: COLORS.textPrimary,
                              fontSize: '13px',
                              fontWeight: 500,
                              fontFamily: 'Inter, sans-serif',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              transition: 'all 0.2s',
                              opacity: reviewMutation.isPending ? 0.6 : 1,
                            }}
                          >
                            <ThumbsUp style={{ width: '14px', height: '14px' }} />
                            Approve
                          </button>
                          <button
                            onClick={() => reviewMutation.mutate({
                              packageId: pkg.id,
                              action: 'request_changes',
                              notes: reviewNotes || undefined
                            })}
                            disabled={reviewMutation.isPending}
                            style={{
                              flex: 1,
                              padding: '10px 16px',
                              borderRadius: '6px',
                              border: `1px solid ${COLORS.strokeSecondary}`,
                              backgroundColor: COLORS.surfacePure,
                              color: COLORS.textPrimary,
                              fontSize: '13px',
                              fontWeight: 500,
                              fontFamily: 'Inter, sans-serif',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              transition: 'all 0.2s',
                              opacity: reviewMutation.isPending ? 0.6 : 1,
                            }}
                          >
                            <RefreshCw style={{ width: '14px', height: '14px' }} />
                            Request Changes
                          </button>
                          <button
                            onClick={() => reviewMutation.mutate({
                              packageId: pkg.id,
                              action: 'reject',
                              notes: reviewNotes || undefined
                            })}
                            disabled={reviewMutation.isPending}
                            style={{
                              flex: 1,
                              padding: '10px 16px',
                              borderRadius: '6px',
                              border: `1px solid ${COLORS.strokeSecondary}`,
                              backgroundColor: COLORS.surfacePure,
                              color: COLORS.textPrimary,
                              fontSize: '13px',
                              fontWeight: 500,
                              fontFamily: 'Inter, sans-serif',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              transition: 'all 0.2s',
                              opacity: reviewMutation.isPending ? 0.6 : 1,
                            }}
                          >
                            <ThumbsDown style={{ width: '14px', height: '14px' }} />
                            Reject
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Messages Container */
        <div
          ref={scrollRef}
          style={{
            flex: 1,
            backgroundColor: COLORS.surfacePure,
            borderRadius: '8px',
            border: `1px solid ${COLORS.strokeSecondary}`,
            overflow: 'hidden'
          }}
        >
          {filteredMessages.length === 0 ? (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '80px 20px',
              textAlign: 'center'
            }}>
              <div style={{
                width: '56px',
                height: '56px',
                borderRadius: '12px',
                backgroundColor: COLORS.bluePrimaryLight,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '16px'
              }}>
                <MessageSquare style={{ width: '24px', height: '24px', color: COLORS.bluePrimary }} />
              </div>
              <h3 style={{
                fontSize: '15px',
                fontWeight: 600,
                fontFamily: 'Inter, sans-serif',
                color: COLORS.textPrimary,
                margin: '0 0 8px 0'
              }}>
                No conversations yet
              </h3>
              <p style={{
                fontSize: '13px',
                fontFamily: 'Inter, sans-serif',
                color: COLORS.textSecondary,
                margin: 0,
                maxWidth: '320px'
              }}>
                Agent conversations will appear here when your team starts collaborating on tasks.
              </p>
            </div>
          ) : (
            <div style={{
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              overflowY: 'auto'
            }}>
              {filteredMessages.map((message) => {
                const typeConfig = getMessageTypeConfig(message.type);
                return (
                  <div
                    key={message.id}
                    style={{
                      backgroundColor: COLORS.surfacePure,
                      border: `1px solid ${COLORS.strokeSecondary}`,
                      borderRadius: '8px',
                      padding: '16px',
                      transition: 'border-color 0.2s',
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.borderColor = COLORS.strokeHover}
                    onMouseLeave={(e) => e.currentTarget.style.borderColor = COLORS.strokeSecondary}
                  >
                    {/* Message Header */}
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '12px'
                    }}>
                      {/* Sender to Receiver */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                        {/* Sender Avatar */}
                        <div style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '8px',
                          background: `linear-gradient(135deg, ${COLORS.bluePrimary} 0%, #8b5cf6 100%)`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: COLORS.textWhite,
                          fontSize: '11px',
                          fontWeight: 600,
                          fontFamily: 'Inter, sans-serif',
                          flexShrink: 0,
                        }}>
                          {message.sender.name.substring(0, 2).toUpperCase()}
                        </div>

                        <div style={{ minWidth: 0 }}>
                          <div style={{
                            fontSize: '13px',
                            fontWeight: 600,
                            fontFamily: 'Inter, sans-serif',
                            color: COLORS.textPrimary,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}>
                            {message.sender.name}
                          </div>
                          <div style={{
                            fontSize: '11px',
                            fontFamily: 'Inter, sans-serif',
                            color: COLORS.textTertiary,
                            textTransform: 'capitalize'
                          }}>
                            {message.sender.role.replace(/_/g, ' ')}
                          </div>
                        </div>

                        {/* Arrow */}
                        <ArrowRight style={{
                          width: '16px',
                          height: '16px',
                          color: COLORS.strokeHover,
                          flexShrink: 0
                        }} />

                        {/* Receiver Avatar */}
                        <div style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '8px',
                          background: `linear-gradient(135deg, ${COLORS.info} 0%, #06b6d4 100%)`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: COLORS.textWhite,
                          fontSize: '11px',
                          fontWeight: 600,
                          fontFamily: 'Inter, sans-serif',
                          flexShrink: 0,
                        }}>
                          {message.receiver.name.substring(0, 2).toUpperCase()}
                        </div>

                        <div style={{ minWidth: 0 }}>
                          <div style={{
                            fontSize: '13px',
                            fontWeight: 600,
                            fontFamily: 'Inter, sans-serif',
                            color: COLORS.textPrimary,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}>
                            {message.receiver.name}
                          </div>
                          <div style={{
                            fontSize: '11px',
                            fontFamily: 'Inter, sans-serif',
                            color: COLORS.textTertiary,
                            textTransform: 'capitalize'
                          }}>
                            {message.receiver.role.replace(/_/g, ' ')}
                          </div>
                        </div>
                      </div>

                      {/* Message Type Badge */}
                      <div style={{
                        padding: '4px 10px',
                        borderRadius: '6px',
                        backgroundColor: typeConfig.bgColor,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        color: typeConfig.color,
                        flexShrink: 0,
                      }}>
                        {typeConfig.icon}
                        <span style={{
                          fontSize: '11px',
                          fontWeight: 500,
                          fontFamily: 'Inter, sans-serif',
                        }}>
                          {typeConfig.label}
                        </span>
                      </div>
                    </div>

                    {/* Message Content */}
                    <div
                      style={{
                        fontSize: '13px',
                        fontFamily: 'Inter, sans-serif',
                        lineHeight: '20px',
                        color: COLORS.textSecondary,
                        padding: '12px 14px',
                        backgroundColor: COLORS.bluePrimaryLight,
                        borderRadius: '6px',
                        border: `1px solid ${COLORS.strokeSecondary}`
                      }}
                    >
                      <style>{`
                      .conversation-content > *:last-child {
                        margin-bottom: 0 !important;
                      }
                      .conversation-content p {
                        display: block;
                      }
                      .conversation-content strong {
                        display: block;
                        margin-bottom: 4px;
                      }
                    `}</style>
                      <div className="conversation-content">
                        <ReactMarkdown
                          components={{
                            p: ({ children }) => (
                              <p style={{ margin: '0 0 8px 0', lineHeight: '20px', display: 'block' }}>{children}</p>
                            ),
                            strong: ({ children }) => (
                              <strong style={{ fontWeight: 600, color: COLORS.textPrimary, display: 'block', marginBottom: '4px' }}>{children}</strong>
                            ),
                            em: ({ children }) => (
                              <em style={{ fontStyle: 'italic' }}>{children}</em>
                            ),
                            ul: ({ children }) => (
                              <ul style={{ margin: '8px 0', paddingLeft: '20px', listStylePosition: 'outside' }}>{children}</ul>
                            ),
                            ol: ({ children }) => (
                              <ol style={{ margin: '8px 0', paddingLeft: '20px', listStylePosition: 'outside' }}>{children}</ol>
                            ),
                            li: ({ children }) => (
                              <li style={{ margin: '4px 0', lineHeight: '20px' }}>{children}</li>
                            ),
                            h1: ({ children }) => (
                              <h1 style={{ fontSize: '14px', fontWeight: 600, margin: '0 0 8px 0', color: COLORS.textPrimary }}>{children}</h1>
                            ),
                            h2: ({ children }) => (
                              <h2 style={{ fontSize: '13px', fontWeight: 600, margin: '0 0 6px 0', color: COLORS.textPrimary }}>{children}</h2>
                            ),
                            h3: ({ children }) => (
                              <h3 style={{ fontSize: '13px', fontWeight: 600, margin: '0 0 6px 0', color: COLORS.textPrimary }}>{children}</h3>
                            ),
                          }}
                        >
                          {message.content}
                        </ReactMarkdown>
                      </div>
                    </div>

                    {/* Timestamp */}
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '11px',
                      fontFamily: 'Inter, sans-serif',
                      color: COLORS.textTertiary,
                      marginTop: '10px',
                    }}>
                      <Clock style={{ width: '12px', height: '12px' }} />
                      {new Date(message.timestamp).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
