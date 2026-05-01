'use client';

import React from 'react';

interface DeviceFrameProps {
  deviceType: 'mobile' | 'tablet' | 'desktop';
  children: React.ReactNode;
  darkMode?: boolean;
  className?: string;
}

/**
 * DeviceFrame Component
 * Wraps content in a realistic device frame
 * Used for previewing UI designs in context
 */
export function DeviceFrame({ deviceType, children, darkMode = false, className = '' }: DeviceFrameProps) {
  switch (deviceType) {
    case 'mobile':
      return <IPhoneFrame darkMode={darkMode} className={className}>{children}</IPhoneFrame>;
    case 'tablet':
      return <IPadFrame darkMode={darkMode} className={className}>{children}</IPadFrame>;
    case 'desktop':
      return <MacBookFrame darkMode={darkMode} className={className}>{children}</MacBookFrame>;
    default:
      return <>{children}</>;
  }
}

/**
 * iPhone 15 Pro Frame
 * Dynamic Island style
 */
function IPhoneFrame({ children, darkMode, className }: { children: React.ReactNode; darkMode?: boolean; className?: string }) {
  const frameColor = darkMode ? '#1c1c1e' : '#f5f5f7';
  const bezelbColor = darkMode ? '#000' : '#1d1d1f';
  
  return (
    <div className={`relative inline-block ${className}`}>
      {/* Phone Body */}
      <div 
        className="relative rounded-[48px] p-3 shadow-2xl"
        style={{ 
          background: bezelbColor,
          boxShadow: darkMode 
            ? '0 25px 50px -12px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255,255,255,0.1)'
            : '0 25px 50px -12px rgba(0, 0, 0, 0.25), inset 0 1px 0 rgba(255,255,255,0.2)',
        }}
      >
        {/* Side Buttons */}
        <div 
          className="absolute left-[-3px] top-[110px] w-[3px] h-[35px] rounded-l-sm"
          style={{ background: bezelbColor }}
        />
        <div 
          className="absolute left-[-3px] top-[160px] w-[3px] h-[65px] rounded-l-sm"
          style={{ background: bezelbColor }}
        />
        <div 
          className="absolute left-[-3px] top-[235px] w-[3px] h-[65px] rounded-l-sm"
          style={{ background: bezelbColor }}
        />
        <div 
          className="absolute right-[-3px] top-[160px] w-[3px] h-[90px] rounded-r-sm"
          style={{ background: bezelbColor }}
        />
        
        {/* Screen */}
        <div 
          className="relative overflow-hidden rounded-[40px]"
          style={{ 
            backgroundColor: frameColor,
            width: '280px',
            height: '606px',
          }}
        >
          {/* Dynamic Island */}
          <div 
            className="absolute top-[12px] left-1/2 -translate-x-1/2 w-[100px] h-[32px] rounded-full z-20"
            style={{ background: '#000' }}
          />
          
          {/* Content Area */}
          <div className="w-full h-full overflow-hidden">
            {children}
          </div>
          
          {/* Home Indicator */}
          <div 
            className="absolute bottom-[8px] left-1/2 -translate-x-1/2 w-[120px] h-[4px] rounded-full z-20"
            style={{ background: darkMode ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.2)' }}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * iPad Pro Frame
 * Modern thin bezel style
 */
function IPadFrame({ children, darkMode, className }: { children: React.ReactNode; darkMode?: boolean; className?: string }) {
  const frameColor = darkMode ? '#1c1c1e' : '#f5f5f7';
  const bezelbColor = darkMode ? '#000' : '#1d1d1f';
  
  return (
    <div className={`relative inline-block ${className}`}>
      {/* iPad Body */}
      <div 
        className="relative rounded-[24px] p-3 shadow-2xl"
        style={{ 
          background: bezelbColor,
          boxShadow: darkMode 
            ? '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
            : '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        }}
      >
        {/* Screen */}
        <div 
          className="relative overflow-hidden rounded-[16px]"
          style={{ 
            backgroundColor: frameColor,
            width: '600px',
            height: '860px',
          }}
        >
          {/* Front Camera */}
          <div 
            className="absolute top-[16px] left-1/2 -translate-x-1/2 w-[8px] h-[8px] rounded-full z-20"
            style={{ background: '#333' }}
          />
          
          {/* Content Area */}
          <div className="w-full h-full overflow-hidden">
            {children}
          </div>
          
          {/* Home Indicator */}
          <div 
            className="absolute bottom-[8px] left-1/2 -translate-x-1/2 w-[140px] h-[4px] rounded-full z-20"
            style={{ background: darkMode ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.2)' }}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * MacBook Pro Frame
 * Modern M-series style
 */
function MacBookFrame({ children, darkMode, className }: { children: React.ReactNode; darkMode?: boolean; className?: string }) {
  const frameColor = darkMode ? '#1c1c1e' : '#f5f5f7';
  const bezelbColor = darkMode ? '#000' : '#1d1d1f';
  const bodyColor = darkMode ? '#2c2c2e' : '#e5e5e7';
  
  return (
    <div className={`relative inline-block ${className}`}>
      {/* Screen Assembly */}
      <div 
        className="relative rounded-t-[16px] p-[8px] pb-[16px]"
        style={{ 
          background: bezelbColor,
          boxShadow: darkMode 
            ? '0 -4px 20px rgba(0, 0, 0, 0.3)'
            : '0 -4px 20px rgba(0, 0, 0, 0.1)',
        }}
      >
        {/* Notch/Camera */}
        <div className="absolute top-[0px] left-1/2 -translate-x-1/2 flex items-center justify-center">
          <div 
            className="w-[180px] h-[24px] rounded-b-[12px] flex items-center justify-center"
            style={{ background: bezelbColor }}
          >
            <div 
              className="w-[8px] h-[8px] rounded-full"
              style={{ background: '#333' }}
            />
          </div>
        </div>
        
        {/* Screen */}
        <div 
          className="relative overflow-hidden rounded-[8px]"
          style={{ 
            backgroundColor: frameColor,
            width: '900px',
            height: '563px',
          }}
        >
          {/* Content Area */}
          <div className="w-full h-full overflow-hidden">
            {children}
          </div>
        </div>
      </div>
      
      {/* Bottom Hinge */}
      <div 
        className="relative h-[16px] rounded-b-[4px]"
        style={{ 
          background: `linear-gradient(to bottom, ${bezelbColor}, ${bodyColor})`,
        }}
      />
      
      {/* Base/Keyboard Area (simplified) */}
      <div 
        className="relative h-[10px] rounded-b-[12px] mx-[40px]"
        style={{ 
          background: bodyColor,
          boxShadow: darkMode 
            ? '0 4px 12px rgba(0, 0, 0, 0.3)'
            : '0 4px 12px rgba(0, 0, 0, 0.1)',
        }}
      >
        {/* Notch indent */}
        <div 
          className="absolute top-0 left-1/2 -translate-x-1/2 w-[200px] h-[4px] rounded-b-[4px]"
          style={{ background: darkMode ? '#1a1a1a' : '#d5d5d7' }}
        />
      </div>
    </div>
  );
}

/**
 * Get device dimensions for scaling calculations
 */
export function getDeviceDimensions(deviceType: 'mobile' | 'tablet' | 'desktop') {
  switch (deviceType) {
    case 'mobile':
      return { width: 280, height: 606, frameWidth: 306, frameHeight: 632 };
    case 'tablet':
      return { width: 600, height: 860, frameWidth: 626, frameHeight: 886 };
    case 'desktop':
      return { width: 900, height: 563, frameWidth: 916, frameHeight: 605 };
    default:
      return { width: 280, height: 606, frameWidth: 306, frameHeight: 632 };
  }
}

