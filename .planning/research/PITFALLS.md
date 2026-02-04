# Pitfalls Research

**Domain:** llms.txt 生成パイプライン
**Researched:** 2026-02-04
**Confidence:** HIGH

## Critical Pitfalls

### Pitfall 1: LLM ハルシネーション（事実の捏造）

**What goes wrong:**
LLM が Extractor が抽出していない情報を「補完」として追加してしまう。例えば：
- 存在しないAPIエンドポイントの追加
- 実際と異なるバージョン番号の記載
- 架空の機能説明の挿入
- 類似プロジェクトの情報との混同

**Why it happens:**
- LLM は訓練データに基づいて「もっともらしい」情報を生成する傾向がある
- プロンプトで「改善」や「拡充」を指示すると、LLM は情報を追加しようとする
- コンテキストが不十分な場合、LLM は推測で補完する
- 類似名称のプロジェクト情報が混入する（例: `axios` vs `axiosist`）

**How to avoid:**
1. **Extraction-Editor 分離原則の厳守**: Extractor の出力を「真実の源」とし、LLM は編集・要約のみ許可
2. **Subtractive-only editing**: LLM に「情報の追加は禁止、削除・整理・言い換えのみ」と明示
3. **Source Attribution 必須化**: 生成された各文に対して、元の抽出データへの参照を要求
4. **NLI ベースの検証**: 生成文が元データから論理的に導出可能か Natural Language Inference で検証
5. **Diff ベースのレビュー**: 抽出データと生成結果の差分を自動検出し、追加情報にフラグを立てる

**Warning signs:**
- 抽出データに存在しない具体的な数値・日付が出現
- 「〜も可能です」「〜もサポートしています」等の曖昧な追加
- 生成物のトークン数が入力より大幅に増加

**Phase to address:** Design Phase（プロンプト設計）、Build Phase（検証パイプライン実装）

---

### Pitfall 2: 差分の不安定性（Non-determinism）

**What goes wrong:**
同一入力に対して異なる出力が生成され、Git diff が毎回発生。CI/CD が不必要に実行され、レビューが困難に。

**Why it happens:**
- **浮動小数点演算の非結合性**: GPU の行列演算は reduction 順序によって異なる丸め誤差が発生
- **動的バッチング**: 推論時のバッチサイズによって計算順序が変わる
- **サンプリングの確率性**: temperature > 0 や top-p/top-k の使用
- **API バックエンドの変更**: プロバイダー側のインフラ更新で `system_fingerprint` が変化

**How to avoid:**
1. **temperature=0 + seed 固定**: 決定論的に近い出力を得る（完全ではない）
2. **出力の正規化処理**: 生成後に空白・改行・リスト順序を正規化
3. **Semantic diff の採用**: 字句的でなく意味的な差分検出を使用
4. **Content hash ベースのキャッシュ**: 入力のハッシュで出力をキャッシュし、同一入力は再生成しない
5. **出力フォーマットの厳格化**: JSON Schema や structured output で形式を強制

**Warning signs:**
- 毎ビルドで数パーセントの OSS に diff が発生
- 空白・句読点のみの差分が頻発
- リストの順序だけが変わる変更

**Phase to address:** Build Phase（キャッシュ実装）、Operations Phase（正規化処理）

---

### Pitfall 3: トークン爆発（Token Cost Explosion）

**What goes wrong:**
大規模ドキュメント（100K+ トークン）の処理でコストが想定の 10-100 倍に膨張。

**Why it happens:**
- README、CHANGELOG、全 API ドキュメントをそのまま送信
- 出力トークンは入力の 2-5 倍のコスト
- 100 OSS × 10K tokens/OSS = 1M tokens/run
- 再生成の頻発でキャッシュが効かない

**How to avoid:**
1. **Markdown ファーストワークフロー**: HTML/JS を除去し最大 70% トークン削減
2. **階層的要約**: 長文は chunk → 要約 → 統合の多段処理
3. **Model Ladder**: 単純タスクは安価なモデル、複雑タスクのみ高性能モデル
4. **Context Caching 活用**: OpenAI の cached input tokens は通常の 10% のコスト
5. **トークン予算の設定**: OSS ごとに上限を設け、超過時は警告

**Warning signs:**
- 月額コストが線形でなく指数的に増加
- 特定 OSS の処理時間が著しく長い
- API レート制限に頻繁に到達

**Phase to address:** Design Phase（チャンク戦略設計）、Build Phase（コスト監視実装）

---

### Pitfall 4: エラー伝播（Cascade Failure）

**What goes wrong:**
1つの OSS の処理失敗が全パイプラインを停止、または不整合な部分生成状態に。

**Why it happens:**
- 同期的な逐次処理で例外が伝播
- 共有リソース（一時ファイル、DB 接続）の競合
- Fail-fast 設計による早期終了
- ロールバック機構の欠如

