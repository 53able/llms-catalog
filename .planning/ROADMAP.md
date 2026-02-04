# Roadmap: llms-catalog-generator

**Created:** 2026-02-04
**Core Value:** Extractor が抽出した事実を、LLM が読みやすい形に変換する — LLM は編集者であり、事実の創作はしない
**Target:** React.js (v1)

## Overview

| # | Phase | Goal | Requirements | Success Criteria |
|---|-------|------|--------------|------------------|
| 1 | Project Foundation | CLI と repos.yaml で Git checkout できる | INFR-01, CONF-01, CONF-02, CONF-03, EXTR-01 | 5 |
| 2 | Markdown Extraction | Markdown を IR に変換できる | EXTR-02, EXTR-03, EXTR-04 | 4 |
| 3 | Context Indexing | IR からリンク索引とパケットを生成できる | CTXT-01, CTXT-02 | 3 |
| 4 | Context Optimization | トークン予算管理と機密除去ができる | CTXT-03, CTXT-04 | 3 |
| 5 | Graceful Degradation | LLM なしでも最低限動作できる | LLM-04 | 2 |
| 6 | LLM Editor Integration | LLM で要約・表現統一ができる | LLM-01, LLM-02, LLM-03 | 4 |
| 7 | Output Generation | llms.txt 3層出力を生成できる | OUTP-01, OUTP-02, OUTP-03, OUTP-04, OUTP-05, OUTP-06 | 5 |
| 8 | Quality Assurance & CI | 自動ビルドと差分安定性を確保できる | INFR-02, INFR-03 | 3 |

## Phase Details

### Phase 1: Project Foundation

**Goal:** CLI エントリーポイントから repos.yaml を読み込み、対象 Git リポジトリを checkout できる基盤を構築する

**Requirements:**
- INFR-01: CLI エントリーポイントで全処理を実行できる
- CONF-01: repos.yaml で対象 OSS を宣言的に定義できる
- CONF-02: Zod スキーマで repos.yaml をバリデーションできる
- CONF-03: 環境変数で LLM モデル・並列数・サイズ制限を設定できる
- EXTR-01: Git リポジトリを shallow clone で checkout できる

**Success Criteria:**
1. `npx llms-catalog generate` コマンドで処理を開始できる
2. repos.yaml に React.js リポジトリを定義し、読み込める
3. 不正な repos.yaml に対してバリデーションエラーが表示される
4. 環境変数 `LLMS_MODEL`, `LLMS_CONCURRENCY` を設定できる
5. React.js リポジトリが .cache/ に shallow clone される

**Plans:** 3 plans in 3 waves

Plans:
- [ ] 01-01-PLAN.md — Project setup & type foundations
- [ ] 01-02-PLAN.md — Config layer & Git checkout
- [ ] 01-03-PLAN.md — CLI entry point & integration

**Dependencies:** None

---

### Phase 2: Markdown Extraction

**Goal:** React.js の Markdown ドキュメントを解析し、IR（中間表現）に正規化できる

**Requirements:**
- EXTR-02: Markdown Extractor が unified/remark で AST 解析できる
- EXTR-03: ドキュメント構造を IR（中間表現）に正規化できる
- EXTR-04: IR スキーマを Zod で定義・検証できる

**Success Criteria:**
1. React.js の docs/ フォルダ内の .md ファイルを AST として解析できる
2. 見出し・段落・コードブロック・リンクが IR ノードに変換される
3. IR スキーマに不適合なデータはエラーで検出される
4. 複数ファイルの IR を統合したドキュメントツリーが構築される

**Plans:** 4 plans in 3 waves

Plans:
- [x] 02-01-PLAN.md — IR Foundation (types, schemas, parser pipeline)
- [x] 02-02-PLAN.md — AST→IR Transformation (node transformers, section hierarchy)
- [x] 02-03-PLAN.md — Multi-file Integration & Persistence
- [ ] 02-04-PLAN.md — Gap closure: internalDomains for site link classification

**Dependencies:** Phase 1 (Git checkout が必要)

---

### Phase 3: Context Indexing

**Goal:** IR から段階開示の土台となるリンク索引と最小高信号パケットを生成できる

**Requirements:**
- CTXT-01: IndexGraph でリンク索引（段階開示の土台）を生成できる
- CTXT-02: ContextPackager で IR から「最小高信号」パケットを生成できる

**Success Criteria:**
1. 全ドキュメントのリンク関係がグラフ構造で表現される
2. 各セクションへの相対リンクが正しく解決される
3. 1 トピック = 1 パケットとして分割・構造化される

**Plans:** 2 plans in 2 waves

Plans:
- [ ] 03-01-PLAN.md — IndexGraph types, schemas, and builder (CTXT-01)
- [ ] 03-02-PLAN.md — ContextPackager and CLI integration (CTXT-02)

**Dependencies:** Phase 2 (IR が必要)

---

### Phase 4: Context Optimization

**Goal:** トークン予算内にコンテキストを収め、機密情報を除去できる

