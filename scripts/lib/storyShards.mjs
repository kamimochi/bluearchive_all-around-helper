import fs from "fs";
import path from "path";
import zlib from "zlib";

export function getEpisodeShardHex(epId) {
  let h = 2166136261;
  const s = String(epId || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h & 0x3f).toString(16).padStart(2, "0");
}

export function writeStoryIndexAndShards(db, dataDir = path.join(process.cwd(), "data")) {
  const indexEpisodes = (db.episodes || []).map((ep) => ({
    ...ep,
    blocks: (ep.blocks || []).filter((b) => b.type === "momotalk"),
  }));

  const indexObj = {
    passcode: "",
    characters: db.characters || [],
    assets: db.assets || [],
    episodes: indexEpisodes,
  };

  const indexGz = zlib.gzipSync(Buffer.from(JSON.stringify(indexObj), "utf8"), { level: 9 });
  fs.writeFileSync(path.join(dataDir, "stories-index.json.gz"), indexGz);

  const shardsDir = path.join(dataDir, "episode-shards");
  fs.mkdirSync(shardsDir, { recursive: true });

  const buckets = Array.from({ length: 64 }, () => ({}));
  for (const ep of db.episodes || []) {
    const hex = getEpisodeShardHex(ep.id);
    const idx = parseInt(hex, 16);
    buckets[idx][ep.id] = ep;
  }

  let totalShardBytes = 0;
  for (let i = 0; i < 64; i++) {
    const hex = i.toString(16).padStart(2, "0");
    const gz = zlib.gzipSync(Buffer.from(JSON.stringify(buckets[i]), "utf8"), { level: 9 });
    totalShardBytes += gz.length;
    fs.writeFileSync(path.join(shardsDir, `s${hex}.json.gz`), gz);
  }

  console.log(
    `Generated stories-index.json.gz (${(indexGz.length / 1024).toFixed(1)} KB) and 64 shards (avg ${(totalShardBytes / 64 / 1024).toFixed(1)} KB/shard).`
  );
}
