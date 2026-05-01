'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  Plus,
  Clock,
  CheckCircle2,
  Users,
  Package,
  Trash2,
} from 'lucide-react';
import { useAuthStore } from '@/lib/store/authStore';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { workspaceApi } from '@/lib/api/workspaces';
import { toast } from 'sonner';
import { LoadingScreen, GenericAnimation, InlineSpinner } from '@/components/loading';

export default function ProductsSettingsPage() {
  const router = useRouter();
  const { token } = useAuthStore();
  const { currentWorkspace, setCurrentWorkspace, setWorkspaces } = useWorkspaceStore();

  const [projects, setProjects] = useState<any[]>([]);
  const [isLoadingProjects, setIsLoadingProjects] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Fetch workspace and projects
  useEffect(() => {
    const fetchProjects = async () => {
      if (!token) return;

      try {
        setIsLoadingProjects(true);
        let workspace = currentWorkspace;

        if (!workspace) {
          const workspaces = await workspaceApi.getAll();
          if (workspaces.length > 0) {
            setWorkspaces(workspaces);
            setCurrentWorkspace(workspaces[0]);
            workspace = workspaces[0];
          }
        }

        if (workspace) {
          const projectsData = await workspaceApi.getProjects(workspace.id);
          setProjects(projectsData || []);
        }
      } catch (err) {
        console.error('Failed to fetch projects:', err);
        toast.error('Failed to load products');
      } finally {
        setIsLoadingProjects(false);
      }
    };

    fetchProjects();
  }, [token, currentWorkspace, setWorkspaces, setCurrentWorkspace]);

  const handleDeleteProduct = async (projectId: string, projectName: string) => {
    if (!confirm(`Are you sure you want to delete "${projectName}"? This action cannot be undone.`)) {
      return;
    }

    setDeletingId(projectId);
    try {
      await workspaceApi.deleteProject(projectId);
      setProjects(projects.filter(p => p.id !== projectId));
      toast.success('Product deleted successfully');
    } catch (err) {
      console.error('Failed to delete product:', err);
      toast.error('Failed to delete product');
    } finally {
      setDeletingId(null);
    }
  };

  if (!currentWorkspace || isLoadingProjects) {
    return <LoadingScreen animation={<GenericAnimation />} text="Loading your projects..." />;
  }

  return (
    <div style={{
      height: '100%',
      backgroundColor: 'var(--paper)',
      overflow: 'auto',
    }}>
      <div style={{
        maxWidth: 900,
        margin: '0 auto',
        padding: '32px 24px',
      }}>
        {/* Header */}
        <div style={{ marginBottom: '32px' }}>
          <button
            onClick={() => router.push('/settings')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              marginBottom: '20px',
              fontSize: '13px',
              fontWeight: 500,
              color: 'var(--stone)',
              backgroundColor: 'transparent',
              border: 'none',
              cursor: 'pointer',
  
              padding: 0,
              transition: 'color 0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = 'var(--ink)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = 'var(--stone)';
            }}
          >
            <ChevronLeft size={16} />
            Back to Settings
          </button>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                width: '36px',
                height: '36px',
                backgroundColor: 'rgba(97, 114, 243, 0.12)',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <Package style={{ width: '18px', height: '18px', color: 'var(--accent)' }} />
              </div>
              <div>
                <h1 style={{
                  fontSize: '18px',
                  fontWeight: 600,
                  color: 'var(--ink)',
      
                  margin: 0,
                }}>
                  Products
                </h1>
                <p style={{
                  fontSize: '13px',
                  color: 'var(--stone)',
      
                  margin: 0,
                }}>
                  {projects.length} product{projects.length !== 1 ? 's' : ''} in {currentWorkspace?.name || 'Workspace'}
                </p>
              </div>
            </div>

            <button
              onClick={() => router.push('/chat')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 20px',
                fontSize: 14,
                fontWeight: 500,
                color: '#fff',
                backgroundColor: 'var(--accent)',
                border: 'none',
                borderRadius: 8,
                cursor: 'pointer',
              }}
            >
              <Plus style={{ width: 16, height: 16 }} />
              New Session
            </button>
          </div>
        </div>

        {/* Products Grid */}
        {projects.length === 0 ? (
          <div style={{
            backgroundColor: 'var(--paper)',
            border: '1px solid var(--whisper)',
            borderRadius: 12,
            padding: 48,
            textAlign: 'center',
          }}>
            <Package style={{ width: 48, height: 48, color: 'var(--whisper)', marginBottom: 16 }} />
            <h3 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)', marginBottom: 8 }}>
              No products yet
            </h3>
            <p style={{ fontSize: 14, color: 'var(--stone)', marginBottom: 20 }}>
              Start a chat session to create your first product
            </p>
            <button
              onClick={() => router.push('/chat')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 20px',
                fontSize: 14,
                fontWeight: 500,
                color: '#fff',
                backgroundColor: 'var(--accent)',
                border: 'none',
                borderRadius: 8,
                cursor: 'pointer',
              }}
            >
              <Plus style={{ width: 16, height: 16 }} />
              Start a Session
            </button>
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 16,
          }}>
            {projects.map((project: any) => (
              <div
                key={project.id}
                style={{
                  backgroundColor: 'var(--paper)',
                  border: '1px solid var(--whisper)',
                  borderRadius: 12,
                  padding: 20,
                  transition: 'all 0.15s ease',
                  position: 'relative',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'var(--accent)';
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(97, 114, 243, 0.1)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--whisper)';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              >
                <div
                  onClick={() => router.push(`/chat`)}
                  style={{ cursor: 'pointer', paddingRight: '28px' }}
                >
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 12,
                  }}>
                    <div style={{
                      width: 36,
                      height: 36,
                      borderRadius: 8,
                      backgroundColor: '#6172f315',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                      <Users style={{ width: 18, height: 18, color: 'var(--accent)' }} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{
                        fontSize: 15,
                        fontWeight: 600,
                        color: 'var(--ink)',
                      }}>
                        {project.name}
                      </div>
                      <div style={{
                        fontSize: 12,
                        color: 'var(--stone)',
                      }}>
                        {project.productAnalysis?.productType || 'Digital Office'}
                      </div>
                    </div>
                  </div>

                  <p style={{
                    fontSize: 13,
                    color: 'var(--stone)',
                    lineHeight: 1.5,
                    marginBottom: 16,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}>
                    {project.description || 'No description'}
                  </p>

                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 16,
                    paddingTop: 12,
                    borderTop: '1px solid var(--whisper)',
                  }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 12,
                      color: 'var(--stone)',
                    }}>
                      <CheckCircle2 style={{ width: 14, height: 14, color: 'var(--success)' }} />
                      {project.tasks?.filter((t: any) => t.status === 'completed').length || 0} completed
                    </div>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 12,
                      color: 'var(--stone)',
                    }}>
                      <Clock style={{ width: 14, height: 14, color: 'var(--warning)' }} />
                      {project.tasks?.filter((t: any) => t.status === 'in_progress' || t.status === 'pending').length || 0} pending
                    </div>
                  </div>
                </div>

                {/* Delete Button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteProduct(project.id, project.name);
                  }}
                  disabled={deletingId === project.id}
                  style={{
                    position: 'absolute',
                    top: 12,
                    right: 12,
                    padding: 6,
                    backgroundColor: 'transparent',
                    border: 'none',
                    borderRadius: 6,
                    cursor: 'pointer',
                    color: 'var(--stone)',
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#fee2e2';
                    e.currentTarget.style.color = 'var(--error)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = 'var(--stone)';
                  }}
                  title="Delete product"
                >
                  {deletingId === project.id ? (
                    <InlineSpinner size="md" />
                  ) : (
                    <Trash2 style={{ width: 16, height: 16 }} />
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
