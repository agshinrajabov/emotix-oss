'use client';

import { memo, useState } from 'react';
import { Play, Pause, Square, Save, RefreshCw, RotateCcw } from 'lucide-react';
import styles from './FlowControlPanel.module.css';

export interface FlowControlPanelProps {
    status: 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'stopped';
    onPause?: () => void;
    onResume?: (feedback?: string) => void;
    onStop?: () => void;
    onSave?: () => void;
    onRestart?: () => void;
    onStart?: () => void;
    onReset?: () => Promise<void>;
    isStarting?: boolean;
    allNodesCompleted?: boolean;
}

export const FlowControlPanel = memo(function FlowControlPanel({
    status,
    onPause,
    onResume,
    onStop,
    onSave,
    onRestart: _onRestart,
    onStart,
    onReset,
    isStarting = false,
    allNodesCompleted: _allNodesCompleted = false,
}: FlowControlPanelProps) {
    const [showFeedback, setShowFeedback] = useState(false);
    const [feedback, setFeedback] = useState('');
    const [isResetting, setIsResetting] = useState(false);

    const handleResume = () => {
        onResume?.(feedback || undefined);
        setFeedback('');
        setShowFeedback(false);
    };

    const handleStart = () => {
        if (isStarting) return;

        if (status === 'pending' && onStart) {
            onStart();
        } else if (onResume) {
            if (status === 'paused') setShowFeedback(true);
            else onResume();
        }
    }

    const handleRunAgain = async () => {
        if (isResetting || !onReset || !onStart) return;
        setIsResetting(true);
        try {
            await onReset();
            // Small delay to let the reset complete
            setTimeout(() => {
                onStart();
                setIsResetting(false);
            }, 300);
        } catch (err) {
            console.error('Failed to reset workflow:', err);
            setIsResetting(false);
        }
    };

    const isRunning = status === 'running';
    const isPaused = status === 'paused';
    const isComplete = status === 'completed' || status === 'failed' || status === 'stopped';

    return (
        <div className={styles.controlPanel}>
            {/* Resume/Start Button */}
            {(isPaused || status === 'pending') && (
                <button
                    className={`${styles.controlButton} ${styles.resumeButton}`}
                    onClick={handleStart}
                    disabled={isStarting}
                    style={{ opacity: isStarting ? 0.7 : 1, cursor: isStarting ? 'not-allowed' : 'pointer' }}
                    title={isPaused ? 'Resume workflow' : 'Start workflow'}
                >
                    {isStarting ? <RefreshCw className={styles.spin} size={18} /> : <Play size={18} />}
                    <span>{isPaused ? 'Resume' : (isStarting ? 'Starting...' : 'Start')}</span>
                </button>
            )}

            {/* Pause Button */}
            {isRunning && onPause && (
                <button
                    className={`${styles.controlButton} ${styles.pauseButton}`}
                    onClick={onPause}
                    title="Pause workflow"
                >
                    <Pause size={18} />
                    <span>Pause</span>
                </button>
            )}

            {/* Stop Button */}
            {(isRunning || isPaused) && onStop && (
                <button
                    className={`${styles.controlButton} ${styles.stopButton}`}
                    onClick={onStop}
                    title="Stop workflow"
                >
                    <Square size={18} />
                    <span>Stop</span>
                </button>
            )}

            {/* Run Again Button - for completed/stopped/failed workflows */}
            {isComplete && onReset && onStart && (
                <button
                    className={`${styles.controlButton} ${styles.restartButton}`}
                    onClick={handleRunAgain}
                    disabled={isResetting}
                    title="Reset all nodes and run workflow again"
                >
                    {isResetting ? <RefreshCw className={styles.spin} size={18} /> : <RotateCcw size={18} />}
                    <span>{isResetting ? 'Resetting...' : 'Run Again'}</span>
                </button>
            )}

            {/* Save Button (for editable mode) */}
            {onSave && (
                <button
                    className={`${styles.controlButton} ${styles.saveButton}`}
                    onClick={onSave}
                    title="Save workflow template"
                >
                    <Save size={18} />
                    <span>Save</span>
                </button>
            )}

            {/* Feedback Modal for Resume */}
            {showFeedback && (
                <div className={styles.feedbackOverlay}>
                    <div className={styles.feedbackModal}>
                        <h3>Resume Workflow</h3>
                        <p>Add optional feedback for the next agent:</p>
                        <textarea
                            className={styles.feedbackInput}
                            placeholder="Enter your feedback here... (optional)"
                            value={feedback}
                            onChange={e => setFeedback(e.target.value)}
                            rows={3}
                        />
                        <div className={styles.feedbackActions}>
                            <button
                                className={styles.cancelButton}
                                onClick={() => {
                                    setShowFeedback(false);
                                    setFeedback('');
                                }}
                            >
                                Cancel
                            </button>
                            <button className={styles.confirmButton} onClick={handleResume}>
                                Resume
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
});

export default FlowControlPanel;
