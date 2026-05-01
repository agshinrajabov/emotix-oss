import { AppDataSource } from '../config/database';
import { UIDesign } from '../models/UIDesign';
import { Task } from '../models/Task';
import { Agent } from '../models/Agent';
import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { CostTrackingService } from './CostTrackingService';
import { 
  TypographyResolver, 
  TYPOGRAPHY_STYLES, 
  ICON_CATEGORIES 
} from '../utils/DesignSystem';
import { IconService } from './IconService';

/**
 * Design Style Presets
 * Each style has its own personality, colors, and visual language
 */
export type DesignStyle = 
  | 'minimal'      // Clean, lots of whitespace, subtle colors
  | 'bold'         // Strong colors, big typography, impactful
  | 'playful'      // Rounded shapes, vibrant colors, fun
  | 'corporate'    // Professional, blue tones, trustworthy
  | 'luxury'       // Dark themes, gold accents, elegant
  | 'startup'      // Modern gradients, fresh, innovative
  | 'healthcare'   // Calming blues/greens, accessible, clean
  | 'fintech'      // Trust-inspiring, data-focused, professional
  | 'ecommerce'    // Product-focused, conversion-optimized
  | 'saas';        // Dashboard-ready, feature-rich, organized

/**
 * Color Palette Configuration
 */
interface ColorPalette {
  primary: string;
  primaryLight: string;
  primaryDark: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  surfaceElevated: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  success: string;
  warning: string;
  error: string;
  gradient?: string;
}

/**
 * Design Generation Parameters
 */
export interface GenerateDesignParams {
  screenName: string;
  screenType: 'landing' | 'dashboard' | 'form' | 'list' | 'detail' | 'settings' | 'onboarding' | 'checkout' | 'profile' | 'auth';
  deviceType: 'mobile' | 'desktop' | 'tablet';
  style: DesignStyle;
  components: string[];
  description: string;
  brandColors?: {
    primary?: string;
    secondary?: string;
  };
  darkMode?: boolean;
  // Output format: 'svg' for Figma import, 'html' for deployable code
  outputFormat?: 'svg' | 'html';
  // Project context (optional - for better design alignment)
  // Includes ALL project details for comprehensive AI understanding
  projectContext?: {
    // Basic Info
    name?: string;
    description?: string | null;
    status?: string;
    deadline?: Date | null;
    
    // Project Type & Industry
    projectType?: string | null; // 'web_app', 'mobile_app', 'website', 'design_system', 'research', 'other'
    industry?: string | null; // 'fintech', 'healthcare', 'ecommerce', 'saas', 'education', etc.
    websiteUrl?: string | null;
    appName?: string | null;
    
    // Target Audience
    targetAudience?: {
      demographics?: string;
      userPersonas?: string[];
      marketSize?: string;
    } | null;
    
    // Goals & Objectives
    goals?: {
      primary?: string;
      secondary?: string[];
      successMetrics?: string[];
    } | null;
    
    // Technical Context
    technicalContext?: {
      platform?: string[];
      techStack?: string[];
      integrations?: string[];
    } | null;
    
    // Competitors & References
    competitorsAndReferences?: {
      competitors?: string[];
      inspirations?: string[];
      differentiators?: string;
    } | null;
    
    // Constraints & Requirements
    constraints?: {
      budget?: string;
      timeline?: string;
      teamSize?: string;
      mustHaveFeatures?: string[];
    } | null;
    
    // Research Phase
    researchNeeds?: {
      userResearchNeeded?: boolean;
      competitorAnalysisNeeded?: boolean;
      marketResearchNeeded?: boolean;
      usabilityTestingNeeded?: boolean;
      researchNotes?: string;
    } | null;
    
    // Design Requirements
    designRequirements?: {
      designSystemNeeded?: boolean;
      brandGuidelines?: string;
      accessibilityLevel?: string; // 'WCAG AA', 'WCAG AAA'
      designNotes?: string;
    } | null;
    
    // Project Stage
    stage?: string | null; // 'discovery', 'research', 'design', 'development', 'testing', 'launch', 'post-launch'
    
    // AI Context
    aiContext?: string | null; // Any additional context user wants AI to know
  };
  // Cost tracking context (optional)
  workspaceId?: string;
  agentId?: string;
  taskId?: string;
  userId?: string;
}

interface SaveDesignParams {
  task: Task;
  agent: Agent;
  content: string;
  metadata: {
    screenName: string;
    screenType: 'landing' | 'dashboard' | 'form' | 'list' | 'detail' | 'settings' | 'onboarding' | 'checkout' | 'profile' | 'auth';
    style: DesignStyle;
    deviceType: 'mobile' | 'desktop' | 'tablet';
    components: string[];
    description: string;
    dimensions: { width: number; height: number };
    generationTime?: number;
    darkMode?: boolean;
    primaryColor?: string;
  };
}

/**
 * DesignGeneratorService
 * 
 * Creates HIGH-FIDELITY, polished UI designs using AI.
 * This is a SEPARATE system from wireframes - wireframes are for layout exploration,
 * this tool creates production-ready visual designs.
 * 
 * Features:
 * - Modern design system with proper color theory
 * - Typography hierarchy (display, heading, body, caption)
 * - Shadows and depth for visual hierarchy
 * - Rounded corners and soft edges
 * - Icon integration (Lucide-style SVG paths)
 * - Gradient support
 * - Dark mode support
 * - Multiple style presets
 */
export class DesignGeneratorService {
  /**
   * Device dimensions
   */
  private static readonly DEVICE_DIMENSIONS = {
    mobile: { width: 390, height: 844 },   // iPhone 14 Pro
    tablet: { width: 834, height: 1194 },  // iPad Pro 11"
    desktop: { width: 1440, height: 900 }, // Standard desktop
  };

