# Phase 3 Context: Context Indexing

**Gathered:** 2026-02-05
**Status:** Ready for planning

## Decisions

以下は確定した設計判断。Planner はこれらを尊重すること。

### IndexGraph の構造設計

**グラフの基本構造:**
- **方向性:** 双方向グラフ — A→B と B←A の両方を記録
- **ノード粒度:** 階層構造 — ドキュメントノードとセクションノードを両方持つ
- **重み付け:** なし（v1）— すべてのリンクは等価として扱う
- **アンカー:** 別々に記録 — ドキュメントレベル + セクションレベル

**ノードの型定義（イメージ）:**
```typescript
interface GraphNode {
  id: string;              // "/hooks/use-state" or "/hooks/use-state#examples"
  type: 'document' | 'section';
  path: string;            // ファイルパス
  anchor?: string;         // セクション ID（あれば）
  title: string;
  wordCount: number;
  category: string;        // ディレクトリから導出
  inboundLinks: string[];  // このノードを参照するノードの ID
  outboundLinks: string[]; // このノードが参照するノードの ID
}
```

**グラフ traversal:**
- 基本はドキュメント単位で traversal
- セクション単位のリンク解決は必要に応じて drill down

---

### トピック境界とパケット分割

**基本ルール:** 1 ドキュメント = 1 トピック = 1 パケット

**例外処理:**
- wordCount > 5,000 の大きなドキュメントは h2 レベルで分割
- 分割後の各パケットは元ドキュメントへの参照を保持

**パケットの構造（イメージ）:**
```typescript
interface ContextPacket {
  id: string;              // トピック ID
  source: {
    documentId: string;    // 元ドキュメント
    sectionId?: string;    // 分割された場合のセクション
  };
  title: string;
  category: string;
  wordCount: number;
  content: IRContent[];    // IR ノードの配列
  links: {
    internal: string[];    // 内部リンク先 ID
    external: string[];    // 外部 URL
  };
}
```

**分割アルゴリズム:**
1. ドキュメントの wordCount をチェック
2. 閾値以下ならそのまま 1 パケット
3. 閾値超過なら h2 セクション単位で分割
4. 分割後も閾値超過なら h3 で再分割（再帰）

---

### 段階開示のためのメタデータ

**v1 で持つメタデータ:**

| フィールド | 型 | 導出方法 |
|------------|-----|----------|
| `category` | string | ディレクトリパスから自動導出（例: `hooks`, `reference`, `learn`） |
| `inboundLinkCount` | number | グラフ構築時にカウント |
| `outboundLinkCount` | number | グラフ構築時にカウント |

**v1 で見送るメタデータ:**
- 優先度スコア（必要なら被リンク数で代用可能）
- 明示的な依存関係（自動判定困難）
- 難易度レベル（ソースにメタデータなし）

**カテゴリ導出ルール:**
```
docs/hooks/useState.md     → category: "hooks"
docs/reference/react.md    → category: "reference"
docs/learn/thinking.md     → category: "learn"
docs/index.md              → category: "root"
```

---

### リンク解決とエラーハンドリング

**リンクの分類:**

| 種類 | 判定基準 | IndexGraph での扱い |
|------|----------|---------------------|
| 内部リンク | 同一リポジトリ内の .md ファイル | グラフに含める |
| 外部リンク | `http://`, `https://` で始まる | `external: true` で記録、グラフには含めない |
| 未解決リンク | 参照先が存在しない | `unresolved: true` で記録、警告ログ |

**エラーハンドリング戦略:**

| ケース | 対応 |
|--------|------|
| 存在しないドキュメントへのリンク | 警告ログ、unresolved フラグ、ビルド継続 |
| 存在しないアンカーへのリンク | ドキュメントレベルに fallback、警告ログ |
| 循環参照 | 許容（グラフには循環があり得る） |

**エラー報告:**
```
[WARN] Unresolved link: /hooks/use-state.md → /api/non-existent.md
[WARN] Unresolved anchor: /hooks/use-effect.md#unknown-section

Summary: 3 unresolved links found (see report for details)
```

---

## Claude's Discretion

以下は Claude が実装時に判断してよい領域。

- グラフのデータ構造（隣接リスト vs 隣接行列 vs ライブラリ使用）
- パケット分割の具体的な閾値（5,000 words は目安）
- カテゴリ名の正規化ルール
- 警告メッセージのフォーマット
- 中間ファイルの保存形式

---

## Deferred Ideas

Phase 3 のスコープ外。将来のフェーズで検討。

- **重み付きグラフ** — 参照頻度や位置ベースの重要度（v1.x）
- **依存関係の自動推定** — 「B を読む前に A を読むべき」の判定（v2）
- **セマンティッククラスタリング** — 意味的な類似度でトピックをグループ化（v2）
- **優先度スコアリング** — PageRank 的なアルゴリズムで重要度を計算（v1.x）
- **未解決リンクの自動修正提案** — 類似パスの候補を提示（v2）

---

## Dependencies

### 前提フェーズ
- Phase 2: IR が `.cache/{repo}/ir.json` に存在すること

### 入力データ
- IRDocument（ルートノード）
- IRSection[]（2,987 セクション）
- リンク情報（3,766 リンク）

### 出力データ
- IndexGraph（グラフ構造）
- ContextPacket[]（パケット配列）
- 永続化先: `.cache/{repo}/index-graph.json`, `.cache/{repo}/packets.json`

---

## Notes

### Phase 4 への接続点

Phase 3 で生成するパケットが Phase 4 (Context Optimization) の入力となる。

```typescript
// Phase 4 での使用イメージ
const packets = await loadPackets('.cache/react/packets.json');
const budgeted = applyTokenBudget(packets, { maxTokens: 100000 });
const redacted = removeSecrets(budgeted);
```

### 設計原則の適用

- **段階開示の土台**: IndexGraph が「次に読むべきコンテンツ」の判断基盤
- **最小・高信号**: 1 トピック = 1 パケットで粒度を保証
- **Fault Isolation**: 未解決リンクでビルドを止めない

---
*Context gathered: 2026-02-05*
