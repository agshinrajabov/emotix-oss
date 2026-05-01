/**
 * 🎨 Dynamic Icon Service
 * 
 * Professional, production-ready icon system that:
 * 1. Loads icons DYNAMICALLY from npm packages (not hardcoded)
 * 2. Supports 1,500+ UI icons (Lucide) + 3,000+ brand icons (Simple Icons)
 * 3. Falls back to Iconify API for any icon not found locally
 * 4. Zero hardcoding - all icons resolved at runtime
 * 
 * SOURCES:
 * - UI Icons: Lucide Icons (https://lucide.dev) - MIT License, 1,500+ icons
 * - Brand Icons: Simple Icons (https://simpleicons.org) - CC0 License, 3,000+ brands
 * - Fallback: Iconify API (https://iconify.design) - 200,000+ icons
 */

import { logger } from '../config/logger';
import * as fs from 'fs';

// =============================================================================
// TYPES
// =============================================================================

interface IconResult {
  path: string;
  found: boolean;
  source: 'lucide' | 'simple-icons' | 'iconify' | 'fallback';
  viewBox?: string;
  fill?: boolean; // true for brand icons (filled), false for UI icons (stroked)
}

interface LucideIconNode {
  tag: string;
  attrs: Record<string, string>;
}

// =============================================================================
// ICON CACHE
// =============================================================================

// Cache for loaded icons
const iconCache = new Map<string, IconResult>();

// Lucide icons loaded from npm package
let lucideIcons: Record<string, LucideIconNode[][]> | null = null;

// Simple Icons loaded from npm package
let simpleIconsIndex: Map<string, { path: string; hex: string; title: string }> | null = null;

// =============================================================================
// LUCIDE ICONS (1,500+ UI Icons)
// =============================================================================

/**
 * Load Lucide icons from npm package
 */
function loadLucideIcons(): Record<string, LucideIconNode[][]> {
  if (lucideIcons) return lucideIcons;
  
  try {
    // Load icon-nodes.json from lucide-static package
    const iconNodesPath = require.resolve('lucide-static/icon-nodes.json');
    const iconNodes = JSON.parse(fs.readFileSync(iconNodesPath, 'utf-8'));
    lucideIcons = iconNodes;
    logger.info(`✅ Loaded ${Object.keys(iconNodes).length} Lucide icons`);
    return iconNodes;
  } catch (error) {
    logger.error('Failed to load Lucide icons:', error);
    return {};
  }
}

/**
 * Convert Lucide icon nodes to SVG path string
 */
