'use client';

import { useMemo } from 'react';
import type { TaskDeliveryPackage } from '@/types/deliveryPackage';
import {
  FileText,
  Search,
  Layout,
  Target,
  FolderOpen,
  BookOpen,
  Presentation,
} from 'lucide-react';
import { VISUAL_DESIGN_TYPES, TECHNICAL_DIAGRAM_TYPES, DESIGN_ARTIFACT_TYPES } from './utils';

export interface Chapter {
  id: string;
  title: string;
  icon: typeof FileText;
  available: boolean;
}

// Meta types to exclude from Documents (overview-level or already shown elsewhere)
const META_ARTIFACT_TYPES = ['executive_summary', 'report_metadata'];

// Professional document types for the Documents tab
const DOCUMENT_TYPES = [
  'strategic_vision', 'professional_document', 'business_model_canvas',
  'meeting_notes', 'swot_analysis', 'api_documentation',
];

/**
 * Analyzes package data and returns available chapters.
 * When `pkg.metadata?.chapterArtifacts` is populated (new packages),
 * use backend routing for chapter visibility.
 * When absent (old packages), fall back to legacy detection logic.
 */
export function useChapters(pkg: TaskDeliveryPackage): Chapter[] {
  return useMemo(() => {
    const chapters: Chapter[] = [];
    const ca = pkg.metadata?.chapterArtifacts;

    // 1. Overview (always present)
    chapters.push({
      id: 'overview',
      title: 'Overview',
      icon: FileText,
      available: true,
    });

    // 2. Research & Analysis
    const hasResearchViaChapterArtifacts = ca && ca.research && ca.research.length > 0;
    const hasResearchDynamicSections = (pkg.dynamicSections || [])
      .some((s: any) => s.targetChapter !== 'strategy');
    const hasResearchLegacy =
      (pkg.keyFindings && pkg.keyFindings.length > 0) ||
      (pkg.insights && pkg.insights.length > 0) ||
      hasResearchDynamicSections ||
      pkg.customSections?.participantQuotes?.length > 0 ||
      (pkg.customSections?.emotionalJourney?.phases?.length > 0);
    const hasResearch = hasResearchViaChapterArtifacts || hasResearchLegacy;

    chapters.push({
      id: 'research',
      title: 'Research & Analysis',
      icon: Search,
      available: !!hasResearch,
    });

    // 3. Designs — use chapterArtifacts.designs when available, else VISUAL_DESIGN_TYPES only
    let hasDesigns = false;
    if (ca && ca.designs) {
      hasDesigns = ca.designs.length > 0;
    } else {
      // Legacy fallback: only VISUAL designs (not technical diagrams)
      const designArtifacts = pkg.artifacts?.filter(a =>
        VISUAL_DESIGN_TYPES.includes(a.type?.toLowerCase() || '')
      ) || [];
      const hasWireframeDesigns = pkg.customSections?.wireframeDesigns?.length > 0;
      const designRelated = pkg.relatedDeliverables?.filter(r =>
        VISUAL_DESIGN_TYPES.includes(r.type?.toLowerCase() || '')
      ) || [];
      hasDesigns = designArtifacts.length > 0 || hasWireframeDesigns || designRelated.length > 0;
    }

    chapters.push({
      id: 'designs',
      title: 'Designs',
      icon: Layout,
      available: hasDesigns,
    });

    // 4. Strategy — use chapterArtifacts.strategy when available, else recommendations/nextSteps + technical diagrams
    let hasStrategy = false;
    if (ca && ca.strategy) {
      hasStrategy = ca.strategy.length > 0;
    }
    // Also show Strategy if recommendations/nextSteps or strategy-targeted dynamic sections exist
    if (!hasStrategy) {
      const hasStrategySections = (pkg.dynamicSections || [])
        .some((s: any) => s.targetChapter === 'strategy');
      hasStrategy =
        (pkg.recommendations && pkg.recommendations.length > 0) ||
        (pkg.nextSteps && pkg.nextSteps.length > 0) ||
        hasStrategySections ||
        false;
    }
    // Legacy fallback: technical diagrams should also trigger Strategy
    if (!hasStrategy && !ca) {
      const techArtifacts = pkg.artifacts?.filter(a =>
        TECHNICAL_DIAGRAM_TYPES.includes(a.type?.toLowerCase() || '')
      ) || [];
      hasStrategy = techArtifacts.length > 0;
    }

    chapters.push({
      id: 'strategy',
      title: 'Strategy',
      icon: Target,
      available: !!hasStrategy,
    });

    // 5. Documents — use chapterArtifacts.documents when available, else filter to DOCUMENT_TYPES
    let hasDocuments = false;
    if (ca && ca.documents) {
      hasDocuments = ca.documents.length > 0;
    } else {
      // Legacy fallback: professional documents only
      const documentArtifacts = pkg.artifacts?.filter(a => {
        const type = a.type?.toLowerCase() || '';
        return DOCUMENT_TYPES.includes(type) &&
          !META_ARTIFACT_TYPES.includes(type);
      }) || [];
      const documentRelated = pkg.relatedDeliverables?.filter(r => {
        const type = r.type?.toLowerCase() || '';
        return !DESIGN_ARTIFACT_TYPES.includes(type) &&
          !META_ARTIFACT_TYPES.includes(type);
      }) || [];
      hasDocuments = documentArtifacts.length > 0 || documentRelated.length > 0;
    }

    chapters.push({
      id: 'documents',
      title: 'Documents',
      icon: FolderOpen,
      available: hasDocuments,
    });

    // 6. Pitch Deck — when metadata.pitchDeck exists with actual slides
    const hasPitchDeck = !!((pkg.metadata as any)?.pitchDeck?.slides?.length > 0);

    chapters.push({
      id: 'pitch-deck',
      title: 'Pitch Deck',
      icon: Presentation,
      available: hasPitchDeck,
    });

    // 7. Appendix — methodology text OR appendixData from backend
    const hasAppendix =
      (pkg.methodology && pkg.methodology.trim().length > 0) ||
      !!pkg.customSections?.appendixData;

    chapters.push({
      id: 'appendix',
      title: 'Appendix',
      icon: BookOpen,
      available: !!hasAppendix,
    });

    return chapters.filter(c => c.available);
  }, [pkg]);
}
