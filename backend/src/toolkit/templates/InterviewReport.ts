/**
 * Interview Report Template
 * Professional HTML template for user interview results
 * Matches project design system (Emotix)
 */

import { renderParticipantProfile } from './ParticipantProfile';
import { LocalizationService, Locale } from '../../utils/LocalizationService';

export interface InterviewData {
  locale?: Locale;
  participant: {
    name: string;
    age?: number;
    occupation?: string;
    background?: string;
    currentSituation?: string;
    [key: string]: any;
  };
  keyInsights: string[];
  notableQuotes?: string[];
  sentiment?: {
    overall?: string;
    painPoints?: string[];
    satisfactions?: string[];
  };
  recommendations: string[];
  transcript?: Array<{
    speaker: string;
    message?: string;
    text?: string;
  }>;
}

export function renderInterviewReport(data: InterviewData): string {
  // ✅ Design System Colors (from globals.css)
  const colors = {
    surfacePure: '#ffffff',
    surfaceLv1: '#f8f8f8',
    textPrimary: '#0f1013',
    textSecondary: '#636466',
    textTertiary: '#939395',
    strokeSecondary: '#e7e7e9',
    bluePrimary500: '#6172f3',
    bluePrimary100: '#e0eaff',
    bluePrimary700: '#3538cd',
    orange100: '#ffecd8',
    neutral300: '#c3c3c4',
  };

  const t = LocalizationService.getTranslations(data.locale);

  return `
<!DOCTYPE html>
<html lang="${data.locale || 'en'}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Interview Report - ${escapeHtml(data.participant?.name || 'Participant')}</title>
  <style>
    /* ✅ Emotix Design System - Base Styles */
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      color: ${colors.textPrimary};
      background: ${colors.surfaceLv1};
      line-height: 1.6;
      padding: 24px;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }
    
    .interview-container {
      max-width: 900px;
      margin: 0 auto;
      background: ${colors.surfacePure};
      border-radius: 12px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
      overflow: hidden;
    }
    
    /* ✅ Header Section */
    .interview-header {
      background: linear-gradient(135deg, ${colors.bluePrimary700} 0%, ${colors.bluePrimary500} 100%);
      padding: 32px 24px;
      text-align: center;
      color: ${colors.surfacePure};
    }
    
    .interview-title {
      font-size: 20px;
      font-weight: 700;
      margin-bottom: 6px;
      letter-spacing: -0.02em;
    }
    
    .interview-subtitle {
      font-size: 14px;
      opacity: 0.9;
      font-weight: 400;
    }
    
    /* ✅ Content Section */
    .content {
      padding: 32px 24px;
    }
    
    .section {
      margin-bottom: 40px;
    }
    
    .section:last-child {
      margin-bottom: 0;
    }
    
    .section-title {
      font-size: 13px;
      font-weight: 700;
      color: ${colors.textPrimary};
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 20px;
      padding-bottom: 12px;
      border-bottom: 2px solid ${colors.strokeSecondary};
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    
    .section-title::before {
      content: '';
      display: block;
      width: 4px;
      height: 16px;
      background: ${colors.bluePrimary500};
      border-radius: 2px;
    }
    
    .section-icon {
      font-size: 18px;
      line-height: 1;
    }
    
    /* ✅ Insights Grid */
    .insights-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 12px;
    }
    
    .insight-card {
      background: ${colors.surfaceLv1};
      border: 1px solid ${colors.strokeSecondary};
      border-radius: 8px;
      padding: 16px;
      transition: all 0.2s ease;
      position: relative;
      overflow: hidden;
    }
    
    .insight-card::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      width: 3px;
      height: 100%;
      background: ${colors.bluePrimary500};
      opacity: 0;
      transition: opacity 0.2s ease;
    }
    
    .insight-card:hover {
      border-color: ${colors.bluePrimary500};
      box-shadow: 0 2px 8px rgba(97, 114, 243, 0.1);
      transform: translateY(-2px);
    }
    
    .insight-card:hover::before {
      opacity: 1;
    }
    
    .insight-text {
      font-size: 13px;
      line-height: 1.6;
      color: ${colors.textSecondary};
      font-weight: 400;
    }
    
    /* ✅ Quotes */
    .quote-card {
      background: #f8f8f8;
      border-left: 4px solid ${colors.bluePrimary500};
      padding: 24px;
      margin: 20px 0;
      border-radius: 0 12px 12px 0;
      position: relative;
    }
    
    .quote-card::before {
      content: '"';
      position: absolute;
      top: 12px;
      left: 8px;
      font-size: 48px;
      font-family: Georgia, serif;
      color: ${colors.bluePrimary500};
      opacity: 0.2;
      line-height: 1;
    }
    
    .quote-text {
      font-style: italic;
      color: ${colors.textPrimary};
      font-size: 14px;
      line-height: 1.7;
      padding-left: 20px;
    }
    
    /* ✅ Sentiment Analysis */
    .sentiment-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 16px;
    }
    
    .sentiment-card {
      background: ${colors.surfaceLv1};
      border: 1px solid ${colors.strokeSecondary};
      border-radius: 8px;
      padding: 20px;
    }
    
    .sentiment-card h4 {
      font-size: 14px;
      font-weight: 600;
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    
    .sentiment-list {
      list-style: none;
      padding: 0;
    }
    
    .sentiment-list li {
      font-size: 13px;
      line-height: 1.6;
      color: ${colors.textSecondary};
      padding-left: 16px;
      position: relative;
      margin-bottom: 8px;
    }
    
    .sentiment-list li::before {
      content: '•';
      position: absolute;
      left: 0;
      color: ${colors.bluePrimary500};
      font-weight: 700;
    }
    
    /* ✅ Recommendations */
    .recommendation-list {
      list-style: none;
      counter-reset: recommendation;
      padding: 0;
    }
    
    .recommendation-item {
      counter-increment: recommendation;
      font-size: 13px;
      line-height: 1.7;
      color: ${colors.textSecondary};
      padding: 12px 16px 12px 44px;
      background: ${colors.surfaceLv1};
      border-radius: 8px;
      margin-bottom: 10px;
      position: relative;
      border-left: 3px solid ${colors.bluePrimary500};
    }
    
    .recommendation-item::before {
      content: counter(recommendation);
      position: absolute;
      left: 12px;
      top: 50%;
      transform: translateY(-50%);
      width: 24px;
      height: 24px;
      background: ${colors.bluePrimary500};
      color: ${colors.surfacePure};
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 700;
    }
    
    /* ✅ Transcript Toggle */
    .transcript-toggle {
      width: 100%;
      background: ${colors.surfaceLv1};
      border: 1px solid ${colors.strokeSecondary};
      border-radius: 8px;
      padding: 16px 20px;
      font-size: 14px;
      font-weight: 600;
      color: ${colors.textPrimary};
      display: flex;
      justify-content: space-between;
      align-items: center;
      cursor: pointer;
      transition: all 0.2s ease;
      font-family: inherit;
    }
    
    .transcript-toggle:hover {
      background: ${colors.bluePrimary100};
      border-color: ${colors.bluePrimary500};
    }
    
    .transcript-content {
      max-height: 0;
      overflow: hidden;
      transition: max-height 0.4s cubic-bezier(0.4, 0, 0.2, 1);
    }
    
    .transcript-content.open {
      max-height: 8000px;
    }
    
    .transcript-exchange {
      margin-top: 16px;
      padding: 16px;
      background: ${colors.surfaceLv1};
      border-radius: 8px;
      border-left: 3px solid transparent;
    }
    
    .transcript-exchange:nth-child(odd) {
      border-left-color: ${colors.bluePrimary500};
    }
    
    .transcript-exchange:nth-child(even) {
      border-left-color: ${colors.neutral300};
    }
    
    .transcript-speaker {
      font-weight: 600;
      color: ${colors.bluePrimary500};
      font-size: 13px;
      margin-bottom: 8px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    
    .transcript-text {
      color: ${colors.textSecondary};
      font-size: 13px;
      line-height: 1.7;
    }
    
    /* ✅ Utility Classes */
    .empty-state {
      text-align: center;
      padding: 40px 20px;
      color: ${colors.textTertiary};
      font-size: 14px;
    }
    
    /* ✅ Responsive Design */
    @media (max-width: 768px) {
      body {
        padding: 12px;
      }
      
      .interview-header {
        padding: 24px 16px;
      }
      
      .content {
        padding: 24px 16px;
      }
      
      .insights-grid {
        grid-template-columns: 1fr;
      }
      
      .sentiment-grid {
        grid-template-columns: 1fr;
      }
    }
  </style>
</head>
<body>
  <div class="interview-container">
    <!-- Header -->
    <div class="interview-header">
      <div class="interview-title">${t.reportTitle}</div>
      <div class="interview-subtitle">${t.interviewSummary}</div>
    </div>
    
    <!-- Participant Profile -->
    ${renderParticipantProfile({
      name: data.participant?.name || 'Participant',
      age: data.participant?.age,
      occupation: data.participant?.occupation,
      background: data.participant?.background,
      currentSituation: data.participant?.currentSituation,
    })}
    
    <!-- Content -->
    <div class="content">
      ${data.keyInsights && data.keyInsights.length > 0 ? `
      <!-- Key Insights -->
      <div class="section">
        <h3 class="section-title">
          <span class="section-icon">💡</span>
          ${t.keyInsights}
        </h3>
        <div class="insights-grid">
          ${data.keyInsights.filter(i => i).map((insight: any) => {
            // ✅ Handle both string and object insights
            const text = typeof insight === 'string' ? insight : (insight.text || insight.content || insight.title || '');
            return text ? `
            <div class="insight-card">
              <div class="insight-text">${escapeHtml(text)}</div>
            </div>
            ` : '';
          }).join('')}
        </div>
      </div>
      ` : ''}
      
      ${data.notableQuotes && data.notableQuotes.length > 0 ? `
      <!-- Notable Quotes -->
      <div class="section">
        <h3 class="section-title">
          <span class="section-icon">💬</span>
          ${t.userQuotes}
        </h3>
        ${data.notableQuotes.filter(q => q).map((quote: any) => {
          // ✅ Handle both string and object quotes
          const text = typeof quote === 'string' ? quote : (quote.text || quote.content || quote.quote || '');
          return text ? `
          <div class="quote-card">
            <div class="quote-text">${escapeHtml(text)}</div>
          </div>
          ` : '';
        }).join('')}
      </div>
      ` : ''}
      
      ${data.sentiment && (data.sentiment.overall || (data.sentiment.painPoints && data.sentiment.painPoints.length > 0) || (data.sentiment.satisfactions && data.sentiment.satisfactions.length > 0)) ? `
      <!-- Sentiment Analysis -->
      <div class="section">
        <h3 class="section-title">
          <span class="section-icon">😊</span>
          Sentiment Analysis
        </h3>
        <div class="sentiment-grid">
          ${data.sentiment.overall ? `
          <div class="sentiment-card" style="border-left: 4px solid ${colors.bluePrimary500};">
            <h4 style="color: ${colors.bluePrimary500};">Overall Sentiment</h4>
            <p style="font-size: 14px; color: ${colors.textSecondary}; margin-top: 8px;">
              ${escapeHtml(data.sentiment.overall)}
            </p>
          </div>
          ` : ''}
          
          ${data.sentiment.painPoints && data.sentiment.painPoints.length > 0 ? `
          <div class="sentiment-card" style="border-left: 4px solid #dc2626;">
            <h4 style="color: #dc2626;">🔴 Pain Points</h4>
            <ul class="sentiment-list">
              ${data.sentiment.painPoints.filter(p => p).map((pain: any) => {
                const text = typeof pain === 'string' ? pain : (pain.text || pain.content || '');
                return text ? `<li>${escapeHtml(text)}</li>` : '';
              }).join('')}
            </ul>
          </div>
          ` : ''}
          
          ${data.sentiment.satisfactions && data.sentiment.satisfactions.length > 0 ? `
          <div class="sentiment-card" style="border-left: 4px solid #16a34a;">
            <h4 style="color: #16a34a;">🟢 Satisfactions</h4>
            <ul class="sentiment-list">
              ${data.sentiment.satisfactions.filter(s => s).map((sat: any) => {
                const text = typeof sat === 'string' ? sat : (sat.text || sat.content || '');
                return text ? `<li>${escapeHtml(text)}</li>` : '';
              }).join('')}
            </ul>
          </div>
          ` : ''}
        </div>
      </div>
      ` : ''}
      
      ${data.recommendations && data.recommendations.length > 0 ? `
      <!-- Recommendations -->
      <div class="section">
        <h3 class="section-title">
          <span class="section-icon">✅</span>
          ${t.recommendations}
        </h3>
        <ol class="recommendation-list">
          ${data.recommendations.map((rec: any) => {
            const text = typeof rec === 'string' ? rec : (rec.text || rec.content || rec.recommendation || '');
            if (!text) return '';
            
            // 1. Clean leading characters
            let cleaned = text.trim().replace(/^[\.\-\s\d]+\s*/, '');
            
            // 2. Extract priority
            const priorityMatch = cleaned.match(/\((Critical|High|Medium|Low)\)|\[(Critical|High|Medium|Low)\]/i);
            let badge = '';
            if (priorityMatch) {
              const priority = (priorityMatch[1] || priorityMatch[2]).toLowerCase();
              const label = priority.charAt(0).toUpperCase() + priority.slice(1);
              
              const badgeColors: Record<string, { bg: string, text: string }> = {
                critical: { bg: '#fee2e2', text: '#dc2626' },
                high: { bg: '#fef3c7', text: '#b45309' },
                medium: { bg: '#dbeafe', text: '#1e40af' },
                low: { bg: '#f0fdf4', text: '#166534' }
              };
              
              const color = badgeColors[priority] || badgeColors.medium;
              badge = `<span style="background: ${color.bg}; color: ${color.text}; padding: 2px 8px; border-radius: 12px; font-size: 10px; font-weight: 700; margin-left: 8px; text-transform: uppercase; vertical-align: middle; white-space: nowrap;">${label}</span>`;
              
              cleaned = cleaned.replace(priorityMatch[0], '').trim();
            }
            
            return `<li class="recommendation-item">${parseInlineMarkdown(cleaned)}${badge}</li>`;
          }).join('')}
        </ol>
      </div>
      ` : ''}
      
      ${data.transcript && data.transcript.length > 0 ? `
      <!-- Full Transcript (Collapsible) -->
      <div class="section">
        <button class="transcript-toggle" type="button">
          <span>📝 ${t.transcript}</span>
          <span id="transcript-arrow-${Math.random().toString(36).substr(2, 9)}">▼</span>
        </button>
        <div class="transcript-content" id="transcript-content">
          <div style="padding: 20px;">
            ${data.transcript.map((exchange: any) => `
              <div class="transcript-exchange">
                <div class="transcript-speaker">${escapeHtml(exchange.speaker)}:</div>
                <div class="transcript-text">${escapeHtml(exchange.message || exchange.text || '')}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
      ` : ''}
    </div>
  </div>
  
  <script>
    // ✅ Transcript Toggle Functionality
    (function() {
      const toggleBtn = document.querySelector('.transcript-toggle');
      const content = document.querySelector('.transcript-content');
      const arrow = document.querySelector('[id^="transcript-arrow-"]');
      
      if (toggleBtn && content && arrow) {
        toggleBtn.addEventListener('click', function() {
          const isOpen = content.classList.contains('open');
          
          if (isOpen) {
            content.classList.remove('open');
            content.style.maxHeight = '0';
            arrow.textContent = '▼';
          } else {
            content.classList.add('open');
            content.style.maxHeight = content.scrollHeight + 'px';
            arrow.textContent = '▲';
          }
        });
      }
    })();
  </script>
</body>
</html>
  `.trim();
}

/**
 * Parse _formattedMarkdown to structured data
 * This is a fallback for backward compatibility
 */
function parseFormattedMarkdown(markdown: string): InterviewData {
  const data: InterviewData = {
    participant: { name: 'Participant' },
    keyInsights: [],
    notableQuotes: [],
    recommendations: [],
  };

  // Extract participant info
  const participantMatch = markdown.match(/## Participant Profile\n([\s\S]*?)##/);
  if (participantMatch) {
    const profileText = participantMatch[1];
    const nameMatch = profileText.match(/\*\*Name:\*\* (.+)/);
    const ageMatch = profileText.match(/\*\*Age:\*\* (\d+)/);
    const occupationMatch = profileText.match(/\*\*Occupation:\*\* (.+)/);
    const backgroundMatch = profileText.match(/\*\*Background:\*\* (.+)/);
    const situationMatch = profileText.match(/\*\*Current Situation:\*\* (.+)/);

    if (nameMatch) data.participant.name = nameMatch[1];
    if (ageMatch) data.participant.age = parseInt(ageMatch[1], 10);
    if (occupationMatch) data.participant.occupation = occupationMatch[1];
    if (backgroundMatch) data.participant.background = backgroundMatch[1];
    if (situationMatch) data.participant.currentSituation = situationMatch[1];
  }

  // Extract key insights
  const insightsMatch = markdown.match(/## Key Insights\n\n([\s\S]*?)\n\n##/);
  if (insightsMatch) {
    const insights = insightsMatch[1]
      .split('\n')
      .filter((line: string) => line.match(/^\d+\./))
      .map((line: string) => line.replace(/^\d+\.\s*/, '').trim());
    data.keyInsights = insights;
  }

  // Extract notable quotes
  const quotesMatch = markdown.match(/## Notable Quotes\n\n([\s\S]*?)\n\n##/);
  if (quotesMatch) {
    const quotes = quotesMatch[1]
      .split('\n')
      .filter((line: string) => line.match(/^\d+\./))
      .map((line: string) => line.replace(/^\d+\.\s*"(.*)"/, '$1').trim());
    data.notableQuotes = quotes;
  }

  // Extract recommendations
  const recommendationsMatch = markdown.match(/## Recommendations\n\n([\s\S]*?)\n\n/);
  if (recommendationsMatch) {
    const recommendations = recommendationsMatch[1]
      .split('\n')
      .filter((line: string) => line.match(/^\d+\./))
      .map((line: string) => line.replace(/^\d+\.\s*/, '').trim());
    data.recommendations = recommendations;
  }

  return data;
}

function escapeHtml(text: string | undefined | null | any): string {
  if (!text) return '';
  
  // ✅ FIX: Handle objects (convert to string first)
  let textStr: string;
  if (typeof text === 'object') {
    // If object has a 'text' or 'content' property, use that
    textStr = text.text || text.content || text.title || JSON.stringify(text);
  } else {
    textStr = String(text);
  }
  
  return textStr
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * 📝 Simple markdown parser for bold, italic, and code
 */
function parseInlineMarkdown(text: string): string {
  if (!text) return '';
  
  // First escape to prevent XSS
  let html = escapeHtml(text);
  
  // Bold: **text** → <strong>text</strong>
  html = html.replace(/\*\*([^\*]+)\*\*/g, '<strong>$1</strong>');
  
  // Italic: *text* → <em>text</em>
  html = html.replace(/\*([^\*]+)\*/g, '<em>$1</em>');
  
  // Code: `text` → <code>text</code>
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  
  return html;
}
