---
phase: 02-markdown-extraction
plan: 04
subsystem: extractor
tags: [link-classification, domain-matching, config, zod]

# Dependency graph
requires:
  - phase: 02-markdown-extraction
    provides: Link extraction in transformer and section-builder
provides:
  - internalDomains config field for absolute URL classification
  - Domain-aware isInternalLink function
  - Pipeline threading of internalDomains from config to link classification
affects: [03-context-indexing, link-resolution]

# Tech tracking
tech-stack:
  added: []
  patterns: [domain-based-link-classification, config-threading]

key-files:
  modified:
    - src/config/schema.ts
    - src/extractor/transformer.ts
    - src/extractor/section-builder.ts
    - src/extractor/index.ts
    - src/extractor/tree-builder.ts
    - src/commands/generate.ts
    - repos.yaml

key-decisions:
  - "Domain matching includes exact match and subdomain (hostname === domain || hostname.endsWith('.' + domain))"
  - "Skip normalization for absolute URLs to preserve domain-based internal links"

patterns-established:
  - "Config threading: Pass optional parameters through extraction pipeline from config to leaf transformers"
  - "Domain-based internal links: Absolute URLs can be internal if domain matches config"

# Metrics
duration: 5min
completed: 2026-02-04
---

# Phase 02 Plan 04: Internal Domains Gap Closure Summary

**Domain-aware link classification allowing absolute URLs (https://react.dev/*) to be classified as internal links via internalDomains config**

## Performance

- **Duration:** 5 min
- **Started:** 2026-02-04T16:30:59Z
- **Completed:** 2026-02-04T16:35:42Z
- **Tasks:** 3/3
- **Files modified:** 7

## Accomplishments
- Added `internalDomains` optional config field to classify absolute URLs as internal
- Updated transformer with domain-aware link detection (exact match and subdomain support)
- Threaded internalDomains through entire extraction pipeline
- Fixed link normalization to skip absolute URLs
- Increased internal link count from 39 to 89 (50 react.dev URLs now classified as internal)

## Task Commits

Each task was committed atomically:

1. **Task 1: Add internalDomains to config schema and repos.yaml** - `9269688` (fix)
2. **Task 2: Update transformer with domain-aware link detection** - `32965ed` (fix)
3. **Task 3: Thread internalDomains through extraction pipeline** - `d68dcf6` (fix)

## Files Created/Modified
- `src/config/schema.ts` - Added internalDomains z.array(z.string()).default([]) to RepositorySchema
- `src/extractor/transformer.ts` - Domain-aware isInternalLink, threading through all transform functions
- `src/extractor/section-builder.ts` - Accept and pass internalDomains to transformNode
- `src/extractor/index.ts` - Accept internalDomains in extractDocument, pass to buildSectionTree
- `src/extractor/tree-builder.ts` - Added internalDomains to BuildOptions, thread to extractDocument, skip absolute URLs in normalization
- `src/commands/generate.ts` - Pass repo.internalDomains to buildDocumentTree
- `repos.yaml` - Added internalDomains: [react.dev] for react repository

## Decisions Made
- **Domain matching logic:** Exact hostname match OR subdomain match (e.g., docs.react.dev matches react.dev)
- **Skip URL normalization for absolute URLs:** Internal domain links retain their original URL format (not converted to relative paths)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Fixed normalizeInternalLink for absolute URLs**
- **Found during:** Task 3 verification
- **Issue:** Domain-based internal links (https://react.dev/...) were being incorrectly normalized as relative paths, producing invalid paths like `Users/tadano-go/reps/ContextForge/https:/react.dev/...`
- **Fix:** Added check to skip normalization for URLs matching `^(https?:)?\/\/`
- **Files modified:** src/extractor/tree-builder.ts
- **Verification:** Regenerated IR, warnings now show "Invalid link format" instead of malformed paths
- **Committed in:** d68dcf6 (Task 3 commit amended)

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** Auto-fix necessary for correct link handling. No scope creep.

## Issues Encountered
None - plan executed smoothly after blocking fix.

## User Setup Required
None - no external service configuration required.

## Verification Results
- `npm run build` - Passes
- Internal links in IR: 89 (up from 39)
- react.dev URLs with isInternal: true: 50
- Sample confirms: `https://react.dev/blog/2025/10/01/react-19-2` → `isInternal: true`

## Next Phase Readiness
- Link classification now respects configured internal domains
- Index graph shows improved link statistics
- Ready for Phase 3 continuation (Index Persistence)

---
*Phase: 02-markdown-extraction*
*Completed: 2026-02-04*
