'use client';

import { useEffect, useState } from 'react';
import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import '@/styles/product-tour.css'; // Custom Emotix design system
import { useOnboarding } from '@/lib/store/onboardingStore';

const TOUR_STORAGE_KEY = 'emotix-tour-completed';
const TOUR_START_DELAY_MS = 2000;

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
    // Skip the tour if it was previously completed or dismissed
    if (localStorage.getItem(TOUR_STORAGE_KEY) === 'true') return;
    if (!state) return;
    if (state.completed || state.skipped) return;

    // Wait for at least one workspace to exist so the tour can highlight it
    if (!workspacesCount || workspacesCount === 0) return;

    // Prevent duplicate tours
    if (tourStarted) return;

    // Wait for layout to settle before driving the user through the UI
    const timer = setTimeout(() => {
      setTourStarted(true);
      startTour();
    }, TOUR_START_DELAY_MS);

    return () => clearTimeout(timer);
  }, [state, workspacesCount, tourStarted]);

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

