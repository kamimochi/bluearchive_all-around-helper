import fs from "fs";
import path from "path";
import { writeStudentsIndex } from "./lib/studentsIndexBuilder.mjs";

const catalogPath = path.join(process.cwd(), "public", "data", "studentsCatalog.json");
if (!fs.existsSync(catalogPath)) {
  console.error(`Missing ${catalogPath}`);
  process.exit(1);
}

const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
const { indexPath, count, sizeBytes } = writeStudentsIndex(
  catalog,
  path.join(process.cwd(), "public", "data")
);
console.log(
  `Wrote ${count} students to ${indexPath} (${(sizeBytes / 1024).toFixed(1)} KB)`
);
