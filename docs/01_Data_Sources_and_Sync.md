---
tags:
  - bastory
  - data-sources
  - r2
  - cache
updated: 2026-12-10
---

# BAstory 情報源・データ同期・R2/キャッシュ運用

[[00_Index]] | 関連: [[02_Performance_and_UX_Architecture]] / [[04_DevLog]]

---

## 1. 外部情報源マップ（全系統）

### A. SchaleDB（基礎データ・アイコン・ボス・ボイス）
- **JSON エンドポイント**:
  - `https://schaledb.com/data/jp/students.min.json`
  - `https://schaledb.com/data/jp/localization.min.json`
  - `https://schaledb.com/data/jp/equipment.min.json`
  - `https://schaledb.com/data/jp/stages.min.json`
  - `https://schaledb.com/data/jp/raids.min.json`
  - `https://schaledb.com/data/jp/items.min.json`
  - `https://schaledb.com/data/en/students.min.json`（英語名・グローバル照合用）
  - `https://schaledb.com/data/config.min.json`
  - `https://schaledb.com/data/jp/voice.min.json`（生徒ボイス字幕・クリップ）
- **フォールバックミラー**: `https://raw.githubusercontent.com/lonqie/SchaleDB/main/`
- **音声 / CDN**: `https://r2.schaledb.com/`
- **イベント・ボス画像 URL パターン**:
  - コレクションカード: `https://schaledb.com/images/student/collection/{id}.webp`
  - イベントロゴ / バナー: `https://schaledb.com/images/stage/event_{id}.webp`, `https://schaledb.com/images/eventlogo/{id}_Jp.webp`
  - 総力戦ボス立ち絵: `https://schaledb.com/images/raid/Boss_Portrait_{name}_Lobby.png`

### B. Blue Archive Wiki MediaWiki API（公式資料・バナー・立ち絵・Shop・各種開催履歴）
- **MediaWiki API**: `https://bluearchive.wiki/w/api.php`
  - 礼儀として専用 `User-Agent`: `Mozilla/5.0 (compatible; BAStoryReader/1.0; +https://ba-story-reader.vercel.app)` を送信し、`BATCH_SIZE = 50`, `BATCH_DELAY_MS = 80` でバッチ取得。
- **WikiTide 実画像 CDN**: `https://static.wikitide.net/bluearchivewiki/`
  - `src/lib/wikiImageUrl.ts` 内の純 TypeScript UTF-8 `md5()` 実装により、ファイル名ハッシュから `{h[0]}/{h[0..1]}/{FileName}` を算出。
- **取得プレフィックス・カテゴリ一覧**（`scripts/build-student-media-catalog.mjs`, `scripts/build-schedule-catalog.mjs`, `scripts/build-students-catalog.mjs`）:
  - **生徒紹介カード**: `apprefix=Card_Jp_`（日本版）、`apprefix=Card_En_`（グローバル版）
  - **ピックアップバナー**: `apprefix=Banner_Jp_`（日本版）、`apprefix=Banner_En_`（グローバル版）、年別バナー一覧 `Banner_List/Banners_of_${year}`
  - **4コマ漫画**:
    - 日本版: `Category:4-panel_manga_(JP)`
    - グローバル版（海外4コマ）: `Category:4-panel_manga` から JP セットを差分除外（`!yonkomaJpSet.has(t)`）
  - **あおはるレコード / ファンキット**: `Category:Aoharu_Record_images`, `Category:Fankit_images`
  - **開催・入手データ**: `Limit_Break_Assault`（大決戦）, `Joint_Firing_Drill`（合同火力演習）, `Shop`（ショップ入手）

### C. 公式 Web API（日本版ニュース・イベント予告補完）
- `https://api-web.bluearchive.jp/api/news/list?typeId=&pageNum=50&pageIndex=...`
  - `scripts/build-schedule-catalog.mjs` で次回ガチャ・イベント復刻・予定（例: 大決戦 KAITEN 予告等）の補完に利用。

