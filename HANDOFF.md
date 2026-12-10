# 作業引き継ぎ書（HANDOFF.md）

作成日時: 2026-11-28  
リポジトリ: `c:\Users\mochi\OneDrive\Desktop\BAstory` (`origin/main` 最新コミット: `b30bf2d`)  
デプロイ先: Vercel (`https://ba-story-reader.vercel.app`) / Cloudflare R2 (`https://pub-44491666e4a44d81a755ae3f0e64b83f.r2.dev`)

---

## 1. プロジェクトの目的と現在のゴール
- **全体の目的**: 『ブルーアーカイブ』の総合Webツール（ストーリーリーダー、MomoTalk・MomoTalk制作、生徒DB・ボイス、3Dビューア、スケジュール・ガチャ履歴・復刻トラッカー、データ分析・確率予測、各種計算機・開発ラボ）の開発・運用。
- **直近で達成した内容**:
  - 実験室（`/lab?tab=tier`）向け「ブルアカ ティア表メーカー」の新規実装およびUI・ドラッグ＆ドロップ改善、ガチャ履歴への「初回PUのみ」フィルター追加、カフェモーションのフェーズ1（内蔵パーツ・`FX_MESH` 表示切替）、v1.75.479435 ストーリー／絆／MomoTalk／ボイスの取り込み。
- **今後の主なゴール（ユーザーより予告・保留中のタスク）**:
  1. **ダメージ計算機の大幅改修**（別タスクを先に進めるため一時保留中）
  2. **カフェモーションのフェーズ2（パーティクルFX追従表示）**（必要な場合、代表モーション1〜2件の依存FXバンドルを BA-AD 経由で取得・解析し、Three.js 側でボーン追従パーティクル再生エンジンを試作 → `InstantiateFx` / `AniEvt_InstantiateFx` 29クリップ等へ展開）

---

## 2. 完了済みの作業と変更ファイル

### A. ティア表メーカー実装・UI改修（`f9dc627` / `727fcd1` / `cad823e` / `b30bf2d`）
- **`src/lib/tierListHelpers.ts`**:
  - `SCHOOL_ORDER`（公式学園順）と `SCHOOL_CLUB_ORDER`（学園配下の部活順）によるソート・グループ化、`normalizeNpcSchool`、`fetchTierCatalogItems`（`/data/studentsCatalog.json` + `/data/galleryCharacters.json` 読込、未実装衣装 `unimpl_outfit` に元生徒の部活を継承）、`matchesTierScope`（6種類の対象絞り込み、デフォルト `impl_all`）。
  - 暖色→寒色グラデーション生成 `buildWarmToCoolGradient`・`interpolateHexGradient`、`pickNextCoolColor`、`isLightHexColor`。
  - Canvas PNG書き出し `exportTierListToPng`（CORS対策として `/api/r2-mirror` フォールバック付き）。
  - 本編未登場NPC除外ヘルパー `isArchivedUnreleasedNpc`（`ARCHIVED_UNRELEASED_NPC_NAMES`: ロネ・ペイ・ナオ、`ARCHIVED_UNRELEASED_NPC_PREFIXES`: `Rone`, `Pei`, `Nao`, `FX_TEX_Nao_Original_Card`）。
- **`src/components/lab/TierListMakerView.tsx`**:
  - Pointer Events ベースのゼロチラつきドラッグ＆ドロップエンジン（`computeDropIndex` によるビジュアル行ごとの座標計算＋ゴースト枠±6pxヒステリシスロック、単一フラット配列描画、カーソル追従フローティングカード、`pointerup` 同期確定）。
  - モバイル対応の折りたたみボトムシート、タップ時下部クイック配置バー（`S〜E`・`←/→` 順変更・`戻す`）、連続投入モード、`1人ずつ仕分け`（スピード仕分けモーダル）、名前表示デフォルト OFF、NPCタグ削除、`▲/⚙/▼` の左ラベル、表最下部の「自動グラデーション」＆設定ポップオーバー内「上下の色からグラデーション補間」、Undo（最大30手）、`localStorage` (`ba_tier_list_v1`) 自動保存、JSON保存/読込、PNG保存。
