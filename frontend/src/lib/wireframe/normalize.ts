import type { WireframeComponentData, WireframeComponentType } from '@/types/wireframe';

const KNOWN_TYPES: Set<string> = new Set([
  'header', 'navigation', 'button', 'text-block', 'form-input',
  'image-placeholder', 'card', 'card-grid', 'list', 'search',
  'hero', 'footer', 'tab-bar', 'toggle', 'dropdown', 'avatar',
  'divider', 'modal', 'form', 'generic',
]);

// Aliases for legacy/variant component type names
const TYPE_ALIASES: Record<string, WireframeComponentType> = {
  'search-bar': 'search',
  'searchbar': 'search',
  'input': 'form-input',
  'text': 'text-block',
  'paragraph': 'text-block',
  'image': 'image-placeholder',
  'img': 'image-placeholder',
  'photo': 'image-placeholder',
  'nav': 'navigation',
  'navbar': 'navigation',
  'tabs': 'tab-bar',
  'select': 'dropdown',
  'switch': 'toggle',
  'separator': 'divider',
  'line': 'divider',
  'profile': 'avatar',
  'user': 'avatar',
  'cards': 'card-grid',
  'grid': 'card-grid',
  'popup': 'modal',
  'dialog': 'modal',
  'cta': 'button',
  'submit': 'button',
  'menu': 'navigation',
};

function resolveType(raw: string): WireframeComponentType {
  const normalized = raw.toLowerCase().trim();
  if (KNOWN_TYPES.has(normalized)) return normalized as WireframeComponentType;
  if (TYPE_ALIASES[normalized]) return TYPE_ALIASES[normalized];
  return 'generic';
}

function capitalize(s: string): string {
  return s.replace(/(^|\s|-)\w/g, (c) => c.toUpperCase()).replace(/-/g, ' ');
}

export function normalizeComponents(
  components: Array<string | { type?: string; label?: string }> | undefined
): WireframeComponentData[] {
  if (!Array.isArray(components) || components.length === 0) return [];

  return components.map((c) => {
    if (typeof c === 'string') {
      const type = resolveType(c);
      return { type, label: type === 'generic' ? c : capitalize(c) };
    }
    const rawType = c.type || 'generic';
    const type = resolveType(rawType);
    const label = c.label || capitalize(rawType);
    return { type, label };
  });
}

// Detect if layoutDescription contains ASCII box-drawing characters
export function isAsciiLayout(layoutDescription?: string): boolean {
  if (!layoutDescription) return false;
  return /[┌─┐│└┘├┤┬┴┼╔═╗║╚╝╠╣╦╩╬]/.test(layoutDescription);
}
