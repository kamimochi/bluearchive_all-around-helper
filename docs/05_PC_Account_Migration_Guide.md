---
tags:
  - bastory
  - migration
  - setup
  - environment
updated: 2026-12-10
---

# 別 PC・別アカウント移行ガイド (Migration Guide)

[[00_Index]] | 関連: [[03_System_Architecture_and_Security]] / [[06_Agent_Context_and_Customizations]]

別の PC・別の GitHub / Vercel / AI アカウントへ開発環境を**抜け漏れなくシームレスに移行**するための完全チェックリストです。

> [!NOTE]
> **Git リポジトリ同期済み（`main` ブランチ）**
> Phase 1〜4（セキュリティ修正・バグ修正・機能追加・ページ分割軽量化）、`NEXT_PUBLIC_DATA_VERSION` による `/data/*` 自動キャッシュバスト、シミコ（マジカル）（`10155` / `CH0327`）＆ イベント851復刻 ＆ 12月カレンダー更新、`.agents/` ルール＆スキル、`docs/` Obsidian 知識ベースはすべて **`origin/main` にコミット＆プッシュ済み** です。
>
> 新 PC では `git clone` で最新ソース一式をそのまま取得できるため、あとは下記 **第 2 章の `.gitignore` 対象ファイル（`.env.local`・ストーリー圧縮ファイル・`tools_work/` 等）だけ** を手動移行すれば準備完了です。

---

## 1. 移行方式の選択

| 方式 | 手順概要 | 推奨度 |
| :--- | :--- | :--- |
| **方法A（推奨）：Git Clone ＋ 除外資産のみ手動コピー** | 新PCで `git clone` した後、第2章の `.env.local`・`data/` 圧縮ファイル・`tools_work/`・`baastun/` だけを移行 | ◎ 履歴が綺麗に保たれ容量も最小 |
| **方法B：フォルダごと物理コピー** | `BAstory` フォルダ全体（`.git`・`.env.local`・`data/`・`tools_work/` 込み、ただし `node_modules`・`.next` は容量削減のため除外可）を移行 | ○ オフライン環境や一括コピー向け |

---

## 2. Git 管理外（`.gitignore` 等）で必ず手動移行すべきローカル資産

`.gitignore` により以下は GitHub には上がりません。新PCでもストーリービルドや 3D/画像抽出を続けるには手動コピーが必須です。

### 2-1. 環境変数ファイル（最重要）
- `c:\Users\mochi\OneDrive\Desktop\BAstory\.env.local`（12 キー定義済み）
  - **必須キー一覧**（実際の秘密値は絶対に Obsidian/Git に書かず、`.env.local` 本体かパスワードマネージャー経由で移行すること）:
    - `BA_CLOUD_AUTO_SAVE`
    - `BA_PASSCODE`
    - `NEXT_PUBLIC_R2_PUBLIC_URL`
    - `R2_ACCOUNT_ID`
    - `R2_BUCKET_NAME`
    - `R2_ACCESS_KEY_ID`
    - `R2_SECRET_ACCESS_KEY`
    - `SUPABASE_URL`
    - `SUPABASE_SERVICE_ROLE_KEY`
    - `SUPABASE_STORAGE_BUCKET`
    - `SUPABASE_STORAGE_PATH`
    - `VERCEL_OIDC_TOKEN`（`vercel env pull` でも再取得可能）
  - **GitHub OAuth ログインを使う場合の追加キー（任意・Vercel 本番または `.env.local`）**:
    - `BA_AUTH_SECRET`
    - `GITHUB_CLIENT_ID`
    - `GITHUB_CLIENT_SECRET`
    - `BA_ALLOWED_GITHUB_USERS` — **アカウント変更時は新 GitHub ユーザー名をカンマ区切りで指定**（未設定時コード上の既定許可リストは `["kamimochi", "98996577"]`）

### 2-2. ストーリーバイナリ・シャード（`.gitignore` 対象・`.vercelignore` は一部許可）
- `data/stories.json`（巨大原典 DB）
- `data/stories.json.gz`
- `data/stories-index.json.gz`（Vercel デプロイ必須）
- `data/episode-shards/shard-*.json.gz`（64ファイル・Vercel デプロイ必須）
  - ※ 再生成する場合は `node scripts/build-stories-from-tables.mjs`（要 `tools_work/jp_tables` と `tools_work/ba-data-jp` 等）でも復元可能。

### 2-3. `tools_work/` 内の主要リソース・中間ツール
すべてを再転送するのが重い場合でも、最低限以下を残すと復旧が速いです：
- `tools_work/jp_tables/`・`tools_work/ba-data-jp/`（`electricgoat/ba-data` JP テーブル）
- `tools_work/ExcelDB.db` / `tools_work/Excel.zip` / `tools_work/BundlePackingInfo_dec09.bytes` / `tools_work/MediaCatalog_r98.bytes`
- `tools_work/as_batch_export/`（`AssetStudioModCLI` 実行バイナリ群）
- `tools_work/unitypy_export_scene.py`（3D SD/家具/AnimationClip 抽出スクリプト）
- `tools_work/sd_common_textures/`（共通顔テクスチャ等）
- `tools_work/download_dec09_ch0327.py` / `tools_work/download_r98_bundles.py`（`BundlePackingInfo.bytes` からの直近ダウンロード雛形）
- `tools_work/sync_ch0327_*.mjs` / `tools_work/sync_v175_*.mjs`（同期スクリプト参照用）
- `tools_work/sd_glbs/` / `tools_work/furn_glbs/` / `tools_work/boss_glbs/`（既に R2 にアップロード済みの場合は再生成時のみ必要）

