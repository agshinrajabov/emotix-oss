/**
 * 🎨 Professional Design System
 * 
 * This is an EXTENSIBLE design system that:
 * 1. Uses DYNAMIC icon loading from npm packages (1,500+ UI + 3,000+ brand icons)
 * 2. Offers professional typography with Google Fonts support
 * 3. Uses semantic naming - AI describes WHAT it needs, system resolves HOW
 * 
 * PHILOSOPHY:
 * - AI has CREATIVE FREEDOM to specify any icon/font
 * - Icons loaded DYNAMICALLY from Lucide + Simple Icons (not hardcoded)
 * - Falls back to Iconify API for 200,000+ additional icons
 * - Easy to EXTEND without code changes
 * - Production-ready and professional
 * 
 * ICON SOURCES:
 * - UI Icons: Lucide Icons (https://lucide.dev) - 1,500+ icons, MIT License
 * - Brand Icons: Simple Icons (https://simpleicons.org) - 3,000+ brands, CC0 License
 * - Fallback: Iconify API (https://iconify.design) - 200,000+ icons
 */

import { logger } from '../config/logger';
import { IconService } from '../services/IconService';

// =============================================================================
// ICON SYSTEM - Flexible & Extensible
// =============================================================================

/**
 * Icon Categories and Semantic Names
 * AI can request icons by semantic name (e.g., "cart", "shopping-basket")
 * System will resolve to the best available path
 */
export const ICON_CATEGORIES = {
  // Navigation
  navigation: ['menu', 'close', 'chevron-left', 'chevron-right', 'chevron-up', 'chevron-down', 'arrow-left', 'arrow-right', 'arrow-up', 'arrow-down', 'home', 'external-link'],
  
  // Actions
  actions: ['search', 'plus', 'minus', 'check', 'x', 'edit', 'trash', 'copy', 'paste', 'download', 'upload', 'share', 'refresh', 'save', 'send', 'undo', 'redo'],
  
  // User & Profile
  user: ['user', 'users', 'user-plus', 'user-check', 'user-x', 'avatar', 'profile', 'account'],
  
  // Communication
  communication: ['mail', 'message', 'chat', 'phone', 'video', 'bell', 'notification', 'inbox', 'send'],
  
  // Security
  security: ['lock', 'unlock', 'shield', 'key', 'eye', 'eye-off', 'fingerprint'],
  
  // Commerce
  commerce: ['cart', 'shopping-cart', 'shopping-bag', 'credit-card', 'wallet', 'dollar', 'tag', 'gift', 'receipt', 'store'],
  
  // Media
  media: ['image', 'camera', 'video', 'music', 'play', 'pause', 'stop', 'volume', 'mic', 'headphones'],
  
  // Data
  data: ['chart', 'bar-chart', 'pie-chart', 'line-chart', 'trending-up', 'trending-down', 'analytics', 'dashboard'],
  
  // Social
  social: ['heart', 'star', 'thumbs-up', 'thumbs-down', 'bookmark', 'share', 'like', 'comment'],
  
  // Status
  status: ['check-circle', 'x-circle', 'alert-circle', 'info', 'help', 'warning', 'error', 'success'],
  
  // Misc
  misc: ['settings', 'gear', 'clock', 'calendar', 'map', 'location', 'globe', 'link', 'file', 'folder', 'cloud', 'sun', 'moon', 'zap', 'filter', 'layers'],
} as const;

/**
 * Core Icon Paths - Lucide Icons (MIT License)
 * These are the most commonly used icons
 * Additional icons can be added dynamically
 */
