import axios from 'axios';
import type { TaskDeliveryPackage, PackageSummary, ChapterArtifacts, AppendixData, QualityBreakdown } from '@/types/deliveryPackage';

// ⚠️ CRITICAL: In production, NEXT_PUBLIC_API_URL MUST be set!
// Falling back to localhost will cause silent failures
const API_URL = process.env.NEXT_PUBLIC_API_URL || 
  (typeof window !== 'undefined' && window.location.hostname !== 'localhost' 
    ? 'https://api.emotix.co'  // Production fallback
    : 'http://localhost:3001'); // Development fallback

// Log warning if using fallback in browser
if (typeof window !== 'undefined' && !process.env.NEXT_PUBLIC_API_URL) {
  console.warn('⚠️ NEXT_PUBLIC_API_URL not set! Using fallback:', API_URL);
}

// ============================================================================
// RUNTIME VALIDATION HELPERS (graceful fallback for new fields)
// ============================================================================

/**
 * Validate ChapterArtifacts shape from API response.
 * Returns undefined if the data doesn't match the expected structure.
 */
export function validateChapterArtifacts(data: any): ChapterArtifacts | undefined {
  if (!data || typeof data !== 'object') return undefined;
  if (
    !Array.isArray(data.research) ||
    !Array.isArray(data.designs) ||
    !Array.isArray(data.strategy) ||
    !Array.isArray(data.documents)
  ) {
    return undefined;
  }
  return data as ChapterArtifacts;
}

/**
 * Validate AppendixData shape from API response.
 * Returns undefined if the data doesn't match the expected structure.
 */
export function validateAppendixData(data: any): AppendixData | undefined {
  if (!data || typeof data !== 'object') return undefined;
  // At minimum, it should be a plain object (not an array, not a primitive)
  if (Array.isArray(data)) return undefined;
  return data as AppendixData;
}

/**
 * Validate QualityBreakdown shape from API response.
 * Returns undefined if the data doesn't match the expected structure.
 */
export function validateQualityBreakdown(data: any): QualityBreakdown | undefined {
  if (!data || typeof data !== 'object') return undefined;
  if (Array.isArray(data)) return undefined;
  // All fields should be numbers if present
  const numericKeys = ['crossReferences', 'coverage', 'actionability', 'specificity', 'completeness'];
  for (const key of numericKeys) {
    if (key in data && typeof data[key] !== 'number') return undefined;
  }
  return data as QualityBreakdown;
}