  /**
   * Style-specific color palettes
   */
  private static readonly STYLE_PALETTES: Record<DesignStyle, ColorPalette> = {
    minimal: {
      primary: '#000000',
      primaryLight: '#333333',
      primaryDark: '#000000',
      secondary: '#666666',
      accent: '#0066FF',
      background: '#FFFFFF',
      surface: '#FAFAFA',
      surfaceElevated: '#FFFFFF',
      text: '#111111',
      textSecondary: '#666666',
      textMuted: '#999999',
      border: '#E5E5E5',
      success: '#00C853',
      warning: '#FFB300',
      error: '#FF3D00',
    },
    bold: {
      primary: '#FF3366',
      primaryLight: '#FF6699',
      primaryDark: '#CC0044',
      secondary: '#6633FF',
      accent: '#00FFCC',
      background: '#0A0A0A',
      surface: '#1A1A1A',
      surfaceElevated: '#2A2A2A',
      text: '#FFFFFF',
      textSecondary: '#CCCCCC',
      textMuted: '#888888',
      border: '#333333',
      success: '#00FF88',
      warning: '#FFCC00',
      error: '#FF4444',
      gradient: 'linear-gradient(135deg, #FF3366 0%, #6633FF 100%)',
    },
    playful: {
      primary: '#7C3AED',
      primaryLight: '#A78BFA',
      primaryDark: '#5B21B6',
      secondary: '#F472B6',
      accent: '#34D399',
      background: '#FFFBF5',
      surface: '#FFF7ED',
      surfaceElevated: '#FFFFFF',
      text: '#1F2937',
      textSecondary: '#6B7280',
      textMuted: '#9CA3AF',
      border: '#FED7AA',
      success: '#10B981',
      warning: '#F59E0B',
      error: '#EF4444',
      gradient: 'linear-gradient(135deg, #7C3AED 0%, #F472B6 50%, #34D399 100%)',
    },
    corporate: {
      primary: '#1E40AF',
      primaryLight: '#3B82F6',
      primaryDark: '#1E3A8A',
      secondary: '#0891B2',
      accent: '#0D9488',
      background: '#F8FAFC',
      surface: '#FFFFFF',
      surfaceElevated: '#FFFFFF',
      text: '#0F172A',
      textSecondary: '#475569',
      textMuted: '#94A3B8',
      border: '#E2E8F0',
      success: '#059669',
      warning: '#D97706',
      error: '#DC2626',
    },
    luxury: {
      primary: '#B8860B',
      primaryLight: '#DAA520',
      primaryDark: '#8B6914',
      secondary: '#1A1A2E',
      accent: '#E6BE8A',
      background: '#0D0D0D',
      surface: '#1A1A1A',
      surfaceElevated: '#262626',
      text: '#FAFAFA',
      textSecondary: '#D4D4D4',
      textMuted: '#737373',
      border: '#404040',
      success: '#22C55E',
      warning: '#EAB308',
      error: '#EF4444',
      gradient: 'linear-gradient(135deg, #B8860B 0%, #E6BE8A 100%)',
    },
    startup: {
      primary: '#8B5CF6',
      primaryLight: '#A78BFA',
      primaryDark: '#7C3AED',
      secondary: '#06B6D4',
      accent: '#F43F5E',
      background: '#FFFFFF',
      surface: '#F5F3FF',
      surfaceElevated: '#FFFFFF',
      text: '#18181B',
      textSecondary: '#52525B',
      textMuted: '#A1A1AA',
      border: '#E4E4E7',
      success: '#22C55E',
      warning: '#F59E0B',
      error: '#EF4444',
      gradient: 'linear-gradient(135deg, #8B5CF6 0%, #06B6D4 100%)',
    },
    healthcare: {
      primary: '#0D9488',
      primaryLight: '#14B8A6',
      primaryDark: '#0F766E',
      secondary: '#3B82F6',
      accent: '#22D3EE',
      background: '#F0FDFA',
      surface: '#FFFFFF',
      surfaceElevated: '#FFFFFF',
      text: '#134E4A',
      textSecondary: '#5EEAD4',
      textMuted: '#99F6E4',
      border: '#CCFBF1',
      success: '#10B981',
      warning: '#F59E0B',
      error: '#EF4444',
    },
    fintech: {
      primary: '#0EA5E9',
      primaryLight: '#38BDF8',
      primaryDark: '#0284C7',
      secondary: '#6366F1',
      accent: '#22D3EE',
      background: '#0F172A',
      surface: '#1E293B',
      surfaceElevated: '#334155',
      text: '#F8FAFC',
      textSecondary: '#CBD5E1',
      textMuted: '#64748B',
      border: '#334155',
      success: '#10B981',
      warning: '#F59E0B',
      error: '#EF4444',
      gradient: 'linear-gradient(135deg, #0EA5E9 0%, #6366F1 100%)',
    },
    ecommerce: {
      primary: '#F97316',
      primaryLight: '#FB923C',
      primaryDark: '#EA580C',
      secondary: '#0EA5E9',
      accent: '#84CC16',
      background: '#FFFFFF',
      surface: '#FFF7ED',
      surfaceElevated: '#FFFFFF',
      text: '#1C1917',
      textSecondary: '#57534E',
      textMuted: '#A8A29E',
      border: '#E7E5E4',
      success: '#22C55E',
      warning: '#EAB308',
      error: '#EF4444',
    },
    saas: {
      primary: '#6366F1',
      primaryLight: '#818CF8',
      primaryDark: '#4F46E5',
      secondary: '#EC4899',
      accent: '#14B8A6',
      background: '#F9FAFB',
      surface: '#FFFFFF',
      surfaceElevated: '#FFFFFF',
      text: '#111827',
      textSecondary: '#4B5563',
      textMuted: '#9CA3AF',
      border: '#E5E7EB',
      success: '#10B981',
      warning: '#F59E0B',
      error: '#EF4444',
      gradient: 'linear-gradient(135deg, #6366F1 0%, #EC4899 100%)',
    },
  };

  /**
   * Icon & Typography Resolution
   * 
   * Uses DYNAMIC IconService with npm packages:
   * - 1,500+ UI icons from Lucide (loaded at runtime)
   * - 3,000+ brand icons from Simple Icons (loaded at runtime)
   * - Iconify API fallback for 200,000+ additional icons
   * 
   * HOW IT WORKS:
   * 1. AI specifies icon by semantic name (e.g., "shopping-cart", "profile", "rocket")
   * 2. IconService resolves from npm packages (NOT hardcoded)
   * 3. If not found locally, falls back to Iconify API
   * 4. System is truly DYNAMIC - no code changes needed for new icons
   */
  private static getIcon(name: string): string {
    // Use sync method for template string interpolation
    const result = IconService.getIconSync(name);
    if (!result.found) {
      logger.warn(`Icon "${name}" not found locally, using fallback`);
    }
    return result.path;
  }
  
  /**
   * Get typography for a style
   */
  private static getTypography(style: keyof typeof TYPOGRAPHY_STYLES = 'modern') {
    return TypographyResolver.getStack(style);
  }
  

