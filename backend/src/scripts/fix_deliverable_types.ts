/**
 * Migration Script: Fix Deliverable Types
 * 
 * This script fixes existing deliverables that have wrong types
 * (e.g., professional_document instead of user_interview for interview tasks)
 * 
 * Usage: npx ts-node src/scripts/fix_deliverable_types.ts
 */

import 'reflect-metadata';
import { AppDataSource, initializeDatabase } from '../config/database';
import { Deliverable } from '../models/Deliverable';

// Note: This mapping is kept as reference but inferExpectedType uses pattern matching instead

// Infer expected deliverable type from task title/description
function inferExpectedType(taskTitle: string, taskDescription: string | null): string | null {
  const text = `${taskTitle} ${taskDescription || ''}`.toLowerCase();

  // Order matters - more specific matches first
  const patterns: Array<{ keywords: string[]; type: string }> = [
    // User Research
    { keywords: ['interview', 'user interview', 'customer interview', 'talk to user'], type: 'user_interview' },
    { keywords: ['survey', 'questionnaire', 'poll'], type: 'survey_results' },
    { keywords: ['persona', 'user persona', 'customer persona', 'user profile'], type: 'persona' },
    
    // Journey/Flow
    { keywords: ['journey map', 'user journey', 'customer journey', 'experience map'], type: 'journey_map' },
    { keywords: ['user flow', 'navigation flow', 'screen flow'], type: 'user_flow' },
    { keywords: ['flowchart', 'process flow', 'checkout flow', 'registration flow'], type: 'flowchart' },
    
    // Design
    { keywords: ['wireframe', 'low-fidelity', 'mockup', 'layout'], type: 'wireframe' },
    { keywords: ['ui design', 'high-fidelity', 'visual design', 'polished design'], type: 'ui_design' },
    { keywords: ['information architecture', ' ia ', 'site structure', 'sitemap', 'content hierarchy'], type: 'information_architecture' },
    
    // Data
    { keywords: ['chart', 'data visualization', 'metrics', 'dashboard'], type: 'chart' },
    { keywords: ['database', 'schema', 'erd', 'entity relationship', 'data model'], type: 'erd' },
    { keywords: ['table', 'spreadsheet', 'list', 'comparison table'], type: 'table' },
    
    // Analysis
    { keywords: ['competitor', 'competitive analysis', 'market research'], type: 'competitor_analysis' },
    { keywords: ['swot', 'strengths weaknesses'], type: 'swot_analysis' },
    { keywords: ['heuristic', 'usability evaluation', 'ux audit', 'design audit'], type: 'heuristic_evaluation' },
    
    // Business
    { keywords: ['business model canvas', 'bmc'], type: 'business_model_canvas' },
    { keywords: ['pitch deck', 'investor presentation'], type: 'pitch_deck' },
    { keywords: ['slide deck', 'presentation'], type: 'slide_deck' },
    { keywords: ['landing page'], type: 'landing_page' },
    
    // Misc
    { keywords: ['mind map', 'brainstorm'], type: 'mind_map' },
    { keywords: ['email template'], type: 'email_template' },
  ];

  for (const pattern of patterns) {
    for (const keyword of pattern.keywords) {
      if (text.includes(keyword)) {
        return pattern.type;
      }
    }
  }

  return null; // Cannot determine
}

async function fixDeliverableTypes() {
  await initializeDatabase();

  const deliverableRepo = AppDataSource.getRepository(Deliverable);

  // Get all deliverables with their tasks
  const deliverables = await deliverableRepo.find({
    relations: ['task'],
    order: { createdAt: 'DESC' },
  });

  console.log(`\n📊 Found ${deliverables.length} total deliverables\n`);

  let fixed = 0;
  let skipped = 0;
  let noChange = 0;

  const fixes: Array<{ id: string; title: string; oldType: string; newType: string }> = [];

  for (const deliverable of deliverables) {
    if (!deliverable.task) {
      skipped++;
      continue;
    }

    const expectedType = inferExpectedType(
      deliverable.task.title,
      deliverable.task.description
    );

    if (!expectedType) {
      skipped++;
      continue;
    }

    if (deliverable.type === expectedType) {
      noChange++;
      continue;
    }

    // Found a mismatch - fix it!
    fixes.push({
      id: deliverable.id,
      title: deliverable.task.title.substring(0, 50),
      oldType: deliverable.type,
      newType: expectedType,
    });

    // Update in database
    deliverable.type = expectedType as any;
    await deliverableRepo.save(deliverable);
    fixed++;
  }

  // Print results
  console.log('=' .repeat(80));
  console.log('📋 FIXES APPLIED:\n');
  
  for (const fix of fixes) {
    console.log(`✅ "${fix.title}..."`);
    console.log(`   ${fix.oldType} → ${fix.newType}`);
    console.log('-'.repeat(60));
  }

  console.log('\n' + '='.repeat(80));
  console.log('📈 SUMMARY');
  console.log('='.repeat(80));
  console.log(`Total Deliverables: ${deliverables.length}`);
  console.log(`✅ Fixed: ${fixed}`);
  console.log(`⏭️ No Change Needed: ${noChange}`);
  console.log(`⚠️ Skipped (no task or unclear): ${skipped}`);

  // Close database connection
  await AppDataSource.destroy();
}

// Run
fixDeliverableTypes()
  .then(() => {
    console.log('\n✅ Migration complete!\n');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  });
