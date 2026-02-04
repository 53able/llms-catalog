# Project State: llms-catalog-generator

**Status:** Active
**Current Phase:** Phase 2 - Markdown Extraction (In Progress)
**Last Updated:** 2026-02-04

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-04)

**Core value:** Extractor が抽出した事実を、LLM が読みやすい形に変換する — LLM は編集者であり、事実の創作はしない

**Current focus:** Phase 2 Plan 02 Complete - AST-to-IR transformation with extraction pipeline

## Progress

| Phase | Status | Started | Completed |
|-------|--------|---------|-----------|
| Phase 1: Project Foundation | ✓ Complete | 2026-02-04 | 2026-02-04 |
| Phase 2: Markdown Extraction | In Progress | 2026-02-04 | - |
| Phase 3: Context Indexing | Pending | - | - |
| Phase 4: Context Optimization | Pending | - | - |
| Phase 5: Graceful Degradation | Pending | - | - |
| Phase 6: LLM Editor Integration | Pending | - | - |
| Phase 7: Output Generation | Pending | - | - |
| Phase 8: Quality Assurance & CI | Pending | - | - |

**Progress:** █████░░░░░░░░░░░░░░░ 5/9 plans (Phase 1: 3/3 ✓, Phase 2: 2/? ✓)

## Phase 1 Plans

| Plan | Status | Completed |
|------|--------|-----------|
| 01-01: TypeScript Project Initialization | ✓ Complete | 2026-02-04 |
| 01-02: Configuration & Git Checkout | ✓ Complete | 2026-02-04 |
| 01-03: CLI Entry Point | ✓ Complete | 2026-02-04 |

## Phase 2 Plans

| Plan | Status | Completed |
|------|--------|-----------|
| 02-01: IR Types & Parser Foundation | ✓ Complete | 2026-02-04 |
| 02-02: AST-to-IR Transformation | ✓ Complete | 2026-02-04 |

## Phase 1 Requirements

| Requirement | Status | Notes |
|-------------|--------|-------|
| INFR-01: CLI エントリーポイント | ✓ Complete | Implemented in 01-03 (cli.ts) |
| CONF-01: repos.yaml 定義 | ✓ Complete | Implemented in 01-02 (schema.ts) + 01-03 (repos.yaml) |
| CONF-02: Zod バリデーション | ✓ Complete | Implemented in 01-02 (schema.ts, loader.ts) |
| CONF-03: 環境変数設定 | ✓ Complete | Implemented in 01-02 (env.ts) |
| EXTR-01: Git shallow clone | ✓ Complete | Implemented in 01-02 (checkout.ts) |

## Decisions

| ID | Decision | Reason | Plan |
|----|----------|--------|------|
| esm-first | type: module with NodeNext | Modern Node.js standard | 01-01 |
| result-pattern | Result<T, E> over exceptions | Type-safe error handling | 01-01 |
| simple-git-named | Named import for simple-git | ESM compatibility | 01-02 |
| zod-coerce | z.coerce.number() for env vars | String→number conversion | 01-02 |
| shallow-clone | fetch + reset for updates | Faster than re-clone | 01-02 |
| colored-logger | ANSI colors for log levels | Better terminal visibility | 01-03 |
| tsup-entry | Explicit entry in build script | tsup requires explicit input | 01-03 |
| zod-discriminated | z.discriminatedUnion for IR nodes | Type-safe node validation | 02-01 |
| zod-lazy-recursion | z.lazy() for nested structures | Recursive section/content support | 02-01 |
| fault-isolation | Collect errors in batch parsing | One file failure doesn't stop all | 02-01 |
| recursive-extract-text | Recursive text extraction through nested mdast nodes | Handles emphasis, strong, links inside paragraphs | 02-02 |
| stack-based-hierarchy | Stack-based section building | Efficient O(n) traversal for heading hierarchy | 02-02 |
| preamble-handling | Preamble content prepended to first section | Content before first heading still belongs to document | 02-02 |
| implicit-section | Create implicit section for documents without headings | IRDocument.children requires at least one section | 02-02 |

## Active Work

**Last completed:** 02-02-PLAN.md - AST-to-IR Transformation
- Commits: `adaf016`, `a76f003`, `4cc83bb`
- Files: src/extractor/transformer.ts, src/extractor/section-builder.ts, src/extractor/index.ts

## Session Continuity

Last session: 2026-02-04
Stopped at: Completed 02-02-PLAN.md
Resume file: None

## Blockers

None.

## Notes

Phase 2 Plan 02 complete:
- Node transformers convert all mdast content types to IR nodes
- Section builder creates nested hierarchy from heading levels
- Main extraction pipeline: parse → transform → build → validate → return
- Tested on React.js docs with complex nested sections

Ready for Phase 2 Plan 03 or Phase 3 (Context Indexing).

---
*State updated: 2026-02-04*
