---
tags:
  - bastory
  - performance
  - ux
  - nextjs
updated: 2026-12-10
---

# BAstory ページ軽量化 ＆ 見やすさ・UX 設計記録

[[00_Index]] | 関連: [[01_Data_Sources_and_Sync]] / [[04_DevLog]]

---

## 1. ページ読み込み軽量化の工夫（5本柱）

### ① `/students` 二段階ロード ＋ 列指向インデックス
- **課題**: 全生徒詳細（スキル本文・パラメータ・絆エピソード・登場イベント）を含む `public/data/studentsCatalog.json` は約 **1.68 MB** あり、初回ロードの全取得待ちが重い。
- **解決**:
  - `scripts/lib/studentsIndexBuilder.mjs` で JSON キー名を排した**配列（列指向）**の軽量インデックス `public/data/studentsIndex.json`（約 **157 KB**）を生成。
  - `/students` はまずインデックスで一覧・検索・基本フィルタを即時描画し、バックグラウンドで `studentsCatalog.json` を補完取得する。

### ② ストーリー DB の 64 シャード gzip 分割 ＋ IndexedDB 署名キャッシュ
- **サーバー側 (`scripts/lib/storyShards.mjs`, `src/app/api/stories/route.ts`)**:
  - `stories-index.json.gz`（目録＋MomoTalk概要）と、エピソード ID の FNV-1a ハッシュ下位 6bit による 64 分割シャード `data/episode-shards/s00..s3f.json.gz` に分割。
  - `next.config.mjs` の `outputFileTracingIncludes` に登録し、Vercel サーバーレス関数でも本文1話分を最小シャード読込で配信可能にした。
- **クライアント側 (`src/lib/clientDbCache.ts`)**:
  - `openIdb()` をシングルトン Promise 化し接続を開きっぱなしにしない。
  - バックグラウンド同期時は話数だけでなく、`computeDbSignature()`（話数・キャラ数・アセット数・`updatedAt` 最大値・FNV-1a ハッシュ）で既存エピソード修正も検知。
  - 本文 LRU キャッシュ（`ba_story_ep_lru_v10`）にバージョン／署名を持たせ、差分検知・強制リフレッシュ・認証クリア時に確実に破棄する。

### ③ 大型ページのコンポーネント分割 ＋ `next/dynamic` 遅延ロード
- 数千行規模の肥大化による初期 JS パース負荷・保守性低下を抑えるため、初期表示に不要なタブ・モーダル・3Dビューア・Spine プレイヤーを `next/dynamic(..., { ssr: false })` で分離。
- **実測ページ分割成果（Phase 4, `npm run build` 後 First Load JS / ページ本体サイズ）**:
  - `src/app/analytics/page.tsx` → `src/components/analytics/{shared.ts, AnalyticsPredictionTab, AnalyticsCombatTab, AnalyticsCostumesTab, AnalyticsDrilldownModal}` に分割（本体 **17.2 kB** / First Load **154 kB**）
  - `src/app/gallery/page.tsx` → `src/components/gallery/{types.ts, GalleryFilterBar, GalleryAppearancesPanel, GalleryTheaterModal}` に分割（本体 **16.5 kB** / First Load **148 kB**）
  - `src/app/students/page.tsx` → `src/components/students/{types.ts, StudentProfileTab, StudentVoiceTab, StudentFilterModal, StudentTheaterModal, StudentOfficialMediaTab}` を分離＋動的化（本体 **47.7 kB** / First Load **170 kB**）

### ④ 大容量静的 JSON のオンデマンド動的 `import()`
- `BgmJukeboxModal.tsx`（`bgmCatalog.json` 約 135 KB）、`FruLinkModal.tsx`（`fruLinkCatalog.json` 約 100 KB）、`GlobalCommandPalette.tsx`（`studentsMiniCatalog.json`・`eventsCatalog.json`）は、画面マウント時に直 `import` せず**モーダルを開いたタイミング**で `import()`＋モジュール内 Promise キャッシュするよう統一し、初期バンドルから除外。

