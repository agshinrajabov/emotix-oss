'use client';

import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, User, Palette, Brain, Wrench, UserCircle } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { agentToolsApi } from '@/lib/api/agentTools';

interface CharacterCustomizerProps {
  onComplete: (data: AgentCustomizationData) => void;
  onCancel: () => void;
  existingAgents?: any[];
}

export interface AgentCustomizationData {
  // Step 1: Basic Info
  name: string;
  role: string;
  seniorityLevel: string;
  
  // Step 2: Appearance (✅ SIMPLIFIED)
  color: string; // Card background color
  profilePicture?: string | null; // Base64 or URL
  
  // ⚠️ DEPRECATED: Keep for backward compatibility
  avatarConfig?: {
    baseType: string;
    skinTone: string;
    hairStyle: string;
    hairColor: string;
    outfit: string;
    accessories: string[];
  };
  
  // Step 3: Position
  position: {
    x: number;
    y: number;
    rotation: number;
  };
  
  // Step 4: Behavior
  personalityTraits: {
    communicationStyle: string;
    decisionMaking: string;
    workStyle: string;
  };
  reportsTo: string | null;
  llmModel: string;
  temperature: number;
  
  // Step 4: Tools
  selectedTools?: {
    [toolName: string]: boolean;
  };
}

