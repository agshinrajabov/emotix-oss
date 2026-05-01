'use client';

import type { WfComponentProps } from '@/lib/wireframe/component-registry';
import { WF_COLORS } from '@/lib/wireframe/design-tokens';

export function WfDivider(_props: WfComponentProps) {
  return (
    <div style={{ width: '100%', padding: '8px 0' }}>
      <hr style={{
        border: 'none',
        borderTop: `1px solid ${WF_COLORS.border}`,
        margin: 0,
      }} />
    </div>
  );
}