function lucideNodesToPath(nodes: LucideIconNode[][]): string {
  if (!nodes || !Array.isArray(nodes)) return '';
  
  // Lucide icons are arrays of [tag, attrs] tuples
  const paths: string[] = [];
  
  for (const node of nodes) {
    if (!Array.isArray(node) || node.length < 2) continue;
    
    const [tag, attrs] = node as unknown as [string, Record<string, string>];
    
    if (tag === 'path' && attrs.d) {
      paths.push(attrs.d);
    } else if (tag === 'circle') {
      // Convert circle to path
      const cx = parseFloat(attrs.cx || '0');
      const cy = parseFloat(attrs.cy || '0');
      const r = parseFloat(attrs.r || '0');
      paths.push(`M${cx - r},${cy}a${r},${r} 0 1,0 ${r * 2},0a${r},${r} 0 1,0 -${r * 2},0`);
    } else if (tag === 'rect') {
      // Convert rect to path
      const x = parseFloat(attrs.x || '0');
      const y = parseFloat(attrs.y || '0');
      const w = parseFloat(attrs.width || '0');
      const h = parseFloat(attrs.height || '0');
      const rx = parseFloat(attrs.rx || '0');
      if (rx > 0) {
        paths.push(`M${x + rx},${y}h${w - 2 * rx}a${rx},${rx} 0 0 1 ${rx},${rx}v${h - 2 * rx}a${rx},${rx} 0 0 1 -${rx},${rx}h-${w - 2 * rx}a${rx},${rx} 0 0 1 -${rx},-${rx}v-${h - 2 * rx}a${rx},${rx} 0 0 1 ${rx},-${rx}z`);
      } else {
        paths.push(`M${x},${y}h${w}v${h}h-${w}z`);
      }
    } else if (tag === 'line') {
      const x1 = attrs.x1 || '0';
      const y1 = attrs.y1 || '0';
      const x2 = attrs.x2 || '0';
      const y2 = attrs.y2 || '0';
      paths.push(`M${x1},${y1}L${x2},${y2}`);
    } else if (tag === 'polyline' && attrs.points) {
      const points = attrs.points.trim().split(/\s+/).map(p => p.split(','));
      if (points.length > 0) {
        paths.push(`M${points.map((p, i) => i === 0 ? p.join(',') : `L${p.join(',')}`).join('')}`);
      }
    } else if (tag === 'polygon' && attrs.points) {
      const points = attrs.points.trim().split(/\s+/).map(p => p.split(','));
      if (points.length > 0) {
        paths.push(`M${points.map((p, i) => i === 0 ? p.join(',') : `L${p.join(',')}`).join('')}Z`);
      }
    } else if (tag === 'ellipse') {
      const cx = parseFloat(attrs.cx || '0');
      const cy = parseFloat(attrs.cy || '0');
      const rx = parseFloat(attrs.rx || '0');
      const ry = parseFloat(attrs.ry || '0');
      paths.push(`M${cx - rx},${cy}a${rx},${ry} 0 1,0 ${rx * 2},0a${rx},${ry} 0 1,0 -${rx * 2},0`);
    }
  }
  
  return paths.join(' ');
}

/**
 * Get a Lucide icon by name
 */
function getLucideIcon(name: string): IconResult | null {
  const icons = loadLucideIcons();
  
  // Normalize name (lowercase, hyphenated)
  const normalized = name.toLowerCase().replace(/[_\s]/g, '-');
  
  // Check direct match
  if (icons[normalized]) {
    const pathData = lucideNodesToPath(icons[normalized] as unknown as LucideIconNode[][]);
    if (pathData) {
      return {
        path: pathData,
        found: true,
        source: 'lucide',
        viewBox: '0 0 24 24',
        fill: false, // Lucide icons are stroke-based
      };
    }
  }
  
  // Check common aliases
  const aliases: Record<string, string> = {
    'hamburger': 'menu',
    'cross': 'x',
    'remove': 'x',
    'add': 'plus',
    'subtract': 'minus',
    'profile': 'user',
    'account': 'user',
    'avatar': 'circle-user',
    'email': 'mail',
    'envelope': 'mail',
    'notification': 'bell',
    'alert': 'alert-circle',
    'warning': 'alert-triangle',
    'error': 'x-circle',
    'success': 'check-circle',
    'basket': 'shopping-cart',
    'bag': 'shopping-bag',
    'card': 'credit-card',
    'payment': 'credit-card',
    'analytics': 'bar-chart-2',
    'dashboard': 'layout-dashboard',
    'cog': 'settings',
    'preferences': 'settings',
    'time': 'clock',
    'schedule': 'calendar',
    'date': 'calendar',
    'pin': 'map-pin',
    'marker': 'map-pin',
    'world': 'globe',
    'internet': 'globe',
    'document': 'file-text',
    'page': 'file',
    'directory': 'folder',
    'storage': 'cloud',
    'light': 'sun',
    'dark': 'moon',
    'flash': 'zap',
    'lightning': 'zap',
    'sort': 'arrow-up-down',
    'stack': 'layers',
    'back': 'arrow-left',
    'forward': 'arrow-right',
    'up': 'arrow-up',
    'down': 'arrow-down',
    'expand': 'chevron-down',
    'collapse': 'chevron-up',
    'next': 'chevron-right',
    'prev': 'chevron-left',
    'previous': 'chevron-left',
    'close': 'x',
    'cancel': 'x',
    'delete': 'trash-2',
    'bin': 'trash-2',
    'like': 'heart',
    'favorite': 'heart',
    'star-filled': 'star',
    'rate': 'star',
    'comment': 'message-circle',
    'chat': 'message-circle',
    'send-message': 'send',
    'airplane': 'plane',
    'flight': 'plane',
    'car': 'car',
    'vehicle': 'car',
    'camera': 'camera',
    'photo': 'image',
    'picture': 'image',
    'video': 'video',
    'music': 'music',
    'audio': 'volume-2',
    'sound': 'volume-2',
    'mute': 'volume-x',
    'wifi': 'wifi',
    'signal': 'signal',
    'battery': 'battery',
    'power': 'power',
    'logout': 'log-out',
    'signout': 'log-out',
    'login': 'log-in',
    'signin': 'log-in',
    'register': 'user-plus',
    'signup': 'user-plus',
  };
  
  if (aliases[normalized] && icons[aliases[normalized]]) {
    const pathData = lucideNodesToPath(icons[aliases[normalized]] as unknown as LucideIconNode[][]);
    if (pathData) {
      return {
        path: pathData,
        found: true,
        source: 'lucide',
        viewBox: '0 0 24 24',
        fill: false,
      };
    }
  }
  
  return null;
}

