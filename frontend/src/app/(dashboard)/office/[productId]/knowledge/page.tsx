'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { digitalOfficeApi } from '@/lib/api/digitalOffice';
import { apiClient } from '@/lib/api/client';
import { Brain, FileText, Target, TrendingUp, Users, BarChart3, BookOpen } from 'lucide-react';
import { LoadingScreen, GenericAnimation } from '@/components/loading';

interface ProjectInsight {
  id: string;
  toolName: string;
  deliverableId: string;
  summary: string;
  keyFindings: string[];
  recommendations: string[];
  confidence: 'high' | 'medium' | 'low';
  createdAt: string;
}

interface KnowledgeData {
  insights: ProjectInsight[];
  grouped: Record<string, ProjectInsight[]>;
  summary: {
    totalInsights: number;
    toolCoverage: string[];
    lastUpdated: string | null;
  };
}

const toolLabels: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  predict_industry_trends: { label: 'Trend Analysis', icon: <TrendingUp size={16} />, color: '#3B82F6' },
  trend_analysis: { label: 'Trend Analysis', icon: <TrendingUp size={16} />, color: '#3B82F6' },
  analyze_competitors: { label: 'Competitor Analysis', icon: <Target size={16} />, color: '#EF4444' },
  competitor_analysis: { label: 'Competitor Analysis', icon: <Target size={16} />, color: '#EF4444' },
  conduct_ai_interview: { label: 'User Interviews', icon: <Users size={16} />, color: '#10B981' },
  user_interview: { label: 'User Interviews', icon: <Users size={16} />, color: '#10B981' },
  generate_professional_response: { label: 'Professional Documents', icon: <FileText size={16} />, color: '#8B5CF6' },
  professional_document: { label: 'Professional Documents', icon: <FileText size={16} />, color: '#8B5CF6' },
  visualize_data: { label: 'Data Visualization', icon: <BarChart3 size={16} />, color: '#F59E0B' },
  chart: { label: 'Data Visualization', icon: <BarChart3 size={16} />, color: '#F59E0B' },
};

function getToolInfo(toolName: string) {
  return toolLabels[toolName] || { label: toolName.replace(/_/g, ' '), icon: <BookOpen size={16} />, color: '#6B7280' };
}

export default function KnowledgePage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.productId as string;
  const [data, setData] = useState<KnowledgeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Check chatMode and redirect
  useEffect(() => {
    digitalOfficeApi.getOffice(projectId).then((officeData) => {
      if (officeData?.project?.chatMode) {
        router.push(`/chat/${projectId}`);
      }
    }).catch(() => {});
  }, [projectId, router]);

  useEffect(() => {
    async function fetchKnowledge() {
      try {
        const response = await apiClient.get(`/api/projects/${projectId}/knowledge`);
        setData(response.data.data);
      } catch (err: any) {
        setError(err.response?.data?.error || 'Failed to load knowledge base');
      } finally {
        setLoading(false);
      }
    }
    fetchKnowledge();
  }, [projectId]);

  if (loading) {
    return <LoadingScreen animation={<GenericAnimation />} text="Loading knowledge base..." />;
  }

  if (error) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '400px', color: '#EF4444' }}>
        {error}
      </div>
    );
  }

  if (!data || data.insights.length === 0) {
    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        height: '400px', color: '#6B7280', gap: '12px',
      }}>
        <Brain size={48} style={{ opacity: 0.3 }} />
        <p style={{ fontSize: '16px', fontWeight: 500 }}>No insights yet</p>
        <p style={{ fontSize: '14px' }}>Run some analyses to build your project's knowledge base</p>
      </div>
    );
  }

  return (
    <div style={{ padding: '24px 32px', maxWidth: '1000px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
          <Brain size={24} color="#6172f3" />
          <h1 style={{ fontSize: '20px', fontWeight: 600, color: '#0f1013', margin: 0 }}>
            Project Knowledge Base
          </h1>
        </div>
        <p style={{ fontSize: '14px', color: '#6B7280', margin: 0 }}>
          {data.summary.totalInsights} insights from {data.summary.toolCoverage.length} tools
          {data.summary.lastUpdated && (
            <> &middot; Last updated {new Date(data.summary.lastUpdated).toLocaleDateString()}</>
          )}
        </p>
      </div>

      {/* Grouped insights */}
      {Object.entries(data.grouped).map(([toolName, insights]) => {
        const info = getToolInfo(toolName);
        return (
          <div key={toolName} style={{ marginBottom: '28px' }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: '8px',
              marginBottom: '12px', paddingBottom: '8px',
              borderBottom: `2px solid ${info.color}20`,
            }}>
              <span style={{ color: info.color }}>{info.icon}</span>
              <h2 style={{ fontSize: '16px', fontWeight: 600, color: '#0f1013', margin: 0 }}>
                {info.label}
              </h2>
              <span style={{
                padding: '2px 8px', fontSize: '11px', fontWeight: 500,
                background: '#F3F4F6', color: '#6B7280', borderRadius: '9999px',
              }}>
                {insights.length}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {insights.map((insight) => (
                <div
                  key={insight.id}
                  style={{
                    padding: '16px 20px', borderRadius: '8px',
                    border: '1px solid #e7e7e9', background: '#ffffff',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <p style={{ fontSize: '14px', fontWeight: 500, color: '#0f1013', margin: 0, flex: 1 }}>
                      {insight.summary}
                    </p>
                    <span style={{
                      padding: '2px 8px', fontSize: '11px', fontWeight: 500, borderRadius: '9999px',
                      background: insight.confidence === 'high' ? '#D1FAE5' : insight.confidence === 'medium' ? '#FEF3C7' : '#F3F4F6',
                      color: insight.confidence === 'high' ? '#065F46' : insight.confidence === 'medium' ? '#92400E' : '#6B7280',
                    }}>
                      {insight.confidence}
                    </span>
                  </div>

                  {insight.keyFindings.length > 0 && (
                    <ul style={{ margin: '8px 0 0 0', paddingLeft: '16px', fontSize: '13px', color: '#374151' }}>
                      {insight.keyFindings.slice(0, 5).map((finding, idx) => (
                        <li key={idx} style={{ marginBottom: '4px' }}>{finding}</li>
                      ))}
                    </ul>
                  )}

                  {insight.recommendations.length > 0 && (
                    <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid #F3F4F6' }}>
                      <p style={{ fontSize: '12px', fontWeight: 600, color: '#6B7280', margin: '0 0 4px 0' }}>
                        Recommendations
                      </p>
                      <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '13px', color: '#374151' }}>
                        {insight.recommendations.slice(0, 3).map((rec, idx) => (
                          <li key={idx} style={{ marginBottom: '4px' }}>{rec}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <p style={{ fontSize: '11px', color: '#9CA3AF', margin: '8px 0 0 0' }}>
                    {new Date(insight.createdAt).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
