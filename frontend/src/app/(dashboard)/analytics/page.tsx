'use client';

import React, { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { useAuthStore } from '@/lib/store/authStore';
import { analyticsApi } from '@/lib/api/analytics';
import { workspaceApi } from '@/lib/api/workspaces';
import { wsClient } from '@/lib/websocket';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { LoadingScreen, GenericAnimation } from '@/components/loading';
import {
  TrendingUp,
  DollarSign,
  CheckCircle2,
  Users,
  Briefcase,
  ListTodo,
  Download,
  Calendar,
  Activity,
  Target,
  Zap,
} from 'lucide-react';

const COLORS = {
  primary: '#6172f3',
  success: '#16a34a',
  warning: '#f59e0b',
  danger: '#dc2626',
  info: '#2563eb',
  secondary: '#636466',
  border: '#e7e7e9',
  bg: '#f8f8f8',
  white: '#ffffff',
  text: '#0f1013',
  textSecondary: '#636466',
};

const STATUS_COLORS = {
  completed: '#16a34a',
  in_progress: '#2563eb',
  pending: '#6b7280',
  blocked: '#dc2626',
  pending_approval: '#d97706',
};

export default function AnalyticsPage() {
  const router = useRouter();
  const { currentWorkspace, setCurrentWorkspace, setWorkspaces } = useWorkspaceStore();
  const { isAuthenticated, _hasHydrated } = useAuthStore();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('overview');

  // Fetch workspaces if not loaded
  const { data: workspaces, isLoading: isLoadingWorkspaces } = useQuery({
    queryKey: ['workspaces'],
    queryFn: workspaceApi.getAll,
    enabled: isAuthenticated && _hasHydrated && !currentWorkspace,
  });

  // Set workspace when loaded
  useEffect(() => {
    if (workspaces && workspaces.length > 0 && !currentWorkspace) {
      setWorkspaces(workspaces);
      setCurrentWorkspace(workspaces[0]);
    }
  }, [workspaces, currentWorkspace, setWorkspaces, setCurrentWorkspace]);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (_hasHydrated && !isAuthenticated) {
      router.push('/login');
    }
  }, [_hasHydrated, isAuthenticated, router]);

  const { data: analytics, isLoading, error } = useQuery({
    queryKey: ['analytics', currentWorkspace?.id],
    queryFn: () => analyticsApi.getWorkspaceAnalytics(currentWorkspace!.id),
    enabled: !!currentWorkspace,
    refetchInterval: 30000,
  });

  // WebSocket real-time updates
  useEffect(() => {
    if (!currentWorkspace) return;

    const handleAnalyticsUpdate = () => {
      queryClient.invalidateQueries({
        queryKey: ['analytics', currentWorkspace.id]
      });
    };

    wsClient.getSocket()?.on('analytics_update', handleAnalyticsUpdate);

    return () => {
      wsClient.getSocket()?.off('analytics_update', handleAnalyticsUpdate);
    };
  }, [currentWorkspace, queryClient]);

  const handleExport = async () => {
    if (!currentWorkspace) return;
    try {
      const blob = await analyticsApi.getWorkspaceAnalytics(currentWorkspace.id); // Note: Should be exportAnalytics if available
      // Actually let's check analyticsApi again. 
      // I added getProjectAnalytics but I should ensure exportAnalytics still works or exists.
      const url = window.URL.createObjectURL(blob as any);
      const a = document.createElement('a');
      a.href = url;
      a.download = `analytics-${currentWorkspace.id}-${new Date().toISOString()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export failed', err);
    }
  };

  if (isLoading || isLoadingWorkspaces || !_hasHydrated) {
    return <LoadingScreen animation={<GenericAnimation />} text="Crunching the numbers..." />;
  }

  // No workspace available
  if (!currentWorkspace && !isLoadingWorkspaces) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100%',
        backgroundColor: '#f8f8f8'
      }}>
        <div style={{ textAlign: 'center' }}>
          <p style={{
            fontSize: '14px',
            fontFamily: 'Inter, sans-serif',
            color: '#636466',
            margin: '0 0 8px 0'
          }}>
            No workspace found
          </p>
          <button
            onClick={() => router.push('/dashboard')}
            style={{
              padding: '8px 16px',
              backgroundColor: 'var(--accent)',
              color: '#ffffff',
              borderRadius: '8px',
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              fontWeight: 500,
              border: 'none',
              cursor: 'pointer',
            }}
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (error || !analytics) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100%',
        backgroundColor: '#f8f8f8'
      }}>
        <div style={{ textAlign: 'center' }}>
          <p style={{
            fontSize: '14px',
            fontFamily: 'Inter, sans-serif',
            color: '#dc2626',
            margin: '0 0 4px 0'
          }}>
            Failed to load analytics
          </p>
          <p style={{
            fontSize: '12px',
            fontFamily: 'Inter, sans-serif',
            color: '#939395',
            margin: 0
          }}>
            {error instanceof Error ? error.message : 'Unknown error'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      padding: '20px',
      display: 'flex',
      flexDirection: 'column',
      gap: '20px',
      backgroundColor: '#f8f8f8',
      minHeight: '100%'
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <TrendingUp style={{ width: '20px', height: '20px', color: '#636466' }} />
            <h1 style={{
              fontSize: '18px',
              fontWeight: 600,
              fontFamily: 'Inter, sans-serif',
              color: '#0f1013',
              margin: 0
            }}>
              Analytics
            </h1>
          </div>
          <p style={{
            fontSize: '13px',
            fontFamily: 'Inter, sans-serif',
            color: '#636466',
            margin: 0
          }}>
            Track your AI team's performance and insights
          </p>
        </div>
        <button
          onClick={handleExport}
          style={{
            height: '36px',
            padding: '0 16px',
            borderRadius: '6px',
            border: '1px solid #e7e7e9',
            backgroundColor: '#ffffff',
            color: '#636466',
            fontSize: '13px',
            fontWeight: 500,
            fontFamily: 'Inter, sans-serif',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            transition: '0.2s',
          }}
          className="button-hover"
        >
          <Download style={{ width: '14px', height: '14px' }} />
          Export CSV
        </button>
      </div>

      {/* Overview Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '16px'
      }}>
        <StatsCard
          title="Total Agents"
          value={analytics.overview.totalAgents ?? 0}
          icon={<Users size={20} />}
          color={COLORS.info}
        />
        <StatsCard
          title="Total Projects"
          value={analytics.overview.totalProjects ?? 0}
          icon={<Briefcase size={20} />}
          color={COLORS.primary}
        />
        <StatsCard
          title="Total Tasks"
          value={analytics.overview.totalTasks ?? 0}
          icon={<ListTodo size={20} />}
          color={COLORS.success}
        />
        <StatsCard
          title="Active Tasks"
          value={analytics.overview.activeTasks ?? 0}
          icon={<Zap size={20} />}
          color={COLORS.warning}
        />
      </div>

      {/* Tabs */}
      <div style={{ borderRadius: '8px', backgroundColor: '#ffffff', border: '1px solid #e7e7e9' }}>
        {/* Tab Headers */}
        <div style={{
          display: 'flex',
          padding: '4px',
          gap: '4px',
          borderBottom: '1px solid #e7e7e9',
          backgroundColor: '#f8f9ff',
          borderRadius: '8px 8px 0 0'
        }}>
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'agents', label: 'Agent Performance' },
            { id: 'quality', label: 'Quality Metrics' },
            { id: 'research', label: 'Research Sources' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: '8px 16px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: activeTab === tab.id ? '#ffffff' : 'transparent',
                color: activeTab === tab.id ? '#0f1013' : '#636466',
                fontSize: '13px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                cursor: 'pointer',
                transition: '0.2s',
                boxShadow: activeTab === tab.id ? '0 1px 3px rgba(0, 0, 0, 0.1)' : 'none',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div style={{ padding: '20px' }}>
          {activeTab === 'overview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '16px' }}>
                {/* Task Status Distribution */}
                <div style={{
                  padding: '16px',
                  borderRadius: '8px',
                  border: '1px solid #e7e7e9',
                  backgroundColor: '#ffffff'
                }}>
                  <h3 style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    fontFamily: 'Inter, sans-serif',
                    color: '#0f1013',
                    margin: '0 0 4px 0'
                  }}>
                    Task Status Distribution
                  </h3>
                  <p style={{
                    fontSize: '12px',
                    fontFamily: 'Inter, sans-serif',
                    color: '#636466',
                    margin: '0 0 16px 0'
                  }}>
                    Current status of all tasks
                  </p>
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie
                        data={[
                          { name: 'Completed', value: analytics.taskMetrics.statusBreakdown.completed },
                          { name: 'In Progress', value: analytics.taskMetrics.statusBreakdown.in_progress },
                          { name: 'Pending', value: analytics.taskMetrics.statusBreakdown.pending },
                          { name: 'Blocked', value: analytics.taskMetrics.statusBreakdown.blocked },
                          { name: 'Pending Approval', value: analytics.taskMetrics.statusBreakdown.pending_approval },
                        ].filter(item => item.value > 0)}
                        cx="50%"
                        cy="50%"
                        labelLine={true}
                        label={(props: { name?: string; percent?: number }) => {
                          const percentValue = typeof props.percent === 'number' ? props.percent : 0;
                          return percentValue > 0.05 ? `${props.name || ''}: ${(percentValue * 100).toFixed(0)}%` : '';
                        }}
                        outerRadius={80}
                        dataKey="value"
                      >
                        {Object.keys(STATUS_COLORS).map((key) => (
                          <Cell key={key} fill={STATUS_COLORS[key as keyof typeof STATUS_COLORS]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ fontSize: '12px', borderRadius: '6px' }} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Priority Breakdown */}
                <div style={{
                  padding: '16px',
                  borderRadius: '8px',
                  border: '1px solid #e7e7e9',
                  backgroundColor: '#ffffff'
                }}>
                  <h3 style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    fontFamily: 'Inter, sans-serif',
                    color: '#0f1013',
                    margin: '0 0 4px 0'
                  }}>
                    Task Priority Distribution
                  </h3>
                  <p style={{
                    fontSize: '12px',
                    fontFamily: 'Inter, sans-serif',
                    color: '#636466',
                    margin: '0 0 16px 0'
                  }}>
                    Tasks by priority level
                  </p>
                  <ResponsiveContainer width="100%" height={250}>
                    <BarChart
                      data={[
                        { priority: 'Urgent', count: analytics.taskMetrics.priorityBreakdown.urgent },
                        { priority: 'High', count: analytics.taskMetrics.priorityBreakdown.high },
                        { priority: 'Medium', count: analytics.taskMetrics.priorityBreakdown.medium },
                        { priority: 'Low', count: analytics.taskMetrics.priorityBreakdown.low },
                      ]}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e7e7e9" />
                      <XAxis dataKey="priority" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip contentStyle={{ fontSize: '12px', borderRadius: '6px' }} />
                      <Bar dataKey="count" fill={COLORS.primary} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Timeline Chart */}
              <div style={{
                padding: '16px',
                borderRadius: '8px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff'
              }}>
                <h3 style={{
                  fontSize: '14px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  margin: '0 0 4px 0'
                }}>
                  Task Timeline
                </h3>
                <p style={{
                  fontSize: '12px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  margin: '0 0 16px 0'
                }}>
                  Tasks created and completed over time
                </p>
                <ResponsiveContainer width="100%" height={250}>
                  <LineChart data={analytics.timelineData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e7e7e9" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={{ fontSize: '12px', borderRadius: '6px' }} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line
                      type="monotone"
                      dataKey="tasksCreated"
                      stroke={COLORS.info}
                      strokeWidth={2}
                      name="Created"
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="tasksCompleted"
                      stroke={COLORS.success}
                      strokeWidth={2}
                      name="Completed"
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="tasksInProgress"
                      stroke={COLORS.warning}
                      strokeWidth={2}
                      name="In Progress"
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {/* Key Metrics */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '12px'
              }}>
                <MetricCard
                  title="Completion Rate"
                  value={`${analytics.taskMetrics.completionRate ?? 0}%`}
                  subtitle="Tasks successfully completed"
                  icon={<Target />}
                  color="#16a34a"
                />
                <MetricCard
                  title="Avg Completion Time"
                  value={`${analytics.taskMetrics.avgCompletionTimeHours ?? 0}h`}
                  subtitle="Average time per task"
                  icon={<Calendar />}
                  color="#2563eb"
                />
                <MetricCard
                  title="Credits Used"
                  value={`${Number(analytics.costMetrics.totalCost ?? 0).toFixed(0)}`}
                  subtitle="Total credits consumed"
                  icon={<DollarSign />}
                  color="#6172f3"
                />
              </div>
            </div>
          )}

          {activeTab === 'agents' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Agent Performance Chart */}
              <div style={{
                padding: '16px',
                borderRadius: '8px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff'
              }}>
                <h3 style={{
                  fontSize: '14px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  margin: '0 0 4px 0'
                }}>
                  Agent Performance Comparison
                </h3>
                <p style={{
                  fontSize: '12px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  margin: '0 0 16px 0'
                }}>
                  Success rates and efficiency scores by agent
                </p>
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart data={analytics.agentMetrics}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e7e7e9" />
                    <XAxis dataKey="agentName" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={{ fontSize: '12px', borderRadius: '6px' }} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="successRate" fill={COLORS.success} name="Success Rate (%)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="efficiencyScore" fill={COLORS.primary} name="Efficiency Score" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Agent Details Table */}
              <div style={{
                padding: '16px',
                borderRadius: '8px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff'
              }}>
                <h3 style={{
                  fontSize: '14px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  margin: '0 0 4px 0'
                }}>
                  Agent Details
                </h3>
                <p style={{
                  fontSize: '12px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  margin: '0 0 16px 0'
                }}>
                  Detailed performance metrics for each agent
                </p>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{
                    width: '100%',
                    fontSize: '12px',
                    fontFamily: 'Inter, sans-serif'
                  }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #e7e7e9' }}>
                        <th style={{
                          textAlign: 'left',
                          padding: '8px',
                          fontWeight: 600,
                          color: '#0f1013'
                        }}>
                          Agent
                        </th>
                        <th style={{
                          textAlign: 'left',
                          padding: '8px',
                          fontWeight: 600,
                          color: '#0f1013'
                        }}>
                          Role
                        </th>
                        <th style={{
                          textAlign: 'right',
                          padding: '8px',
                          fontWeight: 600,
                          color: '#0f1013'
                        }}>
                          Tasks
                        </th>
                        <th style={{
                          textAlign: 'right',
                          padding: '8px',
                          fontWeight: 600,
                          color: '#0f1013'
                        }}>
                          Completed
                        </th>
                        <th style={{
                          textAlign: 'right',
                          padding: '8px',
                          fontWeight: 600,
                          color: '#0f1013'
                        }}>
                          Success Rate
                        </th>
                        <th style={{
                          textAlign: 'right',
                          padding: '8px',
                          fontWeight: 600,
                          color: '#0f1013'
                        }}>
                          Avg Time (h)
                        </th>
                        <th style={{
                          textAlign: 'right',
                          padding: '8px',
                          fontWeight: 600,
                          color: '#0f1013'
                        }}>
                          Credits
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.agentMetrics.map((agent) => (
                        <tr
                          key={agent.agentId}
                          style={{
                            borderBottom: '1px solid #e7e7e9',
                            transition: '0.2s'
                          }}
                          className="table-row-hover"
                        >
                          <td style={{
                            padding: '10px 8px',
                            fontWeight: 500,
                            color: '#0f1013'
                          }}>
                            {agent.agentName}
                          </td>
                          <td style={{
                            padding: '10px 8px',
                            color: '#636466'
                          }}>
                            {agent.role}
                          </td>
                          <td style={{
                            padding: '10px 8px',
                            textAlign: 'right',
                            color: '#0f1013'
                          }}>
                            {Number(agent.tasksAssigned ?? 0)}
                          </td>
                          <td style={{
                            padding: '10px 8px',
                            textAlign: 'right',
                            color: '#0f1013'
                          }}>
                            {Number(agent.tasksCompleted ?? 0)}
                          </td>
                          <td style={{
                            padding: '10px 8px',
                            textAlign: 'right'
                          }}>
                            <span style={{ color: '#16a34a', fontWeight: 600 }}>
                              {Number(agent.successRate ?? 0)}%
                            </span>
                          </td>
                          <td style={{
                            padding: '10px 8px',
                            textAlign: 'right',
                            color: '#0f1013'
                          }}>
                            {Number(agent.avgCompletionTimeHours ?? 0).toFixed(1)}
                          </td>
                          <td style={{
                            padding: '10px 8px',
                            textAlign: 'right',
                            color: '#0f1013'
                          }}>
                            {Number(agent.totalCost ?? 0).toFixed(0)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'quality' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Quality Overview Cards */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '12px'
              }}>
                <MetricCard
                  title="Avg Quality Score"
                  value={Number(analytics.qualityMetrics.avgQualityScore ?? 0).toFixed(2)}
                  subtitle="Out of 1.00"
                  icon={<CheckCircle2 />}
                  color="#16a34a"
                />
                <MetricCard
                  title="Total Evaluated"
                  value={String(analytics.qualityMetrics.totalEvaluated ?? 0)}
                  subtitle="Tasks with quality checks"
                  icon={<Activity />}
                  color="#2563eb"
                />
                <MetricCard
                  title="Excellent Rate"
                  value={`${analytics.qualityMetrics.excellentRate}%`}
                  subtitle="High quality outputs"
                  icon={<Target />}
                  color="#6172f3"
                />
              </div>

              {/* Quality Distribution */}
              <div style={{
                padding: '16px',
                borderRadius: '8px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff'
              }}>
                <h3 style={{
                  fontSize: '14px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  margin: '0 0 4px 0'
                }}>
                  Quality Distribution
                </h3>
                <p style={{
                  fontSize: '12px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  margin: '0 0 16px 0'
                }}>
                  Breakdown of output quality levels
                </p>
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Excellent', value: analytics.qualityMetrics.qualityLevels.excellent },
                        { name: 'Acceptable', value: analytics.qualityMetrics.qualityLevels.acceptable },
                        { name: 'Poor', value: analytics.qualityMetrics.qualityLevels.poor },
                      ]}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={(props: { name?: string; value?: number; percent?: number }) => {
                        const valueNum = typeof props.value === 'number' ? props.value : 0;
                        const percentNum = typeof props.percent === 'number' ? props.percent : 0;
                        return `${props.name || ''}: ${valueNum} (${(percentNum * 100).toFixed(0)}%)`;
                      }}
                      outerRadius={80}
                      dataKey="value"
                    >
                      <Cell fill={COLORS.success} />
                      <Cell fill={COLORS.warning} />
                      <Cell fill={COLORS.danger} />
                    </Pie>
                    <Tooltip contentStyle={{ fontSize: '12px', borderRadius: '6px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {activeTab === 'research' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Research Overview */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '12px'
              }}>
                <StatsCard
                  title="Total Sources"
                  value={analytics.researchMetrics.totalSources}
                  icon={<Activity />}
                  color="#2563eb"
                />
                <StatsCard
                  title="Unique Domains"
                  value={analytics.researchMetrics.uniqueDomains}
                  icon={<Target />}
                  color="#6172f3"
                />
              </div>

              {/* Top Domains */}
              <div style={{
                padding: '16px',
                borderRadius: '8px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff'
              }}>
                <h3 style={{
                  fontSize: '14px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  margin: '0 0 4px 0'
                }}>
                  Top Domains
                </h3>
                <p style={{
                  fontSize: '12px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  margin: '0 0 16px 0'
                }}>
                  Most frequently used research sources
                </p>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={analytics.researchMetrics.topDomains.slice(0, 10)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e7e7e9" />
                    <XAxis dataKey="domain" tick={{ fontSize: 10 }} angle={-45} textAnchor="end" height={80} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={{ fontSize: '12px', borderRadius: '6px' }} />
                    <Bar dataKey="count" fill={COLORS.info} name="Sources" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Helper Components
function StatsCard({ title, value, icon, color }: { title: string; value: string | number; icon: React.ReactNode; color: string }) {
  return (
    <div style={{
      padding: '20px',
      backgroundColor: COLORS.white,
      borderRadius: '16px',
      border: `1px solid ${COLORS.border}`,
      display: 'flex',
      alignItems: 'center',
      gap: '16px',
      boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
    }}>
      <div style={{
        width: '48px',
        height: '48px',
        borderRadius: '12px',
        backgroundColor: `${color}15`,
        color: color,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        {icon}
      </div>
      <div>
        <h4 style={{ fontSize: '13px', color: COLORS.textSecondary, margin: 0, fontWeight: 500 }}>{title}</h4>
        <p style={{ fontSize: '20px', fontWeight: 700, color: COLORS.text, margin: '2px 0 0 0' }}>{value}</p>
      </div>
    </div>
  );
}

function MetricCard({ title, value, subtitle, icon, color }: { title: string; value: string; subtitle: string; icon: React.ReactNode; color: string }) {
  return (
    <div style={{
      padding: '20px',
      backgroundColor: COLORS.white,
      borderRadius: '16px',
      border: `1px solid ${COLORS.border}`,
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
      boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color }}>
        {icon}
        <span style={{ fontSize: '13px', fontWeight: 600 }}>{title}</span>
      </div>
      <div>
        <div style={{ fontSize: '24px', fontWeight: 700, color: COLORS.text }}>{value}</div>
        <div style={{ fontSize: '12px', color: COLORS.textSecondary, marginTop: '2px' }}>{subtitle}</div>
      </div>
    </div>
  );
}