// =============================================================================
// SIMPLE ICONS (3,000+ Brand Icons)
// =============================================================================

/**
 * Load Simple Icons index
 */
function loadSimpleIcons(): Map<string, { path: string; hex: string; title: string }> {
  if (simpleIconsIndex) return simpleIconsIndex;
  
  try {
    // Import simple-icons dynamically
    const simpleIcons = require('simple-icons');
    simpleIconsIndex = new Map();
    
    // Build index from all exported icons (si*)
    for (const key of Object.keys(simpleIcons)) {
      if (key.startsWith('si') && simpleIcons[key]?.path) {
        const icon = simpleIcons[key];
        const slug = icon.slug || key.replace(/^si/, '').toLowerCase();
        simpleIconsIndex.set(slug, {
          path: icon.path,
          hex: icon.hex || '000000',
          title: icon.title || slug,
        });
        // Also index by title (lowercase, no spaces)
        const titleKey = icon.title?.toLowerCase().replace(/\s+/g, '') || '';
        if (titleKey && titleKey !== slug) {
          simpleIconsIndex.set(titleKey, {
            path: icon.path,
            hex: icon.hex || '000000',
            title: icon.title || slug,
          });
        }
      }
    }
    
    logger.info(`✅ Loaded ${simpleIconsIndex.size} Simple Icons (brand logos)`);
    return simpleIconsIndex;
  } catch (error) {
    logger.error('Failed to load Simple Icons:', error);
    return new Map();
  }
}

/**
 * Get a brand icon by name
 */
