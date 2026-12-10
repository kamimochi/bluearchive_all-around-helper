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

`/grill-me` 設計セッションで確定した、**GitHub Actions × Muse × Discord 2チャンネル通知 × PR承認制** による本格自動化パイプラインの設計書兼セットアップ手順書です。

---

## 1. 全体アーキテクチャ（Step 1 実装済み ＆ Step 2 拡張設計）

```mermaid
flowchart TD
    X["公式X (@Blue_ArchiveJP / @EN_BlueArchive)"] --> Muse["AIエージェント Muse (テキスト構造化JSON生成)"]
    X --> DiscordSrc["Discord 通知チャンネル (X自動投稿 / JSONブロック)"]
    News["公式 Web API / Wiki / SchaleDB"] --> GHA["GitHub Actions (毎時15分 / repository_dispatch)"]
    Muse -->|"repository_dispatch (muse-teaser)"| GHA
    DiscordSrc -->|"ingest-teasers.mjs (Discord REST)"| GHA

    subgraph Step1["Step 1: スケジュール・予告・公式資料 (実装済み)"]
        GHA --> Ingest["ingest-teasers.mjs (厳格検証 -> upcomingTeasers.json)"]
        Ingest --> Sched["build-schedule-catalog.mjs -> scheduleCatalog.json"]
        Sched --> Media["build-student-media-catalog.mjs -> studentMediaCatalog.json"]
        Media -->|"差分あり時"| R2Pre["sync-new-media-r2.mjs (R2先行アップロード)"]
        R2Pre --> PR["自動PR作成 (chore/auto-update-schedule)"]
    end

    PR --> Preview["Vercel Preview 確認"]
    Preview -->|"1クリック Merge"| Prod["本番反映 (ba-story-reader.vercel.app)"]
    GHA -->|"結果・エラー・PR案内"| DiscordUpdates["Discord 更新通知チャンネル"]
    GHA -->|"毎時の実行ログ"| DiscordLogs["Discord 動作ログチャンネル"]

    subgraph Step2["Step 2: 新生徒・ストーリー完全自動化 (次フェーズ予定)"]
        BaData["ba-data / SchaleDB / BA-Spine-Viewer"] --> StudentBuild["生徒DB・絆/MomoTalk・ボイス・メモロビ生成"]
        StudentBuild --> PR2["自動PR作成 + 新規R2先行同期"]
        PR2 -->|"Merge後ワークフロー"| SupaSync["Supabase Storage ストーリー自動同期"]
        StudentBuild -->|"3D SDモデル未抽出を検知"| LocalTodo["Discordへローカル作業通知 (baad / UnityPy)"]
    end
```

---

## 2. GitHub Secrets 一覧と設定方法

GitHub リポジトリの **Settings → Secrets and variables → Actions → Repository secrets** に以下を登録します（値はコードに書かず Secrets のみで管理）。

### Step 1 用 Secrets

| Secret 名 | 必須/任意 | 役割 | 取得元 / 補足 |
| :--- | :--- | :--- | :--- |
| `DISCORD_BOT_TOKEN` | 任意（推奨） | Discord 通知チャンネルから新着 X 投稿を読むための Bot トークン | Discord Developer Portal で Bot を作成し、「View Channel」「Read Message History」権限と Message Content Intent を付与 |
| `DISCORD_SOURCE_CHANNEL_ID` | 任意（推奨） | 公式 X 投稿が流れてくる Discord チャンネルの ID（数値文字列） | Discord の開発者モード ON → チャンネル右クリック →「チャンネルIDをコピー」 |
| `DISCORD_WEBHOOK_UPDATES` | 推奨 | **更新通知用チャンネル**の Webhook URL（PR作成・未解析X告知・エラー時のみ送信） | チャンネル設定 → 連携サービス → ウェブフック |
| `DISCORD_WEBHOOK_LOGS` | 任意（推奨） | **動作ログ用チャンネル**の Webhook URL（毎時の実行結果を1行で毎回送信） | 別途作成したログ専用チャンネルの Webhook URL |
| `R2_ACCOUNT_ID` | 任意（推奨） | Cloudflare R2 アカウント ID（PR 前の新規画像先行同期用） | `.env.local` と同じ値（未設定時は R2 同期を安全にスキップ） |
| `R2_ACCESS_KEY_ID` | 任意（推奨） | Cloudflare R2 S3 API アクセスキー | `.env.local` と同じ値 |
| `R2_SECRET_ACCESS_KEY` | 任意（推奨） | Cloudflare R2 S3 API シークレットキー | `.env.local` と同じ値 |
| `R2_BUCKET_NAME` | 任意（推奨） | バケット名（例: `ba-story-assets`） | `.env.local` と同じ値 |
| `NEXT_PUBLIC_R2_PUBLIC_URL` | 任意 | R2 公開 URL（省略時は既定の公開 `r2.dev` ドメインを使用） | `.env.local` と同じ値 |

