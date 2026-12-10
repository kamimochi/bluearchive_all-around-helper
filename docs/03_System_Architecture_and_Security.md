---
tags:
  - bastory
  - architecture
  - security
  - api
updated: 2026-12-10
---

# システム全体構成・セキュリティ・ドメイン規約 (Architecture & Security)

[[00_Index]] | 関連: [[01_Data_Sources_and_Sync]] / [[02_Performance_and_UX_Architecture]] / [[05_PC_Account_Migration_Guide]]

> [!NOTE]
> Phase 1〜4（2026-12-08〜2026-12-10）完了時点の最新構成です。旧 `ARCHITECTURE.md`（分割前）から更新された `src/components/{students,analytics,gallery}/`・新規ユーティリティ・セキュリティ仕様を反映しています。

---

## 1. ディレクトリ構成（2026-12-10 現在）

```text
BAstory/
├── .agents/                          # ワークスペース固有ルール・スキル（Git 管理対象に含める）
│   ├── rules/student-event-update-checklist.md
│   └── skills/ba-story-data-and-perf/SKILL.md
├── docs/                             # Obsidian 知識ベース（00〜06）
├── data/                             # ストーリー原典データ（.gitignore 対象、.vercelignore は圧縮版/シャードのみ許可）
│   ├── students.csv
│   ├── stories.json / stories.json.gz
│   ├── stories-index.json.gz         # /api/stories インデックス（Vercel デプロイ同梱）
│   └── episode-shards/shard-*.json.gz# 64 シャード（Vercel デプロイ同梱）
├── public/data/                      # 静的カタログ JSON（16 ファイル、ビルド時に自動バージョン付与）
├── scripts/                          # Node.js (.mjs) データ生成・R2 同期・GLB 変換スクリプト
├── tools_work/                       # 中間作業・展開物・同期用一時スクリプト（.gitignore / .vercelignore 対象）
└── src/
    ├── app/
    │   ├── page.tsx                  # ロビー / イベント進捗 / 誕生日 / バックアップモーダル
    │   ├── story/page.tsx            # ストーリー検索・閲覧（ライト/ダーク/セピア・既読管理）
    │   ├── students/page.tsx         # 生徒図鑑（タブ/モーダル分割＋dynamic ロード）
    │   ├── gallery/page.tsx          # 立ち絵・スチル・背景・モブ図鑑
    │   ├── momotalk/page.tsx         # MomoTalk 再現・制作スタジオ
    │   ├── events/page.tsx           # 開催スケジュール・ガチャ履歴・カスタム予定
    │   ├── analytics/page.tsx        # バランス分析・環境分析・コスト/予測タブ
    │   ├── lab/page.tsx              # 総力戦ボス図鑑・アイテム/家具・Tier表ビルダー
    │   ├── sd-viewer/page.tsx        # 3D SD モデル＆カフェ家具インタラクションビューア
    │   ├── tools/page.tsx            # AP貯蓄・絆ランク・ダメージ計算機
    │   ├── error.tsx / not-found.tsx # ErrorBoundary / 404（シャーレ風UI）
    │   └── api/                      # Next.js Route Handlers（9ルート）
    ├── components/
    │   ├── SchaleHeader.tsx          # 共通ナビ・Ctrl/Cmd+K・Bgm/FruLink/Backup トリガー
    │   ├── GlobalCommandPalette.tsx  # Ctrl+K / Cmd+K 横断検索モーダル
    │   ├── LocalDataBackupModal.tsx  # JSON エクスポート / インポートUI
    │   ├── GlobalBgmJukeboxProvider.tsx / BgmJukeboxModal.tsx / FruLinkModal.tsx
    │   ├── R2AutoMirrorHeal.tsx      # <img> エラー時の /api/r2-mirror 自動修復リスナー
    │   ├── Asset3dViewer.tsx / SdModelViewer.tsx / SdDioramaViewer.tsx
    │   ├── SpineMemorialPlayer.tsx / StoryBlocks.tsx / MomoTalkView.tsx
    │   ├── home/                     # CurrentEventsDashboard.tsx
    │   ├── students/                 # StudentFilterModal / StudentProfileTab / StudentVoiceTab / StudentOfficialMediaTab / StudentStatSimulator / StudentTheaterModal / types
    │   ├── analytics/                # AnalyticsCombatTab / AnalyticsCostumesTab / AnalyticsPredictionTab / AnalyticsDrilldownModal / shared
    │   ├── gallery/                  # GalleryFilterBar / GalleryAppearancesPanel / GalleryTheaterModal / types
    │   ├── lab/                      # LabSubNav / BossEncyclopediaView / ItemsFurnitureView / TierListMakerView
    │   ├── momotalk/                 # MomoCastPickerModal / MomoPreviewPane
    │   ├── schedule/                 # ScheduleCalendarView / ScheduleMonthlyView / GachaHistoryView / CustomScheduleManager / ScheduleCoverImage
    │   └── tools/                    # ApStockpileCalculator / BondCalculator / DamageCalculator / damage/*
    └── lib/                          # ロジック・キャッシュ・認証・計算エンジン
```

---

## 2. 主要技術スタック

| レイヤー | 採用技術 | 用途 |
| :--- | :--- | :--- |
| フレームワーク | Next.js `^15.1.0` (`15.5.28`) App Router / React `^19.0.0` | SSR/CSR・Route Handlers |
| スタイリング | Tailwind CSS (`darkMode: "class"`) + `lucide-react` | シャーレ風 UI・ライト/ダーク/セピア切替 |
| 3D / アニメーション | `three` `^0.187.0` / Spine Runtime `4.2` (`unpkg` 固定) | SD モデル・カフェ家具・メモリアルロビー |
| クラウドストレージ / DB | `@supabase/supabase-js` `^2.118.0` / `@aws-sdk/client-s3` | `stories.json.gz` 永続化・Cloudflare R2 S3互換アップロード |
| 画像 / データ配信 | Cloudflare R2 (`NEXT_PUBLIC_R2_PUBLIC_URL`) + `vercel` | 画像・音声・3D GLB・Spine・大容量JSON配信 |

