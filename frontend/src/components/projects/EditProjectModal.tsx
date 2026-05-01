'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { projectApi } from '@/lib/api/projects';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { 
  ChevronRight, 
  ChevronLeft, 
  Target, 
  Users, 
  Code, 
  TrendingUp,
  Clock,
  Briefcase,
  Brain,
  Check
} from 'lucide-react';

interface EditProjectModalProps {
  project: any; // Project data to edit
  isOpen: boolean;
  onClose: () => void;
}

interface EnhancedProjectForm {
  // Step 1: Basics (Required)
  name: string;
  description: string;
  projectType: string;
  industry: string;
  websiteUrl: string; // For web apps/websites
  appName: string; // For mobile apps
  deadline: string;
  
  // Step 2: Goals & Audience (Optional)
  primaryGoal: string;
  secondaryGoals: string;
  targetDemographics: string;
  userPersonas: string;
  successMetrics: string;
  
  // Step 3: Technical & Competitors (Optional)
  platform: string;
  techStack: string;
  competitors: string;
  differentiators: string;
  
  // Step 4: Requirements & Context (Optional)
  budget: string;
  timeline: string;
  teamSize: string;
  mustHaveFeatures: string;
  stage: string;
  aiContext: string;
}

const PROJECT_TYPES = [
  { value: 'web_app', label: 'Web Application', icon: Code },
  { value: 'mobile_app', label: 'Mobile App', icon: Code },
  { value: 'website', label: 'Website', icon: Code },
  { value: 'design_system', label: 'Design System', icon: Briefcase },
  { value: 'research', label: 'Research Project', icon: Brain },
  { value: 'other', label: 'Other', icon: Target },
];

const INDUSTRIES = [
  'Fintech & Banking',
  'Healthcare & Medical',
  'E-commerce & Retail',
  'SaaS & B2B Software',
  'Education & EdTech',
  'Entertainment & Media',
  'Real Estate & PropTech',
  'Travel & Hospitality',
  'Social Media & Community',
  'Food & Beverage',
  'Transportation & Logistics',
  'Fashion & Beauty',
  'Sports & Fitness',
  'Gaming & Esports',
  'Productivity & Tools',
  'Marketing & AdTech',
  'HR & Recruitment',
  'Legal & LegalTech',
  'Agriculture & AgriTech',
  'Energy & CleanTech',
  'Manufacturing & IoT',
  'Telecommunications',
  'Insurance & InsurTech',
  'Government & Public Sector',
  'Non-Profit & Social Impact',
  'Cryptocurrency & Blockchain',
  'AI & Machine Learning',
  'Cybersecurity',
  'DevTools & Developer Tools',
  'Other'
];

const PROJECT_STAGES = [
  { value: 'discovery', label: 'Discovery' },
  { value: 'research', label: 'Research' },
  { value: 'design', label: 'Design' },
  { value: 'development', label: 'Development' },
  { value: 'testing', label: 'Testing' },
  { value: 'launch', label: 'Launch' },
];

