import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { ContextBuilder, type CompetitorAnalysisToolContext } from '../services/ContextBuilder';

/**
 * Get tracking context for cost tracking
 */
function getTrackingContext(): { workspaceId?: string; agentId?: string; taskId?: string } {
  try {
    const { AgentOrchestrator } = require('../services/AgentOrchestrator');
    for (const [agentId, task] of AgentOrchestrator.currentTaskContext.entries()) {
      if (task && task.project?.workspace?.id) {
        return {
          workspaceId: task.project.workspace.id,
          agentId: AgentOrchestrator.currentAgentContext.get(task.id) || agentId,
          taskId: task.id,
        };
      }
    }
    return {};
  } catch (error) {
    logger.warn('⚠️ Could not get tracking context for tool', { error: error instanceof Error ? error.message : 'Unknown' });
    return {};
  }
}

/**
 * 🎯 Competitor Comparison Matrix Tool
 */

export interface ComparisonMatrixArgs {
  topic?: string; // 🤖 AI Generation mode
  
  ourProduct?: {
    name: string;
    description: string;
    features: string[];
    pricing?: string;
    strengths?: string[];
    weaknesses?: string[];
  };
  competitors?: {
    name: string;
    website?: string;
    features: string[];
    pricing?: string;
    strengths?: string[];
    weaknesses?: string[];
  }[];
  focusAreas?: ('features' | 'pricing' | 'strengths' | 'weaknesses' | 'all')[];

  /** Injected from Agent Context Bundle — real competitor data from prior research */
  _knownCompetitors?: Array<{
    name: string;
    description: string;
    strengths: string[];
    weaknesses: string[];
    pricing: string;
  }>;
  /** Matrix focus: 'features' (PM default), 'positioning' (CS mode) */
  _matrixFocus?: 'features' | 'positioning' | 'content';

  // 🎯 Workflow Context (injected by ToolExecutionService)
  _workflowContext?: {
    taskId?: string;
    taskTitle?: string;
    taskDescription?: string;
    projectId?: string;
    projectName?: string;
    workspaceId?: string;
    workspaceName?: string;
    agentRole?: string;
  };
}

interface ComparisonCell {
  label: string;
  value: string | boolean;
  color: 'green' | 'yellow' | 'red' | 'gray';
  tooltip?: string;
}

interface ComparisonRow {
  feature: string;
  ourProduct: ComparisonCell;
  competitors: { [key: string]: ComparisonCell };
}

/**
 * Execute Competitor Comparison Matrix generation
 */
