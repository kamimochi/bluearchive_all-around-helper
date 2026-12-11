---
tags:
  - bastory
  - automation
  - github-actions
  - discord
  - muse
updated: 2026-12-11
---

# 自動化アーキテクチャ設計 ＆ Muse/Discord 運用ガイド (Automation)

[[00_Index]] | 関連: [[01_Data_Sources_and_Sync]] / [[03_System_Architecture_and_Security]] / [[04_DevLog]]

**パターンA（Muse → Discord 通知チャンネルへ「日本語まとめ＋JSON」を投稿 → GitHub Actions が自動回収）** を主軸にしつつ、**生放送（ブルアカらいぶ等）で複数件を細かく即座に Push できる手動機構**を備えた自動化パイプラインの設計書兼運用ガイドです。

---

## 1. 全体アーキテクチャ（パターンA 主軸 ＋ 生放送手動高速 Push）

```mermaid
flowchart TD
    X["公式X (@Blue_ArchiveJP / @EN_BlueArchive)"] --> Muse["AIエージェント Muse"]
    Muse -->|"日本語まとめ + JSONコードブロックを投稿"| DiscordSrc["Discord 受信用チャンネル (先生も即確認可能)"]
    News["公式 Web API / Wiki / SchaleDB"] --> GHA["GitHub Actions (毎時15分 / 手動即時実行)"]
    DiscordSrc -->|"ingest-teasers.mjs (最大100件読込)"| GHA
    ManualCli["ローカルPC: npm run push:teaser (生放送連打Push)"] -->|"direct commit & push"| MainRepo["origin/main"]

    subgraph Step1["Step 1: スケジュール・予告・公式資料 (実装済み)"]
        GHA --> Ingest["ingest-teasers.mjs (厳格検証 -> upcomingTeasers.json)"]
        Ingest --> Sched["build-schedule-catalog.mjs -> scheduleCatalog.json"]
        Sched --> Media["build-student-media-catalog.mjs (skip_media_scanで省略可)"]
        Media -->|"差分あり時"| R2Pre["sync-new-media-r2.mjs (R2先行アップロード)"]
        R2Pre --> PR["自動PR作成 (または direct モードで即push)"]
    end

    PR --> Preview["Vercel Preview 確認"]
    Preview -->|"1クリック Merge"| Prod["本番反映 (ba-story-reader.vercel.app)"]
    GHA -->|"PR案内・未解析X告知・エラー"| DiscordUpdates["Discord 更新通知チャンネル"]
    GHA -->|"毎時の実行ログ"| DiscordLogs["Discord 動作ログチャンネル"]

    subgraph Step2["Step 2: 新生徒・ストーリー完全自動化 (次フェーズ予定)"]
        BaData["ba-data / SchaleDB / BA-Spine-Viewer"] --> StudentBuild["生徒DB・絆/MomoTalk・ボイス・メモロビ生成"]
        StudentBuild --> PR2["自動PR作成 + 新規R2先行同期"]
        PR2 -->|"Merge後ワークフロー"| SupaSync["Supabase Storage ストーリー自動同期"]
        StudentBuild -->|"3D SDモデル未抽出を検知"| LocalTodo["Discordへローカル作業通知 (baad / UnityPy)"]
    end
```

### パターンAの流れ（普段の全自動運用）
1. **Muse** が公式 X やニュースを検知し、Discord の専用チャンネルへ **「人間が読みやすい日本語まとめ」＋「` ```json ... ``` ` コードブロック」** を 1 メッセージで投稿します。
2. あなたは普段どおりその Discord チャンネルで最新情報を即座に読めます。
3. **GitHub Actions** が毎時 15 分に Discord チャンネルから未処理メッセージ（最大 100 件・直近 500 件まで既読管理）を読み取り、` ```json ``` `（またはラベルなし ` ``` ``` `）ブロックだけを自動抽出して `upcomingTeasers.json` → `scheduleCatalog.json` へ統合し、自動 PR ＋ 更新通知を送ります。
4. （任意）上級設定として外部ツールから GitHub API `repository_dispatch` (`event_type: "muse-teaser"`) を叩いて即時起動する受け口も残してあります。

---

## 2. GitHub Secrets 一覧と設定方法

GitHub リポジトリの **Settings → Secrets and variables → Actions → Repository secrets** に以下を登録します（値はコードに書かず Secrets のみで管理）。

