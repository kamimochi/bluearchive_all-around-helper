---
tags:
  - bastory
  - moc
  - index
updated: 2026-12-11
---

# BAstory 知識ベース目次 (Index)

『ブルーアーカイブ』総合 Web ツール（`ba-story-reader` / `c:\Users\mochi\OneDrive\Desktop\BAstory`）の**データ情報源・ページ読み込み軽量化・見やすさ／UX 工夫・開発記録**をまとめた Obsidian 知識ベースです。

---

## ノート一覧
- [[01_Data_Sources_and_Sync]] — 外部情報源（SchaleDB / Blue Archive Wiki API / 公式 Web API / Spine・3D）、Cloudflare R2 ミラーリング、キャッシュバスト規則、データ更新スクリプト一覧
- [[02_Performance_and_UX_Architecture]] — ページ軽量化（インデックス先行・64シャード分割・`next/dynamic`・遅延 `import()`・IndexedDB 署名キャッシュ）と見やすさ・操作性設計（`createPortal`・地域切替・閲覧設定・`Ctrl/Cmd+K`・Pointer Events D&D・安全ストレージ）
- [[03_System_Architecture_and_Security]] — 2026-12-10 最新ディレクトリ構成、技術スタック、全 API の認証・レート制限・防御仕様、ドメイン規約（未実装NPC隔離・D&D・ダメージ計算式）
- [[04_DevLog]] — 直近の開発マイルストーン、修正の背景・原因、ビルド・検証結果ログ
- [[05_PC_Account_Migration_Guide]] — 別 PC・別 GitHub / Vercel アカウントへのシームレス移行手順（未コミット Git 注意点、`.env.local`・`tools_work/` 移行リスト、ハードコードパス修正、検証手順）
- [[06_Agent_Context_and_Customizations]] — 新 PC の Antigravity セッション用コピペ引き継ぎプロンプト、`.agents/`・グローバル設定一覧、現在地スナップショット、既知のバックログ
- [[07_Automation_Architecture]] — 本格自動化パイプライン設計（毎時 GitHub Actions × Muse `repository_dispatch` × Discord 読み取り/2チャンネル通知 × R2 先行同期 × PR承認制）と Muse プロンプト・Secrets 手順

---

## 技術スタック・配信環境サマリー
- **フロントエンド / サーバー**: Next.js 15 (`App Router`), React 19, TypeScript (`strict: true`), Tailwind CSS 3 (`darkMode: "class"`), `lucide-react` (`optimizePackageImports`)
- **3D / Spine**: Three.js (`@types/three`), `@esotericsoftware/spine-player@4.2.120`
- **ストレージ / CDN**: Cloudflare R2 (`https://pub-44491666e4a44d81a755ae3f0e64b83f.r2.dev`), Supabase Storage (`src/lib/cloudStore.ts`)
- **デプロイ**: Vercel (`https://ba-story-reader.vercel.app`)

---

## 運用・開発上の重要ガードレール
- **`tools_work/`**: 中間バンドル・キャッシュ領域のため **絶対に Git にコミットしない**（`.gitignore` 対象）。OneDrive 配下で大量ファイルを含むため再帰グロブも避ける。
- **未実装 NPC（ロネ / ペイ / ナオ）の隔離ルール**: `src/lib/tierListHelpers.ts` の `isArchivedUnreleasedNpc` により、ギャラリーの「未実装生徒・衣装」タブ最下部以外（ティア表・データ分析等）には表示しない。
- **シェル環境**: Windows PowerShell 5.1 では `&&` を使わず `;` と `$LASTEXITCODE` を確認する。ビルド確認は `npx tsc --noEmit` → `npm run build` の順で実施する。
- **キャッシュバスト**: `public/data/*.json` は `next.config.mjs` で `stale-while-revalidate=86400` 配信されるため、スキーマ追加時はクライアント側 URL クエリ（例: `?v=3`）を更新する。
