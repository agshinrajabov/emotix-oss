import { ProductAnalysisService } from './services/ProductAnalysisService';
import { logger } from './config/logger';
import { AppDataSource } from './config/database';

async function debugConversationalFlow() {
  const DEBUG_WORKSPACE_ID = '00000000-0000-0000-0000-000000000000'; // Valid UUID
  try {
    // 1. Initialize Database (needed for templates)
    console.log('🔌 Initializing Database...');
    await AppDataSource.initialize();
    
    console.log('\n--- STEP 1: INITIAL VAGUE PROMPT ---');
    const initialPrompt = "Build a travel app";
    console.log(`Prompt: "${initialPrompt}"`);
    
    const refinement1 = await ProductAnalysisService.refinePrompt(initialPrompt, [], DEBUG_WORKSPACE_ID);
    console.log('AI Question 1:', refinement1.question);

    console.log('\n--- STEP 2: USER PROVIDES INFO ABOUT AUDIENCE ---');
    const userMessage1 = "It's for luxury travelers, focus on high-end hotels and private tours.";
    const history1 = [
      { role: 'user' as const, content: initialPrompt },
      { role: 'assistant' as const, content: refinement1.question || '' },
      { role: 'user' as const, content: userMessage1 }
    ];
    console.log(`User Answer 1: "${userMessage1}"`);

    const refinement2 = await ProductAnalysisService.refinePrompt(initialPrompt, history1, DEBUG_WORKSPACE_ID);
    console.log('AI Question 2:', refinement2.question);

    console.log('\n--- STEP 3: USER PROVIDES INFO ABOUT STATUS ---');
    const userMessage2 = "It's a new project, starting from scratch. I want a website first.";
    const history2 = [
      ...history1,
      { role: 'assistant' as const, content: refinement2.question || '' },
      { role: 'user' as const, content: userMessage2 }
    ];
    console.log(`User Answer 2: "${userMessage2}"`);

    const refinement3 = await ProductAnalysisService.refinePrompt(initialPrompt, history2, DEBUG_WORKSPACE_ID);
    console.log('Refinement Result:', JSON.stringify(refinement3, null, 2));

    if (refinement3.isReady || history2.length >= 4) {
      console.log('\n--- STEP 4: FINAL ENRICHED ANALYSIS ---');
      const enrichedContext = {
        history: history2,
        gatheredInfo: { ...refinement1.gatheredInfo, ...refinement2.gatheredInfo, ...refinement3.gatheredInfo }
      };
      
      const finalAnalysis = await ProductAnalysisService.analyzeProduct(initialPrompt, DEBUG_WORKSPACE_ID, enrichedContext);
      
      console.log('Final Product Type:', finalAnalysis.productType);
      console.log('Complexity:', finalAnalysis.complexity);
      console.log('Visual Style:', finalAnalysis.visualIdentity?.style || 'N/A');
      console.log('Suggested Agents:', finalAnalysis.suggestedAgents.map(a => a.role).join(', '));
      console.log('Suggested Tasks (First 3):', finalAnalysis.suggestedTasks.slice(0, 3).map(t => t.title).join(', '));
    }

    console.log('\n--- DEBUG COMPLETE ---');
  } catch (error) {
    console.error('❌ Debug failed:', error);
  } finally {
    await AppDataSource.destroy();
  }
}

debugConversationalFlow().catch(console.error);