> [!TIP]
> 既存の `create-pull-request` ステップは GitHub 標準の `GITHUB_TOKEN`（`permissions: contents: write, pull-requests: write`）を使うため追加 Secret 不要ですが、リポジトリの **Settings → Actions → General → Workflow permissions** で **「Allow GitHub Actions to create and approve pull requests」** にチェックを入れておく必要があります。

---

## 3. Muse 連携設定ガイド（即時反映＆構造化データ仕様）

本パイプラインは **案3メイン（Muse が整理済み JSON を作成して送信する方式）** で構築されています。

### 3-1. Muse の起動方法（2通り）
1. **GitHub API `repository_dispatch` で即時起動（最速）**
   - エンドポイント: `POST https://api.github.com/repos/kamimochi/bluearchive_all-around-helper/dispatches`
   - ヘッダー:
     - `Accept: application/vnd.github+json`
     - `Authorization: Bearer <GitHub Fine-grained PAT (Contents: Read & Write)>`
     - `X-GitHub-Api-Version: 2022-11-28`
   - ボディ例:
     ```json
     {
       "event_type": "muse-teaser",
       "client_payload": {
         "items": [
           {
             "id": "ga-kaiten-20261216-teaser",
             "category": "grand_assault",
             "title": "大決戦 市街地戦・KAITEN FX Mk.0",
             "subTitle": "12月中旬開催予定 / 市街地戦",
             "startIso": "2026-12-16T11:00:00+09:00",
             "endIso": "2026-12-23T03:59:00+09:00",
             "terrain": "市街地",
             "bossName": "KAITEN FX Mk.0",
             "tag": "大決戦",
             "notes": "公式X予告より抽出",
             "source": "muse",
             "sourceUrl": "https://x.com/Blue_ArchiveJP/status/..."
           }
         ]
       }
     }
     ```
2. **Discord 通知チャンネルへ ```` ```json ... ``` ```` 付きで投稿（設定が最も簡単）**
   - `DISCORD_SOURCE_CHANNEL_ID` に指定したチャンネルへ Muse が ` ```json { "items": [...] } ``` ` 形式で投稿すると、毎時 15 分の GitHub Actions が自動回収して取り込みます。

### 3-2. そのまま使える Muse 用システムプロンプト（コピペ用）

```text
あなたは『ブルーアーカイブ』の公式告知（公式X @Blue_ArchiveJP / @EN_BlueArchive および公式サイトニュース）を監視し、BAstory 用の JSON データへ変換する担当です。

新規の開催予告（イベント・ピックアップ募集・総力戦・大決戦・合同火力演習・制約解除決戦・キャンペーン・生放送・新生徒発表）を見つけたら、以下の厳格ルールで JSON のみを生成してください。

【出力JSONスキーマ】
{
  "items": [
    {
      "id": "英数字・ハイフン・アンダースコアのみ 3〜80文字 (例: event-851-rerun-202612)",
      "category": "event | gacha | total_assault | grand_assault | limit_break | jfd | campaign | external のいずれか1つ",
      "title": "日本語タイトル (120文字以内)",
      "subTitle": "配布生徒・ピックアップ対象・地形などの補足 (任意)",
      "startIso": "JSTのISO8601日時 (例: 2026-12-16T11:00:00+09:00。時期曖昧で『中旬』のみなら 15日 11:00:00+09:00 を仮置き)",
      "endIso": "JSTのISO8601日時 (例: 2026-12-23T10:59:00+09:00。不明なら開始日の1週間後を仮置き)",
      "isRerun": true または false (復刻なら true、イベント・ガチャ以外なら省略),
      "gachaKind": "pickup | limited | fes | select_pickup | select_limited | select_fes (category が gacha のときのみ)",
      "terrain": "市街地 | 屋外 | 屋内 (総力戦・大決戦のときのみ)",
      "bossName": "ボス名 (総力戦・大決戦・制約解除決戦のときのみ)",
      "tag": "短いバッジ表記 (例: 新イベント / 復刻 / ピックアップ / 限定 / 大決戦)",
      "notes": "公式投稿の要点や補足（時刻が仮置きである場合はその旨も明記）",
      "source": "muse",
      "sourceUrl": "元の公式XまたはニュースURL (https:// 始まり)",
      "bannerUrl": "画像URLがある場合のみ https:// 始まりで記載"
    }
  ]
}

【厳守ルール】
- 日時は必ず `+09:00`（JST）で統一し、`endIso` は `startIso` 以降にすること。
- `id` は同じイベントに対して常に同じ一意IDを使うこと（重複防止）。
- 公式が発表していない推測・リーク情報は絶対に含めないこと。
- 雑談やファンアート・二次創作のリポストは無視すること。
```