**Requirements:**
- CTXT-03: ContextBudgeter でトークン予算内に収められる
- CTXT-04: 機密情報（API キー等）を Redactor で除去できる

**Success Criteria:**
1. 各パケットのトークン数が計算・表示される
2. 予算超過時に優先度の低いコンテンツが除外される
3. `OPENAI_API_KEY` のようなパターンが検出・除去される

**Dependencies:** Phase 3 (パケットが必要)

---

### Phase 5: Graceful Degradation

**Goal:** LLM API が利用できない場合でも最低限の出力が生成できる（フォールバック）

**Requirements:**
- LLM-04: LLM API を切っても最低限の生成ができる（要約なし）

**Success Criteria:**
1. `LLMS_SKIP_LLM=true` で LLM 呼び出しをスキップできる
2. LLM なしでも llms.txt のリンク一覧が生成される

**Plans:** 1 plan in 1 wave

Plans:
- [ ] 05-01-PLAN.md — LLMS_SKIP_LLM env var and basic llms.txt output generation

**Dependencies:** Phase 4 (最適化されたパケットが必要)

---

### Phase 6: LLM Editor Integration

**Goal:** LLM Editor で要約・表現統一を行い、Subtractive-only editing を強制できる

**Requirements:**
- LLM-01: LLM Editor（gpt-5-nano）で要約・表現統一ができる
- LLM-02: JSON スキーマ出力で LLM の暴走を防止できる
- LLM-03: Subtractive-only editing を強制できる（情報の追加禁止）

**Success Criteria:**
1. 各セクションに 1-2 文の要約が生成される
2. LLM 出力が定義された JSON スキーマに従う
3. Extractor が抽出していない情報が LLM 出力に含まれない
4. 表現が統一されたドキュメントが生成される

**Plans:** 2 plans in 2 waves

Plans:
- [ ] 06-01-PLAN.md — LLM Client & Types Foundation (OpenAI SDK, schemas, prompts)
- [ ] 06-02-PLAN.md — LLM Editor & CLI Integration (batch processing, caching)

**Dependencies:** Phase 5 (フォールバック確認後)

---

### Phase 7: Output Generation

**Goal:** llms.txt / llms-full.txt / llms-full-optional.txt の 3 層出力と Markdown ドキュメントを生成できる

**Requirements:**
- OUTP-01: llms.txt（発見・誘導用）を仕様準拠で生成できる
- OUTP-02: llms-full.txt（一括読込用）を生成できる
- OUTP-03: llms-full-optional.txt（完全版）を生成できる
- OUTP-04: llms-full.txt が llms.txt のリンク順に結合されている
- OUTP-05: Optional コンテンツが llms-full.txt から除外されている
- OUTP-06: Markdown ドキュメント（index.md, api/*.md）を生成できる

**Success Criteria:**
1. output/react/llms.txt がリンク一覧として生成される
2. output/react/llms-full.txt が 2MB 以内で生成される
3. output/react/llms-full-optional.txt が 5MB 以内で生成される
4. llms-full.txt の内容順序が llms.txt のリンク順と一致する
5. Optional マークされた内容が llms-full.txt に含まれない

**Plans:** 2 plans in 2 waves

Plans:
- [ ] 07-01-PLAN.md — llms-full.txt & Optional Content (config, isOptional, orderedPacketIds, full-writer)
- [ ] 07-02-PLAN.md — Markdown Output & CLI Integration (index.md, generate command, size warnings)

**Dependencies:** Phase 6 (LLM 処理完了後)

---

### Phase 8: Quality Assurance & CI

**Goal:** GitHub Actions で自動ビルドし、再現可能な出力を保証できる

**Requirements:**
- INFR-02: GitHub Actions で自動ビルドできる
- INFR-03: 再実行しても差分が安定している（決定論的生成）

**Success Criteria:**
1. Push 時に GitHub Actions で自動ビルドが実行される
2. 同一入力で同一出力が生成される（diff なし）
3. ビルド成果物が GitHub Pages にデプロイされる

**Plans:** 1 plan in 1 wave

Plans:
- [ ] 08-01-PLAN.md — GitHub Actions CI & GitHub Pages deployment

**Dependencies:** Phase 7 (出力生成完了後)

---

## Coverage Validation

- Total v1 requirements: 24
- Mapped to phases: 24
- Unmapped: 0 ✓

| Category | Count | Requirements |
|----------|-------|--------------|
| CONF | 3 | CONF-01, CONF-02, CONF-03 |
| EXTR | 4 | EXTR-01, EXTR-02, EXTR-03, EXTR-04 |
| CTXT | 4 | CTXT-01, CTXT-02, CTXT-03, CTXT-04 |
| LLM | 4 | LLM-01, LLM-02, LLM-03, LLM-04 |
| OUTP | 6 | OUTP-01, OUTP-02, OUTP-03, OUTP-04, OUTP-05, OUTP-06 |
| INFR | 3 | INFR-01, INFR-02, INFR-03 |

---
*Roadmap created: 2026-02-04*