---

## 3. API エンドポイントと認証・セキュリティ仕様

| Route | メソッド | 認証・レート制限・防御仕様 |
| :--- | :--- | :--- |
| `/api/stories` | `GET` | **意図的に公開**（認証不要）。IPあたり読み取りレート制限あり。`data/stories-index.json.gz` と 64 シャードを優先参照しつつ、クラウド更新後は `cachedFullDb` / 更新タイムスタンプで鮮度を保証 |
| `/api/stories` | `POST` | `verifyRequestPasscode`（`x-passcode` または GitHub セッション）＋認証失敗レート制限（10分間10回失敗で10分ブロック、`429 Retry-After`） |
| `/api/cloud-sync` | `GET` / `POST` | `verifyRequestPasscode` ＋認証失敗レート制限 |
| `/api/upload` | `POST` | `verifyRequestPasscode` ＋認証失敗レート制限。パストラバーサル除去、MIME/拡張子ホワイトリスト（`svg`/`html` 等拒否）、サイズ上限 20MB、`VERCEL` 環境下ガード |
| `/api/official-import` | `POST` | `verifyRequestPasscode` ＋認証失敗レート制限 |
| `/api/auth/session` | `GET` | GitHub OAuth セッション確認。`x-passcode` 指定時のみ `checkAuthBlock` / `recordAuthFailure` / `clearAuthFailures` を適用 |
| `/api/auth/github/login`・`callback` | `GET` | `BA_ALLOWED_GITHUB_USERS`（未設定時デフォルト `["kamimochi", "98996577"]`）を許可。`returnTo` サニタイズでオープンリダイレクト防止（`/` 始まり・`//`/`\` 禁止・同一オリジン検証、不正時は `/story`） |
| `/api/r2-mirror` | `GET` | `thumbs/w{160,220,360}/...` の幅ホワイトリスト制限（範囲外 `400`）、IP単位レート制限（1分60回）、サイズ上限 20MB（超過 `413`）、R2 書き込み失敗時は長期キャッシュしない |

### セキュリティ不変条件（変更禁止事項）
- `src/lib/githubAuth.ts` (`getSessionSecret`): 環境変数 `BA_AUTH_SECRET` → `SUPABASE_SERVICE_ROLE_KEY` → `GITHUB_CLIENT_SECRET` の優先順で取得し、**ハードコードフォールバック文字列は置かない**。すべて未設定時は署名検証を `null`（無効）扱いとし、トークン発行のみエラーにする。
- `src/lib/cloudStore.ts` (`verifyRequestPasscode`): `crypto.timingSafeEqual`（長さ不一致チェック付き）で比較し、`writeCloudMeta` 後は `cachedExpectedPasscode` を `null` リセットする。
- `src/lib/localDataBackup.ts`: `ba_story_passcode` 等の認証キーは**絶対にエクスポート対象に含めない**。

---

## 4. 高影響・要注意モジュールとドメイン規約

| モジュール | 注意点・ドメインルール |
| :--- | :--- |
| `src/app/layout.tsx` / `src/lib/safeStorage.ts` | SSR/ハイドレーションエラー防止のため直接 `localStorage` を参照せず `safeStorage.ts` を使用。`ba_theme`（`light` / `dark` / `sepia`）対応スクリプトあり |
| `src/lib/damageCalc.ts` | バフ計算式はゲーム内仕様 `(基礎値 + 固定値バフ合計 - 固定値デバフ合計) × (100% + 割合バフ合計 - 割合デバフ合計)` で攻撃力・会心値を統一 |
| `src/lib/tierListHelpers.ts` / `TierListMakerView.tsx` | Tier 表ビルダーのカード D&D は**ネイティブ Pointer Events（浮遊ゴースト＋`translate3d`）**を採用。HTML5 Drag API に戻さないこと。各カードにはキャラ固有識別バッジ＋詳細モーダル（スキル・絆ステータス・贈り物・専用武器・コスト分析）が必要 |
| `scripts/lib/studentsIndexBuilder.mjs` / `students/page.tsx` | **未実装NPC隔離ルール**: ロネ（19015）・ペイ（19016）・ナオ（19017）など未プレイアブル NPC はデフォルト生徒一覧に表示しない（`isSpecial` または `playable` 相当の隔離条件を維持） |
| `src/lib/clientDataCache.ts` / `next.config.mjs` | `/data/*.json` は `withDataVersion()` によりビルド単位 `NEXT_PUBLIC_DATA_VERSION` が自動付与される（詳細は [[01_Data_Sources_and_Sync]]） |
| `src/lib/clientDbCache.ts` | ストーリー本文 LRU (`ba_story_ep_lru_v10`) と IndexedDB 接続シングルトン管理。差分判定に `updatedAt` 最大値・話数を利用 |
| `src/components/SpineMemorialPlayer.tsx` | Spine 4.2 固定バージョン参照。`onerror` 時は失敗した `<script>` 要素を DOM 削除してから Promise をリセットする（再試行時の永久ハング防止） |

---

## 5. 関連ドキュメント
- データソース・R2・キャッシュバスト手順 → [[01_Data_Sources_and_Sync]]
- パフォーマンス最適化・UI 設計パターン → [[02_Performance_and_UX_Architecture]]
- 別 PC・別アカウントへの移行手順 → [[05_PC_Account_Migration_Guide]]
- AI エージェント継続プロンプト・未完バックログ → [[06_Agent_Context_and_Customizations]]