| Secret 名 | 必須/任意 | 役割 | 取得元 / 補足 |
| :--- | :--- | :--- | :--- |
| `DISCORD_BOT_TOKEN` | **パターンA必須** | Discord 受信用チャンネルから Muse 投稿を読むための Bot トークン | Discord Developer Portal で Bot を作成し、「View Channel」「Read Message History」権限と Message Content Intent を付与 |
| `DISCORD_SOURCE_CHANNEL_ID` | **パターンA必須** | Muse が日本語まとめ＋JSON を投稿する Discord チャンネルの ID | Discord の開発者モード ON → チャンネル右クリック →「チャンネルIDをコピー」 |
| `DISCORD_WEBHOOK_UPDATES` | 推奨 | **更新通知用チャンネル**の Webhook URL（PR作成・未解析告知・エラー時のみ送信） | チャンネル設定 → 連携サービス → ウェブフック |
| `DISCORD_WEBHOOK_LOGS` | 任意（推奨） | **動作ログ用チャンネル**の Webhook URL（毎時の実行結果を 1 行で毎回送信） | 別途作成したログ専用チャンネルの Webhook URL |
| `R2_ACCOUNT_ID` | 任意（推奨） | Cloudflare R2 アカウント ID（PR 前の新規画像先行同期用） | `.env.local` と同じ値（未設定時は R2 同期を安全にスキップ） |
| `R2_ACCESS_KEY_ID` | 任意（推奨） | Cloudflare R2 S3 API アクセスキー | `.env.local` と同じ値 |
| `R2_SECRET_ACCESS_KEY` | 任意（推奨） | Cloudflare R2 S3 API シークレットキー | `.env.local` と同じ値 |
| `R2_BUCKET_NAME` | 任意（推奨） | バケット名 | `.env.local` と同じ値 |
| `NEXT_PUBLIC_R2_PUBLIC_URL` | 任意 | R2 公開 URL（省略時は既定の公開 `r2.dev` ドメインを使用） | `.env.local` と同じ値 |

> [!TIP]
> PR 自動作成には **Settings → Actions → General → Workflow permissions** で **「Allow GitHub Actions to create and approve pull requests」** を ON にしてください。

---

## 3. Muse 用コピペプロンプト（日本語まとめ ＋ JSON 同時出力）

Muse には以下をそのままシステムプロンプト（指示文）として設定し、送信先を `DISCORD_SOURCE_CHANNEL_ID` の Discord チャンネルにするだけで準備完了です（**Muse 側に GitHub の鍵や API 設定は不要**です）。

