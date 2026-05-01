'use client';

import { useQuery } from '@tanstack/react-query';
import { superadminApi } from '@/lib/api/superadmin';
import { Flame, Globe, Users, TrendingUp, BarChart3, ExternalLink } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

interface RoastStats {
  totalRoasts: number;
  avgScore: number;
  uniqueUrls: number;
  uniqueIps: number;
  cachedCount: number;
}

interface TopUrl {
  url: string;
  count: number;
  lastScore: number;
}

interface RecentRoast {
  id: string;
  url: string;
  urlHash: string;
  overallScore: number;
  verdict: string;
  cached: boolean;
  createdAt: string;
}

function getScoreColor(score: number): string {
  if (score >= 70) return 'text-emerald-500';
  if (score >= 40) return 'text-amber-500';
  return 'text-red-500';
}

function getScoreBg(score: number): string {
  if (score >= 70) return 'bg-emerald-500/10';
  if (score >= 40) return 'bg-amber-500/10';
  return 'bg-red-500/10';
}

export default function RoastsPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['superadmin-roasts'],
    queryFn: () => superadminApi.getRoasts(),
    refetchInterval: 30000,
  });

  if (isLoading) {
    return (
      <div className="p-8">
        <h1 className="text-2xl font-bold mb-6">Roast My Startup</h1>
        <p className="text-gray-500">Loading roast data...</p>
      </div>
    );
  }

  if (error || !data?.success) {
    return (
      <div className="p-8">
        <h1 className="text-2xl font-bold mb-6">Roast My Startup</h1>
        <p className="text-red-500">Failed to load roast data.</p>
      </div>
    );
  }

  const { stats, topUrls, recentRoasts } = data.data as {
    stats: RoastStats;
    topUrls: TopUrl[];
    recentRoasts: RecentRoast[];
  };

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex items-center gap-3 mb-8">
        <Flame className="w-7 h-7 text-orange-500" />
        <h1 className="text-2xl font-bold">Roast My Startup</h1>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
        <div className="bg-white rounded-xl border p-4">
          <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
            <Flame className="w-4 h-4" />
            Total Roasts
          </div>
          <p className="text-2xl font-bold">{stats.totalRoasts.toLocaleString()}</p>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
            <BarChart3 className="w-4 h-4" />
            Avg Score
          </div>
          <p className={`text-2xl font-bold ${getScoreColor(stats.avgScore)}`}>{stats.avgScore}/100</p>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
            <Globe className="w-4 h-4" />
            Unique URLs
          </div>
          <p className="text-2xl font-bold">{stats.uniqueUrls.toLocaleString()}</p>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
            <Users className="w-4 h-4" />
            Unique IPs
          </div>
          <p className="text-2xl font-bold">{stats.uniqueIps.toLocaleString()}</p>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
            <TrendingUp className="w-4 h-4" />
            Cache Hits
          </div>
          <p className="text-2xl font-bold">
            {stats.totalRoasts > 0 ? Math.round((stats.cachedCount / stats.totalRoasts) * 100) : 0}%
          </p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        {/* Top URLs */}
        <div className="bg-white rounded-xl border p-6">
          <h2 className="text-lg font-semibold mb-4">Most Roasted URLs</h2>
          {topUrls.length === 0 ? (
            <p className="text-gray-400 text-sm">No roasts yet</p>
          ) : (
            <div className="space-y-3">
              {topUrls.map((item, i) => (
                <div key={i} className="flex items-center justify-between py-2 border-b last:border-0">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="text-gray-400 text-sm w-5">{i + 1}.</span>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-blue-600 hover:underline truncate flex items-center gap-1"
                    >
                      {(() => { try { return new URL(item.url).hostname; } catch { return item.url; } })()}
                      <ExternalLink className="w-3 h-3 flex-shrink-0" />
                    </a>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <span className={`text-sm font-medium px-2 py-0.5 rounded ${getScoreBg(item.lastScore)} ${getScoreColor(item.lastScore)}`}>
                      {item.lastScore}
                    </span>
                    <span className="text-xs text-gray-400">{item.count}x</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Roasts */}
        <div className="bg-white rounded-xl border p-6">
          <h2 className="text-lg font-semibold mb-4">Recent Roasts</h2>
          {recentRoasts.length === 0 ? (
            <p className="text-gray-400 text-sm">No roasts yet</p>
          ) : (
            <div className="space-y-3 max-h-[500px] overflow-y-auto">
              {recentRoasts.map((roast) => (
                <div key={roast.id} className="py-2 border-b last:border-0">
                  <div className="flex items-center justify-between mb-1">
                    <a
                      href={roast.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-medium text-gray-900 hover:text-blue-600 truncate max-w-[250px] flex items-center gap-1"
                    >
                      {(() => { try { return new URL(roast.url).hostname; } catch { return roast.url; } })()}
                      <ExternalLink className="w-3 h-3 flex-shrink-0" />
                    </a>
                    <div className="flex items-center gap-2">
                      {roast.cached && (
                        <span className="text-[10px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded">cached</span>
                      )}
                      <span className={`text-sm font-bold ${getScoreColor(roast.overallScore)}`}>
                        {roast.overallScore}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 italic truncate">&ldquo;{roast.verdict}&rdquo;</p>
                  <p className="text-[10px] text-gray-400 mt-1">
                    {formatDistanceToNow(new Date(roast.createdAt), { addSuffix: true })}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
