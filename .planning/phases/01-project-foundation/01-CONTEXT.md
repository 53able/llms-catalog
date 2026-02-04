# Phase 1 Context: Project Foundation

**Gathered:** 2026-02-04
**Status:** Ready for planning

## Implementation Approach

### Directory Structure

Phase 1 では、将来の拡張を見据えつつ最小限の構造を実装する：

```
contextforge/
├── package.json              # ESM, Node.js 22+, bin 設定
├── tsconfig.json             # strict mode, ESM 出力
├── repos.yaml                # 対象 OSS 定義（React.js）
├── .env.example              # 環境変数テンプレート
├── .gitignore                # .cache/, node_modules/, output/
├── src/
│   ├── cli.ts                # CLI エントリーポイント (INFR-01)
│   ├── commands/
│   │   └── generate.ts       # generate コマンド実装
│   ├── config/
│   │   ├── index.ts          # 設定エクスポート
│   │   ├── schema.ts         # Zod スキーマ定義 (CONF-02)
│   │   ├── loader.ts         # repos.yaml 読み込み (CONF-01)
│   │   └── env.ts            # 環境変数管理 (CONF-03)
│   ├── git/
│   │   └── checkout.ts       # shallow clone 実装 (EXTR-01)
│   ├── types/
│   │   ├── index.ts          # 型エクスポート
│   │   ├── config.ts         # 設定型定義
│   │   └── result.ts         # Result<T, E> パターン
│   └── utils/
│       ├── logger.ts         # 構造化ロギング
│       └── fs.ts             # ファイル操作ヘルパー
├── .cache/                   # Git clone 先 (gitignore)
└── output/                   # 生成物出力先 (Phase 7)
```

### Key Design Decisions

#### INFR-01: CLI エントリーポイント

**アプローチ:** Commander.js によるサブコマンド構造

```typescript
// src/cli.ts
import { Command } from 'commander';
import { generate } from './commands/generate.js';

const program = new Command()
  .name('llms-catalog')
  .description('Generate llms.txt catalogs from OSS documentation')
  .version('0.1.0');

program
  .command('generate')
  .description('Generate llms.txt for configured repositories')
  .option('-c, --config <path>', 'Path to repos.yaml', 'repos.yaml')
  .option('--dry-run', 'Validate config without processing')
  .action(generate);

program.parse();
```

**package.json bin 設定:**
```json
{
  "name": "llms-catalog",
  "type": "module",
  "bin": {
    "llms-catalog": "./dist/cli.js"
  }
}
```

---

#### CONF-01: repos.yaml 定義

**アプローチ:** YAML で宣言的に OSS を定義

```yaml
# repos.yaml
version: "1"

repositories:
  - name: react
    repo: https://github.com/facebook/react
    branch: main
    docs_path: docs/        # optional: ドキュメントのパス
    extractors:             # optional: 使用する Extractor
      - markdown
    metadata:               # optional: 追加メタデータ
      description: "A JavaScript library for building user interfaces"
      website: https://react.dev
```

**設計判断:**
- `version`: 将来のスキーマ変更に対応
- `docs_path`: デフォルトは `/` (リポジトリ全体)
- `extractors`: Phase 2 以降で使用、Phase 1 では無視
- `metadata`: llms.txt の blockquote に使用

---

#### CONF-02: Zod スキーマ

**アプローチ:** Zod v4 で repos.yaml を厳密にバリデーション

```typescript
// src/config/schema.ts
import { z } from 'zod';

export const RepositorySchema = z.object({
  name: z.string().min(1).regex(/^[a-z0-9-]+$/),
  repo: z.string().url().startsWith('https://github.com/'),
  branch: z.string().default('main'),
  docs_path: z.string().default('/'),
  extractors: z.array(z.enum(['markdown', 'typedoc', 'openapi']))
    .default(['markdown']),
  metadata: z.object({
    description: z.string().optional(),
    website: z.string().url().optional(),
  }).optional(),
});

export const ReposConfigSchema = z.object({
  version: z.literal('1'),
  repositories: z.array(RepositorySchema).min(1),
});

export type ReposConfig = z.infer<typeof ReposConfigSchema>;
export type Repository = z.infer<typeof RepositorySchema>;
```

**バリデーションエラーの表示:**
```typescript
// src/config/loader.ts
import { ZodError } from 'zod';

function formatZodError(error: ZodError): string {
  return error.errors.map(e => 
    `  - ${e.path.join('.')}: ${e.message}`
  ).join('\n');
}
```

---

#### CONF-03: 環境変数

**アプローチ:** プレフィックス `LLMS_` で環境変数を管理

```typescript
// src/config/env.ts
import { z } from 'zod';

const EnvSchema = z.object({
  LLMS_MODEL: z.string().default('gpt-5-nano'),
  LLMS_CONCURRENCY: z.coerce.number().int().min(1).default(1),
  LLMS_MAX_SIZE: z.coerce.number().int().min(1024).default(2 * 1024 * 1024), // 2MB
  LLMS_CACHE_DIR: z.string().default('.cache'),
  LLMS_OUTPUT_DIR: z.string().default('output'),
});

export type EnvConfig = z.infer<typeof EnvSchema>;

export function loadEnv(): EnvConfig {
  return EnvSchema.parse(process.env);
}
```

