# Phase 7: Output Generation — Decisions

**Phase Goal:** llms.txt 3層出力を生成できる

**Requirements:**
- OUTP-01: llms.txt（発見・誘導用）を仕様準拠で生成できる
- OUTP-02: llms-full.txt（一括読込用）を生成できる
- OUTP-03: llms-full-optional.txt（完全版）を生成できる
- OUTP-04: llms-full.txt が llms.txt のリンク順に結合されている
- OUTP-05: Optional コンテンツが llms-full.txt から除外されている
- OUTP-06: Markdown ドキュメント（index.md, api/*.md）を生成できる

---

## Gray Area Decisions

### GA-01: Optional Content Marking

**Decision: Category-based with config override**

Default optional categories: `["contributing", "changelog", "community", "team"]`

```yaml
# repos.yaml
react:
  optionalCategories: ["contributing", "changelog"]  # override
```

Add `isOptional: boolean` to ContextPacket.

### GA-02: Size Limits (2MB / 5MB)

**Decision: Soft warning, generate anyway**

- llms-full.txt: 2MB (2,097,152 bytes)
- llms-full-optional.txt: 5MB (5,242,880 bytes)
- Log warning if exceeded, but still output
- Users can add `--strict-size` in future for CI

### GA-03: Content Ordering in llms-full.txt

**Decision: Preserve llms.txt link order**

```typescript
interface LlmsTxtResult {
  content: string;
  orderedPacketIds: string[];  // For llms-full.txt
  stats: {...};
}
```

llms-full.txt content follows exact order from llms.txt links.

### GA-04: Markdown Document Format (OUTP-06)

**Decision: index.md only for v1**

```markdown
# React Documentation

> React is a JavaScript library for building user interfaces

## Contents

- [Hooks](/hooks) — 12 pages
- [Reference](/reference) — 45 pages

## Quick Links

- [useState](/hooks/use-state)
- [useEffect](/hooks/use-effect)
```

Defer `api/*.md` to v1.x for scope control.

### GA-05: llms-full.txt Content Format

**Decision: Markdown with safe delimiters**

```markdown
# React Documentation

> React is a JavaScript library for building user interfaces

---

## /hooks/use-state

useState is a React Hook...

[full content here...]

---

## /hooks/use-effect

useEffect is a React Hook...
```

Uses `---` + `## /path` as clear separators.

---

## Success Criteria Mapping

| Criterion | Implementation |
|-----------|----------------|
| llms.txt リンク一覧 | Phase 5 で実装済み、強化 |
| llms-full.txt ≤ 2MB | Full content writer + size check |
| llms-full-optional.txt ≤ 5MB | Include optional packets |
| llms-full.txt がリンク順 | orderedPacketIds で順序保持 |
| Optional 除外 | isOptional flag で判定 |
| Markdown 生成 | index.md のみ v1 |

---

## Implementation Files

```
src/output/
├── llms-txt-writer.ts      # Update: return orderedPacketIds
├── llms-full-writer.ts     # NEW: llms-full.txt generator
├── index-md-writer.ts      # NEW: index.md generator
└── index.ts                # Update exports
```

---

*Decisions finalized: 2026-02-05*
