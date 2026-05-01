'use client';

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { memoriesApi, AgentMemory, MemoryType, MemoryCategory } from '@/lib/api/memories';
import {
  Brain,
  Search,
  Archive,
  Star,
  Clock,
  Tag,
  TrendingUp,
  Lightbulb,
  FileText,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { format } from 'date-fns';
import ReactMarkdown from 'react-markdown';

// Helper function to remove markdown formatting from text
const stripMarkdown = (text: string): string => {
  if (!text) return '';
  
  return text
    // Remove headers (##, ###, etc.)
    .replace(/^#{1,6}\s+/gm, '')
    // Remove bold (**text** or __text__)
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    // Remove italic (*text* or _text_)
    .replace(/(\*|_)(.*?)\1/g, '$2')
    // Remove inline code (`code`)
    .replace(/`([^`]+)`/g, '$1')
    // Remove links [text](url)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove list markers (-, *, +)
    .replace(/^[\s]*[-*+]\s+/gm, '')
    // Remove numbered lists
    .replace(/^[\s]*\d+\.\s+/gm, '')
    // Remove blockquotes
    .replace(/^>\s+/gm, '')
    // Remove horizontal rules
    .replace(/^[-*_]{3,}$/gm, '')
    // Trim whitespace
    .trim();
};

export function AgentMemoryDashboard() {
  const { agents, currentWorkspace } = useWorkspaceStore();
  const queryClient = useQueryClient();
  
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<MemoryType | 'all'>('all');
  const [filterCategory, setFilterCategory] = useState<MemoryCategory | 'all'>('all');
  const [selectedMemory, setSelectedMemory] = useState<AgentMemory | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  // Select first agent by default
  useEffect(() => {
    if (agents.length > 0 && !selectedAgentId) {
      setSelectedAgentId(agents[0].id);
    }
  }, [agents, selectedAgentId]);

  // Fetch agent memories
  const { data: memoriesData, isLoading } = useQuery({
    queryKey: ['agent-memories', selectedAgentId, filterType, filterCategory],
    queryFn: () => memoriesApi.getAgentMemories(selectedAgentId!, {
      memoryType: filterType !== 'all' ? filterType : undefined,
      category: filterCategory !== 'all' ? filterCategory : undefined,
      limit: 50,
    }),
    enabled: !!selectedAgentId,
  });

  // Fetch agent memory stats
  const { data: stats } = useQuery({
    queryKey: ['agent-memory-stats', selectedAgentId],
    queryFn: () => memoriesApi.getAgentMemoryStats(selectedAgentId!),
    enabled: !!selectedAgentId,
  });

  // Search memories mutation
  const searchMutation = useMutation({
    mutationFn: (query: string) => memoriesApi.searchMemories({
      agentId: selectedAgentId!,
      query,
      limit: 10,
      minSimilarity: 0.6,
    }),
  });

  // Delete memory mutation
  const deleteMutation = useMutation({
    mutationFn: memoriesApi.deleteMemory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agent-memories', selectedAgentId] });
      queryClient.invalidateQueries({ queryKey: ['agent-memory-stats', selectedAgentId] });
      setSelectedMemory(null);
    },
  });

  // Archive old memories mutation
  const archiveMutation = useMutation({
    mutationFn: () => memoriesApi.archiveOldMemories(selectedAgentId!),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['agent-memories', selectedAgentId] });
      queryClient.invalidateQueries({ queryKey: ['agent-memory-stats', selectedAgentId] });
      alert(`✅ Archived ${data.archivedCount} old memories`);
    },
  });

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    await searchMutation.mutateAsync(searchQuery);
    setIsSearching(false);
  };

  const memories = isSearching && searchMutation.data 
    ? searchMutation.data 
    : (memoriesData?.data || []);

  const selectedAgent = agents.find(a => a.id === selectedAgentId);

  if (!currentWorkspace) {
    return (
      <div style={{ padding: '20px', color: '#636466', fontFamily: 'Inter, sans-serif', fontSize: '13px' }}>
        No workspace selected
      </div>
    );
  }

  if (agents.length === 0) {
    return (
      <div style={{ padding: '40px', textAlign: 'center' }}>
        <Brain style={{ width: '48px', height: '48px', color: '#e7e7e9', margin: '0 auto 16px' }} />
        <h3 style={{ fontSize: '16px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: '0 0 8px 0' }}>
          No Agents Yet
        </h3>
        <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
          Create agents to start building their memory!
        </p>
      </div>
    );
  }

  return (
    <div className="h-full" style={{ display: 'flex', height: '100%', minHeight: 0, overflow: 'hidden' }}>
      {/* Sidebar - Agent Selection */}
      <div style={{ 
        width: '240px', 
        borderRight: '1px solid #e7e7e9', 
        backgroundColor: '#f8f9ff', 
        padding: '16px',
        overflowY: 'auto',
        flexShrink: 0
      }}>
        <div style={{ marginBottom: '16px' }}>
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '6px',
            marginBottom: '8px'
          }}>
            <Brain style={{ width: '16px', height: '16px', color: '#636466' }} />
            <h3 style={{ 
              fontSize: '13px', 
              fontWeight: 600, 
              fontFamily: 'Inter, sans-serif', 
              color: '#0f1013',
              margin: 0
            }}>
              Agent Memories
            </h3>
          </div>
          <div style={{ height: '1px', backgroundColor: '#e7e7e9', margin: '8px 0' }} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {agents.map((agent) => (
            <button
              key={agent.id}
              onClick={() => {
                setSelectedAgentId(agent.id);
                setSearchQuery('');
                setIsSearching(false);
              }}
              style={{
                width: '100%',
                textAlign: 'left',
                padding: '10px 12px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: selectedAgentId === agent.id ? '#ffffff' : 'transparent',
                color: selectedAgentId === agent.id ? '#0f1013' : '#636466',
                cursor: 'pointer',
                transition: '0.2s',
                fontFamily: 'Inter, sans-serif',
                boxShadow: selectedAgentId === agent.id ? '0 1px 3px rgba(0, 0, 0, 0.1)' : 'none',
              }}
              className="button-hover"
            >
              <div style={{ 
                fontSize: '13px', 
                fontWeight: selectedAgentId === agent.id ? 500 : 400,
                marginBottom: '2px',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}>
                {agent.name}
              </div>
              <div style={{ 
                fontSize: '11px', 
                color: '#939395',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}>
                {agent.role}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}>
        {/* Header & Stats */}
        <div style={{ 
          borderBottom: '1px solid #e7e7e9', 
          backgroundColor: '#ffffff', 
          padding: '20px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <Brain style={{ width: '20px', height: '20px', color: '#636466' }} />
                <h2 style={{ 
                  fontSize: '18px', 
                  fontWeight: 600, 
                  fontFamily: 'Inter, sans-serif', 
                  color: '#0f1013', 
                  margin: 0 
                }}>
                  {selectedAgent?.name}'s Memory
                </h2>
              </div>
              <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
                {selectedAgent?.role}
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                onClick={() => archiveMutation.mutate()}
                disabled={archiveMutation.isPending}
                style={{
                  height: '32px',
                  padding: '0 12px',
                  borderRadius: '6px',
                  border: '1px solid #e7e7e9',
                  backgroundColor: '#ffffff',
                  color: '#636466',
                  fontSize: '12px',
                  fontWeight: 500,
                  fontFamily: 'Inter, sans-serif',
                  cursor: archiveMutation.isPending ? 'not-allowed' : 'pointer',
                  opacity: archiveMutation.isPending ? 0.6 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: '0.2s',
                }}
                className="button-hover"
              >
                <Archive style={{ width: '14px', height: '14px' }} />
                Archive Old
              </button>
              <button
                onClick={() => {
                  queryClient.invalidateQueries({ queryKey: ['agent-memories', selectedAgentId] });
                  queryClient.invalidateQueries({ queryKey: ['agent-memory-stats', selectedAgentId] });
                }}
                style={{
                  height: '32px',
                  padding: '0 12px',
                  borderRadius: '6px',
                  border: '1px solid #e7e7e9',
                  backgroundColor: '#ffffff',
                  color: '#636466',
                  fontSize: '12px',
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
                <RefreshCw style={{ width: '14px', height: '14px' }} />
                Refresh
              </button>
            </div>
          </div>

          {/* Stats Cards */}
          {stats && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '12px' }}>
              {[
                { value: stats.totalMemories, label: 'Total Memories', color: '#2563eb' },
                { value: stats.recentLearnings, label: 'Last 7 Days', color: '#16a34a' },
                { value: stats.totalAccesses, label: 'Total Recalls', color: '#6172f3' },
                { value: `${(stats.avgImportance * 100).toFixed(0)}%`, label: 'Avg. Importance', color: '#f59e0b' },
                { value: `${(stats.avgConfidence * 100).toFixed(0)}%`, label: 'Avg. Confidence', color: '#0891b2' },
              ].map((stat, index) => (
                <div
                  key={index}
                  style={{
                    padding: '12px',
                    borderRadius: '8px',
                    border: '1px solid #e7e7e9',
                    backgroundColor: '#ffffff',
                  }}
                >
                  <div style={{ 
                    fontSize: '20px', 
                    fontWeight: 600, 
                    fontFamily: 'Inter, sans-serif', 
                    color: stat.color,
                    marginBottom: '4px'
                  }}>
                    {stat.value}
                  </div>
                  <div style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#636466' }}>
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Search & Filters */}
        <div style={{ 
          borderBottom: '1px solid #e7e7e9', 
          backgroundColor: '#ffffff', 
          padding: '12px 20px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="text"
                placeholder="Search memories semantically..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                style={{
                  flex: 1,
                  height: '36px',
                  padding: '0 12px',
                  borderRadius: '6px',
                  border: '1px solid #e7e7e9',
                  backgroundColor: '#ffffff',
                  fontSize: '13px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  outline: 'none',
                }}
                className="login-input"
              />
              <button
                onClick={handleSearch}
                disabled={!searchQuery.trim() || searchMutation.isPending}
                style={{
                  height: '36px',
                  padding: '0 16px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: 'var(--accent)',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 500,
                  fontFamily: 'Inter, sans-serif',
                  cursor: (!searchQuery.trim() || searchMutation.isPending) ? 'not-allowed' : 'pointer',
                  opacity: (!searchQuery.trim() || searchMutation.isPending) ? 0.6 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: '0.2s',
                }}
                className="login-button"
              >
                <Search style={{ width: '14px', height: '14px' }} />
                Search
              </button>
              {isSearching && (
                <button
                  onClick={() => {
                    setIsSearching(false);
                    setSearchQuery('');
                  }}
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
                    transition: '0.2s',
                  }}
                  className="button-hover"
                >
                  Clear
                </button>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as any)}
                style={{
                  height: '36px',
                  padding: '0 12px',
                  borderRadius: '6px',
                  border: '1px solid #e7e7e9',
                  backgroundColor: '#ffffff',
                  fontSize: '12px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                <option value="all">All Types</option>
                <option value="project_insight">Project Insight</option>
                <option value="task_pattern">Task Pattern</option>
                <option value="decision">Decision</option>
                <option value="feedback">Feedback</option>
                <option value="best_practice">Best Practice</option>
              </select>

              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value as any)}
                style={{
                  height: '36px',
                  padding: '0 12px',
                  borderRadius: '6px',
                  border: '1px solid #e7e7e9',
                  backgroundColor: '#ffffff',
                  fontSize: '12px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                <option value="all">All Categories</option>
                <option value="ux_research">UX Research</option>
                <option value="design">Design</option>
                <option value="usability">Usability</option>
                <option value="user_feedback">User Feedback</option>
                <option value="metrics">Metrics</option>
                <option value="general">General</option>
              </select>
            </div>
          </div>
        </div>

        {/* Memories List + Detail View */}
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          {/* Memories List */}
          <div style={{ 
            width: '50%', 
            borderRight: '1px solid #e7e7e9', 
            overflowY: 'auto' 
          }}>
            {isLoading ? (
              <div style={{ padding: '40px', textAlign: 'center' }}>
                <InlineSpinner size="lg" />
                <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
                  Loading memories...
                </p>
              </div>
            ) : memories.length === 0 ? (
              <div style={{ padding: '40px', textAlign: 'center' }}>
                <Lightbulb style={{ width: '48px', height: '48px', color: '#e7e7e9', margin: '0 auto 16px' }} />
                <h3 style={{ fontSize: '16px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', margin: '0 0 8px 0' }}>
                  No Memories Yet
                </h3>
                <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
                  {isSearching 
                    ? 'No memories match your search query.' 
                    : 'This agent will learn and remember insights as they complete tasks!'}
                </p>
              </div>
            ) : (
              <div>
                {memories.map((memory) => (
                  <button
                    key={memory.id}
                    onClick={() => setSelectedMemory(memory)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '16px',
                      borderBottom: '1px solid #e7e7e9',
                      borderLeft: selectedMemory?.id === memory.id ? '3px solid #6172f3' : '3px solid transparent',
                      backgroundColor: selectedMemory?.id === memory.id ? '#f8f9ff' : 'transparent',
                      cursor: 'pointer',
                      transition: '0.2s',
                      border: 'none',
                      fontFamily: 'Inter, sans-serif',
                    }}
                    className="table-row-hover"
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <h4 style={{ 
                        fontSize: '13px', 
                        fontWeight: 600, 
                        fontFamily: 'Inter, sans-serif', 
                        color: '#0f1013',
                        margin: 0,
                        lineHeight: '18px',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}>
                        {memory.title}
                      </h4>
                      <div style={{ marginLeft: '8px', flexShrink: 0 }}>
                        {('similarity' in memory && typeof memory.similarity === 'number') && (
                          <span style={{
                            padding: '2px 6px',
                            borderRadius: '4px',
                            backgroundColor: '#e7f3ff',
                            color: '#2563eb',
                            fontSize: '10px',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                          }}>
                            {(memory.similarity * 100).toFixed(0)}% match
                          </span>
                        )}
                      </div>
                    </div>

                    <p style={{ 
                      fontSize: '12px', 
                      fontFamily: 'Inter, sans-serif', 
                      color: '#636466',
                      margin: '0 0 8px 0',
                      lineHeight: '16px',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}>
                      {stripMarkdown(memory.summary || memory.content)}
                    </p>

                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px', fontSize: '11px', color: '#636466' }}>
                      <span style={{
                        padding: '2px 6px',
                        borderRadius: '4px',
                        backgroundColor: '#f8f9ff',
                        color: '#6172f3',
                        fontWeight: 500,
                      }}>
                        {memory.memoryType.replace(/_/g, ' ')}
                      </span>
                      <span style={{
                        padding: '2px 6px',
                        borderRadius: '4px',
                        border: '1px solid #e7e7e9',
                        color: '#636466',
                      }}>
                        {memory.category}
                      </span>
                      
                      <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                        <Star style={{ width: '12px', height: '12px', color: '#f59e0b' }} />
                        <span>{(memory.importance * 100).toFixed(0)}%</span>
                      </div>
                      
                      <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                        <Clock style={{ width: '12px', height: '12px' }} />
                        <span>{memory.accessCount} recalls</span>
                      </div>

                      <div style={{ marginLeft: 'auto', fontSize: '10px', color: '#939395' }}>
                        {format(new Date(memory.createdAt), 'MMM d, yyyy')}
                      </div>
                    </div>

                    {memory.tags.length > 0 && (
                      <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px' }}>
                        <Tag style={{ width: '12px', height: '12px', color: '#939395' }} />
                        {memory.tags.slice(0, 3).map((tag) => (
                          <span key={tag} style={{
                            padding: '2px 6px',
                            borderRadius: '4px',
                            backgroundColor: '#f3f4f6',
                            color: '#636466',
                            fontSize: '10px',
                          }}>
                            {tag}
                          </span>
                        ))}
                        {memory.tags.length > 3 && (
                          <span style={{ fontSize: '10px', color: '#939395' }}>
                            +{memory.tags.length - 3}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Memory Detail View */}
          <div style={{ width: '50%', padding: '20px', overflowY: 'auto', backgroundColor: '#ffffff' }}>
            {selectedMemory ? (
              <div>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '16px' }}>
                  <div style={{ flex: 1 }}>
                    <h3 style={{ 
                      fontSize: '18px', 
                      fontWeight: 600, 
                      fontFamily: 'Inter, sans-serif', 
                      color: '#0f1013', 
                      margin: '0 0 12px 0' 
                    }}>
                      {selectedMemory.title}
                    </h3>
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginBottom: '16px' }}>
                      <span style={{
                        padding: '4px 8px',
                        borderRadius: '4px',
                        backgroundColor: 'var(--accent)',
                        color: '#ffffff',
                        fontSize: '11px',
                        fontWeight: 500,
                      }}>
                        {selectedMemory.memoryType.replace(/_/g, ' ')}
                      </span>
                      <span style={{
                        padding: '4px 8px',
                        borderRadius: '4px',
                        border: '1px solid #e7e7e9',
                        color: '#636466',
                        fontSize: '11px',
                      }}>
                        {selectedMemory.category}
                      </span>
                      <span style={{
                        padding: '4px 8px',
                        borderRadius: '4px',
                        backgroundColor: '#fef3c7',
                        color: '#92400e',
                        fontSize: '11px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}>
                        <Star style={{ width: '12px', height: '12px' }} />
                        Importance: {(selectedMemory.importance * 100).toFixed(0)}%
                      </span>
                      <span style={{
                        padding: '4px 8px',
                        borderRadius: '4px',
                        backgroundColor: '#dbeafe',
                        color: '#1e40af',
                        fontSize: '11px',
                      }}>
                        Confidence: {(selectedMemory.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      if (confirm('Are you sure you want to delete this memory?')) {
                        deleteMutation.mutate(selectedMemory.id);
                      }
                    }}
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '6px',
                      border: '1px solid #e7e7e9',
                      backgroundColor: '#ffffff',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: '0.2s',
                    }}
                    className="button-hover"
                  >
                    <Trash2 style={{ width: '14px', height: '14px', color: '#dc2626' }} />
                  </button>
                </div>

                <div style={{ height: '1px', backgroundColor: '#e7e7e9', margin: '16px 0' }} />

                <div>
                  <h4 style={{ 
                    fontSize: '13px', 
                    fontWeight: 600, 
                    fontFamily: 'Inter, sans-serif', 
                    color: '#0f1013', 
                    margin: '0 0 8px 0' 
                  }}>
                    Content
                  </h4>
                  <div style={{ 
                    fontSize: '13px', 
                    fontFamily: 'Inter, sans-serif', 
                    color: '#636466',
                    lineHeight: '20px',
                    whiteSpace: 'pre-wrap'
                  }}>
                    <ReactMarkdown>{selectedMemory.content}</ReactMarkdown>
                  </div>
                </div>

                {selectedMemory.tags.length > 0 && (
                  <>
                    <div style={{ height: '1px', backgroundColor: '#e7e7e9', margin: '16px 0' }} />
                    <div>
                      <div style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '6px',
                        marginBottom: '8px'
                      }}>
                        <Tag style={{ width: '14px', height: '14px', color: '#636466' }} />
                        <h4 style={{ 
                          fontSize: '13px', 
                          fontWeight: 600, 
                          fontFamily: 'Inter, sans-serif', 
                          color: '#0f1013',
                          margin: 0
                        }}>
                          Tags
                        </h4>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {selectedMemory.tags.map((tag) => (
                          <span key={tag} style={{
                            padding: '4px 10px',
                            borderRadius: '4px',
                            border: '1px solid #e7e7e9',
                            color: '#636466',
                            fontSize: '11px',
                          }}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {selectedMemory.sourceTask && (
                  <>
                    <div style={{ height: '1px', backgroundColor: '#e7e7e9', margin: '16px 0' }} />
                    <div>
                      <div style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '6px',
                        marginBottom: '8px'
                      }}>
                        <FileText style={{ width: '14px', height: '14px', color: '#636466' }} />
                        <h4 style={{ 
                          fontSize: '13px', 
                          fontWeight: 600, 
                          fontFamily: 'Inter, sans-serif', 
                          color: '#0f1013',
                          margin: 0
                        }}>
                          Source Task
                        </h4>
                      </div>
                      <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
                        {selectedMemory.sourceTask.title}
                      </p>
                      {selectedMemory.sourceProject && (
                        <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#939395', margin: '4px 0 0 0' }}>
                          Project: {selectedMemory.sourceProject.name}
                        </p>
                      )}
                    </div>
                  </>
                )}

                {selectedMemory.outcome && (
                  <>
                    <div style={{ height: '1px', backgroundColor: '#e7e7e9', margin: '16px 0' }} />
                    <div>
                      <div style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '6px',
                        marginBottom: '8px'
                      }}>
                        <TrendingUp style={{ width: '14px', height: '14px', color: '#636466' }} />
                        <h4 style={{ 
                          fontSize: '13px', 
                          fontWeight: 600, 
                          fontFamily: 'Inter, sans-serif', 
                          color: '#0f1013',
                          margin: 0
                        }}>
                          Outcome
                        </h4>
                      </div>
                      <div style={{ 
                        backgroundColor: '#f8f9ff', 
                        padding: '12px', 
                        borderRadius: '6px',
                        border: '1px solid #e7e7e9'
                      }}>
                        <pre style={{ 
                          fontSize: '11px', 
                          fontFamily: 'monospace', 
                          color: '#636466',
                          margin: 0,
                          whiteSpace: 'pre-wrap'
                        }}>
                          {JSON.stringify(selectedMemory.outcome, null, 2)}
                        </pre>
                      </div>
                    </div>
                  </>
                )}

                <div style={{ height: '1px', backgroundColor: '#e7e7e9', margin: '16px 0' }} />

                <div style={{ 
                  display: 'grid', 
                  gridTemplateColumns: 'repeat(2, 1fr)', 
                  gap: '12px', 
                  fontSize: '11px', 
                  color: '#636466' 
                }}>
                  <div>
                    <div style={{ fontWeight: 600, marginBottom: '4px' }}>Created</div>
                    <div>{format(new Date(selectedMemory.createdAt), 'PPpp')}</div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, marginBottom: '4px' }}>Last Updated</div>
                    <div>{format(new Date(selectedMemory.updatedAt), 'PPpp')}</div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, marginBottom: '4px' }}>Access Count</div>
                    <div>{selectedMemory.accessCount} times</div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, marginBottom: '4px' }}>Learning Source</div>
                    <div style={{ textTransform: 'capitalize' }}>{selectedMemory.learningSource}</div>
                  </div>
                  {selectedMemory.lastAccessedAt && (
                    <div style={{ gridColumn: 'span 2' }}>
                      <div style={{ fontWeight: 600, marginBottom: '4px' }}>Last Accessed</div>
                      <div>{format(new Date(selectedMemory.lastAccessedAt), 'PPpp')}</div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center', 
                height: '100%',
                textAlign: 'center'
              }}>
                <div>
                  <Brain style={{ width: '48px', height: '48px', color: '#e7e7e9', margin: '0 auto 16px', opacity: 0.3 }} />
                  <p style={{ fontSize: '13px', fontFamily: 'Inter, sans-serif', color: '#939395', margin: 0 }}>
                    Select a memory to view details
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
