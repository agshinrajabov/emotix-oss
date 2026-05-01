'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { projectApi } from '@/lib/api/projects';
import { useOnboarding } from '@/lib/store/onboardingStore';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
  Monitor,
  Smartphone,
  Globe,
  Package,
  Wrench,
  MoreHorizontal,
  ChevronRight
} from 'lucide-react';

interface CreateProjectModalProps {
  workspaceId: string;
  isOpen: boolean;
  onClose: () => void;
}

interface ProjectForm {
  name: string;
  description: string;
  projectType: 'web_app' | 'mobile_app' | 'website' | 'saas_product' | 'design_system' | 'other';
  industry: string;
  stage: 'discovery' | 'research' | 'design' | 'prototyping' | 'testing' | 'launch';
  websiteUrl?: string;
  appName?: string;
}

const PROJECT_TYPES = [
  { value: 'web_app', label: 'Web App', icon: Monitor },
  { value: 'mobile_app', label: 'Mobile App', icon: Smartphone },
  { value: 'website', label: 'Website', icon: Globe },
  { value: 'saas_product', label: 'SaaS Product', icon: Package },
  { value: 'design_system', label: 'Design System', icon: Wrench },
  { value: 'other', label: 'Other', icon: MoreHorizontal },
];

const INDUSTRIES = [
  'SaaS & B2B Software',
  'E-commerce & Retail',
  'Finance & Fintech',
  'Healthcare & Wellness',
  'Education & EdTech',
  'Travel & Hospitality',
  'Real Estate & PropTech',
  'Media & Entertainment',
  'Food & Beverage',
  'Automotive & Transportation',
  'Gaming & Esports',
  'Social & Community',
  'Productivity & Collaboration',
  'HR & Recruiting',
  'Marketing & Advertising',
  'Developer Tools',
  'Other',
];

const PROJECT_STAGES = [
  { value: 'discovery', label: 'Discovery' },
  { value: 'research', label: 'Research' },
  { value: 'design', label: 'Design' },
  { value: 'prototyping', label: 'Prototyping' },
  { value: 'testing', label: 'Testing' },
  { value: 'launch', label: 'Launch' },
];

export function CreateProjectModal({ workspaceId, isOpen, onClose }: CreateProjectModalProps) {
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const { completeStep, setShowWizard } = useOnboarding();

  const { register, handleSubmit, watch, reset, formState: { errors } } = useForm<ProjectForm>({
    defaultValues: {
      projectType: 'web_app',
      industry: 'SaaS & B2B Software',
      stage: 'discovery',
    },
  });

  const selectedProjectType = watch('projectType');

  const createProjectMutation = useMutation({
    mutationFn: (data: ProjectForm) => {
      // Transform form data to API format
      const projectData = {
        name: data.name,
        description: data.description,
        // Store enhanced context as JSONB
        enhancedContext: {
          projectType: data.projectType,
          industry: data.industry,
          stage: data.stage,
          websiteUrl: data.websiteUrl || undefined,
          appName: data.appName || undefined,
        },
      };
      return projectApi.create(workspaceId, projectData);
    },
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
      reset();

      // Complete onboarding project step and close wizard
      try {
        await completeStep('project');
        setShowWizard(false);
      } catch (err) {
        console.error('Failed to update onboarding state:', err);
      }

      onClose();
    },
    onError: (err: any) => {
      setError(err.response?.data?.error || 'Failed to create project');
    },
  });

  const onSubmit = (data: ProjectForm) => {
    setError('');
    createProjectMutation.mutate(data);
  };

  const handleClose = () => {
    reset();
    setError('');
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent style={{ maxWidth: '580px', padding: '0', borderRadius: '12px', height: '85vh', maxHeight: '85vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          {/* Header */}
          <div style={{ padding: '24px 24px 20px', borderBottom: '1px solid #e7e7e9' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 600, fontFamily: 'Inter, sans-serif', color: '#0f1013', marginBottom: '6px' }}>
              Create New Project
            </h2>
            <p style={{ fontSize: '12px', fontFamily: 'Inter, sans-serif', color: '#636466', margin: 0 }}>
              Set up the basics to get started. You can add more details later.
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
            minHeight: 0
          }}>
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

              {/* Conditional Field: Website URL or App Name */}
              {(selectedProjectType === 'web_app' || selectedProjectType === 'website' || selectedProjectType === 'saas_product') && (
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    Website URL {selectedProjectType === 'saas_product' ? '(Optional)' : ''}
                  </label>
                  <Input
                    placeholder="e.g., https://example.com"
                    {...register('websiteUrl')}
                    style={{ height: '40px', fontSize: '13px' }}
                    className="login-input"
                  />
                  <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#9ca3af', marginTop: '6px' }}>
                    Existing website or landing page for reference
                  </p>
                </div>
              )}

              {selectedProjectType === 'mobile_app' && (
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '8px' }}>
                    App Name (Optional)
                  </label>
                  <Input
                    placeholder="e.g., MyApp"
                    {...register('appName')}
                    style={{ height: '40px', fontSize: '13px' }}
                    className="login-input"
                  />
                  <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#9ca3af', marginTop: '6px' }}>
                    The name of your mobile application
                  </p>
                </div>
              )}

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

              {/* Project Stage */}
              <div>
                <label style={{ fontSize: '13px', fontWeight: 500, fontFamily: 'Inter, sans-serif', color: '#0f1013', display: 'block', marginBottom: '12px' }}>
                  Project Stage *
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                  {PROJECT_STAGES.map((stage) => {
                    const isSelected = watch('stage') === stage.value;
                    return (
                      <label
                        key={stage.value}
                        style={{
                          padding: '10px',
                          border: `1px solid ${isSelected ? '#6172f3' : '#e7e7e9'}`,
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
            </div>
          </div>

          {/* Footer Actions */}
          <div style={{
            padding: '10px 24px',
            borderTop: '1px solid #e7e7e9',
            display: 'flex',
            gap: '10px',
            justifyContent: 'space-between',
            alignItems: 'center',
            position: 'sticky',
            bottom: 0,
            backgroundColor: '#ffffff',
            zIndex: 10
          }}>
            <p style={{ fontSize: '11px', fontFamily: 'Inter, sans-serif', color: '#9ca3af', margin: 0 }}>
              You can add more details later
            </p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={handleClose}
                disabled={createProjectMutation.isPending}
                style={{
                  padding: '10px 20px',
                  borderRadius: '6px',
                  border: '1px solid #e7e7e9',
                  backgroundColor: '#ffffff',
                  color: '#636466',
                  fontSize: '13px',
                  fontWeight: 500,
                  fontFamily: 'Inter, sans-serif',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
                className="button-hover button-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createProjectMutation.isPending}
                style={{
                  padding: '10px 24px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: 'var(--accent)',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 500,
                  fontFamily: 'Inter, sans-serif',
                  cursor: createProjectMutation.isPending ? 'not-allowed' : 'pointer',
                  opacity: createProjectMutation.isPending ? 0.6 : 1,
                  transition: 'all 0.2s',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0px 4px 6px 0px inset rgba(255, 255, 255, 0.18)',
                }}
                className="button-hover button-primary"
              >
                {createProjectMutation.isPending ? 'Creating...' : (
                  <>
                    Create Project
                    <ChevronRight size={16} />
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