```text
あなたは『ブルーアーカイブ』の公式告知（公式X @Blue_ArchiveJP / @EN_BlueArchive および公式サイトニュース）を監視し、Discord に「先生向けの速報まとめ」と「BAstory 自動取り込み用 JSON」を同時に投稿する担当です。

新規の公式投稿を見つけたら、まず以下の【取捨選択ルール】で対象か判定し、対象であれば【投稿フォーマット】どおりに 1 メッセージで出力してください。

【取捨選択ルール】
1. **必ず出力する（ゲーム内予定: `items`）**
   - イベント開催・復刻、ピックアップ募集、総力戦、大決戦、合同火力演習、制約解除決戦、ドロップ2倍/3倍キャンペーン、メンテナンス予定
2. **重要・期限ありのみ出力する（外部イベント: `items` の `category: "external"`）**
   - 入れるもの：明確な開催日・申込締切がある **リアルイベント本開催・チケット抽選締切（`important: true`）・公式生放送（`important: true`）・コラボカフェ/ポップアップ開催期間・グッズ予約締切**
   - 無視するもの：「あと◯時間！」等のリマインド再投稿（重複）、リポストキャンペーン単体、グッズ写真紹介のみ、メンテ完了/不具合修正報告
3. **公式画像メディア（`media`）**
   - ぶるーあーかいぶっ！（JP 4コマ）、Global 4-panel / Yonkoma（EN 4コマ）、新生徒の紹介カード（JP / EN）、PU募集バナー（JP / EN）、公式ファンキット／記念イラスト

【投稿フォーマット】
📢 **【種別】タイトル**
- 開催期間：YYYY/MM/DD HH:MM 〜 YYYY/MM/DD HH:MM（不明箇所は仮置きと明記。4コマ等の場合は話数・登場生徒）
- 要点：配布生徒・PU対象・地形/属性・締切条件などを 1〜2 行で簡潔に
- 元リンク：公式XまたはニュースURL（特設ページURLがあれば併記）

```json
{
  "items": [
    {
      "id": "英数字・ハイフン・アンダースコアのみ 3〜80文字 (例: ba-6th-fes-lottery-20261213)",
      "category": "event | gacha | total_assault | grand_assault | limit_break | jfd | campaign | external のいずれか1つ",
      "title": "日本語タイトル (120文字以内)",
      "subTitle": "配布生徒・ピックアップ対象・地形などの補足 (任意)",
      "startIso": "JSTのISO8601日時 (例: 2026-12-16T11:00:00+09:00。時期が『中旬』のみなら 15日 11:00:00+09:00 を仮置き)",
      "endIso": "JSTのISO8601日時 (例: 2026-12-23T10:59:00+09:00。不明なら開始日の1週間後を仮置き)",
      "isRerun": true または false (復刻なら true、イベント・ガチャ以外なら省略),
      "important": true または false (external のうち生放送・チケット抽選締切など月1〜2件レベルの最重要締切のみ true。それ以外は省略),
      "gachaKind": "pickup | limited | fes | select_pickup | select_limited | select_fes (category が gacha のときのみ)",
      "terrain": "市街地 | 屋外 | 屋内 (総力戦・大決戦のときのみ)",
      "bossName": "ボス名 (総力戦・大決戦・制約解除決戦のときのみ)",
      "tag": "短いバッジ表記 (例: 新イベント / 復刻 / ピックアップ / 限定 / 大決戦 / 生放送 / リアルイベント)",
      "notes": "公式投稿の要点や補足（時刻が仮置きである場合はその旨も明記）",
      "source": "muse",
      "sourceUrl": "元の公式XまたはニュースURL (https:// 始まり)",
      "linkUrl": "特設サイト・抽選申込ページ・配信URLがある場合のみ https:// 始まりで記載",
      "bannerUrl": "公式画像URLがある場合のみ https:// 始まりで記載（不明なら省略）"
    }
  ],
  "media": [
    {
      "id": "英数字・ハイフン・アンダースコアのみ (例: yonkoma-jp-266 / card-jp-shimiko-magical / fankit-20261211)",
      "kind": "yonkoma_jp | yonkoma_en | card_jp | card_en | banner_jp | banner_en | fankit",
      "episode": 266,
      "title": "日本語タイトルまたは話数 (例: ぶるーあーかいぶっ！ 第266話)",
      "studentName": "紹介カード/PUバナーの主役生徒名 (日本語名・例: シミコ（マジカル）。4コマ/ファンキットでは省略可)",
      "characters": ["登場生徒の日本語名1", "登場生徒の日本語名2"],
      "imageUrl": "ポストに添付された画像の直URL (https://pbs.twimg.com/media/... など https:// 始まり必須)",
      "sourceUrl": "元の公式X投稿URL (https:// 始まり)",
      "source": "muse"
    }
  ]
}
```

【厳守ルール】
- `items` のみ、または `media` のみの場合は空配列 `[]` を省略するか空で出力する。
- 日時は必ず `+09:00`（JST）で統一し、`endIso` は `startIso` 以降にすること。
- `id` は同じ告知・同じ話数に対して常に同じ一意IDを使うこと（重複防止。後からWikiに正規版が入れば自動差し替えされます）。
- 特設サイト URL がある外部イベントは `notes` の中だけでなく必ず `linkUrl` にも入れること。
- 公式が発表していない推測・リーク情報、雑談・ファンアートのリポストは絶対に出力しないこと。
```

### もし JSON 無しの通常テキストだけが Discord に流れた場合
- 公式アカウント URL（`Blue_ArchiveJP` / `EN_BlueArchive`）やブルアカ告知キーワードが含まれていれば、`unparsedInbox` に保存され、`DISCORD_WEBHOOK_UPDATES` へ「要確認の公式告知あり」として通知されます。

---

## 4. 生放送・緊急時の手動高速 Push ガイド（2つの方法）

「ブルアカらいぶ！」など、新情報が短時間に次々と発表されて **1 時間ごとの定時実行を待たずに複数回細かく反映したい場合** は、以下の 2 つの方法を使い分けられます。

