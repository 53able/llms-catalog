# Feature Research

**Domain:** llms.txt 生成パイプライン
**Researched:** 2026-02-04
**Confidence:** HIGH

## Executive Summary

llms.txt は Jeremy Howard が 2024年9月に提案した Web 標準で、LLM がウェブサイトのコンテンツを効率的に理解するための Markdown ファイルを `/llms.txt` に配置する仕様。本調査では、llms.txt 生成ツールに必要な機能を、Anthropic の Context Engineering 原則と既存ツール（Context7、Repomix、Firecrawl 等）の分析から導出した。

### Core Insight: Context Engineering の原則

> "Good context engineering means finding the **smallest possible set of high-signal tokens** that maximize the likelihood of some desired outcome."
> — Anthropic, Effective Context Engineering for AI Agents

LLM は「注意力予算（attention budget）」を持ち、コンテキストが増えると性能が劣化する（Context Rot）。したがって、llms.txt 生成ツールの本質的価値は「情報の圧縮・選別」にある。

---

## Feature Landscape

### Table Stakes (Users Expect These)

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| **llms.txt 仕様準拠出力** | 標準フォーマットでなければ互換性がない | Low | H1, blockquote, ## セクション, Optional セクション |
| **llms-full.txt 生成** | 一括コンテキスト提供の標準的な期待 | Low | リンク展開 + XML/Markdown 構造化 |
| **Markdown パース (AST)** | ドキュメント構造理解の基盤 | Medium | unified/remark で標準的に実装可能 |
| **トークンカウント表示** | コンテキストウィンドウ管理の必須情報 | Low | tiktoken 等で実装 |
| **.gitignore 準拠** | 不要ファイル除外の最低限の期待 | Low | 既存ライブラリで対応可能 |
| **ファイルフィルタリング** | include/exclude パターンによる対象制御 | Low | glob パターンサポート |
| **セキュリティスキャン** | 機密情報漏洩防止 | Medium | Secretlint 等で API キー・認証情報を検出 |
| **CLI インターフェース** | 自動化・CI 統合の基盤 | Low | 標準的な開発者ツールの期待 |
| **複数出力フォーマット** | 異なるユースケースへの対応 | Medium | XML, Markdown, JSON, Plain text |

### Differentiators (Competitive Advantage)

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **バージョン固有ドキュメント** | Context7 の核心価値。古い API や存在しない API のハルシネーション防止 | High | バージョン検出・マッピングロジックが必要 |
| **段階開示（Progressive Disclosure）** | llms.txt → llms-full.txt → optional の3層構造で必要な時に必要な情報を提供 | Medium | llms.txt 仕様の Optional セクションを活用 |
| **Tree-sitter 圧縮** | 実装詳細を除去し、シグネチャのみ抽出。トークン使用量 ~70% 削減（Repomix） | High | 言語別 Tree-sitter パーサーが必要 |
| **セマンティックチャンキング** | 固定長ではなく文書構造に基づく分割で検索精度向上 | High | AST 解析 + 意味境界検出 |
| **LLM 要約統一** | 異なるソースの表現を統一し、一貫したトーンで読みやすく | Medium | LLM コスト発生、品質管理が必要 |
| **増分ビルド（差分検出）** | 変更ファイルのみ再処理で ~100 OSS のスケールに対応 | Medium | コンテンツハッシュ or Git diff ベース |
| **並列処理** | 複数 OSS の同時処理で時間短縮 | Medium | p-queue 等で制御 |
| **Extractor 抽象化** | OpenAPI/TypeDoc/Markdown を統一 IR に変換 | High | 各フォーマット専用パーサー + 共通 IR 設計 |
| **コード例の自動抽出** | ドキュメントから実用的なコード例を優先的に抽出 | Medium | AST でコードブロック検出 + 関連性スコアリング |
| **依存関係グラフ** | API 間の関係性を可視化、関連 API を一緒に提示 | High | 静的解析 + グラフ構築 |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| **全ソースコード含有** | 「完全な情報」への欲求 | Context Rot を引き起こし LLM 性能低下、コスト増大 | Tree-sitter 圧縮 or 段階開示で必要部分のみ |
| **リアルタイム更新（Webhook）** | 常に最新を維持したい | OSS ドキュメントは頻繁に変わらない、複雑性増大 | 日次/週次バッチで十分、Git ベースの差分検出 |
| **過剰なカスタマイズ** | 細かい制御への欲求 | 設定の複雑化、メンテナンス負担 | 合理的なデフォルト + 最小限のオーバーライド |
| **LLM による仕様断定** | 「AI なら何でも分かる」期待 | ハルシネーション、不正確な API 仕様 | Extractor が事実を決定、LLM は編集のみ |
| **ブラウザ GUI** | 視覚的操作への慣れ | CLI ツールの本質から逸脱、開発コスト増大 | CLI + 設定ファイルで宣言的に |
| **プライベートリポジトリ対応** | 社内ドキュメントにも使いたい | 認証・権限管理の複雑性、セキュリティリスク | 公開 OSS に集中、プライベートは別ツールで |
| **検索機能** | カタログを検索したい | LLM コンテキストとして使う用途では不要 | LLM 自体が検索・選択を行う |
| **過剰な要約** | トークン節約への執着 | 重要な詳細が失われ、LLM が正確なコード生成不可 | 段階開示で詳細は必要時に取得 |