### ⑤ カタログ共通メモリキャッシュ ＋ R2 サムネイルバケット化
- `src/lib/clientDataCache.ts` の `fetchCachedJson` / `fetchCachedJsonStrict` で同一 URL への同時リクエストを 1 本の Promise に集約し、エラー時はキャッシュ破棄して再試行可能に維持。
- `next.config.mjs` の `optimizePackageImports: ["lucide-react"]` でアイコンをツリーシェイク。
- 画像サムネイル幅は `160` / `220` / `360`（`ALLOWED_THUMB_WIDTHS`）に揃えて R2/CDN キャッシュヒット率を最大化。

---

## 2. 見やすさ・操作性・UI バグ防止の工夫

### ① `createPortal` によるライトボックス／モーダル位置ズレの完全解消
- **発生した問題**: 公式資料タブでライトボックスを開いた際、上部に余白（バナーまでの距離）が生まれ画面が下に押し出されて見づらくなった。
- **原因**: タブ配下の祖先要素にスタイル（`backdrop-blur` / レイアウト制約等）がある状態で `fixed inset-0` を直接レンダリングすると、ビューポート全体ではなく親要素を包含ブロックとして配置されるため。
- **対策**: `StudentOfficialMediaTab.tsx`, `GlobalCommandPalette.tsx`, `LocalDataBackupModal.tsx` 等、画面全体を覆うライトボックス／モーダルは **`createPortal(..., document.body)`** で描画する。

### ② 公式資料の日本版 / グローバル版（海外4コマ等）地域切替 UI
- `StudentOfficialMediaTab.tsx` 右上に「日本版 / グローバル版」トグルを配置し、JP（`cards` / `banners` / `yonkoma`）と Global（`cardsEn` / `bannersEn` / `yonkomaEn`）を 1 クリックで切替可能に。あおはる・ファンキットは共通セクションとして整理表示。

### ③ ストーリーリーダー閲覧カスタマイズ ＆ 既読管理
- `src/app/layout.tsx` / `globals.css` / `StoryBlocks.tsx` / `src/app/story/page.tsx`:
  - テーマ（ライト / ダーク / セピア）、文字サイズ（小〜特大）、行間（標準 / 広め）をリアルタイム変更＋`localStorage` 永続化。
  - スクロール末尾 `IntersectionObserver` / 「次の話へ」による自動既読マーク＋手動切替、目次ツリー上の既読バッジ＆未読フィルタを実装。

### ④ 横断検索（`Ctrl/Cmd + K`）＆ 日本語ひらがな・カタカナ正規化検索
- `GlobalCommandPalette.tsx` + `SchaleHeader.tsx`: 入力フォーカス中は誤爆しないガード付きで `Ctrl/Cmd + K` 開閉、上下キー＋Enter で生徒・ページ・ツール・イベント・ストーリー検索へ即時遷移。
- `searchQueryParser.ts`: ひらがな⇔カタカナ曖昧一致、生徒ルビ検索に加え、引用符付き `"OR"` / `"AND"` / `"-test"` を演算子誤認せずリテラル一致させる `quoted` トークン処理を導入。

### ⑤ ハイドレーション不整合を防ぐ `safeStorage` パターン
- `src/lib/safeStorage.ts`（`safeGetItem` / `safeSetItem` / `safeRemoveItem`）を用意し、JSX レンダリング中の直接 `localStorage` 参照を廃止して `useState` + `useEffect` へ統一。
- `src/lib/localDataBackup.ts` + `LocalDataBackupModal.tsx`: ユーザー設定を JSON バックアップ／復元する際、正規表現 `FORBIDDEN_KEY_PATTERN` と厳密なキー・型・JSON 構造ホワイトリストで `passcode` / `token` / `auth` 系の出力・取り込みを完全遮断。

### ⑥ チラつきゼロの Pointer Events D&D（ティア表メーカー）
- `TierListMakerView.tsx`: HTML5 `draggable` は行内並び替え時に元 DOM 削除でブラウザがドラッグを中断するため使わず、Pointer Events（`pointermove` / `pointerup`）＋ ±6px ヒステリシス付きゴースト挿入判定でチラつきを解消。

### ⑦ バックグラウンド音声・外部プレイヤーの安定化
- `BgmJukeboxModal.tsx`: `navigator.mediaSession`（曲情報・OS メディアキー・ロック画面操作）対応。
- `SpineMemorialPlayer.tsx`: 動的 `@esotericsoftware/spine-player` のバージョン固定（`@4.2.120`）と読み込み失敗時の `<script>` 削除＆ Promise リセットによるリトライハング解消。
