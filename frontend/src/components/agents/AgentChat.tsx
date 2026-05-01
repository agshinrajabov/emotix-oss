'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getChatHistory, getAgentContext, sendMessageToAgent } from '@/lib/api/agentChat';
import { wsClient } from '@/lib/websocket';
import {
  Send,
  Brain,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  X,
} from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import ReactMarkdown from 'react-markdown';

interface AgentChatProps {
  agentId: string;
  agentName: string;
  workspaceId?: string;
  isOpen: boolean;
  onClose: () => void;
}

export function AgentChat({ agentId, agentName, workspaceId: _workspaceId, isOpen, onClose }: AgentChatProps) {
  const [message, setMessage] = useState('');
  const [showContext, setShowContext] = useState(true);
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const queryClient = useQueryClient();

  // Fetch chat history
  const { data: chatHistory = [], isLoading: isLoadingHistory } = useQuery({
    queryKey: ['agent-chat-history', agentId],
    queryFn: () => getChatHistory(agentId),
    enabled: isOpen,
  });

  // Fetch agent context
  const { data: context, isLoading: isLoadingContext } = useQuery({
    queryKey: ['agent-context', agentId],
    queryFn: () => getAgentContext(agentId),
    enabled: isOpen,
  });

  // Send message mutation
  const sendMessageMutation = useMutation({
    mutationFn: (msg: string) => sendMessageToAgent(agentId, msg),
    onMutate: () => {
      setIsTyping(true);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agent-chat-history', agentId] });
      setMessage('');
      setIsTyping(false);
      scrollToBottom();
    },
    onError: () => {
      setIsTyping(false);
    },
  });

  // WebSocket listener for real-time messages
  useEffect(() => {
    if (!isOpen) return;

    const handleChatMessage = (data: any) => {
      if (data.agentMessage?.agentId === agentId) {
        queryClient.invalidateQueries({ queryKey: ['agent-chat-history', agentId] });
        scrollToBottom();
      }
    };

    wsClient.on('agent_chat_message', handleChatMessage);

    return () => {
      wsClient.off('agent_chat_message', handleChatMessage);
    };
  }, [agentId, isOpen, queryClient]);

  // Scroll to bottom when messages change
  useEffect(() => {
    scrollToBottom();
  }, [chatHistory]);

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const handleSend = () => {
    if (!message.trim() || sendMessageMutation.isPending) return;
    sendMessageMutation.mutate(message);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 50,
      padding: '20px',
    }}>
      <div style={{
        width: '100%',
        maxWidth: '1400px',
        height: '85vh',
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
      }}>
        {/* Header */}
        <div style={{
          padding: '20px 24px',
          borderBottom: '1px solid #e7e7e9',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #6172f3 0%, #3538cd 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 600,
              fontFamily: 'Inter, sans-serif',
            }}>
              {getInitials(agentName)}
            </div>
            <div>
              <h2 style={{
                fontSize: '14px',
                fontWeight: 600,
                fontFamily: 'Inter, sans-serif',
                color: '#0f1013',
                margin: 0,
              }}>
                {agentName}
              </h2>
              {context && (
                <p style={{
                  fontSize: '11px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#939395',
                  margin: 0,
                }}>
                  {context.agent.seniority} • {context.agent.role}
                </p>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              onClick={() => setShowContext(!showContext)}
              style={{
                height: '30px',
                padding: '0 10px',
                borderRadius: '6px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff',
                color: '#636466',
                fontSize: '12px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                transition: '0.2s',
              }}
              className="button-hover"
            >
              {showContext ? (
                <>
                  <ChevronRight style={{ width: '13px', height: '13px' }} />
                  Hide
                </>
              ) : (
                <>
                  <ChevronLeft style={{ width: '13px', height: '13px' }} />
                  Show
                </>
              )}
            </button>
            <button
              onClick={onClose}
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '6px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: '0.2s',
              }}
              className="button-hover"
            >
              <X style={{ width: '15px', height: '15px', color: '#636466' }} />
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
          {/* Main Chat Area */}
          <div style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            borderRight: showContext ? '1px solid #e7e7e9' : 'none',
          }}>
            {/* Messages */}
            <div style={{
              flex: 1,
              overflowY: 'auto',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}>
              {isLoadingHistory ? (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '40px',
                }}>
                  <InlineSpinner size="md" />
                </div>
              ) : chatHistory.length === 0 ? (
                <div style={{
                  textAlign: 'center',
                  padding: '40px',
                  color: '#636466',
                  fontSize: '13px',
                  fontFamily: 'Inter, sans-serif',
                }}>
                  <p>No messages yet. Start a conversation!</p>
                </div>
              ) : (
                <>
                  {chatHistory.map((msg) => (
                    <div
                      key={msg.id}
                      style={{
                        display: 'flex',
                        justifyContent: msg.senderType === 'user' ? 'flex-end' : 'flex-start',
                      }}
                    >
                      <div style={{
                        maxWidth: '65%',
                        borderRadius: '10px',
                        padding: '10px 14px',
                        backgroundColor: msg.senderType === 'user' ? '#6172f3' : '#f8f9fa',
                        color: msg.senderType === 'user' ? '#ffffff' : '#0f1013',
                      }}>
                        <div style={{
                          fontSize: '13px',
                          fontFamily: 'Inter, sans-serif',
                          lineHeight: '18px',
                        }}>
                          {msg.senderType === 'agent' ? (
                            <ReactMarkdown>{msg.content}</ReactMarkdown>
                          ) : (
                            <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{msg.content}</p>
                          )}
                        </div>
                        <p style={{
                          fontSize: '10px',
                          fontFamily: 'Inter, sans-serif',
                          marginTop: '6px',
                          opacity: msg.senderType === 'user' ? 0.8 : 0.5,
                          margin: '6px 0 0 0',
                        }}>
                          {new Date(msg.timestamp).toLocaleTimeString()}
                        </p>
                      </div>
                    </div>
                  ))}
                  {isTyping && (
                    <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                      <div style={{
                        borderRadius: '8px',
                        padding: '12px 16px',
                        backgroundColor: '#f8f9ff',
                      }}>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <span style={{
                            width: '8px',
                            height: '8px',
                            backgroundColor: '#636466',
                            borderRadius: '50%',
                            animation: 'bounce 1.4s infinite ease-in-out both',
                            animationDelay: '0ms',
                          }} />
                          <span style={{
                            width: '8px',
                            height: '8px',
                            backgroundColor: '#636466',
                            borderRadius: '50%',
                            animation: 'bounce 1.4s infinite ease-in-out both',
                            animationDelay: '150ms',
                          }} />
                          <span style={{
                            width: '8px',
                            height: '8px',
                            backgroundColor: '#636466',
                            borderRadius: '50%',
                            animation: 'bounce 1.4s infinite ease-in-out both',
                            animationDelay: '300ms',
                          }} />
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            {/* Input Area */}
            <div style={{
              borderTop: '1px solid #e7e7e9',
              padding: '16px 20px',
              flexShrink: 0,
            }}>
              <div style={{ display: 'flex', gap: '10px' }}>
                <textarea
                  ref={textareaRef}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={`Message ${agentName}...`}
                  disabled={sendMessageMutation.isPending}
                  style={{
                    flex: 1,
                    minHeight: '44px',
                    maxHeight: '120px',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid #e7e7e9',
                    backgroundColor: '#ffffff',
                    fontSize: '13px',
                    fontFamily: 'Inter, sans-serif',
                    color: '#0f1013',
                    resize: 'none',
                    outline: 'none',
                  }}
                  className="login-input"
                />
                <button
                  onClick={handleSend}
                  disabled={!message.trim() || sendMessageMutation.isPending}
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'var(--accent)',
                    color: '#ffffff',
                    cursor: (!message.trim() || sendMessageMutation.isPending) ? 'not-allowed' : 'pointer',
                    opacity: (!message.trim() || sendMessageMutation.isPending) ? 0.5 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: '0.2s',
                    flexShrink: 0,
                  }}
                  className="login-button"
                >
                  {sendMessageMutation.isPending ? (
                    <InlineSpinner size="md" />
                  ) : (
                    <Send style={{ width: '18px', height: '18px' }} />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Context Sidebar */}
          {showContext && (
            <div style={{
              width: '300px',
              backgroundColor: '#fafafa',
              overflowY: 'auto',
              padding: '20px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}>
              {isLoadingContext ? (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '40px',
                }}>
                  <InlineSpinner size="md" />
                </div>
              ) : context ? (
                <>
                  {/* Agent Info */}
                  <div style={{
                    padding: '14px',
                    borderRadius: '8px',
                    border: '1px solid #e7e7e9',
                    backgroundColor: '#ffffff',
                  }}>
                    <h3 style={{
                      fontSize: '12px',
                      fontWeight: 600,
                      fontFamily: 'Inter, sans-serif',
                      color: '#0f1013',
                      margin: '0 0 10px 0',
                    }}>
                      Agent Profile
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div>
                        <p style={{
                          fontSize: '11px',
                          fontFamily: 'Inter, sans-serif',
                          color: '#636466',
                          margin: '0 0 2px 0',
                        }}>
                          Role
                        </p>
                        <p style={{
                          fontSize: '12px',
                          fontWeight: 500,
                          fontFamily: 'Inter, sans-serif',
                          color: '#0f1013',
                          margin: 0,
                        }}>
                          {context.agent.role}
                        </p>
                      </div>
                      <div>
                        <p style={{
                          fontSize: '11px',
                          fontFamily: 'Inter, sans-serif',
                          color: '#636466',
                          margin: '0 0 2px 0',
                        }}>
                          Seniority
                        </p>
                        <span style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          border: '1px solid #e7e7e9',
                          fontSize: '11px',
                          fontWeight: 500,
                          fontFamily: 'Inter, sans-serif',
                          color: '#636466',
                          display: 'inline-block',
                        }}>
                          {context.agent.seniority}
                        </span>
                      </div>
                      {context.agent.personalityTraits && (
                        <>
                          <div style={{ height: '1px', backgroundColor: '#e7e7e9', margin: '4px 0' }} />
                          <div>
                            <p style={{
                              fontSize: '11px',
                              fontFamily: 'Inter, sans-serif',
                              color: '#636466',
                              margin: '0 0 4px 0',
                            }}>
                              Communication Style
                            </p>
                            <span style={{
                              padding: '2px 8px',
                              borderRadius: '4px',
                              backgroundColor: '#f8f9ff',
                              fontSize: '11px',
                              fontFamily: 'Inter, sans-serif',
                              color: '#6172f3',
                              display: 'inline-block',
                            }}>
                              {context.agent.personalityTraits.communicationStyle || 'Professional'}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Memories */}
                  {context.memories.length > 0 && (
                    <div style={{
                      padding: '14px',
                      borderRadius: '8px',
                      border: '1px solid #e7e7e9',
                      backgroundColor: '#ffffff',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
                        <Brain style={{ width: '13px', height: '13px', color: '#8b5cf6' }} />
                        <h3 style={{
                          fontSize: '12px',
                          fontWeight: 600,
                          fontFamily: 'Inter, sans-serif',
                          color: '#0f1013',
                          margin: 0,
                        }}>
                          Memories
                        </h3>
                      </div>
                      <div style={{
                        maxHeight: '200px',
                        overflowY: 'auto',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px',
                      }}>
                        {context.memories.slice(0, 5).map((memory) => (
                          <div key={memory.id}>
                            <p style={{
                              fontSize: '12px',
                              fontFamily: 'Inter, sans-serif',
                              color: '#0f1013',
                              margin: '0 0 4px 0',
                              lineHeight: '18px',
                            }}>
                              {memory.content}
                            </p>
                            <p style={{
                              fontSize: '10px',
                              fontFamily: 'Inter, sans-serif',
                              color: '#939395',
                              margin: 0,
                            }}>
                              {new Date(memory.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Recent Tasks */}
                  {context.recentTasks.length > 0 && (
                    <div style={{
                      padding: '14px',
                      borderRadius: '8px',
                      border: '1px solid #e7e7e9',
                      backgroundColor: '#ffffff',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
                        <CheckCircle2 style={{ width: '13px', height: '13px', color: '#16a34a' }} />
                        <h3 style={{
                          fontSize: '12px',
                          fontWeight: 600,
                          fontFamily: 'Inter, sans-serif',
                          color: '#0f1013',
                          margin: 0,
                        }}>
                          Recent Work
                        </h3>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {context.recentTasks.slice(0, 3).map((task) => (
                          <div key={task.id}>
                            <p style={{
                              fontSize: '12px',
                              fontWeight: 500,
                              fontFamily: 'Inter, sans-serif',
                              color: '#0f1013',
                              margin: '0 0 2px 0',
                            }}>
                              {task.title}
                            </p>
                            {task.projectName && (
                              <p style={{
                                fontSize: '11px',
                                fontFamily: 'Inter, sans-serif',
                                color: '#636466',
                                margin: '0 0 2px 0',
                              }}>
                                {task.projectName}
                              </p>
                            )}
                            <p style={{
                              fontSize: '10px',
                              fontFamily: 'Inter, sans-serif',
                              color: '#939395',
                              margin: 0,
                            }}>
                              Completed {new Date(task.completedAt).toLocaleDateString()}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
