export { WfHeader } from './WfHeader';
export { WfButton } from './WfButton';
export { WfTextBlock } from './WfTextBlock';
export { WfFormInput } from './WfFormInput';
export { WfImagePlaceholder } from './WfImagePlaceholder';
export { WfCard } from './WfCard';
export { WfList } from './WfList';
export { WfSearchBar } from './WfSearchBar';
export { WfHero } from './WfHero';
export { WfFooter } from './WfFooter';
export { WfTabBar } from './WfTabBar';
export { WfToggle } from './WfToggle';
export { WfDropdown } from './WfDropdown';
export { WfAvatar } from './WfAvatar';
export { WfDivider } from './WfDivider';
export { WfModal } from './WfModal';
export { WfNavigation } from './WfNavigation';
export { WfGeneric } from './WfGeneric';

import type { ComponentType } from 'react';
import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import type { WireframeComponentType } from '@/types/wireframe';

import { WfHeader } from './WfHeader';
import { WfButton } from './WfButton';
import { WfTextBlock } from './WfTextBlock';
import { WfFormInput } from './WfFormInput';
import { WfImagePlaceholder } from './WfImagePlaceholder';
import { WfCard } from './WfCard';
import { WfList } from './WfList';
import { WfSearchBar } from './WfSearchBar';
import { WfHero } from './WfHero';
import { WfFooter } from './WfFooter';
import { WfTabBar } from './WfTabBar';
import { WfToggle } from './WfToggle';
import { WfDropdown } from './WfDropdown';
import { WfAvatar } from './WfAvatar';
import { WfDivider } from './WfDivider';
import { WfModal } from './WfModal';
import { WfNavigation } from './WfNavigation';
import { WfGeneric } from './WfGeneric';

// Component registry map — type → React component
export const WIREFRAME_COMPONENT_MAP: Record<WireframeComponentType, ComponentType<WfComponentProps>> = {
  'header': WfHeader,
  'navigation': WfNavigation,
  'button': WfButton,
  'text-block': WfTextBlock,
  'form-input': WfFormInput,
  'image-placeholder': WfImagePlaceholder,
  'card': WfCard,
  'card-grid': WfCard,
  'list': WfList,
  'search': WfSearchBar,
  'hero': WfHero,
  'footer': WfFooter,
  'tab-bar': WfTabBar,
  'toggle': WfToggle,
  'dropdown': WfDropdown,
  'avatar': WfAvatar,
  'divider': WfDivider,
  'modal': WfModal,
  'form': WfFormInput,
  'generic': WfGeneric,
};
