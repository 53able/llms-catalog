# Project State: llms-catalog-generator

**Status:** Complete
**Current Phase:** Phase 8 - Quality Assurance & CI (Complete)
**Last Updated:** 2026-02-05

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-04)

**Core value:** Extractor が抽出した事実を、LLM が読みやすい形に変換する — LLM は編集者であり、事実の創作はしない

**Current focus:** Project Complete - All phases implemented

## Progress

| Phase | Status | Started | Completed |
|-------|--------|---------|-----------|
| Phase 1: Project Foundation | ✓ Complete | 2026-02-04 | 2026-02-04 |
| Phase 2: Markdown Extraction | ✓ Complete | 2026-02-04 | 2026-02-04 |
| Phase 3: Context Indexing | ✓ Complete | 2026-02-04 | 2026-02-05 |
| Phase 4: Context Optimization | ✓ Complete | 2026-02-05 | 2026-02-05 |
| Phase 5: Graceful Degradation | ✓ Complete | 2026-02-05 | 2026-02-05 |
| Phase 6: LLM Editor Integration | ✓ Complete | 2026-02-05 | 2026-02-05 |
| Phase 7: Output Generation | ✓ Complete | 2026-02-05 | 2026-02-05 |
| Phase 8: Quality Assurance & CI | ✓ Complete | 2026-02-05 | 2026-02-05 |

**Progress:** ████████████████████ 17/17 plans (Phase 1: 3/3 ✓, Phase 2: 4/4 ✓, Phase 3: 2/2 ✓, Phase 4: 2/2 ✓, Phase 5: 1/1 ✓, Phase 6: 2/2 ✓, Phase 7: 2/2 ✓, Phase 8: 1/1 ✓)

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
| 02-03: Multi-File Extraction Pipeline | ✓ Complete | 2026-02-04 |
| 02-04: Internal Domains Gap Closure | ✓ Complete | 2026-02-04 |

## Phase 3 Plans

| Plan | Status | Completed |
|------|--------|-----------|
| 03-01: IndexGraph Foundation | ✓ Complete | 2026-02-04 |
| 03-02: ContextPackager & CLI Integration | ✓ Complete | 2026-02-04 |

## Phase 4 Plans

| Plan | Status | Completed |
|------|--------|-----------|
| 04-01: ContextBudgeter Foundation | ✓ Complete | 2026-02-05 |
| 04-02: Redactor & CLI Integration | ✓ Complete | 2026-02-05 |

## Phase 5 Plans

| Plan | Status | Completed |
|------|--------|-----------|
| 05-01: Graceful Degradation (LLM-04) | ✓ Complete | 2026-02-05 |

## Phase 6 Plans

