# Architecture Research

**Domain:** llms.txt 生成パイプライン
**Researched:** 2026-02-04
**Confidence:** HIGH

## Standard Architecture

### System Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              CLI Entry Point                                 │
│                         (repos.yaml → OSS list)                              │
└─────────────────────────────────┬───────────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                             ORCHESTRATOR                                     │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐        │
│  │   Change    │  │   Worker    │  │   Result    │  │  Aggregate  │        │
│  │  Detector   │→ │    Pool     │→ │  Collector  │→ │   Output    │        │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘        │
└─────────────────────────────────┬───────────────────────────────────────────┘
                                  │ spawn workers
                    ┌─────────────┼─────────────┐
                    ▼             ▼             ▼
           ┌────────────┐ ┌────────────┐ ┌────────────┐
           │  Worker 1  │ │  Worker 2  │ │  Worker N  │  (1 OSS = 1 Worker)
           │ (sandbox)  │ │ (sandbox)  │ │ (sandbox)  │
           └─────┬──────┘ └─────┬──────┘ └─────┬──────┘
                 │              │              │
                 ▼              ▼              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         WORKER INTERNAL PIPELINE                             │
│                                                                              │
│  ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐              │
│  │ Extract  │ →  │   IR     │ →  │   LLM    │ →  │  Render  │              │
│  │ (truth)  │    │ (schema) │    │ (editor) │    │ (output) │              │
│  └──────────┘    └──────────┘    └──────────┘    └──────────┘              │
│       │                                                │                    │
│       ▼                                                ▼                    │
│  ┌──────────┐                                    ┌──────────┐              │
│  │  Cache   │                                    │   Per-   │              │
│  │  Store   │                                    │   OSS    │              │
│  └──────────┘                                    │  Output  │              │
│                                                  └──────────┘              │
└─────────────────────────────────────────────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           OUTPUT AGGREGATOR                                  │
│                                                                              │
│     ┌────────────┐      ┌────────────────┐      ┌──────────────────┐       │
│     │  llms.txt  │      │ llms-full.txt  │      │llms-full-optional│       │
│     │ (discover) │      │  (non-optional)│      │     .txt         │       │
│     └────────────┘      └────────────────┘      └──────────────────┘       │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Typical Implementation |
|-----------|----------------|------------------------|
| **CLI** | エントリーポイント、設定読込、引数解析 | Commander.js / yargs |
| **Config** | repos.yaml 解析、設定スキーマ検証 | Zod / Joi バリデーション |
| **ChangeDetector** | Git diff / ファイルハッシュで変更検知 | content-hash + SQLite/JSON キャッシュ |
| **WorkerPool** | 並列実行、エラー隔離、リトライ | p-queue (concurrency制御) |
| **Extractor** | ソース解析、事実抽出（truth の源） | unified/remark (Markdown), TypeDoc API, OpenAPI parser |
| **IR** | 正規化された中間表現、不変スキーマ | Zod スキーマ + TypeScript 型 |
| **ContextBudgeter** | トークン配分、優先度による選別 | tiktoken + 優先度スコアリング |
| **LLMEditor** | 要約・表現統一・注意点抽出 | OpenAI Structured Outputs |
| **Renderer** | IR → Markdown 変換 | テンプレートエンジン or 直接生成 |
| **OutputAggregator** | 全 OSS 結果を集約、最終出力生成 | Markdown 結合 + バリデーション |

## Recommended Project Structure