const CORE_ICON_PATHS: Record<string, string> = {
  // Navigation
  'menu': 'M4 6h16M4 12h16M4 18h16',
  'close': 'M18 6 6 18M6 6l12 12',
  'x': 'M18 6 6 18M6 6l12 12',
  'chevron-left': 'm15 18-6-6 6-6',
  'chevron-right': 'm9 18 6-6-6-6',
  'chevron-up': 'm18 15-6-6-6 6',
  'chevron-down': 'm6 9 6 6 6-6',
  'arrow-left': 'm12 19-7-7 7-7M19 12H5',
  'arrow-right': 'M5 12h14m-7-7 7 7-7 7',
  'arrow-up': 'M12 19V5m-7 7 7-7 7 7',
  'arrow-down': 'M12 5v14m7-7-7 7-7-7',
  'home': 'm3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  'external-link': 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3',
  
  // Actions
  'search': 'M21 21l-6-6m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
  'plus': 'M12 5v14M5 12h14',
  'minus': 'M5 12h14',
  'check': 'M20 6 9 17l-5-5',
  'edit': 'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z',
  'trash': 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  'copy': 'M20 9h-9a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
  'download': 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  'upload': 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
  'share': 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13',
  'refresh': 'M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15',
  'save': 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8',
  'send': 'M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z',
  
  // User
  'user': 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  'users': 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  'user-plus': 'M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M8.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM20 8v6M23 11h-6',
  
  // Communication
  'mail': 'M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2zM22 6l-10 7L2 6',
  'message': 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  'chat': 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
  'phone': 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z',
  'bell': 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0',
  'notification': 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0',
  
  // Security
  'lock': 'M19 11H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zM7 11V7a5 5 0 0 1 10 0v4',
  'unlock': 'M19 11H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zM7 11V7a5 5 0 0 1 9.9-1',
  'shield': 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  'key': 'M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4',
  'eye': 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  'eye-off': 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22',
  
  // Commerce
  'cart': 'M9 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM20 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6',
  'shopping-cart': 'M9 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM20 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6',
  'shopping-bag': 'M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0',
  'credit-card': 'M21 4H3a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h18a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zM1 10h22',
  'wallet': 'M21 12V7H5a2 2 0 0 1 0-4h14v4M3 5v14a2 2 0 0 0 2 2h16v-5M18 12a1 1 0 0 0 0 2h4v-2z',
  'tag': 'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82zM7 7h.01',
  'gift': 'M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z',
  
  // Media
  'image': 'M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21',
  'camera': 'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  'play': 'M5 3l14 9-14 9V3z',
  'pause': 'M6 4h4v16H6zM14 4h4v16h-4z',
  'volume': 'M11 5L6 9H2v6h4l5 4V5zM19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07',
  
  // Data
  'chart': 'M18 20V10M12 20V4M6 20v-6',
  'bar-chart': 'M12 20V10M18 20V4M6 20v-6',
  'pie-chart': 'M21.21 15.89A10 10 0 1 1 8 2.83M22 12A10 10 0 0 0 12 2v10z',
  'trending-up': 'M23 6l-9.5 9.5-5-5L1 18M17 6h6v6',
  'trending-down': 'M23 18l-9.5-9.5-5 5L1 6M17 18h6v-6',
  
  // Social
  'heart': 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z',
  'star': 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
  'thumbs-up': 'M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3',
  'bookmark': 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z',
  
  // Status
  'check-circle': 'M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4 12 14.01l-3-3',
  'x-circle': 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM15 9l-6 6M9 9l6 6',
  'alert-circle': 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 8v4M12 16h.01',
  'info': 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
  'help': 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01',
  
  // Misc
  'settings': 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z',
  'gear': 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z',
  'clock': 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  'calendar': 'M19 4H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zM16 2v4M8 2v4M3 10h18',
  'map': 'M1 6v16l7-4 8 4 7-4V2l-7 4-8-4-7 4zM8 2v16M16 6v16',
  'location': 'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  'map-pin': 'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  'globe': 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z',
  'link': 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
  'file': 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
  'folder': 'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z',
  'cloud': 'M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z',
  'sun': 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42',
  'moon': 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z',
  'zap': 'M13 2 3 14h9l-1 8 10-12h-9l1-8z',
  'filter': 'M22 3H2l8 9.46V19l4 2v-8.54L22 3z',
  'layers': 'M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
};

/**
 * Brand Icons - Simple Icons (CC0 License)
 * Official brand logos with correct proportions
 */