export async function executeComparisonMatrix(args: ComparisonMatrixArgs): Promise<string | { html: string; data: Record<string, any> }> {
  try {
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;
    
    let ourProduct = args.ourProduct;
    let competitors = args.competitors;
    
    // Dynamic topic: args → taskTitle → projectName
    const topic = args.topic || ctx?.taskTitle || ctx?.projectName;
    
    // 🔧 CONTEXT ENRICHMENT: Load project context for product-aware comparison
    let matrixContext: CompetitorAnalysisToolContext | null = null;
    if (ctx?.taskId) {
      try {
        const { Task } = require('../models/Task');
        const { AppDataSource } = require('../config/database');
        const taskRepo = AppDataSource.getRepository(Task);
        const task = await taskRepo.findOne({
          where: { id: ctx.taskId },
          relations: ['project'],
        });
        if (task?.project) {
          matrixContext = ContextBuilder.forTool('create_comparison_matrix', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });
          logger.info('🔧 Loaded project context for comparison matrix', {
            projectName: matrixContext?.projectName,
            hasGoals: !!matrixContext?.goals?.primary,
            hasCompetitors: (matrixContext?.competitors?.competitors?.length || 0) > 0,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for comparison matrix', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    // 🤖 AI GENERATION MODE — skip if we have injected known competitors
    if (topic && (!ourProduct || !competitors || competitors.length === 0) && !(args._knownCompetitors && args._knownCompetitors.length > 0)) {
      logger.info('🤖 AI Generation Mode: Generating competitor comparison data from topic', { topic });
      const aiResult = await generateComparisonDataWithAI(topic, matrixContext);

      ourProduct = aiResult.ourProduct;
      competitors = aiResult.competitors;
    }

    // 🛡️ Contextual fallback defaults if still missing
    if (!ourProduct) {
      ourProduct = {
        name: matrixContext?.projectName || 'Our Product',
        description: matrixContext?.goals?.primary || 'AI-powered platform',
        features: ['AI Integration', 'Real-time Analytics', 'Team Collaboration'],
      };
    }

    if (!competitors || competitors.length === 0) {
      // Priority 1: Use injected known competitors from Agent Context Bundle
      if (args._knownCompetitors && args._knownCompetitors.length > 0) {
        competitors = args._knownCompetitors.slice(0, 5).map(kc => ({
          name: kc.name,
          features: [...kc.strengths.slice(0, 3), ...(kc.weaknesses.length > 0 ? [`Limited: ${kc.weaknesses[0]}`] : [])],
          pricing: kc.pricing,
          strengths: kc.strengths,
          weaknesses: kc.weaknesses,
        }));
        logger.info('✅ Using real competitors from Agent Context Bundle', {
          count: competitors.length,
          names: competitors.map(c => c.name),
        });
      }
      // Priority 2: Use known competitors from project context
      else {
        const knownCompetitors = matrixContext?.competitors?.competitors;
        if (knownCompetitors && knownCompetitors.length >= 2) {
          competitors = knownCompetitors.slice(0, 3).map(name => ({
            name,
            features: ['Core Features'],
          }));
        } else {
          // Priority 3: Return structured error instead of fabricated data
          logger.warn('⚠️ No competitor data available for comparison matrix');
          return {
            html: '',
            data: {
              title: 'Feature Comparison',
              ourProduct: { name: matrixContext?.projectName || ourProduct?.name || 'Our Product' },
              competitors: [],
              features: [],
              insights: {
                advantages: [],
                gaps: ['No competitor data available — run competitor research first'],
                recommendations: [],
              },
            },
          };
        }
      }
    }
    
    const safeArgs: ComparisonMatrixArgs = {
      ...args,
      ourProduct,
      competitors,
      focusAreas: args.focusAreas || ['all'],
    };
    
    logger.info('🎯 Starting Competitor Comparison Matrix generation', {
      ourProduct: ourProduct.name,
      competitorCount: competitors.length,
      focusAreas: safeArgs.focusAreas,
    });

    // Step 1: Extract all unique features across all products
    const allFeatures = extractAllFeatures(safeArgs);

    // Step 2: Build comparison matrix
    const matrix = await buildComparisonMatrix(safeArgs, allFeatures);

    // Step 3: Generate insights using AI
    const insights = await generateMatrixInsights(safeArgs, matrix);

    // Step 4: Render as HTML
    const html = renderMatrixHTML(safeArgs, matrix, insights);

    logger.info('✅ Competitor Comparison Matrix completed', {
      totalFeatures: allFeatures.length,
      totalComparisons: allFeatures.length * (competitors.length + 1),
    });

    // Return dual-format: HTML + structured data for chat pipeline
    return {
      html,
      data: {
        ourProduct: ourProduct,
        competitors: competitors,
        features: allFeatures.map(featureName => {
          const row = matrix.find(r => r.feature === featureName);
          const ratings: Record<string, string> = {};
          if (row) {
            ratings[ourProduct!.name] = row.ourProduct.label;
            Object.entries(row.competitors).forEach(([name, cell]) => {
              ratings[name] = cell.label;
            });
          }
          return { name: featureName, ratings };
        }),
        insights: {
          advantages: insights.uniqueAdvantages,
          gaps: insights.competitiveGaps,
          recommendations: insights.recommendations,
        },
      },
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('❌ Comparison matrix generation failed', {
      error: errorMessage,
    });
    throw error instanceof Error ? error : new Error(errorMessage);
  }
}

/**
 * 🤖 Generate Comparison Data with AI
 */
async function generateComparisonDataWithAI(topic: string, projectContext?: CompetitorAnalysisToolContext | null): Promise<{
  ourProduct: ComparisonMatrixArgs['ourProduct'];
  competitors: ComparisonMatrixArgs['competitors'];
}> {
  const trackingContext = getTrackingContext();

  // 🔧 Build context-aware product info for the prompt
  let productGuidance = '';
  if (projectContext) {
    const parts: string[] = [];
    if (projectContext.projectName) parts.push(`Our product name: ${projectContext.projectName}`);
    if (projectContext.goals?.primary) parts.push(`Our primary goal: ${projectContext.goals.primary}`);
    if (projectContext.targetAudience?.demographics) parts.push(`Our target audience: ${projectContext.targetAudience.demographics}`);
    if (projectContext.competitors?.differentiators) parts.push(`Our key differentiator: ${projectContext.competitors.differentiators}`);
    if (projectContext.competitors?.competitors?.length) parts.push(`Known competitors: ${projectContext.competitors.competitors.join(', ')}`);
    if (parts.length > 0) {
      productGuidance = `\n\nPROJECT CONTEXT (use this for "ourProduct" data):\n${parts.join('\n')}`;
    }
  }

  const response = await UnifiedAIService.complete({
    taskTitle: `Generate Competitor Comparison Data`,
    taskDescription: `Create comparison data for: ${topic}`,
    workspaceId: trackingContext.workspaceId,
    agentId: trackingContext.agentId,
    taskId: trackingContext.taskId,
    systemPrompt: `You are a Competitive Intelligence Analyst.

TASK: Generate realistic competitor comparison data based on the topic.
${projectContext?.projectName ? `Use "${projectContext.projectName}" as our product name instead of generic placeholders.` : ''}
${projectContext?.competitors?.competitors?.length ? `Include these known competitors: ${projectContext.competitors.competitors.join(', ')}` : ''}

OUTPUT FORMAT (JSON):
{
  "ourProduct": {
    "name": "Product Name",
    "description": "Product description",
    "features": ["Feature 1", "Feature 2", "Feature 3", "Feature 4", "Feature 5"],
    "pricing": "$X/month",
    "strengths": ["Strength 1", "Strength 2"],
    "weaknesses": ["Weakness 1"]
  },
  "competitors": [
    {
      "name": "Real Competitor Name",
      "website": "https://example.com",
      "features": ["Feature 1", "Feature 2", "Feature 3"],
      "pricing": "$X/month",
      "strengths": ["Strength 1", "Strength 2"],
      "weaknesses": ["Weakness 1", "Weakness 2"]
    }
  ]
}

RULES:
- Use REAL competitor names when possible
- 5-8 features per product
- Include realistic pricing
- Be specific with strengths/weaknesses`,
    userPrompt: `Topic: ${topic}${productGuidance}\n\nGenerate competitor comparison data with our product and 3-4 real competitors.`,
    priority: 'quality',
    temperature: 0.7,
    jsonMode: true,
  });

  try {
    const result = JSONRepair.repairAndParse(response.content || '{}');
    return result.data as any;
  } catch (error) {
    logger.error('❌ Failed to parse comparison data AI response', { error });
    return {
      ourProduct: {
        name: projectContext?.projectName || 'Our Product',
        description: topic,
        features: ['AI Integration', 'Analytics', 'Collaboration'],
      },
      competitors: [],
    };
  }
}

/**
 * Extract all unique features across all products
 */
function extractAllFeatures(args: ComparisonMatrixArgs): string[] {
  const features = new Set<string>();

  // Add our product's features
  args.ourProduct?.features?.forEach(f => features.add(f));

  // Add competitors' features
  args.competitors?.forEach(comp => {
    comp.features?.forEach(f => features.add(f));
  });

  return Array.from(features).sort();
}

/**
 * Build comparison matrix by checking feature availability
 */
async function buildComparisonMatrix(
  args: ComparisonMatrixArgs,
  allFeatures: string[]
): Promise<ComparisonRow[]> {
  const matrix: ComparisonRow[] = [];

  for (const feature of allFeatures) {
    const row: ComparisonRow = {
      feature,
      ourProduct: evaluateFeature(feature, args.ourProduct?.features || [], 'ourProduct'),
      competitors: {},
    };

    // Evaluate each competitor
    (args.competitors || []).forEach(comp => {
      row.competitors[comp.name] = evaluateFeature(feature, comp.features || [], comp.name);
    });

    matrix.push(row);
  }

  return matrix;
}

/**
 * Evaluate if a product has a feature
 */
function evaluateFeature(
  targetFeature: string,
  productFeatures: string[],
  productName: string
): ComparisonCell {
  // "Our Product" (unbuilt product idea) — always rate as "planned"
  if (productName === 'ourProduct') {
    return {
      label: '◌',
      value: 'planned',
      color: 'gray' as any,
      tooltip: `Planned feature — not yet implemented`,
    };
  }

  // Exact match
  if (productFeatures.includes(targetFeature)) {
    return {
      label: '✅',
      value: true,
      color: 'green',
      tooltip: `${productName} has ${targetFeature}`,
    };
  }

  // Partial match (fuzzy)
  const fuzzyMatch = productFeatures.find(f =>
    f.toLowerCase().includes(targetFeature.toLowerCase()) ||
    targetFeature.toLowerCase().includes(f.toLowerCase())
  );

  if (fuzzyMatch) {
    return {
      label: '🟡',
      value: true,
      color: 'yellow',
      tooltip: `${productName} has similar feature: ${fuzzyMatch}`,
    };
  }

  // No match
  return {
    label: '❌',
    value: false,
    color: 'red',
    tooltip: `${productName} does not have ${targetFeature}`,
  };
}

/**
 * Generate strategic insights using AI
 */
async function generateMatrixInsights(
  args: ComparisonMatrixArgs,
  matrix: ComparisonRow[]
): Promise<{
  uniqueAdvantages: string[];
  competitiveGaps: string[];
  recommendations: string[];
}> {
  const trackingContext = getTrackingContext();
  
  const prompt = `Analyze this competitor comparison matrix and provide strategic insights:

**Our Product: ${args.ourProduct?.name || 'Our Product'}**
${args.ourProduct?.description || ''}

**Competitors:** ${(args.competitors || []).map(c => c.name).join(', ')}

**Comparison Matrix:**
${JSON.stringify(matrix, null, 2)}

Based on this comparison, identify:

1. **uniqueAdvantages**: Features/strengths we have that competitors don't (3-5 items)
2. **competitiveGaps**: Features competitors have that we're missing (3-5 items)
3. **recommendations**: Strategic recommendations to strengthen our position (3-5 items)

Output as JSON with these exact fields.`;

  const aiResp = await UnifiedAIService.complete({
    taskTitle: 'Generate comparison matrix insights',
    taskDescription: `Analyze competitive positioning for ${args.ourProduct?.name || 'Our Product'}`,
    workspaceId: trackingContext.workspaceId || undefined,
    agentId: trackingContext.agentId || undefined,
    taskId: trackingContext.taskId || undefined,
    systemPrompt: 'You are a competitive strategy analyst. Provide actionable insights based on feature comparisons.',
    userPrompt: prompt,
    priority: 'cost',
    temperature: 0.6,
    jsonMode: true,
  });

  try {
    const repairResult = JSONRepair.repairAndParse(aiResp.content || '{}');
    if (!repairResult.success) {
      throw new Error(`JSON repair failed: ${repairResult.strategies.join(', ')}`);
    }
    const parsed = repairResult.data as any;

    // 🛡️ Check alternative field names for robustness
    const uniqueAdvantages = parsed.uniqueAdvantages || parsed.unique_advantages || parsed.advantages || [];
    const competitiveGaps = parsed.competitiveGaps || parsed.competitive_gaps || parsed.gaps || parsed.weaknesses || [];
    const recommendations = parsed.recommendations || parsed.strategic_recommendations || parsed.actions || [];

    return {
      uniqueAdvantages: Array.isArray(uniqueAdvantages) ? uniqueAdvantages : [],
      competitiveGaps: Array.isArray(competitiveGaps) ? competitiveGaps : [],
      recommendations: Array.isArray(recommendations) ? recommendations : [],
    };
  } catch (error) {
    logger.warn('Failed to parse insights after JSONRepair, using defaults', { error });
    return {
      uniqueAdvantages: [],
      competitiveGaps: [],
      recommendations: [],
    };
  }
}

/**
 * Render comparison matrix as beautiful HTML
 */
function renderMatrixHTML(
  args: ComparisonMatrixArgs,
  matrix: ComparisonRow[],
  insights: {
    uniqueAdvantages: string[];
    competitiveGaps: string[];
    recommendations: string[];
  }
): string {
  const competitorNames = (args.competitors || []).map(c => c.name);

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      padding: 0;
      background-color: #f8f9fa;
      color: #0f1013;
    }
    
    .container {
      max-width: 1400px;
      margin: 0 auto;
      background: white;
      border-radius: 12px;
      padding: 40px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }
    
    h1 {
      font-size: 32px;
      font-weight: 700;
      margin-bottom: 8px;
      color: #0f1013;
    }
    
    .subtitle {
      font-size: 16px;
      color: #636466;
      margin-bottom: 32px;
    }
    
    .matrix-table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      margin: 32px 0;
      border: 1px solid #e7e7e9;
      border-radius: 8px;
      overflow: hidden;
    }
    
    .matrix-table thead {
      background: linear-gradient(135deg, #6172f3 0%, #4f5bd5 100%);
      color: white;
    }
    
    .matrix-table th {
      padding: 16px 12px;
      text-align: left;
      font-weight: 600;
      font-size: 14px;
      border-right: 1px solid rgba(255,255,255,0.2);
    }
    
    .matrix-table th:last-child {
      border-right: none;
    }
    
    .matrix-table th.our-product {
      background: linear-gradient(135deg, #10b981 0%, #059669 100%);
    }
    
    .matrix-table td {
      padding: 12px;
      border-bottom: 1px solid #e7e7e9;
      border-right: 1px solid #e7e7e9;
      text-align: center;
      font-size: 20px;
      transition: background-color 0.2s;
    }
    
    .matrix-table td:first-child {
      text-align: left;
      font-weight: 500;
      font-size: 14px;
      background-color: #f8f9fa;
    }
    
    .matrix-table td:last-child {
      border-right: none;
    }
    
    .matrix-table tr:last-child td {
      border-bottom: none;
    }
    
    .matrix-table tr:hover td {
      background-color: #f8f9fa;
    }
    
    .matrix-table tr:hover td:first-child {
      background-color: #e7e7e9;
    }
    
    .cell-green { background-color: #d1fae5; }
    .cell-yellow { background-color: #fef3c7; }
    .cell-red { background-color: #fee2e2; }
    .cell-gray { background-color: #f3f4f6; }
    
    .insights-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
      gap: 24px;
      margin: 32px 0;
    }
    
    .insight-card {
      background: white;
      border: 1px solid #e7e7e9;
      border-radius: 12px;
      padding: 24px;
    }
    
    .insight-card h3 {
      font-size: 18px;
      font-weight: 600;
      margin-bottom: 16px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    
    .insight-card ul {
      list-style: none;
      padding: 0;
    }
    
    .insight-card li {
      padding: 8px 0;
      padding-left: 24px;
      position: relative;
      line-height: 1.6;
      color: #636466;
    }
    
    .insight-card li:before {
      content: "→";
      position: absolute;
      left: 0;
      font-weight: 700;
      color: #6172f3;
    }
    
    .advantage-card { border-left: 4px solid #10b981; }
    .gap-card { border-left: 4px solid #ef4444; }
    .recommendation-card { border-left: 4px solid #6172f3; }
    
    .legend {
      display: flex;
      gap: 24px;
      margin: 24px 0;
      padding: 16px;
      background-color: #f8f9fa;
      border-radius: 8px;
    }
    
    .legend-item {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      color: #636466;
    }
    
    .legend-icon {
      font-size: 20px;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>🎯 Competitor Comparison Matrix</h1>
    <p class="subtitle">Feature-by-feature comparison: <strong>${args.ourProduct?.name || 'Our Product'}</strong> vs Competitors</p>
    
    <div class="legend">
      <div class="legend-item">
        <span class="legend-icon">✅</span>
        <span>Has feature (full support)</span>
      </div>
      <div class="legend-item">
        <span class="legend-icon">🟡</span>
        <span>Partial support</span>
      </div>
      <div class="legend-item">
        <span class="legend-icon">❌</span>
        <span>Missing feature</span>
      </div>
    </div>
    
    <table class="matrix-table">
      <thead>
        <tr>
          <th>Feature</th>
          <th class="our-product">${args.ourProduct?.name || 'Our Product'} (Us)</th>
          ${competitorNames.map(name => `<th>${name}</th>`).join('')}
        </tr>
      </thead>
      <tbody>
        ${matrix.map(row => `
          <tr>
            <td>${row.feature}</td>
            <td class="cell-${row.ourProduct.color}" title="${row.ourProduct.tooltip}">${row.ourProduct.label}</td>
            ${competitorNames.map(name => {
              const cell = row.competitors[name];
              return `<td class="cell-${cell.color}" title="${cell.tooltip}">${cell.label}</td>`;
            }).join('')}
          </tr>
        `).join('')}
      </tbody>
    </table>
    
    <h2 style="margin-top: 48px; margin-bottom: 24px; font-size: 24px;">📊 Strategic Insights</h2>
    
    <div class="insights-grid">
      <div class="insight-card advantage-card">
        <h3>💪 Unique Advantages</h3>
        <ul>
          ${insights.uniqueAdvantages.map(adv => `<li>${adv}</li>`).join('')}
        </ul>
      </div>
      
      <div class="insight-card gap-card">
        <h3>⚠️ Competitive Gaps</h3>
        <ul>
          ${insights.competitiveGaps.map(gap => `<li>${gap}</li>`).join('')}
        </ul>
      </div>
      
      <div class="insight-card recommendation-card">
        <h3>🎯 Recommendations</h3>
        <ul>
          ${insights.recommendations.map(rec => `<li>${rec}</li>`).join('')}
        </ul>
      </div>
    </div>
  </div>
</body>
</html>
  `.trim();
}

