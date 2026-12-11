---
tags:
  - bastory
  - agent-context
  - customizations
  - backlog
updated: 2026-12-11
---

# AI エージェント引き継ぎコンテキスト・カスタマイズ・バックログ

[[00_Index]] | 関連: [[03_System_Architecture_and_Security]] / [[05_PC_Account_Migration_Guide]] / [[04_DevLog]] / [[07_Automation_Architecture]]

新しい PC・新しいアカウントで Antigravity（または別のコーディングエージェント）を立ち上げた際、**現在の記憶・ルール・未完タスクを 1 分で復元する**ための引き継ぎノートです。

---

## 1. 新セッション開始時コピペ用プロンプト

新 PC でプロジェクトを開いたら、最初のプロンプトとしてそのまま送信してください：

```text
これは『BAstory（ba-story-reader）』開発の継続セッションです。
まず以下のプロジェクト知識ベースとルール・スキルをすべて読み、現在のアーキテクチャ・データソース・運用規則・移行後の環境状態を把握してください：
1. docs/00_Index.md
2. docs/01_Data_Sources_and_Sync.md
3. docs/02_Performance_and_UX_Architecture.md
4. docs/03_System_Architecture_and_Security.md
5. docs/04_DevLog.md
6. docs/05_PC_Account_Migration_Guide.md
7. docs/06_Agent_Context_and_Customizations.md
8. docs/07_Automation_Architecture.md
9. .agents/rules/student-event-update-checklist.md
10. .agents/skills/ba-story-data-and-perf/SKILL.md

これらを踏まえたうえで、移行先PCでの最初のタスク指示を待ってください。
```

---

## 2. Antigravity カスタマイズ配置（Workspace vs Global）

Antigravity のルール・スキルには「リポジトリ内に同梱されるもの」と「PCのユーザーホームに置くもの」の2種類があります。

### 2-1. プロジェクト同梱（`.agents/` — Git でそのまま移行可能）
- `.agents/rules/student-event-update-checklist.md`
  - 新生徒実装・イベント発表時の定例チェックリスト（DB/スキル/プロフィール/ボイス/公式資料/表情差分/3D SD/メモロビ/絆ストーリー/イベント一覧/カレンダー更新＋`?v=` バストルール）。
- `.agents/skills/ba-story-data-and-perf/SKILL.md`
  - SchaleDB / Blue Archive Wiki API / 公式ニュース API / `electricgoat/ba-data` / `BA-Spine-Viewer` / Cloudflare R2 / Supabase の全データソース仕様とビルド＆同期手順。

### 2-2. グローバル設定（`C:\Users\<USER>\.gemini\config\` — 新PCに再配置推奨）
Git 外のローカルユーザー配下にあるため、必要なら新PCにもコピー／再作成してください：

| 種別 | 現PCパス（`C:\Users\mochi\.gemini\config\...`） | 役割と移行要否 |
| :--- | :--- | :--- |
| ルール | `rules/fastsh.md` | Windows 環境でシェル/検索/git/テスト/web取得を `fastsh` MCP 経由にルーティング（`fastsh` MCP 使用時のみ） |
| ルール | `rules/local-server-ports.md` | テスト起動したローカルサーバー／ポートの `try...finally` + `taskkill /F /T` 終了衛生と空きポート自動フォールバック |
| ルール | `rules/obsidian-memory-and-compaction.md` | 作業終了・`/compact` 前に学習知見や状態を Obsidian `docs/` に永続化し検証するルール（**新PCでも設定推奨**） |
| スキル | `skills/nextjs-perf-and-ui-craft/SKILL.md` | Next.js App Router 分割・`createPortal` モーダル・安全 `localStorage`・Pointer D&D 等の汎用設計パターン |
| スキル | `skills/impeccable/SKILL.md` | UI/UX レビュー・デザイン改善スキル |
| スキル | `skills/sim-web-perf-architecture/SKILL.md` | 高FPS Canvas/SVG シミュレーション用設計スキル（他プロジェクト向け） |

---

## 3. 現在地スナップショット（2026-12-11 時点）

