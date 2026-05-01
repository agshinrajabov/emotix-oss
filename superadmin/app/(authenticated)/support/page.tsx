'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { superadminApi } from '@/lib/api/superadmin';
import { useState } from 'react';
import {
    MessageSquare,
    Clock,
    CheckCircle,
    AlertCircle,
    Send,
    Mail,
    User as UserIcon,
    Lock,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { LoadingState } from '@/components/shared/LoadingState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';

// Status badge colors
const statusMap: Record<string, 'info' | 'warning' | 'success' | 'default'> = {
    open: 'info',
    in_progress: 'warning',
    resolved: 'success',
    closed: 'default',
};

// Category badge colors
const categoryMap: Record<string, 'info' | 'warning' | 'success' | 'default'> = {
    technical: 'info',
    billing: 'warning',
    feature: 'info',
    general: 'default',
};


interface SupportTicket {
    id: string;
    userId: string;
    user?: { id: string; email: string; name?: string };
    category: 'technical' | 'billing' | 'feature' | 'general';
    subject: string;
    message: string;
    email: string;
    status: 'open' | 'in_progress' | 'resolved' | 'closed';
    response?: string;
    createdAt: string;
    updatedAt: string;
}

interface TicketReply {
    id: string;
    message: string;
    isInternal: boolean;
    createdAt: string;
    admin?: { name?: string; email: string };
}

function StatCard({ title, value, icon, color }: { title: string; value: number; icon: React.ReactNode; color?: string }) {
    return (
        <Card>
            <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-stone">{title}</span>
                    {icon}
                </div>
                <p className="text-2xl font-bold text-ink">{value}</p>
            </CardContent>
        </Card>
    );
}

export default function SupportPage() {
    const queryClient = useQueryClient();
    const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
    const [replyText, setReplyText] = useState('');
    const [isInternal, setIsInternal] = useState(false);
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [showStatusDropdown, setShowStatusDropdown] = useState<string | null>(null);

    // Fetch all tickets
    const { data: ticketsData, isLoading } = useQuery({
        queryKey: ['support-tickets'],
        queryFn: () => superadminApi.getSupportTickets(),
    });

    // Fetch replies for selected ticket
    const { data: repliesData } = useQuery({
        queryKey: ['ticket-replies', selectedTicket?.id],
        queryFn: () => selectedTicket ? superadminApi.getTicketReplies(selectedTicket.id) : null,
        enabled: !!selectedTicket,
    });

    // Reply mutation
    const replyMutation = useMutation({
        mutationFn: ({ ticketId, message, isInternal }: { ticketId: string; message: string; isInternal: boolean }) =>
            superadminApi.replyToTicket(ticketId, message, isInternal),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['ticket-replies', selectedTicket?.id] });
            queryClient.invalidateQueries({ queryKey: ['support-tickets'] });
            setReplyText('');
        },
    });

    // Update status mutation
    const statusMutation = useMutation({
        mutationFn: ({ ticketId, status }: { ticketId: string; status: 'open' | 'in_progress' | 'resolved' | 'closed' }) =>
            superadminApi.updateTicketStatus(ticketId, status),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['support-tickets'] });
            setShowStatusDropdown(null);
        },
    });

    const tickets: SupportTicket[] = ticketsData?.data || [];
    const replies: TicketReply[] = repliesData?.data || [];

    // Filter tickets
    const filteredTickets = statusFilter === 'all'
        ? tickets
        : tickets.filter(t => t.status === statusFilter);

    // Stats
    const stats = {
        total: tickets.length,
        open: tickets.filter(t => t.status === 'open').length,
        inProgress: tickets.filter(t => t.status === 'in_progress').length,
        resolved: tickets.filter(t => t.status === 'resolved').length,
    };

    const handleReply = () => {
        if (!selectedTicket || !replyText.trim()) return;
        replyMutation.mutate({
            ticketId: selectedTicket.id,
            message: replyText,
            isInternal,
        });
    };

    const handleStatusChange = (ticketId: string, status: 'open' | 'in_progress' | 'resolved' | 'closed') => {
        statusMutation.mutate({ ticketId, status });
    };

    if (isLoading) {
        return <LoadingState message="Loading support tickets..." />;
    }

    return (
        <div className="space-y-6 p-8">
            <PageHeader
                title="Support Tickets"
                description="Manage customer support requests"
            />

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard title="Total Tickets" value={stats.total} icon={<MessageSquare className="w-5 h-5 text-stone" />} />
                <StatCard title="Open" value={stats.open} icon={<AlertCircle className="w-5 h-5 text-accent-primary" />} />
                <StatCard title="In Progress" value={stats.inProgress} icon={<Clock className="w-5 h-5 text-warning" />} />
                <StatCard title="Resolved" value={stats.resolved} icon={<CheckCircle className="w-5 h-5 text-success" />} />
            </div>

            {/* Filter Tabs */}
            <div className="flex gap-2 border-b border-whisper pb-3">
                {['all', 'open', 'in_progress', 'resolved', 'closed'].map((status) => (
                    <button
                        key={status}
                        onClick={() => setStatusFilter(status)}
                        className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${statusFilter === status
                                ? 'bg-accent-dim text-accent-primary'
                                : 'text-stone hover:bg-accent-dim'
                            }`}
                    >
                        {status === 'all' ? 'All' : status.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                    </button>
                ))}
            </div>

            {/* Main Content: List + Detail */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Ticket List */}
                <Card>
                    <CardHeader>
                        <CardTitle>Tickets ({filteredTickets.length})</CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="divide-y divide-whisper max-h-[600px] overflow-y-auto">
                            {filteredTickets.length === 0 ? (
                                <div className="p-8 text-center text-stone">
                                    No tickets found
                                </div>
                            ) : (
                                filteredTickets.map((ticket) => (
                                    <div
                                        key={ticket.id}
                                        onClick={() => setSelectedTicket(ticket)}
                                        className={`p-4 cursor-pointer hover:bg-accent-dim transition-colors ${selectedTicket?.id === ticket.id ? 'bg-accent-dim border-l-4 border-l-accent-primary' : ''
                                            }`}
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex-1 min-w-0">
                                                <h3 className="font-medium text-ink truncate">{ticket.subject}</h3>
                                                <p className="text-sm text-stone truncate mt-1">{ticket.message.substring(0, 80)}...</p>
                                                <div className="flex items-center gap-2 mt-2">
                                                    <StatusBadge variant={categoryMap[ticket.category]} size="sm">
                                                        {ticket.category}
                                                    </StatusBadge>
                                                    <span className="text-xs text-stone">
                                                        {new Date(ticket.createdAt).toLocaleDateString()}
                                                    </span>
                                                </div>
                                            </div>
                                            <StatusBadge variant={statusMap[ticket.status]}>
                                                {ticket.status.replace('_', ' ')}
                                            </StatusBadge>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* Ticket Detail */}
                <Card>
                    {selectedTicket ? (
                        <>
                            <CardHeader>
                                <div className="flex items-center gap-2 mb-2">
                                    <StatusBadge variant={categoryMap[selectedTicket.category]} size="sm">
                                        {selectedTicket.category}
                                    </StatusBadge>
                                    <StatusBadge variant={statusMap[selectedTicket.status]}>
                                        {selectedTicket.status.replace('_', ' ')}
                                    </StatusBadge>
                                </div>
                                <CardTitle>{selectedTicket.subject}</CardTitle>
                                <div className="flex items-center gap-4 mt-2 text-sm text-stone">
                                    <span className="flex items-center gap-1">
                                        <Mail className="w-4 h-4" />
                                        {selectedTicket.email}
                                    </span>
                                    <span className="flex items-center gap-1">
                                        <UserIcon className="w-4 h-4" />
                                        {selectedTicket.user?.name || selectedTicket.user?.email || 'Unknown'}
                                    </span>
                                </div>
                            </CardHeader>

                            <CardContent className="space-y-4">
                                {/* Original Message */}
                                <div className="p-4 border-b border-whisper">
                                    <div className="flex items-center gap-2 mb-2">
                                        <div className="w-8 h-8 bg-accent-dim rounded-full flex items-center justify-center">
                                            <UserIcon className="w-4 h-4 text-accent-primary" />
                                        </div>
                                        <div>
                                            <p className="text-sm font-medium text-ink">Customer</p>
                                            <p className="text-xs text-stone">{new Date(selectedTicket.createdAt).toLocaleString()}</p>
                                        </div>
                                    </div>
                                    <p className="text-ink whitespace-pre-wrap">{selectedTicket.message}</p>
                                </div>

                                {/* Replies */}
                                <div className="max-h-[300px] overflow-y-auto space-y-4">
                                    {replies.map((reply) => (
                                        <div key={reply.id} className={`p-4 rounded-lg ${reply.isInternal ? 'bg-warning-bg' : 'bg-accent-dim'}`}>
                                            <div className="flex items-center gap-2 mb-2">
                                                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${reply.isInternal ? 'bg-warning-bg' : 'bg-success-bg'
                                                    }`}>
                                                    {reply.isInternal ? (
                                                        <Lock className="w-4 h-4 text-warning" />
                                                    ) : (
                                                        <MessageSquare className="w-4 h-4 text-success" />
                                                    )}
                                                </div>
                                                <div>
                                                    <p className="text-sm font-medium text-ink">
                                                        {reply.admin?.name || 'Admin'}
                                                        {reply.isInternal && (
                                                            <span className="ml-2 text-xs text-warning font-normal">(Internal Note)</span>
                                                        )}
                                                    </p>
                                                    <p className="text-xs text-stone">{new Date(reply.createdAt).toLocaleString()}</p>
                                                </div>
                                            </div>
                                            <p className="text-ink whitespace-pre-wrap">{reply.message}</p>
                                        </div>
                                    ))}
                                </div>

                                {/* Reply Form */}
                                <div className="space-y-3 pt-4 border-t border-whisper">
                                    <Textarea
                                        value={replyText}
                                        onChange={(e) => setReplyText(e.target.value)}
                                        placeholder="Write your reply..."
                                        rows={3}
                                    />
                                    <div className="flex items-center justify-between">
                                        <label className="flex items-center gap-2 text-sm text-stone">
                                            <Checkbox
                                                checked={isInternal}
                                                onCheckedChange={(checked) => setIsInternal(checked as boolean)}
                                            />
                                            <Lock className="w-4 h-4" />
                                            Internal note (not visible to user)
                                        </label>
                                        <Button
                                            onClick={handleReply}
                                            disabled={!replyText.trim() || replyMutation.isPending}
                                        >
                                            <Send className="w-4 h-4 mr-2" />
                                            {replyMutation.isPending ? 'Sending...' : 'Send Reply'}
                                        </Button>
                                    </div>
                                </div>
                            </CardContent>
                        </>
                    ) : (
                        <div className="flex items-center justify-center h-full p-12">
                            <div className="text-center text-stone">
                                <MessageSquare className="w-12 h-12 mx-auto mb-4 opacity-50" />
                                <p>Select a ticket to view details</p>
                            </div>
                        </div>
                    )}
                </Card>
            </div>
        </div>
    );
}
