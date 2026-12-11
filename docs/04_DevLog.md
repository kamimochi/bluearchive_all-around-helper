---
tags:
  - bastory
  - devlog
  - security
  - performance
updated: 2026-12-11
---

# 開発・修正マイルストーンログ (DevLog)

[[00_Index]] | 関連: [[01_Data_Sources_and_Sync]] / [[02_Performance_and_UX_Architecture]] / [[03_System_Architecture_and_Security]] / [[05_PC_Account_Migration_Guide]] / [[06_Agent_Context_and_Customizations]] / [[07_Automation_Architecture]]

---

## 2026-12-11（14:40〜）：パターンA 実稼働テスト成功（4コマ第302話・ふぇす抽選締切・R2自動同期・重複スキップ確認）

- **Muse → Discord（`BlueArchive_Schedule`）で実データ 2 件を取得・反映**:
  - `ba-6th-fes-lottery-20261213`（`category: "external"`, `important: true`, `linkUrl` 付き）
  - `yonkoma-jp-302`（`kind: "yonkoma_jp"`, 第302話・登場キャラ `スズミ` / `レイサ` / `シミコ` / `ウイ`・画像 `?name=orig`）
- **手動 Push・R2 同期・重複認識の検証完了**:
  - `npm run push:teaser -- --discord` によりコミット `184de99` が `origin/main` へ反映され、`public/data/upcomingTeasers.json` の `processedDiscordIds` へ 2 件のメッセージ ID（`1580821184612663367` / `1580821203403153429`）が記録された。
  - Cloudflare R2 上で `muse-media/yonkoma-jp-302.jpg` の `HTTP 200`（`image/jpeg`, `495,887 bytes`）配信を確認。
  - 直後の `node scripts/ingest-teasers.mjs --dry-run` で `items: 1 (+0 / ~0)`・`media: 1 (+0 / ~0)` となり、毎時 15 分の自動実行で重複スキップされることを実証。

---

## 2026-12-11（午後第2弾）：重要 `external` 締切ピン表示 ＆ Muse 公式資料（4コマ/カード/バナー/ファンキット）R2 先行取り込み実装

- **テーマ1（`external` の見やすい共存・案A）**:
  - `src/types/schedule.ts` に `important?: boolean` を追加し、`scripts/build-schedule-catalog.mjs` で引き継ぐようにした。
  - `src/components/schedule/ScheduleCalendarView.tsx` にて、`external` トグルが OFF のときでも `important: true` な外部イベント（チケット抽選締切・公式生放送等）の締切日（`endAt`）1日だけをコンパクトな 1 行ストリップ `⏰ 重要締切 (外部)` に小型ピン表示するようにした（`external` トグル ON 時は通常バー表示のみ・重複非表示）。
- **テーマ2（Muse 公式資料の先行取り込み ＆ Wiki 自動差し替え）**:
  - `public/data/upcomingMedia.json` を新設し、`scripts/ingest-teasers.mjs` で `media` 配列（`yonkoma_jp` / `yonkoma_en` / `card_jp` / `card_en` / `banner_jp` / `banner_en` / `fankit`）を検証・保存できるようにした。
  - `scripts/sync-new-media-r2.mjs` が `upcomingMedia.json` の画像直リンク（`pbs.twimg.com/...` 等）をダウンロードして R2 (`muse-media/<id>.<ext>`) へ自動ミラーするよう対応（`src/lib/r2Assets.ts` の `toR2ThumbUrl` でも `muse-media/` は直 URL 配信に調整）。
  - `scripts/build-student-media-catalog.mjs` が `upcomingMedia.json` を先行統合しつつ、Wiki に同話数・同生徒データが入った時点で重複ゼロのまま自動差し替えするようにした。
- **運用ガイド更新**: [[07_Automation_Architecture]] の Muse プロンプトへ `external` 取捨選択・`linkUrl`・`important`・`media` 出力ルールを反映。

---

## 2026-12-11（午後）：パターンA（Discord 一本化）最適化 ＆ 生放送向け手動高速 Push 機構追加

- **パターンA（Muse → Discord「日本語まとめ＋```` ```json ``` ````」→ GitHub Actions 自動回収）最適化**:
  - `scripts/ingest-teasers.mjs`: `.env.local` 自動読み込み、Discord 取得上限を 100 件（API 最大値）・既読履歴保持を 500 件に拡大。`TEASER_PAYLOAD_JSON` / `--payload-file` でも日本語まとめ＋```` ```json ``` ````（またはラベルなし ```` ``` ``` ````）を自動抽出できるよう柔軟化。