### 2-4. プロジェクト外のローカル依存ツール（C:\Users\mochi 側）
- `C:\Users\mochi\Downloads\baastun\baad-windows-x86_64\`（`baad` 展開済み AssetBundles / `DownloadsDep/AssetBundles`）
- `%LOCALAPPDATA%\baad\catalog\japan\windows\BundlePackingInfo.bytes`（`baad` で最新版を再ダウンロード可能）
- Antigravity グローバル設定（`~/.gemini/config/rules/` と `~/.gemini/config/skills/` — 詳細は [[06_Agent_Context_and_Customizations]]）

---

## 3. 新 PC 環境・ハードコードパス修正箇所

移行先で Windows ユーザー名（現: `mochi`）またはフォルダ配置が変わった場合、以下のハードコードパスを修正してください：

| ファイル | 行番号（2026-12-10時点） | 現状の記述 |
| :--- | :--- | :--- |
| `scripts/build-local-sd-glbs.mjs` | `L46` | `const BAASTUN_ROOT = "C:\\Users\\mochi\\Downloads\\baastun\\baad-windows-x86_64";` |
| `scripts/build-furniture-glbs.mjs` | `L42` | `const DEP_BUNDLES_DIR = "C:\\Users\\mochi\\Downloads\\baastun\\baad-windows-x86_64\\DownloadsDep\\AssetBundles";` |
| `scripts/build-cafe-interactions.mjs` | `L17` | `const DEP_BUNDLES_DIR = "C:\\Users\\mochi\\Downloads\\baastun\\baad-windows-x86_64\\DownloadsDep\\AssetBundles";` |
| `tools_work/download_dec09_ch0327.py`・`download_r98_bundles.py` | 先頭定数 | `BAASTUN_DIR` / `BundlePackingInfo.bytes` 参照パス |

> [!TIP]
> 今後の保守性向上のため、新PCで触るタイミングで `process.env.BAAD_ROOT || "..."` へ環境変数化するとより移植性が上がります。

---

## 4. 新 PC・新アカウントでのソフトウェア＆認証セットアップ手順

### 4-1. 必要なランタイム・CLI（現PCでの動作確認済みバージョン）
1. **Node.js**: `v24.17.0` 相当（LTS/Current）
2. **Python**: `3.14.6` 相当 + `pip install UnityPy`（確認済み `UnityPy 1.25.4`）
3. **Git**・**Vercel CLI**（`npm i -g vercel`、確認済み `68.9.0`）

### 4-2. プロジェクト初期化・アカウント紐付け
```powershell
# 1. リポジトリ取得（または物理コピーしたディレクトリへ移動）
cd C:\path\to\BAstory

# 2. 依存パッケージ導入
npm install

# 3. 別 Vercel アカウント／現プロジェクトへリンク
vercel login
vercel link
# ※ 必要なら本番環境変数を取得（ただし .env.local を手動コピー済みなら上書きに注意）
# vercel env pull .env.local

# 4. 別 GitHub アカウントで管理UIへログインしたい場合
# .env.local と Vercel Environment Variables の BA_ALLOWED_GITHUB_USERS に新アカウント名を追加
```

### 4-3. 別 Cloudflare / Supabase / GitHub アカウントへ**切り離して**運用する場合
現アカウントの R2 / Supabase をそのまま引き継がない場合：
1. 新 Cloudflare アカウントで R2 バケット作成・公開ドメイン設定 → `NEXT_PUBLIC_R2_PUBLIC_URL`, `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` を更新し、R2 内アセットを複製。
2. 新 Supabase プロジェクトで `Storage` バケット作成 → `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`, `SUPABASE_STORAGE_PATH` を更新し、`node scripts/deploy-cloud.mjs` で初期 `stories.json.gz` を同期。
3. 新 Vercel プロジェクトへ `vercel link` し、全環境変数を登録後 `vercel --prod` でデプロイ。

---

## 5. 移行後スモークテスト（検証コマンド）

新PCでのセットアップ完了後、以下がすべてエラー 0 で通れば移行完了です：

```powershell
# 型チェック（0 errors）
npx tsc --noEmit

# 本番ビルド検証
npm run build

# ローカル開発サーバー起動テスト（確認後は必ず停止）
npm run dev
```

本番反映を行う場合：
```powershell
# 本番デプロイ（NEXT_PUBLIC_DATA_VERSION が自動更新され /data/* キャッシュがバストされる）
vercel --prod --yes
```
