import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";

const ENV_FILE = path.join(process.cwd(), ".env.local");
const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  const env = {};
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (key) env[key] = val;
  }
  return env;
}

function runInteractive(args) {
  return spawnSync(npxCmd, ["--yes", "vercel", ...args], {
    stdio: "inherit",
    shell: true,
  });
}

function setVercelEnv(key, value) {
  for (const target of ["production", "preview"]) {
    // 既存の同名変数を削除（エラーは無視）
    spawnSync(npxCmd, ["--yes", "vercel", "env", "rm", key, target, "-y"], {
      stdio: "ignore",
      shell: true,
    });
    // 新しい値をパイプで登録
    spawnSync(npxCmd, ["--yes", "vercel", "env", "add", key, target], {
      input: value,
      stdio: ["pipe", "inherit", "inherit"],
      shell: true,
    });
  }
}

console.log("====================================================");
console.log("🚀 BA Story Reader クラウド自動デプロイを開始します");
console.log("====================================================\n");

// 1. Vercel ログイン確認
const whoami = spawnSync(npxCmd, ["--yes", "vercel", "whoami"], {
  encoding: "utf8",
  shell: true,
});
if (whoami.status !== 0) {
  console.log("🔑 Vercel にログインしてください（ブラウザが開きます）...");
  const login = runInteractive(["login"]);
  if (login.status !== 0) {
    console.error("ログインがキャンセルされました。");
    process.exit(1);
  }
}

// 2. プロジェクトのリンク確認
if (!fs.existsSync(path.join(process.cwd(), ".vercel", "project.json"))) {
  console.log("\n📦 Vercel プロジェクトを自動セットアップしています...");
  const link = runInteractive(["link", "--yes", "--project", "ba-story-reader"]);
  if (link.status !== 0) {
    console.error("プロジェクトのリンクに失敗しました。");
    process.exit(1);
  }
}

// 3. .env.local の Supabase 環境変数を Vercel に自動設定
const envVars = parseEnvFile(ENV_FILE);
const keysToSync = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_STORAGE_BUCKET",
  "SUPABASE_STORAGE_PATH",
  "BA_CLOUD_AUTO_SAVE",
  "BA_PASSCODE",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "NEXT_PUBLIC_R2_PUBLIC_URL",
];

console.log("\n☁️ Supabase の環境変数を Vercel に自動登録しています...");
for (const key of keysToSync) {
  if (envVars[key]) {
    console.log(`  - ${key} を設定中...`);
    setVercelEnv(key, envVars[key]);
  }
}

// 4. 本番デプロイ実行
console.log("\n🌐 Vercel 本番環境へデプロイしています...");
const deploy = runInteractive(["--prod", "--yes"]);
if (deploy.status === 0) {
  console.log("\n====================================================");
  console.log("✅ デプロイが完了しました！");
  console.log("表示された https://...vercel.app のURLをスマホで開いて閲覧できます！");
  console.log("====================================================");
}