const BRAND_ICON_PATHS: Record<string, string> = {
  'apple': 'M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701',
  'google': 'M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z',
  'facebook': 'M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z',
  'twitter': 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
  'github': 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12',
  'linkedin': 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
  'instagram': 'M12 0C8.74 0 8.333.015 7.053.072 5.775.132 4.905.333 4.14.63c-.789.306-1.459.717-2.126 1.384S.935 3.35.63 4.14C.333 4.905.131 5.775.072 7.053.012 8.333 0 8.74 0 12s.015 3.667.072 4.947c.06 1.277.261 2.148.558 2.913.306.788.717 1.459 1.384 2.126.667.666 1.336 1.079 2.126 1.384.766.296 1.636.499 2.913.558C8.333 23.988 8.74 24 12 24s3.667-.015 4.947-.072c1.277-.06 2.148-.262 2.913-.558.788-.306 1.459-.718 2.126-1.384.666-.667 1.079-1.335 1.384-2.126.296-.765.499-1.636.558-2.913.06-1.28.072-1.687.072-4.947s-.015-3.667-.072-4.947c-.06-1.277-.262-2.149-.558-2.913-.306-.789-.718-1.459-1.384-2.126C21.319 1.347 20.651.935 19.86.63c-.765-.297-1.636-.499-2.913-.558C15.667.012 15.26 0 12 0zm0 2.16c3.203 0 3.585.016 4.85.071 1.17.055 1.805.249 2.227.415.562.217.96.477 1.382.896.419.42.679.819.896 1.381.164.422.36 1.057.413 2.227.057 1.266.07 1.646.07 4.85s-.015 3.585-.074 4.85c-.061 1.17-.256 1.805-.421 2.227-.224.562-.479.96-.899 1.382-.419.419-.824.679-1.38.896-.42.164-1.065.36-2.235.413-1.274.057-1.649.07-4.859.07-3.211 0-3.586-.015-4.859-.074-1.171-.061-1.816-.256-2.236-.421-.569-.224-.96-.479-1.379-.899-.421-.419-.69-.824-.9-1.38-.165-.42-.359-1.065-.42-2.235-.045-1.26-.061-1.649-.061-4.844 0-3.196.016-3.586.061-4.861.061-1.17.255-1.814.42-2.234.21-.57.479-.96.9-1.381.419-.419.81-.689 1.379-.898.42-.166 1.051-.361 2.221-.421 1.275-.045 1.65-.06 4.859-.06l.045.03zm0 3.678c-3.405 0-6.162 2.76-6.162 6.162 0 3.405 2.76 6.162 6.162 6.162 3.405 0 6.162-2.76 6.162-6.162 0-3.405-2.757-6.162-6.162-6.162zM12 16c-2.21 0-4-1.79-4-4s1.79-4 4-4 4 1.79 4 4-1.79 4-4 4zm7.846-10.405c0 .795-.646 1.44-1.44 1.44-.795 0-1.44-.646-1.44-1.44 0-.794.646-1.439 1.44-1.439.793-.001 1.44.645 1.44 1.439z',
};

/**
 * Status Bar Icons for Mobile
 */
const STATUS_BAR_PATHS: Record<string, string> = {
  'signal': 'M2 20h2v-4H2v4zm5 0h2v-8H7v8zm5 0h2v-12h-2v12zm5 0h2v-16h-2v16z',
  'wifi': 'M12 20l.01 0M8.5 16.5a5 5 0 0 1 7 0M5 13a9 9 0 0 1 14 0M1.5 9.5a13 13 0 0 1 21 0',
  'battery': 'M2 7h17a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zm21 4v2',
  'battery-full': 'M4 9h13v6H4z',
  'bluetooth': 'M6.5 6.5 17.5 17.5l-6 6V0.5l6 6-11 11',
};

/**
 * Icon Resolution Service
 * 
 * NOW USES DYNAMIC ICON SERVICE!
 * - 1,500+ UI icons from Lucide (loaded from npm package)
 * - 3,000+ brand icons from Simple Icons (loaded from npm package)
 * - Fallback to Iconify API for 200,000+ additional icons
 * 
 * AI specifies icons by SEMANTIC NAME, system resolves to actual paths DYNAMICALLY.
 */
export class IconResolver {
  /**
   * Resolve an icon by name (SYNCHRONOUS)
   * Uses IconService for dynamic resolution from npm packages
   * 
   * Returns the SVG path or a fallback
   */
  static resolve(name: string): { path: string; found: boolean; source: string } {
    const result = IconService.getIconSync(name);
    return {
      path: result.path,
      found: result.found,
      source: result.source,
    };
  }
  
