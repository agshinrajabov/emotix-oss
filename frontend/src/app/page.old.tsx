'use client';

import React, { useState, useEffect, Suspense, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Zap,
  Search,
  FileText,
  ArrowRight,
  Loader2,
  History
} from 'lucide-react';
import Link from 'next/link';
import { useAuthStore } from '@/lib/store/authStore';
import { useWorkspaceStore } from '@/lib/store/workspaceStore';
import { MinimalHeader } from '@/components/layout/MinimalHeader';
import { workspaceApi } from '@/lib/api/workspaces';
import { projectApi } from '@/lib/api/projects';

interface Template {
  id: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  deliverables: string[];
  estimatedTime: string;
  credits: number;
}

const templates: Template[] = [
  {
    id: 'validate',
    name: 'Quick Validation',
    description: 'Market & competitor analysis',
    icon: <Zap style={{ width: 16, height: 16 }} />,
    deliverables: ['Market Analysis', 'Competitor Matrix'],
    estimatedTime: '~5 min',
    credits: 50,
  },
  {
    id: 'research',
    name: 'Product Discovery',
    description: 'Full research + design artifacts',
    icon: <Search style={{ width: 16, height: 16 }} />,
    deliverables: ['Market Analysis', 'User Insights', 'Journey Map', 'User Flows', 'Wireframe'],
    estimatedTime: '~20 min',
    credits: 200,
  },
  {
    id: 'full_brief',
    name: 'Complete Brief',
    description: 'Full package with UI design',
    icon: <FileText style={{ width: 16, height: 16 }} />,
    deliverables: ['Market Analysis', 'User Insights', 'Journey Map', 'User Flows', 'Wireframe', 'UI Design'],
    estimatedTime: '~35 min',
    credits: 400,
  },
];

const exampleIdeas = [
  "A marketplace for freelance translators",
  "SaaS for restaurant inventory",
  "App for tracking kids' homework",
];

function HomePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, _hasHydrated, setAuth, setIsAuthenticating, token } = useAuthStore();
  const { currentWorkspace, setCurrentWorkspace, setWorkspaces } = useWorkspaceStore();

  const [step, setStep] = useState<'idea' | 'template'>('idea');
  const [idea, setIdea] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isProcessingToken, setIsProcessingToken] = useState(false);

  // Mention Feature State
  const [projects, setProjects] = useState<any[]>([]);
  const [showMentionResults, setShowMentionResults] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [referencedProject, setReferencedProject] = useState<{ id: string; name: string } | null>(null);
  const [cursorPosition, setCursorPosition] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const textareaRef = useRef<HTMLDivElement>(null);

  // Fetch projects for mention feature
  useEffect(() => {
    if (isAuthenticated && currentWorkspace) {
      projectApi.getByWorkspace(currentWorkspace.id)
        .then(data => setProjects(data))
        .catch(console.error);
    }
  }, [isAuthenticated, currentWorkspace]);



  const handleSelectProject = (project: any) => {
    const editableDiv = textareaRef.current as HTMLDivElement | null;
    if (!editableDiv) return;

    // Get current selection
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);

    // Find and remove the @ and query text
    const textContent = editableDiv.innerText || '';
    const cursorPos = range.startOffset;
    const textBeforeCursor = textContent.slice(0, cursorPos);
    const lastAtIndex = textBeforeCursor.lastIndexOf('@');

    if (lastAtIndex !== -1) {
      // Create the styled mention tag element
      const mentionSpan = document.createElement('span');
      mentionSpan.contentEditable = 'false';
      mentionSpan.setAttribute('data-project-id', project.id);
      mentionSpan.className = 'mention-tag';
      mentionSpan.style.cssText = `
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 10px;
        margin: 0 2px;
        background-color: #eef2ff;
        color: #6172f3;
        border: 1px solid #e0e7ff;
        border-radius: 6px;
        font-size: 13px;
        font-weight: 500;
        cursor: default;
        user-select: all;
        font-family: Inter, sans-serif;
      `;
      mentionSpan.innerHTML = `<span style="font-size: 11px; opacity: 0.7;">@</span>${project.name}`;

      // Rebuild content: text before @ + mention span + trailing space
      const beforeAt = textContent.slice(0, lastAtIndex);
      const afterCursor = textContent.slice(cursorPos);

      editableDiv.innerHTML = '';
      editableDiv.appendChild(document.createTextNode(beforeAt));
      editableDiv.appendChild(mentionSpan);
      editableDiv.appendChild(document.createTextNode(' ' + afterCursor));

      // Update state
      setIdea(editableDiv.innerText || '');
      setReferencedProject({ id: project.id, name: project.name });
      setShowMentionResults(false);

      // Move cursor after the mention
      const newRange = document.createRange();
      const textNodeAfter = editableDiv.lastChild;
      if (textNodeAfter) {
        newRange.setStart(textNodeAfter, 1);
        newRange.collapse(true);
        selection.removeAllRanges();
        selection.addRange(newRange);
      }

      editableDiv.focus();
    }
  };

  // Process magic link token if present
  useEffect(() => {
    const tokenFromUrl = searchParams?.get('token');
    if (tokenFromUrl && !isAuthenticated) {
      setIsProcessingToken(true);
      setIsAuthenticating(true);

      // Fetch user with token
      fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/auth/me`, {
        headers: { 'Authorization': `Bearer ${tokenFromUrl}` }
      })
        .then(res => res.json())
        .then(data => {
          if (data.id) {
            setAuth(data, tokenFromUrl);
            // Clean URL
            const url = new URL(window.location.href);
            url.searchParams.delete('token');
            window.history.replaceState({}, '', url.pathname);
          }
        })
        .catch(console.error)
        .finally(() => {
          setIsProcessingToken(false);
          setIsAuthenticating(false);
        });
    }
  }, [searchParams, isAuthenticated, setAuth, setIsAuthenticating]);

  // Fetch workspace if authenticated but no workspace
  useEffect(() => {
    if (isAuthenticated && token && !currentWorkspace) {
      workspaceApi.getAll()
        .then(workspaces => {
          if (workspaces.length > 0) {
            setWorkspaces(workspaces);
            setCurrentWorkspace(workspaces[0]);
          }
        })
        .catch(console.error);
    }
  }, [isAuthenticated, token, currentWorkspace, setWorkspaces, setCurrentWorkspace]);

  const handleContinue = () => {
    if (idea.trim().length < 10) return;
    setStep('template');
  };

  const handleStartGeneration = async () => {
    if (!selectedTemplate) return;

    // Auth wall - redirect to login if not authenticated
    if (!isAuthenticated) {
      // Store intent in sessionStorage
      sessionStorage.setItem('pendingIdea', idea);
      sessionStorage.setItem('pendingTemplate', selectedTemplate);
      router.push('/login?redirect=/');
      return;
    }

    if (!currentWorkspace) {
      // Try to fetch workspace
      const workspaces = await workspaceApi.getAll();
      if (workspaces.length > 0) {
        setWorkspaces(workspaces);
        setCurrentWorkspace(workspaces[0]);
      } else {
        // 🔥 AUTO-CREATE: Create a default workspace for the user
        try {
          const newWorkspace = await workspaceApi.create({
            name: 'My Workspace',
            description: 'Default workspace for research and product development',
          });
          setWorkspaces([newWorkspace]);
          setCurrentWorkspace(newWorkspace);
        } catch (err) {
          console.error('Failed to create workspace:', err);
          alert('Failed to create workspace. Please try again.');
          return;
        }
      }
    }

    setIsGenerating(true);

    const params = new URLSearchParams({
      idea: idea,
      template: selectedTemplate,
      workspace: currentWorkspace?.id || '',
    });

    // Pass referenced project ID if exists
    if (referencedProject) {
      params.append('projectId', referencedProject.id);
    }

    router.push(`/start/generating?${params.toString()}`);
  };

  // Restore pending idea after login
  useEffect(() => {
    if (isAuthenticated && _hasHydrated) {
      const pendingIdea = sessionStorage.getItem('pendingIdea');
      const pendingTemplate = sessionStorage.getItem('pendingTemplate');
      if (pendingIdea) {
        setIdea(pendingIdea);
        sessionStorage.removeItem('pendingIdea');
        if (pendingTemplate) {
          setSelectedTemplate(pendingTemplate);
          setStep('template');
          sessionStorage.removeItem('pendingTemplate');
        }
      }
    }
  }, [isAuthenticated, _hasHydrated]);



  if (!_hasHydrated || isProcessingToken) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f8f8f8',
      }}>
        <Loader2 className="animate-spin" style={{ width: 24, height: 24, color: '#6172f3' }} />
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#f8f8f8',
      fontFamily: 'Inter, sans-serif',
    }}>
      <MinimalHeader />

      <main style={{
        maxWidth: 560,
        margin: '0 auto',
        padding: '48px 20px',
      }}>
        {step === 'idea' ? (
          <div>
            {/* Title */}
            <h1 style={{
              fontSize: '24px',
              fontWeight: 600,
              color: '#0f1013',
              marginBottom: '8px',
              textAlign: 'center',
            }}>
              Turn your idea into a
              <br />
              validated product brief
            </h1>

            <p style={{
              fontSize: '14px',
              color: '#636466',
              marginBottom: '32px',
              textAlign: 'center',
              lineHeight: '20px',
            }}>
              AI agents analyze your market, interview users, and create a complete product brief in minutes.
            </p>

            {/* Input */}
            <div style={{
              backgroundColor: '#ffffff',
              border: '1px solid #e7e7e9',
              borderRadius: '8px',
              padding: '16px',
              marginBottom: '16px',
            }}>
              <div style={{ position: 'relative' }}>
                <div
                  ref={textareaRef as any}
                  contentEditable
                  onInput={(e) => {
                    const target = e.currentTarget;
                    const text = target.innerText || '';
                    setIdea(text);

                    // Detect @ trigger
                    const selection = window.getSelection();
                    if (selection && selection.rangeCount > 0) {
                      const range = selection.getRangeAt(0);
                      const textBeforeCursor = text.slice(0, range.startOffset);
                      const lastAtIndex = textBeforeCursor.lastIndexOf('@');

                      if (lastAtIndex !== -1) {
                        const query = textBeforeCursor.slice(lastAtIndex + 1);
                        if (!query.includes('\n')) {
                          setMentionQuery(query);
                          setShowMentionResults(true);
                          setCursorPosition({ top: 90, left: 16 + (lastAtIndex * 8) });
                        } else {
                          setShowMentionResults(false);
                        }
                      } else {
                        setShowMentionResults(false);
                      }
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && step === 'idea') {
                      e.preventDefault();
                      handleContinue();
                    }
                    // Handle backspace to remove mention tag
                    if (e.key === 'Backspace') {
                      const editableDiv = textareaRef.current;
                      if (!editableDiv) return;

                      const selection = window.getSelection();
                      if (!selection || selection.rangeCount === 0) return;

                      const range = selection.getRangeAt(0);

                      // Find all mention tags in the editable div
                      const mentionTags = editableDiv.querySelectorAll('.mention-tag');
                      if (mentionTags.length === 0) return;

                      for (const tag of mentionTags) {
                        const tagElement = tag as HTMLElement;

                        // Check if cursor is immediately after this tag
                        // Get the node after the mention tag
                        const nextNode = tagElement.nextSibling;

                        if (nextNode && range.startContainer === nextNode && range.startOffset <= 1) {
                          // Cursor is at the start of the text node right after the mention
                          e.preventDefault();
                          tagElement.remove();
                          setReferencedProject(null);
                          setIdea(editableDiv.innerText || '');
                          return;
                        }

                        // Check if the mention tag is the range container or ancestor
                        if (range.startContainer === tagElement ||
                          tagElement.contains(range.startContainer) ||
                          range.startContainer.parentElement === tagElement) {
                          e.preventDefault();
                          tagElement.remove();
                          setReferencedProject(null);
                          setIdea(editableDiv.innerText || '');
                          return;
                        }
                      }
                    }
                  }}
                  data-placeholder="Describe your product idea... (Type @ to mention a project)"
                  style={{
                    width: '100%',
                    minHeight: '88px',
                    fontSize: '14px',
                    color: '#0f1013',
                    backgroundColor: 'transparent',
                    border: 'none',
                    outline: 'none',
                    lineHeight: '22px',
                    fontFamily: 'Inter, sans-serif',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                  }}
                  suppressContentEditableWarning
                />

                {/* Placeholder */}
                {!idea && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      color: '#939395',
                      fontSize: '14px',
                      fontFamily: 'Inter, sans-serif',
                      lineHeight: '22px',
                      pointerEvents: 'none',
                    }}
                  >
                    Describe your product idea... (Type @ to mention a project)
                  </div>
                )}

                {/* Mention Dropdown */}
                {showMentionResults && projects.length > 0 && (
                  <div style={{
                    position: 'absolute',
                    top: cursorPosition.top,
                    left: cursorPosition.left,
                    zIndex: 50,
                    backgroundColor: '#ffffff',
                    border: '1px solid #e7e7e9',
                    borderRadius: '8px',
                    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
                    width: '280px',
                    maxHeight: '240px',
                    overflowY: 'auto',
                    animation: 'fadeIn 0.1s ease-out',
                  }}>
                    <div style={{
                      padding: '8px 12px',
                      fontSize: '10px',
                      color: '#939395',
                      borderBottom: '1px solid #f3f3f4',
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                      backgroundColor: '#fafafa',
                    }}>
                      Select project to merge
                    </div>
                    {projects
                      .filter(p => !mentionQuery || p.name.toLowerCase().includes(mentionQuery.toLowerCase()))
                      .map(project => (
                        <button
                          key={project.id}
                          onClick={() => handleSelectProject(project)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            width: '100%',
                            textAlign: 'left',
                            padding: '10px 12px',
                            fontSize: '13px',
                            color: '#0f1013',
                            backgroundColor: 'transparent',
                            border: 'none',
                            borderBottom: '1px solid #f8f8f8',
                            cursor: 'pointer',
                            transition: 'all 0.15s',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = '#f8f8f8';
                            e.currentTarget.style.color = '#6172f3';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'transparent';
                            e.currentTarget.style.color = '#0f1013';
                          }}
                        >
                          <div style={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            backgroundColor: 'var(--accent)',
                            flexShrink: 0,
                          }} />
                          {project.name}
                        </button>
                      ))}
                    {projects.filter(p => !mentionQuery || p.name.toLowerCase().includes(mentionQuery.toLowerCase())).length === 0 && (
                      <div style={{ padding: '8px 12px', fontSize: '13px', color: '#939395' }}>
                        No projects found
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: '12px',
                paddingTop: '12px',
                borderTop: '1px solid #e7e7e9',
              }}>
                <span style={{
                  fontSize: '12px',
                  color: '#939395',
                }}>
                  {idea.length}/500
                </span>

                <button
                  onClick={handleContinue}
                  disabled={idea.trim().length < 10}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 16px',
                    fontSize: '13px',
                    fontWeight: 500,
                    color: '#ffffff',
                    backgroundColor: idea.trim().length >= 10 ? '#6172f3' : '#c3c3c4',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: idea.trim().length >= 10 ? 'pointer' : 'not-allowed',
                    transition: 'background-color 0.15s',
                  }}
                >
                  Continue
                  <ArrowRight style={{ width: 14, height: 14 }} />
                </button>
              </div>

            </div>

            {/* Examples */}
            <div style={{ marginBottom: '32px' }}>
              <span style={{
                fontSize: '12px',
                color: '#939395',
                display: 'block',
                marginBottom: '8px',
              }}>
                Try an example
              </span>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {exampleIdeas.map((example, index) => (
                  <button
                    key={index}
                    onClick={() => {
                      setIdea(example);
                      // Also update the contenteditable div
                      if (textareaRef.current) {
                        textareaRef.current.innerText = example;
                      }
                    }}
                    style={{
                      padding: '6px 12px',
                      fontSize: '12px',
                      color: '#636466',
                      backgroundColor: '#ffffff',
                      border: '1px solid #e7e7e9',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      transition: 'all 0.15s',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = '#6172f3';
                      e.currentTarget.style.color = '#6172f3';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = '#e7e7e9';
                      e.currentTarget.style.color = '#636466';
                    }}
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>

            {/* History Link (if authenticated) */}
            {isAuthenticated && (
              <div style={{ textAlign: 'center' }}>
                <Link
                  href="/history"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '13px',
                    color: '#636466',
                    textDecoration: 'none',
                  }}
                >
                  <History style={{ width: 14, height: 14 }} />
                  View your products
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div>
            {/* Back Button */}
            <button
              onClick={() => setStep('idea')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '13px',
                color: '#636466',
                backgroundColor: 'transparent',
                border: 'none',
                cursor: 'pointer',
                marginBottom: '20px',
                padding: 0,
              }}
            >
              <ArrowRight style={{ width: 14, height: 14, transform: 'rotate(180deg)' }} />
              Back
            </button>

            {/* Idea Preview */}
            <div style={{
              backgroundColor: '#ffffff',
              border: '1px solid #e7e7e9',
              borderRadius: '8px',
              padding: '12px 16px',
              marginBottom: '24px',
            }}>
              <span style={{
                fontSize: '11px',
                color: '#939395',
                textTransform: 'uppercase',
                letterSpacing: '0.3px',
              }}>
                Your idea
              </span>
              <p style={{
                fontSize: '14px',
                color: '#0f1013',
                marginTop: '4px',
                lineHeight: '20px',
                whiteSpace: 'pre-wrap',
              }}>
                {(() => {
                  if (referencedProject) {
                    // Create a flexible regex to match @ followed by optional whitespace/newlines and the project name
                    // Escape special regex characters in the project name
                    const escapedName = referencedProject.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                    const mentionRegex = new RegExp(`^@\\s*${escapedName}`, 'i');
                    const match = idea.match(mentionRegex);

                    if (match) {
                      const textRemaining = idea.replace(mentionRegex, '').trimStart();
                      return (
                        <>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '2px 8px',
                            backgroundColor: '#e0e7ff',
                            color: '#4338ca',
                            borderRadius: '12px',
                            fontSize: '12px',
                            fontWeight: 500,
                            marginRight: '6px',
                            verticalAlign: 'middle',
                            marginBottom: '2px', // Slight adjustment for alignment
                          }}>
                            <span style={{ opacity: 0.6 }}>@</span>
                            {referencedProject.name}
                          </span>
                          {textRemaining}
                        </>
                      );
                    }
                  }
                  // Fallback if no match or no referenced project
                  return idea;
                })()}
              </p>
            </div>

            {/* Title */}
            <h2 style={{
              fontSize: '16px',
              fontWeight: 600,
              color: '#0f1013',
              marginBottom: '16px',
            }}>
              Select brief type
            </h2>

            {/* Template Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '24px' }}>
              {templates.map((template) => (
                <div
                  key={template.id}
                  onClick={() => setSelectedTemplate(template.id)}
                  style={{
                    backgroundColor: '#ffffff',
                    border: `1px solid ${selectedTemplate === template.id ? '#6172f3' : '#e7e7e9'}`,
                    borderRadius: '8px',
                    padding: '16px',
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    if (selectedTemplate !== template.id) {
                      e.currentTarget.style.borderColor = '#c3c3c4';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (selectedTemplate !== template.id) {
                      e.currentTarget.style.borderColor = '#e7e7e9';
                    }
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    {/* Radio */}
                    <div style={{
                      width: 18,
                      height: 18,
                      borderRadius: '50%',
                      border: `2px solid ${selectedTemplate === template.id ? '#6172f3' : '#c3c3c4'}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      marginTop: 2,
                    }}>
                      {selectedTemplate === template.id && (
                        <div style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          backgroundColor: 'var(--accent)',
                        }} />
                      )}
                    </div>

                    {/* Content */}
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <span style={{
                          fontSize: '14px',
                          fontWeight: 500,
                          color: '#0f1013',
                        }}>
                          {template.name}
                        </span>
                        <span style={{
                          fontSize: '12px',
                          color: '#636466',
                        }}>
                          {template.estimatedTime}
                        </span>
                      </div>

                      <p style={{
                        fontSize: '13px',
                        color: '#636466',
                        marginBottom: '8px',
                      }}>
                        {template.description}
                      </p>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {template.deliverables.map((d, i) => (
                          <span
                            key={i}
                            style={{
                              fontSize: '11px',
                              color: '#636466',
                              backgroundColor: '#f8f8f8',
                              padding: '2px 8px',
                              borderRadius: '4px',
                            }}
                          >
                            {d}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Generate Button */}
            <button
              onClick={handleStartGeneration}
              disabled={!selectedTemplate || isGenerating}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '12px 20px',
                fontSize: '14px',
                fontWeight: 500,
                color: '#ffffff',
                backgroundColor: selectedTemplate ? '#6172f3' : '#c3c3c4',
                border: 'none',
                borderRadius: '6px',
                cursor: selectedTemplate ? 'pointer' : 'not-allowed',
              }}
            >
              {isGenerating ? (
                <>
                  <Loader2 className="animate-spin" style={{ width: 16, height: 16 }} />
                  Starting...
                </>
              ) : (
                'Generate Brief'
              )}
            </button>

            {/* Auth notice */}
            {!isAuthenticated && (
              <p style={{
                fontSize: '12px',
                color: '#939395',
                textAlign: 'center',
                marginTop: '12px',
              }}>
                You'll need to sign in to generate your brief
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f8f8f8',
      }}>
        <Loader2 className="animate-spin" style={{ width: 24, height: 24, color: '#6172f3' }} />
      </div>
    }>
      <HomePageContent />
    </Suspense>
  );
}
