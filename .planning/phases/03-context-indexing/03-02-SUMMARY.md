---
phase: 03-context-indexing
plan: 02
subsystem: indexer
tags: [packager, context-packets, document-splitting, cli, persistence]

dependency-graph:
  requires:
    - "03-01: IndexGraph types and builder"
    - "02-03: IR persistence to .cache/{repo}/ir.json"
  provides:
    - "packageContext function for IR→packet conversion"
    - "Persisted index-graph.json and packets.json"
  affects:
    - "03-03: Index persistence enhancements"
    - "Phase 4: Context optimization pipeline"

tech-stack:
  added: []
  patterns:
    - "1 document = 1 packet (unless split)"
    - "h2/h3 recursive splitting for large documents"
    - "Link metadata extraction (internal/external)"

key-files:
  created:
    - src/indexer/packager.ts
  modified:
    - src/indexer/index.ts
    - src/commands/generate.ts

decisions:
  - id: threshold-5000
    decision: "5000 words as default split threshold"
    reason: "Balance between packet granularity and context coherence"
  - id: recursive-split
    decision: "Max 2 levels of splitting (h2 → h3)"
    reason: "Avoid over-fragmentation, warn if h3 still exceeds"
  - id: intro-content-packet
    decision: "Create separate packet for document intro content"
    reason: "Content before first h2 shouldn't be lost when splitting"

metrics:
  duration: "2m 31s"
  completed: "2026-02-04"
---

# Phase 3 Plan 02: ContextPackager and CLI Integration Summary

**One-liner:** Intelligent document-to-packet conversion with h2/h3 splitting, CLI integration, and JSON persistence

## What Was Built

### Task 1: ContextPackager with Document Splitting

Created `src/indexer/packager.ts` with:

- **packageContext()** function: Converts IR documents to ContextPackets
- **Document splitting logic**:
  - Documents > 5000 words split at h2 level
  - h2 sections still exceeding threshold split at h3
  - Intro content (before first heading) preserved as separate packet
- **Link metadata extraction**: Internal (node IDs) and external (URLs) separated
- **Content flattening**: Recursive collection of section + subsection content

Exports:
```typescript
export interface PackageOptions {
  splitThreshold?: number;      // Default: 5000
  includeExternalLinks?: boolean; // Default: true
}

export interface PackageResult {
  packets: ContextPacket[];
  stats: {
    totalPackets: number;
    splitDocuments: number;
    totalWordCount: number;
    averagePacketSize: number;
  };
}

export function packageContext(
  ir: IRDocument,
  graph: IndexGraph,
  options?: PackageOptions
): PackageResult
```

### Task 2: CLI Integration and Persistence

Extended `src/commands/generate.ts`:

- **Pipeline extension**: buildGraph → packageContext → persist
- **Stats logging**: Documents, sections, links, packets, splits, average size
- **JSON persistence**:
  - `.cache/{repo}/index-graph.json` - Full graph structure
  - `.cache/{repo}/packets.json` - Array of ContextPackets

## Verification Results

```
react:
  Files: 152/152
  Words: 66,244
  Sections: 2835
  IR: .cache/react/ir.json
  Index Graph: .cache/react/index-graph.json (152 docs, 2379 sections)
  Packets: .cache/react/packets.json (709 packets, 1 split)
```

Key metrics:
- 152 documents processed
- 1 large document split (AttributeTableSnapshot: 56,687 words → 558 packets)
- 709 total packets generated
- 39 unresolved links logged (external references, anchor-only links)

## Commits

| Hash | Description |
|------|-------------|
| `b68334c` | feat(03-02): ContextPackager with document splitting |
| `8bfd307` | feat(03-02): CLI integration and persistence |

## Deviations from Plan

None - plan executed exactly as written.

## Decisions Made

1. **threshold-5000**: 5000 words as default threshold - balances packet granularity with context coherence
2. **recursive-split**: Max 2 levels of splitting to avoid over-fragmentation; warns if h3 still exceeds
3. **intro-content-packet**: Content before first h2 becomes separate packet when document is split

## Test Evidence

```bash
$ ls -la .cache/react/index-graph.json .cache/react/packets.json
-rw-r--r--  1221550 Feb  5 01:13 .cache/react/index-graph.json
-rw-r--r--  8991960 Feb  5 01:13 .cache/react/packets.json

$ node -e "const g = require('./.cache/react/index-graph.json'); console.log('Nodes:', Object.keys(g.nodes).length)"
Nodes: 2531

$ node -e "const p = require('./.cache/react/packets.json'); console.log('Packets:', p.length)"
Packets: 709
```

## Next Phase Readiness

**Phase 3 Plan 03 (Index Persistence)** can proceed:
- Both JSON files persisted and human-readable
- Structure validated via JSON parsing
- Ready for loading/querying in subsequent plans

**Phase 4 (Context Optimization)** has inputs ready:
- `packets.json` contains all ContextPackets
- Token budget can be applied to packet selection
- Link metadata available for context expansion

---
*Summary generated: 2026-02-04*
