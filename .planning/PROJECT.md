# llms-catalog-generator

## What This Is

複数の OSS（~100件）の公開 API / SDK ドキュメントを収集・正規化し、LLM が効率よく読めるコンテキスト（`llms.txt` / `llms-full.txt`）を自動生成する TypeScript パイプライン。生成されたカタログは静的ホスティングで公開され、開発者や LLM が参照する。

## Core Value

**Extractor が抽出した事実を、LLM が読みやすい形に変換する** — LLM は編集者であり、事実の創作はしない。

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] repos.yaml で対象 OSS を宣言的に定義できる
- [ ] Git リポジトリを checkout し、ドキュメントを抽出できる
- [ ] Extractor が Markdown/TypeDoc/OpenAPI からドキュメント構造を抽出できる
- [ ] 中間表現（IR）にドキュメント構造を正規化できる
- [ ] LLM（gpt-5-nano）で要約・表現統一ができる
- [ ] `llms.txt`（発見・誘導用）を生成できる
- [ ] `llms-full.txt`（一括読込用）を生成できる
- [ ] `llms-full-optional.txt`（完全版）を生成できる
- [ ] 増分ビルド（変更検知）で効率的に再生成できる
- [ ] 並列処理（p-queue）で複数 OSS を同時処理できる
- [ ] CI（GitHub Actions）で自動ビルドできる

### Out of Scope

- ブラウザ GUI — CLIツールとして提供、Web UIは不要
- リアルタイム更新（webhook） — バッチ処理で十分
- Extractor の無制限拡張 — OpenAPI/TypeDoc/Markdown の3種に集中
- 認証が必要なプライベートリポジトリ対応 — 公開 OSS のみ対象
- カタログの検索機能 — LLM のコンテキストとして使うため不要

## Context

### 設計原則（Context Engineering）

Anthropic の Context Engineering の考え方を前提とする：

1. **事実は Extractor が決める** — LLM は仕様を創作しない
2. **LLM は編集者** — 要約・表現統一・注意点抽出のみ
3. **Context は最小・高信号・段階開示** — 必要な情報を必要な時に
4. **差分が安定する生成物** — 同じ入力から同じ出力

### llms.txt の役割分担

| ファイル | 用途 |
|----------|------|
| `llms.txt` | 発見・誘導・段階開示（リンク中心） |
| `llms-full.txt` | 一括ロード用コンテキスト（非Optional） |
| `llms-full-optional.txt` | 巨大・低優先情報も含む完全版 |

### LLM の使い方

✅ やる：1–2文要約、章の説明文、注意点抽出、表現統一
❌ やらない：API仕様の断定、エンドポイント創作、型・挙動の決定

### 最初の対象 OSS

React.js — ドキュメントが整備されており、Extractor の検証に最適

## Constraints

- **Tech Stack**: TypeScript / Node.js 18+ — モダンな非同期処理とESM対応
- **Markdown解析**: unified / remark (AST) — 標準的で拡張性が高い
- **並列制御**: p-queue — シンプルで信頼性が高い
- **LLM**: OpenAI API (gpt-5-nano) — 低コストで十分な品質
- **生成物サイズ**: llms-full.txt は 2MB 以内、optional は 5MB 以内

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Extractor を真実の源とする | LLM のハルシネーション防止、再現性確保 | — Pending |
| gpt-5-nano を採用 | コスト効率と品質のバランス | — Pending |
| React.js を最初の対象にする | ドキュメント品質が高く、検証に最適 | — Pending |
| 3種の Extractor に集中 | OpenAPI/TypeDoc/Markdown でカバー範囲十分 | — Pending |

---
*Last updated: 2026-02-04 after initialization*
