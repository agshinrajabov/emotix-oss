export type WireframeComponentType =
  | 'header'
  | 'navigation'
  | 'button'
  | 'text-block'
  | 'form-input'
  | 'image-placeholder'
  | 'card'
  | 'card-grid'
  | 'list'
  | 'search'
  | 'hero'
  | 'footer'
  | 'tab-bar'
  | 'toggle'
  | 'dropdown'
  | 'avatar'
  | 'divider'
  | 'modal'
  | 'form'
  | 'generic';

export interface WireframeComponentData {
  type: WireframeComponentType;
  label: string;
  children?: WireframeComponentData[];
  span?: 'full' | 'half' | 'third';
}

export interface WireframePage {
  pageName: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  components: WireframeComponentData[];
  layoutDescription?: string;
  annotations?: string[];
}

export interface WireframeSet {
  pages: WireframePage[];
  activePage: number;
  totalPages: number;
}

// Layout zones for the layout engine
export type LayoutZone = 'header' | 'navigation-top' | 'content' | 'navigation-bottom';

export interface LayoutResult {
  zones: Record<LayoutZone, WireframeComponentData[]>;
  contentLayout: 'single-column' | 'two-column' | 'sidebar-left' | 'sidebar-right';
}