- **`src/app/lab/page.tsx` / `src/components/lab/LabSubNav.tsx`**:
  - `/lab?tab=tier` ルーティング、動的インポート、`NEW` バッジなしのハブカードとサブナビ統合。
- **`src/app/analytics/page.tsx` / `src/app/gallery/page.tsx`**:
  - `analytics/page.tsx`: `unimplementedGroups` で `isArchivedUnreleasedNpc` を除外。
  - `gallery/page.tsx`: `filteredSprites` で `FX_TEX_Nao_Original_Card` を除外し、`isArchivedUnreleasedNpc`（ロネ・ペイ・ナオ）をソート順に関わらず常に `characters` タブ最下部の「記録用（現在未実装データ）」セクションへ配置。

### B. ガチャ履歴・復刻トラッカー（`5a908a0`）
- **`src/components/schedule/GachaHistoryView.tsx`**:
  - バナー履歴に `初回PUのみ` (`!g.isRerun`)、生徒別・復刻経過日数に `初回PUのみ（未復刻）` (`st.totalPickups === 1`) を追加。

### C. カフェモーション・フェーズ1：内蔵パーツ＆`FX_MESH` 表示切替（`5a908a0`）
- **`scripts/build-cafe-interactions.mjs`**:
  - `.anim` から `m_IsActive`（`parseBoolTracksFromFloatCurves`: 16トラック）と `AniEvt_EnableChildRenderer` / `AniEvt_DisableChildRenderer`（`parseChildRendererBoolTracks`: 95トラック、ボーン誤爆0件）を `BooleanKeyframeTrack` として抽出。
  - R2 内蔵GLB生徒にも `.visible` のみの軽量オーバーレイを同梱し、`cafe-interactions/v2/{furnId}.json`（200家具・221生徒）を R2 へアップロード＆ `public/data/cafeInteractionsCatalog.json` を更新。
- **`src/lib/cafeInteractionClient.ts` / `src/lib/sdModelHelpers.ts` / `src/components/SdModelViewer.tsx`**:
  - `deserializeAnimationClip` での `bool` トラック復元、`mergeVisibilityTracksIntoClip`、`resetClipVisibilityTracks`、家具の `FX_MESH` 保持＆アニメーション連動表示、`attachDetachedHaloToHead` で `.visible` トラックによるヘイロー頭部追従解除を防止。

### D. それ以前の本セッション完了分（`b5fbc97` / `b6e5ca4` / `e2ecfeb`）
- モバイル版 MomoTalk / MomoTalk制作 UI 改善、スケジュール軽量化、マナミ・ウララのワイルドハント背景ポートレート R2 反映（`b5fbc97`）。
- 生徒一覧カードの縦横比調整とシュン（水着・幼女）`10144` の顔位置調整（`b6e5ca4`）。
- `v1.75.479435` データ一括取り込み（イベント `865`/`10059`、マナミ・ウララの絆ストーリー・MomoTalk・ボイス200件、ストーリーシャード再構築、`e2ecfeb`）。

---

## 3. 未完了のタスクと直近の課題
- **直近のコミット済み変更に未完了バグ・ビルドエラーはなし**（直前コミット `b30bf2d` で `npx tsc --noEmit` および `npm run build` 21ページ成功・push 済み。ただし本引き継ぎファイル `HANDOFF.md` 自体は未コミット）。
- **最新のユーザー動作確認待ち**:
  - コミット `b30bf2d`（Pointer Events ドラッグ＆ドロップ刷新）の本番/ローカル実機での操作感確認。
- **保留中・次回以降のタスク**:
  1. **ダメージ計算機の大幅改修**（ユーザーから前もって予告済み。具体的な要件ヒアリングから開始）。
  2. **カフェモーション・フェーズ2（外部パーティクルFXの追従表示）**:
     - `tools_work/cafe_char_anims` 内の **29 クリップ（計 38 イベント）** に `InstantiateFx` / `AniEvt_InstantiateFx` があり、外部 FX プレハブ（`ParticleSystem`・テクスチャ等）を参照している。
     - 実装する場合は BA-AD 等で依存 FX バンドルを追加取得し、代表1〜2モーションから Three.js 用パーティクル／ボーン追従エンジンを試作する方針で合意済み（まだ着手していない）。

