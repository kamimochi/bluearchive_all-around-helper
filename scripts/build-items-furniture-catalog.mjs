import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const ITEMS_OUT = path.join(ROOT, "public", "data", "itemsCatalog.json");
const FURN_OUT = path.join(ROOT, "public", "data", "furnitureCatalog.json");
const FURN_MODEL_CATALOG_PATH = path.join(ROOT, "src", "lib", "furnitureModelCatalog.json");

async function main() {
  const [itemsRes, furnRes, locRes, stRes] = await Promise.all([
    fetch("https://schaledb.com/data/jp/items.min.json"),
    fetch("https://schaledb.com/data/jp/furniture.min.json"),
    fetch("https://schaledb.com/data/jp/localization.min.json"),
    fetch("https://schaledb.com/data/jp/students.min.json"),
  ]);
  const [itemsRaw, furnRaw, loc, studentsRaw] = await Promise.all([
    itemsRes.json(),
    furnRes.json(),
    locRes.json(),
    stRes.json(),
  ]);

  const catLoc = loc.ItemCategory || {};
  const setLoc = loc.FurnitureSet || {};

  let furnModelById = {};
  if (fs.existsSync(FURN_MODEL_CATALOG_PATH)) {
    const parsed = JSON.parse(fs.readFileSync(FURN_MODEL_CATALOG_PATH, "utf8"));
    furnModelById = parsed.byFurnitureId || {};
  }

  // Build reverse index: furnitureId -> [{ id, name, reqCodes }]
  const studentsByFurn = new Map();
  for (const s of Object.values(studentsRaw)) {
    const entries = s.FurnitureInteraction?.[0] || [];
    for (const entry of entries) {
      const fid = Array.isArray(entry) ? Number(entry[0]) : Number(entry);
      const reqCode = Array.isArray(entry) ? Number(entry[1] ?? 0) : 0;
      if (!fid || fid <= 10) continue;
      const arr = studentsByFurn.get(fid) || [];
      let rec = arr.find((x) => x.id === s.Id);
      if (!rec) {
        rec = { id: s.Id, name: s.Name, reqCodes: [] };
        arr.push(rec);
      }
      if (!rec.reqCodes.includes(reqCode)) {
        rec.reqCodes.push(reqCode);
      }
      studentsByFurn.set(fid, arr);
    }
  }

  // 1. Items catalog (JP released items)
  const items = Object.values(itemsRaw)
    .filter((it) => it && it.Name && (!Array.isArray(it.IsReleased) || it.IsReleased[0] !== false))
    .map((it) => ({
      id: it.Id,
      name: it.Name,
      desc: String(it.Desc || "").replace(/\r?\n/g, " ").trim(),
      category: it.Category || "Material",
      categoryJa: catLoc[it.Category] || it.Category || "その他",
      rarity: it.Rarity || "N",
      icon: it.Icon || "",
      craftable: Array.isArray(it.Craftable) ? Boolean(it.Craftable[0]) : Boolean(it.Craftable),
      tags: Array.isArray(it.Tags) ? it.Tags : [],
    }))
    .sort((a, b) => a.id - b.id);

  // 2. Furniture catalog (JP released furniture + 3D GLB links + interaction students)
  const furniture = Object.values(furnRaw)
    .filter((f) => f && f.Name && (!Array.isArray(f.IsReleased) || f.IsReleased[0] !== false))
    .map((f) => {
      const m3d = furnModelById[String(f.Id)] || null;
      const interactions = studentsByFurn.get(f.Id) || [];
      return {
        id: f.Id,
        name: f.Name,
        desc: String(f.Desc || "").replace(/\r?\n/g, " ").trim(),
        category: f.Category || "Furnitures",
        categoryJa: catLoc[f.Category] || f.Category || "家具",
        subCategory: f.SubCategory || "FurnitureEtc",
        subCategoryJa: catLoc[f.SubCategory] || f.SubCategory || "その他",
        rarity: f.Rarity || "N",
        comfort: Number(f.ComfortBonus || 0),
        size: Array.isArray(f.Size) ? f.Size : [1, 1],
        setGroupId: Number(f.SetGroupId || 0),
        setGroupName: f.SetGroupId ? setLoc[String(f.SetGroupId)] || "" : "",
        craftable: Array.isArray(f.Craftable) ? Boolean(f.Craftable[0]) : Boolean(f.Craftable),
        icon: f.Icon || "",
        interactions,
        model3d: m3d
          ? { key: m3d.key, file: m3d.file, sizeKB: m3d.sizeKB }
          : null,
      };
    })
    .sort((a, b) => {
      const am = a.model3d ? 1 : 0;
      const bm = b.model3d ? 1 : 0;
      if (am !== bm) return bm - am;
      return b.interactions.length - a.interactions.length || a.id - b.id;
    });

  fs.mkdirSync(path.dirname(ITEMS_OUT), { recursive: true });
  fs.writeFileSync(
    ITEMS_OUT,
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      count: items.length,
      items,
    }),
    "utf8"
  );
  fs.writeFileSync(
    FURN_OUT,
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      count: furniture.length,
      model3dCount: furniture.filter((f) => f.model3d).length,
      interactiveCount: furniture.filter((f) => f.interactions.length > 0).length,
      furniture,
    }),
    "utf8"
  );

  console.log(
    `Wrote itemsCatalog.json (${(fs.statSync(ITEMS_OUT).size / 1024).toFixed(1)} KB, ${items.length} items) & furnitureCatalog.json (${(fs.statSync(FURN_OUT).size / 1024).toFixed(1)} KB, ${furniture.length} furniture, ${furniture.filter((f) => f.model3d).length} with 3D GLB!)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
