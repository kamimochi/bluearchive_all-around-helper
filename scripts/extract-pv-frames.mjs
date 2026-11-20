import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";

/**
 * Extract scene-change cuts from a PV video file using ffmpeg and register them into src/lib/customPvCuts.json.
 * Usage:
 *   node scripts/extract-pv-frames.mjs <videoPath> --pv PV1 --threshold 0.22 [--characters "シロコ,ホシノ"]
 */
function parseArgs(argv) {
  const args = argv.slice(2);
  const videoPath = args[0] && !args[0].startsWith("--") ? args[0] : "";
  let pvGroup = "PV1";
  let threshold = 0.22;
  let characters = [];

  for (let i = 1; i < args.length; i++) {
    if (args[i] === "--pv" && args[i + 1]) {
      pvGroup = args[++i];
    } else if (args[i] === "--threshold" && args[i + 1]) {
      threshold = Number(args[++i]) || 0.22;
    } else if (args[i] === "--characters" && args[i + 1]) {
      characters = args[++i]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return { videoPath, pvGroup, threshold, characters };
}

function main() {
  const { videoPath, pvGroup, threshold, characters } = parseArgs(process.argv);
  if (!videoPath || !fs.existsSync(videoPath)) {
    console.error("Usage: node scripts/extract-pv-frames.mjs <videoPath> --pv PV1 --threshold 0.22");
    process.exit(1);
  }

  const slug = pvGroup.toLowerCase().replace(/[^a-z0-9.]+/g, "_");
  const outDir = path.join(process.cwd(), "public", "images", "pv-cuts", slug);
  fs.mkdirSync(outDir, { recursive: true });

  const outPattern = path.join(outDir, `${slug}_cut_%03d.webp`);
  const res = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      videoPath,
      "-vf",
      `select='gt(scene,${threshold})'`,
      "-vsync",
      "vfr",
      "-q:v",
      "85",
      outPattern,
    ],
    { stdio: "inherit" }
  );

  if (res.error) {
    console.error("Failed to execute ffmpeg (make sure ffmpeg is installed in PATH):", res.error.message);
    process.exit(1);
  }
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }

  const files = fs
    .readdirSync(outDir)
    .filter((f) => /\.webp$/i.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const customPath = path.join(process.cwd(), "src", "lib", "customPvCuts.json");
  const existing = fs.existsSync(customPath)
    ? JSON.parse(fs.readFileSync(customPath, "utf8"))
    : [];
  const filtered = existing.filter((item) => item.pvGroup !== pvGroup);

  const pvNumMatch = pvGroup.match(/(\d+(?:\.\d+)?)/);
  const pvNum = pvNumMatch ? Math.round(parseFloat(pvNumMatch[1]) * 10) : 99;

  files.forEach((fileName, idx) => {
    const id = fileName.replace(/\.webp$/i, "");
    filtered.push({
      id,
      fileName,
      url: `/images/pv-cuts/${slug}/${encodeURIComponent(fileName)}`,
      kind: "pv",
      pvGroup,
      pvOrder: pvNum * 10000 + idx + 1,
      groupLabel: `公式PVカット：${pvGroup}`,
      ...(characters.length > 0 ? { characters } : {}),
    });
  });

  fs.writeFileSync(customPath, JSON.stringify(filtered, null, 2), "utf8");
  console.log(`Extracted ${files.length} cuts to ${outDir} and registered in src/lib/customPvCuts.json.`);
}

main();