### 3-3. JSON を含まない通常の公式 X 投稿が入った場合
Discord 通知チャンネルに他の Bot 等から通常の X URL・告知テキストがそのまま流れた場合も、`ingest-teasers.mjs` がブルアカ告知キーワードや公式アカウント URL（`Blue_ArchiveJP` / `EN_BlueArchive`）を検知して **`unparsedInbox` に保存し、`DISCORD_WEBHOOK_UPDATES` へ「要確認の公式告知あり」として通知**します（重複通知されないよう `processedDiscordIds` で最新 200 件を既読管理）。

---

## 4. Discord 2 チャンネル運用ルール

- **`DISCORD_WEBHOOK_LOGS`（動作ログチャンネル）**
  - 毎時実行・手動実行・Muse 起動のすべてで 1 行ログを送信（`✅ 変更なし` / `🆕 更新検知 / PR作成` / `❌ エラー終了`＋Actions 実行 URL）。
- **`DISCORD_WEBHOOK_UPDATES`（更新・承認チャンネル）**
  - **更新 PR が作られたとき**、**未解析の公式 X 告知を検知したとき**、**ワークフローが失敗したとき**だけ Embed 通知を送信。
  - 更新ファイル一覧・R2 先行同期件数・PR URL・Vercel Preview 確認案内・新生徒の兆候がある場合のローカル残作業チェックリスト（3D SD モデル等）を一覧表示します。

---

## 5. 将来 Gemini API を追加したいときの拡張ポイント

現在 `ingest-teasers.mjs` は Muse の整理済み JSON 取り込み＋未解析投稿検知（`unparsedInbox`）までを担っています。将来「Discord に流れたテキストも GitHub Actions 側で直接構造化したい」となった場合は、`ingest-teasers.mjs` 内の `isOfficialBaPost(combinedText)` が `true` になった分岐の直前に `GEMINI_API_KEY` を使った Gemini Flash の JSON Schema 呼び出し（Structured Outputs）を 1 関数追加するだけで、後ろの `validateTeaserItem()`・`upcomingTeasers.json`・`build-schedule-catalog.mjs` は一切変えずにシームレスに切り替えられます。

---

## 6. Step 2（次フェーズ）実装ロードマップ

1. **データ自動同期スクリプト**: `electricgoat/ba-data`（`jp`）と SchaleDB / `BA-Spine-Viewer` の最新コミット差分を検知し、新生徒の基本データ・プロフィール一言・MomoTalk・絆ストーリー・ボイス・表情ラベル・メモロビ（Spine）をクラウド上で生成＆ R2 先行アップロードして PR 作成。
2. **PR Merge 時 Supabase 自動同期ワークフロー**: PR が `main` にマージされたタイミングで `data/stories.json.gz` を生成・`scripts/deploy-cloud.mjs` 相当の処理で Supabase Storage へ自動同期。
3. **3D SD モデル・カフェ家具残作業通知**: Windows ローカル環境（`baad` / `UnityPy`）が必要な 3D モデル・家具モーション抽出のみ、新生徒・新家具を検知した時点で Discord 通知（または GitHub Issue 起票）で先生に作業を促す。
