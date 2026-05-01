export interface StageInfo {
  label: string;
  icon: string;
  group: StageGroup;
  estimatedProgress: number;
  friendlyTip?: string;
}

export type StageGroup = 'setup' | 'research' | 'analysis' | 'creation' | 'delivery';

export interface StageGroupInfo {
  key: StageGroup;
  label: string;
  icon: string;
  range: [number, number];
}

export const STAGE_GROUPS: StageGroupInfo[] = [
  { key: 'setup',    label: 'Setup',    icon: 'Settings',  range: [0, 10] },
  { key: 'research', label: 'Research', icon: 'Search',    range: [10, 40] },
  { key: 'analysis', label: 'Analysis', icon: 'Brain',     range: [40, 65] },
  { key: 'creation', label: 'Creation', icon: 'Palette',   range: [65, 85] },
  { key: 'delivery', label: 'Delivery', icon: 'Package',   range: [85, 100] },
];

const STAGE_MAP: Record<string, StageInfo> = {
  // Setup (0-10%)
  initialization: {
    label: 'Getting ready...',
    icon: 'Settings',
    group: 'setup',
    estimatedProgress: 5,
    friendlyTip: 'Setting up your workspace',
  },
  starting: {
    label: 'Starting up...',
    icon: 'Zap',
    group: 'setup',
    estimatedProgress: 3,
  },

  // Research (10-40%)
  tool_execution: {
    label: 'Researching the market...',
    icon: 'Search',
    group: 'research',
    estimatedProgress: 20,
    friendlyTip: 'This usually takes about 30 seconds',
  },
  analyzing_competitors: {
    label: 'Studying competitors...',
    icon: 'Building2',
    group: 'research',
    estimatedProgress: 25,
  },
  research_competitors: {
    label: 'Researching competitors...',
    icon: 'Search',
    group: 'research',
    estimatedProgress: 15,
  },
  analyze_competitor: {
    label: 'Analyzing a competitor...',
    icon: 'BarChart3',
    group: 'research',
    estimatedProgress: 30,
  },
  web_search: {
    label: 'Searching the web...',
    icon: 'Globe',
    group: 'research',
    estimatedProgress: 18,
  },

  // Analysis (40-65%)
  generating_insights: {
    label: 'Connecting the dots...',
    icon: 'Brain',
    group: 'analysis',
    estimatedProgress: 45,
    friendlyTip: 'Finding patterns in the data',
  },
  analysis_complete: {
    label: 'Analysis complete!',
    icon: 'CheckCircle2',
    group: 'analysis',
    estimatedProgress: 60,
  },
  generating_persona: {
    label: 'Building user profiles...',
    icon: 'Users',
    group: 'analysis',
    estimatedProgress: 50,
  },
  processing: {
    label: 'Processing results...',
    icon: 'Brain',
    group: 'analysis',
    estimatedProgress: 55,
  },

  // Creation (65-85%)
  generating_user_flow: {
    label: 'Designing user flows...',
    icon: 'GitBranch',
    group: 'creation',
    estimatedProgress: 70,
  },
  generating_journey_map: {
    label: 'Mapping the user journey...',
    icon: 'Map',
    group: 'creation',
    estimatedProgress: 72,
  },
  generating_wireframe: {
    label: 'Sketching wireframes...',
    icon: 'Layout',
    group: 'creation',
    estimatedProgress: 75,
  },
  generating_flowchart: {
    label: 'Creating flowcharts...',
    icon: 'GitBranch',
    group: 'creation',
    estimatedProgress: 73,
  },
  generating_pitch_deck: {
    label: 'Crafting pitch deck...',
    icon: 'Presentation',
    group: 'creation',
    estimatedProgress: 78,
    friendlyTip: 'Almost there — putting it all together',
  },
  generating: {
    label: 'Crafting deliverables...',
    icon: 'Palette',
    group: 'creation',
    estimatedProgress: 68,
  },

  // Delivery (85-100%)
  creating_report: {
    label: 'Polishing the report...',
    icon: 'FileText',
    group: 'delivery',
    estimatedProgress: 88,
  },
  generating_html: {
    label: 'Generating visuals...',
    icon: 'Code',
    group: 'delivery',
    estimatedProgress: 90,
  },
  report_created: {
    label: 'Report ready!',
    icon: 'CheckCircle2',
    group: 'delivery',
    estimatedProgress: 95,
  },
  completed: {
    label: 'All done!',
    icon: 'CheckCircle2',
    group: 'delivery',
    estimatedProgress: 100,
  },
};

const DEFAULT_STAGE: StageInfo = {
  label: 'Working on it...',
  icon: 'Loader2',
  group: 'research',
  estimatedProgress: 20,
};

export function getStageInfo(stage: string | undefined): StageInfo {
  if (!stage) return DEFAULT_STAGE;
  return STAGE_MAP[stage] || { ...DEFAULT_STAGE, label: formatStageName(stage) };
}

export function getStageGroupIndex(group: StageGroup): number {
  return STAGE_GROUPS.findIndex(g => g.key === group);
}

function formatStageName(stage: string): string {
  return stage
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())
    .replace(/^(.+)$/, '$1...');
}