### D. メモロビ・3D・ローカルクライアント抽出アセット
- `https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer/main/`（`memorial/Characters.json` 等）
- `https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer-Asset/main/`
- ローカル抽出領域 `tools_work/`（カフェモーション `.anim` / バンドル抽出等、Git 非管理）

---

## 2. Cloudflare R2 ミラーリング＆自己修復アーキテクチャ

1. **URL 正規化 (`src/lib/r2Assets.ts`)**:
   - 公開ベース URL: `https://pub-44491666e4a44d81a755ae3f0e64b83f.r2.dev`
   - `ORIGIN_PREFIXES` に登録した 6 種のオリジン（`schaledb.com`, `r2.schaledb.com`, `static.wikitide.net/bluearchivewiki/`, `raw.githubusercontent.com/lonqie/SchaleDB/main/`, `BA-Spine-Viewer`, `BA-Spine-Viewer-Asset`）を同一キー体系（`schaledb/`, `r2schaledb/`, `wiki/`, `gh-schaledb/`, `spine-viewer/`, `spine-assets/`）へ変換して R2 優先で配信。
2. **サムネイル幅バケット制限**:
   - `ALLOWED_THUMB_WIDTHS = new Set([160, 220, 360])`（`normalizeThumbWidthBucket`）。
   - `/api/r2-mirror` 側でもホワイトリスト外の数値を `null`（400 エラー）として、任意サイズ生成によるストレージ／メモリ乱用を防止。
3. **オンデマンド修復 (`src/components/R2AutoMirrorHeal.tsx` + `/api/r2-mirror`)**:
   - `R2AutoMirrorHeal` が `window.addEventListener("error", onErrorCapture, true)`（capture phase）で R2 画像 404 を即時検知。
   - `/api/r2-mirror` がオリジンから取得（タイムアウト 25 秒・最大 20MB 制限・IP レート制限 60回/分）・R2 へ保存・返却するため、1 人目のアクセスで自動補完され以降は R2 から直接配信される。
   - R2 保存失敗時は `Cache-Control: public, max-age=300` にフォールバックし、一時失敗の恒久キャッシュを防ぐ。
4. **事前一括移管スクリプト**:
   - `scripts/migrate-media-and-gallery-r2.mjs` / `scripts/sync-r2-assets.mjs`

---

## 3. 主要データ生成スクリプトと出力カタログ (`public/data/` & `data/`)

| 出力先 | 生成スクリプト | 主な用途・特徴 |
| :--- | :--- | :--- |
| `public/data/studentsIndex.json` (~157 KB) | `scripts/build-students-index.mjs` (`scripts/lib/studentsIndexBuilder.mjs`) | `/students` 初回高速表示用の列指向インデックス |
| `public/data/studentsCatalog.json` (~1.68 MB) | `scripts/build-students-catalog.mjs` | スキル・武器・愛用品・絆エピソード含む全生徒詳細 |
| `public/data/studentMediaCatalog.json` (~151 KB) | `scripts/build-student-media-catalog.mjs` | 紹介カード・PUバナー・4コマ（JP/En）・あおはる・ファンキット |
| `public/data/scheduleCatalog.json` (~486 KB) | `scripts/build-schedule-catalog.mjs` | イベント・ガチャ・総力戦・大決戦スケジュール統合 |
| `public/data/gallery{Episodes,Characters,Mobs,Stills,Backgrounds}.json` | `scripts/build-gallery-catalog.mjs` | 立ち絵・モブ・スチル・背景ギャラリー用分割 JSON |
| `public/data/bossCatalog.json`, `furnitureCatalog.json`, `itemsCatalog.json`, `bondGiftCatalog.json`, `cafeInteractionsCatalog.json` | 各 `build-*.mjs` | 実験室・3Dビューア・計算機向け静的カタログ |
| `data/stories-index.json.gz` + `data/episode-shards/s00..s3f.json.gz` | `scripts/build-stories-from-tables.mjs` (`scripts/lib/storyShards.mjs`) | ストーリー一覧＋64分割本文シャード（`next.config.mjs` トレース対象） |

