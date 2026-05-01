/**
 * 🛡️ Production-Ready JSON Repair Utility
 * 
 * Comprehensive JSON repair for malformed AI responses (DeepSeek, OpenAI, etc.)
 * Based on industry best practices and common AI JSON generation errors
 * 
 * Handles:
 * - Unterminated strings
 * - Missing commas
 * - Unquoted keys
 * - Unterminated arrays/objects
 * - Escaped characters
 * - Markdown code fences
 * - Truncated responses
 * - Single quotes (converts to double)
 * - JSON comments (removes)
 * - Control characters (escapes)
 * - Trailing commas (removes)
 * 
 * Inspired by jsonrepair library patterns and industry best practices
 */

import { logger } from '../config/logger';

export interface RepairResult {
  success: boolean;
  data: any;
  repaired: boolean;
  originalLength: number;
  repairedLength: number;
  strategies: string[];
}

/**
 * 🔥 PRODUCTION: Comprehensive JSON repair with multiple strategies
 */
export class JSONRepair {
  /**
   * Repair and parse malformed JSON
   */
  static repairAndParse(jsonString: string): RepairResult {
    const originalLength = jsonString.length;
    const strategies: string[] = [];
    
    if (!jsonString || typeof jsonString !== 'string') {
      return {
        success: false,
        data: {},
        repaired: false,
        originalLength: 0,
        repairedLength: 0,
        strategies: ['empty_input'],
      };
    }

    // Strategy 1: Direct parse (fastest path)
    try {
      const parsed = JSON.parse(jsonString);
      return {
        success: true,
        data: parsed,
        repaired: false,
        originalLength,
        repairedLength: jsonString.length,
        strategies: ['direct_parse'],
      };
    } catch {
      strategies.push('direct_parse_failed');
    }

    // Strategy 2: Clean markdown code fences
    let cleaned = jsonString;
    if (cleaned.includes('```')) {
      cleaned = cleaned
        .replace(/```json\s*/gi, '')
        .replace(/```\s*/g, '')
        .trim();
      strategies.push('removed_markdown_fences');
      
      try {
        const parsed = JSON.parse(cleaned);
        return {
          success: true,
          data: parsed,
          repaired: true,
          originalLength,
          repairedLength: cleaned.length,
          strategies,
        };
      } catch {
        // Continue to next strategy
      }
    }

    // Strategy 3: Extract JSON object from text
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (jsonMatch && jsonMatch[0] !== cleaned) {
      strategies.push('extracted_json_from_text');
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          success: true,
          data: parsed,
          repaired: true,
          originalLength,
          repairedLength: jsonMatch[0].length,
          strategies,
        };
      } catch {
        cleaned = jsonMatch[0]; // Use extracted JSON for further repair
      }
    }

    // 🔥 CRITICAL FIX: Try extractValidSubstring BEFORE comprehensive repair
    // This preserves complex nested structures that repair might break
    const substringResult = this.extractValidSubstring(cleaned);
    if (substringResult.success) {
      strategies.push('extracted_valid_substring_early');
      return {
        ...substringResult,
        originalLength,
        strategies,
      };
    }

    // Strategy 4: Comprehensive repair (LAST RESORT - may break nested structures)
    let repaired = this.performRepairs(cleaned);
    strategies.push('comprehensive_repair');
    
    try {
      const parsed = JSON.parse(repaired);
      return {
        success: true,
        data: parsed,
        repaired: true,
        originalLength,
        repairedLength: repaired.length,
        strategies,
      };
    } catch (parseError) {
      strategies.push('comprehensive_repair_failed');
    }

    // Strategy 5: Partial extraction (extract what we can - LAST RESORT)
    // 🔥 FIX: Use ORIGINAL cleaned JSON, not repaired (performRepairs may have broken it further)
    const partialResult = this.extractPartialData(cleaned);
    strategies.push('partial_extraction');
    
    return {
      success: partialResult.success,
      data: partialResult.data,
      repaired: true,
      originalLength,
      repairedLength: cleaned.length,
      strategies,
    };
  }

  /**
   * Perform comprehensive JSON repairs
   * Based on industry best practices and common AI JSON generation errors
   */
  private static performRepairs(json: string): string {
    let repaired = json;

    // Fix 0: Remove JSON comments (not standard JSON but some AI models add them)
    repaired = repaired.replace(/\/\/.*$/gm, ''); // Single-line comments
    repaired = repaired.replace(/\/\*[\s\S]*?\*\//g, ''); // Multi-line comments

    // Fix 0.5: Convert single quotes to double quotes (common AI mistake)
    // But be careful - only convert when it's clearly a JSON key/value, not inside strings
    repaired = repaired.replace(/'([a-zA-Z_][a-zA-Z0-9_]*)'\s*:/g, '"$1":'); // Keys
    repaired = repaired.replace(/:\s*'([^']*)'/g, (match, content) => {
      // Only convert if it doesn't contain escaped quotes or complex content
      if (!content.includes('\\') && !content.includes('\n')) {
        return `: "${content.replace(/"/g, '\\"')}"`;
      }
      return match;
    });

    // Fix 1: Quote unquoted property names
    repaired = repaired.replace(/\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '{"$1":');
    repaired = repaired.replace(/,\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, ', "$1":');

    // Fix 2: Fix missing commas between properties
    repaired = repaired.replace(/(":\s*"[^"]*")\s*(")/g, '$1, $2');
    repaired = repaired.replace(/(":\s*\[[^\]]*\])\s*(")/g, '$1, $2');
    repaired = repaired.replace(/(":\s*\{[^}]*\})\s*(")/g, '$1, $2');
    repaired = repaired.replace(/(":\s*\d+)\s*(")/g, '$1, $2');
    repaired = repaired.replace(/(":\s*(?:true|false|null))\s*(")/g, '$1, $2');

    // Fix 3: Fix missing commas in arrays
    repaired = repaired.replace(/([^,}\]]")\s*(")/g, '$1, $2'); // Between strings
    repaired = repaired.replace(/(\])\s*(")/g, '$1, $2'); // After array, before string
    repaired = repaired.replace(/(\})\s*(")/g, '$1, $2'); // After object, before string

    // Fix 4: Fix unterminated strings (close at end of content or before comma/brace)
    repaired = repaired.replace(/("(?:[^"\\]|\\.)*?)(?=\s*[,}\]])/g, (match) => {
      if (!match.endsWith('"')) {
        return match + '"';
      }
      return match;
    });

    // Fix 5: Fix unescaped newlines in strings
    repaired = repaired.replace(/("(?:[^"\\]|\\.)*?)\n/g, (match) => {
      if (!match.endsWith('\\n"')) {
        return match.replace(/\n/g, '\\n');
      }
      return match;
    });

    // Fix 6: Fix unescaped quotes in strings (improved - handle nested quotes better)
    // This is tricky - we need to be careful not to break valid escaped quotes
    repaired = repaired.replace(/("(?:[^"\\]|\\.)*?)"/g, (match, content) => {
      // Don't double-escape if already properly escaped
      if (content.includes('\\"')) return match;
      // Escape unescaped quotes but preserve already escaped ones
      const fixed = content.replace(/([^\\])"/g, '$1\\"');
      return `"${fixed}"`;
    });

    // Fix 6.5: Fix unescaped control characters in strings
    repaired = repaired.replace(/("(?:[^"\\]|\\.)*?)([\x00-\x1F])/g, (_match, content, controlChar) => {
      // Escape control characters except already escaped ones
      const escapeMap: Record<string, string> = {
        '\n': '\\n',
        '\r': '\\r',
        '\t': '\\t',
        '\b': '\\b',
        '\f': '\\f',
      };
      return content + (escapeMap[controlChar] || `\\u${controlChar.charCodeAt(0).toString(16).padStart(4, '0')}`);
    });

    // Fix 7: Close unterminated arrays/objects
    const openBraces = (repaired.match(/\{/g) || []).length;
    const closeBraces = (repaired.match(/\}/g) || []).length;
    const openBrackets = (repaired.match(/\[/g) || []).length;
    const closeBrackets = (repaired.match(/\]/g) || []).length;

    if (openBrackets > closeBrackets) {
      repaired += ']'.repeat(openBrackets - closeBrackets);
    }
    if (openBraces > closeBraces) {
      repaired += '}'.repeat(openBraces - closeBraces);
    }

    // Fix 8: Remove trailing commas (improved - handle multiple trailing commas)
    repaired = repaired.replace(/,\s*([}\]])/g, '$1');
    // Also remove trailing commas in arrays
    repaired = repaired.replace(/,\s*(\])/g, '$1');

    // Fix 9: Fix "Expected ',' or '}' after property value"
    repaired = repaired.replace(/([^,}]")\s*(["\[])/g, '$1, $2');
    repaired = repaired.replace(/([^,}]")\s*(\])/g, '$1$2'); // Don't add comma before closing bracket

    // Fix 10: Fix missing commas between array elements (numbers, booleans, null)
    repaired = repaired.replace(/(\d+)\s+(\d+)/g, '$1, $2'); // Numbers
    repaired = repaired.replace(/(true|false|null)\s+(true|false|null|\d|")/g, '$1, $2'); // Booleans/null

    // Fix 11: Normalize whitespace around colons and commas (cleanup)
    repaired = repaired.replace(/:\s+/g, ': '); // Normalize colon spacing
    repaired = repaired.replace(/,\s+/g, ', '); // Normalize comma spacing

    return repaired;
  }

  /**
   * Extract largest valid JSON substring
   */
  private static extractValidSubstring(json: string): RepairResult {
    const jsonStart = json.indexOf('{');
    if (jsonStart === -1) {
      return {
        success: false,
        data: {},
        repaired: false,
        originalLength: json.length,
        repairedLength: 0,
        strategies: ['no_json_start_found'],
      };
    }

    // Try to find matching closing brace
    let braceCount = 0;
    let jsonEnd = jsonStart;
    
    for (let i = jsonStart; i < json.length; i++) {
      const char = json[i];
      const prevChar = i > 0 ? json[i - 1] : '';
      
      // Don't count braces inside strings
      if (char === '"' && prevChar !== '\\') {
        // Skip string content
        i++;
        while (i < json.length && (json[i] !== '"' || json[i - 1] === '\\')) {
          i++;
        }
        continue;
      }
      
      if (char === '{') braceCount++;
      if (char === '}') braceCount--;
      
      if (braceCount === 0) {
        jsonEnd = i + 1;
        break;
      }
    }

    const jsonSubstring = json.substring(jsonStart, jsonEnd);
    
    try {
      const parsed = JSON.parse(jsonSubstring);
      return {
        success: true,
        data: parsed,
        repaired: true,
        originalLength: json.length,
        repairedLength: jsonSubstring.length,
        strategies: ['extracted_substring'],
      };
    } catch {
      return {
        success: false,
        data: {},
        repaired: false,
        originalLength: json.length,
        repairedLength: jsonSubstring.length,
        strategies: ['substring_extraction_failed'],
      };
    }
  }

  /**
   * Extract partial data from malformed JSON
   * Supports: survey analysis, mind maps, journey maps, and more
   */
  private static extractPartialData(json: string): RepairResult {
    const partial: any = {};

    // Extract summary
    const summaryMatch = json.match(/"summary"\s*:\s*"([^"]*)/);
    if (summaryMatch && summaryMatch[1]) {
      partial.summary = summaryMatch[1].substring(0, 1000);
    }

    // 🔥 CRITICAL FIX: Extract branches array (for Mind Map) with balanced bracket matching
    const branchesStartMatch = json.match(/"branches"\s*:\s*\[/);
    if (branchesStartMatch) {
      const startIndex = branchesStartMatch.index! + branchesStartMatch[0].length - 1; // Position of opening [
      let bracketCount = 1; // Start with 1 since we're AT the opening bracket
      let inString = false;
      let escapeNext = false;
      let endIndex = -1; // 🔥 FIX: Initialize to -1 to detect if closing bracket was found

      logger.info('[JSONRepair] branches extraction START', {
        startIndex,
        jsonLength: json.length,
        firstChars: json.substring(startIndex, Math.min(startIndex + 100, json.length)),
      });

      // Start from NEXT character after opening [
      for (let i = startIndex + 1; i < json.length; i++) {
        const char = json[i];
        
        if (escapeNext) {
          escapeNext = false;
          continue;
        }
        
        if (char === '\\') {
          escapeNext = true;
          continue;
        }
        
        if (char === '"' && !escapeNext) {
          inString = !inString;
          continue;
        }
        
        if (!inString) {
          if (char === '[') bracketCount++;
          if (char === ']') {
            bracketCount--;
            if (bracketCount === 0) {
              endIndex = i + 1;
              logger.info('[JSONRepair] branches FOUND closing bracket', { endIndex, iteratedChars: i - startIndex });
              break;
            }
          }
        }
      }

      logger.info('[JSONRepair] branches extraction END', {
        endIndex,
        foundClosingBracket: endIndex > startIndex,
        extractedLength: endIndex > startIndex ? endIndex - startIndex : 'N/A',
      });

      // 🔥 FIX: Only parse if we found a closing bracket
      if (endIndex > startIndex) {
        const branchesJson = json.substring(startIndex, endIndex);
        logger.info('[JSONRepair] Parsing extracted branches', { 
          length: branchesJson.length,
          preview: branchesJson.substring(0, 200) 
        });
        try {
          const parsed = JSON.parse(branchesJson);
          if (Array.isArray(parsed) && parsed.length > 0) {
            partial.branches = parsed;
            logger.info('[JSONRepair] ✅ Successfully parsed branches', { count: parsed.length });
          } else {
            partial.branches = [];
            logger.info('[JSONRepair] ⚠️ Parsed but empty/invalid branches');
          }
        } catch (e) {
          logger.info('[JSONRepair] ❌ Parse failed for extracted branches', { error: e instanceof Error ? e.message : 'Unknown' });
          // If parsing fails, try to extract at least the structure
          partial.branches = [];
        }
      } else {
        logger.info('[JSONRepair] No closing bracket, trying aggressive repair');
        // 🔥 AGGRESSIVE FIX: Extract as much as possible, fix incomplete JSON, try multiple strategies
        let rawBranchesJson = json.substring(startIndex, Math.min(startIndex + 5000, json.length));
        
        // Strategy 1: Remove incomplete trailing object
        const lastClosedObject = rawBranchesJson.lastIndexOf('}');
        if (lastClosedObject > 0) {
          rawBranchesJson = rawBranchesJson.substring(0, lastClosedObject + 1);
        }
        
        // Strategy 2: Remove incomplete trailing array
        const lastClosedArray = rawBranchesJson.lastIndexOf(']');
        if (lastClosedArray > lastClosedObject) {
          rawBranchesJson = rawBranchesJson.substring(0, lastClosedArray + 1);
        }
        
        // Strategy 3: Add missing closing bracket
        const truncatedJson = rawBranchesJson + ']';
        
        logger.info('[JSONRepair] Aggressive truncation', { 
          originalLength: json.length,
          truncatedLength: truncatedJson.length,
          preview: truncatedJson.substring(0, 200),
          lastClosedObject,
          lastClosedArray
        });
        
        try {
          const parsed = JSON.parse(truncatedJson);
          if (Array.isArray(parsed) && parsed.length > 0) {
            partial.branches = parsed;
            logger.info('[JSONRepair] ✅ Aggressive fallback succeeded', { count: parsed.length });
          } else {
            logger.info('[JSONRepair] ⚠️ Fallback parsed but empty');
            partial.branches = [];
          }
        } catch (e) {
          logger.info('[JSONRepair] ❌ Aggressive fallback parse failed, trying ultra-aggressive repair', { 
            error: e instanceof Error ? e.message : 'Unknown' 
          });
          
          // Strategy 4: Ultra-aggressive - extract individual objects
          try {
            const objects = rawBranchesJson.match(/\{[^}]+\}/g) || [];
            if (objects.length > 0) {
              partial.branches = objects.map(obj => {
                try {
                  return JSON.parse(obj);
                } catch {
                  return null;
                }
              }).filter(Boolean);
              logger.info('[JSONRepair] ✅ Ultra-aggressive extraction succeeded', { 
                count: partial.branches.length,
                preview: partial.branches[0]
              });
            } else {
              partial.branches = [];
            }
          } catch (e2) {
            logger.info('[JSONRepair] ❌ Ultra-aggressive failed too');
            partial.branches = [];
          }
        }
      }
    }

    // 🔥 CRITICAL FIX: Extract stages array (for Journey Map) with balanced bracket matching
    const stagesStartMatch = json.match(/"stages"\s*:\s*\[/);
    if (stagesStartMatch) {
      const startIndex = stagesStartMatch.index! + stagesStartMatch[0].length - 1; // Position of opening [
      let bracketCount = 1; // Start with 1 since we're AT the opening bracket
      let inString = false;
      let escapeNext = false;
      let endIndex = -1; // 🔥 FIX: Initialize to -1 to detect if closing bracket was found

      logger.info('[extractPartialData] Extracting stages', {
        startIndex,
        jsonLength: json.length,
        preview: json.substring(startIndex, Math.min(startIndex + 200, json.length)),
      });

      // Start from NEXT character after opening [
      for (let i = startIndex + 1; i < json.length; i++) {
        const char = json[i];
        
        if (escapeNext) {
          escapeNext = false;
          continue;
        }
        
        if (char === '\\') {
          escapeNext = true;
          continue;
        }
        
        if (char === '"' && !escapeNext) {
          inString = !inString;
          continue;
        }
        
        if (!inString) {
          if (char === '[') bracketCount++;
          if (char === ']') {
            bracketCount--;
            if (bracketCount === 0) {
              endIndex = i + 1;
              break;
            }
          }
        }
      }

      logger.info('[extractPartialData] Bracket matching done', {
        endIndex,
        foundClosing: endIndex > startIndex,
        bracketCount,
      });

      // 🔥 FIX: Only parse if we found a closing bracket
      if (endIndex > startIndex) {
        const stagesJson = json.substring(startIndex, endIndex);
        logger.info('[extractPartialData] Parsing extracted stages', {
          length: stagesJson.length,
          preview: stagesJson.substring(0, 300),
        });
        try {
          const parsed = JSON.parse(stagesJson);
          if (Array.isArray(parsed) && parsed.length > 0) {
            partial.stages = parsed;
            logger.info('[extractPartialData] ✅ Stages extracted!', { count: parsed.length });
          } else {
            partial.stages = [];
            logger.warn('[extractPartialData] Parsed but empty/invalid stages');
          }
        } catch (e) {
          logger.error('[extractPartialData] Parse failed', { error: e instanceof Error ? e.message : 'Unknown' });
          partial.stages = [];
        }
      } else {
        logger.info('[extractPartialData] No closing bracket for stages, trying aggressive repair');
        // 🔥 AGGRESSIVE FIX: Extract as much as possible, fix incomplete JSON, try multiple strategies
        let rawStagesJson = json.substring(startIndex, Math.min(startIndex + 5000, json.length));
        
        // Strategy 1: Remove incomplete trailing object
        const lastClosedObject = rawStagesJson.lastIndexOf('}');
        if (lastClosedObject > 0) {
          rawStagesJson = rawStagesJson.substring(0, lastClosedObject + 1);
        }
        
        // Strategy 2: Remove incomplete trailing array
        const lastClosedArray = rawStagesJson.lastIndexOf(']');
        if (lastClosedArray > lastClosedObject) {
          rawStagesJson = rawStagesJson.substring(0, lastClosedArray + 1);
        }
        
        // Strategy 3: Add missing closing bracket
        const truncatedJson = rawStagesJson + ']';
        
        logger.info('[extractPartialData] Aggressive truncation for stages', { 
          originalLength: json.length,
          truncatedLength: truncatedJson.length,
          preview: truncatedJson.substring(0, 200),
          lastClosedObject,
          lastClosedArray
        });
        
        try {
          const parsed = JSON.parse(truncatedJson);
          if (Array.isArray(parsed) && parsed.length > 0) {
            partial.stages = parsed;
            logger.info('[extractPartialData] ✅ Aggressive stages fallback succeeded', { count: parsed.length });
          } else {
            logger.info('[extractPartialData] ⚠️ Stages fallback parsed but empty');
            partial.stages = [];
          }
        } catch (e) {
          logger.info('[extractPartialData] ❌ Aggressive stages fallback parse failed, trying ultra-aggressive repair', { 
            error: e instanceof Error ? e.message : 'Unknown' 
          });
          
          // Strategy 4: Ultra-aggressive - extract individual objects
          try {
            const objects = rawStagesJson.match(/\{[^}]+\}/g) || [];
            if (objects.length > 0) {
              partial.stages = objects.map(obj => {
                try {
                  return JSON.parse(obj);
                } catch {
                  return null;
                }
              }).filter(Boolean);
              logger.info('[extractPartialData] ✅ Ultra-aggressive stages extraction succeeded', { 
                count: partial.stages.length,
                preview: partial.stages[0]
              });
            } else {
              partial.stages = [];
            }
          } catch (e2) {
            logger.info('[extractPartialData] ❌ Ultra-aggressive stages failed too');
            partial.stages = [];
          }
        }
      }
    } else {
      logger.debug('[extractPartialData] No "stages" field found in JSON');
    }

    // 🔥 CRITICAL FIX: Extract persona object (for Journey Map)
    const personaMatch = json.match(/"persona"\s*:\s*(\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\})/);
    if (personaMatch && personaMatch[1]) {
      try {
        const parsed = JSON.parse(personaMatch[1]);
        if (typeof parsed === 'object') {
          partial.persona = parsed;
        }
      } catch (e) {
        // Fallback: extract just the name
        const nameMatch = json.match(/"name"\s*:\s*"([^"]*)"/);
        if (nameMatch) {
          partial.persona = { name: nameMatch[1] };
        }
      }
    }

    // Extract keyFindings array - robust extraction with nested structure support
    const findingsMatch = json.match(/"keyFindings"\s*:\s*\[([\s\S]*?)\]/);
    if (findingsMatch && findingsMatch[1]) {
      try {
        // Try to parse as proper JSON array first
        const arrayContent = `[${findingsMatch[1]}]`;
        const parsed = JSON.parse(arrayContent);
        if (Array.isArray(parsed)) {
          partial.keyFindings = parsed.slice(0, 10).filter(f => typeof f === 'string' && f.length > 0);
        } else {
          throw new Error('Not an array');
        }
      } catch {
        // Fallback: Split by quotes and extract strings
        const findings = findingsMatch[1]
          .match(/"([^"\\]*(\\.[^"\\]*)*)"/g) // Match quoted strings with escaped quotes
          ?.map(f => f.replace(/^"|"$/g, '').trim())
          .filter(f => f.length > 0 && f !== '\\n')
          .slice(0, 10); // Limit to 10 findings
        partial.keyFindings = findings || [];
      }
    } else {
      partial.keyFindings = [];
    }

    // Extract recommendations array - robust extraction with nested structure support
    const recommendationsMatch = json.match(/"recommendations"\s*:\s*\[([\s\S]*?)\]/);
    if (recommendationsMatch && recommendationsMatch[1]) {
      try {
        // Try to parse as proper JSON array first
        const arrayContent = `[${recommendationsMatch[1]}]`;
        const parsed = JSON.parse(arrayContent);
        if (Array.isArray(parsed)) {
          partial.recommendations = parsed.slice(0, 10).filter(r => typeof r === 'string' && r.length > 0);
        } else {
          throw new Error('Not an array');
        }
      } catch {
        // Fallback: Split by quotes and extract strings
        const recommendations = recommendationsMatch[1]
          .match(/"([^"\\]*(\\.[^"\\]*)*)"/g) // Match quoted strings with escaped quotes
          ?.map(r => r.replace(/^"|"$/g, '').trim())
          .filter(r => r.length > 0 && r !== '\\n')
          .slice(0, 10);
        partial.recommendations = recommendations || [];
      }
    } else {
      partial.recommendations = [];
    }

    // Extract charts array - try to parse but default to empty if fails
    const chartsMatch = json.match(/"charts"\s*:\s*\[([\s\S]*?)\]/);
    if (chartsMatch && chartsMatch[1]) {
      try {
        const arrayContent = `[${chartsMatch[1]}]`;
        const parsed = JSON.parse(arrayContent);
        if (Array.isArray(parsed)) {
          partial.charts = parsed.slice(0, 10); // Limit to 10 charts
        } else {
          partial.charts = [];
        }
      } catch {
        partial.charts = []; // Charts are complex, default to empty if parsing fails
      }
    } else {
      partial.charts = [];
    }

    // 🔥 NEW: Extract subtasks array (for task planning) with balanced bracket matching
    const subtasksStartMatch = json.match(/"subtasks"\s*:\s*\[/);
    if (subtasksStartMatch) {
      const startIndex = subtasksStartMatch.index! + subtasksStartMatch[0].length - 1;
      let bracketCount = 1;
      let inString = false;
      let escapeNext = false;
      let endIndex = -1;

      for (let i = startIndex + 1; i < json.length; i++) {
        const char = json[i];
        
        if (escapeNext) {
          escapeNext = false;
          continue;
        }
        
        if (char === '\\') {
          escapeNext = true;
          continue;
        }
        
        if (char === '"' && !escapeNext) {
          inString = !inString;
          continue;
        }
        
        if (!inString) {
          if (char === '[') bracketCount++;
          if (char === ']') {
            bracketCount--;
            if (bracketCount === 0) {
              endIndex = i + 1;
              break;
            }
          }
        }
      }

      if (endIndex > startIndex) {
        const subtasksJson = json.substring(startIndex, endIndex);
        try {
          const parsed = JSON.parse(subtasksJson);
          if (Array.isArray(parsed) && parsed.length > 0) {
            partial.subtasks = parsed;
          } else {
            partial.subtasks = [];
          }
        } catch (e) {
          partial.subtasks = [];
        }
      } else {
        // Fallback: try truncation
        const truncatedJson = json.substring(startIndex, Math.min(startIndex + 10000, json.length)) + ']';
        try {
          const parsed = JSON.parse(truncatedJson);
          if (Array.isArray(parsed) && parsed.length > 0) {
            partial.subtasks = parsed;
          }
        } catch {
          partial.subtasks = [];
        }
      }
    }

    // 🔥 NEW: Extract reasoning (for task planning)
    const reasoningMatch = json.match(/"reasoning"\s*:\s*"([^"]*)/);
    if (reasoningMatch && reasoningMatch[1]) {
      partial.reasoning = reasoningMatch[1].substring(0, 2000); // Limit to 2000 chars
    }

    return {
      success: Object.keys(partial).length > 0,
      data: partial,
      repaired: true,
      originalLength: json.length,
      repairedLength: json.length,
      strategies: ['partial_extraction'],
    };
  }

  /**
   * Safe parse with automatic repair
   */
  static safeParse(jsonString: string, fallback: any = {}): any {
    const result = this.repairAndParse(jsonString);

    if (result.success) {
      return result.data;
    }

    logger.warn('⚠️ JSON repair failed, using fallback', {
      strategies: result.strategies,
      originalLength: result.originalLength,
    });

    return fallback;
  }

  /**
   * Repair and parse a JSON string that should be an array.
   * Returns the parsed array or an empty array if parsing fails.
   */
  static repairArray(jsonString: string): any[] {
    if (!jsonString || typeof jsonString !== 'string') {
      return [];
    }

    // Strategy 1: Direct parse
    try {
      const parsed = JSON.parse(jsonString);
      if (Array.isArray(parsed)) return parsed;
      // If it's an object with a single array value, extract it
      if (typeof parsed === 'object' && parsed !== null) {
        const values = Object.values(parsed);
        const arrayVal = values.find(v => Array.isArray(v));
        if (arrayVal) return arrayVal as any[];
      }
      return [];
    } catch {
      // Continue to repair strategies
    }

    // Strategy 2: Strip markdown fences and retry
    let cleaned = jsonString
      .replace(/```json\s*/gi, '')
      .replace(/```\s*/g, '')
      .trim();

    // Strategy 3: Extract array from text
    const arrayMatch = cleaned.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
      cleaned = arrayMatch[0];
    }

    try {
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed)) return parsed;
      return [];
    } catch {
      // Continue
    }

    // Strategy 4: Use repairAndParse on the cleaned string
    const result = this.repairAndParse(cleaned);
    if (result.success) {
      if (Array.isArray(result.data)) return result.data;
      if (typeof result.data === 'object' && result.data !== null) {
        const values = Object.values(result.data);
        const arrayVal = values.find(v => Array.isArray(v));
        if (arrayVal) return arrayVal as any[];
      }
    }

    // Strategy 5: Extract quoted strings manually (last resort for arrays of strings)
    const strings = cleaned.match(/"([^"\\]*(\\.[^"\\]*)*)"/g);
    if (strings && strings.length > 0) {
      return strings.map(s => s.replace(/^"|"$/g, '')).filter(s => s.length > 0);
    }

    return [];
  }
}

