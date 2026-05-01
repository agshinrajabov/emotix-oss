'use client';

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  getNotificationPreferences, 
  updateNotificationPreferences, 
  NotificationPreferences as NotificationPrefsType 
} from '@/lib/api/profile';
import { Mail, Bell, Moon } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { toast } from 'sonner';

export function NotificationPreferences() {
  const queryClient = useQueryClient();
  const [preferences, setPreferences] = useState<NotificationPrefsType | null>(null);

  // Fetch preferences
  const { data: fetchedPreferences, isLoading } = useQuery({
    queryKey: ['notificationPreferences'],
    queryFn: getNotificationPreferences,
  });

  // Update preferences mutation
  const updateMutation = useMutation({
    mutationFn: updateNotificationPreferences,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notificationPreferences'] });
      toast.success('Notification preferences updated successfully!');
    },
    onError: (error: any) => {
      toast.error('Failed to update preferences', {
        description: error?.response?.data?.error || 'Please try again later.',
      });
    },
  });

  // Initialize local state when data is fetched
  useEffect(() => {
    if (fetchedPreferences) {
      setPreferences(fetchedPreferences);
    }
  }, [fetchedPreferences]);

  const handleToggle = (section: 'email' | 'inApp', key: string) => {
    if (!preferences) return;

    setPreferences({
      ...preferences,
      [section]: {
        ...preferences[section],
        [key]: !(preferences[section] as any)[key],
      },
    });
  };

  const handleQuietHoursToggle = () => {
    if (!preferences) return;
    setPreferences({
      ...preferences,
      quietHours: {
        ...preferences.quietHours,
        enabled: !preferences.quietHours.enabled,
      },
    });
  };

  const handleQuietHoursChange = (field: 'start' | 'end', value: string) => {
    if (!preferences) return;
    setPreferences({
      ...preferences,
      quietHours: {
        ...preferences.quietHours,
        [field]: value,
      },
    });
  };

  const handleSave = () => {
    if (preferences) {
      updateMutation.mutate(preferences);
    }
  };

  const handleReset = () => {
    if (fetchedPreferences) {
      setPreferences(fetchedPreferences);
    }
  };

  if (isLoading || !preferences) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '48px' }}>
        <InlineSpinner size="md" />
      </div>
    );
  }

  const hasChanges = JSON.stringify(preferences) !== JSON.stringify(fetchedPreferences);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      {/* Email Notifications */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              backgroundColor: '#f9fafb',
              border: '1px solid #e7e7e9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Mail style={{ width: '20px', height: '20px', color: '#6172f3' }} />
          </div>
          <div>
            <h3
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '16px',
                fontWeight: 600,
                lineHeight: '24px',
                color: '#0f1013',
                margin: 0,
              }}
            >
              Email Notifications
            </h3>
            <p
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '14px',
                fontWeight: 400,
                lineHeight: '20px',
                color: '#636466',
                margin: 0,
              }}
            >
              Receive notifications via email
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {[
            { key: 'agentActivities', label: 'Agent Activities', description: 'Get notified when agents complete tasks or need attention' },
            { key: 'taskCompletions', label: 'Task Completions', description: 'Notifications when tasks are marked as complete' },
            { key: 'approvalRequests', label: 'Approval Requests', description: 'When agents request your approval for decisions' },
            { key: 'projectUpdates', label: 'Project Updates', description: 'Major milestones and project status changes' },
            { key: 'weeklySummary', label: 'Weekly Summary', description: 'Get a weekly digest of your workspace activity' },
            { key: 'billingAlerts', label: 'Billing Alerts', description: 'Payment confirmations and billing issues' },
          ].map((item) => (
            <div
              key={item.key}
              style={{
                padding: '16px',
                backgroundColor: '#ffffff',
                border: '1px solid #e7e7e9',
                borderRadius: '12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ flex: 1 }}>
                <p
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '14px',
                    fontWeight: 500,
                    lineHeight: '20px',
                    color: '#0f1013',
                    margin: '0 0 4px 0',
                  }}
                >
                  {item.label}
                </p>
                <p
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '13px',
                    fontWeight: 400,
                    lineHeight: '18px',
                    color: '#636466',
                    margin: 0,
                  }}
                >
                  {item.description}
                </p>
              </div>
              <button
                onClick={() => handleToggle('email', item.key)}
                style={{
                  width: '44px',
                  height: '24px',
                  borderRadius: '12px',
                  backgroundColor: preferences.email[item.key as keyof typeof preferences.email] ? '#6172f3' : '#e7e7e9',
                  border: 'none',
                  cursor: 'pointer',
                  position: 'relative',
                  transition: 'all 0.2s',
                  flexShrink: 0,
                  marginLeft: '16px',
                }}
              >
                <div
                  style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    backgroundColor: '#ffffff',
                    position: 'absolute',
                    top: '3px',
                    left: preferences.email[item.key as keyof typeof preferences.email] ? '23px' : '3px',
                    transition: 'all 0.2s',
                  }}
                />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* In-App Notifications */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              backgroundColor: '#f9fafb',
              border: '1px solid #e7e7e9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Bell style={{ width: '20px', height: '20px', color: '#6172f3' }} />
          </div>
          <div>
            <h3
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '16px',
                fontWeight: 600,
                lineHeight: '24px',
                color: '#0f1013',
                margin: 0,
              }}
            >
              In-App Notifications
            </h3>
            <p
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '14px',
                fontWeight: 400,
                lineHeight: '20px',
                color: '#636466',
                margin: 0,
              }}
            >
              Notifications within the application
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {[
            { key: 'realTimeAlerts', label: 'Real-time Alerts', description: 'Instant notifications for important events' },
            { key: 'agentMessages', label: 'Agent Messages', description: 'When agents send messages or updates' },
            { key: 'systemUpdates', label: 'System Updates', description: 'Product updates and new features' },
          ].map((item) => (
            <div
              key={item.key}
              style={{
                padding: '16px',
                backgroundColor: '#ffffff',
                border: '1px solid #e7e7e9',
                borderRadius: '12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ flex: 1 }}>
                <p
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '14px',
                    fontWeight: 500,
                    lineHeight: '20px',
                    color: '#0f1013',
                    margin: '0 0 4px 0',
                  }}
                >
                  {item.label}
                </p>
                <p
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '13px',
                    fontWeight: 400,
                    lineHeight: '18px',
                    color: '#636466',
                    margin: 0,
                  }}
                >
                  {item.description}
                </p>
              </div>
              <button
                onClick={() => handleToggle('inApp', item.key)}
                style={{
                  width: '44px',
                  height: '24px',
                  borderRadius: '12px',
                  backgroundColor: preferences.inApp[item.key as keyof typeof preferences.inApp] ? '#6172f3' : '#e7e7e9',
                  border: 'none',
                  cursor: 'pointer',
                  position: 'relative',
                  transition: 'all 0.2s',
                  flexShrink: 0,
                  marginLeft: '16px',
                }}
              >
                <div
                  style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    backgroundColor: '#ffffff',
                    position: 'absolute',
                    top: '3px',
                    left: preferences.inApp[item.key as keyof typeof preferences.inApp] ? '23px' : '3px',
                    transition: 'all 0.2s',
                  }}
                />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Quiet Hours */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              backgroundColor: '#f9fafb',
              border: '1px solid #e7e7e9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Moon style={{ width: '20px', height: '20px', color: '#6172f3' }} />
          </div>
          <div style={{ flex: 1 }}>
            <h3
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '16px',
                fontWeight: 600,
                lineHeight: '24px',
                color: '#0f1013',
                margin: 0,
              }}
            >
              Quiet Hours
            </h3>
            <p
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '14px',
                fontWeight: 400,
                lineHeight: '20px',
                color: '#636466',
                margin: 0,
              }}
            >
              Mute notifications during specific hours
            </p>
          </div>
          <button
            onClick={handleQuietHoursToggle}
            style={{
              width: '44px',
              height: '24px',
              borderRadius: '12px',
              backgroundColor: preferences.quietHours.enabled ? '#6172f3' : '#e7e7e9',
              border: 'none',
              cursor: 'pointer',
              position: 'relative',
              transition: 'all 0.2s',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                backgroundColor: '#ffffff',
                position: 'absolute',
                top: '3px',
                left: preferences.quietHours.enabled ? '23px' : '3px',
                transition: 'all 0.2s',
              }}
            />
          </button>
        </div>

        {preferences.quietHours.enabled && (
          <div
            style={{
              padding: '16px',
              backgroundColor: '#f9fafb',
              borderRadius: '12px',
              display: 'flex',
              gap: '16px',
              alignItems: 'center',
            }}
          >
            <div style={{ flex: 1 }}>
              <label
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '13px',
                  fontWeight: 500,
                  lineHeight: '18px',
                  color: '#636466',
                  display: 'block',
                  marginBottom: '6px',
                }}
              >
                Start Time
              </label>
              <input
                type="time"
                value={preferences.quietHours.start}
                onChange={(e) => handleQuietHoursChange('start', e.target.value)}
                style={{
                  width: '100%',
                  height: '40px',
                  padding: '8px 12px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #e7e7e9',
                  borderRadius: '8px',
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '14px',
                  color: '#0f1013',
                  outline: 'none',
                }}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '13px',
                  fontWeight: 500,
                  lineHeight: '18px',
                  color: '#636466',
                  display: 'block',
                  marginBottom: '6px',
                }}
              >
                End Time
              </label>
              <input
                type="time"
                value={preferences.quietHours.end}
                onChange={(e) => handleQuietHoursChange('end', e.target.value)}
                style={{
                  width: '100%',
                  height: '40px',
                  padding: '8px 12px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #e7e7e9',
                  borderRadius: '8px',
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '14px',
                  color: '#0f1013',
                  outline: 'none',
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div
        style={{
          display: 'flex',
          gap: '12px',
          paddingTop: '24px',
          borderTop: '1px solid #e7e7e9',
        }}
      >
        <button
          onClick={handleReset}
          disabled={!hasChanges}
          style={{
            height: '40px',
            padding: '10px 16px',
            backgroundColor: '#ffffff',
            border: '1px solid #e7e7e9',
            borderRadius: '8px',
            fontFamily: 'Inter, sans-serif',
            fontSize: '14px',
            fontWeight: 500,
            lineHeight: '20px',
            color: '#636466',
            cursor: hasChanges ? 'pointer' : 'not-allowed',
            opacity: hasChanges ? 1 : 0.5,
            transition: 'all 0.2s',
          }}
          className="login-button"
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          disabled={!hasChanges || updateMutation.isPending}
          style={{
            height: '40px',
            padding: '10px 16px',
            backgroundColor: 'var(--accent)',
            border: '1px solid #6172f3',
            borderRadius: '8px',
            fontFamily: 'Inter, sans-serif',
            fontSize: '14px',
            fontWeight: 500,
            lineHeight: '20px',
            color: '#ffffff',
            cursor: hasChanges && !updateMutation.isPending ? 'pointer' : 'not-allowed',
            opacity: hasChanges && !updateMutation.isPending ? 1 : 0.5,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all 0.2s',
          }}
          className="login-button"
        >
          {updateMutation.isPending && (
            <InlineSpinner size="md" />
          )}
          {updateMutation.isPending ? 'Saving...' : 'Save Preferences'}
        </button>
      </div>
    </div>
  );
}

