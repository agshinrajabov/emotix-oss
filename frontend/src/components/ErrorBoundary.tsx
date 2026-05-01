'use client';

import React from 'react';

/**
 * Error Boundary Component
 * Catches React component errors and displays a fallback UI
 * 
 * CRITICAL: This prevents white screen of death in production
 * when a component crashes due to runtime errors
 */

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    // Update state so the next render will show the fallback UI
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    // Log error to console
    console.error('❌ Error Boundary caught an error:', error, errorInfo);

    // ✅ PRODUCTION: Send to Sentry (optional - via window.Sentry if available)
    // Note: Sentry is optional - if @sentry/react is installed, it will be available via window.Sentry
    if (typeof window !== 'undefined' && process.env.NODE_ENV === 'production') {
      // Check if Sentry is available via window (injected by Sentry init script)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const windowSentry = (window as any).Sentry;
      if (windowSentry && typeof windowSentry.captureException === 'function') {
        try {
          windowSentry.captureException(error, {
            contexts: {
              react: {
                componentStack: errorInfo.componentStack,
              },
            },
            level: 'error',
            tags: {
              errorBoundary: true,
              component: 'ErrorBoundary',
            },
          });
        } catch (e) {
          // Silently continue if Sentry fails
        }
      }
    }

    this.setState({
      error,
      errorInfo,
    });
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
    });
  };

  render() {
    if (this.state.hasError) {
      // Custom fallback UI if provided
      if (this.props.fallback) {
        return this.props.fallback;
      }

      // Default fallback UI
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#fafafa',
            padding: '20px',
          }}
        >
          <div
            style={{
              maxWidth: '600px',
              width: '100%',
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '40px',
              boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
              textAlign: 'center',
            }}
          >
            {/* Error Icon */}
            <div
              style={{
                width: '64px',
                height: '64px',
                margin: '0 auto 24px',
                backgroundColor: '#fee',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="32"
                height="32"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#dc2626"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
            </div>

            {/* Error Title */}
            <h1
              style={{
                fontSize: '24px',
                fontWeight: 600,
                color: '#0f1013',
                marginBottom: '12px',
                fontFamily: 'Inter, sans-serif',
              }}
            >
              Oops! Something went wrong
            </h1>

            {/* Error Description */}
            <p
              style={{
                fontSize: '14px',
                color: '#636466',
                marginBottom: '24px',
                lineHeight: '1.5',
                fontFamily: 'Inter, sans-serif',
              }}
            >
              We encountered an unexpected error. Don't worry, your data is safe.
              Try refreshing the page or click the button below.
            </p>

            {/* Error Details (Development Only) */}
            {process.env.NODE_ENV === 'development' && this.state.error && (
              <details
                style={{
                  marginBottom: '24px',
                  textAlign: 'left',
                  backgroundColor: '#f9fafb',
                  padding: '16px',
                  borderRadius: '8px',
                  border: '1px solid #e5e7eb',
                }}
              >
                <summary
                  style={{
                    cursor: 'pointer',
                    fontWeight: 500,
                    fontSize: '13px',
                    color: '#6b7280',
                    marginBottom: '8px',
                  }}
                >
                  Error Details (Development Only)
                </summary>
                <pre
                  style={{
                    fontSize: '12px',
                    color: '#dc2626',
                    overflow: 'auto',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    marginTop: '8px',
                  }}
                >
                  {this.state.error.toString()}
                  {this.state.errorInfo?.componentStack}
                </pre>
              </details>
            )}

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                onClick={() => window.location.reload()}
                style={{
                  padding: '10px 20px',
                  backgroundColor: 'var(--accent)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  fontFamily: 'Inter, sans-serif',
                  transition: 'background-color 0.2s',
                }}
                onMouseOver={(e) => (e.currentTarget.style.backgroundColor = '#4f5fd9')}
                onMouseOut={(e) => (e.currentTarget.style.backgroundColor = '#6172f3')}
              >
                Reload Page
              </button>

              <button
                onClick={this.handleReset}
                style={{
                  padding: '10px 20px',
                  backgroundColor: '#ffffff',
                  color: '#636466',
                  border: '1px solid #e7e7e9',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  fontFamily: 'Inter, sans-serif',
                  transition: 'all 0.2s',
                }}
                onMouseOver={(e) => {
                  e.currentTarget.style.backgroundColor = '#f9fafb';
                  e.currentTarget.style.borderColor = '#d1d5db';
                }}
                onMouseOut={(e) => {
                  e.currentTarget.style.backgroundColor = '#ffffff';
                  e.currentTarget.style.borderColor = '#e7e7e9';
                }}
              >
                Try Again
              </button>
            </div>

            {/* Support Link */}
            <p
              style={{
                fontSize: '13px',
                color: '#9ca3af',
                marginTop: '24px',
                fontFamily: 'Inter, sans-serif',
              }}
            >
              If this problem persists,{' '}
              <a
                href="/support"
                style={{
                  color: '#6172f3',
                  textDecoration: 'none',
                  fontWeight: 500,
                }}
              >
                contact support
              </a>
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

