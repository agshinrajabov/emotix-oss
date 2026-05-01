'use client';

import React, { useState } from 'react';
import { TaskDeliveryPackage } from '@/types/deliveryPackage';
import { useChapters } from '../chapters/useChapters';
import { ChapterSidebar } from '../chapters/ChapterSidebar';
import { ChapterTabBar } from '../chapters/ChapterTabBar';
import { OverviewChapter } from '../chapters/OverviewChapter';
import { ResearchChapter } from '../chapters/ResearchChapter';
import { DesignsChapter } from '../chapters/DesignsChapter';
import { StrategyChapter } from '../chapters/StrategyChapter';
import { DocumentsChapter } from '../chapters/DocumentsChapter';
import { AppendixChapter } from '../chapters/AppendixChapter';
import { PitchDeckChapter } from '../chapters/PitchDeckChapter';
import { useResponsive } from '@/hooks/useResponsive';

interface ChapteredReportViewProps {
  package: TaskDeliveryPackage;
}

function ChapterContent({ chapterId, pkg }: { chapterId: string; pkg: TaskDeliveryPackage }) {
  switch (chapterId) {
    case 'overview':
      return <OverviewChapter pkg={pkg} />;
    case 'research':
      return <ResearchChapter pkg={pkg} />;
    case 'designs':
      return <DesignsChapter pkg={pkg} />;
    case 'strategy':
      return <StrategyChapter pkg={pkg} />;
    case 'documents':
      return <DocumentsChapter pkg={pkg} />;
    case 'pitch-deck':
      return <PitchDeckChapter pkg={pkg} />;
    case 'appendix':
      return <AppendixChapter pkg={pkg} />;
    default:
      return <OverviewChapter pkg={pkg} />;
  }
}

export function ChapteredReportView({ package: pkg }: ChapteredReportViewProps) {
  const chapters = useChapters(pkg);
  const { isMobile } = useResponsive();
  const [activeChapterId, setActiveChapterId] = useState(chapters[0]?.id || 'overview');

  // If only 1 chapter (overview), skip navigation entirely
  if (chapters.length <= 1) {
    return (
      <div style={{ maxWidth: '900px' }}>
        <OverviewChapter pkg={pkg} />
      </div>
    );
  }

  if (isMobile) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <ChapterTabBar
          chapters={chapters}
          activeChapterId={activeChapterId}
          onChapterSelect={setActiveChapterId}
        />
        <div style={{ padding: '16px' }}>
          <ChapterContent chapterId={activeChapterId} pkg={pkg} />
        </div>
      </div>
    );
  }

  // Desktop: sidebar + content
  return (
    <div style={{
      display: 'flex',
      gap: '24px',
      alignItems: 'flex-start',
    }}>
      <ChapterSidebar
        chapters={chapters}
        activeChapterId={activeChapterId}
        onChapterSelect={setActiveChapterId}
      />
      <div style={{ flex: 1, minWidth: 0 }}>
        <ChapterContent chapterId={activeChapterId} pkg={pkg} />
      </div>
    </div>
  );
}
