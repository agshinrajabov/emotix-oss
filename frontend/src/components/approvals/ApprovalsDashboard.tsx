'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { approvalApi, ApprovalRequest } from '@/lib/api/approvals';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CheckCircle2, XCircle, Clock, AlertCircle, MessageCircle } from 'lucide-react';

interface ApprovalsDashboardProps {
  workspaceId: string;
}

export function ApprovalsDashboard({ workspaceId }: ApprovalsDashboardProps) {
  const [respondingTo, setRespondingTo] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const queryClient = useQueryClient();

  // Fetch all approvals
  const { data: allApprovals = [], isLoading: allLoading } = useQuery({
    queryKey: ['approvals', workspaceId],
    queryFn: () => approvalApi.getWorkspaceApprovals(workspaceId),
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Fetch pending approvals
  const { data: pendingApprovals = [], isLoading: pendingLoading } = useQuery({
    queryKey: ['approvals-pending', workspaceId],
    queryFn: () => approvalApi.getPendingApprovals(workspaceId),
    refetchInterval: 15000, // Refresh every 15 seconds for pending
  });

  // Respond to approval mutation
  const respondMutation = useMutation({
    mutationFn: ({ approvalId, approved, feedback }: { approvalId: string; approved: boolean; feedback?: string }) =>
      approvalApi.respondToApproval(approvalId, approved, feedback),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approvals', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['approvals-pending', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] }); // Refresh projects to update task status
      setRespondingTo(null);
      setFeedback('');
    },
  });

  const handleRespond = (approvalId: string, approved: boolean) => {
    respondMutation.mutate({ approvalId, approved, feedback: feedback || undefined });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return 'bg-yellow-100 text-yellow-800 border-yellow-300';
      case 'approved':
        return 'bg-green-100 text-green-800 border-green-300';
      case 'rejected':
        return 'bg-red-100 text-red-800 border-red-300';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  const renderApprovalCard = (approval: ApprovalRequest, isPending: boolean = false) => (
    <Card key={approval.id} className={`mb-3 ${isPending ? 'border-l-4 border-l-yellow-500' : ''}`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-start gap-3 flex-1">
            {/* Requester Avatar */}
            <Avatar className="w-10 h-10 mt-1">
              <AvatarFallback className="bg-gradient-to-br from-purple-400 to-blue-400 text-white">
                {approval.requester.name.substring(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>

            {/* Content */}
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-semibold">{approval.requester.name}</span>
                <span className="text-muted-foreground">→</span>
                <span className="font-semibold">{approval.approver.name}</span>
                <Badge variant="outline" className={getStatusColor(approval.status)}>
                  {approval.status}
                </Badge>
              </div>

              <p className="text-sm text-muted-foreground mb-1">
                {approval.requester.role} • {approval.requester.seniorityLevel}
              </p>

              {/* Task Info */}
              {approval.task && (
                <div className="bg-slate-50 rounded p-2 mb-2">
                  <p className="text-xs font-medium text-slate-600">
                    Task: {approval.task.title}
                  </p>
                  <p className="text-xs text-slate-500">
                    Project: {approval.task.project.name}
                  </p>
                </div>
              )}

              {/* Decision */}
              <div className="bg-blue-50 border border-blue-200 rounded p-3 mb-2">
                <p className="text-sm font-medium text-blue-900 mb-1">📋 Decision:</p>
                <p className="text-sm text-blue-800">{approval.decision}</p>
              </div>

              {/* Context */}
              {approval.context && Object.keys(approval.context).length > 0 && (
                <details className="text-xs text-muted-foreground mt-2">
                  <summary className="cursor-pointer hover:text-foreground">View Context</summary>
                  <pre className="mt-2 p-2 bg-slate-100 rounded overflow-auto max-h-32">
                    {JSON.stringify(approval.context, null, 2)}
                  </pre>
                </details>
              )}

              {/* Feedback (if responded) */}
              {approval.approverFeedback && (
                <div className={`mt-2 p-2 rounded border ${approval.status === 'approved'
                    ? 'bg-green-50 border-green-200'
                    : 'bg-red-50 border-red-200'
                  }`}>
                  <p className="text-xs font-medium mb-1">
                    {approval.status === 'approved' ? '✅' : '❌'} {approval.approver.name}'s Feedback:
                  </p>
                  <p className="text-sm">{approval.approverFeedback}</p>
                </div>
              )}

              {/* Response UI for Pending */}
              {isPending && respondingTo === approval.id && (
                <div className="mt-3 space-y-2">
                  <Textarea
                    placeholder="Add feedback (optional)..."
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    rows={3}
                    className="text-sm"
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleRespond(approval.id, true)}
                      disabled={respondMutation.isPending}
                      className="bg-green-600 hover:bg-green-700"
                    >
                      <CheckCircle2 className="w-4 h-4 mr-1" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleRespond(approval.id, false)}
                      disabled={respondMutation.isPending}
                    >
                      <XCircle className="w-4 h-4 mr-1" />
                      Reject
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRespondingTo(null);
                        setFeedback('');
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {/* Response Button for Pending */}
              {isPending && respondingTo !== approval.id && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setRespondingTo(approval.id)}
                  className="mt-2"
                >
                  <MessageCircle className="w-4 h-4 mr-1" />
                  Respond
                </Button>
              )}
            </div>
          </div>

          {/* Timestamp */}
          <div className="text-xs text-muted-foreground text-right">
            <div className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {new Date(approval.createdAt).toLocaleString()}
            </div>
            {approval.respondedAt && (
              <div className="mt-1 text-xs">
                Responded: {new Date(approval.respondedAt).toLocaleString()}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlertCircle className="w-5 h-5" />
          Approval Requests
        </CardTitle>
        <CardDescription>
          View and manage agent approval requests
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="pending">
          <TabsList className="w-full">
            <TabsTrigger value="pending" className="flex-1">
              Pending ({pendingApprovals.length})
            </TabsTrigger>
            <TabsTrigger value="all" className="flex-1">
              All ({allApprovals.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pending">
            {pendingLoading ? (
              <div className="flex items-center justify-center py-8">
                <p className="text-muted-foreground">Loading pending approvals...</p>
              </div>
            ) : pendingApprovals.length === 0 ? (
              <div className="text-center py-8">
                <CheckCircle2 className="w-12 h-12 mx-auto text-green-500 mb-3" />
                <p className="text-muted-foreground">No pending approvals</p>
                <p className="text-sm text-muted-foreground">All decisions have been made!</p>
              </div>
            ) : (
              <ScrollArea className="h-[500px] pr-4">
                {pendingApprovals.map((approval) => renderApprovalCard(approval, true))}
              </ScrollArea>
            )}
          </TabsContent>

          <TabsContent value="all">
            {allLoading ? (
              <div className="flex items-center justify-center py-8">
                <p className="text-muted-foreground">Loading approvals...</p>
              </div>
            ) : allApprovals.length === 0 ? (
              <div className="text-center py-8">
                <MessageCircle className="w-12 h-12 mx-auto text-gray-300 mb-3" />
                <p className="text-muted-foreground">No approval requests yet</p>
              </div>
            ) : (
              <ScrollArea className="h-[500px] pr-4">
                {allApprovals.map((approval) => renderApprovalCard(approval, false))}
              </ScrollArea>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

