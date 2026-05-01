/**
 * Participant Profile - Professional HTML Template
 *
 * Renders a clean, card-style participant profile
 */

export interface ParticipantProfileData {
  name: string;
  age?: number;
  occupation?: string;
  background?: string;
  currentSituation?: string;
  location?: string;
  [key: string]: any; // Allow additional fields
}

export function renderParticipantProfile(data: ParticipantProfileData): string {
  // ✅ Helper function to convert any value to string
  const toString = (value: any): string => {
    if (!value) return '';
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) {
      // Convert array to bullet points
      return value.map(item => `• ${String(item)}`).join('<br/>');
    }
    if (typeof value === 'object') {
      // Convert object to key-value pairs
      return Object.entries(value)
        .map(([key, val]) => `${key}: ${String(val)}`)
        .join('<br/>');
    }
    return String(value);
  };

  // ✅ Helper function to escape HTML
  const escape = (text: string | undefined | null): string => {
    if (!text) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  };

  // ✅ Emotix Design System Colors
  const colors = {
    bluePrimary500: '#6172f3',
    bluePrimary700: '#3538cd',
    surfacePure: '#ffffff',
    surfaceLv1: '#f8f8f8',
    textPrimary: '#0f1013',
    textSecondary: '#636466',
    strokeSecondary: '#e7e7e9',
  };

  return `
<div class="participant-profile" style="
  background: ${colors.surfaceLv1};
  border: 2px solid ${colors.strokeSecondary};
  border-radius: 12px;
  padding: 24px;
  margin: 24px 0;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
">
  <div style="display: flex; align-items: center; gap: 20px; margin-bottom: 20px;">
    <!-- Avatar Circle -->
    <div style="
      width: 80px;
      height: 80px;
      border-radius: 50%;
      background: ${colors.bluePrimary500};
      border: 3px solid ${colors.surfacePure};
      box-shadow: 0 2px 8px rgba(97, 114, 243, 0.2);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 32px;
      font-weight: 700;
      color: ${colors.surfacePure};
      flex-shrink: 0;
    ">
      ${data.name ? escape(data.name).substring(0, 2).toUpperCase() : '??'}
    </div>
    
    <!-- Name & Title -->
    <div style="flex: 1;">
      <h3 style="
        margin: 0 0 4px 0;
        font-size: 24px;
        font-weight: 700;
        color: ${colors.textPrimary};
        font-family: 'Inter', sans-serif;
      ">${escape(data.name) || 'Participant'}</h3>
      ${data.occupation ? `
      <p style="
        margin: 0;
        font-size: 16px;
        color: ${colors.textSecondary};
        font-family: 'Inter', sans-serif;
      ">${escape(data.occupation)}</p>
      ` : ''}
    </div>
    
    <!-- Age Badge -->
    ${data.age ? `
    <div style="
      background: ${colors.surfacePure};
      border: 2px solid ${colors.strokeSecondary};
      border-radius: 20px;
      padding: 8px 16px;
      font-size: 14px;
      font-weight: 600;
      color: ${colors.textPrimary};
    ">
      ${data.age} years
    </div>
    ` : ''}
  </div>
  
  <!-- Details Grid -->
  <div style="
    display: grid;
    gap: 16px;
    background: ${colors.surfacePure};
    border: 1px solid ${colors.strokeSecondary};
    border-radius: 8px;
    padding: 20px;
  ">
    ${data.location ? `
    <div>
      <div style="
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: ${colors.textSecondary};
        margin-bottom: 6px;
      ">📍 Location</div>
      <div style="
        font-size: 14px;
        line-height: 1.6;
        color: ${colors.textPrimary};
      ">${escape(data.location)}</div>
    </div>
    ` : ''}
    
    ${data.background ? `
    <div>
      <div style="
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: ${colors.textSecondary};
        margin-bottom: 6px;
      ">📚 Background</div>
      <div style="
        font-size: 14px;
        line-height: 1.6;
        color: ${colors.textPrimary};
      ">${escape(toString(data.background))}</div>
    </div>
    ` : ''}
    
    ${data.currentSituation ? `
    <div>
      <div style="
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: ${colors.textSecondary};
        margin-bottom: 6px;
      ">💼 Current Situation</div>
      <div style="
        font-size: 14px;
        line-height: 1.6;
        color: ${colors.textPrimary};
      ">${escape(toString(data.currentSituation))}</div>
    </div>
    ` : ''}
  </div>
</div>
  `.trim();
}

