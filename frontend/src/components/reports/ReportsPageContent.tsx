'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { FileText, Search, AlertCircle, Plus } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { getWorkspacePackageSummaries, getWorkspacePackages } from '@/lib/api/deliveryPackages';
import { useAuthStore } from '@/lib/store/authStore';
import type { PackageSummary, TaskDeliveryPackage } from '@/types/deliveryPackage';
import { PackageCard } from '@/components/deliveryPackages/PackageCard';

interface ReportsPageContentProps {
  workspaceId?: string;
}

export function ReportsPageContent({ workspaceId: propWorkspaceId }: ReportsPageContentProps) {
  const params = useParams();
  const router = useRouter();
  const workspaceId = propWorkspaceId || (params?.id as string);
  const { token } = useAuthStore();

  const [packages, setPackages] = useState<(PackageSummary | TaskDeliveryPackage)[]>([]);
  const [filteredPackages, setFilteredPackages] = useState<(PackageSummary | TaskDeliveryPackage)[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        if (!token || !workspaceId) {
          throw new Error('Not authenticated or no workspace');
        }

        // Try summary endpoint first (lighter), fallback to full packages
        let packagesData: (PackageSummary | TaskDeliveryPackage)[];
        try {
          packagesData = await getWorkspacePackageSummaries(workspaceId, token);
        } catch {
          // Fallback to full endpoint if summaries endpoint unavailable
          packagesData = await getWorkspacePackages(workspaceId, token);
        }

        // Sort by most recent
        const sorted = packagesData.sort((a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        setPackages(sorted);
        setFilteredPackages(sorted);
      } catch (err) {
        console.error('Error fetching data:', err);
        setError(err instanceof Error ? err.message : 'Failed to load reports');
      } finally {
        setLoading(false);
      }
    };

    if (workspaceId && token) {
      fetchData();
    }
  }, [workspaceId, token]);

  // Filter packages on search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredPackages(packages);
      return;
    }
    const query = searchQuery.toLowerCase();
    const filtered = packages.filter(pkg =>
      pkg.title.toLowerCase().includes(query) ||
      pkg.executiveSummary?.toLowerCase().includes(query)
    );
    setFilteredPackages(filtered);
  }, [packages, searchQuery]);

  const handleCardClick = (packageId: string) => {
    router.push(`/workspace/${workspaceId}/reports/${packageId}`);
  };

  if (loading) {
    return (
      <div style={{
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        <InlineSpinner size="md" />
      </div>
    );
  }

  if (error) {
    return (
      <div style={{
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        <div style={{ textAlign: 'center' }}>
          <AlertCircle style={{ width: 48, height: 48, color: 'var(--error)', margin: '0 auto 16px' }} />
          <h3 style={{ fontSize: '16px', fontWeight: 500, color: 'var(--ink)', marginBottom: '8px' }}>
            Failed to load reports
          </h3>
          <p style={{ color: 'var(--stone)', fontSize: '14px' }}>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      height: '100%',
      backgroundColor: '#f8f8f8',
      overflow: 'auto',
    }}>
      <div style={{
        maxWidth: 900,
        margin: '0 auto',
        padding: '32px 24px',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '20px',
        }}>
          <div>
            <h1 style={{
              fontSize: '20px',
              fontWeight: 600,
              color: 'var(--ink)',
              marginBottom: '4px',
            }}>
              Reports
            </h1>
            <p style={{
              fontSize: '14px',
              color: 'var(--stone)',
            }}>
              Your research deliverables
            </p>
          </div>

          <button
            onClick={() => router.push('/start')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              fontSize: '13px',
              fontWeight: 500,
              color: '#ffffff',
              backgroundColor: 'var(--accent)',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            <Plus style={{ width: 14, height: 14 }} />
            New Research
          </button>
        </div>

        {/* Search */}
        <div style={{
          position: 'relative',
          marginBottom: '20px',
        }}>
          <Search style={{
            position: 'absolute',
            left: '12px',
            top: '50%',
            transform: 'translateY(-50%)',
            width: 16,
            height: 16,
            color: 'var(--stone)',
          }} />
          <input
            type="text"
            placeholder="Search reports..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              paddingLeft: '40px',
              paddingRight: '12px',
              paddingTop: '10px',
              paddingBottom: '10px',
              border: '1px solid var(--whisper)',
              borderRadius: '8px',
              fontSize: '14px',
              color: 'var(--ink)',
              backgroundColor: 'var(--paper)',
              outline: 'none',
            }}
          />
        </div>

        {/* Empty State */}
        {filteredPackages.length === 0 && (
          <div style={{
            backgroundColor: 'var(--paper)',
            border: '1px solid var(--whisper)',
            borderRadius: '8px',
            padding: '48px 24px',
            textAlign: 'center',
          }}>
            <div style={{
              width: 48,
              height: 48,
              margin: '0 auto 16px',
              backgroundColor: '#f8f8f8',
              borderRadius: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <FileText style={{ width: 24, height: 24, color: 'var(--stone)' }} />
            </div>

            <h3 style={{
              fontSize: '16px',
              fontWeight: 500,
              color: 'var(--ink)',
              marginBottom: '8px',
            }}>
              {searchQuery ? 'No reports match your search' : 'No reports yet'}
            </h3>

            <p style={{
              fontSize: '14px',
              color: 'var(--stone)',
              marginBottom: '20px',
              maxWidth: 360,
              margin: '0 auto 20px',
              lineHeight: '20px',
            }}>
              {searchQuery
                ? 'Try a different search term'
                : 'Start a new research project to generate your first report.'
              }
            </p>

            {!searchQuery && (
              <button
                onClick={() => router.push('/start')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '10px 18px',
                  fontSize: '14px',
                  fontWeight: 500,
                  color: '#ffffff',
                  backgroundColor: 'var(--accent)',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                }}
              >
                Start research
              </button>
            )}
          </div>
        )}

        {/* Reports Grid */}
        {filteredPackages.length > 0 && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: '12px',
          }}>
            {filteredPackages.map((pkg) => (
              <PackageCard
                key={pkg.id}
                package={pkg}
                onClick={() => handleCardClick(pkg.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
