# Phase 2 Context: Markdown Extraction

**Gathered:** 2026-02-04
**Status:** Ready for planning

## Decisions

以下は確定した設計判断。Planner はこれらを尊重すること。

### IR（中間表現）の構造設計

**ノードタイプ（v1）:**
```typescript
type IRNodeType =
  | 'document'    // ルートノード
  | 'section'     // 見出しで区切られたセクション
  | 'paragraph'   // 段落
  | 'codeBlock'   // コードブロック
  | 'link'        // 内部/外部リンク
  | 'list'        // リスト
  | 'listItem'    // リストアイテム
  | 'table'       // テーブル
  | 'blockquote'  // 引用
  | 'inlineCode'; // インラインコード
```

**階層構造:** セクションは見出しレベルに基づいてネスト
- h1 → h2 → h3 の親子関係を維持
- Document > Section > Section > ... の再帰構造

**メタデータ:** 各ノードに以下を持たせる
- `source`: { path: string, line: number } — 元ファイルの位置
- `id`: string — セクション ID（見出しから slug 生成）
- `title`: string — セクションタイトル（section のみ）
- `wordCount`: number — 単語数（トークン推定用）

**永続化:** `.cache/{repo}/ir.json` に JSON 形式で保存
- デバッグ容易
- 増分ビルドの基盤（将来）

---

### Markdown マッピング戦略

**変換対象:**
| Markdown 要素 | IR ノード | 備考 |
|---------------|-----------|------|
| `# Heading` | `section` | レベルに応じてネスト |
| 段落 | `paragraph` | テキストコンテンツ |
| ` ```code``` ` | `codeBlock` | 言語情報を保持 |
| `[text](url)` | `link` | 内部/外部を区別 |
| `- item` / `1. item` | `list` + `listItem` | ordered/unordered を区別 |
| `| table |` | `table` | 行・列構造を保持 |
| `> quote` | `blockquote` | ネスト可能 |
| `` `code` `` | `inlineCode` | 段落内のコード |

**無視対象:**
- HTML タグ（`<div>`, `<span>` など） — LLM コンテキストに不要
- コメント（`<!-- -->`) — メタ情報
- 画像（`![alt](src)`） — v1 では対象外
- Admonition（Note, Warning など） — v1.x で追加検討

**Frontmatter 処理:**
- YAML frontmatter を解析し、`document.metadata` に格納
- `title`, `description`, `sidebar_label` などを抽出

---

### 複数ファイル統合

**ディレクトリ構造のマッピング:**
```
.cache/react/docs/
├── index.md          → /
├── getting-started/
│   ├── index.md      → /getting-started
│   └── installation.md → /getting-started/installation
└── hooks/
    ├── useState.md   → /hooks/use-state
    └── useEffect.md  → /hooks/use-effect
```

**ファイル処理順序:**
1. `index.md` を各ディレクトリで優先
2. それ以外はアルファベット順
3. 結果は予測可能な順序

**リンク解決:**
- 相対パス（`../api/foo.md`）を正規化
- `.md` 拡張子を除去
- アンカー（`#section`）を保持

---

### パース失敗時の挙動

**戦略:** Fault Isolation — 1ファイルの失敗で全体を止めない

**実装:**
1. 各ファイルを独立して処理
2. 失敗時はエラーログに記録し、スキップ
3. 処理完了後にサマリーを表示

**閾値:** 50% 以上のファイルが失敗した場合は全体を停止
- 深刻な問題（設定ミス、パーサーバグ）の早期検出

**エラー出力例:**
```
[WARN] Failed to parse: docs/legacy/old-api.md
  Error: Unexpected token at line 42

Summary: 47/50 files processed (3 skipped)
```

---

## Claude's Discretion

以下は Claude が実装時に判断してよい領域。

- remark プラグインの選択と組み合わせ
- IR の内部データ構造（配列 vs Map など）
- slug 生成アルゴリズムの詳細
- エラーメッセージのフォーマット
- ログレベルの粒度

---

## Deferred Ideas

Phase 2 のスコープ外。将来のフェーズで検討。

- **Image 対応** — 画像の参照とキャプション抽出（v1.x）
- **Admonition 対応** — Note, Warning などの特殊ブロック（v1.x）
- **MDX 対応** — JSX を含む Markdown（v2）
- **カスタム Extractor** — OpenAPI, TypeDoc との統合（Phase 別）

---

## Dependencies

### 前提フェーズ
- Phase 1: Git checkout が完了していること（`.cache/react/` が存在）

### 外部依存（npm packages）

| Package | Version | Purpose |
|---------|---------|---------|
| `unified` | ^11.0.0 | 処理パイプライン |
| `remark-parse` | ^11.0.0 | Markdown → AST |
| `remark-gfm` | ^4.0.0 | GitHub Flavored Markdown |
| `remark-frontmatter` | ^5.0.0 | YAML frontmatter |
| `yaml` | ^2.7.0 | frontmatter パース（既存） |
| `zod` | ^3.24.0 | IR スキーマ検証（既存） |

---

## Notes

### Phase 3 への接続点

Phase 2 で生成する IR が Phase 3 (Context Indexing) の入力となる。

```typescript
// Phase 3 での使用イメージ
const ir = await loadIR('.cache/react/ir.json');
const indexGraph = buildIndexGraph(ir);
const packets = packageContext(ir, indexGraph);
```

### 設計原則の適用

- **Extractor が真実の源**: Markdown パーサーが抽出した内容のみを IR に含める
- **Result パターン**: ファイル単位でエラーを値として扱い、部分的成功を許容
- **Zod スキーマ**: IR の型安全性を保証、不正データを早期検出

---
*Context gathered: 2026-02-04*