```
src/
├── cli.ts                    # エントリーポイント
├── config/
│   ├── index.ts              # 設定エクスポート
│   ├── schema.ts             # Zod スキーマ定義
│   └── loader.ts             # repos.yaml / env 読込
├── orchestrator/
│   ├── index.ts
│   ├── change-detector.ts    # 増分ビルド判定
│   ├── worker-pool.ts        # p-queue ラッパー
│   └── aggregator.ts         # 結果集約
├── worker/
│   ├── index.ts              # Worker エントリー
│   ├── pipeline.ts           # Extract→IR→LLM→Render 実行
│   └── sandbox.ts            # エラー隔離ラッパー
├── extractors/
│   ├── index.ts              # Extractor レジストリ
│   ├── base.ts               # 基底クラス/インターフェース
│   ├── markdown.ts           # Markdown/remark 抽出
│   ├── typedoc.ts            # TypeDoc API 抽出
│   └── openapi.ts            # OpenAPI spec 抽出
├── ir/
│   ├── index.ts
│   ├── schema.ts             # IR Zod スキーマ（単一真実）
│   ├── types.ts              # TypeScript 型定義
│   └── validate.ts           # IR バリデーション
├── context/
│   ├── index.ts
│   ├── budgeter.ts           # トークン配分計算
│   ├── packager.ts           # コンテキスト組立
│   └── priority.ts           # 優先度スコアリング
├── llm/
│   ├── index.ts
│   ├── client.ts             # OpenAI クライアント
│   ├── prompts.ts            # プロンプトテンプレート
│   ├── schemas.ts            # 構造化出力スキーマ
│   └── editor.ts             # 編集操作（要約等）
├── renderers/
│   ├── index.ts              # Renderer レジストリ
│   ├── base.ts               # 基底インターフェース
│   ├── llms-txt.ts           # llms.txt フォーマット
│   └── llms-full.ts          # llms-full.txt フォーマット
├── output/
│   ├── index.ts
│   ├── writer.ts             # ファイル出力
│   └── validator.ts          # 出力検証（spec 準拠）
├── cache/
│   ├── index.ts
│   ├── store.ts              # キャッシュストア抽象
│   ├── file-cache.ts         # ファイルベースキャッシュ
│   └── hash.ts               # コンテンツハッシュ
├── types/
│   ├── index.ts              # 共通型エクスポート
│   ├── config.ts             # 設定型
│   ├── result.ts             # Result/Either パターン
│   └── errors.ts             # カスタムエラー型
└── utils/
    ├── index.ts
    ├── logger.ts             # 構造化ロギング
    ├── fs.ts                 # ファイル操作ヘルパー
    └── git.ts                # Git 操作ヘルパー
```

### Structure Rationale

- **config/:** 設定を分離し、スキーマ検証で型安全性を確保。repos.yaml や環境変数を一元管理
- **orchestrator/:** 並列実行とジョブ管理を集約。Worker との分離で責務明確化
- **worker/:** 1 OSS = 1 Worker のサンドボックス。エラーが他に波及しない
- **extractors/:** Strategy パターンで Extractor を追加可能。レジストリで動的選択
- **ir/:** 単一の真実（SSOT）。Zod スキーマで不変性を強制、型と検証を統合
- **context/:** LLM 呼び出し前のコンテキスト最適化。トークン予算管理を分離
- **llm/:** LLM 関連を隔離。プロンプトと構造化出力スキーマを明示的に管理
- **renderers/:** 出力フォーマットを Strategy パターンで拡張可能に
- **output/:** 出力生成と検証を分離。spec 準拠チェックを明示
- **cache/:** 増分ビルドのためのキャッシュ抽象。実装交換可能
- **types/:** 共通型定義を一元化。循環依存を防止
- **utils/:** 横断的ユーティリティ。ドメインロジックを含まない

## Architectural Patterns

### Pattern 1: Pipeline Pattern (unified-style)

**What:** 各処理段階を独立したプラグインとして連結し、データを順次変換するパターン

**When to use:**
- 入力から出力への明確な変換フローがある
- 各段階が独立してテスト可能であるべき
- 段階の追加・削除・順序変更が必要

**Trade-offs:**
- ✅ 関心の分離が明確
- ✅ 各段階を独立してテスト可能
- ✅ 段階の再利用・組み合わせが容易
- ❌ デバッグ時に全段階を追跡する必要
- ❌ 段階間のデータ変換オーバーヘッド

