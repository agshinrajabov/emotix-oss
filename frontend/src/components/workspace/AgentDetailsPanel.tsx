'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { X, User, Brain, Wrench, Network, CheckCircle, XCircle, FileText } from 'lucide-react'; // ✅ Import FileText
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { agentApi } from '@/lib/api/agents';
import { agentToolsApi } from '@/lib/api/agentTools';
import { connectionApi } from '@/lib/api/connections';
import { DeliverablesGallery } from '@/components/deliverables/DeliverablesGallery'; // ✅ Import DeliverablesGallery
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import type { Agent } from '@/types';

interface AgentDetailsPanelProps {
  agent: Agent;
  workspaceId: string;
  onClose: () => void;
}

type TabType = 'info' | 'behavior' | 'tools' | 'connections' | 'deliverables'; // ✅ Add deliverables type

export function AgentDetailsPanel({ agent, workspaceId, onClose }: AgentDetailsPanelProps) {
  const [activeTab, setActiveTab] = useState<TabType>('info');
  const { updateAgent } = useWorkspaceStore();

  const tabs = [
    { id: 'info' as TabType, label: 'Basic Info', icon: User },
    { id: 'behavior' as TabType, label: 'Behavior', icon: Brain },
    { id: 'tools' as TabType, label: 'Tools', icon: Wrench },
    { id: 'connections' as TabType, label: 'Connections', icon: Network },
    { id: 'deliverables' as TabType, label: 'Work', icon: FileText }, // ✅ Add Deliverables tab (labeled 'Work')
  ];

  const renderTabContent = () => {
    switch (activeTab) {
      case 'info':
        return <BasicInfoTab agent={agent} updateAgent={updateAgent} />;
      case 'behavior':
        return <BehaviorTab agent={agent} updateAgent={updateAgent} />;
      case 'tools':
        return <ToolsTab agent={agent} />;
      case 'connections':
        return <ConnectionsTab agent={agent} workspaceId={workspaceId} />;
      case 'deliverables': // ✅ Add case
        return <DeliverablesTab agent={agent} />;
      default:
        return null; // Ensure this matches existing code
    }
  };

  return (
    <motion.div
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0, opacity: 0 }}
      transition={{
        type: 'spring',
        stiffness: 300,
        damping: 25,
      }}
      style={{
        position: 'absolute',
        top: '20px',
        right: '20px',
        bottom: '20px',
        width: '400px',
        backgroundColor: '#ffffff',
        border: '1px solid #e7e7e9',
        borderRadius: '16px',
        boxShadow: '0px 8px 24px rgba(0, 0, 0, 0.12)',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 100,
        transformOrigin: 'center right',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '20px 24px',
          borderBottom: '1px solid #e7e7e9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '50%',
              backgroundColor: agent.color || '#6172f3', // ✅ Use new color field
              backgroundImage: agent.profilePicture ? `url(${agent.profilePicture})` : 'none',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '18px',
              fontWeight: 700,
              color: '#ffffff',
              fontFamily: 'Inter, sans-serif',
            }}
          >
            {!agent.profilePicture && agent.name.substring(0, 2).toUpperCase()}
          </div>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 600, margin: 0, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
              {agent.name}
            </h3>
            <p style={{ fontSize: '13px', margin: 0, fontFamily: 'Inter, sans-serif', color: '#636466' }}>
              {agent.role.replace(/_/g, ' ')}
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: 'transparent',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background-color 0.2s',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f8f8f8')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
        >
          <X size={20} color="#636466" />
        </button>
      </div>

      {/* Tabs */}
      <div
        style={{
          display: 'flex',
          borderBottom: '1px solid #e7e7e9',
          padding: '0 24px',
          gap: '4px',
        }}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                flex: 1,
                padding: '12px 8px',
                border: 'none',
                backgroundColor: 'transparent',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '4px',
                borderBottom: isActive ? '2px solid #6172f3' : '2px solid transparent',
                transition: 'all 0.2s',
                color: isActive ? '#6172f3' : '#636466',
              }}
            >
              <Icon size={18} />
              <span style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif' }}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
        {renderTabContent()}
      </div>
    </motion.div>
  );
}

