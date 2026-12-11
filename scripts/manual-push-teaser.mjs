import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();

function printHelp() {
  console.log(`BAstory 生放送・緊急手動 Push CLI (npm run push:teaser)

使い方:
  npm run push:teaser -- [入力オプション] [実行オプション]

入力オプション (いずれか1つ以上を指定):
  --discord             Discord 通知チャンネルの未処理メッセージを即時回収
  --file=<path>         JSON ファイルまたは Muse/Discord のコードブロック付きテキストを指定
  --stdin               標準入力 (stdin) から JSON またはコードブロック付きテキストを読み込み

実行オプション:
  --with-media          公式資料カタログ (4コマ/バナー/ファンキット) の再取得も実行
  --with-r2             新規画像を Cloudflare R2 へ先行アップロード
  --message="<text>"    Git コミットメッセージを任意指定
  --no-push             コミットまで行い、git push は実行しない
  --dry-run             ingest-teasers の検証のみ行い、ファイルや Git を変更しない
  --help, -h            このヘルプを表示

実行例:
  # Discord チャンネルに流れた Muse 投稿をまとめて回収して即 Push
  npm run push:teaser -- --discord

  # 手元のメモファイル (日本語＋\`\`\`json ...\`\`\` 可) を反映して即 Push
  npm run push:teaser -- --file=teaser.txt

  # クリップボードやパイプ経由で 1件だけ検証 (dry-run)
  Get-Clipboard | npm run push:teaser -- --stdin --dry-run
`);
}

function parseArgs(argv) {
  const opts = {
    help: false,
    discord: false,
    file: "",
    stdin: false,
    withMedia: false,
    withR2: false,
    message: "",
    noPush: false,
    dryRun: false,
  };
  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--discord") opts.discord = true;
    else if (arg.startsWith("--file=")) opts.file = arg.slice("--file=".length).trim();
    else if (arg === "--stdin") opts.stdin = true;
    else if (arg === "--with-media") opts.withMedia = true;
    else if (arg === "--with-r2") opts.withR2 = true;
    else if (arg.startsWith("--message=")) opts.message = arg.slice("--message=".length).trim();
    else if (arg === "--no-push") opts.noPush = true;
    else if (arg === "--dry-run") opts.dryRun = true;
    else {
      console.error(`[manual-push-teaser] Unknown argument: ${arg}`);
      opts.help = true;
      opts.invalidArg = true;
    }
  }
  return opts;
}

function runNodeScript(scriptRel, args = [], extraEnv = {}) {
  execFileSync(process.execPath, [path.join(ROOT, scriptRel), ...args], {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, ...extraEnv },
  });
}

function runGit(args) {
  return execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function buildAutoCommitMessage(summary) {
  const touched = [
    ...(summary?.addedItems || []),
    ...(summary?.updatedItems || []),
    ...(summary?.addedMedia || []),
    ...(summary?.updatedMedia || []),
  ];
  if (touched.length === 0) {
    return "chore(live): カタログ手動同期";
  }
  const firstTitle = String(touched[0].title || "").slice(0, 40);
  const suffix = touched.length > 1 ? ` ほか` : "";
  return `chore(live): ティザー手動反映 (+${touched.length}件: ${firstTitle}${suffix})`;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    process.exit(opts.invalidArg ? 1 : 0);
  }

  if (!opts.discord && !opts.file && !opts.stdin) {
    console.error("[manual-push-teaser] エラー: --discord / --file=<path> / --stdin のいずれかを指定してください。\n");
    printHelp();
    process.exit(1);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ba-manual-teaser-"));
  const summaryPath = path.join(tmpDir, "summary.json");
  let payloadFilePath = opts.file ? path.resolve(ROOT, opts.file) : "";

  try {
    if (opts.stdin) {
      const stdinText = fs.readFileSync(0, "utf8");
      if (!stdinText.trim()) {
        throw new Error("標準入力 (--stdin) が空です。");
      }
      payloadFilePath = path.join(tmpDir, "stdin-payload.txt");
      fs.writeFileSync(payloadFilePath, stdinText, "utf8");
    }

    const ingestArgs = [`--summary-out=${summaryPath}`];
    if (payloadFilePath) ingestArgs.push(`--payload-file=${payloadFilePath}`);
    if (opts.dryRun) ingestArgs.push("--dry-run");

    const ingestEnv = opts.discord
      ? {}
      : { DISCORD_BOT_TOKEN: "", DISCORD_SOURCE_CHANNEL_ID: "" };

    runNodeScript("scripts/ingest-teasers.mjs", ingestArgs, ingestEnv);

    const summary = fs.existsSync(summaryPath)
      ? JSON.parse(fs.readFileSync(summaryPath, "utf8"))
      : null;

    if (opts.discord && summary && !summary.discordChecked) {
      console.warn(
        "[manual-push-teaser] 警告: --discord が指定されましたが DISCORD_BOT_TOKEN / DISCORD_SOURCE_CHANNEL_ID が未設定のため Discord 読み取りはスキップされました。"
      );
    }

    if (opts.dryRun) {
      console.log("[manual-push-teaser] --dry-run のためファイル更新・Git コミットをスキップして終了します。");
      return;
    }

    runNodeScript("scripts/build-schedule-catalog.mjs");

    const needMediaUpdate = opts.withMedia || Boolean(summary?.mediaChanged);
    if (needMediaUpdate) {
      runNodeScript("scripts/build-student-media-catalog.mjs");
    }

    if (opts.withR2 || Boolean(summary?.mediaChanged)) {
      runNodeScript("scripts/sync-new-media-r2.mjs");
    }

    const targetFiles = [
      "public/data/upcomingTeasers.json",
      "public/data/upcomingMedia.json",
      "public/data/scheduleCatalog.json",
      "src/lib/eventsCatalog.json",
      ...(needMediaUpdate ? ["public/data/studentMediaCatalog.json"] : []),
    ];

    const statusOut = runGit(["status", "--porcelain", "--", ...targetFiles]).trim();
    if (!statusOut) {
      console.log("[manual-push-teaser] 対象カタログに差分がないためコミット・Push せずに終了します。");
      return;
    }

    const commitMsg = opts.message || buildAutoCommitMessage(summary);
    runGit(["add", "--", ...targetFiles]);
    runGit(["commit", "-m", commitMsg]);
    console.log(`[manual-push-teaser] Committed: ${commitMsg}`);

    if (opts.noPush) {
      console.log("[manual-push-teaser] --no-push 指定のため git push はスキップしました。");
      return;
    }

    execFileSync("git", ["push", "origin", "main"], {
      cwd: ROOT,
      stdio: "inherit",
    });
    console.log("[manual-push-teaser] Pushed to origin/main.");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

try {
  main();
} catch (err) {
  console.error("[manual-push-teaser] Error:", err.message || err);
  process.exit(1);
}
