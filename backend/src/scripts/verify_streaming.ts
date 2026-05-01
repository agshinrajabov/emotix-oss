/**
 * Verification Script - Test the Streaming Service
 * 
 * Run with: npx ts-node src/scripts/verify_streaming.ts
 */

import { streamingService, GENERATION_STAGES } from '../services/streaming';

async function verify() {
  console.log('🧪 Verifying Streaming Service...\n');

  const taskId = 'test-task-123';
  const events: any[] = [];

  // Create session
  console.log('1️⃣ Creating streaming session');
  const session = streamingService.createSession(taskId);
  console.log(`   Session created for task: ${session.taskId}`);
  console.log(`   Active sessions: ${streamingService.getActiveSessionCount()}`);

  // Subscribe to events
  console.log('\n2️⃣ Subscribing to events');
  streamingService.subscribe(taskId, 'test-listener', (event) => {
    events.push(event);
    console.log(`   📨 Event: ${event.type}`, event.type === 'progress' ? `${event.percent}%` : '');
  });

  // Simulate generation process
  console.log('\n3️⃣ Simulating generation process');
  
  // Progress events
  streamingService.emitProgress(taskId, 10, 'Initializing...', GENERATION_STAGES.INITIALIZING);
  streamingService.emitProgress(taskId, 25, 'Analyzing context...', GENERATION_STAGES.ANALYZING_CONTEXT);
  
  // Section events
  streamingService.emitSectionStart(taskId, 'Summary', 1, 3);
  await new Promise(r => setTimeout(r, 100));
  streamingService.emitSectionComplete(taskId, 'Summary', 100, { preview: '...' });
  
  streamingService.emitProgress(taskId, 50, 'Generating content...', GENERATION_STAGES.GENERATING_CONTENT);
  
  streamingService.emitSectionStart(taskId, 'Insights', 2, 3);
  await new Promise(r => setTimeout(r, 100));
  streamingService.emitSectionComplete(taskId, 'Insights', 150);
  
  streamingService.emitSectionStart(taskId, 'Recommendations', 3, 3);
  await new Promise(r => setTimeout(r, 100));
  streamingService.emitSectionComplete(taskId, 'Recommendations', 200);
  
  streamingService.emitProgress(taskId, 90, 'Validating...', GENERATION_STAGES.VALIDATING);
  
  // Complete
  streamingService.emitComplete(taskId, 'deliverable-abc-123', 85);

  console.log(`\n4️⃣ Event Summary`);
  console.log(`   Total events received: ${events.length}`);
  console.log(`   Event types: ${[...new Set(events.map(e => e.type))].join(', ')}`);
  
  const progressEvents = events.filter(e => e.type === 'progress');
  const sectionEvents = events.filter(e => e.type === 'section_start' || e.type === 'section_complete');
  const completeEvent = events.find(e => e.type === 'complete');
  
  console.log(`   Progress events: ${progressEvents.length}`);
  console.log(`   Section events: ${sectionEvents.length}`);
  console.log(`   Complete event: ${completeEvent ? `Yes (${completeEvent.totalDuration}ms)` : 'No'}`);

  // Verify session was cleaned up
  console.log(`\n5️⃣ Session Cleanup`);
  console.log(`   Active sessions after complete: ${streamingService.getActiveSessionCount()}`);
  console.log(`   Session ended: ${streamingService.getSession(taskId) === undefined ? 'Yes' : 'No'}`);

  console.log('\n✨ Streaming Service verification complete!');
}

verify().catch(console.error);