// Basic Info Tab
function BasicInfoTab({ agent, updateAgent }: { agent: Agent; updateAgent: (id: string, data: Partial<Agent>) => void }) {
  const queryClient = useQueryClient();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [formData, setFormData] = useState({
    name: agent.name,
    role: agent.role,
    seniorityLevel: agent.seniorityLevel,
    isActive: agent.isActive,
  });

  const updateMutation = useMutation({
    mutationFn: (data: Partial<Agent>) => agentApi.update(agent.id, data),
    onSuccess: (updatedAgent) => {
      updateAgent(agent.id, updatedAgent);
      queryClient.invalidateQueries({ queryKey: ['workspace-agents'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => agentApi.delete(agent.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace-agents'] });
      // Close panel by triggering workspace store update
      window.location.reload(); // Quick solution - or use proper state management
    },
  });

  const handleSave = () => {
    updateMutation.mutate(formData);
  };

  const toggleStatus = () => {
    const newStatus = !formData.isActive;
    setFormData({ ...formData, isActive: newStatus });
    updateMutation.mutate({ isActive: newStatus });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Status Toggle */}
      <div
        style={{
          padding: '16px',
          borderRadius: '8px',
          backgroundColor: formData.isActive ? '#f0fdf4' : '#fef2f2',
          border: `1px solid ${formData.isActive ? '#86efac' : '#fecaca'}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {formData.isActive ? (
            <CheckCircle size={20} color="#16a34a" />
          ) : (
            <XCircle size={20} color="#dc2626" />
          )}
          <div>
            <div style={{ fontSize: '14px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: formData.isActive ? '#16a34a' : '#dc2626' }}>
              {formData.isActive ? 'Active' : 'Disabled'}
            </div>
            <div style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466' }}>
              {formData.isActive ? 'Agent is active and working' : 'Agent is disabled'}
            </div>
          </div>
        </div>
        <button
          onClick={toggleStatus}
          className="login-button"
          style={{
            padding: '6px 12px',
            fontSize: '13px',
            fontWeight: 500,
            fontFamily: 'Inter, sans-serif',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: formData.isActive ? '#dc2626' : '#16a34a',
            color: '#ffffff',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
        >
          {formData.isActive ? 'Disable' : 'Enable'}
        </button>
      </div>

      {/* Name */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <label style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
          Agent Name
        </label>
        <input
          type="text"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          className="login-input"
          style={{
            height: '42px',
            width: '100%',
            borderRadius: '8px',
            border: '1px solid #e7e7e9',
            backgroundColor: '#ffffff',
            padding: '10px 12px',
            fontSize: '14px',
            fontFamily: 'Inter, sans-serif',
            color: '#0f1013',
            outline: 'none',
          }}
        />
      </div>

      {/* Role */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <label style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
          Role
        </label>
        <select
          value={formData.role}
          onChange={(e) => setFormData({ ...formData, role: e.target.value })}
          className="login-input"
          style={{
            height: '42px',
            width: '100%',
            borderRadius: '8px',
            border: '1px solid #e7e7e9',
            backgroundColor: '#ffffff',
            padding: '0 12px',
            fontSize: '14px',
            fontFamily: 'Inter, sans-serif',
            color: '#0f1013',
            outline: 'none',
          }}
        >
          <option value="ux_researcher">UX Researcher</option>
          <option value="ux_designer">UX Designer</option>
          <option value="head_of_ux">Head of UX</option>
          <option value="usability_tester">Usability Tester</option>
          <option value="product_designer">Product Designer</option>
          <option value="product_manager">Product Manager</option>
          <option value="business_analyst">Business Analyst</option>
          <option value="data_analyst">Data Analyst</option>
          <option value="content_strategist">Content Strategist</option>
        </select>
      </div>

      {/* Seniority Level */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <label style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
          Seniority Level
        </label>
        <select
          value={formData.seniorityLevel}
          onChange={(e) => setFormData({ ...formData, seniorityLevel: e.target.value as any })}
          className="login-input"
          style={{
            height: '42px',
            width: '100%',
            borderRadius: '8px',
            border: '1px solid #e7e7e9',
            backgroundColor: '#ffffff',
            padding: '0 12px',
            fontSize: '14px',
            fontFamily: 'Inter, sans-serif',
            color: '#0f1013',
            outline: 'none',
          }}
        >
          <option value="junior">Junior</option>
          <option value="mid">Mid-Level</option>
          <option value="senior">Senior</option>
          <option value="lead">Lead</option>
        </select>
      </div>

      {/* Save Button */}
      <button
        onClick={handleSave}
        disabled={updateMutation.isPending}
        className="login-button"
        style={{
          height: '42px',
          borderRadius: '8px',
          border: 'none',
          backgroundColor: 'var(--accent)',
          color: '#ffffff',
          fontSize: '14px',
          fontWeight: 500,
          fontFamily: 'Inter, sans-serif',
          cursor: updateMutation.isPending ? 'not-allowed' : 'pointer',
          opacity: updateMutation.isPending ? 0.6 : 1,
          transition: 'all 0.2s',
          boxShadow: '0px 4px 6px 0px inset rgba(255, 255, 255, 0.18)',
        }}
      >
        {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
      </button>

      {/* Delete Section */}
      <div
        style={{
          marginTop: '12px',
          padding: '16px',
          borderRadius: '8px',
          backgroundColor: '#fef2f2',
          border: '1px solid #fecaca',
        }}
      >
        <div style={{ marginBottom: '12px' }}>
          <div style={{ fontSize: '14px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#dc2626', marginBottom: '4px' }}>
            Danger Zone
          </div>
          <div style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466' }}>
            Permanently delete this agent and all its data.
          </div>
        </div>

        {!showDeleteConfirm ? (
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="login-button"
            style={{
              height: '36px',
              width: '100%',
              borderRadius: '6px',
              border: '1px solid #dc2626',
              backgroundColor: '#ffffff',
              color: '#dc2626',
              fontSize: '13px',
              fontWeight: 500,
              fontFamily: 'Inter, sans-serif',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#dc2626';
              e.currentTarget.style.color = '#ffffff';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#ffffff';
              e.currentTarget.style.color = '#dc2626';
            }}
          >
            Delete Agent
          </button>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#dc2626' }}>
              Are you sure? This action cannot be undone.
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={() => deleteMutation.mutate()}
                disabled={deleteMutation.isPending}
                className="login-button"
                style={{
                  flex: 1,
                  height: '36px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: '#dc2626',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 500,
                  fontFamily: 'Inter, sans-serif',
                  cursor: deleteMutation.isPending ? 'not-allowed' : 'pointer',
                  opacity: deleteMutation.isPending ? 0.6 : 1,
                  transition: 'all 0.2s',
                }}
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Yes, Delete'}
              </button>
              <button
                onClick={() => setShowDeleteConfirm(false)}
                disabled={deleteMutation.isPending}
                style={{
                  flex: 1,
                  height: '36px',
                  borderRadius: '6px',
                  border: '1px solid #e7e7e9',
                  backgroundColor: '#ffffff',
                  color: '#636466',
                  fontSize: '13px',
                  fontWeight: 500,
                  fontFamily: 'Inter, sans-serif',
                  cursor: deleteMutation.isPending ? 'not-allowed' : 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Behavior Tab
function BehaviorTab({ agent, updateAgent }: { agent: Agent; updateAgent: (id: string, data: Partial<Agent>) => void }) {
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState({
    personalityTraits: agent.personalityTraits || {
      communicationStyle: 'friendly',
      decisionMaking: 'data-driven',
      workStyle: 'thorough',
    },
    llmModel: agent.llmModel || 'gpt-4-turbo',
    temperature: agent.temperature || 0.7,
  });

  const updateMutation = useMutation({
    mutationFn: (data: Partial<Agent>) => agentApi.update(agent.id, data),
    onSuccess: (updatedAgent) => {
      updateAgent(agent.id, updatedAgent);
      queryClient.invalidateQueries({ queryKey: ['workspace-agents'] });
    },
  });

  const handleSave = () => {
    updateMutation.mutate(formData);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Communication Style */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <label style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
          Communication Style
        </label>
        <select
          value={formData.personalityTraits.communicationStyle}
          onChange={(e) =>
            setFormData({
              ...formData,
              personalityTraits: { ...formData.personalityTraits, communicationStyle: e.target.value as any },
            })
          }
          className="login-input"
          style={{
            height: '42px',
            width: '100%',
            borderRadius: '8px',
            border: '1px solid #e7e7e9',
            backgroundColor: '#ffffff',
            padding: '0 12px',
            fontSize: '14px',
            fontFamily: 'Inter, sans-serif',
            color: '#0f1013',
            outline: 'none',
          }}
        >
          <option value="formal">Formal</option>
          <option value="casual">Casual</option>
          <option value="friendly">Friendly</option>
        </select>
      </div>

      {/* Decision Making */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <label style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
          Decision Making
        </label>
        <select
          value={formData.personalityTraits.decisionMaking}
          onChange={(e) =>
            setFormData({
              ...formData,
              personalityTraits: { ...formData.personalityTraits, decisionMaking: e.target.value as any },
            })
          }
          className="login-input"
          style={{
            height: '42px',
            width: '100%',
            borderRadius: '8px',
            border: '1px solid #e7e7e9',
            backgroundColor: '#ffffff',
            padding: '0 12px',
            fontSize: '14px',
            fontFamily: 'Inter, sans-serif',
            color: '#0f1013',
            outline: 'none',
          }}
        >
          <option value="data-driven">Data-Driven</option>
          <option value="intuitive">Intuitive</option>
          <option value="collaborative">Collaborative</option>
        </select>
      </div>

      {/* Work Style */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <label style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
          Work Style
        </label>
        <select
          value={formData.personalityTraits.workStyle}
          onChange={(e) =>
            setFormData({
              ...formData,
              personalityTraits: { ...formData.personalityTraits, workStyle: e.target.value as any },
            })
          }
          className="login-input"
          style={{
            height: '42px',
            width: '100%',
            borderRadius: '8px',
            border: '1px solid #e7e7e9',
            backgroundColor: '#ffffff',
            padding: '0 12px',
            fontSize: '14px',
            fontFamily: 'Inter, sans-serif',
            color: '#0f1013',
            outline: 'none',
          }}
        >
          <option value="fast">Fast</option>
          <option value="thorough">Thorough</option>
          <option value="creative">Creative</option>
        </select>
      </div>

      {/* AI Model */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <label style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
          AI Model
        </label>
        <select
          value={formData.llmModel}
          onChange={(e) => setFormData({ ...formData, llmModel: e.target.value })}
          className="login-input"
          style={{
            height: '42px',
            width: '100%',
            borderRadius: '8px',
            border: '1px solid #e7e7e9',
            backgroundColor: '#ffffff',
            padding: '0 12px',
            fontSize: '14px',
            fontFamily: 'Inter, sans-serif',
            color: '#0f1013',
            outline: 'none',
          }}
        >
          <option value="gpt-4-turbo">GPT-4 Turbo (Recommended)</option>
          <option value="gpt-4">GPT-4</option>
          <option value="gpt-3.5-turbo">GPT-3.5 Turbo</option>
        </select>
      </div>

      {/* Temperature */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <label style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
          Creativity Level: {formData.temperature}
        </label>
        <input
          type="range"
          min="0"
          max="1"
          step="0.1"
          value={formData.temperature}
          onChange={(e) => setFormData({ ...formData, temperature: parseFloat(e.target.value) })}
          style={{ width: '100%', accentColor: '#6172f3' }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466' }}>
          <span>Focused</span>
          <span>Creative</span>
        </div>
      </div>

      {/* Save Button */}
      <button
        onClick={handleSave}
        disabled={updateMutation.isPending}
        className="login-button"
        style={{
          height: '42px',
          borderRadius: '8px',
          border: 'none',
          backgroundColor: 'var(--accent)',
          color: '#ffffff',
          fontSize: '14px',
          fontWeight: 500,
          fontFamily: 'Inter, sans-serif',
          cursor: updateMutation.isPending ? 'not-allowed' : 'pointer',
          opacity: updateMutation.isPending ? 0.6 : 1,
          transition: 'all 0.2s',
          boxShadow: '0px 4px 6px 0px inset rgba(255, 255, 255, 0.18)',
        }}
      >
        {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
      </button>
    </div>
  );
}

// Tools Tab
function ToolsTab({ agent }: { agent: Agent }) {
  const { data: toolsData, isLoading } = useQuery({
    queryKey: ['agent-tools', agent.id],
    queryFn: () => agentToolsApi.getAgentTools(agent.id),
  });

  const queryClient = useQueryClient();

  const toggleToolMutation = useMutation({
    mutationFn: ({ toolName, isEnabled }: { toolName: string; isEnabled: boolean }) =>
      agentToolsApi.toggleTool(agent.id, toolName, isEnabled),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agent-tools', agent.id] });
    },
  });

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 0' }}>
        <div style={{ fontSize: '14px', fontFamily: 'Inter, sans-serif', color: '#636466' }}>
          Loading tools...
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ marginBottom: '8px' }}>
        <div style={{ fontSize: '14px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', marginBottom: '4px' }}>
          Assigned Tools
        </div>
        <div style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466' }}>
          {toolsData?.enabledTools || 0} of {toolsData?.totalTools || 0} tools enabled
        </div>
      </div>

      {toolsData?.tools.map((tool: any) => (
        <label
          key={tool.name}
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '12px',
            padding: '12px',
            borderRadius: '8px',
            border: '1px solid #e7e7e9',
            backgroundColor: tool.isEnabled ? '#f8f9ff' : '#ffffff',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
          onMouseEnter={(e) => {
            if (!tool.isEnabled) e.currentTarget.style.borderColor = '#6172f3';
          }}
          onMouseLeave={(e) => {
            if (!tool.isEnabled) e.currentTarget.style.borderColor = '#e7e7e9';
          }}
        >
          <input
            type="checkbox"
            checked={tool.isEnabled}
            onChange={(e) => toggleToolMutation.mutate({ toolName: tool.name, isEnabled: e.target.checked })}
            className="checkbox-input"
            style={{
              width: '18px',
              height: '18px',
              marginTop: '2px',
              border: '1px solid #e7e7e9',
              borderRadius: '4px',
              cursor: 'pointer',
              accentColor: '#6172f3',
            }}
          />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', marginBottom: '4px' }}>
              {tool.name}
            </div>
            <div style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466', lineHeight: '1.5' }}>
              {tool.description}
            </div>
          </div>
        </label>
      ))}
    </div>
  );
}

// Connections Tab
function ConnectionsTab({ agent, workspaceId }: { agent: Agent; workspaceId: string }) {
  const [isAddingConnection, setIsAddingConnection] = useState(false);
  const [newConnection, setNewConnection] = useState({
    toAgentId: '',
    connectionType: 'collaboration' as 'reports_to' | 'approval' | 'collaboration',
    reason: '',
  });

  const queryClient = useQueryClient();
  const { agents } = useWorkspaceStore();

  const { data: connections = [], isLoading } = useQuery({
    queryKey: ['connections', workspaceId],
    queryFn: () => connectionApi.getWorkspaceConnections(workspaceId),
  });

  const createConnectionMutation = useMutation({
    mutationFn: (data: any) => connectionApi.createConnection(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['connections', workspaceId] });
      setIsAddingConnection(false);
      setNewConnection({ toAgentId: '', connectionType: 'collaboration', reason: '' });
    },
  });

  const deleteConnectionMutation = useMutation({
    mutationFn: (connectionId: string) => connectionApi.deleteConnection(connectionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['connections', workspaceId] });
    },
  });

  const handleDeleteConnection = (connectionId: string, otherAgentName: string) => {
    if (window.confirm(`Delete connection with ${otherAgentName}?`)) {
      deleteConnectionMutation.mutate(connectionId);
    }
  };

  const agentConnections = connections.filter(
    (conn: any) => conn.fromAgent.id === agent.id || conn.toAgent.id === agent.id
  );

  // Get available agents (exclude current agent and already connected agents)
  const availableAgents = agents?.filter((a) => {
    if (a.id === agent.id) return false;
    const isConnected = agentConnections.some(
      (conn: any) => conn.fromAgent.id === a.id || conn.toAgent.id === a.id
    );
    return !isConnected;
  }) || [];

  const handleCreateConnection = () => {
    if (!newConnection.toAgentId) return;

    createConnectionMutation.mutate({
      workspaceId,
      fromAgentId: agent.id,
      toAgentId: newConnection.toAgentId,
      connectionType: newConnection.connectionType,
      reason: newConnection.reason || null,
    });
  };

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 0' }}>
        <div style={{ fontSize: '14px', fontFamily: 'Inter, sans-serif', color: '#636466' }}>
          Loading connections...
        </div>
      </div>
    );
  }

  if (agentConnections.length === 0 && !isAddingConnection) {
    return (
      <div style={{ textAlign: 'center', padding: '32px 16px' }}>
        <Network size={32} color="#e7e7e9" style={{ margin: '0 auto 12px' }} />
        <div style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', marginBottom: '4px' }}>
          No Connections
        </div>
        <div style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#939395', marginBottom: '16px' }}>
          Connect with other agents
        </div>
        <button
          onClick={() => setIsAddingConnection(true)}
          className="login-button"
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
            cursor: 'pointer',
            transition: 'all 0.2s',
            boxShadow: '0px 4px 6px 0px inset rgba(255, 255, 255, 0.18)',
          }}
        >
          + Add
        </button>
      </div>
    );
  }

  const getConnectionColor = (type: string) => {
    switch (type) {
      case 'reports_to': return '#9333EA';
      case 'approval': return '#EAB308';
      case 'collaboration': return '#3B82F6';
      default: return '#6B7280';
    }
  };

  const getConnectionLabel = (type: string) => {
    switch (type) {
      case 'reports_to': return 'Reports To';
      case 'approval': return 'Approval';
      case 'collaboration': return 'Collaborates';
      default: return 'Connection';
    }
  };

  const getConnectionTypeEmoji = (type: string) => {
    switch (type) {
      case 'reports_to': return '👥';
      case 'approval': return '✅';
      case 'collaboration': return '🤝';
      default: return '🔗';
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {/* Minimal Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '10px', borderBottom: '1px solid #e7e7e9' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Network style={{ width: '16px', height: '16px', color: '#636466' }} />
          <span style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
            Connections
          </span>
          <span style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#939395' }}>
            ({agentConnections.length})
          </span>
        </div>
        {!isAddingConnection && availableAgents.length > 0 && (
          <button
            onClick={() => setIsAddingConnection(true)}
            style={{
              padding: '4px 10px',
              fontSize: '12px',
              fontWeight: 500,
              fontFamily: 'Inter, sans-serif',
              borderRadius: '6px',
              border: '1px solid #e7e7e9',
              backgroundColor: '#ffffff',
              color: '#6172f3',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#f8f9ff';
              e.currentTarget.style.borderColor = '#6172f3';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#ffffff';
              e.currentTarget.style.borderColor = '#e7e7e9';
            }}
          >
            + Add
          </button>
        )}
      </div>

      {/* Add Connection Form - Minimal */}
      {isAddingConnection && (
        <div
          style={{
            padding: '12px',
            borderRadius: '6px',
            border: '1px solid #e7e7e9',
            backgroundColor: '#fafafa',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', marginBottom: '12px' }}>
            New Connection
          </div>

          {/* Select Agent */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
            <label style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466' }}>
              Connect To
            </label>
            <select
              value={newConnection.toAgentId}
              onChange={(e) => setNewConnection({ ...newConnection, toAgentId: e.target.value })}
              className="login-input"
              style={{
                height: '36px',
                width: '100%',
                borderRadius: '6px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff',
                padding: '0 10px',
                fontSize: '13px',
                fontFamily: 'Inter, sans-serif',
                color: '#0f1013',
                outline: 'none',
              }}
            >
              <option value="">Select agent...</option>
              {availableAgents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          {/* Connection Type */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
            <label style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466' }}>
              Type
            </label>
            <select
              value={newConnection.connectionType}
              onChange={(e) => setNewConnection({ ...newConnection, connectionType: e.target.value as any })}
              className="login-input"
              style={{
                height: '36px',
                width: '100%',
                borderRadius: '6px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff',
                padding: '0 10px',
                fontSize: '13px',
                fontFamily: 'Inter, sans-serif',
                color: '#0f1013',
                outline: 'none',
              }}
            >
              <option value="collaboration">🤝 Collaboration</option>
              <option value="reports_to">👥 Reports To</option>
              <option value="approval">✅ Approval</option>
            </select>
          </div>

          {/* Reason */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
            <label style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466' }}>
              Note (Optional)
            </label>
            <textarea
              value={newConnection.reason}
              onChange={(e) => setNewConnection({ ...newConnection, reason: e.target.value })}
              placeholder="Add a note..."
              className="login-input"
              style={{
                minHeight: '60px',
                width: '100%',
                borderRadius: '6px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff',
                padding: '8px 10px',
                fontSize: '12px',
                fontFamily: 'Inter, sans-serif',
                color: '#0f1013',
                outline: 'none',
                resize: 'vertical',
              }}
            />
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: '6px', marginTop: '12px' }}>
            <button
              onClick={handleCreateConnection}
              disabled={!newConnection.toAgentId || createConnectionMutation.isPending}
              className="login-button"
              style={{
                flex: 1,
                height: '32px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: 'var(--accent)',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                cursor: !newConnection.toAgentId || createConnectionMutation.isPending ? 'not-allowed' : 'pointer',
                opacity: !newConnection.toAgentId || createConnectionMutation.isPending ? 0.5 : 1,
                transition: 'all 0.2s',
              }}
            >
              {createConnectionMutation.isPending ? 'Adding...' : 'Add'}
            </button>
            <button
              onClick={() => {
                setIsAddingConnection(false);
                setNewConnection({ toAgentId: '', connectionType: 'collaboration', reason: '' });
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
                transition: 'all 0.2s',
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {agentConnections.map((conn: any) => {
        const isOutgoing = conn.fromAgent.id === agent.id;
        const otherAgent = isOutgoing ? conn.toAgent : conn.fromAgent;
        const borderColor = getConnectionColor(conn.connectionType);

        return (
          <div
            key={conn.id}
            style={{
              padding: '10px',
              borderRadius: '6px',
              border: '1px solid #e7e7e9',
              borderLeft: `3px solid ${borderColor}`,
              backgroundColor: '#fafafa',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
              <div style={{ flex: 1 }}>
                {/* Agent Names */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
                    {conn.fromAgent.name}
                  </span>
                  <span style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#939395' }}>
                    →
                  </span>
                  <span style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
                    {conn.toAgent.name}
                  </span>
                </div>

                {/* Connection Type Badge */}
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontSize: '11px',
                    fontWeight: 600,
                    fontFamily: 'Inter, sans-serif',
                    backgroundColor: `${borderColor}15`,
                    color: borderColor,
                  }}
                >
                  {getConnectionTypeEmoji(conn.connectionType)} {getConnectionLabel(conn.connectionType)}
                </span>

                {/* Reason */}
                {conn.reason && (
                  <div style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#939395', marginTop: '6px', fontStyle: 'italic' }}>
                    {conn.reason}
                  </div>
                )}
              </div>

              {/* Delete Button */}
              <button
                onClick={() => handleDeleteConnection(conn.id, otherAgent.name)}
                disabled={deleteConnectionMutation.isPending}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '24px',
                  height: '24px',
                  borderRadius: '4px',
                  border: 'none',
                  backgroundColor: 'transparent',
                  color: '#dc2626',
                  cursor: deleteConnectionMutation.isPending ? 'not-allowed' : 'pointer',
                  transition: 'all 0.2s',
                  opacity: deleteConnectionMutation.isPending ? 0.5 : 1,
                  flexShrink: 0,
                }}
                onMouseEnter={(e) => {
                  if (!deleteConnectionMutation.isPending) {
                    e.currentTarget.style.backgroundColor = '#fee2e2';
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }}
              >
                <X style={{ width: '14px', height: '14px' }} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Deliverables Tab
function DeliverablesTab({ agent }: { agent: Agent }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ marginBottom: '16px' }}>
        <div style={{ fontSize: '14px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', marginBottom: '4px' }}>
          Agent Deliverables
        </div>
        <div style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466' }}>
          Deliverables generated by this agent across all tasks.
        </div>
      </div>

      <DeliverablesGallery agentId={agent.id} />
    </div>
  );
}