  /**
   * Resolve an icon by name (ASYNC - includes Iconify API fallback)
   * Use this when you can handle async operations
   */
  static async resolveAsync(name: string): Promise<{ path: string; found: boolean; source: string }> {
    const result = await IconService.getIcon(name);
    return {
      path: result.path,
      found: result.found,
      source: result.source,
    };
  }
  
  /**
   * Check if an icon exists locally (without API call)
   */
  static exists(name: string): boolean {
    return IconService.existsLocally(name);
  }
  
  /**
   * Get all available Lucide icon names
   */
  static listLucideIcons(): string[] {
    return IconService.listLucideIcons();
  }
  
  /**
   * Get all available brand icon names
   */
  static listBrandIcons(): string[] {
    return IconService.listBrandIcons();
  }
  
  /**
   * Get icon categories
   */
  static getCategories(): typeof ICON_CATEGORIES {
    return ICON_CATEGORIES;
  }
  
  /**
   * Render an icon as SVG string (ASYNC)
   */
  static async render(name: string, options: {
    size?: number;
    color?: string;
    strokeWidth?: number;
    className?: string;
  } = {}): Promise<string> {
    return IconService.renderIcon(name, options);
  }
  
  /**
   * Get icon count statistics
   */
  static getStats(): { lucide: number; brands: number; cached: number } {
    const cacheStats = IconService.getCacheStats();
    return {
      lucide: IconService.listLucideIcons().length,
      brands: IconService.listBrandIcons().length,
      cached: cacheStats.size,
    };
  }
}

// =============================================================================
// TYPOGRAPHY SYSTEM - Professional & Extensible
// =============================================================================

/**
 * Typography Categories
 * Professional font pairings for different design styles
 */
export const TYPOGRAPHY_STYLES = {
  // Modern & Clean
  modern: {
    heading: 'Inter',
    body: 'Inter',
    mono: 'JetBrains Mono',
    description: 'Clean, versatile, excellent readability. Used by Linear, Vercel, Stripe.',
  },
  
  // Elegant & Premium
  elegant: {
    heading: 'Playfair Display',
    body: 'Source Sans Pro',
    mono: 'Source Code Pro',
    description: 'Sophisticated serif headings with clean body text. Great for luxury brands.',
  },
  
  // Tech & Startup
  tech: {
    heading: 'Space Grotesk',
    body: 'DM Sans',
    mono: 'Fira Code',
    description: 'Modern geometric sans-serif. Popular in tech and startups.',
  },
  
  // Friendly & Approachable
  friendly: {
    heading: 'Nunito',
    body: 'Open Sans',
    mono: 'Inconsolata',
    description: 'Rounded, warm, approachable. Great for consumer apps.',
  },
  
  // Professional & Corporate
  corporate: {
    heading: 'Montserrat',
    body: 'Lato',
    mono: 'Roboto Mono',
    description: 'Professional and trustworthy. Used in enterprise and B2B.',
  },
  
  // Creative & Bold
  creative: {
    heading: 'Poppins',
    body: 'Work Sans',
    mono: 'Fira Code',
    description: 'Bold geometric style. Great for creative and design tools.',
  },
  
  // Minimal & Editorial
  editorial: {
    heading: 'Fraunces',
    body: 'Source Serif Pro',
    mono: 'IBM Plex Mono',
    description: 'Editorial, magazine-style. Great for content-heavy sites.',
  },
  
  // System (Fastest Loading)
  system: {
    heading: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    body: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    mono: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
    description: 'Native system fonts. Fastest loading, always available.',
  },
} as const;

/**
 * Type Scale (8px base, 1.25 ratio)
 */
export const TYPE_SCALE = {
  xs: { size: 12, lineHeight: 1.5, tracking: '0.01em' },
  sm: { size: 14, lineHeight: 1.5, tracking: '0' },
  base: { size: 16, lineHeight: 1.6, tracking: '0' },
  lg: { size: 18, lineHeight: 1.6, tracking: '-0.01em' },
  xl: { size: 20, lineHeight: 1.5, tracking: '-0.01em' },
  '2xl': { size: 24, lineHeight: 1.4, tracking: '-0.02em' },
  '3xl': { size: 32, lineHeight: 1.3, tracking: '-0.02em' },
  '4xl': { size: 40, lineHeight: 1.2, tracking: '-0.03em' },
  '5xl': { size: 48, lineHeight: 1.1, tracking: '-0.03em' },
  '6xl': { size: 64, lineHeight: 1.1, tracking: '-0.04em' },
} as const;

