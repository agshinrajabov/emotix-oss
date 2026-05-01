import { useState, useEffect, useRef, useCallback } from 'react';
import { getStageInfo, getStageGroupIndex, type StageInfo } from '@/lib/utils/progressStageMap';

interface SmoothedProgressInput {
  percentage?: number;
  stage?: string;
}

interface SmoothedProgressOutput {
  smoothedProgress: number;
  currentStageInfo: StageInfo;
  stageGroupIndex: number;
  isComplete: boolean;
}

const IDLE_DRIFT_RATE = 0.1; // % per second when no updates
const ANIMATION_SPEED = 0.02; // fraction per frame to close gap
const MIN_PROGRESS = 1; // never show 0

export function useSmoothedProgress(input: SmoothedProgressInput): SmoothedProgressOutput {
  const { percentage, stage } = input;
  const stageInfo = getStageInfo(stage);
  const stageGroupIndex = getStageGroupIndex(stageInfo.group);

  const [smoothedProgress, setSmoothedProgress] = useState(MIN_PROGRESS);
  const targetRef = useRef(MIN_PROGRESS);
  const currentRef = useRef(MIN_PROGRESS);
  const lastUpdateRef = useRef(Date.now());
  const rafRef = useRef<number | null>(null);

  // Compute target: max of raw percentage and stage-estimated progress (never decrease)
  useEffect(() => {
    const rawTarget = Math.max(
      percentage ?? 0,
      stageInfo.estimatedProgress,
      targetRef.current // never decrease
    );
    targetRef.current = Math.min(rawTarget, 100);
    lastUpdateRef.current = Date.now();
  }, [percentage, stageInfo.estimatedProgress]);

  // Animation loop
  const animate = useCallback(() => {
    const now = Date.now();
    const target = targetRef.current;
    const current = currentRef.current;

    // Idle drift: if target hasn't changed recently, creep forward slowly
    const timeSinceUpdate = (now - lastUpdateRef.current) / 1000;
    if (timeSinceUpdate > 2 && current < 95) {
      const drift = IDLE_DRIFT_RATE * (1 / 60); // per frame at 60fps
      targetRef.current = Math.min(target + drift, 95);
    }

    // Accelerating ease: faster when closer to 100%
    const gap = targetRef.current - current;
    if (Math.abs(gap) < 0.05) {
      currentRef.current = targetRef.current;
    } else {
      // Accelerate the last 20%: use a stronger lerp factor
      const speedMultiplier = current > 80 ? 2.5 : current > 60 ? 1.5 : 1;
      const step = gap * ANIMATION_SPEED * speedMultiplier;
      currentRef.current = current + Math.max(step, 0.01);
    }

    // Clamp and never go backwards
    currentRef.current = Math.max(currentRef.current, current);
    currentRef.current = Math.min(currentRef.current, 100);

    setSmoothedProgress(currentRef.current);

    if (currentRef.current < 100) {
      rafRef.current = requestAnimationFrame(animate);
    }
  }, []);

  useEffect(() => {
    rafRef.current = requestAnimationFrame(animate);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [animate]);

  // Reset when stage becomes completed
  const isComplete = stage === 'completed' || (percentage !== undefined && percentage >= 100);

  return {
    smoothedProgress: isComplete ? 100 : Math.round(smoothedProgress * 10) / 10,
    currentStageInfo: stageInfo,
    stageGroupIndex,
    isComplete,
  };
}
