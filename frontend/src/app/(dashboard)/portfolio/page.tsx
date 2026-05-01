'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { IdeaComparisonView } from '@/components/portfolio/IdeaComparisonView';
import { DashboardOverview } from '@/components/portfolio/DashboardOverview';
import { IdeaCard } from '@/components/portfolio/IdeaCard';
import { apiClient } from '@/lib/api/client';
// toast removed — using console.error instead

interface PortfolioIdea {
  projectId: string;
  projectName: string;
  latestValidation: {
    reportId: string;
    overallScore: number;
    overallLabel: string;
    evidenceCount: number;
    createdAt: string;
  } | null;
  marketWatchEnabled: boolean;
  stage: string;
  starred: boolean;
  status: string;
  notes: string | null;
}

interface ComparisonResult {
  comparisonId: string;
  ideas: Array<{
    projectId: string;
    projectName: string;
    overallScore: number;
    overallLabel: string;
    scores: Record<string, { score: number; label: string }>;
    evidenceCount: number;
  }>;
  recommendation: string | null;
}

export default function PortfolioPage() {
  const router = useRouter();
  const { currentWorkspace } = useWorkspaceStore();
  const [ideas, setIdeas] = useState<PortfolioIdea[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [comparing, setComparing] = useState(false);
  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived' | 'starred'>('all');
  const [sortBy, setSortBy] = useState<'score-desc' | 'score-asc' | 'newest' | 'oldest' | 'name'>('score-desc');

  const loadPortfolio = useCallback(async () => {
    if (!currentWorkspace?.id) return;
    try {
      setLoading(true);
      const response = await apiClient.get(`/api/portfolio/workspaces/${currentWorkspace.id}`);
      if (response.data?.ideas) {
        setIdeas(response.data.ideas);
      }
    } catch (err) {
      // API may not exist yet -- show empty state gracefully
      console.warn('Portfolio API not available:', err);
      setIdeas([]);
    } finally {
      setLoading(false);
    }
  }, [currentWorkspace?.id]);

  useEffect(() => {
    loadPortfolio();
  }, [loadPortfolio]);

  const toggleSelect = (projectId: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(projectId)) {
        next.delete(projectId);
      } else if (next.size < 3) {
        next.add(projectId);
      }
      return next;
    });
  };

  const handleCompare = async () => {
    if (selectedIds.size < 2 || !currentWorkspace?.id) return;
    setComparing(true);
    try {
      const response = await apiClient.post(
        `/api/portfolio/workspaces/${currentWorkspace.id}/compare`,
        { projectIds: Array.from(selectedIds) }
      );
      if (response.data) {
        setComparison(response.data);
      }
    } catch (err) {
      console.error('Failed to compare ideas');
    } finally {
      setComparing(false);
    }
  };

  const handleCloseComparison = () => {
    setComparison(null);
    setSelectedIds(new Set());
  };

  const handleStar = async (id: string, current: boolean) => {
    try {
      await apiClient.patch(`/api/portfolio/projects/${id}`, { starred: !current });
      setIdeas(prev => prev.map(i => i.projectId === id ? { ...i, starred: !current } : i));
    } catch { console.error('Failed to star'); }
  };

  const handleArchive = async (id: string, current: string) => {
    const newStatus = current === 'archived' ? 'active' : 'archived';
    try {
      await apiClient.patch(`/api/portfolio/projects/${id}`, { status: newStatus });
      setIdeas(prev => prev.map(i => i.projectId === id ? { ...i, status: newStatus } : i));
    } catch { console.error('Failed to archive'); }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiClient.delete(`/api/sessions/${id}`);
      setIdeas(prev => prev.filter(i => i.projectId !== id));
    } catch { console.error('Failed to delete'); }
  };

  // Filter and sort
  const filtered = ideas.filter(i => {
    if (statusFilter === 'active') return i.status !== 'archived';
    if (statusFilter === 'archived') return i.status === 'archived';
    if (statusFilter === 'starred') return i.starred;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    const sa = a.latestValidation?.overallScore ?? 0;
    const sb = b.latestValidation?.overallScore ?? 0;
    switch (sortBy) {
      case 'score-desc': return sb - sa;
      case 'score-asc': return sa - sb;
      case 'newest': return new Date(b.latestValidation?.createdAt ?? 0).getTime() - new Date(a.latestValidation?.createdAt ?? 0).getTime();
      case 'oldest': return new Date(a.latestValidation?.createdAt ?? 0).getTime() - new Date(b.latestValidation?.createdAt ?? 0).getTime();
      case 'name': return a.projectName.localeCompare(b.projectName);
      default: return 0;
    }
  });

  // Show comparison view when results are available
  if (comparison) {
    return (
      <IdeaComparisonView
        ideas={comparison.ideas}
        recommendation={comparison.recommendation}
        comparisonId={comparison.comparisonId}
        onClose={handleCloseComparison}
      />
    );
  }

  return (
    <div style={{ padding: '24px', maxWidth: 1200, margin: '0 auto' }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 24,
      }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--ink)', margin: 0 }}>
            Idea Portfolio
          </h1>
          <p style={{ fontSize: 13, color: 'var(--stone)', margin: '4px 0 0' }}>
            {ideas.length} validated idea{ideas.length !== 1 ? 's' : ''} · Select 2-3 to compare
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            onClick={() => router.push('/chat/new')}
            style={{
              padding: '8px 20px',
              borderRadius: 8,
              border: '1px solid var(--accent)',
              backgroundColor: 'transparent',
              color: 'var(--accent)',
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
              transition: 'background-color 0.15s',
            }}
          >
            Validate new idea
          </button>
          {selectedIds.size >= 2 && (
            <button
              onClick={handleCompare}
              disabled={comparing}
              style={{
                padding: '8px 20px',
                borderRadius: 8,
                border: 'none',
                backgroundColor: 'var(--accent)',
                color: '#fff',
                fontWeight: 600,
                fontSize: 13,
                cursor: comparing ? 'not-allowed' : 'pointer',
                opacity: comparing ? 0.7 : 1,
                transition: 'opacity 0.15s',
              }}
            >
              {comparing ? 'Comparing...' : `Compare ${selectedIds.size} Ideas`}
            </button>
          )}
        </div>
      </div>

      {/* Dashboard Overview */}
      <DashboardOverview ideas={ideas.filter(i => i.status !== 'archived').map(i => ({
        id: i.projectId,
        name: i.projectName,
        overallScore: i.latestValidation?.overallScore ?? null,
        stage: i.stage,
        createdAt: i.latestValidation?.createdAt ?? '',
      }))} />

      {/* Filter/Sort Bar */}
      {ideas.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', gap: 4 }}>
            {(['all', 'active', 'archived', 'starred'] as const).map(f => (
              <button
                key={f}
                onClick={() => setStatusFilter(f)}
                style={{
                  padding: '4px 12px', borderRadius: 6, border: 'none', cursor: 'pointer',
                  fontSize: 12, fontWeight: 500, textTransform: 'capitalize',
                  backgroundColor: statusFilter === f ? 'var(--accent)' : 'transparent',
                  color: statusFilter === f ? '#fff' : 'var(--stone)',
                  transition: 'background-color 0.15s, color 0.15s',
                }}
              >
                {f}
              </button>
            ))}
          </div>
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as any)}
            style={{
              padding: '4px 10px', borderRadius: 6, border: '1px solid var(--whisper)',
              fontSize: 12, color: 'var(--stone)', backgroundColor: 'var(--paper)', cursor: 'pointer',
            }}
          >
            <option value="score-desc">Score (high → low)</option>
            <option value="score-asc">Score (low → high)</option>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name A-Z</option>
          </select>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div style={{ textAlign: 'center', color: 'var(--stone)', padding: 40 }}>Loading portfolio...</div>
      ) : sorted.length === 0 && ideas.length > 0 ? (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--stone)', fontSize: 13 }}>
          No ideas match this filter.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
          {sorted.length > 0 && sorted.length < 2 && (
            <div style={{
              gridColumn: '1 / -1', textAlign: 'center', padding: '12px 16px', borderRadius: 8,
              backgroundColor: 'rgba(97,114,243,0.04)', border: '1px dashed var(--accent)',
              fontSize: 13, color: 'var(--stone)',
            }}>
              Validate another idea to unlock comparison
            </div>
          )}
          {sorted.map(idea => (
            <IdeaCard
              key={idea.projectId}
              idea={{
                ...idea,
                latestValidation: {
                  overallScore: idea.latestValidation?.overallScore ?? null,
                  overallLabel: idea.latestValidation?.overallLabel ?? null,
                  evidenceCount: idea.latestValidation?.evidenceCount ?? 0,
                  createdAt: idea.latestValidation?.createdAt ?? '',
                },
                starred: (idea as any).starred ?? false,
                status: (idea as any).status ?? 'active',
                notes: (idea as any).notes ?? null,
              }}
              selected={selectedIds.has(idea.projectId)}
              onSelect={() => toggleSelect(idea.projectId)}
              onStar={() => handleStar(idea.projectId, (idea as any).starred ?? false)}
              onArchive={() => handleArchive(idea.projectId, (idea as any).status ?? 'active')}
              onDelete={() => handleDelete(idea.projectId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
