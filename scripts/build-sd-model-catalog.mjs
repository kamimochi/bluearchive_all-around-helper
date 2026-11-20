import fs from "fs";
import path from "path";

const REPO_TREE_URL =
  "https://api.github.com/repos/lihaohong6/BlueArchiveModels/git/trees/main?recursive=1";

const VARIANT_ALIAS = {
  aris: "arisu",
  cycling: "riding",
  small: "kid",
  onsen: "hotspring",
  track: "sportswear",
  camp: "camping",
  uniform: "schooluniform",
  bunny: "bunnygirl",
  pajama: "pajamas",
  parttime: "parttimer",
};

const EXPLICIT_FILE_OVERRIDES = {
  hoshino_battle_tank: "Hoshino (Battle).glb",
  hoshino_battle_dealer: "Hoshino (Battle).glb",
  shun_swimsuit: "Shun (Swimsuit) (1).glb",
  shunling_swimsuit: "Shun (Swimsuit) (2).glb",
  shiroko_terror: "Shiroko＊Terror.glb",
};

function normKey(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

async function main() {
  console.log(`Fetching GLB file list from ${REPO_TREE_URL}...`);
  const res = await fetch(REPO_TREE_URL, {
    headers: { "User-Agent": "BAstory-SD-Catalog-Builder" },
  });
  if (!res.ok) {
    throw new Error(`GitHub tree fetch failed: HTTP ${res.status}`);
  }
  const treeData = await res.json();
  const glbs = (treeData.tree || []).filter((entry) =>
    /\.glb$/i.test(entry.path || "")
  );

  const glbByNorm = new Map();
  const glbByExact = new Map();
  for (const item of glbs) {
    glbByExact.set(item.path, item);
    const k = normKey(item.path.replace(/\.glb$/i, ""));
    if (!glbByNorm.has(k)) {
      glbByNorm.set(k, item);
    }
  }

  const catalogPath = path.join(
    process.cwd(),
    "public",
    "data",
    "studentsCatalog.json"
  );
  const students = JSON.parse(fs.readFileSync(catalogPath, "utf8"));

  const r2OverridesPath = path.join(
    process.cwd(),
    "src",
    "lib",
    "sdModelR2Overrides.json"
  );
  let r2Overrides = {};
  if (fs.existsSync(r2OverridesPath)) {
    try {
      r2Overrides = JSON.parse(fs.readFileSync(r2OverridesPath, "utf8"));
    } catch {
      r2Overrides = {};
    }
  }

  const outMap = {};
  let matched = 0;
  const unmatched = [];

  for (const st of students) {
    const r2Hit = r2Overrides[String(st.id)];
    if (r2Hit && r2Hit.file) {
      matched += 1;
      outMap[String(st.id)] = {
        file: r2Hit.file,
        sizeKB: r2Hit.sizeKB || 0,
        source: "r2",
      };
      continue;
    }

    const pLower = String(st.pathName || "").toLowerCase();
    let hit = null;

    if (EXPLICIT_FILE_OVERRIDES[pLower]) {
      hit = glbByExact.get(EXPLICIT_FILE_OVERRIDES[pLower]) || null;
    }

    if (!hit) {
      const parts = pLower.split("_").filter(Boolean);
      const base = VARIANT_ALIAS[parts[0]] || parts[0] || "";
      const restParts = parts.slice(1).map((seg) => VARIANT_ALIAS[seg] || seg);
      const candidates = [
        pLower,
        [base, ...restParts].join("_"),
        [parts[0], ...restParts].join("_"),
        [base, ...parts.slice(1)].join("_"),
        st.devName,
      ].filter(Boolean);

      for (const cand of candidates) {
        const found = glbByNorm.get(normKey(cand));
        if (found) {
          hit = found;
          break;
        }
      }
    }

    if (hit) {
      matched += 1;
      outMap[String(st.id)] = {
        file: hit.path,
        sizeKB: Math.round((hit.size || 0) / 1024),
      };
    } else {
      unmatched.push({ id: st.id, name: st.name, pathName: st.pathName });
    }
  }

  const outPath = path.join(process.cwd(), "src", "lib", "sdModelCatalog.json");
  fs.writeFileSync(outPath, JSON.stringify(outMap, null, 2), "utf8");
  console.log(
    `Matched ${matched} / ${students.length} students (${glbs.length} GLBs in repo). Wrote ${outPath}`
  );
  if (unmatched.length > 0) {
    console.log(
      `Unmatched (${unmatched.length}): ${unmatched
        .map((u) => `${u.name}(${u.pathName})`)
        .join(", ")}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