**How to avoid:**
1. **Fault Isolation**: 各 OSS を独立したワーカーで処理
2. **Circuit Breaker パターン**: 連続失敗時に一時的にスキップ
3. **Graceful Degradation**: 失敗 OSS は古いバージョンを維持
4. **Bulkhead パターン**: リソースプールを分離
5. **Dead Letter Queue**: 失敗項目を別キューに退避し後で再処理

**Warning signs:**
- 1 OSS の失敗で全 OSS の出力が古いまま
- 部分的に更新された不整合状態
- 再実行しても同じ箇所で失敗

**Phase to address:** Design Phase（並列処理アーキテクチャ）、Build Phase（エラーハンドリング）

---

### Pitfall 5: キャッシュ無効化の誤り

**What goes wrong:**
- 不要な再生成が発生（過剰な無効化）
- 古いキャッシュを使用（不十分な無効化）

**Why it happens:**
- ファイルの mtime ベースの無効化が不安定
- 依存関係の把握が不完全
- プロンプトテンプレート変更時のキャッシュクリア漏れ
- LLM モデルバージョン変更の検出漏れ

**How to avoid:**
1. **Content Hash ベースの無効化**: mtime でなくファイル内容のハッシュを使用
2. **依存グラフの明示化**: 入力→処理→出力の依存を明示的に定義
3. **Cache Key の構成要素**: `hash(source + prompt_template + model_version + config)`
4. **段階的キャッシュ**: Extraction, Editing, Formatting 各段階で独立キャッシュ
5. **キャッシュメタデータ**: キャッシュエントリに生成時の全パラメータを記録

**Warning signs:**
- 入力変更なしで毎回再生成
- プロンプト修正後も古い出力のまま
- ビルド時間が常に最大値

**Phase to address:** Build Phase（キャッシュ設計）、Operations Phase（監視）

---

### Pitfall 6: 外部依存の脆弱性

**What goes wrong:**
- Git clone のタイムアウト・失敗
- GitHub API レート制限到達
- npm/PyPI レジストリの一時的障害
- LLM API の可用性問題

**Why it happens:**
- ネットワーク不安定性（特に大規模リポジトリ）
- GitHub の匿名リクエスト制限（60 req/hour）
- curl の「全か無か」方式による中断脆弱性
- サードパーティサービスの SLA 外障害

**How to avoid:**
1. **Shallow Clone**: `--depth=1` で履歴を最小化
2. **認証トークンの使用**: GitHub API 制限を 5000 req/hour に拡大
3. **Exponential Backoff**: 失敗時の指数関数的リトライ間隔
4. **ミラーリング/キャッシュ**: 頻繁にアクセスするリポジトリのローカルミラー
5. **Timeout + Retry 設定**: 適切なタイムアウトとリトライ回数
6. **Fallback 戦略**: プライマリ失敗時のセカンダリソース

**Warning signs:**
- 特定時間帯に集中する失敗
- 大規模リポジトリのみ失敗
- "curl 56" や "curl 28" エラーの頻発

**Phase to address:** Build Phase（クライアント実装）、Operations Phase（監視・アラート）

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| 全文を LLM に送信 | 実装が単純 | トークンコスト爆発、処理時間増大 | プロトタイプ段階のみ |
| mtime ベースキャッシュ | 実装が容易 | 不安定な無効化、偽陽性/偽陰性 | 開発環境のみ |
| 同期逐次処理 | デバッグ容易 | スケーラビリティ限界、障害伝播 | OSS 数が 10 未満 |
| 出力の事後検証なし | 処理高速化 | ハルシネーション検出漏れ | 人間レビューありの場合 |
| 単一リトライ戦略 | コード簡潔 | 一時障害での全面失敗 | ローカル実行のみ |
| ハードコードされたプロンプト | 変更追跡容易 | A/B テスト困難、バージョン管理複雑 | 単一用途の場合 |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| GitHub API | 認証なしでレート制限到達 | PAT 使用で 5000 req/hour 確保 |
| OpenAI API | リトライなしでレート制限エラー | Exponential backoff + jitter |
| Git Clone | 大規模リポジトリの full clone | `--depth=1 --single-branch` |
| llms.txt 仕様 | マーケティング文言の混入 | 事実のみ、簡潔に、構造化 |
| Markdown 処理 | HTML タグの残留 | 前処理で完全除去 |
| JSON 出力 | 非構造化テキストの parse | `response_format: json_object` 使用 |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| N+1 API 呼び出し | OSS 数に比例して遅延増大 | バッチ処理、並列化 | OSS > 50 |
| 無制限コンテキスト | メモリ不足、タイムアウト | チャンク分割、streaming | ドキュメント > 50K tokens |
| 同期待機 | CPU アイドル時間増大 | async/await、worker pool | I/O バウンド処理 |
| 全量再ビルド | ビルド時間が OSS 数に比例 | 増分ビルド、dirty check | OSS > 20 |
| 単一 LLM モデル | コスト非効率 | Model ladder（タスク別選択） | 月額 $100+ |
| Embedding 再計算 | 起動時間増大 | 永続化キャッシュ | ドキュメント > 1000 |

