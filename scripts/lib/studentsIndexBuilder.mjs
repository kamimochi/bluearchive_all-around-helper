import fs from "fs";
import path from "path";

/**
 * Compact columnar row builder for /students fast initial load (< 230 KB).
 * Eliminates repeated JSON keys (~200 KB savings) while retaining 100% of
 * filter, search, sort, and card rendering fields.
 */
export function buildStudentsIndexPayload(catalog) {
  const rows = catalog.map((st) => {
    const exCost = st.skills?.ex?.cost?.[4] ?? st.skills?.ex?.cost?.[0] ?? null;
    return [
      st.id,
      st.defaultOrder ?? 0,
      st.name || "",
      st.rawName && st.rawName !== st.name ? st.rawName : "",
      st.baseName && st.baseName !== st.name ? st.baseName : "",
      st.fullName || "",
      st.fullRuby || "",
      st.familyName || "",
      st.personalName || "",
      st.familyNameRuby || "",
      st.personalNameRuby || "",
      st.searchTags || [],
      st.schoolCode || "",
      st.school || "",
      st.schoolLong && st.schoolLong !== st.school ? st.schoolLong : "",
      st.club || "",
      st.starGrade ?? 3,
      st.isLimitedCode ?? 0,
      st.availability || "",
      st.squadType || "",
      st.tacticRole || "",
      st.position || "",
      st.bulletType || "",
      st.armorType || "",
      st.weaponType || "",
      st.cover ? 1 : 0,
      st.streetGrade || "",
      st.outdoorGrade || "",
      st.indoorGrade || "",
      st.equipment || [],
      st.schoolYear || "",
      st.characterAge || "",
      st.ageNum ?? null,
      st.birthday || "",
      st.birthdayShort || "",
      st.birthdaySortVal ?? 9999,
      st.heightMetric || "",
      st.heightCm ?? null,
      st.hobby || "",
      st.cv || "",
      st.illustrator || "",
      st.designer || "",
      [
        st.stats?.hp100 ?? 0,
        st.stats?.attack100 ?? 0,
        st.stats?.defense100 ?? 0,
        st.stats?.heal100 ?? 0,
      ],
      exCost,
      st.weapon?.name || "",
      st.hasGear ? 1 : 0,
      st.gear?.name || "",
      st.altCount ?? 1,
      st.hardStages?.length ? st.hardStages : null,
      st.shops?.length ? st.shops : null,
      st.ooparts?.length ? st.ooparts : null,
    ];
  });
  return { v: 1, rows };
}

export function writeStudentsIndex(catalog, outDir = path.join("public", "data")) {
  fs.mkdirSync(outDir, { recursive: true });
  const payload = buildStudentsIndexPayload(catalog);
  const indexPath = path.join(outDir, "studentsIndex.json");
  fs.writeFileSync(indexPath, JSON.stringify(payload), "utf8");
  const sizeBytes = fs.statSync(indexPath).size;
  return { indexPath, count: payload.rows.length, sizeBytes };
}
