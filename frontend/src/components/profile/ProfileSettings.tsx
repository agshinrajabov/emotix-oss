'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getProfile, updateProfile, UserProfile } from '@/lib/api/profile';
import { Upload } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { toast } from 'sonner';
import { useAuthStore } from '@/lib/store/authStore';
import { PlanBillingInfo } from './PlanBillingInfo';
import { NotificationPreferences } from './NotificationPreferences';

interface ProfileSettingsProps {
  onNavigateToPricing?: () => void;
}

export function ProfileSettings(props: ProfileSettingsProps = {}) {
  const { onNavigateToPricing } = props;
  const queryClient = useQueryClient();
  const { updateUser } = useAuthStore();
  const [activeSettingsTab, setActiveSettingsTab] = useState('Profile Settings');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [timezone, setTimezone] = useState('');
  const [bio, setBio] = useState('');
  const [avatar, setAvatar] = useState('');
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Fetch profile
  const { data: profile, isLoading } = useQuery<UserProfile>({
    queryKey: ['profile'],
    queryFn: getProfile,
  });

  // Update form when profile loads
  React.useEffect(() => {
    if (profile) {
      const nameParts = profile.name.split(' ');
      setFirstName(nameParts[0] || '');
      setLastName(nameParts.slice(1).join(' ') || '');
      setEmail(profile.email);
      setAvatar(profile.avatar || '');
      setPhone(profile.phone || '');
      setLocation(profile.location || '');
      setTimezone(profile.timezone || '');
      setBio(profile.bio || '');
    }
  }, [profile]);

  // Update profile mutation
  const updateMutation = useMutation<UserProfile, Error, Partial<UserProfile>>({
    mutationFn: updateProfile,
    onSuccess: (updatedProfile) => {
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      
      // Update auth store with new user data (including avatar)
      // Important: Keep avatar as-is (string or undefined), don't convert null to undefined
      const updatedUser = {
        id: updatedProfile.id,
        email: updatedProfile.email,
        name: updatedProfile.name,
        avatar: updatedProfile.avatar ? updatedProfile.avatar : undefined,
        emailVerified: updatedProfile.emailVerified,
        phone: updatedProfile.phone || undefined,
        location: updatedProfile.location || undefined,
        timezone: updatedProfile.timezone || undefined,
        bio: updatedProfile.bio || undefined,
      };
      
      updateUser(updatedUser);
      
      toast.success('Profile updated successfully!', {
        description: 'Your changes have been saved.',
      });
    },
    onError: (error: any) => {
      toast.error('Failed to update profile', {
        description: error?.response?.data?.error || 'Please try again later.',
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fullName = `${firstName} ${lastName}`.trim();
    updateMutation.mutate({ 
      name: fullName, 
      avatar: avatar || undefined,
      phone: phone || undefined,
      location: location || undefined,
      timezone: timezone || undefined,
      bio: bio || undefined,
    });
  };

  const handleCancel = () => {
    if (profile) {
      const nameParts = profile.name.split(' ');
      setFirstName(nameParts[0] || '');
      setLastName(nameParts.slice(1).join(' ') || '');
      setEmail(profile.email);
      setAvatar(profile.avatar || '');
      setPhone(profile.phone || '');
      setLocation(profile.location || '');
      setTimezone(profile.timezone || '');
      setBio(profile.bio || '');
    }
  };

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error('Invalid file type', {
        description: 'Please upload an image file (JPG, PNG, etc.)',
      });
      return;
    }

    // Validate file size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      toast.error('File too large', {
        description: 'Please upload an image smaller than 2MB',
      });
      return;
    }

    // Convert to base64
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      setAvatar(base64String);
      toast.success('Avatar updated!', {
        description: 'Click "Save changes" to apply.',
      });
    };
    reader.onerror = () => {
      toast.error('Failed to read file', {
        description: 'Please try again with a different image.',
      });
    };
    reader.readAsDataURL(file);
  };

  if (isLoading) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '400px',
        padding: '20px',
      }}>
        <InlineSpinner size="md" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div style={{
        padding: '20px',
        textAlign: 'center',
      }}>
        <p style={{
          fontSize: '14px',
          fontFamily: 'Inter, sans-serif',
          color: '#636466',
        }}>
          Profile not found
        </p>
      </div>
    );
  }

  return (
    <div style={{
      display: 'flex',
      height: '100%',
      backgroundColor: '#ffffff',
      overflow: 'hidden',
    }}>
      {/* Settings Sidebar */}
      <div style={{
        width: '270px',
        borderRight: '1px solid #e7e7e9',
        padding: '20px',
        overflowY: 'auto',
        backgroundColor: '#ffffff',
      }}>
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
        }}>
          <p style={{
            fontSize: '14px',
            fontWeight: 500,
            fontFamily: 'Inter, sans-serif',
            color: '#0f1013',
            padding: '10px 12px',
          }}>
            Settings
          </p>
          
          {/* Tabs */}
          {[
            'Profile Settings',
            'Notification Preferences',
            'Plan & billing information',
            'Privacy & Security',
          ].map((item) => {
            const isDisabled = item === 'Privacy & Security';
            return (
              <div
                key={item}
                onClick={() => !isDisabled && setActiveSettingsTab(item)}
                style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  cursor: isDisabled ? 'not-allowed' : 'pointer',
                  transition: '0.2s',
                  backgroundColor: activeSettingsTab === item ? '#f8f8f8' : 'transparent',
                  opacity: isDisabled ? 0.5 : 1,
                }}
                className={isDisabled ? '' : 'button-hover'}
              >
                <p style={{
                  fontSize: '14px',
                  fontWeight: 500,
                  fontFamily: 'Inter, sans-serif',
                  color: activeSettingsTab === item ? '#0f1013' : '#636466',
                  margin: 0,
                }}>
                  {item} {isDisabled && '(Coming soon)'}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '20px',
      }}>
        {/* Conditionally render based on active tab */}
        {activeSettingsTab === 'Plan & billing information' ? (
          <div style={{
            maxWidth: '1080px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}>
            <h1 style={{
              fontSize: '20px',
              fontWeight: 500,
              fontFamily: 'Inter, sans-serif',
              color: '#0f1013',
              margin: 0,
              lineHeight: '28px',
            }}>
              Plan & Billing Information
            </h1>
            <PlanBillingInfo onNavigateToPricing={onNavigateToPricing} />
          </div>
        ) : activeSettingsTab === 'Notification Preferences' ? (
          <div style={{
            maxWidth: '1080px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}>
            <h1 style={{
              fontSize: '20px',
              fontWeight: 500,
              fontFamily: 'Inter, sans-serif',
              color: '#0f1013',
              margin: 0,
              lineHeight: '28px',
            }}>
              Notification Preferences
            </h1>
            <NotificationPreferences />
          </div>
        ) : activeSettingsTab === 'Profile Settings' ? (
          <form onSubmit={handleSubmit} style={{
            maxWidth: '840px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}>
            {/* Header */}
            <h1 style={{
              fontSize: '20px',
              fontWeight: 500,
              fontFamily: 'Inter, sans-serif',
              color: '#0f1013',
              margin: 0,
              lineHeight: '28px',
            }}>
              Personal Information
            </h1>

          {/* Profile Picture */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}>
            <div style={{
              width: '60px',
              height: '60px',
              borderRadius: '12px',
              backgroundColor: 'var(--accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: '24px',
              fontWeight: 600,
              fontFamily: 'Inter, sans-serif',
              overflow: 'hidden',
            }}>
              {avatar ? (
                <img src={avatar} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                profile.name.substring(0, 2).toUpperCase()
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <p style={{
                  fontSize: '16px',
                  fontWeight: 500,
                  fontFamily: 'Inter, sans-serif',
                  color: '#0f1013',
                  margin: 0,
                }}>
                  {profile.name}
                </p>
                <button
                  type="button"
                  onClick={handleAvatarClick}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '6px 10px',
                    backgroundColor: '#e0eaff',
                    border: '1px solid #6172f3',
                    borderRadius: '8px',
                    color: '#6172f3',
                    fontSize: '14px',
                    fontWeight: 500,
                    fontFamily: 'Inter, sans-serif',
                    cursor: 'pointer',
                  }}
                  className="button-hover"
                >
                  <Upload style={{ width: '20px', height: '20px' }} />
                  Change avatar
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />
              </div>
              <p style={{
                fontSize: '12px',
                fontFamily: 'Inter, sans-serif',
                color: '#636466',
                margin: 0,
              }}>
                Recommended: Square image, at least 400x400px
              </p>
            </div>
          </div>

          {/* Name Fields */}
          <div style={{ display: 'flex', gap: '20px' }}>
            <div style={{ flex: 1 }}>
              <label style={{
                display: 'block',
                fontSize: '14px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                color: '#0f1013',
                marginBottom: '8px',
              }}>
                First Name
              </label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  border: '1px solid #e7e7e9',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  outline: 'none',
                }}
                className="login-input"
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{
                display: 'block',
                fontSize: '14px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                color: '#0f1013',
                marginBottom: '8px',
              }}>
                Last Name
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  border: '1px solid #e7e7e9',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  outline: 'none',
                }}
                className="login-input"
              />
            </div>
          </div>

          {/* Email and Phone */}
          <div style={{ display: 'flex', gap: '20px' }}>
            <div style={{ flex: 1 }}>
              <label style={{
                display: 'block',
                fontSize: '14px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                color: '#0f1013',
                marginBottom: '8px',
              }}>
                Email Address
              </label>
              <input
                type="email"
                value={email}
                disabled
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  border: '1px solid #e7e7e9',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  backgroundColor: '#f8f9ff',
                  outline: 'none',
                  cursor: 'not-allowed',
                }}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{
                display: 'block',
                fontSize: '14px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                color: '#0f1013',
                marginBottom: '8px',
              }}>
                Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) 123-4567"
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  border: '1px solid #e7e7e9',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  outline: 'none',
                }}
                className="login-input"
              />
            </div>
          </div>

          {/* Location and Timezone */}
          <div style={{ display: 'flex', gap: '20px' }}>
            <div style={{ flex: 1 }}>
              <label style={{
                display: 'block',
                fontSize: '14px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                color: '#0f1013',
                marginBottom: '8px',
              }}>
                Location
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="United States"
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  border: '1px solid #e7e7e9',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  outline: 'none',
                }}
                className="login-input"
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{
                display: 'block',
                fontSize: '14px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                color: '#0f1013',
                marginBottom: '8px',
              }}>
                Timezone
              </label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  border: '1px solid #e7e7e9',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontFamily: 'Inter, sans-serif',
                  color: '#636466',
                  outline: 'none',
                  cursor: 'pointer',
                }}
                className="login-input"
              >
                <option value="">Select timezone</option>
                <option value="PST">Pacific Time (PST)</option>
                <option value="MST">Mountain Time (MST)</option>
                <option value="CST">Central Time (CST)</option>
                <option value="EST">Eastern Time (EST)</option>
              </select>
            </div>
          </div>

          {/* Bio */}
          <div>
            <label style={{
              display: 'block',
              fontSize: '14px',
              fontWeight: 500,
              fontFamily: 'Inter, sans-serif',
              color: '#0f1013',
              marginBottom: '8px',
            }}>
              Bio
            </label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Marketing professional with 5+ years of experience in digital campaigns and growth strategies."
              rows={4}
              style={{
                width: '100%',
                padding: '10px 14px',
                border: '1px solid #e7e7e9',
                borderRadius: '8px',
                fontSize: '14px',
                fontFamily: 'Inter, sans-serif',
                color: '#636466',
                outline: 'none',
                resize: 'vertical',
              }}
              className="login-input"
            />
          </div>

          {/* Buttons */}
          <div style={{ display: 'flex', gap: '16px' }}>
            <button
              type="button"
              onClick={handleCancel}
              style={{
                padding: '10px 14px',
                border: '1px solid #e7e7e9',
                borderRadius: '8px',
                backgroundColor: '#ffffff',
                color: '#0f1013',
                fontSize: '14px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                cursor: 'pointer',
              }}
              className="button-hover"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updateMutation.isPending}
              style={{
                padding: '10px 14px',
                border: 'none',
                borderRadius: '8px',
                backgroundColor: 'var(--accent)',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: 500,
                fontFamily: 'Inter, sans-serif',
                cursor: updateMutation.isPending ? 'not-allowed' : 'pointer',
                opacity: updateMutation.isPending ? 0.6 : 1,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
              className="login-button"
            >
              {updateMutation.isPending ? (
                <>
                  <InlineSpinner size="md" />
                  Saving...
                </>
              ) : (
                'Save changes'
              )}
            </button>
          </div>
        </form>
        ) : (
          // Placeholder for other tabs
          <div style={{
            maxWidth: '840px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}>
            <h1 style={{
              fontSize: '20px',
              fontWeight: 500,
              fontFamily: 'Inter, sans-serif',
              color: '#0f1013',
              margin: 0,
              lineHeight: '28px',
            }}>
              {activeSettingsTab}
            </h1>
            <div style={{
              padding: '48px',
              textAlign: 'center',
              backgroundColor: '#f9fafb',
              borderRadius: '12px',
              border: '1px solid #e7e7e9',
            }}>
              <p style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '14px',
                fontWeight: 400,
                lineHeight: '20px',
                color: '#636466',
                margin: 0,
              }}>
                This section is coming soon.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