- **生放送・緊急時の細かい手動 Push 機構を 2 系統追加**:
  - **ローカル高速 CLI**: `scripts/manual-push-teaser.mjs`（`npm run push:teaser`）を新設。`--discord` / `--file` / `--stdin` / `--dry-run` / `--with-media` / `--with-r2` / `--no-push` に対応し、カタログ対象ファイルだけを安全に即時コミット＆`origin/main` へ Push 可能に。
  - **GitHub Actions 手動最速オプション**: `.github/workflows/auto-update-schedule.yml` に `skip_media_scan` 入力を追加し、`delivery_mode: direct` と組み合わせてブラウザ／スマホからも生放送中に即連打 Push できるようにした。
- **設計書改訂**: [[07_Automation_Architecture]] をパターンA 主軸＆日本語まとめ＋JSON 用 Muse プロンプト＆手動高速 Push ガイドへ更新。

---

## 2026-12-11：本格自動化パイプライン Step 1 実装（毎時巡回・Muse/Discord連携・R2先行同期・2ch通知）

- **スケジュール・予告・公式資料の自動化基盤（Step 1）を構築**:
  - `public/data/upcomingTeasers.json` ＆ `scripts/ingest-teasers.mjs` を新規実装し、Muse（`repository_dispatch: muse-teaser` / `TEASER_PAYLOAD_JSON`）と Discord 通知チャンネル（`DISCORD_BOT_TOKEN`＋`DISCORD_SOURCE_CHANNEL_ID`）の両方から構造化ティザーを厳格バリデーション（ID・日時・`https://`/`/images/` URL 制限・14日経過自動整理）付きで取り込めるようにした。JSON を含まない公式 X 告知は `unparsedInbox` に隔離し更新チャンネルへ通知。
  - `scripts/build-schedule-catalog.mjs` を拡張し、`upcomingTeasers.json` から `event` 以外の全カテゴリ（`gacha`・`total_assault`・`grand_assault`・`jfd`・`limit_break`・`campaign`・`external`）も重複排除付きで統合できるようにした。
  - `scripts/build-student-media-catalog.mjs` に内容比較の「変更なしガード」を追加し、毎時実行で差分ゼロのときに `generatedAt` だけの空更新 PR が出ないように防止。
  - `scripts/sync-new-media-r2.mjs`（依存ゼロ SigV4）を新設し、PR 作成時に新出 4コマ/バナー/資料画像を Cloudflare R2 へ先行同期して Vercel Preview 上で事前確認できるようにした。
  - `scripts/notify-discord.mjs` により、`DISCORD_WEBHOOK_LOGS`（毎時実行ログ）と `DISCORD_WEBHOOK_UPDATES`（PR作成・未解析X告知・エラー・ローカル3D残作業チェックリスト）の 2 チャンネル分離通知を実装。
  - `.github/workflows/auto-update-schedule.yml` を毎時 15 分（`cron: "15 * * * *"`）＋`repository_dispatch`＋`workflow_dispatch`（`pr` / `direct`）対応へ更新。
  - 設計書・Secrets 手順・Muse 用コピペプロンプトを [[07_Automation_Architecture]] にまとめ、[[00_Index]]・本ノートへ反映。

---

## 2026-12-10（午後〜夜）：本番反映・`/data` 自動キャッシュバスト導入・別 PC / アカウント移行ノート整備

- **本番反映漏れの原因解消 ＆ `/data/*` 自動キャッシュバスト実装**:
  - 現象: シミコ（マジカル）と 12月イベント反映後、ブラウザの HTTP キャッシュ（`public/data/*.json` の長期キャッシュや不完全なクエリ指定）および Supabase クラウド未同期により一部環境で最新データが表示されない問題を解消。
  - 対応:
    1. `next.config.mjs` に `env.NEXT_PUBLIC_DATA_VERSION`（ビルド単位の Git SHA / タイムスタンプ識別子）を追加。
    2. `src/lib/clientDataCache.ts` に `withDataVersion()` を実装し、`fetchCachedJson` / `fetchCachedJsonStrict` の全 `/data/*` リクエストへビルドごとのバージョンを自動付与。`src/lib/scheduleHelpers.ts` も同関数に統一。
    3. `npx tsc --noEmit`（0エラー）および `vercel --prod` デプロイを実施。
    4. `scripts/deploy-cloud.mjs` により `stories.json.gz`（8.64 MB）を Supabase Storage へアップロード・クラウド同期。
  - **本番稼働確認結果（`https://ba-story-reader.vercel.app`）**:
    - `public/data/studentsIndex.json`: **284 名**（`10155` シミコ（マジカル）収録確認）
    - `studentMediaCatalog.json?v=4`: `10155` 収録確認
    - `scheduleCatalog.json`: `ga-kaiten-20261216` / `event-851-rerun` / `gacha-1092` / `jfd-58-1796781600` 確認
    - `/api/stories?format=index`: **2,593 話**（`bond-10155-ep1..ep4` 含む）、`/api/stories?format=episode&id=bond-10155-ep1`（163 ブロック）および `/students` HTTP 200 確認。
