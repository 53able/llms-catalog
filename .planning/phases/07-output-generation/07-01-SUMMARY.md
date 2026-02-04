---
phase: 07-output-generation
plan: 01
subsystem: output
tags: [output, llms-full, optional-content, ir-rendering]

dependency_graph:
  requires:
    - "05-01 (graceful degradation)"
    - "06-02 (llm editor)"
  provides:
    - "optionalCategories config field"
    - "isOptional packet flag"
    - "orderedPacketIds for content ordering"
    - "llms-full.txt content generator"
  affects:
    - "07-02 (CLI integration for full output)"

tech_stack:
  added: []
  patterns:
    - "IR content rendering to Markdown"
    - "Category-based optional content filtering"
    - "Order-preserving content generation"

key_files:
  created:
    - src/output/llms-full-writer.ts
  modified:
    - src/config/schema.ts
    - src/indexer/types.ts
    - src/indexer/packager.ts
    - src/output/llms-txt-writer.ts
    - src/output/index.ts

decisions:
  - id: optional-category-default
    choice: "Default optional categories: contributing, changelog, community, team"
    reason: "Common categories that are usually reference material"
  - id: case-insensitive-match
    choice: "Case-insensitive category matching for isOptional"
    reason: "Directory names may vary in case"
  - id: ir-render-join
    choice: "Double newline between content nodes"
    reason: "Standard Markdown paragraph separation"

metrics:
  duration: "~3 minutes"
  completed: "2026-02-05"
---

# Phase 7 Plan 01: llms-full Content Generator Summary

**One-liner:** Optional content filtering with isOptional flag and llms-full.txt generation using IR content rendering

## Objective Achieved

Implemented llms-full.txt generation capability with optional content filtering:
- Config schema now supports `optionalCategories` per repository
- ContextPacket includes `isOptional` flag based on category matching
- llms-txt-writer returns `orderedPacketIds` for content ordering
- New `llms-full-writer.ts` generates full content in link order

## Tasks Completed

| Task | Name | Commit | Key Changes |
|------|------|--------|-------------|
| 1 | Add optionalCategories config and isOptional flag | 7d1c115 | schema.ts, types.ts, packager.ts |
| 2 | Add orderedPacketIds to llms-txt-writer | 7c14dcf | llms-txt-writer.ts |
| 3 | Create llms-full-writer with IR rendering | 5abe85b | llms-full-writer.ts, index.ts |

## Key Implementation Details

### optionalCategories Config (Task 1)

```typescript
// RepositorySchema
optionalCategories: z.array(z.string()).default(['contributing', 'changelog', 'community', 'team']),
```

### isOptional Flag (Task 1)

Added to ContextPacket interface, set during packaging based on case-insensitive category matching:

```typescript
const isOptional = optionalCategories.some(
  (opt) => opt.toLowerCase() === category.toLowerCase()
);
```

### orderedPacketIds (Task 2)

LlmsTxtResult now includes packet IDs in output order:

```typescript
interface LlmsTxtResult {
  content: string;
  orderedPacketIds: string[];  // For llms-full.txt ordering
  stats: {...};
}
```

### IR Content Rendering (Task 3)

llms-full-writer.ts includes renderers for all IR content node types:
- `renderParagraph` - Plain text output
- `renderCodeBlock` - Fenced code with language
- `renderList` - Ordered/unordered with checkbox support
- `renderTable` - Markdown table with alignments
- `renderBlockquote` - Quoted content

### generateLlmsFull Output Format

```markdown
# {RepoName}

> {description}

---

## /hooks/use-state

{full content}

---

## /hooks/use-effect

{full content}
```

## Verification

- `pnpm typecheck` passes
- `pnpm build` passes
- All IR content node types handled
- Optional filtering works with includeOptional flag

## Deviations from Plan

None - plan executed exactly as written.

## Next Phase Readiness

Ready for 07-02: CLI integration for full output generation.

Dependencies satisfied:
- `generateLlmsFull` exported from output module
- `orderedPacketIds` available from llms-txt generation
- `isOptional` flag on all packets

---

*Summary created: 2026-02-05*
