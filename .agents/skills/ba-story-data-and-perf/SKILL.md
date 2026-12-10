---
name: ba-story-data-and-perf
description: >-
  BAstory data sources (SchaleDB, Blue Archive Wiki API, official news API, BA-Spine-Viewer,
  Cloudflare R2, Supabase Storage), build scripts, cache-busting rules, and page-load / UI
  architecture conventions. Activate when updating game data catalogs, adding R2 media/mirrors,
  modifying story/student/gallery loading, or refactoring BAstory UI components.
---

# BAstory データソース・軽量化・UI運用プレイブック

## 1. 外部情報源と参照スクリプト

### A. SchaleDB 系（基礎データ・画像・音声・ボイス）
- データ JSON:
  - `https://schaledb.com/data/jp/{students,localization,equipment,stages,raids,items}.min.json`
  - `https://schaledb.com/data/en/students.min.json` / `https://schaledb.com/data/config.min.json`
  - ミラー / フォールバック: `https://raw.githubusercontent.com/lonqie/SchaleDB/main/`
- 音声・メディア: `https://r2.schaledb.com/`
- 主な生成スクリプト: `scripts/build-students-catalog.mjs`, `scripts/build-boss-catalog.mjs`, `scripts/build-bond-gift-catalog.mjs`, `scripts/build-schedule-catalog.mjs`

### B. Blue Archive Wiki MediaWiki API（公式資料・バナー・立ち絵・Shop・各種一覧）
- API エンドポイント: `https://bluearchive.wiki/w/api.php`
- 画像ホスティング: `https://static.wikitide.net/bluearchivewiki/`（`src/lib/wikiImageUrl.ts` の UTF-8 `md5()` で先頭1文字/2文字のシャードパスを解決）
- 主な取得対象（`scripts/build-student-media-catalog.mjs` / `scripts/build-schedule-catalog.mjs`）:
  - 生徒紹介カード（JP / Global）: `apprefix=Card_Jp_`, `apprefix=Card_En_`
  - ピックアップバナー（JP / Global）: `apprefix=Banner_Jp_`, `apprefix=Banner_En_`, `Banner_List/Banners_of_<year>`
  - 4コマ漫画（JP / Global）: `Category:4-panel_manga_(JP)` と `Category:4-panel_manga` の差分抽出
  - あおはるレコード / ファンキット: `Category:Aoharu_Record_images`, `Category:Fankit_images`
  - その他一覧: `Limit_Break_Assault`（大決戦）, `Joint_Firing_Drill`（合同火力演習）, `Shop`

### C. 公式 Web API（開催予告・最新ニュース補完）
- `https://api-web.bluearchive.jp/api/news/list`（`scripts/build-schedule-catalog.mjs` でピックアップ・復刻・予定補完に使用）

### D. メモロビ / 3D / ローカル抽出アセット
- `https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer/main/`（`memorial/Characters.json` 含む）
- `https://raw.githubusercontent.com/asdfdsa12/BA-Spine-Viewer-Asset/main/`
- ローカル抽出作業ディレクトリ `tools_work/` は `.gitignore` 済み。**絶対に Git にコミットしない**。

### E. 配信・保存基盤（Cloudflare R2 & Supabase Storage）
- Cloudflare R2 公開 URL (`src/lib/r2Assets.ts`): `https://pub-44491666e4a44d81a755ae3f0e64b83f.r2.dev`
  - `ORIGIN_PREFIXES` で `schaledb/`, `r2schaledb/`, `wiki/`, `gh-schaledb/`, `spine-viewer/`, `spine-assets/` へ正規化。
  - R2 一括移管: `scripts/migrate-media-and-gallery-r2.mjs`, `scripts/sync-r2-assets.mjs`
  - 実行時自己修復: `src/components/R2AutoMirrorHeal.tsx` が capture-phase の `<img>` `error` を捕捉し `/api/r2-mirror` 経由で R2 へ保存・再表示。
  - サムネイル幅はセキュリティ・キャッシュ効率のためホワイトリスト **`160` / `220` / `360`** (`normalizeThumbWidthBucket` / `ALLOWED_THUMB_WIDTHS`) に限定。
- Supabase Storage (`src/lib/cloudStore.ts`): ストーリー DB の保存・同期、パスコード（`crypto.timingSafeEqual`）＆ GitHub OAuth セッション保護。

## 2. データ更新時の必須キャッシュバスト規則
1. `next.config.mjs` により `/data/:path*` には `Cache-Control: public, max-age=300, stale-while-revalidate=86400` が付与される。
2. カタログ JSON のスキーマ変更（例: JP のみに `cardsEn` / `bannersEn` / `yonkomaEn` を追加）や緊急更新をブラウザへ即時反映させる際は、クライアント側参照 URL のクエリバージョンを必ず更新する（例: `src/components/students/StudentOfficialMediaTab.tsx` の `STUDENT_MEDIA_CATALOG_URL = "/data/studentMediaCatalog.json?v=3"`）。
3. R2 上の画像を差し替えた場合は `/images/` や R2 の長期キャッシュ対策として対象 ID にクエリバスターを付与する（例: `src/components/students/types.ts` の `COLLECTION_CACHE_BUSTER`）。

