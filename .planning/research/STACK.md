# Stack Research

**Domain:** llms.txt 生成パイプライン
**Researched:** 2026-02-04
**Confidence:** HIGH

## Recommended Stack

### Core Technologies
| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Node.js | ^22.12.0 (LTS) | ランタイム | 2025-2026年のLTS版。ESM完全サポート、`require(esm)` がデフォルト有効、GitHub Actions での安定サポート |
| TypeScript | ^5.7.0 | 型システム | 最新の型推論機能、ESM/CJSデュアルサポート、パフォーマンス改善 |
| unified/remark | remark@^15.0.1, unified@^11.0.5 | Markdown/AST解析 | 500+プラグインエコシステム、TypeScript完全対応、月間1100万DL、AST操作の柔軟性 |
| Zod | ^4.3.6 | スキーマ検証 | TypeScriptファースト設計、型推論自動生成、2kb軽量コア、tRPC/Next.js連携 |
| openai SDK | ^6.17.0 | LLM API | 公式SDK、ゼロ依存、TypeScript完全対応、Responses API対応 |

### Supporting Libraries
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| remark-parse | ^11.0.0 | Markdown→AST変換 | unified パイプラインでMarkdownをパースする時 |
| remark-gfm | ^4.0.0 | GitHub Flavored Markdown | テーブル、タスクリスト、脚注などGFM記法が必要な時 |
| remark-frontmatter | ^5.0.0 | YAML frontmatter | Markdownのメタデータ抽出が必要な時 |
| @apidevtools/swagger-parser | ^10.1.0 | OpenAPI解析・検証 | OpenAPI 3.0/3.1スキーマの検証、$ref解決、バンドルが必要な時 |
| openapi-typescript | ^7.0.0 | OpenAPI→TypeScript型 | OpenAPIスキーマからTypeScript型定義を生成する時 |
| TypeDoc | ^0.28.16 | TypeScript API抽出 | TypeScriptコードからAPIドキュメント構造を抽出する時 |
| ts-morph | ^27.0.2 | TypeScript AST操作 | TypeScriptコードのプログラマティック解析・変換が必要な時 |
| p-queue | ^9.1.0 | 並列制御・タスクキュー | 同時実行数制限、タスク優先度管理、レート制限が必要な時 |
| simple-git | ^3.30.0 | Git操作 | リポジトリのクローン、差分検出、コミット履歴取得など |
| gray-matter | ^4.0.3 | Frontmatter解析 | Markdownファイルからメタデータを単独で抽出する時 |
| globby | ^14.0.0 | ファイル検索 | 複数パターンでのファイル検索、無視パターン対応 |

### Development Tools
| Tool | Purpose | Notes |
|------|---------|-------|
| tsx | TypeScript実行 | Node.js用の高速TypeScript実行環境、ESMネイティブ対応 |
| vitest | テストフレームワーク | Vite-native、ESM対応、高速、TypeScriptビルトイン |
| eslint + @typescript-eslint | 静的解析 | Flat config対応、TypeScript深層解析 |
| prettier | コードフォーマット | 一貫したコードスタイル維持 |
| tsup | バンドル | ESM/CJSデュアルビルド、dts生成、高速 |
| changesets | リリース管理 | モノレポ対応、CHANGELOG自動生成 |

## Installation

