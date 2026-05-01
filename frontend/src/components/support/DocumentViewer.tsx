'use client';

import React from 'react';
import { ArrowLeft } from 'lucide-react';

interface DocumentViewerProps {
  doc: {
    title: string;
    category: string;
    description?: string;
    content?: string;
    url?: string;
  } | null;
  onBack: () => void;
}

export function DocumentViewer({ doc, onBack }: DocumentViewerProps) {
  if (!doc) return null;

  const content = doc.content || `
# ${doc.title}

This documentation is coming soon. Please check back later for detailed information about ${doc.title}.

For immediate assistance, please contact our support team.
  `;

  // Parse inline markdown (bold text)
  const parseInlineMarkdown = (text: string) => {
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    const boldRegex = /\*\*(.*?)\*\*/g;
    let match;

    while ((match = boldRegex.exec(text)) !== null) {
      // Add text before bold
      if (match.index > lastIndex) {
        parts.push(text.substring(lastIndex, match.index));
      }
      // Add bold text
      parts.push(
        <strong key={match.index} style={{ fontWeight: 600, color: '#0f1013' }}>
          {match[1]}
        </strong>
      );
      lastIndex = match.index + match[0].length;
    }

    // Add remaining text
    if (lastIndex < text.length) {
      parts.push(text.substring(lastIndex));
    }

    return parts.length > 0 ? parts : text;
  };

  // Group consecutive list items
  const renderContent = () => {
    const lines = content.split('\n');
    const elements: React.ReactNode[] = [];
    let listItems: string[] = [];
    let listIndex = 0;

    const flushList = () => {
      if (listItems.length > 0) {
        elements.push(
          <ul key={`list-${listIndex++}`} style={{
            margin: '12px 0',
            paddingLeft: '24px',
            listStyleType: 'disc',
          }}>
            {listItems.map((item, idx) => (
              <li key={idx} style={{
                margin: '6px 0',
                color: '#636466',
                lineHeight: '1.6',
              }}>
                {parseInlineMarkdown(item)}
              </li>
            ))}
          </ul>
        );
        listItems = [];
      }
    };

    lines.forEach((line, index) => {
      // Headers
      if (line.startsWith('# ')) {
        flushList();
        elements.push(
          <h1 key={index} style={{
            fontSize: '28px',
            fontWeight: 600,
            margin: '0 0 24px 0',
            color: '#0f1013',
          }}>
            {parseInlineMarkdown(line.replace('# ', ''))}
          </h1>
        );
      } else if (line.startsWith('## ')) {
        flushList();
        elements.push(
          <h2 key={index} style={{
            fontSize: '20px',
            fontWeight: 600,
            margin: '24px 0 16px 0',
            color: '#0f1013',
          }}>
            {parseInlineMarkdown(line.replace('## ', ''))}
          </h2>
        );
      } else if (line.startsWith('### ')) {
        flushList();
        elements.push(
          <h3 key={index} style={{
            fontSize: '16px',
            fontWeight: 600,
            margin: '16px 0 12px 0',
            color: '#0f1013',
          }}>
            {parseInlineMarkdown(line.replace('### ', ''))}
          </h3>
        );
      }
      // List items
      else if (line.match(/^[\s]*[-*]\s/)) {
        const cleanedLine = line.replace(/^[\s]*[-*]\s/, '');
        listItems.push(cleanedLine);
      }
      // Empty lines
      else if (line.trim() === '') {
        flushList();
        elements.push(<div key={index} style={{ height: '12px' }} />);
      }
      // Regular paragraphs
      else {
        flushList();
        elements.push(
          <p key={index} style={{
            margin: '8px 0',
            color: '#636466',
            lineHeight: '1.7',
          }}>
            {parseInlineMarkdown(line)}
          </p>
        );
      }
    });

    flushList(); // Flush any remaining list items
    return elements;
  };

  return (
    <div style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      backgroundColor: '#ffffff',
    }}>
      {/* Header with Back Button */}
      <div style={{
        padding: '20px 32px',
        borderBottom: '1px solid #e7e7e9',
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
      }}>
        <button
          onClick={onBack}
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '8px',
            backgroundColor: '#f9fafb',
            border: '1px solid #e7e7e9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
          className="button-hover"
        >
          <ArrowLeft style={{ width: '20px', height: '20px', color: '#636466' }} />
        </button>
        <div style={{ flex: 1 }}>
          <p style={{
            fontSize: '12px',
            fontWeight: 500,
            fontFamily: 'Inter, sans-serif',
            color: '#6172f3',
            margin: '0 0 4px 0',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
          }}>
            {doc.category}
          </p>
          <h1 style={{
            fontSize: '24px',
            fontWeight: 600,
            fontFamily: 'Inter, sans-serif',
            color: '#0f1013',
            margin: doc.description ? '0 0 4px 0' : 0,
          }}>
            {doc.title}
          </h1>
          {doc.description && (
            <p style={{
              fontSize: '14px',
              fontWeight: 400,
              fontFamily: 'Inter, sans-serif',
              color: '#636466',
              margin: 0,
            }}>
              {doc.description}
            </p>
          )}
        </div>
      </div>

      {/* Document Content */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '32px',
      }}>
        <div style={{
          maxWidth: '800px',
          margin: '0 auto',
        }}>
          <div style={{
            fontFamily: 'Inter, sans-serif',
            fontSize: '15px',
            lineHeight: '1.7',
            color: '#0f1013',
          }}>
            {renderContent()}
          </div>
        </div>
      </div>
    </div>
  );
}
