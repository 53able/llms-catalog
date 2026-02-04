/**
 * Redactor
 *
 * Removes sensitive information from context packet content:
 * - API keys (*_API_KEY=*, *_SECRET=*, *_TOKEN=*)
 * - AWS Access Keys (AKIA...)
 * - JWTs (xxx.xxx.xxx format)
 * - Private keys (-----BEGIN ... PRIVATE KEY-----)
 * - GitHub PATs (ghp_...)
 *
 * Replaces matched patterns with [REDACTED] placeholder.
 */

import type { ContextPacket } from '../indexer/types.js';
import type {
  IRContentNode,
  IRParagraph,
  IRCodeBlock,
  IRList,
  IRBlockquote,
  IRInlineNode,
  IRInlineCode,
  IRLink,
} from '../ir/index.js';

// =============================================================================
// Types
// =============================================================================

/** Named pattern for redaction */
interface RedactionPattern {
  name: string;
  pattern: RegExp;
}

/** Options for redaction */
export interface RedactorOptions {
  /** Custom patterns to add (in addition to standard patterns) */
  additionalPatterns?: RedactionPattern[];
  /** Replacement string (default: '[REDACTED]') */
  replacement?: string;
}

/** Result of redaction */
export interface RedactionResult {
  /** Redacted packets */
  packets: ContextPacket[];
  /** Redaction statistics */
  stats: {
    /** Total number of redactions made */
    totalRedactions: number;
    /** Redaction count by pattern name */
    byPattern: Record<string, number>;
    /** Number of packets that had redactions */
    packetsAffected: number;
  };
}

// =============================================================================
// Standard Patterns
// =============================================================================

/**
 * Standard redaction patterns for common sensitive data.
 * Order matters - more specific patterns should come first.
 */
const STANDARD_PATTERNS: RedactionPattern[] = [
  // AWS Access Key ID (starts with AKIA, 20 chars total)
  { name: 'aws_access_key', pattern: /AKIA[0-9A-Z]{16}/g },

  // GitHub Personal Access Token (ghp_ prefix)
  { name: 'github_pat', pattern: /ghp_[a-zA-Z0-9]{36}/g },

  // Private keys (PEM format)
  { name: 'private_key', pattern: /-----BEGIN\s+(?:RSA|DSA|EC|OPENSSH)\s+PRIVATE\s+KEY-----[\s\S]*?-----END\s+(?:RSA|DSA|EC|OPENSSH)\s+PRIVATE\s+KEY-----/g },

  // JWT tokens (three base64 segments separated by dots)
  { name: 'jwt', pattern: /\beyJ[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}/g },

  // Generic API keys, secrets, tokens in environment variable format
  { name: 'env_secret', pattern: /\b[A-Z][A-Z0-9_]*(?:_API_KEY|_SECRET|_TOKEN)\s*=\s*['"]?[a-zA-Z0-9_\-./+=]{8,}['"]?/g },

  // Slack tokens
  { name: 'slack_token', pattern: /xox[baprs]-[0-9a-zA-Z]{10,}/g },

  // Generic long alphanumeric strings that look like secrets (32+ chars, mixed case/numbers)
  // Only match when following common secret variable names
  { name: 'generic_secret', pattern: /\b(?:secret|password|api_key|apikey|token|key)\s*[:=]\s*['"]?[a-zA-Z0-9_\-./+=]{32,}['"]?/gi },
];

// =============================================================================
// Content Redaction
// =============================================================================

/**
 * Redact sensitive data from a string.
 */
function redactString(
  text: string,
  patterns: RedactionPattern[],
  replacement: string,
  stats: Record<string, number>
): string {
  let result = text;

  for (const { name, pattern } of patterns) {
    // Reset regex lastIndex for global patterns
    pattern.lastIndex = 0;

    const matches = result.match(pattern);
    if (matches) {
      stats[name] = (stats[name] || 0) + matches.length;
      result = result.replace(pattern, replacement);
    }
  }

  return result;
}

/**
 * Redact inline node content.
 */
function redactInlineNode(
  node: IRInlineNode,
  patterns: RedactionPattern[],
  replacement: string,
  stats: Record<string, number>
): IRInlineNode {
  switch (node.type) {
    case 'inlineCode':
      return {
        ...node,
        code: redactString((node as IRInlineCode).code, patterns, replacement, stats),
      } as IRInlineCode;

    case 'link':
      const link = node as IRLink;
      return {
        ...link,
        text: redactString(link.text, patterns, replacement, stats),
        // Don't redact URLs - they're structural
      } as IRLink;

    default:
      return node;
  }
}

/**
 * Redact content node recursively.
 */
function redactContentNode(
  node: IRContentNode,
  patterns: RedactionPattern[],
  replacement: string,
  stats: Record<string, number>
): IRContentNode {
  switch (node.type) {
    case 'paragraph':
      const para = node as IRParagraph;
      return {
        ...para,
        text: redactString(para.text, patterns, replacement, stats),
        inlines: para.inlines.map((inline) =>
          redactInlineNode(inline, patterns, replacement, stats)
        ),
      };

    case 'codeBlock':
      const codeBlock = node as IRCodeBlock;
      return {
        ...codeBlock,
        code: redactString(codeBlock.code, patterns, replacement, stats),
      };

    case 'list':
      const list = node as IRList;
      return {
        ...list,
        items: list.items.map((item) => ({
          ...item,
          content: item.content.map((c) =>
            redactContentNode(c, patterns, replacement, stats)
          ),
        })),
      };

    case 'blockquote':
      const blockquote = node as IRBlockquote;
      return {
        ...blockquote,
        content: blockquote.content.map((c) =>
          redactContentNode(c, patterns, replacement, stats)
        ),
      };

    default:
      return node;
  }
}

/**
 * Redact sensitive data from a single packet.
 */
function redactPacket(
  packet: ContextPacket,
  patterns: RedactionPattern[],
  replacement: string,
  stats: Record<string, number>
): ContextPacket {
  const redactedContent = packet.content.map((node) =>
    redactContentNode(node, patterns, replacement, stats)
  );

  return {
    ...packet,
    content: redactedContent,
  };
}

// =============================================================================
// Main Function
// =============================================================================

/**
 * Redact sensitive information from context packets.
 *
 * @param packets Array of context packets to redact
 * @param options Redactor options
 * @returns RedactionResult with redacted packets and statistics
 */
export function redactContent(
  packets: ContextPacket[],
  options?: RedactorOptions
): RedactionResult {
  const replacement = options?.replacement ?? '[REDACTED]';
  const patterns = [
    ...STANDARD_PATTERNS,
    ...(options?.additionalPatterns ?? []),
  ];

  const statsByPattern: Record<string, number> = {};
  let packetsAffected = 0;

  const redactedPackets = packets.map((packet) => {
    const beforeCount = Object.values(statsByPattern).reduce((a, b) => a + b, 0);
    const redacted = redactPacket(packet, patterns, replacement, statsByPattern);
    const afterCount = Object.values(statsByPattern).reduce((a, b) => a + b, 0);

    if (afterCount > beforeCount) {
      packetsAffected++;
    }

    return redacted;
  });

  const totalRedactions = Object.values(statsByPattern).reduce((a, b) => a + b, 0);

  return {
    packets: redactedPackets,
    stats: {
      totalRedactions,
      byPattern: statsByPattern,
      packetsAffected,
    },
  };
}