| Plan | Status | Completed |
|------|--------|-----------|
| 06-01: LLM Client Foundation | ✓ Complete | 2026-02-05 |
| 06-02: Caching & Batch Processing | ✓ Complete | 2026-02-05 |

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
| kebab-slugify | camelCase/PascalCase to kebab-case slug conversion | URL-friendly slugs for file paths | 02-03 |
| index-first-ordering | index.md files sorted before other files in each directory | Ensure root content processed first | 02-03 |
| threshold-early-abort | 50% failure threshold aborts processing early | Detect systemic issues quickly | 02-03 |
| ir-json-persistence | Persist IR to .cache/{repo}/ir.json | Enable Phase 3 consumption and debugging | 02-03 |
| zod-record | z.record() over Map for IndexGraph | JSON serialization requirement | 03-01 |
| doc-section-types | Separate document/section node types | Enables granular traversal while maintaining hierarchy | 03-01 |
| links-to-documents | Links attributed to document nodes | Simplifies graph traversal | 03-01 |
| threshold-5000 | 5000 words as default split threshold | Balance packet granularity and context coherence | 03-02 |
| recursive-split | Max 2 levels of splitting (h2 → h3) | Avoid over-fragmentation, warn if h3 still exceeds | 03-02 |
| intro-content-packet | Separate packet for document intro content | Content before first h2 shouldn't be lost when splitting | 03-02 |
| domain-link-match | Domain matching: exact or subdomain | hostname === domain OR hostname.endsWith('.' + domain) | 02-04 |
| skip-absolute-normalization | Skip normalization for absolute URLs | Domain-based internal links retain original URL format | 02-04 |
| token-estimation | wordCount × 1.3 for token estimation | Standard approximation for English text tokenization | 04-01 |
| priority-metric | inboundLinkCount as priority score | Higher inbound links = more referenced = more important | 04-01 |
| budget-default | 100000 tokens as default budget | Reasonable default for modern LLM context windows | 04-01 |
| standard-patterns | 7 regex patterns for sensitive data | AWS, GitHub PAT, JWT, private keys, env secrets, Slack | 04-02 |
| recursive-redaction | Traverse all IR content nodes | Handle nested lists, blockquotes, inline code | 04-02 |
| redact-after-budget | Process only included packets | Efficiency - don't redact excluded content | 04-02 |
| skip-llm-coerce | z.coerce.boolean() for LLMS_SKIP_LLM | Handles string env vars ("true", "1" → true) | 05-01 |
| packet-title-desc | Packet titles as link descriptions | Redundant but provides minimal context | 05-01 |
| category-sort-general | Category alphabetical sort, General last | User-friendly output organization | 05-01 |
| gpt-4o-mini-default | gpt-4o-mini as default model | Balance of speed, cost, and quality | 06-01 |
| json-schema-strict | JSON schema with strict: true | Guarantees LLM output structure | 06-01 |
| prompt-versioning | PROMPT_VERSION for cache invalidation | Invalidate cache when prompts change | 06-01 |
| gpt-tokenizer | gpt-tokenizer for token counting | Accurate token counts vs estimation | 06-01 |
| sha256-cache-key | SHA256(content + promptVersion + model) for cache keys | Invalidates cache on content, prompt, or model change | 06-02 |
| p-queue-concurrency | p-queue for batch processing concurrency | Clean queue management vs manual Promise.all | 06-02 |
| recursive-content-extract | Recursive extraction for nested IR structures | Handles lists and blockquotes with nested content | 06-02 |
| optional-category-default | Default optional: contributing, changelog, community, team | Common reference material categories | 07-01 |
| case-insensitive-match | Case-insensitive category matching for isOptional | Directory names may vary in case | 07-01 |
| ir-render-join | Double newline between content nodes | Standard Markdown paragraph separation | 07-01 |

## Phase 7 Plans

| Plan | Status | Completed |
|------|--------|-----------|
| 07-01: llms-full Content Generator | ✓ Complete | 2026-02-05 |
| 07-02: CLI Integration | ✓ Complete | 2026-02-05 |

## Phase 8 Plans

| Plan | Status | Completed |
|------|--------|-----------|
| 08-01: CI/CD Pipeline | ✓ Complete | 2026-02-05 |

## Active Work

**Last completed:** 08-01-PLAN.md - CI/CD Pipeline
- Commits: `f214eae`, `e1f4975`
- Files: .github/workflows/ci.yml, scripts/generate-index.ts

## Session Continuity

Last session: 2026-02-05
Stopped at: Completed 08-01-PLAN.md (Phase 8 Complete - Project Complete)
Resume file: None

## Blockers

None.

## Notes

Phase 8 Complete - Quality Assurance & CI:
- GitHub Actions workflow with build and generate jobs
- LLMS_SKIP_LLM=true for deterministic builds
- GitHub Pages deployment with proper permissions
- Index HTML generator for navigation
- All verification passed locally

PROJECT COMPLETE:
- All 8 phases completed (17/17 plans)
- Infrastructure requirements satisfied (INFR-02, INFR-03)
- Ready for production use

---
*State updated: 2026-02-05*
