/**
 * ContextBudgeter
 *
 * Enforces token budget constraints on context packets:
 * - Estimates tokens from wordCount × tokensPerWord (default 1.3)
 * - Prioritizes packets by inboundLinkCount (higher = more important)
 * - Excludes lowest-priority packets when over budget
 */

import type { ContextPacket, IndexGraph } from '../indexer/types.js';

// =============================================================================
// Types
// =============================================================================

/** Options for budget enforcement */
export interface BudgetOptions {
  /** Maximum tokens allowed (default: 100000) */
  maxTokens?: number;
  /** Multiplier for word-to-token estimation (default: 1.3) */
  tokensPerWord?: number;
}

/** Result of budget enforcement */
export interface BudgetResult {
  /** Packets that fit within budget (sorted by priority) */
  included: ContextPacket[];
  /** Packets excluded due to budget constraints */
  excluded: ContextPacket[];
  /** Total estimated tokens of included packets */
  totalTokens: number;
  /** Budget utilization as percentage (0-1) */
  budgetUtilization: number;
  /** Statistics for logging */
  stats: {
    /** Total packets before budgeting */
    totalPackets: number;
    /** Number of included packets */
    includedCount: number;
    /** Number of excluded packets */
    excludedCount: number;
    /** Maximum token budget */
    maxTokens: number;
  };
}

// =============================================================================
// Priority Calculation
// =============================================================================

/**
 * Get priority score for a packet based on inbound link count.
 * Higher inbound links = higher priority (more referenced content).
 */
function getPacketPriority(packet: ContextPacket, graph: IndexGraph): number {
  // Try exact packet ID match first
  const node = graph.nodes[packet.id];
  if (node) {
    return node.inboundLinks.length;
  }

  // For split packets (e.g., /doc#section), try parent document
  const baseId = packet.source.documentId;
  const parentNode = graph.nodes[baseId];
  if (parentNode) {
    return parentNode.inboundLinks.length;
  }

  // No match found - lowest priority
  return 0;
}

/**
 * Estimate token count for a packet.
 */
function estimateTokens(packet: ContextPacket, tokensPerWord: number): number {
  return Math.ceil(packet.wordCount * tokensPerWord);
}

// =============================================================================
// Main Function
// =============================================================================

/**
 * Apply token budget constraints to context packets.
 *
 * @param packets Array of context packets to budget
 * @param graph IndexGraph for priority calculation (inboundLinkCount)
 * @param options Budget options
 * @returns BudgetResult with included/excluded packets and statistics
 */
export function applyBudget(
  packets: ContextPacket[],
  graph: IndexGraph,
  options?: BudgetOptions
): BudgetResult {
  const maxTokens = options?.maxTokens ?? 100000;
  const tokensPerWord = options?.tokensPerWord ?? 1.3;

  // Calculate priority and estimated tokens for each packet
  const packetData = packets.map((packet) => ({
    packet,
    priority: getPacketPriority(packet, graph),
    estimatedTokens: estimateTokens(packet, tokensPerWord),
  }));

  // Sort by priority descending (highest priority first)
  // Ties broken by original order (stable sort)
  packetData.sort((a, b) => b.priority - a.priority);

  // Include packets until budget is exhausted
  const included: ContextPacket[] = [];
  const excluded: ContextPacket[] = [];
  let totalTokens = 0;

  for (const { packet, estimatedTokens } of packetData) {
    if (totalTokens + estimatedTokens <= maxTokens) {
      included.push(packet);
      totalTokens += estimatedTokens;
    } else {
      excluded.push(packet);
    }
  }

  const budgetUtilization = maxTokens > 0 ? totalTokens / maxTokens : 0;

  return {
    included,
    excluded,
    totalTokens,
    budgetUtilization,
    stats: {
      totalPackets: packets.length,
      includedCount: included.length,
      excludedCount: excluded.length,
      maxTokens,
    },
  };
}
