/**
 * Professional UX Toolkit - Type Definitions
 *
 * This defines the data structures for our professional UX tools.
 * AI agents will generate data in these formats, and our templates
 * will render them into professional SVG/HTML visualizations.
 */

// ==========================================
// CUSTOMER JOURNEY MAP
// ==========================================

export interface CustomerJourneyMapData {
  title: string;
  persona: {
    name: string;
    age?: number;
    occupation?: string;
    goals?: string[];
  };
  stages: Array<{
    name: string;
    description: string;
    touchpoints: string[];
    emotions: 'very_negative' | 'negative' | 'neutral' | 'positive' | 'very_positive';
    emotionScore: number; // -2 to +2 for emotion curve
    painPoints: string[];
    opportunities: string[];
    actions: string[];
    thoughts: string[];
    quote?: string;
  }>;
}

// ==========================================
// USER FLOW
// ==========================================

export interface UserFlowData {
  title: string;
  description: string;
  nodes: Array<{
    id: string;
    type: 'start' | 'end' | 'action' | 'decision' | 'screen' | 'system';
    label: string;
    description?: string;
    emotion?: string;
    duration?: string;
    frictionScore?: number;
    cognitiveLoad?: 'low' | 'medium' | 'high';
    uxTip?: string;
  }>;
  edges: Array<{
    from: string;
    to: string;
    label?: string;
    condition?: string;
  }>;
}

// ==========================================
// INFORMATION ARCHITECTURE
// ==========================================

export interface InformationArchitectureData {
  title: string;
  rootNode: {
    label: string;
    children: IANode[];
  };
}

export interface IANode {
  label: string;
  description?: string;
  children?: IANode[];
  metadata?: {
    pageCount?: number;
    priority?: 'high' | 'medium' | 'low';
  };
}

// ==========================================
// MIND MAP
// ==========================================

export interface MindMapData {
  title: string;
  centralIdea: string;
  branches: Array<{
    label: string;
    color?: string;
    children?: Array<{
      label: string;
      notes?: string;
    }>;
  }>;
}

// ==========================================
// ENTITY-RELATIONSHIP DIAGRAM (ERD)
// ==========================================

export interface ERDColumn {
  name: string;
  type: string; // varchar, int, boolean, timestamp, etc.
  isPrimaryKey?: boolean;
  isForeignKey?: boolean;
  references?: string; // e.g., "users.id"
  nullable?: boolean;
}

export interface ERDTable {
  name: string;
  columns: ERDColumn[];
}

export interface ERDRelationship {
  from: string; // table.column
  to: string;   // table.column
  type: '1:1' | '1:N' | 'N:1' | 'N:N';
  label?: string;
}

export interface ERDData {
  title: string;
  description?: string;
  tables: ERDTable[];
  relationships?: ERDRelationship[];
}


// ==========================================
// EMPATHY MAP
// ==========================================

export interface EmpathyMapData {
  persona: {
    name: string;
    description: string;
  };
  thinks: string[];
  feels: string[];
  says: string[];
  does: string[];
  pains: string[];
  gains: string[];
}

// ==========================================
// CHARTS & GRAPHS
// ==========================================

export interface ChartData {
  title: string;
  type: 'bar' | 'line' | 'pie' | 'scatter' | 'heatmap' | 'gantt';
  data: Array<{
    label: string;
    value: number;
    category?: string;
    color?: string;
  }>;
  xAxisLabel?: string;
  yAxisLabel?: string;
  showLegend?: boolean;
  showGrid?: boolean;
  findings?: string[];
}

// ==========================================
// SERVICE BLUEPRINT
// ==========================================

export interface ServiceBlueprintData {
  title: string;
  customerActions: Array<{
    step: string;
    description: string;
  }>;
  frontstageActions: Array<{
    step: string;
    description: string;
    actor: string;
  }>;
  backstageActions: Array<{
    step: string;
    description: string;
    department: string;
  }>;
  supportProcesses: Array<{
    step: string;
    description: string;
    system: string;
  }>;
}

// ==========================================
// STORYBOARD
// ==========================================

export interface StoryboardData {
  title: string;
  scenario: string;
  frames: Array<{
    frameNumber: number;
    scene: string;
    character: string;
    action: string;
    emotion: string;
    dialogue?: string;
    notes?: string;
  }>;
}

// ==========================================
// WIREFRAME
// ==========================================

export interface WireframeData {
  title: string;
  screenType: 'mobile' | 'tablet' | 'desktop';
  components: Array<{
    type: 'header' | 'button' | 'input' | 'text' | 'image' | 'card' | 'list' | 'navigation';
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
    properties?: Record<string, any>;
  }>;
  annotations?: Array<{
    x: number;
    y: number;
    note: string;
  }>;
}

// ==========================================
// COMPREHENSIVE REPORT
// ==========================================

export interface ComprehensiveReport {
  title: string;
  executiveSummary: {
    overview: string;
    keyMetrics: Array<{
      label: string;
      value: string | number;
    }>;
  };
  methodology: {
    approach: string;
    techniques: string[];
    participants?: {
      count: number;
      demographics?: string;
    };
    duration?: string;
  };
  findings: Array<{
    title: string;
    description: string;
    visualization?: {
      type: string;
      data: any;
    };
    evidence: string[];
  }>;
  visualizations: Array<{
    type: string;
    title: string;
    data: any;
  }>;
  insights: {
    painPoints: Array<{
      title: string;
      description: string;
      severity: 'critical' | 'high' | 'medium' | 'low';
      affectedUsers: string;
    }>;
    opportunities: Array<{
      title: string;
      description: string;
      impact: 'high' | 'medium' | 'low';
    }>;
    quotes: Array<{
      quote: string;
      source: string;
      context: string;
    }>;
  };
  recommendations: Array<{
    title: string;
    description: string;
    priority: 'critical' | 'high' | 'medium' | 'low';
    impact: string;
    effort: 'high' | 'medium' | 'low';
    implementation: string[];
  }>;
  appendix?: {
    rawData?: any;
    additionalCharts?: any[];
    notes?: string[];
  };
}
