'use client';

import React, { useState } from 'react';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { MessageCircle, Bot } from 'lucide-react';
import { AgentChat } from './AgentChat';
import { getUsage } from '@/lib/api/usage';
import { toast } from 'sonner';

interface AgentChatSelectionProps {
  workspaceId: string;
}

export function AgentChatSelection({ workspaceId }: AgentChatSelectionProps) {
  const { agents } = useWorkspaceStore();
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [selectedAgentName, setSelectedAgentName] = useState<string>('');

  const handleAgentSelect = async (agentId: string, agentName: string) => {
    try {
      const usage = await getUsage(workspaceId);
      if (usage.usage.chatMessages.current >= usage.usage.chatMessages.limit) {
        toast.error(
          `Monthly chat limit reached (${usage.usage.chatMessages.limit} messages). Upgrade or wait until next month.`,
          { duration: 5000 }
        );
        return;
      }
      setSelectedAgentId(agentId);
      setSelectedAgentName(agentName);
    } catch (error) {
      // Fallback: Allow chat if usage check fails
      setSelectedAgentId(agentId);
      setSelectedAgentName(agentName);
    }
  };

  const handleCloseChat = () => {
    setSelectedAgentId(null);
    setSelectedAgentName('');
  };

  if (agents.length === 0) {
    return (
      <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid #e7e7e9' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <MessageCircle style={{ width: '20px', height: '20px', color: '#636466' }} />
              <h2 style={{ fontSize: '18px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0 }}>
                Chat with Agents
              </h2>
            </div>
            <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
              Select an agent to start a conversation
            </p>
          </div>
        </div>
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center', 
          minHeight: '400px',
          textAlign: 'center'
        }}>
          <div>
            <Bot style={{ 
              width: '48px', 
              height: '48px', 
              color: '#e7e7e9', 
              margin: '0 auto 16px',
              opacity: 0.5
            }} />
            <p style={{ 
              fontSize: '14px', 
              fontFamily: 'Inter, sans-serif', 
              color: '#636466', 
              margin: '0 0 4px 0' 
            }}>
              No agents available
            </p>
            <p style={{ 
              fontSize: '12px', 
              fontFamily: 'Inter, sans-serif', 
              color: '#939395', 
              margin: 0 
            }}>
              Create agents to start chatting with them
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid #e7e7e9' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <MessageCircle style={{ width: '20px', height: '20px', color: '#636466' }} />
              <h2 style={{ fontSize: '18px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0 }}>
                Chat with Agents
              </h2>
            </div>
            <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
              Select an agent to start a conversation
            </p>
          </div>
        </div>

        {/* Agent Grid */}
        <div style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', 
          gap: '16px' 
        }}>
          {agents.map((agent) => (
            <button
              key={agent.id}
              onClick={() => handleAgentSelect(agent.id, agent.name)}
              style={{
                padding: '20px',
                borderRadius: '8px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff',
                cursor: 'pointer',
                transition: '0.2s',
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
              className="button-hover"
            >
              {/* Agent Avatar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ 
                  width: '48px', 
                  height: '48px', 
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #6172f3 0%, #3538cd 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  fontSize: '18px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  flexShrink: 0,
                }}>
                  {agent.name.substring(0, 2).toUpperCase()}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ 
                    fontSize: '15px', 
                    fontWeight: 600, 
                    fontFamily: 'Inter, sans-serif', 
                    color: '#0f1013',
                    marginBottom: '2px',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}>
                    {agent.name}
                  </div>
                  <div style={{ 
                    fontSize: '12px', 
                    fontFamily: 'Inter, sans-serif', 
                    color: '#636466',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}>
                    {agent.role}
                  </div>
                </div>
              </div>

              {/* Agent Info */}
              <div style={{ 
                fontSize: '12px', 
                fontFamily: 'Inter, sans-serif', 
                color: '#636466',
                lineHeight: '18px',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}>
                {agent.role || 'Click to start a conversation with this agent'}
              </div>

              {/* Chat Button */}
              <div style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '6px',
                paddingTop: '8px',
                borderTop: '1px solid #e7e7e9',
                color: '#6172f3',
                fontSize: '13px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif'
              }}>
                <MessageCircle style={{ width: '14px', height: '14px' }} />
                Start Chat
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Chat Modal */}
      {selectedAgentId && (
        <AgentChat
          agentId={selectedAgentId}
          agentName={selectedAgentName}
          workspaceId={workspaceId}
          isOpen={!!selectedAgentId}
          onClose={handleCloseChat}
        />
      )}
    </>
  );
}

