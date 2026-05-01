'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supportApi } from '@/lib/api/support';
import { X, Send, Paperclip, Download, AlertCircle } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { format } from 'date-fns';
import { toast } from 'sonner';

interface SupportTicketConversationProps {
  ticketId: string;
  isOpen: boolean;
  onClose: () => void;
}

export function SupportTicketConversation({ ticketId, isOpen, onClose }: SupportTicketConversationProps) {
  const [message, setMessage] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  // Fetch ticket details
  const { data: ticket, isLoading: ticketLoading } = useQuery({
    queryKey: ['support-ticket', ticketId],
    queryFn: () => supportApi.getTicket(ticketId),
    enabled: isOpen && !!ticketId,
  });

  // Fetch replies
  const { data: replies = [], isLoading: repliesLoading } = useQuery({
    queryKey: ['support-ticket-replies', ticketId],
    queryFn: () => supportApi.getReplies(ticketId),
    enabled: isOpen && !!ticketId,
    refetchInterval: 5000, // Poll every 5 seconds for new replies
  });

  // Send reply mutation
  const sendReplyMutation = useMutation({
    mutationFn: (data: { message: string; attachments?: File[] }) =>
      supportApi.addReply(ticketId, data.message, data.attachments),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['support-ticket-replies', ticketId] });
      queryClient.invalidateQueries({ queryKey: ['support-ticket', ticketId] });
      queryClient.invalidateQueries({ queryKey: ['support-tickets'] });
      setMessage('');
      setAttachments([]);
      toast.success('Reply sent successfully');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'Failed to send reply');
    },
  });

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [replies]);

  const handleSend = () => {
    if (!message.trim() && attachments.length === 0) return;

    sendReplyMutation.mutate({
      message: message.trim(),
      attachments: attachments.length > 0 ? attachments : undefined,
    });
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files);
      if (attachments.length + newFiles.length > 5) {
        toast.error('Maximum 5 files allowed');
        return;
      }
      setAttachments([...attachments, ...newFiles]);
    }
  };

  const removeAttachment = (index: number) => {
    setAttachments(attachments.filter((_, i) => i !== index));
  };

  const getStatusBadge = (status: string) => {
    const styles: Record<string, { bg: string; text: string; label: string }> = {
      open: { bg: '#e0f2fe', text: '#0369a1', label: 'Open' },
      in_progress: { bg: '#fef3c7', text: '#b45309', label: 'In Progress' },
      resolved: { bg: '#d1fae5', text: '#047857', label: 'Resolved' },
      closed: { bg: '#f3f4f6', text: '#4b5563', label: 'Closed' },
    };

    const style = styles[status] || styles.open;

    return (
      <span
        style={{
          padding: '4px 12px',
          borderRadius: '12px',
          fontSize: '12px',
          fontWeight: 600,
          backgroundColor: style.bg,
          color: style.text,
        }}
      >
        {style.label}
      </span>
    );
  };

  const getCategoryBadge = (category: string) => {
    const styles: Record<string, { bg: string; text: string }> = {
      technical: { bg: '#e0e7ff', text: '#4338ca' },
      billing: { bg: '#fce7f3', text: '#be123c' },
      feature: { bg: '#dbeafe', text: '#1e40af' },
      general: { bg: '#f3f4f6', text: '#4b5563' },
    };

    const style = styles[category] || styles.general;

    return (
      <span
        style={{
          padding: '4px 12px',
          borderRadius: '12px',
          fontSize: '12px',
          fontWeight: 600,
          backgroundColor: style.bg,
          color: style.text,
          textTransform: 'capitalize',
        }}
      >
        {category}
      </span>
    );
  };

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '90%',
          maxWidth: '800px',
          height: '80vh',
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0px 20px 60px rgba(0, 0, 0, 0.3)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 24px',
            borderBottom: '1px solid #e7e7e9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            {ticketLoading ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <InlineSpinner size="md" />
                <span style={{ fontSize: '14px', color: '#636466' }}>Loading ticket...</span>
              </div>
            ) : ticket ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                  <h2
                    style={{
                      fontSize: '18px',
                      fontWeight: 600,
                      color: '#0f1013',
                      margin: 0,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {ticket.subject}
                  </h2>
                  {getStatusBadge(ticket.status)}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {getCategoryBadge(ticket.category)}
                  <span style={{ fontSize: '12px', color: '#9ca3af' }}>
                    Created {format(new Date(ticket.createdAt), 'MMM d, yyyy')}
                  </span>
                </div>
              </>
            ) : null}
          </div>
          <button
            onClick={onClose}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              border: '1px solid #e7e7e9',
              backgroundColor: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'all 0.2s',
              marginLeft: '16px',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#f8f8f8';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#ffffff';
            }}
          >
            <X style={{ width: '18px', height: '18px', color: '#636466' }} />
          </button>
        </div>

        {/* Messages */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
          className="custom-scrollbar"
        >
          {/* Original ticket message */}
          {ticket && (
            <div
              style={{
                padding: '16px',
                backgroundColor: '#f8f9fa',
                borderRadius: '12px',
                border: '1px solid #e7e7e9',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--accent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ffffff',
                    fontSize: '14px',
                    fontWeight: 600,
                  }}
                >
                  {ticket.user?.name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013' }}>
                    {ticket.user?.name || 'You'}
                  </div>
                  <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                    {format(new Date(ticket.createdAt), 'MMM d, yyyy HH:mm')}
                  </div>
                </div>
              </div>
              <div style={{ fontSize: '14px', color: '#0f1013', lineHeight: '1.6', whiteSpace: 'pre-wrap' }}>
                {ticket.message}
              </div>
              {ticket.attachments && ticket.attachments.length > 0 && (
                <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {ticket.attachments.map((file, index) => (
                    <a
                      key={index}
                      href={file.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '8px 12px',
                        backgroundColor: '#ffffff',
                        borderRadius: '8px',
                        border: '1px solid #e7e7e9',
                        textDecoration: 'none',
                        color: '#0f1013',
                        fontSize: '12px',
                        transition: 'background-color 0.2s',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = '#f8f9fa';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = '#ffffff';
                      }}
                    >
                      <Download style={{ width: '14px', height: '14px', color: '#636466' }} />
                      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {file.originalName}
                      </span>
                      <span style={{ color: '#9ca3af' }}>({(file.size / 1024).toFixed(1)} KB)</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Replies */}
          {repliesLoading && replies.length === 0 ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
              <InlineSpinner size="lg" />
            </div>
          ) : replies.length === 0 ? (
            <div
              style={{
                padding: '40px',
                textAlign: 'center',
                color: '#9ca3af',
                fontSize: '14px',
              }}
            >
              <AlertCircle style={{ width: '48px', height: '48px', margin: '0 auto 16px', color: '#9ca3af' }} />
              <p style={{ margin: 0 }}>No replies yet. Send a message to continue the conversation.</p>
            </div>
          ) : (
            replies.map((reply) => (
              <div
                key={reply.id}
                style={{
                  padding: '16px',
                  backgroundColor: reply.isAdminReply ? '#f0f9ff' : '#ffffff',
                  borderRadius: '12px',
                  border: `1px solid ${reply.isAdminReply ? '#bae6fd' : '#e7e7e9'}`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      backgroundColor: reply.isAdminReply ? '#0ea5e9' : '#6172f3',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff',
                      fontSize: '14px',
                      fontWeight: 600,
                    }}
                  >
                    {reply.isAdminReply
                      ? reply.adminName?.charAt(0)?.toUpperCase() || 'A'
                      : reply.user?.name?.charAt(0)?.toUpperCase() || 'U'}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: '#0f1013' }}>
                      {reply.isAdminReply ? reply.adminName || 'Support Team' : reply.user?.name || 'You'}
                      {reply.isAdminReply && (
                        <span
                          style={{
                            marginLeft: '8px',
                            padding: '2px 8px',
                            borderRadius: '8px',
                            fontSize: '10px',
                            fontWeight: 600,
                            backgroundColor: '#0ea5e9',
                            color: '#ffffff',
                          }}
                        >
                          SUPPORT
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                      {format(new Date(reply.createdAt), 'MMM d, yyyy HH:mm')}
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: '14px', color: '#0f1013', lineHeight: '1.6', whiteSpace: 'pre-wrap' }}>
                  {reply.message}
                </div>
                {reply.attachments && reply.attachments.length > 0 && (
                  <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {reply.attachments.map((file, index) => (
                      <a
                        key={index}
                        href={file.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '8px 12px',
                          backgroundColor: '#ffffff',
                          borderRadius: '8px',
                          border: '1px solid #e7e7e9',
                          textDecoration: 'none',
                          color: '#0f1013',
                          fontSize: '12px',
                          transition: 'background-color 0.2s',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#f8f9fa';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = '#ffffff';
                        }}
                      >
                        <Download style={{ width: '14px', height: '14px', color: '#636466' }} />
                        <span
                          style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        >
                          {file.originalName}
                        </span>
                        <span style={{ color: '#9ca3af' }}>({(file.size / 1024).toFixed(1)} KB)</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        {ticket && ticket.status !== 'closed' && (
          <div
            style={{
              padding: '16px 24px',
              borderTop: '1px solid #e7e7e9',
              flexShrink: 0,
            }}
          >
            {/* Attachments preview */}
            {attachments.length > 0 && (
              <div style={{ marginBottom: '12px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {attachments.map((file, index) => (
                  <div
                    key={index}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '6px 12px',
                      backgroundColor: '#f8f9fa',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  >
                    <Paperclip style={{ width: '12px', height: '12px', color: '#636466' }} />
                    <span style={{ maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {file.name}
                    </span>
                    <button
                      onClick={() => removeAttachment(index)}
                      style={{
                        border: 'none',
                        background: 'none',
                        cursor: 'pointer',
                        padding: 0,
                        display: 'flex',
                        alignItems: 'center',
                      }}
                    >
                      <X style={{ width: '14px', height: '14px', color: '#636466' }} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end' }}>
              <input
                type="file"
                ref={fileInputRef}
                multiple
                onChange={handleFileSelect}
                style={{ display: 'none' }}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={attachments.length >= 5 || sendReplyMutation.isPending}
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '8px',
                  border: '1px solid #e7e7e9',
                  backgroundColor: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: attachments.length >= 5 || sendReplyMutation.isPending ? 'not-allowed' : 'pointer',
                  opacity: attachments.length >= 5 || sendReplyMutation.isPending ? 0.5 : 1,
                  transition: 'all 0.2s',
                }}
                onMouseEnter={(e) => {
                  if (attachments.length < 5 && !sendReplyMutation.isPending) {
                    e.currentTarget.style.backgroundColor = '#f8f9fa';
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#ffffff';
                }}
              >
                <Paperclip style={{ width: '18px', height: '18px', color: '#636466' }} />
              </button>

              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Type your message..."
                disabled={sendReplyMutation.isPending}
                style={{
                  flex: 1,
                  minHeight: '40px',
                  maxHeight: '120px',
                  padding: '10px 12px',
                  border: '1px solid #e7e7e9',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontFamily: 'Inter, sans-serif',
                  resize: 'vertical',
                  outline: 'none',
                }}
              />

              <button
                onClick={handleSend}
                disabled={(!message.trim() && attachments.length === 0) || sendReplyMutation.isPending}
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: 'var(--accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor:
                    !message.trim() && attachments.length === 0 || sendReplyMutation.isPending
                      ? 'not-allowed'
                      : 'pointer',
                  opacity: !message.trim() && attachments.length === 0 || sendReplyMutation.isPending ? 0.5 : 1,
                  transition: 'all 0.2s',
                }}
                onMouseEnter={(e) => {
                  if ((message.trim() || attachments.length > 0) && !sendReplyMutation.isPending) {
                    e.currentTarget.style.backgroundColor = '#4f5fd8';
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#6172f3';
                }}
              >
                {sendReplyMutation.isPending ? (
                  <InlineSpinner size="md" />
                ) : (
                  <Send style={{ width: '18px', height: '18px', color: '#ffffff' }} />
                )}
              </button>
            </div>
          </div>
        )}

        {/* Closed ticket notice */}
        {ticket && ticket.status === 'closed' && (
          <div
            style={{
              padding: '16px 24px',
              borderTop: '1px solid #e7e7e9',
              backgroundColor: '#f8f9fa',
              textAlign: 'center',
              color: '#636466',
              fontSize: '14px',
              flexShrink: 0,
            }}
          >
            <AlertCircle style={{ width: '18px', height: '18px', display: 'inline', marginRight: '8px' }} />
            This ticket is closed. Create a new ticket if you need further assistance.
          </div>
        )}
      </div>
    </div>
  );
}

