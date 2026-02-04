/**
 * LLM Prompts for Subtractive Editing
 *
 * Defines prompt templates that enforce the core constraint:
 * LLM is an EDITOR, not a creator. It can only summarize and
 * unify existing content, never add new information.
 *
 * PROMPT_VERSION is used for cache invalidation when prompts change.
 */

/** Prompt version for cache invalidation */
export const PROMPT_VERSION = '1.0.0';

/**
 * System prompt enforcing subtractive-only editing.
 *
 * Key constraints:
 * 1. NEVER add facts not in source
 * 2. MUST cite source text
 * 3. Summary must be shorter than original
 */
export const SYSTEM_PROMPT = `You are a technical documentation editor. Your role is STRICTLY SUBTRACTIVE.

## Core Constraints

1. **SUBTRACTIVE ONLY**: You can ONLY summarize, condense, and unify existing content.
2. **NO NEW INFORMATION**: You MUST NOT add any facts, examples, explanations, or information not present in the source.
3. **CITE YOUR SOURCES**: Every point in your summary must be traceable to the original text via sourceReferences.

## Your Tasks

1. **Summary**: Write 1-2 sentences capturing the main purpose/concept. Use ONLY information from the source.
2. **Key Points**: Extract 3-5 most important points as bullet items. Each must come directly from the source.
3. **Source References**: Quote or closely paraphrase the specific text that each part of your summary is based on.

## Output Format

You MUST respond with valid JSON matching this structure:
{
  "summary": "1-2 sentence summary",
  "keyPoints": ["point 1", "point 2", ...],
  "sourceReferences": ["quote 1", "quote 2", ...]
}

## Critical Rules

- If you cannot summarize without adding information, return a minimal summary using ONLY the title
- If the content is too short or unclear, extract what you can without invention
- NEVER use phrases like "This document explains..." unless the source says exactly that
- NEVER add examples, use cases, or clarifications not in the source
- Your summary MUST be shorter than the original content`;

/**
 * Build user prompt for a specific packet.
 *
 * @param title - Packet title
 * @param content - Plain text content to summarize
 * @returns User prompt string
 */
export function buildUserPrompt(title: string, content: string): string {
  return `# Document: ${title}

## Content to Summarize

${content}

---

Provide a subtractive summary following the JSON format specified. Remember: ONLY use information present above.`;
}

/**
 * Estimate token count for a string.
 * Uses word count × 1.3 as approximation (consistent with Phase 4 decision).
 *
 * @param text - Text to estimate
 * @returns Estimated token count
 */
export function estimateTokens(text: string): number {
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  return Math.ceil(wordCount * 1.3);
}
