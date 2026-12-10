# ARCHITECTURE.md

『ブルーアーカイブ』総合 Web ツール（`ba-story-reader`）のプロジェクト構造・モジュール間依存関係・変更時の影響範囲をまとめた設計リファレンス。

---

## 1. 技術スタック・実行環境

- **使用言語**: TypeScript (`^5.7.2`, `strict: true`), JavaScript (`.js` / `.mjs` ESM スクリプト)
- **フレームワーク / UI**:
  - Next.js (`^15.1.0`, App Router)
  - React / React DOM (`^19.0.0`)
  - Tailwind CSS (`^3.4.17`) / PostCSS (`^8.4.49`) / Autoprefixer (`^10.4.20`)
  - `lucide-react` (`^0.469.0`, `optimizePackageImports` 有効)
- **3D / ストレージ / クラウド連携**:
  - Three.js (`^0.187.0` / `@types/three`) — SDモデル・ジオラマ・ボス/家具 3D ビューア、カフェモーション再生
  - `@supabase/supabase-js` (`^2.118.0`) — ストーリーDBのクラウド保存・同期（Supabase Storage）
  - Cloudflare R2 — 画像・音声・GLB・カフェモーション等の静的アセット配信（`src/lib/r2S3Client.ts` による S3 互換 API 連携および `/api/r2-mirror` 自動ミラーリング）
  - GitHub OAuth — 管理者・クラウド書き込み機能向けの署名付きセッション認証（`src/lib/githubAuth.ts`）