### 方法1：ブラウザ／スマホだけで即反映（GitHub Actions `Run workflow`）
PC のターミナルを開かずに、GitHub の画面（またはスマホの GitHub アプリ）から数秒で回収・Push できます。
1. Muse（または自分）が Discord の受信用チャンネルに ` ```json ``` ` 付きメッセージを投稿する。
2. GitHub リポジトリの **Actions → `Auto Update Catalogs (Step 1)` → `Run workflow`** を開く。
3. 生放送中の連打向け設定を選ぶ：
   - **`delivery_mode`**: `direct`（確認 PR を挟まず `main` へ即 Push して Vercel 本番反映）または `pr`
   - **`teaser_json`**: 空欄のままで OK（Discord チャンネルの未処理分を一括回収します。もちろんここに直接 JSON や Discord メッセージ丸ごとを貼り付けても動きます）
   - **`skip_media_scan`**: **チェック ON (`true`)**（4コマ等の重い Wiki 全件スキャンを飛ばし、スケジュール更新だけを最速で完了させます）

### 方法2：ローカル PC から細かく連打 Push（`npm run push:teaser` CLI）
手元 PC のターミナルから直接 `ingest-teasers` → `build-schedule-catalog` → `git commit & push origin main` までを最短数秒で回せます（作業中の他ファイルを巻き込まず、カタログファイルだけを対象にコミットします）。

```powershell
# 1. Discord チャンネルに流れた Muse 投稿を即時回収して main へ即 Push
npm run push:teaser -- --discord

# 2. クリップボードにコピーした JSON（または「日本語まとめ＋```json```」丸ごと）を検証 (dry-run)
Get-Clipboard | npm run push:teaser -- --stdin --dry-run

# 3. 問題なければそのまま main へ即 Push（公式資料スキャン無しで最速）
Get-Clipboard | npm run push:teaser -- --stdin

# 4. ローカルのメモファイルから投入（任意コミットメッセージ付き）
npm run push:teaser -- --file=live_memo.txt --message="chore(live): ブルアカらいぶ新イベント枠追加"

# 5. コミットまでローカルで行い、Push だけ自分で確認したい場合
npm run push:teaser -- --discord --no-push
```

> [!NOTE]
> ローカル PC で `--discord` を使う場合は、`.env.local` にも `DISCORD_BOT_TOKEN` と `DISCORD_SOURCE_CHANNEL_ID` を書いておくだけで自動で読み込まれます。

---

## 5. Discord 2 チャンネル運用ルール

- **`DISCORD_WEBHOOK_LOGS`（動作ログチャンネル）**
  - 毎時実行・手動実行のすべてで 1 行ログを送信（`✅ 変更なし` / `🆕 更新検知 / PR作成` / `❌ エラー終了`＋Actions 実行 URL）。
- **`DISCORD_WEBHOOK_UPDATES`（更新・承認チャンネル）**
  - **更新 PR が作られたとき**、**未解析の公式告知を検知したとき**、**ワークフローが失敗したとき**だけ Embed 通知を送信。
  - 更新ファイル一覧・R2 先行同期件数・PR URL・Vercel Preview 確認案内・新生徒の兆候がある場合のローカル残作業チェックリスト（3D SD モデル等）を一覧表示します。

---

## 6. 将来 Gemini API を足す場合の拡張ポイント & Step 2 ロードマップ

- **Gemini API 拡張ポイント**: 現在は Muse 側で日本語まとめ＋JSON 変換を行いますが、もし「単なる生テキストも GitHub 側で自動 JSON 化したい」となった場合は、`scripts/ingest-teasers.mjs` 内の `isOfficialBaPost(combinedText)` 分岐の直前に `GEMINI_API_KEY` の Structured Outputs 呼び出しを 1 関数追加するだけでそのまま統合できます。
- **Step 2（次フェーズ予定）**:
  1. `electricgoat/ba-data`・SchaleDB・`BA-Spine-Viewer` の差分検知から、新生徒 DB・MomoTalk・絆ストーリー・ボイス・表情ラベル・メモロビ（Spine）の生成と R2 先行アップロード＆PR 作成を自動化。
  2. PR Merge 時に `stories.json.gz` を Supabase Storage へ自動同期。
  3. Windows ローカル環境（`baad` / `UnityPy`）が必須の 3D SD モデル・カフェ家具抽出のみ、Discord 通知で残作業チェックリストを提示。