## "Looks Done But Isn't" Checklist

- [ ] **ハルシネーション検出**: Extraction 結果との照合ロジック — verify NLI ベースの検証実装
- [ ] **差分安定性**: seed 固定だけでは不十分 — verify 出力正規化パイプライン実装
- [ ] **エラーリカバリ**: try-catch だけでは不十分 — verify 部分成功状態の永続化
- [ ] **キャッシュ有効性**: ヒット率 95%+ — verify content hash + 全依存のキー化
- [ ] **レート制限対応**: リトライあり — verify exponential backoff + jitter 実装
- [ ] **コスト監視**: 月次レポートあり — verify リアルタイムアラート設定
- [ ] **llms.txt 準拠**: フォーマット正しい — verify Optional セクション、リンク形式
- [ ] **並列処理**: 複数 worker — verify エラー分離、デッドロック防止

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| ハルシネーション混入 | HIGH | 1. 影響範囲特定 2. 汚染データ削除 3. 検証強化して再生成 4. 人間レビュー |
| 大量 diff 発生 | MEDIUM | 1. seed/temperature 確認 2. 正規化パイプライン追加 3. 既存出力を正規化 |
| コスト超過 | MEDIUM | 1. 即時処理停止 2. ログからコスト原因特定 3. チャンク戦略見直し |
| 全面ビルド失敗 | LOW | 1. 失敗 OSS 特定 2. 個別に修正 3. 残りを再開 |
| キャッシュ汚染 | MEDIUM | 1. キャッシュ全削除 2. キーに version 追加 3. 全再ビルド |
| API 全面停止 | HIGH | 1. fallback プロバイダー切替 2. ローカルモデル使用 3. 手動更新 |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| ハルシネーション | Design: プロンプト設計 | Unit test: 既知の入出力ペア |
| 差分不安定 | Build: 正規化パイプライン | CI: 同一入力での diff チェック |
| トークン爆発 | Design: チャンク戦略 | Monitoring: コストダッシュボード |
| エラー伝播 | Design: 並列アーキテクチャ | Integration test: 障害注入テスト |
| キャッシュ無効化 | Build: ハッシュベースキャッシュ | CI: キャッシュヒット率監視 |
| 外部依存脆弱性 | Build: リトライ・fallback | Chaos test: ネットワーク障害シミュレーション |

## Recommended Architecture Patterns

### 1. Extraction-Editor 分離パターン

```
[Source Repo] → [Extractor (deterministic)] → [Raw Facts JSON]
                                                      ↓
                                              [LLM Editor (subtractive)]
                                                      ↓
                                              [Validator (NLI-based)]
                                                      ↓
                                              [llms.txt Output]
```

- Extractor: パーサーベース、決定論的、ハルシネーションなし
- LLM Editor: 削除・整理・言い換えのみ許可
- Validator: 出力が入力から導出可能か検証

### 2. 増分処理パターン

```
[Content Hash] → [Cache Lookup] → HIT → [Return Cached]
                      ↓
                    MISS
                      ↓
              [Process & Store] → [Update Hash Index]
```

### 3. 障害分離パターン

```
[OSS Queue] → [Worker Pool]
                   ↓
            [Circuit Breaker]
                   ↓
              [Process] ──(success)──→ [Result Store]
                   ↓
              (failure)
                   ↓
            [Dead Letter Queue] → [Manual Review]
```

## Sources

- [HalluClean Framework](https://arxiv.org/html/2511.08916v2) - LLM ハルシネーション検出・修正
- [OpenAI Hallucination Guardrails](https://cookbook.openai.com/examples/developing_hallucination_guardrails) - 実装ガイド
- [LLM-42: Determinism](https://arxiv.org/html/2601.17768v1) - 決定論的推論
- [OpenAI Reproducible Outputs](https://cookbook.openai.com/examples/reproducible_outputs_with_the_seed_parameter) - seed パラメータ
- [Token Optimization Guide](https://www.searchcans.com/blog/llm-token-optimization-slash-costs-boost-performance-2026/) - コスト最適化
- [llms.txt Specification](https://txt-llms.com/documentation) - 公式仕様
- [VeriCite](https://arxiv.org/html/2510.11394v1) - RAG 引用検証
- [Trust-Score/Trust-Align](https://arxiv.org/html/2409.11242v4) - LLM 信頼性評価
- [AWS Fault Isolation](https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/fault-tolerance-and-fault-isolation.html) - 障害分離
- [Dapr Resiliency](https://docs.dapr.io/operations/resiliency) - リトライ・サーキットブレーカー

---
*Pitfalls research for: llms.txt 生成パイプライン*
*Researched: 2026-02-04*