```typescript
// 例: unified-style パイプライン
const result = await pipeline()
  .use(extract, { type: 'markdown' })
  .use(normalize)
  .use(summarize, { llm: 'gpt-5-nano' })
  .use(render, { format: 'llms-txt' })
  .process(source);
```

### Pattern 2: Strategy Pattern for Extractors

**What:** 同一インターフェースで複数の実装を切り替え可能にするパターン

**When to use:**
- 入力形式（Markdown/TypeDoc/OpenAPI）によって処理が異なる
- 新しい Extractor を追加する可能性がある
- 実行時に適切な実装を選択する必要

**Trade-offs:**
- ✅ 新しい Extractor を既存コードを変更せず追加
- ✅ テスト時にモック実装と交換容易
- ❌ インターフェース設計に注意が必要
- ❌ 共通インターフェースに収まらない特殊ケースの扱い

```typescript
interface Extractor {
  canHandle(source: SourceInfo): boolean;
  extract(source: Source): Promise<IRDocument>;
}

class ExtractorRegistry {
  private extractors: Extractor[] = [];
  
  register(extractor: Extractor): void { /* ... */ }
  
  findFor(source: SourceInfo): Extractor {
    return this.extractors.find(e => e.canHandle(source));
  }
}
```

### Pattern 3: Result/Either Pattern for Error Handling

**What:** 例外の代わりに成功/失敗を型で表現し、エラーを値として扱うパターン

**When to use:**
- 期待されるエラー（パース失敗等）と例外的エラーを区別したい
- エラー情報を集約して後で処理したい
- Worker 間でエラーを安全に伝播させたい

**Trade-offs:**
- ✅ エラーハンドリングが明示的で見逃しにくい
- ✅ エラーの型安全性
- ✅ 部分的成功を表現可能
- ❌ コードが冗長になりやすい
- ❌ TypeScript の型推論が複雑になる場合あり

```typescript
type Result<T, E = Error> = 
  | { success: true; data: T }
  | { success: false; error: E };

async function extract(source: Source): Promise<Result<IRDocument, ExtractError>> {
  try {
    const doc = await doExtract(source);
    return { success: true, data: doc };
  } catch (e) {
    return { success: false, error: new ExtractError(e) };
  }
}
```

### Pattern 4: Content-Addressable Cache

**What:** コンテンツのハッシュ値をキーとしてキャッシュし、内容が同じなら再利用するパターン

**When to use:**
- 同一入力から同一出力が保証される処理
- 増分ビルドで変更のない部分をスキップしたい
- ビルド間でキャッシュを共有したい

**Trade-offs:**
- ✅ 決定論的なキャッシュヒット
- ✅ ファイル名変更でもキャッシュ有効
- ✅ ビルド間で自然に共有可能
- ❌ ハッシュ計算のオーバーヘッド
- ❌ 入力の完全な列挙が必要

```typescript
interface CacheStore {
  get(hash: string): Promise<CachedResult | null>;
  set(hash: string, result: CachedResult): Promise<void>;
}

function computeInputHash(source: Source, config: Config): string {
  return crypto.createHash('sha256')
    .update(source.content)
    .update(JSON.stringify(config))
    .digest('hex');
}
```

## Data Flow

### Pipeline Flow