---

## Feature Dependencies

```
                    ┌──────────────────────────────────────────┐
                    │          repos.yaml (宣言的定義)           │
                    └────────────────┬─────────────────────────┘
                                     │
                    ┌────────────────▼─────────────────────────┐
                    │           Git Checkout                    │
                    └────────────────┬─────────────────────────┘
                                     │
     ┌───────────────────────────────┼───────────────────────────────┐
     │                               │                               │
     ▼                               ▼                               ▼
┌─────────────┐            ┌─────────────────┐            ┌─────────────────┐
│  Markdown   │            │    TypeDoc      │            │    OpenAPI      │
│  Extractor  │            │   Extractor     │            │   Extractor     │
└──────┬──────┘            └────────┬────────┘            └────────┬────────┘
       │                            │                              │
       └────────────────────────────┼──────────────────────────────┘
                                    │
                    ┌───────────────▼───────────────────────────┐
                    │         Intermediate Representation       │
                    │  (正規化されたドキュメント構造)              │
                    └───────────────┬───────────────────────────┘
                                    │
              ┌─────────────────────┼─────────────────────────┐
              │                     │                         │
              ▼                     ▼                         ▼
     ┌────────────────┐   ┌────────────────┐       ┌────────────────┐
     │  Token Counter │   │ LLM Summarizer │       │Security Scanner│
     └───────┬────────┘   └───────┬────────┘       └───────┬────────┘
             │                    │                        │
             └────────────────────┼────────────────────────┘
                                  │
                    ┌─────────────▼─────────────────────────────┐
                    │            Generator Layer                │
                    │  ┌─────────┐ ┌──────────┐ ┌────────────┐ │
                    │  │llms.txt │ │llms-full │ │llms-full-  │ │
                    │  │         │ │   .txt   │ │optional.txt│ │
                    │  └─────────┘ └──────────┘ └────────────┘ │
                    └───────────────────────────────────────────┘
```

### 依存関係の詳細

| 上流機能 | 下流機能 | 依存の性質 |
|---------|---------|-----------|
| Git Checkout | Extractor | 必須: ソースがないと抽出不可 |
| Extractor | IR | 必須: 抽出データがないと正規化不可 |
| IR | Token Counter | 必須: 構造がないとトークン計算不可 |
| IR | LLM Summarizer | 必須: 要約対象がない |
| IR | Security Scanner | 必須: スキャン対象がない |
| Token Counter | Generator | 推奨: サイズ制約を満たすため |
| LLM Summarizer | Generator | オプション: 要約なしでも生成可能 |
| Security Scanner | Generator | 推奨: 機密情報漏洩防止 |

---

## MVP Definition

### Launch With (v1) — React.js 単体で検証

