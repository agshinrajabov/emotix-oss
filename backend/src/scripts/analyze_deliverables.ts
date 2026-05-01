
import 'reflect-metadata';
import { AppDataSource, initializeDatabase } from '../config/database';
import { Deliverable } from '../models/Deliverable';
// Task imported via Deliverable relation

interface DeliverableAnalysis {
  taskTitle: string;
  taskDescription: string;
  deliverableType: string;
  deliverableTitle: string;
  qualityScore: number | null;
  match: 'GOOD' | 'MISMATCH' | 'UNCLEAR';
  issue?: string;
  createdAt: Date;
}

// Keywords that suggest what type of deliverable should be produced
const TASK_TYPE_KEYWORDS: Record<string, string[]> = {
  'user_interview': ['interview', 'user interview', 'talk to users', 'user research', 'qualitative research'],
  'survey': ['survey', 'questionnaire', 'poll', 'feedback form'],
  'wireframe': ['wireframe', 'layout', 'mockup', 'sketch', 'lo-fi', 'low fidelity'],
  'ui_design': ['ui design', 'high fidelity', 'hi-fi', 'visual design', 'ui/ux'],
  'persona': ['persona', 'user persona', 'customer profile', 'user profile'],
  'user_journey': ['user journey', 'journey map', 'customer journey', 'user flow'],
  'competitive_analysis': ['competitive', 'competitor', 'market analysis', 'benchmark'],
  'information_architecture': ['information architecture', 'ia', 'sitemap', 'site structure', 'taxonomy'],
  'usability_test': ['usability test', 'user testing', 'ux test'],
  'heuristic_evaluation': ['heuristic', 'ux audit', 'usability audit'],
};

function inferExpectedType(taskTitle: string, taskDescription: string): string | null {
  const combined = `${taskTitle} ${taskDescription}`.toLowerCase();
  
  for (const [type, keywords] of Object.entries(TASK_TYPE_KEYWORDS)) {
    for (const keyword of keywords) {
      if (combined.includes(keyword)) {
        return type;
      }
    }
  }
  return null;
}

function checkMatch(expectedType: string | null, actualType: string): 'GOOD' | 'MISMATCH' | 'UNCLEAR' {
  if (!expectedType) return 'UNCLEAR';
  
  const normalizedActual = actualType.toLowerCase().replace(/[_-]/g, '');
  const normalizedExpected = expectedType.toLowerCase().replace(/[_-]/g, '');
  
  // Direct match
  if (normalizedActual.includes(normalizedExpected) || normalizedExpected.includes(normalizedActual)) {
    return 'GOOD';
  }
  
  // Some types are compatible
  const compatibleTypes: Record<string, string[]> = {
    'wireframe': ['ui_design', 'wireframe_design'],
    'ui_design': ['wireframe', 'design'],
    'user_interview': ['interview', 'research_report'],
    'persona': ['user_persona'],
  };
  
  if (compatibleTypes[normalizedExpected]?.some(t => normalizedActual.includes(t.replace(/[_-]/g, '')))) {
    return 'GOOD';
  }
  
  return 'MISMATCH';
}

async function analyzeDeliverables() {
  try {
    await initializeDatabase();
    console.log("✅ DB Connected\n");

    const deliverableRepo = AppDataSource.getRepository(Deliverable);
    
    // Get last 40 deliverables with their tasks
    const deliverables = await deliverableRepo.find({
      relations: ['task'],
      order: { createdAt: 'DESC' },
      take: 40,
    });

    console.log(`📊 Analyzing ${deliverables.length} deliverables...\n`);
    console.log('='.repeat(100));

    const results: DeliverableAnalysis[] = [];
    let mismatchCount = 0;
    let goodCount = 0;
    let unclearCount = 0;

    for (const d of deliverables) {
      const taskTitle = d.task?.title || 'Unknown Task';
      const taskDescription = d.task?.description || '';
      const expectedType = inferExpectedType(taskTitle, taskDescription);
      const match = checkMatch(expectedType, d.type);

      const analysis: DeliverableAnalysis = {
        taskTitle,
        taskDescription: taskDescription.substring(0, 100),
        deliverableType: d.type,
        deliverableTitle: d.title || 'Untitled',
        qualityScore: d.qualityScore,
        match,
        createdAt: d.createdAt,
      };

      if (match === 'MISMATCH') {
        analysis.issue = `Expected: ${expectedType}, Got: ${d.type}`;
        mismatchCount++;
      } else if (match === 'GOOD') {
        goodCount++;
      } else {
        unclearCount++;
      }

      results.push(analysis);

      // Print each result
      const icon = match === 'GOOD' ? '✅' : match === 'MISMATCH' ? '❌' : '⚠️';
      console.log(`${icon} Task: "${taskTitle.substring(0, 50)}..."`);
      console.log(`   Deliverable Type: ${d.type} | Quality: ${d.qualityScore ?? 'N/A'}%`);
      if (analysis.issue) {
        console.log(`   🔴 ISSUE: ${analysis.issue}`);
      }
      console.log('-'.repeat(100));
    }

    // Summary
    console.log('\n' + '='.repeat(100));
    console.log('📈 SUMMARY');
    console.log('='.repeat(100));
    console.log(`Total Analyzed: ${deliverables.length}`);
    console.log(`✅ Good Matches: ${goodCount} (${(goodCount/deliverables.length*100).toFixed(1)}%)`);
    console.log(`❌ Mismatches: ${mismatchCount} (${(mismatchCount/deliverables.length*100).toFixed(1)}%)`);
    console.log(`⚠️ Unclear: ${unclearCount} (${(unclearCount/deliverables.length*100).toFixed(1)}%)`);

    // Type distribution
    const typeDistribution: Record<string, number> = {};
    for (const d of deliverables) {
      typeDistribution[d.type] = (typeDistribution[d.type] || 0) + 1;
    }
    
    console.log('\n📊 Deliverable Type Distribution:');
    for (const [type, count] of Object.entries(typeDistribution).sort((a, b) => b[1] - a[1])) {
      console.log(`   ${type}: ${count} (${(count/deliverables.length*100).toFixed(1)}%)`);
    }

    // Find patterns in mismatches
    const mismatchTasks = results.filter(r => r.match === 'MISMATCH');
    if (mismatchTasks.length > 0) {
      console.log('\n🔴 MISMATCH PATTERNS:');
      const patterns: Record<string, number> = {};
      for (const m of mismatchTasks) {
        const key = `"${m.taskTitle.substring(0, 30)}..." → ${m.deliverableType}`;
        patterns[key] = (patterns[key] || 0) + 1;
      }
      for (const [pattern, count] of Object.entries(patterns)) {
        console.log(`   ${pattern} (${count}x)`);
      }
    }

    process.exit(0);
  } catch (e) {
    console.error("❌ Error:", e);
    process.exit(1);
  }
}

analyzeDeliverables();
