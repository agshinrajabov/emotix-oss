'use client';

import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Radar, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import { useCompetitorAlerts, useUpdateAlertStatus, useTriggerMonitoring } from '@/lib/hooks/useCompetitorAlerts';
import { CompetitorAlertCard } from './CompetitorAlertCard';

interface CompetitiveRadarProps {
  projectId: string;
}

export function CompetitiveRadar({ projectId }: CompetitiveRadarProps) {
  const [expanded, setExpanded] = useState(false);
  const { data, isLoading } = useCompetitorAlerts(projectId, { limit: expanded ? 20 : 5 });
  const updateStatus = useUpdateAlertStatus();
  const triggerScan = useTriggerMonitoring();

  const alerts = data?.alerts || [];
  const unreadCount = data?.unreadCount || 0;
  const total = data?.total || 0;

  const handleUpdateStatus = (alertId: string, status: string) => {
    updateStatus.mutate({ alertId, status });
  };

  return (
    <div
      style={{
        background: 'var(--paper)',
        border: '1px solid var(--whisper)',
        borderRadius: 12,
        padding: 20,
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Radar size={18} style={{ color: 'var(--accent)' }} />
          <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
            Competitive Radar
          </h3>
          {unreadCount > 0 && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                minWidth: 20,
                height: 20,
                padding: '0 6px',
                borderRadius: 10,
                fontSize: 11,
                fontWeight: 700,
                background: 'var(--error)',
                color: 'var(--paper)',
              }}
            >
              {unreadCount}
            </span>
          )}
        </div>

        <button
          onClick={() => triggerScan.mutate(projectId)}
          disabled={triggerScan.isPending}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '6px 12px',
            fontSize: 12,
            fontWeight: 500,
            color: 'var(--accent)',
            background: 'transparent',
            border: '1px solid var(--accent)',
            borderRadius: 6,
            cursor: triggerScan.isPending ? 'default' : 'pointer',
            opacity: triggerScan.isPending ? 0.6 : 1,
          }}
        >
          <RefreshCw size={12} className={triggerScan.isPending ? 'animate-spin' : ''} />
          {triggerScan.isPending ? 'Scanning...' : 'Scan Now'}
        </button>
      </div>

      {/* Content */}
      {isLoading ? (
        <p style={{ fontSize: 13, color: 'var(--stone)' }}>Loading alerts...</p>
      ) : alerts.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '20px 0' }}>
          <p style={{ fontSize: 13, color: 'var(--stone)', margin: 0 }}>
            No competitor changes detected yet. Run a scan to check for updates.
          </p>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <AnimatePresence>
              {alerts.map((alert) => (
                <CompetitorAlertCard
                  key={alert.id}
                  alert={alert}
                  onUpdateStatus={handleUpdateStatus}
                />
              ))}
            </AnimatePresence>
          </div>

          {/* Expand/Collapse */}
          {total > 5 && (
            <button
              onClick={() => setExpanded(!expanded)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                width: '100%',
                padding: '8px 0',
                marginTop: 10,
                fontSize: 12,
                color: 'var(--stone)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              {expanded ? (
                <>Show Less <ChevronUp size={14} /></>
              ) : (
                <>Show All ({total}) <ChevronDown size={14} /></>
              )}
            </button>
          )}
        </>
      )}
    </div>
  );
}