export function CharacterCustomizer({ onComplete, onCancel, existingAgents = [] }: CharacterCustomizerProps) {
  const [step, setStep] = useState(1);
  const [data, setData] = useState<AgentCustomizationData>({
    name: '',
    role: 'ux_researcher',
    seniorityLevel: 'mid',
    // ✅ NEW: Simplified appearance
    color: '#6172F3', // Default blue
    profilePicture: null,
    // ⚠️ Keep for backward compatibility
    avatarConfig: {
      baseType: 'human',
      skinTone: '#FFDBAC',
      hairStyle: 'short',
      hairColor: '#8B4513',
      outfit: 'casual',
      accessories: [],
    },
    position: {
      x: 400,
      y: 300,
      rotation: 0,
    },
    personalityTraits: {
      communicationStyle: 'friendly',
      decisionMaking: 'data-driven',
      workStyle: 'thorough',
    },
    reportsTo: null,
    llmModel: 'gpt-4o', // Default model (backend will override based on task)
    temperature: 0.7,
    selectedTools: {},
  });

  const updateData = (updates: Partial<AgentCustomizationData>) => {
    setData((prev) => ({ ...prev, ...updates }));
  };

  const handleNext = () => {
    if (step < 4) setStep(step + 1);
    else onComplete(data);
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
    else onCancel();
  };

  const renderStep = () => {
    switch (step) {
      case 1:
        return <Step1BasicInfo data={data} updateData={updateData} />;
      case 2:
        return <Step2Appearance data={data} updateData={updateData} />;
      case 3:
        return <Step3Behavior data={data} updateData={updateData} existingAgents={existingAgents} />;
      case 4:
        return <Step4Tools data={data} updateData={updateData} />;
      default:
        return null;
    }
  };

  const steps = [
    { number: 1, title: 'Basic Info', icon: User },
    { number: 2, title: 'Appearance', icon: Palette },
    { number: 3, title: 'Behavior', icon: Brain },
    { number: 4, title: 'Tools', icon: Wrench },
  ];

  return (
    <div style={{ width: '100%', maxWidth: '768px', margin: '0 auto' }}>
      {/* Progress Indicator */}
      <div style={{ marginBottom: '32px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {steps.map((s, index) => {
            const Icon = s.icon;
            const isActive = step === s.number;
            const isCompleted = step > s.number;
            
            return (
              <div key={s.number} style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <div
                    style={{
                      width: '48px',
                      height: '48px',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: `2px solid ${isActive || isCompleted ? '#6172f3' : '#e7e7e9'}`,
                      backgroundColor: isActive || isCompleted ? '#6172f3' : '#ffffff',
                      color: isActive || isCompleted ? '#ffffff' : '#939395',
                      transition: 'all 0.3s',
                    }}
                  >
                    {isCompleted ? <Check size={24} /> : <Icon size={24} />}
                  </div>
                  <span
                    style={{
                      fontSize: '12px',
                      marginTop: '8px',
                      fontFamily: 'Inter, sans-serif',
                      fontWeight: isActive ? 600 : 400,
                      color: isActive ? '#0f1013' : '#636466',
                    }}
                  >
                    {s.title}
                  </span>
                </div>
                {index < steps.length - 1 && (
                  <div
                    style={{
                      flex: 1,
                      height: '2px',
                      margin: '0 8px',
                      backgroundColor: isCompleted ? '#6172f3' : '#e7e7e9',
                      transition: 'all 0.3s',
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Step Content */}
      <div
        style={{
          borderRadius: '16px',
          border: '1px solid #e7e7e9',
          backgroundColor: '#ffffff',
          boxShadow: '0px 1px 2px rgba(0, 0, 0, 0.05)',
        }}
      >
        <div style={{ padding: '24px' }}>
          {renderStep()}
        </div>
      </div>

      {/* Navigation */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '24px' }}>
        <button
          onClick={handleBack}
          className="login-button"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            whiteSpace: 'nowrap',
            borderRadius: '8px',
            fontSize: '14px',
            fontFamily: 'Inter, sans-serif',
            fontWeight: 500,
            height: '42px',
            padding: '0 16px',
            border: '1px solid #e7e7e9',
            backgroundColor: '#ffffff',
            color: '#0f1013',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
        >
          <ArrowLeft size={16} style={{ marginRight: '8px' }} />
          {step === 1 ? 'Cancel' : 'Back'}
        </button>
        <button
          onClick={handleNext}
          className="login-button"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            whiteSpace: 'nowrap',
            borderRadius: '8px',
            fontSize: '14px',
            fontFamily: 'Inter, sans-serif',
            fontWeight: 500,
            height: '42px',
            padding: '0 16px',
            border: 'none',
            backgroundColor: 'var(--accent)',
            color: '#ffffff',
            cursor: 'pointer',
            transition: 'all 0.2s',
            boxShadow: '0px 4px 6px 0px inset rgba(255, 255, 255, 0.18)',
          }}
        >
          {step === 4 ? (
            <>
              <Check size={16} style={{ marginRight: '8px' }} />
              Create Agent
            </>
          ) : (
            <>
              Next
              <ArrowRight size={16} style={{ marginLeft: '8px' }} />
            </>
          )}
        </button>
      </div>
    </div>
  );
}

// Step 1: Basic Info
function Step1BasicInfo({ data, updateData }: any) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px', fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
          Basic Information
        </h3>
        <p style={{ fontSize: '14px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
          Define your agent's role and identity
        </p>
      </div>

      <div style={{ height: '1px', backgroundColor: '#e7e7e9', width: '100%' }} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label htmlFor="name" style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
            Agent Name *
          </label>
          <input
            id="name"
            type="text"
            placeholder="e.g., Sarah Chen"
            value={data.name}
            onChange={(e) => updateData({ name: e.target.value })}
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

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label htmlFor="role" style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
            Role *
          </label>
          <select
            id="role"
            value={data.role}
            onChange={(e) => updateData({ role: e.target.value })}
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

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label htmlFor="seniority" style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
            Seniority Level *
          </label>
          <select
            id="seniority"
            value={data.seniorityLevel}
            onChange={(e) => updateData({ seniorityLevel: e.target.value })}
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
          <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
            Senior and Lead agents can approve decisions from junior agents
          </p>
        </div>
      </div>
    </div>
  );
}

// Step 2: Appearance
function Step2Appearance({ data, updateData }: any) {
  // ✅ SIMPLIFIED: Predefined color palette
  const colorPalette = [
    '#6172F3', // Blue
    '#10B981', // Green
    '#F59E0B', // Orange
    '#EF4444', // Red
    '#8B5CF6', // Purple
    '#06B6D4', // Cyan
    '#EC4899', // Pink
    '#84CC16', // Lime
    '#F97316', // Orange
    '#14B8A6', // Teal
    '#A855F7', // Purple
    '#F43F5E', // Rose
  ];

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Convert to base64
      const reader = new FileReader();
      reader.onloadend = () => {
        updateData({ profilePicture: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };

  const removeProfilePicture = () => {
    updateData({ profilePicture: null });
  };
  
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px', fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
          Customize Appearance
        </h3>
        <p style={{ fontSize: '14px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
          Choose a color and optionally upload a profile picture
        </p>
      </div>

      <div style={{ height: '1px', backgroundColor: '#e7e7e9', width: '100%' }} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {/* Avatar Preview */}
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <div
            style={{
              width: '120px',
              height: '120px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '40px',
              fontWeight: 700,
              fontFamily: 'Inter, sans-serif',
              color: '#ffffff',
              backgroundColor: data.color || '#6172F3',
              backgroundImage: data.profilePicture ? `url(${data.profilePicture})` : 'none',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              border: '4px solid #ffffff',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            {!data.profilePicture && (
              data.name ? (
                data.name.substring(0, 2).toUpperCase()
              ) : (
                <UserCircle size={60} strokeWidth={1.5} />
              )
            )}
          </div>
        </div>

        {/* Profile Picture Upload */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <label style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
            Profile Picture (Optional)
          </label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <label
              htmlFor="profilePictureUpload"
              className="login-button"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: '40px',
                padding: '0 16px',
                borderRadius: '8px',
                border: '1px solid #6172f3',
                backgroundColor: '#ffffff',
                color: '#6172f3',
                fontSize: '14px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                cursor: 'pointer',
                transition: '0.2s',
              }}
            >
              Choose Image
            </label>
            <input
              id="profilePictureUpload"
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              style={{ display: 'none' }}
            />
            {data.profilePicture && (
              <button
                onClick={removeProfilePicture}
                style={{
                  height: '40px',
                  padding: '0 16px',
                  borderRadius: '8px',
                  border: '1px solid #e7e7e9',
                  backgroundColor: '#ffffff',
                  color: '#636466',
                  fontSize: '14px',
                  fontWeight: 500,
                  fontFamily: 'Inter, sans-serif',
                  cursor: 'pointer',
                  transition: '0.2s',
                }}
              >
                Remove
              </button>
            )}
          </div>
          <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
            Upload a profile picture for your agent (JPG, PNG, GIF, max 5MB)
          </p>
        </div>

        {/* Color Picker */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <label style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
            Card Color
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '12px' }}>
            {colorPalette.map((color) => (
              <button
                key={color}
                style={{
                  width: '100%',
                  height: '56px',
                  borderRadius: '12px',
                  border: `3px solid ${data.color === color ? '#0f1013' : '#e7e7e9'}`,
                  backgroundColor: color,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  position: 'relative',
                }}
                onClick={() => updateData({ color })}
              >
                {data.color === color && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '50%',
                      left: '50%',
                      transform: 'translate(-50%, -50%)',
                      width: '20px',
                      height: '20px',
                      borderRadius: '50%',
                      backgroundColor: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <div
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        backgroundColor: color,
                      }}
                    />
                  </div>
                )}
              </button>
            ))}
          </div>
          <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
            This color will be used for the agent's card in the workspace
          </p>
        </div>
      </div>
    </div>
  );
}

// Step 3: Behavior
function Step3Behavior({ data, updateData, existingAgents }: any) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px', fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
          Define Behavior
        </h3>
        <p style={{ fontSize: '14px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
          Configure how your agent works and communicates
        </p>
      </div>

      <div style={{ height: '1px', backgroundColor: '#e7e7e9', width: '100%' }} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label htmlFor="communicationStyle" style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
            Communication Style
          </label>
          <select
            id="communicationStyle"
            value={data.personalityTraits.communicationStyle}
            onChange={(e) =>
              updateData({
                personalityTraits: {
                  ...data.personalityTraits,
                  communicationStyle: e.target.value,
                },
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

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label htmlFor="decisionMaking" style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
            Decision Making
          </label>
          <select
            id="decisionMaking"
            value={data.personalityTraits.decisionMaking}
            onChange={(e) =>
              updateData({
                personalityTraits: {
                  ...data.personalityTraits,
                  decisionMaking: e.target.value,
                },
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

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label htmlFor="workStyle" style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
            Work Style
          </label>
          <select
            id="workStyle"
            value={data.personalityTraits.workStyle}
            onChange={(e) =>
              updateData({
                personalityTraits: {
                  ...data.personalityTraits,
                  workStyle: e.target.value,
                },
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

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label htmlFor="reportsTo" style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
            Reports To
          </label>
          <select
            id="reportsTo"
            value={data.reportsTo || ''}
            onChange={(e) => updateData({ reportsTo: e.target.value || null })}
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
            <option value="">None (Independent)</option>
            {existingAgents?.map((agent: any) => (
              <option key={agent.id} value={agent.id}>
                {agent.name} ({agent.role})
              </option>
            ))}
          </select>
          <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
            Junior agents can request approval from their supervisor
          </p>
        </div>

        {/* AI Model selection removed - handled automatically by backend based on task complexity */}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label htmlFor="temperature" style={{ fontSize: '14px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
            Creativity Level: {data.temperature}
          </label>
          <input
            id="temperature"
            type="range"
            min="0"
            max="1"
            step="0.1"
            value={data.temperature}
            onChange={(e) => updateData({ temperature: parseFloat(e.target.value) })}
            style={{
              width: '100%',
              accentColor: '#6172f3',
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466' }}>
            <span>Focused</span>
            <span>Creative</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// Step 4: Tools
function Step4Tools({ data, updateData }: any) {
  const { data: availableTools, isLoading } = useQuery({
    queryKey: ['available-tools'],
    queryFn: agentToolsApi.getAvailableTools,
  });

  const handleToolToggle = (toolName: string) => {
    const currentTools = data.selectedTools || {};
    updateData({
      selectedTools: {
        ...currentTools,
        [toolName]: !currentTools[toolName],
      },
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px', fontFamily: 'Inter, sans-serif', color: '#0f1013' }}>
          Select Tools
        </h3>
        <p style={{ fontSize: '14px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
          Choose which tools this agent can use
        </p>
      </div>

      <div style={{ height: '1px', backgroundColor: '#e7e7e9', width: '100%' }} />

      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 0' }}>
          <div style={{ fontSize: '14px', fontFamily: 'Inter, sans-serif', color: '#636466' }}>
            Loading tools...
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
          {availableTools?.tools?.map((tool: any) => (
            <label
              key={tool.name}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '12px',
                padding: '16px',
                borderRadius: '8px',
                border: '1px solid #e7e7e9',
                backgroundColor: '#ffffff',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#6172f3';
                e.currentTarget.style.backgroundColor = '#f8f9ff';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = '#e7e7e9';
                e.currentTarget.style.backgroundColor = '#ffffff';
              }}
            >
              <input
                type="checkbox"
                checked={data.selectedTools?.[tool.name] || false}
                onChange={() => handleToolToggle(tool.name)}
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
      )}
    </div>
  );
}
