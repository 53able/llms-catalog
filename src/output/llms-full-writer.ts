/**
 * llms-full-writer
 *
 * Generates llms-full.txt and llms-full-optional.txt outputs:
 * - Concatenates full packet content in llms.txt link order
 * - Uses `---` + `## /path` as section delimiters
 * - Filters optional content for llms-full.txt
 * - Includes all content for llms-full-optional.txt
 *
 * Format:
 * ```
 * # {RepoName}
 *
 * > {description}
 *
 * ---
 *
 * ## /hooks/use-state
 *
 * {full content}
 *
 * ---
 *
 * ## /hooks/use-effect
 *
 * {full content}
 * ```
 */

import type { ContextPacket } from '../indexer/types.js';
import type {
  IRContentNode,
  IRParagraph,
  IRCodeBlock,
  IRList,
  IRTable,
  IRBlockquote,
} from '../ir/index.js';

// =============================================================================
// Types
// =============================================================================

/** Options for llms-full.txt generation */
export interface LlmsFullOptions {
  /** Repository name for header */
  repoName: string;
  /** Repository description (optional) */
  description?: string;
  /** Packet IDs in the order they appear in llms.txt */
  orderedPacketIds: string[];
  /** Include optional content (true for llms-full-optional.txt) */
  includeOptional?: boolean;
}

/** Result of llms-full.txt generation */
export interface LlmsFullResult {
  /** Generated content */
  content: string;
  /** Content size in bytes */
  sizeBytes: number;
  /** Statistics */
  stats: {
    /** Total packets included */
    totalPackets: number;
    /** Optional packets included/excluded */
    optionalPackets: number;
    /** Total word count */
    totalWordCount: number;
  };
}

// =============================================================================
// IR Content Rendering
// =============================================================================

/**
 * Render a paragraph node to Markdown.
 */
function renderParagraph(node: IRParagraph): string {
  // Use the plain text, inlines are already embedded
  return node.text;
}

/**
 * Render a code block node to Markdown.
 */
function renderCodeBlock(node: IRCodeBlock): string {
  const lang = node.language || '';
  const meta = node.meta ? ` ${node.meta}` : '';
  return `\`\`\`${lang}${meta}\n${node.code}\n\`\`\``;
}

/**
 * Render a list node to Markdown.
 */
function renderList(node: IRList): string {
  const lines: string[] = [];
  const start = node.ordered ? (node.start || 1) : 0;

  for (let i = 0; i < node.items.length; i++) {
    const item = node.items[i];
    const prefix = node.ordered ? `${start + i}. ` : '- ';
    const checkbox =
      item.checked !== null ? (item.checked ? '[x] ' : '[ ] ') : '';

    // Render item content
    const itemContent = item.content.map(renderContentNode).join('\n\n');

    // First line gets the prefix, subsequent lines are indented
    const contentLines = itemContent.split('\n');
    lines.push(prefix + checkbox + contentLines[0]);

    // Indent continuation lines
    for (let j = 1; j < contentLines.length; j++) {
      lines.push('  ' + contentLines[j]);
    }
  }

  return lines.join('\n');
}

/**
 * Render a table node to Markdown.
 */
function renderTable(node: IRTable): string {
  const lines: string[] = [];

  // Header row
  lines.push('| ' + node.headers.join(' | ') + ' |');

  // Separator row with alignments
  const separators = node.alignments.map((align) => {
    if (align === 'left') return ':---';
    if (align === 'right') return '---:';
    if (align === 'center') return ':---:';
    return '---';
  });
  lines.push('| ' + separators.join(' | ') + ' |');

  // Data rows
  for (const row of node.rows) {
    lines.push('| ' + row.join(' | ') + ' |');
  }

  return lines.join('\n');
}

/**
 * Render a blockquote node to Markdown.
 */
function renderBlockquote(node: IRBlockquote): string {
  const content = node.content.map(renderContentNode).join('\n\n');
  return content
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n');
}

/**
 * Render any content node to Markdown.
 */
function renderContentNode(node: IRContentNode): string {
  switch (node.type) {
    case 'paragraph':
      return renderParagraph(node as IRParagraph);
    case 'codeBlock':
      return renderCodeBlock(node as IRCodeBlock);
    case 'list':
      return renderList(node as IRList);
    case 'table':
      return renderTable(node as IRTable);
    case 'blockquote':
      return renderBlockquote(node as IRBlockquote);
    default:
      return '';
  }
}

/**
 * Render a packet's content to Markdown.
 */
function renderPacketContent(packet: ContextPacket): string {
  return packet.content.map(renderContentNode).join('\n\n');
}

// =============================================================================
// Main Function
// =============================================================================

/**
 * Generate llms-full.txt or llms-full-optional.txt content.
 *
 * @param packets Array of context packets (keyed by ID for lookup)
 * @param options Generation options
 * @returns LlmsFullResult with content and statistics
 */
export function generateLlmsFull(
  packets: ContextPacket[],
  options: LlmsFullOptions
): LlmsFullResult {
  const {
    repoName,
    description,
    orderedPacketIds,
    includeOptional = false,
  } = options;
  const lines: string[] = [];

  // Build packet lookup map
  const packetMap = new Map<string, ContextPacket>();
  for (const packet of packets) {
    packetMap.set(packet.id, packet);
  }

  // Header
  lines.push(`# ${repoName}`);
  lines.push('');
  lines.push(`> ${description || `${repoName} documentation`}`);

  // Statistics tracking
  let includedCount = 0;
  let optionalCount = 0;
  let totalWordCount = 0;

  // Generate content in llms.txt order
  for (const packetId of orderedPacketIds) {
    const packet = packetMap.get(packetId);
    if (!packet) continue;

    // Filter optional content for llms-full.txt
    if (packet.isOptional) {
      optionalCount++;
      if (!includeOptional) continue;
    }

    // Section delimiter
    lines.push('');
    lines.push('---');
    lines.push('');

    // Section header with path
    lines.push(`## ${packet.id}`);
    lines.push('');

    // Full content
    const content = renderPacketContent(packet);
    lines.push(content);

    includedCount++;
    totalWordCount += packet.wordCount;
  }

  const content = lines.join('\n');
  const sizeBytes = Buffer.byteLength(content, 'utf8');

  return {
    content,
    sizeBytes,
    stats: {
      totalPackets: includedCount,
      optionalPackets: optionalCount,
      totalWordCount,
    },
  };
}