// Get all packages for workspace
export async function getWorkspacePackages(
  workspaceId: string,
  token: string
): Promise<TaskDeliveryPackage[]> {
  const response = await axios.get(
    `${API_URL}/api/delivery-packages/workspace/${workspaceId}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return response.data.data;
}

// Get lightweight summaries for workspace (no artifact content)
export async function getWorkspacePackageSummaries(
  workspaceId: string,
  token: string
): Promise<PackageSummary[]> {
  const response = await axios.get(
    `${API_URL}/api/delivery-packages/workspace/${workspaceId}/summaries`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return response.data.data;
}

// Get all packages for project
export async function getProjectPackages(
  projectId: string,
  token: string
): Promise<TaskDeliveryPackage[]> {
  const response = await axios.get(
    `${API_URL}/api/delivery-packages/project/${projectId}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return response.data.data;
}

// Get single package by ID
export async function getPackageById(
  packageId: string,
  token: string
): Promise<TaskDeliveryPackage> {
  const response = await axios.get(
    `${API_URL}/api/delivery-packages/${packageId}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return response.data.data;
}

// Create package from task
export async function createPackageFromTask(
  taskId: string,
  token: string
): Promise<TaskDeliveryPackage> {
  const response = await axios.post(
    `${API_URL}/api/delivery-packages/task/${taskId}`,
    {},
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return response.data.data;
}

// Regenerate package
export async function regeneratePackage(
  packageId: string,
  token: string
): Promise<TaskDeliveryPackage> {
  const response = await axios.put(
    `${API_URL}/api/delivery-packages/${packageId}/regenerate`,
    {},
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return response.data.data;
}

// Track download
export async function trackDownload(
  packageId: string,
  token: string
): Promise<void> {
  await axios.post(
    `${API_URL}/api/delivery-packages/${packageId}/download`,
    {},
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
}

// Delete package
export async function deletePackage(
  packageId: string,
  token: string
): Promise<void> {
  await axios.delete(
    `${API_URL}/api/delivery-packages/${packageId}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
}

// Share status response
export interface ShareStatus {
  isPublic: boolean;
  shareToken: string | null;
  shareUrl: string | null;
  sharedAt: string | null;
}

// Get share status
export async function getShareStatus(
  packageId: string,
  token: string
): Promise<ShareStatus> {
  const response = await axios.get(
    `${API_URL}/api/delivery-packages/${packageId}/share-status`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return response.data.data;
}

// Enable or disable sharing
export async function toggleSharing(
  packageId: string,
  token: string,
  enable: boolean = true
): Promise<ShareStatus> {
  const response = await axios.post(
    `${API_URL}/api/delivery-packages/${packageId}/share`,
    { enable },
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return response.data.data;
}

// Get public report (no auth required)
export async function getPublicReport(
  shareToken: string
): Promise<TaskDeliveryPackage> {
  const response = await axios.get(
    `${API_URL}/api/delivery-packages/public/${shareToken}`
  );
  return response.data.data;
}

// Export package as PDF
export async function exportPackagePDF(
  packageId: string,
  token: string,
  filename?: string
): Promise<void> {
  const response = await axios.post(
    `${API_URL}/api/delivery-packages/${packageId}/export-pdf`,
    { orientation: 'portrait' },
    {
      headers: { Authorization: `Bearer ${token}` },
      responseType: 'blob',
    }
  );

  // Create download link
  const blob = new Blob([response.data], { type: 'application/pdf' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || `report.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

// Export package as JSON
export function exportPackageJSON(
  pkg: TaskDeliveryPackage,
  filename?: string
): void {
  const jsonContent = JSON.stringify(pkg, null, 2);
  const blob = new Blob([jsonContent], { type: 'application/json' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || `report.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

// Helper to convert markdown-style text to HTML
function markdownToHtml(text: string): string {
  if (!text) return '';
  return text
    // Bold: **text** or __text__
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    // Italic: *text* or _text_
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/_([^_]+)_/g, '<em>$1</em>')
    // Line breaks
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br>')
    // Bullet points
    .replace(/^\s*[-*]\s+/gm, '• ');
}

// Helper to escape HTML
function escapeHtml(text: string): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Export package as HTML
export function exportPackageHTML(
  pkg: TaskDeliveryPackage,
  filename?: string
): void {
  // Helper to render list items
  const renderListItem = (item: any, _index: number): string => {
    if (typeof item === 'string') {
      return `<li>${markdownToHtml(item)}</li>`;
    }
    if (item.title && item.description) {
      return `<li><strong>${escapeHtml(item.title)}</strong>: ${markdownToHtml(item.description)}</li>`;
    }
    if (item.title) {
      return `<li><strong>${escapeHtml(item.title)}</strong></li>`;
    }
    return `<li>${markdownToHtml(String(item))}</li>`;
  };

  // Helper to render table from array of objects
  const renderTable = (data: any[], title?: string): string => {
    if (!data || data.length === 0) return '';
    const firstItem = data[0];
    if (typeof firstItem !== 'object') return '';
    
    const headers = Object.keys(firstItem);
    return `
      ${title ? `<h3>${escapeHtml(title)}</h3>` : ''}
      <table>
        <thead>
          <tr>${headers.map(h => `<th>${escapeHtml(h.replace(/([A-Z])/g, ' $1').trim())}</th>`).join('')}</tr>
        </thead>
        <tbody>
          ${data.map(row => `
            <tr>${headers.map(h => `<td>${markdownToHtml(String(row[h] || ''))}</td>`).join('')}</tr>
          `).join('')}
        </tbody>
      </table>
    `;
  };

  // Build custom sections HTML
  let customSectionsHTML = '';
  if (pkg.customSections) {
    Object.entries(pkg.customSections).forEach(([key, value]) => {
      const sectionTitle = key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());
      
      if (Array.isArray(value) && value.length > 0) {
        const firstItem = value[0];
        if (typeof firstItem === 'object') {
          // Table data
          customSectionsHTML += `
            <h2>${escapeHtml(sectionTitle)}</h2>
            ${renderTable(value)}
          `;
        } else {
          // Simple list
          customSectionsHTML += `
            <h2>${escapeHtml(sectionTitle)}</h2>
            <ul>${value.map((item, i) => renderListItem(item, i)).join('')}</ul>
          `;
        }
      } else if (typeof value === 'object' && value !== null) {
        // Key-value pairs
        customSectionsHTML += `
          <h2>${escapeHtml(sectionTitle)}</h2>
          <div class="info-grid">
            ${Object.entries(value).map(([k, v]) => `
              <div class="info-item">
                <span class="info-label">${escapeHtml(k.replace(/([A-Z])/g, ' $1').trim())}:</span>
                <span class="info-value">${markdownToHtml(String(v))}</span>
              </div>
            `).join('')}
          </div>
        `;
      } else if (typeof value === 'string' && value) {
        // Check if it contains SVG - skip SVGs in HTML export
        if (value.includes('<svg')) {
          customSectionsHTML += `
            <h2>${escapeHtml(sectionTitle)}</h2>
            <p class="note">Visual chart available in PDF export</p>
          `;
        } else {
          customSectionsHTML += `
            <h2>${escapeHtml(sectionTitle)}</h2>
            <p>${markdownToHtml(value)}</p>
          `;
        }
      }
    });
  }

  // Build HTML document
  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(pkg.title || 'Report')}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { 
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
      font-size: 14px;
      line-height: 1.7;
      color: #1f2937;
      background: #ffffff;
      padding: 48px;
      max-width: 900px;
      margin: 0 auto;
    }
    h1 { font-size: 32px; font-weight: 700; margin-bottom: 12px; color: #0f1013; line-height: 1.2; }
    h2 { font-size: 22px; font-weight: 600; margin: 40px 0 20px; color: #0f1013; border-bottom: 3px solid #6172f3; padding-bottom: 10px; }
    h3 { font-size: 17px; font-weight: 600; margin: 28px 0 14px; color: #374151; }
    p { margin-bottom: 16px; line-height: 1.8; }
    strong { font-weight: 600; color: #0f1013; }
    em { font-style: italic; }
    .meta { color: #6b7280; font-size: 14px; margin-bottom: 32px; display: flex; align-items: center; gap: 8px; }
    .status-badge { 
      background: #dcfce7; 
      color: #166534; 
      padding: 4px 12px; 
      border-radius: 20px; 
      font-size: 12px; 
      font-weight: 600; 
      text-transform: uppercase;
    }
    .summary { 
      background: linear-gradient(135deg, #f8f9ff 0%, #f0f4ff 100%); 
      border-left: 4px solid #6172f3; 
      padding: 24px 28px; 
      margin-bottom: 32px; 
      border-radius: 0 12px 12px 0; 
    }
    .summary p { margin-bottom: 12px; }
    .summary p:last-child { margin-bottom: 0; }
    ul, ol { margin-left: 28px; margin-bottom: 20px; }
    li { margin-bottom: 12px; padding-left: 8px; }
    ol li { list-style-type: decimal; }
    ul li { list-style-type: disc; }
    table { 
      width: 100%; 
      border-collapse: collapse; 
      margin: 20px 0; 
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }
    th, td { 
      padding: 14px 16px; 
      text-align: left; 
      border-bottom: 1px solid #e5e7eb; 
    }
    th { 
      background: #f8f9fa; 
      font-weight: 600; 
      color: #374151;
      text-transform: capitalize;
    }
    tr:last-child td { border-bottom: none; }
    tr:hover { background: #f9fafb; }
    .info-grid { display: flex; flex-direction: column; gap: 12px; }
    .info-item { display: flex; gap: 8px; }
    .info-label { font-weight: 600; color: #374151; min-width: 150px; }
    .info-value { color: #6b7280; }
    .note { 
      background: #fef3c7; 
      border: 1px solid #f59e0b; 
      padding: 12px 16px; 
      border-radius: 8px; 
      color: #92400e;
      font-size: 13px;
    }
    .insights-card {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 20px;
      margin-bottom: 16px;
    }
    .insights-card strong { display: block; margin-bottom: 8px; }
    .footer { 
      margin-top: 60px; 
      padding-top: 24px; 
      border-top: 2px solid #e5e7eb; 
      text-align: center; 
      color: #9ca3af; 
      font-size: 13px; 
    }
    @media print {
      body { padding: 20px; }
      h2 { page-break-before: auto; }
      table { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <h1>${escapeHtml(pkg.title || 'Research Report')}</h1>
  <p class="meta">
    ${pkg.createdAt ? new Date(pkg.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : ''}
    ${pkg.status ? `<span class="status-badge">${pkg.status}</span>` : ''}
  </p>
  
  ${pkg.executiveSummary ? `
  <h2>Executive Summary</h2>
  <div class="summary">
    <p>${markdownToHtml(pkg.executiveSummary)}</p>
  </div>
  ` : ''}
  
  ${pkg.keyFindings && pkg.keyFindings.length > 0 ? `
  <h2>Key Findings</h2>
  <ol>
    ${pkg.keyFindings.map((f, i) => renderListItem(f, i)).join('')}
  </ol>
  ` : ''}

  ${pkg.insights && pkg.insights.length > 0 ? `
  <h2>Key Insights</h2>
  <ol>
    ${pkg.insights.map((insight, i) => renderListItem(insight, i)).join('')}
  </ol>
  ` : ''}
  
  ${pkg.recommendations && pkg.recommendations.length > 0 ? `
  <h2>Recommendations</h2>
  <ol>
    ${pkg.recommendations.map((r, i) => renderListItem(r, i)).join('')}
  </ol>
  ` : ''}

  ${pkg.nextSteps && pkg.nextSteps.length > 0 ? `
  <h2>Next Steps</h2>
  <ol>
    ${pkg.nextSteps.map((step, i) => renderListItem(step, i)).join('')}
  </ol>
  ` : ''}

  ${customSectionsHTML}

  ${pkg.methodology ? `
  <h2>Methodology</h2>
  <div class="summary">
    <p>${markdownToHtml(pkg.methodology)}</p>
  </div>
  ` : ''}

  ${pkg.researchSources && pkg.researchSources.length > 0 ? `
  <h2>Research Sources</h2>
  <table>
    <thead>
      <tr>
        <th>Source</th>
        <th>Type</th>
        <th>Relevance</th>
      </tr>
    </thead>
    <tbody>
      ${pkg.researchSources.map(source => `
        <tr>
          <td><a href="${escapeHtml(source.url || '#')}" target="_blank">${escapeHtml(source.title || 'Untitled')}</a></td>
          <td>${escapeHtml(source.sourceType || 'Web')}</td>
          <td>${source.relevanceScore ? `${Math.round(source.relevanceScore * 100)}%` : 'N/A'}</td>
        </tr>
      `).join('')}
    </tbody>
  </table>
  ` : ''}
  
  <div class="footer">
    <p>Generated by Emotix AI Team Platform</p>
    <p style="margin-top: 8px; font-size: 11px; color: #d1d5db;">
      ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
    </p>
  </div>
</body>
</html>
  `.trim();

  const blob = new Blob([htmlContent], { type: 'text/html' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || `report.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

// ============================================================================
// DEPLOYMENT SUBDOMAIN MANAGEMENT
// ============================================================================

/**
 * Change the subdomain for a project's deployment
 */
export async function changeDeploymentSubdomain(
  projectId: string,
  newSubdomain: string,
  token: string
): Promise<{ success: boolean; deploymentUrl?: string; error?: string }> {
  const response = await axios.patch(
    `${API_URL}/api/projects/${projectId}/deployment/subdomain`,
    { subdomain: newSubdomain },
    {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 120000, // 2 min — deployment can take time
    }
  );
  return response.data;
}

/**
 * Check if a subdomain is available
 */
export async function checkSubdomainAvailability(
  subdomain: string,
  token: string,
  excludeProjectId?: string
): Promise<{ available: boolean; sanitized: string }> {
  const params = excludeProjectId ? `?projectId=${encodeURIComponent(excludeProjectId)}` : '';
  const response = await axios.get(
    `${API_URL}/api/deployments/check-subdomain/${encodeURIComponent(subdomain)}${params}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return response.data;
}

// ============================================================================
// PITCH DECK GENERATION
// ============================================================================

export interface PitchDeckData {
  html: string;
  slides: { title: string; content: string; notes?: string }[];
  totalSlides: number;
  title: string;
  generatedAt: string;
}

/**
 * Generate a pitch deck from a delivery package
 */
export async function generatePitchDeck(
  packageId: string,
  token: string
): Promise<PitchDeckData> {
  const response = await axios.post(
    `${API_URL}/api/delivery-packages/${packageId}/generate-pitch-deck`,
    {},
    {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 120000, // 2 min timeout — AI generation can take time
    }
  );
  return response.data.data;
}

// ============================================================================
// HUMAN REVIEW API FUNCTIONS
// ============================================================================

export interface QualityGateResult {
  score: number;
  level: 'excellent' | 'good' | 'fair' | 'poor';
  needsHumanReview: boolean;
  reasoning: string;
  strengths: string[];
  improvements: string[];
  autoApproved: boolean;
}

export interface QualityInfo {
  packageId: string;
  status: string;
  qualityGate: QualityGateResult | null;
  humanReview: {
    action: 'approve' | 'request_changes' | 'reject';
    reviewerId: string;
    reviewerName: string;
    notes?: string;
    qualityOverride?: number;
    reviewedAt: string;
  } | null;
  reviewedBy: { id: string; name: string } | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
}

/**
 * Run lightweight quality gate validation on a package
 */
export async function validatePackageQuality(
  packageId: string,
  token: string,
  options?: {
    autoApproveThreshold?: number;
    humanReviewThreshold?: number;
  }
): Promise<QualityGateResult> {
  const response = await fetch(`${API_URL}/api/delivery-packages/${packageId}/validate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(options || {}),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to validate package');
  }

  const result = await response.json();
  return result.data;
}

/**
 * Get packages that need human review for a workspace
 */
export async function getPackagesNeedingReview(
  workspaceId: string,
  token: string
): Promise<TaskDeliveryPackage[]> {
  const response = await fetch(`${API_URL}/api/delivery-packages/workspace/${workspaceId}/needs-review`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to get packages needing review');
  }

  const result = await response.json();
  return result.data;
}

/**
 * Submit human review for a package
 */
export async function submitHumanReview(
  packageId: string,
  token: string,
  action: 'approve' | 'request_changes' | 'reject',
  notes?: string,
  qualityOverride?: number
): Promise<TaskDeliveryPackage> {
  const response = await fetch(`${API_URL}/api/delivery-packages/${packageId}/review`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      action,
      notes,
      qualityOverride,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to submit review');
  }

  const result = await response.json();
  return result.data;
}

/**
 * Get quality information for a package
 */
export async function getPackageQualityInfo(
  packageId: string,
  token: string
): Promise<QualityInfo> {
  const response = await fetch(`${API_URL}/api/delivery-packages/${packageId}/quality`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to get quality info');
  }

  const result = await response.json();
  return result.data;
}