function getSimpleIcon(name: string): IconResult | null {
  const icons = loadSimpleIcons();
  
  // Normalize name
  const normalized = name.toLowerCase().replace(/[_\s-]/g, '');
  
  // Common brand name mappings
  const brandAliases: Record<string, string> = {
    'apple': 'apple',
    'google': 'google',
    'facebook': 'facebook',
    'fb': 'facebook',
    'twitter': 'x',
    'x': 'x',
    'instagram': 'instagram',
    'insta': 'instagram',
    'linkedin': 'linkedin',
    'github': 'github',
    'gh': 'github',
    'youtube': 'youtube',
    'yt': 'youtube',
    'tiktok': 'tiktok',
    'spotify': 'spotify',
    'discord': 'discord',
    'slack': 'slack',
    'figma': 'figma',
    'dribbble': 'dribbble',
    'behance': 'behance',
    'pinterest': 'pinterest',
    'reddit': 'reddit',
    'whatsapp': 'whatsapp',
    'telegram': 'telegram',
    'snapchat': 'snapchat',
    'stripe': 'stripe',
    'paypal': 'paypal',
    'amazon': 'amazon',
    'aws': 'amazonaws',
    'microsoft': 'microsoft',
    'windows': 'windows',
    'linux': 'linux',
    'android': 'android',
    'ios': 'ios',
    'chrome': 'googlechrome',
    'firefox': 'firefox',
    'safari': 'safari',
    'edge': 'microsoftedge',
    'react': 'react',
    'vue': 'vuedotjs',
    'angular': 'angular',
    'nextjs': 'nextdotjs',
    'nodejs': 'nodedotjs',
    'typescript': 'typescript',
    'javascript': 'javascript',
    'python': 'python',
    'java': 'java',
    'rust': 'rust',
    'go': 'go',
    'docker': 'docker',
    'kubernetes': 'kubernetes',
    'vercel': 'vercel',
    'netlify': 'netlify',
    'heroku': 'heroku',
    'mongodb': 'mongodb',
    'postgresql': 'postgresql',
    'mysql': 'mysql',
    'redis': 'redis',
    'graphql': 'graphql',
    'npm': 'npm',
    'yarn': 'yarn',
    'git': 'git',
    'notion': 'notion',
    'trello': 'trello',
    'jira': 'jira',
    'asana': 'asana',
    'zoom': 'zoom',
    'meet': 'googlemeet',
    'teams': 'microsoftteams',
  };
  
  const brandKey = brandAliases[normalized] || normalized;
  const icon = icons.get(brandKey);
  
  if (icon) {
    return {
      path: icon.path,
      found: true,
      source: 'simple-icons',
      viewBox: '0 0 24 24',
      fill: true, // Brand icons are fill-based
    };
  }
  
  return null;
}

// =============================================================================
// ICONIFY API FALLBACK (200,000+ Icons)
// =============================================================================

/**
 * Fetch icon from Iconify API
 * This is the fallback for any icon not found locally
 */
async function getIconifyIcon(name: string): Promise<IconResult | null> {
  const normalized = name.toLowerCase().replace(/[_\s]/g, '-');
  
  // Try different icon sets in order of preference
  const iconSets = ['lucide', 'mdi', 'ph', 'tabler', 'heroicons', 'fa6-solid', 'bi'];
  
  for (const set of iconSets) {
    try {
      const url = `https://api.iconify.design/${set}/${normalized}.svg`;
      const response = await fetch(url, { 
        method: 'GET',
        headers: { 'Accept': 'image/svg+xml' },
        signal: AbortSignal.timeout(3000), // 3 second timeout
      });
      
      if (response.ok) {
        const svg = await response.text();
        // Extract path from SVG
        const pathMatch = svg.match(/d="([^"]+)"/);
        if (pathMatch) {
          logger.info(`✅ Found icon "${name}" in Iconify (${set})`);
          return {
            path: pathMatch[1],
            found: true,
            source: 'iconify',
            viewBox: '0 0 24 24',
            fill: set.includes('solid') || set.includes('fa'),
          };
        }
      }
    } catch {
      // Continue to next icon set
    }
  }
  
  return null;
}

// =============================================================================
// MAIN ICON SERVICE
// =============================================================================

/**
 * IconService - Dynamic icon resolution
 * 
 * Usage:
 *   const result = await IconService.getIcon('shopping-cart');
 *   const path = result.path;
 *   const isFilled = result.fill;
 */
