import fs from "node:fs";

function parseArgs(argv) {
  let dryRun = false;
  for (const arg of argv) {
    if (arg === "--dry-run") dryRun = true;
  }
  return { dryRun };
}

function readJsonSafe(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

async function postWebhook(url, payload, dryRun, label) {
  if (!url) return;
  if (dryRun) {
    console.log(`[notify-discord] [dry-run] Would post to ${label}:`, JSON.stringify(payload, null, 2));
    return;
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.warn(`[notify-discord] ${label} HTTP ${res.status}: ${body.slice(0, 200)}`);
  } else {
    console.log(`[notify-discord] Sent notification to ${label}.`);
  }
}

function detectLocalFollowUpChecklist(teaserSummary, changedFilesList) {
  const notes = [];
  const items = [
    ...(teaserSummary?.addedItems || []),
    ...(teaserSummary?.updatedItems || []),
  ];
  const hasNewStudentSignal =
    items.some(
      (it) =>
        it.category === "gacha" ||
        /新生徒|新規|実装/.test(`${it.title || ""} ${it.subTitle || ""}`)
    ) ||
    (teaserSummary?.newUnparsedPosts || []).some((p) =>
      /新生徒|ピックアップ|PU募集/.test(p.excerpt || "")
    );

  if (hasNewStudentSignal) {
    notes.push(
      "• 新生徒実装の兆候あり: `baad` から 3D SD モデル（`build-local-sd-glbs.mjs`）＆家具モーション抽出をローカル PC で確認してください。",
      "• Step 2 実装前までは `ba-data`（絆ストーリー/MomoTalk）・ボイス・メモロビ同期の実行を確認してください。"
    );
  }
  if (changedFilesList.includes("public/data/studentMediaCatalog.json")) {
    notes.push(
      "• `studentMediaCatalog.json`（4コマ / PUバナー / 公式資料）が更新されました。"
    );
  }
  return notes;
}

async function main() {
  const { dryRun } = parseArgs(process.argv.slice(2));
  const webhookUpdates = (process.env.DISCORD_WEBHOOK_UPDATES || "").trim();
  const webhookLogs = (process.env.DISCORD_WEBHOOK_LOGS || "").trim();

  if (!webhookUpdates && !webhookLogs && !dryRun) {
    console.log("[notify-discord] No Discord webhooks configured; skipping.");
    return;
  }

  const status = (process.env.AUTO_STATUS || "success").trim();
  const changed = process.env.AUTO_CHANGED === "true";
  const prUrl = (process.env.PR_URL || "").trim();
  const runUrl = (process.env.RUN_URL || "").trim();
  const triggerEvent = (process.env.TRIGGER_EVENT || "manual").trim();
  const changedFilesRaw = (process.env.CHANGED_FILES || "").trim();
  const changedFilesList = changedFilesRaw
    ? changedFilesRaw.split(/\s+/).filter(Boolean)
    : [];

  const teaserSummary = readJsonSafe((process.env.SUMMARY_FILE || "").trim());
  const r2Summary = readJsonSafe((process.env.R2_SUMMARY_FILE || "").trim());

  const addedCount = teaserSummary?.addedItems?.length || 0;
  const updatedCount = teaserSummary?.updatedItems?.length || 0;
  const addedMediaCount = teaserSummary?.addedMedia?.length || 0;
  const updatedMediaCount = teaserSummary?.updatedMedia?.length || 0;
  const unparsedPosts = teaserSummary?.newUnparsedPosts || [];
  const r2Uploaded = r2Summary?.uploadedCount || 0;
  const isFailure = status !== "success";

  // 1. Logs channel (every run)
  if (webhookLogs || dryRun) {
    const icon = isFailure ? "❌ エラー終了" : changed ? "🆕 更新検知 / PR作成" : "✅ 変更なし";
    const summaryLine = [
      `**${icon}** (\`${triggerEvent}\`)`,
      `ティザー: +${addedCount} / ~${updatedCount}`,
      `公式資料: +${addedMediaCount} / ~${updatedMediaCount}`,
      `未解析X告知: ${unparsedPosts.length}件`,
      `R2新規同期: ${r2Uploaded}件`,
      prUrl ? `PR: ${prUrl}` : null,
      runUrl ? `Run: ${runUrl}` : null,
    ]
      .filter(Boolean)
      .join(" | ");
    await postWebhook(webhookLogs || "(DISCORD_WEBHOOK_LOGS)", { content: summaryLine }, dryRun, "LOGS");
  }

  // 2. Updates / Approval channel (only when changed, unparsed announcement arrived, or failed)
  const shouldNotifyUpdates = changed || unparsedPosts.length > 0 || isFailure;
  if (shouldNotifyUpdates && (webhookUpdates || dryRun)) {
    const color = isFailure ? 0xef4444 : changed ? 0x0ea5e9 : 0xf59e0b;
    const title = isFailure
      ? "❌ BAstory 自動更新ワークフローでエラーが発生しました"
      : changed
        ? "🆕 BAstory カタログ更新（PR 承認待ち）"
        : "📢 未解析の公式 X / Discord 告知を検知しました";

    const fields = [];
    if (changedFilesList.length > 0) {
      fields.push({
        name: "更新ファイル",
        value: changedFilesList.map((f) => `\`${f}\``).join("\n"),
        inline: false,
      });
    }
    if (addedCount > 0 || updatedCount > 0) {
      const listLines = [
        ...(teaserSummary?.addedItems || []).map((it) => `➕ [${it.category}] ${it.title}`),
        ...(teaserSummary?.updatedItems || []).map((it) => `🔄 [${it.category}] ${it.title}`),
      ];
      fields.push({
        name: "Muse / Discord ティザー反映",
        value: listLines.slice(0, 10).join("\n"),
        inline: false,
      });
    }
    if (addedMediaCount > 0 || updatedMediaCount > 0) {
      const mediaLines = [
        ...(teaserSummary?.addedMedia || []).map((m) => `➕ [${m.kind}] ${m.title}`),
        ...(teaserSummary?.updatedMedia || []).map((m) => `🔄 [${m.kind}] ${m.title}`),
      ];
      fields.push({
        name: "Muse 公式資料先行取り込み (4コマ/カード/バナー/ファンキット)",
        value: mediaLines.slice(0, 10).join("\n"),
        inline: false,
      });
    }
    if (r2Summary && !r2Summary.skipped) {
      fields.push({
        name: "Cloudflare R2 先行同期",
        value: `新規アップロード: **${r2Uploaded}件** / 既存スキップ: ${r2Summary.alreadyPresentCount || 0}件 / 失敗: ${r2Summary.failedCount || 0}件`,
        inline: false,
      });
    }
    if (unparsedPosts.length > 0) {
      const lines = unparsedPosts
        .slice(0, 5)
        .map((p) => `• ${p.url ? `${p.url} — ` : ""}${p.excerpt.slice(0, 120)}`);
      fields.push({
        name: `要確認の公式告知 (${unparsedPosts.length}件)`,
        value: lines.join("\n"),
        inline: false,
      });
    }
    const followUpNotes = detectLocalFollowUpChecklist(teaserSummary, changedFilesList);
    if (followUpNotes.length > 0) {
      fields.push({
        name: "ローカル残作業チェックリスト",
        value: followUpNotes.join("\n"),
        inline: false,
      });
    }

    const descriptionParts = [];
    if (prUrl) {
      descriptionParts.push(
        `🔗 **承認待ち PR**: ${prUrl}`,
        "Vercel Preview を確認して **Merge** すると自動的に本番サイトへ反映されます。"
      );
    } else if (isFailure) {
      descriptionParts.push("GitHub Actions の実行ログを確認してください。");
    }
    if (runUrl) {
      descriptionParts.push(`⚙️ **Actions ログ**: ${runUrl}`);
    }

    const embedPayload = {
      embeds: [
        {
          title,
          description: descriptionParts.join("\n"),
          color,
          fields,
          timestamp: new Date().toISOString(),
        },
      ],
    };
    await postWebhook(webhookUpdates || "(DISCORD_WEBHOOK_UPDATES)", embedPayload, dryRun, "UPDATES");
  }
}

main().catch((err) => {
  console.error("[notify-discord] Fatal error:", err);
  process.exit(1);
});
