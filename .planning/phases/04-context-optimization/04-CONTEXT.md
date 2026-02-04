# Phase 4: Context Optimization — Decisions

**Phase Goal:** トークン予算内にコンテキストを収め、機密情報を除去できる

**Requirements:**
- CTXT-03: ContextBudgeter でトークン予算内に収められる
- CTXT-04: 機密情報（API キー等）を Redactor で除去できる

---

## Gray Area Decisions

### GA-01: Token Counting Method

**Decision: Word-based estimate (words × 1.3)**

- Reuses existing `wordCount` from ContextPacket
- No new dependencies (aligns with project philosophy)
- ~10-15% margin of error is acceptable for budget enforcement
- Over-estimation is safer than under-estimation

### GA-02: Budget Allocation Strategy

**Decision: Global budget with priority-based exclusion**

- Single `LLMS_TOKEN_BUDGET` env var (default: 100,000 tokens)
- When over budget, exclude lowest-priority packets
- Category information available for future refinement

### GA-03: Priority Scoring Criteria

**Decision: inboundLinkCount-based priority**

- Higher `inboundLinkCount` = higher priority (more referenced)
- Objective metric already computed in IndexGraph
- Ties broken by document order (implicit positional priority)
- Simple and explainable heuristic

### GA-04: Redaction Pattern Scope

**Decision: Standard patterns**

Patterns to detect:
```
*_API_KEY=*, *_SECRET=*, *_TOKEN=*
AKIA[0-9A-Z]{16}                     (AWS Access Key)
[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}  (JWT)
-----BEGIN (RSA|DSA|EC|OPENSSH) PRIVATE KEY-----
ghp_[a-zA-Z0-9]{36}                  (GitHub PAT)
```

Covers common cases with low false-positive risk.

### GA-05: Redaction Mode

**Decision: Mask with `[REDACTED]`**

- Preserves instructional context (`OPENAI_API_KEY=[REDACTED]`)
- LLM consumers understand redaction markers
- Simple regex replacement

### GA-06: Budget Configuration

**Decision: `LLMS_TOKEN_BUDGET` env var**

- Consistent with existing `LLMS_*` naming convention
- Default: 100,000 tokens (fits Claude/GPT-4 context windows)
- Internal conversion: `estimatedTokens = wordCount × 1.3`

---

## Additional Decisions

### Default Budget Value

**Decision: 100,000 tokens**

- Fits modern LLM context windows (128k Claude, 128k GPT-4)
- Leaves room for user prompts and system messages
- Users can override with `LLMS_TOKEN_BUDGET=32000` for smaller models

### Redaction Logging

**Decision: Log redactions for audit**

- Log pattern matches at INFO level for debugging
- Include count per pattern in stats output
- Helps users verify redaction is working

### Empty Packet Handling

**Decision: Exclude empty packets after redaction**

- If a packet becomes empty after redaction, exclude it entirely
- Log warning when this occurs

---

## Interface Design

```typescript
// ContextBudgeter
interface BudgetOptions {
  maxTokens: number;           // From LLMS_TOKEN_BUDGET (default: 100000)
  tokensPerWord: number;       // Default: 1.3
}

interface BudgetResult {
  included: ContextPacket[];
  excluded: ContextPacket[];
  totalTokens: number;
  budgetUtilization: number;   // 0-1 percentage
}

// Redactor
interface RedactorOptions {
  patterns: RegExp[];
  replacement: string;         // Default: '[REDACTED]'
}

interface RedactionStats {
  totalRedactions: number;
  byPattern: Record<string, number>;
}
```

---

## Success Criteria Mapping

| Criterion | Implementation |
|-----------|----------------|
| 各パケットのトークン数が計算・表示される | `wordCount × 1.3` で推定、stats に表示 |
| 予算超過時に優先度の低いコンテンツが除外される | `inboundLinkCount` ベースで優先度判定 |
| `OPENAI_API_KEY` のようなパターンが検出・除去される | Standard patterns + `[REDACTED]` マスク |

---

*Decisions finalized: 2026-02-05*
