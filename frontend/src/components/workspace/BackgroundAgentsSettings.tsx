'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getWorkspaceBackgroundAgents,
  createBackgroundAgent,
  pauseBackgroundAgent,
  resumeBackgroundAgent,
  deleteBackgroundAgent,
  executeBackgroundAgent,
  BackgroundAgent,
  BackgroundAgentType,
} from '@/lib/api/backgroundAgents';
import {
  Bot,
  TrendingUp,
  Search,
  Target,
  Plus,
  Pause,
  Play,
  Trash2,
  Zap,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Activity,
  Calendar,
} from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { toast } from 'sonner';
import { getUsage } from '@/lib/api/usage';
import { projectApi } from '@/lib/api/projects';

interface BackgroundAgentsSettingsProps {
  workspaceId: string;
}

export function BackgroundAgentsSettings({ workspaceId }: BackgroundAgentsSettingsProps) {
  const queryClient = useQueryClient();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedAgentType, setSelectedAgentType] = useState<BackgroundAgentType | null>(null);
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
  const [executingAgentId, setExecutingAgentId] = useState<string | null>(null);

  // Fetch agents
  const { data: agents = [], isLoading } = useQuery({
    queryKey: ['backgroundAgents', workspaceId],
    queryFn: () => getWorkspaceBackgroundAgents(workspaceId),
  });

  // Fetch usage for plan tier check
  const { data: usage } = useQuery({
    queryKey: ['usage', workspaceId],
    queryFn: () => getUsage(workspaceId),
  });

  // Fetch projects for selection
  const { data: projects = [] } = useQuery({
    queryKey: ['projects', workspaceId],
    queryFn: () => projectApi.getByWorkspace(workspaceId),
  });

  const planTier = usage?.planTier || 'free';

  // Create agent mutation
  const createMutation = useMutation({
    mutationFn: (data: { type: BackgroundAgentType; projects?: string[] }) =>
      createBackgroundAgent(workspaceId, { 
        type: data.type,
        config: data.projects && data.projects.length > 0 ? {
          scope: { projectIds: data.projects }
        } : undefined
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['backgroundAgents', workspaceId] });
      toast.success('Background agent created successfully!');
      setIsCreateModalOpen(false);
      setSelectedAgentType(null);
      setSelectedProjects([]);
    },
    onError: (error: any) => {
      const errorMsg = error?.response?.data?.error || 'Failed to create background agent';
      if (error?.response?.data?.upgradeRequired) {
        toast.error(errorMsg, {
          description: 'Upgrade your plan to unlock background agents',
        });
      } else {
        toast.error(errorMsg);
      }
    },
  });

  // Pause mutation
  const pauseMutation = useMutation({
    mutationFn: pauseBackgroundAgent,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['backgroundAgents', workspaceId] });
      toast.success('Background agent paused');
    },
    onError: () => {
      toast.error('Failed to pause agent');
    },
  });

  // Resume mutation
  const resumeMutation = useMutation({
    mutationFn: resumeBackgroundAgent,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['backgroundAgents', workspaceId] });
      toast.success('Background agent resumed');
    },
    onError: () => {
      toast.error('Failed to resume agent');
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: deleteBackgroundAgent,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['backgroundAgents', workspaceId] });
      toast.success('Background agent deleted');
    },
    onError: () => {
      toast.error('Failed to delete agent');
    },
  });

  // Execute mutation (manual trigger for testing)
  const executeMutation = useMutation({
    mutationFn: executeBackgroundAgent,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['backgroundAgents', workspaceId] });
      setExecutingAgentId(null);
      toast.success('Agent executed successfully!');
    },
    onError: () => {
      setExecutingAgentId(null);
      toast.error('Failed to execute agent');
    },
  });

  const agentTypes = [
    {
      type: 'project_monitor' as BackgroundAgentType,
      icon: Activity,
      name: 'Project Monitor',
      description: 'Monitors project health, tracks deadlines, and identifies blockers',
      schedule: 'Weekly (Monday 9 AM)',
      availableFor: ['starter', 'pro'],
    },
    {
      type: 'market_researcher' as BackgroundAgentType,
      icon: TrendingUp,
      name: 'Market Researcher',
      description: 'Researches market trends, competitor updates, and industry insights',
      schedule: 'Weekly (Sunday midnight)',
      availableFor: ['pro'],
    },
    {
      type: 'competitor_analyzer' as BackgroundAgentType,
      icon: Search,
      name: 'Competitor Analyzer',
      description: 'Tracks competitor activities and feature launches',
      schedule: 'Weekly (Wednesday)',
      availableFor: ['pro'],
    },
    {
      type: 'trend_detector' as BackgroundAgentType,
      icon: Target,
      name: 'Trend Detector',
      description: 'Identifies emerging UX/product trends and opportunities',
      schedule: 'Monthly (1st of month)',
      availableFor: ['pro'],
    },
  ];

  const getStatusColor = (status: BackgroundAgent['status']) => {
    switch (status) {
      case 'active':
        return { bg: '#dcfce7', color: '#16a34a' };
      case 'paused':
        return { bg: '#fed7aa', color: '#ea580c' };
      case 'disabled':
        return { bg: '#fee2e2', color: '#dc2626' };
      default:
        return { bg: '#f3f4f6', color: '#6b7280' };
    }
  };

  const getJobStatusIcon = (status?: 'success' | 'failed' | 'partial') => {
    switch (status) {
      case 'success':
        return <CheckCircle2 size={16} color="#16a34a" />;
      case 'failed':
        return <XCircle size={16} color="#dc2626" />;
      case 'partial':
        return <AlertCircle size={16} color="#ea580c" />;
      default:
        return <Clock size={16} color="#6b7280" />;
    }
  };

  if (isLoading) {
    return (
      <div style={{ padding: '48px', textAlign: 'center' }}>
        <InlineSpinner size="md" />
        <p style={{ fontSize: '14px', color: '#636466' }}>Loading background agents...</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', padding: '24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: 700, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: '0 0 8px 0' }}>
            Background Agents
          </h1>
          <p style={{ fontSize: '14px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
            Autonomous agents working 24/7 to provide continuous value
          </p>
        </div>
        <button
          onClick={() => setIsCreateModalOpen(true)}
          disabled={planTier === 'free'}
          className={planTier !== 'free' ? 'button-hover button-primary' : ''}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 14px',
            backgroundColor: planTier === 'free' ? '#9ca3af' : '#6172f3',
            border: 'none',
            borderRadius: '6px',
            color: '#ffffff',
            fontSize: '13px',
            fontWeight: 600,
            fontFamily: 'Inter, sans-serif',
            cursor: planTier === 'free' ? 'not-allowed' : 'pointer',
          }}
        >
          <Plus size={16} />
          Add Agent
        </button>
      </div>

      {/* Plan Restrictions Banner */}
      {planTier === 'free' && (
        <div style={{
          padding: '16px',
          backgroundColor: '#fef3c7',
          border: '1px solid #fbbf24',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
        }}>
          <AlertCircle size={20} color="#d97706" />
          <div>
            <p style={{ fontSize: '14px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#92400e', margin: '0 0 4px 0' }}>
              Background Agents are unavailable on Free plan
            </p>
            <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#78350f', margin: 0 }}>
              Upgrade to Starter or Pro to unlock autonomous agents that work 24/7 for you
            </p>
          </div>
        </div>
      )}

      {/* Active Agents */}
      {agents.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {agents.map((agent) => {
            const AgentIcon = agentTypes.find(t => t.type === agent.type)?.icon || Bot;
            const statusColor = getStatusColor(agent.status);

            return (
              <div
                key={agent.id}
                style={{
                  padding: '20px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #e7e7e9',
                  borderRadius: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                }}
              >
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '8px',
                      background: 'linear-gradient(135deg, #6172f3 0%, #8b5cf6 100%)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                      <AgentIcon size={20} color="#ffffff" />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '16px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: '0 0 4px 0' }}>
                        {agent.name}
                      </h3>
                      <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
                        {agent.description}
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      padding: '4px 10px',
                      borderRadius: '12px',
                      fontSize: '12px',
                      fontWeight: 600,
                      fontFamily: 'Inter, sans-serif',
                      backgroundColor: statusColor.bg,
                      color: statusColor.color,
                    }}>
                      {agent.status}
                    </span>
                    {agent.status === 'active' ? (
                      <button
                        onClick={() => pauseMutation.mutate(agent.id)}
                        className="button-hover button-secondary"
                        style={{
                          padding: '6px',
                          backgroundColor: 'transparent',
                          border: '1px solid #e7e7e9',
                          borderRadius: '4px',
                          cursor: 'pointer',
                        }}
                        title="Pause agent"
                      >
                        <Pause size={14} color="#636466" />
                      </button>
                    ) : (
                      <button
                        onClick={() => resumeMutation.mutate(agent.id)}
                        className="button-hover button-secondary"
                        style={{
                          padding: '6px',
                          backgroundColor: 'transparent',
                          border: '1px solid #e7e7e9',
                          borderRadius: '4px',
                          cursor: 'pointer',
                        }}
                        title="Resume agent"
                      >
                        <Play size={14} color="#636466" />
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setExecutingAgentId(agent.id);
                        executeMutation.mutate(agent.id);
                      }}
                      disabled={executingAgentId === agent.id}
                      className="button-hover button-secondary"
                      style={{
                        padding: '6px',
                        backgroundColor: 'transparent',
                        border: '1px solid #e7e7e9',
                        borderRadius: '4px',
                        cursor: executingAgentId === agent.id ? 'not-allowed' : 'pointer',
                        opacity: executingAgentId === agent.id ? 0.6 : 1,
                      }}
                      title={executingAgentId === agent.id ? 'Executing...' : 'Execute now'}
                    >
                      {executingAgentId === agent.id ? (
                        <InlineSpinner size="sm" />
                      ) : (
                        <Zap size={14} color="#636466" />
                      )}
                    </button>
              <button
                onClick={() => {
                  if (confirm('Are you sure you want to delete this background agent?')) {
                    deleteMutation.mutate(agent.id);
                  }
                }}
                className="button-hover button-danger"
                style={{
                  padding: '6px',
                  backgroundColor: 'transparent',
                  border: '1px solid #fee2e2',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
                title="Delete agent"
              >
                <Trash2 size={14} color="#dc2626" />
              </button>
                  </div>
                </div>

                {/* Stats */}
                {agent.stats && (
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: '12px',
                    padding: '12px',
                    backgroundColor: '#f9fafb',
                    borderRadius: '6px',
                  }}>
                    <div>
                      <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: '0 0 4px 0' }}>Jobs Run</p>
                      <p style={{ fontSize: '16px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0 }}>
                        {agent.stats.totalJobsRun || 0}
                      </p>
                    </div>
                    <div>
                      <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: '0 0 4px 0' }}>Insights Generated</p>
                      <p style={{ fontSize: '16px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0 }}>
                        {agent.stats.totalInsightsGenerated || 0}
                      </p>
                    </div>
                    <div>
                      <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: '0 0 4px 0' }}>Last Run</p>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {getJobStatusIcon(agent.stats.lastJobStatus)}
                        <p style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0 }}>
                          {agent.stats.lastJobRunAt
                            ? new Date(agent.stats.lastJobRunAt).toLocaleDateString()
                            : 'Never'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Last Job Result */}
                {agent.lastJobResult && agent.lastJobResult.summary && (
                  <div style={{
                    padding: '16px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #e7e7e9',
                    borderRadius: '8px',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                      <CheckCircle2 size={16} color="#16a34a" />
                      <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: 0, fontWeight: 600 }}>
                        Latest Report
                      </p>
                    </div>
                    
                    {/* Parse and render summary sections */}
                    {agent.lastJobResult.summary.split('\n\n').map((section, idx) => {
                      // Check if it's a header (starts with **)
                      if (section.startsWith('**') && section.includes('**:')) {
                        const [header, ...content] = section.split('**:');
                        const cleanHeader = header.replace(/\*\*/g, '').trim();
                        const cleanContent = content.join('').trim();
                        
                        return (
                          <div key={idx} style={{ marginBottom: '12px' }}>
                            <p style={{ 
                              fontSize: '12px', 
                              fontFamily: 'Inter, sans-serif', 
                              color: '#6172f3', 
                              margin: '0 0 4px 0', 
                              fontWeight: 600,
                              textTransform: 'uppercase',
                              letterSpacing: '0.5px'
                            }}>
                              {cleanHeader}
                            </p>
                            <p style={{ 
                              fontSize: '13px', 
                              fontFamily: 'Inter, sans-serif', 
                              color: '#0f1013', 
                              margin: 0,
                              lineHeight: '1.6'
                            }}>
                              {cleanContent}
                            </p>
                          </div>
                        );
                      }
                      
                      // Bullet points
                      if (section.startsWith('- ')) {
                        const items = section.split('\n').filter(line => line.startsWith('- '));
                        return (
                          <ul key={idx} style={{ margin: '0 0 12px 0', paddingLeft: '20px', listStyle: 'none' }}>
                            {items.map((item, i) => (
                              <li key={i} style={{ 
                                fontSize: '13px', 
                                fontFamily: 'Inter, sans-serif', 
                                color: '#636466', 
                                marginBottom: '6px',
                                position: 'relative',
                                paddingLeft: '16px',
                                lineHeight: '1.5'
                              }}>
                                <span style={{ 
                                  position: 'absolute', 
                                  left: 0, 
                                  color: '#6172f3',
                                  fontWeight: 600
                                }}>•</span>
                                {item.replace(/^- /, '')}
                              </li>
                            ))}
                          </ul>
                        );
                      }
                      
                      return null;
                    })}

                    {/* Insights as tags */}
                    {agent.lastJobResult.insights && agent.lastJobResult.insights.length > 0 && (
                      <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #f3f4f6' }}>
                        <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#9ca3af', margin: '0 0 8px 0', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                          Key Insights
                        </p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {agent.lastJobResult.insights
                            .filter((insight: string) => insight && insight.trim().length > 20)
                            .map((insight: string, index: number) => (
                            <div key={index} style={{ 
                              fontSize: '13px', 
                              fontFamily: 'Inter, sans-serif', 
                              color: '#0f1013',
                              backgroundColor: '#f9fafb',
                              padding: '10px 12px',
                              borderRadius: '6px',
                              border: '1px solid #e7e7e9',
                              lineHeight: '1.5'
                            }}>
                              {insight.trim()}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Empty State */}
      {agents.length === 0 && planTier !== 'free' && (
        <div style={{
          padding: '64px 24px',
          textAlign: 'center',
          backgroundColor: '#f9fafb',
          border: '2px dashed #e7e7e9',
          borderRadius: '12px',
        }}>
          <Bot size={48} color="#9ca3af" style={{ margin: '0 auto 16px' }} />
          <h3 style={{ fontSize: '18px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: '0 0 8px 0' }}>
            No Background Agents Yet
          </h3>
          <p style={{ fontSize: '14px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: '0 0 16px 0' }}>
            Create your first autonomous agent to start working 24/7
          </p>
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="button-hover button-primary"
            style={{
              padding: '10px 18px',
              backgroundColor: 'var(--accent)',
              border: 'none',
              borderRadius: '6px',
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: 600,
              fontFamily: 'Inter, sans-serif',
              cursor: 'pointer',
            }}
          >
            <Plus size={16} style={{ display: 'inline', marginRight: '6px' }} />
            Create Agent
          </button>
        </div>
      )}

      {/* Create Modal */}
      {isCreateModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '24px',
            width: '600px',
            maxHeight: '80vh',
            overflow: 'auto',
          }}>
            <h2 style={{ fontSize: '20px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: '0 0 16px 0' }}>
              Create Background Agent
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {agentTypes.map((agentType) => {
                const Icon = agentType.icon;
                const isAvailable = agentType.availableFor.includes(planTier);
                const isDisabled = !isAvailable || (planTier === 'pro' && agents.length >= 1);

                return (
                  <button
                    key={agentType.type}
                    onClick={() => {
                      if (!isDisabled) {
                        setSelectedAgentType(agentType.type);
                      }
                    }}
                    disabled={isDisabled}
                    className={!isDisabled ? 'button-hover button-card' : ''}
                    style={{
                      padding: '16px',
                      backgroundColor: isDisabled ? '#f9fafb' : '#ffffff',
                      border: `2px solid ${selectedAgentType === agentType.type ? '#6172f3' : '#e7e7e9'}`,
                      borderRadius: '8px',
                      cursor: isDisabled ? 'not-allowed' : 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '12px',
                      opacity: isDisabled ? 0.5 : 1,
                    }}
                  >
                    <Icon size={24} color={isDisabled ? '#9ca3af' : '#6172f3'} />
                    <div style={{ flex: 1 }}>
                      <h3 style={{ fontSize: '14px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: isDisabled ? '#9ca3af' : '#0f1013', margin: '0 0 4px 0' }}>
                        {agentType.name}
                        {!isAvailable && (
                          <span style={{ marginLeft: '8px', fontSize: '11px', fontWeight: 500, color: '#ea580c' }}>
                            (PRO plan only)
                          </span>
                        )}
                      </h3>
                      <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: '0 0 6px 0' }}>
                        {agentType.description}
                      </p>
                      <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#9ca3af', margin: 0 }}>
                        <Calendar size={12} style={{ display: 'inline', marginRight: '4px' }} />
                        {agentType.schedule}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Project Selection (for Market Researcher and Competitor Analyzer) */}
            {selectedAgentType && (selectedAgentType === 'market_researcher' || selectedAgentType === 'competitor_analyzer') && (
              <div style={{ marginTop: '16px', padding: '16px', backgroundColor: '#f9fafb', borderRadius: '8px' }}>
                <h3 style={{ fontSize: '13px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: '0 0 12px 0' }}>
                  Select Projects (Optional)
                </h3>
                <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: '0 0 12px 0' }}>
                  Choose specific projects for research. If none selected, agent will analyze all projects.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {projects.map((project: any) => {
                    const isSelected = selectedProjects.includes(project.id);
                    return (
                      <label
                        key={project.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '8px 12px',
                          backgroundColor: '#ffffff',
                          border: `1px solid ${isSelected ? '#6172f3' : '#e7e7e9'}`,
                          borderRadius: '6px',
                          cursor: 'pointer',
                          fontFamily: 'Inter, sans-serif',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedProjects([...selectedProjects, project.id]);
                            } else {
                              setSelectedProjects(selectedProjects.filter(id => id !== project.id));
                            }
                          }}
                          style={{
                            width: '16px',
                            height: '16px',
                            accentColor: '#6172f3',
                            cursor: 'pointer',
                          }}
                        />
                        <span style={{ fontSize: '13px', color: '#0f1013' }}>
                          {project.name}
                          {project.industry && (
                            <span style={{ marginLeft: '6px', fontSize: '11px', color: '#9ca3af' }}>
                              ({project.industry})
                            </span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
              <button
                onClick={() => {
                  setIsCreateModalOpen(false);
                  setSelectedAgentType(null);
                  setSelectedProjects([]);
                }}
                className="button-hover button-secondary"
                style={{
                  padding: '8px 14px',
                  backgroundColor: 'transparent',
                  border: '1px solid #e7e7e9',
                  borderRadius: '6px',
                  color: '#636466',
                  fontSize: '13px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (selectedAgentType) {
                    createMutation.mutate({
                      type: selectedAgentType,
                      projects: selectedProjects.length > 0 ? selectedProjects : undefined
                    });
                  }
                }}
                disabled={!selectedAgentType}
                className={selectedAgentType ? 'button-hover button-primary' : ''}
                style={{
                  padding: '8px 14px',
                  backgroundColor: selectedAgentType ? '#6172f3' : '#9ca3af',
                  border: 'none',
                  borderRadius: '6px',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  cursor: selectedAgentType ? 'pointer' : 'not-allowed',
                }}
              >
                Create Agent
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

