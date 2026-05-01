'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { wsClient } from '@/lib/websocket';
import { workspaceApi } from '@/lib/api/workspaces';
import { AgentMessage } from '@/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { MessageSquare, CheckCircle2, XCircle, Clock } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

interface AgentConversationProps {
  workspaceId: string;
}

export function AgentConversation({ workspaceId }: AgentConversationProps) {
  const [messages, setMessages] = useState<AgentMessage[]>([]);

  // Fetch initial messages from backend
  const { data: initialMessages, isLoading } = useQuery({
    queryKey: ['workspace-messages', workspaceId],
    queryFn: () => workspaceApi.getMessages(workspaceId, { limit: 50 }),
    enabled: !!workspaceId,
  });

  // Set initial messages
  useEffect(() => {
    if (initialMessages) {
      setMessages(initialMessages);
    }
  }, [initialMessages]);

  // Listen for real-time messages
  useEffect(() => {
    const handleAgentMessage = (data: any) => {
      const newMessage: AgentMessage = {
        id: data.message.id,
        content: data.message.content,
        type: data.message.type,
        sender: data.sender,
        receiver: data.receiver,
        metadata: data.message.metadata,
        isRead: false,
        timestamp: data.message.timestamp,
      };
      setMessages((prev) => [newMessage, ...prev]);
    };

    wsClient.on('agent_message', handleAgentMessage);

    return () => {
      wsClient.off('agent_message', handleAgentMessage);
    };
  }, []);

  const renderMessage = (message: AgentMessage) => {
    const isDecision = message.type === 'decision_proposal';
    const isApproval = message.type === 'approval_request' || message.type === 'approval_response';

    return (
      <div key={message.id} className="mb-4 p-4 bg-white rounded-lg border">
        {/* Message Header */}
        <div className="flex items-start gap-3 mb-2">
          <Avatar className="w-10 h-10">
            <AvatarFallback className="bg-gradient-to-br from-purple-500 to-pink-500 text-white font-semibold">
              {message.sender.name.substring(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="font-semibold text-sm">{message.sender.name}</span>
              <Badge variant="outline" className="text-xs">
                {message.sender.role.replace('_', ' ')}
              </Badge>
              <span className="text-xs text-gray-500">→</span>
              <span className="font-semibold text-sm">{message.receiver.name}</span>
            </div>
            
            <div className="flex items-center gap-2">
              <Badge 
                variant={
                  isDecision ? 'default' : 
                  isApproval ? 'secondary' : 
                  'outline'
                }
                className="text-xs"
              >
                {message.type.replace('_', ' ')}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {new Date(message.timestamp).toLocaleTimeString()}
              </span>
            </div>
          </div>
        </div>

        {/* Message Content */}
        <div className="ml-13 mt-2">
          <div className="text-sm text-gray-700 prose prose-sm max-w-none [&>*:not(:first-child)]:mt-4 [&_h1]:mt-6 [&_h2]:mt-6 [&_h3]:mt-5 [&_h4]:mt-4 [&_h5]:mt-4 [&_h6]:mt-4 [&_p]:mt-3 [&_p+ul]:mt-1 [&_p+ol]:mt-1 [&_ul]:mt-3 [&_ol]:mt-3">
            <ReactMarkdown>{message.content}</ReactMarkdown>
          </div>

          {/* Decision Proposal UI */}
          {isDecision && message.metadata?.decision && (
            <div className="mt-3 p-3 bg-blue-50 rounded-md border border-blue-200">
              <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                <MessageSquare className="w-4 h-4" />
                Decision Required
              </h4>
              <div className="space-y-2">
                <div>
                  <span className="text-xs font-medium text-gray-600">Decision:</span>
                  <div className="text-sm mt-1 prose prose-sm max-w-none">
                    <ReactMarkdown>{message.metadata.decision.decision}</ReactMarkdown>
                  </div>
                </div>
                <div>
                  <span className="text-xs font-medium text-gray-600">Reasoning:</span>
                  <div className="text-sm mt-1 prose prose-sm max-w-none">
                    <ReactMarkdown>{message.metadata.decision.reasoning}</ReactMarkdown>
                  </div>
                </div>
                {message.metadata.decision.options && (
                  <div>
                    <span className="text-xs font-medium text-gray-600">Options:</span>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {message.metadata.decision.options.map((opt: string, i: number) => (
                        <Badge key={i} variant="secondary" className="text-xs">
                          {opt}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Approval Request/Response UI */}
          {isApproval && message.metadata && (
            <div className={`mt-3 p-3 rounded-md border ${
              message.type === 'approval_response'
                ? message.metadata.approved 
                  ? 'bg-green-50 border-green-200'
                  : 'bg-red-50 border-red-200'
                : 'bg-yellow-50 border-yellow-200'
            }`}>
              <div className="flex items-center gap-2 mb-2">
                {message.type === 'approval_response' ? (
                  message.metadata.approved ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-green-600" />
                      <span className="font-semibold text-sm text-green-700">Approved</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 text-red-600" />
                      <span className="font-semibold text-sm text-red-700">Rejected</span>
                    </>
                  )
                ) : (
                  <>
                    <Clock className="w-4 h-4 text-yellow-600" />
                    <span className="font-semibold text-sm text-yellow-700">Awaiting Approval</span>
                  </>
                )}
              </div>
              {message.metadata.feedback && (
                <div className="mt-2">
                  <span className="text-xs font-medium text-gray-600">Feedback:</span>
                  <div className="text-sm mt-1 prose prose-sm max-w-none">
                    <ReactMarkdown>{message.metadata.feedback}</ReactMarkdown>
                  </div>
                </div>
              )}
              {message.metadata.reasoning && (
                <div className="mt-2">
                  <span className="text-xs font-medium text-gray-600">Reasoning:</span>
                  <div className="text-sm mt-1 prose prose-sm max-w-none">
                    <ReactMarkdown>{message.metadata.reasoning}</ReactMarkdown>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <MessageSquare className="w-5 h-5" />
          Agent Conversations
        </CardTitle>
        <CardDescription>
          Watch your AI team collaborate and make decisions in real-time
        </CardDescription>
      </CardHeader>
      <Separator />
      <CardContent className="flex-1 overflow-hidden p-0">
        <ScrollArea className="h-full">
          <div className="p-4">
            {isLoading ? (
              <div className="text-center py-12">
                <MessageSquare className="w-12 h-12 mx-auto text-gray-300 mb-4 animate-pulse" />
                <p className="text-sm text-muted-foreground">
                  Loading conversations...
                </p>
              </div>
            ) : messages.length === 0 ? (
              <div className="text-center py-12">
                <MessageSquare className="w-12 h-12 mx-auto text-gray-300 mb-4" />
                <p className="text-sm text-muted-foreground">
                  No conversations yet. Agents will communicate when working on tasks.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map(renderMessage)}
              </div>
            )}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}

