'use client';

import React, { useState } from 'react';
import { Mail, MessageCircle, FileText, HelpCircle, Send, Paperclip, X, Book, Video, MessageSquare } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { toast } from 'sonner';

export function SupportPage() {
  const [activeTab, setActiveTab] = useState('contact');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    
    // Validate file types (images, videos, documents)
    const allowedTypes = [
      // Images
      'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp',
      // Videos
      'video/mp4', 'video/webm', 'video/quicktime',
      // Documents
      'application/pdf', 'application/msword', 
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain'
    ];
    
    const validFiles = files.filter(file => {
      if (!allowedTypes.includes(file.type)) {
        toast.error(`File type not supported: ${file.name}`);
        return false;
      }
      if (file.size > 10 * 1024 * 1024) { // 10MB max
        toast.error(`File too large: ${file.name} (max 10MB)`);
        return false;
      }
      return true;
    });
    
    setAttachments(prev => [...prev, ...validFiles]);
  };

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!selectedCategory || !subject || !message || !email) {
      toast.error('Please fill in all fields');
      return;
    }

    setIsSubmitting(true);
    
    // TODO: Backend API call with FormData for file upload
    setTimeout(() => {
      toast.success('Support ticket submitted successfully!', {
        description: 'We\'ll get back to you within 24 hours.',
      });
      setSelectedCategory('');
      setSubject('');
      setMessage('');
      setEmail('');
      setAttachments([]);
      setIsSubmitting(false);
    }, 1500);
  };

  const categories = [
    {
      id: 'technical',
      title: 'Technical Support',
      description: 'Issues with features, bugs, or technical problems',
      icon: HelpCircle,
      color: '#6172f3',
    },
    {
      id: 'billing',
      title: 'Billing & Subscription',
      description: 'Questions about pricing, invoices, or upgrades',
      icon: FileText,
      color: '#10B981',
    },
    {
      id: 'feature',
      title: 'Feature Request',
      description: 'Suggest new features or improvements',
      icon: MessageCircle,
      color: '#F59E0B',
    },
    {
      id: 'general',
      title: 'General Inquiry',
      description: 'Other questions or feedback',
      icon: Mail,
      color: '#8B5CF6',
    },
  ];

  const faqs = [
    {
      question: 'How do I create a new AI agent?',
      answer: 'Click the "Add Agent" button in your workspace, then customize the agent\'s name, role, appearance, and skills.',
    },
    {
      question: 'What\'s the difference between Free and Pro plans?',
      answer: 'Pro plan includes 15 AI agents, 300 tasks/month, 1,000 chat messages, advanced analytics, and priority support.',
    },
    {
      question: 'How do I upgrade my subscription?',
      answer: 'Go to Profile → Plan & billing information, then click "Upgrade Plan" to view available options.',
    },
    {
      question: 'Can I export my research deliverables?',
      answer: 'Yes! All deliverables can be exported as PDF, HTML, or JSON from the Deliverables section.',
    },
    {
      question: 'How do agents communicate with each other?',
      answer: 'Agents use an internal messaging system. They can request approvals, share updates, and collaborate on tasks automatically.',
    },
    {
      question: 'What happens when I reach my usage limit?',
      answer: 'You\'ll receive a notification when approaching limits. Upgrade your plan to continue using premium features.',
    },
  ];

  const videos = [
    {
      title: 'Getting Started with Emotix',
      duration: '5:30',
      thumbnail: '/api/placeholder/320/180',
      url: '#',
      description: 'Learn the basics of creating your first AI-powered team',
    },
    {
      title: 'Creating Custom AI Agents',
      duration: '8:15',
      thumbnail: '/api/placeholder/320/180',
      url: '#',
      description: 'Step-by-step guide to customizing agent appearance and behavior',
    },
    {
      title: 'Managing Projects & Tasks',
      duration: '6:45',
      thumbnail: '/api/placeholder/320/180',
      url: '#',
      description: 'Organize your projects and tasks efficiently',
    },
    {
      title: 'Understanding Deliverables',
      duration: '7:20',
      thumbnail: '/api/placeholder/320/180',
      url: '#',
      description: 'How to generate, view, and export research deliverables',
    },
  ];

  const docs = [
    {
      category: 'Getting Started',
      items: [
        { title: 'Quick Start Guide', url: '#' },
        { title: 'Creating Your First Workspace', url: '#' },
        { title: 'Adding AI Agents', url: '#' },
      ],
    },
    {
      category: 'Features',
      items: [
        { title: 'Agent Communication System', url: '#' },
        { title: 'Task Management', url: '#' },
        { title: 'Research Deliverables', url: '#' },
        { title: 'Team Collaboration', url: '#' },
      ],
    },
    {
      category: 'Integrations',
      items: [
        { title: 'Slack Integration', url: '#' },
        { title: 'Discord Webhooks', url: '#' },
        { title: 'API Reference', url: '#' },
      ],
    },
  ];

  const tabs = [
    { id: 'contact', label: 'Contact Support', icon: MessageSquare },
    { id: 'faqs', label: 'FAQs', icon: HelpCircle },
    { id: 'videos', label: 'Video Tutorials', icon: Video },
    { id: 'docs', label: 'Documentation', icon: Book },
  ];

  return (
    <div style={{
      display: 'flex',
      height: '100%',
      backgroundColor: '#ffffff',
      overflow: 'hidden',
    }}>
      {/* Sidebar */}
      <div style={{
        width: '270px',
        borderRight: '1px solid #e7e7e9',
        padding: '20px',
        overflowY: 'auto',
        backgroundColor: '#ffffff',
      }}>
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
        }}>
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <div
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  backgroundColor: activeTab === tab.id ? '#f8f8f8' : 'transparent',
                  cursor: 'pointer',
                  transition: '0.2s',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                }}
                className={activeTab === tab.id ? '' : 'button-hover'}
              >
                <Icon style={{ width: '16px', height: '16px', color: '#636466' }} />
                <p style={{
                  fontSize: '14px',
                  fontWeight: 500,
                  fontFamily: 'Inter, sans-serif',
                  color: activeTab === tab.id ? '#0f1013' : '#636466',
                  margin: 0,
                }}>
                  {tab.label}
                </p>
              </div>
            );
          })}
        </div>

        {activeTab === 'contact' && (
          <div style={{
            marginTop: '24px',
            padding: '16px',
            backgroundColor: '#f9fafb',
            borderRadius: '12px',
            border: '1px solid #e7e7e9',
          }}>
            <p style={{
              fontSize: '13px',
              fontWeight: 500,
              fontFamily: 'Inter, sans-serif',
              color: '#0f1013',
              margin: '0 0 8px 0',
            }}>
              Need urgent help?
            </p>
            <p style={{
              fontSize: '12px',
              fontWeight: 400,
              fontFamily: 'Inter, sans-serif',
              color: '#636466',
              margin: '0 0 12px 0',
              lineHeight: '18px',
            }}>
              Pro and Team plan users get priority support with faster response times.
            </p>
            <button
              onClick={() => window.location.href = '/dashboard?tab=pricing'}
              style={{
                width: '100%',
                height: '32px',
                backgroundColor: 'var(--accent)',
                border: '1px solid #6172f3',
                borderRadius: '6px',
                fontFamily: 'Inter, sans-serif',
                fontSize: '13px',
                fontWeight: 500,
                color: '#ffffff',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              className="login-button"
            >
              Upgrade Now
            </button>
          </div>
        )}
      </div>

      {/* Main Content */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '32px',
      }}>
        <div style={{
          maxWidth: '1080px',
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '32px',
        }}>
          {/* Contact Support Tab */}
          {activeTab === 'contact' && (
            <>
              {/* Header */}
              <div>
                <h1 style={{
                  fontSize: '28px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  margin: '0 0 8px 0',
                  lineHeight: '36px',
                }}>
                  How can we help you?
                </h1>
                <p style={{
                  fontSize: '16px',
                  fontWeight: 400,
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  margin: 0,
                  lineHeight: '24px',
                }}>
                  Choose a category below and describe your issue
                </p>
              </div>

              {/* Category Cards */}
              <div>
                <h2 style={{
                  fontSize: '16px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  margin: '0 0 16px 0',
                }}>
                  Select a Category
                </h2>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: '16px',
                }}>
                  {categories.map((category) => {
                    const Icon = category.icon;
                    const isSelected = selectedCategory === category.id;
                    return (
                      <div
                        key={category.id}
                        onClick={() => setSelectedCategory(category.id)}
                        style={{
                          padding: '20px',
                          backgroundColor: isSelected ? '#f9fafb' : '#ffffff',
                          border: `2px solid ${isSelected ? category.color : '#e7e7e9'}`,
                          borderRadius: '12px',
                          cursor: 'pointer',
                          transition: 'all 0.2s',
                        }}
                        className="button-hover"
                      >
                        <div style={{
                          width: '48px',
                          height: '48px',
                          borderRadius: '12px',
                          backgroundColor: `${category.color}15`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginBottom: '16px',
                        }}>
                          <Icon style={{ width: '24px', height: '24px', color: category.color }} />
                        </div>
                        <h3 style={{
                          fontSize: '16px',
                          fontWeight: 600,
                          fontFamily: 'Inter, sans-serif',
                          color: '#0f1013',
                          margin: '0 0 6px 0',
                        }}>
                          {category.title}
                        </h3>
                        <p style={{
                          fontSize: '14px',
                          fontWeight: 400,
                          fontFamily: 'Inter, sans-serif',
                          color: '#636466',
                          margin: 0,
                          lineHeight: '20px',
                        }}>
                          {category.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Contact Form */}
              <form onSubmit={handleSubmit}>
                <h2 style={{
                  fontSize: '16px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  margin: '0 0 16px 0',
                }}>
                  Send us a message
                </h2>
                <div style={{
                  padding: '24px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #e7e7e9',
                  borderRadius: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                }}>
                  {/* Email */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{
                      fontSize: '14px',
                      fontWeight: 500,
                      fontFamily: 'Inter, sans-serif',
                      color: '#0f1013',
                    }}>
                      Your Email
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="your@email.com"
                      required
                      style={{
                        height: '42px',
                        padding: '10px 12px',
                        backgroundColor: '#ffffff',
                        border: '1px solid #e7e7e9',
                        borderRadius: '8px',
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '14px',
                        color: '#0f1013',
                        outline: 'none',
                      }}
                      className="login-input"
                    />
                  </div>

                  {/* Subject */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{
                      fontSize: '14px',
                      fontWeight: 500,
                      fontFamily: 'Inter, sans-serif',
                      color: '#0f1013',
                    }}>
                      Subject
                    </label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Brief description of your issue"
                      required
                      style={{
                        height: '42px',
                        padding: '10px 12px',
                        backgroundColor: '#ffffff',
                        border: '1px solid #e7e7e9',
                        borderRadius: '8px',
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '14px',
                        color: '#0f1013',
                        outline: 'none',
                      }}
                      className="login-input"
                    />
                  </div>

                  {/* Message */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{
                      fontSize: '14px',
                      fontWeight: 500,
                      fontFamily: 'Inter, sans-serif',
                      color: '#0f1013',
                    }}>
                      Message
                    </label>
                    <textarea
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Please provide as much detail as possible..."
                      required
                      rows={6}
                      style={{
                        padding: '10px 12px',
                        backgroundColor: '#ffffff',
                        border: '1px solid #e7e7e9',
                        borderRadius: '8px',
                        fontFamily: 'Inter, sans-serif',
                        fontSize: '14px',
                        color: '#0f1013',
                        outline: 'none',
                        resize: 'vertical',
                      }}
                      className="login-input"
                    />
                  </div>

                  {/* File Upload */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{
                      fontSize: '14px',
                      fontWeight: 500,
                      fontFamily: 'Inter, sans-serif',
                      color: '#0f1013',
                    }}>
                      Attachments (optional)
                    </label>
                    <div style={{
                      padding: '16px',
                      backgroundColor: '#f9fafb',
                      border: '2px dashed #e7e7e9',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                    className="button-hover"
                    onClick={() => document.getElementById('file-upload')?.click()}
                    >
                      <input
                        id="file-upload"
                        type="file"
                        multiple
                        accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                        onChange={handleFileUpload}
                        style={{ display: 'none' }}
                      />
                      <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '8px',
                      }}>
                        <Paperclip style={{ width: '24px', height: '24px', color: '#636466' }} />
                        <p style={{
                          fontSize: '13px',
                          fontWeight: 500,
                          fontFamily: 'Inter, sans-serif',
                          color: '#0f1013',
                          margin: 0,
                        }}>
                          Click to upload files
                        </p>
                        <p style={{
                          fontSize: '12px',
                          fontWeight: 400,
                          fontFamily: 'Inter, sans-serif',
                          color: '#636466',
                          margin: 0,
                        }}>
                          Images, videos, or documents (max 10MB each)
                        </p>
                      </div>
                    </div>

                    {/* Attachments List */}
                    {attachments.length > 0 && (
                      <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        marginTop: '8px',
                      }}>
                        {attachments.map((file, index) => (
                          <div
                            key={index}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 12px',
                              backgroundColor: '#ffffff',
                              border: '1px solid #e7e7e9',
                              borderRadius: '6px',
                            }}
                          >
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              flex: 1,
                              overflow: 'hidden',
                            }}>
                              <Paperclip style={{ width: '14px', height: '14px', color: '#636466', flexShrink: 0 }} />
                              <span style={{
                                fontSize: '13px',
                                fontFamily: 'Inter, sans-serif',
                                color: '#0f1013',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}>
                                {file.name}
                              </span>
                              <span style={{
                                fontSize: '12px',
                                fontFamily: 'Inter, sans-serif',
                                color: '#636466',
                                flexShrink: 0,
                              }}>
                                ({(file.size / 1024).toFixed(1)} KB)
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeAttachment(index)}
                              style={{
                                width: '24px',
                                height: '24px',
                                backgroundColor: 'transparent',
                                border: 'none',
                                borderRadius: '4px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                              }}
                              className="button-hover"
                            >
                              <X style={{ width: '14px', height: '14px', color: '#EF4444' }} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={isSubmitting || !selectedCategory}
                    style={{
                      height: '42px',
                      padding: '10px 16px',
                      backgroundColor: isSubmitting || !selectedCategory ? '#e7e7e9' : '#6172f3',
                      border: 'none',
                      borderRadius: '8px',
                      fontFamily: 'Inter, sans-serif',
                      fontSize: '14px',
                      fontWeight: 500,
                      color: isSubmitting || !selectedCategory ? '#636466' : '#ffffff',
                      cursor: isSubmitting || !selectedCategory ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      transition: 'all 0.2s',
                    }}
                    className={isSubmitting || !selectedCategory ? '' : 'login-button'}
                  >
                    {isSubmitting ? (
                      <>
                        <InlineSpinner size="md" />
                        Sending...
                      </>
                    ) : (
                      <>
                        <Send style={{ width: '16px', height: '16px' }} />
                        Send Message
                      </>
                    )}
                  </button>
                </div>
              </form>
            </>
          )}

          {/* FAQs Tab */}
          {activeTab === 'faqs' && (
            <>
              <div>
                <h1 style={{
                  fontSize: '28px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  margin: '0 0 8px 0',
                  lineHeight: '36px',
                }}>
                  Frequently Asked Questions
                </h1>
                <p style={{
                  fontSize: '16px',
                  fontWeight: 400,
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  margin: 0,
                  lineHeight: '24px',
                }}>
                  Find answers to common questions about Emotix
                </p>
              </div>

              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
              }}>
                {faqs.map((faq, index) => (
                  <div
                    key={index}
                    style={{
                      padding: '24px',
                      backgroundColor: '#ffffff',
                      border: '1px solid #e7e7e9',
                      borderRadius: '12px',
                    }}
                  >
                    <h3 style={{
                      fontSize: '16px',
                      fontWeight: 600,
                      fontFamily: 'Inter, sans-serif',
                      color: '#0f1013',
                      margin: '0 0 12px 0',
                    }}>
                      {faq.question}
                    </h3>
                    <p style={{
                      fontSize: '14px',
                      fontWeight: 400,
                      fontFamily: 'Inter, sans-serif',
                      color: '#636466',
                      margin: 0,
                      lineHeight: '22px',
                    }}>
                      {faq.answer}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Video Tutorials Tab */}
          {activeTab === 'videos' && (
            <>
              <div>
                <h1 style={{
                  fontSize: '28px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  margin: '0 0 8px 0',
                  lineHeight: '36px',
                }}>
                  Video Tutorials
                </h1>
                <p style={{
                  fontSize: '16px',
                  fontWeight: 400,
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  margin: 0,
                  lineHeight: '24px',
                }}>
                  Learn how to use Emotix with step-by-step video guides
                </p>
              </div>

              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '24px',
              }}>
                {videos.map((video, index) => (
                  <div
                    key={index}
                    style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #e7e7e9',
                      borderRadius: '12px',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                    className="button-hover"
                  >
                    {/* Thumbnail */}
                    <div style={{
                      width: '100%',
                      height: '200px',
                      backgroundColor: '#f9fafb',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      position: 'relative',
                    }}>
                      <div style={{
                        width: '64px',
                        height: '64px',
                        borderRadius: '50%',
                        backgroundColor: 'rgba(97, 114, 243, 0.9)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                        <Video style={{ width: '32px', height: '32px', color: '#ffffff' }} />
                      </div>
                      <div style={{
                        position: 'absolute',
                        bottom: '12px',
                        right: '12px',
                        padding: '4px 8px',
                        backgroundColor: 'rgba(0, 0, 0, 0.7)',
                        borderRadius: '4px',
                      }}>
                        <span style={{
                          fontSize: '12px',
                          fontFamily: 'Inter, sans-serif',
                          color: '#ffffff',
                          fontWeight: 500,
                        }}>
                          {video.duration}
                        </span>
                      </div>
                    </div>
                    {/* Content */}
                    <div style={{ padding: '20px' }}>
                      <h3 style={{
                        fontSize: '16px',
                        fontWeight: 600,
                        fontFamily: 'Inter, sans-serif',
                        color: '#0f1013',
                        margin: '0 0 8px 0',
                      }}>
                        {video.title}
                      </h3>
                      <p style={{
                        fontSize: '14px',
                        fontWeight: 400,
                        fontFamily: 'Inter, sans-serif',
                        color: '#636466',
                        margin: 0,
                        lineHeight: '20px',
                      }}>
                        {video.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Documentation Tab */}
          {activeTab === 'docs' && (
            <>
              <div>
                <h1 style={{
                  fontSize: '28px',
                  fontWeight: 600,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  margin: '0 0 8px 0',
                  lineHeight: '36px',
                }}>
                  Documentation
                </h1>
                <p style={{
                  fontSize: '16px',
                  fontWeight: 400,
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  margin: 0,
                  lineHeight: '24px',
                }}>
                  Comprehensive guides and API reference
                </p>
              </div>

              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '32px',
              }}>
                {docs.map((section, sectionIndex) => (
                  <div key={sectionIndex}>
                    <h2 style={{
                      fontSize: '18px',
                      fontWeight: 600,
                      fontFamily: 'Inter, sans-serif',
                      color: '#0f1013',
                      margin: '0 0 16px 0',
                    }}>
                      {section.category}
                    </h2>
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, 1fr)',
                      gap: '16px',
                    }}>
                      {section.items.map((item, itemIndex) => (
                        <a
                          key={itemIndex}
                          href={item.url}
                          style={{
                            padding: '20px',
                            backgroundColor: '#ffffff',
                            border: '1px solid #e7e7e9',
                            borderRadius: '12px',
                            textDecoration: 'none',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '12px',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                          }}
                          className="button-hover"
                        >
                          <div style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '8px',
                            backgroundColor: '#f9fafb',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}>
                            <FileText style={{ width: '20px', height: '20px', color: '#6172f3' }} />
                          </div>
                          <span style={{
                            fontSize: '15px',
                            fontWeight: 500,
                            fontFamily: 'Inter, sans-serif',
                            color: '#0f1013',
                          }}>
                            {item.title}
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

