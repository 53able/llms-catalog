# Phase 8: Quality Assurance & CI — Decisions

**Phase Goal:** GitHub Actions で自動ビルドし、再現可能な出力を保証できる

**Requirements:**
- INFR-02: GitHub Actions で自動ビルドできる
- INFR-03: 再実行しても差分が安定している（決定論的生成）

---

## Gray Area Decisions

### GA-01: LLM in CI

**Decision: Always use LLMS_SKIP_LLM=true**

- No API costs
- Deterministic output guaranteed
- Faster CI runs
- LLM summaries are optional enhancement, not core functionality

### GA-02: Workflow Triggers

**Decision: Push to main + PR**

```yaml
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
```

- PR: Lint/typecheck only (fast validation)
- Push to main: Full generation + deployment

### GA-03: Test Strategy for v1

**Decision: Smoke test only (no Vitest)**

1. `pnpm typecheck` - Type checking
2. `pnpm build` - TypeScript compilation
3. Full generation with `LLMS_SKIP_LLM=true`

Unit tests deferred to post-v1.

### GA-04: Determinism Verification

**Decision: Trust skip-LLM mode is deterministic**

- File system ordering already handled (sorted in discovery.ts)
- No timestamps in output files
- LLM is the only non-deterministic source → skipped

Optional future enhancement: Run twice and diff.

### GA-05: GitHub Pages Content

**Decision: Raw output/ directory with index.html wrapper**

```
output/
├── index.html        # Root listing of all repos
├── react/
│   ├── llms.txt
│   ├── llms-full.txt
│   ├── llms-full-optional.txt
│   └── index.md
```

index.html links to each repo's files.

### GA-06: CI Environment

**Decision: Node 20 + pnpm latest**

```yaml
- uses: actions/setup-node@v4
  with:
    node-version: '20'
- uses: pnpm/action-setup@v4
```

No `OPENAI_API_KEY` secret required (LLMS_SKIP_LLM=true).

---

## Success Criteria Mapping

| Criterion | Implementation |
|-----------|----------------|
| Push 時に自動ビルド | GitHub Actions workflow on push |
| 同一入力で同一出力 | LLMS_SKIP_LLM=true for determinism |
| GitHub Pages デプロイ | peaceiris/actions-gh-pages |

---

## Workflow Structure

```yaml
# .github/workflows/ci.yml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - checkout
      - setup-node + pnpm
      - pnpm install
      - pnpm typecheck
      - pnpm build

  generate:
    needs: build
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    env:
      LLMS_SKIP_LLM: 'true'
    steps:
      - generate
      - create index.html
      - deploy to gh-pages
```

---

*Decisions finalized: 2026-02-05*