export class IconService {
  /**
   * Get an icon by name
   * 
   * Resolution order:
   * 1. Check cache
   * 2. Try Lucide (UI icons)
   * 3. Try Simple Icons (brand logos)
   * 4. Try Iconify API (fallback)
   * 5. Return placeholder
   */
  static async getIcon(name: string): Promise<IconResult> {
    const normalized = name.toLowerCase().replace(/[_\s]/g, '-');
    
    // 1. Check cache
    if (iconCache.has(normalized)) {
      return iconCache.get(normalized)!;
    }
    
    // 2. Try Lucide (UI icons)
    const lucideResult = getLucideIcon(normalized);
    if (lucideResult) {
      iconCache.set(normalized, lucideResult);
      return lucideResult;
    }
    
    // 3. Try Simple Icons (brand logos)
    const simpleResult = getSimpleIcon(normalized);
    if (simpleResult) {
      iconCache.set(normalized, simpleResult);
      return simpleResult;
    }
    
    // 4. Try Iconify API (fallback)
    try {
      const iconifyResult = await getIconifyIcon(normalized);
      if (iconifyResult) {
        iconCache.set(normalized, iconifyResult);
        return iconifyResult;
      }
    } catch (error) {
      logger.warn(`Iconify API failed for "${name}":`, error);
    }
    
    // 5. Return placeholder
    logger.warn(`⚠️ Icon not found: "${name}", using placeholder`);
    const fallback: IconResult = {
      path: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', // Simple circle
      found: false,
      source: 'fallback',
      viewBox: '0 0 24 24',
      fill: false,
    };
    iconCache.set(normalized, fallback);
    return fallback;
  }
  
  /**
   * Get icon synchronously (from cache or local packages only)
   * Use this when async is not possible
   */
  static getIconSync(name: string): IconResult {
    const normalized = name.toLowerCase().replace(/[_\s]/g, '-');
    
    // Check cache
    if (iconCache.has(normalized)) {
      return iconCache.get(normalized)!;
    }
    
    // Try Lucide
    const lucideResult = getLucideIcon(normalized);
    if (lucideResult) {
      iconCache.set(normalized, lucideResult);
      return lucideResult;
    }
    
    // Try Simple Icons
    const simpleResult = getSimpleIcon(normalized);
    if (simpleResult) {
      iconCache.set(normalized, simpleResult);
      return simpleResult;
    }
    
    // Return placeholder (no API call in sync mode)
    const fallback: IconResult = {
      path: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
      found: false,
      source: 'fallback',
      viewBox: '0 0 24 24',
      fill: false,
    };
    return fallback;
  }
  
  /**
   * Render an icon as SVG string
   */
  static async renderIcon(name: string, options: {
    size?: number;
    color?: string;
    strokeWidth?: number;
    className?: string;
  } = {}): Promise<string> {
    const { size = 24, color = 'currentColor', strokeWidth = 2, className = '' } = options;
    const icon = await this.getIcon(name);
    
    const attrs = icon.fill
      ? `fill="${color}"`
      : `fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"`;
    
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${icon.viewBox || '0 0 24 24'}" ${attrs}${className ? ` class="${className}"` : ''}><path d="${icon.path}"/></svg>`;
  }
  
  /**
   * List all available Lucide icons
   */
  static listLucideIcons(): string[] {
    const icons = loadLucideIcons();
    return Object.keys(icons);
  }
  
  /**
   * List all available Simple Icons (brands)
   */
  static listBrandIcons(): string[] {
    const icons = loadSimpleIcons();
    return Array.from(icons.keys());
  }
  
  /**
   * Check if an icon exists locally (without API call)
   */
  static existsLocally(name: string): boolean {
    const normalized = name.toLowerCase().replace(/[_\s]/g, '-');
    return !!(getLucideIcon(normalized) || getSimpleIcon(normalized));
  }
  
  /**
   * Preload icons into cache
   */
  static async preload(names: string[]): Promise<void> {
    await Promise.all(names.map(name => this.getIcon(name)));
    logger.info(`Preloaded ${names.length} icons into cache`);
  }
  
  /**
   * Clear the icon cache
   */
  static clearCache(): void {
    iconCache.clear();
    logger.info('Icon cache cleared');
  }
  
  /**
   * Get cache statistics
   */
  static getCacheStats(): { size: number; sources: Record<string, number> } {
    const sources: Record<string, number> = { lucide: 0, 'simple-icons': 0, iconify: 0, fallback: 0 };
    for (const icon of iconCache.values()) {
      sources[icon.source] = (sources[icon.source] || 0) + 1;
    }
    return { size: iconCache.size, sources };
  }
}

// =============================================================================
// INITIALIZE ON IMPORT
// =============================================================================

// Pre-load icon packages on service start
loadLucideIcons();
loadSimpleIcons();

export default IconService;

