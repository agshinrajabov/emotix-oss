'use client';

import React from 'react';
import { X } from 'lucide-react';

interface VideoModalProps {
  video: {
    title: string;
    duration: string;
    description: string;
    url: string;
  } | null;
  onClose: () => void;
}

export function VideoModal({ video, onClose }: VideoModalProps) {
  if (!video) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.8)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '20px',
      }}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          maxWidth: '900px',
          width: '100%',
          maxHeight: '90vh',
          overflow: 'hidden',
          position: 'relative',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          padding: '20px 24px',
          borderBottom: '1px solid #e7e7e9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <div>
            <h3 style={{
              fontSize: '18px',
              fontWeight: 600,
              fontFamily: 'Inter, sans-serif',
              color: '#0f1013',
              margin: '0 0 4px 0',
            }}>
              {video.title}
            </h3>
            <p style={{
              fontSize: '14px',
              fontWeight: 400,
              fontFamily: 'Inter, sans-serif',
              color: '#636466',
              margin: 0,
            }}>
              Duration: {video.duration}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              backgroundColor: 'transparent',
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
            className="button-hover"
          >
            <X style={{ width: '20px', height: '20px', color: '#636466' }} />
          </button>
        </div>

        {/* Video Content */}
        <div style={{
          aspectRatio: '16/9',
          backgroundColor: '#000000',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          {/* Placeholder for video player */}
          <div style={{
            textAlign: 'center',
            color: '#ffffff',
          }}>
            <div style={{
              width: '80px',
              height: '80px',
              borderRadius: '50%',
              backgroundColor: 'rgba(97, 114, 243, 0.9)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="32"
                height="32"
                viewBox="0 0 24 24"
                fill="#ffffff"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
            </div>
            <p style={{
              fontSize: '16px',
              fontFamily: 'Inter, sans-serif',
              margin: '0 0 8px 0',
            }}>
              Video Player Placeholder
            </p>
            <p style={{
              fontSize: '14px',
              fontFamily: 'Inter, sans-serif',
              opacity: 0.7,
            }}>
              {video.description}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
