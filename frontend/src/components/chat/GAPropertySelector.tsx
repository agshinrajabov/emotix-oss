'use client';

import { useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BarChart3, Check, X } from 'lucide-react';

interface GAPropertySelectorProps {
  mode: 'not_connected' | 'selecting_property';
  properties: Array<{ propertyId: string; propertyName: string }>;
  selectedPropertyId: string | null;
  integrationId: string | null;
  onConnect: () => void;
  onSelectProperty: (propertyId: string, propertyName: string) => void;
  onClose: () => void;
}

export function GAPropertySelector({
  mode,
  properties,
  selectedPropertyId,
  integrationId: _integrationId,
  onConnect,
  onSelectProperty,
  onClose,
}: GAPropertySelectorProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  // Close on Escape
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    },
    [onClose]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // Close on click outside
  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    window.addEventListener('mousedown', handleMouseDown);
    return () => window.removeEventListener('mousedown', handleMouseDown);
  }, [onClose]);

  return (
    <AnimatePresence>
      <motion.div
        ref={panelRef}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
        style={{
          position: 'absolute',
          bottom: '100%',
          left: 0,
          marginBottom: 8,
          maxWidth: 400,
          width: '100%',
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--whisper)',
          borderRadius: 12,
          boxShadow: '0 4px 16px rgba(0,0,0,0.08), 0 0 0 1px rgba(0,0,0,0.02)',
          zIndex: 100,
          overflow: 'hidden',
        }}
      >
        {mode === 'not_connected' ? (
          <NotConnectedView onConnect={onConnect} onClose={onClose} />
        ) : (
          <PropertyListView
            properties={properties}
            selectedPropertyId={selectedPropertyId}
            onSelectProperty={onSelectProperty}
            onClose={onClose}
          />
        )}
      </motion.div>
    </AnimatePresence>
  );
}

function NotConnectedView({
  onConnect,
  onClose,
}: {
  onConnect: () => void;
  onClose: () => void;
}) {
  return (
    <div style={{ padding: 20 }}>
      {/* Header with close button */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              backgroundColor: 'rgba(245, 158, 11, 0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <BarChart3 size={18} style={{ color: '#f59e0b' }} />
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>
              Google Analytics
            </div>
            <div style={{ fontSize: 12, color: 'var(--stone)', marginTop: 2 }}>
              Connect your account to add analytics context
            </div>
          </div>
        </div>
        <button
          onClick={onClose}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: 4,
            borderRadius: 6,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--stone)',
            flexShrink: 0,
          }}
        >
          <X size={16} />
        </button>
      </div>

      {/* Connect button */}
      <button
        onClick={onConnect}
        style={{
          width: '100%',
          padding: '10px 16px',
          backgroundColor: '#f59e0b',
          color: '#ffffff',
          border: 'none',
          borderRadius: 8,
          fontSize: 13,
          fontWeight: 600,
          cursor: 'pointer',
          transition: 'background-color 0.15s',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLButtonElement).style.backgroundColor = '#d97706';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLButtonElement).style.backgroundColor = '#f59e0b';
        }}
      >
        <BarChart3 size={14} />
        Connect Google Analytics
      </button>
    </div>
  );
}

function PropertyListView({
  properties,
  selectedPropertyId,
  onSelectProperty,
  onClose,
}: {
  properties: Array<{ propertyId: string; propertyName: string }>;
  selectedPropertyId: string | null;
  onSelectProperty: (propertyId: string, propertyName: string) => void;
  onClose: () => void;
}) {
  return (
    <div>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 16px',
          borderBottom: '1px solid var(--whisper)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <BarChart3 size={16} style={{ color: '#f59e0b' }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
            Select Property
          </span>
        </div>
        <button
          onClick={onClose}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: 4,
            borderRadius: 6,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--stone)',
          }}
        >
          <X size={16} />
        </button>
      </div>

      {/* Property list */}
      <div style={{ maxHeight: 240, overflowY: 'auto', padding: 4 }}>
        {properties.length === 0 ? (
          <div
            style={{
              padding: '16px 12px',
              textAlign: 'center',
              fontSize: 13,
              color: 'var(--stone)',
            }}
          >
            No properties found
          </div>
        ) : (
          properties.map((property) => {
            const isSelected = property.propertyId === selectedPropertyId;

            return (
              <button
                key={property.propertyId}
                onClick={() => onSelectProperty(property.propertyId, property.propertyName)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  border: 'none',
                  borderRadius: 8,
                  backgroundColor: isSelected
                    ? 'rgba(245, 158, 11, 0.1)'
                    : 'transparent',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'background-color 0.1s',
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) {
                    (e.currentTarget as HTMLButtonElement).style.backgroundColor =
                      'rgba(245, 158, 11, 0.05)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) {
                    (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent';
                  }
                }}
              >
                {/* Property icon */}
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    backgroundColor: isSelected
                      ? 'rgba(245, 158, 11, 0.15)'
                      : 'rgba(245, 158, 11, 0.08)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <BarChart3
                    size={14}
                    style={{ color: isSelected ? '#d97706' : '#f59e0b' }}
                  />
                </div>

                {/* Property name */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: isSelected ? 600 : 500,
                      color: 'var(--ink)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {property.propertyName}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: 'var(--stone)',
                      marginTop: 1,
                    }}
                  >
                    {property.propertyId}
                  </div>
                </div>

                {/* Check icon for selected */}
                {isSelected && (
                  <Check
                    size={16}
                    style={{ color: '#f59e0b', flexShrink: 0 }}
                  />
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
