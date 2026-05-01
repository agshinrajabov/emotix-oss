/**
 * Convert Atlassian Document Format (ADF) JSON to plain text.
 *
 * ADF is the structured document format used by Jira Cloud for rich-text
 * fields (description, comments, etc.). This utility recursively walks the
 * node tree and produces a readable plain-text representation.
 *
 * @param node - An ADF node (or the root document object)
 * @returns Plain text string
 */
export function adfToPlainText(node: any): string {
  if (!node) return '';
  if (node.type === 'text') return node.text || '';
  if (node.type === 'hardBreak') return '\n';
  if (!node.content) return '';

  const text = node.content.map(adfToPlainText).join('');

  const blockTypes = [
    'paragraph',
    'heading',
    'bulletList',
    'orderedList',
    'listItem',
    'blockquote',
    'codeBlock',
    'table',
    'tableRow',
    'tableCell',
    'tableHeader',
  ];

  return blockTypes.includes(node.type) ? text + '\n' : text;
}