## 3. ページ読み込み軽量化アーキテクチャ
1. **インデックス先行 ＋ フルカタログ後読み**:
   - `/students` は列指向でキー名を省いた軽量インデックス `public/data/studentsIndex.json`（約 157 KB）で即時初期描画し、詳細スキルや固有武器計算に必要な `public/data/studentsCatalog.json`（約 1.68 MB）をバックグラウンド補完する（`scripts/lib/studentsIndexBuilder.mjs`）。
2. **ストーリー DB の 64 シャード gzip 分割 ＋ IndexedDB 署名キャッシュ**:
   - `scripts/lib/storyShards.mjs` で軽量インデックス `data/stories-index.json.gz` と FNV-1a ハッシュ 64 分割シャード `data/episode-shards/s00..s3f.json.gz` を生成し、`next.config.mjs` の `outputFileTracingIncludes` で `/api/stories` に同梱。
   - クライアント（`src/lib/clientDbCache.ts`）は `openIdb()` シングルトン接続・DB 署名 `computeDbSignature` による差分検知・バージョン付き本文 LRU（`ba_story_ep_lru_v10`）で整合性と高速性を両立する。
3. **カタログ共通フェッチキャッシュ**: `src/lib/clientDataCache.ts` (`fetchCachedJson` / `fetchCachedJsonStrict`) で同一 URL の同時・再訪リクエストを重複排除し、失敗時はキャッシュから自動破棄する。
4. **大容量データのオンデマンド読込・コード分割**:
   - 大容量 JSON（例: `fruLinkCatalog.json` 約 100 KB, `bgmCatalog.json` 約 135 KB）は静的直 `import` せずモーダル起動時の動的 `import()` にする。
   - 重いタブ・モーダル・3D/Spine ビューア（`students`, `analytics`, `gallery`, `SpineMemorialPlayer`, `SdModelViewer`）は `next/dynamic(..., { ssr: false })` で遅延ロードする。

## 4. 見やすさ・UI 実装の鉄則
- **固定モーダル / ライトボックスの位置ズレ防止**: 親コンテナに `transform` / `backdrop-filter` / `overflow` がある場合 `fixed inset-0` が親基準になり表示位置がズレる。全画面ライトボックス・コマンドパレット等は `createPortal(..., document.body)` を使う（例: `StudentOfficialMediaTab.tsx`, `GlobalCommandPalette.tsx`, `LocalDataBackupModal.tsx`）。
- **検索・日本語対応**: `src/lib/searchQueryParser.ts`（ひらがな⇔カタカナ正規化、生徒ルビ対応、引用符付きトークンのリテラル扱い）を統一使用する。
- **検証**: 変更後は Windows PowerShell 5.1 では `&&` を使わず `npx tsc --noEmit` と `npm run build` を通して完了を確認する。

## 5. 新規生徒・イベント発表時の定例更新手順
詳細なチェックリストは `.agents/rules/student-event-update-checklist.md` に常駐。新規生徒実装時は以下の 5 点を同時更新する：
1. 生徒DB（`data/students.csv`, `charProfileStatusMessages.json`, `build-students-catalog.mjs`, `build-students-index.mjs`, `build-bond-gift-catalog.mjs`, R2 ボイス同期＋`fetchVoicesCatalog` `?v=N`, `build-student-media-catalog.mjs`＋`STUDENT_MEDIA_CATALOG_URL` `?v=N`）
2. 表情差分（Wiki 立ち絵＋R2 `w160`/`w360` サムネ、`tools_work/jp_tables/wiki_sprites.json`, `build-expression-labels.mjs`）
3. 3D SD モデル（`baad.exe` + `build-local-sd-glbs.mjs` → `sd-models/v3/<DevName>.glb`, `sdModelCatalog.json`, `sdModelR2Overrides.json`）
4. メモリアルロビー（`BA-Spine-Viewer-Asset/memorial/assets/<DevName>_home.*` → R2 `spine-assets/...`, `Characters.json`/`Script.json`）
5. 絆ストーリー・MomoTalk（`electricgoat/ba-data` `jp` テーブル同期 → `build-stories-from-tables.mjs`）
イベント・予定発表時は `storyCatalog.ts` / `eventsCatalog.json` / `build-schedule-catalog.mjs` を更新し、今後のカレンダー（イベント・PUガチャ・総力戦・大決戦・合同火力演習）を同期する。
