import crypto from "crypto";

export const SESSION_COOKIE_NAME = "ba_gh_session";
export const OAUTH_STATE_COOKIE_NAME = "ba_gh_oauth_state";
export const DEFAULT_ALLOWED_GITHUB_USERS = ["kamimochi", "98996577"];

export interface GithubSessionUser {
  login: string;
  id: number;
  name: string | null;
  avatarUrl: string | null;
  iat: number;
  exp: number;
}

function getSessionSecret(): string | null {
  const secret = (
    process.env.BA_AUTH_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.GITHUB_CLIENT_SECRET ||
    ""
  ).trim();
  return secret || null;
}

export function isGithubOAuthConfigured(): boolean {
  return Boolean(
    process.env.GITHUB_CLIENT_ID?.trim() &&
      process.env.GITHUB_CLIENT_SECRET?.trim()
  );
}

export function getAllowedGithubUsers(): string[] {
  const configured = (process.env.BA_ALLOWED_GITHUB_USERS || "")
    .split(/[,\s]+/)
    .map((v) => v.trim().replace(/^@/, "").toLowerCase())
    .filter(Boolean);

  return Array.from(
    new Set([...DEFAULT_ALLOWED_GITHUB_USERS, ...configured])
  );
}

export function isAllowedGithubUser(
  login?: string | null,
  id?: number | string | null
): boolean {
  const allowSet = new Set(getAllowedGithubUsers());
  if (login && allowSet.has(login.trim().replace(/^@/, "").toLowerCase())) {
    return true;
  }
  if (id !== undefined && id !== null && String(id).trim()) {
    if (allowSet.has(String(id).trim().toLowerCase())) {
      return true;
    }
  }
  return false;
}

function signPayloadB64(payloadB64: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");
}

export function createSignedSessionToken(
  user: Omit<GithubSessionUser, "iat" | "exp">,
  maxAgeSec = 30 * 86400
): string {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error(
      "Session signing secret is not configured (BA_AUTH_SECRET, SUPABASE_SERVICE_ROLE_KEY, or GITHUB_CLIENT_SECRET)."
    );
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload: GithubSessionUser = {
    ...user,
    iat: nowSec,
    exp: nowSec + maxAgeSec,
  };
  const payloadB64 = Buffer.from(JSON.stringify(fullPayload), "utf-8").toString(
    "base64url"
  );
  const sigB64 = signPayloadB64(payloadB64, secret);
  return `${payloadB64}.${sigB64}`;
}

export function verifySignedSessionToken(
  token: string | undefined | null
): GithubSessionUser | null {
  if (!token || typeof token !== "string") return null;
  const secret = getSessionSecret();
  if (!secret) return null;

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  try {
    const expectedSig = signPayloadB64(payloadB64, secret);
    const sigBuf = Buffer.from(sigB64, "utf-8");
    const expectedBuf = Buffer.from(expectedSig, "utf-8");
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf-8")
    ) as GithubSessionUser;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed || typeof parsed.exp !== "number" || parsed.exp <= nowSec) {
      return null;
    }
    if (!isAllowedGithubUser(parsed.login, parsed.id)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookieHeader(
  cookieHeader: string | null,
  name: string
): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key !== name) continue;
    const rawVal = part.slice(eqIdx + 1).trim();
    try {
      return decodeURIComponent(rawVal);
    } catch {
      return rawVal;
    }
  }
  return null;
}

export function verifyGithubSessionFromHeaders(headers: {
  get(name: string): string | null;
}): GithubSessionUser | null {
  const token = parseCookieHeader(headers.get("cookie"), SESSION_COOKIE_NAME);
  return verifySignedSessionToken(token);
}

/** OAuth コールバック先を同一オリジン配下の相対パスに厳密制限する */
export function sanitizeReturnTo(
  raw: string | null | undefined,
  requestOrigin: string,
  fallback = "/story"
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\x00-\x1f\x7f]/.test(trimmed)
  ) {
    return fallback;
  }
  try {
    const base = new URL(requestOrigin);
    const resolved = new URL(trimmed, base.origin);
    if (resolved.origin !== base.origin || !resolved.pathname.startsWith("/")) {
      return fallback;
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}
