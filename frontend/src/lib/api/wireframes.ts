/**
 * Wireframe API Client
 * NO MOCK DATA - All wireframes are AI-generated via backend
 */

import { apiClient } from './client';

export interface Wireframe {
  id: string;
  type: 'svg';
  content: string; // SVG code
  metadata: {
    pageName: string;
    deviceType: 'mobile' | 'desktop' | 'tablet';
    components: string[];
    layoutDescription: string;
    dimensions: {
      width: number;
      height: number;
    };
    generatedBy: 'ai_agent';
    generationTime?: number;
  };
  status: 'generated' | 'copied_to_figma' | 'archived';
  copyCount: number;
  createdAt: string;
  updatedAt: string;
  agent: {
    id: string;
    name: string;
    role: string;
  };
  task?: {
    id: string;
    title: string;
  };
  project: {
    id: string;
    name: string;
  };
}

/**
 * Get wireframes for a task
 */
export async function getTaskWireframes(taskId: string): Promise<Wireframe[]> {
  const response = await apiClient.get(`/api/wireframes/task/${taskId}`);
  return response.data.data;
}

/**
 * Get wireframes for a project
 */
export async function getProjectWireframes(projectId: string): Promise<Wireframe[]> {
  const response = await apiClient.get(`/api/wireframes/project/${projectId}`);
  return response.data.data;
}

/**
 * Mark wireframe as copied to Figma
 */
export async function markWireframeAsCopied(wireframeId: string): Promise<void> {
  await apiClient.patch(`/api/wireframes/${wireframeId}/copy`);
}

/**
 * Download wireframe as SVG file
 */
export function downloadWireframeAsSVG(wireframe: Wireframe): void {
  const blob = new Blob([wireframe.content], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${wireframe.metadata.pageName.replace(/\s+/g, '_')}_${wireframe.metadata.deviceType}.svg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Copy SVG content to clipboard
 */
export async function copySVGToClipboard(svgContent: string): Promise<void> {
  await navigator.clipboard.writeText(svgContent);
}

