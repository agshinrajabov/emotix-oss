// logger reserved for future use

/**
 * 🛡️ Robust Content Parser
 * 
 * Multi-layer fallback parser for deliverable content
 * Handles various content formats and structures
 * Never fails - always returns something usable
 */

export interface ParsedContent {
  data: any;
  format: 'json' | 'markdown' | 'html' | 'text' | 'error';
  confidence: number; // 0-100%
  fallbackUsed: boolean;
}

export class RobustContentParser {
  
  /**
   * Parse content with multiple fallback strategies
   */
  static parseContent(content: any): ParsedContent {
    // Layer 1: Content already parsed
    if (content && typeof content === 'object' && !Array.isArray(content)) {
      return {
        data: content,
        format: 'json',
        confidence: 100,
        fallbackUsed: false,
      };
    }

    // Layer 2: Try JSON parse
    if (typeof content === 'string') {
      try {
        const parsed = JSON.parse(content);
        return {
          data: parsed,
          format: 'json',
          confidence: 90,
          fallbackUsed: false,
        };
      } catch (e) {
        // Continue to next layer
      }
    }

    // Layer 3: Try markdown/HTML extraction
    if (typeof content === 'string') {
      const extracted = this.extractStructuredData(content);
      if (extracted) {
        return {
          data: extracted,
          format: this.detectFormat(content),
          confidence: 70,
          fallbackUsed: true,
        };
      }
    }

    // Layer 4: Return as-is with low confidence
    return {
      data: content,
      format: 'text',
      confidence: 50,
      fallbackUsed: true,
    };
  }

  /**
   * Extract structured data from text/markdown/HTML
   */
  private static extractStructuredData(text: string): any | null {
    if (!text || typeof text !== 'string') return null;

    const result: any = {};
    let hasData = false;

    // Extract bullet points as insights
    const bulletRegex = /^[\s]*[-•*]\s+(.+)$/gm;
    const bullets = [...text.matchAll(bulletRegex)].map(m => m[1].trim());
    if (bullets.length > 0) {
      result.insights = bullets;
      hasData = true;
    }

    // Extract numbered lists
    const numberRegex = /^[\s]*\d+\.\s+(.+)$/gm;
    const numberedItems = [...text.matchAll(numberRegex)].map(m => m[1].trim());
    if (numberedItems.length > 0) {
      result.findings = numberedItems;
      hasData = true;
    }

    // Extract headings as sections
    const headingRegex = /^#{1,3}\s+(.+)$/gm;
    const headings = [...text.matchAll(headingRegex)].map(m => m[1].trim());
    if (headings.length > 0) {
      result.sections = headings;
      hasData = true;
    }

    // Extract quotes
    const quoteRegex = /[""]([^"""]+)[""]|"([^"]+)"/g;
    const quotes = [...text.matchAll(quoteRegex)].map(m => (m[1] || m[2]).trim());
    if (quotes.length > 0) {
      result.quotes = quotes;
      hasData = true;
    }

    return hasData ? result : null;
  }

  /**
   * Detect content format
   */
  private static detectFormat(text: string): 'json' | 'markdown' | 'html' | 'text' {
    if (!text || typeof text !== 'string') return 'text';

    if (text.includes('<html') || text.includes('<!DOCTYPE')) {
      return 'html';
    }
    
    if (text.includes('```') || text.includes('##') || text.includes('- ')) {
      return 'markdown';
    }

    if (text.trim().startsWith('{') || text.trim().startsWith('[')) {
      return 'json';
    }

    return 'text';
  }

  /**
   * Safe get with multiple path attempts
   */
  static safeGet(obj: any, paths: string[]): any {
    if (!obj || typeof obj !== 'object') return null;

    for (const path of paths) {
      const keys = path.split('.');
      let current = obj;
      
      for (const key of keys) {
        if (current && typeof current === 'object' && key in current) {
          current = current[key];
        } else {
          current = null;
          break;
        }
      }

      if (current !== null && current !== undefined) {
        return current;
      }
    }

    return null;
  }

  /**
   * Extract array from various structures
   */
  static extractArray(data: any, fieldNames: string[]): any[] {
    if (Array.isArray(data)) return data;

    for (const field of fieldNames) {
      const value = this.safeGet(data, [field]);
      if (Array.isArray(value)) return value;
      if (value && typeof value === 'string') {
        // Try to parse as JSON array
        try {
          const parsed = JSON.parse(value);
          if (Array.isArray(parsed)) return parsed;
        } catch (e) {
          // Not JSON, try to split by newlines/commas
          const lines = value.split(/[\n,]/).map(l => l.trim()).filter(Boolean);
          if (lines.length > 0) return lines;
        }
      }
    }

    return [];
  }

  /**
   * Extract string from various structures
   */
  static extractString(data: any, fieldNames: string[]): string {
    if (typeof data === 'string') return data;

    for (const field of fieldNames) {
      const value = this.safeGet(data, [field]);
      if (typeof value === 'string') return value;
      if (value) {
        try {
          return JSON.stringify(value);
        } catch (e) {
          return String(value);
        }
      }
    }

    return '';
  }

  /**
   * Format object as readable text
   */
  static formatObject(obj: any): string {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    if (typeof obj === 'number' || typeof obj === 'boolean') return String(obj);

    try {
      if (Array.isArray(obj)) {
        return obj.map((item, i) => `${i + 1}. ${this.formatObject(item)}`).join('\n');
      }

      if (typeof obj === 'object') {
        return Object.entries(obj)
          .map(([key, value]) => `**${key}**: ${this.formatObject(value)}`)
          .join('\n');
      }

      return JSON.stringify(obj, null, 2);
    } catch (e) {
      return String(obj);
    }
  }

  /**
   * Merge multiple parsed contents
   */
  static mergeContents(contents: ParsedContent[]): any {
    const merged: any = {
      insights: [],
      findings: [],
      quotes: [],
      sections: [],
      recommendations: [],
    };

    for (const content of contents) {
      if (!content.data) continue;

      // Extract insights
      const insights = this.extractArray(content.data, [
        'insights',
        'keyInsights',
        'key_insights',
        'findings',
      ]);
      merged.insights.push(...insights);

      // Extract findings
      const findings = this.extractArray(content.data, [
        'findings',
        'detailedFindings',
        'detailed_findings',
        'results',
      ]);
      merged.findings.push(...findings);

      // Extract quotes
      const quotes = this.extractArray(content.data, [
        'quotes',
        'userQuotes',
        'user_quotes',
        'testimonials',
      ]);
      merged.quotes.push(...quotes);

      // Extract recommendations
      const recommendations = this.extractArray(content.data, [
        'recommendations',
        'suggestions',
        'next_steps',
        'nextSteps',
      ]);
      merged.recommendations.push(...recommendations);
    }

    // Deduplicate
    merged.insights = [...new Set(merged.insights)];
    merged.findings = [...new Set(merged.findings)];
    merged.quotes = [...new Set(merged.quotes)];
    merged.recommendations = [...new Set(merged.recommendations)];

    return merged;
  }
}

