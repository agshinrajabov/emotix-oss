'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { getChatHistory, getAgentContext, sendMessageToAgent, ChatMessage } from '@/lib/api/agentChat';
import { digitalOfficeApi } from '@/lib/api/digitalOffice';
import {
    ArrowLeft,
    Send,
    Bot,
    Brain,
    MessageCircle,
} from 'lucide-react';
import { LoadingScreen, GenericAnimation, InlineSpinner } from '@/components/loading';

// Design System Colors — using CSS custom properties
const COLORS = {
    primary: 'var(--accent)',
    success: 'var(--success)',
    warning: 'var(--warning)',
    danger: 'var(--error)',
    info: 'var(--info)',
    secondary: 'var(--stone)',
    border: 'var(--whisper)',
    bg: 'var(--paper)',
    white: '#ffffff',
    text: 'var(--ink)',
    textSecondary: 'var(--stone)',
};

export default function ProjectChatPage() {
    const params = useParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const productId = params.productId as string;
    const chatContainerRef = useRef<HTMLDivElement>(null);

    const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);

    // Fetch project agents
    const { data: officeData, isLoading: loadingProject } = useQuery({
        queryKey: ['digital-office', productId],
        queryFn: () => digitalOfficeApi.getOffice(productId),
        enabled: !!productId,
    });

    // Fetch chat history for selected agent
    const { data: chatHistory, isLoading: loadingHistory } = useQuery({
        queryKey: ['chat-history', selectedAgentId],
        queryFn: () => getChatHistory(selectedAgentId!, 50),
        enabled: !!selectedAgentId,
    });

    // Fetch agent context
    const { data: agentContext } = useQuery({
        queryKey: ['agent-context', selectedAgentId],
        queryFn: () => getAgentContext(selectedAgentId!),
        enabled: !!selectedAgentId,
    });

    // Redirect chatMode projects to the new chat view
    useEffect(() => {
        if (officeData?.project?.chatMode) {
            router.push(`/chat/${productId}`);
        }
    }, [officeData, router, productId]);

    // Auto-select first agent
    useEffect(() => {
        if (officeData?.agents?.length && !selectedAgentId) {
            setSelectedAgentId(officeData.agents[0].id);
        }
    }, [officeData, selectedAgentId]);

    // Scroll to bottom on new messages
    useEffect(() => {
        if (chatContainerRef.current) {
            chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
        }
    }, [chatHistory]);

    const handleSendMessage = async () => {
        if (!message.trim() || !selectedAgentId || sending) return;

        setSending(true);
        try {
            await sendMessageToAgent(selectedAgentId, message);
            setMessage('');
            queryClient.invalidateQueries({ queryKey: ['chat-history', selectedAgentId] });
        } catch (error) {
            console.error('Failed to send message:', error);
        } finally {
            setSending(false);
        }
    };

    if (loadingProject) {
        return <LoadingScreen animation={<GenericAnimation />} text="Loading chat..." />;
    }

    const selectedAgent = officeData?.agents?.find(a => a.id === selectedAgentId);

    return (
        <div style={{ fontFamily: 'Inter, sans-serif' }}>
            {/* Action Bar */}
            <div style={{
                backgroundColor: '#fff',
                borderBottom: '1px solid #e7e7e9',
                padding: '16px 24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <button
                        onClick={() => router.push(`/office/${productId}`)}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '6px 10px',
                            backgroundColor: 'transparent',
                            border: '1px solid #e7e7e9',
                            borderRadius: 6,
                            cursor: 'pointer',
                            fontSize: 13,
                            color: '#636466',
                        }}
                    >
                        <ArrowLeft style={{ width: 14, height: 14 }} />
                        Back
                    </button>

                    <div>
                        <h1 style={{
                            fontSize: 18,
                            fontWeight: 600,
                            color: '#0f1013',
                            margin: 0,
                        }}>
                            Chat with Agents
                        </h1>
                        <p style={{
                            fontSize: 12,
                            color: '#939395',
                            margin: '4px 0 0 0',
                        }}>
                            Direct conversation with your AI team
                        </p>
                    </div>
                </div>
            </div>

            {/* Main Content - Grid Layout */}
            <main style={{
                display: 'grid',
                gridTemplateColumns: '300px 1fr',
                gap: 24,
                padding: 24,
                height: 'calc(100vh - 56px - 73px)',
                maxHeight: 'calc(100vh - 56px - 73px)',
                overflow: 'hidden',
                backgroundColor: COLORS.bg,
            }}>
                {/* Left Sidebar - Agent List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16, overflow: 'hidden', minHeight: 0 }}>
                    {/* Agent Team */}
                    <aside style={{
                        backgroundColor: '#fff',
                        border: '1px solid #e7e7e9',
                        borderRadius: 12,
                        padding: 16,
                        flexShrink: 0,
                    }}>
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            marginBottom: 16,
                        }}>
                            <Bot style={{ width: 16, height: 16, color: '#636466' }} />
                            <h2 style={{ fontSize: 14, fontWeight: 600, color: '#0f1013', margin: 0 }}>
                                Team ({officeData?.agents?.length || 0})
                            </h2>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {officeData?.agents?.map((agent: any) => (
                                <button
                                    key={agent.id}
                                    onClick={() => setSelectedAgentId(agent.id)}
                                    aria-label={agent.name}
                                    aria-pressed={selectedAgentId === agent.id}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 10,
                                        padding: '10px 12px',
                                        backgroundColor: selectedAgentId === agent.id ? '#f0f3ff' : '#f8f8f8',
                                        border: selectedAgentId === agent.id ? '1px solid #6172f3' : '1px solid transparent',
                                        borderRadius: 8,
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        width: '100%',
                                        transition: 'all 0.15s',
                                    }}
                                >
                                    <div style={{
                                        width: 36,
                                        height: 36,
                                        borderRadius: '50%',
                                        backgroundColor: agent.color || '#6172f3',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: '#fff',
                                        fontSize: 13,
                                        fontWeight: 600,
                                    }}>
                                        {agent.name?.split(' ').filter((n: string) => n.length > 0 && /^[a-zA-Z]/.test(n)).map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() || 'AI'}
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: 13, fontWeight: 500, color: '#0f1013' }}>
                                            {agent.name}
                                        </div>
                                        <div style={{ fontSize: 11, color: '#939395' }}>
                                            {agent.role}
                                        </div>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </aside>

                    {/* Agent Context */}
                    {agentContext && (
                        <aside style={{
                            backgroundColor: '#fff',
                            border: '1px solid #e7e7e9',
                            borderRadius: 12,
                            padding: 16,
                            maxHeight: 200,
                            overflow: 'auto',
                        }}>
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                marginBottom: 12,
                            }}>
                                <Brain style={{ width: 16, height: 16, color: '#636466' }} />
                                <h2 style={{ fontSize: 14, fontWeight: 600, color: '#0f1013', margin: 0 }}>
                                    Memory ({agentContext.memories.length})
                                </h2>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                {agentContext.memories.slice(0, 3).map((mem) => (
                                    <div key={mem.id} style={{
                                        fontSize: 11,
                                        color: '#636466',
                                        padding: '6px 8px',
                                        backgroundColor: '#f8f8f8',
                                        borderRadius: 6,
                                        lineHeight: 1.4,
                                    }}>
                                        {mem.content.length > 80 ? mem.content.slice(0, 80) + '...' : mem.content}
                                    </div>
                                ))}
                            </div>
                        </aside>
                    )}
                </div>

                {/* Right Column - Chat Area */}
                <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    backgroundColor: '#fff',
                    border: '1px solid #e7e7e9',
                    borderRadius: 12,
                    overflow: 'hidden',
                }}>
                    {/* Chat Header */}
                    {selectedAgent && (
                        <div style={{
                            padding: '16px 20px',
                            borderBottom: '1px solid #e7e7e9',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 12,
                        }}>
                            <div style={{
                                width: 40,
                                height: 40,
                                borderRadius: '50%',
                                backgroundColor: selectedAgent.color || '#6172f3',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#fff',
                                fontSize: 14,
                                fontWeight: 600,
                            }}>
                                {selectedAgent.name?.split(' ').filter((n: string) => n.length > 0 && /^[a-zA-Z]/.test(n)).map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() || 'AI'}
                            </div>
                            <div>
                                <div style={{ fontSize: 14, fontWeight: 600, color: '#0f1013' }}>
                                    {selectedAgent.name}
                                </div>
                                <div style={{ fontSize: 12, color: '#636466' }}>
                                    {selectedAgent.role} • {selectedAgent.seniorityLevel}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Messages */}
                    <div
                        ref={chatContainerRef}
                        style={{
                            flex: 1,
                            padding: 20,
                            overflowY: 'auto',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 16,
                        }}
                    >
                        {loadingHistory ? (
                            <div style={{ textAlign: 'center', padding: 40 }}>
                                <InlineSpinner size="md" />
                            </div>
                        ) : chatHistory?.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: 60, color: '#939395' }}>
                                <MessageCircle style={{ width: 48, height: 48, margin: '0 auto 16px', color: '#e7e7e9' }} />
                                <p style={{ fontSize: 14, margin: 0 }}>No messages yet</p>
                                <p style={{ fontSize: 12, margin: '4px 0 0 0' }}>Start a conversation with {selectedAgent?.name}</p>
                            </div>
                        ) : (
                            chatHistory?.map((msg: ChatMessage) => (
                                <div
                                    key={msg.id}
                                    style={{
                                        display: 'flex',
                                        justifyContent: msg.senderType === 'user' ? 'flex-end' : 'flex-start',
                                    }}
                                >
                                    <div style={{
                                        maxWidth: '70%',
                                        padding: '12px 16px',
                                        borderRadius: 12,
                                        backgroundColor: msg.senderType === 'user' ? COLORS.primary : '#f0f0f1',
                                        color: msg.senderType === 'user' ? '#fff' : '#0f1013',
                                    }}>
                                        <div style={{ fontSize: 13, lineHeight: 1.5 }}>{msg.content}</div>
                                        <div style={{
                                            fontSize: 10,
                                            marginTop: 6,
                                            opacity: 0.7,
                                        }}>
                                            {new Date(msg.timestamp).toLocaleTimeString()}
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Input Area */}
                    <div style={{
                        padding: '16px 20px',
                        borderTop: '1px solid #e7e7e9',
                        display: 'flex',
                        gap: 12,
                    }}>
                        <input
                            type="text"
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                            placeholder={`Message ${selectedAgent?.name || 'agent'}...`}
                            disabled={!selectedAgentId || sending}
                            style={{
                                flex: 1,
                                padding: '12px 16px',
                                borderRadius: 8,
                                border: '1px solid #e7e7e9',
                                fontSize: 14,
                                outline: 'none',
                            }}
                        />
                        <button
                            onClick={handleSendMessage}
                            disabled={!message.trim() || !selectedAgentId || sending}
                            style={{
                                padding: '12px 20px',
                                borderRadius: 8,
                                border: 'none',
                                backgroundColor: COLORS.primary,
                                color: '#fff',
                                cursor: !message.trim() || sending ? 'not-allowed' : 'pointer',
                                opacity: !message.trim() || sending ? 0.6 : 1,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                fontSize: 14,
                                fontWeight: 500,
                            }}
                        >
                            {sending ? (
                                <InlineSpinner size="md" />
                            ) : (
                                <Send style={{ width: 16, height: 16 }} />
                            )}
                            Send
                        </button>
                    </div>
                </div>
            </main>
        </div>
    );
}