export function EditProjectModal({ project, isOpen, onClose }: EditProjectModalProps) {
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [step, setStep] = useState(1);
  const totalSteps = 4;
  
  // Parse existing enhancedContext from project
  const existingContext = project?.enhancedContext || {};
  
  const [selectedDemographics, setSelectedDemographics] = useState<{
    ageRange: string[];
    gender: string[];
    location: string[];
    occupation: string[];
  }>({
    ageRange: [],
    gender: [],
    location: [],
    occupation: [],
  });

  const { register, handleSubmit, watch, reset, setValue, formState: { errors } } = useForm<EnhancedProjectForm>({
    defaultValues: {
      // Pre-populate with existing project data
      name: project?.name || '',
      description: project?.description || '',
      // ✅ FIX: Check project.projectType first (direct field), then enhancedContext, then default
      projectType: project?.projectType || existingContext.projectType || 'web_app',
      industry: existingContext.industry || 'SaaS & B2B Software',
      stage: existingContext.stage || 'discovery',
      websiteUrl: existingContext.websiteUrl || '',
      appName: existingContext.appName || '',
      deadline: project?.deadline ? new Date(project.deadline).toISOString().split('T')[0] : '',
      primaryGoal: existingContext.primaryGoal || '',
      secondaryGoals: existingContext.secondaryGoals || '',
      targetDemographics: existingContext.targetDemographics || '',
      userPersonas: existingContext.userPersonas || '',
      successMetrics: existingContext.successMetrics || '',
      platform: existingContext.platform || '',
      techStack: existingContext.techStack || '',
      competitors: existingContext.competitors || '',
      differentiators: existingContext.differentiators || '',
      budget: existingContext.budget || '',
      timeline: existingContext.timeline || '',
      teamSize: existingContext.teamSize || '',
      mustHaveFeatures: existingContext.mustHaveFeatures || '',
      aiContext: existingContext.aiContext || '',
    },
  });

  const selectedProjectType = watch('projectType');

  // Handle demographic selection
  const handleDemographicChange = (category: 'ageRange' | 'gender' | 'location' | 'occupation', value: string) => {
    setSelectedDemographics(prev => {
      const current = prev[category];
      const updated = current.includes(value)
        ? current.filter(v => v !== value)
        : [...current, value];
      
      const newDemographics = { ...prev, [category]: updated };
      
      // Format and set in form
      const demographicsText = [
        newDemographics.ageRange.length > 0 ? `Age: ${newDemographics.ageRange.join(', ')}` : '',
        newDemographics.gender.length > 0 ? `Gender: ${newDemographics.gender.join(', ')}` : '',
        newDemographics.location.length > 0 ? `Location: ${newDemographics.location.join(', ')}` : '',
        newDemographics.occupation.length > 0 ? `Occupation: ${newDemographics.occupation.join(', ')}` : '',
      ].filter(Boolean).join(' | ');
      
      setValue('targetDemographics', demographicsText);
      
      return newDemographics;
    });
  };

  const updateProjectMutation = useMutation({
    mutationFn: (data: EnhancedProjectForm) => {
      // Transform form data to API format
      const projectData = {
        name: data.name,
        description: data.description,
        deadline: data.deadline || undefined,
        // Store all enhanced context as JSONB
        enhancedContext: {
          projectType: data.projectType,
          industry: data.industry,
          stage: data.stage,
          websiteUrl: data.websiteUrl || undefined,
          appName: data.appName || undefined,
          primaryGoal: data.primaryGoal || undefined,
          secondaryGoals: data.secondaryGoals || undefined,
          targetDemographics: data.targetDemographics || undefined,
          userPersonas: data.userPersonas || undefined,
          successMetrics: data.successMetrics || undefined,
          platform: data.platform || undefined,
          techStack: data.techStack || undefined,
          competitors: data.competitors || undefined,
          differentiators: data.differentiators || undefined,
          budget: data.budget || undefined,
          timeline: data.timeline || undefined,
          teamSize: data.teamSize || undefined,
          mustHaveFeatures: data.mustHaveFeatures || undefined,
          aiContext: data.aiContext || undefined,
        },
      };
      
      return projectApi.update(project.id, projectData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      reset();
      setStep(1);
      onClose();
    },
    onError: (err: any) => {
      setError(err.response?.data?.error || 'Failed to update project');
    },
  });

  const onSubmit = (data: EnhancedProjectForm) => {
    setError('');
    updateProjectMutation.mutate(data);
  };

  const nextStep = () => {
    if (step < totalSteps) setStep(step + 1);
  };

  const prevStep = () => {
    if (step > 1) setStep(step - 1);
  };

  const handleClose = () => {
    reset();
    setStep(1);
    setError('');
    setSelectedDemographics({
      ageRange: [],
      gender: [],
      location: [],
      occupation: [],
    });
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent style={{ maxWidth: '680px', padding: '0', borderRadius: '12px', height: '85vh', maxHeight: '85vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          {/* Header with Steps */}
          <div style={{ padding: '24px 24px 20px', borderBottom: '1px solid #e7e7e9' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', marginBottom: '16px' }}>
              Edit Project Details
            </h2>
            
            {/* Step Indicator */}
            <div style={{ display: 'flex', gap: '8px' }}>
              {[1, 2, 3, 4].map((s) => (
                <div
                  key={s}
                  style={{
                    flex: 1,
                    height: '4px',
                    borderRadius: '2px',
                    backgroundColor: s <= step ? '#6172f3' : '#e7e7e9',
                    transition: 'background-color 0.3s',
                  }}
                />
              ))}
            </div>
            
            <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466', marginTop: '12px', marginBottom: 0 }}>
              {step === 1 && 'Step 1: Basic Information (Required)'}
              {step === 2 && 'Step 2: Goals & Target Audience (Optional)'}
              {step === 3 && 'Step 3: Technical & Competitors (Optional)'}
              {step === 4 && 'Step 4: Requirements & AI Context (Optional)'}
            </p>
          </div>

          {/* Error Message */}
          {error && (
            <div style={{ margin: '16px 24px 0', padding: '12px', borderRadius: '6px', backgroundColor: '#fee2e2', border: '1px solid #fecaca' }}>
              <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#dc2626', margin: 0 }}>
                {error}
              </p>
            </div>
          )}

          {/* Scrollable Content */}
          <div style={{ 
            flex: 1, 
            overflowY: 'auto', 
            padding: '24px',
            minHeight: 0 // Important for flex scrolling
          }}>
            {/* STEP 1: Basics */}
            {step === 1 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* Project Name */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    Project Name *
                  </label>
                  <Input
                    placeholder="e.g., AI-Powered Task Manager"
                    {...register('name', { required: 'Project name is required' })}
                    style={{ height: '40px', fontSize: '13px' }}
                    className="login-input"
                  />
                  {errors.name && (
                    <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#dc2626', marginTop: '6px' }}>
                      {errors.name.message}
                    </p>
                  )}
                </div>

                {/* Description */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    Description
                  </label>
                  <Textarea
                    placeholder="Describe what this project is about, its purpose, and key features..."
                    rows={4}
                    {...register('description')}
                    style={{ fontSize: '13px', lineHeight: '1.5' }}
                    className="login-input"
                  />
                  <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#9ca3af', marginTop: '6px' }}>
                    A clear description helps AI generate better tasks
                  </p>
                </div>

                {/* Project Type */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '12px' }}>
                    Project Type *
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                    {PROJECT_TYPES.map((type) => {
                      const Icon = type.icon;
                      const isSelected = watch('projectType') === type.value;
                      return (
                        <label
                          key={type.value}
                          style={{
                            padding: '12px',
                            border: `2px solid ${isSelected ? '#6172f3' : '#e7e7e9'}`,
                            borderRadius: '8px',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            backgroundColor: isSelected ? '#f8f9ff' : '#ffffff',
                            textAlign: 'center',
                          }}
                        >
                          <input
                            type="radio"
                            value={type.value}
                            {...register('projectType')}
                            style={{ display: 'none' }}
                          />
                          <Icon size={20} color={isSelected ? '#6172f3' : '#636466'} style={{ margin: '0 auto 6px' }} />
                          <p style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: isSelected ? '#6172f3' : '#0f1013', margin: 0 }}>
                            {type.label}
                          </p>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Industry */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    Industry *
                  </label>
                  <select
                    {...register('industry')}
                    style={{
                      width: '100%',
                      height: '40px',
                      padding: '0 12px',
                      border: '1px solid #e7e7e9',
                      borderRadius: '6px',
                      fontSize: '13px',
                      fontFamily: 'Inter, sans-serif',
                      backgroundColor: '#ffffff',
                      cursor: 'pointer',
                    }}
                    className="login-input"
                  >
                    {INDUSTRIES.map((ind) => (
                      <option key={ind} value={ind}>{ind}</option>
                    ))}
                  </select>
                </div>

                {/* Dynamic Field: Website URL or App Name */}
                {(selectedProjectType === 'web_app' || selectedProjectType === 'website') && (
                  <div>
                    <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                      Website URL (Optional)
                    </label>
                    <Input
                      placeholder="e.g., https://example.com or example.com"
                      {...register('websiteUrl')}
                      style={{ height: '40px', fontSize: '13px' }}
                      className="login-input"
                    />
                    <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#9ca3af', marginTop: '6px' }}>
                      Provide your website URL if it exists
                    </p>
                  </div>
                )}

                {selectedProjectType === 'mobile_app' && (
                  <div>
                    <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                      App Name (Optional)
                    </label>
                    <Input
                      placeholder="e.g., MyAwesomeApp"
                      {...register('appName')}
                      style={{ height: '40px', fontSize: '13px' }}
                      className="login-input"
                    />
                    <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#9ca3af', marginTop: '6px' }}>
                      Provide your app name on App Store / Play Store if it exists
                    </p>
                  </div>
                )}

                {/* Deadline */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    Deadline (Optional)
                  </label>
                  <Input
                    type="datetime-local"
                    {...register('deadline')}
                    style={{ height: '40px', fontSize: '13px' }}
                    className="login-input"
                  />
                </div>
              </div>
            )}

            {/* STEP 2: Goals & Audience */}
            {step === 2 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ padding: '12px', backgroundColor: '#f8f9ff', borderRadius: '8px', border: '1px solid #e0e7ff' }}>
                  <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#6172f3', margin: 0 }}>
                    💡 <strong>Why provide this?</strong> These details help AI generate more relevant tasks and background agents provide better insights.
                  </p>
                </div>

                {/* Primary Goal */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    <Target size={16} style={{ display: 'inline', marginRight: '6px' }} />
                    Primary Goal
                  </label>
                  <Input
                    placeholder="e.g., Increase user engagement by 30%"
                    {...register('primaryGoal')}
                    style={{ height: '40px', fontSize: '13px' }}
                    className="login-input"
                  />
                </div>

                {/* Secondary Goals */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    Secondary Goals
                  </label>
                  <Textarea
                    placeholder="Enter each goal on a new line&#10;e.g.,&#10;Improve onboarding flow&#10;Reduce churn rate&#10;Launch MVP in 3 months"
                    rows={3}
                    {...register('secondaryGoals')}
                    style={{ fontSize: '13px', lineHeight: '1.5' }}
                    className="login-input"
                  />
                </div>

                {/* Target Demographics - Interactive Multi-Select */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '12px' }}>
                    <Users size={16} style={{ display: 'inline', marginRight: '6px' }} />
                    Target Demographics
                  </label>
                  
                  {/* Age Range */}
                  <div style={{ marginBottom: '12px' }}>
                    <p style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', marginBottom: '8px' }}>
                      Age Range
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {['18-24', '25-34', '35-44', '45-54', '55-64', '65+'].map((age) => (
                        <label
                          key={age}
                          style={{
                            padding: '8px 14px',
                            border: '1px solid #e7e7e9',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '12px',
                            fontFamily: 'Inter, sans-serif',
                            backgroundColor: '#ffffff',
                            transition: 'all 0.2s',
                          }}
                          className="demographic-tag"
                        >
                          <input
                            type="checkbox"
                            value={age}
                            checked={selectedDemographics.ageRange.includes(age)}
                            onChange={() => handleDemographicChange('ageRange', age)}
                            style={{ marginRight: '6px' }}
                          />
                          {age}
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Gender */}
                  <div style={{ marginBottom: '12px' }}>
                    <p style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', marginBottom: '8px' }}>
                      Gender
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {['Male', 'Female', 'Non-binary', 'All'].map((gender) => (
                        <label
                          key={gender}
                          style={{
                            padding: '8px 14px',
                            border: '1px solid #e7e7e9',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '12px',
                            fontFamily: 'Inter, sans-serif',
                            backgroundColor: '#ffffff',
                            transition: 'all 0.2s',
                          }}
                          className="demographic-tag"
                        >
                          <input
                            type="checkbox"
                            value={gender}
                            checked={selectedDemographics.gender.includes(gender)}
                            onChange={() => handleDemographicChange('gender', gender)}
                            style={{ marginRight: '6px' }}
                          />
                          {gender}
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Location */}
                  <div style={{ marginBottom: '12px' }}>
                    <p style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', marginBottom: '8px' }}>
                      Location
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {['Urban', 'Suburban', 'Rural', 'Global'].map((location) => (
                        <label
                          key={location}
                          style={{
                            padding: '8px 14px',
                            border: '1px solid #e7e7e9',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '12px',
                            fontFamily: 'Inter, sans-serif',
                            backgroundColor: '#ffffff',
                            transition: 'all 0.2s',
                          }}
                          className="demographic-tag"
                        >
                          <input
                            type="checkbox"
                            value={location}
                            checked={selectedDemographics.location.includes(location)}
                            onChange={() => handleDemographicChange('location', location)}
                            style={{ marginRight: '6px' }}
                          />
                          {location}
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Occupation */}
                  <div>
                    <p style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#636466', marginBottom: '8px' }}>
                      Occupation
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {['Students', 'Professionals', 'Entrepreneurs', 'Freelancers', 'Retirees', 'Homemakers'].map((occupation) => (
                        <label
                          key={occupation}
                          style={{
                            padding: '8px 14px',
                            border: '1px solid #e7e7e9',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '12px',
                            fontFamily: 'Inter, sans-serif',
                            backgroundColor: '#ffffff',
                            transition: 'all 0.2s',
                          }}
                          className="demographic-tag"
                        >
                          <input
                            type="checkbox"
                            value={occupation}
                            checked={selectedDemographics.occupation.includes(occupation)}
                            onChange={() => handleDemographicChange('occupation', occupation)}
                            style={{ marginRight: '6px' }}
                          />
                          {occupation}
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Hidden input to store selected demographics */}
                  <input
                    type="hidden"
                    {...register('targetDemographics')}
                  />
                </div>
              </div>
            )}

            {/* STEP 3: Technical & Competitors */}
            {step === 3 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* Platform */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    <Code size={16} style={{ display: 'inline', marginRight: '6px' }} />
                    Platform
                  </label>
                  <Input
                    placeholder="e.g., Web, iOS, Android"
                    {...register('platform')}
                    style={{ height: '40px', fontSize: '13px' }}
                    className="login-input"
                  />
                </div>

                {/* Tech Stack */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    Tech Stack
                  </label>
                  <Input
                    placeholder="e.g., React, Node.js, PostgreSQL, AWS"
                    {...register('techStack')}
                    style={{ height: '40px', fontSize: '13px' }}
                    className="login-input"
                  />
                </div>

                {/* Competitors */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    <TrendingUp size={16} style={{ display: 'inline', marginRight: '6px' }} />
                    Competitors & References
                  </label>
                  <Textarea
                    placeholder="Enter each competitor on a new line&#10;e.g.,&#10;Notion&#10;Asana&#10;Linear"
                    rows={3}
                    {...register('competitors')}
                    style={{ fontSize: '13px', lineHeight: '1.5' }}
                    className="login-input"
                  />
                  <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#9ca3af', marginTop: '6px' }}>
                    Helps background agents provide competitive insights
                  </p>
                </div>

                {/* Differentiators */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    What Makes This Project Unique?
                  </label>
                  <Textarea
                    placeholder="Describe your competitive advantage and unique features..."
                    rows={3}
                    {...register('differentiators')}
                    style={{ fontSize: '13px', lineHeight: '1.5' }}
                    className="login-input"
                  />
                </div>
              </div>
            )}

            {/* STEP 4: Requirements & Context */}
            {step === 4 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* Budget */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    Budget
                  </label>
                  <Input
                    placeholder="e.g., < $50k, $100k-$250k, Bootstrap"
                    {...register('budget')}
                    style={{ height: '40px', fontSize: '13px' }}
                    className="login-input"
                  />
                </div>

                {/* Timeline */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    <Clock size={16} style={{ display: 'inline', marginRight: '6px' }} />
                    Timeline
                  </label>
                  <Input
                    placeholder="e.g., 3 months to MVP, 6 months to launch"
                    {...register('timeline')}
                    style={{ height: '40px', fontSize: '13px' }}
                    className="login-input"
                  />
                </div>

                {/* Team Size */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    Team Size
                  </label>
                  <Input
                    placeholder="e.g., 2 designers, 3 developers, 1 PM"
                    {...register('teamSize')}
                    style={{ height: '40px', fontSize: '13px' }}
                    className="login-input"
                  />
                </div>

                {/* Must-Have Features */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    Must-Have Features
                  </label>
                  <Textarea
                    placeholder="Enter each feature on a new line&#10;e.g.,&#10;User authentication&#10;Real-time sync&#10;Offline mode"
                    rows={3}
                    {...register('mustHaveFeatures')}
                    style={{ fontSize: '13px', lineHeight: '1.5' }}
                    className="login-input"
                  />
                </div>

                {/* Project Stage */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '12px' }}>
                    Current Project Stage
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                    {PROJECT_STAGES.map((stage) => {
                      const isSelected = watch('stage') === stage.value;
                      return (
                        <label
                          key={stage.value}
                          style={{
                            padding: '10px',
                            border: `2px solid ${isSelected ? '#6172f3' : '#e7e7e9'}`,
                            borderRadius: '6px',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            backgroundColor: isSelected ? '#f8f9ff' : '#ffffff',
                            textAlign: 'center',
                          }}
                        >
                          <input
                            type="radio"
                            value={stage.value}
                            {...register('stage')}
                            style={{ display: 'none' }}
                          />
                          <p style={{ fontSize: '12px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: isSelected ? '#6172f3' : '#0f1013', margin: 0 }}>
                            {stage.label}
                          </p>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* AI Context */}
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    <Brain size={16} style={{ display: 'inline', marginRight: '6px' }} />
                    Additional Context for AI
                  </label>
                  <Textarea
                    placeholder="Any other important context that will help AI agents generate better tasks and insights..."
                    rows={4}
                    {...register('aiContext')}
                    style={{ fontSize: '13px', lineHeight: '1.5' }}
                    className="login-input"
                  />
                  <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#9ca3af', marginTop: '6px' }}>
                    💡 This information powers smarter task generation and background agent analysis
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Footer with Navigation - Always visible, sticky at bottom */}
          <div style={{ 
            padding: '20px 24px', 
            borderTop: '1px solid #e7e7e9', 
            backgroundColor: '#fafafa',
            position: 'sticky',
            bottom: 0,
            zIndex: 10
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              {step > 1 ? (
                <button
                  type="button"
                  onClick={prevStep}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '10px 16px',
                    borderRadius: '6px',
                    border: '1px solid #e7e7e9',
                    backgroundColor: '#ffffff',
                    color: '#636466',
                    fontSize: '13px',
                    fontWeight: 500,
                    fontFamily: 'Inter, sans-serif',
                    cursor: 'pointer',
                  }}
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>
              ) : (
                <div></div>
              )}

              {step < totalSteps ? (
                <button
                  type="button"
                  onClick={nextStep}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '10px 20px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: 'var(--accent)',
                    color: '#ffffff',
                    fontSize: '13px',
                    fontWeight: 500,
                    fontFamily: 'Inter, sans-serif',
                    cursor: 'pointer',
                  }}
                  className="login-button"
                >
                  Next
                  <ChevronRight size={16} />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={updateProjectMutation.isPending}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '10px 20px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: 'var(--accent)',
                    color: '#ffffff',
                    fontSize: '13px',
                    fontWeight: 500,
                    fontFamily: 'Inter, sans-serif',
                    cursor: updateProjectMutation.isPending ? 'not-allowed' : 'pointer',
                    opacity: updateProjectMutation.isPending ? 0.6 : 1,
                  }}
                  className="login-button"
                >
                  {updateProjectMutation.isPending ? (
                    'Updating...'
                  ) : (
                    <>
                      <Check size={16} />
                      Save Changes
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