/**
 * Font Weights
 */
export const FONT_WEIGHTS = {
  thin: 100,
  extralight: 200,
  light: 300,
  normal: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  extrabold: 800,
  black: 900,
} as const;

/**
 * Typography Resolution Service
 */
export class TypographyResolver {
  private static customFonts: Map<string, { heading: string; body: string; mono: string }> = new Map();
  
  /**
   * Get font stack for a typography style
   */
  static getStack(style: keyof typeof TYPOGRAPHY_STYLES | string): { heading: string; body: string; mono: string } {
    // Check built-in styles
    if (style in TYPOGRAPHY_STYLES) {
      return TYPOGRAPHY_STYLES[style as keyof typeof TYPOGRAPHY_STYLES];
    }
    
    // Check custom styles
    if (this.customFonts.has(style)) {
      return this.customFonts.get(style)!;
    }
    
    // Default to modern
    logger.warn(`Typography style not found: "${style}", using 'modern'`);
    return TYPOGRAPHY_STYLES.modern;
  }
  
  /**
   * Add a custom typography style
   */
  static addStyle(name: string, fonts: { heading: string; body: string; mono: string }): void {
    this.customFonts.set(name, fonts);
    logger.info(`Custom typography style added: ${name}`);
  }
  
  /**
   * Get Google Fonts import URL
   */
  static getGoogleFontsUrl(style: keyof typeof TYPOGRAPHY_STYLES): string {
    const stack = this.getStack(style);
    
    // System fonts don't need Google Fonts
    if (style === 'system') return '';
    
    const fonts = [stack.heading, stack.body, stack.mono]
      .filter(f => f && !f.includes('-apple-system'))
      .map(f => f.replace(/\s+/g, '+'))
      .filter((f, i, arr) => arr.indexOf(f) === i); // Dedupe
    
    if (fonts.length === 0) return '';
    
    return `https://fonts.googleapis.com/css2?${fonts.map(f => `family=${f}:wght@400;500;600;700`).join('&')}&display=swap`;
  }
  
  /**
   * Get CSS @import statement for Google Fonts
   */
  static getGoogleFontsImport(style: keyof typeof TYPOGRAPHY_STYLES): string {
    const url = this.getGoogleFontsUrl(style);
    return url ? `@import url('${url}');` : '';
  }
  
  /**
   * Get SVG text style attributes
   */
  static getSvgTextStyle(options: {
    style?: keyof typeof TYPOGRAPHY_STYLES;
    scale?: keyof typeof TYPE_SCALE;
    weight?: keyof typeof FONT_WEIGHTS;
    variant?: 'heading' | 'body' | 'mono';
  } = {}): string {
    const {
      style = 'modern',
      scale = 'base',
      weight = 'normal',
      variant = 'body',
    } = options;
    
    const stack = this.getStack(style);
    const typeScale = TYPE_SCALE[scale];
    const fontWeight = FONT_WEIGHTS[weight];
    
    const fontFamily = variant === 'heading' ? stack.heading : variant === 'mono' ? stack.mono : stack.body;
    
    return `font-family="${fontFamily}, sans-serif" font-size="${typeScale.size}" font-weight="${fontWeight}" letter-spacing="${typeScale.tracking}"`;
  }
  
  /**
   * List available typography styles
   */
  static listStyles(): string[] {
    return [
      ...Object.keys(TYPOGRAPHY_STYLES),
      ...Array.from(this.customFonts.keys()),
    ];
  }
}

// =============================================================================
// EXPORTS
// =============================================================================

export {
  CORE_ICON_PATHS,
  BRAND_ICON_PATHS,
  STATUS_BAR_PATHS,
};

export default {
  IconResolver,
  TypographyResolver,
  ICON_CATEGORIES,
  TYPOGRAPHY_STYLES,
  TYPE_SCALE,
  FONT_WEIGHTS,
};

