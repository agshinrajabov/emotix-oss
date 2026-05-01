import { apiClient } from './client';

/**
 * UI Design Types
 */
export type DesignStyle = 
  | 'minimal'
  | 'bold'
  | 'playful'
  | 'corporate'
  | 'luxury'
  | 'startup'
  | 'healthcare'
  | 'fintech'
  | 'ecommerce'
  | 'saas';

export type ScreenType = 
  | 'landing'
  | 'dashboard'
  | 'form'
  | 'list'
  | 'detail'
  | 'settings'
  | 'onboarding'
  | 'checkout'
  | 'profile'
  | 'auth';

export interface UIDesign {
  id: string;
  screenName: string;
  screenType: ScreenType;
  style: DesignStyle;
  deviceType: 'mobile' | 'desktop' | 'tablet';
  darkMode: boolean;
  content: string; // SVG content
  metadata: {
    components: string[];
    description: string;
    dimensions: {
      width: number;
      height: number;
    };
    generatedBy: string;
    generationTime?: number;
    primaryColor?: string;
  };
  status: 'generated' | 'copied_to_figma' | 'exported' | 'archived';
  copyCount: number;
  exportCount: number;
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
  project?: {
    id: string;
    name: string;
  };
}

export interface DesignStyleOption {
  value: DesignStyle;
  label: string;
  description: string;
}

/**
 * Get UI designs for a task
 */
export async function getDesignsByTask(taskId: string): Promise<UIDesign[]> {
  const response = await apiClient.get(`/designs/task/${taskId}`);
  return response.data.data;
}

/**
 * Get UI designs for a project
 */
export async function getDesignsByProject(projectId: string): Promise<UIDesign[]> {
  const response = await apiClient.get(`/designs/project/${projectId}`);
  return response.data.data;
}

/**
 * Get UI designs for a workspace
 */
export async function getDesignsByWorkspace(workspaceId: string): Promise<UIDesign[]> {
  const response = await apiClient.get(`/designs/workspace/${workspaceId}`);
  return response.data.data;
}

/**
 * Get single UI design
 */
export async function getDesignById(designId: string): Promise<UIDesign> {
  const response = await apiClient.get(`/designs/${designId}`);
  return response.data.data;
}

/**
 * Mark UI design as copied to Figma
 */
export async function markDesignAsCopied(designId: string): Promise<void> {
  await apiClient.patch(`/designs/${designId}/copy`);
}

/**
 * Get available design styles
 */
export async function getDesignStyles(): Promise<DesignStyleOption[]> {
  const response = await apiClient.get('/designs/meta/styles');
  return response.data.data;
}

/**
 * Copy SVG to clipboard
 */
export async function copySVGToClipboard(svgContent: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(svgContent);
  } catch (error) {
    // Fallback for older browsers
    const textArea = document.createElement('textarea');
    textArea.value = svgContent;
    document.body.appendChild(textArea);
    textArea.select();
    document.execCommand('copy');
    document.body.removeChild(textArea);
  }
}

/**
 * Download design as SVG file
 */
export function downloadDesignAsSVG(design: UIDesign): void {
  const blob = new Blob([design.content], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${design.screenName.replace(/\s+/g, '-').toLowerCase()}-${design.style}-${design.deviceType}.svg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Download design as PNG (using canvas)
 */
export async function downloadDesignAsPNG(design: UIDesign): Promise<void> {
  const { width, height } = design.metadata.dimensions;
  
  // Create a canvas
  const canvas = document.createElement('canvas');
  canvas.width = width * 2; // 2x for retina
  canvas.height = height * 2;
  const ctx = canvas.getContext('2d');
  
  if (!ctx) throw new Error('Could not get canvas context');
  
  // Create image from SVG
  const img = new Image();
  const svgBlob = new Blob([design.content], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(svgBlob);
  
  return new Promise((resolve, reject) => {
    img.onload = () => {
      ctx.scale(2, 2);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      
      // Download
      const link = document.createElement('a');
      link.download = `${design.screenName.replace(/\s+/g, '-').toLowerCase()}-${design.style}-${design.deviceType}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      resolve();
    };
    img.onerror = reject;
    img.src = url;
  });
}

