/**
 * 🔧 Tool Schema Validator Script
 *
 * Run at startup or as a pre-deploy check to catch schema issues BEFORE they hit production.
 *
 * Usage:
 *   npx tsx src/scripts/validateToolSchemas.ts
 *
 * This prevents 400 errors like:
 *   "Invalid schema for function 'create_ui_design': Missing 'primaryColor' in required"
 */

import { OpenAIAPIWrapper } from '../services/OpenAIAPIWrapper';
import { createDesignTool } from '../tools/createDesignTool';
import { createWireframeTool } from '../tools/createWireframeTool';
import { createTableTool } from '../tools/createTableTool';

// Import all tools that have OpenAI-compatible schemas
const ALL_TOOLS = [
  { name: 'create_ui_design', factory: createDesignTool },
  { name: 'create_wireframe', factory: createWireframeTool },
  { name: 'create_table', factory: () => createTableTool },
];

// Check if running in production (silent mode) or as standalone script (verbose)
const isProduction = process.env.NODE_ENV === 'production';
const isStandalone = require.main === module;
const verbose = isStandalone || !isProduction;

// Silent log function - only logs when verbose is true
const log = (message: string) => {
  if (verbose) console.log(message);
};

async function validateAllToolSchemas(): Promise<{
  valid: boolean;
  results: Array<{
    toolName: string;
    valid: boolean;
    errors: string[];
    fixes: string[];
  }>;
}> {
  log('\n🔧 Validating Tool Schemas for OpenAI API Compatibility\n');
  log('=' .repeat(60));

  const results: Array<{
    toolName: string;
    valid: boolean;
    errors: string[];
    fixes: string[];
  }> = [];

  let allValid = true;

  for (const { name, factory } of ALL_TOOLS) {
    log(`\n📦 Checking: ${name}`);

    try {
      const tool = factory();
      const toolDef = 'function' in tool ? tool : { function: tool };

      // Create OpenAI-compatible tool format
      const openAITool: any = {
        type: 'function' as const,
        function: toolDef.function || toolDef,
      };

      // Validate
      const validation = OpenAIAPIWrapper.validateToolSchemas([openAITool]);

      if (validation.valid) {
        log(`   ✅ VALID`);
        results.push({
          toolName: name,
          valid: true,
          errors: [],
          fixes: [],
        });
      } else {
        const errors = validation.errors.map(e =>
          `${e.field}: ${e.message} (${e.severity})`
        );

        log(`   ❌ INVALID`);
        errors.forEach(e => log(`      - ${e}`));

        // Try auto-fix
        const { fixes } = OpenAIAPIWrapper.autoFixToolSchemas([openAITool]);

        if (fixes.length > 0) {
          log(`   🔧 AUTO-FIX AVAILABLE:`);
          fixes.forEach(f => log(`      + ${f}`));
        }

        results.push({
          toolName: name,
          valid: false,
          errors,
          fixes,
        });

        allValid = false;
      }
    } catch (error) {
      log(`   ⚠️ ERROR loading tool: ${error instanceof Error ? error.message : String(error)}`);
      results.push({
        toolName: name,
        valid: false,
        errors: [error instanceof Error ? error.message : 'Unknown error'],
        fixes: [],
      });
      allValid = false;
    }
  }

  log('\n' + '=' .repeat(60));

  if (allValid) {
    log('\n✅ ALL TOOL SCHEMAS ARE VALID!\n');
  } else {
    log('\n❌ SOME TOOL SCHEMAS HAVE ISSUES!\n');
    log('Please fix the issues above before deploying.\n');
  }

  return { valid: allValid, results };
}

// Export for programmatic use
export { validateAllToolSchemas };

// Run if executed directly
if (require.main === module) {
  validateAllToolSchemas()
    .then(({ valid }) => {
      process.exit(valid ? 0 : 1);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