---

## 4. 重要な仕様・制約・設計上の決定事項
- **シェル環境（Windows PowerShell 5.1）**:
  - `&&` は使用不可。`cmd1; if ($LASTEXITCODE -eq 0) { cmd2 }` を使用する。
  - ダブルクォート `python -c "..."` 内に `\"` を含めないこと（構文エラーになる）。
- **`tools_work/` の扱い**:
  - 抽出済みバンドル・中間JSON・キャッシュ等が入っており、**絶対に Git にコミットしない**。また OneDrive 配下でファイル数が多いため `glob(..., recursive=True)` は使わないこと。
- **「ロネ」「ペイ」「ナオ」の扱い（ユーザー指定ルール）**:
  - 未実装キャラとして扱い、**ギャラリーの「未実装生徒・衣装」タブ一番下の記録用セクション以外ではどこにも表示しない**（ティア表メーカー・データ分析等で除外維持）。
- **ティア表メーカーのUIルール（ユーザー指定）**:
  - 左ラベル上にゴミ箱ボタン（誤タップ削除）は置かない（`▲ / ⚙ / ▼` のみ、削除は `⚙` 設定ポップオーバー内）。
  - 名前表示はデフォルト OFF、NPCバッジなし、人数カウントや冗長な説明文を省いたシンプル設計。
  - 性能絞り込みは入れず、並び順は **学園順 → 部活順 → キャラ名順**。
- **ドラッグ＆ドロップ設計上の注意**:
  - HTML5 `draggable` は同一行リオーダー時に元のDOM要素を外すとブラウザがドラッグを中断するため使用禁止。現在の Pointer Events 方式（`pointermove` / `pointerup` + 単一フラット配列描画 + ゴースト内ロック判定）を維持すること。
- **パフォーマンス・機能面の既存制約**:
  - 検索入力への安易な `useDeferredValue` 追加は体感レスポンス低下を避けるため保留（既存ページでも慎重に扱う）。
  - Supabase Storage へのローカル `stories.json.gz` アップロードはローカル `fetch` エラーが出る場合があるが、本番 Vercel はバンドル済み `data/stories-index.json.gz` と `data/episode-shards/` を配信するため非ブロッキング。

---

## 5. 新セッションの最初のアクション
1. **作業ツリー状態と最新コミット確認**:
   - `git status --short` および `git log -n 5 --oneline` を確認する（`HANDOFF.md` が作業ツリーにある状態を確認し、不要になったら削除または整理する）。
2. **ユーザーへ次のタスクを確認**:
   - コミット `b30bf2d` のティア表メーカー（Pointer Events ドラッグ＆ドロップ・UI・部活順ソート等）の動作確認結果を伺う。
   - 次に取り組むテーマが **「ダメージ計算機の大幅改修」** か **「カフェモーション・フェーズ2（外部パーティクルFX対応）」** かを確認する。
3. **次のテーマに応じた事前読み込み対象ファイル**:
   - **ティア表メーカーの追加調整がある場合**: `src/components/lab/TierListMakerView.tsx`, `src/lib/tierListHelpers.ts`
   - **ダメージ計算機の大幅改修を始める場合**: `src/app/tools/page.tsx` および配下のダメージ計算機関連コンポーネント（`src/components/tools/` や `src/lib/` 内の計算ロジック）を最初に検索・読み込みする。
   - **カフェモーション・フェーズ2を始める場合**: `scripts/build-cafe-interactions.mjs`, `src/components/SdModelViewer.tsx`, `src/lib/cafeInteractionClient.ts` を確認し、BA-AD (`C:\Users\mochi\Downloads\baastun\baad-windows-x86_64`) と `tools_work/cafe_char_bundles/` の依存FXバンドル参照を調査する。
