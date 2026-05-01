import type { WireframeComponentData, LayoutResult, LayoutZone } from '@/types/wireframe';
import type { DeviceType } from './design-tokens';

// Components that belong in specific zones
const HEADER_TYPES = new Set(['header']);
const FOOTER_TYPES = new Set(['footer']);
const NAV_TYPES = new Set(['navigation', 'tab-bar']);

function parseLayoutHint(layoutDescription?: string): LayoutResult['contentLayout'] {
  if (!layoutDescription) return 'single-column';
  const lower = layoutDescription.toLowerCase();
  if (lower.includes('sidebar-left') || lower.includes('left sidebar')) return 'sidebar-left';
  if (lower.includes('sidebar-right') || lower.includes('right sidebar') || lower.includes('sidebar')) return 'sidebar-right';
  if (lower.includes('two-column') || lower.includes('two column') || lower.includes('split') || lower.includes('2-column')) return 'two-column';
  return 'single-column';
}

export function computeLayout(
  components: WireframeComponentData[],
  deviceType: DeviceType,
  layoutDescription?: string
): LayoutResult {
  const zones: Record<LayoutZone, WireframeComponentData[]> = {
    'header': [],
    'navigation-top': [],
    'content': [],
    'navigation-bottom': [],
  };

  for (const comp of components) {
    if (HEADER_TYPES.has(comp.type)) {
      zones.header.push(comp);
    } else if (FOOTER_TYPES.has(comp.type)) {
      zones['navigation-bottom'].push(comp);
    } else if (NAV_TYPES.has(comp.type)) {
      // Mobile: nav goes to bottom. Desktop: nav goes to top.
      if (deviceType === 'mobile') {
        zones['navigation-bottom'].push(comp);
      } else {
        zones['navigation-top'].push(comp);
      }
    } else {
      zones.content.push(comp);
    }
  }

  // Determine content layout from hints or device type defaults
  let contentLayout = parseLayoutHint(layoutDescription);
  if (contentLayout === 'single-column' && deviceType === 'desktop' && zones.content.length > 3) {
    contentLayout = 'two-column';
  }

  return { zones, contentLayout };
}
