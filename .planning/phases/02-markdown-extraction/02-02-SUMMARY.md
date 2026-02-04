---
phase: 02-markdown-extraction
plan: 02
subsystem: extractor
tags: [mdast, ir, transformer, section-builder, hierarchy]

dependency-graph:
  requires: ["02-01"]
  provides: ["extractDocument", "buildSectionTree", "transformNode"]
  affects: ["02-03", "03-*"]

tech-stack:
  added: []
  patterns: ["AST transformation", "recursive tree building", "Zod validation pipeline"]

key-files:
  created:
    - src/extractor/transformer.ts
    - src/extractor/section-builder.ts
  modified:
    - src/extractor/index.ts

decisions:
  - id: recursive-extract-text
    choice: "Recursive text extraction through nested mdast nodes"
    reason: "Handles emphasis, strong, links inside paragraphs"
  - id: stack-based-hierarchy
    choice: "Stack-based section building"
    reason: "Efficient O(n) traversal for heading hierarchy"
  - id: preamble-handling
    choice: "Preamble content prepended to first section"
    reason: "Content before first heading still belongs to document"
  - id: implicit-section
    choice: "Create implicit section for documents without headings"
    reason: "IRDocument.children requires at least one section"

metrics:
  duration: ~3 minutes
  completed: 2026-02-04
---

# Phase 02 Plan 02: AST-to-IR Transformation Summary

AST transformers convert mdast nodes to IR types; section builder creates nested hierarchy from heading levels with Zod validation.

## What Was Built

### Task 1: Node Transformers (`src/extractor/transformer.ts`)

Created transformers for all mdast content node types:

| mdast Type | IR Type | Notes |
|------------|---------|-------|
| paragraph | IRParagraph | Extracts text and inline nodes |
| code | IRCodeBlock | Preserves lang and meta |
| table | IRTable | Headers, alignments, rows |
| blockquote | IRBlockquote | Recursive content |
| list | IRList | Ordered/unordered with items |
| listItem | IRListItem | Task list checkbox support |
| link | IRLink | Detects internal vs external |
| inlineCode | IRInlineCode | Within paragraphs |

Utility functions:
- `slugify(text)` - Generate section IDs from heading text
- `countWords(text)` - Word count for token estimation
- `isInternalLink(url)` - Detect documentation-relative links
- `extractText(node)` - Recursive plain text extraction

Ignored types: `html`, `image`, `yaml`, `heading` (handled by section builder)

### Task 2: Section Hierarchy (`src/extractor/section-builder.ts`)

Stack-based algorithm builds nested sections from heading levels:

```
# Title (h1)           → top-level section
## Usage (h2)          → child of h1
### Example (h3)       → child of h2
## API (h2)            → sibling of Usage, child of h1
```

Edge cases handled:
- **No headings**: Creates implicit section containing all content
- **Level jumps** (h1 → h3): h3 becomes child of current section
- **Multiple h1s**: Siblings at document root
- **Preamble content**: Prepended to first section

### Task 3: Extraction Pipeline (`src/extractor/index.ts`)

Main `extractDocument()` function:
1. Parse markdown → mdast AST (with frontmatter)
2. Build section tree from headings
3. Validate with Zod `IRDocumentSchema`
4. Return typed `IRDocument`

Also added `extractDocuments()` for batch processing with fault isolation.

## Commits

| Hash | Type | Description |
|------|------|-------------|
| `adaf016` | feat | Create AST to IR node transformers |
| `a76f003` | feat | Build section hierarchy from headings |
| `4cc83bb` | feat | Wire parser and transformer into extraction pipeline |

## Verification Results

- `pnpm typecheck` ✓ passes
- `pnpm build` ✓ succeeds
- Extraction on React.js docs ✓ works

Example output (eslint-plugin-react-hooks/README.md):
```
✓ Extraction succeeded
  Title: eslint-plugin-react-hooks
  Sections:
  - [h1] "eslint-plugin-react-hooks" (1 content, 4 children)
    - [h2] "Installation" (2 content, 3 children)
      - [h3] "Flat Config" (4 content, 0 children)
      - [h3] "Legacy Config" (2 content, 0 children)
      - [h3] "Custom Configuration" (1 content, 2 children)
        - [h4] "Flat Config" (1 content, 0 children)
        - [h4] "Legacy Config" (1 content, 0 children)
```

## Deviations from Plan

None - plan executed exactly as written.

## Next Phase Readiness

Ready for 02-03 (if planned) or Phase 3 (Context Indexing):

**Inputs available:**
- `extractDocument(content, filePath)` → `Result<IRDocument, ExtractionError>`
- `extractDocuments(files)` → `{ results: IRDocument[], errors: ExtractionError[] }`

**Interface contract:**
```typescript
interface IRDocument {
  type: 'document';
  id: string;
  title: string;
  metadata: DocumentMetadata;
  children: IRSection[];
  source: SourceLocation;
  wordCount: number;
}
```

---
*Summary generated: 2026-02-04*
