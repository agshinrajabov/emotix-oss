'use client';

import { useEffect, useState } from 'react';
import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import '@/styles/product-tour.css'; // Custom Emotix design system
import { useOnboarding } from '@/lib/store/onboardingStore';

const TOUR_STORAGE_KEY = 'emotix-tour-completed';

interface ProductTourProps {
  workspacesCount?: number;
}

export function ProductTour({ workspacesCount }: ProductTourProps) {
  const { state, fetchState, skipOnboarding } = useOnboarding();
  const [tourStarted, setTourStarted] = useState(false);

  useEffect(() => {
    // Fetch onboarding state
    fetchState();
  }, [fetchState]);

  useEffect(() => {
    // 🔍 DEBUG: Log all conditions
    console.log('🎯 ProductTour Check:', {
      workspacesCount,
      state,
      tourStarted,
      localStorage: localStorage.getItem(TOUR_STORAGE_KEY),
    });

    // Check if tour was explicitly skipped/completed
    const tourCompleted = localStorage.getItem(TOUR_STORAGE_KEY);
    if (tourCompleted === 'true') {
      console.log('❌ Tour already completed (localStorage)');
      return;
    }
    
    // Only show tour if not completed/skipped and user has no agents/projects
    if (!state) {
      console.log('⏳ State not loaded yet');
      return;
    }
    
    if (state.completed || state.skipped) {
      console.log('❌ Tour already completed/skipped (backend)');
      return;
    }
    
    // 🔥 NEW: Only show tour AFTER user has at least 1 workspace
    // This prevents tour from showing before "Create Workspace" step
    if (!workspacesCount || workspacesCount === 0) {
      console.log('⏳ Waiting for workspace creation... (count:', workspacesCount, ')');
      return;
    }
    
    // Prevent duplicate tours
    if (tourStarted) {
      console.log('⏭️ Tour already started');
      return;
    }
    
    console.log('✅ All conditions met! Starting tour in 2 seconds...');
    
    // Wait a bit for page to fully render and workspace UI to update
    const timer = setTimeout(() => {
      console.log('🚀 STARTING TOUR NOW!');
      setTourStarted(true);
      startTour();
    }, 2000); // Increased from 1s to 2s to ensure workspace UI is ready

    return () => clearTimeout(timer);
  }, [state, workspacesCount, tourStarted]); // 🔥 Added tourStarted back to prevent duplicate timers

  const startTour = () => {
    const driverObj = driver({
      showProgress: true,
      showButtons: ['next', 'previous', 'close'],
      progressText: '{{current}} of {{total}}',
      nextBtnText: 'Next',
      prevBtnText: 'Previous',
      doneBtnText: 'Done',
      steps: [
        {
          element: '[data-tour="workspace"]',
          popover: {
            title: '👋 Welcome to Emotix!',
            description: 'Let me show you around. This is your main workspace where all the magic happens.',
            side: 'bottom',
            align: 'start'
          }
        },
        {
          element: '[data-tour="create-agent"]',
          popover: {
            title: '🤖 Create AI Agents',
            description: 'Click here to create your first AI agent. Agents are your virtual teammates that handle tasks automatically.',
            side: 'right',
            align: 'start'
          }
        },
        {
          element: '[data-tour="projects"]',
          popover: {
            title: '📁 Projects',
            description: 'Switch to Projects tab to create your first project and assign tasks to your agents.',
            side: 'right',
            align: 'start'
          }
        },
        {
          element: '[data-tour="deliverables"]',
          popover: {
            title: '📊 Deliverables',
            description: 'Once agents complete tasks, you\'ll find all research reports, wireframes, and other deliverables here.',
            side: 'right',
            align: 'start'
          }
        },
        {
          element: '[data-tour="background-agents"]',
          popover: {
            title: '👥 Background Agents',
            description: 'View and manage all your AI agents here. See their status, tasks, and performance.',
            side: 'right',
            align: 'start'
          }
        },
      ],
      onDestroyStarted: () => {
        // User closed the tour - mark as skipped permanently
        localStorage.setItem(TOUR_STORAGE_KEY, 'true');
        skipOnboarding();
        driverObj.destroy();
      },
      onDestroyed: () => {
        // Tour completed - mark as completed permanently
        const completedAllSteps = driverObj.getActiveIndex() === (driverObj.getConfig().steps?.length || 0) - 1;
        if (completedAllSteps) {
          localStorage.setItem(TOUR_STORAGE_KEY, 'true');
          skipOnboarding();
        }
      },
    });

    driverObj.drive();
  };

  return null; // No UI - just drives the tour
}

