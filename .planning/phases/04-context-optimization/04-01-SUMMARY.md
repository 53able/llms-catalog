---
phase: 04-context-optimization
plan: 01
subsystem: optimizer
tags: [token-budget, priority, context-packets]

dependency_graph:
  requires:
    - "03-02: ContextPacket, IndexGraph types"
  provides:
    - "applyBudget function for token budget enforcement"
    - "LLMS_TOKEN_BUDGET environment variable"
  affects:
    - "04-02: Will use applyBudget in optimization pipeline"
    - "06-xx: LLM Editor will consume budgeted packets"

tech_stack:
  added: []
  patterns:
    - "Priority-based exclusion (inboundLinkCount)"
    - "Token estimation from word count (× 1.3)"

key_files:
  created:
    - src/optimizer/budgeter.ts
    - src/optimizer/index.ts
  modified:
    - src/types/config.ts
    - src/config/env.ts

decisions:
  - id: "token-estimation"
    choice: "wordCount × 1.3 for token estimation"
    reason: "Standard approximation for English text tokenization"
  - id: "priority-metric"
    choice: "inboundLinkCount as priority score"
    reason: "Higher inbound links = more referenced = more important content"
  - id: "budget-default"
    choice: "100000 tokens as default budget"
    reason: "Reasonable default for modern LLM context windows"

metrics:
  duration: "~2 minutes"
  completed: "2026-02-05"
---

# Phase 04 Plan 01: ContextBudgeter Foundation Summary

**One-liner:** Token budget enforcement with priority-based packet selection using inboundLinkCount.

## Completed Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Add LLMS_TOKEN_BUDGET to Environment Config | d3b4b95 | src/types/config.ts, src/config/env.ts |
| 2 | Create ContextBudgeter with Priority-Based Exclusion | 7c1c422 | src/optimizer/budgeter.ts, src/optimizer/index.ts |

## Implementation Details

### Task 1: Environment Config

Added `LLMS_TOKEN_BUDGET` to the environment configuration system:

- **EnvConfig interface**: Added `LLMS_TOKEN_BUDGET: number` field
- **Zod schema**: `z.coerce.number().int().min(1000).default(100000)`
- **Minimum**: 1000 tokens (prevents misconfiguration)
- **Default**: 100000 tokens

Also fixed a blocking issue: `internalDomains` was missing from the Repository interface (Rule 3 - Blocking fix).

### Task 2: ContextBudgeter

Created the optimizer module with `applyBudget` function:

**Algorithm:**
1. Calculate estimated tokens for each packet: `wordCount × tokensPerWord` (default 1.3)
2. Get priority from IndexGraph: `node.inboundLinks.length`
3. Sort packets by priority descending (stable sort)
4. Include packets until budget exhausted
5. Return remaining packets as excluded

**Exports:**
- `applyBudget(packets, graph, options?)` - Main function
- `BudgetOptions` - Configuration interface
- `BudgetResult` - Result with included/excluded packets and stats

**BudgetResult structure:**
```typescript
{
  included: ContextPacket[];    // Packets within budget
  excluded: ContextPacket[];    // Low-priority packets removed
  totalTokens: number;          // Sum of included estimates
  budgetUtilization: number;    // 0-1 ratio
  stats: {
    totalPackets: number;
    includedCount: number;
    excludedCount: number;
    maxTokens: number;
  };
}
```

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Fixed missing internalDomains in Repository interface**

- **Found during:** Task 1 verification
- **Issue:** `repo.internalDomains` used in generate.ts but not defined in Repository type
- **Fix:** Added `internalDomains?: string[]` to Repository interface
- **Files modified:** src/types/config.ts
- **Commit:** d3b4b95 (bundled with Task 1)

## Verification Results

- `pnpm typecheck` - ✓ Passes
- `pnpm build` - ✓ Compiles successfully
- `src/types/config.ts` - ✓ Contains LLMS_TOKEN_BUDGET in EnvConfig
- `src/config/env.ts` - ✓ Zod schema includes LLMS_TOKEN_BUDGET with default 100000
- `src/optimizer/budgeter.ts` - ✓ applyBudget function with priority sorting
- `src/optimizer/index.ts` - ✓ Exports applyBudget and types

## Next Phase Readiness

**Ready for:**
- 04-02: Integration with packager pipeline (apply budget after packaging)

**Dependencies satisfied:**
- ContextPacket and IndexGraph types available
- Environment configuration system working
- Optimizer module created with clear exports