```bash
# パッケージマネージャーのセットアップ（pnpm推奨）
corepack enable
corepack prepare pnpm@latest --activate

# プロジェクト初期化
pnpm init

# Core dependencies
pnpm add unified remark remark-parse remark-gfm remark-frontmatter remark-stringify
pnpm add zod openai
pnpm add @apidevtools/swagger-parser openapi-typescript
pnpm add typedoc ts-morph
pnpm add p-queue simple-git
pnpm add gray-matter globby

# Dev dependencies
pnpm add -D typescript tsx vitest
pnpm add -D eslint @typescript-eslint/eslint-plugin @typescript-eslint/parser
pnpm add -D prettier
pnpm add -D tsup @types/node
```

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| unified/remark | marked | シンプルなMarkdown→HTML変換のみ必要で、AST操作が不要な場合。軽量で高速 |
| unified/remark | markdown-it | プラグインは必要だがunifiedエコシステムとの連携が不要な場合 |
| Zod | io-ts | 既存コードベースがfp-ts/関数型プログラミングで統一されている場合 |
| Zod | AJV | JSON Schemaとの互換性が必須、または極端なパフォーマンス最適化が必要な場合 |
| p-queue | bottleneck | APIレート制限の時間ベース制御が主目的で、タスクキュー機能が不要な場合（※6年間未更新に注意） |
| simple-git | isomorphic-git | ブラウザ環境でも動作が必要、またはネイティブgitコマンドに依存したくない場合 |
| simple-git | nodegit | 巨大リポジトリでの極端なパフォーマンスが必要な場合（※6年間未更新に注意） |
| TypeDoc | ts-morph (単体) | ドキュメント生成ではなく、コード生成・リファクタリングが主目的の場合 |
| openai SDK | Vercel AI SDK | 複数LLMプロバイダー間の切り替えが必要、またはストリーミングUIが主目的の場合 |
| openai SDK | fetch直接 | SDKオーバーヘッドを完全に排除したい場合（型安全性は自前で担保が必要） |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| nodegit | 6年間更新なし、ネイティブビルド依存でCI/CD環境で問題頻発 | simple-git |
| bottleneck | 6年間更新なし、ESM対応不完全 | p-queue |
| swagger-parser (古い版) | @apidevtools/swagger-parser に移行済み | @apidevtools/swagger-parser |
| ts-node | ESM対応が不安定、設定が複雑 | tsx |
| jest | ESM設定が複雑、TypeScript設定が煩雑 | vitest |
| CommonJS (CJS) | 2025年以降はESMが標準、ライブラリのESM onlyが増加 | ESM (type: "module") |
| openapi-generator | Java依存、過度に重い、カスタマイズ困難 | openapi-typescript + 手動組み合わせ |
| moment.js | 非推奨、サイズ大、代替あり | date-fns または Temporal API |

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| unified@11 | remark@15, remark-parse@11, remark-gfm@4 | 全てESM only、Node.js 16+必須 |
| TypeDoc@0.28 | TypeScript@5.0-5.7 | TypeDoc 0.28はTS5.7まで対応確認済み |
| ts-morph@27 | TypeScript@5.5-5.7 | 内部でTypeScript Compiler APIを使用 |
| openai@6 | Node.js@18+ | fetch API使用、Node.js 18以降必須 |
| Zod@4 | TypeScript@4.5+ | TS4.5以降で型推論が正常動作 |
| p-queue@9 | Node.js@18+ | ESM only、AbortController使用 |
| simple-git@3 | Node.js@18+ | ESM/CJSデュアル、git CLI必須 |
| vitest@3 | Node.js@18+ | Vite 6対応、ESMネイティブ |

## Architecture Recommendations

### プロジェクト構成
```
contextforge/
├── packages/
│   ├── core/           # スキーマ定義、共通ユーティリティ
│   ├── extractors/     # 各種Extractor実装
│   │   ├── markdown/
│   │   ├── openapi/
│   │   └── typedoc/
│   ├── normalizer/     # LLM要約・正規化
│   └── cli/            # CLIツール
├── .github/
│   └── workflows/      # CI/CDパイプライン
└── pnpm-workspace.yaml
```

### 増分ビルド戦略
1. **ファイルハッシュキャッシュ**: コンテンツのSHA256ハッシュで変更検出
2. **simple-git差分検出**: `git diff --name-only` で変更ファイル特定
3. **メタデータストア**: JSON/SQLiteで前回ビルド状態を永続化

### 並列処理パターン
```typescript
import PQueue from 'p-queue';

// OSS~100件の並列処理
const queue = new PQueue({
  concurrency: 10,           // 同時実行数
  intervalCap: 20,           // インターバルあたりの最大実行数
  interval: 1000,            // インターバル（ms）
  timeout: 30000,            // タイムアウト
});

// LLM API用（レート制限対応）
const llmQueue = new PQueue({
  concurrency: 3,            // gpt-5-nano のレート制限に応じて調整
  interval: 60000,           // 1分間隔
  intervalCap: 60,           // RPM制限に合わせる
});
```

## CI/CD Configuration

### GitHub Actions Workflow
```yaml
# .github/workflows/build.yml
name: Build llms.txt

on:
  push:
    branches: [main]
  schedule:
    - cron: '0 0 * * *'  # 毎日ビルド

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0  # 差分検出用

      - uses: pnpm/action-setup@v4
        with:
          version: 9

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: 'pnpm'

      - run: pnpm install --frozen-lockfile
      - run: pnpm run build
      
      - uses: actions/cache@v4
        with:
          path: .cache
          key: llms-txt-${{ hashFiles('**/sources.json') }}
          restore-keys: llms-txt-
          
      - run: pnpm run generate
      
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist/
```

## Sources

- [unified ecosystem](https://unifiedjs.com/) - remark/rehype公式ドキュメント
- [npm trends](https://npmtrends.com/) - パッケージ比較・ダウンロード数
- [npm compare](https://npm-compare.com/) - 詳細比較データ
- [OpenAI NPM Package](https://www.npmjs.com/package/openai) - 公式SDK v6.17.0
- [Zod Documentation](https://zod.dev/) - Zod v4公式
- [TypeDoc API](https://typedoc.org/api/) - TypeDoc v0.28.16
- [ts-morph Documentation](https://ts-morph.com/) - ts-morph v27
- [p-queue NPM](https://www.npmjs.com/package/p-queue) - p-queue v9.1.0
- [simple-git NPM](https://www.npmjs.com/package/simple-git) - simple-git v3.30.0
- [Node.js 22 Release Notes](https://nodejs.org/en/blog/release/v22.12.0) - LTS機能

---
*Stack research for: llms.txt 生成パイプライン*
*Researched: 2026-02-04*
