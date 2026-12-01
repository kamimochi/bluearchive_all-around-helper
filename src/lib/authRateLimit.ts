import { NextResponse } from "next/server";

const AUTH_FAIL_WINDOW_MS = 10 * 60_000;
const AUTH_FAIL_MAX_ATTEMPTS = 10;
const AUTH_BLOCK_DURATION_MS = 10 * 60_000;
const MAX_TRACKED_IPS = 5000;

interface AuthFailRecord {
  failures: number[];
  blockedUntil: number;
}

const authFailMap = new Map<string, AuthFailRecord>();

export function getClientIp(req: {
  headers: { get(name: string): string | null };
}): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "local";
}

function pruneExpiredAuthRecords(now: number): void {
  if (authFailMap.size <= MAX_TRACKED_IPS) return;
  const cutoff = now - AUTH_FAIL_WINDOW_MS;
  for (const [key, rec] of authFailMap.entries()) {
    const activeFailures = rec.failures.filter((ts) => ts > cutoff);
    if (rec.blockedUntil <= now && activeFailures.length === 0) {
      authFailMap.delete(key);
    } else {
      authFailMap.set(key, {
        failures: activeFailures,
        blockedUntil: rec.blockedUntil > now ? rec.blockedUntil : 0,
      });
    }
  }
}

export function checkAuthBlock(ip: string): {
  blocked: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  pruneExpiredAuthRecords(now);
  const rec = authFailMap.get(ip);
  if (rec && rec.blockedUntil > now) {
    return {
      blocked: true,
      retryAfterSec: Math.max(1, Math.ceil((rec.blockedUntil - now) / 1000)),
    };
  }
  return { blocked: false, retryAfterSec: 0 };
}

export function recordAuthFailure(ip: string): {
  blocked: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  const cutoff = now - AUTH_FAIL_WINDOW_MS;
  const prev = authFailMap.get(ip);
  const failures = (prev?.failures || []).filter((ts) => ts > cutoff);
  failures.push(now);

  if (failures.length >= AUTH_FAIL_MAX_ATTEMPTS) {
    const blockedUntil = now + AUTH_BLOCK_DURATION_MS;
    authFailMap.set(ip, { failures, blockedUntil });
    return {
      blocked: true,
      retryAfterSec: Math.ceil(AUTH_BLOCK_DURATION_MS / 1000),
    };
  }

  authFailMap.set(ip, { failures, blockedUntil: 0 });
  return { blocked: false, retryAfterSec: 0 };
}

export function clearAuthFailures(ip: string): void {
  authFailMap.delete(ip);
}

export function createAuthRateLimitResponse(
  retryAfterSec: number,
  extraHeaders?: Record<string, string>
): NextResponse {
  return NextResponse.json(
    {
      error: "RATE_LIMITED",
      message:
        "認証の失敗回数が上限に達しました。しばらく待ってから再度お試しください。",
    },
    {
      status: 429,
      headers: {
        ...(extraHeaders || {}),
        "Retry-After": String(retryAfterSec),
        "Cache-Control": "no-store",
      },
    }
  );
}
