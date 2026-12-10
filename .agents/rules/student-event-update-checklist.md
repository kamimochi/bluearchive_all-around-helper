# 新規生徒追加 ＆ イベント・カレンダー更新 チェックリスト

本プロジェクト（`ba-story-reader`）で**新規生徒の実装**または**新イベント・復刻・開催予告の発表**が行われた際は、以下の項目を漏れなく一連で実施すること。

## 1. 新規生徒が実装されたとき
1. **生徒DB更新（プロフィール・スキル・ステータス・ボイス・公式資料）**:
   - `data/students.csv` に生徒行（名前, ID, 部活）を追加し、`src/lib/charProfileStatusMessages.json` へステータスメッセージを追加（必要なら `src/lib/studentRubyMap.json` も更新）。
   - `scripts/build-students-catalog.mjs`, `scripts/build-students-index.mjs`, `scripts/build-bond-gift-catalog.mjs` を実行して `studentsCatalog.json`, `studentsIndex.json`, `studentsMiniCatalog.json`, `bondGiftCatalog.json` を更新。
   - `https://schaledb.com/data/jp/voice.min.json` および `https://r2.schaledb.com/voice/<clip>`、コレクション/アイコン/武器画像を R2 へ同期し、`src/app/students/page.tsx` の `fetchVoicesCatalog()` クエリバージョン（`?v=N`）をバンプする。
   - `scripts/build-student-media-catalog.mjs` + `scripts/migrate-media-and-gallery-r2.mjs` を実行し、`src/components/students/StudentOfficialMediaTab.tsx` の `STUDENT_MEDIA_CATALOG_URL` クエリバージョンを更新する。
2. **表情差分の抽出・R2配置・ラベル更新**:
   - Wiki API（`https://bluearchive.wiki/w/api.php`）等から全表情立ち絵 PNG（例: `00..N`, `99`）を取得し、R2 `wiki/...` およびサムネイル `thumbs/w160/...`, `thumbs/w360/...` へアップロード。
   - `tools_work/jp_tables/wiki_sprites.json` に立ち絵定義を反映し、`scripts/build-expression-labels.mjs` で `src/lib/studentExpressionLabels.json` を再生成。
3. **3D SD モデルの抽出・GLB 変換・R2 配置**:
   - `baad` / ローカルクライアントバンドルから `<DevName>`（例: `CH0327`）の SD バンドルを取得し、`scripts/build-local-sd-glbs.mjs` で GLB 変換 → R2 `sd-models/v3/<DevName>.glb` へ配置し、`src/lib/sdModelCatalog.json`・`src/lib/sdModelR2Overrides.json` へ登録。
4. **メモリアルロビー（Spine）の配置・登録**:
   - `asdfdsa12/BA-Spine-Viewer` / `BA-Spine-Viewer-Asset` から `<DevName>_home.{skel,atlas,png,...}` および `Characters.json` / `Script.json` を取得して R2（`spine-assets/memorial/assets/...`, `spine-viewer/memorial/...`）へ同期。
5. **絆ストーリー・MomoTalk の追加**:
   - `electricgoat/ba-data`（`jp` ブランチ）から `AcademyFavorScheduleExcelTable`, `AcademyMessangerExcelTable`, `ScenarioScriptExcelTable*`, `Localize*` 等を `tools_work/jp_tables/` へ同期し、`scripts/build-stories-from-tables.mjs` で `data/stories-index.json.gz` と 64 シャードを再生成する。

## 2. イベント追加・発表・スケジュール更新時
1. **イベント一覧・ストーリー・PU生徒の更新**:
   - 新規ストーリーイベント／復刻イベントの収録に合わせ `src/lib/storyCatalog.ts`（`EVENT_STORY_CATALOG`）、`src/lib/eventsCatalog.json`、`public/data/eventsEpisodeIndex.json`、`scripts/build-schedule-catalog.mjs` の PU 生徒マッピングを更新する。
2. **今後のカレンダー情報更新**:
   - 公式ニュース API（`https://api-web.bluearchive.jp/api/news/list`）、SchaleDB `config.min.json`、Blue Archive Wiki（`Banner_List`, `Limit_Break_Assault`, `Joint_Firing_Drill`）を反映し、`node scripts/build-schedule-catalog.mjs` でイベント・PUガチャ・総力戦・大決戦・合同火力演習・キャンペーンを最新化する（既定の暫定予告枠は実データ反映後に重複しないよう整理する）。
   - ※ 新規生徒の「登場・関連イベント」を生徒DBへ自動紐付けするため、`build-schedule-catalog.mjs` 実行後に再度 `build-students-catalog.mjs`（＋ `build-students-index.mjs`）を実行する。

## 3. 公開環境（Supabase・Vercel）への反映確認
1. **Supabase ストーリー同期**: `data/stories.json.gz` を Supabase Storage へ同期し、本番 API のクラウド読み込みと整合させる。
2. **本番デプロイ**: ローカルビルド確認（`npx tsc --noEmit`）後、`npx vercel --prod --yes`（またはユーザーの指示に従い `git push`）で本番反映し、実配信 URL 上の `studentsIndex.json`・`scheduleCatalog.json`・`/api/stories?mode=index` で新規生徒・イベントが返ることを確認する。