- **本番環境**: `https://ba-story-reader.vercel.app` 稼働中
  - 生徒一覧: **284 名**（最新: `10155` **シミコ（マジカル）** / `CH0327`）
  - ストーリー: **2,593 話**（`/api/stories` 経由・64 シャード＋Supabase `stories.json.gz` `8.64 MB` 同期済み）
  - スケジュール: イベント 851 復刻（12/9〜12/23）・ガチャ 1092〜・合同火力演習 58・大決戦 KAITEN FX Mk.0（12/16〜12/23）・重要外部締切（`ba-6th-fes-lottery-20261213` 締切ピン）反映済み
  - キャッシュ機構: `next.config.mjs` の `NEXT_PUBLIC_DATA_VERSION` による `/data/*` 自動キャッシュバストが有効化済み
- **自動化パイプライン（Step 1 実稼働・検証済み）**:
  - **パターンA（Muse → Discord「日本語まとめ＋JSON」→ GitHub Actions 毎時15分回収）**＋**生放送向け手動 Push CLI（`npm run push:teaser`）**＋**重要 `external` 締切ピン表示（`important: true`）**＋**Muse 公式資料（4コマ/カード/バナー/ファンキット）R2 先行同期 ＆ Wiki 自動差し替え** を実装・検証済み（詳細: [[07_Automation_Architecture]]）。
  - 実稼働コミット `184de99` で Discord 実データ（4コマ第302話 `yonkoma-jp-302`・ふぇす抽選 `ba-6th-fes-lottery-20261213`）の取り込み、R2（`muse-media/yonkoma-jp-302.jpg`, `HTTP 200`, `495,887 bytes`）同期、および毎時巡回時の重複スキップを実証済み。
- **Git 状態**: `main` ブランチ（`origin/main`）に実稼働データ（`184de99`）まで反映済み（ローカル未コミット変更がある場合は `git status` で確認）。

---

## 4. 既知の残課題・将来バックログ

旧 `HANDOFF.md` および直近アップデートから引き継ぐ未着手・将来課題一覧です：

1. **自動化 Step 2（新生徒・ストーリー・ボイス・メモロビのクラウド自動化 ＆ PR Merge 時 Supabase 同期 ＆ 3D SD 残作業通知）**:
   - `electricgoat/ba-data`・SchaleDB・`BA-Spine-Viewer` の差分検知から生徒DB・MomoTalk・絆ストーリー・ボイス・メモロビ生成＋R2先行同期＋PR作成、PR Merge 時の Supabase ストーリー同期、3D SD モデル残作業の Discord 通知を実装予定（設計: [[07_Automation_Architecture]]）。
2. **カフェ家具・キャラクター 3D モーション Phase 2（外部パーティクル FX）**:
   - 一部の家具/インタラクションクリップ（旧検証記録: 29 クリップ / 38 件の `InstantiateFx` イベント）で生成される外部パーティクル FX Prefab（ハート・音符・キラキラ等）が未対応。
   - `AssetStudio` / `UnityPy` での FX テクスチャ＆ビルボード抽出＋Three.js パーティクル再生への拡張が検討課題。
3. **シミコ（マジカル）関連の追従チェック**:
   - 家具インタラクション（例: 「図書委員会のお布団セット」等）の `build-furniture-glbs.mjs` / `build-cafe-interactions.mjs` への追加要否（最新 `baad` バンドル照合）。
   - `BA-Spine-Viewer`（`https://ba-spine-viewer.pages.dev`）側での `CH0327_home` 字幕 `Script.json` 充実状況の確認（初期実装時点で空または更新待ちの場合あり）。
   - **海外（グローバル）4コマ・ピックアップバナー・ファンキット**の地域切替データ拡充（新規公式公開に追従）。
4. **ダメージ計算機 (`src/components/tools/DamageCalculator.tsx`) 今後の拡張候補**:
   - `TS`（タクティカルサポート）・一部生徒固有メカニズム、会心ダメージ・シールド貫通・DoT 等の詳細対応（旧 `HANDOFF.md` 記載の将来項目）。
5. **ローカルスクリプトのパス環境変数化**:
   - `scripts/build-local-sd-glbs.mjs` / `build-furniture-glbs.mjs` / `build-cafe-interactions.mjs` の `C:\Users\mochi\Downloads\baastun\...` 直書きを `process.env.BAAD_ROOT` 等で設定可能にする。
