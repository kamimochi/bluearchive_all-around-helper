import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const OUT_PATH = path.join(ROOT, "public", "data", "bondGiftCatalog.json");

const BOX_DEFS = [
  { id: 100008, boxKind: "sr_choice" },
  { id: 100000, boxKind: "sr_random" },
  { id: 100009, boxKind: "ssr_random" },
];

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.json();
}

async function downloadIconFingerprints(iconNames) {
  const uniqueIcons = Array.from(new Set(iconNames.filter(Boolean)));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ba-bond-icons-"));
  try {
    let cursor = 0;
    const okIcons = [];

    async function worker() {
      while (cursor < uniqueIcons.length) {
        const icon = uniqueIcons[cursor++];
        const url = `https://schaledb.com/images/item/icon/${icon}.webp`;
        try {
          const res = await fetch(url);
          if (!res.ok) {
            console.warn(`Warning: ${url} -> HTTP ${res.status}`);
            continue;
          }
          const buf = Buffer.from(await res.arrayBuffer());
          fs.writeFileSync(path.join(tmpDir, `${icon}.webp`), buf);
          okIcons.push(icon);
        } catch (err) {
          console.warn(`Warning: failed to download ${icon}:`, err?.message || err);
        }
      }
    }

    await Promise.all(Array.from({ length: 8 }, () => worker()));

    if (okIcons.length === 0) {
      return {};
    }

    const pyCode = [
      "import sys, os, json, base64",
      "from PIL import Image",
      "d = sys.argv[1]",
      "out = {}",
      "for fn in os.listdir(d):",
      "  if not fn.endswith('.webp'): continue",
      "  key = fn[:-5]",
      "  im = Image.open(os.path.join(d, fn)).convert('RGBA')",
      "  alpha = im.getchannel('A')",
      "  mask = alpha.point(lambda p: 255 if p > 20 else 0)",
      "  bbox = mask.getbbox()",
      "  w, h = im.size",
      "  if bbox and (bbox[2] - bbox[0]) < w and (bbox[3] - bbox[1]) < h:",
      "    cropped = im.crop(bbox)",
      "  else:",
      "    mx, my = int(w * 0.08), int(h * 0.08)",
      "    cropped = im.crop((mx, my, max(mx + 1, w - mx), max(my + 1, h - my)))",
      "  thumb = cropped.resize((8, 8), Image.Resampling.LANCZOS)",
      "  out[key] = base64.b64encode(thumb.tobytes()).decode('ascii')",
      "print(json.dumps(out))",
    ].join("\n");

    const stdout = execFileSync("python", ["-c", pyCode, tmpDir], {
      encoding: "utf8",
      maxBuffer: 1024 * 1024,
    });
    return JSON.parse(stdout);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  console.log("Fetching SchaleDB config, items, and students...");
  const [config, itemsRaw, studentsRaw] = await Promise.all([
    fetchJson("https://schaledb.com/data/config.min.json"),
    fetchJson("https://schaledb.com/data/jp/items.min.json"),
    fetchJson("https://schaledb.com/data/jp/students.min.json"),
  ]);

  const commonTags = Array.isArray(config?.CommonFavorItemTags)
    ? config.CommonFavorItemTags
    : ["BC", "Bc", "ew"];

  const itemList = Array.isArray(itemsRaw) ? itemsRaw : Object.values(itemsRaw || {});
  const itemById = new Map(itemList.map((it) => [Number(it.Id), it]));

  const rawFavors = itemList
    .filter((it) => it.Category === "Favor")
    .sort((a, b) => Number(a.Id) - Number(b.Id));

  const boxItems = BOX_DEFS.map((def) => {
    const src = itemById.get(def.id);
    if (!src) {
      throw new Error(`Missing box item id=${def.id} in SchaleDB items`);
    }
    return {
      id: Number(src.Id),
      name: String(src.Name || "").replace(/\n/g, " "),
      rarity: src.Rarity === "SSR" ? "SSR" : "SR",
      boxKind: def.boxKind,
      icon: String(src.Icon || ""),
    };
  });

  const allIcons = [
    ...rawFavors.map((f) => String(f.Icon || "")),
    ...boxItems.map((b) => b.icon),
  ];

  console.log(`Downloading and computing 8x8 icon fingerprints for ${allIcons.length} items...`);
  const fpMap = await downloadIconFingerprints(allIcons);

  const gifts = rawFavors.map((f) => ({
    id: Number(f.Id),
    name: String(f.Name || "").replace(/\n/g, " "),
    rarity: f.Rarity === "SSR" ? "SSR" : "SR",
    expValue: Number(f.ExpValue || 20),
    craftable: Boolean(Array.isArray(f.Craftable) ? f.Craftable[0] : f.Craftable),
    icon: String(f.Icon || ""),
    tags: Array.isArray(f.Tags) ? f.Tags : [],
    ...(fpMap[String(f.Icon || "")] ? { fp: fpMap[String(f.Icon || "")] } : {}),
  }));

  const boxes = boxItems.map((b) => ({
    ...b,
    ...(fpMap[b.icon] ? { fp: fpMap[b.icon] } : {}),
  }));

  const studentList = Array.isArray(studentsRaw)
    ? studentsRaw
    : Object.values(studentsRaw || {});
  const students = {};
  for (const s of studentList) {
    students[String(s.Id)] = {
      tags: Array.isArray(s.FavorItemTags) ? s.FavorItemTags : [],
      uniqueTags: Array.isArray(s.FavorItemUniqueTags) ? s.FavorItemUniqueTags : [],
      ...(Array.isArray(s.FavorAlts) && s.FavorAlts.length > 0
        ? { favorAlts: s.FavorAlts.map(Number) }
        : {}),
    };
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    commonTags,
    gifts,
    boxes,
    students,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload), "utf8");

  const fpCount = Object.keys(fpMap).length;
  const sizeKb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
  console.log(
    `Wrote ${OUT_PATH} (${sizeKb} KB): gifts=${gifts.length}, boxes=${boxes.length}, students=${Object.keys(students).length}, fingerprints=${fpCount}/${allIcons.length}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