**環境変数一覧:**

| 変数名 | 説明 | デフォルト |
|--------|------|-----------|
| `LLMS_MODEL` | LLM モデル名 | `gpt-5-nano` |
| `LLMS_CONCURRENCY` | 並列処理数 | `1` |
| `LLMS_MAX_SIZE` | llms-full.txt 最大サイズ (bytes) | `2097152` (2MB) |
| `LLMS_CACHE_DIR` | Git clone 先ディレクトリ | `.cache` |
| `LLMS_OUTPUT_DIR` | 出力先ディレクトリ | `output` |

---

#### EXTR-01: Git shallow clone

**アプローチ:** simple-git で shallow clone、既存キャッシュは pull で更新

```typescript
// src/git/checkout.ts
import simpleGit, { SimpleGit } from 'simple-git';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Result, ok, err } from '../types/result.js';

interface CheckoutOptions {
  cacheDir: string;
  depth?: number;
}

export async function checkout(
  repo: Repository,
  options: CheckoutOptions
): Promise<Result<string, Error>> {
  const targetDir = join(options.cacheDir, repo.name);
  const git: SimpleGit = simpleGit();

  try {
    if (existsSync(targetDir)) {
      // 既存キャッシュを更新
      const localGit = simpleGit(targetDir);
      await localGit.fetch(['--depth', '1']);
      await localGit.reset(['--hard', `origin/${repo.branch}`]);
    } else {
      // 新規 shallow clone
      await git.clone(repo.repo, targetDir, [
        '--depth', String(options.depth ?? 1),
        '--single-branch',
        '--branch', repo.branch,
      ]);
    }
    return ok(targetDir);
  } catch (e) {
    return err(e instanceof Error ? e : new Error(String(e)));
  }
}
```

**設計判断:**
- `--depth=1`: 履歴を最小化、ダウンロード時間短縮
- `--single-branch`: 指定ブランチのみ取得
- 既存キャッシュは `fetch + reset` で更新（再clone より高速）
- `.cache/{name}/` にリポジトリ名でディレクトリ作成

---

### Result パターン

**アプローチ:** 例外の代わりに Result 型でエラーを値として扱う

```typescript
// src/types/result.ts
export type Result<T, E = Error> =
  | { success: true; data: T }
  | { success: false; error: E };

export const ok = <T>(data: T): Result<T, never> => ({ success: true, data });
export const err = <E>(error: E): Result<never, E> => ({ success: false, error });

export function unwrap<T, E>(result: Result<T, E>): T {
  if (result.success) return result.data;
  throw result.error;
}
```

---

## Assumptions

1. **Node.js 22+ が利用可能**: ESM ネイティブ、`require(esm)` サポート
2. **pnpm を使用**: corepack で有効化済み
3. **GitHub 公開リポジトリのみ**: 認証不要で clone 可能
4. **repos.yaml はプロジェクトルートに配置**: `--config` オプションで変更可能
5. **Phase 1 では単一 OSS (React.js) で検証**: 並列処理は Phase 2 以降
6. **LLM 呼び出しは Phase 1 では行わない**: 環境変数設定の仕組みのみ用意

## Open Questions

特になし。タスク指定とリサーチドキュメントで要件は明確。

## Dependencies

### 外部依存 (npm packages)

| Package | Version | Purpose |
|---------|---------|---------|
| `commander` | ^13.0.0 | CLI フレームワーク |
| `zod` | ^3.24.0 | スキーマバリデーション |
| `yaml` | ^2.7.0 | YAML パース |
| `simple-git` | ^3.30.0 | Git 操作 |
| `typescript` | ^5.7.0 | 型システム |
| `tsx` | ^4.19.0 | TypeScript 実行 |
| `tsup` | ^8.4.0 | バンドル |

### 前提フェーズ

なし（Phase 1 は最初のフェーズ）

## Notes

### Phase 1 の Success Criteria と検証方法

| # | Criteria | 検証方法 |
|---|----------|---------|
| 1 | `npx llms-catalog generate` で処理開始 | `pnpm build && npx . generate` |
| 2 | repos.yaml に React.js 定義し読み込み | コンソールに Repository 情報表示 |
| 3 | 不正 repos.yaml でバリデーションエラー | 無効なYAML でエラーメッセージ確認 |
| 4 | 環境変数 `LLMS_MODEL`, `LLMS_CONCURRENCY` 設定 | `env LLMS_MODEL=test npx . generate` |
| 5 | React.js が .cache/ に shallow clone | `.cache/react/` ディレクトリ確認 |

### Phase 2 への接続点

Phase 1 で作成する `Repository` 型と `checkout` 関数が Phase 2 の Markdown Extractor の入力となる。

```typescript
// Phase 2 での使用イメージ
const repoPath = await checkout(repository, { cacheDir: '.cache' });
const ir = await extractMarkdown(repoPath, repository.docs_path);
```

### 設計原則の適用

- **Result パターン**: Git clone 失敗を例外でなく値として扱い、部分的成功を許容
- **Zod スキーマ**: 設定の型安全性を保証、早期にバリデーションエラーを検出
- **環境変数分離**: 機密情報（将来の API キー）をコードから分離

---
*Context gathered: 2026-02-04*