---

## 4. キャッシュバストの重要教訓

1. **`public/data/*.json` の `stale-while-revalidate` 罠（実際に発生・解消済み）**:
   - `next.config.mjs` は `/data/:path*` に対して `Cache-Control: public, max-age=300, stale-while-revalidate=86400` を返す。
   - そのため `studentMediaCatalog.json` に `cardsEn` / `bannersEn` / `yonkomaEn` を追加しても、同一 URL のままではブラウザ／CDN に残った旧スキーマ JSON が返され、グローバル版 UI が空に見える現象が起きた（コミット `c1a9332` で修正）。
   - **対策ルール**: スキーマ追加や即時反映が必要なデータ更新時は、`STUDENT_MEDIA_CATALOG_URL = "/data/studentMediaCatalog.json?v=3"` のようにクライアント側の取得 URL クエリバージョンを更新する。
2. **R2 の長期キャッシュ画像**:
   - ポートレート等の差し替え時は `COLLECTION_CACHE_BUSTER`（`src/components/students/types.ts`）に `?v=2` などを付与する。
3. **Cloud DB 更新とビルド時シャード**:
   - Vercel 本番（`data/stories.json` が無い環境）でクラウド更新（`POST /api/stories` / `sync-from-cloud`）が起きた際、静的シャードが常に新鮮と誤認されないよう `preferRuntimeDbOverStaticBundle` と `cloudDbUpdatedAtMs` でクラウド由来データを優先する。

---

## 5. 新規生徒・イベント追加時の定例チェックリスト（`.agents/rules/student-event-update-checklist.md`）

1. **テーブル＆ストーリー同期**: `electricgoat/ba-data`（`jp` ブランチ）から `DB/*.json` を取得し `tools_work/jp_tables/*`・`data/students.csv`・`src/lib/charProfileStatusMessages.json` を更新 → `scripts/build-stories-from-tables.mjs` で `data/stories-index.json.gz` と 64 シャードを再生成。
2. **Spine / 立ち絵 / ボイス R2 同期**: `BA-Spine-Viewer-Asset/main/memorial/assets/<DevName>_home.*`、Wiki 全表情 PNG（+ `w160`/`w360` サムネ + `wiki_sprites.json`）、SchaleDB `collection/icon/portrait/lobby/weapon`、および `voice.min.json` + 全音声 MP3 を R2 へ配置し、`src/app/students/page.tsx` の `fetchVoicesCatalog()` クエリバージョンを更新。
3. **3D SD モデル**: 最新パッチの `BundlePackingInfo.bytes` から対象 `<DevName>` の `.bundle` を抽出し、`node scripts/build-local-sd-glbs.mjs --only=<DevName>` で GLB 変換＆R2 (`sd-models/v3/<DevName>.glb`) へアップロード、`sdModelCatalog.json`・`sdModelR2Overrides.json` を更新。
4. **カタログ＆スケジュール一括再構築**:
   - `build-students-catalog.mjs` → `build-expression-labels.mjs` → `build-bond-gift-catalog.mjs` → `build-student-media-catalog.mjs` → `build-gallery-catalog.mjs --skip-network` → `migrate-media-and-gallery-r2.mjs` → `build-schedule-catalog.mjs` の順に実行。
   - **重要**: `build-schedule-catalog.mjs` 完了後に再度 `build-students-catalog.mjs` + `build-students-index.mjs` を実行すると、新規PU生徒に `appearingEvents` が自動紐付けされる。
   - `StudentOfficialMediaTab.tsx` の `STUDENT_MEDIA_CATALOG_URL` クエリバージョンを更新して旧キャッシュ残留を防止する。
