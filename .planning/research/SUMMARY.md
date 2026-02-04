# Research Summary

**Domain:** llms.txt 生成パイプライン
**Researched:** 2026-02-04

## 核心的インサイト

1. **Context Engineering の原則**: LLM は「注意力予算」を持ち、コンテキストが増えると性能が劣化する（Context Rot）。最小限の高信号トークンで最大効果を得る設計が必須

2. **Extractor-Editor 分離**: LLM はハルシネーションを起こすため、事実は Extractor（パーサー）が決定し、LLM は編集・要約のみ行う「Subtractive-only editing」を徹底

3. **段階開示（Progressive Disclosure）**: `llms.txt`（発見・誘導）→ `llms-full.txt`（一括コンテキスト）→ `llms-full-optional.txt`（完全版）の3層構造で必要な時に必要な情報を提供

4. **増分ビルド必須**: Content Hash ベースのキャッシュで変更のない部分をスキップ。~100 OSS 規模では差分検出なしにスケールしない

5. **障害分離（Fault Isolation）**: 1 OSS = 1 Worker のサンドボックス設計で、1つの失敗が全体を停止させない

## 推奨スタック

| カテゴリ | 技術 | バージョン | 選定理由 |
|---------|------|-----------|---------|
| ランタイム | Node.js | ^22.12.0 (LTS) | ESM完全サポート、`require(esm)` デフォルト有効 |
| 型システム | TypeScript | ^5.7.0 | 最新の型推論、ESM/CJSデュアルサポート |
| Markdown解析 | unified/remark | remark@^15.0.1 | 500+プラグイン、月間1100万DL、AST操作の柔軟性 |
| スキーマ検証 | Zod | ^4.3.6 | TypeScriptファースト、型推論自動生成 |
| LLM API | openai SDK | ^6.17.0 | 公式SDK、ゼロ依存、Structured Outputs対応 |
| 並列制御 | p-queue | ^9.1.0 | 同時実行数制限、レート制限対応 |
| テスト | vitest | ^3.0.0 | ESMネイティブ、高速、TypeScriptビルトイン |

**避けるべき技術**: nodegit（6年間未更新）、ts-node（ESM不安定）、jest（ESM設定複雑）、CommonJS

## MVP 機能

### v1（React.js 単体で検証）
- [x] repos.yaml 宣言的定義 — 対象 OSS 管理
- [x] Git Checkout — ソースコード/ドキュメント取得
- [x] Markdown Extractor — AST パース（unified/remark）
- [x] 基本 IR（Intermediate Representation） — 正規化スキーマ
- [x] llms.txt / llms-full.txt 生成 — 仕様準拠出力
- [x] トークンカウント表示 — サイズ制約管理
- [x] セキュリティスキャン — API キー検出
- [x] CLI インターフェース — 開発者向け UI

### v1.x（3-5 OSS 拡大時にトリガー）
- [ ] TypeDoc / OpenAPI Extractor
- [ ] LLM 要約統一
- [ ] 増分ビルド（ビルド時間 > 5分で）
- [ ] 並列処理（OSS 数 > 10 で）

## 推奨アーキテクチャ

```
repos.yaml → CLI → Orchestrator → Worker Pool (1 OSS = 1 Worker)
                         │
              ┌──────────┴──────────┐
              ▼                     ▼
        [Changed OSS]         [Unchanged]
              │                     │
              ▼                     ▼
    ┌─────────────────┐      Load from Cache
    │  WORKER PIPELINE │
    │  Extract → IR    │
    │  → Context Budget│
    │  → LLM Editor    │
    │  → Render        │
    └────────┬────────┘
             │
             ▼
      OUTPUT AGGREGATOR
    ┌────────────────────┐
    │ llms.txt           │ ← 発見・誘導（~50KB）
    │ llms-full.txt      │ ← 一括コンテキスト（~2MB）
    │ llms-full-optional │ ← 完全版（~5MB）
    └────────────────────┘
```

**主要パターン**:
- **Pipeline Pattern**: Extract → Normalize → Budget → Edit → Render
- **Strategy Pattern**: Extractor を動的に選択（Markdown/TypeDoc/OpenAPI）
- **Result/Either Pattern**: エラーを型で表現し、部分的成功を許容
- **Content-Addressable Cache**: コンテンツハッシュで決定論的キャッシュ

## 注意すべき落とし穴

1. **LLM ハルシネーション**: LLM が存在しない API やバージョンを「補完」する → Extractor の出力のみを真実とし、LLM は Subtractive-only（削除・整理・言い換え）に限定

2. **差分の不安定性**: 同一入力で異なる出力が生成され Git diff が毎回発生 → `temperature=0` + `seed` 固定 + 出力正規化パイプライン

3. **トークン爆発**: 大規模ドキュメントでコスト 10-100 倍 → Markdown ファースト（70% 削減）、階層的要約、Model Ladder（タスク別モデル選択）

4. **エラー伝播**: 1 OSS の失敗で全体停止 → 1 OSS = 1 Worker で障害分離、Circuit Breaker、Dead Letter Queue

5. **キャッシュ無効化の誤り**: 古いキャッシュ使用または不要な再生成 → Content Hash + 全依存（source + prompt + model version）をキーに含める

## ロードマップへの示唆

### Phase 1: Core Pipeline（MVP）
- CLI + Config (repos.yaml + Zod)
- 単一 OSS 処理（並列化なし）
- Markdown Extractor のみ
- IR スキーマ定義
- llms.txt 基本生成

### Phase 2: Parallelization & Caching
- p-queue によるワーカープール
- Content-addressable cache
- Git hash ベースの差分検出
- エラー隔離とリカバリー

### Phase 3: LLM Integration
- Context Budgeter（トークン配分）
- OpenAI Structured Outputs 統合
- 要約・表現統一プロンプト
- 出力バリデーション

### Phase 4: Full Feature
- TypeDoc / OpenAPI Extractors
- llms-full.txt / optional 生成
- CI/CD 統合（GitHub Actions）
- 詳細なロギング・メトリクス

## 詳細リファレンス

- `.planning/research/STACK.md` — 技術スタック詳細
- `.planning/research/FEATURES.md` — 機能分析詳細
- `.planning/research/ARCHITECTURE.md` — アーキテクチャ詳細
- `.planning/research/PITFALLS.md` — 落とし穴詳細

---
*Synthesized: 2026-02-04*
