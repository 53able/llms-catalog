# Phase 6: LLM Editor Integration — Decisions

**Phase Goal:** LLM Editor で要約・表現統一を行い、Subtractive-only editing を強制できる

**Requirements:**
- LLM-01: LLM Editor（gpt-5-nano）で要約・表現統一ができる
- LLM-02: JSON スキーマ出力で LLM の暴走を防止できる
- LLM-03: Subtractive-only editing を強制できる（情報の追加禁止）

---

## Gray Area Decisions

### GA-01: LLM Provider & SDK

**Decision: OpenAI SDK**

- Use `openai` npm package
- ARCHITECTURE.md explicitly mentions "OpenAI Structured Outputs"
- Generic interface deferred to v2+

### GA-02: Model Configuration

**Decision: Configurable via LLMS_MODEL**

- Default: `gpt-4o-mini` (gpt-5-nano is fictional)
- Single model for all operations in v1
- Document supported models in README

### GA-03: JSON Schema Output Strategy

**Decision: OpenAI native response_format**

```typescript
response_format: {
  type: "json_schema",
  json_schema: {
    name: "packet_summary",
    schema: { /* Zod-derived */ }
  }
}
```

- Guarantees schema compliance
- No function calling needed

### GA-04: Subtractive-only Enforcement (LLM-03)

**Decision: Multi-layered approach**

1. **Strong prompt constraint** - System prompt explicitly forbids adding facts
2. **Source citations** - LLM must cite which original text it summarizes
3. **Length validation** - Summary must be shorter than original
4. **Warning log** - Flag suspicious outputs for human review

### GA-05: Rate Limiting & Concurrency

**Decision: p-queue with exponential backoff**

- Use `LLMS_CONCURRENCY` for parallel LLM calls (default: 1)
- Exponential backoff: 1s → 2s → 4s (3 retries)
- Respect 429 rate limit responses

### GA-06: Error Handling Strategy

**Decision: Tiered handling**

| Scenario | Action |
|----------|--------|
| Network/timeout | Retry 3x with backoff |
| Rate limit (429) | Longer backoff |
| Schema validation fail | Warning, use original |
| Persistent failure | Fallback to no-summary |

Never fail entire pipeline due to LLM errors.

### GA-07: Prompt Design

**Decision: Hardcoded in prompts.ts with version**

```typescript
export const PROMPT_VERSION = '1.0.0';

export const SYSTEM_PROMPT = `
You are a technical documentation editor. Your role is STRICTLY SUBTRACTIVE:
- Summarize existing content in 1-2 sentences
- Unify terminology and expression style  
- You MUST NOT add any facts, examples, or information not present in the source

For each section, provide:
1. A concise summary derived ONLY from the provided content
2. Key points as bullet list
3. Source citations showing which text you summarized
`;
```

### GA-08: LLM Output Schema

**Decision: Structured output with citations**

```typescript
interface LLMPacketOutput {
  summary: string;              // 1-2 sentences
  keyPoints: string[];          // 3-5 bullet points max
  sourceReferences: string[];   // Original text citations
}
```

### GA-09: Token Management

**Decision: Use gpt-tokenizer for estimation**

- Max input: 80% of model limit (safety margin)
- Skip LLM if packet exceeds limit (use original)
- Add `gpt-tokenizer` dependency

### GA-10: Caching LLM Outputs

**Decision: Yes, with composite key**

```typescript
cacheKey = hash(packetContent + PROMPT_VERSION + LLMS_MODEL)
```

Store in `.cache/{repo}/llm-cache.json`

### GA-11: New Environment Variables

**Decision: Add required config**

| Variable | Default | Required |
|----------|---------|----------|
| `LLMS_API_KEY` | - | Yes (or OPENAI_API_KEY) |
| `LLMS_MAX_RETRIES` | 3 | No |
| `LLMS_TIMEOUT_MS` | 30000 | No |

---

## Success Criteria Mapping

| Criterion | Implementation |
|-----------|----------------|
| 1-2 文の要約が生成される | LLMPacketOutput.summary (structured output) |
| LLM 出力が JSON スキーマに従う | response_format + Zod validation |
| 抽出していない情報が含まれない | Prompt constraint + sourceReferences + length check |
| 表現が統一される | Prompt instruction + consistent terminology |

---

## Implementation Structure

```
src/llm/
├── index.ts           # Module exports
├── client.ts          # OpenAI client wrapper
├── prompts.ts         # Prompt templates + version
├── schemas.ts         # Zod schemas for LLM I/O
├── editor.ts          # Main editing logic (batch processing)
└── types.ts           # TypeScript interfaces
```

---

*Decisions finalized: 2026-02-05*