- [x] **repos.yaml 定義** — 対象 OSS を宣言的に管理するため必須
- [x] **Git Checkout** — ソースコード/ドキュメント取得の基盤
- [x] **Markdown Extractor** — React のドキュメントは Markdown 中心
- [x] **基本 IR (Intermediate Representation)** — 正規化の基盤
- [x] **llms.txt 生成** — 仕様準拠の発見・誘導ファイル
- [x] **llms-full.txt 生成** — 一括コンテキスト提供
- [x] **トークンカウント** — サイズ制約管理
- [x] **.gitignore 準拠フィルタリング** — 不要ファイル除外
- [x] **CLI インターフェース** — 開発者が使える最低限の UI
- [x] **セキュリティスキャン（基本）** — API キー等の検出

### Add After Validation (v1.x) — 3-5 OSS へ拡大時

- [ ] **TypeDoc Extractor** — TypeScript ライブラリ追加時にトリガー
- [ ] **OpenAPI Extractor** — REST API ドキュメント追加時にトリガー
- [ ] **LLM 要約統一** — 複数 OSS で表現のばらつきが問題になった時
- [ ] **増分ビルド** — ビルド時間が 5分を超えた時
- [ ] **並列処理** — OSS 数が 10 を超えた時
- [ ] **llms-full-optional.txt** — コンテキストサイズが問題になった時
- [ ] **バージョン指定** — 複数バージョン対応の要望が出た時

### Future Consideration (v2+) — ~100 OSS スケール時

- [ ] **Tree-sitter 圧縮** — トークンコスト最適化が必要になった時
- [ ] **セマンティックチャンキング** — RAG 統合を検討する時
- [ ] **依存関係グラフ** — API 間の関係性が重要になった時
- [ ] **コード例自動抽出** — 実用的なサンプル提供の価値が明確になった時
- [ ] **マルチ言語対応** — 日本語・英語以外の需要が出た時

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority | Phase |
|---------|------------|---------------------|----------|-------|
| llms.txt 仕様準拠 | ★★★★★ | Low | **P0** | v1 |
| llms-full.txt 生成 | ★★★★★ | Low | **P0** | v1 |
| Markdown Extractor | ★★★★★ | Medium | **P0** | v1 |
| トークンカウント | ★★★★☆ | Low | **P0** | v1 |
| CLI インターフェース | ★★★★☆ | Low | **P0** | v1 |
| セキュリティスキャン | ★★★★☆ | Medium | **P0** | v1 |
| .gitignore 準拠 | ★★★☆☆ | Low | **P0** | v1 |
| repos.yaml 定義 | ★★★★☆ | Low | **P0** | v1 |
| 増分ビルド | ★★★★☆ | Medium | **P1** | v1.x |
| 並列処理 | ★★★☆☆ | Medium | **P1** | v1.x |
| TypeDoc Extractor | ★★★★☆ | High | **P1** | v1.x |
| OpenAPI Extractor | ★★★★☆ | High | **P1** | v1.x |
| LLM 要約統一 | ★★★☆☆ | Medium | **P1** | v1.x |
| バージョン固有ドキュメント | ★★★★★ | High | **P2** | v2+ |
| Tree-sitter 圧縮 | ★★★☆☆ | High | **P2** | v2+ |
| 段階開示 (Optional) | ★★★☆☆ | Medium | **P1** | v1.x |
| 依存関係グラフ | ★★☆☆☆ | High | **P3** | v2+ |

---

## Competitive Landscape Summary

| Tool | 主な用途 | 強み | 弱み |
|------|---------|------|------|
| **llms.txt (標準)** | 仕様定義 | シンプル、広く採用 | 生成ツールではない |
| **Context7** | バージョン固有ドキュメント | リアルタイム、バージョン対応 | SaaS 依存、特定クライアント向け |
| **Repomix** | コードベース → AI フォーマット | Tree-sitter 圧縮、多フォーマット | ドキュメント特化ではない |
| **Firecrawl llms.txt** | Web クローリング → llms.txt | 自動クローリング | 外部 API 依存、100ページ制限 |
| **Markdocify** | ドキュメントサイト → Markdown | シンプル、高速 | llms.txt 特化ではない |
| **VitePress/Docusaurus Plugin** | 静的サイト生成連携 | 既存ワークフロー統合 | 特定フレームワーク依存 |

