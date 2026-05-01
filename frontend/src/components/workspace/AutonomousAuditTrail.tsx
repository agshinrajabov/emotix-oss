'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { workspaceApi } from '@/lib/api/workspaces';
import { useSocket } from '@/lib/websocket';
import {
    Brain,
    CheckCircle2,
    AlertCircle,
    Clock,
    Zap,
    Search,
    ChevronDown,
    Info,
    Terminal
} from 'lucide-react';

interface AuditLog {
    id: string;
    workspaceId: string;
    event: string;
    level: 'info' | 'warn' | 'error' | 'success' | 'debug';
    message: string;
    data: any;
    reasoning: string | null;
    createdAt: string;
}

interface AutonomousAuditTrailProps {
    workspaceId: string;
    compact?: boolean;
}

export function AutonomousAuditTrail({ workspaceId, compact = false }: AutonomousAuditTrailProps) {
    const queryClient = useQueryClient();
    const socket = useSocket();
    const [filter, setFilter] = useState<string>('');
    const scrollRef = useRef<HTMLDivElement>(null);

    const { data: logs = [], isLoading } = useQuery({
        queryKey: ['autonomous-audit-logs', workspaceId],
        queryFn: () => workspaceApi.getAuditLogs(workspaceId, { limit: 50 }),
        refetchInterval: 10000,
    });

    // Real-time updates via WebSocket
    useEffect(() => {
        if (!socket) return;

        const handleNewLog = (log: AuditLog) => {
            if (log.workspaceId === workspaceId || !log.workspaceId) {
                queryClient.setQueryData(['autonomous-audit-logs', workspaceId], (old: AuditLog[] | undefined) => {
                    if (!old) return [log];
                    return [log, ...old].slice(0, 100);
                });
            }
        };

        socket.on('autonomous:audit_log', handleNewLog);
        return () => {
            socket.off('autonomous:audit_log', handleNewLog);
        };
    }, [socket, workspaceId, queryClient]);

    const filteredLogs = logs.filter((log: AuditLog) => {
        return log.message.toLowerCase().includes(filter.toLowerCase()) ||
            log.event.toLowerCase().includes(filter.toLowerCase());
    });

    if (isLoading && logs.length === 0) {
        return (
            <div className="flex items-center justify-center p-8 opacity-50">
                <Clock className="w-5 h-5 animate-spin mr-2" />
                <span className="text-sm font-medium">Loading audit trail...</span>
            </div>
        );
    }

    return (
        <div className={`flex flex-col ${compact ? '' : 'h-full bg-slate-50 rounded-xl border border-slate-200 shadow-sm overflow-hidden'}`}>
            {/* Header */}
            {!compact && (
                <div className="px-4 py-3 border-b border-slate-200 bg-white flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Terminal className="w-4 h-4 text-slate-500" />
                        <h3 className="text-sm font-semibold text-slate-800 uppercase tracking-tight">Autonomous Audit Trail</h3>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="relative">
                            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search logs..."
                                className="pl-7 pr-3 py-1 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                                value={filter}
                                onChange={(e) => setFilter(e.target.value)}
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* Logs Container */}
            <div
                ref={scrollRef}
                className={`flex-1 overflow-y-auto p-3 space-y-2 ${compact ? 'max-h-[400px]' : ''}`}
                style={{ scrollBehavior: 'smooth' }}
            >
                {filteredLogs.length === 0 ? (
                    <div className="text-center py-10 opacity-30">
                        <Info className="w-8 h-8 mx-auto mb-2" />
                        <p className="text-xs">No audit logs found</p>
                    </div>
                ) : (
                    filteredLogs.map((log: AuditLog) => (
                        <AuditLogItem key={log.id} log={log} />
                    ))
                )}
            </div>
        </div>
    );
}

function AuditLogItem({ log }: { log: AuditLog }) {
    const [isExpanded, setIsExpanded] = useState(false);

    const getLevelStyles = (level: string) => {
        switch (level) {
            case 'success': return 'bg-emerald-50 text-emerald-700 border-emerald-100';
            case 'warn': return 'bg-amber-50 text-amber-700 border-amber-100';
            case 'error': return 'bg-rose-50 text-rose-700 border-rose-100';
            case 'debug': return 'bg-slate-50 text-slate-500 border-slate-100 font-mono';
            default: return 'bg-blue-50 text-blue-700 border-blue-100';
        }
    };

    const getIcon = (level: string) => {
        switch (level) {
            case 'success': return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />;
            case 'warn': return <AlertCircle className="w-3.5 h-3.5 text-amber-500" />;
            case 'error': return <AlertCircle className="w-3.5 h-3.5 text-rose-500" />;
            case 'debug': return <Zap className="w-3.5 h-3.5 text-slate-400" />;
            default: return <Info className="w-3.5 h-3.5 text-blue-500" />;
        }
    };

    const time = new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    return (
        <div className={`group transition-all duration-200 border rounded-lg ${getLevelStyles(log.level)} overflow-hidden shadow-sm hover:shadow-md cursor-pointer`}
            onClick={() => setIsExpanded(!isExpanded)}>
            <div className="p-2.5 flex items-start gap-3">
                <div className="mt-0.5 shrink-0 opacity-80">{getIcon(log.level)}</div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider opacity-60">
                            {log.event.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[10px] opacity-50 font-medium">{time}</span>
                    </div>
                    <p className="text-xs font-semibold leading-snug truncate group-hover:whitespace-normal group-hover:overflow-visible group-hover:text-clip">
                        {log.message}
                    </p>
                </div>
                <ChevronDown className={`w-3.5 h-3.5 mt-1 transition-transform opacity-30 ${isExpanded ? 'rotate-180' : ''}`} />
            </div>

            {isExpanded && (
                <div className="px-3 pb-3 pt-1 border-t border-black/5 bg-white/40 space-y-2 animate-in slide-in-from-top-1">
                    {log.reasoning && (
                        <div className="bg-white/60 p-2 rounded border border-black/5 flex gap-2">
                            <Brain className="w-3 h-3 text-purple-500 mt-0.5 shrink-0" />
                            <div>
                                <span className="text-[9px] font-bold text-purple-600 uppercase tracking-tighter">AI Reasoning</span>
                                <p className="text-[11px] text-slate-700 leading-relaxed italic">{log.reasoning}</p>
                            </div>
                        </div>
                    )}

                    {log.data && Object.keys(log.data).length > 0 && (
                        <div className="bg-slate-900/5 p-2 rounded border border-black/5">
                            <span className="text-[9px] font-bold text-slate-500 uppercase tracking-tighter mb-1 block">Contextual Metadata</span>
                            <pre className="text-[10px] text-slate-600 font-mono overflow-x-auto whitespace-pre-wrap">
                                {JSON.stringify(log.data, null, 2)}
                            </pre>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
