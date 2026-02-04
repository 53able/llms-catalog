# Requirements: llms-catalog-generator

**Defined:** 2026-02-04
**Core Value:** Extractor が抽出した事実を、LLM が読みやすい形に変換する — LLM は編集者であり、事実の創作はしない

## v1 Requirements

Requirements for initial release (React.js 単体で検証)。

### Configuration

- [x] **CONF-01**: repos.yaml で対象 OSS を宣言的に定義できる
- [x] **CONF-02**: Zod スキーマで repos.yaml をバリデーションできる
- [x] **CONF-03**: 環境変数で LLM モデル・並列数・サイズ制限を設定できる

### Extraction

- [x] **EXTR-01**: Git リポジトリを shallow clone で checkout できる
- [x] **EXTR-02**: Markdown Extractor が unified/remark で AST 解析できる
- [x] **EXTR-03**: ドキュメント構造を IR（中間表現）に正規化できる
- [x] **EXTR-04**: IR スキーマを Zod で定義・検証できる

### Context Engineering

- [x] **CTXT-01**: IndexGraph でリンク索引（段階開示の土台）を生成できる
- [x] **CTXT-02**: ContextPackager で IR から「最小高信号」パケットを生成できる
- [x] **CTXT-03**: ContextBudgeter でトークン予算内に収められる
- [x] **CTXT-04**: 機密情報（API キー等）を Redactor で除去できる

### LLM Integration

- [x] **LLM-01**: LLM Editor（gpt-5-nano）で要約・表現統一ができる
- [x] **LLM-02**: JSON スキーマ出力で LLM の暴走を防止できる
- [x] **LLM-03**: Subtractive-only editing を強制できる（情報の追加禁止）
- [x] **LLM-04**: LLM API を切っても最低限の生成ができる（要約なし）

### Output

- [x] **OUTP-01**: llms.txt（発見・誘導用）を仕様準拠で生成できる
- [x] **OUTP-02**: llms-full.txt（一括読込用）を生成できる
- [x] **OUTP-03**: llms-full-optional.txt（完全版）を生成できる
- [x] **OUTP-04**: llms-full.txt が llms.txt のリンク順に結合されている
- [x] **OUTP-05**: Optional コンテンツが llms-full.txt から除外されている
- [x] **OUTP-06**: Markdown ドキュメント（index.md, api/*.md）を生成できる

### Infrastructure

- [x] **INFR-01**: CLI エントリーポイントで全処理を実行できる
- [x] **INFR-02**: GitHub Actions で自動ビルドできる
- [x] **INFR-03**: 再実行しても差分が安定している（決定論的生成）

## v2 Requirements

Deferred to future release (3-5 OSS 拡大後)。

### Parallelization

- **PARA-01**: p-queue で並列処理できる
- **PARA-02**: 1 OSS = 1 Worker でエラー隔離できる
- **PARA-03**: Circuit Breaker で連続失敗時に停止できる

### Incremental Build

- **INCR-01**: Content Hash ベースの増分ビルドができる
- **INCR-02**: Git commit + config hash で変更検知できる
- **INCR-03**: 変更のない OSS をスキップできる

### Additional Extractors

- **ADEX-01**: TypeDoc Extractor で TypeScript API を抽出できる
- **ADEX-02**: OpenAPI Extractor で REST API 仕様を抽出できる

### Advanced Features

- **ADVF-01**: ProgressivePlanner で大規模ドキュメントを分割生成できる
- **ADVF-02**: 全体カタログ（catalog/llms.txt）を生成できる
- **ADVF-03**: 詳細なロギング・メトリクスを出力できる

## Out of Scope

| Feature | Reason |
|---------|--------|
| ブラウザ GUI | CLI ツールとして提供、Web UI は不要 |
| リアルタイム更新（webhook） | OSS ドキュメントにはバッチ処理で十分 |
| プライベートリポジトリ対応 | 公開 OSS のみ対象 |
| カタログの検索機能 | LLM のコンテキストとして使うため不要 |
| LLM による仕様断定 | ハルシネーションの原因、Extractor が真実 |
| 全ソースコード含有 | Context Rot を引き起こし LLM 性能低下 |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| CONF-01 | Phase 1: Project Foundation | Complete |
| CONF-02 | Phase 1: Project Foundation | Complete |
| CONF-03 | Phase 1: Project Foundation | Complete |
| EXTR-01 | Phase 1: Project Foundation | Complete |
| EXTR-02 | Phase 2: Markdown Extraction | Complete |
| EXTR-03 | Phase 2: Markdown Extraction | Complete |
| EXTR-04 | Phase 2: Markdown Extraction | Complete |
| CTXT-01 | Phase 3: Context Indexing | Complete |
| CTXT-02 | Phase 3: Context Indexing | Complete |
| CTXT-03 | Phase 4: Context Optimization | Complete |
| CTXT-04 | Phase 4: Context Optimization | Complete |
| LLM-04 | Phase 5: Graceful Degradation | Complete |
| LLM-01 | Phase 6: LLM Editor Integration | Complete |
| LLM-02 | Phase 6: LLM Editor Integration | Complete |
| LLM-03 | Phase 6: LLM Editor Integration | Complete |
| OUTP-01 | Phase 7: Output Generation | Complete |
| OUTP-02 | Phase 7: Output Generation | Complete |
| OUTP-03 | Phase 7: Output Generation | Complete |
| OUTP-04 | Phase 7: Output Generation | Complete |
| OUTP-05 | Phase 7: Output Generation | Complete |
| OUTP-06 | Phase 7: Output Generation | Complete |
| INFR-01 | Phase 1: Project Foundation | Complete |
| INFR-02 | Phase 8: Quality Assurance & CI | Complete |
| INFR-03 | Phase 8: Quality Assurance & CI | Complete |

**Coverage:**
- v1 requirements: 24 total
- Mapped to phases: 24 ✓
- Unmapped: 0 ✓

---
*Requirements defined: 2026-02-04*
*Last updated: 2026-02-05 — PROJECT COMPLETE (all 24 requirements satisfied)*