- **ホスティング / 配信環境**: Vercel + Cloudflare R2 + Supabase Storage
- **主要設定ファイル**:
  - `package.json`: 依存パッケージおよび npm スクリプト（`dev`, `build`, `start`, `deploy`, `update:schedule`）
  - `next.config.mjs`: `/api/stories` 用 `outputFileTracingIncludes`（`data/stories-index.json.gz`, `data/episode-shards/*.json.gz`）および `/data/*`, `/images/*` の `Cache-Control` 定義
  - `tsconfig.json`: パスエイリアス `@/*` → `./src/*`、`allowJs: true`、`resolveJsonModule: true`
  - `tailwind.config.ts` / `postcss.config.mjs`: Tailwind CSS 設定（`darkMode: "class"`、実運用は `layout.tsx` でライトモード固定）
  - `.env.example`: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`, `SUPABASE_STORAGE_PATH`, `BA_CLOUD_AUTO_SAVE`（本番では加えて GitHub OAuth / R2 用環境変数を使用）

---

## 2. ディレクトリ構成とファイル一覧

※ `node_modules`、`.git`、ビルド生成物（`.next`）、作業キャッシュ領域（`tools_work/`）、データ本体（CSV/JSON 中身）は調査対象から除外。

```text
BAstory/
├── package.json / next.config.mjs / tsconfig.json / tailwind.config.ts / postcss.config.mjs / .env.example
├── data/                                    # サーバー同梱ストーリーDB・シャード・生徒CSV（ビルド時トレース対象）
│   ├── stories-index.json.gz                # ストーリー一覧インデックス（圧縮）
│   └── episode-shards/*.json.gz             # エピソード本文シャード群
├── public/
│   └── data/                                # クライアント配信用静的カタログJSON群（15ファイル）
│       ├── studentsCatalog.json / studentsIndex.json
│       ├── scheduleCatalog.json / eventsEpisodeIndex.json
│       ├── galleryEpisodes.json / galleryCharacters.json / galleryMobs.json / galleryStills.json / galleryBackgrounds.json
│       ├── bossCatalog.json / bossModelsIndex.json / furnitureCatalog.json / itemsCatalog.json
│       ├── bondGiftCatalog.json / cafeInteractionsCatalog.json
├── src/
│   ├── app/                                 # Next.js App Router ページ & Route Handlers
│   │   ├── layout.tsx                       # ルートレイアウト（PWA設定・R2AutoMirrorHeal・GlobalBgmJukeboxProvider）
│   │   ├── globals.css                      # グローバルスタイル・Tailwind ディレクティブ
│   │   ├── page.tsx                         # トップハブ（HubPage: 開催中イベント・誕生日・スケジュール・MomoTalk）
│   │   ├── story/page.tsx                   # ストーリーリーダー（HomePage: メイン/イベント/絆閲覧・検索・インポート）
│   │   ├── students/page.tsx                # 生徒DB・ボイス・メモロビ・SD・ステータスシミュレータ（StudentsPage）
│   │   ├── events/page.tsx                  # イベント＆スケジュール・ガチャ履歴・カスタム予定（EventsPage）
│   │   ├── momotalk/page.tsx                # MomoTalk制作スタジオ（MomoTalkStudioPage）
│   │   ├── gallery/page.tsx                 # 立ち絵・スチル・背景・モブ・表情ギャラリー（GalleryPage）
│   │   ├── sd-viewer/page.tsx               # 3D SDモデル・ジオラマ・ボス/家具ビューア（SdViewerPage）
│   │   ├── lab/page.tsx                     # 実験室ハブ（LabPage: ティア表 / ボス図鑑 / アイテム・家具図鑑）
│   │   ├── analytics/page.tsx               # データ分析・実装周期・確率予測（AnalyticsPage）
│   │   ├── tools/page.tsx                   # 計算機ページ（ToolsPage: ダメージ / AP備蓄 / 絆ランク）
│   │   └── api/                             # サーバーサイド API Route Handlers
│   │       ├── stories/route.ts             # ストーリーDB・シャード読込・サーバー全文検索・保存（GET/POST）
│   │       ├── cloud-sync/route.ts          # Supabase Storage クラウド同期（GET/POST）
│   │       ├── upload/route.ts              # クラウド保存用の署名付きアップロードURL発行（POST）
│   │       ├── official-import/route.ts     # 外部データからのストーリー自動取り込み（GET/POST）
│   │       ├── r2-mirror/route.ts           # R2未配置アセットのオンデマンド取得＆ミラー保存（GET）
│   │       └── auth/
│   │           ├── github/login/route.ts    # GitHub OAuth ログイン開始（GET）
│   │           ├── github/callback/route.ts # GitHub OAuth コールバック・セッション発行（GET）
│   │           └── session/route.ts         # 認証セッション確認・ログアウト（GET/DELETE）
│   ├── components/                          # 機能別 UI・3D/メディアビューアコンポーネント
│   │   ├── SchaleHeader.tsx                 # 全10ページ共通ナビゲーションヘッダー
│   │   ├── GlobalBgmJukeboxProvider.tsx     # アプリ横断 BGM 再生状態プロバイダ
│   │   ├── BgmJukeboxModal.tsx              # BGM ジュークボックス再生モーダル
│   │   ├── R2AutoMirrorHeal.tsx             # <img> 読込エラー時に /api/r2-mirror へ自動フォールバックする監視コンポーネント
│   │   ├── StoryBlocks.tsx                  # ストーリー本文ブロック（会話・立ち絵・スチル・BGM/SE・ジオラマ等）描画
│   │   ├── MomoTalkView.tsx                 # MomoTalk 埋め込み表示・ウィンドウモーダル・生徒アバター
│   │   ├── FruLinkModal.tsx                 # フルリンク（関連ストーリーリンク）モーダル
│   │   ├── SdModelViewer.tsx                # Three.js SDキャラ3Dビューア＆カフェモーション再生
│   │   ├── SdDioramaViewer.tsx              # Three.js 複数キャラ・カットシーン再現ジオラマビューア
│   │   ├── Asset3dViewer.tsx                # Three.js 汎用3Dアセット（ボス・家具等）ビューア
│   │   ├── SpineMemorialPlayer.tsx          # メモリアルロビー（Spine）再生プレイヤー
│   │   ├── home/
│   │   │   └── CurrentEventsDashboard.tsx   # トップ画面向け開催中イベント・誕生日ダッシュボード
│   │   ├── lab/
│   │   │   ├── LabSubNav.tsx                # 実験室・分析・計算機間の共通サブナビゲーション
│   │   │   ├── TierListMakerView.tsx        # Pointer Events D&D 対応ティア表メーカー
│   │   │   ├── BossEncyclopediaView.tsx     # ボス図鑑（ステータス・スキル・3Dモデル連携）
│   │   │   └── ItemsFurnitureView.tsx       # アイテム・家具図鑑（3Dモデル連携）
│   │   ├── momotalk/
│   │   │   ├── MomoCastPickerModal.tsx      # MomoTalk 登場キャラ・モブ選択モーダル
│   │   │   └── MomoPreviewPane.tsx          # MomoTalk リアルタイムプレビューペイン
│   │   ├── schedule/
│   │   │   ├── ScheduleCalendarView.tsx     # スケジュール一覧・タイムラインビュー
│   │   │   ├── ScheduleMonthlyView.tsx      # 月間カレンダービュー
│   │   │   ├── ScheduleCoverImage.tsx       # イベント/ガチャバナー画像フォールバック表示
│   │   │   ├── GachaHistoryView.tsx         # ガチャ履歴・復刻経過日数トラッカー
│   │   │   └── CustomScheduleManager.tsx    # ユーザー独自スケジュール登録・管理（localStorage）
│   │   ├── students/
│   │   │   └── StudentStatSimulator.tsx     # 生徒育成ステータスシミュレータ UI
│   │   └── tools/
│   │       ├── DamageCalculator.tsx         # ダメージ計算機オーケストレータ UI
│   │       ├── damage/                      # ダメージ計算機サブコンポーネント群
│   │       │   ├── types.ts                 # 共通型・R2アイコンURL・数値入力ヘルパー
│   │       │   ├── AttackerBuildPanel.tsx   # 左列: 生徒検索・ヘッダー・StudentStatSimulator連携UI
│   │       │   ├── CombatModifiersPanel.tsx # 中央列: スキル・SP支援・バフ/デバフUI
│   │       │   ├── BossSelectorPanel.tsx    # 右列上: ボス・難易度/段階・部位・戦地/装甲選択UI
│   │       │   └── DamageResultPanel.tsx    # 右列下: 期待値・会心上振れ/下振れ・比較・内訳表示UI
│   │       ├── ApStockpileCalculator.tsx    # AP備蓄計算機 UI
│   │       └── BondCalculator.tsx           # 絆ランク計算機（スクショOCR連携）UI
│   ├── types/                               # 共通ドメイン型定義
│   │   ├── story.ts                         # ストーリーDB・エピソード・ブロック・MomoTalk 型定義
│   │   └── schedule.ts                      # スケジュール・ガチャ履歴・イベント型定義
│   └── lib/                                 # 共通ロジック・キャッシュ・計算エンジン・静的マッピングJSON
│       ├── r2Assets.ts                      # R2公開URL変換・サムネイルサイズ正規化・ミラーAPI URL生成
│       ├── r2S3Client.ts                    # Cloudflare R2 S3互換APIクライアント（HEAD/PUT）
│       ├── wikiImageUrl.ts                  # MD5ハッシュによる WikiTide 画像URL生成＆R2経由高速サムネ解決
│       ├── clientDataCache.ts               # `/data/*.json` 向けクライアント共通インメモリキャッシュ
│       ├── clientDbCache.ts                 # `/api/stories` 経由のストーリーDB・エピソードシャード・検索キャッシュ
│       ├── cloudStore.ts                    # Supabase Storage 読書き・署名URL・認証/パスコード検証
│       ├── githubAuth.ts                    # GitHub OAuth 署名トークン生成・検証・許可ユーザー判定
│       ├── serverHttp.ts                    # gzip リクエスト読込・gzip JSON レスポンス生成ヘルパー
│       ├── gzipClient.ts                    # ブラウザ側 gzip JSON 圧縮送信・展開ヘルパー
│       ├── searchQueryParser.ts             # 汎用検索パーサー（ひらがな⇔カタカナ・生徒ルビ・演算子対応）
│       ├── storyCatalog.ts                  # メインストーリー階層・グループ/ミニ・イベント定義カタログ
│       ├── officialImporter.js              # シナリオ行→ブロック変換・MomoTalk変換・Wiki CDN URL解決（API/scripts共用）
│       ├── expressionLabels.ts              # 生徒立ち絵の表情番号・S2ポーズラベル解決＆ローカル上書き管理
│       ├── spritePortraits.ts               # スプライト立ち絵のトリミング・配置プロパティ解決
│       ├── scheduleHelpers.ts               # スケジュール取得・JST日時変換・カテゴリ定義・ピックアップ判定
│       ├── birthdayHelpers.ts               # 生徒誕生日マップ生成・カウントダウン計算
│       ├── analyticsEngine.ts               # 実装ペース・学園別統計・周年/周期・衣装テーマ分析エンジン
│       ├── tierListHelpers.ts               # ティア表カタログ生成・学園/部活順ソート・グラデーション・PNG出力・未実装NPC除外
│       ├── momotalkStudio.ts                # MomoTalk制作スレッドモデル・テーマ定義・保存ヘルパー
│       ├── momotalkImageExport.ts           # MomoTalkスレッドの Canvas PNG 書き出し
│       ├── sdModelUrl.ts                    # SDモデルGLBカタログ参照・R2 CDN URL解決
│       ├── sdExtraModels.ts                 # 追加SDモデル一覧定義
│       ├── sdModelHelpers.ts                # 衣装バリエーション・ヘイロー頭部追従・プロップ表示制御・BBox計算
│       ├── sdMotionSequences.ts             # 戦闘・連続モーションシーケンスのプリセット構築＆時間解決
│       ├── sdDioramaScenes.ts               # ジオラマカットシーンのアクター/カメラプリセット定義
│       ├── cafeInteractionClient.ts         # カフェ家具モーションv2 JSON取得・Boolean/Clipトラック復元・GLBキャッシュ
│       ├── studentSkillTags.ts              # スキル文解析・効果タグ/固有武器/愛用品能力抽出
│       ├── studentStatCalc.ts               # 生徒基礎ステ・星上げ・装備・固有武器・能力解放のステータス計算エンジン
│       ├── damageCalc.ts                    # 攻撃/防御相性・地形適性・ボスプリセット・ダメージ範囲計算エンジン
│       ├── apCalc.ts                        # カフェAP生成・自然回復・石割/コイン換算のAP備蓄計算エンジン
│       ├── bondCalc.ts                      # 絆ランク必要経験値・贈り物相性評価ロジック
│       ├── giftScreenshotOcr.ts             # 贈り物所持画面スクリーンショットのグリッド自動検出＆画像認識
│       └── *.json (20ファイル)              # BGM・イベント・カットシーン・表情ラベル・ルビ・装備ステ等の静的マスタJSON
└── scripts/                                 # オフラインデータ生成・3Dモデル変換・R2/クラウド同期スクリプト（25ファイル）
    ├── lib/
    │   ├── storyShards.mjs                  # ストーリーインデックス＆シャード `.json.gz` 書き出し共通モジュール
    │   └── studentsIndexBuilder.mjs         # `/students` 初回高速読込用の列指向 `studentsIndex.json` 生成モジュール
    ├── build-stories-from-tables.mjs / clean-stories-localization.mjs / inject-popups-and-cutscenes.mjs
    ├── build-students-catalog.mjs / build-students-index.mjs / build-schedule-catalog.mjs
    ├── build-gallery-catalog.mjs / build-expression-labels.mjs / build-popup-and-cutscene-maps.mjs
    ├── build-boss-catalog.mjs / build-items-furniture-catalog.mjs / build-bond-gift-catalog.mjs / build-sd-model-catalog.mjs
    ├── build-local-sd-glbs.mjs / build-boss-glbs.mjs / build-furniture-glbs.mjs / build-cafe-interactions.mjs / fix-furniture-glbs-and-bgm.mjs
    ├── enrich-catalogs.mjs / extract-pv-frames.mjs
    └── deploy-cloud.mjs / sync-r2-assets.mjs / sync-item-furniture-icons-r2.mjs
```

---

## 3. モジュール間の依存関係・処理フロー

### A. 全体のエントリーポイントと共通レイヤー
1. **アプリシェル**: `src/app/layout.tsx` が全ページをラップし、`R2AutoMirrorHeal`（画像失敗時の `/api/r2-mirror` 自動修復）と `GlobalBgmJukeboxProvider`（BGM 常駐プレイヤー）を提供。
2. **ページ共通ヘッダー**: 全10ページが `SchaleHeader` を import。実験室系3ページ（`/lab`, `/analytics`, `/tools`）は `LabSubNav` も共有。
3. **データ供給の3系統**:
   - **静的カタログ JSON 系統**: 各ページ・コンポーネント → `clientDataCache.fetchCachedJson` → `public/data/*.json`（`scripts/build-*.mjs` が事前生成）。
   - **ストーリー DB 系統**: `page.tsx` / `story/page.tsx` / `events/page.tsx` / `students/page.tsx` → `clientDbCache` → `GET/POST /api/stories` → `data/stories-index.json.gz` + `data/episode-shards/*.json.gz`（および `cloudStore` 経由の Supabase Storage）。
   - **静的メディア / 3D アセット系統**: 各画面 → `r2Assets` / `wikiImageUrl` / `sdModelUrl` → Cloudflare R2 CDN（欠損時は `R2AutoMirrorHeal` → `/api/r2-mirror` → `r2S3Client` でオンデマンド補完）。

### B. 機能ドメイン別の主要 import・呼び出しフロー

| ドメイン | 起点ページ / API | 主な呼び出し先コンポーネント・ロジック | 参照データ / API |
| :--- | :--- | :--- | :--- |
| **トップハブ** | `src/app/page.tsx` | `CurrentEventsDashboard`, `ScheduleCalendarView`, `MomoTalkView`, `clientDbCache`, `scheduleHelpers`, `birthdayHelpers` | `/api/stories`, `/data/scheduleCatalog.json`, `/data/studentsIndex.json` |
| **ストーリー閲覧** | `src/app/story/page.tsx` | `StoryBlocks`, `MomoTalkView`, `FruLinkModal`, `clientDbCache`, `storyCatalog`, `searchQueryParser` (`StoryBlocks` → `spritePortraits`, `sdDioramaScenes`, `bgmCatalog.json`) | `/api/stories`, `/api/official-import` |
| **生徒DB** | `src/app/students/page.tsx` | `StudentStatSimulator`, `SpineMemorialPlayer`, `SdModelViewer`, `MomoTalkView`, `studentStatCalc`, `studentSkillTags`, `expressionLabels`, `sdModelUrl`, `clientDbCache` | `/data/studentsIndex.json`, `/data/studentsCatalog.json`, `/api/stories` |
| **スケジュール・ガチャ** | `src/app/events/page.tsx` | `ScheduleCalendarView` → `ScheduleMonthlyView` / `ScheduleCoverImage`, `GachaHistoryView`, `CustomScheduleManager`, `scheduleHelpers`, `birthdayHelpers` | `/data/scheduleCatalog.json`, `/data/eventsEpisodeIndex.json` |
| **MomoTalk制作** | `src/app/momotalk/page.tsx` | `MomoPreviewPane`, `MomoCastPickerModal`, `momotalkStudio`, `momotalkImageExport`, `wikiImageUrl` | `/data/galleryStills.json`, `/data/galleryMobs.json`, `studentsMiniCatalog.json` |
| **ギャラリー** | `src/app/gallery/page.tsx` | `tierListHelpers`（未実装NPC除外/隔離）, `expressionLabels`, `wikiImageUrl`, `eventsCatalog.json`, `searchQueryParser` | `/data/gallery{Episodes,Characters,Mobs,Stills,Backgrounds}.json` |
| **3D / SDビューア** | `src/app/sd-viewer/page.tsx` | `SdModelViewer`（→ `cafeInteractionClient`, `sdModelHelpers`, `sdMotionSequences`）, `SdDioramaViewer`, `Asset3dViewer`, `BossEncyclopediaView`, `ItemsFurnitureView`, `sdExtraModels`, `sdDioramaScenes` | `/data/studentsIndex.json`, `/data/bossModelsIndex.json`, `/data/bossCatalog.json`, `/data/furnitureCatalog.json`, `/data/cafeInteractionsCatalog.json` |
| **実験室（ティア表・図鑑）** | `src/app/lab/page.tsx` | `LabSubNav`, `TierListMakerView`（→ `tierListHelpers`）, `BossEncyclopediaView`（→ `Asset3dViewer`）, `ItemsFurnitureView`（→ `Asset3dViewer`） | `/data/studentsCatalog.json`, `/data/galleryCharacters.json`, `/data/bossCatalog.json`, `/data/furnitureCatalog.json`, `/data/itemsCatalog.json` |
| **データ分析** | `src/app/analytics/page.tsx` | `LabSubNav`, `analyticsEngine`, `scheduleHelpers`, `tierListHelpers`, `wikiImageUrl` | `/data/studentsCatalog.json`, `/data/galleryCharacters.json`, `/data/scheduleCatalog.json` |
| **計算機ツール** | `src/app/tools/page.tsx` | `LabSubNav`, `DamageCalculator`（→ `damage/{AttackerBuildPanel,CombatModifiersPanel,BossSelectorPanel,DamageResultPanel}`, `StudentStatSimulator`, `damageCalc`, `studentStatCalc`）, `ApStockpileCalculator`（→ `apCalc`, `scheduleHelpers`）, `BondCalculator`（→ `bondCalc`, `giftScreenshotOcr`） | `/data/studentsCatalog.json`, `/data/bossCatalog.json`, `/data/studentsIndex.json`, `/data/bondGiftCatalog.json` |
| **認証・クラウド・同期 API** | `src/app/api/*` | `cloudStore`（→ `githubAuth`, `types/story`）, `serverHttp`, `officialImporter.js`, `storyCatalog`, `r2S3Client`, `r2Assets` | Supabase Storage, Cloudflare R2, GitHub OAuth, `data/*.json.gz` |
| **オフラインビルド** | `scripts/build-*.mjs` | `scripts/lib/storyShards.mjs`, `scripts/lib/studentsIndexBuilder.mjs`, `src/lib/officialImporter.js`, `src/lib/storyCatalog.ts` | `public/data/*.json`, `data/*.json.gz`, `src/lib/*.json`, Cloudflare R2 |

---

## 4. 変更時の影響範囲（重要ファイル）

静的 import 解析で被参照数が多いコアモジュールおよびアプリ全体の基盤設定は以下の通り。

| 優先度 | ファイル | 被参照数 / 範囲 | 役割と変更時の注意点 |
| :---: | :--- | :--- | :--- |
| **最優先** | `src/lib/r2Assets.ts` | **28ファイル**（全ドメイン + API） | R2 公開 URL 生成・サムネイル幅正規化・オリジンURL逆引き・`/api/r2-mirror` 連携。URL 規則やベース URL の変更は全画面の画像・音声・3D・PNG 書き出しに直結する。 |
| **最優先** | `src/lib/searchQueryParser.ts` | **20ファイル**（全検索UI + `/api/stories`） | ひらがな⇔カタカナ正規化・生徒名ルビ検索・複合演算子パーサー。仕様変更は全画面のフィルタリングおよびサーバー側ストーリー検索結果に波及する。 |
| **最優先** | `src/lib/clientDataCache.ts` | **15ファイル**（主要ページ・ヘルパー全般） | `/data/*.json` の共通インメモリキャッシュとフェッチエラー制御。キャッシュキーや失敗時挙動を変えると全カタログ読込の整合性・初回表示性能に影響する。 |
| **高** | `src/lib/scheduleHelpers.ts` & `src/types/schedule.ts` | **13 / 12ファイル** | JST 日時変換・カテゴリ定義・ガチャ/イベント集計の基盤。ホーム・イベント・分析・AP計算機・誕生日・MomoTalk まで広範囲に依存。 |
| **高** | `src/lib/wikiImageUrl.ts` | **11ファイル** | WikiTide CDN の MD5 パス解決と R2 高速サムネイル変換。立ち絵・バナー・アイコン・ティア表・スケジュール画像表示に影響。 |
| **高** | `src/types/story.ts` & `src/lib/clientDbCache.ts` | **10 / 4ファイル** | ストーリー DB のデータ契約とシャード取得キャッシュ。スキーマ変更時は `api/stories`・`cloudStore`・`StoryBlocks`・`scripts/lib/storyShards.mjs` を同時更新する必要がある。 |
| **高** | `src/components/SchaleHeader.tsx` & `src/app/layout.tsx` | **全10ページ** | 全ページ共通のナビゲーションとルートプロバイダ（BGM・R2自動修復）。SSR/CSR ハイドレーションや共通スタイル崩れに注意。 |
| **中** | `src/lib/officialImporter.js` | **6ファイル**（API + 5ビルドスクリプト） | サーバー API とオフライン `scripts/build-*.mjs` の両方から参照される変換中枢。Node/Next.js 両環境での互換性維持が必要。 |
| **中** | `src/lib/cloudStore.ts` & `src/lib/githubAuth.ts` | **5 / 4ファイル**（API群） | 認証・パスコード検証・Supabase Storage 入出力。誤変更は認証バイパスやクラウドデータ破損リスクにつながる。 |
| **中** | `src/lib/tierListHelpers.ts` | **3ファイル**（ティア表・分析・ギャラリー） | 未実装 NPC 除外ルール（`isArchivedUnreleasedNpc`：ロネ・ペイ・ナオ）を3画面で共有。ルール変更時は3画面の整合性を確認すること。 |
| **中** | `next.config.mjs` | **デプロイ・配信全体** | Vercel での `/api/stories` 向け `outputFileTracingIncludes` を外すと本番でストーリーシャード読込が失敗する。 |