- **別 PC・別アカウント移行用 Obsidian ナレッジ拡張**:
  - `docs/` を全 7 ノート構成へ拡充（[[03_System_Architecture_and_Security]]・[[05_PC_Account_Migration_Guide]]・[[06_Agent_Context_and_Customizations]] を新規作成、[[00_Index]]・本ノートを更新）。

---

## 2026-12-10：定例アップデート規則の標準化 ＆ シミコ（マジカル）・イベント851復刻・12月スケジュール反映

- **定例ルール・スキル・Obsidian ドキュメント整備**:
  - `.agents/rules/student-event-update-checklist.md`・`.agents/skills/ba-story-data-and-perf/SKILL.md`・`docs/`（4ノート）を整備し、新規生徒・イベント追加時の全更新項目（DB・スキル・プロフィール・ボイス・公式資料・表情差分・3D SD・メモロビ・絆/MomoTalk・スケジュール/カレンダー）を標準化。
- **新規実装生徒：シミコ（マジカル）（`id: 10155` / `DevName: CH0327`）完全収録**:
  - `electricgoat/ba-data`（`jp` 最新 `v1.75.479435-r98_rkyy5l219nlfi0nk90qf`）からプロフィール一言（`charProfileStatusMessages.json`）・MomoTalk（+82行）・絆ストーリー4話（`bond-10155-ep1..ep4`）・関連シナリオを同期し、`scripts/build-stories-from-tables.mjs` で 64 シャード（全 2,593 話）を再生成。
  - R2 へ Spine メモリアルロビー（`CH0327_home.{skel,atlas,png,_2.png,_3.png}`＋`Characters.json`/`Script.json`）、Wiki 全 22 種立ち絵＆`w160`/`w360` サムネ（`Shimiko_(Magical)_00..20,99`＋`BG_ThemeparkTheater_Collection.png`）、SchaleDB アイコン/コレクション/ロビー/武器画像、`voice.min.json` ＆全 78 件のボイス MP3 をアップロード。`students/page.tsx` の `fetchVoicesCatalog` を `?v=3` に更新。
  - 最新 `BundlePackingInfo.bytes`（`r98_rkyy5l219nlfi0nk90qf`）から `CH0327` バンドル 28 件を抽出し、`build-local-sd-glbs.mjs --only=CH0327` で 3D SD モデル（`sd-models/v3/CH0327.glb`, 6016 KB, 34 clips）を変換・R2 配置、`sdModelCatalog.json` / `sdModelR2Overrides.json` に登録。
  - 生徒DB（`studentsCatalog.json` / `studentsIndex.json` / `studentsMiniCatalog.json` / `bondGiftCatalog.json`）・表情ラベル（`studentExpressionLabels.json`: 19 ラベル付与）・公式資料（`studentMediaCatalog.json` + R2 移管 + `?v=4` キャッシュバスト）・イベント紐付け（イベント 851「魔法少女ヘヴィキャリバー」）を更新。
- **イベント・カレンダー更新**:
  - `scripts/build-schedule-catalog.mjs` に `"Shimiko (Magical)": 10155`、復刻イベント 851（12/9〜12/23）、PUガチャ（シミコ(マジカル) / スズミ(マジカル) / レイサ(マジカル) / ウイ / ツクヨ）、合同火力演習・突破演習（12/9〜12/16）、大決戦 KAITEN FX Mk.0（12/16〜12/23、市街地・貫通・特殊/軽/弾力・Torment軽/弾力）、キャンペーン（指名手配2倍 / 任務Hard2倍）を反映。

---

## 2026-12-08：セキュリティ修正・バグ修正・UX強化・ページ分割軽量化（Phase 1〜4 完了）