  /**
   * Generate high-fidelity UI design
   */
  static async generateDesign(params: GenerateDesignParams): Promise<string> {
    const { screenName, screenType, deviceType, style, components, description, brandColors, darkMode, projectContext, outputFormat = 'svg' } = params;
    const dimensions = this.DEVICE_DIMENSIONS[deviceType];
    const palette = this.getColorPalette(style, brandColors, darkMode);

    // 🎨 OVERRIDE: Use Project Visual Identity if available
    // This ensures consistency between deployed website and UI designs
    if ((projectContext?.designRequirements as any)?.visualIdentity) {
      // @ts-ignore - visualIdentity is injected dynamically
      const vid = (projectContext.designRequirements as any).visualIdentity;
      if (vid.primaryColor) palette.primary = vid.primaryColor;
      if (vid.accentColor) palette.accent = vid.accentColor;
      if (vid.backgroundColor) palette.background = vid.backgroundColor;
      
      // Auto-adjust surface colors based on new identity
      if (vid.theme === 'dark') {
          palette.surface = '#1E293B';
          palette.text = '#F8FAFC';
      } else if (vid.theme === 'light') {
          palette.surface = '#F8FAFC';
          palette.text = '#1E293B';
      }
      
      logger.info('🎨 Applied Visual Identity override', { 
        primary: palette.primary,
        theme: vid.theme 
      });
    }

    logger.info('🎨 Generating high-fidelity UI design', {
      screenName,
      screenType,
      deviceType,
      style,
      dimensions,
      componentsCount: components.length,
      hasProjectContext: !!projectContext,
      outputFormat,
    });

    // Choose prompt builder based on output format
    const prompt = outputFormat === 'html' 
      ? this.buildHtmlDesignPrompt(screenName, screenType, deviceType, dimensions, style, components, description, palette, projectContext)
      : this.buildDesignPrompt(screenName, screenType, deviceType, dimensions, style, components, description, palette, projectContext);

    const systemPrompt = outputFormat === 'html'
      ? this.getHtmlSystemPrompt(style, palette)
      : this.getSystemPrompt(style, palette);

    const startTime = Date.now();

    try {
      const aiResponse = await UnifiedAIService.complete({
        taskTitle: `Generate ${style} ${deviceType} UI design for ${screenName}`,
        taskDescription: description,
        workspaceId: params.workspaceId,
        taskId: params.taskId,
        systemPrompt,
        userPrompt: prompt,
        forceModel: 'gemini-2.5-pro', // 🚀 UPGRADE: Best spatial reasoning
        temperature: 0.3, // Reduced temperature for more stable layouts
        maxTokens: 12000,
      });

      const generationTime = Date.now() - startTime;

      // Track cost
      if (params.workspaceId) {
        await CostTrackingService.logApiCall({
          userId: params.userId,
          workspaceId: params.workspaceId,
          agentId: params.agentId,
          taskId: params.taskId,
          apiType: 'ui_design_generation',
          model: aiResponse.model,
          endpoint: '/chat/completions',
          inputTokens: aiResponse.inputTokens,
          outputTokens: aiResponse.outputTokens,
          executionTimeMs: generationTime,
        });
        
        logger.info('💰 Design generation cost tracked', {
          model: aiResponse.model,
          inputTokens: aiResponse.inputTokens,
          outputTokens: aiResponse.outputTokens,
          cost: aiResponse.cost,
          workspaceId: params.workspaceId,
          tool: 'create_ui_design',
          screenName,
          style,
          deviceType,
          outputFormat,
        });
      }

      let content = aiResponse.content || '';

      if (outputFormat === 'html') {
        // Extract HTML content
        const htmlMatch = content.match(/<!DOCTYPE html>[\s\S]*<\/html>/i) || 
                          content.match(/<html[\s\S]*<\/html>/i) ||
                          content.match(/<div[\s\S]*<\/div>/i);
        if (htmlMatch) {
          content = htmlMatch[0];
        }
        content = content.trim();

        // Add metadata comment
        content = `<!-- Emotix AI Design: ${screenName} -->
<!-- Style: ${style} | Device: ${deviceType} (${dimensions.width}x${dimensions.height}) -->
<!-- Screen Type: ${screenType} | Dark Mode: ${darkMode || false} -->
<!-- Generated: ${new Date().toISOString()} -->
<!-- This is deployable HTML/CSS - copy directly to your project -->
${content}`;

        logger.info('✅ High-fidelity HTML design generated successfully', {
          screenName,
          style,
          generationTime,
          htmlLength: content.length,
        });

        return content;
      } else {
        // Extract SVG
        const svgMatch = content.match(/<svg[\s\S]*?<\/svg>/i);
        if (svgMatch) {
          content = svgMatch[0];
        }
        content = content.trim();

        if (!content.startsWith('<svg')) {
          throw new Error('Generated content is not valid SVG');
        }

        // Add metadata for Figma
        content = content.replace(
          '<svg',
          `<!-- Emotix AI Design: ${screenName} -->
<!-- Style: ${style} | Device: ${deviceType} (${dimensions.width}x${dimensions.height}) -->
<!-- Screen Type: ${screenType} | Dark Mode: ${darkMode || false} -->
<!-- Generated: ${new Date().toISOString()} -->
<!-- Copy this SVG directly to Figma for further editing -->
<svg`
        );

        logger.info('✅ High-fidelity SVG design generated successfully', {
          screenName,
          style,
          generationTime,
          svgLength: content.length,
        });

        return content;
      }
    } catch (error) {
      logger.error('❌ Failed to generate UI design', {
        screenName,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw new Error(`Failed to generate design: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * System prompt for HTML/CSS design generation
   */
  private static getHtmlSystemPrompt(style: DesignStyle, palette: ColorPalette): string {
    return `You are a SENIOR FRONTEND DEVELOPER and UI/UX DESIGNER creating production-ready HTML/CSS.
Your code is clean, semantic, responsive, and follows web best practices.

🎯 OUTPUT REQUIREMENTS:
- Valid, semantic HTML5
- Modern CSS with CSS Variables for colors
- Fully responsive (mobile-first approach)
- Interactive elements (buttons, forms) with hover states
- Smooth transitions (200-300ms)
- NO external dependencies (no frameworks, no CDN links)
- All styles inline or in a <style> tag

🎨 2024 DESIGN TRENDS:
- Glass morphism (backdrop-filter: blur)
- Smooth gradients
- Large bold typography
- Generous whitespace
- Subtle shadows for depth
- Rounded corners (12-24px)

COLOR PALETTE (USE AS CSS VARIABLES):
:root {
  --primary: ${palette.primary};
  --primary-light: ${palette.primaryLight};
  --primary-dark: ${palette.primaryDark};
  --secondary: ${palette.secondary};
  --accent: ${palette.accent};
  --background: ${palette.background};
  --surface: ${palette.surface};
  --surface-elevated: ${palette.surfaceElevated};
  --text: ${palette.text};
  --text-secondary: ${palette.textSecondary};
  --text-muted: ${palette.textMuted};
  --border: ${palette.border};
  --success: ${palette.success};
  --warning: ${palette.warning};
  --error: ${palette.error};
}

STYLE: "${style.toUpperCase()}"
${this.getStylePhilosophy(style)}

CRITICAL RULES:
1. All interactive elements MUST have hover/focus states
2. Use semantic HTML (header, main, section, nav, button, etc.)
3. Include viewport meta tag for responsiveness
4. Forms must be functional (proper input types, labels)
5. Use CSS Grid or Flexbox for layouts
6. Images should have alt text placeholders
7. Include basic accessibility (focus states, aria labels)

OUTPUT: Complete HTML document with embedded CSS. No markdown, no code fences.`;
  }

  /**
   * Build HTML design prompt
   */
  private static buildHtmlDesignPrompt(
    screenName: string,
    screenType: string,
    deviceType: string,
    dimensions: { width: number; height: number },
    style: DesignStyle,
    components: string[],
    description: string,
    palette: ColorPalette,
    projectContext?: GenerateDesignParams['projectContext']
  ): string {
    let projectSection = '';
    if (projectContext?.name) {
      projectSection = `
PROJECT CONTEXT:
- Name: ${projectContext.name}
${projectContext.description ? `- Description: ${projectContext.description}` : ''}
${projectContext.industry ? `- Industry: ${projectContext.industry}` : ''}
`;
    }

    return `
CREATE A PRODUCTION-READY HTML/CSS PAGE

${projectSection}📱 SCREEN: "${screenName}"
📐 DEVICE: ${deviceType} (optimize for ${dimensions.width}px width)
🎨 STYLE: ${style}
📋 TYPE: ${screenType}

DESCRIPTION:
${description}

REQUIRED COMPONENTS:
${components.map((c, i) => `${i + 1}. ${c}`).join('\n')}

=== HTML STRUCTURE ===

<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${screenName}</title>
  <style>
    /* CSS Variables */
    :root {
      --primary: ${palette.primary};
      --primary-light: ${palette.primaryLight};
      --text: ${palette.text};
      --background: ${palette.background};
      --surface: ${palette.surface};
      --border: ${palette.border};
    }
    
    /* Reset & Base Styles */
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { 
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: var(--background);
      color: var(--text);
      line-height: 1.6;
    }
    
    /* Your component styles here */
  </style>
</head>
<body>
  <!-- Your semantic HTML structure here -->
</body>
</html>

CREATE A COMPLETE, FUNCTIONAL PAGE with:
- Working navigation with hover states
- Interactive buttons with transitions
- Forms with proper inputs (if applicable)
- Responsive layout that works on mobile and desktop
- Visual polish matching ${style} style

OUTPUT ONLY THE HTML CODE. No explanation, no markdown.`;
  }


  /**
   * Get color palette with optional brand overrides
   */
  private static getColorPalette(
    style: DesignStyle,
    brandColors?: { primary?: string; secondary?: string },
    darkMode?: boolean
  ): ColorPalette {
    const basePalette = { ...this.STYLE_PALETTES[style] };

    // Apply brand color overrides
    if (brandColors?.primary) {
      basePalette.primary = brandColors.primary;
    }
    if (brandColors?.secondary) {
      basePalette.secondary = brandColors.secondary;
    }

    // Invert for dark mode if the style doesn't already have dark background
    if (darkMode && basePalette.background === '#FFFFFF') {
      basePalette.background = '#0F0F0F';
      basePalette.surface = '#1A1A1A';
      basePalette.surfaceElevated = '#262626';
      basePalette.text = '#FAFAFA';
      basePalette.textSecondary = '#A3A3A3';
      basePalette.textMuted = '#737373';
      basePalette.border = '#404040';
    }

    return basePalette;
  }

  /**
   * System prompt for design generation
   */
  private static getSystemPrompt(style: DesignStyle, palette: ColorPalette): string {
    return `You are a SENIOR UI/UX DESIGNER at a top design agency (IDEO, Pentagram level).
Your designs win Awwwards, get featured on Dribbble Popular, and set industry trends.

🎨 2024 DESIGN TRENDS TO APPLY:
- Bento grid layouts (asymmetric card grids like Apple's product pages)
- Aurora/mesh gradients (soft, flowing color blends)
- Glass morphism (frosted glass with backdrop-blur effect)
- Large bold typography (72-120px hero text)
- Generous whitespace (let designs breathe)
- Subtle micro-interactions (imagine 200ms hover transitions)
- Depth through shadows (layered cards, floating elements)
- Rounded corners (16-24px for cards, 8-12px for buttons)

🚀 CREATIVITY REQUIREMENTS:
- DON'T create generic/boring layouts - be DISTINCTIVE
- Use unexpected color combinations within the palette
- Add visual interest through layout variety
- Create clear visual hierarchy (one clear focal point)
- Make CTAs impossible to miss
- Every screen should feel like a Dribbble shot

ICON DESIGN PHILOSOPHY (⚠️ CRITICAL):
- For EMAIL inputs: COPY the "Email Input with Icon" example EXACTLY from this prompt
- For PASSWORD inputs: COPY the "Password Input with Icon" example EXACTLY from this prompt
- DO NOT create your own icon paths - they will look wrong
- The icon paths in this prompt are from a professional library and tested
- All icons: 24x24, stroke-width="2", stroke-linecap="round", stroke-linejoin="round"

⛔ ABSOLUTE RULE - SOCIAL LOGIN BUTTONS ⛔:
Social buttons must be PURE TEXT - zero icons, zero logos, zero symbols.
✅ CORRECT: <rect/><text>Continue with Google</text>
❌ WRONG: <path d="..."/> + <text>Google</text>
❌ WRONG: Any icon/logo/symbol + text
This is the professional standard used by Stripe, Linear, Notion, Vercel.

DESIGN PHILOSOPHY for "${style.toUpperCase()}" style:
${this.getStylePhilosophy(style)}

COLOR PALETTE (USE EXACTLY THESE):
- Primary: ${palette.primary}
- Primary Light: ${palette.primaryLight}
- Primary Dark: ${palette.primaryDark}
- Secondary: ${palette.secondary}
- Accent: ${palette.accent}
- Background: ${palette.background}
- Surface: ${palette.surface}
- Surface Elevated: ${palette.surfaceElevated}
- Text: ${palette.text}
- Text Secondary: ${palette.textSecondary}
- Text Muted: ${palette.textMuted}
- Border: ${palette.border}
- Success: ${palette.success}
- Warning: ${palette.warning}
- Error: ${palette.error}
${palette.gradient ? `- Gradient: ${palette.gradient}` : ''}

CRITICAL DESIGN RULES:
1. EVERY element must have purpose - no decorative noise
2. Typography hierarchy is KING - clear visual flow
3. Whitespace creates elegance - don't crowd elements
4. Shadows add depth - use subtle, realistic shadows
5. Border radius should be CONSISTENT (8px, 12px, 16px)
6. Icons are 24x24 or 20x20 with 2px stroke
7. Buttons have proper hover states (darker shade)
8. All text must be READABLE (proper contrast)
9. Grid alignment is NON-NEGOTIABLE
10. This is PRODUCTION-READY design, not a wireframe

OUTPUT: Valid SVG only. No markdown, no explanation.`;
  }

  /**
   * Style-specific design philosophy
   * Updated with 2024 design trends: bento grids, aurora gradients, glass morphism, micro-interactions
   */
  private static getStylePhilosophy(style: DesignStyle): string {
    const philosophies: Record<DesignStyle, string> = {
      minimal: `2024 Minimal: Ultra-clean with purposeful micro-interactions. Large bold typography (72px+ hero text), extreme whitespace, monochromatic with ONE vibrant accent. Bento grid layouts for cards. Subtle hover states with 200ms transitions. Think Apple's latest, Stripe, Arc browser.`,
      
      bold: `2024 Bold: Neo-brutalist influence with loud gradients. Oversized typography (100px+), mesh/aurora gradient backgrounds, asymmetric layouts, intentional visual tension. Dark mode preferred. Animated gradient buttons. Think Spotify Wrapped, Discord Nitro, Nothing Phone.`,
      
      playful: `2024 Playful: Whimsical with depth. Soft shadows (20-40px blur), rounded corners (24px+), warm cream/peach backgrounds, hand-drawn illustration accents, bouncy micro-interactions. Emoji as UI elements. Think Notion AI, Headspace, Duolingo, Raycast.`,
      
      corporate: `2024 Corporate: Modern trustworthy. Clean but not boring - subtle gradients, glass morphism cards, professional blue palette with teal accents. Data visualization focus, clear information hierarchy. Think Linear, Slack Enterprise, Notion Teams.`,
      
      luxury: `2024 Luxury: Dark elegance with texture. Deep blacks (#0A0A0A), gold/champagne accents, serif typography for headlines (Playfair Display, Cormorant), subtle grain texture overlays, smooth 400ms transitions. Think Apple Pro products, Bang & Olufsen, Porsche.`,
      
      startup: `2024 Startup: Fresh and cutting-edge. Aurora/mesh gradient backgrounds, glass morphism (backdrop-blur), modern sans-serif (Inter, Satoshi), vibrant purple-cyan gradients, 3D elements, floating cards with large shadows. Think Vercel, Linear, Raycast, Arc.`,
      
      healthcare: `2024 Healthcare: Calming yet modern. Soft sage greens, warm neutrals, high accessibility contrast (WCAG AAA), rounded friendly shapes, clear iconography, breathing room between elements. Think Calm, Headspace, One Medical, Hims.`,
      
      fintech: `2024 Fintech: Data-rich dark mode. Deep blue-blacks, neon accent charts, glass morphism cards, prominent numbers with tabular figures, real-time data feel, trust indicators. Think Robinhood, Coinbase Pro, Mercury, Ramp.`,
      
      ecommerce: `2024 E-commerce: Conversion-optimized. Clean product focus, sticky CTAs, trust badges, social proof elements, quick-add interactions, wishlist hearts, image-forward design. Think Shopify themes, SSENSE, Everlane.`,
      
      saas: `2024 SaaS: Feature-rich organization. Bento grid dashboards, collapsible sidebars, command palette (⌘K), keyboard shortcuts hints, empty states with illustrations, onboarding tooltips. Think Figma, Notion, Linear, Cron.`,
    };
    return philosophies[style];
  }

  /**
   * Build the design generation prompt
   */
  private static buildDesignPrompt(
    screenName: string,
    screenType: string,
    deviceType: string,
    dimensions: { width: number; height: number },
    style: DesignStyle,
    components: string[],
    description: string,
    palette: ColorPalette,
    projectContext?: GenerateDesignParams['projectContext']
  ): string {
    let projectSection = '';
    if (projectContext) {
      const sections: string[] = [];
      
      // Basic Info
      if (projectContext.name) sections.push(`📁 Project: ${projectContext.name}`);
      if (projectContext.description) sections.push(`📝 Description: ${projectContext.description}`);
      if (projectContext.status) sections.push(`📊 Status: ${projectContext.status}`);
      if (projectContext.deadline) sections.push(`📅 Deadline: ${new Date(projectContext.deadline).toLocaleDateString()}`);
      
      // Project Type & Industry
      if (projectContext.projectType) sections.push(`🔧 Type: ${projectContext.projectType}`);
      if (projectContext.industry) sections.push(`🏢 Industry: ${projectContext.industry}`);
      if (projectContext.websiteUrl) sections.push(`🌐 Website: ${projectContext.websiteUrl}`);
      if (projectContext.appName) sections.push(`📱 App Name: ${projectContext.appName}`);
      
      // Target Audience
      if (projectContext.targetAudience) {
        const audienceParts: string[] = [];
        if (projectContext.targetAudience.demographics) {
          audienceParts.push(`Demographics: ${projectContext.targetAudience.demographics}`);
        }
        if (projectContext.targetAudience.userPersonas && projectContext.targetAudience.userPersonas.length > 0) {
          audienceParts.push(`Personas: ${projectContext.targetAudience.userPersonas.join(', ')}`);
        }
        if (projectContext.targetAudience.marketSize) {
          audienceParts.push(`Market: ${projectContext.targetAudience.marketSize}`);
        }
        if (audienceParts.length > 0) {
          sections.push(`👥 Target Audience:\n  ${audienceParts.join('\n  ')}`);
        }
      }
      
      // Goals & Objectives
      if (projectContext.goals) {
        const goalParts: string[] = [];
        if (projectContext.goals.primary) goalParts.push(`Primary: ${projectContext.goals.primary}`);
        if (projectContext.goals.secondary && projectContext.goals.secondary.length > 0) {
          goalParts.push(`Secondary:\n    ${projectContext.goals.secondary.map(g => `• ${g}`).join('\n    ')}`);
        }
        if (projectContext.goals.successMetrics && projectContext.goals.successMetrics.length > 0) {
          goalParts.push(`Success Metrics:\n    ${projectContext.goals.successMetrics.map(m => `• ${m}`).join('\n    ')}`);
        }
        if (goalParts.length > 0) {
          sections.push(`🎯 Goals:\n  ${goalParts.join('\n  ')}`);
        }
      }
      
      // Technical Context
      if (projectContext.technicalContext) {
        const techParts: string[] = [];
        if (projectContext.technicalContext.platform && projectContext.technicalContext.platform.length > 0) {
          techParts.push(`Platforms: ${projectContext.technicalContext.platform.join(', ')}`);
        }
        if (projectContext.technicalContext.techStack && projectContext.technicalContext.techStack.length > 0) {
          techParts.push(`Tech Stack: ${projectContext.technicalContext.techStack.join(', ')}`);
        }
        if (projectContext.technicalContext.integrations && projectContext.technicalContext.integrations.length > 0) {
          techParts.push(`Integrations: ${projectContext.technicalContext.integrations.join(', ')}`);
        }
        if (techParts.length > 0) {
          sections.push(`⚙️ Technical:\n  ${techParts.join('\n  ')}`);
        }
      }
      
      // Competitors & References
      if (projectContext.competitorsAndReferences) {
        const compParts: string[] = [];
        if (projectContext.competitorsAndReferences.competitors && projectContext.competitorsAndReferences.competitors.length > 0) {
          compParts.push(`Competitors: ${projectContext.competitorsAndReferences.competitors.join(', ')}`);
        }
        if (projectContext.competitorsAndReferences.inspirations && projectContext.competitorsAndReferences.inspirations.length > 0) {
          compParts.push(`Inspirations: ${projectContext.competitorsAndReferences.inspirations.join(', ')}`);
        }
        if (projectContext.competitorsAndReferences.differentiators) {
          compParts.push(`Differentiators: ${projectContext.competitorsAndReferences.differentiators}`);
        }
        if (compParts.length > 0) {
          sections.push(`🏆 Market Context:\n  ${compParts.join('\n  ')}`);
        }
      }
      
      // Constraints
      if (projectContext.constraints) {
        const constraintParts: string[] = [];
        if (projectContext.constraints.budget) constraintParts.push(`Budget: ${projectContext.constraints.budget}`);
        if (projectContext.constraints.timeline) constraintParts.push(`Timeline: ${projectContext.constraints.timeline}`);
        if (projectContext.constraints.teamSize) constraintParts.push(`Team: ${projectContext.constraints.teamSize}`);
        if (projectContext.constraints.mustHaveFeatures && projectContext.constraints.mustHaveFeatures.length > 0) {
          constraintParts.push(`Must-Have Features:\n    ${projectContext.constraints.mustHaveFeatures.map(f => `• ${f}`).join('\n    ')}`);
        }
        if (constraintParts.length > 0) {
          sections.push(`⚠️ Constraints:\n  ${constraintParts.join('\n  ')}`);
        }
      }
      
      // Design Requirements
      if (projectContext.designRequirements) {
        const designParts: string[] = [];
        if (projectContext.designRequirements.designSystemNeeded) {
          designParts.push('Design System: Required');
        }
        if (projectContext.designRequirements.brandGuidelines) {
          designParts.push(`Brand Guidelines: ${projectContext.designRequirements.brandGuidelines}`);
        }
        if (projectContext.designRequirements.accessibilityLevel) {
          designParts.push(`Accessibility: ${projectContext.designRequirements.accessibilityLevel}`);
        }
        if (projectContext.designRequirements.designNotes) {
          designParts.push(`Design Notes: ${projectContext.designRequirements.designNotes}`);
        }
        if (designParts.length > 0) {
          sections.push(`🎨 Design Requirements:\n  ${designParts.join('\n  ')}`);
        }
      }
      
      // Project Stage
      if (projectContext.stage) {
        sections.push(`📈 Stage: ${projectContext.stage}`);
      }
      
      // AI Context
      if (projectContext.aiContext) {
        sections.push(`🤖 Additional Context: ${projectContext.aiContext}`);
      }
      
      if (sections.length > 0) {
        projectSection = `
=== COMPREHENSIVE PROJECT CONTEXT ===
${sections.join('\n\n')}

`;
      }
    }

    return `
CREATE A HIGH-FIDELITY UI DESIGN

${projectSection}📱 SCREEN: "${screenName}"
📐 DEVICE: ${deviceType} (${dimensions.width}x${dimensions.height}px)
🎨 STYLE: ${style}
📋 TYPE: ${screenType}

DESCRIPTION:
${description}

REQUIRED COMPONENTS:
${components.map((c, i) => `${i + 1}. ${c}`).join('\n')}

=== SVG STRUCTURE ===
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dimensions.width} ${dimensions.height}" width="${dimensions.width}" height="${dimensions.height}">
  <defs>
    <!-- Define gradients, filters, patterns here -->
    <linearGradient id="primaryGradient" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.primary}"/>
      <stop offset="100%" stop-color="${palette.primaryDark}"/>
    </linearGradient>
    
    <!-- Shadow filter for elevated elements -->
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="4" stdDeviation="8" flood-color="#000" flood-opacity="0.1"/>
    </filter>
    
    <filter id="shadowSmall" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#000" flood-opacity="0.08"/>
    </filter>
    
    <filter id="shadowLarge" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="8" stdDeviation="16" flood-color="#000" flood-opacity="0.15"/>
    </filter>
  </defs>
  
  <!-- Background -->
  <rect width="${dimensions.width}" height="${dimensions.height}" fill="${palette.background}"/>
  
  <!-- Your high-fidelity design components here -->
</svg>

=== DESIGN ELEMENT EXAMPLES ===

**Navigation Bar (${deviceType === 'mobile' ? 'Mobile' : 'Desktop'}):**
${deviceType === 'mobile' ? `
<g id="navbar">
  <rect x="0" y="0" width="${dimensions.width}" height="56" fill="${palette.surface}"/>
  <text x="20" y="36" font-family="Inter, SF Pro, -apple-system, sans-serif" font-size="18" font-weight="600" fill="${palette.text}">Title</text>
  <!-- Icon buttons right side -->
  <g transform="translate(${dimensions.width - 56}, 16)">
    <circle cx="12" cy="12" r="20" fill="transparent"/>
    <path d="${this.getIcon('bell')}" stroke="${palette.text}" stroke-width="2" fill="none"/>
  </g>
</g>
` : `
<g id="navbar">
  <rect x="0" y="0" width="${dimensions.width}" height="64" fill="${palette.surface}" filter="url(#shadowSmall)"/>
  <text x="32" y="40" font-family="Inter, SF Pro, -apple-system, sans-serif" font-size="20" font-weight="700" fill="${palette.text}">Logo</text>
  <!-- Nav links -->
  <text x="200" y="40" font-family="Inter, sans-serif" font-size="14" font-weight="500" fill="${palette.textSecondary}">Products</text>
  <text x="300" y="40" font-family="Inter, sans-serif" font-size="14" font-weight="500" fill="${palette.textSecondary}">Pricing</text>
  <text x="400" y="40" font-family="Inter, sans-serif" font-size="14" font-weight="500" fill="${palette.textSecondary}">About</text>
  <!-- CTA Button -->
  <rect x="${dimensions.width - 140}" y="16" width="108" height="36" rx="8" fill="${palette.primary}"/>
  <text x="${dimensions.width - 86}" y="40" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="#FFFFFF" text-anchor="middle">Get Started</text>
</g>
`}

**Card with Shadow:**
<g id="card">
  <rect x="20" y="100" width="340" height="200" rx="16" fill="${palette.surfaceElevated}" filter="url(#shadow)"/>
  <rect x="20" y="100" width="340" height="120" rx="16" fill="${palette.surface}" clip-path="url(#cardImageClip)"/>
  <text x="36" y="250" font-family="Inter, sans-serif" font-size="16" font-weight="600" fill="${palette.text}">Card Title</text>
  <text x="36" y="274" font-family="Inter, sans-serif" font-size="14" fill="${palette.textSecondary}">Supporting text goes here</text>
</g>

**Primary Button:**
<g id="button-primary">
  <rect x="20" y="400" width="200" height="48" rx="12" fill="${palette.primary}"/>
  <text x="120" y="430" font-family="Inter, sans-serif" font-size="15" font-weight="600" fill="#FFFFFF" text-anchor="middle">Primary Action</text>
</g>

**Secondary Button:**
<g id="button-secondary">
  <rect x="20" y="460" width="200" height="48" rx="12" fill="none" stroke="${palette.border}" stroke-width="1.5"/>
  <text x="120" y="490" font-family="Inter, sans-serif" font-size="15" font-weight="600" fill="${palette.text}" text-anchor="middle">Secondary</text>
</g>

**Text Input (plain):**
<g id="input">
  <rect x="20" y="520" width="340" height="52" rx="12" fill="${palette.surface}" stroke="${palette.border}" stroke-width="1"/>
  <text x="36" y="552" font-family="Inter, sans-serif" font-size="15" fill="${palette.textMuted}">Enter your email</text>
</g>

**Email Input with Icon (USE THIS FOR LOGIN SCREENS):**
<g id="email-input" transform="translate(20, Y)">
  <rect width="340" height="52" rx="12" fill="${palette.surface}" stroke="${palette.border}" stroke-width="1"/>
  <!-- Mail Icon - USE EXACT PATH FROM LIBRARY -->
  <g transform="translate(16, 14)">
    <path d="${this.getIcon('mail')}" stroke="${palette.textMuted}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  <text x="52" y="32" font-family="Inter, sans-serif" font-size="15" fill="${palette.text}">user@example.com</text>
</g>

**Password Input with Icon (USE THIS FOR LOGIN SCREENS):**
<g id="password-input" transform="translate(20, Y)">
  <rect width="340" height="52" rx="12" fill="${palette.surface}" stroke="${palette.border}" stroke-width="1"/>
  <!-- Lock Icon - USE EXACT PATH FROM LIBRARY -->
  <g transform="translate(16, 14)">
    <path d="${this.getIcon('lock')}" stroke="${palette.textMuted}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  <text x="52" y="32" font-family="Inter, sans-serif" font-size="15" fill="${palette.text}">••••••••</text>
  <!-- Eye Icon for visibility toggle -->
  <g transform="translate(300, 14)">
    <path d="${this.getIcon('eye')}" stroke="${palette.textMuted}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</g>

**Avatar:**
<g id="avatar">
  <circle cx="40" cy="600" r="24" fill="${palette.primary}"/>
  <text x="40" y="607" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="#FFFFFF" text-anchor="middle">JD</text>
</g>

**Icon (24x24):**
<g id="icon" transform="translate(20, 640)">
  <path d="${this.getIcon('user')}" stroke="${palette.text}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</g>

**Badge/Tag:**
<g id="badge">
  <rect x="20" y="680" width="80" height="28" rx="14" fill="${palette.primaryLight}"/>
  <text x="60" y="699" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="${palette.primary}" text-anchor="middle">New</text>
</g>

**Status Indicator:**
<g id="status">
  <circle cx="30" cy="720" r="6" fill="${palette.success}"/>
  <text x="44" y="724" font-family="Inter, sans-serif" font-size="13" fill="${palette.textSecondary}">Online</text>
</g>

=== TYPOGRAPHY SYSTEM (Professional & Flexible) ===

**Font Stack Options (choose based on design style):**
- Modern/Clean: ${this.getTypography('modern').heading}, ${this.getTypography('modern').body}
- Elegant/Premium: ${this.getTypography('elegant').heading}, ${this.getTypography('elegant').body}
- Tech/Startup: ${this.getTypography('tech').heading}, ${this.getTypography('tech').body}
- Friendly: ${this.getTypography('friendly').heading}, ${this.getTypography('friendly').body}
- Corporate: ${this.getTypography('corporate').heading}, ${this.getTypography('corporate').body}
- System (fastest): -apple-system, BlinkMacSystemFont, sans-serif

**Type Scale:**
- xs: 12px / 1.5 line-height
- sm: 14px / 1.5 line-height
- base: 16px / 1.6 line-height
- lg: 18px / 1.6 line-height
- xl: 20px / 1.5 line-height
- 2xl: 24px / 1.4 line-height (subheadings)
- 3xl: 32px / 1.3 line-height (headings)
- 4xl: 40px / 1.2 line-height (hero text)
- 5xl: 48px / 1.1 line-height (display)
- 6xl: 64px / 1.1 line-height (hero display)

**Font Weights:** 400 (normal), 500 (medium), 600 (semibold), 700 (bold), 800 (extrabold)

=== SPACING SYSTEM (8px base) ===
- xs: 4px | sm: 8px | md: 16px | lg: 24px | xl: 32px | 2xl: 48px | 3xl: 64px

=== BORDER RADIUS ===
- Small (inputs, buttons): rx="8" | Medium (cards): rx="12" or rx="16" | Large (hero): rx="24" | Full: rx="9999"

=== ICON SYSTEM (Extensible & Professional) ===

**HOW TO USE ICONS:**
You can use ANY icon by semantic name. The system will resolve it to a proper path or provide a fallback.

**Icon Categories:**
${Object.entries(ICON_CATEGORIES).map(([cat, icons]) => `- ${cat}: ${icons.slice(0, 5).join(', ')}...`).join('\n')}

**Example - Use icons by name:**
<g transform="translate(X, Y)">
  <!-- Just use the icon name - system resolves the path -->
  <path d="${this.getIcon('user')}" stroke="${palette.text}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</g>

**Available Icon Names (use any of these):**
- Navigation: menu, close, chevron-left, chevron-right, arrow-left, arrow-right, home
- Actions: search, plus, minus, check, edit, trash, copy, download, upload, share, refresh
- User: user, users, user-plus, profile, account, avatar
- Communication: mail, message, chat, phone, bell, notification, send
- Security: lock, unlock, shield, key, eye, eye-off
- Commerce: cart, shopping-bag, credit-card, wallet, tag, gift
- Social: heart, star, thumbs-up, bookmark, share
- Status: check-circle, x-circle, alert-circle, info, help
- Data: chart, bar-chart, pie-chart, trending-up, trending-down
- Misc: settings, clock, calendar, map-pin, globe, link, zap, filter, layers

**CREATIVE FREEDOM:**
- If you need an icon not in the list, DESCRIBE IT and use simple geometric shapes
- Example for a "rocket" icon: <path d="M4 14l8-8 8 8M12 6v12" stroke="${palette.text}" stroke-width="2" fill="none"/>
- Or use text labels for unique concepts

**Social Login Buttons (⛔ MANDATORY RULE - NO EXCEPTIONS):**

🚫 FORBIDDEN - DO NOT USE:
- ANY icon, logo, or symbol next to social buttons
- Google "G" icon (multicolor or any style)
- Apple logo/icon
- Facebook "f" icon
- Any SVG path for brand logos
- Even simple shapes representing brands

✅ ONLY ALLOWED FORMAT - Pure text buttons:

<!-- Dark theme social buttons -->
<g transform="translate(20, Y)">
  <rect width="170" height="52" rx="12" fill="${palette.surface}" stroke="${palette.border}" stroke-width="1"/>
  <text x="85" y="32" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" font-weight="500" fill="${palette.text}">Continue with Google</text>
</g>
<g transform="translate(200, Y)">
  <rect width="170" height="52" rx="12" fill="${palette.surface}" stroke="${palette.border}" stroke-width="1"/>
  <text x="85" y="32" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" font-weight="500" fill="${palette.text}">Continue with Apple</text>
</g>

<!-- Light theme social buttons -->
<g transform="translate(20, Y)">
  <rect width="170" height="52" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <text x="85" y="32" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" font-weight="500" fill="#1F2937">Continue with Google</text>
</g>
<g transform="translate(200, Y)">
  <rect width="170" height="52" rx="12" fill="#000000"/>
  <text x="85" y="32" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" font-weight="500" fill="#FFFFFF">Continue with Apple</text>
</g>

⚠️ This is the ONLY acceptable format. Stripe, Linear, Notion all use text-only social buttons.

**Status Bar (Mobile Only - Keep Simple):**
<g id="status-bar" transform="translate(0, 0)">
  <!-- Left: Time -->
  <text x="24" y="36" font-family="SF Pro Display, Inter, sans-serif" font-size="15" font-weight="600" fill="${palette.text}">9:41</text>
  
  <!-- Right: Signal bars (simple rectangles) -->
  <g transform="translate(${dimensions.width - 90}, 24)">
    <rect x="0" y="6" width="4" height="6" rx="1" fill="${palette.text}"/>
    <rect x="6" y="4" width="4" height="8" rx="1" fill="${palette.text}"/>
    <rect x="12" y="2" width="4" height="10" rx="1" fill="${palette.text}"/>
    <rect x="18" y="0" width="4" height="12" rx="1" fill="${palette.text}"/>
  </g>
  
  <!-- Battery (simple outline + fill) -->
  <g transform="translate(${dimensions.width - 44}, 24)">
    <rect width="24" height="12" rx="3" stroke="${palette.text}" stroke-width="1.5" fill="none"/>
    <rect x="24" y="3" width="2" height="6" rx="1" fill="${palette.text}"/>
    <rect x="2" y="2" width="18" height="8" rx="2" fill="${palette.text}"/>
  </g>
</g>

**Icon Sizes:** 20x20 (buttons) | 24x24 (default) | 32x32 (hero)

=== DESIGN REMINDERS ===
1. Typography: font-family="Inter, SF Pro Display, -apple-system, BlinkMacSystemFont, sans-serif"
2. ⚠️ ICONS: COPY THE EXACT ICON EXAMPLES ABOVE - do NOT create your own icon paths!
3. 📧 EMAIL INPUT: Use the "Email Input with Icon" example above - it has the correct mail icon
4. 🔒 PASSWORD INPUT: Use the "Password Input with Icon" example above - it has the correct lock/eye icons
5. All icons: stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
6. ⛔ SOCIAL BUTTONS: PURE TEXT ONLY! "Google" and "Apple" text - ZERO icons!
7. Images: Use gradient placeholders <rect rx="12" fill="url(#primaryGradient)" opacity="0.15"/>
8. Spacing: 48-64px between major sections, use 8px grid
9. Mobile status bar: Simple shapes only - rect for battery outline, small rects for signal bars
10. 🚫 DO NOT draw your own icons - the paths in this prompt are pre-tested and correct!

NOW CREATE THE COMPLETE ${screenType.toUpperCase()} SCREEN DESIGN.
Output ONLY valid SVG code:`;
  }

  /**
   * Save design to database
   */
  static async save(params: SaveDesignParams): Promise<UIDesign> {
    const designRepo = AppDataSource.getRepository(UIDesign);

    const design = new UIDesign();
    design.task = params.task;
    design.agent = params.agent;
    design.project = params.task.project;
    design.workspace = params.task.project?.workspace || params.agent.workspace;
    design.screenName = params.metadata.screenName;
    design.screenType = params.metadata.screenType;
    design.style = params.metadata.style;
    design.deviceType = params.metadata.deviceType;
    design.darkMode = params.metadata.darkMode || false;
    design.content = params.content;
    design.metadata = {
      components: params.metadata.components,
      description: params.metadata.description,
      dimensions: params.metadata.dimensions,
      generatedBy: 'ai_design_generator',
      generationTime: params.metadata.generationTime,
      primaryColor: params.metadata.primaryColor,
    };
    design.status = 'generated';
    design.copyCount = 0;
    design.exportCount = 0;

    await designRepo.save(design);

    logger.info('💾 UI Design saved to database', {
      designId: design.id,
      taskId: params.task.id,
      agentId: params.agent.id,
      screenName: params.metadata.screenName,
      style: params.metadata.style,
    });

    return design;
  }

  /**
   * Get designs for a task
   */
  static async getByTask(taskId: string): Promise<UIDesign[]> {
    const designRepo = AppDataSource.getRepository(UIDesign);

    return designRepo.find({
      where: { task: { id: taskId } },
      relations: ['agent', 'task', 'project', 'workspace'],
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Get designs for a project
   */
  static async getByProject(projectId: string): Promise<UIDesign[]> {
    const designRepo = AppDataSource.getRepository(UIDesign);

    return designRepo.find({
      where: { project: { id: projectId } },
      relations: ['agent', 'task', 'project', 'workspace'],
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Mark design as copied
   */
  static async markAsCopied(designId: string): Promise<void> {
    const designRepo = AppDataSource.getRepository(UIDesign);
    const design = await designRepo.findOne({ where: { id: designId } });
    
    if (design) {
      design.markAsCopied();
      await designRepo.save(design);
      logger.info('📋 UI Design marked as copied', { designId, copyCount: design.copyCount });
    }
  }

  /**
   * Get available styles
   */
  static getAvailableStyles(): { value: DesignStyle; label: string; description: string }[] {
    return [
      { value: 'minimal', label: 'Minimal', description: 'Clean and elegant with generous whitespace' },
      { value: 'bold', label: 'Bold', description: 'Strong colors and impactful typography' },
      { value: 'playful', label: 'Playful', description: 'Fun and delightful with rounded shapes' },
      { value: 'corporate', label: 'Corporate', description: 'Professional and trustworthy' },
      { value: 'luxury', label: 'Luxury', description: 'Elegant dark theme with premium feel' },
      { value: 'startup', label: 'Startup', description: 'Fresh and innovative with gradients' },
      { value: 'healthcare', label: 'Healthcare', description: 'Calming and accessible' },
      { value: 'fintech', label: 'Fintech', description: 'Secure and data-focused' },
      { value: 'ecommerce', label: 'E-commerce', description: 'Conversion-optimized' },
      { value: 'saas', label: 'SaaS', description: 'Feature-rich dashboard style' },
    ];
  }
}

