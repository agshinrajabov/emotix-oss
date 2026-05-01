import type { ComponentType } from 'react';
import type { WireframeComponentType } from '@/types/wireframe';

export interface WfComponentProps {
  label: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
}

// Registry will be populated by the component barrel export
const registry = new Map<WireframeComponentType, ComponentType<WfComponentProps>>();

export function registerWfComponent(type: WireframeComponentType, component: ComponentType<WfComponentProps>) {
  registry.set(type, component);
}

export function getWfComponent(type: WireframeComponentType): ComponentType<WfComponentProps> | undefined {
  return registry.get(type);
}

export function hasWfComponent(type: WireframeComponentType): boolean {
  return registry.has(type);
}
