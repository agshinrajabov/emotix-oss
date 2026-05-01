/**
 * Shared utilities for report chapters
 */

/** Visual design artifacts — belong in the Designs tab */
export const VISUAL_DESIGN_TYPES = [
  'wireframe', 'ui_design',
];

/** Technical diagram artifacts — belong in the Strategy tab */
export const TECHNICAL_DIAGRAM_TYPES = [
  'flowchart', 'erd', 'mind_map', 'information_architecture',
  'site_map', 'user_flow', 'journey_map', 'database_schema',
  'technical_architecture', 'business_model_canvas', 'swot_analysis',
  'comparison_matrix', 'strategic_vision',
];

/** Backward-compat export: union of both sets (used by old code paths) */
export const DESIGN_ARTIFACT_TYPES = [
  ...VISUAL_DESIGN_TYPES,
  ...TECHNICAL_DIAGRAM_TYPES,
];

/**
 * Strip AI agent chain-of-thought, tool usage, and conversational artifacts from text.
 */
export function cleanAgentThinking(text: string): string {
  if (!text || typeof text !== 'string') return text;

  const thinkingPatterns = [
    // Conversational openers
    /^Okay,?\s*I\s*(understand|need|will|should|'ll|have to)[^.!]*[.!]\s*/gi,
    /^Great!?\s*[^.!]*[.!]\s*/gi,
    /^(Let me|I'll|I will|I should|I need to)[^.!]*[.!]\s*/gi,
    /^(First|Now|Next),?\s*(I|let me|we)[^.!]*[.!]\s*/gi,
    /^(Alright|Sure|Perfect|Got it)[^.!]*[.!]\s*/gi,
    /^I think[^.!]*[.!]\s*/gi,
    /^(Looking at|Analyzing|Reviewing)[^.!]*[.!]\s*/gi,
    /^[\s\S]{0,100}Let's get started!?\s*/gi,
    /^Hi\s+(team|there|everyone)!?\s*[^]*?(?=\n\n)/i,

    // Tool usage blocks
    /tool_code[\s\S]*?(?=\n\n|$)/gi,
    /```tool_code[\s\S]*?```/gi,
    /\b\w+\.(search|call|invoke|execute)\([^)]*\)/g,
    /\*?\*?\(Using Tool:?\s*`?[^)]*`?\)\*?\*?\s*/gi,
    /\*?\*?\(Creating Deliverable\.{0,3}\)\*?\*?\s*/gi,
    /\*?\*?\(Searching\.{0,3}\)\*?\*?\s*/gi,
    /\*?\*?\(Analyzing\.{0,3}\)\*?\*?\s*/gi,

    // "Tools Used" trailing section
    /---\s*\n#{1,4}\s*\*?\*?Tools Used:?\*?\*?\s*\n[\s\S]*$/i,
  ];

  let cleaned = text;
  for (let i = 0; i < 3; i++) {
    for (const pattern of thinkingPatterns) {
      cleaned = cleaned.replace(pattern, '');
    }
  }

  // Clean up leading/trailing whitespace and excessive newlines
  cleaned = cleaned.replace(/^\n{3,}/g, '\n\n').trim();

  return cleaned;
}

/**
 * Get a human-readable label for a deliverable/artifact type
 */
export function getTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    'erd': 'Database Schema', 'database_schema': 'Database Schema',
    'flowchart': 'Process Flow', 'code_component': 'Code Component',
    'wireframe': 'Wireframe', 'ui_design': 'UI Design', 'user_flow': 'User Flow',
    'user_interview': 'Interview', 'survey': 'Survey', 'survey_results': 'Survey Results',
    'journey_map': 'Journey Map', 'persona': 'Persona',
    'heuristic_evaluation': 'UX Audit', 'web_research': 'Web Research',
    'competitor_analysis': 'Competitor Analysis', 'swot_analysis': 'SWOT Analysis',
    'business_model_canvas': 'Business Model', 'data_visualization': 'Data Visualization',
    'chart': 'Chart', 'comparison_matrix': 'Comparison Matrix',
    'information_architecture': 'Information Architecture', 'site_map': 'Site Map',
    'mind_map': 'Mind Map', 'professional_document': 'Document',
    'meeting_notes': 'Meeting Notes', 'slide_deck': 'Presentation',
    'pitch_deck': 'Pitch Deck', 'technical_architecture': 'Architecture',
    'landing_page': 'Landing Page', 'other': 'Document',
  };
  return labels[type] || type.replace(/_/g, ' ');
}