```
                          repos.yaml
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      CONFIG LOADING                              │
│  YAML Parse → Schema Validate → OSSConfig[]                     │
└─────────────────────────────────┬───────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                     CHANGE DETECTION                             │
│  Git Status → Content Hash → Compare Cache → ChangedOSS[]       │
└─────────────────────────────────┬───────────────────────────────┘
                                  │
                    ┌─────────────┴─────────────┐
                    ▼                           ▼
             [Changed OSS]              [Unchanged OSS]
                    │                           │
                    ▼                           ▼
             Process in Worker          Load from Cache
                    │                           │
                    ▼                           │
┌─────────────────────────────────────────────────────────────────┐
│                    WORKER PIPELINE (per OSS)                     │
│                                                                  │
│  ┌──────────────┐  Source files (MD/TS/YAML)                    │
│  │              │      │                                         │
│  │   EXTRACT    │ ←────┘                                         │
│  │              │  Markdown: remark AST parse                    │
│  │              │  TypeDoc: API extraction                       │
│  │              │  OpenAPI: spec parse                           │
│  └──────┬───────┘                                                │
│         │ ExtractedDoc[]                                         │
│         ▼                                                        │
│  ┌──────────────┐                                                │
│  │              │  Normalize structure                           │
│  │   NORMALIZE  │  Resolve references                            │
│  │     → IR     │  Validate against schema                       │
│  │              │                                                │
│  └──────┬───────┘                                                │
│         │ IRDocument (immutable, validated)                      │
│         ▼                                                        │
│  ┌──────────────┐                                                │
│  │   CONTEXT    │  Calculate token counts                        │
│  │   BUDGET     │  Apply priority scoring                        │
│  │              │  Select within budget                          │
│  └──────┬───────┘                                                │
│         │ BudgetedContext                                        │
│         ▼                                                        │
│  ┌──────────────┐                                                │
│  │              │  Summarize (1-2 sentences)                     │
│  │ LLM EDITOR   │  Unify expression                              │
│  │              │  Extract caveats                               │
│  │              │  ※ Does NOT create facts                       │
│  └──────┬───────┘                                                │
│         │ EditedIR                                               │
│         ▼                                                        │
│  ┌──────────────┐                                                │
│  │              │  IR → Markdown (llms.txt format)               │
│  │   RENDER     │  Apply templates                               │
│  │              │  Generate per-OSS output                       │
│  └──────┬───────┘                                                │
│         │ RenderedOutput                                         │
└─────────┼───────────────────────────────────────────────────────┘
          │
          └─────────────────┬───────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│                      AGGREGATE                                   │
│                                                                  │
│  Collect all RenderedOutput[] (from workers + cache)            │
│         │                                                        │
│         ▼                                                        │
│  ┌──────────────────────────────────────────────────────┐       │
│  │              OUTPUT GENERATION                        │       │
│  │                                                       │       │
│  │  ┌─────────────┐  H1 + summary + ## sections          │       │
│  │  │  llms.txt   │  Links only, discovery-focused       │       │
│  │  └─────────────┘                                      │       │
│  │                                                       │       │
│  │  ┌─────────────┐  Full content (non-optional)         │       │
│  │  │llms-full.txt│  Inline documentation                │       │
│  │  └─────────────┘                                      │       │
│  │                                                       │       │
│  │  ┌─────────────┐  Complete (with Optional section)    │       │
│  │  │  optional   │  Low-priority content included       │       │
│  │  └─────────────┘                                      │       │
│  └──────────────────────────────────────────────────────┘       │
│         │                                                        │
│         ▼                                                        │
│  ┌──────────────┐                                                │
│  │   VALIDATE   │  Check llms.txt spec compliance                │
│  │    OUTPUT    │  Verify size limits (2MB/5MB)                  │
│  └──────────────┘                                                │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Key Data Flows

1. **Config → Orchestrator:** repos.yaml を読み込み、OSSConfig[] に変換。Zod でスキーマ検証
2. **ChangeDetector → WorkerPool:** 変更された OSS のみを処理対象として Worker に割り当て
3. **Extractor → IR:** 各 Extractor が抽出した生データを正規化された IR に変換（真実の源）
4. **IR → LLM Editor:** IR の構造は保持しつつ、テキスト部分のみを編集（要約・統一）
5. **LLM Editor → Renderer:** 編集済み IR を llms.txt/llms-full.txt 形式に変換
6. **Workers → Aggregator:** 各 Worker の出力を集約し、最終的な出力ファイルを生成

## Anti-Patterns

### Anti-Pattern 1: LLM as Truth Creator

**What people do:** LLM に API 仕様やエンドポイント情報を「生成」させる

**Why it's wrong:**
- LLM はハルシネーションを起こす可能性がある
- 再現性がない（同じ入力でも異なる出力）
- 誤った情報が llms.txt に含まれると、下流の LLM も誤る
- デバッグ・検証が困難

**Do this instead:**
- Extractor が抽出した事実のみを真実とする
- LLM は「編集者」として、表現の統一・要約・注意点抽出のみ行う
- 構造化出力スキーマで LLM の出力を制約する
- 元の IR との diff を取り、大きな変更を検知・警告

### Anti-Pattern 2: Monolithic Worker

**What people do:** 全 OSS を単一プロセスで順次処理、エラーで全体が停止

**Why it's wrong:**
- 1つの OSS のエラーが全体を停止させる
- 並列処理の恩恵を受けられない
- メモリリークが累積する
- 部分的な成功を保存できない

**Do this instead:**
- 1 OSS = 1 Worker（サンドボックス）で隔離
- p-queue で並列度を制御
- 各 Worker の結果を独立して保存
- エラーは集約して後でレポート

### Anti-Pattern 3: Implicit Dependencies

**What people do:** 増分ビルドで、入力の一部しか追跡せずキャッシュを無効化し損ねる

**Why it's wrong:**
- 設定変更、依存ファイル、LLM プロンプトの変更が反映されない
- キャッシュが stale になり、出力が一貫しない
- バグの原因特定が困難

**Do this instead:**
- 全ての入力要素をハッシュ計算に含める
- content + config + prompt version + extractor version
- 依存関係を明示的に宣言・検証
- キャッシュミス時は警告ログを出力

### Anti-Pattern 4: Unbounded Context

**What people do:** 全ドキュメントを LLM に一度に送信し、トークン制限を超過

**Why it's wrong:**
- API エラーまたは切り詰めで情報欠落
- コスト爆発
- LLM の性能低下（長すぎるコンテキスト）

**Do this instead:**
- Context Budgeter でトークン予算を事前計算
- 優先度スコアで重要コンテンツを選別
- チャンク分割して複数回呼び出し
- llms-full.txt のサイズ制限（2MB）を強制

### Anti-Pattern 5: String-Based IR Manipulation

**What people do:** IR を JSON 文字列として操作、正規表現で変換

**Why it's wrong:**
- 構造の整合性が保証されない
- 型安全性がない
- エッジケースでバグが発生しやすい

**Do this instead:**
- Zod スキーマで IR を定義
- parse → transform → serialize の流れ
- AST レベルで操作（remark/unified）
- 各変換後にスキーマ検証

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| **GitHub API** | REST API via Octokit | repos.yaml で指定されたリポジトリの clone/pull |
| **OpenAI API** | Structured Outputs | gpt-5-nano、JSON Schema で出力を制約 |
| **File System** | Node.js fs/promises | キャッシュ保存、出力書き込み |
| **Git** | simple-git または isomorphic-git | 変更検知、コミットハッシュ取得 |

### Internal Integration Points

| Point | From | To | Data |
|-------|------|-----|------|
| Worker spawn | Orchestrator | Worker | OSSConfig + context |
| Worker result | Worker | Orchestrator | Result<RenderedOutput, Error> |
| Extractor selection | Worker | ExtractorRegistry | SourceInfo → Extractor |
| Cache lookup | Worker | CacheStore | hash → CachedResult |
| LLM call | LLMEditor | OpenAI API | BudgetedContext → EditedIR |

## Implementation Recommendations

### Phase 1: Core Pipeline (MVP)

1. CLI + Config loading (repos.yaml + Zod)
2. Single OSS processing（並列化なし）
3. Markdown Extractor のみ
4. IR スキーマ定義
5. Basic Renderer（llms.txt 形式）

### Phase 2: Parallelization & Caching

1. p-queue によるワーカープール
2. Content-addressable cache
3. Change detection（Git hash ベース）
4. エラー隔離とリカバリー

### Phase 3: LLM Integration

1. Context Budgeter 実装
2. OpenAI Structured Outputs 統合
3. 要約・表現統一プロンプト設計
4. 出力バリデーション

### Phase 4: Full Feature

1. TypeDoc / OpenAPI Extractors
2. llms-full.txt / optional 生成
3. CI/CD 統合（GitHub Actions）
4. 詳細なロギング・メトリクス

## Proposed Structure Evaluation

### Original Proposal

```
src/
├─ cli.ts               # エントリーポイント
├─ orchestrator/        # 増分・並列・集計
├─ worker/              # 1 OSS = 1 sandbox
├─ extractors/          # OpenAPI / TypeDoc 等
├─ ir/                  # 中間表現（truth）
├─ context/             # ContextPackager / Budgeter
├─ llm/                 # LLM editor（構造化出力）
├─ renderers/           # Markdown生成
├─ llms_txt/            # llms.txt生成・検証
├─ full/                # llms-full.txt生成
└─ utils/
```

### Evaluation

| Aspect | Assessment | Recommendation |
|--------|------------|----------------|
| **Overall** | パイプラインの責務分離は適切 | 維持 |
| **cli.ts** | ファイル単体で十分 | 維持 |
| **orchestrator/** | 責務が明確 | 維持 |
| **worker/** | サンドボックス化の方針が良い | 維持 |
| **extractors/** | Strategy パターンに適している | 維持 |
| **ir/** | SSOT として適切 | 維持 |
| **context/** | LLM 呼び出し前処理として適切 | 維持 |
| **llm/** | LLM 関連の隔離として適切 | 維持 |
| **renderers/** | 出力形式の抽象化として適切 | 維持 |
| **llms_txt/ + full/** | 類似機能が分散 | **`output/` に統合** |
| **config/** | 設定管理が欠落 | **追加** |
| **cache/** | 増分ビルドに必須 | **追加** |
| **types/** | 共通型の一元化が欠落 | **追加** |

### Key Improvements

1. **`llms_txt/` と `full/` を `output/` に統合**
   - 両者は出力形式の違いのみで、同一の責務
   - Renderer が形式を決定し、output/ が書き出しを担当

2. **`config/` を追加**
   - repos.yaml のスキーマ定義と読み込み
   - 環境変数の管理
   - 設定のバリデーション

3. **`cache/` を追加**
   - 増分ビルドの要
   - Content-addressable storage の実装
   - キャッシュ無効化ロジック

4. **`types/` を追加**
   - 共通型定義（Result, Error types 等）
   - 循環依存の防止
   - 型のドキュメント化

## Sources

- [llms.txt Specification](https://llmstxt.org) - 公式仕様、Jeremy Howard 作成
- [FastHTML llms.txt Example](https://www.fastht.ml/docs/llms.txt) - 実装例
- [unified/remark](https://unifiedjs.com) - Markdown パイプライン処理
- [p-queue](https://github.com/sindresorhus/p-queue) - 並列制御ライブラリ
- [Gradle Incremental Builds](https://docs.gradle.org/current/userguide/incremental_build.html) - 増分ビルドパターン
- [Turbopack Architecture](https://nextjs.org/blog/turbopack-incremental-computation) - 増分計算
- [BullMQ Sandboxed Processors](https://docs.bullmq.io/guide/workers/sandboxed-processors) - Worker 隔離パターン
- [OpenAI Structured Outputs](https://platform.openai.com/docs/guides/structured-outputs) - LLM 出力制約
- [MLIR Language Reference](https://mlir.llvm.org/docs/LangRef/) - IR 設計パターン

---
*Architecture research for: llms.txt 生成パイプライン*
*Researched: 2026-02-04*