### 我々の差別化ポイント

1. **Extractor 駆動の事実ベース生成** — LLM は編集のみ、ハルシネーション防止
2. **複数 OSS のカタログ統合** — 単一 OSS ではなく ~100 OSS を一元管理
3. **Context Engineering 原則の徹底** — 最小・高信号・段階開示

---

## Key Insights from Research

### llms.txt 仕様のポイント

1. **必須要素**: H1（プロジェクト名）のみ
2. **推奨構造**: blockquote（概要）→ 詳細段落 → ## セクション（リンクリスト）
3. **Optional セクション**: 短いコンテキストウィンドウ向けにスキップ可能なリンク
4. **`.md` 版提供推奨**: HTML ページの Markdown 版を `*.html.md` で提供

### Context Engineering の核心

1. **Context Rot**: コンテキストが増えると LLM の精度が劣化（N² の注意力計算）
2. **Just-in-Time Context**: 事前に全データをロードせず、必要時に動的取得
3. **Compaction**: 長時間タスクでは要約・圧縮が必須
4. **Progressive Disclosure**: 段階的に詳細を開示

### 避けるべきパターン

1. **LLM を Oracle として扱う** — 事実は Extractor が決定
2. **RAG のブラックボックス化** — 検索と生成を分離してデバッグ
3. **過剰なエージェント化** — シンプルな解決策から始める
4. **完璧な精度の追求** — 実用的な品質で十分

---

## Sources

### Primary Sources (Specifications & Official Docs)
- [llmstxt.org](https://llmstxt.org/) — llms.txt 仕様の公式サイト（Jeremy Howard, 2024-09）
- [Anthropic: Effective Context Engineering for AI Agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) — Context Engineering の原則（2025-09）
- [Anthropic: Prompt Engineering Overview](https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/overview)

### Tool References
- [Context7 Docs](https://context7.com/docs/overview) — バージョン固有ドキュメント提供 MCP サーバー
- [Repomix](https://repomix.com/) — コードベースを AI フレンドリーなフォーマットに変換
- [Firecrawl llms.txt Generator](https://ghost.codersera.com/blog/llmstxt-generator-a-quick-and-complete-guide-for-ai-optimized-web-content/)
- [Markdocify](https://markdocify.dev/) — ドキュメントサイト → Markdown 変換
- [llm.codes](https://llm.codes/) — Documentation to llms.txt Generator

### Technical References
- [Chunking for RAG Best Practices](https://unstructured.io/blog/chunking-for-rag-best-practices) — チャンキング戦略
- [Context Window Optimization](https://agenta.ai/blog/top-6-techniques-to-manage-context-length-in-llms) — コンテキストウィンドウ管理
- [What We've Learned From A Year of Building with LLMs](https://applied-llms.org/) — LLM アプリ構築のベストプラクティス

### Project Context
- `/Users/tadano-go/ContextForge/.planning/PROJECT.md` — プロジェクト仕様

---

## Appendix: llms.txt 仕様フォーマット

```markdown
# Project Name

> One-sentence summary of the project

Additional context paragraphs...

## Section Name

- [Link Title](https://url): Optional description
- [Another Link](https://url)

## Optional

- [Less Critical Link](https://url): Skippable for shorter context
```

### 生成物の役割分担

| ファイル | 用途 | サイズ目安 |
|---------|------|-----------|
| `llms.txt` | 発見・誘導・段階開示（リンク中心） | ~50KB |
| `llms-full.txt` | 一括ロード用コンテキスト（非Optional） | ~2MB |
| `llms-full-optional.txt` | 巨大・低優先情報も含む完全版 | ~5MB |

---

*Feature research for: llms.txt 生成パイプライン*
*Researched: 2026-02-04*
*Researcher: AI Research Agent*