### Phase 1：セキュリティ・データ整合性
- **`/api/auth/session` ＆ パスコード検証**: `x-passcode` 送信時のみのレート制限（`checkAuthBlock` / `recordAuthFailure` / `clearAuthFailures`）、`src/lib/cloudStore.ts` で `crypto.timingSafeEqual`（長さチェック付き）適用、`writeCloudMeta` 等で `cachedExpectedPasscode = null` 即時リセット。
- **`/api/r2-mirror`**: `src/lib/r2Assets.ts` でサムネイル幅を `160` / `220` / `360` ホワイトリスト化、IP レート制限（60回/分 → 429）、25秒タイムアウト、20MB 上限（413）、R2 保存失敗時の短期キャッシュ制御を追加。
- **Open Redirect 防止**: `src/lib/githubAuth.ts` に `sanitizeReturnTo` を追加し、`/api/auth/github/login`・`callback` に適用（フォールバック `/story`）。
- **`/api/upload`**: `runtime = "nodejs"` 明示、Vercel 環境では 501 返却、正規表現ハイフン範囲バグ修正（`_\-`）、パストラバーサル除去、許可拡張子/MIME（`.svg`/`.html` 拒否）、20MB 上限。
- **Cloud DB / IndexedDB 更新反映**: `src/app/api/stories/route.ts` で Cloud DB 更新後に古い静的シャードを返し続ける問題を解消。`src/lib/clientDbCache.ts` で `openIdb()` シングルトン化、DB 署名 `computeDbSignature` 比較、バージョン付き LRU (`ba_story_ep_lru_v10`) 自動無効化を実装。

### Phase 2：実行時バグ・計算式・耐障害性
- **Spine プレイヤーハング修正**: `src/components/SpineMemorialPlayer.tsx` を `@esotericsoftware/spine-player@4.2.120` 固定にし、`onerror` 時に `<script>` 削除＋`spineScriptPromise = null` 化。
- **ダメージ計算式統一**: `src/lib/damageCalc.ts` と `DamageResultPanel.tsx` で `(preBattleTotal + flatBuff) * pctMult` に統一・明記。
- **検索パーサー修正**: `src/lib/searchQueryParser.ts` で引用符付き `"OR"` / `"AND"` 等をリテラル語として扱うよう改善。
- **安全なストレージ ＆ ErrorBoundary**: `src/lib/safeStorage.ts`, `src/app/error.tsx`, `src/app/not-found.tsx` を新設し、レンダー中の `localStorage` 直参照（`events/page.tsx` 等）を排除。

### Phase 3：UX・機能拡張
- **コマンドパレット (`Ctrl/Cmd + K`)**: `GlobalCommandPalette.tsx` ＋ `SchaleHeader.tsx`。
- **ストーリーリーダー設定・既読管理**: `layout.tsx`, `globals.css`, `StoryBlocks.tsx`, `story/page.tsx`（ライト/ダーク/セピア、文字サイズ・行間、自動＆手動既読）。
- **BGM Media Session API**: `BgmJukeboxModal.tsx`。
- **ローカル設定バックアップ**: `src/lib/localDataBackup.ts` ＋ `LocalDataBackupModal.tsx`（機密キー自動除外・スキーマ検証）。

### Phase 4：保守性・初期ロード軽量化
- `FruLinkModal.tsx`: `fruLinkCatalog.json`（約 100 KB）をモーダル起動時の動的 `import()` へ変更。
- 大型ページをサブコンポーネント分割＋`next/dynamic(..., { ssr: false })` 化：
  - `src/app/gallery/page.tsx` → `src/components/gallery/*`
  - `src/app/analytics/page.tsx` → `src/components/analytics/*`
  - `src/app/students/page.tsx` → `src/components/students/*`

### 検証結果（Phase 1〜4 完了時点）
- `localDataBackup.ts` 単体テスト（Node `ts.transpileModule`）: **`LOCAL DATA BACKUP CHECKS PASSED`（exit 0）**
- `npx tsc --noEmit`: **エラー 0 件（PASS）**
- `npm run build`: **成功（exit 0 / 21 ページ生成：`analytics` 17.2 kB, `gallery` 16.5 kB, `students` 47.7 kB）**

---

## 2026-12-01〜12-07：公式資料グローバル対応・ライトボックス修正・直近データ更新
- **`76e82e2`**: `StudentOfficialMediaTab.tsx` のライトボックスを `createPortal(..., document.body)` へ変更し、バナーまでの不自然な縦余白・位置ズレを解消。
- **`bbb5dc9` / `c1a9332`**: `build-student-media-catalog.mjs` で `Card_En_` / `Banner_En_` / `Category:4-panel_manga`（海外4コマ）を取得し地域切替 UI を追加。`next.config.mjs` の `stale-while-revalidate=86400` 対策として `STUDENT_MEDIA_CATALOG_URL` に `?v=3` を付与してグローバル版未表示を解消。
- **`b43d71a` / `9f412e7` / `960082b`**: 公式資料・ギャラリー画像の R2 一括移管、`/api/official-import` 等のセキュリティ修正、2026年12月上旬スケジュール予告・イベント 851 復刻・大決戦 KAITEN 更新を反映。
